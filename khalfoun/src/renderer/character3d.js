// Khalfoun in 3D: the same character API as character.js (setTalk, setEmotion, lookAt,
// setFacing, setVelocity, setCostume, setPenColor, render), drawn with three.js in a small
// transparent canvas. Every 2D animation keeps working: core/pose3d.js turns its pose into
// bone rotations. Two bodies:
//  - the built-in one: an original low-poly Omani man (dishdasha, kumma, furakha, cane) made
//    of simple shapes, rigged with the VRM bone names, toon-shaded with an outline;
//  - a VRM file the teacher picks (made in VRoid Studio / Blender), loaded with @pixiv/three-vrm.
// Light on purpose for an Intel Iris Xe laptop: WebGL (not WebGPU), pixel ratio ≤ 1.25, no
// shadows or post-processing, and it only draws when overlay.js calls render().

import { THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils } from './vendor/three-vrm.bundle.js';
import { poseToRig, expressionWeights, emotionTone, EXPRESSION_NAMES } from '../core/pose3d.js';
import { createFeel } from '../core/feel-envelope.js';
import { addHand, createGestureBody } from './gesture-body.js';
import { sampleWorld, localsOf } from '../core/mocap.js';
import { teachClip } from '../core/teach-motions.js';
import { screenToWorld } from '../core/arm-ik.js';
import { profileFor, nextBlink, blinkLid, nextDart, canChangeFace } from '../core/idle-profile.js';

// The 2D stage box is 170×209 px showing SVG units x -110..110, y -258..12. The canvas is
// bigger than the box so jumps and raised arms are never cut off (the box still takes the clicks).
const BOX = { w: 170, h: 209 };
const UNITS_PER_PX = 220 / 170;
const PAD = { left: 70, right: 70, top: 150, bottom: 12 };
const CANVAS = { w: BOX.w + PAD.left + PAD.right, h: BOX.h + PAD.top + PAD.bottom };
const VIEW = {
  left: -110 - PAD.left * UNITS_PER_PX,
  right: 110 + PAD.right * UNITS_PER_PX,
  top: 258 + PAD.top * UNITS_PER_PX,
  bottom: -12 - PAD.bottom * UNITS_PER_PX,
};
// the built-in body is modelled ~210 units tall; the 2D drawing is ~250
const BUILTIN_SCALE = 1.2;
export const CANVAS_LAYOUT = { ...CANVAS, pad: PAD, view: VIEW };

const COLORS = {
  skin: 0xefb78e, skinDark: 0xd99266, cloth: 0xfbfaf6, clothShade: 0xe7e2d8, ink: 0x2c1a10,
  mouth: 0x4a1611, tongue: 0xe86f6f, white: 0xffffff, iris: 0x3a1e0c, kumma: 0xfaf6ea,
  embroidery: 0x2d4a7a, gold: 0xc8971c, red: 0xb5352a, green: 0x2d7a4d, wood: 0x8c5a2b,
  sandal: 0x6a4024, cheek: 0xf27d6c, bisht: 0x4b2e1e,
};

const FX_GLYPH = { zzz: '💤', question: '❓', exclaim: '❗', sparkles: '✨', hearts: '💕', notes: '🎵', dust: '💨', cast: '✨', puff: '💨', dizzy: '💫', sweat: '💧' };
const COSTUME_GLYPH = { flag: '🇴🇲', lantern: '🏮' };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const X_AXIS = new THREE.Vector3(1, 0, 0);
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ the built-in body

function toonGradient() {
  const data = new Uint8Array([90, 90, 90, 255, 185, 185, 185, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function kummaTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#FAF6EA'; g.fillRect(0, 0, 256, 64);
  // the embroidered band of an Omani kumma: small diamonds and dots in two colours
  g.strokeStyle = '#2D4A7A'; g.lineWidth = 3;
  for (let x = 0; x < 256; x += 16) {
    g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 8, 30); g.lineTo(x + 16, 40); g.lineTo(x + 8, 50); g.closePath(); g.stroke();
  }
  g.fillStyle = '#B5352A';
  for (let x = 8; x < 256; x += 16) { g.beginPath(); g.arc(x, 40, 2.5, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = '#C8971C'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, 24); g.lineTo(256, 24); g.moveTo(0, 56); g.lineTo(256, 56); g.stroke();
  for (let x = 4; x < 256; x += 12) { g.fillStyle = x % 24 ? '#2D4A7A' : '#2D7A4D'; g.fillRect(x, 8, 4, 4); }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the built-in Khalfoun. Returns { root, bones, face, props }. bones uses VRM humanoid
 * names and rests in a T-pose (see core/pose3d.js). Works without a DOM (tests run it in Node).
 */
export function buildKhalfounBody({ outline = true } = {}) {
  const gradientMap = toonGradient();
  const mats = new Map();
  const mat = (color, extra = {}) => {
    const key = `${color}:${JSON.stringify(extra)}`;
    if (!mats.has(key)) mats.set(key, new THREE.MeshToonMaterial({ color, gradientMap, ...extra }));
    return mats.get(key);
  };
  const outlineMat = new THREE.MeshBasicMaterial({ color: COLORS.ink, side: THREE.BackSide });
  const add = (parent, geo, material, pos = [0, 0, 0], opts = {}) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(...pos);
    if (opts.rot) m.rotation.set(...opts.rot);
    if (opts.scale) m.scale.set(...opts.scale);
    parent.add(m);
    if (outline && opts.outline !== false) {
      const o = new THREE.Mesh(geo, outlineMat);
      const k = opts.outlineK ?? 1.06;
      o.scale.set(k, k, k);
      m.add(o);
    }
    return m;
  };
  const joint = (parent, name, pos) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(...pos);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  root.name = 'khalfoun';
  const bones = {};
  bones.hips = joint(root, 'hips', [0, 38, 0]);
  bones.spine = joint(bones.hips, 'spine', [0, 0, 0]);
  bones.chest = joint(bones.spine, 'chest', [0, 42, 0]);
  bones.neck = joint(bones.chest, 'neck', [0, 32, 0]);
  bones.head = joint(bones.neck, 'head', [0, 7, 0]);

  // dishdasha: one lathe from the ankles to the shoulders, on the spine so it leans with him
  const robe = [
    [31, -35], [30, -20], [27.5, 0], [25.5, 25], [25, 45], [24.5, 60], [22, 70], [14, 75], [8, 76],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  add(bones.spine, new THREE.LatheGeometry(robe, 28), mat(COLORS.cloth), [0, 0, 0], { outlineK: 1.035 });
  // neck and the collar line
  add(bones.neck, new THREE.CylinderGeometry(7.5, 8.5, 12, 14), mat(COLORS.skin), [0, 3, 0], { outline: false });

  // head: a big round cartoon head, ears, nose
  const headMesh = add(bones.head, new THREE.SphereGeometry(40, 32, 24), mat(COLORS.skin), [0, 40, 0], { scale: [1, 1.04, 0.94], outlineK: 1.035 });
  add(bones.head, new THREE.SphereGeometry(7, 12, 10), mat(COLORS.skin), [-39, 40, 0], { scale: [0.6, 1, 0.8] });
  add(bones.head, new THREE.SphereGeometry(7, 12, 10), mat(COLORS.skin), [39, 40, 0], { scale: [0.6, 1, 0.8] });
  add(bones.head, new THREE.SphereGeometry(5.5, 12, 10), mat(COLORS.skinDark), [0, 33, 37.5], { scale: [1, 0.8, 0.8], outline: false });

  // face: eyes (white + iris + shine), brows, mouth (open shape + smile line), cheeks
  const face = { eyes: [], brows: [], irises: [] };
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 15, 42, 33);
    bones.head.add(eye);
    add(eye, new THREE.SphereGeometry(8.5, 18, 14), mat(COLORS.white), [0, 0, 0], { scale: [1, 1.18, 0.6], outlineK: 1.08 });
    const iris = new THREE.Group();
    eye.add(iris);
    add(iris, new THREE.CircleGeometry(5, 18), new THREE.MeshBasicMaterial({ color: COLORS.iris }), [0, -0.5, 5.3], { outline: false });
    add(iris, new THREE.CircleGeometry(1.7, 10), new THREE.MeshBasicMaterial({ color: COLORS.white }), [1.6, 1.6, 5.45], { outline: false });
    face.eyes.push(eye);
    face.irises.push(iris);
    const brow = add(bones.head, new THREE.CapsuleGeometry(2.1, 11, 4, 8), mat(COLORS.ink), [side * 15, 58, 35], { rot: [0, 0, Math.PI / 2], outline: false });
    face.brows.push({ mesh: brow, side, baseY: 58 });
  }
  face.mouthOpen = add(bones.head, new THREE.SphereGeometry(7, 18, 12), new THREE.MeshBasicMaterial({ color: COLORS.mouth }), [0, 20, 36.5], { scale: [1, 0.2, 0.35], outline: false });
  face.tongue = add(face.mouthOpen, new THREE.SphereGeometry(4.5, 12, 8), new THREE.MeshBasicMaterial({ color: COLORS.tongue }), [0, -3.5, 1.2], { scale: [1, 0.5, 0.6], outline: false });
  const smile = new THREE.TorusGeometry(8, 1.2, 6, 16, Math.PI);
  face.smile = add(bones.head, smile, new THREE.MeshBasicMaterial({ color: COLORS.mouth }), [0, 23, 37], { rot: [0, 0, Math.PI], outline: false });
  face.cheeks = [-1, 1].map((side) => add(bones.head, new THREE.CircleGeometry(6, 16),
    new THREE.MeshBasicMaterial({ color: COLORS.cheek, transparent: true, opacity: 0.3, depthWrite: false }), [side * 24, 27, 33.5], { rot: [0, side * 0.55, 0], outline: false }));
  const glasses = new THREE.Group();
  for (const side of [-1, 1]) add(glasses, new THREE.TorusGeometry(9, 1.1, 6, 20), mat(COLORS.ink), [side * 15, 42, 39], { outline: false });
  add(glasses, new THREE.CylinderGeometry(0.9, 0.9, 8, 6), mat(COLORS.ink), [0, 44, 40], { rot: [0, 0, Math.PI / 2], outline: false });
  glasses.visible = false;
  bones.head.add(glasses);

  // kumma: the embroidered Omani cap, on its own pivot so it can lag, lift and tilt
  const kumma = joint(bones.head, 'kumma', [0, 62, 0]);
  const kTex = kummaTexture();
  const kummaProfile = [[36, -3], [37.5, 0], [36.5, 12], [33, 21], [24, 25], [0, 26]].map(([r, y]) => new THREE.Vector2(r, y));
  add(kumma, new THREE.LatheGeometry(kummaProfile, 32), kTex ? new THREE.MeshToonMaterial({ map: kTex, gradientMap }) : mat(COLORS.kumma), [0, 0, 0], { outlineK: 1.03 });

  // furakha: the tassel hanging from the collar, swings on a spring
  const tassel = joint(bones.chest, 'tassel', [5, 30, 23]);
  add(tassel, new THREE.CylinderGeometry(0.9, 0.9, 24, 6), mat(COLORS.clothShade), [0, -12, 0], { outline: false });
  add(tassel, new THREE.SphereGeometry(2.6, 10, 8), mat(COLORS.clothShade), [0, -25, 0], { scale: [1, 1.6, 1], outline: false });

  // arms: T-pose, sleeves to the wrist, round hands
  for (const [name, side] of [['right', -1], ['left', 1]]) {
    const upper = joint(bones.chest, `${name}UpperArm`, [side * 21, 30, 0]);
    add(upper, new THREE.CapsuleGeometry(7.6, 18, 4, 10), mat(COLORS.cloth), [side * 13, 0, 0], { rot: [0, 0, Math.PI / 2], outlineK: 1.08 });
    const lower = joint(upper, `${name}LowerArm`, [side * 27, 0, 0]);
    add(lower, new THREE.CapsuleGeometry(6.8, 16, 4, 10), mat(COLORS.cloth), [side * 11, 0, 0], { rot: [0, 0, Math.PI / 2], outlineK: 1.08 });
    const hand = joint(lower, `${name}Hand`, [side * 24, 0, 0]);
    // 3.19: a palm with fingers (VRM finger bone names) so he can count, present and pinch «wait»
    for (const f of Object.values(addHand(hand, side, { mesh: add, skin: mat(COLORS.skin) }))) bones[f.name] = f;
    bones[`${name}UpperArm`] = upper;
    bones[`${name}LowerArm`] = lower;
    bones[`${name}Hand`] = hand;
  }
  // legs under the dishdasha: only the ankles and sandals show
  for (const [name, side] of [['right', -1], ['left', 1]]) {
    const upper = joint(bones.hips, `${name}UpperLeg`, [side * 11, 0, 0]);
    add(upper, new THREE.CylinderGeometry(6, 6, 20, 10), mat(COLORS.clothShade), [0, -10, 0], { outline: false });
    const lower = joint(upper, `${name}LowerLeg`, [0, -20, 0]);
    add(lower, new THREE.CylinderGeometry(5, 4.5, 14, 10), mat(COLORS.skin), [0, -7, 0], { outlineK: 1.1 });
    add(lower, new THREE.BoxGeometry(13, 4, 22), mat(COLORS.sandal), [0, -15.5, 4], { outlineK: 1.08 });
    bones[`${name}UpperLeg`] = upper;
    bones[`${name}LowerLeg`] = lower;
  }

  // props in the hands. The cane is in his left hand (the screen's right, like the 2D drawing).
  const cane = joint(bones.leftHand, 'cane', [3, 0, 2]);
  add(cane, new THREE.CylinderGeometry(2.2, 2.2, 70, 8), mat(COLORS.wood), [31, 0, 0], { rot: [0, 0, Math.PI / 2] });
  add(cane, new THREE.TorusGeometry(7, 2.2, 6, 14, Math.PI), mat(COLORS.wood), [-4, 7, 0], { rot: [0, 0, Math.PI / 2] });
  const pen = joint(bones.rightHand, 'pen', [-6, 0, 6]);
  const penMat = new THREE.MeshToonMaterial({ color: 0x1d70b8, gradientMap });
  add(pen, new THREE.CylinderGeometry(1.6, 1.6, 22, 8), penMat, [0, 4, 0], { outline: false });
  pen.visible = false;
  const cup = joint(bones.rightHand, 'cup', [-6, 4, 6]);
  add(cup, new THREE.CylinderGeometry(5, 4, 9, 12), mat(COLORS.white), [0, 0, 0]);
  cup.visible = false;
  // bisht (Eid): a dark cloak over the dishdasha with a gold edge, open at the front
  const bishtProfile = [[34, -30], [31, 0], [28.5, 40], [26.5, 62], [20, 72]].map(([r, y]) => new THREE.Vector2(r, y));
  const bisht = new THREE.Group();
  add(bisht, new THREE.LatheGeometry(bishtProfile, 28, Math.PI * 0.62, Math.PI * 1.76), new THREE.MeshToonMaterial({ color: COLORS.bisht, gradientMap, side: THREE.DoubleSide }), [0, 0, 0], { outline: false });
  bisht.visible = false;
  bones.spine.add(bisht);

  return { root, bones, face, props: { cane, pen, penMat, cup, glasses, kumma, tassel, bisht }, headMesh };
}

// ------------------------------------------------------------------ VRM

/** Loads a VRM from bytes; returns { vrm, root } scaled to his 2D height, feet at y = 0. */
export async function loadVrm(bytes) {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await new Promise((resolve, reject) => loader.parse(bytes, '', resolve, reject));
  const vrm = gltf.userData.vrm;
  if (!vrm) throw new Error('not_vrm');
  VRMUtils.removeUnnecessaryVertices?.(gltf.scene);
  VRMUtils.combineSkeletons?.(gltf.scene);
  VRMUtils.rotateVRM0(vrm); // VRM 0.x faces -Z: turn it to face the camera like VRM 1.0
  vrm.scene.traverse((o) => { o.frustumCulled = false; });
  const root = new THREE.Group();
  const holder = new THREE.Group();
  holder.add(vrm.scene);
  root.add(holder);
  vrm.update(0);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const h = Math.max(1e-3, box.max.y - box.min.y);
  const k = 245 / h;
  holder.scale.setScalar(k);
  holder.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, 0);
  return { vrm, root, holder };
}

// ------------------------------------------------------------------ the character

/**
 * Builds the 3D character inside the stage element. Throws if WebGL is not available (the
 * caller then keeps the 2D one). options: { vrmBytes (ArrayBuffer|Uint8Array), onLost() }.
 * Returns the character API plus ready (a promise: resolves to 'builtin' or 'vrm'), dispose().
 */
export function createCharacter3d(container, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'khalfoun-3d';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'خلفون');
  canvas.style.width = `${CANVAS.w}px`;
  canvas.style.height = `${CANVAS.h}px`;
  canvas.style.left = `${-PAD.left}px`;
  canvas.style.top = `${-PAD.top}px`;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(CANVAS.w, CANVAS.h, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(VIEW.left, VIEW.right, VIEW.top, VIEW.bottom, 1, 2000);
  camera.position.set(0, 0, 900); // the frustum bounds are relative to the camera
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a48a, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-160, 320, 420);
  scene.add(sun);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(36, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1, 0.32, 1);
  scene.add(shadow);

  const fxCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const fxTextures = new Map();
  const glyphTexture = (glyph) => {
    if (!fxTextures.has(glyph)) {
      const c = document.createElement('canvas');
      c.width = 96; c.height = 96;
      const g = c.getContext('2d');
      g.font = '72px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(glyph, 48, 54);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      fxTextures.set(glyph, t);
    }
    return fxTextures.get(glyph);
  };
  void fxCanvas;
  const fxSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
  fxSprite.scale.set(46, 46, 1);
  fxSprite.visible = false;
  scene.add(fxSprite);
  const costumeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
  costumeSprite.scale.set(40, 40, 1);
  costumeSprite.visible = false;
  scene.add(costumeSprite);

  let body = buildKhalfounBody();
  let vrm = null;
  let current = body.root;
  scene.add(current);
  const holder = { offset: new THREE.Group() }; // for a VRM, bodyY moves the whole model
  // 3.19: gestures, pointing and gaze on top of the 2D animation's pose (renderer/gesture-body.js)
  let gestures = createGestureBody({ bone: (n) => body.bones[n] || null, root: current, cane: true });
  const lookTarget = new THREE.Object3D();
  scene.add(lookTarget);

  // state (the same as the 2D rig keeps)
  let clock = 0;
  let talk = 0;
  let talkSmooth = 0;
  let emotion = { emotion: 'calm', intensity: 1 };
  let costume = null;
  let facing = 1;
  let velocity = 0;
  let look = { x: 0, y: 0, until: 0 };
  let dart = { x: 0, y: 0, next: 0 };
  let blinkAt = 2;
  let blinkT = -1;
  let blinkDouble = false;
  let motionLevel = 'normal'; // 3.26: «الحركة» in settings
  let listening = false; // 3.26: the teacher is talking to him
  let pendingEmotion = null; // waits for open eyes
  let viseme = null;
  let visemeUntil = 0;
  const spring = { tassel: 0, tasselV: 0, kumma: 0, kummaV: 0, prevHead: 0 };
  const smoothed = Object.fromEntries(EXPRESSION_NAMES.map((n) => [n, 0]));
  // 5.7 «حي أكثر»: feelings ease in, peak and settle, and a reaction goes back to calm (core/feel-envelope.js)
  const feel = createFeel();
  const toneSmoothed = { happy: 0, angry: 0, sad: 0, relaxed: 0.3, surprised: 0 };
  const FEEL_CHANNELS = ['happy', 'angry', 'sad', 'relaxed', 'surprised'];
  const headLook = { x: 0, y: 0 }; // 5.7: the eyes go first, the head follows a moment later
  let lost = false;
  let sinceDraw = 0;
  let drawn = false;

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; options.onLost?.(); }, { once: true });

  const ready = (async () => {
    if (!options.vrmBytes) return 'builtin';
    try {
      const bytes = options.vrmBytes instanceof ArrayBuffer ? options.vrmBytes : options.vrmBytes.buffer.slice(options.vrmBytes.byteOffset, options.vrmBytes.byteOffset + options.vrmBytes.byteLength);
      const loaded = await loadVrm(bytes);
      scene.remove(current);
      vrm = loaded.vrm;
      holder.offset = loaded.holder;
      holder.base = loaded.holder.position.y;
      current = loaded.root;
      scene.add(current);
      if (vrm.lookAt) vrm.lookAt.target = lookTarget;
      gestures = createGestureBody({ bone: (n) => vrm.humanoid.getNormalizedBoneNode(n), root: current, ownsHipsY: true });
      gestures.setLevel(motionLevel);
      return 'vrm';
    } catch (err) {
      options.onVrmError?.(err);
      return 'builtin';
    }
  })();

  const tmpQ = new THREE.Quaternion();
  const tmpP = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  function setRot(node, r) { if (node) node.rotation.set(r.x, r.y, r.z); }

  function applyRig(rig) {
    current.position.set(rig.root.x, rig.root.y, 0);
    current.rotation.set(0, rig.root.rotY, rig.root.rotZ);
    const k = vrm ? 1 : BUILTIN_SCALE;
    current.scale.set(rig.root.sx * k, rig.root.sy * k, k * (rig.root.sx + rig.root.sy) / 2);
    shadow.position.set(rig.root.x, 0.5, 0);
    const s = Math.max(0.4, 1 + Math.min(0, -rig.root.y) / 160);
    shadow.scale.set(s, 0.32 * s, 1);
    if (vrm) {
      const h = vrm.humanoid;
      for (const [name, r] of Object.entries(rig.bones)) setRot(h.getNormalizedBoneNode(name), r);
      holder.offset.position.y = (holder.base || 0) + rig.hipsY;
      return;
    }
    const b = body.bones;
    for (const [name, r] of Object.entries(rig.bones)) setRot(b[name], r);
    b.hips.position.y = 38 + rig.hipsY;
    b.head.position.y = 7 + rig.headY;
  }

  function applyFace(w, pose, dt, tone = w) {
    if (vrm) {
      const em = vrm.expressionManager;
      if (em) for (const n of EXPRESSION_NAMES) em.setValue(n, w[n]);
      return;
    }
    const f = body.face;
    const open = clamp(w.aa * 1.0 + w.oh * 0.75 + w.ou * 0.45 + w.surprised * 0.35 + w.ih * 0.25 + w.ee * 0.2, 0, 1);
    const wide = 1 + w.ee * 0.45 + w.ih * 0.35 + w.happy * 0.25 - w.ou * 0.45 - w.oh * 0.2;
    f.mouthOpen.visible = open > 0.06;
    f.mouthOpen.scale.set(wide, 0.18 + open * 0.95, 0.35);
    f.tongue.visible = open > 0.35;
    f.smile.visible = !f.mouthOpen.visible;
    const curve = w.happy * 1 + w.relaxed * 0.4 - w.sad * 1.2 - w.angry * 0.5;
    f.smile.scale.set(0.55 + w.happy * 0.5, clamp(curve, -1, 1) * 0.75 + (curve >= 0 ? 0.15 : -0.15), 1);
    f.smile.rotation.z = curve >= 0 ? Math.PI : 0;
    // 5.7: brows, eyes and cheeks keep his feeling while the voice owns the mouth (tone = no talking taken off)
    const lid = clamp(Math.max(w.blink, tone.relaxed * 0.35, tone.happy * 0.55), 0, 1);
    const eyeY = (1 - lid * 0.9) * (1 + tone.surprised * 0.2);
    for (const e of f.eyes) e.scale.set(1 + tone.surprised * 0.12, eyeY, 1);
    for (const ir of f.irises) ir.visible = lid < 0.75;
    for (const b of f.brows) {
      const tilt = (tone.angry * 0.45 - tone.sad * 0.4) * -b.side;
      b.mesh.rotation.z = Math.PI / 2 + tilt;
      b.mesh.position.y = b.baseY + tone.surprised * 5 - tone.angry * 2 + tone.sad * 1;
    }
    for (const c of f.cheeks) c.material.opacity = clamp(0.22 + tone.happy * 0.45 + (emotion.emotion === 'shy' ? 0.4 : 0), 0, 0.85);
    body.props.glasses.visible = Boolean(pose.glasses);
    body.props.pen.visible = Boolean(pose.pen);
    body.props.cup.visible = Boolean(pose.cup);
    void dt;
  }

  function render(dt = 0, pose = {}, opts = {}) {
    if (lost) return;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    const p = pose || {};
    clock += dt;
    const step = Math.min(dt, 1 / 30);

    // blinking and little eye darts, like the 2D face
    // 3.26: blink rate, doubles and darts from his feeling and the motion setting (core/idle-profile.js)
    const prof = profileFor(emotion.emotion, { level: motionLevel, talking: talk > 0.05, listening });
    if (blinkT < 0 && clock >= blinkAt) { blinkT = 0; }
    let blink = 0;
    if (blinkT >= 0) {
      blinkT += dt;
      const lid = blinkLid(blinkT, blinkDouble);
      if (lid < 0) { blinkT = -1; const nb = nextBlink(prof); blinkAt = clock + nb.in; blinkDouble = nb.double; } else blink = lid;
    }
    if (pendingEmotion && canChangeFace(blink)) { emotion = pendingEmotion; feel.set(emotion); pendingEmotion = null; }
    const back = pendingEmotion ? null : feel.tick(dt, { talking: talk > 0.05, listening });
    if (back) emotion = back;
    if (clock >= dart.next) { const d = nextDart(prof, Math.random, { listening }); dart = { x: d.x, y: d.y * 0.55, next: clock + d.in }; }
    const following = clock < look.until;
    const lookX = following ? look.x : dart.x * 0.4;
    const lookY = following ? look.y : dart.y * 0.4;

    const moving = clamp(Math.abs(velocity) / 220, 0, 1);
    const hk = Math.min(1, dt * 7);
    headLook.x += (lookX - headLook.x) * hk;
    headLook.y += (lookY - headLook.y) * hk;
    const rig = poseToRig(p, { facing, moving, lookX: headLook.x, lookY: -headLook.y });

    // springs: the furakha swings with movement, the kumma lags behind the head
    const tasselTarget = rig.props.tassel - clamp(velocity * facing * 0.0014, -0.45, 0.45) + rig.root.rotZ * 0.6;
    spring.tasselV += ((tasselTarget - spring.tassel) * 90 - spring.tasselV * 7) * step;
    spring.tassel += spring.tasselV * step;
    const headZ = rig.bones.head.z;
    const headVel = dt > 0 ? (headZ - spring.prevHead) / dt : 0;
    spring.prevHead = headZ;
    spring.kummaV += ((clamp(-headVel * 0.03, -0.18, 0.18) - spring.kumma) * 140 - spring.kummaV * 11) * step;
    spring.kumma += spring.kummaV * step;

    applyRig(rig);
    const gx = gestures.apply(dt, { talk, free: opts?.free !== false });
    if (motion) applyMotion(dt); // 5.0 a motion-captured clip over the pose and the gestures
    fadeMotionFx(); // 5.1 the ink and the things he put down fade a little after the clip
    if (!vrm) {
      body.props.tassel.rotation.set(0.12, 0, clamp(spring.tassel, -0.7, 0.7));
      body.props.kumma.position.y = 62 + rig.props.kummaY;
      body.props.kumma.rotation.set(0, 0, rig.props.kummaRot + spring.kumma);
      // the cane hangs straight down from his hand like a real walking stick (only the
      // animation's own cane angle and his whole-body tilt turn it)
      current.updateMatrixWorld(true);
      if (gx.cane) tmpQ.setFromUnitVectors(X_AXIS, gx.cane); // pointing with the cane like a teacher's stick
      else tmpQ.setFromEuler(tmpE.set(0, rig.root.rotY, rig.root.rotZ - Math.PI / 2 + rig.props.cane));
      body.props.cane.parent.getWorldQuaternion(tmpP);
      body.props.cane.quaternion.copy(tmpP.invert().multiply(tmpQ));
      const ex = gx.look.active ? gx.look.x : lookX;
      const ey = gx.look.active ? gx.look.y : lookY;
      for (const [i, ir] of body.face.irises.entries()) ir.position.set(clamp(ex * 2.6, -2.6, 2.6) + (i ? -0.2 : 0.2), clamp(-ey * 2.2, -2.2, 2.2), 0);
    } else if (gx.look.active) {
      lookTarget.position.copy(gx.look.world);
    } else {
      lookTarget.position.set(rig.root.x + lookX * 300, 200 - lookY * 200, 600);
    }

    // face: emotion + the voice's loudness (or visemes, when the voice reports them)
    talkSmooth = lerp(talkSmooth, talk, Math.min(1, dt * 22));
    const useViseme = viseme && clock < visemeUntil ? viseme : null;
    const m = feel.mix();
    const weightsOf = (em) => expressionWeights({ emotion: em, talk: talkSmooth, blink, pose: p, t: clock, viseme: useViseme });
    const target = weightsOf(m.cur);
    const tone = emotionTone(m.cur);
    if (m.prev) {
      const old = weightsOf(m.prev);
      for (const n of EXPRESSION_NAMES) target[n] = old[n] + (target[n] - old[n]) * m.f;
      const oldTone = emotionTone(m.prev);
      for (const n of FEEL_CHANNELS) tone[n] = oldTone[n] + (tone[n] - oldTone[n]) * m.f;
    }
    for (const n of FEEL_CHANNELS) { target[n] = clamp(target[n] * m.gain, 0, 1); tone[n] = clamp(tone[n] * m.gain, 0, 1); }
    if (gx.face) for (const [n, w] of Object.entries(gx.face)) if (n in target) target[n] = clamp(Math.max(target[n], w), 0, 1); // the gesture's face
    const a = Math.min(1, dt * 14);
    for (const n of EXPRESSION_NAMES) smoothed[n] = n === 'blink' ? target[n] : lerp(smoothed[n], target[n], a);
    for (const n of FEEL_CHANNELS) toneSmoothed[n] = lerp(toneSmoothed[n], tone[n], a);
    applyFace(smoothed, p, dt, toneSmoothed);

    // a floating symbol for the emotion's effect (zzz, ?, !, sparkles...)
    const fxName = p.fx || (p.eyeMode === 'spiral' ? 'dizzy' : null) || EMOTION_FX[emotion.emotion];
    const glyph = FX_GLYPH[fxName];
    fxSprite.visible = Boolean(glyph);
    if (glyph) {
      fxSprite.material.map = glyphTexture(glyph);
      fxSprite.material.needsUpdate = true;
      fxSprite.position.set(rig.root.x + 58, rig.root.y + 262 + Math.sin(clock * 3) * 4 + (fxName === 'zzz' || fxName === 'notes' || fxName === 'hearts' ? (clock * 10) % 14 : 0), 50);
      fxSprite.material.opacity = 0.8 + 0.2 * Math.sin(clock * 6);
    }
    const cg = COSTUME_GLYPH[costume];
    costumeSprite.visible = Boolean(cg) && !p.pen && !p.cup;
    if (costumeSprite.visible) {
      costumeSprite.material.map = glyphTexture(cg);
      costumeSprite.position.set(rig.root.x + 60, rig.root.y + 120, 60);
    }

    if (vrm) vrm.update(dt);
    // at most ~30 drawings a second: smooth for a character, half the work of 60
    sinceDraw += dt;
    if (sinceDraw < 1 / 31 && drawn) return;
    sinceDraw = 0;
    drawn = true;
    renderer.render(scene, camera);
  }

  function setEmotion(snap) {
    if (!snap || typeof snap.emotion !== 'string') return;
    const next = { emotion: snap.emotion, intensity: Number(snap.intensity) || 1 };
    if (blinkT >= 0) pendingEmotion = next; else { emotion = next; feel.set(next); pendingEmotion = null; }
  }
  function lookAt(x, y, holdSec = 1.2) { look = { x: clamp(Number(x) || 0, -1, 1), y: clamp(Number(y) || 0, -1, 1), until: clock + holdSec }; }
  function setFacing(dir) { facing = dir < 0 ? -1 : 1; }
  function setVelocity(vx) { velocity = Number.isFinite(vx) ? vx : 0; }
  function setCostume(name) {
    costume = ['flag', 'bisht', 'lantern'].includes(name) ? name : null;
    if (!vrm) body.props.bisht.visible = costume === 'bisht';
  }
  let penHex = '#1f5fbf';
  function setPenColor(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(String(hex))) return;
    penHex = hex;
    if (body?.props?.penMat) body.props.penMat.color.set(hex);
  }
  // 5.0 «آلاف الحركات»: a whole-body clip from the motion library (core/mocap.js world rotations),
  // blended in and out over a third of a second, on the VRM body or the built-in one (same bone names).
  let motion = null;
  const boneNode = (n) => (vrm ? vrm.humanoid.getNormalizedBoneNode(n) : body?.bones[n]) || null;
  const motionQ = new THREE.Quaternion();
  function playMotion(clip, { loop = false, speed = 1 } = {}) {
    if (!clip?.rot || !(clip.frames > 1) || !(clip.fps > 0)) return false;
    // 5.1: a teaching clip is written for a human body; the built-in cartoon body gets its own version
    if (clip.teach && !vrm && clip.body !== 'cartoon') clip = teachClip(clip.id, { body: 'cartoon' }) || clip;
    motion = { clip, t: 0, loop: Boolean(loop), speed: clamp(Number(speed) || 1, 0.25, 3), w: motion?.w || 0, ending: false };
    startMotionFx(clip);
    return true;
  }
  // 5.1 «حركات الشرح»: what a teaching clip adds: the body walking out and back (root, metres),
  // the hand shapes, things in his hand (marker, ball, box, card) and the ink the pen leaves.
  const MOTION_UNITS = 145; // scene units per metre (core/teach-motions.js UNITS_PER_METRE)
  const fx = { props: [], trails: [], fadeAt: Infinity, group: new THREE.Group() };
  scene.add(fx.group);
  const tmpV1 = new THREE.Vector3();
  const tmpV2b = new THREE.Vector3();
  const Y_UP = new THREE.Vector3(0, 1, 0);
  function sampleRoot(clip, t, loop) {
    const r = clip.root; if (!Array.isArray(r) || r.length < 6) return null;
    const n = Math.floor(r.length / 3); const dur = (n - 1) / clip.fps;
    const tt = loop && dur > 0 ? ((t % dur) + dur) % dur : clamp(t, 0, dur);
    const x = tt * clip.fps; const i = Math.min(n - 1, Math.floor(x)); const j = Math.min(n - 1, i + 1); const u = x - i;
    return [0, 1, 2].map((k) => r[i * 3 + k] + (r[j * 3 + k] - r[i * 3 + k]) * u);
  }
  /** Where his fingertips are now (scene units). */
  function tipOf(key, out = new THREE.Vector3()) {
    const hand = boneNode(key === 'R' ? 'rightHand' : 'leftHand');
    const fore = boneNode(key === 'R' ? 'rightLowerArm' : 'leftLowerArm');
    if (!hand || !fore) return null;
    hand.getWorldPosition(out); fore.getWorldPosition(tmpV1);
    return out.add(tmpV2b.copy(out).sub(tmpV1).multiplyScalar(0.36));
  }
  function propMesh(kind) {
    const mat = (c) => new THREE.MeshToonMaterial({ color: c });
    if (kind === 'ball') return new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), mat(0xe2522f));
    if (kind === 'box') return new THREE.Mesh(new THREE.BoxGeometry(26, 26, 26), mat(0xc68a46));
    if (kind === 'card') return new THREE.Mesh(new THREE.BoxGeometry(30, 21, 1.2), mat(0xfff3b0));
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 17, 8), mat(kind === 'chalk' ? 0xf4f4f4 : new THREE.Color(penHex).getHex()));
    m.userData.pen = true;
    return m;
  }
  function clearFx() {
    for (const o of [...fx.group.children]) { fx.group.remove(o); o.geometry?.dispose(); o.material?.dispose(); }
    fx.props = []; fx.trails = []; fx.fadeAt = Infinity; fx.leftBusy = false;
    if (body?.props?.cane) body.props.cane.visible = true;
    gestures.handShape?.('R', null); gestures.handShape?.('L', null);
  }
  /** Poses him at time t for a moment to find where a hand will be (a prop waits there until he picks it up). */
  function tipAt(clip, t, key) {
    const world = {};
    for (const b of clip.bones) { const q = sampleWorld(clip, b, t); if (q) world[b] = q; }
    const flip = Boolean(vrm) && String(vrm.meta?.metaVersion) === '0';
    const saved = [];
    for (const [b, q] of Object.entries(localsOf(world, (n) => Boolean(boneNode(n))))) {
      const node = boneNode(b); saved.push([node, node.quaternion.clone()]);
      node.quaternion.set(flip ? -q[0] : q[0], q[1], flip ? -q[2] : q[2], q[3]);
    }
    const pos = current.position.clone();
    const r = sampleRoot(clip, t, false); if (r) current.position.add(tmpV1.set(r[0], r[1], r[2]).multiplyScalar(MOTION_UNITS));
    current.updateMatrixWorld(true);
    const out = tipOf(key, new THREE.Vector3());
    for (const [node, q] of saved) node.quaternion.copy(q);
    current.position.copy(pos); current.updateMatrixWorld(true);
    return out;
  }
  /** True when a clip moves his left arm (the cane hand): the cane is put away meanwhile. */
  function leftArmMoves(clip) {
    const a = clip.rot?.leftLowerArm; if (!a) return false;
    for (let f = 5; f < clip.frames; f += 5) {
      const d = Math.abs(a[0] * a[f * 4] + a[1] * a[f * 4 + 1] + a[2] * a[f * 4 + 2] + a[3] * a[f * 4 + 3]);
      if (d < 0.97) return true; // more than about 28 degrees from where it started
    }
    return false;
  }
  function startMotionFx(clip) {
    clearFx();
    fx.leftBusy = Boolean(clip.teach) && leftArmMoves(clip);
    for (const spec of Array.isArray(clip.props) ? clip.props.slice(0, 6) : []) {
      const mesh = propMesh(spec.kind); mesh.visible = false; fx.group.add(mesh);
      const waitAt = spec.grab > (spec.show || 0) + 0.05 ? tipAt(clip, spec.grab, spec.hand) : null;
      fx.props.push({ spec, mesh, waitAt, placed: false });
    }
    for (const tr of Array.isArray(clip.trail) ? clip.trail.slice(0, 80) : []) fx.trails.push({ spec: tr, mesh: null, n: 0, last: null });
  }
  const DOT = new THREE.CircleGeometry(2.1, 10);
  function inkAt(trail, p) {
    if (!trail.mesh) {
      trail.mesh = new THREE.InstancedMesh(DOT, new THREE.MeshBasicMaterial({ color: new THREE.Color(trail.spec.color === 'chalk' ? penHex : trail.spec.color || penHex), transparent: true, depthTest: false }), 900);
      trail.mesh.count = 0; trail.mesh.renderOrder = 5; fx.group.add(trail.mesh);
    }
    const m = new THREE.Matrix4();
    const from = trail.last || p.clone();
    const steps = Math.min(40, Math.max(1, Math.ceil(from.distanceTo(p) / 1.2)));
    for (let i = 1; i <= steps && trail.n < 900; i += 1) {
      tmpV1.copy(from).lerp(p, i / steps);
      trail.mesh.setMatrixAt(trail.n, m.makeTranslation(tmpV1.x, tmpV1.y, tmpV1.z + 30));
      trail.n += 1;
    }
    trail.mesh.count = trail.n; trail.mesh.instanceMatrix.needsUpdate = true;
    trail.last = p.clone();
  }
  function updateMotionFx(m) {
    const t = m.t;
    current.updateMatrixWorld(true);
    for (const key of ['R', 'L']) {
      const seg = (m.clip.hands || []).find((h) => h.hand === key && t >= h.from && t < h.to);
      gestures.handShape?.(key, m.w > 0.4 && !m.ending && seg ? seg.shape : null);
    }
    for (const pr of fx.props) {
      const s = pr.spec;
      const shown = t >= (s.show || 0) && t < (s.hide ?? Infinity) && !m.ending;
      pr.mesh.visible = shown || (pr.placed && t < (s.hide ?? Infinity) + 0.1);
      if (!pr.mesh.visible) continue;
      const held = t >= (s.grab ?? 0) && (s.release == null || t < s.release);
      if (held) {
        const tip = tipOf(s.hand, tmpV1); if (!tip) continue;
        if (pr.mesh.userData.pen) { pr.mesh.position.copy(tip); pr.mesh.quaternion.setFromUnitVectors(Y_UP, tmpV2b.set(0.15, 0.35, 1).normalize()); } else { pr.mesh.position.copy(tip).add(tmpV2b.set(0, 0, 6)); }
        pr.placed = false;
      } else if (s.release != null && t >= s.release) {
        pr.placed = true; // stays where he put it
      } else if (pr.waitAt) pr.mesh.position.copy(pr.waitAt);
    }
    for (const tr of fx.trails) {
      if (t < tr.spec.from || t > tr.spec.to + 1 / 30) continue;
      const hand = tr.spec.hand === 'L' ? 'L' : 'R';
      const tip = tipOf(hand, new THREE.Vector3());
      if (tip) inkAt(tr, tip);
    }
  }
  function fadeMotionFx() {
    if (!fx.group.children.length || clock < fx.fadeAt) return;
    const a = clamp(1 - (clock - fx.fadeAt) / 1.2, 0, 1);
    for (const o of fx.group.children) { if (o.material) { o.material.transparent = true; o.material.opacity = a; } }
    if (a <= 0) clearFx();
  }
  function stopMotion() { if (motion) motion.ending = true; }
  function applyMotion(dt) {
    const m = motion;
    m.t += dt * m.speed;
    if (!m.loop && m.t >= (m.clip.frames - 1) / m.clip.fps) m.ending = true;
    m.w = clamp(m.w + (m.ending ? -dt : dt) / 0.33, 0, 1);
    if (m.ending && m.w <= 0) { motion = null; gestures.handShape?.('R', null); gestures.handShape?.('L', null); fx.fadeAt = clock + 2.5; if (body?.props?.cane) body.props.cane.visible = true; return; }
    const r = sampleRoot(m.clip, m.t, m.loop);
    if (r) {
      // out and back: the clip's root (metres) turned with him and eased in and out like the rest
      const k = m.w * m.w * (3 - 2 * m.w) * MOTION_UNITS;
      const a = current.rotation.y; const c = Math.cos(a); const sn = Math.sin(a);
      current.position.x += (r[0] * c + r[2] * sn) * k; current.position.y += r[1] * k; current.position.z += (-r[0] * sn + r[2] * c) * k;
      shadow.position.x = current.position.x;
    }
    const world = {};
    for (const b of m.clip.bones) { const q = sampleWorld(m.clip, b, m.t, { loop: m.loop }); if (q) world[b] = q; }
    const flip = Boolean(vrm) && String(vrm.meta?.metaVersion) === '0'; // VRM 0.x is turned to face us: x and z swap sign
    const k = m.w * m.w * (3 - 2 * m.w);
    for (const [b, q] of Object.entries(localsOf(world, (n) => Boolean(boneNode(n))))) {
      const node = boneNode(b);
      motionQ.set(flip ? -q[0] : q[0], q[1], flip ? -q[2] : q[2], q[3]);
      node.quaternion.slerp(motionQ, k);
    }
    if (m.clip.teach) {
      if (body?.props?.cane) body.props.cane.visible = !(fx.leftBusy && m.w > 0.3);
      updateMotionFx(m);
    }
  }
  /** 3.19: a gesture from core/gestures.js by name (false if unknown). */
  function gesture(name) { return gestures.play(name); }
  /** 3.19: a screen point (CSS px) as a point in front of him in the 3D view. */
  function screenPoint(x, y) {
    const r = canvas.getBoundingClientRect();
    return new THREE.Vector3(...screenToWorld(x, y, r, VIEW, 40));
  }
  /** 3.19: points at a screen point (open right hand, or the cane on his left side), looks at it, then back to the class. */
  function pointAt(x, y, { hold = 1.6, hand = null } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return gestures.pointAt(screenPoint(x, y), { hold, hand });
  }
  /** 3.19: turns his head and eyes to a screen point for a while. */
  function lookAtPoint(x, y, { hold = 1.5 } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    gestures.lookAtWorld(screenPoint(x, y), hold);
  }

  /** Where one hand is on the screen (CSS px): for checks and for placing things in his hand. */
  function handPoint(key = 'R') {
    const name = key === 'L' ? 'leftHand' : 'rightHand';
    const node = vrm ? vrm.humanoid.getNormalizedBoneNode(name) : body?.bones[name];
    if (!node) return null;
    current.updateMatrixWorld(true);
    const v = node.getWorldPosition(new THREE.Vector3()).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  /** A voice that reports visemes (e.g. Azure) can drive the mouth directly for a moment. */
  function setViseme(weights, holdSec = 0.25) { viseme = weights || null; visemeUntil = clock + holdSec; }

  function dispose() {
    lost = true;
    renderer.dispose();
    canvas.remove();
    for (const t of fxTextures.values()) t.dispose();
    body = null;
  }

  return {
    el: canvas,
    kind: '3d',
    ready,
    setTalk: (v) => { talk = clamp(Number(v) || 0, 0, 1); },
    setMotionLevel: (l) => { motionLevel = ['light', 'normal', 'lively'].includes(l) ? l : 'normal'; gestures.setLevel?.(motionLevel); },
    setListening: (on) => { listening = Boolean(on); },
    setViseme, setEmotion, lookAt, setFacing, setVelocity, setCostume, setPenColor, render, dispose,
    gesture, pointAt, lookAtPoint, handPoint,
    playMotion, stopMotion,
    get moving() { return Boolean(motion); },
    get gesturing() { return gestures.playing; },
    get pointing() { return gestures.pointing; },
    get emotion() { return emotion; },
    get costume() { return costume; },
    get body() { return vrm ? 'vrm' : 'builtin'; },
  };
}

/** Effects the 2D face shows on its own for some emotions. */
const EMOTION_FX = { excited: 'sparkles', amazed: 'exclaim', confused: 'question', grateful: 'hearts', sleepy: 'zzz', scared: 'sweat' };

/** A GPU renderer name that means the drawing is done by the processor (no graphics card). */
export const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;

/**
 * True when this page can draw 3D on a real graphics chip (checked once, before building).
 * Software WebGL (no driver, a remote session, a test machine) would take the processor away
 * from listening and speaking, so he stays 2D there.
 */
export function webglAvailable({ allowSoftware = false } = {}) {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || '') : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return allowSoftware || !SOFTWARE_GL.test(name);
  } catch { return false; }
}
