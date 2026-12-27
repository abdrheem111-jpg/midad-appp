// Khalfoun 5.13 «خلفون حي»: he solves an equation with his own body, on its own numbers. Pure.
// A linear equation becomes a few honest steps (the same thing done to BOTH sides, never «carry it
// across and flip the sign»), and every step gets the living move that fits its numbers (./moves);
// when none fits, he throws the same card on both sides and writes what is left with his own pen.
// Every number is worked out here exactly; the maths engine's own answer, when given, must agree.

import { parseLine, termText, linearSteps } from '../live-scenes.js';
import { mathPlain } from '../math-layout.js';
import { checkMove } from './check.js';
import { cut } from './act.js';
import { byId, MOVES, MOMENTS } from './moves/index.js';

const near = (a, b) => Math.abs(a - b) < 1e-9; const whole = (v) => near(v, Math.round(v));
const sumOf = (side, v) => side.filter((t) => t.v === v).reduce((n, t) => n + t.c, 0);
const sideText = (terms) => (terms.length ? terms.map((t, i) => (i ? `${t.c < 0 ? '-' : '+'}${termText(t)}` : termText(t, { first: true }))).join('') : '0');
const lineOf = (L, R) => `${sideText(L)}=${sideText(R)}`;
const tidy = (a, b, X) => [...(near(a, 0) ? [] : [{ c: a, v: X }]), ...(near(b, 0) && !near(a, 0) ? [] : [{ c: b, v: '' }])];

/** @returns {{ok, X, steps: [{op, line, next, n?, k?, sign?}], answer}|{ok: false}} */
export function equationSteps(src, { steps: engine = null } = {}) {
  const clean = String(src || '').replace(/\s+/g, '').replace(/س/g, 'x').replace(/ص/g, 'y').replace(/[−–]/g, '-').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.'); const out = []; let p = parseLine(clean); let cur = clean;
  if (!p) { // brackets: the engine's (or our own) first readable line follows
    const open = expand(clean); if (!open) return { ok: false }; out.push({ op: 'open', line: clean, next: open.line, bracket: open.bracket }); cur = open.line; p = parseLine(cur); if (!p) return { ok: false };
  }
  const vars = [...new Set([...p.left, ...p.right].map((t) => t.v).filter(Boolean))]; if (vars.length !== 1) return { ok: false }; const X = vars[0];
  if ([...p.left, ...p.right].some((t) => t.raw || !Number.isFinite(t.c))) return { ok: false };
  let [a, b, c, d] = [sumOf(p.left, X), sumOf(p.left, ''), sumOf(p.right, X), sumOf(p.right, '')];
  const step = (op, extra) => { const next = lineOf(tidy(a, b, X), tidy(c, d, X)); out.push({ op, line: cur, next, ...extra }); cur = next; };
  if (p.left.length > tidy(a, b, X).length || p.right.length > tidy(c, d, X).length) step('gather');
  if (near(a, 0) && !near(c, 0)) { [a, b, c, d] = [c, d, a, b]; step('turn'); }
  if (!near(c, 0)) { const n = termText({ c: Math.abs(c), v: X }, { first: true }); const sign = c > 0 ? '-' : '+'; a -= c; c = 0; if (near(a, 0)) return { ok: false }; step('both', { n, sign }); }
  if (!near(b, 0)) { const v = b; d -= b; b = 0; step('both', { n: termText({ c: Math.abs(v), v: '' }, { first: true }), sign: v > 0 ? '-' : '+', m: d + v, left: d }); }
  if (!near(a, 1)) { const k = a; const by = whole(1 / a) && Math.abs(a) < 1 ? { times: Math.round(1 / a) } : { k }; d /= a; const each = termText({ c: d, v: '' }, { first: true }); a = 1; step(by.times ? 'times' : 'share', { ...by, b: d * k, each }); }
  const answer = `${X}=${termText({ c: d, v: '' }, { first: true })}`; if (engine?.length) { const e = parseLine(String(engine.at(-1).expr || '').split('≈')[0].replace(/\s+/g, '')); if (e && e.left.length === 1 && e.left[0].v === X && !near(sumOf(e.right, ''), d)) return { ok: false }; }
  // is it true? the answer goes back into the question
  const val = termText({ c: d, v: '' }, { first: true }); const put = clean.replace(new RegExp(`(\\d*)${X}`, 'g'), (m, n) => (n ? `${n}×${d < 0 || !whole(d) ? `(${val})` : val}` : d < 0 || !whole(d) ? `(${val})` : val)); if (whole(d) && put.length < 22) out.push({ op: 'check', line: cur, next: put }); out.push({ op: 'done', line: answer, next: answer });
  return { ok: true, X, first: clean, steps: out, answer, value: d };
}
/** One bracket on a side is opened: 4(x+2)=20 → 4x+8=20. */
function expand(src) {
  const m = /^(-?\d*)\((-?\d*[xy])([+-])(\d+)\)(.*)$/.exec(src); const m2 = m ? null : /^(.*[=+-])(\d*)\((-?\d*[xy])([+-])(\d+)\)(.*)$/.exec(src); const q = m ? { pre: '', k: m[1], a: m[2], s: m[3], b: m[4], post: m[5] } : m2 ? { pre: m2[1], k: m2[2], a: m2[3], s: m2[4], b: m2[5], post: m2[6] } : null; if (!q || /^[/^×*]/.test(q.post)) return null; // («(x+9)/3=1»: the bar is under the whole bracket)
  const k = q.k === '' ? 1 : q.k === '-' ? -1 : Number(q.k); const c = /^(-?\d*)([xy])$/.exec(q.a); const ac = (c[1] === '' ? 1 : c[1] === '-' ? -1 : Number(c[1])) * k * (q.pre.endsWith('-') ? -1 : 1); const bc = (q.s === '-' ? -1 : 1) * Number(q.b) * k * (q.pre.endsWith('-') ? -1 : 1);
  const pre = q.pre.replace(/[+-]$/, ''); const A = termText({ c: ac, v: c[2] }, { first: true }); const mid = `${pre && !pre.endsWith('=') && ac > 0 ? '+' : ''}${A}${bc < 0 ? '-' : '+'}${Math.abs(bc)}`; const line = `${pre}${mid}${q.post}`; if (/[()]/.test(line)) return null;
  return { line, bracket: !q.pre && k > 1 && q.s === '+' && q.a === c[2] ? { k: String(k), a: q.a, b: q.b, ka: A, kb: String(bc) } : null };
}

// ------------------------------------------------------------------ the moves that fit

const wordy = (src, digits) => mathPlain(String(src), { digits }).replace(/\*/g, '×');
/** The living move for a step: {id, c} from the library when its numbers fit, or one of OWN below. */
export function moveFor(st, { box, digits = 'arabic', dir = 'rtl', seed = 0, used = [] } = {}) {
  const ok = (id, c) => { try { return !checkMove(id, { box, dir, digits, c, maxSeconds: 15 }).problems.length; } catch { return false; } }; const fresh = (list) => { const f = list.filter((q) => !used.includes(q.id)); const L = f.length ? f : list; return L[seed % L.length]; };
  const line = st.line.replace(/-/g, '−'); const next = st.next.replace(/-/g, '−'); const toks = cut(line);
  if (st.op === 'show') { const list = ['arrive_pull_rope', 'arrive_catch_drop', 'write_marker', 'arrive_shuwa_pit'].map((id) => ({ id, c: { line } })); const q = fresh(list); return ok(q.id, q.c) ? q : list.find((x) => ok(x.id, x.c)) || { own: 'write', c: { line } }; }
  if (st.op === 'open' && st.bracket && ok('op_serve_the_bracket', st.bracket)) return { id: 'op_serve_the_bracket', c: st.bracket };
  if (st.op === 'both' && st.sign === '-' && toks.length === 5 && toks[1] === '+' && whole(st.m ?? 0.5) && st.left > 0 && !/[xy]/.test(st.n)) { const c = { line, n: st.n, left: String(st.left), result: next }; if (ok('op_take_from_both', c)) return { id: 'op_take_from_both', c }; }
  if (st.op === 'both' && st.sign === '+' && toks.length === 5 && toks[1] === '−' && /^[xy]$/.test(toks[0]) && whole(st.left ?? 0.5) && st.m > 0) { const c = { line, n: st.n, result: String(st.left) }; if (ok('op_add_same_to_both', c)) return { id: 'op_add_same_to_both', c }; }
  if (st.op === 'share' && [2, 3, 4].includes(st.k) && whole(st.b) && whole(st.b / st.k) && st.b > 0 && st.b <= 24) { const c = { line, x: toks[0].replace(/\d/g, ''), k: st.k, b: st.b, each: String(st.b / st.k) }; if (ok('op_share_into_trays', c)) return { id: 'op_share_into_trays', c }; }
  if (st.op === 'done' && ok('seal_jump_stamp', { line })) return { id: 'seal_jump_stamp', c: { line } };
  if (st.op === 'both' || st.op === 'share' || st.op === 'times') { const by = st.op === 'both' ? `${st.sign === '-' ? '−' : '+'}${st.n}` : st.op === 'share' ? `÷${st.k < 0 ? `(−${Math.abs(st.k)})` : termText({ c: st.k, v: '' }, { first: true })}` : `×${st.times}`; return { own: 'same_on_both', c: { line, by, next } }; }
  return { own: st.op === 'check' ? 'check' : 'next', c: { line, next } };
}

/** His own two hands for any numbers at all. */
/** Back in front of the board (some moves work from behind the numbers). */
const front = (s) => { if (Math.abs(s.at('z') - 60) > 4) { s.c.z.to(s.t, 60, 0.4); s.foot('R', 0, 0.2); s.foot('L', 0.18, 0.2); s.wait(0.36); } };
export const OWN = {
  blank() { /* an empty board: he stands there */ },
  write(s, { line }) { front(s); s.write(s.line(line, { show: false, x: -30 }), { speed: 1.5 }); s.clear(); },
  /** The line goes up small and the next one is written under it. */
  next(s, { line, next, keep = 0.62 }) { front(s); const l = lift(s, line, keep); s.wait(0.15); void l; const n = s.line(next, { show: false, x: 0, y: 214, size: 92 }); s.write(n, { speed: 1.7 }); s.clear(n); s.home({ mood: 'happy' }); },
  check(s, { line, next }) { front(s); const l = s.have(line, { x: 0 }); s.look(l).mood('think'); s.wait(0.3); lift(s, line, 0.62); const n = s.line(next, { show: false, x: 0, y: 214, size: 84 }); s.write(n, { speed: 1.9, color: 'mint' }); s.clear(n); s.nod(2); s.mood('proud'); const b = s.boundsOf(n); const v = s.obj('ink', { pts: [[-20, 4], [-5, -14], [26, 24]], width: 11, color: '#7BE3B0' }, [s.D < 0 ? b.x1 + 50 : b.x0 - 50, 214, 4], { k: 0 }); v.c.k.to(s.t, 1, 0.3); s.dimmed.push(v); s.sfx('ding'); s.home({ mood: 'proud' }); },
  /** The same card on both sides in one throw; then what is left is written. */
  same_on_both(s, { line, by, next }) {
    front(s);
    const l = s.raise(s.have(line, { x: 0, y: 330 }), 336); const eq = l.find('='); const i = l.toks.indexOf(eq); const e = s.posOf(eq); const mid = (L) => { const b = s.boundsOf(L); return b.x; }; const sides = [mid(l.toks.slice(0, i)), mid(l.toks.slice(i + 1))].sort((p, q) => p - q); s.enter(e[0], { face: 0 }); s.look('class').mood('happy');
    const c = ['R', 'L'].map((h) => s.card(by, { hand: h, off: [0, 6, 14] }, { size: 40, pad: 14, round: 10, bg: '#FFC93C', show: false })); const half = c[0].w / 2; // side by side under his chin, however wide they are
    s.reach('B', { R: { chest: [-half - 26, -4, 56] }, L: { chest: [half + 26, -4, 56] } }, { d: 0.28, shape: 'pinch' }); s.show(c, 0.22); s.sfx('pop'); s.wait(0.32); s.reach('B', { R: { chest: [-half - 1, -2, 58] }, L: { chest: [half + 1, -2, 58] } }, { d: 0.12, shape: 'pinch', e: 'in' }); s.sfx('ding'); s.wait(0.36);
    s.look([e[0], 330, 0]).mood('focus'); s.pose({ hip: 9 }, 0.16, { async: true }); s.reach('B', { R: { chest: [-40, -34, 50] }, L: { chest: [40, -34, 50] } }, { d: 0.18, shape: 'pinch' }); s.pose({ hip: 0 }, 0.1, { async: true }); s.hand.R.p.to(s.t, { chest: [-62, 78, 40] }, 0.13, 'in'); s.hand.L.p.to(s.t, { chest: [62, 78, 40] }, 0.13, 'in'); s.shape('B', 'open', 0.08); s.sfx('whoosh');
    c.forEach((q, j) => { q.pos.to(s.t + 0.1, [sides[j], 252, 6], 0.36, 'out', 20); }); s.wait(0.48); s.sfx('place'); s.pop(l, 0.08, 0.3); s.mood('surprise'); s.look('class'); s.rest('B', 0.36); s.wait(0.55);
    s.look(l).mood('happy'); c.forEach((q, j) => { q.pos.to(s.t, [sides[j], 336, 6], 0.24, 'in'); }); s.wait(0.22); s.sfx('slam'); s.hide(c, 0.1, { how: 'shrink' }); for (const q of l.toks) s.wobble(q, 0.06, 0.4); s.burst([sides[0], 336], { r: 60 }); s.burst([sides[1], 336], { r: 60 }); s.wait(0.25);
    lift(s, line, 0.62); const n = s.line(next, { show: false, x: 0, y: 214, size: 92 }); s.write(n, { speed: 1.7, color: 'mint' }); s.clear(n); s.home({ mood: 'proud' });
  },
};
function lift(s, line, k) { const l = s.have(line, { x: 0, y: 330 }); for (const q of s.dimmed || []) s.hide(q, 0.2); s.moveLine(l, { y: 432, x: 0, k: k * 92 / l.size }, 0.4, { e: 'back' }); s.color(l, 'dim', 0.1); s.dimmed = [...l.toks]; s.wait(0.3); return l; }
/** Runs a picked move on a script. */
/** Tools and leftovers of the last move go; the line the class is on stays. */
function clean(s) { if (s.t <= 0) return; const keep = new Set([...(s.now?.toks || []), ...(s.dimmed || [])].map((q) => q.id)); for (const q of s.objs.values()) if (!keep.has(q.id) && q.show.at(s.t) && q.c.op.at(s.t) > 0.01) s.hide(q, 0.22, { how: ['ink', 'glow', 'rope'].includes(q.kind) ? 'fade' : 'shrink' }); }
export function perform(s, m) { clean(s); if (m.own) { OWN[m.own](s, m.c); s.last = m.own; return m.own; } for (const q of s.dimmed || []) s.hide(q, 0.2); s.dimmed = []; byId.get(m.id).run(s, { ...byId.get(m.id).demo, ...m.c }); s.last = m.id; return m.id; }

// ------------------------------------------------------------------ the scene on the card

/** The equation as a scene the card can play: beats {say, ask?, act, ms}. */
export function equationScene(data = {}, { digits = 'arabic', box, dir = 'rtl', seed = 0 } = {}) {
  const src = data.equation || data.steps?.[0]?.expr; let r = equationSteps(src, { steps: data.steps }); if (!r.ok && !data.steps && src) { const l = linearSteps(src); if (l) r = equationSteps(l[0].expr); } if (!r.ok) return { ok: false, error: 'هالمعادلة ما أعرف أحلها بيدي خطوة خطوة.' };
  const mix = Array.from(String(src)).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7); const W = (x) => wordy(x, digits); const used = []; const beats = []; let asked = 0; const X = W(r.X);
  const add = (st, say, ask) => { const act = moveFor(st, { box, digits, dir, seed: seed + mix + beats.length, used }); if (act.id) used.push(act.id); beats.push({ op: st.op, ms: 900, say, ...(ask ? { ask } : {}), act, state: { line: st.next } }); };
  add({ op: 'show', line: r.first, next: r.first }, `هذي معادلتنا: ${W(r.first)}. نبي نعرف كم ${X}.`);
  for (const st of r.steps) {
    if (st.op === 'open') add(st, `نفتح القوس: اللي برا ينضرب في كل اللي داخل. تصير ${W(st.next)}.`);
    else if (st.op === 'gather') add(st, `نجمع المتشابه في كل طرف: ${W(st.next)}.`);
    else if (st.op === 'turn') add(st, `نقلب الطرفين عشان يصير ${X} في البداية: ${W(st.next)}.`);
    else if (st.op === 'both') { asked += 1; add(st, `${st.sign === '-' ? `نطرح ${W(st.n)} من الطرفين الاثنين` : `نضيف ${W(st.n)} للطرفين الاثنين`}، والمساواة ما تتأثر. يبقى ${W(st.next)}.`, asked === 1 ? `وش نسوي للطرفين عشان ${W(st.n)} يروح؟ 🤔` : null); } else if (st.op === 'share') add(st, `نقسم الطرفين على ${st.k < 0 ? `سالب ${W(Math.abs(st.k))}` : W(termText({ c: st.k, v: '' }, { first: true }))}: كل ${X} نصيبها ${W(st.each)}.`, asked ? null : `${W(st.line)}، كم نصيب ${X} الوحدة؟ 🤔`); else if (st.op === 'times') add(st, `نضرب الطرفين في ${W(st.times)}: ${W(st.next)}.`);
    else if (st.op === 'check') add(st, `نتأكد: نحط ${W(r.answer.split('=')[1])} مكان ${X}: ${W(st.next)}. مضبوط!`);
    else add(st, `${W(r.answer)}، وهذا جوابنا ✔️`);
  }
  return { ok: true, kind: 'living', title: `نحلها سوا: ${W(r.first)}`, subject: 'math', beats, answer: r.answer };
}

/** The older «body_math» moves (core/body-math.js cleaned spec) done by the living body, or null when it has no such move. */
export function bodyScene(spec, { digits = 'arabic', box, dir = 'rtl' } = {}) {
  const line = (x) => String(x || '').replace(/-/g, '−').replace(/\*/g, '×').replace(/_/g, '□').replace(/\?/g, '؟').trim(); const W = (x) => wordy(line(x), digits); const ok = (id, c) => { try { return !checkMove(id, { box, dir, digits, c, maxSeconds: 16 }).problems.length; } catch { return false; } }; const beats = []; const add = (act, say) => beats.push({ op: act.id || act.own, ms: 900, say, act, state: {} });
  const split = (x) => cut(line(x)).join('|');
  switch (spec?.move) {
    case 'pull': add({ id: 'arrive_pull_rope', c: { line: split(spec.question) } }, W(spec.question)); break;
    case 'write': add({ own: 'write', c: { line: split(spec.text) } }, W(spec.text)); break;
    case 'carry': case 'sort': { const ch = [...new Set([...(spec.choices || []), ...(spec.wrong || []), spec.answer])]; if (ch.length !== 3) return null; const c = { line: split(spec.problem), answer: line(spec.answer), choices: ch.map(line).sort() }; if (!ok('op_carry_to_blank', c)) return null; add({ id: 'op_carry_to_blank', c }, `وش اللي يناسب الفراغ؟ ${W(spec.answer)}!`); break; }
    case 'split': { const c = { total: spec.total, shares: spec.groups }; if (!ok('split_deal_dates', c)) return null; add({ id: 'split_deal_dates', c }, `نوزع ${W(spec.total)} على ${W(spec.groups)}: كل واحد له ${W(spec.per)}.`); break; }
    case 'point': spec.lines.forEach((l, i) => add(i ? { own: 'next', c: { line: split(spec.lines[i - 1]), next: split(l) } } : { own: 'write', c: { line: split(l) } }, W(l))); break;
    case 'morph': add({ own: 'write', c: { line: split(spec.lines[0]) } }, W(spec.lines[0])); spec.lines.slice(1).forEach((l, i) => { const by = line(spec.ops[i]).replace(/\s+/g, ''); add(by ? { own: 'same_on_both', c: { line: split(spec.lines[i]), by, next: split(l) } } : { own: 'next', c: { line: split(spec.lines[i]), next: split(l) } }, `${by ? `${W(by)} للطرفين: ` : ''}${W(l)}`); }); break;
    default: return null;
  }
  return { ok: true, kind: 'living', title: 'خلفون يشتغل بيده', subject: 'math', beats };
}
/** «وريني حركات خلفون»: every living move, one after another, on its own sample. */
export const galleryLiving = () => ({ ok: true, kind: 'living', title: 'حركات خلفون', subject: 'math', beats: [...MOVES].sort((a, b) => Object.keys(MOMENTS).indexOf(a.moment) - Object.keys(MOMENTS).indexOf(b.moment)).map((m) => ({ op: m.id, ms: 700, say: `${MOMENTS[m.moment]}: ${m.ar}`, act: { id: m.id, c: {} }, fresh: true, state: {} })) });
