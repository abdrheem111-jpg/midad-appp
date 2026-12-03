// The coordinate plane card, 2D and 3D. The axes grow from the origin, points pop in with their
// guide lines, curves are traced like a pen, and shapes move under a transformation the way the book
// draws it:
//   - translation: an arrow and a trail;
//   - reflection: the mirror line, with dashed lines across it;
//   - rotation: the centre, an arc and the angle;
//   - dilation: rays from the centre.
// The original stays as a faint ghost, and the rule and the image's coordinates are written under it.
// It draws only while something moves.

import { apply, tween, imageOf, ruleOf, keeps, shapeOf, viewFor, mirrorLine, num, ease, VERTEX_NAMES } from '../core/transform2d.js';
import { parse, evaluate } from '../core/math-expr.js';
import { camera } from '../core/solid3d.js';
import { mathPrefs } from './math-render.js';
import { arabicDigits } from '../core/math-sketch.js';

const COLORS = ['#2f6fd1', '#d23b3b', '#23935a', '#8e44ad', '#d57d16', '#16948f'];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const FONT = "Tajawal, 'Segoe UI', sans-serif";
const INTRO_MS = 900; const POP_MS = 600; const TRACE_MS = 1300; const MOVE_MS = 2400; const SWAY_SECONDS = 6;

export class PlaneView {
  /** @param {{parent?: HTMLElement, digits?: () => 'arabic'|'latin', calm?: () => boolean, now?: () => number}} d */
  constructor(d = {}) {
    this.d = d;
    this.root = null;
    this.raf = 0;
    this.spec = null;
  }

  get open() { return Boolean(this.root); }
  now() { return this.d.now?.() ?? performance.now(); }
  digits() { return this.d.digits?.() === 'latin' ? 'latin' : 'arabic'; }

  /** A number as it is drawn left to right on the canvas: the minus on the side the teacher chose. */
  numVisual(v) {
    const p = mathPrefs();
    const s = num(Math.abs(v), this.digits());
    if (v >= 0 || s === num(0, this.digits())) return s;
    const minusRight = p.minusSide === 'right' || (p.minusSide === 'auto' && p.dir === 'rtl' && this.digits() === 'arabic');
    // LRO … PDF: the canvas runs its own right-to-left reordering on Arabic digits; this keeps the order as built
    return `\u202D${minusRight ? `${s}−` : `−${s}`}\u202C`;
  }

  /**
   * «(٢، ٣)» in reading order, drawn by the browser's own right-to-left writing (the same as the
   * lines under the plane, so the card never says two different things). Returns [text, direction].
   */
  coordVisual(p) {
    const parts = [p.x, p.y, ...(Number.isFinite(p.z) ? [p.z] : [])].map((v) => num(v, this.digits()));
    return `(${parts.join('، ')})`;
  }
  get textDir() { return mathPrefs().dir === 'ltr' ? 'ltr' : 'rtl'; }

  placeOf(place) {
    const W = innerWidth; const H = innerHeight;
    if (place && typeof place === 'object') return place;
    const w = Math.min(680, W * 0.44); const h = Math.min(660, H * 0.82);
    if (place === 'left') return { x: W * 0.16, y: H * 0.08, w, h };
    if (place === 'center') return { x: (W - w) / 2, y: H * 0.07, w, h };
    return { x: W - w - W * 0.03, y: H * 0.08, w, h };
  }

  /**
   * Opens (or starts again) the plane.
   * @param {{mode?: '2d'|'3d', range?: number, title?: string, place?: string|object}} spec
   */
  show(spec = {}) {
    this.close(true);
    if (spec.grid) return this.showOnBook(spec);
    const mode = spec.mode === '3d' ? '3d' : '2d';
    this.spec = { mode, range: spec.range, title: spec.title, place: spec.place };
    const rect = this.placeOf(spec.place);
    const root = el('section', `plane-card fx-ui ${mode}`);
    Object.assign(root.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
    const head = el('div', 'plane-head');
    head.append(el('b', 'plane-title', spec.title || (mode === '3d' ? 'المستوى الإحداثي الثلاثي' : 'المستوى الإحداثي')));
    const canvas = el('canvas', 'plane-canvas');
    const work = el('div', 'plane-work');
    const bar = el('div', 'plane-bar');
    const btn = (label, title, f) => { const b = el('button', 'plane-btn fx-ui', label); b.type = 'button'; b.title = title; b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); bar.append(b); return b; };
    btn('↺', 'رجّع الأصل', () => this.undoTransform());
    btn('🧹', 'امسح', () => this.clearItems());
    btn('✕', 'سكّر', () => this.close());
    root.append(head, canvas, work, bar);
    (this.d.parent || document.body).append(root);
    this.root = root; this.canvas = canvas; this.work = work;
    this.items = { points: [], shapes: [], fns: [], segments: [] };
    this.view = viewFor([], spec.range || 5);
    this.view3 = { yaw: 0.75, pitch: -0.42, zoom: 1 };
    this.openedAt = this.now();
    this.move = null; // the transformation being animated
    this.sway = mode === '3d' && !this.d.calm?.(); this.swayT = 0;
    this.bindDrag();
    this.resize();
    return { ok: true };
  }

  /**
   * On the book's own plane: no card, no grid or axes of ours. The canvas covers the screen and is
   * lined up with the axes printed in the book (the PDF on the screen), so the points, the shapes and
   * their moves land on the book's squares where the students are looking.
   * @param {{grid: {origin: {x: number, y: number}, ux: number, uy: number,
   *   extent?: {x0: number, x1: number, y0: number, y1: number}, note?: {x: number, y: number}}, title?: string}} spec
   */
  showOnBook(spec) {
    const g = spec.grid;
    if (![g?.origin?.x, g?.origin?.y, g?.ux, g?.uy].every(Number.isFinite) || g.ux < 4 || g.uy < 4) return { ok: false, error: 'bad_grid' };
    this.spec = { mode: '2d', grid: { origin: { ...g.origin }, ux: g.ux, uy: g.uy, extent: g.extent || null, note: g.note || null }, title: spec.title };
    const root = el('section', 'plane-book');
    const canvas = el('canvas', 'plane-canvas');
    const work = el('div', 'plane-work plane-book-work');
    if (g.note && Number.isFinite(g.note.x) && Number.isFinite(g.note.y)) Object.assign(work.style, { left: `${Math.max(8, Math.min(innerWidth - 300, g.note.x))}px`, top: `${Math.max(8, Math.min(innerHeight - 140, g.note.y))}px`, bottom: 'auto' });
    root.append(canvas, work);
    (this.d.parent || document.body).append(root);
    this.root = root; this.canvas = canvas; this.work = work;
    this.items = { points: [], shapes: [], fns: [], segments: [] };
    this.view = this.bookView();
    this.openedAt = this.now() - INTRO_MS; // the book's axes are already there
    this.move = null;
    this.sway = false;
    this.resize();
    return { ok: true };
  }

  /** The part of the book's plane the drawing may use (its own extent, or what is on the screen). */
  bookView() {
    const g = this.spec.grid;
    if (g.extent) return { ...g.extent };
    return { x0: -g.origin.x / g.ux, x1: (innerWidth - g.origin.x) / g.ux, y0: -(innerHeight - g.origin.y) / g.uy, y1: g.origin.y / g.uy };
  }

  get onBook() { return Boolean(this.spec?.grid); }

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

  place(r) {
    if (!this.root) return;
    Object.assign(this.root.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    this.resize();
  }

  bindDrag() {
    const cv = this.canvas;
    cv.addEventListener('pointerdown', (e) => { if (this.spec.mode !== '3d') return; this.drag = { x: e.clientX, y: e.clientY, yaw: this.view3.yaw, pitch: this.view3.pitch }; this.sway = false; cv.setPointerCapture?.(e.pointerId); this.kick(); });
    cv.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.view3.yaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.012;
      this.view3.pitch = Math.max(-1.5, Math.min(0.2, this.drag.pitch + (e.clientY - this.drag.y) * 0.01));
      this.kick();
    });
    const up = () => { this.drag = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }

  /** The window grows (never shrinks) so every point fits. */
  fitTo(pts) {
    if (this.spec.mode === '3d' || this.spec.grid) return;
    const v = viewFor([...this.allPoints(), ...pts], this.spec.range || 5);
    if (v.x1 > this.view.x1) this.view = v;
  }

  allPoints() {
    const it = this.items;
    return [...it.points.map((p) => p.p), ...it.shapes.flatMap((s) => [...s.shape.points, ...(s.image?.points || [])]), ...it.segments.flatMap((s) => [s.a, s.b])];
  }

  // ------------------------------------------------------------------ what the teacher asks

  /** Points: [{x, y, z?, label?}]. */
  addPoints(list = []) {
    const at = this.now();
    const pts = list.slice(0, 12).map((p, i) => ({ p: { x: Number(p.x) || 0, y: Number(p.y) || 0, ...(this.spec.mode === '3d' ? { z: Number(p.z) || 0 } : {}) }, label: p.label || VERTEX_NAMES[(this.items.points.length + i) % VERTEX_NAMES.length], at: at + i * 250, color: COLORS[(this.items.points.length + i) % COLORS.length] }));
    this.fitTo(pts.map((x) => x.p));
    this.items.points.push(...pts);
    this.kick();
    return { ok: true, points: pts.map((x) => ({ label: x.label, ...x.p })) };
  }

  /** A segment between two points (3D too), with its length. */
  addSegment(a, b) {
    this.items.segments.push({ a, b, at: this.now() });
    this.fitTo([a, b]);
    this.kick();
    const len = Math.hypot(b.x - a.x, b.y - a.y, (b.z || 0) - (a.z || 0));
    return { ok: true, length: Math.round(len * 100) / 100 };
  }

  /** A curve ص = … (math-expr). */
  addFunction(expr, color) {
    if (this.spec.mode === '3d') this.show({ ...this.spec, mode: '2d' });
    let tree;
    try { tree = parse(expr); } catch (err) { return { ok: false, error: err.message }; }
    this.items.fns.push({ tree, expr, color: color || COLORS[(this.items.fns.length + 1) % COLORS.length], at: this.now() });
    this.kick();
    return { ok: true };
  }

  /** A shape from its vertices (or a ready one). */
  addShape(kind, points, color) {
    if (this.spec.mode === '3d') this.show({ ...this.spec, mode: '2d' }); // a flat shape belongs on the flat plane
    const shape = shapeOf(kind, points);
    this.fitTo(shape.points);
    this.items.shapes.push({ shape, color: color || COLORS[this.items.shapes.length % COLORS.length], at: this.now(), history: [] });
    this.kick();
    return { ok: true, shape: shape.points.map((p, i) => ({ name: shape.names[i], ...p })) };
  }

  /**
   * Moves the last shape (or the last point) by a transformation, animated.
   * @param {import('../core/transform2d.js').Transform} T
   */
  transform(T) {
    if (this.spec.mode === '3d') { // transformations move shapes on the flat plane: its last point comes along
      const last = this.items.points.at(-1);
      this.show({ ...this.spec, mode: '2d' });
      if (last) this.addPoints([{ x: last.p.x, y: last.p.y, label: last.label }]);
    }
    let s = this.items.shapes.at(-1);
    if (!s && this.items.points.length) { // a lone point becomes a one-point shape
      const p = this.items.points.at(-1);
      s = { shape: { kind: 'point', points: [{ x: p.p.x, y: p.p.y }], names: [p.label] }, color: p.color, at: 0, history: [] };
      this.items.points.pop();
      this.items.shapes.push(s);
    }
    if (!s) { this.addShape('triangle'); s = this.items.shapes.at(-1); }
    const from = s.image || s.shape;
    if (s.image) s.history.push({ image: s.image, from: s.from, T: s.T });
    const image = imageOf(T, { ...from, names: from.names.map((n) => n.replace(/′+$/, '')) });
    image.names = from.names.map((n) => `${n}′`);
    this.fitTo([...image.points, ...from.points, ...(T.center ? [T.center] : [])]);
    s.from = from; s.image = image; s.T = T;
    this.move = { s, T, at: this.now() };
    const r = ruleOf(T, this.digits());
    this.writeWork(r, image);
    this.kick();
    return { ok: true, name: r.name, rule: r.rule, image: image.points.map((p, i) => ({ name: image.names[i], ...p })) };
  }

  /** «↺»: the last transformation taken back. */
  undoTransform() {
    const s = this.items?.shapes.at(-1);
    if (!s?.image) return false;
    const back = s.history.pop();
    if (back) Object.assign(s, back); else { s.image = null; s.from = null; s.T = null; }
    this.move = null;
    this.work.replaceChildren(); this.root.classList.remove('has-work');
    this.resize();
    return true;
  }

  clearItems() {
    if (!this.items) return;
    this.items = { points: [], shapes: [], fns: [], segments: [] };
    this.move = null;
    this.view = this.spec.grid ? this.bookView() : viewFor([], this.spec.range || 5);
    this.work.replaceChildren(); this.root.classList.remove('has-work');
    this.resize();
  }

  /** The rule and the image's coordinates, line by line under the plane (shown as the move ends). */
  writeWork(r, image) {
    this.work.replaceChildren();
    const lines = [r.name, r.rule, image.points.map((p, i) => `${image.names[i]}${this.coordText(p)}`).join('   '), keeps(this.move?.T || {}, this.digits())].filter(Boolean);
    lines.forEach((t, i) => {
      const line = el('div', `plane-line${i === 0 ? ' name' : ''}${i === 1 ? ' rule' : ''}`, `‏${t}`);
      line.style.animationDelay = `${(MOVE_MS / 1000) * 0.6 + i * 0.45}s`;
      this.work.append(line);
    });
    this.root.classList.add('has-work');
    this.resize();
  }

  /** «(٢، ٣)» as text for the page (the browser's own right-to-left writing). */
  coordText(p) { return `(${num(p.x, this.digits())}، ${num(p.y, this.digits())})`; }

  close(quiet = false) {
    cancelAnimationFrame(this.raf); this.raf = 0;
    const was = Boolean(this.root);
    this.root?.remove();
    this.root = null; this.canvas = null; this.work = null;
    if (!quiet) { this.spec = null; this.items = null; }
    return was;
  }

  state() { return this.spec ? { ...this.spec } : null; }

  // ------------------------------------------------------------------ drawing

  kick() { if (!this.raf && this.root) this.raf = requestAnimationFrame(() => this.frame()); }

  frame() {
    this.raf = 0;
    if (!this.root || !this.ctx) return;
    if (this.root.style.visibility === 'hidden' || document.hidden) return;
    const now = this.now();
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000); this.last = now;
    let moving = now - this.openedAt < INTRO_MS + 100;
    const it = this.items;
    if (it.points.some((p) => now - p.at < POP_MS + 100) || it.fns.some((f) => now - f.at < TRACE_MS + 100) || it.shapes.some((s) => now - s.at < TRACE_MS + 100) || it.segments.some((s) => now - s.at < TRACE_MS)) moving = true;
    if (this.move && now - this.move.at < MOVE_MS + 200) moving = true;
    if (this.spec.mode === '3d') {
      if (this.sway) { this.swayT += dt; if (this.swayT < SWAY_SECONDS) moving = true; else { this.view3.yaw += Math.sin(this.swayT * 0.8) * 0.3; this.sway = false; } }
      if (this.drag) moving = true;
    }
    if (this.spec.mode === '3d') this.draw3d(now); else this.draw2d(now);
    if (moving) this.raf = requestAnimationFrame(() => this.frame());
  }

  /** Plane coordinates → canvas pixels (square cells, centred). */
  frame2d() {
    const g = this.spec.grid;
    if (g) return { unit: g.ux, X: (x) => g.origin.x + x * g.ux, Y: (y) => g.origin.y - y * g.uy, cx: g.origin.x, cy: g.origin.y };
    const v = this.view; const pad = 30;
    const unit = Math.min((this.cw - 2 * pad) / (v.x1 - v.x0), (this.ch - 2 * pad) / (v.y1 - v.y0));
    const cx = this.cw / 2 - ((v.x0 + v.x1) / 2) * unit; const cy = this.ch / 2 + ((v.y0 + v.y1) / 2) * unit;
    return { unit, X: (x) => cx + x * unit, Y: (y) => cy - y * unit, cx, cy };
  }

  draw2d(now) {
    const { ctx, cw, ch } = this;
    const F = this.frame2d();
    ctx.clearRect(0, 0, cw, ch);
    if (!this.spec.grid) this.drawAxes2d(now, F);
    this.drawItems2d(now, F);
  }

  /** Our own grid and axes (not on the book: the book has them). */
  drawAxes2d(now, F) {
    const { ctx } = this; const v = this.view; const { X, Y, unit } = F;
    const intro = ease(clamp01((now - this.openedAt) / INTRO_MS));
    // the grid fades in, the axes grow out of the origin
    const step = unit < 18 ? (unit < 9 ? 5 : 2) : 1;
    ctx.save();
    ctx.globalAlpha = 0.55 * intro;
    ctx.strokeStyle = '#c9d8f0'; ctx.lineWidth = 1;
    for (let x = Math.ceil(v.x0); x <= v.x1; x += 1) { ctx.beginPath(); ctx.moveTo(X(x), Y(v.y0)); ctx.lineTo(X(x), Y(v.y1)); ctx.stroke(); }
    for (let y = Math.ceil(v.y0); y <= v.y1; y += 1) { ctx.beginPath(); ctx.moveTo(X(v.x0), Y(y)); ctx.lineTo(X(v.x1), Y(y)); ctx.stroke(); }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = '#173257'; ctx.fillStyle = '#173257'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    const ax = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(lerp(0, x1, intro)), Y(lerp(0, y1, intro))); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(lerp(0, x0, intro)), Y(lerp(0, y0, intro))); ctx.stroke(); };
    ax(v.x0, 0, v.x1, 0); ax(0, v.y0, 0, v.y1);
    if (intro > 0.95) { this.arrow(X(v.x1), Y(0), 0); this.arrow(X(0), Y(v.y1), -Math.PI / 2); }
    // axis names and numbers
    ctx.globalAlpha = intro;
    ctx.font = `800 ${Math.round(Math.max(14, Math.min(22, unit * 0.7)))}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('س', X(v.x1) - 6, Y(0) - 18); ctx.fillText('ص', X(0) + 18, Y(v.y1) + 8);
    ctx.font = `700 ${Math.round(Math.max(11, Math.min(16, unit * 0.45)))}px ${FONT}`; ctx.fillStyle = '#36507a';
    for (let x = Math.ceil(v.x0 / step) * step; x < v.x1; x += step) if (x !== 0) { ctx.fillText(this.numVisual(x), X(x), Y(0) + 14); ctx.fillRect(X(x) - 1, Y(0) - 4, 2, 8); }
    for (let y = Math.ceil(v.y0 / step) * step; y < v.y1; y += step) if (y !== 0) { ctx.textAlign = 'right'; ctx.fillText(this.numVisual(y), X(0) - 8, Y(y)); ctx.fillRect(X(0) - 4, Y(y) - 1, 8, 2); ctx.textAlign = 'center'; }
    ctx.fillText(this.numVisual(0), X(0) - 10, Y(0) + 14);
    ctx.restore();
  }

  drawItems2d(now, F) {
    const { ctx } = this; const { X, Y } = F;
    // curves, traced like a pen with a glowing head
    for (const f of this.items.fns) this.drawFn(f, F, now);
    // segments
    for (const s of this.items.segments) {
      const t = ease(clamp01((now - s.at) / 700));
      ctx.save(); ctx.strokeStyle = '#8e44ad'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(X(s.a.x), Y(s.a.y)); ctx.lineTo(X(lerp(s.a.x, s.b.x, t)), Y(lerp(s.a.y, s.b.y, t))); ctx.stroke(); ctx.restore();
    }
    // shapes (and their transformation)
    for (const s of this.items.shapes) this.drawShape(s, F, now);
    // points
    for (const p of this.items.points) this.drawPoint(p.p, p.label, p.color, F, now - p.at, true);
  }

  /** Keeps what follows inside the grid (a mirror line, a curve). */
  clipGrid(F) {
    const v = this.view; const { X, Y } = F;
    this.ctx.beginPath(); this.ctx.rect(X(v.x0), Y(v.y1), X(v.x1) - X(v.x0), Y(v.y0) - Y(v.y1)); this.ctx.clip();
  }

  arrow(x, y, angle) {
    const { ctx } = this; const s = 10;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-s, -s * 0.55); ctx.lineTo(-s, s * 0.55); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawFn(f, F, now) {
    const { ctx } = this; const v = this.view; const { X, Y } = F;
    const t = ease(clamp01((now - f.at) / TRACE_MS));
    const xEnd = lerp(v.x0, v.x1, t);
    ctx.save(); this.clipGrid(F);
    ctx.strokeStyle = f.color; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    let pen = false; let head = null;
    const n = 400;
    for (let i = 0; i <= n; i += 1) {
      const x = lerp(v.x0, v.x1, i / n);
      if (x > xEnd) break;
      let y; try { y = evaluate(f.tree, x); } catch { y = NaN; }
      if (!Number.isFinite(y) || y < v.y0 - 50 || y > v.y1 + 50) { pen = false; continue; }
      if (pen) ctx.lineTo(X(x), Y(y)); else { ctx.moveTo(X(x), Y(y)); pen = true; }
      head = { x: X(x), y: Y(y) };
    }
    ctx.stroke();
    if (head && t < 1) { ctx.fillStyle = f.color; ctx.shadowColor = f.color; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(head.x, head.y, 6, 0, Math.PI * 2); ctx.fill(); }
    // its equation beside the curve's end
    if (t >= 1) {
      ctx.shadowBlur = 0;
      ctx.font = `800 18px ${FONT}`; ctx.fillStyle = f.color; ctx.direction = 'rtl'; ctx.textAlign = 'left';
      const shown = f.expr.replace(/x/g, 'س').replace(/\*/g, '×');
      ctx.fillText(`ص = ${this.digits() === 'latin' ? shown : arabicDigits(shown)}`, X(v.x0) + 10, Y(v.y1) + 22 + this.items.fns.indexOf(f) * 24);
    }
    ctx.restore();
  }

  /** A point that pops in (a little bounce), its guide lines to the axes, its name and coordinates. */
  drawPoint(p, label, color, F, age, guides, nameOnly = false) {
    const { ctx } = this; const { X, Y } = F;
    if (age < 0) return;
    const t = clamp01(age / POP_MS);
    const pop = t < 1 ? 1 + Math.sin(t * Math.PI) * 0.6 : 1;
    const x = X(p.x); const y = Y(p.y);
    ctx.save();
    if (guides) {
      const g = ease(clamp01(age / (POP_MS * 1.4)));
      ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(23,50,87,.45)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, Y(0)); ctx.lineTo(x, lerp(Y(0), y, g)); ctx.moveTo(X(0), y); ctx.lineTo(lerp(X(0), x, g), y); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, 7 * pop, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (t > 0.4) {
      ctx.globalAlpha = clamp01((t - 0.4) / 0.4);
      if (nameOnly) {
        ctx.font = `800 17px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(label, x - 12, y - 14);
        ctx.fillStyle = color; ctx.fillText(label, x - 12, y - 14);
        ctx.restore();
        return;
      }
      const text = `${label ? `${label} ` : ''}${this.coordVisual(p)}`;
      ctx.font = `800 17px ${FONT}`; ctx.direction = this.textDir; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 14;
      const lx = Math.min(this.cw - w - 4, x + 12); const ly = Math.max(14, y - 20);
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect?.(lx, ly - 12, w, 24, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#173257'; ctx.fillText(text, lx + 7, ly + 1);
    }
    ctx.restore();
  }

  polygon(points, F, { fill, stroke, dash, width = 3, upto = 1 } = {}) {
    const { ctx } = this; const { X, Y } = F;
    if (points.length === 1) return;
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    const n = points.length; const total = n * upto;
    points.forEach((p, i) => { if (i === 0) ctx.moveTo(X(p.x), Y(p.y)); else if (i <= total) ctx.lineTo(X(p.x), Y(p.y)); });
    if (upto >= 1) ctx.closePath();
    else { const k = Math.floor(total); const f = total - k; const a = points[k % n]; const b = points[(k + 1) % n]; if (k < n) ctx.lineTo(X(lerp(a.x, b.x, f)), Y(lerp(a.y, b.y, f))); }
    if (fill && upto >= 1) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
    ctx.restore();
  }

  drawShape(s, F, now) {
    const { ctx } = this; const { X, Y, unit } = F;
    const draw = ease(clamp01((now - s.at) / TRACE_MS));
    const col = s.color;
    const tint = (a) => `${col}${Math.round(a * 255).toString(16).padStart(2, '0')}`;
    // the original: solid while alone, a ghost once moved
    const ghost = Boolean(s.image);
    this.polygon(s.shape.points, F, { fill: tint(ghost ? 0.08 : 0.22), stroke: ghost ? tint(0.45) : col, dash: ghost ? [7, 6] : null, upto: draw });
    // once moved, the ghost keeps only its letters: the coordinates belong to the image (less to read)
    s.shape.points.forEach((p, i) => this.drawPoint(p, s.shape.names[i], ghost ? tint(0.55) : col, F, now - s.at - (i * TRACE_MS) / s.shape.points.length, false, ghost));
    if (!s.image) return;
    const T = s.T; const from = s.from;
    const mv = this.move?.s === s ? ease(clamp01((now - this.move.at) / MOVE_MS)) : 1;
    const cur = from.points.map((p) => tween(T, p, mv));
    const img = '#d23b3b';
    ctx.save();
    // the idea of the move, drawn first so the shape sits on it
    if (T.kind === 'reflect') {
      const L = mirrorLine(T.line); const v = this.view;
      ctx.save(); this.clipGrid(F);
      ctx.strokeStyle = '#d57d16'; ctx.lineWidth = 3; ctx.setLineDash([12, 7]);
      if (L) { const big = (v.x1 - v.x0) * 2; ctx.beginPath(); ctx.moveTo(X(L.p.x - L.d.x * big), Y(L.p.y - L.d.y * big)); ctx.lineTo(X(L.p.x + L.d.x * big), Y(L.p.y + L.d.y * big)); ctx.stroke(); }
      else { ctx.setLineDash([]); ctx.fillStyle = '#d57d16'; ctx.beginPath(); ctx.arc(X(0), Y(0), 7, 0, Math.PI * 2); ctx.fill(); }
      ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(213,125,22,.7)'; ctx.lineWidth = 1.8;
      from.points.forEach((p, i) => { ctx.beginPath(); ctx.moveTo(X(p.x), Y(p.y)); ctx.lineTo(X(cur[i].x), Y(cur[i].y)); ctx.stroke(); });
      ctx.restore();
    } else if (T.kind === 'translate') {
      const c0 = centroid(from.points); const c1 = centroid(cur);
      ctx.strokeStyle = '#d57d16'; ctx.fillStyle = '#d57d16'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(X(c0.x), Y(c0.y)); ctx.lineTo(X(c1.x), Y(c1.y)); ctx.stroke();
      if (Math.hypot(c1.x - c0.x, c1.y - c0.y) > 0.2) this.arrow(X(c1.x), Y(c1.y), Math.atan2(Y(c1.y) - Y(c0.y), X(c1.x) - X(c0.x)));
      ctx.setLineDash([3, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(213,125,22,.6)';
      from.points.forEach((p, i) => { ctx.beginPath(); ctx.moveTo(X(p.x), Y(p.y)); ctx.lineTo(X(cur[i].x), Y(cur[i].y)); ctx.stroke(); });
    } else if (T.kind === 'rotate') {
      const c = T.center || { x: 0, y: 0 }; const p0 = from.points[0];
      const r = Math.hypot(p0.x - c.x, p0.y - c.y) * unit;
      const a0 = Math.atan2(-(p0.y - c.y), p0.x - c.x); const a1 = a0 - (T.angle * Math.PI / 180) * mv;
      ctx.strokeStyle = '#d57d16'; ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(X(c.x), Y(c.y)); ctx.lineTo(X(p0.x), Y(p0.y)); ctx.moveTo(X(c.x), Y(c.y)); ctx.lineTo(X(cur[0].x), Y(cur[0].y)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), Math.max(18, r * 0.45), a0, a1, T.angle > 0); ctx.stroke();
      ctx.fillStyle = '#d57d16'; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), 6, 0, Math.PI * 2); ctx.fill();
      ctx.font = `800 17px ${FONT}`; ctx.fillStyle = '#9a4d00'; ctx.textAlign = 'center';
      const mid = (a0 + a1) / 2; const rr = Math.max(18, r * 0.45) + 18;
      ctx.fillText(`${this.numVisual(Math.round(Math.abs(T.angle) * mv))}°`, X(c.x) + Math.cos(mid) * rr, Y(c.y) + Math.sin(mid) * rr);
    } else if (T.kind === 'dilate') {
      const c = T.center || { x: 0, y: 0 };
      ctx.strokeStyle = 'rgba(213,125,22,.75)'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 5]);
      const target = from.points.map((p) => apply(T, p));
      from.points.forEach((p, i) => { const far = Math.abs(T.k) >= 1 ? target[i] : p; ctx.beginPath(); ctx.moveTo(X(c.x), Y(c.y)); ctx.lineTo(X(far.x), Y(far.y)); ctx.stroke(); });
      ctx.setLineDash([]); ctx.fillStyle = '#d57d16'; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // the moving image, with a soft trail while it travels
    if (mv < 1) for (let k = 1; k <= 3; k += 1) { const tt = Math.max(0, mv - k * 0.06); this.polygon(from.points.map((p) => tween(T, p, tt)), F, { stroke: `rgba(210,59,59,${0.12 * (4 - k)})`, width: 2 }); }
    this.polygon(cur, F, { fill: 'rgba(210,59,59,.2)', stroke: img, width: 3.2 });
    const names = s.image.names;
    cur.forEach((p, i) => this.drawPoint(p, names[i], img, F, mv < 1 ? 0 : 10000, false));
  }

  // ------------------------------------------------------------------ 3D

  draw3d(now) {
    const { ctx, cw, ch } = this;
    ctx.clearRect(0, 0, cw, ch);
    const intro = ease(clamp01((now - this.openedAt) / INTRO_MS));
    const R = Math.max(5, ...this.allPoints().map((p) => Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z || 0)) + 1));
    const sway = this.sway ? Math.sin(this.swayT * 0.8) * 0.3 * Math.min(1, this.swayT / 1.2) : 0;
    const cam = camera({ yaw: this.view3.yaw + sway, pitch: this.view3.pitch, dist: R * 5, scale: (Math.min(cw, ch) * 0.36 * this.view3.zoom) / R, cx: cw / 2, cy: ch / 2 + ch * 0.04 });
    // the book's axes: س to the front-left, ص to the right, ع up (world: x right, y up, z to the eye)
    const W = (p) => [p.y, p.z || 0, p.x];
    const P = (p) => cam.project(W(p));
    // the floor grid (the س ص plane)
    ctx.save(); ctx.globalAlpha = 0.5 * intro; ctx.strokeStyle = '#c9d8f0'; ctx.lineWidth = 1;
    for (let i = -R; i <= R; i += 1) {
      let a = P({ x: i, y: -R, z: 0 }); let b = P({ x: i, y: R, z: 0 }); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      a = P({ x: -R, y: i, z: 0 }); b = P({ x: R, y: i, z: 0 }); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();
    const axis = (to, color, name) => {
      const o = P({ x: 0, y: 0, z: 0 }); const e = P({ x: to.x * intro, y: to.y * intro, z: to.z * intro }); const back = P({ x: -to.x * intro * 0.6, y: -to.y * intro * 0.6, z: -to.z * intro * 0.6 });
      ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(back.x, back.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(e.x, e.y); ctx.stroke();
      this.arrow(e.x, e.y, Math.atan2(e.y - o.y, e.x - o.x));
      ctx.font = `900 22px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const dx = e.x - o.x; const dy = e.y - o.y; const d = Math.hypot(dx, dy) || 1;
      ctx.fillText(name, e.x + (dx / d) * 18, e.y + (dy / d) * 18);
      // its numbers
      ctx.font = `700 13px ${FONT}`; ctx.globalAlpha = intro;
      for (let i = 1; i < R; i += Math.max(1, Math.round(R / 6))) { const q = P({ x: to.x ? i : 0, y: to.y ? i : 0, z: to.z ? i : 0 }); ctx.fillText(this.numVisual(i), q.x + 10, q.y + 10); }
      ctx.restore();
    };
    axis({ x: R, y: 0, z: 0 }, '#d23b3b', 'س'); axis({ x: 0, y: R, z: 0 }, '#23935a', 'ص'); axis({ x: 0, y: 0, z: R }, '#2f6fd1', 'ع');
    // segments
    for (const s of this.items.segments) {
      const t = ease(clamp01((now - s.at) / 700)); const a = P(s.a); const b = P({ x: lerp(s.a.x, s.b.x, t), y: lerp(s.a.y, s.b.y, t), z: lerp(s.a.z || 0, s.b.z || 0, t) });
      ctx.save(); ctx.strokeStyle = '#8e44ad'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    }
    // points with the box that shows their three numbers
    for (const it of this.items.points) {
      const age = now - it.at; if (age < 0) continue;
      const g = ease(clamp01(age / (POP_MS * 1.6))); const p = it.p;
      const foot = { x: p.x, y: p.y, z: 0 };
      const path = [[{ x: p.x, y: 0, z: 0 }, foot], [{ x: 0, y: p.y, z: 0 }, foot], [foot, p]];
      ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(23,50,87,.55)'; ctx.lineWidth = 1.8;
      path.forEach(([a, b], k) => {
        const tt = clamp01(g * 3 - k); if (tt <= 0) return;
        const A = P(a); const B = P({ x: lerp(a.x, b.x, tt), y: lerp(a.y, b.y, tt), z: lerp(a.z, b.z, tt) });
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      });
      ctx.restore();
      if (g >= 0.66) {
        const q = P(p); const t = clamp01((age - POP_MS) / POP_MS); const pop = t < 1 ? 1 + Math.sin(t * Math.PI) * 0.6 : 1;
        ctx.save(); ctx.fillStyle = it.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(q.x, q.y, 7.5 * pop, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const text = `${it.label ? `${it.label} ` : ''}${this.coordVisual(p)}`;
        ctx.font = `800 17px ${FONT}`; ctx.direction = this.textDir; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const w = ctx.measureText(text).width + 14; const lx = Math.min(cw - w - 4, q.x + 12); const ly = Math.max(14, q.y - 22);
        ctx.fillStyle = 'rgba(255,255,255,.93)'; ctx.strokeStyle = it.color; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect?.(lx, ly - 12, w, 24, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#173257'; ctx.fillText(text, lx + 7, ly + 1);
        ctx.restore();
      }
    }
  }
}

function centroid(points) {
  const n = points.length || 1;
  return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n };
}
