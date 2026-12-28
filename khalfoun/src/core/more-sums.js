// 5.13 «يقل صرف Claude»: more of the short sums of grades 9 and 10, done here at once: solids, the mean and
// the median, sine and cosine, a function's value, a parabola's vertex, similar shapes, percent, sequences.
// Same promise as core/known-sums.js: the whole sentence is read, or the live mind takes it. Each word he says
// is a quantity with its number, what he asks for, or plain talk; one that is none of these stops it. Pure.

import { withDigits, spokenToMath, light } from './spoken-math.js';
import { Q, q, near, root, pi, squareText } from './exact.js';
import { numberSum } from './number-sums.js';

const N = '(-?\\d+(?:\\.\\d+)?(?:/\\d+)?)';
const U = '(?: (?:متر|امتار|سم|سنتي|سنتيمتر|سنتيمترات|كيلو|كيلومتر|كم|وحده|وحدات|درجه|درجات|ريال|ريالات)(?= |$))?';
const out = (kind, answer, say, lines) => ({ kind, answer: String(answer), say, lines: lines.filter(Boolean).slice(0, 5) });
const p$ = (k) => { const p = pi(k); return { ...p, say: `${p.t.replace('π', ' باي').trim()}، يعني تقريباً ${p.about}` }; };
const dec = (x) => (x.d === 1 ? `${x}` : Number.isInteger(x.v * 1000) ? near(x.v, 3) : `${x}، يعني تقريباً ${near(x.v)}`);

/** Talk that changes no sum. */
const PLAIN = /^(?:و|في|من|الي|ل|علي|عن|عني|عنه|عنها|هو|هي|اللي|الذي|عنده|عندها|له|لها|فيه|فيها|يكون|تكون|كان|كانت|هال|هالاعداد|هالارقام|هالقيم|هالدرجات|الاعداد|اعداد|الارقام|ارقام|القيم|قيم|الدرجات|درجات|بيانات|البيانات|حال|مال|يطلع|تطلع|طلع|يساوي|تساوي|يصير|تصير|يعطينا|الجواب|الناتج|بالضبط|تقريبا|طول|طوله|طولها|مثلث|المثلث|قايم|القايم|قايمه|القايمه|زاويه|متر|سم|مع|الارض|لو|بعدين|تو|الحين|ايش|شو|كم|و?قول|و?رتب|رتبها|نبا|نبغي|اريد|لها|مجموع|هذا|هذي|هذه|عطها|و?اطلع|شكل|الشكل)$/;
const plain = (t) => t.split(' ').every((w) => !w || PLAIN.test(w) || PLAIN.test(w.replace(/^[وبل]/, '')));

/** Takes the named quantities out of a sentence. @returns {{has: object, left: string}} */
function take(t, roles) {
  const has = {}; let left = ` ${t} `;
  for (const [name, re] of roles) {
    const m = new RegExp(` و?(?:${re})(?: (?:طوله|طولها|يساوي|تساوي|هو|هي|كان))? ${N}${U}(?= )`).exec(left);
    if (m && has[name] === undefined) { has[name] = Q.of(m[1]); left = left.replace(m[0], ' '); }
  }
  return { has, left: left.replace(/\s+/g, ' ') };
}
const without = (t, re) => { const m = new RegExp(` (?:${re})(?= )`).exec(` ${t.trim()} `); return m ? ` ${t.trim()} `.replace(m[0], ' ').replace(/\s+/g, ' ').trim() : null; };
const only = (has, ...names) => Object.keys(has).length === names.length && names.every((n) => has[n]?.v > 0);

// ---------------------------------------------------------------- solids

const RAD = '(?:نصف|نص) (?:ال)?قطر\\S*|نق\\S*'; const DIA = '(?:ال)?قطر\\S*'; const HIGH = '(?:ال)?ارتفاع\\S*';
const SOLID = [['cylinder', '(?:ال)?(?:اسطوانه|علبه|علبه اسطوانيه)'], ['cone', '(?:ال)?مخروط'], ['sphere', '(?:ال)?(?:كره|كوره)'], ['pyramid', '(?:ال)?هرم'], ['cube', '(?:ال)?مكعب'], ['box', '(?:ال)?(?:متوازي (?:ال)?مستطيلات|صندوق)']];
const CARD = { cylinder: 'cylinder', cone: 'cone', sphere: 'sphere', pyramid: 'square_pyramid', cube: 'cube', box: 'cuboid' };
/** A solid's volume or surface; with its 3D card when its own measures were all said. */
function solid(t) {
  const r = solidSum(t); if (!r) return null; const { spec, ask, ...sum } = r;
  return spec && (ask === 'volume' || ask === 'surface') ? { ...sum, show: { name: 'solid_3d', input: { ...spec, formula: ask === 'volume' ? 'volume' : 'area' } } } : sum;
}
function solidSum(t) {
  const kind = SOLID.find(([, re]) => new RegExp(`(?:^| )(?:ل|ب|ال|لل)?(?:${re})(?= |$)`).test(t)); if (!kind) return null;
  let left = t.replace(new RegExp(`(?:^| )(?:ل|ب|لل)?(?:${kind[1]})(?= |$)`), ' ').replace(/\s+/g, ' ').trim();
  const sizes = kind[0] === 'box' ? new RegExp(`(?:^| )(?:ابعاده|ابعادها) ${N} (?:و|في) ?${N} (?:و|في) ?${N}${U}(?= |$)`).exec(left) : null;
  if (sizes) left = left.replace(sizes[0], ' ');
  const roles = [['l', '(?:ال)?ارتفاع\\S* (?:ال)?(?:جانبي|مايل)'], ['r', RAD], ['d', DIA], ['h', HIGH], ['w', '(?:ال)?عرض\\S*'], ['len', '(?:ال)?طول\\S*'], ['a', '(?:قاعدته مربعه |قاعدته مربع |قاعدته المربعه )?(?:طول )?(?:ال)?(?:ضلع|حرف)\\S*(?: قاعدته)?']];
  const { has, left: rest } = take(left, roles); if (sizes) [has.len, has.w, has.h] = sizes.slice(1).map(Q.of);
  if (has.d) { has.r ??= has.d.div(q(2)); delete has.d; }
  let ask = null; let more = rest;
  for (const [name, re] of [['surface', '(?:ال)?(?:مساحه|مساحته|مساحتها) (?:ال)?(?:سطحيه|سطح|سطحها|سطحه|كليه)(?: الكليه)?'], ['side', '(?:ال)?(?:مساحه|مساحته|مساحتها) (?:ال)?جانبيه'], ['slant', '(?:ال)?ارتفاع\\S* (?:ال)?(?:جانبي|مايل)'], ['volume', '(?:ال)?(?:حجم|حجمه|حجمها|يسع|سعته|سعتها)']]) { const x = without(more, re); if (x !== null) { ask = name; more = x; break; } }
  if (!ask || !plain(more.replace(/ (?:مربعه|مربع|قاعدته)(?= |$)/g, ''))) return null;
  const { r, h, l, a, w, len } = has; const R2 = r?.mul(r); const s = kind[0];
  const V = (k, lines) => { const p = p$(k); return { ...out('solid', p.t, `الحجم ${p.say}.`, [...lines, `V = ${p.t}`]), spec, ask }; };
  const S = (k, lines, what = 'المساحة السطحية') => { const p = p$(k); return { ...out('solid', p.t, `${what} ${p.say}.`, [...lines, `A = ${p.t}`]), spec, ask }; };
  const dims = Object.fromEntries(Object.entries({ a: s === 'box' ? len : a || (s === 'cube' ? len : null), b: s === 'box' ? w : null, c: s === 'box' ? h : null, r, h: s === 'box' ? null : h }).filter(([, x]) => x).map(([k, x]) => [k, x.v]));
  const spec = l ? null : { solid: CARD[s], dims };
  const whole = (what, v, lines) => ({ ...out('solid', v, `${what} ${dec(v)}.`, lines), spec, ask });
  if (s === 'cylinder' && only(has, 'r', 'h')) {
    if (ask === 'volume') return V(R2.mul(h), ['V = πr^2 h', `V = π × ${squareText(r)} × ${h}`]);
    if (ask === 'surface') return S(R2.mul(q(2)).add(r.mul(h).mul(q(2))), ['A = 2πr^2 + 2πrh', `A = 2π × ${squareText(r)} + 2π × ${r} × ${h}`]);
    if (ask === 'side') return S(r.mul(h).mul(q(2)), ['A = 2πrh', `A = 2π × ${r} × ${h}`], 'المساحة الجانبية');
  }
  if (s === 'cone') {
    if (ask === 'volume' && only(has, 'r', 'h')) return V(R2.mul(h).div(q(3)), ['V = (1/3)πr^2 h', `V = (1/3) × π × ${squareText(r)} × ${h}`]);
    if (ask === 'slant' && only(has, 'r', 'h')) { const x = root(R2.add(h.mul(h))); return out('solid', x.t, `الارتفاع الجانبي ${x.exact ? x.t : `جذر ${R2.add(h.mul(h))}، يعني تقريباً ${x.about}`}.`, ['l^2 = r^2 + h^2', `l^2 = ${R2.add(h.mul(h))}`, `l = ${x.t}`]); }
    if (only(has, 'r', 'l') && l.v > r.v && ask === 'surface') return S(R2.add(r.mul(l)), ['A = πr^2 + πrl', `A = π × ${squareText(r)} + π × ${r} × ${l}`]);
    if (only(has, 'r', 'l') && l.v > r.v && ask === 'side') return S(r.mul(l), ['A = πrl', `A = π × ${r} × ${l}`], 'المساحة الجانبية');
  }
  if (s === 'sphere' && only(has, 'r')) {
    if (ask === 'volume') return V(R2.mul(r).mul(new Q(4, 3)), ['V = (4/3)πr^3', `V = (4/3) × π × ${r}^3`]);
    if (ask === 'surface') return S(R2.mul(q(4)), ['A = 4πr^2', `A = 4π × ${squareText(r)}`]);
  }
  if (s === 'pyramid' && only(has, 'a', 'h') && /مربع/.test(t) && ask === 'volume') { const v = a.mul(a).mul(h).div(q(3)); return whole('الحجم', v, ['V = (1/3) × B × h', `V = (1/3) × ${squareText(a)} × ${h}`, `V = ${v}`]); }
  const edge = a || (Object.keys(has).length === 1 ? len : null);
  if (s === 'cube' && edge?.v > 0 && Object.keys(has).length === 1) {
    if (ask === 'volume') { const v = edge.pow(3); return whole('الحجم', v, ['V = a^3', `V = ${edge}^3`, `V = ${v}`]); }
    if (ask === 'surface') { const v = edge.mul(edge).mul(q(6)); return whole('المساحة السطحية', v, ['A = 6a^2', `A = 6 × ${squareText(edge)}`, `A = ${v}`]); }
  }
  if (s === 'box' && only(has, 'len', 'w', 'h')) {
    if (ask === 'volume') { const v = len.mul(w).mul(h); return whole('الحجم', v, ['V = l × w × h', `V = ${len} × ${w} × ${h}`, `V = ${v}`]); }
    if (ask === 'surface') { const v = len.mul(w).add(w.mul(h)).add(len.mul(h)).mul(q(2)); return whole('المساحة السطحية', v, ['A = 2(lw + wh + lh)', `A = ${v}`]); }
  }
  return null;
}

// ---------------------------------------------------------------- the mean, the median, the range, the mode

const MEASURE = [['iqr', '(?:ال)?مدي (?:ال)?ربيعي'], ['mean', '(?:ال)?(?:متوسط|وسط)(?: (?:ال)?حسابي)?(?:هم|ها)?|(?:ال)?معدل(?:هم|ها)?'], ['median', '(?:ال)?وسيط(?:هم|ها)?'], ['range', '(?:ال)?مدي(?:هم|ها)?'], ['mode', '(?:ال)?منوال(?:هم|ها)?']];
function measure(t) {
  const ask = MEASURE.find(([, re]) => without(t, re) !== null); if (!ask) return null;
  let left = without(t, ask[1]); if (MEASURE.some(([, re]) => without(left, re) !== null)) return null;
  if (ask[0] === 'iqr') { const { has, left: rest } = take(left, [['a', '(?:ال)?ربيع (?:ال)?(?:اول|ادني)'], ['b', '(?:ال)?ربيع (?:ال)?(?:ثالث|اعلي)']]); return has.a && has.b && has.b.v >= has.a.v && plain(rest) ? out('data', has.b.sub(has.a), `المدى الربيعي ${dec(has.b.sub(has.a))}: الثالث ناقص الأول.`, ['IQR = Q3 - Q1', `IQR = ${has.b} - ${has.a}`, `IQR = ${has.b.sub(has.a)}`]) : null; }
  const often = [...left.matchAll(new RegExp(`(?:^| )(?:و)?(?:(?:ال)?(?:قيمه|عدد|درجه) )?${N} (?:تكرر|تكررت|تكراره|تكرارها|مكرر|مكرره) (\\d+)(?: (?:مرات|مره))?(?= |$)`, 'g'))];
  if (often.length >= 2 && ask[0] === 'mean') {
    for (const m of often) left = left.replace(m[0], ' '); if (!plain(left.replace(/\s+/g, ' ').trim())) return null;
    const n = often.reduce((a, m) => a + Number(m[2]), 0); const sum = often.reduce((a, m) => a.add(Q.of(m[1]).mul(q(Number(m[2])))), q(0)); const v = sum.div(q(n));
    return out('data', v, `المتوسط ${dec(v)}: المجموع ${sum} على ${n}.`, [often.map((m) => `${m[1]}×${m[2]}`).join(' + ').slice(0, 38), `${sum}/${n}`, `= ${v}`]);
  }
  const list = [...left.matchAll(new RegExp(`(?<=^| )${N}(?= |$)`, 'g'))].map((m) => Q.of(m[1])); if (list.length < 3 || list.length > 14) return null;
  if (!plain(left.replace(new RegExp(`(?<=^| )${N}(?= |$)`, 'g'), ' ').replace(/\s+/g, ' ').trim())) return null;
  const up = [...list].sort((a, b) => a.v - b.v); const n = up.length; const row = up.join('، ').length <= 38 ? up.join(', ') : '';
  if (ask[0] === 'mean') { const sum = list.reduce((a, b) => a.add(b), q(0)); const v = sum.div(q(n)); return out('data', v, `المتوسط ${dec(v)}: المجموع ${sum} على ${n}.`, [`${list.join('+')}`.length <= 36 ? `${list.join(' + ').length <= 38 ? list.join(' + ') : list.join('+')}` : '', `${sum} ÷ ${n}`, `= ${v}`]); }
  if (ask[0] === 'range') { const v = up[n - 1].sub(up[0]); return out('data', v, `المدى ${dec(v)}: الأكبر ${up[n - 1]} ناقص الأصغر ${up[0]}.`, [`${up[n - 1]} - ${up[0]}`, `= ${v}`]); }
  if (ask[0] === 'median') { const v = n % 2 ? up[(n - 1) / 2] : up[n / 2 - 1].add(up[n / 2]).div(q(2)); return out('data', v, n % 2 ? `الوسيط ${dec(v)}، بعد ما رتبناهم.` : `الوسيط ${dec(v)}: متوسط ${up[n / 2 - 1]} و ${up[n / 2]} اللي في النص.`, [row, n % 2 ? '' : `(${up[n / 2 - 1]} + ${up[n / 2]}) ÷ 2`, `= ${v}`]); }
  const count = new Map(); for (const x of up) count.set(String(x), (count.get(String(x)) || 0) + 1); const top = Math.max(...count.values()); const most = [...count].filter(([, k]) => k === top).map(([x]) => x);
  if (top === 1) return out('data', 'لا يوجد', 'ما فيه منوال، ولا عدد تكرر.', [row || '—']);
  return out('data', most.join(', '), most.length === 1 ? `المنوال ${most[0]}، تكرر ${top === 2 ? 'مرتين' : `${top} مرات`}.` : `عندنا أكثر من منوال: ${most.join(' و ')}.`, [row, `= ${most.join(', ')}`]);
}

// ---------------------------------------------------------------- sine, cosine, tangent

const FN = [['cos', '(?:ال)?(?:جيب (?:ال)?تمام|كوساين|كوسين|جتا)'], ['sin', '(?:ال)?(?:جيب|ساين|جا)'], ['tan', '(?:ال)?(?:ظل|تان|ظا)']];
const NAME = { sin: 'الجيب', cos: 'جيب التمام', tan: 'الظل' };
const EXACT = { sin: { 0: '0', 30: '1/2', 45: '√2/2', 60: '√3/2', 90: '1' }, cos: { 0: '1', 30: '√3/2', 45: '√2/2', 60: '1/2', 90: '0' }, tan: { 0: '0', 30: '√3/3', 45: '1', 60: '√3' } };
const rad = (d) => (d * Math.PI) / 180;
/** A length from a length and an angle: whole or a fraction when the angle gives one, else to two places. */
function times(x, fn, deg, turned) {
  const e = EXACT[fn][deg]; const flat = e && !/√/.test(e) ? Q.of(e) : null; if (flat && !(turned && flat.zero)) { const v = turned ? x.div(flat) : x.mul(flat); return { t: `${v}`, say: dec(v) }; }
  const v = turned ? x.v / Math[fn](rad(deg)) : x.v * Math[fn](rad(deg)); return { t: near(v), say: `تقريباً ${near(v)}` };
}
function trig(t) {
  // «كم ساين ٣٠»
  for (const [fn, re] of FN) {
    const m = new RegExp(`^(?:(?:قيمه|يساوي|كم) )*(?:${re}) (?:(?:ال)?زاويه )?(\\d+)(?: درجه)?(?: (?:يساوي|كم|تقريبا))*$`).exec(t); if (!m) continue;
    const d = Number(m[1]); if (d > 90) return null; if (fn === 'tan' && d === 90) return null;
    const e = EXACT[fn][d]; const v = near(Math[fn](rad(d)));
    return out('trig', e || v, e ? (/√/.test(e) ? `${NAME[fn]} ${e.replace(/√(\d)/, 'جذر $1').replace('/', ' على ')}، يعني تقريباً ${v}.` : `${NAME[fn]} ${e === '1/2' ? 'نص' : e} بالضبط.`) : `${NAME[fn]} تقريباً ${v}.`, [`${fn} ${d}° = ${e || v}`]);
  }
  const roles = [['deg', '(?:ال)?زاوي\\S*(?: (?:ال)?(?:ارتفاع|انخفاض|ميل|ارتفاعها|ارتفاعه))?'], ['opp', '(?:ال)?(?:ضلع )?(?:ال)?مقابل'], ['adj', '(?:ال)?(?:ضلع )?(?:ال)?مجاور'], ['hyp', '(?:ال)?وتر']];
  const story = [ // what each length is in the picture
    [/^(?:(?:ال)?سلم|(?:ال)?حبل|(?:ال)?رامب|(?:ال)?منحدر)(?= )/, [['deg', '(?:(?:يسوي|يصنع|يعمل|مايل|بزاويه|و) ?)*(?:ال)?زاوي\\S*(?: (?:ال)?(?:ميل|ارتفاع))?'], ['hyp', '(?:طوله|طولها|طول)']], [['opp', '(?:(?:يوصل|كم) )*(?:ال)?ارتفاع\\S*|يوصل'], ['adj', '(?:ال)?(?:بعده|بعدها|مسافته)(?: عن (?:ال)?(?:جدار|حايط))?']], /^(?:مع|علي|عن|الجدار|الحايط|الارض)$/],
    [/^(?:(?:ال)?(?:مناره|شجره|عماره|مبني|برج|جبل|عمود|بنايه|بيت))(?= )/, [['deg', '(?:ال)?زاوي\\S*(?: (?:ال)?(?:ارتفاع|ارتفاعها|ارتفاعه))?'], ['adj', '(?:بعيده|بعيد|تبعد|يبعد|بعدها|بعده|مسافتها|علي بعد)(?: (?:عني|عنا|عنه))?']], [['opp', '(?:ال)?(?:ارتفاع|ارتفاعها|ارتفاعه|طولها|طوله)']], /^(?:عني|عنا)$/],
    [/^(?:(?:ال)?(?:طياره|طايره|طير|صقر|مروحيه))(?= )/, [['deg', '(?:ال)?زاوي\\S*(?: (?:ال)?(?:ارتفاع|ارتفاعها|ارتفاعه))?'], ['opp', '(?:ارتفاعها|ارتفاعه|علي ارتفاع)']], [['hyp', '(?:بعدها|بعده|المسافه|مسافتها) (?:ال)?مباشر\\S*'], ['adj', '(?:بعدها|بعده|المسافه|مسافتها) (?:ال)?افقي\\S*']], /^(?:عني|عنا)$/],
  ].find(([re]) => re.test(t));
  const words = story ? t.replace(story[0], '').trim() : t;
  const { has, left } = take(words, story ? story[1] : roles);
  const asks = story ? story[2] : [['cos', FN[0][1]], ['sin', FN[1][1]], ['tan', FN[2][1]], ['deg', '(?:قيمه )?(?:ال)?زاويه'], ['opp', '(?:طول )?(?:ال)?(?:ضلع )?(?:ال)?مقابل'], ['adj', '(?:طول )?(?:ال)?(?:ضلع )?(?:ال)?مجاور'], ['hyp', '(?:طول )?(?:ال)?وتر']];
  let want = null; let rest = left.trim(); for (const [name, re] of asks) { const x = without(rest, re); if (x !== null) { want = name; rest = x; break; } }
  if (!want || has[want] || !rest.split(' ').every((w) => !w || plain(w) || story?.[3].test(w))) return null;
  const { deg, opp, adj, hyp } = has; if ([opp, adj, hyp, deg].some((x) => x && x.v <= 0) || (hyp && [opp, adj].some((x) => x && x.v >= hyp.v)) || (deg && deg.v >= 90)) return null;
  const use = (a, b) => Object.keys(has).length === 2 && has[a] && has[b];
  if (['sin', 'cos', 'tan'].includes(want)) { const [a, b] = { sin: ['opp', 'hyp'], cos: ['adj', 'hyp'], tan: ['opp', 'adj'] }[want]; if (!use(a, b)) return null; const v = has[a].div(has[b]); return out('trig', v, `${NAME[want]} ${v}: ${a === 'opp' ? 'المقابل' : 'المجاور'} ${has[a]} على ${b === 'hyp' ? 'الوتر' : 'المجاور'} ${has[b]}.`, [`${want} θ = ${has[a]}/${has[b]}`, `${v}` === `${has[a]}/${has[b]}` ? '' : `= ${v}`]); }
  const pick = use('opp', 'hyp') ? ['sin', 'opp', 'hyp'] : use('adj', 'hyp') ? ['cos', 'adj', 'hyp'] : use('opp', 'adj') ? ['tan', 'opp', 'adj'] : null;
  if (want === 'deg') { if (!pick) return null; const v = near((Math[`a${pick[0]}`](has[pick[1]].v / has[pick[2]].v) * 180) / Math.PI, 1); return out('trig', v, `الزاوية ${Number.isInteger(Number(v)) ? '' : 'تقريباً '}${v} درجة. استخدمنا ${NAME[pick[0]]} بالعكس.`, [`${pick[0]} θ = ${has[pick[1]]}/${has[pick[2]]}`, `θ = ${v}°`]); }
  if (!deg || Object.keys(has).length !== 2) return null; const d = deg.v; const known = opp ? 'opp' : adj ? 'adj' : 'hyp'; const x = has[known];
  const [fn, turned] = { 'opp|hyp': ['sin', false], 'hyp|opp': ['sin', true], 'adj|hyp': ['cos', false], 'hyp|adj': ['cos', true], 'opp|adj': ['tan', false], 'adj|opp': ['tan', true] }[`${want}|${known}`] || []; if (!fn) return null;
  const v = times(x, fn, d, turned); const label = story ? (want === 'opp' ? 'الارتفاع' : 'البعد') : { opp: 'المقابل', adj: 'المجاور', hyp: 'الوتر' }[want];
  return out('trig', v.t, `${label} ${v.say}. استخدمنا ${NAME[fn]}.`, [turned ? `${fn} ${d}° = ${x}/x` : `${fn} ${d}° = x/${x}`, turned ? `x = ${x} ÷ ${fn} ${d}°` : `x = ${x} × ${fn} ${d}°`, `x = ${v.t}`]);
}

// ---------------------------------------------------------------- functions and quadratics

/** A sum with س in it, worked out exactly at one value; null when it is not one («√», a division by zero). */
export function valueAt(expr, x) {
  const s = String(expr).replace(/س/g, 'x').replace(/\s+/g, '').replace(/−/g, '-'); let i = 0;
  const peek = () => s[i]; const fail = () => { throw new Error('no'); };
  const sum = () => { let a = prod(); while (peek() === '+' || peek() === '-') { const op = s[i++]; const b = prod(); a = op === '+' ? a.add(b) : a.sub(b); } return a; };
  const prod = () => { let a = sign(); for (;;) { if (peek() === '*' || peek() === '/') { const op = s[i++]; const b = sign(); if (op === '/' && b.zero) fail(); a = op === '*' ? a.mul(b) : a.div(b); } else if (/[x(\d]/.test(peek() || '')) a = a.mul(power()); else return a; } };
  const sign = () => { if (peek() === '-') { i += 1; return q(0).sub(sign()); } return power(); };
  const power = () => { const a = atom(); if (peek() !== '^') return a; i += 1; let neg = false; if (peek() === '-') { neg = true; i += 1; } const m = /^\d+/.exec(s.slice(i)); if (!m || Number(m[0]) > 12) fail(); i += m[0].length; if (neg && a.zero) fail(); return a.pow(neg ? -Number(m[0]) : Number(m[0])); };
  const atom = () => { if (peek() === '(') { i += 1; const a = sum(); if (s[i++] !== ')') fail(); return a; } if (peek() === 'x') { i += 1; return x || fail(); } const m = /^\d+(?:\.\d+)?/.exec(s.slice(i)); if (!m) fail(); i += m[0].length; return Q.of(m[0]); };
  try { const v = sum(); return i === s.length && Number.isSafeInteger(v.n) && Number.isSafeInteger(v.d) ? v : null; } catch { return null; }
}
/** «س تربيع ناقص ٦س زائد ٥» → {a, b, c}; null when it is not a quadratic. */
export function readQuad(words) {
  const e = spokenToMath(words)?.replace(/\s+/g, '').replace(/=0$/, ''); if (!e || /[=<>√صy]/.test(e) || !/[سx]\^2/.test(e)) return null;
  const at = (n) => valueAt(e, q(n)); const [z, p, m, t, u] = [0, 1, -1, 2, 5].map(at); if ([z, p, m, t, u].some((v) => !v)) return null;
  const c = z; const a = p.add(m).div(q(2)).sub(c); const b = p.sub(m).div(q(2)); const f = (n) => a.mul(q(n * n)).add(b.mul(q(n))).add(c);
  return !a.zero && `${f(2)}` === `${t}` && `${f(5)}` === `${u}` ? { a, b, c, e: e.replace(/س/g, 'x') } : null;
}
/** The longest run of words that is a quadratic, and what is left of the sentence. */
export function quadIn(t) {
  const w = t.split(' ');
  for (let size = w.length; size >= 2; size -= 1) for (let i = 0; i + size <= w.length; i += 1) {
    const part = w.slice(i, i + size); if (!/^(?:س|سين|سالب|ناقص|\d.*س?|[\u0621-\u064a]{2,8})$/.test(part[0]) || /^(?:و|زائد|زايد|يساوي)$/.test(part.at(-1))) continue;
    const f = readQuad(part.join(' ')); if (f) return { f, rest: [...w.slice(0, i), ...w.slice(i + size)].join(' ') };
  }
  return null;
}
const sgn = (x) => (x.n < 0 ? `(${x})` : `${x}`);
/** The two solutions of a quadratic, exact. */
function rootsOf({ a, b, c }) {
  const D = b.mul(b).sub(a.mul(c).mul(q(4))); if (D.v < 0) return { D, list: [] }; const r = root(D);
  if (r.exact) { const k = Q.of(r.t); const x = [k, q(0).sub(k)].map((z) => q(0).sub(b).add(z).div(a.mul(q(2)))); return { D, list: D.zero ? [x[0]] : x }; }
  return { D, list: null };
}
/** Brackets opened: a number or two short sums multiplied, or one squared. */
function opened(words) {
  const line = (s) => { const n = withDigits(s.replace(/^قوس /, '').trim()); const e = /^\d+$/.test(n) ? n : spokenToMath(n)?.replace(/\s+/g, ''); if (!e || /[=<>√صy^/]/.test(e)) return null; const c = valueAt(e, q(0)); const m = valueAt(e, q(1)); const t = valueAt(e, q(3)); if (!c || !m || !t) return null; const a = m.sub(c); return `${a.mul(q(3)).add(c)}` === `${t}` ? { a, c, e: e.replace(/س/g, 'x') } : null; };
  const sq = /^(.+?) (?:الكل |كله |كلها )?تربيع$/.exec(words); const two = sq ? null : [...words.matchAll(/ (?:في|ضرب)(?: قوس)? /g)].map((m) => [words.slice(0, m.index), words.slice(m.index + m[0].length)]).map(([x, y]) => [line(x), line(y)]).find(([x, y]) => x && y && (!x.a.zero || !y.a.zero) && (x.a.zero || !x.c.zero));
  const f = sq ? line(sq[1]) : null; const [x, y] = sq ? [f, f] : two || []; if (!x || !y || (sq && (f.a.zero || f.c.zero))) return null;
  const a = x.a.mul(y.a); const b = x.a.mul(y.c).add(x.c.mul(y.a)); const c = x.c.mul(y.c);
  const term = (k, v, first) => (k.zero ? '' : `${first ? (k.n < 0 ? '-' : '') : k.n < 0 ? ' - ' : ' + '}${`${k.n < 0 ? q(0).sub(k) : k}` === '1' && v ? '' : k.n < 0 ? q(0).sub(k) : k}${v}`);
  const text = [[a, 'x^2'], [b, 'x'], [c, '']].reduce((s, [k, v]) => s + term(k, v, !s), '') || '0';
  const said = text.replace(/x\^2/g, 'س تربيع').replace(/x/g, 'س').replace(/ \+ /g, ' زائد ').replace(/ - /g, ' ناقص ').replace(/^-/, 'سالب '); const br = (z) => (z.a.zero || z.c.zero ? z.e : `(${z.e})`);
  return out('quadratic', text, `${said}.${sq ? ' ولا تنسوا الحد الأوسط، مرتين الأول في الثاني.' : ''}`, [sq ? `(${x.e})^2` : `${br(x)}${br(y).startsWith('(') ? '' : ' × '}${br(y)}`, x.a.zero || y.a.zero || a.zero ? '' : [[x.a.mul(y.a), 'x^2'], [x.a.mul(y.c), 'x'], [x.c.mul(y.a), 'x'], [c, '']].reduce((s, [k, v]) => s + term(k, v, !s), '= ').replace('=  + ', '= '), `= ${text}`]);
}
const QUAD_ASK = [['vertex', '(?:احداثيات )?(?:ال)?(?:راس|الراس)(?: (?:ال)?(?:داله|منحني|قطع|قطع (?:ال)?مكافي))?'], ['disc', '(?:ال)?مميز(?: (?:ال)?(?:معادله|داله))?'], ['many', '(?:عدد (?:ال)?(?:حلول|جذور)|حل(?: لها)?)(?: (?:ال)?(?:حقيقيه|معادله))?'], ['axis', '(?:معادله )?(?:محور )(?:ال)?تماثل(?: (?:ال)?(?:داله|منحني))?'], ['cut', '(?:(?:عند|في) )?(?:(?:اي|ايش) )?(?:(?:ال)?(?:قيم|نقاط|نقط|مكان) )?(?:(?:ال)?تقاطع|يقطع|تقطع)'], ['open', '(?:تفتح|يفتح|مفتوح|مفتوحه|فتحته|اتجاه (?:ال)?فتحه)(?: (?:لفوق|فوق))?(?: ولا (?:لتحت|تحت))?']];
const QUAD_TALK = /^(?:وين|الداله|داله|المعادله|معادله|المنحني|منحني|القطع|المكافي|محور|السينات|سينات|هال|هالمعادله|احداثيات|الاحداثيات|عند|اي|ايش|لنا|هي|هو)$/;
function quadratic(l) {
  // «د س تساوي … كم د ٤», «عوض د سالب ٣ في الدالة …»
  const F = '(?:د|دال|ق|هـ|ه|f)'; const val = '(سالب )?(\\S+(?: وعشرين| وثلاثين)?)';
  const fx = new RegExp(`^(?:(?:ال)?داله )?${F} ?(?:\\(?س\\)?|سين) (?:=|ت?ي?ساوي) (.+?) (?:و)?(?:(?:قيمه|يساوي|تساوي|اوجد|يطلع|هي|هو) )*${F} ?\\(?${val}\\)?$`).exec(l) || null;
  const gx = fx ? null : new RegExp(`^(?:عوض|عوضوا)?(?: ?(?:عن|ب))? ?(?:${F}|س|سين|قيمه س) ?(?:=|يساوي|ب)? ?\\(?${val}\\)? (?:في|ب) (?:ال)?(?:داله|عباره|مقدار)(?: ${F} س (?:=|ت?ي?ساوي))? (.+)$`).exec(l);
  if (fx || gx) {
    const [body, neg, num] = fx ? [fx[1], fx[2], fx[3]] : [gx[3], gx[1], gx[2]]; const n = /^-?\d+(?:\.\d+)?$/.test(withDigits(num)) ? Q.of(withDigits(num)) : null; const e = spokenToMath(body)?.replace(/\s+/g, '');
    if (!n || !e || /[=<>√صy]/.test(e) || !/[سx]/.test(e)) return null; const x = neg ? q(0).sub(n) : n; const v = valueAt(e, x); if (!v) return null;
    return out('function', v, `الجواب ${dec(v)}. عوضنا عن س بـ ${x.n < 0 ? `سالب ${q(0).sub(x)}` : x}.`, [`f(x) = ${e.replace(/س/g, 'x').replace(/\*/g, '×')}`, `f(${x}) = ${e.replace(/س/g, 'x').replace(/(\d)x/g, `$1 × ${sgn(x)}`).replace(/x/g, sgn(x)).replace(/\*/g, '×')}`.slice(0, 40), `f(${x}) = ${v}`]);
  }
  // «قيمة ٣س زائد ٢ إذا س يساوي ٤»
  const at = new RegExp(`^(?:قيمه|عوض في|ناتج) (?:(?:ال)?(?:عباره|مقدار|داله) )?(.+?) (?:عند |لما |عندما |يوم )?(?:ال)?(?:س|سين) (?:=|ت?ي?ساوي|ب) ${val}$`).exec(l);
  if (at) { const n = withDigits(at[3]); const e = spokenToMath(at[1])?.replace(/\s+/g, ''); if (!/^-?\d+(?:\.\d+)?$/.test(n) || !e || /[=<>√صy]/.test(e) || !/[سx]/.test(e)) return null; const x = at[2] ? q(0).sub(Q.of(n)) : Q.of(n); const v = valueAt(e, x); return v ? out('function', v, `يطلع ${dec(v)}. حطينا ${x.n < 0 ? `سالب ${q(0).sub(x)}` : x} مكان س.`, [e.replace(/س/g, 'x'), `x = ${x}`, `= ${v}`]) : null; }
  // «فك س زائد ٢ في س زائد ٣», «فك س زائد ٥ الكل تربيع»
  const open = /^(?:فك|فكوا|نفك|افك|انشر|افتح|وزع)(?: (?:لهم|لنا|لي))?(?: (?:ال)?(?:قوس|قوسين|اقواس))? (?:قوس )?(.+)$/.exec(l);
  if (open) return opened(open[1]);
  if (!/تربيع|\^2|²/.test(l)) return null;
  // «ب تربيع ناقص ٤أج إذا كان أ ١ وب ٦ وج ٥»
  if (/ب تربيع ناقص (?:4|اربعه|اربع) ?(?:ا|أ) ?ج/.test(l)) {
    const { has, left } = take(withDigits(l.replace(/ب تربيع ناقص (?:4|اربعه|اربع) ?ا ?ج/, ' ').replace(/\s+/g, ' ').trim()), [['a', '(?:قيمه )?ا'], ['b', '(?:قيمه )?ب'], ['c', '(?:قيمه )?ج']]);
    if (!has.a || !has.b || !has.c || !plain(left)) return null; const v = has.b.mul(has.b).sub(has.a.mul(has.c).mul(q(4))); return out('quadratic', v, `يطلع ${dec(v)}: ${has.b.mul(has.b)} ناقص ${has.a.mul(has.c).mul(q(4))}.`, ['b^2 - 4ac', `${squareText(has.b)} - 4 × ${sgn(has.a)} × ${sgn(has.c)}`, `= ${v}`]);
  }
  const hit = quadIn(l); if (!hit) return null; let want = null; let rest = hit.rest.trim();
  for (const [name, re] of QUAD_ASK) { const x = without(rest, re); if (x !== null) { want = name; rest = x; break; } }
  if (!want || !rest.split(' ').every((w) => !w || plain(w) || QUAD_TALK.test(w))) return null;
  const { a, b, c, e } = hit.f; const D = b.mul(b).sub(a.mul(c).mul(q(4))); const h = q(0).sub(b).div(a.mul(q(2))); const k = c.sub(b.mul(b).div(a.mul(q(4))));
  if (want === 'cut' && !/سينات/.test(hit.rest)) return null;
  if (want === 'vertex') return out('quadratic', `(${h}, ${k})`, `الرأس عند ${dec(h)} و ${dec(k)}: س تساوي سالب ب على اثنين أ، وبعدين نعوض.`, [`y = ${e}`, `x = -b/(2a) = ${h}`, `y = ${k}`, `(${h}, ${k})`]);
  if (want === 'disc') return out('quadratic', D, `المميز ${dec(D)}، ${D.v > 0 ? 'موجب، يعني حلين.' : D.zero ? 'يعني حل واحد.' : 'سالب، يعني ما فيه حل حقيقي.'}`, ['D = b^2 - 4ac', `D = ${squareText(b)} - 4 × ${sgn(a)} × ${sgn(c)}`, `D = ${D}`]);
  if (want === 'many') { const n = D.v > 0 ? 2 : D.zero ? 1 : 0; return out('quadratic', n, `${['ما لها حل حقيقي', 'حل واحد', 'حلين'][n]}، لأن المميز ${dec(D)}.`, ['D = b^2 - 4ac', `D = ${D}`]); }
  if (want === 'axis') return out('quadratic', `x = ${h}`, `محور التماثل س تساوي ${dec(h)}.`, ['x = -b/(2a)', `x = ${h}`]);
  if (want === 'open') return out('quadratic', a.v > 0 ? 'up' : 'down', a.v > 0 ? 'يفتح لفوق، لأن معامل س تربيع موجب.' : 'يفتح لتحت، لأن معامل س تربيع سالب.', [`y = ${e}`, a.v > 0 ? 'a > 0' : 'a < 0']);
  const r = rootsOf(hit.f); if (!r.list) return null;
  return r.list.length ? out('quadratic', r.list.join(', '), r.list.length === 1 ? `يلمسه عند ${dec(r.list[0])} بس.` : `يقطعه عند ${dec(r.list[0])} و ${dec(r.list[1])}.`, [`${e} = 0`, r.list.map((x) => `x = ${x}`).join(' , ')]) : out('quadratic', 'لا يقطعه', 'ما يقطعه أبداً، لأن المميز سالب.', [`${e} = 0`, `D = ${D}`]);
}
/** «القيم الممنوعة في ٥ على س ناقص ٢», «مجال الدالة جذر س ناقص ٤» */
function domain(l) {
  const line = (words) => { const e = spokenToMath(words)?.replace(/\s+/g, ''); if (!e || /[=<>√صy^/]/.test(e)) return null; const c = valueAt(e, q(0)); const m = valueAt(e, q(1)); const t = valueAt(e, q(3)); if (!c || !m || !t) return null; const a = m.sub(c); return !a.zero && `${a.mul(q(3)).add(c)}` === `${t}` ? { a, at: q(0).sub(c).div(a), e: e.replace(/س/g, 'x') } : null; };
  const over = /^(?:(?:ايش|ما) )?(?:هي )?(?:(?:ال)?(?:قيم|قيمه) (?:ال)?(?:ممنوعه|مستثناه|غير مسموحه)|(?:ال)?مجال)(?: (?:في|حال|ل))?(?: (?:ال)?(?:داله|كسر|عباره))? (?:\S+(?: زائد \S+| ناقص \S+)?) علي (.+)$/.exec(l);
  if (over) { const f = line(over[1]); return f ? out('function', `x ≠ ${f.at}`, `س ما تساوي ${dec(f.at)}، لأن المقام يصير صفر.`, [`${f.e} = 0`, `x ≠ ${f.at}`]) : null; }
  const rt = /^(?:(?:ايش|ما) )?(?:هو )?(?:ال)?مجال(?: (?:في|حال|ل))?(?: (?:ال)?داله)? (?:ال)?جذر (.+)$/.exec(l);
  if (rt) { const f = line(rt[1]); return f ? out('function', `x ${f.a.v > 0 ? '≥' : '≤'} ${f.at}`, `س ${f.a.v > 0 ? 'أكبر من أو تساوي' : 'أصغر من أو تساوي'} ${dec(f.at)}، عشان ما يصير سالب تحت الجذر.`, [`${f.e} ≥ 0`, `x ${f.a.v > 0 ? '≥' : '≤'} ${f.at}`]) : null; }
  return null;
}

// ---------------------------------------------------------------- the rest, each a sentence of its own shape

const MACHINE = { تضرب: 'mul', يضرب: 'mul', تجمع: 'add', تزيد: 'add', يزيد: 'add', تطرح: 'sub', يطرح: 'sub', تنقص: 'sub', تقسم: 'div', يقسم: 'div' }; const SIGN = { mul: '×', add: '+', sub: '-', div: '÷' };
const SHAPES = { ثلاثي: 3, رباعي: 4, خماسي: 5, سداسي: 6, سباعي: 7, ثماني: 8, تساعي: 9, عشاري: 10 };
const ORDINAL = { الثاني: 2, الثالث: 3, الرابع: 4, الخامس: 5, السادس: 6, السابع: 7, الثامن: 8, التاسع: 9, العاشر: 10, العشرين: 20, الخمسين: 50, الميه: 100 };
const OTHERS = [
  [`(?:ال)?معامل (?:ال)?(?:تشابه|تكبير)(?: بينهم)? ${N} و ?(?:ال)?مساحه (?:ال)?(?:صغير|اصغر|اول)${''} ${N}${U} (?:ال)?مساحه (?:ال)?(?:كبير|اكبر|ثاني)`, (k, a) => { const [x, y] = [k, a].map(Q.of); if (x.v <= 0) return null; const v = y.mul(x.mul(x)); return out('similar', v, `مساحة الكبير ${dec(v)}. نضرب في مربع معامل التشابه، ${x.mul(x)}.`, [`${y} × ${squareText(x)}`, `= ${v}`]); }],
  [`(?:ال)?مثلث (?:اضلاعه|ابعاده) ${N} و ?${N} و ?${N} و ?(?:ال)?(?:مشابه|شبيه)(?: له)? (?:(?:ال)?(اصغر|اكبر) ضلع(?: فيه)?) ${N}${U} (?:باقي (?:ال)?اضلاع|(?:ال)?ضلعين (?:ال)?باقيين)`, (a, b, c, which, k) => { const s = [a, b, c].map(Q.of).sort((x, y) => x.v - y.v); const f = Q.of(k).div(which === 'اصغر' ? s[0] : s[2]); const r = (which === 'اصغر' ? s.slice(1) : s.slice(0, 2)).map((x) => x.mul(f)); return out('similar', r.join(', '), `الباقي ${dec(r[0])} و ${dec(r[1])}. معامل التشابه ${f}.`, [`k = ${f}`, `${r[0]} , ${r[1]}`]); }],
  [`(?:ال)?(\\S+) ظله?ا? ${N}${U} و ?(?:ال)?(?:\\S+) طوله?ا? ${N}${U} (?:و ?)?ظله?ا? ${N}${U} (?:طول|ارتفاع) (?:ال)?(\\S+)`, (w, s, h, z, w2) => { if (w !== w2) return null; const v = Q.of(s).mul(Q.of(h)).div(Q.of(z)); return out('similar', v, `الطول ${dec(v)}. مثلثين متشابهين: الطول على الظل نفسه في الاثنين.`, [`x/${s} = ${h}/${z}`, `x = ${v}`]); }],
  [`(?:(?:ال)?ميل (?:(?:ال)?(?:مستقيم|خط) )?|(?:ال)?(?:مستقيم|خط) (?:اللي )?ميله )${N}(?: (?:و ?)?(?:ايش|يكون|يصير))*(?: و)? (?:ال)?ميل (?:ال)?(?:مستقيم |خط )?(?:ال)?(?:عمودي|متعامد)(?: (?:عليه|معه))?`, (m) => { const x = Q.of(m); if (x.zero) return null; const p = q(-1).div(x); return out('line', p, `ميل العمودي ${p}: نقلب الكسر ونغير الإشارة.`, [`m = ${x}`, `m' = ${p}`]); }],
  [`(?:(?:ال)?ميل (?:(?:ال)?(?:مستقيم|خط) )?|(?:ال)?(?:مستقيم|خط) (?:اللي )?ميله )${N}(?: (?:و ?)?(?:ايش|يكون|يصير))*(?: و)? (?:ال)?ميل (?:ال)?(?:مستقيم |خط )?(?:ال)?(?:موازي|متوازي)(?: (?:له|معه))?`, (m) => out('line', m, `نفسه، ${dec(Q.of(m))}. المتوازيين لهم نفس الميل.`, [`m = ${m}`])],
  [`(?:ال)?(?:نقطه (?:ال)?)?(?:ال)?منتصف (?:بين )?(?:(?:ال)?نقطتين |(?:ال)?نقطه )?${N} و ?${N} و ?(?:بين |(?:ال)?نقطه )?${N} و ?${N}`, (...z) => { const [a, b, c, d] = z.map(Q.of); const x = a.add(c).div(q(2)); const y = b.add(d).div(q(2)); return out('line', `(${x}, ${y})`, `المنتصف ${dec(x)} و ${dec(y)}: متوسط السينات ومتوسط الصادات.`, [`(${a} + ${sgn(c)})/2 = ${x}`, `(${b} + ${sgn(d)})/2 = ${y}`, `(${x}, ${y})`]); }],
  [`(?:ال)?(?:متتابعه|متتاليه|متسلسله) ${N} و ?${N} و ?${N}(?: و ?${N})? (?:ال)?حد (?:ال)?(النوني|نوني|العام|عام|رقم \\d+|\\S+)`, (a, b, c, d, w) => nth([a, b, c, d], w)],
  [`(?:ال)?حد (?:ال)?(النوني|نوني|العام|عام|رقم \\d+|\\S+) (?:لل?|في (?:ال)?|من (?:ال)?)(?:متتابعه|متتاليه|متسلسله) ${N} و ?${N} و ?${N}(?: و ?${N})?`, (w, a, b, c, d) => nth([a, b, c, d], w)],
  [`${N} (?:بالميه|في الميه|%) من ${N}${U}`, (p, x) => { const v = Q.of(p).mul(Q.of(x)).div(q(100)); return out('percent', v, `${dec(v)}.`, [`${p}/100 × ${x}`, `= ${v}`]); }],
  [`(?:\\S+ )?(?:سعره|سعرها|السعر|سعر \\S+) ${N}${U} (?:و ?)?(?:عليه|عليها|فيه|فيها)? ?(?:ال)?(خصم|تخفيض|زياده|ضريبه) ${N} (?:بالميه|في الميه|%)(?: (?:يصير|السعر|سعره|سعرها|ندفع|الجديد|بعد الخصم|يطلع))*`, (x, what, p) => { const up = /زياده|ضريبه/.test(what); const part = Q.of(p).mul(Q.of(x)).div(q(100)); const v = up ? Q.of(x).add(part) : Q.of(x).sub(part); return v.v < 0 ? null : out('percent', v, `يصير ${dec(v)}. ${up ? 'الزيادة' : 'الخصم'} ${dec(part)}.`, [`${p}/100 × ${x} = ${part}`, `${x} ${up ? '+' : '-'} ${part} = ${v}`]); }],
  [`(?:ال)?مثلث (?:زواياه|زاويتين[هة]?|زاويتيه|فيه زاويتين) ${N} و ?${N} (?:(?:ال)?زاويه )?(?:ال)?(?:ثالثه|باقيه|اخيره)`, (a, b) => { const v = q(180).sub(Q.of(a)).sub(Q.of(b)); return v.v <= 0 ? null : out('angle', v, `الثالثة ${dec(v)} درجة، لأن مجموعهم 180.`, [`180 - ${a} - ${b}`, `= ${v}`]); }],
  [`مجموع (?:ال)?زوايا(?: (?:ال)?داخليه)? (?:ال)?(?:مضلع|شكل) (?:(?:ال)?(ثلاثي|رباعي|خماسي|سداسي|سباعي|ثماني|تساعي|عشاري)|(?:(?:له|عنده|فيه|اللي له) )?(\\d+)(?: (?:ضلع|اضلاع))?)`, (w, n) => { const k = w ? SHAPES[w] : Number(n); return !(k >= 3 && k <= 100) ? null : out('angle', (k - 2) * 180, `مجموعها ${(k - 2) * 180} درجة: ${k} ناقص 2، ضرب 180.`, ['(n - 2) × 180', `${k - 2} × 180 = ${(k - 2) * 180}`]); }],
  [`(?:ال)?(?:عجله|دولاب|تاير|كفر) (${RAD}|${DIA}) ${N}${U} (?:و )?(?:لفت|لف|دارت|دار|تلف) ${N} (?:لفات|لفه|دورات|دوره) (?:مشت|مشي|قطعت|قطع|المسافه)`, (what, r, n) => { const dia = /نص|نق/.test(what) ? Q.of(r).mul(q(2)) : Q.of(r); if (dia.v <= 0) return null; const p = p$(dia.mul(Q.of(n))); return out('circle', p.t, `مشت ${p.say}. كل لفة قد المحيط.`, ['C = πd', `C = ${pi(dia).t}`, `${n} × ${pi(dia).t} = ${p.t}`]); }],
  [`(?:ال)?(?:\\S+ )?(?:قطعت|قطع|مشت|مشي) ${N}${U} (?:في|ب) ?(ساعه|ساعتين|(?:\\d+) ساعات|${N} ساعه) (?:ال)?(?:سرعه|سرعتها|سرعته)`, (s, h) => { const t = /ساعتين/.test(h) ? 2 : /^\d/.test(h) ? Number(/^\d+(?:\.\d+)?/.exec(h)[0]) : 1; const v = Q.of(s).div(q(t)); return out('speed', v, `السرعة ${dec(v)} في الساعة: المسافة على الزمن.`, ['v = d/t', `v = ${s}/${t}`, `v = ${v}`]); }],
  [`(?:ال)?مستطيل مساحته ${N}${U} و ?طوله (?:يزيد عن|اكبر من|اطول من) عرضه (?:ب ?)?${N}${U} (?:ايش |كم )?(?:عرضه|العرض|طوله|الطول|ابعاده)`, (s, k, ...z) => { const S = Q.of(s); const K = Q.of(k); const r = root(K.mul(K).add(S.mul(q(4)))); if (!r.exact) return null; const w = Q.of(r.t).sub(K).div(q(2)); if (w.v <= 0) return null; const l = w.add(K); const long = /(?:طوله|الطول)$/.test(z.at(-1)); return out('quadratic', long ? l : w, `${long ? `الطول ${dec(l)}، والعرض ${dec(w)}` : `العرض ${dec(w)}، والطول ${dec(l)}`}.`, [`w(w + ${K}) = ${S}`, `w^2 + ${K}w - ${S} = 0`, `w = ${w} , l = ${l}`]); }],
  // «متتالية هندسية أولها ٥ وأساسها ٢ كم الحد السادس», «متتالية حسابية أولها ٣ وفرقها ٤ …»
  [`(?:ال)?(?:متتابعه|متتاليه|متسلسله) (?:ال)?(هندسيه|حسابيه) (?:حدها الاول|اولها|(?:ال)?حد (?:ال)?اول(?: فيها)?) ${N} و ?(?:ال)?(?:اساسها|اساس|فرقها|(?:ال)?فرق(?: المشترك)?|نسبتها) ${N} (?:ال)?حد (?:ال)?(رقم \\d+|\\S+)`, (kind, a, d, w) => { const n = Number(/^رقم (\d+)$/.exec(w)?.[1] || ORDINAL[/^ال/.test(w) ? w : `ال${w}`]); if (!n || n > 40) return null; const A = Q.of(a); const D = Q.of(d); const v = kind === 'هندسيه' ? A.mul(D.pow(n - 1)) : A.add(D.mul(q(n - 1))); if (!Number.isSafeInteger(v.n)) return null; return out('sequence', v, `${dec(v)}. ${kind === 'هندسيه' ? `الأول في الأساس أس ${n - 1}` : `الأول زائد ${n - 1} مرة الفرق`}.`, kind === 'هندسيه' ? ['a × r^(n - 1)', `${a} × ${d}^${n - 1}`, `= ${v}`] : ['a + (n - 1)d', `${a} + ${n - 1} × ${d}`, `= ${v}`]); }],
].map(([re, fn]) => [new RegExp(`^${re}$`), fn]);

function nth(list, w) {
  const x = list.filter((v) => v !== undefined).map(Q.of); const d = x[1].sub(x[0]); if (d.zero || x.some((v, i) => i && `${v.sub(x[i - 1])}` !== `${d}`)) return null;
  const c = x[0].sub(d); const rule = `${`${d}` === '1' ? '' : `${d}` === '-1' ? '-' : d}n${c.zero ? '' : c.n > 0 ? ` + ${c}` : ` - ${q(0).sub(c)}`}`;
  if (/نوني|عام/.test(w)) return out('sequence', rule, `الحد النوني ${`${d}` === '1' ? '' : `${d} `}ن${c.zero ? '' : c.n > 0 ? ` زائد ${c}` : ` ناقص ${q(0).sub(c)}`}، لأن الفرق ${d}.`, [`d = ${d}`, rule]);
  const n = /^رقم (\d+)$/.exec(w)?.[1] || ORDINAL[/^ال/.test(w) ? w : `ال${w}`]; if (!n) return null; const v = d.mul(q(Number(n))).add(c);
  return out('sequence', v, `الحد ${/^رقم/.test(w) ? w : /^ال/.test(w) ? w : `ال${w}`} ${dec(v)}.`, [rule, `${d} × ${n} ${c.n < 0 ? '-' : '+'} ${c.n < 0 ? q(0).sub(c) : c}`, `= ${v}`]);
}
function machine(t) {
  const m = /^(?:ال)?(?:اله|ماكينه|داله) (.+?) (?:(?:اذا |لو )?(?:دخلنا|ادخلنا|ندخل|دخل|حطينا)(?: فيها)?) (-?\d+(?:\.\d+)?)(?: (?:يطلع|تطلع|الناتج|تعطينا|كم))*$/.exec(t); if (!m) return null;
  let v = Q.of(m[2]); let rest = ` ${m[1]} `; const lines = [`${m[2]}`]; let n = 0;
  for (;;) { const s = /^ و?(\S+) (?:في |علي |ب |من )?(\d+(?:\.\d+)?)(?= )/.exec(rest); if (!s) break; const op = MACHINE[s[1]]; const k = Q.of(s[2]); if (!op || (op === 'div' && k.zero)) return null; const before = v; v = v[op](k); lines.push(`${before} ${SIGN[op]} ${k} = ${v}`); rest = rest.slice(s[0].length); n += 1; }
  return n && !rest.trim() ? out('function', v, `يطلع ${dec(v)}.`, lines) : null;
}

/** «الجذر التكعيبي حال ١٢٥», «١٠ أس سالب ٢» */
function plainPower(t, l) {
  const cube = /^(?:(?:ايش|هو) )*(?:ال)?جذر (?:ال)?تكعيبي (?:حال |ل |لل|ل)?(-|سالب )?(\d+)(?: (?:يساوي|يطلع))*$/.exec(t);
  if (cube) { const k = Math.round(Math.cbrt(Number(cube[2]))); if (k ** 3 !== Number(cube[2])) return null; const v = cube[1] ? -k : k; const x = cube[1] ? -Number(cube[2]) : Number(cube[2]); return out('power', v, `${v}، لأن ${v} تكعيب ${x}.`, [`${v < 0 ? `(${v})` : v}^3 = ${x}`, `∛${x} = ${v}`]); }
  const e = spokenToMath(l.replace(/^(?:يطلع|يساوي|ناتج) /, ''))?.replace(/\s+/g, ''); if (!e || !/\^-\d/.test(e) || /[سxصy=<>√]/.test(e)) return null;
  const v = valueAt(e, null); return v ? out('power', v, `${dec(v)}.`, [e.replace(/\*/g, '×'), `= ${v}`]) : null;
}

/** @param {string} text his sentence @returns {{kind: string, answer: string, say: string, lines: string[]}|null} */
export function moreSum(text) {
  const clean = (s) => s.replace(/(?:^| )(?:يا )?خلفون(?= |$)/g, ' ').replace(/(?:^| )(?:احسب|احسبوا|اوجد|جيب(?! (?:ال)?(?:تمام|زاويه|\d|[ا-ي]+ين))|عطني|عطنا|خلنا|لنا|لهم|لي|يلا|طيب|زين|كم|اذا كانت|اذا كان|لو كانت|لو كان|اذا|لو|عندنا|عندي|بسرعه|لو سمحت|من فضلك)(?= |$)/g, ' ').replace(/\s+/g, ' ').trim();
  const raw = light(text).replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/[؟?!،]/g, ' '); if (raw.length > 150) return null;
  const l = clean(raw).replace(/^و(?=(?:ال)?(?:حجم|وسيط|متوسط|مدي|مساحه|راس|مميز|ميل))/, '').replace(/([؀-ۿ])([\d])/g, '$1 $2').replace(/(\d)(?=[ا-ي]{2,})/g, '$1 ').replace(/(?<= )و (?=\d)/g, 'و ').replace(/\s+/g, ' ').trim();
  const digits = withDigits(l.replace(/(?:^| )متر ونص(?= |$)/g, ' 1.5 متر').replace(/(\d+) ونص(?= |$)/g, '$1.5')).replace(/(?<= )و(?=\d)/g, 'و ').replace(/%/g, ' % ').replace(/\s+/g, ' ').trim();
  const t = digits.replace(/(\d+) علي (\d+)(?= |$)/g, '$1/$2');
  if (!/\d/.test(t)) return numberSum(t) || domain(l) || quadratic(l);
  const own = t.replace(/^(?:(?:ايش|شو|وش|ويش|ما|هي|هو|قيمه) )+/, '');
  for (const [re, fn] of OTHERS) { const m = re.exec(own); if (m) { const r = fn(...m.slice(1)); if (r) return r; } }
  return numberSum(t, digits) || solid(t) || plainPower(t, l) || machine(t) || trig(t) || measure(t) || domain(l) || quadratic(l) || null;
}
