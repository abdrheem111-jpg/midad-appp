// 5.13 «يتكيف مع كلامه»: the class orders teachers give in short, loose words («عطهم دقيقتين», «قسمهم
// ثنائيات», «اختر واحد») said again as the order Khalfoon already does at once, so they never wait for a
// mind. Only whole sentences: a condition or a word more («من آخر الصف», «زيادة») and it is left alone. Pure.

import { normalize } from './arabic.js';
import { withDigits } from './spoken-math.js';

const MIN = '(?:دقيقه|دقايق|دقائق|دقيقتين)';
/** «دقيقتين» → 2, «8 دقايق» → 8, «دقيقه وحده» → 1 */
function minutesIn(t) {
  const m = /^(?:(\d+) (?:دقيقه|دقايق|دقائق)|(دقيقتين)|(دقيقه)(?: وحده| واحده)?)$/.exec(t);
  const n = !m ? null : m[1] ? Number(m[1]) : m[2] ? 2 : 1;
  return n && n <= 90 ? n : null;
}

/** @returns {string|null} the same order in the words he knows, or null */
export function classSaid(text) {
  const t = withDigits(normalize(String(text || '')).replace(/(?:^| )ثمن(?= دقا)/g, ' 8')).replace(/(?:^| )(?:يا )?(?:خلفون|خلفان)(?= |$)/g, ' ').replace(/(?:^| )(?:بس|فقط|يلا|طيب|لو سمحت|الحين|تو|بسرعه)(?= |$)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 8) return null;
  const time = new RegExp(`^(?:(?:عطهم|اعطهم|عطوهم|معكم|معاكم|عندكم|حط لهم|خلي لهم|(?:شغل |حط |سو )?(?:ال)?(?:مؤقت|موقت)) )?((?:\\d+ )?${MIN}(?: (?:وحده|واحده|1))?)$`).exec(t);
  if (time) { const n = minutesIn(time[1].replace(/ 1$/, '')); return n ? `شغل مؤقت ${n} دقايق` : null; }
  if (/^(?:(?:خلاص )?(?:انتهي|خلص) الوقت )?(?:وقف|اوقف|صفي|الغ) (?:الوقت|(?:ال)?(?:مؤقت|موقت))$/.test(t)) return 'وقف المؤقت';
  const each = /^(?:قسمهم|قسم الصف|قسم الطلاب|خلهم|وزعهم)(?: علي| الي)? ?(?:مجموعات )?(?:(ثناييات|ثنائيات|اثنين اثنين|2 2)|(\d) \2|(?:كل مجموعه|من) (\d+)(?: طلاب)?)$/.exec(t) || /^()()كل (\d+) مع بعض$/.exec(t);
  if (each) { const n = each[1] ? 2 : Number(each[2] || each[3]); return n >= 2 && n <= 12 ? `قسم الصف مجموعات من ${n}` : null; }
  if (/^(?:اختر|اختار|اختاري|عطني|عطنا|طلع|نبا|ابا)(?: (?:لي|لنا))? (?:(?:اسم )?(?:طالب|واحد|1)|اسم)(?: (?:من عندك|عشوايي|عشوائي|يحل|يجاوب|يطلع(?: (?:ال|لل)?سبوره)?))?$/.test(t)) return 'اختار طالب';
  if (/^(?:شغل |لف |دور )?عجله الاسماء$/.test(t)) return 'لف العجله';
  return null;
}
