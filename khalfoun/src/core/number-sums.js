// 5.13 «يقل صرف Claude»: the sums about numbers themselves in grades 9 and 10, done here at once: powers,
// roots, the scientific form, two sets, common factors, primes, percent, sharing in a ratio, a die or a bag
// of balls, opening brackets. The same promise as core/more-sums.js: a sentence is read whole, from its first
// word to its last, or it is not his to do. Pure.

import { Q, q, near, root } from './exact.js';

const N = '(-?\\d+(?:\\.\\d+)?(?:/\\d+)?)';
const RIYAL = '(?: (?:ريال|ريالات|درهم|دينار|بيسه))?';
const out = (kind, answer, say, lines) => ({ kind, answer: String(answer), say, lines: lines.filter(Boolean).slice(0, 5) });
/** «7/20», said with what it is about when it does not end. */
const dec = (x) => (x.d === 1 ? `${x}` : `${x}، يعني ${Number.isInteger(Math.round(x.v * 1e9) / 1e5) ? '' : 'تقريباً '}${near(x.v, 4)}`);
const whole = (x) => x.d === 1;
const small = (x) => Math.abs(x.v) < 1e12 && Number.isSafeInteger(x.n) && Number.isSafeInteger(x.d);
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const lcm = (a, b) => (a / gcd(a, b)) * b;

/** Words before and after a sum that only ask for it. */
const ASK_AT_FRONT = /^(?:(?:ايش|شو|وش|ويش|ما|هي|هو|قيمه|ناتج|حاصل|يساوي|يستوي|يطلع|نوجد|طلع|طلعوا|حسبوا|قولوا?|خبرنا|الحين) )+/;
const ASK_AT_END = /(?: (?:يساوي|يستوي|تساوي|يطلع|تطلع|يكون|تكون|يصير|تصير|الناتج|ناتجها|ناتجه|الجواب|قيمته|قيمتها|حلها|بالضبط|هذا|هذي|ايش|كم|لهم|لنا))+$/;

// ---------------------------------------------------------------- powers

const PART = { نصف: '1/2', نص: '1/2', ثلث: '1/3', ثلثين: '2/3', ربع: '1/4', خمس: '1/5', خمسين: '2/5', سدس: '1/6', ثمن: '1/8' };
const E = `(سالب )?(-?\\d+(?:/\\d+)?|${Object.keys(PART).sort((a, b) => b.length - a.length).join('|')}|3 ارباع)`;
const expo = (neg, s) => { const v = Q.of(PART[s] || { '3 ارباع': '3/4' }[s] || s); return neg ? q(0).sub(v) : v; };
/** An exact power, or null when it is not a number he can write (a root that does not come out). */
function power(b, e) {
  if (b.zero && e.v <= 0) return null;
  if (e.d === 1) { if (Math.abs(e.n) > 40) return null; const v = b.pow(e.n); return small(v) ? v : null; }
  if (b.v <= 0 || e.d > 8) return null;
  const r = (x) => { const k = Math.round(x ** (1 / e.d)); return k ** e.d === x ? k : null; }; const n = r(b.n); const d = r(b.d);
  return n && d ? power(new Q(n, d), q(e.n)) : null;
}
const sup = (e) => (e.d === 1 && e.n >= 0 ? `${e}` : `(${e})`);
function powers(t) {
  let m = new RegExp(`^${N} (?:اس|قوه|مرفوع لل?اس|للاس) ${E}(?: (?:يساوي |يكون |يطلع )*(?:ك)?(?:عدد |كسر )?(?:عشري|كسر|بالكسور))?$`).exec(t);
  if (m) {
    const b = Q.of(m[1]); const e = expo(m[2], m[3]); const v = power(b, e); if (!v || b.v < 0) return null; // («سالب ٢ أس ٤»: with a bracket or without one is another answer)
    const how = e.d !== 1 ? `الأس ${e} يعني ${{ 2: 'الجذر التربيعي', 3: 'الجذر التكعيبي' }[e.d] || `الجذر رقم ${e.d}`}${e.n === 1 ? '' : `، وبعدين أس ${e.n}`}.` : e.n < 0 ? `الأس السالب يعني واحد على ${b} أس ${-e.n}.` : e.n === 0 ? 'أي عدد غير الصفر أس صفر يساوي واحد.' : '';
    return out('power', v, `${dec(v)}. ${how}`.trim(), [`${b.v < 0 || b.d > 1 ? `(${b})` : b}^${sup(e)}`, e.d !== 1 ? `= (${{ 2: '√', 3: '∛' }[e.d] || `${e.d}√`}${b})^${e.n}` : e.n < 0 ? `= 1/${b}^${-e.n}` : '', `= ${v}`]);
  }
  m = new RegExp(`^${N} اس ${E}((?: (?:في|ضرب|مضروب في|علي|تقسيم|قسمه|مقسوم علي) ${N} اس ${E})+)(?: (?:بابسط صوره|كقوه وحده|بنفس الاساس))?$`).exec(t);
  if (m) {
    const b = Q.of(m[1]); let e = expo(m[2], m[3]); const said = [`${b}^${sup(e)}`]; let last = '';
    for (const s of m[4].matchAll(new RegExp(` (في|ضرب|مضروب في|علي|تقسيم|قسمه|مقسوم علي) ${N} اس ${E}`, 'g'))) { if (`${Q.of(s[2])}` !== `${b}`) return null; const k = expo(s[3], s[4]); const times = /في|ضرب/.test(s[1]); e = times ? e.add(k) : e.sub(k); said.push(times ? '×' : '÷', `${b}^${sup(k)}`); last = last && last !== String(times) ? 'both' : String(times); }
    const v = power(b, e); const one = `${b} أس ${e}`;
    return out('power', v || `${b}^${e}`, `${one}${v && Math.abs(v.v) < 1e7 && v.d < 1e5 && e.n !== 1 ? `، يعني ${v}` : ''}. ${last === 'true' ? 'نفس الأساس، فجمعنا الأسس.' : last === 'false' ? 'نفس الأساس، فطرحنا الأسس.' : 'نفس الأساس: في الضرب نجمع الأسس وفي القسمة نطرحها.'}`, [said.join(' '), `= ${b}^${sup(e)}`, v && Math.abs(v.v) < 1e7 ? `= ${v}` : '']);
  }
  m = new RegExp(`^(?:قوس )?${N} اس ${E}(?: (?:الكل|كله|كلها|القوس))? اس ${E}$`).exec(t);
  if (m) { const b = Q.of(m[1]); const x = expo(m[2], m[3]); const y = expo(m[4], m[5]); const e = x.mul(y); const v = power(b, e); return out('power', v || `${b}^${e}`, `${b} أس ${e}${v && Math.abs(v.v) < 1e7 ? `، يعني ${v}` : ''}. قوة القوة نضرب فيها الأسس.`, [`(${b}^${sup(x)})^${sup(y)}`, `= ${b}^${sup(e)}`, v && Math.abs(v.v) < 1e7 ? `= ${v}` : '']); }
  return null;
}

// ---------------------------------------------------------------- roots

/** k√n with nothing left to take out of the root. */
function surd(k, n) { let a = k; let b = n; for (let i = Math.floor(Math.sqrt(b)); i > 1; i -= 1) if (b % (i * i) === 0) { a *= i; b /= i * i; } return { k: a, n: b }; }
const surdText = ({ k, n }) => (n === 1 ? `${k}` : `${k === 1 ? '' : k === -1 ? '-' : k}√${n}`);
const surdSay = ({ k, n }) => (n === 1 ? `${k}` : `${k === 1 ? '' : k === -1 ? 'سالب ' : `${k} `}جذر ${n}`);
const R = '(?:(\\d+) )?(?:ال)?جذر (\\d+)';
function roots(t) {
  const read = (k, n) => surd(Number(k || 1), Number(n));
  let m = new RegExp(`^(?:بسط|بسطوا|تبسيط|ابسط صوره ل)? ?${R}(?: (?:في |ب|الي )?ابسط صوره)?$`).exec(t);
  if (m && /بسط/.test(t)) { const s = read(m[1], m[2]); const said = `${m[1] || ''}√${m[2]}`; if (`${surdText(s)}` === said) return out('root', said, `جذر ${m[2]} ما يتبسط أكثر، ما فيه مربع كامل يقسمه.`, [said]); const sq = Number(m[2]) / s.n; return out('root', surdText(s), s.n === 1 ? `${s.k}، لأن ${m[2]} مربع كامل.` : `${surdSay(s)}. طلعنا ${sq} من تحت الجذر، لأنه مربع كامل.`, [`${m[1] || ''}√${m[2]}`, s.n === 1 ? '' : `= ${m[1] ? `${m[1]} × ` : ''}√${sq} × √${s.n}`, `= ${surdText(s)}`]); }
  m = new RegExp(`^(?:(اجمع|مجموع|جمع|اطرح|ناتج جمع) )?${R} (و|زايد|ناقص|مع|من) ?${R}(?: (?:في |ب)?ابسط صوره)?$`).exec(t);
  if (m && (m[4] === 'زايد' || m[4] === 'ناقص' || m[1])) {
    const less = m[4] === 'ناقص' || m[1] === 'اطرح'; let a = read(m[2], m[3]); let b = read(m[5], m[6]); if (m[1] === 'اطرح' && m[4] === 'من') [a, b] = [b, a]; else if (m[1] === 'اطرح' && m[4] !== 'ناقص') return null;
    const first = `${surdText(a)} ${less ? '-' : '+'} ${surdText(b)}`; const names = `${surdSay(a)} ${less ? 'ناقص' : 'زائد'} ${surdSay(b)}`;
    if (a.n !== b.n) return out('root', first, `${names}، وما ينجمعون أكثر لأن اللي تحت الجذر مختلف.`, [first]);
    const v = { k: less ? a.k - b.k : a.k + b.k, n: a.n }; return out('root', v.k ? surdText(v) : '0', v.k ? `${surdSay(v)}. بعد التبسيط صاروا ${names}.` : 'صفر، لأنهم متساويين.', [`${m[2] || ''}√${m[3]} ${less ? 'و' : '+'} ${m[5] || ''}√${m[6]}`.replace(' و ', ' , '), `= ${first}`, `= ${v.k ? surdText(v) : 0}`]);
  }
  m = new RegExp(`^(?:(?:اضرب|ضرب|حاصل ضرب) )?${R} (?:في|ضرب) ${R}$`).exec(t);
  if (m) { const k = Number(m[1] || 1) * Number(m[3] || 1); const n = Number(m[2]) * Number(m[4]); const s = surd(k, n); return out('root', surdText(s), `${surdSay(s)}. نضرب اللي تحت الجذرين: ${n}${s.n === 1 ? '، وهو مربع كامل' : ''}.`, [`${m[1] || ''}√${m[2]} × ${m[3] || ''}√${m[4]}`, `= ${k === 1 ? '' : k}√${n}`, `= ${surdText(s)}`]); }
  m = new RegExp(`^(?:(?:اقسم|قسمه) )?${R} (?:علي|تقسيم) ${R}$`).exec(t);
  if (m && Number(m[4])) { const v = new Q(Number(m[1] || 1) ** 2 * Number(m[2]), Number(m[3] || 1) ** 2 * Number(m[4])); const r = root(v); if (!r.exact) return null; return out('root', r.t, `${r.t}. القسمة تحت جذر واحد تعطي ${v}.`, [`√(${v})`, `= ${r.t}`]); }
  m = new RegExp(`^(?:(?:انطق|انطقوا|انطاق) (?:ال)?مقام(?: (?:في|حال|ل|لل))?(?: (?:ال)?(?:كسر|عدد))? )?(\\d+) علي ${R}(?: (?:بدون جذر في (?:ال)?مقام|بمقام نسبي|انطق (?:ال)?مقام))?$`).exec(t);
  if (m && /مقام/.test(t)) { const n = Number(m[3]); const f = new Q(Number(m[1]), Number(m[2] || 1) * n); const s = surd(1, n); const v = f.mul(q(s.k)); const top = v.n === 1 && s.n !== 1 ? '' : v.n; const text = s.n === 1 ? `${v}` : `${top}√${s.n}${v.d === 1 ? '' : `/${v.d}`}`; return out('root', text, `${s.n === 1 ? `${v}` : `${v.n === 1 ? '' : `${v.n} `}جذر ${s.n}${v.d === 1 ? '' : ` على ${v.d}`}`}. ضربنا فوق وتحت في جذر ${n}.`, [`${m[1]}/(${m[2] || ''}√${n}) × √${n}/√${n}`, `= ${m[1]}√${n}/${Number(m[2] || 1) * n}`, `= ${text}`]); }
  return null;
}

// ---------------------------------------------------------------- the scientific form

/** A number as a string of digits and where its point is: 0.00045 → ['45', -4] (4.5 × 10^-4). */
function sci(s) {
  const neg = s.startsWith('-'); const [a, b = ''] = s.replace('-', '').split('.'); const all = `${a}${b}`; const lead = /^0*/.exec(all)[0].length; const digits = all.slice(lead).replace(/0+$/, ''); if (!digits) return null;
  return { m: `${neg ? '-' : ''}${digits[0]}${digits.length > 1 ? `.${digits.slice(1)}` : ''}`, e: a.length - 1 - lead };
}
/** …and back, whole. */
function plainOf(m, e) {
  const neg = m.startsWith('-') ? '-' : ''; const [a, b = ''] = m.replace('-', '').split('.'); const all = `${a}${b}`; const at = a.length + e;
  const s = at <= 0 ? `0.${'0'.repeat(-at)}${all}` : at >= all.length ? `${all}${'0'.repeat(at - all.length)}` : `${all.slice(0, at)}.${all.slice(at)}`;
  return `${neg}${s.replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')}`;
}
const M = '(-?\\d+(?:\\.\\d+)?) (?:في|ضرب) 10 اس (سالب )?(-?\\d+)'; const FORM = '(?:ال)?(?:صيغه|صوره|طريقه|كتابه) (?:ال)?(?:علميه|قياسيه)';
function scientific(t) {
  const sayIt = (x) => `${x.m} في عشرة أس ${x.e}`; const text = (x) => `${x.m} × 10^${sup(q(x.e))}`; const ten = (neg, e) => (neg ? -Number(e) : Number(e));
  const long = (s) => (/^\d{5,}$/.test(s) ? s.replace(/\B(?=(\d{3})+$)/g, ' ') : s);
  let m = new RegExp(`^(?:(?:حول|حولوا|اكتب|كتابه|عبر عن|كيف (?:نكتب|اكتب|نحول)) )?(?:(?:ال)?عدد )?(-?\\d+(?:\\.\\d+)?)( الف| مليون| مليار)? (?:الي |في |ب|لل?|بال)?${FORM}$`).exec(t);
  if (m) { const up = { ' الف': 3, ' مليون': 6, ' مليار': 9 }[m[2]] || 0; const x = sci(m[1]); if (!x) return null; x.e += up; return out('scientific', text(x), `${sayIt(x)}. ${x.e === 0 ? 'الفاصلة في مكانها.' : `حركنا الفاصلة ${Math.abs(x.e)} ${Math.abs(x.e) > 2 && Math.abs(x.e) < 11 ? 'خانات' : 'خانة'}${x.e < 0 ? '، والعدد أصغر من واحد فالأس سالب' : ''}.`}`, [plainOf(x.m, x.e), `= ${text(x)}`]); }
  m = new RegExp(`^(?:(?:حول|حولوا|اكتب) )?${M} (?:الي |ك|ل|ب)?(?:ال)?(?:عدد )?(?:عادي|عاديه|عشري|صوره (?:ال)?عاديه|بدون (?:اسس|قوي|اس)|كامل)$`).exec(t);
  if (m) { const e = ten(m[2], m[3]); if (Math.abs(e) > 15) return null; const v = plainOf(m[1], e); return out('scientific', v, `${long(v)}. حركنا الفاصلة ${Math.abs(e)} ${Math.abs(e) > 2 && Math.abs(e) < 11 ? 'خانات' : 'خانة'} ${e < 0 ? 'لليسار' : 'لليمين'}.`, [`${m[1]} × 10^${sup(q(e))}`, `= ${v}`]); }
  m = new RegExp(`^${M} (في|ضرب|مضروب في|علي|تقسيم|زايد|ناقص) ${M}(?: (?:ب|في )?(?:ال)?${FORM})?$`).exec(t);
  if (m) {
    const a = Q.of(m[1]); const b = Q.of(m[5]); const x = ten(m[2], m[3]); const y = ten(m[6], m[7]); const times = /في|ضرب/.test(m[4]); let v; let e;
    if (times) { v = a.mul(b); e = x + y; } else if (/علي|تقسيم/.test(m[4])) { if (b.zero) return null; v = a.div(b); e = x - y; } else { if (Math.abs(x - y) > 9) return null; e = Math.min(x, y); const A = a.mul(q(10 ** (x - e))); const B = b.mul(q(10 ** (y - e))); v = m[4] === 'زايد' ? A.add(B) : A.sub(B); }
    const s = near(v.v, 6); if (Number(s) !== Math.round(v.v * 1e6) / 1e6 || v.zero) return null; const f = sci(s); f.e += e; const same = Number(f.m) === Number(s);
    return out('scientific', text(f), `${sayIt(f)}. ${times ? `ضربنا العددين وجمعنا الأسس${same ? '' : `، وطلع ${s} فعدلنا الفاصلة`}` : /علي|تقسيم/.test(m[4]) ? `قسمنا العددين وطرحنا الأسس${same ? '' : `، وطلع ${s} فعدلنا الفاصلة`}` : 'وحدنا الأسس أول'}.`, [`${m[1]} × 10^${sup(q(x))} ${times ? '×' : { علي: '÷', تقسيم: '÷', زايد: '+', ناقص: '-' }[m[4]]} ${m[5]} × 10^${sup(q(y))}`, `= ${s} × 10^${sup(q(e))}`, same ? '' : `= ${text(f)}`]);
  }
  return null;
}

// ---------------------------------------------------------------- sets, factors, primes

const primesOf = (n) => { const f = []; let x = n; for (let p = 2; p * p <= x; p += 1) while (x % p === 0) { f.push(p); x /= p; } if (x > 1) f.push(x); return f; };
const LIST = '((?:-?\\d+(?: و ?| (?=-?\\d)|$|(?= )))+)';
function sets(t) {
  const m = new RegExp(`^(?:(?:ال)?مجموعه )?(\\S{1,3}) (?:فيها|تساوي|يساوي|عناصرها|هي|=) (?:(?:ال)?عناصر )?${LIST} ?و? ?(?:(?:ال)?مجموعه )?(\\S{1,3}) (?:فيها|تساوي|يساوي|عناصرها|هي|=) (?:(?:ال)?عناصر )?${LIST} ?(.+)$`).exec(t);
  if (m) {
    const of = (s) => [...new Set([...s.matchAll(/-?\d+/g)].map((x) => Number(x[0])))]; const a = of(m[2]); const b = of(m[4]); const ask = m[5].trim();
    const w = /^(?:(?:عدد )?(عنصر|عناصر) (?:في |فيه )?)?(?:(?:هو|ايش|عناصر) )*(?:ال)?(اتحاد|تقاطع)(?:هم|هن|ها)?(?: (?:بينهم|بينهن|المجموعتين|مجموعتين))?$/.exec(ask); if (!w || a.length < 1 || b.length < 1) return null;
    const v = w[2] === 'اتحاد' ? [...new Set([...a, ...b])] : a.filter((x) => b.includes(x)); v.sort((x, y) => x - y); const many = Boolean(w[1]) && !/^عناصر/.test(ask); const name = w[2] === 'اتحاد' ? 'الاتحاد' : 'التقاطع';
    const list = v.length ? v.join('، ') : 'المجموعة الخالية';
    return out('set', many ? v.length : v.length ? `{${v.join(', ')}}` : '{}', many ? `${v.length}. ${name}: ${list}${w[2] === 'اتحاد' && v.length < a.length + b.length ? '، والمشترك نعده مرة وحدة' : ''}.` : `${name}: ${list}.`, [`A = {${a.join(', ')}}`, `B = {${b.join(', ')}}`, `A ${w[2] === 'اتحاد' ? '∪' : '∩'} B = ${v.length ? `{${v.join(', ')}}` : '{}'}`]);
  }
  // «في الصف ٣٠ طالب ١٨ يلعبوا كورة و ١٥ يسبحوا و ٧ يسووا الاثنين كم واحد ما يسوي ولا شي»
  const c = /^(?:(?:ال|في ال|من )?\S+ )?(?:فيه |فيها |عندنا )?(\d+) (?:طالب|طالبه|شخص|نفر|موظف|لاعب|واحد)\S* (?:منهم )?(\d+) (?:منهم )?(?:[^\d]{2,25}?) و ?(\d+) (?:منهم )?(?:[^\d]{2,25}?) و ?(\d+) (?:منهم )?(?:[^\d]{0,20}?)(?:ال)?(?:اثنين|ثنتين|لعبتين|كلهن|كليهما|هذا وهذا)(?: مع بعض)? (.+)$/.exec(t);
  if (c) {
    const [n, a, b, both] = c.slice(1, 5).map(Number); if (both > Math.min(a, b) || a + b - both > n) return null; const some = a + b - both;
    if (/^(?:(?:واحد|1|طالب|شخص|نفر|عدد \S+) )?(?:اللي )?(?:ما|لا) (?:\S+ ){0,3}(?:ولا (?:شي|وحده|واحد\S*|1|لعبه)|شي|اي شي|ابدا|لا هذا ولا هذا)$/.test(c[5])) return out('set', n - some, `${n - some}. اللي يسوون شي على الأقل ${a} زائد ${b} ناقص ${both}، يعني ${some}.`, [`${a} + ${b} - ${both} = ${some}`, `${n} - ${some} = ${n - some}`]);
    if (/^(?:(?:واحد|طالب|شخص) )?(?:\S+ ){0,2}(?:علي الاقل|(?:واحد|1) منهم|(?:وحده|1) منهن)(?: \S+){0,2}$/.test(c[5])) return out('set', some, `${some}: ${a} زائد ${b} ناقص ${both}، لأن المشتركين نعدهم مرة وحدة.`, [`${a} + ${b} - ${both}`, `= ${some}`]);
  }
  return null;
}
function factors(t) {
  let m = /^(?:ال)?(قاسم|عامل|مضاعف|ق م ا|م م ا) ?(?:(?:ال)?مشترك)? ?(?:(?:ال)?(?:اكبر|اعلي|اصغر|ادني))? ?(?:بين |ل |لل ?|حال |لعدد |للعددين |للاعداد |ل)?(\d+) و ?(\d+)(?: و ?(\d+))?$/.exec(t);
  if (m) {
    const n = [m[2], m[3], m[4]].filter(Boolean).map(Number); if (n.some((x) => x < 1 || x > 1e6)) return null; const less = /مضاعف|م م/.test(m[1]); const v = n.reduce(less ? lcm : gcd); const tree = (x) => `${x} = ${primesOf(x).join(' × ') || 1}`;
    return out('factor', v, less ? `${v}، أصغر عدد يقبل القسمة عليهم كلهم.` : v === 1 ? 'واحد بس، ما بينهم عامل مشترك غيره.' : `${v}، أكبر عدد يقسمهم كلهم.`, [...n.map(tree), `= ${v}`]);
  }
  m = /^(?:(?:حلل|حللوا|فكك|تحليل|اكتب) )(?:(?:ال)?عدد )?(\d+) (?:الي |ل|لل|ك?(?:حاصل )?ضرب )?(?:ال)?(?:عوامله|عوامل)(?: (?:ال)?اوليه)?$/.exec(t);
  if (m) { const n = Number(m[1]); if (n < 2 || n > 1e6) return null; const f = primesOf(n); if (f.length === 1) return out('factor', n, `${n} عدد أولي، ما يتحلل.`, [`${n}`]); const by = [...new Set(f)].map((p) => [p, f.filter((x) => x === p).length]); const text = by.map(([p, k]) => (k > 1 ? `${p}^${k}` : `${p}`)).join(' × '); return out('factor', text, `${f.join(' في ')}.`, [`${n} = ${f.join(' × ')}`, `= ${text}`]); }
  m = /^(?:هل )?(?:ال)?(?:عدد )?(\d+) (?:هل )?(?:هو )?(?:عدد )?اولي(?: (?:ولا لا|ولا|او لا|ولا غير اولي))?$/.exec(t);
  if (m) { const n = Number(m[1]); if (n > 1e6) return null; const f = primesOf(n); const yes = n > 1 && f.length === 1; return out('factor', yes ? 'نعم' : 'لا', yes ? `هيه، ${n} أولي: ما يقبل القسمة إلا على نفسه وعلى واحد.` : n < 2 ? 'لا، أول عدد أولي هو 2.' : `لا، لأنه يساوي ${f[0]} في ${n / f[0]}.`, [yes ? `${n}` : n < 2 ? '2, 3, 5, 7, 11' : `${n} = ${f[0]} × ${n / f[0]}`]); }
  return null;
}

// ---------------------------------------------------------------- percent, ratio, chance

const PC = '(?:بالميه|في الميه|بالمئه|في المئه|%)';
function percent(t) {
  let m = new RegExp(`^(?:(?:ال)?نسبه(?: (?:ال)?ميويه)? )(?:ل)?${N} (?:من|الي) ${N}$|^${N} من ${N} (?:نسبه(?: ميويه)?|${PC})$`).exec(t);
  if (m) { const a = Q.of(m[1] || m[3]); const b = Q.of(m[2] || m[4]); if (b.v <= 0) return null; const v = a.div(b).mul(q(100)); return out('percent', `${near(v.v)}%`, `${Number.isInteger(v.v * 100) ? '' : 'تقريباً '}${near(v.v)} بالمية: نقسم ${a} على ${b} ونضرب في مية.`, [`${a}/${b} × 100`, `= ${near(v.v)}%`]); }
  m = new RegExp(`^(?:\\S+ ){0,3}?(زاد|ارتفع|طلع|كبر|نقص|نزل|انخفض|قل|صغر|تغير)ت? (?:(?:ال)?سعر\\S* |(?:ال)?عدد\\S* )?من ${N}${RIYAL} (?:الي|ل|لين|حتي) ?${N}${RIYAL} (?:(?:ايش|كم) )?(?:ال)?نسبه(?: (?:ال)?(?:ميويه|زياده|نقص|نقصان|تغير|خصم|التخفيض|ميويه للزياده|ميويه للتغير))*$`).exec(t);
  if (m) { const a = Q.of(m[2]); const b = Q.of(m[3]); if (a.v <= 0 || b.v < 0 || a.v === b.v) return null; const v = b.sub(a).div(a).mul(q(100)); const up = v.v > 0; return out('percent', `${near(Math.abs(v.v))}%`, `${up ? 'زيادة' : 'نقص'} ${near(Math.abs(v.v))} بالمية: الفرق ${near(Math.abs(b.v - a.v))} على الأصل ${a}.`, [`(${b} - ${a})/${a} × 100`, `= ${near(v.v)}%`]); }
  // «تلفون صار ٢٤٠ ريال بعد خصم ٢٠ بالمية كم كان سعره»
  m = new RegExp(`^(?:\\S+ ){0,3}?(?:صار|اصبح|سعره|سعرها|سعر) (?:سعره |سعرها )?${N}${RIYAL} بعد (?:ال)?(خصم|تخفيض|زياده|ضريبه)(?: نسبته| ب)? ?${N} ${PC} (?:ايش )?(?:كان |كانت |السعر|سعره|سعرها|الاصلي|الاصل|قبل|الخصم| )+$`).exec(t);
  if (m && /(?:كان|اصلي|اصل|قبل)/.test(t)) { const up = /زياده|ضريبه/.test(m[2]); const k = up ? q(100).add(Q.of(m[3])) : q(100).sub(Q.of(m[3])); if (k.v <= 0) return null; const v = Q.of(m[1]).mul(q(100)).div(k); return out('percent', near(v.v), `كان ${near(v.v)}. السعر الجديد ${near(k.v)} بالمية من الأصلي، فنقسم عليها.`, [`x × ${near(k.v / 100, 4)} = ${m[1]}`, `x = ${m[1]} ÷ ${near(k.v / 100, 4)}`, `x = ${near(v.v)}`]); }
  m = new RegExp(`^(?:(?:استثمرنا|حطينا|اودعنا|مبلغ|قرض) )?${N}${RIYAL} (?:ب|في )?(?:ال)?(?:فايده|ربح|نسبه)? ?(بسيط\\S*|مركب\\S*)? ?(?:ب|نسبته |نسبتها )?${N} ${PC}( سنويا| في السنه)? (?:لمده|مده|خلال|بعد|في) (?:(\\d+) (?:سنوات|سنين|سنه)|(سنتين)|(سنه))(?: (?:ب|في )?(?:ال)?(?:فايده|ربح)?(?: ?(?:ال)?(بسيط\\S*|مركب\\S*))?)?(?: (?:يصير|تصير|يطلع|المبلغ|كله|ال?ربح|ال?فايده))*$`).exec(t);
  if (m && (m[2] || m[8])) { const kind = m[2] || m[8]; const p = Q.of(m[1]); const r = Q.of(m[3]).div(q(100)); const n = Number(m[5] || (m[6] ? 2 : 1)); if (n > 30 || p.v <= 0) return null; if (/بسيط/.test(kind)) { const i = p.mul(r).mul(q(n)); return out('percent', near(p.add(i).v), `الربح ${near(i.v)}، والمبلغ كله ${near(p.add(i).v)}.`, ['I = P × r × n', `I = ${p} × ${r} × ${n} = ${near(i.v)}`, `${p} + ${near(i.v)} = ${near(p.add(i).v)}`]); } const v = p.v * (1 + r.v) ** n; return out('percent', near(v), `يصير ${Number.isInteger(Math.round(v * 1e6) / 1e4) ? '' : 'تقريباً '}${near(v)}. كل سنة نضرب في ${near(1 + r.v, 4)}.`, ['A = P(1 + r)^n', `A = ${p} × ${near(1 + r.v, 4)}^${n}`, `= ${near(v)}`]); }
  return null;
}
function shares(t) {
  let m = new RegExp(`^(?:(?:قسم|وزع|قسموا|وزعوا|نقسم|نوزع|تقسيم) )?${N}${RIYAL} (?:بين اثنين |علي اثنين |بينهم )?(?:ب|علي )?(?:ال)?نسبه ${N} ?(?:الي|ل|:|لي) ?${N}$`).exec(t);
  if (m) { const T = Q.of(m[1]); const a = Q.of(m[2]); const b = Q.of(m[3]); if (a.v <= 0 || b.v <= 0 || T.v <= 0) return null; const one = T.div(a.add(b)); const [x, y] = [one.mul(a), one.mul(b)]; return out('ratio', `${x} : ${y}`, `${dec(x)} و ${dec(y)}. كل حصة ${dec(one)}، لأن الحصص ${a.add(b)}.`, [`${a} + ${b} = ${a.add(b)}`, `${T} ÷ ${a.add(b)} = ${one}`, `${x} , ${y}`]); }
  m = new RegExp(`^${N} (\\S{3,}) (?:ب ?|سعرها |سعرهم |ثمنها |تكلف |بسعر |يكلفوا )?${N}${RIYAL} (?:سعر |ثمن |تكلف |و |ب ?|بكم )?${N} (\\S{3,})(?: بكم)?$`).exec(t);
  if (m && m[2].replace(/^ال/, '').slice(0, 3) === m[5].replace(/^ال/, '').slice(0, 3) && /ريال|سعر|ثمن|تكلف|بكم| ب ?\d/.test(t)) { const [a, b, c] = [m[1], m[3], m[4]].map(Q.of); if (a.v <= 0) return null; const one = b.div(a); const v = one.mul(c); return out('ratio', v, `${dec(v)}. الواحد ${dec(one)}، نضربه في ${c}.`, [`${b} ÷ ${a} = ${one}`, `${one} × ${c} = ${v}`]); }
  return null;
}
const COLOUR = { حمر: 'حمر', احمر: 'حمر', حمرا: 'حمر', حمراء: 'حمر', حمره: 'حمر', زرق: 'زرق', ازرق: 'زرق', زرقا: 'زرق', زرقاء: 'زرق', زرقه: 'زرق', خضر: 'خضر', اخضر: 'خضر', خضرا: 'خضر', خضراء: 'خضر', خضره: 'خضر', صفر: 'صفر_', اصفر: 'صفر_', صفرا: 'صفر_', صفراء: 'صفر_', بيض: 'بيض', ابيض: 'بيض', بيضا: 'بيض', بيضاء: 'بيض', سود: 'سود', اسود: 'سود', سودا: 'سود', سوداء: 'سود' };
const chanceOf = (good, all, why, lines) => { const v = new Q(good, all); return out('chance', v, `${`${v}` === '1/2' ? 'نص' : v.zero ? 'صفر، مستحيل' : v.v === 1 ? 'واحد، يعني أكيد' : `${v.n} على ${v.d}`}. ${why}`, [...lines, `P = ${good}/${all}`, `${good}/${all}` === `${v}` ? '' : `= ${v}`]); };
function chance(t) {
  if (!/احتمال|فرصه/.test(t)) return null;
  // «احتمال المطر ٠٫٣ كم احتمال ما تمطر»
  const not = new RegExp(`^(?:(?:ال)?احتمال) (?:ان )?(?:(?:ال|ي|ت)?\\S+ ){1,3}?(?:يساوي |هو )?${N}( ${PC})? (?:و )?(?:كم )?(?:(?:ال)?احتمال) (?:ان |انه |انها )?(?:ما|لا|عدم) \\S+(?: \\S+)?$`).exec(t);
  if (not) { const all = not[2] ? 100 : 1; const p = Q.of(not[1]); if (p.v < 0 || p.v > all) return null; const v = q(all).sub(p); const show = not[2] ? `${near(v.v)} بالمية` : /\./.test(not[1]) ? near(v.v, 4) : `${v}`; return out('chance', not[2] ? `${near(v.v)}%` : /\./.test(not[1]) ? near(v.v, 4) : v, `${show}، لأن الاحتمالين مجموعهم ${all === 100 ? 'مية بالمية' : 'واحد'}.`, [`${all} - ${not[1]}`, `= ${not[2] ? `${near(v.v)}%` : /\./.test(not[1]) ? near(v.v, 4) : v}`]); }
  const s = t.replace(/(?:^| )(?:(?:رمينا|نرمي|ارمي|رمي|عند رمي|لما نرمي|يوم نرمي|في|من|علي) )?(?:ال)?(?:حجر )?(?:ال)?(?:نرد|زهر)(?: (?:مره|مره وحده|مره واحده|منتظم|عادي))?(?= |$)/, ' § ');
  if (s !== t) {
    const w = s.replace(/§/, ' ').replace(/\s+/g, ' ').trim(); const m = /^(?:ال)?(?:احتمال|فرصه)(?: (?:ان|انه|انا|نحصل علي|يطلع|تطلع|يطلع لنا|ظهور|يكون|طلوع|نجيب|الحصول علي|العدد|الرقم|لنا|عدد|رقم))* (?:(?:عدد|رقم) )?(زوجي|فردي|اولي|(?:اكبر من|اقل من|اصغر من) \d|\d(?: او \d)?)(?: (?:في|علي|لما|يوم))?$/.exec(w); if (!m) return null;
    const all = [1, 2, 3, 4, 5, 6]; const x = m[1]; const n = Number(/\d/.exec(x)?.[0]); const good = all.filter((i) => (x === 'زوجي' ? i % 2 === 0 : x === 'فردي' ? i % 2 : x === 'اولي' ? [2, 3, 5].includes(i) : /اكبر/.test(x) ? i > n : /اقل|اصغر/.test(x) ? i < n : x.split(' او ').map(Number).includes(i)));
    return chanceOf(good.length, 6, good.length ? `المطلوب ${good.join('، ')} من ستة.` : 'ما فيه ولا رقم كذا في النرد.', ['{1, 2, 3, 4, 5, 6}', good.length ? `{${good.join(', ')}}` : '']);
  }
  const m = /^(?:(?:ال)?(?:كيس|صندوق|علبه|شنطه|سله|جره)) (?:فيه|فيها) (.+?) (?:سحبنا|نسحب|اسحب|اخذنا|ناخذ|طلعنا)?(?: ?(?:كره|كوره|حبه|وحده|واحده|بطاقه|منه|منها|عشوايي|عشوايا|بدون ما نشوف))* ?(?:و )?(?:ال)?(?:احتمال|فرصه)(?: (?:ان|انها|انه|نسحب|يسحب|اسحب|اخذ|ناخذ|تطلع|يطلع|تكون|يكون|نطلع|لنا|سحب|كره|كوره|حبه))* (?:(ما|مب|مو|ليست) (?:تكون |تطلع )?)?(\S+)$/.exec(t); if (!m) return null;
  const parts = [...m[1].matchAll(/(?:^| )(?:و ?)?(\d+)(?: (?:كور|كرات|كره|حبات|حبه|بطاقات|اقلام|قلم))? (\S+)(?= |$)/g)].map((x) => [Number(x[1]), COLOUR[x[2]]]); if (parts.length < 2 || parts.some((x) => !x[1]) || m[1].replace(/(?:^| )(?:و ?)?\d+(?: (?:كور|كرات|كره|حبات|حبه|بطاقات|اقلام|قلم))? \S+(?= |$)/g, '').trim()) return null;
  const want = COLOUR[m[3].replace(/^ال/, '')]; const all = parts.reduce((a, x) => a + x[0], 0); const have = parts.filter((x) => x[1] === want).reduce((a, x) => a + x[0], 0); if (!want || !have || !all) return null; const good = m[2] ? all - have : have;
  return chanceOf(good, all, `${good} من ${all} في الكيس.`, [`${parts.map((x) => x[0]).join(' + ')} = ${all}`]);
}

// ---------------------------------------------------------------- a fraction, a decimal, an angle's partner, a density

const SHAPE = { خماسي: 5, سداسي: 6, سباعي: 7, ثماني: 8, تساعي: 9, عشاري: 10 };
function small1(t) {
  let m = /^(?:حول )?(?:ال)?(?:كسر )?(\d+)\/(\d+) (?:الي |ل|ك|ب)?(?:(?:ال)?(?:عدد|كسر) )?(?:ال)?(عشري|نسبه ميويه|نسبه|بالميه)$/.exec(t);
  if (m && Number(m[2])) { const v = new Q(Number(m[1]), Number(m[2])); if (m[3] === 'عشري') return out('fraction', near(v.v, 4), `${Number.isInteger(Math.round(v.v * 1e9) / 1e5) ? '' : 'تقريباً '}${near(v.v, 4)}: نقسم البسط على المقام.`, [`${m[1]} ÷ ${m[2]}`, `= ${near(v.v, 4)}`]); return out('fraction', `${near(v.v * 100)}%`, `${near(v.v * 100)} بالمية.`, [`${m[1]}/${m[2]} × 100`, `= ${near(v.v * 100)}%`]); }
  m = /^(?:حول |اكتب )?(?:ال)?(?:عدد )?(?:ال)?(?:عشري )?(\d*\.\d+) (?:الي |ل|ك|ب|لل)?(?:ال)?(?:كسر|كسر اعتيادي|كسر عادي|صوره كسر|بسط ومقام)$/.exec(t);
  if (m && m[1].length < 8) { const v = Q.of(m[1]); return out('fraction', v, `${v.n} على ${v.d}.`, [`${m[1]} = ${Math.round(v.v * 10 ** m[1].split('.')[1].length)}/${10 ** m[1].split('.')[1].length}`, `= ${v}`]); }
  m = /^(?:قياس )?(?:ال)?زاويه (?:ال)?(مكمله|متممه) (?:لل? ?|حال )?(?:ال)?(?:زاويه )?(?:اللي )?(?:قياسها )?(\d+)(?: درجه)?$/.exec(t);
  if (m) { const all = m[1] === 'مكمله' ? 180 : 90; const v = all - Number(m[2]); return v <= 0 ? null : out('angle', v, `${v} درجة، لأن مجموعهم ${all}.`, [`${all} - ${m[2]}`, `= ${v}`]); }
  m = /^(?:قياس )?(?:ال)?زاويه (?:ال)?(داخليه|خارجيه) (?:في|ل|لل|حال)? ?(?:ال)?(?:مضلع |شكل )?(?:ال)?(خماسي|سداسي|سباعي|ثماني|تساعي|عشاري) (?:ال)?منتظم$/.exec(t);
  if (m) { const n = SHAPE[m[2]]; const o = q(360).div(q(n)); const v = m[1] === 'داخليه' ? q(180).sub(o) : o; return out('angle', v, `${whole(v) ? '' : 'تقريباً '}${near(v.v)} درجة${m[1] === 'داخليه' ? `: الخارجية ${near(o.v)}، ومعها الداخلية تكمل 180` : `: 360 على ${n}`}.`, [`360 ÷ ${n} = ${near(o.v)}`, m[1] === 'داخليه' ? `180 - ${near(o.v)} = ${near(v.v)}` : '']); }
  m = new RegExp(`^(?:(?:ال)?\\S+ )?كتلت[هه]?ا? ${N}(?: (?:جرام|غرام|كيلو|كيلوجرام))? و ?حجم[هه]?ا? ${N}(?: (?:سم|متر|لتر)(?: (?:مكعب|تكعيب))?)? (?:ال)?كثافت?[هه]?ا?$`).exec(t);
  if (m) { const v = Q.of(m[1]).div(Q.of(m[2])); return v.v > 0 ? out('density', v, `الكثافة ${dec(v)}: الكتلة على الحجم.`, ['d = m/V', `d = ${m[1]}/${m[2]}`, `= ${v}`]) : null; }
  return null;
}

// ---------------------------------------------------------------- a point moved, a polygon by its angles, a total from a mean

const signed = (neg, n) => (neg ? q(0).sub(Q.of(n)) : Q.of(n));
const P = '(سالب )?(-?\\d+(?:\\.\\d+)?) و ?(سالب )?(-?\\d+(?:\\.\\d+)?)';
function moved(t) {
  const m = new RegExp(`^(?:(?:ال)?(?:صوره|صورت) )?(?:ال)?نقطه ${P} (?:لما (?:ن|ت)|اذا |بعد |ب|ل|تحت |ن|ت)?(?:ال)?(انعكاس|انعكست|نعكسها|نعكس|عكس|انعكاسها|دوران|دورانها|درناها|ندورها|انسحاب|ازاحه)(?:ها)? ?(.+)$`).exec(t); if (!m) return null;
  const x = signed(m[1], m[2]); const y = signed(m[3], m[4]); const how = m[5]; const rest = m[6].trim(); let r = null; let why = '';
  const no = (k) => q(0).sub(k);
  if (/عكس|انعكا/.test(how)) {
    const about = /^(?:علي|حول|في|عن) (?:ال)?(?:محور (?:ال)?)?(سينات|صادات|س|ص|نقطه (?:ال)?اصل|مستقيم ص يساوي س)$/.exec(rest)?.[1]; if (!about) return null;
    if (/^س/.test(about)) [r, why] = [[x, no(y)], 'على محور السينات ص بس تغير إشارتها']; else if (/^ص/.test(about)) [r, why] = [[no(x), y], 'على محور الصادات س بس تغير إشارتها']; else if (/اصل/.test(about)) [r, why] = [[no(x), no(y)], 'حول الأصل الاثنين يغيروا إشارتهم']; else [r, why] = [[y, x], 'نبدل س وص'];
  } else if (/دور|درنا/.test(how)) {
    const d = /^(?:ب ?)?(?:زاويه )?(90|180|270)(?: درجه)?(?: (عكس|مع|باتجاه|ضد) (?:ال)?(?:عقارب )?(?:ال)?ساعه)?(?: (?:حول|عن) (?:نقطه )?(?:ال)?(?:نقطه (?:ال)?)?(?:ال)?اصل)?$/.exec(rest); if (!d || (d[1] !== '180' && !d[2])) return null;
    const anti = /عكس|ضد/.test(d[2] || ''); const turn = d[1] === '180' ? 2 : (d[1] === '90') === anti ? 1 : 3; r = turn === 2 ? [no(x), no(y)] : turn === 1 ? [no(y), x] : [y, no(x)]; why = turn === 2 ? 'نص لفة تغير الإشارتين' : `ربع لفة ${turn === 1 ? 'عكس' : 'مع'} الساعة تبدل س وص، ${turn === 1 ? 'وإشارة الأول تنعكس' : 'وإشارة الثاني تنعكس'}`;
  } else return null;
  return out('transform', `(${r[0]}, ${r[1]})`, `${r[0]} و ${r[1]}. ${why}.`, [`(${x}, ${y}) → (${r[0]}, ${r[1]})`]);
}
function polygon(t) {
  let m = /^(?:ال)?(?:مضلع|شكل) (?:ال)?منتظم (?:له |عنده |فيه |عدد اضلاعه )?(\d+)(?: (?:ضلع|اضلاع))? (?:قياس )?(?:كل )?(?:ال)?زاوي[هت]\S*(?: (?:ال)?(داخليه|خارجيه))?(?: (?:فيه|منه|له))?$/.exec(t);
  if (m) { const n = Number(m[1]); if (n < 3 || n > 100) return null; const o = q(360).div(q(n)); const v = m[2] === 'خارجيه' ? o : q(180).sub(o); return out('angle', v, `${whole(v) ? '' : 'تقريباً '}${near(v.v)} درجة${m[2] === 'خارجيه' ? `: 360 على ${n}` : `. الخارجية ${near(o.v)}، ومعها تكمل 180`}.`, [`360 ÷ ${n} = ${near(o.v)}`, m[2] === 'خارجيه' ? '' : `180 - ${near(o.v)} = ${near(v.v)}`]); }
  m = /^(?:عدد )?(?:ال)?(?:ضلع|اضلاع)(?: (?:ل|لل|في ?(?:ال)?|(?:ال)?)?)? ?(?:ال)?(?:مضلع|شكل) (?:اللي |الذي )?(?:مجموع زواياه|زواياه مجموعها)(?: (?:ال)?داخليه)? (\d+)(?: درجه)?$/.exec(t);
  if (m) { const v = Number(m[1]) / 180 + 2; return Number.isInteger(v) && v >= 3 ? out('angle', v, `${v} أضلاع: نقسم ${m[1]} على 180 ونزيد 2.`, [`(n - 2) × 180 = ${m[1]}`, `n - 2 = ${v - 2}`, `n = ${v}`]) : null; }
  m = new RegExp(`^(?:ال)?متوسط(?: (?:درجات|اعمار|اطوال))? (\\d+) (?:طلاب|طالب|اعداد|قيم|لاعبين|اشخاص|درجات|عدد) (?:هو |يساوي )?${N}(?: درجه)? (?:ال)?مجموع\\S*(?: \\S+)?$`).exec(t);
  if (m) { const v = Q.of(m[2]).mul(q(Number(m[1]))); return out('data', v, `المجموع ${dec(v)}: المتوسط في عددهم.`, [`${m[2]} × ${m[1]}`, `= ${v}`]); }
  return null;
}
const DEG = Math.PI / 180;
/** The laws of sines and cosines, when each number says what it is. */
function anyTriangle(t) {
  let m = new RegExp(`^(?:(?:ال)?مثلث )?(?:فيه |له )?(?:ال)?ضلعين (?:هم |طولهم )?${N} و ?${N} و ?(?:ال)?زاويه (?:اللي )?بينهم ${N}(?: درجه)? (?:طول )?(?:ال)?ضلع (?:ال)?ثالث$`).exec(t);
  if (m) { const [a, b, d] = [m[1], m[2], m[3]].map(Number); if (!(a > 0 && b > 0 && d > 0 && d < 180)) return null; const c2 = a * a + b * b - 2 * a * b * Math.cos(d * DEG); return out('trig', near(Math.sqrt(c2)), `${Number.isInteger(Math.round(Math.sqrt(c2) * 1e6) / 1e6) ? '' : 'تقريباً '}${near(Math.sqrt(c2))}. استخدمنا قانون جيب التمام، لأن عندنا ضلعين والزاوية بينهم.`, ['c^2 = a^2 + b^2 - 2ab cos C', `c^2 = ${a}^2 + ${b}^2 - 2×${a}×${b} cos ${d}°`, `c^2 = ${near(c2)}`, `c = ${near(Math.sqrt(c2))}`]); }
  m = new RegExp(`^(?:(?:ال)?مثلث (?:فيه )?)?(?:ال)?زاويه ${N}(?: درجه)? (?:و ?)?(?:ال)?(?:ضلع (?:ال)?)?مقابل(?:ها| لها) ${N}(?: \\S{2,3})? و ?(?:ال)?زاويه (?:ثانيه )?${N}(?: درجه)? (?:طول )?(?:ال)?(?:ضلع )?(?:ال)?مقابل(?:ها| لها)$`).exec(t);
  if (m) { const [A, a, B] = [m[1], m[2], m[3]].map(Number); if (!(A > 0 && B > 0 && A + B < 180 && a > 0)) return null; const v = (a * Math.sin(B * DEG)) / Math.sin(A * DEG); return out('trig', near(v), `تقريباً ${near(v)}. استخدمنا قانون الجيب.`, ['a/sin A = b/sin B', `${a}/sin ${A}° = x/sin ${B}°`, `x = ${near(v)}`]); }
  m = new RegExp(`^(?:(?:ال)?مثلث (?:ال)?قايم )?(?:ال)?(?:ضلعين|ضلعي|ضلعيه|اضلاع)(?: (?:ال)?(?:زاويه (?:ال)?)?قايمه)? ${N}(?: \\S{2,3})? و ?${N}(?: \\S{2,3})? (?:طول )?(?:ال)?وتر(?:ه)?$`).exec(t);
  if (m) { const [a, b] = [m[1], m[2]].map(Q.of); if (a.v <= 0 || b.v <= 0) return null; const c2 = a.mul(a).add(b.mul(b)); const r = root(c2); return out('hypotenuse', r.t, r.exact ? `الوتر ${r.t}. جمعنا المربعين وخذينا الجذر.` : `الوتر جذر ${c2}، يعني تقريباً ${r.about}.`, ['c^2 = a^2 + b^2', `c^2 = ${a}^2 + ${b}^2 = ${c2}`, `c = ${r.t}`]); }
  m = new RegExp(`^(?:ال)?مثلثين (?:ال)?متشابهين (?:اضلاع )?(?:ال)?اول ${N} و ?${N} و ?(?:ال)?(?:اضلاع )?(?:ال)?ثاني ${N} و ?س س$`).exec(t);
  if (m) { const [a, b, c] = [m[1], m[2], m[3]].map(Q.of); if (a.v <= 0 || b.v <= 0 || c.v <= 0) return null; const v = c.mul(b).div(a); return out('similar', v, `س تساوي ${dec(v)}. معامل التكبير ${dec(c.div(a))}.`, [`${a}/${c} = ${b}/x`, `x = ${v}`]); }
  return null;
}

// ---------------------------------------------------------------- the areas of flat shapes, a value of an expression, opening brackets

const UN = '(?: (?:متر|امتار|سم|سنتي|سنتيمتر|كيلو|كيلومتر|وحده|وحدات))?';
const FLAT = [
  [`(?:ال)?مثلث قاعدت[هو]?ا? ${N}${UN} و ?ارتفاع[هو]?ا? ${N}${UN} (?:ال)?مساحت?[هو]?ا?`, (b, h) => ['المساحة', b.mul(h).div(q(2)), 'A = b × h ÷ 2', `A = ${b} × ${h} ÷ 2`, 'نص القاعدة في الارتفاع']],
  [`(?:ال)?متوازي (?:ال)?اضلاع قاعدت[هو]?ا? ${N}${UN} و ?ارتفاع[هو]?ا? ${N}${UN} (?:ال)?مساحت?[هو]?ا?`, (b, h) => ['المساحة', b.mul(h), 'A = b × h', `A = ${b} × ${h}`, 'القاعدة في الارتفاع']],
  [`(?:ال)?مستطيل (?:طوله ${N}${UN} و ?عرضه ${N}${UN}|(?:ابعاده )?${N} (?:في|و) ?${N}${UN}) (?:ال)?(مساحت?[هو]?ا?|محيط[هو]?ا?)`, (a, b, c, d, what) => { const [l, w] = a ? [a, b] : [c, d]; return /محيط/.test(what) ? ['المحيط', l.add(w).mul(q(2)), 'P = 2(l + w)', `P = 2 × (${l} + ${w})`, 'ضعف مجموع الطول والعرض'] : ['المساحة', l.mul(w), 'A = l × w', `A = ${l} × ${w}`, 'الطول في العرض']; }],
  [`(?:ال)?مربع (?:طول )?ضلعه ${N}${UN} (?:ال)?(مساحت?[هو]?ا?|محيط[هو]?ا?)`, (a, what) => (/محيط/.test(what) ? ['المحيط', a.mul(q(4)), 'P = 4a', `P = 4 × ${a}`, 'أربع أضلاع متساوية'] : ['المساحة', a.mul(a), 'A = a^2', `A = ${a}^2`, 'الضلع في نفسه'])],
  [`(?:ال)?شبه (?:ال)?منحرف (?:قاعدتيه|قاعدتينه|طول قاعدتيه|ضلعيه المتوازيين) ${N}${UN} و ?${N}${UN} و ?ارتفاعه ${N}${UN} (?:ال)?مساحته?`, (a, b, h) => ['المساحة', a.add(b).mul(h).div(q(2)), 'A = (a + b) × h ÷ 2', `A = (${a} + ${b}) × ${h} ÷ 2`, 'نص مجموع القاعدتين في الارتفاع']],
  [`(?:ال)?معين قطري[هو]?ا? ${N}${UN} و ?${N}${UN} (?:ال)?مساحته?`, (a, b) => ['المساحة', a.mul(b).div(q(2)), 'A = d × e ÷ 2', `A = ${a} × ${b} ÷ 2`, 'نص ضرب القطرين']],
].map(([re, fn]) => [new RegExp(`^${re}$`), fn]);
function flat(t) {
  for (const [re, fn] of FLAT) {
    const m = re.exec(t); if (!m) continue; const x = m.slice(1).map((v) => (v !== undefined && /^-?[\d./]+$/.test(v) ? Q.of(v) : v)); if (x.some((v) => v instanceof Q && v.v <= 0)) return null;
    const [what, v, rule, put, why] = fn(...x); return out('area', v, `${what} ${dec(v)}: ${why}.`, [rule, put, `= ${v}`]);
  }
  return null;
}

/** @param {string} t the sentence in digits, without his name and the words of asking (core/more-sums.js cleans it) @param {string} [apart] the same, with «٥ على ٣» left as words */
export function numberSum(t, apart = t) {
  // («٣ أس ٥ على ٣ أس ٢»: the five and the three are not a fraction)
  const s = (/ اس |جذر/.test(t) ? apart : t).replace(ASK_AT_FRONT, ''); const e = s.replace(ASK_AT_END, '');
  for (const x of new Set([e, s])) { const r = powers(x) || scientific(x) || roots(x) || factors(x) || percent(x) || shares(x) || chance(x) || small1(x) || flat(x) || moved(x) || polygon(x) || anyTriangle(x); if (r) return r; }
  return sets(s) || sets(e) || null;
}
