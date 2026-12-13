// 3.22: words that are fine in the bubble but sound broken in a voice. Synthetic voices read
// «همم» as a buzz, «…» at the end of a line as a hiccup or a long silence, «ههههه» letter by letter and «طيييب» as a
// stutter, which is exactly what a class hears as «يتقطع». Only the spoken copy is changed; the
// bubble keeps the words as written. Pure text.

const AR_LETTER = 'ء-ي';

/**
 * The spoken copy of a line: no thinking noises, no dots that a voice stumbles on, no laughter
 * spelt out, no stretched letters.
 * @param {string} text
 * @returns {string}
 */
export function speechHygiene(text) {
  let t = String(text ?? '');
  if (!t) return '';
  // laughter spelt out (ههههه, هههه): a voice reads every letter; the face already laughs
  t = t.replace(new RegExp(`(^|[^${AR_LETTER}])ه{3,}(?=$|[^${AR_LETTER}])`, 'gu'), '$1');
  // a thinking noise at the start of a line or after a full stop (همم، / امم… / ممم)
  t = t.replace(new RegExp(`(^|[\\n.!?؟]\\s*)(?:ه|ا)?م{2,}(?=$|[^${AR_LETTER}])[\\s،,.…]*`, 'gu'), '$1');
  // «…» or «...» trailing off at the end of a line: one clear full stop, never a stumble or a long
  // silence. In the middle of a line it stays: a voice reads it as a short dramatic pause («طبول...»)
  t = t.replace(/[ \t]*(?:…|\.{2,})+[ \t]*(?=\n|$)/gu, '.');
  // a letter held three times or more (طيييب، يااا): said once
  t = t.replace(new RegExp(`([${AR_LETTER}])\\1{2,}`, 'gu'), '$1');
  // tidy what was left: doubled stops, a stop or comma at the very start, extra spaces
  t = t.replace(/(?<!\.)([.!?؟])\s*\.(?!\.)/gu, '$1').replace(/^[\s،,.]+/u, '').replace(/[ \t]{2,}/g, ' ');
  return t.trim();
}
