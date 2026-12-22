// Khalfoun 5.13 «خلفون حي»: the soft body he uses on the living stage. The same man as
// character3d.js (dishdasha, embroidered kumma, furakha, round face), but nothing in him is a
// stiff tube: the robe is one cloth that bends with his back, squashes when he crouches and
// follows his feet; the sleeves are curved and may stretch a little like a cartoon; he has real
// feet that plant on the floor, eyelids, brows and a mouth that can grin, gasp and strain.
//
// It only draws. Every number comes from core/alive/director.js as one plain "frame" (see
// poseFrame there): positions are stage units (he is 250 tall, the floor is y = 0, +Z is the class).

import { THREE } from '../vendor/three-vrm.bundle.js';

export const INK = 0x2a1a12;
const C = {
  skin: 0xefb78e, skinDark: 0xd99266, cloth: 0xfdfbf5, white: 0xffffff, iris: 0x3a1e0c,
  mouth: 0x5a1712, tongue: 0xe8736f, sandal: 0x7a4a28, cheek: 0xf27d6c, thread: 0xcfc6b4,
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;

/** Three flat steps of light, like ink-and-paint. */
export function toonRamp(steps = [120, 205, 255]) {
  const data = new Uint8Array(steps.flatMap((v) => [v, v, v, 255]));
  const t = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}
let RAMP = null;
const mats = new Map();
export function toon(color, extra = {}) {
  RAMP ??= toonRamp();
  const key = `${color}|${JSON.stringify(extra)}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshToonMaterial({ color, gradientMap: RAMP, ...extra }));
  return mats.get(key);
}
/** The dark line round every shape: the back faces pushed out along their normals. */
const outlines = new Map();
export function outlineMat(width = 1.5) {
  if (!outlines.has(width)) {
    const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uW = { value: width };
      sh.vertexShader = `uniform float uW;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uW;');
    };
    m.customProgramCacheKey = () => 'khalfoun-outline';
    outlines.set(width, m);
  }
  return outlines.get(width);
}
/** A mesh with its outline. opts: {pos, rot, scale, line (outline width, 0 = none)} */
export function part(parent, geo, material, opts = {}) {
  const m = new THREE.Mesh(geo, material);
  if (opts.pos) m.position.set(...opts.pos);
  if (opts.rot) m.rotation.set(...opts.rot);
  if (opts.scale) m.scale.set(...opts.scale);
  const w = opts.line ?? 1.5;
  if (w) { const o = new THREE.Mesh(geo, outlineMat(w)); o.userData.outline = true; m.add(o); m.userData.line = o; }
  parent.add(m);
  return m;
}

function kummaTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#FBF7EC'; g.fillRect(0, 0, 512, 128);
  g.lineWidth = 5; g.strokeStyle = '#2D4A7A';
  for (let x = 0; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 78); g.lineTo(x + 32, 48); g.lineTo(x + 64, 78); g.lineTo(x + 32, 108); g.closePath(); g.stroke(); }
  g.fillStyle = '#B5352A';
  for (let x = 32; x < 512; x += 64) { g.beginPath(); g.arc(x, 78, 8, 0, 7); g.fill(); }
  g.fillStyle = '#2D7A4D';
  for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.arc(x, 54, 5, 0, 7); g.arc(x, 102, 5, 0, 7); g.fill(); }
  g.strokeStyle = '#C8971C'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, 36); g.lineTo(512, 36); g.moveTo(0, 119); g.lineTo(512, 119); g.stroke();
  for (let x = 8; x < 512; x += 24) { g.fillStyle = (x / 24) % 2 < 1 ? '#2D4A7A' : '#B5352A'; g.fillRect(x, 14, 9, 9); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(2, 1); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** A tube whose rings are set every frame: rings × segs vertices, normals kept smooth. */
export function softTube(rings, segs, { capEnd = false } = {}) {
  const n = rings * (segs + 1);
  const pos = new Float32Array((n + (capEnd ? 1 : 0)) * 3);
  const uv = new Float32Array((n + (capEnd ? 1 : 0)) * 2);
  const idx = [];
  for (let r = 0; r < rings; r += 1) for (let s = 0; s <= segs; s += 1) { uv[(r * (segs + 1) + s) * 2] = s / segs; uv[(r * (segs + 1) + s) * 2 + 1] = r / (rings - 1); }
  for (let r = 0; r + 1 < rings; r += 1) for (let s = 0; s < segs; s += 1) {
    const a = r * (segs + 1) + s; const b = a + segs + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData = { rings, segs };
  return g;
}
/** Normals of a ring surface: neighbours round the ring × neighbours along it. */
export function tubeNormals(g) {
  const { rings, segs } = g.userData; const p = g.attributes.position.array; const nn = g.attributes.normal.array;
  const at = (r, s) => (r * (segs + 1) + s) * 3;
  for (let r = 0; r < rings; r += 1) for (let s = 0; s <= segs; s += 1) {
    const s0 = at(r, (s - 1 + segs) % segs); const s1 = at(r, (s + 1) % segs);
    const r0 = at(Math.max(0, r - 1), s); const r1 = at(Math.min(rings - 1, r + 1), s);
    const ax = p[s1] - p[s0]; const ay = p[s1 + 1] - p[s0 + 1]; const az = p[s1 + 2] - p[s0 + 2];
    const bx = p[r1] - p[r0]; const by = p[r1 + 1] - p[r0 + 1]; const bz = p[r1 + 2] - p[r0 + 2];
    const x = ay * bz - az * by; const y = az * bx - ax * bz; const z = ax * by - ay * bx;
    const l = Math.hypot(x, y, z) || 1; const i = at(r, s);
    nn[i] = x / l; nn[i + 1] = y / l; nn[i + 2] = z / l;
  }
  g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
}

// ------------------------------------------------------------------ hands

const FINGER_Z = [4.6, 1.55, -1.5, -4.4];
const FINGER_LEN = [7.6, 7.6, 6.9, 5.4];
/** curls 0..1 for index, middle, ring, little, thumb + spread (fan of the fingers). */
export const HANDS = Object.freeze({
  relaxed: [0.28, 0.34, 0.4, 0.46, 0.25, 0.1], open: [0.04, 0, 0, 0.04, 0, 0.55], flat: [0, 0, 0, 0, 0.2, 0.05],
  spread: [0, 0, 0, 0, -0.1, 1], grip: [0.62, 0.66, 0.68, 0.7, 0.55, 0.05], fist: [0.95, 0.97, 0.97, 0.97, 0.85, 0],
  point: [0, 0.92, 0.95, 0.97, 0.7, 0], pen: [0.5, 0.56, 0.72, 0.8, 0.62, 0], thumb: [0.97, 0.97, 0.97, 0.97, -0.3, 0],
  hold: [0.36, 0.38, 0.4, 0.42, 0.3, 0.35], pinch: [0.6, 0.3, 0.25, 0.2, 0.68, 0.3], cup: [0.42, 0.45, 0.45, 0.42, 0.1, 0.2],
  one: [0, 0.95, 0.97, 0.97, 0.8, 0], two: [0, 0, 0.97, 0.97, 0.8, 0.6], three: [0, 0, 0, 0.97, 0.8, 0.6], four: [0, 0, 0, 0, 0.9, 0.7], five: [0, 0, 0, 0, -0.2, 1],
});

function buildHand(side) {
  const g = new THREE.Group();
  const skin = toon(C.skin);
  part(g, new THREE.SphereGeometry(7.4, 16, 12), skin, { pos: [0, 7.2, 0], scale: [0.62, 1.04, 1], line: 1.2 });
  const joints = [];
  for (let i = 0; i < 4; i += 1) {
    const base = new THREE.Group(); base.position.set(0, 12.6, FINGER_Z[i]); g.add(base);
    const L = FINGER_LEN[i];
    part(base, new THREE.CapsuleGeometry(1.95, L * 0.55, 3, 8), skin, { pos: [0, L * 0.35, 0], line: 1.05 });
    const mid = new THREE.Group(); mid.position.set(0, L * 0.72, 0); base.add(mid);
    part(mid, new THREE.CapsuleGeometry(1.85, L * 0.42, 3, 8), skin, { pos: [0, L * 0.26, 0], line: 1.05 });
    joints.push([base, mid]);
  }
  const tb = new THREE.Group(); tb.position.set(0, 5.4, 6.2); g.add(tb);
  const tq = new THREE.Group(); tb.add(tq);
  part(tq, new THREE.CapsuleGeometry(2.25, 5.6, 3, 8), skin, { pos: [0, 4, 0], line: 1.05 });
  joints.push([tb, tq]);
  g.scale.setScalar(1.18);
  const cur = HANDS.relaxed.slice();
  return {
    group: g, cur,
    /** Eases the fingers toward a shape; k = 1 jumps. side: palm faces −X·side in hand space. */
    shape(name, k = 1) {
      const want = HANDS[name] || HANDS.relaxed;
      for (let i = 0; i < 6; i += 1) cur[i] += (want[i] - cur[i]) * k;
      const fold = side; // curl about Z toward the palm
      for (let i = 0; i < 4; i += 1) {
        const [b, m] = joints[i];
        b.rotation.set(-(FINGER_Z[i] / 4.6) * -0.34 * cur[5], 0, fold * cur[i] * 1.55);
        m.rotation.set(0, 0, fold * cur[i] * 1.75);
      }
      joints[4][0].rotation.set(0.75 - cur[4] * 0.35, 0, 0);
      joints[4][1].rotation.set(0, 0, fold * clamp(cur[4], -0.4, 1) * 1.15);
    },
  };
}

// ------------------------------------------------------------------ face

const MOUTH_N = 14;
function buildMouth() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MOUTH_N + 1) * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const idx = [];
  for (let i = 0; i < MOUTH_N; i += 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  return g;
}
/** Points of the mouth: x across, the lip line bends with the smile, open drops the lower lip. */
function mouthShape(geo, { open, wide, curve, skew = 0 }, k = 1, cut = 0, z = 0) {
  const p = geo.attributes.position.array; const w = 10.5 * wide * k;
  for (let i = 0; i <= MOUTH_N; i += 1) {
    const u = (i / MOUTH_N) * 2 - 1; const bell = Math.sqrt(Math.max(0, 1 - u * u));
    const x = u * w; const line = curve * 6 * (u * u - 0.45) + skew * u * 2.5;
    const top = line + bell * (1.15 + open * 2.2) * k; const bot = line - bell * (1.15 + open * 15) * k;
    const t2 = cut ? mix(top, bot, cut) : top;
    const o = i * 6;
    p[o] = x; p[o + 1] = t2; p[o + 2] = z; p[o + 3] = x; p[o + 4] = bot; p[o + 5] = z;
  }
  geo.attributes.position.needsUpdate = true;
}

function buildHead(root) {
  const head = new THREE.Group(); root.add(head);
  const skin = toon(C.skin);
  const R = 46;
  part(head, new THREE.SphereGeometry(R, 36, 28), skin, { pos: [0, R, 0], scale: [1, 1.03, 0.94], line: 1.8 });
  for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(8.4, 14, 12), skin, { pos: [s * 45, R - 1, -1], scale: [0.6, 1, 0.8] });
  part(head, new THREE.SphereGeometry(6.4, 14, 12), toon(C.skinDark), { pos: [0, R - 8, 43], scale: [1.05, 0.82, 0.8], line: 0 });
  const eyes = []; const irises = []; const lids = []; const under = []; const brows = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(s * 17.5, R + 3, 36.5); eye.rotation.y = s * 0.2; head.add(eye);
    part(eye, new THREE.SphereGeometry(10.6, 20, 16), new THREE.MeshBasicMaterial({ color: C.white }), { scale: [1, 1.2, 0.6], line: 1.1 });
    const iris = new THREE.Group(); eye.add(iris);
    part(iris, new THREE.CircleGeometry(6, 22), new THREE.MeshBasicMaterial({ color: C.iris }), { line: 0 });
    part(iris, new THREE.CircleGeometry(2, 12), new THREE.MeshBasicMaterial({ color: C.white }), { pos: [1.9, 2.2, 0.3], line: 0 });
    part(iris, new THREE.CircleGeometry(0.9, 8), new THREE.MeshBasicMaterial({ color: C.white }), { pos: [-2, -2.1, 0.3], line: 0 });
    // the eyelid: a skin shell that turns down over the eye
    const lid = new THREE.Group(); eye.add(lid);
    const shell = part(lid, new THREE.SphereGeometry(11.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), skin, { scale: [1.03, 1.2, 0.72], line: 0 });
    const lash = part(lid, new THREE.TorusGeometry(11.4, 0.95, 6, 20, Math.PI), new THREE.MeshBasicMaterial({ color: INK }), { rot: [Math.PI / 2, 0, 0], scale: [1.03, 0.72, 1], line: 0 });
    void shell; void lash;
    const low = new THREE.Group(); eye.add(low); // the lower lid comes up when he laughs or strains
    part(low, new THREE.SphereGeometry(11.2, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), skin, { scale: [1.03, 1.2, 0.71], line: 0 });
    part(low, new THREE.TorusGeometry(11.3, 0.7, 6, 20, Math.PI), new THREE.MeshBasicMaterial({ color: C.skinDark }), { rot: [Math.PI / 2, 0, 0], scale: [1.03, 0.71, 1], line: 0 });
    under.push(low);
    const brow = part(head, new THREE.CapsuleGeometry(2.7, 14, 4, 10), new THREE.MeshBasicMaterial({ color: INK }), { pos: [s * 17.5, R + 22, 38], rot: [0, 0, Math.PI / 2], line: 0 });
    eyes.push(eye); irises.push(iris); lids.push(lid); brows.push(brow);
  }
  const mouth = new THREE.Group(); mouth.position.set(0, R - 24, 40.5); mouth.rotation.x = 0.32; head.add(mouth);
  const lipGeo = buildMouth(); const inGeo = buildMouth(); const tongueGeo = buildMouth();
  const flat = (geo, color, z) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.position.z = z; m.renderOrder = 2; mouth.add(m); return m; };
  flat(lipGeo, INK, 0); const inside = flat(inGeo, C.mouth, 0.5); const tongue = flat(tongueGeo, C.tongue, 0.9); const bite = flat(new THREE.PlaneGeometry(1, 1), INK, 1.1);
  const cheeks = [-1, 1].map((s) => { // laid on the ball of the face, so they never stick out from the side
    const n = V(s * 0.6, -0.3, 0.74).normalize();
    const c = part(head, new THREE.CircleGeometry(7.4, 20), new THREE.MeshBasicMaterial({ color: C.cheek, transparent: true, opacity: 0.3, depthWrite: false }), { pos: [n.x * R * 1.012, R + n.y * R * 1.04, n.z * R * 0.955], line: 0 });
    c.quaternion.setFromUnitVectors(V(0, 0, 1), n); return c;
  });
  // laughing eyes: two happy arcs instead of the eyeballs
  const arcs = [-1, 1].map((s) => { const a = part(head, new THREE.TorusGeometry(9.5, 1.7, 8, 22, Math.PI), new THREE.MeshBasicMaterial({ color: INK }), { pos: [s * 17.5, R - 3, 41], rot: [0, s * 0.35, 0], scale: [1, 0.8, 0.6], line: 0 }); a.visible = false; return a; });
  // kumma, on its own pivot so it can lag, lift and tilt
  const kumma = new THREE.Group(); kumma.position.set(0, R + 24, -1); head.add(kumma);
  const prof = [[41.5, -4], [43.2, 0], [42, 15], [38, 26], [28, 31], [0, 32]].map(([r, y]) => new THREE.Vector2(r, y));
  const tex = kummaTexture(); RAMP ??= toonRamp();
  part(kumma, new THREE.LatheGeometry(prof, 40), tex ? new THREE.MeshToonMaterial({ map: tex, gradientMap: RAMP }) : toon(0xfaf6ea), { line: 1.8 });
  // sweat drops of effort
  const sweat = [-1, 1].map((s) => { const d = part(head, new THREE.SphereGeometry(3.4, 10, 8), new THREE.MeshBasicMaterial({ color: 0x7fd0f2 }), { pos: [s * 44, R + 14, 22], scale: [0.8, 1.25, 0.8], line: 0.9 }); d.visible = false; return d; });
  return { group: head, eyes, irises, lids, under, brows, mouth, lipGeo, inGeo, tongueGeo, inside, tongue, bite, cheeks, arcs, kumma, sweat, R };
}

// ------------------------------------------------------------------ the whole man

const RINGS = 17; const SEGS = 30;
const RING_U = [0, 0.02, 0.06, 0.13, 0.24, 0.36, 0.48, 0.6, 0.72, 0.82, 0.91, 1]; // the sleeve: a round shoulder, an open cuff
const DEPTH = 0.84; // the body is a little flatter than round
export const SIZES = Object.freeze({ hip: 46, torso: 92, neck: 9, head: 46, upper: 40, lower: 38, shoulder: 20, tall: 250 });

export function createBody() {
  const root = new THREE.Group(); root.name = 'khalfoun-alive';
  const robeGeo = softTube(RINGS, SEGS);
  const robe = part(root, robeGeo, toon(C.cloth, { side: THREE.DoubleSide }), { line: 1.9 });
  robe.frustumCulled = false; robe.userData.line.frustumCulled = false;
  const neck = part(root, new THREE.CylinderGeometry(9, 11, 18, 16), toon(C.skin), { line: 0 });
  const collar = part(root, new THREE.TorusGeometry(12.5, 2.2, 8, 22), toon(C.cloth), { line: 1 });
  const placket = part(root, softTube(6, 6), toon(C.thread), { line: 0 }); placket.frustumCulled = false;
  const tassel = new THREE.Group(); root.add(tassel);
  part(tassel, new THREE.CylinderGeometry(1.1, 1.1, 22, 6), toon(C.thread), { pos: [0, -11, 0], line: 0.7 });
  part(tassel, new THREE.SphereGeometry(3.6, 10, 8), toon(0xb9864f), { pos: [0, -25, 0], scale: [1, 1.7, 1], line: 0.9 });
  const arms = {};
  for (const [k, side] of [['R', -1], ['L', 1]]) {
    const geo = softTube(RING_U.length, 14);
    const sleeve = part(root, geo, toon(C.cloth, { side: THREE.DoubleSide }), { line: 1.7 });
    sleeve.frustumCulled = false; sleeve.userData.line.frustumCulled = false;
    const wrist = part(root, new THREE.CylinderGeometry(5, 5.4, 12, 12), toon(C.skin), { line: 0 });
    const hand = buildHand(side); root.add(hand.group);
    arms[k] = { side, geo, sleeve, wrist, hand };
  }
  const feet = {};
  for (const k of ['R', 'L']) {
    const f = new THREE.Group(); root.add(f);
    part(f, new THREE.SphereGeometry(10, 16, 12), toon(C.skin), { pos: [0, 5.4, 4], scale: [0.86, 0.55, 1.5], line: 1.2 });
    part(f, new THREE.CapsuleGeometry(8.4, 15, 3, 12), toon(C.sandal), { pos: [0, 1.6, 4], rot: [Math.PI / 2, 0, 0], scale: [1.05, 1, 0.22], line: 1.3 });
    part(f, new THREE.TorusGeometry(8.6, 1.7, 6, 14, Math.PI), toon(C.sandal), { pos: [0, 3.4, 8], rot: [-0.25, 0, 0], line: 0.8 });
    const shin = part(root, new THREE.CylinderGeometry(5.4, 5, 1, 12), toon(C.skin), { line: 1.2 });
    feet[k] = { group: f, shin };
  }
  const head = buildHead(root);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(48, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false }));
  shadow.renderOrder = -1; // drawn as a flat ellipse on the floor line: the camera looks straight at the stage

  const qa = new THREE.Quaternion(); const qb = new THREE.Quaternion(); const e = new THREE.Euler(); const m4 = new THREE.Matrix4();
  const v1 = V(); const v2 = V(); const v3 = V(); const Y = V(0, 1, 0);
  const basis = (g, x, y, z) => { m4.makeBasis(x, y, z); g.quaternion.setFromRotationMatrix(m4); };

  function drawRobe(f) {
    const p = robeGeo.attributes.position.array;
    const { spine, hem } = f; // spine: [{p, q}] from hip to neck; hem: {c, rx, rz, tiltX, tiltZ, sway}
    const at = (v) => { // 0 = hem, HIP = hips, 1 = neck
      const HIP = 0.42;
      if (v >= HIP) {
        const u = ((v - HIP) / (1 - HIP)) * (spine.length - 1); const i = Math.min(spine.length - 2, Math.floor(u)); const k = u - i;
        v1.copy(spine[i].p).lerp(spine[i + 1].p, k); qa.copy(spine[i].q).slerp(spine[i + 1].q, k); return;
      }
      const k = v / HIP; v1.copy(hem.c).lerp(spine[0].p, k); // a soft curve between the hem and the hips
      v1.x += Math.sin(k * Math.PI) * hem.bow; qa.copy(hem.q).slerp(spine[0].q, k);
    };
    for (let r = 0; r < RINGS; r += 1) {
      const v = r / (RINGS - 1);
      at(v);
      // outline of the dishdasha: narrow shoulders, a soft belly, a fuller hem
      const prof = v > 0.96 ? 12.5 : v > 0.9 ? mix(28.5, 15, ((v - 0.9) / 0.06) ** 1.5) : v > 0.42 ? mix(33, 28.5, (v - 0.42) / 0.48) + Math.sin(((v - 0.42) / 0.48) * Math.PI) * 2.6 * f.belly : mix(1, 0, v / 0.42);
      let rx = prof; let rz = prof * DEPTH;
      if (v <= 0.42) { const k = v / 0.42; const s = k * k * (3 - 2 * k); rx = mix(hem.rx, 33, s) + f.puff * Math.sin(k * Math.PI) * 9; rz = mix(hem.rz, 33 * DEPTH, s) + f.puff * Math.sin(k * Math.PI) * 9; } else { rx *= f.fat; rz *= f.fat; }
      const fold = v < 0.42 ? (1 - v / 0.42) * 0.05 : 0;
      for (let s = 0; s <= SEGS; s += 1) {
        const a = (s / SEGS) * Math.PI * 2; const wob = 1 + fold * Math.sin(a * 7 + 0.6);
        v2.set(Math.sin(a) * rx * wob, 0, Math.cos(a) * rz * wob).applyQuaternion(qa).add(v1);
        const o = (r * (SEGS + 1) + s) * 3;
        p[o] = v2.x; p[o + 1] = v2.y; p[o + 2] = v2.z;
      }
    }
    tubeNormals(robeGeo);
    // the line of buttons down the front
    const pg = placket.geometry; const pp = pg.attributes.position.array; const fr = [0.93, 0.88, 0.82, 0.76, 0.7, 0.64];
    for (let r = 0; r < 6; r += 1) {
      const rr = fr[r] * (RINGS - 1); const i = Math.floor(rr); const k = rr - i;
      const a = (i * (SEGS + 1)) * 3; const b = ((i + 1) * (SEGS + 1)) * 3; // s = 0 is the front
      for (let s = 0; s <= 6; s += 1) { const an = (s / 6) * Math.PI * 2; const o = (r * 7 + s) * 3; for (let c = 0; c < 3; c += 1) pp[o + c] = mix(p[a + c], p[b + c], k); pp[o] += Math.sin(an) * 1.1; pp[o + 1] += 0; pp[o + 2] += Math.cos(an) * 1.1 + 0.4; }
    }
    tubeNormals(pg);
  }

  function drawArm(k, a) {
    const A = arms[k]; const g = A.geo; const p = g.attributes.position.array;
    const S = v1.set(...a.s); const E = v2.set(...a.e); const W = v3.set(...a.w);
    const ctrl = E.clone().multiplyScalar(2).sub(S.clone().add(W).multiplyScalar(0.5)); // the curve passes the elbow
    ctrl.lerp(E, 0.35);
    const pt = (u, out) => out.copy(S).multiplyScalar((1 - u) ** 2).addScaledVector(ctrl, 2 * u * (1 - u)).addScaledVector(W, u * u);
    const c = V(); const d = V(); const n = V(); const b = V(); const up = V(0, 0, 1);
    const rings = g.userData.rings; const segs = g.userData.segs; const thin = 1 / Math.sqrt(Math.max(0.7, a.stretch));
    for (let r = 0; r < rings; r += 1) {
      const u = RING_U[r]; pt(u, c); pt(Math.min(1, u + 0.02), d); pt(Math.max(0, u - 0.02), b); d.sub(b).normalize();
      n.copy(up).addScaledVector(d, -up.dot(d)); if (n.lengthSq() < 0.01) n.set(1, 0, 0).addScaledVector(d, -d.x); n.normalize(); b.crossVectors(d, n);
      const rad = (u < 0.12 ? 11.6 * Math.sqrt(Math.max(0.004, 1 - (1 - u / 0.12) ** 2)) : mix(11.6, 9.2, u) + (u > 0.72 ? ((u - 0.72) / 0.28) ** 2 * 3 : 0)) * thin;
      const flare = u > 0.7 ? ((u - 0.7) / 0.3) * 1.6 : 0; // the open cuff hangs a little
      for (let s = 0; s <= segs; s += 1) {
        const an = (s / segs) * Math.PI * 2; const o = (r * (segs + 1) + s) * 3; const cx = Math.cos(an) * rad; const sx = Math.sin(an) * rad;
        p[o] = c.x + n.x * cx + b.x * sx; p[o + 1] = c.y + n.y * cx + b.y * sx - flare; p[o + 2] = c.z + n.z * cx + b.z * sx;
      }
    }
    tubeNormals(g);
    pt(0.97, c); pt(1, d); d.sub(c).normalize();
    A.wrist.position.copy(W).addScaledVector(d, 1.5); A.wrist.quaternion.setFromUnitVectors(Y, d);
    // the hand: Y along the fingers, X away from the palm for the left hand (mirrored for the right)
    const y = V(...a.fingers).normalize(); const palm = V(...a.palm); palm.addScaledVector(y, -palm.dot(y)); if (palm.lengthSq() < 1e-4) palm.set(0, 0, 1).addScaledVector(y, -y.z); palm.normalize();
    const x = palm.clone().multiplyScalar(-A.side); const z = V().crossVectors(x, y);
    basis(A.hand.group, x, y, z);
    A.hand.group.position.copy(W);
  }

  function drawFace(f) {
    const h = head; const F = f.face;
    h.group.position.set(...f.head.p); h.group.quaternion.copy(f.head.q); h.group.scale.set(f.head.sx, f.head.sy, f.head.sx);
    for (let i = 0; i < 2; i += 1) {
      const s = i ? 1 : -1; const lid = clamp(F.lid, -0.25, 1);
      h.eyes[i].scale.set(F.eye, F.eye * (1 - F.squint * 0.25), 1);
      const ix = clamp(F.x * 5.2 + s * -F.cross * 2, -5.4, 5.4); const iy = clamp(F.y * 5.4, -5.4, 4.2); // the iris slides on the eyeball
      const iz = 6.36 * Math.sqrt(Math.max(0.05, 1 - (ix / 10.6) ** 2 - (iy / 12.7) ** 2));
      h.irises[i].position.set(ix, iy, iz + 0.35); h.irises[i].rotation.set(-iy * 0.055, ix * 0.075, 0);
      h.irises[i].scale.setScalar(F.pupil);
      h.lids[i].rotation.x = mix(-1.45, 0.62, lid) - Math.max(0, F.y) * 0.25 * (1 - lid); h.lids[i].rotation.z = s * F.tilt * 0.26;
      h.under[i].rotation.x = mix(1.5, 0.2, clamp(F.squint * 0.75, 0, 0.9)); h.under[i].visible = F.squint > 0.12;
      const b = h.brows[i]; b.position.y = h.R + 22 + F.brow * 8 + (i ? F.browL : F.browR) * 8; b.rotation.z = Math.PI / 2 + s * F.tilt * 0.45; b.position.z = 38 - Math.max(0, F.brow) * 1.5;
    }
    const m = { open: F.open, wide: F.wide, curve: F.curve, skew: F.skew };
    mouthShape(h.lipGeo, m, 1); const opened = F.open > 0.07; h.inside.visible = opened; h.tongue.visible = F.open > 0.25 && F.teeth < 0.5; h.inside.material.color.setHex(F.teeth > 0.5 ? 0xfffdf6 : C.mouth); h.bite.visible = opened && F.teeth > 0.5;
    if (h.bite.visible) { h.bite.scale.set(17 * F.wide, 1.1, 1); h.bite.position.y = -F.curve * -2 - 1.6 - F.open * 5; }
    if (opened) { mouthShape(h.inGeo, m, 0.88); mouthShape(h.tongueGeo, { ...m, wide: F.wide * 0.8 }, 0.86, 0.62); }
    for (const c of h.cheeks) { c.material.opacity = clamp(0.24 + F.blush * 0.5, 0, 0.8); }
    const laugh = F.arc > 0.5; for (const a of h.arcs) a.visible = laugh; for (const x of h.eyes) x.visible = !laugh;
    h.kumma.position.y = h.R + 24 + f.cap.y; h.kumma.rotation.set(f.cap.x, 0, f.cap.z);
    for (let i = 0; i < 2; i += 1) { const d = h.sweat[i]; const u = (F.sweat * 1.4 + (i ? 0.5 : 0)) % 1; d.visible = F.sweatOn > 0.2; d.position.set((i ? 1 : -1) * (44 + u * 9), h.R + 16 + u * 10 - u * u * 26, 20); d.scale.setScalar(0.6 + 0.4 * Math.sin(u * Math.PI)); }
  }

  return {
    root, shadow, arms, head,
    /** Draws one frame (core/alive/pose.js). k = how fast the fingers close this frame (0..1). */
    draw(frame, k = 1) {
      const f = { ...frame, spine: frame.spine.map((s) => ({ p: V(...s.p), q: new THREE.Quaternion(s.q.x, s.q.y, s.q.z, s.q.w) })), hem: { ...frame.hem, c: V(...frame.hem.c), q: new THREE.Quaternion(frame.hem.q.x, frame.hem.q.y, frame.hem.q.z, frame.hem.q.w) } };
      f.head = { ...frame.head, q: new THREE.Quaternion(frame.head.q.x, frame.head.q.y, frame.head.q.z, frame.head.q.w) };
      drawRobe(f);
      const N = f.spine[f.spine.length - 1];
      neck.position.copy(N.p).addScaledVector(v1.set(0, 1, 0).applyQuaternion(N.q), 5); neck.quaternion.copy(N.q);
      collar.position.copy(N.p); collar.quaternion.copy(N.q).multiply(qb.setFromEuler(e.set(Math.PI / 2, 0, 0))); collar.scale.set(1, DEPTH, 1);
      const p = robeGeo.attributes.position.array; const at = (r, s) => (r * (SEGS + 1) + s) * 3; const o = at(RINGS - 2, 2); const o2 = at(RINGS - 5, 2); // hangs on the cloth, not inside it
      v1.set(p[o] - p[o2], p[o + 1] - p[o2 + 1], p[o + 2] - p[o2 + 2] - 1).normalize();
      const nn = robeGeo.attributes.normal.array;
      tassel.position.set(p[o] + nn[o] * 2.4, p[o + 1] + nn[o + 1] * 2.4, p[o + 2] + nn[o + 2] * 2.4 + 1);
      tassel.quaternion.setFromUnitVectors(Y, v1.lerp(Y, 0.35).normalize()).multiply(qb.setFromEuler(e.set(Math.min(0.1, -Math.abs(f.tassel.x) * 0.4), 0, f.tassel.z)));
      for (const key of ['R', 'L']) { drawArm(key, f.arms[key]); arms[key].hand.shape(f.arms[key].shape, k); }
      for (const key of ['R', 'L']) {
        const F = f.feet[key]; const g = feet[key].group; g.position.set(...F.p); g.rotation.set(F.pitch, F.yaw, 0, 'YXZ');
        const s = feet[key].shin; const top = v1.set(F.p[0] * 0.62 + f.hem.c.x * 0.38, f.hem.c.y + 9, F.p[2] * 0.5 + f.hem.c.z * 0.5 - 6); const bot = v2.set(F.p[0], F.p[1] + 7, F.p[2] - 1);
        const L = Math.max(1, top.distanceTo(bot)); s.position.copy(top).add(bot).multiplyScalar(0.5); s.scale.set(1, L, 1); s.quaternion.setFromUnitVectors(Y, top.sub(bot).normalize());
      }
      drawFace(f);
      shadow.position.set(f.root[0], (f.ground || 0) - 1, f.root[2] - 34); const sh = clamp(1 - (f.root[1] - (f.ground || 0)) / 320, 0.35, 1); shadow.scale.set(sh * f.hem.rx / 33, sh * 0.17, 1); shadow.material.opacity = 0.34 * sh;
    },
    dispose() { root.traverse((x) => { x.geometry?.dispose?.(); }); },
  };
}
