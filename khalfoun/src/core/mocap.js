// Khalfoun 5.0 «آلاف الحركات»: real motion capture on Khalfoun's VRM body. The teacher points
// Khalfoun at a folder of motion files once: BVH (the CMU motion capture library: about 2,500
// free clips «for research and commercial projects», Mixamo, Bandai Namco's set, Blender exports)
// or VRMA (VRM Animation, from the Blender VRM add-on, VRoid, any VRM tool). Each clip is
// retargeted to the VRM humanoid here, once, and kept small; the 3D character plays it.
//
// Retargeting, the short version. For every source joint we know its rest pose (offsets, and for
// VRMA the node rotations) and its rotation in each frame. A VRM model in its normalized form rests
// in a T-pose with every bone at identity, facing +Z, its left hand toward +X. So for each VRM bone:
//   Δ = W_frame · W_rest⁻¹      how the source bone turned from its rest, in world space
//   Q = the turn from the VRM bone's rest direction to the source bone's rest direction
//   W_vrm = Δ · Q               the VRM bone's world rotation: its tip goes where the source's goes
// Clips keep these WORLD rotations (the player turns them into local ones against the model's own
// parents, so a model without, say, an upperChest still plays every clip). A facing turn first puts
// the source in VRM's frame (handles +Z/−Z facing and Z-up files), and the hips' heading at the
// first frame is removed, so every clip starts facing the class.
//
// Pure: text/bytes in, plain arrays out. No three.js.

// ------------------------------------------------------------------ quaternions [x, y, z, w]
export const qI = () => [0, 0, 0, 1];
export function qMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
export const qInv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qNorm(q) { const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]; }
export function qAxis(axis, rad) { const s = Math.sin(rad / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(rad / 2)]; }
export function qRot(q, v) {
  const p = qMul(qMul(q, [v[0], v[1], v[2], 0]), qInv(q));
  return [p[0], p[1], p[2]];
}
export function qSlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bb = d < 0 ? b.map((v) => -v) : b; d = Math.abs(d);
  if (d > 0.9995) return qNorm(a.map((v, i) => v + (bb[i] - v) * t));
  const th = Math.acos(d); const s = Math.sin(th);
  const ka = Math.sin((1 - t) * th) / s; const kb = Math.sin(t * th) / s;
  return a.map((v, i) => v * ka + bb[i] * kb);
}
const vNorm = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
const vCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The shortest turn taking direction a onto direction b. */
export function qFromTo(a, b) {
  const u = vNorm(a); const v = vNorm(b);
  const d = vDot(u, v);
  if (d > 0.999999) return qI();
  if (d < -0.999999) { const ax = Math.abs(u[0]) < 0.9 ? vNorm(vCross(u, [1, 0, 0])) : vNorm(vCross(u, [0, 1, 0])); return qAxis(ax, Math.PI); }
  const c = vCross(u, v);
  return qNorm([c[0], c[1], c[2], 1 + d]);
}
/** A rotation from a 3×3 basis (columns = where X, Y, Z go). */
export function qFromBasis(x, y, z) {
  const m00 = x[0]; const m11 = y[1]; const m22 = z[2]; const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, 0.25 * s]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s]; }
  return qNorm(q);
}

// ------------------------------------------------------------------ the VRM humanoid
/** VRM bones Khalfoun animates, each with its parent and its rest direction (toward its child). */
export const VRM_BONES = Object.freeze({
  hips: [null, [0, 1, 0]], spine: ['hips', [0, 1, 0]], chest: ['spine', [0, 1, 0]], upperChest: ['chest', [0, 1, 0]],
  neck: ['upperChest', [0, 1, 0]], head: ['neck', [0, 1, 0]],
  leftShoulder: ['upperChest', [1, 0, 0]], leftUpperArm: ['leftShoulder', [1, 0, 0]], leftLowerArm: ['leftUpperArm', [1, 0, 0]], leftHand: ['leftLowerArm', [1, 0, 0]],
  rightShoulder: ['upperChest', [-1, 0, 0]], rightUpperArm: ['rightShoulder', [-1, 0, 0]], rightLowerArm: ['rightUpperArm', [-1, 0, 0]], rightHand: ['rightLowerArm', [-1, 0, 0]],
  leftUpperLeg: ['hips', [0, -1, 0]], leftLowerLeg: ['leftUpperLeg', [0, -1, 0]], leftFoot: ['leftLowerLeg', [0, -0.3, 1]], leftToes: ['leftFoot', [0, 0, 1]],
  rightUpperLeg: ['hips', [0, -1, 0]], rightLowerLeg: ['rightUpperLeg', [0, -1, 0]], rightFoot: ['rightLowerLeg', [0, -0.3, 1]], rightToes: ['rightFoot', [0, 0, 1]],
});
export const BONE_LIST = Object.freeze(Object.keys(VRM_BONES));
/** The bone whose position gives a bone's rest direction. */
const CHILD = {
  hips: ['spine', 'chest', 'upperChest', 'neck'], spine: ['chest', 'upperChest', 'neck'], chest: ['upperChest', 'neck'], upperChest: ['neck', 'head'], neck: ['head'],
  leftShoulder: ['leftUpperArm'], leftUpperArm: ['leftLowerArm'], leftLowerArm: ['leftHand'],
  rightShoulder: ['rightUpperArm'], rightUpperArm: ['rightLowerArm'], rightLowerArm: ['rightHand'],
  leftUpperLeg: ['leftLowerLeg'], leftLowerLeg: ['leftFoot'], leftFoot: ['leftToes'],
  rightUpperLeg: ['rightLowerLeg'], rightLowerLeg: ['rightFoot'], rightFoot: ['rightToes'],
};

/** Joint names in the common motion files → VRM bones (case and «mixamorig:» ignored). */
const NAMES = {
  hips: ['hips', 'pelvis', 'root_hips'],
  spine: ['spine', 'lowerback', 'spine0', 'spine_01', 'waist'],
  chest: ['spine1', 'chest', 'spine_02', 'spine2_bandai'],
  upperChest: ['spine2', 'upperchest', 'spine_03', 'chest2'],
  neck: ['neck', 'neck_01'], head: ['head'],
  leftShoulder: ['leftshoulder', 'lshoulder', 'shoulder_l', 'l_shoulder', 'clavicle_l', 'leftcollar', 'lcollar'],
  leftUpperArm: ['leftarm', 'leftupperarm', 'lupperarm', 'upperarm_l', 'l_upperarm', 'lshldr', 'lhumerus'],
  leftLowerArm: ['leftforearm', 'leftlowerarm', 'lforearm', 'lowerarm_l', 'l_forearm', 'lradius'],
  leftHand: ['lefthand', 'lhand', 'hand_l', 'l_hand', 'lwrist'],
  rightShoulder: ['rightshoulder', 'rshoulder', 'shoulder_r', 'r_shoulder', 'clavicle_r', 'rightcollar', 'rcollar'],
  rightUpperArm: ['rightarm', 'rightupperarm', 'rupperarm', 'upperarm_r', 'r_upperarm', 'rshldr', 'rhumerus'],
  rightLowerArm: ['rightforearm', 'rightlowerarm', 'rforearm', 'lowerarm_r', 'r_forearm', 'rradius'],
  rightHand: ['righthand', 'rhand', 'hand_r', 'r_hand', 'rwrist'],
  leftUpperLeg: ['leftupleg', 'leftupperleg', 'lthigh', 'upperleg_l', 'thigh_l', 'l_thigh', 'lfemur', 'lefthip'],
  leftLowerLeg: ['leftleg', 'leftlowerleg', 'lshin', 'lowerleg_l', 'calf_l', 'l_calf', 'ltibia', 'leftknee'],
  leftFoot: ['leftfoot', 'lfoot', 'foot_l', 'l_foot', 'leftankle'],
  leftToes: ['lefttoebase', 'lefttoes', 'ltoe', 'toes_l', 'toe_l', 'ball_l', 'lefttoe'],
  rightUpperLeg: ['rightupleg', 'rightupperleg', 'rthigh', 'upperleg_r', 'thigh_r', 'r_thigh', 'rfemur', 'righthip'],
  rightLowerLeg: ['rightleg', 'rightlowerleg', 'rshin', 'lowerleg_r', 'calf_r', 'r_calf', 'rtibia', 'rightknee'],
  rightFoot: ['rightfoot', 'rfoot', 'foot_r', 'r_foot', 'rightankle'],
  rightToes: ['righttoebase', 'righttoes', 'rtoe', 'toes_r', 'toe_r', 'ball_r', 'righttoe'],
};
const BY_NAME = new Map();
for (const [bone, list] of Object.entries(NAMES)) for (const n of list) BY_NAME.set(n, bone);
for (const bone of BONE_LIST) BY_NAME.set(bone.toLowerCase(), bone);

/** The VRM bone a source joint stands for, or null. CMU's «Spine1» is its chest; with «Spine2» present (Mixamo) it is the chest too. */
export function vrmBoneOf(name) {
  const n = String(name || '').replace(/^.*[:|]/, '').replace(/[\s.-]/g, '').toLowerCase();
  return BY_NAME.get(n) || BY_NAME.get(n.replace(/_/g, '')) || null;
}

// ------------------------------------------------------------------ BVH
/**
 * A BVH file → {joints: [{name, parent, offset, channels}], frameTime, frames: number[][]}.
 * End Sites are not joints. Throws on a file that is not BVH.
 */
export function parseBvh(text) {
  const tok = String(text || '').split(/\s+/).filter(Boolean);
  let i = 0;
  const next = () => tok[i++];
  if (String(next()).toUpperCase() !== 'HIERARCHY') throw new Error('not_bvh');
  const joints = []; const stack = [];
  let channelCount = 0;
  while (i < tok.length) {
    const t = next();
    const T = String(t).toUpperCase();
    if (T === 'ROOT' || T === 'JOINT') {
      const name = next(); joints.push({ name, parent: stack.length ? stack[stack.length - 1] : -1, offset: [0, 0, 0], channels: [], first: 0 });
    } else if (T === 'END') { next(); // «End Site { OFFSET x y z }»
      let depth = 0;
      do { const u = next(); if (u === '{') depth += 1; else if (u === '}') depth -= 1; } while (depth > 0 && i < tok.length);
    } else if (t === '{') stack.push(joints.length - 1);
    else if (t === '}') stack.pop();
    else if (T === 'OFFSET') joints[joints.length - 1].offset = [Number(next()), Number(next()), Number(next())];
    else if (T === 'CHANNELS') {
      const j = joints[joints.length - 1]; const n = Number(next());
      j.first = channelCount; for (let k = 0; k < n; k += 1) j.channels.push(String(next()).toLowerCase());
      channelCount += n;
    } else if (T === 'MOTION') break;
  }
  if (!joints.length) throw new Error('not_bvh');
  let frameCount = 0; let frameTime = 1 / 30;
  while (i < tok.length) {
    const t = String(next()).toLowerCase();
    if (t === 'frames:') frameCount = Number(next());
    else if (t === 'frame' && String(tok[i]).toLowerCase() === 'time:') { i += 1; frameTime = Number(next()) || frameTime; break; }
  }
  const frames = [];
  for (let f = 0; f < frameCount && i + channelCount <= tok.length; f += 1) {
    const row = new Array(channelCount);
    for (let c = 0; c < channelCount; c += 1) row[c] = Number(tok[i++]);
    frames.push(row);
  }
  return { joints, frameTime, frames };
}

const AXIS = { xrotation: [1, 0, 0], yrotation: [0, 1, 0], zrotation: [0, 0, 1] };
/** A joint's local rotation in one BVH frame (channels multiplied in the written order, degrees). */
export function bvhLocal(joint, row) {
  let q = qI();
  joint.channels.forEach((c, k) => { if (AXIS[c]) q = qMul(q, qAxis(AXIS[c], (row[joint.first + k] * Math.PI) / 180)); });
  return q;
}

/** BVH → the source skeleton the retargeter takes. CMU's added T-pose first frame is dropped. */
export function bvhSource(bvh) {
  const joints = bvh.joints.map((j) => ({ name: j.name, parent: j.parent, offset: j.offset, rest: qI() }));
  let frames = bvh.frames.map((row) => bvh.joints.map((j) => bvhLocal(j, row)));
  // CMU's files open with a posed T-pose frame, then the take jumps in: drop a first frame that jumps far more than the next one
  const gap = (a, b) => a.reduce((s, q, k) => s + 2 * Math.acos(Math.min(1, Math.abs(q[0] * b[k][0] + q[1] * b[k][1] + q[2] * b[k][2] + q[3] * b[k][3]))), 0) / a.length;
  if (frames.length > 3) { const g0 = gap(frames[0], frames[1]); const g1 = gap(frames[1], frames[2]); if (g0 > 0.02 && g0 > 6 * g1 + 0.01) frames = frames.slice(1); }
  return { joints, frameTime: bvh.frameTime, frames };
}

// ------------------------------------------------------------------ retargeting
/**
 * @param {{joints: {name, parent, offset, rest}[], frameTime: number, frames: number[][][]}} src
 *   frames[f][j] is joint j's local rotation in frame f
 * @param {{fps?: number, maxSeconds?: number}} o
 * @returns {{fps: number, frames: number, bones: string[], rot: Record<string, number[]>} | null}
 *   rot[bone] is the bone's WORLD rotation, 4 numbers a frame (VRM normalized frame)
 */
export function retarget(src, { fps = 30, maxSeconds = 20 } = {}) {
  const J = src.joints;
  const map = new Map(); // vrm bone → joint index (the first joint that names it)
  J.forEach((j, k) => { const b = vrmBoneOf(j.name); if (b && !map.has(b)) map.set(b, k); });
  // CMU: «Spine» and «Spine1» → spine, chest; with Mixamo's «Spine2» present, Spine1 is the chest and Spine2 the upper chest
  if (!map.has('hips') || !map.has('leftUpperArm') || !map.has('rightUpperArm')) return null;
  // rest world rotations and positions
  const R0 = []; const P0 = [];
  J.forEach((j, k) => {
    if (j.parent < 0) { R0[k] = j.rest; P0[k] = [0, 0, 0]; return; }
    R0[k] = qMul(R0[j.parent], j.rest);
    const o = qRot(R0[j.parent], j.offset);
    P0[k] = [P0[j.parent][0] + o[0], P0[j.parent][1] + o[1], P0[j.parent][2] + o[2]];
  });
  const pos = (b) => P0[map.get(b)];
  // the facing turn: the source's (left, up) → VRM's (+X, +Y)
  const lr = map.has('leftUpperLeg') && map.has('rightUpperLeg') ? vSub(pos('leftUpperLeg'), pos('rightUpperLeg')) : vSub(pos('leftUpperArm'), pos('rightUpperArm'));
  const top = map.has('head') ? pos('head') : map.has('neck') ? pos('neck') : null;
  if (!top) return null;
  const up0 = vSub(top, pos('hips'));
  const left = vNorm(lr); const fwd = vNorm(vCross(left, vNorm(up0))); const up = vCross(fwd, left);
  const F = qInv(qFromBasis(left, up, fwd)); // source frame → VRM frame
  const Fi = qInv(F);
  // each VRM bone's rest alignment Q (VRM rest direction → source rest direction, in VRM frame)
  const Q = {};
  for (const bone of BONE_LIST) {
    if (!map.has(bone)) continue;
    const child = (CHILD[bone] || []).find((c) => map.has(c));
    if (!child) { Q[bone] = null; continue; }
    const d = qRot(F, vSub(pos(child), pos(bone)));
    if (Math.hypot(...d) < 1e-6) { Q[bone] = null; continue; }
    Q[bone] = qFromTo(VRM_BONES[bone][1], d);
  }
  const inherit = (bone) => { let b = bone; while (b && !(b in Q && Q[b])) b = VRM_BONES[b]?.[0]; return b ? Q[b] : qI(); };
  // frames at the clip's rate
  const step = Math.max(1, Math.round(1 / (fps * (src.frameTime || 1 / 30))));
  const outFps = 1 / ((src.frameTime || 1 / 30) * step);
  const max = Math.max(1, Math.round(maxSeconds * outFps));
  const picked = [];
  for (let f = 0; f < src.frames.length && picked.length < max; f += step) picked.push(src.frames[f]);
  if (!picked.length) return null;
  const bones = BONE_LIST.filter((b) => map.has(b));
  const rot = Object.fromEntries(bones.map((b) => [b, []]));
  let yaw0 = null;
  for (const frame of picked) {
    const W = [];
    J.forEach((j, k) => { W[k] = j.parent < 0 ? frame[k] : qMul(W[j.parent], frame[k]); });
    for (const b of bones) {
      const k = map.get(b);
      const delta = qMul(qMul(qMul(F, W[k]), qInv(R0[k])), Fi); // the source bone's turn from rest, in VRM's frame
      rot[b].push(qNorm(qMul(delta, Q[b] || inherit(b))));
    }
    if (!yaw0) { // the hips' heading in the first frame (around Y only)
      const h = rot.hips.slice(-1)[0]; const f0 = qRot(h, [0, 0, 1]);
      yaw0 = qAxis([0, 1, 0], -Math.atan2(f0[0], f0[2]));
    }
  }
  for (const b of bones) rot[b] = rot[b].map((q) => qMul(yaw0, q));
  // flat arrays, 4 numbers a frame, rounded (small JSON)
  const flat = Object.fromEntries(bones.map((b) => [b, rot[b].flatMap((q) => q.map((v) => Math.round(v * 10000) / 10000))]));
  return { fps: Math.round(outFps * 100) / 100, frames: picked.length, bones, rot: flat };
}

/** A clip's world rotation of a bone at time t (seconds), looping or held at the end. */
export function sampleWorld(clip, bone, t, { loop = false } = {}) {
  const a = clip.rot[bone]; if (!a) return null;
  const n = clip.frames; const dur = (n - 1) / clip.fps;
  let tt = loop && dur > 0 ? ((t % dur) + dur) % dur : Math.min(Math.max(0, t), dur);
  const x = tt * clip.fps; const i = Math.min(n - 1, Math.floor(x)); const j = Math.min(n - 1, i + 1);
  const qa = a.slice(i * 4, i * 4 + 4); const qb = a.slice(j * 4, j * 4 + 4);
  return qSlerp(qa, qb, x - i);
}

/** World rotations → local ones against the model's own parents (the bones it really has). */
export function localsOf(world, has = () => true) {
  const out = {};
  for (const bone of BONE_LIST) {
    if (!world[bone] || !has(bone)) continue;
    let p = VRM_BONES[bone][0];
    while (p && !(world[p] && has(p))) p = VRM_BONES[p]?.[0];
    out[bone] = p ? qNorm(qMul(qInv(world[p]), world[bone])) : world[bone];
  }
  return out;
}

// ------------------------------------------------------------------ VRMA (VRM Animation, binary glTF)
/** A .vrma file (bytes) → the source skeleton the retargeter takes. Throws on anything else. */
export function vrmaSource(bytes, { fps = 30 } = {}) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('not_glb');
  let off = 12; let json = null; let bin = null;
  while (off + 8 <= u8.length) {
    const len = dv.getUint32(off, true); const type = dv.getUint32(off + 4, true);
    const body = u8.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(body));
    else if (type === 0x004e4942) bin = body;
    off += 8 + len + ((4 - (len % 4)) % 4);
  }
  const human = json?.extensions?.VRMC_vrm_animation?.humanoid?.humanBones;
  if (!json || !human) throw new Error('not_vrma');
  const nodeBone = new Map(Object.entries(human).map(([b, v]) => [v.node, b]));
  const parentOf = new Map();
  (json.nodes || []).forEach((n, k) => (n.children || []).forEach((c) => parentOf.set(c, k)));
  const joints = (json.nodes || []).map((n, k) => ({ name: nodeBone.get(k) || `node${k}`, parent: parentOf.has(k) ? parentOf.get(k) : -1, offset: n.translation || [0, 0, 0], rest: n.rotation ? qNorm(n.rotation) : qI() }));
  // order so parents come first (the retargeter walks joints in order)
  const order = []; const seen = new Set();
  const visit = (k) => { if (seen.has(k)) return; seen.add(k); if (joints[k].parent >= 0) visit(joints[k].parent); order.push(k); };
  joints.forEach((_, k) => visit(k));
  const remap = new Map(order.map((k, i) => [k, i]));
  const J = order.map((k) => ({ ...joints[k], parent: joints[k].parent >= 0 ? remap.get(joints[k].parent) : -1 }));
  const read = (acc) => {
    const a = json.accessors[acc]; const v = json.bufferViews[a.bufferView];
    const comps = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type] || 1;
    const start = (v.byteOffset || 0) + (a.byteOffset || 0);
    const f = new Float32Array(a.count * comps);
    const d = new DataView(bin.buffer, bin.byteOffset + start, a.count * comps * 4);
    for (let i = 0; i < f.length; i += 1) f[i] = d.getFloat32(i * 4, true);
    return f;
  };
  const anim = (json.animations || [])[0];
  if (!anim || !bin) throw new Error('no_animation');
  const tracks = new Map(); let dur = 0;
  for (const ch of anim.channels || []) {
    if (ch.target?.path !== 'rotation' || !nodeBone.has(ch.target.node)) continue;
    const s = anim.samplers[ch.sampler];
    const times = read(s.input); const vals = read(s.output);
    tracks.set(remap.get(ch.target.node), { times, vals });
    dur = Math.max(dur, times[times.length - 1] || 0);
  }
  const n = Math.max(2, Math.round(dur * fps) + 1);
  const frames = [];
  for (let f = 0; f < n; f += 1) {
    const t = (f / (n - 1)) * dur;
    frames.push(J.map((j, k) => {
      const tr = tracks.get(k); if (!tr) return j.rest;
      const { times, vals } = tr;
      let i = 0; while (i < times.length - 2 && times[i + 1] < t) i += 1;
      const span = times[i + 1] - times[i];
      const w = times.length < 2 || span <= 0 ? 0 : Math.min(1, Math.max(0, (t - times[i]) / span));
      const qa = Array.from(vals.subarray(i * 4, i * 4 + 4)); const qb = times.length < 2 ? qa : Array.from(vals.subarray((i + 1) * 4, (i + 1) * 4 + 4));
      return qSlerp(qa, qb, w);
    }));
  }
  return { joints: J, frameTime: dur / (n - 1) || 1 / fps, frames };
}

// ------------------------------------------------------------------ names and search
/** English words in file names and the CMU index → Arabic words the teacher says. */
export const MOTION_WORDS = Object.freeze({
  walk: 'يمشي مشي', run: 'يركض ركض', jog: 'يهرول', jump: 'يقفز قفز ينط', hop: 'ينط', dance: 'يرقص رقص', salsa: 'يرقص', wave: 'يلوح يأشر سلام',
  sit: 'يجلس جلوس يقعد', stand: 'يوقف وقوف', kick: 'يركل', punch: 'يضرب', box: 'ملاكمة', clap: 'يصفق تصفيق', point: 'يأشر', bow: 'ينحني',
  stretch: 'يتمدد تمارين', exercise: 'تمارين رياضة', climb: 'يتسلق', swim: 'يسبح', throw: 'يرمي', catch: 'يمسك يلقف', ball: 'كرة', basketball: 'كرة سلة',
  soccer: 'كرة قدم', football: 'كرة قدم', golf: 'قولف', walking: 'يمشي', running: 'يركض', jumping: 'يقفز', dancing: 'يرقص', turn: 'يلف يدور', spin: 'يلف',
  look: 'يطالع يشوف', talk: 'يتكلم يسولف', laugh: 'يضحك', cry: 'يبكي', happy: 'فرحان', sad: 'حزين', angry: 'معصب', tired: 'تعبان', drink: 'يشرب', eat: 'ياكل',
  push: 'يدفع', pull: 'يسحب', pick: 'يرفع ياخذ', lift: 'يرفع', carry: 'يشيل', reach: 'يمد يده', fall: 'يطيح', crawl: 'يحبو', idle: 'واقف ساكن', greet: 'سلام يحيي',
  yes: 'نعم يهز راسه', no: 'لا', think: 'يفكر', write: 'يكتب', read: 'يقرأ', sneak: 'يتسلل', march: 'يمشي عسكري', skip: 'ينط', bend: 'ينحني', squat: 'يجلس قرفصاء',
  martial: 'قتال', karate: 'كاراتيه', fight: 'قتال', yoga: 'يوغا', balance: 'توازن', shrug: 'ما يدري', celebrate: 'يحتفل', cheer: 'يشجع', victory: 'فوز يحتفل',
});

/** The words of a clip (from its file name and description) with their Arabic, for search. */
export function motionTags(name, description = '') {
  const words = `${name} ${description}`.toLowerCase().replace(/[^a-z؀-ۿ]+/g, ' ').split(' ').filter((w) => w.length > 1);
  const ar = new Set();
  for (const w of words) { const hit = MOTION_WORDS[w] || MOTION_WORDS[w.replace(/(ing|s|ed)$/, '')]; if (hit) hit.split(' ').forEach((x) => ar.add(x)); }
  return [...new Set(words)].concat([...ar]).slice(0, 30);
}

/** «02_01	walk» lines of the CMU index (or any «name  description» text) → Map(name → description). */
export function parseMotionIndex(text) {
  const out = new Map();
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^\s*(\d{1,3}_\d{1,3})\s+(.{2,120})$/.exec(line);
    if (m) out.set(m[1], m[2].trim());
  }
  return out;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ً-ْ]/g, '');
/** The clips that fit the teacher's words, best first. */
export function searchMotions(index, text, { limit = 8 } = {}) {
  const q = norm(text).split(/\s+/).filter((w) => w.length > 1);
  if (!q.length) return (index || []).slice(0, limit);
  return (index || [])
    .map((m) => {
      const hay = (m.tags || []).map(norm);
      const score = q.reduce((s, w) => s + (hay.includes(w) ? 3 : hay.some((h) => h.startsWith(w) || w.startsWith(h)) ? 1 : 0), 0);
      return { m, score: score - Math.min(1, (m.seconds || 0) / 60) };
    })
    .filter((x) => x.score > 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.m);
}

/** A clip id from its file path (safe as a file name). */
export const motionId = (path) => String(path || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60) || 'clip';
