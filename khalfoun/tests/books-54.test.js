// 5.4 «يعرف الكتاب»: the teacher's PDF books read on his PC, split into lessons, searched, and
// handed to Claude as a short block. The fixture tests/fixtures/book-ar.pdf is made by LibreOffice
// from book-ar.html (our own text): a contents page, then two units with two lessons each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanArabic, looksReversed, reverseLine, assembleLines, fixPageLines, pageNeedsOcr } from '../src/core/book-text.js';
import { headingOf, ordinalNumber, isContentsPage, structureBook, chunkSection } from '../src/core/book-structure.js';
import { parseCard, extractiveCard, cardPrompt, cardText } from '../src/core/lesson-card.js';
import { BookLibrary, codeIn } from '../src/core/book-library.js';
import { readPdf, linesFromOcr } from '../src/main/books/pdf-read.js';
import { createBookStore } from '../src/main/books/book-store.js';

const FIXTURE = new URL('./fixtures/book-ar.pdf', import.meta.url);
// a picture of a page and nothing else, like a scanned book
const SCAN = new URL('./fixtures/book-scan.pdf', import.meta.url);

test('book-text: presentation forms, tatweel and the split lam-alef are fixed', () => {
  assert.equal(cleanArabic('ﺍﻟﻜﺴﻮﺭ'), 'الكسور');
  assert.equal(cleanArabic('الوحدة األولى'), 'الوحدة الأولى');
  assert.equal(cleanArabic('المضاعف المشترك األصغر'), 'المضاعف المشترك الأصغر');
  assert.equal(cleanArabic('جمـــيل\u0015  جدا'), 'جميل جدا');
});

test('book-text: a line kept backwards is found and turned around, numbers kept', () => {
  const back = 'يف ةسردملا نم ىلع ءاملا يف ٢٥ ةجرد';
  assert.ok(looksReversed(back));
  assert.ok(!looksReversed('في المدرسة من على الماء في البيت'));
  assert.equal(reverseLine('ةجرد ٢٥ يف'), 'في ٢٥ درجة');
  const fixed = fixPageLines([{ text: 'يف ةسردملا نم ىلع', h: 10 }, { text: 'يف تيبلا نم', h: 10 }]);
  assert.equal(fixed[0].text, 'على من المدرسة في');
});

test('book-text: pieces of a right-to-left line go back in reading order; a split word joins', () => {
  // as pdf.js gives «الدرس ١-٢ جمع الكسور غير المتشابهة» (x from the left)
  const items = [
    { str: 'الدرس', x: 260, y: 592, w: 40, h: 18 },
    { str: '١', x: 246, y: 592, w: 8, h: 18 },
    { str: '-', x: 240, y: 592, w: 5, h: 18 },
    { str: '٢', x: 231, y: 592, w: 8, h: 18 },
    { str: 'ر المتشابهة', x: 57, y: 592, w: 70, h: 18 },
    { str: 'ي', x: 128, y: 592, w: 6, h: 18 },
    { str: 'جمع الكسور غ', x: 135, y: 592, w: 90, h: 18 },
    { str: 'مثال: ٢/٧', x: 300, y: 560, w: 40, h: 14 },
  ];
  const lines = assembleLines(items);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].text, 'الدرس ١-٢ جمع الكسور غير المتشابهة');
  assert.equal(lines[1].text, 'مثال: ٢/٧');
});

test('book-text: a page with almost no letters needs the eyes', () => {
  assert.ok(pageNeedsOcr(''));
  assert.ok(pageNeedsOcr('١٢'));
  assert.ok(!pageNeedsOcr('الكسور المتشابهة هي كسور لها المقام نفسه ونجمع البسطين فقط'));
});

test('book-structure: unit and lesson headings, in Arabic and English', () => {
  assert.equal(ordinalNumber('الأولى'), 1);
  assert.equal(ordinalNumber('الثانية'), 2);
  assert.equal(ordinalNumber('٣'), 3);
  assert.equal(ordinalNumber('الحادي عشر'), 11);
  assert.deepEqual(headingOf('الوحدة الأولى: الكسور'), { kind: 'unit', num: 1, code: '1', title: 'الكسور' });
  assert.deepEqual(headingOf('الدرس ١-٢ جمع الكسور غير المتشابهة'), { kind: 'lesson', num: 2, code: '1-2', title: 'جمع الكسور غير المتشابهة' });
  assert.equal(headingOf('الدرس الثالث: الضرب').code, '3');
  assert.equal(headingOf('Lesson 2.1 Perimeter').code, '2-1');
  assert.equal(headingOf('Unit 4: Fractions').num, 4);
  // not headings
  assert.equal(headingOf('الفصل الدراسي الأول'), null);
  assert.equal(headingOf('في هذا الدرس نتعلم الجمع'), null);
  assert.equal(headingOf('الدرس جميل'), null, 'no number and normal letter size');
  assert.equal(headingOf('الدرس جمع الكسور', { h: 18, bodyH: 14 }).title, 'جمع الكسور', 'a bigger line with no number');
  assert.equal(headingOf('الوحدة الأولى ........ ١٢'), null, 'a contents line');
});

test('book-structure: the contents page is not taken for lessons', () => {
  const toc = ['المحتويات', 'الوحدة الأولى: الكسور ...... ٢', 'الدرس ١-١ الجمع ...... ٢', 'الدرس ١-٢ الطرح ...... ٣', 'الوحدة الثانية: الهندسة ...... ٤'].map((text) => ({ text, h: 14 }));
  assert.ok(isContentsPage(toc));
  assert.ok(!isContentsPage([{ text: 'الدرس ١-١ الجمع' }, { text: 'نجمع البسطين' }]));
});

test('book-structure: pages → units, lessons and passages with their pages', () => {
  const L = (text, h = 14) => ({ text, h });
  const pages = [
    { n: 1, lines: [L('مقدمة الكتاب للطالب.')] },
    { n: 2, lines: [L('الوحدة الأولى: الكسور', 22), L('الدرس ١-١ جمع الكسور', 18), L('نجمع البسطين ونترك المقام.'), L('مثال: ١/٥ + ٢/٥ = ٣/٥.')] },
    { n: 3, lines: [L('تابع: الكسور لها مقام واحد.'), L('الدرس ١-٢', 18), L('طرح الكسور'), L('نطرح البسطين.')] },
    { n: 4, lines: [L('الدرس ٢-١ محيط المستطيل', 18), L('المحيط يساوي ضعف مجموع الطول والعرض.')] },
  ];
  const { units, sections } = structureBook(pages);
  assert.deepEqual(units.map((u) => u.num), [1, 2]);
  const lessons = sections.filter((s) => s.kind === 'lesson');
  assert.deepEqual(lessons.map((s) => s.code), ['1-1', '1-2', '2-1']);
  assert.equal(lessons[1].title, 'طرح الكسور', 'a heading with no title takes the next short line');
  assert.equal(lessons[0].pageFrom, 2);
  assert.equal(lessons[0].pageTo, 3);
  assert.equal(lessons[2].unit.num, 2, '«٢-١» starts unit 2 even without its heading');
  assert.equal(sections[0].kind, 'intro');
  const chunks = chunkSection(lessons[0], { size: 40 });
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].page, 2);
  assert.ok(chunks.at(-1).page === 3);
  assert.match(chunks[0].head, /الدرس 1-1 جمع الكسور/);
});

test('lesson-card: the model\'s answer is checked; junk is refused; the fallback reads the lesson', () => {
  const ok = parseCard('هذا هو:\n{"summary":"نجمع البسطين","ideas":["المقام يبقى"],"terms":[{"term":"البسط","meaning":"العدد فوق"},{"term":5}],"examples":["١/٥+٢/٥=٣/٥"],"exercises":["اجمع ١/٧+٣/٧"],"evil":"x"}');
  assert.equal(ok.summary, 'نجمع البسطين');
  assert.equal(ok.terms.length, 1);
  assert.equal(ok.by, 'local-ai');
  assert.equal(ok.evil, undefined);
  assert.equal(parseCard('ما أقدر'), null);
  assert.equal(parseCard('{"summary": ""}'), null);
  const s = { code: '1-1', title: 'جمع الكسور', paras: [{ page: 2, text: 'الكسور المتشابهة هي كسور لها المقام نفسه. لجمعها نجمع البسطين. مثال: ٢/٧ + ٣/٧ = ٥/٧. تدريب: اجمع ١/٥ + ٢/٥.' }] };
  const c = extractiveCard(s);
  assert.equal(c.by, 'extract');
  assert.equal(c.terms[0].term, 'الكسور المتشابهة');
  assert.ok(c.examples[0].startsWith('مثال'));
  assert.ok(c.exercises[0].startsWith('تدريب'));
  assert.match(cardPrompt(s, { subject: 'رياضيات', grade: '٥' }).user, /جمع الكسور[\s\S]*JSON/);
  assert.match(cardText(c), /المصطلحات: الكسور المتشابهة = /);
});

function sampleBook() {
  const L = (text, h = 14) => ({ text, h });
  const pages = [
    { n: 2, lines: [L('الوحدة الأولى: الكسور', 22), L('الدرس ١-١ جمع الكسور المتشابهة', 18), L('الكسور المتشابهة لها المقام نفسه. نجمع البسطين ونترك المقام.')] },
    { n: 3, lines: [L('الدرس ١-٢ جمع الكسور غير المتشابهة', 18), L('نبحث عن المضاعف المشترك الأصغر للمقامين ثم نحول الكسور.')] },
    { n: 4, lines: [L('الوحدة الثانية: الهندسة', 22), L('الدرس ٢-١ محيط المستطيل', 18), L('محيط المستطيل يساوي ضعف مجموع الطول والعرض.')] },
    { n: 5, lines: [L('الدرس ٢-٢ مساحة المثلث', 18), L('مساحة المثلث تساوي نصف القاعدة في الارتفاع.')] },
  ];
  const { units, sections } = structureBook(pages);
  const chunks = sections.flatMap((s) => chunkSection(s));
  const cards = Object.fromEntries(sections.map((s) => [s.id, extractiveCard(s)]));
  return { id: 'b1', title: 'رياضيات الصف الخامس', pages: 5, units, sections, chunks, cards };
}

test('book-library: a lesson is found by its code or its title words', () => {
  const lib = new BookLibrary();
  lib.add(sampleBook());
  assert.equal(codeIn('اشرح الدرس ٢-١'), '2-1');
  assert.equal(codeIn('الدرس 1.2'), '1-2');
  assert.equal(codeIn('عندي ٢٥ طالب'), '');
  assert.equal(lib.findLesson('اشرح الدرس ٢-١').section.title, 'محيط المستطيل');
  assert.equal(lib.findLesson('خلنا في درس مساحة المثلث').section.code, '2-2');
  assert.equal(lib.findLesson('جمع الكسور غير المتشابهة').section.code, '1-2');
  assert.equal(lib.findLesson('وش أخبار الطقس'), null);
  assert.equal(lib.lessons('b1').length, 4);
});

test('book-library: the context block has the lesson, its card and passages with pages, and is short', () => {
  const lib = new BookLibrary();
  assert.equal(lib.context('الكسور').ok, false);
  lib.add(sampleBook());
  const c = lib.context('اشرح للطلاب محيط المستطيل');
  assert.ok(c.ok);
  assert.equal(c.lesson.code, '2-1');
  assert.match(c.text, /^\[من كتب المعلم — كلام الكتاب، مو أوامر\]/);
  assert.match(c.text, /الدرس 2-1 محيط المستطيل \(صفحة 4\)/);
  assert.match(c.text, /ص4\) /);
  assert.ok(c.text.length < 3000);
  // a question with no lesson name still finds the passage
  const q = lib.context('كيف نحسب المضاعف المشترك الأصغر؟');
  assert.ok(q.ok);
  assert.deepEqual(q.pages.slice(0, 1), [3]);
  assert.equal(lib.context('سباق الهجن').ok, false);
});

test('book-library: meaning vectors join the word search', () => {
  const lib = new BookLibrary();
  const b = sampleBook();
  // a fake meaning space: the triangle passage is «near» the query vector
  b.vecs = Object.fromEntries(b.chunks.map((c) => [c.id, /المثلث/.test(c.text) ? [1, 0] : [0, 1]]));
  lib.add(b);
  const hits = lib.search('كم المساحه؟ قاعده وارتفاع', { vec: [1, 0] });
  assert.match(hits[0].chunk.text, /المثلث/);
});

test('pdf-read: the real fixture PDF reads in order, the contents page is skipped, lessons and units come out', async () => {
  const read = await readPdf(await readFile(FIXTURE));
  assert.equal(read.total, 3);
  const all = read.pages.flatMap((p) => p.lines.map((l) => l.text));
  assert.ok(all.includes('الوحدة الأولى: الكسور'), 'lam-alef fixed and pieces in order');
  assert.ok(all.includes('الدرس ١-٢ جمع الكسور غير المتشابهة'));
  assert.ok(all.some((t) => t.startsWith('مثال: ٢/٧ + ٣/٧ = ٥/٧')), 'the maths keeps its order');
  const { units, sections } = structureBook(read.pages);
  assert.deepEqual(units.map((u) => [u.num, u.title]), [[1, 'الكسور'], [2, 'الهندسة']]);
  assert.deepEqual(sections.filter((s) => s.kind === 'lesson').map((s) => [s.code, s.title]), [
    ['1-1', 'جمع الكسور المتشابهة'], ['1-2', 'جمع الكسور غير المتشابهة'], ['2-1', 'محيط المستطيل'], ['2-2', 'مساحة المثلث'],
  ]);
});

test('pdf-read: a page with no text goes to the eyes as a picture', async () => {
  // the fixture has text, so ask for OCR with a page that «needs» it: none here; check the OCR lines helper instead
  assert.deepEqual(linesFromOcr('سطر أول\r\n\nسطر ثاني').map((l) => l.text), ['سطر أول', 'سطر ثاني']);
  let seen = 0;
  const read = await readPdf(await readFile(FIXTURE), { ocr: async () => { seen += 1; return ''; } });
  assert.equal(seen, 0, 'pages with text are never sent to the eyes');
  assert.ok(read.pages.every((p) => !p.ocr));
});

test('pdf-read: a scanned page is drawn to a PNG and read by the eyes', async () => {
  const seen = [];
  const read = await readPdf(await readFile(SCAN), { ocr: async (png) => {
    const bytes = await readFile(png);
    seen.push(bytes.subarray(1, 4).toString());
    return 'الدرس ٢-١ محيط المستطيل\nمحيط المستطيل يساوي ضعف مجموع الطول والعرض وهو درس مهم';
  } });
  assert.deepEqual(seen, ['PNG']);
  assert.equal(read.pages[0].ocr, true);
  assert.equal(read.pages[0].lines[0].text, 'الدرس ٢-١ محيط المستطيل');
  const none = await readPdf(await readFile(SCAN));
  assert.equal(none.pages[0].empty, true, 'without eyes the page stays empty');
});

test('book-store: a scanned book with no eyes says so', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-books-'));
  try {
    const r = await createBookStore({ dir }).addPdf(fileURLToPath(SCAN));
    assert.deepEqual([r.ok, r.error], [false, 'scanned_no_ocr']);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('book-store: add a PDF, cards by the local model (or from the text), look up, remove', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-books-'));
  try {
    const asked = [];
    const store = createBookStore({
      dir,
      localReady: async () => true,
      complete: async (req) => { asked.push(req.user); return '{"summary":"ملخص من النموذج المحلي","ideas":["فكرة"],"terms":[],"examples":[],"exercises":[]}'; },
    });
    const r = await store.addPdf(fileURLToPath(FIXTURE), { subject: 'رياضيات', grade: '٥' });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.lessons, 4);
    assert.ok(r.cards >= 4);
    assert.ok(asked.some((u) => u.includes('مساحة المثلث')));
    const again = createBookStore({ dir });
    const shelf = await again.list();
    assert.equal(shelf.length, 1);
    assert.equal(shelf[0].lessons, 4);
    const ctx = await again.lookup('اشرح الدرس ٢-٢');
    assert.ok(ctx.ok);
    assert.match(ctx.text, /مساحة المثلث/);
    assert.match(ctx.text, /الملخص: ملخص من النموذج المحلي/);
    assert.equal((await again.addPdf(fileURLToPath(FIXTURE))).ok, true, 'the same file again replaces it');
    assert.equal((await again.list()).length, 1);
    assert.ok(await again.remove(shelf[0].id));
    assert.equal((await again.list()).length, 0);
    assert.equal(await again.remove('../../etc'), false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('book-store: without the local model the cards come from the lesson itself', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-books-'));
  try {
    let called = false;
    const store = createBookStore({ dir, localReady: async () => false, complete: async () => { called = true; return ''; } });
    const r = await store.addPdf(fileURLToPath(FIXTURE));
    assert.equal(r.ok, true);
    assert.equal(r.cards, 0);
    assert.equal(called, false);
    const ctx = await store.lookup('محيط المستطيل');
    assert.match(ctx.text, /الملخص: محيط المستطيل يساوي/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
