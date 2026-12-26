// 3.20 The explanation drawn ON the textbook page or slide itself: a transparent layer over the
// whole screen (clicks pass through) where each planned step (core/on-screen-plan.js) is drawn
// like a pen — a hand-drawn circle, a wavy underline, a marker highlight, a curved arrow, a step
// number, a small note in the margin — while Khalfoun walks to it, points and says its line.
// Drawing is CSS animation on SVG/HTML only: nothing runs between steps or when it is done.

import { planOnScreen } from '../core/on-screen-plan.js';

const SVG = 'http://www.w3.org/2000/svg';
const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
const AR = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export class OnScreen {
  /**
   * @param {{parent?: HTMLElement, pointAt?: (rect: object, op: object) => void, say?: (text: string) => void,
   *   keepClear?: () => Array<object>, calm?: () => boolean, rewrite?: (s: string) => string, onDrawn?: (rect: object) => void, note?: Function,
   *   speaking?: () => boolean}} d speaking: his voice is still saying something (the next step waits for it)
   */
  constructor(d = {}) {
    this.d = d;
    this.parent = d.parent || document.body;
    this.root = null;
    this.ops = [];
    this.i = -1;
    this.timer = null;
    this.fadeTimer = null;
  }

  get open() { return Boolean(this.root); }
  /** An explanation that is not over yet: more steps to come, or its last sentence still being said (never marks alone). */
  get running() { return this.open && !this.quiet && (this.i < this.ops.length - 1 || Boolean(this.ops[this.i]?.say && (this.paused || this.d.speaking?.()))); }

  /** Plans and plays the steps. Returns { ok, drawn, missing, labels }. */
  show({ steps, state, keep = 90, quiet = false } = {}) {
    const view = { w: window.innerWidth, h: window.innerHeight };
    const keepClear = (this.d.keepClear?.() || []).filter(Boolean).map((r) => ({ x: r.left ?? r.x, y: r.top ?? r.y, w: r.width ?? r.w, h: r.height ?? r.h }));
    const plan = planOnScreen(steps, state, { field: 'ob', view, keepClear, rewrite: this.d.rewrite, safe: this.d.safeColors?.() !== false });
    if (!plan.ops.length) return { ok: false, error: 'ما لقيت العناصر في الشاشة', missing: plan.missing };
    this.clear();
    const root = el('div', `onscreen-layer${this.d.calm?.() ? ' calm' : ''}`);
    root.setAttribute('aria-hidden', 'true');
    const svg = svgEl('svg', { class: 'onscreen-svg', width: view.w, height: view.h, viewBox: `0 0 ${view.w} ${view.h}` });
    const defs = svgEl('defs');
    const f = svgEl('filter', { id: 'os-rough', x: '-5%', y: '-5%', width: '110%', height: '110%' });
    f.append(svgEl('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.035', numOctaves: '2', seed: '3', result: 'n' }), svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: '2.4' }));
    defs.append(f);
    svg.append(defs);
    root.append(svg);
    this.parent.append(root);
    this.root = root; this.svg = svg; this.ops = plan.ops; this.i = -1; this.keep = keep; this.quiet = quiet;
    this.next();
    return { ok: true, drawn: plan.ops.length, missing: plan.missing, labels: plan.ops.map((o) => o.label) };
  }

  /** The next step (also used by «كمل»). */
  next() {
    clearTimeout(this.timer); this.paused = false;
    if (!this.root || this.i >= this.ops.length - 1) return false;
    this.i += 1;
    const op = this.ops[this.i];
    for (const old of this.root.querySelectorAll('.os-now')) old.classList.remove('os-now');
    this.draw(op, this.i);
    this.tell(op);
    if (!this.quiet) this.d.onDrawn?.(op.rect);
    return true;
  }

  /** He points at the step and says it; the next one comes when its time is over and he has said it to the end. */
  tell(op = this.ops[this.i]) {
    clearTimeout(this.timer); clearTimeout(this.fadeTimer); this.paused = false; this.cut = false;
    if (!this.quiet) {
      this.d.pointAt?.(op.rect, op);
      if (op.say) this.d.say?.(op.say);
    }
    const go = () => { if (!this.quiet && this.d.speaking?.()) this.timer = setTimeout(go, 250); else this.next(); };
    if (this.i < this.ops.length - 1) this.timer = setTimeout(go, op.ms);
    else this.fadeTimer = setTimeout(() => this.clear(), this.keep * 1000);
    return true;
  }

  /** Stands still («وقف», the teacher talking over him); the caller stops his voice. @param {boolean} [cut] his sentence was cut just now */
  pause(cut = false) {
    if (!this.root) return false;
    if (!this.paused) this.cut = Boolean(cut || this.d.speaking?.());
    this.paused = true; clearTimeout(this.timer); clearTimeout(this.fadeTimer);
    this.fadeTimer = setTimeout(() => this.clear(), 180000); // (never taken up again: the marks do not stay over his next page)
    return true;
  }

  /** «كمل / رجع / عيد …» by voice (core/live-intents.js liveControl); false: not a word for it. */
  control(op) {
    if (!this.root) return false;
    switch (op) {
      case 'next': return this.paused && this.cut ? this.tell() : this.next();
      case 'back': return this.goTo(this.i - 1);
      case 'replay': return this.tell();
      case 'restart': return this.replay();
      case 'close': this.clear(); return true;
      default: return false;
    }
  }

  /** Back to a step: what came after it goes from the page. */
  goTo(j) {
    for (const n of [...this.root.querySelectorAll('.os-step')]) n.remove();
    const to = Math.max(0, j);
    for (let k = 0; k < to; k += 1) this.draw(this.ops[k], k);
    this.i = to - 1;
    return this.next();
  }

  /** Draws every remaining step at once (marks that belong together, like the two candidates of a question). */
  speedUp() { while (this.next()) { /* all at once */ } }

  /** Plays it again from the first step. */
  replay() {
    if (!this.root) return false;
    for (const n of [...this.root.querySelectorAll('.os-step')]) n.remove();
    this.i = -1;
    return this.next();
  }

  draw(op, i) {
    const g = svgEl('g', { class: `os-step os-now os-op-${op.op}`, 'data-id': op.id });
    g.style.setProperty('--c', op.hex);
    const r = op.rect;
    const path = (d, cls = 'os-ink') => { const p = svgEl('path', { d, class: cls, pathLength: 1, filter: 'url(#os-rough)' }); g.append(p); return p; };
    if (op.op === 'circle') path(op.path);
    else if (op.op === 'underline') path(op.path);
    else if (op.op === 'box') path(`M${r.x - 6},${r.y - 6} H${r.x + r.w + 6} V${r.y + r.h + 6} H${r.x - 6} Z`);
    else if (op.op === 'highlight' || op.op === 'focus') {
      const h = svgEl('rect', { class: op.op === 'focus' ? 'os-glow' : 'os-marker', x: r.x - 4, y: r.y - 2, width: r.w + 8, height: r.h + 4, rx: 6 });
      h.style.transformOrigin = `${r.x + r.w + 4}px ${r.y}px`;
      g.append(h);
    }
    if (op.arrow) { path(op.arrow.d, 'os-ink os-arrow'); path(op.arrow.head, 'os-ink os-head'); }
    this.svg.append(g);
    if (op.op === 'number') {
      const b = el('div', 'os-badge os-step os-now', AR(op.num));
      b.style.setProperty('--c', op.hex);
      Object.assign(b.style, { left: `${Math.max(4, r.x + r.w + 8)}px`, top: `${r.y + r.h / 2 - 17}px` });
      this.root.append(b);
    }
    if (op.text && op.note) {
      const n = el('div', 'os-note os-step os-now', op.text);
      n.style.setProperty('--c', op.hex);
      Object.assign(n.style, { left: `${op.note.x}px`, top: `${op.note.y}px`, width: 'max-content', maxWidth: `${op.note.w}px` });
      n.dataset.step = AR(i + 1);
      this.root.append(n);
      // the note keeps to the side of its place nearest the target (its real size is often smaller)
      const real = n.offsetWidth || op.note.w;
      if (op.note.x + op.note.w / 2 < op.rect.x + op.rect.w / 2) n.style.left = `${op.note.x + op.note.w - real}px`;
      const rh = n.offsetHeight || op.note.h;
      n.style.top = `${op.note.y + (op.note.h - rh) / 2}px`;
    }
  }

  /** What is showing (for the checks and the log). */
  state() { return { open: this.open, step: this.i, steps: this.ops.length, ids: this.ops.map((o) => o.id), ops: this.ops.map((o) => o.op) }; }

  clear() {
    clearTimeout(this.timer); clearTimeout(this.fadeTimer);
    this.root?.remove();
    this.root = null; this.ops = []; this.i = -1; this.paused = false;
  }

  close() { this.clear(); }
}
