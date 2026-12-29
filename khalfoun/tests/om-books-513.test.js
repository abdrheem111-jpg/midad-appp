// Khalfoun 5.13: the grade 9 and 10 books of Oman: every lesson is there, has its strategies and moves, and
// is found by its address, its name or the teacher's own question. Our own words and numbers, none of a book's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OM_LESSONS, OM_UNITS, lessonOfTopic, omLesson } from '../src/core/curriculum-om-9-10.js';
import { TEMPLATES, makeLesson } from '../src/core/maths-lessons.js';
import { choosePlan, exampleOf, nextWay, plansFor, teachScene, waysOf, findLesson } from '../src/core/om-teach.js';
import { lessonByName, lessonControl, lessonWay, onlyAddress, ownQuestion } from '../src/core/om-ask.js';
import { readAsk } from '../src/core/om-read.js';
import { WAYS } from '../src/core/explain-ways.js';
import { buildScene } from '../src/core/live-scenes.js';
import { resolveAct } from '../src/core/alive/brief.js';
import { lookup, parseCurriculumAsk } from '../src/core/curriculum-om.js';
import { BookTalk } from '../src/renderer/book-talk.js';
import { LessonLibrary } from '../src/renderer/lesson-library.js';

const T = new Map(TEMPLATES.map((t) => [t.id, t]));

test('the four books: 31 units and 115 lessons, each with topics of its own grade', () => {
  assert.equal(OM_UNITS.length, 31); assert.equal(OM_LESSONS.length, 115);
  const n = (g, s) => OM_LESSONS.filter((l) => l.grade === g && l.term === s).length;
  assert.deepEqual([n(9, 1), n(9, 2), n(10, 1), n(10, 2)], [40, 29, 19, 27]);
  for (const l of OM_LESSONS) {
    assert.ok(l.topics.length, `${l.key} has no topic`);
    for (const id of l.topics) { const t = T.get(id); assert.ok(t, `${l.key}: ${id}`); assert.equal(t.grade, l.grade, `${id} in ${l.key}`); assert.ok(lessonOfTopic(id)); }
    assert.ok(plansFor(l.key).length >= 2, `${l.key}: too few ways`);
  }
});

test('every lesson can be taught by a story, by acting, by a drawing or by steps, in every strategy without a fault', () => {
  let scenes = 0;
  for (const l of OM_LESSONS) for (const topic of l.topics) {
    const all = T.get(topic).params().map((p, i) => waysOf(exampleOf(topic, i))); for (const w of ['story', 'act', 'steps', 'question']) assert.ok(all.every((W) => W.includes(w)), `${topic}: ${w}`);
    const ex = exampleOf(topic, 0); const W = waysOf(ex);
    for (const w of W) {
      const s = teachScene({ way: w }, ex, buildScene, {}); scenes += 1; assert.equal(s.ok, true, `${topic} ${w}`); assert.equal(s.way, w); assert.ok(s.beats.length >= 4, `${topic} ${w}: ${s.beats.length} beats`);
      for (const b of s.beats) {
        for (const line of [b.say, b.ask].filter(Boolean)) { assert.ok(line.length <= 140, `${topic} ${w}: ${line}`); assert.doesNotMatch(line, /[A-Za-z0-9]/, `${topic} ${w}: ${line}`); }
        if (b.act?.id) assert.ok(resolveAct(b.act).move, `${topic} ${w}: ${b.act.id}`);
      }
    }
  }
  assert.ok(scenes > 1000);
});

test('the way: the teacher\'s word first, then what fits, then another rung, and what worked with his classes when it is known', () => {
  const key = 'om9-1-7-1'; assert.equal(choosePlan(key, { way: 'story' }).way, 'story');
  const first = choosePlan(key).way; const ex = exampleOf(choosePlan(key).topic, 0); const second = nextWay(ex, [first]); assert.notEqual(second, first);
  const rung = (w) => WAYS.find((x) => x.id === w).rung; assert.notEqual(rung(second), rung(first), 'a class that did not get it needs another kind of explaining');
  assert.equal(choosePlan(key, { rank: (k, L) => L.filter((p) => p.way === 'steps') }).way, 'steps'); assert.equal(choosePlan(key, { rank: () => { throw new Error('no memory'); } }).way, first);
});

// what a teacher says → the topic that must take it, and the answer (worked out by hand, not by the code)
const SAID = [
  ['كم ناقص سبعة زائد ثلاثة', 'g9-directed', '-4'], ['كم ٤ - ٩', 'g9-directed', '-5'], ['اكتب ٤٥٠٠٠ بالصيغة العلمية', 'g9-standard-form', '4.5 × 10^4'], ['قرب ٣٫٤٧٦ لمنزلتين عشريتين', 'g9-rounding', '3.48'],
  ['كم ١/٢ ÷ ١/٤', 'g9-fraction-ops', '2'], ['احسب ٢ ١/٢ + ١ ١/٤', 'g9-fraction-ops', '15/4'], ['احسب ٢/٣ × ١/٢ ÷ ١/٤ + ٧', 'g9-fraction-chain', '25/3'], ['كم ٢٠٪ من ٦٠', 'g9-percent-of', '12'], ['كم المضاعف المشترك الأصغر لـ ٦ و ٨', 'g9-hcf-lcm', '24'],
  ['حل س − ١ ١/٢ = ٣', 'g9-linear-eq', 'x = 9/2'], ['حل ٥س − ٣ = ٢س + ٩', 'g9-linear-eq', 'x = 4'], ['حل ٢ في قوس س زائد ٣ يساوي ١٦', 'g9-linear-eq', 'x = 5'], ['حل س زائد ٤ أكبر من ٩', 'g9-inequalities', 'x > 5'], ['حل سالب ٢ س أصغر من ٨', 'g9-inequalities', 'x > -4'],
  ['احسب الميل بين النقطتين ٢ و ٣ و ٥ و ٩', 'g9-gradient', '2'], ['حلل س² + ٥س + ٦', 'g9-factor-quad', '(x + 2)(x + 3)'], ['حلل س تربيع ناقص ٤٩', 'g9-diff-squares', '(x - 7)(x + 7)'], ['قسم ٤٥ بنسبة ٢:٣', 'g9-share-ratio', null],
  ['محيط دائرة قطرها ١٤', 'g9-circle-area', '14π ≈ 43.98'], ['دائرة محيطها ٤٤ كم نصف قطرها', 'g9-circle-area', '≈ 7'], ['مثلث قائم ضلعينه ٦ و ٨ كم الوتر', 'g10-pyth', '10'], ['بطاقات من ١ إلى ٢٠ كم احتمال مضاعف ٥', 'g10-prob', '1/5'],
  ['احتمال ما يطلع ٦ في النرد', 'g10-prob', '5/6'], ['احتمال صورتين في رميتين', 'g10-tree-outcomes', '1/4'], ['مثلث أضلاعه ٧ و ٢٤ و ٢٥ قائم ولا لا', 'g10-pyth-apply', null], ['احسب متوسط ٤ و ٦ و ١١', 'g10-averages', null],
];
test('his own question: the right topic and the right answer, on his numbers', () => {
  for (const [t, topic, ans] of SAID) { const r = ownQuestion(t, { bare: true }); assert.equal(r?.topic ?? null, topic, t); if (ans) assert.equal(String(r.answer), ans, t); if (r) { assert.ok(r.key, `${t}: no lesson`); assert.equal(teachScene(r.plan, r.lesson, buildScene, { mine: true, quiz: false }).ok, true); } }
});

test('a question he did not take in whole is not answered (another tool, or Claude, takes it)', () => {
  for (const t of ['حل جذر س ضرب ٢ يساوي ٨', 'حل ٢س زائد ٣ يساوي ١١ لو س سالب', '٣ أقلام ودفترين بريال و ٢ قلم ودفترين بـ ٨٠٠ بيسة كم سعر القلم', 'احسب تكامل س² + ٣', 'كم لوغاريتم ١٠٠', 'كيف نقرب لأقرب عشرة', 'عندي ثلاث أطوال كيف أعرف المثلث قائم']) assert.equal(ownQuestion(t, { bare: true }), null, t);
});

test('orders and talk are never taken for a question or a lesson', () => {
  for (const t of ['اكتب ٢س + ٣ = ١١ في الوورد', 'اكتب على السبورة س = ٥', 'ابحث في قوقل عن حل ٢س + ٣ = ١١', 'دوره ١٨٠ درجة حول النقطة ١ و ١', 'اعكسه حول المستقيم س = ٣', 'ارسم مكعب طوله ٥ سم', 'حلوا الأسئلة ٥-٨', 'شغل مؤقت خمس دقايق', 'ارفع الصوت ٢٠', 'افتح صفحة ٤٥', 'اختار ٣ طلاب', 'سو اختبار من ٥ أسئلة']) assert.equal(ownQuestion(t, { bare: true }), null, t);
  for (const t of ['افتح الآلة الحاسبة', 'شرحنا الزوايا', 'اشرح السؤال الثاني', 'اشرح الشريحة', 'اشرح دورة الماء', 'اشرح درس المبتدأ والخبر', 'اشرح الدائرة الكهربائية', 'اشرح الدرس', 'افتح ملف المعادلات']) assert.equal(lessonByName(t), null, t);
  assert.equal(lessonByName('درس الزوايا', { sure: true }), null, 'said in class without his name: his talk to the pupils'); assert.equal(lessonByName('اشرح الزوايا', { grade: 7 }), null, 'this hour is grade 7');
});

test('an address however it is said; other jobs on a lesson are not «show it»', () => {
  const at = (t) => { const a = parseCurriculumAsk(t); return a && lookup(a).lesson?.key; };
  for (const [t, key] of [['درس ٤-٢ تاسع', 'om9-1-4-2'], ['اشرح درس أربعة اثنين تاسع', 'om9-1-4-2'], ['الدرس الثاني من الوحدة الرابعة للصف التاسع', 'om9-1-4-2'], ['الوحدة ٤ الدرس ٢ عاشر', 'om10-1-4-2'], ['درس ١٣-٣ للصف العاشر', 'om10-2-13-3'], ['آخر درس في الوحدة ٤ تاسع', 'om9-1-4-6'], ['درس ١١ ٣ عاشر', 'om10-2-11-3']]) assert.equal(at(t), key, t);
  assert.equal(parseCurriculumAsk('كم ٥-٢'), null); assert.equal(parseCurriculumAsk('وش دروس الوحدة الرابعة تاسع').list, true); assert.equal(parseCurriculumAsk('الوحدة الأولى تاسع').unit, 1); assert.equal(lookup(parseCurriculumAsk('الوحدة الأولى الفصل الثاني تاسع')).unit.unit, 10);
  for (const t of ['درس ٤-٢ تاسع', 'اشرح لهم درس ٤-٢ تاسع بقصة', 'وش دروس الوحدة الرابعة عاشر']) assert.equal(onlyAddress(t), true, t);
  for (const t of ['سو ورقة عمل لدرس ٤-٢ تاسع', 'افتح المفكرة واكتب العنوان: الدرس الأول، الوحدة الثانية', 'حضر درس ٤-٢ تاسع']) assert.equal(onlyAddress(t), false, t);
});

test('a lesson by its name, in his words, this hour\'s grade first', () => {
  for (const [t, key, grade] of [['اشرح قانون الجيب', 'om10-2-13-2'], ['اشرح لهم الميل بالرسم', 'om9-1-7-1'], ['درس فيثاغورس', 'om10-2-11-1'], ['خلنا ناخذ درس المتجهات', 'om10-2-14-1'], ['اشرح طريقة الحذف من البداية بمثال', 'om9-1-6-5'], ['اشرح التناسب', 'om10-1-6-1', 10], ['اشرح التناسب', 'om9-2-10-4', 9]]) assert.equal(lessonByName(t, { grade: grade ?? null })?.key, key, t);
  assert.equal(lessonByName('اشرح لهم الاحتمال الشرطي بقصة').way, 'story'); for (const l of OM_LESSONS) assert.ok(findLesson(l.title, { grade: l.grade }), l.title);
});

const table = (o = {}) => {
  const log = []; const live = { open: false, scene: null, show(s) { this.scene = s; this.open = true; return { ok: true }; }, close() { this.open = false; this.scene = null; } };
  const lessons = new LessonLibrary({ liveExplain: live, learn: { plan: (p) => log.push(['plan', p.way]), result: (p, ok) => log.push(['result', p.way, ok]), rank: async (k, P) => (o.rank ? o.rank(P) : P) } });
  const talk = new BookTalk({ lessons, bubble: (t) => log.push(['say', t]), choices: (L, pick) => log.push(['choices', L.length, pick]), period: () => o.grade ?? null, stops: () => o.stops?.() ?? 0 });
  const hear = async (t) => { const a = parseCurriculumAsk(t); if (a && !a.grade) a.grade = talk.grade(); const r = talk.control(t) || (a?.grade && talk.address(a, t)) || talk.name(t) || talk.own(t, { bare: true }); await new Promise((d) => { setTimeout(d, 2); }); return r; };
  return { log, live, lessons, talk, hear, says: () => log.filter((x) => x[0] === 'say').at(-1)?.[1] };
};

test('a whole lesson by talking: «ما فهموا» changes the way, «فهموا» is remembered, then the next part and the next lesson', async () => {
  const c = table(); assert.equal(await c.hear('درس ٤-٢ تاسع'), true); const l = c.lessons.taught; assert.equal(l.key, 'om9-1-4-2'); const first = l.way; const id = c.live.scene.lessonId;
  await c.hear('ما فهموا'); assert.notEqual(c.lessons.taught.way, first); assert.equal(c.live.scene.lessonId, id, 'the same example, another way'); assert.deepEqual(c.log.find((x) => x[0] === 'result'), ['result', first, false]);
  await c.hear('بقصة'); assert.equal(c.lessons.taught.way, 'story'); await c.hear('فهموا'); assert.deepEqual(c.log.filter((x) => x[0] === 'result').at(-1), ['result', 'story', true]);
  await c.hear('مثال ثاني'); assert.notEqual(c.live.scene.lessonId, id); await c.hear('الجزء التالي'); assert.equal(c.lessons.taught.key, 'om9-1-4-2'); assert.notEqual(c.lessons.taught.lesson.topic, l.lesson.topic);
  await c.hear('الدرس التالي'); assert.equal(c.lessons.taught.key, 'om9-1-4-3'); assert.match(c.says(), /درس ٤-٣/);
  await c.hear('درس ٤-٥'); assert.equal(c.lessons.taught.key, 'om9-1-4-5', 'the grade of the lesson he had a moment ago');
});

test('his classes\' own best way comes first; a slow or broken memory never holds the lesson', async () => {
  const c = table({ rank: (P) => [...P].sort((a, b) => (b.way === 'table') - (a.way === 'table')) }); await c.hear('درس ٧-١ تاسع'); assert.equal(c.lessons.taught.way, 'table');
  const b = table({ rank: () => { throw new Error('gone'); } }); await b.hear('درس ٧-١ تاسع'); assert.equal(b.lessons.taught.key, 'om9-1-7-1');
});

test('an asked-for answer is said, an explanation keeps it for the end; «وقف» while a lesson is looked up opens nothing', async () => {
  const c = table(); await c.hear('محيط دائرة قطرها ١٤'); assert.match(c.says(), /الجواب: ١٤π ≈ ٤٣٫٩٨/); assert.doesNotMatch(c.live.scene.beats[0].say, /٤٣/);
  assert.equal(await c.hear('اشرح كيف نحلل س² + ٧س + ١٢'), true); assert.doesNotMatch(c.says(), /٣|٤/);
  let n = 0; const s = table({ stops: () => (n += 1) }); await s.hear('درس ٤-٢ تاسع'); assert.equal(s.live.open, false);
  const u = table(); await u.hear('وش دروس الوحدة الرابعة عاشر'); const ch = u.log.find((x) => x[0] === 'choices'); assert.equal(ch[1], 2); ch[2]('٤-٢ العلاقات بين الزوايا في الدائرة'); await new Promise((d) => { setTimeout(d, 2); }); assert.equal(u.lessons.taught.key, 'om10-1-4-2');
});

test('words that steer an open lesson, and nothing else', () => {
  for (const [t, op, way] of [['ما فهموا', 'another', null], ['اشرحها بطريقة ثانية', 'another', null], ['بالرسم', 'another', 'picture'], ['وين الغلط', 'another', 'example'], ['تمام فهموا', 'got'], ['عطهم مثال ثاني', 'example'], ['الجزء الثاني', 'part'], ['الدرس الجاي', 'next']]) { const c = lessonControl(t); assert.equal(c?.op, op, t); if (way !== undefined) assert.equal(c.way, way, t); }
  for (const t of ['افتح الوورد', 'ما فهموا السؤال اللي في الكتاب صفحة عشرين اليوم', 'سكر الشرح', 'خمسة']) assert.equal(lessonControl(t), null, t);
  assert.deepEqual(Object.keys(lessonWay('اشرح قانون الجيب')).sort(), ['act', 'lesson', 'way']); assert.equal(lessonWay('شغل موسيقى'), null);
});

test('what he says becomes plain maths', () => {
  for (const [t, m] of [['س تربيع زائد خمسة س', 'x^2 + 5x'], ['النقطة ١ و ٥', '(1; 5)'], ['نص س زائد ٣', '(1/2)x + 3'], ['س على ٣ زائد ٢', 'x / 3 + 2'], ['س ناقص ٥ الكل تربيع', '(x - 5)^2']]) assert.ok(readAsk(t).t.includes(m), `${t} → ${readAsk(t).t}`);
  assert.ok(omLesson('om9-1-1-1')); assert.equal(omLesson('om9-9-9-9'), null); assert.throws(() => makeLesson(null));
});
