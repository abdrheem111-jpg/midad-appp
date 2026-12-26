// Khalfoun 5.16: which ear hears him. All of them free, and the first that works now is used:
//
//   1. chrome — Chrome's own speech service through a small page (chrome-ear.js): no key, live words
//   2. gemini — Gemini Transcribe Live with his free key (gemini-ear.js): live words, expects his words
//   3. azure  — Azure ar-OM with his key (stream-stt.js, cloud.js): 5 free hours a month
//   … and whisper on the computer when none of them answers (main.js, stt.js).
//
// A sentence is heard live by one ear; when that ear gives nothing, the same sound goes at once to
// the next one, so a sentence is not lost because one service had a bad moment.

import { cleanHeard } from '../../core/heard-fix.js';

const KEEP = 16000 * 26; // the sound kept for a second ear (the longest sentence and a little)
const FRESH_FAIL_MS = 5000; // an ear that just failed on this sentence is not asked about it again

/** 16-bit WAV bytes (16 kHz, mono) → samples. */
export function wavSamples(wav) {
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const n = Math.max(0, Math.floor((wav.byteLength - 44) / 2));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = v.getInt16(44 + i * 2, true) / 32768;
  return out;
}

/** Pieces of sound as one. */
function joined(pieces, size) {
  const all = new Float32Array(size); let at = 0;
  for (const p of pieces) { all.set(p, at); at += p.length; }
  return all;
}
const AGAIN = [6400, 56000]; // 0.4 to 3.5 s: worth asking twice
/** The same sound at a good level, after a quarter of a second of silence. */
function louder(x) {
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0.001 ? Math.min(20, 0.7 / peak) : 1;
  const out = new Float32Array(x.length + 4000);
  for (let i = 0; i < x.length; i += 1) out[4000 + i] = x[i] * g;
  return out;
}
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

/**
 * @param {{chrome?: object|null, gemini?: object|null, turnMs?: number, openMs?: number, azure?: {usable: () => boolean, session: (s: object) => object|null, batch: (wav: Uint8Array, o: object) => Promise<object>}|null,
 *   on?: () => boolean, log?: Function, now?: () => number}} o   on: the «hear in the cloud» setting
 */
export function createEars(o) {
  const log = o.log || (() => {});
  const now = o.now || (() => Date.now());
  const on = o.on || (() => true);
  const failedAt = new Map();
  let busy = false; // a new sentence is being said
  let closing = null; // the last sentence, while its last words are on their way
  const azure = o.azure ? { name: 'azure', get usable() { return o.azure.usable(); }, get ready() { return o.azure.usable(); }, session: (s) => o.azure.session(s) } : null;
  const all = [o.chrome, o.gemini, azure].filter(Boolean);

  const usable = () => (on() ? all.filter((e) => e.usable) : []);
  const fresh = (e) => now() - (failedAt.get(e.name) ?? -Infinity) > FRESH_FAIL_MS;

  /** The one to start a live sentence with: ready now, else the first that can get ready. */
  function first() {
    const can = usable();
    if (!can.length) return null;
    const c = o.chrome;
    if (c && can.includes(c) && !c.ready) { c.start(); return can.find((e) => e !== c) || null; } // Chrome is still opening
    return can[0];
  }

  /** The whole sound at once to an ear that takes it faster than it was said. */
  async function whole(e, samples, waitMs = 6000) {
    const s = e.session({ lastMs: 3600 }); // (asked on purpose: the last words are waited for longer than live)
    if (!s) return { ok: false, error: 'not_open' };
    for (let i = 0; i < samples.length; i += 3200) s.push(samples.subarray(i, i + 3200));
    // Chrome listens at the speed of speech: it gets that long, and a little
    return s.end(e.name === 'chrome' ? (samples.length / 16) + 4000 : waitMs);
  }

  async function second(samples, wav, tried) {
    for (const e of usable()) {
      if (tried.has(e.name) || !fresh(e)) continue;
      if (e.name === 'chrome' && !e.ready) continue;
      tried.add(e.name);
      const r = e.name === 'azure' ? await o.azure.batch(wav(), {}) : await whole(e, samples);
      if (r?.ok && r.text) return tidy(r, e.name);
      if (!r?.ok) failedAt.set(e.name, now());
    }
    return null;
  }

  const tidy = (r, name) => ({ ...r, text: cleanHeard(r.text), service: r.service || name });

  return {
    all,
    /** Some cloud ear can be counted on. */
    get any() { return usable().length > 0; },
    /** One with no daily limit: his name can be listened for in every sentence. */
    get free() { return usable().some((e) => e.name !== 'azure'); },
    /** What he hears with now, for the settings and the log. */
    get name() { const e = usable()[0]; return e ? e.name : ''; },
    list: () => all.map((e) => ({ name: e.name, usable: e.usable, ready: Boolean(e.ready), problem: e.problem || '' })),

    /**
     * A sentence heard while he says it.
     * @param {{onPartial?: (text: string) => void, wav: (samples: Float32Array) => Uint8Array}} s
     * @returns {null | {service: string, push: Function, end: () => Promise<object>, cancel: Function}}
     */
    stream(s) {
      const e = first();
      if (!e) return null;
      busy = true;
      let live = null; let kept = []; let size = 0; let over = false;
      const open = () => {
        if (over) return;
        live = e.session({ onPartial: (t) => { if (!over) s.onPartial?.(cleanHeard(t)); } });
        if (live) for (const k of kept) live.push(k);
      };
      // The sentence before this one still waits for its last words: this one's sound is kept a moment,
      // so two sentences said one after the other never mix or cut each other.
      const opened = closing ? Promise.race([closing, sleep(o.turnMs ?? 900)]).then(open) : null;
      if (!opened) { open(); if (!live) { busy = false; return null; } }
      return {
        service: e.name,
        push(x) { if (size < KEEP) { kept.push(x); size += x.length; } live?.push(x); },
        end(waitMs) {
          busy = false;
          const work = (async () => {
            await opened;
            const r = live ? await live.end(waitMs) : { ok: false, error: 'not_open' };
            over = true;
            if (r?.ok && r.text && !r.late) { kept = []; return tidy(r, e.name); }
            if (!r?.ok && r?.error !== 'empty') failedAt.set(e.name, now());
            const sound = joined(kept, size); kept = [];
            const other = sound.length < 4000 ? null : await second(sound, () => s.wav(sound), new Set([e.name]));
            if (other) { log('ears', `${e.name} gave nothing (${r?.error || 'empty'}), ${other.service} heard it`); return other; }
            if (r?.ok) return tidy(r, e.name); // cut short by a slow line, and nobody else to ask: the page reads it once more before it does it
            // A short call in a loud class («خلفون») sometimes comes back with nothing: once more, louder and with
            // a breath of silence before it, unless he is already saying the next thing.
            if (['empty', 'late'].includes(r?.error) && sound.length >= AGAIN[0] && sound.length <= AGAIN[1] && !busy) {
              const again = await whole(e, louder(sound));
              if (again?.ok && again.text && !again.late) { log('ears', `${e.name} heard it the second time`); return tidy(again, e.name); }
            }
            // it listened to the end and there were no words in it: a cough, a chair
            return r?.error === 'empty' ? { ok: true, text: '', ms: r.ms || 0, service: e.name } : r;
          })();
          const mine = work.catch(() => {}).then(() => { if (closing === mine) closing = null; });
          closing = mine;
          return work;
        },
        cancel() { busy = false; over = true; kept = []; live?.cancel(); },
      };
    },

    /** A recorded sentence (the phone, a second look): the quick ears first, Chrome at the speed of speech. */
    async batch(wav, { wake = false } = {}) {
      const samples = wavSamples(wav);
      const can = usable();
      let last = { ok: false, error: 'no_ear' };
      for (const e of [...can.filter((x) => x.name !== 'chrome'), ...can.filter((x) => x.name === 'chrome')]) {
        if (!fresh(e)) continue;
        for (let i = 0; e.name === 'chrome' && busy && i < 40; i += 1) await sleep(100); // he is saying the next thing: Chrome hears one at a time
        if (e.name === 'chrome' && !e.ready && !(await Promise.race([e.start(), sleep(o.openMs ?? 8000)]))) continue;
        const r = e.name === 'azure' ? await o.azure.batch(wav, { wake }) : await whole(e, samples);
        if (r?.ok) return tidy({ ...r, text: r.text || '' }, e.name);
        // «empty» from an ear that listened: nothing was said
        if (r?.error === 'empty') return { ok: true, text: '', ms: r.ms || 0, service: e.name };
        failedAt.set(e.name, now());
        last = { ...r, service: e.name };
      }
      return last;
    },

    /** One of them alone, for the hearing test with his own voice. */
    async by(name, wav) {
      const e = all.find((x) => x.name === name);
      if (!e || !e.usable) return { ok: false, error: 'not_usable' };
      if (name === 'azure') return o.azure.batch(wav, {});
      if (name === 'chrome' && !e.ready && !(await e.start())) return { ok: false, error: 'not_ready' };
      const r = await whole(e, wavSamples(wav));
      return r?.ok ? tidy(r, name) : r;
    },

    /** Which of them this computer has (looked for once, quick). */
    async look() { await o.chrome?.look(); return usable().length > 0; },
    /** Chrome's page opens before the first sentence, so nothing waits for it. */
    warm() { if (o.chrome && usable().includes(o.chrome) && !o.chrome.ready) o.chrome.start(); },
    pids: () => all.map((e) => e.pid).filter(Boolean),
    stop() { for (const e of all) e.stop?.(); },
  };
}
