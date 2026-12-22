// Khalfoun 5.13 «خلفون حي»: how a hand really writes each digit, letter and sign. The pen follows
// these strokes and uncovers the typeset glyph under it (renderer/alive/stage.js), so what he
// writes looks hand-made while he writes it and is exactly the book's maths when he is done.
//
// Each stroke is a list of [x, y] in ems: x from the glyph's left edge as a share of its advance
// width (0..1), y above the baseline in ems. Written in the order and direction a teacher writes.

const arc = (cx, cy, rx, ry, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });

export const STROKES = {
  '٠': [[[0.5, 0.33], [0.56, 0.25], [0.5, 0.19], [0.44, 0.25]]],
  '١': [[[0.42, 0.66], [0.5, 0.45], [0.55, 0]]],
  '٢': [[[0.2, 0.66], [0.3, 0.5], [0.6, 0.46], [0.84, 0.66]], [[0.24, 0.62], [0.34, 0.35], [0.38, 0]]],
  '٣': [[[0.12, 0.66], [0.2, 0.5], [0.36, 0.46], [0.48, 0.6], [0.54, 0.48], [0.74, 0.46], [0.88, 0.66]], [[0.16, 0.6], [0.26, 0.35], [0.3, 0]]],
  '٤': [[[0.78, 0.66], [0.4, 0.58], [0.3, 0.5], [0.6, 0.38], [0.3, 0.26], [0.22, 0.12], [0.45, 0.02], [0.82, 0.04]]],
  '٥': [arc(0.5, 0.29, 0.34, 0.29, 90, 450, 20)],
  '٦': [[[0.2, 0.62], [0.5, 0.6], [0.72, 0.62], [0.74, 0.35], [0.78, 0]]],
  '٧': [[[0.12, 0.66], [0.32, 0.35], [0.5, 0], [0.68, 0.35], [0.88, 0.66]]],
  '٨': [[[0.12, 0], [0.32, 0.32], [0.5, 0.66], [0.68, 0.32], [0.88, 0]]],
  '٩': [[...arc(0.44, 0.47, 0.27, 0.19, 0, 360, 16), [0.72, 0.5], [0.76, 0.25], [0.82, 0]]],
  0: [arc(0.5, 0.34, 0.33, 0.33, 90, 450, 20)],
  1: [[[0.22, 0.52], [0.55, 0.68], [0.55, 0]]],
  2: [[[0.16, 0.54], [0.3, 0.66], [0.6, 0.66], [0.78, 0.5], [0.62, 0.3], [0.16, 0.04], [0.86, 0.03]]],
  3: [[[0.16, 0.6], [0.45, 0.68], [0.74, 0.54], [0.44, 0.37], [0.78, 0.2], [0.48, 0], [0.14, 0.07]]],
  4: [[[0.62, 0.68], [0.12, 0.18], [0.9, 0.18]], [[0.66, 0.4], [0.66, 0]]],
  5: [[[0.8, 0.66], [0.26, 0.66], [0.22, 0.38], [0.56, 0.42], [0.8, 0.22], [0.52, 0], [0.16, 0.06]]],
  6: [[[0.72, 0.66], [0.34, 0.46], [0.2, 0.2], [0.5, 0], [0.8, 0.2], [0.52, 0.4], [0.24, 0.26]]],
  7: [[[0.12, 0.65], [0.84, 0.65], [0.36, 0]]],
  8: [[...arc(0.5, 0.52, 0.27, 0.15, -90, 270, 14), ...arc(0.5, 0.18, 0.32, 0.18, 90, -270, 16)]],
  9: [[[0.78, 0.46], [0.5, 0.28], [0.2, 0.46], [0.48, 0.67], [0.78, 0.48], [0.66, 0.16], [0.3, 0]]],
  '+': [[[0.14, 0.32], [0.86, 0.32]], [[0.5, 0.56], [0.5, 0.08]]],
  '−': [[[0.14, 0.32], [0.86, 0.32]]],
  '=': [[[0.14, 0.42], [0.86, 0.42]], [[0.14, 0.22], [0.86, 0.22]]],
  '×': [[[0.2, 0.52], [0.8, 0.12]], [[0.8, 0.52], [0.2, 0.12]]],
  '÷': [[[0.14, 0.32], [0.86, 0.32]], [[0.5, 0.52], [0.52, 0.5]], [[0.5, 0.12], [0.52, 0.1]]],
  '/': [[[0.8, 0.7], [0.2, -0.05]]],
  '<': [[[0.82, 0.56], [0.2, 0.32], [0.82, 0.08]]], '>': [[[0.18, 0.56], [0.8, 0.32], [0.18, 0.08]]],
  '≤': [[[0.82, 0.6], [0.2, 0.4], [0.82, 0.2]], [[0.2, 0.04], [0.82, 0.04]]], '≥': [[[0.18, 0.6], [0.8, 0.4], [0.18, 0.2]], [[0.18, 0.04], [0.8, 0.04]]],
  '(': [[[0.75, 0.76], [0.35, 0.3], [0.75, -0.16]]], ')': [[[0.25, 0.76], [0.65, 0.3], [0.25, -0.16]]],
  '%': [arc(0.24, 0.52, 0.15, 0.13, 90, 450, 10), [[0.8, 0.68], [0.2, 0]], arc(0.76, 0.14, 0.15, 0.13, 90, 450, 10)],
  '٪': [arc(0.24, 0.52, 0.15, 0.13, 90, 450, 10), [[0.8, 0.68], [0.2, 0]], arc(0.76, 0.14, 0.15, 0.13, 90, 450, 10)],
  '٫': [[[0.6, 0.16], [0.35, -0.12]]], '.': [[[0.5, 0.06], [0.52, 0.03]]], '،': [[[0.6, 0.16], [0.35, -0.12]]],
  '؟': [[[0.8, 0.5], [0.6, 0.68], [0.24, 0.6], [0.2, 0.42], [0.46, 0.32], [0.46, 0.18]], [[0.46, 0.05], [0.48, 0.02]]],
  '?': [[[0.2, 0.5], [0.4, 0.68], [0.76, 0.6], [0.8, 0.42], [0.54, 0.32], [0.54, 0.18]], [[0.54, 0.05], [0.52, 0.02]]],
  س: [[[0.96, 0.32], [0.93, 0.08], [0.84, 0.06], [0.78, 0.3], [0.75, 0.08], [0.66, 0.06], [0.6, 0.32], [0.57, 0.02], [0.4, -0.2], [0.14, -0.14], [0.06, 0.12]]],
  ص: [[[0.62, 0.05], [0.78, 0.33], [0.94, 0.22], [0.86, 0.04], [0.6, 0.03], [0.56, 0.26], [0.52, -0.02], [0.36, -0.2], [0.12, -0.14], [0.05, 0.12]]],
  ع: [[[0.84, 0.36], [0.5, 0.46], [0.34, 0.26], [0.7, 0.16], [0.84, 0.17], [0.3, 0.08], [0.16, -0.12], [0.4, -0.3], [0.9, -0.24]]],
  ن: [[[0.88, 0.32], [0.88, 0.02], [0.6, -0.18], [0.22, -0.1], [0.12, 0.2]], [[0.5, 0.42], [0.52, 0.4]]],
  x: [[[0.16, 0.48], [0.84, 0]], [[0.84, 0.48], [0.16, 0]]],
  y: [[[0.14, 0.48], [0.5, 0.04]], [[0.86, 0.48], [0.5, 0.04], [0.24, -0.22]]],
};

/** Smooths a polyline into evenly spaced points (Catmull-Rom), so the pen glides. */
export function smooth(pts, gap = 3) {
  if (pts.length < 2) return pts.map((p) => p.slice());
  const out = [pts[0].slice()];
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / gap));
    for (let j = 1; j <= n; j += 1) {
      const t = j / n; const t2 = t * t; const t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  return out;
}

/**
 * The strokes that write a laid-out line of maths (core/math-layout.js box), in reading order.
 * box: {items, dir, w}. Returns [{pts: [[x, y]...], r}] in the box's own pixels, y UP from the
 * baseline, r = how wide the pen must uncover so the whole glyph appears.
 */
export function strokesOf(box) {
  const items = [...(box.items || [])];
  const mid = (it) => (it.k === 'p' ? it.pts.reduce((m, p) => m + p[0], 0) / it.pts.length : it.x + (it.w || 0) / 2);
  items.sort((a, b) => (box.dir === 'rtl' ? mid(b) - mid(a) : mid(a) - mid(b)));
  const out = [];
  for (const it of items) {
    if (it.k === 'p' || it.k === 'r') {
      const pts = it.k === 'p' ? it.pts.map(([x, y]) => [x, -y]) : [[it.x, -(it.y + it.h / 2)], [it.x + it.w, -(it.y + it.h / 2)]];
      const back = box.dir === 'rtl' && pts[0][0] < pts[pts.length - 1][0] - 2;
      out.push({ pts: smooth(back ? pts.reverse() : pts), r: (it.k === 'p' ? it.lw : it.h) * 1.3 + 3 });
      continue;
    }
    const chars = Array.from(String(it.s ?? '')); const size = it.size || 40; const w = it.w || size * 0.5;
    const adv = w / Math.max(1, chars.length); const known = chars.every((c) => STROKES[c]);
    if (known) { // digits are written from the left, also inside a right-to-left line
      chars.forEach((c, i) => {
        const east = /[٠-٩]/.test(c); const op = /[+−=×÷]/.test(c); const r = size * (/[\u0621-\u064a]/.test(c) || chars.length > 2 ? 0.15 : 0.11);
        for (const s of STROKES[c]) out.push({ pts: smooth(s.map(([u, v]) => [it.x + (i + u) * adv, -(it.y || 0) + (east ? v * 0.87 : op ? v - 0.07 : v * 0.97) * size])), r });
      });
    } else { // a word: a running hand from right to left that brushes the whole height of the letters
      const n = Math.max(3, Math.round(w / (size * 0.16))); const pts = [];
      for (let i = 0; i <= n; i += 1) pts.push([it.x + w * (1 - i / n), -(it.y || 0) + size * (0.2 + (i % 2 ? 0.24 : -0.12))]);
      out.push({ pts: smooth(pts), r: size * 0.34 });
    }
  }
  return out;
}
