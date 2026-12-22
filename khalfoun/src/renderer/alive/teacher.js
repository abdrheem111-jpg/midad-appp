// Khalfoun 5.13 «خلفون حي»: the teacher inside the explanation card. His living body stands on the
// card's own floor, beside what is being explained, and does what core/alive/director.js decides:
// throws a card up, pulls a table in by a rope, writes a word, circles a number, asks and waits.
// The card's painter (renderer/stage.js) keeps drawing every thing; here is only the bridge: what
// he does to a thing becomes how far it has appeared, where it is and how much of its mark is drawn.
//
// One transparent WebGL canvas over the card's canvas. When WebGL is missing, or calm mode is on, or
// the teacher said «بدون حركات», the card works exactly as before.

import { AliveStage } from './stage.js';
import { Act, createPlayer, frameOf } from '../../core/alive/act.js';
import { perform } from '../../core/alive/solve.js';
import { planBeat, planScene, planAsk, freshStep, newMemory, placeOn, boxesOf, sayTime, voicePace, LEVELS } from '../../core/alive/director.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Teacher {
  /** o: {box(src, opts) → layout box, digits(), dir(), level() → 0..2, sound(name), talking(), pixels(w, h) canvas maker (tests)} */
  constructor(o) { this.o = o; this.on = false; this.memory = newMemory(); this.last = new Map(); this.views = new Map(); }

  /** Puts him in the card. Returns false when he cannot live here (no WebGL). */
  mount(parent, { before = null } = {}) {
    try {
      const c = document.createElement('canvas'); c.className = 'live-teacher'; c.setAttribute('aria-hidden', 'true');
      if (before) parent.insertBefore(c, before); else parent.append(c); this.canvas = c;
      this.stage = new AliveStage(c, { clear: true, ratio: 1.5, keep: this.o.keep }); this.on = true; return true;
    } catch (err) { this.canvas?.remove(); this.canvas = null; this.on = false; this.o.note?.(`living teacher off: ${err?.message || err}`); return false; }
  }

  /** The card's size: his size, the floor, and the field that is left for the content. */
  resize(cw, ch) {
    const P = this.P = placeOn(cw, ch, this.o.dir?.() !== 'ltr'); for (const k of ['cw', 'ch', 'sc', 'W', 'H', 'floor', 'field', 'rtl', 'side', 'ux', 'uy']) this[k] = P[k];
    if (!this.on) return; this.stage.resize(cw, ch); this.stage.focus(P.view); this.stage.aim(1);
  }
  /** A PC that cannot keep up: fewer pixels. */
  lighter() { if (!this.on) return; this.stage.renderer.setPixelRatio(0.75); this.stage.resize(this.cw, this.ch); }
  /** Exactly over the card's own canvas. */
  place(canvas) { if (!this.canvas) return; Object.assign(this.canvas.style, { left: `${canvas.offsetLeft}px`, top: `${canvas.offsetTop}px`, width: `${this.cw}px`, height: `${this.ch}px` }); }

  /** A new explanation: he walks on, or simply is there. */
  start({ seed = 5 } = {}) {
    if (!this.on) return; this.memory = newMemory(); this.act = new Act({ box: this.o.box, dir: this.rtl ? 'rtl' : 'ltr', digits: this.o.digits?.() || 'arabic', seed, x: this.side * (this.W / 2 + 60) });
    this.act.o.bound = this.W / 2 - 62; this.act.talk = this.o.talking ? () => (this.o.talking() ? 0.55 + 0.45 * Math.sin((this.act.now_ || 0) * 19) * Math.sin((this.act.now_ || 0) * 7.3) : 0) : null;
    this.stage.load(this.act); this.main = this.stage.player; this.seed = seed; this.plan = null; this.t = 0; const s = this.act; s.c.yaw.to(0, -this.side * 0.9, 0); s.mood('happy');
  }

  /** A step begins: the director plans it from where he is right now. */
  beat(b, { painter, prev, cur, beats = 1, index = 0, about = '', subject = '' }) {
    if (!this.on) return; this.lesson(); this.index = index; const s = this.act; freshStep(s, this.main.t);
    const P = painter.layout(prev); const C = painter.layout(cur); const items = boxesOf(cur, C.rects, this.P); const before = boxesOf(prev, P.rects, this.P); const mf = b.moves?.length ? b.motionFrom ?? 1 : 1; this.t0 = this.main.t;
    this.mw = null; const B = { beat: b, about, subject, items, before, W: this.W, H: this.H, side: this.side, level: this.level(), beats, seed: this.seed, live: (id) => this.live(id), moveTime: (e) => { const d = Math.max(0.9, ((1 - mf) * b.ms) / 1000); this.mw = [this.t0 + e + 0.12, this.t0 + e + 0.12 + d]; return [e + 0.12, e + 0.12 + d]; } };
    this.painter = painter; try { this.plan = planBeat(s, B, this.memory); } catch (err) { this.fail(err); }
    this.added = new Set(b.added || []); this.removed = new Set(b.removed || []); this.read();
  }
  /** The class is asked something: what is new waits for the answer, he waits too. */
  ask(b, { painter, prev, about = '' }) { if (!this.on) return; this.lesson(); const s = this.act; freshStep(s, this.main.t); this.painter = painter; this.added = new Set(); this.removed = new Set(); this.mw = null; try { this.plan = planAsk(s, { beat: b, about, items: boxesOf(prev, painter.layout(prev).rects, this.P), W: this.W, H: this.H, side: this.side, level: this.level(), seed: this.seed }, this.memory, (b.askMs || 7000) / 1000); } catch (err) { this.fail(err); } this.read(); }
  /** The next picture of another kind of scene (bread, dates, the number line…): it draws itself, he presents it. */
  scene(b, { index = 0, beats = 1 } = {}) { if (!this.on) return; this.lesson(); const s = this.act; this.t0 = this.main.t; freshStep(s, this.main.t); this.mw = null; this.added = new Set(); this.removed = new Set(); this.beatNow = b; this.focusUnits = null; try { this.plan = planScene(s, { beat: b, items: new Map(), W: this.W, H: this.H, side: this.side, level: this.level(), beats, index, seed: this.seed, live: () => this.focusUnits || [-this.side * this.W * 0.16, this.H * 0.45] }, this.memory); } catch (err) { this.fail(err); } }
  askScene(b) { if (!this.on) return; this.lesson(); const s = this.act; this.t0 = this.main.t; freshStep(s, this.main.t); this.mw = null; this.added = new Set(); this.removed = new Set(); try { this.plan = planAsk(s, { beat: b, items: new Map(), W: this.W, H: this.H, side: this.side, level: this.level(), seed: this.seed }, this.memory, (b.askMs || 7000) / 1000); } catch (err) { this.fail(err); } }
  /** The card tells him where its picture is busy now (pixels). */
  busyAt(f) { this.focusUnits = f ? [this.ux(f.x), this.uy(f.y)] : null; }

  // ------------------------------------------------------------------ the big board: a living move with real numbers takes the whole card
  /** m: {id|own, c} from core/alive/solve.js. go: the move follows the one before it on the same board. */
  board(m, { go = false, say = '' } = {}) {
    if (!this.on) return; let s = this.boardAct; if (!go || !s || !this.settled || this.stage.act !== s) { const old = s; s = this.boardAct = new Act({ box: this.o.box, dir: this.rtl ? 'rtl' : 'ltr', digits: this.o.digits?.() || 'arabic', seed: this.seed || 5 }); s.talk = this.act?.talk || null; this.boardPlayer = createPlayer(s); this.stage.use(s, this.boardPlayer); if (old) this.stage.drop(old); }
    this.t0 = this.boardPlayer.t; s.trim(this.t0); this.mw = null; this.added = new Set(); this.removed = new Set(); let id = null; try { id = perform(s, m); } catch (err) { this.fail(err); return; }
    this.plan = { did: [id], end: s.end }; const talk = sayTime(say); this.rate = say && !go ? clamp((s.end - this.t0) / Math.max(5, talk * 2.4), 1, 1.35) : 1; // a long move beside a short line goes a little quicker
     this.stage.room(true); this.stage.focus(this.boardView(s, m, go));
  }
  /** What the camera shows: the whole board, or just the part the move uses. */
  boardView(s, m, go) { const full = { x: 0, y: 275, w: 1120, h: 640 }; if (go) return full; try { const t = new Act({ box: this.o.box, dir: this.rtl ? 'rtl' : 'ltr', digits: this.o.digits?.() || 'arabic', seed: this.seed || 5 }); perform(t, m); const f = frameOf(t, { minW: 860, minH: 500 }); return f.w > 1160 || f.h > 680 ? full : f; } catch { return full; } }
  /** Back from the big board to the lesson. */
  lesson() { if (!this.on || this.stage.act === this.act) return; this.stage.use(this.act, this.main); this.stage.room(false); this.stage.focus(this.P.view); this.stage.aim(1); }
  get onBoard() { return Boolean(this.on && this.boardAct && this.stage.act === this.boardAct); }
  /** He asks the class from the big board: a big question mark, and he waits. */
  boardAsk(b, m) {
    if (!this.on) return; if (!this.onBoard) this.board(m || { own: 'blank', c: {} }); const s = this.boardAct; const P = this.boardPlayer; if (!this.settled) return; this.t0 = P.t; s.trim(P.t); const q = s.text('؟', { head: (s.now?.y || 0) > 280 ? [-s.D * 78, 34, 0] : [0, 92, 0] }, { size: 110, color: 'sun', show: false, flat: true }); s.show(q, 0.3); s.sfx('pop'); s.wobble(q, 0.1, 0.7);
    this.mw = null; this.added = new Set(); this.removed = new Set(); try { this.plan = planAsk(s, { beat: b, items: new Map(), W: 1120, H: 630, side: s.x < 0 ? -1 : 1, level: this.level(), seed: this.seed, stay: true }, this.memory, (b.askMs || 7000) / 1000); } catch (err) { this.fail(err); } s.hide(q, 0.2, { how: 'shrink' });
  }
  fail(err) { this.o.note?.(`living teacher step failed: ${err?.message || err}`); const s = this.stage.act; s.trim(this.stage.player.t); for (const [id, q] of s.objs) if (q.kind === 'ghost') s.objs.delete(id); s.home(); this.plan = { did: [], end: s.t }; this.failed = (this.failed || 0) + 1; }
  level() { return clamp(Number(this.o.level?.() ?? LEVELS.normal), 0, 2); }

  /** Moves him on by dt seconds and draws him. hold: the step stands still (paused, or waiting for his voice). */
  /** A piece of his voice is about to sound: his hands keep time with it. */
  follow(line, share, ms) { this.pace = voicePace(line, share, ms); }
  tick(dt, { hold = false, draw = true } = {}) {
    if (!this.on || !this.act) return; this.act.now_ = (this.act.now_ || 0) + dt; const ev = this.stage.render(dt * (this.onBoard ? this.rate || 1 : this.pace || 1), { hold, draw }); for (const e of ev) if (e.type === 'sfx') this.o.sound?.(e.name); this.read();
  }
  read() { this.last.clear(); const things = this.stage.last?.things || []; for (const th of things) if (th.kind === 'ghost') this.last.set(th.id, th); }
  /** Seconds since the step began. */
  get since() { return this.stage?.player ? this.stage.player.t - this.t0 : 0; }
  /** The step's acting is over (the card may go on). */
  get settled() { return !this.on || !this.plan || this.stage.player.t >= this.plan.end - 0.05; }

  /** «كمل»: what is left of the step's acting is done at once. */
  finish() { for (let n = 0; n < 60 && this.on && !this.settled; n += 1) this.stage.render(1, { draw: false }); this.read(); }

  // ------------------------------------------------------------------ what the painter asks
  g(id) { return this.act.objs.get(id); }
  /** How far a thing that came in this step has appeared (0..1). */
  appear(id) { const o = this.g(id); if (!o) return this.added.has(id) ? 1 : undefined; const q = this.last.get(id); return q ? clamp(q.k, 0, 1) * (q.op > 0.02 ? 1 : 0) : 0; }
  /** How he is holding or throwing it: a transform about its middle in pixels, or null when it is at rest. */
  view(id) {
    const o = this.g(id); if (!o?.rest) return null; const q = this.last.get(id); if (!q) return this.added.has(id) ? { dx: 0, dy: 0, r: 0, s: 1, sx: 1, sy: 1, a: 0 } : null;
    const v = { dx: (q.p[0] - o.rest.x) * this.sc, dy: -(q.p[1] - o.rest.y) * this.sc, r: -q.rot, s: q.s, sx: q.sx, sy: q.sy, a: clamp(q.op, 0, 1) }; return Math.abs(v.dx) < 0.4 && Math.abs(v.dy) < 0.4 && Math.abs(v.r) < 0.003 && Math.abs(v.s - 1) < 0.003 && Math.abs(v.sx - 1) < 0.003 && Math.abs(v.sy - 1) < 0.003 && v.a > 0.995 ? null : v;
  }
  /** How much of the mark on a thing is drawn. */
  mark(id) { const o = this.g(`mark:${id}`); if (!o) return 1; const q = this.last.get(`mark:${id}`); return q ? clamp(q.k, 0, 1) : 0; }
  /** Progress of the step's own acting (a term joins another…), 0..1. */
  motion() { if (!this.mw) return this.plan ? 0 : 1; return clamp((this.main.t - this.mw[0]) / (this.mw[1] - this.mw[0]), 0, 1); }
  /** Where a thing is now, in his units (his hand leads it). */
  live(id) { const r = this.painter?.liveRect?.(id); return r ? [this.ux(r.x + r.w / 2), this.uy(r.y + r.h / 2)] : null; }

  close() { if (!this.on) return; this.on = false; try { this.stage.dispose(); } catch { /* the context is gone already */ } this.canvas?.remove(); this.canvas = null; this.act = null; this.plan = null; }
}
export { createPlayer };
