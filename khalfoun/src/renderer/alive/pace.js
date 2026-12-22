// Khalfoun 5.13 «خلفون حي»: what his living body may cost. An explanation often stays on the screen
// for half an hour while the teacher talks, and some school PCs are weak: so he is drawn smoothly
// while he acts, gently while he waits, then he only stirs now and then; and when the PC cannot
// keep up he gets simpler, then leaves the card working as it did before him.

export const CALM_MS = 80; // 12 drawings a second: breathing and blinking still look alive
export const RESTS_AFTER = 40000;
export const STIRS_EVERY = 8000;
export const STIRS_FOR = 1600;

/** How long to wait before the next drawing, when nothing has moved for `quiet` milliseconds. */
export function livingGap(quiet) {
  if (quiet < 1200) return 0;
  if (quiet < RESTS_AFTER) return CALM_MS;
  const k = (quiet - RESTS_AFTER) % STIRS_EVERY;
  return k < STIRS_FOR ? CALM_MS : STIRS_EVERY - k;
}

/** Watches the drawings while he acts: 'lighter' when they come too slowly for six seconds, 'leave' when that did not help. */
export class PaceKeeper {
  constructor({ window = 3000, fewest = 13 } = {}) { this.window = window; this.fewest = fewest; this.level = 0; this.skip(); }
  /** Something else took the time (a new card, a pause, the page was hidden): start counting again. */
  skip() { this.t0 = null; this.n = 0; this.slow = 0; }
  drawn(now) {
    if (this.t0 === null || now - this.at > 1000) { this.t0 = now; this.at = now; this.n = 0; return null; }
    this.at = now; this.n += 1; const w = now - this.t0; if (w < this.window) return null;
    this.slow = (this.n * 1000) / w < this.fewest ? this.slow + 1 : 0; this.t0 = now; this.n = 0;
    if (this.slow < 2) return null;
    this.slow = 0; this.level += 1; return this.level === 1 ? 'lighter' : 'leave';
  }
}
