// Khalfoun 3.35: two new live scenes. Same contract as core/maths-scenes.js: pure, each beat says what
// moves (op), how long (ms), what Khalfoun says, and the whole state after it.
//   factors  «شجرة العوامل»: a number splits into its smallest prime and the rest, branch by branch.
//   rounding «مصعد التقريب»: the number is a floor in a building; the lift goes to the nearer whole floor.

import { numWord } from './maths-scenes.js';

export const TEACH_KINDS = ['factors', 'rounding'];
export const TEACH_NAMES = { factors: 'شجرة العوامل', rounding: 'مصعد التقريب' };

const fail = (error) => ({ ok: false, error });
function beatsFrom(base) {
  const beats = [];
  const push = (b, patch = {}) => { const prev = beats.at(-1)?.state || base; beats.push({ ...b, state: { ...prev, ...patch } }); };
  return { beats, push };
}
const surprise = (o, name, react) => (o.calm ? {} : { surprise: name, ...(react ? { react } : {}) });

/** The splits of n: [[value, prime, rest], …] with the smallest prime first. */
export function factorSplits(n) {
  const out = [];
  let v = n;
  while (v > 1) {
    let p = 2;
    while (p * p <= v && v % p) p += 1;
    if (p * p > v) p = v;
    if (p === v) break;
    out.push([v, p, v / p]);
    v /= p;
  }
  return out;
}
/** n as primes with powers, e.g. 2³ × 3 (as plain text for the board). */
export function primeText(n) {
  const counts = new Map();
  let v = n;
  for (let p = 2; p * p <= v; p += 1) while (v % p === 0) { counts.set(p, (counts.get(p) || 0) + 1); v /= p; }
  if (v > 1) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts].map(([p, c]) => (c > 1 ? `${p}^${c}` : String(p))).join(' × ');
}

function factorsScene(data, o) {
  const n = Number(data.n);
  if (!Number.isInteger(n) || n < 4 || n > 500) return fail('شجرة العوامل: عدد صحيح من ٤ إلى ٥٠٠.');
  const splits = factorSplits(n);
  if (!splits.length) return fail(`${numWord(n, o)} عدد أولي: ما له شجرة.`);
  if (splits.length > 7) return fail('العدد له عوامل كثير، اختار عدد أصغر.');
  const N = (v) => numWord(v, o);
  const { beats, push } = beatsFrom({ n, splits, shown: 0, ring: 0, done: 0 });
  push({ op: 'show', ms: 1800, anim: 'present', say: `عندنا ${N(n)}: نفككه لين ما يبقى إلا أعداد أولية 🌳` });
  splits.forEach(([v, p, rest], i) => {
    push({
      op: 'split', ms: 2400, anim: i === 0 ? 'point_right' : 'explain_hands',
      ask: i === 0 ? `${N(v)} ينقسم على كم؟ 🤔` : undefined,
      ...(i === splits.length - 1 ? surprise(o, 'bounce', { at: 0.7, anim: 'amazed' }) : {}),
      say: `${N(v)} = ${N(p)} × ${N(rest)}، و${N(p)} أولي نحوّطه`,
    }, { shown: i + 1, ring: i + 1 });
  });
  push({ op: 'done', ms: 2600, anim: 'celebrate', emotion: 'happy', say: `${N(n)} = ${primeText(n).replace(/\d+/g, (d) => N(Number(d))).replace(/\^/g, ' أس ')} ✔️` }, { done: 1 });
  return { ok: true, kind: 'factors', title: `${TEACH_NAMES.factors}: ${N(n)}`, beats };
}

const STEPS = [1000, 100, 10, 1, 0.1, 0.01];
const TO_AR = { 1000: 'لأقرب ألف', 100: 'لأقرب مية', 10: 'لأقرب عشرة', 1: 'لأقرب عدد صحيح', 0.1: 'لأقرب جزء من عشرة', 0.01: 'لأقرب جزء من مية' };
const fix = (v) => Math.round(v * 1e6) / 1e6;

function roundingScene(data, o) {
  const value = Number(data.value); const to = Number(data.to ?? 10);
  if (!STEPS.includes(to)) return fail('التقريب: لأقرب ١٠٠٠ أو ١٠٠ أو ١٠ أو ١ أو ٠٫١ أو ٠٫٠١.');
  if (!Number.isFinite(value) || value < 0 || value > 1e6) return fail('العدد من ٠ إلى مليون.');
  const lower = fix(Math.floor(fix(value / to)) * to); const upper = fix(lower + to);
  if (fix(value) === lower) return fail(`${numWord(value, o)} أصلاً مقرّب ${TO_AR[to]}.`);
  const mid = fix((lower + upper) / 2);
  const up = fix(value) >= mid; const target = up ? upper : lower;
  const N = (v) => numWord(v, o);
  const { beats, push } = beatsFrom({ value, to, lower, upper, mid, target, at: value, half: 0, done: 0 });
  push({ op: 'show', ms: 2000, anim: 'present', say: `${N(value)} واقف بين الدور ${N(lower)} والدور ${N(upper)} 🛗` });
  push({ op: 'half', ms: 2200, anim: 'teacher_point', ask: 'المصعد بيطلع ولا ينزل؟ 🤔', say: `النص بينهم ${N(mid)}` }, { half: 1 });
  push({
    op: 'ride', ms: 2600, anim: up ? 'point_up' : 'point_down', ...surprise(o, up ? 'bounce' : 'slip', { at: 0.85, anim: 'amazed' }),
    say: fix(value) === mid ? `بالضبط في النص، والقاعدة: يطلع للـ${N(upper)}` : `${N(value)} ${up ? 'فوق' : 'تحت'} النص، فيروح ${up ? 'فوق' : 'تحت'} للـ${N(target)}`,
  }, { at: target });
  push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `${N(value)} ${TO_AR[to]} ≈ ${N(target)} ✔️` }, { done: 1 });
  return { ok: true, kind: 'rounding', title: `${TEACH_NAMES.rounding}: ${N(value)} ${TO_AR[to]}`, beats };
}

export function buildTeachScene(kind, data = {}, o = {}) {
  if (kind === 'factors') return factorsScene(data, o);
  if (kind === 'rounding') return roundingScene(data, o);
  return fail('ما أعرف هالنوع من الشرح.');
}
