// The 3D body's gesture layer (3.19): plays the clips of core/gestures.js on the built-in body or
// a VRM, points at a world point with the two-bone IK of core/arm-ik.js (the open right hand, or
// the cane as a teacher's stick on his left side — never a finger at people), turns the head and
// eyes toward what he points at and then back to the class, curls the fingers, and adds a calm
// idle (breathing, a slow weight shift). It runs after core/pose3d.js has posed the bones from the
// 2D animation, and blends on top by weight, so every old animation still works.
// Cheap on purpose: a few quaternions per frame, no allocation in the hot path beyond small arrays.

import { THREE } from './vendor/three-vrm.bundle.js';
import { GesturePlayer, HAND_SHAPES } from '../core/gestures.js';
import { solveArm, handTwist, handAim, pointTarget, gazeAngles, curlAxis, quatSlerp, clamp } from '../core/arm-ik.js';
import { motionScale } from '../core/idle-profile.js';

const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'];
const CHAIN = {
  Thumb: ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal'],
  Index: ['IndexProximal', 'IndexIntermediate', 'IndexDistal'],
  Middle: ['MiddleProximal', 'MiddleIntermediate', 'MiddleDistal'],
  Ring: ['RingProximal', 'RingIntermediate', 'RingDistal'],
  Little: ['LittleProximal', 'LittleIntermediate', 'LittleDistal'],
};
// total curl (radians) of a finger when fully closed, shared over the segments it has
const CURL_TOTAL = { Thumb: 1.25, Index: 3.6, Middle: 3.7, Ring: 3.6, Little: 3.4 };
const SPLAY = [0, 1, 0.3, -0.35, -0.9]; // index fans toward the thumb, the little finger away
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const tmpQ3 = new THREE.Quaternion();
const SIDES = { R: { name: 'right', side: 1 }, L: { name: 'left', side: -1 } };

/**
 * The built-in body's hand: a soft mitten palm with four fingers and a thumb, each a joint named
 * like a VRM finger bone (one segment each), so the same finger data drives both bodies.
 * hand: the hand joint (T-pose, the arm along ∓X, palm down). side: -1 right (−X), +1 left.
 */
export function addHand(hand, side, { mesh, skin }) {
  const palm = mesh(hand, new THREE.SphereGeometry(6.4, 14, 10), skin, [side * 5, 0, 0], { scale: [1.05, 0.62, 1], outlineK: 1.1 });
  palm.name = 'palm';
  const prefix = side < 0 ? 'right' : 'left';
  hand.scale.setScalar(1.25); // cartoon hands read from the back of the class
  const fingers = {};
  const zs = [3.6, 1.25, -1.15, -3.4];
  const lens = [5.6, 6.2, 5.8, 4.8];
  FINGERS.slice(1).forEach((f, i) => {
    const j = new THREE.Group();
    j.name = `${prefix}${f}Proximal`;
    j.position.set(side * 10.2, 0, zs[i]);
    j.userData.dir = [side, 0, 0];
    hand.add(j);
    mesh(j, new THREE.CapsuleGeometry(1.45, lens[i], 3, 8), skin, [side * (lens[i] / 2 + 0.6), 0, 0], { rot: [0, 0, Math.PI / 2], outlineK: 1.16 });
    fingers[f] = j;
  });
  const thumb = new THREE.Group();
  thumb.name = `${prefix}ThumbProximal`;
  thumb.position.set(side * 4.5, -0.8, 5.0);
  const dir = new THREE.Vector3(side * 0.55, -0.15, 0.82).normalize();
  thumb.userData.dir = dir.toArray();
  hand.add(thumb);
  const cap = mesh(thumb, new THREE.CapsuleGeometry(1.6, 4.4, 3, 8), skin, dir.clone().multiplyScalar(3.4).toArray(), { outlineK: 1.15 });
  cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  fingers.Thumb = thumb;
  return fingers;
}

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const toQ = (q) => tmpQ2.set(q.x, q.y, q.z, q.w);
const plain = (q) => ({ x: q.x, y: q.y, z: q.z, w: q.w });

/**
 * bone(name): the (normalized) bone node by VRM humanoid name, or null. root: the object whose
 * local frame is his body (feet at 0). opts.cane: the left hand holds a cane (built-in body).
 */
export function createGestureBody({ bone, root, cane = false, ownsHipsY = false }) {
  const player = new GesturePlayer({ fadeSec: 0.28 });
  const arms = {};
  for (const [key, { name, side }] of Object.entries(SIDES)) {
    const upper = bone(`${name}UpperArm`);
    const lower = bone(`${name}LowerArm`);
    const hand = bone(`${name}Hand`);
    if (!upper || !lower || !hand) continue;
    const a = lower.position.length();
    const b = hand.position.length();
    const fingers = [];
    for (const f of FINGERS) {
      const segs = CHAIN[f].map((s) => bone(`${name}${s}`)).filter(Boolean);
      if (!segs.length) continue;
      const items = segs.map((node, i) => {
        const next = segs[i + 1];
        const d = node.userData?.dir || (next ? next.position.toArray() : (i ? segs[i].position.toArray() : [-side, 0, 0]));
        return { node, axis: curlAxis(d) };
      });
      const single = f === 'Thumb' ? CURL_TOTAL.Thumb : CURL_TOTAL[f] / 1.9;
      fingers.push({ index: FINGERS.indexOf(f), items, per: segs.length === 1 ? single : CURL_TOTAL[f] / segs.length });
    }
    arms[key] = { side, upper, lower, hand, a, b, len: a + b, fingers, curls: (key === 'L' && cane ? HAND_SHAPES.grip : HAND_SHAPES.relaxed).slice() };
  }
  const spine = bone('spine');
  const neck = bone('neck');
  const head = bone('head');
  const hips = bone('hips');
  const chest = bone('chest') || spine;
  const hipsBase = hips ? hips.position.clone() : null;

  let clock = 0;
  let point = null; // {world: Vector3, key, t, hold, w}
  let gaze = null; // {world: Vector3, until, w}
  let gazeW = 0;
  let idleW = 0;
  let levelK = 1; // 3.26: «الحركة» setting
  let beat = 0;
  let prevLevel = 0;
  let sinceBeat = 9;
  const look = { x: 0, y: 0, active: false, world: new THREE.Vector3() };

  function boneWorld(node, out) { return node.getWorldPosition(out); }

  /** Rotations that put one arm's hand at `target` (in the parent frame, relative to the shoulder). */
  function solveFor(arm, target, palm, flex, aim = null) {
    const sol = solveArm({ target, upper: arm.a, lower: arm.b, side: arm.side });
    const hand = aim ? handAim({ upperQ: sol.upper, lowerQ: sol.lower, side: arm.side, fingers: aim, palm })
      : handTwist({ upperQ: sol.upper, lowerQ: sol.lower, side: arm.side, palm, flex });
    return { upper: sol.upper, lower: sol.lower, hand, reach: sol.reach };
  }

  function blendArm(arm, sol, w) {
    if (w <= 1e-3) return;
    arm.upper.quaternion.slerp(toQ(sol.upper), w);
    arm.lower.quaternion.slerp(toQ(sol.lower), w);
    arm.hand.quaternion.slerp(toQ(sol.hand), w);
  }

  /** A body-relative hand goal (arm lengths: out, up, forward) → parent-frame target. */
  function goal(arm, at) {
    const k = arm.len;
    return [-arm.side * at[0] * k, at[1] * k, at[2] * k];
  }

  function setFingers(arm, curls, dt) {
    const a = Math.min(1, dt * 12);
    for (let i = 0; i < 6; i += 1) arm.curls[i] += ((curls[i] ?? 0) - arm.curls[i]) * a;
    for (const f of arm.fingers) {
      const c = clamp(arm.curls[f.index], 0, 1);
      // straight fingers fan out (counting) or gather (the pinch) about the palm's normal
      const fan = f.index ? arm.side * SPLAY[f.index] * arm.curls[5] * 0.16 * (1 - c * 0.7) : 0;
      f.items.forEach((it, i) => {
        tmpQ.setFromAxisAngle(tmpV.set(it.axis[0], it.axis[1], it.axis[2]), c * f.per);
        if (i === 0 && fan) tmpQ.premultiply(tmpQ3.setFromAxisAngle(Y_AXIS, fan));
        it.node.quaternion.copy(tmpQ);
      });
    }
  }

  function turn(node, x, y, z, w = 1) {
    if (!node || (!x && !y && !z)) return;
    tmpQ.setFromEuler(tmpE.set(x * w, y * w, z * w));
    node.quaternion.multiply(tmpQ);
  }

  const fingerOverride = { R: null, L: null };
  return {
    setLevel(l) { levelK = motionScale(l); },
    /** 5.1: a hand shape (HAND_SHAPES name) held on a hand while a motion clip plays; null gives the hand back. */
    handShape(key, shape) { if (key === 'R' || key === 'L') fingerOverride[key] = shape && HAND_SHAPES[shape] ? HAND_SHAPES[shape] : null; },
    get playing() { return player.playing; },
    get pointing() { return point ? point.key : null; },
    play: (name) => player.play(name),
    stop: () => { player.stop(); point = null; },

    /** Points at a world point for `hold` seconds; 'R' (open hand) or 'L' (cane), chosen by side if not given. */
    pointAt(world, { hold = 1.6, hand = null } = {}) {
      root.updateMatrixWorld(true);
      const local = root.worldToLocal(tmpV.copy(world));
      const key = hand === 'R' || hand === 'L' ? hand : (local.x <= 25 || !arms.L ? 'R' : 'L');
      if (!arms[key]) return null;
      point = { world: world.clone(), key, t: 0, hold: clamp(Number(hold) || 1.6, 0.3, 8), w: 0 };
      gaze = { world: world.clone(), until: clock + point.hold + 0.5, w: 0 };
      return key;
    },
    lookAtWorld(world, holdSec = 1.5) { gaze = { world: world.clone(), until: clock + clamp(Number(holdSec) || 1.5, 0.2, 10), w: 0 }; },

    /**
     * After pose3d posed the bones: blend the gesture, the pointing and the gaze on top.
     * opts: { talk (voice loudness 0..1), free (no other animation owns the body) }.
     * Returns { face, look: {x, y, active, world}, cane: Vector3|null (world direction for the stick) }.
     */
    apply(dt, { talk = 0, free = true } = {}) {
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      clock += step;
      player.update(step);
      const g = player.sample();
      // bones pose3d does not set every frame start from rest, so nothing piles up
      for (const arm of Object.values(arms)) arm.hand.quaternion.identity();
      if (chest && chest !== spine) chest.quaternion.identity();
      if (hips && hipsBase && ownsHipsY) hips.position.y = hipsBase.y;

      // beats: a syllable onset in his voice gives the gesturing hand a small lift
      sinceBeat += step;
      const L = clamp(Number(talk) || 0, 0, 1);
      if (L > 0.28 && L - prevLevel > 0.12 && sinceBeat > 0.33) { beat = 1; sinceBeat = 0; }
      prevLevel = L;
      beat = Math.max(0, beat - step * 4);

      // calm idle: breathing and a slow weight shift, only while nothing else moves him
      idleW += ((free && !g && !point ? 1 : 0) - idleW) * Math.min(1, step * 2);
      if (idleW > 0.01) {
        const s = Math.sin(clock * (Math.PI * 2) / 8.5);
        if (hips && hipsBase) hips.position.x = hipsBase.x + s * 1.1 * idleW * levelK;
        turn(spine, 0, 0, -s * 0.018 * levelK, idleW);
        turn(chest, Math.sin(clock * (Math.PI * 2) / 4.2) * 0.012 * levelK, 0, 0, idleW);
        turn(head, 0, 0, s * 0.02 * levelK, idleW);
      } else if (hips && hipsBase) hips.position.x = hipsBase.x;

      let face = null;
      if (g) {
        face = g.face;
        turn(spine, g.spine[0], g.spine[1], g.spine[2]);
        turn(neck, g.head[0] * 0.35, g.head[1] * 0.35, g.head[2] * 0.3);
        turn(head, g.head[0] * 0.65, g.head[1] * 0.65, g.head[2] * 0.7);
        if (hips && hipsBase && g.hips[1]) hips.position.y = hips.position.y + g.hips[1];
        root.updateMatrixWorld(true);
        for (const key of ['R', 'L']) {
          const arm = arms[key];
          const s = g[key];
          if (!arm || !s || s.w <= 1e-3 || (point && point.key === key)) continue;
          const at = s.at.slice();
          at[1] += beat * 0.035 * L;
          const palm = [-arm.side * s.palm[0], s.palm[1], s.palm[2]];
          const aim = s.aim ? [-arm.side * s.aim[0], s.aim[1], s.aim[2]] : null;
          blendArm(arm, solveFor(arm, goal(arm, at), palm, s.flex, aim), s.w);
          setFingers(arm, key === 'L' && cane ? s.curls.map((c, i) => (i ? Math.max(c, HAND_SHAPES.grip[i]) : c)) : s.curls, step);
        }
      }

      // pointing: rises, holds, falls back; the head and eyes go with it
      let caneDir = null;
      if (point) {
        point.t += step;
        const up = clamp(point.t / 0.35, 0, 1);
        const down = clamp((point.t - point.hold - 0.35) / 0.45, 0, 1);
        point.w = (up * up * (3 - 2 * up)) * (1 - down * down * (3 - 2 * down));
        const arm = arms[point.key];
        root.updateMatrixWorld(true);
        const parent = arm.upper.parent;
        const local = parent.worldToLocal(tmpV.copy(point.world));
        const shoulder = arm.upper.position.toArray();
        const rel = pointTarget(shoulder, local.toArray(), arm.len, { reachK: point.key === 'L' ? 0.8 : 0.985, forward: 0.15 });
        const palm = point.key === 'R' ? [-0.25 * arm.side, 0.75, 0.45] : [0, 0, 1];
        blendArm(arm, solveFor(arm, rel, palm, point.key === 'R' ? -0.12 : 0), point.w);
        setFingers(arm, point.key === 'R' ? HAND_SHAPES.open : HAND_SHAPES.grip, step);
        if (point.key === 'L' && cane) {
          root.updateMatrixWorld(true);
          const from = boneWorld(arm.hand, tmpV2);
          caneDir = new THREE.Vector3().subVectors(point.world, from).normalize();
          // blend the stick from hanging down toward the target
          caneDir.lerp(new THREE.Vector3(0, -1, 0), 1 - point.w).normalize();
        }
        if (down >= 1) point = null;
      }
      for (const key of ['R', 'L']) {
        const arm = arms[key];
        if (!arm) continue;
        const busy = (g && g[key] && g[key].w > 0.05) || (point && point.key === key);
        if (!busy) setFingers(arm, key === 'L' && cane ? HAND_SHAPES.grip : HAND_SHAPES.relaxed, step);
        if (fingerOverride[key]) setFingers(arm, fingerOverride[key], step); // 5.1 a motion clip's hand shape wins
      }

      // gaze: the pointed thing, the gesturing hand, or the class
      let target = null;
      if (gaze && clock < gaze.until) target = gaze.world;
      else if (g && g.look && (g.look === 'R' || g.look === 'L' || g.look === 'hand')) {
        const key = g.look === 'hand' ? (g.R && g.R.w > 0.3 ? 'R' : 'L') : g.look;
        if (arms[key] && g[key] && g[key].w > 0.3) {
          root.updateMatrixWorld(true);
          // a hand far out at the side is looked at; the eyes come back between beats
          target = boneWorld(arms[key].hand, tmpV2).clone();
          target.z += 60;
        }
      }
      gazeW += ((target ? 1 : 0) - gazeW) * Math.min(1, step * 6);
      look.active = gazeW > 0.02;
      if (target) look.world.copy(target);
      if (look.active && head) {
        root.updateMatrixWorld(true);
        const hp = root.worldToLocal(boneWorld(head, tmpV2).clone());
        const tp = root.worldToLocal(look.world.clone());
        hp.y += 40; // the eyes are above the head joint
        const ang = gazeAngles(hp.toArray(), tp.toArray(), { maxYaw: gaze ? 0.7 : 0.42, maxPitch: 0.4 });
        turn(neck, ang.pitch * 0.4, ang.yaw * 0.4, 0, gazeW);
        turn(head, ang.pitch * 0.6, ang.yaw * 0.6, 0, gazeW);
        look.x = ang.eyeX * gazeW;
        look.y = ang.eyeY * gazeW;
      } else if (g && g.look === 'up') {
        look.active = true; look.x = 0.25; look.y = -0.7; look.world.set(0, 400, 400);
      }
      if (gaze && clock >= gaze.until + 1) gaze = null;
      return { face, look, cane: caneDir, playing: player.playing };
    },
  };
}

export { plain as _plainQuat, quatSlerp as _slerp };
