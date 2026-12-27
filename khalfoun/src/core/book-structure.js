// Khalfoun 5.4 «يعرف الكتاب»: a book's pages → units and lessons → small passages to search.
// Headings are found by their words («الوحدة الأولى»، «الدرس ١-٢»، «Unit 3»، «Lesson 2.1») and,
// for a lesson line without a number, by a bigger letter size. The contents pages (المحتويات /
// الفهرس) are recognised and not taken for lessons. Pure: no files.

import { cleanArabic } from './book-text.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const latinDigits = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
const ORDINALS = ['الاول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
  'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر'];
const fold = (s) => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

/** «الأولى» / «الثانية» / «٣» / «3» → 3, or null. */
export function ordinalNumber(word) {
  const w = fold(word).trim();
  const d = latinDigits(w).match(/^\(?(\d{1,2})\)?$/);
  if (d) return Number(d[1]);
  const base = w.replace(/ه$/, '').replace(/ي$/, '');
  for (let i = ORDINALS.length - 1; i >= 0; i -= 1) {
    const o = ORDINALS[i].replace(/ي$/, '');
    if (base === o || base === o.replace(/^ال/, '') || w === ORDINALS[i]) return i + 1;
  }
  if (/^(الاول|اولي|الاولي|اول)$/.test(w)) return 1;
  return null;
}

const UNIT_RE = /^(?:ال)?(وحد[ةه]|باب|Unit|UNIT|Chapter|CHAPTER)\s+(الحادي عشر|الثاني عشر|الثالث عشر|الرابع عشر|الخامس عشر|[^\s:：\-–—.]+)\s*[:：\-–—.]?\s*(.*)$/;
const LESSON_RE = /^(?:ال)?(درس|Lesson|LESSON)\s*(?:رقم\s*)?([(]?[0-9٠-٩]{1,2}(?:\s*[-–.]\s*[0-9٠-٩]{1,2})?[)]?|الحادي عشر|الثاني عشر|[^\s:：\-–—.]+)?\s*[:：\-–—.]?\s*(.*)$/;

/**
 * One line → a heading, or null.
 * @param {string} line @param {{h?: number, bodyH?: number}} [o]
 * @returns {{kind: 'unit'|'lesson', num: number|null, code: string, title: string}|null}
 */
export function headingOf(line, o = {}) {
  const t = cleanArabic(line);
  if (!t || t.length > 90) return null;
  if (/الفصل الدراسي|الدرس القادم|الدرس السابق|في هذا الدرس|هذه الوحده|هذه الوحدة|نهاية الدرس|نهايه الدرس/.test(t)) return null;
  const big = o.h && o.bodyH ? o.h >= o.bodyH * 1.12 : false;
  const u = t.match(UNIT_RE);
  if (u) {
    const num = ordinalNumber(u[2]);
    if (num == null) return null;
    if (/[.…·]{3,}\s*[0-9٠-٩]{1,3}\s*$/.test(u[3])) return null; // «الوحدة الأولى ........ ١٢» is a contents line
    const title = u[3].replace(/[.\s]+$/, '').trim();
    if (/^[0-9٠-٩\s]+$/.test(title)) return null;
    return { kind: 'unit', num, code: String(num), title };
  }
  const l = t.match(LESSON_RE);
  if (l && /[.…·]{3,}\s*[0-9٠-٩]{1,3}\s*$/.test(t)) return null; // a contents line
  if (l) {
    const raw = latinDigits(l[2] || '').replace(/[()\s]/g, '').replace(/[–.]/g, '-');
    let code = /^\d{1,2}(-\d{1,2})?$/.test(raw) ? raw : '';
    let num = code ? Number(code.split('-').pop()) : (l[2] ? ordinalNumber(l[2]) : null);
    if (!code && num) code = String(num);
    const title = (code || num ? l[3] : `${l[2] || ''} ${l[3] || ''}`).replace(/[.\s]+$/, '').trim();
    if (!code && !big) return null; // «الدرس» alone in a sentence is not a heading
    if (/^[0-9٠-٩\s]+$/.test(title)) return null;
    if (num == null && !title) return null;
    return { kind: 'lesson', num: num ?? null, code, title };
  }
  return null;
}

/** A contents page: its name, or many headings that end with a page number. */
export function isContentsPage(lines) {
  const texts = lines.map((l) => cleanArabic(l.text || l));
  if (texts.slice(0, 6).some((t) => /^(المحتويات|الفهرس|فهرس المحتويات|Contents|CONTENTS)$/.test(t.replace(/[:\s]+$/, '')))) return true;
  const withPage = texts.filter((t) => /(الوحد[ةه]|الدرس|Unit|Lesson)/.test(t) && /[.…·\s]{2,}[0-9٠-٩]{1,3}\s*$|\s[0-9٠-٩]{1,3}$/.test(t));
  return withPage.length >= 4;
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** A line without the page number beside it. */
const edgeText = (t) => String(t || '').replace(/^\s*[0-9٠-٩]{1,3}\s+|\s+[0-9٠-٩]{1,3}\s*$/g, '').trim();
/** Lines that come at the top or the bottom of three pages or more: the book's name, the unit's, the lesson's. */
function runningTitles(pages) {
  const seen = new Map();
  for (const p of pages) for (const t of new Set([...p.lines.slice(0, 2), ...p.lines.slice(-2)].map((l) => edgeText(l.text)))) if (t.length > 5) seen.set(t, (seen.get(t) || 0) + 1);
  return new Set([...seen].filter(([, n]) => n >= 3).map(([t]) => t));
}

/**
 * Pages → the book's sections (one per lesson; text before the first lesson of a unit is the unit's
 * own section; text before anything is «مقدمة»). Each section keeps its paragraphs with their page.
 * @param {{n: number, lines: {text: string, h?: number}[]}[]} pages
 */
export function structureBook(pages) {
  const bodyH = median(pages.flatMap((p) => p.lines.map((l) => l.h || 0)).filter((h) => h > 0)) || 0;
  const units = [];
  const sections = [];
  let unit = null;
  let cur = null;
  const open = (kind, h, page) => {
    const id = kind === 'unit' ? `u${unit.num ?? units.length}` : `u${unit?.num ?? 0}-l${h?.code || h?.num || sections.length}`;
    cur = { id: uniqueId(id), kind, unit: unit ? { num: unit.num, title: unit.title } : null, code: h?.code || '', num: h?.num ?? null, title: h?.title || '', pageFrom: page, pageTo: page, paras: [] };
    sections.push(cur);
    if (kind === 'lesson' && unit) unit.lessons.push(cur.id);
  };
  const used = new Set();
  const uniqueId = (id) => { let k = id; let i = 2; while (used.has(k)) { k = `${id}~${i}`; i += 1; } used.add(k); return k; };
  const running = runningTitles(pages);
  // the unit's or the lesson's name written again on its next pages is not a new one
  const again = (h, line) => {
    const same = (x, num) => x && num === h.num && (h.num != null || x.title === h.title) && (h.kind === 'unit' || x.code === h.code);
    const open = h.kind === 'unit' ? unit : cur?.kind === 'lesson' ? cur : null;
    const u = h.code.includes('-') ? Number(h.code.split('-')[0]) : unit?.num;
    if (same(open, open?.num) && (h.kind === 'unit' || !cur.unit || cur.unit.num === u)) {
      const title = h.title.replace(/\s+[0-9٠-٩]{1,3}$/, '');
      if (!open.title && title) { open.title = title; if (cur.kind === h.kind) cur.title = title; delete cur.titlePending; if (h.kind === 'unit' && cur.unit) cur.unit.title = title; }
      return true;
    }
    // a small line at the edge of the pages that names an earlier one (a footer that was not changed)
    return (running.has(edgeText(line.text)) || (line.h && bodyH && line.h < bodyH * 0.95)) && (h.kind === 'unit' ? units : sections.filter((x) => x.kind === 'lesson' && (!x.unit || x.unit.num === u))).some((x) => same(x, x.num));
  };
  for (const p of pages) {
    if (isContentsPage(p.lines)) continue;
    for (const [i, line] of p.lines.entries()) {
      const h = headingOf(line.text, { h: line.h, bodyH });
      if (h && again(h, line)) continue;
      // «١٣ الوحدة الثانية» at the edge of a page: its number and the running title
      if (!h && (running.has(edgeText(line.text)) || (/^\s*[0-9٠-٩]{1,3}\s/.test(line.text) && (i < 2 || i > p.lines.length - 3) && headingOf(edgeText(line.text))))) continue;
      if (h?.kind === 'unit') {
        unit = { num: h.num, title: h.title, lessons: [] };
        units.push(unit);
        open('unit', h, p.n);
        continue;
      }
      if (h?.kind === 'lesson') {
        // «١-٢» names the unit too: a lesson code from another unit starts that unit
        const u = h.code.includes('-') ? Number(h.code.split('-')[0]) : null;
        if (u && unit?.num !== u) { unit = units.find((x) => x.num === u) || { num: u, title: '', lessons: [] }; if (!units.includes(unit)) units.push(unit); }
        open('lesson', h, p.n);
        if (!cur.title) { cur.titlePending = true; }
        continue;
      }
      if (!cur) { cur = { id: uniqueId('intro'), kind: 'intro', unit: null, code: '', num: null, title: 'مقدمة', pageFrom: p.n, pageTo: p.n, paras: [] }; sections.push(cur); }
      // a lesson heading with no title on its line takes the next short line as its title
      if (cur.titlePending) { delete cur.titlePending; if (line.text.length <= 70) { cur.title = line.text; continue; } }
      const last = cur.paras[cur.paras.length - 1];
      if (last && last.page === p.n && !/[.؟!:]$/.test(last.text)) last.text += ` ${line.text}`;
      else cur.paras.push({ page: p.n, text: line.text });
      cur.pageTo = p.n;
    }
  }
  for (const s of sections) delete s.titlePending;
  return { units: units.map((u) => ({ num: u.num, title: u.title, lessons: u.lessons })), sections: sections.filter((s) => s.paras.length || s.kind === 'lesson') };
}

/** Sentences of a paragraph (kept whole when possible). */
export function sentences(text) {
  return String(text || '').split(/(?<=[.؟!?])\s+|(?<=[:؛])\s+(?=\S{2,})/).map((s) => s.trim()).filter(Boolean);
}

/**
 * A section → passages of about `size` letters, cut at sentence ends, each with the page it starts on.
 * The lesson's name goes first in every passage, so a search on the lesson's words finds them all.
 */
export function chunkSection(section, { size = 700 } = {}) {
  const head = [section.unit?.title ? `الوحدة ${section.unit.num ?? ''}: ${section.unit.title}` : '', section.kind === 'lesson' ? `الدرس ${section.code || ''} ${section.title || ''}` : section.title].filter((x) => x && x.trim()).join(' — ').replace(/\s+/g, ' ').trim();
  const out = [];
  let buf = '';
  let page = null;
  const push = () => { if (buf.trim()) out.push({ id: `${section.id}#${out.length + 1}`, section: section.id, page, text: buf.trim(), head }); buf = ''; page = null; };
  for (const p of section.paras) {
    for (const s of sentences(p.text)) {
      if (buf && buf.length + s.length + 1 > size) push();
      if (page == null) page = p.page;
      buf += (buf ? ' ' : '') + s;
      while (buf.length > size * 1.5) { const cut = buf.lastIndexOf(' ', size); const at = cut > size / 2 ? cut : size; const rest = buf.slice(at).trim(); buf = buf.slice(0, at); push(); buf = rest; page = p.page; }
    }
  }
  push();
  return out;
}
