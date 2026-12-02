// Transformations on the coordinate plane (no system access): translation, reflection, rotation and
// dilation of points and shapes, the in-between frames that make each one easy to see (a reflection
// crosses its mirror, a rotation turns round its centre, a dilation grows from its centre), and the
// rule written the way the book writes it: (س، ص) ← (س + ٣، ص − ٢).

export const VERTEX_NAMES = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'];
const EPS = 1e-9;
const clean = (v) => (Math.abs(v) < EPS ? 0 : Math.round(v * 1e6) / 1e6);
export const pt = (x, y) => ({ x: clean(x), y: clean(y) });

// ------------------------------------------------------------------ the transformations

/**
 * @typedef {{kind: 'translate', dx: number, dy: number}
 *   | {kind: 'reflect', line: 'x' | 'y' | 'y=x' | 'y=-x' | 'origin' | {x: number} | {y: number}}
 *   | {kind: 'rotate', angle: number, center?: {x: number, y: number}}
 *   | {kind: 'dilate', k: number, center?: {x: number, y: number}}} Transform
 * angle in degrees, positive = anticlockwise (عكس عقارب الساعة)
 */

/** Where one point goes. */
export function apply(T, p) {
  if (T.kind === 'translate') return pt(p.x + T.dx, p.y + T.dy);
  if (T.kind === 'reflect') {
    const L = T.line;
    if (L === 'x') return pt(p.x, -p.y);
    if (L === 'y') return pt(-p.x, p.y);
    if (L === 'y=x') return pt(p.y, p.x);
    if (L === 'y=-x') return pt(-p.y, -p.x);
    if (L === 'origin') return pt(-p.x, -p.y);
    if (L && Number.isFinite(L.x)) return pt(2 * L.x - p.x, p.y);
    if (L && Number.isFinite(L.y)) return pt(p.x, 2 * L.y - p.y);
    return pt(p.x, p.y);
  }
  if (T.kind === 'rotate') {
    const c = T.center || { x: 0, y: 0 };
    const a = (T.angle * Math.PI) / 180;
    const dx = p.x - c.x; const dy = p.y - c.y;
    return pt(c.x + dx * Math.cos(a) - dy * Math.sin(a), c.y + dx * Math.sin(a) + dy * Math.cos(a));
  }
  if (T.kind === 'dilate') {
    const c = T.center || { x: 0, y: 0 };
    return pt(c.x + (p.x - c.x) * T.k, c.y + (p.y - c.y) * T.k);
  }
  return pt(p.x, p.y);
}

/** The mirror line as a point on it and a unit direction (for drawing it and for the crossing). */
export function mirrorLine(L) {
  if (L === 'x') return { p: { x: 0, y: 0 }, d: { x: 1, y: 0 } };
  if (L === 'y') return { p: { x: 0, y: 0 }, d: { x: 0, y: 1 } };
  if (L === 'y=x') return { p: { x: 0, y: 0 }, d: { x: Math.SQRT1_2, y: Math.SQRT1_2 } };
  if (L === 'y=-x') return { p: { x: 0, y: 0 }, d: { x: Math.SQRT1_2, y: -Math.SQRT1_2 } };
  if (L && Number.isFinite(L.x)) return { p: { x: L.x, y: 0 }, d: { x: 0, y: 1 } };
  if (L && Number.isFinite(L.y)) return { p: { x: 0, y: L.y }, d: { x: 1, y: 0 } };
  return null; // the origin: a point, not a line
}

/**
 * The point part of the way through (t from 0 to 1), as the class should see it move:
 * along its arrow (translation), straight across the mirror (reflection, so both sides stay equally
 * far), round the centre (rotation), out from the centre (dilation).
 */
export function tween(T, p, t) {
  const u = Math.max(0, Math.min(1, t));
  if (T.kind === 'translate') return pt(p.x + T.dx * u, p.y + T.dy * u);
  if (T.kind === 'rotate') return apply({ ...T, angle: T.angle * u }, p);
  if (T.kind === 'dilate') return apply({ ...T, k: 1 + (T.k - 1) * u }, p);
  const q = apply(T, p);
  return pt(p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u);
}

/** A shape's image: same points moved, names with a dash (أ′). */
export function imageOf(T, shape) {
  return { ...shape, points: shape.points.map((p) => apply(T, p)), names: (shape.names || []).map((n) => `${n}′`) };
}

// ------------------------------------------------------------------ the rule, in the book's words

const sign = (v, d) => (v === 0 ? '' : v > 0 ? ` + ${num(v, d)}` : ` − ${num(-v, d)}`);
const AR = '٠١٢٣٤٥٦٧٨٩';
export function num(v, digits = 'arabic') {
  const s = String(clean(Math.round(v * 100) / 100));
  const t = s.replace('-', '−');
  return digits === 'latin' ? t : t.replace(/\d/g, (c) => AR[c]).replace('.', '٫');
}
/** «(٢، −٣)» */
export const coord = (p, digits = 'arabic') => `(${num(p.x, digits)}، ${num(p.y, digits)})`;

/** The rule and its name: «انسحاب: (س، ص) ← (س + ٣، ص − ٢)». */
export function ruleOf(T, digits = 'arabic') {
  const n = (v) => num(v, digits);
  if (T.kind === 'translate') return { name: `انسحاب بمقدار (${n(T.dx)}، ${n(T.dy)})`, rule: `(س، ص) ← (س${sign(T.dx, digits)}، ص${sign(T.dy, digits)})` };
  if (T.kind === 'reflect') {
    const L = T.line;
    if (L === 'x') return { name: 'انعكاس حول محور السينات', rule: '(س، ص) ← (س، −ص)' };
    if (L === 'y') return { name: 'انعكاس حول محور الصادات', rule: '(س، ص) ← (−س، ص)' };
    if (L === 'y=x') return { name: 'انعكاس حول المستقيم ص = س', rule: '(س، ص) ← (ص، س)' };
    if (L === 'y=-x') return { name: 'انعكاس حول المستقيم ص = −س', rule: '(س، ص) ← (−ص، −س)' };
    if (L === 'origin') return { name: 'انعكاس حول نقطة الأصل', rule: '(س، ص) ← (−س، −ص)' };
    if (Number.isFinite(L?.x)) return { name: `انعكاس حول المستقيم س = ${n(L.x)}`, rule: `(س، ص) ← (${n(2 * L.x)} − س، ص)` };
    if (Number.isFinite(L?.y)) return { name: `انعكاس حول المستقيم ص = ${n(L.y)}`, rule: `(س، ص) ← (س، ${n(2 * L.y)} − ص)` };
  }
  if (T.kind === 'rotate') {
    const c = T.center || { x: 0, y: 0 };
    const at0 = c.x === 0 && c.y === 0;
    const a = ((T.angle % 360) + 360) % 360;
    const dir = T.angle >= 0 ? 'عكس عقارب الساعة' : 'مع عقارب الساعة';
    const name = `دوران ${n(Math.abs(T.angle))}° ${dir} حول ${at0 ? 'نقطة الأصل' : coord(c, digits)}`;
    const rules = { 90: '(س، ص) ← (−ص، س)', 180: '(س، ص) ← (−س، −ص)', 270: '(س، ص) ← (ص، −س)' };
    return { name, rule: at0 && rules[a] ? rules[a] : '' };
  }
  if (T.kind === 'dilate') {
    const c = T.center || { x: 0, y: 0 };
    const at0 = c.x === 0 && c.y === 0;
    const what = Math.abs(T.k) > 1 ? 'تكبير' : Math.abs(T.k) < 1 ? 'تصغير' : 'تمدد';
    return { name: `${what} بمعامل ${n(T.k)} ومركزه ${at0 ? 'نقطة الأصل' : coord(c, digits)}`, rule: at0 ? `(س، ص) ← (${n(T.k)}س، ${n(T.k)}ص)` : '' };
  }
  return { name: '', rule: '' };
}

/** What stays the same (for the teacher's sentence): «الشكل والقياسات ما تتغير» or «الشكل نفسه، الأطوال × ٢». */
export function keeps(T, digits = 'arabic') {
  if (T.kind === 'dilate') return `نفس الشكل، والأطوال تضربت في ${num(Math.abs(T.k), digits)}`;
  return 'نفس الشكل ونفس الأطوال والزوايا (تطابق)';
}

// ------------------------------------------------------------------ shapes and the view

/** A named shape from its vertices (or a ready one: square, rectangle, triangle). */
export function shapeOf(kind, points) {
  let pts = points;
  if (!pts?.length) {
    if (kind === 'square') pts = [pt(1, 1), pt(3, 1), pt(3, 3), pt(1, 3)];
    else if (kind === 'rectangle') pts = [pt(1, 1), pt(4, 1), pt(4, 3), pt(1, 3)];
    else if (kind === 'point') pts = [pt(2, 3)];
    else pts = [pt(1, 1), pt(4, 1), pt(1, 3)];
  }
  pts = pts.slice(0, 8).map((p) => pt(Number(p.x) || 0, Number(p.y) || 0));
  return { kind: pts.length === 1 ? 'point' : kind || 'polygon', points: pts, names: VERTEX_NAMES.slice(0, pts.length) };
}

/** A square-ish window that holds every point given (and the origin), on whole numbers, with a margin. */
export function viewFor(points = [], min = 5) {
  let m = min;
  for (const p of points) m = Math.max(m, Math.ceil(Math.abs(p.x)) + 1, Math.ceil(Math.abs(p.y)) + 1);
  m = Math.min(50, m);
  return { x0: -m, x1: m, y0: -m, y1: m };
}

/** Distance and midpoint, for «كم المسافة بين أ و ب؟». */
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const midpoint = (a, b) => pt((a.x + b.x) / 2, (a.y + b.y) / 2);

/** A smooth start and stop. */
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
