// What is written on the screen, as numbered lines with exact places: «read the document, not
// the pixels». The lines come from PowerPoint itself when it is in front (its own text and
// shape positions), else from Windows' OCR run twice — the Arabic engine and the English one —
// and merged by script (Arabic words from the Arabic engine, Latin letters, digits and maths
// symbols from the English engine, which reads them far better).
//
// Every line gets an id (L1, L2…) so Claude and the teacher's voice can point at «السطر الثاني»,
// «المعادلة», «L3-L5» and Khalfoun marks exactly that place. Pure code, no system calls.
//
// ScreenText: { at, source: 'ppt'|'ocr', app?, slide?: {index, count, title, notes, inShow},
//   languages?: string[], lines: [{ id, text, rect: {x,y,w,h}, lang: 'ar'|'en'|'math', source }] }

import { normalize } from './arabic.js';
import { cleanLine } from './screen-clean.js';

const AR_LETTER = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF]/;

export const hasArabic = (s) => AR_LETTER.test(String(s || ''));

/** 'ar' (Arabic words), 'math' (an equation or a calculation), else 'en'. */
export function classify(text) {
  const t = String(text || '').trim();
  if (!t) return 'en';
  const syms = (t.match(/[=+\-−×÷*/^√<>≤≥≠±²³]/g) || []).length;
  const digits = (t.match(/[0-9٠-٩]/g) || []).length;
  const letters = (t.match(/\p{L}/gu) || []).length;
  // a maths line: a relation or several operators, with digits or single-letter unknowns (x, س)
  const unknowns = (t.match(/(?:^|[^\p{L}])[a-zسصعxyz](?=[^\p{L}]|$)/gu) || []).length;
  if ((/[=<>≤≥≠]/.test(t) && (digits + unknowns) > 0) || (syms >= 2 && digits + unknowns >= 2 && letters <= Math.max(6, digits * 2))) return 'math';
  return hasArabic(t) ? 'ar' : 'en';
}

const boxOf = (w) => ({ x: w.x, y: w.y, w: w.w, h: w.h });
export function union(boxes) {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const b = Math.max(...boxes.map((v) => v.y + v.h));
  return { x, y, w: r - x, h: b - y };
}
const overlap1 = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
/** Intersection over the smaller box (0…1). */
export function overlapRatio(a, b) {
  const ix = overlap1(a.x, a.x + a.w, b.x, b.x + b.w);
  const iy = overlap1(a.y, a.y + a.h, b.y, b.y + b.h);
  const small = Math.min(a.w * a.h, b.w * b.h) || 1;
  return (ix * iy) / small;
}

function groupLines(words) {
  const m = new Map();
  for (const w of words || []) {
    if (!w || !String(w.text || '').trim()) continue;
    const k = w.line ?? 0;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push({ ...w });
  }
  return [...m.values()].map((ws) => ({ words: ws, box: union(ws.map(boxOf)) }));
}

const LATIN = /[A-Za-z]/;
const AR_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/;
const WEST_DIGIT = /[0-9]/;
/** A run of non-Arabic words that reads left to right: Latin letters, or Western digits (2x + 3, 12.5). Arabic-Indic numbers and maths (٣ + ٤ = ٧) read right to left on an Arabic page. */
const ltrRun = (run) => run.some((w) => LATIN.test(w.text)) || (run.some((w) => WEST_DIGIT.test(w.text)) && !run.some((w) => AR_INDIC.test(w.text)));
/** Lines with Arabic letters outnumber lines with Latin ones: the page reads right to left. */
export const pageIsRtl = (texts) => {
  let ar = 0; let lat = 0;
  for (const t of texts || []) { if (hasArabic(t)) ar += 1; else if (LATIN.test(t)) lat += 1; }
  return ar > lat;
};

/**
 * Words of one line in reading order: right to left for an Arabic line, with Latin/maths runs kept
 * left to right. Words far apart (a table's cells) are separate runs, so the cells keep the
 * columns' order. rtl: the page reads right to left (a line of numbers only, on an Arabic page).
 */
export function readingOrder(words, { rtl = false } = {}) {
  const ws = [...words];
  const arabic = ws.filter((w) => hasArabic(w.text)).length;
  if (!arabic && !(rtl && !ws.some((w) => LATIN.test(w.text)))) return ws.sort((a, b) => a.x - b.x);
  ws.sort((a, b) => b.x - a.x);
  const hs = ws.map((w) => w.h).filter((h) => h > 0).sort((a, b) => a - b);
  const cellGap = 2.5 * (hs.length ? hs[Math.floor(hs.length / 2)] : 20);
  const out = [];
  let run = [];
  const flush = () => { out.push(...(ltrRun(run) ? run.reverse() : run)); run = []; };
  let prev = null;
  for (const w of ws) {
    if (hasArabic(w.text)) { flush(); out.push(w); } else {
      if (run.length && prev && prev.x - (w.x + w.w) > cellGap) flush(); // another cell
      run.push(w);
    }
    prev = w;
  }
  flush();
  return out;
}

/**
 * Merges the Arabic engine's words with the English engine's (both in the same picture pixels).
 * The English engine turns Arabic into Latin junk, and the Arabic engine misreads x, 2x², «=»:
 * so an English word that sits on an Arabic word is dropped, and one that sits on a non-Arabic
 * word (or on nothing) wins. Lines are numbered again from 0, top to bottom.
 * @param {Array<{line:number,x:number,y:number,w:number,h:number,text:string}>} arWords
 * @param {Array<{line:number,x:number,y:number,w:number,h:number,text:string}>} enWords
 */
export function mergeOcr(arWords = [], enWords = []) {
  const lines = groupLines(arWords).map((l) => ({ ...l, words: l.words.map((w) => ({ ...w, lang: 'ar' })) }));
  for (const el of groupLines(enWords)) {
    // the Arabic line this English line belongs to: the same height band, overlapping or close
    // across (an equation the Arabic engine skipped sits right beside the Arabic words)
    const gap = (a, b) => Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
    const host = lines.find((l) => overlap1(l.box.y, l.box.y + l.box.h, el.box.y, el.box.y + el.box.h) >= 0.5 * Math.min(l.box.h, el.box.h)
      && gap(l.box, el.box) <= 2.5 * Math.max(l.box.h, el.box.h));
    const target = host || { words: [], box: el.box };
    for (const w of el.words) {
      if (hasArabic(w.text)) continue;
      const hits = target.words.filter((a) => overlapRatio(boxOf(a), boxOf(w)) > 0.3);
      // junk read from Arabic letters, or from Arabic-Indic digits (the English engine does not know ٠–٩)
      if (hits.some((a) => hasArabic(a.text) || AR_INDIC.test(a.text))) continue;
      target.words = target.words.filter((a) => !hits.includes(a));
      target.words.push({ ...w, lang: 'en' });
    }
    if (!host && target.words.length) lines.push(target);
    else if (host) host.box = union(host.words.map(boxOf));
  }
  const kept = lines.filter((l) => l.words.length).map((l) => ({ ...l, box: union(l.words.map(boxOf)) }));
  kept.sort((a, b) => a.box.y - b.box.y || b.box.x - a.box.x);
  const rtl = pageIsRtl(kept.map((l) => l.words.map((w) => w.text).join(' ')));
  const out = [];
  kept.forEach((l, i) => { for (const w of readingOrder(l.words, { rtl })) out.push({ ...w, line: i }); });
  return out;
}

/**
 * Lines in reading order: rows top to bottom (a pixel or two of difference is the same row), then
 * right to left on an Arabic page. Two text columns (an Arabic book's page) are read one column
 * after the other, the right one first; a full-width line (a title) ends a column section.
 * @param {Array<{text: string, rect: {x,y,w,h}}>} lines
 */
export function orderLines(lines, rtl = true) {
  const rows = [];
  for (const l of [...lines].sort((a, b) => a.rect.y - b.rect.y)) {
    const cy = l.rect.y + l.rect.h / 2;
    const row = rows.find((r) => Math.abs(r.cy - cy) <= Math.max(2, 0.4 * Math.min(r.h, l.rect.h)));
    if (row) row.items.push(l); else rows.push({ cy, h: l.rect.h, items: [l] });
  }
  rows.sort((a, b) => a.cy - b.cy);
  const byX = (a, b) => (rtl ? (b.rect.x + b.rect.w) - (a.rect.x + a.rect.w) : a.rect.x - b.rect.x);
  const flat = rows.flatMap((r) => r.items.sort(byX));
  return columnOrder(flat, rtl) || flat;
}

/** Two text columns → the lines of one column, then the other; null when the page is not two text columns. */
function columnOrder(lines, rtl) {
  if (lines.length < 6) return null;
  const x0 = Math.min(...lines.map((l) => l.rect.x)); const x1 = Math.max(...lines.map((l) => l.rect.x + l.rect.w));
  const width = x1 - x0;
  if (width <= 0) return null;
  // the widest vertical gap crossed by few lines, in the middle of the page
  const bin = Math.max(4, width / 200);
  const n = Math.ceil(width / bin);
  const cover = new Array(n).fill(0);
  // (a full-width line — a title, a footer — is not counted: it is where a column section ends)
  const narrow = lines.filter((l) => l.rect.w < 0.6 * width);
  for (const l of narrow) {
    const a = Math.floor((l.rect.x - x0) / bin); const b = Math.min(n - 1, Math.floor((l.rect.x + l.rect.w - x0 - 1) / bin));
    for (let i = Math.max(0, a); i <= b; i += 1) cover[i] += 1;
  }
  const limit = Math.max(1, Math.floor(narrow.length * 0.15));
  let best = null; let start = -1;
  for (let i = 0; i <= n; i += 1) {
    const low = i < n && cover[i] <= limit && i > n * 0.2 && i < n * 0.8;
    if (low && start < 0) start = i;
    if (!low && start >= 0) { if (!best || i - start > best.len) best = { from: start, len: i - start }; start = -1; }
  }
  const hs = lines.map((l) => l.rect.h).sort((a, b) => a - b);
  const mh = hs[Math.floor(hs.length / 2)] || 1;
  if (!best || best.len * bin < 2 * mh) return null;
  const gx0 = x0 + best.from * bin; const gx1 = gx0 + best.len * bin;
  const side = (l) => (l.rect.x + l.rect.w <= gx0 + bin ? 'left' : l.rect.x >= gx1 - bin ? 'right' : 'span');
  const left = lines.filter((l) => side(l) === 'left'); const right = lines.filter((l) => side(l) === 'right');
  // text columns, not a table: each side has several long lines of several words
  const texty = (ls, w) => ls.length >= 3 && ls.filter((l) => l.rect.w >= 0.5 * w && String(l.text).split(/\s+/).length >= 3).length >= 0.6 * ls.length;
  if (!texty(left, gx0 - x0) || !texty(right, x1 - gx1)) return null;
  const out = []; let section = [];
  const flush = () => {
    const first = section.filter((l) => side(l) === (rtl ? 'right' : 'left'));
    const second = section.filter((l) => side(l) === (rtl ? 'left' : 'right'));
    out.push(...first, ...second); section = [];
  };
  for (const l of lines) { if (side(l) === 'span') { flush(); out.push(l); } else section.push(l); }
  flush();
  return out;
}

/**
 * OCR words (physical pixels) → numbered lines in picture pixels.
 * @param {Array<{line:number,x:number,y:number,w:number,h:number,text:string}>} words
 * @param {{scale?: number, source?: string, max?: number}} [o] scale: physical pixels per picture pixel
 */
export function numberLines(words, { scale = 1, source = 'ocr', max = 120 } = {}) {
  const s = scale > 0 ? scale : 1;
  // invisible marks and presentation forms out of each word (OCR text is never turned around)
  const groups = groupLines((words || []).map((w) => (w && typeof w.text === 'string' ? { ...w, text: cleanLine(w.text, { repair: false }) } : w)));
  const rtl = pageIsRtl(groups.map((l) => l.words.map((w) => w.text).join(' ')));
  const out = [];
  for (const l of groups) {
    const text = readingOrder(l.words, { rtl }).map((w) => w.text).join(' ').trim();
    if (!text) continue;
    out.push({ text, rect: { x: Math.round(l.box.x / s), y: Math.round(l.box.y / s), w: Math.max(1, Math.round(l.box.w / s)), h: Math.max(1, Math.round(l.box.h / s)) }, lang: classify(text), source });
  }
  return orderLines(out, rtl).slice(0, max).map((l, i) => ({ id: `L${i + 1}`, ...l }));
}

/** The lines as Claude reads them: «L1 [ar] (x,y w×h) text». */
export function linesHint(lines, max = 90) {
  return (lines || []).slice(0, max).map((l) => `${l.id} [${l.lang}] (${l.rect.x},${l.rect.y} ${l.rect.w}×${l.rect.h}) ${l.text}`).join('\n');
}

const ORDINALS = [
  ['الاول', 1], ['اول', 1], ['الثاني', 2], ['ثاني', 2], ['الثالث', 3], ['ثالث', 3], ['الرابع', 4], ['رابع', 4], ['الخامس', 5], ['خامس', 5],
  ['السادس', 6], ['سادس', 6], ['السابع', 7], ['سابع', 7], ['الثامن', 8], ['ثامن', 8], ['التاسع', 9], ['تاسع', 9], ['العاشر', 10], ['عاشر', 10],
];
const FEM = { الاولي: 1, اولي: 1, الثانيه: 2, ثانيه: 2, الثالثه: 3, ثالثه: 3, الرابعه: 4, رابعه: 4, الخامسه: 5, خامسه: 5 };
const ordinalOf = (w) => {
  if (!w) return null;
  if (/^\d{1,2}$/.test(w)) return Number(w);
  if (/^(الاخير|اخير|الاخيره|اخيره|اخر)$/.test(w)) return -1;
  const o = ORDINALS.find(([k]) => k === w);
  return o ? o[1] : (FEM[w] || null);
};

const pad = (r, p) => ({ x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p });
const result = (sel, p = 0) => (sel.length ? { rect: pad(union(sel.map((l) => l.rect)), p), ids: sel.map((l) => l.id), text: sel.map((l) => l.text).join('\n') } : null);

/**
 * What «L3», «L2-L4», «السطر الثاني», «اخر سطر», «العنوان», «المعادله الثانيه» or a few words
 * of the text point at, among the lines. null when nothing fits.
 * @returns {{rect: {x:number,y:number,w:number,h:number}, ids: string[], text: string} | null}
 */
export function resolveTarget(lines, spec, { padding = 0 } = {}) {
  const ls = Array.isArray(lines) ? lines : [];
  if (!ls.length) return null;
  const raw = String(spec || '').trim();
  if (!raw) return null;
  const ids = /^L(\d{1,3})(?:\s*[-–]\s*L?(\d{1,3}))?$/i.exec(raw);
  if (ids) {
    const a = Number(ids[1]); const b = ids[2] ? Number(ids[2]) : a;
    return result(ls.slice(Math.min(a, b) - 1, Math.max(a, b)), padding);
  }
  const n = normalize(raw).replace(/\s+/g, ' ').trim();
  const words = n.split(' ');
  const pick = (list, k) => (k === -1 ? list.slice(-1) : list.slice(k - 1, k));
  // «السطر الثاني», «ثاني سطر», «اخر سطر», «السطر ٣»
  const li = words.findIndex((w) => /^(ال)?سطر$/.test(w));
  if (li >= 0) {
    const k = ordinalOf(words[li + 1]) ?? ordinalOf(words[li - 1]);
    if (k) return result(pick(ls, k), padding);
  }
  // «المعادله», «المعادله الثانيه», «اخر معادله»
  const mi = words.findIndex((w) => /^(ال)?(معادله|مساله|متباينه)$/.test(w));
  if (mi >= 0) {
    const maths = ls.filter((l) => l.lang === 'math');
    const k = ordinalOf(words[mi + 1]) ?? ordinalOf(words[mi - 1]) ?? 1;
    const sel = pick(maths, k);
    if (sel.length) return result(sel, padding);
  }
  if (words.some((w) => /^(ال)?عنوان$/.test(w))) return result([ls.find((l) => l.title) || ls[0]], padding);
  // a few words of the text: the first line that has them all (normalized, either order)
  const want = words.filter((w) => w.length > 1 || /\d/.test(w));
  if (!want.length) return null;
  const hit = ls.find((l) => { const t = ` ${normalize(l.text)} `; return want.every((w) => t.includes(w)); });
  return hit ? result([hit], padding) : null;
}

/**
 * PowerPoint's own text (slide points) → lines in physical screen pixels.
 * raw: { slideW, slideH, inShow, window?: {left,top,width,height} (points), edit?: {x0,y0,x1,y1} (pixels),
 *   shapes: [{ text, title?, left, top, width, height, paras?: [{text,left,top,width,height}] }] }
 * In a slide show the slide is centred in the window with bars (letterbox); in the normal view
 * PowerPoint gives the pixel corners of the slide itself (PointsToScreenPixels).
 * @param {object} raw
 * @param {{dpi?: number, screen?: {width: number, height: number}}} [view] dpi of the screen (96 × Windows scale), its physical size
 * @returns {{lines: Array<{text, rect, title?: boolean}>, frame: {x,y,w,h}} | null}
 */
export function officeRects(raw, { dpi = 96, screen = null } = {}) {
  const sw = Number(raw?.slideW); const sh = Number(raw?.slideH);
  if (!(sw > 0 && sh > 0) || !Array.isArray(raw.shapes)) return null;
  let ox; let oy; let k;
  const e = raw.edit;
  if (!raw.inShow && e && [e.x0, e.y0, e.x1, e.y1].every(Number.isFinite) && e.x1 > e.x0 && e.y1 > e.y0) {
    k = (e.x1 - e.x0) / sw; ox = e.x0; oy = e.y0;
  } else if (raw.window && [raw.window.left, raw.window.top, raw.window.width, raw.window.height].every(Number.isFinite)) {
    // PowerPoint gives the show window in points; whether they follow the Windows scale is not
    // certain on every PC, so with the screen's size known the reading that fits it is used
    const cands = [...new Set([dpi > 0 ? dpi : 96, 96])];
    const fit = (d) => (screen?.width > 0 ? Math.abs((raw.window.width * d) / 72 - screen.width) : 0);
    const px = cands.sort((a, b) => fit(a) - fit(b))[0] / 72;
    const W = raw.window.width * px; const H = raw.window.height * px;
    k = Math.min(W / sw, H / sh);
    ox = raw.window.left * px + (W - sw * k) / 2;
    oy = raw.window.top * px + (H - sh * k) / 2;
  } else return null;
  const rect = (b) => ({ x: Math.round(ox + b.left * k), y: Math.round(oy + b.top * k), w: Math.max(1, Math.round(b.width * k)), h: Math.max(1, Math.round(b.height * k)) });
  const ok = (b) => b && [b.left, b.top, b.width, b.height].every(Number.isFinite) && b.width > 0 && b.height > 0;
  const lines = [];
  for (const s of raw.shapes) {
    const paras = (Array.isArray(s.paras) ? s.paras : []).filter((p) => String(p.text || '').trim() && ok(p));
    if (paras.length) for (const p of paras) lines.push({ text: String(p.text).trim(), rect: rect(p), ...(s.title ? { title: true } : {}) });
    else if (String(s.text || '').trim() && ok(s)) lines.push({ text: String(s.text).replace(/\s+/g, ' ').trim(), rect: rect(s), ...(s.title ? { title: true } : {}) });
  }
  return { lines, frame: rect({ left: 0, top: 0, width: sw, height: sh }) };
}

/** Office lines (physical pixels) → numbered ScreenText lines in picture pixels. */
export function officeLines(lines, toPicture) {
  const out = (lines || []).map((l) => {
    const a = toPicture(l.rect.x, l.rect.y); const b = toPicture(l.rect.x + l.rect.w, l.rect.y + l.rect.h);
    return { text: l.text, rect: { x: a.x, y: a.y, w: Math.max(1, b.x - a.x), h: Math.max(1, b.y - a.y) }, lang: classify(l.text), source: 'ppt', ...(l.title ? { title: true } : {}) };
  });
  out.sort((a, b) => (b.title ? 1 : 0) - (a.title ? 1 : 0) || a.rect.y - b.rect.y || b.rect.x - a.rect.x);
  return out.map((l, i) => ({ id: `L${i + 1}`, ...l }));
}

/**
 * A fingerprint of a picture (BGRA bytes): the average brightness of a 64×36 grid, in 16 steps.
 * The same screen gives the same hash; a changed word changes its cell.
 */
export function screenHash(buf, width, height, gw = 64, gh = 36) {
  if (!buf || !(width > 0) || !(height > 0)) return '';
  let h = 0x811c9dc5;
  for (let gy = 0; gy < gh; gy += 1) {
    const y0 = Math.floor((gy * height) / gh); const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / gh));
    for (let gx = 0; gx < gw; gx += 1) {
      const x0 = Math.floor((gx * width) / gw); const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / gw));
      let sum = 0; let n = 0;
      const stepY = Math.max(1, Math.floor((y1 - y0) / 6)); const stepX = Math.max(1, Math.floor((x1 - x0) / 6));
      for (let y = y0; y < y1; y += stepY) {
        for (let x = x0; x < x1; x += stepX) {
          const i = (y * width + x) * 4;
          sum += buf[i] * 0.114 + buf[i + 1] * 0.587 + buf[i + 2] * 0.299; n += 1;
        }
      }
      const v = Math.min(15, Math.floor((n ? sum / n : 0) / 16));
      h ^= v + gx * 31 + gy * 977;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  }
  return `${width}x${height}:${h.toString(16)}`;
}

/** A small least-recently-used cache (readings of the same screen are not done twice). */
export class LruCache {
  constructor(size = 4) { this.size = size; this.map = new Map(); }
  get(k) {
    if (!this.map.has(k)) return undefined;
    const v = this.map.get(k); this.map.delete(k); this.map.set(k, v);
    return v;
  }
  set(k, v) {
    this.map.delete(k); this.map.set(k, v);
    while (this.map.size > this.size) this.map.delete(this.map.keys().next().value);
    return v;
  }
  clear() { this.map.clear(); }
}

/** How much to enlarge a crop before OCR so small letters reach a readable height (1–3×, within the engine's limit). */
export function upscaleFor(width, height, { medianH = 0, maxDim = 4000 } = {}) {
  const want = medianH > 0 ? Math.ceil(28 / medianH) : 2;
  const room = Math.floor(maxDim / Math.max(1, width, height));
  return Math.max(1, Math.min(3, want, room));
}

/** The median word height (physical pixels), 0 when there are no words. */
export function medianHeight(words) {
  const hs = (words || []).map((w) => w.h).filter((h) => h > 0).sort((a, b) => a - b);
  return hs.length ? hs[Math.floor(hs.length / 2)] : 0;
}

