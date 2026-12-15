// Khalfoun 3.35: the painters for core/teach-scenes.js (the factor tree and the rounding lift),
// installed on LiveExplain like the lesson library's painters: one canvas, drawn only while it moves.

import { drawHelper } from './live-explain.js';
import { SAFE } from '../core/safe-colors.js';

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const lerp = (a, b, t) => a + (b - a) * t;
const sub = (u, a, b) => clamp01((u - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const backOut = (t) => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const INK = '#173257';
const C = { green: SAFE?.green || '#23935a', blue: SAFE?.blue || '#2f6fd1', red: SAFE?.red || '#e0483e', orange: SAFE?.orange || '#f08a24', purple: SAFE?.purple || '#7d4fd8' };

const P = {
  // ------------------------------------------------------------------ the factor tree
  drawFactors(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const prevShown = this.from?.shown ?? 0;
    const depth = B.splits.length;
    const top = ch * 0.14; const step = Math.min(ch * 0.72 / Math.max(1, depth), 92 * k);
    const side = this.dir === 'rtl' ? -1 : 1; // the primes hang on the reading side
    const dx = Math.min(cw * 0.32 / Math.max(1, depth), 110 * k);
    const x0 = cw * 0.5 - side * (dx * depth) / 2;
    const node = (i) => ({ x: x0 + side * dx * i, y: top + step * i });
    const r = 24 * k;
    const circle = (x, y, txt, fill, stroke, grow = 1) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(grow, grow);
      ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      if (grow > 0.3) this.words(ctx, txt, x, y + 1, Math.min(24 * k, (r * 1.6) / Math.max(1, txt.length * 0.55)), INK, { weight: 900 });
    };
    circle(node(0).x, node(0).y, this.num(B.n), '#fff3c4', C.orange, b.op === 'show' ? backOut(sub(u, 0, 0.6)) : 1);
    for (let i = 0; i < B.shown; i += 1) {
      const [, p, rest] = B.splits[i];
      const grow = i >= prevShown && b.op === 'split' ? ease(sub(u, 0.1, 0.7)) : 1;
      const a = node(i); const restAt = node(i + 1); const primeAt = { x: a.x - side * dx * 0.9, y: a.y + step };
      ctx.strokeStyle = INK; ctx.lineWidth = 3 * k; ctx.lineCap = 'round';
      for (const to of [restAt, primeAt]) { ctx.beginPath(); ctx.moveTo(a.x, a.y + r); ctx.lineTo(lerp(a.x, to.x, grow), lerp(a.y + r, to.y - r, grow)); ctx.stroke(); }
      if (grow > 0.6) {
        const ring = i < B.ring && (i < B.ring - 1 || b.op !== 'split' || u > 0.75);
        circle(primeAt.x, primeAt.y, this.num(p), ring ? '#dff3e6' : '#ffffff', ring ? C.green : INK);
        if (ring) { ctx.strokeStyle = C.green; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(primeAt.x, primeAt.y, r + 6 * k, 0, Math.PI * 2); ctx.stroke(); }
        const last = i === depth - 1;
        circle(restAt.x, restAt.y, this.num(rest), last ? '#dff3e6' : '#ffffff', last ? C.green : INK);
        if (last && (b.op !== 'split' || u > 0.75)) { ctx.strokeStyle = C.green; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(restAt.x, restAt.y, r + 6 * k, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
    const fx = this.dir === 'rtl' ? cw * 0.86 : cw * 0.14;
    if (B.done) {
      const primes = [...B.splits.map((s) => s[1]), B.splits.at(-1)[2]];
      ctx.save(); ctx.globalAlpha = b.op === 'done' ? sub(u, 0.05, 0.4) : 1;
      this.maths(ctx, `${B.n} = ${primes.join(' × ')}`, cw * 0.5, ch * 0.93, 26 * k, C.purple);
      ctx.restore();
      if (b.op === 'done') this.confetti(ctx, u);
    }
    drawHelper(ctx, fx, ch * 0.62, 100 * k, { pose: b.op === 'split' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', t: this.t, face: this.dir === 'rtl' ? -1 : 1, color: C.blue });
    const f = node(Math.min(B.shown, depth));
    this.focus = { x: f.x, y: f.y };
  },

  // ------------------------------------------------------------------ the rounding lift
  drawRounding(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const shaftX = cw * 0.5; const yTop = ch * 0.14; const yBot = ch * 0.86;
    const Y = (v) => lerp(yBot, yTop, (v - B.lower) / (B.upper - B.lower));
    // the building
    ctx.fillStyle = 'rgba(23,50,87,0.06)'; ctx.fillRect(shaftX - 70 * k, yTop - 30 * k, 140 * k, yBot - yTop + 60 * k);
    ctx.strokeStyle = INK; ctx.lineWidth = 3 * k; ctx.strokeRect(shaftX - 70 * k, yTop - 30 * k, 140 * k, yBot - yTop + 60 * k);
    // the floors: the two whole ones big, nine small marks between
    for (let i = 0; i <= 10; i += 1) {
      const v = B.lower + (B.upper - B.lower) * (i / 10); const y = Y(v); const whole = i === 0 || i === 10;
      ctx.strokeStyle = whole ? INK : 'rgba(23,50,87,0.35)'; ctx.lineWidth = (whole ? 4 : 1.5) * k;
      ctx.beginPath(); ctx.moveTo(shaftX - (whole ? 90 : 70) * k, y); ctx.lineTo(shaftX + (whole ? 90 : 70) * k, y); ctx.stroke();
      if (whole) this.words(ctx, `الدور ${this.num(v)}`, shaftX + (this.dir === 'rtl' ? -170 : 170) * k, y, 24 * k, INK, { weight: 900 });
    }
    // the middle line
    if (B.half) {
      const a = b.op === 'half' ? sub(u, 0.05, 0.5) : 1; const y = Y(B.mid);
      ctx.save(); ctx.globalAlpha = a; ctx.setLineDash([10 * k, 8 * k]); ctx.strokeStyle = C.red; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.moveTo(shaftX - 120 * k, y); ctx.lineTo(shaftX + 120 * k, y); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.globalAlpha = a; this.words(ctx, `النص ${this.num(B.mid)}`, shaftX + (this.dir === 'rtl' ? 190 : -190) * k, y, 20 * k, C.red, { weight: 900 }); ctx.restore();
    }
    // the lift: from where it was to where it is now
    const from = this.from?.at ?? B.value; const to = B.at;
    const p = b.op === 'ride' ? ease(sub(u, 0.1, 0.8)) : 1;
    const v = b.op === 'ride' ? lerp(from, to, p) : to;
    const y = Y(v) - 26 * k; const w = 90 * k; const h = 52 * k;
    ctx.fillStyle = '#fff3c4'; ctx.strokeStyle = C.orange; ctx.lineWidth = 3 * k;
    this.rrect(ctx, shaftX - w / 2, y - h / 2, w, h, 8 * k); ctx.fill(); ctx.stroke();
    this.words(ctx, this.num(B.value), shaftX, y, 22 * k, INK, { weight: 900 });
    if (B.done) this.words(ctx, `≈ ${this.num(B.target)}`, shaftX, ch * 0.95, 30 * k, C.green, { weight: 900, halo: true });
    if (b.op === 'done') this.confetti(ctx, u);
    drawHelper(ctx, this.dir === 'rtl' ? cw * 0.18 : cw * 0.82, ch * 0.62, 100 * k, { pose: b.op === 'ride' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', t: this.t, face: this.dir === 'rtl' ? 1 : -1, color: C.green });
    this.focus = { x: shaftX, y };
  },
};

export const TEACH_PAINTERS = { factors: 'drawFactors', rounding: 'drawRounding' };

/** Adds the painters to LiveExplain's prototype (once). */
export function installTeachPainters(Cls) {
  for (const [name, f] of Object.entries(P)) if (!Cls.prototype[name]) Cls.prototype[name] = f;
}
