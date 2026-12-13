// Khalfoun 3.28: what Khalfoun SAYS and DOES during the game show, and the teacher's words for it.
// reactionFor: the class's result → his feeling, gesture and one short line (never a student's name).
// parseQuizCommand: «ابدأ مسابقة فرق»، «الفريق الثاني ب»، «ب ١٢»، «اقفل الأجوبة»، «الترتيب»… after normalize().
// quizKey: the keyboard while a game collects answers (team number, then the choice letter).
// Pure.

import { normalize } from './arabic.js';
import { parseArabicNumber } from './quiz.js';
import { LETTERS, ar } from './class-quiz.js';

/** The class's result → {emotion, gesture, line, confetti, offerExplain}. */
export function reactionFor(r, { rng = Math.random } = {}) {
  const pick = (list) => list[Math.floor(rng() * list.length) % list.length];
  if (!r || r.percent === null || r.percent === undefined) {
    return { emotion: 'curious', gesture: 'shrug', line: `الجواب الصح ${LETTERS[r?.answer ?? 0]}. ما وصلتني أجوبة هالمرة.`, confetti: false, offerExplain: false };
  }
  const p = r.percent;
  const why = r.topWrong?.why ? ` ${r.topWrong.why}.` : '';
  const wrongLine = r.topWrong ? ` أكثر جواب غلط كان ${LETTERS[r.topWrong.choice]}.${why}` : '';
  if (p >= 80) return { emotion: 'excited', gesture: 'celebrate', line: `${pick(['يا سلام عليكم!', 'كفو والله!', 'أبطال!'])} ${ar(p)}٪ جاوبوا صح 🎉`, confetti: true, offerExplain: false };
  if (p >= 40) return { emotion: 'happy', gesture: 'nod', line: `${pick(['زين!', 'مو بطال!', 'قريبين!'])} ${ar(p)}٪ جاوبوا صح.${wrongLine}`, confetti: false, offerExplain: Boolean(r.topWrong) };
  return { emotion: 'thinking', gesture: 'think', line: `${ar(p)}٪ بس جاوبوا صح، ولا يهمكم، خلونا نفهمها سوا.${wrongLine}`, confetti: false, offerExplain: true };
}

const ORD = { الاول: 1, الثاني: 2, الثالث: 3, الرابع: 4, الخامس: 5, السادس: 6, واحد: 1, اثنين: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6 };
const COLOR = { الاحمر: 1, الازرق: 2, الاخضر: 3, الاصفر: 4, البنفسجي: 5, البرتقالي: 6, احمر: 1, ازرق: 2, اخضر: 3, اصفر: 4 };
// the choice letters as heard/typed: أ→ا after normalize; «الف» too
const CHOICE = { ا: 0, الف: 0, a: 0, ب: 1, باء: 1, b: 1, ج: 2, جيم: 2, c: 2, د: 3, دال: 3, d: 3 };
const num = (w) => { const d = String(w).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)); if (/^\d+$/.test(d)) return Number(d); return ORD[w] ?? null; };

/**
 * A teacher's sentence about the game show. `open`: a game is on the screen.
 * @returns {null | {op: 'start', teams: number, subject: 'maths'|'lesson', about: string|null, level: number|null}
 *   | {op: 'answer', team, choice} | {op: 'count', choice, n} | {op: 'lock'|'reveal'|'next'|'board'|'stop'}}
 */
export function parseQuizCommand(text, { open = false } = {}) {
  const t = normalize(String(text || '')).replace(/^يا خلفون /, '').replace(/ يا خلفون$/, '').trim();
  if (!t || t.length > 80) return null;
  // start: «ابدأ مسابقة»، «سو مسابقة فرق»، «مسابقة بين ٤ فرق»، «مسابقة رياضيات للفرق»، «مسابقة برفع الايد»
  const s = /^(?:ابدا|ابدأ|سو|سوي|شغل|خلنا نلعب|نبي|ابغي|يلا)? ?(?:لنا |لهم )?(?:مسابقه|تحدي|لعبه اسئله)(?: (.+))?$/.exec(t);
  if (s && !open) {
    const rest = ` ${s[1] || ''} `;
    // only a CLASS game: teams, raised hands or «للصف»; a bare «مسابقة» stays the one-child mental-maths game,
    // and «مسابقة عن الكسور» is Claude's quiz_make
    if (!/(فرق|فريق|الايد|ايد|يدين|رفع|للصف|الصف|كلاس)/.test(rest)) return null;
    const m = /(?:بين|ب|على) ?(\S+) (?:فرق|فريق)/.exec(rest) || /(\S+) فرق/.exec(rest);
    const n = m ? num(m[1]) : null;
    const hands = /(?:الايد|ايد|يدين|رفع)/.test(rest);
    const maths = /(?:رياضيات|حساب|ضرب|جمع)/.test(rest);
    const about = (/ (?:عن|في) (.+)$/.exec(rest.trim()) || [])[1]?.replace(/ ?(?:بين|ب|على) ?\S+ (?:فرق|فريق)$| ?(?:للفرق|للصف|برفع الايد)$/, '').trim() || null;
    const level = /ضرب/.test(rest) ? 3 : /صعب/.test(rest) ? 4 : /سهل/.test(rest) ? 1 : null;
    return { op: 'start', teams: hands ? 0 : Math.max(2, Math.min(6, n || 2)), subject: maths && !about ? 'maths' : 'lesson', about, level };
  }
  if (!open) return null;
  // a team's answer: «الفريق الثاني ب»، «فريق ٢ ج»، «الازرق أ»
  const a = /^(?:ال)?فريق (\S+) (\S+)$/.exec(t) || /^(?:ال)?فريق ال(\S+) (\S+)$/.exec(t);
  if (a) {
    const team = num(a[1]) ?? COLOR[a[1]] ?? COLOR[`ال${a[1]}`] ?? null;
    const choice = CHOICE[a[2]];
    if (team && choice !== undefined) return { op: 'answer', team, choice };
  }
  const c = /^(\S+) (\S+)$/.exec(t);
  if (c && COLOR[c[1]] && CHOICE[c[2]] !== undefined) return { op: 'answer', team: COLOR[c[1]], choice: CHOICE[c[2]] };
  // hands: «ب ١٢»، «ج خمسه»، «الف عشرين»، «اختاروا ب ١٢»
  const h = /^(?:اختاروا |رفعوا )?(\S+) (.+)$/.exec(t);
  if (h && CHOICE[h[1]] !== undefined) { const n = parseArabicNumber(h[2]); if (n !== null && n >= 0 && n <= 99) return { op: 'count', choice: CHOICE[h[1]], n }; }
  if (/^(?:اقفل|سكر|وقف) (?:ال)?(?:اجوبه|اجابات|تصويت)$|^(?:خلص|خلاص) (?:ال)?وقت$|^(?:بس|خلاص)$/.test(t)) return { op: 'lock' };
  if (/^(?:الترتيب|النتيجه|النتايج|النقاط|مين الفايز|منو الفايز|مين متقدم)$/.test(t)) return { op: 'board' };
  if (/^(?:السوال (?:الجاي|التالي)|التالي|اللي بعده|السوال اللي بعده)$/.test(t)) return { op: 'next' };
  if (/^(?:(?:وقف|سكر|انهي|خلص) (?:ال)?مسابقه)$/.test(t)) return { op: 'stop' };
  return null;
}

// the keyboard: «1»–«6» picks a team, then «a/b/c/d» (or «ش/لا/ؤ/ي» on an Arabic layout, or «1»–«4» with the numpad) is its answer
const KEY_CHOICE = { a: 0, b: 1, c: 2, d: 3, ش: 0, 'لا': 1, ؤ: 2, ي: 3, A: 0, B: 1, C: 2, D: 3 };
/**
 * One key while a team game collects answers. `pending` is the team picked by the previous key.
 * @returns {{pending?: number, answer?: {team, choice}, lock?: true} | null}
 */
export function quizKey(key, pending = null, teams = 2) {
  const k = String(key || '');
  const d = /^[1-6]$/.test(k) ? Number(k) : /^[١-٦]$/.test(k) ? '٠١٢٣٤٥٦'.indexOf(k) : null;
  if (pending && KEY_CHOICE[k] !== undefined) return { answer: { team: pending, choice: KEY_CHOICE[k] } };
  if (d && d <= teams) return { pending: d };
  if (k === 'Enter') return { lock: true };
  return null;
}
