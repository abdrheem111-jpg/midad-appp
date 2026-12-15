// Khalfoun 3.35: the same exercise at three levels (سهل / متوسط / متقدم), for a mixed class.
// Each level is built and its answer worked out exactly here, so what goes on the board is right.

import { frac, fracText, seeded } from './find-the-error.js';

/** A fraction as a short decimal when it ends (356.4), else a/b. */
export function niceNum(f) {
  for (const p of [1, 10, 100, 1000]) if ((f.n * p) % f.d === 0) return String((f.n * p) / f.d / p);
  return fracText(f);
}

const pick = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

const KINDS = {
  equation(rand) {
    const x1 = pick(rand, 2, 9); const a1 = pick(rand, 2, 5);
    const x2 = pick(rand, 2, 9); const a2 = pick(rand, 2, 6); const b2 = pick(rand, 2, 12);
    const x3 = pick(rand, -6, 6) || 3; const a3 = pick(rand, 3, 7); const b3 = pick(rand, 2, 9); const c3 = pick(rand, 1, a3 - 1); const d3 = (a3 - c3) * x3 + b3;
    return [
      { level: 'easy', q: `${a1}x = ${a1 * x1}`, answer: `x = ${x1}` },
      { level: 'medium', q: `${a2}x + ${b2} = ${a2 * x2 + b2}`, answer: `x = ${x2}` },
      { level: 'hard', q: `${a3}x + ${b3} = ${c3}x + ${d3}`, answer: `x = ${x3}`, check: () => a3 * x3 + b3 === c3 * x3 + d3 },
    ];
  },
  fractions(rand) {
    const d = pick(rand, 3, 9); const a = pick(rand, 1, d - 2); const b = pick(rand, 1, d - a - 1);
    const d1 = pick(rand, 2, 4); const d2 = d1 * pick(rand, 2, 3); const n1 = pick(rand, 1, d1 - 1); const n2 = pick(rand, 1, d2 - 1);
    let e1 = pick(rand, 2, 5); let e2 = pick(rand, 2, 7); if (e1 === e2) e2 += 1;
    const m1 = pick(rand, 1, e1 - 1); const m2 = pick(rand, 1, e2 - 1); const w = pick(rand, 1, 3);
    return [
      { level: 'easy', q: `${a}/${d} + ${b}/${d}`, answer: fracText(frac(a + b, d)) },
      { level: 'medium', q: `${n1}/${d1} + ${n2}/${d2}`, answer: fracText(frac(n1 * d2 + n2 * d1, d1 * d2)) },
      { level: 'hard', q: `${w} ${m1}/${e1} − ${m2}/${e2}`, answer: fracText(frac((w * e1 + m1) * e2 - m2 * e1, e1 * e2)) },
    ];
  },
  percent(rand) {
    const p1 = [10, 20, 25, 50][pick(rand, 0, 3)]; const n1 = 20 * pick(rand, 1, 10);
    const p2 = [15, 30, 35, 40, 75][pick(rand, 0, 4)]; const n2 = 20 * pick(rand, 2, 15);
    const r = [10, 20, 25][pick(rand, 0, 2)]; const price = 40 * pick(rand, 2, 10);
    const after = price * (100 + r) * (100 - r) / 10000;
    return [
      { level: 'easy', q: `${p1}% من ${n1}`, answer: niceNum(frac(p1 * n1, 100)) },
      { level: 'medium', q: `${p2}% من ${n2}`, answer: niceNum(frac(p2 * n2, 100)) },
      { level: 'hard', q: `سعر ${price} ريال زاد ${r}% ثم نقص ${r}%. كم صار؟`, answer: niceNum(frac(price * (100 + r) * (100 - r), 10000)), check: () => after !== price },
    ];
  },
};

export const LEVEL_KINDS = Object.keys(KINDS);
export const LEVEL_AR = { easy: 'سهل', medium: 'متوسط', hard: 'متقدم' };

/** Three levels of one kind of exercise, or null for a kind we don't build. */
export function threeLevels(kind, seed) {
  const make = KINDS[kind];
  if (!make) return null;
  const rand = seeded(seed ?? Date.now());
  for (let i = 0; i < 20; i++) {
    const levels = make(rand);
    if (levels.every((l) => !l.check || l.check())) return levels.map(({ check, ...l }) => ({ ...l, ar: LEVEL_AR[l.level] }));
  }
  return null;
}
