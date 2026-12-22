// Khalfoun 3.16: the live explanations by voice, without Claude. «اشرح لي حل ٢س + ٣ = ١١ بالميزان»،
// «اشرح الكسور بالخبز»، «اشرح ٣ × ٤ بالتمر»، «اشرح ٥ − ٨ على خط الاعداد»… → a scene kind and its data
// (core/live-scenes.js). And while a scene plays: «كمل / رجع / عيد / أسرع / أبطأ / وقف / سكر الشرح».
// Pure. The maths words go through spokenToMath (numbers said in words, «زائد», «سالب»…).

import { light, spokenToMath } from './spoken-math.js';
import { normalize } from './arabic.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const digits = (s) => String(s || '').replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/٫/g, '.');
/** Comparable letters (light), Western digits, the signs as the engine writes them. */
function prep(text) {
  return digits(light(text)).replace(/٪/g, '%').replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
    .replace(/[:؟?!،,]/g, ' ').replace(/^يا خلفون\s+/, '').replace(/\s+يا خلفون$/, '').replace(/\s+/g, ' ').trim();
}

const ASK = /^(?:ممكن |تقدر )?(?:اشرح|اشرحلي|اشرح لنا|وريهم|وريني|ورني|ورينا|فهمهم|فهمني|علمهم|علمني|وضح)(?:\s+لي|\s+لنا|\s+لهم)?(?:\s+كيف)?\s+/;
const VERB = /^(?:ممكن |تقدر )?(?:اشرح|اشرحلي|اشرح لنا|وريهم|وريني|ورني|ورينا|فهمهم|فهمني|علمهم|علمني|وضح|حل)(?:\s+لي|\s+لنا|\s+لهم)?(?:\s+كيف)?(?:\s+نحل|\s+حل)?\s+/;

const MARKS = {
  balance: /(?:^|\s)(?:بالميزان|علي الميزان|بميزان|بالكفتين|بالكفات)(?=\s|$)/,
  fraction: /(?:^|\s)(?:بالخبز|بالخبزه|بالرغيف|بالبيتزا|بالفطيره|بالكيك|بالكيكه)(?=\s|$)/,
  array: /(?:^|\s)(?:بالتمر|بالتمرات|بالتمور|بالتمره)(?=\s|$)/,
  numberline: /(?:^|\s)(?:علي|ب|في|علي ال)?\s?خط (?:ال)?اعداد(?=\s|$)/,
  place: /(?:^|\s)(?:(?:ال)?قيمه (?:ال)?منزليه|بالحزم|بالاعواد|منازل العدد)(?=\s|$)/,
  percent: /%|(?:^|\s)(?:بالميه|في الميه|بالمئه|(?:ال)?نسبه (?:ال)?مئويه|بالكاس|بالكوب|بالدله)(?=\s|$)/,
  area: /(?:^|\s)مساحه (?:ال)?(?:مستطيل|متوازي (?:ال)?اضلاع|مثلث)(?=\s|$)/,
  story: /(?:^|\s)(?:قصه|بقصه|القصه|كقصه)(?=\s|$)/,
};

/** The maths left once the request's own words are gone. */
function mathsOf(t, mark) {
  const rest = t.replace(mark, ' ').replace(VERB, '').replace(/(?:^|\s)(?:المعادله|المساله|العمليه|الكسر|العدد|للعدد)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  return { rest, maths: rest ? spokenToMath(rest) : null };
}

const FRACTION_WORDS = [[/(?:ثلاث|ثلاثه) ارباع/, '3/4'], [/ثلثين/, '2/3'], [/(?:^|\s)(?:نص|نصف)(?=\s|$)/, '1/2'], [/(?:^|\s)ثلث(?=\s|$)/, '1/3'], [/(?:^|\s)ربع(?=\s|$)/, '1/4']];

/**
 * @returns {{kind: 'balance', equation: string} | {kind: string, data: object} | null}
 */
export function parseLiveRequest(text) {
  const t = prep(text);
  if (!t || t.length > 160) return null;
  let m;
  // the balance: «حل … بالميزان» is enough; the rest need «اشرح / وريهم …»
  if (MARKS.balance.test(t) && VERB.test(t)) {
    const { rest, maths } = mathsOf(t, MARKS.balance);
    if (maths && maths.includes('=') && !/[<>]/.test(maths)) return { kind: 'balance', equation: maths };
    if (!rest || /^(?:ال)?معادلات$|^(?:ال)?معادله$|^حل (?:ال)?معادلات$/.test(rest)) return { kind: 'balance', equation: '2س + 3 = 11' };
    return null;
  }
  if (!ASK.test(t)) return null;
  // 5.13: «اشرح لي حل ٢س + ٣ = ١١»: he solves it with his own hands on the big board
  if (/=|يساوي|تساوي/.test(t) && !Object.values(MARKS).some((re) => re.test(t))) { const { maths } = mathsOf(t, MARKS.balance); if (maths && maths.split('=').length === 2 && /[xyسص]/.test(maths) && !/[<>^²³]|x.*y|y.*x/.test(maths)) return { kind: 'equation', equation: maths }; }
  if (MARKS.story.test(t)) {
    const s = story(text);
    if (s) return { kind: 'story', data: s };
  }
  if (MARKS.area.test(t)) {
    const shape = /مستطيل/.test(t) ? 'rect' : /متوازي/.test(t) ? 'parallelogram' : 'triangle';
    const def = { rect: [5, 3], parallelogram: [6, 4], triangle: [6, 4] }[shape];
    let b = def[0]; let h = def[1];
    if ((m = /قاعدته (\d+)/.exec(t))) b = Number(m[1]);
    if ((m = /(?:ارتفاعه|وارتفاعه) (\d+)/.exec(t))) h = Number(m[1]);
    if ((m = /(\d+) (?:في|\*|x) (\d+)/.exec(t))) { b = Number(m[1]); h = Number(m[2]); }
    return { kind: 'area', data: { shape, b, h } };
  }
  if (MARKS.fraction.test(t) || /(?:^|\s)(?:ال)?كسور(?=\s|$)/.test(t) && MARKS.fraction.test(t)) {
    let s = t;
    for (const [re, v] of FRACTION_WORDS) s = s.replace(re, ` ${v} `);
    s = s.replace(/(\d+) علي (\d+)/g, '$1/$2');
    const two = /(\d+)\s*\/\s*(\d+)\s*\+\s*(\d+)\s*\/\s*(\d+)/.exec(s);
    if (two && two[2] === two[4]) return { kind: 'fraction', data: { n: Number(two[1]), d: Number(two[2]), add: Number(two[3]) } };
    const one = /(\d+)\s*\/\s*(\d+)/.exec(s);
    return { kind: 'fraction', data: one ? { n: Number(one[1]), d: Number(one[2]) } : { n: 3, d: 4 } };
  }
  if (MARKS.array.test(t)) {
    const { maths } = mathsOf(t, MARKS.array);
    const p = maths && /^(\d+)\*(\d+)$/.exec(maths.replace(/\s/g, ''));
    return { kind: 'array', data: p ? { rows: Number(p[1]), cols: Number(p[2]) } : { rows: 3, cols: 4 } };
  }
  if (MARKS.numberline.test(t)) {
    const { maths } = mathsOf(t, MARKS.numberline);
    const p = maths && /^(-?\d+)((?:[+-]\d+)+)$/.exec(maths.replace(/\s/g, ''));
    if (!p) return null;
    return { kind: 'numberline', data: { start: Number(p[1]), steps: p[2].match(/[+-]\d+/g).map(Number) } };
  }
  if (MARKS.place.test(t)) {
    m = /(\d+)/.exec(t);
    return m ? { kind: 'place', data: { n: Number(m[1]) } } : null;
  }
  if (MARKS.percent.test(t)) {
    const p = /(\d+(?:\.\d+)?)\s*(?:%|بالميه|في الميه|بالمئه)/.exec(t) || /(\d+(?:\.\d+)?)/.exec(t);
    if (!p) return null;
    const of = /من (\d+(?:\.\d+)?)/.exec(t);
    return { kind: 'percent', data: { p: Number(p[1]), ...(of ? { of: Number(of[1]) } : {}) } };
  }
  return null;
}

/** «عند أحمد ٥ تمرات وأعطى سالم ٢» → {actors, item, start, events} (names as written). */
function story(text) {
  const s = digits(String(text || '').replace(/[ً-ْـ]/g, '')).replace(/[:؟?!،,.]/g, ' ').replace(/\s+/g, ' ');
  const m = /عند\s+(\S+)\s+(\d+)\s+(\S+)/.exec(s);
  if (!m) return null;
  const actors = [m[1]]; const events = [];
  const tail = s.slice(m.index + m[0].length);
  const re = /(?:^|\s)و?(?:[اأإ]?عط(?:ى|ي|ت|يت)\s+(\S+)\s+(\d+)|[اأ]كل(?:ت)?\s+(\d+)|[اأإ]شتر(?:ى|ي|ت)\s+(\d+))/g;
  let e;
  while ((e = re.exec(tail))) {
    if (e[1]) {
      const name = e[1].replace(/^ل(?=\S{3,})/, '');
      let to = actors.indexOf(name);
      if (to < 0) { actors.push(name); to = actors.length - 1; }
      events.push({ op: 'give', n: Number(e[2]), to });
    } else if (e[3]) events.push({ op: 'eat', n: Number(e[3]) });
    else events.push({ op: 'buy', n: Number(e[4]) });
  }
  if (!events.length) return null;
  return { actors, item: m[3].replace(/^و/, ''), start: Number(m[2]), events };
}

/**
 * While a scene plays. Works on normalized text (normalize(): ة→ه, ى→ي, أ→ا).
 * @returns {'next'|'back'|'replay'|'restart'|'faster'|'slower'|'pause'|'close'|null}
 */
export function liveControl(normalized) {
  const t = String(normalized || '').trim().replace(/^يا خلفون /, '').replace(/ (?:يا خلفون|لو سمحت|الله يخليك)$/, '').trim();
  if (!t || t.length > 40) return null;
  if (/^(?:كمل|التالي|بعدين|الخطوه الجايه|الخطوه التاليه|اللي بعده|بعده|يلا كمل|كمل الشرح|تابع)$/.test(t)) return 'next';
  if (/^(?:عيد|اعد) (?:من )?(?:البدايه|الاول)$|^(?:من الاول|من البدايه|ابدا من جديد|من جديد|عيد الشرح كله)$/.test(t)) return 'restart';
  if (/^(?:رجع|ارجع|السابق|رجع خطوه|ارجع خطوه|الخطوه السابقه|اللي قبل)$/.test(t)) return 'back';
  if (/^(?:عيد|عيدها|عيده|اعد|مره ثانيه|عيد الحركه|عيد الخطوه|كررها|كرر)$/.test(t)) return 'replay';
  if (/^(?:اسرع|اسرع شوي|بسرعه|سرع|سرعها|اسرع شوي بعد)$/.test(t)) return 'faster';
  if (/^(?:ابطا|ابطي|ابطا شوي|شوي شوي|علي مهلك|بشويش|بطي|بطء|على مهلك)$/.test(t)) return 'slower';
  if (/^(?:وقف|لحظه|استني|وقف شوي|اصبر|انتظر|استنا|(?:وقف|اوقف) (?:ال)?شرح)$/.test(t)) return 'pause';
  if (/^(?:سكر|اقفل|خلاص|شيل|بس|طفي) (?:ال)?(?:شرح|ميزان|عرض|بطاقه|كرت)$/.test(t)) return 'close';
  return null;
}

/** «سكرها»، «اقفله»: whatever came up last, one of his cards or a program (the page knows which). Normalized text. */
export const closesIt = (normalized) => /^(?:يا خلفون )?(?:سكر|اقفل|قفل|اغلق)(?:ه|ها)(?: (?:خلاص|الحين|يا خلفون|لو سمحت))*$/.test(String(normalized || '').trim());

const THEN = /^(?:و?ثم|و?بعدين|و?بعدها|و?بعده|و?عقب|و?عقبها)$/;
const WORK = /^(?:افتح|سكر|اقفل|قفل|شغل|روح|اكتب|اضغط|ابحث|دور|صغر|كبر|نزل|انزل|اطلع|احفظ|انسخ|الصق|حط|خذ|بدل|حول|وريني|اشرح|حل|ارسم|اعرب|فهمهم|وضح)(?:لي|ه|ها)?$/;

/**
 * 5.14: one sentence that is partly for the open card: «سكر الشرح وافتح الوورد»، «رجع خطوة وعيدها»،
 * «افتح الوورد وكمل الشرح». Its words for the card must never reach the program behind it («رجع خطوة»
 * there is Ctrl+Z in his document).
 * @param {string} text as said  @param {{playing?: boolean, it?: boolean}} c playing: an explanation is open;
 *   it: «سكرها» means a card of his, not a program
 * @returns {null | ({op: string} | {text: string})[]} in the order said; null: the sentence is not split
 */
export function cardOrder(text, { playing = false, it = false } = {}) {
  const raw = []; // («+» and «=» standing alone stay with the word before them)
  for (const w of String(text || '').trim().split(/\s+/)) { if (normalize(w)) raw.push(w); else if (raw.length) raw[raw.length - 1] += ` ${w}`; }
  const n = raw.map((w) => normalize(w));
  const from = /^يا$/.test(n[0] || '') && /^خلف[وا]ن$/.test(n[1] || '') ? 2 : 0;
  const card = (a, b) => { const x = n.slice(a, b).join(' ').replace(/^و(?=..)/, a > from ? '' : 'و'); return (playing && liveControl(x)) || (it && closesIt(x) ? 'close' : null); };
  const out = []; let at = from;
  for (;;) { // the card's words first, as many as there are
    let k = at + 1;
    for (; k <= n.length; k += 1) {
      if (k < n.length && !THEN.test(n[k]) && !/^و../.test(n[k]) && !/[،,.]$/.test(raw[k - 1])) continue;
      if (card(at, k)) break;
    }
    if (k > n.length) break;
    out.push({ op: card(at, k) });
    at = k; while (at < n.length && THEN.test(n[at])) at += 1;
    if (at >= n.length) return out.length > 1 ? out : null;
  }
  const words = (a, b) => raw.slice(a, b).join(' ').replace(/^و(?=..)/, a > from ? '' : 'و').replace(/[،,]$/, '');
  if (out.length) return WORK.test(words(at, at + 1) && normalize(words(at, at + 1))) ? [...out, { text: words(at, n.length) }] : null;
  // «افتح الوورد وكمل الشرح»: only when he names the explanation (words he wants written stay whole)
  if (playing && WORK.test(n[from])) for (let k = n.length - 1; k > from; k -= 1) {
    if (!/^و../.test(n[k]) && !THEN.test(n[k])) continue;
    const a = THEN.test(n[k]) ? k + 1 : k; const x = n.slice(a).join(' ').replace(/^و(?=..)/, '');
    const op = /(?:شرح|خطوه)$/.test(x) ? liveControl(x) : null;
    if (op) return [{ text: words(from, k) }, { op }];
  }
  return null;
}
