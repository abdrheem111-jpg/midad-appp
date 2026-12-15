// 3.20 «هذا»، «هذي»، «هني»، «السؤال الثاني»، «الشكل اللي فوق»: what the teacher points at,
// resolved from the screen state (core/screen-state.js) and what he just did — the text he
// selected, where the mouse rested, what changed on the screen last, the slide/page in front,
// and the last thing Khalfoun drew. Ordinals and positions come from the screen's own order.
// When the two best guesses are close, Khalfoun asks one short two-choice question instead of
// guessing («تقصد السؤال ٣ ولا الشكل؟»). Pure code.

import { normalize } from './arabic.js';
import { itemsAt, itemsIn, itemLabel } from './screen-state.js';
import { union } from './screen-text.js';

const DEICTIC = new Set(['هذا', 'هذي', 'هذه', 'هاذا', 'هاذي', 'هذاك', 'هذيك', 'ذا', 'ذي', 'هنا', 'هني', 'هنيه', 'هناك', 'هذول', 'هذولا', 'هذولي', 'هاذ', 'هذ']);
const KIND_WORDS = [
  [/^(ال)?(سوال|تمرين|مساله|نشاط|مثال)$/, 'exercise'],
  [/^(ال)?(معادله|متباينه|عمليه)$/, 'equation'],
  [/^(ال)?(شكل|رسمه|رسم|صوره|مخطط|جدول)$/, 'figure'],
  [/^(ال)?عنوان$/, 'title'],
  [/^(ال)?(فقره|سطر|جمله|كلام)$/, 'paragraph'],
  [/^(ال)?(زر|زرار|ايقونه)$/, 'button'],
  [/^(ال)?(شريحه|سلايد|صفحه)$/, 'slide'],
];
const ORD = { اول: 1, الاول: 1, الاولي: 1, اولي: 1, ثاني: 2, الثاني: 2, الثانيه: 2, ثانيه: 2, ثالث: 3, الثالث: 3, الثالثه: 3, ثالثه: 3, رابع: 4, الرابع: 4, الرابعه: 4, خامس: 5, الخامس: 5, الخامسه: 5, سادس: 6, السادس: 6, سابع: 7, السابع: 7, ثامن: 8, الثامن: 8, تاسع: 9, التاسع: 9, عاشر: 10, العاشر: 10 };
const LAST = /^(ال)?(اخير|اخيره)$/;
const POS = [[/^(فوق|الفوق|فوقاني|الفوقاني|العلوي|اعلي)$/, 'above'], [/^(تحت|التحت|تحتاني|التحتاني|السفلي|اسفل)$/, 'below'], [/^(اليمين|يمين|اليمني)$/, 'right'], [/^(اليسار|يسار|اليسري)$/, 'left']];

/**
 * What a sentence points at, or null when it points at nothing on the screen.
 * @returns {{deictic: boolean, kind: string|null, ordinal: number|null, position: string|null} | null}
 */
export function parseDeixis(text) {
  // «بالسؤال»، «للشكل»، «والمعادلة»: the little prefix off before «ال»
  const w = normalize(String(text || '')).split(' ').filter(Boolean).map((x) => x.replace(/^(?:و|ف)?لل(?=..)/, 'ال').replace(/^(?:و|ف)?(?:ب|ل|ك)?(?=ال)/, ''));
  if (!w.length) return null;
  const deictic = w.some((x) => DEICTIC.has(x));
  let kind = null; let ordinal = null; let position = null;
  for (let i = 0; i < w.length; i += 1) {
    const k = KIND_WORDS.find(([re]) => re.test(w[i]));
    // the first kind word, unless a later one has its number («سؤال شبيه بالسؤال الثاني»)
    if (k && (!kind || ordinal == null)) {
      const nx = w[i + 1]; const pv = w[i - 1];
      let o = null;
      if (/^\d{1,2}$/.test(nx || '')) o = Number(nx);
      else if (ORD[nx]) o = ORD[nx];
      else if (LAST.test(nx || '') || /^(اخر)$/.test(pv || '')) o = -1;
      else if (ORD[pv] && /^[^ا]/.test(pv)) o = ORD[pv]; // «ثاني سؤال»
      if (!kind || o != null) { kind = k[1]; ordinal = o; }
    }
    const p = POS.find(([re]) => re.test(w[i]));
    if (p && !position) position = p[1];
  }
  // «فوق» alone is not a reference («ارفعه فوق»): only with a kind or «اللي»
  if (position && !kind && !w.includes('اللي')) position = null;
  if (!deictic && !kind) return null;
  return { deictic, kind, ordinal, position };
}

const decay = (age, half) => (age < 0 ? 1 : 0.5 ** (age / half));
const center = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const contains = (o, i) => o !== i && i.in === o.id;
const VIA_AR = { ink: 'رسمه بالقلم حوله', said: 'خلفون ذكره قبل شوي', selection: 'النص المحدد', cursor: 'الماوس واقف عليه', change: 'آخر شي تغيّر في الشاشة', focus: 'الشريحة/الصفحة اللي قدامه', drawn: 'آخر شي رسمه خلفون', order: 'ترتيبه في الشاشة', only: 'الوحيد من نوعه' };

function kindPool(state, kind) {
  const items = state?.items || [];
  if (!kind) return items;
  if (kind === 'paragraph') return items.filter((i) => i.kind === 'paragraph' || i.kind === 'title');
  return items.filter((i) => i.kind === kind);
}

/** The slide or page in front, as one item (for «الشريحة» / «هذي الصفحة»). */
function wholeScreen(state) {
  const items = (state?.items || []).filter((i) => !i.in && i.kind !== 'button');
  if (!items.length) return null;
  const title = items.find((i) => i.kind === 'title');
  return { id: 'screen', kind: 'slide', text: items.map((i) => i.text).join('\n').slice(0, 1500), box: union(items.map((i) => i.box)), label: state.slide ? `الشريحة ${state.slide.index}` : title ? `الصفحة «${title.text.slice(0, 24)}»` : 'الصفحة' };
}

/** The item the screen is about when nothing else says: the slide's one exercise, else its title. */
export function defaultFocus(state) {
  const ex = kindPool(state, 'exercise');
  if (ex.length === 1) return ex[0];
  // a slide is about its title; a page full of exercises has no one focus
  return state?.slide || !ex.length ? kindPool(state, 'title')[0] || null : null;
}

/**
 * @param {{deictic, kind, ordinal, position}} ref from parseDeixis
 * @param {object} state the screen state
 * @param {{selection?: {text: string, box?: object, at: number}, cursor?: {x: number, y: number, dwellMs: number, at: number, weight?: number},
 *   ink?: {box: object, at: number, shape: string},
 *   changes?: Array<{box: object, at: number}>, focus?: string, drawn?: {box: object, at: number}, now?: number}} signals
 * @param {{field?: 'box'|'ob'}} [o] which boxes the signals are in (the page uses overlay boxes)
 * @returns {{item: object, score: number, via: string[], candidates: Array, ask: null | {question: string, options: object[]}} | null}
 */
export function resolveDeixis(ref, state, signals = {}, { field = 'box' } = {}) {
  if (!ref || !state) return null;
  const now = signals.now ?? Date.now();
  const B = (i) => i[field] || i.box;
  if (ref.kind === 'slide') {
    const s = wholeScreen(state);
    return s ? { item: s, score: 1, via: ['focus'], candidates: [], ask: null } : null;
  }
  const pool = kindPool(state, ref.kind);
  const done = (item, via, score = 0.95) => ({ item, score, via, candidates: [{ item, score, via }], ask: null });
  // 1. by order: «السؤال الثالث», «آخر معادلة»
  if (ref.ordinal != null && pool.length) {
    if (ref.kind === 'exercise' && ref.ordinal > 0) { const byN = pool.find((i) => i.n === ref.ordinal); if (byN) return done(byN, ['order']); }
    const k = ref.ordinal === -1 ? pool.length - 1 : ref.ordinal - 1;
    if (pool[k]) return done(pool[k], ['order']);
    return null;
  }
  // 2. by position: «الشكل اللي فوق», «المعادلة اللي تحت»
  if (ref.position && pool.length) {
    const cur = signals.cursor && now - signals.cursor.at < 15000 ? signals.cursor : null;
    const anchor = cur ? { x: cur.x, y: cur.y } : null;
    const c = (i) => center(B(i));
    let list = pool;
    if (anchor) {
      const side = { above: (p) => p.y < anchor.y, below: (p) => p.y > anchor.y, right: (p) => p.x > anchor.x, left: (p) => p.x < anchor.x }[ref.position];
      const near = pool.filter((i) => side(c(i)) && !itemsAt(state, anchor.x, anchor.y, { field }).includes(i));
      if (near.length) list = near.sort((a, b) => Math.hypot(c(a).x - anchor.x, c(a).y - anchor.y) - Math.hypot(c(b).x - anchor.x, c(b).y - anchor.y));
      if (near.length) return done(list[0], ['order', 'cursor']);
    }
    const sorted = [...pool].sort((a, b) => ({ above: c(a).y - c(b).y, below: c(b).y - c(a).y, right: c(b).x - c(a).x, left: c(a).x - c(b).x }[ref.position]));
    return done(sorted[0], ['order']);
  }
  if (pool.length === 1 && ref.kind) return done(pool[0], ['only']);
  // 3. by what the teacher just did: each signal votes, agreeing signals add up (noisy-or)
  const votes = new Map(); // item → { p: product of (1 - s), via: Set }
  const vote = (item, s, via) => {
    if (!item || s <= 0) return;
    const v = votes.get(item) || { q: 1, via: new Set() };
    v.q *= 1 - Math.min(0.99, s);
    v.via.add(via);
    votes.set(item, v);
  };
  const pseudo = [];
  const sel = signals.selection;
  if (sel && String(sel.text || '').trim() && now - sel.at < 60000) {
    const s = 1.0 * decay(now - sel.at, 30000);
    let hits = sel.box ? itemsIn(state, sel.box, { field, min: 0.3 }) : [];
    const nt = normalize(sel.text);
    if (!hits.length && nt.length >= 3) hits = (state.items || []).filter((i) => normalize(i.text).includes(nt));
    hits = hits.sort((a, b) => B(a).w * B(a).h - B(b).w * B(b).h);
    if (hits.length) { vote(hits[0], s, 'selection'); for (const h of hits.slice(1)) if (contains(h, hits[0])) vote(h, s * 0.6, 'selection'); }
    else { const p = { id: 'sel', kind: 'selection', text: String(sel.text).slice(0, 600), box: sel.box || null, label: `«${String(sel.text).slice(0, 24)}»` }; pseudo.push(p); vote(p, s, 'selection'); }
  }
  const cur = signals.cursor;
  if (cur && cur.dwellMs >= 450 && now - cur.at < 12000) {
    const s = 0.85 * decay(now - cur.at, 8000) * Math.min(1, cur.dwellMs / 900 + 0.3) * (cur.weight ? Math.min(1.15, 0.55 + cur.weight * 0.6) : 1);
    const at = itemsAt(state, cur.x, cur.y, { field, slack: 14 });
    if (at.length) { vote(at[0], s, 'cursor'); for (const p of at.slice(1)) vote(p, s * 0.6, 'cursor'); }
  }
  // 3.33: a circle, a line under or an arrow drawn with his pen: the strongest «هذا»
  const ink = signals.ink;
  if (ink?.box && now - ink.at < 60000) {
    const s = 0.98 * decay(now - ink.at, 30000);
    const hits = itemsIn(state, ink.box, { field, min: ink.shape === 'circle' ? 0.5 : 0.25 }).sort((a, b) => B(a).w * B(a).h - B(b).w * B(b).h);
    if (hits.length) vote(hits[0], s, 'ink');
  }
  for (const ch of signals.changes || []) {
    if (!ch?.box || now - ch.at > 45000) continue;
    const s = 0.6 * decay(now - ch.at, 20000);
    const hits = itemsIn(state, ch[field === 'ob' ? 'ob' : 'box'] || ch.box, { field, min: 0.3 });
    const top = hits.filter((h) => !h.in);
    for (const h of (top.length ? top : hits).slice(0, 2)) vote(h, s, 'change');
  }
  const focus = signals.focus ? (state.items || []).find((i) => i.id === signals.focus) : defaultFocus(state);
  if (focus) vote(focus, 0.35, 'focus');
  const dr = signals.drawn;
  if (dr?.box && now - dr.at < 180000) {
    const hits = itemsIn(state, dr.box, { field, min: 0.3 });
    if (hits.length) vote(hits[0], 0.3 * decay(now - dr.at, 90000), 'drawn');
  }
  let cands = [...votes.entries()].map(([item, v]) => ({ item, score: 1 - v.q, via: [...v.via] }));
  if (ref.kind) cands = cands.map((c) => (pool.includes(c.item) || c.item.kind === 'selection' ? c : { ...c, score: c.score * 0.4 }));
  // a line inside an exercise and the exercise itself: «هذا السؤال» wants the exercise, else the smaller one
  cands.sort((a, b) => b.score - a.score);
  if (!cands.length || cands[0].score < 0.15) {
    // «هذي المعادلة» with nothing to go on: ask which; «المعادلة» alone (no «هذا»): leave it to Claude
    if (ref.kind && ref.deictic && pool.length > 1) return { item: pool[0], score: 0.2, via: ['order'], candidates: [{ item: pool[0], score: 0.2, via: ['order'] }], ask: twoChoice(pool[0], pool[1]) };
    return null;
  }
  const [a, b] = cands;
  const related = b && (contains(a.item, b.item) || contains(b.item, a.item));
  if (b && !related && b.score >= 0.25 && a.score - b.score < 0.12) return { item: a.item, score: a.score, via: a.via, candidates: cands.slice(0, 4), ask: twoChoice(a.item, b.item) };
  return { item: a.item, score: a.score, via: a.via, candidates: cands.slice(0, 4), ask: null };
}

const labelOf = (i) => i.label || itemLabel(i);
function twoChoice(x, y) {
  return { question: `تقصد ${labelOf(x)} ولا ${labelOf(y)}؟`, options: [x, y] };
}

/** The teacher's answer to the two-choice question: «الأول»، «الثاني»، «المعادلة»، «السؤال ٣». */
export function answerChoice(text, ask) {
  if (!ask?.options?.length) return null;
  const t = normalize(String(text || ''));
  if (/(^| )(الاول|الاولي|اول|واحد|1|اللي قبل)( |$)/.test(t)) return ask.options[0];
  if (/(^| )(الثاني|الثانيه|ثاني|الثانيه|2|اللي بعد)( |$)/.test(t)) return ask.options[1];
  const ref = parseDeixis(t);
  for (const o of ask.options) {
    if (ref?.kind && (o.kind === ref.kind || (ref.kind === 'paragraph' && o.kind === 'title'))) {
      if (ref.ordinal == null || o.n === ref.ordinal) return o;
    }
  }
  const words = t.split(' ').filter((w) => w.length > 2);
  return ask.options.find((o) => words.some((w) => normalize(o.text || '').includes(w))) || null;
}

/** One line for Claude: what «هذا» was resolved to, and from what. */
export function deixisNote(res, { students = [], redact = (x) => x } = {}) {
  if (!res?.item) return '';
  const i = res.item;
  void students;
  const why = res.via.map((v) => VIA_AR[v] || v).join(' + ');
  const box = i.box ? ` (${Math.round(i.box.x)},${Math.round(i.box.y)} ${Math.round(i.box.w)}×${Math.round(i.box.h)})` : '';
  return `«هذا/هني» في كلامه = ${i.id} ${labelOf(i)}${box}: «${redact(String(i.text).replace(/\n/g, ' / ')).slice(0, 200)}» — عرفته من: ${why}`;
}

/**
 * Where the mouse rested: a rest counts after ~half a second within a few pixels; the last rest
 * is kept a little while after the mouse moves on (the teacher points, then turns to talk).
 */
export class DwellTracker {
  constructor({ radius = 18, min = 450 } = {}) { this.radius = radius; this.min = min; this.anchor = null; this.last = null; }
  move(x, y, t = Date.now()) {
    const a = this.anchor;
    if (a && Math.hypot(x - a.x, y - a.y) <= this.radius) { a.t = t; return; }
    if (a && t - a.since >= this.min) this.last = { x: a.x, y: a.y, dwellMs: t - a.since, at: t };
    this.anchor = { x, y, since: t, t };
  }
  /** The current rest (the mouse still there), else the last one. */
  current(now = Date.now()) {
    const a = this.anchor;
    // a mouse parked there long ago is not pointing any more: the rest fades from 4 s after it stopped
    if (a && now - a.since >= this.min) return { x: a.x, y: a.y, dwellMs: now - a.since, at: Math.min(now, Math.max(a.t, a.since + this.min) + 4000) };
    return this.last;
  }
}
