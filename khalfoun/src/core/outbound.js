// 3.31: one privacy gate for everything that leaves the PC for Claude. Students' names from
// Khalfoun's own class list become «طالب N» in text (memory, screen text, the profile), and the
// words of a name are painted over in the screen picture itself. The real names stay on the PC:
// restoreNames turns «طالب N» back when Khalfoun writes or says it locally.

import { normalize } from './arabic.js';
import { redactNames, restoreNames } from './screen-state.js';

/** The class list first (its numbering is the one restoreNames uses), then any other names. */
export function namesFor(students = [], extra = []) {
  const out = [];
  const seen = new Set();
  for (const s of [...(students || []), ...(extra || [])]) {
    const v = String(s || '').trim();
    const k = normalize(v);
    if (!v || !k || seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  return out;
}

const HONORIFIC = /^\s*(?:صلى|صلي|عليه|عليها|رضي|ﷺ|\(ص\)|\(ع\))/;
const LETTER = { ا: '[اأإآٱ]', ي: '[يى]', ه: '[هة]', و: '[وؤ]' };
/** A name as a pattern: any hamza / ta marbuta spelling, vowel marks allowed, and a leading
 * «و / ف / ب / ل / ك» kept outside it («ومريم سعيد» → «وطالب ١»). */
function namePattern(name) {
  const n = normalize(name);
  if (n.length < 2) return null;
  const body = [...n].map((c) => (c === ' ' ? '\\s+' : `${LETTER[c] || c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\u064B-\\u0652\\u0640]*`)).join('');
  return new RegExp(`(?<![\\p{L}])((?:و|ف)?(?:ب|ل|ك)?)(?:ال)?${body}(?![\\p{L}])`, 'gu');
}

/**
 * Text that goes to Claude, with every known student's name hidden: full names first (longest
 * first), then a first name alone when only one student has it («أحمد ممتاز» → «طالب ٢ ممتاز»).
 * A first name two students share becomes «طالب» (it could be either). A name followed by an
 * honorific («محمد صلى الله عليه وسلم») is not a student.
 */
export function gateText(text, students = []) {
  let out = String(text ?? '');
  if (!students?.length) return out;
  const swap = (word, to) => {
    const re = namePattern(word);
    if (re) out = out.replace(re, (m, pre, at, all) => (HONORIFIC.test(all.slice(at + m.length)) ? m : `${pre}${to}`));
  };
  const list = students.map((s, i) => ({ s: String(s || '').trim(), i })).filter((x) => x.s).sort((a, b) => b.s.length - a.s.length);
  for (const { s, i } of list) swap(s, `طالب ${i + 1}`);
  const firsts = new Map();
  for (const { s, i } of list) {
    const parts = s.split(/\s+/);
    if (parts.length < 2 || normalize(parts[0]).length < 3) continue;
    const k = normalize(parts[0]);
    firsts.set(k, firsts.has(k) ? { word: parts[0], to: 'طالب' } : { word: parts[0], to: `طالب ${i + 1}` });
  }
  for (const { word, to } of firsts.values()) swap(word, to);
  return out;
}

const bare = (s) => normalize(String(s || '')).replace(/^ال(?=\S{3})/, '').trim();

/**
 * Boxes of the OCR words that are part of a student's name, to paint over in the screen picture
 * before it is sent. A word is covered when it equals one word (3 letters or more) of a name:
 * covering a common word by mistake is safe, sending a name is not.
 * @param {{text: string, x: number, y: number, w: number, h: number}[]} words
 * @returns {{x: number, y: number, w: number, h: number, why: string}[]}
 */
export function nameBoxes(words, students = []) {
  const parts = new Set();
  for (const s of students || []) for (const p of normalize(String(s || '')).split(/\s+/)) { const b = p.replace(/^ال(?=\S{3})/, ''); if (b.length >= 3) parts.add(b); }
  if (!parts.size) return [];
  const out = [];
  for (const w of words || []) {
    if (!w || ![w.x, w.y, w.w, w.h].every(Number.isFinite)) continue;
    const t = bare(w.text);
    if (!t || !parts.has(t)) continue;
    const pad = Math.max(2, Math.round(w.h * 0.25));
    out.push({ x: w.x - pad, y: w.y - pad, w: w.w + 2 * pad, h: w.h + 2 * pad, why: 'name' });
  }
  return out;
}

/**
 * An address in a tool's input that carries the class list out («https://…/?n=أحمد…،مريم…»): words hidden in
 * a page may ask for it. Two whole names of the list, or four first names; one name, or two first names of
 * men in a history lesson, can be an ordinary search.
 */
export function namesInAddress(value, students = [], depth = 0) {
  if (!students?.length || depth > 6 || !value) return false;
  if (typeof value === 'object') return Object.values(value).some((v) => namesInAddress(v, students, depth + 1));
  if (typeof value !== 'string' || !/^\s*https?:/i.test(value)) return false;
  let t = value;
  try { t = decodeURIComponent(value.replace(/\+/g, ' ')); } catch { /* as it is written */ }
  t = t.replace(/[_-]+/g, ' ');
  const whole = students.filter((s) => /\S\s+\S/.test(String(s).trim()) && redactNames(t, [s]).hits).length;
  return whole >= 2 || new Set(students.filter((s) => gateText(t, [s]) !== t).map((s) => normalize(String(s)).split(' ')[0])).size >= 4;
}

/**
 * «طالب ٣» back to the real name in what Claude asked a tool to do (on the PC only): every string
 * in the input, however deep, so a name Claude only knows as a number is written and said right.
 */
export function restoreDeep(value, students = [], depth = 0) {
  if (!students?.length || depth > 6) return value;
  if (typeof value === 'string') return /^\s*https?:/i.test(value) ? value : restoreNames(value, students); // (an address leaves the PC: no name is put in it)
  if (Array.isArray(value)) return value.map((v) => restoreDeep(v, students, depth + 1));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restoreDeep(v, students, depth + 1)]));
  return value;
}
