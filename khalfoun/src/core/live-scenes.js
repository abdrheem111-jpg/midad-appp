// Khalfoun 3.16: live, playful explanations. Pure: turns a solution (the maths engine's steps) or a
// small description (a fraction, rows of dates, a hop on the number line…) into a timeline of beats.
// Each beat says what moves (op + its details), how long it takes at normal speed (ms), what
// Khalfoun says and does (say / anim / emotion / react), whether the class is asked first (ask),
// and the whole scene's state AFTER it — so «كمل / رجع / عيد» are just a jump to a beat and its
// animation from the state before it. renderer/live-explain.js draws it.
//
// The balance: an equation is a beam on a pivot, its terms are tiles. Two solver lines are compared
// side by side (the total of each unknown and of the numbers, per side):
//   - both sides changed by the same amount → a term crossed «=» (its sign flips in mid-air);
//   - a side kept its totals but has fewer tiles → like terms merged;
//   - every total multiplied by one k → both sides divided (k < 1: equal groups) or multiplied;
//   - anything else (brackets opened…) → a rewrite.
// When the solver jumps several moves in one line, the same exact solving is redone here term by
// term (linearSteps, the solver's own wording) so every carry can be seen.

import { mathPlain } from './math-layout.js';
import { MATHS_KINDS, MATHS_NAMES, buildMathsScene } from './maths-scenes.js';
import { buildFigureScene } from './figure-scene.js';
import { TEACH_KINDS, TEACH_NAMES, buildTeachScene } from './teach-scenes.js';

// 3.18: the maths lesson library adds thirteen more kinds (core/maths-scenes.js) after the first eight
export const SCENE_KINDS = ['balance', 'fraction', 'array', 'numberline', 'place', 'percent', 'area', 'story', ...MATHS_KINDS, ...TEACH_KINDS];
export const SCENE_NAMES = {
  balance: 'الميزان', fraction: 'الكسور بالخبز', array: 'الضرب بالتمر', numberline: 'خط الأعداد',
  place: 'القيمة المنزلية', percent: 'النسبة المئوية', area: 'المساحة', story: 'قصة المسألة',
  ...MATHS_NAMES,
  ...TEACH_NAMES,
};

const EPS = 1e-9;
const AR = '٠١٢٣٤٥٦٧٨٩';
const near = (a, b) => Math.abs(a - b) < 1e-7;

// ------------------------------------------------------------------ numbers and words

/** A small exact fraction for a decimal (2/3 for 0.666…), or null. */
function ratio(v) {
  for (let d = 1; d <= 100; d += 1) { const n = Math.round(v * d); if (Math.abs(n / d - v) < 1e-7) return [n, d]; }
  return null;
}
function plainNum(v) {
  if (Number.isInteger(v)) return String(v);
  const r = ratio(Math.abs(v));
  return r ? (r[1] === 1 ? String(r[0]) : `${r[0]}/${r[1]}`) : String(Math.round(Math.abs(v) * 1000) / 1000);
}
/** A number of an unknown as the book writes it: «2x», «x/3», «2x/3» (never «1/3x»). */
function coefText(c, v) {
  const m = near(c, 1) ? [1, 1] : Number.isInteger(c) ? null : ratio(c);
  return m ? `${m[0] === 1 ? '' : m[0]}${v}${m[1] === 1 ? '' : `/${m[1]}`}` : `${plainNum(c)}${v}`;
}
function digitsOf(o) { return o?.digits === 'latin' ? 'latin' : 'arabic'; }
/** A number for a sentence: Arabic digits (unless the teacher chose Latin), a real minus sign. */
function numWord(v, o) {
  const s = Number.isInteger(v) ? String(Math.abs(v)) : String(Math.round(Math.abs(v) * 100) / 100);
  const t = digitsOf(o) === 'latin' ? s : s.replace('.', '٫').replace(/[0-9]/g, (d) => AR[d]);
  return v < 0 ? `−${t}` : t;
}
/** Maths for a sentence, written as the board writes it («٢س + ٣ = ١١»). */
function mathWord(src, o) {
  const s = mathPlain(String(src), { digits: digitsOf(o) });
  return digitsOf(o) === 'latin' ? s.replace(/\bx\b/g, 'س').replace(/\by\b/g, 'ص') : s;
}
/** The solver's reason in a sentence: «نطرح 3x من الطرفين» → «نطرح ٣س من الطرفين». */
function whyWord(why, o) {
  return String(why || '').replace(/(\d*)([xy])\b/g, (m, n, v) => `${n}${v === 'x' ? 'س' : 'ص'}`)
    .replace(/-(?=\d)/g, '−').replace(/\d/g, (d) => (digitsOf(o) === 'latin' ? d : AR[d]));
}

// ------------------------------------------------------------------ terms

const latinOf = (s) => String(s || '').replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/٫/g, '.').replace(/[−–]/g, '-')
  .replace(/×/g, '*').replace(/÷/g, '/').replace(/س/g, 'x').replace(/ص/g, 'y').replace(/\s+/g, '');

/**
 * One side of an equation as signed terms: «2x + 3» → [{c: 2, v: 'x'}, {c: 3, v: ''}].
 * Linear in x and y only; a quotient «8 / 2» is one term (value 4, written «8/2»). Null otherwise.
 * @returns {{c: number, v: ''|'x'|'y', text?: string}[]|null}
 */
export function parseSide(src) {
  let s = latinOf(String(src || '').split('≈')[0]);
  if (!s) return null;
  // «-6 / (-2)»: a quotient by a negative number, as the solver writes it
  const negDen = /^(-?\d+(?:\.\d+)?)\/\((-\d+(?:\.\d+)?)\)$/.exec(s);
  if (negDen) return [{ c: Number(negDen[1]) / Number(negDen[2]), v: '', text: `${negDen[1]}/(${negDen[2]})` }];
  if (/[()^*=<>]/.test(s)) return null;
  if (!/^[-+]/.test(s)) s = `+${s}`;
  const parts = s.match(/[-+][^-+]+/g);
  if (!parts || parts.join('') !== s) return null;
  const out = [];
  for (const p of parts) {
    const sign = p[0] === '-' ? -1 : 1;
    const b = p.slice(1);
    let m;
    if ((m = /^(\d+(?:\.\d+)?)?([xy])$/.exec(b))) out.push({ c: sign * (m[1] ? Number(m[1]) : 1), v: m[2] });
    else if ((m = /^(\d+(?:\.\d+)?)?([xy])\/(\d+)$/.exec(b))) out.push({ c: (sign * (m[1] ? Number(m[1]) : 1)) / Number(m[3]), v: m[2], text: `${m[1] || ''}${m[2]}/${m[3]}` });
    else if ((m = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(b))) { if (Number(m[2]) === 0) return null; out.push({ c: (sign * Number(m[1])) / Number(m[2]), v: '', text: `${m[1]}/${m[2]}` }); }
    else if ((m = /^\d+(?:\.\d+)?$/.exec(b))) out.push({ c: sign * Number(b), v: '' });
    else return null;
  }
  return out;
}

/** «2x + 3 = 11» → {left, right} of terms, or null (not one «=», or not linear). */
export function parseLine(src) {
  const s = String(src || '');
  if (/[<>≤≥≠]/.test(s) || s.split('=').length !== 2) return null;
  const [a, b] = s.split('=');
  const left = parseSide(a); const right = parseSide(b);
  return left && right ? { left, right } : null;
}

/** The value of a side for given unknowns. */
export function sideValue(terms, vals = {}) { return terms.reduce((n, t) => n + t.c * (t.v ? (vals[t.v] ?? 0) : 1), 0); }

/**
 * A term as the board's maths text (engine plain form, typeset by math-render): its size only,
 * or with its sign when it is a side's first term (first) or travels alone (signed).
 */
export function termText(t, { first = false, signed = false } = {}) {
  if (t.raw) return t.text;
  let mag;
  if (t.text) mag = t.text.replace(/^-(?!\d+\/\()/, '');
  else if (t.v) mag = coefText(Math.abs(t.c), t.v);
  else mag = plainNum(Math.abs(t.c));
  if (t.text && /\/\(/.test(t.text)) return signed ? `+${t.text}` : t.text; // «-6/(-2)» keeps its own signs
  if (signed) return `${t.c < 0 ? '-' : '+'}${mag}`;
  if (first) return `${t.c < 0 ? '-' : ''}${mag}`;
  return mag;
}

/** A side as plain text: «2x - 2». */
function sideText(terms) {
  if (!terms.length) return '0';
  return terms.map((t, i) => (i ? ` ${t.c < 0 ? '-' : '+'} ${termText(t)}` : termText(t, { first: true }))).join('');
}
/** A travelling term for a sentence, its sign in words (signs inside Arabic sentences get reordered): «٣», «سالب ٢س». */
const signedWord = (t, o) => `${t.c < 0 ? 'سالب ' : ''}${mathWord(termText(t), o)}`;
const lineText = (st) => `${sideText(st.left)} = ${sideText(st.right)}`;

function totals(terms) {
  const m = new Map();
  for (const t of terms) m.set(t.v, (m.get(t.v) || 0) + t.c);
  return m;
}
/** How much of an unknown a line really has once both sides are put together (0: it goes away). */
const netOf = (p, v) => (totals(p.left).get(v) || 0) - (totals(p.right).get(v) || 0);
const keyset = (...maps) => [...new Set(maps.flatMap((m) => [...m.keys()]))];

// ------------------------------------------------------------------ the offline solver (linear)

/** SymPy's printing of a collected side: the unknown first, then the other letter, the number last. */
function collect(terms, order) {
  const t = totals(terms);
  const out = [];
  for (const v of order) if (t.has(v) && !near(t.get(v), 0)) out.push({ c: t.get(v), v });
  if (t.has('') && !near(t.get(''), 0)) out.push({ c: t.get(''), v: '' });
  return out;
}

/**
 * The steps of a linear equation in the solver's own lines and reasons («2x = 11 - 3», «نطرح 3 من
 * الطرفين»), for when the engine is not there (or jumped). Null when it is not linear.
 * @returns {{expr: string, why: string}[]|null}
 */
export function linearSteps(src) {
  const p = parseLine(src);
  if (!p) return null;
  const vars = keyset(totals(p.left), totals(p.right)).filter(Boolean).sort();
  const X = vars.find((v) => !near(netOf(p, v), 0)) || vars[0]; // («2x + y = 2x + 3»: x goes away, y is the unknown)
  if (!X) return null;
  const order = [X, ...vars.filter((v) => v !== X)];
  const steps = [{ expr: `${sideText(p.left)} = ${sideText(p.right)}`, why: 'المسألة' }];
  let L = collect(p.left, order); let R = collect(p.right, order);
  if (`${sideText(L)} = ${sideText(R)}` !== steps[0].expr) steps.push({ expr: `${sideText(L)} = ${sideText(R)}`, why: 'نرتّب' });
  // the unknown's terms from the right to the left
  const a2 = R.find((t) => t.v === X);
  if (a2) {
    L = collect([...L, { c: -a2.c, v: X }], order); R = R.filter((t) => t !== a2);
    const w = termText({ c: Math.abs(a2.c), v: X }, { first: true });
    steps.push({ expr: `${sideText(L)} = ${sideText(R)}`, why: a2.c > 0 ? `نطرح ${w} من الطرفين` : `نضيف ${w} للطرفين` });
  }
  if (!keyset(totals(L), totals(R)).some(Boolean)) return steps; // no unknown is left («3 = 5», «3 = 3»): the last line says it
  // everything else from the left to the right
  const others = L.filter((t) => t.v !== X);
  const A = L.find((t) => t.v === X)?.c || 0;
  if (others.length) {
    const one = others.length === 1 && !others[0].v && vars.length === 1;
    const b1 = others[0];
    if (one) {
      steps.push({ expr: `${sideText(L.filter((t) => t.v === X))} = ${sideText(R)} ${b1.c > 0 ? '-' : '+'} ${plainNum(Math.abs(b1.c))}`, why: b1.c > 0 ? `نطرح ${plainNum(b1.c)} من الطرفين` : `نضيف ${plainNum(-b1.c)} للطرفين` });
    }
    R = collect([...R, ...others.map((t) => ({ c: -t.c, v: t.v }))], order);
    L = L.filter((t) => t.v === X);
    steps.push({ expr: `${sideText(L)} = ${sideText(R)}`, why: one ? 'نبسّط' : `ننقل ${others.map((t) => termText(t, { first: true })).join(' و ')} للطرف الثاني` });
  }
  if (near(A, 0)) return steps.length > 1 ? steps : null;
  const sgn = (v) => `${v < 0 ? '-' : ''}${plainNum(Math.abs(v))}`;
  if (!near(A, 1)) {
    const single = R.length <= 1 && !R.some((t) => t.v);
    const B = R[0]?.c || 0;
    const whole = near(1 / A, Math.round(1 / A)) && Math.abs(A) < 1; // «x/3 = 4»: times 3
    const by = whole ? `نضرب الطرفين في ${Math.round(1 / A)}` : `نقسم الطرفين على ${sgn(A)}`;
    if (single && whole) { steps.push({ expr: `${X} = ${sgn(B / A)}`, why: by }); return steps; }
    if (single) steps.push({ expr: `${X} = ${sgn(B).includes('/') ? `(${sgn(B)})` : sgn(B)} / ${A < 0 || sgn(A).includes('/') ? `(${sgn(A)})` : sgn(A)}`, why: by });
    R = R.map((t) => ({ c: t.c / A, v: t.v }));
    steps.push({ expr: `${X} = ${sideText(R)}`, why: single ? 'الحل' : by });
  } else if (steps.at(-1).why === 'نبسّط') steps.at(-1).why = 'الحل';
  return steps;
}

// ------------------------------------------------------------------ the balance

function makeIds() { let n = 0; return () => `t${(n += 1)}`; }
const cloneState = (st) => ({ left: st.left.map((t) => ({ ...t })), right: st.right.map((t) => ({ ...t })) });
const same = (a, b) => a.v === b.v && near(a.c, b.c) && (a.text || '') === (b.text || '');

/** Ids of `next` taken from `prev` where a tile is the same; merges recorded as groups. */
function carryIds(prev, next, newId) {
  const free = prev.map((t) => ({ ...t, used: false }));
  const out = next.map(({ id, ...t }) => { void id; return t; });
  for (const t of out) { const m = free.find((p) => !p.used && same(p, t)); if (m) { m.used = true; t.id = m.id; } }
  const groups = [];
  for (const t of out) {
    if (t.id) continue;
    const pool = free.filter((p) => !p.used && p.v === t.v);
    if (pool.length) { pool.forEach((p) => { p.used = true; }); t.id = pool[0].id; groups.push({ into: t.id, from: pool.slice(1).map((p) => p.id) }); } else t.id = newId();
  }
  const vanish = free.filter((p) => !p.used).map((p) => p.id);
  return { tiles: out, groups, vanish };
}

/** The scene of an equation on a balance. data: {steps} (the engine's) and/or {equation}. */
export function balanceScene(data = {}, o = {}) {
  let steps = Array.isArray(data.steps) && data.steps.length ? data.steps : null;
  if (!steps && data.equation) steps = linearSteps(data.equation);
  if (!steps) return { ok: false, error: 'ما قدرت أحط هالمعادلة على الميزان (لازم معادلة خطية فيها «=»).' };
  // the unknown goes away: no number solves it, or every number does. The engine says that in words (a step with no
  // «=»); on the balance it is shown term by term, by the same solving here, and the last line decides
  const word = steps.map((s) => String(s.expr)).find((e) => !e.includes('='));
  const lines = steps.filter((s) => String(s.expr).includes('=')); const parsed = lines.map((s) => parseLine(s.expr));
  const at = parsed.findIndex((p) => p && keyset(totals(p.left), totals(p.right)).every((v) => !v || near(netOf(p, v), 0)));
  if (at >= 0 || word) {
    const all = at >= 0 ? [...lines.slice(0, at + 1), ...(linearSteps(lines[at].expr) || []).slice(1)] : lines;
    const end = parseLine(all.at(-1)?.expr); const d = at >= 0 && end ? sideValue(end.left) - sideValue(end.right) : NaN;
    const none = Number.isNaN(d) ? /غير صحيح|ما لها حل|ليس ل|لا يوجد/.test(word) : !near(d, 0);
    if (Number.isNaN(d) && !none && !/صحيح|كل ال?[أا]?عداد|كل عدد/.test(word)) return { ok: false, error: `هالمعادلة ما تنحط على الميزان (${word}).` };
    return balanceFrom(all, o, { none, heavy: !none || Number.isNaN(d) ? '' : d > 0 ? 'L' : 'R' });
  }
  let r = balanceFrom(steps, o);
  if (r.ok && r.beats.some((b) => b.op === 'rewrite' && b.jump)) {
    // the solver jumped: the same solving, term by term (only if it ends with the same answer)
    const fine = linearSteps(steps[0].expr);
    const endA = parseLine(steps.at(-1).expr); const endB = fine && parseLine(fine.at(-1).expr);
    const eq = (x, y) => x.length === y.length && x.every((t) => y.some((u) => u.v === t.v && near(u.c, t.c)));
    if (endA && endB && eq(endA.left, endB.left) && eq(endA.right, endB.right)) { const r2 = balanceFrom(fine, o); if (r2.ok && !r2.beats.some((b) => b.op === 'rewrite')) r = r2; }
  }
  return r;
}

function rawState(expr, newId) {
  const [a, b] = String(expr).split('=');
  const side = (s) => { const t = parseSide(s); return t ? t.map((x) => ({ ...x, id: newId() })) : [{ id: newId(), raw: true, text: s.trim(), c: NaN, v: '?' }]; };
  return { left: side(a), right: side(b) };
}

/** @param {{none: boolean, heavy: string}|null} [gone] the unknown went away: no number solves it (heavy: the heavier side), or every number does */
function balanceFrom(steps, o, gone = null) {
  const newId = makeIds();
  const first = steps[0]?.expr;
  if (!first || String(first).split('=').length !== 2 || /[<>≤≥]/.test(first)) return { ok: false, error: 'لازم معادلة فيها «=».' };
  let cur = rawState(first, newId);
  const beats = [];
  const W = (x) => mathWord(x, o);
  beats.push({ op: 'show', ms: 2200, anim: 'present', emotion: 'happy', say: `هذي المعادلة على الميزان: ${W(first)} — الطرفين متساويين، فالميزان مستوي ⚖️`, state: cloneState(cur) });
  for (let i = 1; i < steps.length; i += 1) {
    const why = whyWord(steps[i].why, o);
    const nextRaw = rawState(steps[i].expr, () => 'tmp');
    const isRaw = (st) => [...st.left, ...st.right].some((t) => t.raw);
    if (isRaw(cur) || isRaw(nextRaw)) {
      const L = carryIds(cur.left, nextRaw.left, newId); const R = carryIds(cur.right, nextRaw.right, newId);
      cur = { left: L.tiles, right: R.tiles };
      beats.push({ op: 'rewrite', ms: 1700, anim: 'think', say: why ? `${why}: ${W(steps[i].expr)}` : W(steps[i].expr), state: cloneState(cur) });
      continue;
    }
    beats.push(...classify(cur, nextRaw, why, newId, o));
    cur = cloneState(beats.at(-1).state);
  }
  // the class is asked about the first carry; a surprise on the last one
  const moves = beats.filter((b) => b.op === 'move');
  if (moves[0]) moves[0].ask = `وين يروح «${signedWord(moves[0].before, o)}»؟ 🤔`;
  if (moves.length && !o.calm) { const m = moves.at(-1); m.surprise = 'slip'; m.ms += 700; m.react = { at: 0.5, anim: 'amazed' }; }
  const end = steps.at(-1).expr.split('≈')[0].trim();
  if (gone) {
    const line = parseLine(end) && !cur.left.concat(cur.right).some((t) => t.v) ? W(end) : '';
    beats.push(gone.none ? { op: 'never', ms: 2600, anim: 'amazed', emotion: 'surprised', heavy: gone.heavy, say: `${line ? `${line}؟ ` : ''}مستحيل ❌ يعني هالمعادلة ما لها حل: ما فيه عدد يخلي الميزان يستوي.`, state: cloneState(cur) }
      : { op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `${line ? `${line} صحيحة دايمًا ✔️ ` : ''}يعني أي عدد نحطه مكان المجهول يصلح، والميزان يبقى مستوي.`, state: cloneState(cur) });
    return { ok: true, kind: 'balance', title: `${SCENE_NAMES.balance}: ${W(first)}`, beats };
  }
  beats.push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `${W(end)} ✔️ والميزان متوازن`, state: cloneState(cur) });
  return { ok: true, kind: 'balance', title: `${SCENE_NAMES.balance}: ${W(first)}`, beats };
}

function classify(cur, next, why, newId, o) {
  const W = (x) => mathWord(x, o);
  const tL0 = totals(cur.left); const tR0 = totals(cur.right); const tL1 = totals(next.left); const tR1 = totals(next.right);
  const vars = keyset(tL0, tR0, tL1, tR1);
  const d = (a, b, v) => (b.get(v) || 0) - (a.get(v) || 0);
  const dL = new Map(vars.map((v) => [v, d(tL0, tL1, v)])); const dR = new Map(vars.map((v) => [v, d(tR0, tR1, v)]));
  const out = [];
  const settle = (st, opName = 'merge', extra = {}) => {
    const L = carryIds(st.left, next.left, newId); const R = carryIds(st.right, next.right, newId);
    const changed = L.groups.length || R.groups.length || L.vanish.length || R.vanish.length || L.tiles.some((t, k) => t.id !== st.left[k]?.id) || R.tiles.some((t, k) => t.id !== st.right[k]?.id);
    const state = { left: L.tiles, right: R.tiles };
    if (!changed && opName === 'merge') { if (out.length) out.at(-1).state = state; return; }
    // only the order differs: the tiles slide into the solver's order, nothing said
    if (opName === 'merge' && !L.groups.length && !R.groups.length && !L.vanish.length && !R.vanish.length) { out.push({ op: 'tidy', ms: 700, groups: [], vanish: [], say: '', state }); return; }
    const sideChanged = (L.groups.length || L.vanish.length) && !(R.groups.length || R.vanish.length) ? 'L' : (R.groups.length || R.vanish.length) && !(L.groups.length || L.vanish.length) ? 'R' : '';
    const say = sideChanged ? `${why && !/^(ننقل|نطرح|نضيف)/.test(why) ? why : 'نجمع'}: ${W(sideText(st[sideChanged === 'L' ? 'left' : 'right']))} تصير ${W(sideText(next[sideChanged === 'L' ? 'left' : 'right']))}` : (why || 'نرتّب');
    out.push({ op: opName, ms: 1800, anim: 'clap', side: sideChanged, groups: [...L.groups, ...R.groups], vanish: [...L.vanish, ...R.vanish], say, state, ...extra });
  };
  const moved = vars.some((v) => Math.abs(dL.get(v)) > EPS);
  if (moved && vars.every((v) => near(dL.get(v), dR.get(v)))) {
    // terms crossed «=»: one carry per term, the numbers first (as in the video), then the letters
    let st = cloneState(cur);
    const order = [...vars].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a < b ? -1 : 1)).filter((v) => Math.abs(dL.get(v)) > EPS);
    for (const v of order) {
      const m = -dL.get(v);
      let from = 'L'; let tile = st.left.find((t) => t.v === v && near(t.c, m));
      if (!tile) { tile = st.right.find((t) => t.v === v && near(t.c, m)); from = 'R'; }
      if (!tile) return rewrite(cur, next, why, newId, o, true);
      const src = from === 'L' ? 'left' : 'right'; const dst = from === 'L' ? 'right' : 'left';
      const before = { ...tile }; const after = { id: tile.id, c: -tile.c, v: tile.v };
      st[src] = st[src].filter((t) => t.id !== tile.id);
      const zero = st[dst].length === 1 && st[dst][0].v === '' && near(st[dst][0].c, 0);
      st[dst] = zero ? [after] : [...st[dst], after];
      if (!st[src].length) st[src] = [{ id: newId(), c: 0, v: '' }];
      const sayWhy = why && /^(نطرح|نضيف)/.test(why) && order.length === 1 ? ` (يعني ${why})` : '';
      out.push({ op: 'move', ms: 4200, anim: 'teacher_point', tile: tile.id, from, to: from === 'L' ? 'R' : 'L', before, after, replaced: zero ? true : undefined, say: `«${signedWord(before, o)}» تعبر «=» وتنقلب «${signedWord(after, o)}»${sayWhy}`, state: cloneState(st) });
    }
    settle(st, 'merge');
    return out;
  }
  if (!moved && vars.every((v) => near(dR.get(v), 0))) { settle(cloneState(cur), 'merge'); if (!out.length) out.push({ op: 'merge', ms: 1200, anim: 'nod', say: why || 'نرتّب', groups: [], vanish: [], state: cloneState(cur) }); return out; }
  // both sides multiplied (or divided) by the same number
  let k = null;
  for (const v of vars) { const a = (tL0.get(v) || 0); if (Math.abs(a) > EPS) { k = (tL1.get(v) || 0) / a; break; } }
  if (k !== null && Math.abs(k) > EPS && vars.every((v) => near((tL1.get(v) || 0), k * (tL0.get(v) || 0)) && near((tR1.get(v) || 0), k * (tR0.get(v) || 0)))) {
    const st = { left: positional(cur.left, next.left, newId), right: positional(cur.right, next.right, newId) };
    if (Math.abs(k) < 1) {
      const g = Math.round(1 / k);
      out.push({ op: 'divide', ms: 2800, anim: 'count_fingers', k: g, say: g > 0 ? `نقسم الطرفين على ${numWord(g, o)}: كل طرف ${numWord(g, o)} مجموعات متساوية، وناخذ وحدة` : `نقسم الطرفين على سالب ${numWord(-g, o)}: الإشارة تنقلب في الطرفين، والميزان يبقى مستوي`, state: st });
    } else out.push({ op: 'scale', ms: 2300, anim: 'explain_hands', k, say: `${why && why !== 'الحل' ? why : `نضرب الطرفين في ${numWord(k, o)}`} — الطرفين مع بعض، فالميزان يبقى متوازن`, state: st });
    return out;
  }
  return rewrite(cur, next, why, newId, o, true);
}

/** Tiles kept in place (one for one) when both sides are scaled; new ids otherwise. */
function positional(prev, next, newId) {
  if (prev.length === next.length && prev.every((t, i) => t.v === next[i].v)) return next.map((t, i) => ({ ...t, id: prev[i].id }));
  return carryIds(prev, next, newId).tiles;
}

function rewrite(cur, next, why, newId, o, jump) {
  const L = carryIds(cur.left, next.left, newId); const R = carryIds(cur.right, next.right, newId);
  return [{ op: 'rewrite', ms: 1700, anim: 'think', jump: jump || undefined, say: why ? `${why}: ${mathWord(lineText(next), o)}` : mathWord(lineText(next), o), state: { left: L.tiles, right: R.tiles } }];
}

/**
 * Where the tiles sit on the beam (x from the pivot, in the units of `measure`): «=» on the pivot,
 * read right to left like the book (or left to right). Sign chips between the tiles.
 * @param {{left: object[], right: object[]}} st
 * @param {{measure?: (text: string) => number, dir?: 'rtl'|'ltr', gap?: number, opW?: number, eqW?: number}} o
 */
export function layoutBalance(st, { measure = (t) => 40 + String(t).length * 20, dir = 'rtl', gap = 14, opW = 30, eqW = 44 } = {}) {
  const items = []; const ops = [];
  const place = (tiles, side) => {
    const seq = [];
    tiles.forEach((t, i) => {
      if (i) seq.push({ op: t.c < 0 ? '-' : '+', w: opW, after: tiles[i - 1].id, id: t.id });
      seq.push({ tile: t, w: measure(termText(t, { first: i === 0 })) });
    });
    const total = seq.reduce((n, s) => n + s.w, 0) + gap * Math.max(0, seq.length - 1);
    // reading order left to right: the first side ends before «=», the second starts after it
    let x = side === 'L' ? -eqW / 2 - gap - total : eqW / 2 + gap;
    for (const s of seq) {
      const cx = x + s.w / 2;
      if (s.tile) items.push({ id: s.tile.id, side, x: cx, w: s.w, tile: s.tile });
      else ops.push({ id: s.id, side, x: cx, w: s.w, sign: s.op });
      x += s.w + gap;
    }
    return total;
  };
  const wl = place(st.left, 'L'); const wr = place(st.right, 'R');
  if (dir === 'rtl') { for (const it of items) it.x = -it.x; for (const it of ops) it.x = -it.x; }
  return { items, ops, half: Math.max(wl, wr) + eqW / 2 + gap, eqW };
}

// ------------------------------------------------------------------ the other scenes

const int = (v, lo, hi) => Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi;
const fail = (error) => ({ ok: false, error });

function fractionScene(data, o) {
  const d = Number(data.d); const n = Number(data.n); const add = data.add === undefined ? null : Number(data.add);
  if (!int(d, 2, 12) || !int(n, 0, d)) return fail('الكسر لازم مقامه من ٢ إلى ١٢ والبسط ما يزيد عنه.');
  if (add !== null && !int(add, 1, d)) return fail('الكسر الثاني لازم بنفس المقام.');
  const W = (x) => mathWord(x, o); const N = (v) => numWord(v, o);
  const base = { d, a: n, b: add || 0, cuts: 0, taken: 0, added: 0, combined: 0 };
  const beats = [];
  const push = (b, patch) => { const prev = beats.at(-1)?.state || base; beats.push({ ...b, state: { ...prev, ...patch } }); };
  push({ op: 'show', ms: 1800, anim: 'present', emotion: 'happy', say: 'هذي خبزة وحدة كاملة، حارة من التنور 🫓' }, {});
  push({ op: 'cut', ms: 2600, anim: 'measure', say: `نقسمها ${N(d)} قطع متساوية… كل قطعة ${W(`1/${d}`)}` }, { cuts: d });
  push({ op: 'share', ms: 2800, anim: 'count_fingers', ask: `كم قطعة ناخذ عشان يصير ${W(`${n}/${d}`)}؟`, surprise: o.calm ? undefined : 'crumbs', react: o.calm ? undefined : { at: 0.8, anim: 'laugh' }, say: `ناخذ ${N(n)} قطع من ${N(d)}: هذا ${W(`${n}/${d}`)}` }, { taken: n });
  if (add) {
    push({ op: 'add', ms: 2200, anim: 'point', say: `وهذي خبزة ثانية، ناخذ منها ${N(add)}: ${W(`${add}/${d}`)}` }, { added: add });
    const s = n + add;
    const whole = s >= d ? ` = ${W(s === d ? '1' : `1 + ${s - d}/${d}`)}` : '';
    push({ op: 'combine', ms: 2600, anim: 'clap', emotion: 'happy', say: `نجمعها في صحن: ${W(`${n}/${d} + ${add}/${d} = ${s}/${d}`)}${whole} — المقام ما يتغير` }, { combined: 1 });
    push({ op: 'done', ms: 2000, anim: 'celebrate', emotion: 'happy', say: `نجمع البسط بس: ${N(n)} + ${N(add)} = ${N(s)}، والقطع نفس الحجم 👏` }, {});
  } else push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `${W(`${n}/${d}`)}: البسط ${N(n)} اللي أخذناه، والمقام ${N(d)} كل القطع 👏` }, {});
  return { ok: true, kind: 'fraction', title: `${SCENE_NAMES.fraction}: ${W(add ? `${n}/${d} + ${add}/${d}` : `${n}/${d}`)}`, beats };
}

function arrayScene(data, o) {
  const rows = Number(data.rows); const cols = Number(data.cols);
  if (!int(rows, 1, 10) || !int(cols, 1, 10)) return fail('الصفوف والأعمدة من ١ إلى ١٠.');
  const N = (v) => numWord(v, o);
  const beats = [];
  const base = { rows, cols, filled: 0, rotated: 0, total: 0 };
  const push = (b, patch) => { const prev = beats.at(-1)?.state || base; beats.push({ ...b, state: { ...prev, ...patch } }); };
  push({ op: 'show', ms: 1600, anim: 'present', say: `صحن تمر فاضي… بنرصّه ${N(rows)} صفوف، في كل صف ${N(cols)} 🌴` }, {});
  const counts = [];
  for (let r = 1; r <= rows; r += 1) {
    counts.push(N(r * cols));
    const roll = r === 2 && !o.calm;
    push({ op: 'row', ms: 700 + cols * 120 + (roll ? 900 : 0), anim: r === 1 ? 'count_fingers' : undefined, surprise: roll ? 'roll' : undefined, react: roll ? { at: 0.6, anim: 'laugh' } : undefined, say: counts.join('، ') }, { filled: r });
  }
  push({ op: 'total', ms: 2000, anim: 'clap', emotion: 'happy', ask: 'كم تمرة كلها؟ 🤔', say: `${N(rows)} × ${N(cols)} = ${N(rows * cols)} تمرة` }, { total: 1 });
  push({ op: 'turn', ms: 2600, anim: 'spin', emotion: 'happy', say: `نلف الصحن: ${N(cols)} × ${N(rows)} = نفس العدد ${N(rows * cols)} 👌` }, { rotated: 1 });
  return { ok: true, kind: 'array', title: `${SCENE_NAMES.array}: ${N(rows)} × ${N(cols)}`, beats };
}

function numberlineScene(data, o) {
  const start = Number(data.start); const steps = (data.steps || []).map(Number);
  if (!int(start, -20, 20) || !steps.length || steps.length > 4 || !steps.every((s) => int(s, -20, 20) && s !== 0)) return fail('خط الأعداد: من −٢٠ إلى ٢٠ وخطوات قليلة.');
  const pos = [start]; for (const s of steps) pos.push(pos.at(-1) + s);
  if (pos.some((p) => Math.abs(p) > 20)) return fail('الأعداد تطلع برع خط الأعداد.');
  let min = Math.min(0, ...pos) - 1; let max = Math.max(0, ...pos) + 1;
  while (max - min < 10) { if (max - min < 10) max += 1; if (max - min < 10) min -= 1; }
  const N = (v) => numWord(v, o);
  const beats = [];
  const base = { pos: start, min, max, trail: [] };
  const push = (b, patch) => { const prev = beats.at(-1)?.state || base; beats.push({ ...b, state: { ...prev, ...patch } }); };
  push({ op: 'show', ms: 1800, anim: 'present', say: `خط الأعداد، وصاحبنا واقف عند ${N(start)} 🚶` }, {});
  steps.forEach((s, i) => {
    const a = pos[i]; const b = pos[i + 1];
    const cold = a >= 0 && b < 0 && !o.calm;
    push({
      op: 'hop', ms: Math.min(8000, 900 + 420 * Math.abs(s)), from: a, to: b, anim: s > 0 ? 'point_right' : 'point_left',
      ask: i === 0 ? 'لوين بيوصل؟ 🤔' : undefined,
      surprise: cold ? 'cold' : undefined, react: cold ? { at: (a + 0.5) / Math.abs(s), anim: 'shiver' } : undefined,
      say: `${s > 0 ? `نزيد ${N(s)}: يقفز يمين` : `ننقص ${N(-s)}: يقفز يسار`} ${N(Math.abs(s))} قفزات${cold ? '… تحت الصفر، برد! 🥶' : ''}`,
    }, { pos: b, trail: [...(beats.at(-1)?.state.trail || []), [a, b]] });
  });
  const expr = [String(start), ...steps.map((s) => `${s < 0 ? '-' : '+'} ${Math.abs(s)}`)].join(' ');
  push({ op: 'done', ms: 2000, anim: 'celebrate', emotion: 'happy', say: `${mathWord(`${expr} = ${pos.at(-1)}`, o)} ✔️` }, {});
  return { ok: true, kind: 'numberline', title: `${SCENE_NAMES.numberline}: ${mathWord(expr, o)}`, beats };
}

function placeScene(data, o) {
  const n = Number(data.n);
  if (!int(n, 1, 999)) return fail('القيمة المنزلية: عدد من ١ إلى ٩٩٩.');
  const h = Math.floor(n / 100); const t = Math.floor((n % 100) / 10); const u = n % 10;
  const N = (v) => numWord(v, o);
  const beats = [];
  const base = { n, h: 0, t: 0, o: 0, tie: 0 };
  const push = (b, patch) => { const prev = beats.at(-1)?.state || base; beats.push({ ...b, state: { ...prev, ...patch } }); };
  push({ op: 'show', ms: 1800, anim: 'present', say: `العدد ${N(n)}: نفكه أعواد وحزم 🪵` }, {});
  push({ op: 'tie', ms: 2600, anim: 'strong', surprise: o.calm ? undefined : 'snap', react: o.calm ? undefined : { at: 0.7, anim: 'amazed' }, say: 'عشرة أعواد نربطها حزمة وحدة: الحزمة = عشرة' }, { tie: 1 });
  push({ op: 'ones', ms: 1800, anim: 'count_fingers', say: u ? `${N(u)} آحاد (أعواد لحالها)` : 'ما فيه آحاد: صفر' }, { o: u });
  push({ op: 'tens', ms: 2000, anim: 'point', ask: 'كم حزمة عشرة نحتاج؟ 🤔', say: t ? `${N(t)} عشرات = ${N(t * 10)}` : 'ما فيه عشرات: صفر' }, { t });
  if (n >= 100) push({ op: 'hundreds', ms: 2000, anim: 'point', say: `${N(h)} مئات (كل مية عشر حزم) = ${N(h * 100)}` }, { h });
  const parts = [h * 100, t * 10, u].filter(Boolean).map(N).join(' + ');
  push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `${N(n)} = ${parts} 👏` }, {});
  return { ok: true, kind: 'place', title: `${SCENE_NAMES.place}: ${N(n)}`, beats };
}

function percentScene(data, o) {
  const p = Number(data.p); const of = data.of === undefined ? null : Number(data.of);
  if (!Number.isFinite(p) || p < 0 || p > 100) return fail('النسبة من ٠ إلى ١٠٠.');
  if (of !== null && !(of > 0 && of <= 100000)) return fail('العدد لازم موجب.');
  const N = (v) => numWord(v, o);
  const beats = [];
  const base = { p, of, level: 0 };
  const push = (b, patch) => { const prev = beats.at(-1)?.state || base; beats.push({ ...b, state: { ...prev, ...patch } }); };
  push({ op: 'show', ms: 1800, anim: 'present', say: `كاس مقسوم ${N(100)} جزء، وكل خط ${N(10)}٪${of ? ` — الكاس المليان = ${N(of)}` : ''}` }, {});
  push({ op: 'pour', ms: 3200, anim: 'coffee', ask: 'لوين بيوصل؟ 🤔', surprise: o.calm ? undefined : 'drip', say: `نصب من الدلة لين ${N(p)}٪ ☕` }, { level: p / 100 });
  push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: of ? `${N(p)}٪ من ${N(of)} = ${N((p * of) / 100)} ✔️` : `${N(p)}٪ يعني ${N(p)} من ${N(100)} ✔️` }, {});
  return { ok: true, kind: 'percent', title: `${SCENE_NAMES.percent}: ${N(p)}٪${of ? ` من ${N(of)}` : ''}`, beats };
}

const SHAPES = { rect: 'المستطيل', parallelogram: 'متوازي الأضلاع', triangle: 'المثلث' };
function areaScene(data, o) {
  const shape = SHAPES[data.shape] ? data.shape : null; const b = Number(data.b); const h = Number(data.h);
  if (!shape || !int(b, 1, 12) || !int(h, 1, 10)) return fail('المساحة: مستطيل أو متوازي أضلاع أو مثلث، والأطوال من ١ إلى ١٢.');
  const N = (v) => numWord(v, o);
  const beats = [];
  const base = { shape, b, h, filled: 0, cut: 0, slide: 0, copy: 0 };
  const push = (x, patch) => { const prev = beats.at(-1)?.state || base; beats.push({ ...x, state: { ...prev, ...patch } }); };
  push({ op: 'show', ms: 1800, anim: 'present', say: `${SHAPES[shape]}: القاعدة ${N(b)} والارتفاع ${N(h)}` }, {});
  if (shape === 'rect') {
    push({ op: 'fill', ms: 900 + h * 350, anim: 'count_fingers', ask: 'كم مربع يغطيه؟ 🤔', say: `${N(h)} صفوف، في كل صف ${N(b)} مربعات` }, { filled: h });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `المساحة = ${N(b)} × ${N(h)} = ${N(b * h)} وحدة مربعة` }, {});
  } else if (shape === 'parallelogram') {
    push({ op: 'cut', ms: 2200, anim: 'measure', say: 'نقص المثلث من هنا ✂️' }, { cut: 1 });
    push({ op: 'slide', ms: 2800, anim: 'point_right', ask: 'وين نوديه؟ 🤔', surprise: o.calm ? undefined : 'wobble', say: 'ونوديه للجهة الثانية… يركب بالضبط!' }, { slide: 1 });
    push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `صار مستطيل: المساحة = ${N(b)} × ${N(h)} = ${N(b * h)} وحدة مربعة` }, {});
  } else {
    push({ op: 'copy', ms: 3000, anim: 'magic', ask: 'لو جبنا مثلث ثاني مثله؟ 🤔', say: 'نسخة ثانية تلف وتركب جنبه: صار متوازي أضلاع' }, { copy: 1 });
    push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `المثلث نص متوازي الأضلاع: ½ × ${N(b)} × ${N(h)} = ${N((b * h) / 2)} وحدة مربعة` }, {});
  }
  return { ok: true, kind: 'area', title: `${SCENE_NAMES.area}: ${SHAPES[shape]}`, beats };
}

const STORY_OPS = { give: 'heart', eat: 'laugh', buy: 'happy' };
function storyScene(data, o) {
  const actors = (data.actors || []).map((a) => String(a || '').trim().slice(0, 14)).filter(Boolean).slice(0, 3);
  const item = String(data.item || 'تمرات').trim().slice(0, 12);
  const start = Number(data.start); const events = (data.events || []).slice(0, 4);
  if (!actors.length || !int(start, 1, 20) || !events.length) return fail('القصة تحتاج شخص وعدد من ١ إلى ٢٠ وحدث.');
  const counts = actors.map((_, i) => (i ? 0 : start));
  const N = (v) => numWord(v, o);
  const beats = [];
  const base = { actors, item, counts: [...counts], eaten: 0, bubble: 0, done: 0 };
  const push = (b, patch) => { const prev = beats.at(-1)?.state || base; beats.push({ ...b, state: { ...prev, ...patch } }); };
  push({ op: 'open', ms: 2000, anim: 'think', say: `قصة: عند ${actors[0]} ${N(start)} ${item} 💭` }, { bubble: 1 });
  let expr = N(start);
  for (const e of events) {
    const n = Number(e.n);
    if (!int(n, 1, 20) || !STORY_OPS[e.op]) return fail('حدث غريب في القصة.');
    const c = [...beats.at(-1).state.counts];
    if (e.op === 'give') {
      const to = Number(e.to);
      if (!int(to, 1, actors.length - 1)) return fail('لمن عطاها؟');
      if (c[0] < n) return fail('ما عنده كفاية.');
      c[0] -= n; c[to] += n; expr += ` − ${N(n)}`;
      push({ op: 'give', ms: 2600, anim: STORY_OPS.give, n, to, say: `${actors[0]} عطى ${actors[to]} ${N(n)} 🤝` }, { counts: c });
    } else if (e.op === 'eat') {
      if (c[0] < n) return fail('ما عنده كفاية.');
      c[0] -= n; expr += ` − ${N(n)}`;
      push({ op: 'eat', ms: 2400, anim: STORY_OPS.eat, n, surprise: o.calm ? undefined : 'crumbs', say: `وأكل ${N(n)}… يمّي 😋` }, { counts: c, eaten: (beats.at(-1).state.eaten || 0) + n });
    } else {
      c[0] += n; expr += ` + ${N(n)}`;
      push({ op: 'buy', ms: 2400, anim: STORY_OPS.buy, n, say: `واشترى ${N(n)} زيادة 🛒` }, { counts: c });
    }
  }
  const end = beats.at(-1).state.counts[0];
  push({ op: 'done', ms: 2600, anim: 'celebrate', emotion: 'happy', ask: `كم صار عند ${actors[0]}؟ 🤔`, say: `${expr} = ${N(end)} ✔️` }, { done: 1 });
  return { ok: true, kind: 'story', title: `${SCENE_NAMES.story}`, beats };
}

/**
 * A scene of any kind.
 * @param {string} kind one of SCENE_KINDS
 * @param {object} data the kind's data (balance: {steps?, equation?}; fraction: {n, d, add?}; array: {rows, cols};
 *   numberline: {start, steps}; place: {n}; percent: {p, of?}; area: {shape, b, h}; story: {actors, item, start, events})
 * @param {{digits?: 'arabic'|'latin', calm?: boolean}} [o]
 */
export function buildScene(kind, data = {}, o = {}) {
  switch (kind) {
    case 'balance': return balanceScene(data, o);
    case 'fraction': return fractionScene(data, o);
    case 'array': return arrayScene(data, o);
    case 'numberline': return numberlineScene(data, o);
    case 'place': return placeScene(data, o);
    case 'percent': return percentScene(data, o);
    case 'area': return areaScene(data, o);
    case 'story': return storyScene(data, o);
    case 'figure': return buildFigureScene(data, o); // 5.13: the lessons' own drawings (not offered to Claude: his stage has figures)
    default: return MATHS_KINDS.includes(kind) ? buildMathsScene(kind, data, o) : TEACH_KINDS.includes(kind) ? buildTeachScene(kind, data, o) : fail('ما أعرف هالنوع من الشرح.');
  }
}

/** The total time of a scene at a speed (ms), for the progress line. */
export function sceneMs(scene, speed = 1) { return (scene?.beats || []).reduce((n, b) => n + b.ms, 0) / Math.max(0.25, speed); }
