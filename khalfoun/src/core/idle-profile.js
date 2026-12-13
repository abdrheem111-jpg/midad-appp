// 3.26 «حي»: the small life between sentences. People blink about 15–20 times a minute at rest,
// more while talking, far less while concentrating; one blink in five comes as a double; the gaps
// are skewed (many short, a few long), never a metronome. Eyes dart in small hops and settle on
// the face that is talking. Breathing is slower and deeper when calm, quicker when excited.
// Everything is scaled by the teacher's motion setting: «خفيفة» (light), «عادي», «حيوي» (lively).
// Pure: a random function is passed in, so the tests can fix it.

export const MOTION_LEVELS = ['light', 'normal', 'lively'];
const LEVEL_SCALE = { light: 0.5, normal: 1, lively: 1.35 };
export const motionScale = (level) => LEVEL_SCALE[level] ?? 1;

/**
 * Per feeling: blinks a minute, chance of a double blink, seconds between eye darts, dart size
 * (0..1 of the eye's travel), breathing seconds per breath and depth (0..1), fidget weight.
 */
const BASE = { blinkPerMin: 17, double: 0.2, dartEvery: 2.2, dartSize: 0.3, breathSec: 4.2, breathDepth: 0.5, fidget: 0.3 };
const BY_FEELING = {
  calm: {},
  happy: { blinkPerMin: 19, breathSec: 3.8, fidget: 0.4 },
  excited: { blinkPerMin: 24, dartEvery: 1.4, dartSize: 0.4, breathSec: 2.8, breathDepth: 0.65, fidget: 0.6 },
  proud: { blinkPerMin: 14, breathSec: 4.4, breathDepth: 0.65 },
  focused: { blinkPerMin: 9, dartEvery: 3.4, dartSize: 0.15, breathSec: 4.8, fidget: 0.1 },
  thinking: { blinkPerMin: 10, dartEvery: 1.6, dartSize: 0.45, breathSec: 4.6, fidget: 0.35 },
  curious: { blinkPerMin: 15, dartEvery: 1.5, dartSize: 0.4, fidget: 0.4 },
  amazed: { blinkPerMin: 8, double: 0.35, dartEvery: 2.8, dartSize: 0.2, breathSec: 3.2, breathDepth: 0.7 },
  shy: { blinkPerMin: 24, double: 0.3, dartEvery: 1.2, dartSize: 0.35, fidget: 0.5 },
  sad: { blinkPerMin: 13, dartEvery: 3.2, dartSize: 0.15, breathSec: 5.2, breathDepth: 0.7, fidget: 0.1 },
  sleepy: { blinkPerMin: 26, double: 0.4, dartEvery: 4, dartSize: 0.1, breathSec: 5.8, breathDepth: 0.75, fidget: 0.05 },
  grateful: { blinkPerMin: 16, breathSec: 4.6 },
  angry: { blinkPerMin: 12, dartEvery: 2.8, breathSec: 3, breathDepth: 0.7 },
};

/**
 * The idle profile for a feeling, scaled by the motion level.
 * @param {string} emotion
 * @param {{level?: string, talking?: boolean, listening?: boolean}} [o]
 */
export function profileFor(emotion, { level = 'normal', talking = false, listening = false } = {}) {
  const p = { ...BASE, ...(BY_FEELING[emotion] || {}) };
  const k = motionScale(level);
  if (talking) { p.blinkPerMin *= 1.45; p.dartEvery *= 1.3; p.breathSec *= 0.85; } // a speaker blinks more, looks around less
  if (listening) { p.dartEvery *= 1.6; p.dartSize *= 0.5; p.blinkPerMin *= 0.85; } // eyes stay on the one talking
  p.dartSize *= Math.min(1.2, k);
  p.dartEvery /= Math.max(0.6, k);
  p.breathDepth *= k;
  p.fidget *= k;
  return p;
}

/**
 * Seconds until the next blink, and whether it is a double. A skewed (log-normal-like) gap: half
 * of them shorter than the mean, a few two or three times as long. Never under 0.6 s, never over 9 s.
 * @param {object} profile from profileFor
 * @param {() => number} [rnd]
 */
export function nextBlink(profile, rnd = Math.random) {
  const mean = 60 / Math.max(4, profile.blinkPerMin);
  // sum of two uniforms → a soft bell, squared exponent → skewed to the long side
  const u = (rnd() + rnd()) / 2;
  const gap = mean * Math.exp((u - 0.5) * 1.6) * 0.9;
  return { in: Math.min(9, Math.max(0.6, gap)), double: rnd() < profile.double };
}

/**
 * Lid closure (0 open … 1 shut) at t seconds into a blink: closes in 60 ms, opens in 100 ms; a
 * double closes again after a 60 ms gap. Returns -1 once the blink is over.
 */
export function blinkLid(t, double = false) {
  const one = (x) => (x < 0.06 ? x / 0.06 : x < 0.16 ? 1 - (x - 0.06) / 0.1 : 0);
  if (t < 0.16) return one(t);
  if (!double) return -1;
  if (t < 0.22) return 0;
  if (t < 0.38) return one(t - 0.22);
  return -1;
}

/**
 * The next eye dart: when, and where (x, y in −1…1 of the eye's travel). While listening the eyes
 * hop back near the speaker (the centre) instead of wandering.
 */
export function nextDart(profile, rnd = Math.random, { listening = false } = {}) {
  const s = profile.dartSize;
  const x = (rnd() * 2 - 1) * s;
  const y = (rnd() * 2 - 1) * s * 0.55;
  const back = listening && rnd() < 0.6;
  return { in: profile.dartEvery * (0.55 + rnd() * 0.9), x: back ? x * 0.25 : x, y: back ? y * 0.25 : y };
}

/** Chest rise (−1…1) × depth at time t: a slow breath in, a shorter way out, a small rest. */
export function breath(t, profile) {
  const T = profile.breathSec;
  const ph = ((t % T) + T) % T / T;
  const v = ph < 0.42 ? Math.sin((ph / 0.42) * Math.PI / 2) : ph < 0.8 ? Math.cos(((ph - 0.42) / 0.38) * Math.PI / 2) : 0;
  return (v * 2 - 1) * profile.breathDepth;
}

/** A feeling change waits until the eyelids are open (a face that changes mid-blink looks broken). */
export const canChangeFace = (lid) => lid < 0.15;
