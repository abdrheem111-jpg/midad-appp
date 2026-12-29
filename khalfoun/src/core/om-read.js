// Khalfoun 5.13: reads a teacher's own maths question («اكتب ٤٥٠٠٠ بالصيغة العلمية», «حلل س² + ٥س + ٦»,
// «أوجد ميل المستقيم المار بالنقطتين (١، ٢) و(٣، ٨)») into plain parts, so each grade 9 / 10 lesson can
// pick out ITS numbers and answer at once, without Claude. Pure: no DOM, no engine.

import { light, numberOf } from './spoken-math.js';
import { evalExpr } from './maths-verify.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const NUM = String.raw`-?\d+(?:\.\d+)?`;

/** «الحد السادس» → 6. */
const ORDINAL = [null, 'اول', 'ثاني', 'ثالث', 'رابع', 'خامس', 'سادس', 'سابع', 'ثامن', 'تاسع', 'عاشر', 'حادي عشر', 'ثاني عشر', 'ثالث عشر', 'رابع عشر', 'خامس عشر', 'سادس عشر', 'سابع عشر', 'ثامن عشر', 'تاسع عشر', 'عشرين|عشرون', ...Array(4).fill(null), 'خامس والعشرين', ...Array(4).fill(null), 'ثلاثين|ثلاثون', ...Array(9).fill(null), 'اربعين|اربعون', ...Array(9).fill(null), 'خمسين|خمسون', ...Array(49).fill(null), 'ميه|مئه|مايه'];
/** Letters made comparable, signs and digits made plain, the unknowns س and ص made x and y. */
export function plainAsk(text) {
  let t = light(text).replace(/⁻¹/g, '^-1').replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[؟?!؛]/g, ' ').replace(/ئ/g, 'ئ')
    .replace(/[−–—⁻]/g, '-').replace(/[×✕·]/g, '*').replace(/÷/g, ' / ').replace(/π/g, ' pi ').replace(/⁰/g, '^0').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4').replace(/⁵/g, '^5')
    .replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4').replace(/√/g, ' sqrt ').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/٪/g, '%').replace(/٫/g, '.').replace(/٬/g, '').replace(/[:]/g, ' : ');
  t = t.replace(/\(\s*(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)\s*\)/g, ' ($1; $2) '); // a point
  t = t.replace(/(\d),(\d{3})(?!\d)/g, (m, a, b) => (/^0/.test(a) ? `${a}.${b}` : `${a}${b}`)).replace(/(\d),(\d)/g, '$1.$2').replace(/[,،]/g, ' , ');
  t = t.replace(/(?:^|\s)(?:ب|في )?(?:ال)?(?:ميه|مئه|مايه|مائه|ميت)(?=\s|$)/g, (m) => (/ب|في/.test(m) || /ال/.test(m) ? ' % ' : m));
  if (/احتمال|سحب|كيس|صندوق/.test(t)) t = t.replace(/(\d+|الثنتين|الاثنين|الاثنتين|كلهن|كلهم|كره|كرات|حبات) صفر(?=\s|$)/g, '$1 صفراء').replace(/(?:^|\s)صفر(?= و ?\d| و ?\S+ (?:حمر|خضر|زرق))/g, ' صفراء'); // four yellow ones, not four and a zero
  t = t.replace(/(^|\s)وجذر(?=\s)/g, '$1و جذر').replace(/(^|\s)(ال)?حد (?:ال)([ء-ي]+(?: عشر)?)(?=\s|$)/g, (m, a, b, w) => { const k = ORDINAL.findIndex((o) => o && new RegExp(`^(?:${o})$`).test(w)); return k > 0 ? `${a}الحد ${k}` : m; }); // «الحد السادس», «الحد العشرين»
  t = t.replace(/(?<=\s)حال (?=-?\d|(?:ال)?(?:اعداد|قيم|درجات|بيانات))/g, 'ل ').replace(/(^|\s)(متر|كيلو|لتر|ريال|سم|ساعه|طن) و(نص|نصف|ربع)(?=\s|$)/g, (m, a, u, w, at) => (/\d\s*$|(?:^|\s)(?:ال|ب)?اجر\S*$/.test(t.slice(0, at)) ? m : `${a}${w === 'ربع' ? '1.25' : '1.5'} ${u}`)); // «حال ١٢٥» is «for 125», «متر ونص»
  // numbers said as words
  const w = t.split(/\s+/).filter(Boolean); const out = [];
  for (let i = 0; i < w.length;) { const n = /^\d/.test(w[i]) ? null : numberOf(w, i); if (n && !(w[i] === 'واحد' && (/^(?:من|طالب|ما|ثاني|غير|فوق|واقف|علي|ي[ء-ي]{3,})$/.test(w[i + 1] || '') || /^(?:كل|ولا|وواحد|اي)$/.test(w[i - 1] || '')))) { out.push(String(n[0])); i += n[1]; } else {
    const both = /^و./.test(w[i]) ? numberOf([w[i].slice(1), ...w.slice(i + 1)], 0) : null; // «خمسين وستين»: two numbers
    if (both && !/^\d/.test(w[i].slice(1))) { out.push('و', String(both[0])); i += both[1]; } else { out.push(w[i]); i += 1; }
  } }
  t = ` ${out.join(' ')} `;
  t = t.replace(/(^\s*|\s(?:كم|احسب|يساوي|حل|في|ضرب|قوس|\()\s)ناقص\s+(?=\d)/g, '$1-');
  for (const [re, sym] of [[/\s(?:زائد|زايد)\s/g, ' + '], [/\s(?:ناقص)\s/g, ' - '], [/\s(?:مضروب في|ضرب)\s/g, ' * '], [/\s(?:تقسيم|مقسوم على|مقسوم علي)\s/g, ' / '], [/\s(?:تربيع)(?=\s)/g, '^2'], [/\s(?:تكعيب)(?=\s)/g, '^3'], [/\s(?:يساوي|تساوي)\s/g, ' = '], [/\sسالب\s+(?=[\dسص])/g, ' -'], [/\s(?:اس|للقوه)\s+(?=-?\d|\()/g, '^'], [/\sالجذر التربيعي (?:ل|لل|للعدد |للرقم )\s*(?=\d)/g, ' sqrt '], [/\sجذر\s+(?=\d)/g, ' sqrt ']]) t = t.replace(re, sym).replace(re, sym);
  t = t.replace(/(?<=[\dسص)]) علي (?=[\dسص(])/g, ' / ');
  t = t.replace(/(\d) اس (سالب |-)?(?:(نص|نصف|ثلث|ثلثين|ربع)|(?:ثلاث|ثلاثه|3) (?:ا)?(رباع))(?=\s)/g, (m, d, s, w, q) => `${d}^(${s ? '-' : ''}${q ? '3/4' : { نص: '1/2', نصف: '1/2', ثلث: '1/3', ثلثين: '2/3', ربع: '1/4' }[w]})`); // «٢٧ أس ثلثين»
  t = t.replace(/(\^-?\d+) في (?=-?\d)/g, '$1 * ').replace(/(\d) في (?=10 ?\^)/g, '$1 * '); // «٢ أس ٣ في ٢ أس ٤», «٣ في ١٠ أس ٥»
  // half, a third… of the unknown («نص س»), or a slope said as a fraction («الميل ثلثين»)
  t = t.replace(/\s(?:ثلاث|ثلاثه|3) (?:ا)?رباع\s/g, ' 3/4 ').replace(/\sثلثين\s/g, ' 2/3 ').replace(/\s(نص|نصف|ثلث|ربع)(?= (?:س|ص|سين|صاد)\s)/g, (m, w) => ` (${{ نص: '1/2', نصف: '1/2', ثلث: '1/3', ربع: '1/4' }[w]})`)
    .replace(/((?:ال)?ميل(?:ه|ها)?(?: (?:هو|يساوي|=))?) (نص|نصف|ثلث|ربع)(?=\s)/g, (m, a, w) => `${a} ${{ نص: '1/2', نصف: '1/2', ثلث: '1/3', ربع: '1/4' }[w]}`);
  t = t.replace(/\s(?:ال)?سين(?=\s)/g, ' س').replace(/\sصاد(?=\s)/g, ' ص');
  t = t.replace(/\sو([سص])(?=\s|$)/g, ' و $1'); // «٢س + ص = ٧ وس + ص = ٥»: the «و» joins two equations
  // س and ص standing as unknowns (not inside a word)
  const L = 'ء-ي'; const un = (ar, la) => { t = t.replace(new RegExp(`(?<![${L}])${ar}(?![${L}])`, 'g'), la); };
  un('س', 'x'); un('ص', 'y');
  if (/[xy]/.test(t) && !/احتمال/.test(t)) for (const [re, sym] of [[/\s(?:اكبر|اكثر) من (?:او )?(?:يساوي|=)\s/g, ' >= '], [/\s(?:اصغر|اقل) من (?:او )?(?:يساوي|=)\s/g, ' <= '], [/\s(?:اكبر|اكثر) من\s(?=-?[\dxy(])/g, ' > '], [/\s(?:اصغر|اقل) من\s(?=-?[\dxy(])/g, ' < ']]) t = t.replace(re, sym);
  t = t.replace(/(\d+(?:\.\d+)?)\s*(?:\* )?(?:في )?قوس (-?\d*\s*[xy]\s*[+-]\s*\d+)(?: (?:سكر|قفل|اقفل|نهايه) (?:ال)?قوس)?(?=\s*(?:=|<|>|$))/g, '$1($2)').replace(/(?:^|\s)((?:\d+)?[xy]\s*[+-]\s*\d+)\s+(?:الكل|كله|كلها)\s*(?:\^\s*2|تربيع)/g, ' ($1)^2');
  t = t.replace(/(\d+(?:\.\d+)?) في (-?\d*[xy]\s*[+-]\s*\d+)( .*?) (?:و)?(?:ال)?قوس فيه \2(?=\s|$)/, '$1($2)$3'); // «٤ في س ناقص ١ يساوي ٢٠ القوس فيه س ناقص ١»
  t = t.replace(/(?:^|\s)(د|هـ|ه|ع|ق|ر) (-?\d+(?:\.\d+)?) في (?:ال)?داله (?:(?:د|هـ|ه|ع|ق|ر)\(?x?\)? = )?((?:-?\d*x|-?\d)[0-9x^ +\-*/().]*)/, ' $1(x) = $3 , $1($2) '); // «عوض د سالب ٣ في الدالة س تربيع ناقص ٢»
  if (/(?:^|\s)(?:نفك|فك|ضرب|نضرب|توزيع|نوزع)(?=\s)/.test(t)) t = t.replace(/(?<=\s)(-?\d*[xy] [+-] \d+) في (-?\d*[xy] [+-] \d+)(?=\s|$)/g, '($1)($2)'); // «كيف نفك س زائد ٢ في س زائد ٣»
  t = t.replace(/(?<=^|\s)(د|هـ|ه|ع|ق|ر) ([xy]) =/g, '$1($2) ='); t = t.replace(/(?<=(?:كم|جيب|هات|طلع|احسب|اوجد|قيمه|حسب|لي|لهم|هي|هو|و) )(د|هـ|ه|ع|ق|ر) (?:ال)?(-?\d+(?:\.\d+)?)(?=\s|$)/g, (m, f, v) => (new RegExp(`(?:^|\\s)${f}\\([xy]\\)`).test(t) ? `${f}(${v})` : m)); // «د س تساوي ٣س ناقص ٤ كم د ٥»
  t = t.replace(/(\d+\s*x(?:\s*\^\s*\d+)?) (?=y(?:\s*\^\s*\d+)?(?:\s|$|\)))/g, '$1');
  t = t.replace(/(\d)\s+(?=[xy](?![a-z]))/g, '$1').replace(/(\d\/\d\))\s+(?=[xy](?![a-z]))/g, '$1').replace(/([xy])\s*\^\s*/g, '$1^').replace(/([xy])(\d)(?=\s*(?:[-+=)<>]|$|\s))/g, '$1^$2').replace(/\)\s*\^\s*/g, ')^').replace(/\s+/g, ' ');
  return t.trim();
}

/** «3 1/2» is 7/2, and «1/2 ÷ 1/4» divides one fraction by the other: written so that a sum cannot be read another way. */
export function soundFractions(t) {
  const u = t.replace(/(?<![\d./])(\d+)\s+(\d+)\/(\d+)(?![\d./])/g, (m, w, a, b) => (Number(a) < Number(b) ? `(${Number(w) * Number(b) + Number(a)}/${b})` : m));
  return /\s\/\s/.test(u) ? u.replace(/(?<![\d./(])(\d+)\/(\d+)(?![\d./)])/g, '($1/$2)') : u;
}
/** The runs of the text that are only maths («x^2 + 5x + 6», «3/4 + 1/2»), longest first. */
export function mathRuns(text) {
  const t = soundFractions(text); const runs = t.match(/(?:sqrt|pi|[0-9.xy+\-*/^()=<>\s]){1,}/g) || [];
  return runs.map((r) => r.trim().replace(/^[+*/=)]+|[+\-*/^(=]+$/g, '').trim()).filter((r) => /[0-9xy]/.test(r)).sort((a, b) => b.length - a.length);
}

/** The polynomial's coefficients [c0, c1, c2, c3] of an expression in one letter, or null when it is not one (degree ≤ 3). */
export function polyOf(expr, letter = 'x') {
  try {
    const f = (v) => evalExpr(expr, { [letter]: v }); const y = [0, 1, 2, 3].map(f); if (!y.every(Number.isFinite)) return null;
    const d1 = [y[1] - y[0], y[2] - y[1], y[3] - y[2]]; const d2 = [d1[1] - d1[0], d1[2] - d1[1]]; const d3 = d2[1] - d2[0];
    const c3 = d3 / 6; const c2 = d2[0] / 2 - 3 * c3; const c1 = d1[0] - c2 - c3; const c = [y[0], c1, c2, c3].map((v) => Math.round(v * 1e6) / 1e6);
    const g = (v) => c[0] + c[1] * v + c[2] * v * v + c[3] * v ** 3; if (![-2, 0.5, 5, 7].every((v) => Math.abs(g(v) - f(v)) < 1e-5 * Math.max(1, Math.abs(g(v))))) return null;
    return c;
  } catch { return null; }
}

/** «3x + 2y - 4» → {x: 3, y: 2, c: -4}, or null when it is not a straight line in x and y. */
export function linearOf(expr) {
  try {
    const f = (x, y) => evalExpr(expr, { x, y }); const c = f(0, 0); const a = f(1, 0) - c; const b = f(0, 1) - c; const r = (v) => Math.round(v * 1e6) / 1e6;
    if (![a, b, c].every(Number.isFinite) || Math.abs(f(3, -2) - (3 * a - 2 * b + c)) > 1e-6 || Math.abs(f(2, 5) - (2 * a + 5 * b + c)) > 1e-6) return null;
    return { x: r(a), y: r(b), c: r(c) };
  } catch { return null; }
}

/**
 * The question's parts.
 * @returns {{t: string, n: number[], points: number[][], runs: string[], has: (re: RegExp) => boolean, after: (re: RegExp) => number|null, before: (re: RegExp) => number|null}}
 */
export function readAsk(text) {
  let t = plainAsk(text);
  // points as they are said: «النقطتين ٢ و٣ و٥ و٩», «النقطة ١ و٥»
  if (!/; /.test(t) && /نقط|ميل|مسافه|منتصف|مستقيم/.test(t)) {
    const N = `(${NUM})`; t = t.replace(new RegExp(`${N} و ?${N} و ?${N} و ?${N}(?![\\d.])`), '($1; $2) و ($3; $4)');
    if (!/; /.test(t)) t = t.replace(new RegExp(`((?:وال|ال|بال|لل|و)?نقطه) ${N} و ?${N}(?![\\d.])`, 'g'), '$1 ($2; $3)');
    if (!/; /.test(t)) t = t.replace(new RegExp(`بين ${N} و ?${N} (?:و|وبين|و بين) ?${N} و ?${N}(?![\\d.])`), 'بين ($1; $2) و ($3; $4)');
  }
  const points = [...t.matchAll(new RegExp(String.raw`\((${NUM}); (${NUM})\)`, 'g'))].map((m) => [Number(m[1]), Number(m[2])]);
  const n = [...t.replace(/\^\s*\(?-?\d+(?:\/\d+)?\)?/g, ' ').matchAll(new RegExp(String.raw`(?<![\d.a-z])${NUM}`, 'g'))].map((m) => Number(m[0]));
  const num = (m, i) => (m ? Number(m[i]) : null);
  return {
    t, n, points, runs: mathRuns(t.replace(/;/g, ' , ')), has: (re) => re.test(t),
    after: (re) => { const m = new RegExp(String.raw`(?:${re.source})[^\d^-]{0,28}(${NUM})`).exec(t); return num(m, m?.length - 1); }, // (a power is not «the number after»: «نق تربيع»)
    before: (re) => num(new RegExp(String.raw`(${NUM})\s*(?:${re.source})`).exec(t), 1),
  };
}

/**
 * Words that change what is asked: [said in the question, seen in the worked lesson]. «كم محيط ربع الدائرة» is not «كم محيط الدائرة»:
 * when the lesson does not speak of the quarter, the question was not understood and Khalfoun does not answer it by himself.
 */
const SENSE = [
  [/مباشر|خط (?:ال)?نظر/, /مباشر|وتر/], [/مميز/, /مميز/],   [/محيط(?!ي)/, /محيط|القوس|مجموع الأضلاع/], [/مساح/, /مساح/], [/حجم|(?:^|\s)(?:يسع|تسع|سعت)\S*/, /حجم/], [/سطح/, /سطح|جانبي/], [/(?:نصف|نص) (?:ال)?(?:دائره|كره)/, /نصف (?:ال)?(?:دائر|كر)|180|½/], [/ربع (?:ال)?(?:دائره|كره)/, /ربع|90/],
  [/(?:^|\s)قبل(?=\s|$)|الاصلي/, /قبل|الأصل/], [/اضافي/, /إضافي/], [/\d (?:ثانيه|ثواني|ثوان)(?=\s|$)/, /ثاني|ثواني|ثوان/], [/\d (?:دقيقه|دقايق|دقائق)/, /دقي|دقائ| د(?=\s|$)/], [/مقصوص|محذوف|مفرغ|مظلل|الباقي|مقطوع منه/, /نطرح|الباقي|نشيل|مقصوص|ناقص/],
  [/متشابه/, /متشابه|تشابه|نفس الشكل/], [/متطابق/, /متطابق|تطابق/], [/(?:^|\s)(?:ال)?مجموع(?:هم|هما|ها|هن)?(?=\s|$)/, /مجموع|\+|نجمع/], [/(?:^|\s)(?:ال)?فرق(?=\s|$)/, /فرق|نطرح| - /], [/يقطع|يتقاطع|تقاطع/, /قطع|تقاطع|تقاطع|∩|يقطع|عند|مشترك/], [/(?:^|\s)(?:ال)?راس(?=\s|$)/, /رأس/],
  [/كل (?:سنه|عام|شهر)|سنوي/, /سنة|سنوي|سنين|شهر|عام/], [/منوال/, /منوال/], [/وسيط/, /وسيط/], [/(?:^|\s)(?:ال)?مدي(?=\s|$)/, /المدى/], [/(?:ال)?(?:وسط|متوسط) (?:ال)?حسابي|(?:^|\s)(?:ال)?متوسط(?=\s|$)/, /متوسط|وسط|معدل/], [/ربيع/, /ربيع/],
  [/(?:^|\s)(?:ال)?ميل(?:ه|ها)?(?=\s|$)/, /ميل/], [/مماس/, /مماس/], [/معدل (?:ال)?تغير/, /معدل|ميل/], [/عكسيه|معكوس|\^\s*\(?-1\)?\s*\(/, /عكسي|معكوس|\^\(?-1/], [/∘/, /∘|مركب/], [/(?:بدون|من غير|بلا|دون) (?:ال)?ارجاع/, /إرجاع|نرجع/], [/علي الاقل/, /الأقل/], [/مختلف/, /مختلف|غير/],
  [/زاويه (?:ال)?اتجاه/, /اتجاه/], [/فائد|فوائد/, /فائد/], [/خسار|خسر/, /خسار|خصم|نقص|نزل/], [/(?:^|\s)(?:ب|ال)?ربح/, /ربح|زياد/], [/سرع/, /سرع|تناسب|طرد|عكس/], [/تسارع|تباط/, /تسارع|تباط/],
  [/اسطوان/, /أسطوان/], [/مخروط/, /مخروط/], [/كره(?=\s|$)(?! (?:قدم|القدم|سله|السله|طائره|اليد))|(?:^|\s)(?:ل|ال)?كره(?= (?:قطر|نصف|نق))/, /كرة|كرات|لون|احتمال/], [/هرم/, /هرم/], [/منشور/, /منشور/], [/شبه (?:ال)?منحرف/, /شبه/], [/متوازي (?:ال)?اضلاع/, /متوازي/], [/رباعي/, /رباعي|360|180/], [/مركزي/, /مركزي/], [/(?:^|\s)(?:ال)?وتر(?=\s|$)/, /وتر|جا|فيثاغورث/],
];
/** What the answer must look like for what he asks: a percentage, an angle. */
const WANTS = [[/(?:كم|ما|وش|اوجد|احسب|طلع) (?:هي )?(?:ال)?(?:نسبه (?:ال)?مئويه|نسبه (?:ال)?(?:زياده|نقصان|خصم|ربح|خساره|تخفيض|تغير))|كم بالميه|كم نسبت/, /%|:/], [/(?:عدد|كسر|شكل|صوره) (?:ال)?عشري/, /\d\.\d|^-?\d+$/], [/(?:كم|ما|اوجد|احسب|طلع) (?:قياس )?(?:ال)?زاويه(?=\s|$)(?! (?:اللي )?(?:في|عددها))/, /°|درجة|قائم/]];
/** Every string of the worked lesson that says what it is about (not its warnings and stories). */
const spoken = (l) => `${l.title || ''} ${l.goal || ''} ${l.topicName || ''} ${l.ans || ''} ${l.example.q} ${l.example.steps.map((s) => `${s.expr} ${s.why || ''}`).join(' ')} ${l.back ? `${l.back.expr} ${l.back.why}` : ''}`;
export const senseOf = (q, lesson, knows = null) => { const L = spoken(lesson); const miss = SENSE.find(([a, b]) => { const m = a.exec(q.t); return m && !b.test(L) && !knows?.test(m[0]); }) || WANTS.find(([a, b]) => a.test(q.t) && !b.test(String(lesson.ans))); return miss ? String(miss[0]) : null; };

const nums = (s) => (String(s).match(/\d+(?:\.\d+)?/g) || []).map(Number);
const LABEL = /(?:^|\s)(?:لاقرب|ل اقرب|الصف|صف|تمرين|التمرين|سوال|السوال|سؤال|السؤال|مثال|فقره|صفحه|الصفحه|رقم) (?:جزء من )?\d+(?=\s|$)/g;
const BEYOND = /(?:^|\s)(?:ال)?(?:لوغاريتم\S*|تكامل|كامل (?:الداله|المقدار|[\dx])|اشتق\S*|مشتقه|نهايه الداله|مصفوف\S*|مركب(?:ه)? الجذور|تباديل|توافيق|مضروب العدد|القيمه المطلقه)(?=\s|$)|(?:^|\s)[xy] (?:سالب|موجب|عدد)|(?:^|\s)(?:لو|بشرط|حيث) (?:ان )?[xy] [^=]{0,3}(?:سالب|موجب)/;
/**
 * Did the topic take in the WHOLE question? Every number he gave is in the worked lesson, and a root, a π, a ratio of an angle or a
 * bracket he said is there too, and so is every word that changes the meaning (SENSE; a topic's own `knows` names the ones it took in without saying them). When something was left out, the answer would be to another question: not sure.
 */
export function tookAll(q, params, lesson, knows = null) {
  if (BEYOND.test(q.t) || senseOf(q, lesson, knows)) return false; const made = `${JSON.stringify(params)} ${lesson.example.q} ${lesson.title || ''}`;
  const have = new Set(nums(made)); for (const v of nums(soundFractions(q.t.replace(LABEL, ' ')).replace(/\^/g, ' '))) if (!have.has(v) && !(v === 90 && /قائم/.test(q.t)) && !(v === 10 && /\* 10 \d|\*10 /.test(q.t))) return false;
  const all = `${made} ${lesson.goal} ${lesson.ans} ${lesson.topicName}`; if (/sqrt|جذر/.test(q.t) && !/sqrt|√|جذر/.test(all) && !/sqrt|√|جذر/.test(JSON.stringify(lesson.example.steps))) return false;
  if (/(?:^|\s)pi(?=\s|$)/.test(q.t) && !/pi|π|دائر|قطاع|أسطوان|مخروط|كرة|قوس/.test(all)) return false;
  if (/(?:^|[\s\d])(?:جا|جتا|ظا|sin|cos|tan)(?=[\s\d(])/.test(q.t) && !/جا|جتا|ظا|sin|cos|tan|جيب|ظل|مثلثي/.test(all)) return false;
  return !(/(?:^|\s)قوس(?=\s|$)/.test(q.t) && !/قوس|دائر|قطاع/.test(all));
}

/** A sum of numbers worked out one operation at a time, brackets first, then powers, × ÷, + −: every line of it. */
export function reduceSteps(expr) {
  let s = String(expr).replace(/\s+/g, ''); const lines = [s]; const N = String.raw`(?:\d+(?:\.\d+)?|\(-\d+(?:\.\d+)?\))`; const val = (q) => Number(q.replace(/[()]/g, '')); const put = (v) => { const r = Math.round(v * 1e6) / 1e6; return r < 0 ? `(${r})` : String(r); };
  const inside = (q) => { // one operation inside a piece with no brackets but signed numbers
    let m = new RegExp(`(${N})\\^(${N})`).exec(q); if (m) return q.replace(m[0], put(val(m[1]) ** val(m[2])));
    m = new RegExp(`(${N})([*/])(${N})`).exec(q); if (m) return q.replace(m[0], put(m[2] === '*' ? val(m[1]) * val(m[3]) : val(m[1]) / val(m[3])));
    m = new RegExp(`(^-?\\d+(?:\\.\\d+)?|${N})([+-])(${N})`).exec(q); if (m) return q.replace(m[0], put(m[2] === '+' ? val(m[1]) + val(m[3]) : val(m[1]) - val(m[3])));
    return null;
  };
  for (let i = 0; i < 14; i += 1) {
    const b = /\((?!-?\d+(?:\.\d+)?\))((?:[^()]|\(-\d+(?:\.\d+)?\))+)\)/.exec(s); let next;
    if (b) { const q = inside(b[1]); if (q == null) return null; next = s.replace(b[0], new RegExp(`^${N}$`).test(q) ? q : `(${q})`); } else next = inside(s);
    if (next == null) break; s = next; lines.push(s);
  }
  s = s.replace(/^\((-?\d+(?:\.\d+)?)\)$/, '$1'); if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null; lines[lines.length - 1] = s; return lines;
}
