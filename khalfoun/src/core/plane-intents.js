// What the teacher says about the coordinate plane, understood on the spot (no Claude needed):
// «افتح المستوى الاحداثي»، «مستوى ثلاثي الابعاد»، «حدد النقطه ٢ و٣»، «ارسم مثلث (١،١) (٤،١) (١،٣)»،
// and, while the plane is on the screen: «اعكسه حول محور السينات»، «دوره ٩٠ درجه»، «كبره بمعامل ٢»،
// «اسحبه ٣ يمين و٢ فوق»، «ارسم ص = ٢س + ١»، «رجعه»، «امسح المستوى»، «سكر المستوى».

import { normalize, parseNumberToken } from './arabic.js';
import { spokenNumberAt, numberGoesOn, numberWord } from './quiz.js';
import { parse as readFunction } from './math-expr.js';

const FRACTIONS = new Map([['نص', 0.5], ['نصف', 0.5], ['ثلث', 1 / 3], ['ربع', 0.25], ['النص', 0.5], ['الثلث', 1 / 3], ['الربع', 0.25]]);
const LETTER_BACK = { ا: 'أ', ب: 'ب', ج: 'ج', د: 'د', ه: 'هـ', و: 'و', ز: 'ز', ح: 'ح', م: 'م', ن: 'ن', ل: 'ل', ك: 'ك' };

/** Normalized words; a minus before a number becomes «سالب», a decimal point «p» (normalize drops both). */
export function prepare(text) {
  const raw = String(text || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/(\d)\s*[.٫]\s*(\d)/g, '$1p$2')
    .replace(/(^|[\s(،,[=])[-−–]\s*(?=\d|س(?:[\s)،,]|$))/g, '$1 سالب '); // «-٣» and «ص = -س»
  return normalize(raw);
}

const SHAPE = '(?: (?:ال)?(?:شكل|مثلث|مربع|مستطيل|نقطه))?'; // «اعكس المثلث …»
const NUM = '(?:سالب |ناقص )?(?:\\d+(?:p\\d+)?|[\\u0600-\\u06ff]+)';
/** One number as said («سالب ٣»، «٢p5»، «خمسه»، «نص»), or null. */
export function numberOf(tok) {
  if (!tok) return null;
  const neg = /^(?:سالب|ناقص) /.test(tok);
  const t = tok.replace(/^(?:سالب|ناقص) /, '');
  let v = /^\d+(?:p\d+)?$/.test(t) ? Number(t.replace('p', '.')) : (FRACTIONS.get(t) ?? parseNumberToken(t));
  if ((v === null || v === undefined) && /^و./.test(t)) v = FRACTIONS.get(t.slice(1)) ?? parseNumberToken(t.slice(1)); // «وثلاثه»
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  if (neg) v = -v;
  return v;
}

/** Every number in the words, in order (for «(١،١) (٤،١) (١،٣)»). */
export function numbersIn(t) {
  const out = [];
  const re = new RegExp(NUM, 'g');
  let m;
  while ((m = re.exec(t))) { const v = numberOf(m[0]); if (v !== null) out.push(v); }
  return out;
}

/** The words are one number and nothing more: its value, else null. */
const wholeNumber = (words) => { const w = String(words).trim().split(' '); const n = spokenNumberAt(w); return n && n.end === w.length ? n.value : null; };

const pairs = (nums, k = 2) => { const out = []; for (let i = 0; i + k - 1 < nums.length; i += k) out.push(k === 3 ? { x: nums[i], y: nums[i + 1], z: nums[i + 2] } : { x: nums[i], y: nums[i + 1] }); return out; };

/** «حول النقطه (١، ١)» / «حول نقطه الاصل»: the centre, or undefined for the origin. */
function centreOf(t) {
  const m = new RegExp(`(?:حول|مركزه|مركزها|مركز) (?:ال)?نقطه (${NUM}) (?:و )?(${NUM})`).exec(t);
  if (m) { const x = numberOf(m[1]); const y = numberOf(m[2]); if (x !== null && y !== null) return { x, y }; }
  return undefined;
}

/**
 * @param {string} text what he said (raw)
 * @param {{open?: boolean, mode?: '2d'|'3d'}} [o] open: the plane is on the screen
 */
export function parsePlane(text, o = {}) {
  const raw = String(text || '');
  const t = prepare(raw).replace(/^يا خلفون /, '').replace(/ يا خلفون$/, '');
  if (!t) return null;
  const PLANE = '(?:ال)?(?:مستوي|مستوى) (?:ال)?احداثي';
  // open it
  if (new RegExp(`^(?:افتح|ارسم|طلع|اعرض|وريني|ورني|سو|سوي)? ?(?:لي |لنا )?(?:${PLANE}|(?:ال)?محاور(?: (?:ال)?احداثيه)?|(?:ال)?احداثيات|(?:ال)?فضاء) ?(?:ال)?(?:ثلاثي|ثلاثيه|ثلاثي (?:ال)?ابعاد|ثلاثيه (?:ال)?ابعاد|بالابعاد (?:ال)?ثلاثه|3د|3d)$`).test(t)) return { op: 'open', mode: '3d' };
  if (new RegExp(`^(?:افتح|ارسم|طلع|اعرض|وريني|ورني|سو|سوي)? ?(?:لي |لنا )?(?:${PLANE}(?: (?:ال)?ثنائي(?: (?:ال)?ابعاد)?)?|(?:ال)?محاور (?:ال)?احداثيه)$`).test(t)) return { op: 'open', mode: '2d' };
  // points: «حدد النقطه ٢ و ٣»، «عين النقطه ا (٢، ٣)»، «حدد النقاط (١،٢) (٣،٤)»
  const pm = /^(?:حدد|عين|ارسم|حط|ضع|مثل|ورني|وريني)(?: لي)? (?:ال)?(?:نقطه|نقاط|النقطتين|نقطتين)(?: ([؀-ۿ]))? (.*)$/.exec(t);
  if (pm) {
    const nums = numbersIn(pm[2]);
    const k = o.mode === '3d' || nums.length === 3 ? 3 : 2;
    const pts = pairs(nums, k);
    if (pts.length) {
      if (pm[1] && pts.length === 1 && LETTER_BACK[pm[1]]) pts[0].label = LETTER_BACK[pm[1]];
      return { op: 'points', points: pts, mode: k === 3 ? '3d' : o.mode || '2d' };
    }
  }
  // shapes: «ارسم مثلث رؤوسه (١،١) (٤،١) (١،٣)»، «ارسم مربع على المستوى»
  const sm = /^(?:ارسم|سو|سوي|حط|مثل)(?: لي)? (مثلث|مربع|مستطيل|شكل رباعي|رباعي|متوازي اضلاع|شكل)(?: (.*))?$/.exec(t);
  const smPts = sm ? pairs(numbersIn(sm[2] || '')) : [];
  // with the plane closed only a shape given by its corners («رؤوسه (١،١) …»): «ارسم مربع طوله ٤» is a drawing for Claude
  if (sm && (o.open || /مستوي|احداثي/.test(sm[2] || '') || smPts.length >= 3)) {
    const pts = smPts;
    const kind = { مثلث: 'triangle', مربع: 'square', مستطيل: 'rectangle' }[sm[1]] || 'polygon';
    if (pts.length >= 3 || (!pts.length && kind !== 'polygon')) return { op: 'shape', kind, points: pts };
  }
  // a curve: «ارسم ص = ٢س + ١» on the plane (the words are kept raw: normalize drops = + ^)
  const fm = /(?:^|\s)ص\s*(?:=|يساوي|تساوي)\s*(.+)$/.exec(raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
  if (fm && o.open && /^(?:ارسم|مثل|ارسملي|ورني|وريني)/.test(t)) {
    const expr = fm[1].trim().replace(/[؟?.]+$/, '');
    try { readFunction(expr); } catch { return null; } // not clear («جا س/٢»): Claude reads the sentence
    return { op: 'function', expr };
  }
  if (!o.open) return null;
  // ---- only while the plane is on the screen
  // reflection
  const rf = new RegExp(`^(?:اعكس|اعكسه|اعكسها|انعكاس|عكس|اعمل انعكاس|سو انعكاس)${SHAPE} (?:حول|في|على|علي|بالنسبه ل|بالنسبه الى) (.+)$`).exec(t);
  if (rf) {
    const w = rf[1];
    let line = null;
    if (/محور (?:ال)?سينات|محور س$|^(?:ال)?سينات/.test(w)) line = 'x';
    else if (/محور (?:ال)?صادات|محور ص$|^(?:ال)?صادات/.test(w)) line = 'y';
    else if (/نقطه (?:ال)?اصل|^(?:ال)?اصل/.test(w)) line = 'origin';
    else if (/(?:^| )ص (?:يساوي |تساوي )?(?:سالب|ناقص) س$/.test(w)) line = 'y=-x';
    else if (/(?:^| )ص (?:يساوي |تساوي )?س$/.test(w)) line = 'y=x';
    else { // only «س = a number»: «ص = س + ٢» is another line (Claude's)
      const m = /^(?:(?:ال)?(?:مستقيم|خط|محور) )?(?:(?:الذي|اللي) )?(?:معادلته )?(س|ص) (?:يساوي |تساوي )?(.+)$/.exec(w); const v = m ? wholeNumber(m[2]) : null;
      if (v !== null) line = m[1] === 'س' ? { x: v } : { y: v };
    }
    if (line) return { op: 'transform', T: { kind: 'reflect', line } };
  }
  // rotation: «دوره ٩٠ درجه عكس عقارب الساعه حول النقطه ١ ١»، «دوره ربع لفه»
  const rt = new RegExp(`^(?:دور|دوره|دورها|دوران|لف|لفه|لفها)${SHAPE} (?:بزاويه |بمقدار )?(.+?) درجه|^(?:دور|دوره|دورها|لفه|لفها)${SHAPE} (ربع|نص|نصف) لفه`).exec(t);
  if (rt) {
    let angle = rt[1] ? wholeNumber(rt[1]) : (rt[2] === 'ربع' ? 90 : 180);
    if (angle !== null) {
      // «مع / باتجاه / في اتجاه (حركه) عقارب الساعه»: clockwise; «عكس عقارب»: anticlockwise (the default)
      if (/عقارب/.test(t) && !/عكس/.test(t)) angle = -Math.abs(angle);
      return { op: 'transform', T: { kind: 'rotate', angle, ...(centreOf(t) ? { center: centreOf(t) } : {}) } };
    }
  }
  // dilation: «كبره بمعامل ٢»، «كبره مرتين»، «صغره للنص»
  const dl = new RegExp(`^(?:كبر|كبره|كبرها|صغر|صغره|صغرها|تمدد|تكبير|تصغير)${SHAPE} (?:بمعامل |معامل |بمقدار |ب|لل|ل)?(.+)$`).exec(t);
  if (dl) {
    const words = dl[1].split(' '); const by = spokenNumberAt(words);
    let k = /^(?:مرتين|ضعفين)(?: |$)/.test(dl[1]) ? 2 : by && !numberGoesOn(words, by.end) ? by.value : null; // («ثلاث مرات» is three)
    if (k !== null && k !== 0) {
      if (/^(?:صغر|صغره|صغرها|تصغير)/.test(t) && Math.abs(k) > 1) k = 1 / k; // «صغره ٢» means to half
      return { op: 'transform', T: { kind: 'dilate', k, ...(centreOf(t) ? { center: centreOf(t) } : {}) } };
    }
  }
  // translation: «اسحبه ٣ يمين و٢ فوق»، «انسحاب (٣، سالب ٢)»
  const tr = new RegExp(`^(?:اسحب|اسحبه|اسحبها|انسحاب|حرك|حركه|حركها|انقل|انقله|انقلها)${SHAPE} (?:بمقدار |ب)?(.+)$`).exec(t);
  // (it has to go on with a number: «انقل الجواب ٢ يمين» is the board's)
  if (tr && /^(?:سالب |ناقص )?(?:\d|واحد|اثنين|ثنتين|ثلاث|اربع|خمس|ست|سبع|ثمان|تسع|عشر|نص|ربع|ثلث)/.test(tr[1])) {
    const w = tr[1];
    let dx = 0; let dy = 0; let found = false; let clear = true;
    // «٣ يمين و وحدتين تحت»: each number with its direction, one after the other; a word that is not read makes it Claude's
    const words = w.split(' '); const one = /^(?:وحده|خطوه|مربع)$/; const two = /^(?:وحدتين|خطوتين|مربعين)$/;
    for (let i = 0; i < words.length && clear;) {
      if (found && words[i] === 'و') i += 1;
      const word = found && !one.test(words[i] || '') && !two.test(words[i] || '') && numberWord(words[i] || '')?.joined !== false ? (words[i] || '').replace(/^و(?=.)/, '') : words[i] || '';
      const n = spokenNumberAt([word, ...words.slice(i + 1)]);
      let v = n?.value ?? null; let j = n ? i + n.end : i;
      if (one.test(word) || two.test(word)) { v = two.test(word) ? 2 : 1; j = i + 1; } else if (n && /^(?:وحده|وحدات|خطوه|خطوات|مربعات|مربع)$/.test(words[j] || '')) j += 1;
      const to = /^(?:لل|ل|ال)?(يمين|يسار|فوق|تحت|اعلي|اسفل)$/.exec(words[j] || '')?.[1];
      if (v === null || !to) { // «لو سمحت» may follow; a number or a direction that was not read may not
        clear = !words.slice(i).some((q, k) => two.test(q.replace(/^و/, '')) || /(?:يمين|يسار|فوق|تحت|اعلي|اسفل)$/.test(q) || spokenNumberAt([q.replace(/^و(?=[\d؀-ۿ])/, '')]) || spokenNumberAt(words, i + k));
        break;
      }
      found = true; i = j + 1;
      if (to === 'يمين') dx += v; else if (to === 'يسار') dx -= v; else if (to === 'فوق' || to === 'اعلي') dy += v; else dy -= v;
    }
    if (found && !clear) return null;
    if (!found && wholeNumber(w) === null) { const n = numbersIn(w); if (n.length === 2 && !/فاصله/.test(w) && /^(?:انسحاب|اسحب|اسحبه|اسحبها)/.test(t)) { [dx, dy] = n; found = true; } }
    if (found) return { op: 'transform', T: { kind: 'translate', dx, dy } };
  }
  if (/^(?:رجعه|رجعها|رجع (?:ال)?(?:اصل|شكل)|تراجع عن (?:ال)?تحويل)$/.test(t)) return { op: 'undo' };
  if (/^(?:امسح|نظف) (?:ال)?(?:مستوي|مستوى|احداثيات)(?: (?:ال)?احداثي)?$/.test(t)) return { op: 'clear' };
  if (/^(?:سكر|اقفل|شيل|خلاص) (?:ال)?(?:مستوي|مستوى|محاور|احداثيات)(?: (?:ال)?احداثي)?$/.test(t)) return { op: 'close' };
  return null;
}
