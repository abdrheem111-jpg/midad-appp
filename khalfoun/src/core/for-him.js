// After «يا خلفون» he hears every sentence for some minutes, and in a lesson most of them are for the pupils.
// A sentence without his name keeps him listening only when something came of it; these are the words of which
// nothing does, whatever his local rules make of them.
import { normalize } from './arabic.js';
import { recognize } from './intents.js';
import { soundsLikeControl } from './pilot.js';
import { isStopSentence } from './turn-gate.js';

// «أحسنت», «صح», «كم الساعة», «تعال»: a teacher says them to his pupils all day
const SMALL_TALK = new Set(['praise', 'scold', 'yes', 'no', 'thanks', 'greet', 'how_are_you', 'fine', 'feeling', 'goodbye', 'dont_know', 'who', 'time', 'date', 'stop', 'call', 'empty', 'come', 'away', 'wake', 'sleep']);
const NOT_A_CALL = '(?:خلف[وا]ن|ريت|الله|رب|سلام|حبيبي|عزيزي|صديقي)(?: |$)';

/** «اكتب الجواب يا فهد», «انقلوا السؤال», «شباب افتحوا الكتاب»: said to a pupil, or to the class. */
export function toSomeoneElse(said) {
  const t = normalize(String(said || ''));
  return new RegExp(`(?:^| )يا (?!${NOT_A_CALL})\\S`).test(t) || /^(?:\S+ )?\S{2,}وا(?: |$)/.test(t) || /^هدوء(?: |$)/.test(t);
}

/** A sentence his own rules knew: an order to him, or only what a teacher says to anyone? */
export const orderToHim = (said) => !toSomeoneElse(said) && !SMALL_TALK.has(recognize(said).intent);

const ONE_WORD = new Set(['كمل', 'كملها', 'التالي', 'السابق', 'ارجع', 'عيد', 'عيدها', 'شكرا', 'مشكور', 'تسلم'].map(normalize));
/**
 * The words before his name are an order to him: «وقف خلفون», «افتح الوورد يا خلفون …» («هذا خلفون», «شوفوا خلفون» are not).
 * wake.js gets this from the page (it cannot read orders itself: pilot.js reads his name with it).
 * @param {boolean} [goesOn] the order goes on after his name, so it must begin with what he is to do
 */
export function isOrderBefore(words, goesOn = false) {
  const t = normalize(String(words || ''));
  if (!t || toSomeoneElse(t)) return false;
  if (soundsLikeControl(t) || /^(?:ارسم|احسب|حل|اشرح|امسح|سو|سوي|لخص|ترجم)(?= )/.test(t)) return true;
  return !goesOn && (isStopSentence(t) || ONE_WORD.has(t) || (recognize(t).intent !== 'unknown' && orderToHim(t)));
}
