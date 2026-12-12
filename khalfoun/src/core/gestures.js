// Khalfoun's gesture library (3.19): meaningful, culturally correct teaching gestures as small
// procedural clips, and a player that crossfades between them.
//
// A clip is written the way a person thinks about a gesture: where each hand goes (relative to
// its shoulder, in arm lengths: out to his side, up, forward), which way the palm faces, the
// hand shape (finger curls), and how the spine, head and face move. The renderer
// (renderer/gesture-body.js) turns the hand positions into bone rotations with the two-bone IK
// in core/arm-ik.js, so one clip fits the built-in body and any VRM. bakeTracks() samples a clip
// into per-bone quaternion tracks: the same data a VRMA (VRMC_vrm_animation) file holds.
//
// Gulf etiquette (Cultural Atlas, reviewed against the research notes): never an index finger
// pointed at people (pointing is an open hand, palm up and sideways, or the cane as a stick);
// the right hand leads; «wait» is the fingertips pinched together; a welcome is the right hand
// on the heart with a small nod, then open palms. Counting raises fingers toward the ceiling,
// palm to the class, starting with the index (never aimed at anyone). Research also says a
// cartoon agent's constant motion adds load: clips are short and come back to rest.
//
// Pure: no DOM, no three.js. Unit-tested in Node.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (u) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
const S = Math.sin;
const lerp = (a, b, t) => a + (b - a) * t;
const lerpArr = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/**
 * Finger curls 0 (straight) .. 1 (closed): [thumb, index, middle, ring, little], then the splay
 * (+ fingers fan out, - fingertips gather, like the «wait» pinch).
 */
export const HAND_SHAPES = {
  relaxed: [0.25, 0.22, 0.3, 0.36, 0.42, 0.2],
  open: [0.05, 0, 0, 0.02, 0.05, 0], // fingers together, flat: presenting, pointing with the hand
  spread: [0, 0, 0, 0, 0, 1.4],
  grip: [0.7, 0.85, 0.9, 0.92, 0.95, 0], // around the cane
  fist: [0.8, 1, 1, 1, 1, 0],
  count_1: [0.85, 0, 1, 1, 1, 0],
  count_2: [0.85, 0, 0, 1, 1, 1.6],
  count_3: [0.85, 0, 0, 0, 1, 1.6],
  count_4: [0.85, 0, 0, 0, 0, 1.4],
  count_5: [0, 0, 0, 0, 0, 1.4],
  pinch: [1, 0.42, 0.38, 0.42, 0.5, -1.4], // the Gulf «wait / اصبر»: fingertips together
  chalk: [0.55, 0.45, 0.5, 0.95, 1, -0.4], // holding chalk to write in the air
  think: [0.55, 0.35, 0.8, 0.88, 0.92, 0],
};

const REST = { w: 0 };
const arm = (at, palm, shape = 'open', flex = 0, aim = null) => ({ w: 1, at, palm, shape, flex, aim });

// Each clip: dur (s), R / L arm keys [[t, pose]], body keys [[t, {spine, head, hips, face}]],
// optional wiggle(t) adding small motion, look ('class' | 'hand' | 'up' | 'down' | 'R' | 'L'),
// fallback (the 2D animation for the flat body), ar (what the teacher sees in lists).
// spine/head: [x = lean or nod down, y = turn toward his left (screen right), z = tilt].
const CLIPS = {
  present: {
    ar: 'يقدّم بكفه المفتوح', dur: 2.0, fallback: 'present', look: 'R',
    R: [[0, REST], [0.4, arm([0.62, -0.42, 0.5], [0.35, 1, 0.3], 'open', -0.25)], [1.55, arm([0.66, -0.4, 0.52], [0.35, 1, 0.3], 'open', -0.25)], [2.0, REST]],
    body: [[0, {}], [0.4, { spine: [0.02, -0.12, 0], head: [0.04, -0.2, 0.05], face: { happy: 0.35 } }], [1.55, { spine: [0.02, -0.1, 0], head: [0.02, -0.08, 0.04], face: { happy: 0.35 } }], [2.0, {}]],
  },
  point: {
    ar: 'يأشر بيده المفتوحة', dur: 2.0, fallback: 'point_left', look: 'R',
    R: [[0, REST], [0.35, arm([0.9, 0.08, 0.42], [0.1, 0.75, 0.6], 'open', -0.1)], [1.6, arm([0.9, 0.08, 0.42], [0.1, 0.75, 0.6], 'open', -0.1)], [2.0, REST]],
    body: [[0, {}], [0.35, { spine: [0, -0.1, 0], head: [-0.02, -0.35, 0], face: { happy: 0.2 } }], [1.6, { spine: [0, -0.1, 0], head: [-0.02, -0.3, 0] }], [2.0, {}]],
  },
  this_big: {
    ar: 'يوري «كبير كذا» بيديه', dur: 1.9, fallback: 'measure', look: 'class',
    R: [[0, REST], [0.35, arm([0.45, -0.3, 0.7], [-1, 0.1, 0.1], 'open')], [0.75, arm([0.85, -0.25, 0.5], [-1, 0.1, 0.1], 'open')], [1.5, arm([0.88, -0.25, 0.5], [-1, 0.1, 0.1], 'open')], [1.9, REST]],
    L: [[0, REST], [0.35, arm([0.45, -0.3, 0.7], [-1, 0.1, 0.1], 'open')], [0.75, arm([0.85, -0.25, 0.5], [-1, 0.1, 0.1], 'open')], [1.5, arm([0.88, -0.25, 0.5], [-1, 0.1, 0.1], 'open')], [1.9, REST]],
    body: [[0, {}], [0.75, { spine: [-0.03, 0, 0], head: [-0.05, 0, 0], face: { surprised: 0.45, happy: 0.35 } }], [1.5, { face: { surprised: 0.3, happy: 0.35 } }], [1.9, {}]],
  },
  think: {
    ar: 'يفكر ويده على حنكه', dur: 2.6, fallback: 'think', look: 'up',
    R: [[0, REST], [0.45, arm([-0.38, 0.32, 0.62], [-0.3, 0.2, -1], 'think', 0.3)], [2.2, arm([-0.38, 0.32, 0.62], [-0.3, 0.2, -1], 'think', 0.3)], [2.6, REST]],
    body: [[0, {}], [0.45, { head: [-0.1, 0.12, 0.12], spine: [0, 0.04, -0.03], face: { angry: 0.14, relaxed: 0.2 } }], [2.2, { head: [-0.12, 0.16, 0.14], face: { angry: 0.14, relaxed: 0.2 } }], [2.6, {}]],
    wiggle: (t) => ({ head: [0, S(t * 2.1) * 0.03, 0] }),
  },
  welcome: {
    ar: 'يرحّب: يده على قلبه وبعدين يفتح يديه', dur: 2.6, fallback: 'omani_greet', look: 'class',
    R: [[0, REST], [0.35, arm([-0.55, -0.3, 0.5], [-0.2, 0, -1], 'open', 0.1)], [1.0, arm([-0.55, -0.3, 0.5], [-0.2, 0, -1], 'open', 0.1)], [1.45, arm([0.7, -0.42, 0.5], [0.2, 1, 0.5], 'open', -0.2)], [2.2, arm([0.72, -0.42, 0.5], [0.2, 1, 0.5], 'open', -0.2)], [2.6, REST]],
    L: [[0, REST], [1.0, REST], [1.45, arm([0.7, -0.42, 0.5], [0.2, 1, 0.5], 'open', -0.2)], [2.2, arm([0.72, -0.42, 0.5], [0.2, 1, 0.5], 'open', -0.2)], [2.6, REST]],
    body: [[0, {}], [0.35, { face: { happy: 0.6 } }], [0.7, { spine: [0.08, 0, 0], head: [0.2, 0, 0], face: { happy: 0.75, relaxed: 0.2 } }], [1.0, { spine: [0.04, 0, 0], head: [0.06, 0, 0], face: { happy: 0.75 } }], [1.45, { head: [-0.03, 0, 0], face: { happy: 0.85 } }], [2.6, {}]],
  },
  wait: {
    ar: 'اصبر شوي (أطراف الأصابع مضمومة)', dur: 2.0, fallback: 'calm', look: 'class',
    R: [[0, REST], [0.35, arm([0.36, -0.22, 0.66], [-0.2, 0.2, -1], 'pinch', -0.35, [0.05, 1, 0.25])], [1.6, arm([0.36, -0.22, 0.66], [-0.2, 0.2, -1], 'pinch', -0.35, [0.05, 1, 0.25])], [2.0, REST]],
    body: [[0, {}], [0.35, { head: [0.05, 0, -0.06], face: { relaxed: 0.3, happy: 0.2 } }], [1.6, { head: [0.05, 0, -0.06], face: { relaxed: 0.3, happy: 0.2 } }], [2.0, {}]],
    // the hand moves gently up and down: «لحظة، لحظة»
    wiggle: (t) => (t > 0.4 && t < 1.6 ? { R: [0, Math.abs(S((t - 0.4) * 7.5)) * 0.08, 0] } : {}),
  },
  nod: {
    ar: 'يهز راسه «ايه»', dur: 1.0, fallback: 'nod', look: 'class',
    body: [[0, {}], [0.2, { face: { happy: 0.3 } }], [0.8, { face: { happy: 0.3 } }], [1.0, {}]],
    wiggle: (t) => ({ head: [Math.max(0, S(t * Math.PI * 2.2)) * 0.2 * (1 - t), 0, 0] }),
  },
  shake: {
    ar: 'يهز راسه «لا»', dur: 1.2, fallback: 'head_shake', look: 'class',
    body: [[0, {}], [0.2, { face: { sad: 0.15, relaxed: 0.15 } }], [1.0, { face: { sad: 0.15 } }], [1.2, {}]],
    wiggle: (t) => ({ head: [0, S(t * Math.PI * 4.2) * 0.26 * (1 - t / 1.2), 0] }),
  },
  listen: {
    ar: 'يميل يتسمّع', dur: 2.4, fallback: 'listen_hard', look: 'class',
    body: [[0, {}], [0.45, { spine: [0.12, 0.05, 0.04], head: [0.06, 0.08, 0.16], face: { relaxed: 0.2, surprised: 0.12 } }], [2.0, { spine: [0.12, 0.05, 0.04], head: [0.06, 0.08, 0.18], face: { relaxed: 0.2, surprised: 0.12 } }], [2.4, {}]],
  },
  celebrate: {
    ar: 'يحتفل ويديه فوق', dur: 1.8, fallback: 'celebrate', look: 'class',
    R: [[0, REST], [0.3, arm([0.5, 0.82, 0.22], [0, 0, 1], 'spread', -0.2, [0.3, 1, 0])], [1.4, arm([0.5, 0.82, 0.22], [0, 0, 1], 'spread', -0.2, [0.3, 1, 0])], [1.8, REST]],
    L: [[0, REST], [0.3, arm([0.5, 0.82, 0.22], [0, 0, 1], 'grip', -0.2)], [1.4, arm([0.5, 0.82, 0.22], [0, 0, 1], 'grip', -0.2)], [1.8, REST]],
    body: [[0, {}], [0.3, { head: [-0.12, 0, 0], face: { happy: 1 } }], [1.4, { head: [-0.08, 0, 0], face: { happy: 1 } }], [1.8, {}]],
    wiggle: (t) => (t > 0.3 && t < 1.4 ? { R: [0, S(t * 16) * 0.05, 0], L: [0, -S(t * 16) * 0.05, 0], hips: [0, Math.abs(S(t * 8)) * 3, 0] } : {}),
  },
  shrug: {
    ar: 'يرفع كتوفه «ما أدري»', dur: 1.8, fallback: 'shrug', look: 'class',
    R: [[0, REST], [0.35, arm([0.55, -0.55, 0.48], [0.1, 1, 0.1], 'open', -0.3)], [1.4, arm([0.55, -0.55, 0.48], [0.1, 1, 0.1], 'open', -0.3)], [1.8, REST]],
    L: [[0, REST], [0.35, arm([0.55, -0.55, 0.48], [0.1, 1, 0.1], 'grip', -0.3)], [1.4, arm([0.55, -0.55, 0.48], [0.1, 1, 0.1], 'grip', -0.3)], [1.8, REST]],
    body: [[0, {}], [0.35, { head: [0, 0, 0.16], hips: [0, 2, 0], face: { surprised: 0.3, sad: 0.15 } }], [1.4, { head: [0, 0, 0.14], hips: [0, 2, 0], face: { surprised: 0.25, sad: 0.15 } }], [1.8, {}]],
  },
  sweep: {
    ar: 'يشرح للصف كله بيده', dur: 2.2, fallback: 'explain_hands', look: 'hand',
    R: [[0, REST], [0.3, arm([-0.1, -0.22, 0.78], [0, 0.55, 0.8], 'open', -0.15)], [1.5, arm([0.85, -0.18, 0.48], [0.2, 0.55, 0.8], 'open', -0.15)], [1.8, arm([0.86, -0.2, 0.46], [0.2, 0.55, 0.8], 'open', -0.15)], [2.2, REST]],
    body: [[0, {}], [0.3, { spine: [0, 0.1, 0], head: [0, 0.25, 0], face: { happy: 0.4 } }], [1.5, { spine: [0, -0.12, 0], head: [0, -0.3, 0], face: { happy: 0.4 } }], [2.2, {}]],
  },
  write_air: {
    ar: 'يكتب في الهوا', dur: 2.4, fallback: 'write', look: 'hand',
    R: [[0, REST], [0.3, arm([0.3, -0.05, 0.72], [0, -0.3, 1], 'chalk', 0.15)], [2.0, arm([0.3, -0.05, 0.72], [0, -0.3, 1], 'chalk', 0.15)], [2.4, REST]],
    body: [[0, {}], [0.3, { head: [0.05, -0.1, 0], face: { angry: 0.1 } }], [2.0, { head: [0.05, -0.1, 0], face: { angry: 0.1 } }], [2.4, {}]],
    // small letters from right to left, like Arabic handwriting
    wiggle: (t) => (t > 0.3 && t < 2.0 ? { R: [(t - 0.3) * 0.22 - 0.18, S(t * 13) * 0.05 + S(t * 5.3) * 0.03, 0] } : {}),
  },
  open_palms: {
    ar: 'يفتح كفوفه يسأل', dur: 1.6, fallback: 'explain_hands', look: 'class',
    R: [[0, REST], [0.35, arm([0.5, -0.5, 0.55], [0.15, 1, 0.2], 'open', -0.25)], [1.25, arm([0.52, -0.48, 0.55], [0.15, 1, 0.2], 'open', -0.25)], [1.6, REST]],
    L: [[0, REST], [0.35, arm([0.5, -0.5, 0.55], [0.15, 1, 0.2], 'grip', -0.25)], [1.25, arm([0.52, -0.48, 0.55], [0.15, 1, 0.2], 'grip', -0.25)], [1.6, REST]],
    body: [[0, {}], [0.35, { head: [-0.03, 0, 0.12], face: { surprised: 0.25, happy: 0.2 } }], [1.25, { head: [-0.03, 0, 0.12], face: { surprised: 0.2, happy: 0.2 } }], [1.6, {}]],
  },
  contrast: {
    ar: 'يقارن: هذا من جهة، وهذا من جهة', dur: 2.4, fallback: 'explain_hands', look: 'hand',
    R: [[0, REST], [0.35, arm([0.6, -0.42, 0.5], [0.2, 1, 0.3], 'open', -0.25)], [1.0, arm([0.62, -0.42, 0.5], [0.2, 1, 0.3], 'open', -0.25)], [1.3, arm([0.4, -0.55, 0.45], [0.2, 1, 0.3], 'relaxed')], [2.0, arm([0.4, -0.55, 0.45], [0.2, 1, 0.3], 'relaxed')], [2.4, REST]],
    L: [[0, REST], [0.9, REST], [1.3, arm([0.6, -0.42, 0.5], [0.2, 1, 0.3], 'grip', -0.25)], [2.0, arm([0.62, -0.42, 0.5], [0.2, 1, 0.3], 'grip', -0.25)], [2.4, REST]],
    body: [[0, {}], [0.4, { spine: [0, -0.1, 0], head: [0, -0.22, 0.05], face: { happy: 0.2 } }], [1.0, { spine: [0, -0.1, 0], head: [0, -0.22, 0.05] }], [1.4, { spine: [0, 0.1, 0], head: [0, 0.22, -0.05], face: { surprised: 0.2 } }], [2.0, { spine: [0, 0.1, 0], head: [0, 0.22, -0.05] }], [2.4, {}]],
  },
};

// counting: the right hand up, palm to the class, fingers toward the ceiling; one small lift per
// number so the class sees each finger come up
for (let n = 1; n <= 5; n += 1) {
  const pose = (up) => arm([0.56, -0.22 + up, 0.6], [0, 0, 1], `count_${n}`, -0.55, [0.12, 1, 0.1]);
  CLIPS[`count_${n}`] = {
    ar: `يعد على أصابعه: ${'١٢٣٤٥'[n - 1]}`, dur: 1.9, fallback: 'count_fingers', look: 'class',
    R: [[0, REST], [0.35, pose(0)], [0.55, pose(0.06)], [0.75, pose(0)], [1.55, pose(0)], [1.9, REST]],
    body: [[0, {}], [0.35, { head: [0.04, -0.1, 0.05], face: { happy: 0.3 } }], [1.55, { head: [0.02, -0.04, 0.04], face: { happy: 0.3 } }], [1.9, {}]],
  };
}

export const GESTURES = Object.freeze(CLIPS);
export const GESTURE_NAMES = Object.freeze(Object.keys(CLIPS));
export const isGesture = (name) => typeof name === 'string' && Object.prototype.hasOwnProperty.call(CLIPS, name);
/** The 2D animation each gesture becomes on the flat body. */
export const FALLBACK_2D = Object.freeze(Object.fromEntries(GESTURE_NAMES.map((n) => [n, CLIPS[n].fallback])));

// ------------------------------------------------------------------ sampling

const EMPTY_BODY = { spine: [0, 0, 0], head: [0, 0, 0], hips: [0, 0, 0], face: {} };
const curlsOf = (shape) => (HAND_SHAPES[shape] || HAND_SHAPES.relaxed).slice();

/** Fills the REST keys with their neighbours' hand data, so blends never jump. */
function fillArm(keys) {
  if (!keys) return null;
  const out = keys.map(([t, p]) => [t, { ...p }]);
  const known = out.filter(([, p]) => p.w > 0);
  if (!known.length) return null;
  for (let i = 0; i < out.length; i += 1) {
    const p = out[i][1];
    if (p.w > 0) continue;
    // nearest key with data (the next one when going in, the previous one when coming out)
    let src = null;
    for (let j = i + 1; j < out.length && !src; j += 1) if (out[j][1].w > 0) src = out[j][1];
    for (let j = i - 1; j >= 0 && !src; j -= 1) if (out[j][1].w > 0) src = out[j][1];
    Object.assign(p, { at: src.at, palm: src.palm, shape: src.shape, flex: src.flex || 0, aim: src.aim || null, w: 0 });
  }
  return out.map(([t, p]) => [t, { w: p.w, at: p.at.slice(), palm: p.palm.slice(), curls: curlsOf(p.shape), flex: p.flex || 0, aim: p.aim ? p.aim.slice() : null }]);
}

const PREPARED = Object.fromEntries(GESTURE_NAMES.map((n) => {
  const c = CLIPS[n];
  return [n, {
    R: fillArm(c.R), L: fillArm(c.L),
    body: (c.body || [[0, {}], [c.dur, {}]]).map(([t, b]) => [t, { ...EMPTY_BODY, ...b, face: { ...(b.face || {}) } }]),
  }];
}));

function segment(keys, t) {
  if (t <= keys[0][0]) return [keys[0][1], keys[0][1], 0];
  for (let i = 1; i < keys.length; i += 1) {
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1]; const [t1, b] = keys[i];
      return [a, b, smooth((t - t0) / Math.max(1e-6, t1 - t0))];
    }
  }
  const last = keys[keys.length - 1][1];
  return [last, last, 0];
}

function sampleArm(keys, t) {
  if (!keys) return null;
  const [a, b, u] = segment(keys, t);
  return { w: lerp(a.w, b.w, u), at: lerpArr(a.at, b.at, u), palm: lerpArr(a.palm, b.palm, u), curls: lerpArr(a.curls, b.curls, u), flex: lerp(a.flex, b.flex, u), aim: mixAim(a.aim, b.aim, u) };
}

/** Finger directions blend when both keys have one; otherwise the one that has it. */
const mixAim = (a, b, u) => (a && b ? lerpArr(a, b, u) : a || b || null);

function lerpFace(a, b, u) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = lerp(a[k] || 0, b[k] || 0, u);
  return out;
}

/**
 * One moment of a gesture: { R, L (null or {w, at, palm, curls, flex}), spine, head, hips, face,
 * look }. t: seconds since it started (clamped to the clip).
 */
export function sampleGesture(name, t) {
  if (!isGesture(name)) return null;
  const c = CLIPS[name];
  const p = PREPARED[name];
  const tt = clamp(Number(t) || 0, 0, c.dur);
  const [a, b, u] = segment(p.body, tt);
  const out = {
    R: sampleArm(p.R, tt), L: sampleArm(p.L, tt),
    spine: lerpArr(a.spine, b.spine, u), head: lerpArr(a.head, b.head, u), hips: lerpArr(a.hips, b.hips, u),
    face: lerpFace(a.face, b.face, u), look: c.look || 'class',
  };
  const wig = c.wiggle ? c.wiggle(tt) : null;
  if (wig) {
    for (const k of ['spine', 'head', 'hips']) if (wig[k]) out[k] = out[k].map((v, i) => v + wig[k][i]);
    for (const k of ['R', 'L']) if (wig[k] && out[k]) out[k].at = out[k].at.map((v, i) => v + wig[k][i]);
  }
  return out;
}

/** Blends two samples (a fading out, b fading in, k = b's share). Either may be null. */
export function blendSamples(a, b, k) {
  if (!a) return scaleSample(b, k);
  if (!b) return scaleSample(a, 1 - k);
  const armMix = (x, y) => {
    if (!x && !y) return null;
    if (!x) return { ...y, w: y.w * k };
    if (!y) return { ...x, w: x.w * (1 - k) };
    // where one side rests, the other's hand data is used (no swing through the body)
    const xs = x.w > 1e-3 ? x : y; const ys = y.w > 1e-3 ? y : x;
    return { w: lerp(x.w, y.w, k), at: lerpArr(xs.at, ys.at, k), palm: lerpArr(xs.palm, ys.palm, k), curls: lerpArr(xs.curls, ys.curls, k), flex: lerp(xs.flex, ys.flex, k), aim: mixAim(xs.aim, ys.aim, k) };
  };
  return {
    R: armMix(a.R, b.R), L: armMix(a.L, b.L),
    spine: lerpArr(a.spine, b.spine, k), head: lerpArr(a.head, b.head, k), hips: lerpArr(a.hips, b.hips, k),
    face: lerpFace(a.face, b.face, k), look: k >= 0.5 ? b.look : a.look,
  };
}

function scaleSample(s, k) {
  if (!s) return null;
  const arm1 = (x) => (x ? { ...x, w: x.w * k } : null);
  const face = {};
  for (const [n, v] of Object.entries(s.face)) face[n] = v * k;
  return { R: arm1(s.R), L: arm1(s.L), spine: s.spine.map((v) => v * k), head: s.head.map((v) => v * k), hips: s.hips.map((v) => v * k), face, look: s.look };
}

/**
 * Plays gestures one after another with a crossfade (fadeSec). update(dt) then sample().
 * A new gesture fades in over the old one; the end of a clip fades back to the base animation.
 */
export class GesturePlayer {
  constructor({ fadeSec = 0.25 } = {}) {
    this.fade = fadeSec;
    this.cur = null; // {name, t}
    this.prev = null; // {name, t, k} fading out
    this.k = 0; // the current one's share
  }

  get playing() { return this.cur ? this.cur.name : null; }

  /** Starts a gesture (false for an unknown name). */
  play(name) {
    if (!isGesture(name)) return false;
    if (this.cur) this.prev = { name: this.cur.name, t: this.cur.t, k: this.k };
    this.cur = { name, t: 0 };
    this.k = 0;
    return true;
  }

  stop() { if (this.cur) { this.prev = { ...this.cur, k: this.k }; this.cur = null; } }

  update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    const f = this.fade > 0 ? step / this.fade : 1;
    if (this.cur) {
      this.cur.t += step;
      this.k = Math.min(1, this.k + f);
      if (this.cur.t >= GESTURES[this.cur.name].dur) this.cur = null;
    }
    if (this.prev) {
      this.prev.t = Math.min(this.prev.t + step, GESTURES[this.prev.name].dur);
      this.prev.k -= f;
      if (this.prev.k <= 0) this.prev = null;
    }
  }

  /** The blended moment, or null when nothing plays. */
  sample() {
    const b = this.cur ? sampleGesture(this.cur.name, this.cur.t) : null;
    const a = this.prev ? sampleGesture(this.prev.name, this.prev.t) : null;
    if (!a && !b) return null;
    if (a && b) return blendSamples(a, b, this.k);
    return a ? scaleSample(a, Math.max(0, this.prev.k)) : b;
  }
}
