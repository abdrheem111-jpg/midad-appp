import test from 'node:test';
import assert from 'node:assert/strict';
import { review, retrievability, intervalDays, gradeOf, dueCards, GRADES } from '../src/core/fsrs.js';
import { SchoolCalendar, parseDate } from '../src/core/school-calendar.js';
import { ClassBook, percentOf } from '../src/core/class-book.js';
import { khalfounTools } from '../src/main/brain/tools.js';

const DAY = 86400000;
const T0 = Date.UTC(2027, 1, 1, 8); // Monday 1 Feb 2027, 8 am

test('3.37: FSRS: the class remembers 90% when t equals the stability, and good reviews push the next one further', () => {
  assert.ok(Math.abs(retrievability(10, 10) - 0.9) < 1e-9);
  assert.equal(retrievability(0, 5), 1);
  assert.equal(intervalDays(10), 10);
  let c = review(null, GRADES.good, T0);
  const first = (c.due - T0) / DAY;
  assert.ok(first >= 2 && first <= 6, String(first));
  let gap = first;
  for (let i = 0; i < 3; i++) {
    const t = c.due;
    c = review(c, GRADES.good, t);
    const next = (c.due - t) / DAY;
    assert.ok(next > gap, `${next} > ${gap}`);
    gap = next;
  }
  // a forgotten topic comes back sooner, and counts as a lapse
  const lapse = review(c, GRADES.again, c.due);
  assert.ok(lapse.S < c.S);
  assert.equal(lapse.lapses, 1);
  assert.ok(review(null, GRADES.again, T0).due < review(null, GRADES.easy, T0).due);
});

test('3.37: a class result becomes a grade, and due topics come most-forgotten first', () => {
  assert.deepEqual([30, 55, 80, 95].map(gradeOf), [1, 2, 3, 4]);
  const cards = { a: review(null, 3, T0 - 30 * DAY), b: review(null, 3, T0 - 5 * DAY), c: review(null, 4, T0) };
  const due = dueCards(cards, T0);
  assert.deepEqual(due.map((d) => d.topic), ['a', 'b']);
  assert.ok(due[0].R < due[1].R);
});

test('3.37: the school calendar uses only the dates the teacher gave, skips Friday, Saturday and breaks', () => {
  assert.equal(parseDate('١/٢/٢٠٢٧'), Date.UTC(2027, 1, 1));
  assert.equal(parseDate('2027-02-01'), Date.UTC(2027, 1, 1));
  assert.equal(parseDate('31/2/2027'), null);
  assert.equal(parseDate('بكرة'), null);
  const cal = new SchoolCalendar();
  assert.match(cal.where(T0), /ما عطيتني مواعيد الفصول/);
  assert.ok(cal.set('term', 'الفصل الثاني', '١/٢/٢٠٢٧', '١٠/٦/٢٠٢٧').ok);
  assert.ok(cal.set('break', 'إجازة منتصف الفصل', '٧/٣/٢٠٢٧', '١٣/٣/٢٠٢٧').ok);
  assert.ok(!cal.set('break', 'غلط', '٩/٣/٢٠٢٧', '١/٣/٢٠٢٧').ok);
  assert.equal(cal.isSchoolDay(Date.UTC(2027, 1, 5)), false); // Friday
  assert.equal(cal.isSchoolDay(Date.UTC(2027, 1, 6)), false); // Saturday
  assert.equal(cal.isSchoolDay(Date.UTC(2027, 1, 7)), true); // Sunday
  assert.equal(cal.isSchoolDay(Date.UTC(2027, 2, 9)), false); // in the break
  assert.equal(cal.isSchoolDay(Date.UTC(2027, 6, 1)), false); // after the term
  assert.equal(cal.nextSchoolDay(Date.UTC(2027, 2, 8)), Date.UTC(2027, 2, 14));
  assert.match(cal.where(T0), /^باقي .+ يوم دراسي في الفصل الثاني .+ وأقرب إجازة إجازة منتصف الفصل/);
  assert.match(cal.where(Date.UTC(2027, 2, 10)), /^اليوم في إجازة منتصف الفصل/);
  const back = new SchoolCalendar(JSON.parse(JSON.stringify(cal)));
  assert.equal(back.isSchoolDay(Date.UTC(2027, 2, 9)), false);
  assert.ok(back.remove('إجازة منتصف الفصل'));
  assert.equal(back.isSchoolDay(Date.UTC(2027, 2, 9)), true);
});

test('3.37: the class book: the gauge follows the latest checks, three «ما فهموا» offers another way, the way that worked is remembered', () => {
  let now = T0;
  const book = new ClassBook({}, () => now);
  assert.equal(percentOf('٧ من ١٠'), 70);
  assert.equal(percentOf('٨٠٪'), 80);
  assert.equal(percentOf('كثير'), null);
  assert.equal(book.understood('عاشر ٢', '٨ من ١٠').gauge, 80);
  assert.equal(book.understood('عاشر ٢', '40').gauge, 60);
  assert.ok(!book.understood('عاشر ٢', 'كثير').ok);
  assert.equal(book.notGot('عاشر ٢', 'المعادلات').offer, false);
  assert.equal(book.notGot('عاشر ٢', 'المعادلات').offer, false);
  book.way('عاشر ٢', 'story', true);
  book.way('عاشر ٢', 'story', true);
  book.way('عاشر ٢', 'steps', false);
  const third = book.notGot('عاشر ٢', 'المعادلات');
  assert.equal(third.offer, true);
  assert.match(third.say, /بطريقة ثانية \(بقصة تنفع معهم\)/);
  assert.equal(book.bestWay('عاشر ٢').id, 'story');
  assert.ok(!book.way('عاشر ٢', 'magic', true).ok);
  // the topic they didn't get is on the review list soon
  now = T0 + 3 * DAY;
  assert.ok(book.due('عاشر ٢').some((d) => d.topic === 'المعادلات'));
  // a good check on that topic clears the counter
  book.understood('عاشر ٢', '٩ من ١٠', 'المعادلات');
  assert.ok(!book.classes['عاشر ٢'].notGot['المعادلات']);
  assert.equal(book.bestWay('تاسع ١'), null);
});

test('3.37: tone and pace per class, the before/after book, and the line Claude gets', () => {
  const book = new ClassBook({}, () => T0);
  assert.equal(book.line('ثامن ٣'), '');
  assert.match(book.persona('ثامن ٣', { tone: 'calm', pace: 'slow' }).say, /هادي، على مهل/);
  assert.ok(!book.impact('ثامن ٣', 'الكسور', 'after', '70').ok);
  book.impact('ثامن ٣', 'الكسور', 'before', '٤٠٪');
  const after = book.impact('ثامن ٣', 'الكسور', 'after', '٧٥٪');
  assert.equal(after.gain, 35);
  assert.match(after.say, /من ٤٠٪ إلى ٧٥٪، زاد ٣٥ نقطة/);
  book.understood('ثامن ٣', 70);
  const line = book.line('ثامن ٣');
  assert.match(line, /^\[صف ثامن ٣ · الفهم ٧٠٪ · الأسلوب: هادي · السرعة: على مهل\]$/);
  const s = book.summary('ثامن ٣');
  assert.match(s, /الأثر: الكسور ٤٠٪→٧٥٪/);
  // nothing about students is kept, and it survives a save and load
  const again = new ClassBook(JSON.parse(JSON.stringify(book)), () => T0);
  assert.equal(again.summary('ثامن ٣'), s);
  assert.doesNotMatch(JSON.stringify(book), /student|طالب/);
});

test('3.37: a review never lands on a day off', () => {
  const cal = new SchoolCalendar();
  cal.set('term', 'الفصل الثاني', '١/٢/٢٠٢٧', '١٠/٦/٢٠٢٧');
  const book = new ClassBook({}, () => T0);
  for (const p of [30, 60, 80, 95]) {
    const r = book.review('سابع ١', `درس ${p}`, p, cal);
    assert.ok(cal.isSchoolDay(r.due), `${p}: ${new Date(r.due).toISOString()}`);
  }
});

test('3.37: the class_book tool works on the class of the period now, and asks for a class when there is none', async () => {
  let saved = 0;
  const classes = { book: new ClassBook({}, () => T0), cal: new SchoolCalendar(), current: () => 'عاشر ١', save: async () => { saved += 1; } };
  const ctx = { classes, run: async () => ({ ok: true }), look: async () => ({}), find: async () => ({}), sleep: async () => {}, screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) }, ui: async () => ({}) };
  const t = Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x]));
  assert.match((await t.class_book.handler({ op: 'understood', value: '٦ من ١٠' })).content[0].text, /مقياس فهم عاشر ١: ٦٠٪/);
  assert.match((await t.class_book.handler({ op: 'persona', tone: 'lively' })).content[0].text, /حماسي/);
  assert.ok((await t.class_book.handler({ op: 'understood', value: 'وايد' })).isError);
  assert.match((await t.class_book.handler({ op: 'status' })).content[0].text, /^عاشر ١:\n- مقياس الفهم: ٦٠٪/);
  assert.match((await t.class_book.handler({ op: 'calendar_set', kind: 'term', name: 'الفصل الثاني', start: '١/٢/٢٠٢٧', end: '١٠/٦/٢٠٢٧' })).content[0].text, /سجلت الفصل الثاني/);
  assert.equal(saved, 3);
  classes.current = () => '';
  assert.match((await t.class_book.handler({ op: 'status' })).content[0].text, /أي صف/);
  assert.match((await t.class_book.handler({ op: 'status', class: 'عاشر ١' })).content[0].text, /حماسي/);
});
