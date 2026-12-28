// 5.13 «يقل صرف Claude»: the short sums he says in words in grades 9 and 10 (slope from two points, the
// hypotenuse, a circle's area, a simple probability…), done here at once: the answer in one spoken line
// and the lines Khalfoun writes as he points (body_math «point»). The whole sentence has to be read:
// one word left over («وبعدين رجعت ٣») and the live mind takes it. Exact fractions, never rounded inside. Pure.

import { withDigits, spokenToMath } from './spoken-math.js';

const gcd = (a, b) => { let x = Math.abs(a); let y = Math.abs(b); while (y) [x, y] = [y, x % y]; return x || 1; };
/** An exact number: a fraction of whole numbers (decimals he says become one). */
class Q {
  constructor(n, d = 1) { let a = n; let b = d; while (!Number.isInteger(a) || !Number.isInteger(b)) { a = Math.round(a * 10 * 1e6) / 1e6; b *= 10; if (b > 1e9) break; } if (b < 0) { a = -a; b = -b; } const g = gcd(a, b); this.n = a / g; this.d = b / g; }
  static of(s) { const [a, b = '1'] = String(s).split('/'); return new Q(Number(a), Number(b)); }
  add(o) { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Q(this.n * o.n, this.d * o.d); }
  div(o) { return new Q(this.n * o.d, this.d * o.n); }
  get v() { return this.n / this.d; }
  get zero() { return this.n === 0; }
  toString() { return this.d === 1 ? `${this.n}` : `${this.n}/${this.d}`; }
}
const q = (x) => (x instanceof Q ? x : new Q(x));
const near = (v, n = 2) => { const s = (Math.round(v * 10 ** n) / 10 ** n).toFixed(n); return s.replace(/0$/, ''); };
/** √ of an exact number: whole when it is, else «√41» and about how much. */
function root(x) {
  const r = Math.sqrt(x.v);
  if (Number.isInteger(Math.sqrt(x.n)) && Number.isInteger(Math.sqrt(x.d))) return { t: `${new Q(Math.sqrt(x.n), Math.sqrt(x.d))}`, exact: true, v: r };
  return { t: `√${x.d === 1 ? x.n : `(${x})`}`, exact: false, v: r, about: near(r) };
}
const squareText = (x) => (x.n < 0 || x.d > 1 ? `(${x})^2` : `${x}^2`);
const minus = (a, b) => `${a}-${b.n < 0 ? `(${b})` : b}`;
/** y = mx + c, as it is written. */
function lineText(m, c) {
  const a = m.zero ? '' : `${m.n === m.d ? '' : m.n === -m.d ? '-' : m.d === 1 ? m : `(${m})`}x`;
  if (!a) return `y = ${c}`;
  return `y = ${a}${c.zero ? '' : c.n > 0 ? ` + ${c}` : ` - ${new Q(-c.n, c.d)}`}`;
}

const N = '(-?\\d+(?:\\.\\d+)?(?:/\\d+)?)';
const PT = `(?:(?:ال)?نقطه )?${N} و ?${N}`; const PTS = `(?:(?:ال)?نقطت?ين |النقطه )?${PT} و ?(?:بين )?${PT}`;
const U = '(?: (?:متر|امتار|سم|سنتي|سنتيمتر|كيلو|وحدات|وحده|درجه))?';
const RAD = '(?:نصف (?:ال)?قطر(?:ها|ه)?|نص (?:ال)?قطر(?:ها|ه)?|نق(?:ها)?)'; const DIA = '(?:ال)?قطر(?:ها|ه)?';

const slopeOf = (a) => { const [x1, y1, x2, y2] = a.map(Q.of); return { x1, y1, x2, y2, dy: y2.sub(y1), dx: x2.sub(x1) }; };
function slope(a) {
  const { x1, y1, x2, y2, dy, dx } = slopeOf(a);
  if (dx.zero && dy.zero) return null;
  const first = `m = (${minus(y2, y1)})/(${minus(x2, x1)})`;
  if (dx.zero) return { kind: 'slope', answer: 'غير معرف', say: `الميل غير معرف، لأن فرق السينات صفر. يعني الخط واقف.`, lines: [first, `m = ${dy}/0`] };
  const m = dy.div(dx);
  return { kind: 'slope', answer: `${m}`, say: m.zero ? 'الميل صفر، يعني الخط نايم أفقي.' : `الميل ${m}: فرق الصادات ${dy} على فرق السينات ${dx}.`, lines: [first, `m = ${dy}/${dx.n < 0 ? `(${dx})` : dx}`, `m = ${m}`].filter((x, i, l) => l.indexOf(x) === i) };
}
function hyp(a, b, what = 'الوتر') {
  const [x, y] = [Q.of(a), Q.of(b)]; if (x.v <= 0 || y.v <= 0) return null;
  const s = x.mul(x).add(y.mul(y)); const r = root(s);
  return { kind: 'pythagoras', answer: r.t, say: `${what} ${r.exact ? r.t : `جذر ${s}، يعني تقريباً ${r.about}`}.`, lines: [`c^2 = ${squareText(x)} + ${squareText(y)}`, `c^2 = ${s}`, `c = ${r.t}`] };
}
function leg(c, a, what = 'الضلع الثاني') {
  const [x, y] = [Q.of(c), Q.of(a)]; if (y.v <= 0 || x.v <= y.v) return null;
  const s = x.mul(x).sub(y.mul(y)); const r = root(s);
  return { kind: 'pythagoras', answer: r.t, say: `${what} ${r.exact ? r.t : `جذر ${s}، يعني تقريباً ${r.about}`}. هني نطرح، لأن الوتر عندنا.`, lines: [`b^2 = ${squareText(x)} - ${squareText(y)}`, `b^2 = ${s}`, `b = ${r.t}`] };
}
/** k × π, exact and about. */
const pi = (k) => ({ t: `${k.n === 1 && k.d === 1 ? '' : k.d === 1 ? k.n : `(${k})`}π`, about: near(k.v * Math.PI) });
function circle(what, r) {
  if (r.v <= 0) return null;
  const k = what === 'area' ? r.mul(r) : r.mul(q(2)); const p = pi(k);
  return { kind: 'circle', answer: p.t, say: `${what === 'area' ? 'المساحة' : 'المحيط'} ${p.t.replace('π', ' باي')}، يعني تقريباً ${p.about}.`, lines: what === 'area' ? ['A = πr^2', `A = π × ${squareText(r)}`, `A = ${p.t}`] : ['C = 2πr', `C = 2 × π × ${r}`, `C = ${p.t}`] };
}
function piece(what, deg, r) {
  const a = Q.of(deg); const R = Q.of(r); if (a.v <= 0 || a.v > 360 || R.v <= 0) return null;
  const part = a.div(q(360)); const k = part.mul(what === 'arc' ? R.mul(q(2)) : R.mul(R)); const p = pi(k);
  return { kind: 'circle', answer: p.t, say: `${what === 'arc' ? 'طول القوس' : 'مساحة القطاع'} ${p.t.replace('π', ' باي')}، يعني تقريباً ${p.about}. أخذنا ${part} من الدائرة.`, lines: what === 'arc' ? [`L = ${a}/360 × 2 × π × ${R}`, `L = ${p.t}`] : [`A = ${a}/360 × π × ${squareText(R)}`, `A = ${p.t}`] };
}
function lineThrough(m, x, y) {
  const c = y.sub(m.mul(x));
  return { kind: 'line', answer: lineText(m, c), say: `المعادلة: ص يساوي ${lineText(m, c).slice(4).replace(/\((-?\d+\/\d+)\)/g, '$1').replace('x', ' س')}.`, lines: ['y = mx + c', `${y} = ${m.d === 1 ? m : `(${m})`} × ${x.n < 0 ? `(${x})` : x} + c`, `c = ${c}`, lineText(m, c)] };
}
/** «ص يساوي ٢س زائد ٣» → {m, c}, or null. */
export function readLine(words) {
  const e = spokenToMath(words)?.replace(/\s+/g, '').replace(/س/g, 'x').replace(/ص/g, 'y');
  const m = /^y=(?:(-?\d*(?:\.\d+)?|-?\(\d+\/\d+\))\*?x)?([+-]?\d+(?:\.\d+)?)?$/.exec(e || '');
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  const a = m[1] === undefined ? q(0) : m[1] === '' ? q(1) : m[1] === '-' ? q(-1) : Q.of(m[1].replace(/[()]/g, ''));
  return { m: a, c: m[2] === undefined ? q(0) : Q.of(m[2]) };
}
const chance = (good, all, say) => { const f = new Q(good, all); return { kind: 'chance', answer: `${f}`, say: `${say} ${good} من ${all}${`${f}` === `${good}/${all}` ? '' : `، يعني ${f}`}.`, lines: [`P = ${good}/${all}`, `P = ${f}`].filter((x, i, l) => l.indexOf(x) === i) }; };
const COLOUR = '(احمر|حمر|حمراء|ازرق|زرق|زرقاء|اخضر|خضر|خضراء|اصفر|صفر|صفراء|ابيض|بيض|بيضاء|اسود|سود|سوداء)';
const colour = (w) => ({ احمر: 'r', حمر: 'r', حمراء: 'r', ازرق: 'b', زرق: 'b', زرقاء: 'b', اخضر: 'g', خضر: 'g', خضراء: 'g', اصفر: 'y', صفر: 'y', صفراء: 'y', ابيض: 'w', بيض: 'w', بيضاء: 'w', اسود: 'k', سود: 'k', سوداء: 'k' })[w];
const ON_DICE = [[/^(?:عدد |رقم )?زوجي$/, (n) => n % 2 === 0], [/^(?:عدد |رقم )?فردي$/, (n) => n % 2 === 1], [/^(?:عدد |رقم )?اولي$/, (n) => [2, 3, 5].includes(n)]];

/** [what it looks like (the whole sentence, without his name and the asking words), how it is done] */
const SUMS = [
  [`(?:ال)?ميل (?:(?:ال)?(?:مستقيم|خط) )?(?:اللي |الذي )?(?:يمر )?(?:بين |في |ب)?${PTS}`, (...a) => slope(a)],
  [`${PTS} (?:ال)?ميل(?: بينهم)?`, (...a) => slope(a)],
  [`(?:ال)?مسافه (?:بين )?${PTS}`, (...a) => { const { dx, dy } = slopeOf(a); return dx.zero && dy.zero ? null : { ...(hypAbs(dx, dy) || {}) }; }],
  [`(?:(?:ال)?مثلث (?:قايم|قائم) )?(?:ضلعينه|ضلعيه|ضلعاه|اضلاعه)? ?${N} و ?${N} (?:ال)?وتر`, (a, b) => hyp(a, b)],
  [`(?:(?:ال)?مثلث (?:قايم|قائم) )?(?:ال)?(?:وتر|وتره|وتد)(?: طوله)? ${N} و ?(?:ال)?ضلع(?: طوله)? ${N} (?:ال)?ضلع (?:ال)?(?:ثاني|اخر|باقي)`, (c, a) => leg(c, a)],
  [`(?:ال)?سلم طوله ${N}${U} و ?(?:ال)?(?:بعده|مسافته|قاعدته)(?: عن (?:ال)?(?:جدار|حايط))? ${N}${U} (?:ارتفاعه|يوصل|ارتفاع(?: علي)? (?:ال)?جدار)`, (c, a) => leg(c, a, 'الارتفاع')],
  [`(?:ال)?مثلث اضلاعه ${N} و ?${N} و ?${N} (?:قايم|قائم)(?: ولا لا| ولا مب (?:قايم|قائم))?`, (...a) => {
    const [x, y, z] = a.map(Q.of).sort((m, n) => m.v - n.v); if (x.v <= 0 || x.v + y.v <= z.v) return null;
    const s = x.mul(x).add(y.mul(y)); const h = z.mul(z); const ok = `${s}` === `${h}`;
    return { kind: 'pythagoras', answer: ok ? 'قائم' : 'مب قائم', say: ok ? `هيه قائم، لأن مربع الأطول ${h} يساوي مجموع مربعي الثانيين.` : `لا، مب قائم: مربع الأطول ${h}، ومجموع مربعي الثانيين ${s}.`, lines: [`${squareText(x)} + ${squareText(y)} = ${s}`, `${squareText(z)} = ${h}`] };
  }],
  [`(?:ال)?مستطيل (?:طوله |ابعاده )?${N} (?:في|و|وعرضه) ?${N}(?: طول)? قطره`, (a, b) => hyp(a, b, 'القطر')],
  [`(?:ال)?(?:دايره|دائره|بيتزا|قرص) ${RAD} ${N}${U} مساحتها`, (r) => circle('area', Q.of(r))], [`(?:ال)?(?:دايره|دائره|بيتزا|قرص) ${DIA} ${N}${U} مساحتها`, (d) => circle('area', Q.of(d).div(q(2)))],
  [`(?:ال)?(?:دايره|دائره|بيتزا|قرص) ${RAD} ${N}${U} محيطها`, (r) => circle('round', Q.of(r))], [`(?:ال)?(?:دايره|دائره|بيتزا|قرص) ${DIA} ${N}${U} محيطها`, (d) => circle('round', Q.of(d).div(q(2)))],
  [`مساحه (?:ال)?(?:دايره|دائره|بيتزا|قرص) ${RAD} ${N}${U}`, (r) => circle('area', Q.of(r))], [`مساحه (?:ال)?(?:دايره|دائره|بيتزا|قرص) ${DIA} ${N}${U}`, (d) => circle('area', Q.of(d).div(q(2)))],
  [`محيط (?:ال)?(?:دايره|دائره|بيتزا|قرص) ${RAD} ${N}${U}`, (r) => circle('round', Q.of(r))], [`محيط (?:ال)?(?:دايره|دائره|بيتزا|قرص) ${DIA} ${N}${U}`, (d) => circle('round', Q.of(d).div(q(2)))],
  [`(?:ال)?(?:دايره|دائره) محيطها ${N}${U} (${RAD}|${DIA})`, (c, what) => { const C = Q.of(c); if (C.v <= 0) return null; const half = /نص|نق/.test(what); const v = C.v / Math.PI / (half ? 2 : 1); return { kind: 'circle', answer: near(v), say: `${half ? 'نصف القطر' : 'القطر'} تقريباً ${near(v)}.`, lines: half ? [`${C} = 2πr`, `r = ${C} ÷ 2π`, `r ≈ ${near(v)}`] : [`${C} = πd`, `d = ${C} ÷ π`, `d ≈ ${near(v)}`] }; }],
  [`(?:ال)?زاويه ${N}${U} و ?${RAD} ${N}${U} طول (?:ال)?قوس`, (a, r) => piece('arc', a, r)], [`طول (?:ال)?قوس (?:ال)?زاويه ${N}${U} و ?${RAD} ${N}${U}`, (a, r) => piece('arc', a, r)],
  [`(?:ال)?قطاع (?:دايري |دائري )?زاويته ${N}${U} و ?${RAD} ${N}${U} مساحته`, (a, r) => piece('sector', a, r)], [`مساحه (?:ال)?قطاع (?:زاويته|زاويه) ${N}${U} و ?${RAD} ${N}${U}`, (a, r) => piece('sector', a, r)],
  [`معادله (?:ال)?(?:مستقيم|خط) ميله ${N} و ?يمر (?:ب|في )?${PT}`, (m, x, y) => lineThrough(Q.of(m), Q.of(x), Q.of(y))],
  [`(?:معادله )?(?:ال)?(?:مستقيم|خط) (?:اللي )?يمر (?:ب|في )?${PTS}(?: معادلته)?`, (...a) => { const { x1, y1, dx, dy } = slopeOf(a); return dx.zero ? null : lineThrough(dy.div(dx), x1, y1); }],
  [`(?:ال)?ميل(?: يساوي)? ${N} ميل (?:ال)?(?:عمودي|متعامد)(?: عليه)?`, (m) => { const x = Q.of(m); if (x.zero) return null; const p = q(-1).div(x); return { kind: 'line', answer: `${p}`, say: `ميل العمودي ${p}: نقلب الكسر ونغير الإشارة.`, lines: [`m1 × m2 = -1`, `m2 = -1 ÷ ${x.d === 1 ? x : `(${x})`}`, `m2 = ${p}`] }; }],
  [`(?:ال)?ميل ${N} و ?(?:ال)?مقطع ${N} ص (?:لما |اذا |يوم )?س (?:ت|ي)ساوي ${N}`, (m, c, x) => { const [a, b, z] = [m, c, x].map(Q.of); const v = a.mul(z).add(b); return { kind: 'line', answer: `${v}`, say: `ص تساوي ${v}.`, lines: [lineText(a, b), `y = ${a.d === 1 ? a : `(${a})`} × ${z.n < 0 ? `(${z})` : z} ${b.n < 0 ? '-' : '+'} ${new Q(Math.abs(b.n), b.d)}`, `y = ${v}`] }; }],
  [`(?:ال)?كيس (?:فيه )?${N} ${COLOUR} و ?${N} ${COLOUR}(?: و ?${N} ${COLOUR})? احتمال (?:يطلع |لون |نسحب )?${COLOUR}`, (a, x, b, y, c, z, want) => { const has = { [colour(x)]: Number(a) }; has[colour(y)] = (has[colour(y)] || 0) + Number(b); if (c) has[colour(z)] = (has[colour(z)] || 0) + Number(c); const good = has[colour(want)]; const all = Object.values(has).reduce((m, n) => m + n, 0); return good === undefined || !Number.isInteger(all) ? null : chance(good, all, 'الاحتمال'); }],
  [`احتمال (?:يطلع |ظهور )?(.+?) (?:في|ب) ?(?:حجر )?(?:ال)?نرد`, (what) => { const no = /^(?:ما يطلع|عدم ظهور|ما يكون) (?:رقم |عدد )?/.exec(what); const w = no ? what.slice(no[0].length) : what; const over = /^(?:عدد |رقم )?(اكبر|اصغر|اقل) من ([1-6])$/.exec(w); const one = /^(?:عدد |رقم )?([1-6])$/.exec(w); const f = ON_DICE.find(([re]) => re.test(w))?.[1] || (over && ((n) => (over[1] === 'اكبر' ? n > over[2] : n < over[2]))) || (one && ((n) => n === Number(one[1]))); return f ? chance([1, 2, 3, 4, 5, 6].filter((n) => Boolean(f(n)) !== Boolean(no)).length, 6, 'الاحتمال') : null; }],
  ['احتمال (?:يطلع |ظهور )?(صورتين|كتابتين|صوره وكتابه) (?:في|من|ب) ?(?:رميتين|عملتين|رمي عملتين|رمي عمله مرتين)', (what) => chance(what === 'صوره وكتابه' ? 2 : 1, 4, 'الاحتمال')],
  [`(?:ال)?بطاقات (?:مرقمه )?من 1 (?:الي|ل|لين) ?${N} احتمال (?:مضاعف|من مضاعفات|يطلع مضاعف) ?${N}`, (n, k) => { const [a, b] = [Number(n), Number(k)]; return Number.isInteger(a) && Number.isInteger(b) && b > 0 && a > 0 && a <= 1000 ? chance(Math.floor(a / b), a, 'الاحتمال') : null; }],
].map(([re, fn]) => [new RegExp(`^${re}$`), fn]);
function hypAbs(dx, dy) {
  const s = dx.mul(dx).add(dy.mul(dy)); const r = root(s);
  return { kind: 'distance', answer: r.t, say: `المسافة ${r.exact ? r.t : `جذر ${s}، يعني تقريباً ${r.about}`}.`, lines: [`d^2 = ${squareText(dx)} + ${squareText(dy)}`, `d^2 = ${s}`, `d = ${r.t}`] };
}

// ---------------------------------------------------------------- the same sums in any order of words

/** What each number is («نصف قطرها ٥», «الوتر ١٠») and what he asks for. */
const IS = '(?: (?:طوله|طولها|هو|هي|يساوي|تساوي|كان|كانت|بعيد))?';
const ROLES = [['r', RAD], ['d', DIA], ['hyp', '(?:ال)?(?:وتر|وتره)'], ['leg', '(?:ال)?ضلع(?:ه|ها)?(?: (?:ال)?(?:ثاني|اول|قايم|معلوم))?'], ['deg', '(?:ال)?زاوي(?:ه|ته|تها)(?: (?:ال)?(?:مركزيه|قطاع))?']];
const ASKED = [['hyp', '(?:طول )?(?:ال)?(?:وتر|وتره)'], ['leg', '(?:طول )?(?:ال)?ضلع(?: (?:ال)?(?:ثاني|ناقص|مجهول|اخر|باقي|قايم))?'], ['arc', '(?:طول )?(?:ال)?قوس'], ['sector', '(?:مساحه )?(?:ال)?قطاع(?: (?:ال)?(?:دايري|دائري))?|مساحته'], ['area', '(?:ال)?مساح(?:ه|تها)'], ['round', '(?:ال)?محيط(?:ها|ه)?']];
const FILL = /^(?:و|في|من|الي|ل|علي|عن|هو|هي|اللي|عنده|عندها|فيه|يكون|كان|طول|طوله|طولها|(?:ال)?(?:مثلث|قايم|قائم|قايمه|القايم|دايره|دائره|بيتزا|دايري|دائري|قطاع|قرص|مستقيم|خط|نقطه|نقطتين|احداثيات|مار|يمر|تمر)|بالنقطتين|بالنقطه|بين|متر|سم|سنتي|درجه|الضلعين|ضلعين|ضلعيه|ضلعينه)$/;
const allFill = (t) => t.split(' ').every((w) => !w || FILL.test(w) || FILL.test(w.replace(/^[وبلف]/, '')));

function byRoles(t) {
  // four numbers and «ميل» or «مسافه», every other word a plain one
  const four = t.match(/-?\d+(?:\.\d+)?(?:\/\d+)?/g) || [];
  if (four.length === 4 && /(?:^| )(?:ال)?(?:ميل|مسافه)(?= |$)/.test(t) && allFill(t.replace(/-?\d+(?:\.\d+)?(?:\/\d+)?/g, ' ').replace(/(?:^| )(?:ال)?(?:ميل|مسافه)(?= |$)/, ' ').replace(/\s+/g, ' ').trim())) {
    if (/ميل/.test(t)) return slope(four);
    const { dx, dy } = slopeOf(four); return dx.zero && dy.zero ? null : hypAbs(dx, dy);
  }
  const ladder = new RegExp(`^(?:ال)?سلم(?: طوله)? ${N}${U} و ?(?:بعيد|بعده|يبعد|مسافته)(?: عن)?(?: (?:ال)?(?:جدار|حايط))? ${N}${U} (?:طول )?(?:ال)?ارتفاع(?:ه)?$`.replace(' و ?(?:بعيد', ' (?:و ?)?(?:بعيد')).exec(t);
  if (ladder) return leg(ladder[1], ladder[2], 'الارتفاع');
  const chanceOf = /^(?:(?:ال)?نرد |حجر (?:ال)?نرد )?احتمال (?:نحصل |نجيب |يطلع |ظهور |ما يطلع )?(.+?)(?: (?:في|ب|علي) ?(?:حجر )?(?:ال)?نرد)?$/.exec(t);
  if (chanceOf && /نرد/.test(t)) { const r = SUMS.find(([re]) => re.source.includes('نرد')); const m = r[0].exec(`احتمال ${/ما يطلع/.test(t) ? 'ما يطلع ' : ''}${chanceOf[1]} في النرد`); return m ? r[1](m[1]) : null; }
  const has = {}; let left = ` ${t} `;
  const two = new RegExp(` و?(?:(?:ال)?ضلعين|ضلعيه|ضلعينه|(?:ال)?ساقين) ${N}${U} و ?${N}${U}(?= )`).exec(left);
  if (two) { has.leg = [two[1], two[2]]; left = left.replace(two[0], ' '); }
  for (const [name, re] of ROLES) for (;;) { const m = new RegExp(` و?${re}${IS} ${N}${U}(?= )`).exec(left); if (!m) break; (has[name] ||= []).push(m[1]); left = left.replace(m[0], ' '); }
  const asked = ASKED.filter(([, re]) => { const m = new RegExp(` و?(?:${re})(?= )`).exec(left); if (!m) return false; left = left.replace(m[0], ' '); return true; }).map(([n]) => n);
  if (asked.length !== 1 || !allFill(left.replace(/\s+/g, ' ').trim())) return null;
  const n = (k) => has[k]?.length || 0; const only = (o) => ['r', 'd', 'hyp', 'leg', 'deg'].every((k) => n(k) === (o[k] || 0));
  const want = asked[0];
  if (want === 'hyp' && only({ leg: 2 })) return hyp(...has.leg);
  if (want === 'leg' && only({ hyp: 1, leg: 1 })) return leg(has.hyp[0], has.leg[0]);
  const R = n('r') ? has.r[0] : n('d') ? `${Q.of(has.d[0]).div(q(2))}` : null;
  if ((want === 'area' || want === 'round') && (only({ r: 1 }) || only({ d: 1 }))) return circle(want, Q.of(R));
  if ((want === 'arc' || want === 'sector') && (only({ r: 1, deg: 1 }) || only({ d: 1, deg: 1 }))) return piece(want, has.deg[0], R);
  return null;
}

/**
 * @param {string} text what he said
 * @returns {{kind: string, answer: string, say: string, lines: string[]}|null} null: not one of these, or a word in it was not read
 */
export function knownSum(text) {
  const t = withDigits(text).replace(/(?:^| )(?:يا )?خلفون(?= |$)/g, ' ').replace(/(?:^| )(?:احسب|اوجد|جيب|طلع|عطني|عطنا|اكتب|خلنا|لنا|لهم|لي|يلا|طيب|زين|كم|اذا|لو|عندنا|عندي|بسرعه)(?= |$)/g, ' ').replace(/(?:^| )(?:يا )?خلفون(?= |$)/g, ' ').replace(/ل(?=(?:ال)?بطاقات)/g, '').replace(/\s+/g, ' ').trim();
  if (!/\d/.test(t) && !/احتمال/.test(t) || t.length > 140) return null;
  const on = /^هل (?:ال)?نقطه (-?\d+(?:\.\d+)?) و ?(-?\d+(?:\.\d+)?) (?:تقع|تنتمي|تكون|موجوده) (?:علي |ل)(?:(?:ال)?(?:مستقيم|خط) )?(ص .+)$/.exec(t);
  if (on) { const l = readLine(on[3]); if (!l) return null; const [x, y] = [Q.of(on[1]), Q.of(on[2])]; const v = l.m.mul(x).add(l.c); const yes = `${v}` === `${y}`; return { kind: 'line', answer: yes ? 'نعم' : 'لا', say: yes ? `هيه، تقع عليه: لما نعوض عن س بـ ${x} تطلع ص ${v}.` : `لا، لما نعوض عن س بـ ${x} تطلع ص ${v}، مب ${y}.`, lines: [lineText(l.m, l.c), `x = ${x} → y = ${v}`] }; }
  const cut = /^(?:وين يقطع|نقطه تقاطع) (?:ال)?(?:مستقيم|خط) (ص .+?) (?:مع )?محور (?:ال)?(سينات|صادات)$/.exec(t);
  if (cut) { const l = readLine(cut[1]); if (!l || (cut[2] === 'سينات' && l.m.zero)) return null; if (cut[2] === 'صادات') return { kind: 'line', answer: `(0, ${l.c})`, say: `يقطع محور الصادات عند ${l.c}.`, lines: [lineText(l.m, l.c), `x = 0 → y = ${l.c}`] }; const x = q(0).sub(l.c).div(l.m); return { kind: 'line', answer: `(${x}, 0)`, say: `يقطع محور السينات عند س تساوي ${x}، لأن ص هناك صفر.`, lines: [`0 = ${lineText(l.m, l.c).slice(4)}`, `x = ${x}`] }; }
  for (const [re, fn] of SUMS) { const m = re.exec(t); if (m) { const r = fn(...m.slice(1)); if (r?.answer) return r; } }
  const r = byRoles(t); return r?.answer ? r : null;
}
