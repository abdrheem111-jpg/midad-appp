// Maths said out loud («حل اثنين س زائد ثلاثة يساوي احدعش») into symbols («2س + 3 = 11»), so the
// fast local layer can hand it to the maths engine without asking Claude. Works on normalized
// text (normalize(): ة→ه, ى→ي, أ→ا...).

const ONES = {
  صفر: 0, واحد: 1, واحده: 1, اثنين: 2, ثنين: 2, اثنان: 2, ثلاث: 3, ثلاثه: 3, ثلاثة: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5,
  ست: 6, سته: 6, سبع: 7, سبعه: 7, ثمان: 8, ثمن: 8, ثماني: 8, ثمانيه: 8, ثمنيه: 8, تسع: 9, تسعه: 9, عشر: 10, عشره: 10,
  احدعش: 11, احدعشر: 11, حدعش: 11, اثنعش: 12, اطنعش: 12, اثناعشر: 12, ثلطعش: 13, ثلاثطعش: 13, اربعطعش: 14, خمسطعش: 15,
  سطعش: 16, ستطعش: 16, سبعطعش: 17, ثمنطعش: 18, تسعطعش: 19, مية: 100, ميه: 100, مايه: 100, مائه: 100, ميتين: 200, مايتين: 200,
};
const TENS = { عشرين: 20, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, ثمانين: 80, تسعين: 90 };
const WORDS = [
  [/(?<=\s)(?:زائد|زايد|زاد|plus)(?=\s)/g, ' + '], [/(?<=\s)(?:ناقص|ناقصه|سالب|minus)(?=\s)/g, ' - '],
  [/(?<=\s)(?:ضرب|مضروب في|مضروبه في|في)(?=\s)/g, ' * '], [/(?<=\s)(?:مقسوم علي|مقسومه علي|علي|قسمه)(?=\s)/g, ' / '], // (light() has made «على» «علي»)
  [/(?<=\s)(?:اكبر من او يساوي)(?=\s)/g, ' >= '], [/(?<=\s)(?:اصغر من او يساوي)(?=\s)/g, ' <= '], [/(?<=\s)(?:يساوي|تساوي|يسوي|=)(?=\s)/g, ' = '],
  [/(?<=\s)(?:اكبر من)(?=\s)/g, ' > '], [/(?<=\s)(?:اصغر من|اقل من)(?=\s)/g, ' < '],
  [/(?<=\s)(?:تربيع|اس اثنين|للقوه الثانيه)(?=\s)/g, ' ^2 '], [/(?<=\s)(?:تكعيب|اس ثلاثه|للقوه الثالثه)(?=\s)/g, ' ^3 '],
  [/(?<=\s)(?:اس|أس|للقوه)(?=\s)/g, ' ^ '], // «اثنين اس خمسه»
  [/(?<=\s)(?:ثلاث ارباع|ثلاثه ارباع)(?=\s)/g, ' ( 3 / 4 ) '], [/(?<=\s)(?:نص|نصف)(?=\s)/g, ' ( 1 / 2 ) '],
  [/(?<=\s)(?:ثلث)(?=\s)/g, ' ( 1 / 3 ) '], [/(?<=\s)(?:ربع)(?=\s)/g, ' ( 1 / 4 ) '],
  [/(?<=\s)(?:جذر)(?=\s)/g, ' √ '], [/(?<=\s)(?:قوس)(?=\s)/g, ' ( '], [/(?<=\s)(?:سكر القوس|نهايه القوس)(?=\s)/g, ' ) '],
];

/** Letters made comparable (ة→ه, ى→ي, أ→ا, no tashkeel) while every maths symbol stays. */
export function light(text) {
  return String(text || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
}

/** «خمسه وعشرين» → 25, «ثلاثه» → 3, «12» → 12 */
export function numberOf(tokens, i) {
  const t = tokens[i];
  if (/^\d+(?:\.\d+)?$/.test(t)) return [Number(t), 1];
  if (t in TENS) return [TENS[t], 1];
  if (t in ONES) {
    const a = ONES[t];
    const n = tokens[i + 1];
    if (n && n.startsWith('و') && n.slice(1) in TENS && a < 10) return [a + TENS[n.slice(1)], 2];
    // «مية وخمسين», «مية وخمسه وعشرين», «ميتين وعشره»
    if (a >= 100 && n && n.startsWith('و')) {
      const rest = numberOf([n.slice(1), ...tokens.slice(i + 2)], 0);
      if (rest && rest[0] < 100) return [a + rest[0], 1 + rest[1]];
    }
    return [a, 1];
  }
  return null;
}

/** A sentence with its numbers in digits («ثلاثه وعشرين» → 23, «سالب خمسه» → -5, «ثلثين» → 2/3), the other words as they are. */
export function withDigits(text) {
  const tokens = light(text).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/(\d)[٫,](?=\d)/g, '$1.').replace(/[؟?!،]/g, ' ').split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < tokens.length;) {
    const n = numberOf(tokens, i);
    if (n) { const minus = /^(?:سالب|ناقص|-)$/.test(out.at(-1) || ''); if (minus) out.pop(); out.push(`${minus ? '-' : ''}${n[0]}`); i += n[1]; continue; }
    const part = { ثلثين: '2/3', ثلث: '1/3', ربع: '1/4', خمس: '1/5' }[tokens[i]];
    out.push(part || tokens[i]); i += 1;
  }
  return out.join(' ');
}

/** @returns {string|null} the maths in symbols, or null when the words are not maths */
export function spokenToMath(text) {
  let t = ` ${light(text).replace(/(^|\s)سين(?=\s|$)/g, '$1س').replace(/(^|\s)صاد(?=\s|$)/g, '$1ص').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/([=+\-*/^<>()√×÷−])/g, ' $1 ')} `;
  for (const [re, sym] of WORDS) t = t.replace(re, sym).replace(re, sym);
  // «س تربيع» etc. already symbols; numbers in words → digits
  const tokens = t.split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < tokens.length;) {
    const n = numberOf(tokens, i);
    if (n) { out.push(String(n[0])); i += n[1]; continue; }
    out.push(tokens[i]); i += 1;
  }
  let open = 0; // «٢ في قوس س زائد ٣ يساوي ١٦»: a bracket nobody closed ends before «يساوي»
  for (let i = 0; i < out.length; i += 1) {
    if (out[i] === '(') open += 1; else if (out[i] === ')') open -= 1;
    else if (open > 0 && /^(?:[<>]=?|=)$/.test(out[i])) { out.splice(i, 0, ...Array(open).fill(')')); i += open; open = 0; }
  }
  if (open > 0) out.push(...Array(open).fill(')'));
  const s = out.join(' ').replace(/\s*\^\s*/g, '^').replace(/(\d)\s+(س|ص)/g, '$1$2').replace(/\s+([²³])/g, '$1').replace(/\s+/g, ' ').trim();
  // it must look like maths: an unknown or a number, and an operator or «=»
  if (!/[سصxy\d]/.test(s) || !/[=+\-*/^<>√]|\d\s*س|س/.test(s)) return null;
  if (/[؀-ۿ]/.test(s.replace(/[سص]/g, ''))) return null; // other Arabic words left: not pure maths
  return s;
}

/** One equation, inequality or sum, or a system («… و …»). */
function exprOf(words) {
  const one = spokenToMath(words);
  if (one) return one;
  for (const cut of words.matchAll(/ و ?(?=\S)/g)) { // «س زائد ص يساوي ١٠ و س ناقص ص يساوي ٢»
    const a = spokenToMath(words.slice(0, cut.index)); const b = spokenToMath(words.slice(cut.index + cut[0].length));
    if (a?.includes('=') && b?.includes('=')) return `${a}, ${b}`;
  }
  return null;
}

/** Talk round a sum: «طيب …», «عندنا …», «تأكد لنا …», «… بالقانون العام», «… عشان نتأكد من حل الطالب». */
const AROUND_BEFORE = /^(?:(?:طيب|زين|عيل|الحين|تو|يلا|عندنا|عندي|اذا|لو|شوف|شوفوا|هاك|خلنا نشوف|تاكد|تاكدوا|نبا|نبغي|اريد)(?: (?:لنا|لهم|لي|معنا|من))? )+/;
const AROUND_AFTER = / (?:بالقانون العام|بالصيغه التربيعيه|بالتحليل|باكمال المربع|بالجذور|بالخطوات|خطوه خطوه|خطوه بخطوه|بسرعه|لو سمحت|من فضلك|عشان .{3,60})$/;

/**
 * «حل …», «حلل …», «بسط …», «احسب …», «اشتق …»: which task, and the maths after the verb. 5.13: his name
 * may stand anywhere, the request may come after the sum («٤س ناقص ٦ يساوي ١٠ كم س», «… حلها»), and an
 * equation alone is enough. bare: nobody asked him in words (in class it may be the teacher's own talk).
 */
export function mathCommand(text) {
  const said = light(text);
  const src1 = said.replace(/[؟?!،]/g, ' ').replace(/(?:^|\s)(?:يا\s+)?خلفون(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  const src0 = src1.replace(AROUND_BEFORE, '').replace(AROUND_AFTER, '').trim();
  const named = /(?:^|\s)(?:يا\s+)?خلفون(?=\s|[؟?!،]|$)/.test(said);
  const explain = /^اشرح(?:\s+لي)?(?:\s+كيف)?\s+/.test(src0);
  const src = src0.replace(/^اشرح(?:\s+لي)?(?:\s+كيف)?\s+(?:نحل\s+|حل\s+)?/, 'حل ');
  const m = /^(حل|حلها|حللي|حلل|فكك|بسط|اختصر|احسب|اشتق|كامل|تحقق من)(?:\s+(?:لنا|لهم|لي|حالهم))?(?:\s+(?:بالتعويض|بالحذف|بالقانون العام|بالقانون|بالصيغه التربيعيه|بالتحليل|باكمال المربع))?\s+(?:المعادله|المتباينه|المساله|العباره|الكسر|النظام|نظام المعادلات|المعادلتين|الداله)?\s*(.+)$/.exec(src);
  if (m) {
    const verb = m[1];
    const task = /^(حلل|فكك)$/.test(verb) ? 'factor' : /^(بسط|اختصر)$/.test(verb) ? 'simplify' : verb === 'احسب' ? 'evaluate' : verb === 'اشتق' ? 'derivative' : verb === 'كامل' ? 'integral' : 'solve';
    const expr = exprOf(m[2].replace(/\s+(?:خطوه خطوه|بسرعه)$/, ''));
    return expr ? { task, expr, explain } : null;
  }
  // «طلع العامل المشترك ١٢س تربيع زائد ١٨س»
  const common = /^(?:طلع|طلعوا|اخرج|استخرج|خذ|جيب|حلل باخراج)?\s*(?:ال)?عامل (?:ال)?مشترك(?: (?:ال)?اكبر)?(?: (?:من|في|حال|ل|لل))?(?: (?:المقدار|العباره))?\s+(.+)$/.exec(src);
  if (common) { const expr = exprOf(common[1]); return expr && /[سص]/.test(expr) && !/=/.test(expr) ? { task: 'factor', expr, explain: false } : null; }
  // no verb first: the sum itself, and maybe what he wants of it after or before
  const asks = /\s+(?:حلها|حله|كم (?:تطلع |يطلع |تساوي )?(?:قيمه |قيم )?(?:س|سين)|كم (?:تطلع|يطلع|الجواب|الناتج)|(?:ايش|كم|شو|وش) (?:هي )?(?:الجواب|حلولها|حلها|الحلول|الحل|جذورها|قيم س|قيمه س)|(?:عطنا|عطني|جيب|نبا) (?:لنا )?(?:الحل|الحلول|حلولها|حلها)|كم)$/.exec(src);
  const before = /^(?:كم (?:يساوي |يطلع |ناتج |حاصل |حل |حلول )?|(?:ايش|شو|وش|ما) (?:هي |هو )?(?:حلول|حل|جذور|ناتج)(?: (?:ال)?(?:معادله|المعادله))? |(?:حلول|جذور) (?:المعادله )?)/.exec(src);
  const expr = exprOf(src.slice(before?.[0].length || 0, asks ? asks.index : undefined));
  if (!expr) return null;
  const letters = new Set(expr.match(/[سصxy]/g) || []);
  const eqs = (expr.match(/[=<>]+/g) || []).length;
  if (!letters.size) return !eqs && /\d\s*[*/+^-]\s*\(?\s*[\d(√-]|√\s*\d|\^\d/.test(expr) && (asks || before || /√/.test(expr)) ? { task: 'evaluate', expr, explain: false } : null;
  if (!eqs || letters.size > eqs) return null; // «ص = ٢س + ٣» is a line, not something to solve
  return { task: 'solve', expr, explain: false, ...(named || asks ? {} : { bare: true }) };
}
