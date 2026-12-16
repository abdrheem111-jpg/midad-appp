// Text prepared for a speaking voice, the same way every time, so the voice sounds even:
//   • no partial tashkeel: all marks are removed, then given back only to a short list of words
//     a voice really misreads (عُمان not عَمّان, حِصّة, خلفون…) and to the teacher's own
//     corrections («انطق الطابعة كذا: الطّابِعَة», right-click on a word in the bubble);
//   • English names said in Arabic (PDF → بي دي إف) from the pronunciation dictionary;
//   • maths read as words (spokenMath), then every number written out in words, one way;
//   • no emoji, no symbols, no «(قول …)» hints; paragraphs kept (a voice pauses there).
// Only the voice uses this: the bubble shows the words as written. Pure text, no system calls.

import { spokenMath } from './speech-text.js';
import { expandShortForms, applyLexicon, pausal, wordKey } from './pronounce.js';
import { spokenExtras, restoreDiameter } from './spoken-extras.js';

const TASHKEEL = /[ً-ْٰـ]/g;
export const stripMarks = (t) => String(t || '').replace(TASHKEEL, '');

// Words a voice misreads without their vowels (spelt like another word, or Omani words).
// Kept short on purpose: everything else is left to the voice's own reading.
const KEEP_WORDS = {
  خلفون: 'خَلْفُون', حصه: 'حِصَّة', الحصه: 'الحِصَّة', حصص: 'حِصَص', الحصص: 'الحِصَص',
  تو: 'تُو', توه: 'تُوَّه', مب: 'مُب', وايد: 'وَايِد', بس: 'بَسّ', الحين: 'الحِين',
  عمان: 'عُمَان', عماني: 'عُمَانِي', العماني: 'العُمَانِي', عمانيه: 'عُمَانِيَّة', العمانيه: 'العُمَانِيَّة', قريات: 'قُرَيَّات',
  // 3.24: bare «قطر» is left alone (the country); a diameter is marked from its context (spoken-extras.js)
  المقام: 'المَقَام', المميز: 'المُمَيِّز', القطر: 'القُطْر',
};
export const KEEP = Object.fromEntries(Object.entries(KEEP_WORDS).map(([k, v]) => [wordKey(k), v]));

// ---------------------------------------------------------------- numbers in words

const ONES = ['صفر', 'واحد', 'اثنين', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة',
  'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS = ['', '', 'عشرين', 'ثلاثين', 'أربعين', 'خمسين', 'ستين', 'سبعين', 'ثمانين', 'تسعين'];
const HUNDREDS = ['', 'مئة', 'مئتين', 'ثلاث مئة', 'أربع مئة', 'خمس مئة', 'ست مئة', 'سبع مئة', 'ثمان مئة', 'تسع مئة'];
const FEW = ['', '', '', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع', 'عشر'];

function below1000(n) {
  const h = Math.floor(n / 100); const rest = n % 100;
  const parts = [];
  if (h) parts.push(HUNDREDS[h]);
  if (rest) parts.push(rest < 20 ? ONES[rest] : rest % 10 ? `${ONES[rest % 10]} و${TENS[Math.floor(rest / 10)]}` : TENS[rest / 10]);
  return parts.join(' و');
}

function scaled(n, one, two, plural) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n <= 10) return `${FEW[n]} ${plural}`;
  return `${below1000(n)} ${one}`;
}

/** 23 → «ثلاثة وعشرين», 2026 → «ألفين وستة وعشرين» (the counting form, no case endings). */
export function numberWords(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 0 || n >= 1e9) return String(value);
  if (n < 1000) return n === 0 ? ONES[0] : below1000(n);
  const m = Math.floor(n / 1e6); const k = Math.floor((n % 1e6) / 1000); const r = n % 1000;
  const parts = [];
  if (m) parts.push(scaled(m, 'مليون', 'مليونين', 'ملايين'));
  if (k) parts.push(scaled(k, 'ألف', 'ألفين', 'آلاف'));
  if (r) parts.push(below1000(r));
  return parts.join(' و');
}

const digitByDigit = (s) => [...s].map((d) => ONES[Number(d)]).join(' ');

/** Every number in the text written out in words, the same way every time. */
export function numbersToWords(text) {
  return String(text || '')
    // times: «10:30» عشرة ونص, «8:15» ثمانية وربع
    .replace(/(?<![\d:])(\d{1,2}):(\d{2})(?![\d:])/g, (m, h, mm) => {
      const hw = numberWords(Number(h));
      const mi = Number(mm);
      if (mi === 0) return hw;
      if (mi === 30) return `${hw} ونص`;
      if (mi === 15) return `${hw} وربع`;
      return `${hw} و${numberWords(mi)}`;
    })
    // a long code or phone number, or a number with leading zeros (the «05» in 0.05): digit by digit
    .replace(/\d{10,}|(?<!\d)0\d+/g, (d) => digitByDigit(d))
    .replace(/\d+/g, (d) => numberWords(Number(d)));
}

// ---------------------------------------------------------------- the whole preparation

const EMOJI = /[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}✓✔✖]/gu;

function sayWord(w, mine) {
  const plain = stripMarks(w);
  // the teacher's own correction wins, exactly as he wrote it
  if (mine && Object.keys(mine).length) {
    const his = applyLexicon(plain, mine, {});
    if (his !== plain) return his;
  }
  const kept = applyLexicon(plain, {}, KEEP);
  if (kept !== plain) return kept;
  // the dictionary still turns English names into Arabic sounds; its vowels are dropped
  return stripMarks(applyLexicon(plain, {}));
}

/**
 * The text a voice should read.
 * @param {string} text what Khalfoun says (the bubble's text, maybe with Claude's tashkeel)
 * @param {Record<string, string>} [lexicon] the teacher's corrections (key: wordKey(word))
 */
export function prepareForTTS(text, lexicon = {}) {
  let t = expandShortForms(spokenExtras(String(text || '')))
    .replace(/\[\s*(?:gesture|look)\s*:[^\]]*\]\s*/gi, ' ') // 3.19 body tags are never read out
    .replace(/\[[a-z]+\]\s*/gi, ' ')
    .replace(/\((?:قول|اكتب|مثلاً|مثلا)[^)]*\)/g, ' ');
  t = spokenMath(t.replace(/\r/g, '').replace(/[ \t]*\n[ \t\n]*/g, ' \u0001 ')); // paragraphs survive spokenMath
  t = t.replace(EMOJI, ' ').replace(/[«»"“”*#_~|<>`^\\{}[\]]/g, ' ');
  t = numbersToWords(t);
  t = t.replace(/[\p{L}\p{M}]+/gu, (w) => (/[؀-ۿA-Za-z]/.test(w) ? sayWord(w, lexicon) : w));
  t = restoreDiameter(pausal(t));
  return t.replace(/[ \t]+/g, ' ').replace(/ ([،,.!?؟…:؛])/g, '$1').replace(/([،,])(?:\s*[،,])+/g, '$1').replace(/\s*\u0001\s*/g, '\n').replace(/\n{2,}/g, '\n').replace(/^\n+|\n+$/g, '').trim();
}

// ---------------------------------------------------------------- how a reply is sent to a voice

const SENTENCE_END = /(?<=[.!?؟…])\s+/;

function splitLong(s, max) {
  if (s.length <= max) return [s];
  const out = [];
  let cur = '';
  for (const sentence of s.split(SENTENCE_END)) {
    const pieces = sentence.length <= max ? [sentence] : sentence.split(' ').reduce((acc, w) => {
      const last = acc[acc.length - 1];
      if (last !== undefined && `${last} ${w}`.length <= max) acc[acc.length - 1] = `${last} ${w}`; else acc.push(w);
      return acc;
    }, []);
    for (const p of pieces) {
      if (!cur) cur = p;
      else if (`${cur} ${p}`.length <= max) cur = `${cur} ${p}`;
      else { out.push(cur); cur = p; }
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * A prepared reply cut into as few requests as the voice allows: the first short sentence alone
 * (so he starts talking at once), then whole paragraphs together up to `max` characters.
 * Never cut at «،». One request = one even tune.
 */
export function voiceChunks(text, { max = 1500, firstAlone = true, firstMax = 120 } = {}) {
  let rest = String(text || '').trim();
  if (!rest) return [];
  const out = [];
  if (firstAlone) {
    const m = /^[^\n]*?[.!?؟…](?=\s)/.exec(rest);
    if (m && m[0].length <= firstMax && rest.length > m[0].length + 1) {
      out.push(m[0].trim());
      rest = rest.slice(m[0].length).trim();
    }
  }
  let cur = '';
  for (const para of rest.split(/\n+/).map((p) => p.trim()).filter(Boolean)) {
    for (const piece of splitLong(para, max)) {
      if (!cur) cur = piece;
      else if (`${cur}\n${piece}`.length <= max) cur = `${cur}\n${piece}`;
      else { out.push(cur); cur = piece; }
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** How much one request may carry, by voice service. */
export const CHUNK_MAX = { azure: 1500, gemini: 4000, elevenlabs: 2500, offline: 240, audar: 200 }; // offline: a sentence or two at a time, so the first is heard at once
