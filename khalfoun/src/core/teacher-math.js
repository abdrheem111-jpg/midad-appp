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

/** «٣/٤» → «ثلاثة أرباع»; dates (١٥/٣/٢٠٢٦), mixed numbers (٣ ١/٢) and big ones are left alone. */
export function sayFractions(text) {
  return String(text ?? '').replace(new RegExp(`(?<![\\d٠-٩.,٫/]\\s*)(${D}{1,2})\\s*/\\s*(${D}{1,2})(?![\\d٠-٩.,٫/])`, 'gu'), (m, a, b) => {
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

/** Everything above, in order (fractions before units: «٣/٤ م» is three quarters of a metre). */
export function teacherMath(text) {
  return sayLatinLetters(unitAgreement(sayFractions(sayBrackets(text))));
}
