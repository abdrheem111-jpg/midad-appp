// Khalfoun 5.13: which of his living moves (core/alive/moves) fits which grade 9 / 10 topic, with the
// question's OWN numbers. A move is offered only when its numbers really work (core/alive/brief.js checks it),
// so a lesson never shows a move beside other numbers. Pure.

import { resolveAct } from './alive/brief.js';
import { equationSteps, moveFor } from './alive/solve.js';
import { gcd, primesOf } from './om-kit.js';

const M = (s) => String(s).replace(/\s+/g, '').replace(/-/g, '−').replace(/\*/g, '×');
const int = Number.isInteger;
const cutN = (n) => { const P = primesOf(n); return P.length === 4 ? [[P[0], P[3]], [P[1], P[2]]] : null; };
const minus = (a, b) => (int(a) && int(b) && a > 0 && b > 0 && a <= 9 && b <= 9 ? { id: 'turn_then_backstep', a, b } : null);
const walk = (a, b) => { const pos = int(a) && int(b) && Math.abs(a) <= 9 && Math.abs(b) <= 9; if (!pos) return null; return b > 0 ? { id: 'walk_forward_back_add', a, b, c: 4, d: -6 } : b < 0 ? { id: 'walk_forward_back_add', a: -3, b: 5, c: a, d: b } : null; };
const two = (p, q) => { const g = gcd(p, q); const [a, b] = [Math.min(p, q) / g, Math.max(p, q) / g]; return int(a) && int(b) && a < b && b <= 6 ? { id: 'two_hands_ratio', p: a, q: b, k: [2, 3, 4] } : null; };
const arms = (...A) => { const L = A.filter((v) => v > 4 && v < 180); return L.length ? { id: 'top_angle_arms', angles: L.slice(0, 3) } : null; };
const onions = (k, n, m) => ([2, 3].includes(k) && int(n) && n >= 1 && n <= 4 && int((m - n) / k) && (m - n) / k > 0 ? { id: 'op_peel_the_onion', k, n, m } : null);
const bracket = (e) => { const m = /^(\d+)\((x|\d*x)\s*\+\s*(\d+)\)$/.exec(String(e).trim()); if (!m) return null; const k = Number(m[1]); const a = m[2] === 'x' ? 1 : Number(m[2].slice(0, -1)); return { id: 'op_serve_the_bracket', k: m[1], a: m[2], b: m[3], ka: `${k * a}x`, kb: String(k * Number(m[3])) }; };

/** Topic → the move that carries its idea, from the numbers of this question: (params, lesson) → act | null. */
const IDEA = {
  'g9-primes': ({ n }) => { const parts = n <= 200 && cutN(n); return parts ? { id: 'split_wedge_primes', n, parts } : null; },
  'g9-directed': ({ a, op, b }) => (op === '-' && b < 0 && a > 0 ? minus(a, -b) : op === '+' ? walk(a, b) : a < 0 && b < 0 ? { id: 'compare_sea_depth', a: Math.max(a, b), b: Math.min(a, b) } : null),
  'g9-order': (p, l) => { const e = l.example.q; const m = /(\d+)\s*[×÷]\s*(\d+)/.exec(e); if (!m || /\(/.test(e)) return null; const line = M(e); const at = line.indexOf(M(m[0])); return at < 0 ? null : { id: 'spot_circle_it', line, ...pieces(line, M(m[0])) }; },
  'g9-standard-form': ({ v }) => { const s = String(v); const m = /^([1-9])(0{3,9})$/.exec(s); return m ? { id: 'arrive_roll_the_zeros', lead: m[1], zeros: m[2].length } : null; },
  'g9-like-terms': (p, l) => { const t = l.example.q.match(/[+-]?\s*\d*[a-z]?/g)?.map((x) => x.replace(/\s/g, '')).filter(Boolean) || []; return t.length === 3 ? { id: 'arrive_hang_terms', line: M(t.map((x, i) => (i ? `|${x}` : x)).join('')) } : null; },
  'g9-brackets': (p, l) => bracket(l.example.q),
  'g9-triangle-angles': (p) => arms(p.A, p.B, p.k === 'sum' ? 180 - p.A - p.B : 0),
  'g9-angles-point': (p) => arms(...(p.L || [])),
  'g9-quad-angles': (p) => arms(...(p.L || [])),
  'g9-parallel-angles': (p) => arms(p.a, 180 - p.a),
  'g9-polygon': (p) => arms((180 * (p.n - 2)) / p.n),
  'g9-construct': ({ k, a, b, c }) => { if (k !== 'tri') return null; const s = [a, b, c].sort((x, y) => x - y); return s[0] + s[1] <= s[2] ? { id: 'arms_that_cannot_meet', c: s[2], a: s[0], b: s[1], a2: s[2] - s[1] + 2 } : { id: 'arms_that_cannot_meet', c: 8, a: 3, b: 4, a2: 5 }; },
  'g9-line-equation': (p, l) => { const m = /^y = (?:(\d+))?x \+ (\d+)$/.exec(l.ans || ''); return m && m[1] ? { id: 'one_across_then_climb', m: Number(m[1]), b: Number(m[2]) } : { id: 'one_across_then_climb', m: 2, b: 1 }; },
  'g9-gradient': () => ({ id: 'one_across_then_climb', m: 2, b: 1 }),
  'g9-share-ratio': ({ T, r }) => (r?.length === 2 && r[0] + r[1] <= 10 && int(T / (r[0] + r[1])) ? { id: 'split_falaj_turns', total: T, a: r[0], b: r[1] } : null),
  'g9-direct-prop': ({ a, b }) => two(a, b),
  'g9-scale': () => ({ id: 'two_hands_ratio', p: 1, q: 2, k: [3, 5, 7] }),
  'g10-proportion': ({ w }) => (w === 1 ? { id: 'two_hands_ratio', p: 1, q: 3, k: [2, 3, 4] } : null),
  'g9-circle-area': ({ k }) => (k === 'C' ? { id: 'roll_out_the_wheel' } : null),
  'g9-circle-parts': () => ({ id: 'roll_out_the_wheel' }),
  'g9-area-shapes': ({ k, a, h }) => { if (k !== 'par') return null; const t = [[3, 4, 5], [4, 3, 5]].find((x) => x[1] === h); return t && a >= 5 && a <= 8 ? { id: 'lean_the_board_stack', w: a, h, by: t[0], side: t[2] } : { id: 'lean_the_board_stack', w: 6, h: 4, by: 3, side: 5 }; },
  'g9-linear-eq': ({ a, b, c, d, src }) => (!c && !src ? onions(a, b, d) : null),
  'g10-inverse-fn': ({ a, b, d }) => (d === 1 ? onions(a, b, 2 * a + b) : null),
  'g10-sketch-quad': ({ c }) => (c[2] < 0 ? { id: 'top_coffee_on_curve' } : null),
  'g9-quad-table': ({ c }) => (c[2] < 0 ? { id: 'top_coffee_on_curve' } : null),
  'g10-elevation': ({ A }) => arms(A, 90),
  'g10-trig-obtuse': ({ A }) => (A < 180 ? arms(180 - A, A) : null),
  'g10-bearing': ({ b }) => (b < 180 && b > 4 ? arms(b) : null),
  'g10-vector-arith': ({ u, v, m, n }) => (m === 1 && n === 1 ? walk(u[0], v[0]) : null),
  'g9-wheel': () => ({ id: 'roll_out_the_wheel' }),
  'g9-part-circle': ({ k }) => (k === 'P' ? { id: 'roll_out_the_wheel' } : null),
  'g9-unit-rate': ({ v, t }) => (v > t ? two(t, v) : null),
  'g9-temperature': ({ a, b }) => walk(a, b),
  'g10-cyclic-x': ({ p, q }) => { const x = (180 - p[0] - q[0]) / (p[1] + q[1]); return arms(p[1] * x + p[0], q[1] * x + q[0]); },
  'g10-circle-right': () => arms(90),
  'g10-elevation-eye': ({ A }) => arms(A, 90),
  'g10-trig-quadrant': ({ A }) => (A === 90 ? arms(90) : null),
};
/** Topic → the living move that shows the usual mistake, with a question where that mistake is made. */
const SLIP = {
  'g9-fraction-ops': ({ a, b, op, c, d }) => (op === '+' && b !== d && a < b && c < d ? { id: 'slip_add_the_bottoms', ...(a / b >= c / d ? { a: [a, b], b: [c, d] } : { a: [c, d], b: [a, b] }) } : null),
  'g10-alg-frac-ops': ({ op }) => (op === '+' ? { id: 'slip_add_the_bottoms' } : null),
  'g9-brackets': (p, l) => { const m = /^(\d+)\(x\s*\+\s*(\d+)\)$/.exec(l.example.q); return m && Number(m[1]) <= 6 ? { id: 'slip_second_guest', k: Number(m[1]), a: 'x', b: Number(m[2]), test: 1 } : null; },
  'g9-expand-neg': () => ({ id: 'slip_dropped_minus' }),
  'g9-linear-eq': ({ a, b, c, d, src }) => (a === 1 && b > 0 && !c && !src && d > b ? { id: 'slip_one_side_only', x: 'x', n: b, b: d } : null),
};
/** Where a piece stands in a line cut at its signs: {from, to}. */
function pieces(line, part) {
  const cut = line.split(/([+−×÷=])/).filter(Boolean); const want = part.split(/([+−×÷=])/).filter(Boolean);
  for (let i = 0; i + want.length <= cut.length; i += 1) if (want.every((w, j) => cut[i + j] === w)) return { from: i, to: i + want.length - 1 };
  return { from: 0, to: 0 };
}

const cache = new Map();
/** The act when its numbers work, else null (checked once, remembered). */
function good(act) {
  if (!act) return null; const k = JSON.stringify(act); if (!cache.has(k)) { if (cache.size > 300) cache.clear(); let ok = false; try { ok = resolveAct(act).move?.id === act.id; } catch { ok = false; } cache.set(k, ok); }
  return cache.get(k) ? act : null;
}
const tryIt = (table, topic, p, l) => { try { return good(table[topic]?.(p || {}, l) || null); } catch { return null; } };

/** The move that shows the idea of this lesson with its own numbers, or null. */
export const ideaMove = (l) => tryIt(IDEA, l.topic, l.params, l);
/** The move that makes the usual mistake of this lesson, or null. */
export const slipMove = (l) => tryIt(SLIP, l.topic, l.params, l);

/** «180 كم في 2 ساعة: كم السرعة؟» → a word problem in 2 to 4 pieces for the unrolled rug, or null. */
export function storyMove(l) {
  const t = String(l.title); if (/[xy=^√]|\d\s*[+×÷/]\s*\d/.test(t)) return null;
  const parts = t.replace(/\s*\((.*?)\)/g, '، $1').split(/[:،]\s*/).map((s) => s.trim()).filter(Boolean); if (parts.length < 2 || parts.length > 4 || parts.some((s) => s.length > 30)) return null;
  return good({ id: 'arrive_unroll_problem', phrases: parts });
}

/** The living move of each worked line that has one: his own hands on the question's own numbers. */
export function stepMoves(l) {
  const S = l.example.steps; const out = new Map(); const line = (e) => String(e).replace(/\s+/g, '');
  const eq = (e) => /^[0-9x+\-().]+=[0-9x+\-().]+$/.test(line(e)) && /x/.test(e);
  S.forEach((s, i) => { if (s.act) { const a = good(s.act); if (a) out.set(i, a); } });
  for (let i = 1; i < S.length; i += 1) {
    if (out.has(i) || !eq(S[i - 1].expr) || !eq(S[i].expr)) continue;
    const r = equationSteps(line(S[i - 1].expr)); const st = r.ok ? r.steps.find((q) => q.op !== 'gather') : null; if (!st || !['both', 'share', 'times', 'open'].includes(st.op) || line(st.next) !== line(S[i].expr)) continue;
    const m = moveFor(st, { seed: i }); if (m) out.set(i, m.own ? { own: m.own, c: m.c } : { id: m.id, ...m.c });
  }
  // the first line comes in by his hands and the last one gets his stamp; the lines between stay on the board
  const plain = (e, max) => { const t = line(e); return t.length >= 2 && t.length <= max && /^[0-9x+\-×*()^=.√]+$/.test(t) && /\d/.test(t); }; const seed = [...String(l.title)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const last = S.length - 1; if (last > 0 && !out.has(0) && plain(S[0].expr, 15)) { const t = M(S[0].expr); const a = ['arrive_pull_rope', 'arrive_catch_drop', 'arrive_shuwa_pit', 'write_marker'].map((_, i, L) => ({ id: L[(i + seed) % L.length], line: t })).find((q) => good(q)); if (a) out.set(0, a); }
  if (last > 0 && !out.has(last) && plain(S[last].expr, 11)) { const a = good({ id: 'seal_jump_stamp', line: M(S[last].expr) }); if (a) out.set(last, a); }
  return out;
}
