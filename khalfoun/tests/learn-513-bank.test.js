// 5.13: the answers that came with him: every question is read, none is two questions, every sum in them is right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_ANSWERS } from '../src/core/lesson-answers.js';
import { AnswerMemory, askedFor, openNumbers } from '../src/core/answer-memory.js';

test('every question of the bank is a question he reads, and belongs to one answer', () => {
  const owner = new Map(); const bad = [];
  for (const e of LESSON_ANSWERS) { let n = 0; for (const q of e.q) { const k = askedFor(q)?.key; if (!k) { bad.push(`not read: ${e.id}: ${q}`); continue; } n += 1; if (owner.has(k) && owner.get(k) !== e.id) bad.push(`two answers: ${q} (${e.id}, ${owner.get(k)})`); owner.set(k, e.id); } if (!n) bad.push(`never: ${e.id}`); }
  assert.deepEqual(bad, []); assert.equal(new Set(LESSON_ANSWERS.map((e) => e.id)).size, LESSON_ANSWERS.length);
});
test('no sum in an answer is wrong; each is short, with a feeling, in light Omani', () => {
  for (const e of LESSON_ANSWERS) { assert.ok(e.say.length >= 2, e.id); for (const s of e.say) { assert.notDeepEqual(openNumbers(s), ['wrong'], `${e.id}: ${s}`); assert.match(s, /^\[[a-z]+\] /, e.id); assert.ok(s.split(' ').length <= 36, `${e.id}: ${s.split(' ').length}`); assert.ok(!/(?:^| )(?:وش|مو|تبي|شلون|شنو)(?= |[.،؟!]|$)/.test(s), `${e.id}: ${s}`); } }
});
test('it answers from the first day, in other words too, and what he learned comes first', () => {
  const m = new AnswerMemory({}, { now: () => 1e12 }); assert.ok(m.addBank(LESSON_ANSWERS) >= LESSON_ANSWERS.length - 2);
  assert.match(m.find('خلفون واحد من الشباب يسأل ليش الإشارة تنعكس لما نضرب المتباينة في سالب').say, /يقلب|انقلب/);
  assert.equal(m.toJSON().entries.length, 0); // (not copied into his file)
  m.teach('ليش ما نقسم على صفر', 'جربوا بالآلة الحاسبة وشوفوا بنفسكم'); assert.match(m.find('ليش ما نقسم على صفر').say, /بالآلة/);
});
test('«غلط» on one of them takes it away for good', () => {
  const m = new AnswerMemory({}, { now: () => 1e12 }); m.addBank(LESSON_ANSWERS); const f = m.find('ايش هو الوتر'); m.used(f.entry, f.say); m.wrong(); assert.equal(m.find('ايش هو الوتر').entry, null);
  const again = new AnswerMemory(m.toJSON(), { now: () => 1e12 }); again.addBank(LESSON_ANSWERS); assert.equal(again.find('ايش هو الوتر').entry, null);
});

test('reading them all at his start never holds the program: other work gets its turn all along, and a question in that moment waits for its answer', async () => {
  const { createLearner } = await import('../src/main/learn/learner.js');
  const learner = createLearner({ store: { read: async () => ({}), write: async () => {} }, bank: LESSON_ANSWERS });
  let turns = 0; let over = false; const tick = () => { turns += 1; if (!over) setImmediate(tick); }; setImmediate(tick);
  const r = await learner.answer('ايش معنى الميل', { via: 'typed' }, {}); over = true;
  assert.equal(r?.kind, 'answer');
  assert.ok(turns >= LESSON_ANSWERS.length / 8, `${turns} turns for others`);
});

test('a word the known question had and this one has not keeps them apart, and a statement is not a question', () => {
  const m = new AnswerMemory({}, { now: () => 1e12 }); m.addBank(LESSON_ANSWERS); const id = (t) => m.find(t).entry?.id ?? null;
  for (const t of ['وش هو المقام', 'ايش يعني المقام', 'عرف المقام', 'ما فيها مجهول', 'ما له قيمة حقيقية', 'شرحنا الميل']) assert.equal(id(t), null, t);
  assert.equal(id('كيف ننطق المقام'), 'brationalise'); assert.equal(id('خلفون طالب يسأل كيف ننطق المقام'), 'brationalise');
  m.teach('كيف نقشر المثلث', 'بهالطريقة'); assert.equal(m.find('كيف المثلث').entry, null);
});
test('his own words over an answer that came with him are his in every way of asking it, and are saved', () => {
  const m = new AnswerMemory({}, { now: () => 1e12 }); m.addBank(LESSON_ANSWERS); m.teach('ليش ما نقسم على صفر', 'جرب اقسم كيكة على ولا واحد');
  const later = new AnswerMemory(JSON.parse(JSON.stringify(m.toJSON())), { now: () => 1e12 + 9e8 }); later.addBank(LESSON_ANSWERS);
  for (const q of ['ليش ما نقسم على صفر', 'واحد من الشباب يسأل ليش ما نقسم على صفر', 'ليش القسمة على صفر ما تجوز']) assert.equal(later.find(q).say, 'جرب اقسم كيكة على ولا واحد', q);
});
