// 5.4 «اضغط على زر حفظ» / «افتح الملف الثاني» / «اختار التبويب الأخير»: the spoken target is found
// in the window's own list of buttons, boxes and items (UI Automation, read like a screen reader),
// here on the PC, without asking a mind. Only one clear match is pressed; two close ones, nothing
// found, or a button that can't be taken back go to Claude (or the teacher) instead.
// Ordinals follow the window's own order, never left-to-right: Arabic Explorer and Office are mirrored.
// Idea from Freefall's target matcher `match_ax` (github.com/walidboulanouar/freefall, MIT License,
// Copyright (c) 2026 Freefall contributors); written again here for Khalfoun. Pure code.

import { normalize } from './arabic.js';
import { stripInvisible } from './target-risk.js';

/**
 * «index\ttype\tname\tx,y,w,h\tflags[\tdialog]» lines from the hands process.
 * flags: d = disabled, v = can be filled, on/off = a check box, p = a password box.
 * dialog: the text of the dialog a button sits in, when it sits in one.
 */
export function parseUiLines(data) {
  return String(data || '').split('\n').map((l) => l.split('\t')).filter((f) => f.length >= 4 && /^\d+$/.test(f[0]))
    .map(([id, type, name, rect, flags = '', dialog = '']) => {
      const el = { id: Number(id), type, name: String(name || ''), rect, flags: String(flags).trim() };
      const d = String(dialog || '').trim();
      if (d) el.dialog = d;
      return el;
    });
}

/** 5.11: the number of the list (the «G\t<n>» line the hands process puts first), or null. */
export function listGen(data) {
  const m = String(data || '').match(/^G\t(\d{1,9})$/m);
  return m ? Number(m[1]) : null;
}

// role words → UI Automation types
const ROLES = [
  [/^(?:ال)?(?:زر|زرار|ازرار|بوتون|button)$/, ['Button', 'SplitButton']],
  [/^(?:ال)?(?:خانه|مربع|حقل|خانة النص|صندوق)$/, ['Edit', 'ComboBox', 'Document']],
  [/^(?:ال)?(?:خيار|اختيار)$/, ['CheckBox', 'RadioButton', 'ListItem', 'MenuItem', 'ComboBox']],
  [/^(?:ال)?(?:تبويب|تاب|تبويبه|علامه التبويب)$/, ['TabItem']],
  [/^(?:ال)?(?:قايمه|قائمه|منيو)$/, ['MenuItem', 'MenuBar', 'ComboBox']],
  [/^(?:ال)?(?:رابط|لينك)$/, ['Hyperlink']],
  [/^(?:ال)?(?:ملف|مجلد|فايل|فولدر)$/, ['ListItem', 'DataItem', 'TreeItem']],
  [/^(?:ال)?(?:ايقونه|ايكون)$/, ['ListItem', 'Button']],
  [/^(?:ال)?(?:مربع الاختيار|صح)$/, ['CheckBox']],
  [/^(?:ال)?(?:عنصر|شي)$/, null],
];
const ORD = { اول: 1, الاول: 1, الاولي: 1, اولي: 1, ثاني: 2, الثاني: 2, الثانيه: 2, ثانيه: 2, ثالث: 3, الثالث: 3, الثالثه: 3, ثالثه: 3, رابع: 4, الرابع: 4, الرابعه: 4, خامس: 5, الخامس: 5, الخامسه: 5, سادس: 6, السادس: 6, سابع: 7, السابع: 7, ثامن: 8, الثامن: 8, تاسع: 9, التاسع: 9, عاشر: 10, العاشر: 10 };
const LAST = /^(?:ال)?(?:اخير|اخيره)$/;

// a few names Windows shows in English on an Arabic teacher's PC
const ALIASES = [
  ['حفظ', 'save'], ['حفظ باسم', 'save as'], ['فتح', 'open'], ['موافق', 'ok'], ['نعم', 'yes'], ['لا', 'no'], ['الغاء', 'cancel'],
  ['طباعه', 'print'], ['اغلاق', 'close'], ['التالي', 'next'], ['السابق', 'back'], ['انهاء', 'finish'], ['تطبيق', 'apply'],
  ['بحث', 'search'], ['ادراج', 'insert'], ['الصفحه الرييسيه', 'home'], ['ملف', 'file'], ['تصميم', 'design'], ['عرض', 'view'],
  ['تشغيل', 'play'], ['تخطي', 'skip'], ['تخطي الاعلان', 'skip ad'], ['ملء الشاشه', 'full screen'], ['ملء الشاشه', 'fullscreen'], ['تسجيل الدخول', 'sign in'], ['تسجيل الدخول', 'log in'], ['دخول', 'login'], ['انضمام', 'join'], ['تنزيل', 'download'], ['رفع', 'upload'], ['تعديل', 'edit'], ['المزيد', 'more'], ['خيارات', 'options'], ['اعدادات', 'settings'], ['تخطيط', 'layout'], ['مراجعه', 'review'], ['مراجع', 'references'], ['رسم', 'draw'], ['انتقالات', 'transitions'], ['حركات', 'animations'], ['عرض الشرايح', 'slide show'], ['صيغ', 'formulas'], ['بيانات', 'data'], ['جدول', 'table'], ['صوره', 'pictures'], ['اشكال', 'shapes'], ['رموز', 'symbol'], ['معادله', 'equation'], ['جديد', 'new'], ['مستند فارغ', 'blank document'], ['عرض تقديمي فارغ', 'blank presentation'], ['مصنف فارغ', 'blank workbook'], ['اعاده تسميه', 'rename'], ['فرز', 'sort'], ['قايمه', 'menu'], ['متابعه', 'continue'], ['قبول', 'accept'], ['رفض', 'decline'], ['لا تحفظ', "don't save"], ['عدم الحفظ', "don't save"], ['تكبير', 'maximize'], ['كتم', 'mute'], ['كتم الصوت', 'mute'], ['ايقاف', 'stop'], ['مشاركه', 'share'], ['نسخ', 'copy'], ['لصق', 'paste'], ['قص', 'cut'], ['تحديث', 'refresh'],
];

const VERB = /^(?:اضغط|اضغطي|ضغط|دوس|دس|اكبس|انقر|كليك|كلك|اختار|اختر|اختاري|افتح|افتحي)$/;
const OPENISH = /^(?:افتح|افتحي)$/;
const FILLER = new Set(['علي', 'ع', 'في', 'لي', 'لنا', 'زر', 'اللي', 'اسمه', 'مكتوب', 'عليه', 'رقم', 'يا', 'خلفون', 'خلفان', 'الحين', 'لو', 'سمحت', 'بليز']);
// keys are the key command's (intents.js), never a button name
const KEY_WORDS = /^(?:انتر|انترر|enter|مسافه|سبيس|space|كنترول|ctrl|كنترل|اسكيب|esc|escape|تاب|tab|شفت|shift|التر|alt|ديليت|delete|باك ?سبيس|backspace|f\d{1,2}|ويندوز|win|اسهم|سهم)$/;

const bare = (w) => w.replace(/^ال(?=..)/, '');

/**
 * The spoken target in a sentence, or null when the sentence is not «press/open/choose X».
 * @returns {null | {verb: 'press'|'open'|'choose', roles: string[]|null, roleWord: string, name: string, ordinal: number|null}}
 */
export function parsePressCommand(text) {
  // one command only: «افتح ملف الدرس، وروح الصفحة الخامسة» is a plan for the mind
  if (/[،,؛;]|\s(?:ثم|وبعدين|وبعدها)\s/.test(String(text || ''))) return null;
  let w = normalize(stripInvisible(text)).split(' ').filter(Boolean);
  while (w.length && /^(?:يا|خلفون|خلفان)$/.test(w[0])) w = w.slice(1);
  if (w.length < 2 || w.length > 9 || !VERB.test(w[0])) return null;
  const verb = /^(?:اختار|اختر|اختاري)$/.test(w[0]) ? 'choose' : OPENISH.test(w[0]) ? 'open' : 'press';
  const rest = w.slice(1);
  const target = parseTarget(rest.join(' '));
  if (!target) return null;
  // «افتح الوورد» / «افتح ملف الكسور» are the programs' and files' own commands: only «افتح الملف الثاني»
  // (a role word and an ordinal) is a place in the window
  if (verb === 'open' && !(target.roles && target.ordinal != null)) return null;
  // «اختار طالب» / «اختار لون أحمر» are the class's own commands: «اختار» needs a role word («اختار التبويب الثاني»)
  if (verb === 'choose' && !target.roleWord) return null;
  if (verb === 'press' && target.name && rest.length <= 3 && rest.some((x) => KEY_WORDS.test(x))) return null;
  return { verb, ...target };
}

/**
 * «زر حفظ», «الملف الثاني», «ثاني تبويب», «موافق»: what to look for in the window.
 * @returns {null | {roles: string[]|null, roleWord: string, name: string, ordinal: number|null}}
 */
export function parseTarget(text) {
  const w = normalize(stripInvisible(text)).split(' ').filter(Boolean).map((x) => x.replace(/^(?:و|ف)?(?:ب|ل)(?=ال..)/, ''));
  let roles = null; let roleWord = ''; let ordinal = null; let roleAt = -9; let ordAt = -9;
  const words = [];
  for (let i = 0; i < w.length; i += 1) {
    const x = w[i];
    const role = !roleWord ? ROLES.find(([re]) => re.test(x)) : null;
    if (role) { roleWord = x; roles = role[1]; roleAt = i; continue; }
    // 5.13: «مجلد الصف العاشر», «الدرس الثاني»: the ordinal is part of the name itself
    if (ORD[x] != null && /^(?:ال)?(?:صف|وحده|فصل|درس|جزء|باب|اسبوع)$/.test(w[i - 1] || '')) { words.push(x); continue; }
    if (ORD[x] != null && ordinal == null) { ordinal = ORD[x]; ordAt = i; continue; }
    if (LAST.test(x) && ordinal == null) { ordinal = -1; ordAt = i; continue; }
    if (x === 'اخر' && ordinal == null) { ordinal = -1; ordAt = i; continue; }
    if (/^\d{1,2}$/.test(x) && ordinal == null && (w[i - 1] === 'رقم' || roleWord)) { ordinal = Number(x); ordAt = i; continue; }
    if (FILLER.has(x)) continue;
    words.push(x);
  }
  // «الملف الثاني» / «ثاني ملف» / «الملف رقم ٣»: the ordinal sits next to its role word
  // («ملف درجات الشهر الأول»: far after it, it belongs to the name)
  if (ordinal != null && roleWord && ordAt - roleAt > 2 && ordAt === w.length - 1 && words.length >= 2) { words.push(w[ordAt]); ordinal = null; } else if (ordinal != null && roleWord && Math.abs(ordAt - roleAt) > 2) return null;
  const name = words.join(' ').trim();
  if (!name && ordinal == null) return null;
  if (!name && !roleWord) return null; // «اختار الثاني»: the second of what?
  if (name.length > 60) return null;
  return { roles, roleWord, name, ordinal };
}

function variants(s) {
  const n = normalize(stripInvisible(s));
  const out = new Set([n, n.split(' ').map(bare).join(' ')]);
  for (const [ar, en] of ALIASES) {
    if (n === ar || bare(n) === ar) out.add(en);
    if (n === en) out.add(ar);
  }
  return [...out].filter(Boolean);
}

/** How well a spoken name fits an element's name, 0 to 100. */
export function nameScore(spoken, label) {
  const a = variants(spoken); const b = variants(String(label || '').replace(/\s*\(.*?\)\s*$/, '').replace(/[.…]+$/, ''));
  let best = 0;
  for (const x of a) {
    for (const y of b) {
      if (!x || !y) continue;
      if (x === y) return 100;
      const xs = x.split(' '); const ys = y.split(' ');
      if (ys.join(' ').startsWith(`${x} `) || (x.length >= 3 && y.startsWith(x))) best = Math.max(best, 75);
      else if (ys.includes(x) || ` ${y} `.includes(` ${x} `)) best = Math.max(best, 65);
      else if (y.length >= 3 && x.startsWith(y) && y.length / x.length >= 0.6) best = Math.max(best, 60);
      const shared = xs.filter((t) => t.length >= 2 && ys.includes(t)).length;
      if (shared) best = Math.max(best, Math.round((shared / Math.max(xs.length, ys.length)) * 55));
    }
  }
  return best;
}

const GOOD = 58;

/**
 * The element the teacher means, from a ui list (parseUiLines).
 * @param {{roles: string[]|null, name: string, ordinal: number|null}} want
 * @param {Array<{id: number, type: string, name: string, flags: string, dialog?: string}>} elements
 * @returns {null | {el: object, why: string} | {ambiguous: object[]}}
 */
export function resolveTarget(want, elements) {
  if (!want) return null;
  let pool = (elements || []).filter((e) => !/(^|\s)d(\s|$)/.test(e.flags || ''));
  if (want.roles) pool = pool.filter((e) => want.roles.includes(e.type));
  if (!pool.length) return null;
  if (want.name) {
    const scored = pool.map((e) => ({ e, s: nameScore(want.name, e.name) + (e.dialog ? 8 : 0) })).filter((x) => x.s >= GOOD);
    if (!scored.length) return null;
    if (want.ordinal != null) {
      const k = want.ordinal === -1 ? scored.length - 1 : want.ordinal - 1;
      return scored[k] ? { el: scored[k].e, why: 'order' } : null;
    }
    const sorted = [...scored].sort((x, y) => y.s - x.s || x.e.id - y.e.id);
    const [a, b] = sorted;
    if (b && a.s - b.s < 6) return { ambiguous: sorted.filter((x) => a.s - x.s < 6).slice(0, 4).map((x) => x.e) };
    return { el: a.e, why: a.s >= 100 ? 'name' : 'close_name' };
  }
  if (want.ordinal == null) return null;
  const k = want.ordinal === -1 ? pool.length - 1 : want.ordinal - 1;
  return pool[k] ? { el: pool[k], why: 'order' } : null;
}

/** How the element is used: a box is focused, anything else pressed. */
export function opFor(el) {
  return ['Edit', 'Document'].includes(el?.type) ? 'focus' : 'invoke';
}
