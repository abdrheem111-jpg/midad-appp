// Khalfoun 5.13: he teaches any lesson of the grade 9 and 10 books at once, on the PC, without waiting for
// Claude. For a lesson he picks the strategy that fits it best (core/explain-ways.js: a story, a drawing, a
// table, two cards to compare, «وين الغلط؟», backwards, step by step…), the scene that shows it and the living
// move that carries it, all on the same numbers, and he knows the next strategy when the class did not get it.
//   plansFor('om9-1-4-2')            → the ways to teach that lesson, best first
//   teachScene(plan, lesson, build)  → the whole explanation as one live scene
//   askOwn('حلل س² + ٥س + ٦')        → the teacher's own question, worked out on his numbers
// Pure: no DOM, no files, no network.

import { OM_LESSONS, omLesson, lessonOfTopic } from './curriculum-om-9-10.js';
import { TEMPLATES, makeLesson, sayMaths } from './maths-lessons.js';
import { WAYS, wayById } from './explain-ways.js';
import { ideaMove, slipMove, stepMoves, storyMove } from './om-moves.js';
import { readAsk, tookAll } from './om-read.js';
import { OM_STORIES } from './om-stories.js';

const T = new Map(TEMPLATES.map((t) => [t.id, t]));
const LETTERS = ['أ', 'ب', 'ج', 'د'];
/** The older topics of the library (written before the ways): a drawing first, then the steps. */
const OLD = { 'g9-simultaneous': ['steps', 'picture'], 'g9-inequality': ['picture', 'steps'], 'g9-factor': ['picture', 'steps'], 'g10-quadratic': ['steps', 'picture'], 'g9-trig': ['picture', 'steps'] };
const isLines = (l) => l.scene.kind === 'figure' && l.scene.data.lines === true;

// ------------------------------------------------------------------ the plans

const RICH = new WeakMap();
/**
 * The same example with what its topic did not write: the topic's story and activity, its slip set beside the right line (to compare),
 * its steps in a table. What is made here comes after what the topic wrote for itself.
 */
export function rich(lesson) {
  if (lesson.made) return lesson; const was = RICH.get(lesson); if (was) return was; const [story, act] = OM_STORIES[lesson.topic] || []; const made = new Set(); const out = { ...lesson, made };
  if (!out.hook && story) { out.hook = story; made.add('story'); } if (!out.stage && act) { out.stage = act; made.add('act'); made.add('hands'); }
  if (!out.cmp && out.slip) { out.cmp = [[String(out.slip.wrong), `غلط: ${out.slip.why}`], [String(lesson.ans), 'صح']]; made.add('compare'); }
  const S = lesson.example.steps; if (!out.table && S.length > 1) { out.table = [['الخطوة', 'ليش'], ...S.filter((st) => st.why).slice(0, 4).map((st) => [st.expr, st.why])]; if (out.table.length > 2) made.add('table'); else delete out.table; }
  RICH.set(lesson, out); return out;
}
/** Every way this one example can be taught in, the topic's best first. */
export function waysOf(L) {
  const lesson = rich(L); const t = T.get(lesson.topic); const want = t?.ways || OLD[lesson.topic] || ['picture', 'steps'];
  const can = { hands: lesson.stage || lesson.hook, story: lesson.hook, act: lesson.stage, picture: !isLines(lesson), table: lesson.table, compare: lesson.cmp, steps: true, reverse: lesson.back, example: lesson.slip, question: true };
  const own = WAYS.map((w) => w.id).filter((w) => !lesson.made.has(w));
  return [...new Set([...want, ...own, ...['story', 'act', 'hands', 'compare', 'table']])].filter((w) => can[w]);
}
const planOf = (lesson, way, key) => ({ lesson: key || lessonOfTopic(lesson.topic)?.key || null, topic: lesson.topic, way, scene: isLines(lesson) ? null : lesson.scene.kind, act: actId(lesson, way) });
function actId(l, way) { const a = way === 'example' ? slipMove(l) : way === 'story' ? storyMove(l) : ideaMove(l); return a?.id || null; }

const made = new Map();
/** The n-th worked example of a topic (round), ready to teach. */
export function exampleOf(topic, n = 0) {
  const t = T.get(topic); if (!t) return null; const P = t.params(); const i = ((n % P.length) + P.length) % P.length; const id = `${topic}-${String(i + 1).padStart(2, '0')}`;
  if (!made.has(id)) { if (made.size > 200) made.clear(); made.set(id, makeLesson(t, P[i], id)); } return made.get(id);
}

/**
 * The ways to teach a lesson of the books, best first: the main topic's own ways, then the other topics of the
 * same lesson. Never empty for a lesson that exists.
 * @param {string} key «om9-1-4-2»
 * @returns {{lesson: string, topic: string, way: string, scene: string|null, act: string|null}[]}
 */
export function plansFor(key) {
  const L = omLesson(key); if (!L) return [];
  return L.topics.filter((t) => T.has(t)).flatMap((t) => { const l = exampleOf(t, 0); return waysOf(l).map((w) => planOf(l, w, key)); });
}
/** The plan to start with. o: topic · way (the teacher named one) · tried (ways already used) · rank (what worked with his classes, core/right-way.js). */
export function choosePlan(key, { topic = null, way = null, tried = [], rank = null } = {}) {
  let P = plansFor(key); if (topic && P.some((p) => p.topic === topic)) P = P.filter((p) => p.topic === topic); if (!P.length) return null;
  if (way) { const w = P.find((p) => p.way === way); if (w) return w; }
  const main = P.filter((p) => p.topic === P[0].topic); let list = main.filter((p) => !tried.includes(p.way)); if (!list.length) list = main;
  if (rank) { try { const r = rank(key, list); if (Array.isArray(r) && r.length) list = r.filter((p) => list.some((q) => q.way === p.way && q.topic === p.topic)); } catch { /* his own order stands */ } }
  return list[0] || main[0];
}
/** The next way for an example that is on the card now: another rung, never the one just used. */
export function nextWay(lesson, tried = [], want = null) {
  const L = waysOf(lesson); if (want && L.includes(want)) return want; const left = L.filter((w) => !tried.includes(w)); const last = wayById(tried.at(-1))?.rung;
  return left.find((w) => wayById(w).rung !== last) || left[0] || L.find((w) => w !== tried.at(-1)) || L[0];
}

// ------------------------------------------------------------------ one explanation

const OPEN = { hands: 'نجربها بالأشياء', story: 'نبدأ بقصة', act: 'نمثلها في الصف', picture: 'نشوفها بالرسم', table: 'نشوفها بجدول', compare: 'نقارن شيئين', steps: 'نحلها خطوة خطوة', reverse: 'نبدأ من الجواب ونرجع', example: 'ندور الغلط', question: 'أسألكم وأنتم توصلون' };
const cut = (s, n = 138) => { const t = String(s).trim(); if (t.length <= n) return t; const c = t.slice(0, n - 1); return `${c.slice(0, Math.max(40, c.lastIndexOf(' ')))}…`; };

/**
 * The whole explanation as one live scene, built by its strategy.
 * @param {{way: string}} plan
 * @param {object} lesson exampleOf(…) or askOwn(…).lesson
 * @param {(kind: string, data: object, o: object) => object} buildScene core/live-scenes.js buildScene
 * @param {{digits?: string, calm?: boolean, quiz?: boolean, mine?: boolean}} [o] mine: the teacher's own question (the answer is what he asked for)
 */
export function teachScene(plan, L, buildScene, o = {}) {
  const lesson = rich(L); const sc = buildScene(lesson.scene.kind, lesson.scene.data, o); if (!sc.ok) return sc;
  const say = (s) => cut(sayMaths(s, o)); const first = sc.beats[0].state; const last = sc.beats.at(-1).state; const way = waysOf(lesson).includes(plan.way) ? plan.way : waysOf(lesson)[0];
  const info = { id: lesson.id, grade: lesson.grade, gradeName: lesson.gradeName, unit: lesson.unit, topicName: lesson.topicName, title: lesson.title, goal: lesson.goal, way, wayName: wayById(way).ar };
  const beats = []; const put = (b) => beats.push({ ms: 2300, anim: 'teacher_point', state: last, ...b });
  const idea = o.calm ? null : ideaMove(lesson); const acts = o.calm ? new Map() : stepMoves(lesson); const S = lesson.example.steps; const n = S.length;

  // ---- the parts an explanation is made of
  const scene = (ask) => { if (isLines(lesson)) return; sc.beats.forEach((b, i) => beats.push(ask && !b.ask && i ? { ...b, ask: say('وش تلاحظون؟ 🤔') } : b)); };
  const move = () => { if (idea) put({ op: 'idea', act: idea, say: say(`${lesson.goal}`), ms: 2600 }); };
  const worked = (ask) => S.forEach((st, i) => {
    const end = i === n - 1; const act = acts.get(i);
    put({ op: 'worked', ms: 2200, anim: i === 0 ? 'write' : end ? 'teacher_point' : 'write_fast', lesson: { ...info, steps: S, shown: i + 1 }, ...(act ? { act } : {}),
      ...(n > 1 && end ? { ask: say('كم الجواب؟ 🤔') } : ask && i ? { ask: say(i === 1 ? 'وش الخطوة الجاية؟ 🤔' : 'وبعدها؟ 🤔') } : {}), say: say(`${i === 0 && !o.mine ? 'مثال: ' : ''}${st.why ? `${st.why}: ` : ''}${st.expr}`) });
  });
  const hook = (text, icon, act) => put({ op: 'hook', ms: 3000, anim: 'present', emotion: 'happy', lesson: { ...info, icon, text: sayMaths(text, o) }, say: say(text), ...(act && !o.calm ? { act } : {}) });
  const back = () => lesson.back && put({ op: 'back', ms: 2800, anim: 'think', ask: say('كيف نتأكد إن الجواب صح؟ 🤔'), lesson: { ...info, answer: lesson.ans, expr: lesson.back.expr, why: lesson.back.why }, say: say(`${lesson.back.why}: ${lesson.back.expr}`) });
  const slip = () => {
    const a = o.calm ? null : slipMove(lesson); if (a) put({ op: 'idea', act: a, ms: 2600, say: say('طالب حلها كذا… انتبهوا') });
    const L = { ...info, q: lesson.example.q, wrong: lesson.slip.wrong, why: lesson.slip.why, right: lesson.ans };
    put({ op: 'slip', ms: 2400, anim: 'think', lesson: { ...L, shown: 0 }, say: say(`طالب جاوب: ${lesson.slip.wrong}`) });
    put({ op: 'slip', ms: 3000, anim: 'explain', ask: say('وين الغلط؟ 🤔'), lesson: { ...L, shown: 1 }, say: say(lesson.slip.why) });
  };
  const compare = () => lesson.cmp.slice(0, 3).forEach(([e, w], i, A) => put({ op: 'compare', ms: 2500, lesson: { ...info, cards: A, shown: i + 1 }, ...(i === 1 ? { ask: say('وش الفرق بينهم؟ 🤔') } : {}), say: say(`${e}: ${w}`) }));
  const table = () => {
    const R = lesson.table; const wide = R[0].length > R.length || R.length <= 3; const m = (wide ? R[0].length : R.length); const L = { ...info, rows: R, wide };
    if (m > 2) put({ op: 'table', ms: 2600, lesson: { ...L, shown: m - 1 }, say: say(`نرتبها في جدول: ${R[0].filter(Boolean).slice(0, 3).join('، ')}`) });
    put({ op: 'table', ms: 2600, ask: say('وش نحط في الأخير؟ 🤔'), lesson: { ...L, shown: m }, say: say(`${(wide ? R.map((r) => r.at(-1)) : R.at(-1)).filter(Boolean).slice(0, 4).join('، ')}`) });
  };
  const see = () => { if (!isLines(lesson)) beats.push({ ...sc.beats.at(-1), ask: undefined }); };

  // ---- the opening: for a lesson of the book its name and idea, for his own question the question
  if (o.mine) put({ op: 'intro', ms: 1700, anim: 'present', emotion: 'happy', lesson: info, state: first, say: say(`${OPEN[way]}: ${lesson.title}`) });
  else put({ op: 'intro', ms: 2400, anim: 'present', emotion: 'happy', lesson: info, state: first, say: say(`درس اليوم: ${lesson.topicName} 📚 ${OPEN[way]}`) });

  switch (way) {
    case 'story': { const roll = o.calm ? null : storyMove(lesson); hook(lesson.hook, '📖', roll); scene(); move(); worked(); break; }
    case 'hands': hook(lesson.stage || lesson.hook, '🤲'); move(); scene(); worked(); break;
    case 'act': hook(lesson.stage, '🎭'); move(); scene(); worked(); break;
    case 'table': table(); move(); worked(); see(); break;
    case 'compare': compare(); move(); worked(); see(); break;
    case 'example': slip(); worked(); see(); break;
    case 'reverse': worked(); back(); see(); break;
    case 'question': scene(true); worked(true); break;
    case 'steps': move(); worked(true); see(); break;
    default: scene(); move(); worked();
  }
  // ---- the class tries one
  if (o.quiz !== false) {
    const c = lesson.check; const Q = { ...info, q: c.q, choices: c.choices, answer: c.answer };
    put({ op: 'quiz', ms: 2000, anim: 'think', ask: say(`${c.q} 🤔`), say: 'فكروا… أ، ب، ج، ولا د؟', lesson: { ...Q, reveal: 0 } });
    put({ op: 'reveal', ms: 2800, anim: 'celebrate', emotion: 'happy', say: say(`الجواب ${LETTERS[c.answer]}: ${c.choices[c.answer]} 👏`), lesson: { ...Q, reveal: 1 } });
  }
  return { ok: true, kind: sc.kind, title: sayMaths(`${lesson.gradeName && !o.mine ? `الصف ${lesson.gradeName} · ` : ''}${lesson.title}`, o), beats, lessonId: lesson.id, lesson: true, way };
}

// ------------------------------------------------------------------ finding what he means

const prep = (s) => String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/[؟?!،,.:«»"()]/g, ' ').replace(/\s+/g, ' ').trim();
const bare = (w) => w.replace(/^(?:وال|بال|فال|كال|لل|ال|و(?=.{4})|ب(?=.{4})|ل(?=.{4}))/, '').replace(/(?:ات|ين|ون|ان|يه|ه|ي)$/, '');
const words = (s) => prep(s).split(' ').map(bare).filter((w) => w.length > 1);
let NAMES = null;
function names() {
  return (NAMES ||= OM_LESSONS.flatMap((l) => [...new Set([l.title, ...l.names, ...l.topics.flatMap((t, i) => (i < 3 && T.has(t) && T.get(t).ways ? [T.get(t).name, ...T.get(t).aliases] : []))])].map((name, i) => ({ l, w: words(name), topic: null, main: i === 0 })))
    .concat(OM_LESSONS.flatMap((l) => l.topics.filter((t) => T.get(t)?.ways).flatMap((t) => [T.get(t).name, ...T.get(t).aliases].map((name) => ({ l, w: words(name), topic: t, main: false }))))).filter((q) => q.w.length));
}
/**
 * The lesson of the books he names («التحليل إلى العوامل», «قانون جيب التمام», «زوايا المثلث»), or null.
 * @returns {{lesson: object, topic: string|null, score: number}|null}
 */
export function findLesson(text, { grade = null } = {}) {
  const q = words(text); if (!q.length || q.length > 9) return null; let best = null;
  for (const n of names()) {
    if (grade && n.l.grade !== grade) continue;
    const hit = n.w.filter((w) => q.includes(w)).length; if (!hit) continue; const all = hit === n.w.length; const cover = hit / q.length; const score = (all ? 1 : hit / n.w.length) * 0.55 + cover * 0.4 + (n.main ? 0.03 : 0) + (n.topic ? 0.01 : 0) + Math.min(0.03, n.w.length * 0.006);
    if ((all || hit / n.w.length > 0.74) && (cover >= 0.75 || (all && n.w.length > 1 && cover >= 0.5)) && (!best || score > best.score + 1e-9)) best = { lesson: n.l, topic: n.topic, score };
  }
  return best && best.score > 0.72 ? best : null;
}

const READERS = TEMPLATES.filter((t) => t.read && t.lesson);
/**
 * The teacher's own question, on his own numbers: the topic that reads it, the worked lesson and the way.
 * null when no topic is sure. @param {{grade?: number|null, way?: string|null}} [o]
 */
/** The strings of a lesson that are read or said, with س turned back into ص (his question had only ص). */
const SAID = new Set(['title', 'goal', 'ans', 'q', 'expr', 'why', 's', 'say', 'ask', 'answer', 'wrong', 'hook', 'stage', 'rows', 'table', 'cmp']);
const inY = (v, k = null) => (typeof v === 'string' ? (SAID.has(k) ? v.replace(/x/g, 'y').replace(/(?<![ء-ي])س(?![ء-ي])/g, 'ص') : v) : Array.isArray(v) ? v.map((z) => inY(z, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([i, z]) => [i, i === 'verify' ? z : inY(z, i)])) : v);
/** His question with ص alone («حل ص² - ١٣ص + ٤٢ = ٠») is the same question with س. */
export function askOwn(text, o = {}) {
  const r = readOwn(text, o); if (r || !/(?<![ء-ي])ص(?![ء-ي])/.test(String(text)) || /(?<![ء-ي])س(?![ء-ي])|ارسم|بياني|ميل|محور|جدول/.test(String(text))) return r;
  const s = readOwn(String(text).replace(/(?<![ء-ي])ص(?![ء-ي])/g, 'س'), o); if (!s) return null; const lesson = inY(s.lesson); return { ...s, lesson, answer: lesson.ans };
}
function readOwn(text, { grade = null, way = null } = {}) {
  if (!text || String(text).length > 260) return null; let q; try { q = readAsk(text); } catch { return null; } if (!q.t || !/[\dxy]|احتمال|تطابق|متطابق|مماس|محيطيه|ارتباط|بيانات|متمم|اتحاد|مضلع|زوايا|من (?:ال)?شمال|زاويه (?:ال)?اتجاه/.test(q.t)) return null;
  const order = grade ? [...READERS.filter((t) => t.grade === grade), ...READERS.filter((t) => t.grade !== grade)] : READERS;
  for (const t of order) {
    let p = null; try { p = t.read(q); } catch { p = null; } if (!p) continue;
    let lesson; try { lesson = makeLesson(t, p); if (/undefined|NaN|Infinity/.test(JSON.stringify(lesson)) || !tookAll(q, p, lesson, t.knows)) continue; } catch { continue; }
    const w = way && waysOf(lesson).includes(way) ? way : waysOf(lesson)[0]; const key = t.lesson;
    return { topic: t.id, params: p, lesson, key, plan: planOf(lesson, w, key), answer: lesson.ans };
  }
  return null;
}
