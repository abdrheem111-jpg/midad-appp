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
  let t = omaniVoice(String(text ?? ''));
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

// 3.24 «روح عُمانية». Khalfoun doesn't swear: «والله» only as a greeting («هلا والله») or in surprise
// («لا والله؟!»), once a line; an oath by anything else, «أقسم» and «أحلف» are dropped. A «والله»
// that backs a fact becomes «صدق». And the few words from other Gulf dialects that slip in are said
// the Omani way. Whole words only; the bubble keeps what was written.
const W = (w) => new RegExp(`(^|[^${AR_LETTER}])${w}(?=$|[^${AR_LETTER}])`, 'gu');
const SWAPS = [['مو', 'مب'], ['وش', 'شو'], ['وايد', 'واجد'], ['تبي', 'تبا'], ['شلون', 'كيف']];

/** The Omani spoken form of one of Khalfoun's lines (oaths and dialect). */
export function omaniVoice(text) {
  let t = String(text ?? '');
  if (!t) return '';
  // oaths by anything but God, and the swearing verbs, go (with the comma after them); «اقسم على ٢» is «divide», an order of every maths lesson
  t = t.replace(new RegExp(`(^|[^${AR_LETTER}])(?:والنبي|وربي|وحياتك|وحياة [${AR_LETTER}]+|[أا]قسم(?: لكم?)? بالله(?: العظيم)?|[أا]قسم(?: لكم?)?(?= (?:والله|[إا]ن(?:ه|ها|هم|ي|نا)?)(?: |$))|أحلف(?: بالله)?|احلف(?: بالله)?)(?=$|[^${AR_LETTER}])[\\s،,]*`, 'gu'), '$1');
  // «والله» that isn't «هلا والله» or «لا والله» backs a fact: «صدق» says it without an oath
  t = t.replace(new RegExp(`(^|[^${AR_LETTER}])(هلا |لا )?والله(?=$|[^${AR_LETTER}])`, 'gu'), (all, pre, kept) => (kept ? all : `${pre}صدق`));
  // «هلا والله» more than once in a line: the later ones are a plain «هلا»
  let seen = false;
  t = t.replace(/(هلا |لا )والله/gu, (all, pre) => { if (!seen) { seen = true; return all; } return pre.trim(); });
  for (const [from, to] of SWAPS) t = t.replace(W(from), `$1${to}`);
  return t.replace(/[ \t]{2,}/g, ' ').trim();
}
