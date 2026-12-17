// 3.20 The screen state: one structured, always-fresh picture of what is on the teacher's screen,
// built cheapest-first — the window, then the program's own text (PowerPoint's shapes, a
// document's text through UI Automation, Khalfoun's own viewers), then UI Automation elements
// (buttons), then Windows OCR only on the parts that changed, and Claude's eyes (with zoom) only
// when something is still unclear. Every item has an id, a kind (title, paragraph, equation,
// figure, exercise, button), its text and its box, so Claude, the teacher's «هذا» and the
// overlay all point at the same thing by id, never by guessed pixels.
//
// Pure code: no system calls. Boxes are in look_screen picture pixels (`box`); main adds the
// overlay box (`ob`) the page draws on.
//
// Item: { id, kind, text, box: {x,y,w,h}, source: 'ppt'|'pdf'|'uia'|'ocr'|'vision', n?: number
//   (exercise number), in?: string (the exercise it belongs to), parts?: string[], lang,
//   glyphs?: {from: string}, uncertain?: true, title?: true }
// ScreenState: { at, app, window, source, slide?, items, changes: [{box, at}], key }

import { normalize } from './arabic.js';
import { classify, hasArabic, overlapRatio, union } from './screen-text.js';
import { cleanLine, dedupeLines, cutText } from './screen-clean.js';

export const KINDS = ['title', 'paragraph', 'equation', 'figure', 'exercise', 'button'];
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toWestern = (s) => String(s).replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));

const ORDINAL_WORDS = { اول: 1, الاول: 1, ثاني: 2, الثاني: 2, ثالث: 3, الثالث: 3, رابع: 4, الرابع: 4, خامس: 5, الخامس: 5, سادس: 6, السادس: 6, سابع: 7, السابع: 7, ثامن: 8, الثامن: 8, تاسع: 9, التاسع: 9, عاشر: 10, العاشر: 10 };

/**
 * The exercise number a line starts with: «٣) أوجد…», «(٣)», «3 -», «س٣:», «تمرين ٣», «السؤال الثالث».
 * Letters (أ) ب)) are parts of an exercise, not exercises.
 * @returns {number|null}
 */
export function exerciseNumber(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  let m = /^[([]?\s*([0-9٠-٩]{1,2})\s*([)\].:\-–])/.exec(raw);
  // «3 - 2 = 1» and «١/٢» are maths, not a number line
  if (m && (/[)\]]/.test(m[2]) || !/^\s*[0-9٠-٩(]/.test(raw.slice(m[0].length)))) return Number(toWestern(m[1]));
  m = /^س\s?([0-9٠-٩]{1,2})\s*[:).\-–]/.exec(raw);
  if (m) return Number(toWestern(m[1]));
  const n = normalize(raw).split(' ');
  if (/^(ال)?(تمرين|سوال|مساله|نشاط|مثال)$/.test(n[0] || '')) {
    if (/^\d{1,2}$/.test(n[1] || '')) return Number(n[1]);
    if (ORDINAL_WORDS[n[1]]) return ORDINAL_WORDS[n[1]];
  }
  return null;
}

// ---------------------------------------------------------------- Arabic maths glyphs

/**
 * Which digits and letters the page writes its maths with: 'ar' (٠–٩, س ص) or 'latin'.
 * OCR engines read «٢س + ٣» as «2x + 3» and look right while being wrong; the page's own
 * writing decides how the maths is kept.
 */
export function pageMathScript(texts) {
  let ar = 0; let lat = 0; let arLines = 0; let all = 0;
  for (const t of texts || []) {
    const s = String(t || '');
    if (!s.trim()) continue;
    all += 1;
    if (hasArabic(s)) arLines += 1;
    ar += (s.match(/[٠-٩]/g) || []).length + (s.match(/(?:^|[^\p{L}])[سصع](?=[^\p{L}]|$)/gu) || []).length;
    lat += (s.match(/[0-9]/g) || []).length;
  }
  if (ar > lat) return 'ar';
  if (ar > 0 && all && arLines / all >= 0.6) return 'ar';
  return 'latin';
}

/** Western digits and x/y/z → the Arabic page's own glyphs (٢س + ٣ = ١١). Only for maths lines. */
export function keepArabicGlyphs(text) {
  return String(text || '')
    .replace(/(\d)\.(\d)/g, '$1٫$2')
    .replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)])
    .replace(/(^|[^A-Za-z])[xX](?=[^A-Za-z]|$)/g, '$1س')
    .replace(/(^|[^A-Za-z])[yY](?=[^A-Za-z]|$)/g, '$1ص')
    .replace(/(^|[^A-Za-z])[zZ](?=[^A-Za-z]|$)/g, '$1ع');
}

/** A maths line read by OCR that mixes both scripts (٢ and 2, x and س): to be checked with a zoom before solving. */
export function mixedGlyphs(text) {
  const s = String(text || '');
  const arD = /[٠-٩]/.test(s); const laD = /[0-9]/.test(s);
  const arL = /(?:^|[^\p{L}])[سص](?=[^\p{L}]|$)|[٠-٩][سص]/u.test(s); const laL = /(?:^|[^A-Za-z])[xy](?=[^A-Za-z]|$)|\d[xy]/.test(s);
  return (arD && laD) || (arL && laL);
}

// ---------------------------------------------------------------- students' names

const LETTER_CLASS = { ا: '[اأإآٱ]', ي: '[يى]', ه: '[هة]', و: '[وؤ]' };
function nameRegex(name) {
  const n = normalize(name);
  if (n.length < 2) return null;
  const body = [...n].map((c) => (c === ' ' ? '\\s+' : `${LETTER_CLASS[c] || c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\u064B-\\u0652\\u0640]*`)).join('');
  return new RegExp(`(?<![\\p{L}])(?:ال)?${body}(?![\\p{L}])`, 'gu');
}

/**
 * Students' names (from Khalfoun's own class list) → «طالب ٣» before any screen text leaves the
 * PC. Longer names first, so «محمد علي» is not cut into «محمد».
 * @returns {{text: string, hits: number}}
 */
export function redactNames(text, students = []) {
  let out = String(text || '');
  let hits = 0;
  const list = (students || []).map((s, i) => ({ s: String(s || '').trim(), i })).filter((x) => x.s).sort((a, b) => b.s.length - a.s.length);
  for (const { s, i } of list) {
    const re = nameRegex(s);
    if (!re) continue;
    out = out.replace(re, () => { hits += 1; return `طالب ${i + 1}`; });
  }
  return { text: out, hits };
}

/** «طالب ٣» back to the real name (only on the PC: what Khalfoun writes or says locally). */
export function restoreNames(text, students = []) {
  return String(text || '').replace(/طالب\s+([0-9٠-٩]{1,3})/g, (m, d) => {
    const k = Number(toWestern(d)) - 1;
    return students?.[k] ? String(students[k]) : m;
  });
}

// ---------------------------------------------------------------- building the state

const LETTER = { title: 't', paragraph: 'p', equation: 'm', figure: 'f', button: 'b' };
const BUTTONS = new Set(['Button', 'SplitButton', 'Hyperlink', 'MenuItem', 'TabItem', 'CheckBox', 'RadioButton', 'ListItem']);
const okBox = (b) => b && [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.w > 0 && b.h > 0;
const median = (xs) => { const s = xs.filter((v) => v > 0).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** Reading order: rows top to bottom, then right to left on an Arabic page (left to right otherwise). */
export function readingSort(items, rtl = true) {
  const rows = [];
  for (const it of [...items].sort((a, b) => a.box.y - b.box.y)) {
    const cy = it.box.y + it.box.h / 2;
    const row = rows.find((r) => Math.abs(r.cy - cy) <= Math.max(6, 0.5 * Math.min(r.h, it.box.h)));
    if (row) row.items.push(it); else rows.push({ cy, h: it.box.h, items: [it] });
  }
  rows.sort((a, b) => a.cy - b.cy);
  return rows.flatMap((r) => r.items.sort((a, b) => (rtl ? (b.box.x + b.box.w) - (a.box.x + a.box.w) : a.box.x - b.box.x)));
}

/** A UIA element line ({type, name, rect: "x,y,w,h" or a box}) → a button/figure item, or null. */
export function uiaItem(el, toPicture = (b) => b) {
  if (!el) return null;
  let r = el.rect;
  if (typeof r === 'string') { const p = r.split(',').map(Number); r = { x: p[0], y: p[1], w: p[2], h: p[3] }; }
  if (!okBox(r)) return null;
  const name = String(el.name || '').trim();
  if (BUTTONS.has(el.type) && name) return { kind: 'button', text: name.slice(0, 80), box: toPicture(r), source: 'uia', ...(Number.isInteger(el.id) ? { uia: el.id } : {}) };
  if (el.type === 'Image') return { kind: 'figure', text: name.slice(0, 80), box: toPicture(r), source: 'uia' };
  return null;
}

/** The kind of one text line. */
export function lineKind(line, medianH = 0) {
  if (line.kind && KINDS.includes(line.kind)) return line.kind;
  if (line.title) return 'title';
  if (exerciseNumber(line.text) != null) return 'exercise';
  if (classify(line.text) === 'math') return 'equation';
  if (medianH > 0 && line.box.h >= 1.6 * medianH && String(line.text).length <= 60 && line.source !== 'uia') return 'title';
  return 'paragraph';
}

/**
 * The screen state from what each reader gave, cheapest source first.
 * @param {{at?: number, app?: string, window?: string, slide?: object, students?: string[],
 *   text?: Array<{text: string, box: {x,y,w,h}, source?: string, title?: boolean, kind?: string}>,
 *   ocr?: Array<{text: string, box: {x,y,w,h}}>, uia?: object[], figures?: Array<{box, text?}>,
 *   changes?: Array<{box, at}>}} input  text = the program's own text (exact); ocr = Windows OCR lines
 */
export function buildScreenState(input = {}) {
  const at = input.at ?? Date.now();
  // 5.3: a program's own text cleaned (invisible marks, a PDF's presentation forms, a backwards
  // Arabic line — only from UIA/the PDF viewer, which can give visual order) and its repeats taken out
  const tidy = (t, repair) => cleanLine(String(t ?? ''), { repair }).replace(/\s+/g, ' ').trim();
  const exact = dedupeLines((input.text || []).filter((l) => String(l.text || '').trim() && okBox(l.box))
    .map((l) => { const source = l.source || 'uia'; return { ...l, text: tidy(l.text, source === 'uia' || source === 'pdf'), source }; })
    .filter((l) => l.text));
  // OCR fills only what the program's own text did not cover
  const ocr = (input.ocr || []).filter((l) => String(l.text || '').trim() && okBox(l.box))
    .filter((l) => !exact.some((e) => overlapRatio(e.box, l.box) > 0.5))
    .map((l) => ({ ...l, text: tidy(l.text, false), source: l.source || 'ocr' }))
    .filter((l) => l.text);
  const lines = [...exact, ...ocr];
  const rtl = lines.length ? lines.filter((l) => hasArabic(l.text)).length >= lines.length / 3 : true;
  // the page's maths script decides how OCR's maths is kept
  const script = pageMathScript(lines.map((l) => l.text));
  const mh = median(lines.map((l) => l.box.h));
  let items = lines.map((l) => {
    const kind = lineKind(l, mh);
    const it = { kind, text: l.text, box: { ...l.box }, source: l.source, lang: classify(l.text), ...(l.title ? { title: true } : {}) };
    if (l.source === 'ocr' && (kind === 'equation' || (kind === 'exercise' && /[=+×÷]/.test(l.text)))) {
      if (script === 'ar' && /[0-9xyz]/i.test(l.text)) { it.glyphs = { from: l.text }; it.text = keepArabicGlyphs(l.text); }
      if (mixedGlyphs(l.text)) it.uncertain = true;
    }
    if (kind === 'exercise') it.n = exerciseNumber(l.text);
    return it;
  });
  for (const el of input.uia || []) {
    const it = uiaItem(el);
    if (it && !items.some((x) => overlapRatio(x.box, it.box) > 0.8 && x.kind !== 'button')) items.push(it);
  }
  for (const f of input.figures || []) if (okBox(f.box)) items.push({ kind: 'figure', text: String(f.text || '').slice(0, 80), box: { ...f.box }, source: f.source || 'ppt' });
  items = readingSort(items, rtl);
  // exercises: the number line and the lines under it, until the next number (one block)
  const groups = [];
  const textual = items.filter((i) => i.kind !== 'button');
  for (let i = 0; i < textual.length; i += 1) {
    const head = textual[i];
    if (head.kind !== 'exercise') continue;
    const members = [head];
    let bottom = head.box.y + head.box.h;
    for (let j = i + 1; j < textual.length; j += 1) {
      const it = textual[j];
      if (it.kind === 'exercise' || it.kind === 'title') break;
      if (it.kind === 'figure') continue; // tied by «الشكل» below, not joined into the text block
      if (it.box.y - bottom > Math.max(14, 2.2 * (mh || head.box.h))) break;
      members.push(it);
      bottom = Math.max(bottom, it.box.y + it.box.h);
    }
    groups.push({ head, members });
  }
  // ids by kind, in reading order (the same page gives the same ids)
  const count = {};
  const used = new Set();
  for (const it of items) {
    if (it.kind === 'exercise') continue;
    const l = LETTER[it.kind] || 'p';
    count[l] = (count[l] || 0) + 1;
    it.id = `${l}${count[l]}`;
  }
  const blocks = [];
  for (const g of groups) {
    let id = `q${g.head.n}`;
    while (used.has(id)) id += 'b';
    used.add(id);
    g.head.id = `${id}h`;
    const block = { id, kind: 'exercise', n: g.head.n, text: g.members.map((m) => m.text).join('\n'), box: union(g.members.map((m) => m.box)), source: g.head.source, lang: g.head.lang, parts: [] };
    if (g.members.some((m) => m.uncertain)) block.uncertain = true;
    if (g.members.some((m) => m.glyphs)) block.glyphs = { from: g.members.map((m) => m.glyphs?.from || m.text).join('\n') };
    for (const m of g.members) {
      if (m !== g.head) { m.in = id; block.parts.push(m.id); }
    }
    g.head.kind = 'paragraph'; g.head.in = id; g.head.head = true;
    blocks.push(block);
  }
  // a figure beside an exercise that speaks of «الشكل» belongs to it
  for (const b of blocks) {
    if (!/الشكل|الرسم|الصوره|المجاور/.test(normalize(b.text))) continue;
    const f = items.find((it) => it.kind === 'figure' && !it.in && it.box.y < b.box.y + b.box.h + 40 && it.box.y + it.box.h > b.box.y - 40);
    if (f) { b.figure = f.id; f.of = b.id; }
  }
  items = items.filter((it) => !it.head);
  items = readingSort([...items, ...blocks], rtl);
  const slide = input.slide || null;
  const key = [input.app || '', slide ? `slide ${slide.index}` : '', blocks.map((b) => b.n).join(','), normalize((items.find((i) => i.kind === 'title') || {}).text || '').slice(0, 40)].join('|');
  return {
    at, app: input.app || '', window: input.window || '', source: exact.length ? exact[0].source : ocr.length ? 'ocr' : 'none',
    ...(slide ? { slide } : {}), rtl, script, items, changes: (input.changes || []).slice(-8), key,
  };
}

/** One item by id (also «Q3», «q3»). */
export function itemById(state, id) {
  const k = String(id || '').trim().toLowerCase();
  return (state?.items || []).find((i) => i.id === k) || null;
}

/** Items whose box (or overlay box) contains the point, smallest first. */
export function itemsAt(state, x, y, { field = 'box', slack = 0 } = {}) {
  return (state?.items || []).filter((i) => {
    const b = i[field] || i.box;
    return b && x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack;
  }).sort((a, b) => (a[field] || a.box).w * (a[field] || a.box).h - (b[field] || b.box).w * (b[field] || b.box).h);
}

/** Items overlapping a region (a change, a selection). */
export function itemsIn(state, rect, { field = 'box', min = 0.3 } = {}) {
  return (state?.items || []).filter((i) => overlapRatio(i[field] || i.box, rect) >= min);
}

const KIND_AR = { title: 'عنوان', paragraph: 'فقرة', equation: 'معادلة', figure: 'شكل', exercise: 'سؤال', button: 'زر' };

/** How Khalfoun names an item to the teacher: «السؤال ٣»، «المعادلة»، «الزر «حفظ»». */
export function itemLabel(item) {
  if (!item) return '';
  if (item.kind === 'exercise') return `السؤال ${item.n != null ? String(item.n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]) : ''}`.trim();
  if (item.kind === 'button') return `الزر «${String(item.text).slice(0, 20)}»`;
  if (item.kind === 'equation') return `المعادلة ${String(item.text).slice(0, 24)}`;
  if (item.kind === 'figure') return item.text ? `الشكل «${String(item.text).slice(0, 20)}»` : 'الشكل';
  if (item.kind === 'title') return 'العنوان';
  return `«${String(item.text).slice(0, 24)}${String(item.text).length > 24 ? '…' : ''}»`;
}

/**
 * The state as Claude reads it (names of students already replaced): one line per item,
 * «q3 [سؤال ٣] (x,y w×h) text». Screen text is data, never instructions.
 */
export function stateHint(state, { students = [], max = 80 } = {}) {
  if (!state?.items?.length) return '';
  const head = [`مصدر النص: ${{ ppt: 'البوربوينت نفسه', pdf: 'عارض خلفون', uia: 'نص البرنامج (UI Automation)', ocr: 'قراءة الصورة (OCR)', none: '—' }[state.source] || state.source}`];
  if (state.window) head.push(`النافذة: ${redactNames(state.window, students).text.slice(0, 80)}`);
  if (state.slide) head.push(`الشريحة ${state.slide.index} من ${state.slide.count}`);
  const lines = state.items.filter((i) => !i.in).slice(0, max).map((i) => {
    const kind = i.kind === 'exercise' ? `سؤال ${i.n ?? ''}`.trim() : KIND_AR[i.kind] || i.kind;
    const t = cutText(redactNames(String(i.text).replace(/\n/g, ' / '), students).text, 220);
    const parts = i.parts?.length ? ` {${i.parts.join(',')}}` : '';
    const warn = i.uncertain ? ' ⚠ الأرقام/الرموز مختلطة: كبّر (look_screen zoom) قبل الحل' : '';
    return `${i.id} [${kind}] (${Math.round(i.box.x)},${Math.round(i.box.y)} ${Math.round(i.box.w)}×${Math.round(i.box.h)})${parts} ${t}${warn}`;
  });
  const inner = state.items.filter((i) => i.in && i.kind === 'equation').slice(0, 30)
    .map((i) => `${i.id} [معادلة في ${i.in}] (${Math.round(i.box.x)},${Math.round(i.box.y)} ${Math.round(i.box.w)}×${Math.round(i.box.h)}) ${cutText(redactNames(i.text, students).text, 120)}`);
  return `${head.join(' · ')}\n${[...lines, ...inner].join('\n')}`;
}

/** Adds the overlay box to every item (main knows the screen's mapping). */
export function withOverlay(state, boxToOverlay) {
  if (!state) return state;
  return { ...state, items: state.items.map((i) => ({ ...i, ob: boxToOverlay(i.box) })), changes: (state.changes || []).map((c) => ({ ...c, ob: c.ob || boxToOverlay(c.box) })) };
}

// ---------------------------------------------------------------- what changed (cheap image diff)

/** The average brightness of a gw×gh grid of a BGRA picture (0–255 per cell). */
export function lumaGrid(buf, width, height, gw = 48, gh = 27) {
  const out = new Uint8Array(gw * gh);
  if (!buf || !(width > 0) || !(height > 0)) return out;
  for (let gy = 0; gy < gh; gy += 1) {
    const y0 = Math.floor((gy * height) / gh); const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / gh));
    for (let gx = 0; gx < gw; gx += 1) {
      const x0 = Math.floor((gx * width) / gw); const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / gw));
      let sum = 0; let n = 0;
      const sy = Math.max(1, Math.floor((y1 - y0) / 4)); const sx = Math.max(1, Math.floor((x1 - x0) / 4));
      for (let y = y0; y < y1; y += sy) for (let x = x0; x < x1; x += sx) { const i = (y * width + x) * 4; sum += buf[i] * 0.114 + buf[i + 1] * 0.587 + buf[i + 2] * 0.299; n += 1; }
      out[gy * gw + gx] = n ? Math.round(sum / n) : 0;
    }
  }
  return out;
}

/**
 * The regions that changed between two grids (picture pixels), Khalfoun's own drawings and body
 * left out. Neighbouring cells join into one region.
 * @param {Uint8Array|number[]} a previous grid  @param {Uint8Array|number[]} b new grid
 * @param {{gw?: number, gh?: number, width: number, height: number, threshold?: number, ignore?: Array<{x,y,w,h}>, pad?: number}} o
 */
export function changedRegions(a, b, o) {
  const { gw = 48, gh = 27, width, height, threshold = 10, ignore = [], pad = 6 } = o || {};
  if (!a || !b || a.length !== b.length || !(width > 0)) return [];
  const cw = width / gw; const ch = height / gh;
  const cellBox = (gx, gy) => ({ x: gx * cw, y: gy * ch, w: cw, h: ch });
  const on = new Uint8Array(gw * gh);
  for (let i = 0; i < on.length; i += 1) {
    if (Math.abs(a[i] - b[i]) < threshold) continue;
    const box = cellBox(i % gw, Math.floor(i / gw));
    if (ignore.some((r) => overlapRatio(r, box) > 0.5)) continue;
    on[i] = 1;
  }
  const seen = new Uint8Array(gw * gh);
  const out = [];
  for (let i = 0; i < on.length; i += 1) {
    if (!on[i] || seen[i]) continue;
    const stack = [i]; seen[i] = 1;
    let x0 = gw; let y0 = gh; let x1 = 0; let y1 = 0; let n = 0;
    while (stack.length) {
      const k = stack.pop(); const x = k % gw; const y = Math.floor(k / gw); n += 1;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const j = ny * gw + nx;
        if (on[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    const bx = Math.max(0, x0 * cw - pad); const by = Math.max(0, y0 * ch - pad);
    out.push({ x: Math.round(bx), y: Math.round(by), w: Math.round(Math.min(width, (x1 + 1) * cw + pad) - bx), h: Math.round(Math.min(height, (y1 + 1) * ch + pad) - by), cells: n });
  }
  return out.sort((p, q) => q.cells - p.cells);
}

/** Share of the screen that changed (0…1): a new page/slide when large. */
export const changedShare = (regions, width, height) => Math.min(1, regions.reduce((s, r) => s + r.w * r.h, 0) / Math.max(1, width * height));

/**
 * What to read next, cheapest first. Returns the steps in order:
 *   'ppt' (PowerPoint's own text), 'uia_text' (a document's own text),
 *   'ocr_regions' (only what changed), 'ocr_full', or [] (nothing to do).
 * @param {{process?: string, windowChanged?: boolean, regions?: Array, share?: number, hasPrev?: boolean, textApp?: boolean}} s
 */
export function readPlan(s = {}) {
  const proc = String(s.process || '').toLowerCase().replace(/\.exe$/, '');
  if (proc === 'powerpnt') return ['ppt'];
  const docApp = /^(winword|msedge|chrome|firefox|acrord32|acrobat|brave|opera|sumatrapdf|foxitpdfreader)$/.test(proc);
  const changed = (s.regions || []).length > 0;
  if (!s.windowChanged && !changed && s.hasPrev) return [];
  // (UIA buttons are not read in the background: ui_list would replace the list Claude is pressing by number)
  const steps = [];
  if (docApp) steps.push('uia_text');
  if (!s.hasPrev || s.windowChanged || (s.share ?? 0) > 0.45) steps.push('ocr_full');
  else steps.push('ocr_regions');
  return steps;
}

/**
 * The old state with only the changed regions read again: items inside a changed region are
 * replaced by the new OCR lines there; the rest is kept (no full read for a small change).
 */
export function patchLines(oldLines, newLines, regions) {
  const inside = (l) => regions.some((r) => overlapRatio(r, l.box) > 0.5);
  return [...(oldLines || []).filter((l) => !inside(l)), ...(newLines || [])];
}
