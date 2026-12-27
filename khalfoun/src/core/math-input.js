// The teacher's maths, as said or written («٢س + ٣ = ١١», «حلل س² − ٩», «2x+y=7، x−y=2»), made into
// the plain form the maths engine reads — and nothing else gets through: only digits, the
// unknowns, a few letters for parameters, operators and a fixed list of functions. This is the
// first of two checks (the solver checks again before it parses).

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const SUPERS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const AR_FUNCS = [['جتا', 'cos'], ['جا', 'sin'], ['ظا', 'tan'], ['جذر', 'sqrt'], ['لو', 'log'], ['لن', 'ln'], ['مطلق', 'abs']];
const AR_LETTERS = { س: 'x', ص: 'y', ع: 'z', أ: 'a', ا: 'a', ب: 'b', ج: 'c', ك: 'k', م: 'm', ن: 'n' };
const FUNCS = ['sqrt', 'sin', 'cos', 'tan', 'log', 'ln', 'abs', 'pi'];
const LETTERS = 'xyzabckmn';

const TOKEN = /\d+ \d+\/\d+|\d+(?:\.\d+)?|[a-z]+|<=|>=|\S/g;
const MIXED = /(?<![\d.]|[\^/] ?)(\d+) (\d+) ?\/ ?(\d+)(?![\d.]| ?[\^/])/g; // «3 1/2»: a whole number with a proper fraction beside it

export const MATH_TASKS = ['solve', 'inequality', 'factor', 'simplify', 'system', 'check', 'evaluate', 'derivative', 'integral'];

/**
 * The commas of a line: «1,500» and «١٬٥٠٠» are thousands, «٢،٥» is a decimal, the one between two equations
 * separates them. Null when it can be read in two ways («١،٥٠٠» is a rial and a half too; «(٢،٥)» is a point).
 */
function readCommas(t) {
  t = t.replace(/(\d)٬(?=\d{3}(?!\d))/g, '$1').replace(/؛/g, ' , ');
  if (!/\d[,،]\d/.test(t)) return t.replace(/،/g, ',');
  const apart = (t.match(/=/g) || []).length - 1; // how many commas separate the equations
  const all = (t.match(/[,،]/g) || []).length; const inside = (t.match(/\d[,،](?=\d)/g) || []).length;
  if (apart > 0 && all === apart) return t.replace(/[,،]/g, ' , ');
  if (apart > 0 && all - inside !== apart) return null;
  let two = false;
  t = t.replace(/(\(\s*-?)?(?<![\d.,،])(\d+(?:[,،]\d+)+)(\.\d+)?(\s*\))?/g, (m, open, n, tail = '', close) => {
    if ((open && close) || (/^\d{1,3}،\d{3}$/.test(n) && !/^0/.test(n))) two = true;
    else if (/^\d{1,3}(?:,\d{3})+$/.test(n) || /^\d{1,3}(?:[,،]\d{3}){2,}$/.test(n)) return `${open || ''}${n.replace(/\D/g, '')}${tail}${close || ''}`;
    else if (!tail && /^\d+[,،]\d+$/.test(n)) return `${open || ''}${n.replace(/[,،]/, '.')}${close || ''}`;
    two = true;
    return m;
  });
  return two ? null : t.replace(/،/g, ',');
}

/** The place of the bracket that closes the one at i. */
function closeOf(k, i) {
  let depth = 0;
  do { if (k[i] === '(') depth += 1; else if (k[i] === ')') depth -= 1; i += 1; } while (depth && i < k.length);
  return i - 1;
}

/** Where one factor ends (a number, a letter, a bracket or a function, with its power); null when it is cut. */
function factorEnd(k, i) {
  while (k[i] === '-' || k[i] === '+') i += 1;
  if (k[i] === undefined || /^[*/÷^)=<>,]/.test(k[i])) return null;
  if (FUNCS.includes(k[i]) && k[i] !== 'pi') return factorEnd(k, i + 1);
  if (k[i] === '|') { i = k.indexOf('|', i + 1); if (i < 0) return null; } else if (k[i] === '(') i = closeOf(k, i);
  return k[i + 1] === '^' ? factorEnd(k, i + 2) : i + 1;
}

const isLetter = (w) => /^(?:[a-z]|pi)$/.test(w || '');
/** What one side of a fraction or of «÷» holds: a factor, or a number with its letters (2 x y); null when more hangs on it («÷ 2(x + 1)»). */
function monomialEnd(k, i) {
  const plain = /^\d/.test(k[i]) || isLetter(k[i]);
  let e = factorEnd(k, i);
  while (e !== null && plain && isLetter(k[e])) e = factorEnd(k, e);
  return e === null || (k[e] !== undefined && /^[\d(|a-z]/.test(k[e])) ? null : e;
}

const TRIG = /^(?:sin|cos|tan)$/;
// «√٢س», «√س(س + ١)»: how far does the root go? («√٢ س» with its space is clear)
const ROOT_HANGS = /sqrt *(?:\d+(?:\.\d+)?|[xyzabckmnسصعأابجكمن])(?!sqrt|sin|cos|tan|log|ln|abs)(?=[a-zسصعأابجكمن(])/i;
/**
 * A function without brackets gets them round what belongs to it: the number, the letter or the bracket next to
 * it (with a letter too for جا: «جا ٢س»). SymPy gave it the whole product after it: √٩ × ٤ was √٣٦. Null when it is not sure.
 */
function giveBrackets(t) {
  const k = t.match(TOKEN);
  for (let i = k.length - 1; i >= 0; i -= 1) {
    if (!FUNCS.includes(k[i]) || k[i] === 'pi' || !k[i + 1] || /^[(^]$/.test(k[i + 1])) continue;
    let e = factorEnd(k, i + 1);
    if (e === null) return null;
    const trig = TRIG.test(k[i]);
    if (trig && k.slice(i + 1, e).includes('^') && k[i + 1] !== '|' && !FUNCS.includes(k[i + 1])) return null; // «جا س²» (of س² or of جا س?), and «جا س/٢» below
    if (trig && /^\d/.test(k[e - 1]) && isLetter(k[e])) e += 1;
    if (k[e] === '^' || (trig && k[e] === '/' && isLetter(k[e - 1]))) return null;
    if (k[i] !== 'sqrt' && k[e] !== undefined && /^[\d(|a-z]/.test(k[e]) && !(FUNCS.includes(k[e]) && k[e] !== 'pi')) return null;
    if (e - i > 2 || (k[e] !== undefined && !/^(?:[-+=)<>,]|<=|>=)$/.test(k[e]))) { k.splice(e, 0, ')'); k.splice(i + 1, 0, '('); }
  }
  return k.join(' ');
}

/** «÷» as the book means it: the fraction bar and a number with its letter come first (١/٢ ÷ ١/٤ = ٢, ٦س² ÷ ٢س = ٣س). Null when it is not sure. */
function divide(t) {
  if (!t.includes('÷')) return /(?:\d ?\/ ?){3}\d/.test(t.replace(/(\d)\d*(?:\.\d+)?/g, '$1')) ? null : t;
  const k = t.match(TOKEN);
  for (let i = k.indexOf('÷'); i >= 0; i = k.indexOf('÷', i)) {
    let e = monomialEnd(k, i + 1);
    if (e !== null && k[e] === '/') { e = monomialEnd(k, e + 1); if (k[e] === '/') return null; }
    if (e === null) return null;
    k[i] = '/';
    if ((e - i > 2 && !(k[i + 1] === '(' && closeOf(k, i + 1) === e - 1)) || k[i + 1].includes('/')) { k.splice(e, 0, ')'); k.splice(i + 1, 0, '('); }
  }
  return k.join(' ');
}

/**
 * @param {string} src
 * @returns {{ok: true, expr: string}|{ok: false, error: string}}
 */
export function toEngine(src) {
  let t = String(src || '').trim();
  if (!t || t.length > 300) return { ok: false, error: 'المسألة فاضية أو طويلة' };
  t = t.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/٫/g, '.');
  t = readCommas(t);
  if (t === null) return { ok: false, error: 'فيها فاصلة تنقرأ بأكثر من معنى: اكتب العدد بدون فاصلة، والعشري بالفاصلة «٫»' };
  t = t.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => `^(${[...m].map((c) => SUPERS[c]).join('')})`);
  t = t.replace(/[×·]/g, '*').replace(/[−–—]/g, '-').replace(/√/g, ' sqrt ').replace(/π/g, 'pi');
  t = t.replace(/≤|=<|⩽/g, '<=').replace(/≥|=>|⩾/g, '>=').replace(/\*\*/g, '^');
  t = t.replace(/د\s*\(\s*س\s*\)/g, 'f(x)'); // د(س) = …  →  the right-hand side is the function
  t = t.replace(/^\s*(?:f\s*\(\s*x\s*\)|ص|y)\s*=\s*(?=[^=]*$)/, ''); // «ص = 2س+1» alone means the expression
  for (const [ar, en] of AR_FUNCS) t = t.split(ar).join(` ${en} `);
  if (ROOT_HANGS.test(t)) return { ok: false, error: 'حط أقواس حول اللي تحت الجذر' };
  t = t.replace(/[سصعأابجكمن]/g, (c) => ` ${AR_LETTERS[c]} `);
  t = t.replace(/[ً-ْـ]/g, ''); // tashkeel and tatweel
  // letter runs: a function name stays whole, anything else must be known single letters (2ax → 2 a x)
  let bad = null;
  t = t.replace(/[A-Za-z]+/g, (w) => {
    const lw = w.toLowerCase();
    if (FUNCS.includes(lw) || lw === 'e') return ` ${lw} `;
    if ([...lw].every((c) => LETTERS.includes(c))) return ` ${[...lw].join(' ')} `;
    bad ??= w;
    return '';
  });
  if (bad) return { ok: false, error: `ما أعرف «${bad}» في المسائل` };
  t = t.replace(/\s+/g, ' ').trim();
  const whole = t.replace(MIXED, (m, w, a, b) => (Number(w) && Number(a) && Number(a) < Number(b) ? '#' : m));
  if (/[\d#] [\d#]/.test(whole)) return { ok: false, error: 'فيها رقمين جنب بعض بدون عملية بينهم' };
  t = t.replace(MIXED, '$1 $2/$3');
  if (/sqrt|sin|cos|tan|log|ln|abs/.test(t) && /\b(?:sqrt|sin|cos|tan|log|ln|abs)\b(?! \()/.test(t)) t = giveBrackets(t);
  if (t === null) return { ok: false, error: 'حط أقواس بعد الدالة (جا، لو، …) عشان يبين وش داخلها' };
  t = divide(t);
  if (t === null) return { ok: false, error: 'القسمة فيها تنقرأ بأكثر من معنى: حط أقواس' };
  if (!/^(?:\d+(?:\.\d+)?|[xyzabckmn]|sqrt|sin|cos|tan|log|ln|abs|pi|e|<=|>=|[-+*/^()=<>,|.\s])+$/.test(t)) return { ok: false, error: 'فيها رموز ما أعرفها' };
  if ((t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length) return { ok: false, error: 'الأقواس ناقصة' };
  return { ok: true, expr: t };
}

/** Which task a sentence asks for, when the teacher says it in words («حلل…», «بسّط…», «تحقق…»). */
export function taskFromWords(normalized) {
  const t = String(normalized || '');
  if (/(حلل|حللها|تحليل|فكك)/.test(t)) return 'factor';
  if (/(بسط|اختصر|تبسيط)/.test(t)) return 'simplify';
  if (/(اشتق|مشتقه|المشتقه)/.test(t)) return 'derivative';
  if (/(كامل|تكامل)/.test(t)) return 'integral';
  if (/(احسب|كم ناتج|ناتج)/.test(t)) return 'evaluate';
  return 'solve';
}
