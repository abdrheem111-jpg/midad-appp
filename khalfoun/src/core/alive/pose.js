// Khalfoun 5.13 «خلفون حي»: from "where he wants to be" to a whole body pose. The director
// (core/alive/act.js) says where his feet, hands and eyes are going; this solver bends the back,
// finds the elbows, turns the head after the eyes, blinks, breathes, and lets the cap, the tassel
// and the robe follow a moment later on springs. Pure maths, no DOM and no three.js, so a test can
// play a whole move in Node and measure it (reach, floating hands, sliding feet, covered numbers).
//
// Units: he is 250 tall, the floor is y = 0, +X is the screen's right, +Z is toward the class.
// His RIGHT hand is on the screen's left when he faces the class (R = −X).

import { add, sub, scale, dot, cross, len, norm, lerp3, clamp, quatAxisAngle, quatMul, quatRotate, quatSlerp, IDENTITY } from '../arm-ik.js';

export const SIZE = Object.freeze({ hip: 46, torso: 92, neck: 8, head: 46, upper: 40, lower: 38, shoulder: 19, tall: 250, stance: 13 });
export const SIDE = Object.freeze({ R: -1, L: 1 });
const X = [1, 0, 0]; const Y = [0, 1, 0]; const Z = [0, 0, 1];
export const mixN = (a, b, t) => a + (b - a) * t;

/** How far the thing in the hand is from the wrist, along the fingers, for each hand shape. */
export const REACH = Object.freeze({ grip: 13, fist: 11, pen: 15, point: 29, one: 29, open: 14, flat: 16, spread: 15, relaxed: 13, hold: 15, pinch: 22, cup: 14, thumb: 11, two: 29, three: 29, four: 29, five: 16 });

// ------------------------------------------------------------------ feelings on the face

/** brow up, tilt (− worried … + cross), smile curve, mouth width and opening, lid, blush, squint. */
export const MOODS = Object.freeze({
  calm: { brow: 0, tilt: 0, curve: 0.45, wide: 0.8, open: 0, lid: 0.08, blush: 0, squint: 0, eye: 1 },
  happy: { brow: 0.25, tilt: 0, curve: 1, wide: 1.12, open: 0.18, lid: 0.12, blush: 0.55, squint: 0.35, eye: 1 },
  laugh: { brow: 0.4, tilt: 0, curve: 1.1, wide: 1.2, open: 0.62, lid: 0.3, blush: 0.8, squint: 0.8, eye: 1, arc: 1 },
  proud: { brow: 0.45, tilt: 0, curve: 1.05, wide: 1.1, open: 0, lid: 0.2, blush: 0.5, squint: 0.4, eye: 1 },
  focus: { brow: -0.35, tilt: 0.35, curve: 0.05, wide: 0.62, open: 0, lid: 0.16, blush: 0, squint: 0.35, eye: 1 },
  effort: { brow: -0.95, tilt: 1.05, curve: -0.3, wide: 1.1, open: 0.3, lid: 0.12, blush: 0.75, squint: 1, eye: 0.94, pupil: 0.85, teeth: 1 },
  think: { brow: 0.35, tilt: 0.1, curve: 0.05, wide: 0.5, open: 0, lid: 0.12, blush: 0, squint: 0.1, eye: 1, skew: 1, browL: 0.5 },
  surprise: { brow: 1, tilt: -0.1, curve: 0, wide: 0.55, open: 0.6, lid: 0, blush: 0.1, squint: 0, eye: 1.14, pupil: 0.78 },
  worry: { brow: 0.45, tilt: -0.8, curve: -0.35, wide: 0.75, open: 0.05, lid: 0.05, blush: 0, squint: 0, eye: 1.05, pupil: 0.9 },
  oops: { brow: 0.7, tilt: -0.6, curve: -0.15, wide: 1.15, open: 0.1, lid: 0.02, blush: 0.6, squint: 0, eye: 1.12, pupil: 0.75 },
  sly: { brow: 0.1, tilt: 0.3, curve: 0.9, wide: 0.9, open: 0, lid: 0.3, blush: 0.2, squint: 0.3, eye: 1, skew: 1.3, browR: 0.7 },
  sad: { brow: 0.2, tilt: -0.75, curve: -0.8, wide: 0.7, open: 0, lid: 0.32, blush: 0, squint: 0, eye: 1 },
  ask: { brow: 0.75, tilt: -0.1, curve: 0.5, wide: 0.7, open: 0.2, lid: 0, blush: 0.1, squint: 0, eye: 1.05 },
  sleepy: { brow: 0.1, tilt: -0.2, curve: 0.1, wide: 0.55, open: 0, lid: 0.66, blush: 0, squint: 0, eye: 1 },
});
const FACE0 = { brow: 0, tilt: 0, curve: 0, wide: 0.8, open: 0, lid: 0, blush: 0, squint: 0, eye: 1, pupil: 1, skew: 0, browL: 0, browR: 0, cross: 0, arc: 0, teeth: 0 };
export const MOOD_NAMES = Object.freeze(Object.keys(MOODS));

// ------------------------------------------------------------------ springs

/** A damped spring: f in Hz, z damping (1 = no overshoot). step() returns the new value. */
export function spring(f, z, x0 = 0) {
  const s = { x: x0, v: 0 };
  const W = 2 * Math.PI * f;
  s.step = (goal, dt) => {
    let left = Math.min(dt, 0.1);
    while (left > 1e-6) { const h = Math.min(left, 1 / 120); s.v += (W * W * (goal - s.x) - 2 * z * W * s.v) * h; s.x += s.v * h; left -= h; }
    return s.x;
  };
  s.jump = (x) => { s.x = x; s.v = 0; };
  return s;
}

function noise(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const FEATURE = Object.keys(FACE0);
const COUNTS = new Set(['point', 'one', 'two', 'three', 'four', 'five', 'thumb']);
const isRefused = (p) => !p || !p.every(Number.isFinite);

export function createRig(seed = 7) {
  const rnd = noise(seed);
  const S = {
    capZ: spring(5, 0.42), capX: spring(5, 0.42), capY: spring(6, 0.4), tasX: spring(2.2, 0.18), tasZ: spring(2.2, 0.18),
    bow: spring(1.7, 0.38), belly: spring(3.5, 0.32), yaw: spring(3.4, 0.86), pitch: spring(3.4, 0.8), roll: spring(3, 0.6), puff: spring(2.6, 0.5),
  };
  let clock = 0; let first = true;
  let prev = { chest: [0, 0, 0], head: [0, 0, 0], v: [0, 0, 0], hv: [0, 0, 0] };
  let blinkAt = 1.4; let blinkT = -1; let lastLook = null;
  const face = { ...FACE0, ...MOODS.calm };
  const turnOf = { R: { f: [0, -1, 0], p: [1, 0, 0] }, L: { f: [0, -1, 0], p: [-1, 0, 0] } };
  let talk = 0; const eye = { x: 0, y: 0 };

  /**
   * One step. g: {x, y, z, ground, yaw, lean, bow, twist, hip, sq, shift, feet: {R, L: {p, pitch, yaw}},
   * hand(k, env) → {p, w, shape, fingers, palm, stretch}, look: [x,y,z] | 'class', roll, mood, moodK,
   * talk 0..1, effort 0..1, calm (still body), cap}. Returns the frame renderer/alive/body.js draws.
   */
  function step(dt, g) {
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    clock += dt;
    const breath = Math.sin(clock * 2 * Math.PI * (g.effort > 0.3 ? 0.55 : 0.25)) * (g.effort > 0.3 ? 0.022 : 0.011);
    // --- the back
    const sq = clamp(g.sq ?? 1, 0.6, 1.35); const fat = 1 / Math.sqrt(sq);
    const yawQ = quatAxisAngle(Y, g.yaw || 0);
    const tors = quatMul(quatAxisAngle(Z, -(g.lean || 0)), quatMul(quatAxisAngle(Y, (g.yaw || 0) + (g.twist || 0)), quatAxisAngle(X, g.bow || 0)));
    const pelvis = [(g.x || 0) + (g.shift || 0), (g.y || 0) + SIZE.hip * sq - (g.hip || 0), g.z || 0];
    const spine = [{ p: pelvis, q: quatSlerp(yawQ, tors, 0.12) }];
    const N = 6; const seg = (SIZE.torso * sq * (1 + breath)) / N;
    let at = pelvis;
    for (let i = 1; i <= N; i += 1) { const q = quatSlerp(yawQ, tors, 0.12 + 0.88 * ((i - 0.5) / N) ** 0.8); at = add(at, quatRotate(q, [0, seg, 0])); spine.push({ p: at, q: quatSlerp(yawQ, tors, 0.12 + 0.88 * (i / N) ** 0.8) }); }
    const chest = spine[N - 1]; const top = spine[N];

    // --- feet and hem
    const feet = {};
    for (const k of ['R', 'L']) { const f = g.feet?.[k] || {}; feet[k] = { p: f.p || [(g.x || 0) + SIDE[k] * SIZE.stance, g.y || 0, g.z || 0], pitch: f.pitch || 0, yaw: f.yaw ?? ((g.yaw || 0) * 0.85 + SIDE[k] * 0.16) }; }
    const fr = feet.R.p; const fl = feet.L.p; const midX = (fr[0] + fl[0]) / 2; const midZ = (fr[2] + fl[2]) / 2;
    const vel = dt > 0 ? scale(sub(chest.p, prev.chest), 1 / dt) : [0, 0, 0];
    const acc = dt > 0 && !first ? scale(sub(vel, prev.v), 1 / Math.max(dt, 1 / 120)) : [0, 0, 0];
    const bow = S.bow.step(clamp(-vel[0] * 0.055, -16, 16), dt);
    const low = Math.min(fr[1], fl[1]);
    const hemY = Math.min(low + 13 + Math.abs(fr[1] - fl[1]) * 0.35, pelvis[1] - 12);
    const hem = {
      c: [mixN(midX, pelvis[0], 0.25) + bow * 0.9, hemY, mixN(midZ, pelvis[2], 0.25)], q: quatMul(quatAxisAngle(Z, clamp((fl[1] - fr[1]) * 0.006, -0.3, 0.3) - bow * 0.006), yawQ),
      rx: 0, rz: 0, bow: bow * 0.45,
    };
    const cy = Math.cos(g.yaw || 0); const sy = Math.sin(g.yaw || 0); const sx = fl[0] - fr[0]; const sz = fl[2] - fr[2]; // the stride in his own frame: the cloth opens along it
    hem.rx = Math.max(37 * fat, Math.min(66, Math.abs(sx * cy - sz * sy) * 0.5 + 24)); hem.rz = Math.max(31 * fat, Math.min(52, Math.abs(sx * sy + sz * cy) * 0.42 + 20));
    const drop = clamp((SIZE.hip * sq + (g.y || 0) - pelvis[1]) / 40, 0, 1);

    // --- the head: the eyes jump first, the head follows, the cap last
    const base = add(top.p, quatRotate(top.q, [0, SIZE.neck, 0]));
    const eyeAt = add(base, [0, SIZE.head + 2, 0]);
    const lookP = !g.look || g.look === 'class' ? [eyeAt[0] * 0.55, 210, 900] : g.look;
    const d = sub(lookP, eyeAt);
    const flat = Math.hypot(d[0], d[2]) || 1;
    // things on the board are beside him, not in front: treat them as a little toward the class
    const wantYaw = Math.atan2(d[0], Math.max(d[2], 0) + Math.abs(d[0]) * 0.42 + 30);
    const wantPitch = Math.atan2(-d[1], flat * 0.9 + 60);
    if (first) { S.yaw.jump(wantYaw * 0.8); S.pitch.jump(wantPitch * 0.6); }
    const hy = S.yaw.step(clamp(wantYaw * 0.82, -1.15, 1.15), dt); const hp = S.pitch.step(clamp(wantPitch * 0.7, -0.62, 0.6) + (g.nod || 0), dt);
    const hr = S.roll.step((g.roll || 0) - (g.lean || 0) * 0.35, dt);
    const headQ = quatMul(quatAxisAngle(Z, -hr - (g.lean || 0) * 0.3), quatMul(quatAxisAngle(Y, hy), quatAxisAngle(X, hp + (g.bow || 0) * 0.18)));
    const ex = clamp((wantYaw - hy) * 1.5 + wantYaw * 0.28, -1, 1); const ey = clamp(-(wantPitch - hp) * 1.4 - wantPitch * 0.4, -1, 1);
    const ek = first ? 1 : 1 - Math.exp(-dt / 0.028);
    eye.x += (ex - eye.x) * ek; eye.y += (ey - eye.y) * ek;
    if (lastLook) {
      const turn = Math.abs(wantYaw - lastLook[0]) + Math.abs(wantPitch - lastLook[1]) * 0.6;
      if (turn > 0.42 && blinkT < 0 && rnd() < 0.85) blinkT = 0; // a quick look elsewhere goes with a blink
    }
    lastLook = [wantYaw, wantPitch];

    // --- face
    const mood = MOODS[g.mood] || MOODS.calm; const mk = first ? 1 : 1 - Math.exp(-dt / 0.075);
    for (const n of FEATURE) { const want = (mood[n] ?? FACE0[n]); face[n] += (want - face[n]) * mk; }
    talk += ((g.talk || 0) - talk) * Math.min(1, dt * 24);
    if (blinkT < 0 && clock > blinkAt) { blinkT = 0; }
    let blink = 0;
    if (blinkT >= 0) {
      blinkT += dt; blink = blinkT < 0.08 ? blinkT / 0.08 : blinkT < 0.12 ? 1 : Math.max(0, 1 - (blinkT - 0.12) / 0.13);
      if (blinkT > 0.25) { blinkT = -1; blinkAt = clock + (g.focus ? 6 : 2.1) + rnd() * 3; }
    }
    const e = clamp(g.effort || 0, 0, 1);
    const syll = talk > 0.02 ? talk * (0.35 + 0.65 * Math.abs(Math.sin(clock * 11.3) * Math.sin(clock * 6.1 + 1.3))) : 0;
    const F = {
      ...face, x: eye.x, y: eye.y, lid: Math.max(blink, face.lid - Math.max(0, eye.y) * 0.5 - Math.min(0, eye.y) * 0.12),
      open: clamp(Math.max(face.open * (talk > 0.05 ? 0.4 : 1), syll * 0.75), 0, 1), wide: face.wide * (1 - syll * 0.18),
      sweat: clock, sweatOn: clamp((e - 0.55) * 4, 0, 1), blush: Math.max(face.blush, e * 0.9), brow: face.brow + syll * 0.12,
    };

    // --- secondary motion
    const hvel = dt > 0 ? scale(sub(base, prev.head), 1 / dt) : [0, 0, 0];
    const hacc = dt > 0 && !first ? scale(sub(hvel, prev.hv), 1 / Math.max(dt, 1 / 120)) : [0, 0, 0];
    const cap = { z: S.capZ.step(clamp(hacc[0] * 0.00003, -0.12, 0.12), dt), x: S.capX.step(clamp(-hacc[2] * 0.00003 + S.pitch.v * 0.01, -0.1, 0.1), dt), y: Math.max(-1, S.capY.step(clamp(-hacc[1] * 0.0016, 0, 13) + (g.cap || 0), dt)) };
    const tassel = { x: S.tasX.step(clamp(0.1 - (g.bow || 0) * 0.8 - acc[2] * 0.00012, -0.7, 0.7), dt), z: S.tasZ.step(clamp((g.lean || 0) * 0.9 - acc[0] * 0.00022, -0.9, 0.9), dt) };
    const belly = 1 + S.belly.step(clamp(-acc[1] * 0.00006, -0.6, 0.8) + breath * 8, dt);
    const puff = S.puff.step(drop, dt);

    // --- the arms
    const arms = {}; const wrists = {}; const reachGap = {};
    const env = {
      root: [g.x || 0, g.y || 0, g.z || 0], head: add(eyeAt, [0, 0, 0]), chest: chest.p, top: add(base, quatRotate(headQ, [0, SIZE.head * 2 + 12, 0])),
      shoulder: (k) => add(lerp3(chest.p, top.p, 0.3), quatRotate(top.q, [SIDE[k] * SIZE.shoulder, 0, 0])),
      rest: (k) => { const sh = env.shoulder(k); const sw = (g.swing || 0) * SIDE[k]; return add(sh, quatRotate(quatSlerp(yawQ, tors, 0.55), [SIDE[k] * 19, -82 * Math.min(1.05, sq) + Math.abs(sw) * 7, 9 + sw * 30])); },
      body: (p) => add(chest.p, quatRotate(tors, p)),
    };
    for (const k of ['R', 'L']) {
      const side = SIDE[k]; const h = g.hand?.(k, env) || {};
      const sh = env.shoulder(k); let p = isRefused(h.p) ? env.rest(k) : h.p;
      if (e > 0.6 && !h.steady) p = add(p, [Math.sin(clock * 50) * 0.9 * e, Math.sin(clock * 43 + side) * 0.9 * e, 0]);
      const off = (REACH[h.shape] ?? 13) * 1.05; const maxK = h.stretch ?? 1.32;
      // the hand's direction is smoothed, so the wrist turns and never flips; then the arm is solved for it
      const st = turnOf[k]; const tk = first ? 1 : 1 - Math.exp(-dt / 0.055);
      let raw = h.fingers ? norm(h.fingers) : norm(sub(p, sh)); let fdir = raw; let sol = null;
      for (let i = 0; i < 3; i += 1) {
        fdir = norm(lerp3(st.f, raw, tk), raw);
        sol = arm(sh, sub(p, scale(fdir, off)), side, tors, h.pole, maxK);
        if (h.fingers) break;
        raw = norm(add(norm(sub(sol.w, sol.e)), scale(norm(sub(p, sol.w), raw), 0.35)));
      }
      // a pointing or counting hand shows its thumb side, so the finger always reads as the index
      const want = h.palm ? norm(h.palm) : COUNTS.has(h.shape) ? (fdir[1] > 0.45 ? [0, 0, 1] : [0, -1, 0.25]) : quatRotate(tors, [-side * 0.85, -0.1, -0.5]);
      const palm = norm(lerp3(st.p, want, tk), want); st.f = fdir; st.p = palm;
      arms[k] = { s: sh, e: sol.e, w: sol.w, fingers: fdir, palm, shape: h.shape || 'relaxed', stretch: sol.stretch };
      wrists[k] = add(sol.w, scale(fdir, off)); reachGap[k] = len(sub(wrists[k], p));
    }

    prev = { chest: chest.p, head: base, v: vel, hv: hvel }; first = false;
    return {
      t: clock, root: [g.x || 0, g.y || 0, g.z || 0], ground: g.ground || 0, spine, hem, fat, belly, puff, arms, feet, grip: wrists, gap: reachGap,
      head: { p: base, q: headQ, sx: 1 + (1 - sq) * 0.12, sy: 1 - (1 - sq) * 0.16, c: add(base, quatRotate(headQ, [0, SIZE.head, 0])) },
      face: F, cap, tassel, env,
    };
  }

  /** Two-bone arm with a cartoon stretch: the hand arrives where it is asked when it can. */
  function arm(sh, wrist, side, tors, pole, maxK) {
    const v = sub(wrist, sh); const full = SIZE.upper + SIZE.lower; let dist = len(v);
    const n = dist > 1e-3 ? scale(v, 1 / dist) : [side, 0, 0];
    const k = clamp(dist / (full * 0.985), 1, maxK); const a = SIZE.upper * k; const b = SIZE.lower * k;
    dist = clamp(dist, 14, (a + b) * 0.998);
    const up = clamp(n[1], -1, 1); // hands low: elbow back and out; hands high: elbow out to the side
    let hint = pole ? pole : quatRotate(tors, [side * (0.62 + Math.max(0, up) * 0.9), -1 + Math.max(0, up) * 0.75, -0.45]);
    hint = sub(hint, scale(n, dot(hint, n))); if (len(hint) < 1e-3) hint = cross(n, Z);
    hint = norm(hint);
    const ca = clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1); const sa = Math.sqrt(1 - ca * ca);
    return { e: add(sh, add(scale(n, a * ca), scale(hint, a * sa))), w: add(sh, scale(n, dist)), stretch: k };
  }

  return { step, reset() { first = true; clock = 0; }, get clock() { return clock; } };
}
export { IDENTITY };
