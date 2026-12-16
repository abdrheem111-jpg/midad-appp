// Khalfoun 5.1 «حركات الشرح»: more than 300 teaching movements made here, with no import.
// Writing and drawing on the board in front of him (the pen really traces the strokes, and an
// ink trail can follow it), pointing and sweeping, dragging things from place to place, walking
// out and back, counting on fingers, showing angles and clock hours with his arms, sizes and
// comparisons, and the gestures teachers use while explaining. Research behind the choices:
// pointing and tracing gestures, and «this side / the other side» sweeps under an equation,
// helped pupils learn in classroom studies (PMC7523848); animation practice: anticipation,
// eased arcs and holds on the key poses.
//
// Each clip is built from key poses (hand goals on the board, palm direction, torso, gaze, legs,
// walk cycles) solved with a two-bone arm IK on a metre-scale body, then sampled at 30 fps as
// WORLD bone rotations in the VRM normalized frame: the same clip format as core/mocap.js, so the
// renderer plays them like any imported motion. Extra fields: hands (finger shapes), props
// (marker, ball, box, card...), trail (ink while the pen is on the board), root (metres, ends at 0).
import { qI, qMul, qInv, qNorm, qAxis, qRot, qSlerp, qFromBasis, searchMotions } from './mocap.js';

export const TEACH_FPS = 30;
export const TEACH_PREFIX = 'kt_';

// ------------------------------------------------------------------ small vector helpers
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const X = [1, 0, 0]; const Y = [0, 1, 0]; const Z = [0, 0, 1];
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
const EASE = {
  lin: (u) => u,
  io: (u) => (u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2),
  out: (u) => 1 - (1 - u) ** 3,
  in: (u) => u * u * u,
  soft: (u) => u * 0.7 + (u * u * (3 - 2 * u)) * 0.3, // nearly even speed, eased at the ends (pen strokes)
};

// ------------------------------------------------------------------ the body (metres, origin at the hips, facing +Z)
export const TEACH_BODY = Object.freeze({
  hips: [0, 0, 0], spine: [0, 0.1, 0], chest: [0, 0.24, 0], upperChest: [0, 0.34, 0], neck: [0, 0.47, 0], head: [0, 0.55, 0],
  leftShoulder: [0.04, 0.43, 0], leftUpperArm: [0.17, 0.43, 0], leftLowerArm: [0.43, 0.43, 0], leftHand: [0.68, 0.43, 0],
  rightShoulder: [-0.04, 0.43, 0], rightUpperArm: [-0.17, 0.43, 0], rightLowerArm: [-0.43, 0.43, 0], rightHand: [-0.68, 0.43, 0],
  leftUpperLeg: [0.09, -0.05, 0], leftLowerLeg: [0.09, -0.47, 0], leftFoot: [0.09, -0.87, 0], leftToes: [0.09, -0.906, 0.12],
  rightUpperLeg: [-0.09, -0.05, 0], rightLowerLeg: [-0.09, -0.47, 0], rightFoot: [-0.09, -0.87, 0], rightToes: [-0.09, -0.906, 0.12],
});
export const TEACH_BONES = Object.freeze(Object.keys(TEACH_BODY));
/** Khalfoun's own cartoon body (character3d.js, built-in), measured from its bones: a big head, high shoulders,
 * short arms and legs. Clips are written for a human body; on this one the hand targets are pulled down and in
 * so the pen stays under his chin and the drawing stays in front of him. */
const CARTOON_BODY = Object.freeze({
  hips: [0, 0, 0], spine: [0, 0.01, 0], chest: [0, 0.348, 0], upperChest: [0, 0.45, 0], neck: [0, 0.613, 0], head: [0, 0.67, 0],
  leftShoulder: [0.06, 0.597, 0], leftUpperArm: [0.174, 0.597, 0], leftLowerArm: [0.397, 0.597, 0], leftHand: [0.596, 0.597, 0],
  rightShoulder: [-0.06, 0.597, 0], rightUpperArm: [-0.174, 0.597, 0], rightLowerArm: [-0.397, 0.597, 0], rightHand: [-0.596, 0.597, 0],
  leftUpperLeg: [0.091, 0, 0], leftLowerLeg: [0.091, -0.166, 0], leftFoot: [0.091, -0.3, 0], leftToes: [0.091, -0.31, 0.06],
  rightUpperLeg: [-0.091, 0, 0], rightLowerLeg: [-0.091, -0.166, 0], rightFoot: [-0.091, -0.3, 0], rightToes: [-0.091, -0.31, 0.06],
});
const PROFILES = Object.freeze({
  human: { body: TEACH_BODY, upper: 0.26, lower: 0.25, finger: 0.09, thigh: 0.42, shin: 0.4, head: 0.62, map: (p) => p, walk: 1 },
  // the pen point is where the renderer draws the ink: the hand plus a third of the forearm (character3d tipOf)
  cartoon: { body: CARTOON_BODY, upper: 0.223, lower: 0.199, finger: 0.072, thigh: 0.166, shin: 0.134, head: 0.7, map: (p) => [p[0] * 0.85, 0.1 + p[1] * 0.78, p[2] * 0.85], walk: 0.7 },
});
export const TEACH_BODIES = Object.freeze(Object.keys(PROFILES));
let P = PROFILES.human;
/** Renderer units per metre (the 3D character is 245 units tall). */
export const UNITS_PER_METRE = 145;

/** The glass board in front of him. Columns are named from the class's side: «يمين» (r) is the class's right = his left = +X. */
export const BOARD = Object.freeze({ z: 0.3, cols: Object.freeze({ r: 0.17, c: 0, l: -0.17 }), rows: Object.freeze({ t: 0.6, m: 0.44, b: 0.28 }) });
export const ZONES = Object.freeze(['tr', 'tc', 'tl', 'mr', 'mc', 'ml', 'br', 'bc', 'bl']);
const ROW_AR = { t: 'فوق', m: 'بالنص', b: 'تحت' };
const COL_AR = { r: 'يمين', c: 'وسط', l: 'يسار' };
const zoneAr = (z) => (z === 'mc' ? 'بالوسط' : z[0] === 'm' ? `بالنص ${COL_AR[z[1]]}` : z[1] === 'c' ? `${ROW_AR[z[0]]} بالوسط` : `${ROW_AR[z[0]]} ${COL_AR[z[1]]}`);
const zoneAt = (z) => [BOARD.cols[z[1]], BOARD.rows[z[0]], BOARD.z];

const REST = Object.freeze({ R: [-0.21, -0.05, 0.07], L: [0.21, -0.05, 0.07] });
const CLASS = [0, 0.55, 2.5]; // the class, where he looks when he is not looking at his hands
const AUTHOR_SHOULDER = { R: [-0.17, 0.43, 0], L: [0.17, 0.43, 0] };
const shoulderOf = (k) => P.body[k === 'R' ? 'rightUpperArm' : 'leftUpperArm'];
const SIDE = { R: -1, L: 1 };

// ------------------------------------------------------------------ tracks: eased keys and paths at even speed
function polyAt(p, u) {
  const total = p.cum[p.cum.length - 1];
  if (total <= 1e-9) return p.pts[0].slice();
  const d = u * total;
  let i = 1; while (i < p.cum.length - 1 && p.cum[i] < d) i += 1;
  const a = p.cum[i - 1]; const k = (d - a) / ((p.cum[i] - a) || 1);
  return mix(p.pts[i - 1], p.pts[i], clamp(k, 0, 1));
}
function track(v0) {
  const keys = [{ t: 0, v: v0, e: 'io' }];
  const paths = [];
  const last = () => keys[keys.length - 1];
  const T = {
    get end() { return last().t; },
    get value() { return last().v; },
    to(t, v, e = 'io') { keys.push({ t: Math.max(t, last().t), v, e }); return T; },
    hold(t) { if (t > last().t) keys.push({ t, v: last().v, e: 'io' }); return T; },
    /** Follows a polyline from t0 to t1 at even speed. */
    path(t0, t1, pts, e = 'soft') {
      T.to(t0, pts[0]);
      const cum = [0];
      for (let i = 1; i < pts.length; i += 1) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
      paths.push({ t0: last().t, t1: Math.max(t1, last().t), pts, cum, e });
      keys.push({ t: Math.max(t1, last().t), v: pts[pts.length - 1], e: 'path' });
      return T;
    },
    at(t) {
      for (const p of paths) if (t >= p.t0 && t <= p.t1) return polyAt(p, EASE[p.e]((t - p.t0) / ((p.t1 - p.t0) || 1)));
      let i = 0; while (i + 1 < keys.length && keys[i + 1].t <= t) i += 1;
      const a = keys[i]; const b = keys[i + 1];
      if (!b) return a.v;
      return mix(a.v, b.v, EASE[b.e === 'path' ? 'lin' : b.e]((t - a.t) / ((b.t - a.t) || 1)));
    },
  };
  return T;
}

// ------------------------------------------------------------------ a clip being built
const PALMS = { front: [0, 0, 1], back: [0, 0, -1], up: [0, 1, 0], down: [0, -1, 0] };
function palmOf(name, hand) {
  if (!name || name === 'none') return [0, 0, 0, 0];
  if (Array.isArray(name)) return name.length === 4 ? name : [...name, 1];
  if (name === 'in') return [-SIDE[hand], 0, 0, 1];
  if (name === 'out') return [SIDE[hand], 0, 0, 1];
  return [...PALMS[name], 1];
}
function newClip() {
  const b = {
    R: track(REST.R), L: track(REST.L),
    Rp: track([0, 0, 0, 0]), Lp: track([0, 0, 0, 0]),
    Rpole: track([0.35, -1, -0.5]), Lpole: track([0.35, -1, -0.5]), // [out, down, back] in the torso frame
    look: track(CLASS), torso: track([0, 0, 0]), head: track([0, 0, 0]),
    yaw: track(0), root: track([0, 0, 0]), legs: track([0, 0, 0, 0, 0, 0]), // thigh L/R, knee L/R, roll L/R
    walks: [], shapes: [], props: [], trail: [], dur: 0,
    shape(hand, t, s) { b.shapes.push({ hand, t, s }); return b; },
    tracks() { return [b.R, b.L, b.Rp, b.Lp, b.Rpole, b.Lpole, b.look, b.torso, b.head, b.yaw, b.root, b.legs]; },
    end() { return Math.max(b.dur, ...b.tracks().map((tr) => tr.end), ...b.walks.map((w) => w.t1)); },
  };
  return b;
}
const REST_OF = { R: REST.R, L: REST.L, Rp: [0, 0, 0, 0], Lp: [0, 0, 0, 0], Rpole: 'down', Lpole: 'down', look: CLASS, torso: [0, 0, 0], head: [0, 0, 0], yaw: 0, root: [0, 0, 0], legs: [0, 0, 0, 0, 0, 0] };
const FIELD = { R: 'R', L: 'L', Rp: 'Rp', Lp: 'Lp', Rpole: 'Rpole', Lpole: 'Lpole', look: 'look', torso: 'torso', head: 'head', yaw: 'yaw', root: 'root', legs: 'legs' };
/**
 * Key poses: [[t, {R, L, Rp, Lp, Rs, Ls, torso, head, look, legs, root, yaw}], ...].
 * Between two keys every field that changes moves (eased); the others hold. 'rest' = his resting hands.
 */
function keys(b, list, ease = 'io') {
  let prev = 0;
  for (const [t, p] of list) {
    for (const [k, f] of Object.entries(FIELD)) {
      if (!(k in p)) continue;
      let v = p[k];
      if (v === 'rest') v = REST_OF[k];
      if (k === 'Rp' || k === 'Lp') v = palmOf(v, k[0]);
      if (k === 'Rpole' || k === 'Lpole') v = v === 'down' ? [0.35, -1, -0.5] : v === 'out' ? [1, -0.25, -0.35] : v === 'back' ? [0.2, -0.3, -1] : v;
      if (k === 'legs' && v.length === 4) v = [...v, 0, 0];
      b[f].hold(prev).to(t, v, p.ease || ease);
    }
    if (p.Rs) b.shape('R', prev, p.Rs);
    if (p.Ls) b.shape('L', prev, p.Ls);
    prev = t;
  }
  b.dur = Math.max(b.dur, prev);
  return prev;
}
/** Everything back to rest over `d` seconds from t. */
function relax(b, t, d = 0.55) {
  keys(b, [[t, {}], [t + d, { R: 'rest', L: 'rest', Rp: 'rest', Lp: 'rest', look: 'rest', torso: 'rest', head: 'rest', Rpole: 'down', Lpole: 'down' }]]);
  b.shape('R', t, 'relaxed').shape('L', t, 'relaxed');
  return t + d;
}
const hold = (b, t) => { for (const tr of b.tracks()) tr.hold(t); b.dur = Math.max(b.dur, t); return t; };

// ------------------------------------------------------------------ solving a pose
/** Two-bone arm IK: world (body frame) rotations of upper arm, forearm and hand, and the fingertip. */
export function solveArm(side, S, target, pole, palm = [0, 0, 0, 0]) {
  const d = sub(target, S);
  let dist = len(d);
  const n = dist > 1e-6 ? mul(d, 1 / dist) : [side, 0, 0];
  const UPPER = P.upper; const LOWER = P.lower;
  dist = clamp(dist, 0.06, UPPER + LOWER - 0.002);
  let m = sub(pole, mul(n, dot(pole, n)));
  if (len(m) < 1e-4) m = sub([0, -1, 0], mul(n, dot([0, -1, 0], n)));
  if (len(m) < 1e-4) m = [0, 0, -1];
  m = unit(m);
  const ca = clamp((UPPER * UPPER + dist * dist - LOWER * LOWER) / (2 * UPPER * dist), -1, 1);
  const sa = Math.sqrt(1 - ca * ca);
  const u1 = unit(add(mul(n, ca), mul(m, sa)));
  const E = add(S, mul(u1, UPPER));
  const H = add(S, mul(n, dist));
  const u2 = unit(sub(H, E));
  const b1 = unit(sub(mul(m, -1), mul(u1, dot(u1, mul(m, -1)))));
  const basis = (u, bb) => { const a = side > 0 ? u : mul(u, -1); return qFromBasis(a, cross(bb, a), bb); };
  const up = basis(u1, b1);
  const h = cross(u1, b1);
  const b2 = unit(cross(h, u2));
  let low = basis(u2, b2); let hand = low;
  const w = palm[3] || 0;
  if (w > 1e-3) {
    const N = mul(h, side); // where the palm faces with no forearm turn
    const want = add(mul(N, 1 - w), mul(unit(palm.slice(0, 3)), w));
    const P = sub(want, mul(u2, dot(u2, want)));
    if (len(P) > 1e-3) {
      const Pn = unit(P);
      const th = Math.atan2(dot(u2, cross(N, Pn)), dot(N, Pn));
      hand = qMul(qAxis(u2, th), low);
      low = qMul(qAxis(u2, th * 0.5), low);
    }
  }
  return { up, low, hand, elbow: E, wrist: H, tip: add(H, mul(u2, P.finger)) };
}
const legHeight = (pitch, knee) => P.thigh * Math.cos(pitch) + P.shin * Math.cos(pitch + knee);

/** The pose at time t: world rotations of every bone, the root offset (metres) and the fingertips. */
export function poseAt(b, t) {
  const yaw = b.yaw.at(t);
  const Yq = qAxis(Y, yaw);
  const [lean, twist, roll] = b.torso.at(t);
  const Tq = qNorm(qMul(qAxis(Y, twist), qMul(qAxis(X, lean), qAxis(Z, roll))));
  const Sq = qSlerp(qI(), Tq, 0.5);
  const SP = P.body.spine; const CP = P.body.chest;
  const tp = (p) => add(add(SP, qRot(Sq, sub(CP, SP))), qRot(Tq, sub(p, CP))); // a point of the upper body, as the bone chain puts it
  const legs = b.legs.at(t).slice();
  let swing = 0; let bob = 0;
  for (const w of b.walks) {
    if (t < w.t0 || t > w.t1) continue;
    const e = clamp(Math.min((t - w.t0) / 0.3, (w.t1 - t) / 0.3), 0, 1);
    const ph = 2 * Math.PI * w.f * (t - w.t0);
    const s = Math.sin(ph);
    legs[0] += -w.amp * e * s; legs[1] += w.amp * e * s;
    legs[2] += w.knee * e * Math.max(0, Math.sin(ph + 0.6)); legs[3] += w.knee * e * Math.max(0, -Math.sin(ph + 0.6));
    swing += (w.swing ?? 0.09) * e * s;
    bob += (w.bob || 0) * e * Math.abs(s);
  }
  const world = {};
  const yw = (q) => qNorm(qMul(Yq, q));
  world.hips = yw(qI());
  world.spine = yw(Sq);
  world.chest = yw(Tq); world.upperChest = world.chest; world.leftShoulder = world.chest; world.rightShoulder = world.chest;
  // gaze
  const headPos = tp([0, P.head, 0]);
  const dir = qRot(qInv(Tq), sub(P.map(b.look.at(t)), headPos));
  const [nod, shake, tilt] = b.head.at(t);
  const hy = clamp(Math.atan2(dir[0], dir[2]), -1.1, 1.1) + shake;
  const hp = clamp(Math.atan2(-dir[1], Math.hypot(dir[0], dir[2])), -0.6, 0.75) + nod;
  const Hq = qNorm(qMul(qAxis(Y, hy), qMul(qAxis(X, hp), qAxis(Z, tilt))));
  world.neck = yw(qMul(Tq, qSlerp(qI(), Hq, 0.4)));
  world.head = yw(qMul(Tq, Hq));
  // arms
  const tips = {};
  for (const k of ['R', 'L']) {
    const side = SIDE[k];
    const goal = add(P.map(b[k].at(t)), [0, 0, k === 'R' ? swing : -swing]);
    const pl = b[`${k}pole`].at(t);
    const pole = qRot(Tq, unit([pl[0] * side, pl[1], pl[2]]));
    const S = tp(shoulderOf(k)); const palm = b[`${k}p`].at(t);
    // the goal is for the fingertips: solve, step the wrist back along the hand, solve again
    let sol = solveArm(side, S, goal, pole, palm);
    for (let i = 0; i < 2; i += 1) sol = solveArm(side, S, sub(goal, sub(sol.tip, sol.wrist)), pole, palm);
    const n = k === 'R' ? 'right' : 'left';
    world[`${n}UpperArm`] = yw(sol.up); world[`${n}LowerArm`] = yw(sol.low); world[`${n}Hand`] = yw(sol.hand);
    tips[k] = sol.tip;
  }
  // legs (feet stay flat; the body drops to keep the standing foot on the ground)
  for (const [i, n] of [[0, 'left'], [1, 'right']]) {
    const up = qMul(qAxis(X, legs[i]), qAxis(Z, legs[4 + i] * (i ? -1 : 1)));
    world[`${n}UpperLeg`] = yw(up);
    world[`${n}LowerLeg`] = yw(qMul(up, qAxis(X, legs[2 + i])));
    world[`${n}Foot`] = yw(qI()); world[`${n}Toes`] = world[`${n}Foot`];
  }
  const drop = P.thigh + P.shin - Math.max(legHeight(legs[0], legs[2]), legHeight(legs[1], legs[3]));
  const r = b.root.at(t);
  return { world, root: [r[0] * P.walk, r[1] * P.walk - drop + bob, r[2] * P.walk], tips };
}

/** A built clip → the playable clip (same format as an imported motion, plus hands/props/trail/root). */
function bake(b, meta) {
  const dur = Math.max(0.5, b.end());
  const frames = Math.max(2, Math.round(dur * TEACH_FPS) + 1);
  const rot = {}; for (const n of TEACH_BONES) rot[n] = new Array(frames * 4);
  const root = new Array(frames * 3);
  const prev = {};
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  for (let f = 0; f < frames; f += 1) {
    const pose = poseAt(b, Math.min(dur, f / TEACH_FPS));
    for (const n of TEACH_BONES) {
      let q = pose.world[n];
      if (prev[n] && dot4(prev[n], q) < 0) q = q.map((v) => -v); // stay on one side so blending never spins
      prev[n] = q;
      for (let i = 0; i < 4; i += 1) rot[n][f * 4 + i] = r4(q[i]);
    }
    for (let i = 0; i < 3; i += 1) root[f * 3 + i] = r4(pose.root[i]);
  }
  const hands = [];
  for (const k of ['R', 'L']) {
    const list = b.shapes.filter((s) => s.hand === k).sort((x, y) => x.t - y.t);
    list.forEach((s, i) => hands.push({ hand: k, shape: s.s, from: r4(s.t), to: r4(i + 1 < list.length ? list[i + 1].t : dur + 0.5) }));
  }
  return {
    id: TEACH_PREFIX + meta.id, name: meta.ar, about: meta.en, cat: meta.cat, teach: true,
    fps: TEACH_FPS, frames, seconds: Math.round(dur * 10) / 10, bones: [...TEACH_BONES], rot, root,
    hands, props: b.props.map((p) => ({ ...p })), trail: b.trail.map((x) => ({ ...x })),
  };
}
const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

// ------------------------------------------------------------------ strokes: handwriting, digits and shapes
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const arc = (cx, cy, rx, ry, a0, a1, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });

/** One handwritten Arabic-looking word, right to left from x0: the joined body, then the tall letters and the dots. */
function wordStrokes(r, x0, y, w, h) {
  const n = 3 + Math.floor(r() * 3); const lw = w / n;
  const body = [[x0, y + h * 0.15], [x0 - lw * 0.15, y]];
  const extra = [];
  for (let i = 0; i < n; i += 1) {
    const x = x0 - i * lw; const kind = Math.floor(r() * 6);
    if (kind === 0) body.push([x - lw * 0.35, y + h * 0.45], [x - lw * 0.55, y], [x - lw, y]); // a tooth (س)
    else if (kind === 1) body.push(...arc(x - lw * 0.5, y + h * 0.28, lw * 0.3, h * 0.28, -Math.PI / 2, Math.PI * 1.5, 10), [x - lw, y]); // a loop (ه)
    else if (kind === 2) { body.push([x - lw, y]); extra.push([[x - lw * 0.5, y + h * 1.25], [x - lw * 0.5, y + h * 0.1]]); } // alif above the line
    else if (kind === 3) body.push([x - lw * 0.6, y - h * 0.55], [x - lw, y - h * 0.15], [x - lw, y]); // a tail below (ر)
    else if (kind === 4) body.push([x - lw * 0.2, y + h * 0.4], [x - lw * 0.5, y - h * 0.08], [x - lw * 0.85, y + h * 0.4], [x - lw, y]); // a cup (ب)
    else body.push([x - lw, y]);
    if (r() < 0.45) extra.push([[x - lw * 0.5, y + h * (kind === 3 ? -0.85 : 0.75)], [x - lw * 0.42, y + h * (kind === 3 ? -0.8 : 0.8)]]); // a dot
  }
  return [body, ...extra];
}
/** Digits and maths signs in a unit box (x right, y up). */
const GLYPHS = {
  0: [arc(0.5, 0.5, 0.38, 0.5, Math.PI / 2, Math.PI * 2.5, 16)],
  1: [[[0.3, 0.8], [0.55, 1], [0.55, 0]]],
  2: [[[0.1, 0.78], [0.3, 1], [0.7, 1], [0.9, 0.75], [0.1, 0], [0.92, 0]]],
  3: [[[0.1, 1], [0.85, 1], [0.4, 0.55], [0.9, 0.32], [0.62, 0], [0.12, 0.06]]],
  4: [[[0.7, 0], [0.7, 1], [0.08, 0.32], [0.95, 0.32]]],
  5: [[[0.88, 1], [0.22, 1], [0.15, 0.55], [0.7, 0.6], [0.9, 0.3], [0.6, 0], [0.12, 0.06]]],
  6: [[[0.8, 1], [0.3, 0.6], [0.15, 0.25], [0.45, 0], [0.82, 0.22], [0.6, 0.5], [0.2, 0.35]]],
  7: [[[0.1, 1], [0.9, 1], [0.38, 0]]],
  8: [[...arc(0.5, 0.75, 0.3, 0.25, -Math.PI / 2, Math.PI * 1.5, 12), ...arc(0.5, 0.25, 0.36, 0.25, Math.PI / 2, Math.PI * 2.5, 12)]],
  9: [[[0.8, 0.65], [0.5, 0.45], [0.2, 0.7], [0.5, 1], [0.8, 0.75], [0.72, 0]]],
  '+': [[[0.5, 0.85], [0.5, 0.15]], [[0.15, 0.5], [0.85, 0.5]]],
  '-': [[[0.15, 0.5], [0.85, 0.5]]],
  '=': [[[0.15, 0.68], [0.85, 0.68]], [[0.15, 0.32], [0.85, 0.32]]],
  x: [[[0.2, 0.8], [0.8, 0.2]], [[0.8, 0.8], [0.2, 0.2]]],
  '/': [[[0.75, 1], [0.25, 0]]],
  '?': [[[0.15, 0.75], [0.35, 1], [0.75, 0.95], [0.8, 0.65], [0.5, 0.45], [0.5, 0.25]], [[0.5, 0.06], [0.52, 0]]],
};
/** Text in glyphs, left to right (numbers and equations, as in the maths books). */
function glyphStrokes(text, x0, y, h) {
  const out = []; let x = x0; const gw = h * 0.62; const gap = h * 0.22;
  for (const ch of String(text)) {
    if (ch === ' ') { x += gw * 0.6; continue; }
    for (const s of GLYPHS[ch] || []) out.push(s.map(([u, v]) => [x + u * gw, y + v * h]));
    x += gw + gap;
  }
  return out;
}
const glyphWidth = (text, h) => [...String(text)].reduce((s, ch) => s + (ch === ' ' ? h * 0.37 : h * 0.84), 0) - h * 0.22;

/** Shapes to draw, in a unit box [-1, 1] (x to the class's right, y up). */
const SHAPES = {
  circle: ['دائرة', () => [arc(0, 0, 1, 1, Math.PI / 2, Math.PI * 2.5, 28)]],
  square: ['مربع', () => [[[-0.8, 0.8], [0.8, 0.8], [0.8, -0.8], [-0.8, -0.8], [-0.8, 0.8]]]],
  triangle: ['مثلث', () => [[[0, 0.9], [0.9, -0.7], [-0.9, -0.7], [0, 0.9]]]],
  right_triangle: ['مثلث قائم الزاوية', () => [[[-0.8, 0.8], [-0.8, -0.7], [0.9, -0.7], [-0.8, 0.8]], [[-0.8, -0.45], [-0.55, -0.45], [-0.55, -0.7]]]],
  rectangle: ['مستطيل', () => [[[-1, 0.55], [1, 0.55], [1, -0.55], [-1, -0.55], [-1, 0.55]]]],
  ellipse: ['شكل بيضاوي', () => [arc(0, 0, 1, 0.6, Math.PI / 2, Math.PI * 2.5, 28)]],
  semicircle: ['نصف دائرة', () => [[...arc(0, -0.4, 1, 1, 0, Math.PI, 18), [1, -0.4]]]],
  rhombus: ['معيّن', () => [[[0, 1], [0.7, 0], [0, -1], [-0.7, 0], [0, 1]]]],
  trapezoid: ['شبه منحرف', () => [[[-0.5, 0.6], [0.5, 0.6], [1, -0.6], [-1, -0.6], [-0.5, 0.6]]]],
  parallelogram: ['متوازي أضلاع', () => [[[-0.6, 0.6], [1, 0.6], [0.6, -0.6], [-1, -0.6], [-0.6, 0.6]]]],
  pentagon: ['خماسي', () => [Array.from({ length: 6 }, (_, i) => [Math.cos(Math.PI / 2 + (i * 2 * Math.PI) / 5), Math.sin(Math.PI / 2 + (i * 2 * Math.PI) / 5)])]],
  hexagon: ['سداسي', () => [Array.from({ length: 7 }, (_, i) => [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)])]],
  star: ['نجمة', () => [Array.from({ length: 6 }, (_, i) => [Math.cos(Math.PI / 2 + (i * 4 * Math.PI) / 5), Math.sin(Math.PI / 2 + (i * 4 * Math.PI) / 5)])]],
  heart: ['قلب', () => [Array.from({ length: 29 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [0.06 * 16 * Math.sin(a) ** 3, 0.06 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; })]],
  line_h: ['خط أفقي', () => [[[-1, 0], [1, 0]]]],
  line_v: ['خط عمودي', () => [[[0, 1], [0, -1]]]],
  diagonal: ['خط مائل', () => [[[-0.9, -0.9], [0.9, 0.9]]]],
  arrow_right: ['سهم لليمين', () => [[[-1, 0], [1, 0]], [[0.6, 0.35], [1, 0], [0.6, -0.35]]]],
  arrow_left: ['سهم لليسار', () => [[[1, 0], [-1, 0]], [[-0.6, 0.35], [-1, 0], [-0.6, -0.35]]]],
  arrow_up: ['سهم لفوق', () => [[[0, -1], [0, 1]], [[-0.35, 0.6], [0, 1], [0.35, 0.6]]]],
  arrow_down: ['سهم لتحت', () => [[[0, 1], [0, -1]], [[-0.35, -0.6], [0, -1], [0.35, -0.6]]]],
  curved_arrow: ['سهم منحني', () => [arc(0, -0.5, 0.9, 1.1, Math.PI, 0.15, 16), [[0.45, -0.05], [0.88, -0.35], [1, 0.1]]]],
  double_arrow: ['سهم بالاتجاهين', () => [[[-1, 0], [1, 0]], [[0.6, 0.3], [1, 0], [0.6, -0.3]], [[-0.6, 0.3], [-1, 0], [-0.6, -0.3]]]],
  spiral: ['حلزون', () => [Array.from({ length: 41 }, (_, i) => { const a = i * 0.45; const r = 0.05 + i * 0.023; return [Math.cos(a) * r, Math.sin(a) * r]; })]],
  wave: ['موجة', () => [Array.from({ length: 33 }, (_, i) => [-1 + i / 16, Math.sin((i / 32) * Math.PI * 4) * 0.45])]],
  zigzag: ['خط متعرج', () => [Array.from({ length: 9 }, (_, i) => [-1 + i * 0.25, i % 2 ? 0.45 : -0.45])]],
  plus: ['علامة زائد', () => GLYPHS['+'].map((s) => s.map(([u, v]) => [u * 2 - 1, v * 2 - 1]))],
  minus: ['علامة ناقص', () => [[[-0.8, 0], [0.8, 0]]]],
  times: ['علامة ضرب', () => GLYPHS.x.map((s) => s.map(([u, v]) => [u * 2 - 1, v * 2 - 1]))],
  divide: ['علامة قسمة', () => [[[-0.8, 0], [0.8, 0]], [[0, 0.55], [0.03, 0.5]], [[0, -0.5], [0.03, -0.55]]]],
  equals: ['علامة يساوي', () => GLYPHS['='].map((s) => s.map(([u, v]) => [u * 2 - 1, v * 2 - 1]))],
  check: ['علامة صح', () => [[[-0.8, 0], [-0.25, -0.6], [0.9, 0.8]]]],
  cross_out: ['علامة خطأ', () => [[[-0.8, 0.8], [0.8, -0.8]], [[0.8, 0.8], [-0.8, -0.8]]]],
  underline: ['خط تحت الكلام', () => [[[1, -0.6], [-1, -0.6]]]],
  frame: ['إطار حول الجواب', () => [arc(0, 0, 1.1, 0.55, 0, Math.PI * 2.1, 26)]],
  number_line: ['خط الأعداد', () => [[[-1, 0], [1, 0]], ...[-0.8, -0.4, 0, 0.4, 0.8].map((x) => [[x, 0.15], [x, -0.15]])]],
  axes: ['محورين س و ص', () => [[[-0.9, -0.8], [1, -0.8]], [[-0.8, -0.9], [-0.8, 1]], [[0.8, -0.65], [1, -0.8], [0.8, -0.95]], [[-0.95, 0.8], [-0.8, 1], [-0.65, 0.8]]]],
  parabola: ['قطع مكافئ', () => [Array.from({ length: 21 }, (_, i) => { const x = -1 + i / 10; return [x, x * x * 1.6 - 0.8]; })]],
  sine: ['منحنى الجيب', () => [Array.from({ length: 33 }, (_, i) => [-1 + i / 16, Math.sin((i / 32) * Math.PI * 2) * 0.7])]],
  bar_chart: ['أعمدة بيانية', () => [[[-0.9, -0.8], [0.9, -0.8]], [[-0.6, -0.8], [-0.6, 0.1], [-0.3, 0.1], [-0.3, -0.8]], [[-0.1, -0.8], [-0.1, 0.7], [0.2, 0.7], [0.2, -0.8]], [[0.4, -0.8], [0.4, -0.2], [0.7, -0.2], [0.7, -0.8]]]],
  pie: ['دائرة مقسمة لقطاعات', () => [arc(0, 0, 0.9, 0.9, Math.PI / 2, Math.PI * 2.5, 24), [[0, 0.9], [0, 0], [0.78, -0.45]], [[0, 0], [-0.78, -0.45]]]],
  fraction_bar: ['شريط كسور', () => [[[-1, 0.4], [1, 0.4], [1, -0.4], [-1, -0.4], [-1, 0.4]], [[-0.5, 0.4], [-0.5, -0.4]], [[0, 0.4], [0, -0.4]], [[0.5, 0.4], [0.5, -0.4]]]],
  angle: ['زاوية', () => [[[0.9, 0.7], [-0.8, -0.6], [1, -0.6]], arc(-0.8, -0.6, 0.45, 0.45, 0, 0.66, 8)]],
  right_angle: ['زاوية قائمة', () => [[[-0.7, 1], [-0.7, -0.7], [1, -0.7]], [[-0.7, -0.35], [-0.35, -0.35], [-0.35, -0.7]]]],
  parallel: ['خطين متوازيين', () => [[[-1, 0.35], [1, 0.35]], [[-1, -0.35], [1, -0.35]]]],
  grid: ['شبكة مربعات', () => [...[-0.9, -0.3, 0.3, 0.9].map((y) => [[-0.9, y], [0.9, y]]), ...[-0.9, -0.3, 0.3, 0.9].map((x) => [[x, 0.9], [x, -0.9]])]],
  clock: ['ساعة', () => [arc(0, 0, 0.95, 0.95, Math.PI / 2, Math.PI * 2.5, 26), [[0, 0.65], [0, 0], [0.45, 0]]]],
  cube: ['مكعب', () => [[[-0.8, -0.8], [0.4, -0.8], [0.4, 0.4], [-0.8, 0.4], [-0.8, -0.8]], [[-0.8, 0.4], [-0.4, 0.8], [0.8, 0.8], [0.4, 0.4]], [[0.8, 0.8], [0.8, -0.4], [0.4, -0.8]]]],
  cylinder: ['أسطوانة', () => [arc(0, 0.7, 0.7, 0.22, 0, Math.PI * 2, 20), [[-0.7, 0.7], [-0.7, -0.7]], [[0.7, 0.7], [0.7, -0.7]], arc(0, -0.7, 0.7, 0.22, Math.PI, Math.PI * 2, 12)]],
  house: ['بيت', () => [[[-0.7, -0.9], [-0.7, 0.2], [0.7, 0.2], [0.7, -0.9], [-0.7, -0.9]], [[-0.9, 0.15], [0, 0.95], [0.9, 0.15]], [[-0.15, -0.9], [-0.15, -0.35], [0.15, -0.35], [0.15, -0.9]]]],
  tree: ['شجرة', () => [[[-0.12, -1], [-0.12, -0.2]], [[0.12, -1], [0.12, -0.2]], arc(0, 0.3, 0.7, 0.6, -Math.PI / 2 + 0.3, Math.PI * 1.5 - 0.3, 22)]],
  sun: ['شمس', () => [arc(0, 0, 0.45, 0.45, 0, Math.PI * 2, 18), ...Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return [[Math.cos(a) * 0.62, Math.sin(a) * 0.62], [Math.cos(a) * 0.98, Math.sin(a) * 0.98]]; })]],
  smiley: ['وجه مبتسم', () => [arc(0, 0, 0.95, 0.95, Math.PI / 2, Math.PI * 2.5, 24), [[-0.35, 0.35], [-0.33, 0.3]], [[0.35, 0.35], [0.37, 0.3]], arc(0, 0, 0.55, 0.5, Math.PI * 1.2, Math.PI * 1.8, 10)]],
  cloud: ['غيمة', () => [[...arc(-0.5, -0.1, 0.45, 0.4, Math.PI / 2, Math.PI * 1.5, 8), ...arc(0.5, -0.1, 0.45, 0.4, -Math.PI / 2, Math.PI / 2, 8), ...arc(0.15, 0.3, 0.45, 0.4, 0, Math.PI, 8), ...arc(-0.4, 0.25, 0.3, 0.3, 0.2, Math.PI * 1.2, 6)]]],
  venn: ['دوائر فن', () => [arc(-0.35, 0, 0.62, 0.62, 0, Math.PI * 2, 22), arc(0.35, 0, 0.62, 0.62, Math.PI, Math.PI * 3, 22)]],
  table: ['جدول', () => [[[-1, 0.7], [1, 0.7], [1, -0.7], [-1, -0.7], [-1, 0.7]], [[-1, 0.25], [1, 0.25]], [[0, 0.7], [0, -0.7]]]],
};
export const SHAPE_NAMES = Object.freeze(Object.keys(SHAPES));

// ------------------------------------------------------------------ the kinds of clip
/** The writing hand draws strokes on the board: marker in hand, eyes on the pen, ink while it touches. */
function strokesOnBoard(b, strokes2d, { hand = 'R', speed = 0.32, t0 = 0, color = 'chalk', lift = 0.035 } = {}) {
  const H = b[hand];
  const on = (p) => [p[0], p[1], BOARD.z];
  const off = (p) => [p[0], p[1], BOARD.z - lift];
  const s3 = strokes2d.filter((s) => s.length).map((s) => s.map(on));
  const xs = s3.flat().map((p) => p[0]); const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const ys = s3.flat().map((p) => p[1]); const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  b.props.push({ kind: color === 'chalk' ? 'chalk' : 'marker', hand, show: t0, grab: t0 });
  b.shape(hand, t0, 'chalk');
  // anticipation: a small pull back, then up to the first point
  keys(b, [[t0, {}], [t0 + 0.6, { [hand]: off(s3[0][0]), torso: [0.07, Math.atan2(cx, 0.6) * 0.55, 0], look: [cx, cy, BOARD.z], [`${hand}p`]: [0, 0, 1, 0.35] }]]);
  let t = t0 + 0.6;
  for (const s of s3) {
    H.hold(t).to(t + 0.09, s[0], 'out'); t += 0.09;
    let L = 0; for (let i = 1; i < s.length; i += 1) L += len(sub(s[i], s[i - 1]));
    const d = Math.max(0.1, L / speed);
    H.path(t, t + d, s);
    b.look.hold(t).path(t, t + d, s.map((p) => [p[0] * 0.6 + cx * 0.4, p[1] * 0.6 + cy * 0.4, p[2]]));
    b.trail.push({ hand, from: Math.round(t * 1e3) / 1e3, to: Math.round((t + d) * 1e3) / 1e3, color });
    t += d;
    H.to(t + 0.1, off(s[s.length - 1]), 'out'); t += 0.1;
  }
  b.dur = Math.max(b.dur, t);
  return t;
}
const finishWriting = (b, t, pause = 0.45) => {
  hold(b, t);
  keys(b, [[t, {}], [t + pause, { look: [0, 0.5, 1.6], head: [0, 0, -0.06] }]]);
  return relax(b, t + pause + 0.25, 0.6);
};
const to3 = (cx, cy, s) => (stroke) => stroke.map(([u, v]) => [cx + u * s, cy + v * s]);

function drawShape(b, name, { size = 'big', zone = 'mc' } = {}) {
  const [cx, cy] = zoneAt(zone);
  const s = size === 'big' ? 0.13 : 0.065;
  const strokes = SHAPES[name][1]().map(to3(cx, cy, s));
  const t = strokesOnBoard(b, strokes, { speed: size === 'big' ? 0.34 : 0.22 });
  finishWriting(b, t);
}

const WRITE_KINDS = {
  word: ['كلمة', (r, x, y) => wordStrokes(r, x + 0.07, y, 0.14, 0.035)],
  words: ['جملة قصيرة', (r, x, y) => [...wordStrokes(r, x + 0.12, y, 0.1, 0.03), ...wordStrokes(r, x - 0.01, y, 0.1, 0.03)]],
  number: ['رقم', (r, x, y) => { const n = String(10 + Math.floor(r() * 890)); return glyphStrokes(n, x - glyphWidth(n, 0.05) / 2, y - 0.02, 0.05); }],
  equation: ['معادلة', (r, x, y) => { const a = 1 + Math.floor(r() * 9); const c = 1 + Math.floor(r() * 9); const e = `${a}+${c}=${a + c}`; return glyphStrokes(e, x - glyphWidth(e, 0.04) / 2, y - 0.02, 0.04); }],
  fraction: ['كسر', (r, x, y) => { const a = String(1 + Math.floor(r() * 8)); const c = String(2 + Math.floor(r() * 8)); return [...glyphStrokes(a, x - 0.013, y + 0.015, 0.035), [[x - 0.035, y + 0.005], [x + 0.035, y + 0.005]], ...glyphStrokes(c, x - 0.013, y - 0.045, 0.035)]; }],
  underlined: ['كلمة وخط تحتها', (r, x, y) => [...wordStrokes(r, x + 0.07, y, 0.14, 0.035), [[x + 0.08, y - 0.04], [x - 0.08, y - 0.04]]]],
};

/** Points at a spot: the arm reaches toward it (not touching), index finger out, eyes there, then back to the class. */
function pointAt(b, hand, at, { t0 = 0, taps = 0, holdFor = 1.1, look = true } = {}) {
  const S = AUTHOR_SHOULDER[hand]; // clips are written on the human body
  const d = sub(at, S); const n = unit(d);
  const goal = add(S, mul(n, Math.min(len(d) * 0.88, 0.46)));
  const pre = add(goal, mul(n, -0.05));
  const twist = clamp(Math.atan2(at[0], 0.7) * 0.45, -0.35, 0.35);
  let t = keys(b, [[t0, {}], [t0 + 0.45, { [hand]: pre, [`${hand}s`]: 'count_1', torso: [0.03, twist, 0], ...(look ? { look: at } : {}) }], [t0 + 0.65, { [hand]: goal, ease: 'out' }]]);
  for (let i = 0; i < taps; i += 1) t = keys(b, [[t, {}], [t + 0.14, { [hand]: add(goal, mul(n, 0.035)) }], [t + 0.3, { [hand]: goal }]]);
  t = hold(b, t + holdFor);
  if (look) t = keys(b, [[t, {}], [t + 0.35, { look: 'rest' }]]);
  return t;
}

/** Sweeps a hand along a path (tracing under a line, round an area), finger out. */
function sweep(b, hand, pts, { t0 = 0, speed = 0.35 } = {}) {
  const H = b[hand];
  const on = pts.map((p) => [p[0], p[1], BOARD.z - 0.04]);
  keys(b, [[t0, {}], [t0 + 0.5, { [hand]: on[0], [`${hand}s`]: 'count_1', look: on[0], torso: [0.04, 0, 0] }]]);
  let L = 0; for (let i = 1; i < on.length; i += 1) L += len(sub(on[i], on[i - 1]));
  const d = Math.max(0.4, L / speed);
  H.path(t0 + 0.5, t0 + 0.5 + d, on, 'io');
  b.look.path(t0 + 0.5, t0 + 0.5 + d, on, 'io');
  b.dur = Math.max(b.dur, t0 + 0.5 + d);
  return hold(b, t0 + 0.5 + d + 0.35);
}

const PLACES = {
  right: ['من اليمين', [0.2, 0.15, 0.3]], left: ['من اليسار', [-0.2, 0.15, 0.3]], center: ['من الوسط', [0, 0.2, 0.32]],
  high: ['من فوق', [0, 0.62, 0.3]], high_right: ['من فوق يمين', [0.18, 0.6, 0.3]], high_left: ['من فوق يسار', [-0.18, 0.6, 0.3]],
  front: ['من قدام', [0, 0.3, 0.45]], near: ['من عنده', [0, 0.3, 0.16]], low: ['من تحت', [0, 0.02, 0.3]],
};
/** Picks a thing up at A, carries it along an arc and puts it down at B. */
function drag(b, kind, from, to, { arcH = 0.08, hand = null, showFor = 0 } = {}) {
  const k = hand || (from[0] > 0.05 ? 'L' : 'R');
  const above = (p, h) => [p[0], p[1] + h, p[2] - 0.02];
  let t = keys(b, [[0, {}], [0.55, { [k]: above(from, 0.06), [`${k}s`]: 'open', [`${k}p`]: 'down', look: from, torso: [0.08, clamp(Math.atan2(from[0], 0.7) * 0.5, -0.3, 0.3), 0] }],
    [0.8, { [k]: from, ease: 'out' }]]);
  b.shape(k, t, 'grip');
  const grab = t + 0.12;
  t = keys(b, [[grab, {}], [grab + 0.25, { [k]: above(from, 0.05) }]]);
  const mid = add(mul(add(from, to), 0.5), [0, arcH + 0.04, -0.02]);
  const pts = Array.from({ length: 13 }, (_, i) => { const u = i / 12; const a = mix(mix(above(from, 0.05), mid, u), mix(mid, above(to, 0.04), u), u); return a; });
  const d = Math.max(0.6, len(sub(to, from)) / 0.4);
  b[k].path(t, t + d, pts, 'io');
  b.look.hold(t).path(t, t + d, pts, 'io');
  keys(b, [[t, {}], [t + d, { torso: [0.08, clamp(Math.atan2(to[0], 0.7) * 0.5, -0.3, 0.3), 0] }]]);
  t += d;
  if (showFor) t = keys(b, [[t, {}], [t + 0.2, { look: 'rest' }], [t + 0.2 + showFor, { look: to }]]);
  t = keys(b, [[t, {}], [t + 0.22, { [k]: to, ease: 'out' }]]);
  const release = t;
  b.shape(k, t, 'open');
  t = keys(b, [[t + 0.12, {}], [t + 0.35, { [k]: above(to, 0.07) }]]);
  b.props.push({ kind, hand: k, show: 0, grab: Math.round(grab * 1e3) / 1e3, release: Math.round(release * 1e3) / 1e3, hide: Math.round((t + 1.6) * 1e3) / 1e3 });
  return relax(b, hold(b, t + 0.15), 0.6);
}

/** Walking along a straight line (yaw already set): root moves from A to B with stepping legs and swinging arms. */
function walkLeg(b, t0, from, to, { speed = 0.6, swing = 0.09, amp = 0.38, knee = 0.6 } = {}) {
  const L = len(sub(to, from));
  const d = Math.max(0.6, L / speed);
  const steps = Math.max(2, Math.round(L / 0.3));
  b.root.hold(t0).to(t0 + d, to, 'io');
  b.walks.push({ t0, t1: t0 + d, f: steps / 2 / d, amp, knee, swing, bob: 0.012 });
  b.dur = Math.max(b.dur, t0 + d);
  return t0 + d;
}
/** Turns on the spot to a facing (radians; 0 faces the class), with little steps. */
function turnTo(b, t0, yaw, d = 0.55) {
  b.yaw.hold(t0).to(t0 + d, yaw, 'io');
  b.walks.push({ t0, t1: t0 + d, f: 2 / d / 2, amp: 0.12, knee: 0.35, swing: 0 });
  b.dur = Math.max(b.dur, t0 + d);
  return t0 + d;
}
const faceDir = (v) => Math.atan2(v[0], v[2]);
/** Out to a spot and back, facing the class at the end. */
function outAndBack(b, dest, { speed = 0.6, at = null } = {}) {
  let t = turnTo(b, 0, faceDir(dest));
  t = walkLeg(b, t, [0, 0, 0], dest, { speed });
  if (at) t = at(t);
  t = turnTo(b, t, faceDir(mul(dest, -1)));
  t = walkLeg(b, t, dest, [0, 0, 0], { speed });
  return turnTo(b, t, 0);
}

// ------------------------------------------------------------------ the catalogue
const CATS = Object.freeze({
  write: 'كتابة', draw: 'رسم', point: 'إشارة', move: 'سحب وتحريك', walk: 'مشي', count: 'عد وأرقام', size: 'أحجام ومقارنة', explain: 'تعابير الشرح',
});
const CAT_WORDS = {
  write: 'يكتب كتابة اكتب السبورة write writing', draw: 'يرسم رسم ارسم شكل draw drawing shape', point: 'يأشر يشير اشارة يوري أشر اشر وري point pointing',
  move: 'يسحب يحرك ينقل يشيل يحط سحب تحريك اسحب حرك انقل شيل حط drag move', walk: 'يمشي مشي خطوة يتحرك امش امشي تمشى روح walk', count: 'يعد عد رقم أرقام اصابع حساب اعد count number',
  size: 'حجم كبير صغير مقارنة اكبر اصغر size compare', explain: 'شرح يشرح تعبير ايماءة gesture explain',
};
const LIST = [];
const add1 = (id, cat, ar, en, make, words = '') => LIST.push({ id, cat, ar, en, make, words });

// writing: 6 kinds × 9 places, plus whole-board writing
for (const z of ZONES) {
  for (const [kind, [kar, fn]] of Object.entries(WRITE_KINDS)) {
    add1(`write_${kind}_${z}`, 'write', `يكتب ${kar} ${zoneAr(z)}`, `writes a ${kind} on the board, ${z}`, (b, r) => {
      const [x, y] = zoneAt(z);
      finishWriting(b, strokesOnBoard(b, fn(r, x, y)));
    }, `${kar} ${zoneAr(z)}`);
  }
}
const BOARD_WRITES = {
  paragraph: ['فقرة من ثلاث أسطر', (r) => [0.6, 0.5, 0.4].flatMap((y) => [...wordStrokes(r, 0.2, y, 0.16, 0.03), ...wordStrokes(r, 0.0, y, 0.16, 0.03)])],
  list: ['قائمة نقاط', (r) => [0.6, 0.48, 0.36].flatMap((y) => [[[0.2, y + 0.012], [0.205, y + 0.008]], ...wordStrokes(r, 0.17, y, 0.2, 0.03)])],
  steps: ['خطوات مرقمة', (r) => [0.6, 0.48, 0.36].flatMap((y, i) => [...glyphStrokes(String(i + 1), 0.2, y - 0.01, 0.035), ...wordStrokes(r, 0.17, y, 0.22, 0.03)])],
  title: ['عنوان وخط تحته', (r) => [...wordStrokes(r, 0.15, 0.6, 0.3, 0.05), [[0.16, 0.55], [-0.16, 0.55]]]],
  long_equation: ['معادلة طويلة', (r) => { const e = `${2 + Math.floor(r() * 7)}x+${1 + Math.floor(r() * 9)}=${10 + Math.floor(r() * 30)}`; return glyphStrokes(e, -glyphWidth(e, 0.05) / 2, 0.42, 0.05); }],
  column_add: ['جمع عمودي', (r) => { const a = String(10 + Math.floor(r() * 80)); const c = String(10 + Math.floor(r() * 9)); const s = String(Number(a) + Number(c)); return [...glyphStrokes(a, -0.02, 0.55, 0.045), ...glyphStrokes(`+${c}`, -0.06, 0.47, 0.045), [[-0.08, 0.45], [0.08, 0.45]], ...glyphStrokes(s, -0.02 - (s.length - 2) * 0.04, 0.38, 0.045)]; }],
  question_mark: ['علامة استفهام كبيرة', () => glyphStrokes('?', -0.04, 0.32, 0.22)],
  solve_and_circle: ['يحل ويحوّط الجواب', (r) => { const a = 2 + Math.floor(r() * 7); const e = `${a}x${a}=${a * a}`; return [...glyphStrokes(e, -0.12, 0.45, 0.045), arc(0.08, 0.47, 0.06, 0.045, 0, Math.PI * 2.1, 18)]; }],
  two_columns: ['عمودين للمقارنة', (r) => [[[0, 0.66], [0, 0.26]], ...wordStrokes(r, 0.17, 0.6, 0.12, 0.03), ...wordStrokes(r, -0.04, 0.6, 0.12, 0.03), [[0.2, 0.55], [-0.2, 0.55]]]],
  date: ['تاريخ اليوم فوق', (r) => { const d = `${1 + Math.floor(r() * 28)}/${1 + Math.floor(r() * 12)}`; return glyphStrokes(d, 0.05, 0.62, 0.035); }],
};
for (const [k, [ar, fn]] of Object.entries(BOARD_WRITES)) add1(`write_${k}`, 'write', `يكتب ${ar}`, `writes ${k.replace(/_/g, ' ')} on the board`, (b, r) => finishWriting(b, strokesOnBoard(b, fn(r))), ar);

// drawing: every shape big in the middle and small at the side
for (const name of SHAPE_NAMES) {
  const ar = SHAPES[name][0];
  add1(`draw_${name}`, 'draw', `يرسم ${ar} بحجم كبير`, `draws a big ${name.replace(/_/g, ' ')}`, (b) => drawShape(b, name, { size: 'big' }), `${ar} كبير`);
  add1(`draw_${name}_small`, 'draw', `يرسم ${ar} بحجم صغير`, `draws a small ${name.replace(/_/g, ' ')}`, (b) => drawShape(b, name, { size: 'small', zone: 'mr' }), `${ar} صغير`);
}

// pointing
for (const z of ZONES) {
  add1(`point_${z}`, 'point', `يأشر ${zoneAr(z)}`, `points at the board, ${z}`, (b) => relax(b, pointAt(b, z[1] === 'r' ? 'L' : 'R', zoneAt(z))), zoneAr(z));
  add1(`point_other_hand_${z}`, 'point', `يأشر باليد الثانية ${zoneAr(z)}`, `points with the other hand, ${z}`, (b) => relax(b, pointAt(b, z[1] === 'r' ? 'R' : 'L', zoneAt(z))), zoneAr(z));
  add1(`point_tap_${z}`, 'point', `يدق بإصبعه ${zoneAr(z)} (انتبهوا هني)`, `taps the board three times, ${z}`, (b) => relax(b, pointAt(b, z[1] === 'r' ? 'L' : 'R', zoneAt(z), { taps: 3, holdFor: 0.5 })), `يدق هني ${zoneAr(z)}`);
}
for (const row of ['t', 'm', 'b']) {
  const y = BOARD.rows[row];
  add1(`sweep_rtl_${row}`, 'point', `يمرر إصبعه على السطر ${ROW_AR[row]} من اليمين لليسار`, `traces along the ${row} row right to left`, (b) => relax(b, sweep(b, 'R', [[0.2, y], [-0.2, y]])), 'يمرر سطر تحت الكلام يقرأ');
  add1(`sweep_ltr_${row}`, 'point', `يمرر إصبعه على السطر ${ROW_AR[row]} من اليسار لليمين`, `traces along the ${row} row left to right`, (b) => relax(b, sweep(b, 'R', [[-0.2, y], [0.2, y]])), 'يمرر سطر معادلة');
}
add1('sweep_down', 'point', 'يمرر إصبعه من فوق لتحت', 'traces down the board', (b) => relax(b, sweep(b, 'R', [[0, 0.62], [0, 0.26]])), 'خطوة خطوة');
add1('sweep_circle', 'point', 'يدوّر بإصبعه حول الشي اللي بالوسط', 'circles the middle with a finger', (b) => relax(b, sweep(b, 'R', arc(0, 0.44, 0.12, 0.09, 0, Math.PI * 2, 24).map(([x, y]) => [x, y]))), 'حول دائرة يحدد');
const POINT_MORE = {
  self: ['يأشر على نفسه (أنا)', (b) => keys(b, [[0.5, { R: [-0.02, 0.3, 0.12], Rs: 'count_1', Rp: 'back', head: [0.1, 0, 0] }], [1.6, {}]])],
  class: ['يأشر على الطلاب (أنتو)', (b) => keys(b, [[0.5, { R: [-0.1, 0.42, 0.45], Rs: 'count_1' }], [0.75, { R: [-0.08, 0.42, 0.48] }], [1.7, {}]])],
  up: ['يأشر لفوق', (b) => keys(b, [[0.55, { R: [-0.2, 0.92, 0.1], Rs: 'count_1', look: [0, 1.6, 1] }], [1.6, {}]])],
  down: ['يأشر لتحت', (b) => keys(b, [[0.55, { R: [-0.25, 0.05, 0.3], Rs: 'count_1', look: [0, -0.4, 0.8], head: [0.15, 0, 0] }], [1.6, {}]])],
  sides: ['هذا الطرف والطرف الثاني', (b) => keys(b, [[0.5, { L: [0.32, 0.3, 0.25], Ls: 'open', Lp: 'up', look: [0.4, 0.3, 0.6] }], [1.4, {}], [1.9, { L: 'rest', R: [-0.32, 0.3, 0.25], Rs: 'open', Rp: 'up', look: [-0.4, 0.3, 0.6] }], [2.8, {}]])],
  both_sides: ['يأشر بيديه الثنتين للطرفين', (b) => keys(b, [[0.6, { L: [0.42, 0.45, 0.2], R: [-0.42, 0.45, 0.2], Ls: 'count_1', Rs: 'count_1' }], [1.8, {}]])],
  then_class: ['يأشر على السبورة ويرجع يطالع الطلاب', (b) => { const t = pointAt(b, 'R', zoneAt('mc'), { holdFor: 0.5 }); keys(b, [[t, {}], [t + 0.3, { look: 'rest', head: [-0.05, 0, 0] }], [t + 1, {}]]); }],
  count_three: ['يعد ثلاث أشياء على السبورة', (b) => { let t = 0; for (const z of ['ml', 'mc', 'mr']) t = pointAt(b, 'R', zoneAt(z), { t0: t, holdFor: 0.35, taps: 1 }); }],
  count_five: ['يعد خمس أشياء على السطر', (b) => { let t = 0; for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) t = pointAt(b, 'R', [x, 0.44, BOARD.z], { t0: t, holdFor: 0.2, taps: 1 }); }],
};
for (const [k, [ar, fn]] of Object.entries(POINT_MORE)) add1(`point_${k}`, 'point', ar, `points: ${k.replace(/_/g, ' ')}`, (b) => { fn(b); relax(b, b.end()); }, ar);

// moving things
const MOVES = {
  right_to_left: ['من اليمين لليسار', 'right', 'left'], left_to_right: ['من اليسار لليمين', 'left', 'right'],
  up: ['لفوق', 'center', 'high'], down: ['لتحت', 'high', 'low'], to_center_from_right: ['من اليمين للوسط', 'right', 'center'],
  to_center_from_left: ['من اليسار للوسط', 'left', 'center'], out_right: ['من الوسط لليمين', 'center', 'right'], out_left: ['من الوسط لليسار', 'center', 'left'],
  to_class: ['لقدام صوب الطلاب', 'near', 'front'], away: ['لورا صوبه', 'front', 'near'], up_right: ['من تحت يسار لفوق يمين', 'left', 'high_right'],
  down_left: ['من فوق يمين لتحت يسار', 'high_right', 'left'], to_board_left: ['ويعلقه فوق يسار', 'center', 'high_left'], from_board_right: ['من فوق يمين لتحت', 'high_right', 'low'],
};
const PROPS = { ball: 'كرة', box: 'صندوق', card: 'بطاقة' };
for (const [prop, par] of Object.entries(PROPS)) {
  for (const [m, [ar, a, c]] of Object.entries(MOVES)) {
    add1(`move_${prop}_${m}`, 'move', `يسحب ${par} ${ar}`, `drags a ${prop} ${m.replace(/_/g, ' ')}`, (b) => drag(b, prop, PLACES[a][1], PLACES[c][1]), `${par} ${ar}`);
  }
  add1(`move_${prop}_show`, 'move', `يرفع ${par} ويوريها للطلاب`, `picks up a ${prop} and shows it`, (b) => drag(b, prop, PLACES.center[1], [0, 0.55, 0.4], { hand: 'R', showFor: 1 }), `يوري ${par} يرفع`);
  add1(`move_${prop}_toss`, 'move', `يرمي ${par} رمية خفيفة من جهة لجهة`, `tosses a ${prop} across in a high arc`, (b) => drag(b, prop, PLACES.left[1], PLACES.right[1], { arcH: 0.32, hand: 'R' }), `يرمي ${par}`);
}

// walking
const WALKS = {
  left: ['يمشي لليسار ويرجع', [-0.6, 0, 0]], right: ['يمشي لليمين ويرجع', [0.6, 0, 0]],
  forward: ['يتقدم خطوتين صوب الطلاب ويرجع', [0, 0, 0.5]], back: ['يرجع لورا خطوتين ويتقدم', [0, 0, -0.45]],
  far_left: ['يمشي بعيد لليسار ويرجع', [-0.85, 0, 0]], far_right: ['يمشي بعيد لليمين ويرجع', [0.85, 0, 0]],
};
for (const [k, [ar, dest]] of Object.entries(WALKS)) {
  for (const [sp, sar, v] of [['', '', 0.6], ['_slow', ' على راحته', 0.35], ['_fast', ' بسرعة', 1]]) {
    if ((k === 'forward' || k === 'back') && sp) continue;
    add1(`walk_${k}${sp}`, 'walk', `${ar}${sar}`, `walks ${k} and back${sp.replace('_', ' ')}`, (b) => outAndBack(b, dest, { speed: v }), ar);
  }
}
const stepSide = (b, x) => { b.root.hold(0).to(0.6, [x, 0, 0]); b.walks.push({ t0: 0, t1: 0.6, f: 1 / 0.6, amp: 0.15, knee: 0.4, swing: 0 }); keys(b, [[0.6, { legs: [0, 0, 0, 0, x > 0 ? 0.12 : -0.12, x > 0 ? -0.12 : 0.12] }], [1.1, { legs: 'rest' }], [1.6, {}]]); b.root.hold(1.6).to(2.2, [0, 0, 0]); b.walks.push({ t0: 1.6, t1: 2.2, f: 1 / 0.6, amp: 0.15, knee: 0.4, swing: 0 }); b.dur = 2.3; };
const WALK_MORE = {
  step_left: ['خطوة على جنب لليسار ويرجع', (b) => stepSide(b, -0.25)],
  step_right: ['خطوة على جنب لليمين ويرجع', (b) => stepSide(b, 0.25)],
  in_place: ['يمشي في مكانه', (b) => { b.walks.push({ t0: 0, t1: 3, f: 0.9, amp: 0.3, knee: 0.7, swing: 0.08, bob: 0.01 }); b.dur = 3; }],
  march: ['يمشي مشية عسكرية في مكانه', (b) => { b.walks.push({ t0: 0, t1: 3, f: 0.8, amp: 0.7, knee: 1.2, swing: 0.16, bob: 0.015 }); b.dur = 3; }],
  turn_around: ['يلف دورة كاملة', (b) => { let t = turnTo(b, 0, Math.PI, 0.9); t = turnTo(b, t + 0.2, Math.PI * 2, 0.9); }],
  look_left: ['يلتفت لليسار يدوّر بعيونه', (b) => keys(b, [[0.6, { yaw: -0.5, look: [-1.5, 0.55, 1.2] }], [1.8, {}], [2.4, { yaw: 0, look: 'rest' }]])],
  look_right: ['يلتفت لليمين يدوّر بعيونه', (b) => keys(b, [[0.6, { yaw: 0.5, look: [1.5, 0.55, 1.2] }], [1.8, {}], [2.4, { yaw: 0, look: 'rest' }]])],
  pace_thinking: ['يمشي رايح جاي يفكر', (b) => { keys(b, [[0.5, { R: [-0.04, 0.5, 0.12], Rs: 'think', head: [0.1, 0, 0.08] }]]); let t = turnTo(b, 0.3, -Math.PI / 2); t = walkLeg(b, t, [0, 0, 0], [-0.45, 0, 0], { speed: 0.35, swing: 0 }); t = turnTo(b, t, Math.PI / 2, 0.8); t = walkLeg(b, t, [-0.45, 0, 0], [0, 0, 0], { speed: 0.35, swing: 0 }); turnTo(b, t, 0); keys(b, [[b.end() - 0.1, {}]]); }],
  tiptoe: ['يمشي على أطراف أصابعه', (b) => outAndBack(b, [-0.4, 0, 0], { speed: 0.3 })],
  jump: ['ينط نطة صغيرة', (b) => { keys(b, [[0.35, { legs: [-0.35, -0.35, 0.7, 0.7], torso: [0.1, 0, 0] }], [0.55, { legs: 'rest', torso: 'rest', root: [0, 0.12, 0], ease: 'out' }], [0.75, { root: [0, 0, 0], ease: 'in' }], [0.95, { legs: [-0.2, -0.2, 0.4, 0.4] }], [1.3, { legs: 'rest' }]]); }],
  jump_happy: ['ينط فرحان ويديه فوق', (b) => { keys(b, [[0.35, { legs: [-0.35, -0.35, 0.7, 0.7], R: [-0.25, 0.1, 0.1], L: [0.25, 0.1, 0.1] }], [0.6, { legs: 'rest', root: [0, 0.16, 0], R: [-0.3, 0.95, 0.05], L: [0.3, 0.95, 0.05], Rs: 'spread', Ls: 'spread', ease: 'out' }], [0.85, { root: [0, 0, 0], ease: 'in' }], [1.05, { legs: [-0.2, -0.2, 0.4, 0.4] }], [1.6, { legs: 'rest', R: 'rest', L: 'rest' }]]); }],
  crouch_look: ['ينزل يطالع شي تحت', (b) => keys(b, [[0.7, { legs: [-0.7, -0.7, 1.3, 1.3], torso: [0.35, 0, 0], look: [0, -0.6, 0.6] }], [2, {}], [2.7, { legs: 'rest', torso: 'rest', look: 'rest' }]])],
  crouch_pick: ['ينزل ياخذ شي من تحت ويرفعه', (b) => { keys(b, [[0.7, { legs: [-0.7, -0.7, 1.3, 1.3], torso: [0.4, 0, 0], R: [-0.12, -0.35, 0.35], Rs: 'open', look: [0, -0.6, 0.6] }]]); b.shape('R', 0.75, 'grip'); keys(b, [[0.9, {}], [1.7, { legs: 'rest', torso: 'rest', R: [-0.05, 0.5, 0.38], look: [0, 0.5, 0.5] }], [2.6, {}]]); b.props.push({ kind: 'ball', hand: 'R', show: 0, grab: 0.85, release: null, hide: 3.6 }); }],
  bow: ['ينحني تحية', (b) => keys(b, [[0.7, { torso: [0.55, 0, 0], head: [0.2, 0, 0], R: [-0.12, 0.1, 0.12], L: [0.12, 0.1, 0.12] }], [1.4, {}], [2.1, { torso: 'rest', head: 'rest', R: 'rest', L: 'rest' }]])],
  lean_in: ['يميل صوب الطلاب كأنه يقول سر', (b) => keys(b, [[0.6, { torso: [0.3, 0, 0.08], R: [-0.02, 0.48, 0.2], Rs: 'open', Rp: 'in', head: [0.05, 0, 0.12] }], [2, {}], [2.6, { torso: 'rest', R: 'rest', Rp: 'rest', head: 'rest' }]])],
  forward_present: ['يتقدم خطوة ويفتح يديه يعرض', (b) => { const t = walkLeg(b, 0, [0, 0, 0], [0, 0, 0.3], { speed: 0.5 }); keys(b, [[t, {}], [t + 0.5, { R: [-0.42, 0.3, 0.3], L: [0.42, 0.3, 0.3], Rs: 'open', Ls: 'open', Rp: 'up', Lp: 'up' }], [t + 1.5, {}], [t + 2, { R: 'rest', L: 'rest', Rp: 'rest', Lp: 'rest' }]]); walkLeg(b, t + 2, [0, 0, 0.3], [0, 0, 0], { speed: 0.4 }); }],
  back_reveal: ['يرجع خطوة ويأشر على السبورة يكشفها', (b) => { const t = walkLeg(b, 0, [0, 0, 0], [0.25, 0, -0.15], { speed: 0.4 }); keys(b, [[t, {}], [t + 0.5, { R: [-0.35, 0.45, 0.25], Rs: 'open', Rp: 'up', look: [0, 0.44, 0.3] }], [t + 1.6, { look: 'rest' }], [t + 2, { R: 'rest', Rp: 'rest' }]]); walkLeg(b, t + 2, [0.25, 0, -0.15], [0, 0, 0], { speed: 0.4 }); }],
  spin: ['يلف لفة سريعة فرحان', (b) => { turnTo(b, 0, Math.PI * 2, 1.1); keys(b, [[0.4, { R: [-0.35, 0.6, 0.1], L: [0.35, 0.6, 0.1] }], [1.1, { R: 'rest', L: 'rest' }]]); }],
  walk_explain: ['يمشي على راحته وهو يشرح بيده', (b) => { outAndBack(b, [-0.5, 0, 0], { speed: 0.35 }); const e = b.end(); for (let t = 0.6; t < e - 0.8; t += 0.8) keys(b, [[t, {}], [t + 0.35, { R: [-0.25, 0.3, 0.3], Rs: 'open', Rp: 'up' }], [t + 0.7, { R: [-0.22, 0.22, 0.25] }]]); relax(b, e - 0.6); }],
  sway_listen: ['يتمايل شوي وهو يسمع', (b) => keys(b, [[0.8, { torso: [0, 0, 0.06], head: [0, 0, 0.1] }], [1.6, { torso: [0, 0, -0.06], head: [0, 0, -0.1] }], [2.4, { torso: [0, 0, 0.04], head: [0, 0, 0.06] }], [3, { torso: 'rest', head: 'rest' }]])],
  walk_point_left: ['يمشي لليسار ويأشر على شي هناك ويرجع', (b) => outAndBack(b, [-0.6, 0, 0], { at: (t) => { const tt = turnTo(b, t, 0); keys(b, [[tt, {}]]); return relax(b, pointAt(b, 'R', [-0.4, 0.4, 0.3], { t0: tt })); } })],
  walk_point_right: ['يمشي لليمين ويأشر على شي هناك ويرجع', (b) => outAndBack(b, [0.6, 0, 0], { at: (t) => { const tt = turnTo(b, t, 0); keys(b, [[tt, {}]]); return relax(b, pointAt(b, 'L', [0.4, 0.4, 0.3], { t0: tt })); } })],
  walk_write_left: ['يمشي لليسار ويكتب كلمة ويرجع', (b, r) => outAndBack(b, [-0.5, 0, 0], { at: (t) => { const tt = turnTo(b, t, 0); keys(b, [[tt, {}]]); return finishWriting(b, strokesOnBoard(b, wordStrokes(r, 0.05, 0.45, 0.14, 0.035), { t0: tt })); } })],
  walk_write_right: ['يمشي لليمين ويكتب رقم ويرجع', (b) => outAndBack(b, [0.5, 0, 0], { at: (t) => { const tt = turnTo(b, t, 0); keys(b, [[tt, {}]]); return finishWriting(b, strokesOnBoard(b, glyphStrokes('25', -0.05, 0.42, 0.05), { t0: tt })); } })],
};
for (const [k, [ar, fn]] of Object.entries(WALK_MORE)) add1(`walk_${k}`, 'walk', ar, `walk: ${k.replace(/_/g, ' ')}`, (b, r) => { fn(b, r); relax(b, b.end(), 0.4); }, ar);

// counting, signs, angles and clock hours
const AR_NUM = ['', 'واحد', 'اثنين', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة'];
const showHand = (k, n, extra = {}) => ({ [k]: k === 'R' ? [-0.24, 0.52, 0.24] : [0.24, 0.52, 0.24], [`${k}s`]: `count_${n}`, [`${k}p`]: 'front', ...extra });
for (let n = 1; n <= 5; n += 1) {
  add1(`count_right_${n}`, 'count', `يوري ${AR_NUM[n]} بأصابع يده`, `shows ${n} on the fingers`, (b) => { keys(b, [[0.5, showHand('R', n, { look: [-0.2, 0.55, 0.4] })], [0.8, { look: 'rest' }], [2, {}]]); relax(b, 2); }, `${AR_NUM[n]} ${n} اصابع`);
  add1(`count_left_${n}`, 'count', `يوري ${AR_NUM[n]} باليد الثانية`, `shows ${n} with the other hand`, (b) => { keys(b, [[0.5, showHand('L', n)], [2, {}]]); relax(b, 2); }, `${AR_NUM[n]} ${n} اصابع`);
}
for (let n = 6; n <= 10; n += 1) add1(`count_both_${n}`, 'count', `يوري ${AR_NUM[n]} بيديه الثنتين`, `shows ${n} with both hands`, (b) => { keys(b, [[0.5, { ...showHand('L', 5), ...showHand('R', n - 5) }], [2.2, {}]]); relax(b, 2.2); }, `${AR_NUM[n]} ${n} اصابع`);
add1('count_up', 'count', 'يعد من واحد لين خمسة على أصابعه', 'counts up one to five', (b) => { let t = 0; for (let n = 1; n <= 5; n += 1) t = keys(b, [[t + 0.45, showHand('R', n, { head: [n % 2 ? 0.08 : -0.02, 0, 0] })], [t + 0.75, {}]]); relax(b, t + 0.3); }, 'يعد واحد اثنين ثلاثة');
add1('count_down', 'count', 'يعد تنازلي من خمسة لين واحد', 'counts down five to one', (b) => { let t = 0; for (let n = 5; n >= 1; n -= 1) t = keys(b, [[t + 0.45, showHand('R', n)], [t + 0.75, {}]]); relax(b, t + 0.3); }, 'تنازلي عد عكسي');
const SIGNS = {
  plus: ['يسوي علامة زائد بيديه', { R: [0.02, 0.42, 0.3], L: [0, 0.3, 0.3], Rs: 'open', Ls: 'open', Rp: 'back', Lp: 'in' }],
  minus: ['يسوي علامة ناقص بيده', { R: [0.08, 0.38, 0.3], Rs: 'open', Rp: 'down' }],
  equals: ['يسوي علامة يساوي بيديه', { R: [0.1, 0.42, 0.3], L: [-0.1, 0.34, 0.3], Rs: 'open', Ls: 'open', Rp: 'down', Lp: 'down' }],
  times: ['يسوي علامة ضرب بيديه', { R: [0.1, 0.5, 0.28], L: [-0.1, 0.5, 0.28], Rs: 'open', Ls: 'open', Rp: 'back', Lp: 'back', Rpole: 'out', Lpole: 'out' }],
  divide: ['يسوي علامة قسمة: يد بالنص ونقطة فوق وتحت', { R: [0.08, 0.4, 0.3], Rs: 'open', Rp: 'down', L: [0.0, 0.55, 0.3], Ls: 'count_1' }],
};
for (const [k, [ar, pose]] of Object.entries(SIGNS)) add1(`sign_${k}`, 'count', ar, `makes the ${k} sign`, (b) => { keys(b, [[0.6, { ...pose, look: [0, 0.35, 0.6] }], [0.9, { look: 'rest' }], [2.3, {}]]); relax(b, 2.3); }, ar);
const VERTEX = [0, 0.4, 0.27];
for (const deg of [30, 45, 60, 90, 120, 135, 180]) {
  add1(`angle_${deg}`, 'count', `يوري زاوية ${deg} درجة بذراعيه`, `shows a ${deg} degree angle with his arms`, (b) => {
    const a = (deg * Math.PI) / 180;
    keys(b, [[0.6, { L: add(VERTEX, [0.36, 0, 0]), Ls: 'open', Lp: 'down', look: VERTEX }], [1.3, { R: add(VERTEX, [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0]), Rs: 'open', Rp: 'front' }], [1.7, { look: 'rest' }], [3, {}]]);
    relax(b, 3);
  }, `زاوية ${deg} درجة ${deg === 90 ? 'قائمة' : deg === 180 ? 'مستقيمة' : deg < 90 ? 'حادة' : 'منفرجة'}`);
}
const HOURS = ['', 'وحدة', 'ثنتين', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع', 'عشر', 'إحدى عشر', 'ثنعش'];
const CLOCK = [0, 0.45, 0.28];
for (let h = 1; h <= 12; h += 1) {
  add1(`clock_${h}`, 'count', `يوري الساعة ${HOURS[h]} بذراعيه (عقارب)`, `shows ${h} o'clock with his arms`, (b) => {
    const a = (h * Math.PI) / 6;
    keys(b, [[0.6, { R: add(CLOCK, [0, 0.32, 0]), Rs: 'count_1', Rp: 'front', L: add(CLOCK, [Math.sin(a) * 0.22, Math.cos(a) * 0.22, 0.02]), Ls: 'count_1', look: [0, 0.6, 1] }], [2.6, {}]]);
    relax(b, 2.6);
  }, `ساعة ${HOURS[h]} وقت عقارب`);
}

// sizes and comparisons
const apart = (w, y = 0.32, z = 0.28) => ({ R: [-w / 2, y, z], L: [w / 2, y, z], Rs: 'open', Ls: 'open', Rp: 'in', Lp: 'in' });
const SIZES = {
  small: ['يوري شي صغير بين يديه', [[0.6, apart(0.08)], [2, {}]]],
  medium: ['يوري شي متوسط بين يديه', [[0.6, apart(0.3)], [2, {}]]],
  big: ['يوري شي كبير بيديه', [[0.7, apart(0.75)], [2, {}]]],
  tall: ['يوري شي طويل لفوق', [[0.7, { R: [-0.12, 0.95, 0.2], L: [0.12, -0.05, 0.25], Rs: 'open', Ls: 'open', Rp: 'down', Lp: 'up', look: [0, 1, 1] }], [2, {}]]],
  short: ['يوري شي قصير', [[0.7, { R: [-0.12, 0.22, 0.3], L: [0.12, 0.08, 0.3], Rs: 'open', Ls: 'open', Rp: 'down', Lp: 'up', look: [0, 0.1, 0.8] }], [2, {}]]],
  grow: ['يديه تبعد عن بعض: يكبر يزيد', [[0.5, apart(0.1)], [2, apart(0.75)], [2.4, {}]]],
  shrink: ['يديه تقرب: يصغر ينقص', [[0.5, apart(0.75)], [2, apart(0.08)], [2.4, {}]]],
  long: ['يوري شي طويل بالعرض', [[0.6, apart(0.12, 0.38)], [1.6, apart(0.85, 0.38)], [2.4, {}]]],
  wide: ['يوري شي عريض', [[0.7, { ...apart(0.7, 0.3), Rp: 'front', Lp: 'front' }], [2, {}]]],
  narrow: ['يوري شي ضيق', [[0.7, apart(0.05, 0.4)], [2, {}]]],
  more: ['يده ترتفع: أكثر', [[0.5, { R: [-0.2, 0.2, 0.3], Rs: 'open', Rp: 'down' }], [1.6, { R: [-0.2, 0.7, 0.3] }], [2.2, {}]]],
  less: ['يده تنزل: أقل', [[0.5, { R: [-0.2, 0.7, 0.3], Rs: 'open', Rp: 'down' }], [1.6, { R: [-0.2, 0.15, 0.3] }], [2.2, {}]]],
  equal: ['يديه على نفس المستوى: يساوي', [[0.6, { R: [-0.25, 0.35, 0.3], L: [0.25, 0.35, 0.3], Rs: 'open', Ls: 'open', Rp: 'down', Lp: 'down' }], [1.3, { R: [-0.25, 0.38, 0.3], L: [0.25, 0.32, 0.3] }], [1.8, { R: [-0.25, 0.35, 0.3], L: [0.25, 0.35, 0.3] }], [2.4, {}]]],
  half: ['يقسم بيده: نص', [[0.6, { L: [0.1, 0.35, 0.3], Ls: 'open', Lp: 'up', R: [-0.02, 0.6, 0.3], Rs: 'open', Rp: 'in' }], [1.1, { R: [-0.02, 0.3, 0.3] }], [2.2, {}]]],
  whole: ['يدوّر بيديه: الكل كامل', [[0.6, apart(0.4, 0.5)], [1.4, apart(0.6, 0.3)], [2, apart(0.1, 0.12)], [2.4, {}]]],
  bigger_right: ['هذا أكبر من هذا (اليمين أكبر)', [[0.6, { L: [0.3, 0.55, 0.25], R: [-0.3, 0.25, 0.25], Ls: 'open', Rs: 'open', Lp: 'down', Rp: 'down', look: [0.3, 0.5, 0.5] }], [1.4, { look: [-0.3, 0.3, 0.5] }], [2.4, { look: 'rest' }]]],
  bigger_left: ['هذا أكبر من هذا (اليسار أكبر)', [[0.6, { R: [-0.3, 0.55, 0.25], L: [0.3, 0.25, 0.25], Ls: 'open', Rs: 'open', Lp: 'down', Rp: 'down', look: [-0.3, 0.5, 0.5] }], [1.4, { look: [0.3, 0.3, 0.5] }], [2.4, { look: 'rest' }]]],
  balance: ['يديه ميزان: ترتفع وحدة وتنزل وحدة', [[0.5, { R: [-0.3, 0.32, 0.25], L: [0.3, 0.32, 0.25], Rs: 'open', Ls: 'open', Rp: 'up', Lp: 'up' }], [1, { R: [-0.3, 0.42, 0.25], L: [0.3, 0.22, 0.25] }], [1.5, { R: [-0.3, 0.22, 0.25], L: [0.3, 0.42, 0.25] }], [2, { R: [-0.3, 0.32, 0.25], L: [0.3, 0.32, 0.25] }], [2.4, {}]]],
  heavy: ['يشيل شي ثقيل', [[0.6, { R: [-0.12, 0.1, 0.3], L: [0.12, 0.1, 0.3], Rs: 'grip', Ls: 'grip', Rp: 'up', Lp: 'up', torso: [0.15, 0, 0] }], [1.6, { R: [-0.12, 0.2, 0.3], L: [0.12, 0.2, 0.3], torso: [0.05, 0, 0], head: [0, 0, 0.1] }], [2.4, {}]]],
  light: ['يرفع شي خفيف بسهولة', [[0.6, { R: [-0.15, 0.15, 0.3], Rs: 'pinch', Rp: 'up' }], [1.1, { R: [-0.15, 0.6, 0.3] }], [2, {}]]],
  trend_up: ['يده تطلع مثل خط يزيد', [[0.5, { R: [0.2, 0.15, 0.3], Rs: 'open', Rp: 'down' }], [2, { R: [-0.25, 0.7, 0.3], ease: 'lin' }], [2.4, {}]]],
  trend_down: ['يده تنزل مثل خط ينقص', [[0.5, { R: [0.2, 0.7, 0.3], Rs: 'open', Rp: 'down' }], [2, { R: [-0.25, 0.15, 0.3], ease: 'lin' }], [2.4, {}]]],
};
for (const [k, [ar, list]] of Object.entries(SIZES)) add1(`size_${k}`, 'size', ar, `size gesture: ${k.replace(/_/g, ' ')}`, (b) => { keys(b, list); relax(b, b.end()); }, ar);

// explaining gestures
const beat = (k, t, n = 3) => Array.from({ length: n }, (_, i) => [[t + i * 0.5 + 0.25, { [k]: [k === 'R' ? -0.2 : 0.2, 0.22, 0.32] }], [t + i * 0.5 + 0.5, { [k]: [k === 'R' ? -0.2 : 0.2, 0.34, 0.3] }]]).flat();
const EXPLAIN = {
  think: ['يفكر ويده على ذقنه', [[0.6, { R: [-0.03, 0.5, 0.13], Rs: 'think', Rp: 'back', head: [-0.1, 0.1, 0.1], look: [0.6, 1.2, 1] }], [2.6, {}]]],
  idea: ['جته فكرة: يرفع إصبعه', [[0.5, { R: [-0.22, 0.75, 0.15], Rs: 'count_1', Rp: 'front', head: [-0.12, 0, 0] }], [0.7, { R: [-0.22, 0.8, 0.16], ease: 'out' }], [2, {}]]],
  question: ['يسأل: يفتح يديه ويرفع كتوفه', [[0.6, { R: [-0.35, 0.22, 0.25], L: [0.35, 0.22, 0.25], Rs: 'open', Ls: 'open', Rp: 'up', Lp: 'up', head: [0, 0, 0.18] }], [2, {}]]],
  welcome: ['يرحب ويفتح ذراعيه', [[0.7, { R: [-0.5, 0.5, 0.15], L: [0.5, 0.5, 0.15], Rs: 'open', Ls: 'open', Rp: 'front', Lp: 'front', head: [-0.06, 0, 0] }], [2, {}]]],
  listen: ['يحط يده ورا اذنه: أسمعكم', [[0.6, { R: [-0.15, 0.66, 0.05], Rs: 'open', Rp: 'front', head: [0, 0.25, 0.12] }], [2.4, {}]]],
  look_closely: ['يأشر على عيونه: طالعوا زين', [[0.5, { R: [-0.04, 0.64, 0.16], Rs: 'count_2', Rp: 'back' }], [0.9, {}], [1.4, { R: [-0.15, 0.45, 0.45], Rp: 'down' }], [2.3, {}]]],
  attention: ['يرفع يده: انتبهوا', [[0.6, { R: [-0.25, 0.95, 0.05], Rs: 'open', Rp: 'front' }], [2.2, {}]]],
  stop: ['يوقف بكف يده: لحظة', [[0.5, { R: [-0.1, 0.45, 0.4], Rs: 'open', Rp: 'front', ease: 'out' }], [2, {}]]],
  wait: ['يقول اصبر بأصابعه مجموعة', [[0.5, { R: [-0.12, 0.35, 0.3], Rs: 'pinch', Rp: 'up' }], [0.8, { R: [-0.12, 0.4, 0.3] }], [1.1, { R: [-0.12, 0.35, 0.3] }], [2, {}]]],
  beckon: ['يقول تعال بيده', [[0.5, { R: [-0.18, 0.35, 0.35], Rs: 'open', Rp: 'up' }], [0.8, { Rs: 'fist', R: [-0.18, 0.38, 0.25] }], [1.1, { Rs: 'open', R: [-0.18, 0.35, 0.35] }], [1.4, { Rs: 'fist', R: [-0.18, 0.38, 0.25] }], [2, {}]]],
  wave_hello: ['يلوح بيده: هلا', [[0.5, { R: [-0.3, 0.8, 0.12], Rs: 'spread', Rp: 'front' }], [0.8, { R: [-0.38, 0.78, 0.12] }], [1.1, { R: [-0.24, 0.8, 0.12] }], [1.4, { R: [-0.38, 0.78, 0.12] }], [1.7, { R: [-0.28, 0.8, 0.12] }], [2.1, {}]]],
  wave_bye: ['يلوح مع السلامة', [[0.5, { R: [-0.25, 0.62, 0.25], Rs: 'open', Rp: 'front', head: [0, 0, 0.1] }], [0.85, { R: [-0.32, 0.6, 0.25] }], [1.2, { R: [-0.2, 0.62, 0.25] }], [1.55, { R: [-0.32, 0.6, 0.25] }], [2, {}]]],
  clap: ['يصفق', [[0.45, { ...apart(0.25, 0.3, 0.3) }], ...Array.from({ length: 4 }, (_, i) => [[0.6 + i * 0.36, apart(0.02, 0.3, 0.3)], [0.78 + i * 0.36, apart(0.22, 0.3, 0.3)]]).flat(), [2.2, {}]]],
  celebrate: ['يحتفل ويديه فوق', [[0.5, { R: [-0.3, 0.98, 0.05], L: [0.3, 0.98, 0.05], Rs: 'fist', Ls: 'fist', head: [-0.15, 0, 0] }], [0.8, { R: [-0.33, 0.9, 0.05], L: [0.33, 0.9, 0.05] }], [1.1, { R: [-0.3, 0.98, 0.05], L: [0.3, 0.98, 0.05] }], [2, {}]]],
  nod_yes: ['يهز راسه: صح', [[0.3, { head: [0.18, 0, 0] }], [0.6, { head: [-0.05, 0, 0] }], [0.9, { head: [0.18, 0, 0] }], [1.2, { head: [0, 0, 0] }], [1.5, {}]]],
  shake_no: ['يهز راسه: لا', [[0.3, { head: [0, 0.3, 0] }], [0.6, { head: [0, -0.3, 0] }], [0.9, { head: [0, 0.3, 0] }], [1.2, { head: [0, 0, 0] }], [1.5, {}]]],
  emphasis: ['يضرب بيده ثلاث مرات يأكد الكلام', [[0.3, { R: [-0.2, 0.34, 0.3], Rs: 'open', Rp: 'in' }], ...beat('R', 0.3), [2.2, {}]]],
  list_fingers: ['يعد النقاط على أصابع اليد الثانية', [[0.5, { L: [0.12, 0.32, 0.28], Ls: 'count_5', Lp: 'back', R: [0.02, 0.34, 0.3], Rs: 'count_1', look: [0.1, 0.3, 0.3] }], [1, { R: [0.07, 0.36, 0.3] }], [1.5, { R: [0.1, 0.34, 0.3] }], [2, { R: [0.13, 0.31, 0.3] }], [2.6, { look: 'rest' }]]],
  step_by_step: ['خطوة بخطوة: يده تقطع من اليمين لليسار', [[0.4, { R: [0.15, 0.35, 0.3], Rs: 'open', Rp: 'in' }], [0.8, { R: [0.05, 0.28, 0.3] }], [1, { R: [0.05, 0.35, 0.3] }], [1.4, { R: [-0.08, 0.28, 0.3] }], [1.6, { R: [-0.08, 0.35, 0.3] }], [2, { R: [-0.2, 0.28, 0.3] }], [2.5, {}]]],
  connect: ['يجمع يديه: نربط الفكرتين', [[0.5, apart(0.6, 0.34)], [1.4, { ...apart(0.02, 0.34), Rs: 'grip', Ls: 'grip' }], [2.2, {}]]],
  separate: ['يفرق يديه: نفصل', [[0.5, { ...apart(0.04, 0.34), Rp: 'out', Lp: 'out' }], [1.4, apart(0.7, 0.34)], [2.2, {}]]],
  cycle: ['يدوّر يديه: دورة تتكرر', [[0.4, { R: [-0.1, 0.4, 0.3], L: [0.1, 0.3, 0.3], Rs: 'open', Ls: 'open', Rp: 'in', Lp: 'in' }], [0.8, { R: [-0.1, 0.3, 0.36], L: [0.1, 0.4, 0.24] }], [1.2, { R: [-0.1, 0.4, 0.3], L: [0.1, 0.3, 0.3] }], [1.6, { R: [-0.1, 0.3, 0.36], L: [0.1, 0.4, 0.24] }], [2, { R: [-0.1, 0.4, 0.3], L: [0.1, 0.3, 0.3] }], [2.4, {}]]],
  calm: ['يهدّي: كفوفه لتحت', [[0.5, { R: [-0.25, 0.2, 0.3], L: [0.25, 0.2, 0.3], Rs: 'open', Ls: 'open', Rp: 'down', Lp: 'down' }], [1, { R: [-0.25, 0.12, 0.3], L: [0.25, 0.12, 0.3] }], [1.5, { R: [-0.25, 0.18, 0.3], L: [0.25, 0.18, 0.3] }], [2, { R: [-0.25, 0.1, 0.3], L: [0.25, 0.1, 0.3] }], [2.4, {}]]],
  offer: ['يقدّم الفكرة بكفه مفتوح', [[0.6, { R: [-0.28, 0.3, 0.35], Rs: 'open', Rp: 'up', head: [0.05, 0, 0.1] }], [2, {}]]],
  heart: ['يسوي قلب بيديه', [[0.6, { R: [-0.03, 0.4, 0.3], L: [0.03, 0.4, 0.3], Rs: 'chalk', Ls: 'chalk', Rp: 'front', Lp: 'front', Rpole: 'out', Lpole: 'out' }], [2.2, {}]]],
  mind_blown: ['مبهور: يديه عند راسه وتنفتح', [[0.5, { R: [-0.1, 0.68, 0.1], L: [0.1, 0.68, 0.1], Rs: 'fist', Ls: 'fist', Rpole: 'out', Lpole: 'out' }], [0.9, { R: [-0.35, 0.85, 0.1], L: [0.35, 0.85, 0.1], Rs: 'spread', Ls: 'spread', ease: 'out' }], [2.2, {}]]],
  oops: ['أوه غلطة: يده على راسه', [[0.6, { R: [-0.08, 0.78, 0.02], Rs: 'open', Rp: 'down', head: [0.1, 0, 0.15] }], [2, {}]]],
  well_done: ['يأشر على الطالب: أحسنت', [[0.5, { R: [-0.15, 0.42, 0.45], Rs: 'count_1', head: [0.12, 0, 0] }], [0.8, { head: [-0.03, 0, 0] }], [1.1, { head: [0.12, 0, 0] }], [1.4, { head: [0, 0, 0] }], [2, {}]]],
  quiet: ['يحط إصبعه على شفايفه: هدوء', [[0.6, { R: [-0.01, 0.6, 0.15], Rs: 'count_1', Rp: 'in', head: [0.05, 0, 0] }], [2.2, {}]]],
  your_turn: ['يمد كفه للطلاب: دوركم جاوبوا', [[0.6, { R: [-0.15, 0.32, 0.47], Rs: 'open', Rp: 'up', head: [0.03, 0, 0.12] }], [2.2, {}]]],
};
for (const [k, [ar, list]] of Object.entries(EXPLAIN)) add1(`explain_${k}`, 'explain', ar, `explaining gesture: ${k.replace(/_/g, ' ')}`, (b) => { keys(b, list); relax(b, b.end()); }, ar);

export const TEACH_CATEGORIES = CATS;
/** A word and its bare forms: «لليسار» → «اليسار», «يسار»; «والمربع» → «المربع», «مربع». */
function bare(w) {
  const out = [w];
  let r = w;
  if (/^و.{3,}/.test(r)) { r = r.slice(1); out.push(r); }
  if (/^لل.{2,}/.test(r)) { out.push(`ال${r.slice(2)}`); r = r.slice(2); out.push(r); } else if (/^ال.{2,}/.test(r)) { r = r.slice(2); out.push(r); }
  return out;
}
/** The catalogue (no clip data): id, Arabic name, English about, category, search words. */
export const TEACH_CATALOGUE = Object.freeze(LIST.map((c) => Object.freeze({
  id: TEACH_PREFIX + c.id, name: c.ar, about: c.en, cat: c.cat, catName: CATS[c.cat],
  tags: [...new Set(`${c.ar} ${c.words} ${CATS[c.cat]} ${CAT_WORDS[c.cat]} ${c.en}`.toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').split(' ').flatMap(bare).filter((w) => w.length > 1))],
})));
const BY_ID = new Map(LIST.map((c) => [TEACH_PREFIX + c.id, c]));
export const isTeachId = (id) => BY_ID.has(String(id || ''));

const cache = new Map();
/** Runs fn with a body profile ('human' for VRM characters and Blender, 'cartoon' for Khalfoun's own body). */
function withBody(body, fn) {
  const was = P; P = PROFILES[body] || PROFILES.human;
  try { return fn(); } finally { P = was; }
}
/** The playable clip for a catalogue id (built on demand, kept for a while), or null. */
export function teachClip(id, { body = 'human' } = {}) {
  const c = BY_ID.get(String(id || ''));
  if (!c) return null;
  const key = `${PROFILES[body] ? body : 'human'}:${id}`;
  if (cache.has(key)) return cache.get(key);
  const clip = withBody(body, () => { const b = newClip(); c.make(b, rng(hash(c.id))); return bake(b, c); });
  if (PROFILES[body] && body !== 'human') clip.body = body;
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  cache.set(key, clip);
  return clip;
}
/** The clip builder's pose at a time, for tests and the exporters (body frame, metres). */
export function teachPose(id, t, { body = 'human' } = {}) {
  const c = BY_ID.get(String(id || ''));
  if (!c) return null;
  return withBody(body, () => { const b = newClip(); c.make(b, rng(hash(c.id))); return poseAt(b, t); });
}
/** Clips whose words fit the teacher's, best first. */
export function searchTeach(text, { limit = 8, cat = null } = {}) {
  const list = cat ? TEACH_CATALOGUE.filter((c) => c.cat === cat) : TEACH_CATALOGUE;
  return searchMotions(list, text, { limit });
}
/** The writing clip for a place on the screen (left/right/middle and top/bottom), for on-screen writing. */
export function writeClipFor({ side = 'c', row = 'm', kind = 'word' } = {}) {
  const z = `${['t', 'm', 'b'].includes(row) ? row : 'm'}${['r', 'c', 'l'].includes(side) ? side : 'c'}`;
  return `${TEACH_PREFIX}write_${WRITE_KINDS[kind] ? kind : 'word'}_${z}`;
}

// ------------------------------------------------------------------ export: BVH for Blender and other tools
const BVH_PARENT = {
  spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck',
  leftShoulder: 'upperChest', leftUpperArm: 'leftShoulder', leftLowerArm: 'leftUpperArm', leftHand: 'leftLowerArm',
  rightShoulder: 'upperChest', rightUpperArm: 'rightShoulder', rightLowerArm: 'rightUpperArm', rightHand: 'rightLowerArm',
  leftUpperLeg: 'hips', leftLowerLeg: 'leftUpperLeg', leftFoot: 'leftLowerLeg', leftToes: 'leftFoot',
  rightUpperLeg: 'hips', rightLowerLeg: 'rightUpperLeg', rightFoot: 'rightLowerLeg', rightToes: 'rightFoot',
};
const BVH_NAME = (n) => n[0].toUpperCase() + n.slice(1);
const END_SITE = { head: [0, 0.2, 0], leftHand: [0.09, 0, 0], rightHand: [-0.09, 0, 0], leftToes: [0, 0, 0.05], rightToes: [0, 0, 0.05] };
/** A quaternion → BVH Z X Y angles in degrees (rotation = Rz · Rx · Ry). */
function zxy(q) {
  const [x, y, z, w] = q;
  const m12 = 2 * (x * y - z * w); const m22 = 1 - 2 * (x * x + z * z); const m32 = 2 * (y * z + x * w);
  const m31 = 2 * (x * z - y * w); const m33 = 1 - 2 * (x * x + y * y); const m21 = 2 * (x * y + z * w); const m11 = 1 - 2 * (y * y + z * z);
  const ax = Math.asin(clamp(m32, -1, 1));
  let ay; let az;
  if (Math.abs(m32) < 0.9999999) { ay = Math.atan2(-m31, m33); az = Math.atan2(-m12, m22); } else { ay = 0; az = Math.atan2(m21, m11); }
  const d = 180 / Math.PI;
  return [az * d, ax * d, ay * d];
}
/** A teaching clip → BVH text (centimetres, Y up, facing +Z), bones named like the VRM humanoid. */
export function teachBvh(clip) {
  const kids = {}; for (const n of TEACH_BONES) if (BVH_PARENT[n]) (kids[BVH_PARENT[n]] ||= []).push(n);
  const cm = (v) => (v * 100).toFixed(3);
  const lines = ['HIERARCHY'];
  const order = [];
  const write = (n, depth) => {
    const pad = '  '.repeat(depth);
    const off = BVH_PARENT[n] ? sub(TEACH_BODY[n], TEACH_BODY[BVH_PARENT[n]]) : [0, 0, 0];
    lines.push(`${pad}${depth ? 'JOINT' : 'ROOT'} ${BVH_NAME(n)}`, `${pad}{`, `${pad}  OFFSET ${off.map(cm).join(' ')}`,
      `${pad}  CHANNELS ${depth ? '3 Zrotation Xrotation Yrotation' : '6 Xposition Yposition Zposition Zrotation Xrotation Yrotation'}`);
    order.push(n);
    if (kids[n]) for (const k of kids[n]) write(k, depth + 1);
    else lines.push(`${pad}  End Site`, `${pad}  {`, `${pad}    OFFSET ${(END_SITE[n] || [0, 0.05, 0]).map(cm).join(' ')}`, `${pad}  }`);
    lines.push(`${pad}}`);
  };
  write('hips', 0);
  lines.push('MOTION', `Frames: ${clip.frames}`, `Frame Time: ${(1 / clip.fps).toFixed(8)}`);
  for (let f = 0; f < clip.frames; f += 1) {
    const q = (n) => clip.rot[n].slice(f * 4, f * 4 + 4);
    const row = [];
    for (const n of order) {
      const local = BVH_PARENT[n] ? qNorm(qMul(qInv(q(BVH_PARENT[n])), q(n))) : q(n);
      if (!BVH_PARENT[n]) row.push(...[0, 1, 2].map((i) => cm((clip.root?.[f * 3 + i] || 0) + TEACH_BODY.hips[i] + (i === 1 ? 0.92 : 0))));
      row.push(...zxy(local).map((v) => v.toFixed(4)));
    }
    lines.push(row.join(' '));
  }
  return `${lines.join('\n')}\n`;
}
/** A safe file name for a clip. */
export const teachFileName = (clip) => `${clip.id.slice(TEACH_PREFIX.length)}.bvh`;
