// 3.20 Explaining on the page itself: Claude (or the local brain) gives steps that target screen
// state items by id — «circle q3», «underline m1 and write "المعطيات" beside it», «arrow from the
// note to the figure» — and this plans them on the real screen: the exact box of each target, a
// free margin for every small note (never over the page's own text, Khalfoun or another note),
// arrows from the note to its target, step numbers, and how long each step stays before the next.
// Pure code; the page (renderer/on-screen.js) only draws what is planned.

import { safeHex } from './safe-colors.js';
import { normalize } from './arabic.js';
import { hexOf } from './colours.js';
import { itemById, itemLabel } from './screen-state.js';
import { parseDeixis, resolveDeixis } from './deixis.js';
import { overlapRatio } from './screen-text.js';

export const ON_SCREEN_OPS = ['circle', 'highlight', 'underline', 'box', 'arrow', 'note', 'number', 'connect', 'focus'];
export const ON_SCREEN_COLORS = { red: '#E0442B', blue: '#1D70B8', green: '#1E9E5A', orange: '#F08A00', purple: '#7B4FD0', yellow: '#FFD23F' };

/** A screen state item from an id («q3»), a reference («السؤال الثالث», «الشكل»), or a few of its words. */
export function findTarget(state, spec) {
  const raw = String(spec || '').trim();
  if (!raw || !state) return null;
  const byId = itemById(state, raw);
  if (byId) return byId;
  const ref = parseDeixis(raw);
  if (ref && (ref.kind || ref.ordinal != null)) {
    const r = resolveDeixis(ref, state, { now: 0 });
    if (r?.item && r.item.id !== 'sel') return r.item;
  }
  const want = normalize(raw).split(' ').filter((w) => w.length > 1 || /\d/.test(w));
  if (!want.length) return null;
  const hits = (state.items || []).filter((i) => { const t = ` ${normalize(i.text)} `; return want.every((w) => t.includes(w)); });
  return hits.sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h)[0] || null;
}

/** How big a small note is (the page uses an 18 px font; Arabic letters ~9 px wide). */
export function noteSize(text, { font = 18, maxW = 300 } = {}) {
  const t = String(text || '').trim();
  const perLine = Math.max(8, Math.floor((maxW - 28) / (font * 0.6)));
  const lines = t.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
  const longest = Math.min(perLine, Math.max(...t.split('\n').map((l) => l.length), 1));
  return { w: Math.round(Math.min(maxW, 30 + longest * font * 0.6)), h: Math.round(14 + lines * font * 1.45) };
}

/**
 * A free place for a note near a box: beside it in the margin (left first on an Arabic page, where
 * the margin usually is), then the other side, under, over. Never off the screen; the place that
 * covers least is taken when nothing is free.
 */
export function placeNote(rect, size, obstacles = [], view = { w: 1366, h: 768 }, { rtl = true, gap = 14 } = {}) {
  const cy = rect.y + rect.h / 2 - size.h / 2;
  const cands = [
    { x: rect.x - size.w - gap, y: cy, side: 'left' },
    { x: rect.x + rect.w + gap, y: cy, side: 'right' },
    { x: rect.x + rect.w - size.w, y: rect.y + rect.h + gap, side: 'below' },
    { x: rect.x + rect.w - size.w, y: rect.y - size.h - gap, side: 'above' },
    { x: rect.x - size.w - gap, y: rect.y + rect.h + gap, side: 'below-left' },
    { x: rect.x - size.w - gap, y: rect.y - size.h - gap, side: 'above-left' },
  ];
  if (!rtl) [cands[0], cands[1]] = [cands[1], cands[0]];
  const clamp = (c) => ({ ...c, x: Math.max(6, Math.min(view.w - size.w - 6, c.x)), y: Math.max(6, Math.min(view.h - size.h - 6, c.y)), w: size.w, h: size.h });
  let best = null;
  for (const c0 of cands) {
    const c = clamp(c0);
    if (overlapRatio(c, rect) > 0.02) continue;
    const cover = obstacles.reduce((s, o) => s + overlapRatio(c, o), 0) + (c.x !== c0.x || c.y !== c0.y ? 0.15 : 0);
    if (cover < 0.02) return c;
    if (!best || cover < best.cover) best = { ...c, cover };
  }
  if (best) { const { cover, ...c } = best; void cover; return c; }
  return clamp(cands[0]);
}

/** A hand-drawn ellipse around a box (two loose turns, a little overshoot), as an SVG path. */
export function roughEllipsePath(rect, seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const cx = rect.x + rect.w / 2; const cy = rect.y + rect.h / 2;
  const rx = rect.w / 2 + 12 + rect.w * 0.04; const ry = rect.h / 2 + 10;
  const n = 22; const turn = 1.12;
  const start = -Math.PI * (0.55 + rnd() * 0.2);
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    const a = start + (i / n) * Math.PI * 2 * turn;
    const wob = 1 + (rnd() - 0.5) * 0.06 + (i / n) * 0.05;
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob]);
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2; const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`;
  }
  return d;
}

/** A slightly wavy underline under a box (RTL: drawn from right to left like a pen). */
export function underlinePath(rect, seed = 1) {
  const y = rect.y + rect.h + 5; const x0 = rect.x + rect.w + 4; const x1 = rect.x - 4;
  const k = Math.max(2, Math.round(rect.w / 60));
  let d = `M${x0.toFixed(1)},${y.toFixed(1)}`;
  for (let i = 1; i <= k; i += 1) {
    const x = x0 + ((x1 - x0) * i) / k; const xm = x0 + ((x1 - x0) * (i - 0.5)) / k;
    d += ` Q${xm.toFixed(1)},${(y + ((i + seed) % 2 ? 3 : -3)).toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d;
}

/** A curved arrow from a point to the nearest edge of a box; returns the path and its head. */
export function arrowPath(from, rect) {
  const tx = Math.max(rect.x - 4, Math.min(rect.x + rect.w + 4, from.x));
  const ty = Math.max(rect.y - 4, Math.min(rect.y + rect.h + 4, from.y));
  const inside = tx === from.x && ty === from.y;
  const to = inside ? { x: rect.x + rect.w / 2, y: rect.y - 4 } : { x: tx, y: ty };
  const dx = to.x - from.x; const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(60, len * 0.25);
  const c = { x: (from.x + to.x) / 2 - (dy / len) * bend, y: (from.y + to.y) / 2 + (dx / len) * bend };
  const ang = Math.atan2(to.y - c.y, to.x - c.x);
  const h = 14;
  const head = `M${(to.x - h * Math.cos(ang - 0.45)).toFixed(1)},${(to.y - h * Math.sin(ang - 0.45)).toFixed(1)} L${to.x.toFixed(1)},${to.y.toFixed(1)} L${(to.x - h * Math.cos(ang + 0.45)).toFixed(1)},${(to.y - h * Math.sin(ang + 0.45)).toFixed(1)}`;
  return { d: `M${from.x.toFixed(1)},${from.y.toFixed(1)} Q${c.x.toFixed(1)},${c.y.toFixed(1)} ${to.x.toFixed(1)},${to.y.toFixed(1)}`, head, to };
}

const STYLE_COLOR = { circle: 'red', underline: 'blue', box: 'green', highlight: 'yellow', arrow: 'orange', connect: 'purple', number: 'blue', note: 'blue', focus: 'yellow' };

/**
 * The steps planned on the screen.
 * @param {Array<{op: string, target?: string, to?: string, text?: string, color?: string, say?: string}>} steps
 * @param {object} state the screen state (with `ob`, overlay boxes, when field is 'ob')
 * @param {{field?: 'box'|'ob', view?: {w: number, h: number}, keepClear?: Array<{x,y,w,h}>, rewrite?: (s: string) => string}} [o]
 *   rewrite: what the page does to a note before showing it (students' names back, Arabic digits)
 * @returns {{ops: Array<object>, missing: string[]}}
 */
export function planOnScreen(steps, state, o = {}) {
  const field = o.field || 'ob';
  const view = o.view || { w: 1366, h: 768 };
  const rewrite = o.rewrite || ((s) => s);
  const B = (i) => i?.[field] || i?.box;
  const obstacles = [...(state?.items || []).filter((i) => !i.in).map(B), ...(o.keepClear || [])].filter(Boolean);
  const ops = []; const missing = [];
  let num = 0;
  for (const st of (steps || []).slice(0, 12)) {
    const op = ON_SCREEN_OPS.includes(st?.op) ? st.op : null;
    if (!op) continue;
    const item = findTarget(state, st.target);
    if (!item) { missing.push(String(st.target || '')); continue; }
    const rect = B(item);
    const color = ON_SCREEN_COLORS[st.color] ? st.color : STYLE_COLOR[op];
    const own = ON_SCREEN_COLORS[st.color] ? null : hexOf(st.color); // 5.18: any other colour he named
    // 3.31: o.safe → the colour-blind-safe hex for the same colour name (core/safe-colors.js)
    const out = { op, id: item.id, label: itemLabel(item), rect, color, hex: own || (o.safe ? safeHex(color, ON_SCREEN_COLORS[color]) : ON_SCREEN_COLORS[color]), say: String(st.say || '').slice(0, 300) };
    const text = rewrite(String(st.text || '').trim().slice(0, 140));
    if (op === 'number') { num += 1; out.num = Number(st.text) > 0 ? Number(st.text) : num; }
    else if (text) {
      const size = noteSize(text);
      out.text = text;
      // an arrow's note stands off a little, so the arrow is seen going to its target
      out.note = placeNote(rect, size, obstacles, view, { rtl: state?.rtl !== false, gap: op === 'arrow' ? 64 : 14 });
      obstacles.push(out.note);
    }
    if (op === 'connect') {
      const other = findTarget(state, st.to);
      if (!other) { missing.push(String(st.to || '')); continue; }
      const r2 = B(other);
      out.to = r2; out.toId = other.id;
      out.arrow = arrowPath({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }, r2);
    } else if (op === 'arrow') {
      const from = out.note ? { x: out.note.x + (out.note.x < rect.x ? out.note.w : 0), y: out.note.y + out.note.h / 2 } : { x: rect.x - 90, y: rect.y - 50 };
      out.arrow = arrowPath({ x: Math.max(8, Math.min(view.w - 8, from.x)), y: Math.max(8, Math.min(view.h - 8, from.y)) }, rect);
    }
    if (op === 'circle') out.path = roughEllipsePath(rect, ops.length + 1);
    if (op === 'underline') out.path = underlinePath(rect, ops.length);
    out.ms = Math.round(Math.min(7000, 1100 + (out.say.length + (out.text || '').length * 0.5) * 55));
    ops.push(out);
  }
  return { ops, missing };
}
