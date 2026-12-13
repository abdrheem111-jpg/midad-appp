// Which gesture goes with which sentence (3.19). Two sources:
//  1. Claude may tag a sentence: «[gesture:count_3] عندنا ثلاث خطوات» or «[look:board] شوفوا هني».
//     Tags are checked against the fixed lists (an unknown tag is dropped, never shown or said).
//  2. Otherwise a light semantic guess from the words (Semantic Gesticulator's idea, without a
//     model): an enumeration → counting, a question → open palms, a contrast → one hand then the
//     other, «كبير/وايد» → «this big», a greeting → welcome, «لحظة/اصبر» → wait, praise → celebrate,
//     «ما أدري» → shrug. Not every sentence: research says a cartoon's constant motion adds load,
//     so automatic gestures keep a gap and most sentences only get the small beats.
// Pure: unit-tested in Node.

import { normalize } from './arabic.js';
import { isGesture, GESTURE_NAMES } from './gestures.js';

/** Where he can look: the class (the camera), the lesson board, the teacher, up (thinking), ... */
export const LOOK_TARGETS = Object.freeze(['class', 'board', 'teacher', 'screen', 'up', 'down', 'left', 'right']);
export const isLookTarget = (id) => LOOK_TARGETS.includes(id);

const TAG = /\[\s*(gesture|look)\s*:\s*([a-z0-9_]{1,24})\s*\]/gi;

/**
 * Takes the body tags out of a piece of text.
 * @returns {{text: string, gestures: string[], looks: string[]}} text without any tag
 */
export function extractBodyTags(text) {
  const gestures = [];
  const looks = [];
  const clean = String(text || '').replace(TAG, (m, kind, raw) => {
    const id = raw.toLowerCase();
    if (kind.toLowerCase() === 'gesture' && isGesture(id) && !gestures.includes(id)) gestures.push(id);
    if (kind.toLowerCase() === 'look' && isLookTarget(id) && !looks.includes(id)) looks.push(id);
    return ' ';
  }).replace(/[ \t]{2,}/g, ' ').replace(/ +([،,.!?؟])/g, '$1').trim();
  return { text: clean, gestures, looks };
}

/** Removes a half-written tag at the end of a stream piece (it is completed by the next piece). */
export const openTagAt = (text) => /\[\s*(?:g|ge|ges|gest|gestu|gestur|gesture|l|lo|loo|look)?\s*(?::\s*[a-z0-9_]*)?$/i.exec(String(text || ''))?.index ?? -1;

const ORDINALS = [['اولا', 1], ['ثانيا', 2], ['ثالثا', 3], ['رابعا', 4], ['خامسا', 5]];
const COUNT_WORDS = { واحد: 1, ثنتين: 2, اثنين: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5 };
const COUNT_NOUNS = /(خطوات|خطوتين|اشياء|طرق|نقاط|امور|اسباب|اقسام|انواع|مراحل|شروط|افكار|حالات|اجزاء)/;

/** «ثلاث خطوات», «٣ طرق», «أولاً» → the number to count on his fingers (1..5), else 0. */
export function countIn(text) {
  const t = normalize(text);
  for (const [w, n] of ORDINALS) if (new RegExp(`(^|\\s)${w}(\\s|$|[،,:])`).test(t)) return n;
  const m = /(^|\s)(\d|[٠-٩]|واحد|ثنتين|اثنين|ثلاثه?|اربعه?|خمسه?)\s+(\S+)/.exec(t);
  if (m && COUNT_NOUNS.test(m[3])) {
    const d = /[٠-٩]/.test(m[2]) ? m[2].charCodeAt(0) - 0x660 : /\d/.test(m[2]) ? Number(m[2]) : COUNT_WORDS[m[2]];
    if (d >= 1 && d <= 5) return d;
  }
  if (/(^|\s)خطوتين(\s|$)/.test(t)) return 2;
  return 0;
}

const has = (t, words) => words.some((w) => new RegExp(`(^|\\s)${w}($|\\s|[،,.!?؟])`).test(t));

/** The gesture the words suggest (a name from the library), or null. */
export function gestureFor(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const t = normalize(raw);
  const n = countIn(raw);
  if (n) return `count_${n}`;
  if (has(t, ['هلا', 'اهلا', 'مرحبا', 'حياكم', 'حياك', 'يا هلا', 'السلام عليكم', 'صباح الخير', 'مساء الخير'])) return 'welcome';
  if (has(t, ['لحظه', 'اصبر', 'اصبروا', 'انتظر', 'انتظروا', 'شوي شوي', 'دقيقه'])) return 'wait';
  if (has(t, ['ما ادري', 'مدري', 'ما اعرف', 'الله اعلم'])) return 'shrug';
  if (has(t, ['خلني افكر', 'خلوني افكر', 'همم', 'امم', 'نفكر'])) return 'think';
  if (has(t, ['احسنت', 'ممتاز', 'برافو', 'رائع', 'كفو', 'صح عليك', 'شاطر', 'يا سلام'])) return 'celebrate';
  if (has(t, ['كبير', 'كبيره', 'وايد', 'ضخم', 'طويل', 'طويله', 'هالكثر', 'كثير'])) return 'this_big';
  if (has(t, ['لكن', 'بينما', 'اما', 'من جهه', 'بالعكس', 'عكس', 'الفرق'])) return 'contrast';
  if (/[؟?]\s*$/.test(raw) || has(t, ['ليش', 'كيف', 'منو يعرف', 'من يعرف', 'شو رايكم', 'وش رايكم'])) return 'open_palms';
  if (has(t, ['شوفوا', 'انتبهوا', 'يا شباب', 'يا طلاب', 'يا بنات', 'يا اولاد', 'تعالوا نشوف'])) return 'sweep';
  if (has(t, ['هذا هو', 'هذي هي', 'هذا الجواب', 'الجواب', 'النتيجه'])) return 'present';
  if (has(t, ['نكتب', 'اكتب', 'نرسم'])) return 'write_air';
  if (has(t, ['لا', 'غلط', 'مو صح', 'مب صح'])) return 'shake';
  if (has(t, ['ايه', 'صح', 'تمام', 'بالضبط', 'اكيد'])) return 'nod';
  return null;
}

/** Gestures that mean something on their own: worth showing even soon after another one. */
const STRONG = new Set(['count_1', 'count_2', 'count_3', 'count_4', 'count_5', 'welcome', 'celebrate', 'wait']);
export const isStrongGesture = (name) => STRONG.has(name);

/**
 * Decides, sentence by sentence, which gesture to play (or none): an explicit tag always plays;
 * an automatic one waits at least minGapSec after the last gesture (STRONG ones half that).
 * now: seconds. random: () => [0,1) (seeded in tests).
 */
export function createGestureChooser({ minGapSec = 3.2, chance = 0.75, random = Math.random } = {}) {
  let lastAt = -1e9;
  let lastName = null;
  return {
    choose(text, { tags = [], now = 0 } = {}) {
      const tagged = tags.find(isGesture);
      if (tagged) { lastAt = now; lastName = tagged; return { name: tagged, why: 'tag' }; }
      const name = gestureFor(text);
      if (!name) return null;
      const gap = STRONG.has(name) ? minGapSec / 2 : minGapSec;
      if (now - lastAt < gap) return null;
      if (name === lastName && !STRONG.has(name) && now - lastAt < gap * 2) return null; // no repeats
      if (!STRONG.has(name) && random() > chance) return null;
      lastAt = now; lastName = name;
      return { name, why: 'words' };
    },
  };
}

/** The persona line for Claude: the tags he may use (kept short; the list is the real check). */
export function gesturePrompt() {
  return `- حركات جسمك (اختياري، مرة أو مرتين بالرد بس): حط قبل الجملة [gesture:اسم] من: ${GESTURE_NAMES.join(', ')}. ونظرتك [look:مكان] من: ${LOOK_TARGETS.join(', ')}. مثال: [gesture:count_3] عندنا ثلاث خطوات. ما تأشر على الطلاب أبداً.
- 3.26: تقدر تحط شعورك في نص الكلام لما يتغير، مثل: … [laughing] صدق! . وحركة قصيرة بين نجمتين ما تنقرا بالصوت، مثل: *يحك راسه* أو *يصفق* أو *يضحك* (مرة بالرد بس). والإيموجي 👍 😂 🤔 👏 🎉 💡 يتحول لحركة ووجه.`;
}
