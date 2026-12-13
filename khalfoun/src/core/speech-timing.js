// Khalfoun 3.29 «فم صادق»: when each word is really said. Until now the mouth and the big captions
// spread a line's letters evenly over the audio, so a long pause in the middle («أولاً، ...») left
// the mouth moving in silence and the lit caption word running ahead of the voice.
//
// Two sources of real timing, one shape ({words: [{text, start, end}], end, source}, seconds):
// - ElevenLabs: its «with-timestamps» answer gives every character's start and end.
// - Every other voice (Azure, Gemini, his offline voice, «صوتي», the cache): «align-lite» finds the
//   pauses in the audio itself and pins the line's punctuation and word gaps onto them, then
//   spreads the words between the pauses by how long each takes to say.
// The mouth (visemes-ar.js) and the captions (caption-words.js) read the same timing. Pure: no audio
// API, the samples come in as a Float32Array.

import { captionWords } from './caption-words.js';
import { visemeTrack, VISEMES } from './visemes-ar.js';

const FRAME_S = 0.01; // 10 ms loudness frames
const MIN_GAP_S = 0.12; // a pause shorter than this is a consonant, not a break
const PUNCT = /[.!?؟،,؛;:…]$/u;

/** A timing from the words and their (seconds) starts and ends, cleaned and in order. */
function make(words, end, source) {
  const out = [];
  let last = 0;
  for (const w of words) {
    const s = Math.max(last, Number(w.start) || 0);
    const e = Math.max(s, Number(w.end) || s);
    if (!w.text) continue;
    out.push({ text: w.text, start: s, end: e });
    last = e;
  }
  const total = Math.max(last, Number(end) || 0);
  return out.length ? { words: out, end: total, source } : null;
}

/**
 * ElevenLabs' alignment (one entry per character) → words.
 * @param {{characters: string[], character_start_times_seconds: number[], character_end_times_seconds: number[]}} al
 */
export function fromElevenAlignment(al) {
  const ch = al?.characters; const st = al?.character_start_times_seconds; const en = al?.character_end_times_seconds;
  if (!Array.isArray(ch) || !Array.isArray(st) || !Array.isArray(en) || !ch.length || st.length !== ch.length || en.length !== ch.length) return null;
  const words = [];
  let cur = null;
  for (let i = 0; i < ch.length; i += 1) {
    const c = String(ch[i] ?? '');
    if (/^\s*$/.test(c)) { if (cur) { words.push(cur); cur = null; } continue; }
    if (!cur) cur = { text: '', start: Number(st[i]) || 0, end: Number(en[i]) || 0 };
    cur.text += c;
    cur.end = Math.max(cur.end, Number(en[i]) || 0);
  }
  if (cur) words.push(cur);
  const end = Math.max(0, ...en.map((x) => Number(x) || 0));
  return make(words, end, 'eleven');
}

/** Today's estimate: the words spread over the audio by how long each takes to say. */
export function fromText(text, duration) {
  const words = captionWords(text);
  const total = words.reduce((n, w) => n + Math.max(0.5, w.w), 0);
  const dur = Number(duration);
  if (!words.length || !(dur > 0) || !total) return null;
  let at = 0;
  return make(words.map((w) => { const s = at; at += (Math.max(0.5, w.w) / total) * dur; return { text: w.text, start: s, end: at }; }), dur, 'text');
}

/** The pauses inside a piece of audio: [{start, end}] seconds, edges excluded. */
export function findPauses(samples, rate, { minGap = MIN_GAP_S } = {}) {
  const n = samples?.length || 0; const r = Number(rate) || 0;
  if (!n || !r) return [];
  const step = Math.max(1, Math.round(r * FRAME_S));
  const rms = [];
  for (let i = 0; i < n; i += step) {
    let s = 0; const e = Math.min(n, i + step);
    for (let k = i; k < e; k += 1) s += samples[k] * samples[k];
    rms.push(Math.sqrt(s / (e - i)));
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.9)] || 0;
  if (!(loud > 0)) return [];
  const thr = Math.max(0.004, loud * 0.1);
  const first = rms.findIndex((v) => v > thr);
  let lastLoud = rms.length - 1; while (lastLoud >= 0 && rms[lastLoud] <= thr) lastLoud -= 1;
  if (first < 0) return [];
  const out = [];
  let runStart = -1;
  for (let f = first; f <= lastLoud; f += 1) {
    if (rms[f] <= thr) { if (runStart < 0) runStart = f; continue; }
    if (runStart >= 0 && (f - runStart) * FRAME_S >= minGap) out.push({ start: runStart * FRAME_S, end: f * FRAME_S });
    runStart = -1;
  }
  return out;
}

/**
 * «align-lite»: the words of a line placed on the audio's own pauses.
 * Each pause is pinned to the word gap nearest to where the estimate puts it (a gap after
 * punctuation is preferred); between two pins the words are spread by how long they take to say.
 * @param {string} text the line as it was sent to the voice
 * @param {Float32Array} samples the audio as played (one channel)
 * @param {number} rate samples per second
 */
export function alignLite(text, samples, rate) {
  const dur = (samples?.length || 0) / (Number(rate) || 1);
  const est = fromText(text, dur);
  if (!est) return null;
  const pauses = findPauses(samples, rate);
  const words = est.words;
  if (!pauses.length || words.length < 2) return { ...est, source: 'align' };
  // the word gaps: after word i, at the estimate's time; punctuation makes a gap a likely pause
  const gaps = words.slice(0, -1).map((w, i) => ({ i, t: w.end, punct: PUNCT.test(w.text) }));
  const pins = []; // {i, start, end}: word i ends at start, word i+1 begins at end
  let minI = -1;
  for (const p of pauses) {
    const mid = (p.start + p.end) / 2;
    let best = null; let bestScore = Infinity;
    for (const g of gaps) {
      if (g.i <= minI) continue;
      const score = Math.abs(g.t - mid) - (g.punct ? dur * 0.08 : 0);
      if (score < bestScore) { bestScore = score; best = g; }
    }
    if (!best || Math.abs(best.t - mid) > dur * 0.3) continue; // nothing near: a breath inside a word
    pins.push({ i: best.i, start: p.start, end: p.end });
    minI = best.i;
  }
  // spread the words between the pins by their weights
  const weight = words.map((w) => Math.max(1e-3, w.end - w.start));
  const out = words.map((w) => ({ text: w.text, start: 0, end: 0 }));
  const spans = [];
  let from = 0; let at = 0;
  for (const p of pins) { spans.push({ a: from, b: p.i, t0: at, t1: p.start }); from = p.i + 1; at = p.end; }
  spans.push({ a: from, b: words.length - 1, t0: at, t1: dur });
  for (const s of spans) {
    const sum = weight.slice(s.a, s.b + 1).reduce((x, y) => x + y, 0) || 1;
    let t = s.t0;
    const room = Math.max(0, s.t1 - s.t0);
    for (let i = s.a; i <= s.b; i += 1) { out[i].start = t; t += (weight[i] / sum) * room; out[i].end = t; }
  }
  return make(out, dur, 'align');
}

/** The timing moved by `by` seconds (the silent start the player cut), kept inside 0..duration. */
export function shiftTiming(timing, by, duration) {
  if (!timing?.words?.length) return null;
  const d = Number(duration) > 0 ? Number(duration) : Infinity;
  const clip = (x) => Math.max(0, Math.min(d, x + (Number(by) || 0)));
  return make(timing.words.map((w) => ({ text: w.text, start: clip(w.start), end: clip(w.end) })), Number.isFinite(d) ? d : clip(timing.end), timing.source);
}

/** The word being said at t seconds: its index, or -1 before the first / in a pause before it. */
export function wordIndexAtTime(timing, t) {
  const w = timing?.words || [];
  if (!w.length || !(t >= w[0].start)) return -1;
  let lo = 0; let hi = w.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (w[mid].start <= t) lo = mid; else hi = mid - 1; }
  return lo;
}

/**
 * The mouth track of a timed line: each word's letters inside its own time, the lips closed in
 * the pauses between words. Same segment shape as visemeTrack, so VisemePlayer plays it as is.
 */
export function timedVisemeTrack(timing) {
  const words = timing?.words || [];
  const out = [];
  let t = 0;
  for (const w of words) {
    if (w.start > t + 1e-4) { out.push({ t, d: w.start - t, w: VISEMES.closed, pause: true }); t = w.start; }
    const d = w.end - w.start;
    if (d <= 0) continue;
    for (const seg of visemeTrack(w.text, d)) out.push({ ...seg, t: w.start + seg.t });
    t = w.end;
  }
  const end = Number(timing?.end) || t;
  if (out.length && end > t + 1e-4) out.push({ t, d: end - t, w: VISEMES.closed, pause: true });
  return out;
}

/**
 * Where the captions are in a piece over time: [{t: ms from the piece's start, f: 0..1 of its
 * spoken letters}], for spokenProgress (a word's letters are said during that word, none in a pause).
 */
export function captionMarks(timing) {
  const words = timing?.words || [];
  const len = words.map((w) => Math.max(1, String(w.text).replace(/[^\p{L}\p{N}]/gu, '').length));
  const total = len.reduce((a, b) => a + b, 0);
  if (!total) return [];
  const marks = [{ t: 0, f: 0 }];
  let done = 0;
  words.forEach((w, i) => {
    marks.push({ t: w.start * 1000, f: done / total });
    done += len[i];
    marks.push({ t: w.end * 1000, f: done / total });
  });
  return marks;
}

/** The share of a piece said `ms` after it started, from its marks (piecewise linear). */
export function marksAt(marks, ms) {
  if (!marks?.length) return null;
  if (!(ms > marks[0].t)) return marks[0].f;
  for (let i = 1; i < marks.length; i += 1) {
    if (ms <= marks[i].t) {
      const a = marks[i - 1]; const b = marks[i];
      return b.t > a.t ? a.f + ((ms - a.t) / (b.t - a.t)) * (b.f - a.f) : b.f;
    }
  }
  return marks[marks.length - 1].f;
}
