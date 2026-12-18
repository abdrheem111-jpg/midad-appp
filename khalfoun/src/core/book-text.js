// Khalfoun 5.4 «يعرف الكتاب»: making the text that comes out of a PDF readable again. PDF files keep
// letters where they are drawn, not in reading order, so Arabic often comes out broken:
//  - pieces of one line in the wrong order (numbers and «١-٢» reversed) → put back by position;
//  - presentation forms (ﻻ ﺍ ﻟ …) → plain letters (NFKC);
//  - the lam-alef ligature split backwards («األولى» for «الأولى»);
//  - whole lines kept in drawing order («يف» for «في») → reversed back, numbers kept;
//  - scanned pages with no text at all → marked for the eyes (OCR).
// Pure: no files, no PDF library. main/books/pdf-read.js gives it the pieces.

const ARABIC = /[\u0600-\u06FF\u0750-\u077F]/;
const ARABIC_G = /[\u0600-\u06FF\u0750-\u077F]/g;
const LATIN_G = /[A-Za-z]/g;
// drawing codes some PDF makers leave in the text (they are not letters or spaces)
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F]/g;
// what stays left-to-right inside a reversed Arabic line: digits, Latin words, simple maths
const LTR_RUN = /[0-9٠-٩A-Za-z]+(?:[.,:/×÷+\-=%][0-9٠-٩A-Za-z]+)*/g;

/** Plain, comparable Arabic: presentation forms undone, no tatweel or control characters, one space. */
export function cleanArabic(s) {
  let t = String(s ?? '').normalize('NFKC');
  t = t.replace(/\u0640/g, ''); // tatweel
  t = t.replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ');
  // lam-alef split backwards: alef + hamza-alef + lam  →  alef + lam + hamza-alef («األولى» → «الأولى»)
  t = t.replace(/ا([أإآ])ل/g, 'ال$1');
  return t.replace(/[ \t\u00A0]+/g, ' ').trim();
}

// common short words and how they look when a line was kept backwards
const SHORT = ['في', 'من', 'على', 'إلى', 'الى', 'عن', 'التي', 'الذي', 'هذا', 'هذه', 'مع', 'أن', 'ان', 'كان', 'او', 'أو', 'ما', 'لا', 'هو', 'هي'];
const SHORT_SET = new Set(SHORT);
const BACKWARDS = new Set(SHORT.map((w) => [...w].reverse().join('')).filter((w) => !SHORT_SET.has(w)));

/** True when the Arabic in this text reads backwards (more reversed short words than normal ones). */
export function looksReversed(text) {
  const words = String(text || '').split(/[\s.,:؛،؟!()«»]+/).filter(Boolean);
  let normal = 0; let back = 0;
  for (const w of words) { if (SHORT_SET.has(w)) normal += 1; else if (BACKWARDS.has(w)) back += 1; }
  return back >= 3 && back > normal * 2;
}

/** A line kept in drawing order → reading order; digits and Latin words keep their own order. */
export function reverseLine(line) {
  const rev = [...String(line || '')].reverse().join('');
  return rev.replace(LTR_RUN, (run) => [...run].reverse().join('')).replace(/[()[\]{}«»]/g, (b) => ({ '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '«': '»', '»': '«' })[b]);
}

/**
 * Pieces of text on a page (x, y = left/bottom in PDF units, w = width, h = font height) → lines,
 * top to bottom. A line with more Arabic than Latin is read right to left. A gap smaller than a
 * fifth of the letter height joins pieces without a space (a word split in two pieces).
 * @param {{str: string, x: number, y: number, w?: number, h?: number}[]} items
 * @returns {{text: string, y: number, h: number}[]}
 */
export function assembleLines(items) {
  const parts = (items || [])
    .filter((it) => it && typeof it.str === 'string' && Number.isFinite(it.x) && Number.isFinite(it.y))
    .map((it) => ({ ...it, str: it.str.replace(CONTROL, '') }))
    .filter((it) => it.str.trim())
    .map((it) => ({ str: it.str, x: it.x, y: it.y, w: Number.isFinite(it.w) ? it.w : it.str.length * (it.h || 10) * 0.5, h: Math.abs(it.h || 10) || 10 }));
  parts.sort((a, b) => b.y - a.y);
  const rows = [];
  for (const p of parts) {
    const row = rows.find((r) => Math.abs(r.y - p.y) <= Math.max(r.h, p.h) * 0.45);
    if (row) { row.items.push(p); row.h = Math.max(row.h, p.h); } else rows.push({ y: p.y, h: p.h, items: [p] });
  }
  rows.sort((a, b) => b.y - a.y);
  const out = [];
  for (const r of rows) {
    const all = r.items.map((i) => i.str).join('');
    const rtl = (all.match(ARABIC_G) || []).length >= (all.match(LATIN_G) || []).length;
    const seq = [...r.items].sort((a, b) => (rtl ? b.x + b.w - (a.x + a.w) : a.x - b.x));
    let text = '';
    let prev = null;
    for (const it of seq) {
      if (prev) {
        const gap = rtl ? prev.x - (it.x + it.w) : it.x - (prev.x + prev.w);
        const joinTight = gap < r.h * 0.2 && !/\s$/.test(text) && !/^\s/.test(it.str);
        text += joinTight ? '' : ' ';
      }
      text += it.str;
      prev = it;
    }
    const clean = cleanArabic(text);
    if (clean) out.push({ text: clean, y: r.y, h: r.h });
  }
  return out;
}

/** Lines of one page, fixed when the page reads backwards. */
export function fixPageLines(lines) {
  const all = lines.map((l) => l.text).join(' ');
  if (!looksReversed(all)) return lines;
  return lines.map((l) => ({ ...l, text: cleanArabic(reverseLine(l.text)) }));
}

/** A page with (almost) no letters is a picture: it needs the eyes (OCR). */
export function pageNeedsOcr(text) {
  const letters = (String(text || '').match(/[\u0600-\u06FFA-Za-z]/g) || []).length;
  return letters < 40;
}

/** Share of Arabic among the letters (0–1), to tell an Arabic book from an English one. */
export function arabicShare(text) {
  const a = (String(text || '').match(ARABIC_G) || []).length;
  const l = (String(text || '').match(LATIN_G) || []).length;
  return a + l ? a / (a + l) : 0;
}

export const hasArabic = (s) => ARABIC.test(String(s || ''));
