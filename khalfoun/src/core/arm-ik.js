// Small, pure 3D maths for Khalfoun's body language (3.19): an analytic two-bone arm IK (shoulder →
// elbow → hand) for pointing and for gestures written as "where the hand goes", the hand's twist
// so the palm faces a chosen way, finger curl axes, and the head/eye turn toward a point.
// No three.js and no DOM: vectors are [x, y, z] arrays and quaternions {x, y, z, w}, so all of it
// is unit-tested in Node and the renderer (renderer/gesture-body.js) only copies the results.
//
// Frame conventions (the same as core/pose3d.js): Y up, he faces +Z, the bones rest in a T-pose.
// side = +1 is his RIGHT arm, which rests pointing to -X; side = -1 is his left arm (rests to +X).
// The palm faces down (-Y) at rest, the thumb is on the front (+Z) edge of the hand.

const EPS = 1e-9;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const fin = (v) => (Number.isFinite(v) ? v : 0);

// ------------------------------------------------------------------ vectors

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function norm(a, fallback = [0, 0, 1]) {
  const l = len(a);
  return l > EPS ? [a[0] / l, a[1] / l, a[2] / l] : fallback.slice();
}
/** The part of a that is perpendicular to the unit vector n. */
export const perp = (a, n) => sub(a, scale(n, dot(a, n)));

// ------------------------------------------------------------------ quaternions

export const IDENTITY = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });

export function quatAxisAngle(axis, angle) {
  const [x, y, z] = norm(axis, [1, 0, 0]);
  const s = Math.sin(fin(angle) / 2);
  return { x: x * s, y: y * s, z: z * s, w: Math.cos(fin(angle) / 2) };
}

export function quatMul(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export const quatConj = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });

export function quatRotate(q, v) {
  const p = quatMul(quatMul(q, { x: v[0], y: v[1], z: v[2], w: 0 }), quatConj(q));
  return [p.x, p.y, p.z];
}

export function quatNormalize(q) {
  const l = Math.hypot(q.x, q.y, q.z, q.w);
  return l > EPS ? { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l } : { ...IDENTITY };
}

/** Spherical blend a → b (t 0..1), always the short way round. */
export function quatSlerp(a, b, t) {
  let { x, y, z, w } = b;
  let c = a.x * x + a.y * y + a.z * z + a.w * w;
  if (c < 0) { x = -x; y = -y; z = -z; w = -w; c = -c; }
  if (c > 0.9995) return quatNormalize({ x: a.x + (x - a.x) * t, y: a.y + (y - a.y) * t, z: a.z + (z - a.z) * t, w: a.w + (w - a.w) * t });
  const th = Math.acos(clamp(c, -1, 1));
  const s = Math.sin(th);
  const ka = Math.sin((1 - t) * th) / s;
  const kb = Math.sin(t * th) / s;
  return { x: a.x * ka + x * kb, y: a.y * ka + y * kb, z: a.z * ka + z * kb, w: a.w * ka + w * kb };
}

/** The rotation whose local X, Y, Z axes land on the given orthonormal vectors. */
export function quatFromBasis(X, Y, Z) {
  const [m00, m10, m20] = X; const [m01, m11, m21] = Y; const [m02, m12, m22] = Z;
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    q = { w: 0.25 / s, x: (m21 - m12) * s, y: (m02 - m20) * s, z: (m10 - m01) * s };
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    q = { w: (m21 - m12) / s, x: 0.25 * s, y: (m01 + m10) / s, z: (m02 + m20) / s };
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    q = { w: (m02 - m20) / s, x: (m01 + m10) / s, y: 0.25 * s, z: (m12 + m21) / s };
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    q = { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: 0.25 * s };
  }
  return quatNormalize(q);
}

// ------------------------------------------------------------------ the arm

/** Where an arm rests (T-pose) in its parent's frame. */
export const restAxis = (side) => [side > 0 ? -1 : 1, 0, 0];
export const REST_PALM = Object.freeze([0, -1, 0]);

/**
 * A natural elbow hint: down, a little out to his side and a little back, so the elbow never
 * swings up or into the body.
 */
export const defaultPole = (side) => [side > 0 ? -0.45 : 0.45, -1, -0.25];

/**
 * Two-bone IK. target: the wanted hand position relative to the shoulder joint, in the parent's
 * frame. upper/lower: bone lengths. Returns the local rotations of the upper arm (in the parent's
 * frame) and of the lower arm (in the upper arm's frame), the elbow and hand positions it gives,
 * and reach (how far the hand got, 1 = exactly on the target).
 */
export function solveArm({ target, upper, lower, side = 1, pole = null }) {
  const a = Math.max(EPS, fin(upper));
  const b = Math.max(EPS, fin(lower));
  const T = [fin(target?.[0]), fin(target?.[1]), fin(target?.[2])];
  const dist = len(T);
  const tDir = norm(T, restAxis(side));
  // never quite straight (a straight arm has no bend plane) and never folded through itself
  const d = clamp(dist, Math.abs(a - b) + 1e-3 * (a + b), (a + b) * 0.999);
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const shoulderAngle = Math.acos(cosA);
  const cosE = clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1);
  const bend = Math.PI - Math.acos(cosE); // 0 = straight
  let p = perp(pole || defaultPole(side), tDir);
  if (len(p) < 1e-6) p = perp([0, -1, 0], tDir);
  if (len(p) < 1e-6) p = perp([0, 0, 1], tDir);
  p = norm(p);
  const u = norm(add(scale(tDir, Math.cos(shoulderAngle)), scale(p, Math.sin(shoulderAngle))));
  const elbow = scale(u, a);
  const hand = add(scale(tDir, d), [0, 0, 0]);
  // the forearm bends toward the hand: that direction is the upper arm's local +Z
  let w = perp(sub(hand, elbow), u);
  if (len(w) < 1e-6) w = scale(p, -1);
  w = norm(w);
  const X = scale(u, side > 0 ? -1 : 1); // the bone's local X is its rest direction mirrored
  const Z = w;
  const Y = cross(Z, X);
  return {
    upper: quatFromBasis(X, Y, Z),
    lower: quatAxisAngle([0, 1, 0], (side > 0 ? 1 : -1) * bend),
    elbow,
    hand,
    bend,
    reach: dist > EPS ? Math.min(1, d / dist) : 1,
  };
}

/**
 * The hand's local rotation that turns the palm toward `palm` (a direction in the parent frame of
 * the upper arm), given the arm's solved rotations. flex (radians) bends the hand toward the palm
 * (negative: back, like «stop» or a palm held up).
 */
export function handTwist({ upperQ, lowerQ, side = 1, palm, flex = 0 }) {
  const axisLocal = restAxis(side);
  const fore = quatMul(upperQ, lowerQ);
  const axis = norm(quatRotate(fore, axisLocal));
  const cur = norm(perp(quatRotate(fore, REST_PALM), axis));
  const want = perp(norm(palm || REST_PALM), axis);
  let angle = 0;
  if (len(want) > 1e-4) {
    const wn = norm(want);
    angle = Math.atan2(dot(axis, cross(cur, wn)), clamp(dot(cur, wn), -1, 1));
  }
  const twist = quatAxisAngle(axisLocal, angle);
  if (!flex) return twist;
  return quatMul(twist, quatAxisAngle(cross(axisLocal, REST_PALM), fin(flex)));
}

/**
 * The hand's local rotation that points the fingers along `fingers` with the palm toward `palm`
 * (both in the upper arm's parent frame), given the solved arm: used where the hand's direction
 * is the meaning (counting fingers up to the class, «wait» with the fingertips up).
 */
export function handAim({ upperQ, lowerQ, side = 1, fingers, palm }) {
  const f = norm(fingers || restAxis(side));
  let p = perp(norm(palm || REST_PALM), f);
  if (len(p) < 1e-4) p = perp([0, 0, 1], f);
  p = norm(p);
  const X = scale(f, side > 0 ? -1 : 1); // local X is the rest axis, mirrored for the right arm
  const Y = scale(p, -1); // the palm is local -Y
  const Z = cross(X, Y);
  const world = quatFromBasis(X, Y, Z);
  return quatMul(quatConj(quatMul(upperQ, lowerQ)), world);
}

/** The axis a finger (or thumb) bone turns about to curl toward the palm. */
export const curlAxis = (dir, palm = REST_PALM) => norm(cross(norm(dir, [1, 0, 0]), palm), [0, 0, 1]);

/**
 * Where a hand should go to point toward a far point: along the shoulder → point line, a little
 * forward (toward the class), at `reachK` of the arm's full length.
 */
export function pointTarget(shoulder, point, armLength, { reachK = 0.92, forward = 0.3 } = {}) {
  const dir = sub(point, shoulder);
  const flat = len(dir);
  const d = norm(add(dir, [0, 0, flat * forward]), [0, 0, 1]);
  return scale(d, armLength * reachK);
}

/**
 * The turn of the head (and the eyes) toward a point. from/to: positions in his body frame.
 * Returns yaw (+ = toward +X), pitch (+ = down, like a nod) and a 0..1 eye offset for x/y,
 * kept inside what a neck does comfortably.
 */
export function gazeAngles(from, to, { maxYaw = 0.75, maxPitch = 0.45 } = {}) {
  const d = sub(to, from);
  const yawRaw = Math.atan2(d[0], Math.max(1e-3, d[2]) + Math.abs(d[0]) * 0.15);
  const pitchRaw = -Math.atan2(d[1], Math.hypot(d[0], d[2]) || 1e-3);
  const yaw = clamp(yawRaw, -maxYaw, maxYaw);
  const pitch = clamp(pitchRaw, -maxPitch, maxPitch);
  // the eyes do the rest of the turn
  return { yaw, pitch, eyeX: clamp((yawRaw - yaw) * 2 + yaw * 0.6, -1, 1), eyeY: clamp(-(pitchRaw - pitch) * 2 - pitch * 0.6, -1, 1) };
}

/**
 * A point on the screen (CSS px) as a point in the 3D view: the canvas shows `view` (world units:
 * left, right, top, bottom) inside `rect` (its page box). Points outside the canvas extend the
 * same mapping, so a board across the screen is still in the right direction. z is in front.
 */
export function screenToWorld(px, py, rect, view, z = 40) {
  const w = Math.max(1, fin(rect?.width));
  const h = Math.max(1, fin(rect?.height));
  const x = view.left + ((fin(px) - fin(rect?.left)) / w) * (view.right - view.left);
  const y = view.top - ((fin(py) - fin(rect?.top)) / h) * (view.top - view.bottom);
  return [x, y, z];
}
