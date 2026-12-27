// Khalfoun 3.18: more live maths scenes for the lesson library, in the same beat language as 3.16
// (core/live-scenes.js): each beat says what moves (op), for how long (ms), what Khalfoun says and does
// (say / anim / emotion / react), whether the class is asked first (ask), a small surprise, and the
// scene's whole state after it. renderer/maths-painters.js draws them inside the same live card.
//
// Kinds: angle (protractor), triangle (Pythagoras squares, angle sum, trig ratios), circle (π unrolled,
// area cut in slices, arcs), graph (lines, parabolas, two lines, tangents, area, inequality rays,
// growth), chance (spinner, dice, coins), chart (bars, pie, the mean levelled), pattern (growing
// sequences), transform (reflect / translate / rotate / enlarge on a grid), volume (stacking cubes),
// ratio (mango juice mixing), tiles (algebra tiles: collect, expand, factorise), venn (sets), matrix.
// Pure: no DOM. Numbers in sentences are Arabic digits unless the teacher chose Latin.

import { mathPlain } from './math-layout.js';
import { apply as applyT, ruleOf, coord } from './transform2d.js';

export const MATHS_KINDS = ['angle', 'triangle', 'circle', 'graph', 'chance', 'chart', 'pattern', 'transform', 'volume', 'ratio', 'tiles', 'venn', 'matrix'];
export const MATHS_NAMES = {
  angle: 'المنقلة والزوايا', triangle: 'المثلث وفيثاغورس', circle: 'الدائرة وπ', graph: 'التمثيل البياني',
  chance: 'الاحتمال بالعجلة والنرد', chart: 'الأعمدة والقطاعات', pattern: 'الأنماط المتنامية', transform: 'التحويلات الهندسية',
  volume: 'الحجم بالمكعبات', ratio: 'النسبة بالعصير', tiles: 'بلاطات الجبر', venn: 'المجموعات (فن)', matrix: 'المصفوفات',
};

const AR = '٠١٢٣٤٥٦٧٨٩';
const digitsOf = (o) => (o?.digits === 'latin' ? 'latin' : 'arabic');
const fail = (error) => ({ ok: false, error });
const int = (v, lo, hi) => Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi;
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const round = (v, p = 2) => Math.round(v * 10 ** p) / 10 ** p;

/** A number for a sentence: Arabic digits, a real minus sign, at most 2 decimals (or `p`). */
export function numWord(v, o, p = 2) {
  const r = round(v, p);
  const s = Number.isInteger(r) ? String(Math.abs(r)) : String(Math.abs(r));
  const t = digitsOf(o) === 'latin' ? s : s.replace('.', '٫').replace(/[0-9]/g, (d) => AR[d]);
  return r < 0 ? `−${t}` : t;
}
/** Maths for a sentence, written as the board writes it. */
export function mathWord(src, o) {
  const s = mathPlain(String(src), { digits: digitsOf(o) });
  return digitsOf(o) === 'latin' ? s.replace(/\bx\b/g, 'س').replace(/\by\b/g, 'ص') : s;
}
/** p/q in lowest terms, as text «3/4» (or «2» when whole). */
export function fracText(p, q) {
  if (q < 0) { p = -p; q = -q; }
  const g = gcd(p, q); const a = p / g; const b = q / g;
  return b === 1 ? String(a) : `${a}/${b}`;
}

/** A beat list builder: each beat's state is the previous one patched. */
function beatsFrom(base) {
  const beats = [];
  const push = (b, patch = {}) => { const prev = beats.at(-1)?.state || base; beats.push({ ...b, state: { ...prev, ...patch } }); };
  return { beats, push };
}
const surprise = (o, name, react) => (o.calm ? {} : { surprise: name, ...(react ? { react } : {}) });

// ------------------------------------------------------------------ angle: the protractor

export function angleKind(deg) {
  if (deg < 90) return 'حادة';
  if (deg === 90) return 'قائمة';
  if (deg < 180) return 'منفرجة';
  if (deg === 180) return 'مستقيمة';
  return 'منعكسة';
}

function angleScene(data, o) {
  const deg = Number(data.deg); const mode = ['measure', 'line', 'point', 'vertical'].includes(data.mode) ? data.mode : 'measure';
  if (!int(deg, 1, mode === 'measure' ? 359 : mode === 'point' ? 359 : 179)) return fail('الزاوية لازم عدد صحيح من ١ إلى ١٧٩ (أو ٣٥٩ للقياس).');
  const N = (v) => numWord(v, o);
  const { beats, push } = beatsFrom({ deg, mode, ray: 0, arc: 0, other: 0, label: 0, opp: 0 });
  if (mode === 'measure') {
    push({ op: 'show', ms: 1800, anim: 'present', say: 'هذي المنقلة 📐 نحط مركزها على رأس الزاوية، وصفرها على الضلع الأول' });
    push({ op: 'rotate', ms: 2600 + Math.min(1800, deg * 8), anim: 'measure', ask: 'كم قياس هالزاوية؟ 🤔', ...surprise(o, 'hang', { at: 0.6, anim: 'amazed' }), say: `صاحبنا يدف الضلع الثاني… ويوقف عند ${N(deg)}°` }, { ray: 1 });
    push({ op: 'arc', ms: 1800, anim: 'teacher_point', say: `القوس من الصفر لين ${N(deg)}: الزاوية ${N(deg)}°` }, { arc: 1, label: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `${N(deg)}° زاوية ${angleKind(deg)} ✔️` }, {});
  } else if (mode === 'line' || mode === 'point') {
    const whole = mode === 'line' ? 180 : 360;
    const other = whole - deg;
    push({ op: 'show', ms: 1900, anim: 'present', say: mode === 'line' ? 'خط مستقيم: الزاوية عليه كلها ١٨٠° (نص لفة)' : 'حول النقطة لفة كاملة: ٣٦٠°' });
    push({ op: 'rotate', ms: 2400, anim: 'measure', say: `ضلع يقسمها: وحدة منها ${N(deg)}°` }, { ray: 1, arc: 1, label: 1 });
    push({ op: 'other', ms: 2600, anim: 'think', ask: 'كم الزاوية الثانية؟ 🤔', ...surprise(o, 'wobble'), say: `الباقي = ${N(whole)} − ${N(deg)} = ${N(other)}°` }, { other: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `${N(deg)} + ${N(other)} = ${N(whole)} ✔️` }, {});
  } else {
    push({ op: 'show', ms: 1900, anim: 'present', say: 'مستقيمين يتقاطعون مثل المقص ✂️' });
    push({ op: 'rotate', ms: 2200, anim: 'measure', say: `وحدة من الزوايا ${N(deg)}°` }, { ray: 1, arc: 1, label: 1 });
    push({ op: 'other', ms: 2600, anim: 'think', ask: 'كم الزاوية المقابلة لها بالرأس؟ 🤔', ...surprise(o, 'snap', { at: 0.7, anim: 'amazed' }), say: `نسكّر المقص ونفتحه: المقابلة لها بالرأس نفسها ${N(deg)}°، والمجاورة ${N(180 - deg)}°` }, { other: 1, opp: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `المتقابلة بالرأس متساوية: ${N(deg)}° و ${N(deg)}° ✔️` }, {});
  }
  return { ok: true, kind: 'angle', title: `${MATHS_NAMES.angle}: ${N(deg)}°`, beats };
}

// ------------------------------------------------------------------ triangle: Pythagoras, angle sum, trig

const TRIG_NAMES = { sin: 'جا', cos: 'جتا', tan: 'ظا' };
function triangleScene(data, o) {
  const N = (v) => numWord(v, o); const W = (s) => mathWord(s, o);
  const mode = ['pyth', 'leg', 'sum', 'trig'].includes(data.mode) ? data.mode : 'pyth';
  if (mode === 'sum') {
    const A = Number(data.A); const B = Number(data.B);
    if (!int(A, 10, 150) || !int(B, 10, 150) || A + B >= 170) return fail('زوايا المثلث: زاويتين مجموعهم أقل من ١٧٠.');
    const C = 180 - A - B;
    const { beats, push } = beatsFrom({ mode, A, B, C, tear: 0, line: 0, label: 0 });
    push({ op: 'show', ms: 1900, anim: 'present', say: `مثلث فيه زاويتين: ${N(A)}° و ${N(B)}°` });
    push({ op: 'tear', ms: 2400, anim: 'measure', ...surprise(o, 'snap'), say: 'نقص الزوايا الثلاث من الأطراف ✂️' }, { tear: 1 });
    push({ op: 'line', ms: 3000, anim: 'teacher_point', ask: 'لو حطيناهم جنب بعض، وش يطلع؟ 🤔', say: 'نرصّهم جنب بعض… صاروا خط مستقيم! ١٨٠°' }, { line: 1 });
    push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `الثالثة = ١٨٠ − ${N(A)} − ${N(B)} = ${N(C)}° ✔️` }, { label: 1 });
    return { ok: true, kind: 'triangle', title: `مجموع زوايا المثلث: ${N(A)}° و ${N(B)}°`, beats };
  }
  const a = Number(data.a); const b = Number(data.b); let c = Number(data.c);
  if (mode === 'leg') {
    if (!int(a, 1, 40) || !int(c, 2, 60)) return fail('فيثاغورس هنا بأضلاع صحيحة بس (٥ و ١٣). للكسور العشرية اشرحها على المسرح بشكل shape والأرقام عليه.');
    if (c <= a) return fail('فيثاغورس: الوتر أطول من الضلع.');
  } else if (!int(a, 1, 40) || !int(b, 1, 40)) return fail('فيثاغورس: أضلاع صحيحة من ١ إلى ٤٠.');
  const legs = mode === 'leg' ? [a, Math.sqrt(c * c - a * a)] : [a, b];
  if (mode !== 'leg') c = Math.sqrt(a * a + b * b);
  const whole = Number.isInteger(round(c, 6)) && Number.isInteger(round(legs[1], 6));
  const cText = whole ? N(c) : `√${N(round(c * c))}`;
  if (mode === 'trig') {
    const fn = TRIG_NAMES[data.fn] ? data.fn : 'sin';
    const ratio = { sin: [legs[0], c], cos: [legs[1], c], tan: [legs[0], legs[1]] }[fn];
    if (!whole) return fail('النسب المثلثية هنا بأضلاع صحيحة.');
    const { beats, push } = beatsFrom({ mode, a: legs[0], b: legs[1], c, fn, mark: 0, ratio: 0, squares: 0 });
    push({ op: 'show', ms: 2000, anim: 'present', say: `مثلث قائم: الأضلاع ${N(legs[0])} و ${N(legs[1])} والوتر ${N(c)}، والزاوية هـ عند القاعدة` });
    push({ op: 'mark', ms: 2600, anim: 'teacher_point', say: 'المقابل للزاوية (الأحمر)، والمجاور (الأزرق)، والوتر أطول ضلع (الأخضر)' }, { mark: 1 });
    push({ op: 'ratio', ms: 2800, anim: 'explain_hands', ask: `${TRIG_NAMES[fn]} هـ = ؟ 🤔`, ...surprise(o, 'wobble'), say: `${TRIG_NAMES[fn]} هـ = ${fn === 'sin' ? 'المقابل ÷ الوتر' : fn === 'cos' ? 'المجاور ÷ الوتر' : 'المقابل ÷ المجاور'}` }, { ratio: 1 });
    push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `${TRIG_NAMES[fn]} هـ = ${W(`${ratio[0]}/${ratio[1]}`)}${gcd(ratio[0], ratio[1]) > 1 ? ` = ${W(fracText(ratio[0], ratio[1]))}` : ''} ✔️` }, {});
    return { ok: true, kind: 'triangle', title: `النسب المثلثية: ${TRIG_NAMES[fn]} هـ`, beats };
  }
  const [p, q] = legs;
  const { beats, push } = beatsFrom({ mode, a: p, b: q, c, squares: 0, pour: 0, label: 0, mark: 0, ratio: 0 });
  push({ op: 'show', ms: 1900, anim: 'present', say: mode === 'leg' ? `مثلث قائم: الوتر ${N(c)} وضلع ${N(p)}، والضلع الثاني مجهول` : `مثلث قائم الزاوية: ضلعين ${N(p)} و ${N(q)}، والوتر مجهول` });
  push({ op: 'squares', ms: 2600, anim: 'magic', say: `نبني مربع على كل ضلع: ${N(p)}² = ${N(p * p)}${mode === 'leg' ? `، و ${N(c)}² = ${N(round(c * c))}` : ` و ${N(q)}² = ${N(round(q * q))}`}` }, { squares: 1 });
  push({ op: 'pour', ms: 3600, anim: 'teacher_point', ask: mode === 'leg' ? 'كم يبقى للمربع الثاني؟ 🤔' : 'المربع الكبير كم مربع فيه؟ 🤔', ...surprise(o, 'drip', { at: 0.55, anim: 'amazed' }), say: mode === 'leg' ? `${N(round(c * c))} − ${N(p * p)} = ${N(round(q * q))}` : `المربعين الصغار يصبون في الكبير: ${N(p * p)} + ${N(round(q * q))} = ${N(round(c * c))}` }, { pour: 1 });
  const ans = mode === 'leg' ? (Number.isInteger(round(q, 6)) ? N(q) : `√${N(round(q * q))}`) : cText;
  push({ op: 'done', ms: 2600, anim: 'celebrate', emotion: 'happy', say: `${mode === 'leg' ? 'الضلع' : 'الوتر'} = ${ans}${whole ? '' : ` ≈ ${N(round(mode === 'leg' ? q : c))}`} ✔️ (أ² + ب² = جـ²)` }, { label: 1 });
  return { ok: true, kind: 'triangle', title: `نظرية فيثاغورس: ${N(p)}${mode === 'leg' ? ` و ${N(c)}` : ` و ${N(q)}`}`, beats };
}

// ------------------------------------------------------------------ circle: π unrolled

function circleScene(data, o) {
  const r = Number(data.r); const mode = ['circumference', 'area', 'arc'].includes(data.mode) ? data.mode : 'circumference';
  if (!int(r, 1, 30)) return fail('نصف القطر من ١ إلى ٣٠.');
  const deg = Number(data.deg || 0);
  if (mode === 'arc' && !int(deg, 10, 350)) return fail('زاوية القطاع من ١٠ إلى ٣٥٠.');
  const N = (v) => numWord(v, o);
  const { beats, push } = beatsFrom({ r, mode, deg, roll: 0, slices: 0, arrange: 0, diam: 0, label: 0 });
  if (mode === 'circumference') {
    push({ op: 'show', ms: 1900, anim: 'present', say: `دائرة نصف قطرها ${N(r)}، يعني قطرها ${N(2 * r)} 🛞` });
    push({ op: 'roll', ms: 3800, anim: 'point_right', ...surprise(o, 'slip', { at: 0.9, anim: 'laugh' }), say: 'ندحرجها لفة وحدة… والإطار ينفرش على الأرض' }, { roll: 1 });
    push({ op: 'diam', ms: 3000, anim: 'count_fingers', ask: 'كم قطر يركب في هالخط؟ 🤔', say: 'نقيس بالقطر: واحد، اثنين، ثلاثة… وشوي! هذا π ≈ ٣٫١٤' }, { diam: 1 });
    push({ op: 'done', ms: 2600, anim: 'celebrate', emotion: 'happy', say: `المحيط = ٢ × π × ${N(r)} = ${N(2 * r)}π ≈ ${N(round(2 * Math.PI * r))} ✔️` }, { label: 1 });
    return { ok: true, kind: 'circle', title: `محيط الدائرة: نق = ${N(r)}`, beats };
  }
  if (mode === 'area') {
    push({ op: 'show', ms: 1900, anim: 'present', say: `دائرة نصف قطرها ${N(r)}: مثل خبزة رخال مدورة 🫓` });
    push({ op: 'slices', ms: 2600, anim: 'measure', say: 'نقطعها قطع صغيرة مثل البيتزا…' }, { slices: 1 });
    push({ op: 'arrange', ms: 3600, anim: 'magic', ask: 'لو رصيناها راس وكعب، وش يطلع؟ 🤔', ...surprise(o, 'wobble'), say: `نرصها راس وكعب: صارت تقريباً مستطيل! طوله نص المحيط (π × ${N(r)}) وعرضه ${N(r)}` }, { arrange: 1 });
    push({ op: 'done', ms: 2600, anim: 'celebrate', emotion: 'happy', say: `المساحة = π × ${N(r)}² = ${N(r * r)}π ≈ ${N(round(Math.PI * r * r))} ✔️` }, { label: 1 });
    return { ok: true, kind: 'circle', title: `مساحة الدائرة: نق = ${N(r)}`, beats };
  }
  const len = (deg / 360) * 2 * Math.PI * r;
  push({ op: 'show', ms: 1900, anim: 'present', say: `دائرة نصف قطرها ${N(r)}، وقطاع زاويته ${N(deg)}°` });
  push({ op: 'slices', ms: 2400, anim: 'measure', say: `القطاع جزء من الدائرة: ${mathWord(`${deg}/360`, o)} منها` }, { slices: 1 });
  push({ op: 'roll', ms: 3200, anim: 'teacher_point', ask: 'كم طول القوس؟ 🤔', ...surprise(o, 'crumbs'), say: 'نفرد القوس على خط ونقيسه' }, { roll: 1 });
  push({ op: 'done', ms: 2600, anim: 'celebrate', emotion: 'happy', say: `طول القوس = ${mathWord(`${deg}/360`, o)} × ٢π × ${N(r)} ≈ ${N(round(len))} ✔️` }, { label: 1 });
  return { ok: true, kind: 'circle', title: `طول القوس: ${N(deg)}° ونق = ${N(r)}`, beats };
}

// ------------------------------------------------------------------ graph: functions on the plane

/** f(x) for a graph spec. */
export function graphValue(g, x) {
  switch (g.f) {
    case 'line': return g.m * x + g.c;
    case 'quad': return g.a * x * x + g.b * x + g.c;
    case 'exp': return g.k * g.base ** x;
    default: return NaN;
  }
}
/** A function as engine text: «2x + 1», «x^2 - 4x + 3», «2^x». */
export function graphText(g) {
  const t = (c, v, first) => {
    if (c === 0) return '';
    const mag = Math.abs(c) === 1 && v ? '' : String(Math.abs(round(c, 4)));
    const s = c < 0 ? (first ? '-' : ' - ') : first ? '' : ' + ';
    return `${s}${mag}${v}`;
  };
  if (g.f === 'line') { const s = `${t(g.m, 'x', true)}${t(g.c, '', g.m === 0)}`; return s || '0'; }
  if (g.f === 'quad') { const s = `${t(g.a, 'x^2', true)}${t(g.b, 'x', false)}${t(g.c, '', false)}`; return s; }
  if (g.f === 'exp') return `${g.k === 1 ? '' : `${g.k} × `}${g.base}^x`;
  return '';
}

function graphScene(data, o) {
  const N = (v) => numWord(v, o); const W = (s) => mathWord(s, o);
  const mode = ['line', 'quad', 'two', 'tangent', 'area', 'ray', 'exp'].includes(data.mode) ? data.mode : 'line';
  const okNum = (v, lim = 20) => Number.isFinite(Number(v)) && Math.abs(Number(v)) <= lim;
  if (mode === 'ray') {
    const at = Number(data.at); const op = ['<', '>', '<=', '>='].includes(data.op) ? data.op : null;
    if (!okNum(at, 15) || !op) return fail('المتباينة: عدد وإشارة.');
    const closed = op.includes('=');
    const right = op.startsWith('>');
    const { beats, push } = beatsFrom({ mode, at, op, closed, right, dot: 0, ray: 0, test: 0 });
    const sym = { '<': '<', '>': '>', '<=': '≤', '>=': '≥' }[op];
    push({ op: 'show', ms: 1800, anim: 'present', say: `الحل س ${sym} ${N(at)}: نمثله على خط الأعداد` });
    push({ op: 'dot', ms: 2200, anim: 'teacher_point', say: closed ? `دائرة مليانة عند ${N(at)}: العدد نفسه من الحل` : `دائرة فاضية عند ${N(at)}: العدد نفسه مو من الحل` }, { dot: 1 });
    push({ op: 'ray', ms: 2600, anim: right ? 'point_right' : 'point_left', ask: 'لأي جهة نمد السهم؟ 🤔', ...surprise(o, 'hop'), say: right ? 'كل الأعداد الأكبر: السهم لليمين' : 'كل الأعداد الأصغر: السهم لليسار' }, { ray: 1 });
    push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `نجرب عدد من السهم: ${N(right ? at + 2 : at - 2)} ${sym} ${N(at)} صح ✔️` }, { test: 1 });
    return { ok: true, kind: 'graph', title: `تمثيل المتباينة: س ${sym} ${N(at)}`, beats };
  }
  let g; let g2 = null;
  if (mode === 'line' || mode === 'two' || mode === 'area' && data.f === 'line') {
    if (!okNum(data.m, 6) || !okNum(data.c, 12)) return fail('المستقيم: الميل والمقطع أعداد صغيرة.');
    g = { f: 'line', m: Number(data.m), c: Number(data.c) };
  }
  if (mode === 'quad' || mode === 'tangent' || (mode === 'area' && data.f !== 'line')) {
    if (![data.a, data.b, data.c].every((v) => okNum(v, 40)) || Number(data.a) === 0) return fail('الدالة التربيعية: أ ≠ ٠.');
    g = { f: 'quad', a: Number(data.a), b: Number(data.b), c: Number(data.c) };
  }
  if (mode === 'exp') {
    if (!int(data.base, 2, 5) || !int(data.k ?? 1, 1, 5)) return fail('الدالة الأسية: الأساس من ٢ إلى ٥.');
    g = { f: 'exp', base: Number(data.base), k: Number(data.k ?? 1) };
  }
  if (mode === 'two') {
    if (!okNum(data.m2, 6) || !okNum(data.c2, 12) || Number(data.m2) === Number(data.m)) return fail('المستقيمين لازم ميلهم مختلف.');
    g2 = { f: 'line', m: Number(data.m2), c: Number(data.c2) };
  }
  const xs = [-2, -1, 0, 1, 2];
  const base = { mode, g, g2, pts: 0, draw: 0, draw2: 0, mark: 0, x0: Number(data.x0 ?? 0), from: Number(data.from ?? 0), to: Number(data.to ?? 2), fill: 0 };
  const { beats, push } = beatsFrom(base);
  const name = `ص = ${W(graphText(g))}`;
  push({ op: 'show', ms: 1700, anim: 'present', say: `نرسم ${name} 📈` });
  const tbl = xs.map((x) => `(${N(x)}، ${N(round(graphValue(g, x)))})`).slice(1, 4).join(' ');
  push({ op: 'points', ms: 2800, anim: 'count_fingers', say: `نعوّض قيم س ونحط النقاط: ${tbl}` }, { pts: 1 });
  if (mode === 'line') {
    push({ op: 'draw', ms: 2600, anim: 'write', ask: 'وين يقطع محور الصادات؟ 🤔', ...surprise(o, 'slip', { at: 0.8, anim: 'laugh' }), say: 'نوصل النقاط بالمسطرة: كلها على خط واحد!' }, { draw: 1 });
    push({ op: 'mark', ms: 2600, anim: 'teacher_point', say: `الميل ${N(g.m)}: كل خطوة يمين ${g.m >= 0 ? 'يطلع' : 'ينزل'} ${N(Math.abs(g.m))}، والمقطع ${N(g.c)}` }, { mark: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `${name}: الميل ${N(g.m)} ويقطع الصادات عند ${N(g.c)} ✔️` }, {});
  } else if (mode === 'two') {
    const x = (g2.c - g.c) / (g.m - g2.m); const y = graphValue(g, x);
    push({ op: 'draw', ms: 2200, anim: 'write', say: 'المستقيم الأول' }, { draw: 1 });
    push({ op: 'draw2', ms: 2400, anim: 'write', ask: 'وين يتقابلون؟ 🤔', ...surprise(o, 'snap', { at: 0.9, anim: 'amazed' }), say: `والثاني: ص = ${W(graphText(g2))}` }, { draw2: 1 });
    push({ op: 'mark', ms: 2400, anim: 'teacher_point', say: `يتقاطعون عند ${coord({ x: round(x), y: round(y) }, digitsOf(o))}` }, { mark: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `الحل: س = ${N(x)}، ص = ${N(y)} ✔️` }, {});
  } else if (mode === 'quad') {
    const disc = g.b * g.b - 4 * g.a * g.c; const vx = -g.b / (2 * g.a); const up = g.a > 0;
    push({ op: 'draw', ms: 3000, anim: 'write', ask: up ? 'وين أوطى نقطة؟ 🤔' : 'وين أعلى نقطة؟ 🤔', ...surprise(o, 'slip', { at: 0.5, anim: 'laugh' }), say: up ? 'منحنى مثل الوادي (قطع مكافئ): صاحبنا يتزلج فيه!' : 'منحنى مثل الجبل (قطع مكافئ مفتوح لتحت): صاحبنا يتزلج عليه!' }, { draw: 1 });
    push({ op: 'mark', ms: 2600, anim: 'teacher_point', say: `الرأس عند س = ${N(vx)}، ${disc > 0 ? 'ويقطع محور السينات في نقطتين' : disc === 0 ? 'ويلمس محور السينات في نقطة' : 'وما يقطع محور السينات'}` }, { mark: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `الرأس ${coord({ x: round(vx), y: round(graphValue(g, vx)) }, digitsOf(o))} ✔️` }, {});
  } else if (mode === 'tangent') {
    const x0 = base.x0; const m = 2 * g.a * x0 + g.b;
    push({ op: 'draw', ms: 2600, anim: 'write', say: 'المنحنى' }, { draw: 1 });
    push({ op: 'mark', ms: 3000, anim: 'teacher_point', ask: `كم ميل المماس عند س = ${N(x0)}؟ 🤔`, ...surprise(o, 'slip'), say: `مسطرة تلمس المنحنى عند س = ${N(x0)} بس: هذا المماس` }, { mark: 1 });
    push({ op: 'done', ms: 2600, anim: 'celebrate', emotion: 'happy', say: `المشتقة ${W(`${round(2 * g.a, 4)}x${g.b ? ` ${g.b < 0 ? '-' : '+'} ${Math.abs(g.b)}` : ''}`)} = ${N(m)} عند س = ${N(x0)} ✔️` }, {});
  } else if (mode === 'area') {
    push({ op: 'draw', ms: 2400, anim: 'write', say: 'المنحنى' }, { draw: 1 });
    push({ op: 'fill', ms: 3200, anim: 'magic', ask: 'كم المساحة تحته؟ 🤔', ...surprise(o, 'drip'), say: `نعبي تحت المنحنى من ${N(base.from)} لين ${N(base.to)} بمستطيلات رفيعة… كل ما ترفّعت صارت أدق` }, { fill: 1 });
    push({ op: 'done', ms: 2600, anim: 'celebrate', emotion: 'happy', say: `التكامل يعطي المساحة بالضبط ✔️` }, { mark: 1 });
  } else {
    push({ op: 'draw', ms: 3000, anim: 'write', ask: 'كم بيصير عند س = ٣؟ 🤔', ...surprise(o, 'hop', { at: 0.85, anim: 'amazed' }), say: `كل خطوة يمين يتضاعف ×${N(g.base)}: يطير فوق!` }, { draw: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `عند س = ٣: ${N(graphValue(g, 3))} ✔️` }, { mark: 1 });
  }
  return { ok: true, kind: 'graph', title: `${MATHS_NAMES.graph}: ${name}${g2 ? ` و ص = ${W(graphText(g2))}` : ''}`, beats };
}

// ------------------------------------------------------------------ chance: spinner, dice, coins

export const CHANCE_COLORS = ['أحمر', 'أزرق', 'أخضر', 'أصفر'];
function chanceScene(data, o) {
  const N = (v) => numWord(v, o); const W = (s) => mathWord(s, o);
  const mode = ['spinner', 'dice', 'coins', 'two-dice'].includes(data.mode) ? data.mode : 'spinner';
  let fav; let total; let what;
  if (mode === 'spinner') {
    const parts = (data.parts || []).map(Number);
    if (parts.length < 2 || parts.length > 4 || !parts.every((p) => int(p, 1, 8))) return fail('العجلة: من لونين إلى ٤ ألوان.');
    const target = int(data.target, 0, parts.length - 1) ? Number(data.target) : 0;
    fav = parts[target]; total = parts.reduce((a, b) => a + b, 0); what = `اللون ${CHANCE_COLORS[target]}`;
    data = { ...data, parts, target };
  } else if (mode === 'dice') {
    const faces = (data.faces || []).map(Number);
    if (!faces.length || faces.length > 6 || !faces.every((f) => int(f, 1, 6)) || new Set(faces).size !== faces.length) return fail('النرد: أوجه من ١ إلى ٦.');
    fav = faces.length; total = 6; what = data.label || `العدد ${faces.map(N).join(' أو ')}`;
  } else if (mode === 'coins') {
    const heads = Number(data.heads); const n = Number(data.n || 2);
    if (!int(n, 1, 3) || !int(heads, 0, n)) return fail('العملات: من ١ إلى ٣.');
    const C = (a, b) => { let r = 1; for (let i = 0; i < b; i += 1) r = (r * (a - i)) / (i + 1); return r; };
    fav = C(n, heads); total = 2 ** n; what = `${N(heads)} صورة من ${N(n)} عملات`;
  } else {
    const sum = Number(data.sum);
    if (!int(sum, 2, 12)) return fail('مجموع نردين من ٢ إلى ١٢.');
    fav = 6 - Math.abs(7 - sum); total = 36; what = `مجموع ${N(sum)}`;
  }
  const { beats, push } = beatsFrom({ mode, ...data, fav, total, spin: 0, count: 0, label: 0, seed: (fav * 7 + total * 3) % 11 });
  const intro = { spinner: 'عجلة ملونة، والكل يتوقع وين بتوقف 🎡', dice: 'حجر نرد عادي: ستة أوجه 🎲', coins: 'نرمي عملات: صورة ولا كتابة؟ 🪙', 'two-dice': 'نرمي نردين ونجمع 🎲🎲' }[mode];
  push({ op: 'show', ms: 1800, anim: 'present', say: intro });
  push({ op: 'spin', ms: 3200, anim: 'drumroll', ask: `وش احتمال ${what}؟ 🤔`, ...surprise(o, mode === 'spinner' ? 'wobble' : 'bounce', { at: 0.8, anim: 'amazed' }), say: mode === 'spinner' ? 'تلف… وتلف… وتوقف!' : 'نرمي… ويتدحرج!' }, { spin: 1 });
  push({ op: 'count', ms: 2800, anim: 'count_fingers', say: `النواتج الممكنة ${N(total)}، واللي نبغاها ${N(fav)}` }, { count: 1 });
  push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `الاحتمال = ${W(`${fav}/${total}`)}${gcd(fav, total) > 1 && fav ? ` = ${W(fracText(fav, total))}` : ''} ✔️` }, { label: 1 });
  return { ok: true, kind: 'chance', title: `الاحتمال: ${what}`, beats };
}

// ------------------------------------------------------------------ chart: bars, pie, mean

function chartScene(data, o) {
  const N = (v) => numWord(v, o);
  const mode = ['bar', 'pie', 'mean'].includes(data.mode) ? data.mode : 'bar';
  const values = (data.values || []).map(Number);
  const labels = (data.labels || []).map((l) => String(l || '').slice(0, 12));
  if (values.length < 2 || values.length > 7 || !values.every((v) => int(v, 0, 60))) return fail('البيانات: من ٢ إلى ٧ قيم صغيرة.');
  while (labels.length < values.length) labels.push(N(labels.length + 1));
  const total = values.reduce((a, b) => a + b, 0);
  if (!total) return fail('البيانات كلها صفر.');
  const { beats, push } = beatsFrom({ mode, values, labels, grown: 0, level: 0, label: 0 });
  const top = values.indexOf(Math.max(...values));
  if (mode === 'bar') {
    push({ op: 'show', ms: 1700, anim: 'present', say: `${data.topic || 'البيانات'}: نرسمها أعمدة 📊` });
    push({ op: 'grow', ms: 1200 + values.length * 500, anim: 'count_fingers', ...surprise(o, 'bounce'), say: values.map((v, i) => `${labels[i]} ${N(v)}`).join('، ') }, { grown: 1 });
    push({ op: 'mark', ms: 2400, anim: 'teacher_point', ask: 'أي واحد الأكثر؟ 🤔', say: `الأطول: ${labels[top]} (${N(values[top])}) — هذا المنوال` }, { label: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `المجموع ${N(total)}، والفرق بين الأكثر والأقل ${N(Math.max(...values) - Math.min(...values))} ✔️` }, {});
    return { ok: true, kind: 'chart', title: `التمثيل بالأعمدة: ${data.topic || ''}`.trim(), beats };
  }
  if (mode === 'pie') {
    push({ op: 'show', ms: 1700, anim: 'present', say: `${data.topic || 'البيانات'}: كلها دائرة وحدة (٣٦٠°) 🥧` });
    push({ op: 'grow', ms: 1200 + values.length * 600, anim: 'measure', ...surprise(o, 'crumbs'), say: `كل واحد ياخذ قطاع على قده: ${labels[0]} = ${mathWord(`${values[0]}/${total}`, o)} × ٣٦٠ = ${N(round((values[0] / total) * 360))}°` }, { grown: 1 });
    push({ op: 'mark', ms: 2400, anim: 'teacher_point', ask: 'أي قطاع الأكبر؟ 🤔', say: `الأكبر: ${labels[top]}` }, { label: 1 });
    push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: `مجموع الزوايا ٣٦٠° ✔️` }, {});
    return { ok: true, kind: 'chart', title: `القطاعات الدائرية: ${data.topic || ''}`.trim(), beats };
  }
  const mean = total / values.length;
  push({ op: 'show', ms: 1700, anim: 'present', say: `أبراج مكعبات: ${values.map(N).join('، ')}` });
  push({ op: 'grow', ms: 1200 + values.length * 400, anim: 'count_fingers', say: `المجموع ${N(total)}، وعددهم ${N(values.length)}` }, { grown: 1 });
  push({ op: 'level', ms: 3600, anim: 'magic', ask: 'لو سويناهم كلهم نفس الطول؟ 🤔', ...surprise(o, 'wobble', { at: 0.5, anim: 'amazed' }), say: 'نشيل من الطويل ونعطي القصير لين يتساوون' }, { level: 1 });
  push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `المتوسط = ${N(total)} ÷ ${N(values.length)} = ${N(mean)} ✔️` }, { label: 1 });
  return { ok: true, kind: 'chart', title: `المتوسط الحسابي: ${values.map(N).join('، ')}`, beats };
}

// ------------------------------------------------------------------ pattern: growing sequences

export function termOf(p, n) { return p.mode === 'geo' ? p.a * p.r ** (n - 1) : p.mode === 'square' ? n * n + (p.c || 0) : p.a + (n - 1) * p.d; }
function patternScene(data, o) {
  const N = (v) => numWord(v, o); const W = (s) => mathWord(s, o);
  const mode = ['arith', 'geo', 'square'].includes(data.mode) ? data.mode : 'arith';
  const p = { mode, a: Number(data.a ?? 1), d: Number(data.d ?? 1), r: Number(data.r ?? 2), c: Number(data.c ?? 0) };
  const n = Number(data.n || 10);
  if (mode === 'arith' && (!int(p.a, -20, 30) || !int(p.d, -9, 9) || p.d === 0)) return fail('المتتابعة الحسابية: أساس من −٩ إلى ٩.');
  if (mode === 'geo' && (!int(p.a, 1, 9) || !int(p.r, 2, 4))) return fail('المتتابعة الهندسية: أساس ٢ إلى ٤.');
  if (mode === 'square' && !int(p.c, 0, 5)) return fail('الأعداد المربعة.');
  if (!int(n, 5, 30)) return fail('الحد المطلوب من ٥ إلى ٣٠.');
  const T = (k) => termOf(p, k);
  const { beats, push } = beatsFrom({ ...p, n, shown: 0, rule: 0, label: 0 });
  push({ op: 'show', ms: 1800, anim: 'present', say: `نمط يكبر: ${N(T(1))}، ${N(T(2))}، ${N(T(3))}…` }, { shown: 3 });
  const rule = mode === 'arith' ? `كل مرة ${p.d > 0 ? 'نزيد' : 'ننقص'} ${N(Math.abs(p.d))}` : mode === 'geo' ? `كل مرة نضرب في ${N(p.r)}` : 'كل شكل مربع: ن × ن';
  push({ op: 'grow', ms: 2600, anim: 'count_fingers', ask: 'كم بيصير الشكل الرابع؟ 🤔', ...surprise(o, 'bounce', { at: 0.7, anim: 'amazed' }), say: `${rule}: الرابع ${N(T(4))}` }, { shown: 4 });
  const ruleText = mode === 'arith' ? `${p.d}n ${p.a - p.d < 0 ? '-' : '+'} ${Math.abs(p.a - p.d)}` : mode === 'geo' ? `${p.a === 1 ? '' : `${p.a} × `}${p.r}^(n - 1)` : `n^2${p.c ? ` + ${p.c}` : ''}`;
  push({ op: 'rule', ms: 3000, anim: 'explain_hands', say: `القاعدة: الحد النوني = ${W(ruleText.replace(/\bn\b/g, 'ن').replace(/ \+ 0$/, ''))}` }, { rule: 1 });
  push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `الحد رقم ${N(n)} = ${N(T(n))} ✔️` }, { label: 1 });
  return { ok: true, kind: 'pattern', title: `${MATHS_NAMES.pattern}: ${N(T(1))}، ${N(T(2))}، ${N(T(3))}، …`, beats };
}

// ------------------------------------------------------------------ transform: on a grid

function transformScene(data, o) {
  const pts = (data.points || []).map((p) => ({ x: Number(p[0] ?? p.x), y: Number(p[1] ?? p.y) }));
  if (pts.length < 3 || pts.length > 5 || !pts.every((p) => int(p.x, -8, 8) && int(p.y, -8, 8))) return fail('الشكل: من ٣ إلى ٥ رؤوس صحيحة.');
  const T = data.t;
  if (!T || !['translate', 'reflect', 'rotate', 'dilate'].includes(T.kind)) return fail('التحويل: انسحاب أو انعكاس أو دوران أو تكبير.');
  const img = pts.map((p) => applyT(T, p));
  if (img.some((p) => Math.abs(p.x) > 12 || Math.abs(p.y) > 12)) return fail('الصورة تطلع برع الشبكة.');
  const { name, rule } = ruleOf(T, digitsOf(o));
  const { beats, push } = beatsFrom({ pts, img, t: T, move: 0, label: 0 });
  push({ op: 'show', ms: 1800, anim: 'present', say: `الشكل على الشبكة، رأسه الأول ${coord(pts[0], digitsOf(o))}` });
  const askText = { translate: 'لوين بيوصل؟ 🤔', reflect: 'وين بتطلع صورته في المراية؟ 🤔', rotate: 'وين بيصير بعد الدوران؟ 🤔', dilate: 'كم بيصير حجمه؟ 🤔' }[T.kind];
  push({ op: 'move', ms: 3400, anim: T.kind === 'reflect' ? 'magic' : T.kind === 'rotate' ? 'spin' : 'point_right', ask: askText, ...surprise(o, T.kind === 'reflect' ? 'wobble' : 'slip', { at: 0.6, anim: 'amazed' }), say: name }, { move: 1 });
  push({ op: 'rule', ms: 2600, anim: 'teacher_point', say: `${coord(pts[0], digitsOf(o))} صارت ${coord(img[0], digitsOf(o))}${rule ? ` — ${rule}` : ''}` }, { label: 1 });
  push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: T.kind === 'dilate' ? `نفس الشكل، والأطوال × ${numWord(Math.abs(T.k), o)} ✔️` : 'نفس الشكل ونفس الأطوال ✔️' }, {});
  return { ok: true, kind: 'transform', title: `${MATHS_NAMES.transform}: ${name}`, beats };
}

// ------------------------------------------------------------------ volume: stacking cubes

function volumeScene(data, o) {
  const N = (v) => numWord(v, o);
  const l = Number(data.l); const w = Number(data.w); const h = Number(data.h);
  if (!int(l, 1, 8) || !int(w, 1, 6) || !int(h, 1, 6)) return fail('الحجم: أبعاد من ١ إلى ٨.');
  const { beats, push } = beatsFrom({ l, w, h, layers: 0, label: 0 });
  push({ op: 'show', ms: 1800, anim: 'present', say: `صندوق طوله ${N(l)} وعرضه ${N(w)} وارتفاعه ${N(h)}: نعبيه مكعبات 📦` });
  push({ op: 'layer', ms: 2600, anim: 'count_fingers', say: `الطبقة الأولى: ${N(l)} × ${N(w)} = ${N(l * w)} مكعب` }, { layers: 1 });
  if (h > 1) push({ op: 'stack', ms: 1400 + h * 500, anim: 'strong', ask: 'كم مكعب كلها؟ 🤔', ...surprise(o, 'wobble', { at: 0.75, anim: 'amazed' }), say: `نكدّس ${N(h)} طبقات فوق بعض` }, { layers: h });
  push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `الحجم = ${N(l)} × ${N(w)} × ${N(h)} = ${N(l * w * h)} وحدة مكعبة ✔️` }, { label: 1, layers: h });
  if (h === 1) beats[1].ask = 'كم مكعب كلها؟ 🤔';
  return { ok: true, kind: 'volume', title: `${MATHS_NAMES.volume}: ${N(l)} × ${N(w)} × ${N(h)}`, beats };
}

// ------------------------------------------------------------------ ratio: juice mixing

function ratioScene(data, o) {
  const N = (v) => numWord(v, o);
  const a = Number(data.a); const b = Number(data.b); const k = Number(data.k || 2);
  if (!int(a, 1, 6) || !int(b, 1, 6) || !int(k, 2, 5)) return fail('النسبة: أعداد صغيرة من ١ إلى ٦، والمضاعف من ٢ إلى ٥.');
  const what = data.what === 'total' ? 'total' : 'water';
  const { beats, push } = beatsFrom({ a, b, k, poured: 0, scaled: 0, label: 0 });
  push({ op: 'show', ms: 1900, anim: 'present', say: `عصير منقا: ${N(a)} كاس منقا لكل ${N(b)} كاس ماي 🥭 (النسبة ${N(a)} : ${N(b)})` });
  push({ op: 'pour', ms: 3000, anim: 'coffee', ...surprise(o, 'drip'), say: `نصب ${N(a)} منقا و ${N(b)} ماي في الجك` }, { poured: 1 });
  push({ op: 'scale', ms: 3200, anim: 'count_fingers', ask: what === 'total' ? `لو كبّرنا الجك ${N(k)} مرات، كم كاس كلها؟ 🤔` : `لو حطينا ${N(a * k)} كاس منقا، كم كاس ماي؟ 🤔`, say: `نكبّر الوصفة ${N(k)} مرات: كل شي × ${N(k)}` }, { scaled: 1 });
  push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: what === 'total' ? `${N(a * k)} منقا + ${N(b * k)} ماي = ${N((a + b) * k)} كاس، ونفس الطعم ✔️` : `${N(a)} : ${N(b)} = ${N(a * k)} : ${N(b * k)} — نحتاج ${N(b * k)} كاس ماي ✔️` }, { label: 1 });
  return { ok: true, kind: 'ratio', title: `${MATHS_NAMES.ratio}: ${N(a)} : ${N(b)}`, beats };
}

// ------------------------------------------------------------------ tiles: algebra tiles

function tilesScene(data, o) {
  const N = (v) => numWord(v, o); const W = (s) => mathWord(s, o);
  const mode = ['collect', 'expand', 'factor'].includes(data.mode) ? data.mode : 'factor';
  if (mode === 'collect') {
    const xs = (data.xs || []).map(Number); const ns = (data.ns || []).map(Number);
    if (!xs.length || xs.length > 3 || !ns.length || ns.length > 3 || ![...xs, ...ns].every((v) => int(v, 1, 6))) return fail('الحدود: أعداد صغيرة.');
    const X = xs.reduce((a, b) => a + b, 0); const U = ns.reduce((a, b) => a + b, 0);
    const parts = []; xs.forEach((v, i) => { parts.push(`${v === 1 ? '' : v}x`); if (ns[i] !== undefined) parts.push(String(ns[i])); });
    ns.slice(xs.length).forEach((v) => parts.push(String(v)));
    const expr = parts.join(' + ');
    const { beats, push } = beatsFrom({ mode, xs, ns, sorted: 0, label: 0, expr });
    push({ op: 'show', ms: 1900, anim: 'present', say: `العبارة ${W(expr)}: كل س عود أزرق، وكل واحد مربع صغير` });
    push({ op: 'sort', ms: 3000, anim: 'count_fingers', ask: 'كم عود وكم مربع؟ 🤔', ...surprise(o, 'roll', { at: 0.6, anim: 'laugh' }), say: 'نجمع المتشابه مع بعض: العيدان هني، والمربعات هناك' }, { sorted: 1 });
    push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `${W(expr)} = ${W(`${X}x + ${U}`)} ✔️` }, { label: 1 });
    return { ok: true, kind: 'tiles', title: `تبسيط العبارة: ${W(expr)}`, beats };
  }
  const p = Number(data.p); const q = Number(data.q ?? 0); const a = Number(data.a ?? 1);
  if (mode === 'expand') {
    if (!int(a, 1, 5) || !int(p, 1, 6)) return fail('فك القوس: أعداد صغيرة.');
    const { beats, push } = beatsFrom({ mode, a, p, q: 0, built: 0, label: 0 });
    push({ op: 'show', ms: 1900, anim: 'present', say: `${W(`${a}(x + ${p})`)}: مستطيل عرضه ${N(a)} وطوله س + ${N(p)}` });
    push({ op: 'build', ms: 3000, anim: 'strong', ask: 'كم عود وكم مربع؟ 🤔', ...surprise(o, 'wobble'), say: `نعبيه: ${N(a)} عيدان س و ${N(a * p)} مربعات` }, { built: 1 });
    push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `${W(`${a}(x + ${p}) = ${a === 1 ? '' : a}x + ${a * p}`)} ✔️` }, { label: 1 });
    return { ok: true, kind: 'tiles', title: `فك الأقواس: ${W(`${a}(x + ${p})`)}`, beats };
  }
  if (!int(p, 1, 6) || !int(q, 1, 6)) return fail('التحليل بالبلاطات: عددين من ١ إلى ٦.');
  const expr = `x^2 + ${p + q}x + ${p * q}`;
  const { beats, push } = beatsFrom({ mode, a: 1, p, q, built: 0, label: 0 });
  push({ op: 'show', ms: 2000, anim: 'present', say: `${W(expr)}: مربع كبير س²، و ${N(p + q)} عيدان، و ${N(p * q)} مربعات صغيرة` });
  push({ op: 'build', ms: 3600, anim: 'strong', ask: 'كيف نرصها مستطيل؟ 🤔', ...surprise(o, 'wobble', { at: 0.7, anim: 'amazed' }), say: `نحط المربع الكبير في الزاوية، والعيدان على جنبين، والصغار تعبي الفراغ ${N(p)} × ${N(q)}` }, { built: 1 });
  push({ op: 'sides', ms: 2600, anim: 'teacher_point', say: `الطول س + ${N(p)}، والعرض س + ${N(q)}` }, { label: 1 });
  push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `${W(`${expr} = (x + ${p})(x + ${q})`)} ✔️` }, {});
  return { ok: true, kind: 'tiles', title: `التحليل بالبلاطات: ${W(expr)}`, beats };
}

// ------------------------------------------------------------------ venn: two sets

function vennScene(data, o) {
  const N = (v) => numWord(v, o);
  const a = Number(data.a); const b = Number(data.b); const both = Number(data.both);
  const names = [String(data.A || 'كرة القدم').slice(0, 14), String(data.B || 'السباحة').slice(0, 14)];
  if (!int(a, 1, 30) || !int(b, 1, 30) || !int(both, 0, Math.min(a, b))) return fail('المجموعات: الأعداد صغيرة، والمشترك ما يزيد عن أي وحدة.');
  const { beats, push } = beatsFrom({ a, b, both, names, drop: 0, overlap: 0, label: 0 });
  push({ op: 'show', ms: 1900, anim: 'present', say: `${N(a)} طلاب يحبون ${names[0]}، و ${N(b)} يحبون ${names[1]}` });
  push({ op: 'overlap', ms: 3000, anim: 'magic', ...surprise(o, 'bounce'), say: `${N(both)} منهم يحبون الثنين: يوقفون في النص (التقاطع)` }, { overlap: 1 });
  push({ op: 'drop', ms: 2800, anim: 'count_fingers', ask: 'كم طالب كلهم؟ 🤔', say: `${names[0]} بس: ${N(a - both)}، ${names[1]} بس: ${N(b - both)}` }, { drop: 1 });
  push({ op: 'done', ms: 2400, anim: 'celebrate', emotion: 'happy', say: `الاتحاد = ${N(a)} + ${N(b)} − ${N(both)} = ${N(a + b - both)} ✔️` }, { label: 1 });
  return { ok: true, kind: 'venn', title: `المجموعات: ${names[0]} و ${names[1]}`, beats };
}

// ------------------------------------------------------------------ matrix: 2×2

export function matrixResult(A, B, op) {
  if (op === 'add') return A.map((r, i) => r.map((v, j) => v + B[i][j]));
  if (op === 'sub') return A.map((r, i) => r.map((v, j) => v - B[i][j]));
  return A.map((r, i) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
}
function matrixScene(data, o) {
  const N = (v) => numWord(v, o);
  const okM = (M) => Array.isArray(M) && M.length === 2 && M.every((r) => Array.isArray(r) && r.length === 2 && r.every((v) => int(v, -9, 9)));
  const A = data.A; const B = data.B; const op = ['add', 'sub', 'mul'].includes(data.op) ? data.op : 'add';
  if (!okM(A) || !okM(B)) return fail('المصفوفات: ٢ × ٢ بأعداد صغيرة.');
  const R = matrixResult(A, B, op);
  const { beats, push } = beatsFrom({ A, B, op, R, cells: 0, label: 0 });
  push({ op: 'show', ms: 1900, anim: 'present', say: op === 'mul' ? 'نضرب مصفوفتين: صف من الأولى في عمود من الثانية' : `${op === 'add' ? 'نجمع' : 'نطرح'} مصفوفتين: كل عنصر مع اللي في مكانه` });
  const first = op === 'mul' ? `${N(A[0][0])}×${N(B[0][0])} + ${N(A[0][1])}×${N(B[1][0])} = ${N(R[0][0])}` : `${N(A[0][0])} ${op === 'add' ? '+' : '−'} ${N(B[0][0])} = ${N(R[0][0])}`;
  push({ op: 'cell', ms: 3000, anim: 'teacher_point', ask: 'كم العنصر الأول؟ 🤔', ...surprise(o, 'snap'), say: `الأول: ${first}` }, { cells: 1 });
  push({ op: 'cells', ms: 3400, anim: 'count_fingers', say: `والباقي بنفس الطريقة: ${N(R[0][1])}، ${N(R[1][0])}، ${N(R[1][1])}` }, { cells: 4 });
  push({ op: 'done', ms: 2200, anim: 'celebrate', emotion: 'happy', say: 'المصفوفة الناتجة جاهزة ✔️' }, { label: 1 });
  return { ok: true, kind: 'matrix', title: `${MATHS_NAMES.matrix}: ${op === 'mul' ? 'الضرب' : op === 'add' ? 'الجمع' : 'الطرح'}`, beats };
}

// ------------------------------------------------------------------ entry

export function buildMathsScene(kind, data = {}, o = {}) {
  switch (kind) {
    case 'angle': return angleScene(data, o);
    case 'triangle': return triangleScene(data, o);
    case 'circle': return circleScene(data, o);
    case 'graph': return graphScene(data, o);
    case 'chance': return chanceScene(data, o);
    case 'chart': return chartScene(data, o);
    case 'pattern': return patternScene(data, o);
    case 'transform': return transformScene(data, o);
    case 'volume': return volumeScene(data, o);
    case 'ratio': return ratioScene(data, o);
    case 'tiles': return tilesScene(data, o);
    case 'venn': return vennScene(data, o);
    case 'matrix': return matrixScene(data, o);
    default: return fail('ما أعرف هالنوع من الشرح.');
  }
}
