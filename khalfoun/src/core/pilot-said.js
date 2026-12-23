// 5.18: the same orders in other words. How a Gulf teacher really says them («وخر هالنافذة»، «خلي الكروم
// ماخذ الشاشة كلها»، «العنوان خله عريض») is wider than a verb and a name, so before core/pilot.js reads a
// part it asks here. Two jobs: whole ways of saying one step (SAID), and turning the words round when the
// thing comes before the verb («الوورد سكره» → «سكر الوورد»). Nothing is guessed: no match, no step. Pure.

import { parseNumberToken } from './arabic.js';

// ---- the parts of the ways of saying (normalized words)
const THE = '(?:ال|ه|هال|هذا ال|هذي ال)?';
const THIS = `(?:${THE}(?:نافذه|برنامج|صفحه|شاشه)(?: (?:هذي|هذا))?)`;
const WAY = '(?:وخر|ابعد|بعد|شيل|شل|خوز|نزل|خفي|اخفي|طيح|لم|صغر|خش|غطي)';
const MAKE = '(?:خل|خلي|خليه|سو|سوي|اجعل|حط|ود|ودي|كبر|كبري|ملي|عرض|افرد)';
const SHOW = '(?:افتح|طلع|هات|جيب|عطني|اعطني|وريني|شوف|روح|ودني|وديني|ادخل|خش|انتقل|رجعني|ارجع|رد|ردني|بطل|فج|شغل|خذني|سير|اشوف|اروح|ادخلني|حول|تعال)';
const ON = '(?: ?(?:علي|ع|ل|لل|الي|لين|في|ب))?';
const FULL = '(?:(?:علي )?(?:ملء|ملي|ملا|كامل|كل|طول|قد|عرض) (?:ال)?شاشه(?: كلها)?|(?:ماخذ|ماخذه|ياخذ|تاخذ|ماليه|مالي|يملي|تملي) (?:ال)?شاشه(?: كلها| كامله)?|(?:ب|علي )?(?:ال)?(?:شاشه|حجم) (?:كامله|الكامله|كامل|الكامل)|فل سكرين|فول سكرين)';
const VIDEO = '(?:ال|ه|هال)?(?:فيديو|مقطع)';
const N = '(\\S+)';
const SEC = '(?:ثانيه|ثواني|ثانيتين)';

const num = (w) => (w == null ? null : /^\d+$/.test(w) ? Number(w) : parseNumberToken(w));
const key = (k) => () => [{ op: 'key', key: k }];
const win = (d) => () => [{ op: 'window', do: d }];
const press = (name, roles = null) => [{ op: 'press', target: { roles, roleWord: '', name, ordinal: null } }];
/** On YouTube, VLC and Windows' own player an arrow is five or ten seconds: five is the one of YouTube. */
const jump = (dir) => (m) => { const s = /ثانيتين/.test(m[0]) ? 2 : num(m[1]) ?? 10; const x = /دقيق/.test(m[0]) ? (/دقيقتين/.test(m[0]) ? 120 : 60) : s; return x >= 1 && x <= 120 ? [{ op: 'combo', keys: dir, times: Math.min(20, Math.max(1, Math.round(x / 5))) }] : null; };

const re = (s) => new RegExp(`^(?:${s})$`);
const SAID = [
  // the last thing undone
  [re(`(?:رجع|ارجع|رجعلي|رجعه|رد|رده|الغ|الغي|الغيه|كنسل|امحي|شيل) (?:لي )?(?:اللي |الي |علي |عن )*(?:كان|كانت|قبل|سويته|سويناه|كتبته|مسحته|حذفته|صار|اخر شي|اخر حركه|اخر خطوه|اخر تعديل|مثل اول|مثل ما كان|مثل قبل|زي اول|زي ما كان|الخطوه|خطوه)(?: (?:قبل|سويته|سويناه|انا سويته|كتبته|صار|ورا|وحده|بالغلط|غلط|اللي سويته))*`), key('undo')],
  [re('(?:غلطت|غلط) (?:رجع|رجعه|رجعها|ارجع|تراجع)|(?:رجع|ارجع) (?:لي )?(?:ال)?(?:كلام|نص|سطر|صوره) (?:اللي )?(?:انحذف|انمسح|راح|مسحته|حذفته)|تراجع عن (?:اللي )?(?:سويته|كتبته|هذا)'), key('undo')],
  [re('(?:امسح|احذف|شيل|شل|امحي) (?:ال|ه|هال)?(?:كلام|نص|جزء|سطر|كلمه|صوره|فقره)? ?(?:اللي )?(?:ال)?(?:محدد|محدده|مظلل|مظلله|حددته|ظللته|معلم عليه)'), key('backspace')],
  // windows
  [re(`${WAY} (?:${THE}(?:نافذه|برنامج)(?: (?:هذي|هذا))?|(?:هال|هذي ال)(?:صفحه|شاشه)|${THE}(?:صفحه|شاشه) (?:هذي|من قدامي|عن وجهي|من وجهي|عني))(?: (?:عني|تحت|عن وجهي|من قدامي|من وجهي|علي جنب))*`), (m) => (/^(?:بعد|صغر|نزل) /.test(m[0]) && /صفحه|شاشه/.test(m[0]) ? undefined : [{ op: 'window', do: 'minimize' }])],
  [re(`${MAKE} ${THIS} (?:${FULL}|كبيره|كبير)|(?:افرد|كبر) ${THIS} ${FULL}`), win('maximize')],
  [re(`(?:وريني|ارجع|رجعني|رجع|ودني|وديني|روح|اطلع|طلعني)${ON} ?(?:ال)?(?:سطح المكتب|ديسكتوب)|(?:نزل|صغر|خفي|شيل|لم) (?:لي )?(?:كل|جميع)? ?(?:ال)?(?:نوافذ|برامج|شاشات|شي)(?: (?:كلها|كلهم|كلهن|المفتوحه|اللي مفتوحه))*`), key('show_desktop')],
  // the video
  [re(`(?:${MAKE} (?:${VIDEO}|الشاشه بال(?:فيديو|مقطع)) ?(?:${FULL})?|${MAKE} الشاشه ب${VIDEO})`), (m) => (/^(?:خل|خلي|حط|سو|سوي|ود|ودي|عرض|اجعل) \S+$/.test(m[0]) ? undefined : press('ملء الشاشه'))],
  [re(`(?:رد|رجع|ارجع|رجعلي|اخر)(?: لي)?(?: ${VIDEO}| بال(?:فيديو|مقطع))? ?${N}? ${SEC}(?: (?:ل)?ورا| لورا)?`), jump('left')],
  [re(`(?:رد|رجع|ارجع) ${VIDEO} (?:دقيقه|دقيقتين|شوي)(?: (?:ل)?ورا)?`), (m) => (/شوي/.test(m[0]) ? [{ op: 'combo', keys: 'left', times: 2 }] : jump('left')(m))],
  [re(`(?:قدم|سرع|طوف|عدي)(?: لي)?(?: ${VIDEO}| بال(?:فيديو|مقطع))? ?${N}? ${SEC}(?: (?:ل)?قدام| لقدام)?`), jump('right')],
  [re(`(?:قدم|طوف) ${VIDEO} (?:دقيقه|دقيقتين|شوي)(?: (?:ل)?قدام)?`), (m) => (/شوي/.test(m[0]) ? [{ op: 'combo', keys: 'right', times: 2 }] : jump('right')(m))],
  [re(`(?:وقف|اوقف|بند|ثبت|شغل|كمل|رجع شغل)(?: لي)? ${VIDEO}(?: (?:شوي|لحظه|ثانيه|دقيقه|هني|هنا|موقتا|مره ثانيه|من جديد))*|(?:وقف|اوقف) (?:ال)?يوتيوب (?:شوي|لحظه|دقيقه|موقتا)`), (m) => (/من جديد/.test(m[0]) ? undefined : [{ op: 'combo', keys: 'mediaplay', times: 1 }])],
  [re('(?:تخط|تخطي|تخطا|طوف|عدي|سكب|تجاوز|سكر|شيل) (?:لي )?(?:ال|ه|هال)?اعلان(?:ات)?'), () => press('تخطي')],
  // up and down the page
  [re('(?:انزل|نزل|انزلي|نزلي|نزلني|نزلنا) (?:لي )?(?:ب|في |مع )?(?:ال|ه|هال|بال|بهال)?(?:صفحه|ملف|شاشه|كلام|موقع)?(?: ?(?:تحت|لتحت|بعد|اكثر|زياده|كمان))*(?: (?:شوي|شويه|شوي شوي|حبه|كثير|وايد|واجد|بعد|اكثر))*'), (m) => scroll('down', m[0])],
  [re('(?:اطلع|طلع|اصعد|ارفع|طلعني|طلعنا|ارتفع) (?:لي )?(?:ب|في |مع )?(?:ال|ه|هال|بال|بهال)?(?:صفحه|ملف|كلام|موقع)?(?: ?(?:فوق|لفوق|بعد|اكثر|زياده|كمان))*(?: (?:شوي|شويه|شوي شوي|حبه|كثير|وايد|واجد|بعد|اكثر))*'), (m) => scroll('up', m[0])],
  // slides
  [re(`(?:${SHOW}${ON} ?)?(?:ال|لل|بال)?(?:شريحه|سلايد|سلايده) (?:اللي )?(?:بعد|بعدها|بعده|عقب|عقبها|عقبه|عقبهن|وراها|تليها|الجايه|الجاي|التاليه|التالي|القادمه)|(?:كمل|قلب|انتقل|مش|امش|عدي)${ON} ?(?:ال|لل)?(?:شريحه|سلايد)(?: (?:اللي )?(?:بعدها|عقبها|الثانيه|الجايه|التاليه))?`), key('next_slide')],
  [re(`(?:${SHOW}${ON} ?)?(?:ال|لل|بال)?(?:شريحه|سلايد|سلايده) (?:اللي )?(?:قبل|قبلها|قبله|راحت|فاتت|السابقه|السابق|الماضيه)|(?:رد|ارجع|رجع|رجعنا) (?:شريحه|سلايد)(?: (?:وحده|ورا|لورا))*`), key('prev_slide')],
  // the browser
  [re(`(?:افتح|زيد|سو|سوي|شغل|طلع|عطني|حط|ضيف|اضف|هات)(?: لي)? (?:ال)?(?:تاب|تبويب|تبويبه|صفحه) (?:ثاني|ثانيه|جديد|جديده|فاضي|فاضيه|زياده)(?: (?:في|ب)(?: ?ال)?(?:متصفح|كروم|ايدج|نت))?`), (m) => (/صفحه/.test(m[0]) && !/متصفح|كروم|ايدج|نت/.test(m[0]) ? undefined : [{ op: 'key', key: 'new_tab' }])],
  [re('(?:حدث|جدد|نعش|سو ريفرش|سوي ريفرش|سو تحديث|سوي تحديث|عيد تحميل|رفرش)(?: (?:ل|لل)?(?:ال|ه|هال)?(?:صفحه|موقع|نت))?(?: (?:مره ثانيه|من جديد|ما راضيه تفتح|ما تفتح|معلقه|ما فتحت))?'), key('refresh')],
  // the words on the page
  [re('(?:انسخ|كوبي|خذ نسخه من)(?: لي)? (?:ال|ه|هال)?(?:كلام|نص|سطر|جدول|صوره|فقره|سوال|رابط|معادله|كلمه)?(?: ?(?:هذا|هذي|اللي محدد|المحدد|المظلل|محدده|اللي حددته|اللي معلم عليه))?'), (m, prev, sure) => (!sure && !/محدد|حددته|مظلل|معلم/.test(m[0]) ? undefined : key('copy')())],
  [re('(?:حدد|ظلل|علم|اختار|سو تحديد)(?: لي)?(?: علي| ل)? ?(?:(?:ال)?(?:كلام|نص|صفحه|ورقه|ملف|جدول) (?:كله|كلها|كامل|بالكامل|كامله)|كل (?:ال)?(?:كلام|نص|شي|اللي في الصفحه|صفحه|ورقه|مكتوب|جدول)|كله|الكل)'), key('select_all')],
  [re('(?:احفظ|سيف|خزن)(?: لي)? (?:ال|ه|هال)?(?:شغل|تعديل|تعديلات|تغييرات|ورقه|جدول|عرض|شرايح|ملف|مستند|درس|اللي سويته|كل شي|اللي كتبته|شغلي|شغلنا)(?: (?:هذا|هذي|كله|اللي سويته|قبل ما نطلع))*'), key('save')],
];
const scroll = (dir, said) => {
  const w = said.split(' ');
  if (w.length < 2 || !/(?:^| )(?:\S*(?:صفحه|ملف|كلام|موقع|شاشه)|تحت|لتحت|فوق|لفوق|شوي|شويه|بعد|اكثر|كثير|وايد|واجد|زياده|كمان|حبه)(?: |$)/.test(said)) return undefined;
  if (/ (?:تحت|فوق)$/.test(said) && w.length === 2) return undefined; // «انزل تحت» may be his own climbing: pilot.js knows
  return [{ op: 'scroll', dir, amount: /كثير|وايد|واجد/.test(said) ? 15 : /شوي|حبه/.test(said) ? 3 : 7 }];
};

/**
 * One part of an order, said another way.
 * @param {string} said its normalized words  @param {object|null} prev the step before it
 * @param {boolean} [sure] said to Khalfoun for sure («انسخ السؤال» in class may be for a pupil)
 * @returns {object[]|null|undefined} undefined: nothing here
 */
export function saidStep(said, prev = null, sure = false) {
  // «روح لثاني نتيجة» after looking for a word: the next one
  if (prev?.op === 'find' && /^(?:روح|ودني|وديني|شوف|انتقل|هات|عطني) ?(?:علي |ل|لل)? ?(?:(?:ال)?(?:ثاني|ثانيه|بعدها|بعده)(?: نتيجه| وحده| كلمه)?|ثاني نتيجه|اللي (?:بعده|بعدها|عقبه|عقبها))$/.test(said)) return [{ op: 'combo', keys: 'enter', times: 1 }];
  for (const [r, f] of SAID) { const m = r.exec(said); if (m) { const s = f(m, prev, sure); if (s !== undefined) return s; } }
  return undefined;
}

/** «خلي الكروم ماخذ الشاشة كلها», «ابغى الوورد في نص الشاشة اليمين»: {name, do} or null; the caller knows the names. */
export function windowSaid(said) {
  let m = new RegExp(`^${MAKE} (.+?) ${FULL}$`).exec(said);
  if (m) return { name: m[1], do: 'maximize' };
  m = /^(?:خل|خلي|حط|ود|ودي|حرك|جيب|هات|افتح|انقل|وده|رص|لصق|ثبت) (.+?) (?:(?:علي|في|ب|ع|لل|ل) ?)?(?:(?:ال)?(?:نص|نصف|جهه|جنب|طرف|يد|صوب|ناحيه|جانب) ?)*(?:(?:من )?(?:ال)?شاشه ?)?(?:(?:علي|في|ب|ع|جهه|صوب|من) ?)?(?:ال|لل)?(يمين|يسار|شمال)(?: (?:ال)?شاشه)?$/.exec(said);
  if (m) return { name: m[1].replace(/ (?:علي|في|ب|ع|لل|ل|ال)$/, ''), do: m[2] === 'يمين' ? 'right' : 'left' };
  m = new RegExp(`^${WAY} (.+?)(?: (?:عني|تحت|عن وجهي|من قدامي|من وجهي|من الشاشه|علي جنب))+$`).exec(said);
  if (m) return { name: m[1], do: 'minimize' };
  return null;
}

/** «وين كلمة الميل في هالصفحة طلعها لي» → the word to look for, or null. */
export function whereWord(words) {
  const said = words.join(' ');
  const m = /^(?:وين|فين) (?:ال)?(?:كلمه|جمله|عباره) (.+?)(?: (?:في|ب)(?: ?(?:ال|ه|هال))?(?:صفحه|ملف|مستند|جدول|ورقه))?(?: (?:طلعها|طلعه|طلعهالي|وريني|وريني اياها|دورها|جيبها)(?: لي)?)?$/.exec(said);
  return m && m[1].split(' ').length <= 4 ? m[1] : null;
}

/**
 * The thing first, then the verb with «it»: «العنوان اللي محدد خله عريض» → «خل العنوان اللي محدد عريض».
 * @template {{n: string, stop?: boolean}} T
 * @param {T[]} all  @param {(w: string) => {v: string, it: boolean, mind?: boolean, pen?: boolean, and?: boolean}|null} head
 * @returns {T[]|null}
 */
export function turnRound(all, head) {
  let from = 0;
  while (from < 2 && /^(?:هذا|هذي|هذاك|خلاص|من|شوف)$/.test(all[from]?.n || '') && all.length > 3) from += 1;
  const first = all[from]?.n || '';
  if (head(first) || !/^(?:ال|هال)\S{2,}$|^(?:ملف|برنامج|موقع|نافذه|صفحه|حجم|لون|خط|صوت)$|^[a-z]{3,}$/.test(first)) return null;
  for (let k = from + 1; k < Math.min(all.length, from + 8); k += 1) {
    const h = head(all[k].n);
    if (!h) continue;
    if (!h.it || h.and) return null;
    const thing = all.slice(from, k).map((x) => ({ ...x, stop: false }));
    // «اللي طلعت قدامي ما أبغاها» only says which one: this one
    const which = thing.findIndex((x) => x.n === 'اللي');
    const kept = which > 0 && !/^(?:محدد|محدده|حددته|مظلل)$/.test(thing[which + 1]?.n || '') ? thing.slice(0, which) : thing;
    const verb = { ...all[k], n: h.v, raw: h.v, say: h.v, stop: false };
    if (!all.slice(k + 1).length || all[k].stop) kept[kept.length - 1] = { ...kept[kept.length - 1], stop: Boolean(all[k].stop) };
    return [verb, ...kept, ...all.slice(k + 1)];
  }
  return null;
}
