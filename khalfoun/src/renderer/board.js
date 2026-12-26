// The lesson board on the class screen: layouts («نصين»، «ثلاث أعمدة»…), every thing on it movable
// (by voice, or by mouse/pen in move mode), the steps revealed one by one with the new part shown,
// the answer in its own box, and «سجل الحلول»: each solved question kept as «سؤال N» so its answer
// can fly into the next question («استخدم جواب سؤال ١» / «عوّض الناتج في السؤال الثاني»).
//
// The existing panels stay as they are; adapters only place their root element (the graph, the
// question board as a card) or move their ink as a group (the steps, Khalfoun's drawings).

import { mathHTML } from './math-render.js';
import {
  createBoard, addObject, removeObject, setLayout, moveDir, moveTo, nudge, resize, setFlag, findTarget, getObject,
  serialize, inkTransform, shapesBox, inkItemsBox, toPixels, settle, focusObject, zoneFor, KIND_NAMES, LAYOUT_NAMES, LAYOUT_LABELS,
} from '../core/board-model.js';
import { ResultsMemory, substitute, mathOf } from '../core/results-memory.js';
import { classOf } from '../core/lesson-memory.js';
import { diffSteps, stepLines } from '../core/step-diff.js';
import { mathWidth } from './ink.js';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const IDLE_MS = 20000; // move mode turns itself off: the screen is never left catching the mouse (idleMs)
const MAX_DRAWINGS = 12;

/**
 * A short form of an answer for a chip in «سجل الحلول»: «x = 5/2 − √(13)/2 ≈ 0.697 أو x = … ≈ 4.303»
 * becomes «x ≈ 0.7 أو x ≈ 4.3» (the full answer stays in the answer box and in the record).
 */
export function chipText(answer) {
  const a = String(answer || '');
  if (!a.includes('≈') || a.length <= 24) return a;
  return a.split(/\s+أو\s+/).map((part) => {
    const m = /^(.*?)=.*≈\s*(-?[\d.]+)/.exec(part);
    if (!m) return part;
    const v = Number(m[2]);
    return `${m[1].trim()} ≈ ${Number.isFinite(v) ? Math.round(v * 10) / 10 : m[2]}`;
  }).join(' أو ');
}

export class LessonBoard {
  /**
   * @param {HTMLElement} parent
   * @param {{ink: object, graphPanel: object, questionBoard: object, stepsDeck: object,
   *   write?: (t: string) => string, say?: (t: string) => void, note?: (t: string) => void,
   *   setInteractive: (on: boolean) => void, panelsOpen: () => boolean, focus?: Function, giveBack?: Function,
   *   period?: () => string, memory: {data: object, set: (patch: object) => void}, point?: Function, onChange?: Function}} d
   */
  constructor(parent, d) {
    this.parent = parent;
    this.d = d;
    this.state = createBoard();
    this.results = new ResultsMemory({ byClass: d.memory?.data?.results || {} });
    this.moving = false;
    this.idleMs = IDLE_MS;
    this.sel = null;
    this.answer = null; // {label, text} shown in the answer box once the last step is out
    this.recalls = new Map(); // id → {el, text}
    this.deck = null; // the steps deck being revealed
    this.nextMeta = null;
    this.highlight = null;
    this.reshowing = false;
    this.plate = el('div', 'board-plate'); this.plate.hidden = true;
    this.answerEl = el('div', 'board-answer'); this.answerEl.hidden = true;
    this.rail = el('aside', 'results-rail'); this.rail.hidden = true;
    this.rail.setAttribute('aria-label', 'سجل الحلول');
    this.diffEl = el('div', 'board-diff'); this.diffEl.hidden = true;
    this.frames = el('div', 'board-frames'); this.frames.hidden = true;
    parent.append(this.plate, this.answerEl, this.rail, this.diffEl, this.frames);
    this.onKey = (e) => this.key(e);
    window.addEventListener('resize', () => this.apply());
    this.attach();
  }

  get W() { return window.innerWidth; }
  get H() { return window.innerHeight; }
  px(r) { return toPixels(r, this.W, this.H); }
  frac(b) { return b && b.width > 0 ? { x: b.left / this.W, y: b.top / this.H, w: b.width / this.W, h: b.height / this.H } : null; }
  /** A lesson is on the board (a question, steps, an answer, or results). */
  hasLesson() {
    return Boolean(this.d.questionBoard?.open || this.d.stepsDeck?.state?.().active || this.answer || this.state.objects.some((o) => ['steps', 'answer', 'question'].includes(o.kind)));
  }

  write(t) { return this.d.write ? this.d.write(String(t || '')) : String(t || ''); }

  /** Maths in a box or a chip: typeset like the book (fractions, roots), the words around it as words. */
  maths(t) {
    try { return mathHTML(String(t || '')); } catch { return document.createTextNode(this.write(t)); }
  }
  period() { try { return this.d.period?.() || ''; } catch { return ''; } }
  get cls() { return classOf(this.period()) || '_'; }

  // ------------------------------------------------------------------ adapters

  /** The graph and the question board report to the board; their roots are placed by it. */
  attach() {
    const { graphPanel: gp, questionBoard: qb } = this.d;
    if (gp && !gp.__board) {
      gp.__board = true;
      const show = gp.show.bind(gp); const close = gp.close.bind(gp);
      gp.show = (g) => {
        const o = getObject(this.state, 'graph');
        const want = o?.rect && (o.moved || o.pinned || this.state.layout !== 'free') ? o.rect : (!g?.place ? zoneFor(this.state.layout, 'graph', this.state.mirrored) : null);
        this.reshowing = true;
        const r = show(want ? { ...g, place: this.px(want) } : g);
        this.reshowing = false;
        if (r?.ok && gp.root) { this.prefer(); addObject(this.state, { id: 'graph', kind: 'graph', home: this.frac(gp.root.getBoundingClientRect()) }); this.apply(); }
        return r;
      };
      gp.close = () => { close(); if (!this.reshowing && removeObject(this.state, 'graph')) this.apply(); };
    }
    // the cards (the 3D solid, the coordinate plane): placed like the graph; a new one gets its own free place
    for (const [kind, view] of Object.entries(this.cards())) {
      if (!view || view.__board) continue;
      view.__board = true;
      const show = view.show.bind(view); const close = view.close.bind(view);
      view.show = (spec = {}, how) => { // how: the explanation card's own second argument ({place, speed, autoplay})
        const o = getObject(this.state, kind);
        const want = o?.rect && (o.moved || o.pinned || this.state.layout !== 'free') ? o.rect : (this.state.layout !== 'free' ? zoneFor(this.state.layout, kind, this.state.mirrored) : null);
        const r = kind === 'live' ? show(spec, want ? { ...how, place: this.px(want) } : how) : show(want ? { ...spec, place: this.px(want) } : spec);
        if (r?.ok && view.root) {
          addObject(this.state, { id: kind, kind, home: this.frac(view.root.getBoundingClientRect()) });
          if (!want) this.makeRoom(kind);
          this.apply();
        }
        return r;
      };
      view.close = (quiet) => { const was = close(quiet); if (!quiet && removeObject(this.state, kind)) this.apply(); return was; };
    }
    if (qb && !qb.__board) {
      qb.__board = true;
      const show = qb.show.bind(qb); const close = qb.close.bind(qb);
      qb.show = (q) => {
        // a new question gets the next number («سؤال ٢»); a retyped one keeps its number
        const solved = qb.title && this.results.items.some((it) => it.label === qb.title);
        const fresh = q && !q.title && (!qb.open || !qb.title || solved || (q.image && q.image !== qb.image));
        const titled = fresh ? { ...q, title: this.results.reserve(this.period()) } : q;
        const ok = show(titled);
        if (ok) { this.prefer(); addObject(this.state, { id: 'question', kind: 'question' }); this.apply(); }
        return ok;
      };
      qb.close = () => { close(); qb.title = ''; this.results.pending = 0; if (removeObject(this.state, 'question')) this.apply(); };
    }
  }

  /** The answers kept per class (read once the memory is loaded). */
  loadMemory() {
    const kept = this.d.memory?.data?.results;
    if (kept && typeof kept === 'object') this.results.byClass = { ...kept, ...this.results.byClass };
  }

  /** The class's favourite layout, the first time something goes on the board in its lesson. */
  prefer() {
    const cls = this.cls;
    if (this.state.cls === cls) return;
    this.state.cls = cls;
    const p = this.d.memory?.data?.boardPrefs?.[cls];
    if (p && LAYOUT_NAMES.includes(p.layout) && p.layout !== this.state.layout) setLayout(this.state, p.layout, { mirrored: p.mirrored });
  }

  /** The steps zone in overlay pixels (for math-deck), or null in the free layout. */
  stepsBox() {
    const o = getObject(this.state, 'steps');
    const r = o && (o.moved || o.pinned) ? o.rect : zoneFor(this.state.layout, 'steps', this.state.mirrored);
    return r ? this.px(r) : null;
  }

  /** A zone as fractions (for Claude's tools, which work in picture pixels). */
  zone(kind = 'steps') {
    const o = findTarget(this.state, kind);
    return (o && (o.moved || o.pinned) ? o.rect : zoneFor(this.state.layout, kind, this.state.mirrored)) || null;
  }

  /**
   * A solution is about to go on the screen. meta: {expr, task, answer, label?, laidOut?}
   * (laidOut: math-deck already placed it in the steps zone). Keeps the answer as «سؤال N».
   * @returns {string} the label, or ''
   */
  beforeSteps(meta) {
    this.nextMeta = meta && typeof meta === 'object' ? meta : {};
    if (!meta?.answer) return '';
    const item = this.results.add({ expr: meta.expr, task: meta.task, answer: meta.answer, label: meta.label }, this.period());
    if (!item) return '';
    this.nextMeta.label = item.label;
    this.d.memory?.set({ results: this.results.classJSON() });
    if (this.d.questionBoard?.open && this.d.questionBoard.title !== item.label) { this.d.questionBoard.title = item.label; this.d.questionBoard.render?.(); }
    this.renderRail(item.n);
    return item.label;
  }

  /** The steps deck changed (a step forward or back, a new deck, the end). */
  onSteps(st) {
    const deck = this.d.stepsDeck;
    const { ink } = this.d;
    for (const it of deck.items || []) if (it) it.group = 'steps';
    if (st.active && deck.steps !== this.deck) {
      // a new solution
      const old = ink.items.filter((it) => it.group === 'steps' && !(deck.items || []).includes(it));
      if (old.length) {
        if (this.state.layout !== 'free') ink.items = ink.items.filter((it) => !old.includes(it)); // its zone is taken by the new one
        else this.addDrawing(old, { keep: true });
      }
      this.deck = deck.steps;
      const restoring = this.keepHome && !this.nextMeta;
      const meta = this.nextMeta || (restoring ? this.meta || {} : {});
      this.nextMeta = null;
      if (!restoring) this.answer = null;
      const kept = getObject(this.state, 'steps');
      let home;
      if (this.keepHome && kept?.home) home = kept.home;
      else if (meta.laidOut) home = this.zone('steps');
      else {
        // every step, also those not shown yet: the solution's whole place (maths measured as typeset)
        const all = (deck.steps || []).flatMap((x) => x.shapes || []);
        home = this.d.ink.itemsBox?.([{ kind: 'sketch', shapes: all }]) || shapesBox(all, this.W, this.H);
      }
      if (!this.keepHome && this.state.layout === 'free' && kept && !kept.pinned) removeObject(this.state, 'steps'); // a new solution starts where it is drawn
      this.keepHome = false;
      this.prefer();
      addObject(this.state, { id: 'steps', kind: 'steps', home });
      if (!restoring) this.makeRoom('steps');
      this.meta = meta;
    }
    if (!st.active) { this.deck = null; this.clearHighlight(); this.diffEl.hidden = true; }
    else this.showStep(st);
    if (st.active && st.step >= st.steps && this.meta?.answer) this.answer = { label: this.meta.label || '', text: this.meta.answer };
    else if (st.active) this.answer = null;
    if (this.answer && (zoneFor(this.state.layout, 'answer') || getObject(this.state, 'answer'))) addObject(this.state, { id: 'answer', kind: 'answer' });
    this.apply();
  }

  clearHighlight() {
    if (!this.highlight) return;
    const h = this.highlight; this.highlight = null;
    this.d.ink.items = this.d.ink.items.filter((it) => !h.includes(it));
  }

  /** The current step: its line lit with a marker, and what is new in it said in a small tag. */
  showStep(st) {
    this.clearHighlight();
    const deck = this.d.stepsDeck;
    const i = st.step - 1;
    if (i < 1 || i >= deck.steps.length) { this.diffEl.hidden = true; return; }
    const lines = stepLines(deck.steps);
    // typeset maths lines light their changed part themselves (math-render, «prev»); plain text lines get a marker
    const line = (deck.steps[i].shapes || []).find((s) => s.type === 'text' && s.text);
    if (line && !(deck.steps[i].shapes || []).some((s) => s.type === 'math')) {
      const { ctx } = this.d.ink;
      ctx.save();
      ctx.font = `700 ${Math.round(line.size || 32)}px 'Tajawal', 'Segoe UI', sans-serif`;
      const w = mathWidth(ctx, line.text, line.size || 32);
      ctx.restore();
      const size = line.size || 32;
      const items = this.d.ink.mark([{ x: line.x - w / 2 - 4, y: line.y - size * 0.55, w: w + 8, h: size * 1.1 }], { mark: 'highlight', color: 'yellow' }) || [];
      for (const it of items) { it.group = 'steps'; it.transient = true; }
      this.highlight = items;
    }
    const d = diffSteps(lines[i - 1], lines[i]).changed;
    this.diffEl.hidden = !d;
    // with no columns chosen there is no room under the steps, and typeset maths already lights its new part
    if (d && this.state.layout === 'free' && (deck.steps[i].shapes || []).some((s) => s.type === 'math')) this.diffEl.hidden = true;
    else if (d) { this.diffEl.textContent = ''; const b = el('b'); b.append(this.maths(d)); this.diffEl.append(el('span', '', 'الجديد: '), b); }
  }

  /** Khalfoun drew something (one call = one drawing): it becomes a movable object. */
  addDrawing(items, { keep = false } = {}) {
    const list = (items || []).filter((it) => it && it.kind !== 'stroke' && !it.transient);
    if (!list.length) return null;
    const prev = keep ? getObject(this.state, 'steps') : null;
    const home = prev?.home || this.d.ink.itemsBox?.(list) || inkItemsBox(list, this.W, this.H);
    if (!home) return null;
    const o = addObject(this.state, { kind: 'drawing', home });
    for (const it of list) it.group = o.id;
    if (prev?.rect) { o.rect = prev.rect; o.moved = Boolean(prev.moved); o.auto = Boolean(prev.auto); o.thumb = Boolean(prev.thumb); }
    else this.makeRoom(o.id);
    // a long lesson: the oldest drawings are hidden, never left on the screen out of the board's hands
    const drawings = this.state.objects.filter((x) => x.kind === 'drawing' && !x.hidden && !x.pinned);
    for (const x of drawings.slice(0, Math.max(0, drawings.length - MAX_DRAWINGS))) x.hidden = true;
    this.apply();
    return o;
  }

  /** The cards the board places: kind → view. */
  cards() { return { solid: this.d.solidView, plane: this.d.planeView, live: this.d.liveExplain }; }

  /** A small tag over each previous drawing in the column: a tap brings it back full size. */
  renderThumbTags() {
    this.thumbTags = this.thumbTags || new Map();
    const thumbs = this.state.layout === 'free' ? this.state.objects.filter((o) => o.thumb && !o.hidden && o.rect) : [];
    for (const [id, tag] of this.thumbTags) if (!thumbs.some((o) => o.id === id)) { tag.remove(); this.thumbTags.delete(id); }
    thumbs.forEach((o, i) => {
      let tag = this.thumbTags.get(o.id);
      if (!tag) {
        tag = el('button', 'board-thumb-tag fx-ui');
        tag.type = 'button';
        tag.addEventListener('click', () => { this.focus(o.id); });
        document.body.append(tag);
        this.thumbTags.set(o.id, tag);
      }
      tag.textContent = `↩ ${o.kind === 'steps' ? 'الحل السابق' : 'السابق'}${thumbs.length > 1 ? ` ${this.d.write(String(i + 1))}` : ''}`;
      const r = this.px(o.rect);
      tag.style.left = `${r.x}px`; tag.style.top = `${Math.max(0, r.y - 30)}px`;
    });
  }

  /** «رجّع السابق»: that previous drawing full size again (the newest previous one when none is named). */
  focus(id) {
    // the newest small one; when none is small, the newest hidden one (each «رجّع السابق» goes one further back)
    const o = id ? getObject(this.state, id) : [...this.state.objects].reverse().find((x) => x.thumb && !x.hidden) || [...this.state.objects].reverse().find((x) => x.hidden && ['drawing', 'steps'].includes(x.kind));
    if (!o) return false;
    focusObject(this.state, o.id);
    this.d.note?.(`board: ${o.id} back full size`);
    this.apply(); this.touch?.();
    return true;
  }

  /** A new thing on the free board gets its own place (see settle in board-model). */
  makeRoom(id) {
    if (this.state.layout !== 'free') return 'kept';
    const avoid = [];
    const frac = (b) => (b && b.width > 4 && b.height > 4 ? { x: b.left / this.W, y: b.top / this.H, w: b.width / this.W, h: b.height / this.H } : null);
    const qb = this.d.questionBoard; const gp = this.d.graphPanel;
    if (qb?.open && qb.root && !getObject(this.state, 'question')?.rect) avoid.push(frac(qb.root.getBoundingClientRect()));
    if (gp?.root && gp.spec && !getObject(this.state, 'graph')?.rect) avoid.push(frac(gp.root.getBoundingClientRect()));
    for (const b of this.d.keepClear?.() || []) avoid.push(frac(b));
    const r = settle(this.state, id, { avoid: avoid.filter(Boolean) });
    if (r !== 'kept') this.d.note?.(`board: ${id} ${r}`);
    return r;
  }

  /** The screen was cleared: what was ink goes from the board too. */
  inkCleared() {
    for (const o of [...this.state.objects]) if (['steps', 'drawing', 'recall', 'answer'].includes(o.kind)) removeObject(this.state, o.id);
    for (const r of this.recalls.values()) r.el.remove();
    this.recalls.clear();
    this.answer = null; this.highlight = null; this.deck = null;
    this.diffEl.hidden = true;
    this.apply();
  }

  // ------------------------------------------------------------------ placing everything

  apply() {
    const { ink, questionBoard: qb, graphPanel: gp } = this.d;
    const free = this.state.layout === 'free';
    let stepsVisible = false;
    for (const o of this.state.objects) {
      const r = o.rect ? this.px(o.rect) : null;
      if (o.kind === 'steps' || o.kind === 'drawing') {
        const t = o.home && o.rect ? inkTransform(o.home, o.rect, this.W, this.H) : null;
        ink.setGroup(o.id, o.hidden ? { ox: 0, oy: 0, s: 1, dx: 0, dy: 0, hidden: true } : t);
        if (o.kind === 'steps' && !o.hidden && r && (!free || o.moved || o.auto)) { stepsVisible = true; this.place(this.plate, r); }
      } else if (o.kind === 'question' && qb?.root) {
        const card = !free || o.moved || o.pinned;
        qb.root.classList.toggle('in-board', Boolean(card && r));
        if (card && r) this.place(qb.root, r); else for (const k of ['left', 'top', 'width', 'height']) qb.root.style[k] = '';
        qb.root.style.visibility = o.hidden ? 'hidden' : '';
      } else if (o.kind === 'graph' && gp?.root) {
        if (r) {
          const b = gp.root.getBoundingClientRect();
          if (Math.abs(b.width - r.w) > 6 || Math.abs(b.height - r.h) > 6) { if (gp.spec) { gp.show(gp.spec); return; } }
          gp.root.style.left = `${r.x}px`; gp.root.style.top = `${r.y}px`;
        }
        gp.root.style.visibility = o.hidden ? 'hidden' : '';
      } else if (this.cards()[o.kind]?.root) {
        const sv = this.cards()[o.kind];
        if (r) { const b = sv.root.getBoundingClientRect(); if (Math.abs(b.left - r.x) > 2 || Math.abs(b.top - r.y) > 2 || Math.abs(b.width - r.w) > 4 || Math.abs(b.height - r.h) > 4) sv.place(r); }
        sv.root.style.visibility = o.hidden ? 'hidden' : '';
        if (!o.hidden) sv.kick?.(); // shown again: one frame (more only if something moves)
      } else if (o.kind === 'recall') {
        const rc = this.recalls.get(o.id);
        if (rc && r) { this.place(rc.el, r); rc.el.hidden = o.hidden; }
      }
    }
    this.renderThumbTags();
    this.plate.hidden = !stepsVisible || !this.d.stepsDeck?.steps?.length && !this.d.ink.items.some((it) => it.group === 'steps');
    // the answer box
    const ao = getObject(this.state, 'answer');
    if (this.answer && ao?.rect && !ao.hidden) {
      this.answerEl.textContent = '';
      const b = el('b'); b.append(this.maths(this.answer.text));
      this.answerEl.append(el('small', '', `الجواب${this.answer.label ? ` · ${this.answer.label}` : ''}`), b);
      this.place(this.answerEl, this.px(ao.rect));
      this.answerEl.hidden = false;
    } else this.answerEl.hidden = true;
    // the results rail
    const items = this.results.items;
    if (items.length) {
      let ro = getObject(this.state, 'rail');
      if (!ro) ro = addObject(this.state, { id: 'rail', kind: 'rail', home: zoneFor('three', 'rail') });
      if (!ro.rect) ro.rect = zoneFor('three', 'rail');
      this.place(this.rail, this.px(ro.rect));
      this.rail.hidden = ro.hidden;
      if (!this.rail.childElementCount) this.renderRail();
    } else this.rail.hidden = true;
    // the «new part» tag sits under the steps
    const so = getObject(this.state, 'steps');
    if (!this.diffEl.hidden && so?.rect) {
      const r = this.px(so.rect);
      Object.assign(this.diffEl.style, { left: `${r.x + r.w / 2}px`, top: `${Math.min(this.H - 120, r.y + r.h - 6)}px` });
    }
    ink.redraw();
    if (this.moving) this.renderFrames();
    this.d.onChange?.();
  }

  place(node, r) {
    Object.assign(node.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  }

  renderRail(fresh = 0) {
    this.rail.textContent = '';
    this.rail.append(el('h4', '', 'سجل الحلول'));
    for (const it of this.results.items.slice(-6)) {
      const b = el('button', 'rail-chip fx-ui');
      b.type = 'button';
      b.dataset.n = String(it.n);
      b.title = `${it.label}: ${it.expr} — اضغط لاستخدام جوابه`;
      const sp = el('span'); sp.append(this.maths(chipText(it.answer)));
      b.append(el('i', '', it.label), sp);
      b.addEventListener('click', () => this.use({ ref: it.n, mode: 'show' }));
      if (it.n === fresh) b.classList.add('fresh');
      this.rail.append(b);
    }
    if (fresh) this.apply();
  }

  // ------------------------------------------------------------------ chained explanation

  /**
   * «استخدم جواب سؤال ١» / «عوّض الناتج في السؤال الثاني»: the answer flies from the rail into the
   * question being explained (shown, or put in place of the unknown).
   * @param {{ref: number|'previous', mode?: 'show'|'substitute', into?: number|'previous'|null, expr?: string}} o
   */
  use(o) {
    const qb = this.d.questionBoard;
    const current = this.results.pending || (qb?.open ? this.results.nextNumber() : 0);
    const item = this.results.get(o.ref ?? 'previous', current);
    if (!item) {
      const say = this.results.items.length ? 'ما لقيت هالسؤال في سجل الحلول.' : 'سجل الحلول فاضي: ما حلينا سؤال في هالحصة لين الحين.';
      this.d.say?.(say);
      return { ok: false, error: say };
    }
    // the question it goes into: one from the record, the one on the board, or what Claude gave
    let target = null; let targetLabel = '';
    if (typeof o.into === 'number' && o.into !== item.n) { const t = this.results.get(o.into); if (t) { target = t.expr; targetLabel = t.label; } }
    if (!target && o.expr) { target = String(o.expr); targetLabel = current ? `سؤال ${current.toLocaleString('ar-EG')}` : ''; }
    if (!target && qb?.open && qb.text) { target = mathOf(qb.text) || null; targetLabel = qb.title || ''; }
    if (!targetLabel && typeof o.into === 'number') targetLabel = `سؤال ${o.into.toLocaleString('ar-EG')}`;
    if (!targetLabel && current) targetLabel = `سؤال ${current.toLocaleString('ar-EG')}`;
    let text = `من ${item.label}: ${this.write(item.answer)}`;
    let sub = '';
    if (o.mode === 'substitute' && target && Object.keys(item.values).length) {
      sub = substitute(target, item.values);
      if (sub !== target) text = `نعوّض ${this.write(item.answer)} ← ${this.write(sub)}`;
      else sub = '';
    }
    this.results.use(item, targetLabel);
    // where it lands: inside the question card (or under it), else beside the steps, else the middle
    const qo = getObject(this.state, 'question'); const so = getObject(this.state, 'steps');
    let host = qo?.rect && (this.state.layout !== 'free' || qo.moved) ? qo.rect : null;
    if (!host && qb?.open) host = this.frac(qb.root?.querySelector('.qboard-q')?.getBoundingClientRect());
    if (!host && so?.rect) host = so.rect;
    if (!host) host = { x: 0.3, y: 0.35, w: 0.4, h: 0.3 };
    const n = [...this.recalls.keys()].length;
    const h = 0.11; // room for two lines
    const rect = { x: host.x + host.w * 0.04, y: Math.min(0.9 - h, host.y + host.h + 0.012 + n * (h + 0.01)), w: Math.max(0.2, host.w * 0.92), h };
    if (qo?.rect && host === qo.rect) rect.y = Math.min(host.y + host.h - h - 0.02 - n * (h + 0.01), 0.9 - h);
    const id = `r${item.n}-${Date.now() % 100000}`;
    const chip = el('div', 'board-recall');
    // typeset like the board (س² stays a power: «(٤)٢» would read as ٤×٢)
    const span = el('span');
    if (sub) span.append(document.createTextNode('نعوّض '), this.maths(item.answer), document.createTextNode(' ← '), this.maths(sub));
    else span.append(document.createTextNode(`من ${item.label}: `), this.maths(item.answer));
    chip.append(el('i', '', '↩'), span);
    this.parent.append(chip);
    this.recalls.set(id, { el: chip, text });
    addObject(this.state, { id, kind: 'recall', home: rect });
    this.apply();
    // the flight from the rail
    const from = this.rail.querySelector(`.rail-chip[data-n="${item.n}"]`)?.getBoundingClientRect();
    const to = chip.getBoundingClientRect();
    if (from && to.width && chip.animate) {
      chip.animate([
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${Math.max(0.3, from.width / to.width)})`, opacity: 0.7 },
        { transform: 'none', opacity: 1 },
      ], { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    this.d.point?.();
    this.d.note?.(`board: used ${item.label} (${item.answer})${targetLabel ? ` in ${targetLabel}` : ''}${sub ? ` → ${sub}` : ''}`);
    return { ok: true, label: item.label, answer: item.answer, expr: item.expr, into: targetLabel, substituted: sub, text };
  }

  // ------------------------------------------------------------------ voice

  /** A board sentence (core/board-intents parseBoard). @returns {boolean} handled */
  voice(b) {
    if (!b) return false;
    const say = (t) => this.d.say?.(t);
    // «شاشة كاملة» is also the video player's fullscreen key: the board takes it only while it shows a lesson
    if (b.op === 'layout' && b.layout === 'full' && !this.hasLesson()) return false;
    if (b.op === 'layout') { this.layout(b.layout, { mirrored: b.mirrored, remember: true }); say(b.layout === 'free' ? 'رجعت الشاشة عادي 👍' : `تمام، الشاشة ${LAYOUT_LABELS[b.layout]} 👍`); return true; }
    if (b.op === 'back') { if (!this.focus()) return false; say('رجّعت السابق 👍'); return true; }
    if (b.op === 'moving') { this.setMoving(b.on); say(b.on ? 'وضع التحريك: اسحب أي شي بالماوس أو القلم، و Esc لما تخلص.' : 'خلصنا التحريك 👍'); return true; }
    if (b.op === 'use') { const r = this.use(b); if (r.ok) say(r.substituted ? `عوّضنا جواب ${r.label}.` : `هذا جواب ${r.label} 👇`); return true; }
    const kind = b.target;
    if (!kind) return false;
    if (kind === 'question' && b.op === 'size' && this.d.questionBoard?.open && !getObject(this.state, 'question')?.moved && this.state.layout === 'free') {
      const qb = this.d.questionBoard; qb.zoom = Math.max(0.5, Math.min(2.2, qb.zoom + (b.factor > 1 ? 0.2 : -0.2))); qb.render(); return true;
    }
    // «اظهر الرسمة»: the newest hidden one of that kind first (the visible ones are already shown)
    const o = b.op === 'show' ? [...this.state.objects].reverse().find((x) => x.kind === kind && x.hidden) || [...this.state.objects].reverse().find((x) => x.kind === kind) : findTarget(this.state, kind);
    if (!o) {
      // nothing of that kind on the board: the words belong to someone else («اظهر الجواب» in a quiz, «كبر السؤال» on the question board)
      if (b.op === 'show' || b.op === 'hide' || (kind === 'question' && !this.d.questionBoard?.open)) return false;
      say(`ما فيه ${KIND_NAMES[kind]} على الشاشة الحين.`);
      return true;
    }
    this.fill(o);
    if (b.op === 'move') moveDir(this.state, o.id, b.dir);
    else if (b.op === 'size') resize(this.state, o.id, b.factor);
    else if (b.op === 'hide') setFlag(this.state, o.id, 'hidden', true);
    else if (b.op === 'show' && ['drawing', 'steps'].includes(o.kind) && this.state.layout === 'free') focusObject(this.state, o.id); // back full size, the others make room
    else if (b.op === 'show') setFlag(this.state, o.id, 'hidden', false);
    else if (b.op === 'pin' || b.op === 'unpin') setFlag(this.state, o.id, 'pinned', b.op === 'pin');
    this.apply();
    return true;
  }

  /** A panel in its legacy place gets a rectangle from where it is on the screen. */
  fill(o) {
    if (o.rect) return;
    if (o.kind === 'question') o.rect = this.frac(this.d.questionBoard?.root?.querySelector('.qboard-q')?.getBoundingClientRect());
    else if (o.kind === 'graph') o.rect = this.frac(this.d.graphPanel?.root?.getBoundingClientRect());
    else if (this.cards()[o.kind]) o.rect = this.frac(this.cards()[o.kind].root?.getBoundingClientRect());
    if (o.rect && o.kind === 'question') { o.rect = { ...o.rect, y: Math.max(0.11, o.rect.y - 0.06), h: o.rect.h + 0.08 }; }
  }

  layout(name, { mirrored = false, remember = false } = {}) {
    if (!setLayout(this.state, name, { mirrored })) return false;
    this.state.cls = this.cls;
    if (remember) this.d.memory?.set({ boardPrefs: { ...(this.d.memory.data.boardPrefs || {}), [this.cls]: { layout: name, mirrored: Boolean(mirrored) } } });
    if (this.answer || this.d.stepsDeck?.state?.().step >= this.d.stepsDeck?.state?.().steps) {
      if (this.meta?.answer && this.d.stepsDeck?.active && zoneFor(name, 'answer')) addObject(this.state, { id: 'answer', kind: 'answer' });
    }
    this.d.toCorner?.(name !== 'free'); // a divided screen: Khalfoun goes to his corner and stays there
    this.d.note?.(`board layout: ${name}${mirrored ? ' (mirrored)' : ''}`);
    this.apply();
    return true;
  }

  /** For Claude's tools: a thing by kind. */
  command(p = {}) {
    if (p.op === 'layout') return { ok: this.layout(p.layout, { mirrored: p.mirrored, remember: p.remember !== false }) };
    if (p.op === 'zone') { const z = this.zone(p.kind || 'steps'); return { ok: true, rect: z, layout: this.state.layout }; }
    if (p.op === 'drawn') {
      // what Khalfoun has drawn, where it shows now (overlay pixels): Claude cannot see it in its pictures
      const items = this.state.objects.filter((o) => !o.hidden && o.rect && o.kind !== 'rail').map((o) => ({ name: KIND_NAMES[o.kind] || o.kind, kind: o.kind, thumb: Boolean(o.thumb), box: toPixels(o.rect, this.W, this.H) }));
      // 4.5: Khalfoun himself and his speech bubble (where new writing must not go)
      const keep = (this.d.keepClear?.() || []).filter((b) => b && b.width > 4 && b.height > 4).map((b) => ({ x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }));
      // 4.5: the white page is open: where its question is (the answer is written under it, on the page)
      const qb = this.d.questionBoard;
      const qr = qb?.open && qb.root ? qb.root.querySelector('.qboard-q')?.getBoundingClientRect() : null;
      const page = qr && qr.width > 4 && qr.height > 4 ? { x: Math.round(qr.left), y: Math.round(qr.top), w: Math.round(qr.width), h: Math.round(qr.height) } : null;
      return { ok: true, items, keep, page };
    }
    if (p.op === 'list') return { ok: true, items: this.results.items.map((it) => ({ label: it.label, expr: it.expr, answer: it.answer, uses: it.uses })) };
    if (p.op === 'use') return this.use({ ref: p.ref, mode: p.mode, into: p.into ?? null, expr: p.expr });
    if (p.op === 'move') {
      const o = findTarget(this.state, p.target) || [...this.state.objects].reverse().find((x) => x.kind === p.target);
      if (!o) return { ok: false, error: `ما فيه ${KIND_NAMES[p.target] || p.target} على الشاشة.` };
      this.fill(o);
      if (p.dir) moveDir(this.state, o.id, p.dir);
      if (p.size) resize(this.state, o.id, p.size === 'bigger' ? 1.25 : 0.8);
      if (typeof p.hide === 'boolean') setFlag(this.state, o.id, 'hidden', p.hide);
      if (typeof p.pin === 'boolean') setFlag(this.state, o.id, 'pinned', p.pin);
      this.apply();
      return { ok: true };
    }
    return { ok: false };
  }

  // ------------------------------------------------------------------ move mode

  setMoving(on) {
    on = Boolean(on);
    if (on === this.moving) { if (on) this.touch(); return; }
    this.moving = on;
    clearTimeout(this.idle);
    if (on) {
      for (const o of this.state.objects) this.fill(o);
      if (!this.sel || !getObject(this.state, this.sel)) this.sel = this.visible()[0]?.id || null;
      this.frames.hidden = false;
      this.renderFrames();
      document.addEventListener('keydown', this.onKey, true);
      this.d.setInteractive(true);
      this.d.focus?.();
      this.touch();
    } else {
      this.frames.hidden = true;
      this.frames.textContent = '';
      document.removeEventListener('keydown', this.onKey, true);
      if (!this.d.panelsOpen()) this.d.setInteractive(false);
      this.d.giveBack?.();
      this.save();
    }
    this.d.note?.(`board move mode ${on ? 'on' : 'off'}`);
  }

  touch() { clearTimeout(this.idle); this.idle = setTimeout(() => { this.setMoving(false); this.d.say?.('طفيت وضع التحريك 👍'); }, this.idleMs); }

  visible() {
    return this.state.objects.filter((o) => !o.hidden && o.rect && !(o.kind === 'rail' && !this.results.items.length)
      && !(o.kind === 'question' && !this.d.questionBoard?.open) && !(o.kind === 'graph' && !this.d.graphPanel?.open) && !(this.cards()[o.kind] && !this.cards()[o.kind].open));
  }

  renderFrames() {
    const f = this.frames;
    f.textContent = '';
    const bar = el('div', 'board-bar fx-ui');
    bar.append(el('b', '', '✥ وضع التحريك'));
    for (const name of LAYOUT_NAMES) {
      const b = el('button', name === this.state.layout ? 'sel' : '', LAYOUT_LABELS[name]);
      b.type = 'button'; b.dataset.layout = name;
      b.addEventListener('click', () => { this.layout(name, { remember: true }); this.touch(); });
      bar.append(b);
    }
    const done = el('button', 'done', 'خلاص ✓'); done.type = 'button';
    done.addEventListener('click', () => this.setMoving(false));
    bar.append(done);
    f.append(bar);
    for (const o of this.visible()) {
      const r = this.px(o.rect);
      const fr = el('div', `board-frame fx-ui${o.id === this.sel ? ' sel' : ''}${o.pinned ? ' pinned' : ''}`);
      fr.dataset.id = o.id; fr.dataset.kind = o.kind;
      this.place(fr, r);
      fr.append(el('span', 'board-frame-name', `${KIND_NAMES[o.kind]}${o.pinned ? ' 📌' : ''}`));
      const tools = el('span', 'board-frame-tools');
      const tb = (label, title, fn) => { const b = el('button', '', label); b.type = 'button'; b.title = title; b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', (e) => { e.stopPropagation(); fn(); this.apply(); this.touch(); }); tools.append(b); };
      tb('📌', o.pinned ? 'فك التثبيت' : 'ثبّت مكانه', () => setFlag(this.state, o.id, 'pinned', !o.pinned));
      tb('🙈', 'خبّيه', () => setFlag(this.state, o.id, 'hidden', true));
      fr.append(tools);
      const grip = el('span', 'board-resize'); grip.title = 'اسحب لتكبير أو تصغير';
      fr.append(grip);
      this.drag(fr, o, grip);
      f.append(fr);
    }
  }

  /** Dragging a frame moves the thing; dragging its corner resizes it (live, then snapped). */
  drag(fr, o, grip) {
    fr.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      this.sel = o.id;
      const sizing = e.target === grip;
      const start = { x: e.clientX, y: e.clientY, r: { ...o.rect } };
      fr.setPointerCapture(e.pointerId);
      fr.classList.add('dragging');
      const move = (ev) => {
        const dx = (ev.clientX - start.x) / this.W; const dy = (ev.clientY - start.y) / this.H;
        o.rect = sizing ? { ...start.r, w: Math.max(0.08, start.r.w - dx), x: start.r.x + Math.min(dx, start.r.w - 0.08), h: Math.max(0.06, start.r.h + dy) } : { ...start.r, x: start.r.x + dx, y: start.r.y + dy };
        this.place(fr, this.px(o.rect));
        this.preview(o);
        this.touch();
      };
      const up = () => {
        fr.removeEventListener('pointermove', move);
        fr.removeEventListener('pointerup', up);
        fr.removeEventListener('pointercancel', up);
        moveTo(this.state, o.id, o.rect, { snap: !sizing });
        this.apply();
        this.save();
      };
      fr.addEventListener('pointermove', move);
      fr.addEventListener('pointerup', up);
      fr.addEventListener('pointercancel', up);
    });
  }

  /** While dragging: ink moves at once, panels follow (the graph is redrawn on drop). */
  preview(o) {
    const r = this.px(o.rect);
    if ((o.kind === 'steps' || o.kind === 'drawing') && o.home) { this.d.ink.setGroup(o.id, inkTransform(o.home, o.rect, this.W, this.H)); this.d.ink.redraw(); if (o.kind === 'steps') this.place(this.plate, r); }
    else if (o.kind === 'question' && this.d.questionBoard?.root) { this.d.questionBoard.root.classList.add('in-board'); this.place(this.d.questionBoard.root, r); }
    else if (o.kind === 'graph' && this.d.graphPanel?.root) { this.d.graphPanel.root.style.left = `${r.x}px`; this.d.graphPanel.root.style.top = `${r.y}px`; }
    else if (this.cards()[o.kind]?.root) this.cards()[o.kind].place(r);
    else if (o.kind === 'answer') this.place(this.answerEl, r);
    else if (o.kind === 'rail') this.place(this.rail, r);
    else if (o.kind === 'recall') { const rc = this.recalls.get(o.id); if (rc) this.place(rc.el, r); }
  }

  key(e) {
    if (!this.moving) return;
    const k = e.key;
    const handled = ['Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Tab', 'h', 'H', 'p', 'P'].includes(k);
    if (!handled) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.touch();
    if (k === 'Escape') { this.setMoving(false); return; }
    const list = this.visible();
    if (k === 'Tab') { const i = list.findIndex((o) => o.id === this.sel); this.sel = list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length]?.id || null; this.renderFrames(); return; }
    const o = getObject(this.state, this.sel) || list[0];
    if (!o) return;
    this.sel = o.id;
    const step = e.shiftKey ? 0.005 : 0.02;
    if (k === 'ArrowLeft') nudge(this.state, o.id, -step, 0);
    else if (k === 'ArrowRight') nudge(this.state, o.id, step, 0);
    else if (k === 'ArrowUp') nudge(this.state, o.id, 0, -step);
    else if (k === 'ArrowDown') nudge(this.state, o.id, 0, step);
    else if (k === '+' || k === '=') resize(this.state, o.id, 1.1);
    else if (k === '-') resize(this.state, o.id, 0.9);
    else if (k === 'h' || k === 'H') setFlag(this.state, o.id, 'hidden', true);
    else if (k === 'p' || k === 'P') setFlag(this.state, o.id, 'pinned', !o.pinned);
    this.apply();
  }

  save() { this.d.onChange?.(); }

  // ------------------------------------------------------------------ the lesson's saved state

  snapshot() {
    return {
      model: serialize(this.state),
      results: this.results.lessonJSON(),
      answer: this.answer,
      meta: this.meta || null,
      recalls: [...this.recalls.entries()].map(([id, r]) => ({ id, text: r.text })),
    };
  }

  /** Before the panels come back: their places, the results and the recalled answers. */
  restore(snap) {
    if (!snap || typeof snap !== 'object') return false;
    this.state = createBoard(snap.model || {});
    this.results = new ResultsMemory({ lesson: snap.results, byClass: this.d.memory?.data?.results || {} });
    this.answer = snap.answer && snap.answer.text ? snap.answer : null;
    this.meta = snap.meta || null;
    this.keepHome = true;
    for (const r of Array.isArray(snap.recalls) ? snap.recalls.slice(0, 12) : []) {
      if (!r?.id || !getObject(this.state, r.id)) continue;
      const chip = el('div', 'board-recall');
      chip.append(el('i', '', '↩'), el('span', '', String(r.text || '').slice(0, 200)));
      this.parent.append(chip);
      this.recalls.set(r.id, { el: chip, text: r.text });
    }
    // objects whose panel is not back are dropped when the panels report (graph, question)
    this.state.objects = this.state.objects.filter((o) => !['question', 'graph', 'solid', 'plane', 'live'].includes(o.kind) ? true : o.moved || o.pinned);
    this.rail.textContent = '';
    if (this.state.layout !== 'free') this.d.toCorner?.(true);
    this.apply();
    return true;
  }
}
