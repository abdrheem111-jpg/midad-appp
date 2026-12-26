// 3.31: maths read aloud the way a teacher says it, before the general voice text
// (core/voice-text.js) turns the rest into words:
//   • a bracket around a sum is said («(٢ + ٣) × ٤» is ٢٠, not ٢ + ١٢),
//   • small proper fractions have their own names: ٣/٤ «ثلاثة أرباع», ١/٥ «خمس»,
//   • the counted unit agrees with its number: ٥ م³ «خمسة أمتار مكعبة», ٢ سم «سنتيمترين»,
//   • a Latin x / y in an equation is said in Arabic («إكس»), not by an English voice.
// Only the voice uses this: the bubble and the board show what was written.

const D = '[\\d٠-٩]';
const western = (s) => String(s).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

const FRACTION_NAMES = {
  2: ['نص', 'نصين', ''], 3: ['ثلث', 'ثلثين', 'أثلاث'], 4: ['ربع', 'ربعين', 'أرباع'], 5: ['خُمس', '', 'أخماس'],
  6: ['سُدس', '', 'أسداس'], 7: ['سُبع', '', 'أسباع'], 8: ['ثُمن', '', 'أثمان'], 9: ['تُسع', '', 'أتساع'], 10: ['عُشر', '', 'أعشار'],
};
const UNITS_AR = ['', 'واحد', 'اثنين', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];

/** «3/4» → «ثلاثة أرباع»; null when it is not a small proper fraction (the voice then says «على»). */
export function fractionWords(num, den) {
  const n = Number(western(num)); const d = Number(western(den));
  if (!Number.isInteger(n) || !Number.isInteger(d) || n < 1 || n >= d || d > 10) return null;
  const f = FRACTION_NAMES[d];
  if (n === 1) return f[0];
  // «خمسين / سبعين / تسعين / عشرين» would be heard as 50 / 70 / 90 / 20
  if (n === 2) return f[1] || `اثنين ${f[2]}`;
  return f[2] ? `${UNITS_AR[n]} ${f[2]}` : null;
}

// ---------------------------------------------------------------- the signs, by what stands beside them
// A sign is said by its neighbours, so it is read first, while they are still as they were written:
// «-» is «سالب» after nothing, a bracket or another sign, «ناقص» between two values, «إلى» in «الأسئلة ٥-٨»;
// «/» between two values is «على». What is no maths (a link, a file, a code) is never touched.

const UNTOUCHED = /(```[\s\S]*?(?:```|$)|(?:https?:\/\/|www\.)[^\s<>«»"]+|[\w.+-]{1,64}@[\w-]+\.[\w.]+|[A-Za-z]:\\\S+|(?<![\w.])[\w-]{0,60}[A-Za-z][\w-]{0,60}\.[A-Za-z][A-Za-z\d]{1,4}(?![\w])|\[\s*[A-Za-z]+\s*:[^\]]*\])/;
const LETTER = '(?!و)(?:[ء-يA-Za-z]ـ?|نق)'; // one letter standing alone is an unknown («و» is «and»)
const ALONE = '(?![\\p{L}\\p{M}])';
/** A value starts here (maybe with its own sign). */
const VALUE = new RegExp(`^\\s*[-−–]?\\s*(?:[\\d٠-٩√∛∞π(|½¼¾⅓⅔]|${LETTER}${ALONE}|(?:جا|جتا|ظا|لو|sin|cos|tan|log)${ALONE})`, 'u');
const LETTER_END = new RegExp(`^${LETTER}$`, 'u');

/** What stands before a sign: 'value', 'open' (a bracket, a sign, a comma), 'start' of a line, or a 'word'. */
function leftOf(before, table = false) {
  const b = before.replace(/[^\S\n]+$/, '');
  const c = b.at(-1);
  if (c === undefined || c === '\n') return 'start';
  if (c === '|') return table || (b.slice(b.lastIndexOf('\n') + 1).match(/\|/g).length % 2) ? 'open' : 'value';
  if (/[=+×÷*/^<>≤≥≠≈±∈→⇒←(\[{،,؛;:−–-]/.test(c)) return 'open';
  if (/[\d٠-٩٪%°∞π²³¹⁰⁴-⁹ⁿ½¼¾⅓⅔]/.test(c) || /[\d٠-٩]!$/.test(b)) return 'value';
  if (c === ')') { // «أ) -٣» and «(ب) -٣» are choices, «١) -٣» a list; «(س + ١) - ٣» is a value
    let depth = 0; let i = b.length - 1;
    for (; i >= 0; i -= 1) { if (b[i] === ')') depth += 1; else if (b[i] === '(' && (depth -= 1) === 0) break; }
    return i < 0 || /(?:^|\s)\((?:[أبجده]|هـ)\)$/.test(b) ? 'open' : 'value';
  }
  if (/[\d٠-٩]\s*(?:سم|كم|ملم|كجم|جم|مل)$/.test(b)) return 'value';
  const w = /[\p{L}\p{M}]+$/u.exec(b)?.[0];
  return w && LETTER_END.test(w) ? 'value' : 'word';
}

const N = '([\\d٠-٩]+)';
const DASH = '\\s*[-−–—]\\s*';
const NOT_SUM = '(?![\\d٠-٩ء-يA-Za-z])(?!\\s*[=+×÷*/^])(?!\\s*[-−]\\s*[\\d٠-٩])';
const FROM_TO = [
  // «الأسئلة ٥-٨», «صفحة ٤٥-٤٨», «٣-٥ دقايق»: from … to …, when the second is the bigger one
  new RegExp(`((?<![\\p{L}\\p{M}])(?:ال)?(?:أسئلة|اسئلة|سؤال|تمارين|صفحات|صفحة|صفحه|ص|صفوف|دروس|فقرات|أمثلة|آيات|حصص|ساعة|ساعه|أعوام|عام|سنة|سنوات|وحدات|مستويات|بين|من)\\s*\\.?\\s*)${N}${DASH}${N}${NOT_SUM}`, 'gu'),
  new RegExp(`((?<![\\d٠-٩.,٫:]|[=+×÷*/−-]\\s*))${N}${DASH}${N}(?=\\s+(?:دقيقة|دقايق|دقائق|ثواني|ساعات|أيام|أسابيع|شهور|سنوات|حصص|طلاب|طالب|أسئلة|سؤال|مرات|خطوات|كلمات|درجات|ريال|ريالات)${ALONE})`, 'gu'),
];
const SECTION_END = /(?:درس|تمرين|نشاط|شكل|مثال|وحدة|فصل|صف|سؤال|حصة|صفحة|جزء)\s+[\d٠-٩]+\s*$/;
const num = (d) => Number(western(d));
const lineHas = (all, at, re) => re.test(all.slice(all.lastIndexOf('\n', at) + 1).split('\n')[0]);

/** Dates, times and «from … to …»: said as what they are, never as a sum. */
function sayRanges(text) {
  let t = text
    // a date is written one way (core/speech-text.js says it): 2026-12-25, ٢٥-١٢-٢٠٢٦ → 25/12/2026
    .replace(/(?<![\d٠-٩/.-])([\d٠-٩]{4})([-/])([\d٠-٩]{1,2})\2([\d٠-٩]{1,2})(?![\d٠-٩/-])/g, (m, y, x, mo, d) => (num(mo) <= 12 && num(d) <= 31 ? `${d}/${mo}/${y}` : m))
    .replace(/(?<![\d٠-٩/.-])([\d٠-٩]{1,2})-([\d٠-٩]{1,2})-([\d٠-٩]{4})(?![\d٠-٩/-])/g, (m, d, mo, y) => (num(mo) <= 12 && num(d) <= 31 ? `${d}/${mo}/${y}` : m))
    .replace(/((?:يوم|تاريخ|الموافق|الأحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت)\s+)([\d٠-٩]{1,2})\/([\d٠-٩]{1,2})(?![\d٠-٩/])/g, (m, w, d, mo) => (num(mo) <= 12 && num(d) <= 31 ? `${w}${d} من شهر ${mo}` : m))
    // «٧:٣٠ - ٨:١٥»; the school year «٢٠٢٥/٢٠٢٦», «٢٠٢٥-٢٠٢٦»
    .replace(/([\d٠-٩]{1,2}:[\d٠-٩]{2})\s*[-−–—]\s*(?=[\d٠-٩]{1,2}:[\d٠-٩]{2}(?![\d٠-٩]))/g, '$1 إلى ')
    .replace(new RegExp(`(?<![\\d٠-٩])([\\d٠-٩]{4})\\s*([-−–—/])\\s*([\\d٠-٩]{4})${NOT_SUM}`, 'g'), (m, a, x, b) => (num(a) > 1400 && num(b) < 2100 && (x === '/' ? num(b) === num(a) + 1 : num(b) > num(a)) ? `${a} إلى ${b}` : m))
    // «الدرس ٤-٣», «التمرين ٣-٢»: the book's own numbering
    .replace(new RegExp(`((?<![\\p{L}\\p{M}])(?:ال)?(?:درس|تمرين|نشاط|شكل|مثال|وحدة|فصل|صف)\\s+)([\\d٠-٩]{1,2})\\s*[-−–]\\s*([\\d٠-٩]{1,2})${NOT_SUM}`, 'gu'), '$1$2 شرطة $3');
  for (const re of FROM_TO) t = t.replace(re, (m, w, a, b) => (num(b) > num(a) ? `${w}${a} إلى ${b}` : m));
  return t;
}

const LATIN_UNITS = { 'km/h': 'كم/س', 'm/s': 'م/ث', cm: 'سم', mm: 'ملم', km: 'كم', kg: 'كجم', ml: 'مل', m: 'م', g: 'جم' };
/** Units and signs brought to one way of writing: 5 cm → 5 سم, سم^٢ → سم², ٪٢٥ → ٢٥٪, س₁ → س١, 3·x → 3 × x. */
function oneWriting(text) {
  return text.replace(/([⁰¹²³⁴-⁹]+)\s*[⁄/]\s*([₀-₉]+)/g, (m, a, b) => `${[...a].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')}/${b}`) // «⁴⁄₃»
    .replace(/[∕⁄]/g, '/').replace(/º/g, '°').replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c)))
    // a matrix «[٢ −٤ ; −٣ ١]»: its numbers stand side by side, no sum
    .replace(/\[([^[\]\n]*;[^[\]\n]*)\]/g, (m, rows) => (/^[\d٠-٩\s;.٫−-]+$/.test(rows) ? ` ${rows.replace(/[−-]\s*(?=[\d٠-٩])/g, 'سالب ').replace(/\s*;\s*/g, '، ')} ` : m))
    .replace(/(?<=(?<![\p{L}\p{M}])[ء-يA-Za-z])(?<!['‘’].)['′’](?=\()/gu, ' شرطة ') // «د'(س)»
    .replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠')
    .replace(/(?<![\d٠-٩]\s?)[%٪]\s?([\d٠-٩]+(?:[.,٫][\d٠-٩]+)?)(?!\s?[%٪\d٠-٩])/g, '$1٪')
    .replace(/([\d٠-٩])\s*(km\/h|m\/s|cm|mm|km|kg|ml)(?![A-Za-z])/gi, (m, d, u) => `${d} ${LATIN_UNITS[u.toLowerCase()]}`)
    .replace(/([\d٠-٩])\s([mg])(?![A-Za-z\d٠-٩]|\s*[=+\-−*×/^])/g, (m, d, u) => `${d} ${LATIN_UNITS[u]}`)
    .replace(/([\d٠-٩]\s*)(?:كغم|كغ|كلغ)(?![\p{L}\p{M}])/gu, '$1كجم')
    .replace(/([\d٠-٩]\s*(?:سم|كم|ملم|م))\s*\^\s*([23٢٣])(?![\d٠-٩])/g, (m, u, p) => `${u}${/[2٢]/.test(p) ? '²' : '³'}`)
    // «٣ م/ث», «٦٠ كم/س»: the unit is counted, then «في الثانية»
    .replace(/([\d٠-٩]\s*(?:كم|سم|م))\s*\/\s*(?:(ث|ثانية)|(د|دقيقة)|(?:س|ساعة|ساعه))(?![\p{L}\p{M}])/gu, (m, u, s, d) => `${u} ${s ? 'في الثانية' : d ? 'في الدقيقة' : 'في الساعة'}`)
    .replace(/(?<![\p{L}\p{M}])(كم\s*\/\s*(?:س|ساعة)|م\s*\/\s*ث)(?![\p{L}\p{M}])/gu, (u) => (u[0] === 'ك' ? 'كيلومتر في الساعة' : 'متر في الثانية'))
    // a comma between two numbers: a list «الأسئلة ٣,٥», a point «(٢,٣)», or a decimal «٣,٥»; «١,٢,٣» and «١,٠٠٠» are left alone
    .replace(/((?:أسئلة|اسئلة|تمارين|صفحات|صفوف|دروس|فقرات)\s+[\d٠-٩]+),(?=[\d٠-٩])/g, '$1، ')
    .replace(/\(\s*([-−]?[\d٠-٩]+)\s*,\s*([-−]?[\d٠-٩]{1,2})\s*\)/g, '($1، $2)')
    .replace(/(?<![\d٠-٩.,٫])([\d٠-٩]+),([\d٠-٩]{1,2})(?![\d٠-٩]|[.,٫][\d٠-٩])/g, '$1٫$2')
    .replace(new RegExp(`(?<=[\\d٠-٩)²³]|(?<![\\p{L}\\p{M}])${LETTER})(?:\\s*[∙⋅]\\s*|[·・])(?=[\\d٠-٩(√]|${LETTER}${ALONE})`, 'gu'), ' × ') // (« · » between words only separates them)
    // letters written together are their product: ٤أج, ٣سص, mx; «أس² + بس + ج» is not the word «أس»
    .replace(/([\d٠-٩])([أبج])([أبجسص])(?![\p{L}\p{M}])/gu, '$1 $2 $3').replace(/(?<![\p{L}\p{M}])س([صع])(?![\p{L}\p{M}])/gu, 'س $1')
    .replace(/(?<![\p{L}\p{M}])[أا]س(?=\s*(?:²|\^\s*[2٢])\s*[+−-])/gu, 'أ س').replace(/(?<=[²2٢]\s*[+−-]\s*)بس(?=\s*[+−=-])/gu, 'ب س')
    .replace(/(?<![A-Za-z])([abckmn])(x)(?![A-Za-z])/g, '$1 $2')
    .replace(/[^\S\n]*(?<![=<>:])=(?![=>])[^\S\n]*/g, ' = ');
}

/** The signs of a line, ready for the passes after it: «سالب» in words, « - » between two values, « على » for a division. */
export function saySigns(text) {
  return sayRanges(oneWriting(String(text ?? '')))
    .replace(/(?<=\|\s*:?)-{2,}(?=:?\s*\|)|-{3,}|([-−–—])([^\S\n]*)/g, (m, ch, gap, at, all) => {
      if (!ch) return m; // a rule under a table's head
      const before = all.slice(0, at); const after = all.slice(at + m.length);
      const left = leftOf(before, lineHas(all, at, /^\s*\|[^|]*\|.*\|\s*$/)); const tight = before !== '' && !/\s$/.test(before);
      // «الوحدة ٣ - الكسور», «خلفون - المساعد»: a breath between words, no sum in sight
      if (!VALUE.test(after)) return gap && !tight && /^\p{L}{2}/u.test(after) && (left === 'word' || SECTION_END.test(before) || /(?<![\p{L}\p{M}])[أبجده]\s*$/u.test(before)) && !lineHas(all, at, /[=+×÷√<>≤≥]/) ? '، ' : m;
      const unknown = new RegExp(`^${LETTER}${ALONE}`, 'u').test(after); // named after «سالب» by core/speech-text.js
      const negative = unknown ? `${tight && !/\($/.test(before) ? ' ' : ''}-` : `${tight ? ' ' : ''}سالب `;
      if (left === 'value') {
        if (tight && gap && !/[\d٠-٩)²³سصعxy]$/.test(before)) return m; // «أ- ٥» is a choice
        if (/[A-Z][\d٠-٩]+$/.test(before) && /^[A-Z][\d٠-٩]/.test(after)) return m; // «A1-B2» in a sheet
        // a long dash is a minus only among signs; «٥–٨» is from … to …, « — » a breath between words
        if (/[–—]/.test(ch) && (ch === '—' || !lineHas(all, at, /[=+×÷√<>≤≥]/))) return tight && !gap && /[\d٠-٩]$/.test(before) && /^[\d٠-٩]/.test(after) ? ' إلى ' : m;
        return ' - ';
      }
      if (left === 'open') return negative;
      if (gap || (left === 'word' && tight && !/(?<![\p{L}\p{M}])و$/u.test(before))) return m; // a bullet, «كلمة-كلمة», or a dash between words
      return negative;
    })
    .replace(/(?<=\(\s*)\+(?=[\d٠-٩]+(?:[.٫][\d٠-٩]+)?\s*\))/g, 'موجب ') // «(+٣)»
    .replace(/[^\S\n]*\/[^\S\n]*/g, (m, at, all) => {
      const before = all.slice(0, at); const after = all.slice(at + m.length);
      // two plain numbers are a fraction (sayFractions), a date or a class; with a power beside them a division
      if (/[\d٠-٩]$/.test(before) && /^[\d٠-٩]/.test(after)) return /\^\s*[-−]?[\d٠-٩]+$/.test(before) || /^[\d٠-٩]+\s*[\^⁰¹²³⁴-⁹⁻ⁿ]/.test(after) ? ' على ' : m;
      if (leftOf(before) !== 'value' || !VALUE.test(after)) return m;
      return /(?:صف|شعبة|طلاب)\s+[\d٠-٩]+$/.test(before) || /[\d٠-٩]{4}\s*هـ$/.test(before) ? m : ' على '; // «الصف ٩/أ», «١٤٤٦هـ/٢٠٢٥م»
    });
}

// an operation inside a bracket: «(س + ١)», «(٢ − ٣×س)»; not «(٣، ٤)», «(-٣)» or «f(x)»
const OPERATION = /[\d٠-٩\p{L}⁰¹²³⁴-⁹٪%°\uE022]\s*[+−\-×÷*±]\s*[\d٠-٩\p{L}\uE021√∛−-]/u;
const NUMBER_ONLY = /^\s*(?:سالب\s|[+−-])?\s*[\d٠-٩]+(?:[.٫][\d٠-٩]+)?\s*$/;
/**
 * «(٢ + ٣) × ٤» → «قوس ٢ + ٣ سكّر القوس × ٤»; «٢(س + ١)» → «٢ في قوس س + ١ سكّر القوس»; two side by
 * side → «… سكّر القوس في قوس …». From the inside out; a bracket with no operation stays as it is
 * (marked \uE021 \uE022 meanwhile, so the ones around it can be read).
 */
export function sayBrackets(text) {
  let t = String(text ?? '');
  for (let i = 0; i < 200 && /\([^()]*\)/.test(t); i += 1) {
    t = t.replace(/\(([^()]*)\)/, (m, inner, at, all) => {
      const before = all.slice(0, at);
      if (!OPERATION.test(inner) || /^\s*(?:قول|اكتب)\s/.test(inner)) { // (a «(قول …)» hint is dropped whole later)
        // «(-٣)(-٤)», «٢(٣)»: a product; «السؤال ٣(٢)» is not
        const times = NUMBER_ONLY.test(inner) && (/\uE022$/.test(before) || (/[\d٠-٩]$/.test(before) && !/(?:سؤال|تمرين|نشاط|فرع|بند|مثال|شكل|صفحة|رقم)\s*[\d٠-٩]+$/.test(before)));
        return `${times ? ' × ' : ''}\uE021${inner}\uE022`;
      }
      const open = /سك\u0651?ر القوس\s*$/.test(before) ? ' في قوس' : /(?:قوس|القوس)\s*$/.test(before) ? '' : /√\s*$/.test(before) ? ' القوس'
        : /(?:[\d٠-٩²³\uE022]|(?<![\p{L}\p{M}])[سصعxy])\s*$/u.test(before) ? ' في قوس' : ' قوس';
      return `${open} ${inner} سكّر القوس `;
    });
  }
  return t.replace(/\uE021/g, '(').replace(/\uE022/g, ')');
}

const FRACTION = `(${D}{1,2})\\s*/\\s*(${D}{1,2})(?![\\d٠-٩.,٫/]|\\s*[\\^⁰¹²³⁴-⁹⁻ⁿ])`;
/** «٣/٤» → «ثلاثة أرباع», «٢ ٣/٥» → «٢ وثلاثة أخماس»; dates (١٥/٣/٢٠٢٦) and big ones are left alone. */
export function sayFractions(text) {
  return String(text ?? '').replace(new RegExp(`(?<![\\d٠-٩.,٫/^])(${D}+)[^\\S\\n]+${FRACTION}`, 'gu'), (m, whole, a, b) => {
    if (!(num(a) < num(b))) return m;
    return `${whole} و${fractionWords(a, b) || `${a}/${b}`} `;
  }).replace(new RegExp(`(?<![\\d٠-٩.٫/^]\\s*|,)${FRACTION}`, 'gu'), (m, a, b) => {
    const w = fractionWords(a, b);
    return w ? ` ${w} ` : m;
  });
}

const UNITS = [
  // [written, singular, dual, plural] — longer first, so «سم» is not read as «م»
  ['كجم', 'كِيلُوجِرَام', 'كِيلُوجِرَامَيْن', 'كِيلُوجِرَامَات'],
  ['ملم', 'مِلِّيمِتْر', 'مِلِّيمِتْرَيْن', 'مِلِّيمِتْرَات'],
  ['سم', 'سَنْتِيمِتْر', 'سَنْتِيمِتْرَيْن', 'سَنْتِيمِتْرَات'],
  ['كم', 'كِيلُومِتْر', 'كِيلُومِتْرَيْن', 'كِيلُومِتْرَات'],
  ['جم', 'جِرَام', 'جِرَامَيْن', 'جِرَامَات'],
  ['مل', 'مِلِّيلِتْر', 'مِلِّيلِتْرَيْن', 'مِلِّيلِتْرَات'],
  ['م', 'مِتْر', 'مِتْرَيْن', 'أَمْتَار'],
];
const POWER = { '²': 0, 2: 0, تربيع: 0, '³': 1, 3: 1, تكعيب: 1 };
const ADJ = [['مُرَبَّعَيْن', 'مُرَبَّعَة'], ['مُكَعَّبَيْن', 'مُكَعَّبَة']];
const UNIT_RE = new RegExp(`(^|[^\\d٠-٩.,٫:\\p{L}])(${D}{1,3})\\s*(${UNITS.map((u) => u[0]).join('|')})(?:\\s*(²|³|تربيع|تكعيب|2|3)(?![\\d٠-٩]))?(?![\\p{L}\\p{M}\\d٠-٩:])`, 'gu');
const CLOCK = /(?:الساعة|الساعه|ساعة|ساعه)\s*$/;

/**
 * The counted unit agrees with its number: ٢ → the dual (it says the two itself), 3–10 (and
 * 103–110…) → the plural; every other number keeps the singular, as the voice already says it.
 */
export function unitAgreement(text) {
  return String(text ?? '').replace(UNIT_RE, (m, pre, num, unit, pow, at, all) => {
    if (CLOCK.test(all.slice(0, at + pre.length))) return m; // «الساعة ١٠ م» is the evening
    const n = Number(western(num));
    const k = n === 2 ? 2 : n >= 3 && n % 100 >= 3 && n % 100 <= 10 ? 3 : 0;
    if (!k) return m;
    const u = UNITS.find((x) => x[0] === unit);
    const adj = pow === undefined ? '' : ` ${ADJ[POWER[pow]][k === 2 ? 0 : 1]}`;
    return `${pre}${k === 2 ? '' : `${num} `}${u[k]}${adj}`;
  });
}

/** In a line with an equation, a lone Latin x / y / z is said as an Arabic letter name. */
export function sayLatinLetters(text) {
  const t = String(text ?? '');
  if (!/[=<>≤≥≠+×÷^²³]|[\d٠-٩]\s*[xyz](?![A-Za-z])/.test(t)) return t;
  // 5.3: a unary minus before the letter («y = -x + 2», «(-x)») is «سالب», not a «-» left to the voice
  return t.replace(/(^|[\s(=])[−-](?=[xyz](?![A-Za-z]))/g, '$1سالب ').replace(/(?<![A-Za-z])([xyz])(?![A-Za-z])/g, (m, l) => ` ${{ x: 'إكس', y: 'واي', z: 'زِد' }[l]} `).replace(/ {2,}/g, ' ');
}

/** Everything above, in order (the signs first: every other pass changes what stands beside them; fractions before units: «٣/٤ م» is three quarters of a metre). */
export function teacherMath(text) {
  return String(text ?? '').split(UNTOUCHED).map((t, i) => (i % 2 ? t : sayLatinLetters(unitAgreement(sayFractions(sayBrackets(saySigns(t))))))).join('');
}
