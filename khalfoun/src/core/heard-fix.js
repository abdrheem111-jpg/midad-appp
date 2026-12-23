// Khalfoun 5.16: small repairs to what an ear wrote, before anything reads it. Only what is surely
// the ear's own habit is changed, never a word he may have meant.

const CLOCK = /(?:الساع[ةه]|ساع[ةه]|الوقت|موعد|منب[هة]|ذكرني|أذان|اذان|الحص[ةه]|صباح|مساء|العصر|المغرب|الظهر|الفجر|العشاء|دوام)/u;
// his name in two pieces: «خل فون», «خلف ون»
const SPLIT_NAME = /(^|\s)(يا\s+|و)?(?:خل\s+فون|خلف\s+ون|خلفو\s+ن)(?=$|[\s،,.!؟?])/gu;
// «يا خلفون» said fast is written «يخلفون» (seen on 4 of 23 calls): at the start, or after a word of greeting
const FAST_CALL = /^((?:(?:لو\s+سمحت[ي]?|من\s+فضلك|طيب|زين|هلا|اسمع|تعال|يلا|اوكي|أوكي)\s+)?)يخلفون(?=$|[\s،,.!؟?])/u;
// his name stuck to the order after it: «خلفونمسح», «خلفونكتب» (the alef between them is swallowed)
const STUCK = /(^|\s)(يا\s*)?خلفون([\u0621-\u064a]{3,})/gu;
const SWALLOWED = /^(?:كتب|فتح|مسح|شرح|حسب|رسم|قر[اأ]|قلب|رجع|طبع|حفظ|سمع|ضغط|نزل|طلع|ختار|عطني|شتغل|نتقل|بحث|حذف|نسخ|وقف|سحب|رفع|بدا|بدأ|سكت|كمل|شوف)/u;

/**
 * @param {string} text
 * @returns {string}
 */
export function cleanHeard(text) {
  let t = String(text ?? '').normalize('NFC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  // «سبعة وعشرة» is written as a time: 7:10 (also ٧:١٠)
  if (!CLOCK.test(t)) t = t.replace(/(^|\s)([\d٠-٩]{1,2}):([\d٠-٩]{2})(?=$|[\s،,.!؟?])/gu, '$1$2 و$3');
  t = t.replace(SPLIT_NAME, (_m, before, ya) => `${before}${ya ? (ya.startsWith('يا') ? 'يا ' : 'و') : ''}خلفون`);
  t = t.replace(FAST_CALL, '$1يا خلفون');
  t = t.replace(STUCK, (_m, before, ya, rest) => `${before}${ya ? 'يا ' : ''}خلفون ${SWALLOWED.test(rest) ? 'ا' : ''}${rest}`);
  return t;
}
