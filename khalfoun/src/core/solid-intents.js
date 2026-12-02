// What the teacher says about 3D solids, understood on the spot (no Claude needed):
// «ارسم مكعب طول ضلعه ٤»، «ارسم متوازي مستطيلات ٣ في ٤ في ٥»، «ارسم اسطوانه نصف قطرها ٢ وارتفاعها ٥»،
// and, while a solid is on the screen: «افرد المجسم»، «رجعه»، «دوره»، «احسب الحجم»، «سكر المجسم».

import { normalize, parseNumberToken } from './arabic.js';

const SOLIDS = [
  [/متوازي (?:ال)?مستطيلات|متوازي سطوح|صندوق/, 'cuboid'],
  [/منشور سداسي|(?:ال)?منشور (?:ال)?سداسي/, 'hexagonal_prism'],
  [/(?:ال)?منشور(?: (?:ال)?ثلاثي)?/, 'triangular_prism'],
  [/(?:ال)?هرم (?:ال)?ثلاثي|رباعي (?:ال)?اوجه/, 'triangular_pyramid'],
  [/(?:ال)?هرم(?: (?:ال)?رباعي)?/, 'square_pyramid'],
  [/(?:ال)?مكعب/, 'cube'],
  [/(?:ال)?اسطوان[هي]/, 'cylinder'],
  [/(?:ال)?مخروط/, 'cone'],
  [/(?:^| )(?:ال)?كر[هة](?: |$)/, 'sphere'],
];
const DRAW = /^(?:يا خلفون )?(?:ارسم|ارسملي|ارسملنا|رسم|ورني|وريني|ورنا|وريهم|اعرض|طلع|طلعلي|سو|سوي|سويلي|جيب)(?: لي| لنا| لهم)? (?:شكل |مجسم |مجسما )?/;
const NUM = '(\\d+(?:p\\d+)?|[\\u0600-\\u06ff]+)';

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
  const r = grab(`(?:نصف|نص) (?:ال)?قطر(?:ه|ها|القاعده)? (?:يساوي |=)?${NUM}`) ?? grab(`نق (?:يساوي |=)?${NUM}`) ?? grab(`قطر(?:ه|ها) ${NUM}`);
  if (r) d.r = /قطر(?:ه|ها) /.test(t) && !/نص|نصف/.test(t) ? r / 2 : r;
  const h = grab(`(?:ارتفاع(?:ه|ها)?|علو(?:ه|ها)?) (?:يساوي |=)?${NUM}`);
  if (h) d.h = h;
  const w = grab(`عرض(?:ه|ها)? (?:يساوي |=)?${NUM}`);
  if (w) d.b = w;
  const a = grab(`(?:طول (?:ال)?ضلع(?:ه|ها)?|ضلع(?:ه|ها)?|طول(?:ه|ها)?|حرف(?:ه|ها)?) (?:يساوي |=)?${NUM}`);
  if (a) d.a = a;
  if (!Object.keys(d).length) { const one = grab(`(?:^| )${NUM}(?: سم| سنتي| م| متر)?$`); if (one) d.a = one; }
  for (const k of Object.keys(d)) if (!(d[k] > 0) || d[k] > 1000) delete d[k];
  return d;
}

/** «سم» / «م» if he said a unit. */
function unitOf(t) {
  if (/ (?:سم|سنتي|سنتيمتر|سنتمتر)(?: |$)/.test(t)) return 'سم';
  if (/ (?:م|متر|امتار)(?: |$)/.test(t)) return 'م';
  return '';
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
  const draw = DRAW.test(t);
  const kind = SOLIDS.find(([re]) => re.test(t))?.[1];
  if (kind && (draw || /^(?:مكعب|متوازي|منشور|هرم|اسطوان|مخروط)/.test(t))) {
    const out = { op: 'show', solid: kind, dims: dimsOf(t), unit: unitOf(t) };
    if (/حجم/.test(t)) out.formula = /مساح/.test(t) ? 'both' : 'volume';
    else if (/مساح/.test(t)) out.formula = 'area';
    if (/شبك|افرد|مفرود/.test(t)) out.animate = 'unfold';
    return out;
  }
  if (!o.open) return null;
  const it = '(?: (?:ال)?(?:مجسم|شكل|شبكه))?';
  if (new RegExp(`^(?:افرد|افرده|افردها|افتح|افتحه|فك|فكه)${it}$|^(?:وريني|ورني|اعرض|طلع)? ?(?:ال)?شبك(?:ه|ته)(?: (?:ال)?مجسم)?$`).test(t)) return { op: 'unfold' };
  if (new RegExp(`^(?:رجعه|رجعها|ركبه|ركبها|طبقه|سكر (?:ال)?شبكه|اطوه|رجع (?:ال)?مجسم|ركب (?:ال)?مجسم)$`).test(t)) return { op: 'fold' };
  if (new RegExp(`^(?:دوره|دورها|دور${it}|لفه|لف${it})$`).test(t)) return { op: 'spin' };
  if (/^(?:وقف|وقفه|خلاص) ?(?:ال)?(?:دوران|لف|مجسم)?$/.test(t) && !/^خلاص$/.test(t)) return { op: 'stop' };
  if (/^(?:احسب|اوجد|كم|طلع|وريني|اكتب)? ?(?:لي )?(?:ال)?حجم(?:ه|ها| (?:ال)?مجسم)?$/.test(t)) return { op: 'formula', formula: 'volume' };
  if (/^(?:احسب|اوجد|كم|طلع|وريني|اكتب)? ?(?:لي )?(?:ال)?مساح(?:ه|ته|تها)(?: (?:ال)?(?:كليه|سطحيه|الكليه|السطحيه))?(?: (?:ال)?مجسم)?$/.test(t)) return { op: 'formula', formula: 'area' };
  if (/^(?:سكر|امسح|شيل|اخفي|خبي|طفي) (?:ال)?(?:مجسم|شكل الثلاثي|الثلاثي)$/.test(t)) return { op: 'close' };
  return null;
}
