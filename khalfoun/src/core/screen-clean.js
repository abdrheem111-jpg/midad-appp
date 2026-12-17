// Khalfoun 5.3 «يقرأ الشاشة صح»: the text a program gives about its own page (UI Automation in
// Edge/Chrome/Word, the clipboard, Khalfoun's own PDF viewer) is not always what a reader sees:
//   • Arabic PDFs (activity books) often store their letters as presentation forms (U+FB50–U+FDFF,
//     U+FE70–U+FEFF: «ﺍﻟﻤﻌﺎﺩﻟﺔ») and in visual order, so the text comes out with the letters
//     reversed («ﺔﻟﺩﺎﻌﻤﻟﺍ» / «ةلداعملا») — the brain then reads nonsense;
//   • invisible bidi and zero-width controls (U+200B–U+200F, U+202A–U+202E, U+2066–U+2069, U+FEFF)
//     split words so that «المعادلة» no longer matches anything;
//   • a browser's accessibility tree repeats text: a container's Name is the text of its children,
//     a table row comes as the row and again as its cells, the same line twice;
//   • long pages were cut in the middle of a word or a line.
// Everything here is pure (strings and boxes in, strings and boxes out), idempotent (cleaning
// twice = once) and never drops a digit or a maths symbol.

import { normalize } from './arabic.js';

// ---------------------------------------------------------------- invisible characters

// zero-width space/joiners/marks, bidi embeddings, overrides and isolates, word joiner and
// invisible maths operators, the Arabic letter mark, the BOM, the soft hyphen
const INVISIBLE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const ODD_SPACE = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;

/** Removes zero-width and bidi control characters; odd spaces become plain spaces. */
export function stripInvisible(s) {
  return String(s ?? '').replace(INVISIBLE, '').replace(ODD_SPACE, ' ');
}

// ---------------------------------------------------------------- presentation forms

const PRESENTATION = /[\uFB50-\uFDFF\uFE70-\uFEFE]/;
const PRESENTATION_G = /[\uFB50-\uFDFF\uFE70-\uFEFE]/g;

/** True when the text holds Arabic presentation forms (a PDF's glyphs, not letters). */
export const hasPresentationForms = (s) => PRESENTATION.test(String(s ?? ''));

/**
 * Presentation forms → the plain Arabic letters (NFKC, but only on those characters: NFKC on the
 * whole text would turn «س²» into «س2» and «½» into «1⁄2»). The isolated harakat forms lose the
 * space or tatweel NFKC puts before them.
 */
export function foldPresentationForms(s) {
  return String(s ?? '').replace(PRESENTATION_G, (c) => {
    const n = c.normalize('NFKC');
    return /^[\uFE70-\uFE7F]$/.test(c) ? n.replace(/^[ \u0640]/, '') : n;
  });
}

// The shape of each basic presentation form (U+FE80–U+FEFC): 'isol' | 'fina' | 'init' | 'medi'.
// Groups of the same letter run isolated, final[, initial, medial] (computed, not typed by hand).
const FORM = new Map();
{
  let base = null; let k = 0;
  for (let cp = 0xFE80; cp <= 0xFEFC; cp += 1) {
    const b = String.fromCodePoint(cp).normalize('NFKC');
    if (b === base) k += 1; else { base = b; k = 0; }
    FORM.set(cp, ['isol', 'fina', 'init', 'medi'][k] || 'isol');
  }
}
const formOf = (ch) => FORM.get(ch.codePointAt(0)) || null;

/**
 * What the shapes of a PDF's glyphs say about the order of the letters: in reading order a word
 * starts with an initial (or isolated) form and ends with a final one; written backwards it
 * starts with a final form and ends with an initial one.
 * @returns {{reversed: number, logical: number}} words that show each order
 */
export function formEvidence(s) {
  let reversed = 0; let logical = 0;
  for (const tok of String(s ?? '').split(/[^\uFE80-\uFEFC\u064B-\u0652\u0640]+/)) {
    const glyphs = [...tok].filter((c) => FORM.has(c.codePointAt(0)));
    if (glyphs.length < 2) continue;
    const first = formOf(glyphs[0]); const last = formOf(glyphs[glyphs.length - 1]);
    const rev = first === 'fina' || last === 'init';
    const log = first === 'init' || last === 'fina';
    if (rev && !log) reversed += 1;
    else if (log && !rev) logical += 1;
  }
  return { reversed, logical };
}

// ---------------------------------------------------------------- reversed Arabic (plain letters)

const AR_WORD = /[\u0621-\u064A\u0671-\u06D3\u064B-\u0652\u0670]+/g;
const reverseStr = (s) => [...s].reverse().join('');
// common words: as they are, and written backwards (a backwards one that is itself a word is left out).
// 5.3: no word whose reverse is itself a common word («كل»/«لك», «من»/«نم»): «شكرا لك» is not backwards
const COMMON = ['في', 'على', 'إلى', 'الى', 'عن', 'أن', 'هذا', 'هذه', 'التي', 'الذي', 'أوجد', 'اوجد', 'حل', 'احسب', 'اكتب', 'ثم', 'أو', 'بين', 'إذا', 'اذا', 'قيمة', 'العدد', 'المعادلة', 'الشكل', 'السؤال', 'التالية', 'التالي'];
const COMMON_SET = new Set(COMMON);
const COMMON_REV = new Set(COMMON.map(reverseStr).filter((w) => !COMMON_SET.has(w)));
// words a line (an exercise, an instruction) usually starts with
const STARTS = new Set(['أوجد', 'اوجد', 'حل', 'احسب', 'اكتب', 'أكمل', 'اكمل', 'ضع', 'اختر', 'قارن', 'بسط', 'جد', 'ما', 'في', 'إذا', 'اذا', 'من', 'إذا', 'لدى', 'إذا', 'استخدم', 'ارسم', 'عين', 'أي', 'كم']);

/**
 * How strongly a line of plain Arabic letters looks written backwards: a word that starts with
 * «ة» or «ى» (never possible in Arabic), a common word backwards («لح», «يف», «دجوأ»), «…لا» where
 * «ال…» was (weak: «مثلا» ends so too) — against the words that are clearly the right way round.
 * @returns {{reversed: number, logical: number, hard: number}} hard: words that start with «ة» or «ى»
 */
export function letterEvidence(s) {
  let reversed = 0; let logical = 0; let hard = 0;
  for (const raw of String(s ?? '').match(AR_WORD) || []) {
    const w = raw.replace(/[\u064B-\u0652\u0670]/g, '');
    if (w.length < 2) continue;
    if (/^[ةى]/.test(w)) { reversed += 1; hard += 1; }
    if (COMMON_REV.has(w)) reversed += 1;
    if (w.length >= 4 && w.endsWith('لا') && !w.startsWith('ال')) reversed += 0.5;
    if (COMMON_SET.has(w)) logical += 1;
    if (w.length >= 3 && w.startsWith('ال')) logical += 1;
    if (/[ةى]$/.test(w)) logical += 0.5;
  }
  return { reversed, logical, hard };
}

/**
 * True when the plain-letter evidence clearly says the line is backwards. 5.3: at least one hard
 * sign is needed (a word that starts with «ة» or «ى», impossible in Arabic): soft signs alone
 * («…لا», a common word backwards) turned correct lines such as «قل لك أولا شكرا لك».
 */
export function looksReversed(s) {
  const e = letterEvidence(s);
  return e.hard >= 1 && e.reversed >= 2 && e.reversed >= 2 * e.logical;
}

// LTR runs that a right-to-left display keeps in their own order: numbers (both digit sets, with
// their decimal/thousands/fraction separators) and Latin words, with powers
const LTR_RUN = /[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9\u00B2\u00B3\u00B9\u2070-\u2079]+(?:[.,\u066B\u066C/:][A-Za-z0-9\u0660-\u0669\u06F0-\u06F9]+)*/y;
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«', '﴾': '﴿', '﴿': '﴾' };

/** Characters with their combining marks kept after them (a reversed line must not put a haraka before its letter). */
function clusters(s) {
  const out = [];
  for (const ch of s) {
    if (/\p{M}/u.test(ch) && out.length) out[out.length - 1] += ch; else out.push(ch);
  }
  return out;
}

/**
 * A line in visual order (left to right on the screen) → reading order for a right-to-left line:
 * reversed, with numbers and Latin words kept as they are and brackets mirrored.
 */
export function visualToLogical(s) {
  const str = String(s ?? '');
  const pieces = [];
  let i = 0;
  while (i < str.length) {
    LTR_RUN.lastIndex = i;
    const m = LTR_RUN.exec(str);
    if (m && m.index === i && m[0].length) { pieces.push(m[0]); i += m[0].length; continue; }
    // one character (and the marks after it)
    const cp = str.codePointAt(i); const ch = String.fromCodePoint(cp);
    let piece = MIRROR[ch] || ch; i += ch.length;
    while (i < str.length && /\p{M}/u.test(String.fromCodePoint(str.codePointAt(i)))) { const mk = String.fromCodePoint(str.codePointAt(i)); piece += mk; i += mk.length; }
    pieces.push(piece);
  }
  return pieces.reverse().join('');
}

/** Each Arabic word's letters reversed, the words left where they are. */
export function reverseArabicWords(s) {
  return String(s ?? '').replace(/[\u0621-\u064A\u0671-\u06D3\uFE80-\uFEFC\u064B-\u0652\u0670]+/g, (w) => clusters(w).reverse().join(''));
}

/** How well a candidate reading reads: a usual first word, punctuation after words (not glued before them). */
function readsRight(x) {
  const t = foldPresentationForms(x).trim();
  const ws = t.match(AR_WORD) || [];
  let s = 0;
  if (STARTS.has(ws[0])) s += 1;
  if (/[.:؟?!]$/.test(t)) s += 0.5;
  if (/^[.:؟?!،]/.test(t)) s -= 0.5;
  // «:الثالث» — a colon or comma glued to the start of a word is the backwards order showing
  s -= 2 * (t.match(/(?:^|\s)[:،؛.؟!][\u0621-\u064A]/g) || []).length;
  return s;
}

/** Of the two ways to repair a backwards line (the whole line, or only each word's letters), the one that reads right. */
function chooseRepair(raw) {
  const whole = visualToLogical(raw);
  const words = reverseArabicWords(raw);
  return readsRight(words) > readsRight(whole) ? words : whole;
}

/**
 * The text a program gave, cleaned for reading: invisible controls out, presentation forms folded
 * to letters, and — only with repair, and only when the evidence is clear — a backwards Arabic
 * line put the right way round. Line by line; idempotent.
 * @param {string} s
 * @param {{repair?: boolean}} [o] repair: also fix backwards lines (a program's own text, not OCR)
 */
export function cleanLine(s, { repair = true } = {}) {
  const raw = stripInvisible(s);
  const plain = foldPresentationForms(raw);
  if (!repair) return plain;
  if (hasPresentationForms(raw)) {
    const e = formEvidence(raw);
    if (e.reversed >= 1 && (e.logical === 0 ? true : e.reversed >= 2 && e.reversed >= 2 * e.logical)) {
      const fixed = foldPresentationForms(chooseRepair(raw));
      if (!looksReversed(fixed)) return fixed;
    }
  }
  if (looksReversed(plain)) {
    const fixed = chooseRepair(plain);
    if (!looksReversed(fixed)) return fixed;
  }
  return plain;
}

/** cleanLine on every line of a text (the clipboard, a selection). */
export function cleanText(s, o = {}) {
  return String(s ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => cleanLine(l, o)).join('\n');
}

// ---------------------------------------------------------------- cutting long text

/**
 * Text cut to at most max characters at a line break or a space (never inside a word, a number
 * or a surrogate pair), with «…» when something was cut.
 */
export function cutText(s, max) {
  const t = String(s ?? '');
  if (!(max > 0)) return '';
  if (t.length <= max) return t;
  let end = max - 1; // room for «…»
  if (end > 0 && /[\uD800-\uDBFF]/.test(t[end - 1])) end -= 1;
  const head = t.slice(0, end);
  const nl = head.lastIndexOf('\n');
  if (nl >= end * 0.7) return `${head.slice(0, nl).trimEnd()}\n…`;
  const sp = head.search(/\s\S*$/);
  if (sp >= end * 0.6) return `${head.slice(0, sp).trimEnd()}…`;
  return `${head}…`;
}

// ---------------------------------------------------------------- repeated lines (UIA trees)

const keyOf = (t) => normalize(String(t || '')).replace(/\s+/g, '');
const area = (b) => Math.max(0, b.w) * Math.max(0, b.h);
function inter(a, b) {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ix * iy;
}
const inside = (child, parent) => area(child) > 0 && inter(child, parent) / area(child) >= 0.8;
const okBox = (b) => b && [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.w > 0 && b.h > 0;

/**
 * «X X» (the same words twice, a Name and its Value glued) → «X». Only for 2+ words each, and
 * never with a digit in it («١ ٢ ١ ٢» can be a real table row).
 */
export function collapseRepeat(text) {
  const t = String(text ?? '');
  const ws = t.trim().split(/\s+/);
  if (ws.length >= 4 && ws.length % 2 === 0 && !/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(t)) {
    const h = ws.length / 2;
    if (ws.slice(0, h).join(' ') === ws.slice(h).join(' ')) return ws.slice(0, h).join(' ');
  }
  return t;
}

/**
 * A program's lines with what its accessibility tree repeated taken out:
 *   • the same text twice in the same place → once;
 *   • a one-row container (a table row, a link with its label) and its pieces → the row, in the
 *     program's own order, so a table's cells stay with their row;
 *   • a block of several rows that repeats its lines → the lines (finer places);
 *   • a piece whose text is already inside its container → dropped.
 * Order is kept. Lines without a usable box are kept as they are.
 * @template {{text: string, box?: {x,y,w,h}, rect?: {x,y,w,h}}} L
 * @param {L[]} lines
 * @returns {L[]}
 */
export function dedupeLines(lines) {
  const ls = (lines || []).filter((l) => l && String(l.text ?? '').trim());
  const boxOf = (l) => (okBox(l.box) ? l.box : okBox(l.rect) ? l.rect : null);
  const info = ls.map((l) => ({ l, b: boxOf(l), k: keyOf(l.text) }));
  const drop = new Set();
  // 1. the same text in the same place
  for (let i = 0; i < info.length; i += 1) {
    if (drop.has(i) || !info[i].b) continue;
    for (let j = i + 1; j < info.length; j += 1) {
      if (drop.has(j) || !info[j].b || info[i].k !== info[j].k) continue;
      const o = inter(info[i].b, info[j].b) / Math.max(1, Math.min(area(info[i].b), area(info[j].b)));
      if (o > 0.5) drop.add(j);
    }
  }
  // 2. containers and their pieces (larger boxes first)
  const order = info.map((x, i) => i).filter((i) => info[i].b && !drop.has(i)).sort((a, c) => area(info[c].b) - area(info[a].b));
  for (const p of order) {
    if (drop.has(p)) continue;
    const P = info[p];
    if (!P.k) continue;
    const kids = order.filter((c) => c !== p && !drop.has(c) && info[c].k && area(info[c].b) < area(P.b) && inside(info[c].b, P.b) && P.k.includes(info[c].k));
    if (!kids.length) continue;
    const hs = kids.map((c) => info[c].b.h).sort((a, c) => a - c);
    const oneRow = P.b.h <= 1.6 * hs[Math.floor(hs.length / 2)];
    const covered = kids.reduce((n, c) => n + info[c].k.length, 0) / P.k.length;
    if (!oneRow && kids.length >= 2 && covered >= 0.8) drop.add(p); // a block: its lines are finer
    else for (const c of kids) drop.add(c); // a row (or a container that says more): the pieces go
  }
  return ls.filter((_, i) => !drop.has(i)).map((l) => {
    const t = collapseRepeat(l.text);
    return t === l.text ? l : { ...l, text: t };
  });
}

// ---------------------------------------------------------------- Khalfoun's own places

/**
 * Lines read from the pixels (OCR) that sit mostly on Khalfoun's own things (his body, bubble,
 * panels, drawings — when he was not hidden for the picture) are his, not the page's.
 * @param {Array<{box: {x,y,w,h}}>} lines  @param {Array<{x,y,w,h}>} own (same pixels as the lines)
 */
export function dropOwnLines(lines, own) {
  const rs = (own || []).filter(okBox);
  if (!rs.length) return lines || [];
  return (lines || []).filter((l) => {
    const b = l.box || l.rect;
    if (!okBox(b)) return true;
    const covered = rs.reduce((s, r) => s + inter(r, b), 0);
    return covered / area(b) < 0.5;
  });
}
