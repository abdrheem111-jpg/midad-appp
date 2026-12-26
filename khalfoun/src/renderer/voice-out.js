// Khalfoun's optional speaking voice. With the teacher's key, a cloud voice (Azure, Gemini or
// ElevenLabs — chosen in main, see main/voice/providers.js); otherwise the Arabic voice Windows
// already has, through the browser speech API. Off by default.
//
// So he sounds like one person:
//   • one voice per reply: a reply that starts in the cloud voice never changes to the Windows
//     voice half way. If the cloud fails, the rest of that reply is only shown in the bubble, and
//     the next replies use the Windows voice for a while (unless nothing was said yet: then the
//     whole reply is read by the Windows voice);
//   • few, large requests: the first short sentence alone (he starts at once), then whole
//     paragraphs in one request each (one even tune), the next fetched while one plays;
//   • gapless: every piece is decoded and scheduled right after the previous one in one
//     AudioContext; the mouth follows one analyser.
//   • 3.13: a short waiting phrase (filler) can play while the mind thinks: its own little reply
//     (it never chooses the reply's voice), dropped if the reply is ready before its audio; the
//     mouth shapes come from the words (core/visemes-ar.js) times the loudness.
//   • 3.22 «ما يتقطع»: a piece that never arrives gives up after a while and is asked for once
//     more; a reminder waits for the end of a reply instead of cutting it; each piece is trimmed
//     of its silent edges, faded in and out (no click) and followed by a pause that fits its
//     punctuation; the Windows voice moves on even if it loses its «end» event.
//   • 3.23 «اللقطة»: lines can be fetched ahead (a scene's next beats, the whole show) so they
//     start at once; started() tells when a reply first sounds (the scene moves with the voice);
//     onWindow tells when each piece sounds and for how long (the big captions follow it).

import { sentenceChunks } from '../core/speech-text.js';
import { prepareForTTS, voiceChunks } from '../core/voice-text.js';
import { VisemePlayer, blendLoudness, wordAt, estimateSeconds } from '../core/visemes-ar.js';
import { soundBounds, fadeEdges, gapAfter } from '../core/audio-join.js';
import { alignLite, shiftTiming, timedVisemeTrack, captionMarks } from '../core/speech-timing.js';
import { speechHygiene } from '../core/style-guard.js';
import { teacherMath } from '../core/teacher-math.js';

/**
 * Text as it should be spoken: no emoji, no «(قول ...)» hints, maths and numbers read as words,
 * no partial tashkeel except a few words and the teacher's own corrections (core/voice-text.js).
 * @param {Record<string, string>} [lexicon] the teacher's own corrections
 */
export function speakableText(text, lexicon) {
  // 3.22: no spelt-out laughter, «همم» or «…» read aloud as noises (core/style-guard.js)
  // 3.31: brackets, fractions, units and Latin letters said as a maths teacher says them
  return prepareForTTS(teacherMath(speechHygiene(String(text ?? ''))), lexicon || {});
}

/** Cloud errors that will not change if the same piece is asked for again a moment later. */
const FINAL_ERRORS = new Set(['bad_key', 'not_configured', 'use_windows', 'quota', 'local', 'empty', 'no_model', 'no_credit', 'bad_voice', 'key_type', 'api_disabled', 'region_blocked']);

/** A cloud piece that has not arrived after this long is given up (then asked for once more). */
export const PIECE_LIMIT_MS = 50 * 1000;

/** 5.17: the longest piece given to the online voice at once, and the pause after its last word. */
const FAR_MAX = 900;
const FAR_TAIL_MS = 260;

/** How many pieces are fetched ahead at once (the rest wait for them, and are dropped when he is stopped). */
const AHEAD_AT_ONCE = 2;

/** Polite lines (a reminder, a new download) waiting for the end of the current reply, at most. */
const LATER_MAX = 3;

/** The best Arabic voice in a list (Omani or Gulf first), or null. */
export function pickArabicVoice(voices) {
  const ar = (voices || []).filter((v) => /^ar(-|_|$)/i.test(v.lang || ''));
  const order = ['ar-OM', 'ar-AE', 'ar-SA', 'ar-KW', 'ar-QA', 'ar-BH', 'ar-EG'];
  for (const lang of order) {
    const v = ar.find((x) => (x.lang || '').toLowerCase() === lang.toLowerCase());
    if (v) return v;
  }
  return ar[0] || null;
}

/** After the cloud voice failed, replies use the Windows voice this long before trying again. */
export const CLOUD_REST_MS = 90 * 1000;

export class VoiceOut {
  /**
   * @param {{synth?: SpeechSynthesis, Utterance?: typeof SpeechSynthesisUtterance, Audio?: typeof Audio,
   *   AudioContext?: typeof AudioContext | null, lexicon?: () => Record<string, string>, now?: () => number}} [deps]
   */
  constructor(deps = {}) {
    this.synth = deps.synth ?? (typeof speechSynthesis !== 'undefined' ? speechSynthesis : null);
    this.Utterance = deps.Utterance ?? (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
    this.enabled = false;
    this.speaking = false;
    this.onStart = null;
    this.onText = null;
    this.onEnd = null;
    /** @type {null | ((line: string) => Promise<{ok: boolean, audio?: Uint8Array, error?: string}>)} cloud voice */
    this.remote = null;
    /** how many characters one cloud request may carry (set from the chosen service) */
    this.maxChunk = 1500;
    /** 5.7: the longest first piece of a reply for this service (0: the usual), see FIRST_MAX */
    this.firstMax = 0;
    /** @type {() => Record<string, string>} the teacher's pronunciation corrections */
    this.lexicon = deps.lexicon || (() => ({}));
    this.AudioCtor = deps.Audio ?? (typeof Audio !== 'undefined' ? Audio : null);
    this.CtxCtor = deps.AudioContext !== undefined ? deps.AudioContext : (typeof AudioContext !== 'undefined' ? AudioContext : null);
    this.now = deps.now || (() => Date.now());
    this.seq = 0;
    this.audio = null; // the <audio> element when there is no AudioContext
    this.lines = []; // pieces still to say: {text, audio: Promise|null} (cloud) or strings (Windows voice)
    this.reply = null; // {mode: 'far'|'cloud'|'local', played: boolean} while a reply is being said
    this.cloudFailedAt = 0;
    this.pumping = false;
    this.sources = new Set(); // scheduled pieces in the AudioContext
    this.nextTime = 0;
    /** @type {null | ((level: number) => void)} the mouth: loudness 0..1, every frame */
    this.onLevel = null;
    /** @type {null | ((error: string) => void)} */
    this.onCloudFail = null;
    /** @type {null | ((weights: object) => void)} the mouth shapes (aa ih ou ee oh), every frame */
    this.onViseme = null;
    /** @type {null | ((info: {filler: boolean}) => void)} a piece starts to sound (latency log) */
    this.onPieceStart = null;
    this.visemes = new VisemePlayer(); // cloud pieces, on the AudioContext clock
    this.wordVisemes = new VisemePlayer(); // the Windows voice, word by word, on this.now()
    this.fillerLines = new Set(); // Windows-voice pieces that are a waiting phrase
    this.pieceLimitMs = deps.pieceLimitMs ?? PIECE_LIMIT_MS;
    this.later = []; // polite lines said after the current reply
    this.utterances = new Set(); // the Windows voice drops utterances nobody holds (and their onend)
    this.startWaiters = []; // started() promises of the reply being said
    this.ahead = new Map(); // piece text → audio promise, fetched before it is said (prefetch)
    this.aheadWait = []; // pieces to fetch ahead, not asked for yet (AHEAD_AT_ONCE at a time)
    this.aheadBusy = 0;
    /** @type {null | ((w: {text: string, inMs: number, dur: number}) => void)} a piece sounds in `inMs` ms, for `dur` ms */
    this.onWindow = null;
    /** 5.17 @type {null | {ready: boolean, speak: Function, cancel: Function}} the online voice in Edge (renderer/edge-synth.js) */
    this.far = null;
    this.farBusy = false;
    /** 5.17: it is his voice of choice (false: it only stands by, for when the cloud voice cannot speak) */
    this.farFirst = true;
    this.farSaid = []; // its last words and when each was said: they come back through the microphone
  }

  /** 5.17: the online voice can speak right now. */
  get farReady() { return Boolean(this.far?.ready); }

  /** 5.17: his own words through the online voice since a moment (this.now()), '' when there were none. */
  farWords(since = 0) { return this.farSaid.filter((x) => x.at >= since).map((x) => x.w).join(' '); }

  /** When his last word was over in the room (Infinity while he talks): a voice that begins after it is not his echo. */
  farEndedAt() { const l = this.farSaid.at(-1); return l && !this.farBusy ? l.at + 110 * Math.max(3, l.w.length) + 150 : Infinity; }

  /** One request to main for sound; it is told when the online voice can take the piece instead. */
  ask(text, turn, opts) { return this.remote(text, turn, this.farReady ? { ...opts, far: true } : opts); }

  get voice() {
    return this.synth ? pickArabicVoice(this.synth.getVoices()) : null;
  }

  /** True when this computer has an Arabic voice to speak with. */
  get localAvailable() {
    return Boolean(this.synth && this.Utterance && this.voice);
  }

  get cloudPlayable() {
    return Boolean(this.remote && (this.CtxCtor || this.AudioCtor));
  }

  get available() {
    return this.farReady || this.cloudPlayable || this.localAvailable;
  }

  /** The cloud voice is used for a new reply (it has not failed a moment ago). */
  get cloudReady() {
    if (!this.cloudPlayable) return false;
    if (!this.localAvailable) return true; // nothing else to speak with: always try
    return !this.cloudFailedAt || this.now() - this.cloudFailedAt > CLOUD_REST_MS;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) this.stop();
  }

  /**
   * Speaks a line (replacing whatever he was saying). Returns false when it could not.
   * A «polite» line (a reminder) does not cut a reply: it is said when the reply ends.
   * @param {string} text
   * @param {{priority?: 'normal'|'polite'}} [opts]
   */
  speak(text, opts = {}) {
    if (!this.enabled || !this.available) return false;
    if (!speakableText(text, this.lexicon())) return false;
    if (opts.priority === 'polite' && (this.speaking || this.farBusy) && !this.reply?.filler) { // (on its way to Edge counts too: 0.3 to 3 s)
      if (this.later.length >= LATER_MAX) this.later.shift();
      this.later.push(text);
      return true;
    }
    this.stop({ keepLater: true });
    this.onText?.(text); // the words he is about to say (his body language picks a cue from them)
    return this.queue(text);
  }

  /** 5.7: a slow local voice starts with a shorter first piece (cut at a comma or a joining word). */
  firstCut() {
    const f = Number(this.firstMax);
    return f >= 30 && f < 120 ? { firstMax: f, firstClause: Math.round(f * 0.6) } : {};
  }

  /** Adds to what he is saying (the same reply keeps the same voice). */
  queue(text) {
    if (!this.enabled || !this.available) return false;
    const line = speakableText(text, this.lexicon());
    if (!line) return false;
    // one voice for a whole turn of the mind (its parts come with pauses for tools in between): the turn's choice is kept
    if (!this.reply || this.reply.filler) {
      // the reply is here: a waiting phrase whose audio has not come yet is dropped
      if (this.reply?.filler) for (const l of this.lines) if (l?.filler && !l.started) l.skip = true;
      this.reply = this.turn || this.newReply();
    }
    if (this.reply.mode === 'none') return false;
    if (this.reply.mode === 'far') { this.addFar(line); return true; } // 5.17
    if (this.reply.mode === 'local') { this.addLocal(line); return true; }
    if (this.reply.failed) return true; // this reply stays in the bubble now (never a second voice)
    const token = this.seq;
    const max = Math.max(200, Number(this.maxChunk) || 1500);
    const chunks = voiceChunks(line, { max, firstAlone: !this.speaking && !this.lines.length, ...this.firstCut() });
    chunks.forEach((c, i) => {
      const last = this.lines[this.lines.length - 1];
      // a piece queued earlier and not asked for yet takes the new words with it: one request, one tune
      if (i === 0 && last && !last.audio && !last.filler && `${last.text}\n${c}`.length <= max) last.text = `${last.text}\n${c}`;
      else this.lines.push({ text: c, audio: null });
    });
    if (!this.speaking) { this.speaking = true; this.onStart?.(); }
    if (!this.pumping) this.pump(token);
    return true;
  }

  /**
   * A short waiting phrase while the mind thinks («لحظة، خلني أشوف…»). Only when he is silent. It
   * is a reply of its own (main sees its own id, so it never fixes the voice of the answer); if it
   * cannot be said in that voice it is skipped, never said in a second voice.
   */
  filler(text) {
    if (!this.enabled || !this.available || this.speaking || this.lines.length) return false;
    const line = speakableText(text, this.lexicon());
    if (!line) return false;
    const base = this.turn || this.newReply();
    if (base.mode === 'none') return false;
    this.replies = (this.replies || 0) + 1;
    this.reply = { id: this.replies, mode: base.mode, played: false, filler: true };
    this.speaking = true; this.onStart?.();
    if (base.mode === 'far') { this.addFar(line, true); return true; } // 5.17
    if (base.mode === 'local') { this.fillerLines.add(line); this.addLocal(line); return true; }
    this.lines.push({ text: line, audio: null, filler: true });
    if (!this.pumping) this.pump(this.seq);
    return true;
  }

  /**
   * Fetches lines before they are said (the next beats of a scene, the whole show), so they start
   * at once. Only with the cloud voice; the same pieces as speak() makes (one request each).
   * @param {string[]} lines
   * @returns {number} how many pieces were asked for
   */
  prefetch(lines) {
    if (!this.enabled || (this.farReady && this.farFirst) || !this.cloudReady || typeof this.remote !== 'function') return 0; // (the online voice starts at once: nothing to fetch)
    const max = Math.max(200, Number(this.maxChunk) || 1500);
    let n = 0;
    for (const text of [].concat(lines || [])) {
      const line = speakableText(text, this.lexicon());
      if (!line) continue;
      for (const c of voiceChunks(line, { max, firstAlone: true, ...this.firstCut() })) {
        if (this.ahead.has(c) || this.aheadWait.includes(c)) continue;
        this.aheadWait.push(c);
        n += 1;
        if (this.aheadWait.length > 60) this.aheadWait.shift();
      }
    }
    this.fetchAhead();
    return n;
  }

  /** The next pieces ahead, a few at a time: the voice on the PC makes one after another, and what he must say now would wait behind them all. */
  fetchAhead() {
    while (this.aheadBusy < AHEAD_AT_ONCE && this.aheadWait.length) {
      const c = this.aheadWait.shift();
      const p = Promise.resolve().then(() => this.ask(c, undefined, {})).then((r) => (r?.ok && r.audio ? r : null)).catch(() => null);
      // a failed fetch ahead is forgotten: the piece is asked for again when it is said
      p.then((r) => { if (!r && this.ahead.get(c) === p) this.ahead.delete(c); });
      this.ahead.set(c, p);
      if (this.ahead.size > 60) this.ahead.delete(this.ahead.keys().next().value);
      this.aheadBusy += 1;
      let timer = null; let freed = false;
      const free = () => { if (freed) return; freed = true; if (timer) clearTimeout(timer); this.aheadBusy -= 1; this.fetchAhead(); };
      if (typeof setTimeout !== 'undefined') { timer = setTimeout(free, this.pieceLimitMs); timer?.unref?.(); } // (one that never comes holds nobody up)
      p.then(free);
    }
  }

  /** Resolves true when the reply being said first sounds, false if it is stopped first. */
  started() {
    if (!this.speaking && !this.farBusy) return Promise.resolve(false);
    if (this.reply?.sounded) return Promise.resolve(true);
    return new Promise((resolve) => this.startWaiters.push(resolve));
  }

  /** The reply has sounded (or was stopped): started() promises resolve. */
  sounded(ok = true) {
    if (ok && this.reply) this.reply.sounded = true;
    const list = this.startWaiters; this.startWaiters = [];
    for (const r of list) r(ok);
  }

  fetch(item) {
    const turn = this.reply?.id;
    // 3.19: the feeling on his face when the piece is asked for colours its voice (core/prosody.js)
    const feeling = typeof this.feelingNow === 'function' ? String(this.feelingNow() || '') : '';
    let early = null;
    if (!item.audio && !item.retried && this.ahead.has(item.text)) {
      early = this.ahead.get(item.text);
      this.ahead.delete(item.text);
    }
    if (!item.audio) {
      if (this.aheadWait.length) this.aheadWait = this.aheadWait.filter((c) => c !== item.text); // said now: asked for here
      // 3.23: a piece fetched ahead keeps the same time limit (a stuck fetch is asked for again)
      const asked = early || Promise.resolve().then(() => (item.noFar ? this.remote(item.text, turn, { feeling }) : this.ask(item.text, turn, { feeling })));
      // 3.22: a piece that never comes must not keep him silent for the rest of the reply
      let timer = null;
      const limit = new Promise((resolve) => {
        if (typeof setTimeout === 'undefined' || !(this.pieceLimitMs > 0)) return;
        timer = setTimeout(() => resolve({ ok: false, error: 'timeout' }), this.pieceLimitMs);
        timer?.unref?.();
      });
      item.audio = Promise.race([asked, limit]).catch(() => null).finally(() => { if (timer) clearTimeout(timer); });
    }
    return item.audio;
  }

  /** Plays the cloud pieces in order, the next one fetched while one plays. */
  async pump(token) {
    this.pumping = true;
    try {
      while (token === this.seq && this.lines.length) {
        const item = this.lines[0];
        this.fetch(item);
        if (this.lines[1]) this.fetch(this.lines[1]);
        const res = await item.audio;
        if (token !== this.seq) return;
        // 5.17: the cloud voice cannot (no credit, no answer): the online voice carries on from this very piece
        if (res?.far && this.farReady && !item.skip && !item.noFar) { this.toFar(res.error); return; }
        // 3.22: a passing failure (the network hiccuped) is asked for once more before giving up
        if ((!res?.ok || !res.audio) && !item.filler && !item.retried && !item.skip && !FINAL_ERRORS.has(res?.error)) {
          item.retried = true;
          item.audio = null;
          continue;
        }
        this.lines.shift();
        if (item.skip) continue; // a waiting phrase the reply overtook
        if (item.filler && (!res?.ok || !res.audio)) continue; // a waiting phrase is never worth a fallback
        if (!res?.ok || !res.audio) { this.cloudFailed(token, item, res?.error || 'failed'); return; }
        item.started = true;
        if (!item.filler) this.reply.played = true;
        item.timing = res.timing || null; // 3.29: ElevenLabs' real word timings, when it gave them
        await this.play(res.audio, token, item);
      }
    } finally {
      if (token === this.seq) { this.pumping = false; this.maybeFinish(); }
    }
  }

  /**
   * The cloud failed in the middle of a reply. Never a second voice in the same reply: if he
   * already said part of it, the rest stays in the bubble; if nothing was said yet, the whole
   * reply goes to the Windows voice. The next replies use the Windows voice for a while.
   */
  cloudFailed(token, item, error) {
    // «use_windows»: his own voice does not have these words yet (and no cloud voice is set): not a failure
    if (error !== 'use_windows') { this.cloudFailedAt = this.now(); this.onCloudFail?.(error); }
    this.reply.failed = true;
    const rest = [item.text, ...this.lines.map((l) => l.text)];
    this.lines = [];
    if (!this.reply.played && this.localAvailable) {
      this.reply.mode = 'local';
      this.addLocal(rest.join('\n'));
    }
  }

  ctx() {
    if (!this.CtxCtor) return null;
    if (!this.audioCtx) {
      try {
        this.audioCtx = new this.CtxCtor();
        this.analyser = this.audioCtx.createAnalyser?.() || null;
        if (this.analyser) { this.analyser.fftSize = 512; this.analyser.connect(this.audioCtx.destination); }
      } catch { this.CtxCtor = null; return null; }
    }
    return this.audioCtx;
  }

  /** Schedules one piece right after the previous (gapless). Resolves once it is scheduled. */
  async play(bytes, token, item = {}) {
    const ctx = this.ctx();
    if (!ctx) { this.pieceStarts(item, 0); return this.playElement(bytes, token); }
    if (ctx.state === 'suspended') await ctx.resume?.().catch(() => {});
    let buffer;
    try {
      const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      buffer = await ctx.decodeAudioData(copy);
    } catch { return undefined; } // a broken piece is skipped, the reply goes on
    if (token !== this.seq) return undefined;
    // 3.22: the service's own silence at both ends is cut, the edges faded (no click), and the
    // pause after it fits its punctuation, so the joins sound like one person talking
    this.trimmed = 0;
    const joined = this.smooth(ctx, buffer);
    if (joined) buffer = joined;
    const timing = item.text && !item.filler ? this.timingOf(item, buffer) : null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.analyser || ctx.destination);
    const at = Math.max(ctx.currentTime + 0.02, this.nextTime);
    this.nextTime = at + buffer.duration + (joined && !item.filler ? gapAfter(item.text) : 0);
    if (timing) this.visemes.addTrack(timedVisemeTrack(timing), at, buffer.duration);
    else if (item.text) this.visemes.add(item.text, at, buffer.duration);
    const inSec = Math.max(0, at - ctx.currentTime);
    if (item.text && !item.filler) this.onWindow?.({ text: item.text, inMs: inSec * 1000, dur: buffer.duration * 1000, ...(timing ? { marks: captionMarks(timing) } : {}) });
    this.pieceStarts(item, inSec);
    this.sources.add(src);
    src.onended = () => { this.sources.delete(src); if (token === this.seq) this.maybeFinish(); };
    src.start(at);
    this.watchLevel();
    return undefined;
  }

  /**
   * 3.29 «فم صادق»: when each word of the piece is said. ElevenLabs' own timings (moved by the
   * silence cut from the start), else the pauses found in the audio itself; null when neither works.
   */
  timingOf(item, buffer) {
    try {
      if (item.timing?.words?.length) return shiftTiming(item.timing, -(this.trimmed || 0), buffer.duration);
      if (typeof buffer?.getChannelData !== 'function') return null;
      return alignLite(item.text, buffer.getChannelData(0), buffer.sampleRate);
    } catch { return null; }
  }

  /** A copy of the piece without its silent edges, faded in and out; null when it cannot be made. */
  smooth(ctx, buffer) {
    if (typeof buffer?.getChannelData !== 'function' || typeof ctx.createBuffer !== 'function') return null;
    try {
      const rate = buffer.sampleRate;
      const first = buffer.getChannelData(0);
      const { start, end } = soundBounds(first, rate);
      if (end - start < rate * 0.05) return null; // (almost) nothing to say: kept as it came
      this.trimmed = start / rate; // the timings move with the cut
      const out = ctx.createBuffer(buffer.numberOfChannels, end - start, rate);
      for (let c = 0; c < buffer.numberOfChannels; c += 1) {
        const part = buffer.getChannelData(c).slice(start, end);
        fadeEdges(part, rate);
        out.getChannelData(c).set(part);
      }
      return out;
    } catch { return null; }
  }

  /** Tells when a piece starts to sound (waiting phrase or reply). */
  pieceStarts(item, inSec) {
    const info = { filler: Boolean(item?.filler) };
    const token = this.seq;
    const sound = () => {
      if (!info.filler && token === this.seq) this.sounded(true);
      this.onPieceStart?.(info);
    };
    if (inSec > 0.005 && typeof setTimeout !== 'undefined') setTimeout(sound, inSec * 1000);
    else sound();
  }

  /**
   * The mouth shapes right now (text visemes × loudness), or null when nothing is being said.
   * @param {number} [level] loudness 0..1 (the Windows voice gives none: words alone)
   */
  mouth(level) {
    if (this.sources.size && this.audioCtx) {
      const w = this.visemes.at(this.audioCtx.currentTime);
      return w ? blendLoudness(w, level ?? 0) : null;
    }
    const w = this.wordVisemes.at(this.now() / 1000);
    return w ? blendLoudness(w, level ?? 0.7) : null;
  }

  /** Without an AudioContext: one <audio> after another (resolves when it ends). */
  playElement(bytes, token) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      const a = new this.AudioCtor(url);
      this.audio = a;
      this.lipSync?.(a);
      const done = () => { URL.revokeObjectURL(url); if (this.audio === a) this.audio = null; resolve(); };
      a.onended = done;
      a.onerror = done;
      a.play().catch(done);
      void token;
    });
  }

  /** The mouth follows the loudness of what is playing. */
  watchLevel() {
    if (this.levelLoop || !this.analyser || !this.onLevel || typeof requestAnimationFrame === 'undefined') return;
    const buf = new Uint8Array(this.analyser.fftSize);
    const step = () => {
      if (!this.sources.size) { this.levelLoop = null; this.onLevel?.(0); return; }
      this.analyser.getByteTimeDomainData(buf);
      let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
      const level = Math.min(1, Math.sqrt(sum / buf.length) * 5);
      this.onLevel?.(level);
      if (this.onViseme) { const w = this.mouth(level); if (w) this.onViseme(w); }
      this.levelLoop = requestAnimationFrame(step);
    };
    this.levelLoop = requestAnimationFrame(step);
  }

  /** The mind starts answering: every part of this answer is said by the same voice. */
  beginTurn() { this.turn = this.newReply(); }

  /** A reply: its voice is chosen once; its number tells main which pieces belong together (his own voice). */
  newReply() {
    this.replies = (this.replies || 0) + 1;
    return { id: this.replies, mode: this.farReady && (this.farFirst || !this.cloudReady) ? 'far' : this.cloudReady ? 'cloud' : (this.localAvailable ? 'local' : 'none'), played: false };
  }
  /** The answer is complete: the next one chooses again. */
  endTurn() { this.turn = null; }

  maybeFinish() {
    if (this.reply?.mode === 'far' && this.lines.length && !this.farBusy && !this.sources.size && !this.audio) { this.pumpFar(); return; } // 5.17: what the cloud voice was saying is over
    if (this.pumping || this.lines.length || this.sources.size || this.audio) return;
    if (this.reply?.mode === 'local' && (this.synth?.speaking || this.localBusy)) return;
    if (this.farBusy) return;
    this.finish();
  }

  finish() {
    this.sounded(false); // (a reply that never sounded: nobody waits for its first word any more)
    this.reply = null;
    if (this.speaking) { this.speaking = false; this.onEnd?.(); }
    this.sayLater();
  }

  /** A polite line that waited for the reply to end is said now. */
  sayLater() {
    if (!this.later.length || this.speaking) return;
    const text = this.later.shift();
    const go = () => { if (this.speaking || this.farBusy) this.later.unshift(text); else if (this.enabled) this.speak(text); };
    if (typeof setTimeout !== 'undefined') setTimeout(go, 350); else go();
  }

  // ---------------------------------------------------------------- 5.17: the online voice in Edge

  addFar(line, filler = false) {
    this.lines.push({ text: line, filler });
    this.maybeFinish();
  }

  /** The cloud voice gives way in the middle of a reply: every piece not said yet is said by the online voice. */
  toFar(why) {
    if (why !== 'use_far') this.onCloudFail?.(why || 'failed');
    this.reply.mode = 'far';
    this.lines = this.lines.filter((l) => !l.skip).map((l) => ({ text: l.text, filler: Boolean(l.filler) }));
    // (pump's own end calls maybeFinish: it starts once the piece still sounding is over)
  }

  /** What is waiting goes as one piece: one tune, and no pause between requests. */
  pumpFar() {
    const item = this.lines.shift();
    if (!item) { this.farBusy = false; this.maybeFinish(); return; }
    while (!item.filler && this.lines.length && !this.lines[0].filler && item.text.length + this.lines[0].text.length < FAR_MAX) item.text = `${item.text}\n${this.lines.shift().text}`;
    this.farBusy = true;
    const token = this.seq;
    const text = item.text;
    let sounded = false; let over = false; let reached = 0; let tail = null; let watchdog = null;
    const done = () => { if (over) return; over = true; clearTimeout(tail); clearTimeout(watchdog); if (token === this.seq) this.pumpFar(); };
    const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)];
    const lastWord = words.length ? words[words.length - 1].index : 0;
    this.far.speak(text, {
      start: () => { if (token === this.seq && !this.speaking) { this.speaking = true; this.onStart?.(); } },
      word: (i, n) => {
        if (token !== this.seq || over) return;
        if (!sounded) { // the first word is the first sound (measured: within 50 ms)
          sounded = true;
          if (!item.filler) this.reply.played = true;
          if (!item.filler) this.onWindow?.({ text, inMs: 0, dur: estimateSeconds(text) * 1000 });
          this.pieceStarts(item, 0);
        }
        this.onWord?.();
        reached = i;
        const word = wordAt(text, i, n);
        if (word) { this.farSaid.push({ w: word, at: this.now() }); if (this.farSaid.length > 80) this.farSaid.shift(); this.wordVisemes.clear(); this.wordVisemes.add(word, this.now() / 1000, Math.max(0.12, estimateSeconds(word))); this.watchWords(); }
        // Edge ends every piece with nearly a second of silence: he goes on (and listens again) once the last word is out
        if (i >= lastWord) { clearTimeout(tail); tail = setTimeout(done, FAR_TAIL_MS + 110 * Math.max(3, n || word.length)); tail?.unref?.(); }
      },
      end: done,
      error: (why) => {
        if (over || token !== this.seq) return;
        over = true; clearTimeout(tail); clearTimeout(watchdog);
        this.farFailed({ ...item, text: text.slice(reached) }, why);
      },
    });
    watchdog = setTimeout(done, Math.round(estimateSeconds(text) * 2500) + 9000);
    watchdog?.unref?.();
  }

  /**
   * The online voice stopped (the internet went): his voice on this PC says the rest, from the word he
   * had got to. This is the one place where a reply may change its voice: the class is in the middle of
   * an explanation, and he asked for exactly that voice when the internet is cut.
   */
  farFailed(item, why) {
    this.farBusy = false;
    const rest = [item, ...this.lines].filter((l) => !l.filler).map((l) => l.text);
    this.lines = [];
    this.onCloudFail?.(`edge: ${why}`);
    if (!rest.length || !this.reply) { this.maybeFinish(); return; }
    this.reply.mode = this.cloudReady ? 'cloud' : (this.localAvailable ? 'local' : 'none');
    if (this.reply.mode === 'local') { this.addLocal(rest.join('\n')); return; }
    if (this.reply.mode === 'none') { this.maybeFinish(); return; }
    for (const t of rest) for (const c of voiceChunks(t, { max: Math.max(200, Number(this.maxChunk) || 1500), firstAlone: true, ...this.firstCut() })) this.lines.push({ text: c, audio: null, noFar: true }); // (never back to the voice that has just failed)
    if (!this.pumping) this.pump(this.seq);
  }

  // ---------------------------------------------------------------- the Windows voice

  addLocal(line) {
    for (const c of sentenceChunks(String(line).replace(/([.!?؟…])?[ \t]*\n+[ \t]*/g, (m, p) => (p ? `${p} ` : '. ')))) this.lines.push(c);
    if (!this.localBusy) this.pumpLocal();
  }

  pumpLocal() {
    const line = this.lines.shift();
    if (typeof line !== 'string') { this.localBusy = false; this.maybeFinish(); return; }
    this.localBusy = true;
    this.speakLocal(line, () => this.pumpLocal());
  }

  /** The Windows voice. */
  speakLocal(line, after) {
    if (!this.localAvailable) { after?.(); return false; }
    const u = new this.Utterance(line);
    u.voice = this.voice;
    u.lang = u.voice.lang;
    u.rate = 1.02;
    u.pitch = 1.3; // a little higher: a cartoon voice
    const filler = this.fillerLines.delete(line);
    u.onstart = () => {
      if (!this.speaking) { this.speaking = true; this.onStart?.(); }
      if (!filler) this.onWindow?.({ text: line, inMs: 0, dur: estimateSeconds(line) * 1000 });
      this.pieceStarts({ filler }, 0);
    };
    // the PC's own voice gives no sound to measure: the mouth moves with each word instead
    // (3.13: the shapes of that word's letters, for about as long as it takes to say it)
    u.onboundary = (e) => {
      this.onWord?.();
      const word = wordAt(line, e?.charIndex, e?.charLength);
      if (word) { this.wordVisemes.clear(); this.wordVisemes.add(word, this.now() / 1000, Math.max(0.12, estimateSeconds(word))); this.watchWords(); }
    };
    const token = this.seq;
    let watchdog = null;
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      if (watchdog) clearTimeout(watchdog);
      this.utterances.delete(u);
      if (token === this.seq) after?.();
    };
    u.onend = end;
    u.onerror = end;
    // 3.22: the browser forgets utterances nobody holds (no «end» ever comes), and sometimes loses
    // the «end» anyway: he moves on after about twice the time the line takes
    this.utterances.add(u);
    if (typeof setTimeout !== 'undefined') {
      watchdog = setTimeout(end, Math.round(estimateSeconds(line) * 2000) + 3000);
      watchdog?.unref?.();
    }
    this.synth.speak(u);
    return true;
  }

  /** The Windows voice: the word's mouth shapes, frame by frame, until the word is over. */
  watchWords() {
    if (this.wordLoop || !this.onViseme || typeof requestAnimationFrame === 'undefined') return;
    const step = () => {
      const w = this.mouth();
      if (!w) { this.wordLoop = null; return; }
      this.onViseme?.(w);
      this.wordLoop = requestAnimationFrame(step);
    };
    this.wordLoop = requestAnimationFrame(step);
  }

  /** Silence now. A new reply keeps the polite lines waiting; anything else drops them too. */
  stop({ keepLater = false } = {}) {
    if (!keepLater) { this.later = []; this.aheadWait = []; }
    this.sounded(false);
    this.seq += 1;
    this.visemes.clear();
    this.wordVisemes.clear();
    this.fillerLines.clear();
    this.lines = [];
    this.pumping = false;
    this.localBusy = false;
    for (const s of this.sources) { try { s.onended = null; s.stop(); } catch { /* ended */ } }
    this.sources.clear();
    this.nextTime = 0;
    this.onLevel?.(0);
    if (this.audio) { try { this.audio.pause(); } catch { /* gone */ } this.audio = null; }
    if (this.synth && (this.speaking || this.synth.speaking)) this.synth.cancel();
    if (this.farBusy || this.far?.speaking) { this.farBusy = false; this.far?.cancel(); }
    this.utterances.clear();
    this.reply = null;
    if (this.speaking) { this.speaking = false; this.onEnd?.(); }
  }
}
