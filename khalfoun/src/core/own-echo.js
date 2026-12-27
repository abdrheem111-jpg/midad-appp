// Khalfoon 5.17: the online voice is spoken by Edge, so the app's echo canceller does not know its
// sound: what the microphone heard while he talked can hold his own words. He knows what he said,
// so his words are taken off the start of what was heard; what is left is the teacher's.
import { normalize } from './arabic.js';

// words that are the teacher's at the end of an echo, however short they are
const HIS_ORDER = /^(?:يا|ي)?خلف[وا]ن$|^(?:خلاص|اسكت|وقف|كفايه|بس)$/;

const wordsOf = (t) => normalize(String(t || '')).split(' ').filter(Boolean);

/** Nearly the same word (one letter in three may differ: it came back through a room). */
function same(a, b) {
  if (a === b) return true;
  const n = Math.max(a.length, b.length);
  if (n < 3 || Math.abs(a.length - b.length) > n / 3) return false;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= n / 3;
}

/**
 * What was heard, without his own words at its start.
 * @param {string} heard a sentence that began while he was talking
 * @param {string} said his last words, up to where he had got
 * @returns {string} '' when it was only him
 */
export function withoutOwnWords(heard, said) {
  const raw = String(heard || '').trim().split(/\s+/).filter((w) => wordsOf(w).length);
  const h = raw.map((w) => wordsOf(w).join(''));
  const s = wordsOf(said).slice(-Math.max(12, Math.ceil(h.length * 1.5)));
  if (!h.length || !s.length) return String(heard || '').trim();
  let cut = 0;
  let row = new Array(s.length + 1).fill(0); // the longest run of his words, in order, in the first i heard
  for (let i = 1; i <= h.length; i += 1) {
    const next = [0];
    for (let j = 1; j <= s.length; j += 1) next[j] = same(h[i - 1], s[j - 1]) ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    if (next[s.length] > row[s.length] && next[s.length] / i >= 0.7) cut = i;
    row = next;
  }
  if (cut === 1 && h.length > 1) cut = 0; // one common word proves nothing
  // the end of his echo may have come back broken: two words or fewer after a long echo are his too
  // («… من الطرفين خلاص»: that last word is the teacher stopping him)
  if (cut >= 4 && h.length - cut <= Math.floor(cut / 4) && !h.slice(cut).some((w) => HIS_ORDER.test(w))) cut = h.length;
  return raw.slice(cut).join(' ');
}

const SURELY_SPOKE_MS = 1100;
const LONG_FOR_A_WORD_MS = 1800; // (one word, his name aside, takes about half a second)
/**
 * The teacher stopped him by speaking over him and went on, and what came live is nothing but his own last
 * word: the live hearing hung on to his voice and missed the order. The whole sound is read once more, fresh.
 * So it is when a long sentence came as one word («يا خلفون شغل»): the rest of it was lost.
 * @param {{barged?: boolean, left: string, voicedMs?: number}} o  left: what is left without his own words
 */
export function missedOverHim({ barged, left, voicedMs = 0 }) {
  if (!barged || voicedMs < SURELY_SPOKE_MS) return false;
  const w = wordsOf(left); if (!w.length) return true;
  const order = w.filter((x) => !/^(?:يا|(?:يا|ي)?خلف[وا]ن)$/.test(x));
  return voicedMs >= LONG_FOR_A_WORD_MS && order.length === 1 && !HIS_ORDER.test(order[0]);
}
