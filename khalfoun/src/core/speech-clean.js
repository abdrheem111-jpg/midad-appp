// 5.3 «صوت طبيعي»: what a voice must never read out, and the last tidy before any voice reads.
// Replies come from a chat model and often carry Markdown (bullets, bold, tables, links), web
// addresses, arrows, English short forms and the odd Latin word. Read as written, a bullet «-»
// became «ناقص», «f(x)» became «f إكس», a link was spelt letter by letter and a Latin word made
// the Arabic voice switch accent mid-sentence: exactly what a class hears as «روبوت».
//   • cleanForSpeech(): before the maths and numbers pass (Markdown, links, arrows, short forms,
//     answer letters «أ)», «-٥°», «٣ °س²»);
//   • sayLatin(): after the dictionary pass, any Latin left is said with Arabic letters
//     (one letter by its English name: «f» إف; capitals spelt: «HTML» إتش تي إم إل; a word roughly);
//   • tidySpoken(): no symbol a voice would read or stumble on, one mark of punctuation at a time.
// Only the voice uses this: the bubble shows the words as written. Pure text, no system calls.

const L = 'ء-ي';
const FEW_F = ['', 'وحدة', 'ثنتين', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع', 'عشر'];

/** English letter names, said the way an Omani class says them. */
export const LETTER_NAMES = {
  a: 'إيه', b: 'بي', c: 'سي', d: 'دي', e: 'إي', f: 'إف', g: 'جي', h: 'إتش', i: 'آي', j: 'جيه', k: 'كيه', l: 'إل', m: 'إم',
  n: 'إن', o: 'أو', p: 'بي', q: 'كيو', r: 'آر', s: 'إس', t: 'تي', u: 'يو', v: 'في', w: 'دبليو', x: 'إكس', y: 'واي', z: 'زِد',
};

/** Latin words a lesson often has, said as Arabic speakers say them (lower-case keys). */
const LATIN_WORDS = {
  desmos: 'ديزموس', geogebra: 'جيوجبرا', kahoot: 'كاهوت', quizizz: 'كويزيز', wordwall: 'وورد وول', canva: 'كانفا', padlet: 'بادلت',
  chatgpt: 'تشات جي بي تي', gemini: 'جيميناي', email: 'إيميل', online: 'أونلاين', link: 'لينك', app: 'آب', laptop: 'لابتوب',
  sin: 'ساين', cos: 'كوس', tan: 'تان', log: 'لوغ', ln: 'لوغاريتم طبيعي', max: 'ماكس', min: 'مين', mod: 'مود',
  yes: 'يس', no: 'نو', hello: 'هلو', hi: 'هاي', bye: 'باي', thanks: 'ثانكس', please: 'بليز', good: 'جود', great: 'جريت', super: 'سوبر',
  math: 'ماث', maths: 'ماثس', test: 'تست', quiz: 'كويز', level: 'ليفل', score: 'سكور', file: 'فايل', slide: 'سلايد', slides: 'سلايدز',
  wifi: 'واي فاي', 'wi-fi': 'واي فاي', 'e-mail': 'إيميل', youtube: 'يوتيوب', google: 'جوجل', windows: 'ويندوز', excel: 'إكسل', word: 'وورد',
};

// short forms with a full stop inside: read as words, before the stop is taken for a sentence end
const SHORT_FORMS = [
  [/(^|[^A-Za-z])e\.\s?g\.?(?![A-Za-z])/gi, '$1مثلاً'],
  [/(^|[^A-Za-z])i\.\s?e\.?(?![A-Za-z])/gi, '$1يعني'],
  [/(^|[^A-Za-z])etc\.?(?![A-Za-z])/gi, '$1وغيرها'],
  [/(^|[^A-Za-z])vs\.?(?![A-Za-z])/gi, '$1مقابل'],
  [/(^|[^A-Za-z])a\.m\.?(?![A-Za-z])/gi, '$1صباحاً'],
  [/(^|[^A-Za-z])p\.m\.?(?![A-Za-z])/gi, '$1مساءً'],
];

// «أ» as a choice is «أَلِف», which written bare reads as «ألْف» (a thousand): a mark keeps its place
// through the word pass (which drops vowels) and restoreChoices() writes it back with its vowels.
export const ALIF_MARK = '\uE011';
export const restoreChoices = (t) => String(t ?? '').replace(/\uE011/g, 'أَلِف');
const OPTION_NAMES = { أ: ALIF_MARK, ا: ALIF_MARK, ب: 'باء', ج: 'جيم', د: 'دال', ه: 'هاء', هـ: 'هاء', و: 'واو' };

/** A Markdown table row («| أ | ب |») as its cells with a short pause between them; a rule row goes. */
function tableRow(line) {
  if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)) return null;
  const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).filter(Boolean);
  return cells.join('، ');
}

/** «٥°» → «خمس درجات» (and «-٥°» → «سالب خمس درجات»); other counts keep «درجة». */
function degrees(sign, num) {
  const n = Number(String(num).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const minus = sign ? 'سالب ' : '';
  if (n === 1) return `${minus}درجة وحدة`;
  if (n === 2) return `${minus}درجتين`;
  if (n >= 3 && n <= 10) return `${minus}${FEW_F[n]} درجات`;
  return `${sign ? `${sign}` : ''}${num} درجة`;
}

/**
 * The reply without what a voice must not read: Markdown, links, arrows, English short forms.
 * Runs before the maths and number passes (they still see every digit and maths sign).
 * @param {string} text
 * @returns {string}
 */
export function cleanForSpeech(text) {
  let t = String(text ?? '');
  if (!t) return '';
  // code blocks are never read; inline code keeps its words
  t = t.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/`([^`\n]*)`/g, '$1');
  // links and pictures: the words of a link are said, its address never
  t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\((?:https?:|www\.|mailto:)[^)]*\)/gi, '$1');
  // a bare web or e-mail address is «الرابط» (said once, not twice after «الرابط»)
  t = t.replace(/(الرابط|رابط|الموقع|موقع|الإيميل|ايميل|إيميل)?(\s*[:：]?\s*)(?:https?:\/\/|www\.)[^\s<>«»"]+/giu, (m, word, gap) => (word ? word : `${gap.includes(':') ? ': ' : ' '}الرابط`));
  t = t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' الإيميل ');
  // line by line: headings, quotes, bullets and tables are layout, not words
  t = t.split('\n').map((line) => {
    if (/^\s*\|.*\|\s*$/.test(line) && (line.match(/\|/g) || []).length >= 3) return tableRow(line);
    return line
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s{0,3}>\s?/, '')
      .replace(/^\s*(?:[-*+•▪◦●○■□➤➢✔✓☐☑]|\d{1,2}\s*[-–]\s)\s+/u, '')
      .replace(/^\s*[-*_]{3,}\s*$/, '');
  }).filter((line) => line !== null).join('\n');
  // braces, and square brackets around Arabic words (not the «[happy]» / «[gesture: …]» tags read
  // later), go before the maths pass: «{س}» is the unknown «سين», not a bare letter
  t = t.replace(/[{}]/g, ' ').replace(/\[([^\]\nA-Za-z]*[ء-ي٠-٩\d][^\]\nA-Za-z]*)\]/g, ' $1 ');
  // bold and italics marks
  t = t.replace(/(\*\*|__)(?=\S)([^*_\n]+?)\1/g, '$2').replace(/(^|[\s(])[*_](?=\S)([^*_\n]+?)[*_](?=[\s).,،!?؟:]|$)/g, '$1$2');
  // arrows of a solution («⇐» in a right-to-left line points forward too) and equivalence
  t = t.replace(/\s*(?:⟺|⇔|↔|⟷)\s*/g, ' يكافئ ').replace(/\s*(?:⇐|⟸|←|⬅|⟵|↤)\s*/g, ' يعطي ').replace(/[↑↓⬆⬇]/g, ' ');
  // English short forms with dots, and a few signs
  for (const [re, to] of SHORT_FORMS) t = t.replace(re, to);
  t = t.replace(/\$\s?(\d[\d,.]*)/g, '$1 دولار').replace(/€\s?(\d[\d,.]*)|(\d[\d,.]*)\s?€/g, (m, a, b) => `${a || b} يورو`).replace(/£\s?(\d[\d,.]*)/g, '$1 جنيه');
  t = t.replace(/[$€£]/g, ' ');
  t = t.replace(/\s&\s|&/g, ' و ').replace(/(^|\s)[@#](?=[\p{L}\d])/gu, '$1');
  t = t.replace(/(^|[\s(=])~\s?(?=[\d٠-٩])/g, '$1تقريباً ');
  // answer choices «أ) ١٢» / «(ب)» said by the letter's name (never «(س + ج)»: an operation has no bracket of its own)
  t = t.replace(/\(([أبجده]|هـ)\)/gu, (m, l) => ` ${OPTION_NAMES[l]} `);
  t = t.replace(/(^|\n|[،:]\s*|(?<![+\-−×÷=*/^(]\s*)\s)([أبجده]|هـ)\)(?=\s)/gu, (m, pre, l) => `${pre}${OPTION_NAMES[l]}`);
  // degrees: small counts agree («خمس درجات»); «°م» / «°س» is Celsius (spoken-extras.js), but
  // «٣٠° س²» / «٤٥° + س» is an angle next to an unknown
  t = t.replace(/(^|[\s(=:،,])([−-])?([\d٠-٩]{1,4})\s*°/gu, (m, pre, sign, num, at, all) => {
    const after = all.slice(at + m.length);
    if (/^\s*[\d٠-٩]/.test(after)) return m; // ٥° ٣٠′
    if (/^\s*(?:[مسCF])(?![\p{L}\p{M}])/u.test(after) && !/^\s*[سص](?:[²³^]|\s*[+\-−=×])/.test(after)) return m;
    return `${pre}${degrees(sign, num)}`;
  });
  // a digit written against a one-letter unknown («٢ن» → «٢ ن»)
  t = t.replace(new RegExp(`([\\d٠-٩])([${L}])(?![${L}\\p{M}])`, 'gu'), '$1 $2');
  return t;
}

/** One Latin word in Arabic letters: a rough reading, better than a sudden English accent. */
function transliterate(word) {
  const w = word.toLowerCase();
  const rules = [
    [/^ph/, 'ف'], [/tion$/, 'شن'], [/sh/g, 'ش'], [/ch/g, 'تش'], [/th/g, 'ث'], [/ph/g, 'ف'], [/kh/g, 'خ'], [/gh/g, 'غ'],
    [/oo/g, 'و'], [/ee|ea/g, 'ي'], [/ck/g, 'ك'], [/qu/g, 'كو'], [/x/g, 'كس'],
  ];
  let s = w;
  for (const [re, to] of rules) s = s.replace(re, to);
  const MAP = { a: 'ا', b: 'ب', c: 'ك', d: 'د', e: 'ي', f: 'ف', g: 'ج', h: 'ه', i: 'ي', j: 'ج', k: 'ك', l: 'ل', m: 'م', n: 'ن', o: 'و', p: 'ب', q: 'ك', r: 'ر', s: 'س', t: 'ت', u: 'و', v: 'ف', w: 'و', y: 'ي', z: 'ز' };
  s = s.replace(/[a-z]/g, (c, i) => {
    // a vowel at the start of a word needs a carrier; «e» at the end is silent
    if ('aeiou'.includes(c) && i === 0) return c === 'a' ? 'ا' : c === 'u' || c === 'o' ? 'أو' : 'إي';
    if (c === 'e' && i === s.length - 1 && s.length > 2) return '';
    return MAP[c] || '';
  });
  return s.replace(/([اويى])\1+/g, '$1') || word;
}

/** Any Latin word still in a spoken line, said with Arabic letters. */
export function sayLatin(text) {
  return String(text ?? '').replace(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g, (w) => {
    const low = w.toLowerCase();
    if (LATIN_WORDS[low]) return LATIN_WORDS[low];
    if (w.length === 1) return LETTER_NAMES[low];
    if (/^[A-Z]{2,5}s?$/.test(w)) return [...w.replace(/s$/, '')].map((c) => LETTER_NAMES[c.toLowerCase()]).join(' ');
    return w.split(/[-']/).map((p) => (LATIN_WORDS[p.toLowerCase()] || (p.length === 1 ? LETTER_NAMES[p.toLowerCase()] : transliterate(p)))).join(' ');
  });
}

/**
 * The last tidy of a spoken line: nothing but words and the punctuation a voice pauses at, one
 * mark at a time («!!» «!», «؟!» «؟», «..» «.»), no mark alone at the start of a line.
 * @param {string} text
 */
export function tidySpoken(text) {
  return String(text ?? '')
    .replace(/[^\p{L}\p{M}\p{N}\s،,.!?؟:؛…\-\n\u0001]/gu, ' ')
    .replace(/(?<![\p{L}\p{N}])-+|-+(?![\p{L}\p{N}])/gu, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([،,.!?؟…:؛])/g, '$1')
    .replace(/([؟?])[!؟?.]+/g, '$1').replace(/!+[.!]*/g, '!').replace(/\.{4,}/g, '...').replace(/(?<!\.)\.\.(?!\.)/g, '.').replace(/([،,؛:])[.]/g, '.')
    .replace(/([،,؛:])(?:\s*[،,؛:])+/g, '$1')
    .replace(/(^|\n)[ \t]*[،,.!?؟:؛]+[ \t]*/g, '$1')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n')
    .trim();
}
