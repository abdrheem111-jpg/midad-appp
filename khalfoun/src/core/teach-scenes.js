// Khalfoun 3.35: two new live scenes. Same contract as core/maths-scenes.js: pure, each beat says what
// moves (op), how long (ms), what Khalfoun says, and the whole state after it.
//   factors  «شجرة العوامل»: a number splits into its smallest prime and the rest, branch by branch.
//   rounding «مصعد التقريب»: the number is a floor in a building; the lift goes to the nearer whole floor.

import { numWord } from './maths-scenes.js';

export const TEACH_KINDS = ['factors', 'rounding', 'galton', 'meanbeam', 'falaj'];
export const TEACH_NAMES = { factors: 'شجرة العوامل', rounding: 'مصعد التقريب', galton: 'لوح جالتون', meanbeam: 'الوسط ميزان', falaj: 'خزان الفلج' };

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
  if (fix(value) === lower) return fail(`${numWord(value, o, 6)} أصلاً مقرّب ${TO_AR[to]}.`);
  const mid = fix((lower + upper) / 2);
  const up = fix(value) >= mid; const target = up ? upper : lower;
  const N = (v) => numWord(v, o, 6); // the number itself: cut to two decimals, 3.146 would stand on its own floor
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

// ------------------------------------------------------------------ 3.36 «مختبرات تنلمس»

/** A small seeded random, so «عيدها» shows the same balls falling. */
function seededRand(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
/** n choose k. */
export function choose(n, k) { let r = 1; for (let i = 1; i <= k; i += 1) r = (r * (n - k + i)) / i; return Math.round(r); }

/** The balls of a Galton board: each ball's path (0 = left, 1 = right at each row) and the bin counts. */
export function galtonDrop(rows, balls, seed = 1) {
  const rand = seededRand(seed);
  const paths = []; const bins = Array(rows + 1).fill(0);
  for (let b = 0; b < balls; b += 1) { const p = Array.from({ length: rows }, () => (rand() < 0.5 ? 0 : 1)); paths.push(p); bins[p.reduce((a, c) => a + c, 0)] += 1; }
  return { paths, bins };
}

function galtonScene(data, o) {
  const rows = Number(data.rows ?? 6); const balls = Number(data.balls ?? 60);
  if (!Number.isInteger(rows) || rows < 3 || rows > 10) return fail('لوح جالتون: من ٣ إلى ١٠ صفوف.');
  if (!Number.isInteger(balls) || balls < 10 || balls > 200) return fail('الكرات: من ١٠ إلى ٢٠٠.');
  const { paths, bins } = galtonDrop(rows, balls, Number(data.seed ?? 7));
  const N = (v) => numWord(v, o);
  const mid = Math.floor(rows / 2);
  const most = bins.indexOf(Math.max(...bins));
  const { beats, push } = beatsFrom({ rows, balls, paths, bins, dropped: 0, curve: 0 });
  push({ op: 'show', ms: 2000, anim: 'present', say: `لوح فيه ${N(rows)} صفوف مسامير: كل كرة عند كل مسمار تروح يمين أو يسار، نص ونص 🎯` });
  push({ op: 'drop', ms: 3200, anim: 'point_down', ask: 'وين بتتجمع أكثر الكرات؟ 🤔', say: 'نرمي أول عشر كرات…' }, { dropped: 10 });
  push({ op: 'drop', ms: 5200, anim: 'amazed', ...surprise(o, 'bounce', { at: 0.8, anim: 'amazed' }), say: `ونكمل لين ${N(balls)} كرة` }, { dropped: balls });
  push({ op: 'curve', ms: 3200, anim: 'explain_hands', say: `أكثر الكرات تجمعت ${Math.abs(most - rows / 2) <= 1 ? 'قرب النص' : 'هالمرة بعيد شوي عن النص'} (الخانة ${N(most + 1)}): طرق الوصول للنص أكثر، ${N(choose(rows, mid))} طريق مقابل طريق واحد للطرف` }, { curve: 1 });
  push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: 'هذا شكل الجرس: الصدفة لها نظام ✔️' });
  return { ok: true, kind: 'galton', title: `${TEACH_NAMES.galton}: ${N(rows)} صفوف، ${N(balls)} كرة`, beats };
}

function meanbeamScene(data, o) {
  const values = (data.values || []).map(Number);
  if (values.length < 2 || values.length > 8 || !values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100)) return fail('الوسط ميزان: من ٢ إلى ٨ قيم بين ٠ و١٠٠.');
  const sum = values.reduce((a, c) => a + c, 0); const mean = Math.round((sum / values.length) * 100) / 100;
  const lo = Math.min(...values); const hi = Math.max(...values);
  if (hi === lo) return fail('كل القيم نفس الشي: الوسط هو نفسه.');
  const N = (v) => numWord(v, o);
  const { beats, push } = beatsFrom({ values, mean, lo, hi, pivot: (lo + hi) / 2, shown: 0, dist: 0 });
  push({ op: 'show', ms: 2000, anim: 'present', say: `كل قيمة ثقل على مسطرة: ${values.map(N).join('، ')}` }, { shown: values.length });
  const middle = (lo + hi) / 2;
  push({ op: 'tilt', ms: 2600, anim: 'balance', ask: 'وين نحط الركيزة عشان تتوازن؟ 🤔', ...surprise(o, 'wobble', { at: 0.5, anim: 'shiver' }), say: Math.abs(middle - mean) < 1e-9 ? `في نص المسطرة (${N(middle)}) بالضبط تتوازن هالمرة!` : `لو حطيناها في نص المسطرة (${N(middle)}) تميل لجهة ${mean > middle ? 'الكبار' : 'الصغار'}…` });
  push({ op: 'slide', ms: 3000, anim: 'point_right', say: `نزحلق الركيزة لين تتوازن: عند ${N(mean)}` }, { pivot: mean });
  push({ op: 'dist', ms: 3200, anim: 'explain_hands', say: 'المسافات يمين الركيزة تساوي المسافات يسارها: هذا معنى الوسط الحسابي' }, { dist: 1 });
  push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `${values.map(N).join(' + ')} = ${N(sum)}، ÷ ${N(values.length)} = ${N(mean)} ✔️` });
  return { ok: true, kind: 'meanbeam', title: `${TEACH_NAMES.meanbeam}: ${values.map(N).join('، ')}`, beats };
}

function falajScene(data, o) {
  const capacity = Number(data.capacity); const rate = Number(data.rate); const start = Number(data.start ?? 0);
  if (!Number.isFinite(capacity) || capacity < 10 || capacity > 100000) return fail('سعة الخزان: من ١٠ إلى ١٠٠٠٠٠ لتر.');
  if (!Number.isFinite(rate) || rate <= 0 || rate > capacity) return fail('الفلج يصب لترات موجبة في الدقيقة، أقل من سعة الخزان.');
  if (!Number.isFinite(start) || start < 0 || start >= capacity) return fail('الماء اللي في الخزان أول: من ٠ لأقل من السعة.');
  const minutes = Math.round(((capacity - start) / rate) * 100) / 100;
  const N = (v) => numWord(v, o);
  const { beats, push } = beatsFrom({ capacity, rate, start, level: start, t: 0, minutes, eq: 0 });
  push({ op: 'show', ms: 2000, anim: 'present', say: `خزان سعته ${N(capacity)} لتر${start ? `، فيه ${N(start)} لتر` : ' فاضي'}، والفلج يصب ${N(rate)} لتر كل دقيقة 💧` });
  const t1 = Math.min(minutes, Math.max(1, Math.round(minutes / 3)));
  push({ op: 'fill', ms: 2800, anim: 'pour', ask: `بعد ${N(t1)} دقيقة كم بيصير فيه؟ 🤔`, say: `بعد ${N(t1)} دقيقة: ${N(start)} + ${N(rate)} × ${N(t1)} = ${N(start + rate * t1)} لتر` }, { level: start + rate * t1, t: t1 });
  push({ op: 'eq', ms: 3000, anim: 'explain_hands', say: `الماء بعد ن دقيقة = ${N(start)} + ${N(rate)}ن` }, { eq: 1 });
  push({ op: 'fill', ms: 3400, anim: 'amazed', ...surprise(o, 'bounce', { at: 0.9, anim: 'amazed' }), say: `يتعبّى لما ${N(start)} + ${N(rate)}ن = ${N(capacity)}، يعني ن = ${N(minutes)} دقيقة` }, { level: capacity, t: minutes });
  push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `الخزان امتلى بعد ${N(minutes)} دقيقة ✔️` });
  return { ok: true, kind: 'falaj', title: `${TEACH_NAMES.falaj}: ${N(capacity)} لتر`, beats };
}

export function buildTeachScene(kind, data = {}, o = {}) {
  if (kind === 'factors') return factorsScene(data, o);
  if (kind === 'rounding') return roundingScene(data, o);
  if (kind === 'galton') return galtonScene(data, o);
  if (kind === 'meanbeam') return meanbeamScene(data, o);
  if (kind === 'falaj') return falajScene(data, o);
  return fail('ما أعرف هالنوع من الشرح.');
}
