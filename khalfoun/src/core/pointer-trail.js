// Khalfoun 3.33 «يفهم هذا»: where the teacher pointed WHEN he said «هذا», not where the mouse
// happens to be when Claude reads the sentence. The last 10 seconds of the mouse, the pen and the
// finger are kept; the pen and the finger count more than the mouse (on the smart board he points
// with the pen). Pure: the page feeds it pointer moves.

const KEEP_MS = 10000;
const WEIGHT = { pen: 1, touch: 0.9, mouse: 0.6 };

export class PointerTrail {
  constructor({ keepMs = KEEP_MS, max = 600 } = {}) { this.keepMs = keepMs; this.max = max; this.points = []; }

  /** @param {'mouse'|'pen'|'touch'} type */
  add(x, y, type = 'mouse', t = Date.now(), down = false) {
    this.points.push({ x, y, type: WEIGHT[type] ? type : 'mouse', t, down: Boolean(down) });
    const cut = t - this.keepMs;
    while (this.points.length && (this.points[0].t < cut || this.points.length > this.max)) this.points.shift();
  }

  /**
   * The point he was showing around a moment: the place the pointer stayed longest (or was
   * pressed) within `span` ms of it, pen and touch first.
   * @param {number} at the moment («هذا» was said, roughly)
   * @returns {{x: number, y: number, type: string, dwellMs: number, at: number, weight: number} | null}
   */
  at(at, { span = 2500, radius = 24 } = {}) {
    const near = this.points.filter((p) => Math.abs(p.t - at) <= span);
    if (!near.length) return null;
    // group the points into rests: consecutive points within `radius` of the rest's first point
    const rests = [];
    for (const p of near) {
      const r = rests[rests.length - 1];
      if (r && r.type === p.type && Math.hypot(p.x - r.x, p.y - r.y) <= radius) { r.end = p.t; r.down = r.down || p.down; r.n += 1; } else rests.push({ x: p.x, y: p.y, type: p.type, start: p.t, end: p.t, down: p.down, n: 1 });
    }
    const score = (r) => {
      const dwell = Math.max(r.end - r.start, r.n > 1 ? 120 : 60);
      const closeness = 1 - Math.min(1, Math.abs((r.start + r.end) / 2 - at) / (span * 1.2));
      return WEIGHT[r.type] * (Math.min(1, dwell / 900) + (r.down ? 0.5 : 0)) * (0.4 + 0.6 * closeness);
    };
    const best = rests.map((r) => ({ r, s: score(r) })).sort((a, b) => b.s - a.s)[0];
    if (!best || best.s <= 0) return null;
    const { r } = best;
    return { x: r.x, y: r.y, type: r.type, dwellMs: Math.max(450, r.end - r.start), at: r.end, weight: WEIGHT[r.type] };
  }
}

/**
 * Roughly when «هذا» was said: the sentence's start plus the share of its words before the
 * pointing word (speech runs at an even pace, near enough).
 * @param {string} text the sentence
 * @param {number} endedAt when he stopped talking
 * @param {number} durationMs how long he talked
 */
export function momentOf(text, endedAt, durationMs) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length || !Number.isFinite(endedAt)) return endedAt;
  const dur = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : words.length * 380;
  const i = words.findIndex((w) => /^(?:و|ف)?(?:هذا|هذي|هذه|هاذا|هاذي|هني|هنا|هذاك|هذيك|هذول)$/.test(w));
  if (i < 0) return endedAt;
  return Math.round(endedAt - dur + dur * ((i + 0.5) / words.length));
}
