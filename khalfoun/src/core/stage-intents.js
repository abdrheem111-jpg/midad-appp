// Khalfoun 3.17: asking for a built-in stage lesson by voice, without Claude:
// «اشرح دورة الماء»، «وضح لهم طبقات الأرض»، «اشرح محافظات عمان»، «اشرح تاريخ عمان»،
// «علمهم الفواكه بالانجليزي»، «أعرب ذهب الطالب إلى المدرسة». Works on normalize()d text.
// While a stage plays, «كمل / رجع / عيد / أسرع / أبطأ / وقف / سكر الشرح» are core/live-intents.js
// liveControl (the same card). Any other «اشرح …» goes to Claude's stage when the Claude mind is on.

import { normalize } from './arabic.js';
import { LESSONS } from './stage-lessons.js';

const VERB = /^(?:ممكن |تقدر |لو سمحت )?(?:اشرح|اشرحلي|اشرحي|وضح|وضحي|علمهم|علمنا|علمني|وريهم|ورينا|وريني|فهمهم|فهمني|درسهم|خبرهم عن|كلمهم عن|ابغاك تشرح|ابغي شرح|شرح)(?: لي| لنا| لهم| للطلاب| للصف)?(?: عن)? /;
const IRAB = /^(?:ممكن |تقدر |لو سمحت )?(?:اعرب|اعربي|اعرب لي|اعرب لنا|اعرب لهم|اعراب|ابغي اعراب|وريهم اعراب|اشرح اعراب)(?: لي| لنا| لهم)?(?: (?:جمله|الجمله|كلمات))? /;

const TOPICS = [
  // «دورة المياه» alone is a toilet: only «دورة الماء» or «دورة المياه في الطبيعة» / «الدورة المائية»
  ['water_cycle', /(?:^| )(?:دوره (?:ال)?ماء|دوره (?:ال)?مياه (?:في|ب) ?(?:ال)?طبيعه|(?:ال)?دوره (?:ال)?ماييه)(?: |$)/],
  ['earth_layers', /(?:^| )(?:طبقات (?:كوكب )?(?:ال)?ارض|باطن (?:ال)?ارض|تركيب (?:ال)?ارض)(?: |$)/],
  ['oman_map', /(?:^| )(?:محافظات (?:سلطنه )?عمان|خريطه (?:سلطنه )?عمان|محافظات (?:ال)?سلطنه)(?: |$)/],
  ['oman_history', /(?:^| )(?:تاريخ (?:سلطنه )?عمان|محطات (?:من )?تاريخ عمان|(?:ال)?خط (?:ال)?زمني (?:ل|في )?(?:تاريخ )?عمان)(?: |$)/],
  ['english_fruits', /(?:^| )(?:(?:ال)?فواكه|(?:ال)?فاكهه|اسماء (?:ال)?فواكه) (?:بال|في ال|باللغه ال)?انجليزي(?:ه)?(?: |$)|(?:^| )fruits?(?: |$)/],
];

/**
 * @returns {{lesson: string} | {irab: string, known: false} | null}
 *   lesson: a key of LESSONS; irab with known false: «أعرب …» a sentence the offline stage does not have
 */
export function parseStageRequest(text) {
  let t = normalize(String(text || '')).replace(/^يا خلفون /, '').replace(/ يا خلفون$/, '').trim();
  if (!t || t.length > 140) return null;
  const ir = IRAB.exec(t);
  if (ir) {
    const sentence = t.slice(ir[0].length).trim();
    if (!sentence || sentence.split(' ').length > 10) return null;
    for (const [key, l] of Object.entries(LESSONS)) if (l.sentence && normalize(l.sentence) === sentence) return { lesson: key };
    return { irab: sentence, known: false };
  }
  const v = VERB.exec(t);
  if (!v && !/^(?:دوره الماء|طبقات الارض)$/.test(t)) return null;
  t = v ? t.slice(v[0].length) : t;
  for (const [key, re] of TOPICS) if (re.test(` ${t} `.trim())) return { lesson: key };
  return null;
}
