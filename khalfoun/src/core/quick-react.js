// Khalfoun 3.32 «يرد في لمحة»: within a moment of the teacher's sentence, a short reaction that
// fits what he asked («خلنا نحسبها سوا…» for a sum, «أبشر، أفتحه» for a command), shown in the
// bubble while Claude thinks. Pure and quick: no network, never the same line twice in a row.

import { normalize } from './arabic.js';

const KINDS = [
  { kind: 'solve', re: /(?:^|\s)(?:حل|احسب|كم يساوي|كم ناتج|اوجد|بسط)(?:\s|$)/, lines: ['خلنا نحسبها سوا…', 'نشوفها خطوة خطوة…', 'تمام، نحلها الحين…'] },
  { kind: 'explain', re: /(?:^|\s)(?:اشرح|فسر|وضح|ليش|لماذا|كيف)(?:\s|$)/, lines: ['خلني أشرحها لكم…', 'سؤال حلو، اسمعوا…', 'تمام، نبدأ من البداية…'] },
  { kind: 'draw', re: /(?:^|\s)(?:ارسم|مثل|بين لي|ورني|ورنا)(?:\s|$)/, lines: ['أرسمها لكم الحين…', 'شوفوا معي…', 'لحظة أجهز الرسمة…'] },
  { kind: 'prepare', re: /(?:^|\s)(?:حضر|جهز|اعد|صمم)(?:\s|$)/, lines: ['أبشر، أجهزها لك…', 'على طول، أشتغل عليها…', 'من عيوني، ثواني…'] },
  { kind: 'command', re: /^(?:يا خلفون\s+)?(?:افتح|سكر|اقفل|شغل|وقف|كمل|ارجع|كبر|صغر|اعرض|روح|اضغط|احفظ|امسح)(?:\s|$)/, lines: ['أبشر 👍', 'على طول', 'تم، ثواني'] },
  { kind: 'find', re: /(?:^|\s)(?:دور|ابحث|وين|طلع لي)(?:\s|$)/, lines: ['أدورها لك…', 'لحظة أشوف…', 'خلني أدور…'] },
];
const ANY = ['لحظة…', 'همم… خلني أشوف', 'أبشر 👍', 'من عيوني'];

/** What kind of sentence it is, for the reaction. */
export function reactionKind(text) {
  const t = normalize(String(text || '')).trim();
  return KINDS.find((k) => k.re.test(t))?.kind || 'any';
}

/**
 * @param {string} text the teacher's sentence
 * @param {{last?: string|null, random?: () => number}} [o]
 * @returns {{kind: string, line: string}}
 */
export function quickReaction(text, { last = null, random = Math.random } = {}) {
  const kind = reactionKind(text);
  const all = KINDS.find((k) => k.kind === kind)?.lines || ANY;
  const list = all.length > 1 ? all.filter((l) => l !== last) : all;
  return { kind, line: list[Math.min(list.length - 1, Math.floor(random() * list.length))] };
}
