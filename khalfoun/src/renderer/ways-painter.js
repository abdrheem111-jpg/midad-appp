// Khalfoun 5.13: draws the beats that belong to a strategy (core/om-teach.js): the story or the things in
// hand, the pupil's wrong answer and where it went wrong, cards to compare, a table that fills in, and the
// answer checked backwards. Installed on LiveExplain with the other maths painters: the same card, colours,
// voice and living Khalfoun.

import { SAFE } from '../core/safe-colors.js';

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const sub = (u, a, b) => clamp01((u - a) / (b - a));
const out = (t) => 1 - (1 - t) ** 3;
const pop = (t) => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const INK = '#173257';
const arabic = (s) => /[؀-ۿ]/.test(String(s).replace(/هـ/g, ''));

export const WAYS_PAINT = {
  /** Maths or words, as big as fits in w. */
  fitText(ctx, s, x, y, size, w, color = INK, o = {}) {
    const t = String(s); let z = size;
    if (arabic(t)) { const W = this.wordsW(ctx, t, z, o.weight || 800); if (W > w) z *= w / W; this.text(ctx, t, x, y, z, color, { weight: 800, ...o }); } else { const W = this.mathW(t, z) || 1; if (W > w) z *= w / W; this.maths(ctx, t, x, y, z, color, { halo: false, ...o }); }
    return z;
  },
  /** Words on as many lines as they need. */
  wrapText(ctx, s, x, y, size, w, color = INK, { weight = 900, gap = 1.55, max = 5 } = {}) {
    const W = String(s).split(/\s+/); let L = ['']; let z = size;
    for (let tries = 0; tries < 6; tries += 1) { L = ['']; for (const q of W) { const t = L.at(-1) ? `${L.at(-1)} ${q}` : q; if (this.wordsW(ctx, t, z, weight) > w && L.at(-1)) L.push(q); else L[L.length - 1] = t; } if (L.length <= max) break; z *= 0.88; }
    L.forEach((t, i) => this.text(ctx, t, x, y + (i - (L.length - 1) / 2) * z * gap, z, color, { weight })); return L.length * z * gap;
  },
  /** A small ribbon with the name of the strategy. */
  wayRibbon(ctx, L, x, y) {
    const { k } = this; const t = `${L.icon || '✨'} ${L.wayName}`; const w = this.wordsW(ctx, t, 18 * k, 900) + 34 * k;
    ctx.save(); ctx.fillStyle = SAFE.purple; this.rrect(ctx, x - w / 2, y - 17 * k, w, 34 * k, 17 * k); ctx.fill(); ctx.restore(); this.words(ctx, t, x, y + 1 * k, 18 * k, '#fff', { weight: 900 });
  },

  drawHook(ctx, u) {
    const { cw, ch, k } = this; const L = this.beat.lesson; const a = out(sub(u, 0, 0.3)); const x = cw * 0.09; const w = cw * 0.82; const y = ch * 0.12; const h = ch * 0.5;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(0, (1 - a) * 24 * k); this.panel(ctx, x, y, w, h, '#FFF8E6', SAFE.orange);
    this.wayRibbon(ctx, L, cw / 2, y); this.words(ctx, L.icon || '✨', cw / 2, y + h * 0.2, 46 * k, INK);
    this.wrapText(ctx, L.text, cw / 2, y + h * 0.62, 34 * k, w * 0.86); ctx.restore();
    for (let i = 0; i < 3; i += 1) this.helperAt(ctx, cw * (0.32 + i * 0.18), ch * 0.96 + (1 - pop(sub(u, 0.12 + i * 0.12, 0.6 + i * 0.12))) * 110 * k, 96 * k, i === 1 ? 'cheer' : 'stand', [SAFE.blue, SAFE.red, SAFE.green][i], i === 2 ? 1 : -1);
    this.focus = { x: cw / 2, y: y + h * 0.6 };
  },

  drawSlip(ctx, u) {
    const { cw, ch, k } = this; const L = this.beat.lesson; const open = L.shown === 1 && this.phase !== 'ask'; const v = open ? u : 0; const x = cw * 0.08; const w = cw * 0.84;
    this.panel(ctx, x, ch * 0.05, w, ch * 0.72, '#ffffff', 'rgba(23,50,87,0.25)'); this.wayRibbon(ctx, { ...L, icon: '🔍' }, cw / 2, ch * 0.05);
    this.fitText(ctx, L.q, cw / 2, ch * 0.17, 32 * k, w * 0.84);
    this.words(ctx, 'جواب طالب', x + w - 80 * k, ch * 0.3, 18 * k, 'rgba(23,50,87,0.6)', { weight: 800 });
    const y = ch * 0.39; const z = this.fitText(ctx, L.wrong, cw / 2, y, 40 * k, w * 0.8, SAFE.red); void z;
    if (open) {
      const W = Math.min(w * 0.84, (arabic(L.wrong) ? this.wordsW(ctx, String(L.wrong), 40 * k, 800) : this.mathW(String(L.wrong), 40 * k)) + 30 * k); const t = out(sub(v, 0, 0.25));
      ctx.save(); ctx.strokeStyle = SAFE.red; ctx.lineWidth = 6 * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cw / 2 - W / 2, y + 12 * k); ctx.lineTo(cw / 2 - W / 2 + W * t, y + 12 * k - 24 * k * t); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.globalAlpha = out(sub(v, 0.2, 0.45)); this.panel(ctx, x + w * 0.06, ch * 0.48, w * 0.88, ch * 0.11, 'rgba(255,244,214,0.95)', SAFE.yellow); this.fitText(ctx, L.why, cw / 2, ch * 0.537, 24 * k, w * 0.82); ctx.restore();
      ctx.save(); ctx.globalAlpha = out(sub(v, 0.45, 0.7)); this.words(ctx, '✔', cw * 0.84, ch * 0.68, 34 * k, SAFE.green, { weight: 900 }); this.fitText(ctx, L.right, cw / 2, ch * 0.68, 38 * k, w * 0.6, SAFE.green); ctx.restore();
    }
    this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.1 : cw * 0.9, ch * 0.97, 100 * k, open ? 'cheer' : 'think', SAFE.green, this.dir === 'rtl' ? 1 : -1); this.focus = { x: cw / 2, y };
  },

  drawCompare(ctx, u) {
    const { cw, ch, k } = this; const L = this.beat.lesson; const C = L.cards; const n = C.length; const gap = cw * 0.03; const w = (cw * 0.9 - gap * (n - 1)) / n; const y = ch * 0.16; const h = ch * 0.5; const col = [SAFE.blue, SAFE.orange, SAFE.green]; const asking = this.phase === 'ask';
    this.wayRibbon(ctx, { ...L, icon: '⚖️' }, cw / 2, ch * 0.07);
    C.slice(0, L.shown - (asking ? 1 : 0)).forEach(([e, why], i) => {
      const fresh = i === L.shown - 1; const a = fresh ? pop(sub(u, 0, 0.4)) : 1; const x = this.dir === 'rtl' ? cw * 0.95 - w - i * (w + gap) : cw * 0.05 + i * (w + gap);
      ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(a, a); ctx.translate(-(x + w / 2), -(y + h / 2)); this.panel(ctx, x, y, w, h, '#ffffff', col[i]);
      ctx.fillStyle = col[i]; this.rrect(ctx, x, y, w, 12 * k, 6 * k); ctx.fill();
      if (arabic(e)) this.wrapText(ctx, e, x + w / 2, y + h * 0.4, 30 * k, w * 0.86, col[i], { max: 3 }); else this.fitText(ctx, e, x + w / 2, y + h * 0.4, 42 * k, w * 0.86, col[i]);
      this.wrapText(ctx, why, x + w / 2, y + h * 0.77, 21 * k, w * 0.86, INK, { weight: 800, max: 3 }); ctx.restore();
      if (fresh) this.focus = { x: x + w / 2, y: y + h * 0.4 };
    });
    for (let i = 0; i < 2; i += 1) this.helperAt(ctx, cw * (i ? 0.24 : 0.76), ch * 0.97, 92 * k, asking ? 'think' : 'point', [SAFE.blue, SAFE.orange][i], i ? 1 : -1);
  },

  drawWayTable(ctx, u) {
    const { cw, ch, k } = this; const L = this.beat.lesson; const R = L.rows; const nR = R.length; const nC = Math.max(...R.map((r) => r.length)); const W = cw * 0.86; const H = Math.min(ch * 0.66, nR * 78 * k); const w = W / nC; const h = H / nR; const x0 = (cw - W) / 2; const y0 = ch * 0.13 + (ch * 0.66 - H) / 2; const rtl = this.dir === 'rtl'; const shown = L.shown - (this.phase === 'ask' ? 1 : 0);
    this.wayRibbon(ctx, { ...L, icon: '🗂️' }, cw / 2, ch * 0.065);
    R.forEach((r, i) => r.forEach((s, j) => {
      const at = L.wide ? j : i; const x = rtl ? x0 + (nC - 1 - j) * w : x0 + j * w; const y = y0 + i * h; const head = i === 0 || j === 0; const on = at < shown; const fresh = at === shown - 1;
      ctx.save(); ctx.fillStyle = head ? 'rgba(0,114,178,0.14)' : fresh && on ? 'rgba(230,159,0,0.16)' : '#ffffff'; ctx.strokeStyle = 'rgba(23,50,87,0.35)'; ctx.lineWidth = 2 * k; ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); ctx.restore();
      if (!on) { if (at === shown) this.words(ctx, '؟', x + w / 2, y + h / 2, h * 0.42, SAFE.red, { weight: 900 }); return; }
      if (s === '' || s == null) return; ctx.save(); ctx.globalAlpha = fresh ? out(sub(u, 0.05 + i * 0.08, 0.35 + i * 0.08)) : 1; this.fitText(ctx, s, x + w / 2, y + h / 2, Math.min(30 * k, h * 0.42), w * 0.88, head ? SAFE.blue : fresh ? SAFE.red : INK); ctx.restore();
    }));
    this.helperAt(ctx, rtl ? cw * 0.08 : cw * 0.92, ch * 0.98, 96 * k, this.phase === 'ask' ? 'think' : 'point', SAFE.green, rtl ? 1 : -1); this.focus = { x: cw / 2, y: y0 + H / 2 };
  },

  drawBack(ctx, u) {
    const { cw, ch, k } = this; const L = this.beat.lesson; const open = this.phase !== 'ask'; const x = cw * 0.1; const w = cw * 0.8;
    this.panel(ctx, x, ch * 0.08, w, ch * 0.66, '#ffffff', SAFE.green); this.wayRibbon(ctx, { ...L, icon: '↩️' }, cw / 2, ch * 0.08);
    this.words(ctx, 'الجواب اللي طلعنا', cw / 2, ch * 0.19, 20 * k, 'rgba(23,50,87,0.6)', { weight: 800 }); this.fitText(ctx, L.answer, cw / 2, ch * 0.29, 42 * k, w * 0.8, SAFE.blue);
    if (open) {
      const t = out(sub(u, 0, 0.3)); ctx.save(); ctx.strokeStyle = SAFE.orange; ctx.lineWidth = 6 * k; ctx.lineCap = 'round'; const cx = cw / 2; const y = ch * 0.415; ctx.beginPath(); ctx.arc(cx, y - 14 * k, 26 * k, Math.PI * 0.1, Math.PI * (0.1 + 1.5 * t)); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.globalAlpha = out(sub(u, 0.25, 0.55)); this.fitText(ctx, L.why, cw / 2, ch * 0.52, 23 * k, w * 0.84, SAFE.orange); this.fitText(ctx, L.expr, cw / 2, ch * 0.63, 36 * k, w * 0.84); ctx.restore();
      if (u > 0.6) this.words(ctx, '✔', x + w - 46 * k, ch * 0.67, 44 * k, SAFE.green, { weight: 900 });
    }
    this.helperAt(ctx, this.dir === 'rtl' ? cw * 0.09 : cw * 0.91, ch * 0.97, 100 * k, open ? 'cheer' : 'think', SAFE.blue, this.dir === 'rtl' ? 1 : -1); this.focus = { x: cw / 2, y: ch * 0.6 };
  },
};
/** Which painter draws which beat. */
export const WAYS_OPS = { hook: 'drawHook', slip: 'drawSlip', compare: 'drawCompare', table: 'drawWayTable', back: 'drawBack' };
