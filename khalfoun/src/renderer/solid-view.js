// The 3D card: a solid drawn live (build, a gentle sway, turn it with the mouse), its net unfolding
// face by face, and the volume / area worked out line by line. Geometry is in core/solid3d.js;
// this only draws. It draws only while something moves, so an idle card costs nothing.

import { buildSolid, camera, facesAt, hingeAngles, hiddenEdges, drawnEdges, formula, faceNormal, counts, ease, SOLID_NAMES } from '../core/solid3d.js';
import { toArabicDigits } from '../core/arabic.js';

const COLORS = {
  blue: ['#4f9cf9', '#2f6fd1'], green: ['#3fbf7f', '#23935a'], orange: ['#f7a541', '#d57d16'],
  purple: ['#9b7cf5', '#6f4fd8'], red: ['#f06b6b', '#c64343'], teal: ['#2fc6c0', '#16948f'],
};
const LIGHT = (() => { const l = [-0.45, 0.75, 0.5]; const n = Math.hypot(...l); return l.map((x) => x / n); })();
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const lerp = (a, b, t) => a + (b - a) * t;
const SWAY_SECONDS = 7;

/** «#rrggbb» × light (0…1.3) → rgb string. */
function shade(hex, k, alpha = 1) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.min(255, v * k)));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

/** A lighter (k > 1) or darker hex colour. */
function lighten(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.min(255, v * k)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export class SolidView {
  /**
   * @param {{parent?: HTMLElement, digits?: () => 'arabic'|'latin', calm?: () => boolean, onChange?: () => void, say?: (t: string) => void,
   *   now?: () => number, raf?: Function, caf?: Function}} d
   */
  constructor(d = {}) {
    this.d = d;
    this.root = null;
    this.spec = null;
    this.raf = 0;
  }

  get open() { return Boolean(this.root); }

  num(t) { return this.d.digits?.() === 'latin' ? String(t) : toArabicDigits(String(t)); }

  /** Where the card goes when nothing says: the right side, beside the lesson. */
  placeOf(place) {
    const W = innerWidth; const H = innerHeight;
    if (place && typeof place === 'object') return place;
    const w = Math.min(640, W * 0.42); const h = Math.min(620, H * 0.78);
    if (place === 'left') return { x: W * 0.16, y: H * 0.1, w, h };
    if (place === 'center') return { x: (W - w) / 2, y: H * 0.08, w, h };
    return { x: W - w - W * 0.03, y: H * 0.1, w, h };
  }

  /**
   * @param {{solid: string, dims?: object, unit?: string, color?: string, title?: string, labels?: boolean, measures?: boolean,
   *   formula?: 'volume'|'area'|'both'|'none', animate?: 'build'|'unfold'|'spin'|'none', place?: string|object}} spec
   */
  show(spec) {
    const s = buildSolid(spec.solid, spec.dims || {});
    this.close(true);
    this.spec = { ...spec, solid: s.kind };
    this.solid = s;
    this.angles = hingeAngles(s);
    this.folds = null; // the fold lines belong to this solid's net
    this.colors = COLORS[spec.color] || COLORS.blue;
    const rect = this.placeOf(spec.place);
    const root = el('section', 'solid-card fx-ui');
    Object.assign(root.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
    const head = el('div', 'solid-head');
    head.append(el('b', 'solid-title', spec.title || s.name));
    const c = counts(s);
    if (c) head.append(el('span', 'solid-counts', this.num(`${c.faces} أوجه، ${c.edges} أحرف، ${c.vertices} رؤوس`))); // (not «·»: next to Arabic digits it reads as a zero)
    const canvas = el('canvas', 'solid-canvas');
    const work = el('div', 'solid-work');
    const bar = el('div', 'solid-bar');
    const btn = (label, title, f) => { const b = el('button', 'solid-btn fx-ui', label); b.type = 'button'; b.title = title; b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); bar.append(b); return b; };
    this.spinBtn = btn('⟳', 'دوّر', () => this.spin(!this.spinning));
    if (s.hinges.length) this.netBtn = btn('📐', 'الشبكة', () => this.unfold(this.target < 0.5));
    btn('📏', 'الحجم', () => this.showFormula('volume'));
    btn('▢', 'المساحة', () => this.showFormula('area'));
    btn('✕', 'سكّر', () => this.close());
    root.append(head, canvas, work, bar);
    (this.d.parent || document.body).append(root);
    this.root = root; this.canvas = canvas; this.work = work;
    this.resize();
    // the view: a little from above and the side, like the book
    this.view = { yaw: 0.62, pitch: -0.42, zoom: 1 };
    this.t = 0; this.target = 0; this.unfoldFrom = 0; this.unfoldAt = 0;
    this.buildAt = this.now(); this.building = spec.animate !== 'none';
    this.spinning = spec.animate === 'spin';
    this.sway = !this.calm();
    this.dragging = null;
    this.bindDrag();
    this.fit = this.fitScale(0);
    this.fitNet = s.hinges.length ? this.fitScale(1) : this.fit;
    // (kept, so a new solid or closing cancels them: an old «افرده» must not open the next solid)
    this.timers = [];
    if (spec.formula && spec.formula !== 'none') this.timers.push(setTimeout(() => this.showFormula(spec.formula === 'both' ? 'volume' : spec.formula, spec.formula === 'both'), spec.animate === 'none' ? 0 : 1300));
    if (spec.animate === 'unfold') this.timers.push(setTimeout(() => this.unfold(true), 1500));
    this.loop();
    this.d.onChange?.();
    return { ok: true };
  }

  calm() { return Boolean(this.d.calm?.()); }
  now() { return this.d.now?.() ?? performance.now(); }

  resize() {
    if (!this.canvas) return;
    const dpr = devicePixelRatio || 1;
    const b = this.canvas.getBoundingClientRect();
    this.cw = Math.max(80, b.width); this.ch = Math.max(80, b.height);
    this.canvas.width = Math.round(this.cw * dpr); this.canvas.height = Math.round(this.ch * dpr);
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.kick();
  }

  /** The card moved or changed size (the lesson board places it). */
  place(r) {
    if (!this.root) return;
    Object.assign(this.root.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    this.resize();
  }

  /** Pixels per unit so the solid (or its net) fills about two thirds of the card. */
  fitScale(t) {
    const pts = facesAt(this.solid, t, this.angles).flat();
    const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))); const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
    const c = lo.map((v, i) => (v + hi[i]) / 2); // the middle of its box (a net is lopsided round its faces' mean)
    // the closed solid: its radius; the flat net (seen from above): half its longer side
    const r = t > 0.5 ? Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 2 * 1.08 : Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
    return { r: r || 1, c };
  }

  bindDrag() {
    const cv = this.canvas;
    cv.addEventListener('pointerdown', (e) => { this.dragging = { x: e.clientX, y: e.clientY, yaw: this.view.yaw, pitch: this.view.pitch }; this.sway = false; this.spinning = false; cv.setPointerCapture?.(e.pointerId); this.kick(); });
    cv.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.view.yaw = this.dragging.yaw + (e.clientX - this.dragging.x) * 0.012;
      this.view.pitch = Math.max(-1.45, Math.min(0.35, this.dragging.pitch + (e.clientY - this.dragging.y) * 0.01));
      this.kick();
    });
    const up = () => { this.dragging = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.view.zoom = Math.max(0.5, Math.min(2.2, this.view.zoom * (e.deltaY > 0 ? 0.92 : 1.08))); this.kick(); }, { passive: false });
  }

  // ------------------------------------------------------------------ what the teacher asks

  spin(on = true) { this.spinning = Boolean(on); this.sway = false; this.kick(); return true; }

  /** Opens the net (true) or folds it back (false). */
  unfold(open = true) {
    if (!this.solid?.hinges.length) return false;
    this.unfoldFrom = this.t; this.target = open ? 1 : 0; this.unfoldAt = this.now();
    this.spinning = false; this.sway = false;
    this.kick();
    return true;
  }

  /** The working, one line after another (both: the volume, then the area). */
  showFormula(what = 'volume', both = false) {
    if (!this.work || !this.solid) return null;
    const f = formula(this.solid, what, this.spec?.unit || '');
    const lines = both ? [...f.lines, ...formula(this.solid, 'area', this.spec?.unit || '').lines] : f.lines;
    this.work.replaceChildren();
    lines.forEach((t, i) => {
      const line = el('div', `solid-line${i === lines.length - 1 || (both && i === f.lines.length - 1) ? ' last' : ''}`, `\u200F${this.num(t)}`); // (RLM: a line starting with «=» stays right to left)
      line.style.animationDelay = `${i * 0.55}s`;
      this.work.append(line);
    });
    this.root?.classList.add('has-work');
    this.resize();
    return f;
  }

  close(quiet = false) {
    cancelAnimationFrame(this.raf); this.raf = 0;
    for (const id of this.timers || []) clearTimeout(id);
    this.timers = [];
    this.root?.remove();
    const was = Boolean(this.root);
    this.root = null; this.canvas = null; this.work = null;
    if (!quiet) { this.spec = null; if (was) this.d.onChange?.(); }
  }

  // ------------------------------------------------------------------ drawing

  kick() { if (!this.raf && this.root) this.raf = requestAnimationFrame((ts) => this.frame(ts)); }

  loop() { this.kick(); }

  /** One frame; asks for the next only while something is moving. */
  frame() {
    this.raf = 0;
    if (!this.root || !this.ctx) return;
    const now = this.now();
    const dt = Math.min(0.05, ((now - (this.last || now)) / 1000)); this.last = now;
    let moving = false;
    // build: edges trace, then faces fill, then the letters
    const build = this.building ? Math.min(1, (now - this.buildAt) / 1600) : 1;
    if (build < 1) moving = true; else this.building = false;
    // unfold
    if (this.t !== this.target) {
      const k = Math.min(1, (now - this.unfoldAt) / 2200);
      this.t = lerp(this.unfoldFrom, this.target, ease(k));
      if (k >= 1) this.t = this.target;
      moving = true;
    }
    if (this.spinning) { this.view.yaw += dt * 0.7; moving = true; }
    // the gentle sway after it appears: a few seconds of life, then it rests (an idle card costs nothing)
    else if (this.sway && !this.dragging && this.t === 0) {
      this.swayT = (this.swayT || 0) + dt;
      if (this.swayT < SWAY_SECONDS) moving = true;
      else { this.view.yaw += Math.sin(this.swayT * 0.9) * 0.28; this.sway = false; this.swayT = 0; }
    }
    if (this.dragging) moving = true;
    // hidden (the board hid it, or the window is not shown): no drawing, no next frame
    if (this.root.style.visibility === 'hidden' || document.hidden) return;
    this.draw(build);
    if (moving) this.raf = requestAnimationFrame((ts) => this.frame(ts));
  }

  draw(build = 1) {
    const { ctx, cw, ch, solid } = this;
    ctx.clearRect(0, 0, cw, ch);
    const u = ease(this.t);
    // the net is seen from above; the solid a little from the side
    // (it fades in and out, so the rest position is where the sway ends)
    const sway = this.sway && this.t === 0 ? Math.sin((this.swayT || 0) * 0.9) * 0.28 * Math.min(1, (this.swayT || 0) / 1.5) : 0;
    const yaw = lerp(this.view.yaw + sway, 0, u);
    const pitch = lerp(this.view.pitch, -Math.PI / 2 + 0.0005, u); // the net: straight from above, like on paper
    const fit = { r: lerp(this.fit.r, this.fitNet.r, u), c: this.fit.c.map((v, i) => lerp(v, this.fitNet.c[i], u)) };
    const scale = (Math.min(cw, ch) * 0.36 * this.view.zoom) / fit.r;
    const cam = camera({ yaw, pitch, dist: fit.r * 5, scale, cx: cw / 2, cy: ch / 2 + ch * 0.02, target: fit.c });
    const polys = facesAt(solid, this.t, this.angles);
    const [c1, c2] = this.colors;
    // a soft shadow on the floor
    if (this.t < 0.98) {
      const g = cam.project([fit.c[0], Math.min(...solid.v.map((p) => p[1])) - fit.r * 0.05, fit.c[2]]);
      ctx.save(); ctx.globalAlpha = 0.18 * (1 - u) * Math.min(1, build * 2);
      ctx.fillStyle = '#1a2a3a';
      ctx.beginPath(); ctx.ellipse(g.x, g.y, fit.r * scale * 0.9, fit.r * scale * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // faces, far to near
    const fill = Math.max(0, Math.min(1, (build - 0.45) / 0.4));
    const order = polys.map((p, i) => ({ i, p, z: p.reduce((s, q) => s + cam.view(q)[2], 0) / p.length })).sort((a, b) => a.z - b.z);
    for (const { i, p } of order) {
      const v = p.map(cam.view);
      const n = faceNormal(v);
      const toward = n[2] > 0 ? n : n.map((x) => -x); // a net face seen from below is lit like its front
      const light = 0.62 + 0.48 * Math.max(0, toward[0] * LIGHT[0] + toward[1] * LIGHT[1] + toward[2] * LIGHT[2]);
      const role = solid.faces[i].role;
      // flat faces of a polyhedron: sides alternate two shades (each face reads as its own in the net)
      const base = role === 'side' ? (!solid.round && i % 2 === 0 ? lighten(c1, 1.13) : c1) : c2;
      const pp = p.map(cam.project);
      ctx.beginPath();
      pp.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      // a round solid is one smooth sheet: opaque, so its strips leave no seams (also in the net)
      ctx.fillStyle = shade(base, light, (solid.round ? 1 : 0.82) * fill);
      ctx.fill();
      if (solid.round && fill > 0) { ctx.strokeStyle = shade(base, light, fill); ctx.lineWidth = 1.2; ctx.stroke(); } // no seams between strips
      if (this.t > 0.02 && !solid.sphere) this.netEdges(i, pp);
    }
    // edges: hidden ones dashed (closed solid), visible ones bold; they trace in during the build
    if (this.t < 0.02) {
      const hidden = hiddenEdges(solid, cam); const shown = drawnEdges(solid, cam);
      const trace = Math.min(1, build / 0.55);
      const total = shown.filter(Boolean).length || 1;
      let j = -1;
      solid.edges.forEach((e, k) => {
        if (!shown[k]) return;
        j += 1;
        const a = cam.project(solid.v[e.a]); const b = cam.project(solid.v[e.b]);
        // one edge after another, like a pen drawing it (a rim goes round like a compass)
        const part = Math.max(0, Math.min(1, (trace - (j / total) * 0.7) / 0.3));
        if (part <= 0) return;
        const ex = lerp(a.x, b.x, part); const ey = lerp(a.y, b.y, part);
        ctx.save();
        ctx.lineCap = 'round';
        if (hidden[k]) { ctx.setLineDash([7, 6]); ctx.strokeStyle = 'rgba(25,45,80,.5)'; ctx.lineWidth = 2; } else { ctx.strokeStyle = '#173257'; ctx.lineWidth = 3; }
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.restore();
      });
    }
    // letters and lengths pop in at the end of the build
    const pop = Math.max(0, Math.min(1, (build - 0.8) / 0.2));
    if (pop > 0 && this.t < 0.02) this.drawLabels(cam, pop);
  }

  /**
   * A face of the opening net: the cut edges bold, the fold lines (where it stays joined to its
   * neighbour) thin and dashed; a round solid's folds are not drawn at all (it is one smooth sheet).
   */
  netEdges(fi, pp) {
    const { ctx, solid } = this;
    if (!this.folds) {
      this.folds = new Set();
      for (const h of solid.hinges) { const [a, b] = h.edge; this.folds.add(`${Math.min(a, b)}-${Math.max(a, b)}`); }
    }
    const idx = solid.faces[fi].idx;
    ctx.save(); ctx.lineCap = 'round';
    idx.forEach((a, k) => {
      const b = idx[(k + 1) % idx.length];
      const fold = this.folds.has(`${Math.min(a, b)}-${Math.max(a, b)}`);
      if (fold && solid.round) return;
      if (fold) { ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(23,50,87,.55)'; ctx.lineWidth = 1.5; } else { ctx.setLineDash([]); ctx.strokeStyle = '#173257'; ctx.lineWidth = 2.6; }
      const p = pp[k]; const q = pp[(k + 1) % idx.length];
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    });
    ctx.restore();
  }

  drawLabels(cam, pop) {
    const { ctx, solid } = this;
    const centre = cam.project(this.fit.c);
    ctx.save();
    ctx.globalAlpha = pop;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (this.spec.labels !== false) {
      ctx.font = `800 ${Math.round(20 + 4 * pop)}px Tajawal, 'Segoe UI', sans-serif`;
      for (const l of solid.labels) {
        const p = cam.project(solid.v[l.v]);
        const dx = p.x - centre.x; const dy = p.y - centre.y; const d = Math.hypot(dx, dy) || 1;
        const x = p.x + (dx / d) * 18; const y = p.y + (dy / d) * 18;
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.strokeText(l.text, x, y);
        ctx.fillStyle = '#7a2e0e'; ctx.fillText(l.text, x, y);
      }
    }
    if (this.spec.measures !== false) {
      ctx.font = "800 18px Tajawal, 'Segoe UI', sans-serif";
      for (const m of solid.measures) {
        const a = cam.project(m.from); const b = cam.project(m.to);
        if (m.inside) {
          ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
        }
        const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
        // beside the edge, on the outside: along the edge's perpendicular, away from the middle of the solid
        let nx = -(b.y - a.y); let ny = b.x - a.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        if (nx * (mx - centre.x) + ny * (my - centre.y) < 0) { nx = -nx; ny = -ny; }
        const off = m.inside ? 0 : 34;
        const x = mx + nx * off; const y = my + ny * off;
        const unit = this.spec.unit ? ` ${this.spec.unit}` : '';
        const text = this.num(`${m.text} = ${m.value}${unit}`);
        const w = ctx.measureText(text).width + 14;
        ctx.fillStyle = 'rgba(255,248,225,.96)'; ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect?.(x - w / 2, y - 13, w, 26, 13); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#9a1f1f'; ctx.fillText(text, x, y + 1);
      }
    }
    ctx.restore();
  }

  /** For the lesson's saved state and «وش على الشاشة». */
  state() { return this.spec ? { ...this.spec, unfolded: this.target === 1 } : null; }
}

export { SOLID_NAMES };
