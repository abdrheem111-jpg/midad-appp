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
