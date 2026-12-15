// Khalfoun 3.35 «وين الغلط؟»: a worked solution with ONE planted mistake for the class to find.
// Built with exact arithmetic (whole numbers and fractions), so the right answer is checked and the
// planted wrong answer is checked to really differ from it. Pure.

import { misconceptionById } from './misconceptions.js';

const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
/** A fraction kept in lowest terms with a positive bottom. */
export function frac(n, d = 1) {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0) throw new Error('bad fraction');
  const g = gcd(n, d) * (d < 0 ? -1 : 1);
  return { n: n / g, d: d / g };
}
export const fracText = (f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);
const eq = (a, b) => a.n === b.n && a.d === b.d;

const pick = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const nz = (rand, lo, hi) => { let v = 0; while (!v) v = pick(rand, lo, hi); return v; };

const TEMPLATES = {
  // a·x + b = c  →  planted: the sign not changed when b crosses «=»
  move_sign(rand) {
    const a = pick(rand, 2, 6); const x = pick(rand, 1, 9); const b = nz(rand, 2, 9); const c = a * x + b;
    const right = [`${a}x + ${b} = ${c}`, `${a}x = ${c} − ${b}`, `${a}x = ${c - b}`, `x = ${x}`];
    const w = frac(c + b, a);
    const wrong = [`${a}x + ${b} = ${c}`, `${a}x = ${c} + ${b}`, `${a}x = ${c + b}`, `x = ${fracText(w)}`];
    return { question: `حل: ${a}x + ${b} = ${c}`, right, wrong, at: 1, answer: frac(x), wrongAnswer: w };
  },
  // a·x + b = c  →  planted: only a·x divided by a
  divide_one(rand) {
    const a = pick(rand, 2, 5); const x = pick(rand, 1, 9); const b = a * pick(rand, 1, 4); const c = a * x + b;
    const right = [`${a}x + ${b} = ${c}`, `${a}x = ${c - b}`, `x = ${x}`];
    const w = frac(c / a - b);
    if (!Number.isInteger(c / a)) return null;
    const wrong = [`${a}x + ${b} = ${c}`, `x + ${b} = ${c / a}`, `x = ${fracText(w)}`];
    return { question: `حل: ${a}x + ${b} = ${c}`, right, wrong, at: 1, answer: frac(x), wrongAnswer: w };
  },
  // a/b + c/d  →  planted: tops added and bottoms added
  add_tops_bottoms(rand) {
    const b = pick(rand, 2, 6); let d = pick(rand, 2, 6); if (d === b) d += 1;
    const a = pick(rand, 1, b - 1); const c = pick(rand, 1, d - 1);
    const sum = frac(a * d + c * b, b * d);
    const right = [`${a}/${b} + ${c}/${d}`, `${a * d}/${b * d} + ${c * b}/${b * d}`, `${a * d + c * b}/${b * d}`, ...(fracText(sum) !== `${a * d + c * b}/${b * d}` ? [fracText(sum)] : [])];
    const w = frac(a + c, b + d);
    const wrong = [`${a}/${b} + ${c}/${d}`, `${a + c}/${b + d}`];
    return { question: `اجمع: ${a}/${b} + ${c}/${d}`, right, wrong, at: 1, answer: sum, wrongAnswer: w };
  },
  // m − (n − p)  →  planted: the minus not given to p
  minus_bracket(rand) {
    const p = pick(rand, 1, 5); const n = pick(rand, p + 1, 12); const m = pick(rand, n + 2, 20);
    const right = [`${m} − (${n} − ${p})`, `${m} − ${n} + ${p}`, `${m - n + p}`];
    const wrong = [`${m} − (${n} − ${p})`, `${m} − ${n} − ${p}`, `${m - n - p}`];
    return { question: `احسب: ${m} − (${n} − ${p})`, right, wrong, at: 1, answer: frac(m - n + p), wrongAnswer: frac(m - n - p) };
  },
  // a^m × a^n  →  planted: powers multiplied
  power_multiply(rand) {
    const a = pick(rand, 2, 3); const m = pick(rand, 2, 3); const n = pick(rand, 2, 3);
    if (m * n === m + n) return null; // 2 and 2: the mistake gives the right answer
    const right = [`${a}^${m} × ${a}^${n}`, `${a}^(${m} + ${n})`, `${a}^${m + n}`, `${a ** (m + n)}`];
    const wrong = [`${a}^${m} × ${a}^${n}`, `${a}^(${m} × ${n})`, `${a}^${m * n}`, `${a ** (m * n)}`];
    return { question: `احسب: ${a}^${m} × ${a}^${n}`, right, wrong, at: 1, answer: frac(a ** (m + n)), wrongAnswer: frac(a ** (m * n)) };
  },
  // a + b × c  →  planted: added first
  order_ops(rand) {
    const a = pick(rand, 2, 9); const b = pick(rand, 2, 9); const c = pick(rand, 2, 9);
    const right = [`${a} + ${b} × ${c}`, `${a} + ${b * c}`, `${a + b * c}`];
    const wrong = [`${a} + ${b} × ${c}`, `${a + b} × ${c}`, `${(a + b) * c}`];
    return { question: `احسب: ${a} + ${b} × ${c}`, right, wrong, at: 1, answer: frac(a + b * c), wrongAnswer: frac((a + b) * c) };
  },
  // (a + b)²  →  planted: a² + b²
  square_sum(rand) {
    const a = pick(rand, 1, 7); const b = pick(rand, 1, 7);
    const right = [`(${a} + ${b})²`, `${a}² + 2 × ${a} × ${b} + ${b}²`, `${a * a} + ${2 * a * b} + ${b * b}`, `${(a + b) ** 2}`];
    const wrong = [`(${a} + ${b})²`, `${a}² + ${b}²`, `${a * a} + ${b * b}`, `${a * a + b * b}`];
    return { question: `احسب: (${a} + ${b})²`, right, wrong, at: 1, answer: frac((a + b) ** 2), wrongAnswer: frac(a * a + b * b) };
  },
};

export const ERROR_KINDS = Object.keys(TEMPLATES);
const TOPIC_KINDS = { equations: ['move_sign', 'divide_one'], fractions: ['add_tops_bottoms'], algebra: ['minus_bracket', 'square_sum'], powers: ['power_multiply'], arithmetic: ['order_ops'] };

/** A small seeded random (same seed, same question), so the teacher can ask for it again. */
export function seeded(seed = Date.now()) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/**
 * A solution with one planted mistake.
 * @param {{kind?: string, topic?: string, rand?: () => number}} [o]
 * @returns {null | {kind: string, question: string, right: string[], wrong: string[], at: number, answer: string, wrongAnswer: string, mistake: object}}
 */
export function plantedError(o = {}) {
  const rand = o.rand || seeded();
  const pool = o.kind && TEMPLATES[o.kind] ? [o.kind] : (TOPIC_KINDS[o.topic] || ERROR_KINDS);
  for (let tries = 0; tries < 30; tries++) {
    const kind = pool[Math.floor(rand() * pool.length)];
    const r = TEMPLATES[kind](rand);
    if (!r || eq(r.answer, r.wrongAnswer)) continue;
    return { kind, ...r, answer: fracText(r.answer), wrongAnswer: fracText(r.wrongAnswer), mistake: misconceptionById(kind) };
  }
  return null;
}

export { eq as sameFraction };
