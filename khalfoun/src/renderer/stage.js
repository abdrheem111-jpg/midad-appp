// Khalfoun 3.17: the explanation stage's painter. The live-explain card (renderer/live-explain.js)
// plays a stage scene (core/stage-script.js) beat by beat; on each frame it asks this painter for the
// picture of the current beat at progress u (0..1). The painter lays the stage out with
// core/stage-layout.js (once per beat and card size, cached), then draws:
//   • what the beat brings appearing one after another (cards pop, text is written from the right,
//     arrows and lines draw themselves, pins drop on the map, tree branches grow, bars rise…),
//   • what was already there gliding to its new place when the stage re-arranges itself,
//   • the marks (marker sweep, hand-drawn circle and underline, glow, ✔ ✘ stamps),
//   • a soft halo on the thing Khalfoun is talking about (Mayer's signalling), and that point goes to
//     Khalfoun so he looks and points there (open palm: never a finger at the class).
// Text is drawn by the browser (canvas direction rtl), so Arabic letters join properly; an English
// word is drawn left to right. The card only draws while something moves (≤30 fps, idle when still).

import { layoutStage, wrapLines } from '../core/stage-layout.js';
import { hitBox } from '../core/alive/director.js';
import { CONTAINERS, dirOf } from '../core/stage-script.js';
import { REGIONS, projection } from '../core/stage-maps.js';
import { mathBox, drawCanvas } from './math-render.js';
import { frameOf, applyFrame, combine, atRest, changesPlace, leaves, ARRIVE } from '../core/motion-verbs.js';

const TAU = Math.PI * 2;
const FONT_FACE = "Tajawal, 'Segoe UI', 'Segoe UI Emoji', 'Noto Color Emoji', Tahoma, sans-serif";
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const lerp = (a, b, t) => a + (b - a) * t;
const sub = (u, a, b) => clamp01((u - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const backOut = (t) => { const c = 1.6; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const bounceOut = (t) => {
  const n = 7.5625; const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};
const AR = '٠١٢٣٤٥٦٧٨٩';

/** The stage's colours (strong, readable on a projector) and their soft tints. */
export const PALETTE = {
  blue: ['#2563c9', '#e6efff'], red: ['#d0343a', '#ffe8e6'], green: ['#1f8f55', '#e2f6ea'], orange: ['#e0700f', '#fff0de'],
  purple: ['#7445d1', '#efe8ff'], teal: ['#11908a', '#ddf5f3'], pink: ['#d23f7a', '#ffe6f0'], gold: ['#b98a00', '#fff6d6'],
  gray: ['#5f6f86', '#eef1f5'], brown: ['#8b5a36', '#f5ebe2'],
};
/** Each subject's accent and the order its things take colours in. */
export const THEMES = {
  arabic: { accent: 'red', seq: ['red', 'blue', 'green', 'orange', 'purple', 'teal'], bg: ['#fffaf3', '#fff1e3'] },
  islamic: { accent: 'green', seq: ['green', 'teal', 'gold', 'blue', 'brown', 'purple'], bg: ['#f7fcf7', '#e9f6ec'] },
  science: { accent: 'teal', seq: ['teal', 'blue', 'orange', 'green', 'purple', 'red'], bg: ['#f4fbff', '#e3f3fb'] },
  geography: { accent: 'green', seq: ['green', 'blue', 'orange', 'teal', 'brown', 'red'], bg: ['#f6fbf4', '#e7f3e1'] },
  history: { accent: 'brown', seq: ['brown', 'red', 'gold', 'blue', 'green', 'purple'], bg: ['#fffaf0', '#f8eedb'] },
  social: { accent: 'orange', seq: ['orange', 'blue', 'green', 'purple', 'teal', 'red'], bg: ['#fffaf4', '#fdf0e2'] },
  english: { accent: 'purple', seq: ['purple', 'blue', 'pink', 'orange', 'green', 'teal'], bg: ['#fbf8ff', '#f0eaff'] },
  math: { accent: 'blue', seq: ['blue', 'orange', 'green', 'purple', 'red', 'teal'], bg: ['#f7faff', '#e9f1ff'] },
  other: { accent: 'blue', seq: ['blue', 'orange', 'green', 'purple', 'teal', 'red'], bg: ['#f7faff', '#eaf1ff'] },
};

const EMPTY_STATE = Object.freeze({ order: [], marks: {}, objs: {}, v: -1 });

export class StagePainter {
  /** @param {object} le the LiveExplain card (its canvas helpers, clock, calm, digits) */
  constructor(le) {
    this.le = le;
    this.cache = new WeakMap(); // state object → {size key, layout} (versions repeat across scenes, objects do not)
    this.widths = new Map();
  }

  font(px, weight = 800) { return `${weight} ${Math.round(px)}px ${FONT_FACE}`; }
  /** Arabic words with the teacher's digits: «12 سنة» is shown «١٢ سنة»; an English line stays as it is (5.13). */
  show(text) { const t = this.le.line?.(text) ?? String(text ?? ''); return this.le.digits() === 'latin' || !/[0-9]/.test(t) || dirOf(t) !== 'rtl' ? t : t.replace(/[0-9]/g, (d) => AR[d]).replace(/([٠-٩])\.([٠-٩])/g, '$1٫$2'); }
  /** Text width (cached) with the real fonts. */
  measure(text, px, weight = 800) {
    text = this.show(text);
    const key = `${weight}|${Math.round(px)}|${text}`;
    let w = this.widths.get(key);
    if (w === undefined) {
      const ctx = this.le.ctx;
      ctx.save(); ctx.font = this.font(px, weight); w = ctx.measureText(String(text || '')).width; ctx.restore();
      if (this.widths.size > 3000) this.widths.clear();
      this.widths.set(key, w);
    }
    return w;
  }

  /** Where a thing is right now (his hand leads it). */
  liveRect(id) { return this.rect ? this.rect(id) : null; }
  layout(state) {
    const w = this.le.cw; const h = this.le.ch; const key = `${Math.round(w)}|${Math.round(h)}`;
    const hit = this.cache.get(state);
    if (hit?.key === key) return hit.L;
    const L = layoutStage(state.objs, state.order, { W: w, H: h, measure: (t, px) => this.measure(t, px) });
    this.cache.set(state, { key, L });
    return L;
  }

  get theme() { return THEMES[this.le.scene?.subject] || THEMES.other; }
  /** An element's colour: its own, or the theme's next one (stable by its order). */
  colorOf(e, fallback) {
    if (e?.color && PALETTE[e.color]) return PALETTE[e.color];
    if (fallback) return PALETTE[fallback];
    const seq = this.theme.seq;
    return PALETTE[seq[((e?.n || 1) - 1) % seq.length]];
  }
  num(v) { return this.le.digits() === 'latin' ? String(v) : String(v).replace(/[0-9]/g, (d) => AR[d]).replace('.', '٫').replace(/^-/, '−'); }

  // ------------------------------------------------------------------ the frame

  /**
   * Draws the current beat at progress u. Sets le.focus (the point Khalfoun talks about) and le.hits.
   */
  draw(ctx, u) {
    const le = this.le; const W = le.cw; const H = le.ch; this.W = W; this.H = H; this.background(ctx);
    const T = le.teacher?.on && le.phase !== 'ask' ? le.teacher : null; // 5.13: his hands bring, move and mark the things
    const beat = le.beat;
    if (!beat) return;
    const prev = le.i > 0 ? le.scene.beats[le.i - 1].state : EMPTY_STATE;
    const cur = beat.state;
    const playing = le.phase === 'play' || le.phase === 'hold' || le.phase === 'wait';
    const st = playing ? cur : prev; // asking: the stage as it was, the new things wait for the answer
    const P = this.layout(prev); const C = this.layout(st);
    this.F = C.F;
    this.t = le.t || 0;
    const uAll = playing ? u : 0;
    // 3.27: a beat with verbs first shows what it brings (base), then acts (motion)
    const mf = playing && beat.moves?.length ? (beat.motionFrom ?? 1) : 1;
    const uu = mf < 1 ? sub(uAll, 0, mf) : uAll;
    const um = T && mf < 1 ? T.motion() : mf < 1 ? sub(uAll, mf, 1) : (playing ? uAll : 0);

    // appear / move / leave progress of every id
    const addedNow = playing ? beat.added || [] : [];
    const upNow = playing ? beat.updated || [] : [];
    const n = addedNow.length + upNow.length;
    const span = n <= 1 ? 0.8 : Math.min(0.55, 1.6 / n);
    const step = n <= 1 ? 0 : (0.92 - span) / (n - 1);
    this.appear = new Map(); this.updating = new Map();
    addedNow.forEach((id, k) => this.appear.set(id, le.calm() ? 1 : T?.appear(id) ?? sub(uu, k * step, k * step + span)));
    upNow.forEach((id, k) => this.updating.set(id, sub(uu, (addedNow.length + k) * step, (addedNow.length + k) * step + span)));
    const moves = playing ? beat.moves || [] : [];
    const byId = new Map();
    for (const m of moves) { if (!byId.has(m.id)) byId.set(m.id, []); byId.get(m.id).push(m); }
    const firstChange = moves.find(changesPlace);
    const move = firstChange ? ease(sub(um, firstChange.t0, firstChange.t1)) : ease(sub(uu, 0, 0.45));
    const baseRect = (id) => {
      const b = C.rects.get(id); const a = P.rects.get(id);
      if (!b) return a || null;
      if (!a || !playing || a === b || !prev.order.includes(id)) return b;
      const own = byId.get(id)?.find(changesPlace);
      return tweenRect(a, b, own ? ease(sub(um, own.t0, own.t1)) : move);
    };
    /** The frame of everything a thing acts out on this beat, now. */
    this.frame = (id, rest) => {
      const ms = byId.get(id);
      if (!ms || !rest || this.le.calm()) return null;
      let f = null;
      for (const m of ms) {
        if (leaves(m)) continue;
        const t = ARRIVE.includes(m.verb) ? (this.appear.get(id) ?? 1) : sub(um, m.t0, m.t1);
        if (t <= 0 && !ARRIVE.includes(m.verb)) continue;
        const g = { r: rest, F: this.F, W, H };
        if (m.to) g.to = baseRect(m.to);
        if (changesPlace(m)) { const a = P.rects.get(id); const b = C.rects.get(id); g.dist = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }
        f = combine(f, frameOf(m, t, g));
      }
      return f && !atRest(f) ? f : null;
    };
    this.rect = (id) => {
      const r = baseRect(id);
      const v = T && r && st.objs[id]?.in ? T.view(id) : null; if (v) return { ...r, x: r.x + v.dx, y: r.y + v.dy };
      const f = this.frame(id, r);
      if (!f) return r;
      // a thing in a container moves with its rect; a top-level one also turns and fades (element())
      return applyFrame(r, st.objs[id]?.in ? f : { ...f, sx: 1 });
    };
    this.L = C;
    this.objs = st.objs;
    le.hits = [];

    const vis = st.order.map((id) => st.objs[id]).filter(Boolean);
    const gone = playing ? (beat.removed || []).map((id) => prev.objs[id]).filter(Boolean) : [];
    const fade = 1 - sub(uu, 0, 0.35);
    // leaving things fade out where they were (3.27: or fly into a thing / off the stage)
    const leaving = new Map(moves.filter(leaves).map((m) => [m.id, m]));
    const plain = gone.filter((g) => !leaving.has(g.id) && !leaving.has(g.in)); this.held = null;
    if (plain.length && (fade > 0 || (T && !T.settled))) {
      ctx.save(); if (T) this.held = (id) => (T.g(id) ? T.view(id) : { dx: 0, dy: 0, r: 0, s: 1, sx: 1, sy: 1, a: fade }); else ctx.globalAlpha = fade;
      const keep = { rect: this.rect, objs: this.objs, L: this.L, appear: this.appear };
      this.rect = (id) => P.rects.get(id); this.objs = prev.objs; this.L = P; this.appear = new Map();
      for (const e of plain.filter((g) => !g.in)) this.element(ctx, e, plain.filter((g) => g.in === e.id));
      Object.assign(this, keep);
      ctx.restore();
    }
    this.held = T ? (id) => T.view(id) : null;
    const flyers = [];
    for (const [id, m] of leaving) {
      const e = prev.objs[id]; const r0 = P.rects.get(id);
      const t = sub(um, m.t0, m.t1);
      if (!e || !r0 || t >= 1) continue;
      const f = this.le.calm() ? { dx: 0, dy: 0, s: 1, sx: 1, r: 0, a: 1 - t } : frameOf(m, t, { r: r0, to: m.to ? this.rect(m.to) : null, F: this.F, W, H });
      flyers.push({ e, r0, f });
    }

    const tops = vis.filter((e) => !e.in && e.type !== 'arrow');
    for (const e of tops) this.element(ctx, e, vis.filter((x) => x.in === e.id));
    for (const e of vis.filter((x) => x.type === 'arrow')) this.arrowEl(ctx, e);
    this.held = null;
    // what flies away is drawn last, over the stage
    for (const { e, r0, f } of flyers) {
      if (f.a <= 0) continue;
      if (e.in) { this.ghost(ctx, e, applyFrame(r0, f), f); continue; }
      const keep = { rect: this.rect, objs: this.objs, L: this.L, appear: this.appear };
      const rr = applyFrame(r0, { ...f, sx: 1 });
      this.rect = (id) => (id === e.id ? rr : P.rects.get(id)); this.objs = prev.objs; this.L = P; this.appear = new Map();
      this.transformed(ctx, rr, f, () => {
        const f2 = this[`draw_${e.type}`];
        if (f2) f2.call(this, ctx, e, rr, 1, prev.order.map((x) => prev.objs[x]).filter((x) => x?.in === e.id));
      });
      Object.assign(this, keep);
    }
    // marks
    const markedNow = new Map((playing ? beat.marked || [] : []).map((m, k) => [m.id, T ? T.mark(m.id) : sub(uu, 0.15 + k * 0.12, 0.65 + k * 0.12)]));
    for (const [id, style] of Object.entries(st.marks || {})) {
      const part = st.objs[id]?.type === 'part'; const r = part ? this.focusRect(id) : this.rect(id);
      if (r && part && (style === 'highlight' || style === 'glow')) this.lightPart(ctx, id, markedNow.has(id) ? markedNow.get(id) : 1, style);
      else if (r) this.mark(ctx, style, r, markedNow.has(id) ? markedNow.get(id) : 1, st.objs[id]);
    }
    // the thing being talked about
    const focusId = playing ? beat.point : null;
    le.focus = null;
    if (focusId) {
      const r = this.focusRect(focusId);
      if (r) {
        const pa = T?.view(focusId) ? 0 : this.appear.get(focusId) ?? this.updating.get(focusId) ?? 1;
        if (pa > 0.6) { if (this.objs[focusId]?.type === 'part') { if (!['highlight', 'glow'].includes(st.marks?.[focusId])) this.lightPart(ctx, focusId, sub(pa, 0.6, 1), 'halo'); } else this.halo(ctx, r, sub(pa, 0.6, 1)); }
        le.focus = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      }
    }
    if (le.phase === 'ask') this.askBanner(ctx, beat.ask);
    if (le.phase === 'wait' && le.streamOpen && le.i === le.last) this.dots(ctx);
    if (le.i === le.last && playing && !le.streamOpen && uu > 0.5) le.sparkles(ctx, W / 2, this.F * 2.2, sub(uu, 0.5, 1), 10, this.F * 3);
  }

  /** The hit box of a thing (for the halo and Khalfoun's point). */
  focusRect(id) { return this.hitBox(this.objs[id], this.rect(id)); }
  hitBox(e, r) { return hitBox(e, r); }

  background(ctx) {
    const le = this.le; const [a, b] = this.theme.bg; const ox = le.ox || 0; const w = le.fullW || le.cw; const h = le.fullH || le.ch;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(-ox, 0, w, h);
    // a faint dotted grid, like a teacher's board paper
    const s = Math.max(18, this.F * 1.4);
    ctx.fillStyle = 'rgba(30,60,110,0.07)';
    for (let y = s / 2; y < h; y += s) for (let x = s / 2 - ox; x < w - ox; x += s) ctx.fillRect(x, y, 1.6, 1.6);
  }

  // ------------------------------------------------------------------ text

  /** One line of text, its direction from its letters. align: 'center' | 'start' | 'end' (start = right in Arabic). */
  text(ctx, str, x, y, px, { color = '#173257', weight = 800, align = 'center', reveal = 1, halo = false, maxW } = {}) {
    if (!str) return;
    str = this.show(str); const dir = dirOf(str);
    ctx.save();
    ctx.font = this.font(px, weight); ctx.direction = dir; ctx.textBaseline = 'middle';
    let w = ctx.measureText(str).width;
    let size = px;
    if (maxW && w > maxW) { size = px * maxW / w; ctx.font = this.font(size, weight); w = maxW; }
    const a = ['center', 'right', 'left'].includes(align) ? align : (align === 'start') === (dir === 'rtl') ? 'right' : 'left';
    ctx.textAlign = a;
    if (reveal < 1) {
      const x0 = a === 'center' ? x - w / 2 : a === 'right' ? x - w : x;
      const vw = (w + size) * clamp01(reveal);
      ctx.beginPath();
      if (dir === 'rtl') ctx.rect(x0 + w + size / 2 - vw, y - size, vw, size * 2); else ctx.rect(x0 - size / 2, y - size, vw, size * 2);
      ctx.clip();
    }
    if (halo) { ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
    ctx.restore();
  }

  /** Wrapped lines centred on (x, y0 first line). Returns the height used. */
  lines(ctx, str, x, y0, px, maxW, o = {}) {
    const ls = wrapLines(str, px, maxW, (t, p) => this.measure(t, p, o.weight || 800), o.max || 3);
    ls.forEach((l, i) => this.text(ctx, l, x, y0 + i * px * (o.lh || 1.3), px, { ...o, maxW }));
    return ls.length * px * (o.lh || 1.3);
  }

  // ------------------------------------------------------------------ shapes

  rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); else ctx.rect(x, y, w, h); }
  /** A card-like box: soft shadow, white face, a colour strip on the reading side. */
  box(ctx, r, col, { strip = true, fill = '#fff', radius, line = 2 } = {}) {
    const F = this.F; const rad = radius ?? F * 0.6;
    ctx.save();
    ctx.fillStyle = 'rgba(20,40,80,0.10)'; this.rr(ctx, r.x + 2, r.y + F * 0.22, r.w, r.h, rad); ctx.fill();
    ctx.fillStyle = fill; this.rr(ctx, r.x, r.y, r.w, r.h, rad); ctx.fill();
    if (strip) { ctx.save(); this.rr(ctx, r.x, r.y, r.w, r.h, rad); ctx.clip(); ctx.fillStyle = col[0]; ctx.fillRect(r.x + r.w - F * 0.32, r.y, F * 0.32, r.h); ctx.restore(); }
    ctx.lineWidth = line; ctx.strokeStyle = `${col[0]}55`; this.rr(ctx, r.x, r.y, r.w, r.h, rad); ctx.stroke();
    ctx.restore();
  }
  /** Scales the drawing around a point for a pop-in (backOut) with a fade. */
  pop(ctx, r, p, f) {
    if (p <= 0) return;
    ctx.save();
    const s = p >= 1 ? 1 : 0.55 + 0.45 * backOut(p);
    const cx = r.x + r.w / 2; const cy = r.y + r.h / 2;
    ctx.globalAlpha *= clamp01(p * 1.8);
    ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
    f();
    ctx.restore();
  }
  arrowHead(ctx, x, y, ang, size, color) {
    ctx.save(); ctx.fillStyle = color; ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-size, -size * 0.55); ctx.lineTo(-size * 0.72, 0); ctx.lineTo(-size, size * 0.55); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  /** A path of points drawn up to progress p, with an arrowhead at its tip. */
  polyArrow(ctx, pts, p, color, width, head = true) {
    if (p <= 0 || pts.length < 2) return;
    const seg = []; let total = 0;
    for (let i = 1; i < pts.length; i += 1) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
    let left = total * clamp01(p);
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    let tip = pts[0]; let ang = 0;
    for (let i = 1; i < pts.length && left > 0; i += 1) {
      const k = Math.min(1, left / (seg[i - 1] || 1));
      const x = lerp(pts[i - 1][0], pts[i][0], k); const y = lerp(pts[i - 1][1], pts[i][1], k);
      ctx.lineTo(x, y); ang = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]); tip = [x, y]; left -= seg[i - 1];
    }
    ctx.stroke(); ctx.restore();
    if (head) this.arrowHead(ctx, tip[0] + Math.cos(ang) * width, tip[1] + Math.sin(ang) * width, ang, width * 3.6, color);
  }
  emoji(ctx, icon, x, y, px, p = 1) {
    if (!icon || p <= 0) return;
    ctx.save();
    const s = p >= 1 ? 1 : backOut(p);
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.font = `${Math.round(px)}px 'Segoe UI Emoji', 'Noto Color Emoji', 'Apple Color Emoji', ${FONT_FACE}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr';
    ctx.fillStyle = '#000'; // colour emoji take the fill's alpha: never a faint one
    ctx.fillText(icon, 0, px * 0.06);
    ctx.restore();
  }

  // ------------------------------------------------------------------ elements

  element(ctx, e, items) {
    const r = this.rect(e.id);
    if (!r) return;
    const p = this.appear.get(e.id) ?? 1;
    if (p <= 0 && !CONTAINERS[e.type]) return;
    this.le.hits.push({ ...r, stageId: e.id });
    const f = this[`draw_${e.type}`];
    if (!f) return;
    const v = !e.in && this.held?.(e.id);
    if (v) { // he holds it, throws it or slides it in
      if (v.a <= 0.01) return;
      const cx = r.x + r.w / 2; const cy = r.y + r.h / 2; ctx.save(); ctx.globalAlpha *= v.a; ctx.translate(cx + v.dx, cy + v.dy); ctx.rotate(v.r); ctx.scale(v.s * v.sx, v.s * v.sy); ctx.translate(-cx, -cy);
      f.call(this, ctx, e, r, p, items); ctx.restore(); return;
    }
    const fr = this.frame?.(e.id, r);
    if (fr && (fr.r || fr.a !== 1 || (fr.sx ?? 1) !== 1)) this.transformed(ctx, r, fr, () => f.call(this, ctx, e, r, p, items));
    else f.call(this, ctx, e, r, p, items);
  }

  /** Draws f() turned / mirrored / faded about the rect's centre (3.27 verbs: spin, flip, wiggle, blink…). */
  transformed(ctx, r, fr, f) {
    ctx.save();
    const cx = r.x + r.w / 2; const cy = r.y + r.h / 2;
    ctx.globalAlpha *= clamp01(fr.a ?? 1);
    ctx.translate(cx, cy); if (fr.r) ctx.rotate(fr.r); if ((fr.sx ?? 1) !== 1) ctx.scale(fr.sx, 1); ctx.translate(-cx, -cy);
    f();
    ctx.restore();
  }

  /** A simple card for an item flying out of its container (merge / exit): its icon and text. */
  ghost(ctx, e, r, fr) {
    if (e.type === 'part' && r.ink) { this.transformed(ctx, r, fr, () => { const c = this.partColour(e); if (r.base) onto(ctx, r.base, r); this.partFills(ctx, r.ink, 1, c); this.partLines(ctx, r.ink, 1, c); this.partWords(ctx, r.ink, 1, c); if (r.label) this.partLabel(ctx, e, r.label, 1, c); }); return; } // a side of a triangle leaves as itself
    const F = this.F; const col = this.colorOf(e);
    this.transformed(ctx, r, fr, () => {
      this.box(ctx, r, col, { strip: false, fill: col[1], line: 3 });
      const label = e.text || e.when || e.place || (e.type === 'part' && e.value) || (e.cells || []).filter(Boolean).join(' · ');
      const hasIcon = Boolean(e.icon);
      if (hasIcon) this.emoji(ctx, e.icon, r.x + r.w - F * 1.0, r.y + r.h / 2, Math.min(F * 1.5, r.h * 0.7));
      if (label) this.text(ctx, label, hasIcon ? r.x + (r.w - F * 1.8) / 2 : r.x + r.w / 2, r.y + r.h / 2, Math.min(F * 0.95, r.h * 0.5), { color: col[0], weight: 900, maxW: r.w - F * (hasIcon ? 2.4 : 0.8) });
    });
  }

  draw_title(ctx, e, r, p) {
    const F = this.F; const col = PALETTE[this.theme.accent];
    const y = r.y + r.h * 0.45;
    this.text(ctx, e.text, r.x + r.w / 2, y, F * 1.35, { color: '#14284b', weight: 900, reveal: easeOut(sub(p, 0, 0.8)), maxW: r.w });
    // a brush swoosh under it
    const w = Math.min(r.w * 0.5, this.measure(e.text, F * 1.35, 900) * 0.9);
    const q = easeOut(sub(p, 0.35, 1));
    if (q > 0) {
      ctx.save(); ctx.strokeStyle = col[0]; ctx.globalAlpha = 0.85; ctx.lineWidth = F * 0.24; ctx.lineCap = 'round';
      const x1 = r.x + r.w / 2 + w / 2; const x0 = x1 - w * q; const yy = r.y + r.h * 0.92;
      ctx.beginPath(); ctx.moveTo(x1, yy); ctx.quadraticCurveTo((x0 + x1) / 2, yy + F * 0.25, x0, yy - F * 0.05); ctx.stroke();
      ctx.restore();
    }
  }

  draw_label(ctx, e, r, p) {
    const F = this.F; const fs = { s: 0.85, m: 1.1, l: 1.55 }[e.size || 'm'] * F;
    const col = e.color ? PALETTE[e.color] : null;
    const ls = wrapLines(e.text, fs, r.w - F, (t, px) => this.measure(t, px));
    const y0 = r.y + r.h / 2 - ((ls.length - 1) * fs * 1.4) / 2;
    ls.forEach((l, i) => this.text(ctx, l, r.x + r.w / 2, y0 + i * fs * 1.4, fs, { color: col ? col[0] : '#173257', weight: e.size === 'l' ? 900 : 800, reveal: sub(p, i / ls.length, (i + 1) / ls.length), halo: true }));
  }

  draw_card(ctx, e, r, p) {
    const F = this.F; const col = this.colorOf(e);
    this.pop(ctx, r, p, () => {
      this.box(ctx, r, col);
      let y = r.y + F * 0.55;
      if (e.icon) { this.emoji(ctx, e.icon, r.x + r.w / 2, y + F * 0.95, F * 1.75, sub(p, 0.3, 1)); y += F * 2.2; }
      if (e.text) y += this.lines(ctx, e.text, r.x + r.w / 2 - F * 0.1, y + F * 0.6, F * 1.05, r.w - F * 1.3, { color: col[0], weight: 900, max: 2, lh: 1.35 });
      if (e.sub) this.lines(ctx, e.sub, r.x + r.w / 2 - F * 0.1, y + F * 0.55, F * 0.75, r.w - F * 1.3, { color: '#334a6b', weight: 700, max: 3, lh: 1.45 });
    });
  }

  draw_icon(ctx, e, r, p) {
    const F = this.F;
    const bob = this.le.calm() ? 0 : Math.sin(this.t * 2.2 + (e.n || 0)) * F * 0.06;
    this.emoji(ctx, e.icon, r.x + r.w / 2, r.y + F * 1.5 + bob, F * 2.6, p);
    if (e.text) this.text(ctx, e.text, r.x + r.w / 2, r.y + r.h - F * 0.65, F * 0.85, { color: '#173257', reveal: sub(p, 0.4, 1), halo: true });
  }

  draw_math(ctx, e, r, p) {
    const F = this.F;
    this.pop(ctx, r, Math.min(1, p * 2), () => {
      this.box(ctx, r, this.colorOf(e, 'blue'), { strip: false });
      const box = mathBox(e.text, { size: Math.round(F * 1.25) }).box;
      const k = Math.min(1, (r.w - F) / box.w, (r.h - F * 0.5) / (box.asc + box.desc));
      ctx.save(); ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.scale(k, k);
      drawCanvas(ctx, box, -box.w / 2, (box.asc - box.desc) / 2, { color: '#173257', halo: false, reveal: sub(p, 0.2, 1) });
      ctx.restore();
    });
  }

  draw_note(ctx, e, r, p) {
    const F = this.F;
    this.pop(ctx, r, p, () => {
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.rotate(-0.025); ctx.translate(-r.x - r.w / 2, -r.y - r.h / 2);
      ctx.fillStyle = 'rgba(80,60,0,0.14)'; ctx.fillRect(r.x + 3, r.y + 5, r.w, r.h);
      const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h); g.addColorStop(0, '#fff6b0'); g.addColorStop(1, '#ffe98a');
      ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
      // a strip of tape on top
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(r.x + r.w / 2 - F * 1.4, r.y - F * 0.3, F * 2.8, F * 0.65);
      this.lines(ctx, e.text, r.x + r.w / 2, r.y + F * 1.15, F * 0.9, r.w - F * 1.2, { color: '#4a3a00', weight: 800, max: 4, lh: 1.32 });
      ctx.restore();
    });
  }

  arrowEl(ctx, e) {
    const r = this.L.rects.get(e.id);
    if (!r?.line) return;
    const a = this.rect(e.from); const b = this.rect(e.to);
    if (!a || !b) return;
    const [x1, y1, x2, y2] = r.line;
    const p = this.appear.get(e.id) ?? 1;
    const col = this.colorOf(e, 'gray')[0];
    // a gentle curve
    const mx = (x1 + x2) / 2; const my = (y1 + y2) / 2; const nx = -(y2 - y1) * 0.12; const ny = (x2 - x1) * 0.12;
    const pts = []; for (let i = 0; i <= 16; i += 1) { const t = i / 16; pts.push([(1 - t) ** 2 * x1 + 2 * (1 - t) * t * (mx + nx) + t * t * x2, (1 - t) ** 2 * y1 + 2 * (1 - t) * t * (my + ny) + t * t * y2]); }
    this.polyArrow(ctx, pts, easeOut(p), col, Math.max(2.5, this.F * 0.14));
    if (e.text && p > 0.6) {
      const tx = mx + nx; const ty = my + ny;
      const w = this.measure(e.text, this.F * 0.75) + this.F * 0.8;
      ctx.save(); ctx.globalAlpha = sub(p, 0.6, 1); ctx.fillStyle = '#fff'; this.rr(ctx, tx - w / 2, ty - this.F * 0.6, w, this.F * 1.2, this.F * 0.6); ctx.fill();
      this.text(ctx, e.text, tx, ty, this.F * 0.75, { color: col, weight: 800 }); ctx.restore();
    }
  }

  /** A container's small heading. */
  head(ctx, e, r, p) {
    if (!e.title) return;
    this.text(ctx, e.title, r.x + r.w - this.F * 0.3, r.y + this.F * 0.75, this.F * 0.95, { color: this.colorOf(e, this.theme.accent)[0], weight: 900, align: 'right', reveal: sub(p, 0, 0.6) });
  }

  draw_list(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    items.forEach((it, i) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1; if (q <= 0) return;
      this.le.hits.push({ ...ir, stageId: it.id });
      const col = this.colorOf(it, this.theme.seq[i % this.theme.seq.length]);
      ctx.save(); ctx.globalAlpha = clamp01(q * 2); ctx.translate((1 - easeOut(q)) * F * 2, 0);
      const cy = ir.y + ir.h / 2;
      if (it.icon) this.emoji(ctx, it.icon, ir.x + ir.w - F * 0.8, cy, F * 1.2, q);
      else { ctx.fillStyle = col[0]; ctx.beginPath(); ctx.arc(ir.x + ir.w - F * 0.6, cy, F * 0.42, 0, TAU); ctx.fill(); this.text(ctx, this.num(i + 1), ir.x + ir.w - F * 0.6, cy + 1, F * 0.55, { color: '#fff', weight: 900 }); }
      this.text(ctx, it.text, ir.x + ir.w - F * 1.7, cy, F * 0.95, { color: '#173257', align: 'right', reveal: sub(q, 0.2, 1), maxW: ir.w - F * 2 });
      ctx.restore();
    });
  }

  /** A step box: icon, text, sub. Used by flow and cycle. */
  stepBox(ctx, it, ir, q, col, { round = false } = {}) {
    const F = this.F;
    this.pop(ctx, ir, q, () => {
      this.box(ctx, ir, col, { strip: false, fill: col[1], radius: round ? ir.h / 2 : F * 0.7, line: 3 });
      const hasIcon = Boolean(it.icon);
      const compact = ir.h < F * 3.8;
      if (compact) {
        const cx = ir.x + ir.w / 2;
        const end = round ? ir.h * 0.28 : 0; // the rounded ends hold no text
        if (hasIcon) this.emoji(ctx, it.icon, ir.x + ir.w - end - F * 1.05, ir.y + ir.h / 2, F * 1.5, sub(q, 0.3, 1));
        const tx = hasIcon ? ir.x + end * 0.6 + (ir.w - end * 1.6 - F * 2.1) / 2 : cx;
        const tw = ir.w - (hasIcon ? F * 2.4 : F * 0.8) - end * 1.7;
        const ty = it.sub ? ir.y + ir.h * (this.measure(it.sub, F * 0.66, 700) > tw * 1.05 ? 0.3 : 0.36) : ir.y + ir.h / 2;
        this.text(ctx, it.text, tx, ty, F * 0.98, { color: col[0], weight: 900, maxW: tw });
        if (it.sub) { const two = this.measure(it.sub, F * 0.66, 700) > tw * 1.05; this.lines(ctx, it.sub, tx, ir.y + ir.h * (two ? 0.6 : 0.7), F * (two ? 0.6 : 0.66), tw, { color: '#2c405f', weight: 700, max: 2, lh: 1.25, reveal: sub(q, 0.4, 1) }); }
      } else {
        let y = ir.y + F * 0.4;
        if (hasIcon) { this.emoji(ctx, it.icon, ir.x + ir.w / 2, y + F * 0.9, F * 1.6, sub(q, 0.3, 1)); y += F * 2; }
        this.text(ctx, it.text, ir.x + ir.w / 2, y + F * 0.55, F * 1, { color: col[0], weight: 900, maxW: ir.w - F * 0.8 });
        if (it.sub) this.lines(ctx, it.sub, ir.x + ir.w / 2, y + F * 1.55, F * 0.7, ir.w - F * 0.9, { color: '#2c405f', weight: 700, max: 3, lh: 1.4, reveal: sub(q, 0.4, 1) });
      }
    });
  }

  draw_flow(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    items.forEach((it, i) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1;
      this.le.hits.push({ ...ir, stageId: it.id });
      const col = this.colorOf(it, this.theme.seq[i % this.theme.seq.length]);
      if (i > 0) {
        const pr = this.rect(items[i - 1].id);
        if (pr) { const y = ir.y + ir.h / 2; this.polyArrow(ctx, [[pr.x - F * 0.2, y], [ir.x + ir.w + F * 0.25, y]], sub(q, 0, 0.45), '#8090a8', Math.max(3, F * 0.16)); }
      }
      this.stepBox(ctx, it, ir, sub(q, 0.3, 1), col);
    });
  }

  draw_cycle(ctx, e, r, p, items) {
    const F = this.F;
    const ring = this.L.rects.get(`${e.id}:ring`);
    if (!ring) return;
    const want = Math.max(e.slots || 0, items.length, 3);
    // the faint track the water (or anything) goes round
    ctx.save(); ctx.globalAlpha = 0.35 * clamp01(p * 2 || 1); ctx.strokeStyle = PALETTE[this.theme.accent][0]; ctx.setLineDash([F * 0.3, F * 0.45]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(ring.cx, ring.cy, ring.rx, ring.ry, 0, 0, TAU); ctx.stroke(); ctx.restore();
    if (e.title) this.text(ctx, e.title, ring.cx, ring.cy, F * 1.05, { color: PALETTE[this.theme.accent][0], weight: 900, maxW: ring.rx * 1.1 });
    else this.emoji(ctx, '🔄', ring.cx, ring.cy, F * 1.9, p || 1);
    const n = ring.n;
    const arc = (i, j, q, col) => {
      const a0 = -Math.PI / 2 + (i * TAU) / n; let a1 = -Math.PI / 2 + (j * TAU) / n; if (a1 <= a0) a1 += TAU;
      const m = Math.min(0.42, (a1 - a0) * 0.3);
      const pts = []; for (let k = 0; k <= 24; k += 1) { const a = a0 + m + ((a1 - a0 - 2 * m) * k) / 24; pts.push([ring.cx + ring.rx * Math.cos(a), ring.cy + ring.ry * Math.sin(a)]); }
      this.polyArrow(ctx, pts, q, col, Math.max(3, F * 0.18));
    };
    items.forEach((it, i) => {
      const q = this.appear.get(it.id) ?? 1;
      if (i > 0) arc(i - 1, i, sub(q, 0, 0.45), this.colorOf(items[i - 1], this.theme.seq[(i - 1) % this.theme.seq.length])[0]);
    });
    if (items.length >= want && items.length >= 3) {
      const q = this.appear.get(items.at(-1).id) ?? 1;
      arc(items.length - 1, 0, sub(q, 0.55, 1), this.colorOf(items.at(-1), this.theme.seq[(items.length - 1) % this.theme.seq.length])[0]);
    }
    items.forEach((it, i) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1;
      this.le.hits.push({ ...ir, stageId: it.id });
      this.stepBox(ctx, it, ir, sub(q, 0.35, 1), this.colorOf(it, this.theme.seq[i % this.theme.seq.length]), { round: true });
    });
  }

  draw_timeline(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    const line = this.L.rects.get(`${e.id}:line`);
    if (!line) return;
    const col = PALETTE[this.theme.accent];
    // the line grows towards the newest event (time flows right → left)
    const lastDot = items.length ? this.rect(items.at(-1).id)?.dot : null;
    const qLast = items.length ? this.appear.get(items.at(-1).id) ?? 1 : 1;
    const prevDot = items.length > 1 ? this.rect(items.at(-2).id)?.dot : null;
    const reach = lastDot ? lerp(prevDot ? prevDot[0] : line.x0, lastDot[0], easeOut(sub(qLast, 0, 0.4))) - F * 1.2 : line.x0 - (line.x0 - line.x1) * 0.25 * clamp01(p || 1);
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = '#d5dbe6'; ctx.lineWidth = F * 0.32; ctx.beginPath(); ctx.moveTo(line.x0, line.y); ctx.lineTo(line.x1 + F, line.y); ctx.stroke();
    ctx.strokeStyle = col[0]; ctx.beginPath(); ctx.moveTo(line.x0, line.y); ctx.lineTo(Math.max(line.x1 + F, reach), line.y); ctx.stroke();
    ctx.restore();
    this.arrowHead(ctx, line.x1 + F * 0.4, line.y, Math.PI, F * 0.9, '#c4ccd9');
    items.forEach((it) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1; if (q <= 0) return;
      this.le.hits.push({ ...ir, stageId: it.id });
      const c = this.colorOf(it, this.theme.accent);
      const [dx, dy] = ir.dot;
      const qd = sub(q, 0.3, 0.6); const qb = sub(q, 0.5, 1);
      // the stem, then the dot, then the label
      ctx.save(); ctx.strokeStyle = c[0]; ctx.lineWidth = 2.5; ctx.globalAlpha = qd;
      const sy = ir.up ? ir.y + ir.h : ir.y;
      ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx, lerp(dy, sy, easeOut(qd))); ctx.stroke(); ctx.restore();
      if (qd > 0) {
        const s = backOut(qd);
        ctx.save(); ctx.fillStyle = '#fff'; ctx.strokeStyle = c[0]; ctx.lineWidth = F * 0.18;
        ctx.beginPath(); ctx.arc(dx, dy, F * 0.48 * s, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c[0]; ctx.beginPath(); ctx.arc(dx, dy, F * 0.22 * s, 0, TAU); ctx.fill(); ctx.restore();
      }
      this.pop(ctx, ir, qb, () => {
        this.box(ctx, ir, c, { strip: false, radius: F * 0.5 });
        const hasIcon = Boolean(it.icon);
        const tx = ir.x + (ir.w - (hasIcon ? F * 1.8 : 0)) / 2;
        if (hasIcon) this.emoji(ctx, it.icon, ir.x + ir.w - F * 1.05, ir.y + ir.h * 0.5, F * 1.3, sub(qb, 0.3, 1));
        this.text(ctx, it.when, tx, ir.y + Math.min(ir.h * 0.3, F * 1.15), F * 0.92, { color: c[0], weight: 900, maxW: ir.w - F * (hasIcon ? 2.2 : 0.6) });
        this.lines(ctx, it.text, tx, ir.y + Math.max(ir.h * 0.64, F * 2.2), F * 0.66, ir.w - F * (hasIcon ? 2.3 : 0.6), { color: '#22375a', weight: 700, max: 2, lh: 1.3 });
      });
    });
  }

  draw_tree(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    // the branches first (each grows from its parent as its node appears)
    for (const it of items) {
      const ir = this.rect(it.id); const pr = ir?.parent ? this.rect(ir.parent) : null;
      if (!ir || !pr) continue;
      const q = sub(this.appear.get(it.id) ?? 1, 0, 0.5); if (q <= 0) continue;
      const x1 = pr.x + pr.w / 2; const y1 = pr.y + pr.h; const x2 = ir.x + ir.w / 2; const y2 = ir.y;
      const pts = []; for (let k = 0; k <= 20; k += 1) { const t = k / 20; const ym = (y1 + y2) / 2; pts.push([(1 - t) ** 3 * x1 + 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3 * x2, (1 - t) ** 3 * y1 + 3 * (1 - t) ** 2 * t * ym + 3 * (1 - t) * t * t * ym + t ** 3 * y2]); }
      this.polyArrow(ctx, pts, easeOut(q), '#9aa8bd', Math.max(2.5, F * 0.13), false);
    }
    const depthOf = (id, g = 0) => { const ir = this.rect(id); return ir?.parent && g < 20 ? 1 + depthOf(ir.parent, g + 1) : 0; };
    for (const it of items) {
      const ir = this.rect(it.id); if (!ir) continue;
      const q = sub(this.appear.get(it.id) ?? 1, 0.35, 1);
      this.le.hits.push({ ...ir, stageId: it.id });
      const d = depthOf(it.id);
      const col = it.color ? PALETTE[it.color] : d === 0 ? PALETTE[this.theme.accent] : this.colorOf(it);
      this.pop(ctx, ir, q, () => {
        if (d === 0) { ctx.save(); ctx.fillStyle = col[0]; this.rr(ctx, ir.x, ir.y, ir.w, ir.h, ir.h / 2); ctx.fill(); ctx.restore(); } else this.box(ctx, ir, col, { strip: false, fill: col[1], radius: F * 0.55, line: 2.5 });
        const ty = it.sub ? ir.y + ir.h * (this.measure(it.sub, F * 0.66, 700) > ir.w - F * 0.6 ? 0.3 : 0.36) : ir.y + ir.h / 2;
        this.text(ctx, it.text, ir.x + ir.w / 2, ty, F * 1.05, { color: d === 0 ? '#fff' : col[0], weight: 900, maxW: ir.w - F * 0.6 });
        if (it.sub) this.text(ctx, it.sub, ir.x + ir.w / 2, ir.y + ir.h * 0.72, F * 0.72, { color: d === 0 ? '#ffffffdd' : '#2c405f', weight: 700, maxW: ir.w - F * 0.6 });
      });
    }
  }

  draw_table(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    const hd = this.L.rects.get(`${e.id}:head`);
    if (!hd) return;
    const col = this.colorOf(e, this.theme.accent);
    const n = e.cols.length; const cw = hd.w / n;
    ctx.save(); ctx.globalAlpha = clamp01((p || 1) * 2);
    if (!e.grid) { ctx.fillStyle = col[0]; this.rr(ctx, hd.x, hd.y, hd.w, hd.h, F * 0.45); ctx.fill(); }
    e.cols.forEach((c, j) => this.text(ctx, c, hd.x + hd.w - (j + 0.5) * cw, hd.y + hd.h / 2, F * 0.9, { color: '#fff', weight: 900, maxW: cw - F * 0.4 }));
    ctx.restore();
    items.forEach((it, i) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1; if (q <= 0) return;
      this.le.hits.push({ ...ir, stageId: it.id });
      ctx.save(); ctx.globalAlpha = clamp01(q * 2);
      if (e.grid) it.cells.forEach((c, j) => { if (!c) return; ctx.fillStyle = col[1]; ctx.strokeStyle = col[0]; ctx.lineWidth = 2; const x = ir.x + ir.w - (j + 1) * cw; ctx.fillRect(x, ir.y, cw, ir.h); ctx.strokeRect(x, ir.y, cw, ir.h); });
      else { ctx.fillStyle = i % 2 ? '#ffffff' : col[1]; ctx.fillRect(ir.x, ir.y, ir.w, ir.h); ctx.strokeStyle = `${col[0]}33`; ctx.lineWidth = 1; ctx.strokeRect(ir.x, ir.y, ir.w, ir.h); }
      it.cells.forEach((c, j) => this.text(ctx, c, ir.x + ir.w - (j + 0.5) * cw, ir.y + ir.h / 2, F * 0.85, { color: j === 0 ? col[0] : '#1f3355', weight: j === 0 ? 900 : 700, maxW: cw - F * 0.4, reveal: sub(q, j / n * 0.6, j / n * 0.6 + 0.5) }));
      ctx.restore();
    });
  }

  draw_compare(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    const A = this.L.rects.get(`${e.id}:a`); const B = this.L.rects.get(`${e.id}:b`);
    if (!A || !B) return;
    const ca = PALETTE[e.color || this.theme.seq[0]]; const cb = PALETTE[this.theme.seq[1]];
    const q = clamp01((p || 1) * 1.5);
    for (const [R, c, t] of [[A, ca, e.a], [B, cb, e.b]]) {
      this.pop(ctx, R, q, () => { ctx.save(); ctx.fillStyle = c[0]; this.rr(ctx, R.x, R.y, R.w, R.h, R.h / 2); ctx.fill(); ctx.restore(); this.text(ctx, t, R.x + R.w / 2, R.y + R.h / 2, F * 1.05, { color: '#fff', weight: 900, maxW: R.w - F }); });
    }
    // «ضد» in the middle
    const mx = (A.x + B.x + B.w) / 2;
    ctx.save(); ctx.globalAlpha = q; ctx.strokeStyle = '#c9d1de'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(mx, A.y + A.h + F * 0.4); ctx.lineTo(mx, r.y + r.h - F * 0.2); ctx.stroke(); ctx.restore();
    this.emoji(ctx, '⚖️', mx, A.y + A.h / 2, F * 1.3, q);
    items.forEach((it) => {
      const ir = this.rect(it.id); if (!ir) return;
      const qq = this.appear.get(it.id) ?? 1; if (qq <= 0) return;
      this.le.hits.push({ ...ir, stageId: it.id });
      const c = it.side === 'a' ? ca : cb;
      ctx.save(); ctx.globalAlpha = clamp01(qq * 2); ctx.translate(0, (1 - easeOut(qq)) * F);
      ctx.fillStyle = c[1]; this.rr(ctx, ir.x, ir.y, ir.w, ir.h, F * 0.45); ctx.fill();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.arc(ir.x + ir.w - F * 0.65, ir.y + ir.h / 2, F * 0.22, 0, TAU); ctx.fill();
      this.text(ctx, it.text, ir.x + ir.w - F * 1.15, ir.y + ir.h / 2, F * 0.85, { color: '#1f3355', weight: 700, align: 'right', maxW: ir.w - F * 1.5, reveal: sub(qq, 0.2, 1) });
      ctx.restore();
    });
  }

  draw_bars(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    const ax = this.L.rects.get(`${e.id}:axis`);
    if (!ax) return;
    ctx.save(); ctx.strokeStyle = '#9aa8bd'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ax.x0, ax.base); ctx.lineTo(ax.x1, ax.base); ctx.stroke(); ctx.restore();
    items.forEach((it, i) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1;
      this.le.hits.push({ ...ir, stageId: it.id });
      const c = this.colorOf(it, this.theme.seq[i % this.theme.seq.length]);
      const h = ir.h * (q >= 1 ? 1 : backOut(q));
      if (q > 0) {
        const g = ctx.createLinearGradient(0, ir.base - h, 0, ir.base); g.addColorStop(0, c[0]); g.addColorStop(1, `${c[0]}bb`);
        ctx.save(); ctx.fillStyle = g; this.rr(ctx, ir.x, ir.base - h, ir.w, h, Math.min(F * 0.4, h / 2)); ctx.fill(); ctx.restore();
        this.text(ctx, `${this.num(it.value)}${e.unit ? ` ${e.unit}` : ''}`, ir.x + ir.w / 2, ir.base - h - F * 0.6, F * 0.85, { color: c[0], weight: 900 });
      }
      this.text(ctx, it.text, ir.x + ir.w / 2, ir.base + F * 0.9, F * 0.8, { color: '#1f3355', weight: 800, maxW: ir.w * 1.4, reveal: q });
    });
  }

  draw_numberline(ctx, e, r, p, items) {
    const F = this.F;
    const ln = this.L.rects.get(`${e.id}:line`);
    if (!ln) return;
    const q = easeOut(clamp01((p || 1) * 1.3));
    const xEnd = lerp(ln.x0, ln.x1, q);
    ctx.save(); ctx.strokeStyle = '#2c405f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ln.x0 - F * 0.6, ln.y); ctx.lineTo(xEnd + F * 0.6, ln.y); ctx.stroke(); ctx.restore();
    if (q >= 1) { this.arrowHead(ctx, ln.x1 + F * 0.9, ln.y, 0, F * 0.7, '#2c405f'); this.arrowHead(ctx, ln.x0 - F * 0.9, ln.y, Math.PI, F * 0.7, '#2c405f'); }
    const count = Math.round((ln.max - ln.min) / ln.step);
    for (let k = 0; k <= count; k += 1) {
      const v = Math.round((ln.min + k * ln.step) * 1000) / 1000;
      const x = ln.x0 + ((v - ln.min) / (ln.max - ln.min)) * (ln.x1 - ln.x0);
      if (x > xEnd + 1) break;
      ctx.save(); ctx.strokeStyle = v === 0 ? '#d0343a' : '#2c405f'; ctx.lineWidth = v === 0 ? 3 : 2; ctx.beginPath(); ctx.moveTo(x, ln.y - F * 0.35); ctx.lineTo(x, ln.y + F * 0.35); ctx.stroke(); ctx.restore();
      this.text(ctx, this.num(v), x, ln.y + F * 1, F * 0.75, { color: v === 0 ? '#d0343a' : '#2c405f', weight: 800 });
    }
    items.forEach((it, i) => {
      const ir = this.rect(it.id); if (!ir) return;
      const qq = this.appear.get(it.id) ?? 1; if (qq <= 0) return;
      this.le.hits.push({ ...ir, stageId: it.id });
      const c = this.colorOf(it, this.theme.seq[i % this.theme.seq.length]);
      const [x, y] = ir.tip;
      const drop = (1 - bounceOut(qq)) * F * 3;
      ctx.save(); ctx.fillStyle = c[0]; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y - drop, F * 0.45, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore();
      if (it.text) this.text(ctx, it.text, x, y - F * 1.6 - drop, F * 0.85, { color: c[0], weight: 900, halo: true });
    });
  }

  draw_map(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    const pj = this.L.rects.get(`${e.id}:proj`);
    if (!pj) return;
    const q = easeOut(clamp01((p || 1) * 1.4));
    const P = projection(e.region, { x: pj.x, y: pj.y, w: pj.w, h: pj.h });
    ctx.save(); ctx.globalAlpha = q;
    // the sea
    const sea = ctx.createLinearGradient(0, r.y, 0, r.y + r.h); sea.addColorStop(0, '#d9efff'); sea.addColorStop(1, '#bfe2fb');
    ctx.fillStyle = sea; this.rr(ctx, r.x, r.y + (e.title ? F * 1.6 : 0), r.w, r.h - (e.title ? F * 1.6 : 0), F * 0.8); ctx.fill();
    // little waves
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    for (let k = 0; k < 6; k += 1) {
      const wx = r.x + r.w * (0.12 + ((k * 0.37) % 0.8)); const wy = r.y + r.h * (0.2 + ((k * 0.29) % 0.7));
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + F * 0.35, wy - F * 0.3, wx + F * 0.7, wy); ctx.quadraticCurveTo(wx + F * 1.05, wy + F * 0.3, wx + F * 1.4, wy); ctx.stroke();
    }
    // the land
    const land = ctx.createLinearGradient(pj.x, pj.y, pj.x + pj.w, pj.y + pj.h);
    if (e.region === 'oman') { land.addColorStop(0, '#f6e7bf'); land.addColorStop(0.55, '#efd9a2'); land.addColorStop(1, '#e3c789'); } else { land.addColorStop(0, '#cfe8c2'); land.addColorStop(1, '#b7d9a3'); }
    for (const shape of REGIONS[e.region].shapes) {
      ctx.beginPath();
      shape.forEach(([lon, lat], i) => { const [x, y] = P.at(lon, lat); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath();
      ctx.fillStyle = land; ctx.fill();
      ctx.strokeStyle = e.region === 'oman' ? '#b0894a' : '#7fa86b'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    }
    if (e.region === 'oman') {
      // the Hajar mountains, a few soft peaks
      ctx.fillStyle = 'rgba(150,110,60,0.35)';
      for (const [lon, lat] of [[56.4, 24.2], [56.9, 23.6], [57.3, 23.2], [57.7, 23.1], [58.2, 23.0], [58.6, 22.9]]) {
        const [x, y] = P.at(lon, lat); ctx.beginPath(); ctx.moveTo(x - F * 0.45, y + F * 0.25); ctx.lineTo(x, y - F * 0.35); ctx.lineTo(x + F * 0.45, y + F * 0.25); ctx.closePath(); ctx.fill();
      }
      this.text(ctx, 'بحر العرب', ...P.at(58.4, 17.4), F * 0.7, { color: '#3d7fb8', weight: 700 });
    }
    ctx.restore();
    // the pins
    items.forEach((it) => {
      const ir = this.rect(it.id); if (!ir) return;
      const qq = this.appear.get(it.id) ?? 1; if (qq <= 0) return;
      this.le.hits.push({ ...this.focusRect(it.id), stageId: it.id });
      const c = this.colorOf(it, 'red');
      const [x, y] = ir.tip;
      const qp = sub(qq, 0, 0.6);
      const drop = (1 - bounceOut(qp)) * F * 4;
      // the ripple where it lands
      if (qp > 0.55 && qp < 1 && !this.le.calm()) {
        const k = sub(qq, 0.35, 0.8);
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = c[0]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(x, y, F * (0.3 + k * 1.3), F * (0.15 + k * 0.6), 0, 0, TAU); ctx.stroke(); ctx.restore();
      }
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x, y, F * 0.32, F * 0.12, 0, 0, TAU); ctx.fill(); ctx.restore();
      this.pin(ctx, x, y - drop, F * 0.9, c[0], it.icon);
      const lb = ir.label; const ql = sub(qq, 0.55, 1);
      if (lb?.lead && ql > 0) {
        // a thin leader line from the pin to its label, further out where the map is crowded
        const ex = lb.x + lb.w / 2 < x ? lb.x + lb.w : lb.x; const ey = lb.y + lb.h / 2;
        ctx.save(); ctx.globalAlpha = ql; ctx.strokeStyle = c[0]; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y - F * 1.1); ctx.lineTo(ex, ey); ctx.stroke(); ctx.restore();
      }
      if (lb && ql > 0) {
        ctx.save(); ctx.globalAlpha = ql; ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.strokeStyle = c[0]; ctx.lineWidth = 1.5;
        this.rr(ctx, lb.x, lb.y, lb.w, lb.h, lb.h / 2); ctx.fill(); ctx.stroke(); ctx.restore();
        this.text(ctx, it.text, lb.x + lb.w / 2, lb.y + lb.h / 2 + 1, lb.fs || F * 0.72, { color: c[0], weight: 900, reveal: ql });
      }
    });
  }

  /** A teardrop map pin with its tip at (x, y). */
  pin(ctx, x, y, s, color, icon) {
    ctx.save();
    ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - s * 0.15, y - s * 0.5, x - s * 0.55, y - s * 0.8, x - s * 0.55, y - s * 1.25);
    ctx.arc(x, y - s * 1.25, s * 0.55, Math.PI, 0);
    ctx.bezierCurveTo(x + s * 0.55, y - s * 0.8, x + s * 0.15, y - s * 0.5, x, y);
    ctx.fill(); ctx.stroke();
    if (icon) this.emoji(ctx, icon, x, y - s * 1.25, s * 0.62);
    else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y - s * 1.25, s * 0.22, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  draw_layers(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    if (e.style === 'bands') {
      items.forEach((it, i) => {
        const ir = this.rect(it.id); if (!ir) return;
        const q = this.appear.get(it.id) ?? 1; if (q <= 0) return;
        this.le.hits.push({ ...ir, stageId: it.id });
        const c = this.colorOf(it, this.theme.seq[i % this.theme.seq.length]);
        ctx.save(); ctx.globalAlpha = clamp01(q * 2);
        ctx.fillStyle = c[1]; ctx.fillRect(ir.x + ir.w * (1 - easeOut(q)), ir.y, ir.w * easeOut(q), ir.h);
        ctx.fillStyle = c[0]; ctx.fillRect(ir.x + ir.w - F * 0.35, ir.y, F * 0.35, ir.h);
        this.text(ctx, it.text, ir.x + ir.w - F * 0.8, ir.y + ir.h * (it.sub ? 0.36 : 0.5), F * 0.95, { color: c[0], weight: 900, align: 'right' });
        if (it.sub) this.text(ctx, it.sub, ir.x + ir.w - F * 0.8, ir.y + ir.h * 0.72, F * 0.7, { color: '#2c405f', weight: 700, align: 'right', maxW: ir.w - F * 1.4 });
        ctx.restore();
      });
      return;
    }
    const rg = this.L.rects.get(`${e.id}:rings`);
    if (!rg) return;
    // an empty planet outline while the layers come
    ctx.save(); ctx.globalAlpha = 0.5 * clamp01((p || 1) * 2); ctx.strokeStyle = '#9aa8bd'; ctx.setLineDash([F * 0.3, F * 0.3]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(rg.cx, rg.cy, rg.R, 0, TAU); ctx.stroke(); ctx.restore();
    items.forEach((it, i) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1; if (q <= 0) return;
      const c = this.colorOf(it, this.theme.seq[i % this.theme.seq.length]);
      const R = ir.r0 * (q >= 1 ? 1 : 0.6 + 0.4 * backOut(sub(q, 0, 0.6)));
      const g = ctx.createRadialGradient(rg.cx - R * 0.3, rg.cy - R * 0.3, R * 0.1, rg.cx, rg.cy, R);
      g.addColorStop(0, `${c[0]}cc`); g.addColorStop(1, c[0]);
      ctx.save(); ctx.globalAlpha = clamp01(q * 2); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(rg.cx, rg.cy, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    });
    // a shine on the whole planet
    if (items.length) {
      ctx.save(); const g = ctx.createRadialGradient(rg.cx - rg.R * 0.45, rg.cy - rg.R * 0.5, 0, rg.cx - rg.R * 0.45, rg.cy - rg.R * 0.5, rg.R * 0.9);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(rg.cx, rg.cy, items.length ? this.rect(items[0].id)?.r0 || rg.R : rg.R, 0, TAU); ctx.fill(); ctx.restore();
    }
    items.forEach((it, i) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1; if (q <= 0) return;
      this.le.hits.push({ ...ir, stageId: it.id });
      const c = this.colorOf(it, this.theme.seq[i % this.theme.seq.length]);
      const ql = sub(q, 0.4, 1);
      // the leader line from the label to its layer
      const [ax, ay] = ir.anchor;
      const lx = ir.x + ir.w + F * 0.2; const ly = ir.y + ir.h / 2;
      this.polyArrow(ctx, [[lx, ly], [lerp(lx, ax, 0.55), ly], [ax, ay]], ql, c[0], 2.5, false);
      if (ql > 0.9) { ctx.save(); ctx.fillStyle = '#fff'; ctx.strokeStyle = c[0]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(ax, ay, F * 0.2, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
      this.pop(ctx, ir, ql, () => {
        this.box(ctx, ir, c, { radius: F * 0.5 });
        this.text(ctx, it.text, ir.x + ir.w - F * 0.75, ir.y + ir.h * (it.sub ? 0.34 : 0.5), F * 0.98, { color: c[0], weight: 900, align: 'right', maxW: ir.w - F * 1.1 });
        if (it.sub) this.text(ctx, it.sub, ir.x + ir.w - F * 0.75, ir.y + ir.h * 0.7, F * 0.68, { color: '#2c405f', weight: 700, align: 'right', maxW: ir.w - F * 1.1 });
      });
    });
  }

  draw_sentence(ctx, e, r, p, items) {
    this.head(ctx, e, r, p);
    const F = this.F;
    // the board line the sentence sits on
    ctx.save(); ctx.globalAlpha = clamp01((p || 1) * 2) * 0.6; ctx.strokeStyle = '#c3ccda'; ctx.lineWidth = 2;
    const y0 = items.length ? (this.rect(items[0].id)?.y || r.y) + 2.75 * F : r.y + r.h / 2;
    ctx.beginPath(); ctx.moveTo(r.x + F, y0); ctx.lineTo(r.x + r.w - F, y0); ctx.stroke(); ctx.restore();
    items.forEach((it) => {
      const ir = this.rect(it.id); if (!ir) return;
      const q = this.appear.get(it.id) ?? 1; if (q <= 0) return;
      this.le.hits.push({ ...this.focusRect(it.id), stageId: it.id });
      const up = this.updating.has(it.id) ? this.updating.get(it.id) : 1;
      const c = it.color ? PALETTE[it.color] : null;
      const jump = this.updating.has(it.id) && !this.le.calm() ? Math.sin(Math.PI * sub(up, 0, 0.5)) * F * 0.5 : 0;
      this.pop(ctx, ir, q, () => {
        if (c) {
          // the role's colour fills in behind the word
          ctx.save(); ctx.globalAlpha = sub(up, 0, 0.6); ctx.fillStyle = c[1]; this.rr(ctx, ir.x + F * 0.15, ir.y - jump, ir.w - F * 0.3, ir.h, F * 0.6); ctx.fill();
          ctx.strokeStyle = c[0]; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
        }
        const col = c ? mix('#1b2b45', c[0], sub(up, 0, 0.6)) : '#1b2b45';
        this.text(ctx, it.text, ir.x + ir.w / 2, ir.y + ir.h / 2 - jump, ir.fs || F * 1.7, { color: col, weight: 900, maxW: ir.w - F * 0.5 });
      });
      if (it.tag && ir.tagBox) {
        const qt = sub(up, 0.35, 1) * (q >= 1 ? 1 : q);
        if (qt > 0) {
          const tb = ir.tagBox; const cc = c ? c[0] : '#2c405f';
          ctx.save(); ctx.globalAlpha = clamp01(qt * 1.5); ctx.strokeStyle = cc; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(ir.x + ir.w / 2, ir.y + ir.h + F * 0.1); ctx.lineTo(ir.x + ir.w / 2, tb.y + F * 0.1); ctx.stroke(); ctx.restore();
          this.lines(ctx, it.tag, tb.x + tb.w / 2, tb.y + F * 0.75, F * 0.72, tb.w, { color: cc, weight: 800, max: 3, lh: 1.35, reveal: qt });
        }
      }
    });
  }

  /** A figure (5.13): its outline draws itself, then its parts come one by one (core/stage-figures.js has all the geometry). */
  draw_figure(ctx, e, r, p, items) {
    const G = this.L.rects.get(`${e.id}:geo`); const L0 = this.L.rects.get(e.id);
    if (!G || !L0 || p <= 0) return;
    this.head(ctx, e, r, p);
    const F = this.F; const q = easeOut(clamp01(p)); const main = e.color ? PALETTE[e.color] : PALETTE[this.theme.accent]; const seq = (k) => PALETTE[this.theme.seq[k % this.theme.seq.length]]; const pen = Math.max(3, F * 0.17);
    const ink = (c) => ({ ink: '#2c405f', soft: '#8b99ae', grid: '#cbd5e3', seq1: seq(1)[0], seq2: seq(2)[0] }[c] || main[0]);
    ctx.save();
    if (r.base) onto(ctx, r.base, r);
    const glide = (f) => { ctx.save(); if (r.shape) onto(ctx, L0.shape, r.shape); f(); ctx.restore(); }; // the stage re-arranged itself
    const seen = items.map((it) => ({ it, ir: this.rect(it.id), g: this.L.rects.get(it.id)?.ink, q: this.appear.get(it.id) ?? 1, up: this.updating.has(it.id) ? this.updating.get(it.id) : 1 })).filter((x) => x.ir && x.g && x.q > 0);
    /** Draws in a part's own frame (a verb moves it, his hand carries it). */
    const own = ({ it, ir }, f, still = false) => { ctx.save(); const fr = this.frame?.(it.id, ir); if (fr) { const cx = ir.x + ir.w / 2; const cy = ir.y + ir.h / 2; ctx.globalAlpha *= clamp01(fr.a ?? 1); ctx.translate(cx, cy); if (fr.r) ctx.rotate(fr.r); ctx.scale(fr.sx ?? 1, 1); ctx.translate(-cx, -cy); } if (ir.base) onto(ctx, ir.base, ir); if (still) f(); else glide(f); ctx.restore(); };
    glide(() => {
      for (const f of G.fills) {
        const a = sub(q, ...f.t); if (a <= 0) continue;
        ctx.save(); ctx.globalAlpha *= a * (f.a ?? { shade: 0.2, solid: 0.85 }[f.c] ?? 1); ctx.fillStyle = f.c === 'white' || f.c === 'paper' ? '#fff' : f.c === 'solid' || f.c === 'shade' ? main[0] : f.c === 'shade1' ? seq(1)[0] : main[1]; fillPaths(ctx, f.paths); ctx.restore();
      }
    });
    for (const x of seen) own(x, () => this.partFills(ctx, x.g, x.q, this.partColour(x.it)));
    glide(() => {
      for (const l of G.lines) this.penLine(ctx, l, sub(q, ...l.t), ink(l.c), pen * (l.w ?? 1));
      for (const [x, y] of G.dots) { ctx.save(); ctx.globalAlpha *= sub(q, 0.7, 0.9); ctx.fillStyle = '#2c405f'; ctx.beginPath(); ctx.arc(x, y, F * 0.17, 0, TAU); ctx.fill(); ctx.restore(); }
      for (const t of G.texts) this.figText(ctx, t, t.x, t.y, ink(t.c), sub(q, ...t.t));
    });
    for (const x of seen) own(x, () => this.partLines(ctx, x.g, x.q, this.partColour(x.it)));
    for (const x of seen) {
      this.le.hits.push({ ...this.focusRect(x.it.id), stageId: x.it.id });
      const col = this.partColour(x.it); own(x, () => this.partWords(ctx, x.g, x.q, col));
      // a new number in place of the old one lands with a little push
      if (x.ir.label) own(x, () => this.partLabel(ctx, x.it, x.ir.label, Math.min(sub(x.q, 0.5, 1), x.up), col), true);
    }
    ctx.restore();
  }
  partFills(ctx, g, q, col) { for (const f of g.fills) { ctx.save(); ctx.globalAlpha *= sub(q, 0.1, 0.8) * (f.a ?? 0.4); ctx.fillStyle = col; fillPaths(ctx, f.paths); ctx.restore(); } }
  partLines(ctx, g, q, col) { const w = Math.max(3, this.F * 0.17) * 1.55; const k = easeOut(sub(q, 0, 0.7)); const n = g.lines.length; g.lines.forEach((l, i) => this.penLine(ctx, l, sub(k, i / (n + 0.6), (i + 1.6) / (n + 0.6)), col, w * (l.w ?? 1))); }
  partWords(ctx, g, q, col) {
    const F = this.F; const k = sub(q, 0.45, 0.9); if (k <= 0) return;
    for (const [x, y] of g.dots) { ctx.save(); ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, F * 0.1); ctx.beginPath(); ctx.arc(x, y, F * 0.33 * (k >= 1 ? 1 : backOut(k)), 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
    for (const t of g.texts) this.figText(ctx, t, t.x, t.y, col, k);
  }
  partLabel(ctx, it, b, land, col) {
    if (land <= 0) return; const s = land >= 1 ? 1 : 0.6 + 0.4 * backOut(land);
    ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(s, s); for (const row of b.rows) this.figText(ctx, row, 0, row.dy, b.white ? '#fff' : b.ink && !it.color ? '#173257' : col, land, !b.white); ctx.restore();
  }
  /** A part's colour when it has none: the theme's colours in turn, never the figure's own. */
  partColour(it) { if (PALETTE[it.color]) return PALETTE[it.color][0]; const s = this.theme.seq.filter((c) => c !== this.theme.accent && c !== this.objs[it.in]?.color); return PALETTE[s[(it.n || 0) % s.length]][0]; }
  /** One line of a figure up to progress q, like a pen: a dashed one, one with an arrow at its end (or at both). */
  penLine(ctx, l, q, color, width) {
    if (q <= 0) return;
    ctx.save(); if (l.dash) ctx.setLineDash([width * 2.2, width * 2]);
    if (l.arrow === 'both') { const [a, b] = l.pts; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; this.polyArrow(ctx, [m, a], q, color, width, q >= 1); this.polyArrow(ctx, [m, b], q, color, width, q >= 1); } else this.polyArrow(ctx, l.pts, q, color, width, Boolean(l.arrow) && q >= 1);
    ctx.restore();
  }
  /** One row of a figure's writing, centred: typeset maths, or words. */
  figText(ctx, t, x, y, color, a, halo = true) {
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= clamp01(a); if (t.k === 'm') this.le.maths(ctx, t.s, x, y, t.fs, color, { halo }); else this.text(ctx, this.le.digits() === 'latin' ? t.s : t.s.replace(/(\d)\.(\d)/g, '$1٫$2').replace(/[0-9]/g, (d) => AR[d]), x, y, t.fs, { color, weight: 900, halo }); ctx.restore();
  }
  /** The part itself lights up (its line, its angle, its region) and a soft light goes under its label. */
  lightPart(ctx, id, p, style) {
    const ir = this.rect(id); const g = this.L.rects.get(id)?.ink; const it = this.objs[id]; const fr = this.rect(it?.in); const L0 = this.L.rects.get(it?.in);
    if (!ir || !g || p <= 0) return;
    const F = this.F; const pulse = this.le.calm() ? 0.5 : (Math.sin(this.t * 4) + 1) * 0.5; const strong = style === 'halo' ? 0.3 + 0.22 * pulse : style === 'glow' ? 0.5 : 0.62;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; if (ir.base) onto(ctx, ir.base, ir);
    const b = ir.label; if (b && !g.fills.length) { ctx.globalAlpha = p * strong * 0.8; ctx.fillStyle = '#ffd84a'; this.rr(ctx, b.x - F * 0.25, b.y - F * 0.12, b.w + F * 0.5, b.h + F * 0.24, F * 0.4); ctx.fill(); }
    if (fr?.shape) onto(ctx, L0.shape, fr.shape);
    ctx.globalAlpha = p * strong; ctx.strokeStyle = '#ffcf2e'; ctx.fillStyle = '#ffcf2e'; ctx.lineWidth = F * (0.75 + 0.2 * pulse);
    // a region glows round its edge, so what is written in it stays clear; thin helpers (guides, small marks) do not glow
    const edge = g.fills.length ? g.fills.flatMap((f) => f.paths.slice(0, 1).map((P) => [...P, P[0]])) : g.lines.filter((l) => (l.w ?? 1) >= 0.9).map((l) => l.pts);
    for (const P of edge) { ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    for (const [x, y] of g.dots) { ctx.beginPath(); ctx.arc(x, y, F * 0.85, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  // ------------------------------------------------------------------ marks and focus

  mark(ctx, style, r, p, e) {
    if (p <= 0) return;
    const F = this.F;
    ctx.save();
    switch (style) {
      case 'highlight': {
        const w = (r.w + F * 0.6) * easeOut(p);
        ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgba(255,224,60,0.55)';
        this.rr(ctx, r.x + r.w + F * 0.3 - w, r.y - F * 0.15, w, r.h + F * 0.3, F * 0.3); ctx.fill();
        break;
      }
      case 'underline': {
        const pts = []; const y = r.y + r.h + F * 0.25;
        for (let k = 0; k <= 30; k += 1) { const t = k / 30; pts.push([r.x + r.w - t * r.w, y + Math.sin(t * 9) * F * 0.12]); }
        this.polyArrow(ctx, pts, easeOut(p), '#e5383b', Math.max(3, F * 0.17), false);
        break;
      }
      case 'circle': {
        const cx = r.x + r.w / 2; const cy = r.y + r.h / 2; const rx = r.w / 2 + F * 0.55; const ry = r.h / 2 + F * 0.45;
        const pts = []; for (let k = 0; k <= 48; k += 1) { const a = -Math.PI * 0.6 + (k / 48) * TAU * 1.06; const wob = 1 + Math.sin(a * 3) * 0.025; pts.push([cx + rx * wob * Math.cos(a), cy + ry * wob * Math.sin(a)]); }
        this.polyArrow(ctx, pts, easeOut(p), '#e5383b', Math.max(3, F * 0.17), false);
        break;
      }
      case 'glow': {
        const g = clamp01(p);
        for (let k = 3; k >= 1; k -= 1) { ctx.strokeStyle = `rgba(255,190,30,${0.18 * g * (4 - k)})`; ctx.lineWidth = k * F * 0.35; this.rr(ctx, r.x - F * 0.25, r.y - F * 0.25, r.w + F * 0.5, r.h + F * 0.5, F * 0.7); ctx.stroke(); }
        break;
      }
      case 'check': case 'cross': {
        const s = p >= 1 ? 1 : backOut(p);
        const x = r.x + F * 0.2; const y = r.y + F * 0.2;
        ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-0.15);
        ctx.fillStyle = style === 'check' ? '#1f8f55' : '#d0343a';
        ctx.beginPath(); ctx.arc(0, 0, F * 0.9, 0, TAU); ctx.fill();
        this.text(ctx, style === 'check' ? '✔' : '✘', 0, F * 0.05, F * 1.1, { color: '#fff', weight: 900 });
        break;
      }
      default: break;
    }
    ctx.restore();
    void e;
  }

  /** The soft halo on the thing being talked about. */
  halo(ctx, r, p) {
    const F = this.F;
    const pulse = this.le.calm() ? 0 : (Math.sin(this.t * 4) + 1) * 0.5;
    ctx.save();
    ctx.globalAlpha = p * (0.55 + 0.25 * pulse);
    ctx.strokeStyle = PALETTE[this.theme.accent][0]; ctx.lineWidth = F * 0.16; ctx.setLineDash([F * 0.5, F * 0.32]);
    ctx.lineDashOffset = -this.t * F * 1.2;
    this.rr(ctx, r.x - F * 0.35, r.y - F * 0.35, r.w + F * 0.7, r.h + F * 0.7, F * 0.8); ctx.stroke();
    ctx.restore();
  }

  /** Where the question covers least of what the class must look at to answer it: [x, y, how much it hides]; the bottom, in the middle, when it is free. */
  askSpot(w, h) {
    const F = this.F; const { W, H } = this; const holds = new Set(Object.values(this.objs).map((o) => o.in).filter(Boolean));
    const things = Object.keys(this.objs).map((id) => ({ r: this.rect(id), k: holds.has(id) ? 0.25 : 1 })).filter((q) => q.r?.w);
    const low = H - h - F * 0.6; const mid = (W - w) / 2; let best = [mid, low, 0]; let least = Infinity;
    for (const x of [mid, W - w - F, F]) for (let k = 0; k <= 8; k += 1) {
      const y = low - (k / 8) * (low - F * 0.6); let c = w * h * (0.012 * k + (x === mid ? 0 : 0.03));
      let hidden = 0; for (const { r, k: heavy } of things) hidden += heavy * Math.max(0, Math.min(x + w, r.x + r.w) - Math.max(x, r.x)) * Math.max(0, Math.min(y + h, r.y + r.h) - Math.max(y, r.y));
      c += hidden; if (c < least) { least = c; best = [x, y, hidden]; }
    }
    return best;
  }
  /** The question to the class, big on the stage, with the thinking-time ring. */
  askBanner(ctx, q) {
    const le = this.le; const F = this.F;
    const fs = F * 1.15;
    let w = Math.min(this.W - F * 2, this.measure(q, fs, 900) + F * 6);
    // a long question goes on two lines when that covers less of the picture
    const two = wrapLines(this.show(q), fs, this.measure(q, fs, 900) * 0.56, (t, p) => this.measure(t, p, 900), 2); const w2 = Math.max(...two.map((t) => this.measure(t, fs, 900))) + F * 6;
    const one = this.askSpot(w, F * 2.9); const alt = two.length === 2 && one[2] > F * F ? this.askSpot(Math.min(w, w2), F * 4.2) : null; const both = alt && alt[2] < one[2] * 0.6;
    const [x, y] = both ? alt : one; const h = F * (both ? 4.2 : 2.9); if (both) w = Math.min(w, w2);
    const pulse = le.calm() ? 1 : 1 + Math.sin(this.t * 4) * 0.015;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(pulse, pulse); ctx.translate(-(x + w / 2), -(y + h / 2));
    ctx.fillStyle = 'rgba(120,70,0,0.18)'; this.rr(ctx, x + 3, y + 6, w, h, h / 2); ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#fff7d6'); g.addColorStop(1, '#ffe7a3');
    ctx.fillStyle = g; this.rr(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = '#f0b429'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    (both ? two : [q]).forEach((t, i, L) => this.text(ctx, t, x + w / 2 - F * 1.5, y + h / 2 + 1 + (i - (L.length - 1) / 2) * fs * 1.35, fs, { color: '#6b3d00', weight: 900, maxW: w - F * 5 }));
    le.askBadge(ctx, x + w - h / 2 - F * 0.2, y + h / 2);
  }

  /** «…» while Claude is still writing the next beats. */
  dots(ctx) {
    const F = this.F; const x = this.W / 2; const y = this.H - F * 1.2;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; this.rr(ctx, x - F * 2.2, y - F * 0.75, F * 4.4, F * 1.5, F * 0.75); ctx.fill();
    for (let k = 0; k < 3; k += 1) {
      const a = (Math.sin(this.t * 6 - k * 0.8) + 1) / 2;
      ctx.fillStyle = PALETTE[this.theme.accent][0]; ctx.globalAlpha = 0.35 + a * 0.65;
      ctx.beginPath(); ctx.arc(x + (k - 1) * F * 1.1, y - a * F * 0.2, F * 0.28, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}

function tweenRect(a, b, t) {
  const out = { ...b, x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) };
  for (const k of ['dot', 'tip', 'anchor']) if (a[k] && b[k]) out[k] = [lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t)];
  if (a.label && b.label) out.label = tweenRect(a.label, b.label, t);
  if (a.tagBox && b.tagBox) out.tagBox = tweenRect(a.tagBox, b.tagBox, t);
  for (const k of ['base', 'shape', 'hit']) if (a[k] && b[k]) out[k] = typeof b[k] === 'number' ? lerp(a[k], b[k], t) : tweenRect(a[k], b[k], t); // a figure and its parts (5.13); a bar's base is a height
  if (a.r0 !== undefined && b.r0 !== undefined) { out.r0 = lerp(a.r0, b.r0, t); out.r1 = lerp(a.r1, b.r1, t); }
  if (a.fs && b.fs) out.fs = lerp(a.fs, b.fs, t);
  return out;
}

/** Moves the drawing from box a onto box b (their middles together, one scale both ways). */
function onto(ctx, a, b) {
  if (!a || !b) return; const k = Math.max(b.w, b.h) / (Math.max(a.w, a.h) || 1); const dx = b.x + b.w / 2 - a.x - a.w / 2; const dy = b.y + b.h / 2 - a.y - a.h / 2;
  if (Math.abs(dx) + Math.abs(dy) < 0.01 && Math.abs(k - 1) < 1e-4) return;
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(k, k); ctx.translate(-a.x - a.w / 2, -a.y - a.h / 2);
}
/** Fills closed outlines; one inside another is a hole. */
function fillPaths(ctx, paths) { ctx.beginPath(); for (const P of paths) { P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); } ctx.fill('evenodd'); }

/** A colour between two hex colours. */
function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)); const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(lerp(v, pb[i], t)).toString(16).padStart(2, '0')).join('')}`;
}
