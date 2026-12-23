// 5.18 «اكتب على الشاشة بأي لون»: his orders for Khalfoun's own pen on the screen, understood on the PC
// like the rest of an order (core/pilot.js calls this for each part of it): write, draw, mark a word,
// change the colour, the size or the place of what is there, take it off, and the pen's own colour.
// A step is {op: 'ink', do: …}; the page draws it (renderer/ink-orders.js), nothing is sent anywhere.
// Kept as honest as the pilot: null means «the mind's», undefined «not about the pen».

import { parseNumberToken } from './arabic.js';
import { SHAPES, parseShape } from './office-plan.js';
import { findColour, hexOf, readColour, shadeAsked } from './colours.js';

const set = (s) => new Set(s.split(' '));
const WRITE = set('اكتب اكتبي اكتبلي كتب كتبلي خط سجل دون سطر');
const DRAW = set('ارسم ارسمي ارسملي رسم رسملي');
const PUT = set('حط حطي حطلي سو سوي سويلي ضيف اضف اعمل خل خلي');
const MARK = { حوط: 'circle', حوطي: 'circle', دور: 'circle', دير: 'circle', ظلل: 'highlight', ظللي: 'highlight', هايلايت: 'highlight', علم: 'circle', علملي: 'circle', اشر: 'circle', خطط: 'underline', سطر: 'underline' };
const CHANGE = set('غير غيري بدل حول اقلب خل خلي سو سوي حط اجعل لون لونلي اصبغ صبغ رجع');
const RUB = set('امسح امسحي احذف شيل شل نظف ازل خوز');
const GROW = set('كبر كبري'); const SHRINK = set('صغر صغري');
const MOVE = set('حرك حركي ودي وده نزل ارفع طلع حط قرب جيب روح نقل انقل خل خلي');

const SCREEN = /^(?:ال|هال)?شاشه$/;
const bare = (w) => String(w || '').replace(/^ال(?=..)/, '');

/** «على الشاشة», «عالشاشة», «فوق الشاشة»: how many words it takes at i (0: not there). */
function screenAt(w, i) {
  if (/^(?:عال|بال|ع)شاشه$/.test(w[i] || '')) return 1;
  if (/^(?:علي|ع|في|فوق|ب)$/.test(w[i] || '') && SCREEN.test(w[i + 1] || '')) return /^(?:نفسها|كلها|مباشره)$/.test(w[i + 2] || '') ? 3 : 2;
  if (/^(?:علي|في)$/.test(w[i] || '') && w[i + 1] === 'سطح' && w[i + 2] === 'المكتب') return 3;
  return 0;
}

const SIDES = { فوق: 'top', اعلي: 'top', اول: 'top', تحت: 'bottom', اسفل: 'bottom', اخر: 'bottom', يمين: 'right', يسار: 'left', شمال: 'left', النص: 'center', نص: 'center', وسط: 'center', الوسط: 'center' };
const sideOf = (x) => SIDES[x] || SIDES[bare(x)] || SIDES[bare(String(x || '').replace(/^(?:بال|لل)/, ''))] || SIDES[bare(String(x || '').replace(/^[لب]/, ''))] || null;
/**
 * A place at i: «فوق», «تحت يمين», «في نص الشاشة», «يسار الشاشة», «في الزاوية اليمين فوق», «هني», «تحتها».
 * @returns {{at: string, n: number, screen: boolean}|null}
 */
function placeAt(w, i) {
  let k = i; const sides = [];
  if (/^(?:عند|مكان|وين)$/.test(w[k] || '') && /^(?:ال)?(?:ماوس|موس|موشر)$/.test(w[k + 1] || '')) return { at: 'mouse', n: 2, screen: true };
  if (/^(?:هني|هنا|هناك|هاهنا)$/.test(w[k] || '')) return { at: 'mouse', n: 1, screen: false };
  if (/^(?:تحتها|تحته|تحتهم)$/.test(w[k] || '')) return { at: 'under', n: 1, screen: true };
  while (/^(?:في|علي|ع|جهه|الجهه|الزاويه|زاويه|بزاويه|بالزاويه|الركن|ركن|طرف|من|الي|عند)$/.test(w[k] || '')) k += 1;
  for (let s = null; sides.length < 2 && (s = sideOf(w[k])); k += 1) {
    if (sides.length && s === sides[0]) break;
    sides.push(s);
    while (/^(?:علي|جهه|الجهه|من)$/.test(w[k + 1] || '') && sideOf(w[k + 2])) k += 1;
  }
  if (!sides.length) return null;
  let screen = false;
  if (SCREEN.test(w[k] || '')) { screen = true; k += 1; }
  const v = sides.find((s) => s === 'top' || s === 'bottom'); const h = sides.find((s) => s === 'left' || s === 'right');
  return { at: v && h ? `${v}-${h}` : v || h || 'center', n: k - i, screen };
}

const SIZES = { كبير: 1.7, كبيره: 1.7, عريض: 1.5, عريضه: 1.5, ضخم: 2.6, ضخمه: 2.6, صغير: 0.65, صغيره: 0.65, متوسط: 1, وسط: 1, عادي: 1, واضح: 1.4, غليظ: 1.6 };
/** «بخط كبير مرة», «كبير», «حجم ٨٠», «بخط واضح». @returns {{size: number, px: boolean, n: number}|null} */
function sizeAt(w, i) {
  let k = i; let sure = false;
  if (/^و(?:بخط|بحجم|خط|حجم|كبير|صغير)/.test(w[k] || '')) w = [...w.slice(0, k), w[k].slice(1), ...w.slice(k + 1)];
  if (/^(?:بخط|بحجم|بالحجم|خط|خطه|خطها|حجم|حجمه|حجمها|مقاس)$/.test(w[k] || '')) { sure = true; k += 1; if (/^(?:حجم|حجمه|مقاس|مقاسه)$/.test(w[k] || '')) k += 1; }
  const x = bare(w[k]);
  if (sure) { const n = parseNumberToken(w[k]); if (Number.isInteger(n) && n >= 10 && n <= 300) return { size: n, px: true, n: k - i + 1 }; }
  if (!SIZES[x] || (!sure && (x === 'وسط' || x === 'عادي' || x === 'عريض'))) return null;
  let size = SIZES[x]; k += 1;
  if (/^(?:مره|وايد|واجد|جدا|حيل|كثير)$/.test(w[k] || '')) { size = size > 1 ? size * 1.5 : size * 0.7; k += 1; } else if (/^شوي$/.test(w[k] || '')) { size = size > 1 ? 1.3 : 0.8; k += 1; }
  return { size: Math.round(size * 100) / 100, px: false, n: k - i };
}

/** A colour that starts exactly at i, said as one («باللون …», «بالأحمر», «ولونه …»). */
function colourAt(w, i) {
  const c = findColour([(w[i] || '').replace(/^و(?=(?:ب|لون))/, ''), ...w.slice(i + 1)]);
  return c && c.from === 0 ? { ...c, n: c.to } : null;
}

/**
 * Takes the colour, the size, the place and «على الشاشة» off both ends of his words.
 * @param {string[]} w @param {string[]} says the same words as they are written
 */
function peel(w, says) {
  const got = { screen: false, hex: null, many: false, size: null, at: null };
  const take = (n, atEnd) => { if (atEnd) { w = w.slice(0, -n); says = says.slice(0, -n); } else { w = w.slice(n); says = says.slice(n); } };
  const keep = (c) => { if (c.many) got.many = true; else got.hex = c.hex; };
  for (let again = true; again && w.length;) { // the front
    again = false;
    if (/^(?:لي|لنا|عليها|فيها)$/.test(w[0])) { take(1); again = true; continue; }
    const n = screenAt(w, 0); if (n) { got.screen = true; take(n); again = true; continue; }
    const p = !got.at && (got.screen || placeAt(w, 0)?.screen) ? placeAt(w, 0) : null;
    if (p && p.n < w.length) { got.at = p.at; got.screen ||= p.screen; take(p.n); again = true; continue; }
    const c = !got.hex && !got.many ? colourAt(w, 0) : null; if (c) { keep(c); take(c.n); again = true; continue; }
    const s = !got.size && /^(?:بخط|بحجم)$/.test(w[0]) ? sizeAt(w, 0) : null; if (s) { got.size = s; take(s.n); again = true; }
  }
  for (let again = true; again && w.length;) { // the end
    again = false;
    for (let n = Math.min(8, w.length); n >= 1; n -= 1) {
      const i = w.length - n; const last = (r) => r && r.n === n;
      if (screenAt(w, i) === n) { got.screen = true; take(n, true); again = true; break; }
      const c = !got.hex && !got.many ? colourAt(w, i) : null; if (last(c)) { keep(c); take(n, true); again = true; break; }
      const s = !got.size ? sizeAt(w, i) : null; if (last(s) && (n > 1 || got.screen || got.hex || findColour(w)) && w.length > n) { got.size = s; take(n, true); again = true; break; }
      const p = !got.at ? placeAt(w, i) : null; if (last(p) && (p.screen || got.screen) && w.length > n && !(i > 0 && /^(?:من|الي)$/.test(w[i - 1]))) { got.at = p.at; got.screen ||= p.screen; take(n, true); again = true; break; }
      if (n === 1 && /^(?:و|بعد|مباشره|بليز|الحين)$/.test(w[i])) { take(1, true); again = true; break; }
    }
  }
  return { ...got, w, says };
}

/** Words that ask for something to be found or made, not to be written as they are. */
const TO_FIND = /^(?:(?:ال)?(?:جواب|حل|ناتج|نتيجه|شرح|ملخص|تلخيص|خلاصه|قانون|قاعده|تعريف|معني|ترجمه|مثال|امثله|سوال|اسيله|اسئله|مساله|مسايل|تمرين|تمارين|خطوات|اهداف|اسماء|اسامي|فقره|قصه|نكته|حكمه|عنوان|موضوع|تاريخ|فايده|معلومه|جدول|اختبار|واجب|هدف)|لي|هذا|هذي|هاذي|ذي|اللي|كل|من)(?:\s|$)/;
/** «عنوان …» with the words themselves after it. */
const NAMED_KIND = /^(?:كلمه|جمله|عباره|الكلمه|الجمله|العباره|حرف|رقم|الرقم|الحرف)$/;

const TEXT_THING = /^(?:ال|ه|هال)?(?:كلام|كتابه|كلمه|كلمات|جمله|نص|خط|عنوان|رقم|معادله|كتابتك)$/;
const SHAPE_THING = /^(?:ال|ه|هال)?(?:رسم|رسمه|رسمتك|شكل|اشكال|دايره|دوايره|مربع|مثلث|نجمه|سهم|مستطيل|قلب|خطوط)$/;
const LEAD_THING = /^(?:لون|اللون|الوان|الالوان)$/;
/** «الكتابة كلها», «اللي كتبته», «الدايرة»: what he is talking about. @returns {{which: string, n: number, sure: boolean}|null} */
function thingAt(w, i) {
  let k = i; let all = false;
  if (/^(?:كل|جميع)$/.test(w[k] || '')) { all = true; k += 1; }
  if (all && /^(?:شي|شيء|اللي|الاشياء)$/.test(w[k] || '')) { k += 1; if (/^(?:كتبته|رسمته|سويته)$/.test(w[k] || '')) k += 1; return { which: 'all', n: k - i, sure: true }; }
  const said = /^(?:اللي|الي|اخر)$/.test(w[k] || '') ? 1 : 0;
  if (said) {
    if (/^(?:شي|كلمه|كلام|رسمه|جمله)$/.test(w[k + 1] || '')) k += 1;
    const m = /^(كتبته|كتبتها|كتبناه|كاتبه|كتبت|مكتوب|كتبتو)$|^(رسمته|رسمتها|رسمناه|راسمه|رسمت|مرسوم)$|^(سويته|سويتها|شي|كلمه|كلام|رسمه|جمله)$/.exec(w[k + 1] || w[k] || '');
    const at = m && m[0] === w[k + 1] ? k + 2 : k + 1;
    return m ? { which: all ? 'all' : m[1] || /^كل|^جمله/.test(m[3] || '') ? 'text' : m[2] || m[3] === 'رسمه' ? 'shape' : 'last', n: at - i, sure: true } : null;
  }
  const x = w[k] || '';
  const which = TEXT_THING.test(x) ? 'text' : SHAPE_THING.test(x) ? 'shape' : null;
  if (!which) return null;
  k += 1;
  if (/^(?:كلها|كله|كلهم)$/.test(w[k] || '')) { all = true; k += 1; }
  if (/^(?:اللي|الي)$/.test(w[k] || '') && /^(?:كتبته|كتبتها|رسمته|رسمتها|سويته)$/.test(w[k + 1] || '')) return { which: all ? 'all' : which, n: k + 2 - i, sure: true };
  if (/^(?:الاخيره|الاخير|هذا|هذي)$/.test(w[k] || '')) k += 1;
  return { which: all ? 'all' : which, n: k - i, sure: false };
}

const ink = (o) => { const s = { op: 'ink', ...o }; for (const k of Object.keys(s)) if (s[k] === null || s[k] === undefined || s[k] === false) delete s[k]; return s; };
const look = (p) => ({ ...(p.hex ? { color: p.hex } : {}), ...(p.many ? { many: true } : {}), ...(p.size ? { size: p.size.size, ...(p.size.px ? { px: true } : {}) } : {}), ...(p.at ? { at: p.at } : {}) });

/**
 * One part of an order, when it is for the pen on the screen.
 * @param {string} v the order word  @param {string[]} r the words after it (normalized)
 * @param {string[]} says the same words as he wants them written
 * @param {{it: boolean, prev: object|null, ctx: {named?: boolean, recent?: boolean, lastOp?: string|null, ink?: boolean}, theirs: (t: string) => boolean, written: (says: string[]) => string}} env
 *   it: «خلها»; ink: something of his is on the screen; theirs: words for a pupil or for the mind to find
 * @returns {undefined|null|object[]}
 */
export function inkClause(v, r, says, env) {
  const { it, prev, ctx } = env;
  const wasInk = prev ? prev.op === 'ink' : ctx.lastOp === 'ink'; // the pen was the last thing used
  const there = Boolean(ctx.ink) || prev?.op === 'ink';
  const onIt = it && wasInk;

  // ---- «تراجع» right after the pen
  if (/^(?:تراجع|كنسل)$/.test(v) && wasInk && there && !r.length) return [ink({ do: 'erase', which: 'last' })];

  // ---- writing
  if (WRITE.has(v) && !it && r.length) {
    const p = peel(r, says);
    if (!(p.screen || (wasInk && (p.hex || p.many || p.at || ctx.recent || prev)))) return undefined;
    let { w, says: words } = p;
    if (!w.length) return null; // «اكتب على الشاشة بالأحمر»: write what?
    // «كلمة الواجب», «جملة انتبه»: these very words
    const exact = NAMED_KIND.test(w[0]) && w.length > 1; if (exact) { w = w.slice(1); words = words.slice(1); }
    if (w[0] === 'عنوان' && w.length > 1 && !/^(?:ال)?(?:درس|حصه|موضوع|وحده|كتاب)$/.test(w[1])) { p.size ||= { size: 1.7, px: false }; w = w.slice(1); words = words.slice(1); }
    const quoted = /^[«"“]/.test(words[0] || '');
    if (!quoted && !exact && (TO_FIND.test(w.join(' ')) || env.theirs(w.join(' ')) || /(?:^|\s)(?:من \S+ (?:الي|ل|لين|لي) \S+)$/.test(w.join(' ')))) return null;
    const text = env.written(words).replace(/^[«"“]|[»"”]$/g, '').trim();
    return text ? [ink({ do: 'write', text: text.slice(0, 300), ...look(p) })] : null;
  }

  // ---- a word to mark where it is: «حوط كلمة الكسور بالأخضر», «حط خط أحمر تحت كلمة الناتج»
  const mk = markClause(v, r, says, env);
  if (mk !== undefined) return mk;

  // «حط على الشاشة كلمة استراحة بلون ذهبي»
  if (PUT.has(v) && !it && r.length) {
    const p = peel(r, says);
    if (p.screen && p.w.length > 1 && NAMED_KIND.test(p.w[0])) return [ink({ do: 'write', text: env.written(p.says.slice(1)).slice(0, 300), ...look(p) })];
  }

  // ---- drawing
  if ((DRAW.has(v) || PUT.has(v)) && !it && r.length) {
    const p = peel(r, says);
    const shape = p.w.length ? parseShape(p.w.map((x, i) => (i === 0 ? bare(x) : x)).join(' ')) : null;
    if (shape && (p.screen || wasInk || (DRAW.has(v) && (ctx.named || ctx.recent || prev)))) {
      const big = p.w.some((x) => /^كبير/.test(x)) ? 1.6 : p.w.some((x) => /^صغير/.test(x)) ? 0.55 : null;
      return [ink({ do: 'shape', shape: shape.shape, count: shape.count > 1 ? shape.count : null, text: shape.text || null, color: p.hex || (shape.color ? hexOf(shape.color) : null), size: p.size?.size || big, at: p.at })];
    }
    if (shape === null && DRAW.has(v) && p.screen) return null;
  }

  // ---- taking off
  if (RUB.has(v)) {
    if (onIt && !r.length) return [ink({ do: 'erase', which: 'last' })];
    const p = peelScreen(r); const t = thingAt(p.w, 0);
    if (t && t.n === p.w.length && there && (p.screen || t.sure || wasInk)) return [ink({ do: 'erase', which: t.which })];
    const c = there && p.w.length ? readColour(p.w) : null;
    if (c && c.used === p.w.length && (p.screen || wasInk)) return [ink({ do: 'erase', which: c.hex })];
    return undefined;
  }
  if (!there) return undefined;

  // ---- its colour: «خلها حمرا», «غير لون الكتابة لفستقي», «غمق اللون», «الأحمر خله أزرق»
  if (it || CHANGE.has(v) || /^(?:غمق|فتح|غمقه|فتحه)$/.test(v)) { const c = changeClause(v, r, { onIt, wasInk }); if (c !== undefined) return c; }

  // ---- its size
  if (GROW.has(v) || SHRINK.has(v)) {
    const p = peelScreen(r); const t = onIt ? { which: 'last', n: 0 } : thingAt(p.w, 0);
    const more = p.w.slice(t ? t.n : 0);
    if (t && (onIt || p.screen || t.sure || wasInk) && more.every((x) => /^(?:شوي|شويه|مره|وايد|واجد|كثير|بعد|زياده|اكثر)$/.test(x))) return [ink({ do: 'size', which: t.which, factor: factorOf(GROW.has(v), more) })];
  }

  // ---- its place
  if (MOVE.has(v) || (it && /^(?:نزل|ارفع|طلع|حرك|ود|ودي|حط|قرب)$/.test(v))) {
    const p = peelScreen(r); const t = onIt ? { which: 'last', n: 0 } : thingAt(p.w, 0);
    if (t && (onIt || p.screen || t.sure || wasInk)) {
      const more = p.w.slice(t.n); const bit = more.some((x) => /^شوي/.test(x)); const words = more.filter((x) => !/^(?:شوي|شويه|بعد|كمان|مره)$/.test(x));
      const at = words.length ? placeAt(words, 0) : null;
      if (at && at.n === words.length) return [ink({ do: 'move', which: t.which, at: at.at, step: bit })];
      if (!words.length && /^(?:نزل|ارفع|طلع)$/.test(v)) return [ink({ do: 'move', which: t.which, at: v === 'نزل' ? 'bottom' : 'top', step: true })];
    }
  }
  return undefined;
}

const factorOf = (up, more) => { const much = more.some((x) => /^(?:مره|وايد|واجد|كثير)$/.test(x)) ? 2 : more.some((x) => /^شوي/.test(x)) ? 1.2 : 1.45; return Math.round((up ? much : 1 / much) * 100) / 100; };

/** Without «على الشاشة» at its end (or its start). */
function peelScreen(r) {
  let w = r; let screen = false;
  for (const n of [3, 2, 1]) if (w.length >= n && screenAt(w, w.length - n) === n) { w = w.slice(0, -n); screen = true; break; }
  const f = screenAt(w, 0); if (f) { w = w.slice(f); screen = true; }
  // «اللي على الشاشة», «اللي في الشاشة»
  if (screen && /^(?:اللي|الي)$/.test(w[w.length - 1] || '')) w = w.length === 1 ? ['كل', 'شي'] : w.slice(0, -1);
  if (screen && w.length === 2 && w[0] === 'كل' && w[1] === 'اللي') w = ['كل', 'شي'];
  return { w, screen };
}

function changeClause(v, r, { onIt, wasInk }) {
  const p = peelScreen(r); let { w } = p;
  if (/^(?:غمق|فتح)$/.test(v)) {
    const t = LEAD_THING.test(w[0] || '') ? 1 : 0; const thing = thingAt(w, t);
    const rest = w.slice(t + (thing?.n || 0));
    if ((t || onIt || (thing && wasInk)) && rest.every((x) => /^(?:شوي|مره|وايد|اكثر|بعد)$/.test(x))) return [ink({ do: 'colour', which: thing?.which || 'last', shade: shadeAsked([v === 'فتح' ? 'فتح' : 'غمق', ...rest.filter((x) => /^(?:شوي|مره|وايد)$/.test(x))]) })];
    return undefined;
  }
  let which = 'last'; let sure = onIt || p.screen; let aboutColour = v === 'لون' || v === 'اصبغ' || v === 'صبغ';
  if (LEAD_THING.test(w[0] || '') || /^لون(?:ها|ه|هم)$/.test(w[0] || '')) { aboutColour = true; if (/^لون(?:ها|ه|هم)$/.test(w[0]) && wasInk) sure = true; w = w.slice(1); }
  const t = thingAt(w, 0);
  if (t) { which = t.which; sure ||= t.sure || wasInk; w = w.slice(t.n); } else if (w.length > 1) {
    // «غير الأحمر لأزرق», «خل الأحمر أخضر»
    const from = /^ال/.test(w[0]) ? readColour(w.slice(0, 1)) : null;
    if (from && (w[1] === 'الي' || /^ل/.test(w[1]) || readColour(w.slice(1)))) { which = from.hex; aboutColour = true; w = w.slice(1); sure ||= wasInk; }
  }
  if (/^(?:لونه|لونها|لون|يصير|تصير|يكون|تكون|كلها|كله)$/.test(w[0] || '')) { if (/^كل/.test(w[0])) which = 'all'; if (/^لون/.test(w[0])) aboutColour = true; w = w.slice(1); }
  if (/^(?:الي|علي|ل)$/.test(w[0] || '')) w = w.slice(1);
  if (!w.length) return undefined;
  if (!sure && !(aboutColour && wasInk)) return undefined;
  const sh = shadeAsked(w); if (sh) return [ink({ do: 'colour', which, shade: sh })];
  const f = [w[0].replace(/^(?:باللون|بلون|اللون|لللون)$/, 'لون').replace(/^لل(?=..)/, '').replace(/^بال(?=..)/, ''), ...w.slice(1)];
  const many = findColour([/^ب/.test(w[0]) ? w[0] : `ب${bare(w[0])}`, ...w.slice(1)]);
  if (many?.many && many.to === w.length) return [ink({ do: 'colour', which, many: true })];
  for (const first of [f[0], f[0].replace(/^ل(?=..)/, ''), f[0].replace(/^ب(?=..)/, '')]) {
    const words = [first, ...f.slice(1)]; const c = readColour(words);
    if (c && words.slice(c.used).every((x) => /^(?:بدل|عوض|بدال|الحين|شوي|كذا)$/.test(x))) return [ink({ do: 'colour', which, color: c.hex })];
  }
  // «خلها كبيرة», «خله أصغر»
  if (onIt || sure) { const g = /^(?:ال)?(?:كبير|كبيره|اكبر)$/.test(w[0]) ? true : /^(?:ال)?(?:صغير|صغيره|اصغر)$/.test(w[0]) ? false : null; if (g !== null && w.length <= 2) return [ink({ do: 'size', which, factor: factorOf(g, w.slice(1)) })]; }
  return undefined;
}

const WORD = /^(?:ال)?(?:كلمه|رقم|جمله|عباره|حرف|عدد|اسم|كلمتين)$/;
/** What the presenter's own words are about («ظلل السطر الثاني»): not a word to look for. */
const PART = /^(?:ال|ه|هال)?(?:سطر|سطور|فقره|معادله|سوال|شكل|صوره|رسم|رسمه|عنوان|مثال|تمرين|جدول|شريحه|صفحه|نص|كلام|محدد|جواب|حل|شي)$/;
function markClause(v, r, says, env) {
  let mark = MARK[v] || null; let w = r; let s = says; let hex = null;
  if (!mark && (PUT.has(v) || DRAW.has(v)) && !env.it) {
    // «حط دايرة حمرا على كلمة X», «ارسم خط تحت X»
    const kind = /^(?:دايره|دوايره|حلقه|مربع|اطار)$/.test(w[0] || '') ? 'circle' : /^(?:خط|سطر)$/.test(w[0] || '') ? 'underline' : /^(?:تظليل|هايلايت)$/.test(w[0] || '') ? 'highlight' : null;
    if (!kind) return undefined;
    w = w.slice(1); s = s.slice(1);
    const c = readColour(w) || (colourAt(w, 0) ? { hex: colourAt(w, 0).hex, used: colourAt(w, 0).n } : null);
    if (c) { hex = c.hex; w = w.slice(c.used); s = s.slice(c.used); }
    if (!/^(?:علي|حول|تحت|حوالين|فوق)$/.test(w[0] || '') || screenAt(w, 0) || placeAt(w, 0)?.screen) return undefined;
    mark = kind;
  } else if (!mark || env.it) return undefined;
  const p = peel(w, s); w = p.w; s = p.says; hex = p.hex || hex;
  while (/^(?:علي|ع|حول|تحت|حوالين|لي|فوق|دايره|بدايره|خط)$/.test(w[0] || '')) { if (w[0] === 'تحت') mark = 'underline'; if (/^ب?دايره$/.test(w[0])) mark = 'circle'; w = w.slice(1); s = s.slice(1); }
  if (/^(?:دور|دير|اشر|علم|سطر)$/.test(v) && !WORD.test(w[0] || '')) return undefined; // «دور على الطابعة» looks for it
  if (v === 'دور' && !p.screen && !hex) return undefined; // «دور على كلمة الكسور في الصفحة» too
  const word = WORD.test(w[0] || '') && w.length > 1;
  if (!word && (!p.screen || !w.length || PART.test(w[0]))) return undefined;
  if (word && !/^(?:ال)?(?:رقم|حرف|عدد|اسم)$/.test(w[0])) { w = w.slice(1); s = s.slice(1); } else if (word) { w = w.slice(1); s = s.slice(1); }
  while (/^بـ?دايره$|^ب?خط$/.test(w[w.length - 1] || '') && w.length > 1) { w = w.slice(0, -1); s = s.slice(0, -1); }
  // «حوط كلمة المحيط بدايرة حمرا»
  const by = w.findIndex((x, i) => i > 0 && /^ب(?:ال)?(?:دايره|حلقه|خط|لون|قلم)$/.test(x));
  if (by > 0) { const c = w.length > by + 1 ? readColour(w.slice(by + 1)) : null; if (w.length > by + 1 && !(c && c.used === w.length - by - 1)) return null; if (c) hex = c.hex; w = w.slice(0, by); s = s.slice(0, by); }
  // «ظلل الجملة الأولى أصفر مثل…»: which sentence, and how: not a word to look for
  if (w.some((x, i) => (i === 0 && /^ال(?:اول|اولي|ثاني|ثانيه|ثالث|ثالثه|اخير|اخيره)$/.test(x)) || (i > 0 && x === 'مثل'))) return null;
  if (!w.length || w.length > 5 || /^(?:اللي|ال)?(?:مهم|مهمه|مهمات|غلط|صح|صعبه)$/.test(w[0])) return null; // which words are important: the mind reads
  return [ink({ do: 'mark', mark, text: env.written(s).replace(/^[«"“]|[»"”]$/g, '').slice(0, 60), color: hex })];
}

/** «باللون الأحمر» at the end (or the start) of words to type into a document: the words without it, and the colour. */
export function colourOfWords(w, says) {
  const c0 = w.length > 1 ? colourAt(w, 0) : null;
  if (c0 && c0.hex && c0.n < w.length) return { says: says.slice(c0.n), hex: c0.hex };
  for (let n = Math.min(6, w.length - 1); n >= 1; n -= 1) { const c = colourAt(w, w.length - n); if (c?.hex && c.n === n) return { says: says.slice(0, -n), hex: c.hex }; }
  return null;
}

const DO = new Set(['write', 'shape', 'mark', 'colour', 'size', 'move', 'erase', 'back', 'pen']);
const AT = /^(?:mouse|under|beside|center|(?:top|bottom)(?:-(?:left|right))?|left|right)$/;
const WHICH = new RegExp(`^(?:all|last|first|text|shape|mark|stroke|#[0-9A-F]{6}|${Object.keys(SHAPES).join('|')})$`);
/** The same step with only its own fields, or null (the pilot's cleanStep calls it). */
export function cleanInk(s) {
  if (!DO.has(s?.do)) return null;
  const hex = s.color ? hexOf(String(s.color).slice(0, 40)) : null;
  const o = { do: s.do };
  const num = (x, lo, hi) => (Number.isFinite(x) && x >= lo && x <= hi ? x : null);
  if (['write', 'mark'].includes(s.do) && !(typeof s.text === 'string' && s.text.trim())) return null;
  if (typeof s.text === 'string' && s.text.trim()) o.text = s.text.slice(0, 300);
  if (hex) o.color = hex;
  if (s.many === true) o.many = true;
  if (s.do === 'shape') { if (!Object.hasOwn(SHAPES, s.shape)) return null; o.shape = s.shape; if (Number.isInteger(s.count) && s.count > 1 && s.count <= 12) o.count = s.count; }
  if (s.do === 'mark') o.mark = ['circle', 'underline', 'highlight', 'strike', 'tick', 'cross', 'box'].includes(s.mark) ? s.mark : 'circle';
  if (num(s.size, 0.2, 300)) { o.size = s.size; if (s.px === true) o.px = true; }
  if (AT.test(s.at || '')) o.at = s.at;
  if (['colour', 'size', 'move', 'erase'].includes(s.do)) o.which = WHICH.test(s.which || '') ? s.which : 'last';
  if (s.do === 'colour') { if (s.shade && ['light', 'dark', 'vivid'].includes(s.shade.way)) o.shade = { way: s.shade.way, much: num(s.shade.much, 0.1, 2) || 0.65 }; if (!hex && !o.many && !o.shade) return null; }
  if (s.do === 'size') { const f = num(s.factor, 0.2, 5); if (!f) return null; o.factor = f; }
  if (s.do === 'pen') { if (!hex && ![0.5, 2].includes(s.wide)) return null; if (s.wide) o.wide = s.wide; }
  if (s.do === 'move') { if (!o.at) return null; if (s.step === true) o.step = true; }
  return { op: 'ink', ...o };
}

const SHAPE_AR = (id) => SHAPES[id]?.ar || 'الشكل';
const cut = (t, n = 26) => (String(t).length > n ? `${String(t).slice(0, n)}…` : String(t));
/** The step in a few Arabic words. */
export function inkText(s) {
  switch (s.do) {
    case 'write': return `أكتب على الشاشة «${cut(s.text)}»`;
    case 'shape': return `أرسم ${s.count > 1 ? `${s.count} ` : ''}${SHAPE_AR(s.shape)}`;
    case 'mark': return `${{ circle: 'أحوّط', underline: 'أحط خط تحت', highlight: 'أظلل', strike: 'أشطب', tick: 'أحط صح على', cross: 'أحط غلط على', box: 'أحط إطار على' }[s.mark]} «${cut(s.text)}»`;
    case 'colour': return 'أغيّر اللون';
    case 'size': return s.factor > 1 ? 'أكبّرها' : 'أصغّرها';
    case 'move': return 'أحرّكها';
    case 'back': return 'أرجّع اللي انمسح';
    case 'pen': return 'أغيّر القلم';
    default: return 'أمسحها من الشاشة';
  }
}

