// The review of 5.12, his books and files (BOOKS-4, 5, 6, 7, 8, 13, 17): the right lesson of the right book, the
// text of a PDF as it was written, and Word files he makes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BookLibrary } from '../src/core/book-library.js';
import { structureBook, chunkSection } from '../src/core/book-structure.js';
import { createStudy } from '../src/main/study/study.js';

const L = (text, h = 12) => ({ text, h });
const ar = (n) => n.toLocaleString('ar-EG');
const UNIT = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
function book(id, title, grade, units) {
  const pages = []; let n = 10;
  units.forEach((u, ui) => u.lessons.forEach((l, li) => {
    pages.push({ n, lines: [...(li === 0 ? [L(`الوحدة ${UNIT[ui]}: ${u.title}`, 22)] : []), L(`الدرس ${ar(ui + 1)}-${ar(li + 1)} ${l}`, 18), L(`في هذه الصفحة نشرح ${l} للطلاب. انظر الصفحة ٤٥ للمراجعة.`)] });
    pages.push({ n: n + 1, lines: [L(`تابع ${l}: تمارين ومسائل كلامية للتدريب.`)] }); n += 2;
  }));
  const { units: us, sections } = structureBook(pages);
  return { id, title, grade, pages: n, units: us, sections, chunks: sections.flatMap((s) => chunkSection(s)), cards: {} };
}
const B7 = () => book('b7', 'رياضيات الصف السابع', '', [{ title: 'الأعداد', lessons: ['الأعداد الصحيحة', 'القوى والأسس', 'العامل المشترك الأكبر'] }, { title: 'الجبر', lessons: ['التعابير الجبرية', 'حل المعادلات', 'المتباينات'] }, { title: 'الكسور', lessons: ['جمع الكسور', 'طرح الكسور', 'ضرب الكسور'] }, { title: 'الهندسة', lessons: ['الزوايا', 'المثلثات', 'المساحة والمحيط'] }]);
const B9 = () => book('b9', 'كتاب الرياضيات', 'التاسع', [{ title: 'الأعداد الحقيقية', lessons: ['الأعداد النسبية', 'الجذور', 'الصيغة العلمية'] }, { title: 'المعادلات', lessons: ['نظرية فيثاغورس', 'المعادلات الآنية', 'المتباينات الخطية'] }, { title: 'الدوال', lessons: ['ميل المستقيم', 'التمثيل البياني'] }, { title: 'الإحصاء', lessons: ['المتوسط الحسابي', 'الاحتمالات', 'التباين'] }]);

test('BOOKS-4: the lesson of the grade he said, by number, by words, by page; never its neighbour', () => {
  const lib = new BookLibrary();
  lib.add(B7()); lib.add(B9());
  const show = (q) => { const r = lib.findLesson(q); return r ? `${r.book.id} ${r.section.code}` : null; };
  for (const [q, want] of [
    ['الدرس ٢-١ الصف التاسع', 'b9 2-1'], ['اشرح الدرس ٢-١ من كتاب التاسع', 'b9 2-1'], ['المتباينات الصف التاسع', 'b9 2-3'], ['الدرس ٣-٢ للصف السابع', 'b7 3-2'],
    ['الدرس الثالث في الوحدة الرابعة الصف السابع', 'b7 4-3'], ['الدرس الثاني من الوحدة الثالثة صف تاسع', 'b9 3-2'], ['الوحدة الثالثة الدرس الأول للسابع', 'b7 3-1'], ['درس اثنين واحد للتاسع', 'b9 2-1'],
    ['صفحة ١٥ من كتاب السابع', 'b7 1-3'], ['درس المساحة', 'b7 4-3'], ['درس نظرية فيثاغورس', 'b9 2-1'], ['الأعداد الصحيحة', 'b7 1-1'],
    // the same number in two books, a lesson that is not in the book, a sum that looks like a code
    ['الدرس ٢-١', null], ['درس قسمة الكسور', null], ['درس القسمة', null], ['احسب ٥-٣ لو سمحت', null], ['الدرس ٩-٩ للصف السابع', null], ['صفحة ٣٨٠', null], ['الدرس ٢-١ للصف الثامن', null],
  ]) assert.equal(show(q), want, q);
  // what Claude reads: he is told to ask, and never gets another lesson's page as if it were this one
  assert.match(lib.context('الدرس ٢-١').text, /السابع[\s\S]*التعابير الجبرية[\s\S]*نظرية فيثاغورس[\s\S]*اسأل/);
  assert.equal(lib.context('اشرح صفحة ٣٨٠').ok, false);
  assert.equal(lib.context('الدرس ٩-٩ للصف السابع').ok, false);
  assert.match(lib.context('اشرح صفحة ١٥ من كتاب السابع').text, /العامل المشترك الأكبر[\s\S]*ص14\)/); // its passage starts on page 14
  assert.ok(lib.context('كيف نحسب التباين للصف التاسع').pages.every((n) => n >= 10));
  // one book on the shelf: no question to ask
  const one = new BookLibrary(); one.add(B7());
  assert.equal(one.findLesson('الدرس ٢-١').section.title, 'التعابير الجبرية');
  assert.equal(one.findLesson('الدرس الثالث في الوحدة الرابعة').section.code, '4-3');
  assert.equal(one.findLesson('الدرس ٢-١ للصف التاسع'), null);
});

test('BOOKS-4: «ذاكر درس ٢-١» studies the right grade, asks when two books have it, and invents no lesson', async () => {
  const lib = new BookLibrary();
  lib.add(B7()); lib.add(B9());
  const asked = [];
  const s = createStudy({ dir: await mkdtemp(join(tmpdir(), 'kh-review-b4-')), books: { lookup: async (q) => lib.context(q) },
    oneShot: async (system, prompt) => { asked.push(prompt); return JSON.stringify({ title: 'درس', lines: [{ kind: 'intro', say: 'اليوم درس جديد.', triggers: ['ابدا الدرس'] }] }); } });
  assert.equal((await s.prepare({ title: '٢-١', grade: 'تاسع' })).ok, true);
  assert.match(asked[0], /نظرية فيثاغورس/);
  assert.doesNotMatch(asked[0], /التعابير الجبرية/);
  const two = await s.prepare({ title: '٢-١' });
  assert.equal(two.error, 'which_lesson');
  assert.match(two.say, /التعابير الجبرية.*نظرية فيثاغورس|أي/);
  assert.equal((await s.prepare({ title: '٩-٩', grade: 'سابع' })).error, 'no_lesson');
  assert.equal(asked.length, 1);
  assert.equal((await s.prepare({ title: 'الهندسة الفراغية' })).ok, true); // a name with no book: his own knowledge, as before
});
