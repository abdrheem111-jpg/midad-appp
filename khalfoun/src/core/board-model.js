// The lesson board: where things go on the class screen. Every thing on it (the question card,
// the steps, the answer box, a graph, a drawing, a recalled answer, the results rail) is an
// object with a rectangle the teacher can move, resize, pin or hide — by voice or in move mode.
// Pure state: rectangles are fractions of the screen (0–1), so one layout fits 1366×768 and
// 1920×1080 alike. Arabic reads from the right, so the question sits on the right.

export const KINDS = ['question', 'steps', 'answer', 'graph', 'drawing', 'recall', 'rail', 'solid', 'plane', 'live'];
export const LAYOUT_NAMES = ['free', 'full', 'split', 'three', 'focus'];
/** Arabic names, for the move-mode frames and Khalfoun's replies. */
export const KIND_NAMES = { question: 'السؤال', steps: 'الخطوات', answer: 'الجواب', graph: 'الرسم البياني', drawing: 'الرسمة', recall: 'الجواب المستخدم', rail: 'سجل الحلول', solid: 'المجسم', plane: 'المستوى الإحداثي', live: 'الشرح الحي' };
export const LAYOUT_LABELS = { free: 'حر', full: 'شاشة كاملة', split: 'نصين', three: 'ثلاث أعمدة', focus: 'السؤال فوق' };

// The top tenth is the status strip (pen palette, timer, the question board's buttons); the
// bottom-left corner is Khalfoun's; the results rail lives on the left edge above him.
const TOP = 0.11; const BOTTOM = 0.84; const LEFT = 0.15; const RIGHT = 0.98;
export const RAIL = { x: 0.01, y: TOP, w: 0.13, h: 0.5 };
export const KHALFOUN_CORNER = { x: 0, y: 0.62, w: 0.14, h: 0.38 };
const H = BOTTOM - TOP;

export const ZONES = {
  full: {
    question: { x: LEFT, y: TOP, w: RIGHT - LEFT, h: 0.22 },
    steps: { x: LEFT, y: TOP + 0.23, w: RIGHT - LEFT, h: H - 0.23 },
    graph: { x: LEFT, y: TOP + 0.23, w: RIGHT - LEFT, h: H - 0.23 },
  },
  split: {
    question: { x: 0.565, y: TOP, w: RIGHT - 0.565, h: H },
    steps: { x: LEFT, y: TOP, w: 0.4, h: H },
    graph: { x: LEFT, y: TOP, w: 0.4, h: H },
  },
  three: {
    question: { x: 0.7, y: TOP, w: RIGHT - 0.7, h: H },
    steps: { x: 0.375, y: TOP, w: 0.315, h: H },
    answer: { x: LEFT, y: TOP, w: 0.215, h: 0.3 },
    graph: { x: LEFT, y: TOP + 0.31, w: 0.215, h: H - 0.31 },
  },
  focus: {
    question: { x: LEFT, y: TOP, w: RIGHT - LEFT, h: 0.2 },
    steps: { x: 0.43, y: TOP + 0.21, w: RIGHT - 0.43, h: H - 0.21 },
    answer: { x: LEFT, y: TOP + 0.21, w: 0.27, h: 0.22 },
    graph: { x: LEFT, y: TOP + 0.44, w: 0.27, h: H - 0.44 },
  },
};

const round = (v) => Math.round(v * 10000) / 10000;
const clean = (r) => ({ x: round(r.x), y: round(r.y), w: round(r.w), h: round(r.h) });
const isRect = (r) => r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0;

/** A layout's zone mirrored inside the board area (question left, steps right). */
function mirror(r) { return { ...r, x: LEFT + (RIGHT - (r.x + r.w)) }; }

/** Where a kind goes in a layout (null: no zone; it keeps its own place). */
export function zoneFor(layout, kind, mirrored = false) {
  if (kind === 'rail') return layout === 'free' ? null : { ...RAIL };
  const z = ZONES[layout]?.[kind] || (kind === 'solid' || kind === 'plane' || kind === 'live' ? ZONES[layout]?.graph : null); // the cards take the graph's place
  if (!z) return null;
  return mirrored ? mirror(z) : { ...z };
}

export function createBoard(data = {}) {
  const st = { layout: LAYOUT_NAMES.includes(data.layout) ? data.layout : 'free', mirrored: Boolean(data.mirrored), chosen: Boolean(data.chosen), cls: String(data.cls || '').slice(0, 40), objects: [], seq: Number(data.seq) || 0 };
  for (const o of Array.isArray(data.objects) ? data.objects.slice(0, 40) : []) {
    if (!o || !KINDS.includes(o.kind) || typeof o.id !== 'string') continue;
    st.objects.push({ id: o.id.slice(0, 20), kind: o.kind, rect: isRect(o.rect) ? clean(o.rect) : null, home: isRect(o.home) ? clean(o.home) : null, pinned: Boolean(o.pinned), hidden: Boolean(o.hidden), moved: Boolean(o.moved), ...(o.thumb ? { thumb: true } : {}), ...(o.auto ? { auto: true } : {}) });
  }
  return st;
}

export const serialize = (st) => ({ layout: st.layout, mirrored: st.mirrored, chosen: st.chosen, cls: st.cls, seq: st.seq, objects: st.objects.map((o) => ({ ...o })) });

export const getObject = (st, id) => st.objects.find((o) => o.id === id) || null;

/** The newest visible object of a kind (a drawing: the last one drawn). */
export function findTarget(st, kind) {
  for (let i = st.objects.length - 1; i >= 0; i -= 1) if (st.objects[i].kind === kind && !st.objects[i].hidden) return st.objects[i];
  return null;
}

/**
 * Something new on the board. `home`: where its content was laid out (fractions), or null for a
 * panel that keeps its own legacy place in the free layout. An object with the same id keeps the
 * rectangle the teacher gave it (a graph redrawn stays where he put it).
 */
export function addObject(st, { id, kind, home = null }) {
  if (!KINDS.includes(kind)) return null;
  const oid = id || `${kind[0]}${(st.seq += 1)}`;
  let o = getObject(st, oid);
  const h = isRect(home) ? clean(home) : null;
  if (o) { o.home = h || o.home; o.hidden = false; if (!o.moved && !o.pinned) o.rect = zoneFor(st.layout, kind, st.mirrored) || o.home; return o; }
  o = { id: oid, kind, rect: zoneFor(st.layout, kind, st.mirrored) || h, home: h, pinned: false, hidden: false, moved: false };
  st.objects.push(o);
  return o;
}

export function removeObject(st, id) {
  const i = st.objects.findIndex((o) => o.id === id);
  if (i >= 0) st.objects.splice(i, 1);
  return i >= 0;
}

/** «نصين» / «ثلاث أعمدة»: every object that is not pinned goes to its zone (or back home). */
export function setLayout(st, name, { mirrored = false } = {}) {
  if (!LAYOUT_NAMES.includes(name)) return false;
  st.layout = name;
  st.mirrored = Boolean(mirrored) && name !== 'free';
  st.chosen = true;
  for (const o of st.objects) {
    if (o.pinned) continue;
    o.moved = false;
    if (o.thumb) o.thumb = false;
    if (o.auto) o.auto = false; // a layout places everything itself
    o.rect = zoneFor(name, o.kind, st.mirrored) || o.home;
  }
  return true;
}

export function clampRect(r) {
  const w = Math.max(0.06, Math.min(1, r.w)); const h = Math.max(0.05, Math.min(1, r.h));
  return clean({ x: Math.max(0, Math.min(1 - w, r.x)), y: Math.max(0, Math.min(1 - h, r.y)), w, h });
}

/** A rectangle dropped near a zone of the layout snaps into it. */
export function snapRect(r, layout, mirrored = false, near = 0.04) {
  for (const kind of ['question', 'steps', 'answer', 'graph']) {
    const z = zoneFor(layout, kind, mirrored);
    if (z && Math.abs(z.x - r.x) < near && Math.abs(z.y - r.y) < near && Math.abs(z.w - r.w) < near * 2 && Math.abs(z.h - r.h) < near * 2) return { ...z };
  }
  return r;
}

export const overlaps = (a, b) => Boolean(a && b) && a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;
const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** The teacher dragged it (or said where): the rectangle is his now. */
export function moveTo(st, id, rect, { snap = true } = {}) {
  const o = getObject(st, id);
  if (!o || !isRect(rect)) return null;
  const r = clampRect(snap ? snapRect(rect, st.layout, st.mirrored) : rect);
  o.rect = r; o.moved = true;
  if (o.thumb) o.thumb = false; // where the teacher puts it, it is his size again
  if (o.auto) o.auto = false;
  return o;
}

export function nudge(st, id, dx, dy) {
  const o = getObject(st, id);
  if (!o?.rect) return null;
  return moveTo(st, id, { ...o.rect, x: o.rect.x + dx, y: o.rect.y + dy }, { snap: false });
}

const DIRS = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1], center: [0, 0] };

/**
 * «حرّك الخطوات يمين»: if another object sits that way, the two swap places (that is what a
 * teacher means in a layout); otherwise it slides a step that way.
 */
export function moveDir(st, id, dir) {
  const o = getObject(st, id);
  if (!o?.rect || !DIRS[dir]) return null;
  if (dir === 'center') return moveTo(st, id, { ...o.rect, x: 0.5 - o.rect.w / 2, y: 0.47 - o.rect.h / 2 }, { snap: false });
  const [dx, dy] = DIRS[dir];
  const c = center(o.rect);
  let best = null; let bestD = Infinity;
  for (const p of st.objects) {
    if (p === o || p.hidden || !p.rect || p.kind === 'rail' || p.kind === 'recall' || p.pinned) continue;
    const q = center(p.rect);
    const along = (q.x - c.x) * dx + (q.y - c.y) * dy;
    if (along <= 0.05) continue;
    const across = Math.abs((q.x - c.x) * dy) + Math.abs((q.y - c.y) * dx);
    if (across > along) continue; // not that way
    const d = along + across * 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    const a = o.rect; o.rect = best.rect; best.rect = a;
    o.moved = true; best.moved = true;
    return o;
  }
  return moveTo(st, id, { ...o.rect, x: o.rect.x + dx * 0.12, y: o.rect.y + dy * 0.12 }, { snap: false });
}

/** «كبّر الجواب» / «صغّر الخطوات»: about its centre. */
export function resize(st, id, factor) {
  const o = getObject(st, id);
  if (!o?.rect || !(factor > 0)) return null;
  const c = center(o.rect);
  const w = Math.max(0.1, Math.min(0.95, o.rect.w * factor)); const h = Math.max(0.08, Math.min(0.9, o.rect.h * factor));
  return moveTo(st, id, { x: c.x - w / 2, y: c.y - h / 2, w, h }, { snap: false });
}

export function setFlag(st, id, flag, on) {
  const o = getObject(st, id);
  if (!o || !['pinned', 'hidden'].includes(flag)) return null;
  o[flag] = Boolean(on);
  return o;
}

/** The topmost visible object under a point (fractions). */
export function hitTest(st, x, y) {
  for (let i = st.objects.length - 1; i >= 0; i -= 1) {
    const o = st.objects[i];
    if (!o.hidden && o.rect && x >= o.rect.x && x <= o.rect.x + o.rect.w && y >= o.rect.y && y <= o.rect.y + o.rect.h) return o;
  }
  return null;
}

/**
 * How ink drawn at `home` is shown in `rect` (both fractions; W, H the screen): one even scale,
 * centred, as a canvas transform x' = ox + dx + (x − ox)·s.
 */
export const MIN_INK_SCALE = 0.35;
export function inkTransform(home, rect, W, H2) {
  if (!isRect(home) || !isRect(rect)) return null;
  const s = Math.max(MIN_INK_SCALE, Math.min(2.5, Math.min(rect.w / home.w, rect.h / home.h)));
  const hc = center(home); const rc = center(rect);
  return { ox: hc.x * W, oy: hc.y * H2, s: round(s), dx: Math.round((rc.x - hc.x) * W), dy: Math.round((rc.y - hc.y) * H2) };
}

/** A box around drawing items (overlay pixels) as fractions of the screen, with a margin. */
export function shapesBox(shapes, W, H2, pad = 16) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  const add = (x, y, rx = 0, ry = rx) => { if (!Number.isFinite(x) || !Number.isFinite(y)) return; x0 = Math.min(x0, x - rx); x1 = Math.max(x1, x + rx); y0 = Math.min(y0, y - ry); y1 = Math.max(y1, y + ry); };
  for (const s of shapes || []) {
    if (!s) continue;
    switch (s.type) {
      case 'line': add(s.x1, s.y1); add(s.x2, s.y2); break;
      case 'circle': add(s.x, s.y, s.r); break;
      case 'rect': add(s.x, s.y); add(s.x + s.w, s.y + s.h); break;
      case 'polygon': case 'curve': for (const p of s.points || []) add(p.x ?? p[0], p.y ?? p[1]); break;
      case 'angle': add(s.x, s.y, s.r || 30); break;
      case 'axes': add(s.x - (s.left || 0), s.y + (s.down || 0)); add(s.x + (s.right || 0), s.y - (s.up || 0)); break;
      case 'numberline': add(s.x1, s.y - 30); add(s.x2, s.y + 40); break;
      case 'text': case 'fraction': {
        const size = s.size || 32;
        const len = String(s.text || s.top || '').length + (s.bottom ? 0 : 0);
        add(s.x, s.y, Math.max(size, len * size * 0.32), s.type === 'fraction' ? size * 1.3 : size * 0.7);
        break;
      }
      default: add(s.x, s.y, (s.size || 20) / 2);
    }
  }
  if (!Number.isFinite(x0)) return null;
  return clampRect({ x: (x0 - pad) / W, y: (y0 - pad) / H2, w: (x1 - x0 + pad * 2) / W, h: (y1 - y0 + pad * 2) / H2 });
}

/** A fraction rectangle in pixels of a W×H screen (or picture). */
export const toPixels = (r, W, H2) => (r ? { x: Math.round(r.x * W), y: Math.round(r.y * H2), w: Math.round(r.w * W), h: Math.round(r.h * H2) } : null);

/** A box around ink items (Khalfoun's writing, shapes, sketches) as fractions of the screen. */
export function inkItemsBox(items, W, H2) {
  const shapes = [];
  for (const it of items || []) {
    if (!it) continue;
    if (it.kind === 'sketch') shapes.push(...(it.shapes || []));
    else if (it.kind === 'text') shapes.push({ type: 'text', x: it.x, y: it.y, text: it.text, size: it.size });
    else if (it.kind === 'shape') shapes.push({ type: 'circle', x: it.x, y: it.y, r: it.size / 2 });
    else if (it.kind === 'mark') shapes.push({ type: 'rect', x: it.x, y: it.y, w: it.w, h: it.h });
    else if (it.kind === 'stroke') for (const [x, y] of it.points || []) shapes.push({ type: 'point', x, y, size: it.width });
  }
  return shapesBox(shapes, W, H2);
}

// ------------------------------------------------------------------ room for a new drawing
// On the free board everything stays where it was drawn, so a new drawing (or the solution of the
// next question) used to land on the old one. A new thing keeps its place when it is free; else it
// slides to the nearest free place; when the screen is full, the older drawings shrink into a small
// «previous» column on the far side (still readable, still movable), and only the oldest beyond
// that are hidden (not deleted: «اظهر الرسمة» brings them back).

const area = (r) => (r ? r.w * r.h : 0);
function overlapArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}
const grow = (r, m) => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });
/** Two boxes really collide (a corner touching is not a collision; a small gap keeps lines apart). */
export const collides = (a, b, gap = 0.008) => overlapArea(grow(a, gap), b) > 0.06 * Math.min(area(a), area(b));
const INK_KINDS = ['drawing', 'steps', 'recall'];
export const THUMBS = 3;
const FIELD = { x: LEFT, y: TOP, w: RIGHT - LEFT, h: 0.98 - TOP };

/** The nearest place for a w×h box (fractions) that collides with none of `taken`, or null. */
export function freeSpot(want, taken, field = FIELD, step = 0.02) {
  if (want.w > field.w || want.h > field.h) return null;
  let best = null; let bestD = Infinity;
  for (let y = field.y; y <= field.y + field.h - want.h + 1e-9; y += step) {
    for (let x = field.x; x <= field.x + field.w - want.w + 1e-9; x += step) {
      const r = { x, y, w: want.w, h: want.h };
      if (taken.some((t) => collides(r, t))) continue;
      const d = (x - want.x) ** 2 + (y - want.y) ** 2 * 1.4; // moving down/up reads worse than sideways
      if (d < bestD) { bestD = d; best = r; }
    }
  }
  return best ? clean(best) : null;
}

/**
 * Makes room for object `id` on the free board. `avoid`: other boxes to keep clear (Khalfoun, the
 * question card…). Returns what happened: 'kept' | 'moved' | 'shrunk' | 'crowded'.
 */
export function settle(st, id, { avoid = [] } = {}) {
  const o = getObject(st, id);
  if (!o?.rect || st.layout !== 'free' || o.pinned) return 'kept';
  const others = () => st.objects.filter((p) => p !== o && !p.hidden && p.rect && p.kind !== 'rail');
  const takenBy = () => [...avoid, ...others().map((p) => p.rect)];
  if (!takenBy().some((t) => collides(o.rect, t))) return 'kept';
  // 1) the nearest free place, if it is not too far from where it was drawn
  const near = freeSpot(o.rect, takenBy());
  const far = (r) => Math.hypot(r.x - o.rect.x, r.y - o.rect.y) > 0.45;
  // (auto, not moved: «moved» means the teacher chose the place, and the next solution is laid out in it)
  if (near && !far(near)) { o.rect = near; o.auto = true; return 'moved'; }
  // 2) the older ink drawings shrink into the «previous» column on the side away from it
  const left = o.rect.x + o.rect.w / 2 > 0.5;
  const tw = toColumn(others().filter((p) => INK_KINDS.includes(p.kind) && !p.pinned).reverse(), left); // newest first
  if (!takenBy().some((t) => collides(o.rect, t))) return 'shrunk';
  const after = freeSpot(o.rect, takenBy());
  if (after) { o.rect = after; o.auto = true; return 'shrunk'; }
  // 3) too big for what is left: it gets the board beside the column, a little smaller
  besideColumn(o, left, tw);
  return 'crowded';
}

/** The board beside the «previous» column, the box scaled down to fit it if needed. */
function besideColumn(o, columnLeft, tw = COLUMN.w) {
  const fx = columnLeft ? LEFT + tw + 0.02 : LEFT;
  const field = { x: fx, y: TOP, w: RIGHT - LEFT - tw - 0.02, h: FIELD.h };
  const s = Math.min(1, field.w / o.rect.w, field.h / o.rect.h);
  const r = { w: o.rect.w * s, h: o.rect.h * s };
  const x = Math.max(field.x, Math.min(field.x + field.w - r.w, o.rect.x));
  const y = Math.max(field.y, Math.min(field.y + field.h - r.h, o.rect.y));
  o.rect = clean({ x, y, ...r }); o.auto = true;
}

const COLUMN = { w: 0.2, h: 0.19, gap: 0.012 };
/**
 * Older drawings, newest first, shrunk one under another on one side; what does not fit (or is
 * beyond THUMBS) hides. Never smaller than the ink can be drawn (inkTransform: 0.35).
 * @returns {number} the column's width
 */
function toColumn(list, leftSide) {
  let y = TOP + 0.03; let widest = COLUMN.w;
  list.forEach((p, i) => {
    const r = p.home || p.rect;
    const s = Math.max(MIN_INK_SCALE, Math.min(COLUMN.w / r.w, COLUMN.h / r.h, 1));
    const w = r.w * s; const h = r.h * s;
    if (i >= THUMBS || y + h > 0.98) { p.hidden = true; p.thumb = false; return; }
    p.rect = clean({ x: leftSide ? LEFT : RIGHT - w, y, w, h });
    p.auto = true; p.thumb = true;
    y += h + COLUMN.gap + 0.03; // room for its «السابق» tag
    widest = Math.max(widest, w);
  });
  return widest;
}

/**
 * «رجّع السابق» (or a tap on its tag): a small previous drawing comes back full size where it was
 * drawn, and what is in its way takes its place in the column.
 */
export function focusObject(st, id) {
  const o = getObject(st, id);
  if (!o) return null;
  o.hidden = false; o.thumb = false; o.moved = false; o.auto = false;
  o.rect = o.home || o.rect;
  if (st.layout !== 'free' || !o.rect) return o;
  const inWay = st.objects.filter((p) => p !== o && !p.hidden && p.rect && INK_KINDS.includes(p.kind) && !p.pinned && (p.thumb || collides(p.rect, o.rect)));
  const left = o.rect.x + o.rect.w / 2 > 0.5;
  const tw = toColumn(inWay.reverse(), left);
  if (inWay.some((p) => !p.hidden && collides(p.rect, o.rect))) besideColumn(o, left, tw);
  return o;
}
