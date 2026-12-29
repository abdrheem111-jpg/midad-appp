// Khalfoun 5.13: which lesson of the grade 9 / 10 books is his question about, and the idea of that lesson in a
// few words. Khalfoun does NOT answer a free question by himself (his rules misread some of them, and a wrong
// answer in front of a class is worse than a slow one): the question goes to Claude, and this goes with it:
//   «كم ميل المستقيم المار بالنقطتين (١، ٢) و(٣، ٨)؟» → الصف التاسع، الوحدة ٧، درس ٧-١ (رسم المستقيمات) · الفكرة …
// Only when the lesson is sure; otherwise nothing goes, never a guess. Two witnesses are asked: the topic that can
// read the whole question (core/om-teach.js), and an index of the words each lesson uses. Pure.

import { OM_LESSONS, OM_UNITS, omLesson } from './curriculum-om-9-10.js';
import { TEMPLATES, makeLesson, sayMaths } from './maths-lessons.js';
import { OM_STORIES } from './om-stories.js';
import { choosePlan, exampleOf, findLesson } from './om-teach.js';
import { plainAsk } from './om-read.js';
import { wayById } from './explain-ways.js';
import { IDEA_ASKED, IDEA_WORDS } from './om-idea-words.js';

const T = new Map(TEMPLATES.map((t) => [t.id, t]));

// ------------------------------------------------------------------ the words of a question

/** Words that say nothing about the lesson. */
const STOP = new Set(('في من على علي الى الي عن مع هو هي هم هن كم وش ايش شو موه كل ما لا او ولا ثم اذا هذا هذي هذه هاذا اللي لو انا نحن ان بعد قبل عند عنده عندها عندنا له لها لهم لنا لي كان كانت يكون تكون يصير صار '
  + 'قيمه اوجد احسب احسبي حل حلها جد اكتب كيف كيفيه ليش هل اي ايهم نبي ابي ابغي ابغا باغي يا سوال جواب عدد اعداد رقم ارقام واحد وحده واحده شي غير نفس يساوي تساوي قيم الحين فيه فيها منه منها عليه عليها كذا بس لين يعني طالب طلاب اشرح '
  + 'شرح وضح خلفون مثال تمرين لما يوم حال مال حق طيب زين يلا ممكن هات عطني اعطني طلع جيب خبرني قول قولي ابسط صوره ثاني اول ثالث ناتج نتيجه المطلوب معطي').split(' '));
const bare = (w) => { const b = w.replace(/^(?:وال|بال|فال|كال|لل|ال|و(?=.{4})|ب(?=.{4})|ل(?=.{4}))/, ''); return /^اولي/.test(b) ? 'اولي' : b.length < 4 ? b : b.replace(/(?:ات|ين|ون|ان|يه|ها|هم|ه|ي|ا)$/, ''); }; // (a prime is not «the first»; «جا» stays whole)
/** The shapes of its maths: a square of the unknown, two equations, a list of numbers… */
const SHAPES = [
  ['x2', /[xy]\^2/], ['x3', /[xy]\^3/], ['a^x', /\d\^\(?-?[xن]/], ['^', /\^/], ['^-', /\^\(?-/], ['^/', /\^\(-?\d+\/\d/], ['eq', /[xy)\d]\s*=/], ['=0', /=\s*0(?!\.)/], ['<', /[<>]/], ['xy', /x.*y|y.*x/], ['y=', /y\s*=/], ['2=', /=.*=/],
  ['sqrt', /sqrt/], ['pi', /(?:^|\s)pi/], ['%', /%/], ['a:b', /\d\s*:\s*\d/], ['pt', /\(-?[\d.]+;/], ['2pt', /\(-?[\d.]+;.*\(-?[\d.]+;/], ['a/b', /(?<![\^(\d])\d+\/\d+/], ['a(x)', /\d\s*\(-?\d*[xy]/], [')(', /\)\s*\(/], ['x/', /\)\s*\/|[xy]\s*\/|\/\s*[xy(]/],
  ['list', /(?:-?[\d.]+\s*(?:,|و)\s*){3}/], ['x', /[xy]/], ['f(x)', /(?:^|[^ء-ي])[دهعقر]ـ?\s?\((?:x|-?\d+)\)/], ['*10^', /10\s*\^/], ['f^-1', /\^\s*\(?-1\)?\s*\(/],
];
const SUM = /^[\s\d.+\-*/()=^]+$/;
/** What a sentence says about its lesson: stems of its words, and the shapes of its maths. */
export function clues(text) {
  const t = plainAsk(String(text)).replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/(?:^|\s)(?:ال|بال|لل)?(?:جيب|جيوب) (?:ال)?تمام(?=\s|$)/g, ' جيبتمام ').replace(/(?:^|\s)(?:ال|بال|لل)جيب(?=\s|$)/g, ' جيبزاويه '); const out = new Set(); // («الجيب» the sine; «جيب لي» is another word)
  for (const w of t.split(/[^ء-ي]+/)) { if (w.length < 2 || STOP.has(w)) continue; const b = bare(w); if (b.length > 1 && !STOP.has(b)) out.add(b); }
  for (const [k, re] of SHAPES) if (re.test(t)) out.add(`#${k}`);
  const maths = t.replace(/[^\d.+\-*/()=^\s]/g, ''); if (SUM.test(maths) && !/[xy]/.test(t) && /\d\s*[-+*/]\s*\(?\s*\d/.test(maths)) { out.add('#sum'); if ((maths.match(/\d\s*[-+*/]\s*\(?\s*(?=\d)/g) || []).length > 1) out.add('#sums'); }
  return out;
}

// ------------------------------------------------------------------ the index

const SHOWN = 4; // worked examples read per topic
const BAG = 0.5; // the lesson's own words, against how close the question is to one we know
const OTHER = 0.8; // a lesson of the other grade
let docs = null; let df = null; let todo = null; let asked = null; // asked: our sample questions, each as its own clues
function begin() { docs = []; df = new Map(); asked = []; todo = OM_LESSONS.flatMap((l) => l.topics.map((id, i) => [l, id, i])); }
function one([l, id, i]) {
  const d = new Map(); const add = (s, w) => { for (const k of clues(s || '')) if ((d.get(k) || 0) < w) d.set(k, w); };
  add(l.title, i ? 0.6 : 1); for (const n of l.names) add(n, i ? 0.6 : 1); add(IDEA_WORDS[l.key], 0.85); add(IDEA_WORDS[id], 1);
  for (const q of i ? [] : (IDEA_ASKED[l.key] || '').split('|')) { const c = clues(q); if (c.size) asked.push({ key: l.key, grade: l.grade, topic: id, c }); for (const k of c) if ((d.get(k) || 0) < 0.7) d.set(k, 0.7); }
  const t = T.get(id);
  if (t) {
    add(t.name, 1); for (const a of t.aliases || []) add(a, 1); add(OM_STORIES[id]?.[0], 0.2);
    const P = t.params(); const n = Math.min(SHOWN, P.length); const seen = new Map();
    for (let k = 0; k < n; k += 1) {
      const L = makeLesson(t, P[Math.floor((k * P.length) / n)]); for (const w of clues(L.example.q)) seen.set(w, (seen.get(w) || 0) + 1 / n);
      add(L.goal, 0.6); add(L.check.q, 0.6); add(L.example.steps.map((s) => s.why || '').join(' '), 0.35); add(L.slip?.why, 0.3);
    }
    for (const [w, f] of seen) { const v = 0.5 + 0.6 * f; if ((d.get(w) || 0) < v) d.set(w, v); }
  }
  docs.push({ key: l.key, grade: l.grade, topic: id, d });
}
/** Reads a few more lessons into the index (the page calls it while nothing happens, so the first question does not wait). @returns {boolean} is it whole? */
export function warmIdeas(n = 4) {
  if (!docs) begin(); for (const x of todo.splice(0, n)) one(x); if (todo.length) return false;
  if (!df.size) { const in_ = new Map(); for (const x of docs) for (const k of x.d.keys()) { if (!in_.has(k)) in_.set(k, new Set()); in_.get(k).add(x.key); } for (const [k, v] of in_) df.set(k, v.size); for (const a of asked) a.norm = Math.sqrt([...a.c].reduce((t, k) => t + idf(k) ** 2, 0)) || 1; }
  return true;
}
const idf = (k) => (df.has(k) ? Math.log((OM_LESSONS.length + 1) / (df.get(k) + 0.5)) : 0);

/** Words (or a shape of the maths) that name one lesson when they stand together: [seen in the plain question, lesson]. */
const SIGNS = [
  [/قيم\S*(?!.*(?:جا|جتا|ظا|داله|[دهعقر]\(|عظمي|صغري)).*(?:لما|اذا|عندما|حيث|لو) (?:كان\S* )?[ء-يxy] = -?\d/, 'om9-1-3-2'], [/^حلل(?: بالكامل| العباره)*(?!.* [+-] .* [+-] ) -?[\d^]*[ء-يxy\d^]*([ء-يxy])[ء-يxy\d^]* [+-] [ء-يxy\d^]*\1/, 'om9-1-6-2'],
  [/(?:^|\s)(?:ال)?اتجاه [ء-ي] من [ء-ي](?=\s|$)/, 'om10-2-11-5'], [/(?:راتب|دخل)\S*\s.*ضريب|ضريب\S*\s.*(?:راتب|دخل)/, 'om9-2-17-2'], [/(?:^|\s)ك?عدد عادي(?=\s|$)/, 'om9-1-2-4'], [/(?:^|\s)(?:ال)?(?:حد|حدين|حدود) (?:ال)?(?:جاي\S*|تالي\S*|قادم\S*)(?=\s|$)/, 'om9-1-9-1'],
  [/نسب\S* (?:ال)?(?:مئويه |ميويه )?(?:لل|ال)?(?:زياده|نقص|نقصان|انخفاض)(?=\s|$)/, 'om9-2-10-1'], [/^حل (?:ال)?(?:معادله )?(?=.*=)(?!.*\^)[\d().+\- *×÷\/]*([ء-يxy])(?:[\d().+\-=\s*×÷\/]|\1)*$/, 'om9-1-6-4'],
  [/^(?!.*متشابه).*(?:مخروط|اسطوان|هرم|(?:^|\s)(?:ال)?كره).*(?:حجم|سعت|جانبي|تنملي|لتر)/, 'om9-2-16-3'], [/مجموع[هة]\S* .*(?:تقاطع|اتحاد)|(?:تقاطع|اتحاد).*مجموعه(?! (?:ال)?حل)/, 'om9-1-9-2'],
  [/%.*(?:كم|بكم) (?:كان|كانوا|كانت)(?=\s|$)|(?:كم|بكم) (?:كان|كانوا|كانت)(?=\s|$).*%|%.*(?:كم|بكم) (?:سعره |ثمنه )?قبل/, 'om9-2-10-1'], [/^(?!.*(?:مقياس|خريطه|نموذج|متشابه|مثلث|تقسم|متجه)).*\d\s*:\s*\d/, 'om9-2-10-2'],
  [/(?:^|\s)(?:عامل|عوامل|قاسم|مضاعف|مضاعفات) (?:ل|لل|ال)?\s?\d|كل \d+ .*كل \d+ .*(?:مع بعض|يلتق|يتقابل|نفس (?:ال)?وقت)|(?:مضاعف|عامل) مشترك/, 'om9-1-1-2'], [/(?:^|\s)(?:انعكاس|اعكس|انسحاب|(?:حرك|دور|ازح|زح|نزيح|ندور|دورنا\S*|كبر|صوره) (?:ال)?(?:نقطه|مثلث|شكل))/, 'om9-1-8-3'],
  [/كثاف\S*(?! (?:ال)?تكرار)/, 'om9-2-13-2'], [/(?:ال)?نقطه (?:ال)?تحول|رسم تخطيطي|راس (?:ال)?(?:منحني|قطع)/, 'om10-2-9-4'], [/بسط (?:-?\d*[ء-ي](?:\^\d)? [+-] )+-?\d*[ء-ي](?:\^\d)?(?=\s|$)|بسط .*\d[ء-ي] [+-] \d*[ء-ي](?=\s|$)/, 'om9-1-3-3'], [/بسط \d*[ء-ي](?:\^\d)? [*\/] \d*[ء-ي]/, 'om9-1-3-5'],
  [/احتمال.*(?:ثنتين|الاثنين|كلهن|كلهم|ثلاثتهن|علي (?:ال)?اقل|وحده بس|واحد بس|ولا وحده)|(?:ثنتين|سحبتين|كرتين|من كل كيس).*احتمال/, 'om10-2-12-2'], [/(?:معادله|بالشكل|بصوره|علي شكل|اكمال).*\([^)]*\)\s?\^\s?2|اكمال (?:ال)?مربع/, 'om10-2-9-1'], [/\(\s?-?\d+ ?(?:±|زائد او ناقص) ?sqrt|(?:ال)?قانون (?:ال)?عام|(?:ال)?مميز/, 'om10-2-9-2'],
  [/(?:^|[^ء-ي])[دهعقر]ـ?\s?\((?:x|-?\d+)\)|∘/, 'om10-1-8-1'], [/متجه\S*(?: \S+)* = \(.*(?:\d[ء-ي] |[ء-ي] [+-] \d*[ء-ي])|\(-?\d+; -?\d+\).*اوجد (?:-?\d*[ء-ي] [+-] \d*[ء-ي]|\d[ء-ي])(?=\s|$)/, 'om10-2-14-3'],
  [/(?:فيات|تكرار\S*|جدول تكراري).*(?:وسط|متوسط|وسيط|منوال)|(?:وسط|متوسط|وسيط|منوال).*(?:فيات|تكرار)/, 'om10-1-5-2'], [/تكرار\S* (?:ال)?تراكمي|(?:ال)?تراكمي/, 'om10-1-7-3'], [/كثافه (?:ال)?تكرار|مدرج تكراري/, 'om10-1-7-2'],
  [/محيطي|قطعه (?:ال)?متبادله|رباعي دايري/, 'om10-1-4-2'], [/(?:تتناسب|يتناسب|تتغير|يتغير) (?:طردي|عكسي)\S* مع/, 'om10-1-6-1'], [/ارتباط|انتشار/, 'om10-1-7-1'], [/قطر (?:ال)?(?:مستطيل|مربع|شاشه)|مستطيل.*(?:طول )?قطره|مسنود|(?:سلم|حبل)(?!.*زاويه).*(?:جدار|عمود)/, 'om10-2-11-2'],
  [/(?:^|\s)(?:جا|جتا|ظا)\s?\(?(?:9[1-9]|[1-3]\d\d)|(?:^|\s)(?:جا|جتا|ظا)\s?\(?\d*x.*=|بين 0 و 360/, 'om10-2-13-1'], [/ضلعين.*زاويه (?:ال)?(?:بينهم|بينهما|محصوره).*(?:مساح)/, 'om10-2-13-4'], [/(?:ضلعين|\d+ و \d+).*زاويه (?:ال)?(?:بينهم|بينهما|محصوره)(?!.*مساح)/, 'om10-2-13-3'],
  [/زاويه (?:ال)?(?:ارتفاع|انخفاض)/, 'om10-2-11-6'], [/من (?:ال)?شمال|(?:شمال|جنوب)\S* (?:ال)?(?:شرق|غرب)|بوصله/, 'om10-2-11-5'], [/(?:اذا |لو )?(?:علم|عرفنا|نعرف)\S* ان|اخترنا واحد (?:من اللي )?يحب|بشرط/, 'om10-2-12-4'], [/بدون ارجاع|مع (?:ال)?ارجاع|ونرجعها|وما نرجعها|مرتين/, 'om10-2-12-2'],
  [/تسارع|تباط/, 'om10-1-1-5'], [/متشابه\S*.*(?:حجم|مساح)|(?:حجم|مساح).*متشابه/, 'om9-2-12-3'], [/متشابه(?!.*(?:حجم|مساح|حد))/, 'om9-2-12-2'], [/(?:حد|حدين|حدود) (?:ال)?(?:اعلي|ادني|عليا|دنيا)/, 'om9-1-5-3'], [/(?:متناظر|متبادلتين|متحالف)/, 'om9-1-4-2'],
  [/(?:زاويتين|زاويه).*(?:ثالثه|ثانيه).*مثلث|مثلث.*زاوي.*(?:ثالثه|ثانيه)(?!.*ضلع)/, 'om9-1-4-4'], [/قبل (?:ال)?(?:خصم|زياده|تخفيض|ضريبه)|كم كان\S* قبل|(?:ال)?سعر (?:ال)?اصلي/, 'om9-2-10-1'], [/(?:يخلص|يبني|يبنوا|يحتاج|ينجز|يكفي)\S*.*(?:عامل|عمال|ايام|يوم)|(?:عمال|عاملين|حنفي|مضخ|مكاين).*(?:يوم|ايام|ساع|دقي|دقاي)|(?:يوم|ايام|ساع|دقي|دقاي).*(?:عمال|عاملين|حنفي|مضخ|مكاين)/, 'om9-2-10-4'],
];
/** The lessons whose words these are, best first: [{key, topic, score, weight}] (score: how much of what he said the lesson speaks of; weight: how telling those words are). */
export function rankLessons(text, grade = null) {
  warmIdeas(Infinity); const q = [...clues(text)].map((k) => [k, idf(k)]); const all = q.reduce((s, [, w]) => s + w, 0); const best = new Map();
  if (all) {
    for (const x of docs) {
      let weight = 0; let word = 0; let said = 0; for (const [k, w] of q) { const v = (x.d.get(k) || 0) * w; weight += v; if (k[0] !== '#') { word += v; if (v > 0.5) said += 1; } } if (!weight) continue;
      const score = BAG * (weight / all) * (grade && x.grade !== grade ? OTHER : 1); const o = best.get(x.key); if (!o || score > o.score) best.set(x.key, { key: x.key, topic: x.topic, score, weight, word, said });
    }
    // how close it is to a question we know of that lesson (the two closest ones count)
    const norm = Math.sqrt(q.reduce((s, [, w]) => s + w * w, 0)); const W = new Map(q); const near = new Map();
    for (const a of asked) { let v = 0; for (const k of a.c) if (W.has(k)) v += W.get(k) ** 2; if (!v) continue; v /= norm * a.norm; const n = near.get(a.key) || [0, 0]; if (v > n[0]) near.set(a.key, [v, n[0]]); else if (v > n[1]) near.set(a.key, [n[0], v]); }
    for (const [key, [a, b]] of near) { const o = best.get(key); if (o) o.score += (1 - BAG) * (0.75 * a + 0.25 * b) * (grade && omLesson(key).grade !== grade ? OTHER : 1); }
  }
  const t = plainAsk(String(text)).replace(/ئ/g, 'ي').replace(/ؤ/g, 'و');
  for (const [re, key] of SIGNS) if (re.test(t)) { const l = omLesson(key); const o = best.get(key) || { key, topic: l.topics[0], score: 0.2, weight: 0, word: 0, said: 0 }; if (!o.sign) best.set(key, { ...o, score: o.score + (grade && l.grade !== grade ? 0.15 : 0.3), weight: o.weight + 4, word: o.word + 4, said: o.said + 1, sign: true }); }
  return [...best.values()].sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------ the lesson, when it is sure

const SURE = { agree: 0.97, told: 0.8, score: 0.4, weight: 4, word: 1.5, ahead: 0.76, against: 0.6, least: 0.3 };
/** Of the telling words of a sentence without numbers, the part the two books know («التفاعل بين الحمض والقاعدة» is chemistry). */
function known(text) { const W = [...clues(text)]; if (W.some((k) => k[0] === '#') || /\d/.test(plainAsk(String(text)))) return 1; return W.length ? W.filter((k) => df.has(k)).length / W.length : 0; }
/**
 * The lesson a question belongs to, or null when it is not sure. A topic that read the whole question must also be the best by its
 * words (a topic can read the numbers of another lesson's question); by words alone the best lesson must be well ahead of the second,
 * with real words of it in the sentence (a shape of the maths is not enough).
 * @param {string} text
 * @param {{grade?: number|null, read?: {key: string, topic: string, told?: boolean}|null, weight?: number, words?: number}} [o] read: the topic that could read it
 *   (askOwn), or the idea its words describe (lessonByTalk: told) · weight, words: how much must be said when the sentence is less than a question
 * @returns {{key: string, topic: string}|null}
 */
export function sureLesson(text, { grade = null, read = null, weight = 0, words = 1 } = {}) {
  const R = rankLessons(text, grade); const [a, b] = R; if (!a) return read ? { key: read.key, topic: read.topic } : null; const k = known(text);
  const own = R.find((x) => x.key === read?.key)?.score || 0;
  if (read && k >= (read.told ? 0.75 : 0.6) && own >= SURE.least && own >= a.score * (read.told ? SURE.told : SURE.agree)) return { key: read.key, topic: read.topic };
  if (a.score * k < SURE.score || a.weight < Math.max(weight, SURE.weight) || a.said < words || a.word < SURE.word || (b?.score || 0) > a.score * (read ? SURE.against : SURE.ahead)) return null;
  return { key: a.key, topic: a.topic };
}

// ------------------------------------------------------------------ the idea, in a few words

const uniq = (L, n) => [...new Set(L.filter(Boolean))].slice(0, n);
/** «نطرح 3 ← نقسم على 2» → «نطرح ← نقسم»: the steps without the numbers of our own example. */
const steps = (l) => uniq(l.example.steps.map((s) => String(s.why || '').replace(/:.*$/, '').replace(/\s*(?:على|في)?\s*\(?-?[\d.]+[^ء-ي]*$/, '').trim()).filter((w) => w.length > 2 && !/^(?:السؤال|الجواب|المعطى|العبارة|المعادلة|العدد|الدالة|الكسر|النقطة)$/.test(w) && !/[\dx=]/.test(w)), 4).join(' ← ');
const ideas = new Map();
/**
 * What a colleague would tell Claude about a lesson before the question: the idea, how the book does it, what pupils get
 * wrong, and what Khalfoun has ready for it. Our own words, from the lesson's own examples; no answer to his question.
 */
export function ideaOf(key, topic = null) {
  const L = omLesson(key); if (!L) return null; const id = topic && T.has(topic) ? topic : L.topics.find((x) => T.has(x)); if (!id) return null; const k = `${key} ${id}`; if (ideas.has(k)) return ideas.get(k);
  const P = T.get(id).params(); const all = P.map((p, i) => (i < 8 ? makeLesson(T.get(id), p) : null)).filter(Boolean); const plan = choosePlan(key, { topic: id });
  const out = {
    key, topic: id, grade: L.grade, term: L.term, unit: L.unit, unitTitle: L.unitTitle, code: L.code, title: L.title, part: T.get(id).name,
    idea: uniq(all.map((l) => l.goal), 3), how: uniq(all.map(steps), 6).sort((a, b) => b.length - a.length)[0] || '', slip: uniq(all.map((l) => l.slip?.why), 2),
    way: plan?.way || null, wayName: wayById(plan?.way)?.ar || null, scene: plan?.scene || null, act: plan?.act || null, example: exampleOf(id, 0).title,
  };
  ideas.set(k, out); return out;
}
const TERMS = ['', 'الأول', 'الثاني'];
/**
 * The same in one line for Claude, with the question (it goes with every such question, so it is short).
 * o.own: Khalfoun can show it on his numbers once Claude's answer agrees (maths_lesson op mine) · o.way: the strategy he named
 */
export function ideaNote(key, topic = null, { own = false, way = null } = {}) {
  const i = ideaOf(key, topic); if (!i) return ''; const say = (s) => sayMaths(s, { digits: 'arabic' }); const w = wayById(way) || wayById(i.way); const part = omLesson(key).topics[0] === i.topic ? '' : ` part=${i.topic}`;
  const line = (ideas, slips) => [`${i.grade === 9 ? 'التاسع' : 'العاشر'}، الفصل ${TERMS[i.term]}، درس ${i.code} «${i.title}»${i.part && i.part !== i.title ? ` (${i.part})` : ''}`, `الفكرة: ${i.idea.slice(0, ideas).map(say).join(' / ')}`,
    i.how && `الطريقة: ${say(i.how)}`, slips && i.slip.length && `غلط الطلاب: ${i.slip.slice(0, slips).map(say).join(' / ')}`, w && `يناسبه الشرح ${w.ar} (${w.id})`, `الدرس الجاهز: maths_lesson op=open grade=${i.grade} lesson=${i.code}${part}`, own && 'وجاهز بأرقام سؤاله: maths_lesson op=mine'].filter(Boolean).join('. ');
  return [[3, 2], [2, 1], [1, 1], [1, 0]].map(([a, b]) => line(a, b)).find((x, n) => x.length <= NOTE || n === 3).slice(0, NOTE + 60);
}
/** Longest line that goes with a question. */
const NOTE = 460;

/** «قانون الجيب» names a lesson, not a unit: the unit it is in. @returns {{unit: object, lesson: object}|null} */
export function unitOfLesson(text, grade = null) { const f = findLesson(text, { grade }); return f ? { unit: OM_UNITS.find((u) => u.lessons.some((l) => l.key === f.lesson.key)), lesson: f.lesson } : null; }
/** For Claude's `curriculum` tool: the idea of the lesson it asked about (or named in words) in a unit of the two books; {} for the others. */
export function ideaIn(unit, lesson = null, text = '') {
  const f = lesson?.key ? { lesson, topic: null } : text && unit?.lessons?.some((l) => l.key) ? findLesson(text, { grade: unit.grade }) : null; if (!f || !unit.lessons?.some((l) => l.key === f.lesson.key)) return {};
  const i = ideaOf(f.lesson.key, f.topic); if (!i) return {}; const say = (s) => sayMaths(s, { digits: 'arabic' });
  return { idea: { lesson: `${i.code} ${i.title}`, idea: i.idea.map(say), method: say(i.how), usualSlip: i.slip.map(say), way: i.way, ...(i.scene ? { scene: i.scene } : {}), ...(i.act ? { move: i.act } : {}), terms: omLesson(f.lesson.key).names } };
}
