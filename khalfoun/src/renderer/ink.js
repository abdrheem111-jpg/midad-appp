// Writing and drawing on the screen itself, like a pen on a Samsung tablet: Khalfoun writes
// words and maths in a marker hand, draws shapes and circles, and in pen mode the teacher
// draws with the mouse (colours, highlighter, eraser, undo). Everything stays until cleared.

import { SHAPES } from '../core/office-plan.js';
import { hexOf, edgeFor, brightness, sameFamily, RAINBOW } from '../core/colours.js';
import { mathRuns, tickText, MARK } from '../core/math-sketch.js';
import { mathBox, drawCanvas, looksTypesettable, mathPrefs } from './math-render.js';
import { shapesBox } from '../core/board-model.js';

const HAS_MARK = new RegExp(`[${MARK.supOpen}${MARK.subOpen}]`);
const SMALL = 0.62; // raised/lowered pieces (powers, indices) are this much of the text size

// typeset maths, laid out once per line and per style (kept out of the items so they stay plain JSON)
const BOXES = new WeakMap();
function typeset(owner, src, size, prev = null) {
  const key = `${src}|${size}|${prev || ''}|${JSON.stringify(mathPrefs())}`;
  const c = BOXES.get(owner);
  if (c && c.key === key) return c.box;
  const box = mathBox(src, { size, prev }).box;
  BOXES.set(owner, { key, box });
  return box;
}

/** Width of a line of screen maths at the current font (powers drawn small). */
export function mathWidth(ctx, text, size) {
  if (!HAS_MARK.test(text)) return ctx.measureText(text).width;
  const font = ctx.font;
  let w = 0;
  for (const r of mathRuns(text)) {
    ctx.font = r.kind === 'base' ? font : font.replace(/\d+px/, `${Math.round(size * SMALL)}px`);
    w += ctx.measureText(r.text).width;
  }
  ctx.font = font;
  return w;
}

/**
 * Draws a line of screen maths centred on (x, y), right to left as Arabic is written: a power sits
 * small and raised on the left of its base (س٢), an index small and lowered. `paint(text, x, y)`
 * does the actual stroke/fill at the current font with textAlign 'right'.
 */
export function paintMath(ctx, text, x, y, size, paint) {
  if (!HAS_MARK.test(text)) { ctx.textAlign = 'center'; paint(text, x, y); return; }
  const font = ctx.font;
  const align = ctx.textAlign;
  const total = mathWidth(ctx, text, size);
  let right = x + total / 2;
  ctx.textAlign = 'right';
  ctx.direction = 'rtl';
  for (const r of mathRuns(text)) {
    const small = r.kind !== 'base';
    ctx.font = small ? font.replace(/\d+px/, `${Math.round(size * SMALL)}px`) : font;
    const w = ctx.measureText(r.text).width;
    paint(r.text, right, y + (r.kind === 'sup' ? -size * 0.38 : r.kind === 'sub' ? size * 0.3 : 0));
    right -= w;
  }
  ctx.font = font;
  ctx.textAlign = align;
}

const PEN_COLORS = [
  ['red', '#E63946'], ['blue', '#1D70B8'], ['green', '#2A9D5C'], ['black', '#222222'], ['yellow', '#F4C430'], ['white', '#FFFFFF'],
];

const jitter = (seed) => {
  let s = seed || 1;
  return () => { s = (s * 16807) % 2147483647; return (s / 2147483647) - 0.5; };
};

export class InkLayer {
  /** @param {{onChange?: (on: boolean) => void, parent?: HTMLElement}} [opts] */
  constructor(opts = {}) {
    const parent = opts.parent || document.body;
    this.onChange = opts.onChange || (() => {});
    this.onStroke = opts.onStroke || (() => {}); // 3.33: a finished pen stroke (for «هذا»)
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ink-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    parent.append(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.items = []; // everything drawn: strokes, texts and shapes, for undo and redraw
    // the lesson board moves groups of items (the steps, one drawing): name → {ox, oy, s, dx, dy, hidden}
    this.groups = new Map();
    this.onClear = opts.onClear || null;
    this.pen = false;
    this.color = '#E63946';
    this.width = 5;
    this.tool = 'pen'; // pen | marker | eraser
    this.nextY = 0.18; // where the next written line goes (fraction of the height)
    this.pointer = null;
    this.anim = 0;
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.bindPointer();
  }

  get hasInk() { return this.items.length > 0; }
  /** When something was last written, drawn or changed here (ms since 1970). */
  usedAt = -1e9;

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  /** The mouse position (the overlay sees it even when clicks pass through). */
  setPointer(x, y) { this.pointer = { x, y }; }

  // ------------------------------------------------------------ voice: write and draw

  /** Writes a line in a marker hand; maths keeps its symbols. Animated like real writing. */
  /**
   * Writes on the screen. `at` {x, y}: the top-right corner of the text (Arabic starts on the
   * right), in overlay pixels — the Claude mind places writing exactly there.
   */
  write(text, { color = '#1D70B8', size = 0, at = null, anchor = 'right', raw = '', many = false } = {}) {
    const t = String(text || '').trim().slice(0, 300);
    if (!t) return null;
    const hex = hexOf(color, '#1D70B8');
    const src = String(raw || t).trim().slice(0, 300);
    if (looksTypesettable(src)) return this.writeMath(src, { color: hex, size, at, anchor });
    const fontSize = size || Math.max(36, Math.min(72, Math.round(this.w / (Math.max(8, t.length) * 0.9))));
    let x = this.w / 2;
    let y;
    if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) {
      this.ctx.save();
      this.ctx.font = `700 ${fontSize}px 'Tajawal', 'Segoe UI', sans-serif`;
      const width = mathWidth(this.ctx, t, fontSize);
      this.ctx.restore();
      const cx = anchor === 'center' ? at.x : Math.min(this.w - 4, at.x) - width / 2;
      x = Math.max(width / 2 + 4, Math.min(this.w - width / 2 - 4, cx));
      y = Math.max(fontSize * 0.6, anchor === 'center' ? at.y + fontSize * 0.3 : at.y + fontSize * 0.6);
    } else {
      y = this.nextY * this.h;
      this.nextY = this.nextY + (fontSize * 1.5) / this.h;
      if (this.nextY > 0.8) this.nextY = 0.18;
    }
    const item = { kind: 'text', text: t, x, y, size: fontSize, color: hex, reveal: 0, ...(many ? { many: true } : {}) };
    this.items.push(item);
    this.show();
    this.animate(item);
    return item;
  }

  /** A maths line typeset (stacked fractions, powers, roots), placed like written text. */
  writeMath(src, { color = '#1D70B8', size = 0, at = null, anchor = 'right' } = {}) {
    const fontSize = size || Math.max(40, Math.min(64, Math.round(this.w / 26)));
    const item = { kind: 'math', src, size: fontSize, color, reveal: 0, x: 0, y: 0 };
    const box = typeset(item, src, fontSize);
    let left; let base;
    if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) {
      left = anchor === 'center' ? at.x - box.w / 2 : Math.min(this.w - 4, at.x) - box.w;
      base = anchor === 'center' ? at.y + (box.asc - box.desc) / 2 : at.y + box.asc;
    } else {
      left = this.w / 2 - box.w / 2;
      base = this.nextY * this.h + box.asc * 0.5;
      this.nextY += (box.asc + box.desc + fontSize * 0.5) / this.h;
      if (this.nextY > 0.8) this.nextY = 0.18;
    }
    item.x = Math.max(4, Math.min(this.w - box.w - 4, left));
    item.y = Math.max(box.asc + 4, base);
    this.items.push(item);
    this.show();
    this.animate(item, Math.min(1600, 300 + src.length * 50));
    return item;
  }

  /**
   * Draws shapes in a hand-drawn style. `at`: 'pointer' puts it where the mouse is
   * (a circle «على هذا»), otherwise the middle of the screen.
   */
  draw({ shape = 'circle', color = 'red', count = 1, text = '', at = null, outline = false, box = null, scale = 1 }) {
    const hex = hexOf(color, '#E63946');
    if (box && box.w > 0 && box.h > 0) {
      // A shape exactly in a box the Claude mind chose.
      const item = { kind: 'shape', shape: SHAPES[shape] ? shape : 'circle', x: box.x + box.w / 2, y: box.y + box.h / 2, size: Math.min(box.w, box.h), color: hex, text, outline, seed: Math.floor(Math.random() * 1e6), reveal: 0 };
      this.items.push(item);
      this.animate(item);
      this.show();
      return [item];
    }
    const n = Math.max(1, Math.min(12, count));
    const size = Math.min(220 * scale, (this.w * 0.7) / n, this.h * 0.8);
    const spot = at === 'pointer' ? this.pointer : at && Number.isFinite(at.x) && Number.isFinite(at.y) ? at : null;
    const cy = spot ? spot.y : this.h * 0.5;
    const cx0 = spot ? spot.x : this.w / 2;
    const span = n * size * 1.15;
    const added = [];
    for (let i = 0; i < n; i += 1) {
      const cx = n === 1 ? cx0 : cx0 + span / 2 - (i + 0.5) * size * 1.15; // right to left
      const item = { kind: 'shape', shape: SHAPES[shape] ? shape : 'circle', x: cx, y: cy, size: at === 'pointer' ? 140 * scale : size, color: hex, text, outline: outline || at === 'pointer', seed: Math.floor(Math.random() * 1e6), reveal: 0 };
      this.items.push(item);
      added.push(item);
      this.animate(item);
    }
    this.show();
    return added;
  }

  /**
   * Marks words found on the screen exactly where they are: a hand-drawn oval around them,
   * a line under them, or a highlighter stroke over them. Boxes are in overlay pixels.
   */
  mark(boxes, { mark = 'circle', color = 'red' } = {}) {
    const hex = hexOf(color, '#E63946');
    const added = [];
    for (const b of (boxes || []).slice(0, 8)) {
      if (!(b.w > 0 && b.h > 0)) continue;
      const item = { kind: 'mark', mark, x: b.x, y: b.y, w: b.w, h: b.h, color: hex, seed: Math.floor(Math.random() * 1e6), reveal: 0 };
      this.items.push(item);
      added.push(item);
      this.animate(item);
    }
    if (added.length) this.show();
    return added;
  }

  /**
   * A maths drawing from the Claude mind (core/math-sketch cleanSketch output, overlay
   * pixels): drawn piece by piece, like a teacher at the board.
   */
  sketch(shapes, { color = 'blue' } = {}) {
    if (!Array.isArray(shapes) || !shapes.length) return null;
    const hex = hexOf(color, '#1D70B8');
    const item = { kind: 'sketch', shapes, color: hex, reveal: 0 };
    this.items.push(item);
    this.animate(item, Math.min(2200, 350 + shapes.length * 220));
    this.show();
    return item;
  }

  clear() {
    if (this.items.length) this.gone = this.items.filter((it) => !it.transient);
    this.items = [];
    this.groups.clear();
    this.nextY = 0.18;
    this.onClear?.();
    this.redraw();
    if (!this.pen) this.canvas.classList.remove('on');
  }

  undo() {
    // a passing highlight (the lesson board's current step) is not something to take back
    for (let i = this.items.length - 1; i >= 0; i -= 1) if (!this.items[i].transient) { this.items.splice(i, 1); break; }
    this.redraw();
  }

  /**
   * The box around items as they are really drawn (typeset maths measured, not guessed), as
   * fractions of the screen: what the lesson board uses to keep drawings apart.
   */
  itemsBox(items, pad = 14) {
    const shapes = [];
    const rect = (x, y, w, h) => shapes.push({ type: 'rect', x, y, w, h });
    const textW = (t, size) => { this.ctx.save(); this.ctx.font = `700 ${size}px 'Tajawal', 'Segoe UI', sans-serif`; const w = mathWidth(this.ctx, t, size); this.ctx.restore(); return w; };
    for (const it of items || []) {
      if (!it) continue;
      if (it.kind === 'math') { const b = typeset(it, it.src, it.size); rect(it.x, it.y - b.asc, b.w, b.asc + b.desc); }
      else if (it.kind === 'text') { const w = textW(it.text, it.size); rect(it.x - w / 2, it.y - it.size * 0.85, w, it.size * 1.2); }
      else if (it.kind === 'shape') shapes.push({ type: 'circle', x: it.x, y: it.y, r: it.size / 2 });
      else if (it.kind === 'mark') rect(it.x, it.y, it.w, it.h);
      else if (it.kind === 'stroke') for (const [x, y] of it.points || []) shapes.push({ type: 'point', x, y, size: it.width });
      else if (it.kind === 'sketch') {
        for (const sh of it.shapes || []) {
          if (sh.type === 'math' && sh.expr) {
            const b = typeset(sh, sh.expr, sh.size, sh.prev);
            let left = sh.align === 'eq' && b.anchor !== null ? sh.x - b.anchor : sh.x - b.w / 2;
            left = Math.max(6, Math.min(this.w - b.w - 6, left));
            const base = sh.y + sh.size * 0.3;
            rect(left, base - b.asc, b.w, b.asc + b.desc);
          } else if (sh.type === 'fraction') {
            const b = typeset(sh, `(${sh.top})/(${sh.bottom})`, sh.size);
            const base = sh.y + sh.size * 0.3;
            rect(sh.x - b.w / 2, base - b.asc, b.w, b.asc + b.desc);
          } else if (sh.type === 'text' && sh.text) {
            const size = sh.size || 32; const w = textW(sh.text, size);
            rect(sh.x - w / 2, sh.y - size * 0.75, w, size * 1.2);
          } else {
            shapes.push(sh);
            // vertex letters (أ ب ج) and point names sit outside the lines
            if (sh.labels?.length || sh.label) for (const p of sh.points || (Number.isFinite(sh.x) ? [{ x: sh.x, y: sh.y }] : [])) shapes.push({ type: 'circle', x: p.x ?? p[0], y: p.y ?? p[1], r: 26 });
          }
        }
      }
    }
    return shapesBox(shapes, this.w, this.h, pad);
  }

  /** Where a group of items shows (the lesson board): null puts it back where it was drawn. */
  setGroup(name, t) {
    if (t) this.groups.set(name, t); else this.groups.delete(name);
  }

  show() { this.canvas.classList.add('on'); }

  animate(item, ms = 0) {
    const start = performance.now();
    const dur = ms || (item.kind === 'text' ? Math.min(1600, 300 + item.text.length * 60) : 700);
    const step = (t) => {
      item.reveal = Math.min(1, (t - start) / dur);
      this.redraw();
      if (item.reveal < 1 && this.items.includes(item)) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ------------------------------------------------------------ pen mode (the teacher draws)

  setPen(on) {
    this.pen = Boolean(on);
    this.canvas.classList.toggle('pen', this.pen);
    this.canvas.classList.toggle('fx-ui', this.pen);
    if (this.pen) { this.show(); this.toolbar(); } else { this.bar?.remove(); this.bar = null; if (!this.items.length) this.canvas.classList.remove('on'); }
    this.onChange(this.pen);
  }

  /** «لون القلم أزرق», «قلم عريض»: the pen changes by voice; the toolbar shows the choice. */
  setStyle({ color, width } = {}) {
    const hex = hexOf(color);
    if (hex) { this.color = hex; this.tool = 'pen'; if (this.width > 12) this.width = 5; }
    if (width) this.width = Math.max(2, Math.min(40, width));
    if (this.bar) { this.bar.remove(); this.bar = null; if (this.pen) this.toolbar(); }
  }

  toolbar() {
    if (this.bar) return;
    const bar = document.createElement('div');
    bar.className = 'fx-ui ink-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'قلم الشاشة');
    const btn = (label, title, fn, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ink-btn ${cls}`;
      b.textContent = label;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.addEventListener('click', fn);
      bar.append(b);
      return b;
    };
    const pick = (b) => { for (const x of bar.querySelectorAll('.ink-btn.sel')) x.classList.remove('sel'); b.classList.add('sel'); };
    const colors = PEN_COLORS.some(([, hex]) => hex.toUpperCase() === this.color.toUpperCase())
      ? PEN_COLORS : [...PEN_COLORS, ['', this.color]]; // a colour asked by voice gets its own swatch
    for (const [name, hex] of colors) {
      const b = btn('', name || 'اللون المختار', () => { this.color = hex; this.tool = 'pen'; this.width = 5; pick(b); }, 'swatch');
      b.style.setProperty('--c', hex);
      if (this.tool === 'pen' && hex.toUpperCase() === this.color.toUpperCase()) b.classList.add('sel');
    }
    const marker = btn('🖍', 'قلم تظليل', () => { this.tool = 'marker'; this.width = 26; pick(marker); });
    const eraser = btn('🧽', 'ممحاة', () => { this.tool = 'eraser'; this.width = 34; pick(eraser); });
    btn('↶', 'تراجع', () => this.undo());
    btn('🗑', 'امسح الكل', () => this.clear());
    btn('✕', 'وقف القلم', () => this.setPen(false), 'close');
    document.body.append(bar);
    this.bar = bar;
  }

  bindPointer() {
    let stroke = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.pen) return;
      this.canvas.setPointerCapture(e.pointerId);
      stroke = { kind: 'stroke', tool: this.tool, color: this.color, width: this.width, points: [[e.clientX, e.clientY]] };
      this.items.push(stroke);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      this.setPointer(e.clientX, e.clientY);
      if (!stroke) return;
      stroke.points.push([e.clientX, e.clientY]);
      this.redraw();
    });
    const end = () => { if (stroke?.tool !== 'eraser' && stroke?.points?.length > 3) { try { this.onStroke(stroke.points); } catch { /* only a hint */ } } stroke = null; };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  // ------------------------------------------------------------ drawing

  redraw() {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.w, this.h);
    for (const it of this.items) {
      const g = it.group ? this.groups.get(it.group) : null;
      if (g?.hidden) continue;
      if (g) { ctx.save(); ctx.translate(g.ox + g.dx, g.oy + g.dy); ctx.scale(g.s, g.s); ctx.translate(-g.ox, -g.oy); }
      if (it.kind === 'stroke') this.drawStroke(it);
      else if (it.kind === 'text') this.drawText(it);
      else if (it.kind === 'shape') this.drawShape(it);
      else if (it.kind === 'mark') this.drawMark(it);
      else if (it.kind === 'sketch') this.drawSketch(it);
      else if (it.kind === 'math') drawCanvas(this.ctx, typeset(it, it.src, it.size), it.x, it.y, { color: it.color, reveal: it.reveal });
      if (g) ctx.restore();
    }
  }

  drawSketch(item) {
    const { ctx } = this;
    const n = item.shapes.length;
    const shown = item.reveal * n;
    const colorOf = (sh) => (item.own ? item.color : hexOf(sh.color, item.color)); // own: he asked for one colour for all of it
    const font = (size) => `700 ${Math.round(size)}px 'Tajawal', 'Segoe UI', 'Cambria Math', sans-serif`;
    const label = (text, x, y, size, color) => {
      if (!text) return;
      ctx.save();
      ctx.font = font(size);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, size / 7);
      ctx.strokeStyle = edgeFor(color);
      ctx.fillStyle = color;
      ctx.lineJoin = 'round';
      paintMath(ctx, text, x, y, size, (tt, xx, yy) => { ctx.strokeText(tt, xx, yy); ctx.fillText(tt, xx, yy); });
      ctx.restore();
    };
    const arrowHead = (x1, y1, x2, y2, w) => {
      const a = Math.atan2(y2 - y1, x2 - x1); const l = Math.max(10, w * 4);
      ctx.beginPath();
      ctx.moveTo(x2, y2); ctx.lineTo(x2 - l * Math.cos(a - 0.45), y2 - l * Math.sin(a - 0.45));
      ctx.moveTo(x2, y2); ctx.lineTo(x2 - l * Math.cos(a + 0.45), y2 - l * Math.sin(a + 0.45));
      ctx.stroke();
    };
    for (let i = 0; i < n; i += 1) {
      if (i >= shown) break;
      const part = Math.min(1, shown - i); // the piece being drawn now
      const sh = item.shapes[i];
      const color = colorOf(sh);
      const w = sh.width || 4;
      ctx.save();
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (sh.dashed) ctx.setLineDash([w * 3, w * 2.5]);
      switch (sh.type) {
        case 'point':
          ctx.beginPath(); ctx.arc(sh.x, sh.y, Math.max(4, sh.size / 2) * part, 0, Math.PI * 2); ctx.fill();
          label(sh.label, sh.x + 16, sh.y - 18, 26, color);
          break;
        case 'line': {
          const x2 = sh.x1 + (sh.x2 - sh.x1) * part; const y2 = sh.y1 + (sh.y2 - sh.y1) * part;
          ctx.beginPath(); ctx.moveTo(sh.x1, sh.y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.setLineDash([]);
          if (part === 1 && (sh.arrow === 'end' || sh.arrow === 'both')) arrowHead(sh.x1, sh.y1, sh.x2, sh.y2, w);
          if (part === 1 && (sh.arrow === 'start' || sh.arrow === 'both')) arrowHead(sh.x2, sh.y2, sh.x1, sh.y1, w);
          if (part === 1) label(sh.label, (sh.x1 + sh.x2) / 2, (sh.y1 + sh.y2) / 2 - 20, 24, color);
          break;
        }
        case 'circle':
          ctx.beginPath(); ctx.arc(sh.x, sh.y, sh.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part); ctx.stroke();
          if (part === 1) label(sh.label, sh.x, sh.y - sh.r - 20, 24, color);
          break;
        case 'rect':
          ctx.globalAlpha = part; ctx.strokeRect(sh.x, sh.y, sh.w, sh.h);
          break;
        case 'polygon': case 'curve': {
          const pts = sh.points; const segs = sh.closed ? pts.length : pts.length - 1;
          const upto = segs * part;
          ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
          if (sh.type === 'curve' && pts.length > 2) {
            for (let k = 1; k < pts.length && k <= upto + 1; k += 1) {
              const pm = pts[k - 1]; const pk = pts[k];
              ctx.quadraticCurveTo(pm.x, pm.y, (pm.x + pk.x) / 2, (pm.y + pk.y) / 2);
            }
          } else {
            for (let k = 1; k <= segs && k <= Math.ceil(upto); k += 1) {
              const a = pts[k - 1]; const b = pts[k % pts.length]; const f = Math.min(1, upto - (k - 1));
              ctx.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
            }
          }
          ctx.stroke();
          if (part === 1) {
            const cx = pts.reduce((t, p) => t + p.x, 0) / pts.length; const cy = pts.reduce((t, p) => t + p.y, 0) / pts.length;
            sh.labels.forEach((l, k) => {
              const p = pts[k]; const dx = p.x - cx; const dy = p.y - cy; const d = Math.hypot(dx, dy) || 1;
              label(l, p.x + (dx / d) * 22, p.y + (dy / d) * 22, 26, color);
            });
          }
          break;
        }
        case 'angle': {
          const a1 = (-sh.from * Math.PI) / 180; const a2 = (-sh.to * Math.PI) / 180;
          if (sh.right) {
            const s = sh.r * 0.6; const u = { x: Math.cos(a1), y: Math.sin(a1) }; const v = { x: Math.cos(a2), y: Math.sin(a2) };
            ctx.beginPath(); ctx.moveTo(sh.x + u.x * s, sh.y + u.y * s); ctx.lineTo(sh.x + (u.x + v.x) * s, sh.y + (u.y + v.y) * s); ctx.lineTo(sh.x + v.x * s, sh.y + v.y * s); ctx.stroke();
          } else {
            ctx.beginPath(); ctx.arc(sh.x, sh.y, sh.r, a1, a1 + (a2 - a1) * part, a2 < a1); ctx.stroke();
          }
          if (part === 1) { const m = (a1 + a2) / 2; label(sh.label, sh.x + Math.cos(m) * (sh.r + 22), sh.y + Math.sin(m) * (sh.r + 22), 24, color); }
          break;
        }
        case 'text':
          ctx.globalAlpha = part; label(sh.text, sh.x, sh.y, sh.size, color);
          break;
        case 'fraction': {
          // a stacked fraction is typeset like any other maths (its parts may hold powers or roots)
          ctx.globalAlpha = part;
          const box = typeset(sh, `(${sh.top})/(${sh.bottom})`, sh.size);
          drawCanvas(ctx, box, sh.x - box.w / 2, sh.y + sh.size * 0.3, { color });
          break;
        }
        case 'math': {
          // a typeset line; in a deck of steps every «=» sits on sh.x and the changed part is coloured
          const box = typeset(sh, sh.expr, sh.size, sh.prev);
          let left = sh.align === 'eq' && box.anchor !== null ? sh.x - box.anchor : sh.x - box.w / 2;
          left = Math.max(6, Math.min(this.w - box.w - 6, left));
          drawCanvas(ctx, box, left, sh.y + sh.size * 0.3, { color, reveal: part });
          break;
        }
        case 'axes': {
          ctx.lineWidth = 3; ctx.globalAlpha = part;
          ctx.beginPath(); ctx.moveTo(sh.x - sh.left, sh.y); ctx.lineTo(sh.x + sh.right, sh.y); ctx.moveTo(sh.x, sh.y + sh.down); ctx.lineTo(sh.x, sh.y - sh.up); ctx.stroke();
          arrowHead(sh.x - sh.left, sh.y, sh.x + sh.right, sh.y, 3); arrowHead(sh.x, sh.y + sh.down, sh.x, sh.y - sh.up, 3);
          ctx.lineWidth = 2;
          for (let k = -Math.floor(sh.left / sh.step); k <= Math.floor(sh.right / sh.step); k += 1) {
            if (!k) continue; const x = sh.x + k * sh.step;
            ctx.beginPath(); ctx.moveTo(x, sh.y - 6); ctx.lineTo(x, sh.y + 6); ctx.stroke();
            if (sh.labels) label(tickText(k, sh.digits), x, sh.y + 20, 16, color);
          }
          for (let k = -Math.floor(sh.down / sh.step); k <= Math.floor(sh.up / sh.step); k += 1) {
            if (!k) continue; const y = sh.y - k * sh.step;
            ctx.beginPath(); ctx.moveTo(sh.x - 6, y); ctx.lineTo(sh.x + 6, y); ctx.stroke();
            if (sh.labels) label(tickText(k, sh.digits), sh.x - 20, y, 16, color);
          }
          const ar = sh.digits === 'arabic';
          label(ar ? 'س' : 'x', sh.x + sh.right - 6, sh.y - 18, 20, color); label(ar ? 'ص' : 'y', sh.x + 30, sh.y - sh.up + 2, 20, color);
          break;
        }
        case 'numberline': {
          ctx.globalAlpha = part; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(sh.x1, sh.y); ctx.lineTo(sh.x2, sh.y); ctx.stroke();
          arrowHead(sh.x1, sh.y, sh.x2, sh.y, 3); arrowHead(sh.x2, sh.y, sh.x1, sh.y, 3);
          const count = Math.round((sh.to - sh.from) / sh.step);
          const px = (v) => sh.x1 + 18 + ((v - sh.from) / (sh.to - sh.from)) * (sh.x2 - sh.x1 - 36);
          ctx.lineWidth = 2;
          for (let k = 0; k <= count; k += 1) {
            const v = sh.from + k * sh.step; const x = px(v);
            ctx.beginPath(); ctx.moveTo(x, sh.y - 8); ctx.lineTo(x, sh.y + 8); ctx.stroke();
            label(tickText(v, sh.digits), x, sh.y + 24, 17, color);
          }
          for (const m of sh.marks) { ctx.beginPath(); ctx.arc(px(m), sh.y, 7, 0, Math.PI * 2); ctx.fill(); }
          if (sh.ray) {
            const x0 = px(Math.max(sh.from, Math.min(sh.to, sh.ray.at)));
            const xe = sh.ray.dir === 'right' ? sh.x2 - 6 : sh.x1 + 6;
            ctx.save(); ctx.strokeStyle = '#C0392B'; ctx.fillStyle = '#C0392B'; ctx.lineWidth = 7; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x0, sh.y - 14); ctx.lineTo(x0 + (xe - x0) * part, sh.y - 14); ctx.stroke();
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(x0, sh.y - 14, 9, 0, Math.PI * 2);
            if (sh.ray.closed) ctx.fill(); else { ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); }
            ctx.restore();
          }
          break;
        }
        case 'check': {
          const s = sh.size; ctx.lineWidth = Math.max(5, s / 7);
          const pts = [[sh.x - s * 0.45, sh.y], [sh.x - s * 0.1, sh.y + s * 0.35], [sh.x + s * 0.5, sh.y - s * 0.4]];
          ctx.beginPath(); ctx.moveTo(...pts[0]);
          if (part > 0.4) ctx.lineTo(...pts[1]); else ctx.lineTo(pts[0][0] + (pts[1][0] - pts[0][0]) * part / 0.4, pts[0][1] + (pts[1][1] - pts[0][1]) * part / 0.4);
          if (part > 0.4) { const f = (part - 0.4) / 0.6; ctx.lineTo(pts[1][0] + (pts[2][0] - pts[1][0]) * f, pts[1][1] + (pts[2][1] - pts[1][1]) * f); }
          ctx.stroke();
          break;
        }
        case 'cross': {
          const s = sh.size * 0.4; ctx.lineWidth = Math.max(5, sh.size / 7);
          ctx.beginPath(); ctx.moveTo(sh.x - s, sh.y - s); ctx.lineTo(sh.x - s + 2 * s * Math.min(1, part * 2), sh.y - s + 2 * s * Math.min(1, part * 2));
          if (part > 0.5) { const f = (part - 0.5) * 2; ctx.moveTo(sh.x + s, sh.y - s); ctx.lineTo(sh.x + s - 2 * s * f, sh.y - s + 2 * s * f); }
          ctx.stroke();
          break;
        }
        default: break;
      }
      ctx.restore();
    }
  }

  drawMark(m) {
    const { ctx } = this;
    const rnd = jitter(m.seed);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (m.mark === 'highlight') {
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = m.color;
      const pad = Math.max(3, m.h * 0.15);
      ctx.fillRect(m.x + m.w + pad - (m.w + pad * 2) * m.reveal, m.y - pad, (m.w + pad * 2) * m.reveal, m.h + pad * 2); // right to left
    } else if (m.mark === 'underline') {
      ctx.strokeStyle = m.color;
      ctx.lineWidth = Math.max(3, m.h * 0.14);
      const y = m.y + m.h + Math.max(3, m.h * 0.2);
      const x0 = m.x + m.w + 4; const x1 = x0 - (m.w + 8) * m.reveal;
      ctx.beginPath();
      ctx.moveTo(x0, y + rnd() * 2);
      ctx.quadraticCurveTo((x0 + x1) / 2, y + 3 + rnd() * 2, x1, y + rnd() * 2);
      this.strokeSeen(ctx.lineWidth, m.color);
    } else if (m.mark === 'strike') {
      ctx.strokeStyle = m.color; ctx.lineWidth = Math.max(3, m.h * 0.14);
      const x0 = m.x + m.w + 6; const y = m.y + m.h / 2;
      ctx.beginPath(); ctx.moveTo(x0, y + rnd() * 2); ctx.lineTo(x0 - (m.w + 12) * m.reveal, y + rnd() * 2);
      this.strokeSeen(ctx.lineWidth, m.color);
    } else if (m.mark === 'box') {
      const p = Math.max(6, m.h * 0.3); ctx.strokeStyle = m.color; ctx.lineWidth = Math.max(3, Math.min(7, m.h * 0.13));
      const c = [[m.x + m.w + p, m.y - p], [m.x - p, m.y - p], [m.x - p, m.y + m.h + p], [m.x + m.w + p, m.y + m.h + p], [m.x + m.w + p, m.y - p]];
      ctx.beginPath(); ctx.moveTo(...c[0]); const k = m.reveal * 4;
      for (let i = 1; i <= 4 && k > i - 1; i += 1) { const t = Math.min(1, k - i + 1); ctx.lineTo(c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t); }
      this.strokeSeen(ctx.lineWidth, m.color);
    } else if (m.mark === 'cross') {
      const h = Math.max(22, m.h * 0.95); const x = m.x - h * 1.5 > 4 ? m.x - h * 1.4 : m.x + m.w + h * 0.4; const y = m.y + m.h / 2 - h / 2; const k = m.reveal * 2;
      ctx.strokeStyle = m.color; ctx.lineWidth = Math.max(4, h * 0.16); ctx.beginPath();
      ctx.moveTo(x + h, y); ctx.lineTo(x + h - h * Math.min(1, k), y + h * Math.min(1, k)); if (k > 1) { ctx.moveTo(x, y); ctx.lineTo(x + h * (k - 1), y + h * (k - 1)); }
      this.strokeSeen(ctx.lineWidth, m.color);
    } else if (m.mark === 'tick') {
      // a tick in the margin after the words (they end on the left), or before them when there is no room
      const h = Math.max(26, m.h * 1.1); const left = m.x - h * 1.5 > 4; const x = left ? m.x - h * 1.4 : m.x + m.w + h * 0.4; const y = m.y + m.h / 2 - h / 2;
      const p = [[x, y + h * 0.55], [x + h * 0.38, y + h * 0.95], [x + h, y]]; const k = m.reveal * 2;
      ctx.strokeStyle = m.color; ctx.lineWidth = Math.max(4, h * 0.16); ctx.beginPath(); ctx.moveTo(...p[0]);
      ctx.lineTo(p[0][0] + (p[1][0] - p[0][0]) * Math.min(1, k), p[0][1] + (p[1][1] - p[0][1]) * Math.min(1, k));
      if (k > 1) ctx.lineTo(p[1][0] + (p[2][0] - p[1][0]) * (k - 1), p[1][1] + (p[2][1] - p[1][1]) * (k - 1));
      this.strokeSeen(ctx.lineWidth, m.color);
    } else {
      // An oval a little bigger than the words, drawn in one go like a teacher's pen.
      ctx.strokeStyle = m.color;
      ctx.lineWidth = Math.max(3, Math.min(7, m.h * 0.13));
      const cx = m.x + m.w / 2; const cy = m.y + m.h / 2;
      const rx = m.w / 2 + Math.max(10, m.h * 0.45); const ry = m.h / 2 + Math.max(8, m.h * 0.4);
      const steps = 48; const total = Math.max(2, Math.round((steps + 6) * m.reveal));
      ctx.beginPath();
      for (let i = 0; i < total; i += 1) {
        const a = -Math.PI / 2 + (i / steps) * Math.PI * 2;
        const wob = 1 + rnd() * 0.04;
        const x = cx + Math.cos(a) * rx * wob; const y = cy + Math.sin(a) * ry * wob;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      this.strokeSeen(ctx.lineWidth, m.color);
    }
    ctx.restore();
  }

  drawStroke(s) {
    const { ctx } = this;
    if (s.points.length < 1) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = s.width;
    if (s.tool === 'eraser') ctx.globalCompositeOperation = 'destination-out';
    else if (s.tool === 'marker') { ctx.globalAlpha = 0.35; ctx.strokeStyle = s.color; }
    else ctx.strokeStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(s.points[0][0], s.points[0][1]);
    for (let i = 1; i < s.points.length; i += 1) {
      const [x0, y0] = s.points[i - 1];
      const [x1, y1] = s.points[i];
      ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    if (s.points.length === 1) ctx.lineTo(s.points[0][0] + 0.1, s.points[0][1]);
    ctx.stroke();
    ctx.restore();
  }

  drawText(t) {
    const { ctx } = this;
    ctx.save();
    ctx.font = `700 ${t.size}px 'Tajawal', 'Segoe UI', sans-serif`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = mathWidth(ctx, t.text, t.size);
    // Revealed from the right, the way Arabic is written.
    ctx.beginPath();
    ctx.rect(t.x + width / 2 + 10 - (width + 20) * t.reveal, t.y - t.size, (width + 20) * t.reveal, t.size * 2);
    ctx.clip();
    ctx.lineWidth = Math.max(6, t.size / 7);
    ctx.strokeStyle = edgeFor(t.color);
    ctx.lineJoin = 'round';
    ctx.fillStyle = t.color;
    if (t.many) this.paintWords(t, width);
    else paintMath(ctx, t.text, t.x, t.y, t.size, (tt, xx, yy) => { ctx.strokeText(tt, xx, yy); ctx.fillText(tt, xx, yy); });
    ctx.restore();
  }

  /** 5.18 «كل كلمة بلون»: each word in the next colour (one long word: each word is all there is, so its own). */
  paintWords(t, width) {
    const { ctx } = this;
    const words = t.text.split(/\s+/).filter(Boolean);
    const rtl = /\p{Script=Arabic}/u.test(t.text);
    const gap = words.length > 1 ? (width - words.reduce((n, w) => n + ctx.measureText(w).width, 0)) / (words.length - 1) : 0;
    let at = rtl ? t.x + width / 2 : t.x - width / 2;
    ctx.textAlign = 'center';
    words.forEach((w, i) => {
      const ww = ctx.measureText(w).width; const hex = RAINBOW[i % RAINBOW.length];
      const x = rtl ? at - ww / 2 : at + ww / 2;
      ctx.strokeStyle = edgeFor(hex); ctx.fillStyle = hex;
      ctx.strokeText(w, x, t.y); ctx.fillText(w, x, t.y);
      at += (rtl ? -1 : 1) * (ww + gap);
    });
  }

  /** A pale line (yellow, beige, white…) gets a thin dark edge, so it shows on a white page too. */
  strokeSeen(width, color) {
    const { ctx } = this;
    if (brightness(color) > 0.5) { ctx.save(); ctx.lineWidth = width + 2.5; ctx.strokeStyle = 'rgba(24,28,36,0.55)'; ctx.stroke(); ctx.restore(); }
    ctx.stroke();
  }

  // ------------------------------------------------------------ 5.18: changing what is there

  /**
   * The things one order put on the screen belong together («خلها حمرا» changes all of them).
   * @param {boolean} [more] the mind's lines come one by one: soon after each other they are one thing
   */
  bind(items, more = false) {
    const t = performance.now();
    if (!(more && this.boundMore && t - this.boundAt < 4000)) this.batch = (this.batch || 0) + 1;
    this.boundAt = t; this.boundMore = more; this.usedAt = Date.now();
    for (const it of items || []) if (it) it.batch = this.batch;
  }

  /**
   * What he is talking about: 'all', 'last' (what the last order wrote or drew), 'text', 'shape', 'mark',
   * 'stroke' (the last of that kind), or '#RRGGBB' (everything in about that colour).
   */
  pick(which = 'last') {
    const list = this.items.filter((it) => !it.transient && it.tool !== 'eraser');
    if (which === 'all') return list;
    if (which[0] === '#') return list.filter((it) => it.color && !it.many && sameFamily(it.color, which));
    // «الدايرة اللي رسمتها»: the last circle, whatever came after it
    if (list.some((it) => it.kind === 'shape' && it.shape === which)) { const s = list.filter((it) => it.kind === 'shape' && it.shape === which).at(-1); return list.filter((it) => it === s || (s.batch && it.batch === s.batch)); }
    if (which === 'first') { const f = list[0]; return f ? list.filter((it) => it === f || (f.batch && it.batch === f.batch) || (f.group && it.group === f.group)) : []; }
    const kinds = { text: ['text', 'math'], shape: ['shape', 'sketch'], mark: ['mark'], stroke: ['stroke'] }[which];
    const last = (kinds ? list.filter((it) => kinds.includes(it.kind)) : list).at(-1);
    if (!last) return [];
    return list.filter((it) => it === last || (last.batch && it.batch === last.batch) || (last.group && it.group === last.group));
  }

  /** @param {string|((hex: string) => string)|null} color null: a colour for each word @returns {number} how many changed */
  recolor(which, color) {
    const items = this.pick(which);
    for (const it of items) {
      if (color === null) { if (it.kind === 'text') it.many = true; continue; }
      const hex = typeof color === 'function' ? color(it.color) : hexOf(color);
      if (!hex) continue;
      it.color = hex; delete it.many;
      if (it.kind === 'sketch') it.own = true; // the whole drawing, whatever its parts were
    }
    this.redraw();
    return items.length;
  }

  /** «كبرها»، «صغرها»: around their own middle, never out of the screen. */
  resizeItems(which, factor) {
    const items = this.pick(which).filter((it) => ['text', 'math', 'shape', 'mark'].includes(it.kind));
    if (!items.length) return 0;
    const box = this.boxOf(items); const cx = box.x + box.w / 2; const cy = box.y + box.h / 2;
    const f = Math.max(0.3, Math.min(factor, (this.w - 16) / box.w, (this.h - 16) / box.h));
    for (const it of items) {
      it.x = cx + (it.x - cx) * f; it.y = cy + (it.y - cy) * f;
      if (it.size) it.size = Math.max(10, it.size * f);
      if (it.w) { it.w *= f; it.h *= f; }
    }
    this.keepIn(items); this.redraw();
    return items.length;
  }

  /** «حطها فوق»، «نزلها شوي»: to a side of the screen, or a step that way. */
  moveItems(which, dir, step = false) {
    const items = this.pick(which);
    if (!items.length) return 0;
    const b = this.boxOf(items); const m = 24;
    let dx = 0; let dy = 0;
    if (step) { dx = /right/.test(dir) ? this.w * 0.12 : /left/.test(dir) ? -this.w * 0.12 : 0; dy = /bottom/.test(dir) ? this.h * 0.12 : /top/.test(dir) ? -this.h * 0.12 : 0; } else if (typeof dir === 'object') { dx = dir.x - (b.x + b.w / 2); dy = dir.y - (b.y + b.h / 2); } else {
      if (/right/.test(dir)) dx = this.w - m - (b.x + b.w); else if (/left/.test(dir)) dx = m - b.x; else if (dir === 'center') dx = this.w / 2 - (b.x + b.w / 2);
      if (/top/.test(dir)) dy = m - b.y; else if (/bottom/.test(dir)) dy = this.h - m - (b.y + b.h); else if (dir === 'center') dy = this.h / 2 - (b.y + b.h / 2);
    }
    for (const it of items) shift(it, dx, dy);
    this.keepIn(items); this.redraw();
    return items.length;
  }

  /** @returns {number} how many went */
  erase(which) {
    const gone = new Set(this.pick(which));
    if (gone.size) this.gone = [...gone];
    this.items = this.items.filter((it) => !gone.has(it));
    this.redraw();
    if (!this.items.length && !this.pen) this.canvas.classList.remove('on');
    return gone.size;
  }

  /** «رجع اللي مسحته»: what the last «امسح» took. @returns {number} */
  bringBack() {
    const back = (this.gone || []).filter((it) => !this.items.includes(it));
    this.gone = null; this.items.push(...back);
    if (back.length) { this.show(); this.redraw(); }
    return back.length;
  }

  /** The place items take, in overlay pixels. */
  boxOf(items) {
    const f = this.itemsBox(items, 0);
    return f ? { x: f.x * this.w, y: f.y * this.h, w: Math.max(1, f.w * this.w), h: Math.max(1, f.h * this.h) } : { x: 0, y: 0, w: this.w, h: this.h };
  }

  keepIn(items) {
    const b = this.boxOf(items);
    const dx = b.x < 4 ? 4 - b.x : b.x + b.w > this.w - 4 ? this.w - 4 - (b.x + b.w) : 0;
    const dy = b.y < 4 ? 4 - b.y : b.y + b.h > this.h - 4 ? this.h - 4 - (b.y + b.h) : 0;
    if (dx || dy) for (const it of items) shift(it, dx, dy);
  }

  drawShape(s) {
    const { ctx } = this;
    const r = s.size / 2;
    const rnd = jitter(s.seed);
    ctx.save();
    ctx.lineWidth = Math.max(4, s.size / 30);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.outline ? 'transparent' : `${s.color}33`;
    const pts = shapePoints(s.shape, s.x, s.y, r);
    const total = Math.max(2, Math.round(pts.length * s.reveal));
    ctx.beginPath();
    for (let i = 0; i < total; i += 1) {
      const [x, y] = pts[i];
      const wob = s.size * 0.012;
      if (i === 0) ctx.moveTo(x + rnd() * wob, y + rnd() * wob);
      else ctx.lineTo(x + rnd() * wob, y + rnd() * wob);
    }
    if (s.reveal >= 1 && !SHAPES[s.shape]?.line && s.shape !== 'arrow') ctx.closePath();
    if (s.reveal >= 1 && !s.outline && !SHAPES[s.shape]?.line) ctx.fill();
    this.strokeSeen(ctx.lineWidth, s.color);
    if (s.text && s.reveal >= 1) {
      ctx.font = `700 ${Math.max(18, r / 3)}px 'Tajawal', 'Segoe UI', sans-serif`;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#222';
      ctx.fillText(s.text, s.x, s.y);
    }
    ctx.restore();
  }
}

/** Moves one thing on the screen (a pen stroke and a drawing are made of points). */
function shift(it, dx, dy) {
  if (Number.isFinite(it.x)) { it.x += dx; it.y += dy; }
  if (it.kind === 'stroke') it.points = it.points.map(([x, y]) => [x + dx, y + dy]);
  if (it.kind === 'sketch') for (const s of it.shapes) {
    for (const k of ['x', 'x1', 'x2']) if (Number.isFinite(s[k])) s[k] += dx;
    for (const k of ['y', 'y1', 'y2']) if (Number.isFinite(s[k])) s[k] += dy;
    if (Array.isArray(s.points)) s.points = s.points.map((p) => (Array.isArray(p) ? [p[0] + dx, p[1] + dy] : { ...p, x: p.x + dx, y: p.y + dy }));
  }
}

/** The outline of a shape as points (in drawing order, so it can be revealed stroke by stroke). */
export function shapePoints(shape, cx, cy, r) {
  const pts = [];
  const poly = (n, rot = -Math.PI / 2, rx = r, ry = r) => { for (let i = 0; i <= n; i += 1) { const a = rot + (i / n) * Math.PI * 2; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } };
  switch (shape) {
    case 'square': case 'rectangle': case 'rounded': {
      const w = shape === 'square' ? r : r * 1.4;
      const h = shape === 'square' ? r : r * 0.85;
      const c = [[cx - w, cy - h], [cx + w, cy - h], [cx + w, cy + h], [cx - w, cy + h], [cx - w, cy - h]];
      for (let i = 0; i < 4; i += 1) for (let k = 0; k <= 10; k += 1) pts.push([c[i][0] + ((c[i + 1][0] - c[i][0]) * k) / 10, c[i][1] + ((c[i + 1][1] - c[i][1]) * k) / 10]);
      break;
    }
    case 'triangle': poly(3); break;
    case 'pentagon': poly(5); break;
    case 'hexagon': poly(6, 0); break;
    case 'diamond': poly(4, -Math.PI / 2, r * 0.75, r); break;
    case 'star':
      for (let i = 0; i <= 10; i += 1) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2; const rr = i % 2 ? r * 0.42 : r; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
      break;
    case 'heart':
      for (let i = 0; i <= 60; i += 1) { const t = (i / 60) * Math.PI * 2; pts.push([cx + r * 0.06 * 16 * Math.sin(t) ** 3, cy - r * 0.06 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); }
      break;
    case 'line': case 'arrow': case 'left_arrow': case 'up_arrow': case 'down_arrow': {
      const dir = { arrow: [1, 0], left_arrow: [-1, 0], up_arrow: [0, -1], down_arrow: [0, 1], line: [1, 0] }[shape];
      const x0 = cx - dir[0] * r; const y0 = cy - dir[1] * r; const x1 = cx + dir[0] * r; const y1 = cy + dir[1] * r;
      for (let k = 0; k <= 20; k += 1) pts.push([x0 + ((x1 - x0) * k) / 20, y0 + ((y1 - y0) * k) / 20]);
      if (shape !== 'line') {
        const back = [-dir[0] * r * 0.3, -dir[1] * r * 0.3];
        const side = [-dir[1] * r * 0.22, dir[0] * r * 0.22];
        pts.push([x1 + back[0] + side[0], y1 + back[1] + side[1]], [x1, y1], [x1 + back[0] - side[0], y1 + back[1] - side[1]]);
      }
      break;
    }
    default: poly(48, -Math.PI / 2, shape === 'circle' || shape === 'smiley' || shape === 'sun' ? r : r * 1.15, r); // circle, cloud...: an ellipse
  }
  return pts;
}
