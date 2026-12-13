// 3.23 «اللقطة»: big captions that light up word by word with his voice (like the reel the
// owner sent). Pure: the line is split into caption words, each with a weight that is about how
// long it takes to say (a maths term such as «+ ٢س» is said as several words, so it weighs more;
// a full stop adds a breath). Progress 0..1 through the spoken line then gives the word to light.
// When the voice gives real word timings (3.28), only the progress changes, not this interface.

import { prepareForTTS } from './voice-text.js';

const PUNCT_PAUSE = [[/[.!?؟]$/u, 6], [/[،,؛;:]$/u, 3], [/…$/u, 6]];
const SIGN = /^[+\-−=×÷<>≤≥]$/u;
const EMOJI = /\p{Extended_Pictographic}/u;

/** How long a caption word takes to say, roughly in spoken letters. */
function weightOf(token) {
  if (EMOJI.test(token) && !/[\p{L}\p{N}]/u.test(token)) return 0; // an emoji is seen, not said
  let spoken = '';
  try { spoken = prepareForTTS(token, {}); } catch { spoken = token; }
  let w = Math.max(1, spoken.replace(/\s+/g, '').length + (spoken.match(/\s+/g) || []).length);
  for (const [re, extra] of PUNCT_PAUSE) if (re.test(token)) { w += extra; break; }
  return w;
}

/**
 * The caption words of a line: split on spaces, a lone sign joined to the term after it
 * («+ ٢ص» stays one word, so a maths term never lights up in pieces).
 * @param {string} text
 * @returns {{text: string, w: number}[]}
 */
export function captionWords(text) {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return [];
  const parts = raw.split(' ');
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    let tok = parts[i];
    while (SIGN.test(tok) && i + 1 < parts.length) { i += 1; tok = `${tok} ${parts[i]}`; }
    out.push(tok);
  }
  return out.map((t) => ({ text: t, w: weightOf(t) }));
}

/**
 * The words with where each one starts and ends as a share of the whole line (0..1).
 * @param {string} text
 */
export function captionTrack(text) {
  const words = captionWords(text);
  const total = words.reduce((n, w) => n + w.w, 0);
  let at = 0;
  const spans = words.map((w) => {
    const start = total ? at / total : 0;
    at += w.w;
    return { text: w.text, start, end: total ? at / total : 1 };
  });
  return { words: spans, total };
}

/**
 * The word being said at progress p (0..1 of the spoken line); -1 before it starts.
 * @param {{words: {start: number, end: number}[]}} track
 * @param {number} p
 */
export function wordIndexAt(track, p) {
  const words = track?.words || [];
  if (!words.length || !(p >= 0)) return -1;
  if (p >= 1) return words.length - 1;
  for (let i = 0; i < words.length; i += 1) if (p < words[i].end) return i;
  return words.length - 1;
}

/**
 * Progress through a line from the voice's pieces: each piece says some of the line's spoken
 * letters between `at` and `at + dur` (ms). Before the first piece: 0; after the last known
 * piece: where it ended (the next piece has not been heard yet).
 * @param {{chars: number, at: number, dur: number}[]} windows in the order they are said
 * @param {number} totalChars the whole line, spoken
 * @param {number} now ms
 */
function marksShare(marks, ms) {
  if (!(ms > marks[0].t)) return marks[0].f;
  for (let i = 1; i < marks.length; i += 1) {
    if (ms <= marks[i].t) { const a = marks[i - 1]; const b = marks[i]; return b.t > a.t ? a.f + ((ms - a.t) / (b.t - a.t)) * (b.f - a.f) : b.f; }
  }
  return 1;
}

export function spokenProgress(windows, totalChars, now) {
  if (!windows?.length || !(totalChars > 0)) return 0;
  let done = 0;
  for (const w of windows) {
    if (now < w.at) break;
    // 3.29: a piece with real word timings says its letters during its words, none in its pauses
    const f = Array.isArray(w.marks) && w.marks.length ? Math.min(1, marksShare(w.marks, now - w.at)) : w.dur > 0 ? Math.min(1, (now - w.at) / w.dur) : 1;
    done += w.chars * f;
    if (f < 1) break;
  }
  return Math.max(0, Math.min(1, done / totalChars));
}
