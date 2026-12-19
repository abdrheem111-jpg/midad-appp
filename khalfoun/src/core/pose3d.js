// Turns Khalfoun's 2D poses (the ones every animation in renderer/animations.js returns,
// angles in degrees and offsets in SVG units) into 3D bone rotations for a humanoid rig
// (VRM bone names, radians), and his emotions / talking into VRM expression weights.
// Pure: no DOM, no three.js, so every animation keeps working on the 3D body and it is
// unit-tested in Node.
//
// Conventions of the 3D rig (both the built-in body and a loaded VRM, after normalising):
// - world units are the 2D rig's SVG units, Y up, feet at y = 0, he faces +Z (the camera);
// - bones rest in a T-pose: the right arm points to -X (the screen's left), the left arm to +X;
// - Euler order XYZ (three.js default): a vector is turned about Z first, then Y, then X.
//
// The 2D rig is drawn facing the viewer, so its screen-left arm (armL) is his RIGHT arm.

const RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v) => (Number.isFinite(v) ? v : 0);

// [n, inward, pitch, elbow] for a 2D arm angle of -n: hands together in front (22), arms
// folded (80), hand at the chin (116), finger at the mouth (158).
const ACROSS = [[0, 0, 6, 10], [22, 10, 26, 10], [80, 25, 22, 80], [116, 20, 84, 50], [158, 20, 100, 40], [175, 20, 100, 40]];
function across(n) {
  for (let i = 1; i < ACROSS.length; i += 1) {
    const [n1, ...v1] = ACROSS[i];
    const [n0, ...v0] = ACROSS[i - 1];
    if (n <= n1) { const t = (n - n0) / (n1 - n0); return v0.map((v, k) => v + (v1[k] - v) * t); }
  }
  return ACROSS[ACROSS.length - 1].slice(1);
}

/**
 * One arm from the 2D angle: positive raises it outward and up (90 = straight out, 180 = up),
 * negative brings the hand across and in front of the body (≈ -116 hand at the chin,
 * ≈ -158 finger at the mouth, ≈ -80 arms folded).
 * side: +1 for his right arm (points to -X at rest), -1 for his left arm.
 */
export function armAngles(deg, side) {
  const a = clamp(num(deg), -175, 190);
  let z; let pitch; let bend;
  if (a >= 0) {
    // 0 → hanging down but a little away from the dishdasha, 90 → straight out, 180 → up
    z = a <= 90 ? 78 * (1 - a / 90) : 90 - a;
    pitch = 6 * (1 - Math.min(1, a / 90)); // a little forward when relaxed
    bend = 10 + Math.max(0, a - 60) * 0.12;
  } else {
    // across the body: fitted on the built-in rig so the hand reaches the right place
    const [inward, p, b] = across(-a);
    z = 90 + inward;
    pitch = p;
    bend = b;
  }
  return {
    upper: { x: -pitch * RAD, y: 0, z: side * z * RAD },
    lower: { x: 0, y: side * bend * RAD, z: 0 },
  };
}

/**
 * The whole body for one frame.
 * pose: the 2D pose (x, y, rot, sx, sy, bodyY, bodyRot, headRot, headY, armL, armR, legL, legR,
 *       cane, kummaY, kummaRot, tassel...). extra: { tilt (deg, from the face), facing (+1/-1),
 *       moving (0..1), lookX, lookY (-1..1) }.
 */
export function poseToRig(pose = {}, extra = {}) {
  const p = pose || {};
  const facing = extra.facing < 0 ? -1 : 1;
  const moving = clamp(num(extra.moving), 0, 1);
  const right = armAngles(p.armL, 1); // screen-left arm = his right
  const left = armAngles(p.armR, -1);
  const legR = num(p.legL) * RAD; // screen-left leg = his right
  const legL = num(p.legR) * RAD;
  const headRot = num(p.headRot) + num(extra.tilt);
  const lookX = clamp(num(extra.lookX), -1, 1);
  const lookY = clamp(num(extra.lookY), -1, 1);
  return {
    root: {
      x: num(p.x),
      y: -num(p.y), // SVG y grows downward
      rotZ: -num(p.rot) * RAD, // SVG rotate() is clockwise
      // he turns a little toward where he walks; a 3D body turns instead of mirroring
      rotY: facing * (0.22 + 0.38 * moving),
      sx: Number.isFinite(p.sx) ? p.sx : 1,
      sy: Number.isFinite(p.sy) ? p.sy : 1,
    },
    hipsY: -num(p.bodyY),
    headY: -num(p.headY),
    bones: {
      spine: { x: 0, y: 0, z: -num(p.bodyRot) * RAD },
      neck: { x: lookY * 0.12, y: lookX * 0.18, z: 0 },
      head: { x: lookY * 0.18, y: lookX * 0.32, z: -headRot * RAD },
      rightUpperArm: right.upper,
      rightLowerArm: right.lower,
      leftUpperArm: left.upper,
      leftLowerArm: left.lower,
      // legs swing forward/back (pitch) with a little sideways roll, so a 2D swing reads as a step
      rightUpperLeg: { x: -legR * 0.75, y: 0, z: -legR * 0.3 },
      leftUpperLeg: { x: legL * 0.75, y: 0, z: -legL * 0.3 },
      rightLowerLeg: { x: Math.abs(legR) * 0.5, y: 0, z: 0 },
      leftLowerLeg: { x: Math.abs(legL) * 0.5, y: 0, z: 0 },
    },
    props: {
      cane: -num(p.cane) * RAD,
      kummaY: -num(p.kummaY),
      kummaRot: -num(p.kummaRot) * RAD,
      tassel: num(p.tassel) * RAD,
    },
  };
}

/** VRM preset expressions for each of Khalfoun's emotions (weights at intensity 2). */
export const EMOTION_EXPRESSIONS = {
  calm: { relaxed: 0.3 },
  happy: { happy: 0.8 },
  proud: { happy: 0.45, relaxed: 0.3 },
  excited: { happy: 1, surprised: 0.2 },
  amazed: { surprised: 1 },
  curious: { surprised: 0.3 },
  focused: { angry: 0.3 },
  confused: { sad: 0.25, surprised: 0.25 },
  shy: { happy: 0.4, relaxed: 0.35 },
  grateful: { happy: 0.7, relaxed: 0.3 },
  longing: { sad: 0.5, relaxed: 0.2 },
  sad: { sad: 0.9 },
  sulky: { angry: 0.4, sad: 0.35 },
  jealous: { angry: 0.55 },
  scared: { surprised: 0.6, sad: 0.4 },
  bored: { relaxed: 0.65 },
  sleepy: { relaxed: 0.8, blink: 0.35 },
};

/** The 2D mouth shapes that animations ask for, as expressions (only while he is silent). */
const MOUTH_EXPRESSIONS = {
  smile: { happy: 0.3 }, grin: { happy: 0.8, aa: 0.2 }, laugh: { happy: 1, aa: 0.6 },
  o: { oh: 0.6 }, bigO: { aa: 0.5, oh: 0.8, surprised: 0.4 }, pout: { ou: 0.7 },
  frown: { sad: 0.5 }, wavy: { sad: 0.25, ih: 0.2 }, flat: {}, small: { ou: 0.2 },
  smirk: { happy: 0.3 }, smirkDown: { sad: 0.2 }, cat: { happy: 0.5 }, cheeky: { happy: 0.5 },
  teeth: { ee: 0.8, angry: 0.3 }, concentrate: { angry: 0.15 },
};

export const EXPRESSION_NAMES = ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'blink', 'aa', 'ih', 'ou', 'ee', 'oh'];
const MOUTH_MOVERS = ['happy', 'surprised', 'angry', 'sad'];

/**
 * 5.7: the feeling's own weights (happy, angry, sad, relaxed, surprised) with no talking taken off:
 * the built-in face keeps its brows, eyes and cheeks while the voice owns the mouth.
 */
export function emotionTone(emotion) {
  const out = { happy: 0, angry: 0, sad: 0, relaxed: 0, surprised: 0 };
  const name = emotion?.emotion in EMOTION_EXPRESSIONS ? emotion.emotion : 'calm';
  const k = clamp(0.6 + 0.2 * num(emotion?.intensity || 1), 0.4, 1.2);
  for (const [n, w] of Object.entries(EMOTION_EXPRESSIONS[name])) if (n in out) out[n] = clamp(w * k, 0, 1);
  return out;
}

/**
 * Lip sync from the loudness of his real voice (0..1). The level drives the jaw (aa); two slow
 * waves share the rest between round (oh/ou) and wide (ih/ee) shapes so the mouth never just
 * flaps. t: seconds. Arabic has few vowels (a, i, u), which these five shapes cover.
 */
export function talkVisemes(level, t = 0) {
  const L = clamp(num(level), 0, 1);
  if (L < 0.02) return { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
  const s1 = Math.sin(t * 17.3);
  const s2 = Math.sin(t * 9.1 + 1.3);
  return {
    aa: L * (0.6 + 0.4 * s1),
    oh: L * 0.45 * Math.max(0, s2),
    ou: L * 0.25 * Math.max(0, -s1) * Math.max(0, s2),
    ih: L * 0.4 * Math.max(0, -s2),
    ee: L * 0.2 * Math.max(0, -s2) * Math.max(0, s1),
  };
}

/**
 * All expression weights for one frame.
 * emotion: {emotion, intensity}; talk: 0..1; blink: 0..1; pose: the 2D pose (mouth, eyeMode,
 * eyesClosed); t: seconds; viseme: optional {name: weight} from a voice that reports visemes.
 */
export function expressionWeights({ emotion, talk = 0, blink = 0, pose = {}, t = 0, viseme = null } = {}) {
  const out = Object.fromEntries(EXPRESSION_NAMES.map((n) => [n, 0]));
  const name = emotion?.emotion in EMOTION_EXPRESSIONS ? emotion.emotion : 'calm';
  const k = clamp(0.6 + 0.2 * num(emotion?.intensity || 1), 0.4, 1.2);
  for (const [n, w] of Object.entries(EMOTION_EXPRESSIONS[name])) out[n] = clamp(w * k, 0, 1);
  const L = clamp(num(talk), 0, 1);
  const p = pose || {};
  if (L < 0.02 && !viseme && p.mouth && MOUTH_EXPRESSIONS[p.mouth]) {
    for (const [n, w] of Object.entries(MOUTH_EXPRESSIONS[p.mouth])) out[n] = Math.max(out[n], w);
  }
  // eyes the 2D rig draws specially
  const eyes = p.eyeMode || (p.eyesClosed ? 'arc' : null);
  if (eyes === 'arc') out.blink = 1;
  else if (eyes === 'x') { out.blink = 0.9; out.angry = Math.max(out.angry, 0.3); }
  else if (eyes === 'stars' || eyes === 'hearts') out.happy = Math.max(out.happy, 0.7);
  else if (eyes === 'spiral') out.surprised = Math.max(out.surprised, 0.6);
  out.blink = Math.max(out.blink, clamp(num(blink), 0, 1));
  // talking: the voice owns the mouth, so emotions that also move it step back
  const vis = viseme || talkVisemes(L, t);
  const speaking = viseme ? 1 : L;
  if (speaking > 0.02) {
    for (const n of MOUTH_MOVERS) out[n] *= 1 - 0.6 * Math.min(1, speaking * 2);
    for (const n of ['aa', 'ih', 'ou', 'ee', 'oh']) out[n] = clamp(num(vis[n]), 0, 1);
  }
  // a VRM face looks broken when the eyes are closed by blink and happy at once
  if (out.happy > 0.5) out.blink = Math.min(out.blink, 1 - out.happy * 0.6);
  return out;
}
