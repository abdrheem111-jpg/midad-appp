// Khalfoun 3.17: the explanation stage's layout engine. The scene language never gives pixels:
// each thing asks for a slot («auto», «right», «center», «near: id»…), and this pass decides where
// everything goes before anything is drawn — the OmniManim lesson (placing as its own step) and the
// board's own settle/freeSpot idea: the nearest free spot to the wanted one, nothing on top of
// anything; when the stage is full, everything gets a little smaller (one scale for all, so the
// stage stays consistent) and is placed again. Inside each container (a cycle, a timeline, a tree,
// a map…) the items have their own small layout. Right to left: the first thing starts on the
// right, a flow and a timeline read from the right, a table's first column is on the right.
//
// Pure: layoutStage(elements, order, {W, H, measure}) → {rects, F, s}. The renderer tweens from
// one beat's layout to the next, so a stage that re-arranges itself moves smoothly.

import { CONTAINERS, dirOf } from './stage-script.js';
import { layout as mathLayout, parseDisplay } from './math-layout.js';

/** How big a line of maths really is once typeset (a fraction is twice as tall), or null when it is not maths. */
function mathSize(text, size) { try { const p = parseDisplay(text); if (!p.ok) return null; const b = mathLayout(p.tree, { size: 100, dir: 'rtl', digits: 'arabic' }); const k = size / 100; return { w: b.w * k, h: (b.asc + b.desc) * k }; } catch { return null; } }
import { projection } from './stage-maps.js';
import { figureSize, figureGeo } from './stage-figures.js';

/** A rough text width when no canvas is at hand (tests): Arabic and Latin letters ≈ 0.52 em. */
export const roughMeasure = (text, px) => Array.from(String(text || '')).length * px * 0.52;

/** Lines of text that fit a width (breaks at spaces; a long word stays whole). */
export function wrapLines(text, px, maxW, measure = roughMeasure, maxLines = 4) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && measure(next, px) > maxW) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const keep = lines.slice(0, maxLines); keep[maxLines - 1] = `${keep[maxLines - 1]}…`; return keep; }
  return lines;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const overlap = (a, b, gap) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const center = (r) => [r.x + r.w / 2, r.y + r.h / 2];

/** The natural size of a top-level thing at base font F (px), its items counted. */
function sizeOf(e, items, F, field, m) {
  const fw = field.w; const fh = field.h;
  const head = e.title ? 1.7 * F : 0;
  switch (e.type) {
    case 'label': {
      const fs = { s: 0.85, m: 1.1, l: 1.55 }[e.size || 'm'] * F;
      const lines = wrapLines(e.text, fs, fw * 0.55, m);
      return { w: Math.max(...lines.map((l) => m(l, fs))) + F, h: lines.length * fs * 1.4 + 0.6 * F };
    }
    case 'card': {
      const tw = m(e.text || '', F * 1.05);
      const w = clamp(Math.max(tw, Math.min(m(e.sub || '', 0.75 * F), 11 * F)) + 1.8 * F, 6 * F, Math.min(fw * 0.34, 15 * F));
      const sub = e.sub ? wrapLines(e.sub, 0.75 * F, w - 1.4 * F, m, 3).length : 0;
      const title = e.text ? wrapLines(e.text, 1.05 * F, w - 1.2 * F, m, 2).length : 0;
      return { w, h: (e.icon ? 2.2 * F : 0) + title * 1.4 * F + sub * 1.1 * F + 1.1 * F };
    }
    case 'icon': return { w: Math.max(3.4 * F, (e.text ? m(e.text, 0.85 * F) : 0) + F), h: 3 * F + (e.text ? 1.3 * F : 0) };
    case 'math': { const b = mathSize(e.text, 1.25 * F); return b ? { w: Math.max(5 * F, b.w + 1.8 * F), h: Math.max(2.8 * F, b.h + 1.1 * F) } : { w: Math.max(5 * F, m(e.text, 1.25 * F) * 1.15 + 1.6 * F), h: 2.8 * F }; }
    case 'note': {
      const lines = wrapLines(e.text, 0.9 * F, Math.min(fw * 0.26, 12 * F), m, 4);
      return { w: Math.min(fw * 0.26, 12 * F) + 1.4 * F, h: lines.length * 1.3 * F + 1.6 * F };
    }
    case 'list': {
      const tw = Math.max(0, ...items.map((it) => m(it.text, 0.95 * F) + (it.icon ? 2 * F : 0)));
      return { w: clamp(tw + 3 * F, fw * 0.28, Math.min(fw * 0.5, 20 * F)), h: head + Math.max(items.length, 3) * 1.9 * F + 0.6 * F };
    }
    case 'flow': return { w: fw * 0.92, h: head + 5.6 * F };
    case 'cycle': { const h = Math.min(fh * 0.98, 15 * F); return { w: Math.min(fw * 0.62, h * 1.45), h }; }
    case 'timeline': return { w: fw * 0.95, h: head + 10.4 * F };
    case 'tree': {
      const depth = treeDepth(items);
      const leaves = Math.max(1, treeLeaves(items));
      return { w: clamp(leaves * 8.5 * F, fw * 0.5, fw * 0.92), h: head + Math.max(depth, 3) * 3.4 * F + 0.4 * F };
    }
    case 'table': {
      const n = e.cols.length;
      const widest = Math.max(...e.cols.map((c) => m(c, 0.9 * F)), ...items.flatMap((r) => r.cells.map((c) => m(c || '', 0.85 * F))));
      return { w: clamp(n * (widest + 1.6 * F), fw * 0.4, fw * 0.9), h: head + (Math.max(items.length, 2) + 1) * 2 * F + 0.4 * F };
    }
    case 'compare': {
      const sides = ['a', 'b'].map((s) => items.filter((p) => p.side === s).length);
      return { w: Math.min(fw * 0.78, 34 * F), h: head + 2.6 * F + Math.max(...sides, 3) * 2.1 * F };
    }
    case 'bars': return { w: clamp(Math.max(items.length, 4) * 4.6 * F, fw * 0.36, fw * 0.8), h: head + Math.min(fh * 0.9, 12 * F) };
    case 'numberline': return { w: fw * 0.86, h: 5.6 * F };
    case 'map': {
      if (e.region === 'world') { const w = Math.min(fw * 0.9, 36 * F); return { w, h: head + w * 0.48 }; }
      const h = Math.min(fh, 19 * F); return { w: Math.min(fw, (h - head) * 0.8 + 14 * F), h };
    }
    case 'layers': {
      if (e.style === 'bands') return { w: Math.min(fw * 0.62, 26 * F), h: head + Math.max(items.length, 4) * 2.3 * F };
      const h = Math.min(fh * 0.98, 15 * F); return { w: Math.min(fw * 0.9, h * 1.95), h };
    }
    case 'sentence': {
      const cols = sentenceCols(items, F, m);
      return { w: clamp(cols.reduce((n, c) => n + c, 0) + 2 * F, fw * 0.45, fw * 0.96), h: head + 6.6 * F };
    }
    case 'figure': { const z = figureSize(e, F, field, head); return { w: Math.min(Math.max(z.w, e.title ? m(e.title, 0.95 * F) + 0.8 * F : 0), Math.max(z.w, fw * 0.5)), h: z.h }; }
    default: return { w: 6 * F, h: 3 * F };
  }
}

function sentenceCols(items, F, m, fs = 1.7 * F) {
  return items.map((w) => Math.max(m(w.text, fs) + 1.3 * F, w.tag ? Math.min(m(w.tag, 0.72 * F) / 2 + 1.2 * F, 9.5 * F) : 0, 3 * F));
}

// ---- trees: depth and leaves (a node whose parent is unknown is a root)
function treeKids(items) {
  const ids = new Set(items.map((n) => n.id));
  const kids = new Map(items.map((n) => [n.id, []]));
  const roots = [];
  for (const n of items) { if (n.parent && ids.has(n.parent) && n.parent !== n.id) kids.get(n.parent).push(n.id); else roots.push(n.id); }
  return { kids, roots };
}
function treeDepth(items) {
  if (!items.length) return 1;
  const { kids, roots } = treeKids(items);
  const d = (id, seen) => (seen.has(id) ? 0 : 1 + Math.max(0, ...kids.get(id).map((k) => d(k, new Set([...seen, id])))));
  return Math.max(...roots.map((r) => d(r, new Set())));
}
function treeLeaves(items) {
  const { kids } = treeKids(items);
  return items.filter((n) => !kids.get(n.id).length).length;
}

/** Where a slot wants a box of size w × h in the field. */
function wanted(slot, w, h, f, near, gap) {
  const L = f.x; const R = f.x + f.w - w; const T = f.y; const B = f.y + f.h - h; const CX = f.x + (f.w - w) / 2; const CY = f.y + (f.h - h) / 2;
  if (near) return { x: near.x - w - gap, y: near.y }; // beside it, in reading order (to its left)
  switch (slot) {
    case 'top': return { x: CX, y: T };
    case 'bottom': return { x: CX, y: B };
    case 'center': return { x: CX, y: CY };
    case 'right': return { x: R, y: CY };
    case 'left': return { x: L, y: CY };
    case 'top-right': return { x: R, y: T };
    case 'top-left': return { x: L, y: T };
    case 'bottom-right': return { x: R, y: B };
    case 'bottom-left': return { x: L, y: B };
    default: return { x: R, y: T }; // auto: reading order, from the top right
  }
}

/** The nearest free place to `want` (board-model's freeSpot, strict: nothing touches). */
export function freePlace(want, w, h, taken, field, gap, step) {
  if (w > field.w + 0.5 || h > field.h + 0.5) return null;
  let best = null; let bestD = Infinity;
  const x1 = field.x + field.w - w; const y1 = field.y + field.h - h;
  const xs = []; for (let x = field.x; x <= x1 + 0.01; x += step) xs.push(x); xs.push(x1, clamp(want.x, field.x, x1));
  const ys = []; for (let y = field.y; y <= y1 + 0.01; y += step) ys.push(y); ys.push(y1, clamp(want.y, field.y, y1));
  for (const y of ys) {
    for (const x of xs) {
      const r = { x, y, w, h };
      if (taken.some((t) => overlap(r, t, gap))) continue;
      const d = (x - want.x) ** 2 + (y - want.y) ** 2 * 1.4;
      if (d < bestD) { bestD = d; best = r; }
    }
  }
  return best;
}

/**
 * Lays out the stage. elements: Map id → element; order: the visible ids.
 * @param {{W: number, H: number, measure?: (text: string, px: number) => number}} o
 * @returns {{rects: Map<string, object>, F: number, s: number, field: object, crowded: boolean}}
 */
export function layoutStage(elements, order, { W, H, measure = roughMeasure } = {}) {
  const vis = order.map((id) => (elements instanceof Map ? elements.get(id) : elements?.[id])).filter(Boolean);
  const itemsOf = (id) => vis.filter((x) => x.in === id);
  const tops = vis.filter((e) => !e.in && e.type !== 'arrow');
  const pad = Math.min(W, H) * 0.035;
  let s = 1; let rects; let crowded = false; let F; let field;
  for (let tries = 0; tries < 9; tries += 1) {
    F = Math.min(H * 0.047, W * 0.027) * s;
    rects = new Map();
    const title = tops.find((e) => e.type === 'title');
    let fy = pad;
    if (title) {
      const fs = 1.35 * F;
      rects.set(title.id, { x: pad, y: pad * 0.7, w: W - 2 * pad, h: fs * 1.75 });
      fy = pad * 0.7 + fs * 1.75 + 0.5 * F;
    }
    field = { x: pad, y: fy, w: W - 2 * pad, h: H - fy - pad };
    const taken = [];
    let ok = true; let prev = null;
    for (const e of tops) {
      if (e.type === 'title') continue;
      const sz = sizeOf(e, itemsOf(e.id), F, field, measure);
      const w = Math.min(sz.w, field.w); const h = Math.min(sz.h, field.h);
      let want = wanted(e.at, w, h, field, e.near ? rects.get(e.near) : null, 0.9 * F);
      // «auto» follows reading order: to the left of the last one, then a new row from the right
      if (e.at === 'auto' && !e.near && prev) want = prev.x - w - 0.7 * F >= field.x - 0.5 ? { x: prev.x - w - 0.7 * F, y: prev.y } : { x: field.x + field.w - w, y: prev.y + prev.h + 0.7 * F };
      const r = freePlace(want, w, h, taken, field, 0.7 * F, Math.max(6, Math.min(W, H) * 0.018));
      if (!r) { ok = false; break; }
      rects.set(e.id, r); taken.push(r);
      if (e.at === 'auto') prev = r;
    }
    if (ok) break;
    if (tries === 8) {
      // still too full at the smallest size: the last things sit where they asked (overlapping a little)
      crowded = true;
      for (const e of tops) {
        if (rects.has(e.id) || e.type === 'title') continue;
        const sz = sizeOf(e, itemsOf(e.id), F, field, measure);
        const w = Math.min(sz.w, field.w); const h = Math.min(sz.h, field.h);
        rects.set(e.id, { ...wanted(e.at, w, h, field, null, F), w, h });
      }
      break;
    }
    s *= 0.88;
  }
  // a stage of only «auto» things is centred as a group (no lonely card in the top-right corner)
  const placed = tops.filter((e) => e.type !== 'title' && rects.has(e.id));
  if (placed.length && placed.every((e) => e.at === 'auto')) {
    const bx0 = Math.min(...placed.map((e) => rects.get(e.id).x)); const bx1 = Math.max(...placed.map((e) => rects.get(e.id).x + rects.get(e.id).w));
    const by0 = Math.min(...placed.map((e) => rects.get(e.id).y)); const by1 = Math.max(...placed.map((e) => rects.get(e.id).y + rects.get(e.id).h));
    const dx = field.x + (field.w - (bx1 - bx0)) / 2 - bx0; const dy = field.y + (field.h - (by1 - by0)) / 2 - by0;
    for (const e of placed) { const r = rects.get(e.id); rects.set(e.id, { ...r, x: r.x + dx, y: r.y + dy }); }
  }
  // inside the containers
  for (const e of tops) {
    if (!CONTAINERS[e.type] || !rects.has(e.id)) continue;
    inner(e, rects.get(e.id), itemsOf(e.id), F, measure, rects);
  }
  // arrows between any two things laid out
  for (const e of vis) {
    if (e.type !== 'arrow') continue;
    const a = rects.get(e.from); const b = rects.get(e.to);
    if (!a || !b) continue;
    const [ax, ay] = center(a); const [bx, by] = center(b);
    const p = edgePoint(a, bx, by, 0.25 * F); const q = edgePoint(b, ax, ay, 0.35 * F);
    rects.set(e.id, { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(q[0] - p[0]) || 1, h: Math.abs(q[1] - p[1]) || 1, line: [p[0], p[1], q[0], q[1]] });
  }
  return { rects, F, s, field, crowded };
}

/** Where the line from a box's centre towards (tx, ty) leaves the box (plus a small gap). */
export function edgePoint(r, tx, ty, gap = 0) {
  const [cx, cy] = center(r);
  const dx = tx - cx; const dy = ty - cy;
  if (!dx && !dy) return [cx, cy];
  const kx = dx ? (r.w / 2) / Math.abs(dx) : Infinity; const ky = dy ? (r.h / 2) / Math.abs(dy) : Infinity;
  const k = Math.min(kx, ky);
  const len = Math.hypot(dx, dy);
  return [cx + dx * k + (dx / len) * gap, cy + dy * k + (dy / len) * gap];
}

/** The items' places inside a container (each item's rect, with the extra geometry its drawing needs). */
function inner(e, r, items, F, m, rects) {
  const head = e.title ? 1.7 * F : 0;
  const top = r.y + head;
  const H = r.h - head;
  const set = (it, box) => rects.set(it.id, box);
  switch (e.type) {
    case 'list': {
      const rowH = Math.min(1.9 * F, H / Math.max(items.length, 1));
      items.forEach((it, i) => set(it, { x: r.x + 0.4 * F, y: top + 0.3 * F + i * rowH, w: r.w - 0.8 * F, h: rowH * 0.88 }));
      break;
    }
    case 'flow': {
      const n = Math.max(items.length, e.slots || 3); const cw = r.w / n; const gap = Math.min(2.2 * F, cw * 0.28);
      items.forEach((it, i) => set(it, { x: r.x + r.w - (i + 1) * cw + gap / 2, y: top + 0.5 * F, w: cw - gap, h: H - 1 * F }));
      break;
    }
    case 'cycle': {
      const n = Math.max(items.length, e.slots || 3);
      const iw = Math.min(r.w * 0.4, 10 * F); const ih = 3.5 * F;
      const cx = r.x + r.w / 2; const cy = top + H / 2;
      const rx = Math.max(F, r.w / 2 - iw / 2); const ry = Math.max(F, H / 2 - ih / 2);
      items.forEach((it, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; // from the top, clockwise
        const x = cx + rx * Math.cos(a); const y = cy + ry * Math.sin(a);
        set(it, { x: x - iw / 2, y: y - ih / 2, w: iw, h: ih, a, ring: { cx, cy, rx, ry, n, i } });
      });
      rects.set(`${e.id}:ring`, { cx, cy, rx, ry, n });
      break;
    }
    case 'timeline': {
      // the dots sit on an inset span, so the end labels never need pushing in (and never ride over
      // their neighbours); labels on one side are two dots apart.
      const n = Math.max(items.length, e.slots || 4); const ly = top + H / 2;
      const lw = Math.max(3 * F, Math.min(11 * F, (2 * r.w - 0.6 * F * (n - 1)) / (n + 1)));
      const sp = n > 1 ? (r.w - lw) / (n - 1) : 0;
      const lh = Math.max(2.4 * F, Math.min(4.2 * F, H / 2 - 1.1 * F));
      rects.set(`${e.id}:line`, { x0: r.x + r.w - 0.2 * F, x1: r.x + 0.2 * F, y: ly, n });
      items.forEach((it, i) => {
        const x = n > 1 ? r.x + r.w - lw / 2 - i * sp : r.x + r.w / 2; const up = i % 2 === 0;
        set(it, { x: x - lw / 2, y: up ? ly - 0.9 * F - lh : ly + 0.9 * F, w: lw, h: lh, dot: [x, ly], up });
      });
      break;
    }
    case 'tree': {
      const { kids, roots } = treeKids(items);
      const byId = new Map(items.map((n) => [n.id, n]));
      const depth = Math.max(treeDepth(items), 1);
      const levelH = H / Math.max(depth, 2);
      const leaves = [];
      const walk = (id, d, seen) => { if (seen.has(id)) return; seen.add(id); const k = kids.get(id); if (!k.length) leaves.push(id); k.forEach((c) => walk(c, d + 1, seen)); };
      const seen = new Set(); roots.forEach((id) => walk(id, 0, seen));
      const slot = r.w / Math.max(leaves.length, 1);
      const pos = new Map();
      leaves.forEach((id, i) => pos.set(id, r.x + r.w - (i + 0.5) * slot)); // first leaf on the right
      const xOf = (id, guard = 0) => { if (pos.has(id)) return pos.get(id); if (guard > 50) return r.x + r.w / 2; const k = kids.get(id); const v = k.reduce((n, c) => n + xOf(c, guard + 1), 0) / k.length; pos.set(id, v); return v; };
      const dOf = new Map(); const setD = (id, d) => { if (dOf.has(id)) return; dOf.set(id, d); kids.get(id).forEach((c) => setD(c, d + 1)); }; roots.forEach((id) => setD(id, 0));
      for (const n of items) {
        const x = xOf(n.id); const d = dOf.get(n.id) ?? 0;
        const w = clamp(Math.max(m(n.text, F * 1.05), n.sub ? Math.min(m(n.sub, 0.72 * F), 9 * F) : 0) + 1.6 * F, 4 * F, Math.max(4 * F, Math.min(slot * (kids.get(n.id).length || 1) * 0.94, 13 * F)));
        const h = n.sub ? 3 * F : 2.2 * F;
        const y = top + d * levelH + (levelH - h) / 2;
        set(n, { x: clamp(x - w / 2, r.x, r.x + r.w - w), y, w, h, parent: n.parent && byId.has(n.parent) ? n.parent : null });
      }
      break;
    }
    case 'table': {
      const hr = e.grid ? 0 : 1; const rowH = Math.min((e.grid ? 2.6 : 2) * F, H / (items.length + hr));
      rects.set(`${e.id}:head`, { x: r.x, y: top, w: r.w, h: rowH * hr, cols: e.cols.length });
      items.forEach((it, i) => set(it, { x: r.x, y: top + (i + hr) * rowH, w: r.w, h: rowH, cols: e.cols.length }));
      break;
    }
    case 'compare': {
      const colW = (r.w - 1.2 * F) / 2; const hh = 2.4 * F;
      rects.set(`${e.id}:a`, { x: r.x + r.w - colW, y: top, w: colW, h: hh });
      rects.set(`${e.id}:b`, { x: r.x, y: top, w: colW, h: hh });
      const counts = { a: 0, b: 0 };
      const rowH = Math.min(2.1 * F, (H - hh - 0.3 * F) / Math.max(1, ...['a', 'b'].map((s) => items.filter((p) => p.side === s).length)));
      for (const it of items) {
        const i = counts[it.side]++;
        set(it, { x: it.side === 'a' ? r.x + r.w - colW : r.x, y: top + hh + 0.3 * F + i * rowH, w: colW, h: rowH * 0.88 });
      }
      break;
    }
    case 'bars': {
      const n = Math.max(items.length, 4); const cw = r.w / n;
      const base = r.y + r.h - 2.2 * F; const plotTop = top + 1.4 * F;
      const max = e.max || Math.max(1, ...items.map((b) => b.value)) * 1.12;
      rects.set(`${e.id}:axis`, { x0: r.x, x1: r.x + r.w, base, top: plotTop, max });
      items.forEach((it, i) => {
        const h = Math.max(2, ((base - plotTop) * it.value) / max);
        set(it, { x: r.x + r.w - (i + 1) * cw + cw * 0.18, y: base - h, w: cw * 0.64, h, base });
      });
      break;
    }
    case 'numberline': {
      const x0 = r.x + 1.6 * F; const x1 = r.x + r.w - 1.6 * F; const y = r.y + r.h * 0.6;
      rects.set(`${e.id}:line`, { x0, x1, y, min: e.min, max: e.max, step: e.step });
      for (const it of items) {
        const v = clamp(it.at, e.min, e.max);
        const x = x0 + ((v - e.min) / (e.max - e.min)) * (x1 - x0);
        set(it, { x: x - 1.6 * F, y: y - 3.4 * F, w: 3.2 * F, h: 3.8 * F, tip: [x, y] });
      }
      break;
    }
    case 'map': {
      const inset = { x: r.x + 0.4 * F, y: top + 0.2 * F, w: r.w - 0.8 * F, h: H - 0.4 * F };
      const P = projection(e.region, inset);
      rects.set(`${e.id}:proj`, { x: P.x, y: P.y, w: P.w, h: P.h, region: e.region });
      const labels = [];
      const fs = 0.72 * F;
      const pins = items.map((p) => P.at(p.lon, p.lat)).map(([x, y]) => ({ x: x - 0.45 * F, y: y - 1.9 * F, w: 0.9 * F, h: 1.9 * F }));
      const midX = P.x + P.w / 2;
      for (const it of items) {
        const [px, py] = P.at(it.lon, it.lat);
        const lw = m(it.text, fs) + 0.9 * F; const lh = 1.35 * F;
        // the label beside its pin, outward from the map's middle first; further out with a leader line when it is crowded
        const out = px < midX ? -1 : 1;
        const cand = [];
        for (const side of [out, -out]) {
          for (const dx of [0.7 * F, 2.4 * F, 4.2 * F, 6 * F]) {
            for (const dy of [0, -1.15, 1.15, -2.3, 2.3]) cand.push([side > 0 ? px + dx : px - dx - lw, py - lh / 2 - 0.6 * F + dy * lh, dx]);
          }
        }
        let best = cand[0]; let bestBad = Infinity;
        for (const c of cand) {
          const [lx, ly, dx] = c;
          const box = { x: lx, y: ly, w: lw, h: lh };
          const off = (lx < r.x ? r.x - lx : 0) + (lx + lw > r.x + r.w ? lx + lw - r.x - r.w : 0) + (ly < r.y + head ? r.y + head - ly : 0) + (ly + lh > r.y + r.h ? ly + lh - r.y - r.h : 0);
          const bad = labels.filter((b) => overlap(box, b, 3)).length * 100 + pins.filter((b) => overlap(box, b, 1)).length * 30 + off * 10 + dx / F + Math.abs(ly + lh / 2 - py) / F;
          if (bad < bestBad) { bestBad = bad; best = c; }
        }
        const label = { x: best[0], y: best[1], w: lw, h: lh, lead: best[2] > 1 * F, fs };
        labels.push(label);
        set(it, { x: px - 0.9 * F, y: py - 2.4 * F, w: 1.8 * F, h: 2.6 * F, tip: [px, py], label });
      }
      break;
    }
    case 'layers': {
      if (e.style === 'bands') {
        const bh = H / Math.max(items.length, 4);
        items.forEach((it, i) => set(it, { x: r.x, y: top + i * bh, w: r.w, h: bh * 0.94 }));
        break;
      }
      const n = Math.max(items.length, e.slots || 3);
      const R = Math.min(H / 2 - 0.3 * F, r.w * 0.27);
      const cx = r.x + r.w - R - 0.3 * F; const cy = top + H / 2;
      rects.set(`${e.id}:rings`, { cx, cy, R, n });
      const lw = Math.max(5 * F, r.w - 2 * R - 3.2 * F);
      const lh = Math.min(2.9 * F, H / n);
      items.forEach((it, i) => {
        const r0 = R * (1 - i / n); const r1 = R * (1 - (i + 1) / n);
        const rm = (r0 + Math.max(r1, 0)) / 2;
        const ly = top + (H - n * lh) / 2 + i * lh;
        // the leader line ends on this layer's band, on the side facing the labels
        const ty = clamp(ly + lh / 2, cy - rm * 0.95, cy + rm * 0.95);
        const tx = cx - Math.sqrt(Math.max(0, rm * rm - (ty - cy) ** 2));
        set(it, { x: r.x, y: ly, w: lw, h: lh * 0.92, anchor: [tx, ty], r0, r1: Math.max(0, r1) });
      });
      break;
    }
    case 'sentence': {
      let fs = 1.7 * F;
      let cols = sentenceCols(items, F, m, fs);
      const total = cols.reduce((n, c) => n + c, 0);
      if (total > r.w - F) { const k = (r.w - F) / total; fs *= Math.max(0.6, k); cols = cols.map((c) => c * k); }
      const sum = cols.reduce((n, c) => n + c, 0);
      let x = r.x + r.w - (r.w - sum) / 2; // centred, first word on the right
      items.forEach((it, i) => {
        const w = cols[i]; x -= w;
        set(it, { x, y: top + 0.4 * F, w, h: 2.6 * F, fs, tagBox: { x: x + 0.15 * F, y: top + 3.6 * F, w: w - 0.3 * F, h: H - 3.8 * F } });
      });
      break;
    }
    case 'figure': {
      const { geo, parts } = figureGeo(e, items, { x: r.x, y: top, w: r.w, h: H }, F, m);
      rects.set(`${e.id}:geo`, geo);
      rects.set(e.id, { ...r, base: { ...r }, shape: geo.shape }); // the painter glides from one shape box to the next
      for (const it of items) set(it, parts.get(it.id));
      break;
    }
    default: break;
  }
}

export { dirOf };
