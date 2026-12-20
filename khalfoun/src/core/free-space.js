// 4.5 «اكتب الجواب جنب السؤال»: where an answer goes ON the screen when the teacher did not point.
// The screen state (core/screen-state.js) gives the boxes of everything written on the page; this
// finds an empty place of the right size near the question (left of it first on an Arabic page,
// where the margin usually is, then under it, then right, then above), never over the page's own
// text, Khalfoun's drawings or Khalfoun himself. When nothing fits, the writing gets smaller (down
// to about half) before it is allowed to cover anything, and then it covers as little as possible.
// A second answer to the same question goes straight under the first one, like a teacher who keeps
// writing down the board. Pure code: the tool (main/brain/tools.js) reads the screen and writes.

import { findTarget } from './on-screen-plan.js';

/** About how big a written block is, in picture pixels (Arabic letters ~0.55 of the height wide). */
export function textBlockSize(text, size = 40) {
  const lines = splitAnswer(text);
  const longest = Math.max(1, ...lines.map((l) => [...l].length));
  return { w: Math.round(16 + longest * size * 0.55), h: Math.round(lines.length * size * 1.45 + 8), lines: lines.length };
}

/** The lines of an answer: its own line breaks, and «؛» between steps. Never more than 8. */
export function splitAnswer(text) {
  return String(text || '').split(/\n|؛\s*/).map((l) => l.trim()).filter(Boolean).slice(0, 8);
}

/** How much of `a` is covered by `b` (0..1 of a's area). */
function cover(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / Math.max(1, a.w * a.h) : 0;
}

const grow = (r, m) => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });
const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * The best free place for a block of size `need` on a view, near `near` (a box) when there is one.
 * @param {{w:number,h:number}} view picture size
 * @param {{w:number,h:number}} need block size at full scale
 * @param {Array<{x:number,y:number,w:number,h:number}>} obstacles page text, drawings, Khalfoun
 * @param {{near?: {x:number,y:number,w:number,h:number}|null, rtl?: boolean, gap?: number, step?: number, scales?: number[]}} [o]
 * @returns {{x:number,y:number,w:number,h:number,scale:number,side:string,covered:number}}
 */
export function findSpace(view, need, obstacles = [], o = {}) {
  const rtl = o.rtl !== false;
  const gap = o.gap ?? 12;
  const step = o.step ?? 12;
  const scales = o.scales || [1, 0.85, 0.7, 0.55];
  const near = o.near || null;
  const obs = obstacles.filter((b) => b && b.w > 0 && b.h > 0).map((b) => grow(b, 4));
  const margin = 6;
  let fallback = null;
  for (const scale of scales) {
    const w = Math.round(need.w * scale); const h = Math.round(need.h * scale);
    if (w > view.w - 2 * margin || h > view.h - 2 * margin) continue;
    let best = null;
    for (let y = margin; y + h <= view.h - margin; y += step) {
      for (let x = margin; x + w <= view.w - margin; x += step) {
        const c = { x, y, w, h };
        const covered = obs.reduce((s, b) => s + cover(c, b), 0);
        if (near && cover(c, grow(near, gap - 4)) > 0) continue; // never on the question itself
        const score = placeScore(c, near, view, rtl, gap) + covered * 4000;
        if (!best || score < best.score) best = { ...c, covered, score };
      }
    }
    if (!best) continue;
    if (best.covered < 0.01) return finish(best, scale, near, rtl);
    if (!fallback || best.covered < fallback.covered - 0.05) fallback = { ...best, scale };
  }
  if (fallback) return finish(fallback, fallback.scale, near, rtl);
  const s = Math.min(1, (view.w - 2 * margin) / need.w, (view.h - 2 * margin) / need.h);
  return { x: margin, y: margin, w: Math.round(need.w * s), h: Math.round(need.h * s), scale: s, side: 'top', covered: 1 };
}

/** Lower is better: close to the question, on the side a teacher would write, then up and central. */
function placeScore(c, near, view, rtl, gap) {
  const cc = centre(c);
  if (!near) {
    // nothing to be near: the upper middle of the screen, where the class looks
    return Math.abs(cc.x - view.w / 2) * 0.6 + Math.abs(c.y - view.h * 0.12) * 1.0;
  }
  // the gap between the two boxes (a wide question is still «near» on its left edge)
  const gx = Math.max(0, near.x - (c.x + c.w), c.x - (near.x + near.w));
  const gy = Math.max(0, near.y - (c.y + c.h), c.y - (near.y + near.h));
  // side preference: beside it in the margin (left on an Arabic page), then under it, then the other side, then above
  const besideFirst = rtl ? c.x + c.w <= near.x + gap : c.x >= near.x + near.w - gap;
  const besideOther = rtl ? c.x >= near.x + near.w - gap : c.x + c.w <= near.x + gap;
  const under = c.y >= near.y + near.h - gap;
  const above = c.y + c.h <= near.y + gap;
  const sidePenalty = besideFirst ? 0 : under ? 60 : besideOther ? 120 : above ? 200 : 260;
  // beside means level with it: a block beside the question but far above or below is not beside
  const level = besideFirst || besideOther ? Math.max(0, Math.abs(c.y - near.y) - near.h * 0.5) * 1.2 : 0;
  return Math.hypot(gx, gy * 1.3) + sidePenalty + level;
}

function finish(b, scale, near, rtl) {
  let side = 'free';
  if (near) {
    if (b.x + b.w <= near.x + 14) side = 'left';
    else if (b.x >= near.x + near.w - 14) side = 'right';
    else if (b.y >= near.y + near.h - 14) side = 'below';
    else if (b.y + b.h <= near.y + 14) side = 'above';
    void rtl;
  }
  return { x: b.x, y: b.y, w: b.w, h: b.h, scale, side, covered: Math.round(b.covered * 100) / 100 };
}

/**
 * The thing on the screen the answer belongs to: what the brain named (`near`: «q3», «السؤال الثالث»,
 * a few words), else the teacher's selection, else the only exercise on the screen.
 */
export function answerTarget(state, near) {
  if (!state) return null;
  if (near) {
    const it = findTarget(state, near);
    if (it) return it;
  }
  if (state.selection?.box) return { id: 'sel', kind: 'selection', text: state.selection.text || '', box: state.selection.box };
  const ex = (state.items || []).filter((i) => i.kind === 'exercise');
  return ex.length === 1 ? ex[0] : null;
}

/**
 * Where the next block goes. Keeps writing down under the last block for the same target (within
 * a minute), else searches. `last`: {box, target, at} of the previous block.
 * @returns {{box: {x,y,w,h}, scale: number, side: string, covered: number, under?: boolean}}
 */
export function placeAnswer({ view, need, state, near = '', last = null, own = [], now = Date.now(), rtl }) {
  const target = answerTarget(state, near);
  const items = (state?.items || []).filter((i) => i.box && i.kind !== 'exercise').map((i) => i.box);
  const blocks = (state?.items || []).filter((i) => i.box && i.kind === 'exercise').map((i) => i.box);
  const obstacles = [...items, ...blocks, ...own];
  const isRtl = rtl ?? state?.rtl ?? true;
  const sameTarget = last && now - last.at < 60000 && (last.target || '') === (target?.id || '');
  if (sameTarget && last.box) {
    const s = last.scale || 1;
    const c = { x: last.box.x + last.box.w - need.w * s, y: last.box.y + last.box.h + 8, w: Math.round(need.w * s), h: Math.round(need.h * s) };
    c.x = Math.max(6, Math.min(view.w - c.w - 6, c.x));
    const fits = c.y + c.h <= view.h - 6 && obstacles.reduce((sum, b) => sum + cover(c, grow(b, 4)), 0) < 0.01;
    if (fits) return { box: c, scale: s, side: 'below-last', covered: 0, under: true, target };
  }
  const r = findSpace(view, need, obstacles, { near: target?.box || null, rtl: isRtl });
  return { box: { x: r.x, y: r.y, w: r.w, h: r.h }, scale: r.scale, side: r.side, covered: r.covered, target };
}

/** In Khalfoun's words: where he wrote (for the brain, which said nothing about a place). */
export function placeWords(p) {
  const n = String(p.target?.n ?? '').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  const what = p.target ? (p.target.kind === 'exercise' ? `السؤال ${n}`.trim() : p.target.kind === 'selection' ? 'المظلل' : 'المطلوب') : '';
  const side = { left: 'يساره', right: 'يمينه', below: 'تحته', above: 'فوقه', 'below-last': 'تحت اللي قبله', free: 'في مكان فاضي' }[p.side] || 'في مكان فاضي';
  const small = p.scale < 0.99 ? '، بخط أصغر شوي عشان يكفي المكان' : '';
  const over = p.covered > 0.05 ? '، وغطى شوي من الصفحة لأن ما فيه مكان فاضي كافي' : '';
  return `${what ? `جنب ${what} ` : ''}${side}${small}${over}`.trim();
}

// ---------------------------------------------------------------- 5.9 drawings find their own place

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * The box a drawing takes (picture pixels), from the screen_draw items, or null when it has no
 * readable coordinates. Text and maths are counted about as wide as screen_write counts them.
 * @param {object[]} items
 */
export function sketchBox(items) {
  const xs = []; const ys = [];
  const add = (x, y) => { if (num(x) !== null && num(y) !== null) { xs.push(Number(x)); ys.push(Number(y)); } };
  for (const it of items || []) {
    if (!it || typeof it !== 'object') continue;
    switch (it.type) {
      case 'line': add(it.x1, it.y1); add(it.x2, it.y2); break;
      case 'circle': { const r = num(it.r) || 0; add(it.x - r, it.y - r); add(it.x + r, it.y + r); break; }
      case 'rect': add(it.x, it.y); add(num(it.x) + (num(it.w) || 0), num(it.y) + (num(it.h) || 0)); break;
      case 'polygon': case 'curve': for (const p of Array.isArray(it.points) ? it.points : []) if (Array.isArray(p)) add(p[0], p[1]); break;
      case 'angle': { const r = num(it.r) || 40; add(it.x - r, it.y - r); add(it.x + r, it.y + r); break; }
      case 'axes': add(it.x - (num(it.left) || 0), it.y - (num(it.up) || 0)); add(num(it.x) + (num(it.right) || 0), num(it.y) + (num(it.down) || 0)); break;
      case 'numberline': add(it.x1, num(it.y) - 20); add(it.x2, num(it.y) + 30); break;
      case 'text': case 'math': case 'fraction': {
        const size = num(it.size) || 40;
        const { w, h } = textBlockSize(String(it.text ?? it.expr ?? `${it.top ?? ''}/${it.bottom ?? ''}`), size);
        const hh = it.type === 'fraction' ? h * 2 : h;
        add(it.x - w / 2, it.y - hh / 2); add(num(it.x) + w / 2, num(it.y) + hh / 2);
        break;
      }
      default: { const s = num(it.size) || 24; add(it.x - s / 2, it.y - s / 2); add(num(it.x) + s / 2, num(it.y) + s / 2); }
    }
  }
  if (!xs.length) return null;
  const x = Math.min(...xs); const y = Math.min(...ys);
  return { x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(Math.max(...xs) - x)), h: Math.max(1, Math.round(Math.max(...ys) - y)) };
}

/**
 * Where a drawing goes when the brain's own coordinates would cover the page's text, a question or
 * what Khalfoun already drew: the whole drawing is moved (never resized, never pulled apart) to the
 * closest empty place, beside what it belongs to (`near`) when it names one, else beside where the
 * brain put it. It stays where it was when that place is already clear or nothing better exists.
 * @returns {{dx: number, dy: number, moved: boolean, box: object|null, covered: number, side: string}}
 */
export function placeSketch({ view, items, state, own = [], near = '', rtl }) {
  const box = sketchBox(items);
  if (!box || !view?.w || !view?.h) return { dx: 0, dy: 0, moved: false, box, covered: 0, side: 'as-is' };
  const target = near ? answerTarget(state, near) : null;
  const page = (state?.items || []).filter((i) => i.box && i !== target).map((i) => i.box);
  const obstacles = [...page, ...own, ...(target ? [target.box] : [])];
  const coveredNow = obstacles.reduce((s, b) => s + cover(box, grow(b, 4)), 0);
  const inside = box.x >= 0 && box.y >= 0 && box.x + box.w <= view.w && box.y + box.h <= view.h;
  if (coveredNow < 0.02 && inside && !target) return { dx: 0, dy: 0, moved: false, box, covered: Math.round(coveredNow * 100) / 100, side: 'as-is' };
  if (box.w > view.w - 12 || box.h > view.h - 12) return { dx: 0, dy: 0, moved: false, box, covered: Math.round(coveredNow * 100) / 100, side: 'as-is' };
  const r = findSpace(view, box, obstacles.filter((b) => b !== target?.box), { near: target?.box || box, rtl: rtl ?? state?.rtl ?? true, scales: [1] });
  // only a real gain moves it (a clear place, or clearly less of the page covered)
  if (!target && r.covered >= coveredNow - 0.05 && inside) return { dx: 0, dy: 0, moved: false, box, covered: Math.round(coveredNow * 100) / 100, side: 'as-is' };
  const dx = Math.round(r.x - box.x); const dy = Math.round(r.y - box.y);
  return { dx, dy, moved: dx !== 0 || dy !== 0, box: { x: r.x, y: r.y, w: box.w, h: box.h }, covered: r.covered, side: target ? r.side : 'free' };
}

/** Every coordinate of the drawing moved by dx, dy (sizes and angles unchanged). */
export function shiftSketch(items, dx, dy) {
  if (!dx && !dy) return items;
  const mx = (v) => (num(v) === null ? v : Number(v) + dx);
  const my = (v) => (num(v) === null ? v : Number(v) + dy);
  return (items || []).map((it) => {
    if (!it || typeof it !== 'object') return it;
    const o = { ...it };
    if ('x' in o) o.x = mx(o.x);
    if ('y' in o) o.y = my(o.y);
    if ('x1' in o) o.x1 = mx(o.x1);
    if ('x2' in o) o.x2 = mx(o.x2);
    if ('y1' in o) o.y1 = my(o.y1);
    if ('y2' in o) o.y2 = my(o.y2);
    if (Array.isArray(o.points)) o.points = o.points.map((p) => (Array.isArray(p) ? [mx(p[0]), my(p[1]), ...p.slice(2)] : p));
    return o;
  });
}
