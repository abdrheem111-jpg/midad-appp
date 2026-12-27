// Arabic text utilities shared by the brain (main process and renderer).
// Everything here is pure: no I/O, no globals.

const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
const TATWEEL = /ـ/g;
const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_INDIC = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Normalizes Arabic text so that spelling variants compare equal:
 * removes diacritics and tatweel, unifies alef/yaa/taa marbuta/hamza
 * forms, converts Eastern digits to Western, drops punctuation and
 * collapses whitespace.
 * @param {string} input
 * @returns {string}
 */
export function normalize(input) {
  if (typeof input !== 'string') return '';
  let s = input.replace(DIACRITICS, '').replace(TATWEEL, '');
  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_INDIC.indexOf(d)));
  s = s.toLowerCase();
  // Keep letters, digits and spaces; everything else becomes a space.
  s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

/** @param {string} input */
export function tokenize(input) {
  const n = normalize(input);
  return n ? n.split(' ') : [];
}

// Number words as they appear after normalize(); Omani/Gulf spoken forms included.
const NUMBER_WORDS = new Map([
  ['صفر', 0], ['واحد', 1], ['وحده', 1], ['اثنين', 2], ['ثنين', 2], ['اثنتين', 2],
  ['ثلاث', 3], ['ثلاثه', 3], ['اربع', 4], ['اربعه', 4], ['خمس', 5], ['خمسه', 5],
  ['ست', 6], ['سته', 6], ['سبع', 7], ['سبعه', 7], ['ثمان', 8], ['ثمانيه', 8], ['ثماني', 8],
  ['تسع', 9], ['تسعه', 9], ['عشر', 10], ['عشره', 10], ['عشرين', 20], ['ثلاثين', 30],
  ['اربعين', 40], ['خمسين', 50], ['ستين', 60], ['سبعين', 70], ['ثمانين', 80], ['تسعين', 90],
  ['مية', 100], ['ميه', 100], ['مايه', 100], ['مئه', 100],
  // 11-19 as spoken in Oman and the Gulf, plus common spellings of each.
  ['احدعش', 11], ['احداش', 11], ['حدعش', 11], ['حداش', 11], ['احدعشر', 11],
  ['اثنعش', 12], ['اثناش', 12], ['ثنعش', 12], ['اطنعش', 12], ['اثنعشر', 12],
  ['ثلطعش', 13], ['ثلاثطعش', 13], ['ثلتعش', 13], ['ثلاثتعش', 13],
  ['اربعطعش', 14], ['اربعتعش', 14], ['ربعطعش', 14],
  ['خمسطعش', 15], ['خمستعش', 15], ['خمسطاش', 15],
  ['سطعش', 16], ['ستطعش', 16], ['ستعش', 16],
  ['سبعطعش', 17], ['سبعتعش', 17],
  ['ثمنطعش', 18], ['ثمانطعش', 18], ['ثمنتعش', 18],
  ['تسعطعش', 19], ['تسعتعش', 19],
  // the same with their «ر» (the ear and Claude write it)
  ['ثلاثطعشر', 13], ['ثلاثتعشر', 13], ['ثلطعشر', 13], ['اربعطعشر', 14], ['اربعتعشر', 14], ['خمسطعشر', 15], ['خمستعشر', 15], ['سطعشر', 16], ['ستطعشر', 16], ['ستعشر', 16],
  ['سبعطعشر', 17], ['سبعتعشر', 17], ['ثمنطعشر', 18], ['ثمانطعشر', 18], ['ثمنتعشر', 18], ['تسعطعشر', 19], ['تسعتعشر', 19],
]);

/**
 * Reads a number from a single normalized token (digits or a number word).
 * @param {string} token
 * @returns {number|null}
 */
export function parseNumberToken(token) {
  if (!token) return null;
  if (/^\d+$/.test(token)) return Number(token);
  if (NUMBER_WORDS.has(token)) return NUMBER_WORDS.get(token);
  return null;
}

/**
 * Extracts a duration in minutes from free text such as
 * "بعد 5 دقايق", "بعد ربع ساعه", "بعد ساعتين", "بعد دقيقتين", "٣٠ ثانيه" (0.5), "دقيقتين ونص" (2.5).
 * @param {string} text normalized or raw text
 * @returns {number|null}
 */
export function parseMinutes(text) {
  const tokens = normalize(text).split(' ').filter(Boolean);
  const MIN = /^(دقيقه|دقايق|دقائق|دقيقا|دقيق|دقيقتين|دقايقين)$/;
  const HOUR = /^(ساعه|ساعات|ساعتين)$/;
  const SEC = /^(ثانيه|ثواني|ثانيتين)$/;
  // A fraction of an hour said with «و» after it: «ساعه ونص», «ساعتين وربع».
  const FRACTION = new Map([['ونص', 30], ['ونصف', 30], ['وربع', 15], ['وثلث', 20], ['و نص', 30], ['و ربع', 15], ['و ثلث', 20]]);

  // Reads a spoken number starting at token i: «٢٥», «خمسه», «خمسه وعشرين», «خمسه عشر».
  const numberAt = (i) => {
    const first = parseNumberToken(tokens[i]);
    if (first === null) return null;
    const next = tokens[i + 1] || '';
    if (first < 10 && next.startsWith('و')) {
      const spaced = next === 'و';
      const tens = parseNumberToken(spaced ? tokens[i + 2] : next.slice(1));
      if (tens !== null && tens >= 20 && tens % 10 === 0) return { n: first + tens, len: spaced ? 3 : 2 };
    }
    if (first < 10 && (next === 'عشر' || next === 'عشره')) return { n: first + 10, len: 2 };
    return { n: first, len: 1 };
  };

  let total = 0;
  let found = false;
  let joined = false;
  for (let i = 0; i < tokens.length; i += 1) {
    const w = tokens[i];
    let value = null;
    let unit = null;
    let len = 1;
    // Words that carry their own number.
    if (w === 'ساعتين') { value = 120; unit = 'h'; }
    else if (w === 'دقيقتين') { value = 2; unit = 'm'; }
    else if (w === 'ثانيتين') { value = 2 / 60; unit = 's'; }
    else if (/^(نص|نصف|ربع)$/.test(w) && tokens[i + 1] === 'دقيقه') { value = w === 'ربع' ? 0.25 : 0.5; unit = 'm'; len = 2; }
    else if ((w === 'ربع' || w === 'نص' || w === 'نصف' || w === 'ثلث') && HOUR.test(tokens[i + 1] || '')) {
      value = { ربع: 15, نص: 30, نصف: 30, ثلث: 20 }[w]; unit = 'h'; len = 2;
    } else if (w === 'ثلاث' && /^ارباع$/.test(tokens[i + 1] || '') && HOUR.test(tokens[i + 2] || '')) {
      value = 45; unit = 'h'; len = 3;
    } else {
      const num = numberAt(i);
      if (num) {
        const u = tokens[i + num.len] || '';
        if (MIN.test(u)) { value = num.n; unit = 'm'; len = num.len + 1; }
        else if (HOUR.test(u)) { value = num.n * 60; unit = 'h'; len = num.len + 1; }
        else if (SEC.test(u)) { value = num.n / 60; unit = 's'; len = num.len + 1; }
      } else if (w === 'ساعه') { value = 60; unit = 'h'; }
      else if (w === 'دقيقه') { value = 1; unit = 'm'; }
    }
    if (value === null) {
      if (joined) break; // «ساعه وروح»: the «و» did not start another part
      continue;
    }
    // «ساعه الا ربع» = 45, «ساعتين الا ربع» = 105, «ساعه ونص» = 90.
    if (unit === 'h') {
      const after = tokens[i + len] || '';
      const after2 = `${after} ${tokens[i + len + 1] || ''}`;
      if (FRACTION.has(after)) { value += FRACTION.get(after); len += 1; }
      else if (FRACTION.has(after2)) { value += FRACTION.get(after2); len += 2; }
      else if (after === 'الا' && ['ربع', 'ثلث'].includes(tokens[i + len + 1])) { value -= tokens[i + len + 1] === 'ربع' ? 15 : 20; len += 2; }
    }
    // «دقيقة ونص», «دقيقتين وربع»: half and a quarter of a minute
    if (unit === 'm') {
      const after = tokens[i + len] || '';
      const part = (x) => ({ نص: 0.5, نصف: 0.5, ربع: 0.25 })[x] || 0;
      const spaced = after === 'و' && tokens[i + len + 2] !== 'ساعه' && tokens[i + len + 2] !== 'دقيقه' ? part(tokens[i + len + 1]) : 0;
      const joinedPart = after.startsWith('و') && !/^(ساعه|دقيقه)$/.test(tokens[i + len + 1] || '') ? part(after.slice(1)) : 0;
      if (spaced) { value += spaced; len += 2; } else if (joinedPart) { value += joinedPart; len += 1; }
    }
    total += value;
    found = true;
    i += len - 1;
    // «ساعه و عشر دقايق»: keep adding the parts joined by «و».
    joined = true;
    if (tokens[i + 1] === 'و') i += 1;
    else if (tokens[i + 1] && tokens[i + 1].startsWith('و') && tokens[i + 1].length > 1) {
      tokens[i + 1] = tokens[i + 1].slice(1);
    } else break;
  }
  return found && total > 0 ? total : null;
}

/**
 * The minutes said right after the hour: «وعشر», «وخمس وعشرين دقيقه», «ونص الا خمس», «الا ربع».
 * @returns {{minutes: number, found: boolean}|null} null: something was said there that cannot be read for sure
 */
function minutesAfter(tokens, i) {
  if (/^(الصبح|الصباح|صباحا|الفجر|الظهر|العصر|المغرب|المسا|المساء|مساء|الليل|بالليل|ص|م)$/.test(tokens[i] || '')) i += 1;
  let minutes = 0;
  let found = false;
  for (;;) {
    const w = tokens[i] || '';
    const less = w === 'الا';
    if (!less && !w.startsWith('و')) break;
    let at = less || w === 'و' ? i + 1 : i;
    const part = at === i ? w.slice(1) : tokens[at] || '';
    at += 1;
    let n = { نص: 30, نصف: 30, النص: 30, ربع: 15, ثلث: 20, دقيقه: 1, دقيقتين: 2 }[part] ?? null;
    if (n === null) {
      n = parseNumberToken(part);
      if (n === null || n > 59) { if (less) return null; break; } // «وافتح …», «والاجتماع»: another part of the sentence
      if (n < 10 && /^عشره?$/.test(tokens[at] || '')) { n += 10; at += 1; } else if (n < 10 && (tokens[at] || '').startsWith('و')) {
        const apart = tokens[at] === 'و';
        const tens = parseNumberToken(apart ? tokens[at + 1] : tokens[at].slice(1));
        if (tens !== null && tens >= 20 && tens < 60 && tens % 10 === 0) { n += tens; at += apart ? 2 : 1; }
      }
      if (/^(دقيقه|دقايق|دقائق)$/.test(tokens[at] || '')) at += 1;
      else if (/^(?:اثنين|ثنين)$/.test(part)) break; // «الساعه ٨ واثنين»: Monday
      else if (n <= 12 && n !== 5 && n !== 10) return null; // «الساعه ٧ و٨»: two hours, or eight minutes?
    }
    minutes += less ? -n : n;
    found = true;
    i = at;
  }
  return minutes < 60 && minutes > -60 ? { minutes, found } : null;
}

/**
 * Reads a clock time from free text: «الساعه 5», «الساعه خمس ونص العصر»,
 * «بكره الساعه ٧ الصبح», «الساعه 4:30», «الساعه سبعه الا ربع».
 * Returns {hour (0-23 or 1-12 when no period), minute, period, dayOffset} or null.
 * @param {string} text
 */
export function parseClock(text) {
  const t = ` ${normalize(text)} `;
  const dayOffset = / بعد (بكره|باكر|بكرا) /.test(t) ? 2 : / (بكره|باكر|بكرا|غدا|بكرة) /.test(t) ? 1 : 0;
  let hour = null;
  let minute = 0;
  let spoken = false; // the minutes were read right after the hour
  const colon = /(?:^|\s)(\d{1,2})\s+(\d{2})(?:\s|$)/.exec(String(text).replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d))).replace(/[:.]/g, ' '));
  const tokens = t.trim().split(' ');
  const at = tokens.findIndex((w) => w === 'الساعه' || w === 'ساعه' || w === 'الساعة');
  if (at >= 0) {
    hour = parseNumberToken(tokens[at + 1]);
    if (hour === null && tokens[at + 1] === 'وحده') hour = 1;
    if (hour === null && tokens[at + 1] === 'ثنتين') hour = 2;
    if (hour === null) {
      const two = `${tokens[at + 1] || ''} ${tokens[at + 2] || ''}`;
      const m = /^(\d+) (\d+)$/.exec(two);
      if (m) { hour = Number(m[1]); minute = Number(m[2]); }
    } else if (/^\d{2}$/.test(tokens[at + 2] || '') && Number(tokens[at + 2]) < 60) {
      minute = Number(tokens[at + 2]);
    } else {
      const said = minutesAfter(tokens, at + 2);
      if (!said) return null; // «٩ إلا شوي», «٧ و٨»: asked, never guessed
      if (hour <= 23 && said.minutes < 0) { hour = hour === 1 ? 12 : (hour + 23) % 24; said.minutes += 60; }
      minute = said.minutes;
      spoken = said.found;
    }
  }
  if (hour === null && colon && / (الساعه|ساعه) /.test(t)) { hour = Number(colon[1]); minute = Number(colon[2]); }
  if (hour === null || hour > 23 || minute > 59) return null;
  if (spoken) { /* «٧ وعشر», «٨ ونص إلا خمس» */ }
  else if (/ (و نص|ونص|والنص|و نصف|ونصف) /.test(t)) minute = 30;
  else if (/ (و ربع|وربع) /.test(t)) minute = 15;
  else if (/ (و ثلث|وثلث) /.test(t)) minute = 20;
  else if (/ الا ربع /.test(t)) { hour = (hour + 23) % 24; minute = 45; }
  else if (/ الا ثلث /.test(t)) { hour = (hour + 23) % 24; minute = 40; }
  let period = null;
  if (/ (الصبح|الصباح|صباحا|صباح|الفجر|فجر|ص) /.test(t)) period = 'am';
  else if (/ (الظهر|ظهر|الظهريه) /.test(t)) period = 'noon';
  else if (/ (العصر|عصر|المغرب|مغرب|المسا|المساء|مساء|مسا|م|العشا|العشاء) /.test(t)) period = 'pm';
  else if (/ (الليل|بالليل|ليل) /.test(t)) period = 'night';
  // «يوم الثلاثاء»: the next such weekday
  const WD = { الاحد: 0, الاثنين: 1, الاتنين: 1, الثلاثاء: 2, الثلاثا: 2, الاربعاء: 3, الاربعا: 3, الثلوث: 2, الربوع: 3, الخميس: 4, الجمعه: 5, السبت: 6 };
  const wdWord = t.trim().split(' ').find((w) => w in WD);
  const weekday = wdWord !== undefined ? WD[wdWord] : null;
  return weekday === null ? { hour, minute, period, dayOffset } : { hour, minute, period, dayOffset, weekday };
}

/**
 * The exact moment a parsed clock time refers to, after `now`. Without a
 * period, the next time the clock shows that hour is chosen.
 * @param {{hour: number, minute: number, period: string|null, dayOffset: number}} c
 * @param {number} now
 * @returns {number} epoch milliseconds
 */
export function clockToTime(c, now) {
  const base = new Date(now);
  if (Number.isInteger(c.weekday)) {
    // The coming «الثلاثاء»; today only if that time is still ahead.
    let h = c.hour;
    if (h <= 12) {
      if (c.period === 'am') h = h === 12 ? 0 : h;
      else if (c.period === 'pm' || c.period === 'noon') h = h === 12 || (h > 9 && c.period === 'noon') ? h : h + 12; // «١٢ إلا ربع الظهر» is 11:45
      else if (c.period === 'night') h = h === 12 ? 0 : h <= 4 ? h : h + 12;
      else h = h >= 7 && h <= 11 ? h : h === 12 ? 12 : h + 12;
    }
    let add = (c.weekday - base.getDay() + 7) % 7;
    const at = (n) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + n, h, c.minute, 0, 0).getTime();
    if (at(add) <= now + 30000) add += 7;
    return at(add);
  }
  const at = (h, extraDays = 0) => {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + c.dayOffset + extraDays, h, c.minute, 0, 0);
    return d.getTime();
  };
  let h = c.hour;
  if (h <= 12 && c.period) {
    if (c.period === 'am') h = h === 12 ? 0 : h;
    else if (c.period === 'noon') h = h <= 4 ? h + 12 : h === 12 ? 12 : h;
    else if (c.period === 'pm') h = h === 12 ? 12 : h + 12;
    else if (c.period === 'night') h = h === 12 ? 0 : h <= 4 ? h : h + 12;
  }
  if (h > 12 || c.period || h === 0) {
    let t = at(h);
    if (t <= now + 30000) t = at(h, 1);
    return t;
  }
  // No period: «الساعه 5» → the next 5 o'clock, morning or afternoon.
  if (c.dayOffset > 0) return at(h >= 7 && h <= 11 ? h : h === 12 ? 12 : h + 12);
  const options = [at(h), at(h === 12 ? 0 : h + 12), at(h, 1)].filter((t) => t > now + 30000);
  return Math.min(...options);
}

/**
 * True when the space-padded normalized text contains the normalized phrase as whole words.
 * @param {string} paddedText text already normalized and wrapped in single spaces
 * @param {string} normalizedPhrase
 */
export function hasPhrase(paddedText, normalizedPhrase) {
  return paddedText.includes(` ${normalizedPhrase} `);
}

/** Converts Western digits to Arabic-Indic digits for display. */
export function toArabicDigits(value) {
  return String(value).replace(/\d/g, (d) => ARABIC_INDIC[Number(d)]);
}
