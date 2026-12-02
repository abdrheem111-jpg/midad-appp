// 3D solids for the lesson (no system access): the shapes of the maths book (cube, cuboid, prisms,
// pyramids, cylinder, cone, sphere), seen in perspective, with hidden edges dashed like in the
// book, a real unfolding net (each face turns about the edge it shares with its neighbour), and
// the volume and surface area worked out step by step in Arabic.
// Coordinates: x to the right, y up, z towards the viewer. Units are the lesson's (cm, m…).

export const SOLID_KINDS = ['cube', 'cuboid', 'triangular_prism', 'hexagonal_prism', 'square_pyramid', 'triangular_pyramid', 'cylinder', 'cone', 'sphere'];
export const SOLID_NAMES = {
  cube: 'المكعب', cuboid: 'متوازي المستطيلات', triangular_prism: 'المنشور الثلاثي', hexagonal_prism: 'المنشور السداسي',
  square_pyramid: 'الهرم الرباعي', triangular_pyramid: 'الهرم الثلاثي', cylinder: 'الأسطوانة', cone: 'المخروط', sphere: 'الكرة',
};
const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي', 'ك', 'ل'];
const ROUND_SIDES = 36;

// ------------------------------------------------------------------ vectors
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (pts) => mul(pts.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / Math.max(1, pts.length));

// 3×4 matrices [r00 r01 r02 tx; r10 r11 r12 ty; r20 r21 r22 tz] as flat arrays of 12
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export function apply(m, p) {
  return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
}
export function compose(a, b) { // a ∘ b (b first)
  const o = new Array(12);
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c];
    o[r * 4 + 3] = a[r * 4] * b[3] + a[r * 4 + 1] * b[7] + a[r * 4 + 2] * b[11] + a[r * 4 + 3];
  }
  return o;
}
/** Rotation by `angle` about the line through `p` along `axis` (Rodrigues). */
export function rotationAbout(p, axis, angle) {
  const [x, y, z] = unit(axis); const c = Math.cos(angle); const s = Math.sin(angle); const t = 1 - c;
  const R = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  const rp = [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
  return [R[0], R[1], R[2], p[0] - rp[0], R[3], R[4], R[5], p[1] - rp[1], R[6], R[7], R[8], p[2] - rp[2]];
}

// ------------------------------------------------------------------ solids
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.min(1000, Number(v)) : d);
const ngon = (n, r, start = -Math.PI / 2) => Array.from({ length: n }, (_, i) => { const a = start + (i * 2 * Math.PI) / n; return [r * Math.cos(a), r * Math.sin(a)]; });

/** Faces turned so their vertex order goes anticlockwise seen from outside (normals point out). */
function orient(v, faces) {
  const c = mean(v);
  for (const f of faces) {
    const p = f.idx.map((i) => v[i]);
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    if (dot(n, sub(mean(p), c)) < 0) f.idx.reverse();
  }
  return faces;
}
export function faceNormal(pts) {
  // Newell's method: right for any planar polygon
  const n = [0, 0, 0];
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]; const b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return unit(n);
}

/** A prism on a base polygon (x,z points) of height h; the sides unroll as a row (a chain). */
function prism(base, h, round = false) {
  const n = base.length;
  const v = [...base.map(([x, z]) => [x, -h / 2, z]), ...base.map(([x, z]) => [x, h / 2, z])];
  const faces = [{ idx: base.map((_, i) => i), role: 'base' }, { idx: base.map((_, i) => n + i), role: 'top' }];
  for (let i = 0; i < n; i += 1) { const j = (i + 1) % n; faces.push({ idx: [i, j, n + j, n + i], role: 'side' }); }
  orient(v, faces);
  // net: base is the root; side 0 on the base; side i on side i-1 (their shared upright edge); the top on side 0
  const hinges = [{ face: 2, parent: 0, edge: [0, 1] }];
  for (let i = 1; i < n; i += 1) hinges.push({ face: 2 + i, parent: 1 + i, edge: [i, n + i] });
  hinges.push({ face: 1, parent: 2, edge: [n, n + 1] });
  return { v, faces, hinges, round };
}

/** A pyramid on a base polygon with its apex at height h; triangles fold out round the base (or a fan for a cone). */
function pyramid(base, h, round = false) {
  const n = base.length;
  const v = [...base.map(([x, z]) => [x, -h / 2, z]), [0, h / 2, 0]];
  const faces = [{ idx: base.map((_, i) => i), role: 'base' }];
  for (let i = 0; i < n; i += 1) faces.push({ idx: [i, (i + 1) % n, n], role: 'side' });
  orient(v, faces);
  const hinges = [];
  if (round) { // a cone unrolls into a sector: each slice turns about the slant edge it shares with the one before
    hinges.push({ face: 1, parent: 0, edge: [0, 1] });
    for (let i = 1; i < n; i += 1) hinges.push({ face: 1 + i, parent: i, edge: [i, n] });
  } else for (let i = 0; i < n; i += 1) hinges.push({ face: 1 + i, parent: 0, edge: [i, (i + 1) % n] });
  return { v, faces, hinges, round };
}

function sphere(r) {
  const rows = 12; const cols = 24; const v = []; const faces = [];
  for (let i = 0; i <= rows; i += 1) {
    const phi = (i / rows) * Math.PI;
    for (let j = 0; j < cols; j += 1) { const th = (j / cols) * 2 * Math.PI; v.push([r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th)]); }
  }
  for (let i = 0; i < rows; i += 1) for (let j = 0; j < cols; j += 1) {
    const a = i * cols + j; const b = i * cols + ((j + 1) % cols);
    faces.push({ idx: [a, b, b + cols, a + cols], role: 'side' });
  }
  orient(v, faces);
  return { v, faces, hinges: [], round: true, sphere: true };
}

/**
 * The solid itself.
 * @param {string} kind one of SOLID_KINDS
 * @param {{a?: number, b?: number, c?: number, r?: number, h?: number}} dims a,b,c: length, width, height; r: radius; h: height
 */
export function buildSolid(kind, dims = {}) {
  const k = SOLID_KINDS.includes(kind) ? kind : 'cube';
  const a = num(dims.a, 4); const b = num(dims.b, a); const c = num(dims.c ?? dims.h, a);
  const r = num(dims.r, 2); const h = num(dims.h ?? dims.c, k === 'cone' || k === 'cylinder' ? 5 : 4);
  let s; let d;
  if (k === 'cube') { s = prism([[-a / 2, a / 2], [a / 2, a / 2], [a / 2, -a / 2], [-a / 2, -a / 2]], a); d = { a }; }
  else if (k === 'cuboid') { const L = num(dims.a, 5); const W = num(dims.b, 3); const H = num(dims.c ?? dims.h, 4); s = prism([[-L / 2, W / 2], [L / 2, W / 2], [L / 2, -W / 2], [-L / 2, -W / 2]], H); d = { a: L, b: W, c: H }; }
  else if (k === 'triangular_prism') { s = prism(ngon(3, a / Math.sqrt(3), Math.PI / 2), h); d = { a, h }; }
  else if (k === 'hexagonal_prism') { s = prism(ngon(6, a, 0), h); d = { a, h }; }
  else if (k === 'square_pyramid') { s = pyramid([[-a / 2, a / 2], [a / 2, a / 2], [a / 2, -a / 2], [-a / 2, -a / 2]], h); d = { a, h }; }
  else if (k === 'triangular_pyramid') { s = pyramid(ngon(3, a / Math.sqrt(3), Math.PI / 2), h); d = { a, h }; }
  // (the first rim edge lies along x, so the net's strip comes out straight across the card)
  else if (k === 'cylinder') { s = prism(ngon(ROUND_SIDES, r, Math.PI / 2 - Math.PI / ROUND_SIDES), h, true); d = { r, h }; }
  else if (k === 'cone') { s = pyramid(ngon(ROUND_SIDES, r, Math.PI / 2 - Math.PI / ROUND_SIDES), h, true); d = { r, h }; }
  else { s = sphere(r); d = { r }; }
  const edges = edgesOf(s.faces);
  return { kind: k, name: SOLID_NAMES[k], dims: d, ...s, edges, labels: vertexLabels(k, s), measures: measuresOf(k, s, d) };
}

/** Every edge once, with the faces on both sides (an edge between two flat-joined faces of a round solid is not drawn). */
export function edgesOf(faces) {
  const map = new Map();
  faces.forEach((f, fi) => f.idx.forEach((a, i) => {
    const b = f.idx[(i + 1) % f.idx.length];
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    const e = map.get(key) || { a: Math.min(a, b), b: Math.max(a, b), faces: [] };
    e.faces.push(fi); map.set(key, e);
  }));
  return [...map.values()];
}

function vertexLabels(kind, s) {
  if (s.round) return [];
  const n = kind.includes('pyramid') ? s.v.length : s.v.length;
  return s.v.slice(0, Math.min(n, LETTERS.length)).map((_, i) => ({ v: i, text: LETTERS[i] }));
}

/** Where the lengths are written: an edge (or a line inside) and its text. */
function measuresOf(kind, s, d) {
  const v = s.v; const out = [];
  const n = s.faces[0].idx.length;
  if (kind === 'cube') out.push({ from: v[0], to: v[1], text: 'ل', value: d.a });
  else if (kind === 'cuboid') out.push({ from: v[0], to: v[1], text: 'ل', value: d.a }, { from: v[1], to: v[2], text: 'ع', value: d.b }, { from: v[1], to: v[5], text: 'ح', value: d.c });
  else if (kind.endsWith('prism')) out.push({ from: v[0], to: v[1], text: 'ل', value: d.a }, { from: v[1], to: v[n + 1], text: 'ح', value: d.h });
  else if (kind.endsWith('pyramid')) { const c0 = mean(v.slice(0, n)); out.push({ from: v[0], to: v[1], text: 'ل', value: d.a }, { from: c0, to: v[n], text: 'ح', value: d.h, inside: true }); }
  else if (kind === 'cylinder' || kind === 'cone') {
    const c0 = mean(v.slice(0, ROUND_SIDES)); const rim = v[0];
    out.push({ from: c0, to: rim, text: 'نق', value: d.r, inside: true });
    out.push(kind === 'cone' ? { from: c0, to: v[ROUND_SIDES], text: 'ع', value: d.h, inside: true } : { from: rim, to: v[ROUND_SIDES], text: 'ع', value: d.h });
  } else out.push({ from: [0, 0, 0], to: [d.r, 0, 0], text: 'نق', value: d.r, inside: true });
  return out;
}

// ------------------------------------------------------------------ the net (unfolding)

/** For each hinge, the turn (radians) that lays the face flat beside its parent, computed once. */
export function hingeAngles(solid) {
  return solid.hinges.map((h) => {
    const P = solid.faces[h.parent].idx.map((i) => solid.v[i]);
    const F = solid.faces[h.face].idx.map((i) => solid.v[i]);
    const nP = faceNormal(P); const nF = faceNormal(F);
    const phi = Math.acos(Math.max(-1, Math.min(1, dot(nP, nF))));
    const a = solid.v[h.edge[0]]; const axis = sub(solid.v[h.edge[1]], a);
    // the sign that turns the face's normal onto its parent's
    const test = (s) => { const m = rotationAbout(a, axis, s * phi); const n2 = sub(apply(m, add(a, nF)), apply(m, a)); return dot(unit(n2), nP); };
    return test(1) >= test(-1) ? phi : -phi;
  });
}

/**
 * Each face's placement at unfold progress t (0 folded … 1 flat net).
 * @returns {number[][]} one matrix per face
 */
export function unfoldMatrices(solid, t, angles = hingeAngles(solid)) {
  const M = solid.faces.map(() => null);
  M[0] = IDENTITY;
  const byFace = new Map(solid.hinges.map((h, i) => [h.face, i]));
  const place = (f, depth = 0) => {
    if (M[f]) return M[f];
    const hi = byFace.get(f);
    if (hi === undefined || depth > solid.faces.length) { M[f] = IDENTITY; return M[f]; }
    const h = solid.hinges[hi];
    const parent = place(h.parent, depth + 1);
    const a = solid.v[h.edge[0]];
    M[f] = compose(parent, rotationAbout(a, sub(solid.v[h.edge[1]], a), angles[hi] * t));
    return M[f];
  };
  for (let f = 0; f < solid.faces.length; f += 1) place(f);
  return M;
}

/** Faces as 3D polygons at progress t (shared by the renderer and the tests). */
export function facesAt(solid, t = 0, angles) {
  const M = t > 0 && solid.hinges.length ? unfoldMatrices(solid, t, angles) : null;
  return solid.faces.map((f, i) => f.idx.map((vi) => (M ? apply(M[i], solid.v[vi]) : solid.v[vi])));
}

// ------------------------------------------------------------------ the camera

/**
 * A view: yaw (turn round), pitch (look down: negative), the eye's distance (in solid units),
 * the pixels per unit and the centre on the screen. Returns view (camera space: x right, y up,
 * z towards the eye) and project (screen pixels, z kept for depth).
 */
export function camera({ yaw = 0.6, pitch = -0.45, dist = 14, scale = 60, cx = 0, cy = 0, target = [0, 0, 0] } = {}) {
  const cyw = Math.cos(yaw); const syw = Math.sin(yaw); const cp = Math.cos(pitch); const sp = Math.sin(pitch);
  const view = (p) => {
    const q = sub(p, target);
    const x1 = cyw * q[0] - syw * q[2]; const z1 = syw * q[0] + cyw * q[2];
    const y2 = cp * q[1] + sp * z1; const z2 = -sp * q[1] + cp * z1;
    return [x1, y2, z2];
  };
  const project = (p) => {
    const [x, y, z] = view(p);
    const k = dist / Math.max(dist * 0.25, dist - z);
    return { x: cx + x * scale * k, y: cy - y * scale * k, z };
  };
  return { view, project, dist };
}

/** Whether a face looks towards the eye (its outward normal against the line of sight). */
export function facesViewer(cam, pts) {
  const v = pts.map(cam.view);
  const n = faceNormal(v);
  const c = mean(v);
  return dot(n, sub([0, 0, cam.dist], c)) > 1e-9;
}

/**
 * Which edges are hidden behind the solid (drawn dashed, like the book): both faces on its sides
 * look away. Only for the closed solid (t = 0).
 */
export function hiddenEdges(solid, cam) {
  const front = solid.faces.map((f) => facesViewer(cam, f.idx.map((i) => solid.v[i])));
  return solid.edges.map((e) => !e.faces.some((fi) => front[fi]));
}

/**
 * The edges worth drawing: on a round solid only the rims and the outline (silhouette), not the
 * thin strips it is made of.
 */
export function drawnEdges(solid, cam) {
  if (!solid.round) return solid.edges.map(() => true);
  const front = solid.faces.map((f) => facesViewer(cam, f.idx.map((i) => solid.v[i])));
  return solid.edges.map((e) => {
    const roles = e.faces.map((fi) => solid.faces[fi].role);
    if (roles.includes('base') || roles.includes('top')) return !solid.sphere;
    return e.faces.length === 2 && front[e.faces[0]] !== front[e.faces[1]]; // the outline
  });
}

// ------------------------------------------------------------------ volume and area, worked out

const PI = 'π';
const r2 = (x) => Math.round(x * 100) / 100;
const fmt = (x) => String(r2(x));
/** «=» when the number shown is exact, «≈» when it was rounded (٣٫٣٧٥ shown as ٣٫٣٨). */
const eq = (x) => (Math.abs(x - r2(x)) < 1e-9 ? '=' : '≈');

/**
 * The working for the board: lines like «ح = ل × ع × ع = ٣ × ٤ × ٥ = ٦٠ سم³».
 * @param {{kind: string, dims: object}} solid
 * @param {'volume'|'area'} what
 * @param {string} unit e.g. «سم»
 */
export function formula(solid, what = 'volume', unit = '') {
  const d = solid.dims; const u = unit ? ` ${unit}${what === 'volume' ? '³' : '²'}` : '';
  const k = solid.kind; let lines; let value;
  if (k === 'cube') {
    if (what === 'volume') { value = d.a ** 3; lines = ['الحجم = ل³', `= ${fmt(d.a)}³`, `${eq(value)} ${fmt(value)}${u}`]; }
    else { value = 6 * d.a ** 2; lines = ['المساحة الكلية = ٦ × ل²', `= ٦ × ${fmt(d.a)}²`, `${eq(value)} ${fmt(value)}${u}`]; }
  } else if (k === 'cuboid') {
    if (what === 'volume') { value = d.a * d.b * d.c; lines = ['الحجم = ل × ع × ح', `= ${fmt(d.a)} × ${fmt(d.b)} × ${fmt(d.c)}`, `${eq(value)} ${fmt(value)}${u}`]; }
    else { value = 2 * (d.a * d.b + d.a * d.c + d.b * d.c); lines = ['المساحة الكلية = ٢ × (ل×ع + ل×ح + ع×ح)', `= ٢ × (${fmt(d.a * d.b)} + ${fmt(d.a * d.c)} + ${fmt(d.b * d.c)})`, `${eq(value)} ${fmt(value)}${u}`]; }
  } else if (k === 'triangular_prism' || k === 'hexagonal_prism') {
    const n = k === 'triangular_prism' ? 3 : 6;
    const base = n === 3 ? (Math.sqrt(3) / 4) * d.a ** 2 : (3 * Math.sqrt(3) / 2) * d.a ** 2;
    if (what === 'volume') { value = base * d.h; lines = ['الحجم = مساحة القاعدة × الارتفاع', `= ${fmt(base)} × ${fmt(d.h)}`, `≈ ${fmt(value)}${u}`]; }
    else { value = 2 * base + n * d.a * d.h; lines = ['المساحة الكلية = ٢ × القاعدة + محيط القاعدة × الارتفاع', `= ٢ × ${fmt(base)} + ${fmt(n * d.a)} × ${fmt(d.h)}`, `≈ ${fmt(value)}${u}`]; }
  } else if (k === 'square_pyramid' || k === 'triangular_pyramid') {
    const n = k === 'square_pyramid' ? 4 : 3;
    const base = n === 4 ? d.a ** 2 : (Math.sqrt(3) / 4) * d.a ** 2;
    const apothem = n === 4 ? d.a / 2 : d.a / (2 * Math.sqrt(3));
    const slant = Math.hypot(d.h, apothem);
    if (what === 'volume') { value = (base * d.h) / 3; lines = ['الحجم = ⅓ × مساحة القاعدة × الارتفاع', `= ⅓ × ${fmt(base)} × ${fmt(d.h)}`, `≈ ${fmt(value)}${u}`]; }
    else { value = base + (n * d.a * slant) / 2; lines = ['الارتفاع الجانبي = √(ح² + ' + (n === 4 ? '(ل÷٢)²' : '(ل÷(٢√٣))²') + `) ≈ ${fmt(slant)}`, `المساحة الكلية = القاعدة + ½ × المحيط × الارتفاع الجانبي`, `= ${fmt(base)} + ½ × ${fmt(n * d.a)} × ${fmt(slant)}`, `≈ ${fmt(value)}${u}`]; }
  } else if (k === 'cylinder') {
    if (what === 'volume') { value = Math.PI * d.r ** 2 * d.h; lines = [`الحجم = ${PI} × نق² × ع`, `= ${PI} × ${fmt(d.r)}² × ${fmt(d.h)}`, `= ${fmt(d.r ** 2 * d.h)}${PI} ≈ ${fmt(value)}${u}`]; }
    else { value = 2 * Math.PI * d.r ** 2 + 2 * Math.PI * d.r * d.h; lines = [`المساحة الكلية = ٢${PI}نق² + ٢${PI}نق × ع`, `= ${fmt(2 * d.r ** 2)}${PI} + ${fmt(2 * d.r * d.h)}${PI}`, `= ${fmt(2 * d.r ** 2 + 2 * d.r * d.h)}${PI} ≈ ${fmt(value)}${u}`]; }
  } else if (k === 'cone') {
    const l = Math.hypot(d.r, d.h);
    if (what === 'volume') { value = (Math.PI * d.r ** 2 * d.h) / 3; lines = [`الحجم = ⅓ × ${PI} × نق² × ع`, `= ⅓ × ${PI} × ${fmt(d.r)}² × ${fmt(d.h)}`, `≈ ${fmt(value)}${u}`]; }
    else { value = Math.PI * d.r ** 2 + Math.PI * d.r * l; lines = [`الراسم = √(نق² + ع²) ≈ ${fmt(l)}`, `المساحة الكلية = ${PI}نق² + ${PI}نق × الراسم`, `= ${fmt(d.r ** 2)}${PI} + ${fmt(d.r * l)}${PI}`, `≈ ${fmt(value)}${u}`]; }
  } else {
    if (what === 'volume') { value = (4 / 3) * Math.PI * d.r ** 3; lines = [`الحجم = ⁴⁄₃ × ${PI} × نق³`, `= ⁴⁄₃ × ${PI} × ${fmt(d.r)}³`, `≈ ${fmt(value)}${u}`]; }
    else { value = 4 * Math.PI * d.r ** 2; lines = [`المساحة = ٤ × ${PI} × نق²`, `= ٤ × ${PI} × ${fmt(d.r)}²`, `≈ ${fmt(value)}${u}`]; }
  }
  return { what, value: r2(value), lines };
}

/** Faces, edges and vertices (Euler: V − E + F = 2), for «كم وجه؟». */
export function counts(solid) {
  if (solid.round) return null;
  return { faces: solid.faces.length, edges: solid.edges.length, vertices: solid.v.length };
}

/** A smooth start and stop for every animation. */
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
