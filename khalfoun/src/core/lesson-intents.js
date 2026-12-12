// Khalfoun 3.18: the lesson library by voice, without Claude. Pure.
//   «وريني دروس الصف السابع» / «افتح مكتبة الدروس» / «دروس الكسور»          → browse
//   «اشرح درس نظرية فيثاغورس» / «افتح درس المتباينات للصف التاسع»            → open (the topic's first lesson)
//   «درس عشوائي في الكسور» / «اعطني درس عشوائي للصف الثامن»                  → random
//   while a lesson plays: «الدرس التالي» / «درس ثاني» / «مثال ثاني»          → next (same topic, next parameters)
// Works on normalized text (normalize(): ة→ه، ى→ي، أ→ا) or raw text (it normalizes lightly itself).

const ORD = [
  [/(?:^|\s)(?:الثاني عشر|ثاني عشر|الثاني عشره|12)(?=\s|$)/, 12], [/(?:^|\s)(?:الحادي عشر|حادي عشر|الحاديه عشر|11)(?=\s|$)/, 11],
  [/(?:^|\s)(?:العاشر|عاشر|10)(?=\s|$)/, 10], [/(?:^|\s)(?:التاسع|تاسع|9)(?=\s|$)/, 9], [/(?:^|\s)(?:الثامن|ثامن|8)(?=\s|$)/, 8],
  [/(?:^|\s)(?:السابع|سابع|7)(?=\s|$)/, 7], [/(?:^|\s)(?:السادس|سادس|6)(?=\s|$)/, 6], [/(?:^|\s)(?:الخامس|خامس|5)(?=\s|$)/, 5],
  [/(?:^|\s)(?:الرابع|رابع|4)(?=\s|$)/, 4], [/(?:^|\s)(?:الثالث|ثالث|3)(?=\s|$)/, 3], [/(?:^|\s)(?:الثاني|ثاني|2)(?=\s|$)/, 2], [/(?:^|\s)(?:الاول|اول|1)(?=\s|$)/, 1],
];
const AR = '٠١٢٣٤٥٦٧٨٩';

function prep(text) {
  return String(text || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => AR.indexOf(d))
    .replace(/[؟?!،,.:]/g, ' ').replace(/^(?:يا )?(?:خلفون|خلفان)\s+/, '').replace(/\s+يا خلفون$/, '').replace(/\s+/g, ' ').trim();
}

/** «الصف السابع» / «سابع» / «للصف ٧» → 7 (only next to «الصف/صف» unless the sentence is only about grades). */
export function gradeOf(t) {
  const m = /(?:^|\s)(?:لل|ل|ال)?صف\s+(.+?)$/.exec(t);
  if (!m) return null;
  const rest = m[1].split(' ').slice(0, 2).join(' ');
  for (const [re, g] of ORD) if (re.test(` ${rest} `)) return g;
  return null;
}

/**
 * @returns {{op: 'browse'|'open'|'random'|'next'|'close', text?: string, grade?: number}|null}
 */
export function parseLessonRequest(text, { lessonOpen = false } = {}) {
  const t = prep(text);
  if (!t || t.length > 120) return null;
  if (lessonOpen && /^(?:الدرس التالي|الدرس الجاي|درس ثاني|درس غيره|مثال ثاني|مثال غيره|غير المثال|غيره|عطني مثال ثاني|اعطني مثال ثاني)$/.test(t)) return { op: 'next' };
  const grade = gradeOf(t);
  // the topic words: what is left once the request's own words and the grade are gone
  const topicOf = (s) => s.replace(/(?:^|\s)(?:لل|ل|ال)?صف\s+(?:ال)?\S+(?:\s+عشر)?/, ' ')
    .replace(/(?:^|\s)(?:اشرح|اشرحلي|اشرح لي|اشرح لنا|اشرح لهم|افتح|فتح|شغل|وريني|ورني|وريهم|ورينا|اعطني|عطني|ابغي|ابي|بغيت|ممكن|ابا|لي|لنا|لهم|عن|في|من|حق|حول|درس|دروس|الدرس|الدروس|مكتبه|مكتبة|عشوائي|عشوائيه|اي|واحد|الرياضيات|رياضيات|لو سمحت)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (/^(?:سكر|اقفل|قفل|سك|طف|خلاص)\s+(?:ال)?(?:مكتبه|دروس)(?:\s+(?:ال)?(?:دروس|رياضيات))?$/.test(t)) return { op: 'close' };
  const lessonWord = /(?:^|\s)(?:درس|دروس|الدرس|الدروس)(?=\s|$)/.test(t);
  if (/(?:^|\s)مكتبه (?:ال)?(?:دروس|رياضيات|الدروس)(?=\s|$)|^(?:افتح |وريني |ورني )?(?:مكتبه|مكتبة) الدروس$/.test(t)) return { op: 'browse', ...(grade ? { grade } : {}) };
  if (!lessonWord) return null;
  if (/(?:^|\s)(?:عشوائي|عشوائيه|اي درس|درس اي شي)(?=\s|$)/.test(t)) {
    const topic = topicOf(t);
    return { op: 'random', ...(topic ? { text: topic } : {}), ...(grade ? { grade } : {}) };
  }
  if (/(?:^|\s)(?:دروس|الدروس)(?=\s|$)/.test(t) && /^(?:وريني|ورني|وريهم|ورينا|افتح|اعرض|طلع|شوف|ابي|ابغي)?\s*(?:لي\s+)?(?:كل\s+)?(?:ال)?دروس/.test(t)) {
    const topic = topicOf(t);
    return { op: 'browse', ...(topic ? { text: topic } : {}), ...(grade ? { grade } : {}) };
  }
  // «اشرح (لهم) درس …»: the word «درس» right after the request (so «افتح ملف وورد عشان اكتب الدرس» stays with the brain)
  if (/^(?:ممكن |تقدر )?(?:اشرح|اشرحلي|افتح|شغل|ابي|ابغي|ابغا|اعطني|عطني|وريني|ورني|خذ|ناخذ|نبدا|نبدا ب)(?:\s+(?:لي|لنا|لهم))?\s+(?:درس|دروس)(?:\s|$)/.test(t)) {
    const topic = topicOf(t);
    // a bare «اشرح الدرس» belongs to the teacher's own lesson (the brain), not the library
    if (!topic && !grade) return null;
    return topic ? { op: 'open', text: topic, ...(grade ? { grade } : {}) } : { op: 'browse', grade };
  }
  return null;
}
