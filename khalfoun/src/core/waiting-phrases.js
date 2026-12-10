// Khalfoun 3.13: when the mind has no first sentence ready a moment after the teacher stopped
// talking, Khalfoun says a short Omani waiting phrase («لحظة، خلني أشوف…») like a person would.
// The phrases live in the reply bank (situation 'voice_wait'), so they are also made ahead in the
// cloud voice's cache and in the teacher's own voice library. Never the same one twice in a row.

import { TEMPLATES } from './templates/ar-om.js';

/** How long after the teacher stopped talking a waiting phrase is said, if nothing is ready. */
export const WAIT_AFTER_MS = 700;
/** Never at once: a first sentence that is almost ready still wins. */
const MIN_WAIT_MS = 150;

/** The waiting phrases, as written in the reply bank. */
export function waitingPhrases() {
  return TEMPLATES.filter((t) => t.s === 'voice_wait').map((t) => t.t);
}

/** One phrase, never the one said last time. */
export function pickWaiting(last = null, random = Math.random) {
  const all = waitingPhrases();
  const list = all.length > 1 ? all.filter((p) => p !== last) : all;
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))] || null;
}

/**
 * Milliseconds from now until the waiting phrase.
 * @param {number|null} endedAt when the teacher stopped talking (Date.now() time), if known
 * @param {number} now
 */
export function waitDelay(endedAt, now = Date.now()) {
  if (!Number.isFinite(endedAt) || !endedAt) return WAIT_AFTER_MS;
  return Math.max(MIN_WAIT_MS, WAIT_AFTER_MS - (now - endedAt));
}
