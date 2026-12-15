// Khalfoun 3.32 «يرد في لمحة»: three routes for Claude when the teacher chooses «تلقائي».
//   fast  (Haiku)  - a classroom command: open, show, write, next slide, time, volume…
//   smart (Sonnet) - an explanation, a question, solving, drawing
//   best  (Opus)   - preparing: a lesson plan, a worksheet, a test, a report
// Pure: the sentence in, a route out. The switch costs a session restart, so a sentence that
// fits no route keeps the current one.

import { normalize } from './arabic.js';

const PREPARE = /(?:^|\s)(?:حضر|جهز|اعد|سو(?:ي)?|اكتب|صمم|ابن)(?:\s+(?:لي|لنا))?\s+(?:\S+\s+){0,3}(?:خط[ةه]|تحضير|ورق[ةه] عمل|اختبار|امتحان|كويز|تقرير|ملخص|خريط[ةه] ذهني[ةه]|بنك اسئل[ةه]|اسئل[ةه]|درس كامل|عرض تقديمي|وحد[ةه])/;
const PREPARE_WORDS = /(?:^|\s)(?:حضر لي|جهز لي|خط[ةه] الدرس|خط[ةه] الوحد[ةه]|توزيع المنهج|ورق[ةه] عمل|بنك اسئل[ةه])(?:\s|$)/;
const COMMAND = /^(?:يا خلفون\s+)?(?:افتح|سكر|اقفل|شغل|وقف|كمل|الشريح[ةه] (?:الجاي[ةه]|التالي[ةه]|السابق[ةه])|التالي|السابق|ارجع|كبر|صغر|علي|وطي|ارفع الصوت|نزل الصوت|كم الساع[ةه]|امسح|نظف|اخفي|بين|اعرض|روح|دور|انزل|اطلع|اضغط|حدد|انسخ|الصق|احفظ)(?:\s|$)/;
const EXPLAIN = /(?:اشرح|فسر|ليش|لماذا|كيف|وضح|حل|ارسم|مثل|قارن|وش الفرق|ما الفرق|برهن|اثبت|احسب)/;

/**
 * @param {string} text the teacher's sentence
 * @returns {'fast'|'smart'|'best'|null} null: no clear route (keep the current one)
 */
export function routeModel(text) {
  const t = normalize(String(text || '')).trim();
  if (!t) return null;
  if (PREPARE.test(t) || PREPARE_WORDS.test(t)) return 'best';
  if (COMMAND.test(t) && t.split(/\s+/).length <= 8 && !EXPLAIN.test(t)) return 'fast';
  if (EXPLAIN.test(t)) return 'smart';
  return null;
}

/** The model to use now: the route of this sentence, or the current one when it has none. */
export function nextModel(text, current = 'smart') {
  return routeModel(text) || current || 'smart';
}
