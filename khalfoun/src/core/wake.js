// Finds the wake word «خلفون» in what the speech recognizer heard, tolerating
// small mishearings (one wrong letter) and common prefixes («يا خلفون»,
// «ياخلفون», «وخلفون»). Returns whatever was said after the name so a whole
// sentence like «يا خلفون افتح الحاسبة» runs in one go.

import { normalize } from './arabic.js';

const WAKE = normalize('خلفون');

/**
 * Edit distance that also counts two swapped neighbouring letters as one edit
 * (optimal string alignment): whisper and fast typing often swap letters,
 * «الحسابه» for «الحاسبه».
 */
export function swapDistance(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j += 1) d[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}

/** Edit distance between two short strings. */
export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

// The consonants خ-ل-ف must be there: this keeps «خلفان» and «خلفوه» (common
// mishearings) but rejects look-alikes such as «تلفون» (phone) or «كلفون».
const close = (t) => t.length >= 4 && t.length <= 6 && (t.startsWith('خلف') || t.startsWith('خالف')) && levenshtein(t, WAKE) <= 1;
// Whisper often writes خ as ح («حلفون»), and some people type the name in Latin letters.
const closeH = (t) => t.length === 5 && t.startsWith('حلفو') && levenshtein(t, WAKE) <= 1;
const LATIN = /^(?:ya)?(?:kh|k|h)al+f(?:o|ou|oo|u)+n$/;

function isWake(token) {
  if (close(token) || closeH(token) || LATIN.test(token)) return true;
  for (const prefix of ['يا', 'و', 'ف']) {
    const t = token.slice(prefix.length);
    if (token.startsWith(prefix) && (close(t) || closeH(t))) return true;
  }
  return false;
}

const KHALFAN = normalize('خلفان');
const isKhalfan = (n) => [n, ...['يا', 'و', 'ف'].filter((p) => n.startsWith(p)).map((p) => n.slice(p.length))].includes(KHALFAN);

// «هلا خلفون», «طيب خلفون افتح…»: before his name without «يا», these call him; «هذا», «شوفوا», «الحين» speak about him
const GREETING = new Set(['هلا', 'اهلا', 'مرحبا', 'طيب', 'زين', 'اسمع', 'اسمعني', 'تعال', 'يلا', 'اوكي', 'ممكن', 'ابغاك', 'سمحت'].map(normalize));

/**
 * @param {string} raw text from the recognizer
 * @param {{students?: string[], earHeard?: boolean, isOrder?: (words: string, goesOn?: boolean) => boolean, toOthers?: (words: string) => boolean}} [opts]
 *   students: the class list — if a student is called «خلفان», that word wakes him only when his
 *   own ear also heard his name; earHeard: the on-device ear heard «يا خلفون»
 *   isOrder, toOthers (core/for-him.js): with them the bare name wakes him only when he is called, not when he is talked about
 * @returns {{found: false} | {found: true, rest: string}}
 */
export function findWakeWord(raw, opts = {}) {
  const tokens = String(raw || '').trim().split(/\s+/).filter(Boolean);
  const khalfanInClass = (opts.students || []).some((n) => normalize(String(n)).split(' ').includes(KHALFAN));
  // 5.16: his name called alone is often cut to «خلف» by the ear (the class has no خلف): it is a call
  if (/^(?:يا )?خلف$/.test(normalize(String(raw || ''))) && !(opts.students || []).some((n) => normalize(String(n)).split(' ').includes('خلف'))) return { found: true, rest: '' };
  for (let i = 0; i < tokens.length; i += 1) {
    const n = normalize(tokens[i]);
    if (!n) continue;
    for (const part of n.split(' ')) {
      // «افتح الحاسبة يخلفون»: «يا خلفون» said fast; «الناس يخلفون» is another word
      const fast = part === 'يخلفون' && i > 0 && i === tokens.length - 1 && Boolean(opts.isOrder?.(tokens.slice(0, i).join(' ')));
      if (!isWake(part) && !fast) continue;
      // he is called at the start («يا خلفون افتح…», «ممكن يا خلفون…») or at the end («افتح الحاسبة يا خلفون»),
      // not in the middle of a sentence about him
      // «يا خلفون» (or «ياخلفون») is a call wherever it is («لو سمحت يا خلفون افتح…»);
      // the bare name counts only at the start or the end, not in a sentence about him
      const prevYa = i > 0 && normalize(tokens[i - 1]) === 'يا';
      const called = prevYa || fast || part.startsWith('يا');
      const atStart = i <= 1;
      const atEnd = i >= tokens.length - 2;
      if (!called && !atStart && !atEnd) continue;
      if (isKhalfan(part) && khalfanInClass && !opts.earHeard) continue; // the student خلفان, not him
      let rest = tokens.slice(i + 1).join(' ').replace(/^[\s،,.!؟?:]+/u, '').trim();
      const before = tokens.slice(0, prevYa ? i - 1 : i).join(' ').replace(/[\s،,]+$/u, '').trim();
      // «افتح الحاسبة يا خلفون لو سمحت»: the order is before the name; «لو سمحت» is only politeness
      if (!called && opts.isOrder) {
        if (before ? !GREETING.has(normalize(tokens[i - 1])) && !opts.isOrder(before) : opts.toOthers?.(rest)) continue; // «الطلاب يحبون خلفون», «خلفون غلطان يا شباب»
        if (!before && rest && !/^[وف]?خلفون$/.test(part) && !LATIN.test(part) && !opts.isOrder(rest)) continue; // «خلفوه في الإدارة»
      }
      const polite = /^(?:لو سمحت|من فضلك|الله يخليك|الله يعافيك|بليز)[\s.!؟?،]*$/u.test(normalize(rest) ? rest : '');
      if (!rest && before && opts.isOrder?.(before)) rest = before; // «وقف خلفون»
      // «افتح الوورد يا خلفون واكتب فيه الدرس»: one order (another order after his name takes its place, as before)
      else if (rest && !polite && before && opts.isOrder?.(before, true) && (!opts.isOrder(rest, true) || (/^و/.test(rest) && opts.isOrder(rest.slice(1), true)))) rest = `${before} ${rest}`;
      else if ((!rest || polite) && before && !atStart) rest = before;
      else if (!rest && before && i > 1) rest = before;
      return { found: true, rest };
    }
  }
  return { found: false };
}
