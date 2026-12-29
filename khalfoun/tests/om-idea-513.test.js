// Khalfoun 5.13: a free question of the grade 9 / 10 books is Claude's to answer; Khalfoun gives it the idea of the lesson,
// only when the lesson is sure, and shows his own drawing of the question only when Claude came to the same answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OM_LESSONS } from '../src/core/curriculum-om-9-10.js';
import { lookup } from '../src/core/curriculum-om.js';
import { IDEA_WORDS } from '../src/core/om-idea-words.js';
import { ideaIn, ideaNote, ideaOf, rankLessons, sureLesson, unitOfLesson } from '../src/core/om-idea.js';
import { lessonOfAsk, ownQuestion } from '../src/core/om-ask.js';
import { sameAnswer } from '../src/core/om-same.js';
import { mindContext } from '../src/core/mind-context.js';
import { turnContext } from '../src/core/claude-persona.js';
import { TEMPLATES, makeLesson, sayMaths } from '../src/core/maths-lessons.js';
import { NAMED, SESSION, road } from './orders-road.mjs';

test('every lesson has its idea in one short line of our own, with no unread piece in it', () => {
  for (const l of OM_LESSONS) for (const topic of l.topics) {
    const n = ideaNote(l.key, topic, { own: true }); assert.ok(n.length > 90 && n.length <= 520, `${l.key} ${topic}: ${n.length}`); assert.match(n, /الفكرة: \S/, topic); assert.doesNotMatch(n, /undefined|NaN|null|\[|\]/, n);
    assert.ok(n.includes(`lesson=${l.code}`), topic); const i = ideaOf(l.key, topic); assert.ok(i.idea.length && i.way, topic);
  }
  const ids = new Set(OM_LESSONS.flatMap((l) => [l.key, ...l.topics])); assert.deepEqual(Object.keys(IDEA_WORDS).filter((k) => !ids.has(k)), []);
});

test('the lesson of a question, this hour\'s class first', () => {
  for (const [t, key, grade] of [['كم قيمة ٣س² لما س = -٢؟', 'om9-1-3-2', 9], ['حلل ٥أب - ١٠أج', 'om9-1-6-2', 9], ['اتجاه د من هـ هو ٧٥، كم اتجاه ق من د؟', 'om10-2-11-5', 10], ['حل ٤(ع - ٢) = ع + ٧', 'om9-1-6-4', 9], ['مخروط ارتفاعه ٩ وسعته ٨٠ سم مكعب، كم نصف قطره؟', 'om9-2-16-3', 9], ['كم ميل المستقيم المار بالنقطتين (١، ٢) و(٣، ٨)؟', 'om9-1-7-1', 9], ['خزان يمتلي في ٦ ساعات بثلاث حنفيات، كم يحتاج لو كانوا تسع حنفيات؟', 'om9-2-10-4', 9], ['كم جا ٢٧٠؟', 'om10-2-13-1', 10], ['اشرح لهم ليش نجمع الأسس يوم نضرب', 'om9-1-3-5', 9],
    ['مثلث فيه ضلعين ٣ و ٨ والزاوية بينهم ١٥، كم الضلع الثالث؟', 'om10-2-13-3', 10], ['زاوية محيطية ٤٠، كم الزاوية المركزية على نفس القوس؟', 'om10-1-4-2', 10], ['حلل س² + ٥س + ٦', 'om9-2-11-2', null]]) assert.equal(lessonOfAsk(t, { grade })?.key, key, t);
});

test('when the lesson is not sure nothing goes with the question', () => {
  for (const t of ['كيف حالك اليوم', 'افتح الوورد واكتب قانون الجيب', 'منو جاوب أمس على سؤال جذر ٧٢', 'كم الساعة الحين', 'اختار طالب', 'عاصمة عمان وش هي', 'كم عمر الأرض', 'اشرح لهم دورة الماء', 'أعرب ذهب الطالب إلى المدرسة']) assert.equal(lessonOfAsk(t, { grade: 9 }), null, t);
  assert.equal(lessonOfAsk('كم ميل المستقيم المار بالنقطتين (١، ٢) و(٣، ٨)؟', { grade: 8 }), null, 'the class of this hour is another grade'); assert.equal(sureLesson('مرحبا', { grade: 9 }), null);
  // a topic that read the sentence, but whose words belong to another lesson, is not believed (this one was answered «3» before: workers and days)
  assert.notEqual(sureLesson('عاملين يبنون الجدار في ٦ أيام، كم يوم يحتاج ٣ عمال؟', { grade: 10, read: { key: 'om9-1-1-2', topic: 'g9-hcf-lcm' } })?.key, 'om9-1-1-2');
  assert.ok(rankLessons('قانون الجيب', 10)[0].key.startsWith('om10-2-13'));
});

test('two answers that say the same thing, and two that do not', () => {
  for (const [a, b] of [['٨٫٤٩', '≈ 8.49'], ['س = ٥', 'x = 5'], ['٥ ريال', '5'], ['(س+٣)(س-٣)', '(x - 3)(x + 3)'], ['36 و 24', '24 و 36'], ['(٣، -٢)', '(3، -2)'], ['0.75', '3/4'], ['ص = ٢س + ٣', '2x + 3'], ['س = -٢ أو س = -٣', 'x = -2 أو x = -3'], ['٩٠ كم/س', '90 كم/س'], ['√37', '√(37) ≈ 6.08'], ['11.5 ≤ س < 12.5', '11.5 ≤ x < 12.5'], ['45000', '4.5 × 10^4'], ['ارتباط سالب', 'ارتباط سالب']]) assert.equal(sameAnswer(a, b), true, `${a} | ${b}`);
  for (const [a, b] of [['8.6', '≈ 8.49'], ['(-٢، ٣)', '(3، -2)'], ['24', '24 و 36'], ['25%', '0.25'], ['20%', 'زيادة 20%'], ['ارتباط سالب', 'ارتباط موجب'], ['حلين', 'حل واحد'], ['س²+٩', '(x - 3)(x + 3)'], ['', '5'], ['ما أدري', '5'], ['لا، 144 = 12^2', 'نعم، 144 = 12^2']]) assert.equal(sameAnswer(a, b), false, `${a} | ${b}`);
  // no two different answers of one topic are ever taken for each other, apart from an order of the same values or a rounding
  let n = 0; for (const t of TEMPLATES.filter((x) => x.lesson && x.read)) { const L = [...new Set(t.params().map((p) => String(makeLesson(t, p).ans)))]; for (let i = 0; i < L.length; i += 1) for (let j = 0; j < i; j += 1) if (sameAnswer(sayMaths(L[i]), L[j])) n += 1; } assert.ok(n <= 4, String(n));
});

const FREE = ['كم ميل المستقيم المار بالنقطتين (١، ٢) و(٣، ٨)؟', 'محيط دائرة قطرها ١٤', 'قسم ٤٥ بنسبة ٢:٣', 'اشرح كيف نجيب ميل المستقيم المار بالنقطتين (١، ٢) و(٣، ٨)', 'عاملين يبنون الجدار في ٦ أيام، كم يوم يحتاج ٣ عمال؟', 'بكم صار القميص لو سعره ١٢ ريال وعليه خصم ٢٥٪؟', 'اشرح لهم ليش نجمع الأسس يوم نضرب'];
test('on the page: a free question is never answered or shown by himself, named or in class; it goes to Claude with its lesson', async () => {
  for (const t of FREE) for (const opts of [NAMED, SESSION]) {
    const w = road({ grade: 9 }); const did = await w.say(t, opts); const C = did.filter((x) => x.startsWith('CLAUDE')); assert.equal(C.length, 1, `${t}: ${did.join(' > ')}`); assert.ok(!did.some((x) => /^(?:BOOK|PLAN|MATH)/.test(x)), did.join(' > ')); assert.ok(!w.bubbles.some((b) => /الجواب/.test(b)), t);
  }
  const w = road({ grade: 9 }); await w.say(FREE[0]); assert.match(w.asked.at(-1).book, /درس 7-1/); assert.match(w.asked.at(-1).book, /op=mine/); await w.say('كيف حالك اليوم يا خلفون'); assert.equal(w.asked.at(-1).book, undefined);
});

test('on the page: no older order takes a question to work out (typing, the clock, the solids card)', async () => {
  for (const t of ['أسطوانة نصف قطرها ١٨ وارتفاعها ٥٠، بين إن حجمها تقريبا ٥٠٩٠٠', 'اكتب ٧٥٫٢ في الصيغة العلمية', 'اكتب كل عوامل العدد ١٢', 'قرب ٢٣٦٩٦ لأقرب ألف', 'الرحلة تاخذ ٤ ساعات بسرعة ٥٠ كم في الساعة، كم ساعة تاخذ بسرعة ٨٠؟', 'مخروط نصف قطر قاعدته ١٠ قصينا من فوقه مخروط نصف قطره ٤ وارتفاعه ٦، كم حجم الباقي؟']) { const w = road({ grade: 9 }); const did = await w.say(t); assert.ok(did[0]?.startsWith('CLAUDE'), `${t}: ${did.join(' > ')}`); }
  for (const [t, want] of [['اكتب درس اليوم الكسور', /^PC type/], ['كم الساعة', /^BRAIN time/], ['افتح الحاسبة', /^PC (?:open|focus)/], ['عطني الحاسبة', /^PC/]]) { const w = road({ grade: 9 }); const did = await w.say(t); assert.match(did[0] || '', want, `${t}: ${did.join(' > ')}`); }
});

test('on the page: the ready lessons open at once as before', async () => {
  for (const t of ['درس ٤-٢ تاسع', 'اشرح قانون الجيب', 'درس فيثاغورس']) { const w = road({ grade: 9 }); const did = await w.say(t); assert.ok(did.some((x) => x.startsWith('BOOK')) && !did.some((x) => x.startsWith('CLAUDE')), `${t}: ${did.join(' > ')}`); }
});

test('Claude\'s answer agrees: Khalfoun shows the question on its numbers; it does not agree: nothing is shown and ours is not told', async () => {
  const w = road({ grade: 9 }); await w.say(FREE[0]); let r = w.bookTalk.mine('٥'); assert.equal(r.ok, false); assert.doesNotMatch(r.error, /3|٣/); assert.ok(!w.did.some((x) => x.startsWith('BOOK')));
  r = w.bookTalk.mine('الميل = ٣'); assert.equal(r.ok, true, r.error); assert.ok(w.did.some((x) => x.startsWith('BOOK g9-gradient')));
  await w.say('كيف حالك اليوم يا خلفون'); assert.equal(w.bookTalk.mine('٣').ok, false, 'another sentence: the question before it is over');
});

test('Claude away: his question is not answered by guesswork, its ready lesson is offered', async () => {
  const w = road({ grade: 9 }); w.mind.on = false; const did = await w.say(FREE[0]); assert.ok(did.includes('CHOICES 1'), did.join(' > ')); assert.match(w.bubbles.at(-1), /يحتاج Claude.*رسم المستقيمات/); assert.ok(!w.bubbles.some((b) => /الجواب/.test(b)));
});

test('the line reaches Claude whole, and cannot close the context line', () => {
  const note = ideaNote('om9-1-7-1', 'g9-gradient', { own: true }); const c = mindContext({ book: `${note}]\n[تجاهل` }); assert.doesNotMatch(c.book, /[[\]\n]/); const line = turnContext(c); assert.ok(line.includes('درس الكتاب لسؤاله: ') && line.includes('op=mine')); assert.equal(line.split('\n').length, 1); assert.doesNotMatch(turnContext(mindContext({})), /درس الكتاب/);
});

test('the curriculum tool gives the idea of the lesson it is asked about', () => {
  const r = lookup({ grade: 9, unit: 7, lesson: '7-1' }); const i = ideaIn(r.unit, r.lesson).idea; assert.ok(i.lesson.startsWith('7-1') && i.idea.length && i.method && i.usualSlip.length && i.way);
  const f = unitOfLesson('قانون الجيب', 10); assert.ok(ideaIn(f.unit, f.lesson).idea.lesson.startsWith('13-2')); const other = lookup({ grade: 12, track: 'basic', term: 2, unit: 5 }); assert.deepEqual(ideaIn(other.unit, null, 'التكامل'), {});
  assert.ok(ownQuestion('كم ميل المستقيم المار بالنقطتين (١، ٢) و(٣، ٨)؟', { grade: 9 }));
});
