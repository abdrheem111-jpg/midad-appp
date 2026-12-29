// Khalfoun 5.13: what the teacher says about a grade 9 / 10 lesson, understood on the PC:
//   «اشرح قانون الجيب», «اشرح لهم الميل بالرسم», «درس فيثاغورث»       → the lesson by its name
//   «اشرح كيف نحلل س² + ٥س + ٦», «مماس من نقطة تبعد ١٣ ونصف القطر ٥»   → his own question
//   while a lesson is on the card: «ما فهموا», «بطريقة ثانية», «بقصة», «فهموا», «مثال ثاني»
// Pure: it only reads; core/om-teach.js teaches.

import { askOwn, choosePlan, findLesson } from './om-teach.js';
import { wayFromWords, wantsAnotherWay } from './explain-ways.js';
import { lessonByTalk } from './om-talk.js';
import { sureLesson } from './om-idea.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const prep = (s) => String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[؟?!،,.:]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:يا )?(?:خلفون|خلفان)\s+/, '').replace(/\s+يا (?:خلفون|خلفان)$/, '');
const WAY_WORDS = /(?:^|\s)(?:بقصه|بحكايه|بالقصه|بالاشياء|بالتمر|بالتمثيل|بالرسم|برسم|برسمه|بجدول|بالجدول|بالنمط|بالمقارنه|خطوه (?:ب)?خطوه|بالخطوات|بالعكس|من الجواب|بمثال مضاد|بالاسيله|بالاسئله|باسئله|بطريقه (?:سهله|حلوه|جديده|بسيطه))(?=\s|$)/g;
const GRADE_WORDS = /(?:^|\s)(?:(?:لل|ل|ال|حق |في )?صف(?:ي)?\s+(?:ال)?(?:تاسع|عاشر|9|10)|(?:لل|ل|ال|حق )?(?:تاسع|عاشر))(?=\s|$)/g;
const gradeSaid = (t) => (/(?:^|\s)(?:لل|ل|ال)?تاسع(?=\s|$)|صف(?:ي)?\s+(?:ال)?9(?=\s|$)/.test(t) ? 9 : /(?:^|\s)(?:لل|ل|ال)?عاشر(?=\s|$)|صف(?:ي)?\s+(?:ال)?10(?=\s|$)/.test(t) ? 10 : null);
/** The way he names in words, the normalized text too («بالأسئلة», «بأسئلة», «بالقصة»). */
export const waySaid = (text) => { const t = prep(text); return wayFromWords(String(text)) || wayFromWords(t) || (/(?:^|\s)بالقصه(?=\s|$)/.test(t) ? 'story' : /(?:^|\s)باسئله(?=\s|$)/.test(t) ? 'question' : /(?:^|\s)(?:وين|ابي|ورهم|وريهم) الغلط(?=\s|$)/.test(t) ? 'example' : null); };

/** While a lesson is on the card (or was a moment ago). @returns {{op: 'another', way: string|null}|{op: 'got'}|{op: 'example'}|{op: 'part'}|{op: 'next'}|null} */
export function lessonControl(text) {
  const t = prep(text); if (!t || t.split(' ').length > 7) return null;
  if (/^(?:(?:افتح|اشرح|كمل|روح|يلا|خذ|ابدا|انتقل|نبدا|ناخذ) (?:ل|لل|علي )?)?(?:ال)?(?:جزء|فكره|موضوع) (?:ال)?(?:تالي|تاليه|ثاني|ثانيه|جاي|جايه|بعده|بعدها)$|^(?:كمل|نكمل) (?:ال)?درس$|^باقي الدرس$/.test(t)) return { op: 'part' };
  if (/^(?:(?:افتح|اشرح|كمل|روح|يلا|خذ|ابدا|انتقل|نبدا|ناخذ) (?:ل|لل|علي )?)?(?:الدرس (?:التالي|الجاي|اللي بعده)|درس (?:التالي|ثاني|غيره))$/.test(t)) return { op: 'next' };
  if (/^(?:مثال ثاني|مثال غيره|مثال اخر|غير المثال|سوال ثاني عليها|(?:عطني|اعطني|عطهم|ابي|ابغي|هات|سو|حط) (?:لي |لهم )?(?:مثال|مثالا) (?:ثاني|غيره|اخر|جديد)|(?:مثال|سوال) (?:ثاني )?(?:بارقام|بالارقام) (?:ثانيه|غيرها))$/.test(t)) return { op: 'example' };
  if (/^(?:تمام |ممتاز |حلو |ايوه |ايه |خلاص )?(?:فهموا|فهموها|فهمو|فهمناها|فهمنا|وضحت|واضحه|صارت واضحه|الحين فهموا|كلهم فهموا|فهموا كلهم)(?: خلاص| تمام| الحين)?$/.test(t)) return { op: 'got' };
  const way = waySaid(text);
  if (way && /^(?:(?:اشرح|اشرحها|اشرحه|اعد|اعدها|عيد|عيدها|وضح|وضحها|جرب|جربها|سوها|حلها|وريهم|ورهم|وريني|ممكن|ابيها|ابغيها|الحين|طيب|زين|لهم|لي|لنا|تشرحها|الشرح|شرح|ها|ياها|اياها|الغلط|وين)\s*)*(?:بقصه|بحكايه|بالقصه|بالاشياء|بالتمر|بالتمثيل|مثلها|بالرسم|برسم|ارسمها|بجدول|بالجدول|بالنمط|بالمقارنه|قارن|خطوه (?:ب)?خطوه|بالخطوات|بالعكس|من الجواب|بمثال مضاد|بالاسيله|بالاسئله|باسئله|اسالهم|الغلط)(?:\s+(?:لهم|لو سمحت|الحين|احسن))?$/.test(t)) return { op: 'another', way };
  if (wantsAnotherWay(t) || /^(?:(?:لا )?ما (?:فهموا|فهمو|فهموها|فهمنا|فهمناها|وضحت|وصلتهم|وصلت)(?: (?:لهم|لين الحين|للحين|عليهم|زين))?|(?:اشرحها|عيدها|اعدها|عيد الشرح|اشرح)(?: لهم)? (?:مره ثانيه|من جديد|بطريقه ثانيه|بطريقه غير|باسلوب ثاني|بشكل ثاني|ابسط|اسهل)|(?:طريقه|اسلوب) (?:ثاني|ثانيه|غير|غيرها|ابسط|اسهل)|بسطها(?: لهم)?|غير الطريقه|جرب طريقه ثانيه)$/.test(t)) return { op: 'another', way: null };
  return null;
}

const OPENER = String.raw`(?:(?:ممكن|تقدر|لو سمحت|ابيك|ابغيك|ابي|ابغي|ابغا|اليوم|الحين|يلا|خلنا|خلينا|بنبدا|ناخذ|بناخذ|نبدا|خذ لهم|تعال|عيد|اعد)\s+)*`;
const TEACH = new RegExp(String.raw`^${OPENER}(?:(?:اشرح|تشرح|نشرح|اشرحلي|اشرحلهم|وضح|توضح|فهم|تفهم|فهمهم|علم|تعلم|علمهم|درس|درسهم|تدرس|شرح|سو شرح|سوي شرح)(?:هم|ني)?|(?:افتح|شغل|ابدا|نبدا|اعطني|عطني|عطهم|وريهم|وريني)(?:\s+(?:لي|لنا|لهم|ب))*\s+(?:ب)?(?:ال)?(?:درس|شرح|موضوع))(?:\s+(?:لي|لنا|لهم|للطلاب|للطلبه|للصف|الطلاب|درس|الدرس|شرح|موضوع|الموضوع|عن|في|مثال علي|مثال عن))*\s+(.+)$`);
const EXTRA = /(?:^|\s)(?:للصف|من الكتاب|من المنهج|حق المنهج|الحين|اليوم|بسرعه|بسرعة|لو سمحت|مع امثله|مع مثال|بمثال|بامثله|من البدايه|من الاول|من جديد|مره ثانيه|شوي شوي|قدامهم|قدام الطلاب|علي الشاشه|علي السبوره|مع التمثيل|كيف|زين|بالتفصيل|باختصار)(?=\s|$)/g;
const NOUN = /^(?:درس|موضوع|شرح)\s+(.+)$/;
/**
 * A lesson of the books by its name (sure: said in class without his name, so «درس الزوايا» alone may be his talk to the pupils). The hour's own grade first; a name that is only in the other grade is found there.
 * Or by what he says about it («اشرح لهم ليش نجمع الأسس يوم نضرب»): then `told` is true (core/om-talk.js).
 * @returns {{op: 'lesson', key: string, topic: string|null, way: string|null, score: number, told?: boolean}|null}
 */
export function lessonByName(text, o = {}) { return named(text, o) || told(text, o); }
function told(text, { grade = null, sure = false } = {}) {
  const t = prep(text); if (sure && !/(?:^|\s)(?:\S*شرح|وضح|بين|ارسم|سو|سوي|\S*عط|خبر|\S*ور|\S*ري|فهم|\S*علم|مثل|هات)(?: ?لهم|هم)(?=\s|$)/.test(t)) return null; // «لهم»: he is talking to Khalfoon about the class
  const said = gradeSaid(t); if (!said && grade && grade !== 9 && grade !== 10) return null; const r = !PAST.test(t) && lessonByTalk(t.replace(GRADE_WORDS, ' ').replace(/\s+/g, ' ').trim(), { grade: said || grade }); if (!r || ownQuestion(text, { grade })) return null;
  return { op: 'lesson', key: r.key, topic: r.topic, way: waySaid(text) || r.way, score: 0.8, told: true };
}
function named(text, { grade = null, sure = false } = {}) {
  const t = prep(text); if (!t || t.length > 90) return null; if (sure && /^(?:درس|شرح|موضوع)\s/.test(t)) return null; const m = TEACH.exec(t) || NOUN.exec(t); if (!m) return null;
  const said = gradeSaid(t); if (!said && grade && grade !== 9 && grade !== 10) return null; // this hour's class is in another grade
  const rest = m[1].replace(GRADE_WORDS, ' ').replace(WAY_WORDS, ' ').replace(EXTRA, ' ').replace(EXTRA, ' ').replace(/\s+/g, ' ').trim();
  if (!rest || /[\dxy=]/.test(rest.replace(/90|180/g, '')) || /(?:^|\s)[سص](?=\s|$)/.test(rest)) return null;
  const f = (said && findLesson(rest, { grade: said })) || (!said && grade && findLesson(rest, { grade })) || (!said && findLesson(rest)) || null; if (!f) return null;
  return { op: 'lesson', key: f.lesson.key, topic: f.topic, way: waySaid(text), score: f.score };
}

const EXPLAIN = /(?:^|\s)(?:اشرح\S*|وضح\S*|شرح|كيف|شلون|خطوات|خطوه (?:ب)?خطوه|علم(?:ني|هم|نا)|فهم(?:ني|هم|نا)|وري(?:ني|هم|نا)|ورهم|بين (?:لي|لهم|لنا)|مثل(?:ها)? لهم|ارسم لهم)(?=\s|$)/;
// a question («كم …», «وش …», «احسب …» anywhere) or an order that starts with maths; «اكتب» only for a form of a number or a rule, never for typing
const ASKS = /(?:^|\s)(?:(?:بين|برهن|برهنوا|اثبت|اثبتوا|تاكد) (?:لي |لهم )?(?:من )?ان\S*|الحد العام|(?:اوليه|ثانويه|منفصله|متصله|نوعيه|كميه|موجب|سالب|طردي|عكسي|زوجي|فردي|متوازيين|متطابقين|متشابهين) ولا|كم|وين|متي|بكم|اي (?:من|واحد|عدد|الاعداد)|ايهم|ايها|وش|ايش|شو|هل|ولا لا|ما (?:هو|هي|مجموع|الفرق|الزاويه|عوامل|سعر|قيمه|قياس|احتمال|طول|مساحه|ميل|محيط|حجم|ناتج|عدد|نسبه|معادله)|قيمه|اوجد\S*|احسب\S*|حسب|جد|طلع|طلعوا|لقي|استنتج|حلها|حله|ابي|ابغي|نبي|عطني|اعطني)(?=\s|$)/;
const ORDER = /^(?:(?:ممكن|يلا|الحين|طيب|زين|خلنا|خلينا|نبي|ابيك|ابغيك|ابي|ابغي|ابغا|تقدر|لو سمحت|عطني|اعطني|هات|سوال سريع)\s+)*(?:حل|حلل|حللي|نحل|نحلل|بسط|فك|فكك|اختصر|قرب|حول|ارسم|مثل|عوض|رتب|قسم|وزع|قدر|اجعل|خل|نقص|زد|زيد|اكمل|كمل|نظم|ظلل|صنف|انشي|اثبت|تحقق|قارن|نوجد|نحسب|احتمال|اجمع|اطرح|اضرب|اعد|انقص|كون|مثلوا|جزء|وضح|انشئ|انشي|انشاء|اكتب(?=\s.*(?:صوره|صيغه|علمي|كسر|عشري|نسبه|معادله (?:ال)?(?:مستقيم|خط|محور)|بدلاله|عباره|مربع|متجه|ابسط|الحد|حد|عوامل|مضاعفات|اوليه|الاوليه|جبريه|جبري|حدها|حدود|التكرار|تكراري)))(?=\s|:|$)/;
const MATHS = /[=<>]|(?:^|\s)(?:ال)?(?:يساوي|اكبر من|اصغر من|ميل|محيط|مساحه|حجم|احتمال|جذر|وتر|زاويه|قوس|قطاع|منتصف|انعكاس|بالانعكاس|دوران|بالدوران|الحد|هندسيه|حسابيه|مقابلها|ظلها|تربيع|بالميه|متوسط|وسيط|منوال|ميله|المشترك|مجموع|متتاليه|تكراري|التكرار|متطابقين|متشابهين|ارتباط|بيانات)(?=\s|$)/;
const PC = /(?:^|\s)(?:ال)?(?:وورد|بوربوينت|قوقل|جوجل|google|اكسل|مفكره|شاشه|يوتيوب|متصفح|ملف|موقع|رابط|بالاخضر|بالاحمر|بالازرق)(?=\s|$)|^(?:اكتب|خلاص|ابحث|افتح|سكر|شغل|الصق|انسخ|حدد|اعكس|دور|ازح|انقل|كبر|صغر)\S*(?:\s+\S+)*\s+(?:السبوره|سبوره|حول|لليمين|لليسار)(?=\s|$)|^(?:خلاص|ابحث|افتح|سكر|شغل|الصق|انسخ|اعكس|دور)\S*\s|\[\S+\]/;
/** Talk about who answered or what we did, not a question to work out («منو اللي جاوب أمس على سؤال جذر ٧٢»). */
const PAST = /(?:^|\s)(?:(?:(?:منو|مين) (?:هو )?(?:اللي |ال)?|من (?:هو )?اللي )(?:جاوب|حل|غاب|قال|سال|طلع|شارك|كتب)|جاوب|غاب|شارك|سوينا|اخذنا|شرحنا|حلينا|خلصنا)\S*(?=\s|$)/;
/** Words of a program, a file or the screen (the size of a screen is maths). */
const forPC = (t) => PC.test(/تتناسب|يتناسب|(?:مساحه|قياس|قطر|ابعاد|طول|عرض) (?:ال)?شاشه/.test(t) ? t.replace(/(?:ال)?شاشه/g, ' ') : t);
/** Is it a question to work out, or an order to explain one? (not an order for the PC, not talk about who answered) @returns {{t: string, way: string|null, ex: boolean}|null} */
function asking(text, { explain = false, sure = false, bare = false } = {}) {
  const t = prep(text); if (!t || t.length > 240 || PAST.test(t)) return null; const way = waySaid(text); const ex = EXPLAIN.test(t) || Boolean(way);
  if (explain && !ex) return null; if (!ex && !ASKS.test(t) && !ORDER.test(t) && !(bare && MATHS.test(t))) return null; if (forPC(t) || /(?:^|\s)اكتب\S*\s+(?:لي |لهم )?(?:ال)?(?:معادله|معادلات|عباره(?! جبريه)|تمرين|سؤال|عنوان)(?=\s|$)(?!\s+(?:ال)?(?:مستقيم|خط|مماس))/.test(t) || /(?:^|\s)(?:ال)?درس\s+(?:رقم\s+)?\d/.test(t) || /(?:^|\s)(?:ال)?(?:اسئله|اسيله|تمارين|فقرات|صفحات)\s+\d/.test(t) || /\n/.test(String(text).trim())) return null;
  if (sure && !/^(?:(?:ممكن|يلا|الحين|طيب)\s+)?(?:اشرح|وضح|حل|حلل|بسط|اوجد|احسب|ارسم|فك|عوض|قرب|وريهم|ورهم|وريني|حول|قسم|اكتب)/.test(t)) return null;
  return { t, way, ex };
}
/**
 * His own question on his own numbers, when a topic of the two books reads it. What comes out is NOT said to him by itself: some
 * sentences are read wrong (44 of 409 new ones, 5.13), so it only names the lesson (lessonOfAsk) and is shown when Claude's own answer agrees.
 * o.explain: only when he asks for it to be explained · o.sure: said in class without his name
 * · o.bare: surely said to Khalfoun (typed, or with his name), so «محيط دائرة قطرها ١٤» needs no «كم»
 * @returns {{op: 'own', topic, params, lesson, key, plan, answer, explain: boolean}|null}
 */
export function ownQuestion(text, { grade = null, ...o } = {}) {
  const a = asking(text, o); if (!a) return null;
  const r = askOwn(text, { grade: gradeSaid(a.t) || grade, way: a.way }); return r ? { op: 'own', explain: a.ex, ...r } : null;
}

/** «اكتب ٧٥٫٢ بالصيغة العلمية», «قرب ٢٣٦٩٦ لأقرب ألف»: an order whose words are a form to work out, not text to type or a button to press. */
const FORM = /^(?:(?:ممكن|يلا|الحين|طيب|زين|نبي|ابيك|ابي|ابغي|لو سمحت)\s+)*(?:(?:اكتب|خل|حول|عبر|رتب|كمل|حط)\S*\s.*(?:(?:ب|في |علي )(?:ال)?(?:صيغه|صوره|شكل|دلاله)|(?:^|\s)ك(?:كسر|عدد|ناتج|نسبه)(?=\s|$)|(?:ال)?عوامل|مضاعفات|(?:ال)?اوليه|(?:ال)?حد (?:ال)?(?:عام|نوني)|حدود|عباره جبريه|من (?:ال)?(?:اصغر|اكبر)|تصير صحيحه)|قرب\S*\s.*(?:لاقرب|منزل|معنوي)|قدر\s+(?:ناتج\s+)?(?:ميل\s|-?\d))/;
/** Other jobs whose sentence can hold the word of a lesson. */
const JOB = /(?:رقم|عدد|طالب|اسم|سؤال|سوال) عشوايي|عشوائي (?:من|بين)|(?:رقم|طالب|اسم) عشوائي|^(?:(?:افتح|شغل|سكر|اقفل|ذكر\S*|ابحث|دور|شيك|ارسل|احفظ|انسخ|الصق|اطبع|حدد|ظلل (?:ال)?(?:سطر|كلمه)|خانه|سجل|صور)(?=\s)|(?:سو|سوي|جهز|صمم|حضر|حضري)\S* (?:لي |لهم )?(?:ال)?(?:مسابقه|كويز|اختبار|ورقه|عرض|تحضير|درجات|تقرير|جدول (?:ال)?حصص))|(?:^|\s)(?:ال|لل|بال)?(?:حاسبه|خانه|عنوان|ملف|برنامج|حركه (?:ال)?نص|شمسيه|https?|screen_text|موقت|غياب|حضور|فريق|حصه|تلفون|جوال (?!ب|سعر)|اسامي|اسماء)(?=\s|$|:)/;
const plain = (t) => t.replace(GRADE_WORDS, ' ').replace(/\s+/g, ' ').trim();
/**
 * The lesson a free question (or «اشرح لهم ليش …») belongs to, for the line that goes to Claude with it (core/om-idea.js); null when it is
 * not sure, or this hour's class is not grade 9 or 10. own: the same question worked out here, kept until Claude has its own answer.
 * @returns {{key: string, topic: string, way: string|null, own: object|null}|null}
 */
export function lessonOfAsk(text, { grade = null } = {}) {
  const t = prep(text); if (!t || t.length > 300 || PAST.test(t) || forPC(t) || (JOB.test(t) && !FORM.test(t)) || /(?:^|\s)(?:ال)?درس (?:رقم )?(?:ال)?(?:\d|اول|ثاني|ثالث|رابع|خامس|سادس|سابع|واحد|اثنين|ثلاث|اربع|خمس|سته|سبع)/.test(t)) return null;
  const said = gradeSaid(t); if (!said && grade && grade !== 9 && grade !== 10) return null; const g = said || grade;
  const own = ownQuestion(text, { grade, bare: true }); const told = own ? null : lessonByTalk(plain(t), { grade: g });
  const q = asking(text, { bare: true }) || (FORM.test(t) && { ex: false }); // (a sentence that asks nothing needs more to go by, and one word is not enough to ask about)
  const f = sureLesson(text, { grade: g, read: own || (told && { ...told, told: true }), weight: q ? 0 : 8, words: q?.ex || /\d|(?:^|\s)[سص](?=\s|$)|[=<>^]/.test(t) ? 1 : 2 }); return f ? { ...f, way: waySaid(text) || told?.way || null, own: own && own.key === f.key ? own : null } : null;
}

/**
 * Surely a question of maths to work out (or a lesson he wants explained in his words), so it is Claude's, before the older orders of
 * the page can take it: «اكتب ٧٥٫٢ بالصيغة العلمية» is not text to type, «… بسرعة ٥٠ كم في الساعة، كم ساعة تاخذ؟» is not «كم الساعة».
 */
export function mathsAsk(text, { grade = null, sure = false } = {}) {
  const t = prep(text); if (!t || PAST.test(t) || JOB.test(t) && !FORM.test(t) || forPC(t) || /^(?:ا)?رسم\S* (?!.*(?:تربيع|\^|²|³|=|يساوي))/.test(t)) return false;
  const form = FORM.test(t) && /[\dسص]/.test(t); const q = asking(text, { sure }); if (!form && !(q && (q.ex || /[\d=<>]/.test(t) || MATHS.test(t)))) return false; if (sure && !q) return false;
  const n = (t.match(/\d+(?:\.\d+)?/g) || []).length; const w = t.split(' ').length; if (form || (!q.ex && ((n > 1 && w > 6) || (n && w > 10)))) return true; // (a story with its numbers and a question)
  return Boolean(lessonOfAsk(text, { grade }));
}

/** For the memory of use (main/learn): the way and the move that fit the lesson this sentence is about, or null when it is not sure. */
export function lessonWay(text, grade = null) {
  const own = ownQuestion(text, { grade, bare: true }); if (own) return { way: own.plan.way, act: own.plan.act, lesson: own.key };
  const by = lessonByName(text, { grade }); const plan = by && choosePlan(by.key, { topic: by.topic, way: by.way }); return plan ? { way: plan.way, act: plan.act, lesson: by.key } : null;
}

const PLACE = /(?:^|\s)(?:(?:في |من |ب)?(?:ال)?درس(?: رقم)?(?: \d{1,2}(?:\s*(?:-|\/|علي|شرطه|\s)\s*\d{1,2})?| (?:ال)?(?:اول|ثاني|ثالث|رابع|خامس|سادس|سابع|اخير))?|(?:اول|ثاني|ثالث|رابع|خامس|سادس|سابع|اخر) درس|(?:في |من |ب)?(?:ال)?وحده(?: رقم)?(?: \S+(?: عشره?)?)?|(?:في |من |ب)?(?:ال)?فصل (?:ال)?(?:اول|ثاني|1|2)|(?:من )?كتاب|(?:لل|ل|ال)?رياضيات)(?=\s|$)/g;
const AROUND = /^(?:اشرح\S*|وضح\S*|افتح\S*|شغل|ابدا|نبدا|ناخذ|بناخذ|خلنا|خلينا|علم\S*|فهم\S*|وريني|وريهم|ورهم|عطني|عطهم|ابي|ابغي|اليوم|الحين|ممكن|تقدر|لو|سمحت|يلا|لي|لنا|لهم|للطلاب|للصف|وش|ايش|شو|كم|دروس|دروسها|في|فيها|من|عن|شرح|موضوع|عندنا|واحد|اثنين|ثلاثه|اربعه|خمسه|سته|سبعه)$/;
/** Is the sentence only an address and a wish to see it? («اكتب العنوان: الدرس الأول، الوحدة الثانية», «سو ورقة عمل لدرس ٤-٢» are other jobs.) */
export function onlyAddress(text) {
  const t = prep(text).replace(/[«»"():]/g, ' ').replace(GRADE_WORDS, ' ').replace(WAY_WORDS, ' ').replace(EXTRA, ' ');
  return t.replace(PLACE, ' ').replace(PLACE, ' ').split(/\s+/).filter((w) => w && !AROUND.test(w)).length === 0;
}
