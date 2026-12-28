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

/** What he already does as it is said (core/brain.js): said again it would only change his words. */
const KNOWN = /^(?:شغل |حط |سو )?(?:مؤقت|موقت) (?:دقيقه|دقيقتين|(?:\d+|ثلاث|اربع|خمس|ست|سبع|ثمان|تسع|عشر) (?:دقيقه|دقايق))$/;
/** What the order is for, and «ابدأ»: «… حال النشاط الأول», «… مع زميل». */
const FOR = /(?: (?:(?:حال|ل|لل|عشان|في) ?(?:ال)?(?:نشاط|تمرين|سوال|مجموعات|عمل|حل|اختبار|ورقه|مناقشه|واجب|تدريب|مساله|لعبه|مسابقه)(?: (?!نوقف|وقف|بعد|قبل|ثم|و)\S+){0,3}|مع (?:زميل|زميله|زملايهم|بعض)))?(?: (?:ابدا|يلا|ابدوا)(?: (?:العد|الوقت|المؤقت|الموقت))?)?$/;
const START = /^(?:ابدا|ابدي) (?=(?:ال)?(?:مؤقت|موقت|\d))/;

/** @returns {string|null} the same order in the words he knows, or null */
export function classSaid(text) {
  const t = withDigits(normalize(String(text || '')).replace(/(?:^| )ثمن(?= دقا)/g, ' 8')).replace(/(?:^| )(?:يا )?(?:خلفون|خلفان)(?= |$)/g, ' ').replace(/(?:^| )(?:بس|فقط|يلا|طيب|لو سمحت|الحين|تو|بسرعه)(?= |$)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 12 || KNOWN.test(normalize(String(text || '')).replace(/(?:^| )(?:يا )?(?:خلفون|خلفان)(?= |$)/g, ' ').trim())) return null;
  const u = t.replace(START, '').replace(FOR, '').replace(START, '').trim();
  const time = new RegExp(`^(?:(?:عطهم|اعطهم|عطوهم|معكم|معاكم|معهم|عندكم|عندهم|حط لهم|خلي لهم)(?: (?:ال)?(?:مؤقت|موقت))? |(?:شغل |حط |سو )?(?:ال)?(?:مؤقت|موقت) )?((?:\\d+ )?${MIN}(?: (?:وحده|واحده|1))?)(?: يحلون?\\S*| يجاوبون?\\S*| يفكرون?\\S*)?$`).exec(u);
  if (time) { const n = minutesIn(time[1].replace(/ 1$/, '')); return n ? `شغل مؤقت ${n} دقايق` : null; }
  if (/^(?:(?:خلاص )?(?:انتهي|خلص) الوقت )?(?:وقف|اوقف|صفي|الغ) (?:الوقت|(?:ال)?(?:مؤقت|موقت))(?: (?:خلاص|خلصوا|خلصنا|انتهينا)(?: قبل الوقت)?)?$/.test(u)) return 'وقف المؤقت';
  const DIVIDE = '(?:قسمهم|قسم(?: لنا)? (?:الصف|الطلاب|الشباب)|خلهم|وزعهم|وزع(?: لنا)? (?:الصف|الطلاب|الشباب))';
  const each = new RegExp(`^${DIVIDE}(?: علي| الي)? ?(?:مجموعات )?(?:(ثناييات|ثنائيات|اثنين اثنين|مثني مثني|2 2)|(\\d) \\2|(?:كل مجموعه|من) (\\d+)(?: (?:طلاب|طالب))?)$`).exec(u) || /^()()كل (\d+) مع بعض$/.exec(t) || /^()()(?:نبا |نريد )?(?:نشاط |شغل |عمل )?(?:بال|في )?مجموعات كل مجموعه (\d+)(?: (?:طلاب|طالب))?$/.exec(u);
  if (each) { const n = each[1] ? 2 : Number(each[2] || each[3]); return n >= 2 && n <= 12 ? `قسم الصف مجموعات من ${n}` : null; }
  const many = new RegExp(`^${DIVIDE}(?: علي| الي)? (\\d+) مجموعات(?: متساويه)?$`).exec(u); // (how many groups, not how many in each)
  if (many && !/^قسمهم/.test(t)) { const n = Number(many[1]); return n >= 2 && n <= 12 ? `قسمهم ${n} مجموعات` : null; }
  const WHO = '(?:(?:اسم )?(?:طالب|واحد|1)|اسم)'; const DOES = '(?: (?:يجي|يطلع|يقوم|يحل|يجاوب|يشرح|يقرا|يكتب|يرسم)(?: (?:يحل|يجاوب|يشرح|يقرا|يكتب|يرسم|علي|لنا|لهم|السبوره|للسبوره|السوال|الحل|الجواب|المساله))*)?';
  if (new RegExp(`^(?:اختر|اختار|اختاري|عطني|عطنا|طلع|نبا|ابا|اسحب|اسحب لنا)(?: (?:لي|لنا))? ${WHO}(?: (?:من عندك|عشوايي|عشوائي|بالقرعه))?${DOES}(?: (?:بالقرعه|عشوايي|عشوائي))?(?: عشان يجاوب| عشان يحل)?(?: (?:اختره|اختاره|اختار)(?: (?:لنا|لي|عشوايي|عشوائي|انت))*)?$`).test(u)) return 'اختار طالب';
  if (/^(?:شغل |لف |دور )?عجله الاسماء$/.test(t)) return 'لف العجله';
  return null;
}
