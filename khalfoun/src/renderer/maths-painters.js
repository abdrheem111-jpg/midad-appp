// Khalfoun 3.18: the painters for the lesson library's scenes (core/maths-scenes.js) and the lesson's own
// beats (opening card, worked example on a chalkboard, the check question with four choices). They are
// installed on LiveExplain (renderer/live-explain.js) so every scene plays in the same card with the same
// controls, voice, pauses and Khalfoun reactions. Same rules as 3.16: one canvas, ≤ 30 frames a second,
// drawn only while something moves; reduced effects drop the surprises.

import { SAFE, SAFE_SERIES } from '../core/safe-colors.js';
import { drawHelper } from './live-explain.js';
import { graphValue, graphText, termOf, matrixResult, CHANCE_COLORS } from '../core/maths-scenes.js';
import { tween as tweenT } from '../core/transform2d.js';
import { F as FIGURE } from './figure-painter.js';
import { WAYS_OPS, WAYS_PAINT } from './ways-painter.js';

const TAU = Math.PI * 2;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const lerp = (a, b, t) => a + (b - a) * t;
const sub = (u, a, b) => clamp01((u - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const backOut = (t) => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const bump = (t) => Math.sin(Math.PI * clamp01(t));
const AR = '٠١٢٣٤٥٦٧٨٩';
const INK = '#173257';
const CLASSIC = Object.freeze({ red: '#e0483e', blue: '#2f6fd1', green: '#23935a', yellow: '#f2b51b', orange: '#f08a24', purple: '#7d4fd8', teal: '#16948f' });
const COLORS = { ...CLASSIC };
const SPIN = ['#e0483e', '#2f6fd1', '#23935a', '#f2b51b'];
const HELPERS = ['#2f6fd1', '#d23b3b', '#23935a'];

/**
 * 3.31: the colour-blind-safe palette (core/safe-colors.js) or the old bright one. The drawings
 * read these objects every frame, so switching takes effect at once.
 */
export function useSafeColors(on = true) {
  Object.assign(COLORS, on ? { ...CLASSIC, ...Object.fromEntries(Object.keys(CLASSIC).map((k) => [k, SAFE[k]])) } : CLASSIC);
  SPIN.splice(0, 4, ...(on ? SAFE_SERIES.slice(0, 4) : ['#e0483e', '#2f6fd1', '#23935a', '#f2b51b']));
  HELPERS.splice(0, 3, ...(on ? [SAFE.blue, SAFE.red, SAFE.green] : ['#2f6fd1', '#d23b3b', '#23935a']));
  return { ...COLORS };
}
const LETTERS = ['أ', 'ب', 'ج', 'د'];

/** «3x - 5» inside an Arabic line: س، Arabic digits, a real minus. */
function arabicText(s, digits) {
  const t = String(s).replace(/\bx\b/g, 'س').replace(/\by\b/g, 'ص').replace(/(\d)x\b/g, '$1س').replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\*/g, '×').replace(/(^|[\s(])-(?=\d)/g, '$1−');
  return digits === 'latin' ? t : t.replace(/[0-9]/g, (d) => AR[d]).replace(/(\d)\.(\d)/g, '$1٫$2');
}

const BOOK = { C: 'مح', A: 'م', V: 'ح', L: 'ل', T: 'ح', f: 'د', r: 'نق', n: 'ن', m: 'م', P: 'ل' };
/** «C = 2 × π × r» → «مح = ٢ × π × نق» (a, b, c, x, y stay: the typesetter turns them into أ ب ج س ص). */
function arabicLetters(s) { return String(s).replace(/d\/dx\s*/g, 'مشتقة ').replace(/\b([CAVLTfrnmP])(?=\b|\d|')/g, (k) => BOOK[k]).replace(/(\d)([nr])\b/g, (m, d, k) => d + BOOK[k]); }

const M = {
  /** Arabic words with maths inside (questions, labels). */
  text(ctx, s, x, y, size, color = INK, o = {}) { this.words(ctx, arabicText(s, this.digits()), x, y, size, color, o); },

  /** A soft rounded panel. */
  panel(ctx, x, y, w, h, fill = 'rgba(255,255,255,0.92)', stroke = 'rgba(23,50,87,0.18)') {
    ctx.save(); ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 2 * this.k; this.rrect(ctx, x, y, w, h, 14 * this.k); ctx.fill(); ctx.stroke(); ctx.restore();
  },

  helperAt(ctx, x, y, h, pose, color = HELPERS[0], face = -1, extra = {}) { return drawHelper(ctx, x, y, h, { pose, t: this.t, face, color, ...extra }); },

  // ------------------------------------------------------------------ angle

  drawAngle(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const full = B.mode === 'point' || (B.mode === 'measure' && B.deg > 180);
    const ox = cw * 0.5; const oy = full ? ch * 0.55 : ch * 0.8; const R = Math.min(cw * 0.3, full ? ch * 0.36 : ch * 0.62);
    const rayT = b.op === 'rotate' ? ease(sub(u, 0.05, 0.85)) : B.ray;
    const a = (B.deg * rayT * Math.PI) / 180;
    // the protractor
    ctx.save();
    ctx.fillStyle = 'rgba(47,111,209,0.08)'; ctx.strokeStyle = 'rgba(47,111,209,0.55)'; ctx.lineWidth = 2.5 * k;
    ctx.beginPath(); if (full) ctx.arc(ox, oy, R * 1.08, 0, TAU); else { ctx.arc(ox, oy, R * 1.08, Math.PI, TAU); ctx.closePath(); } ctx.fill(); ctx.stroke();
    for (let d = 0; d <= (full ? 350 : 180); d += 10) {
      const r = (d * Math.PI) / 180; const long = d % 30 === 0;
      const c = Math.cos(r); const s = -Math.sin(r);
      ctx.lineWidth = (long ? 2.2 : 1.2) * k; ctx.beginPath(); ctx.moveTo(ox + c * R * 1.08, oy + s * R * 1.08); ctx.lineTo(ox + c * R * (long ? 0.95 : 1.0), oy + s * R * (long ? 0.95 : 1.0)); ctx.stroke();
      if (long && (B.mode === 'measure' || B.mode === 'point')) this.words(ctx, this.num(d), ox + c * R * 0.85, oy + s * R * 0.85, 17 * k, 'rgba(47,111,209,0.9)', { weight: 800 });
    }
    ctx.restore();
    const ray = (ang, color, w = 5) => { ctx.strokeStyle = color; ctx.lineWidth = w * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(ang) * R, oy - Math.sin(ang) * R); ctx.stroke(); };
    const arc = (a0, a1, r, color, alpha = 0.35) => { ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.arc(ox, oy, r, -a1, -a0); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = color; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(ox, oy, r, -a1, -a0); ctx.stroke(); ctx.restore(); };
    const label = (ang, text, color, r = 0.42) => this.words(ctx, text, ox + Math.cos(ang) * R * r, oy - Math.sin(ang) * R * r, 30 * k, color, { weight: 900, halo: true });
    if (B.mode === 'vertical') {
      // two lines crossing like scissors: they open to the angle
      const L1 = 0; const L2 = a;
      for (const ang of [L1, L2]) { ctx.strokeStyle = INK; ctx.lineWidth = 5 * k; ctx.beginPath(); ctx.moveTo(ox - Math.cos(ang) * R * 1.05, oy + Math.sin(ang) * R * 1.05); ctx.lineTo(ox + Math.cos(ang) * R * 1.05, oy - Math.sin(ang) * R * 1.05); ctx.stroke(); }
      if (B.arc || b.op === 'rotate') { arc(0, a, R * 0.3, COLORS.blue); if (B.label || b.op === 'rotate') label(a / 2, `${this.num(Math.round(B.deg * rayT))}°`, COLORS.blue, 0.5); }
      if (B.other) {
        const v = b.op === 'other' ? sub(u, 0.2, 0.7) : 1;
        ctx.save(); ctx.globalAlpha = v;
        arc(Math.PI, Math.PI + a, R * 0.3, COLORS.blue); label(Math.PI + a / 2, `${this.num(B.deg)}°`, COLORS.blue, 0.5);
        arc(a, Math.PI, R * 0.22, COLORS.orange, 0.25); label((a + Math.PI) / 2, `${this.num(180 - B.deg)}°`, COLORS.orange, 0.5);
        ctx.restore();
      }
      this.focus = { x: ox + Math.cos(a / 2) * R * 0.4, y: oy - Math.sin(a / 2) * R * 0.4 };
    } else {
      ray(0, INK);
      if (B.mode === 'line') { ctx.strokeStyle = INK; ctx.lineWidth = 5 * k; ctx.beginPath(); ctx.moveTo(ox - R, oy); ctx.lineTo(ox, oy); ctx.stroke(); }
      if (B.arc || b.op === 'rotate') arc(0, a, R * 0.32, COLORS.blue);
      ray(a, COLORS.red);
      if (B.label || b.op === 'rotate') label(a / 2, `${this.num(Math.round(B.deg * rayT))}°`, COLORS.blue);
      if (B.other) {
        const whole = B.mode === 'line' ? Math.PI : TAU; const v = b.op === 'other' ? ease(sub(u, 0.15, 0.75)) : 1;
        const a2 = lerp(a, whole, v);
        arc(a, a2, R * 0.24, COLORS.orange, 0.3);
        if (v > 0.6) label((a + whole) / 2, `${this.num((B.mode === 'line' ? 180 : 360) - B.deg)}°`, COLORS.orange, 0.36);
      }
      // a helper pushes the ray (or hangs on its tip, the surprise)
      const tip = { x: ox + Math.cos(a) * R, y: oy - Math.sin(a) * R };
      const hang = b.surprise === 'hang' && b.op === 'rotate' && u > 0.3 && u < 0.95 && !this.calm();
      if (hang) this.helperAt(ctx, tip.x, tip.y + 92 * k, 92 * k, 'hang', HELPERS[1], 1);
      else this.helperAt(ctx, cw * (this.dir === 'rtl' ? 0.86 : 0.14), oy + (full ? R * 0.6 : 0), 120 * k, b.op === 'rotate' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[1], this.dir === 'rtl' ? -1 : 1);
      this.focus = tip;
    }
    // the centre
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ox, oy, 6 * k, 0, TAU); ctx.fill();
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ triangle

  drawTriangle(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    if (B.mode === 'sum') return this.drawTriangleSum(ctx, u);
    const p = B.a; const q = B.b; const c = B.c;
    const withSquares = B.mode !== 'trig';
    // model units: right angle at origin, p along x, q up
    const box = withSquares ? { x0: -q, x1: p + q, y0: -p, y1: q + p } : { x0: -0.6, x1: p + 0.6, y0: -0.8, y1: q + 0.6 };
    if (B.mode === 'trig') { box.x1 = q + 0.6; box.y1 = p + 0.6; }
    const s = Math.min((cw * 0.6) / (box.x1 - box.x0), (ch * 0.8) / (box.y1 - box.y0));
    const cx = cw * 0.46 - ((box.x0 + box.x1) / 2) * s; const cy = ch * 0.5 + ((box.y0 + box.y1) / 2) * s;
    const P = (x, y) => ({ x: cx + x * s, y: cy - y * s });
    if (B.mode === 'trig') {
      // base (adjacent) q along x, opposite p up; angle هـ at the far end of the base
      const A = P(0, 0); const Bp = P(q, 0); const C = P(0, p);
      const mark = b.op === 'mark' ? ease(sub(u, 0, 0.8)) : B.mark;
      const side = (P1, P2, color, w) => { ctx.strokeStyle = color; ctx.lineWidth = w * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(P1.x, P1.y); ctx.lineTo(P2.x, P2.y); ctx.stroke(); };
      ctx.fillStyle = 'rgba(47,111,209,0.07)'; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(Bp.x, Bp.y); ctx.lineTo(C.x, C.y); ctx.closePath(); ctx.fill();
      side(A, Bp, mark ? COLORS.blue : INK, 6); side(A, C, mark ? COLORS.red : INK, 6); side(Bp, C, mark ? COLORS.green : INK, 6);
      ctx.strokeStyle = INK; ctx.lineWidth = 2 * k; const r = 16 * k; ctx.strokeRect(A.x, A.y - r, r, r);
      ctx.strokeStyle = COLORS.purple; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(Bp.x, Bp.y, 40 * k, Math.PI, Math.PI + Math.atan2(p, q)); ctx.stroke();
      this.words(ctx, 'هـ', Bp.x - 62 * k, Bp.y - 16 * k, 26 * k, COLORS.purple, { weight: 900 });
      const lab = (P1, P2, txt, color, off) => { const mx = (P1.x + P2.x) / 2; const my = (P1.y + P2.y) / 2; this.words(ctx, txt, mx + off[0] * k, my + off[1] * k, 22 * k, color, { weight: 900, halo: true }); };
      lab(A, Bp, `${mark > 0.5 ? 'المجاور ' : ''}${this.num(q)}`, COLORS.blue, [0, 26]);
      lab(A, C, `${mark > 0.5 ? 'المقابل ' : ''}${this.num(p)}`, COLORS.red, [-58, 0]);
      lab(Bp, C, `${mark > 0.5 ? 'الوتر ' : ''}${this.num(c)}`, COLORS.green, [40, -22]);
      if (B.ratio || b.op === 'ratio') {
        const fn = { sin: ['جا', p, c], cos: ['جتا', q, c], tan: ['ظا', p, q] }[B.fn];
        ctx.save(); ctx.globalAlpha = b.op === 'ratio' ? sub(u, 0.2, 0.6) : 1;
        const x = this.dir === 'rtl' ? cw * 0.82 : cw * 0.18;
        this.panel(ctx, x - 110 * k, ch * 0.18, 220 * k, 140 * k);
        this.words(ctx, `${fn[0]} هـ =`, x, ch * 0.18 + 34 * k, 28 * k, COLORS.purple, { weight: 900 });
        this.maths(ctx, `${fn[1]}/${fn[2]}`, x, ch * 0.18 + 92 * k, 40 * k, INK);
        ctx.restore();
      }
      this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.9 : cw * 0.1, ch * 0.94, 120 * k, b.op === 'mark' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[0], this.dir === 'rtl' ? -1 : 1);
      this.focus = { x: Bp.x, y: Bp.y };
      if (b.op === 'done') this.confetti(ctx, u);
      return;
    }
    const A = P(0, 0); const Bp = P(p, 0); const C = P(0, q);
    const grow = b.op === 'squares' ? ease(sub(u, 0, 0.8)) : B.squares;
    // the squares: on AB (below), on AC (left), on BC (outward)
    const sqOn = (P1, P2, n, fill, level, label) => {
      if (grow <= 0) return;
      const dx = P2.x - P1.x; const dy = P2.y - P1.y; const nx = -dy; const ny = dx; // outward: the triangle runs clockwise on the canvas (y down)
      const P3 = { x: P2.x + nx * grow, y: P2.y + ny * grow }; const P4 = { x: P1.x + nx * grow, y: P1.y + ny * grow };
      ctx.save();
      ctx.beginPath(); ctx.moveTo(P1.x, P1.y); ctx.lineTo(P2.x, P2.y); ctx.lineTo(P3.x, P3.y); ctx.lineTo(P4.x, P4.y); ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
      ctx.save(); ctx.clip();
      // the water level inside (from the side touching the triangle outward)
      if (level > 0) {
        ctx.fillStyle = fill; ctx.globalAlpha = 0.75;
        const L1 = { x: P1.x + nx * grow * level, y: P1.y + ny * grow * level }; const L2 = { x: P2.x + nx * grow * level, y: P2.y + ny * grow * level };
        ctx.beginPath(); ctx.moveTo(P1.x, P1.y); ctx.lineTo(P2.x, P2.y); ctx.lineTo(L2.x, L2.y); ctx.lineTo(L1.x, L1.y); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // unit grid (when the side is a small whole number)
      if (n <= 16 && Number.isInteger(n)) {
        ctx.strokeStyle = 'rgba(23,50,87,0.18)'; ctx.lineWidth = 1;
        for (let i = 1; i < n; i += 1) {
          const t = i / n;
          ctx.beginPath(); ctx.moveTo(P1.x + dx * t, P1.y + dy * t); ctx.lineTo(P4.x + dx * t, P4.y + dy * t); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(P1.x + nx * grow * t, P1.y + ny * grow * t); ctx.lineTo(P2.x + nx * grow * t, P2.y + ny * grow * t); ctx.stroke();
        }
      }
      ctx.restore();
      ctx.strokeStyle = fill; ctx.lineWidth = 3 * k; ctx.stroke();
      ctx.restore();
      if (grow > 0.7 && label) this.words(ctx, label, (P1.x + P3.x) / 2, (P1.y + P3.y) / 2, 26 * k, INK, { weight: 900, halo: true });
    };
    const pour = b.op === 'pour' ? ease(sub(u, 0.1, 0.9)) : B.pour;
    const leg = B.mode === 'leg';
    // pyth: the two small squares empty into the big one; leg: the big one fills the known small one, the rest is the unknown
    const pp = Math.round(p * p); const qq = Math.round(q * q); const cc = Math.round(c * c);
    const sq = (v) => this.num(v);
    sqOn(A, Bp, p, COLORS.blue, leg ? 1 : 1 - pour, `${this.num(p)}² = ${sq(pp)}`.replace(/^(.*)$/, (m) => m));
    sqOn(C, A, Number.isInteger(q) ? q : 99, COLORS.orange, leg ? pour : 1 - pour, leg && pour < 0.5 ? '؟' : `${Number.isInteger(q) ? this.num(q) : `√${this.num(qq)}`}² = ${sq(qq)}`);
    sqOn(Bp, C, Number.isInteger(c) ? c : 99, COLORS.green, leg ? 1 - pour * (qq / cc) : pour, leg ? `${Number.isInteger(c) ? this.num(c) : ''}² = ${sq(cc)}` : pour > 0.5 || B.label ? `${sq(cc)}` : 'جـ² = ؟');
    // the triangle on top
    ctx.fillStyle = '#fff6df'; ctx.strokeStyle = INK; ctx.lineWidth = 4 * k; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(Bp.x, Bp.y); ctx.lineTo(C.x, C.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    const r = Math.min(16 * k, s * 0.3); ctx.lineWidth = 2 * k; ctx.strokeRect(A.x, A.y - r, r, r);
    // drops flying from the small squares into the big one
    if (b.op === 'pour' && u > 0.1 && u < 0.9 && !this.calm()) {
      for (let i = 0; i < 6; i += 1) {
        const t = (u * 3 + i / 6) % 1; const from = i % 2 ? P(p / 2, -p / 2) : P(-q / 2, q / 2); const to = P(p / 2 + q / 2, q / 2 + p / 2);
        ctx.fillStyle = i % 2 ? COLORS.blue : COLORS.orange; ctx.beginPath(); ctx.arc(lerp(from.x, to.x, t), lerp(from.y, to.y, t) - bump(t) * 40 * k, 5 * k, 0, TAU); ctx.fill();
      }
    }
    if (B.label) {
      const ans = leg ? (Number.isInteger(q) ? this.num(q) : `√${this.num(qq)}`) : Number.isInteger(c) ? this.num(c) : `√${this.num(cc)}`;
      const mid = leg ? { x: (A.x + C.x) / 2 - 30 * k, y: (A.y + C.y) / 2 } : { x: (Bp.x + C.x) / 2 - 18 * k, y: (Bp.y + C.y) / 2 - 18 * k };
      this.words(ctx, `${leg ? 'ب' : 'جـ'} = ${ans}`, mid.x, mid.y, 30 * k, COLORS.red, { weight: 900, halo: true });
    }
    this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.9 : cw * 0.1, ch * 0.95, 120 * k, b.op === 'pour' ? 'pour' : b.op === 'done' ? 'cheer' : b.op === 'squares' ? 'point' : 'stand', HELPERS[2], this.dir === 'rtl' ? -1 : 1);
    this.focus = P(p / 2 + q / 2, q / 2 + p / 2);
    if (b.op === 'done') this.confetti(ctx, u);
  },

  drawTriangleSum(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const rad = (d) => (d * Math.PI) / 180;
    // a triangle with angles A (left), B (right), C (top), base 1
    const base = Math.min(cw * 0.5, ch * 0.9);
    const ax = cw * 0.5 - base / 2; const ay = ch * 0.85;
    const bx = ax + base; const by = ay;
    const ta = Math.tan(rad(B.A)); const tb = Math.tan(rad(B.B));
    const hx = (tb * base) / (ta + tb); const hy = hx * ta;
    const sc = Math.min(1, (ch * 0.62) / hy);
    const V = [{ x: ax, y: ay }, { x: bx, y: by }, { x: ax + hx, y: ay - hy * sc }];
    if (sc < 1) { V[2].x = ax + hx; V[2].y = ay - hy * sc; }
    const angles = [B.A, B.B, B.C]; const cols = [COLORS.red, COLORS.blue, COLORS.green];
    ctx.fillStyle = '#fff6df'; ctx.strokeStyle = INK; ctx.lineWidth = 4 * k; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(V[0].x, V[0].y); ctx.lineTo(V[1].x, V[1].y); ctx.lineTo(V[2].x, V[2].y); ctx.closePath(); ctx.fill(); ctx.stroke();
    // direction of each corner's angle (start, sweep), measured in canvas angles
    const dirOf = (P, Q) => Math.atan2(Q.y - P.y, Q.x - P.x);
    const corner = (i) => { const P = V[i]; const a1 = dirOf(P, V[(i + 1) % 3]); const a2 = dirOf(P, V[(i + 2) % 3]); let s0 = Math.min(a1, a2); let s1 = Math.max(a1, a2); if (s1 - s0 > Math.PI) [s0, s1] = [s1, s0 + TAU]; return { P, s0, s1 }; };
    const tear = b.op === 'tear' ? ease(sub(u, 0, 0.7)) : B.tear;
    const line = b.op === 'line' ? ease(sub(u, 0.1, 0.85)) : B.line;
    // the straight line where the corners meet: centred above the triangle
    const L = { x: cw * (this.dir === 'rtl' ? 0.24 : 0.76), y: ch * 0.36 };
    let acc = 0;
    const r = 46 * k;
    for (let i = 0; i < 3; i += 1) {
      const c = corner(i);
      // the corner's target: a wedge on the line, one after another (180° in total)
      const t0 = Math.PI + rad(acc); acc += angles[i];
      const lift = tear * 14 * k * (1 - line);
      const mx = (c.s0 + c.s1) / 2;
      const px = lerp(c.P.x + Math.cos(mx) * lift, L.x, line); const py = lerp(c.P.y + Math.sin(mx) * lift, L.y, line);
      const s0 = lerp(c.s0, t0, line); const s1 = lerp(c.s1, t0 + rad(angles[i]), line);
      ctx.save(); ctx.fillStyle = cols[i]; ctx.globalAlpha = tear > 0 ? 0.85 : 0.35; ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, r, s0, s1); ctx.closePath(); ctx.fill(); ctx.restore();
      const lx = px + Math.cos((s0 + s1) / 2) * r * 1.5; const ly = py + Math.sin((s0 + s1) / 2) * r * 1.5;
      const known = i < 2 || B.label;
      this.words(ctx, known ? `${this.num(angles[i])}°` : '؟', lx, ly, 22 * k, cols[i], { weight: 900, halo: true });
    }
    if (line > 0.6) { ctx.strokeStyle = INK; ctx.lineWidth = 3 * k; ctx.setLineDash([8 * k, 6 * k]); ctx.beginPath(); ctx.moveTo(L.x - r * 1.9, L.y); ctx.lineTo(L.x + r * 1.9, L.y); ctx.stroke(); ctx.setLineDash([]); this.words(ctx, `${this.num(180)}°`, L.x, L.y + 26 * k, 26 * k, INK, { weight: 900, halo: true }); }
    this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.88 : cw * 0.12, ch * 0.95, 120 * k, b.op === 'tear' ? 'cut' : b.op === 'line' ? 'carry' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[1], this.dir === 'rtl' ? -1 : 1);
    this.focus = line > 0 ? L : V[2];
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ circle

  drawCircle(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const gy = ch * 0.82;
    if (B.mode === 'circumference') {
      const span = cw * 0.84; const R = Math.min(ch * 0.2, span / (2 * Math.PI) * 0.92);
      const x0 = cw * 0.08; const roll = b.op === 'roll' ? ease(sub(u, 0.05, 0.9)) : B.roll;
      const cx = x0 + R + roll * 2 * Math.PI * R; const cy = gy - R;
      this.ground(ctx, gy);
      // the rim laid on the ground (red) and the rest still on the wheel
      ctx.strokeStyle = COLORS.red; ctx.lineWidth = 7 * k; ctx.lineCap = 'round';
      if (roll > 0) { ctx.beginPath(); ctx.moveTo(x0 + R, gy); ctx.lineTo(cx, gy); ctx.stroke(); }
      const rot = roll * TAU;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
      ctx.fillStyle = '#fff6df'; ctx.strokeStyle = INK; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = COLORS.red; ctx.lineWidth = 7 * k; ctx.beginPath(); ctx.arc(0, 0, R, Math.PI / 2, Math.PI / 2 + TAU * (1 - roll)); ctx.stroke();
      for (let i = 0; i < 6; i += 1) { ctx.strokeStyle = 'rgba(23,50,87,0.3)'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos((i * TAU) / 6) * R, Math.sin((i * TAU) / 6) * R); ctx.stroke(); }
      ctx.strokeStyle = COLORS.blue; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.stroke();
      ctx.restore();
      this.words(ctx, `نق = ${this.num(B.r)}`, cx, cy - R - 22 * k, 22 * k, COLORS.blue, { weight: 900, halo: true });
      // the diameters measured along the line
      const dShow = b.op === 'diam' ? sub(u, 0, 0.9) * 3.4 : B.diam ? 3.14159 : 0;
      for (let i = 0; i < Math.ceil(dShow); i += 1) {
        const f = Math.min(1, dShow - i); const len = i === 3 ? 0.14159 * 2 * R * Math.min(1, f / 0.14159) : 2 * R * f;
        const xa = x0 + R + i * 2 * R; const y = gy + 22 * k;
        ctx.strokeStyle = i === 3 ? COLORS.orange : COLORS.blue; ctx.lineWidth = 8 * k; ctx.beginPath(); ctx.moveTo(xa + 3 * k, y); ctx.lineTo(xa + len - 3 * k, y); ctx.stroke();
        this.words(ctx, i === 3 ? 'شوي' : this.num(i + 1), xa + Math.min(len, 2 * R) / 2, y + 22 * k, 20 * k, i === 3 ? COLORS.orange : COLORS.blue, { weight: 900 });
      }
      if (B.label) this.words(ctx, `المحيط = ${this.num(2 * B.r)}π ≈ ${this.num(Math.round(2 * Math.PI * B.r * 100) / 100)}`, cw * 0.5, ch * 0.14, 34 * k, INK, { weight: 900, halo: true });
      const slip = b.surprise === 'slip' && b.op === 'roll' && u > 0.85 && !this.calm();
      this.helperAt(ctx, cx - R - 30 * k, gy, 110 * k, slip ? 'slip' : b.op === 'roll' ? 'walk' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[0], 1, slip ? { rot: -0.4 } : {});
      this.focus = { x: cx, y: gy };
      if (b.op === 'done') this.confetti(ctx, u);
      return;
    }
    if (B.mode === 'area') {
      // the strip is π·R + half a slice wide: keep it inside the card and clear of the helper
      const R = Math.min(ch * 0.28, cw * 0.125); const n = 16;
      const cx0 = cw * 0.2; const cy0 = ch * 0.52;
      const arr = b.op === 'arrange' ? ease(sub(u, 0.05, 0.9)) : B.arrange;
      const slices = b.op === 'slices' ? sub(u, 0, 0.8) : B.slices;
      const w = (Math.PI * R) / (n / 2); // base of each slice on the strip
      const sx = cw * 0.4; const sy = ch * 0.66;
      for (let i = 0; i < n; i += 1) {
        const a0 = (i / n) * TAU; const a1 = ((i + 1) / n) * TAU; const mid = (a0 + a1) / 2;
        const gap = slices * 6 * k;
        // in the circle: apex at the centre, pointing out at mid; on the strip: apex up / down in turns
        const up = i % 2 === 0;
        const tx = sx + (Math.floor(i / 2) + (up ? 0 : 0.5)) * w; const ty = up ? sy : sy - R;
        const ax = lerp(cx0 + Math.cos(mid) * gap, tx + w / 2, arr); const ay = lerp(cy0 + Math.sin(mid) * gap, up ? sy - R : sy, arr);
        const rot = lerp(mid, up ? Math.PI / 2 : -Math.PI / 2, arr);
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(rot - mid);
        ctx.fillStyle = i % 2 ? '#f4c27a' : '#e9a34f'; ctx.strokeStyle = '#a8652a'; ctx.lineWidth = 1.5 * k;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
        void ty;
      }
      if (arr > 0.9) {
        ctx.strokeStyle = COLORS.red; ctx.lineWidth = 3 * k; ctx.setLineDash([7 * k, 5 * k]);
        ctx.strokeRect(sx, sy - R, Math.PI * R + w / 2, R); ctx.setLineDash([]);
        this.words(ctx, `π × ${this.num(B.r)}`, sx + (Math.PI * R) / 2, sy + 26 * k, 24 * k, COLORS.red, { weight: 900 });
        this.words(ctx, this.num(B.r), sx - 22 * k, sy - R / 2, 24 * k, COLORS.red, { weight: 900 });
      }
      if (B.label) this.words(ctx, `المساحة = π × ${this.num(B.r)}² ≈ ${this.num(Math.round(Math.PI * B.r * B.r * 100) / 100)}`, cw * 0.5, ch * 0.12, 32 * k, INK, { weight: 900, halo: true });
      this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.9 : cw * 0.1, ch * 0.95, 115 * k, b.op === 'slices' ? 'cut' : b.op === 'arrange' ? 'carry' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[1], this.dir === 'rtl' ? -1 : 1);
      this.focus = arr > 0.5 ? { x: sx + R, y: sy - R / 2 } : { x: cx0, y: cy0 };
      if (b.op === 'done') this.confetti(ctx, u);
      return;
    }
    // arc: the sector, then the arc straightened on a line
    const R = Math.min(ch * 0.3, cw * 0.18); const cx = cw * 0.3; const cy = ch * 0.48;
    const th = (B.deg * Math.PI) / 180; const show = b.op === 'slices' ? sub(u, 0, 0.8) : B.slices;
    ctx.fillStyle = '#fff6df'; ctx.strokeStyle = INK; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.globalAlpha = 0.25 + 0.5 * show; ctx.fillStyle = COLORS.orange; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, -th * show, 0); ctx.closePath(); ctx.fill(); ctx.restore();
    this.words(ctx, `${this.num(B.deg)}°`, cx + Math.cos(-th / 2) * R * 0.45, cy + Math.sin(-th / 2) * R * 0.45, 24 * k, INK, { weight: 900, halo: true });
    this.words(ctx, `نق = ${this.num(B.r)}`, cx - R * 0.5, cy + 18 * k, 20 * k, COLORS.blue, { weight: 900, halo: true });
    ctx.strokeStyle = COLORS.blue; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - R, cy); ctx.stroke();
    const roll = b.op === 'roll' ? ease(sub(u, 0.1, 0.85)) : B.roll;
    const len = th * R; const lx = cw * 0.56; const ly = ch * 0.78;
    ctx.strokeStyle = COLORS.red; ctx.lineWidth = 7 * k; ctx.lineCap = 'round';
    if (roll < 1) { ctx.beginPath(); ctx.arc(cx, cy, R, -th, 0); ctx.stroke(); }
    if (roll > 0) {
      ctx.beginPath();
      for (let i = 0; i <= 24; i += 1) { const t = i / 24; const a = -th * t; const arcP = { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }; const lineP = { x: lx + Math.min(len, cw * 0.4) * t, y: ly }; const P = { x: lerp(arcP.x, lineP.x, roll), y: lerp(arcP.y, lineP.y, roll) }; if (i) ctx.lineTo(P.x, P.y); else ctx.moveTo(P.x, P.y); }
      ctx.stroke();
    }
    if (B.label) this.words(ctx, `طول القوس ≈ ${this.num(Math.round((B.deg / 360) * 2 * Math.PI * B.r * 100) / 100)}`, lx + Math.min(len, cw * 0.4) / 2, ly - 32 * k, 28 * k, COLORS.red, { weight: 900, halo: true });
    this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.9 : cw * 0.1, ch * 0.95, 110 * k, b.op === 'roll' ? 'carry' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[2], this.dir === 'rtl' ? -1 : 1);
    this.focus = { x: lx, y: ly };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ graph

  graphView(B) {
    let x0 = -5; let x1 = 5;
    const g = B.g;
    if (B.mode === 'quad' || B.mode === 'tangent' || (B.mode === 'area' && g?.f === 'quad')) {
      const vx = -g.b / (2 * g.a); const disc = g.b * g.b - 4 * g.a * g.c;
      let lo = vx - 3; let hi = vx + 3;
      if (disc > 0) { const r = Math.sqrt(disc) / Math.abs(2 * g.a); lo = Math.min(lo, vx - r - 1); hi = Math.max(hi, vx + r + 1); }
      x0 = Math.floor(Math.min(lo, -1)); x1 = Math.ceil(Math.max(hi, 1));
    }
    if (B.mode === 'area') { x0 = Math.min(-1, B.from - 1); x1 = Math.max(B.to + 1.5, 3); }
    if (B.mode === 'exp') { x0 = -3; x1 = 3.5; }
    if (B.mode === 'two') { const x = (B.g2.c - g.c) / (g.m - B.g2.m); x0 = Math.min(-5, Math.floor(x) - 2); x1 = Math.max(5, Math.ceil(x) + 2); }
    let y0 = Infinity; let y1 = -Infinity;
    for (const f of [g, B.g2].filter(Boolean)) for (let i = 0; i <= 40; i += 1) { const v = graphValue(f, x0 + ((x1 - x0) * i) / 40); if (Number.isFinite(v)) { y0 = Math.min(y0, v); y1 = Math.max(y1, v); } }
    y0 = Math.max(Math.min(y0, -1), -30); y1 = Math.min(Math.max(y1, 1), B.mode === 'exp' ? 130 : 40);
    if (y1 - y0 < 8) { const m = (y0 + y1) / 2; y0 = Math.min(y0, m - 4); y1 = Math.max(y1, m + 4); }
    return { x0, x1, y0: Math.floor(y0 - 0.5), y1: Math.ceil(y1 + 0.5) };
  },

  drawGraph(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const B = b.state;
    if (B.mode === 'ray') return this.drawRay(ctx, u);
    const v = this.graphView(B);
    const L = cw * 0.1; const R = cw * 0.76; const T0 = ch * 0.1; const Bt = ch * 0.92;
    const X = (x) => L + ((x - v.x0) / (v.x1 - v.x0)) * (R - L); const Y = (y) => Bt - ((y - v.y0) / (v.y1 - v.y0)) * (Bt - T0);
    // grid and axes
    ctx.save();
    const stepY = Math.max(1, Math.ceil((v.y1 - v.y0) / 12)); const stepX = Math.max(1, Math.ceil((v.x1 - v.x0) / 14));
    ctx.strokeStyle = 'rgba(23,50,87,0.08)'; ctx.lineWidth = 1;
    for (let x = Math.ceil(v.x0); x <= v.x1; x += 1) { ctx.beginPath(); ctx.moveTo(X(x), T0); ctx.lineTo(X(x), Bt); ctx.stroke(); }
    for (let y = Math.ceil(v.y0 / stepY) * stepY; y <= v.y1; y += stepY) { ctx.beginPath(); ctx.moveTo(L, Y(y)); ctx.lineTo(R, Y(y)); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * k;
    ctx.beginPath(); ctx.moveTo(L, Y(0)); ctx.lineTo(R, Y(0)); ctx.moveTo(X(0), T0); ctx.lineTo(X(0), Bt); ctx.stroke();
    for (let x = Math.ceil(v.x0); x <= v.x1; x += stepX) if (x) this.words(ctx, this.num(x), X(x), Y(0) + 15 * k, 13 * k, 'rgba(23,50,87,0.7)', { weight: 700 });
    for (let y = Math.ceil(v.y0 / stepY) * stepY; y <= v.y1; y += stepY) if (y) this.words(ctx, this.num(y), X(0) - 16 * k, Y(y), 13 * k, 'rgba(23,50,87,0.7)', { weight: 700 });
    this.words(ctx, 'س', R + 14 * k, Y(0), 18 * k, INK, { weight: 900 }); this.words(ctx, 'ص', X(0), T0 - 12 * k, 18 * k, INK, { weight: 900 });
    ctx.restore();
    const curve = (f, frac, color, w = 5) => {
      ctx.save(); ctx.beginPath(); ctx.rect(L, T0, R - L, Bt - T0); ctx.clip();
      ctx.strokeStyle = color; ctx.lineWidth = w * k; ctx.lineJoin = 'round'; ctx.beginPath();
      const n = 90; let started = false; let last = null;
      for (let i = 0; i <= n * frac; i += 1) { const x = v.x0 + ((v.x1 - v.x0) * i) / n; const y = graphValue(f, x); const P = { x: X(x), y: Y(Math.max(v.y0 - 5, Math.min(v.y1 + 5, y))) }; if (started) ctx.lineTo(P.x, P.y); else { ctx.moveTo(P.x, P.y); started = true; } last = P; }
      ctx.stroke(); ctx.restore();
      return last;
    };
    const g = B.g;
    // rectangles under the curve (area)
    if (B.mode === 'area' && (B.fill || b.op === 'fill')) {
      const fu = b.op === 'fill' ? sub(u, 0, 0.9) : 1;
      const n = Math.round(lerp(4, 40, fu)); const w = (B.to - B.from) / n;
      ctx.save(); ctx.fillStyle = 'rgba(35,147,90,0.35)'; ctx.strokeStyle = 'rgba(35,147,90,0.8)'; ctx.lineWidth = 1;
      for (let i = 0; i < n; i += 1) { const x = B.from + i * w; const y = graphValue(g, x + w / 2); ctx.fillRect(X(x), Math.min(Y(y), Y(0)), X(x + w) - X(x), Math.abs(Y(y) - Y(0))); if (n < 20) ctx.strokeRect(X(x), Math.min(Y(y), Y(0)), X(x + w) - X(x), Math.abs(Y(y) - Y(0))); }
      ctx.restore();
    }
    // the points from the table of values
    const pts = b.op === 'points' ? sub(u, 0, 0.9) * 5 : B.pts ? 5 : 0;
    const xs = [-2, -1, 0, 1, 2];
    for (let i = 0; i < Math.ceil(pts); i += 1) {
      const s = backOut(clamp01(pts - i)); const x = xs[i]; const y = graphValue(g, x);
      if (y < v.y0 || y > v.y1) continue;
      ctx.fillStyle = COLORS.red; ctx.beginPath(); ctx.arc(X(x), Y(y), 7 * k * s, 0, TAU); ctx.fill();
      if (b.op === 'points') this.words(ctx, `(${this.num(x)}، ${this.num(Math.round(y * 100) / 100)})`, X(x) + 34 * k, Y(y) - 16 * k, 13 * k, COLORS.red, { weight: 800, halo: true });
    }
    // the curve, drawn like a pen
    const drawn = b.op === 'draw' ? ease(sub(u, 0, 0.9)) : B.draw;
    let tip = null;
    if (drawn > 0) tip = curve(g, drawn, COLORS.blue);
    if (B.g2) { const d2 = b.op === 'draw2' ? ease(sub(u, 0, 0.9)) : B.draw2; if (d2 > 0) tip = curve(B.g2, d2, COLORS.orange) || tip; }
    // the equation(s)
    const eq = `y = ${graphText(g)}`;
    // right-aligned to a fixed edge so long equations never run off the card
    const edge = cw * 0.95; const eq2 = B.g2 ? `y = ${graphText(B.g2)}` : '';
    this.maths(ctx, eq, edge - this.mathW(eq, 30 * k) / 2, ch * 0.16, 30 * k, COLORS.blue);
    if (B.g2) this.maths(ctx, eq2, edge - this.mathW(eq2, 30 * k) / 2, ch * 0.26, 30 * k, COLORS.orange);
    // marks
    if (B.mark || b.op === 'mark') {
      const a = b.op === 'mark' ? sub(u, 0, 0.5) : 1; const pulse = 1 + Math.sin(t * 6) * 0.15;
      ctx.save(); ctx.globalAlpha = a;
      const dot = (x, y, color, label) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(X(x), Y(y), 9 * k * pulse, 0, TAU); ctx.fill(); if (label) this.words(ctx, label, X(x), Y(y) - 26 * k, 18 * k, color, { weight: 900, halo: true }); };
      if (B.mode === 'line') {
        dot(0, g.c, COLORS.green, `(٠، ${this.num(g.c)})`);
        // the slope triangle: one step right, m up
        ctx.strokeStyle = COLORS.green; ctx.lineWidth = 3 * k; ctx.setLineDash([6 * k, 4 * k]);
        ctx.beginPath(); ctx.moveTo(X(1), Y(g.m + g.c)); ctx.lineTo(X(2), Y(g.m + g.c)); ctx.lineTo(X(2), Y(2 * g.m + g.c)); ctx.stroke(); ctx.setLineDash([]);
        this.words(ctx, this.num(g.m), X(2) + 18 * k, Y(1.5 * g.m + g.c), 16 * k, COLORS.green, { weight: 900, halo: true });
      } else if (B.mode === 'two') {
        const x = (B.g2.c - g.c) / (g.m - B.g2.m); dot(x, graphValue(g, x), COLORS.red, `(${this.num(x)}، ${this.num(graphValue(g, x))})`);
      } else if (B.mode === 'quad') {
        const vx = -g.b / (2 * g.a); dot(vx, graphValue(g, vx), COLORS.green, `(${this.num(vx)}، ${this.num(graphValue(g, vx))})`);
        ctx.strokeStyle = COLORS.green; ctx.setLineDash([6 * k, 5 * k]); ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(X(vx), T0); ctx.lineTo(X(vx), Bt); ctx.stroke(); ctx.setLineDash([]);
        const disc = g.b * g.b - 4 * g.a * g.c;
        if (disc >= 0) for (const s of [-1, 1]) { const r = (-g.b + s * Math.sqrt(disc)) / (2 * g.a); dot(r, 0, COLORS.red, this.num(Math.round(r * 100) / 100)); }
      } else if (B.mode === 'tangent') {
        const x0 = B.x0; const y0 = graphValue(g, x0); const m = 2 * g.a * x0 + g.b;
        ctx.save(); ctx.beginPath(); ctx.rect(L, T0, R - L, Bt - T0); ctx.clip();
        ctx.strokeStyle = COLORS.red; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.moveTo(X(x0 - 3), Y(y0 - 3 * m)); ctx.lineTo(X(x0 + 3), Y(y0 + 3 * m)); ctx.stroke(); ctx.restore();
        dot(x0, y0, COLORS.red, `الميل = ${this.num(m)}`);
      } else if (B.mode === 'exp') dot(3, graphValue(g, 3) <= v.y1 ? graphValue(g, 3) : v.y1, COLORS.red, this.num(graphValue(g, 3)));
      else if (B.mode === 'area') this.words(ctx, `المساحة = ${this.num(Math.round(((g.f === 'quad' ? (g.a * B.to ** 3) / 3 + (g.b * B.to ** 2) / 2 + g.c * B.to : (g.m * B.to ** 2) / 2 + g.c * B.to) - 0) * 100) / 100)}`, X((B.from + B.to) / 2), Y(0) + 34 * k, 22 * k, COLORS.green, { weight: 900, halo: true });
      ctx.restore();
    }
    // the helper skates along the parabola (the surprise), or points from the side
    const skate = b.surprise === 'slip' && b.op === 'draw' && tip && !this.calm();
    if (skate) this.helperAt(ctx, tip.x, tip.y - 2 * k, 70 * k, u > 0.45 && u < 0.6 ? 'slip' : 'balance', HELPERS[1], 1);
    else this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.9 : cw * 0.1, ch * 0.95, 110 * k, b.op === 'draw' || b.op === 'draw2' ? 'point' : b.op === 'done' ? 'cheer' : b.op === 'points' ? 'give' : 'stand', HELPERS[1], this.dir === 'rtl' ? -1 : 1);
    this.focus = tip || { x: X(0), y: Y(0) };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  drawRay(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const B = b.state;
    const min = Math.floor(B.at) - 6; const max = Math.ceil(B.at) + 6; const y = ch * 0.56;
    const X = (v) => cw * 0.08 + ((v - min) / (max - min)) * cw * 0.84;
    ctx.strokeStyle = INK; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.moveTo(cw * 0.05, y); ctx.lineTo(cw * 0.95, y); ctx.stroke();
    for (let v = min; v <= max; v += 1) { ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(X(v), y - 10 * k); ctx.lineTo(X(v), y + 10 * k); ctx.stroke(); this.words(ctx, this.num(v), X(v), y + 30 * k, 18 * k, INK, { weight: 800 }); }
    const ray = b.op === 'ray' ? ease(sub(u, 0.1, 0.9)) : B.ray;
    if (ray > 0) {
      const end = B.right ? lerp(X(B.at), cw * 0.95, ray) : lerp(X(B.at), cw * 0.05, ray);
      ctx.strokeStyle = COLORS.red; ctx.lineWidth = 9 * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(X(B.at), y - 30 * k); ctx.lineTo(end, y - 30 * k); ctx.stroke();
      const dir = B.right ? 1 : -1; ctx.fillStyle = COLORS.red; ctx.beginPath(); ctx.moveTo(end + dir * 16 * k, y - 30 * k); ctx.lineTo(end - dir * 4 * k, y - 42 * k); ctx.lineTo(end - dir * 4 * k, y - 18 * k); ctx.closePath(); ctx.fill();
    }
    if (B.dot || b.op === 'dot') {
      const s = b.op === 'dot' ? backOut(sub(u, 0, 0.6)) : 1;
      ctx.lineWidth = 4 * k; ctx.strokeStyle = COLORS.red; ctx.fillStyle = B.closed ? COLORS.red : '#fff';
      ctx.beginPath(); ctx.arc(X(B.at), y - 30 * k, 12 * k * s, 0, TAU); ctx.fill(); ctx.stroke();
    }
    const sym = { '<': '<', '>': '>', '<=': '≤', '>=': '≥' }[B.op];
    this.maths(ctx, `x ${sym} ${B.at}`, cw * 0.5, ch * 0.18, 44 * k, INK);
    // a helper hops along the arrow (the surprise) or stands
    const hop = b.op === 'ray' && !this.calm();
    const hx = hop ? lerp(X(B.at), B.right ? cw * 0.86 : cw * 0.14, ease(sub(u, 0.1, 0.9))) : X(B.at) + (B.right ? 60 : -60) * k;
    this.helperAt(ctx, hx, y - 48 * k - (hop ? Math.abs(Math.sin(t * 9)) * 22 * k : 0), 80 * k, b.op === 'done' ? 'cheer' : hop ? 'walk' : 'point', HELPERS[2], B.right ? 1 : -1);
    if (B.test) this.words(ctx, `جرّب ${this.num(B.right ? B.at + 2 : B.at - 2)} ✔`, X(B.right ? B.at + 2 : B.at - 2), y - 120 * k, 22 * k, COLORS.green, { weight: 900, halo: true });
    this.focus = { x: X(B.at), y: y - 30 * k };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ chance

  drawChance(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const B = b.state;
    const spin = b.op === 'spin' ? easeOut(sub(u, 0, 0.92)) : B.spin;
    const showP = B.label || b.op === 'done';
    if (B.mode === 'spinner') {
      const parts = B.parts; const tot = parts.reduce((a, c) => a + c, 0); const R = Math.min(ch * 0.36, cw * 0.22); const cx = cw * 0.4; const cy = ch * 0.52;
      // land inside the first piece of the target colour: the wheel turns so that piece is under the pointer
      let acc = 0; let targetMid = 0; const pieces = [];
      parts.forEach((n, ci) => { for (let j = 0; j < n; j += 1) { const a0 = (acc / tot) * TAU; acc += 1; const a1 = (acc / tot) * TAU; pieces.push({ a0, a1, ci }); if (ci === B.target && j === 0) targetMid = (a0 + a1) / 2; } });
      const final = -Math.PI / 2 - targetMid + TAU * 3; const rot = final * spin + (b.surprise === 'wobble' && b.op === 'spin' && !this.calm() ? Math.sin(u * 40) * 0.05 * (1 - u) : 0);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
      for (const p of pieces) { ctx.fillStyle = SPIN[p.ci]; ctx.globalAlpha = B.count && p.ci !== B.target ? 0.35 : 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, p.a0, p.a1); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * k; ctx.stroke(); }
      // 3.31: each piece carries its colour's number too, so the colour is never the only clue
      for (const p of pieces) { const m = (p.a0 + p.a1) / 2; this.words(ctx, this.num(p.ci + 1), Math.cos(m) * R * 0.7, Math.sin(m) * R * 0.7, 18 * k, '#fff', { weight: 900 }); }
      ctx.restore();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(cx, cy, 14 * k, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(cx, cy - R + 12 * k); ctx.lineTo(cx - 14 * k, cy - R - 22 * k); ctx.lineTo(cx + 14 * k, cy - R - 22 * k); ctx.closePath(); ctx.fill();
      const lx = this.dir === 'rtl' ? cw * 0.8 : cw * 0.2;
      parts.forEach((n, ci) => { const y = ch * 0.24 + ci * 40 * k; ctx.fillStyle = SPIN[ci]; ctx.fillRect(lx + 60 * k, y - 12 * k, 24 * k, 24 * k); this.words(ctx, this.num(ci + 1), lx + 72 * k, y, 16 * k, '#fff', { weight: 900 }); this.words(ctx, `${CHANCE_COLORS[ci]}: ${this.num(n)}`, lx, y, 22 * k, ci === B.target ? INK : 'rgba(23,50,87,0.6)', { weight: ci === B.target ? 900 : 700 }); });
      if (showP) this.maths(ctx, `${B.fav}/${B.total}`, lx, ch * 0.7, 52 * k, COLORS.red);
      this.helperAt(ctx, cx + R + 70 * k, ch * 0.95, 115 * k, b.op === 'spin' ? (u < 0.25 ? 'cheer' : 'think') : b.op === 'done' ? 'cheer' : 'point', HELPERS[0], -1);
      this.focus = { x: cx, y: cy - R };
    } else if (B.mode === 'dice' || B.mode === 'two-dice') {
      const n = B.mode === 'dice' ? 1 : 2;
      const land = B.mode === 'dice' ? [B.faces[0]] : [Math.max(1, B.sum - 6), Math.min(6, B.sum - Math.max(1, B.sum - 6))];
      for (let i = 0; i < n; i += 1) {
        const x = lerp(cw * 0.08, cw * (0.32 + i * 0.16), spin); const jump = Math.abs(Math.sin(spin * Math.PI * 3)) * (1 - spin) * ch * 0.3;
        const bounce = b.surprise === 'bounce' && b.op === 'spin' && !this.calm() && u > 0.7 ? Math.abs(Math.sin(u * 30)) * 8 * k * (1 - u) : 0;
        const face = spin < 1 ? 1 + (Math.floor(t * 12 + i * 3) % 6) : land[i];
        this.die(ctx, x, ch * 0.34 - jump - bounce, 104 * k, face, spin * TAU * 2 * (1 - spin));
      }
      if (B.mode === 'dice') {
        // the six faces, the wanted ones lit
        const y = ch * 0.7;
        for (let f = 1; f <= 6; f += 1) { const x = cw * 0.1 + (this.dir === 'rtl' ? 6 - f : f - 1) * 78 * k; const lit = B.count && B.faces.includes(f); ctx.save(); ctx.globalAlpha = B.count ? (lit ? 1 : 0.3) : 0.7; this.die(ctx, x, y, 58 * k, f, 0, lit ? COLORS.yellow : '#fff'); ctx.restore(); }
      } else if (B.count || b.op === 'count') {
        // the 36 outcomes
        const s = 26 * k; const gx = cw * 0.06; const gy = ch * 0.5;
        for (let i = 1; i <= 6; i += 1) for (let j = 1; j <= 6; j += 1) { const lit = i + j === B.sum; ctx.fillStyle = lit ? COLORS.yellow : 'rgba(23,50,87,0.07)'; ctx.fillRect(gx + (j - 1) * s, gy + (i - 1) * s, s - 2, s - 2); this.words(ctx, this.num(i + j), gx + (j - 0.5) * s, gy + (i - 0.5) * s, 12 * k, lit ? INK : 'rgba(23,50,87,0.5)', { weight: lit ? 900 : 600 }); }
      }
      const lx = this.dir === 'rtl' ? cw * 0.78 : cw * 0.22;
      if (showP) this.maths(ctx, `${B.fav}/${B.total}`, lx, ch * 0.3, 52 * k, COLORS.red);
      this.helperAt(ctx, lx, ch * 0.95, 115 * k, b.op === 'spin' ? 'cheer' : b.op === 'done' ? 'cheer' : b.op === 'count' ? 'point' : 'stand', HELPERS[1], -1);
      this.focus = { x: cw * 0.35, y: ch * 0.4 };
    } else {
      // coins: they flip, then every outcome is listed
      for (let i = 0; i < B.n; i += 1) {
        const x = cw * (0.2 + i * 0.13); const y = ch * 0.28 - bump(spin) * ch * 0.16;
        const sx = spin < 1 ? Math.cos(spin * 24 + i) : 1;
        ctx.save(); ctx.translate(x, y); ctx.scale(sx, 1);
        ctx.fillStyle = '#e9c46a'; ctx.strokeStyle = '#a8762a'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(0, 0, 34 * k, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
        this.words(ctx, i < B.heads ? 'ص' : 'ك', x, y, 26 * k, '#6a4a10', { weight: 900 });
      }
      if (B.count || b.op === 'count') {
        const all = 2 ** B.n; const cols = all > 4 ? 4 : all;
        for (let m = 0; m < all; m += 1) {
          const bits = m.toString(2).padStart(B.n, '0'); const heads = bits.split('').filter((c) => c === '1').length; const lit = heads === B.heads;
          const x = cw * 0.12 + (m % cols) * 120 * k; const y = ch * 0.56 + Math.floor(m / cols) * 56 * k;
          this.panel(ctx, x - 50 * k, y - 22 * k, 100 * k, 44 * k, lit ? '#fff3c4' : 'rgba(255,255,255,0.8)', lit ? COLORS.yellow : 'rgba(23,50,87,0.15)');
          this.words(ctx, bits.split('').map((c) => (c === '1' ? 'ص' : 'ك')).join(' '), x, y, 20 * k, lit ? INK : 'rgba(23,50,87,0.5)', { weight: 900 });
        }
      }
      const lx = this.dir === 'rtl' ? cw * 0.82 : cw * 0.18;
      this.words(ctx, 'ص = صورة، ك = كتابة', lx, ch * 0.14, 18 * k, 'rgba(23,50,87,0.7)', { weight: 700 });
      if (showP) this.maths(ctx, `${B.fav}/${B.total}`, lx, ch * 0.36, 52 * k, COLORS.red);
      this.helperAt(ctx, lx, ch * 0.95, 110 * k, b.op === 'spin' ? 'cheer' : b.op === 'done' ? 'cheer' : 'point', HELPERS[2], -1);
      this.focus = { x: cw * 0.25, y: ch * 0.28 };
    }
    if (b.op === 'done') this.confetti(ctx, u);
  },

  die(ctx, x, y, s, face, rot = 0, fill = '#fff') {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = fill; ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * this.k; this.rrect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.fill(); ctx.stroke();
    const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[face] || [];
    ctx.fillStyle = face === 1 ? COLORS.red : INK;
    for (const [px, py] of P) { ctx.beginPath(); ctx.arc(px * s * 0.27, py * s * 0.27, s * 0.08, 0, TAU); ctx.fill(); }
    ctx.restore();
  },

  // ------------------------------------------------------------------ chart

  drawChart(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state; const vals = B.values; const n = vals.length;
    const growAll = b.op === 'grow' ? sub(u, 0, 0.95) * n : B.grown ? n : 0;
    const top = vals.indexOf(Math.max(...vals));
    if (B.mode === 'pie') {
      const tot = vals.reduce((a, c) => a + c, 0); const R = Math.min(ch * 0.36, cw * 0.22); const cx = cw * 0.4; const cy = ch * 0.52;
      let acc = -Math.PI / 2;
      vals.forEach((v, i) => {
        const g = easeOut(clamp01(growAll - i)); const a = (v / tot) * TAU * g;
        const pop = B.label && i === top ? 12 * k : 0; const mid = acc + a / 2;
        ctx.fillStyle = SPIN[i % 4]; ctx.beginPath(); ctx.moveTo(cx + Math.cos(mid) * pop, cy + Math.sin(mid) * pop); ctx.arc(cx + Math.cos(mid) * pop, cy + Math.sin(mid) * pop, R, acc, acc + a); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * k; ctx.stroke();
        if (g > 0.95) this.words(ctx, `(${this.num(i + 1)}) ${this.num(Math.round((v / tot) * 360))}°`, cx + Math.cos(mid) * R * 0.62, cy + Math.sin(mid) * R * 0.62, 20 * k, '#fff', { weight: 900 });
        acc += (v / tot) * TAU;
      });
      const lx = this.dir === 'rtl' ? cw * 0.8 : cw * 0.2;
      vals.forEach((v, i) => { const y = ch * 0.3 + i * 40 * k; ctx.fillStyle = SPIN[i % 4]; ctx.fillRect(lx + 70 * k, y - 12 * k, 24 * k, 24 * k); this.words(ctx, this.num(i + 1), lx + 82 * k, y, 16 * k, '#fff', { weight: 900 }); this.words(ctx, `${B.labels[i]}: ${this.num(v)}`, lx, y, 22 * k, INK, { weight: i === top && B.label ? 900 : 700 }); });
      this.helperAt(ctx, lx, ch * 0.95, 110 * k, b.op === 'grow' ? 'cut' : b.op === 'mark' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[0], -1);
      this.focus = { x: cx, y: cy };
    } else {
      const mean = vals.reduce((a, c) => a + c, 0) / n; const mx = Math.max(...vals, mean) + 1;
      const L = cw * 0.12; const R = cw * 0.72; const T = ch * 0.12; const Bt = ch * 0.82;
      const bw = ((R - L) / n) * 0.62; const Y = (v) => Bt - (v / mx) * (Bt - T);
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(L, T); ctx.lineTo(L, Bt); ctx.lineTo(R, Bt); ctx.stroke();
      for (let v = 0; v <= mx; v += Math.max(1, Math.round(mx / 6))) { this.words(ctx, this.num(v), L - 18 * k, Y(v), 13 * k, 'rgba(23,50,87,0.7)', { weight: 700 }); ctx.strokeStyle = 'rgba(23,50,87,0.08)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(R, Y(v)); ctx.stroke(); }
      const level = b.op === 'level' ? ease(sub(u, 0.1, 0.9)) : B.level;
      vals.forEach((v, i) => {
        const idx = this.dir === 'rtl' ? n - 1 - i : i; const x = L + ((idx + 0.5) * (R - L)) / n;
        const g = easeOut(clamp01(growAll - i)); const h = lerp(v, mean, level) * g;
        const bounce = b.surprise === 'bounce' && b.op === 'grow' && !this.calm() ? Math.sin(clamp01(growAll - i) * Math.PI) * 4 * k : 0;
        if (B.mode === 'mean') {
          // a tower of cubes
          const cube = (Bt - Y(1)); const whole = Math.floor(h + 1e-6);
          for (let c = 0; c < Math.ceil(h - 1e-6); c += 1) { const part = c < whole ? 1 : h - whole; ctx.fillStyle = c >= v ? COLORS.orange : SPIN[i % 4]; ctx.fillRect(x - bw / 2, Bt - (c + part) * cube, bw, cube * part - 2); }
        } else {
          ctx.fillStyle = SPIN[i % 4]; ctx.globalAlpha = B.label && i !== top ? 0.55 : 1; this.rrect(ctx, x - bw / 2, Y(h) - bounce, bw, Bt - Y(h), 6 * k); ctx.fill(); ctx.globalAlpha = 1;
          if (B.label && i === top) { ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 5 * k; this.rrect(ctx, x - bw / 2, Y(h), bw, Bt - Y(h), 6 * k); ctx.stroke(); }
        }
        if (g > 0.9) this.words(ctx, this.num(Math.round(h * 100) / 100), x, Y(h) - 16 * k, 18 * k, INK, { weight: 900 });
        this.words(ctx, B.labels[i] || '', x, Bt + 18 * k, 16 * k, INK, { weight: 800 });
      });
      if (B.mode === 'mean' && (level > 0.5 || B.label)) { ctx.strokeStyle = COLORS.red; ctx.setLineDash([8 * k, 6 * k]); ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(L, Y(mean)); ctx.lineTo(R, Y(mean)); ctx.stroke(); ctx.setLineDash([]); this.words(ctx, `المتوسط ${this.num(Math.round(mean * 100) / 100)}`, R + 60 * k, Y(mean), 20 * k, COLORS.red, { weight: 900 }); }
      if (B.topic) this.words(ctx, B.topic, (L + R) / 2, T - 16 * k, 20 * k, INK, { weight: 900 });
      this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.88 : cw * 0.12, ch * 0.95, 110 * k, b.op === 'grow' ? 'carry' : b.op === 'level' ? 'carry' : b.op === 'mark' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[1], this.dir === 'rtl' ? -1 : 1);
      const ti = this.dir === 'rtl' ? n - 1 - top : top;
      this.focus = { x: L + ((ti + 0.5) * (R - L)) / n, y: Y(vals[top]) };
    }
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ pattern

  drawPattern(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const prev = this.from?.shown ?? 0; const shown = B.shown; const grow = b.op === 'grow' || b.op === 'show' ? backOut(sub(u, 0.1, 0.8)) : 1;
    const terms = Array.from({ length: 4 }, (_, i) => termOf(B, i + 1));
    const big = terms.some((v) => v > 30 || v < 0);
    const colW = (cw * 0.7) / 4; const base = ch * 0.72;
    for (let i = 0; i < shown; i += 1) {
      const s = i >= prev ? grow : 1; const v = terms[i];
      const idx = this.dir === 'rtl' ? 3 - i : i; const cx = cw * 0.08 + (idx + 0.5) * colW;
      ctx.save(); ctx.translate(cx, base); ctx.scale(s, s);
      if (!big && B.mode === 'square') {
        const n = i + 1; const cell = Math.min(colW * 0.8 / Math.max(n, 2), 22 * k);
        for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) { ctx.fillStyle = COLORS.teal; ctx.fillRect(-n * cell / 2 + c * cell, -(r + 1) * cell, cell - 2, cell - 2); }
        for (let e = 0; e < (B.c || 0); e += 1) { ctx.fillStyle = COLORS.orange; ctx.fillRect(n * cell / 2 + 4, -(e + 1) * cell, cell - 2, cell - 2); }
      } else if (!big) {
        const cell = Math.min(18 * k, (ch * 0.5) / Math.max(10, Math.ceil(v / 3))); const per = v > 10 ? 3 : v > 5 ? 2 : 1;
        for (let j = 0; j < v; j += 1) { const r = Math.floor(j / per); const c = j % per; ctx.fillStyle = j >= (terms[i - 1] ?? 0) && i ? COLORS.orange : COLORS.blue; ctx.fillRect(-per * cell / 2 + c * cell, -(r + 1) * cell, cell - 2, cell - 2); }
      } else {
        this.panel(ctx, -46 * k, -80 * k, 92 * k, 70 * k, '#fff3c4', COLORS.yellow);
      }
      ctx.restore();
      this.words(ctx, this.num(v), cx, big ? base - 45 * k : base + 26 * k, 26 * k, COLORS.red, { weight: 900 });
      this.words(ctx, `الحد ${this.num(i + 1)}`, cx, base + 56 * k, 16 * k, 'rgba(23,50,87,0.7)', { weight: 800 });
      if (i > 0 && s > 0.8) {
        const px = cw * 0.08 + ((this.dir === 'rtl' ? 3 - (i - 1) : i - 1) + 0.5) * colW;
        const d = B.mode === 'geo' ? `×${this.num(B.r)}` : B.mode === 'square' ? `+${this.num(2 * i + 1)}` : `${B.d > 0 ? '+' : '−'}${this.num(Math.abs(B.d))}`;
        ctx.strokeStyle = COLORS.purple; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(px, base + 80 * k); ctx.quadraticCurveTo((px + cx) / 2, base + 104 * k, cx, base + 80 * k); ctx.stroke();
        this.words(ctx, d, (px + cx) / 2, base + 112 * k, 18 * k, COLORS.purple, { weight: 900 });
      }
    }
    if (shown < 4) { const idx = this.dir === 'rtl' ? 3 - shown : shown; this.words(ctx, '؟', cw * 0.08 + (idx + 0.5) * colW, base - 40 * k, 60 * k, 'rgba(210,59,59,0.6)', { weight: 900 }); }
    const ruleBox = this.dir === 'rtl' ? cw * 0.88 : cw * 0.12;
    if (B.rule || b.op === 'rule') {
      ctx.save(); ctx.globalAlpha = b.op === 'rule' ? sub(u, 0.1, 0.5) : 1;
      const rule = B.mode === 'arith' ? `${B.d}n ${B.a - B.d < 0 ? '-' : '+'} ${Math.abs(B.a - B.d)}`.replace(/ \+ 0$/, '') : B.mode === 'geo' ? `${B.a === 1 ? '' : `${B.a} × `}${B.r}^(n - 1)` : `n^2${B.c ? ` + ${B.c}` : ''}`;
      this.words(ctx, 'الحد النوني', ruleBox, ch * 0.16, 20 * k, INK, { weight: 900 });
      this.maths(ctx, rule.replace(/\bn\b/g, 'ن'), ruleBox, ch * 0.26, 34 * k, COLORS.purple);
      ctx.restore();
    }
    if (B.label) this.words(ctx, `الحد رقم ${this.num(B.n)} = ${this.num(termOf(B, B.n))}`, ruleBox, ch * 0.38, 24 * k, COLORS.red, { weight: 900, halo: true });
    this.helperAt(ctx, ruleBox, ch * 0.62, 100 * k, b.op === 'grow' ? 'carry' : b.op === 'rule' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[2], this.dir === 'rtl' ? -1 : 1);
    const fi = this.dir === 'rtl' ? 3 - Math.min(3, shown - 1) : Math.min(3, shown - 1);
    this.focus = { x: cw * 0.08 + (fi + 0.5) * colW, y: base - 60 * k };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ transform

  drawTransform(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state; const T = B.t;
    const all = [...B.pts, ...B.img, { x: 0, y: 0 }];
    const xs = all.map((p) => p.x); const ys = all.map((p) => p.y);
    const x0 = Math.min(...xs) - 1; const x1 = Math.max(...xs) + 1; const y0 = Math.min(...ys) - 1; const y1 = Math.max(...ys) + 1;
    const span = Math.max(x1 - x0, y1 - y0, 8);
    const s = Math.min((cw * 0.66) / span, (ch * 0.84) / span);
    const mx = (x0 + x1) / 2; const my = (y0 + y1) / 2;
    const cx = cw * 0.42; const cy = ch * 0.52;
    const X = (x) => cx + (x - mx) * s; const Y = (y) => cy - (y - my) * s;
    const gx0 = Math.floor(mx - span / 2); const gx1 = Math.ceil(mx + span / 2); const gy0 = Math.floor(my - span / 2); const gy1 = Math.ceil(my + span / 2);
    ctx.strokeStyle = 'rgba(23,50,87,0.1)'; ctx.lineWidth = 1;
    for (let x = gx0; x <= gx1; x += 1) { ctx.beginPath(); ctx.moveTo(X(x), Y(gy0)); ctx.lineTo(X(x), Y(gy1)); ctx.stroke(); }
    for (let y = gy0; y <= gy1; y += 1) { ctx.beginPath(); ctx.moveTo(X(gx0), Y(y)); ctx.lineTo(X(gx1), Y(y)); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(X(gx0), Y(0)); ctx.lineTo(X(gx1), Y(0)); ctx.moveTo(X(0), Y(gy0)); ctx.lineTo(X(0), Y(gy1)); ctx.stroke();
    for (let x = gx0; x <= gx1; x += 2) if (x) this.words(ctx, this.num(x), X(x), Y(0) + 14 * k, 12 * k, 'rgba(23,50,87,0.65)', { weight: 700 });
    for (let y = gy0; y <= gy1; y += 2) if (y) this.words(ctx, this.num(y), X(0) - 14 * k, Y(y), 12 * k, 'rgba(23,50,87,0.65)', { weight: 700 });
    // the mirror / centre / rays
    if (T.kind === 'reflect') {
      ctx.strokeStyle = COLORS.purple; ctx.lineWidth = 4 * k; ctx.setLineDash([10 * k, 6 * k]); ctx.beginPath();
      const L = T.line;
      if (L === 'x') { ctx.moveTo(X(gx0), Y(0)); ctx.lineTo(X(gx1), Y(0)); } else if (L === 'y') { ctx.moveTo(X(0), Y(gy0)); ctx.lineTo(X(0), Y(gy1)); } else if (L === 'y=x') { ctx.moveTo(X(gx0), Y(gx0)); ctx.lineTo(X(gx1), Y(gx1)); } else if (L === 'y=-x') { ctx.moveTo(X(gx0), Y(-gx0)); ctx.lineTo(X(gx1), Y(-gx1)); } else if (L === 'origin') { ctx.arc(X(0), Y(0), 8 * k, 0, TAU); } else if (Number.isFinite(L?.x)) { ctx.moveTo(X(L.x), Y(gy0)); ctx.lineTo(X(L.x), Y(gy1)); } else if (Number.isFinite(L?.y)) { ctx.moveTo(X(gx0), Y(L.y)); ctx.lineTo(X(gx1), Y(L.y)); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (T.kind === 'dilate' || T.kind === 'rotate') { const c = T.center || { x: 0, y: 0 }; ctx.fillStyle = COLORS.purple; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), 7 * k, 0, TAU); ctx.fill(); }
    const poly = (pts, fill, stroke, alpha = 1) => { ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 3.5 * k; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y)))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); };
    const mv = b.op === 'move' ? ease(sub(u, 0.05, 0.9)) : B.move;
    if (T.kind === 'dilate' && mv > 0) { ctx.strokeStyle = 'rgba(125,79,216,0.35)'; ctx.lineWidth = 1.5 * k; for (let i = 0; i < B.pts.length; i += 1) { ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(B.img[i].x), Y(B.img[i].y)); ctx.stroke(); } }
    poly(B.pts, 'rgba(47,111,209,0.25)', COLORS.blue, mv > 0 ? 0.55 : 1);
    if (mv > 0) {
      const cur = B.pts.map((p) => tweenT(T, p, mv));
      const wob = b.surprise === 'wobble' && b.op === 'move' && !this.calm() ? Math.sin(u * 30) * 0.06 * (1 - u) : 0;
      poly(cur.map((p) => ({ x: p.x + wob, y: p.y })), 'rgba(224,72,62,0.3)', COLORS.red);
    }
    const names = ['أ', 'ب', 'ج', 'د', 'هـ'];
    B.pts.forEach((p, i) => this.words(ctx, names[i], X(p.x) - 14 * k, Y(p.y) - 14 * k, 18 * k, COLORS.blue, { weight: 900, halo: true }));
    if (B.label) {
      B.img.forEach((p, i) => this.words(ctx, `${names[i]}′`, X(p.x) + 14 * k, Y(p.y) - 14 * k, 18 * k, COLORS.red, { weight: 900, halo: true }));
      this.words(ctx, `(${this.num(B.pts[0].x)}، ${this.num(B.pts[0].y)}) ← (${this.num(B.img[0].x)}، ${this.num(B.img[0].y)})`, this.dir === 'rtl' ? cw * 0.86 : cw * 0.14, ch * 0.2, 20 * k, INK, { weight: 900, halo: true });
    }
    const hx = this.dir === 'rtl' ? cw * 0.88 : cw * 0.12;
    this.helperAt(ctx, hx, ch * 0.95, 115 * k, b.op === 'move' ? (T.kind === 'rotate' ? 'balance' : 'carry') : b.op === 'rule' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[0], this.dir === 'rtl' ? -1 : 1);
    const f = mv > 0 ? tweenT(T, B.pts[0], mv) : B.pts[0];
    this.focus = { x: X(f.x), y: Y(f.y) };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ volume

  cube(ctx, x, y, s, color = '#5fa8e8') {
    // an isometric cube with its front-bottom-left corner at (x, y)
    const dx = s * 0.5; const dy = s * 0.3;
    ctx.lineWidth = 1.2 * this.k; ctx.strokeStyle = 'rgba(23,50,87,0.55)';
    ctx.fillStyle = color; ctx.beginPath(); ctx.rect(x, y - s, s, s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + dx, y - s - dy); ctx.lineTo(x + s + dx, y - s - dy); ctx.lineTo(x + s, y - s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.moveTo(x + s, y); ctx.lineTo(x + s + dx, y - dy); ctx.lineTo(x + s + dx, y - s - dy); ctx.lineTo(x + s, y - s); ctx.closePath(); ctx.fill(); ctx.stroke();
  },

  drawVolume(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const prev = this.from?.layers ?? 0;
    const layersNow = b.op === 'layer' ? sub(u, 0, 0.85) : b.op === 'stack' ? prev + (B.layers - prev) * sub(u, 0, 0.9) : B.layers;
    const s = Math.min((cw * 0.5) / (B.l + B.w * 0.5), (ch * 0.62) / (B.h + B.w * 0.3), 60 * k);
    const ox = cw * 0.3; const oy = ch * 0.86;
    // the box outline (glass)
    const dx = s * 0.5; const dy = s * 0.3;
    ctx.strokeStyle = 'rgba(23,50,87,0.35)'; ctx.setLineDash([6 * k, 5 * k]); ctx.lineWidth = 2 * k;
    ctx.strokeRect(ox + B.w * dx, oy - B.w * dy - B.h * s, B.l * s, B.h * s); ctx.setLineDash([]);
    const colors = ['#5fa8e8', '#7fc97f', '#f4a261', '#c77dff', '#ffd166', '#ef6f6c'];
    for (let z = 0; z < Math.ceil(layersNow); z += 1) {
      const part = Math.min(1, layersNow - z); const count = Math.floor(part * B.l * B.w + 1e-6);
      let n = 0;
      for (let d = B.w - 1; d >= 0; d -= 1) for (let x = 0; x < B.l; x += 1) {
        if (n >= count && part < 1) continue; n += 1;
        const wob = b.surprise === 'wobble' && b.op === 'stack' && z === Math.ceil(layersNow) - 1 && !this.calm() ? Math.sin(this.t * 20) * 2 * k : 0;
        this.cube(ctx, ox + x * s + d * dx + wob, oy - d * dy - z * s, s, colors[z % colors.length]);
      }
    }
    const lx = this.dir === 'rtl' ? cw * 0.84 : cw * 0.16;
    this.words(ctx, `${this.num(B.l)} × ${this.num(B.w)} × ${this.num(B.h)}`, lx, ch * 0.2, 30 * k, INK, { weight: 900 });
    if (B.label) this.words(ctx, `= ${this.num(B.l * B.w * B.h)}`, lx, ch * 0.32, 40 * k, COLORS.red, { weight: 900 });
    this.words(ctx, `الطبقات: ${this.num(Math.floor(layersNow + 1e-6))}`, lx, ch * 0.5, 20 * k, 'rgba(23,50,87,0.7)', { weight: 800 });
    this.helperAt(ctx, lx, ch * 0.95, 115 * k, b.op === 'layer' || b.op === 'stack' ? 'carry' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[2], this.dir === 'rtl' ? -1 : 1);
    this.focus = { x: ox + (B.l * s) / 2, y: oy - layersNow * s };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ ratio

  cup(ctx, x, y, w, h, fill, level = 1) {
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h); ctx.lineTo(x - w * 0.4, y); ctx.lineTo(x + w * 0.4, y); ctx.lineTo(x + w / 2, y - h); ctx.closePath();
    ctx.save(); ctx.clip(); ctx.fillStyle = fill; ctx.fillRect(x - w, y - h * level, w * 2, h * level); ctx.restore();
    ctx.strokeStyle = '#7f95b3'; ctx.lineWidth = 2.5 * this.k; ctx.stroke(); ctx.restore();
  },

  drawRatio(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const MANGO = '#f6a623'; const WATER = '#8fd3f4';
    const pour = b.op === 'pour' ? ease(sub(u, 0.05, 0.9)) : B.poured;
    const scaled = b.op === 'scale' ? ease(sub(u, 0.05, 0.8)) : B.scaled;
    const table = ch * 0.84; this.ground(ctx, table);
    const cw0 = Math.min(46 * k, (cw * 0.5) / (B.a + B.b + 1));
    // the cups of the recipe
    const cups = [...Array(B.a).fill(MANGO), ...Array(B.b).fill(WATER)];
    cups.forEach((c, i) => { const x = cw * 0.1 + i * cw0 * 1.25; this.cup(ctx, x, table, cw0, cw0 * 1.3, c, 1 - pour); });
    this.words(ctx, `${this.num(B.a)} منقا : ${this.num(B.b)} ماي`, cw * 0.1 + ((cups.length - 1) * cw0 * 1.25) / 2, table + 24 * k, 20 * k, INK, { weight: 900 });
    // the jug
    const jx = cw * 0.55; const jw = 120 * k; const jh = 190 * k * (1 + scaled * 0.35);
    const fillLvl = pour * (1 / (1 + scaled * 0.35)) * 0.55 + scaled * 0.4;
    ctx.save(); ctx.beginPath(); ctx.moveTo(jx - jw / 2, table - jh); ctx.lineTo(jx - jw / 2, table); ctx.lineTo(jx + jw / 2, table); ctx.lineTo(jx + jw / 2, table - jh); ctx.closePath();
    ctx.save(); ctx.clip(); const g = ctx.createLinearGradient(0, table - jh, 0, table); g.addColorStop(0, '#ffc75a'); g.addColorStop(1, '#f39c12'); ctx.fillStyle = g; ctx.fillRect(jx - jw, table - jh * fillLvl, jw * 2, jh * fillLvl); ctx.restore();
    ctx.strokeStyle = '#7f95b3'; ctx.lineWidth = 4 * k; ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#7f95b3'; ctx.lineWidth = 6 * k; ctx.beginPath(); ctx.arc(jx + jw / 2, table - jh * 0.55, 26 * k, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    if (b.op === 'pour' && u > 0.1 && u < 0.9) { ctx.strokeStyle = MANGO; ctx.lineWidth = 6 * k; ctx.beginPath(); ctx.moveTo(cw * 0.32, table - 140 * k); ctx.quadraticCurveTo(jx - jw * 0.2, table - jh - 30 * k, jx, table - jh * fillLvl); ctx.stroke(); if (b.surprise === 'drip' && !this.calm()) { ctx.fillStyle = MANGO; ctx.beginPath(); ctx.arc(cw * 0.36, table - 120 * k + ((this.t * 200) % 110) * k, 4 * k, 0, TAU); ctx.fill(); } }
    // the scaled recipe: k rows of cups
    if (scaled > 0) {
      ctx.save(); ctx.globalAlpha = scaled;
      const x0 = this.dir === 'rtl' ? cw * 0.72 : cw * 0.72; const sz = Math.min(18 * k, (cw * 0.26) / ((B.a + B.b) * 1.2));
      for (let r = 0; r < B.k; r += 1) cups.forEach((c, i) => this.cup(ctx, x0 + i * sz * 1.2, ch * 0.2 + r * sz * 1.7, sz, sz * 1.3, c, 1));
      this.words(ctx, `× ${this.num(B.k)}`, x0 - 30 * k, ch * 0.2 + ((B.k - 1) * sz * 1.7) / 2, 26 * k, COLORS.purple, { weight: 900 });
      if (B.label) this.words(ctx, `${this.num(B.a * B.k)} : ${this.num(B.b * B.k)}`, x0 + ((cups.length - 1) * sz * 1.2) / 2, ch * 0.2 + B.k * sz * 1.7 + 24 * k, 30 * k, COLORS.red, { weight: 900, halo: true });
      ctx.restore();
    }
    this.helperAt(ctx, jx - jw * 0.9, table, 120 * k, b.op === 'pour' ? 'pour' : b.op === 'scale' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[1], 1);
    this.focus = { x: jx, y: table - jh * fillLvl };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ algebra tiles

  tile(ctx, x, y, w, h, kind) {
    const fill = { x2: '#2f6fd1', x: '#7fb2f0', one: '#f2b51b' }[kind];
    ctx.fillStyle = fill; ctx.strokeStyle = 'rgba(23,50,87,0.6)'; ctx.lineWidth = 1.5 * this.k; this.rrect(ctx, x, y, w, h, 3 * this.k); ctx.fill(); ctx.stroke();
  },

  drawTiles(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const X = Math.min(cw * 0.16, ch * 0.3); const U = X / 4.2;
    if (B.mode === 'collect') {
      const sort = b.op === 'sort' ? ease(sub(u, 0.05, 0.85)) : B.sorted;
      const bars = []; const ones = [];
      B.xs.forEach((n, gi) => { for (let i = 0; i < n; i += 1) bars.push(gi); });
      B.ns.forEach((n, gi) => { for (let i = 0; i < n; i += 1) ones.push(gi); });
      const R = rngLite(11);
      bars.forEach((_, i) => {
        const sx = cw * 0.1 + R() * cw * 0.55; const sy = ch * 0.2 + R() * ch * 0.4;
        const tx = cw * (this.dir === 'rtl' ? 0.62 : 0.12) + i * (U * 1.3); const ty = ch * 0.3;
        this.tile(ctx, lerp(sx, tx, sort), lerp(sy, ty, sort), U, X, 'x');
      });
      ones.forEach((_, i) => {
        let sx = cw * 0.1 + R() * cw * 0.55; const sy = ch * 0.25 + R() * ch * 0.45;
        if (b.surprise === 'roll' && b.op === 'sort' && i === 0 && !this.calm()) sx += bump(u) * 80 * k;
        const tx = cw * (this.dir === 'rtl' ? 0.14 : 0.62) + (i % 5) * (U * 1.25); const ty = ch * 0.62 + Math.floor(i / 5) * U * 1.25;
        this.tile(ctx, lerp(sx, tx, sort), lerp(sy, ty, sort), U, U, 'one');
      });
      this.maths(ctx, B.expr, cw * 0.5, ch * 0.1, 30 * k, INK);
      if (B.label) this.maths(ctx, `${B.xs.reduce((a, c) => a + c, 0)}x + ${B.ns.reduce((a, c) => a + c, 0)}`, cw * 0.5, ch * 0.9, 40 * k, COLORS.red);
      this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.92 : cw * 0.08, ch * 0.95, 100 * k, b.op === 'sort' ? 'carry' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[0], this.dir === 'rtl' ? -1 : 1);
      this.focus = { x: cw * 0.5, y: ch * 0.4 };
      if (b.op === 'done') this.confetti(ctx, u);
      return;
    }
    const build = b.op === 'build' ? ease(sub(u, 0.05, 0.9)) : B.built;
    const p = B.p; const q = B.mode === 'expand' ? 0 : B.q; const rows = B.mode === 'expand' ? B.a : null;
    // the rectangle: width x + p (to the right), height x + q (down); top-left corner at (rx, ry)
    const rx = cw * 0.22; const ry = ch * 0.2;
    const pieces = [];
    if (B.mode === 'expand') {
      for (let r = 0; r < rows; r += 1) { pieces.push({ kind: 'x', w: X, h: U, tx: rx, ty: ry + r * U }); for (let j = 0; j < p; j += 1) pieces.push({ kind: 'one', w: U, h: U, tx: rx + X + j * U, ty: ry + r * U }); }
    } else {
      pieces.push({ kind: 'x2', w: X, h: X, tx: rx, ty: ry });
      for (let j = 0; j < p; j += 1) pieces.push({ kind: 'x', w: U, h: X, tx: rx + X + j * U, ty: ry });
      for (let i = 0; i < q; i += 1) pieces.push({ kind: 'x', w: X, h: U, tx: rx, ty: ry + X + i * U });
      for (let i = 0; i < q; i += 1) for (let j = 0; j < p; j += 1) pieces.push({ kind: 'one', w: U, h: U, tx: rx + X + j * U, ty: ry + X + i * U });
    }
    // the pile on the side they come from
    const R = rngLite(5);
    pieces.forEach((pc, i) => {
      const sx = cw * 0.66 + R() * cw * 0.16 - pc.w / 2; const sy = ch * 0.3 + R() * ch * 0.4;
      const local = clamp01(build * 1.25 - (i / pieces.length) * 0.25);
      const wob = b.surprise === 'wobble' && b.op === 'build' && !this.calm() ? Math.sin(this.t * 18 + i) * 1.5 * k * (1 - u) : 0;
      this.tile(ctx, lerp(sx, pc.tx, local) + wob, lerp(sy, pc.ty, local), pc.w, pc.h, pc.kind);
    });
    const W = B.mode === 'expand' ? X + p * U : X + p * U; const H = B.mode === 'expand' ? rows * U : X + q * U;
    const lbl = B.label || b.op === 'sides';
    if (lbl) {
      ctx.save(); ctx.globalAlpha = b.op === 'sides' ? sub(u, 0.1, 0.5) : 1;
      ctx.strokeStyle = COLORS.red; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.moveTo(rx, ry - 14 * k); ctx.lineTo(rx + W, ry - 14 * k); ctx.moveTo(rx - 14 * k, ry); ctx.lineTo(rx - 14 * k, ry + H); ctx.stroke();
      this.maths(ctx, `x + ${p}`, rx + W / 2, ry - 34 * k, 26 * k, COLORS.red);
      this.maths(ctx, B.mode === 'expand' ? `${B.a}` : `x + ${q}`, rx - 54 * k, ry + H / 2, 26 * k, COLORS.red);
      ctx.restore();
    }
    const expr = B.mode === 'expand' ? `${B.a}(x + ${p})` : `x^2 + ${p + q}x + ${p * q}`;
    this.maths(ctx, expr, cw * 0.74, ch * 0.12, 30 * k, INK);
    if (b.op === 'done' || (B.label && B.mode === 'expand')) {
      const ans = B.mode === 'expand' ? `${B.a === 1 ? '' : B.a}x + ${B.a * p}` : `(x + ${p})(x + ${q})`;
      this.maths(ctx, ans, cw * 0.6, ch * 0.88, 38 * k, COLORS.red);
    }
    this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.93 : cw * 0.07, ch * 0.95, 100 * k, b.op === 'build' ? 'carry' : b.op === 'sides' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[2], this.dir === 'rtl' ? -1 : 1);
    this.focus = { x: rx + W / 2, y: ry + H / 2 };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ venn

  drawVenn(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const R = Math.min(ch * 0.33, cw * 0.2);
    const ov = b.op === 'overlap' ? ease(sub(u, 0.05, 0.8)) : B.overlap;
    const d = lerp(R * 2.3, R * 1.15, ov); const cy = ch * 0.54; const cx = cw * 0.42;
    const A = { x: cx - d / 2, y: cy }; const Bc = { x: cx + d / 2, y: cy };
    ctx.save(); ctx.strokeStyle = 'rgba(23,50,87,0.4)'; ctx.lineWidth = 2 * k; ctx.strokeRect(cw * 0.06, ch * 0.12, cw * 0.72, ch * 0.82); ctx.restore();
    this.words(ctx, 'ش', cw * 0.08, ch * 0.16, 20 * k, INK, { weight: 900 });
    for (const [c, col, nm] of [[A, COLORS.blue, B.names[0]], [Bc, COLORS.orange, B.names[1]]]) {
      ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, TAU); ctx.fill(); ctx.restore();
      ctx.strokeStyle = col; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, TAU); ctx.stroke();
      this.words(ctx, nm, c.x, c.y - R - 18 * k, 22 * k, col, { weight: 900 });
    }
    const drop = b.op === 'drop' ? sub(u, 0, 0.7) : B.drop;
    const both = ov > 0.6 || B.drop;
    if (both) this.words(ctx, this.num(B.both), cx, cy, 34 * k, INK, { weight: 900, halo: true });
    if (drop > 0) {
      ctx.save(); ctx.globalAlpha = drop;
      this.words(ctx, this.num(B.a - B.both), A.x - R * 0.45, cy, 34 * k, COLORS.blue, { weight: 900, halo: true });
      this.words(ctx, this.num(B.b - B.both), Bc.x + R * 0.45, cy, 34 * k, COLORS.orange, { weight: 900, halo: true });
      ctx.restore();
    } else if (!both) {
      this.words(ctx, this.num(B.a), A.x, cy, 34 * k, COLORS.blue, { weight: 900, halo: true });
      this.words(ctx, this.num(B.b), Bc.x, cy, 34 * k, COLORS.orange, { weight: 900, halo: true });
    }
    if (B.label) this.words(ctx, `${this.num(B.a)} + ${this.num(B.b)} − ${this.num(B.both)} = ${this.num(B.a + B.b - B.both)}`, cx, ch * 0.88, 30 * k, COLORS.red, { weight: 900, halo: true });
    const lx = this.dir === 'rtl' ? cw * 0.88 : cw * 0.12;
    this.helperAt(ctx, lx, ch * 0.95, 110 * k, b.op === 'overlap' ? 'carry' : b.op === 'drop' ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[0], this.dir === 'rtl' ? -1 : 1);
    this.focus = { x: cx, y: cy };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ matrix

  matrixAt(ctx, Mx, x, y, cell, color, hl = () => null) {
    const w = cell * 2; const h = cell * 2;
    ctx.strokeStyle = INK; ctx.lineWidth = 3 * this.k;
    ctx.beginPath(); ctx.moveTo(x + 10 * this.k, y); ctx.lineTo(x, y); ctx.lineTo(x, y + h); ctx.lineTo(x + 10 * this.k, y + h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w - 10 * this.k, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - 10 * this.k, y + h); ctx.stroke();
    for (let i = 0; i < 2; i += 1) for (let j = 0; j < 2; j += 1) {
      const v = Mx?.[i]?.[j]; const h2 = hl(i, j);
      if (h2) { ctx.fillStyle = h2; this.rrect(ctx, x + j * cell + 6 * this.k, y + i * cell + 6 * this.k, cell - 12 * this.k, cell - 12 * this.k, 8 * this.k); ctx.fill(); }
      if (v !== undefined && v !== null) this.words(ctx, this.num(v), x + (j + 0.5) * cell, y + (i + 0.5) * cell, cell * 0.42, color, { weight: 900 });
    }
  },

  drawMatrix(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const B = b.state;
    const cell = Math.min(cw * 0.085, ch * 0.2); const y = ch * 0.26;
    const R = matrixResult(B.A, B.B, B.op);
    const prev = this.from?.cells ?? 0; const cells = b.op === 'cell' ? sub(u, 0.3, 0.9) : b.op === 'cells' ? prev + (B.cells - prev) * sub(u, 0, 0.9) : B.cells;
    const order = [[0, 0], [0, 1], [1, 0], [1, 1]];
    const cur = Math.min(3, Math.floor(cells));
    const [ci, cj] = order[b.op === 'cell' ? 0 : cur];
    const active = b.op === 'cell' || b.op === 'cells';
    const sign = { add: '+', sub: '−', mul: '×' }[B.op];
    // laid out left to right in reading order (matrices read the same in Arabic books)
    const xA = cw * 0.04; const xB = xA + cell * 2 + 64 * k; const xR = xB + cell * 2 + 64 * k;
    this.matrixAt(ctx, B.A, xA, y, cell, INK, (i, j) => (active && (B.op === 'mul' ? i === ci : i === ci && j === cj) ? 'rgba(47,111,209,0.22)' : null));
    this.words(ctx, sign, xA + cell * 2 + 35 * k, y + cell, 40 * k, INK, { weight: 900 });
    this.matrixAt(ctx, B.B, xB, y, cell, INK, (i, j) => (active && (B.op === 'mul' ? j === cj : i === ci && j === cj) ? 'rgba(240,138,36,0.25)' : null));
    this.words(ctx, '=', xB + cell * 2 + 35 * k, y + cell, 40 * k, INK, { weight: 900 });
    const shownR = R.map((row, i) => row.map((v, j) => (order.findIndex(([a, c]) => a === i && c === j) < Math.floor(cells + 1e-6) ? v : null)));
    this.matrixAt(ctx, shownR, xR, y, cell, COLORS.red, (i, j) => (active && i === ci && j === cj ? 'rgba(224,72,62,0.15)' : null));
    if (active) {
      const t = B.op === 'mul' ? `${this.num(B.A[ci][0])}×${this.num(B.B[0][cj])} + ${this.num(B.A[ci][1])}×${this.num(B.B[1][cj])} = ${this.num(R[ci][cj])}` : `${this.num(B.A[ci][cj])} ${sign} ${this.num(B.B[ci][cj])} = ${this.num(R[ci][cj])}`;
      this.words(ctx, t, cw * 0.4, y + cell * 2 + 60 * k, 28 * k, INK, { weight: 900, halo: true });
    }
    this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.9 : cw * 0.1, ch * 0.95, 105 * k, active ? 'point' : b.op === 'done' ? 'cheer' : 'stand', HELPERS[1], this.dir === 'rtl' ? -1 : 1);
    this.focus = { x: xR + (cj + 0.5) * cell, y: y + (ci + 0.5) * cell };
    if (b.op === 'done') this.confetti(ctx, u);
  },

  // ------------------------------------------------------------------ the lesson's own beats

  drawIntro(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const L = b.lesson;
    ctx.save(); ctx.globalAlpha = 0.16; try { this[this.painterOf(this.scene.kind)](ctx, 0); } catch { /* the scene behind is only a hint */ } ctx.restore();
    this.focus = null;
    const a = easeOut(sub(u, 0, 0.35)); const w = Math.min(cw * 0.78, 720 * k); const h = ch * 0.62; const x = (cw - w) / 2; const y = ch * 0.18 - (1 - a) * 30 * k;
    ctx.save(); ctx.globalAlpha = a;
    this.panel(ctx, x, y, w, h, 'rgba(255,255,255,0.96)', 'rgba(47,111,209,0.35)');
    // grade ribbon
    ctx.fillStyle = COLORS.blue; this.rrect(ctx, x + w - 190 * k, y - 18 * k, 170 * k, 40 * k, 20 * k); ctx.fill();
    this.words(ctx, `الصف ${L.gradeName}`, x + w - 105 * k, y + 2 * k, 20 * k, '#fff', { weight: 900 });
    this.words(ctx, L.unit, x + w / 2, y + 52 * k, 20 * k, 'rgba(23,50,87,0.65)', { weight: 800 });
    this.words(ctx, L.topicName, x + w / 2, y + 108 * k, 44 * k, INK, { weight: 900 });
    this.text(ctx, L.title, x + w / 2, y + 170 * k, 26 * k, COLORS.purple, { weight: 800 });
    this.text(ctx, `🎯 ${L.goal}`, x + w / 2, y + 226 * k, 22 * k, COLORS.green, { weight: 800 });
    ctx.restore();
    // three helpers wave from the bottom
    for (let i = 0; i < 3; i += 1) this.helperAt(ctx, cw * (0.36 + i * 0.14), ch * 0.97 + (1 - backOut(sub(u, 0.1 + i * 0.1, 0.6 + i * 0.1))) * 120 * k, 92 * k, 'cheer', HELPERS[i], i === 1 ? 1 : -1);
  },

  drawWorked(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const L = b.lesson;
    // a chalkboard
    const x = cw * 0.05; const y = ch * 0.05; const w = cw * 0.9; const h = ch * 0.8;
    ctx.save(); ctx.fillStyle = '#1f4d3a'; ctx.strokeStyle = '#8a5a37'; ctx.lineWidth = 12 * k; this.rrect(ctx, x, y, w, h, 12 * k); ctx.fill(); ctx.stroke(); ctx.restore();
    this.words(ctx, 'مثال محلول', x + w / 2, y + 34 * k, 24 * k, '#ffe08a', { weight: 900 });
    if (this.scene?.verified) {
      ctx.save(); ctx.translate(x + 120 * k, y + 34 * k); ctx.rotate(-0.08); ctx.fillStyle = 'rgba(35,147,90,0.95)'; this.rrect(ctx, -104 * k, -17 * k, 208 * k, 34 * k, 8 * k); ctx.fill(); ctx.restore();
      this.words(ctx, '✔ تحقق منه محرك الرياضيات', x + 120 * k, y + 32 * k, 15 * k, '#fff', { weight: 900 });
    }
    const steps = L.steps; const n = steps.length; const lineH = Math.min(78 * k, (h - 90 * k) / n);
    const size = Math.min(34 * k, lineH * 0.5);
    let last = null;
    for (let i = 0; i < L.shown; i += 1) {
      let st = steps[i]; const isNew = i === L.shown - 1; const reveal = isNew ? sub(u, 0, 0.7) : 1;
      const ly = y + 84 * k + i * lineH + lineH / 2;
      const mathX = this.dir === 'rtl' ? x + w * 0.62 : x + w * 0.38; const whyX = this.dir === 'rtl' ? x + w * 0.2 : x + w * 0.8;
      ctx.save(); ctx.globalAlpha = reveal;
      const final = i === n - 1;
      // maths with Arabic words inside go as words; plain maths is typeset. Book letters in Arabic.
      st = { ...st, expr: arabicLetters(st.expr) };
      const wide = (t, z, f) => Math.min(1, f / (this.wordsW(ctx, arabicText(t, this.digits()), z) || 1)); // 5.13: a long line is written smaller, never over the reason beside it
      if (/[؀-ۿ]/.test(st.expr.replace(/هـ/g, ''))) this.text(ctx, st.expr, mathX, ly, size * 0.9 * wide(st.expr, size * 0.9, w * (final ? 0.45 : 0.52)), final ? '#ffe08a' : '#ffffff', { weight: 800 });
      else this.maths(ctx, st.expr, mathX, ly, size * Math.min(1, (w * 0.52) / (this.mathW(st.expr, size) || 1)), final ? '#ffe08a' : '#ffffff', { halo: false });
      if (st.why) this.text(ctx, st.why, whyX, ly, size * 0.55 * wide(st.why, size * 0.55, w * 0.34), '#bfe3cf', { weight: 700 });
      ctx.restore();
      if (isNew) last = { x: mathX, y: ly };
    }
    if (L.shown === n && b.op === 'worked' && u > 0.6) { ctx.save(); ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3 * k; const ly = y + 84 * k + (n - 1) * lineH + lineH / 2; ctx.strokeRect(x + w * 0.38, ly - lineH * 0.4, w * 0.48, lineH * 0.8); ctx.restore(); }
    // the helper writes with chalk next to the newest line
    if (last) this.helperAt(ctx, last.x + (this.dir === 'rtl' ? 1 : -1) * w * 0.3, Math.min(y + h - 10 * k, last.y + 46 * k), 70 * k, u < 0.7 ? 'cut' : 'point', HELPERS[0], this.dir === 'rtl' ? -1 : 1);
    this.focus = last;
  },

  drawQuiz(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const L = b.lesson;
    const asking = this.phase === 'ask';
    this.panel(ctx, cw * 0.06, ch * 0.04, cw * 0.88, ch * 0.2, 'rgba(255,248,225,0.97)', COLORS.yellow);
    this.text(ctx, L.q, cw * 0.5, ch * 0.14, Math.min(32 * k, (cw * 0.8) / Math.max(10, L.q.length) * 1.7), INK, { weight: 900 });
    const cwid = cw * 0.36; const chh = ch * 0.2;
    L.choices.forEach((c, i) => {
      const col = i % 2; const row = Math.floor(i / 2);
      const x = this.dir === 'rtl' ? cw * 0.52 - col * (cwid + cw * 0.04) : cw * 0.12 + col * (cwid + cw * 0.04);
      const y = ch * 0.32 + row * (chh + ch * 0.05);
      const right = i === L.answer; const rv = L.reveal ? easeOut(sub(u, 0, 0.4)) : 0;
      const pop = right && L.reveal ? backOut(sub(u, 0, 0.5)) * 0.06 : 0;
      ctx.save(); ctx.translate(x + cwid / 2, y + chh / 2); ctx.scale(1 + pop, 1 + pop); ctx.translate(-(x + cwid / 2), -(y + chh / 2));
      ctx.globalAlpha = L.reveal && !right ? 1 - rv * 0.6 : 1;
      this.panel(ctx, x, y, cwid, chh, right && L.reveal ? '#d9f5e3' : '#ffffff', right && L.reveal ? COLORS.green : 'rgba(23,50,87,0.25)');
      ctx.fillStyle = [COLORS.red, COLORS.blue, COLORS.green, COLORS.orange][i]; ctx.beginPath(); ctx.arc(this.dir === 'rtl' ? x + cwid - 34 * k : x + 34 * k, y + chh / 2, 22 * k, 0, TAU); ctx.fill();
      this.words(ctx, LETTERS[i], this.dir === 'rtl' ? x + cwid - 34 * k : x + 34 * k, y + chh / 2 + 1 * k, 22 * k, '#fff', { weight: 900 });
      if (/[؀-ۿ]/.test(c)) this.text(ctx, c, x + cwid / 2, y + chh / 2, 28 * k, INK, { weight: 900 });
      else this.maths(ctx, c, x + cwid / 2, y + chh / 2, Math.min(38 * k, chh * 0.42), INK);
      if (right && L.reveal) this.words(ctx, '✔', this.dir === 'rtl' ? x + 30 * k : x + cwid - 30 * k, y + chh / 2, 30 * k, COLORS.green, { weight: 900 });
      if (L.picked === i && !right) this.words(ctx, '✗', this.dir === 'rtl' ? x + 30 * k : x + cwid - 30 * k, y + chh / 2, 30 * k, COLORS.red, { weight: 900 });
      ctx.restore();
      this.hits.push({ x, y, w: cwid, h: chh, choice: i });
    });
    if (asking) this.askBadge(ctx, cw * 0.5, ch * 0.3 + chh + ch * 0.025);
    const hx = this.dir === 'rtl' ? cw * 0.06 : cw * 0.94;
    this.helperAt(ctx, hx, ch * 0.97, 100 * k, L.reveal ? 'cheer' : 'think', HELPERS[2], this.dir === 'rtl' ? 1 : -1);
    if (L.reveal) { this.confetti(ctx, u); this.sparkles(ctx, cw * 0.5, ch * 0.5, sub(u, 0, 0.6), 10, 80 * k); }
    this.focus = { x: cw * 0.5, y: ch * 0.5 };
  },
};

/** A tap on an answer card during the check question: right → the answer beat; wrong → a gentle «جرب مرة ثانية». */
M.pickChoice = function pickChoice(i) {
  const b = this.beat;
  if (!b?.lesson || (b.op !== 'quiz' && b.op !== 'reveal')) return false;
  if (b.op === 'reveal') return false;
  if (i === b.lesson.answer) { this.paused = false; this.go(this.i + 1, { ask: false }); return true; }
  b.lesson = { ...b.lesson, picked: i };
  this.d.say?.('قريب! فكّروا مرة ثانية 🤔', 'calm'); this.d.play?.('head_shake');
  this.kick(true);
  return false;
};

function rngLite(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

/** The painter for each lesson op and each new kind. */
export const LESSON_OPS = { intro: 'drawIntro', worked: 'drawWorked', quiz: 'drawQuiz', reveal: 'drawQuiz', ...WAYS_OPS };
export const MATHS_PAINTERS = { angle: 'drawAngle', triangle: 'drawTriangle', circle: 'drawCircle', graph: 'drawGraph', chance: 'drawChance', chart: 'drawChart', pattern: 'drawPattern', transform: 'drawTransform', volume: 'drawVolume', ratio: 'drawRatio', tiles: 'drawTiles', venn: 'drawVenn', matrix: 'drawMatrix', figure: 'drawFigure' };

/** Adds the painters to LiveExplain's prototype (once). */
export function installMathsPainters(Cls) {
  for (const [name, f] of Object.entries({ ...M, ...FIGURE, ...WAYS_PAINT })) if (!Cls.prototype[name]) Cls.prototype[name] = f;
}
