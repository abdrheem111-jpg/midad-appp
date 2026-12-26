// Khalfoun 3.15: natural turn-taking in the page. Glue between the listener (wake-listener.js),
// his voice (voice-out.js) and the pure rules (core/turn-taking.js):
//   • loads the Silero voice model and hands it to the listener (the energy detector stays as
//     the fallback when it cannot load);
//   • while he speaks, every 32 ms mic frame goes to the barge-in check with his own output
//     loudness — the teacher talking over him for ~250 ms stops him at once (his own voice from
//     the speakers never does);
//   • a sentence that ends hanging («… و», «… يعني», «افتح») is held a moment and joined with
//     the next one; Azure's live words make the listener wait longer before ending the sentence.
// Kept out of overlay.js so it can be tested in Node with stand-ins.

import { BargeIn, turnHoldMs, isStopWords } from '../core/turn-taking.js';
import { SileroVad } from './silero-vad.js';

const BARGED_MS = 15000; // a sentence this soon after he was interrupted belongs to the interruption
const HELD_WAIT_MS = 6000; // the teacher started the rest: wait for it (at most this)
// 5.5: a held part that still sounds unfinished when its wait ends gets one more wait (the
// teacher often stops to think mid-command); the page shows that he is still listening
const HELD_MORE_MS = 2500;
const ROOM_TAIL_MS = 250; // his voice may still ring in the room this long after he is done
const STATS_EVERY = 9375; // frames (~5 minutes of listening)

export class TurnTaking {
  /**
   * @param {{wake: object, voiceOut: object, note?: (line: string) => void, enabled?: () => boolean,
   *   outputLevel?: () => (number|null), onBarge?: (why: string) => void, now?: () => number,
   *   onWaiting?: (text: string) => void, moreMs?: number}} o
   */
  constructor(o) {
    this.wake = o.wake;
    this.voiceOut = o.voiceOut;
    this.note = o.note || (() => {});
    this.enabled = o.enabled || (() => true);
    this.outputLevel = o.outputLevel || (() => null);
    this.onBarge = o.onBarge || null;
    this.onWaiting = o.onWaiting || null;
    this.moreMs = o.moreMs ?? HELD_MORE_MS;
    this.now = o.now || (() => Date.now());
    this.barge = new BargeIn();
    this.bargedAt = 0;
    this.hisAt = -Infinity; // the last moment he was talking
    this.teachers = false; // the running sentence began while he was quiet
    this.held = null;
    this.frames = 0;
    this.ready = false;
  }

  /**
   * Loads Silero and gives it to the listener. Returns false (and logs why) when it cannot.
   * @param {{ort: object, bytes: Uint8Array}} src
   */
  async loadVad({ ort, bytes }) {
    const t0 = performance.now();
    try {
      const vad = await SileroVad.create(ort, bytes);
      await vad.prob(new Float32Array(512)); // warm up (the first run compiles)
      vad.reset();
      this.wake.setVoiceModel(vad);
      this.ready = true;
      this.note(`vad ready: silero v5 in ${Math.round(performance.now() - t0)} ms (sentence ends ~450 ms after silence)`);
      return true;
    } catch (err) {
      this.note(`vad failed to load: ${String(err?.message || err).slice(0, 200)} (the loudness detector stays)`);
      return false;
    }
  }

  /** He starts talking. */
  begin() { this.barge.begin(); }

  /** Every 32 ms mic frame (from the listener). */
  onFrame(prob, level, floor) {
    this.frames += 1;
    if (this.voiceOut.speaking) this.hisAt = this.now();
    const s = this.wake.neural?.stats;
    if (s && this.frames % STATS_EVERY === 0) this.note(`vad: ${(s.ms / Math.max(1, s.frames)).toFixed(2)} ms per 32 ms frame over ${s.frames} frames`);
    if (!this.voiceOut.speaking || !this.enabled()) return;
    if (this.barge.frame({ mic: level, prob, out: this.outputLevel(), floor })) this.bargeIn('voice');
  }

  /**
   * Stops him to listen (the teacher talked over him, said «خلاص», or called his name).
   * @param {{keep?: boolean}} [o] keep: known by its words, so the sentence is not started again: his own words are taken
   *   off its text, and what the teacher said after his name is not lost
   * @returns {boolean} false when he was not speaking
   */
  bargeIn(why, { keep = false } = {}) {
    if (!this.voiceOut.speaking) return false;
    if (keep) this.teachers = true;
    const whole = this.teacherFirst; // (asked before stop(): his onEnd looks at it too)
    this.voiceOut.stop();
    if (!whole) this.wake.restartSegment?.();
    this.hisAt = -Infinity; // from here it is the teacher who talks
    this.bargedAt = this.now();
    const b = this.barge;
    const echo = b.k !== null ? ` echo ×${b.k.toFixed(2)}` : (b.kNoRef !== null ? ` echo level ${b.kNoRef.toFixed(3)}` : '');
    this.note(`barge-in: ${why} (${Math.round(b.candMs)} ms of the teacher's voice over his;${echo})`);
    this.onBarge?.(why);
    return true;
  }

  /** A sentence that comes right after an interruption. */
  recentlyBarged() { return Boolean(this.bargedAt) && this.now() - this.bargedAt < BARGED_MS; }

  /**
   * A sentence ended while he was speaking with some of the teacher's voice in it, but not
   * enough to stop him: it is worth checking for «خلاص / اسكت / بس» (once).
   */
  takeStopCheck() {
    if (this.barge.peakMs < 96) return false;
    this.barge.peakMs = 0;
    return true;
  }

  // ------------------------------------------------------------ the smart pause

  /**
   * Holds an unfinished sentence a moment (its rest is probably coming). Returns false when the
   * sentence is complete (run it now).
   * @param {string} text
   * @param {(text: string) => void} run what to do with it if nothing follows
   * @param {{dictation?: boolean, cut?: boolean, ms?: number, once?: boolean}} [opts] once: it is an order as it stands («امسح الأول بس»): one wait is enough
   */
  hold(text, run, opts = {}) {
    const ms = opts.ms ?? turnHoldMs(text, opts);
    if (!ms) return false;
    this.clearHeld();
    const h = { text: String(text).trim(), run, timer: null, more: Boolean(opts.cut) || (!opts.once && turnHoldMs(text, opts) > 0) };
    h.timer = setTimeout(() => this.flush(h), ms);
    this.held = h;
    this.note(`turn: «${h.text.slice(-40)}» sounds unfinished, waiting ${ms} ms for the rest`);
    return true;
  }

  flush(h) {
    if (this.held !== h) return;
    // 5.5: «افتح…» then silence: wait once more before acting on half a command
    if (h.more && this.moreMs > 0) {
      h.more = false;
      this.note(`turn: «${h.text.slice(-40)}» still unfinished, waiting ${this.moreMs} ms more`);
      this.onWaiting?.(h.text);
      h.timer = setTimeout(() => this.flush(h), this.moreMs);
      return;
    }
    this.held = null;
    h.run(h.text);
  }

  clearHeld() { if (this.held) clearTimeout(this.held.timer); this.held = null; }

  /** The next sentence: joined with the held one, if any. */
  merge(text) {
    const h = this.held;
    if (!h) return text;
    this.clearHeld();
    // 5.3: «افتح…» then «خلاص»: the stop drops the held start, it is not joined to it («افتح خلاص»)
    if (isStopWords(text)) { this.note(`turn: «${h.text.slice(-40)}» dropped (a stop word came)`); return String(text || '').trim(); }
    return `${h.text} ${String(text || '').trim()}`.trim();
  }

  /** The sentence being said now began before he opened his mouth: its start is the teacher's, not his echo. */
  get teacherFirst() { return Boolean(this.wake.speaking) && this.teachers; }

  /** The teacher started speaking again while a sentence is held: wait for the rest. */
  speechStarted() {
    this.teachers = !this.voiceOut.speaking && this.now() - this.hisAt > ROOM_TAIL_MS;
    const h = this.held;
    if (!h) return;
    clearTimeout(h.timer);
    h.timer = setTimeout(() => this.flush(h), HELD_WAIT_MS);
  }

  /** Live words while he talks (Azure streaming): a hanging end makes the listener wait longer. */
  partial(text) { this.wake.holdLonger?.(turnHoldMs(text)); }
}
