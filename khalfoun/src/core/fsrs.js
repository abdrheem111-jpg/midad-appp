// «مراجعة في وقتها»: when should a class see an idea again? Khalfoun uses the published FSRS
// model of memory (the open algorithm behind modern flash-card apps), written here from its
// formulas with the default weights, for a whole class instead of one learner. Each topic of
// a class is a card: how stable the class's memory of it is, and how hard it is for them.
// A review is graded from the class's result: most got it → good; few → again.

const DECAY = -0.5;
const FACTOR = 19 / 81; // so that R = 0.9 when t = S
// FSRS-4.5 default weights
const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const DAY = 86400000;
export const GRADES = { again: 1, hard: 2, good: 3, easy: 4 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** The chance the class still remembers, t days after the last review, with stability S. */
export function retrievability(tDays, S) {
  if (!(S > 0)) return 0;
  return (1 + FACTOR * Math.max(0, tDays) / S) ** DECAY;
}

/** Days until the chance of remembering falls to `want` (0.9 by default). */
export function intervalDays(S, want = 0.9) {
  const days = (S / FACTOR) * (want ** (1 / DECAY) - 1);
  return clamp(Math.round(days), 1, 365);
}

const initD = (g) => clamp(W[4] - (g - 3) * W[5], 1, 10);

/** A class's result (share who got it right, 0–100) as an FSRS grade. */
export function gradeOf(percent) {
  const p = Number(percent);
  if (!Number.isFinite(p)) return GRADES.good;
  if (p < 50) return GRADES.again;
  if (p < 70) return GRADES.hard;
  if (p < 90) return GRADES.good;
  return GRADES.easy;
}

/**
 * One review of a card. card: {S, D, last} or null for a new topic.
 * @returns {{S:number, D:number, last:number, due:number, reps:number, lapses:number}}
 */
export function review(card, grade, now = Date.now()) {
  const g = clamp(Math.round(Number(grade) || 3), 1, 4);
  let S; let D;
  const reps = (card?.reps || 0) + 1;
  let lapses = card?.lapses || 0;
  if (!card || !(card.S > 0)) {
    S = W[g - 1];
    D = initD(g);
  } else {
    const t = Math.max(0, (now - (card.last || now)) / DAY);
    const R = retrievability(t, card.S);
    const D0 = clamp(card.D || 5, 1, 10);
    // difficulty moves with the grade, then drifts back towards the «good» start (mean reversion)
    const Dn = D0 - W[6] * (g - 3);
    D = clamp(W[7] * initD(3) + (1 - W[7]) * Dn, 1, 10);
    if (g === 1) {
      lapses += 1;
      S = W[11] * D ** -W[12] * ((card.S + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - R));
      S = Math.min(S, card.S);
    } else {
      const hard = g === 2 ? W[15] : 1;
      const easy = g === 4 ? W[16] : 1;
      S = card.S * (Math.exp(W[8]) * (11 - D) * card.S ** -W[9] * (Math.exp(W[10] * (1 - R)) - 1) * hard * easy + 1);
    }
  }
  S = clamp(S, 0.1, 36500);
  const days = intervalDays(S);
  return { S: Math.round(S * 1000) / 1000, D: Math.round(D * 1000) / 1000, last: now, due: now + days * DAY, reps, lapses };
}

/** Cards that are due by `now`, most overdue first. cards: {topic: card} */
export function dueCards(cards, now = Date.now()) {
  return Object.entries(cards || {})
    .filter(([, c]) => c && Number.isFinite(c.due) && c.due <= now)
    .map(([topic, c]) => ({ topic, ...c, R: retrievability((now - c.last) / DAY, c.S) }))
    .sort((a, b) => a.R - b.R);
}
