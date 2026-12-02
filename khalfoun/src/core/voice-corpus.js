// The sentences worth having in the teacher's own voice (renderer-free, no system access).
// What Khalfoun really says comes first (his reply bank with the teacher's name and the students'
// names), then the classroom sentences of a maths lesson, the numbers he reads out, and praise for
// each student. Every line is made exactly as the page will send it (prepareForTTS, then cut into
// sentences like the library), so a made sentence is a sentence that will really be played.

import { prepareForTTS } from './voice-text.js';
import { TEMPLATES } from './templates/ar-om.js';

/** Sentences a maths teacher's assistant says in class, in light Omani speech. */
export const CLASSROOM = [
  'صباح الخير يا شباب', 'صباح النور', 'السلام عليكم ورحمة الله', 'يلا نبدأ الحصة', 'ركزوا معي شوي', 'خلونا نشوف السؤال الأول',
  'مين يقدر يحل السؤال؟', 'فكروا دقيقة', 'خذوا وقتكم', 'باقي دقيقة وحدة', 'خلص الوقت', 'ارفعوا أيديكم',
  'أحسنت', 'ممتاز', 'رائع', 'برافو عليك', 'جواب صحيح', 'قريب، حاول مرة ثانية', 'مب مشكلة، نحاول سوا', 'شاطر', 'كفو',
  'الجواب صحيح', 'الجواب غلط، شوف الخطوة الثانية', 'نراجع الحل خطوة خطوة', 'هذي الخطوة الأولى', 'هذي الخطوة الثانية', 'هذي الخطوة الأخيرة',
  'نطرح من الطرفين', 'نجمع على الطرفين', 'نقسم الطرفين', 'نضرب الطرفين', 'نبسط الكسر', 'نوحد المقامات', 'نعوض في المعادلة',
  'لاحظوا الإشارة', 'انتبهوا للسالب', 'هذا هو المجهول', 'نحل المعادلة', 'نتحقق من الجواب', 'نرسم الشكل', 'نحدد النقطة على المستوى',
  'هذا محور السينات', 'هذا محور الصادات', 'هذي نقطة الأصل', 'الشكل الأصلي', 'هذي الصورة بعد التحويل', 'شوفوا كيف تحرك الشكل',
  'هذا انعكاس', 'هذا دوران', 'هذا تكبير', 'هذا تصغير', 'هذا انسحاب', 'الأطوال ما تغيرت', 'الشكل نفسه بس مكانه تغير',
  'هذا مكعب', 'هذي أسطوانة', 'هذا مخروط', 'هذا هرم', 'هذا منشور', 'هذي كرة', 'شوفوا الشبكة', 'كم وجه عنده؟', 'كم حرف؟', 'كم رأس؟',
  'الحجم يساوي', 'المساحة الكلية تساوي', 'المحيط يساوي', 'نصف القطر', 'القطر', 'الارتفاع', 'الطول', 'العرض', 'الضلع',
  'سؤال حلو', 'سؤال ذكي', 'خلونا نجرب', 'تعال يا بطل', 'وين الواجب؟', 'افتحوا الكتاب', 'افتحوا الكتاب صفحة', 'طلعوا الدفاتر',
  'هدوء لو سمحتوا', 'شكرا على التركيز', 'الحصة خلصت', 'نشوفكم بكرة', 'لا تنسون الواجب', 'مراجعة سريعة', 'اختبار قصير', 'مسابقة سريعة',
  'الفريق الأول', 'الفريق الثاني', 'نقطة للفريق', 'تعادل', 'الفائز هو', 'تصفيق للجميع', 'يلا كمل', 'وقف شوي', 'كمل يا بطل',
  'لحظة', 'ثواني بس', 'خلني أشوف', 'أبشر', 'حاضر', 'تم', 'من عيوني', 'ما فهمت، عيد مرة ثانية', 'تبغاني أشرح أكثر؟', 'تمام',
];

/** «الجواب …» lines for the numbers a lesson reads out most (0…100, then round tens and hundreds). */
export function numberLines(max = 100) {
  const out = [];
  const nums = [];
  for (let n = 0; n <= max; n += 1) nums.push(n);
  for (let n = max + 10; n <= 1000; n += 10) nums.push(n);
  for (const n of nums) out.push(`الجواب ${n}`, `${n}`);
  for (let n = 1; n <= 20; n += 1) out.push(`نطرح ${n} من الطرفين`, `نقسم على ${n}`, `نضرب في ${n}`, `س تساوي ${n}`, `س تساوي سالب ${n}`);
  return out;
}

/** Praise and turns for each student. */
export function studentLines(students = []) {
  const out = [];
  const forms = ['أحسنت يا {s}', 'ممتاز يا {s}', 'تفضل يا {s}', 'دورك يا {s}', 'شاطر يا {s}', 'جواب صحيح يا {s}', 'حاول مرة ثانية يا {s}', 'برافو يا {s}', '{s}، ممكن تجاوب؟'];
  for (const s of students) for (const f of forms) out.push(f.replaceAll('{s}', s));
  return out;
}

/** Khalfoun's own reply bank, with the teacher's name and the students' names put in. */
export function templateLines({ name = '', students = [] } = {}) {
  const out = [];
  for (const t of TEMPLATES) {
    const holes = (t.t.match(/\{\w+\}/g) || []).filter((h) => h !== '{name}');
    if ((!name && t.t.includes('{name}')) || holes.some((h) => h !== '{student}')) continue;
    const filled = t.t.replaceAll('{name}', name);
    if (holes.length) for (const s of students) out.push(filled.replaceAll('{student}', s));
    else out.push(filled);
  }
  return out;
}

/** Cut into the library's sentences (the same rule as main/voice/my-voice.js sentencesOf). */
function sentences(text) {
  return String(text || '').split(/(?<=[.!?؟…])\s+|\n+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s && /[\p{L}\p{N}]/u.test(s)).map((s) => s.slice(0, 300));
}

/**
 * The whole list, most useful first, each sentence once, as the page will send it.
 * @param {{name?: string, students?: string[], extra?: string[], numbers?: number, limit?: number}} o
 *   extra: sentences heard in class (the library's queue) — they go first
 */
export function buildCorpus(o = {}) {
  const students = (o.students || []).map((s) => String(s).trim()).filter(Boolean).slice(0, 60);
  // (the heard ones are already the page's words: prepared once, so they are used as they are)
  const groups = [[o.extra || [], false], [templateLines({ name: o.name, students }), true], [CLASSROOM, true], [studentLines(students), true], [numberLines(o.numbers ?? 100), true]];
  const seen = new Set(); const out = [];
  for (const [g, prep] of groups) for (const line of g) for (const s of sentences(prep ? prepareForTTS(line) : line)) {
    if (seen.has(s)) continue;
    seen.add(s); out.push(s);
    if (out.length >= (o.limit || 100000)) return out;
  }
  return out;
}
