// Khalfoun 5.13 «خلفون حي»: the director. A move (core/alive/moves/*.js) is a short script that
// calls verbs like walk, look, grab, carry, write, pull, stamp. Each verb adds keys to a timeline
// with the craft already inside it: the eyes go first, there is a small wind-up, the hand arcs and
// touches, heavy things leave the ground late, things settle, he glances at the class. The same
// timeline can be played, scrubbed for a film strip, or measured in a test.
//
// Pure: no DOM and no three.js. Sizes of written maths come from an injected `box(src, opts)`
// (renderer: core/math-layout.js with the real font; tests: the same with estimated widths).
//
// Stage units: x −560..560, floor y = 0, top y = 630. Things on the board live at z = 0, he stands
// at z = 60. s.D is the reading direction of the maths (−1: right to left, the default).

import { add, sub, scale, len, norm, clamp } from '../arm-ik.js';
import { SIZE, SIDE, MOODS, spring, createRig } from './pose.js';
import { strokesOf } from './strokes.js';
import { PROPS } from './props.js';

export const STAGE = Object.freeze({ w: 1120, h: 630, floor: 0, line: 215, z: 60, home: 430 });
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// ------------------------------------------------------------------ easing (peak speed before the middle: hands never move evenly)
const jerk = (s) => s * s * s * (10 + s * (6 * s - 15));
export const EASE = Object.freeze({
  lin: (u) => u,
  io: (u) => jerk(u ** 0.86),
  soft: (u) => u * 0.62 + jerk(u) * 0.38,
  out: (u) => 1 - (1 - u) ** 3,
  in: (u) => u * u * u,
  heavy: (u) => jerk(u ** 1.35), // slow to leave the ground
  back: (u) => { const c = 1.55; const v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v; }, // a little too far, then home
  elastic: (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.cos(u * 13) * Math.exp(-5.2 * u)),
  bounce: (u) => { const n = 7.5625; if (u < 1 / 2.75) return n * u * u; if (u < 2 / 2.75) { const v = u - 1.5 / 2.75; return n * v * v + 0.75; } if (u < 2.5 / 2.75) { const v = u - 2.25 / 2.75; return n * v * v + 0.9375; } const v = u - 2.625 / 2.75; return n * v * v + 0.984375; },
});
const E = (e) => EASE[e] || EASE.io;

// ------------------------------------------------------------------ channels
/** A number over time. Later keys win; a key starts from wherever the value is at its start. */
class Num {
  constructor(v) { this.v0 = v; this.k = []; this.b = []; }
  to(t, v, d = 0, e = 'io') { const s = { t, v, d: Math.max(0, d), e, a: undefined }; let i = this.k.length; while (i && this.k[i - 1].t > t) i -= 1; this.k.splice(i, 0, s); for (let j = i; j < this.k.length; j += 1) this.k[j].a = undefined; return this; }
  /** A bump on top of the keys: amp × sin(πu)·cos(2π·f·t) for a tremble, a nod, a shake. */
  bump(t, d, amp, f = 0) { this.b.push({ t, d, amp, f }); return this; }
  base(t, upto = this.k.length) {
    for (let i = upto - 1; i >= 0; i -= 1) {
      const s = this.k[i]; if (s.t > t) continue;
      if (s.d <= 0 || t >= s.t + s.d) return s.v;
      s.a ??= this.base(s.t, i); return mix(s.a, s.v, E(s.e)((t - s.t) / s.d));
    }
    return this.v0;
  }
  at(t) { let v = this.base(t); for (const p of this.b) if (t > p.t && t < p.t + p.d) { const u = (t - p.t) / p.d; v += p.amp * (p.f ? Math.sin(2 * Math.PI * p.f * (t - p.t)) * Math.sin(Math.PI * u) : Math.sin(Math.PI * u)); } return v; }
  get end() { return this.k.reduce((m, s) => Math.max(m, s.t + s.d), 0); }
}
/** A point over time. Its targets are refs, so a hand can hold a moving thing and a thing a moving hand. */
class Vec {
  constructor(r) { this.r0 = r; this.k = []; }
  to(t, r, d = 0, e = 'io', arc = 0, path = null) { const s = { t, r, d: Math.max(0, d), e, arc, path }; let i = this.k.length; while (i && this.k[i - 1].t > t) i -= 1; this.k.splice(i, 0, s); return this; }
  at(t, env, upto = this.k.length, depth = 0) {
    for (let i = upto - 1; i >= 0; i -= 1) {
      const s = this.k[i]; if (s.t > t) continue;
      const u = s.d <= 0 ? 1 : clamp((t - s.t) / s.d, 0, 1);
      if (s.path) return s.path(E(s.e)(u), env);
      const b = resolve(s.r, t, env); if (u >= 1 || depth > 6) return b;
      const a = this.from(s, i, t, env, depth); const k = E(s.e)(u); const p = mix3(a, b, k);
      if (s.arc) { const h = 4 * k * (1 - k); if (Array.isArray(s.arc)) return add(p, scale(s.arc, h)); p[1] += s.arc * h; }
      return p;
    }
    return resolve(this.r0, t, env);
  }
  /** Where the key before was heading, frozen at how far it had got but still following its refs. */
  from(s, i, t, env, depth) {
    for (let j = i - 1; j >= 0; j -= 1) {
      const q = this.k[j]; const u = q.d <= 0 ? 1 : clamp((s.t - q.t) / q.d, 0, 1);
      if (q.path) return q.path(E(q.e)(u), env);
      if (u >= 1) return resolve(q.r, t, env);
      return this.at(s.t, env, i, depth + 1);
    }
    return resolve(this.r0, t, env);
  }
}
class Step { constructor(v) { this.v0 = v; this.k = []; } to(t, v) { let i = this.k.length; while (i && this.k[i - 1].t > t) i -= 1; this.k.splice(i, 0, { t, v }); return this; } at(t) { for (let i = this.k.length - 1; i >= 0; i -= 1) if (this.k[i].t <= t) return this.k[i].v; return this.v0; } }

/** A ref → a point: [x,y,z] · {rest:'R'} · {obj:id, off} · {hand:'R', off} · {hands: off} · {head: off} · {root: off} · {chest: off} · {fn}. */
function resolve(r, t, env) {
  if (Array.isArray(r)) return r;
  if (r.fn) return r.fn(t, env);
  const o = r.off || [0, 0, 0];
  if (r.rest) return add(env.rest(r.rest), o);
  if (r.obj) return add(env.obj(r.obj, t), o);
  if (r.hand) return add(env.grip(r.hand), o);
  if (r.hands) return add(scale(add(env.grip('R'), env.grip('L')), 0.5), r.hands);
  if (r.head) return add(env.head, r.head);
  if (r.root) return add(env.root, r.root);
  if (r.chest) return add(env.chest, r.chest);
  return [0, 0, 0];
}

// ------------------------------------------------------------------ colours of the stage
export const INKS = Object.freeze({ chalk: '#FFF7E3', sun: '#FFC93C', mint: '#7BE3B0', coral: '#FF8A73', sky: '#8FD3FF', dim: '#7FA7A6', night: '#12454D' });

const NUMS = { x: STAGE.home, y: 0, ground: 0, z: STAGE.z, yaw: 0, lean: 0, bow: 0, twist: 0, hip: 0, sq: 1, shift: 0, roll: 0, nod: 0, effort: 0, talk: 0, cap: 0, swing: 0, footR: 0, footL: 0 };
const OBJ_NUMS = { rot: 0, rx: 0, ry: 0, s: 1, sx: 1, sy: 1, op: 1, k: 1, sag: 0, w: 0 };

export class Act {
  /** o: {box(src, {size, dir, digits}) → layout box, dir: 'rtl'|'ltr', digits, seed, x} */
  constructor(o = {}) {
    this.o = { dir: 'rtl', digits: 'arabic', seed: 5, ...o };
    this.D = this.o.dir === 'ltr' ? 1 : -1; // reading direction on the screen
    this.t = 0; this.n = 0;
    this.c = Object.fromEntries(Object.entries(NUMS).map(([k, v]) => [k, new Num(v)]));
    if (o.x !== undefined) this.c.x.v0 = o.x;
    this.hand = {}; this.feet = {};
    for (const k of ['R', 'L']) {
      this.hand[k] = { p: new Vec({ rest: k }), shape: new Step('relaxed'), fingers: new Step(null), palm: new Step(null), pole: new Step(null), steady: new Step(false), stretch: new Step(1.32) };
      this.feet[k] = new Vec({ root: [SIDE[k] * SIZE.stance, 0, 0] });
    }
    this.look_ = new Vec('class'); this.look_.r0 = { fn: () => null }; this.mood_ = new Step('calm'); this.focus_ = new Step(false);
    this.objs = new Map(); this.events = []; this.lines = [];
    let a = this.o.seed >>> 0; this.rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------------------------------------------------------------- time
  wait(d) { this.t += d; return this; }
  /** Runs parts side by side: each starts now; the cursor ends at the latest one. */
  par(...fns) { const t0 = this.t; let end = t0; for (const f of fns) { this.t = t0; f(this); end = Math.max(end, this.t); } this.t = end; return this; }
  /** Does something at now + dt without moving the cursor. */
  aside(dt, f) { const t0 = this.t; this.t = t0 + dt; f(this); this.t = t0; return this; }
  at(name) { return this.c[name].at(this.t); }
  get x() { return this.c.x.at(this.t); }
  ev(type, data = {}, dt = 0) { this.events.push({ t: this.t + dt, type, ...data }); return this; }
  sfx(name, dt = 0) { return this.ev('sfx', { name }, dt); }
  /** He says it: subtitle and voice; his mouth moves about as long as it takes to say. */
  say(text, { d, dt = 0 } = {}) {
    const dur = d ?? clamp(0.35 + Array.from(String(text)).length * 0.062, 0.6, 4.5);
    this.ev('say', { text: this.fm(text), d: dur }, dt); this.c.talk.to(this.t + dt, 1, 0.08).to(this.t + dt + dur, 0, 0.12); return dur;
  }
  /** The timeline may stop here until his voice has finished (he keeps breathing and blinking). */
  sync() { return this.ev('sync'); }

  // ---------------------------------------------------------------- body
  mood(name, dt = 0) { if (MOODS[name]) this.mood_.to(this.t + dt, name); return this; }
  effort(v, d = 0.2) { this.c.effort.to(this.t, v, d); return this; }
  /** Any of lean, bow, twist, hip, sq, shift, roll, yaw, y… to new values. Moves the cursor unless async. */
  pose(p, d = 0.3, { e = 'io', dt = 0, async = false } = {}) {
    for (const [k, v] of Object.entries(p)) this.c[k]?.to(this.t + dt, v, d * (k === 'yaw' ? 1.1 : k === 'hip' ? 0.95 : 1), e);
    if (!async) this.t += dt + d; return this;
  }
  straight(d = 0.35, o = {}) { this.effort(0, 0.3); return this.pose({ lean: 0, bow: 0, twist: 0, hip: 0, sq: 1, shift: 0, roll: 0 }, d, o); }
  /** The body turns: −1 the screen's left … 0 the class … 1 the screen's right. */
  face(dir, d = 0.35, o = {}) {
    if (this.t === 0) { this.c.yaw.to(0, clamp(dir, -1.15, 1.15) * 1.02, 0); return this; }
    const yaw = clamp(dir, -1.15, 1.15) * 1.02; const from = this.at('yaw'); const big = Math.abs(yaw - from) > 0.5;
    if (big) { this.c.hip.bump(this.t, d, 3); this.foot(from < yaw ? 'L' : 'R', 0.05, d * 0.5); this.foot(from < yaw ? 'R' : 'L', d * 0.45, d * 0.5); }
    return this.pose({ yaw }, d, { async: true, ...o });
  }
  /** A foot lifts and goes down again under him (a shuffle, a turn). */
  foot(k, dt = 0, d = 0.2, h = 7) { const f = this.feet[k]; f.to(this.t + dt, { root: [SIDE[k] * SIZE.stance, 0, 0] }, d, 'io', h); return this; }
  /** Feet apart (k × the usual), planted where he stands. */
  stance(k = 1.6, d = 0.22, { lead = 0 } = {}) {
    const x = this.x; const z = this.at('z'); const g = this.at('ground');
    this.feet.R.to(this.t, [x - SIZE.stance * k + lead, g, z + 5], d, 'io', 6); this.feet.L.to(this.t + 0.05, [x + SIZE.stance * k + lead, g, z - 5], d, 'io', 6); return this;
  }
  feetHome(d = 0.2) { for (const [i, k] of ['R', 'L'].entries()) this.foot(k, i * 0.08, d); return this; }
  nod(n = 1, amp = 0.16) { this.c.nod.bump(this.t, 0.26 * n, amp, n > 1 ? 1 / 0.26 : 0); return this; }
  shakeHead(n = 2) { const t = this.t; for (let i = 0; i < n; i += 1) this.c.twist.bump(t + i * 0.22, 0.22, i % 2 ? -0.12 : 0.12); this.c.roll.bump(t, 0.22 * n, 0.07, 1 / 0.24); return this; }

  // ---------------------------------------------------------------- eyes
  /** The eyes (and the head after them) go to a thing, a point, 'class', 'up', 'down', or a hand. */
  look(target, { dt = 0, off } = {}) {
    const r = this.refOf(target, off); this.look_.to(this.t + dt, r, 0); return this;
  }
  refOf(x, off) {
    if (x === 'class' || x == null) return { fn: () => null };
    if (x === 'up') return { head: [this.D * 60, 160, 160] };
    if (x === 'down') return { root: [this.D * 40, 0, 120] };
    if (x === 'R' || x === 'L') return { hand: x, off };
    if (Array.isArray(x)) return x.length === 2 ? [...x, 0] : x;
    if (x.id) return { obj: x.id, off };
    if (x.toks) { const l = x; return { fn: (t, env) => mix3(env.obj(l.toks[0].id, t), env.obj(l.toks[l.toks.length - 1].id, t), 0.5) }; }
    return x;
  }
  /** A quick look at the class and back to what he was doing. Moves the cursor only if wait. */
  glance({ hold = 0.6, mood = null, wait = false, back = true } = {}) {
    const t = this.t; const prev = [...this.look_.k].reverse().find((s) => s.t <= t)?.r; const pm = this.mood_.at(t);
    this.look_.to(t, { fn: () => null }, 0); if (mood) this.mood_.to(t + 0.05, mood);
    if (back && prev) { this.look_.to(t + hold, prev, 0); if (mood) this.mood_.to(t + hold, pm); }
    if (wait) this.t += hold; return this;
  }

  // ---------------------------------------------------------------- walking and jumping
  /**
   * Walks to x: he turns, his weight shifts, planted steps, arms swinging, then he settles.
   * v: 'stroll' | 'go' | 'scurry' | 'heavy' | 'tiptoe'. face: where he ends up looking (0 the class).
   */
  walk(x, { v = 'go', face = null, back = false, turn = true, keepLook = false } = {}) {
    const x0 = this.x; const lim = this.o.bound || 545; const dx = clamp(x, -lim, lim) - x0; const dir = Math.sign(dx) || 1; const dist = Math.abs(dx);
    if (dist < 5) { if (face !== null) this.face(face, 0.25); return this; }
    const P = { stroll: [44, 0.36, 8, 0.8], go: [54, 0.27, 10, 1], scurry: [50, 0.18, 9, 0.7], heavy: [34, 0.36, 6, 0.35], tiptoe: [36, 0.34, 16, 0.2] }[v] || [54, 0.27, 10, 1];
    const n = Math.max(1, Math.round(dist / P[0])); const st = P[1]; const L = dx / n; const y = this.at('ground'); const z = this.at('z');
    if (!back && turn && !keepLook) this.look([x0 + dx + dir * 260, 170, 160]);
    if (turn) { this.c.yaw.to(this.t, (back ? -dir : dir) * 1.0, 0.24); this.c.lean.to(this.t, dir * (back ? -0.02 : v === 'scurry' ? 0.16 : 0.07), 0.25); }
    if (v === 'tiptoe') { this.c.hip.to(this.t, 7, 0.25); this.c.bow.to(this.t, 0.16, 0.25); }
    const t0 = this.t + 0.07; const T = n * st;
    let lead = dir > 0 ? 'L' : 'R'; const other = { R: 'L', L: 'R' };
    this.c.x.to(t0, x0 + dx, T + 0.05, 'soft');
    const lateral = turn ? 5 : SIZE.stance;
    for (let i = 0; i < n; i += 1) {
      const k = lead; const last = i === n - 1; const tx = x0 + L * (i + 1) + (last ? SIDE[k] * SIZE.stance * 0.9 : L * 0.42);
      this.feet[k].to(t0 + i * st, [tx, y, z + (turn ? -SIDE[k] * dir * lateral : 0)], st * 1.02, 'io', P[2]);
      this.c[`foot${k}`].bump(t0 + i * st, st, -0.42); // toes up in the swing
      this.c.hip.bump(t0 + (i + 0.55) * st, st * 0.8, v === 'heavy' ? 5 : 3.2); this.c.lean.bump(t0 + i * st, st, (i % 2 ? 1 : -1) * 0.03);
      this.c.swing.to(t0 + i * st, (k === 'L' ? -1 : 1) * P[3] * dir, st, 'soft');
      this.sfx(v === 'tiptoe' ? 'tip' : 'step', t0 - this.t + (i + 0.95) * st);
      lead = other[lead];
    }
    const te = t0 + T; const k2 = lead;
    this.feet[k2].to(te - st * 0.15, { root: [SIDE[k2] * SIZE.stance, 0, 0] }, st * 0.85, 'io', P[2] * 0.6);
    this.feet[other[k2]].to(te + st * 0.6, { root: [SIDE[other[k2]] * SIZE.stance, 0, 0] }, 0.12, 'io', 2);
    this.c.swing.to(te, 0, 0.3); this.c.lean.to(te - 0.08, 0, 0.32); if (v === 'tiptoe') { this.c.hip.to(te, 0, 0.3); this.c.bow.to(te, 0, 0.3); }
    if (face !== null) this.c.yaw.to(te - 0.05, clamp(face, -1.15, 1.15) * 1.02, 0.3);
    this.t = te + 0.16; return this;
  }
  /** Walks along a curve y(x) (a graph, a hill, a staircase): feet on the line, body leaning with it. */
  walkOn(fn, x1, { v = 118, lean = 0.6, face = 0.8 } = {}) {
    const x0 = this.x; const dir = Math.sign(x1 - x0) || 1; const T = Math.max(0.3, Math.abs(x1 - x0) / v); const t0 = this.t; const st = 0.3; const n = Math.max(1, Math.round(T / st));
    this.c.yaw.to(t0, dir * face, 0.25); this.c.x.to(t0, x1, T, 'lin'); const m = Math.max(6, Math.round(T / 0.1));
    for (let i = 1; i <= m; i += 1) { const x = mix(x0, x1, i / m); this.c.ground.to(t0 + (T * (i - 1)) / m, fn(x), T / m, 'lin'); const sl = Math.atan((fn(x + 4) - fn(x - 4)) / 8); this.c.lean.to(t0 + (T * (i - 1)) / m, -sl * 0.25 * 1 + dir * Math.abs(sl) * lean * 0.3, T / m, 'lin'); }
    for (const [j, k] of ['R', 'L'].entries()) for (let i = 0; i < n; i += 1) if (i % 2 === j) { const tx = clamp(mix(x0, x1, (i + 1.45) / n), Math.min(x0, x1), Math.max(x0, x1)); this.feet[k].to(t0 + (i * T) / n, [tx, fn(tx), this.at('z')], T / n, 'io', 10); this.c[`foot${k}`].bump(t0 + (i * T) / n, T / n, -0.4); this.c.hip.bump(t0 + ((i + 0.5) * T) / n, T / n, 3); this.sfx('step', (i * T) / n + T / n); }
    this.t = t0 + T; this.c.lean.to(this.t, 0, 0.3); for (const k of ['R', 'L']) this.feet[k].to(this.t, [x1 + SIDE[k] * 11, fn(x1 + SIDE[k] * 11), this.at('z')], 0.2, 'io', 5); return this;
  }
  /** Lifts the line up so he can work under it without covering it. */
  raise(l = this.now, y = 304, d = 0.4) { if (Math.abs(l.y - y) > 4) { this.moveLine(l, { y }, d); this.t += d; } return l; }

  /**
   * Where he starts: at the first move of a script he simply is there; after another move he walks.
   * depth: 'front' (in front of the board, beside the maths), 'behind' (behind numbers that stand on
   * the floor, so he can never cover them).
   */
  enter(x, { face = 0, depth = null } = {}) {
    const z = depth === 'behind' ? -78 : STAGE.z; const now = this.at('z');
    if (this.t === 0) { this.c.x.to(0, x, 0); this.c.z.to(0, z, 0); this.c.yaw.to(0, clamp(face, -1.15, 1.15) * 1.02, 0); return this; }
    if (Math.abs(now - z) > 2) this.c.z.to(this.t, z, 0.5); if (Math.abs(this.x - x) > 6) this.walk(x, { face }); else { this.face(face, 0.25); if (Math.abs(now - z) > 2) { this.foot('R', 0, 0.2); this.foot('L', 0.2, 0.2); this.wait(0.4); } } return this;
  }

  /** Goes and stands beside a thing (or a line): side −1 its left, 1 its right, or the nearer one. */
  goTo(o, { side = null, gap = 62, v = 'go', face = null } = {}) {
    const b = this.boundsOf(o); const s = side ?? (this.x < (b.x0 + b.x1) / 2 ? -1 : 1);
    return this.walk(s < 0 ? b.x0 - gap : b.x1 + gap, { v, face: face ?? -s * 0.55 });
  }
  /** Crouch, launch, hang, land, recover. to: a new x; h: how high; land: the ground he lands on. */
  jump({ h = 60, to = null, land = null, wind = 0.26, arms = true, hold = 0 } = {}) {
    const x0 = this.x; const g0 = this.at('ground'); const g1 = land ?? g0; const x1 = to ?? x0;
    const air = 0.3 + Math.sqrt(Math.max(h, 10)) * 0.026 + hold;
    this.c.hip.to(this.t, 20, wind, 'out'); this.c.sq.to(this.t, 0.88, wind, 'out'); this.c.bow.to(this.t, 0.28, wind);
    if (arms) for (const k of ['R', 'L']) if (!this.busy(k)) this.hand[k].p.to(this.t, { chest: [SIDE[k] * 46, -50, -30] }, wind);
    this.t += wind;
    const t = this.t; this.sfx('jump');
    this.c.hip.to(t, 0, 0.07, 'out'); this.c.sq.to(t, 1.15, 0.08, 'out').to(t + air * 0.35, 1.02, air * 0.4); this.c.bow.to(t, -0.04, 0.12);
    this.c.y.to(t, 0, 0);
    this.yPath(t, air, g0, g1, h);
    if (x1 !== x0) { this.c.x.to(t, x1, air, 'lin'); this.c.lean.to(t, Math.sign(x1 - x0) * 0.14, 0.15).to(t + air * 0.6, 0, 0.2); }
    for (const [i, k] of ['R', 'L'].entries()) { this.feet[k].to(t + i * 0.02, { root: [SIDE[k] * (SIZE.stance + 4), -6 + i * 8, 0] }, 0.12).to(t + air - 0.08, { root: [SIDE[k] * SIZE.stance, 0, 0] }, 0.08); this.c[`foot${k}`].to(t, 0.5, 0.12).to(t + air - 0.08, 0, 0.08); if (arms && !this.busy(k)) this.hand[k].p.to(t, { chest: [SIDE[k] * 74, 62, 12] }, 0.16, 'out').to(t + air, { rest: k }, 0.35); }
    this.t = t + air; this.c.ground.to(this.t, g1); this.sfx('land');
    this.c.hip.to(this.t, 17, 0.07, 'out').to(this.t + 0.09, 0, 0.32, 'back'); this.c.sq.to(this.t, 0.86, 0.07, 'out').to(this.t + 0.08, 1, 0.3, 'back'); this.c.bow.to(this.t, 0.2, 0.07).to(this.t + 0.1, 0, 0.3);
    this.puff(x1, g1); this.t += 0.22; return this;
  }
  yPath(t, d, g0, g1, h) { this.air ??= []; this.air.push({ t, d, g0, g1, h: Math.max(h, g1 - g0 + 14) }); }
  busy(k) { const s = [...this.hand[k].p.k].reverse().find((q) => q.t <= this.t); return Boolean(s && !s.r?.rest); }

  // ---------------------------------------------------------------- hands
  /** A hand goes somewhere. shape: the fingers on arrival; arc: how high it swings on the way. */
  reach(k, target, { d = 0.34, shape = null, arc = 10, e = 'io', dt = 0, fingers, palm, off, async = false, wind = 0, pole, steady, stretch } = {}) {
    if (k === 'B') { this.reach('R', target.R || target, { d, shape, arc, e, dt, fingers, palm, off, async: true, wind, pole, steady, stretch }); this.reach('L', target.L || target, { d, shape, arc, e, dt: dt + 0.03, fingers, palm, off, async: true, wind, pole, steady, stretch }); if (!async) this.t += dt + d + wind; return this; }
    const h = this.hand[k]; const t = this.t + dt;
    let r = target === 'rest' ? { rest: k } : this.refOf(target, off); if (Array.isArray(r) && r.length === 2) r = [...r, 30];
    if (wind) { const a = new Vec(h.p.r0); a.k = h.p.k.filter((q) => q.t <= t); h.p.to(t, { fn: (tt, env) => add(a.at(t, env), [0, -9, 9]) }, wind); }
    h.p.to(t + wind, r, d, e, arc);
    if (shape) { h.shape.to(t + wind + d * 0.35, shape === 'grip' || shape === 'hold' ? 'open' : shape); h.shape.to(t + wind + d * 0.92, shape); }
    if (target === 'rest') { h.shape.to(t + wind + d * 0.3, 'relaxed'); h.fingers.to(t + wind + 0.05, null); h.palm.to(t + wind + 0.05, null); h.pole.to(t + wind + 0.05, null); h.stretch.to(t + wind + d, 1.32); h.steady.to(t, false); }
    if (fingers !== undefined) h.fingers.to(t + wind + d * 0.2, fingers); if (palm !== undefined) h.palm.to(t + wind + d * 0.2, palm); if (pole !== undefined) h.pole.to(t + wind + d * 0.2, pole);
    if (steady !== undefined) h.steady.to(t, steady); if (stretch !== undefined) h.stretch.to(t, stretch);
    if (!async) this.t = t + wind + d; return this;
  }
  rest(k = 'B', d = 0.42, o = {}) { for (const q of k === 'B' ? ['R', 'L'] : [k]) this.reach(q, 'rest', { d, arc: 4, async: true, dt: q === 'L' && k === 'B' ? 0.06 : 0, ...o }); return this; }
  shape(k, name, dt = 0) { for (const q of k === 'B' ? ['R', 'L'] : [k]) this.hand[q].shape.to(this.t + dt, name); return this; }
  /** The hand on the side of a point: R when it is on the screen's left of him. */
  near(x) { return x < this.x ? 'R' : 'L'; }
  /** Points at a thing with the near hand: eyes, wind-up, a clear stroke, and it stays. */
  point(target, { k = null, d = 0.24, off = null, taps = 0, reach = null, dist = 24 } = {}) {
    const p = this.posOf(target); const h = k || this.near(p[0]); const side = Math.sign(p[0] - this.x) || 1;
    this.look(target); this.c.lean.to(this.t + 0.12, side * 0.09, 0.25);
    const at = add(p, off || [-side * dist, 0, 34]); void reach;
    this.reach(h, at, { d, wind: 0.13, arc: 8, shape: 'point', e: 'back', fingers: norm(sub(add(p, [0, 0, 20]), [this.x, 140, STAGE.z])) });
    for (let i = 0; i < taps; i += 1) { this.hand[h].p.to(this.t, add(at, [side * 9, 0, 0]), 0.08, 'out').to(this.t + 0.09, at, 0.11); this.sfx('tap', 0.08); this.t += 0.24; }
    return h;
  }

  // ---------------------------------------------------------------- things
  /** Makes a thing. kind + options go to the painter (renderer/alive/things.js). Returns its handle. */
  obj(kind, o = {}, at = [0, 0, 0], ch = {}) {
    const id = `${kind}${(this.n += 1)}`; const c = Object.fromEntries(Object.entries(OBJ_NUMS).map(([k, v]) => [k, new Num(ch[k] ?? v)]));
    const h = { id, kind, o, t0: this.t, pos: new Vec(at.length === 2 ? [...at, 0] : at), c, color: new Step(o.color || null), show: new Step(ch.show ?? true), attach: [], w: o.w || 40, h: o.h || 40 };
    if (this.t > 0) h.show.v0 = false; h.show.to(this.t, ch.show ?? true); if (ch.show === false) h.show.v0 = false;
    this.objs.set(id, h); return h;
  }
  /** A prop from the cupboard (core/alive/props.js), or {parts: […]} of your own. at = its own origin. */
  prop(name, at, { show = true, w, h, label = null, labelSize = 44, labelAt = null, labelColor = null, ch = {}, ...o } = {}) {
    const parts = o.parts || PROPS[name]({ ...o, ...(w ? { w } : {}), ...(h ? { h } : {}) }); const extra = label === null ? {} : { label: this.o.box(String(label), { size: labelSize, dir: this.o.dir, digits: this.o.digits }), labelSize, labelAt, labelColor };
    return this.obj('solid', { name, parts, w: w || 60, h: h || 60, alpha: o.alpha, ...extra }, at, { show, ...ch });
  }
  /** Maths on paper, a sign, a plate. at = its middle. */
  card(src, at, { size = 60, show = true, bg, edge, pad, round, cw, ch, lines, color = '#153f47', ...o } = {}) { const box = this.boxOf(src, size); const p = pad ?? 22; return this.obj('card', { src: String(src), box, size, bg, edge, pad, round, cw, ch, lines, color, w: Math.max(cw || 0, box.w + p * 2), h: Math.max(ch || 0, box.asc + box.desc + p * 1.1), ...o }, at, { show }); }
  /** A rope, a string, a stiff pole between two ends (points, things, hands). sag: how much it hangs. */
  rope(a, b, { sag = 20, r = 3.4, color, stiff = false, show = true } = {}) { return this.obj('rope', { ends: [this.refOf(a), this.refOf(b)], r, stiff, color: color || undefined }, [0, 0, 0], { sag: stiff ? 0 : sag, show }); }
  /** A soft light or a highlighter bar behind a thing or a line. */
  glow(o, { color = 'sun', alpha = 0.3, soft = false, pad = 14, d = 0.25, from = null } = {}) { const b = this.boundsOf(o); const g = this.obj('glow', { w: b.w + pad * 2, h: b.h + pad * 1.2, color: INKS[color] || color, alpha, soft, from: from ?? -this.D }, [b.x, b.y - 2, -8], { k: 0 }); g.c.k.to(this.t, 1, d, 'out'); return g; }
  posOf(o, t = this.t) {
    if (Array.isArray(o)) return o.length === 2 ? [...o, 0] : o;
    if (o?.toks) { const b = this.boundsOf(o); return [(b.x0 + b.x1) / 2, b.y, 0]; }
    if (!o?.id) return [this.x, 150, STAGE.z];
    const env = { rest: (k) => [this.c.x.at(t) + SIDE[k] * 38, 66, STAGE.z + 9], grip: (k) => this.handAt(k, t), obj: (id) => this.posOf(this.objs.get(id), t), head: [this.c.x.at(t), 200 + this.c.ground.at(t), STAGE.z], root: [this.c.x.at(t), this.c.ground.at(t), STAGE.z], chest: [this.c.x.at(t), 122 + this.c.ground.at(t), STAGE.z] };
    return o.pos.at(t, env);
  }
  /** About where a hand is (for planning; the solver finds the real place). */
  handAt(k, t = this.t) {
    const x = this.c.x.at(t); const g = this.c.ground.at(t);
    const env = { rest: (q) => [x + SIDE[q] * 38, 66 + g, STAGE.z + 9], grip: () => [x, 100 + g, STAGE.z + 30], obj: (id) => this.posOf(this.objs.get(id), t), head: [x, 200 + g, STAGE.z], root: [x, g, STAGE.z], chest: [x, 122 + g, STAGE.z] };
    return this.hand[k].p.at(t, env);
  }
  boundsOf(o) {
    const list = o.toks || (Array.isArray(o) && o[0]?.id ? o : [o]);
    let x0 = 1e9; let x1 = -1e9; let y0 = 1e9; let y1 = -1e9;
    for (const q of list) { const p = this.posOf(q); const s = q.c ? q.c.s.at(this.t) : 1; const w = ((q.w || 0) / 2) * s; const h = ((q.h || 0) / 2) * s; x0 = Math.min(x0, p[0] - w); x1 = Math.max(x1, p[0] + w); y0 = Math.min(y0, p[1] - h); y1 = Math.max(y1, p[1] + h); }
    return { x0, x1, y0, y1, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }
  show(o, d = 0.2, { from = 'pop', dt = 0 } = {}) {
    for (const [i, q] of this.each(o).entries()) { const t = this.t + dt + i * 0.03; q.show.to(t, true); if (from === 'pop') q.c.s.to(t, 0.2, 0).to(t, 1, d, 'back'); else if (from === 'fade') q.c.op.to(t, 0, 0).to(t, 1, d); }
    return this;
  }
  hide(o, d = 0.18, { dt = 0, how = 'fade' } = {}) { for (const q of this.each(o)) { const t = this.t + dt; if (how === 'fade') q.c.op.to(t, 0, d); else q.c.s.to(t, 0, d, 'in'); q.show.to(t + d, false); } return this; }
  each(o) { return o.toks || (Array.isArray(o) ? o.flatMap((q) => this.each(q)) : [o]); }
  /** Moves a thing by itself: {x, y, z, rot, s, sx, sy, op, k…}. Never moves the cursor. */
  move(o, to, d = 0.4, { e = 'io', arc = 0, dt = 0 } = {}) {
    const t = this.t + dt; const p = this.posOf(o, t);
    if ('x' in to || 'y' in to || 'z' in to) o.pos.to(t, [to.x ?? p[0], to.y ?? p[1], to.z ?? p[2]], d, e, arc);
    for (const [k, v] of Object.entries(to)) if (o.c[k]) o.c[k].to(t, v, d, e); return this;
  }
  color(o, c, dt = 0) { for (const q of this.each(o)) q.color.to(this.t + dt, INKS[c] || c); return this; }
  /** A quick squash-and-pop, so the eye goes there. */
  pop(o, k = 0.16, d = 0.32, dt = 0) { for (const q of this.each(o)) q.c.s.bump(this.t + dt, d, k * q.c.s.at(this.t)); return this; }
  wobble(o, amp = 0.12, d = 0.6, dt = 0) { for (const q of this.each(o)) q.c.rot.bump(this.t + dt, d, amp, 3.2); return this; }

  /**
   * A hand (or both) takes hold of a thing: eyes, reach, touch, fingers close, a pause that grows
   * with the weight w (0 feather … 1 heavy). From then on the thing follows the real hand.
   */
  grab(k, o, { w = 0.2, d = 0.32, at = null, shape = 'hold', edge = null } = {}) {
    const p = this.posOf(o); const z = p[2] + 30; this.look(o);
    if (k === 'B') {
      const hw = (edge ?? Math.min(o.w * 0.5 * o.c.s.at(this.t), 62)); const pts = { R: [p[0] - hw, p[1] - 2, z], L: [p[0] + hw, p[1] - 2, z] };
      this.reach('B', pts, { d, shape: 'hold', arc: 6, palm: undefined, async: true }); this.hand.R.palm.to(this.t + d * 0.3, [1, 0, 0]); this.hand.L.palm.to(this.t + d * 0.3, [-1, 0, 0]);
      this.t += d + 0.03; this.held(o, 'B', [0, 2, -30 + 4], w);
    } else {
      const off = at || [0, -(o.h || 30) * 0.3, 0]; this.reach(k, add([p[0], p[1], z], off), { d, shape, arc: 8 });
      this.held(o, k, sub(p, add([p[0], p[1], z], off)).map((v, i) => (i === 2 ? v + 6 : v)), w);
    }
    this.pop(o, -0.05, 0.16); this.sfx('grab'); this.t += 0.08 + 0.3 * w; return this;
  }
  held(o, k, off, w = 0.2) { o.pos.to(this.t, k === 'B' ? { hands: off } : { hand: k, off }, 0.1); o.grip = { k, off, w }; o.attach.push({ t: this.t, k }); o.c.w.to(this.t, w); }
  /** Moves the hands so the held thing goes to p: slow to start when heavy; the body helps. */
  carry(o, to, { d = null, arc = 0, e = null, async = false } = {}) {
    const g = o.grip; if (!g) return this; const p0 = this.posOf(o); const p = to.length === 2 ? [...to, p0[2]] : to; const w = g.w;
    const dur = d ?? 0.3 + 0.55 * w + len(sub(p, p0)) / 900; const ez = e || (w > 0.45 ? 'heavy' : 'io');
    if (g.k === 'B') { const hw = this.handSpan(); this.hand.R.p.to(this.t, sub([p[0] - hw, p[1], p[2]], g.off), dur, ez, arc); this.hand.L.p.to(this.t, sub([p[0] + hw, p[1], p[2]], g.off), dur, ez, arc); } else this.hand[g.k].p.to(this.t, sub(p, g.off), dur, ez, arc);
    if (!async) this.t += dur; return this;
  }
  handSpan() { const a = this.handAt('R'); const b = this.handAt('L'); return Math.abs(b[0] - a[0]) / 2 || 40; }
  /** Holds the thing against his body so he can walk with it: overhead, chest, shoulder or side. */
  hug(o, where = 'chest', { d = 0.4 } = {}) {
    const g = o.grip; if (!g) return this; const w = g.w; const hw = Math.min(o.w * 0.5 * o.c.s.at(this.t), 62);
    const C = { chest: [0, -26, 56], over: [0, 132 + (o.h || 40) * 0.32, 14], low: [0, -62, 58], side: [0, -20, 50] }[where] || [0, -26, 56];
    if (g.k === 'B') { for (const k of ['R', 'L']) { const pt = where === 'over' ? [SIDE[k] * Math.min(hw, 34), 118, 10] : [SIDE[k] * hw, C[1], C[2]]; this.hand[k].p.to(this.t, { chest: pt }, d + 0.35 * w, w > 0.45 ? 'heavy' : 'io'); if (where === 'over') { this.hand[k].palm.to(this.t + d * 0.4, [0, 1, 0]); this.hand[k].fingers.to(this.t + d * 0.4, [SIDE[k] * -0.25, 0.9, 0.3]); this.hand[k].shape.to(this.t + d * 0.4, 'flat'); } }
      if (where === 'over') { o.pos.to(this.t + (d + 0.35 * w) * 0.4, { hands: [0, (o.h || 40) * 0.42 + 6, -6] }, (d + 0.35 * w) * 0.6); g.off = [0, (o.h || 40) * 0.42 + 6, -6]; } } else this.hand[g.k].p.to(this.t, { chest: [SIDE[g.k] * 58, where === 'over' ? 118 : 6, 42] }, d);
    this.t += d + 0.35 * w; return this;
  }
  /** Bends and lifts with the legs: hips drop, a pause, the body goes first, then the thing. */
  heave(o, where = 'chest', { w = null } = {}) {
    const g = o.grip; const q = w ?? g?.w ?? 0.5; this.effort(q > 0.35 ? Math.min(1, q + 0.15) : 0, 0.15); if (q > 0.35) this.mood('effort');
    this.c.hip.to(this.t, 8 + 16 * q, 0.2); this.c.bow.to(this.t, 0.12 + 0.3 * q, 0.2); this.t += 0.12 + 0.22 * q;
    this.c.hip.to(this.t, 0, 0.3 + 0.5 * q, 'heavy'); this.c.bow.to(this.t, -0.05 - 0.07 * q, 0.35 + 0.5 * q, 'heavy'); this.t += 0.05 + 0.22 * q;
    this.sfx('heave'); return this.hug(o, where, { d: 0.34 });
  }
  /** Sets the held thing down at p and lets go; it settles, the hand stays a moment, then leaves. */
  put(o, p, { d = null, arc = 14, home = true, sound = 'place', e = null } = {}) {
    const g = o.grip; const at = p.length === 2 ? [...p, 0] : p; if (!g) { this.move(o, { x: at[0], y: at[1], z: at[2] }, d || 0.4); return this; }
    this.look(at); const w = g.w; const p0 = this.posOf(o); const dur = d ?? 0.32 + 0.3 * w + len(sub(at, p0)) / 1100;
    const hw = Math.min(o.w * 0.5 * o.c.s.at(this.t), 62); const ez = e || (w > 0.45 ? 'heavy' : 'io');
    if (g.k === 'B') { this.hand.R.p.to(this.t, [at[0] - hw, at[1] - 2, at[2] + 28], dur, ez, arc); this.hand.L.p.to(this.t, [at[0] + hw, at[1] - 2, at[2] + 28], dur, ez, arc); this.hand.R.palm.to(this.t + dur * 0.4, [1, 0, 0]); this.hand.L.palm.to(this.t + dur * 0.4, [-1, 0, 0]); this.hand.R.fingers.to(this.t + dur * 0.4, null); this.hand.L.fingers.to(this.t + dur * 0.4, null); o.pos.to(this.t, { hands: [0, 2, -28] }, dur * 0.7); } else this.hand[g.k].p.to(this.t, sub(at, g.off), dur, ez, arc);
    this.t += dur; o.pos.to(this.t, at, 0.07, 'out'); o.c.w.to(this.t, 0); this.free(o); this.sfx(sound);
    o.c.sy.to(this.t, 0.93, 0.06, 'out').to(this.t + 0.06, 1, 0.26, 'back'); if (w > 0.5) { this.c.hip.bump(this.t + 0.04, 0.3, 5); this.puff(at[0], at[1] - (o.h || 40) / 2); }
    this.effort(0, 0.3); this.shape(g.k, 'open', 0.03); this.t += 0.1; if (home) this.rest(g.k, 0.4); return this;
  }
  free(o) { o.attach.push({ t: this.t, k: null }); o.last = o.grip; o.grip = null; }
  /** Throws or tosses it: wind-up, release, a real arc (h above the higher end), and it lands at p. */
  toss(o, p, { h = 90, d = null, spin = 0, wind = 0.2, sound = 'whoosh', land = 'place', bounce = 0 } = {}) {
    const g = o.grip; const at = p.length === 2 ? [...p, 0] : p; const p0 = this.posOf(o); const dir = Math.sign(at[0] - p0[0]) || 1; const ks = g ? (g.k === 'B' ? ['R', 'L'] : [g.k]) : [];
    this.look(at); this.c.lean.to(this.t, -dir * 0.14, wind).to(this.t + wind, dir * 0.16, 0.12, 'out').to(this.t + wind + 0.3, 0, 0.35);
    for (const k of ks) { const q = this.handAt(k); this.hand[k].p.to(this.t, add(q, [-dir * 24, -16, 0]), wind).to(this.t + wind, add(q, [dir * 40, 46, 0]), 0.11, 'in'); this.hand[k].shape.to(this.t + wind + 0.08, 'open'); this.hand[k].p.to(this.t + wind + 0.42, { rest: k }, 0.4); }
    this.t += wind + 0.08; const t = this.t; const a = g ? add(p0, [dir * 28, 34, 0]) : p0; const T = d ?? 0.34 + Math.sqrt(Math.max(h, 1)) * 0.026 + Math.abs(at[0] - a[0]) / 2600;
    const top = Math.max(a[1], at[1]) + h; const up = Math.sqrt(top - a[1]); const dn = Math.sqrt(top - at[1]); const k = up / (up + dn || 1);
    o.pos.to(t, at, T, 'lin', 0, (u) => { const y = u < k ? top - (top - a[1]) * (1 - u / (k || 1)) ** 2 : top - (top - at[1]) * ((u - k) / (1 - k || 1)) ** 2; return [mix(a[0], at[0], u), y, mix(a[2], at[2], u)]; });
    if (spin) o.c.rot.to(t, o.c.rot.at(t) + spin * dir * -Math.PI * 2, T, 'lin'); if (g) this.free(o); this.sfx(sound); this.t = t + T;
    o.pos.to(this.t, at, 0); this.sfx(land); o.c.sy.to(this.t, 0.86, 0.05, 'out').to(this.t + 0.05, 1, 0.25, 'back'); if (bounce) { o.pos.to(this.t, [at[0] + dir * bounce * 0.4, at[1], at[2]], 0.28, 'lin', bounce); this.t += 0.28; } return this;
  }
  puff(x, y = 0, { n = 5, s = 1, color = '#E9D9B8' } = {}) { const o = this.obj('puff', { n, size: s, color, w: 10, h: 10 }, [x, y + 6, 70]); o.c.k.v0 = 0; o.c.k.to(this.t, 1, 0.5, 'out'); o.show.to(this.t + 0.5, false); return o; }
  burst(p, { n = 9, color = INKS.sun, r = 60, d = 0.5 } = {}) { const at = this.posOf(p); const o = this.obj('burst', { n, color, r, w: 10, h: 10 }, [at[0], at[1], 40]); o.c.k.v0 = 0; o.c.k.to(this.t, 1, d, 'out'); o.show.to(this.t + d, false); return o; }

  // ---------------------------------------------------------------- written maths
  /** ASCII maths → what the class sees (the layout engine turns digits and letters itself). */
  fm(text) { if (this.o.digits === 'latin') return String(text); return String(text).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]).replace(/\bx\b/g, 'س').replace(/\by\b/g, 'ص'); }
  /** The layout of one piece. A bracket on its own is turned to face what it holds when the line runs right to left (the layout itself turns < and ≤). */
  boxOf(src, size) {
    const one = String(src); const t = this.D < 0 ? ({ '(': ')', ')': '(' })[one] || one : one; const b = (x) => this.o.box(x, { size, dir: this.o.dir, digits: this.o.digits });
    return /^[+×÷]\s*[^\s=]/.test(t) ? sideBySide(b(t[0]), b(t.slice(1).trim()), size * 0.12, this.D) : b(t); // «÷3», «+5»: what is done to a side
  }
  /** One piece of maths as a thing with weight: a number, a sign, a fraction. */
  text(src, at, { size = 92, color = 'chalk', show = true, kind = 'text', ...o } = {}) {
    const box = this.boxOf(src, size); const w = box.w; const h = box.asc + box.desc;
    const q = this.obj(kind, { src: String(src), size, box, w: Math.max(w, 8), h, color: INKS[color] || color, ...o }, at, { show }); q.src = String(src); q.size = size; q.box = box; return q;
  }
  /**
   * A line of maths made of separate things, laid out in reading order round x. src: 'a|b|c' (pieces)
   * or an ordinary line cut at its signs. Returns {toks, src, x, y, size, find(part)}.
   */
  line(src, { x = -60, y = STAGE.line, size = 92, color = 'chalk', show = true, gap = 0.2, colors = {}, z = 0, max = 760 } = {}) {
    const parts = Array.isArray(src) ? src : cut(src); let sz = size;
    const wide = (q) => { const b = parts.map((p) => this.boxOf(p, q).w); return b.reduce((a, v) => a + v, 0) + gap * q * (parts.length - 1); };
    const W0 = wide(sz); if (W0 > max) sz *= max / W0; const W = wide(sz);
    let cx = x - (this.D * W) / 2; const toks = [];
    for (const p of parts) { const b = this.boxOf(p, sz); toks.push(this.text(p, [cx + (this.D * b.w) / 2, y, z], { size: sz, color: colors[p] || (/[xyسص]/.test(p) && !/[=(]/.test(p) ? 'sun' : color), show })); cx += this.D * (b.w + gap * sz); }
    const l = { toks, src: parts.join(''), parts, x, y, size: sz, w: W, find: (p) => (typeof p === 'number' ? toks[p < 0 ? toks.length + p : p] : toks.find((q) => q.src === p)) };
    this.lines.push(l); this.now = l; return l;
  }
  /** The line the class is on now if it is this one; otherwise it is put up (a move can follow any other). */
  have(src, o = {}) {
    const l = this.now; if (l && l.src === cut(src).join('') && l.toks.every((q) => q.show.at(this.t) && q.c.op.at(this.t) > 0.5)) return l;
    if (l) { this.hide(l, 0.2); } return this.line(src, o);
  }
  /** Makes these things, in this order, the line the class is on now. */
  become(toks, { x = null, y = null, size = null } = {}) { const b = this.boundsOf(toks); const l = { toks, src: toks.map((q) => q.src).join(''), parts: toks.map((q) => q.src), x: x ?? b.x, y: y ?? b.y, size: size ?? toks[0].size, w: b.w, find: (p) => (typeof p === 'number' ? toks[p < 0 ? toks.length + p : p] : toks.find((q) => q.src === p)) }; this.lines.push(l); this.now = l; return l; }
  /** Changes what a thing says (12 → 4): the old one shrinks away as the new one pops up in its place. */
  swap(o, src, { color = null, dt = 0, d = 0.3 } = {}) { const p = this.posOf(o, this.t + dt); const q = this.text(src, p, { size: o.size, color: color || o.color.at(this.t) || 'chalk', show: false }); this.hide(o, 0.12, { dt, how: 'shrink' }); this.show(q, d, { dt: dt + 0.06 }); return q; }
  /** Swaps one piece of the line for new maths and lets the rest of the line make room for it. */
  replace(o, src, { l = this.now, color = 'mint', d = 0.36 } = {}) { const q = this.swap(o, src, { color }); const toks = l.toks.flatMap((x) => (x === o ? [q] : [x])); const r = this.become(toks, { x: l.x, y: l.y, size: l.size }); this.settle(toks, { x: l.x, y: l.y, size: l.size, d, dt: 0.04, e: 'back' }); return q; }
  /** Walks out of the way so the whole line can be read, and turns to the class. */
  clear(l = this.now, { side = null, v = 'go', gap = 78, mood = 'happy' } = {}) { const b = this.boundsOf(l); const s = side ?? (this.x < b.x ? -1 : 1); const x = s < 0 ? b.x0 - gap : b.x1 + gap; this.rest('B', 0.35); this.straight(0.3, { async: true }); this.mood(mood); if (this.x > b.x0 - gap + 8 && this.x < b.x1 + gap - 8) this.walk(x, { v, face: -s * 0.3 }); else { this.face(-s * 0.3, 0.3); this.t += 0.25; } this.look('class'); return this; }

  /** Slides a whole line (its pieces keep their places). */
  moveLine(l, { y = l.y, x = l.x, k = 1 } = {}, d = 0.5, { dt = 0, e = 'io', arc = 0 } = {}) {
    for (const q of l.toks) { const p = this.posOf(q, this.t + dt); q.pos.to(this.t + dt, [x + (p[0] - l.x) * k, y + (p[1] - l.y) * k, p[2]], d, e, arc); q.c.s.to(this.t + dt, q.c.s.at(this.t + dt) * k, d, e); }
    l.x = x; l.y = y; return this;
  }
  /** Where the pieces of a line would stand if it were written again as these things, round x. */
  slots(widths, { x = -60, size = 92, gap = 0.2 } = {}) { const W = widths.reduce((a, v) => a + v, 0) + gap * size * (widths.length - 1); let cx = x - (this.D * W) / 2; return widths.map((w) => { const m = cx + (this.D * w) / 2; cx += this.D * (w + gap * size); return m; }); }
  /** Lets things walk to their places in a line: closes gaps after something left. */
  settle(things, { x = -60, y = null, size = 92, gap = 0.2, d = 0.45, dt = 0, e = 'io', stagger = 0.03 } = {}) { const s = this.slots(things.map((q) => q.w * q.c.s.at(this.t)), { x, size, gap }); things.forEach((q, i) => { const p = this.posOf(q); q.pos.to(this.t + dt + i * stagger, [s[i], y ?? p[1], 0], d, e); }); return this; }

  /**
   * He writes a line with his own hand: walks along it, the pen touches, follows every stroke and
   * uncovers the ink; short lifts between strokes; eyes on the tip; quiet body, never over the ink.
   * tool: 'pen' | 'chalk' | 'marker' | 'finger' | 'brush'.
   */
  write(l, { k = null, tool = 'marker', speed = 1, color = null, walk = true, tail = true } = {}) {
    const toks = this.each(l); const D = this.D; const h = k || (D < 0 ? 'R' : 'L'); // the hand on the side he moves toward, so he stands ahead of… nothing written
    const b0 = this.posOf(toks[0]); const stand = (px) => px + D * 104; // ahead of the pen: what is written stays in view behind it
    if (walk) { const x0 = stand(b0[0] - (D * toks[0].w) / 2); if (this.t === 0) this.enter(x0 + D * 90, { face: -D * 0.62 }); this.walk(x0, { face: -D * 0.62 }); } else this.face(-D * 0.62, 0.3);
    const hand = D < 0 ? 'L' : 'R'; const use = k || hand; void h;
    this.mood('focus'); this.focus_.to(this.t, true);
    const pen = tool === 'finger' ? null : this.obj('tool', { tool, color: INKS[color] || color || toks[0].o.color, w: 10, h: 60 }, { hand: use, off: [0, 0, 0] }, { rot: D < 0 ? -0.55 : 0.55 });
    if (pen) { this.show(pen, 0.16); this.sfx('pop'); }
    const H = this.hand[use].p; const Z = 26; let last = null;
    this.hand[use].stretch.to(this.t, 1.8); this.hand[use].steady.to(this.t, true);
    for (const q of toks) {
      const c = this.posOf(q); const base = [c[0] - q.box.w / 2, c[1] - (q.box.asc - q.box.desc) / 2]; // the box's left edge and baseline
      const strokes = strokesOf(q.box); q.c.k.to(this.t, 0, 0); q.show.to(this.t, true); q.pen = [];
      const total = strokes.length; let done = 0;
      for (const s of strokes) {
        const hi = base[1] + Math.max(...s.pts.map((p) => p[1])); const wantX = stand(base[0] + s.pts.reduce((m, p) => m + p[0], 0) / s.pts.length) - D * clamp((hi - 232) * 0.7, 0, 34); if (walk && Math.abs(wantX - this.x) > 20) { this.c.x.to(Math.max(q.pen.length ? 0 : this.t, this.t - 0.1), wantX, clamp(Math.abs(wantX - this.x) / 420, 0.2, 0.34), 'soft'); this.foot(D < 0 ? 'R' : 'L', 0, 0.17, 5); this.foot(D < 0 ? 'L' : 'R', 0.17, 0.17, 5); }
        const pts = s.pts.map(([x, y]) => [base[0] + x, base[1] + y, Z]); let L = 0; const cum = [0]; for (let i = 1; i < pts.length; i += 1) { L += len(sub(pts[i], pts[i - 1])); cum.push(L); }
        const lift = last ? clamp(len(sub(pts[0], last)) / 900, 0.05, 0.24) : 0.34; H.to(this.t, add(pts[0], [0, 0, last ? 0 : 12]), lift, 'io', last ? 7 : 16); if (!last) { this.hand[use].shape.to(this.t + 0.1, tool === 'finger' ? 'point' : 'pen'); this.hand[use].palm.to(this.t, [0, -0.25, -1]); }
        this.look({ hand: use, off: [0, 0, 0] }); this.t += lift;
        const d = Math.max(0.07, L / (330 * speed)); const at = (u) => { const w = u * L; let i = 1; while (i < cum.length - 1 && cum[i] < w) i += 1; const f = cum[i] - cum[i - 1] > 0 ? (w - cum[i - 1]) / (cum[i] - cum[i - 1]) : 1; return mix3(pts[i - 1] || pts[0], pts[i] || pts[0], clamp(f, 0, 1)); };
        H.to(this.t, pts[pts.length - 1], d, 'soft', 0, at); q.pen.push({ pts: s.pts, r: s.r, t: this.t, d }); done += 1; q.c.k.to(this.t, done / total, d, 'soft'); this.sfx(tool === 'brush' ? 'brush' : 'scratch');
        this.t += d; last = pts[pts.length - 1];
      }
      q.c.k.to(this.t, 1, 0); q.wrote = this.t;
    }
    this.focus_.to(this.t, false); this.hand[use].steady.to(this.t, false); this.hand[use].palm.to(this.t + 0.1, null); this.hand[use].stretch.to(this.t + 0.3, 1.32);
    if (pen && tail) { this.hide(pen, 0.14, { dt: 0.22, how: 'shrink' }); }
    if (tail) { this.reach(use, 'rest', { d: 0.4, async: true }); this.t += 0.12; } this.pen = pen; this.penHand = use; return this;
  }
  /** Draws a free line with a tool in the hand; the ink grows under the tip. pts: [[x, y]…]. */
  draw(pts, { k = null, tool = 'marker', color = 'sun', w = 7, d = null, dash = false, close = false, keep = false, e = 'soft', reachD = 0.3, z = 12, follow = true } = {}) {
    const p3 = smoothPts(close ? [...pts, pts[0]] : pts).map((p) => [p[0], p[1], z]); const use = k || this.near(p3[0][0]);
    let L = 0; const cum = [0]; for (let i = 1; i < p3.length; i += 1) { L += len(sub(p3[i], p3[i - 1])); cum.push(L); }
    const pen = tool && tool !== 'finger' && !(this.pen && keep && this.penHand === use) ? this.obj('tool', { tool, color: INKS[color] || color, w: 10, h: 60 }, { hand: use, off: [0, 0, 0] }, { rot: this.x < p3[0][0] ? 0.55 : -0.55 }) : null; if (pen) this.show(pen, 0.14);
    this.hand[use].stretch.to(this.t, 1.75); this.hand[use].steady.to(this.t, true); this.look({ hand: use }); this.reach(use, add(p3[0], [0, 0, 14]), { d: reachD, shape: tool === 'finger' ? 'point' : 'pen', palm: [0, -0.25, -1], arc: 14 });
    const T = d ?? Math.max(0.2, L / 420); const sx = Math.sign(this.x - p3[0][0]) || 1; if (follow && p3.some((q) => Math.abs(this.x - q[0]) > 128 || Math.abs(this.x - q[0]) < 52)) { const n = Math.max(2, Math.round(T / 0.24)); for (let i = 1; i <= n; i += 1) { const q = p3[Math.round(((i - 0.5) / n) * (p3.length - 1))]; this.c.x.to(this.t + (T * (i - 1)) / n, q[0] + sx * 92, T / n, 'soft'); this.foot(i % 2 ? 'R' : 'L', (T * (i - 1)) / n, T / n, 5); } } const at = (u) => { const q = u * L; let i = 1; while (i < cum.length - 1 && cum[i] < q) i += 1; const f = cum[i] - cum[i - 1] > 0 ? (q - cum[i - 1]) / (cum[i] - cum[i - 1]) : 1; return add(mix3(p3[i - 1] || p3[0], p3[i] || p3[0], clamp(f, 0, 1)), [0, 0, 14]); };
    const ink = this.obj('ink', { pts: p3.map(([x, y]) => [x, y]), width: w, color: INKS[color] || color, dash, w: 10, h: 10 }, [0, 0, z], { k: 0 }); this.hand[use].p.to(this.t, add(p3[p3.length - 1], [0, 0, 14]), T, e, 0, at); ink.c.k.to(this.t, 1, T, e); this.sfx('scratch'); this.t += T;
    this.hand[use].steady.to(this.t, false); this.hand[use].stretch.to(this.t + 0.3, 1.32); if (pen && !keep) this.hide(pen, 0.14, { dt: 0.16, how: 'shrink' }); if (!keep) this.reach(use, 'rest', { d: 0.4, async: true }); if (keep) { this.pen = pen || this.pen; this.penHand = use; } return ink;
  }

  // ---------------------------------------------------------------- the end of a move
  /** He is back to himself: arms down, straight, looking at the class. */
  home({ x = null, mood = 'happy', d = 0.4 } = {}) { this.rest('B', d); this.straight(d, { async: true }); this.look('class', { dt: 0.05 }); this.mood(mood); if (x !== null) this.walk(x, { face: 0 }); else { this.face(0, 0.35); this.t += d; } return this; }

  // ---------------------------------------------------------------- a scene that is still being written
  /** Drops everything planned after time t and puts the cursor there: a new step starts from where he is. */
  trim(t = this.t) {
    const nums = (c) => { for (const n of Object.values(c)) { n.k = n.k.filter((q) => q.t <= t); n.b = n.b.filter((q) => q.t <= t && q.t + q.d > t - 0.5); if (n.k.length > 40) { n.v0 = n.base(n.k[n.k.length - 30].t); n.k = n.k.slice(-29); for (const q of n.k) q.a = undefined; } } };
    const vec = (v) => { v.k = v.k.filter((q) => q.t <= t); if (v.k.length > 40) v.k = v.k.slice(-30); }; const step = (v) => { v.k = v.k.filter((q) => q.t <= t); if (v.k.length > 24) { v.v0 = v.k[v.k.length - 13].v; v.k = v.k.slice(-12); } };
    nums(this.c); for (const k of ['R', 'L']) { const h = this.hand[k]; vec(h.p); vec(this.feet[k]); for (const q of ['shape', 'fingers', 'palm', 'pole', 'steady', 'stretch']) step(h[q]); }
    vec(this.look_); step(this.mood_); step(this.focus_); this.events = this.events.filter((e) => e.t <= t); this.air = (this.air || []).filter((a) => a.t <= t && a.t + a.d > t);
    for (const [id, o] of this.objs) { vec(o.pos); step(o.show); step(o.color); nums(o.c); o.attach = o.attach.filter((q) => q.t <= t); if (o.t0 > t || (!o.keep && !o.show.at(t))) this.objs.delete(id); }
    this.t = t; return this;
  }
  /** A thing that somebody else draws (a card of the explanation stage): he can carry, pull or tap it all the same. */
  ghost(id, b, ch = {}) { const old = this.objs.get(id); if (old) return old; const g = this.obj('ghost', { w: b.w, h: b.h }, [b.x, b.y, 0], ch); this.objs.delete(g.id); g.id = id; g.rest = b; this.objs.set(id, g); return g; }

  // ---------------------------------------------------------------- playing
  get end() { let m = this.t; for (const c of Object.values(this.c)) m = Math.max(m, c.end); return m; }
  /** The pose the solver should reach at time t. */
  goal(t, last) {
    const c = this.c; const v = {}; for (const k of Object.keys(NUMS)) v[k] = c[k].at(t); if (this.talk) v.talk = this.talk(t);
    let air = 0; for (const a of this.air || []) if (t >= a.t && t < a.t + a.d) { const u = (t - a.t) / a.d; const top = a.g0 + a.h; const up = Math.sqrt(a.h); const dn = Math.sqrt(Math.max(1, top - a.g1)); const k = up / (up + dn); air = (u < k ? top - a.h * (1 - u / k) ** 2 : top - (top - a.g1) * ((u - k) / (1 - k)) ** 2); v.air = true; }
    v.y = v.air ? air : v.ground + v.y;
    const root = [v.x, v.y, v.z]; const env = { root, rest: () => [0, 0, 0], obj: (id) => this.lastPos(id, t, last), grip: (k) => last?.grip?.[k] || [v.x, 100, 90], head: last?.head?.c || [v.x, 190 + v.y, 60], chest: last?.env?.chest || [v.x, 122 + v.y, 60] };
    const look = this.look_.at(t, env);
    return {
      ...v, look: look || 'class', mood: this.mood_.at(t), focus: this.focus_.at(t),
      feet: { R: { p: this.feet.R.at(t, env), pitch: v.footR }, L: { p: this.feet.L.at(t, env), pitch: v.footL } },
      hand: (k, e) => { const h = this.hand[k]; const he = { ...e, root, obj: env.obj, grip: env.grip }; const cur = [...h.p.k].reverse().find((s) => s.t <= t); return { p: h.p.at(t, he), idle: !cur || Boolean(cur.r?.rest), shape: h.shape.at(t), fingers: h.fingers.at(t), palm: h.palm.at(t), pole: h.pole.at(t), steady: h.steady.at(t), stretch: h.stretch.at(t) }; },
    };
  }
  lastPos(id, t, last) { const o = this.objs.get(id); if (!o) return [0, 200, 0]; const s = [...o.pos.k].reverse().find((q) => q.t <= t); if (last?.pos?.[id] && s && !Array.isArray(s.r)) return last.pos[id]; return this.posOf(o, t); }
}

/**
 * An equation cut into its pieces: «3x+5=20» → 3x | + | 5 | = | 20. What stands inside brackets stays in
 * one piece with what is in front of it (3(x−2), √(x+4), (−7)), or half a bracket would be drawn alone.
 */
export function cut(src) {
  const all = String(src); if (all.includes('|')) return all.split('|').map((p) => p.trim()).filter(Boolean);
  const held = []; let out = ''; let depth = 0; let g = '';
  for (const ch of all) { if (ch === '(') { depth += 1; g += ch; } else if (depth) { g += ch; if (ch === ')') { depth -= 1; if (!depth) { out += `\uE200${String.fromCharCode(0xE300 + held.length)}`; held.push(g.replace(/-/g, '−').replace(/\s+/g, '')); g = ''; } } } else out += ch; }
  out += g; // a bracket that never closes: as it was written
  return out.replace(/([=+×÷<>≤≥≠≈])/g, ' $1 ').replace(/([\p{L}\p{N})\uE300-\uE3FF□؟!%])\s*[-−]\s*/gu, '$1 − ').split(/\s+/).filter(Boolean).map((p) => p.replace(/^-(?=\S)/, '−').replace(/\uE200([\uE300-\uE3FF])/g, (m, c) => held[c.charCodeAt(0) - 0xE300]));
}
/** Two pieces as one, the first where the line begins (right when D is −1). */
function sideBySide(a, b, gap, D) {
  const w = a.w + gap + b.w; const put = (q, dx) => (q.items || []).map((it) => ({ ...it, ...(it.pts ? { pts: it.pts.map(([x, y]) => [x + dx, y]) } : {}), ...(Number.isFinite(it.x) ? { x: it.x + dx } : {}) }));
  return { ...b, w, asc: Math.max(a.asc, b.asc), desc: Math.max(a.desc, b.desc), items: [...put(a, D < 0 ? b.w + gap : 0), ...put(b, D < 0 ? 0 : a.w + gap)], hls: (b.hls || []).map((h) => ({ ...h, x: h.x + (D < 0 ? 0 : a.w + gap) })), anchor: null };
}
function smoothPts(pts) { if (pts.length < 3) return pts; const out = []; for (let i = 0; i + 1 < pts.length; i += 1) { const a = pts[i]; const b = pts[i + 1]; const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); for (let j = 0; j < n; j += 1) out.push([mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]); } out.push(pts[pts.length - 1]); return out; }

/** The part of the stage a script really uses, with air round it: what the camera should show. */
export function frameOf(act, { step = 0.12, minH = 400, minW = 640, pad = 34 } = {}) {
  const P = createPlayer(act); let x0 = 1e9; let x1 = -1e9; let y1 = 0; const end = act.end;
  const eat = (x, y, w, h) => { x0 = Math.min(x0, x - w); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); };
  const was = new Map();
  for (let t = 0; t <= end + step; t += step) {
    const r = P.step(step); eat(r.frame.root[0], r.frame.head.c[1], 62, 78);
    for (const th of r.things) { if (['puff', 'burst', 'tool', 'rope', 'glow'].includes(th.kind) || th.o.far) continue; if (th.kind === 'ink') { for (const [x, y] of th.o.pts) eat(th.p[0] + x, th.p[1] + y, 8, 8); continue; } const q = was.get(th.id); was.set(th.id, th.p); if (!q || th.op < 0.2 || Math.hypot(th.p[0] - q[0], th.p[1] - q[1]) > 5 || Math.abs(th.p[0]) + (th.o.w || 0) * 0.5 > 600 || th.p[1] > 640 || th.p[1] < -60) continue; // things that only pass by are not framed
 eat(th.p[0], th.p[1], ((th.o.w || 20) / 2) * th.s, ((th.o.h || 20) / 2) * th.s); }
  }
  const w = Math.max(minW, x1 - x0 + pad * 2); const h = Math.max(minH, y1 + 46 + pad); return { x: (x0 + x1) / 2, y: h / 2 - 46, w, h };
}

// ------------------------------------------------------------------ the player
/**
 * Plays an Act step by step: frame for the body, list of things to draw. Held things swing a little
 * behind the hand. step(dt) advances; hold = true freezes the script while he goes on breathing.
 */
export function createPlayer(act, { seed = 7 } = {}) {
  const rig = createRig(seed); const sway = new Map(); let t = 0; let last = null; let evI = 0; const fired = [];
  const P = {
    act, get t() { return t; }, get frame() { return last; },
    /** Moves the script on by dt and returns {frame, things, events}. */
    step(dt, { hold = false } = {}) {
      if (!hold) t += dt; const g = act.goal(t, last); const f = rig.step(dt, g);
      f.pos = {}; const env = { ...f.env, root: f.root, head: f.head.c, grip: (k) => f.grip[k], obj: (id) => get(id) };
      const get = (id) => { if (f.pos[id]) return f.pos[id]; const o = act.objs.get(id); if (!o) return [0, 0, 0]; f.pos[id] = [0, 0, 0]; f.pos[id] = o.pos.at(t, env); return f.pos[id]; };
      const things = [];
      for (const [id, o] of act.objs) {
        const shown = t >= o.t0 - 1e-6 && o.show.at(t); const p = get(id); if (!shown) { sway.delete(id); continue; }
        const c = o.c; const w = c.w.at(t); let rot = c.rot.at(t); const att = [...o.attach].reverse().find((a) => a.t <= t);
        if (att?.k) { let s = sway.get(id); if (!s) { s = { sp: spring(3.6 - 1.6 * w, 0.32), p, v: 0 }; sway.set(id, s); } const vx = dt > 0 ? (p[0] - s.p[0]) / dt : 0; const ax = dt > 0 ? (vx - s.v) / Math.max(dt, 1 / 120) : 0; s.p = p; s.v = vx; rot += s.sp.step(clamp(-ax * 0.00004, -0.16, 0.16), dt); }
        const r = { id, kind: o.kind, o: o.o, p, rot, rx: c.rx.at(t), ry: c.ry.at(t), s: c.s.at(t), sx: c.sx.at(t), sy: c.sy.at(t), op: c.op.at(t), k: c.k.at(t), sag: c.sag.at(t), color: o.color.at(t) || o.o.color, pen: o.pen, wrote: o.wrote, t };
        if (o.o.ends) r.ends = o.o.ends.map((e) => resolve(e, t, env)); things.push(r);
      }
      const events = []; if (!hold) { act.events.sort((a, b) => a.t - b.t); while (evI < act.events.length && act.events[evI].t <= t) { events.push(act.events[evI]); fired.push(act.events[evI]); evI += 1; } }
      last = f; return { frame: f, things, events, goal: g };
    },
  };
  return P;
}
