// 5.18 «لبّ الكلام»: people do not give orders, they talk: «الجدول ما يبان كامل صغر العرض شوي، بشرح لهم منه».
// What happened, why, whom it is for and what he will do next stand around one short order. Here the sentence
// is said again as that short order («صغر العرض شوي»), in up to a few ways, and the reader that knows the plain
// words reads it. Nothing is decided here: a way that is not read whole is thrown away.
//   - what he settled on: «سكر هالنافذة لا لا بس صغرها» → «صغر هالنافذة»
//   - the thing first, the order after: «هالصفحة معلقة حدثها» → «حدث هالصفحة»
//   - the story before, the reason after
//   - a word heard a little wrong: «النافلة» → «النافذة»
//   - a button, a box or a tab by where he says it is: «زر الإرسال تحت دوسه» → «اضغط على الإرسال»

import { normalize } from './arabic.js';
import { startsOrder, thingIn, nearThing, numberIn } from './pilot-meaning.js';

const PRESS = '(?:اضغطه|اضغطها|اضغط عليه|اضغط عليها|اضغط|دوسه|دوسها|دوس عليه|دوس عليها|كبسه|كبسها|كبس عليه|كبس عليها|طقه|طقها|طق عليه|طق عليها|انقره|انقرها|انقر عليه|انقر عليها)';
const WHERE = '(?: (?:اللي )?(?:تحت|فوق|هناك|هني|علي (?:ال)?(?:يمين|يسار|جنب)|يمين|يسار|في (?:ال)?(?:زاويه|نص|طرف)))?';
/** What he is about to do himself: «بشرح لهم», «برجع له بعد شوي», «برسم دالة». */
export const HIMSELF = /^و?ب[ان]?(?:رجع|شرح|كتب|رسم|مسح|سجل|طلع|شوف|حل|وري|خلي|ستخدم|ستعمل|نقل|قول|سال|راجع|صحح|خذ|بدا|سوي|عطي|كمل|حتاج|روح|طبع|رسل|وقف|قرا|عيد|وزع|عرض|جرب|حتاجه)(?:ها|ه|هم|لهم|له|لها|لكم|كم|وا)?$/;
const PEOPLE = /^(?:ال)?(?:طلاب|طالبات|عيال|شباب|اولاد|بنات|صغار|طلبه)$/;
/** From here to the end (or to the next order) he tells something. */
function tells(w, i, raw = '') {
  const x = w[i]; const y = w[i + 1] || '';
  if (HIMSELF.test(x)) return true;
  // «أكتب فيها المثال»: with its hamza it is he who writes
  if (i > 1 && /^أ(?:كتب|شرح|رسم|شوف|حل|وري|عطي|قول|راجع|روح|حط|سوي|طلع|مسح)/.test(raw)) return true;
  if (/^(?:لا|ولا)$/.test(x) && i > 1 && /^ت\S{2,}/.test(y)) return true; // «بس لا تسكره»
  if (i > 0 && /^(?:ان|ات)\S{2,}ت$/.test(x)) return true; // «تراجع، انمسحت فقرة»
  if (/^(?:عشان|علشان|لان|لانه|لانها|لاني|لاجل|كي|مشان|بدون|راسي|المدير|المديره|المشرف|الموجه|الجرس|دام|ترا|ترى|مدري)$/.test(x)) return true;
  if (x === 'حتي' && !/^(?:اخر|الاخير|النهايه)$/.test(y)) return true;
  if (x === 'قبل' && /^(?:لا|ما|[يتان]\S{3,})$/.test(y)) return true;
  if (x === 'اللي' && (/^(?:كنت|كنا|كان|كانت|سويت|فتحت|فتحنا|اشتغلت|اشتغلنا|شرحنا|تكلمنا|ما)\S{0,3}$/.test(y) || /^(?:قاعد|جالس)\S*$/.test(y))) return true;
  if (/^(?:مثل|كيف|زي)$/.test(x) && y === 'ما') return true;
  if (x === 'كذا' && y === 'مثل') return true;
  if (x === 'لا' && /^(?:حد|احد|يجي|يدري|يشوف\S*|يضيع|يلعب\S*|ي\S{3,})$/.test(y)) return true;
  if (/^(?:اباهم|ابيهم|ابغاهم|اريدهم|خلهم|خليهم)$/.test(x) && /^ي/.test(y)) return true;
  if (/^(?:مب|مو|مش|مهب)$/.test(x) && i > 0) return true;
  if (x === 'ما' && i > 0 && !startsOrder(`و${y}`)) return true;
  if (x === 'من' && y === 'غير') return true;
  if (/^(?:في|عندي|عندنا|فيه)$/.test(x) && PEOPLE.test(y)) return true;
  if (/^(?:و)?(?:خلها|خليها|خله|خليه)$/.test(x) && /^[يت]\S{3,}$/.test(y) && !w[i + 2] && !/^(?:تكون|تصير|يكون|يصير|تطلع|يطلع)$/.test(y)) return true; // «لفها خلها تعتدل»
  return false;
}
const FILLER = /^(?:بالغلط|هني|هنا|ده|كده|دلوقتي|دخيلك|اوي|والله|بالله|ابد|ابدا|خالص|عندك|حبيبي|يعني|الظاهر|اظن|شكله|شكلها|كانه|كانها|احسن)$/;
/** From here on the words are what is written or looked for. */
const WRITES = /^و?(?:اكتب|اكتبي|اكتبلي|اكتبلنا|سجل|سجلي|دون|ابحث|ابحثي|ابحثلي|دور|دوري|دورلي)$/;
const CLITIC = /(?:ها|هم|هن|ه)$/;
const NAMES_NEXT = /^(?:كلمه|زر|زرار|قايمه|تبويب|اداه|عنوان|ملف|مجلد|باسم|اسمه|اسمها|مكتوب|من|في|علي|عن|الي|لين|هذا|هذي|كل|ورقه|صفحه|برنامج|موقع|خانه)$/;
/** Words that are an order in one place and a thing in another. */
const NOUNISH = /^(?:و)?(?:عرض|صور|صوره|سجل|خط|بدل|بعد|بين|ثاني|نسخه|كتابه|تكبير|قوي|علي|سريع|خفيف|نص|جمع|مجموع|معدل|متوسط|طباعه|حفظ|وضع|وسط|رسايل|صح|مثل|نور|شرح|حل|بحث|خلصنا|خلصت|كمل|يكمل|حذف|مسح|قص|كبير|مش|ود|سيره|بسجل|دور)$/;

/**
 * @param {string} text
 * @param {{isOrder: (n: string) => boolean, place: (n: string) => object|null}} o isOrder: a verb the plain reader knows
 * @returns {({text: string}|{steps: object[]})[]} the ways, the surest first
 */
export function cores(text, o) {
  try { return waysOf(text, o); } catch { return []; } // (never a reason for his order to be lost)
}
function waysOf(text, o) {
  let all = String(text || '').split(/\s+/).map((raw) => ({ raw: raw.replace(/^[«"“(]+|[»"”).،,؛;:!؟?]+$/g, ''), n: normalize(raw) })).filter((x) => x.n && !x.n.includes(' '));
  if (all.length < 3 || all.length > 40) return [];
  // a question is not an order, nor is «لا تفتح»
  if ((/[؟?]\s*$/.test(String(text)) && !/(?:^|\s)(?:وين|فين)\s/.test(String(text))) || /^(?:كيف|هل|متي|وش|ايش|ويش|شو|مين|منو|من فتح|ما هو|ما هي)$/.test(all[0].n) || (/^(?:لا|لاتفتح)$/.test(all[0].n) && /^ت/.test(all[1].n))) return [];
  const isOrder = (n) => o.isOrder(n) || startsOrder(`و${n}`);
  /** An order word standing where an order stands. */
  const orders = (l, i) => { const n = l[i].n; return !/^و?(?:علي|في|ل|ب|من)(?:ه|ها|هم|ي|نا)$/.test(n) && !(i > 0 && /^أ(?:كتب|شرح|رسم|شوف|حل|وري|عطي|قول|راجع|روح|حط|سوي|طلع|مسح|نزل|نقل|نسخ)/.test(l[i].raw)) && !NOUNISH.test(n) && !/^(?:ال|هال|بال|لل)/.test(n) && !HIMSELF.test(n) && isOrder(n) && !(i > 0 && NAMES_NEXT.test(l[i - 1].n)) && !(i > 0 && /^(?:لا|ما|لم)$/.test(l[i - 1].n)); };
  const and = (l, i) => i > 0 && /^و/.test(l[i].n) && orders(l, i);
  const str = (l) => l.map((x) => x.raw).join(' '); const norm = (l) => l.map((x) => x.n).join(' ');
  const word = (n) => ({ raw: n, n }); const words = (s) => s.split(' ').filter(Boolean).map(word);
  /** The part of the list whose normalized words are these, as he said them. */
  const cut = (l, part) => { const p = part.split(' '); for (let i = 0; i + p.length <= l.length; i += 1) if (p.every((y, k) => l[i + k].n === y)) return l.slice(i, i + p.length); return words(part); };

  all = all.filter((x, i) => i === 0 || x.n !== all[i - 1].n); // «وقف وقف وقف»
  // «رده مرة ثانية»: again
  for (let i = all.length - 1; i > 0; i -= 1) if (/^(?:ثانيه|اخري)$/.test(all[i]?.n) && all[i - 1].n === 'مره') all.splice(i - 1, 2);
  if (all.length > 4 && /^(?:اقصد|قصدي)$/.test(all.at(-1).n)) all = all.slice(0, -1);
  if (/^(?:يا )?خلف[وا]ن/.test(norm(all))) all = all.slice(all[0].n === 'يا' ? 2 : 1);
  while (all.length > 3 && /^(?:احسن|افضل|اوه|اوف|اه|دخيلك)$/.test(all[0].n)) all = all.slice(1);
  while (all.length > 3 && /^(?:احسن|افضل|دخيلك|شوي|بليز)$/.test(all.at(-1).n) && all.at(-1).n !== 'شوي') all = all.slice(0, -1);

  // ------------------------------------------------- what he settled on
  const fixed = (l) => {
    const s = norm(l);
    let m = /^(.+?) لا (?:لا )?(?:مب|مو|مش) (\S+) (\S+)(?: (.*))?$/.exec(s); // «مجلد الصور لا مب الصور المستندات»
    if (m && !/^(?:كذا|كذي|جذي)$/.test(m[2]) && m[1].split(' ').includes(m[2])) return [...cut(l, m[1]).map((x) => (x.n === m[2] ? word(m[3]) : x)), ...(m[4] ? cut(l, m[4]) : [])];
    m = /^(.+?) (?:لا (?:لا )?(?:استني |لحظه |انتظر )?(?:مب كذا |مو كذا |مش كذا )?(?:قصدي |اقصد |اقول )|لا (?:لا )?(?:استني|لحظه|انتظر) |اقول لك |ولا اقول(?:ك| لك) |قصدي |اقصد )(?:بس |انا |لك )*(.+)$/.exec(s) || /^(.+?) لا (?:لا )?(?:بس |لا )*(.+)$/.exec(s);
    if (!m || /^(?:حد|احد|[يت]\S{2,})(?: |$)/.test(m[2]) || /(?:^| )قبل$/.test(m[1])) return l;
    const was = cut(l, m[1]); const now = cut(l, m[2]);
    if (!orders(now, 0)) return was.length > now.length ? [...was.slice(0, was.length - now.length), ...now] : l;
    if (!CLITIC.test(now[0].n) || thingIn(now.slice(1).map((x) => x.n))) return now;
    const k = was.findIndex((x, i) => orders(was, i)); return [...was.filter((x, i) => i !== k), ...now];
  };

  // ------------------------------------------------- the story, clause by clause
  /** «… وافعل …»: where each order of the sentence begins. */
  const clauses = (l) => { const out = [[]]; l.forEach((x, i) => { if (i > 0 && (and(l, i) || /^(?:و?بعدين|و?ثم|و?بعدها)$/.test(x.n)) && out.at(-1).length) out.push([]); out.at(-1).push(x); }); return out; };
  /** Without what he only tells: from a word that begins telling, to the next order or the end. */
  const untold = (c) => {
    const out = []; const w = c.map((x) => x.n);
    for (let i = 0; i < c.length; i += 1) {
      if (FILLER.test(w[i]) && c.length > 2) continue;
      if (!tells(w, i, c[i].raw)) { if (!(w[i] === 'بس' && w[i + 1] === 'لا')) out.push(c[i]); continue; }
      let k = i + 1; while (k < c.length && !orders(c, k)) k += 1;
      // what stands just before the next order may be what it is about: «ما يبان هالجدول كبره»
      if (k < c.length) { if (CLITIC.test(w[k])) { let j = k - 1; while (j > i && !thingIn([w[j]]) && !/^(?:ال|هال)/.test(w[j])) j -= 1; if (j > i) out.push(...c.slice(j, k)); } i = k - 1; continue; }
      break;
    }
    return out;
  };
  /** The thing before the order: «هالصفحة … حدثها» → «حدث هالصفحة». @returns {object[][]} */
  const verbFirst = (c) => {
    const at = c.map((x, i) => i).filter((i) => orders(c, i)); const out = [];
    for (const k of [...at].reverse()) {
      const head = c.slice(0, k); const tail = c.slice(k + 1); const v = c[k].n;
      // «كبرها خلها ملي الشاشة»: the same thing said twice; any other order before this one is one of its own
      const other = at.filter((i) => i < k); if (other.length && !(other.length === 1 && other[0] === k - 1)) break;
      const h = head.filter((x, i) => !other.includes(i));
      if (!k) { out.push(c); continue; }
      if (!CLITIC.test(v) || !isOrder(v.replace(CLITIC, ''))) { if (tail.length) out.push(c.slice(k)); if (CLITIC.test(v)) continue; if (!tail.length) continue; continue; }
      const bare = word(v.replace(CLITIC, ''));
      // the last thing he named before it, with the words that belong to it
      const harsh = /^و?(?:احذف|امسح|شيل|شل|سكر|صك|اقفل|قفل|اغلق|خوز|طير|ازل)$/.test(bare.n);
      let j = h.length - 1; while (j >= 0 && (!(thingIn([h[j].n]) || /^(?:ال|هال)\S{3,}/.test(h[j].n)) || /^بال/.test(h[j].n) || PEOPLE.test(h[j].n))) j -= 1;
      if (j < 0) { if (h.length) out.push([bare, ...h, ...tail]); continue; }
      let a = j; while (a > 0 && (thingIn([h[a - 1].n]) || /^(?:ال|هال)/.test(h[a - 1].n) || a === 1) && !tells(h.map((x) => x.n), a - 1)) a -= 1;
      const closed = h.some((x) => /^(?:سكرت|قفلت|صكيت|اغلقت|سكرته|سكرتها|قفلتها)$/.test(x.n)) ? [word('سكرتها')] : [];
      const rel = h.findIndex((x) => x.n === 'اللي');
      if (rel > 0 && rel < j) out.push([bare, ...h, ...tail], [bare, ...h.slice(0, rel), ...tail]);
      out.push([bare, ...h.slice(a, j + 1), ...closed, ...tail]); if (a !== j && !harsh) out.push([bare, h[j], ...closed, ...tail]);
      if (a > 0) out.push([bare, ...h, ...tail]);
    }
    return out;
  };

  // ------------------------------------------------- said another way
  const named = (l) => {
    const s = norm(l); let m; const got = [];
    const press = (x) => ({ text: `اضغط على ${str(cut(l, x))}` });
    const target = (x) => ({ roles: null, roleWord: '', name: x, ordinal: null });
    const say = (x) => got.push({ text: x });
    // «الكيبورد يكتب إنجليزي حوله»: to the other one
    if ((m = /^(?:ال|هال)?(?:كيبور[دت]|كيبوورد|لوحه المفاتيح|لوحه|لغه|كتابه) (?:يكتب|يطلع|تطلع|تكتب|صار|صارت|قلب|قالب|طالع|طالعه|كله|كلها|علي)(?: لي)? (?:ب|بال|ال)?(انجليزي|انقليزي|انقلش|انجلش|عربي)(?:ه)? (?:حول|غير|بدل|اقلب|قلب|رجع)(?:ه|ها)?(?: لي)?$/.exec(s))) got.push({ steps: [{ op: 'pc', what: 'language', value: /عربي/.test(m[1]) ? 'en' : 'ar' }] });
    // «وين راح البوربوينت مالي»: his window, not a file of that name
    if ((m = /^(?:وين|هين) (?:راح|صار|اختفي|راحت|طار|غاب) (\S+)(?: (?:مالي|حقي|مالتي|حالي))?$/.exec(s))) { const p = o.place(m[1]); if (p?.op === 'open' || p?.op === 'program') got.push({ steps: [{ op: 'focus', ...(p.app ? { app: p.app } : { name: p.name }) }] }); }
    // the tab he closed
    if (/(?:^| )(?:ال|هال)?(?:تبويب|تاب|صفحه|موقع)(?: |$)/.test(s) && /(?:سكرت|قفلت|تسكر|صكيت)/.test(s) && /(?:^| )(?:رده|ردها|رجعه|رجعها|رجع|رد|افتحه|افتحها)(?: |$)/.test(s)) got.push({ steps: [{ op: 'key', key: 'reopen_tab' }] });
    if (/(?:^| )(?:شبك|وصل|اتصل|اربط)\S*(?: |$)/.test(s) && /بلوتوث/.test(s)) got.push({ steps: [{ op: 'settings', page: 'bluetooth' }] });
    // buttons, boxes, tabs, tools, by their names
    if ((m = new RegExp(`(?:^| )(?:ال)?(?:زر|زرار|بوتون|ايقونه|خيار) (.{2,30}?)${WHERE} ${PRESS}$`).exec(s)) || (m = new RegExp(`(?:^| )مكتوب(?: عليه| فيه| عليها| فيها)? (.{2,30}?)${WHERE} ${PRESS}$`).exec(s))) got.push(press(m[1]));
    if ((m = /(?:^| )(?:ال)?(?:مربع|خانه|خيار)(?: اللي)?(?: (?:جنب|عند|قدام|حق))? (.{2,30}?) (?:حط عليه(?:ا)? صح|علم عليه(?:ا)?|فعله|فعلها|اشر عليه(?:ا)?|صح عليه(?:ا)?)$/.exec(s))) got.push(press(m[1]));
    if ((m = /^(?:في )?(?:ال)?(?:خانه|مربع|حقل) (.{2,30}?) (?:اكتب|سجل|حط) (?:لي )?(?:فيها|فيه) (.+)$/.exec(s))) got.push({ steps: [{ op: 'type', field: m[1], text: str(cut(l, m[2])) }] });
    if ((m = new RegExp(`(?:^| )(?:ال)?(?:تبويب|تاب|قسم) (?!جديد|هذا|هذي|اللي)(\\S{3,}(?: \\S+)?)(?: في \\S+)? (?:افتحه|افتحها|بطله|بطلها|شغله|روح له|ادخله|ادخل عليه|${PRESS.slice(3)}$`).exec(s))) got.push(press(m[1]));
    if ((m = /^(?:في|من) (?:ال)?(?:قايمه|تبويب) (?!جديد)(\S+) (?:شيل|حط|فعل|الغ|اختار|اختر|طفي|شغل)(?: لي)? (?:(?:ال)?(?:علامه|صح|علامه صح) (?:علي |عن |من )?)?(.{2,30})$/.exec(s))) got.push({ steps: [{ op: 'press', target: target(m[1]) }, { op: 'press', target: target(m[2]) }] });
    if ((m = /^(?:ال)?(\S+(?: \S+)?) (?:اللي )?في (?:برنامج )?(.{3,20}?) (?:هاتها|هاته|اختارها|اختاره|خذها|خذه|طلعها|جيبها)$/.exec(s)) || (m = /^(?:في )(.{3,20}?) (?:اختار|اختر|خذ|هات|شغل|عطني)(?: لي)? (?:ال)?(?:اداه )(.{2,30})$/.exec(s))) {
      const back = /^في /.test(s); const p = o.place((back ? m[1] : m[2]).replace(/^(?!ال)/, '')) || o.place(`ال${back ? m[1] : m[2]}`);
      if (p && (p.op === 'open' || p.op === 'program')) got.push({ steps: [p.op === 'open' ? { op: 'focus', app: p.app } : { op: 'focus', name: p.name }, { op: 'press', target: target(back ? m[2] : m[1]) }] });
    }
    if ((m = /^(?:اختار|اختر|خذ|هات|شغل|عطني)(?: لي)? (?:ال)?اداه (.{2,30})$/.exec(s))) got.push(press(m[1]));
    if ((m = new RegExp(`(?:^| )(?:رساله|شاشه|نافذه|مربع)(?: .*)? (?:اضغط|دوس|كبس|طق|انقر)(?: لي)?(?: علي)? (موافق|نعم|لا|الغاء|تم|حسنا|اوكي|متابعه|التالي|سماح|اغلاق|خروج)(?: .*)?$`).exec(s))) got.push(press(m[1]));
    if ((m = /^.{3,60} (?:اضغط|دوس|كبس)(?: لي)?(?: علي)? (\S{2,}(?: \S+){0,3})$/.exec(s))) got.push(press(m[1]));
    // where a word is
    if ((m = /(?:^| )وين (?:\S+ )?(?:مكتوب\S*|جايبين|ذاكرين|موجود\S*|كاتبين)(?: فيها| فيه)? (?:(?:ال)?(?:كلمه|سيره|موضوع|عن) )?(\S+(?: \S+)?)(?: (?:في|ب) ?\S+)?(?: (?:طلعها|طلعه|وريني)\S*(?: لي)?)?$/.exec(s))) got.push({ steps: [{ op: 'find', text: str(cut(l, m[1].replace(/ (?:في|طلعها|طلعه)$/, ''))) }] });
    if ((m = /^وين (?:ما )?مكتوب\S* (.{2,40}?) (?:بدلها|بدله|غيرها|غيره|حولها|خلها|خله|استبدلها) (?:ب|الي |ل)?(.{2,40}?)(?: في (?:ال)?(?:ملف|مستند|صفحه|ورقه)(?: كله| كلها| كامل)?)?$/.exec(s))) got.unshift({ steps: [{ op: 'office', do: 'replace', find: str(cut(l, m[1])), with: str(cut(l, m[2])).replace(/^ب(?=ال)/, '') }] });
    if ((m = /^وين (?:راح|راحت|حطيت|طارت|ضاع|ضاعت) (.{3,50}?)(?: (?:دور|شوف|طلع)\S*(?: لي)?(?: عليها| عليه| عنها| عنه)?)?(?: في (?:ال)?(?:جهاز|كمبيوتر|لابتوب))?$/.exec(s))) say(`افتح ملف ${str(cut(l, m[1]))}`);
    if ((m = /^(?:اسال|شوف لي في|شوف في) (?:ال)?(?:قوقل|جوجل|غوغل|النت|نت) (.{3,})$/.exec(s))) say(`ابحث في قوقل عن ${str(cut(l, m[1]))}`);
    if (/(?:^| )(?:ال)?(?:نتايج|نتائج|نتيجه)(?: |$)/.test(s) && /(?:^| )(?:علي |في )?(?:ال)?(?:اول|اولي)(?: |$)/.test(s) && !/صفحه|سطر|سوال/.test(s)) say('افتح أول نتيجة');
    // «شايف التبويبات فوق الثالث منهن أبغاه», «اللي قبله من التبويبات رد عليه»
    if ((m = /(?:^| )(?:ال)?(?:(ثاني|ثالث|رابع|خامس|سادس|سابع|ثامن|اول|اخير)(?:ه)?|اللي (قبله|بعده|بعدها|قبلها))(?: |$)/.exec(s)) && /(?:^| )(?:من )?(?:ال)?(?:تبويب|تبويبات|تابات|تاب)(?: |$)/.test(s) && !/سكر|صك|قفل|جديد/.test(s)) say(m[1] ? `روح على التبويب ال${m[1]}` : `روح على التبويب اللي ${m[2].replace(/ها$/, 'ه')}`);
    // «اللي مظللنه لونه أزرق»
    if (/(?:مظلل|محدد|ظللت|حددت)/.test(s) && !/خلايا|خليه|عب/.test(s) && (m = /(?:^| )(?:لونه|لونها|لون|خله|خلها|خليه|خليها|سوه|سوها) (\S+(?: (?:غامق|فاتح))?)$/.exec(s))) say(`لون الكلام ${m[1]}`);
    if ((m = /^في (?:ال)?(?:تبويب|تاب|صفحه) جديد(?:ه)? (.{4,})$/.exec(s))) say(`افتح تبويب جديد و${str(cut(l, m[1]))}`);
    // «شغل فيديو من اليوتيوب يشرح حجم المخروط», «شغل سورة الملك من اليوتيوب»
    if ((m = /^(?:شغل|هات|طلع|افتح|حط|جيب)(?: لي| لنا| لهم)? (.*?)(?:من |في |ب)?(?:ال)?(?:يوتيوب|يوتيب)(?: (.*))?$/.exec(s))) { const q = `${m[1]} ${m[2] || ''}`.replace(/^(?:ال)?(?:فيديو|مقطع|شي)(?: عن| حق)? /, '').replace(/(?:^| )(?:من|في|ي?شرح لهم|يتكلم عن)(?= |$)/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:يشرح|يتكلم عن|عن|فيه) /, '').replace(/ (?:و?(?:يكون|يكن|خله|خليه) (?:قصير|طويل|واضح|زين|عربي)|و?ما ي(?:عدي|زيد|طول)).*$/, ''); if (q.length > 3 && !/^(?:صفحه|موقع|تبويب)/.test(q)) got.push({ steps: [{ op: 'search', engine: 'youtube', query: q }, { op: 'first', query: q, engine: 'youtube' }] }); }
    if (/^(?:كمل|شغل)(?: لي)?(?: (?:من )?(?:مكان|وين|من وين)(?: ما)? (?:وقفنا|وقفت|وصلنا))$/.test(s)) got.push({ steps: [{ op: 'combo', keys: 'mediaplay' }] });
    if (/(?:^| )(?:ال|هال)?(?:موقع|صفحه|متصفح) (?:ياخذ|تاخذ|يملي|تملي|ياخد|علي) (?:ال)?شاشه(?: كلها| كامله)?$/.test(s)) got.push({ steps: [{ op: 'key', key: 'fullscreen' }] });
    if ((m = /^(?:علم|فعل|اشر|صح|حط صح)(?: لي)?(?: علي)? (?:ال)?(?:مربع|خانه|مربح)(?: (?:اللي|مكتوب|عنده|عندها|جنبه|جنبها|عليه|عليها))+ (.{2,30})$/.exec(s))) got.push(press(m[1]));
    if ((m = /^وين (?:مكتوب\S*|موجود\S*|كاتبين) (.{2,40}?)(?: (?:هنا|هني|في \S+))?(?: (?:دور|طلع|وريني)\S*(?: \S+){0,2})?$/.exec(s))) got.push({ steps: [{ op: 'find', text: str(cut(l, m[1])) }] });
    if ((m = /^(?:في |علي )(?:ال)?(?:خليه |خانه )?(\S+ \S+) (?:اكتب|حط|سجل)(?: لي)? (.+)$/.exec(s)) && cellOf(m[1])) { const v = m[2].split(' '); const n = spokenNumber(v); got.push({ steps: [{ op: 'cell', ref: cellOf(m[1]) }, { op: 'type', text: n ?? str(cut(l, m[2])) }] }); }
    // the newest file, a file by what is in it
    if (/(?:^| )(?:اخر|احدث) (?:شي|ملف|ورقه|وحده|واحد|تنزيل)(?: (?:اللي )?(?:نزل|نزلته|نزلناه|منزل|منزله|حملته|تنزل|نزلت|نزلتها|حملناه))(?: .*)?$/.test(s) && /(?:^| )و?(?:افتح|بطل|شوف|طلع|هات|فج)/.test(s) && !/(?:^| )و?(?:سم|انقل|انسخ|ارسل|امسح|احذف|اطبع)/.test(s)) say('افتح آخر ملف نزلته');
    if ((m = /(?:^| )(?:ال)?(?:ملف|فايل|عرض|ورقه) (?:بو |اللي |الي )(?:فيه |فيها |اسمه |اسمها |مال |حق )(.{3,50}?) (?:بطله|افتحه|افتحها|بطلها|هاته|طلعه|فجه|جيبه)(?: لي)?$/.exec(s))) say(`افتح ملف ${str(cut(l, m[1]))}`);
    if ((m = /^(?:هال|ال)(ملف|مجلد|فولدر)(?: هذا)? اسمه?(?: .{0,20}?)? (?:غيره|بدله|سمه|سميه)(?: (?:خله|خليه|سمه|الي|ل))? (.{2,50})$/.exec(s))) say(`بدل اسم هذا ال${m[1]} وسمه ${str(cut(l, m[2]))}`);
    if ((m = /^(?:سو|سوي|افتح|ضيف|حط|اعمل|انشي)\S* (?:لي |لنا )?(?:ال)?(?:مجلد|فولدر) (?:جديد|فاضي)(?: (.{2,30}?))? (?:و?سمه|و?سميه|باسم|اسمه|و?خل اسمه) (.{2,50})$/.exec(s))) { const p = m[1] ? o.place(m[1].replace(/^(?:في|علي|داخل) /, '')) : null; if (!m[1] || p?.op === 'folder') got.push({ steps: [{ op: 'mkdir', name: str(cut(l, m[2])), folder: p?.folder || 'desktop' }] }); }
    if (/(?:^| )(?:ال)?(?:فلاش|فلاشه|يو اس بي)(?: |$)/.test(s) && /(?:^| )و?(?:افتح|بطل|ادخل|طلع|فج|شوف)\S*(?: |$)/.test(s) && !/انسخ|انقل|ود|حرك|احفظ|ملف|عرض|اختبار/.test(s)) got.push({ steps: [{ op: 'folder', folder: 'usb' }] });
    if ((m = /^(.{3,50}?)(?: اللي (?:في|علي) (?:ال)?(?:تنزيلات|سطح المكتب|ديسكتوب|مستندات))? (انقله|انقلها|انسخه|انسخها|وده|ودها)(?: لي)? ((?:الي|علي|في|ل|لل|ب)\S*(?: .{1,40})?)$/.exec(s))) say(`${m[2].replace(CLITIC, '')} ملف ${str(cut(l, m[1])).replace(/^(?:ال|هال)?(?:ملف|عرض) /, '')} ${m[3].replace(/^لمجله /, 'الي مجلد ').replace(/^لمجلد /, 'الي مجلد ').replace(/^(?:علي|ل|ب) ?(?:ال)?فلاشه?$/, 'الي الفلاش').replace(/^(?:لل)فلاشه?$/, 'الي الفلاش')}`);
    // «العرض خله على اليمين والمتصفح يسار», two programs side by side
    if ((m = /^(?:خل |حط )?(?:ال)?(\S{3,}(?: (?!خله|خلها|حطه|حطها|خليه|علي|في)\S+)?)(?: (?:خله|خلها|حطه|حطها|خليه))? (?:علي |في )?(?:ال)?(يمين|يسار) و(?:ال)?(\S{3,}?)(?: (?:خله|خلها|حطه|حطها|خليه))? (?:علي |في )?(?:ال)?(يمين|يسار)$/.exec(s)) && m[2] !== m[4]) {
      const at = (x) => (/^(?:عرض|سلايدات|شرايح)$/.test(x) ? { op: 'open', app: 'powerpoint' } : o.place(`ال${x}`) || o.place(x)); const a = at(m[1]); const b = at(m[3]); const side = (p, w) => ({ op: 'window', do: w === 'يمين' ? 'right' : 'left', ...(p.app ? { app: p.app } : { name: p.name }) });
      if (a && b && [a, b].every((p) => p.op === 'open' || p.op === 'program')) got.push({ steps: [side(a, m[2]), side(b, m[4])] });
    }
    if ((m = /^(?:.*? )?(?:فاتح |خل |حط |ابا |ابغي )?(?:ال)?(\S{3,}(?: \S+)?) و(?:ال)?(\S{3,}?)(?: (?:اباهم|ابغاهم|اريدهم|خلهم|حطهم|خليهم))?(?: (?:جنب|جمب) بعض| كل (?:واحد|وحده)(?: في)? نص(?: الشاشه)?| نصين| نص ونص)+(?: .*)?$/.exec(s))) say(`${`ال${m[1].split(' ').at(-1).replace(/^ال/, '')}`} يمين و${`ال${m[2]}`} يسار`);
    // «القسم الثاني أباه يبدا من ورقة جديدة»
    if (/(?:^| )(?:يبدا|ابدا|تبدا|يكون|يطلع|خله|حطه)\S* (?:من |في |علي )?(?:ال)?(?:صفحه|ورقه) (?:ال)?(?:جديده|ثانيه)(?: .*)?$/.test(s)) got.push({ steps: [{ op: 'office', do: 'page_break' }] });
    if ((m = /(?:^| )(?:بين|تباعد|مسافه|مسافات) (?:ال)?(?:سطور|اسطر|ستور)(?: (?:خلها|خله|سوها|الي|ل|علي))? (?:ال)?(\S+(?: ونص)?)$/.exec(s))) { const n = { 'واحد ونص': 1.5, 'سطر ونص': 1.5, واحد: 1, سطر: 1, اثنين: 2, سطرين: 2, دبل: 2, ضعف: 2 }[m[1]] ?? Number(m[1]); if (n >= 1 && n <= 3) got.push({ steps: [{ op: 'office', do: 'spacing', n }] }); }
    if (/(?:^| )(?:رجع|رجعه|رجعها|رجعي) (?:مثل|زي|كيف) ما كان\S*(?: .*)?$/.test(s) && !/زوم|تكبير|صوت|شاشه/.test(s)) say('تراجع');
    if ((m = /(?:^| )(?:ادمج|دمج)(?: لي)? (?:ال)?(?:خلايا )?(?:من )?(.{1,12}?) (?:لين|الي|ل|حتي) (.{1,12}?)(?: (?:لل|عشان).*)?$/.exec(s))) { const a = cellOf(m[1]); const b = cellOf(m[2]); if (a && b) got.push({ steps: [{ op: 'office', do: 'merge', range: `${a}:${b}` }] }); }
    if ((m = /(?:^| )(?:كم )?(?:مجموع|حاصل جمع) (?:ال)?(عمود \S+)(?: .*)?$/.exec(s))) say(`اجمع ال${m[1]}`);
    if ((m = /(?:ال)?(عمود \S+)(?: .*?)? (?:متوسطهن|متوسطهم|معدلهم|متوسطها|معدلها|متوسطه)$/.exec(s))) say(`متوسط ال${m[1]}`);
    if ((m = /(?:^| )(?:رتبهم|رتبها|رتب \S+|رتب)(?: لي)? (?:حسب|علي حسب|علي) (?!(?:ال)?(?:حروف|خروف|ابجد))(?:ال)?(\S{3,})(?: (.*))?$/.exec(s)) && !/^عمود$/.test(m[1])) got.push({ steps: [{ op: 'office', do: 'sort', by: m[1], ...(/(?:اعلي|اكبر|كبير|تنازلي|عالي)/.test(m[2] || '') && !/^من (?:ال)?(?:اصغر|صغير|اقل)/.test(m[2] || '') ? { desc: true } : {}) }] });
    if ((m = /^(?:رتب|صف)(?: لي)? (?:ال)?(اسماء|اسامي)(?: (?:ابجدي|ابجديا|حسب ال[حخ]روف|علي ال[حخ]روف|بالحروف|حسب الابجديه))$/.exec(s))) got.push({ steps: [{ op: 'office', do: 'sort', by: 'الاسم' }] });
    if ((m = /^(?:ال)?عمود (?:ال)?(\S{3,}) (?:.*?)?(?:احذفه|امسحه|شيله|شله)$/.exec(s)) || (m = /^(?:احذف|امسح|شيل|شل)(?: لي)? (?:ال)?عمود (?:ال)?(\S{3,})$/.exec(s))) got.push({ steps: [{ op: 'office', do: 'delete_col', by: m[1] }] });
    if ((m = /(?:^| )(?:من )?(?:هالشريحه|هالسلايد|الشريحه هذي|هني|هنا) (?:شغل|ابدا|بلش)(?: لي)? (?:ال)?عرض(?: .*)?$/.exec(s))) say('شغل العرض من هذي الشريحة');
    if (/(?:^| )(?:سود|سودها|عتم|اظلم|طفي)(?: لي)? (?:ال)?شاشه(?: (?:العرض|السلايد))?(?: شوي)?(?: .*(?:مب العرض|يطالعوني|يركزوا|ينتبهوا).*)?$/.test(s) && /سود|يطالعوني|ينتبهوا|يركزوا/.test(s)) got.push({ steps: [{ op: 'combo', keys: 'b' }] });
    if (/(?:^| )(?:كلام|نص|حكي|ترجمه)\S* (?:يطلع )?مكتوب\S* (?:تحت|علي|في) (?:ال)?(?:فيديو|مقطع)/.test(s.replace(/(?:^| )ال/g, ' '))) got.push({ steps: [{ op: 'combo', keys: 'c' }] });
    if ((m = /^(?:خل |خلي )?(?:ال|هال)?(?:صفحه|ورقه) (?:تبان |تطلع |تبين |تظهر )?(?:كامله|كلها)(?: (?:من فوق لتحت|قدامي|في الشاشه|علي الشاشه))?$/.exec(s))) got.push({ steps: [{ op: 'combo', keys: 'ctrl+backslash' }] });
    if (/^(?:خفي|نزل|صغر|خوز|شيل|طيح|سكر) (?:لي )?كل (?:شي|النوافذ|البرامج)(?: مفتوح\S*)?(?: .*)?$/.test(s) && !/^سكر/.test(s)) got.push({ steps: [{ op: 'key', key: 'show_desktop' }] });
    return got;
  };
  /** Small rewordings that make a plain order of it. */
  const reword = (l) => {
    let s = l.slice(); const n = norm(l); let m;
    if ((m = /^(?:احتاج|محتاج|نحتاج|ابا|ابغي|اريد|ابي|باغي|ودي|عايز|بدي|بدنا|بغيت) (?!ال)(شريحه|سلايد|جدول|صف|عمود|سطر|تاب|تبويب)(?: (.*))?$/.exec(n))) s = [word('ضيف'), ...s.slice(1)];
    else if ((m = /^(.+?) (?:اباه|اباها|ابغاه|ابغاها|اريده|اريدها|ابيه|ابيها|احتاجه) (?!ي?شوف|اشوف)(.+)$/.exec(n))) s = [word('خل'), ...cut(s, m[1]), ...cut(s, m[2])];
    else if ((m = /^(?:اباه|اباها|ابغاه|ابغاها|اريده|اريدها|ابيه|ابيها|ابا|ابغي|اريد) (.+)$/.exec(n)) && !orders(s, 1)) s = [word('خل'), ...s.slice(1)];
    if ((m = /^(.+?) (?:اباه|ابغاه|اريده|ابيه|اباها|ابغاها|اريدها)$/.exec(n))) s = [word('روح'), word('على'), ...cut(s, m[1])];
    // «لف على التبويب…», «اقلب على اللي بعدها»
    if (/^(?:لف|اقلب|قلب)$/.test(s[0]?.n) && s[1]?.n === 'علي') s = [word('روح'), ...s.slice(1)];
    // «سوي منها نسخة ثانية»: the thing was named before
    const from = s.findIndex((x) => /^(?:منها|منه)$/.test(x.n)); if (from > 0) { const t = s.slice(0, from).map((x) => x.n); const k = t.findIndex((x) => thingIn([x])); const v = s.findIndex((x, i) => i < from && orders(s, i)); if (k >= 0 && v > k && /نسخه/.test(n)) s = [word('كرر'), s[k]]; }
    return s;
  };
  /** Words nobody knows that are one letter away from a thing: heard wrong. */
  const heard = (l) => l.map((x, i) => { const y = !thingIn([x.n]) && !isOrder(x.n) && !o.place(x.n) && !(i && o.place(`${l[i - 1].n} ${x.n}`)) && !(i && /^(?:كلمه|باسم|اسمه|عن|سيره)$/.test(l[i - 1].n)) ? nearThing(x.n) : null; return y ? word(y) : x; });

  // ------------------------------------------------- words he wants written or looked for are his: nothing of them is touched
  const wr = all.findIndex((x, i) => WRITES.test(x.n) && !(i > 1 && /^أ/.test(x.raw)) && !/^(?:عليها|عليه|عنها|عنه)$/.test(all[all[i + 1]?.n === 'لي' ? i + 2 : i + 1]?.n));
  if (wr >= 0) {
    if (/^(?:عندك|عندي)$/.test(all[wr + 1]?.n) && all.length > wr + 3) all.splice(wr + 1, 1);
    const box = named(all).filter((x) => x.steps?.some((s) => s.field || s.op === 'cell' || s.op === 'find')); const head = all.slice(0, wr);
    if (wr === 0 || head.some((x, i) => orders(head, i))) return box.length ? box : [{ text: str(all) }];
    return [...box, { text: str(all.slice(wr)) }];
  }

  // ------------------------------------------------- put together
  const out = []; const seen = new Set([norm(all)]);
  const add = (x) => { if (x.steps) { const k = JSON.stringify(x.steps); if (!seen.has(k)) { seen.add(k); out.push(x); } return; } const k = normalize(x.text); if (k && !seen.has(k)) { seen.add(k); out.push(x); } };
  const flat = (cs) => cs.flat();
  const settledOn = fixed(all); const lists = [settledOn]; if (settledOn !== all && norm(settledOn) !== norm(all)) seen.delete(norm(settledOn));
  const h = heard(settledOn); if (norm(h) !== norm(settledOn)) lists.unshift(h);
  for (const l of lists) {
    const soft = clauses(l).map((c) => reword(untold(c))).filter((c) => c.length);
    if (!soft.length) continue;
    if (soft.length === 1) for (const x of named(soft[0])) add(x);
    for (const x of named(l)) add(x);
    add({ text: str(flat(soft)) });
    // the thing first: every clause its own best way (the first clause may have a few)
    const ways = soft.map((c) => { const v = verbFirst(c); return v.length ? v : [c]; });
    for (let k = 0; k < Math.max(...ways.map((w) => w.length)) && k < 5; k += 1) { const c = ways.map((w) => w[Math.min(k, w.length - 1)]); add({ text: str(flat(c)) }); if (c.length === 1) for (const x of named(c[0])) add(x); }
  }
  return out.slice(0, 16);
}

/** The sentence with the words that were heard a letter wrong put right («المفصلة» → «المفضلة»), or the same. */
export function heardRight(text, o) {
  const all = String(text || '').split(/\s+/).filter(Boolean); const n = all.map((x) => normalize(x.replace(/[.،,؛;:!؟?]+$/, '')));
  if (all.length < 2 || n.some((x) => WRITES.test(x) || /^(?:باسم|وسمه|سمه|سميه|كلمه|بكلمه|اسمه)$/.test(x))) return text;
  return all.map((x, i) => { const y = !n[i].includes(' ') && !thingIn([n[i]]) && !o.isOrder(n[i]) && !startsOrder(`و${n[i]}`) && !o.place(n[i]) && !(i && o.place(`${n[i - 1]} ${n[i]}`)) && !HIMSELF.test(n[i]) ? nearThing(n[i]) : null; return y || x; }).join(' ');
}

/** «خمسة وعشرين» → «25», or null. */
function spokenNumber(w) { const r = numberIn(w); return r && r.n === w.length ? String(r.v) : null; }

const LETTERS = { اي: 'A', ايه: 'A', بي: 'B', سي: 'C', دي: 'D', اي_: 'E', اف: 'F', جي: 'G', اتش: 'H', اش: 'H', جاي: 'J', كي: 'K' };
const COUNT = { واحد: 1, اثنين: 2, ثلاثه: 3, اربعه: 4, خمسه: 5, سته: 6, سبعه: 7, ثمانيه: 8, تسعه: 9, عشره: 10 };
/** «إيه واحد» → A1. */
function cellOf(x) {
  const m = /^(?:ال)?(?:خليه )?([a-z]|\S+) (\S+)$/.exec(x.trim()) || /^([a-z])(\d+)$/.exec(x.trim()); if (!m) return null;
  const c = /^[a-z]$/.test(m[1]) ? m[1].toUpperCase() : LETTERS[m[1]]; const r = COUNT[m[2]] ?? Number(m[2]);
  return c && Number.isInteger(r) && r > 0 ? `${c}${r}` : null;
}
