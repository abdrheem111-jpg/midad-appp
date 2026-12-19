// Khalfoon 5.8 «زر الفقاعة»: the box of words over his head can be switched off and back on, by a
// button beside the microphone, a small badge on Khalfoun, the settings, his phone, or by voice
// («خبّي الفقاعة» / «رجّع الفقاعة»). The choice is kept across restarts. While it is off he still
// talks and acts; a question that waits for the teacher's answer (its buttons) still shows.

import { normalize } from './arabic.js';

const NOUN = /(?:^| )(?:و?(?:ال)?فقاع\S*|مربع (?:الكلام|الكتابه)|(?:ال)?كلام المكتوب)(?= |$)/u;
const OFF = new Set(['خبي', 'خب', 'خبا', 'اخفي', 'اخف', 'خفي', 'شيل', 'ازل', 'ازيل', 'طفي', 'سكر', 'اقفل', 'الغي', 'الغ', 'وقف', 'امسح', 'ابعد', 'بدون', 'بلا', 'لا', 'ما', 'مابا', 'مابي', 'مابغى']);
const ON = new Set(['رجع', 'ارجع', 'رد', 'طلع', 'اطلع', 'ظهر', 'اظهر', 'شغل', 'افتح', 'فعل', 'خل', 'هات', 'وريني', 'رجعلي', 'طلعلي']);
const HIDDEN = new Set(['مخفيه', 'مخفي', 'مطفيه', 'مطفي']);

/** «شيلها», «رجّعها», «خبيلي»: the verb without the little ending. */
const stem = (w) => w.replace(/(?:ها|هن|لي|يها)$/u, '') || w;

/**
 * A short sentence about his speech bubble, or null.
 * @param {string} text what was said or typed (any form; normalised here)
 * @returns {{on: boolean}|null}
 */
export function parseBubbleCommand(text) {
  const t = normalize(String(text || '')).replace(/^(?:يا )?خلفون /u, '');
  if (!t || !NOUN.test(t)) return null;
  const words = t.split(' ');
  if (words.length > 6) return null; // a long sentence is about something else («اكتب في الفقاعة …»)
  if (words.some((w) => HIDDEN.has(w))) return { on: false }; // «خل الفقاعة مخفية»
  let off = false;
  let on = false;
  for (const w of words) {
    const v = stem(w.replace(/^و(?=\S{2})/u, ''));
    if (OFF.has(v) || OFF.has(w)) off = true;
    else if (ON.has(v) || ON.has(w)) on = true;
  }
  if (off === on) return null; // neither, or both: not sure what he wants
  return { on };
}

/** What the button and the badge say, for the state now. */
export function bubbleLabel(hidden) {
  return hidden ? 'رجّع فقاعة الكلام' : 'خبّي فقاعة الكلام';
}
