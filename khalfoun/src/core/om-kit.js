// Khalfoun 5.13: the small tools the grade 9 / 10 lesson templates share (core/maths-lessons-om*.js):
// writing a polynomial or a line, putting numbers in for س and ص, a scene that is only lines of maths,
// and mk(), which turns a template's short form into a whole lesson body. Pure.

import { evalExpr } from './maths-verify.js';
import { linearOf, polyOf, reduceSteps } from './om-read.js';
import { fracText } from './maths-scenes.js';

export const range = (a, b, s = 1) => { const o = []; for (let i = a; s > 0 ? i <= b + 1e-9 : i >= b - 1e-9; i += s) o.push(i); return o; };
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export const r2 = (v) => { const r = Math.round((v + Math.sign(v) * 1e-9) * 100) / 100; return r === 0 ? 0 : r; };
export const mod = (a, n) => ((a % n) + n) % n;
/** A value as the board writes it: an integer, a fraction with a small bottom, or 2 decimals. */
export function show(v) {
  const z = Math.round(v * 1e9) / 1e9; if (Number.isInteger(z)) return String(z === 0 ? 0 : z);
  for (let d = 2; d <= 12; d += 1) { const n = Math.round(v * d); if (Math.abs(n / d - v) < 1e-9) return fracText(n, d); }
  return String(r2(v));
}
/** The same as a decimal: 0.5, 2.75 (for money, measures and rates, where a fraction reads badly). */
export const dec = (v, k = 2) => String(Number((Math.round((v + Math.sign(v) * 1e-9) * 10 ** k) / 10 ** k).toFixed(k)));
export const neg = (v) => { const s = typeof v === 'string' ? v : show(v); return s.startsWith('-') ? `(${s})` : s; };
export const sgn = (v) => (v < 0 ? `- ${show(-v)}` : `+ ${show(v)}`);
/** A checked claim: this sum is that number. */
export const ev = (expr, expect) => ({ task: 'evaluate', expr: String(expr), expect });
export function primesOf(n) { const o = []; let m = n; for (let p = 2; p * p <= m; p += 1) while (m % p === 0) { o.push(p); m /= p; } if (m > 1) o.push(m); return o; }

const term = (k, v, first) => { const a = Math.abs(k); const s = `${v && a === 1 ? '' : show(a).includes('/') && v ? `(${show(a)})` : show(a)}${v}`; return first ? `${k < 0 ? '-' : ''}${s}` : ` ${k < 0 ? '-' : '+'} ${s}`; };
/** [c0, c1, c2, c3] → «x^2 - 5x + 6». */
export function fmtPoly(c, v = 'x') { let s = ''; for (let i = c.length - 1; i >= 0; i -= 1) if (c[i]) s += term(c[i], i === 0 ? '' : i === 1 ? v : `${v}^${i}`, !s); return s || '0'; }
/** {x, y, c} → «3x + 2y - 4». */
export function fmtLin({ x = 0, y = 0, c = 0 }) { let s = ''; for (const [k, v] of [[x, 'x'], [y, 'y'], [c, '']]) if (k) s += term(k, v, !s); return s || '0'; }
/** Numbers in for the letters: «2x^2 - 3», {x: 4} → «2*(4)^2 - 3». */
export function plug(expr, vals) {
  const s = String(expr); let out = '';
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i]; const before = out.trimEnd().at(-1) || '';
    if ((c === 'x' || c === 'y') && vals[c] !== undefined) { const z = String(vals[c]); const touch = /[\d)xy]/.test(before); out += `${touch ? '*' : ''}${touch || z.startsWith('-') || /[(\d]/.test(s[i + 1] || '') || s[i + 1] === 'y' ? `(${z})` : z}`; } else if (c === '(' && /[\d)]/.test(before)) out += '*('; else if (/\d/.test(c) && before === ')') out += `*${c}`; else out += c;
  }
  return out;
}
/** «2(x + 3) + 4(x + 1)» → «2x + 6 + 4x + 4»: every bracket opened, nothing collected yet. */
export function expandLin(expr) {
  const s = String(expr).replace(/\s+/g, ''); const out = []; const re = /([+-]?)(?:(\d*)\*?\(([^()]+)\)|(\d*(?:\.\d+)?[xy]?))/g; let m;
  while ((m = re.exec(s)) && m[0]) { const k = m[1] === '-' ? -1 : 1; if (m[3]) { const l = linearOf(m[3]); const f = k * (m[2] ? Number(m[2]) : 1); for (const [v, n] of [[l.x, 'x'], [l.y, 'y'], [l.c, '']]) if (v) out.push([f * v, n]); } else { const l = linearOf(m[4]); for (const [v, n] of [[l.x, 'x'], [l.y, 'y'], [l.c, '']]) if (v) out.push([k * v, n]); } }
  return out.map(([k, v], i) => term(k, v, i === 0)).join('');
}

export const polar = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
export const ring = (n, cx, cy, r, from = 90) => range(0, n - 1).map((i) => polar(cx, cy, r, from + (360 * i) / n));

/** A solid as figure parts, standing in [0, 12] × [0, 8]: box · pyramid · prism (n sides) · cylinder · cone · sphere. */
export function solid(kind, { n = 3, c = 'blue', cx = 6, y0 = 1.7, h = 4.4, r = 3 } = {}) {
  const flat = 0.32; const oval = (y, q = r) => range(0, 345, 15).map((d) => [cx + q * Math.cos((d * Math.PI) / 180), y + q * flat * Math.sin((d * Math.PI) / 180)]);
  const base = (y, k, from) => range(0, k - 1).map((i) => { const d = ((from + (360 * i) / k) * Math.PI) / 180; return [cx + r * Math.cos(d), y + r * flat * Math.sin(d)]; });
  if (kind === 'sphere') return [{ t: 'circle', p: [cx, 4], r, c, fill: true }, { t: 'curve', p: [...oval(4), oval(4)[0]], c, dash: true, w: 2 }];
  if (kind === 'cylinder') return [{ t: 'poly', p: oval(y0), c }, { t: 'poly', p: oval(y0 + h), c }, { t: 'seg', p: [[cx - r, y0], [cx - r, y0 + h]], c }, { t: 'seg', p: [[cx + r, y0], [cx + r, y0 + h]], c }];
  if (kind === 'cone') return [{ t: 'poly', p: oval(y0), c }, { t: 'poly', p: [[cx - r, y0], [cx + r, y0], [cx, y0 + h]], c, w: 0 }, { t: 'seg', p: [[cx - r, y0], [cx, y0 + h]], c }, { t: 'seg', p: [[cx + r, y0], [cx, y0 + h]], c }];
  if (kind === 'pyramid') { const b = base(y0 + 0.2, 4, 20); const top = [cx, y0 + h]; return [{ t: 'poly', p: b, c }, ...b.map((q) => ({ t: 'seg', p: [q, top], c }))]; }
  if (kind === 'box') { const w = r * 1.6; const d = r * 0.6; const x = cx - (w + d) / 2; const A = [[x, y0 - 0.6], [x + w, y0 - 0.6], [x + w, y0 + h - 1.4], [x, y0 + h - 1.4]]; const B = A.map(([a, b]) => [a + d, b + d]); return [{ t: 'poly', p: A, c }, { t: 'poly', p: [A[3], A[2], B[2], B[3]], c }, { t: 'poly', p: [A[1], B[1], B[2], A[2]], c }]; }
  const from = n === 3 ? 200 : 180 / n; const b = base(y0, n, from); const t = base(y0 + h, n, from); return [{ t: 'poly', p: b, c }, { t: 'poly', p: t, c }, ...b.map((q, i) => ({ t: 'seg', p: [q, t[i]], c }))];
}

/** A figure scene (core/figure-scene.js). */
export const fig = (title, view, items, beats, axes) => ({ kind: 'figure', data: { title, view, items, beats, ...(axes ? { axes } : {}) } });
/** A bar cut into parts [weight, label, colour] at height y (percentages, ratios, shares). */
export function strip(y, h, parts, { x0 = 1, x1 = 11 } = {}) {
  const W = parts.reduce((s, q) => s + q[0], 0); let x = x0; const out = [];
  for (const [w, s, c, o] of parts) { const e = x + ((x1 - x0) * w) / W; out.push({ t: 'poly', p: [[x, y], [e, y], [e, y + h], [x, y + h]], c: c || 'blue', ...(o || {}) }); if (s) out.push({ t: 'txt', p: [(x + e) / 2, y + h / 2], s, c: c === 'dim' ? 'ink' : c || 'blue', size: 22 }); x = e; }
  return out;
}
/** The points of y = f(x), left to right. */
export const curve = (f, x0, x1, c = 'blue', n = 60) => ({ t: 'curve', p: range(0, n).map((i) => { const x = x0 + ((x1 - x0) * i) / n; return [x, f(x)]; }).filter((q) => Number.isFinite(q[1]) && Math.abs(q[1]) < 1e6), c });
/** The frame that holds these points, with some air. */
export const frame = (P, air = 0.12) => { const X = P.map((p) => p[0]); const Y = P.map((p) => p[1]); const [a, b, c, d] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; const w = (b - a || 1) * air; const h = (d - c || 1) * air; return [a - w, b + w, c - h, d + h]; };
/** «2:3», «2 إلى 3», «1:2:3» in a question → [2, 3], or null. */
export const ratioOf = (q) => { const m = /(\d+(?:\.\d+)?)\s*(?::|الي|الى)\s*(\d+(?:\.\d+)?)(?:\s*(?::|الي|الى)\s*(\d+(?:\.\d+)?))?/.exec(q.t); return m ? [m[1], m[2], m[3]].filter((v) => v !== undefined).map(Number) : null; };
/** The question's other numbers, once these ones are used. */
export const without = (q, L) => { const o = [...L]; return q.n.filter((v) => { const i = o.indexOf(v); if (i >= 0) { o.splice(i, 1); return false; } return true; }); };
/** The real roots of c0 + c1·x + c2·x², smallest first. */
export const rootsOf = (c) => { if (!c[2]) return c[1] ? [-c[0] / c[1]] : []; const D = c[1] * c[1] - 4 * c[2] * c[0]; if (D < -1e-9) return []; const s = Math.sqrt(Math.max(0, D)); return [...new Set([(-c[1] - s) / (2 * c[2]), (-c[1] + s) / (2 * c[2])].map((v) => { const r = Math.round(v * 1e12) / 1e12; return r === 0 ? 0 : r; }))].sort((a, b) => a - b); };
export const point = (p) => `(${show(p[0])}، ${show(p[1])})`;
export const pointDec = (p) => `(${dec(p[0])}، ${dec(p[1])})`;

/** A scene of maths lines only, one under the other: [maths, what we did, colour]. The class is asked before the last. */
export function lines(title, rows) {
  const L = rows.filter(Boolean).slice(0, 7); const n = L.length; const H = 10; const gap = (H - 1.4) / Math.max(n, 2); const items = [];
  L.forEach(([m, w, c], i) => { const y = H - 0.9 - gap * (i + 0.35); const big = String(m).length; items.push({ t: 'txt', p: [8, y], s: String(m), c: c || 'ink', size: Math.max(17, Math.min(34, big > 14 ? 34 - (big - 14) * 0.62 : 34)) }); if (i < n - 1) items.push({ t: 'seg', p: [[8, y - gap * 0.3], [8, y - gap * 0.62]], c: 'dim', w: 3, arrow: true }); });
  const F = fig(title, [0, 16, 0, H], items, L.map(([, w], i) => ({ say: w, upto: Math.min(items.length, i * 2 + 1), ...(i === n - 1 && n > 1 ? { ask: 'كم الجواب؟ 🤔' } : {}) }))); F.data.lines = true; return F; // (nothing to see but the lines the board writes anyway)
}

/**
 * A lesson body from its short form. T title · G the idea · S scene · q the question on the board · s the worked
 * lines [maths, reason, living move?] · v what to check · a the answer · ck the class's question [q, sum, answer, wrong…]
 * · slip [wrong, why] · back [maths, why] · cmp [[maths, why], …] · table rows · hook · stage.
 */
export function mk({ T, G, S, q, s, v, a, ck, slip, back, cmp, table, hook, stage }) {
  const steps = s.filter(Boolean).map(([expr, why, act]) => ({ expr: String(expr), why, ...(act ? { act } : {}) })).filter((x, i, l) => !i || x.expr !== l[i - 1].expr);
  const [cq, cv, ca, cw] = ck; const text = (w) => (typeof w === 'number' ? show(w) : String(w));
  return {
    title: T, goal: G, scene: S, example: { q: String(q), steps, verify: v }, ans: String(a),
    check: { q: cq, verify: typeof cv === 'string' ? ev(cv, typeof ca === 'number' ? ca : evalExpr(cv)) : cv, answer: text(ca), wrong: cw.map(text) },
    ...(slip ? { slip: { wrong: String(slip[0]), why: slip[1] } } : {}), ...(back ? { back: { expr: String(back[0]), why: back[1] } } : {}), ...(cmp ? { cmp } : {}), ...(table ? { table } : {}), ...(hook ? { hook } : {}), ...(stage ? { stage } : {}),
  };
}

/** A word without what changes from one to many: «أكواب» and «كوب» are «كب», «ساعات» and «ساعة» begin alike. */
export const bone = (w) => String(w || '').replace(/^(?:وال|بال|لل|ال|و(?=[ء-ي]{3}))/, '').replace(/كيلو ?مترات|كيلو ?متر|كيلو(?=$)/, 'كم').replace(/[اوييةهءأإآىئؤ]/g, '');
const alike = (a, b) => { const [x, y] = [bone(a), bone(b)]; return x.length > 0 && y.length > 0 && (x === y || (Math.min(x.length, y.length) >= 2 && (x.startsWith(y) || y.startsWith(x)))); };
const PLAIN = /^(?:كم|في|من|ب|بـ|علي|كل|لكل|مع|عن|الي|و|كان|ريال عماني|اللي|عشان|نحتاج|تقريبا|يكلف|تكلف|سعر|ثمن|بسعر)$/;
/** The words that say what a number counts: the ones after it, and the noun just before it («قياسها 100»). */
const about = (t, at, len) => { const tail = t.slice(at + len).split(/[,\d]|\s(?:ب|في|لكل|كل|كم|مع|و)\s/)[0].trim().split(/\s+/).slice(0, 3).filter((w) => w && !PLAIN.test(w)); return tail; };
/** Three numbers of a proportion, matched by what they count: {a, b, c} with a → b and c counted like a. Null when that is not clear. */
export function pairUp(q) {
  const M = [...q.t.matchAll(/\d+(?:\.\d+)?/g)]; if (M.length !== 3 || !/كم|بكم/.test(q.t)) return null; const [A, B, C] = M.map((m) => about(q.t, m.index, m[0].length)); const v = M.map((m) => Number(m[0]));
  const s = (P, Q) => P.filter((w) => Q.some((z) => alike(w, z))).length; const a = s(C, A); const b = s(C, B); const min = /دقيق|دقائ|دقاي/; const hr = /ساع/; const T = (P) => (P.some((w) => min.test(w)) ? 1 : P.some((w) => hr.test(w)) ? 60 : 0);
  const [tA, tB, tC] = [A, B, C].map(T); if (tC && !a && !b && (tA || tB)) { const k = tC / (tA || tB); const c = v[2] * k; const pre = [`${dec(v[2])} ${tC === 60 ? 'ساعات' : 'دقائق'} = ${dec(c)} ${tC === 60 ? 'دقيقة' : 'ساعة'}`, 'نخلي الوقت بنفس الوحدة']; return tA ? { a: v[0], b: v[1], c, pre } : { a: v[1], b: v[0], c, pre }; }
  return a > b ? { a: v[0], b: v[1], c: v[2] } : b > a ? { a: v[1], b: v[0], c: v[2] } : null;
}
/** «زبيب وجزر وتمر بنسبة …», «الإناث إلى الذكور 3:2» → the n names, in their order. */
export function namesOf(t, n) {
  const at = t.search(/\d+(?:\.\d+)?\s*:\s*\d/); if (at < 0) return null; const W = t.slice(0, at).trim().split(/\s+/).filter((w) => !/^(?:بنسبه|نسبه|بالنسبه|ب|هي|كانت|=|بين|عدد|اصوات|كتله|قسم\S*|نقسم|وزع\S*|خلطنا|الي|و|\d.*|ريال|علي|في)$/.test(w));
  if (/ الي (?=[ء-ي])/.test(t.slice(0, at)) && n === 2) { const m = /([ء-ي]+) الي ([ء-ي]+)/.exec(t.slice(0, at)); return m ? [m[1], m[2]] : null; }
  const L = W.slice(-n); return L.length === n && L.slice(1).every((w) => /^و/.test(w)) ? L.map((w, i) => (i ? w.slice(1) : w)) : null;
}
/** a/b in its lowest terms: «4/15», never 0.27. */
export const fr = (a, b) => { if (!b) return '0'; const g = gcd(a, b) * Math.sign(b); return b / g === 1 ? String(a / g || 0) : `${a / g}/${b / g}`; };

/** «زاوية أ ٧٢ وزاوية ب ٤٥ وطول أ ب ٢٠ كم طول أ ج»: the angles {ا, ب, ج}, the sides {اب, اج, بج} and what is asked. Null when no corner is named. */
export function triOf(q) {
  const V = '[ابج]'; const ang = {}; const side = {}; const name = (s) => [...s].sort((x, y) => 'ابج'.indexOf(x) - 'ابج'.indexOf(y)).join(''); const at = Math.max(q.t.lastIndexOf('كم '), q.t.lastIndexOf('اوجد '), q.t.lastIndexOf('احسب ')); if (at < 0) return null; const [known, ask] = [q.t.slice(0, at), q.t.slice(at)];
  for (const m of known.matchAll(new RegExp(`(?:زاويه|الزاويه) (${V})(?: (?:فيه|قياسها|هي|=))* (\\d+(?:\\.\\d+)?)`, 'g'))) ang[m[1]] = +m[2]; for (const m of known.matchAll(new RegExp(`(?<![ء-ي])و?(${V}) ?(${V})(?: (?:طوله|هو|=))* (\\d+(?:\\.\\d+)?)`, 'g'))) if (m[1] !== m[2]) side[name(m[1] + m[2])] = +m[3];
  const wa = new RegExp(`زاويه (${V})(?![ء-ي])`).exec(ask); const ws = wa ? null : new RegExp(`(?<![ء-ي])(${V}) ?(${V})(?![ء-ي])`).exec(ask); if ((!wa && !ws) || /\d/.test(ask) || (ws && ws[1] === ws[2])) return null;
  const n = Object.keys(ang).length + Object.keys(side).length; return n === 3 && q.n.length === 3 ? { ang, side, ask: wa ? wa[1] : name(ws[1] + ws[2]), given: q.n } : null;
}
/** The side across a corner: ا → بج. */
export const across = { ا: 'بج', ب: 'اج', ج: 'اب', بج: 'ا', اج: 'ب', اب: 'ج' };
export const KIT = { triOf, across, bone, pairUp, namesOf, fr, range, gcd, r2, mod, show, dec, neg, sgn, ev, primesOf, fmtPoly, fmtLin, plug, expandLin, polar, ring, solid, strip, curve, frame, ratioOf, without, rootsOf, point, pointDec, fig, lines, mk, evalExpr, linearOf, polyOf, reduceSteps };
