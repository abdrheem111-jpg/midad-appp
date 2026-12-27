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
  // «س²», «٢½» first: NFKC alone makes them «س2» and «٢1/2»
  let t = String(s ?? '').replace(/[⁰¹²³⁴-⁹]+/g, (x) => `^${x.normalize('NFKC')}`).replace(/[₀-₉]+/g, (x) => `_${x.normalize('NFKC')}`)
    .replace(/([0-9٠-٩])?([¼-¾⅐-⅞])/g, (x, n, f) => `${n ? `${n} ` : ''}${f.normalize('NFKC').replace('\u2044', '/')}`).normalize('NFKC');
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

// ---- «لا» drawn as one shape: pdf.js gives its two letters the wrong way round («المعادالت», «ال يوجد»)
const WHOLE = { 'ال': 'لا', 'إال': 'إلا', 'أال': 'ألا', 'اال': 'الا', 'كال': 'كلا', 'الحظ': 'لاحظ', 'الحظي': 'لاحظي', 'الحظوا': 'لاحظوا', 'أعاله': 'أعلاه', 'ألن': 'لأن', 'ألنه': 'لأنه', 'ألنها': 'لأنها', 'ألنهما': 'لأنهما', 'ثالثة': 'ثلاثة', 'ثالثه': 'ثلاثه' };
// stems that are no other word in a maths book («طالب», «عالم», «الثالثة» stay as they are)
const STEMS = [['دالالت', 'دلالات'], ['داللة', 'دلالة'], ['عالمة', 'علامة'], ['عالمات', 'علامات'], ['عالقة', 'علاقة'], ['عالقات', 'علاقات'], ['أضالع', 'أضلاع'], ['اضالع', 'اضلاع'], ['ثالثي', 'ثلاثي'], ['ثالثون', 'ثلاثون'], ['ثالثاء', 'ثلاثاء'], ['أثالث', 'أثلاث'],
  ['خالل', 'خلال'], ['كالهما', 'كلاهما'], ['مالحظ', 'ملاحظ'], ['استدالل', 'استدلال'], ['اختالف', 'اختلاف'], ['سالسل', 'سلاسل'], ['إطالق', 'إطلاق'], ['تالميذ', 'تلاميذ'], ['متالزم', 'متلازم'], ['متالقي', 'متلاقي'], ['دوالر', 'دولار'], ['واليات', 'ولايات'], ['ميالد', 'ميلاد'], ['إسالم', 'إسلام'], ['هالل', 'هلال']];
function lamAlefWord(w) {
  const m = /^([وف]?)(.+)$/u.exec(w); const [, and, rest] = m || [null, '', w];
  if (WHOLE[w]) return WHOLE[w];
  if (and && WHOLE[rest]) return and + WHOLE[rest];
  let t = w.replace(/^([وف]?[بك]?)اال/, '$1الا').replace(/^([وف]?)الال/, '$1اللا');
  for (const [bad, good] of STEMS) { const at = t.indexOf(bad); if (at >= 0 && at <= 4 && /^[وف]?(?:[بكل]?ال|لل|[بكل])?$/.test(t.slice(0, at))) { t = t.slice(0, at) + good + t.slice(at + bad.length); break; } }
  // a long plural: «المعادالت», «الاحتماالت», «حاالت» («قالت» is short)
  if (/الت$/.test(t) && t.replace(/^[وف]?(?:[بك]?ال|لل)/, '').length >= 5) t = t.replace(/الت$/, 'لات');
  return t;
}
/** «لا يوجد», «المعادلات» out of «ال يوجد», «المعادالت» in every word of a text (call it only on a text that shows the sign: lamAlefBroken). */
export const fixLamAlef = (text) => String(text || '').replace(/[\u0621-\u064A]+/g, lamAlefWord);
const LAM_SIGN = /(?<![\u0621-\u064A])(?:[وف]?ال|إال|[وفبك]?اال[\u0621-\u064A]+|[\u0621-\u064A]{3,}الت)(?![\u0621-\u064A])/;
const RIGHT = /(?<!ا)لا(?!ل)/; // a right «لا» (the turned ones of «الدالالت», «لالحتمال» do not count)
/** This text holds the turned «لا» («ال» alone, «االحتمال», «المعادالت») and not one right «لا». */
export const lamAlefBroken = (text) => LAM_SIGN.test(String(text || '')) && !RIGHT.test(String(text || ''));
/** The pages of one file: when the file shows the sign, its pages without a right «لا» are repaired. */
export function repairPages(pages) {
  const texts = pages.map((p) => p.lines.map((l) => l.text).join(' '));
  if (!texts.some(lamAlefBroken)) return pages;
  return pages.map((p, i) => (p.ocr || RIGHT.test(texts[i]) ? p : { ...p, lines: p.lines.map((l) => ({ ...l, text: fixLamAlef(l.text) })) }));
}

/** A line kept in drawing order → reading order; digits and Latin words keep their own order. */
export function reverseLine(line) {
  const rev = [...String(line || '')].reverse().join('');
  return rev.replace(LTR_RUN, (run) => [...run].reverse().join('')).replace(/[()[\]{}«»]/g, (b) => ({ '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '«': '»', '»': '«' })[b]);
}

const NUM = /^[0-9٠-٩]{1,4}$/;
/**
 * A small raised number beside a letter is a power («س^٢»), a lowered one an index («س_١»); two numbers one over
 * the other at the height of a sign or a word between them are a fraction («٣/٤»). Without that sign or word they
 * stay as they are (a table, a sum in columns). Changes `parts` in place.
 */
function stackedMaths(parts) {
  const beside = (a, b, gap) => Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)) < gap;
  // a sum written in a column has its «+» on one side only
  const inLine = (sign, top, under) => !/^\s*[+\-−–×÷*]\s*$/.test(sign.str) || parts.some((q) => q !== sign && q !== top && q !== under && !q.gone && Math.abs(q.y - sign.y) < sign.h * 1.1 && beside(q, sign, sign.h * 1.5) && (q.x > sign.x) !== (top.x > sign.x));
  for (const top of parts.filter((p) => NUM.test(p.str.trim()))) {
    if (top.gone) continue;
    const mid = (p) => p.x + p.w / 2;
    const under = parts.find((p) => p !== top && !p.gone && !p.over && NUM.test(p.str.trim()) && Math.abs(p.h - top.h) < top.h * 0.2 && Math.abs(mid(p) - mid(top)) < top.h * 0.5 && top.y - p.y > top.h * 0.8 && top.y - p.y < top.h * 2.2);
    const line = under && parts.find((r) => r !== top && r !== under && !r.gone && !r.over && !NUM.test(r.str.trim()) && r.h >= top.h * 0.95 && top.y - r.y > r.h * 0.25 && top.y - r.y < r.h * 1.1 && r.y - under.y > r.h * 0.15 && r.y - under.y < r.h * 1.1 && beside(r, top, r.h * 1.2) && inLine(r, top, under));
    if (!line) continue;
    const x = Math.min(top.x, under.x); const w = Math.max(top.x + top.w, under.x + under.w) - x;
    Object.assign(top, { str: `${top.str.trim()}/${under.str.trim()}`, x, w, y: line.y, h: line.h, over: true });
    under.gone = true;
  }
  for (const p of parts) {
    if (p.gone || p.over || !NUM.test(p.str.trim())) continue;
    const base = parts.find((q) => q !== p && !q.gone && !q.up && p.h < q.h * 0.75 && beside(p, q, q.h * 0.35) && /[\p{L}\p{N})\]]\s*$|^\s*[)\]]/u.test(q.str) && p.x > q.x - q.h && Math.abs(p.y - q.y) > q.h * 0.1 && p.y - q.y < q.h * 0.75 && q.y - p.y < q.h * 0.45);
    if (!base) continue;
    Object.assign(p, { str: `${p.y > base.y ? '^' : '_'}${p.str.trim()}`, y: base.y, up: true });
  }
  for (let i = parts.length - 1; i >= 0; i -= 1) if (parts[i].gone) parts.splice(i, 1);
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
  stackedMaths(parts);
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
        const joinTight = (it.up || gap < r.h * 0.2) && !/\s$/.test(text) && !/^\s/.test(it.str) && !(it.over && /[0-9٠-٩]$/.test(text)) && !(prev.over && /^[0-9٠-٩]/.test(it.str)); // (٢ and ½ stay two numbers)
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
