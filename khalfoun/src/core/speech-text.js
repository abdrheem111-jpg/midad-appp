// Text as a fluent Arabic teacher would read it aloud. Claude writes its replies with tashkeel
// (for the voice); the bubble shows them without it. Maths symbols are read as words
// («س² = ٩» → «سين تربيع يساوي ٩»), and a long reply is read in whole sentences, one after
// another without gaps (the next sentence's audio is fetched while this one plays).

const TASHKEEL = /[ً-ْٰـ]/g; // harakat, tanween, shadda, sukun, dagger alif, tatweel

/** «مَرْحَبًا» → «مرحبا» (for the bubble). */
export const stripTashkeel = (t) => String(t || '').replace(TASHKEEL, '');

const RAISED = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+', 'ⁿ': 'ن', 'ˣ': 'س' };
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const LETTER_NAMES = { س: 'سين', ص: 'صاد', ع: 'عين' };
// 5.3: the name of a one-letter unknown said after «سالب» (Latin letters are named later, by sayLatin)
const UNKNOWN_NAMES = { ...LETTER_NAMES, ن: 'نون', ق: 'قاف', م: 'ميم', ل: 'لام', ك: 'كاف', ب: 'باء', ج: 'جيم', د: 'دال', ه: 'هاء', ر: 'راء', ط: 'طاء', ف: 'فاء', ت: 'تاء', ح: 'حاء', ز: 'زاي', و: 'واو', ي: 'ياء', أ: 'ألف', ا: 'ألف' };

/** Powers in words, however they were written (س², س⁻², ^٢, ^(-٢), ^ن, ^(ن+١)): the sign inside belongs to the power. */
function sayPowers(text) {
  const t = text.replace(/[⁰¹²³⁴-⁹⁺⁻ⁿˣ]+/g, (m) => `^(${[...m].map((c) => RAISED[c]).join('')})`)
    .replace(/\^\s*(?:\(\s*([+−-]?)\s*(\d+(?:\.\d+)?)\s*\)|([+−-]?)(\d+(?:\.\d+)?))/g, (m, s1, n1, s2, n2) => {
      const sign = s1 || s2 || ''; const n = n1 ?? n2;
      if (!sign && (n === '2' || n === '3')) return n === '2' ? ' تربيع ' : ' تكعيب ';
      return ` أس ${/[−-]/.test(sign) ? 'سالب ' : ''}${n} `;
    });
  return t.replace(/\^\s*\(([^()]*)\)/g, (m, e) => (/\S\s*[+−\-×÷*/]/.test(e) ? ` أس قوس ${e.replace(/(?<=\S)\s*[−-]\s*/g, ' ناقص ')} سكّر القوس ` : ` أس ${e} `))
    .replace(/\^\s*(?=[\p{L}(√−-])/gu, ' أس ');
}

/**
 * Maths symbols and numbers → spoken Arabic words. Only touches symbols; ordinary words are
 * left as they are.
 */
export function spokenMath(text) {
  let t = String(text || '');
  t = t.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6F0)); // the voice reads Western digits most reliably (Persian digits too)
  t = t.replace(/(\d)[٫](\d)/g, '$1.$2').replace(/(?<![\d,.])\d{1,3}(?:,\d{3})+(?!\d)/g, (n) => n.replace(/,/g, '')); // ٣٫٥ → 3.5; 1,000,000 → 1000000
  // powers first («س^(-٢)»: the minus inside belongs to the power)
  t = sayPowers(t);
  t = t.replace(/(^|[\s(=])[−-](?=\d)/g, '$1سالب ');
  // 5.3: a unary minus before a one-letter unknown («ص = -س + ٢», «y = -x», «(-س)») is «سالب», and
  // the unknown is said by its name (a bare «-» left there was dropped by the last tidy: «ص = س»)
  t = t.replace(/(^|[\s(=])[−-]([ء-يa-z])(?![\p{L}\p{M}])/gu, (m, pre, l) => `${pre}سالب ${UNKNOWN_NAMES[l] || l}`);
  t = t.replace(/√\s*/g, ' جذر ').replace(/π/g, ' باي ').replace(/∞/g, ' ما لا نهاية ');
  // dates are not fractions: ١٥/٣/٢٠٢٦
  t = t.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, '$1 شهر $2 سنة $3');
  // fractions as people say them: ½ نص, ٣ ١/٢ = ثلاثة ونص, س/٢ س على ٢
  t = t.replace(/½/g, ' نص ').replace(/¼/g, ' ربع ').replace(/¾/g, ' ثلاثة أرباع ').replace(/⅓/g, ' ثلث ').replace(/⅔/g, ' ثلثين ');
  t = t.replace(/(\d+)\s+1\s*\/\s*2(?!\d)/g, '$1 ونص').replace(/(\d+)\s+1\s*\/\s*4(?!\d)/g, '$1 وربع').replace(/(\d+)\s+3\s*\/\s*4(?!\d)/g, '$1 وثلاثة أرباع');
  t = t.replace(/(\d+|[سصعxy])\s*\/\s*(\d+|[سصعxy])/g, '$1 على $2');
  // ٣٫٥ فاصلة — but «الساعة ٨.١٥» and «٩.٣٠ م» are times
  t = t.replace(/((?:الساعه|الساعة|الحصه|الحصة|من|الى|إلى|لين)\s*)(\d{1,2})\.(\d{2})(?!\d)/g, '$1$2:$3');
  t = t.replace(/(\d{1,2})\.(\d{2})(?=\s*(?:ص|م|صباح|مساء|الصبح|العصر|الظهر)(?![\p{L}]))/gu, '$1:$2');
  t = t.replace(/(\d)\.(\d)/g, '$1 فاصلة $2');
  t = t.replace(/(\d|(?<!\p{L})[سصع])\s*[%٪]/gu, '$1 بالمئة');
  t = t.replace(/(\d|(?<!\p{L})[سصع])\s*°/gu, '$1 درجة');
  // «٥! = ١٢٠» is the factorial; «يساوي ٥٦!» is only said with joy
  t = t.replace(/(\d+|(?<!\p{L})[نرسم])!(?=\s*[=×+\-−÷*/]|\s*على )/gu, ' مضروب $1 ');
  if (t.includes(' مضروب ')) t = t.replace(/(\d+|(?<!\p{L})[نرسم])!/gu, ' مضروب $1 '); // «٥!/٣!»
  t = t.replace(/≠/g, ' لا يساوي ').replace(/≥/g, ' أكبر من أو يساوي ').replace(/≤/g, ' أصغر من أو يساوي ').replace(/±/g, ' زائد أو ناقص ');
  t = t.replace(/(?<![=<>!])=(?![=>])/g, ' يساوي '); // every one: a sign dropped in silence is another equation
  t = t.replace(/(?<=[\d)ء-يa-z]\s*)>(?=\s?[\d(ء-يa-z])/gi, ' أكبر من ').replace(/(?<=[\d)ء-يa-z]\s*)<(?=\s?[\d(ء-يa-z])/gi, ' أصغر من ');
  t = t.replace(/[×✕]|(?<=\d\s?)\*(?=\s?\d)/g, ' ضرب ').replace(/÷/g, ' قسمة ');
  t = t.replace(/\+/g, ' زائد ').replace(/(?<=[\d)سصعxy]\s?)[−-](?=\s?[\d(سصعxy])|\s[−-]\s|−/g, ' ناقص ');
  t = t.replace(/(\d)([سصعxyأبج])(?![\p{L}])/gu, '$1 $2');
  // a lone س / ص / ع in an equation is read as the letter's name
  t = t.replace(/(^|[\s(\d«"])([سصع])(?=[\s)\d،,.؟?!:؛»"]|$)/g, (m, pre, l) => `${pre}${LETTER_NAMES[l]}`);
  t = t.replace(/(?<=(?<![\p{L}\p{M}])(?:سين|صاد|عين|لو|(?![وفبلك])[ء-ي])|[A-Za-z])(?=\d)|(?<=\d)(?=[A-Za-z])/gu, ' '); // «سين١», «أ٢»: two words, never one («و٣», «الـ٣» stay)
  t = t.replace(/[()]/g, ' ');
  return t.replace(/\s{2,}/g, ' ').trim();
}

/**
 * A reply cut into sentences for the Windows voice: each at most `max` characters, short pieces kept
 * together so it does not pause after every word.
 */
export function sentenceChunks(text, max = 240) {
  const parts = String(text || '').split(/(?<=[.!?؟…]|\n)\s+/).map((s) => s.trim()).filter(Boolean); // never at «،»: a comma is a breath
  const out = [];
  let cur = '';
  for (const p of parts) {
    if (!cur) { cur = p; continue; }
    if (cur.length < 60 || (cur + ' ' + p).length <= max * 0.6) cur = `${cur} ${p}`;
    else { out.push(cur); cur = p; }
  }
  if (cur) out.push(cur);
  // a single very long sentence is cut at spaces
  return out.flatMap((s) => {
    if (s.length <= max) return [s];
    const words = s.split(' ');
    const res = [];
    let c = '';
    for (const w of words) { if ((c + ' ' + w).length > max && c) { res.push(c); c = w; } else c = c ? `${c} ${w}` : w; }
    if (c) res.push(c);
    return res;
  });
}

/** Azure's Arabic voices, as the teacher chooses them in settings (the first is the default). */
export const VOICE_CHOICES = [
  { id: 'ar-SA-HamedNeural', label: 'حامد: سعودي، أوضح نطق ★' },
  { id: 'ar-OM-AbdullahNeural', label: 'عبدالله: عُماني' },
  { id: 'ar-AE-HamdanNeural', label: 'حمدان: إماراتي' },
  { id: 'ar-KW-FahedNeural', label: 'فهد: كويتي' },
  { id: 'ar-EG-ShakirNeural', label: 'شاكر: مصري' },
  { id: 'ar-SA-ZariyahNeural', label: 'زارية: سعودية' },
  { id: 'ar-OM-AyshaNeural', label: 'عائشة: عُمانية' },
  { id: 'ar-AE-FatimaNeural', label: 'فاطمة: إماراتية' },
];
export const VOICE_IDS = VOICE_CHOICES.map((v) => v.id);
