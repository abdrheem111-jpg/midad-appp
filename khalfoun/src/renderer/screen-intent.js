// 3.20 The page side of the screen state: keeps the latest state from main (main/screen-watch.js),
// follows where the mouse rests, resolves «هذا / هني / السؤال الثاني» before the sentence goes to
// Claude (core/deixis.js), and runs the proactive gate (core/proactive-gate.js): the suggestion
// chip after a calm moment, never while the teacher speaks, learning from what he picks.

import { parseDeixis, resolveDeixis, deixisNote, DwellTracker } from '../core/deixis.js';
import { ProactiveGate, proactivityOf, noticeKey } from '../core/proactive-gate.js';
import { redactNames, itemLabel } from '../core/screen-state.js';
import { PointerTrail, momentOf } from '../core/pointer-trail.js';
import { strokeShape } from '../core/stroke-shape.js';
import { SaidRefs, pointsAtSaid } from '../core/said-refs.js';

export class ScreenIntent {
  /**
   * @param {{bridge: object, mode: () => string, stats?: () => object, saveStats?: (s: object) => void,
   *   own?: () => Array<object>, speaking?: () => boolean, busy?: () => boolean, chip: object,
   *   run: (option: object, offer: object) => void, students?: () => string[], note?: (s: string) => void, pollMs?: number}} d
   */
  constructor(d) {
    this.d = d;
    this.gate = new ProactiveGate({ mode: () => proactivityOf(d.mode()), stats: d.stats?.() });
    this.dwell = new DwellTracker();
    this.trail = new PointerTrail(); // 3.33: the last 10 s of mouse, pen and finger
    this.said = new SaidRefs(); // 3.33: what Khalfoun named in his replies
    this.lastInk = null;
    this.state = null;
    this.lastDrawn = null;
    this.pendingAsk = null; // { ask, text, opts } while the two-choice question waits
    this.pollMs = d.pollMs ?? 2500;
  }

  start() {
    document.addEventListener('mousemove', (e) => this.dwell.move(e.clientX, e.clientY, Date.now()), { passive: true });
    // 3.33: the pen and the finger point too (pointer events carry which one it was)
    document.addEventListener('pointermove', (e) => this.trail.add(e.clientX, e.clientY, e.pointerType, Date.now(), e.buttons > 0), { passive: true, capture: true });
    document.addEventListener('pointerdown', (e) => this.trail.add(e.clientX, e.clientY, e.pointerType, Date.now(), true), { passive: true, capture: true });
    this.tickTimer = setInterval(() => this.tick(), 1000);
    const loop = async () => {
      if (proactivityOf(this.d.mode()) !== 'silent' && this.d.bridge.screen?.state && !document.hidden) await this.refresh(this.pollMs - 200).catch(() => null);
      this.pollTimer = setTimeout(loop, this.pollMs);
    };
    this.pollTimer = setTimeout(loop, 4000);
  }

  stop() { clearInterval(this.tickTimer); clearTimeout(this.pollTimer); }

  /** The page's own places (Khalfoun, his bubble, his drawings), left out of «what changed». */
  own() {
    return (this.d.own?.() || []).filter(Boolean).map((r) => ({ x: Math.round(r.left ?? r.x), y: Math.round(r.top ?? r.y), w: Math.round(r.width ?? r.w), h: Math.round(r.height ?? r.h) }));
  }

  async refresh(maxAge = 2000) {
    const r = await this.d.bridge.screen?.state?.({ maxAge, own: this.own() });
    if (r?.ok && r.state) this.setState(r.state);
    return this.state;
  }

  /** A new state (from main, or set directly in the preview and the checks). */
  setState(state) {
    const fresh = !this.state || this.state.key !== state.key;
    this.state = state;
    this.gate.screen(state);
    if (fresh) this.d.note?.(`screen state: ${state.source} ${state.items.length} items${state.slide ? ` slide ${state.slide.index}` : ''}`);
  }

  /** Khalfoun just drew here (overlay box): «هذا» may mean it. */
  drew(rect) { if (rect) this.lastDrawn = { box: { ...rect }, at: Date.now() }; }

  teacherSpoke() { this.gate.teacherSpoke(); }

  /** 3.33: a pen stroke he finished: a circle, a line under or an arrow points at something. */
  inked(points) {
    const sh = strokeShape(points);
    if (sh && sh.shape !== 'scribble') this.lastInk = { ...sh, at: Date.now() };
    return sh;
  }

  /** 3.33: Khalfoun said this: the screen items he named are remembered for «اللي قلته». */
  heard(text) { return this.said.heard(text, this.state?.items || []); }

  signals(moment = null) {
    const now = Date.now();
    const st = this.state || {};
    // 3.33: where he pointed when he said «هذا» (pen and finger first), else where the mouse rests
    const pointed = moment ? this.trail.at(moment) : null;
    return {
      selection: st.selection ? { text: st.selection.text, box: st.selection.ob || st.selection.box, at: st.selection.at } : null,
      cursor: pointed || this.dwell.current(now),
      ink: this.lastInk,
      changes: (st.changes || []).map((c) => ({ box: c.ob || c.box, ob: c.ob || c.box, at: c.at })),
      drawn: this.lastDrawn,
      now,
    };
  }

  /** «هذا» from the state as it is now (no waiting): for the local brain. */
  resolveNow(text, timing = {}) {
    // 3.33: «اللي قلته قبل شوي»: what Khalfoun himself named
    if (pointsAtSaid(text)) {
      const item = this.said.resolve(text);
      if (item) return { item, score: 0.9, via: ['said'], candidates: [{ item, score: 0.9, via: ['said'] }], ask: null };
    }
    const ref = parseDeixis(text);
    if (!ref || !this.state) return null;
    const moment = Number.isFinite(timing.endedAt) ? momentOf(text, timing.endedAt, timing.durationMs) : null;
    const res = resolveDeixis(ref, this.state, this.signals(moment), { field: 'ob' });
    if (res?.item) this.gate.handled(noticeKey(res.item));
    return res;
  }

  /** «هذا» with a fresh state (at most ~1.5 s of waiting): before the sentence goes to Claude. */
  async resolveFor(text, timing = {}) {
    if (!parseDeixis(text) && !pointsAtSaid(text)) return null;
    if (this.d.bridge.screen?.state && (!this.state || Date.now() - (this.state.at || 0) > 2500)) {
      await Promise.race([this.refresh(1500), new Promise((r) => setTimeout(r, 1600))]).catch(() => null);
    }
    return this.resolveNow(text, timing);
  }

  /** The line Claude gets with the sentence (students' names replaced). */
  noteFor(res) {
    const names = this.d.students?.() || [];
    return deixisNote(res, { redact: (t) => redactNames(t, names).text });
  }

  tick() {
    const dec = this.gate.tick({ speaking: Boolean(this.d.speaking?.()), busy: Boolean(this.d.busy?.()) });
    if (!dec) return null;
    const label = dec.target.kind === 'slide' ? 'شريحة جديدة على الشاشة' : `${itemLabel(dec.target)} جديد على الشاشة`;
    if (dec.type === 'chip') {
      this.d.note?.(`proactive: chip for ${dec.target.id} (${dec.options.map((o) => o.id).join(',')})`);
      this.d.chip.show({ target: dec.target, options: dec.options, title: label });
    } else {
      this.d.note?.(`proactive: did «${dec.option.id}» for ${dec.target.id} by itself (ينفذ)`);
      this.d.run(dec.option, dec);
    }
    return dec;
  }

  /** The chip's answer. */
  picked(id, offer) {
    this.gate.feedback(id);
    this.d.saveStats?.(this.gate.toJSON());
    const o = offer.options.find((x) => x.id === id);
    if (o) { this.d.note?.(`proactive: picked «${id}» for ${offer.target.id}`); this.d.run(o, offer); }
  }

  ignored(offer) {
    this.gate.feedback(null);
    this.d.saveStats?.(this.gate.toJSON());
    this.d.note?.(`proactive: chip for ${offer?.target?.id} ignored`);
  }
}
