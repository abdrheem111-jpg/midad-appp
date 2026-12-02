// What the teacher says to arrange the lesson board, after normalize() (ة→ه، ى→ي، أ→ا، digits →
// 0-9): «قسم الشاشه نصين»، «حرك الخطوات يمين»، «كبر الجواب»، «وضع التحريك»، «استخدم جواب س1»،
// «كمل علي السوال السابق»، «عوض الناتج في السوال الثاني». Exact, short sentences only — anything
// longer goes to the brain as before.

import { parseRef } from './results-memory.js';

const TARGETS = [
  ['question', /^(?:ال)?(?:سوال|سبوره)$/],
  ['steps', /^(?:ال)?(?:خطوات|حل)$/],
  ['answer', /^(?:ال)?(?:جواب|ناتج|نتيجه)$/],
  ['graph', /^(?:ال)?(?:رسم البياني|منحني|منحنى|داله|دالة|رسم بياني)$/],
  ['drawing', /^(?:ال)?(?:رسم|رسمه|شكل|رسمات)$/],
  ['rail', /^(?:ال)?(?:سجل|سجل الحلول|حلول)$/],
];
export function targetOf(words) {
  const w = String(words || '').trim();
  for (const [kind, re] of TARGETS) if (re.test(w)) return kind;
  return null;
}

const DIR = { يمين: 'right', لليمين: 'right', عاليمين: 'right', يسار: 'left', لليسار: 'left', عاليسار: 'left', شمال: 'left', فوق: 'up', لفوق: 'up', تحت: 'down', لتحت: 'down', 'في النص': 'center', للنص: 'center', بالنص: 'center', 'في الوسط': 'center', للوسط: 'center' };
const DIR_RE = Object.keys(DIR).sort((a, b) => b.length - a.length).join('|');
const T_RE = '(?:ال)?(?:سوال|سبوره|خطوات|حل|جواب|ناتج|نتيجه|رسم البياني|رسم بياني|منحني|داله|رسمه|رسمات|رسم|شكل|سجل الحلول|سجل|حلول)';
const REF_RE = '(?:(?:ال)?(?:سوال|س) ?(?:\\d{1,2}|الاول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|السابق|الاخير)|السابق|الاخير|اللي قبل)';

/**
 * @param {string} normalized the sentence after normalize()
 * @returns {null | {op: 'layout', layout: string, mirrored?: boolean}
 *   | {op: 'move', target: string, dir: string} | {op: 'size', target: string, factor: number}
 *   | {op: 'hide'|'show'|'pin'|'unpin', target: string} | {op: 'moving', on: boolean}
 *   | {op: 'use', ref: number|'previous', mode: 'show'|'substitute', into?: number|'previous'|null} | {op: 'back'}}
 */
export function parseBoard(normalized) {
  const t = String(normalized || '').trim().replace(/^يا خلفون /, '').replace(/ (?:يا خلفون|لو سمحت|الله يخليك)$/, '').replace(/ (?:شوي|شوي بعد|اكثر|بعد)$/, '').trim();
  if (!t || t.length > 70) return null;
  let m;
  // layouts
  if (/^(?:خل |سو |خلها |اعرض )?(?:ال)?شاشه كامله$|^ملء الشاشه$/.test(t)) return { op: 'layout', layout: 'full' };
  if (/^(?:قسم|اقسم|قسملي|قسم لي) (?:ال)?(?:شاشه|سبوره) (?:نصين|لنصين|قسمين|لقسمين|الي نصين)$|^(?:ال)?شاشه نصين$|^نصين$/.test(t)) return { op: 'layout', layout: 'split' };
  if (/^(?:(?:قسم|اقسم|قسملي) (?:ال)?(?:شاشه|سبوره) )?(?:الي |ل)?(?:ثلاث|ثلاثه|3) (?:اعمده|اقسام|اجزاء|اعمد)$/.test(t)) return { op: 'layout', layout: 'three' };
  if (/^(?:ال)?سوال فوق و ?(?:ال)?(?:خطوات|حل) تحت$/.test(t)) return { op: 'layout', layout: 'focus' };
  if (/^(?:رجع|ارجع|خل) (?:ال)?(?:شاشه|ترتيب|سبوره) (?:عادي|زي ما كانت|مثل ما كانت|حر|حره|زي اول)$|^(?:الغي|لغي|شيل) (?:ال)?تقسيم$|^بدون تقسيم$/.test(t)) return { op: 'layout', layout: 'free' };
  if ((m = /^(?:خل )?(?:ال)?سوال (يمين|يسار) و ?(?:ال)?(?:خطوات|حل) (يمين|يسار)$/.exec(t)) && m[1] !== m[2]) return { op: 'layout', layout: 'split', mirrored: m[1] === 'يسار' };
  // move mode
  if (/^(?:وضع|شغل|فعل|افتح) (?:ال)?تحريك$|^(?:ابي|ابغي|ابغا|بغيت) احرك(?: الاشياء| الاغراض| السبوره)?$|^حرك الاشياء$/.test(t)) return { op: 'moving', on: true };
  if (/^(?:خلاص|وقف|طفي|سكر|بس|انهي|اقفل) (?:ال)?تحريك$/.test(t)) return { op: 'moving', on: false };
  // a previous drawing back full size (it was shrunk into the side column)
  if (/^(?:رجع|ارجع|اعرض|ورني|جيب|كبر) (?:ال)?(?:رسمه|حل|شكل|رسم)? ?(?:ال)?سابق(?:ه)?$|^(?:رجع|ارجع) (?:ال)?(?:رسمه|حل) (?:اللي قبل|اللي فات)$/.test(t)) return { op: 'back' };
  // move / size / hide / pin one thing
  if ((m = new RegExp(`^(?:حرك|ودي|انقل|زح|زحزح|خل|حط|اسحب) (${T_RE}) (${DIR_RE})$`).exec(t))) return { op: 'move', target: targetOf(m[1]), dir: DIR[m[2]] };
  if ((m = new RegExp(`^(كبر|صغر) (${T_RE})$`).exec(t))) return { op: 'size', target: targetOf(m[2]), factor: m[1] === 'كبر' ? 1.25 : 0.8 };
  if ((m = new RegExp(`^(?:خبي|اخفي|خفي) (${T_RE})$`).exec(t))) return { op: 'hide', target: targetOf(m[1]) };
  if ((m = new RegExp(`^(?:اظهر|رجع|بين|ورني) (${T_RE})$`).exec(t))) return { op: 'show', target: targetOf(m[1]) };
  if ((m = new RegExp(`^ثبت (${T_RE})(?: مكانه| مكانها)?$`).exec(t))) return { op: 'pin', target: targetOf(m[1]) };
  if ((m = new RegExp(`^(?:فك|شيل) (?:ال)?تثبيت (?:عن )?(${T_RE})$`).exec(t))) return { op: 'unpin', target: targetOf(m[1]) };
  // the results: chained explanation
  if ((m = new RegExp(`^(?:استخدم|استعمل|خذ|جيب|هات) (?:ال)?(?:جواب|ناتج|نتيجه|حل) (${REF_RE})$`).exec(t))) return { op: 'use', ref: parseRef(m[1]), mode: 'show', into: null };
  if (/^كمل (?:علي|من|عن) (?:ال)?سوال (?:ال)?(?:سابق|اللي قبل|اللي فات)$/.test(t)) return { op: 'use', ref: 'previous', mode: 'show', into: null };
  if ((m = new RegExp(`^عوض (?:ال)?(?:ناتج|جواب|نتيجه|حل)(?: (${REF_RE}))? (?:في|ب|بال|داخل) ?(${REF_RE})$`).exec(t))) return { op: 'use', ref: m[1] ? parseRef(m[1]) : 'previous', mode: 'substitute', into: parseRef(m[2]) };
  if ((m = new RegExp(`^(?:وين|شو|كم|ايش|وش) (?:كان )?(?:ال)?جواب (${REF_RE})$|^ذكرني (?:ب)?جواب (${REF_RE})$`).exec(t))) return { op: 'use', ref: parseRef(m[1] || m[2]), mode: 'show', into: null };
  return null;
}
