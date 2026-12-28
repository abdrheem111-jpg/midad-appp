// Khalfoun 5.13: draws core/figure-scene.js: the parts of a lesson's figure, to scale, each one drawn
// in as its beat comes (a pen for lines and curves, a rise for bars, a fade for words). Installed on
// LiveExplain with the other maths painters, so the same card, controls and living Khalfoun hold it.

import { SAFE } from '../core/safe-colors.js';

const TAU = Math.PI * 2;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const INK = '#173257';
const color = (c) => (c === 'ink' || !c ? INK : c === 'dim' ? '#7d8da6' : SAFE[c] || INK);
const soft = (c) => { const h = color(c); const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0.18)`; };
const arabic = (s) => /[؀-ۿ]/.test(String(s).replace(/هـ/g, ''));

export const F = {
  /** A label: words in Arabic, or typeset maths. */
  figText(ctx, s, x, y, size, c, { halo = true } = {}) {
    const v = /^\[([^|\]]+)\|([^|\]]+)\]$/.exec(String(s)); // «[3|-2]»: a column vector
    if (v) { const w = size * (0.42 + 0.3 * Math.max(...[v[1], v[2]].map((q) => q.length))); this.figText(ctx, v[1], x, y - size * 0.62, size, c, { halo }); this.figText(ctx, v[2], x, y + size * 0.62, size, c, { halo }); ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = Math.max(1.5, size * 0.09); for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + d * w * 0.72, y - size * 1.12); ctx.quadraticCurveTo(x + d * w * 1.12, y, x + d * w * 0.72, y + size * 1.12); ctx.stroke(); } ctx.restore(); return; }
    if (arabic(s) || /^\d{1,2}:\d\d$/.test(s)) this.text(ctx, String(s), x, y, size, c, { weight: 800, halo });
    else this.maths(ctx, String(s), x, y, size, c, { halo });
  },

  drawFigure(ctx, u) {
    const { cw, ch, k } = this; const S = this.beat.state; const [x0, x1, y0, y1] = S.view; const ax = S.axes;
    const pad = ax ? { l: 0.1, r: 0.07, t: 0.09, b: 0.13 } : { l: 0.06, r: 0.06, t: 0.07, b: 0.07 };
    let L = cw * pad.l; let R = cw * (1 - pad.r); let T = ch * pad.t; let B = ch * (1 - pad.b);
    if (!ax) { // a drawing keeps its angles: one scale both ways, centred
      const s = Math.min((R - L) / (x1 - x0), (B - T) / (y1 - y0)); const w = s * (x1 - x0); const h = s * (y1 - y0);
      L += (R - L - w) / 2; R = L + w; T += (B - T - h) / 2; B = T + h;
    }
    const sx = (R - L) / (x1 - x0); const sy = (B - T) / (y1 - y0);
    const X = (x) => L + (Number(x) - x0) * sx; const Y = (y) => B - (Number(y) - y0) * sy; const P = (p) => [X(p[0]), Y(p[1])];
    if (ax) this.figAxes(ctx, S, { L, R, T, B, X, Y, x0, x1, y0, y1 });
    const fresh = Math.max(1, S.shown - S.from); let focus = null;
    S.items.slice(0, S.shown).forEach((it, i) => {
      // the parts of one beat come one after another
      const j = i - S.from; const a = j < 0 ? 1 : ease(clamp01((u - (j / fresh) * 0.62) / 0.36)); if (a <= 0) return;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const at = this.figItem(ctx, it, a, { X, Y, P, sx, sy, k }); ctx.restore(); if (j >= 0 && at) focus = at;
    });
    this.focus = focus ? { x: focus[0], y: focus[1] } : { x: (L + R) / 2, y: (T + B) / 2 };
    if (this.beat.op === 'done') this.confetti(ctx, u);
  },

  figAxes(ctx, S, { L, R, T, B, X, Y, x0, x1, y0, y1 }) {
    const { k } = this; const ax = S.axes; const nice = (span, n) => { const raw = span / n; const p = 10 ** Math.floor(Math.log10(raw)); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
    const sx = ax.sx || nice(x1 - x0, 10); const sy = ax.sy || nice(y1 - y0, 8); const Ox = X(Math.max(x0, Math.min(x1, 0))); const Oy = Y(Math.max(y0, Math.min(y1, 0)));
    ctx.save(); ctx.strokeStyle = 'rgba(23,50,87,0.09)'; ctx.lineWidth = 1;
    if (ax.grid !== false) { ctx.beginPath(); for (let x = Math.ceil(x0 / sx) * sx; x <= x1 + 1e-9; x += sx) { ctx.moveTo(X(x), T); ctx.lineTo(X(x), B); } for (let y = Math.ceil(y0 / sy) * sy; y <= y1 + 1e-9; y += sy) { ctx.moveTo(L, Y(y)); ctx.lineTo(R, Y(y)); } ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(L, Oy); ctx.lineTo(R, Oy); if (ax.ys !== false) { ctx.moveTo(Ox, T); ctx.lineTo(Ox, B); } ctx.stroke();
    const small = 13 * k; const grey = 'rgba(23,50,87,0.75)';
    if (ax.xs) for (const [x, s] of ax.xs) this.figText(ctx, s, X(x), Oy + 16 * k, small, grey, { halo: false });
    else for (let x = Math.ceil(x0 / sx) * sx; x <= x1 + 1e-9; x += sx) if (Math.abs(x) > 1e-9) this.words(ctx, this.num(Math.round(x * 100) / 100), X(x), Oy + 15 * k, small, grey, { weight: 700 });
    if (ax.ys !== false) for (let y = Math.ceil(y0 / sy) * sy; y <= y1 + 1e-9; y += sy) if (Math.abs(y) > 1e-9) this.words(ctx, this.num(Math.round(y * 100) / 100), Ox - 20 * k, Y(y), small, grey, { weight: 700 });
    if (ax.x) this.text(ctx, ax.x, (L + R) / 2 + (R - L) * 0.36, Oy + 36 * k, 16 * k, INK, { weight: 900 });
    if (ax.y) this.text(ctx, ax.y, Ox + 34 * k, T - 12 * k, 16 * k, INK, { weight: 900 });
    ctx.restore();
  },

  /** One part at progress a (0..1); → where it ended, for Khalfoun's eyes. */
  figItem(ctx, it, a, { X, Y, P, sx, sy, k }) {
    const c = color(it.c); ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = (it.w || 4) * k; if (it.dash) ctx.setLineDash([8 * k, 6 * k]);
    const pen = (pts, close) => { // draws the line up to a of its length
      const q = close ? [...pts, pts[0]] : pts; const d = q.slice(1).map((p, i) => Math.hypot(p[0] - q[i][0], p[1] - q[i][1])); let left = d.reduce((s, v) => s + v, 0) * a; ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); let end = q[0];
      for (let i = 0; i < d.length && left > 0; i += 1) { const f = Math.min(1, left / (d[i] || 1)); end = [q[i][0] + (q[i + 1][0] - q[i][0]) * f, q[i][1] + (q[i + 1][1] - q[i][1]) * f]; ctx.lineTo(end[0], end[1]); left -= d[i]; }
      ctx.stroke(); return end;
    };
    const size = (it.size || 21) * k * 1.2;
    switch (it.t) {
      case 'seg': {
        const [p, q] = it.p.map(P); const e = pen([p, q]);
        if (it.arrow && a > 0.9) { const g = Math.atan2(q[1] - p[1], q[0] - p[0]); ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(q[0], q[1]); for (const s of [-1, 1]) { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0] - Math.cos(g + s * 0.42) * 15 * k, q[1] - Math.sin(g + s * 0.42) * 15 * k); } ctx.stroke(); }
        if (it.s) { const nx = -(q[1] - p[1]); const ny = q[0] - p[0]; const n = Math.hypot(nx, ny) || 1; const side = it.side || 1; const far = (20 * k + Math.abs(nx / n) * size * 0.27 * Math.max(0, String(it.s).length - 2) + (/^\[.*\|/.test(it.s) ? Math.abs(ny / n) * size * 0.9 : 0)) * side; ctx.globalAlpha = a; this.figText(ctx, it.s, (p[0] + q[0]) / 2 + (nx / n) * far, (p[1] + q[1]) / 2 + (ny / n) * far, size, c); }
        return e;
      }
      case 'poly': {
        const pts = it.p.map(P); if (it.fill !== false) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = soft(it.c); ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); ctx.restore(); }
        if (it.w === 0) return pts[0]; return pen(pts, true);
      }
      case 'curve': { const v = this.beat.state.view; ctx.beginPath(); ctx.rect(X(v[0]), Y(v[3]), X(v[1]) - X(v[0]), Y(v[2]) - Y(v[3])); ctx.clip(); return pen(it.p.map(P)); }
      case 'pt': {
        const [x, y] = P(it.p); ctx.beginPath(); ctx.arc(x, y, 7 * k * a, 0, TAU); if (it.open) { ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); } else ctx.fill();
        if (it.s) { ctx.globalAlpha = a; this.figText(ctx, it.s, x + (it.dx || 0) * k, y + (it.dy ?? -20) * k, size, c); } return [x, y];
      }
      case 'txt': { const [x, y] = P(it.p); ctx.globalAlpha = a; this.figText(ctx, it.s, x, y, size, c); return [x, y]; }
      case 'circle': { const [x, y] = P(it.p); const r = it.r * sx; if (it.fill) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = soft(it.c); ctx.beginPath(); ctx.ellipse(x, y, r, it.r * sy, 0, 0, TAU); ctx.fill(); ctx.restore(); } ctx.beginPath(); ctx.ellipse(x, y, r, it.r * sy, 0, a < 1 ? -Math.PI / 2 : 0, a < 1 ? -Math.PI / 2 + TAU * a : TAU); ctx.stroke(); return [x, y - r]; }
      case 'arc': { const [x, y] = P(it.p); const g0 = (-it.a0 * Math.PI) / 180; const g1 = g0 + ((-(it.a1 - it.a0) * Math.PI) / 180) * a; if (it.fill) { ctx.save(); ctx.fillStyle = soft(it.c); ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, it.r * sx, g0, g1, it.a1 > it.a0); ctx.closePath(); ctx.fill(); ctx.restore(); } ctx.beginPath(); ctx.arc(x, y, it.r * sx, g0, g1, it.a1 > it.a0); ctx.stroke(); return [x + Math.cos(g1) * it.r * sx, y + Math.sin(g1) * it.r * sx]; }
      case 'ang': {
        const v = P(it.p); const g = [it.a, it.b].map((p) => { const q = P(p); return Math.atan2(q[1] - v[1], q[0] - v[0]); }); let d = g[1] - g[0]; while (d <= -Math.PI) d += TAU; while (d > Math.PI) d -= TAU; if (it.reflex) d -= Math.sign(d) * TAU; const r = (it.r || 26) * k; ctx.lineWidth = 3 * k;
        if (it.right) { const q = r * 0.62; const [u0, u1] = g.map((z) => [Math.cos(z) * q, Math.sin(z) * q]); ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(v[0] + u0[0], v[1] + u0[1]); ctx.lineTo(v[0] + u0[0] + u1[0], v[1] + u0[1] + u1[1]); ctx.lineTo(v[0] + u1[0], v[1] + u1[1]); ctx.stroke(); } else { ctx.beginPath(); ctx.arc(v[0], v[1], r, g[0], g[0] + d * a, d < 0); ctx.stroke(); }
        const m = g[0] + d / 2; const far = r + (Math.abs(d) < 0.5 ? 34 : 20) * k; if (it.s) { ctx.globalAlpha = a; this.figText(ctx, it.s, v[0] + Math.cos(m) * far, v[1] + Math.sin(m) * far, size * 0.95, c); } return [v[0] + Math.cos(m) * far, v[1] + Math.sin(m) * far];
      }
      case 'bar': { const l = X(it.x0); const w = X(it.x1) - l; const top = Y(it.h * a); ctx.save(); ctx.fillStyle = soft(it.c || 'blue'); ctx.fillRect(l, top, w, Y(0) - top); ctx.restore(); ctx.lineWidth = 2.5 * k; ctx.strokeRect(l, top, w, Y(0) - top); if (it.s) { ctx.globalAlpha = a; this.figText(ctx, it.s, l + w / 2, top - 14 * k, size * 0.9, c); } return [l + w / 2, top]; }
      case 'tick': { const [p, q] = it.p.map(P); const g = Math.atan2(q[1] - p[1], q[0] - p[0]); const n = it.n || 1; ctx.lineWidth = 3 * k; ctx.globalAlpha = a; ctx.beginPath(); for (let i = 0; i < n; i += 1) { const o = (i - (n - 1) / 2) * 7 * k; const x = (p[0] + q[0]) / 2 + Math.cos(g) * o; const y = (p[1] + q[1]) / 2 + Math.sin(g) * o; ctx.moveTo(x - Math.sin(g) * 9 * k, y + Math.cos(g) * 9 * k); ctx.lineTo(x + Math.sin(g) * 9 * k, y - Math.cos(g) * 9 * k); } ctx.stroke(); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }
      case 'hop': { const p = [X(it.x0), Y(it.y)]; const q = [X(it.x1), Y(it.y)]; const h = Math.min(60 * k, Math.abs(q[0] - p[0]) * 0.5 + 10 * k); ctx.lineWidth = 3 * k; ctx.beginPath(); for (let i = 0; i <= 20 * a; i += 1) { const t = i / 20; const x = p[0] + (q[0] - p[0]) * t; const y = p[1] - Math.sin(Math.PI * t) * h; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); if (it.s) { ctx.globalAlpha = a; this.figText(ctx, it.s, (p[0] + q[0]) / 2, p[1] - h - 12 * k, size * 0.8, c); } return [q[0], q[1]]; }
      case 'table': {
        const [l, t] = P(it.p); const rows = it.rows; const nC = Math.max(...rows.map((r) => r.length)); const w = (it.w * sx) / nC; const h = Math.min((it.h * sy) / rows.length, 60 * k); const rtl = it.ltr ? false : true; const shown = Math.ceil(rows.length * nC * a); let n = 0; let end = [l, t]; ctx.lineWidth = 1.5 * k;
        rows.forEach((r, i) => r.forEach((s, j) => { n += 1; if (n > shown) return; const x = rtl ? l + (nC - 1 - j) * w : l + j * w; const y = t + i * h; ctx.save(); ctx.fillStyle = i === 0 || (it.side && j === 0) ? soft(it.c || 'blue') : 'rgba(255,255,255,0.85)'; ctx.strokeStyle = 'rgba(23,50,87,0.35)'; ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); ctx.restore(); if (s !== '' && s != null) this.figText(ctx, s, x + w / 2, y + h / 2, Math.min(size, h * 0.44, (w * 1.7) / Math.max(2.6, String(s).length)), INK, { halo: false }); end = [x + w / 2, y + h / 2]; })); return end;
      }
      default: return null;
    }
  },
};
