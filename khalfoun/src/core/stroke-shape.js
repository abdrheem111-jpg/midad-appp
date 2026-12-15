// Khalfoun 3.33: a pen stroke around something is the strongest «هذا». A circle (or a box) drawn
// around it, a line under it, or an arrow pointing at it. Simple geometry on the stroke's points
// (the idea of the $-family recognisers, BSD), enough to tell these four apart.

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function bbox(pts) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function pathLength(pts) { let s = 0; for (let i = 1; i < pts.length; i += 1) s += dist(pts[i - 1], pts[i]); return s; }

/**
 * @param {Array<[number, number]>} pts the stroke's points (overlay pixels)
 * @returns {{shape: 'circle'|'underline'|'arrow'|'scribble', box: {x,y,w,h}, tip?: {x,y}} | null}
 *   box: what the stroke points at (inside a circle, just above a line, ahead of an arrow)
 */
export function strokeShape(pts) {
  if (!Array.isArray(pts) || pts.length < 4) return null;
  const b = bbox(pts);
  const len = pathLength(pts);
  const size = Math.max(b.w, b.h);
  if (size < 12) return null;
  const closed = dist(pts[0], pts[pts.length - 1]) < Math.max(30, size * 0.3);
  if (closed && len > size * 1.8 && Math.min(b.w, b.h) > size * 0.15) return { shape: 'circle', box: b };
  const straight = dist(pts[0], pts[pts.length - 1]) / len;
  if (straight > 0.85 && b.w > b.h * 3) {
    const h = Math.max(30, b.w * 0.25);
    return { shape: 'underline', box: { x: b.x, y: b.y - h, w: b.w, h } };
  }
  // an arrow: a long straight shaft, then a short head that comes back near the shaft's end
  // the furthest point the stroke still went straight to is the tip
  for (let k = pts.length - 3; k >= Math.floor(pts.length * 0.5); k -= 1) {
    const shaft = pts.slice(0, k + 1);
    const sl = pathLength(shaft);
    if (sl < size * 0.6 || dist(shaft[0], shaft[k]) / sl < 0.9) continue;
    const tip = shaft[k];
    const head = pts.slice(k);
    if (pathLength(head) < sl * 0.6 && head.every((p) => dist(p, tip) < sl * 0.45)) {
      const dx = tip[0] - shaft[0][0]; const dy = tip[1] - shaft[0][1]; const n = Math.hypot(dx, dy) || 1;
      const reach = Math.max(60, sl * 0.6);
      const cx = tip[0] + (dx / n) * reach * 0.5; const cy = tip[1] + (dy / n) * reach * 0.5;
      return { shape: 'arrow', box: { x: cx - reach / 2, y: cy - reach / 2, w: reach, h: reach }, tip: { x: tip[0], y: tip[1] } };
    }
  }
  return { shape: 'scribble', box: b };
}
