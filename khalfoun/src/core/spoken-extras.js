// 3.24 «روح عُمانية»: what the voice used to read wrong in a lesson (research report 04), fixed
// before the rest of the preparation (core/voice-text.js prepareForTTS). Each rule is narrow and
// works only in the context that makes it certain: Omani money, Gulf times, ordinals after «الصف»,
// duals, list markers, a few symbols and grouping words in maths, and «قطر» as a diameter.
// Pure text; numbers it doesn't own are left as digits for numbersToWords.

import { numberWords } from './voice-text.js';

const L = 'ء-ي';
const notL = `(?![${L}\\p{M}])`;
const MARK_DIAMETER = ''; // put back as «قُطْر» after the word pass (a private-use sign: not a letter)
export const DIAMETER = 'قُطْر';

const ORD_M = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
const ORD_F = ['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة', 'الحادية عشرة', 'الثانية عشرة'];
const LIST = ['', 'أولاً', 'ثانياً', 'ثالثاً', 'رابعاً', 'خامساً', 'سادساً', 'سابعاً', 'ثامناً', 'تاسعاً', 'عاشراً'];
const FEW_F = ['', '', '', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع', 'عشر'];
// plurals in «ات» of a masculine word: they keep «خمسة» (خمسة حيوانات)
const MASC_AT = new Set(['حيوانات', 'نباتات', 'امتحانات', 'اختبارات', 'مطارات', 'ملفات', 'بيانات', 'تمرينات', 'حسابات', 'مشروعات', 'جبالات', 'اجتماعات', 'مستويات', 'ريالات', 'سجلات', 'مقالات', 'تقارير']);

/** Units that have a dual («دقيقتين») and a feminine count. */
const UNITS = {
  دقيقة: { two: 'دقيقتين', fem: true, plural: 'دقايق' }, دقيقه: { two: 'دقيقتين', fem: true, plural: 'دقايق' },
  ساعة: { two: 'ساعتين', fem: true, plural: 'ساعات' }, ساعه: { two: 'ساعتين', fem: true, plural: 'ساعات' },
  يوم: { two: 'يومين', fem: false, plural: 'أيام' }, أسبوع: { two: 'أسبوعين', fem: false, plural: 'أسابيع' },
  شهر: { two: 'شهرين', fem: false, plural: 'شهور' }, سنة: { two: 'سنتين', fem: true, plural: 'سنوات' }, سنه: { two: 'سنتين', fem: true, plural: 'سنوات' },
  ريال: { two: 'ريالين', fem: false, plural: 'ريالات' }, درجة: { two: 'درجتين', fem: true, plural: 'درجات' }, درجه: { two: 'درجتين', fem: true, plural: 'درجات' },
  صفحة: { two: 'صفحتين', fem: true, plural: 'صفحات' }, صفحه: { two: 'صفحتين', fem: true, plural: 'صفحات' },
  حصة: { two: 'حصتين', fem: true, plural: 'حصص' }, حصه: { two: 'حصتين', fem: true, plural: 'حصص' },
  سؤال: { two: 'سؤالين', fem: false, plural: 'أسئلة' }, طالب: { two: 'طالبين', fem: false, plural: 'طلاب' },
};

/** «ريالين», «ثلاثة ريالات», «ريال واحد»: a count said with its noun. */
export function countNoun(n, singular, { two, fem, plural }) {
  if (n === 1) return `${singular} ${fem ? 'وحدة' : 'واحد'}`;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${fem ? FEW_F[n] : numberWords(n)} ${plural}`;
  return `${numberWords(n)} ${singular}`;
}

/** Omani money: «٢٫٥٠٠ ر.ع» → «ريالين وخمس مئة بيسة» (1 rial = 1000 baisa). */
export function omaniMoney(rials, baisa) {
  const r = Number(rials); const b = Number(baisa);
  const parts = [];
  if (r) parts.push(countNoun(r, 'ريال', UNITS.ريال));
  if (b) parts.push(b === 1 ? 'بيسة وحدة' : b === 2 ? 'بيستين' : b <= 10 ? `${FEW_F[b]} بيسات` : `${numberWords(b)} بيسة`);
  return parts.length ? parts.join(' و') : 'صفر ريال';
}

const hourAfter = (h) => (h % 12) + 1;

/**
 * Lesson text fixed for a voice, before shortcuts and maths are read.
 * @param {string} text
 */
export function spokenExtras(text) {
  let t = String(text ?? '');
  if (!t) return '';
  t = t.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  t = t.replace(/(\d)٬(?=\d{3})/g, '$1'); // the Arabic thousands sign
  // money: «2.500 ر.ع» / «2.500 ريال عماني» (three digits after the point are baisa)
  t = t.replace(new RegExp(`(\\d+)[.٫](\\d{3})\\s*(?:ر\\.\\s*ع\\.?|ريال(?:\\s*(?:عماني|عُماني))?)${notL}`, 'gu'), (m, r, b) => omaniMoney(r, b));
  // Gulf times: :20 وثلث, :40 إلا ثلث and :45 إلا ربع of the next hour
  t = t.replace(/(?<![\d:.])(\d{1,2}):(20|40|45)(?![\d:])/g, (m, h, mm) => {
    const hour = Number(h);
    if (hour > 24) return m;
    if (mm === '20') return `${numberWords(hour)} وثلث`;
    return `${numberWords(hourAfter(hour))} إلا ${mm === '40' ? 'ثلث' : 'ربع'}`;
  });
  // a ratio «3:4» / «3 : 4» (a time has two digits after the colon and no spaces)
  t = t.replace(/(?<![\d:])(\d+)\s+:\s+(\d+)(?![\d:])|(?<![\d:])(\d+):(\d)(?![\d:])/g, (m, a, b, c, d) => `${a ?? c} إلى ${b ?? d}`);
  // three or more digits after a point: said digit by digit (٣٫١٤١٥٩)
  t = t.replace(/(\d)[.٫](\d{3,})(?!\d)/g, (m, i, f) => `${i} فاصلة ${[...f].map((x) => numberWords(Number(x))).join(' ')}`);
  // units with words: °م / °C, كم/س, م/ث
  t = t.replace(/°\s*(?:م|س|C)(?![\p{L}\p{M}])/gu, ' درجة مئوية').replace(/°\s*F(?![\p{L}])/gu, ' درجة فهرنهايت');
  t = t.replace(/(\d)\s*كم\s*\/\s*(?:س|ساعة|ساعه)(?![\p{L}\p{M}])/gu, '$1 كيلومتر في الساعة').replace(/(\d)\s*م\s*\/\s*ث(?![\p{L}\p{M}])/gu, '$1 متر في الثانية');
  // chemistry: a small table read the way teachers say it
  const CHEM = { H2O: 'إتش تو أو', CO2: 'سي أو تو', O2: 'أو تو', H2: 'إتش تو', NaCl: 'صوديوم كلورايد', CH4: 'ميثان' };
  t = t.replace(/(?<![A-Za-z\d])(H2O|CO2|O2|H2|NaCl|CH4)(?![A-Za-z\d])/g, (m) => CHEM[m]);
  // maths words: absolute value, grouping, and symbols that were read as nothing
  t = t.replace(/\|\s*([^|\n]{1,24}?)\s*\|/g, ' القيمة المطلقة للعدد $1 ');
  t = t.replace(/\)\s*(?:²|\^\s*2(?!\d))/g, ')، الكل تربيع ').replace(/\)\s*(?:³|\^\s*3(?!\d))/g, ')، الكل تكعيب ');
  t = t.replace(/\)\s*(?:([⁴-⁹])|\^\s*([4-9])(?!\d))/g, (m, a, b) => `)، الكل أس ${a ? '⁴⁵⁶⁷⁸⁹'.indexOf(a) + 4 : b} `);
  t = t.replace(/(?<![\p{L}\d)])([³⁴⁵])√/gu, (m, n) => ` الجذر ${{ '³': 'التكعيبي', '⁴': 'الرابع', '⁵': 'الخامس' }[n]} `);
  t = t.replace(/(\d)\s*\((?=[^)]*[+\-−])/g, '$1 في قوس (');
  t = t.replace(/√\s*\((?=[^)]*[+\-−×*/])/g, ' جذر القوس (').replace(/∛\s*/g, ' الجذر التكعيبي ');
  const SYMBOLS = { '∴': ' إذن ', '∵': ' لأن ', '→': ' يعطي ', '⟹': ' يعطي ', '⇒': ' يعطي ', '∈': ' ينتمي إلى ', '∉': ' لا ينتمي إلى ', '∠': ' الزاوية ', 'Δ': ' دلتا ', '≈': ' يساوي تقريباً ', '∥': ' يوازي ', '⊥': ' عمودي على ', '∪': ' اتحاد ', '∩': ' تقاطع ', '⊂': ' مجموعة جزئية من ', '∅': ' المجموعة الخالية ', '∫': ' تكامل ', '∑': ' مجموع ' };
  t = t.replace(/[∴∵→⟹⇒∈∉∠Δ≈∥⊥∪∩⊂∅∫∑]/g, (c) => SYMBOLS[c]);
  // a numbered list said as «أولاً، ثانياً»
  t = t.replace(/(^|\n)[ \t]*(\d{1,2})\s*[).](?!\d)\s+/g, (m, pre, n) => (LIST[Number(n)] ? `${pre}${LIST[Number(n)]}، ` : m));
  // ordinals after the class, lesson, unit… («الصف 7» الصف السابع, «الوحدة 3» الوحدة الثالثة)
  t = t.replace(new RegExp(`(^|[^${L}])(ال)?(صف|درس|فصل|قرن|اسبوع|أسبوع|جزء|مستوى|وحدة|وحده|حصة|حصه|مرة|مره)\\s+(\\d{1,2})(?![\\d.٫:/]|\\s+شرطة)`, 'gu'), (m, pre, al, w, n) => {
    const k = Number(n);
    const fem = /^(?:وحدة|وحده|حصة|حصه|مرة|مره)$/.test(w);
    const ord = (fem ? ORD_F : ORD_M)[k];
    if (!ord || !al) return m;
    return `${pre}${al}${w} ${ord}`;
  });
  // counts with a noun: duals and the feminine 3 to 10
  t = t.replace(new RegExp(`(?<![\\d.٫,])(\\d{1,2})\\s+([${L}]+)${notL}`, 'gu'), (m, n, w) => {
    const k = Number(n);
    const unit = UNITS[w];
    if (unit && (k === 1 || k === 2)) return countNoun(k, w, unit);
    if (k >= 3 && k <= 10 && /ات$/.test(w) && w.length > 3 && !MASC_AT.has(w)) return `${FEW_F[k]} ${w}`;
    return m;
  });
  // «قطر» is a diameter only next to a circle or in «نصف قطر»; otherwise it is the country
  t = t.replace(new RegExp(`(نصف|نص)\\s+قطر(?=ها|ه|${notL})`, 'gu'), `$1 ${MARK_DIAMETER}`);
  t = t.replace(new RegExp(`(^|[^${L}])قطر(?=\\s+(?:الدائرة|الدائره|الدايرة|الكرة|الكره|المربع|المستطيل|الشكل|القاعدة|القاعده))`, 'gu'), `$1${MARK_DIAMETER}`);
  return t;
}

/** After the word pass: the diameter marks become «قُطْر». */
export function restoreDiameter(text) {
  return String(text ?? '').replace(new RegExp(`${MARK_DIAMETER}(ها|ه)?`, 'gu'), (m, s) => `${DIAMETER}${s || ''}`);
}
