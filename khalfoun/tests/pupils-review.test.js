// The review of 5.12, his pupils (BOOKS-9..12, 14, CLASS-6, 7, 8, 15): names stay whole, a star or an absence goes
// to the pupil he named and to nobody else, and each class keeps its own list and its own days.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Brain } from '../src/core/brain.js';
import { defaultMemory } from '../src/core/memory.js';
import { Classroom, parseNames } from '../src/core/classroom.js';
import { recognize } from '../src/core/intents.js';
import { isFast } from '../src/core/fast-layer.js';
import { parseClassEntry, currentClass } from '../src/core/schedule.js';
import { classOf } from '../src/core/lesson-memory.js';

const START = new Date(2026, 11, 23, 8, 0).getTime(); // a Wednesday
function make(students = [], extra = {}) {
  let now = START; let i = 0;
  const b = new Brain({ memoryData: { ...defaultMemory(START), onboarded: true, level: 3, name: 'شاهر', classroom: { students, points: {}, picked: [] }, ...extra }, clock: () => now, rng: () => [0.1, 0.7, 0.4, 0.95][(i += 1) % 4] });
  return { b, say: (s) => String(b.hear(s)?.say || ''), wait: (m) => { now += m * 60000; }, list: () => b.room().students, stars: () => b.room().points, days: () => b.memory.data.attendance.days };
}
const DAY = '2026-12-23';

test('BOOKS-10 CLASS-6: the class list letter for letter: عبد الله, full names, names that begin with و', () => {
  const four = make();
  assert.match(four.say('أسماء الطلاب: عبد الله، عبد الرحمن، سيف الدين، أبو بكر'), /٤/);
  assert.deepEqual(four.list(), ['عبد الله', 'عبد الرحمن', 'سيف الدين', 'أبو بكر']);
  for (const [said, want] of [
    ['أسماء الطلاب: وليد، وفاء، أحمد، وسام، ورود', ['وليد', 'وفاء', 'أحمد', 'وسام', 'ورود']],
    ['أسماء الطلاب: عبد الله، أحمد سعيد، أحمد ناصر، فاطمة', ['عبد الله', 'أحمد سعيد', 'أحمد ناصر', 'فاطمة']],
    ['أسماء الطلاب: أحمد علي الشكيلي، محمد بن خالد البلوشي، سعيد ومريم', ['أحمد علي الشكيلي', 'محمد بن خالد البلوشي', 'سعيد', 'مريم']],
    ['أسماء الطلاب: أحمد\nوليد\nعبد العزيز', ['أحمد', 'وليد', 'عبد العزيز']],
    // said, so no commas
    ['اسماء الطلاب احمد سعيد عبد الله ومريم ووليد وأم كلثوم', ['احمد', 'سعيد', 'عبد الله', 'مريم', 'وليد', 'أم كلثوم']],
    ['اسماء الطلاب احمد الشكيلي وسالم محمد البلوشي', ['احمد الشكيلي', 'سالم محمد البلوشي']],
  ]) assert.deepEqual(recognize(said).slots.names, want, said);
  assert.deepEqual(parseNames('أحمد، سعيد، مريم و فاطمة'), ['أحمد', 'سعيد', 'مريم', 'فاطمة']);
  // a question about them does not take the place of his list
  for (const t of ['أسماء الطلاب الغايبين', 'أسماء الطلاب اللي ما سلموا الواجب']) assert.notEqual(recognize(t).intent, 'students_set', t);
  assert.equal(isFast(recognize('أسماء الطلاب: أحمد، وليد')), true, 'kept here also when Claude is on');
});

const LIST = ['حمد', 'أحمد سالم الهنائي', 'أحمد علي', 'محمد خالد', 'سعيد', 'عبد الله', 'عبد الرحمن', 'وليد', 'سالمة', 'مريم', 'أبو بكر'];

test('BOOKS-9 CLASS-7: a star goes to the pupil he named, or to nobody', () => {
  const k = make(LIST);
  for (const [said, who] of [
    ['نجمة لعبد الله', 'عبد الله'], ['نجمة لعبدالله', 'عبد الله'], ['اعط عبد الرحمن نجمة', 'عبد الرحمن'], ['نجمة لأحمد علي', 'أحمد علي'], ['نجمة لأحمد سالم', 'أحمد سالم الهنائي'], ['نجمة لأحمد الهنائي', 'أحمد سالم الهنائي'],
    ['نجمة لمحمد', 'محمد خالد'], ['نجمة لحمد', 'حمد'], ['نجمة لوليد', 'وليد'], ['نجمة للطالب سعيد', 'سعيد'], ['نجمة لمريم على المشاركة', 'مريم'], ['نقطتين لأبو بكر', 'أبو بكر'],
  ]) {
    const before = { ...k.stars() };
    const r = k.say(said);
    const got = Object.keys(k.stars()).filter((n) => k.stars()[n] !== (before[n] || 0));
    assert.deepEqual(got, [who], `${said} → ${r}`);
    k.wait(1);
  }
  const stars = JSON.stringify(k.stars());
  for (const said of ['نجمة لأحمد', 'نجمة لسعود', 'نجمة لسالم', 'نجمة لحمدان', 'نجمة لأحمد سعيد', 'نجمة لمحمود', 'نجمة لفريق سالم', 'نجمة لكم', 'نجمة لك', 'نجمة له', 'نجمة لهم', 'نقطة مهمة', 'نقطة ثانية', 'نجمة للشاطر', 'نجمة لبنات الصف', 'نجمة لأحسن طالب', 'نجمة لكل واحد فيكم']) {
    const r = k.say(said); k.wait(1);
    assert.equal(JSON.stringify(k.stars()), stars, `${said} → ${r}`);
  }
  assert.deepEqual(k.list(), LIST);
  // he is told which two, or that the name is not there (and the nearest one)
  assert.match(k.say('نجمة لأحمد'), /أحمد سالم الهنائي.*أحمد علي/);
  assert.match(k.say('نجمة لسعود'), /سعود.*(?:قائمة|قائمتي)/);
  // taking one away, and two pupils at once
  k.say('نجمتين لسعيد'); k.wait(1);
  const had = k.stars()['سعيد'];
  k.say('نقص نجمة من سعيد');
  assert.equal(k.stars()['سعيد'], had - 1);
  k.wait(1);
  const m = k.stars()['مريم'];
  const both = k.say('نجمة لسعيد ومريم');
  assert.deepEqual([k.stars()['سعيد'], k.stars()['مريم']], [had, m + 1], both);
  // no list yet: he asks for the names, and makes no pupil out of a word
  const none = make([]);
  assert.match(none.say('نجمة لأحمد'), /أسماء الطلاب/);
  assert.deepEqual(none.list(), []);
});

test('BOOKS-12 CLASS-7: an absence is written for the pupil he named; «مو غايب» is not an absence', () => {
  const day = (k) => k.days()[DAY] || { absent: [], late: [] };
  const C = ['محمد', 'سالمة', 'خالد', 'ماجدة', 'وليد', 'عبد الله', 'أحمد ناصر', 'أحمد سعيد', 'مريم'];
  for (const [said, absent] of [
    ['غايب وليد', ['وليد']], ['غايب محمد ووليد', ['محمد', 'وليد']], ['غايب عبد الله ومريم', ['عبد الله', 'مريم']], ['غايب أحمد ناصر وخالد', ['أحمد ناصر', 'خالد']], ['غايب ناصر', []],
    ['غايب أحمد', []], ['غايب سالم', []], ['غايب خالدة', []], ['غايب ماجد', []], ['غايب محمود', []], ['غايب محمد خلفان', []],
    ['محمد مو غايب', []], ['وليد مب غايب', []], ['خالد ما غاب', []], ['لا خالد مو متأخر', []], ['مريم ليست غايبة', []], ['مين قال محمد غايب', []], ['محمد غايب ولا موجود؟', []],
  ]) { const k = make(C); const r = k.say(said); assert.deepEqual(day(k).absent, absent, `${said} → ${r}`); assert.deepEqual(day(k).late, [], said); }
  assert.match(make(C).say('غايب أحمد'), /أحمد ناصر.*أحمد سعيد/);
  // everybody but …
  for (const [said, absent] of [['كلهم حاضرين إلا محمد', ['محمد']], ['الكل حاضر ما عدا مريم', ['مريم']], ['ما في غياب إلا خالد', ['خالد']]]) { const k = make(C); const r = k.say(said); assert.deepEqual(day(k).absent, absent, `${said} → ${r}`); }
  // «مو غايب» takes a written absence back
  const k = make(C); k.say('غايب محمد وخالد'); k.wait(1); k.say('محمد مو غايب');
  assert.deepEqual(day(k).absent, ['خالد']);
});

test('BOOKS-11: two classes in one day without a timetable: the first one\'s absences stay', () => {
  const k = make(['أحمد', 'سالم', 'مريم']);
  k.say('غايب أحمد وسالم'); k.say('نجمة لمريم'); k.say('نجمة لأحمد');
  k.wait(50);
  k.say('أسماء الطلاب: أحمد، نورة، خالد');
  assert.deepEqual(k.stars(), {}, 'the stars of the class before are not this class\'s');
  assert.doesNotMatch(k.say('منو غايب اليوم'), /سالم/);
  k.say('غايب نورة'); k.wait(1);
  k.say('كلهم حاضرين');
  assert.ok(k.days()[DAY].absent.includes('سالم'));
  assert.ok(!k.days()[DAY].absent.includes('نورة'));
  // the first list given again (one pupil more): its stars are there
  k.say('أسماء الطلاب: أحمد، سالم، مريم، هند');
  assert.deepEqual(k.stars(), { مريم: 1, أحمد: 1 });
});

test('BOOKS-11: with the class in the timetable, each class has its list, its stars and its day', () => {
  const schedule = [{ id: 'a', days: [3, 4], hour: 8, minute: 0, subject: 'رياضيات سابع ٢' }, { id: 'b', days: [3], hour: 9, minute: 0, subject: 'رياضيات سابع ٣' }];
  const k = make([], { schedule });
  k.wait(5);
  k.say('أسماء الطلاب: أحمد، سالم، مريم'); k.say('غايب أحمد وسالم'); k.say('نجمة لمريم');
  k.wait(60); // the second period
  assert.match(k.say('اختار طالب'), /أسماء الطلاب/); // this class's names were never given: the other class's pupils are not called
  k.say('أسماء الطلاب: أحمد، نورة'); k.say('غايب نورة');
  assert.match(k.say('منو غايب اليوم'), /نورة/);
  assert.doesNotMatch(k.say('منو غايب اليوم'), /سالم/);
  k.say('كلهم حاضرين');
  k.say('نجمة لأحمد');
  k.wait(23 * 60); // tomorrow, the first class again
  assert.deepEqual(k.list(), ['أحمد', 'سالم', 'مريم']);
  assert.deepEqual(k.stars(), { مريم: 1 });
  assert.match(k.say('كم مرة غاب أحمد'), /١/);
  const sheet = k.b.hear('صدر كشف الغياب').action.params.csv;
  assert.match(sheet, /أحمد,غائب/);
  assert.doesNotMatch(sheet, /نورة/);
});

test('CLASS-8: a pupil written absent today is not drawn, nor on the wheel, nor in a group', () => {
  const k = make(['أحمد', 'خالد', 'علي', 'محمد', 'سالم']);
  k.say('غايب أحمد وخالد');
  for (let i = 0; i < 12; i += 1) { k.wait(1); assert.doesNotMatch(k.say(i % 2 ? 'اختار طالب' : 'لف العجلة'), /أحمد|خالد/); }
  assert.doesNotMatch(k.say('قسمهم مجموعتين'), /أحمد|خالد/);
  assert.match(k.say('قسمهم ٢ مجموعات'), /سالم/);
  k.say('كلهم حاضرين');
  assert.match(k.say('قسمهم ٢ مجموعات'), /أحمد/);
  // everybody written absent: he still picks somebody
  assert.ok(new Classroom({ students: ['أ', 'ب'] }).pick(() => 0.1, START, ['أ', 'ب']).name);
});

test('BOOKS-14: the section stays in the timetable: «سابع ٢» and «سابع ٣» are two classes', () => {
  for (const [said, want] of [
    ['كل أحد الساعة ٨ عندي حصة رياضيات سابع ٢', 'رياضيات سابع ٢'], ['كل أحد الساعة ٩ عندي حصة رياضيات سابع ٣ وافتح البوربوينت', 'رياضيات سابع ٣'], ['كل أحد الساعة ٨ عندي حصة رياضيات سابع واحد', 'رياضيات سابع واحد'],
    ['كل اثنين عندي حصة ثامن ١ الساعة ١٠', 'ثامن ١'], ['كل اثنين عندي حصة رياضيات الصف السابع شعبة ٣ الساعة ١٠', 'رياضيات الصف السابع شعبة ٣'], ['كل اثنين عندي حصة حادي عشر ٢ الساعة ١٠', 'حادي عشر ٢'],
    // a number that is the hour stays the hour
    ['كل أحد عندي حصة رياضيات سابع ٨ الصبح', 'رياضيات سابع'], ['كل أحد الساعة ٨ عندي حصة رياضيات', 'رياضيات'],
  ]) { const e = parseClassEntry(said); if (said.includes('الساعة')) assert.equal(e?.subject, want, said); else if (e) assert.equal(e.subject, want, said); }
  const e = { ...parseClassEntry('كل أربعاء الساعة ٨ عندي حصة رياضيات سابع ٢'), id: 'x' };
  assert.equal(classOf(currentClass([e], START + 60000)), 'رياضيات سابع ٢');
  assert.equal(e.hour, 8);
});
