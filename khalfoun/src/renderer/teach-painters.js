// Khalfoun 3.35: the painters for core/teach-scenes.js (the factor tree and the rounding lift),
// installed on LiveExplain like the lesson library's painters: one canvas, drawn only while it moves.

import { drawHelper } from './live-explain.js';
import { SAFE } from '../core/safe-colors.js';
import { numWord } from '../core/maths-scenes.js';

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
    const num = (v) => numWord(v, { digits: this.digits() }, 6); // every decimal: the drawing says what he says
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
      if (whole) this.words(ctx, `الدور ${num(v)}`, shaftX + (this.dir === 'rtl' ? -170 : 170) * k, y, 24 * k, INK, { weight: 900 });
    }
    // the middle line
    if (B.half) {
      const a = b.op === 'half' ? sub(u, 0.05, 0.5) : 1; const y = Y(B.mid);
      ctx.save(); ctx.globalAlpha = a; ctx.setLineDash([10 * k, 8 * k]); ctx.strokeStyle = C.red; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.moveTo(shaftX - 120 * k, y); ctx.lineTo(shaftX + 120 * k, y); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.globalAlpha = a; this.words(ctx, `النص ${num(B.mid)}`, shaftX + (this.dir === 'rtl' ? 190 : -190) * k, y, 20 * k, C.red, { weight: 900 }); ctx.restore();
    }
    // the lift: from where it was to where it is now
    const from = this.from?.at ?? B.value; const to = B.at;
    const p = b.op === 'ride' ? ease(sub(u, 0.1, 0.8)) : 1;
    const v = b.op === 'ride' ? lerp(from, to, p) : to;
    const y = Y(v) - 26 * k; const w = 90 * k; const h = 52 * k;
    ctx.fillStyle = '#fff3c4'; ctx.strokeStyle = C.orange; ctx.lineWidth = 3 * k;
    this.rrect(ctx, shaftX - w / 2, y - h / 2, w, h, 8 * k); ctx.fill(); ctx.stroke();
    this.words(ctx, num(B.value), shaftX, y, 22 * k, INK, { weight: 900 });
    if (B.done) this.words(ctx, `≈ ${num(B.target)}`, shaftX, ch * 0.95, 30 * k, C.green, { weight: 900, halo: true });
    if (b.op === 'done') this.confetti(ctx, u);
    drawHelper(ctx, this.dir === 'rtl' ? cw * 0.18 : cw * 0.82, ch * 0.62, 100 * k, { pose: b.op === 'ride' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', t: this.t, face: this.dir === 'rtl' ? 1 : -1, color: C.green });
    this.focus = { x: shaftX, y };
  },

  // ------------------------------------------------------------------ 3.36 the Galton board
  drawGalton(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const rows = B.rows; const bins = rows + 1;
    const top = ch * 0.1; const pegH = ch * 0.42; const binTop = top + pegH + 16 * k; const binBot = ch * 0.92;
    const w = Math.min(cw * 0.6, bins * 56 * k); const x0 = cw * 0.5 - w / 2; const bw = w / bins;
    const pegX = (r, i) => cw * 0.5 + (i - r / 2) * bw; const pegY = (r) => top + (r + 1) * (pegH / (rows + 1));
    ctx.fillStyle = INK;
    for (let r = 0; r < rows; r += 1) for (let i = 0; i <= r; i += 1) { ctx.beginPath(); ctx.arc(pegX(r, i), pegY(r), 4 * k, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2 * k;
    for (let i = 0; i <= bins; i += 1) { ctx.beginPath(); ctx.moveTo(x0 + i * bw, binTop); ctx.lineTo(x0 + i * bw, binBot); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(x0, binBot); ctx.lineTo(x0 + w, binBot); ctx.stroke();
    const before = this.from?.dropped ?? 0; const now = B.dropped;
    const landed = b.op === 'drop' ? Math.floor(lerp(before, now, sub(u, 0, 0.85))) : now;
    const counts = Array(bins).fill(0);
    for (let i = 0; i < landed; i += 1) counts[B.paths[i].reduce((a, c) => a + c, 0)] += 1;
    const most = Math.max(1, ...B.bins); const r = Math.min(bw * 0.4, ((binBot - binTop) / most) * 0.5, 9 * k);
    for (let j = 0; j < bins; j += 1) for (let c = 0; c < counts[j]; c += 1) {
      ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(x0 + (j + 0.5) * bw, binBot - r - c * r * 1.9, r, 0, Math.PI * 2); ctx.fill();
    }
    // one ball on its way down while dropping
    if (b.op === 'drop' && landed < now) {
      const path = B.paths[landed]; const f = (u * 12) % 1; const row = Math.min(rows - 1, Math.floor(((u * 12) % rows)));
      const right = path.slice(0, row).reduce((a, c) => a + c, 0);
      ctx.fillStyle = C.orange; ctx.beginPath(); ctx.arc(lerp(pegX(row, right), pegX(row, right) + (path[row] ? bw / 2 : -bw / 2), f), lerp(pegY(row) - 12 * k, pegY(row) + 12 * k, f), 7 * k, 0, Math.PI * 2); ctx.fill();
    }
    if (B.curve) {
      ctx.save(); ctx.globalAlpha = b.op === 'curve' ? sub(u, 0.1, 0.6) : 1; ctx.strokeStyle = C.red; ctx.lineWidth = 3 * k; ctx.beginPath();
      const total = B.bins.reduce((a, c) => a + c, 0); const peak = Math.max(...B.bins);
      for (let j = 0; j <= 40; j += 1) {
        const xj = (j / 40) * rows; let c = 1; for (let i = 1; i <= Math.round(xj); i += 1) c = (c * (rows - i + 1)) / i;
        const expect = (total * c) / 2 ** rows; const yy = binBot - (expect / Math.max(peak, 1)) * peak * r * 1.9;
        const xx = x0 + (xj + 0.5) * bw; if (j) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy);
      }
      ctx.stroke(); ctx.restore();
    }
    if (b.op === 'done') this.confetti(ctx, u);
    drawHelper(ctx, this.dir === 'rtl' ? cw * 0.12 : cw * 0.88, ch * 0.62, 100 * k, { pose: b.op === 'drop' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', t: this.t, face: this.dir === 'rtl' ? 1 : -1, color: C.purple });
    this.focus = { x: cw * 0.5, y: binTop };
  },

  // ------------------------------------------------------------------ 3.36 the mean as a balance
  drawMeanbeam(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const span = B.hi - B.lo; const pad = span * 0.12;
    const x0 = cw * 0.12; const x1 = cw * 0.88; const X = (v) => lerp(x0, x1, (v - B.lo + pad) / (span + 2 * pad));
    const fromPivot = this.from?.pivot ?? B.pivot; const pivot = b.op === 'slide' ? lerp(fromPivot, B.pivot, ease(sub(u, 0.05, 0.85))) : B.pivot;
    const torque = B.values.reduce((a, v) => a + (v - pivot), 0);
    const tilt = Math.max(-0.22, Math.min(0.22, (torque / (span * B.values.length)) * 0.9)) * (b.op === 'show' ? sub(u, 0.4, 1) : 1);
    const py = ch * 0.62; const px = X(pivot);
    ctx.fillStyle = C.orange; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 22 * k, py + 40 * k); ctx.lineTo(px + 22 * k, py + 40 * k); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(px, py); ctx.rotate(this.dir === 'rtl' ? -tilt : tilt);
    ctx.fillStyle = '#c99a5b'; ctx.fillRect(x0 - px - 20 * k, -8 * k, x1 - x0 + 40 * k, 12 * k);
    const seen = new Map();
    for (const v of B.values) {
      const n = seen.get(v) || 0; seen.set(v, n + 1); const x = X(v) - px;
      ctx.fillStyle = C.blue; this.rrect(ctx, x - 16 * k, -8 * k - (n + 1) * 30 * k, 32 * k, 28 * k, 6 * k); ctx.fill();
      this.words(ctx, this.num(v), x, -8 * k - (n + 0.5) * 30 * k, 16 * k, '#ffffff', { weight: 900 });
      if (B.dist) { ctx.strokeStyle = v >= pivot ? C.green : C.red; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(0, 22 * k + n * 6 * k); ctx.lineTo(x, 22 * k + n * 6 * k); ctx.stroke(); }
    }
    ctx.restore();
    this.words(ctx, `الركيزة عند ${this.num(Math.round(pivot * 100) / 100)}`, px, py + 64 * k, 20 * k, INK, { weight: 900, halo: true });
    if (b.op === 'done') this.confetti(ctx, u);
    this.focus = { x: px, y: py };
  },

  // ------------------------------------------------------------------ 3.36 the falaj tank
  drawFalaj(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const B = b.state;
    const fromLevel = this.from?.level ?? B.start; const level = b.op === 'fill' ? lerp(fromLevel, B.level, ease(sub(u, 0.05, 0.9))) : B.level;
    const fromT = this.from?.t ?? 0; const tt = b.op === 'fill' ? lerp(fromT, B.t, ease(sub(u, 0.05, 0.9))) : B.t;
    const tx = cw * 0.38; const tw = cw * 0.24; const ty = ch * 0.2; const th = ch * 0.62;
    // the channel and the falling water
    ctx.fillStyle = '#b98a52'; ctx.fillRect(tx - cw * 0.22, ty - 26 * k, cw * 0.24, 16 * k);
    if (b.op === 'fill') { ctx.fillStyle = 'rgba(47,111,209,0.7)'; ctx.fillRect(tx + 6 * k, ty - 12 * k, 10 * k + Math.sin(t * 20) * 2 * k, th * (1 - level / B.capacity) + 12 * k); }
    const wh = th * (level / B.capacity);
    ctx.fillStyle = 'rgba(47,111,209,0.55)'; ctx.fillRect(tx, ty + th - wh, tw, wh);
    ctx.strokeStyle = INK; ctx.lineWidth = 4 * k; ctx.strokeRect(tx, ty, tw, th);
    this.words(ctx, `${this.num(Math.round(level))} لتر`, tx + tw / 2, ty + th - Math.max(wh, 30 * k) / 2, 22 * k, INK, { weight: 900, halo: true });
    this.words(ctx, `السعة ${this.num(B.capacity)}`, tx + tw / 2, ty - 44 * k, 18 * k, INK, { weight: 800 });
    const sx = this.dir === 'rtl' ? cw * 0.8 : cw * 0.2;
    this.words(ctx, `الدقيقة ${this.num(Math.round(tt * 10) / 10)}`, sx, ch * 0.3, 26 * k, C.purple, { weight: 900 });
    if (B.eq) this.maths(ctx, `${B.start} + ${B.rate}n`, sx, ch * 0.44, 30 * k, C.red);
    if (b.op === 'done') this.confetti(ctx, u);
    this.focus = { x: tx + tw / 2, y: ty + th - wh };
  },
};

export const TEACH_PAINTERS = { factors: 'drawFactors', rounding: 'drawRounding', galton: 'drawGalton', meanbeam: 'drawMeanbeam', falaj: 'drawFalaj' };

/** Adds the painters to LiveExplain's prototype (once). */
export function installTeachPainters(Cls) {
  for (const [name, f] of Object.entries(P)) if (!Cls.prototype[name]) Cls.prototype[name] = f;
}
