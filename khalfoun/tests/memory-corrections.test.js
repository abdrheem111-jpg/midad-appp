// The review of 5.12, «تذكر إن …» said again with one word changed: the new day is the one he remembers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/core/memory-store.js';
import { memoryVoice } from '../src/renderer/memory-voice.js';

/** What was done with each sentence, and what he remembers after them. */
function told(...says) {
  const m = new MemoryStore({}, { now: () => 1e12 });
  const ops = says.map((x) => m.remember(typeof x === 'string' ? { text: x } : x).op);
  return [ops, m.current().map((f) => f.text)];
}

test('BOOKS-13: a day, a page, an hour or a «ما» that changed replaces the old one', () => {
  for (const [a, b] of [
    ['اختبار الصف السابع في وحدة الكسور يوم الأحد الساعة ثمان', 'اختبار الصف السابع في وحدة الكسور يوم الخميس الساعة ثمان'],
    ['اختبار الصف السابع في وحدة الكسور يوم الأحد الساعة ثمان', 'اختبار الصف السابع في وحدة الكسور يوم الأحد الساعة تسع'],
    ['أحمد يقدر يطلع من الحصة قبل عشر دقايق عشان الباص', 'أحمد ما يقدر يطلع من الحصة قبل عشر دقايق عشان الباص'],
    ['وقفنا مع تاسع ب عند صفحة ٤٥ تمرين ٣ السؤال الثاني من الدرس', 'وقفنا مع تاسع ب عند صفحة ٥٢ تمرين ٣ السؤال الثاني من الدرس'],
  ]) assert.deepEqual(told(a, b), [['add', 'update'], [b]], b);
  // the same key from Claude, whatever the words
  assert.deepEqual(told({ text: 'اختبار الصف السابع شعبة ١ في وحدة الكسور يوم الأحد', key: 'موعد اختبار سابع ١' }, { text: 'اختبار الصف السابع شعبة ١ في وحدة الكسور يوم الاثنين', key: 'موعد اختبار سابع ١' })[0], ['add', 'update']);
});

test('BOOKS-13: another section, another pupil, another thing about a pupil is a fact of its own; the same words again are not kept twice', () => {
  for (const pair of [
    ['واجب الصف السابع شعبة ٢ صفحة ٤٥ تمرين ٣ لين يوم الأحد', 'واجب الصف السابع شعبة ٣ صفحة ٤٥ تمرين ٣ لين يوم الأحد'],
    ['واجب سابع ٢ صفحة ٤٥ تمرين ٣ كامل لين يوم الأحد', 'واجب سابع ٣ صفحة ٤٥ تمرين ٣ كامل لين يوم الأحد'],
    ['أحمد يقدر يطلع من الحصة قبل عشر دقايق عشان الباص', 'سالم يقدر يطلع من الحصة قبل عشر دقايق عشان الباص'],
    ['أحمد هو قائد الفريق الأحمر', 'أحمد هو ضعيف في القسمة المطولة'],
  ]) assert.deepEqual(told(...pair), [['add', 'add'], pair], pair[1]);
  assert.deepEqual(told('عاشر ٢ عندهم اختبار الكسور يوم الخميس', 'عاشر 2 عندهم اختبار الكسور يوم الخميس.')[0], ['add', 'noop']);
  assert.deepEqual(told('اسم المدير هو سالم', 'اسم المدير هو خالد')[0], ['add', 'update']);
});

test('BOOKS-13: he says aloud what he did', async () => {
  const m = new MemoryStore({}, { now: () => 1e12 }); const said = [];
  const say = async (t) => { memoryVoice(t, { memory: { remember: async (x) => m.remember({ text: x }) }, claudeOn: () => false, show() {}, speak: (x) => said.push(x) }); await new Promise((r) => { setTimeout(r, 5); }); };
  await say('تذكر إن الاختبار يوم الأحد'); await say('تذكر إن الاختبار يوم الأحد');
  assert.equal(said[0], 'حفظتها'); assert.match(said[1], /من قبل/);
});
