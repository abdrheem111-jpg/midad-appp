// What the teacher says about 3D solids, understood on the spot (no Claude needed):
// «ارسم مكعب طول ضلعه ٤»، «ارسم متوازي مستطيلات ٣ في ٤ في ٥»، «ارسم اسطوانه نصف قطرها ٢ وارتفاعها ٥»،
// and, while a solid is on the screen: «افرد المجسم»، «رجعه»، «دوره»، «احسب الحجم»، «سكر المجسم».

import { normalize, parseNumberToken } from './arabic.js';

// each solid word must start what follows the verb («ارسم هرم»), so «اعرض الشريحه عن الهرم» or «هرم ماسلو» stay out
const SOLIDS = [
  [/^(?:ال)?متوازي (?:ال)?(?:مستطيلات|سطوح)(?= |$)/, 'cuboid'],
  [/^(?:ال)?منشور (?:ال)?سداسي(?= |$)/, 'hexagonal_prism'],
  [/^(?:ال)?منشور(?: (?:ال)?ثلاثي)?(?= |$)/, 'triangular_prism'],
  [/^(?:ال)?هرم (?:ال)?ثلاثي(?= |$)|^(?:ال)?رباعي (?:ال)?اوجه(?= |$)/, 'triangular_pyramid'],
  [/^(?:ال)?هرم(?: (?:ال)?رباعي)?(?= |$)/, 'square_pyramid'],
  [/^(?:ال)?مكعب(?= |$)/, 'cube'],
  [/^(?:ال)?اسطوان[هي](?= |$)/, 'cylinder'],
  [/^(?:ال)?مخروط(?= |$)/, 'cone'],
  [/^(?:ال)?كر[هة](?! (?:ال)?ارضي| (?:ال)?قدم| (?:ال)?سله| (?:ال)?طائره)(?= |$)/, 'sphere'],
];
const DRAW = /^(?:ارسم|ارسملي|ارسملنا|رسم|ورني|وريني|ورنا|وريهم|اعرض|طلع|طلعلي|سو|سوي|سويلي)(?: لي| لنا| لهم)? (?:شكل |مجسم |مجسما )?/;
// a number as said: digits (3p5 is ٣٫٥) or one number word (checked by numberOf)
const NUM = '(\\d+(?:p\\d+)?|[\\u0600-\\u06ff]+)';
const BASE = '(?: (?:ال)?قاعد(?:ه|ته|تها))?'; // «نصف قطر القاعده ٣»، «طول ضلع القاعده ٦»

/** A number as said: digits (also ٣٫٥) or a number word. */
function numberOf(token) {
  if (!token) return null;
  if (/^\d+(?:p\d+)?$/.test(token)) return Number(token.replace('p', '.'));
  return parseNumberToken(token);
}

/** The raw words, normalized, with decimal points kept as «p» (normalize would drop them). */
function prepare(text) {
  const raw = String(text || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/(\d)\s*[.,٫]\s*(\d)/g, '$1p$2');
  return normalize(raw);
}

/** The lengths in what he said, by name («طوله ٣»، «نصف قطرها ٢»، «٣ في ٤ في ٥»). */
export function dimsOf(t) {
  const d = {};
  const grab = (re) => { const m = new RegExp(re).exec(t); return m ? numberOf(m[1]) : null; };
  const three = new RegExp(`${NUM} (?:في|×|x|ب) ${NUM} (?:في|×|x|ب) ${NUM}`).exec(t);
  if (three) { const v = three.slice(1, 4).map(numberOf); if (v.every((x) => x > 0)) [d.a, d.b, d.c] = v; }
  const r = grab(`(?:نصف|نص) (?:ال)?قطر(?:ه|ها)?${BASE} (?:يساوي |=)?${NUM}`) ?? grab(`نق (?:يساوي |=)?${NUM}`) ?? grab(`قطر(?:ه|ها)?${BASE} (?:يساوي |=)?${NUM}`);
  if (r) d.r = !/نص|نصف|نق /.test(t) ? r / 2 : r;
  const h = grab(`(?:ارتفاع(?:ه|ها)?|علو(?:ه|ها)?) (?:يساوي |=)?${NUM}`);
  if (h) d.h = h;
  const w = grab(`عرض(?:ه|ها)? (?:يساوي |=)?${NUM}`);
  if (w) d.b = w;
  const a = grab(`(?:طول (?:ال)?ضلع(?:ه|ها)?|ضلع(?:ه|ها)?|طول(?:ه|ها)?|حرف(?:ه|ها)?)${BASE} (?:يساوي |=)?${NUM}`);
  if (a) d.a = a;
  if (!Object.keys(d).length) { const one = grab(`(?:^| )${NUM}(?: سم| سنتي| م| متر)?$`); if (one) d.a = one; }
  for (const k of Object.keys(d)) if (!(d[k] > 0) || d[k] > 1000) delete d[k];
  return d;
}

/** A length he named whose number was not heard («نصف قطرها …»): its name, else ''. */
function missingOf(t, d) {
  if (/(?:نصف|نص) (?:ال)?قطر|نق |قطر/.test(t) && d.r === undefined) return 'نصف القطر';
  if (/ارتفاع|علو/.test(t) && d.h === undefined && d.c === undefined) return 'الارتفاع';
  if (/عرض/.test(t) && d.b === undefined) return 'العرض';
  if (/طول|ضلع|حرف/.test(t) && d.a === undefined) return 'الطول';
  return '';
}

/** «سم» / «م» if he said a unit. */
function unitOf(t) {
  if (/ (?:سم|سنتي|سنتيمتر|سنتمتر)(?: |$)/.test(t)) return 'سم';
  if (/ (?:م|متر|امتار)(?: |$)/.test(t)) return 'م';
  return '';
}

/** Said without a verb: only the solid's name, maybe with its lengths («هرم رباعي ارتفاعه ٤»), not «هرم ماسلو» or «مكعب ٣». */
function bareSolid(t) {
  const w = /^(?:ال)?(?:مكعب|متوازي (?:ال)?(?:مستطيلات|سطوح)|منشور(?: (?:ال)?(?:ثلاثي|سداسي))?|هرم(?: (?:ال)?(?:رباعي|ثلاثي))?|اسطوان[هي]|مخروط)(?: (.*))?$/.exec(t);
  if (!w) return false;
  if (!w[1]) return true;
  return /^(?:طول|ضلع|حرف|نصف|نص|نق|قطر|ارتفاع|عرض|ابعاد|و?احسب)/.test(w[1]);
}

/**
 * @param {string} text what he said
 * @param {{open?: boolean}} [o] open: a solid is on the screen now (the follow-up words count only then)
 * @returns {null | {op: 'show', solid: string, dims: object, unit: string, formula?: string, animate?: string}
 *   | {op: 'unfold'|'fold'|'spin'|'stop'|'close'} | {op: 'formula', formula: 'volume'|'area'}}
 */
export function parseSolid(text, o = {}) {
  const t = prepare(text).replace(/^يا خلفون /, '').replace(/ يا خلفون$/, '');
  if (!t) return null;
  const m = DRAW.exec(t);
  const rest = m ? t.slice(m[0].length) : t;
  const kind = SOLIDS.find(([re]) => re.test(rest))?.[1];
  // without a verb only the solid's own name at the start, and not «مكعب ٣» / «مكعب العدد» (that is 3³)
  if (kind && (m || bareSolid(t))) {
    const dims = dimsOf(t);
    // «رباعي الاوجه»: the regular one (all four faces equal), so its height follows from its side
    if (/رباعي (?:ال)?اوجه/.test(t) && dims.h === undefined) dims.h = Math.round((dims.a || 4) * Math.sqrt(2 / 3) * 1000) / 1000;
    const out = { op: 'show', solid: kind, dims, unit: unitOf(t) };
    const missing = missingOf(t, dims);
    if (missing) out.missing = missing;
    if (/حجم/.test(t)) out.formula = /مساح/.test(t) ? 'both' : 'volume';
    else if (/مساح/.test(t)) out.formula = 'area';
    if (/شبك|افرد|مفرود/.test(t)) out.animate = 'unfold';
    return out;
  }
  if (!o.open) return null;
  const it = '(?: (?:ال)?(?:مجسم|شكل|شبكه))?';
  // («افتح» / «فك» alone belong to other things: with the solid's name only)
  if (new RegExp(`^(?:افرد|افرده|افردها)${it}$|^(?:افتح|فك|فكك) (?:ال)?(?:مجسم|شبكه)$|^(?:وريني|ورني|اعرض|طلع)? ?(?:ال)?شبك(?:ه|ته)(?: (?:ال)?مجسم)?$`).test(t)) return { op: 'unfold' };
  if (new RegExp(`^(?:رجعه|رجعها|ركبه|ركبها|طبقه|سكر (?:ال)?شبكه|اطوه|رجع (?:ال)?مجسم|ركب (?:ال)?مجسم)$`).test(t)) return { op: 'fold' };
  if (new RegExp(`^(?:دوره|دورها|دور${it}|لفه|لف${it})$`).test(t)) return { op: 'spin' };
  // «وقف» alone is Khalfoun's own stop: only «وقف الدوران» / «وقف اللف», and only while it turns
  if (o.spinning && /^(?:وقف|وقفه) (?:ال)?(?:دوران|لف)$/.test(t)) return { op: 'stop' };
  if (/^(?:احسب|اوجد|كم|طلع|وريني|اكتب)? ?(?:لي )?(?:ال)?حجم(?:ه|ها| (?:ال)?مجسم)?$/.test(t)) return { op: 'formula', formula: 'volume' };
  if (/^(?:احسب|اوجد|كم|طلع|وريني|اكتب)? ?(?:لي )?(?:ال)?مساح(?:ه|ته|تها)(?: (?:ال)?(?:كليه|سطحيه|الكليه|السطحيه))?(?: (?:ال)?مجسم)?$/.test(t)) return { op: 'formula', formula: 'area' };
  if (/^(?:سكر|امسح|شيل|اخفي|خبي|طفي|خلاص) (?:ال)?(?:مجسم|شكل الثلاثي|الثلاثي)$/.test(t)) return { op: 'close' };
  return null;
}
