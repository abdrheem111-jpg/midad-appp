// Khalfoun 5.13: the explanation stage's figures. A `figure` is a drawn maths picture (a triangle, a
// circle, a graph, a solid…) and its items are `part`s: the hypotenuse, an angle, the radius, a point
// on the curve. A part has its own place, so it can come later, be pointed at, marked and updated.
//
// Three jobs, all pure (no DOM, no pixels from the author):
//   • cleanFigure / cleanPart / partOn: the vocabulary (what an author may write), called by
//     core/stage-script.js. Numbers are clamped; what makes no sense is left out with a reason.
//   • figureSize: how much room a figure wants, called by core/stage-layout.js.
//   • figureGeo: the picture as a few polylines, fills, dots and texts in card pixels, and for every
//     part its own ink, its label (placed where it covers nothing) and the box around both.
// renderer/stage.js only strokes what is here, so geometry is tested without a canvas.
//
// One rule of numbering for every polygon: vertices go clockwise from the top (from the top right when
// the top is flat); side K joins vertex K to the next one. So in a triangle vertex1 is the top, side1
// the right side, side2 the base; in a rectangle side1 is the right side, side2 the base, side4 the top.

import { parse, evaluate, roots, paramsOf } from './math-expr.js';
import { parseDisplay, layout as mathLayout } from './math-layout.js';

export const SHAPES = ['triangle', 'rect', 'square', 'parallelogram', 'trapezoid', 'polygon', 'circle', 'angle', 'lines', 'graph', 'fraction', 'solid', 'venn'];
const SOLIDS = ['cube', 'box', 'cylinder', 'cone', 'sphere', 'pyramid'];
const POLYGONS = ['triangle', 'rect', 'square', 'parallelogram', 'trapezoid', 'polygon'];
/** Other names an author may use for a shape. */
const SHAPE_ALIAS = { rectangle: ['rect'], right_triangle: ['triangle', { right: true }], function: ['graph'], plot: ['graph'], axes: ['graph'], plane: ['graph'], pie: ['fraction', { as: 'circle' }], cuboid: ['solid', { kind: 'box' }], sets: ['venn'], ...Object.fromEntries(SOLIDS.map((k) => [k, ['solid', { kind: k }]])) };

const TAU = Math.PI * 2;
const rad = (d) => (d * Math.PI) / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const AR = '٠١٢٣٤٥٦٧٨٩';
const fine = (v) => Math.round(v * 1000) / 1000 + 0; // + 0: never a «−0» on an axis
/** A number from a number or a string in either digits; null when it is not one. */
const numOf = (v) => { if (typeof v === 'string') { const s = v.trim().replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace('٫', '.'); if (!s) return null; v = Number(s); } return typeof v === 'number' && Number.isFinite(v) ? v : null; };
const pos = (v, lo, hi) => { const n = numOf(v); return n === null || n <= 0 ? undefined : clamp(n, lo, hi); };
const within = (v, lo, hi) => { const n = numOf(v); return n === null ? undefined : clamp(n, lo, hi); };

// ------------------------------------------------------------------ the vocabulary: figure

/** The function as a tree, or null when it cannot be read (never run as code: core/math-expr.js). */
const TREES = new Map();
export function fnTree(src) {
  const key = String(src ?? '').slice(0, 60);
  if (TREES.has(key)) return TREES.get(key);
  let t = null;
  try { t = parse(key); if (paramsOf(t).length || ![-7.3, -2.1, -0.4, 0, 0.3, 1.7, 5.9].some((x) => Number.isFinite(evaluate(t, x)))) t = null; } catch { t = null; }
  if (TREES.size > 200) TREES.clear();
  TREES.set(key, t);
  return t;
}

/** Three real sides in the author's order [side1, side2 (base), side3], or null. */
function realSides(a) { if (!Array.isArray(a) || a.length !== 3) return null; const s = a.map((v) => pos(v, 0.001, 1e6)); return s.every(Boolean) && s[0] + s[1] > s[2] * 1.0001 && s[1] + s[2] > s[0] * 1.0001 && s[0] + s[2] > s[1] * 1.0001 ? s : null; }
/** Three angles [at vertex1, 2, 3] adding up to 180 (a missing one is worked out), or null. */
function realAngles(a) {
  if (!Array.isArray(a) || a.length < 2 || a.length > 3) return null;
  const s = [0, 1, 2].map((i) => pos(a[i], 0.5, 179) ?? null); const sum = s.reduce((n, v) => n + (v || 0), 0);
  if (s.filter((v) => v === null).length === 1) { if (sum >= 179) return null; return s.map((v) => v ?? 180 - sum); }
  return s.every(Boolean) && Math.abs(sum - 180) < 2 ? s.map((v) => (v * 180) / sum) : null;
}

/**
 * A figure's fields, cleaned. T(key, max) reads a text field (stage-script's cleaner), note(reason)
 * records what was left out. Null when the shape itself is unknown.
 */
export function cleanFigure(raw, T, note = () => {}) {
  let shape = String(raw.shape ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_'); let r = raw;
  if (!SHAPES.includes(shape) && SHAPE_ALIAS[shape]) { const [s, extra] = SHAPE_ALIAS[shape]; shape = s; r = { ...raw, ...extra }; }
  if (!SHAPES.includes(shape)) { note(`unknown shape ${String(raw.shape).slice(0, 20)}`); return null; }
  const e = { shape, title: T('title', 40) };
  const names = (n) => { const a = (Array.isArray(r.names) ? r.names : []).slice(0, n).map((x) => T(null, 6, x)); if (a.some(Boolean)) e.names = a; };
  switch (shape) {
    case 'triangle': {
      if (r.sides !== undefined) {
        const s = realSides(r.sides);
        if (s) e.sides = s;
        // two legs of a right triangle are enough: [height, base]
        else if (r.right === true && Array.isArray(r.sides) && pos(r.sides[0], 0.001, 1e6) && pos(r.sides[1], 0.001, 1e6)) { e.height = pos(r.sides[0], 0.001, 1e6); e.base = pos(r.sides[1], 0.001, 1e6); note('triangle sides: the first two taken as the legs'); } else note('triangle sides do not make a triangle: not to scale');
      }
      if (!e.sides && r.angles !== undefined) { const a = realAngles(r.angles); if (a) e.angles = a; else note('triangle angles do not add up to 180: left out'); }
      if (r.right === true) e.right = true;
      e.base ??= pos(r.base, 0.001, 1e6); e.height ??= pos(r.height ?? r.h, 0.001, 1e6); names(3); break;
    }
    case 'rect': e.w = pos(r.w ?? r.width, 0.001, 1e6); e.h = pos(r.h ?? r.height, 0.001, 1e6); names(4); break;
    case 'square': e.side = pos(r.side, 0.001, 1e6); names(4); break;
    case 'parallelogram': e.base = pos(r.base, 0.001, 1e6); e.height = pos(r.height ?? r.h, 0.001, 1e6); e.slant = pos(r.slant, 0, 1e6); names(4); break;
    case 'trapezoid': e.a = pos(r.a, 0.001, 1e6); e.b = pos(r.b, 0.001, 1e6); e.h = pos(r.h ?? r.height, 0.001, 1e6); if (r.right === true) e.right = true; names(4); break;
    case 'polygon': e.count = Math.round(within(r.n ?? r.count, 3, 12) ?? 6); names(12); break;
    case 'circle': e.r = pos(r.r, 0.001, 1e6); break;
    case 'angle': e.deg = within(r.deg, 1, 359) ?? 50; names(3); break;
    case 'lines': e.kind = ['parallel', 'crossing', 'transversal'].includes(r.kind) ? r.kind : 'transversal'; if (e.kind !== 'parallel') e.deg = within(r.deg, ...(e.kind === 'crossing' ? [15, 165] : [40, 140])) ?? 62; break;
    case 'graph': {
      const src = [].concat(r.fns ?? r.fn ?? []).slice(0, 3).map((f) => String(f?.fn ?? f ?? '').replace(/[\u0000-\u001f‎‏‪-‮⁦-⁩]/g, ' ').trim()).filter(Boolean);
      const ok = src.filter((f) => f.length <= 60 && fnTree(f)); if (ok.length < src.length) note(`graph: could not read ${src.filter((f) => !ok.includes(f)).map((f) => f.slice(0, 20)).join(', ')}`);
      if (ok.length) e.fns = ok;
      for (const [lo, hi] of [['xmin', 'xmax'], ['ymin', 'ymax']]) { const a = within(r[lo], -1e4, 1e4); const b = within(r[hi], -1e4, 1e4); if (a !== undefined && b !== undefined && b - a < 1e-3) { note(`graph: ${lo} and ${hi} left out`); continue; } if (a !== undefined) e[lo] = a; if (b !== undefined) e[hi] = b; }
      break;
    }
    case 'fraction': { e.den = Math.round(within(r.d ?? r.den, 1, 24) ?? 4); const n = Math.round(numOf(r.n ?? r.num) ?? 1); e.num = clamp(n, 0, e.den); if (n !== e.num) note(`fraction: ${n} of ${e.den} parts shown as ${e.num}`); e.as = r.as === 'circle' ? 'circle' : 'bar'; break; }
    case 'solid': {
      e.kind = SOLIDS.includes(r.kind) ? r.kind : 'box'; if (r.kind !== undefined && e.kind !== r.kind) note(`unknown solid ${String(r.kind).slice(0, 20)}: a box instead`);
      const D = r.dims ?? r; const keys = { cube: ['w'], box: ['w', 'd', 'h'], cylinder: ['r', 'h'], cone: ['r', 'h'], sphere: ['r'], pyramid: ['w', 'h'] }[e.kind];
      const long = { w: ['w', 'width', 'length', 'l', 'side', 'base', 'a'], d: ['d', 'depth'], h: ['h', 'height'], r: ['r', 'radius'] }; const dims = {};
      keys.forEach((k, i) => { const v = Array.isArray(D) ? pos(D[i], 0.001, 1e6) : long[k].map((q) => pos(D?.[q], 0.001, 1e6)).find(Boolean); if (v) dims[k] = v; });
      if (Object.keys(dims).length) e.dims = dims; break;
    }
    case 'venn': e.a = T('a', 24); e.b = T('b', 24); break;
    default: break;
  }
  return e;
}

// ------------------------------------------------------------------ the vocabulary: part

const ON_ALIAS = { hyp: 'hypotenuse', centre: 'center', circumference: 'edge', perimeter: 'edge', outline: 'edge', area: 'inside', interior: 'inside', middle: 'inside', length: 'length', depth: 'width', xintercept: 'xint', root: 'xint', roots: 'xint', yintercept: 'yint', gradient: 'slope', line: 'curve', shaded: 'colored', intersection: 'both', aonly: 'a', bonly: 'b', outside: 'out', apex: 'vertex' };
/** The units a teacher writes after a number: «5cm^2» would read as 5·c·m². */
const units = (s) => s.replace(/([0-9٠-٩])\s*(cm|km|mm|سم|كم|مم)(?![\p{L}])(?:\^?([23²³]))?/giu, (_, d, u, k) => `${d} ${{ cm: 'سم', km: 'كم', mm: 'مم' }[u.toLowerCase()] || u}${{ 2: '²', 3: '³' }[k] || k || ''}`);

/** A part's own fields. Where it sits is checked by partOn, once its figure is known. */
export function cleanPart(raw, T) {
  const on = String(raw.on ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '').slice(0, 20);
  const e = { on: on || undefined, text: T('text', 40), value: units(T('value', 30)) };
  if (raw.k ?? raw.n) { const k = numOf(raw.k ?? raw.n); if (k !== null) e.k = Math.round(clamp(k, 1, 24)); }
  for (const f of ['x', 'y', 'x2']) { const v = within(raw[f], -1e4, 1e4); if (v !== undefined) e[f] = v; }
  return e;
}

const ANGLED = { transversal: 8, crossing: 4, parallel: 0 };
/** What a part may sit on in this figure (for the tool's words and the tests). */
export function placesOf(e) {
  if (POLYGONS.includes(e.shape)) { const n = corners(e); const k = Array.from({ length: n }, (_, i) => i + 1); return [...k.map((i) => `side${i}`), ...k.map((i) => `angle${i}`), ...k.map((i) => `vertex${i}`), 'base', 'inside', 'edge', ...(n <= 4 ? ['height'] : []), ...(n > 3 ? ['diagonal', 'diagonal2'] : ['hypotenuse'])]; }
  switch (e.shape) {
    case 'circle': return ['radius', 'diameter', 'center', 'arc', 'chord', 'inside', 'edge'];
    case 'angle': return ['arc', 'ray1', 'ray2', 'vertex'];
    case 'lines': return ['line1', 'line2', ...(e.kind === 'transversal' ? ['transversal'] : []), ...Array.from({ length: ANGLED[e.kind] }, (_, i) => `angle${i + 1}`)];
    case 'graph': return ['point', 'xint', 'yint', 'vertex', 'slope', 'area', 'curve', 'xaxis', 'yaxis'];
    case 'fraction': return ['piece', 'colored', 'rest', 'whole'];
    case 'solid': return { cube: ['edge', 'height', 'length', 'width', 'base', 'top', 'face', 'inside', 'vertex'], box: ['edge', 'height', 'length', 'width', 'base', 'top', 'face', 'inside', 'vertex'], cylinder: ['radius', 'diameter', 'height', 'base', 'top', 'edge', 'inside'], cone: ['radius', 'diameter', 'height', 'slant', 'base', 'edge', 'inside', 'vertex'], sphere: ['radius', 'diameter', 'center', 'edge', 'inside'], pyramid: ['height', 'slant', 'base', 'edge', 'face', 'inside', 'vertex'] }[e.kind];
    case 'venn': return ['a', 'b', 'both', 'out'];
    default: return [];
  }
}
const corners = (e) => (e.shape === 'triangle' ? 3 : e.shape === 'polygon' ? e.count : 4);

/**
 * Where a part sits in its figure, or null (with the reason) when the figure has no such place.
 * @returns {string|null}
 */
export function partOn(e, p, note = () => {}) {
  const all = placesOf(e); let on = p.on || '';
  if (!all.includes(on)) on = ON_ALIAS[on] || on;
  if (e.shape === 'graph') { if (on === 'inside') on = 'area'; if (!on && p.x !== undefined) on = 'point'; }
  if (e.shape === 'circle' && on === 'vertex') on = 'center';
  if (e.shape === 'triangle' && on === 'vertex') on = 'vertex1';
  if (/^(side|angle|vertex|diagonal)$/.test(on) && !all.includes(on)) on = `${on}1`;
  const nth = /^pieces?(\d+)$/.exec(on); if (nth) { p.k = clamp(Number(nth[1]), 1, 24); on = 'piece'; }
  if (['rect', 'parallelogram'].includes(e.shape)) on = { length: 'base', width: 'side1' }[on] || on;
  if (e.shape === 'angle') on = { angle1: 'arc', inside: 'arc', side1: 'ray1', side2: 'ray2' }[on] || on;
  if (!on) on = { angle: 'arc', fraction: 'colored', graph: 'curve' }[e.shape] || (all.includes('inside') ? 'inside' : '');
  if (!all.includes(on)) { note(`part ${String(p.on ?? '?').slice(0, 20)}: not on a ${e.shape}${e.kind ? ` (${e.kind})` : ''}`); return null; }
  if (on === 'hypotenuse') { const i = rightAt(polyUnits(e).pts); if (i < 0) { note('part hypotenuse: the triangle has no right angle'); return null; } return `side${((i + 1) % 3) + 1}`; }
  if (e.shape === 'graph' && !['xaxis', 'yaxis'].includes(on) && !(on === 'point' && p.x !== undefined && p.y !== undefined)) {
    const t = fnTree(e.fns?.[(p.k || 1) - 1] ?? e.fns?.[0]); const why = !t ? 'the graph has no function' : on === 'slope' && p.x !== undefined && !Number.isFinite(evaluate(t, p.x) + evaluate(t, p.x + 1)) ? 'no value there' : on === 'point' && !Number.isFinite(evaluate(t, p.x ?? NaN)) ? 'no x, or no value there' : on === 'xint' && !graphRoots(t).length ? 'the curve does not cross the x axis' : on === 'yint' && !Number.isFinite(evaluate(t, 0)) ? 'the curve does not cross the y axis' : on === 'vertex' && !turning(t).length ? 'the curve has no turning point' : '';
    if (why) { note(`part ${on}: ${why}`); return null; }
  }
  return on;
}

/** What an update says, over what the figure or part already was: a new size replaces the old way of giving it. */
export function mergeOver(old, raw) {
  const { n: _order, ...o } = old; const drop = (...k) => k.forEach((q) => delete o[q]); const given = (...k) => k.some((q) => raw[q] !== undefined);
  if (old.type === 'part') { if (given('on') && raw.on !== old.on) drop('k', 'x', 'y', 'x2'); if (given('n')) drop('k'); return { ...o, ...raw }; }
  if (given('shape') && raw.shape !== old.shape) { const { title, names, color } = o; return { title, names, color, ...raw }; }
  if (given('fn', 'fns')) drop('fns'); if (given('sides', 'angles', 'base', 'height')) drop('sides', 'angles'); if (given('n')) drop('num', 'count'); if (given('d')) drop('den'); if (given('width')) drop('w'); if (given('height')) drop('h');
  if (old.dims && !given('dims') && given('w', 'd', 'h', 'r', 'width', 'height', 'depth', 'radius', 'side')) return { ...o, dims: { ...old.dims, ...raw }, ...raw };
  return { ...o, ...raw };
}

// ------------------------------------------------------------------ polygons in their own units (y up)

/** The corners of a polygon figure, clockwise from the top, in the author's units (y up). */
export function polyUnits(e) {
  let pts; let scaled = true;
  switch (e.shape) {
    case 'triangle': {
      let s = e.sides;
      // side2 faces vertex1, side3 faces vertex2, side1 faces vertex3: the law of sines
      if (!s && e.angles) { const [A, B, C] = e.angles.map((d) => Math.sin(rad(d))); s = [C * 10, A * 10, B * 10]; }
      if (s) { const [a, b, c] = s; const x = (c * c + b * b - a * a) / (2 * b); pts = [[x, Math.sqrt(Math.max(1e-9, c * c - x * x))], [b, 0], [0, 0]]; break; }
      const b = e.base ?? (e.height ? e.height / 0.75 : 4); const h = e.height ?? b * 0.75; scaled = Boolean(e.base && e.height);
      pts = [[e.right ? b : b * 0.4, h], [b, 0], [0, 0]]; break; // the top a little off the middle: it must not look isosceles by accident
    }
    case 'square': { const s = e.side || 1; pts = [[s, s], [s, 0], [0, 0], [0, s]]; break; }
    case 'parallelogram': { const b = e.base ?? (e.height ? e.height * 1.7 : 6); const h = e.height ?? b * 0.58; const s = clamp(e.slant ?? h * 0.45, 0, b * 1.2); pts = [[b + s, h], [b, 0], [0, 0], [s, h]]; break; }
    case 'trapezoid': { const a = e.a ?? (e.b ? e.b * 0.55 : 4); const b = e.b ?? a / 0.55; const h = e.h ?? Math.max(a, b) * 0.5; const s = e.right ? b - a : (b - a) * 0.4; pts = [[s + a, h], [b, 0], [0, 0], [s, h]]; break; }
    case 'polygon': { const n = e.count; const a0 = Math.PI / 2 - (n % 2 ? 0 : Math.PI / n); pts = Array.from({ length: n }, (_, i) => [Math.cos(a0 - (i * TAU) / n), Math.sin(a0 - (i * TAU) / n)]); break; }
    default: { const w = e.w ?? (e.h ? e.h * 1.6 : 6); const h = e.h ?? w / 1.6; pts = [[w, h], [w, 0], [0, 0], [0, h]]; }
  }
  // a shape like 2 by 100 would be a line on the board: the long way is shortened, and it is no longer to scale
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]); const w = Math.max(...xs) - Math.min(...xs); const h = Math.max(...ys) - Math.min(...ys);
  const k = w / h; if (k > 5) { pts = pts.map(([x, y]) => [(x * 5) / k, y]); scaled = false; } else if (k < 0.2) { pts = pts.map(([x, y]) => [x, y * k * 5]); scaled = false; }
  return { pts, scaled };
}
/** The index of the right angle of a triangle (−1 when it has none). */
function rightAt(pts) { return pts.findIndex((p, i) => { const a = dir(p, pts[(i + 1) % pts.length]); const b = dir(p, pts[(i + pts.length - 1) % pts.length]); return Math.abs(a[0] * b[0] + a[1] * b[1]) < 0.004; }); }

// ------------------------------------------------------------------ small geometry
const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const go = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l];
const mean = (P) => [P.reduce((n, p) => n + p[0], 0) / P.length, P.reduce((n, p) => n + p[1], 0) / P.length];
/** Points of an arc about c (screen angles: y down), a0 → a0 + sweep. */
function arc(c, rx, ry, a0, sweep) { const n = Math.max(6, Math.ceil(Math.abs(sweep) / 0.07)); return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (sweep * i) / n; return [c[0] + rx * Math.cos(a), c[1] + ry * Math.sin(a)]; }); }
const closed = (P) => [...P, P[0]];
function boundsOf(paths, pad = 0) { let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity; for (const P of paths) for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return x0 === Infinity ? null : { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad }; }
const union = (...L) => { const B = L.filter(Boolean); const x = Math.min(...B.map((b) => b.x)); const y = Math.min(...B.map((b) => b.y)); return { x, y, w: Math.max(...B.map((b) => b.x + b.w)) - x, h: Math.max(...B.map((b) => b.y + b.h)) - y }; };
/** Does a polyline pass through a box? */
function crosses(P, b) {
  for (let i = 1; i < P.length; i += 1) {
    let t0 = 0; let t1 = 1; const [x, y] = P[i - 1]; const dx = P[i][0] - x; const dy = P[i][1] - y; let out = false;
    for (const [p, q] of [[-dx, x - b.x], [dx, b.x + b.w - x], [-dy, y - b.y], [dy, b.y + b.h - y]]) { if (!p) { if (q < 0) { out = true; break; } } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); if (t0 > t1) { out = true; break; } } }
    if (!out) return true;
  }
  return false;
}

/** Is a point inside a closed outline? */
function holds(P, [x, y]) { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i, i += 1) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) on = !on; return on; }

// ------------------------------------------------------------------ how much room (in units of the font F)

/** The extent of a figure in its own units, its margins and the most it may take (margins and most in F). */
function extent(e) {
  if (POLYGONS.includes(e.shape)) { const b = boundsOf([polyUnits(e).pts]); return { w: b.w, h: b.h, mx: 3.3, my: 2.2, maxW: 12.5, maxH: 12 }; }
  switch (e.shape) {
    case 'circle': return { w: 2, h: 2, mx: 2.2, my: 1.7, maxW: 12, maxH: 12 };
    case 'angle': { const b = angleBox(e); return { w: b.w, h: b.h, mx: 2.1, my: 2.1, maxW: 14, maxH: 10.5 }; }
    case 'lines': return { w: 14, h: { parallel: 5, crossing: 8.5, transversal: 11 }[e.kind], mx: 0.9, my: 1, maxW: 16.2, maxH: 12.6 };
    case 'graph': return { w: 18, h: 15.8, mx: 0.8, my: 0.8, maxW: 18, maxH: 15.8, free: true };
    case 'fraction': return e.as === 'circle' ? { w: 2, h: 2, mx: 2.6, my: 1.9, maxW: 10.5, maxH: 10.5 } : { w: 16, h: 3.6, mx: 0.8, my: 2.3, maxW: 16, maxH: 3.6 };
    case 'solid': { const b = boundsOf(solidUnits(e).all); return { w: b.w, h: b.h, mx: 3.3, my: 2.2, maxW: 12, maxH: 11.5 }; }
    default: return { w: 18, h: 12.4, mx: 0.4, my: 0.4, maxW: 18, maxH: 12.4, free: true };
  }
}
/** The size a figure asks for (head = its title's height). It never depends on its parts, so nothing jumps when one comes. */
export function figureSize(e, F, field, head = 0) {
  const X = extent(e); const wide = X.free ? 0.56 : 0.52;
  const maxW = Math.max(4 * F, Math.min(X.maxW * F, field.w * wide - 2 * X.mx * F)); const maxH = Math.max(3 * F, Math.min(X.maxH * F, field.h - head - 2 * X.my * F));
  if (X.free) return { w: maxW + 2 * X.mx * F, h: maxH + 2 * X.my * F + head };
  const u = Math.min(maxW / X.w, maxH / X.h);
  return { w: Math.max(9 * F, X.w * u + 2 * X.mx * F), h: X.h * u + 2 * X.my * F + head };
}

// ------------------------------------------------------------------ labels

/** Is a label's own text maths («x + 2», «5», «س»), not words? */
function mathsText(s) { if (/[A-Za-z]{2}/.test(s.replace(/sin|cos|tan|sqrt|log/g, '')) || /[ء-يٱ-ۓـ]{2}/.test(s)) return false; return /[0-9٠-٩+\-−×÷=^√]/.test(s) || /^([A-Za-zء-ي])$/.test(s); }
const UNIT = /^[-−]?[0-9٠-٩.,٫]+(\s*[ء-ي]{2,}|\s+م)[²³]?$/;
function measurer(m) {
  const text = (s, fs) => ({ k: 't', s, fs, w: m(s, fs), h: fs * 1.2 });
  const maths = (s, fs) => { const p = parseDisplay(s); if (!p.ok) return text(s, fs); const b = mathLayout(p.tree, { size: fs, measure: (t, z) => m(t, z) }); return { k: 'm', s, fs, w: b.w, h: Math.max(fs * 1.1, b.asc + b.desc) }; };
  // a measured length («20 سم²») is words after a number: typeset maths would read the unit as unknowns
  const value = (s, fs, v = s) => (UNIT.test(v) ? text(s, fs) : v === s || parseDisplay(s).ok ? maths(s, fs) : null);
  return { text, maths, value, any: (s, fs) => (mathsText(s) ? maths(s, fs) : text(s, fs)) };
}
/** The ways a part's label may be written: in one line, stacked, a little smaller. */
function writings(M, text, value, F) {
  const out = []; const add = (rows, c) => { const gap = 0.12 * F; const h = rows.reduce((n, r) => n + r.h, 0) + gap * (rows.length - 1); let y = -h / 2; for (const r of rows) { r.dy = y + r.h / 2; y += r.h + gap; } out.push({ rows, w: Math.max(...rows.map((r) => r.w)), h, c }); };
  for (const [fs, c] of [[1.1 * F, 0], [0.9 * F, 2.5]]) {
    if (text && value) {
      if (!/[=<>≤≥≈]/.test(value)) { const r = M.value(`${text} = ${value}`, fs, value); if (r) add([r], c); }
      add([M.any(text, fs), M.value(value, fs)], c + 0.8);
    } else if (value) add([M.value(value, fs)], c);
    else if (text) {
      add([M.any(text, fs)], c);
      const w = text.split(' '); if (w.length > 1 && !mathsText(text)) { let best = null; for (let i = 1; i < w.length; i += 1) { const a = M.text(w.slice(0, i).join(' '), fs); const b = M.text(w.slice(i).join(' '), fs); if (!best || Math.max(a.w, b.w) < Math.max(best[0].w, best[1].w)) best = [a, b]; } add(best, c + 1.4); }
    }
  }
  return out;
}
/**
 * Puts a label at the best of the wanted spots: inside the figure's box, over no line and no other
 * label. A spot is {p: the point it belongs to, d: which way it leaves it ([0, 0]: centred on it), gap, c: cost}.
 */
function settle(ways, spots, { box, lines, boxes }, F) {
  let best = null; let low = Infinity;
  for (const w of ways) {
    for (const s of spots) {
      const [dx, dy] = s.d || [0, 0]; const off = dx || dy ? (Math.abs(dx) * w.w) / 2 + (Math.abs(dy) * w.h) / 2 + (s.gap ?? 0.3 * F) : 0;
      const b = { x: s.p[0] + dx * off - w.w / 2, y: s.p[1] + dy * off - w.h / 2, w: w.w, h: w.h };
      let c = (s.c || 0) + w.c + ((Math.max(0, box.x - b.x) + Math.max(0, b.x + b.w - box.x - box.w) + Math.max(0, box.y - b.y) + Math.max(0, b.y + b.h - box.y - box.h)) / F) * 14;
      if (c >= low) continue;
      const g = 0.12 * F; for (const q of boxes) if (b.x < q.x + q.w + g && q.x < b.x + b.w + g && b.y < q.y + q.h + g && q.y < b.y + b.h + g) { const ox = Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x); const oy = Math.min(b.y + b.h, q.y + q.h) - Math.max(b.y, q.y); c += 9 + (Math.max(0, ox * oy) / (b.w * b.h)) * 40; }
      if (c >= low) continue;
      const core = { x: b.x + 0.05 * F, y: b.y + b.h * 0.1, w: b.w - 0.1 * F, h: b.h * 0.8 }; for (const l of lines) if (crosses(l.pts, core)) c += l.cost ?? 11;
      if (c < low) { low = c; best = { ...b, rows: w.rows }; }
    }
  }
  if (!best) return null;
  best.x = clamp(best.x, box.x, Math.max(box.x, box.x + box.w - best.w)); best.y = clamp(best.y, box.y, Math.max(box.y, box.y + box.h - best.h));
  return best;
}
const ALONG = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8];
/** Spots beside a line: along its middle, on its outer side first. */
function beside(a, b, out, F, inside = 3.5) { const s = []; for (const t of ALONG) for (const [k, c] of [[1, 0], [-1, inside]]) for (const gap of [0.36, 0.95]) s.push({ p: lerp(a, b, t), d: [out[0] * k, out[1] * k], gap: gap * F, c: Math.abs(t - 0.5) * 7 + c + gap * 1.5 }); return s; }
/** Spots round a point, the wanted side first. */
function round(p, want, F, gap = 0.45) { const a0 = Math.atan2(want[1], want[0]); const s = []; for (const [i, k] of [0, 1, -1, 2, -2, 3, -3, 4].entries()) for (const g of [gap, gap + 0.8]) { const a = a0 + (k * Math.PI) / 4; s.push({ p, d: [Math.cos(a), Math.sin(a)], gap: g * F, c: i * 0.8 + (g - gap) * 2.5 }); } return s; }
/** Spots in a region round its middle. */
function inRegion(c, rx, ry, extra = []) { const s = []; for (const y of [0, -0.45, 0.45, -0.9, 0.9]) for (const x of [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75, -1, 1]) s.push({ p: [c[0] + x * rx, c[1] + y * ry], c: Math.hypot(x, y) * 3 }); return [...s, ...extra]; }

// ------------------------------------------------------------------ the angle, the solid: their own units (y up)
function angleBox(e) { const m = rad(e.deg / 2); const k = e.deg > 100 ? 0.42 : 0; const b = boundsOf([[...angleRays(e), [k * Math.cos(m), k * Math.sin(m)]]]); const w = Math.max(b.w, 0.3); const h = Math.max(b.h, 0.3); return { x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h }; }
function angleRays(e) { const a = rad(e.deg); return [[Math.cos(a), Math.sin(a)], [0, 0], [1, 0]]; }

const EL = 0.3; // how flat a circle lies in a solid
/** A solid in its own units (y up): its points by name, what is seen and what is hidden. */
function solidUnits(e) {
  const D = e.dims || {}; const fit = (v, m) => clamp(v, m / 4, m); // a pencil-thin solid is drawn thicker
  if (e.kind === 'sphere') return { R: 1, all: [[[-1, -1], [1, 1]]] };
  if (e.kind === 'cylinder' || e.kind === 'cone') { let r = D.r ?? (D.h ? D.h * 0.45 : 2); let h = D.h ?? r * 2.2; const m = Math.max(2 * r, h); r = fit(2 * r, m) / 2; h = fit(h, m); return { r, h, all: [[[-r, -r * EL], [r, h + (e.kind === 'cylinder' ? r * EL : 0)]]] }; }
  let w = D.w ?? 3; let h = e.kind === 'cube' ? w : D.h ?? (e.kind === 'pyramid' ? w * 1.05 : w * 0.7); let d = e.kind === 'box' ? D.d ?? w * 0.6 : w; const m = Math.max(w, h, d); w = fit(w, m); h = fit(h, m); d = fit(d, m);
  const o = e.kind === 'pyramid' ? [d * 0.32, d * 0.36] : [d * 0.4, d * 0.31]; const at = (x, y, b) => [x + (b ? o[0] : 0), y + (b ? o[1] : 0)];
  const P = { A: at(0, 0), B: at(w, 0), a: at(0, 0, 1), b: at(w, 0, 1) };
  if (e.kind === 'pyramid') { P.O = [(w + o[0]) / 2, o[1] / 2]; P.T = [P.O[0], P.O[1] + h]; } else Object.assign(P, { C: at(w, h), D: at(0, h), c: at(w, h, 1), d: at(0, h, 1) });
  return { P, all: [Object.values(P)] };
}

// ------------------------------------------------------------------ the graph's window

/** Where the curve turns (its highest or lowest points) in [-20, 20]. */
export function turning(t) { let r = TURNS.get(t); if (!r) { r = findTurns(t); TURNS.set(t, r); } return r; }
const TURNS = new WeakMap(); const ROOTS = new WeakMap();
function findTurns(t) {
  const out = []; const f = (x) => evaluate(t, x); const h = 0.05; let p = f(-20); let q = f(-20 + h);
  for (let i = 1; i < 800; i += 1) {
    const x = -20 + i * h; const r = f(x + h);
    if (Number.isFinite(p) && Number.isFinite(q) && Number.isFinite(r) && (q - p) * (r - q) <= 0 && Math.abs(r - p) + Math.abs(q - p) > 1e-9) {
      const up = q >= Math.max(p, r) ? 1 : -1; let a = x - h; let b = x + h; for (let k = 0; k < 60; k += 1) { const u = a + (b - a) / 3; const v = b - (b - a) / 3; if (f(u) * up < f(v) * up) a = u; else b = v; }
      const m = fine((a + b) / 2); const y = f(m);
      if (Number.isFinite(y) && Math.abs(y - q) < 1 + Math.abs(q) * 0.5 && Math.abs(f(m + 1e-3) - f(m - 1e-3)) < 0.2 && !(out.length && m - out[out.length - 1] < 0.06)) out.push(m);
    }
    p = q; q = r;
  }
  return out;
}
/** Where the curve meets the x axis in [-20, 20] (a curve that only touches it too). */
export function graphRoots(t) { let r = ROOTS.get(t); if (!r) { r = findRoots(t); ROOTS.set(t, r); } return r; }
function findRoots(t) { const r = roots(t, -20, 20).filter((x) => Math.abs(evaluate(t, x)) < 0.5); for (const x of turning(t)) if (Math.abs(evaluate(t, x)) < 1e-4 && !r.some((q) => Math.abs(q - x) < 0.05)) r.push(x); return r.sort((a, b) => a - b); }
const near0 = (L, x = 0) => [...L].sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];

/** The part of the plane a graph shows: what matters on its curves (and its points), square cells where that fits. ratio: height / width. */
export function graphWindow(e, parts = [], ratio = 0.85) {
  const trees = (e.fns || []).map(fnTree).filter(Boolean); const pts = parts.filter((p) => p.x !== undefined && ['point', 'slope', 'area'].includes(p.on)); const W = windowOf(e, trees, [], ratio);
  // a part that already has its place leaves the axes as they are: they only grow for one that falls outside
  const yOf = (p, x) => (p.y !== undefined ? p.y : trees.length ? evaluate(trees[(p.k || 1) - 1] || trees[0], x) : 0); const seen = (x, y) => x >= W.x0 && x <= W.x1 && (!Number.isFinite(y) || (y >= W.y0 && y <= W.y1));
  return pts.every((p) => seen(p.x, yOf(p, p.x)) && (p.on !== 'slope' || seen(p.x + 1, yOf(p, p.x + 1)))) ? W : windowOf(e, trees, pts, ratio);
}
function windowOf(e, trees, pts, ratio) {
  const key = new Set([0]); let wavy = false;
  trees.forEach((t, i) => { const R = graphRoots(t); const V = turning(t); if (R.length > 4 || V.length > 4) { wavy = true; return; } for (const x of [...R, ...V]) key.add(x); for (const u of trees.slice(i + 1)) { const M = roots({ op: '-', a: t, b: u }, -20, 20); if (M.length <= 3) M.forEach((x) => key.add(x)); } });
  for (const p of pts) { key.add(p.x); if (p.on === 'slope') key.add(p.x + 1); if (p.x2 !== undefined) key.add(p.x2); }
  let x0 = Math.floor(Math.min(...key) - 1.6); let x1 = Math.ceil(Math.max(...key) + 1.6); if (wavy) { x0 = Math.min(x0, -7); x1 = Math.max(x1, 7); }
  if (x1 - x0 < 9) { const m = (x0 + x1) / 2; x0 = Math.min(x0, Math.round(m - 4.5)); x1 = Math.max(x1, x0 + 9); }
  if (e.xmin !== undefined) { x0 = e.xmin; if (e.xmax === undefined && x1 <= x0) x1 = x0 + 10; } if (e.xmax !== undefined) { x1 = e.xmax; if (e.xmin === undefined && x0 >= x1) x0 = x1 - 10; }
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.on === 'slope' ? p.x + 1 : p.x); }
  const ys = [0]; const put = (y) => { if (Number.isFinite(y)) ys.push(y); };
  for (const t of trees) for (const x of key) if (x >= x0 && x <= x1) put(evaluate(t, x));
  if (wavy) for (const t of trees) for (let i = 0; i <= 60; i += 1) { const y = evaluate(t, x0 + ((x1 - x0) * i) / 60); if (Math.abs(y) < 12) put(y); }
  for (const p of pts) if (p.y !== undefined) put(p.y);
  let a = Math.min(...ys) - 0.7; let b = Math.max(...ys) + 0.7; const S = (x1 - x0) * ratio;
  if (b - a <= S) { // square cells: the spare room goes where the curves go
    const ends = trees.flatMap((t) => [evaluate(t, x0), evaluate(t, x1)]).filter(Number.isFinite); const up = ends.filter((y) => y > b).length; const down = ends.filter((y) => y < a).length; const k = up + down ? down / (up + down) : 0.5; const spare = S - (b - a); a -= spare * clamp(k, 0.12, 0.88); b += spare * (1 - clamp(k, 0.12, 0.88));
  } else { const pad = (b - a) * 0.06; a -= pad; b += pad; }
  if (e.ymin !== undefined) { a = e.ymin; if (e.ymax === undefined && b <= a) b = a + S; } if (e.ymax !== undefined) { b = e.ymax; if (e.ymin === undefined && a >= b) a = b - S; }
  for (const p of pts) { const y = p.y ?? (trees[(p.k || 1) - 1] || trees[0] ? evaluate(trees[(p.k || 1) - 1] || trees[0], p.x) : NaN); if (Number.isFinite(y)) { a = Math.min(a, y); b = Math.max(b, y); } }
  return { x0, x1, y0: a, y1: b, trees };
}
/** A round step (1, 2, 5, 10…) no smaller than v. */
function roundStep(v) { const p = 10 ** Math.floor(Math.log10(v)); for (const m of [1, 2, 5, 10]) if (m * p >= v * 0.999) return m * p; return 10 * p; }
/** A slope as the class writes it: 2, ٠٫٥ stays a fraction 1/2, else two decimals. */
function slopeText(m) { for (let d = 1; d <= 9; d += 1) if (Math.abs(m * d - Math.round(m * d)) < 1e-6) return d === 1 ? String(Math.round(m)) : `${m < 0 ? '-' : ''}${Math.abs(Math.round(m * d))}/${d}`; return String(Math.round(m * 100) / 100); }

// ------------------------------------------------------------------ the picture

/**
 * The whole picture of a figure in its box r (card pixels, y down).
 * Returns {geo, parts}: geo = {shape: the box of the shape itself, fills, lines, texts, dots, + what the
 * tests read (pts, u, X, Y…)}; parts: Map(id → the part's rect with {base, ink: {fills, lines, dots, texts}, label, hit?}).
 *   a line: {pts, c?, w? (× the pen), dash?, arrow?, t: [from, to] when it is drawn} · a fill: {paths (holes: even-odd), c?, a? (alpha), t}
 *   a text: {k: 'm' maths | 't' words, s, x, y (its middle), fs, c?, t}
 */
export function figureGeo(e, items, r, F, m) {
  const M = measurer(m); const X = extent(e); const inner = { x: r.x + X.mx * F, y: r.y + X.my * F, w: Math.max(F, r.w - 2 * X.mx * F), h: Math.max(F, r.h - 2 * X.my * F) };
  const G = { fills: [], lines: [], texts: [], dots: [] }; const boxes = [];
  const text = (row, x, y, o = {}) => { G.texts.push({ ...row, x, y, ...o }); boxes.push({ x: x - row.w / 2, y: y - row.h / 2, w: row.w, h: row.h }); };
  /** Maps the figure's own units (y up) into its box, centred, one scale both ways. */
  const map = (b) => { const u = Math.min(inner.w / b.w, inner.h / b.h); const cx = inner.x + inner.w / 2; const cy = inner.y + inner.h / 2; G.u = u; return ([x, y]) => [cx + (x - b.x - b.w / 2) * u, cy - (y - b.y - b.h / 2) * u]; };
  const env = { e, r, F, M, G, boxes, inner, map, text };
  const draw = POLYGONS.includes(e.shape) ? polygon : { circle, angle, lines, graph, fraction, solid, venn }[e.shape];
  const ink = draw(env, items); // (part) → {fills, lines, dots, texts, spots, label?, slim?}
  G.shape ??= boundsOf([...G.lines.map((l) => l.pts), ...G.fills.flatMap((f) => f.paths)]) || { ...inner };
  const obstacles = G.lines.filter((l) => l.c !== 'grid').map((l) => ({ pts: l.pts, cost: l.dash ? 7 : 11 }));
  const parts = new Map(); const inks = new Map();
  const known = new Set(placesOf(e));
  for (const p of items) {
    // a figure given again as another shape may leave a part with no place: its words stay, in the middle
    let k = known.has(p.on) ? ink(p) : null; if (k && ![...(k.lines || []).map((l) => l.pts), ...(k.fills || []).flatMap((f) => f.paths), k.dots || []].flat().every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) k = null;
    k ??= { spots: inRegion([r.x + r.w / 2, r.y + r.h / 2], F, F) }; for (const q of ['fills', 'lines', 'dots', 'texts']) k[q] ??= []; inks.set(p.id, k);
  }
  for (const p of items) {
    const k = inks.get(p.id); const t = k.label || { text: p.text, value: p.value };
    // its own ink and the ink of the parts before it; a later part finds its own free spot, so nothing jumps
    const mine = [...k.lines, ...k.fills.filter((f) => f.edge).map((f) => ({ pts: closed(f.paths[0]) }))].map((l) => ({ pts: l.pts, cost: l.dash ? 6 : 11 }));
    const seen = [...k.dots.map(([x, y]) => ({ x: x - 0.3 * F, y: y - 0.3 * F, w: 0.6 * F, h: 0.6 * F })), ...k.texts.map((q) => ({ x: q.x - q.w / 2, y: q.y - q.h / 2, w: q.w, h: q.h }))];
    const L = t.text || t.value ? settle(writings(M, t.text, t.value, F), k.spots, { box: r, lines: [...obstacles, ...mine], boxes: [...boxes, ...seen] }, F) : null;
    if (L && k.onFill && k.onFill.some((P) => holds(P, [L.x + L.w / 2, L.y + L.h / 2]))) L.white = true; if (L && k.ink) L.ink = true;
    if (L) boxes.push(L); obstacles.push(...mine); boxes.push(...seen);
    const own = union(boundsOf([...k.lines.map((l) => l.pts), ...k.fills.flatMap((f) => f.paths), ...k.dots.map((d) => [d])], 0.2 * F), ...seen, L, ...(k.lines.length || k.fills.length || k.dots.length || L ? [] : [{ x: k.spots[0].p[0] - F, y: k.spots[0].p[1] - F, w: 2 * F, h: 2 * F }]));
    const box = within2(own, r, F); const out = { ...box, base: { ...box }, ink: { fills: k.fills, lines: k.lines, dots: k.dots, texts: k.texts }, ...(L ? { label: L } : {}) };
    // a long slanted line (the hypotenuse): he points at and circles its middle with its label, not the whole triangle
    if (k.mid && box.w > 4.5 * F && box.h > 4.5 * F) out.hit = within2(union({ x: k.mid[0] - 1.1 * F, y: k.mid[1] - 1.1 * F, w: 2.2 * F, h: 2.2 * F }, L), r, F);
    parts.set(p.id, out);
  }
  return { geo: G, parts };
}
function within2(b, r, F) { const w = Math.min(r.w, Math.max(b.w, 1.2 * F)); const h = Math.min(r.h, Math.max(b.h, 1.2 * F)); return { x: clamp(b.x - (w - b.w) / 2, r.x, r.x + r.w - w), y: clamp(b.y - (h - b.h) / 2, r.y, r.y + r.h - h), w, h }; }

/** The mark of an angle at V between two directions: a square when it is right, else an arc; its spots along the middle. */
function corner(V, d1, d2, F, r, sweep) {
  const a1 = Math.atan2(d1[1], d1[0]); let s = sweep; if (s === undefined) { s = Math.atan2(d2[1], d2[0]) - a1; while (s > Math.PI) s -= TAU; while (s < -Math.PI) s += TAU; }
  const right = Math.abs(Math.abs(s) - Math.PI / 2) < 0.004; const b = [Math.cos(a1 + s / 2), Math.sin(a1 + s / 2)];
  const pts = right ? [go(V, d1, r * 0.72), go(go(V, d1, r * 0.72), d2, r * 0.72), go(V, d2, r * 0.72)] : arc(V, r, r, a1, s);
  // a narrow angle has room only further out, so the label may go along the middle; or behind the corner
  const out = right ? r * 1.02 : r; const spots = [0, 0.5, 1.1, 1.8, 2.6, 3.6].map((g) => ({ p: go(V, b, out), d: b, gap: (0.18 + g) * F, c: g * 1.3 })); if (Math.abs(s) < Math.PI) spots.push({ p: V, d: [-b[0], -b[1]], gap: 0.5 * F, c: 7 }, { p: V, d: [-b[0], -b[1]], gap: 1.6 * F, c: 8 });
  return { pts, right, spots, wedge: [V, ...pts], b };
}

function polygon({ e, F, M, G, map, text }, items) {
  const U = polyUnits(e); const at = map(boundsOf([U.pts])); const P = U.pts.map(at); const n = P.length; const c = mean(P); const nx = (i) => P[(i + 1) % n]; const pv = (i) => P[(i + n - 1) % n];
  G.pts = P; G.scaled = U.scaled; G.fills.push({ paths: [P], t: [0.55, 1] }); G.lines.push({ pts: closed(P), t: [0, 0.8] });
  const len = (i) => dist(P[i], nx(i)); const rOf = (i) => { const l = Math.min(len(i), len((i + n - 1) % n)); return clamp(l * 0.26, Math.min(0.8 * F, l * 0.4), 1.7 * F); };
  const corn = P.map((v, i) => corner(v, dir(v, nx(i)), dir(v, pv(i)), F, rOf(i)));
  // right angles are part of the shape itself: the class sees them before anybody says so
  if (n <= 4) corn.forEach((k, i) => { if (k.right) { const small = corner(P[i], dir(P[i], nx(i)), dir(P[i], pv(i)), F, Math.min(rOf(i), 1.15 * F)); G.lines.push({ pts: small.pts, w: 0.6, c: n === 3 ? 'main' : 'soft', t: [0.8, 0.95] }); } });
  // equal sides carry the same little stroke
  const same = e.shape === 'square' || e.shape === 'polygon' ? P.map((_, i) => i) : e.sides ? [0, 1, 2].filter((i) => [0, 1, 2].some((j) => j !== i && Math.abs(e.sides[i] - e.sides[j]) < 1e-6)) : [];
  const low = Math.max(...P.map((p) => p[1])); const base = P.reduce((k, p, i) => (p[1] + nx(i)[1] > P[k][1] + nx(k)[1] ? i : k), 0);
  // … unless a part tells its length there (the stroke beside a number would read as a minus)
  const told = new Set(items.map((p) => (p.on === 'base' ? base : p.on === 'height' ? 0 : /^side\d/.test(p.on) ? Number(p.on.slice(4)) - 1 : -1)));
  if (n <= 8) for (const i of same) { if (told.has(i)) continue; const q = lerp(P[i], nx(i), 0.5); const d = dir(P[i], nx(i)); G.lines.push({ pts: [go(q, [-d[1], d[0]], 0.27 * F), go(q, [d[1], -d[0]], 0.27 * F)], w: 0.7, t: [0.8, 0.95] }); }
  (e.names || []).forEach((s, i) => { if (!s || !P[i]) return; const row = M.text(s, 1.1 * F); const d = dir(c, P[i]); const off = (Math.abs(d[0]) * row.w) / 2 + (Math.abs(d[1]) * row.h) / 2 + 0.15 * F; text(row, P[i][0] + d[0] * off, P[i][1] + d[1] * off, { c: 'ink', t: [0.7, 1] }); });
  const line = (a, b, o = {}) => { const d = dir(a, b); let q = [-d[1], d[0]]; const w = lerp(a, b, 0.5); if ((w[0] - c[0]) * q[0] + (w[1] - c[1]) * q[1] < 0) q = [-q[0], -q[1]]; return { lines: [{ pts: [a, b], ...o }], spots: beside(a, b, q, F, o.dash ? 0.4 : 3.5), mid: w }; };
  return (p) => {
    const k = Number(/\d+$/.exec(p.on)?.[0] || 1) - 1; const kind = p.on.replace(/\d+$/, '');
    if (kind === 'side' && k < n) return line(P[k], nx(k));
    if (kind === 'base') return line(P[base], nx(base));
    if (kind === 'angle' && k < n) return { fills: [{ paths: [corn[k].wedge], a: 0.35 }], lines: [{ pts: corn[k].pts, w: 0.9 }], spots: corn[k].spots };
    if (kind === 'vertex' && k < n) return { dots: [P[k]], spots: round(P[k], dir(c, P[k]), F) };
    if (kind === 'diagonal' && n > 3) return line(P[k % 2], P[(k % 2) + 2]);
    if (kind === 'edge') return { lines: [{ pts: closed(P) }], spots: beside(P[base], nx(base), [0, 1], F, 9).concat(beside(P[0], nx(0), [1, 0], F, 9)) };
    if (kind === 'height') {
      const top = Math.min(...P.map((q) => q[1])); const leg = P.findIndex((q, i) => Math.abs(q[0] - nx(i)[0]) < 1.5 && Math.abs(q[1] - nx(i)[1]) > low - top - 2);
      if (leg >= 0) return line(P[leg], nx(leg)); // a side that stands straight is the height itself
      // from the top straight down to the line of the base; where it falls outside, the base is carried on to meet it
      const span = (y) => { const X = P.filter((q) => Math.abs(q[1] - y) < 1).map((q) => q[0]); return [Math.min(...X), Math.max(...X)]; }; const [T0, T1] = span(top); const [L0, L1] = span(low); const strict = (v, a, b) => v > a + 1 && v < b - 1; const far = (v) => Math.max(0, L0 - v, v - L1);
      const x = [T0, T1].find((v) => strict(v, L0, L1)) ?? [L0, L1].find((v) => strict(v, T0, T1)) ?? (far(T0) <= far(T1) ? T0 : T1); const a = [x, top]; const b = [x, low];
      const k2 = line(a, b, { dash: true }); const s = 0.62 * F; const w = x < (L0 + L1) / 2 ? 1 : -1; const inLine = x > L0 - 1 && x < L1 + 1; k2.lines.push({ pts: [[x + s * w, low], [x + s * w, low - s], [x, low - s]], w: 0.6 });
      if (!inLine) k2.lines.push({ pts: [[x < L0 ? L0 : L1, low], b], dash: true, w: 0.7, c: 'soft' }); return k2;
    }
    return { ink: true, fills: [{ paths: [P], a: 0.28 }], spots: inRegion(c, G.shape ? G.shape.w * 0.3 : 3 * F, 1.8 * F, [{ p: [c[0], low], d: [0, 1], gap: 0.35 * F, c: 12 }]) };
  };
}

function circle({ F, G, inner }) {
  const R = Math.min(inner.w, inner.h) / 2; const C = [inner.x + inner.w / 2, inner.y + inner.h / 2]; G.c = C; G.R = R;
  G.fills.push({ paths: [arc(C, R, R, 0, TAU)], t: [0.6, 1] }); G.lines.push({ pts: arc(C, R, R, -Math.PI / 2, TAU), t: [0, 0.85] }); G.dots.push([...C]);
  const on = (a, k = R) => [C[0] + k * Math.cos(a), C[1] + k * Math.sin(a)]; const seg = (a, b, out, inside) => ({ lines: [{ pts: [a, b] }], spots: beside(a, b, out, F, inside), mid: lerp(a, b, 0.5) });
  return (p) => {
    switch (p.on) {
      case 'radius': { const a = rad(-32); return seg(C, on(a), [Math.sin(a), -Math.cos(a)], 1); }
      case 'diameter': return seg(on(Math.PI), on(0), [0, 1], 1);
      case 'chord': { const a = on(rad(52)); const b = on(rad(128)); return seg(a, b, [0, -1], 2); }
      case 'center': return { dots: [C], spots: round(C, [-0.6, -0.8], F) };
      case 'arc': { const A = arc(C, R, R, rad(-168), rad(62)); const q = on(rad(-137)); const d = dir(C, q); return { lines: [{ pts: A, w: 1.35 }], dots: [A[0], A[A.length - 1]], spots: [{ p: q, d, gap: 0.3 * F }, { p: q, d: [-d[0], -d[1]], gap: 0.4 * F, c: 2 }], mid: null }; }
      case 'edge': { const L = arc(C, R, R, -Math.PI / 2, TAU); return { lines: [{ pts: L, w: 1.25 }], spots: [45, 135, 315, 225].flatMap((a, i) => { const q = on(rad(a)); const d = dir(C, q); return [{ p: q, d, gap: 0.25 * F, c: i * 0.6 }, { p: q, d: [-d[0], -d[1]], gap: 0.5 * F, c: 3 + i * 0.6 }]; }) }; }
      default: return { ink: true, fills: [{ paths: [arc(C, R, R, 0, TAU)], a: 0.28 }], spots: inRegion([C[0], C[1] + R * 0.35], R * 0.5, R * 0.5) };
    }
  };
}

function angle({ e, F, M, G, map, text }) {
  const raw = angleRays(e); const at = map(angleBox(e)); const u = G.u; const [B, V, A] = raw.map(at); G.pts = [B, V, A]; G.deg = e.deg;
  const d1 = dir(V, A); const d2 = dir(V, B); const sweep = -rad(e.deg); const r = clamp(u * 0.24, 1.2 * F, 2 * F) * (e.deg < 25 ? 1.8 : 1); const k = corner(V, d1, d2, F, r, sweep);
  G.lines.push({ pts: [V, A], arrow: true, t: [0, 0.4] }, { pts: [V, B], arrow: true, t: [0.35, 0.75] }, { pts: k.pts, w: 0.6, t: [0.75, 1] }); G.dots.push(V);
  const names = e.names || []; [[B, d2, 0], [V, [-k.b[0], -k.b[1]], 1], [A, d1, 2]].forEach(([q, d, i]) => { if (!names[i]) return; const row = M.text(names[i], 1.1 * F); const off = (Math.abs(d[0]) * row.w) / 2 + (Math.abs(d[1]) * row.h) / 2 + (i === 1 ? 0.3 : 0.45) * F; text(row, q[0] + d[0] * off, q[1] + d[1] * off, { c: 'ink', t: [0.7, 1] }); });
  return (p) => {
    if (p.on === 'arc') return { fills: [{ paths: [k.wedge], a: 0.35 }], lines: [{ pts: k.pts }], spots: k.spots };
    if (p.on === 'vertex') return { dots: [V], spots: round(V, [-k.b[0], -k.b[1]], F) };
    const [q, d] = p.on === 'ray1' ? [A, d1] : [B, d2]; const s = p.on === 'ray1' ? 1 : -1; return { lines: [{ pts: [V, q], arrow: true }], spots: beside(V, q, [-d[1] * s, d[0] * s], F, 3), mid: lerp(V, q, 0.5) };
  };
}

function lines({ e, F, G, inner }) {
  const { x, y, w, h } = inner; const cx = x + w / 2; const cy = y + h / 2; const L = [];
  const two = e.kind !== 'crossing'; const gap = two ? Math.min(h * 0.5, 5 * F) : 0; const ys = two ? [cy - gap / 2, cy + gap / 2] : [cy];
  for (const [i, q] of ys.entries()) { L.push([[x, q], [x + w, q]]); G.lines.push({ pts: L[i], arrow: 'both', t: [i * 0.3, 0.35 + i * 0.3] }); if (two) { const m = x + w * 0.86; G.lines.push({ pts: [[m - 0.3 * F, q - 0.34 * F], [m + 0.1 * F, q], [m - 0.3 * F, q + 0.34 * F]], w: 0.8, t: [0.65, 0.8] }); } }
  let X = []; const a = rad(e.deg || 90); const d = [Math.cos(a), -Math.sin(a)]; let T = null;
  if (e.kind !== 'parallel') { const run = Math.min((h / 2) / Math.abs(d[1]), (w * 0.46) / Math.max(0.001, Math.abs(d[0]))); T = [go([cx, cy], d, -run), go([cx, cy], d, run)]; G.lines.push({ pts: T, arrow: 'both', c: two ? 'ink' : 'main', t: [0.55, 0.95] }); X = ys.map((q) => [cx + ((q - cy) / d[1]) * d[0], q]); G.dots.push(...X); }
  G.pts = X; const R = [1, 0]; const back = (v) => [-v[0], -v[1]]; const DIRS = [[d, back(R)], [R, d], [back(R), back(d)], [back(d), R]]; // 1 up-left, 2 up-right, 3 down-left, 4 down-right
  const lineOf = (P, out) => ({ lines: [{ pts: P, arrow: 'both' }], spots: beside(P[0], P[1], out, F, 0.6), mid: lerp(P[0], P[1], 0.5) });
  return (p) => {
    if (p.on === 'line1') return lineOf(L[0], [0, -1]);
    if (p.on === 'line2') return two ? lineOf(L[1], [0, 1]) : lineOf(T, [d[1], -d[0]]);
    if (p.on === 'transversal' && T) return lineOf(T, [d[1], -d[0]]);
    const i = Number(p.on.replace(/\D/g, '') || 1) - 1; const V = X[Math.floor(i / 4)]; if (!V) return null; const [u, v] = DIRS[i % 4]; const k = corner(V, u, v, F, 1.15 * F);
    return { fills: [{ paths: [k.wedge], a: 0.4 }], lines: [{ pts: k.pts, w: 0.9 }], spots: k.spots.slice(0, 6) };
  };
}

function graph({ e, F, M, G, inner, text }, items) {
  const B = { x: inner.x + 0.3 * F, y: inner.y + 1.1 * F, w: inner.w - 1.4 * F, h: inner.h - 1.5 * F }; const W = graphWindow(e, items, B.h / B.w); const { x0, x1, y0, y1, trees } = W;
  const X = (v) => B.x + ((v - x0) / (x1 - x0)) * B.w; const Y = (v) => B.y + B.h - ((v - y0) / (y1 - y0)) * B.h; G.X = X; G.Y = Y; G.window = { x0, x1, y0, y1 }; G.shape = { ...B };
  const ox = X(clamp(0, x0, x1)); const oy = Y(clamp(0, y0, y1)); const big = Math.max(Math.abs(x0), Math.abs(x1)) >= 100 ? 2.8 : 1.5; let sx = roundStep(((x1 - x0) / B.w) * big * F); let sy = roundStep(((y1 - y0) / B.h) * 1.35 * F); if (x1 - x0 > 4) sx = Math.max(1, sx); if (y1 - y0 > 4) sy = Math.max(1, sy);
  G.fills.push({ paths: [[[B.x, B.y], [B.x + B.w, B.y], [B.x + B.w, B.y + B.h], [B.x, B.y + B.h]]], c: 'paper', t: [0, 0.15] });
  const fs = 0.8 * F; const nums = [];
  for (let i = Math.ceil(x0 / sx - 1e-6); i * sx <= x1 + 1e-6; i += 1) { const v = fine(i * sx); G.lines.push({ pts: [[X(v), B.y], [X(v), B.y + B.h]], c: 'grid', w: 0.3, t: [0.05, 0.3] }); if (v && X(v) < B.x + B.w - 0.2 * F) nums.push([M.maths(String(v), fs), X(v), Math.min(oy + 0.74 * F, B.y + B.h + 0.2 * F)]); }
  for (let i = Math.ceil(y0 / sy - 1e-6); i * sy <= y1 + 1e-6; i += 1) { const v = fine(i * sy); G.lines.push({ pts: [[B.x, Y(v)], [B.x + B.w, Y(v)]], c: 'grid', w: 0.3, t: [0.05, 0.3] }); if (v && Y(v) > B.y + 0.2 * F) { const row = M.maths(String(v), fs); const lx = ox - 0.3 * F - row.w / 2; nums.push([row, lx - row.w / 2 < inner.x - 0.6 * F ? ox + 0.3 * F + row.w / 2 : lx, Y(v)]); } }
  if (x0 <= 0 && x1 >= 0 && y0 <= 0 && y1 >= 0) nums.push([M.maths('0', fs), ox - 0.45 * F, oy + 0.66 * F]);
  G.axes = [[[B.x - 0.2 * F, oy], [B.x + B.w + 0.35 * F, oy]], [[ox, B.y + B.h + 0.2 * F], [ox, B.y - 0.35 * F]]]; G.axes.forEach((pts, i) => G.lines.push({ pts, c: 'ink', w: 0.75, arrow: true, t: [0.1 + i * 0.12, 0.32 + i * 0.12] }));
  for (const [row, x, y] of nums) text(row, x, y, { c: 'ink', t: [0.35, 0.5] });
  text(M.maths('x', 0.95 * F), B.x + B.w + 0.85 * F, oy - 0.62 * F, { c: 'ink', t: [0.35, 0.5] }); text(M.maths('y', 0.95 * F), ox + 0.8 * F, B.y - 0.45 * F, { c: 'ink', t: [0.35, 0.5] });
  const curves = trees.map((t) => curve(t, W, X, Y)); G.curves = curves; const n = Math.max(1, curves.length);
  curves.forEach((C, i) => { const total = C.length; C.forEach((pts, j) => G.lines.push({ pts, c: ['main', 'seq1', 'seq2'][i], w: 1.15, t: [0.45 + (0.5 * (i + j / total)) / n, 0.45 + (0.5 * (i + (j + 1) / total)) / n] })); });
  const dot = (x, y) => [X(x), Y(y)]; const pairOf = (x, y) => `(${fine(x)} ، ${fine(y)})`;
  return (p) => {
    const i = Math.min((p.k || 1) - 1, Math.max(0, trees.length - 1)); const t = trees[i]; const f = (x) => (t ? evaluate(t, x) : NaN);
    const point = (x, y, guides) => { const q = dot(x, y); const g = guides ? [[q, [q[0], oy]], [q, [ox, q[1]]]].filter(([a, b]) => dist(a, b) > 0.5 * F && !(a[0] === b[0] && Math.abs(a[0] - ox) < 2) && !(a[1] === b[1] && Math.abs(a[1] - oy) < 2)).map((pts) => ({ pts, dash: true, w: 0.55 })) : []; return { lines: g, dots: [q], spots: round(q, [q[0] >= ox ? 0.75 : -0.75, q[1] <= oy ? -0.65 : 0.65], F), label: p.text || p.value ? null : { value: pairOf(x, y) } }; };
    switch (p.on) {
      case 'point': return point(p.x ?? 0, p.y ?? f(p.x ?? 0), true);
      case 'yint': return point(0, f(0));
      case 'vertex': { const x = near0(turning(t), p.x ?? 0); return point(x, f(x), true); }
      case 'xint': { const R = graphRoots(t).filter((x) => x >= x0 && x <= x1); const L = p.x !== undefined ? [near0(R, p.x)] : R.slice(0, 6); if (!R.length) return null; const D = L.map((x) => dot(x, 0)); return { dots: D, spots: D.flatMap((q, j) => round(q, [j ? 0.6 : -0.6, -0.8], F).map((s) => ({ ...s, c: s.c + j * 0.4 }))), label: p.text || p.value ? null : L.length === 1 ? { value: String(fine(L[0])) } : { text: '', value: '' } }; }
      case 'slope': {
        const fits = (x) => Number.isFinite(f(x)) && Number.isFinite(f(x + 1)) && x >= x0 && x + 1 <= x1 && Math.min(f(x), f(x + 1)) >= y0 && Math.max(f(x), f(x + 1)) <= y1; const x = p.x ?? [1, 0, 2, -1, -2, 3, -3].find(fits) ?? 0; const a = f(x); const b = f(x + 1); const s = Math.sign(b - a) || 1;
        const q = [dot(x, a), dot(x + 1, a), dot(x + 1, b)]; const row = M.maths('1', 0.85 * F); return { fills: [{ paths: [q], a: 0.3 }], lines: [{ pts: [q[0], q[1]] }, { pts: [q[1], q[2]] }], dots: [q[0], q[2]], texts: [{ ...row, x: (q[0][0] + q[1][0]) / 2, y: q[0][1] + s * 0.72 * F }], spots: beside(q[1], q[2], [1, 0], F, 6), label: { text: p.text, value: p.value || slopeText(fine(b - a)) } };
      }
      case 'area': {
        const R = graphRoots(t); let a = p.x; let b = p.x2; if (a === undefined) { a = R.length > 1 ? R[0] : Math.min(0, R[0] ?? 0); b ??= R.length > 1 ? R[1] : R.length && R[0] > 0.2 ? R[0] : a + 3; } b ??= a + 2; if (b < a) [a, b] = [b, a]; a = clamp(a, x0, x1); b = clamp(b, x0, x1);
        const P = [[X(a), oy]]; for (let j = 0; j <= 60; j += 1) { const x = a + ((b - a) * j) / 60; const y = f(x); if (Number.isFinite(y)) P.push([X(x), Y(clamp(y, y0, y1))]); } P.push([X(b), oy]); const bb = boundsOf([P]); return { ink: true, fills: [{ paths: [P], a: 0.35 }], lines: [{ pts: closed(P), w: 0.6 }], spots: inRegion([bb.x + bb.w / 2, bb.y + bb.h / 2], bb.w * 0.3, bb.h * 0.35) };
      }
      case 'curve': { const C = curves[i] || []; const long = [...C].sort((a, b) => b.length - a.length)[0] || [[ox, oy], [ox, oy]]; const spots = [0.93, 0.86, 0.78, 0.06, 0.14, 0.5].flatMap((k, j) => { const q = long[Math.min(long.length - 1, Math.floor(k * long.length))]; return round(q, [q[0] > ox ? -1 : 1, -0.25], F, 0.35).map((s) => ({ ...s, c: s.c + j })); }); return { lines: C.map((pts) => ({ pts, w: 1.25 })), spots, mid: long[Math.floor(long.length * 0.8)] }; }
      case 'xaxis': return { lines: [{ pts: G.axes[0], arrow: true }], spots: beside(G.axes[0][0], G.axes[0][1], [0, 1], F, 0.5).map((s) => ({ ...s, gap: s.gap + 0.8 * F })) };
      default: return { lines: [{ pts: G.axes[1], arrow: true }], spots: beside(G.axes[1][0], G.axes[1][1], [1, 0], F, 0.5) };
    }
  };
}
/** The curve as polylines cut at the window's edges and at its breaks (1/x at 0). */
function curve(t, { x0, x1, y0, y1 }, X, Y) {
  const out = []; let cur = []; const N = 320; const end = () => { if (cur.length > 1) out.push(cur); cur = []; }; let px = x0; let py = evaluate(t, x0);
  for (let i = 1; i <= N; i += 1) {
    const x = x0 + ((x1 - x0) * i) / N; const y = evaluate(t, x); const mid = evaluate(t, (px + x) / 2);
    const broken = !Number.isFinite(py) || !Number.isFinite(y) || !Number.isFinite(mid) || (Math.abs(y - py) > (y1 - y0) && (mid < Math.min(y, py) - 1e-9 || mid > Math.max(y, py) + 1e-9));
    if (broken) end(); else {
      // the piece of this step between the bottom and the top of the window
      let a = 0; let b = 1; const d = y - py; if (d) { const u = (y0 - py) / d; const v = (y1 - py) / d; a = Math.max(0, Math.min(u, v)); b = Math.min(1, Math.max(u, v)); } else if (py < y0 || py > y1) b = -1;
      if (b >= a) { const P = (k) => [X(px + (x - px) * k), Y(py + d * k)]; if (a > 0) end(); if (!cur.length) cur.push(P(a)); cur.push(P(b)); if (b < 1) end(); } else end();
    }
    px = x; py = y;
  }
  end(); return out;
}

function fraction({ e, F, G, inner }) {
  const d = e.den; let piece; let grow;
  if (e.as === 'circle') {
    const R = Math.min(inner.w, inner.h) / 2; const C = [inner.x + inner.w / 2, inner.y + inner.h / 2]; const at = (i) => -Math.PI / 2 + (i * TAU) / d; G.c = C; G.R = R;
    piece = (i) => (d === 1 ? arc(C, R, R, 0, TAU) : [C, ...arc(C, R, R, at(i), TAU / d)]); grow = (a, b) => { const q = (at(a) + at(b)) / 2; const n = [Math.cos(q), Math.sin(q)]; const k = b - a >= d ? 0 : R * (b - a > d / 2 ? 0.4 : 0.62); const o = go(C, n, k); return { spots: [{ p: o }, ...inRegion(o, R * 0.2, R * 0.2).map((s) => ({ ...s, c: s.c + 1 })), { p: go(C, n, R), d: n, gap: 0.3 * F, c: 5 }] }; };
    G.lines.push({ pts: arc(C, R, R, -Math.PI / 2, TAU), t: [0, 0.4] }); if (d > 1) for (let i = 0; i < d; i += 1) G.lines.push({ pts: [C, go(C, [Math.cos(at(i)), Math.sin(at(i))], R)], w: 0.7, t: [0.35 + (0.25 * i) / d, 0.4 + (0.25 * (i + 1)) / d] });
  } else {
    // the first part is on the right, as the class reads
    const B = inner; const w = B.w / d; const h = Math.min(B.h, 3.4 * F); const y = B.y + (B.h - h) / 2; const right = B.x + B.w; const X = (i) => right - i * w;
    piece = (i) => [[X(i), y], [X(i), y + h], [X(i + 1), y + h], [X(i + 1), y]]; grow = (a, b) => { const c = [(X(a) + X(b)) / 2, y + h / 2]; return { spots: [{ p: c }, { p: [c[0], y], d: [0, -1], gap: 0.3 * F, c: 2.5 }, { p: [c[0], y + h], d: [0, 1], gap: 0.3 * F, c: 3 }, { p: [c[0], y + h], d: [0, 1], gap: 1.2 * F, c: 6 }] }; };
    G.lines.push({ pts: closed([[right, y], [right, y + h], [B.x, y + h], [B.x, y]]), t: [0, 0.4] }); for (let i = 1; i < d; i += 1) G.lines.push({ pts: [[X(i), y], [X(i), y + h]], w: 0.7, t: [0.35 + (0.25 * i) / d, 0.4 + (0.25 * (i + 1)) / d] });
  }
  G.pieces = Array.from({ length: d }, (_, i) => piece(i)); G.fills.push({ paths: [G.pieces.flat()], c: 'white', t: [0.2, 0.5] }); for (let i = 0; i < e.num; i += 1) G.fills.push({ paths: [G.pieces[i]], c: 'solid', t: [0.55 + (0.35 * i) / e.num, 0.65 + (0.35 * (i + 1)) / e.num] });
  return (p) => {
    let [a, b] = p.on === 'piece' ? [clamp((p.k || 1) - 1, 0, d - 1), 0] : p.on === 'colored' ? [0, e.num] : p.on === 'rest' ? [e.num, d] : [0, d]; if (p.on === 'piece') b = a + 1; if (a >= b) [a, b] = [0, d];
    const L = G.pieces.slice(a, b); const one = p.on === 'piece'; return { fills: one ? [{ paths: L, a: 0.85 }] : [], lines: one ? L.map((pts) => ({ pts: closed(pts) })) : outer(L, e.as === 'circle' && b - a < d), ...grow(a, b), onFill: one || p.on === 'colored' ? L : null };
  };
}
/** The outline of a run of neighbouring pieces: the bar's box, or the sector's edge. */
function outer(L, sector) { if (!L.length) return []; if (sector) { const rim = L.flatMap((P) => P.slice(1)); return [{ pts: closed([L[0][0], ...rim]), w: 1.2 }]; } if (L[0].length > 4) { return [{ pts: closed(L.flatMap((P) => (L.length > 1 ? P.slice(1) : P))), w: 1.2 }]; } const b = boundsOf(L); return [{ pts: closed([[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]), w: 1.2 }]; }

function solid({ e, F, G, map }) {
  const S = solidUnits(e); const at = map(boundsOf(S.all)); const see = (pts, t) => G.lines.push({ pts, t }); const hide = (pts) => G.lines.push({ pts, dash: true, w: 0.7, c: 'soft', t: [0.75, 1] });
  const seg = (a, b, out, o = {}, inside = 2.5) => ({ lines: [{ pts: [a, b], ...o }], spots: beside(a, b, out, F, inside), mid: lerp(a, b, 0.5) }); const middle = (P, a = 0.35) => ({ ink: true, fills: [{ paths: [P], a }], spots: inRegion(mean(P), F * 1.6, F * 0.8, [{ p: [mean(P)[0], Math.max(...P.map((q) => q[1]))], d: [0, 1], gap: 0.4 * F, c: 4 }]) });
  const mark = (O, up) => { const s = 0.55 * F; return { pts: [[O[0] - s, O[1]], [O[0] - s, O[1] + up * s], [O[0], O[1] + up * s]], w: 0.55 }; };
  if (S.R) {
    const C = at([0, 0]); const R = G.u; G.c = C; G.R = R; const all = arc(C, R, R, 0, TAU); G.fills.push({ paths: [all], t: [0.5, 1] }); see(arc(C, R, R, -Math.PI / 2, TAU), [0, 0.6]); see(arc(C, R, R * EL, 0, Math.PI), [0.6, 0.85]); hide(arc(C, R, R * EL, Math.PI, Math.PI)); G.dots.push(C);
    return (p) => (p.on === 'radius' ? seg(C, [C[0] + R, C[1]], [0, -1], {}, 1) : p.on === 'diameter' ? seg([C[0] - R, C[1]], [C[0] + R, C[1]], [0, -1], {}, 1) : p.on === 'center' ? { dots: [C], spots: round(C, [0, -1], F) } : p.on === 'edge' ? { lines: [{ pts: arc(C, R, R, -Math.PI / 2, TAU), w: 1.25 }], spots: [45, 135].map((a, i) => { const d = [Math.cos(rad(a)), Math.sin(rad(a))]; return { p: go(C, d, R), d, gap: 0.3 * F, c: i }; }) } : { ...middle(all), spots: inRegion([C[0], C[1] - R * 0.55], R * 0.3, R * 0.2) });
  }
  if (S.r) {
    const { r, h } = S; const u = G.u; const O = at([0, 0]); const T = at([0, h]); const rx = r * u; const ry = rx * EL; const ell = (c) => arc(c, rx, ry, 0, TAU); G.c = O; G.top = T;
    if (e.kind === 'cylinder') {
      G.fills.push({ paths: [[...arc(T, rx, ry, Math.PI, Math.PI), ...arc(O, rx, ry, 0, Math.PI)]], t: [0.5, 1] }, { paths: [ell(T)], c: 'white', t: [0.5, 1] }); see(ell(T), [0, 0.3]); see([[T[0] - rx, T[1]], [O[0] - rx, O[1]]], [0.3, 0.45]); see(arc(O, rx, ry, Math.PI, -Math.PI), [0.45, 0.6]); see([[O[0] + rx, O[1]], [T[0] + rx, T[1]]], [0.6, 0.75]); hide(arc(O, rx, ry, Math.PI, Math.PI));
      return (p) => { const e1 = [T[0] + rx, T[1]]; switch (p.on) { case 'radius': return { ...seg(T, e1, [0, -1], {}, 3), dots: [T] }; case 'diameter': return seg([T[0] - rx, T[1]], e1, [0, -1], {}, 3); case 'height': return seg([O[0] + rx, O[1]], e1, [1, 0]); case 'base': return middle(ell(O)); case 'top': return middle(ell(T)); case 'edge': return { lines: [{ pts: ell(T) }], spots: [{ p: [T[0], T[1] - ry], d: [0, -1], gap: 0.3 * F }] }; default: return { ink: true, fills: G.fills.slice(0, 1).map((f) => ({ paths: f.paths, a: 0.3 })), spots: inRegion([(O[0] + T[0]) / 2, (O[1] + T[1]) / 2 + ry * 0.6], rx * 0.3, F) }; } };
    }
    // the sides of a cone touch its base circle a little behind the widest point
    const k = Math.asin(clamp(ry / (O[1] - T[1]), -0.9, 0.9)); const R1 = [O[0] + rx * Math.cos(k), O[1] - ry * Math.sin(k)]; const L1 = [O[0] - rx * Math.cos(k), R1[1]]; const front = arc(O, rx, ry, -k, Math.PI + 2 * k); const body = [T, ...front];
    G.fills.push({ paths: [body], t: [0.5, 1] }); see([T, L1], [0, 0.25]); see([...front].reverse(), [0.25, 0.5]); see([R1, T], [0.5, 0.75]); hide(arc(O, rx, ry, -k, -(Math.PI - 2 * k)));
    return (p) => { switch (p.on) { case 'radius': return { ...seg(O, [O[0] + rx, O[1]], [0, 1], {}, 2), dots: [O] }; case 'diameter': return seg([O[0] - rx, O[1]], [O[0] + rx, O[1]], [0, 1], {}, 2); case 'height': { const q = seg(T, O, [-1, 0], { dash: true }, 0.4); q.lines.push(mark(O, -1)); return q; } case 'slant': return seg(T, R1, [0.85, -0.5]); case 'base': return middle(ell(O)); case 'edge': return { lines: [{ pts: ell(O) }], spots: [{ p: [O[0], O[1] + ry], d: [0, 1], gap: 0.3 * F }] }; case 'vertex': return { dots: [T], spots: round(T, [0.4, -0.9], F) }; default: return { ink: true, fills: [{ paths: [body], a: 0.3 }], spots: inRegion([O[0], O[1] - (O[1] - T[1]) * 0.3], rx * 0.25, F) }; } };
  }
  const P = Object.fromEntries(Object.entries(S.P).map(([k, v]) => [k, at(v)])); G.P = P;
  if (e.kind === 'pyramid') {
    const { A, B, a, b, O, T } = P; G.fills.push({ paths: [[A, B, T]], t: [0.5, 1] }, { paths: [[B, b, T]], c: 'shade', t: [0.5, 1] }); see([T, A, B, T], [0, 0.55]); see([B, b, T], [0.5, 0.75]); hide([A, a, b]); hide([a, T]);
    return (p) => { switch (p.on) { case 'height': { const q = seg(T, O, [-1, 0], { dash: true }, 0.4); q.lines.push(mark(O, -1)); return q; } case 'slant': { const f = lerp(A, B, 0.5); return seg(T, f, [-1, 0], {}, 0.6); } case 'base': return middle([A, B, b, a]); case 'face': return middle([A, B, T]); case 'edge': return seg(A, B, [0, 1]); case 'vertex': return { dots: [T], spots: round(T, [0.4, -0.9], F) }; default: return { ...middle([A, B, T], 0.35), spots: inRegion([mean([A, B, T])[0], A[1] - (A[1] - T[1]) * 0.25], F, F) }; } };
  }
  const { A, B, C, D, a, b, c, d } = P; G.fills.push({ paths: [[A, B, C, D]], t: [0.5, 1] }, { paths: [[D, C, c, d]], c: 'white', t: [0.5, 1] }, { paths: [[B, b, c, C]], c: 'shade', t: [0.5, 1] }); see([A, B, C, D, A], [0, 0.45]); see([D, d, c, b, B], [0.45, 0.7]); see([C, c], [0.65, 0.75]); hide([A, a, b]); hide([a, d]);
  return (p) => { switch (p.on) { case 'height': return seg(A, D, [-1, 0]); case 'length': return seg(A, B, [0, 1]); case 'width': return seg(B, b, [0.62, 0.78]); case 'edge': return e.kind === 'cube' ? seg(A, B, [0, 1]) : seg(D, C, [0, 1]); case 'base': return middle([A, B, b, a]); case 'top': return middle([D, C, c, d]); case 'vertex': return { dots: [C], spots: round(C, [-0.7, 0.7], F) }; default: return p.on === 'face' ? middle([A, B, C, D]) : { ink: true, fills: [{ paths: [[A, B, b, c, d, D]], a: 0.3 }], spots: inRegion(mean([A, B, C, D]), F * 1.5, F) }; } };
}

function venn({ e, F, M, G, r, text }) {
  const B = { x: r.x + 0.25 * F, y: r.y + 0.25 * F, w: r.w - 0.5 * F, h: r.h - 0.5 * F }; const R = Math.min((B.w - 1.6 * F) / 3.12, (B.h - 3.4 * F) / 2); const cx = B.x + B.w / 2; const cy = B.y + 1.9 * F + R + (B.h - 3.4 * F - 2 * R) / 2; const k = 0.56; const A = [cx + k * R, cy]; const Z = [cx - k * R, cy]; const th = Math.acos(k); G.c = [A, Z]; G.R = R;
  const frame = [[B.x, B.y], [B.x + B.w, B.y], [B.x + B.w, B.y + B.h], [B.x, B.y + B.h]]; const ring = (c) => arc(c, R, R, 0, TAU); const aOnly = [...arc(A, R, R, -(Math.PI - th), 2 * (Math.PI - th)), ...arc(Z, R, R, th, -2 * th)]; const bOnly = [...arc(Z, R, R, th, 2 * (Math.PI - th)), ...arc(A, R, R, Math.PI + th, -2 * th)]; const lens = [...arc(Z, R, R, -th, 2 * th), ...arc(A, R, R, Math.PI - th, 2 * th)];
  G.fills.push({ paths: [frame], c: 'white', t: [0, 0.2] }, { paths: [ring(A)], c: 'shade', a: 0.15, t: [0.4, 0.8] }, { paths: [ring(Z)], c: 'shade1', a: 0.15, t: [0.6, 1] }); G.lines.push({ pts: closed(frame), c: 'soft', w: 0.7, t: [0, 0.3] }, { pts: arc(A, R, R, -Math.PI / 2, TAU), t: [0.2, 0.55] }, { pts: arc(Z, R, R, -Math.PI / 2, TAU), c: 'seq1', t: [0.5, 0.85] }); G.regions = { a: aOnly, b: bOnly, both: lens };
  for (const [s, c, col, side] of [[e.a, A, 'main', 1], [e.b, Z, 'seq1', -1]]) { if (!s) continue; let row = M.text(s, 1.05 * F); const most = B.w / 2 - 0.8 * F; if (row.w > most) row = M.text(s, (1.05 * F * most) / row.w); text(row, clamp(c[0] + side * 0.45 * R, B.x + row.w / 2 + 0.3 * F, B.x + B.w - row.w / 2 - 0.3 * F), B.y + 0.95 * F, { c: col, t: [0.6, 1] }); }
  const lay = (x, w) => { const s = []; [0, -1, 1, -2, 2].forEach((j) => [0, 1, -1].forEach((i) => s.push({ p: [x + i * w, cy + j * R * 0.33], c: Math.abs(j) * 1 + Math.abs(i) * 1.6 }))); return s; };
  return (p) => {
    const at = p.on; const plain = !p.text && !p.value; const fill = at === 'out' ? { paths: [frame, ring(A), ring(Z)], a: 0.35 } : { paths: [{ a: aOnly, b: bOnly, both: lens }[at]], a: 0.45 };
    const spots = at === 'a' ? lay(cx + 0.98 * R, 0.24 * R) : at === 'b' ? lay(cx - 0.98 * R, 0.24 * R) : at === 'both' ? lay(cx, 0.16 * R) : [[0, 1], [-1, 1], [1, 1], [-1, -1], [1, -1], [0, -1]].map(([x, y], i) => ({ p: [cx + x * (B.w / 2 - 1.7 * F), y > 0 ? B.y + B.h - 0.9 * F : B.y + 0.95 * F], c: i * 0.6 }));
    // a part with words is a member written in its region; a bare one lights the region itself
    return { fills: plain ? [fill] : [], spots, ink: true };
  };
}
