// Khalfoun 5.16: small repairs to what an ear wrote, before anything reads it. Only what is surely
// the ear's own habit is changed, never a word he may have meant.

// (and a ratio or a scale is written so too: «النسبة 7:10»)
const CLOCK = /(?:نسب[ةه]|تناسب|مقياس|بسط|الساع[ةه]|ساع[ةه]|الوقت|موعد|منب[هة]|ذكرني|أذان|اذان|الحص[ةه]|صباح|مساء|العصر|المغرب|الظهر|الفجر|العشاء|دوام)/u;
// his name in two pieces: «خل فون», «خلف ون»
const SPLIT_NAME = /(^|\s)(يا\s+|و)?(?:خل\s+فون|خلف\s+ون|خلفو\s+ن)(?=$|[\s،,.!؟?])/gu;
// «يا خلفون» said fast is written «يخلفون» (seen on 4 of 23 calls): at the start, or after a word of greeting
const FAST_CALL = /^((?:(?:لو\s+سمحت[ي]?|من\s+فضلك|طيب|زين|هلا|اسمع|تعال|يلا|اوكي|أوكي)\s+)?)يخلفون(?=$|[\s،,.!؟?])/u;
// his name stuck to the order after it: «خلفونمسح», «خلفونكتب» (the alef between them is swallowed)
const STUCK = /(^|\s)(يا\s*)?خلفون([\u0621-\u064a]{3,})/gu;
const SWALLOWED = /^(?:كتب|فتح|مسح|شرح|حسب|رسم|قر[اأ]|قلب|رجع|طبع|حفظ|سمع|ضغط|نزل|طلع|ختار|عطني|شتغل|نتقل|بحث|حذف|نسخ|وقف|سحب|رفع|بدا|بدأ|سكت|كمل|شوف)/u;

// Chrome's ear writes every ة as ه and drops the hamza («الشاشه», «اسئله»). His own rules do not mind,
// but the words also go into Word and onto the board as he said them, so the sure ones are spelled right.
// After «ال» a final ه is ة (a noun with «ال» cannot also carry «his»), except words that end in a real ه.
const REAL_HEH = /^[وفبكل]*(?:ه?ال|لل)(?:متجه|متشابه|تشابه|مشبه|موجه|توجه|وجوه|وجيه|شبيه|اشباه|أشباه|مشتبه|منتبه|مكروه|كريه|تافه|ترفيه|فقيه|تشويه|مشوه|تنزيه|افواه|أفواه|له|وجه|اوجه|أوجه|فقه|مياه|شبه|اتجاه|إتجاه|انتباه|إنتباه|اشتباه|توجيه|تنبيه|منبه|تشبيه|فواكه|جباه|شفاه|رفاه|اله|إله|فم|غيه|قيه|عبه|صقه|نزيه|سفيه|مشبوه)$/u;
const AL_HEH = /^([وفبك]?(?:ه?ال|لل)[\u0621-\u064a]{2,})ه$/u;
// …and the everyday words of a lesson without «ال»
const TEH = new Set(('واحده ثلاثه اربعه أربعه خمسه سته سبعه ثمانيه تسعه عشره ميه مئه مره ثانيه دقيقه ساعه سنه صفحه مساله مسأله معادله متباينه داله مشتقه نهايه بدايه نجمه دائره زاويه درجه قاعده '
  + 'نقطه خطوه شريحه صوره ورقه جمله كلمه مساحه قيمه نسبه حصه مدرسه لغه شاشه سبوره مجموعه حاسبه آله رساله نافذه طابعه سماعه مكتبه جامعه اسئله أسئله اجابه إجابه طريقه فكره تجربه نتيجه علامه اشاره إشاره '
  + 'مصفوفه متتاليه متسلسله مثلثه مربعه عشريه تربيعيه تكعيبيه خطيه سالبه موجبه صحيحه عمانيه عربيه انجليزيه إنجليزيه اسلاميه كبيره صغيره جديده سريعه قصيره طويله سهله صعبه جاهزه قائمه منفرجه حاده متساويه اسطوانه أسطوانه شبكه خريطه رسمه لعبه مسابقه جائزه قصه مقاله فقره ترجمه لحظه بسرعه سرعه قلعه بكره بيسه مدينه ولايه محافظه حراره كره طاوله قسمه عمليه خانه زياده معلومه مراجعه بطاقه').split(' '));
const PREFIXED = /^([وفبلك]|ول|وب)?(.+)$/u;
const HAMZA = new Map(Object.entries({ الى: 'إلى', او: 'أو', انا: 'أنا', انت: 'أنت', اسئله: 'أسئلة', اسئلة: 'أسئلة', الاسئله: 'الأسئلة', الاسئلة: 'الأسئلة', اول: 'أول', الاول: 'الأول', الاولى: 'الأولى', اخر: 'آخر', الاخير: 'الأخير', الاخيره: 'الأخيرة', الان: 'الآن',
  اكبر: 'أكبر', اصغر: 'أصغر', اقل: 'أقل', اربعه: 'أربعة', اربعة: 'أربعة', احمر: 'أحمر', الاحمر: 'الأحمر', بالاحمر: 'بالأحمر', اخضر: 'أخضر', الاخضر: 'الأخضر', بالاخضر: 'بالأخضر', ازرق: 'أزرق', الازرق: 'الأزرق', بالازرق: 'بالأزرق', اصفر: 'أصفر', الاصفر: 'الأصفر', بالاصفر: 'بالأصفر', اسود: 'أسود', الاسود: 'الأسود', بالاسود: 'بالأسود',
  المساله: 'المسألة', المسالة: 'المسألة', هالمساله: 'هالمسألة', مساله: 'مسألة', اجابه: 'إجابة', الاجابه: 'الإجابة', الاعداد: 'الأعداد', للاعداد: 'للأعداد', اعداد: 'أعداد', اشاره: 'إشارة', الاشاره: 'الإشارة', الاسطوانه: 'الأسطوانة', اسطوانه: 'أسطوانة', الاكسل: 'الإكسل', اكسل: 'إكسل', احسنت: 'أحسنت', احسنتم: 'أحسنتم', الاس: 'الأس', الاساس: 'الأساس', الاحصاء: 'الإحصاء', انجليزي: 'إنجليزي', الانجليزي: 'الإنجليزي', اعمده: 'أعمدة', الاعمده: 'الأعمدة', بالاعمده: 'بالأعمدة', اضلاع: 'أضلاع', الاضلاع: 'الأضلاع' }));
// «اله» is a machine only before what it is for («اله حاسبه»): «لا اله الا الله» is never touched
const MACHINE = /(^|\s)([وفبك]?(?:ال)?|لل)اله(?=\s+(?:ال)?(?:حاسب[هة]|طباع[هة]|تصوير|كاتب[هة])(?:\s|$))/gu;
// «وقسمه على ثلاثه» (divide it), «وصوره» (photograph it): after «و» these may be an order with «him», so they stay as written
const MAYBE_HIM = new Set(['قسمه', 'صوره', 'كلمه', 'قصه', 'لعبه'].flatMap((w) => [`و${w}`, `ف${w}`]));

// Right after his name an order is an order: «خلفون يفتح الآلة» was «خلفون افتح الآلة», «خلفون شغلي» was «شغّل».
const TO_HIM = /^((?:[\u0621-\u064a]+\s+){0,2}?(?:يا\s+)?خلفون)[يه]?\s+(?:[يا](فتح|كتب|مسح|رسم|حسب|ضغط|حفظ|طبع|رجع|قلب|ختار|حذف|نسخ)ي?|(شغل|سكر|كبر|صغر|وقف|روح|تعال|سجل|كمل|عيد|لون)ي)(?=\s|$|[،,.!؟?])/u;

/** The sure spellings: ة and the hamza of everyday words. */
export function spellHeard(text) {
  return String(text || '').replace(MACHINE, '$1$2آلة').replace(/[\u0621-\u064a]+/gu, (w) => {
    if (MAYBE_HIM.has(w)) return w;
    if (HAMZA.has(w)) return HAMZA.get(w);
    if (!w.endsWith('ه')) return w;
    if (AL_HEH.test(w) && !REAL_HEH.test(w)) return `${w.slice(0, -1)}ة`;
    const [, , bare] = PREFIXED.exec(w) || [];
    return TEH.has(w) || TEH.has(bare) ? `${w.slice(0, -1)}ة` : w;
  });
}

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
  // «خلف ونمسح السبورة» was «خلفون امسح السبورة»
  t = t.replace(/(^|\s)خلف\s+ون(?=([\u0621-\u064a]+))/gu, (m, before, rest) => (SWALLOWED.test(rest) ? `${before}خلفون ا` : m));
  t = t.replace(FAST_CALL, '$1يا خلفون');
  t = t.replace(STUCK, (_m, before, ya, rest) => `${before}${ya ? 'يا ' : ''}خلفون ${SWALLOWED.test(rest) ? 'ا' : ''}${rest}`);
  t = t.replace(TO_HIM, (_m, name, a, b) => `${name} ${a ? `ا${a}` : b}`);
  return spellHeard(t);
}
