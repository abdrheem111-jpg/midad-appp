// The live camera pick: faces followed from one frame to the next (so the rings do not jump), and
// the picture's view moving smoothly from the whole class to the chosen student's face.

const center = (f) => ({ x: f.x + f.w / 2, y: f.y + f.h / 2 });

/**
 * Follows faces between detections: each new face takes the id of the nearest old one (when
 * close enough) and its box is smoothed, so a still student keeps a still ring.
 * @param {{id: number, x: number, y: number, w: number, h: number, seen: number}[]} tracked
 * @param {{x: number, y: number, w: number, h: number, score?: number}[]} found
 * @param {{now?: number, smooth?: number, keepMs?: number, nextId?: () => number}} [o]
 */
let lastId = 0;
export function trackFaces(tracked, found, o = {}) {
  const now = o.now ?? Date.now();
  const smooth = o.smooth ?? 0.45;
  const keepMs = o.keepMs ?? 1200;
  // ids are never reused (a new face must not inherit a lost face's id: the zoom follows ids)
  const nextId = o.nextId || (() => { lastId = Math.max(lastId, ...tracked.map((t) => t.id)) + 1; return lastId; });
  const free = new Set(tracked.map((t, i) => i));
  const out = [];
  for (const f of found) {
    const c = center(f);
    let best = -1; let bestD = Infinity;
    for (const i of free) {
      const t = tracked[i]; const tc = center(t);
      const d = Math.hypot(c.x - tc.x, c.y - tc.y);
      if (d < Math.max(t.w, f.w) * 0.8 && d < bestD) { best = i; bestD = d; }
    }
    if (best >= 0) {
      free.delete(best);
      const t = tracked[best];
      out.push({ id: t.id, x: t.x + (f.x - t.x) * smooth, y: t.y + (f.y - t.y) * smooth, w: t.w + (f.w - t.w) * smooth, h: t.h + (f.h - t.h) * smooth, score: f.score ?? t.score, seen: now });
    } else {
      out.push({ id: nextId(), x: f.x, y: f.y, w: f.w, h: f.h, score: f.score, seen: now });
    }
  }
  // a face missed for a moment (a turned head) is kept a little while
  for (const i of free) if (now - tracked[i].seen < keepMs) out.push(tracked[i]);
  return out;
}

/**
 * The view to show a face big: a rectangle of the frame (same shape as the screen) around the
 * face, `zoom` face-widths wide, kept inside the frame.
 * @param {{x: number, y: number, w: number, h: number}} face
 * @param {number} fw frame width
 * @param {number} fh frame height
 * @param {number} aspect width / height of the screen showing it
 */
export function zoomView(face, fw, fh, aspect, zoom = 3.4) {
  let w = Math.max(face.w * zoom, fw * 0.16);
  let h = w / aspect;
  if (h > fh) { h = fh; w = h * aspect; }
  if (w > fw) { w = fw; h = w / aspect; }
  const c = center(face);
  const x = Math.min(Math.max(0, c.x - w / 2), fw - w);
  const y = Math.min(Math.max(0, c.y - h * 0.45), fh - h); // the face a little above the middle
  return { x, y, w, h };
}

/**
 * The whole frame, shaped like the screen: nothing cut off (no student left out), never
 * stretched — the view may reach past the frame's edges, and that part is drawn dark.
 */
export function fullView(fw, fh, aspect) {
  if (fw / fh > aspect) { const h = fw / aspect; return { x: 0, y: (fh - h) / 2, w: fw, h }; }
  const w = fh * aspect; return { x: (fw - w) / 2, y: 0, w, h: fh };
}

/**
 * The part of a view that is inside the frame, and where it goes on a canvas cw×ch
 * (for drawImage, which must not be asked for pixels outside the picture).
 */
export function sourceRect(v, fw, fh, cw, ch) {
  const x0 = Math.max(0, v.x); const y0 = Math.max(0, v.y);
  const x1 = Math.min(fw, v.x + v.w); const y1 = Math.min(fh, v.y + v.h);
  if (x1 <= x0 || y1 <= y0) return null;
  const k = cw / v.w; const kh = ch / v.h;
  return { sx: x0, sy: y0, sw: x1 - x0, sh: y1 - y0, dx: (x0 - v.x) * k, dy: (y0 - v.y) * kh, dw: (x1 - x0) * k, dh: (y1 - y0) * kh };
}

/** Between two views, eased (0 → a, 1 → b). */
export function blendView(a, b, t) {
  const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k };
}

/** The tracked face nearest to where the chosen student was (or null if he left the picture). */
export function followChosen(tracked, chosen, reach = 1.2) {
  if (!chosen) return null;
  const c = center(chosen);
  let best = null; let bestD = Infinity;
  for (const t of tracked) {
    const d = Math.hypot(center(t).x - c.x, center(t).y - c.y);
    if (d < Math.max(chosen.w, t.w) * reach && d < bestD) { best = t; bestD = d; }
  }
  return best;
}
