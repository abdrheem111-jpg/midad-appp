// The review of 5.12, a book read from its PDF: powers, fractions over a line, «لا», running titles, small files.
// The pieces are as pdf.js gave them for real files (Word → PDF); no PDF library is needed here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleLines, cleanArabic, repairPages } from '../src/core/book-text.js';
import { structureBook } from '../src/core/book-structure.js';
import { BookLibrary } from '../src/core/book-library.js';

/** «str x y w h | …» → pieces */
const pieces = (s) => s.trim().split('\n').map((l) => { const m = /^«(.*)» (\S+) (\S+) (\S+) (\S+)$/.exec(l.trim()); return { str: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] }; });
const texts = (s) => assembleLines(pieces(s)).map((l) => l.text);

test('BOOKS-6: a power, an index and a fraction over a line stay what they are', () => {
  assert.deepEqual(texts(`«مثال» 499.7 609.3 22.4 12
    «١» 489.3 609.3 6.4 12
    «: أوجد قيمة س» 413.6 609.3 75.6 12
    «٢» 409.8 613.9 3.8 7
    «+» 396.1 609.3 10 12
    «٣» 385.6 609.3 6.4 12`), ['مثال ١: أوجد قيمة س^٢ + ٣']);
  assert.deepEqual(texts(`«المساحة» 480 583.2 42.1 12
    «٢٥» 463.1 583.2 12.9 12
    «سم» 441.4 583.2 18 12
    «٢» 437.5 587.8 3.8 7`), ['المساحة ٢٥ سم^٢']);
  assert.deepEqual(texts(`«الحد ح» 480 583.2 42.1 12
    «٣» 475.5 580.8 3.8 7`), ['الحد ح_٣']);
  assert.deepEqual(texts(`«Example 1:» 60 700 60 12
    «3» 130 709 6.7 12
    «4» 130 691 6.7 12
    «+ » 148 700 14 12
    «1» 162 709 6.7 12
    «2» 162 691 6.7 12
    «= » 180 700 14 12
    «5» 194 709 6.7 12
    «4» 194 691 6.7 12
    «Example 2: 2» 60 650 72 12
    «1» 135 659 6.7 12
    «3» 135 641 6.7 12
    «x 6 = 14» 152 650 43 12
    «Example 3: x» 60 600 69.4 12
    «2» 126 605 3.9 7
    «= 49, 5» 134 600 37 12
    «3» 172 605 3.9 7
    «= 125» 180 600 30.4 12`), ['Example 1: 3/4 + 1/2 = 5/4', 'Example 2: 2 1/3 x 6 = 14', 'Example 3: x^2 = 49, 5^3 = 125']);
  // a table and a sum in a column are no fractions
  assert.deepEqual(texts(`«س» 496.6 400.5 14.6 12
    «١» 396.7 400.5 6.4 12
    «٢» 288.7 400.5 6.4 12
    «ص» 496.8 380.6 14.5 12
    «٤» 396.7 380.6 6.4 12
    «٥» 288.7 380.6 6.4 12`), ['س ١ ٢', 'ص ٤ ٥']);
  assert.ok(!texts(`«٢٣» 130 709 13 12
    «٤٥» 130 691 13 12
    «+» 112 700 10 12`).join(' ').includes('/'));
  // the one-letter signs too
  assert.equal(cleanArabic('س² + ٢½ سم³'), 'س^2 + ٢ 1/2 سم^3');
});

const pages = (...list) => list.map((t, i) => ({ n: i + 1, lines: t.map((x) => (typeof x === 'string' ? { text: x, h: 12 } : x)) }));

test('BOOKS-6: «لا» turned round in a whole file is put right; a file that has it right is not touched', () => {
  const bad = pages(['الدرس ١-١ حل المعادالت', 'نحل المعادالت بالعمليات العكسية، وال نغير طرفا. ثالثة زائد خمسة. ال يوجد فيها عالمة يساوي.'],
    ['الدرس ١-٢ االحتماالت', 'المضلع الثالثي له ثالثة أضالع، والدالالت، وال يجمعان على الإطالق ألن الدالة عالقة.', 'الطالب في الوحدة الثالثة: مثال، والاحد، قالت المعلمة بالعمليات']);
  const good = repairPages(bad).map((p) => p.lines.map((l) => l.text));
  assert.deepEqual(good, [['الدرس ١-١ حل المعادلات', 'نحل المعادلات بالعمليات العكسية، ولا نغير طرفا. ثلاثة زائد خمسة. لا يوجد فيها علامة يساوي.'],
    ['الدرس ١-٢ الاحتمالات', 'المضلع الثلاثي له ثلاثة أضلاع، والدلالات، ولا يجمعان على الإطلاق لأن الدالة علاقة.', 'الطالب في الوحدة الثالثة: مثال، والاحد، قالت المعلمة بالعمليات']]);
  const right = pages(['الزاوية الثالثة لا تساوي الأولى، وهي ثالثة الزوايا', 'مثال: خالد وسالم حلا المسألة، ال التعريف']);
  assert.deepEqual(repairPages(right), right);
});

test('BOOKS-6: a book added before, with «المعادالت» in its titles, is found by the right name', () => {
  const lib = new BookLibrary(); const sec = (id, code, title) => ({ id, kind: 'lesson', code, num: 1, title, unit: { num: 1, title: '' }, pageFrom: 1, pageTo: 1, paras: [{ page: 1, text: 'نص' }] });
  lib.books.set('b', { id: 'b', title: 'كتاب', grade: '', sections: [sec('a', '1-1', 'حل المعادالت'), sec('c', '1-2', 'االحتماالت'), sec('d', '1-3', 'الدوال')], chunks: [], cards: {} });
  assert.equal(lib.findLesson('اشرح درس المعادلات')?.section.id, 'a');
  assert.equal(lib.findLesson('درس الاحتمالات')?.section.id, 'c');
  assert.equal(lib.findLesson('درس الدوال')?.section.id, 'd');
});

test('BOOKS-5: the unit\'s and the lesson\'s name at the top and bottom of every page do not cut the book up', () => {
  const small = (text) => ({ text, h: 9 }); const top = small('الوحدة الثانية: الجبر'); const foot = small('الدرس ٢-١ التعابير الجبرية');
  const s = structureBook(pages(
    [top, { text: 'الوحدة الثانية: الجبر', h: 22 }, { text: 'الدرس ٢-١ التعابير الجبرية', h: 18 }, 'التعبير الجبري عبارة.', foot],
    [top, 'تدريب ١: أوجد القيمة.', foot], [top, 'الخطأ الشائع: يكتب ٥س.', foot],
    [top, { text: 'الدرس ٢-٢ حل المعادلات', h: 18 }, 'نحل المعادلة.', foot], [top, 'تدريب: حل ٢س = ٨.', small('كتاب الرياضيات ٥')]));
  assert.deepEqual(s.sections.map((x) => [x.kind, x.code, x.title, x.pageFrom, x.pageTo, x.paras.map((p) => p.text).join(' ')]), [
    ['lesson', '2-1', 'التعابير الجبرية', 1, 3, 'التعبير الجبري عبارة. تدريب ١: أوجد القيمة. الخطأ الشائع: يكتب ٥س.'],
    ['lesson', '2-2', 'حل المعادلات', 4, 5, 'نحل المعادلة. تدريب: حل ٢س = ٨. كتاب الرياضيات ٥']]);
  assert.deepEqual(s.units, [{ num: 2, title: 'الجبر', lessons: ['u2-l2-1', 'u2-l2-2'] }]);
  // the page number beside the running title, the lesson\'s title only on its own page, and the next unit
  const t = structureBook(pages(['الوحدة الأولى', { text: 'الوحدة الأولى: الكسور', h: 22 }, 'الدرس ١-١', { text: 'الدرس ١-١ جمع الكسور', h: 18 }, 'نجمع.'],
    ['الوحدة الأولى: الكسور ١٢', 'الدرس ١-١ جمع الكسور ١٢', 'تمرين.'], ['١٣ الوحدة الثانية', { text: 'الوحدة الثانية: الهندسة', h: 22 }, { text: 'الدرس ٢-١ المحيط', h: 18 }, 'المحيط.']));
  assert.deepEqual(t.sections.map((x) => [x.code, x.title, x.pageFrom, x.pageTo]), [['1-1', 'جمع الكسور', 1, 2], ['2-1', 'المحيط', 3, 3]]);
  assert.deepEqual(t.units.map((u) => [u.num, u.title]), [[1, 'الكسور'], [2, 'الهندسة']]);
  // lessons numbered from one in every unit are still their own
  const n = structureBook(pages(['الوحدة الأولى: أ ب', 'الدرس ١: الجمع', 'نص.'], ['الدرس ٢: الطرح', 'نص.'], ['الوحدة الثانية: ج د', 'الدرس ١: الضرب', 'نص.']));
  assert.deepEqual(n.sections.filter((x) => x.kind === 'lesson').map((x) => x.title), ['الجمع', 'الطرح', 'الضرب']);
});
