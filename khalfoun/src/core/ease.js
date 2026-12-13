// 3.23 «اللقطة»: small motion helpers that make a scene feel alive (our own, no animation
// library: GSAP's licence does not allow it here). Every function takes a progress 0..1 and
// returns a number; nothing depends on time or the screen, so the motion is the same on every PC.

export const clamp01 = (t) => Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Where t is inside the window [a, b], as 0..1. */
export const sub = (t, a, b) => clamp01((t - a) / (b - a));
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const bump = (t) => Math.sin(Math.PI * clamp01(t));

/**
 * A spring that settles: goes from 0 past 1 (overshoot), back, and rests EXACTLY on 1 at t = 1.
 * @param {number} t 0..1
 * @param {{bounces?: number, decay?: number}} [o] how many swings, how fast they die
 */
export function springStep(t, { bounces = 1.5, decay = 4.5 } = {}) {
  const x = clamp01(t);
  if (x >= 1) return 1;
  return 1 - Math.exp(-decay * x) * Math.cos(bounces * 2 * Math.PI * x) * (1 - x * x * x);
}

/**
 * Wind-up before a move: dips below 0 (getting ready), then goes to 1.
 * @param {number} t 0..1
 * @param {number} [depth] how far it dips (0.1 = 10 %)
 */
export function anticipate(t, depth = 0.1) {
  const x = clamp01(t);
  const wind = 0.3; // the first 30 % is the dip
  if (x <= 0) return 0;
  if (x < wind) return -depth * Math.sin((x / wind) * Math.PI);
  return ease((x - wind) / (1 - wind));
}

/**
 * Squash and stretch that keeps the area: {sx, sy} with sx · sy = 1.
 * @param {number} amount -1..1: above 0 squashes (wide and flat), below 0 stretches (tall and thin)
 */
export function squash(amount) {
  const a = Math.max(-0.9, Math.min(0.9, Number(amount) || 0));
  const sy = 1 - a * 0.5;
  return { sx: 1 / sy, sy };
}

/** A landing: a quick squash that springs back (0 at both ends, biggest just after the touch). */
export function landing(t) {
  const x = clamp01(t);
  if (x <= 0 || x >= 1) return 0;
  return Math.exp(-6 * x) * Math.cos(3 * Math.PI * x) * (1 - x);
}
