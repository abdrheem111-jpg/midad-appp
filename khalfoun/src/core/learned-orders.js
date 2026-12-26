// 5.18 «يتعلم كلامك»: an order the quick plan understood once is understood here the next time, at once and
// without the internet, and not only in those very words: the program, the colour, the button or the text he
// named become an empty place. «ابغى أشوف الوورد» once, and «ابغى أشوف الإكسل» is known too.
// Kept on his PC only (his own words and the steps). A wrong one is forgotten when he says «لا» right after
// it, and every step goes through the same checks as any other. Pure.

import { normalize } from './arabic.js';
import { hexOf, readColour } from './colours.js';
import { findPlace, cleanStep } from './pilot.js';
import { numberIn } from './pilot-meaning.js';

export const MAX_LEARNED = 200;
/** The words that must be the same: at least this many, so a pattern never fits half the language. */
const MIN_FIXED = 2;
/** These alone say nothing about what he wants. */
const EMPTY = new Set(['يا', 'خلفون', 'لو', 'سمحت', 'الحين', 'تو', 'و', 'في', 'علي', 'من', 'لي', 'عن', 'هذا', 'هذي', 'ممكن', 'بليز', 'شوي']);

const wordsOf = (t) => String(t || '').trim().split(/\s+/).map((raw) => ({ raw: raw.replace(/^[«"“]|[»"”.،,؛;:!؟?]+$/g, ''), n: normalize(raw) })).filter((x) => x.n && !x.n.includes(' '));

/** What a step names that he may name differently next time: [field, kind]. */
function values(s) {
  const out = [];
  if (s.app || s.name) out.push(['place', s]);
  if (s.op === 'folder') out.push(['place', s]);
  if (typeof s.text === 'string' && s.op !== 'local') out.push(['text', s.text]);
  if (typeof s.query === 'string') out.push(['text', s.query]);
  if (s.color) out.push(['colour', s.color]);
  if (s.fmt === 'color') out.push(['colour', s.value]);
  if (s.op === 'press' && s.target?.name) out.push(['text', s.target.name]);
  return out;
}
const placeKey = (p) => (p ? p.app || p.folder || p.name || null : null);
const stepPlace = (s) => s.app || s.folder || s.name || null;

/** Where a value stands in his words: {from, to} or null. */
function findIn(w, kind, v) {
  if (kind === 'place') {
    const want = stepPlace(v);
    for (const n of [3, 2, 1]) for (let i = 0; i + n <= w.length; i += 1) { const p = placeOf(w.slice(i, i + n)); if (p && placeKey(p) === want) return { from: i, to: i + n }; }
    return null;
  }
  if (kind === 'colour') {
    const want = hexOf(v);
    for (let i = 0; i < w.length; i += 1) { const c = colourOf(w, i); if (c && c.hex === want) return { from: i, to: i + c.used }; }
    return null;
  }
  const t = normalize(v).split(' '); if (!t[0]) return null;
  for (let i = 0; i + t.length <= w.length; i += 1) if (t.every((x, k) => w[i + k].n === x)) return { from: i, to: i + t.length };
  return null;
}
const placeOf = (ws) => { const t = ws.map((x) => x.n).join(' '); return findPlace(t) || findPlace(t.replace(/^(?:بال|لل)(?=..)/, 'ال').replace(/^و(?=ال)/, '')); };
/** A colour that begins at i, with «ب» or «ال» on its first word or not. */
function colourOf(w, i) { const ws = w.slice(i, i + 5).map((x) => x.n); return readColour([ws[0].replace(/^(?:بال|لل|ب(?=ال))/, ''), ...ws.slice(1)]); }

/**
 * Remembers an order that went well.
 * @param {string} text @param {object[]} steps the steps that were done
 * @param {{all: () => object[], keep: (l: object[]) => void}} store
 * @returns {string|null} its key, or null when there is nothing to keep
 */
/**
 * Steps that hang on what was in front at that moment (the first empty row, slide 9, the video a letter pauses): never replayed on
 * another day, in another file. A number he said himself stays; what deletes is looked at each time.
 */
const OF_THE_DAY = (s, w) => s.op === 'cell' || (['slide', 'page'].includes(s.op) && !saidNumber(w, s.n)) || (s.op === 'combo' && /^(?:shift\+)?(?:[a-z0-9]|left|right|up|down|space|enter|tab|delete|backspace)$/.test(s.keys))
  || (s.op === 'office' && Boolean(s.col || s.range || s.text || s.to || /^delete_/.test(s.do) || ['hide_slide', 'show_slide'].includes(s.do) || (s.by && !findIn(w, 'text', s.by)) || (s.n !== undefined && s.do !== 'spacing' && !(s.do === 'print' && s.n === 1) && !saidNumber(w, s.n))));
const saidNumber = (w, n) => w.some((x, i) => numberIn(w.slice(i).map((y) => y.n))?.v === n);
export function learnFrom(text, steps, store) {
  const w = wordsOf(text);
  if (!steps.length || steps.length > 8 || w.length < 2 || w.length > 30) return null;
  if (steps.some((s) => s.op === 'wait' || OF_THE_DAY(s, w) || !cleanSame(s))) return null;
  const spots = [];
  for (const s of steps) for (const [kind, v] of values(s)) {
    const at = findIn(w, kind, v);
    if (!at) { if (kind === 'text') return null; continue; } // words that he did not say himself: a new sentence may mean others
    if (spots.some((x) => at.from < x.to && x.from < at.to && !(x.from === at.from && x.to === at.to))) return null;
    if (!spots.some((x) => x.from === at.from)) spots.push({ ...at, kind, v: kind === 'place' ? stepPlace(v) : kind === 'colour' ? hexOf(v) : normalize(v) });
  }
  spots.sort((a, b) => a.from - b.from);
  const parts = []; let i = 0;
  for (const sp of [...spots, null]) { while (i < (sp ? sp.from : w.length)) { parts.push(w[i].n); i += 1; } if (sp) { parts.push({ slot: sp.kind, v: sp.v }); i = sp.to; } }
  const fixed = parts.filter((p) => typeof p === 'string' && !EMPTY.has(p));
  // two texts side by side can't be told apart; a pattern of nearly nothing would fit anything
  if (parts.some((p, k) => p.slot === 'text' && parts[k + 1]?.slot)) return null;
  const loose = fixed.length < MIN_FIXED || (fixed.length < 3 && parts.some((p) => p.slot === 'text'));
  const key = parts.map((p) => (typeof p === 'string' ? p : { place: '＿', colour: '●', text: '…' }[p.slot])).join(' ');
  const one = { key: loose ? w.map((x) => x.n).join(' ') : key, parts: loose ? w.map((x) => x.n) : parts, steps, n: 1 };
  const old = store.all().filter((x) => x.key !== one.key);
  store.keep([...old, one].slice(-MAX_LEARNED));
  return one.key;
}
/**
 * «لا، قصدي صغّرها»: from now on his first words mean this. Exactly those words, and before anything else is tried.
 * @returns {string|null} its key
 */
export function learnMeant(text, steps, store) {
  const w = wordsOf(text); if (w.length < 2 || w.length > 30 || !steps.length || steps.length > 8 || steps.some((s) => s.op === 'wait' || OF_THE_DAY(s, w) || !cleanSame(s))) return null;
  const key = w.map((x) => x.n).join(' ');
  store.keep([...store.all().filter((x) => x.key !== key), { key, parts: w.map((x) => x.n), steps, n: 1, meant: true }].slice(-MAX_LEARNED));
  return key;
}
/** What he said he means by exactly these words, or null. */
export function meantBefore(text, list) {
  const key = wordsOf(text).map((x) => x.n).join(' ');
  const l = (list || []).find((x) => x?.meant && x.key === key);
  return l && l.steps.every(cleanSame) ? { key, steps: l.steps } : null;
}
const cleanSame = (s) => s.op === 'local' || Boolean(cleanStep(s));

/**
 * @param {boolean} [sure] only one with three words of its own or more (a sentence that may not be for Khalfoun)
 * @returns {{key: string, steps: object[]}|null}
 */
export function matchLearned(text, list, sure = false) {
  const w = wordsOf(text);
  if (w.length < 2) return null;
  // the newest first, and the ones with more words of their own before looser ones
  for (const l of [...(list || [])].reverse().sort((a, b) => fixedOf(b) - fixedOf(a))) {
    if (sure && fixedOf(l) < 3) continue;
    const got = l?.parts && match(w, l.parts, 0, 0, []);
    if (!got) continue;
    const steps = fill(l.steps, got);
    if (steps) return { key: l.key, steps };
  }
  return null;
}
const fixedOf = (l) => (l?.parts || []).filter((p) => typeof p === 'string').length;

function match(w, parts, i, k, got) {
  if (k === parts.length) return i === w.length ? got : null;
  const p = parts[k];
  if (typeof p === 'string') return w[i]?.n === p ? match(w, parts, i + 1, k + 1, got) : null;
  if (p.slot === 'place') { for (const n of [3, 2, 1]) { const v = i + n <= w.length ? placeOf(w.slice(i, i + n)) : null; const r = v && match(w, parts, i + n, k + 1, [...got, { p, place: v }]); if (r) return r; } return null; }
  if (p.slot === 'colour') { const c = i < w.length ? colourOf(w, i) : null; return c ? match(w, parts, i + c.used, k + 1, [...got, { p, hex: c.hex }]) : null; }
  for (let n = 1; n <= 20 && i + n <= w.length; n += 1) { const r = match(w, parts, i + n, k + 1, [...got, { p, text: w.slice(i, i + n).map((x) => x.raw).join(' ') }]); if (r) return r; }
  return null;
}

/** The steps with what he named this time, or null when it does not fit (a site where a program was). */
function fill(steps, got) {
  const out = [];
  for (const s of steps) {
    let o = { ...s };
    for (const g of got) {
      if (g.place && stepPlace(s) === g.p.v) {
        if (['open', 'program', 'url', 'folder'].includes(s.op)) o = { ...g.place };
        else if (g.place.op === 'open') { delete o.name; o.app = g.place.app; } else if (g.place.op === 'program') { delete o.app; o.name = g.place.name; } else if (s.op === 'focus') o = { ...g.place }; else return null;
      }
      if (g.hex) { if (s.color && hexOf(s.color) === g.p.v) o.color = g.hex; if (s.fmt === 'color' && hexOf(s.value) === g.p.v) o.value = g.hex; }
      if (g.text) {
        if (typeof s.text === 'string' && s.op !== 'local' && normalize(s.text) === g.p.v) o.text = g.text;
        if (typeof s.query === 'string' && normalize(s.query) === g.p.v) o.query = g.text;
        if (s.op === 'press' && normalize(s.target?.name || '') === g.p.v) o.target = { ...s.target, name: normalize(g.text) };
      }
    }
    const c = o.op === 'local' ? o : cleanStep(o);
    if (!c) return null;
    out.push(c);
  }
  return out;
}

/** «لا قصدي صغرها», «مو كذا، أقصد التبويب»: what he meant, in his words; '' when he only says it is wrong; null: not that at all. */
export function whatHeMeant(t) {
  const said = String(t || '').trim().replace(/^(?:يا )?خلف[وا]ن[\s،,]+/, '');
  const m = /^(?:(?:لا+|لاء|غلط|خطأ|خطا|مو كذا|مب كذا|مو كذي|مب جذي|مو هذا|مب هذا|مو هو|ما قصدت كذا|ما قصدي كذا|مو قصدي)[\s،,.]*)*(?:(?:أنا |انا )?(?:قصدي|أقصد|اقصد|كان قصدي|أعني|اعني)(?: كان| إنك| انك| تو)?[\s،,:]+(.+))?$/.exec(said);
  if (!m || (!m[1] && !isNo(said))) return null;
  return (m[1] || '').trim();
}

/** «لا», «مو كذا», «غلط»: what was just done is not what he meant. */
export const isNo = (t) => /^(?:لا|لاء|غلط|خطا|مو كذا|مب كذا|مو هذا|مب هذا|مو كذي|مب جذي|ما قصدت|مو هو)(?:\s|$)/.test(normalize(String(t || '')).replace(/^(?:يا )?خلف[وا]ن /, ''));
