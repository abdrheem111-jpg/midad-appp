// 5.13 «الطيّار»: the teacher's whole order for the computer, understood here at once.
//
// Before this, «افتح الوورد» or «صغر النافذة» went to the mind in the cloud and came back seconds
// later, and an order of several steps cost one trip per step. This file reads the whole sentence as
// a list of steps («افتح المفكرة واكتب مرحبا وبعدين احفظ» → open, type, save) with ordinary code: no
// model, nothing sent anywhere. The page (renderer/pilot-ui.js) runs the steps, the main process
// (main/actions/pilot.js) does each one and waits for the window or the button instead of sleeping.
//
// The rule that keeps it honest: a part it does not know FOR SURE is never guessed. The steps before
// it are done, and the rest of the sentence goes to the mind (`rest`). Questions, «لا تفتح…», words to
// the pupils and anything about passwords are not orders at all (null).
// The idea of acting while the teacher still talks comes from OpenAI's Skydive (Dec 2026); the code
// is Khalfoun's own. Pure: no I/O.

import { normalize, parseNumberToken } from './arabic.js';
import { APPS, recognize } from './intents.js';
import { KNOWN_APP_WORDS } from './app-match.js';
import { KEYS, keyFor } from './keys.js';
import { colourValue, findColour, hexOf, readColour } from './colours.js';
import { saidStep, windowSaid, whereWord, turnRound } from './pilot-said.js';
import { inkClause, cleanInk, inkText, colourOfWords } from './ink-orders.js';
import { parseTarget } from './ui-resolve.js';
import { isFast } from './fast-layer.js';
import { BLOCKED_PROGRAM, blockedKeys } from './shell-guard.js';
import { numberIn, meaningOf, writeInside, plainWords, startsOrder } from './pilot-meaning.js';
import { cores, heardRight, HIMSELF } from './pilot-core.js';
import { forbids, keyOf } from './turn-gate.js';

/** The most steps one order may have. */
export const MAX_STEPS = 10;

const bare = (w) => w.replace(/^ال(?=..)/, '');
const set = (s) => new Set(s.split(' '));

// ---------------------------------------------------------------- the words

const OPEN = set('افتح افتحي افتحلي فج شغل شغلي شغللي طلع هات ادخل خش بطل');
const GO = set('روح ارجع رجعني ودني وديني انتقل حول اذهب خذني سير رد ردني ادخل خش');
const BRING = set('جيب جيبلي هات عطني اعطني');
const CLOSE = set('سكر سكري سكرلي اقفل قفل اغلق غلق بند صك طفي');
const PRESS = set('كبس نقر رص طق اضغط اضغطي ضغط دوس دس اكبس انقر كليك كلك دبل');
const CHOOSE = set('اختار اختر اختاري');
const TYPE = set('اكتب اكتبي اكتبلي دون');
const SEARCH = set('ابحث ابحثي ابحثلي دور دوري دورلي سيرش سرتش');
const SHRINK = set('صغر نزل خفي خوز وخر ابعد طيح');
const GROW = set('كبر');
const PUT = set('حط خل خلي حرك وده ودي');
const SCROLL = set('انزل نزل اطلع اصعد');
const MEDIA_ON = set('شغل كمل');
const MEDIA_OFF = set('وقف اوقف');
const WAIT = set('انتظر استنى استني اصبر');
const OTHER = set('انسخ انسخي انسخه انسخها قص قصه قصها الصق الصقه الصقها لصق احفظ احفظه احفظها اطبع اطبعه اطبعها حدد ظلل تراجع حدث وسط لون خذ صور ارفع وطي قصر اكتم زيد قلل بدل غير رجع قرب ابدا');

/** Every word an order can start with (after «و», «ثم», a comma…). */
const VERBS = new Set([set('علم وريني بعد ظهر'), OPEN, GO, BRING, CLOSE, PRESS, CHOOSE, TYPE, SEARCH, SHRINK, GROW, PUT, SCROLL, MEDIA_ON, MEDIA_OFF, WAIT, OTHER].flatMap((x) => [...x]));
/** Orders only the mind can do: they end the part before them, and the sentence goes to it from there. */
const FOR_THE_MIND = set('سو سوي سويلي جهز جهزلي اشرح ترجم لخص احسب حل ارسم اقرا علمني قول قولي حضر اعمل صمم رتب ضيف اضف عدل صلح ارسل شوف سم سمي احذف امسح شيل وصل قدم سرع عيد كرر نقص');
/** 5.18: said only about the pen on the screen (core/ink-orders.js); alone in the middle of a sentence they start nothing. */
const FOR_THE_PEN = set('حوط حوطي ظللي اشر علملي خطط غمق فتح اصبغ صبغ لونلي نظف شل ازل دير كتبلي رسملي ارسمي ارسملي حرك كنسل');
/** «و» before these is often part of the words themselves («وغير ذلك», «وحل»…): inside a text they are only words. */
/** Said only in a few ways of saying one step (core/pilot-said.js); alone they start nothing. */
const RARE = set('زود قوي خفف كرر مد مدد وسع استرجع انشي قف ورني ملي تخط تخطي تخطا طوف سكب تجاوز عدي جدد نعش رفرش الغ الغي كنسل امحي غلطت قلب مش امش خزن سيف ثبت لم كوبي');
const SOFT = set('غير حل دور قص صور كمل وقف نزل رد سير حضر قرب شوف قول خذ قدم عيد');
/** Words that only join two orders. */
const THEN = set('ثم وبعدين بعدين وبعدها بعدها وبعده وعقب عقب وعقبها عقبها وثم');
/** «افتح الوورد، لا البوربوينت»: what he said before is taken back. */
const REPLACE = set('لا اقصد قصدي بالاصح');

const LEAD = set('تو باغي محتاج خلفون خلفان طيب زين اوكي اوك ممكن بليز الحين يلا يالله تمام خلنا بسرعه اولا ابغي ابغا ابا ابي بغيت اريد ودي');
/** «ابغى صفحة الواي فاي», «باغي تبويب جديد»: he wants a thing, and does not say «افتح». */
const WANT = set('ابغي ابغا ابا ابي بغيت اريد باغي محتاج');
const A_THING = /^(?:ال)?(?:تبويب|تاب|صفحه|اعدادات|مجلد|ملف|برنامج|موقع)$/;
/** Kind words after an order. */
const THANKS = /(?:^| )(?:(?:الله )?(?:يعطيك|يعافيك|يخليك|يسلمك)(?: (?:ال)?عافيه)?|مشكور|تسلم|ما قصرت|يا خلفون|يا خلفان|لو سمحت|من فضلك|اذا سمحت|بارك الله فيك|لو تكرمت|ما عليك امر|شوي|لحظه)$/;
/** Why he wants it («…عشان اللي ورا يشوفوا», «…قبل لا تنقطع الكهربا»): not part of the order. */
const BECAUSE = /^(?:عشان|علشان|لان|لانه|لانها|عن|قبل)$/;
const LEAD2 = new Set(['يا خلفون', 'يا خلفان', 'لو سمحت', 'من فضلك', 'اول شي', 'اذا سمحت']);
const TAIL = set('تو الحين بسرعه بليز خلفون خلفان اوكي بس خلاص بعد زين');
/** «ممكن تفتح…», «بغيتك تسكر…»: an order in the polite form (never after «هل», «لا», «كيف»). */
const POLITE = set('ممكن تقدر بغيتك ابغاك اباك ابيك اريدك');
const YOU = { تفتح: 'افتح', تسكر: 'سكر', تقفل: 'اقفل', تشغل: 'شغل', تروح: 'روح', ترجع: 'ارجع', تبحث: 'ابحث', تدور: 'دور', تضغط: 'اضغط', تكتب: 'اكتب', تصغر: 'صغر', تكبر: 'كبر', تنسخ: 'انسخ', تلصق: 'الصق', تحفظ: 'احفظ', تطبع: 'اطبع', توصل: 'وصل', تسوي: 'سوي', تطفي: 'طفي', تخلي: 'خلي', تحط: 'حط', تنزل: 'نزل', تطلع: 'طلع', تجيب: 'جيب', تختار: 'اختار', توقف: 'وقف', ترفع: 'ارفع', تحدد: 'حدد', تلون: 'لون' };

// words that mean he is not giving Khalfoun an order for the computer
const NOT_AN_ORDER = set('كيف ليش ليه لماذا هل متي وين ما مب مو لا لين اذا من');
const TO_THE_CLASS = /(?:^|\s)(?:دفتر\S*|دفاتر\S*|كتابك\S*|كتابكم|ورقتك|اوراقكم|السبوره|اللوح)(?:\s|$)|^يا\s/;
export const SECRET = /كلمه\s*(?:ال)?(?:سر|مرور)|باسوورد|باسورد|الرقم السري|رمز التحقق|password/;
// «اكتب لي ورقة عمل عن الكسور»: he wants it composed, not these words typed: the mind's job
const COMPOSE = /^(?:\S+ )?(?:ورقه|اوراق|ملخص|قصه|رساله|خطه|دعوه|مقال|مقاله|فقره|تقرير|اسيله|سوال|سوالين|تمرين|تمارين|شرح|ايميل|بريد|اعلان|تحضير|اختبار|مسايل|مساله|مثال|امثله|تعريف|خاتمه|مقدمه|شهاده|بطاقه|كلمتين|سطرين|جدول|كود|كلام|شي|نص|قايمه|رد|تعليق|نقاط)(?:\s|$)/;
/** What to write is somewhere else («اكتب الجواب»): the mind finds it. */
const NOT_THE_WORDS = /^(?:الجواب|الحل|الشرح|الملخص|الاسيله|الاسئله|هذا|هذي|اللي|عليه|عليها)(?:\s|$)/;
/** A place that is not the program in front: the notebook, a PDF, the board, a cell («اكتب … في البي دي اف»). */
const ELSEWHERE = /^(?:علي|في|ب) (?:ال)?\S+(?:\s|$)|(?:^|\s)(?:في|علي) (?:ال|ه|هال)?(?:ملف|بي دي اف|pdf|دفتر|سبوره|لوح|ورقه|صفحه|شاشه|شريحه|جدول|خليه|خانه|مربع|نوته)(?:\s|$)/;
/** «اكتب اسمك», «خطك ما يبان»: said to a pupil, or for the mind to judge. */
const TO_SOMEONE = /(?:^|\s)(?:ال)?(?:اسم|خط|كتاب|دفتر|ورقت|قلم|ايد|يد|صوت|مكان|حل|جواب|واجب|شنطت|زميل|جنب|عند|ناتج|رسمت|كرسي|راس|دور|فكرت|طاولت|جوال|موبايل)(?:ك|كم|كن)(?:\s|$)/;
/** Something only eyes can find («الشي الأزرق اللي فوق»). */
const BY_LOOK = /(?:^|\s)(?:ال)?(?:شي|لون|احمر|ازرق|اخضر|اصفر|حمرا|زرقا|خضرا|صفرا|كبير|كبيره|صغير|صغيره)(?:\s|$)|(?:^|\s)اللي(?:\s|$)|^(?:عليه|عليها|هذا|هذي|هني|هنا|هناك)$/;
/** A verb with «it» on it: «سكره», «خلها», «كبرها». */
const PRONOUN = /^(.{2,}?)(?:ها|ه|هم)$/;

/** The order word in a word: «سكر» → سكر, «سكره» → سكر + it; null when it is not one. */
function orderWord(x) {
  if (!x) return null;
  if (VERBS.has(x)) return { v: x, it: false };
  if (keyFor(x)) return { v: x, it: false };
  if (FOR_THE_MIND.has(x)) return { v: x, it: false, mind: true };
  if (FOR_THE_PEN.has(x)) return { v: x, it: false, pen: true };
  if (RARE.has(x)) return { v: x, it: false, rare: true };
  const m = PRONOUN.exec(x);
  if (m) for (const stem of [m[1], `${m[1]}ي`]) { if (VERBS.has(stem)) return { v: stem, it: true }; if (FOR_THE_MIND.has(stem)) return { v: stem, it: true, mind: true }; if (FOR_THE_PEN.has(stem)) return { v: stem, it: true, pen: true }; }
  return null;
}

// ---------------------------------------------------------------- the names

/** Sites only an order for the computer opens (their names are too near other words for the quick matcher). */
const MORE_SITES = [
  { id: 'gmail', kind: 'url', url: 'https://mail.google.com', names: ['الجيميل', 'جيميل', 'الجي ميل', 'جي ميل', 'gmail'] },
  { id: 'geogebra', kind: 'url', url: 'https://www.geogebra.org', names: ['موقع جيوجبرا', 'موقع الجيوجبرا', 'موقع جيو جبرا'] }, // (the program itself opens by its name)
  { id: 'whatsapp', kind: 'url', url: 'https://web.whatsapp.com', names: ['واتساب ويب', 'الواتساب ويب', 'واتس ويب'] },
];
const NAMES = new Map();
for (const a of [...APPS, ...MORE_SITES]) for (const n of a.names) { NAMES.set(n, a); NAMES.set(bare(n), a); }
const PROGRAMS = new Map();
for (const [ar, en] of KNOWN_APP_WORDS) for (const n of ar) { PROGRAMS.set(n, en); PROGRAMS.set(bare(n), en); }
const OFFICE = new Set(['word', 'excel', 'powerpoint']);

/** A font's name: letters, digits and spaces, nothing else. */
export const FONT_NAME = /^[A-Za-z][A-Za-z0-9 ]{1,38}$/;

/** Windows settings pages by what a teacher calls them (a fixed list: main opens nothing else). */
export const SETTINGS_PAGES = Object.freeze({
  'network-wifi': ['الواي فاي', 'واي فاي', 'الوايفاي', 'الشبكه', 'النت', 'الانترنت'],
  bluetooth: ['البلوتوث', 'بلوتوث'],
  display: ['الشاشه', 'العرض'],
  sound: ['الصوت'],
  printers: ['الطابعه', 'الطابعات'],
  powersleep: ['البطاريه', 'الطاقه'],
  'personalization-background': ['الخلفيه'],
  regionlanguage: ['اللغه', 'اللغات'],
  windowsupdate: ['التحديثات', 'التحديث'],
  appsfeatures: ['البرامج', 'التطبيقات'],
  mousetouchpad: ['الماوس'],
  dateandtime: ['الوقت', 'التاريخ', 'الساعه'],
  project: ['البروجكتر', 'العرض علي البروجكتر'],
  colors: ['الالوان', 'الوضع الداكن', 'الوضع الغامق', 'الوضع الليلي', 'الثيم'],
  notifications: ['الاشعارات', 'التنبيهات'],
  nightlight: ['الضوء الليلي', 'الاضاءه الليليه'],
});
const PAGES = new Map();
for (const [id, names] of Object.entries(SETTINGS_PAGES)) for (const n of names) { PAGES.set(normalize(n), id); PAGES.set(bare(normalize(n)), id); }

/** A program, site or folder he named, or null. */
export function findPlace(name) {
  const n = String(name || '').replace(/^(?:برنامج|تطبيق|موقع)\s+/, '').trim();
  if (!n) return null;
  const a = NAMES.get(String(name).trim()) || NAMES.get(n) || NAMES.get(bare(n));
  if (a) return a.kind === 'url' ? { op: 'url', app: a.id, url: a.url } : a.kind === 'folder' ? { op: 'folder', folder: a.id } : { op: 'open', app: a.id };
  const p = PROGRAMS.get(n) || PROGRAMS.get(bare(n));
  if (p) return BLOCKED_PROGRAM.test(p) || BLOCKED_PROGRAM.test(n) ? null : { op: 'program', name: p };
  // a program typed or heard in English («GeoGebra», «Canva»)
  if (/^[a-z][a-z0-9 .+-]{2,30}$/.test(n) && !BLOCKED_PROGRAM.test(n)) return { op: 'program', name: n };
  return null;
}

const KEY_NAMES = {
  هروب: 'esc', الهروب: 'esc', انتر: 'enter', انتير: 'enter', enter: 'enter', مسافه: 'space', سبيس: 'space', اسكيب: 'esc', esc: 'esc', تاب: 'tab', tab: 'tab',
  باكسبيس: 'backspace', ديليت: 'delete', delete: 'delete', كنترول: 'ctrl', كنترل: 'ctrl', ctrl: 'ctrl', control: 'ctrl', شفت: 'shift', shift: 'shift', التر: 'alt', الت: 'alt', alt: 'alt',
  هوم: 'home', اند: 'end', زايد: 'plus', ناقص: 'minus',
};
const LETTERS = { اس: 's', سي: 'c', في: 'v', زد: 'z', اكس: 'x', بي: 'b', اي: 'a', واي: 'y', اف: 'f', ان: 'n', تي: 't', دبليو: 'w', بيه: 'p' };
const ARROWS = { يمين: 'right', يسار: 'left', فوق: 'up', تحت: 'down' };
const TIMES = { مرتين: 2, مره: 1 };

/** «انتر», «كنترول اس», «سهم يمين», «F5» → "enter", "ctrl+s", "right", "f5"; null when it is not a key. */
export function keyCombo(words) {
  const out = []; let times = 1;
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (w === 'زر' || w === 'علي' || w === 'مفتاح' || w === 'و') continue;
    if (TIMES[w]) { times = TIMES[w]; continue; }
    if (words[i + 1] === 'مرات') { const n = parseNumberToken(w) ?? Number(w); if (n >= 2 && n <= 20) { times = n; i += 1; continue; } return null; }
    if (/^(?:ال)?(?:سهم|اسهم)$/.test(w)) { const a = ARROWS[bare(words[i + 1] || '')] || ARROWS[words[i + 1]]; if (!a) return null; out.push(a); i += 1; continue; }
    if (KEY_NAMES[w]) { out.push(KEY_NAMES[w]); continue; }
    if (/^f([1-9]|1[0-2])$/.test(w)) { out.push(w); continue; }
    if (w === 'اف' && !out.length) { const n = parseNumberToken(words[i + 1]); if (n >= 1 && n <= 12) { out.push(`f${n}`); i += 1; continue; } }
    const mod = ['ctrl', 'shift', 'alt'].includes(out[out.length - 1]);
    if (mod && /^[a-z0-9]$/.test(w)) { out.push(w); continue; }
    if (mod && LETTERS[w]) { out.push(LETTERS[w]); continue; }
    return null;
  }
  if (!out.length || out.length > 4 || ['ctrl', 'shift', 'alt'].includes(out[out.length - 1])) return null;
  const keys = out.join('+');
  return blockedKeys(keys) ? null : { keys, times };
}

// ---------------------------------------------------------------- one part of the order

const SIDE = { يمين: 'right', يسار: 'left', شمال: 'left' };
const sideOf = (w) => SIDE[w] || SIDE[bare(w || '')] || null;
const THIS_WINDOW = /^(?:هالنافذه|(?:هذي |هذه )?النافذه(?: هذي)?|(?:هذا )?البرنامج(?: هذا)?|هالبرنامج|نافذه)$/;
const strip = (w, words) => { let i = 0; while (i < w.length && words.has(w[i])) i += 1; return w.slice(i); };
const FOR_ME = set('لي لنا لهم');
const TO = set('علي ع الي لل ل في');
const toName = (w) => w.map((x, i) => (i === 0 ? x.replace(/^لل(?=..)/, 'ال').replace(/^ل(?=[^ا].{2,})/, '') : x));

/** Where a program is in the order: «في الوورد», «بالوورد». */
function placeAtEnd(w) {
  for (const n of [1, 2]) {
    if (w.length <= n) continue;
    const at = w.length - n;
    let name = w.slice(at).join(' '); let cut = at;
    if (w[at - 1] === 'في') cut = at - 1;
    else if (/^بال/.test(name)) name = name.slice(1);
    else continue;
    const p = findPlace(name);
    if (p && (p.op === 'open' || p.op === 'program')) return { place: p, words: cut };
  }
  return null;
}

/** A program with a site of its own (WhatsApp): its window, when he makes it small or closes it. */
const windowed = (p) => (p?.op === 'url' && p.app === 'whatsapp' ? { op: 'program', name: 'whatsapp' } : p);
const whose = (p) => (p.op === 'program' ? { name: p.name } : { app: p.app });
const focusOf = (p) => (p.op === 'open' ? { op: 'focus', app: p.app } : p.op === 'program' ? { op: 'focus', name: p.name } : p);
const RIBBON = new Set(['ادراج', 'الادراج', 'تصميم', 'التصميم', 'تخطيط', 'مراجعه', 'المراجعه', 'انتقالات', 'الانتقالات', 'حركات', 'الحركات']);
const isProgram = (p) => p?.op === 'open' || p?.op === 'program';
const isWindowStep = (s) => ['open', 'program', 'focus', 'url', 'folder', 'window', 'settings', 'file'].includes(s?.op);

/** The same key said in other ways. */
const KEY_SAID = [
  [/^(?:رجع|ارجع) (?:اللي |الي )?(?:كان قبل|قبل|سويته|مسحته|حذفته)$|^(?:رجع|ارجع) (?:ال)?(?:خطوه|حركه)(?: وحده)?(?: ورا)?$/, 'undo'],
  [/^احفظ (?:ال|ه|هال)?(?:شغل|تعديل|تعديلات|تغييرات|ورقه|جدول|عرض|شرايح)$/, 'save'],
  [/^(?:الصق|الصقه|الصقها|لصق) (?:هني|هنا|هناك|فيه|فيها)$/, 'paste'],
  [/^(?:علم|حدد|ظلل) (?:علي )?(?:كل شي|(?:ال)?كلام كله|(?:ال)?نص كله|كل (?:ال)?(?:كلام|نص|صفحه))$/, 'select_all'],
  [/^(?:انسخ|خذ نسخه من) (?:ال|ه|هال)?(?:كلام|نص|جدول|صوره|فقره|سطر)?(?: ?(?:اللي )?(?:ال)?(?:محدد|معلم عليه|حددته))?$/, 'copy'],
  [/^قص (?:ال|ه|هال)(?:كلام|نص|جدول|صوره|فقره|سطر)(?: (?:ال)?محدد)?$/, 'cut'],
  [/^(?:عطني|اعطني|هات|جيب|وريني|روح|انتقل|وديني|ودني) (?:علي |ل)?(?:لل|ال)?(?:شريحه|سلايد) (?:اللي )?(?:بعد(?:ها)?|عقب(?:ها)?|الجايه|التاليه)$|^(?:ال)?(?:شريحه|سلايد) (?:اللي )?(?:بعدها|عقبها|التاليه|الجايه)$/, 'next_slide'],
  [/^(?:عطني|اعطني|هات|جيب|وريني) (?:ال)?(?:شريحه|سلايد) (?:اللي )?(?:قبل(?:ها)?|السابقه)$/, 'prev_slide'],
  [/^(?:انزل|روح|سير) (?:لين |ل|الي |علي )?(?:اخر|تحت خالص|نهايه)(?:ها)?(?: (?:ال|ه|هال)?(?:صفحه|ملف|مستند))?$/, 'bottom'],
  [/^(?:اطلع|اصعد|روح|سير) (?:لين |ل|الي )?(?:فوق )?(?:عند |ل)?(?:اول|بدايه)(?:ها)? ?(?:(?:ال|ه|هال)?(?:صفحه|ملف|مستند))?$|^(?:اطلع|اصعد) لين فوق$/, 'top'],
  [/^(?:صغر|نزل) (?:ال)?(?:نوافذ|برامج) (?:كلها|كلهن|كلهم)$/, 'show_desktop'],
  [/^(?:افتح|شغل|زيد|سوي) (?:ال)?(?:تاب|تبويب) (?:ثاني|جديد|فاضي)(?: في (?:ال)?(?:متصفح|كروم|ايدج))?$/, 'new_tab'],
  [/^(?:قرب|كبر) (?:ال|ه|هال)?(?:صفحه|شاشه) شوي$/, 'zoom_in'],
  [/^(?:بعد|صغر) (?:ال|ه|هال)?(?:صفحه|شاشه) شوي$/, 'zoom_out'],
  [/^تراجع(?: (?:خطوه|مره)(?: وحده)?(?: ورا)?| عن (?:اخر شي|اللي)(?: سويته)?)?$/, 'undo'],
  [/^(?:انسخ|انسخلي) (?:اللي |ال)?(?:محدد|حددته|اللي حددته)$/, 'copy'],
  [/^(?:الصق|لصق) (?:اللي )?(?:نسخته|نسخناه|المنسوخ)(?: هني| هنا| فيه)?$/, 'paste'],
  [/^(?:ارجع|روح|انتقل|رد) (?:علي |ل)?(?:لل|ال)?شريحه (?:اللي )?(?:قبل(?:ها)?|السابقه)$/, 'prev_slide'],
  [/^(?:روح|انتقل) (?:علي |ل)?(?:لل|ال)?شريحه (?:اللي )?(?:بعد(?:ها)?|الجايه|التاليه)$/, 'next_slide'],
  [/^(?:ارفع|طلع|ودي) (?:ال|ه|هال)?صفحه (?:(?:لين |ل|الي )(?:فوق|اولها)|اولها)$/, 'top'],
  [/^(?:نزل|ودي) (?:ال|ه|هال)?صفحه (?:(?:لين |ل|الي )(?:تحت|اخرها)|اخرها)$/, 'bottom'],
  [/^(?:نزل|صغر|خفي) (?:كل|جميع) (?:النوافذ|البرامج)(?: .*سطح المكتب)?$/, 'show_desktop'],
  [/^(?:ظهر|وريني) (?:لي )?سطح المكتب$/, 'show_desktop'],
];
/** «سو نسخ», «سوي حجم الخط عشرين»: making, but only what a key or the text's look does. */
const MAKE = set('سو سوي سويلي اعمل');
const MADE = { نسخ: 'copy', لصق: 'paste', حفظ: 'save', قص: 'cut', طباعه: 'print', تراجع: 'undo', 'تحديد الكل': 'select_all', 'تبويب جديد': 'new_tab', 'تاب جديد': 'new_tab' };
function madeStep(w) {
  if (!MAKE.has(w[0])) return null;
  const said = strip(w.slice(1), FOR_ME).join(' ').replace(/ (?:حق |لل|ل|مال )?(?:ال)?(?:كلام|نص|ملف)(?: (?:ال)?محدد)?$/, '');
  if (Object.hasOwn(MADE, said)) return [{ op: 'key', key: MADE[said] }];
  return looksOf(w);
}

/** «دليل المعلم اللي في الصفحة», «البوربوينت اللي كان مفتوح», «الإعدادات مال الويندوز»: how many words name it, or 0. */
function pointed(w) {
  const m = / (?:اللي (?:في|علي|ب)? ?(?:ال|ه|هال|بال|بهال)?(?:صفحه|شاشه|نافذه|قدامي|قدامك|شريط|يمين|يسار)|(?:اللي )?(?:كان |كنت |كنا |من )?(?:مفتوح|مفتوحه|المفتوح|المفتوحه|فاتحه|فاتحنه|فاتحينه|شغال|شغاله|اشتغل عليه|نشتغل عليه)|(?:مال|حق|حقت|مالت) (?:ال)?(?:ويندوز|كمبيوتر|جهاز|لابتوب))(?: (?:من )?(?:قبل|اول|تحت|شوي|ورا|الحين))*$/.exec(w.join(' '));
  if (!m) return 0;
  const n = w.join(' ').slice(0, m.index).split(' ').length;
  return n >= 2 ? n : 0;
}

/**
 * One part of an order → its steps, or null when it is not understood for sure.
 * @param {string[]} w its normalized words, the order word first  @param {string[]} raw the same words as said
 * @param {{prev: object|null, ctx: object, it: boolean}} env prev: the step before it; it: «سكره»
 */
function parseClause(w, raw, env) {
  while (w.length > 1 && TAIL.has(w[w.length - 1])) { w = w.slice(0, -1); raw = raw.slice(0, -1); }
  if (!w.length) return null;
  if (!TYPE.has(w[0]) && !SEARCH.has(w[0])) { const n = pointed(w); if (n) { w = w.slice(0, n); raw = raw.slice(0, n); } }
  if (PRESS.has(w[0]) || GO.has(w[0]) || OPEN.has(w[0])) { const at = w.findIndex((x, i) => i > 0 && x === 'اللي' && /^(?:مكتوب|اسمه|اسمها|يقول)$/.test(w[i + 1] || '')); if (at > 0) { const n = /^(?:عليه|عليها|فيه|فيها)$/.test(w[at + 2] || '') ? 3 : 2; if (w.length > at + n) { const but = (l) => [...l.slice(0, at), ...l.slice(at + n)]; w = but(w); raw = but(raw); env = { ...env, says: but(env.says || raw) }; } } }
  const { prev, ctx, it } = env;
  const v = w[0]; const said = w.join(' ');
  const r = strip(w.slice(1), FOR_ME); const rawRest = r.length ? raw.slice(-r.length) : [];
  const sayRest = r.length ? (env.says || raw).slice(w.length - r.length, w.length) : []; // the same words with their signs
  const rest = r.join(' ');
  if (SECRET.test(said)) return null;

  // ---- «سكره», «كبرها», «حطها يمين»: the window he just worked on
  if (it) {
    // «كبر الخط وخله أحمر», «…وبعده وسطه»: the same words again
    if (prev?.op === 'type' && !prev.field) { const f = looksOf([v, 'الكلام', ...r]); return f ? f.map((x) => ({ ...x, on: 'typed' })) : null; }
    if (prev?.op === 'key' && prev.key === 'select_all') return looksOf([v, 'الكلام', ...r]);
    if (prev?.op === 'format') return looksOf([v, 'الخط', ...r]);
    // (without his name «سكره», «طفيها» are a book, a door or a light, unless a window was just opened)
    if (CLOSE.has(v) && !r.length) return prev || ctx.named || (isWindowStep({ op: ctx.lastOp }) && v !== 'طفي') ? [{ op: 'window', do: 'close' }] : null;
    if (['slide', 'scroll', 'find', 'back', 'key'].includes(prev?.op) && (GROW.has(v) || SHRINK.has(v)) && /^(?:شوي|كمان|بعد)?$/.test(rest)) return [{ op: 'key', key: GROW.has(v) ? 'zoom_in' : 'zoom_out' }];
    if (prev?.op !== 'shot' && !isWindowStep(prev)) return null;
    // «خذ صورة للشاشة وحطها في الوورد»
    if (prev?.op === 'shot') { const p = PUT.has(v) ? placeAtEnd([v, ...r]) : null; return p && p.words === 1 ? [focusOf(p.place), { op: 'key', key: 'paste' }] : null; }
    if ((GROW.has(v) && !r.length) || (PUT.has(v) && /^(?:كبير|كبيره|ملي الشاشه|كامل الشاشه|علي كامل الشاشه)(?: علي (?:ال)?شاشه)?$/.test(rest))) return [{ op: 'window', do: 'maximize' }];
    if (SHRINK.has(v) && /^(?:تحت)?$/.test(rest)) return [{ op: 'window', do: 'minimize' }];
    const side = PUT.has(v) ? sideOf(r.filter((x) => !/^(?:علي|ع|في|جهه|الجهه|نص|نصف|هني|هنا|شاشه|الشاشه)$/.test(x)).join(' ')) : null;
    return side ? [{ op: 'window', do: side }] : null;
  }

  // «روح للخلية بي خمسة وحط فيها ٢٩»
  if (prev?.op === 'cell' && PUT.has(v) && /^في(?:ها|ه)$/.test(r[0] || '') && r.length > 1) { const parts = r.slice(1).map((x) => parseNumberToken(x.replace(/^و(?=..)/, ''))); const n = parts.every(Number.isInteger) && parts.length <= 3 ? parts.reduce((a, b) => a + b, 0) : null; return [{ op: 'type', text: n !== null ? String(n) : written(sayRest.slice(1)) }]; }

  // ---- a key or a shortcut he calls by name («احفظ», «انسخ», «الشريحة الجاية»)
  if ((GROW.has(v) || v === 'صغر') && /^(?:ال)?زو+م$/.test(rest)) return [{ op: 'key', key: GROW.has(v) ? 'zoom_in' : 'zoom_out' }]; // the page's, not the window of a Zoom meeting
  if (GROW.has(v) && THIS_WINDOW.test(rest)) return [{ op: 'window', do: 'maximize' }];
  const key = keyFor(said) || keyFor(said.replace(/ (?:هذا|هذي|هال\S+|الملف|المستند|الكلام|النص|المحدد|الكلام المحدد)$/, '')) || KEY_SAID.find(([re]) => re.test(said))?.[1];
  if (key) return [{ op: 'key', key }];
  const other = saidStep(said, prev, Boolean(ctx.named || ctx.recent || prev), (env.says || raw).slice(0, w.length));
  if (other !== undefined) return other;
  const ws = windowSaid(said);
  if (ws) {
    if (THIS_WINDOW.test(ws.name) || ws.name === 'هذا') return [{ op: 'window', do: ws.do }];
    const p = windowed(findPlace(ws.name.replace(/^(?:نافذه|برنامج) /, '')));
    if (isProgram(p)) return [{ op: 'window', do: ws.do, ...whose(p) }];
  }
  // «احفظ الوورد»: go there, then save
  const whom = /^(?:احفظ|سيف) (?:لي )?(?:ملف )?(\S+)$/.exec(said); const its = whom ? findPlace(whom[1]) : null;
  if (its?.op === 'open' && OFFICE.has(its.app)) return [focusOf(its), { op: 'key', key: 'save' }];
  if (prev?.op === 'format' && /^(?:خلي|خل|كبر|حط) حجمه (\S+)$/.test(said)) { const n = parseNumberToken(w[w.length - 1]); return n >= 6 && n <= 120 ? [{ op: 'format', fmt: 'size', value: n }] : null; }
  if (/^الصق (?:الصوره|الجدول|الرابط|النص|الكلام)$/.test(said)) return [{ op: 'key', key: 'paste' }];
  if (/^اطبع ?(?:الصفحه|الورقه|المستند|هالورقه)?$/.test(said)) return [{ op: 'key', key: 'print' }];

  // ---- «الصقه في الوورد»: go there, then paste
  if (/^(?:الصق|الصقه|الصقها|لصق)$/.test(v) && r.length) {
    const p = placeAtEnd(w);
    return p && p.words === 1 ? [focusOf(p.place), { op: 'key', key: 'paste' }] : null;
  }

  // ---- typing
  if (TYPE.has(v)) {
    if (!r.length) return null;
    // in a class session, «اكتب …» alone may be for a pupil: only his name, or a step before it, makes it Khalfoun's
    if (!prev && (TO_THE_CLASS.test(rest) || (!ctx.named && !ctx.recent))) return null;
    // «اكتب في خانة البحث مثلث»
    const f = /^(?:في|ب) ?(?:خانه|مربع|حقل) (\S+) (.+)$/.exec(rest);
    if (f) return [{ op: 'type', field: f[1], text: written(sayRest.slice(-f[2].split(' ').length)) }];
    let from = 0;
    if (/^(?:فيه|فيها|هنا|هني|مكانه|مكانها|بداله|بدالها|بدله)$/.test(r[0])) from = 1;
    const what = r.slice(from).join(' ');
    if (!from && ELSEWHERE.test(what) && !placeAtEnd(r)) return null;
    if (TO_SOMEONE.test(what)) return null;
    if (!what || /^في(?:\s|$)/.test(what) || NOT_THE_WORDS.test(what) || COMPOSE.test(what)) return null;
    const p = placeAtEnd(r.slice(from));
    const end = p && p.words > 0 ? from + p.words : r.length;
    // «اكتب مرحبا باللون الأحمر»: the colour is how, not what (5.18)
    const c = colourOfWords(r.slice(from, end), sayRest.slice(from, end));
    // «اكتب أحسنتم بالذهبي وعريضة واجد»: how it should look is in the middle of the words: the quick plan sorts it out
    if (!c) { const f = findColour(r.slice(from + 1, end)); if (f?.hex && /^(?:بال|بلون|باللون|ولون)/.test(r[from + 1 + f.from] || '')) return null; }
    const step = { op: 'type', text: written(c ? c.says : sayRest.slice(from, end)), ...(c ? { color: c.hex } : {}) };
    return p && p.words > 0 ? [focusOf(p.place), step] : [step];
  }

  // ---- pressing
  if ((PRESS.has(v) || CHOOSE.has(v)) && TO_SOMEONE.test(rest)) return null;
  if (PRESS.has(v)) {
    let button; let clicks;
    let t = r;
    if (v === 'دبل') { clicks = 2; t = strip(t, set('كليك كلك')); }
    if (/^(?:يمين|اليمين|باليمين)$/.test(t[0] || '')) { button = 'right'; t = t.slice(1); }
    if (/^(?:مرتين|ضغطتين)$/.test(t[0] || '')) { clicks = 2; t = t.slice(1); }
    const combo = keyCombo(t);
    if (combo && !button) return [{ op: 'combo', keys: combo.keys, times: Math.max(combo.times, clicks || 1) }];
    if (/^(?:مرتين|ضغطتين)$/.test(t[t.length - 1] || '')) { clicks = 2; t = t.slice(0, -1); }
    t = strip(t, TO);
    if (KEY_NAMES[t[0]] || /^(?:ويندوز|الويندوز|win)$/.test(t[0] || '')) return null; // a shortcut it can't be sure of, or a blocked one
    return pressStep(t, { button, clicks });
  }
  if (CHOOSE.has(v)) {
    const t = parseTarget(rest);
    // «اختار طالب» is the class's own; «اختار جدول» only means a button after a step on the screen
    if (!t || /(?:^|\s)(?:طالب|طالبه|واحد|فريق|مجموعه|رقم)(?:\s|$)/.test(rest)) return null;
    return t.roleWord || prev ? pressStep(r, {}) : null;
  }

  // ---- searching
  const se = searchStep(v, r, sayRest, prev);
  if (se !== undefined) return se;

  // ---- windows
  if ((SHRINK.has(v) || CLOSE.has(v)) && /^(?:كل|جميع) (?:النوافذ|البرامج|شي)$/.test(rest)) return SHRINK.has(v) ? [{ op: 'key', key: 'show_desktop' }] : null;
  if (GROW.has(v) || SHRINK.has(v)) {
    const act = GROW.has(v) ? 'maximize' : 'minimize';
    const what = rest.replace(/^(?:نافذه|شاشه) /, '').replace(/ (?:علي )?(?:كامل|كل) (?:ال)?شاشه$| (?:علي )?(?:ال)?شاشه كامله$| تحت$/, '');
    if (THIS_WINDOW.test(what)) return [{ op: 'window', do: act }];
    const p = windowed(findPlace(what));
    if (isProgram(p)) return [{ op: 'window', do: act, ...whose(p) }];
  }
  if (/^(?:رجع|ارجع|رد|هات|جيب|افتح)(?:ني)? (?:لي )?(?:علي |ل)?(?:ال|لل|ل)?(?:نافذه|برنامج|شاشه) اللي (?:كانت? |كنت (?:فيها|فيه|عليها|عليه) |كنا فيها )?قبل(?: (?:هذي|هذا|شوي))?$/.test(said)) return [{ op: 'key', key: 'switch_window' }];
  if (/^(?:رجع|ارجع) (?:ال|ه)?نافذه(?: (?:مثل ما كانت|طبيعيه))?$|^رجع النافذه(?: (?:مثل ما كانت|طبيعيه))?$/.test(said)) return [{ op: 'window', do: 'restore' }];
  if (/^(?:بدل|غير) (?:بين |علي )?(?:النوافذ|البرامج|النافذه|النافذه الثانيه)$/.test(said)) return [{ op: 'key', key: 'switch_window' }];
  if (PUT.has(v) && r.length >= 2) {
    const words = r.filter((x) => !/^(?:علي|ع|في|جهه|الجهه|نص|نصف|هني|هنا|شاشه|الشاشه)$/.test(x));
    const side = sideOf(words[words.length - 1]);
    if (side) {
      const what = words.slice(0, -1);
      const one = (ws, s) => { const n = ws.join(' ').replace(/^نافذه /, ''); if (THIS_WINDOW.test(n)) return { op: 'window', do: s }; const p = windowed(findPlace(n)); return isProgram(p) ? { op: 'window', do: s, ...whose(p) } : null; };
      // «حط الوورد يمين والمتصفح يسار»
      const mid = what.findIndex((x) => sideOf(x));
      if (mid > 0 && /^و/.test(what[mid + 1] || '')) {
        const a = one(what.slice(0, mid), sideOf(what[mid])); const b = one([what[mid + 1].slice(1), ...what.slice(mid + 2)], side);
        return a && b ? [a, b] : null;
      }
      const s = one(what, side);
      return s ? [s] : null;
    }
  }
  if (CLOSE.has(v)) {
    if (THIS_WINDOW.test(rest)) return [{ op: 'window', do: 'close' }];
    if (/^(?:هال|ال)?(?:تاب|تبويب)(?: هذا)?$/.test(rest)) return [{ op: 'key', key: 'close_tab' }];
    const p = windowed(findPlace(rest));
    if (p?.op === 'open') return [{ op: 'close', app: p.app }];
    if (p?.op === 'program') return [{ op: 'window', do: 'close', ...whose(p) }];
    if (p?.op === 'folder') return [{ op: 'close', app: p.folder }];
    if (p?.op === 'url' && p.app) return [{ op: 'window', do: 'close', name: p.app }]; // only its tab, when it is the one showing
    return null;
  }

  // ---- slides
  const sl = /^(?:روح|ارجع|انتقل|افتح|ودني|وديني|سير|عطني|هات|جيب) (?:علي |ل)?(?:ل?ل|ال)?(?:شريحه|سلايد) (?:رقم )?(\S+)$/.exec(said);
  if (sl) { const n = ordinalOf(sl[1]); if (n) return [{ op: 'slide', n }]; }
  if (/^ارجع شريحه(?: وحده)?(?: ورا)?$/.test(said)) return [{ op: 'key', key: 'prev_slide' }];
  if (/^(?:ابدا|شغل) العرض من (?:البدايه|الاول|اول شريحه)$/.test(said)) return [{ op: 'key', key: 'slideshow' }];

  // ---- a page of Windows' settings, a tab by its place
  if (OPEN.has(v) || GO.has(v)) {
    const m = /^(?:علي |ل|لل)?(?:ال)?صفحه (.+?)( (?:من|في|مال|حق) الاعدادات)?$/.exec(rest);
    // «افتح الإعدادات وروح على البلوتوث»
    const inside = prev?.op === 'open' && prev.app === 'settings' ? PAGES.get(strip(r, TO).join(' ')) : null;
    if (inside) return [{ op: 'settings', page: inside }];
    const id = m && (m[2] || (prev?.op === 'open' && prev.app === 'settings') || prev?.op === 'settings') ? PAGES.get(m[1]) || PAGES.get(bare(m[1])) : null;
    if (id) return [{ op: 'settings', page: id }];
    const tab = /^(?:علي |ل|لل)?(?:(اول|اخر) (?:تبويب|تاب)|(?:ال)?(?:تبويب|تاب) (?:رقم )?(\S+))$/.exec(rest);
    const n = tab ? (tab[1] === 'اول' ? 1 : tab[1] === 'اخر' ? 9 : ordinalOf(tab[2]) || { الاول: 1, الاخير: 9 }[tab[2]]) : null;
    if (n >= 1 && n <= 9) return [{ op: 'combo', keys: `ctrl+${n}`, times: 1 }];
  }

  // ---- the page: up, down, the start, the end, back
  if (GO.has(v)) {
    if (/^(?:ل|الي |علي )?(?:اول|بدايه) (?:الصفحه|الملف|المستند)$/.test(rest)) return [{ op: 'key', key: 'top' }];
    if (/^(?:ل|الي |علي )?(?:اخر|نهايه) (?:الصفحه|الملف|المستند|صفحه)$/.test(rest)) return [{ op: 'key', key: 'bottom' }];
    if (/^(?:لل|ل|الي |علي )?(?:ال)?صفحه (?:السابقه|اللي قبل(?:ها)?)$|^(?:ورا|لورا|خلف)$/.test(rest)) return [{ op: 'back' }];
    // «روح تبويب إدراج»
    if (/^(?:لل|علي )?(?:ال)?(?:تبويب|تاب|قايمه) \S/.test(rest)) return pressStep(toName(strip(r, TO)), {});
    // «روح على إدراج»: the tabs of Word and PowerPoint, by the names they have
    if (RIBBON.has(strip(r, TO).join(' '))) return pressStep(['تبويب', ...strip(r, TO)], {});
    const to = toName(strip(r, TO)).join(' ');
    const p = findPlace(to);
    if (p) return [focusOf(p)];
    if (/^(?:ال)?عرض$/.test(to)) return [{ op: 'focus', app: 'powerpoint' }];
    const w1 = siteStep(to) || fileStep(to); if (w1) return w1;
    // «ادخل على رابط دليل المعلم»
    if (/^(?:ال)?(?:رابط|لينك|زر|ايقونه) \S/.test(to)) return pressStep(to.split(' '), {});
    if ((v === 'ادخل' || v === 'خش') && ['open', 'program', 'press', 'settings'].includes(prev?.op) && !/^(?:اول|اخر) /.test(to)) return pressStep(to.split(' '), {});
    if (v !== 'ادخل' && v !== 'خش') return null;
  }
  if (BRING.has(v)) {
    const p = findPlace(r.filter((x) => !/^(?:قدام|قدامي|لقدام)$/.test(x)).join(' '));
    if (p) return [focusOf(p)];
    const w1 = siteStep(rest) || fileStep(rest); if (w1) return w1;
    // «عطني تبويب إدراج», «هات قائمة ملف»
    if (/^(?:ال)?(?:تبويب|تاب|قايمه) \S/.test(rest) && r.length <= 4 && !/جديد|ثاني|فاضي/.test(rest)) return pressStep(r, {});
  }
  // «نزل الصفحة تحت شوي»: a little further, not to its end
  const pull = /^(نزل|ارفع|طلع) (?:ال|ه|هال)?صفحه (?:تحت|فوق)(?: شوي)?$/.exec(said);
  if (pull) return [{ op: 'scroll', dir: pull[1] === 'نزل' ? 'down' : 'up', amount: /شوي$/.test(said) ? 3 : 7 }];
  if (SCROLL.has(v)) {
    const up = /^(?:اطلع|اصعد)$/.test(v);
    const more = /كثير|وايد|واجد/.test(rest); const less = /شوي/.test(rest);
    const page = /(?:في )?(?:ال|ه)?صفحه/.test(rest);
    if (/^(?:ل)?(?:اخر|نهايه) (?:ال)?(?:صفحه|ملف)$/.test(rest)) return [{ op: 'key', key: 'bottom' }];
    if (/^(?:ل)?(?:اول|بدايه) (?:ال)?(?:صفحه|ملف)$/.test(rest)) return [{ op: 'key', key: 'top' }];
    if (r.some((x) => !/^(?:شوي|كثير|وايد|واجد|بعد|زياده|تحت|فوق|في|الصفحه|هالصفحه|كمان)$/.test(x))) return null;
    // «انزل» / «اطلع فوق» alone are Khalfoun's own climbing, unless he was just scrolling
    if (!(page || less || more || ctx.lastOp === 'scroll' || (!up && /تحت/.test(rest) && !ctx.perched))) return null;
    return [{ op: 'scroll', dir: up ? 'up' : 'down', amount: more ? 15 : less ? 3 : 7 }];
  }

  // ---- video, zoom, a moment's wait
  if ((MEDIA_ON.has(v) || MEDIA_OFF.has(v)) && /^(?:ال)?(?:فيديو|مقطع|تشغيل)(?: شوي)?$/.test(rest)) return [{ op: 'combo', keys: 'mediaplay', times: 1 }];
  if (/^كبر الشاشه كامله$/.test(said)) return [{ op: 'key', key: 'fullscreen' }];
  if (/^قرب (?:الصفحه|الشاشه)$/.test(said)) return [{ op: 'key', key: 'zoom_in' }];
  if (WAIT.has(v)) {
    const m = /^(?:(\S+) )?(?:ثانيه|ثواني|ثانيتين)$/.exec(rest);
    const n = rest === 'شوي' ? 2 : m ? (/ثانيتين/.test(rest) ? 2 : m[1] ? (parseNumberToken(m[1]) || 0) : 1) : 0;
    return n >= 1 && n <= 60 ? [{ op: 'wait', ms: n * 1000 }] : null;
  }

  // ---- the look of the text (the Office program in front)
  const fmt = looksOf(w);
  if (fmt) return fmt;

  // ---- opening
  if (OPEN.has(v)) {
    const page = /^(?:صفحه )?(?:ال)?اعدادات (?:ال)?(.+)$/.exec(rest);
    if (page) { const id = PAGES.get(page[1]) || PAGES.get(`ال${page[1]}`) || PAGES.get(bare(page[1])); if (id) return [{ op: 'settings', page: id }]; }
    const p = findPlace(toName(strip(r, TO)).join(' ')) || findPlace(rest);
    if (p) return [p];
    const w1 = siteStep(rest); if (w1) return w1;
    if (CLASS_NAME.test(rest)) { const f = fileStep(rest); if (f) return f; }
    const t = parseTarget(rest);
    // «افتح الملف الثاني»: a place in the window
    // (but «آخر ملف» is the newest one, wherever it is: the mind looks)
    if (t?.roles && t.ordinal != null && (t.name || r[0] === 'اخر' || r.length > 3)) return null;
    if (t?.roles && t.ordinal != null) return pressStep(r, { clicks: /^(?:ال)?(?:ملف|مجلد|فايل|فولدر)$/.test(t.roleWord) ? 2 : undefined });
    // «افتح قائمة ملف», «افتح تبويب إدراج»
    if (/^(?:ال)?(?:قايمه|تبويب|تاب) \S/.test(rest) && r.length <= 4 && !/جديد/.test(rest)) return pressStep(r, {});
    const file = fileStep(rest); if (file) return file;
  }
  if (/^(?:وقف|اوقف) (?:ال)?(?:فيديو|مقطع) (?:شوي|لحظه|ثانيه)$/.test(said)) return [{ op: 'combo', keys: 'mediaplay', times: 1 }];
  if (/^(?:خذ|صور) (?:ال)?(?:لقطه|شاشه|صوره)(?: (?:ل|لل)?(?:ال)?شاشه)?$/.test(`${v} ${rest}`)) return [{ op: 'shot' }];
  // ---- «ارفع الصوت», the class's own quick commands
  const known = recognize(raw.join(' '));
  if (isFast(known) && !['stop', 'key'].includes(known.intent) && (known.intent !== 'volume' || /^\S+ (?:ال)?صوت(?: شوي)?$/.test(said))) return [{ op: 'local', text: raw.join(' ') }];
  return null;
}

/** «موقع البوابة التعليمية»: a site whose address is not known here is looked up, never guessed. */
function siteStep(rest) {
  const door = /^(?:علي |في |ل)?((?:ال)?(?:بوابه|منصه) .{3,40})$/.exec(rest);
  if (door && door[1].split(' ').length <= 5 && !BY_LOOK.test(door[1])) return [{ op: 'search', engine: 'google', query: door[1] }];
  const m = /^(?:علي |ل)?موقع (.{3,50})$/.exec(rest);
  return m && m[1].split(' ').length <= 6 && !BY_LOOK.test(m[1]) ? [{ op: 'search', engine: 'google', query: m[1] }] : null;
}

const KIND_SAID = [[/وورد|مستند/, 'word'], [/اكسل|جدول/, 'excel'], [/بوربوينت|عرض/, 'powerpoint'], [/pdf|بي دي اف/, 'pdf'], [/صوره/, 'picture'], [/فيديو/, 'video'], [/مجلد|فولدر/, 'folder']];
/** «تاسع أ», «سابع أول»: the name of a class, though it has numbers in it. */
const CLASS_NAME = /(?:^| )(?:خامس|سادس|سابع|ثامن|تاسع|عاشر|حادي عشر|ثاني عشر|احدعش|اثنعش) (?:ا|ب|ج|د|ه|و|اول|ثاني|ثالث|رابع|خامس|\d{1,2})$/;
/** «ملف الكسور», «الإكسل مال درجات التاسع», «مجلد الصف العاشر»: one of his own files or folders, by its name. */
function fileStep(rest) {
  rest = rest.replace(/ (?:اللي |الي )?(?:علي|في) (?:ال)?(?:سطح المكتب|ديسكتوب|مستندات|تنزيلات)$/, '');
  const m = /^(?:علي |لي |ل)?(ملف|بي دي اف|pdf|عرض|بوربوينت|مستند|مجلد|فولدر) (?:بي دي اف |حق |مال |درس |اسمه |باسم )?(.{3,40})$/.exec(rest)
    || /^(?:علي |لي |ل)?((?:ال)?(?:ملف|وورد|اكسل|بوربوينت|عرض|مستند|مجلد|فولدر|بي دي اف|pdf)) (?:مال|حق|حقت|مالت|اسمه|باسم|اللي اسمه|اللي فيه) (.{3,40})$/.exec(rest);
  if (!m || m[2].split(' ').length > 5 || /(?:جديد|جديده|ثاني|اول|اخير|فاضي|فاضيه|امس|اليوم|اخر|هذا|هذي)(?: |$)|\sو/.test(`${m[2].replace(CLASS_NAME, '')} `.replace(/^(?:ال)?صف (?:ال)?\S+ /, '')) || /(?:^| )اللي /.test(m[2])) return null;
  const kind = (/pdf|بي دي/.test(rest) ? 'pdf' : KIND_SAID.find(([re]) => re.test(m[1]))?.[1]);
  return [{ op: 'file', query: m[2], ...(kind && !(m[1] === 'مستند') ? { kind } : {}) }];
}

const ORDINALS = { اولي: 1, الاولي: 1, ثانيه: 2, الثانيه: 2, ثالثه: 3, الثالثه: 3, رابعه: 4, الرابعه: 4, خامسه: 5, الخامسه: 5, سادسه: 6, سابعه: 7, ثامنه: 8, تاسعه: 9, عاشره: 10 };
const ordinalOf = (x) => ORDINALS[x] || ORDINALS[bare(x)] || parseNumberToken(x) || null;

function pressStep(words, { button, clicks } = {}) {
  let ws = /^(?:كلمه|خيار|منها|منه|منهم|فيها)$/.test(words[0]) && words.length > 1 ? words.slice(1) : words;
  if (!ws.length || ws.length > 6 || BY_LOOK.test(ws.join(' '))) return null;
  // «تبويب مال اليوتيوب»: whose it is, is its name; «الشعبة تاسع اثنين» has no place in a row
  if (ws.length > 2) ws = ws.filter((x, i) => !(i > 0 && i < ws.length - 1 && /^(?:مال|حق|بو)$/.test(x)));
  let t = parseTarget(ws.join(' '));
  if (t?.ordinal != null && !t.roles && ws.some((x) => /^(?:ثاني|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر)$/.test(x)) && ws.length > 1) t = { ...t, name: ws.join(' '), ordinal: null };
  // «اضغط ملف», «اضغط على القائمة»: a role word alone is the button's own name
  if (!t && ws.length === 1) t = { roles: null, roleWord: '', name: ws[0], ordinal: null };
  if (!t || (!t.name && t.ordinal == null)) return null;
  return [{ op: 'press', target: { roles: t.roles, roleWord: t.roleWord, name: t.name, ordinal: t.ordinal }, ...(button ? { button } : {}), ...(clicks > 1 ? { clicks } : {}) }];
}

const ENGINE = /^(?:ب)?(?:ال)?(يوتيوب|يوتيب|قوقل|جوجل|غوغل|النت|الانترنت|نت)$/;
const engineOf = (x) => { const m = ENGINE.exec(x || ''); return m ? (/^يوت/.test(m[1]) ? 'youtube' : 'google') : null; };
const PAGE_WORD = /^(?:ال|ه|هال)?(?:صفحه|ملف|مستند)$/;

/** undefined: not a search; null: a search it can't be sure of. */
function searchStep(v, r, says, prev) {
  const site = prev?.op === 'url' ? prev.app : null;
  if (!SEARCH.has(v)) {
    const video = OPEN.has(v) || PUT.has(v) ? /^(?:فيديو|مقطع|شرح)(?: (?:عن|علي|حق))? (.+)$/.exec(r.join(' ')) : null;
    if (!video || site !== 'youtube') return undefined;
    return [{ op: 'search', engine: 'youtube', query: written(says.slice(-video[1].split(' ').length)) }];
  }
  let a = 0; let b = r.length; let engine = null; let inPage = false;
  // «في يوتيوب عن X», «في الصفحة على كلمة X»
  const h = r[0] === 'في' ? 1 : 0;
  if (engineOf(r[h])) { engine = engineOf(r[h]); a = h + 1; } else if (h && PAGE_WORD.test(r[1] || '')) { inPage = true; a = 2; }
  // «عن X في يوتيوب», «عن X في الصفحة»
  if (!engine && !inPage) {
    const last = r[b - 1];
    if (engineOf(last) && (r[b - 2] === 'في' || /^ب/.test(last))) { engine = engineOf(last); b -= r[b - 2] === 'في' ? 2 : 1; } else if (PAGE_WORD.test(last || '') && r[b - 2] === 'في') { inPage = true; b -= 2; }
  }
  if (a < b && r[a] !== 'و' && /^و/.test(r[a]) && headOf(r[a])?.and) return null; // «ابحث في النت وقول لي…»
  while (a < b && (/^(?:عن|علي|كلمه|لي)$/.test(r[a]) || (inPage && a < b - 1 && /^(?:وين|مكتوب\S*|كاتبين|جايبين|ذاكرين|موجود\S*)$/.test(r[a])) || (inPage && /^(?:هذي|هذا|هنا|هني|ذي)$/.test(r[a])))) { if (r[a] === 'كلمه') inPage = inPage || (!engine && !site); a += 1; }
  if (a >= b || b - a > 14) return null;
  const query = written(says.slice(a, b)).replace(/[؟?!]+$/, '');
  if (/^(?:شي|حاجه|افضل|احسن|انسب)(?: |$)/.test(r.slice(a, b).join(' '))) return null; // choosing is the mind's
  if (inPage) return [{ op: 'find', text: query }];
  if (!engine && ['youtube', 'google'].includes(site)) engine = site;
  // «دور على الطابعة» with no place: maybe the PC, maybe the web: the mind decides
  if (!engine && /^(?:دور|دوري|دورلي)$/.test(v)) return null;
  // «ابحث عن صور مثلثات»: pictures
  const pics = (engine || 'google') === 'google' ? /^(?:صور|صوره) (?:عن |ل|حق )?(.{3,}?)(?:[،,]? صور)?(?: (?:مب|مو|مش) \S+)?$/.exec(query) : null;
  if (pics) return [{ op: 'search', engine: 'images', query: pics[1].replace(/[،,]$/, '') }];
  return [{ op: 'search', engine: engine || 'google', query }];
}

const AND_A_LOOK = /^و(?!سط|ردي|رد$|اضح|اطي)(?:في|علي|باللون|بلون|لون|ال?|م|ع|غ|ك|ص|تحت|ب|ر|س|ن|ت|ف|خ|ز|ذ|ح)\S*$/;
/**
 * The look of the text, all that he said of it: «خل العنوان أكبر وعريض وفي الوسط» is three. One of them not
 * known, and none is done here (half an order done is an order done wrong): the mind reads it whole.
 */
function looksOf(w) {
  const cuts = w.map((x, i) => (i >= 2 && AND_A_LOOK.test(x) ? i : 0)).filter(Boolean);
  if (!cuts.length) { const f = formatStep(w.join(' '), w); return f ? [f] : null; }
  const of = w.findIndex((x, i) => i > 0 && i < cuts[0] && /^(?:ال|ه|هال)?(?:خط|كلام|عنوان|نص|كتابه|سطر|فقره|كلمه|جمله|مكتوب|كلمات)$/.test(x));
  if (of < 0) return null;
  const head = w.slice(0, of + 1); const looks = [];
  for (let k = 0; k <= cuts.length; k += 1) {
    const one = w.slice(k ? cuts[k - 1] : of + 1, cuts[k] ?? w.length); if (k) one[0] = one[0].slice(1);
    const said = [...head, ...one].filter(Boolean); const f = one.length ? formatStep(said.join(' '), said) : null;
    if (!f) return null;
    looks.push(f);
  }
  return looks;
}

function formatStep(said, w) {
  if (/(?:كتبت|رسمت|مسحت)(?:ه|ها)?(?: |$)/.test(said)) return null; // what the pen wrote on the screen, not a document's words
  w = w.filter((x, i) => i === 0 || !/^(?:شوي|شويه|اللي|المحدد|محدد|محدده|المحدده|حددته|هذا|هذي|يجي|يصير|يكون|تصير|تكون|درجه|درجتين|اكثر|زياده|ب|في)$/.test(x) || (x === 'في' && /^(?:ال)?(?:نص|وسط)$/.test(w[i + 1] || '')));
  if (!/^(?:خل|خلي|سو|سوي|اجعل|حط|لون|وسط|كبر|صغر|غير)$/.test(w[0]) || w.length < 2 || w.length > 6) return null;
  said = w.join(' ');
  const size = /^(?:خل|خلي|سو|سوي|اجعل|حط|كبر|صغر|غير) (?:حجم |مقاس )?(?:ال)?(?:خط|كلام) (?:حجم |مقاس |حجمه |الي |ل)?(\S+)$/.exec(said);
  if (size) { const n = parseNumberToken(size[1]); if (Number.isInteger(n) && n >= 6 && n <= 120) return { op: 'format', fmt: 'size', value: n }; }
  said = said.replace(/(?:ال|ه|هال)(?:سطر|فقره|كلمه|جمله|مكتوب|كتابه|كلمات)(?= |$)/, 'الكلام').replace(/ في (?:ال)?(?:نص|وسط)(?: (?:ال)?(?:صفحه|سطر|ورقه))?$/, ' في النص');
  if (!/(?:الخط|الكلام|العنوان|النص|الكتابه)/.test(said.replace(/ في النص$/, ''))) return null;
  // any colour, of one word or more: «خلي الخط أحمر», «لون العنوان أزرق غامق», «خط بلون عنابي»
  for (let n = Math.min(5, w.length - 2); n >= 1; n -= 1) {
    const words = w.slice(-n); words[0] = words[0].replace(/^(?:باللون|بلون|اللون|لونه|لونها)$/, 'لون').replace(/^(?:بال|لل)(?=..)/, '').replace(/^ب(?=ال)/, '');
    if (words.length === 1 && /^(?:غامق|عريض|لون)$/.test(words[0])) continue;
    const c = readColour(words);
    if (c && c.used === words.length) return { op: 'format', fmt: 'color', value: colourValue(c.hex) };
  }
  const last = w[w.length - 1];
  if (/^(?:ال|ب)?(?:خط )?(?:عريض|عريضه|غامق|بولد)$/.test(last)) return { op: 'format', fmt: 'bold' };
  if (/^(?:ال)?مايل$/.test(last)) return { op: 'format', fmt: 'italic' };
  if (/تحته خط|^حط خط تحت/.test(said)) return { op: 'format', fmt: 'underline' };
  if (/في (?:النص|الوسط)$|^وسط /.test(said)) return { op: 'format', fmt: 'center' };
  if (/^كبر (?:حجم )?(?:الخط|الكلام|الكتابه|العنوان)$/.test(said) || / اكبر$/.test(said)) return { op: 'format', fmt: 'grow' };
  if (/^صغر (?:حجم )?(?:الخط|الكلام|الكتابه|العنوان)$/.test(said) || / اصغر$/.test(said)) return { op: 'format', fmt: 'shrink' };
  return null;
}

// ---------------------------------------------------------------- the whole order

const FREE_TEXT = new Set(['search', 'find', 'file']);
/** Words for a pupil, or that the mind has to find («اكتب الجواب»). */
const theirs = (t) => TO_SOMEONE.test(t) || COMPOSE.test(t) || NOT_THE_WORDS.test(t);
const typed = (steps) => steps?.some((s) => s.op === 'type' || (s.op === 'ink' && s.do === 'write'));

/** Steps that may start from live words, before he has finished: opening and going somewhere. */
export const EARLY_OPS = new Set(['open', 'program', 'folder', 'settings', 'focus', 'url']);

/** A sign of maths standing alone («٢س + ٣ = ١١»): part of what is written, not the end of a part. */
const SIGN = /^[=+×÷*/^<>≤≥≠≈±√∞%٪()|\-−–]+$/;
const A_NUMBER = /[\d٠-٩²³()|=]|^\p{L}$/u;

/**
 * The sentence as words: {n: normalized, raw: as said, stop: a comma or a full stop after it, say: as it
 * is written on a page, with its signs and commas («(س + ٢)» is one word to read and one to write)}.
 */
function wordsOf(text) {
  const out = []; let sign = '';
  const all = String(text || '').trim().split(/\s+/).filter(Boolean);
  all.forEach((word, at) => {
    const n = normalize(word);
    if (!n) {
      const last = out[out.length - 1];
      // (a lone «-» between words is a pause, between numbers it is minus)
      const maths = SIGN.test(word) && (!/^[-−–]$/.test(word) || (last && A_NUMBER.test(all[at - 1]) && A_NUMBER.test(all[at + 1] || '')));
      if (maths && at < all.length - 1 && !/^[%٪)]+$/.test(word)) { sign += `${word} `; return; }
      if (last) { if (maths) last.say += ` ${word}`; else last.stop = true; }
      return;
    }
    const parts = n.split(' ');
    // «احفظ،وسكره» are two words to write too; «٣/٤», «(س+٢)», «١.٥» stay one
    const pieces = parts.length > 1 ? word.split(/(?<=[،,؛;:.!؟?])(?=\p{L})/u) : [word];
    parts.forEach((part, i) => out.push({
      n: part, raw: parts.length > 1 ? part : word.replace(/[.،,؛;:!؟?]+$/, ''), stop: i === parts.length - 1 && /[.،,؛;]$/.test(word),
      say: (i === 0 ? sign : '') + (pieces.length === parts.length ? pieces[i] : i === 0 ? word : ''),
    }));
    sign = '';
  });
  return out;
}
/** Words as he wants them on the page; the comma or full stop that only ended the sentence goes. */
const written = (says) => says.filter(Boolean).join(' ').replace(/[.،,؛;]+$/, '');

/** «تفتح» → افتح, «وتسكره» → وسكره, «تنزلي» → نزل: an order in the polite form, or null. */
function youForm(x) {
  if (YOU[x]) return YOU[x];
  const and = /^وت/.test(x); const w = and ? x.slice(1) : x;
  if (YOU[w]) return `و${YOU[w]}`;
  if (!/^ت\S{2,}$/.test(w) || headOf(w)) return null;
  const stem = w.slice(1);
  for (const c of [stem, `ا${stem}`, stem.replace(/لي$/, ''), `ا${stem.replace(/لي$/, '')}`]) { const h = c.length > 1 ? headOf(c) : null; if (h && !h.and) return and ? `و${c}` : c; }
  return null;
}

/** Without «يا خلفون», «لو سمحت», «ممكن…»; the polite «تفتح» becomes «افتح». */
function trimPolite(all) {
  let i = 0; let asked = false;
  for (;;) {
    const two = `${all[i]?.n} ${all[i + 1]?.n}`;
    if (LEAD2.has(two)) { i += 2; continue; }
    if (POLITE.has(all[i]?.n)) { asked = true; i += 1; continue; }
    if (LEAD.has(all[i]?.n) && i < all.length - 1) { i += 1; continue; }
    break;
  }
  let list = all.slice(i);
  // «لا لا غلطت، رجع اللي كان»
  if (/^(?:لا|لاء)$/.test(list[0]?.n || '')) { let k = 0; while (/^(?:لا|لاء)$/.test(list[k]?.n || '')) k += 1; if (/^(?:غلطت|رجع|رجعه|رجعها|تراجع)$/.test(list[k]?.n || '')) list = list.slice(k); }
  if (/^(?:غلطت|غلط)$/.test(list[0]?.n || '') && /^(?:رجع|ارجع|تراجع)/.test(list[1]?.n || '')) list = list.slice(1);
  // «باغي صفحة الواي فاي», «ابغى المفكرة»
  const lead = all.slice(0, i); let end = list.length; while (end > 1 && (TAIL.has(list[end - 1].n) || LEAD.has(list[end - 1].n))) end -= 1;
  const what = list.slice(0, end).map((x) => x.n).join(' ');
  if (lead.some((x) => WANT.has(x.n)) && list.length && !headOf(list[0].n) && windowSaid(`خل ${what}`)) list = [{ n: 'خل', raw: 'خل', say: 'خل' }, ...list.slice(0, end)]; // «ابغى الوورد في نص الشاشة اليمين»
  else if (lead.some((x) => WANT.has(x.n)) && /^(?:ا?شوف|تطلع لي|اطلع)$/.test(list[0]?.n) && findPlace(list.slice(1, end).map((x) => x.n).join(' '))) list = [{ n: 'روح', raw: 'روح', say: 'روح' }, ...list.slice(1)];
  else if (list.length && !headOf(list[0].n) && !turnRound(list, headOf) && ((lead.some((x) => WANT.has(x.n)) && (A_THING.test(list[0].n) || findPlace(what))) || (lead.some((x) => /^خلف[وا]ن$/.test(x.n)) && /^(?:open|url)$/.test(findPlace(what)?.op)))) list = [{ n: 'افتح', raw: 'افتح', say: 'افتح' }, ...list];
  if (asked) { let words = false; list = list.map((x) => { const y = words && x.n[0] !== 'و' ? null : youForm(x.n); if (y && TYPE.has(headOf(y)?.v)) words = true; return y ? { ...x, n: y, raw: y, say: y } : x; }); }
  else if (all.slice(0, i).some((x) => WANT.has(x.n)) && list.length) { const y = /^ا(?=..)/.test(list[0].n) && !headOf(list[0].n) ? list[0].n.slice(1) : null; if (y && headOf(y)) list = [{ ...list[0], n: y, raw: y, say: y }, ...list.slice(1)]; }
  // the reason after a complete order goes, but never out of words he wants written or looked for
  const why = list.findIndex((x, i) => i >= 2 && ((BECAUSE.test(x.n) || HIMSELF.test(x.n)) && (x.n !== 'قبل' || /^(?:لا|ما)$/.test(list[i + 1]?.n || '')) && (x.n !== 'عن' || /^[يت]/.test(list[i + 1]?.n || ''))));
  if (why > 0 && !list.slice(0, why).some((x) => { const h = headOf(x.n); return h && (TYPE.has(h.v) || SEARCH.has(h.v) || h.mind); })) { const on = list.findIndex((x, i) => i > why && (THEN.has(x.n) || headOf(x.n)?.and)); list = on > 0 ? [...list.slice(0, why), ...list.slice(on)] : list.slice(0, why); }
  const aside = list.findIndex((x, i) => i >= 2 && ((/^(?:انا|احنا|الجرس|الطلاب|الشباب|اللي|الحصه|الوقت)$/.test(x.n) && /^(?:طالع|رايح|بطلع|طالعين|بيدق|دق|يدق|بيخلص|خلص|خلصت|ي\S{3,}|ما|ورا|مستعجل\S*)$/.test(list[i + 1]?.n || '') && !(x.n === 'اللي' && list[i + 1].n !== 'ورا'))));
  if (aside > 0 && !list.slice(0, aside).some((x) => { const h = headOf(x.n); return h && (TYPE.has(h.v) || SEARCH.has(h.v) || h.mind || h.pen); })) list = list.slice(0, aside);
  for (let m = null; list.length > 2 && (m = THANKS.exec(list.map((x) => x.n).join(' '))); ) { const n = m[0].trim().split(' ').length; if (n >= list.length || (m[0].trim() === 'شوي' && /^(?:تحت|فوق|يمين|يسار|اغمق|افتح|اكبر|اصغر|كبير\S*|صغير\S*|غامق|فاتح)$/.test(list[list.length - 2].n))) break; list = list.slice(0, -n); }
  return list;
}

/**
 * The order in a sentence.
 * @param {string} text
 * @param {{named?: boolean, recent?: boolean, perched?: boolean, lastOp?: string|null, value?: (text: string) => string|null}} [ctx] named: he said
 *   Khalfoun's name or typed it; recent: Khalfoun worked on the screen a moment ago; perched: he
 *   stands on a window («انزل» is his); lastOp: the last step done
 * @returns {null | {steps: object[], rest: string}} rest: what is left for the mind
 */
export function parseOrder(text, ctx = {}) { return forReal(titled(text, orderOf(text, ctx)), ctx); }

/** «التاريخ», «الوقت», «اسمي»: the page knows them (ctx.value). */
const HIS_OWN = /^(?:ال)?تاريخ(?: اليوم)?(?: الحين)?$|^اليوم (?:و |مع |و)?(?:ال)?تاريخ$|^(?:الوقت|الساعه)(?: الحين)?$|^اسمي(?: الكامل)?$/;
/** The name of something, not the words themselves: the mind finds it. («عنوان الدرس الكسور» is the words) */
const TO_BE_FOUND = /^(?:(?:ال)?تاريخ (?:ال)?(?:هجري|ميلادي|فوق|تحت|و\S+|علي \S+)|اسم (?:ال)?(?:مدرسه|مدير|طالب|طالبه|ماده|صف|درس)|اسماء \S+|البسمله|الناتج|المجموع|مجموعهم|القانون|قانون \S.*|نفس \S.*|رقم الصفحه|عنوان (?:ال)?درس(?: اليوم)?)$/;
/** «اكتب تاريخ اليوم» writes today's date, never those two words; what the page does not know goes to the mind. */
function forReal(o, ctx) {
  if (!o?.steps.some((s) => (s?.op === 'type' || (s?.op === 'ink' && s.do === 'write')) && (HIS_OWN.test(normalize(s.text || '')) || TO_BE_FOUND.test(normalize(s.text || ''))))) return o;
  const steps = o.steps.map((s) => { const n = normalize(s.text || ''); if (!HIS_OWN.test(n)) return TO_BE_FOUND.test(n) && ['type', 'ink'].includes(s.op) ? null : s; const v = ctx.value?.(s.text); return v ? { ...s, text: v } : null; });
  return steps.every(Boolean) ? { ...o, steps } : null;
}

/** «خل العنوان أكبر»: the title of the document is picked first, wherever he stands (with no Office in front that step is passed over). */
function titled(text, o) {
  if (!o || o.rest || !o.steps.length || !o.steps.every((s) => s?.op === 'format')) return o;
  const n = normalize(String(text));
  if (!/(?:^| )(?:ال|لل|بال)عنوان(?: |$)/.test(n) || /(?:^| )(?:ال)?(?:محدد|محدده|هذا|هذي|مظلل|مختار)\S*(?: |$)/.test(n)) return o;
  return { ...o, steps: [{ op: 'office', do: 'select', text: 'title' }, ...o.steps] };
}

// «بعد خمس دقايق سكر الوورد», «سكره لما أخلص», «ما قلت لك سكر الوورد», «المدير قال سكر الوورد»: an order word is in it, and
// it is for later, or no order at all. Such a sentence is never done here in part: it goes to Claude whole.
const SPAN = '(?:دقيقه|دقيقتين|ثانيتين|ساعه|ساعتين|(?:نص|ربع|ثلث)(?: ساعه)?|\\S+ (?:دقايق|دقيقه|ثواني|ثانيه|ساعات|ساعه))';
const LESSON = '(?:ال)?(?:حصه|درس|شرح|فسحه|صلاه|دوام|اختبار|فيديو|طابور)';
const LATER = new RegExp(`^(?:(?:و?بعد|و?عقب) (?:شوي|ما \\S+|بكره|${SPAN}|${LESSON})(?: |$)|(?:لما|لمن|حين|حينما|وقت ما|متي ما|اول ما) \\S|كل ما (?:اقول|قلت|نقول) |(?:بكره|باكر) (?:ال)?(?:صبح|ظهر|عصر)|(?:اليوم |في |وقت )(?:العصر|الظهر|المغرب|المسا|الليل|الفسحه)(?: |$)|(?:في |ب)?(?:ال)?(?:اخر|نهايه) (?:ال)?(?:حصه|دوام|يوم)(?: |$)|(?:عندك|باقي|خلال) ${SPAN}(?: |$))`);
/** Only at the beginning, or straight after the order word or a program: «افتح درس بكرة» is tomorrow's lesson, and is opened now. */
const SOME_DAY = /^(?:بكره|باكر|العصر|الظهر|المغرب|المسا|الليل|الفسحه|(?:في |ب)?(?:ال)?(?:اخر|نهايه) (?:ال)?(?:درس|شرح))(?: |$)/;
const BEFORE_IT = /^(?:(?:انا|يعني|خلاص|طيب|زين|لا|لاء|بس|كيف|اصلا|اسمع|شوف|اوكي|ممكن|تقدر|ابغاك|اباك|ابيك|اريدك|بليز|رجاء|الحين|لو سمحت|اذا سمحت|خليك جاهز|والله) )+/;
const PERSON = /^(?:ال)?(?:ولد|طالب|طالبه|بنت|استاذ|مدير|مديره|مشرف|مشرفه|موجه|موجهه|معلم|معلمه|واحد|احد|حد)$/;
const SAYS = /^(?:قال|قالت|قالوا|قالي|قالتلي|قالولي|قايل|يقول|تقول|يقولون|يقولوا)$/;
/** Orders of more or less: «كبر الخط بعد شوي» is «a little more». */
const MORE_OR_LESS = /^و?(?:كبر|صغر|قرب|بعد|وسع|ارفع|نزل|انزل|اطلع|اصعد|علي|وطي|قصر|زيد|قلل|نقص|خفف|قوي)(?:ها|ه)?$/;
function notForNow(text) {
  const n = keyOf(text).replace(BEFORE_IT, ''); const w = n.split(' ');
  const plain = (x) => { const h = headOf(x); return Boolean(h && !h.it); };
  /** «تسكر», «نسكر», «أسكر», «سكروا»: an order word in another form, or the order itself. */
  const doing = (x = '') => Boolean(headOf(x) || youForm(x) || (/^[نيا]\S{3,}/.test(x) && headOf(x.slice(1))) || (/وا$/.test(x) && headOf(x.slice(0, -2))));
  /** «إذا دق الجرس», «لو خلصنا»; not «إذا سمحت», «لو تقدر», «لو تخلي الوورد…», «لو العناوين تصير حمرا يكون أحسن». */
  const whenIf = (i) => (w[i] === 'اذا' || w[i] === 'لو') && Boolean(w[i + 1]) && !/^(?:سمحت|سمحتي|ممكن|تكرمت|تكرمتي|تقدر|قدرت|امكن|فاضي|تبي|تبغي|تسمح)$/.test(w[i + 1]) && !(w[i + 1] === 'ما' && /^(?:عليك|عندك)$/.test(w[i + 2] || '')) && !(w[i] === 'لو' && (/^ت/.test(w[i + 1]) || /(?:^| )[تي](?:صير|كون)\S*(?: |$)|(?:احسن|افضل|حلو|زين)$/.test(n)));
  const later = (i) => whenIf(i) || LATER.test(w.slice(i).join(' ')) || (SOME_DAY.test(w.slice(i).join(' ')) && (i === 0 || headOf(w[i - 1])?.it || Boolean(findPlace(w[i - 1])))) || (/^(?:ع|عال|ال)ساعه$/.test(w[i]) && Boolean(numberIn(w.slice(i + 1))));
  // where words to write or look for begin, or what he will do himself («…برجع له بعد شوي»): nothing after it counts
  let end = w.findIndex((x) => { const h = headOf(x); return HIMSELF.test(x) || Boolean(h && (TYPE.has(h.v) || SEARCH.has(h.v))) || /^و?(?:سجل|سم|سمه|سميه|بدل|استبدل)$/.test(x); }); if (end < 0) end = w.length;
  // ---- told: nobody asks him for it now
  if (/^(?:ذكرني|نبهني|فكرني|ممنوع|حذاري|اياك|اياكم|مستحيل|بلاش|انسي?|ما (?:له|فيه?) داعي|ما يحتاج ت\S+) \S/.test(n) || /^(?:لازم|حاول|بدون|من غير) ما \S/.test(n) || (w[0] === 'انتبه' && youForm(w[1] || ''))) return true;
  if (/^(?:ما|مو|مب|مش|مهب)$/.test(w[0]) && w.length > 1) {
    if (/^(?:قلت|قلنا|طلبت|طلبنا|لازم|مطلوب|ضروري|معناته|معناها|وقته|وقتها|الحين)$/.test(w[1])) return true;
    const k = /^(?:قصدي|قصدت|ابغي|ابغا|ابغاك|ابي|ابيك|ابا|اباك|اريد|اريدك|نبغي|نبا|نبي|نريد|ودي|احب)$/.test(w[1]) ? (/^(?:ان|انك|اني|منك|لك)$/.test(w[2] || '') ? 3 : 2) : 1;
    // (but «ما تفتح الصفحة، حدثها» tells what is wrong, then orders)
    if (doing(w[k]) && !plain(w[k]) && !w.slice(k + 1).some((x) => headOf(x) && !headOf(x).and)) return true;
    if (k > 1 && plain(w[k])) return true;
  }
  if (/^ب\S{3,}/.test(w[0]) && !headOf(w[0]) && headOf(w[0].slice(1)) && !w.slice(1).some((x) => headOf(x))) return true; // «بسكر الوورد»: he will do it himself
  if (/^الصوت (?:طفي|انطفي|اختفي|راح)(?: \S+)?$/.test(n)) return true; // what happened to it, not «mute it»
  if (/^كنت (?:ب\S{3,}|ابغي|ابغا|ابي|ابا|اريد|اقول|ناوي|ودي) /.test(n) || /^(?:امس|البارحه) /.test(n)) return true;
  { const i = /^(?:مين|منو|من)$/.test(w[0]) || PERSON.test(w[0]) ? (w[1] === 'اللي' ? 2 : 1) : 0; if (i && w[i + 1] && (SAYS.test(w[i]) || w[i] === 'طلب' || plain(w[i]) || (/^(?:ال)/.test(w[0]) === false && doing(w[i])))) return true; }
  const say = w.findIndex((x, i) => i < 4 && i <= end && SAYS.test(x));
  if (say >= 0) { let k = say + 1; while (/^(?:لي|لنا|لك|لكم|لهم|له|لها|ان|انه|انك)$/.test(w[k] || '')) k += 1; if (doing(w[k]) || (w[k + 1] && plain(w[k + 1]) && !thingWord(w[k]))) return true; }
  // ---- later, or only if
  /** «لين أخلص», not «لين الآخر», «لين أربعين». */
  const until = (i) => /^(?:لين|حتي)$/.test(w[i]) && /^[اينت]\S{2,}/.test(w[i + 1] || '') && !/^(?:ال)?(?:اخر|اول|تحت|فوق|نهايه|بدايه)/.test(w[i + 1]) && !numberIn(w.slice(i + 1));
  if (later(0) || until(0)) return true;
  // …said after the order
  const first = w.findIndex((x, i) => i < end && doing(x)); if (first < 0) return false;
  for (let i = first + 1; i < end; i += 1) {
    if (w[i] === 'بعدين' && i === w.length - 1) return true;
    if (/^(?:مو|مب|مش|مهب)$/.test(w[i]) && w[i + 1] === 'الحين' && i + 2 >= end) return true;
    if (until(i) && w.slice(i + 2, end).some((x) => headOf(x)?.and)) return true; // «خل الوورد لين أخلص وسكره»
    if (!later(i)) continue;
    if (/^(?:بعد|عقب)$/.test(w[i]) && w[i + 1] === 'شوي' && i + 2 >= end && MORE_OR_LESS.test(w[first]) && w.slice(first + 1, i).every((x) => /^(?:ال|هال)?(?:صوت|خط|كلام|صفحه|سطوع|نص|كتابه|اضاءه|زوم|عنوان|تحت|فوق|لي)$/.test(x))) continue;
    return true;
  }
  return false;
}
const thingWord = (x) => /^(?:ما|مو|مب|انا|احنا)$/.test(x) || /^(?:ال|هال)?(?:صفحه|خط|كلام|كتابه|جدول|صوت|شاشه|نص|عنوان|صوره|فيديو|شريحه)$/.test(x);
/** An order that is not for now («بعد شوي…», «لما أخلص…», «إذا…») or none («ما قلت لك…», «لا تسكر…»): only Claude judges it. */
export const notAnOrderNow = (text) => forbids(text) || notForNow(text);

function orderOf(text, ctx = {}) {
  if (!ctx.core && notAnOrderNow(text)) return null;
  // a site opens in a tab of its own anyway: «افتح موقع جيوجبرا في تاب ثاني»
  if (ctx.named && /(?:افتح|فج|بطل).{3,40}\sفي\s(?:ال)?(?:تاب|تبويب)\s(?:ثاني|جديد)(?=\s|$)/.test(String(text))) { const t = String(text).replace(/\sفي\s(?:ال)?(?:تاب|تبويب)\s(?:ثاني|جديد)(?=\s|$)/, ''); const o = orderOf(t, ctx); if (o?.steps.some((s) => s.op === 'url')) return o; }
  if (ctx.named && ctx.meaning !== false && !ctx.core && !ctx.heard) {
    const t = heardRight(text, KNOWS); const o = t !== text ? orderOf(t, { ...ctx, heard: true }) : null;
    if (o && !o.rest) return o;
  }
  // «اضغط موافق وخلصنا»: the last word asks for nothing; «صور الشاشة واحفظها»: a picture of the screen is kept already
  if (ctx.named && /(?:^|\s)(?:و?خلصنا|و?بس|و?خلاص)\s*$/.test(String(text)) && String(text).trim().split(/\s+/).length > 2) { const o = orderOf(String(text).replace(/\s+(?:و?خلصنا|و?بس|و?خلاص)\s*$/, ''), ctx); if (o && !o.rest) return o; }
  const first = readSaid(text, ctx);
  if (!ctx.named && !ctx.recent && !ctx.core && first && toThePupils(text, first.steps)) return null;
  // 5.18: words nobody wrote down here: by what they mean (only what is surely said to Khalfoun)
  const unsure = Boolean(first && !first.rest && doubt(text, first));
  if ((first && !first.rest && !unsure) || ctx.meaning === false || !(ctx.named || ctx.recent)) return unsure ? null : first;
  const more = readSaid(text, { ...ctx, meaning: true });
  const got = more && (!more.rest || !first) ? { ...more, meant: true } : first;
  const odd = Boolean(got && (got.rest ? ctx.named && begunWrong(normalize(String(text)), got) : doubt(text, got)));
  if (!ctx.named || ctx.core) return odd ? null : got;
  if (got && !got.rest && !odd) return got;
  // a story around one short order: the order said again without it (pilot-core.js)
  for (const c of cores(text, KNOWS)) {
    const o = c.steps ? { steps: c.steps.map(cleanStep), rest: '' } : orderOf(c.text, { ...ctx, core: true });
    if (o && !o.rest && o.steps.length && o.steps.every(Boolean) && !doubt(text, o)) return { ...o, meant: true };
  }
  // «احفظ… وسكر… وطلع…»: each order of it by itself
  const parts = clausesOf(text); let last = null; const steps = [];
  if (parts.length > 1 && parts.length <= MAX_STEPS) {
    for (const x of parts) { const o = orderOf(x, { ...ctx, before: last, lastOp: last?.op || ctx.lastOp, single: true }); if (!o || o.rest || (typed(o.steps) && x !== parts.at(-1))) { steps.length = 0; break; } steps.push(...o.steps); last = steps.at(-1); }
    if (steps.length && !doubt(text, { steps })) return { steps: tidy(steps), rest: '', meant: true };
  }
  return odd ? null : got;
}
/**
 * «افتح الدفتر واكتب التاريخ», «انزل سطر واكتب الناتج», «سكر النافذة وافتح الباب»: with no name and nothing just done this is said to
 * the class. Words are written only in a program he opened in the same breath, and a book, a door, a light are not the computer's.
 */
function toThePupils(text, steps) {
  const opens = ['open', 'program', 'focus', 'url', 'file', 'newest', 'folder']; const n = normalize(String(text));
  if (steps.some((s, i) => s.op === 'type' && ![...opens, 'search', 'press', 'cell'].includes(steps[i - 1]?.op)) || (steps.some((s) => s.key === 'enter') && /(?:^| )و?اكتب/.test(n))) return true;
  if (steps.some((s) => opens.includes(s.op)) || /(?:^| )(?:في |من |ب)?(?:ال)?(?:يوتيوب|قوقل|جوجل|غوغل|نت)(?: |$)/.test(n)) return false;
  if (steps.some((s) => s.op === 'search' && /^(?:ال)?(?:مجهول|جواب|اجابه|حل|ناتج|خطا|غلط|قيمه)(?: |$)/.test(normalize(s.query || '')))) return true;
  return CLASS_THINGS.test(n);
}
const CLASS_THINGS = /(?:^| )و?(?:ال|هال|لل)?(?:(?:دفتر|دفاتر|كتاب|كتب|سبوره|مكيف|باب|ليت|ليتات|شنطه|طاوله|كرسي|مسطره)(?:ك|كم)?|قلمك|ورقتك|لمكانك)(?: |$)/;
/** «سكر الباب وراك», «امسحها يا أحمد», «افتحوا الكتاب»: in class, without his name, this is for the pupils: only the full mind judges it. */
export const saidToPupils = (text) => { const n = normalize(String(text || '')); return /(?:^| )يا (?!خلف)\S/.test(n) || TO_SOMEONE.test(n) || CLASS_THINGS.test(n) || /^(?!قالوا|كانوا|خلصوا|راحوا|طلعوا|جابوا|سووا|نسوا)\S{2,}وا(?: |$)/.test(n); };
const KNOWS = { isOrder: (n) => Boolean(headOf(n)), place: (n) => findPlace(n) };
/** The language it goes to is the other one. */
const ctxFlip = (o, n) => { const now = /(?:يكتب|تكتب|يطلع|تطلع|صار|صارت|طالع|طالعه|قالب|قلب)(?: لي)? (?:ب|بال)?(\S+)/.exec(n); return o.steps.some((s) => s.what === 'language' && s.value === (/عربي/.test(now?.[1] || '') ? 'en' : 'ar')); };
/** Begun here and the rest left to others: not when the rest takes the first back («افتح التيمز… لا خله بعدين، اول شي…»). */
const begunWrong = (n, o) => again(n, o) || /(?:^| )(?:لا|لالا) (?:لا |بس )?(?:خله|خليه|خلها|خليها|اصبر|استن\S*|لحظه|انتظر|مو|مب|قصدي|اقصد|اول|قبل)(?: |$)|(?:^| )(?:بعدين|قبله|قبلها) اول(?:ا)?(?: شي)?(?: |$)/.test(n) || (/(?:^| )(?:ال)?نت (?:فاصل|مقطوع|قاطع|ضعيف|بطي|طايح|ما)/.test(n) && o.steps.some((s) => s.app === 'browser'));
/** A program or a site he told it to go to or work in, and no step goes there: «افتح موقع جيوجبرا في تاب ثاني» as only another tab. */
function unusedPlace(n, steps) {
  if (steps.every((s) => s.op === 'press' && s.target?.name)) return false; // (a name that is not there is not pressed)
  const w = n.split(' '); const used = normalize(JSON.stringify(steps));
  for (let i = 1; i < w.length; i += 1) {
    if (!/^و?(?:افتح|فج|بطل|شغل|روح|ادخل|موقع|برنامج|في|ف)$/.test(w[i - 1]) || /^(?:ال)?(?:نت|انترنت|ورد|صور|متصفح|ملاحظات)$/.test(w[i]) || w[i + 1] === 'كروم') continue;
    const p = findPlace(w[i]) || (/^لل/.test(w[i]) ? findPlace(w[i].replace(/^لل/, 'ال')) : null); if (!p || !['open', 'url', 'program'].includes(p.op) || p.app === 'settings') continue;
    if (used.includes(String(p.app || p.name).toLowerCase()) || used.includes(w[i].replace(/^ال/, ''))) continue;
    if (w.slice(i + 1, i + 6).some((x) => /^(?:لا|قصدي|اقصد|مب|مو|بل)$/.test(x)) && steps.some((s) => s.app || s.name)) continue; // taken back
    return true;
  }
  return false;
}
/** «رده من أول وجديد» is the video again, not the top of the page. */
const again = (n, o) => /(?:^| )من (?:ال)?(?:اول و)?جديد(?: |$)/.test(n) && o.steps.some((s) => s.op === 'key' && s.key === 'top');
/**
 * A number he said that no step holds: «في سي سبعة اكتب خمسة وعشرين» read as only «اكتب خمسة وعشرين» would
 * write in the wrong place. What he took back («ستة لا سبعة»), lengths of time and «مرة وحدة» ask for nothing.
 */
function numbersLeft(n, steps) {
  const w = n.split(' ').filter(Boolean); const held = steps.map(({ op, ...r }) => r); // eslint-disable-line no-unused-vars
  const inThem = new Set((JSON.stringify(held).match(/\d+/g) || []).map(Number)); const words = held.flatMap((r) => Object.values(r)).flatMap((v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).filter((x) => typeof x === 'string') : [])).join(' ');
  const said = new Set(normalize(words).split(' ').flatMap((x) => [x, x.replace(/^ال/, '')]));
  for (let i = 0; i < w.length; i += 1) {
    const f = numberIn(w.slice(i)); if (!f) continue;
    let { v } = f; let len = f.n; if (v > 2 && v < 10 && /^عشره?$/.test(w[i + len] || '')) { v += 10; len += 1; }
    const own = w.slice(i, i + len); const before = w[i - 1] || ''; const after = w[i + len] || ''; const at = i; i += len - 1;
    if (inThem.has(v) || own.every((x) => said.has(x) || said.has(x.replace(/^و?(?:ال|لل|ل|ب)?/, '')))) continue;
    if (v === 100 && (/^بال?م/.test(own[0]) || /^بال?م/.test(after) || steps.some((s) => s.key === 'zoom_reset'))) continue; // «بالمية»
    if (v >= 25 && v <= 500 && steps.some((s) => /^ctrl\+(?:0|plus|minus)$/.test(s.keys || ''))) continue; // an exact size of the page
    if (/^(?:لا|ولا|بل|قصدي|اقصد)$/.test(/^و?(?:نص|ربع)$/.test(after) ? w[at + len + 1] : after) || /^(?:بدل|مب|مو|مش|ولا)$/.test(before) || w.slice(at + len, at + len + 4).some((x, k, a) => x === 'لا' && numberIn(a.slice(k + 1).concat(w.slice(at + len + 4, at + len + 6)).slice(/^(?:خل|سو|قصد|اقصد)/.test(a[k + 1] || '') ? 1 : 0)))) continue; // taken back
    if (v <= 2 && !(/^(?:ال)?(?:صفحه|شريحه|عمود|صف|سطر|خليه|رقم|سي|بي|اي|دي|تبويب|دقيقه|علي|الي)$/.test(before))) continue; // «مرة وحدة», «الاثنين»
    if (steps.some((s) => s.times && /^(?:left|right|j|l)$/.test(s.keys || '') && [5, 10].includes(v / s.times))) continue; // seconds, as presses
    if (/^(?:ثانيه|ثواني|دقايق|دقيقه|ساع\S*|حص\S*|طلا\S*|طالب|طالبه|يوم|ايام|اسبوع|اسابيع|شهر|شهور|سنه|سنوات|مرات|شعب|اشخاص)$/.test(after) && !(steps.every((s) => s.op === 'combo') && /^(?:ثانيه|ثواني)$/.test(after))) continue;
    return true;
  }
  return false;
}
/** A reading that says nothing of a word he surely meant: a button to press, a word to find. */
function doubt(text, o) {
  const n = normalize(String(text)); const has = (...ops) => o.steps.some((s) => ops.includes(s.op));
  if (numbersLeft(n, o.steps)) return true;
  if (again(n, o)) return true;
  const typed = o.steps.find((s) => s.op === 'type'); const only = (...ops) => o.steps.every((s) => ops.includes(s.op));
  // where to write is not what to write: «اكتب تحت السؤال الثالث اوجد قيمة س»
  if (typed && /^(?:تحت|فوق|جنب|عند|قبل|بعد|عقب|اسفل|في) (?:ال|كل|اخر|اول|هذا|هذي|ه)\S*/.test(normalize(typed.text || ''))) return true;
  // the table, the row, the slide «تحت السؤال الثاني»: the place is not where he stands now
  if (/(?:^| )(?:تحت|فوق|بعد|قبل|جنب|عند) (?:ال)?(?:سوال|اسئله|فقره|عنوان|صوره|جدول|تمرين|مثال)/.test(n) && o.steps.some((s) => s.op === 'office' && /^(?:table|insert_row|insert_col|page_break|new_slide)$/.test(s.do || ''))) return true;
  // «شغل لي مقطع عن مساحة الدائرة»: a video to be found, not the one that is stopped
  if (/(?:^| )(?:ال)?(?:مقطع|فيديو|فلم|نشيد|انشوده)(?: \S+){0,3} (?:عن|يشرح|يتكلم)(?: |$)/.test(n) && only('combo', 'key')) return true;
  // «كبير صار، رجعه مثل ما كان»: the size, which taking the last step back does not touch
  if (/(?:^| )(?:كبير\S*|صغير\S*) (?:صار|طلع|واجد|وايد)|(?:صار|طلع|واجد|وايد) (?:كبير|صغير)/.test(n) && only('key') && o.steps[0].key === 'undo') return true;
  // the meeting's microphone or camera, not the computer's sound or a window
  if (/(?:^| )(?:ال|بال|لل)?(?:مايك\S*|ميكروفون\S*|مكرفون\S*|ماي?كروفون\S*|كاميرا\S*|كاميره|كاميرتي)(?: |$)/.test(n) && only('local', 'pc', 'window', 'close', 'key', 'focus', 'program', 'open')) return true;
  if (/(?:^| )(?:ال|بال)?زو+م(?: |$)/.test(n) && /(?:^| )(?:ال|لل)?(?:طالب|طلاب|انتظار|انتضار|غرفه|اجتماع|حصه|مشاركين)/.test(n) && o.steps.some((s) => /^zoom/.test(s.key || ''))) return true; // the meeting, not the size of the page
  // «انقل كل صور الرحلة»: many files, and one is what is moved here
  if (/(?:^| )(?:كل|جميع|كلهم|كلهن|كلها) /.test(n) && o.steps.some((s) => s.op === 'filedo') && !/(?:^| )كل (?:شي|يوم|مره)(?: |$)/.test(n)) return true;
  // «تراجع عن الترتيب»: that is taken back by what did it, not by Ctrl+Z
  if (/(?:^| )(?:تراجع|الغ|كنسل) عن (?!(?:ال)?(?:اخر|خطوه|حركه|تغيير|تعديل|حذف|مسح)|هذا|هذي|اللي|كل)/.test(n) && has('key')) return true;
  // «طلع لي الملف اللي سويته أمس»: which one is what matters, and a scroll or a key does not say it
  if (/(?:^| )(?:ال|هال)?(?:ملف|ورقه|صوره|كتاب|درس) (?:اللي|بو) (?!قدام|مفتوح|فاتح|محدد|تحت|فوق)/.test(n) && only('scroll', 'key', 'window')) return true;
  if (/(?:^| )(?:بقلمك|كتبته بقلمك|رسمتها|رسمته)(?: |$)/.test(n) && only('key', 'format', 'scroll')) return true; // his pen's own, not the page
  if (/(?:^| )(?:ال|لل)?(?:نافذه|برنامج) اللي (?:كان|قبل|ورا|جنب|ثاني)/.test(n) && o.steps.some((s) => s.op === 'window' && !s.app && !s.name && ['restore', 'close'].includes(s.do))) return true;
  // «لا مو الثالث اللي بعده»: counted from what he took back
  if (/(?:^| )(?:لا|مو|مب|مش) (?:ال)?\S+ اللي (?:بعد|قبل|عقب|جنب|ورا)/.test(n)) return true;
  // «الكيبورد يكتب إنجليزي حوله»: not to the one it writes already
  if (o.steps.some((s) => s.what === 'language') && /(?:يكتب|تكتب|يطلع|تطلع|صار|صارت|طالع|طالعه|قالب|قلب)(?: لي)? (?:ب|بال)?(?:انجليزي|انقليزي|انقلش|انجلش|عربي)\S* (?:حول|غير|بدل|اقلب|قلب|رجع)(?:ه|ها)?(?: |$)/.test(n) && !ctxFlip(o, n)) return true;
  // «شبك السماعة…» is not done when its settings are open; «النت فاصل» is the network, not a program
  if (/(?:^| )(?:شبك|وصل|اربط|وصلني)\S* (?:علي )?(?:ال|ب|بال)?سماع/.test(n) && only('settings')) return true;
  if (/(?:^| )(?:ال)?(?:نت|انترنت) (?:فاصل|مقطوع|قاطع|ضعيف|بطي|طايح|طاح|خربان|ما)/.test(n) && o.steps.some((s) => s.app === 'browser')) return true;
  if (o.steps.some((s) => ['open', 'focus'].includes(s.op) && s.app === 'paint') && has('ink')) return true; // in Paint, not over it
  if (unusedPlace(n, o.steps)) return true;
  // «ضيف ناصر آخر القايمة»: something is to be added there, not only gone to
  if (/^(?:\S+ ){0,2}?(?:ضيف|اضف|زيد|سجل|قيد|دخل)(?:لي)? (?!(?:لي )?(?:ال)?(?:تاب|تبويب|صفحه|نافذه|سطر|ملف)(?: |$))\S+/.test(n) && only('key', 'scroll', 'window', 'cell', 'focus')) return true;
  // «خل العنوان أكبر»: that part of the document, not whatever he has picked (the quick plan sees where it is)
  if ((/(?:^| )(?:ال|لل|بال)عنوان اللي /.test(n) && only('format') && !/اللي (?:محدد|مظلل|مختار)/.test(n)) || /(?:^| )(?:ال|لل|بال)(?:عناوين|سوال|اسئله|فقره|جدول|هوامش|ترويسه)(?: |$)/.test(n) && only('format', 'key') && has('format') && !/(?:^| )(?:ال)?(?:محدد|محدده|هذا|هذي|هالعنوان|مظلل|مختار)\S*(?: |$)/.test(n)) return true;
  // «اطبعه على الوجهين»: more than the print window
  if (/(?:^| )(?:ال)?(?:وجهين|ملون|ملونه|بالالوان|بالطول|بالعرض)(?: |$)/.test(n) && o.steps.some((s) => s.key === 'print' || s.do === 'print')) return true;
  if (/(?:^| )(?:بدل|غير) (?:اماكن |مكان )?بين (?!(?:ال)?(?:نوافذ|برامج|نافذه))/.test(n)) return true; // two change places
  if (/(?:^| )(?:نط|روح|وصل|ودي|قدم)\S*(?: \S+)? (?:علي|الي|ل|لين) ?(?:ال)?دقيقه /.test(n) && has('combo')) return true; // to a minute, not by a minute
  if (/(?:^| )(?:ال)?مربع (?:ال)?نص(?: |$)/.test(n) && has('type')) return true;
  // spoken maths into a maths program: signs, not words
  if (o.steps.some((s) => s.op === 'type' && /(?:يساوي|تربيع|تكعيب|ناقص|زايد|جذر)/.test(normalize(s.text || ''))) && o.steps.some((s) => /geogebra|desmos|calculator/.test(`${s.name || ''}${s.app || ''}`))) return true;
  if (/(?:^| )و?(?:اضغط|دوس|كبس|انقر|طق)(?:لي|ه|ها)?(?: |$)/.test(n) && !has('press', 'key', 'combo', 'type', 'ink', 'local', 'cell')) return true;
  if (/(?:^| )(?:اضغط|دوس|كبس|انقر)(?: لي)?(?: علي)? \S+ \S+/.test(n) && o.steps.length === 1 && has('local')) return true;
  if (/(?:^| )اخر (?:ملف|شي|ورقه)/.test(n) && o.steps.some((s) => s.op === 'filedo' && s.this)) return true; // (the newest is not the one picked)
  if (/^(?:\S+ )?(?:\S+ )?وين (?!ما)/.test(n) && !/من وين/.test(n) && !has('find', 'file', 'filedo', 'office', 'folder', 'newest', 'open', 'focus')) return true;
  return false;
}
/** The sentence at every «و» or «ثم» that begins another order. */
function clausesOf(text) {
  const all = wordsOf(text); const out = [[]];
  all.forEach((x, i) => { if (i > 1 && (THEN.has(x.n) || headOf(x.n)?.and || startsOrder(x.n)) && out.at(-1).length) { out.push([]); if (THEN.has(x.n)) return; out.at(-1).push(/^و/.test(x.n) ? { ...x, say: x.say.replace(/^و/, '') } : x); return; } out.at(-1).push(x); });
  return out.filter((c) => c.length).map((c) => c.map((x) => x.say).join(' '));
}

function readSaid(text, ctx) {
  if (/[؟?]\s*$/.test(String(text || '')) && !(ctx.named && /^\s*(?:يا\s+)?(?:خلف\S+\s+)?(?:وين|ممكن|تقدر|فين)\s/.test(String(text)))) return null;
  let all = trimPolite(wordsOf(text));
  if (ctx.meaning) {
    if (ctx.named) all = complaintOff(all); // (in class, «محمد اضغط…» is Mohammed's)
    else if (/(?:^|\s)\S*(?:ورق|كتاب|كتب|دفتر|دفاتر|سبور|لوح|كراس|باب|درج)/.test(all.map((x) => x.n).join(' '))) return null;
    const inside = ctx.named && !SECRET.test(all.map((x) => x.n).join(' ')) ? writeInside(all.map((x) => x.n), all.map((x) => x.say), findPlace) : null;
    if (inside && !COMPOSE.test(normalize(inside.at(-1).text)) && !NOT_THE_WORDS.test(normalize(inside.at(-1).text)) && !all.some((x, i) => i > 3 && THEN.has(x.n))) return { steps: inside.map(cleanStep), rest: '' };
  }
  const where = ctx.named ? whereWord(all.map((x) => x.n)) : null;
  if (where && !SECRET.test(all.map((x) => x.n).join(' '))) return { steps: [{ op: 'find', text: where }], rest: '' };
  // «ما أريد إشعارات… طفيها»: what he does not want, then the order
  const wish = ctx.meaning && ctx.named && all[0]?.n === 'ما' && all.length > 3 && all.some((x, i) => i > 2 && headOf(x.n)?.it);
  if (!all.length || all.length > 60 || (NOT_AN_ORDER.has(all[0].n) && !wish)) return null;
  // «في التيمز اضغط الانضمام», «في خانة البحث اكتب…»: the place first
  const FIELD = /^(?:خانه|مربع|حقل)$/;
  if (all[0].n === 'في' && all.length > 3) {
    if (FIELD.test(all[1].n) && TYPE.has(headOf(all[3].n)?.v)) return parseOrder([all[3], all[0], all[1], all[2], ...all.slice(4)].map((x) => x.say).join(' '), ctx);
    if (ctx.meaning && !headOf(all[2].n) && startsOrder(`و${all[2].n}`)) { const q = findPlace(all[1].n); const o = q && q.op !== 'folder' ? readOrder(all.slice(2), ctx, focusOf(q), 1) : null; if (o?.steps.length) return { steps: [focusOf(q), ...o.steps], rest: o.rest.map((x) => x.raw).join(' ') }; }
    const p = headOf(all[2].n) ? findPlace(all[1].n) : null;
    if (p && p.op !== 'folder') { const o = parseOrder(all.slice(2).map((x) => x.say).join(' '), { ...ctx, recent: true }); return o ? { steps: [focusOf(p), ...o.steps], rest: o.rest } : null; }
  }
  // «اضغط على يساوي يا طلال»: somebody else is called (inside words to write it is only words)
  const call = all.findIndex((x, i) => x.n === 'يا' && all[i + 1] && !/^خلف[وا]ن$/.test(all[i + 1].n));
  // (without his name it is that pupil's, unless a program was named first: «افتح المفكرة واكتب مرحبا يا صف»)
  if (call >= 0) { const at = all.slice(0, call).findIndex((x) => TYPE.has(headOf(x.n)?.v)); if (at < 0 || !(ctx.named || (at > 1 && all.slice(0, at).some((x) => findPlace(x.n)?.app)))) return null; }
  // «سكر التاب بس لا تسكر الكروم كله»: what he says not to do only makes it clearer, for a step that touches nothing else
  const not = all.findIndex((x, i) => i >= 2 && x.n === 'بس' && all[i + 1]?.n === 'لا');
  if (not > 0) { const o = readOrder(all.slice(0, not), ctx, null, 0); return o && !o.rest.length && o.steps.length && o.steps.every((s) => ['key', 'scroll', 'format', 'ink', 'combo'].includes(s.op)) ? { steps: o.steps, rest: '' } : null; }
  const got = readOrder(all, ctx, ctx.before || null, 0);
  if (!got || !got.steps.length) return null;
  const { steps } = got;
  // «…وخل المجموع تحتهم», «…وخل الباقي»: only says what is done already
  if (ctx.meaning && got.rest.length && MEANT_ALREADY(steps[steps.length - 1], got.rest.map((x) => x.n).join(' '))) got.rest = [];
  const rest = got.rest.map((x) => x.raw).join(' ');
  // the mind's own Office tools open the program themselves: opening it first would leave two
  if (rest && steps.every((s) => s.op === 'open' && OFFICE.has(s.app))) return null;
  // class commands alone have their own quick road already
  // (but «خل الصوت أهدى شوي» only means one of them, in words that road does not know)
  if (steps.every((s) => s.op === 'local') && !((got.round || (ctx.meaning && !rest && steps.length === 1 && normalize(steps[0].text) !== all.map((x) => x.n).join(' '))) && (ctx.named || ctx.recent))) return null;
  return { steps, rest };
}

const MEANT_ALREADY = (s, rest) => (s?.op === 'office' && ['sum', 'average'].includes(s.do) && /^و?(?:خل|خلي|حط|طلع|اكتب)\S* (?:ال)?(?:مجموع|ناتج|نتيجه|جواب|معدل)(?: .*)?$/.test(rest)) || (s?.op === 'key' && /tab|window|show/.test(s.key) && /^و?(?:خل|خلي|اترك) (?:ال)?(?:باقي|بقيه|ثانيين|ثانيات)(?: .{1,20})?$/.test(rest)) || (s?.op === 'shot' && /^و?(?:احتفظ|احفظها|خلها عندك|خزنها)(?: .{1,12})?$/.test(rest));

/**
 * 5.18 for any program: an order that names nothing known here may name a button, a tab or a menu of the window
 * in front («فعّل الوضع الداكن», «افتح المراجعة»). One look: a button with exactly this name is pressed, else the
 * quick plan reads the sentence. @returns {{steps: object[], rest: string}|null}
 */
export function pressByName(text) {
  if (notAnOrderNow(text)) return null;
  const all = complaintOff(trimPolite(wordsOf(text)));
  const w = all.map((x) => x.n);
  if (w.length < 2 || w.length > 7 || SECRET.test(w.join(' ')) || /[؟?]\s*$/.test(String(text)) || !startsOrder(`و${w[0]}`)) return null;
  const name = w.slice(1).filter((x, i, l) => !(/^(?:لي|لنا|لهم|علي|في|ع|الحين|تو|هني|هنا|بس|لو|سمحت|بسرعه|هذا|هذي)$/.test(x) && (i === 0 || i === l.length - 1))).join(' ');
  // «الملف اللي سويته أمس», «شي ثاني», «امسحها يا أحمد», «خله مفتوح»: told about, or somebody called, not the name on a button
  if (/(?:^| )(?:اللي|الي|امس|اليوم|بكره|قبل|بعد|شي|واحد|كل|غير|مثل|عشان|حق|نفس|اخر|خلنا|خلينا|نشوف|يا|لا|مفتوح|مفتوحه)(?: |$)/.test(name)) return null;
  return name.length >= 3 && name.split(' ').length <= 4 && !w.slice(1).some((x) => startsOrder(x) || THEN.has(x)) ? { steps: [{ op: 'press', target: { roles: null, roleWord: '', name, ordinal: null }, soft: true }], rest: '' } : null;
}

/** «ليش الفيديو صغير خليه ملي الشاشة», «لا مو كذا، تراجع»: the order is after the complaint. */
function complaintOff(raw) {
  if (!raw.length) return raw;
  // «ما عليك أمر», «لا هنت», «بارك الله فيك»: only kindness, wherever it stands
  const KIND = /(?:^| )(?:اذا )?(?:ما عليك امر|لا هنت|لا هنتي|بارك الله فيك|لو تكرمت|من رخصتك|بعد اذنك|يرحم والديك|جزاك الله خير|الله يخليك|الله يرضي عليك|الله يجزاك خير|علي راسي|ما تقصر|يا بعدي|يا الغالي|يا غالي|يا حبيبي)(?= |$)/;
  let all = raw;
  for (let k = 0; k < 3; k += 1) { const t = all.map((x) => x.n).join(' '); const m = KIND.exec(t); if (!m) break; const from = t.slice(0, m.index).split(' ').filter(Boolean).length; const n = m[0].trim().split(' ').length; if (n >= all.length) break; all = [...all.slice(0, from), ...all.slice(from + n)]; }
  if (all.length > 2 && /^(?:عندك|اممم|امم|اه|اوه|شوف|اسمع|اسمعني|هاه)$/.test(all[0].n)) all = all.slice(1);
  if (all.length > 3 && all[0].n === 'عند' && /^(?:خانه|مربع|حقل)$/.test(all[1].n)) all = [{ ...all[0], n: 'في', raw: 'في', say: 'في' }, ...all.slice(1)];
  let i = 0;
  while (i < all.length - 1 && i < 4 && /^(?:لا|لاء|مو|مب|كذا|كذي|جذي|غلط|غلطت|ليش|ليه|اوف|اه|يوه|خلاص|يالله)$/.test(all[i].n) && !(/^(?:لا|ما)$/.test(all[i].n) && /^ت/.test(all[i + 1].n))) i += 1;
  // «طلعت رسالة كبس فيها موافق»: what happened, then the order
  if (!i && !headOf(all[0].n)) { const k = all.findIndex((x, j) => j > 0 && j <= 6 && headOf(x.n)); const h = k > 0 ? headOf(all[k].n) : null; if (h && !h.it && !h.mind && PRESS.has(h.v)) return all.slice(k); }
  if (!i) return all;
  if (all.slice(0, i).some((x) => /^لي[شه]$/.test(x.n)) && !all.slice(i).some((x) => headOf(x.n)?.it)) return all;
  return all.slice(i);
}

/** Whether a word is an order for the computer or the pen. */
export const orderIn = (x) => { const h = headOf(x); return Boolean(h && !h.mind && !keyFor(x)); };

/** One order word with its «و»: {v, it, mind, and}, or null. */
function headOf(x) {
  const o = orderWord(x);
  if (o) return { ...o, and: false };
  const w = /^و(?=..)/.test(x) ? orderWord(x.slice(1)) : null;
  return w ? { ...w, and: true } : null;
}

/**
 * Reads the words as steps, first to last.
 * @returns {null | {steps: object[], rest: object[]}} null when not even the first part is known
 */
function readOrder(all, ctx, before, depth) {
  if (depth > MAX_STEPS) return { steps: [], rest: all };
  // «الوورد سكره», «العنوان اللي محدد خله عريض»
  const round = turnRound(all, headOf);
  if (round) { const o = readOrder(round, ctx, before, depth + 1); if (o?.steps.length) return { ...o, round: true }; }
  const h = headOf(all[0].n);
  const env = { ctx, prev: before, it: Boolean(h?.it) };
  const words = (to) => all.slice(0, to).map((x, i) => (i === 0 && h ? h.v : x.n));
  const raws = (to) => all.slice(0, to).map((x, i) => (i === 0 && h ? h.v : x.raw));
  env.says = all.map((x) => x.say);
  const known = (to) => said(to) || (ctx.meaning ? meant(to) : null);
  const meant = (to) => {
    const ws = all.slice(0, to).map((x, i) => (i === 0 && startsOrder(x.n) ? x.n.slice(1) : x.n));
    if (SECRET.test(ws.join(' ')) || (/^و?(?:سو|سوي|سويلي|سويلنا|اعمل|عطني|اعطني|اكتب|جهز|حضر|هات|طلع)$/.test(ws[0]) && COMPOSE.test(ws.slice(1).join(' ')) && !/^(?:ال|هال)?(?:جدول|عرض|فيديو|نص) /.test(ws.slice(1).join(' ')))) return null;
    const got = meaningOf(ws, { place: findPlace, exact: !ctx.named, perched: ctx.perched, prev: before || (ctx.lastOp ? { op: ctx.lastOp } : null), raw: all.slice(0, to).map((x) => x.raw) })?.steps.map((x) => (x.op === 'local' ? x : cleanStep(x)));
    if (got?.length && got.every(Boolean)) return got;
    if (depth > MAX_STEPS) return null;
    for (const x of plainWords(ws, before)) { const o = readOrder([...x.slice(0, 1).map((v) => ({ n: v, raw: v, say: v, stop: false })), ...x.slice(1).map((n, i) => { const at = to - (x.length - 1) + i; return { ...all[at], n, stop: false }; })], { ...ctx, meaning: false, plain: true }, before, MAX_STEPS - 1); if (o?.steps.length && !o.rest.length) return o.steps; }
    return null;
  };
  const said = (to) => {
    if (h) {
      const ws = words(to); const skip = ws.length - strip(ws.slice(1), FOR_ME).length;
      // «افتح الإكسل وخله كبير»: the window, not the writing on the screen
      const pen = SECRET.test(ws.join(' ')) || (h.it && isWindowStep(before)) ? undefined : inkClause(h.v, ws.slice(skip), env.says.slice(skip, to), { it: h.it, prev: before, ctx, theirs, written });
      if (pen !== undefined) return pen;
      if (h.pen || h.rare) return h.it ? null : saidStep(ws.filter((x) => !TAIL.has(x)).join(' '), before, Boolean(ctx.named || ctx.recent || before), env.says.slice(0, to)) || null;
      // «شوف لي في قوقل موعد الإجازة», «طلع لي من النت صور مثلثات»
      if (/^(?:شوف|طلع|هات|جيب|عطني)$/.test(h.v) && /^(?:في|من)$/.test(ws[skip] || '') && engineOf(ws[skip + 1]) && ws.length > skip + 2) return parseClause(['ابحث', 'في', ...ws.slice(skip + 1)], ['ابحث', 'في', ...raws(to).slice(skip + 1)], { ...env, says: ['ابحث', 'في', ...env.says.slice(skip + 1, to)] });
    }
    if (h?.mind) return h.it ? null : saidStep(words(to).filter((x) => !TAIL.has(x)).join(' '), before, Boolean(ctx.named || ctx.recent || before), env.says.slice(0, to)) || madeStep(words(to));
    if (h && VERBS.has(h.v)) return parseClause(words(to), raws(to), env);
    // «اضغط ملف ثم حفظ باسم ثم موافق»: names alone go on pressing; «ثم انتر» is the key
    const combo = keyCombo(words(to));
    if (combo) return [{ op: 'combo', ...combo }];
    if (before?.op === 'press' && !before.button && to <= 4) return pressStep(words(to), {});
    return keyFor(words(to).join(' ')) ? parseClause(words(to), raws(to), env) : saidStep(words(to).filter((x) => !TAIL.has(x)).join(' '), before, Boolean(ctx.named || ctx.recent || before), env.says.slice(0, to)) || null;
  };
  const after = (k, prev) => (k < all.length ? readOrder(all.slice(k), ctx, prev, depth + 1) : { steps: [], rest: [] });
  const join = (mine, next) => ({ steps: tidy([...mine, ...next.steps]), rest: next.rest });

  if (ctx.meaning) { const whole = meant(all.length); if (whole) return { steps: whole, rest: [] }; }
  for (let k = 1; k < all.length; k += 1) {
    const x = all[k].n; const stop = all[k - 1].stop;
    // «افتح الوورد لا البوربوينت» / «…لا افتح البوربوينت»: he changed his mind
    if (REPLACE.has(x)) {
      const mine = known(k);
      let j = k; while (j < all.length && REPLACE.has(all[j].n)) j += 1;
      if (!mine || typed(mine) || j >= all.length) continue;
      if (headOf(all[j].n)) return after(j, before);
      const p = EARLY_OPS.has(mine[mine.length - 1].op) ? findPlace(all.slice(j).map((y) => y.n).filter((y) => !TAIL.has(y)).join(' ')) : null;
      return p ? { steps: [...mine.slice(0, -1), mine[mine.length - 1].op === 'focus' ? focusOf(p) : p], rest: [] } : null;
    }
    const then = THEN.has(x);
    const o = then ? null : headOf(x) || (ctx.meaning && startsOrder(x) ? { v: x.slice(1), it: false, rare: true, and: true } : null);
    if (!then && !o) continue;
    // a name of a key in the middle of a part («زر حفظ», «تاب جديد») starts nothing by itself
    if (o && !o.and && !stop && !VERBS.has(o.v)) continue;
    const start = then ? k + 1 : k;
    if (start >= all.length) continue;
    const mine = known(k);
    if (!mine) continue;
    const last = mine[mine.length - 1];
    const strong = then || (stop && !(o?.mind && !o.and && !stop));
    const next = after(start, last);
    if (typed(mine)) {
      if (strong) return join(mine, next || { steps: [], rest: all.slice(start) });
      if (SOFT.has(o.v)) continue; // «وغير ذلك»: only words
      // «واحفظ», «وافتح الوورد» end the words he wants written when they are complete orders to the end;
      // anything less clear («وحل السؤال», «واكتب…») may be more words: the mind decides
      if (next && !next.rest.length && next.steps[0]?.op !== 'type') return join(mine, next);
      if (o.and || (next && !next.rest.length)) return null;
      continue;
    }
    if (strong || o.and) return join(mine, next || { steps: [], rest: all.slice(start) });
    // «ابحث عن الدائرة افتح أول موقع»: the search ends there, the mind takes the rest
    if (FREE_TEXT.has(last.op) && VERBS.has(o.v) && !SOFT.has(o.v) && !(next && next.steps.length)) return join(mine, { steps: [], rest: all.slice(start) });
    // no «و» and no comma: only when what follows is an order for sure («افتح المفكرة اكتب مرحبا»)
    if (next && next.steps.length && !(FREE_TEXT.has(last.op) && SOFT.has(o.v))) return join(mine, next);
  }
  const mine = known(all.length);
  if (mine) return { steps: mine, rest: [] };
  return depth ? { steps: [], rest: all } : null;
}

/** «افتح يوتيوب وابحث عن…»: the search opens the site itself; going to what was just opened is once. */
function tidy(steps) {
  const out = [];
  for (const s of steps) {
    const prev = out[out.length - 1];
    if (s.op === 'search' && prev && ((prev.op === 'url' && prev.app === s.engine) || (prev.op === 'open' && prev.app === 'browser'))) out.pop();
    if (s.op === 'url' && prev?.op === 'open' && prev.app === 'browser') out.pop();
    if (s.op === 'window' && prev && sameStep(s, prev)) continue; // «وخر هالنافذة نزلها تحت»: once
    if (s.op === 'key' && s.key === 'save' && prev?.op === 'shot') continue; // it is in his pictures already
    if (s.op === 'focus' && s.app && prev?.op === 'open' && prev.app === s.app) continue;
    out.push(s);
  }
  return out.slice(0, MAX_STEPS);
}

/** What Khalfoun already did with a sentence like this (core/intents.js) and the pilot does the same or better. */
const GENERIC = new Set(['open', 'open_unknown', 'search', 'type_text', 'key', 'close', 'office_format', 'volume', 'thanks', 'unknown']);
/** «اكتب … في ملف البي دي اف», «رتب التنزيلات»: a sentence that one of his own features knows for sure stays with it. */
export function ownedElsewhere(text) {
  const r = recognize(String(text || ''));
  return Boolean(r && r.confidence >= 0.85 && !GENERIC.has(r.intent));
}

/** 5.15: «الزر الأزرق»، «اللي فوق»: found by looking at it, not by a name. */
export const saysByLook = (text) => BY_LOOK.test(normalize(String(text || '')));

/** Whether this sentence is about working the computer at all (then the window's buttons go with it to the mind). */
export function soundsLikeControl(text) {
  const all = trimPolite(wordsOf(text));
  if (!all.length || NOT_AN_ORDER.has(all[0].n)) return false;
  return Boolean(headOf(all[0].n) && !headOf(all[0].n).mind);
}

// ---------------------------------------------------------------- what he shows and says

const APP_AR = { word: 'الوورد', excel: 'الإكسل', powerpoint: 'البوربوينت', notepad: 'المفكرة', calculator: 'الحاسبة', paint: 'الرسام', explorer: 'الملفات', settings: 'الإعدادات', browser: 'المتصفح', downloads: 'التنزيلات', documents: 'المستندات', pictures: 'الصور', desktop: 'سطح المكتب', youtube: 'يوتيوب', google: 'قوقل', whatsapp: 'الواتساب' };
const nameOf = (s) => (s.folder === 'usb' ? 'الفلاش' : null) || APP_AR[s.app] || APP_AR[s.folder] || s.name || 'البرنامج';
const WIN_AR = { minimize: 'أصغّر', maximize: 'أكبّر', restore: 'أرجّع', close: 'أسكّر', left: 'أحط يسار', right: 'أحط يمين' };
const cut = (t, n = 26) => (String(t).length > n ? `${String(t).slice(0, n)}…` : String(t));

const FMT_AR = { bold: 'أخليه عريض', italic: 'أخليه مايل', underline: 'أحط خط تحته', center: 'أوسّطه', right: 'أحطه على اليمين', left: 'أحطه على اليسار', grow: 'أكبّر الخط', shrink: 'أصغّر الخط', color: 'ألوّن الكلام', fill: 'ألوّن الخلفية', highlight: 'أظلله', heading: 'أخليه عنوان', bullets: 'أسويه نقاط', numbers: 'أرقّمه' };
const OFFICE_AR = {
  table: (s) => `جدول ${s.rows} صفوف و${s.cols} أعمدة`, replace: (s) => `«${cut(s.find, 14)}» أخليها «${cut(s.with, 14)}»`, sum: (s) => `أجمع ${s.col ? `العمود ${s.col}` : 'العمود'}`, average: (s) => `متوسط ${s.col ? `العمود ${s.col}` : 'العمود'}`,
  select: (s) => (s.text === 'title' ? 'أحدد العنوان' : `أحدد «${cut(s.text, 18)}»`), after: (s) => `أنزل تحت «${cut(s.text, 18)}»`,
  move_slide: (s) => `أنقل الشريحة ${s.n} إلى ${s.to}`, swap_slides: (s) => `أبدّل الشريحتين ${s.n} و${s.to}`, hide_slide: () => 'أخفي الشريحة', show_slide: () => 'أظهر الشريحة', no_effects: () => 'أشيل الحركات من الشرايح',
  formula: (s) => `أحسب في ${s.range}`, color_if: (s) => `ألوّن ${s.when === 'less' ? 'اللي تحت' : s.when === 'more' ? 'اللي فوق' : 'اللي يساوي'} ${s.n}`,
  sort: (s) => `أرتّب ${s.desc ? 'من الكبير للصغير' : 'من الصغير للكبير'}`, insert_row: () => 'أضيف صف', insert_col: () => 'أضيف عمود', delete_row: () => 'أحذف الصف', delete_col: () => 'أحذف العمود', borders: () => 'أحط حدود', merge: () => 'أدمج الخلايا', freeze: () => 'أثبّت الصف الأول',
  autofit: () => 'أضبط عرض الأعمدة', pdf: () => 'أحفظه PDF', print: (s) => (s.n > 1 ? `أطبع ${s.n} نسخ` : 'أطبع'), new_slide: () => 'شريحة جديدة', duplicate_slide: () => 'أكرر الشريحة', delete_slide: () => 'أحذف الشريحة', spacing: (s) => `المسافة بين الأسطر ${s.n}`, page_break: () => 'صفحة جديدة',
};
/** A step in a few Arabic words, for the list the teacher sees. */
export function stepText(s) {
  switch (s.op) {
    case 'open': case 'program': case 'url': case 'folder': return `أفتح ${nameOf(s)}`;
    case 'settings': return 'أفتح الإعدادات';
    case 'file': return `أفتح ${s.kind === 'folder' ? 'مجلد' : 'ملف'} «${cut(s.query)}»`;
    case 'focus': return `أروح ${nameOf(s).replace(/^ال/, 'لل')}`;
    case 'window': return `${WIN_AR[s.do]} ${s.app || s.name ? nameOf(s) : 'النافذة'}`;
    case 'close': return `أسكّر ${nameOf(s)}`;
    case 'press': return `${s.button === 'right' ? 'كليك يمين على' : 'أضغط'} «${cut(targetText(s.target))}»`;
    case 'type': return `أكتب «${cut(s.text)}»`;
    case 'key': return KEYS[s.key]?.ar || 'أضغط';
    case 'combo': return s.keys === 'mediaplay' ? 'الفيديو' : `أضغط ${s.keys}`;
    case 'scroll': return s.dir === 'up' ? 'أطلع في الصفحة' : 'أنزل في الصفحة';
    case 'search': return `أبحث عن «${cut(s.query)}»`;
    case 'find': return `أدوّر «${cut(s.text)}» في الصفحة`;
    case 'format': return FMT_AR[s.fmt] || (s.fmt === 'size' ? `حجم الخط ${s.value}` : s.fmt === 'font' ? `نوع الخط ${s.value}` : 'أنسّق الكلام');
    case 'web': return 'أفتح الموقع';
    case 'shot': return 'آخذ صورة للشاشة';
    case 'slide': return `أروح للشريحة ${s.n}`;
    case 'back': return 'أرجع للصفحة اللي قبل';
    case 'page': return `أروح لصفحة ${s.n}`;
    case 'cell': return `أروح للخلية ${s.ref}`;
    case 'pc': return s.what === 'volume' ? `الصوت ${s.value}` : s.what === 'brightness' ? 'سطوع الشاشة' : s.what === 'language' ? `الكيبورد ${s.value === 'ar' ? 'عربي' : 'إنجليزي'}` : { duplicate: 'البروجكتر نفس الشاشة', extend: 'البروجكتر شاشة ثانية', pc: 'شاشة الجهاز بس', projector: 'البروجكتر بس', now: 'أقفل الجهاز' }[s.value];
    case 'office': return OFFICE_AR[s.do] ? OFFICE_AR[s.do](s) : 'أعدّل الملف';
    case 'first': return s.n > 1 ? `أفتح النتيجة ${s.n}` : 'أفتح أول نتيجة';
    case 'filedo': { const f = s.this ? 'الملف المحدد' : `«${cut(s.query, 18)}»`; return s.do === 'rename' ? `أسمّي ${f} «${cut(s.name, 18)}»` : `${s.do === 'copy' || s.to.usb ? 'أنسخ' : 'أنقل'} ${f} ${s.to.usb ? 'للفلاش' : `إلى ${APP_AR[s.to.folder] || `«${cut(s.to.name, 18)}»`}`}`; }
    case 'newest': return `أفتح آخر ملف في ${APP_AR[s.folder]}`;
    case 'mkdir': return `مجلد جديد «${cut(s.name)}»`;
    case 'wait': return 'أستنى شوي';
    case 'ink': return inkText(s);
    case 'local': return cut(s.text);
    default: return 'أسوي الخطوة';
  }
}

/** What he calls the thing to press, in one line. */
export function targetText(t) {
  const ord = t?.ordinal == null ? '' : t.ordinal === -1 ? 'الأخير' : `رقم ${t.ordinal}`;
  return [t?.name || t?.roleWord || '', t?.name ? '' : ord].filter(Boolean).join(' ').trim();
}

/** Two steps are the same step (a live word list that changed its mind gives different ones). */
export const sameStep = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- the check at the door

const SITES = new Map([...APPS, ...MORE_SITES].filter((a) => a.kind === 'url').map((a) => [a.id, a.url]));
const APP_IDS = new Set(APPS.filter((a) => a.kind === 'app').map((a) => a.id));
const FOLDER_IDS = new Set(APPS.filter((a) => a.kind === 'folder').map((a) => a.id));
const text = (v, max) => (typeof v === 'string' && v.trim() && v.length <= max ? v : null);
const onTyped = (s) => (s.on === 'typed' ? { on: 'typed' } : {});
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** 5.18: what is done inside Word, PowerPoint or Excel itself, in one go. */
const OFFICE_DO = new Set(['table', 'replace', 'sum', 'average', 'sort', 'insert_row', 'insert_col', 'delete_row', 'delete_col', 'borders', 'merge', 'freeze', 'autofit', 'pdf', 'print', 'new_slide', 'duplicate_slide', 'delete_slide', 'spacing', 'page_break',
  // 5.18: what the quick plan does once it has seen what the document holds
  'select', 'after', 'move_slide', 'swap_slides', 'hide_slide', 'show_slide', 'no_effects', 'formula', 'color_if']);
const RANGE = /^[A-Z]{1,2}\d{1,6}(?::[A-Z]{1,2}\d{1,6})?$/;
/** A formula of the sheet itself: nothing that reaches out of it. */
export const FORMULA = (t) => typeof t === 'string' && t.length <= 200 && /^=[^|\n\r]+$/.test(t) && !/(?:WEBSERVICE|HYPERLINK|CALL|REGISTER|EXEC|FILTERXML|RTD|DDE|IMAGE|IMPORT\w*)\s*\(|\[|https?:|file:/i.test(t);
function cleanOffice(s) {
  if (!OFFICE_DO.has(s.do)) return null;
  const o = { op: 'office', do: s.do }; const col = typeof s.col === 'string' && /^[A-Z]{1,2}$/.test(s.col) ? s.col : null;
  if (s.do === 'table') { if (!int(s.rows, 1, 60) || !int(s.cols, 1, 20)) return null; return { ...o, rows: s.rows, cols: s.cols }; }
  if (s.do === 'replace') return text(s.find, 120) && typeof s.with === 'string' && s.with.length <= 120 && s.find.trim() !== s.with.trim() ? { ...o, find: s.find.trim(), with: s.with.trim() } : null;
  if (s.do === 'print') return int(s.n ?? 1, 1, 40) ? { ...o, n: s.n ?? 1 } : null;
  if (s.do === 'select' || s.do === 'after') return text(s.text, 120) ? { ...o, text: s.text.trim() } : null;
  if (s.do === 'move_slide' || s.do === 'swap_slides') return int(s.n, 1, 999) && int(s.to, 1, 999) && s.n !== s.to ? { ...o, n: s.n, to: s.to } : null;
  if (s.do === 'hide_slide' || s.do === 'show_slide') return { ...o, ...(int(s.n, 1, 999) ? { n: s.n } : {}) };
  if (s.do === 'formula') return typeof s.range === 'string' && RANGE.test(s.range) && FORMULA(s.text) ? { ...o, range: s.range, text: s.text } : null;
  if (s.do === 'color_if') { const rgb = hexOf(String(s.color || '')); return typeof s.range === 'string' && RANGE.test(s.range) && ['less', 'more', 'equal'].includes(s.when) && Number.isFinite(Number(s.n)) && rgb ? { ...o, range: s.range, when: s.when, n: Number(s.n), color: rgb } : null; }
  if (s.do === 'spacing') return Number(s.n) >= 1 && Number(s.n) <= 3 ? { ...o, n: Number(s.n) } : null;
  if (s.do === 'delete_row' || s.do === 'insert_row') return { ...o, ...(int(s.n, 1, 100000) ? { n: s.n } : {}) };
  const by = typeof s.by === 'string' && s.by.trim().length > 1 && s.by.length <= 40 && ['sort', 'delete_col', 'sum', 'average'].includes(s.do) ? s.by.trim() : null;
  if (s.do === 'merge' && s.range !== undefined) return /^[A-Z]{1,2}\d{1,6}:[A-Z]{1,2}\d{1,6}$/.test(s.range) ? { ...o, range: s.range } : null;
  return { ...o, ...(col ? { col } : by ? { by } : {}), ...(s.desc === true ? { desc: true } : {}) };
}

/**
 * A step as the main process will do it: only the known kinds, only their own fields, only values from
 * the fixed lists. Anything else → null (the page is never trusted with more than this).
 */
export function cleanStep(s) {
  if (!s || typeof s !== 'object') return null;
  const prog = () => (APP_IDS.has(s.app) ? { app: s.app } : text(s.name, 60) && !BLOCKED_PROGRAM.test(s.name) ? { name: s.name } : null);
  switch (s.op) {
    case 'open': return APP_IDS.has(s.app) ? { op: 'open', app: s.app } : null;
    case 'program': return text(s.name, 60) && !BLOCKED_PROGRAM.test(s.name) ? { op: 'program', name: s.name } : null;
    case 'url': return SITES.has(s.app) ? { op: 'url', app: s.app, url: SITES.get(s.app) } : null;
    case 'folder': return FOLDER_IDS.has(s.folder) || s.folder === 'usb' ? { op: 'folder', folder: s.folder } : null;
    case 'settings': return SETTINGS_PAGES[s.page] ? { op: 'settings', page: s.page } : null;
    case 'file': return text(s.query, 60) ? { op: 'file', query: s.query, ...(['pdf', 'word', 'powerpoint', 'excel', 'picture', 'video', 'folder'].includes(s.kind) ? { kind: s.kind } : {}) } : null;
    case 'focus': { const p = prog(); return p ? { op: 'focus', ...p } : null; }
    case 'window': if ((s.app || s.name) && !prog()) return null; return ['minimize', 'maximize', 'restore', 'close', 'left', 'right'].includes(s.do) ? { op: 'window', do: s.do, ...(prog() || {}) } : null;
    case 'close': return APP_IDS.has(s.app) || FOLDER_IDS.has(s.app) ? { op: 'close', app: s.app } : null;
    case 'press': {
      const t = s.target || {};
      const name = typeof t.name === 'string' ? t.name.slice(0, 80) : '';
      const ordinal = t.ordinal === -1 ? -1 : int(t.ordinal, 1, 99);
      const roles = Array.isArray(t.roles) ? t.roles.filter((r) => typeof r === 'string' && /^[A-Za-z]{2,20}$/.test(r)).slice(0, 8) : null;
      if (!name.trim() && ordinal === null) return null;
      return { op: 'press', target: { roles, roleWord: String(t.roleWord || '').slice(0, 20), name, ordinal }, ...(s.button === 'right' ? { button: 'right' } : {}), ...(s.clicks === 2 ? { clicks: 2 } : {}), ...(s.soft === true ? { soft: true } : {}) };
    }
    case 'type': return text(s.text, 2000) ? { op: 'type', text: s.text, ...(text(s.field, 40) ? { field: s.field } : {}), ...(s.color && colourValue(s.color) ? { color: colourValue(s.color) } : {}) } : null;
    case 'key': return Object.hasOwn(KEYS, s.key) ? { op: 'key', key: s.key } : null;
    case 'combo': return typeof s.keys === 'string' && /^[a-z0-9]+(?:\+[a-z0-9]+){0,3}$/.test(s.keys) && !blockedKeys(s.keys) ? { op: 'combo', keys: s.keys, times: int(s.times, 1, 20) || 1 } : null;
    case 'scroll': return ['up', 'down'].includes(s.dir) ? { op: 'scroll', dir: s.dir, amount: int(s.amount, 1, 30) || 5 } : null;
    case 'search': return text(s.query, 300) && ['google', 'youtube', 'images'].includes(s.engine) ? { op: 'search', engine: s.engine, query: s.query } : null;
    case 'find': return text(s.text, 100) ? { op: 'find', text: s.text } : null;
    case 'format': if (s.fmt === 'font') return typeof s.value === 'string' && FONT_NAME.test(s.value) ? { op: 'format', fmt: 'font', value: s.value, ...onTyped(s) } : null;
      if (s.fmt === 'fill') return colourValue(s.value) ? { op: 'format', fmt: 'fill', value: colourValue(s.value) } : null;
      return ['bold', 'italic', 'underline', 'center', 'right', 'left', 'grow', 'shrink', 'heading', 'bullets', 'numbers', 'highlight'].includes(s.fmt) ? { op: 'format', fmt: s.fmt, ...onTyped(s) } : s.fmt === 'color' && colourValue(s.value) ? { op: 'format', fmt: 'color', value: colourValue(s.value), ...onTyped(s) } : s.fmt === 'size' && int(s.value, 6, 120) ? { op: 'format', fmt: 'size', value: s.value, ...onTyped(s) } : null;
    case 'slide': return int(s.n, 1, 999) ? { op: 'slide', n: s.n } : null;
    // 5.18: a page of a PDF or a Word file, a place in Excel, the PC's own dials, his newest file, an empty folder
    case 'page': return int(s.n, 1, 5000) ? { op: 'page', n: s.n } : null;
    case 'cell': return typeof s.ref === 'string' && /^(?:[A-Z]{1,3}[1-9]\d{0,6}(?::[A-Z]{1,3}[1-9]\d{0,6})?|[A-Z]{1,3}:[A-Z]{1,3}|[1-9]\d{0,6}:[1-9]\d{0,6})$/.test(s.ref) ? { op: 'cell', ref: s.ref } : null;
    case 'pc': {
      const v = s.value;
      if (s.what === 'volume') return int(v, 0, 100) !== null ? { op: 'pc', what: 'volume', value: v } : null;
      if (s.what === 'brightness') return ['up', 'down'].includes(v) || int(v, 0, 100) !== null ? { op: 'pc', what: 'brightness', value: v } : null;
      if (s.what === 'lock') return { op: 'pc', what: 'lock', value: 'now' };
      return (s.what === 'screens' && ['duplicate', 'extend', 'pc', 'projector'].includes(v)) || (s.what === 'language' && ['ar', 'en'].includes(v)) ? { op: 'pc', what: s.what, value: v } : null;
    }
    case 'office': return cleanOffice(s);
    // 5.18: the first thing a search found; a file of his copied, moved or given another name
    case 'first': return { op: 'first', ...(Number.isInteger(s.n) && s.n > 1 && s.n <= 10 ? { n: s.n } : {}), ...(text(s.query, 300) ? { query: s.query } : {}), ...(['google', 'youtube'].includes(s.engine) ? { engine: s.engine } : {}) };
    case 'filedo': {
      const kinds = ['pdf', 'word', 'powerpoint', 'excel', 'picture', 'video', 'folder']; const which = s.this === true ? { this: true } : text(s.query, 60) ? { query: s.query, ...(kinds.includes(s.kind) ? { kind: s.kind } : {}) } : null;
      const good = (x) => { const n = (text(x, 80) || '').trim(); return n && !/[\\/:*?"<>|]|^\.|\.$/.test(n) ? n : null; };
      if (!which) return null;
      if (s.do === 'rename') return good(s.name) ? { op: 'filedo', do: 'rename', ...which, name: good(s.name) } : null;
      const to = s.to?.usb === true ? { usb: true } : FOLDER_IDS.has(s.to?.folder) ? { folder: s.to.folder } : good(s.to?.name) ? { name: good(s.to.name) } : null;
      return ['move', 'copy'].includes(s.do) && to ? { op: 'filedo', do: s.do, ...which, to } : null;
    }
    case 'newest': return FOLDER_IDS.has(s.folder || 'downloads') ? { op: 'newest', folder: s.folder || 'downloads', ...(['pdf', 'word', 'powerpoint', 'excel', 'picture', 'video'].includes(s.kind) ? { kind: s.kind } : {}) } : null;
    case 'mkdir': { const name = (text(s.name, 80) || '').trim(); return name && !/[\\/:*?"<>|]|^\.|\.$/.test(name) && FOLDER_IDS.has(s.folder || 'desktop') ? { op: 'mkdir', name, folder: s.folder || 'desktop' } : null; }
    case 'shot': return { op: 'shot' };
    case 'dialog': return { op: 'dialog' }; // only looks: is a dialog in front?
    case 'back': return { op: 'back', ...(s.page === true ? { page: true } : {}) };
    case 'ink': return cleanInk(s);
    case 'wait': return { op: 'wait', ms: Math.max(100, Math.min(60000, Math.round(Number(s.ms) || 1000))) };
    default: return null;
  }
}

// ---------------------------------------------------------------- the mind's steps (its «fly» tool)

export const FLY_DO = Object.freeze(['open', 'go', 'folder', 'settings', 'file', 'site', 'search', 'press', 'right_click', 'double_click', 'type', 'keys', 'find', 'window', 'scroll', 'format', 'slide', 'back', 'wait', 'page', 'cell', 'volume', 'brightness', 'screens', 'keyboard', 'newest_file', 'new_folder', 'first_result', 'move_file', 'copy_file', 'rename_file', 'lock']);

/**
 * A step the mind asked for → the pilot's step, or null when it is not one.
 * @param {{do: string, what?: string, text?: string}} a
 */
export function flyStep(a) {
  const what = String(a?.what || '').trim(); const words = String(a?.text || '');
  const n = normalize(what); const place = findPlace(n);
  switch (a?.do) {
    case 'open': return place ? cleanStep(place) : cleanStep({ op: 'program', name: what });
    case 'go': return cleanStep(place ? focusOf(place) : { op: 'focus', name: what });
    case 'folder': return /^(?:usb|(?:ال)?فلاشه?)$/i.test(what) ? { op: 'folder', folder: 'usb' } : place?.op === 'folder' ? cleanStep(place) : null;
    case 'settings': return cleanStep({ op: 'settings', page: SETTINGS_PAGES[what] ? what : PAGES.get(n) || PAGES.get(bare(n)) });
    case 'file': return cleanStep({ op: 'file', query: what });
    case 'site': { try { const u = new URL(words || what); return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password ? { op: 'web', url: u.href } : null; } catch { return null; } }
    case 'search': return cleanStep({ op: 'search', engine: /you|يوت/i.test(what) ? 'youtube' : /imag|صور/i.test(what) ? 'images' : 'google', query: words });
    case 'press': case 'right_click': case 'double_click': {
      // the names on the screen are often English or whole phrases: the words themselves are looked for too
      const t = parseTarget(what) || (what ? { roles: null, roleWord: '', name: what, ordinal: null } : null);
      return t ? cleanStep({ op: 'press', target: t, ...(a.do === 'right_click' ? { button: 'right' } : a.do === 'double_click' ? { clicks: 2 } : {}) }) : null;
    }
    case 'type': return cleanStep({ op: 'type', text: words, ...(what ? { field: what } : {}) });
    case 'keys': return cleanStep({ op: 'combo', keys: what.toLowerCase().replace(/\s+/g, ''), times: Math.max(1, Math.min(20, Number(a.times) || 1)) });
    case 'find': return cleanStep({ op: 'find', text: words || what });
    case 'window': { const p = words ? windowed(findPlace(normalize(words))) : null; return !words || isProgram(p) ? cleanStep({ op: 'window', do: what, ...(p ? whose(p) : {}) }) : null; }
    case 'scroll': return cleanStep({ op: 'scroll', dir: what === 'up' ? 'up' : 'down', amount: Number(words) || 7 });
    case 'format': { if (/^(?:font|fill)$/.test(what) || (words && /^(?:font|fill) /.test(what))) return cleanStep({ op: 'format', fmt: what.split(' ')[0], value: words || what.split(' ').slice(1).join(' ') }); const size = /^\d{1,3}$/.test(what); const c = size ? null : colourValue(what); return cleanStep(c ? { op: 'format', fmt: 'color', value: c } : size ? { op: 'format', fmt: 'size', value: Number(what) } : { op: 'format', fmt: what }); }
    case 'slide': return cleanStep({ op: 'slide', n: Number(what) });
    case 'back': return { op: 'back' };
    case 'page': return cleanStep({ op: 'page', n: Number(what) });
    case 'cell': return cleanStep({ op: 'cell', ref: what.toUpperCase().replace(/\s+/g, '').replace(/^([A-Z]{1,3})$/, '$1:$1').replace(/^(\d{1,7})$/, '$1:$1') });
    case 'volume': return cleanStep({ op: 'pc', what: 'volume', value: Number(what) });
    case 'brightness': return cleanStep({ op: 'pc', what: 'brightness', value: /^\d+$/.test(what) ? Number(what) : what });
    case 'screens': return cleanStep({ op: 'pc', what: 'screens', value: what });
    case 'keyboard': return cleanStep({ op: 'pc', what: 'language', value: what });
    case 'newest_file': return cleanStep({ op: 'newest', folder: place?.op === 'folder' ? place.folder : 'downloads', ...(words ? { kind: words } : {}) });
    case 'new_folder': return cleanStep({ op: 'mkdir', name: words || what, folder: words && place?.op === 'folder' ? place.folder : 'desktop' });
    case 'first_result': return cleanStep({ op: 'first', n: Number(a.n) || 1, ...(words ? { query: words } : {}), ...(/you|يوت/i.test(what) ? { engine: 'youtube' } : /goo|قوق|جوج/i.test(what) ? { engine: 'google' } : {}) });
    // what: part of the file's name («» = the one picked in the folder window); text: where to, or its new name
    case 'move_file': case 'copy_file': { const f = findPlace(normalize(words)); return cleanStep({ op: 'filedo', do: a.do === 'copy_file' ? 'copy' : 'move', ...(what ? { query: what } : { this: true }), to: /^(?:usb|فلاش|الفلاش)$/i.test(words.trim()) ? { usb: true } : f?.op === 'folder' ? { folder: f.folder } : { name: words } }); }
    case 'rename_file': return cleanStep({ op: 'filedo', do: 'rename', ...(what ? { query: what } : { this: true }), name: words });
    case 'lock': return { op: 'pc', what: 'lock', value: 'now' };
    case 'wait': return Number(what) > 60 ? null : cleanStep({ op: 'wait', ms: (Number(what) || 1) * 1000 }); // (five minutes are not cut to one: the full mind has reminders)
    default: return null;
  }
}
export { headOf as _headOf };
