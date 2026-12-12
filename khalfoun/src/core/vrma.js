// Khalfoun's gestures as VRM Animation files (.vrma, VRMC_vrm_animation 1.0) (3.19).
// bakeTracks() samples a clip of core/gestures.js into per-bone local rotations of a normalized
// VRM humanoid (T-pose rest = identity), using the same IK as the live body, plus the face as
// expression weights. encodeVrma() writes them as a binary glTF (GLB) that any VRM tool or
// @pixiv/three-vrm-animation can play on any VRM character. Pure: bytes only, no files.

import { GESTURES, isGesture, sampleGesture } from './gestures.js';
import { solveArm, handTwist, handAim, quatSlerp, quatAxisAngle, quatMul, curlAxis, IDENTITY } from './arm-ik.js';
import { armAngles } from './pose3d.js';

const eulerQ = (x, y, z) => quatMul(quatMul(quatAxisAngle([1, 0, 0], x), quatAxisAngle([0, 1, 0], y)), quatAxisAngle([0, 0, 1], z));
// three.js Euler 'XYZ' = Rx * Ry * Rz (applied to a vector: Z first): matches pose3d's convention
const restArm = (side) => {
  const a = armAngles(0, side);
  return { upper: eulerQ(a.upper.x, a.upper.y, a.upper.z), lower: eulerQ(a.lower.x, a.lower.y, a.lower.z) };
};

// a normalized humanoid in metres (rest positions relative to the parent), ~1.6 m tall
const M = 0.0085;
const SKELETON = [
  ['hips', null, [0, 38, 0]], ['spine', 'hips', [0, 4, 0]], ['chest', 'spine', [0, 38, 0]], ['neck', 'chest', [0, 32, 0]], ['head', 'neck', [0, 7, 0]],
  ['rightUpperArm', 'chest', [-21, 30, 0]], ['rightLowerArm', 'rightUpperArm', [-27, 0, 0]], ['rightHand', 'rightLowerArm', [-24, 0, 0]],
  ['leftUpperArm', 'chest', [21, 30, 0]], ['leftLowerArm', 'leftUpperArm', [27, 0, 0]], ['leftHand', 'leftLowerArm', [24, 0, 0]],
];
const FINGER_SEGS = { Thumb: ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal'], Index: ['IndexProximal', 'IndexIntermediate', 'IndexDistal'], Middle: ['MiddleProximal', 'MiddleIntermediate', 'MiddleDistal'], Ring: ['RingProximal', 'RingIntermediate', 'RingDistal'], Little: ['LittleProximal', 'LittleIntermediate', 'LittleDistal'] };
const FINGER_Z = { Thumb: 3, Index: 2.4, Middle: 0.8, Ring: -0.8, Little: -2.4 };
const FINGER_TOTAL = { Thumb: 1.25, Index: 3.6, Middle: 3.7, Ring: 3.6, Little: 3.4 };
for (const [side, sx] of [['right', -1], ['left', 1]]) {
  Object.entries(FINGER_SEGS).forEach(([f, segs]) => {
    segs.forEach((seg, i) => {
      const pos = i === 0 ? [sx * (f === 'Thumb' ? 2 : 8), 0, FINGER_Z[f]] : f === 'Thumb' ? [sx * 1.5, -0.3, 2] : [sx * 3, 0, 0];
      SKELETON.push([`${side}${seg}`, i ? `${side}${segs[i - 1]}` : `${side}Hand`, pos]);
    });
  });
}
const EXPRESSIONS = ['happy', 'angry', 'sad', 'relaxed', 'surprised'];

/**
 * A gesture as tracks: { duration, times: number[], rotations: {bone: [x,y,z,w][]}, expressions: {name: number[]} }.
 * Arms that the clip leaves free hang relaxed (the 2D idle pose).
 */
export function bakeTracks(name, { fps = 30 } = {}) {
  if (!isGesture(name)) throw new Error(`unknown gesture ${name}`);
  const dur = GESTURES[name].dur;
  const n = Math.max(2, Math.ceil(dur * fps) + 1);
  const times = []; const rotations = {}; const expressions = Object.fromEntries(EXPRESSIONS.map((e) => [e, []]));
  const put = (bone, q) => { (rotations[bone] ||= []).push([q.x, q.y, q.z, q.w]); };
  const arms = { R: { side: 1, name: 'right', rest: restArm(1) }, L: { side: -1, name: 'left', rest: restArm(-1) } };
  for (let i = 0; i < n; i += 1) {
    const t = Math.min(dur, (i / (n - 1)) * dur);
    times.push(t);
    const s = sampleGesture(name, t);
    put('spine', eulerQ(...s.spine));
    put('neck', eulerQ(s.head[0] * 0.35, s.head[1] * 0.35, s.head[2] * 0.3));
    put('head', eulerQ(s.head[0] * 0.65, s.head[1] * 0.65, s.head[2] * 0.7));
    for (const key of ['R', 'L']) {
      const a = arms[key]; const g = s[key];
      let upper = a.rest.upper; let lower = a.rest.lower; let hand = IDENTITY;
      let curls = [0.25, 0.22, 0.3, 0.36, 0.42, 0];
      if (g && g.w > 1e-3) {
        const len = 51;
        const target = [-a.side * g.at[0] * len, g.at[1] * len, g.at[2] * len];
        const sol = solveArm({ target, upper: 27, lower: 24, side: a.side });
        const palm = [-a.side * g.palm[0], g.palm[1], g.palm[2]];
        const h = g.aim ? handAim({ upperQ: sol.upper, lowerQ: sol.lower, side: a.side, fingers: [-a.side * g.aim[0], g.aim[1], g.aim[2]], palm })
          : handTwist({ upperQ: sol.upper, lowerQ: sol.lower, side: a.side, palm, flex: g.flex });
        upper = quatSlerp(upper, sol.upper, g.w); lower = quatSlerp(lower, sol.lower, g.w); hand = quatSlerp(IDENTITY, h, g.w);
        curls = curls.map((c, k) => c + ((g.curls[k] ?? c) - c) * g.w);
      }
      put(`${a.name}UpperArm`, upper); put(`${a.name}LowerArm`, lower); put(`${a.name}Hand`, hand);
      Object.entries(FINGER_SEGS).forEach(([f, segs], fi) => {
        const dir = f === 'Thumb' ? [-a.side * 0.55, -0.15, 0.82] : [-a.side, 0, 0];
        const q = quatAxisAngle(curlAxis(dir), Math.min(1, Math.max(0, curls[fi])) * FINGER_TOTAL[f] / 3);
        for (const seg of segs) put(`${a.name}${seg}`, q);
      });
    }
    for (const e of EXPRESSIONS) expressions[e].push(Math.min(1, Math.max(0, s.face[e] || 0)));
  }
  return { name, duration: dur, times, rotations, expressions };
}

const pad4 = (n) => (n + 3) & ~3;

/** Tracks → a .vrma file (GLB bytes). */
export function encodeVrma(tracks) {
  const nodes = []; const index = {};
  for (const [bone, parent, pos] of SKELETON) {
    index[bone] = nodes.length;
    nodes.push({ name: bone, translation: pos.map((v) => v * M), children: [] });
    if (parent) nodes[index[parent]].children.push(index[bone]);
  }
  const exprNodes = {};
  for (const e of Object.keys(tracks.expressions)) { exprNodes[e] = nodes.length; nodes.push({ name: `expression_${e}`, translation: [0, 0, 0] }); }
  for (const node of nodes) if (node.children && !node.children.length) delete node.children;

  const chunks = []; let offset = 0;
  const bufferViews = []; const accessors = [];
  const addFloats = (arr, type, count, extra = {}) => {
    const bytes = new Uint8Array(new Float32Array(arr).buffer);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length });
    chunks.push(bytes); offset += pad4(bytes.length);
    if (pad4(bytes.length) !== bytes.length) chunks.push(new Uint8Array(pad4(bytes.length) - bytes.length));
    accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count, type, ...extra });
    return accessors.length - 1;
  };
  const input = addFloats(tracks.times, 'SCALAR', tracks.times.length, { min: [tracks.times[0]], max: [tracks.times[tracks.times.length - 1]] });
  const samplers = []; const channels = [];
  for (const [bone, qs] of Object.entries(tracks.rotations)) {
    if (!(bone in index)) continue;
    const out = addFloats(qs.flat(), 'VEC4', qs.length);
    samplers.push({ input, output: out, interpolation: 'LINEAR' });
    channels.push({ sampler: samplers.length - 1, target: { node: index[bone], path: 'rotation' } });
  }
  for (const [e, ws] of Object.entries(tracks.expressions)) {
    const out = addFloats(ws.flatMap((w) => [w, 0, 0]), 'VEC3', ws.length);
    samplers.push({ input, output: out, interpolation: 'LINEAR' });
    channels.push({ sampler: samplers.length - 1, target: { node: exprNodes[e], path: 'translation' } });
  }
  const json = {
    asset: { version: '2.0', generator: 'Khalfoun gestures (core/vrma.js)' },
    extensionsUsed: ['VRMC_vrm_animation'],
    scene: 0, scenes: [{ nodes: [index.hips, ...Object.values(exprNodes)] }],
    nodes, buffers: [{ byteLength: offset }], bufferViews, accessors,
    animations: [{ name: tracks.name || 'gesture', samplers, channels }],
    extensions: {
      VRMC_vrm_animation: {
        specVersion: '1.0',
        humanoid: { humanBones: Object.fromEntries(Object.entries(index).map(([b, i]) => [b, { node: i }])) },
        expressions: { preset: Object.fromEntries(Object.entries(exprNodes).map(([e, i]) => [e, { node: i }])) },
      },
    },
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = pad4(jsonBytes.length);
  const total = 12 + 8 + jsonLen + 8 + offset;
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, total, true);
  v.setUint32(12, jsonLen, true); v.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20); out.fill(0x20, 20 + jsonBytes.length, 20 + jsonLen);
  let p = 20 + jsonLen;
  v.setUint32(p, offset, true); v.setUint32(p + 4, 0x004e4942, true); p += 8;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}

/** Reads a GLB back (for checks): { json, bin }. */
export function decodeGlb(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(0, true) !== 0x46546c67) throw new Error('not_glb');
  const jsonLen = v.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const binLen = v.getUint32(20 + jsonLen, true);
  return { json, bin: bytes.subarray(28 + jsonLen, 28 + jsonLen + binLen) };
}

