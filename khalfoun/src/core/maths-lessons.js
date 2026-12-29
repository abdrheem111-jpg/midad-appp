// Khalfoun 3.18: a library of more than 1000 interactive maths lessons for Omani school maths (grades
// 1–12). Each TOPIC (core/maths-curriculum below) has one parametric TEMPLATE; each parameter set is
// one lesson:
//   - a live scene (core/live-scenes.js + core/maths-scenes.js) where little helpers act the idea out,
//   - a worked example: lines of maths in the board's own plain form, with the reason for each line,
//   - a quick check question for the class with four choices (one right, three common mistakes),
//   - `verify`: every claimed answer as {task, expr, expect}, checked in JavaScript
//     (core/maths-verify.js) and by SymPy (main/math/) — tests/maths-lessons.test.js runs them all.
// Topic names follow the Arabic wording of the Omani (Cambridge-partnered) books where we know it;
// `uncertain: true` marks a name or grade placement we could not confirm.
// Pure and deterministic: the same id is always the same lesson.

import { linearSteps } from './live-scenes.js';
import { graphText, graphValue, termOf, matrixResult, CHANCE_COLORS, fracText } from './maths-scenes.js';
import { apply as applyT } from './transform2d.js';
import { KIT } from './om-kit.js';
import { lessonOfTopic } from './curriculum-om-9-10.js';
import { om9a } from './maths-lessons-om9a.js';
import { om9b } from './maths-lessons-om9b.js';
import { om9c } from './maths-lessons-om9c.js';
import { om9d } from './maths-lessons-om9d.js';
import { om9e } from './maths-lessons-om9e.js';
import { om9f } from './maths-lessons-om9f.js';
import { om10a } from './maths-lessons-om10a.js';
import { om10b } from './maths-lessons-om10b.js';
import { om10c } from './maths-lessons-om10c.js';
import { om10d } from './maths-lessons-om10d.js';
import { om10e } from './maths-lessons-om10e.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
export const GRADE_NAMES = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const r2 = (v) => Math.round(v * 100) / 100;
const range = (a, b, s = 1) => { const o = []; for (let i = a; s > 0 ? i <= b : i >= b; i += s) o.push(i); return o; };
/** Evenly picks n items from a list (deterministic), keeping the order. */
function spread(list, n) {
  if (list.length <= n) return list;
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(list[Math.floor((i * list.length) / n)]);
  return out;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/** A value as the board's maths text: integers, «3/4», or 2 decimals. */
export function show(v) {
  if (Number.isInteger(v)) return String(v);
  for (let d = 2; d <= 12; d += 1) { const n = Math.round(v * d); if (Math.abs(n / d - v) < 1e-9) return fracText(n, d); }
  return String(r2(v));
}
const neg = (v) => (v < 0 ? `(${v})` : String(v));
const sgn = (v) => (v < 0 ? `- ${Math.abs(v)}` : `+ ${v}`);
const pt = (p) => `(${p.x}, ${p.y})`;
const ptw = (p) => `(${p.x}، ${p.y})`;
/** «المثلث القائم (١، ١)»: what the shape is and its first vertex, for a title. */
function shapeTitle(pts) {
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const dot = (o, a, b) => (a.x - o.x) * (b.x - o.x) + (a.y - o.y) * (b.y - o.y);
  const n = pts.length; const sides = pts.map((p, i) => d2(p, pts[(i + 1) % n]));
  const right = pts.map((p, i) => dot(p, pts[(i + n - 1) % n], pts[(i + 1) % n]) === 0);
  let name;
  if (n === 3) name = right.some(Boolean) ? (new Set(sides).size < 3 ? 'المثلث القائم المتساوي الساقين' : 'المثلث القائم') : new Set(sides).size < 3 ? 'المثلث المتساوي الساقين' : 'المثلث';
  else if (right.every(Boolean)) name = new Set(sides).size === 1 ? 'المربع' : 'المستطيل';
  else if (sides[0] === sides[2] && sides[1] === sides[3]) name = 'متوازي الأضلاع';
  else name = 'الشكل الرباعي';
  return `${name} ${ptw(pts[0])}`;
}

/** «3/4», «8π», «-2» as [top, bottom, what is after]; null when it is not one number. */
const partsOf = (c) => { const m = /^(-?\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?(π?)$/.exec(c); return m ? [Number(m[1]), Number(m[2] || 1), m[3]] : null; };
/** The same choice for the class: the same text, or the same value (1/2 and 2/4). */
function sameChoice(a, b) {
  const p = partsOf(a); const q = partsOf(b);
  return a === b || Boolean(p && q && p[2] === q[2] && Math.abs(p[0] / p[1] - q[0] / q[1]) < 1e-9);
}
/** Four choices: the answer and three plausible mistakes (all of different value), placed by the lesson's seed. */
function choices(answer, wrongs, seed) {
  const a = String(answer);
  const out = [a];
  const take = (s) => { if (out.length < 4 && s && s !== 'NaN' && !out.some((o) => sameChoice(o, s))) out.push(s); };
  for (const w of wrongs) take(String(w));
  const p = partsOf(a);
  for (let k = 1; p && k < 20; k += 1) { // still missing: numbers near the answer
    if (p[1] === 1) { const n = p[0] + (k % 2 ? k : -k); if (n > 0 || !p[2]) take(`${show(n)}${p[2]}`); }
    else for (const [t, b] of [[p[0], p[1] + k], [p[0] + 1, p[1] + k]]) if (p[0] > p[1] || t < b) take(`${fracText(t, b)}${p[2]}`); // (a part of a whole stays less than one)
  }
  for (const s of ['ولا واحد من هذي', 'ما نقدر نعرف']) take(s);
  const R = rng(seed); const order = out.map((c) => ({ c, k: R() })).sort((x, y) => x.k - y.k).map((x) => x.c);
  return { choices: order, answer: order.indexOf(a) };
}

const NAMES = ['أحمد', 'سالم', 'مريم', 'فاطمة', 'خالد', 'عائشة', 'يوسف', 'شيخة', 'حمد', 'ريم', 'سعيد', 'أمل'];
const ITEMS = ['تمرات', 'حلاوات', 'أقلام', 'كتب', 'برتقالات', 'كرات'];
const TOPICS_DATA = [
  ['الفواكه المفضلة', ['موز', 'منقا', 'تفاح', 'عنب']], ['الرياضة المفضلة', ['قدم', 'سباحة', 'جري', 'سلة']],
  ['وسيلة الوصول للمدرسة', ['باص', 'سيارة', 'مشي', 'دراجة']], ['الطيور في الحديقة', ['حمام', 'عصفور', 'غراب', 'نورس']],
  ['الأيام الممطرة', ['محرم', 'صفر', 'ربيع', 'رجب']], ['الكتب المقروءة', ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء']],
];

// ------------------------------------------------------------------ the templates

/**
 * One template per topic. params(): the parameter sets; build(p) → the lesson body.
 * @typedef {{id: string, grade: number, unit: string, name: string, aliases?: string[], uncertain?: boolean,
 *   params: () => object[], build: (p: object) => object}} Template
 */
const T = [];
const add = (t) => T.push(t);

// ---------- grade 1
add({
  id: 'g1-count', grade: 1, unit: 'الأعداد حتى ١٠٠', name: 'العشرات والآحاد', aliases: ['العد', 'الاعداد حتى ١٠٠', 'عشرات وآحاد'],
  params: () => spread(range(12, 99).filter((n) => n % 10), 22).map((n) => ({ n })),
  build: ({ n }) => {
    const t = Math.floor(n / 10); const u = n % 10;
    return {
      title: `العدد ${n}: عشرات وآحاد`, goal: 'نعرف كم عشرة وكم واحد في العدد',
      scene: { kind: 'place', data: { n } },
      example: { q: `${n} = ? × 10 + ?`, steps: [{ expr: `${n}`, why: 'العدد' }, { expr: `${t} × 10 + ${u}`, why: `${t} حزم عشرات و ${u} آحاد` }, { expr: `${t * 10} + ${u} = ${n}`, why: 'نجمعها ونتأكد' }], verify: { task: 'evaluate', expr: `${t}*10 + ${u}`, expect: n } },
      check: { q: `كم عشرة في العدد ${n}؟`, verify: { task: 'evaluate', expr: `(${n} - ${u})/10`, expect: t }, answer: String(t), wrong: [u, n, t + 1] },
    };
  },
});
add({
  id: 'g1-add20', grade: 1, unit: 'الجمع والطرح', name: 'الجمع ضمن ٢٠', aliases: ['الجمع', 'جمع'],
  params: () => { const o = []; for (let a = 2; a <= 12; a += 1) for (let b = 2; b <= 8; b += 1) if (a + b <= 20) o.push({ a, b }); return spread(o, 24); },
  build: ({ a, b }) => ({
    title: `${a} + ${b} على خط الأعداد`, goal: 'نجمع بالقفز يمين على خط الأعداد',
    scene: { kind: 'numberline', data: { start: a, steps: [b] } },
    example: { q: `${a} + ${b}`, steps: [{ expr: `${a} + ${b}`, why: 'نبدأ من العدد الأكبر' }, { expr: `${a} + ${b} = ${a + b}`, why: `نقفز ${b} قفزات يمين` }], verify: { task: 'evaluate', expr: `${a} + ${b}`, expect: a + b } },
    check: { q: `وكم ${b} + ${a}؟`, verify: { task: 'evaluate', expr: `${b} + ${a}`, expect: a + b }, answer: String(a + b), wrong: [a + b - 1, a + b + 1, Math.abs(a - b)] },
  }),
});
add({
  id: 'g1-sub20', grade: 1, unit: 'الجمع والطرح', name: 'الطرح ضمن ٢٠', aliases: ['الطرح', 'طرح'],
  params: () => { const o = []; for (let a = 10; a <= 20; a += 1) for (let b = 2; b <= 9; b += 1) if (a - b >= 1) o.push({ a, b }); return spread(o, 24); },
  build: ({ a, b }) => ({
    title: `${a} − ${b} على خط الأعداد`, goal: 'نطرح بالقفز يسار',
    scene: { kind: 'numberline', data: { start: a, steps: [-b] } },
    example: { q: `${a} - ${b}`, steps: [{ expr: `${a} - ${b}`, why: `نبدأ من ${a}` }, { expr: `${a} - ${b} = ${a - b}`, why: `نقفز ${b} قفزات يسار` }], verify: { task: 'evaluate', expr: `${a} - ${b}`, expect: a - b } },
    check: { q: `${a - b} + ${b} = ؟`, verify: { task: 'evaluate', expr: `${a - b} + ${b}`, expect: a }, answer: String(a), wrong: [a - 1, a + 1, a - b] },
  }),
});
add({
  id: 'g1-story', grade: 1, unit: 'الجمع والطرح', name: 'مسائل قصصية', aliases: ['قصه', 'مسائل لفظيه', 'مساله قصصيه'],
  params: () => { const o = []; for (let s = 7; s <= 15; s += 1) for (let g = 2; g <= 4; g += 1) o.push({ s, g, e: (s + g) % 3 + 1 }); return spread(o, 22); },
  build: ({ s, g, e }) => {
    const i = (s * 3 + g) % NAMES.length; const a = NAMES[i]; const b = NAMES[(i + 5) % NAMES.length]; const item = ITEMS[(s + g) % ITEMS.length];
    return {
      title: `قصة: عند ${a} ${s} ${item}`, goal: 'نحوّل القصة إلى جمع وطرح',
      scene: { kind: 'story', data: { actors: [a, b], item, start: s, events: [{ op: 'give', n: g, to: 1 }, { op: 'eat', n: e }] } },
      example: { q: `${s} - ${g} - ${e}`, steps: [{ expr: `${s} - ${g} - ${e}`, why: `عطى ${b} ${g}، وراح ${e}` }, { expr: `${s - g} - ${e}`, why: 'من اليمين لليسار' }, { expr: `${s - g - e}`, why: `باقي عند ${a}` }], verify: { task: 'evaluate', expr: `${s} - ${g} - ${e}`, expect: s - g - e } },
      check: { q: `كم صار عند ${b}؟`, verify: { task: 'evaluate', expr: `0 + ${g}`, expect: g }, answer: String(g), wrong: [s - g, e, g + e] },
    };
  },
});

// ---------- grade 2
add({
  id: 'g2-place', grade: 2, unit: 'الأعداد حتى ١٠٠٠', name: 'القيمة المنزلية (المئات)', aliases: ['القيمه المنزليه', 'المئات', 'منازل العدد'],
  params: () => spread(range(101, 999).filter((n) => n % 10 && Math.floor(n / 10) % 10 && new Set(String(n)).size === 3), 24).map((n) => ({ n })),
  build: ({ n }) => {
    const h = Math.floor(n / 100); const t = Math.floor(n / 10) % 10; const u = n % 10;
    return {
      title: `القيمة المنزلية للعدد ${n}`, goal: 'مئات وعشرات وآحاد',
      scene: { kind: 'place', data: { n } },
      example: { q: `${n} = ?`, steps: [{ expr: `${n}`, why: 'العدد' }, { expr: `${h} × 100 + ${t} × 10 + ${u}`, why: 'نفكه حسب المنازل' }, { expr: `${h * 100} + ${t * 10} + ${u}`, why: 'الصيغة الممتدة' }], verify: { task: 'evaluate', expr: `${h}*100 + ${t}*10 + ${u}`, expect: n } },
      check: { q: `قيمة الرقم ${t} في العدد ${n}؟`, verify: { task: 'evaluate', expr: `${t}*10`, expect: t * 10 }, answer: String(t * 10), wrong: [t, t * 100, h * 10] },
    };
  },
});
add({
  id: 'g2-groups', grade: 2, unit: 'الضرب والقسمة', name: 'الضرب مجموعات متساوية', aliases: ['الضرب', 'مجموعات متساويه', 'الجمع المتكرر'],
  params: () => { const o = []; for (let r = 2; r <= 5; r += 1) for (let c = 2; c <= 6; c += 1) o.push({ r, c }); return o; },
  build: ({ r, c }) => ({
    title: `${r} × ${c} بالتمر`, goal: 'الضرب جمع متكرر',
    scene: { kind: 'array', data: { rows: r, cols: c } },
    example: { q: `${r} × ${c}`, steps: [{ expr: `${r} × ${c}`, why: `${r} صفوف، في كل صف ${c}` }, { expr: Array(r).fill(c).join(' + '), why: 'جمع متكرر' }, { expr: `${r * c}`, why: 'المجموع' }], verify: { task: 'evaluate', expr: `${r}*${c}`, expect: r * c } },
    check: { q: `${c} × ${r} = ؟`, verify: { task: 'evaluate', expr: `${c}*${r}`, expect: r * c }, answer: String(r * c), wrong: [r + c, r * c + r, r * c - c] },
  }),
});
add({
  id: 'g2-fractions', grade: 2, unit: 'الكسور', name: 'الكسور البسيطة', aliases: ['الكسور', 'نص وربع', 'الكسر'],
  params: () => { const o = []; for (const d of [2, 3, 4, 5, 6, 8]) for (let n = 1; n < d; n += 1) o.push({ n, d }); return spread(o, 22); },
  build: ({ n, d }) => {
    const k = 2 + ((n + d) % 3); const whole = d * k;
    return {
      title: `الكسر ${n}/${d} بالخبز`, goal: 'البسط والمقام',
      scene: { kind: 'fraction', data: { n, d } },
      example: { q: `${n}/${d} × ${whole}`, steps: [{ expr: `${n}/${d} من ${whole}`, why: `نقسم ${whole} على ${d} مجموعات` }, { expr: `${whole} ÷ ${d} = ${k}`, why: 'المجموعة الوحدة' }, { expr: `${n} × ${k} = ${n * k}`, why: `ناخذ ${n} مجموعات` }], verify: { task: 'evaluate', expr: `${n}/${d} * ${whole}`, expect: n * k } },
      check: { q: `أكلنا ${n}/${d} من الخبزة، كم الباقي؟`, verify: { task: 'evaluate', expr: `1 - ${n}/${d}`, expect: (d - n) / d }, answer: show((d - n) / d), wrong: [`${n}/${d}`, `${d - n}/${n}`, `1/${d}`] },
    };
  },
});
add({
  id: 'g2-patterns', grade: 2, unit: 'الأنماط', name: 'الأنماط العددية', aliases: ['الانماط', 'نمط', 'العد بالقفز'],
  params: () => { const o = []; for (let a = 1; a <= 8; a += 1) for (const d of [2, 3, 5]) o.push({ a, d }); return spread(o, 22); },
  build: ({ a, d }) => ({
    title: `النمط ${a}، ${a + d}، ${a + 2 * d}…`, goal: 'نكتشف قاعدة النمط',
    scene: { kind: 'pattern', data: { mode: 'arith', a, d, n: 10 } },
    example: { q: `${a}, ${a + d}, ${a + 2 * d}, ?, ?`, steps: [{ expr: `${a + d} - ${a} = ${d}`, why: 'الفرق بين كل عددين' }, { expr: `${a + 2 * d} + ${d} = ${a + 3 * d}`, why: 'الرابع' }, { expr: `${a + 3 * d} + ${d} = ${a + 4 * d}`, why: 'الخامس' }], verify: { task: 'evaluate', expr: `${a} + 4*${d}`, expect: a + 4 * d } },
    check: { q: 'كم العدد السادس؟', verify: { task: 'evaluate', expr: `${a} + 5*${d}`, expect: a + 5 * d }, answer: String(a + 5 * d), wrong: [a + 6 * d, a + 4 * d, 6 * d] },
  }),
});

// ---------- grade 3
add({
  id: 'g3-times', grade: 3, unit: 'الضرب والقسمة', name: 'جداول الضرب', aliases: ['جدول الضرب', 'حقائق الضرب'],
  params: () => { const o = []; for (let r = 6; r <= 9; r += 1) for (let c = 3; c <= 9; c += 1) o.push({ r, c }); return spread(o, 24); },
  build: ({ r, c }) => ({
    title: `جدول ${r}: ${r} × ${c}`, goal: 'نحفظ الجدول بالفهم',
    scene: { kind: 'array', data: { rows: r, cols: c } },
    example: { q: `${r} × ${c}`, steps: [{ expr: `${r} × ${c} = ${r} × ${c - 1} + ${r}`, why: 'نستعمل حقيقة نعرفها' }, { expr: `${r * (c - 1)} + ${r}`, why: '' }, { expr: `${r * c}`, why: 'الناتج' }], verify: { task: 'evaluate', expr: `${r}*${c}`, expect: r * c } },
    check: { q: `${r * c} ÷ ${r} = ؟`, verify: { task: 'evaluate', expr: `${r * c}/${r}`, expect: c }, answer: String(c), wrong: [r, c + 1, r * c - r] },
  }),
});
add({
  id: 'g3-divide', grade: 3, unit: 'الضرب والقسمة', name: 'القسمة', aliases: ['القسمه', 'التوزيع بالتساوي'],
  params: () => { const o = []; for (let r = 2; r <= 9; r += 1) for (let c = 2; c <= 9; c += 1) if ((r * 7 + c) % 3 === 0) o.push({ r, c }); return spread(o, 22); },
  build: ({ r, c }) => ({
    title: `${r * c} ÷ ${r} بالتمر`, goal: 'القسمة توزيع بالتساوي',
    scene: { kind: 'array', data: { rows: r, cols: c } },
    example: { q: `${r * c} ÷ ${r}`, steps: [{ expr: `${r * c} ÷ ${r}`, why: `نوزع ${r * c} على ${r} صفوف` }, { expr: `${r} × ? = ${r * c}`, why: 'نفكر بالضرب' }, { expr: `${r * c} ÷ ${r} = ${c}`, why: 'في كل صف' }], verify: { task: 'evaluate', expr: `${r * c}/${r}`, expect: c } },
    check: { q: `${r * c} ÷ ${c} = ؟`, verify: { task: 'evaluate', expr: `${r * c}/${c}`, expect: r }, answer: String(r), wrong: [c, r + 1, r * c - c] },
  }),
});
add({
  id: 'g3-equivalent', grade: 3, unit: 'الكسور', name: 'الكسور المتكافئة', aliases: ['كسور متكافئه', 'تبسيط الكسور'],
  params: () => { const o = []; for (const d of [2, 3, 4, 5, 6]) for (let n = 1; n < d; n += 1) if (gcd(n, d) === 1) for (const k of [2, 3]) o.push({ n, d, k }); return spread(o, 22); },
  build: ({ n, d, k }) => ({
    title: `${n}/${d} = ${n * k}/${d * k}`, goal: 'نفس الكمية بقطع أصغر',
    scene: { kind: 'fraction', data: { n, d } },
    example: { q: `${n * k}/${d * k} = ?`, steps: [{ expr: `${n * k}/${d * k}`, why: 'الكسر' }, { expr: `(${n * k} ÷ ${k})/(${d * k} ÷ ${k})`, why: `نقسم البسط والمقام على ${k}` }, { expr: `${n}/${d}`, why: 'أبسط صورة' }], verify: { task: 'evaluate', expr: `${n * k}/${d * k}`, expect: n / d } },
    check: { q: `${n}/${d} = ?/${d * (k + 1)}`, verify: { task: 'evaluate', expr: `${n}/${d} * ${d * (k + 1)}`, expect: n * (k + 1) }, answer: String(n * (k + 1)), wrong: [n + k + 1, n * k, d * (k + 1) - n] },
  }),
});
add({
  id: 'g3-perimeter', grade: 3, unit: 'القياس', name: 'المحيط', aliases: ['محيط المستطيل', 'المحيط'],
  params: () => { const o = []; for (let b = 3; b <= 12; b += 1) for (let h = 2; h <= 8; h += 2) if (b !== h) o.push({ b, h }); return spread(o, 22); },
  build: ({ b, h }) => ({
    title: `محيط مستطيل ${b} × ${h}`, goal: 'المحيط = مجموع الأضلاع',
    scene: { kind: 'area', data: { shape: 'rect', b, h } },
    example: { q: `محيط مستطيل ${b} و ${h}`, steps: [{ expr: `${b} + ${h} + ${b} + ${h}`, why: 'نلف حول الشكل' }, { expr: `2 × (${b} + ${h})`, why: 'الطول والعرض مرتين' }, { expr: `${2 * (b + h)}`, why: 'المحيط' }], verify: { task: 'evaluate', expr: `2*(${b} + ${h})`, expect: 2 * (b + h) } },
    check: { q: `محيط مربع ضلعه ${b}؟`, verify: { task: 'evaluate', expr: `4*${b}`, expect: 4 * b }, answer: String(4 * b), wrong: [b * b, 2 * b, 3 * b] },
  }),
});
add({
  id: 'g3-angles', grade: 3, unit: 'الهندسة', name: 'أنواع الزوايا', aliases: ['الزوايا', 'زاويه حاده', 'زاويه منفرجه', 'قياس الزوايا', 'المنقله'],
  params: () => spread([20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 115, 120, 130, 135, 140, 150, 160, 170], 24).map((deg) => ({ deg })),
  build: ({ deg }) => ({
    title: `زاوية ${deg}° بالمنقلة`, goal: 'حادة، قائمة، منفرجة',
    scene: { kind: 'angle', data: { deg, mode: 'measure' } },
    example: { q: `180 - ${deg}`, steps: [{ expr: `${deg}°`, why: 'الزاوية' }, { expr: `180 - ${deg}`, why: 'كم تحتاج لين تصير مستقيمة؟' }, { expr: `${180 - deg}°`, why: 'المكملة' }], verify: { task: 'evaluate', expr: `180 - ${deg}`, expect: 180 - deg } },
    check: { q: `كم تحتاج زاوية ${deg}° لين تصير لفة كاملة؟`, verify: { task: 'evaluate', expr: `360 - ${deg}`, expect: 360 - deg }, answer: String(360 - deg), wrong: [180 - deg, 360 + deg, 90 + deg] },
  }),
});
add({
  id: 'g3-bars', grade: 3, unit: 'البيانات', name: 'التمثيل بالأعمدة', aliases: ['الاعمده البيانيه', 'تمثيل البيانات', 'الرسم البياني بالاعمده'],
  params: () => { const o = []; for (let s = 0; s < 22; s += 1) { const R = rng(100 + s); o.push({ s, values: [0, 0, 0, 0].map(() => 2 + Math.floor(R() * 10)) }); } return o.filter((p) => new Set(p.values).size === 4); },
  build: ({ s, values }) => {
    const [topic, labels] = TOPICS_DATA[s % TOPICS_DATA.length];
    const tot = values.reduce((a, b) => a + b, 0); const mx = Math.max(...values); const mn = Math.min(...values);
    return {
      title: `${topic}: أعمدة (${values.join('، ')})`, goal: 'نقرأ الأعمدة ونقارن',
      scene: { kind: 'chart', data: { mode: 'bar', values, labels, topic } },
      example: { q: values.join(' + '), steps: [{ expr: values.join(' + '), why: 'نجمع الأعمدة' }, { expr: `${tot}`, why: 'المجموع كله' }], verify: { task: 'evaluate', expr: values.join(' + '), expect: tot } },
      check: { q: 'كم الفرق بين أطول عمود وأقصر عمود؟', verify: { task: 'evaluate', expr: `${mx} - ${mn}`, expect: mx - mn }, answer: String(mx - mn), wrong: [mx + mn, mx, mn] },
    };
  },
});

// ---------- grade 4
add({
  id: 'g4-frac-add', grade: 4, unit: 'الكسور', name: 'جمع الكسور المتشابهة المقام', aliases: ['جمع الكسور', 'جمع الكسور المتشابهه'],
  params: () => { const o = []; for (const d of [3, 4, 5, 6, 7, 8, 9, 10]) for (let n = 1; n < d - 1; n += 1) o.push({ n, d, a: Math.max(1, (d - n) % 4 || 1) }); return spread(o.filter((p) => p.n + p.a <= p.d + 2 && p.a <= p.d), 24); },
  build: ({ n, d, a }) => ({
    title: `${n}/${d} + ${a}/${d}`, goal: 'نجمع البسط والمقام ثابت',
    scene: { kind: 'fraction', data: { n, d, add: a } },
    example: { q: `${n}/${d} + ${a}/${d}`, steps: [{ expr: `${n}/${d} + ${a}/${d}`, why: 'نفس المقام' }, { expr: `(${n} + ${a})/${d}`, why: 'نجمع البسط بس' }, { expr: `${n + a}/${d}${gcd(n + a, d) > 1 || n + a >= d ? ` = ${show((n + a) / d)}` : ''}`, why: 'الناتج' }], verify: { task: 'evaluate', expr: `${n}/${d} + ${a}/${d}`, expect: (n + a) / d } },
    check: { q: `${n + a}/${d} - ${n}/${d} = ؟`, verify: { task: 'evaluate', expr: `${n + a}/${d} - ${n}/${d}`, expect: a / d }, answer: show(a / d), wrong: [`${a}/0`.replace('/0', ''), `${a}/${2 * d}`, show((n + a + n) / d)] },
  }),
});
add({
  id: 'g4-decimals', grade: 4, unit: 'الكسور العشرية', name: 'الأعشار والأجزاء من مئة', aliases: ['الكسور العشريه', 'الاعشار', 'العدد العشري'],
  params: () => spread(range(1, 9).flatMap((t) => [5, 25, 75].map((h) => ({ t, h }))), 22),
  build: ({ t, h }) => ({
    title: `${t}/10 و ${h}/100 كسور عشرية`, goal: 'الكسر العشري جزء من عشرة أو مية',
    scene: { kind: 'percent', data: { p: t * 10 } },
    example: { q: `${t}/10 = ?`, steps: [{ expr: `${t}/10`, why: `${t} أجزاء من ١٠` }, { expr: `0.${t}`, why: 'الرقم في منزلة الأعشار' }], verify: { task: 'evaluate', expr: `${t}/10`, expect: t / 10 } },
    check: { q: `${h}/100 = ؟`, verify: { task: 'evaluate', expr: `${h}/100`, expect: h / 100 }, answer: String(h / 100), wrong: [String(h / 10), String(h), `0.0${h % 10}`] },
  }),
});
add({
  id: 'g4-area', grade: 4, unit: 'القياس', name: 'مساحة المستطيل', aliases: ['المساحه', 'مساحه المستطيل', 'مساحه المربع'],
  params: () => { const o = []; for (let b = 2; b <= 12; b += 1) for (let h = 2; h <= 9; h += 1) if ((b + 2 * h) % 4 === 0 && b !== h) o.push({ b, h }); return spread(o, 22); },
  build: ({ b, h }) => ({
    title: `مساحة مستطيل ${b} × ${h}`, goal: 'المساحة = عدد المربعات',
    scene: { kind: 'area', data: { shape: 'rect', b, h } },
    example: { q: `${b} × ${h}`, steps: [{ expr: `الطول × العرض`.replace('الطول × العرض', `${b} × ${h}`), why: 'الطول × العرض' }, { expr: `${b * h}`, why: 'وحدة مربعة' }], verify: { task: 'evaluate', expr: `${b}*${h}`, expect: b * h } },
    check: { q: `مستطيل مساحته ${b * h} وطوله ${b}، كم عرضه؟`, verify: { task: 'evaluate', expr: `${b * h}/${b}`, expect: h }, answer: String(h), wrong: [b * h - b, b, h + 1] },
  }),
});
const SHAPES = [[[1, 1], [3, 1], [1, 3]], [[1, 1], [4, 1], [4, 2], [1, 2]], [[2, 1], [4, 2], [2, 3]], [[1, 2], [2, 4], [3, 2]], [[1, 1], [3, 1], [3, 3], [1, 3]], [[2, 1], [5, 1], [4, 3]]];
add({
  id: 'g4-reflect', grade: 4, unit: 'الهندسة', name: 'الانعكاس والتماثل', aliases: ['الانعكاس', 'التماثل', 'المرايه'],
  params: () => { const o = []; SHAPES.forEach((s, i) => ['y', 'x', { x: 0 }, { y: 0 }].slice(0, 4).forEach((line, j) => { if (j < 2 || (i + j) % 2) o.push({ s: i, line: typeof line === 'string' ? line : (line.x !== undefined ? 'x0' : 'y0') }); })); return o.map((p, k) => ({ ...p, line: p.line === 'x0' ? 'y' : p.line === 'y0' ? 'x' : p.line, shift: k })).slice(0, 20); },
  build: ({ s, line, shift }) => {
    const pts = SHAPES[s].map(([x, y]) => ({ x: x + (shift % 2), y: y + (shift % 3 === 0 ? 1 : 0) }));
    const T0 = { kind: 'reflect', line }; const img = pts.map((p) => applyT(T0, p));
    const ruleX = line === 'y' ? `-(${pts[0].x})` : `${pts[0].x}`; const ruleY = line === 'x' ? `-(${pts[0].y})` : `${pts[0].y}`;
    return {
      title: `انعكاس ${shapeTitle(pts)}${ptw(pts[1])} حول محور ${line === 'y' ? 'الصادات' : 'السينات'}`, goal: 'الصورة في المراية بنفس البعد',
      scene: { kind: 'transform', data: { points: pts.map((p) => [p.x, p.y]), t: T0 } },
      example: { q: `${pt(pts[0])} → ?`, steps: [{ expr: pt(pts[0]), why: 'الرأس الأول' }, { expr: line === 'y' ? '(x, y) → (-x, y)' : '(x, y) → (x, -y)', why: 'القاعدة' }, { expr: pt(img[0]), why: 'صورته' }], verify: [{ task: 'evaluate', expr: ruleX, expect: img[0].x }, { task: 'evaluate', expr: ruleY, expect: img[0].y }] },
      check: { q: `صورة ${pt(pts[1])}: كم الإحداثي ${line === 'y' ? 'السيني' : 'الصادي'}؟`, verify: { task: 'evaluate', expr: line === 'y' ? `-(${pts[1].x})` : `-(${pts[1].y})`, expect: line === 'y' ? img[1].x : img[1].y }, answer: String(line === 'y' ? img[1].x : img[1].y), wrong: [line === 'y' ? pts[1].x : pts[1].y, line === 'y' ? pts[1].y : pts[1].x, 0] },
    };
  },
});
add({
  id: 'g4-chance', grade: 4, unit: 'الاحتمال', name: 'الاحتمال: مؤكد وممكن ومستحيل', aliases: ['الاحتمال', 'العجله', 'مؤكد ومستحيل'],
  params: () => { const o = []; for (const parts of [[1, 1], [1, 2], [1, 3], [2, 2, 1], [3, 1], [2, 1, 1], [1, 1, 2], [3, 2, 1], [2, 2, 2, 2], [4, 1, 1], [1, 2, 3, 2], [3, 3, 2]]) for (let t = 0; t < Math.min(2, parts.length); t += 1) o.push({ parts, target: t }); return o.slice(0, 22); },
  build: ({ parts, target }) => {
    const tot = parts.reduce((a, b) => a + b, 0); const f = parts[target]; const other = target ? 0 : 1;
    return {
      title: `عجلة: احتمال اللون ${CHANCE_COLORS[target]} (${parts.join('، ')})`, goal: 'الاحتمال = المرغوب ÷ الكل',
      scene: { kind: 'chance', data: { mode: 'spinner', parts, target } },
      example: { q: `P(${CHANCE_COLORS[target]})`, steps: [{ expr: `${f} ÷ ${tot}`, why: 'الأجزاء المرغوبة ÷ كل الأجزاء' }, { expr: show(f / tot), why: 'الاحتمال' }], verify: { task: 'evaluate', expr: `${f}/${tot}`, expect: f / tot } },
      check: { q: `واحتمال اللون ${CHANCE_COLORS[other]}؟`, verify: { task: 'evaluate', expr: `${parts[other]}/${tot}`, expect: parts[other] / tot }, answer: show(parts[other] / tot), wrong: [show(f / tot) === show(parts[other] / tot) ? `${parts[other]}/${tot + 1}` : show(f / tot), `${parts[other]}/${parts.length}`, `${tot}/${parts[other]}`] },
    };
  },
});

// ---------- grade 5
add({
  id: 'g5-negatives', grade: 5, unit: 'الأعداد الصحيحة', name: 'الأعداد السالبة', aliases: ['الاعداد السالبه', 'تحت الصفر', 'السالب'],
  params: () => { const o = []; for (let a = 1; a <= 9; a += 1) for (const b of [-6, -8, -10, -12]) if (a + b < 0) o.push({ a, b }); return spread(o, 22); },
  build: ({ a, b }) => ({
    title: `${a} − ${-b} تحت الصفر`, goal: 'نعبر الصفر لليسار',
    scene: { kind: 'numberline', data: { start: a, steps: [b] } },
    example: { q: `${a} - ${-b}`, steps: [{ expr: `${a} - ${-b}`, why: `من ${a} نقفز يسار ${-b}` }, { expr: `${a} - ${a} - ${-b - a}`, why: `${a} لين الصفر، والباقي تحته` }, { expr: `${a + b}`, why: 'سالب' }], verify: { task: 'evaluate', expr: `${a} - ${-b}`, expect: a + b } },
    check: { q: `${a + b} + ${-b} = ؟`, verify: { task: 'evaluate', expr: `${a + b} + ${-b}`, expect: a }, answer: String(a), wrong: [-a, a + b - b - b, a - 1] },
  }),
});
add({
  id: 'g5-percent', grade: 5, unit: 'النسبة المئوية', name: 'مفهوم النسبة المئوية', aliases: ['النسبه المئويه', 'بالميه', 'نسبه مئويه'],
  params: () => spread(range(5, 95, 5), 19).map((p) => ({ p })),
  build: ({ p }) => ({
    title: `${p}٪ بالكاس`, goal: 'النسبة المئوية = من ١٠٠',
    scene: { kind: 'percent', data: { p } },
    example: { q: `${p}% = ?`, steps: [{ expr: `${p}/100`, why: 'من مية' }, { expr: fracText(p, 100), why: 'نبسّط الكسر' }], verify: { task: 'evaluate', expr: `${p}/100`, expect: p / 100 } },
    check: { q: `${p}٪ من ٢٠٠ = ؟`, verify: { task: 'evaluate', expr: `${p}/100*200`, expect: p * 2 }, answer: String(p * 2), wrong: [p, p + 200, p / 2] },
  }),
});
add({
  id: 'g5-triangle-area', grade: 5, unit: 'المساحة', name: 'مساحة المثلث', aliases: ['مساحه المثلث'],
  params: () => { const o = []; for (let b = 2; b <= 12; b += 2) for (let h = 3; h <= 10; h += 1) o.push({ b, h }); return spread(o, 22); },
  build: ({ b, h }) => ({
    title: `مساحة مثلث: القاعدة ${b} والارتفاع ${h}`, goal: 'المثلث نص متوازي الأضلاع',
    scene: { kind: 'area', data: { shape: 'triangle', b, h } },
    example: { q: `1/2 × ${b} × ${h}`, steps: [{ expr: '1/2 × b × h'.replace('b', 'القاعدة').replace('h', 'الارتفاع'), why: 'القانون' }, { expr: `1/2 × ${b} × ${h}`, why: 'نعوّض' }, { expr: `${(b * h) / 2}`, why: 'وحدة مربعة' }], verify: { task: 'evaluate', expr: `1/2*${b}*${h}`, expect: (b * h) / 2 } },
    check: { q: `ومتوازي أضلاع بنفس القاعدة والارتفاع؟`, verify: { task: 'evaluate', expr: `${b}*${h}`, expect: b * h }, answer: String(b * h), wrong: [(b * h) / 2, b + h, 2 * (b + h)] },
  }),
});
add({
  id: 'g5-para-area', grade: 5, unit: 'المساحة', name: 'مساحة متوازي الأضلاع', aliases: ['مساحه متوازي الاضلاع', 'متوازي الاضلاع'],
  params: () => { const o = []; for (let b = 3; b <= 12; b += 1) for (let h = 2; h <= 8; h += 2) o.push({ b, h }); return spread(o, 22); },
  build: ({ b, h }) => ({
    title: `مساحة متوازي أضلاع ${b} × ${h}`, goal: 'نقص ونلصق: يصير مستطيل',
    scene: { kind: 'area', data: { shape: 'parallelogram', b, h } },
    example: { q: `${b} × ${h}`, steps: [{ expr: `${b} × ${h}`, why: 'القاعدة × الارتفاع (مو الضلع المايل)' }, { expr: `${b * h}`, why: 'وحدة مربعة' }], verify: { task: 'evaluate', expr: `${b}*${h}`, expect: b * h } },
    check: { q: `لو قسمناه نصين بقطر، كم مساحة النص؟`, verify: { task: 'evaluate', expr: `${b}*${h}/2`, expect: (b * h) / 2 }, answer: show((b * h) / 2), wrong: [b * h, b + h, b * h * 2] },
  }),
});
add({
  id: 'g5-ratio', grade: 5, unit: 'النسبة والتناسب', name: 'النسبة', aliases: ['النسبه', 'نسبه وتناسب', 'العصير'],
  params: () => { const o = []; for (let a = 1; a <= 5; a += 1) for (let b = 1; b <= 5; b += 1) if (gcd(a, b) === 1 && a !== b) o.push({ a, b, k: 2 + ((a + b) % 2) }); return o; },
  build: ({ a, b, k }) => ({
    title: `عصير منقا ${a} : ${b}`, goal: 'نكبّر الوصفة بنفس النسبة',
    scene: { kind: 'ratio', data: { a, b, k } },
    example: { q: `${a} : ${b} = ${a * k} : ?`, steps: [{ expr: `${a} : ${b}`, why: 'الوصفة' }, { expr: `${a} × ${k} : ${b} × ${k}`, why: `نضرب الطرفين في ${k}` }, { expr: `${a * k} : ${b * k}`, why: 'نفس الطعم' }], verify: { task: 'evaluate', expr: `${b}*${a * k}/${a}`, expect: b * k } },
    check: { q: `كم كاس كلها في الجك الكبير؟`, verify: { task: 'evaluate', expr: `(${a} + ${b})*${k}`, expect: (a + b) * k }, answer: String((a + b) * k), wrong: [a + b + k, a * k, b * k] },
  }),
});
add({
  id: 'g5-volume', grade: 5, unit: 'الحجم', name: 'الحجم بالمكعبات', aliases: ['الحجم', 'المكعبات', 'حجم الصندوق'],
  params: () => { const o = []; for (let l = 2; l <= 6; l += 1) for (let w = 2; w <= 4; w += 1) for (let h = 1; h <= 4; h += 1) if ((l + w + h) % 3 === 0) o.push({ l, w, h }); return spread(o, 22); },
  build: ({ l, w, h }) => ({
    title: `صندوق ${l} × ${w} × ${h}`, goal: 'الحجم = طبقات × مكعبات الطبقة',
    scene: { kind: 'volume', data: { l, w, h } },
    example: { q: `${l} × ${w} × ${h}`, steps: [{ expr: `${l} × ${w} = ${l * w}`, why: 'مكعبات الطبقة' }, { expr: `${l * w} × ${h}`, why: `${h} طبقات` }, { expr: `${l * w * h}`, why: 'وحدة مكعبة' }], verify: { task: 'evaluate', expr: `${l}*${w}*${h}`, expect: l * w * h } },
    check: { q: 'لو زدنا طبقة وحدة فوق؟', verify: { task: 'evaluate', expr: `${l}*${w}*(${h} + 1)`, expect: l * w * (h + 1) }, answer: String(l * w * (h + 1)), wrong: [l * w * h + 1, l * w * h + h, (l + 1) * w * h] },
  }),
});
add({
  id: 'g5-triangle-sum', grade: 5, unit: 'الهندسة', name: 'مجموع زوايا المثلث', aliases: ['زوايا المثلث', 'مجموع الزوايا'],
  params: () => { const o = []; for (let A = 30; A <= 100; A += 10) for (let B = 25; B <= 85; B += 15) if (A + B < 160) o.push({ A, B }); return spread(o, 24); },
  build: ({ A, B }) => ({
    title: `مثلث: ${A}° و ${B}°`, goal: 'مجموع زوايا المثلث ١٨٠°',
    scene: { kind: 'triangle', data: { mode: 'sum', A, B } },
    example: { q: `180 - ${A} - ${B}`, steps: [{ expr: `${A} + ${B} + ? = 180`, why: 'مجموع الزوايا' }, { expr: `180 - ${A} - ${B}`, why: 'نطرح المعروف' }, { expr: `${180 - A - B}°`, why: 'الزاوية الثالثة' }], verify: { task: 'solve', expr: `${A} + ${B} + x = 180`, expect: [180 - A - B] } },
    check: { q: 'كم الزاوية الخارجية عند الرأس الثالث؟', verify: { task: 'evaluate', expr: `${A} + ${B}`, expect: A + B }, answer: String(A + B), wrong: [180 - A - B, 360 - A - B, A] },
  }),
});

// ---------- grade 6
add({
  id: 'g6-integers', grade: 6, unit: 'الأعداد الصحيحة', name: 'جمع الأعداد الصحيحة وطرحها', aliases: ['الاعداد الصحيحه', 'جمع الاعداد الصحيحه', 'طرح الاعداد الصحيحه'],
  params: () => { const o = []; for (let s = -8; s <= 6; s += 2) for (const [x, y] of [[5, -9], [-4, 7], [6, -3], [-7, 2]]) if (Math.abs(s + x) <= 20 && Math.abs(s + x + y) <= 20) o.push({ s, x, y }); return spread(o, 24); },
  build: ({ s, x, y }) => {
    const e = `${s} ${sgn(x)} ${sgn(y)}`;
    return {
      title: `${e} على خط الأعداد`, goal: 'الموجب يمين، السالب يسار',
      scene: { kind: 'numberline', data: { start: s, steps: [x, y] } },
      example: { q: e, steps: [{ expr: e, why: 'بالترتيب: قفزة بعد قفزة' }, { expr: `${s + x} ${sgn(y)}`, why: 'أول قفزة' }, { expr: `${s + x + y}`, why: 'ثاني قفزة' }], verify: { task: 'evaluate', expr: e, expect: s + x + y } },
      check: { q: `${neg(s)} - ${neg(-x)} = ؟`, verify: { task: 'evaluate', expr: `${s} - (${-x})`, expect: s + x }, answer: String(s + x), wrong: [s - x, -(s + x), x] },
    };
  },
});
add({
  id: 'g6-percent-of', grade: 6, unit: 'النسبة المئوية', name: 'النسبة المئوية من كمية', aliases: ['نسبه مئويه من عدد', 'الخصم'],
  params: () => { const o = []; for (const p of [10, 20, 25, 30, 40, 50, 60, 75]) for (const of of [40, 60, 80, 120, 200]) if ((p * of) % 100 === 0) o.push({ p, of }); return spread(o, 24); },
  build: ({ p, of }) => ({
    title: `${p}٪ من ${of}`, goal: 'نسبة من كمية',
    scene: { kind: 'percent', data: { p, of } },
    example: { q: `${p}% × ${of}`, steps: [{ expr: `${p}/100 × ${of}`, why: 'من = ضرب' }, { expr: `${of} ÷ 100 × ${p}`, why: 'الواحد بالمية ثم نضرب' }, { expr: `${(p * of) / 100}`, why: 'الناتج' }], verify: { task: 'evaluate', expr: `${p}/100*${of}`, expect: (p * of) / 100 } },
    check: { q: `شي سعره ${of} عليه خصم ${p}٪: كم يصير؟`, verify: { task: 'evaluate', expr: `${of} - ${p}/100*${of}`, expect: of - (p * of) / 100 }, answer: String(of - (p * of) / 100), wrong: [(p * of) / 100, of - p, of + (p * of) / 100] },
  }),
});
add({
  id: 'g6-mean', grade: 6, unit: 'الإحصاء', name: 'المتوسط الحسابي', aliases: ['المتوسط', 'المعدل', 'الوسط الحسابي'],
  params: () => { const o = []; for (let s = 0; s < 40 && o.length < 22; s += 1) { const R = rng(500 + s); const n = 3 + (s % 3); const v = Array.from({ length: n }, () => 1 + Math.floor(R() * 9)); const sum = v.reduce((a, b) => a + b, 0); if (sum % n === 0 && new Set(v).size > 1) o.push({ values: v }); } return o; },
  build: ({ values }) => {
    const n = values.length; const sum = values.reduce((a, b) => a + b, 0); const mx = Math.max(...values); const mn = Math.min(...values);
    return {
      title: `المتوسط: ${values.join('، ')}`, goal: 'المتوسط = نسوّي الكل متساوي',
      scene: { kind: 'chart', data: { mode: 'mean', values } },
      example: { q: `(${values.join(' + ')}) ÷ ${n}`, steps: [{ expr: `${values.join(' + ')} = ${sum}`, why: 'المجموع' }, { expr: `${sum} ÷ ${n}`, why: 'على عددها' }, { expr: `${sum / n}`, why: 'المتوسط' }], verify: { task: 'evaluate', expr: `(${values.join(' + ')})/${n}`, expect: sum / n } },
      check: { q: 'كم المدى (الأكبر − الأصغر)؟', verify: { task: 'evaluate', expr: `${mx} - ${mn}`, expect: mx - mn }, answer: String(mx - mn), wrong: [sum / n, mx, mx + mn] },
    };
  },
});
add({
  id: 'g6-circumference', grade: 6, unit: 'الدائرة', name: 'محيط الدائرة', aliases: ['محيط الدائره', 'باي', 'ط'],
  params: () => range(1, 20).map((r) => ({ r })),
  build: ({ r }) => ({
    title: `محيط دائرة نصف قطرها ${r}`, goal: 'المحيط = π × القطر',
    scene: { kind: 'circle', data: { mode: 'circumference', r } },
    example: { q: `2 × π × ${r}`, steps: [{ expr: `C = 2 × π × r`, why: 'القانون' }, { expr: `2 × π × ${r} = ${2 * r}π`, why: 'نعوّض' }, { expr: `≈ ${r2(2 * Math.PI * r)}`, why: 'π ≈ ٣٫١٤' }], verify: { task: 'evaluate', expr: `2*pi*${r}`, expect: 2 * Math.PI * r } },
    check: { q: `محيط دائرة قطرها ${2 * r + 2}؟ (π ≈ ٣٫١٤)`, verify: { task: 'evaluate', expr: `3.14*${2 * r + 2}`, expect: r2(3.14 * (2 * r + 2)) }, answer: String(r2(3.14 * (2 * r + 2))), wrong: [r2(3.14 * (r + 1)), r2(3.14 * (r + 1) ** 2), r2(2 * 3.14 * (2 * r + 2))] },
  }),
});
add({
  id: 'g6-translate', grade: 6, unit: 'الهندسة', name: 'الإحداثيات والانسحاب', aliases: ['الانسحاب', 'الاحداثيات', 'الازاحه'],
  params: () => { const o = []; SHAPES.forEach((_, s) => [[3, 1], [-2, 2], [1, -3], [4, 0]].forEach(([dx, dy]) => o.push({ s, dx, dy }))); return spread(o, 22); },
  build: ({ s, dx, dy }) => {
    const pts = SHAPES[s].map(([x, y]) => ({ x, y })); const T0 = { kind: 'translate', dx, dy }; const img = pts.map((p) => applyT(T0, p));
    return {
      title: `انسحاب ${shapeTitle(pts)} بمقدار (${dx}، ${dy})`, goal: 'كل نقطة تتحرك نفس المسافة',
      scene: { kind: 'transform', data: { points: pts.map((p) => [p.x, p.y]), t: T0 } },
      example: { q: `${pt(pts[0])} → ?`, steps: [{ expr: pt(pts[0]), why: 'النقطة' }, { expr: `(${pts[0].x} ${sgn(dx)}, ${pts[0].y} ${sgn(dy)})`, why: `${dx} أفقي و ${dy} رأسي` }, { expr: pt(img[0]), why: 'صورتها' }], verify: [{ task: 'evaluate', expr: `${pts[0].x} + (${dx})`, expect: img[0].x }, { task: 'evaluate', expr: `${pts[0].y} + (${dy})`, expect: img[0].y }] },
      check: { q: `صورة ${pt(pts[1])}: كم الإحداثي السيني؟`, verify: { task: 'evaluate', expr: `${pts[1].x} + (${dx})`, expect: img[1].x }, answer: String(img[1].x), wrong: [pts[1].x - dx, pts[1].x, img[1].y] },
    };
  },
});

// ---------- grade 7
add({
  id: 'g7-simplify', grade: 7, unit: 'الجبر', name: 'تبسيط العبارات الجبرية', aliases: ['الحدود المتشابهه', 'تبسيط العبارات', 'العبارات الجبريه'],
  params: () => { const o = []; for (let a = 1; a <= 4; a += 1) for (let b = 1; b <= 3; b += 1) for (let c = 1; c <= 3; c += 1) for (const d of [1, 2, 4]) if ((a + b + c + d) % 2 === 0) o.push({ xs: [a, c], ns: [b, d] }); return spread(o, 22); },
  build: ({ xs, ns }) => {
    const e = `${xs[0] === 1 ? '' : xs[0]}x + ${ns[0]} + ${xs[1] === 1 ? '' : xs[1]}x + ${ns[1]}`;
    const X = xs[0] + xs[1]; const U = ns[0] + ns[1];
    return {
      title: `بسّط ${e}`, goal: 'نجمع الحدود المتشابهة',
      scene: { kind: 'tiles', data: { mode: 'collect', xs, ns } },
      example: { q: e, steps: [{ expr: e, why: 'العبارة' }, { expr: `${xs[0] === 1 ? '' : xs[0]}x + ${xs[1] === 1 ? '' : xs[1]}x + ${ns[0]} + ${ns[1]}`, why: 'نرتب المتشابه جنب بعض' }, { expr: `${X}x + ${U}`, why: 'نجمع' }], verify: { task: 'simplify', expr: e, expect: `${X}x + ${U}` } },
      check: { q: `قيمة العبارة لما س = ٢؟`, verify: { task: 'evaluate', expr: `${X}*2 + ${U}`, expect: 2 * X + U }, answer: String(2 * X + U), wrong: [X + U, 2 * (X + U), X * U] },
    };
  },
});
add({
  id: 'g7-linear', grade: 7, unit: 'المعادلات', name: 'حل المعادلات الخطية', aliases: ['المعادلات', 'حل المعادله', 'معادله خطيه', 'الميزان'],
  params: () => { const o = []; for (let a = 2; a <= 9; a += 1) for (let x = 1; x <= 9; x += 2) o.push({ a, b: (a * x + 3) % 11 + 1, x }); return spread(o, 26); },
  build: ({ a, b, x }) => {
    const eq = `${a}x + ${b} = ${a * x + b}`;
    return {
      title: `حل ${eq} بالميزان`, goal: 'اللي نسويه في طرف نسويه في الثاني',
      scene: { kind: 'balance', data: { equation: eq } },
      example: { q: eq, steps: linearSteps(eq), verify: { task: 'solve', expr: eq, expect: [x] } },
      check: { q: `حل ${a}x - ${b} = ${a * (x + 1) - b}`, verify: { task: 'solve', expr: `${a}x - ${b} = ${a * (x + 1) - b}`, expect: [x + 1] }, answer: String(x + 1), wrong: [x, show((a * (x + 1) - 2 * b) / a), a * (x + 1)] },
    };
  },
});
add({
  id: 'g7-angles-line', grade: 7, unit: 'الهندسة', name: 'الزوايا على مستقيم وحول نقطة', aliases: ['زوايا على مستقيم', 'زوايا حول نقطه', 'الزوايا المتكامله'],
  params: () => [...spread(range(25, 155, 5), 14).map((deg) => ({ deg, mode: 'line' })), ...spread(range(40, 250, 15), 10).map((deg) => ({ deg, mode: 'point' }))],
  build: ({ deg, mode }) => {
    const whole = mode === 'line' ? 180 : 360;
    return {
      title: `${mode === 'line' ? 'على مستقيم' : 'حول نقطة'}: ${deg}° و ؟`, goal: `مجموعها ${whole}°`,
      scene: { kind: 'angle', data: { deg, mode } },
      example: { q: `${deg} + x = ${whole}`, steps: [{ expr: `${deg} + x = ${whole}`, why: mode === 'line' ? 'الزوايا على مستقيم' : 'حول نقطة' }, { expr: `x = ${whole} - ${deg}`, why: `نطرح ${deg}` }, { expr: `x = ${whole - deg}`, why: 'الحل' }], verify: { task: 'solve', expr: `${deg} + x = ${whole}`, expect: [whole - deg] } },
      check: { q: mode === 'line' ? `لو الثانية انقسمت نصين، كم كل نص؟` : `لو الثانية انقسمت نصين، كم كل نص؟`, verify: { task: 'evaluate', expr: `(${whole} - ${deg})/2`, expect: (whole - deg) / 2 }, answer: show((whole - deg) / 2), wrong: [whole - deg, deg / 2, show((whole + deg) / 2)] },
    };
  },
});
add({
  id: 'g7-vertical', grade: 7, unit: 'الهندسة', name: 'الزوايا المتقابلة بالرأس', aliases: ['المتقابله بالراس', 'تقاطع مستقيمين'],
  params: () => spread(range(20, 160, 5).filter((d) => d !== 90), 22).map((deg) => ({ deg })),
  build: ({ deg }) => ({
    title: `مستقيمين متقاطعين: ${deg}°`, goal: 'المتقابلة متساوية، والمتجاورة مجموعها ١٨٠',
    scene: { kind: 'angle', data: { deg, mode: 'vertical' } },
    example: { q: `180 - ${deg}`, steps: [{ expr: `${deg}°`, why: 'الزاوية المعطاة' }, { expr: `180 - ${deg} = ${180 - deg}`, why: 'المجاورة على مستقيم' }, { expr: `${deg}°, ${180 - deg}°, ${deg}°, ${180 - deg}°`, why: 'الأربع زوايا' }], verify: { task: 'evaluate', expr: `180 - ${deg}`, expect: 180 - deg } },
    check: { q: 'مجموع الزاويتين المتقابلتين بالرأس؟', verify: { task: 'evaluate', expr: `2*${deg}`, expect: 2 * deg }, answer: String(2 * deg), wrong: [180, 360 - deg, deg] },
  }),
});
add({
  id: 'g7-circle-area', grade: 7, unit: 'الدائرة', name: 'مساحة الدائرة', aliases: ['مساحه الدائره'],
  params: () => range(1, 20).map((r) => ({ r })),
  build: ({ r }) => ({
    title: `مساحة دائرة نصف قطرها ${r}`, goal: 'نقطعها ونرصها: مستطيل',
    scene: { kind: 'circle', data: { mode: 'area', r } },
    example: { q: `π × ${r}^2`, steps: [{ expr: 'A = π × r^2', why: 'القانون' }, { expr: `π × ${r}^2 = ${r * r}π`, why: 'نعوّض' }, { expr: `≈ ${r2(Math.PI * r * r)}`, why: 'π ≈ ٣٫١٤' }], verify: { task: 'evaluate', expr: `pi*${r}^2`, expect: Math.PI * r * r } },
    check: { q: 'مساحة نص الدائرة؟ (بدلالة π)', verify: { task: 'evaluate', expr: `pi*${r}^2/2`, expect: (Math.PI * r * r) / 2 }, answer: `${show((r * r) / 2)}π`, wrong: [`${r * r}π`, `${r}π`, `${2 * r}π`] },
  }),
});
const DICE = [
  [[2, 4, 6], 'عدد زوجي'], [[1, 3, 5], 'عدد فردي'], [[5, 6], 'أكبر من ٤'], [[1, 2], 'أصغر من ٣'], [[2, 3, 5], 'عدد أولي'], [[3, 6], 'من مضاعفات ٣'],
  [[6], 'العدد ٦'], [[1], 'العدد ١'], [[4, 5, 6], 'أكبر من ٣'], [[1, 2, 3, 4], 'أصغر من ٥'], [[1, 4], 'عدد مربع'], [[1, 2, 3, 6], 'من قواسم ٦'],
  [[2, 4], 'زوجي أصغر من ٥'], [[3, 4, 5], 'بين ٢ و ٦'], [[1, 2, 3, 4, 5], 'مو ٦'], [[1, 2, 4], 'من قواسم ٤'], [[2, 3, 4, 5, 6], 'أكبر من ١'], [[5], 'العدد ٥'],
];
add({
  id: 'g7-dice', grade: 7, unit: 'الاحتمال', name: 'احتمال حدث بسيط (النرد)', aliases: ['النرد', 'حجر النرد', 'الاحتمال البسيط'],
  params: () => DICE.map(([faces, label]) => ({ faces, label })),
  build: ({ faces, label }) => {
    const f = faces.length; const p = f / 6; const outcomes = [1, 2, 3, 4, 5, 6].filter((n) => faces.includes(n)).length;
    return {
      title: `النرد: احتمال ${label}`, goal: 'الاحتمال = النواتج المرغوبة ÷ كل النواتج',
      scene: { kind: 'chance', data: { mode: 'dice', faces, label } },
      example: { q: `P(${label})`, steps: [{ expr: `{${faces.join(', ')}}`, why: 'النواتج المرغوبة' }, { expr: `${outcomes}/6`, why: 'من ستة' }, { expr: show(p), why: 'الاحتمال' }], verify: { task: 'evaluate', expr: `${outcomes}/6`, expect: p } },
      check: { q: `واحتمال إنه ما يطلع ${label}؟`, verify: { task: 'evaluate', expr: `1 - ${f}/6`, expect: 1 - p }, answer: show(1 - p), wrong: [show(p) === show(1 - p) ? `${f}/5` : show(p), `${6 - f}/${f || 1}`, `1/${f}`] },
    };
  },
});
add({
  id: 'g7-percent-change', grade: 7, unit: 'النسبة المئوية', name: 'الزيادة والنقصان بالنسبة المئوية', aliases: ['الزياده المئويه', 'النقصان', 'الخصم والزياده'],
  params: () => { const o = []; for (const p of [10, 20, 25, 50, 15, 30]) for (const of of [20, 40, 60, 80, 200]) if ((p * of) % 100 === 0) o.push({ p, of }); return spread(o, 22); },
  build: ({ p, of }) => ({
    title: `زيادة ${p}٪ على ${of}`, goal: 'الجديد = الأصل + النسبة منه',
    scene: { kind: 'percent', data: { p, of } },
    example: { q: `${of} × (1 + ${p}/100)`, steps: [{ expr: `${p}/100 × ${of} = ${(p * of) / 100}`, why: 'مقدار الزيادة' }, { expr: `${of} + ${(p * of) / 100}`, why: 'نضيفه للأصل' }, { expr: `${of + (p * of) / 100}`, why: 'القيمة الجديدة' }], verify: { task: 'evaluate', expr: `${of}*(1 + ${p}/100)`, expect: of + (p * of) / 100 } },
    check: { q: `ولو نقص ${p}٪؟`, verify: { task: 'evaluate', expr: `${of}*(1 - ${p}/100)`, expect: of - (p * of) / 100 }, answer: String(of - (p * of) / 100), wrong: [of - p, (p * of) / 100, of + (p * of) / 100] },
  }),
});
add({
  id: 'g7-sequences', grade: 7, unit: 'المتتابعات', name: 'المتتابعات والحد النوني', aliases: ['المتتابعات', 'الحد النوني', 'المتتاليات', 'الانماط المتناميه'],
  params: () => { const o = []; for (const d of [2, 3, 4, 5, -2, -3]) for (const a of [1, 3, 5, 7]) o.push({ a: d < 0 ? a + 20 : a, d, n: 10 + (a % 4) * 5 }); return spread(o, 24); },
  build: ({ a, d, n }) => {
    const tn = termOf({ mode: 'arith', a, d }, n); const c = a - d;
    return {
      title: `${a}، ${a + d}، ${a + 2 * d}، … الحد رقم ${n}`, goal: 'قاعدة الحد النوني',
      scene: { kind: 'pattern', data: { mode: 'arith', a, d, n } },
      example: { q: `T(${n}) = ?`, steps: [{ expr: `T(n) = ${d}n ${sgn(c)}`.replace(' + 0', ''), why: `الفرق ${d}` }, { expr: `T(${n}) = ${d} × ${n} ${sgn(c)}`, why: 'نعوّض' }, { expr: `T(${n}) = ${tn}`, why: 'الحد' }], verify: { task: 'evaluate', expr: `${a} + (${n} - 1)*(${d})`, expect: tn } },
      check: { q: `كم الحد رقم ${n + 5}؟`, verify: { task: 'evaluate', expr: `${a} + (${n + 4})*(${d})`, expect: tn + 5 * d }, answer: String(tn + 5 * d), wrong: [tn + 5, tn + 4 * d, d * (n + 5)] },
    };
  },
});
add({
  id: 'g7-reflect-lines', grade: 7, unit: 'التحويلات الهندسية', name: 'الانعكاس في المستوى الإحداثي', aliases: ['انعكاس', 'الانعكاس حول المحاور', 'التحويلات'],
  params: () => { const o = []; SHAPES.forEach((_, s) => ['y=x', 'origin', 'x', 'y'].forEach((line) => o.push({ s, line }))); return spread(o, 22); },
  build: ({ s, line }) => {
    const pts = SHAPES[s].map(([x, y]) => ({ x, y })); const T0 = { kind: 'reflect', line }; const img = pts.map((p) => applyT(T0, p));
    const rule = { 'y=x': ['y', 'x'], origin: ['-x', '-y'], x: ['x', '-y'], y: ['-x', 'y'] }[line];
    const ex = (e, p) => e.replace('x', `(${p.x})`).replace('y', `(${p.y})`);
    const name = { 'y=x': 'المستقيم ص = س', origin: 'نقطة الأصل', x: 'محور السينات', y: 'محور الصادات' }[line];
    return {
      title: `انعكاس ${shapeTitle(pts)} حول ${name}`, goal: 'قاعدة الانعكاس',
      scene: { kind: 'transform', data: { points: pts.map((p) => [p.x, p.y]), t: T0 } },
      example: { q: `${pt(pts[0])} → ?`, steps: [{ expr: `(x, y) → (${rule[0]}, ${rule[1]})`, why: 'القاعدة' }, { expr: `${pt(pts[0])} → ${pt(img[0])}`, why: 'نعوّض' }], verify: [{ task: 'evaluate', expr: ex(rule[0], pts[0]), expect: img[0].x }, { task: 'evaluate', expr: ex(rule[1], pts[0]), expect: img[0].y }] },
      check: { q: `صورة ${pt(pts[2])}: كم الإحداثي الصادي؟`, verify: { task: 'evaluate', expr: ex(rule[1], pts[2]), expect: img[2].y }, answer: String(img[2].y), wrong: [pts[2].y, -img[2].y || 1, img[2].x] },
    };
  },
});

// ---------- grade 8
add({
  id: 'g8-expand', grade: 8, unit: 'الجبر', name: 'فك الأقواس', aliases: ['فك الاقواس', 'خاصيه التوزيع', 'الضرب في قوس'],
  params: () => { const o = []; for (let a = 1; a <= 5; a += 1) for (let p = 1; p <= 6; p += 1) if ((a + p) % 3 !== 1) o.push({ a, p }); return spread(o, 22); },
  build: ({ a, p }) => ({
    title: `فك ${a}(x + ${p})`, goal: 'نضرب العدد في كل حد داخل القوس',
    scene: { kind: 'tiles', data: { mode: 'expand', a, p } },
    example: { q: `${a}(x + ${p})`, steps: [{ expr: `${a}(x + ${p})`, why: 'العبارة' }, { expr: `${a} × x + ${a} × ${p}`, why: 'التوزيع' }, { expr: `${a === 1 ? '' : a}x + ${a * p}`, why: 'الناتج' }], verify: { task: 'expand', expr: `${a}(x + ${p})`, expect: `${a}x + ${a * p}` } },
    check: { q: `قيمة ${a}(x + ${p}) لما س = ٣؟`, verify: { task: 'evaluate', expr: `${a}*(3 + ${p})`, expect: a * (3 + p) }, answer: String(a * (3 + p)), wrong: [a * 3 + p, a + 3 + p, 3 * p + a] },
  }),
});
add({
  id: 'g8-both-sides', grade: 8, unit: 'المعادلات', name: 'معادلات فيها المجهول في الطرفين', aliases: ['المجهول في الطرفين', 'معادلات الطرفين'],
  params: () => { const o = []; for (let a = 3; a <= 8; a += 1) for (let c = 1; c < a; c += 2) for (const x of [2, 3, 5]) o.push({ a, c, x, b: (a + x) % 7 + 1 }); return spread(o, 24); },
  build: ({ a, c, x, b }) => {
    const d = (a - c) * x + b; const eq = `${a}x + ${b} = ${c === 1 ? '' : c}x + ${d}`;
    return {
      title: `حل ${eq} بالميزان`, goal: 'ننقل المجهول لطرف والأعداد للثاني',
      scene: { kind: 'balance', data: { equation: eq } },
      example: { q: eq, steps: linearSteps(eq), verify: { task: 'solve', expr: eq, expect: [x] } },
      check: { q: `تحقق: قيمة ${a}x + ${b} لما س = ${x}؟`, verify: { task: 'evaluate', expr: `${a}*${x} + ${b}`, expect: a * x + b }, answer: String(a * x + b), wrong: [a + x + b, a * (x + b), c * x + b] },
    };
  },
});
const TRIPLES = [[3, 4], [6, 8], [5, 12], [8, 15], [9, 12], [7, 24], [12, 16], [15, 20], [20, 21], [9, 40], [12, 35], [10, 24], [18, 24], [16, 30], [21, 28], [24, 32], [15, 8], [4, 3]];
add({
  id: 'g8-pythagoras', grade: 8, unit: 'نظرية فيثاغورس', name: 'نظرية فيثاغورس', aliases: ['فيثاغورس', 'فيثاغورث', 'الوتر', 'المثلث القائم'],
  params: () => [...TRIPLES.slice(0, 16).map(([a, b]) => ({ a, b })), ...[[1, 1], [1, 2], [2, 3], [2, 5], [3, 5], [4, 7]].map(([a, b]) => ({ a, b }))],
  build: ({ a, b }) => {
    const c2 = a * a + b * b; const c = Math.sqrt(c2); const whole = Number.isInteger(c);
    return {
      title: `فيثاغورس: ${a} و ${b}`, goal: 'أ² + ب² = جـ²',
      scene: { kind: 'triangle', data: { mode: 'pyth', a, b } },
      example: { q: `c^2 = ${a}^2 + ${b}^2`, steps: [{ expr: `c^2 = ${a}^2 + ${b}^2`, why: 'نظرية فيثاغورس' }, { expr: `c^2 = ${a * a} + ${b * b} = ${c2}`, why: 'نربّع ونجمع' }, { expr: whole ? `c = √(${c2}) = ${c}` : `c = √(${c2}) ≈ ${r2(c)}`, why: 'الجذر' }], verify: { task: 'evaluate', expr: `sqrt(${a}^2 + ${b}^2)`, expect: c } },
      check: { q: 'كم مساحة المربع اللي على الوتر؟', verify: { task: 'evaluate', expr: `${a}^2 + ${b}^2`, expect: c2 }, answer: String(c2), wrong: [a + b, (a + b) ** 2, a * b] },
    };
  },
});
const LEGS = [[6, 10], [5, 13], [8, 17], [7, 25], [9, 15], [12, 13], [15, 17], [24, 25], [12, 20], [16, 20], [10, 26], [20, 29], [9, 41], [24, 26], [30, 34], [21, 35], [3, 5], [4, 5]];
add({
  id: 'g8-pyth-leg', grade: 8, unit: 'نظرية فيثاغورس', name: 'إيجاد ضلع في المثلث القائم', aliases: ['ضلع مجهول', 'ايجاد الضلع', 'فيثاغورس الضلع'],
  params: () => LEGS.map(([a, c]) => ({ a, c })),
  build: ({ a, c }) => {
    const b = Math.sqrt(c * c - a * a);
    return {
      title: `الوتر ${c} وضلع ${a}: كم الثاني؟`, goal: 'ب² = جـ² − أ²',
      scene: { kind: 'triangle', data: { mode: 'leg', a, c } },
      example: { q: `b^2 = ${c}^2 - ${a}^2`, steps: [{ expr: `${a}^2 + b^2 = ${c}^2`, why: 'فيثاغورس' }, { expr: `b^2 = ${c * c} - ${a * a} = ${c * c - a * a}`, why: 'نطرح' }, { expr: `b = ${b}`, why: 'الجذر' }], verify: { task: 'solve', expr: `${a}^2 + x^2 = ${c}^2`, expect: [-b, b] } },
      check: { q: 'كم محيط المثلث؟', verify: { task: 'evaluate', expr: `${a} + ${c} + sqrt(${c}^2 - ${a}^2)`, expect: a + b + c }, answer: String(a + b + c), wrong: [a + c, a * b / 2, a + b + c + a] },
    };
  },
});
add({
  id: 'g8-cuboid', grade: 8, unit: 'الحجم والمساحة السطحية', name: 'حجم متوازي المستطيلات ومساحته السطحية', aliases: ['متوازي المستطيلات', 'المساحه السطحيه', 'حجم المنشور'],
  params: () => { const o = []; for (let l = 3; l <= 8; l += 1) for (let w = 2; w <= 5; w += 1) for (let h = 2; h <= 5; h += 1) if ((l * w + h) % 5 === 0) o.push({ l, w, h }); return spread(o, 22); },
  build: ({ l, w, h }) => {
    const S = 2 * (l * w + l * h + w * h);
    return {
      title: `متوازي مستطيلات ${l} × ${w} × ${h}`, goal: 'الحجم والمساحة السطحية',
      scene: { kind: 'volume', data: { l, w, h } },
      example: { q: `V = ${l} × ${w} × ${h}`, steps: [{ expr: `V = l × w × h`.replace('l × w × h', `${l} × ${w} × ${h}`), why: 'الطول × العرض × الارتفاع' }, { expr: `V = ${l * w * h}`, why: 'وحدة مكعبة' }], verify: { task: 'evaluate', expr: `${l}*${w}*${h}`, expect: l * w * h } },
      check: { q: 'كم المساحة السطحية؟', verify: { task: 'evaluate', expr: `2*(${l}*${w} + ${l}*${h} + ${w}*${h})`, expect: S }, answer: String(S), wrong: [l * w * h, l * w + l * h + w * h, 6 * l * w] },
    };
  },
});
add({
  id: 'g8-linear-graph', grade: 8, unit: 'الدوال والتمثيل البياني', name: 'التمثيل البياني للدالة الخطية', aliases: ['الدوال الخطيه', 'تمثيل المستقيم', 'رسم المستقيم', 'ص = م س + ب'],
  params: () => { const o = []; for (const m of [1, 2, 3, -1, -2]) for (const c of [-3, -1, 1, 2, 4]) o.push({ m, c }); return spread(o, 24); },
  build: ({ m, c }) => {
    const g = { f: 'line', m, c }; const f = graphText(g);
    return {
      title: `ارسم ص = ${f}`, goal: 'الميل والمقطع الصادي',
      scene: { kind: 'graph', data: { mode: 'line', m, c } },
      example: { q: `y = ${f}, x = 3`, steps: [{ expr: `y = ${f}`, why: 'الدالة' }, { expr: `y = ${m} × 3 ${sgn(c)}`, why: 'نعوّض س = ٣' }, { expr: `y = ${graphValue(g, 3)}`, why: 'النقطة (٣، ص)' }], verify: { task: 'evaluate', expr: `${m}*3 + (${c})`, expect: graphValue(g, 3) } },
      check: { q: 'وين يقطع محور السينات؟ (س = ؟)', verify: { task: 'solve', expr: `${f} = 0`, expect: [-c / m] }, answer: show(-c / m), wrong: [show(c / m), show(c), show(-m / c)] },
    };
  },
});
add({
  id: 'g8-rotate', grade: 8, unit: 'التحويلات الهندسية', name: 'الدوران', aliases: ['الدوران', 'دوران ٩٠', 'دوران ١٨٠'],
  params: () => { const o = []; SHAPES.forEach((_, s) => [90, 180, -90, 270].forEach((angle) => o.push({ s, angle }))); return spread(o, 22); },
  build: ({ s, angle }) => {
    const pts = SHAPES[s].map(([x, y]) => ({ x, y })); const T0 = { kind: 'rotate', angle }; const img = pts.map((p) => applyT(T0, p));
    const a = ((angle % 360) + 360) % 360; const rule = { 90: ['-y', 'x'], 180: ['-x', '-y'], 270: ['y', '-x'] }[a];
    const ex = (e, p) => e.replace('x', `(${p.x})`).replace('y', `(${p.y})`);
    return {
      title: `دوران ${shapeTitle(pts)} ${Math.abs(angle)}° ${angle > 0 ? 'عكس' : 'مع'} عقارب الساعة`, goal: 'الدوران حول نقطة الأصل',
      scene: { kind: 'transform', data: { points: pts.map((p) => [p.x, p.y]), t: T0 } },
      example: { q: `${pt(pts[0])} → ?`, steps: [{ expr: `(x, y) → (${rule[0]}, ${rule[1]})`, why: 'القاعدة' }, { expr: `${pt(pts[0])} → ${pt(img[0])}`, why: 'نعوّض' }], verify: [{ task: 'evaluate', expr: ex(rule[0], pts[0]), expect: img[0].x }, { task: 'evaluate', expr: ex(rule[1], pts[0]), expect: img[0].y }] },
      check: { q: `صورة ${pt(pts[1])}: كم الإحداثي السيني؟`, verify: { task: 'evaluate', expr: ex(rule[0], pts[1]), expect: img[1].x }, answer: String(img[1].x), wrong: [pts[1].x, -img[1].x || 2, img[1].y] },
    };
  },
});
add({
  id: 'g8-enlarge', grade: 8, unit: 'التحويلات الهندسية', name: 'التكبير', aliases: ['التكبير', 'معامل التكبير', 'التمدد'],
  params: () => { const o = []; SHAPES.forEach((sh, s) => [2, 3, 0.5].forEach((k) => { const big = sh.flat().map((v) => (k === 0.5 ? v * 2 : v * k)); if (Math.max(...big) <= 12 && (k !== 0.5 || Math.max(...sh.flat()) * 2 <= 8)) o.push({ s, k }); })); return o; },
  build: ({ s, k }) => {
    const pts = SHAPES[s].map(([x, y]) => ({ x: k === 0.5 ? x * 2 : x, y: k === 0.5 ? y * 2 : y })); const T0 = { kind: 'dilate', k }; const img = pts.map((p) => applyT(T0, p));
    const [p, q] = pts.map((a, i) => [a, pts[(i + 1) % pts.length]]).find(([a, b]) => Number.isInteger(Math.hypot(b.x - a.x, b.y - a.y))); // (a rounded length would make two right answers)
    const side = Math.hypot(q.x - p.x, q.y - p.y);
    return {
      title: `${k > 1 ? 'تكبير' : 'تصغير'} ${shapeTitle(pts)} بمعامل ${show(k)}`, goal: 'كل الأطوال تنضرب في المعامل',
      scene: { kind: 'transform', data: { points: pts.map((p) => [p.x, p.y]), t: T0 } },
      example: { q: `${pt(pts[0])} → ?`, steps: [{ expr: `(x, y) → (${show(k)}x, ${show(k)}y)`, why: 'من نقطة الأصل' }, { expr: `${pt(pts[0])} → ${pt(img[0])}`, why: 'نعوّض' }], verify: [{ task: 'evaluate', expr: `${k}*${pts[0].x}`, expect: img[0].x }, { task: 'evaluate', expr: `${k}*${pts[0].y}`, expect: img[0].y }] },
      check: { q: `ضلع طوله ${show(side)}: كم يصير؟`, verify: { task: 'evaluate', expr: `${k}*sqrt((${q.x} - ${p.x})^2 + (${q.y} - ${p.y})^2)`, expect: k * side }, answer: show(k * side), wrong: [show(side + k), show(side), show(side * k * k)] },
    };
  },
});
add({
  id: 'g8-pie', grade: 8, unit: 'الإحصاء', name: 'القطاعات الدائرية', aliases: ['القطاعات الدائريه', 'الدائره البيانيه', 'المخطط الدائري'],
  params: () => { const o = []; for (let s = 0; s < 60 && o.length < 22; s += 1) { const R = rng(900 + s); const v = [0, 0, 0].map(() => 1 + Math.floor(R() * 9)); const tot = v.reduce((a, b) => a + b, 0); if (360 % tot === 0 && new Set(v).size === 3) o.push({ s, values: v }); } return o; },
  build: ({ s, values }) => {
    const [topic, labels] = TOPICS_DATA[s % TOPICS_DATA.length]; const tot = values.reduce((a, b) => a + b, 0);
    return {
      title: `${topic}: قطاعات (${values.join('، ')})`, goal: 'زاوية القطاع = (القيمة ÷ المجموع) × ٣٦٠',
      scene: { kind: 'chart', data: { mode: 'pie', values, labels: labels.slice(0, 3), topic } },
      example: { q: `${values[0]}/${tot} × 360`, steps: [{ expr: `${values[0]}/${tot} × 360`, why: `${labels[0]}` }, { expr: `${(values[0] / tot) * 360}°`, why: 'زاوية القطاع' }], verify: { task: 'evaluate', expr: `${values[0]}/${tot}*360`, expect: (values[0] / tot) * 360 } },
      check: { q: `وزاوية ${labels[1]}؟`, verify: { task: 'evaluate', expr: `${values[1]}/${tot}*360`, expect: (values[1] / tot) * 360 }, answer: String((values[1] / tot) * 360), wrong: [values[1], values[1] * 10, (values[0] / tot) * 360] },
    };
  },
});
add({
  id: 'g8-proportion', grade: 8, unit: 'النسبة والتناسب', name: 'التناسب الطردي', aliases: ['التناسب الطردي', 'التناسب', 'طريقه الوحده'],
  params: () => { const o = []; for (let a = 1; a <= 6; a += 1) for (let b = 1; b <= 6; b += 1) if (gcd(a, b) === 1 && a !== b && a + b > 3) o.push({ a, b, k: 4 + ((a * b) % 2) }); return spread(o, 20); },
  build: ({ a, b, k }) => ({
    title: `التناسب: ${a} منقا لكل ${b} ماي`, goal: 'النسبة ثابتة لما نكبّر',
    scene: { kind: 'ratio', data: { a, b, k } },
    example: { q: `${a}/${b} = ${a * k}/x`, steps: [{ expr: `${a}/${b} = ${a * k}/x`, why: 'تناسب' }, { expr: `${a}x = ${b} × ${a * k}`, why: 'ضرب تبادلي' }, { expr: `x = ${b * k}`, why: 'نقسم' }], verify: { task: 'solve', expr: `${a}x = ${b}*${a * k}`, expect: [b * k] } },
    check: { q: `لو عندنا ${b * (k + 1)} ماي، كم منقا؟`, verify: { task: 'evaluate', expr: `${a}*${b * (k + 1)}/${b}`, expect: a * (k + 1) }, answer: String(a * (k + 1)), wrong: [b * (k + 1), a + k + 1, a * k] },
  }),
});

// ---------- grade 9
add({
  id: 'g9-factor', grade: 9, unit: 'الجبر', name: 'تحليل العبارات التربيعية', aliases: ['التحليل', 'تحليل العباره التربيعيه', 'بلاطات الجبر', 'تحليل'],
  params: () => { const o = []; for (let p = 1; p <= 6; p += 1) for (let q = p; q <= 6; q += 1) o.push({ p, q }); return o; },
  build: ({ p, q }) => {
    const e = `x^2 + ${p + q}x + ${p * q}`;
    return {
      title: `حلّل ${e}`, goal: 'عددين ضربهم الحد الثابت ومجموعهم معامل س',
      scene: { kind: 'tiles', data: { mode: 'factor', p, q } },
      example: { q: e, steps: [{ expr: e, why: 'العبارة' }, { expr: `${p} × ${q} = ${p * q}, ${p} + ${q} = ${p + q}`, why: 'نبحث عن العددين' }, { expr: `(x + ${p})(x + ${q})`, why: 'التحليل' }], verify: { task: 'factor', expr: e, expect: `(x + ${p})(x + ${q})` } },
      check: { q: `حل ${e} = 0: أكبر جذر؟`, verify: { task: 'solve', expr: `${e} = 0`, expect: p === q ? [-p] : [-p, -q] }, answer: String(-p), wrong: [p, q, -q === -p ? -(p + q) : -q] },
    };
  },
});
add({
  id: 'g9-inequality', grade: 9, unit: 'المتباينات', name: 'المتباينات الخطية', aliases: ['المتباينات', 'متباينه', 'حل المتباينه'],
  params: () => { const o = []; for (const a of [2, 3, 4, 5]) for (const at of [-2, 1, 3, 4]) for (const op of ['<', '>=', '>', '<=']) if ((a + at + op.length) % 3 === 0) o.push({ a, at, op, b: a + 1 }); return spread(o, 22); },
  build: ({ a, at, op, b }) => {
    const ineq = `${a}x + ${b} ${op} ${a * at + b}`; const sym = { '<': '<', '>': '>', '<=': '≤', '>=': '≥' }[op];
    return {
      title: `حل ${ineq}`, goal: 'مثل المعادلة، والحل مجموعة أعداد',
      scene: { kind: 'graph', data: { mode: 'ray', at, op } },
      example: { q: ineq, steps: [{ expr: ineq.replace(op, sym), why: 'المتباينة' }, { expr: `${a}x ${sym} ${a * at}`, why: `نطرح ${b}` }, { expr: `x ${sym} ${at}`, why: `نقسم على ${a}` }], verify: { task: 'solve', expr: ineq, expect: { ineq: op, at } } },
      check: { q: op.startsWith('<') ? 'أكبر عدد صحيح يحققها؟' : 'أصغر عدد صحيح يحققها؟', verify: { task: 'evaluate', expr: `${at} ${op === '<' ? '- 1' : op === '>' ? '+ 1' : '+ 0'}`, expect: op === '<' ? at - 1 : op === '>' ? at + 1 : at }, answer: String(op === '<' ? at - 1 : op === '>' ? at + 1 : at), wrong: [op === '<' || op === '>' ? at : at + 1, -at || 2, at + 2] },
    };
  },
});
add({
  id: 'g9-simultaneous', grade: 9, unit: 'المعادلات', name: 'المعادلات الآنية', aliases: ['المعادلات الانيه', 'معادلتين', 'نظام معادلات'],
  params: () => { const o = []; for (const [m, m2] of [[1, -1], [2, -1], [1, 3], [-2, 1], [3, -1]]) for (const x of [1, 2, -1]) for (const y of [1, 3]) o.push({ m, m2, x, y }); return spread(o, 24); },
  build: ({ m, m2, x, y }) => {
    const c = y - m * x; const c2 = y - m2 * x;
    const f1 = graphText({ f: 'line', m, c }); const f2 = graphText({ f: 'line', m: m2, c: c2 });
    return {
      title: `ص = ${f1} و ص = ${f2}`, goal: 'الحل نقطة التقاطع',
      scene: { kind: 'graph', data: { mode: 'two', m, c, m2, c2 } },
      example: { q: `y = ${f1}, y = ${f2}`, steps: [{ expr: `${f1} = ${f2}`, why: 'نساوي الطرفين' }, { expr: `${m - m2}x = ${c2 - c}`, why: 'نجمع المتشابه' }, { expr: `x = ${x}, y = ${y}`, why: 'نعوّض ونلقى ص' }], verify: { task: 'solve', expr: `y = ${f1}, y = ${f2}`, expect: { x, y } } },
      check: { q: 'كم س + ص؟', verify: { task: 'evaluate', expr: `${x} + ${y}`, expect: x + y }, answer: String(x + y), wrong: [x - y, x * y, y] },
    };
  },
});
const TRIG_TRIPLES = [[3, 4], [5, 12], [8, 15], [7, 24], [6, 8], [20, 21], [9, 40]];
add({
  id: 'g9-trig', grade: 9, unit: 'حساب المثلثات', name: 'النسب المثلثية', aliases: ['حساب المثلثات', 'جا جتا ظا', 'الجيب', 'جيب التمام', 'الظل'],
  params: () => { const o = []; for (const [a, b] of TRIG_TRIPLES) for (const fn of ['sin', 'cos', 'tan']) o.push({ a, b, fn }); return o; },
  build: ({ a, b, fn }) => {
    const c = Math.sqrt(a * a + b * b); const ar = { sin: 'جا', cos: 'جتا', tan: 'ظا' };
    const pair = { sin: [a, c], cos: [b, c], tan: [a, b] }[fn]; const next = { sin: 'cos', cos: 'tan', tan: 'sin' }[fn]; const np = { sin: [a, c], cos: [b, c], tan: [a, b] }[next];
    return {
      title: `${ar[fn]} هـ في مثلث ${a}، ${b}، ${c}`, goal: 'المقابل والمجاور والوتر',
      scene: { kind: 'triangle', data: { mode: 'trig', a, b, fn } },
      example: { q: `${ar[fn]} هـ = ?`, steps: [{ expr: `${ar[fn]} هـ = ${fn === 'sin' ? 'المقابل ÷ الوتر' : fn === 'cos' ? 'المجاور ÷ الوتر' : 'المقابل ÷ المجاور'}`, why: 'التعريف' }, { expr: `${pair[0]}/${pair[1]}`, why: 'نعوّض' }, { expr: show(pair[0] / pair[1]), why: 'نبسّط' }], verify: { task: 'evaluate', expr: `${pair[0]}/${pair[1]}`, expect: pair[0] / pair[1] } },
      check: { q: `و ${ar[next]} هـ؟`, verify: { task: 'evaluate', expr: `${np[0]}/${np[1]}`, expect: np[0] / np[1] }, answer: show(np[0] / np[1]), wrong: [show(np[1] / np[0]), show(pair[0] / pair[1]) === show(np[0] / np[1]) ? `${np[0]}/${np[1] + 1}` : show(pair[0] / pair[1]), `${np[0]}/${a + b}`] },
    };
  },
});
add({
  id: 'g9-two-events', grade: 9, unit: 'الاحتمال', name: 'احتمال حدثين (نردين وعملات)', aliases: ['احتمال حدثين', 'نردين', 'العملات', 'فضاء العينه'],
  params: () => [...range(2, 12).map((sum) => ({ mode: 'two-dice', sum })), ...[[2, 0], [2, 1], [2, 2], [3, 0], [3, 1], [3, 2], [3, 3], [1, 1]].map(([n, heads]) => ({ mode: 'coins', n, heads }))],
  build: (p) => {
    let fav; let tot; let label;
    if (p.mode === 'two-dice') { fav = 0; for (let i = 1; i <= 6; i += 1) for (let j = 1; j <= 6; j += 1) if (i + j === p.sum) fav += 1; tot = 36; label = `مجموع ${p.sum}`; } else { fav = 0; for (let m = 0; m < 2 ** p.n; m += 1) if (m.toString(2).split('').filter((c) => c === '1').length === p.heads) fav += 1; tot = 2 ** p.n; label = `${p.heads} صورة من ${p.n}`; }
    return {
      title: `${p.mode === 'coins' ? 'العملات' : 'نردين'}: احتمال ${label}`, goal: 'نعد كل النواتج الممكنة',
      scene: { kind: 'chance', data: p.mode === 'coins' ? { mode: 'coins', n: p.n, heads: p.heads } : { mode: 'two-dice', sum: p.sum } },
      example: { q: `P(${label})`, steps: [{ expr: `${fav}/${tot}`, why: 'المرغوب من كل النواتج' }, { expr: show(fav / tot), why: 'نبسّط' }], verify: { task: 'evaluate', expr: `${fav}/${tot}`, expect: fav / tot } },
      check: { q: 'واحتمال إنه ما يصير؟', verify: { task: 'evaluate', expr: `1 - ${fav}/${tot}`, expect: 1 - fav / tot }, answer: show(1 - fav / tot), wrong: [show(fav / tot) === show(1 - fav / tot) ? `${fav}/${tot + 1}` : show(fav / tot), `${tot - fav}/${fav}`, `1/${tot}`] },
    };
  },
});
add({
  id: 'g9-slope', grade: 9, unit: 'الهندسة الإحداثية', name: 'ميل المستقيم', aliases: ['الميل', 'ميل المستقيم', 'معادله المستقيم'],
  params: () => { const o = []; for (const m of [0.5, -0.5, 1.5, 2, -3, 0.25, -1.5, 3]) for (const c of [-2, 1, 3]) o.push({ m, c }); return spread(o, 22); },
  build: ({ m, c }) => {
    const g = { f: 'line', m, c }; const x1 = 0; const x2 = 4; const y1 = graphValue(g, x1); const y2 = graphValue(g, x2);
    return {
      title: `ميل المستقيم من (${x1}، ${y1}) إلى (${x2}، ${y2})`, goal: 'الميل = التغير في ص ÷ التغير في س',
      scene: { kind: 'graph', data: { mode: 'line', m, c } },
      example: { q: `m = (${y2} - ${neg(y1)})/(${x2} - ${x1})`, steps: [{ expr: 'm = (y2 - y1)/(x2 - x1)'.replace(/y2|y1|x2|x1/g, (k) => ({ y2: 'ص٢', y1: 'ص١', x2: 'س٢', x1: 'س١' }[k])), why: 'القانون' }, { expr: `m = (${y2} - ${neg(y1)})/(${x2} - ${x1})`, why: 'نعوّض' }, { expr: `m = ${show(m)}`, why: 'الميل' }], verify: { task: 'evaluate', expr: `(${y2} - (${y1}))/(${x2} - ${x1})`, expect: m } },
      check: { q: 'وين يقطع محور الصادات؟', verify: { task: 'evaluate', expr: `${y1} - ${m}*${x1}`, expect: c }, answer: show(c), wrong: [show(m), show(-c), show(y2)] },
    };
  },
});

// ---------- grade 10
add({
  id: 'g10-quadratic', grade: 10, unit: 'المعادلات التربيعية', name: 'حل المعادلة التربيعية', aliases: ['المعادله التربيعيه', 'المعادلات التربيعيه', 'القانون العام', 'الجذور'],
  params: () => { const o = []; for (let r1 = -5; r1 <= 4; r1 += 1) for (let r2v = r1 + 1; r2v <= 6; r2v += 2) if (r1 !== 0 && r2v !== 0) o.push({ r1, r2: r2v }); return spread(o, 24); },
  build: ({ r1, r2: q }) => {
    const b = -(r1 + q); const c = r1 * q; const g = { f: 'quad', a: 1, b, c }; const e = graphText(g);
    return {
      title: `حل ${e} = ٠`, goal: 'الجذور حيث يقطع المنحنى محور السينات',
      scene: { kind: 'graph', data: { mode: 'quad', a: 1, b, c } },
      example: { q: `${e} = 0`, steps: [{ expr: `${e} = 0`, why: 'المعادلة' }, { expr: `(x ${sgn(-r1)})(x ${sgn(-q)}) = 0`, why: `عددين ضربهم ${c} ومجموعهم ${b}` }, { expr: `x = ${r1}, x = ${q}`, why: 'كل قوس = صفر' }], verify: { task: 'solve', expr: `${e} = 0`, expect: [r1, q] } },
      check: { q: 'كم الإحداثي السيني للرأس؟', verify: { task: 'evaluate', expr: `-(${b})/2`, expect: -b / 2 }, answer: show(-b / 2), wrong: [show(b / 2), show(c), show(-b)] },
    };
  },
});
add({
  id: 'g10-quad-graph', grade: 10, unit: 'الدوال', name: 'التمثيل البياني للدالة التربيعية', aliases: ['الدوال التربيعيه', 'القطع المكافئ', 'راس المنحنى', 'المنحنى'],
  params: () => { const o = []; for (const a of [1, -1, 2]) for (const h of [-2, 0, 1, 3]) for (const k of [-4, 1]) o.push({ a, h, k }); return spread(o, 22); },
  build: ({ a, h, k }) => {
    const b = -2 * a * h; const c = a * h * h + k; const g = { f: 'quad', a, b, c }; const e = graphText(g);
    return {
      title: `ارسم ص = ${e}`, goal: 'الرأس ومحور التماثل',
      scene: { kind: 'graph', data: { mode: 'quad', a, b, c } },
      example: { q: `x = -b/(2a)`, steps: [{ expr: `x = -(${b})/(2 × ${neg(a)})`, why: 'محور التماثل' }, { expr: `x = ${h}`, why: '' }, { expr: `y = ${graphValue(g, h)}`, why: `الرأس (${h}، ${k})` }], verify: [{ task: 'evaluate', expr: `-(${b})/(2*${a})`, expect: h }, { task: 'evaluate', expr: `${a}*(${h})^2 + (${b})*(${h}) + (${c})`, expect: k }] },
      check: { q: 'وين يقطع محور الصادات؟', verify: { task: 'evaluate', expr: `${a}*0^2 + (${b})*0 + (${c})`, expect: c }, answer: String(c), wrong: [k, b, a] },
    };
  },
});
const SETS = [['كرة القدم', 'السباحة'], ['الرسم', 'القراءة'], ['الرياضيات', 'العلوم'], ['المنقا', 'الموز'], ['الشاي', 'القهوة'], ['الحاسوب', 'الرياضة']];
add({
  id: 'g10-sets', grade: 10, unit: 'المجموعات', name: 'المجموعات وأشكال فن', aliases: ['المجموعات', 'اشكال فن', 'الاتحاد والتقاطع', 'فن'],
  params: () => { const o = []; for (let s = 0; s < SETS.length; s += 1) for (const [a, b, both] of [[12, 9, 4], [15, 10, 6], [8, 11, 3], [20, 14, 9]]) o.push({ s, a: a + s, b, both }); return spread(o, 22); },
  build: ({ s, a, b, both }) => {
    const [A, B] = SETS[s];
    return {
      title: `${A} و ${B}: ${a} و ${b}، والمشترك ${both}`, goal: 'ن(أ ∪ ب) = ن(أ) + ن(ب) − ن(أ ∩ ب)',
      scene: { kind: 'venn', data: { a, b, both, A, B } },
      example: { q: `${a} + ${b} - ${both}`, steps: [{ expr: `n(A ∪ B) = n(A) + n(B) - n(A ∩ B)`.replace(/n\(/g, 'ن(').replace(/A/g, 'أ').replace(/B/g, 'ب'), why: 'المشترك انعد مرتين' }, { expr: `${a} + ${b} - ${both}`, why: 'نعوّض' }, { expr: `${a + b - both}`, why: 'الاتحاد' }], verify: { task: 'evaluate', expr: `${a} + ${b} - ${both}`, expect: a + b - both } },
      check: { q: `كم واحد يحب ${A} بس؟`, verify: { task: 'evaluate', expr: `${a} - ${both}`, expect: a - both }, answer: String(a - both), wrong: [a, both, b - both] },
    };
  },
});
add({
  id: 'g10-geometric', grade: 10, unit: 'المتتابعات', name: 'المتتابعات الهندسية', aliases: ['المتتابعه الهندسيه', 'المتتاليه الهندسيه', 'الاساس'],
  read: (q) => {
    if (!q.has(/متتالي|متتابع|(?:^|\s)(?:ال)?حد(?=\s|$)|الحدود/) || q.has(/عام|نوني|مجموع/)) return null; const k = /الحد (?:رقم |ال)?(\d+)/.exec(q.t); if (!k || +k[1] < 2 || +k[1] > 12) return null; const n = +k[1];
    const m = /-?\d+(?:\s*(?:,|و)\s*-?\d+){2,}/.exec(q.t.replace(k[0], ' ')); if (m) { const L = m[0].split(/,|و/).map(Number); const r = L[1] / L[0]; return Number.isInteger(r) && r > 1 && L.every((v, i) => !i || v === L[i - 1] * r) ? { a: L[0], r, n, L } : null; }
    const a = q.after(/(?:حدها )?(?:ال)?اول(?:ها)?/); const r = q.after(/(?:ال)?(?:نسبه|اساس)\S*|تضرب في|نضرب في|تتضاعف في/); return q.has(/هندسي/) && a > 0 && r > 1 && Number.isInteger(a) && Number.isInteger(r) ? { a, r, n } : null;
  },
  params: () => { const o = []; for (const a of [1, 2, 3, 5]) for (const r of [2, 3, 4]) for (const n of [5, 6]) o.push({ a, r, n }); return spread(o, 22); },
  build: ({ a, r, n }) => {
    const tn = termOf({ mode: 'geo', a, r }, n);
    return {
      title: `${a}، ${a * r}، ${a * r * r}، … الحد رقم ${n}`, goal: 'نضرب في الأساس كل مرة',
      ans: String(tn),
      scene: { kind: 'pattern', data: { mode: 'geo', a, r, n } },
      example: { q: `T(${n}) = ${a} × ${r}^(${n} - 1)`, steps: [{ expr: `T(n) = ${a} × ${r}^(n - 1)`, why: `الأساس ${r}` }, { expr: `T(${n}) = ${a} × ${r}^${n - 1}`, why: 'نعوّض' }, { expr: `T(${n}) = ${tn}`, why: 'الحد' }], verify: { task: 'evaluate', expr: `${a}*${r}^(${n} - 1)`, expect: tn } },
      check: { q: 'كم مجموع أول ٣ حدود؟', verify: { task: 'evaluate', expr: `${a} + ${a * r} + ${a * r * r}`, expect: a + a * r + a * r * r }, answer: String(a + a * r + a * r * r), wrong: [a * r * r, 3 * a * r, a + a * r] },
    };
  },
});
add({
  id: 'g10-arc', grade: 10, unit: 'الدائرة', name: 'طول القوس ومساحة القطاع', aliases: ['طول القوس', 'مساحه القطاع', 'القطاع الدائري'],
  params: () => { const o = []; for (const r of [3, 4, 6, 9, 10, 12]) for (const deg of [30, 60, 90, 120]) if ((r + deg / 30) % 2 === 0 || r % 3 === 0) o.push({ r, deg }); return spread(o, 22); },
  build: ({ r, deg }) => {
    const L = (deg / 360) * 2 * Math.PI * r; const A = (deg / 360) * Math.PI * r * r;
    return {
      title: `قطاع ${deg}° في دائرة نق = ${r}`, goal: 'جزء من المحيط وجزء من المساحة',
      scene: { kind: 'circle', data: { mode: 'arc', r, deg } },
      example: { q: `${deg}/360 × 2π × ${r}`, steps: [{ expr: `L = θ/360 × 2πr`.replace('θ', 'هـ').replace('r', 'نق'), why: 'القانون' }, { expr: `${deg}/360 × 2π × ${r} = ${show((deg * 2 * r) / 360)}π`, why: 'نعوّض' }, { expr: `≈ ${r2(L)}`, why: 'طول القوس' }], verify: { task: 'evaluate', expr: `${deg}/360*2*pi*${r}`, expect: L } },
      check: { q: 'مساحة القطاع؟ (بدلالة π)', verify: { task: 'evaluate', expr: `${deg}/360*pi*${r}^2`, expect: A }, answer: `${show((deg * r * r) / 360)}π`, wrong: [`${show((deg * 2 * r) / 360)}π`, `${r * r}π`, `${show((deg * r) / 360)}π`] },
    };
  },
});
add({
  id: 'g10-vectors', grade: 10, unit: 'المتجهات', name: 'المتجهات والانسحاب', aliases: ['المتجهات', 'المتجه', 'طول المتجه'], uncertain: true,
  // twenty vectors with whole-number lengths, each moving one of the shapes (small enough to be drawn as they are)
  params: () => [[3, 4], [4, -3], [-6, 8], [6, 8], [-4, -3], [8, 6], [-8, -6], [4, 3], [-3, 4], [0, 5], [8, -6], [-8, 6], [-4, 3], [-6, -8], [3, -4], [5, 0], [6, -8], [0, -7], [-7, 0], [-3, -4]]
    .map(([dx, dy], i) => ({ s: i % SHAPES.length, dx, dy })),
  build: ({ s, dx, dy }) => {
    const pts = SHAPES[s].map(([x, y]) => ({ x: Math.round(x / 2), y: Math.round(y / 2) })); const T0 = { kind: 'translate', dx, dy };
    const len = Math.hypot(dx, dy);
    return {
      title: `المتجه (${dx}، ${dy}): طوله واتجاهه`, goal: 'طول المتجه = √(س² + ص²)',
      scene: { kind: 'transform', data: { points: pts.map((p) => [p.x, p.y]), t: T0 } },
      example: { q: `|(${dx}, ${dy})|`, steps: [{ expr: `√(${neg(dx)}^2 + ${neg(dy)}^2)`, why: 'فيثاغورس على المتجه' }, { expr: `√(${dx * dx + dy * dy})`, why: '' }, { expr: `${len}`, why: 'الطول' }], verify: { task: 'evaluate', expr: `sqrt((${dx})^2 + (${dy})^2)`, expect: len } },
      check: { q: `ضعف المتجه: كم طوله؟`, verify: { task: 'evaluate', expr: `sqrt((${2 * dx})^2 + (${2 * dy})^2)`, expect: 2 * len }, answer: String(2 * len), wrong: [len, len * len, len + 2] },
    };
  },
});

// ---------- grade 11
const MATS = [[[1, 2], [3, 4]], [[2, 0], [1, 3]], [[-1, 2], [4, 1]], [[3, -2], [0, 5]], [[2, 1], [1, 2]], [[0, 1], [-1, 0]]];
add({
  id: 'g11-matrix-add', grade: 11, unit: 'المصفوفات', name: 'جمع المصفوفات وطرحها', aliases: ['المصفوفات', 'جمع المصفوفات', 'طرح المصفوفات'], uncertain: true,
  params: () => { const o = []; for (let i = 0; i < MATS.length; i += 1) for (let j = 0; j < MATS.length; j += 1) if (i !== j && (i + j) % 2) o.push({ i, j, op: (i + 2 * j) % 3 ? 'add' : 'sub' }); return spread(o, 18); },
  build: ({ i, j, op }) => {
    const A = MATS[i]; const B = MATS[j]; const R = matrixResult(A, B, op); const s = op === 'add' ? '+' : '-';
    const M = (m) => `[${m[0].join(' ')} ; ${m[1].join(' ')}]`;
    return {
      title: `${op === 'add' ? 'جمع' : 'طرح'} مصفوفتين: ${M(A)} ${s} ${M(B)}`, goal: 'كل عنصر مع اللي في مكانه',
      scene: { kind: 'matrix', data: { A, B, op } },
      example: { q: `${M(A)} ${s} ${M(B)}`, steps: [{ expr: `${A[0][0]} ${s} ${neg(B[0][0])} = ${R[0][0]}`, why: 'العنصر الأول' }, { expr: `${A[1][1]} ${s} ${neg(B[1][1])} = ${R[1][1]}`, why: 'العنصر الأخير' }, { expr: M(R), why: 'الناتج' }], verify: R.flatMap((row, a) => row.map((v, b) => ({ task: 'evaluate', expr: `${A[a][b]} ${s} (${B[a][b]})`, expect: v }))) },
      check: { q: 'كم العنصر في الصف الثاني والعمود الأول؟', verify: { task: 'evaluate', expr: `${A[1][0]} ${s} (${B[1][0]})`, expect: R[1][0] }, answer: String(R[1][0]), wrong: [op === 'add' ? A[1][0] - B[1][0] : A[1][0] + B[1][0], A[1][0] * B[1][0], R[0][1]] },
    };
  },
});
add({
  id: 'g11-matrix-mul', grade: 11, unit: 'المصفوفات', name: 'ضرب المصفوفات', aliases: ['ضرب المصفوفات', 'صف في عمود'], uncertain: true,
  params: () => { const o = []; for (let i = 0; i < MATS.length; i += 1) for (let j = 0; j < MATS.length; j += 1) if (i !== j && (i * j + i) % 2 === 0) o.push({ i, j }); return spread(o, 18); },
  build: ({ i, j }) => {
    const A = MATS[i]; const B = MATS[j]; const R = matrixResult(A, B, 'mul');
    const M = (m) => `[${m[0].join(' ')} ; ${m[1].join(' ')}]`;
    const cell = (a, b) => `${A[a][0]}*(${B[0][b]}) + ${A[a][1]}*(${B[1][b]})`;
    return {
      title: `ضرب مصفوفتين: ${M(A)} × ${M(B)}`, goal: 'الصف × العمود',
      scene: { kind: 'matrix', data: { A, B, op: 'mul' } },
      example: { q: `${M(A)} × ${M(B)}`, steps: [{ expr: `${A[0][0]} × ${neg(B[0][0])} + ${A[0][1]} × ${neg(B[1][0])} = ${R[0][0]}`, why: 'الصف الأول × العمود الأول' }, { expr: `${A[1][0]} × ${neg(B[0][1])} + ${A[1][1]} × ${neg(B[1][1])} = ${R[1][1]}`, why: 'الصف الثاني × العمود الثاني' }, { expr: M(R), why: 'الناتج' }], verify: R.flatMap((row, a) => row.map((v, b) => ({ task: 'evaluate', expr: cell(a, b), expect: v }))) },
      check: { q: 'كم العنصر في الصف الأول والعمود الثاني؟', verify: { task: 'evaluate', expr: cell(0, 1), expect: R[0][1] }, answer: String(R[0][1]), wrong: [A[0][1] * B[0][1], R[1][0] === R[0][1] ? R[0][1] + 1 : R[1][0], A[0][0] * B[0][1]] },
    };
  },
});
add({
  id: 'g11-exp', grade: 11, unit: 'الدوال', name: 'الدوال الأسية', aliases: ['الدوال الاسيه', 'النمو الاسي', 'الاسس'],
  params: () => { const o = []; for (const base of [2, 3, 4, 5]) for (const k of [1, 2, 3]) o.push({ base, k }); return o; },
  build: ({ base, k }) => {
    const g = { f: 'exp', base, k };
    return {
      title: `ص = ${graphText(g)}`, goal: 'كل خطوة نضرب في الأساس',
      scene: { kind: 'graph', data: { mode: 'exp', base, k } },
      example: { q: `y = ${graphText(g)}, x = 3`, steps: [{ expr: `y = ${graphText(g).replace('x', '3')}`, why: 'نعوّض س = ٣' }, { expr: `y = ${k === 1 ? '' : `${k} × `}${base ** 3}`, why: '' }, { expr: `y = ${graphValue(g, 3)}`, why: 'الناتج' }], verify: { task: 'evaluate', expr: `${k}*${base}^3`, expect: graphValue(g, 3) } },
      check: { q: 'وين يقطع محور الصادات؟ (س = ٠)', verify: { task: 'evaluate', expr: `${k}*${base}^0`, expect: k }, answer: String(k), wrong: [0, base, k * base] },
    };
  },
});

// ---------- grade 12
add({
  id: 'g12-derivative', grade: 12, unit: 'التفاضل', name: 'الاشتقاق وميل المماس', aliases: ['المشتقه', 'الاشتقاق', 'التفاضل', 'ميل المماس', 'المماس'],
  params: () => { const o = []; for (const [a, b, c] of [[1, -2, 1], [1, 0, -4], [2, -4, 1], [-1, 2, 3], [1, 3, 0], [3, -6, 2], [-2, 4, 0]]) for (const x0 of [-1, 1, 2]) o.push({ a, b, c, x0 }); return spread(o, 21); },
  build: ({ a, b, c, x0 }) => {
    const g = { f: 'quad', a, b, c }; const e = graphText(g); const d = graphText({ f: 'line', m: 2 * a, c: b }); const m = 2 * a * x0 + b;
    return {
      title: `مشتقة ${e} عند س = ${x0}`, goal: 'المشتقة = ميل المماس',
      scene: { kind: 'graph', data: { mode: 'tangent', a, b, c, x0 } },
      example: { q: `d/dx (${e})`, steps: [{ expr: `f(x) = ${e}`, why: 'الدالة' }, { expr: `f'(x) = ${d}`, why: 'مشتقة سⁿ = ن سⁿ⁻¹' }, { expr: `f'(${x0}) = ${m}`, why: 'ميل المماس' }], verify: { task: 'derivative', expr: e, expect: d } },
      check: { q: `ميل المماس عند س = ${x0 + 1}؟`, verify: { task: 'evaluate', expr: `2*${a}*${x0 + 1} + (${b})`, expect: 2 * a * (x0 + 1) + b }, answer: String(2 * a * (x0 + 1) + b), wrong: [graphValue(g, x0 + 1), m, a * (x0 + 1) + b] },
    };
  },
});
add({
  id: 'g12-integral', grade: 12, unit: 'التكامل', name: 'التكامل والمساحة تحت المنحنى', aliases: ['التكامل', 'المساحه تحت المنحنى', 'التكامل المحدد'],
  params: () => { const o = []; for (const [a, b, c] of [[1, 0, 0], [1, 0, 1], [0, 2, 1], [1, 2, 0], [-1, 4, 0], [3, 0, 0], [0, 1, 3]]) for (const to of [1, 2, 3]) o.push({ a, b, c, to }); return spread(o, 21); },
  build: ({ a, b, c, to }) => {
    const g = a ? { f: 'quad', a, b, c } : { f: 'line', m: b, c }; const e = graphText(g);
    const area = (a * to ** 3) / 3 + (b * to ** 2) / 2 + c * to;
    const F = [a ? `${show(a / 3)}x^3` : '', b ? `${show(b / 2)}x^2` : '', c ? `${c}x` : ''].filter(Boolean).join(' + ').replace(/\+ -/g, '- ');
    return {
      title: `∫ من ٠ إلى ${to} لـ ${e}`, goal: 'التكامل يعطي المساحة تحت المنحنى',
      scene: { kind: 'graph', data: a ? { mode: 'area', a, b, c, from: 0, to } : { mode: 'area', f: 'line', m: b, c, from: 0, to } },
      example: { q: `∫(${e}) dx, 0 → ${to}`, steps: [{ expr: `F(x) = ${F}`, why: 'المشتقة العكسية' }, { expr: `F(${to}) - F(0)`, why: 'نعوّض الحدين' }, { expr: `${show(area)}`, why: 'المساحة' }], verify: { task: 'integral', expr: e, expect: area, from: 0, to } },
      check: { q: `والمساحة من ٠ إلى ${to + 1}؟`, verify: { task: 'integral', expr: e, expect: (a * (to + 1) ** 3) / 3 + (b * (to + 1) ** 2) / 2 + c * (to + 1), from: 0, to: to + 1 }, answer: show((a * (to + 1) ** 3) / 3 + (b * (to + 1) ** 2) / 2 + c * (to + 1)), wrong: [show(area), show(graphValue(g, to + 1)), show(area * 2)] },
    };
  },
});

// ---------- 5.13: Oman's grades 9 and 10, lesson by lesson (one file per half year)
for (const file of [om9a, om9b, om9c, om9d, om9e, om9f, om10a, om10b, om10c, om10d, om10e]) file(add, KIT);
// the Omani books say which grade and unit a topic is in (seven older topics stood in the wrong grade)
for (const t of T) { const l = lessonOfTopic(t.id); if (l) { t.grade = l.grade; t.unit = l.unitTitle; t.lesson = l.key; delete t.uncertain; } }

export const TEMPLATES = T;

// ------------------------------------------------------------------ the lessons

/** Normalized letters for searching (ة→ه, ى→ي, أإآ→ا, no diacritics, Western digits). */
export function searchForm(s) {
  return String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و')
    .replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** One lesson from a template and its numbers (a library lesson, or the teacher's own question: `id` then ends in «-my»). */
export function makeLesson(t, p, id = `${t.id}-my`) {
  const body = t.build(p); const c = choices(body.check.answer, body.check.wrong, hash(id));
  const vx = [].concat(body.example.verify); const vc = [].concat(body.check.verify);
  const more = Object.fromEntries(['ans', 'slip', 'back', 'cmp', 'table', 'hook', 'stage'].filter((k) => body[k]).map((k) => [k, body[k]]));
  return {
    id, grade: t.grade, gradeName: GRADE_NAMES[t.grade], unit: t.unit, topic: t.id, topicName: t.name, uncertain: Boolean(t.uncertain),
    title: body.title, goal: body.goal, scene: body.scene,
    example: { q: body.example.q, steps: body.example.steps, verify: vx },
    check: { q: body.check.q, choices: c.choices, answer: c.answer, verify: vc },
    verify: [...vx, ...vc], params: p, ...more, // 5.13: what the ways of explaining need (core/om-teach.js)
  };
}

/** How many there are, without building them: the program asks at its start (some 0.3 s of work, and 20 MB, saved). */
export const lessonCount = () => T.reduce((n, t) => n + t.params().length, 0);

let cache = null;
/**
 * Every lesson, built once. Each: {id, grade, gradeName, unit, topic, topicName, title, goal, scene, example,
 * check: {q, choices, answer, verify}, verify: [{task, expr, expect, from?, to?}], uncertain}
 */
export function allLessons() {
  if (cache) return cache;
  const out = T.flatMap((t) => t.params().map((p, i) => makeLesson(t, p, `${t.id}-${String(i + 1).padStart(2, '0')}`)));
  cache = out;
  return out;
}

/** The curriculum map: grades → units → topics (with lesson counts). */
export function curriculum() {
  const lessons = allLessons();
  const grades = [];
  for (let g = 1; g <= 12; g += 1) {
    const topics = T.filter((t) => t.grade === g).map((t) => ({ id: t.id, name: t.name, unit: t.unit, aliases: t.aliases || [], uncertain: Boolean(t.uncertain), count: lessons.filter((l) => l.topic === t.id).length }));
    grades.push({ grade: g, name: GRADE_NAMES[g], topics });
  }
  return grades;
}

export const lessonById = (id) => allLessons().find((l) => l.id === id) || null;

/** Topics matching words (name, aliases, unit), best first. */
export function findTopics(words, grade = null) {
  const q = searchForm(words).replace(/(^|\s)(درس|دروس|اشرح|شرح|عن|في|لي|لنا|ال)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return [];
  const qs = q.split(' ').filter((w) => w.length > 1);
  const scored = [];
  for (const t of T) {
    if (grade && t.grade !== grade) continue;
    const names = [t.name, ...(t.aliases || [])].map(searchForm);
    let s = 0;
    for (const n of names) {
      if (n === q) s = Math.max(s, 100);
      else if (Math.min(n.length, q.length) >= 3 && (n.includes(q) || q.includes(n))) s = Math.max(s, 60 + Math.min(n.length, q.length));
    }
    const unit = searchForm(t.unit);
    const words2 = names.join(' ').split(' ');
    const strip = (w) => w.replace(/^(وال|بال|ال|و|ب)/, '');
    const hits = qs.filter((w) => words2.some((x) => strip(x) === strip(w) || (strip(w).length > 3 && strip(x).startsWith(strip(w))))).length;
    s = Math.max(s, hits ? 20 + (hits * 30) / qs.length : 0);
    if (!s && qs.some((w) => unit.includes(strip(w)) && strip(w).length > 3)) s = 15;
    if (s) scored.push({ t, s });
  }
  return scored.sort((a, b) => b.s - a.s || a.t.grade - b.t.grade).map((x) => x.t);
}

/**
 * Searches the library: {text?, grade?, topic?} → lessons (at most `limit`).
 */
export function searchLessons({ text = '', grade = null, topic = null, limit = 60 } = {}) {
  const lessons = allLessons();
  let pool = lessons;
  if (topic) pool = pool.filter((l) => l.topic === topic);
  if (grade) pool = pool.filter((l) => l.grade === grade);
  const q = searchForm(text);
  if (q) {
    const topics = findTopics(text, grade);
    if (topics.length) {
      const order = new Map(topics.map((t, i) => [t.id, i]));
      pool = pool.filter((l) => order.has(l.topic)).sort((a, b) => order.get(a.topic) - order.get(b.topic));
    } else pool = pool.filter((l) => searchForm(`${l.title} ${l.topicName}`).includes(q));
  }
  return pool.slice(0, limit);
}

/** A random lesson (optionally in a topic / grade); `seed` makes it repeatable in tests. */
export function randomLesson({ text = '', grade = null, seed = Date.now() } = {}) {
  const pool = text ? searchLessons({ text, grade, limit: 10000 }) : allLessons().filter((l) => !grade || l.grade === grade);
  if (!pool.length) return null;
  const topics = [...new Set(pool.map((l) => l.topic))];
  const top = text ? pool.filter((l) => topics.slice(0, 3).includes(l.topic)) : pool;
  return top[Math.floor(rng(seed)() * top.length)];
}

// ------------------------------------------------------------------ a lesson as one playable scene

const LETTERS = ['أ', 'ب', 'ج', 'د'];
const arDigits = (s, o) => (o?.digits === 'latin' ? String(s) : String(s).replace(/[0-9]/g, (d) => AR[d]));
/** Maths inside an Arabic sentence: x → س, digits, a real minus. */
const SAY_LETTERS = { a: 'أ', b: 'ب', c: 'جـ', m: 'م', n: 'ن', T: 'ح', f: 'د', V: 'ح', L: 'ل', A: 'م', C: 'مح', P: 'ل', r: 'نق', h: 'ع', l: 'ل', w: 'ض' };
export function sayMaths(s, o) {
  return arDigits(String(s).replace(/d\/dx\s*/g, 'مشتقة ').replace(/(\d|\))n\b/g, '$1ن').replace(/xy\b/g, 'س ص').replace(/\b([abcmnTfVLACPrhlw])(?=\b|\d)/g, (k) => SAY_LETTERS[k]).replace(/\bx\b/g, 'س').replace(/\by\b/g, 'ص').replace(/(\d)x\b/g, '$1س').replace(/(\d)y\b/g, '$1ص')
    .replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\*/g, '×').replace(/(^|[\s(])-(?=\d)/g, '$1−').replace(/ - /g, ' − ').replace(/\./g, '٫'), o).replace(/(\d)٫(?!\d)/g, '$1.');
}

/**
 * The whole lesson as one live scene: an opening card, the scene's beats, the worked example line by
 * line (the class is asked «كم الجواب؟» before the last line), then the check question with four
 * choices (a pause to think) and its answer. Lesson beats carry `lesson` and keep the scene's last
 * state, so the scene painter's «previous state» is always one of its own.
 * @param {object} lesson from allLessons()
 * @param {(kind: string, data: object, o: object) => object} buildScene core/live-scenes.js buildScene
 * @param {{digits?: 'arabic'|'latin', calm?: boolean}} [o]
 */
export function lessonScene(lesson, buildScene, o = {}) {
  if (!lesson) return { ok: false, error: 'ما لقيت الدرس.' };
  const sc = buildScene(lesson.scene.kind, lesson.scene.data, o);
  if (!sc.ok) return sc;
  const first = sc.beats[0].state; const last = sc.beats.at(-1).state;
  const info = { id: lesson.id, grade: lesson.grade, gradeName: lesson.gradeName, unit: lesson.unit, topicName: lesson.topicName, title: lesson.title, goal: lesson.goal };
  const beats = [];
  beats.push({ op: 'intro', ms: 2600, anim: 'present', emotion: 'happy', say: sayMaths(`درس اليوم: ${lesson.topicName} 📚 ${lesson.goal}`, o), lesson: info, state: first });
  beats.push(...sc.beats);
  const steps = lesson.example.steps;
  steps.forEach((st, i) => {
    const lastLine = i === steps.length - 1;
    beats.push({
      op: 'worked', ms: 2200, anim: i === 0 ? 'write' : lastLine ? 'teacher_point' : 'write_fast',
      ask: lastLine && steps.length > 1 ? 'كم الجواب؟ 🤔' : undefined,
      say: sayMaths(`${i === 0 ? 'مثال: ' : ''}${st.why ? `${st.why}: ` : ''}${st.expr}`, o).slice(0, 140),
      lesson: { ...info, steps, shown: i + 1 }, state: last,
    });
  });
  const c = lesson.check;
  beats.push({ op: 'quiz', ms: 2000, anim: 'think', ask: `${sayMaths(c.q, o)} 🤔`.slice(0, 140), say: 'فكروا… أ، ب، ج، ولا د؟', lesson: { ...info, q: c.q, choices: c.choices, answer: c.answer, reveal: 0 }, state: last });
  beats.push({ op: 'reveal', ms: 2800, anim: 'celebrate', emotion: 'happy', say: sayMaths(`الجواب ${LETTERS[c.answer]}: ${c.choices[c.answer]} 👏`, o), lesson: { ...info, q: c.q, choices: c.choices, answer: c.answer, reveal: 1 }, state: last });
  return { ok: true, kind: sc.kind, title: sayMaths(`${lesson.gradeName ? `الصف ${lesson.gradeName} · ` : ''}${lesson.title}`, o), beats, lessonId: lesson.id, lesson: true };
}
