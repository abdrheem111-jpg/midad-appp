// 5.11 «الطيّار»: the teacher's whole order for the computer, understood here at once.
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
import { COLORS } from './office-plan.js';
import { parseTarget } from './ui-resolve.js';
import { isFast } from './fast-layer.js';
import { BLOCKED_PROGRAM, blockedKeys } from './shell-guard.js';

/** The most steps one order may have. */
export const MAX_STEPS = 10;

const bare = (w) => w.replace(/^ال(?=..)/, '');
const set = (s) => new Set(s.split(' '));

// ---------------------------------------------------------------- the words

const OPEN = set('افتح افتحي افتحلي افتحه فتح شغل شغلي شغللي طلع هات');
const GO = set('روح ارجع رجعني ودني وديني انتقل حول اذهب خذني');
const BRING = set('جيب جيبلي هات');
const CLOSE = set('سكر سكري سكرلي اقفل قفل اغلق بند صك');
const PRESS = set('اضغط اضغطي ضغط دوس دس اكبس انقر كليك كلك دبل');
const CHOOSE = set('اختار اختر اختاري');
const TYPE = set('اكتب اكتبي اكتبلي');
const SEARCH = set('ابحث ابحثي ابحثلي دور دوري دورلي سيرش سرتش');
const SHRINK = set('صغر نزل خفي');
const GROW = set('كبر');
const PUT = set('حط خل خلي حرك وده');
const SCROLL = set('انزل نزل اطلع اصعد');
const MEDIA_ON = set('شغل كمل');
const MEDIA_OFF = set('وقف اوقف');
const WAIT = set('انتظر استنى استني اصبر');
const COPY = set('انسخ انسخي قص الصق الصقه الصقها لصق احفظ احفظه احفظها اطبع اطبعه حدد ظلل تراجع حدث وسط لون خذ صور ارفع وطي اكتم زيد قلل علي بدل غير رجع مرر انسخه انسخها قصها قصه ابدا');
/** Orders only the mind can do: they end the part before them, and the sentence goes on to it from there. */
const FOR_THE_MIND = set('سو سوي سويلي جهز جهزلي اشرح ترجم لخص احسب حل ارسم اقرا علمني وريني قول قولي حضر اعمل صمم رتب ضيف اضف عدل صلح ارسل شوف');

/** Every word an order can start with (after «و», «ثم», a comma…). */
const VERBS = new Set([OPEN, GO, BRING, CLOSE, PRESS, CHOOSE, TYPE, SEARCH, SHRINK, GROW, PUT, SCROLL, MEDIA_ON, MEDIA_OFF, WAIT, COPY].flatMap((s) => [...s]));
/** Words that only join two orders. */
const THEN = set('ثم وبعدين بعدين وبعدها بعدها وعقب عقب وعقبها عقبها وبعد وثم');
/** «افتح الوورد، لا البوربوينت»: what he said before is taken back. */
const REPLACE = set('لا اقصد قصدي بالاصح');

const LEAD = set('يا خلفون خلفان طيب زين اوكي اوك ممكن بليز الحين يلا يالله تمام خلنا لو سمحت من فضلك بسرعه');
const TAIL = set('الحين بسرعه بليز خلفون يا سمحت لو فضلك من اوكي');

// words that mean he is not giving Khalfoun an order for the computer
const NOT_AN_ORDER = /(?:^|\s)(?:كيف|ليش|ليه|لماذا|هل|متي|وين|ما|مب|مو|لا|لين|اذا)(?:\s|$)/;
const TO_THE_CLASS = /(?:^|\s)(?:يا\s+(?!خلف)\S+|دفتر\S*|دفاتر\S*|كتابك\S*|كتابكم|ورقتك|اوراقكم|السبوره|اللوح)(?:\s|$)/;
const SECRET = /(?:كلمه|كلمة)\s*(?:ال)?(?:سر|مرور)|باسوورد|باسورد|الرقم السري|رمز التحقق|password/;

// ---------------------------------------------------------------- the names

const NAMES = new Map();
for (const a of APPS) for (const n of a.names) { NAMES.set(n, a); NAMES.set(bare(n), a); }
const PROGRAMS = new Map();
for (const [ar, en] of KNOWN_APP_WORDS) for (const n of ar) { PROGRAMS.set(n, en); PROGRAMS.set(bare(n), en); }
const OFFICE = new Set(['word', 'excel', 'powerpoint']);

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
});
const PAGES = new Map();
for (const [id, names] of Object.entries(SETTINGS_PAGES)) for (const n of names) { PAGES.set(normalize(n), id); PAGES.set(bare(normalize(n)), id); }

/** A program, site or folder he named, or null. */
export function findPlace(name) {
  const n = String(name || '').replace(/^(?:برنامج|تطبيق|موقع)\s+/, '').trim();
  if (!n) return null;
  const a = NAMES.get(n) || NAMES.get(bare(n));
  if (a) return a.kind === 'url' ? { op: 'url', app: a.id, url: a.url } : a.kind === 'folder' ? { op: 'folder', folder: a.id } : { op: 'open', app: a.id };
  const p = PROGRAMS.get(n) || PROGRAMS.get(bare(n));
  if (p) return BLOCKED_PROGRAM.test(p) || BLOCKED_PROGRAM.test(n) ? null : { op: 'program', name: p };
  // a program typed or heard in English («GeoGebra», «Canva»)
  if (/^[a-z][a-z0-9 .+-]{2,30}$/.test(n) && !BLOCKED_PROGRAM.test(n)) return { op: 'program', name: n };
  return null;
}

const KEY_NAMES = {
  انتر: 'enter', انتير: 'enter', enter: 'enter', مسافه: 'space', سبيس: 'space', اسكيب: 'esc', esc: 'esc', تاب: 'tab', tab: 'tab',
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
const sideOf = (w) => SIDE[w] || SIDE[bare(w)] || SIDE[bare(w.replace(/^(?:علي|ع)/, ''))] || null;
const THIS_WINDOW = /^(?:هالنافذه|(?:هذي |هذه )?النافذه|(?:هذا )?البرنامج|نافذه|الصفحه هذي)$/;
const strip = (w, words) => { let i = 0; while (i < w.length && words.has(w[i])) i += 1; return w.slice(i); };
const FOR_ME = set('لي لنا لهم');
const TO = set('علي ع الي لل ل في');
const toName = (w) => w.map((x, i) => (i === 0 ? x.replace(/^لل(?=..)/, 'ال').replace(/^ل(?=[^ا].{2,})/, '').replace(/^ل(?=ال)/, '') : x));

/** Where a program is in the order: «في الوورد», «بالوورد». */
function placeAtEnd(w) {
  for (const n of [1, 2]) {
    if (w.length <= n) continue;
    const at = w.length - n;
    let name = w.slice(at).join(' '); let cut = at;
    if (/^(?:بال|في)$/.test(w[at - 1] || '')) cut = at - 1;
    else if (/^بال/.test(name)) name = name.slice(1);
    else continue;
    const p = findPlace(name);
    if (p && (p.op === 'open' || p.op === 'program')) return { place: p, words: cut };
  }
  return null;
}

const FORMAT_WORDS = [
  [/^(?:ال)?(?:عريض|غامق|بولد)$/, 'bold'], [/^(?:ال)?مايل$/, 'italic'],
];

/**
 * One part of an order → its steps, or null when it is not understood for sure.
 * @param {string[]} w its normalized words  @param {string[]} raw the same words as said
 * @param {{prev: object|null, ctx: object}} env prev: the step before it
 */
function parseClause(w, raw, env) {
  while (w.length && TAIL.has(w[w.length - 1])) { w = w.slice(0, -1); raw = raw.slice(0, -1); }
  if (!w.length) return null;
  const { prev, ctx } = env;
  const v = w[0]; const said = w.join(' ');
  let r = strip(w.slice(1), FOR_ME); const rawRest = raw.slice(raw.length - r.length);
  const rest = r.join(' ');
  if (SECRET.test(said)) return null;

  // ---- a key or a shortcut he calls by name («احفظ», «انسخ», «الشريحة الجاية»)
  if (/^كبر (?:هذي |هذه )?(?:ال|ه)?نافذه$|^كبر هالنافذه$/.test(said)) return [{ op: 'window', do: 'maximize' }];
  const key = keyFor(said) || keyFor(said.replace(/ (?:هذا|هذي|الملف|المستند|الكلام|النص)$/, ''));
  if (key) return [{ op: 'key', key }];
  if (/^اطبع(?:ه|ها)? ?(?:الصفحه|الورقه|المستند)?$/.test(said)) return [{ op: 'key', key: 'print' }];

  // ---- «الصقه في الوورد»: go there, then paste
  if (/^(?:الصق|الصقه|الصقها|لصق)$/.test(v) && r.length) {
    const p = placeAtEnd(w);
    return p && p.words === 1 ? [{ ...focusOf(p.place) }, { op: 'key', key: 'paste' }] : null;
  }

  // ---- typing
  if (TYPE.has(v)) {
    if (!r.length) return null;
    if (TO_THE_CLASS.test(` ${rest} `)) return null;
    // in a class session, «اكتب …» alone may be for a pupil: only his name, or a step before it, makes it Khalfoun's
    if (!ctx.named && !prev && !ctx.recent) return null;
    // «اكتب في خانة البحث مثلث»
    const f = /^(?:في|ب) ?(?:خانه|مربع|حقل) (\S+) (.+)$/.exec(rest);
    if (f) { const skip = r.length - f[2].split(' ').length; return [{ op: 'type', field: f[1], text: rawRest.slice(skip).join(' ') }]; }
    if (/^(?:في|هنا|هني)(?:\s|$)/.test(rest) || /^(?:الجواب|الحل|الشرح|الملخص|الاسيله|الاسئله|هذا|هذي|اللي)(?:\s|$)/.test(rest)) return null; // what to write is the mind's to find
    const p = placeAtEnd(w);
    if (p && p.words > 1) return [focusOf(p.place), { op: 'type', text: raw.slice(raw.length - w.length).slice(w.length - r.length, p.words).join(' '), app: p.place.app || null }];
    return [{ op: 'type', text: rawRest.join(' ').replace(/[،,]$/, '') }];
  }

  // ---- pressing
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
  const se = searchStep(v, r, rawRest, prev);
  if (se !== undefined) return se;

  // ---- windows
  if ((SHRINK.has(v) || CLOSE.has(v)) && /^(?:كل|جميع) (?:النوافذ|البرامج)$/.test(rest)) return SHRINK.has(v) ? [{ op: 'key', key: 'show_desktop' }] : null;
  if (GROW.has(v) || SHRINK.has(v)) {
    const act = GROW.has(v) ? 'maximize' : 'minimize';
    if (THIS_WINDOW.test(rest)) return [{ op: 'window', do: act }];
    const p = findPlace(rest);
    if (p?.op === 'open' || p?.op === 'program') return [{ op: 'window', do: act, ...whose(p) }];
  }
  if (/^(?:رجع|ارجع) (?:ال|ه)?نافذه$|^رجع النافذه (?:مثل ما كانت|طبيعيه)$/.test(said)) return [{ op: 'window', do: 'restore' }];
  if (/^(?:بدل|غير) (?:بين )?(?:النوافذ|البرامج)$/.test(said)) return [{ op: 'key', key: 'switch_window' }];
  if (PUT.has(v) && r.length >= 2) {
    const side = sideOf(r[r.length - 1]);
    if (side) {
      let what = r.slice(0, -1); if (/^(?:علي|ع|جهه)$/.test(what[what.length - 1])) what = what.slice(0, -1);
      const one = (words, s) => { const n = words.join(' '); if (THIS_WINDOW.test(n)) return { op: 'window', do: s }; const p = findPlace(n); return p?.op === 'open' || p?.op === 'program' ? { op: 'window', do: s, ...whose(p) } : null; };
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
    const p = findPlace(rest);
    if (p?.op === 'open') return [{ op: 'close', app: p.app }];
    if (p?.op === 'program') return [{ op: 'window', do: 'close', ...whose(p) }];
    if (p?.op === 'folder') return [{ op: 'close', app: p.folder }];
    return null;
  }

  // ---- the page: up, down, the start, the end, back
  if (GO.has(v)) {
    if (/^(?:ل|ال[يى] )?(?:اول|بدايه) (?:الصفحه|الملف|المستند)$/.test(rest)) return [{ op: 'key', key: 'top' }];
    if (/^(?:ل|ال[يى] )?(?:اخر|نهايه) (?:الصفحه|الملف|المستند)$/.test(rest)) return [{ op: 'key', key: 'bottom' }];
    if (/^(?:لل|ل|ال[يى] )?(?:ا?ل)?صفحه (?:السابقه|اللي قبل(?:ها)?)$|^(?:ورا|لورا|خلف)$/.test(rest)) return [{ op: 'back' }];
    const p = findPlace(toName(strip(r, TO)).join(' '));
    if (p) return [focusOf(p)];
    return null;
  }
  if (BRING.has(v)) {
    const p = findPlace(r.filter((x) => !/^(?:قدام|قدامي|لقدام)$/.test(x)).join(' '));
    if (p) return [focusOf(p)];
  }
  if (SCROLL.has(v)) {
    const up = /^(?:اطلع|اصعد)$/.test(v);
    const more = /كثير|وايد|واجد/.test(rest); const less = /شوي/.test(rest);
    const page = /(?:في )?(?:ال|ه)?صفحه/.test(rest);
    const plain = r.filter((x) => !/^(?:شوي|كثير|وايد|واجد|بعد|زياده|تحت|فوق|في|الصفحه|هالصفحه|كمان)$/.test(x));
    if (plain.length) return null;
    // «انزل» / «اطلع فوق» alone are Khalfoun's own climbing, unless he was just scrolling
    if (!(page || less || more || ctx.lastOp === 'scroll' || (!up && /تحت/.test(rest) && !ctx.perched))) return null;
    return [{ op: 'scroll', dir: up ? 'up' : 'down', amount: more ? 15 : less ? 3 : 7 }];
  }

  // ---- video and sound
  if ((MEDIA_ON.has(v) || MEDIA_OFF.has(v)) && /^(?:ال)?(?:فيديو|مقطع|تشغيل)$/.test(rest)) return [{ op: 'combo', keys: 'mediaplay', times: 1 }];
  if (/^(?:كبر )?(?:ال)?شاشه كامله$|^كبر الفيديو$/.test(said)) return [{ op: 'key', key: 'fullscreen' }];
  if (WAIT.has(v)) {
    const m = /^(?:(\S+) )?(?:ثانيه|ثواني|ثانيتين)$/.exec(rest);
    const n = rest === 'شوي' ? 2 : m ? (/ثانيتين/.test(rest) ? 2 : m[1] ? (Number(m[1]) || parseNumberToken(m[1]) || 0) : 1) : 0;
    return n >= 1 && n <= 60 ? [{ op: 'wait', ms: n * 1000 }] : null;
  }

  // ---- the look of the text (the Office program in front)
  const fmt = formatStep(said, w);
  if (fmt) return [fmt];

  // ---- opening
  if (OPEN.has(v)) {
    const page = /^(?:ال)?اعدادات (.+)$/.exec(rest);
    if (page) { const id = PAGES.get(page[1]) || PAGES.get(bare(page[1])); if (id) return [{ op: 'settings', page: id }]; }
    const p = findPlace(rest);
    if (p) return [p];
    // «افتح الملف الثاني»: a place in the window
    const t = parseTarget(rest);
    if (t?.roles && t.ordinal != null) return pressStep(r, { clicks: /^(?:ال)?(?:ملف|مجلد|فايل|فولدر)$/.test(t.roleWord) ? 2 : undefined });
    // «افتح ملف الكسور»: one of his own files, by its name
    const file = /^(ملف|بي دي اف|pdf|عرض|بوربوينت|مستند|ورقه عمل) (?:حق |مال |درس |اسمه )?(.{3,50})$/.exec(rest);
    if (file && !/(?:جديد|ثاني|اول|اخير)/.test(file[2])) return [{ op: 'file', query: file[2], ...(/pdf|بي دي/.test(file[1]) ? { kind: 'pdf' } : /عرض|بوربوينت/.test(file[1]) ? { kind: 'powerpoint' } : {}) }];
  }
  // ---- «خذ صورة للشاشة», «ارفع الصوت», the class's own quick commands
  const known = recognize(raw.join(' '));
  if (known?.intent === 'screenshot' && known.confidence >= 0.9) return [{ op: 'shot' }];
  if (isFast(known) && known.intent !== 'stop') return [{ op: 'local', text: raw.join(' ') }];
  return null;
}

const whose = (p) => (p.op === 'program' ? { name: p.name } : { app: p.app });
const focusOf = (p) => (p.op === 'open' ? { op: 'focus', app: p.app } : p.op === 'program' ? { op: 'focus', name: p.name } : p);

function pressStep(words, { button, clicks } = {}) {
  if (!words.length || words.length > 7) return null;
  const t = parseTarget(words.join(' '));
  if (!t || (!t.name && t.ordinal == null)) return null;
  // «اضغط عليه»: which one? the mind looks
  if (/^(?:عليه|عليها|هذا|هذي|هني|هنا|هناك)$/.test(t.name)) return null;
  return [{ op: 'press', target: { roles: t.roles, roleWord: t.roleWord, name: t.name, ordinal: t.ordinal }, ...(button ? { button } : {}), ...(clicks > 1 ? { clicks } : {}) }];
}

/** undefined: not a search; null: a search it can't be sure of. */
function searchStep(v, r, rawRest, prev) {
  const site = prev?.op === 'url' ? prev.app : null;
  const video = OPEN.has(v) || PUT.has(v) ? /^(?:لي )?(?:فيديو|مقطع|شرح)(?: (?:عن|علي|حق))? (.+)$/.exec(r.join(' ')) : null;
  if (!SEARCH.has(v)) {
    if (!video || site !== 'youtube') return undefined;
    const n = video[1].split(' ').length;
    return [{ op: 'search', engine: 'youtube', query: rawRest.slice(-n).join(' ') }];
  }
  let a = 0; let b = r.length; let engine = null;
  const ENG = /^(?:في|ب)?(?:ال)?(يوتيوب|يوتيب|قوقل|جوجل|غوغل|النت|الانترنت|نت)$/;
  const eng = (x) => (/^يوت/.test(x) ? 'youtube' : 'google');
  let inPage = false;
  // «في يوتيوب عن X», «عن X في يوتيوب», «عن X في الصفحة»
  const head = /^(?:في )?(\S+)$/.exec(r.slice(0, r[0] === 'في' ? 2 : 1).join(' '));
  if (head && ENG.test(head[1])) { engine = eng(ENG.exec(head[1])[1]); a = r[0] === 'في' ? 2 : 1; }
  const last = r[b - 1] || '';
  if (!engine && ENG.test(last)) { engine = eng(ENG.exec(last)[1]); b -= 1; if (r[b - 1] === 'في') b -= 1; }
  else if (/^(?:ال|ه)?(?:صفحه|ملف|مستند)$/.test(bare(last)) && r[b - 2] === 'في') { inPage = true; b -= 2; }
  while (a < b && /^(?:عن|علي|كلمه|لي)$/.test(r[a])) a += 1;
  if (a >= b || b - a > 14) return null;
  const query = rawRest.slice(a, b).join(' ').replace(/[،,؟?]$/, '');
  if (inPage) return [{ op: 'find', text: query }];
  if (!engine && site && ['youtube', 'google'].includes(site)) engine = site;
  // «دور على الطابعة» with no place: maybe the PC, maybe the web: the mind decides
  if (!engine && /^(?:دور|دوري|دورلي)$/.test(v)) return null;
  return [{ op: 'search', engine: engine || 'google', query }];
}

function formatStep(said, w) {
  if (/^(?:خل|خلي|سو|سوي|اجعل|حط|لون|وسط|كبر|صغر)$/.test(w[0]) && w.length >= 2 && w.length <= 5) {
    const last = w[w.length - 1];
    const about = /(?:الخط|الكلام|العنوان|النص|الكتابه)/.test(said);
    if (about) {
      for (const [re, op] of FORMAT_WORDS) if (re.test(last)) return { op: 'format', fmt: op };
      if (/تحته خط|خط تحت/.test(said)) return { op: 'format', fmt: 'underline' };
      if (/في (?:النص|الوسط)$|^وسط /.test(said)) return { op: 'format', fmt: 'center' };
      if (w[0] !== 'وسط') for (const [id, c] of Object.entries(COLORS)) if (c.names.some((n) => normalize(n) === last || normalize(n) === bare(last))) return { op: 'format', fmt: 'color', value: id };
      if (/^كبر (?:الخط|الكلام|الكتابه)$/.test(said)) return { op: 'format', fmt: 'grow' };
      if (/^صغر (?:الخط|الكلام|الكتابه)$/.test(said)) return { op: 'format', fmt: 'shrink' };
    }
  }
  return null;
}

// ---------------------------------------------------------------- the whole order

const isText = (s) => ['type', 'search', 'find', 'file'].includes(s?.op);
/** Steps that may start from live words, before he has finished: opening and going somewhere. */
export const EARLY_OPS = new Set(['open', 'program', 'folder', 'settings', 'focus', 'url']);

/**
 * The order in a sentence.
 * @param {string} text
 * @param {{named?: boolean, recent?: boolean, perched?: boolean, lastOp?: string|null}} [ctx] named: he said
 *   Khalfoun's name or typed it; recent: Khalfoun worked on the screen a moment ago; perched: he
 *   stands on a window («انزل» is his); lastOp: the last step done
 * @returns {null | {steps: object[], rest: string, words: number}} rest: what is left for the mind
 */
export function parseOrder(text, ctx = {}) {
  const raw0 = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!raw0.length || raw0.length > 60) return null;
  const all = [];
  for (const word of raw0) {
    const n = normalize(word);
    if (!n) { if (all.length) all[all.length - 1].stop = true; continue; }
    // «اضغط/انتر» and the like give two words: kept beside each other
    n.split(' ').forEach((part, i, arr) => all.push({ n: part, raw: arr.length > 1 ? part : word.replace(/[.،,؛;:!؟?]+$/, ''), stop: i === arr.length - 1 && /[.،,؛;]$/.test(word) }));
  }
  if (/[؟?]\s*$/.test(String(text))) return null;
  let i = 0;
  while (i < all.length && LEAD.has(all[i].n)) i += 1;
  if (i >= all.length) return null;
  const first = all[i].n.replace(/^و(?=..)/, '');
  if (!VERBS.has(all[i].n) && !VERBS.has(first) && !keyFor(all.slice(i).map((x) => x.n).join(' ')) && !/^شاشه|^الشاشه/.test(all[i].n)) return null;
  if (NOT_AN_ORDER.test(all.slice(i, i + 1).map((x) => x.n).join(' '))) return null;

  const steps = [];
  const env = { ctx };
  let at = i;
  const words = (from, to) => all.slice(from, to).map((x) => x.n);
  const raws = (from, to) => all.slice(from, to).map((x) => x.raw);
  const restFrom = (k) => raws(k, all.length).join(' ');

  /** Where the part starting at `from` may end: [end of this part, start of the next, how sure]. */
  function cuts(from) {
    const out = [];
    for (let k = from + 1; k < all.length; k += 1) {
      const x = all[k].n;
      if (THEN.has(x)) { out.push({ end: k, next: k + 1, strong: true }); continue; }
      const w = x.replace(/^و(?=..)/, '');
      if ((FOR_THE_MIND.has(x) && all[k - 1].stop) || (w !== x && FOR_THE_MIND.has(w) && !VERBS.has(w))) out.push({ end: k, next: k, strong: all[k - 1].stop === true, mind: true });
      else if (all[k - 1].stop && (VERBS.has(x) || VERBS.has(w) || REPLACE.has(x))) out.push({ end: k, next: k, strong: true });
      else if (w !== x && VERBS.has(w)) out.push({ end: k, next: k, strong: false });
      else if (REPLACE.has(x)) out.push({ end: k, next: k, strong: false, replace: true });
      else if (VERBS.has(x)) out.push({ end: k, next: k, strong: false, bare: true });
    }
    return out;
  }

  function part(from, to) {
    const w = words(from, to); const r = raws(from, to);
    if (/^و(?=..)/.test(w[0]) && VERBS.has(w[0].slice(1)) && !VERBS.has(w[0])) { w[0] = w[0].slice(1); r[0] = w[0]; }
    if (!w.length) return null;
    return parseClause(w, r, { ...env, prev: steps[steps.length - 1] || null });
  }

  let rest = '';
  while (at < all.length) {
    if (steps.length >= MAX_STEPS) { rest = restFrom(at); break; }
    // «…لا، افتح البوربوينت» / «…لا البوربوينت»: the step before is replaced
    if (REPLACE.has(all[at].n) && steps.length) {
      let k = at; while (k < all.length && (REPLACE.has(all[k].n) || all[k].n === 'لا')) k += 1;
      const old = steps[steps.length - 1];
      if (k < all.length && !VERBS.has(all[k].n) && EARLY_OPS.has(old.op)) {
        const p = findPlace(words(k, all.length).filter((x) => !TAIL.has(x)).join(' '));
        if (p) { steps[steps.length - 1] = old.op === 'focus' ? focusOf(p) : p; at = all.length; break; }
      }
      if (k < all.length && VERBS.has(all[k].n)) { steps.pop(); at = k; continue; }
      rest = restFrom(at); break;
    }
    const cut = cuts(at);
    let done = false;
    for (const c of cut) {
      const got = part(at, c.end);
      if (!got) continue;
      const text2 = got.some(isText);
      if (text2 && !c.strong) {
        // the words he wants written may hold a verb of their own («اكتب حل السؤال وافتح الكتاب»): what
        // follows ends them only when it is a complete order to the very end («واحفظ», «وافتح الوورد»)
        if (c.bare || c.replace) continue;
        if (c.mind) return null; // «اكتب مرحبا وسوي جدول»: words or two jobs? the mind decides
        const tail = parseOrder(restFrom(c.next).replace(/^و(?=..)/, ''), { ...ctx, recent: true });
        if (!tail || tail.rest || tail.steps[0].op === 'type') continue;
      } else if (text2 && c.strong) {
        const tail = parseOrder(restFrom(c.next).replace(/^و(?=..)/, ''), { ...ctx, recent: true });
        if (!tail) continue;
      }
      push(got); at = c.next; done = true; break;
    }
    if (done) continue;
    const got = part(at, all.length);
    if (got) { push(got); at = all.length; break; }
    rest = restFrom(at); break;
  }

  function push(got) {
    for (const s of got) {
      const prev = steps[steps.length - 1];
      // «افتح يوتيوب وابحث عن…»: the search opens the site itself
      if (s.op === 'search' && prev?.op === 'url' && prev.app === s.engine) steps.pop();
      // «روح للوورد واكتب» after opening it: once is enough
      if (s.op === 'focus' && s.app && prev?.op === 'open' && prev.app === s.app) continue;
      steps.push(s);
    }
  }

  if (!steps.length) return null;
  // the mind's own Office tools open the program themselves: opening it first would leave two
  if (rest && steps.every((s) => s.op === 'open' && OFFICE.has(s.app))) return null;
  // class commands alone have their own quick road already
  if (steps.every((s) => s.op === 'local')) return null;
  return { steps, rest, words: all.length };
}

/** Whether this sentence is about working the computer at all (then the window's buttons go with it to the mind). */
export function soundsLikeControl(text) {
  const w = normalize(text).split(' ').filter((x) => !LEAD.has(x));
  if (!w.length) return false;
  return VERBS.has(w[0]) && !NOT_AN_ORDER.test(w[0]);
}

// ---------------------------------------------------------------- what he shows and says

const APP_AR = { word: 'الوورد', excel: 'الإكسل', powerpoint: 'البوربوينت', notepad: 'المفكرة', calculator: 'الحاسبة', paint: 'الرسام', explorer: 'الملفات', settings: 'الإعدادات', browser: 'المتصفح', downloads: 'التنزيلات', documents: 'المستندات', pictures: 'الصور', desktop: 'سطح المكتب', youtube: 'يوتيوب', google: 'قوقل', whatsapp: 'الواتساب' };
const nameOf = (s) => APP_AR[s.app] || APP_AR[s.folder] || s.name || 'البرنامج';
const WIN_AR = { minimize: 'أصغّر', maximize: 'أكبّر', restore: 'أرجّع', close: 'أسكّر', left: 'أحط يسار', right: 'أحط يمين' };
const cut = (t, n = 26) => (String(t).length > n ? `${String(t).slice(0, n)}…` : String(t));

/** A step in a few Arabic words, for the list the teacher sees. */
export function stepText(s) {
  switch (s.op) {
    case 'open': case 'program': case 'url': case 'folder': return `أفتح ${nameOf(s)}`;
    case 'settings': return 'أفتح الإعدادات';
    case 'file': return `أفتح ملف «${cut(s.query)}»`;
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
    case 'format': return 'أنسّق الكلام';
    case 'shot': return 'آخذ صورة للشاشة';
    case 'back': return 'أرجع للصفحة اللي قبل';
    case 'wait': return 'أستنى شوي';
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
