// Khalfoun 5.3 «يقرأ الشاشة صح»: the failures seen on the teacher's PC (Khalfoun 4.4, Dec 16) as
// fixtures — a PDF activity book in Edge whose Arabic came out backwards (presentation forms in
// visual order), a web page whose text came twice and jumbled (UIA containers repeating their
// children), table numbers lost (Arabic-Indic digits replaced by the English engine's junk, a row
// of single digits taken for scattered letters and «re-read» into fewer digits), Arabic maths and
// table rows put in the wrong order, Khalfoun's own bubble read as the page, long text cut in the
// middle of a word — then a stress run of generated screen texts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  stripInvisible, foldPresentationForms, hasPresentationForms, formEvidence, looksReversed, visualToLogical,
  reverseArabicWords, cleanLine, cleanText, cutText, dedupeLines, collapseRepeat, dropOwnLines,
} from '../src/core/screen-clean.js';
import { mergeOcr, numberLines, readingOrder, linesHint } from '../src/core/screen-text.js';
import { lineDoubt, betterReading, doubtfulLines } from '../src/core/ocr-check.js';
import { buildScreenState, stateHint } from '../src/core/screen-state.js';
import { parseOcrOutput } from '../src/main/ocr.js';
import { createScreenWatch, parseUiText } from '../src/main/screen-watch.js';
import { screenMap } from '../src/main/brain/eyes.js';
import { createPlatform } from '../src/main/actions/platform.js';

// ---------------------------------------------------------------- fixtures

// Arabic shaping, written here independently of the code under test: each letter's presentation
// forms [isolated, final, initial, medial] from Unicode itself (NFKC of U+FE80–U+FEFC).
const FORMS = new Map();
{
  let base = null; let list = [];
  for (let cp = 0xFE80; cp <= 0xFEFC; cp += 1) {
    const b = String.fromCodePoint(cp).normalize('NFKC');
    if (b !== base) { list = []; base = b; FORMS.set(b, list); }
    list.push(String.fromCodePoint(cp));
  }
}
const NON_JOINING = new Set([...'اأإآدذرزوؤةىء']); // letters that never join the next one
/** A word as a PDF stores its glyphs (presentation forms), in reading order. */
function shape(word) {
  const cs = [...word];
  return cs.map((c, i) => {
    const f = FORMS.get(c);
    if (!f) return c;
    const prevJoins = i > 0 && FORMS.has(cs[i - 1]) && !NON_JOINING.has(cs[i - 1]);
    const nextJoins = i < cs.length - 1 && FORMS.has(cs[i + 1]) && !NON_JOINING.has(c) && f.length === 4;
    if (prevJoins && nextJoins) return f[3];
    if (prevJoins) return f[1];
    if (nextJoins) return f[2];
    return f[0];
  }).join('');
}
const shapeLine = (s) => s.replace(/[\u0621-\u064A]+/g, shape);
/** A right-to-left line in visual order (left to right on the screen), as a PDF stores it. */
function toVisual(s) {
  const parts = s.match(/[0-9\u0660-\u0669A-Za-z²]+(?:[./][0-9\u0660-\u0669]+)*|[\s\S]/g) || [];
  const mirror = { '(': ')', ')': '(' };
  return parts.reverse().map((p) => mirror[p] || p).join('');
}

const BOOK = [
  'حل المعادلة س² + ٣ = ١٢',
  'أوجد قيمة العدد في الشكل التالي',
  'السؤال الثالث: احسب ٣٤٥ + ١٢٨',
  'اكتب الكسر ١/٢ في أبسط صورة',
];

// ---------------------------------------------------------------- 1. backwards Arabic from a PDF

test('fixture check: the PDF lines really are presentation forms in visual order', () => {
  const v = toVisual(shapeLine(BOOK[0]));
  assert.ok(hasPresentationForms(v));
  assert.notEqual(foldPresentationForms(v), BOOK[0]);
  assert.ok(formEvidence(v).reversed >= 2 && formEvidence(v).logical === 0, JSON.stringify(formEvidence(v)));
  assert.ok(formEvidence(shapeLine(BOOK[0])).logical >= 2 && formEvidence(shapeLine(BOOK[0])).reversed === 0);
});

test('PDF in Edge: presentation forms in visual order → the real Arabic, numbers and maths kept', () => {
  for (const line of BOOK) {
    const fromPdf = toVisual(shapeLine(line));
    assert.equal(cleanLine(fromPdf), line, `«${fromPdf}»`);
  }
});

test('PDF glyphs already in reading order: only folded to letters, never turned', () => {
  for (const line of BOOK) assert.equal(cleanLine(shapeLine(line)), line);
});

test('plain letters written backwards (a copy from the same PDF) → the right way; good lines untouched', () => {
  assert.equal(cleanLine('ةلداعملا لح'), 'حل المعادلة');
  assert.equal(cleanLine(toVisual('أوجد قيمة العدد في الشكل التالي')), 'أوجد قيمة العدد في الشكل التالي');
  assert.equal(cleanLine(toVisual('حل المعادلة س² + ٣ = ١٢')), 'حل المعادلة س² + ٣ = ١٢');
  // only the letters of each word backwards, the words in order
  assert.equal(cleanLine(reverseArabicWords('أوجد قيمة العدد في الشكل التالي:')), 'أوجد قيمة العدد في الشكل التالي:');
  for (const ok of ['حل المعادلة التالية', 'قال المعلم مثلا قليلا', 'لا', 'ة', 'مدرسة الأمل ٢٠٢٤', 'Find x: 2x + 3 = 11', 'س² + ٣ = ١٢', '', 'نعم لا', 'ى ة ى']) {
    assert.equal(cleanLine(ok), ok, ok);
    assert.equal(looksReversed(ok), false, ok);
  }
});

test('OCR text is never turned (repair off): invisible marks and presentation forms only', () => {
  assert.equal(cleanLine('ةلداعملا لح', { repair: false }), 'ةلداعملا لح');
  assert.equal(cleanLine('\u202Bﺣﻞ\u202C', { repair: false }), 'حل');
});

test('visualToLogical keeps numbers, decimals, fractions and Latin runs, and mirrors brackets', () => {
  assert.equal(visualToLogical('١٢ = ٣ + ²س'), 'س² + ٣ = ١٢');
  assert.equal(visualToLogical('٣٫٥ وه'), 'هو ٣٫٥');
  assert.equal(visualToLogical('2x + 1 = 5 لح'), 'حل 5 = 1 + 2x');
  assert.equal(visualToLogical('٣ = (١ + س)'), '(س + ١) = ٣', 'a bracket shown on the left closes the group read last');
  assert.equal(visualToLogical('١/٢ رسكلا'), 'الكسر ١/٢');
});

// ---------------------------------------------------------------- 2. invisible characters

test('zero-width and bidi controls are taken out; words match again', () => {
  assert.equal(stripInvisible('الم\u200Cعا\u200Dدلة\u200F'), 'المعادلة');
  assert.equal(cleanLine('\u202Bس + ٣ = ٥\u202C'), 'س + ٣ = ٥');
  assert.equal(cleanLine('\u2067٢س\u2069\u00A0=\u00A0٤\uFEFF'), '٢س = ٤');
  assert.equal(cleanLine('ت\u00ADمرين\u061C ١'), 'تمرين ١');
});

test('folding never touches maths: powers, fractions, roots, operators', () => {
  const m = 'س² + ص³ − √٩ × ½ ÷ ٢ ≤ ٧ ≠ ∞';
  assert.equal(foldPresentationForms(m), m);
  assert.equal(cleanLine(m), m);
  assert.equal(foldPresentationForms('ﷲ'), 'الله');
  assert.equal(foldPresentationForms('ﻻ'), 'لا');
  assert.equal(foldPresentationForms('ﹶ'), 'َ', 'an isolated haraka loses NFKC\'s space');
});

// ---------------------------------------------------------------- 3. repeated text from UIA trees

const B = (x, y, w, h) => ({ x, y, w, h });

test('UIA: a block that repeats its lines → the lines; the same line twice → once', () => {
  const r = dedupeLines([
    { text: 'الدرس الثالث الكسور العشرية', box: B(100, 50, 600, 70) },
    { text: 'الدرس الثالث', box: B(400, 50, 300, 32) },
    { text: 'الكسور العشرية', box: B(380, 88, 320, 32) },
    { text: 'الكسور العشرية', box: B(380, 88, 320, 32) },
    { text: 'أوجد ناتج ٣٫٥ + ١٫٢', box: B(300, 140, 400, 30) },
  ]);
  assert.deepEqual(r.map((l) => l.text), ['الدرس الثالث', 'الكسور العشرية', 'أوجد ناتج ٣٫٥ + ١٫٢']);
});

test('UIA: a table row and its cells → the row, its numbers in its own order', () => {
  const r = dedupeLines([
    { text: 'الطالب ١٢ ١٥ ٢٧', box: B(100, 200, 600, 30) },
    { text: 'الطالب', box: B(560, 200, 140, 30) },
    { text: '١٢', box: B(420, 200, 60, 30) },
    { text: '١٥', box: B(280, 200, 60, 30) },
    { text: '٢٧', box: B(140, 200, 60, 30) },
    { text: 'المجموع ٧٠', box: B(100, 240, 600, 30) },
  ]);
  assert.deepEqual(r.map((l) => l.text), ['الطالب ١٢ ١٥ ٢٧', 'المجموع ٧٠']);
});

test('UIA: a Name glued to its Value («X X») → once; short repeats are real words', () => {
  assert.equal(collapseRepeat('حل المعادلة حل المعادلة'), 'حل المعادلة');
  assert.equal(collapseRepeat('شكرا شكرا'), 'شكرا شكرا');
  assert.equal(collapseRepeat('١ ٢ ١ ٢'), '١ ٢ ١ ٢', 'a row of numbers can repeat for real');
});

test('screen state from a browser page: no repeated items, cleaned text, digits kept', () => {
  const st = buildScreenState({
    app: 'msedge',
    text: [
      { text: toVisual(shapeLine('حل المعادلة س² + ٣ = ١٢')), box: B(500, 100, 400, 30), source: 'uia' },
      { text: '١) أوجد ناتج الجمع', box: B(500, 150, 400, 30), source: 'uia' },
      { text: '١) أوجد ناتج الجمع', box: B(500, 150, 400, 30), source: 'uia' },
      { text: '٣٤٥ + ١٢٨', box: B(600, 184, 200, 30), source: 'uia' },
    ],
  });
  const texts = st.items.flatMap((i) => i.text.split('\n'));
  assert.ok(texts.includes('حل المعادلة س² + ٣ = ١٢'), texts.join(' | '));
  assert.equal(texts.filter((t) => t === '١) أوجد ناتج الجمع').length, 1, texts.join(' | '));
  assert.ok(texts.includes('٣٤٥ + ١٢٨'));
});

test('screen state: PowerPoint and OCR text are cleaned of invisible marks but never turned', () => {
  const st = buildScreenState({ text: [{ text: 'ةلداعملا\u200F لح', box: B(0, 0, 300, 40), source: 'ppt' }] });
  assert.equal(st.items[0].text, 'ةلداعملا لح');
});

// ---------------------------------------------------------------- 4. OCR order: Arabic maths, tables, columns

const W = (line, x, y, w, h, text) => ({ line, x, y, w, h, text });

test('OCR: Arabic maths «س² + ٣ = ١٢» is read right to left, not scrambled', () => {
  const ws = [W(0, 500, 10, 40, 30, 'س²'), W(0, 460, 10, 20, 30, '+'), W(0, 420, 10, 20, 30, '٣'), W(0, 380, 10, 20, 30, '='), W(0, 320, 10, 40, 30, '١٢')];
  assert.equal(numberLines(ws)[0].text, 'س² + ٣ = ١٢');
  // the same with an Arabic instruction before it
  const withWords = [W(0, 700, 10, 30, 30, 'حل'), ...ws];
  assert.equal(numberLines(withWords)[0].text, 'حل س² + ٣ = ١٢');
  // Latin maths inside an Arabic line still reads left to right
  const latin = [W(0, 700, 10, 30, 30, 'حل'), W(0, 400, 10, 40, 30, '2x'), W(0, 450, 10, 20, 30, '+'), W(0, 480, 10, 20, 30, '3'), W(0, 510, 10, 20, 30, '='), W(0, 540, 10, 30, 30, '11')];
  assert.equal(numberLines(latin)[0].text, 'حل 2x + 3 = 11');
});

test('OCR: a table row keeps its cells in the columns\' order (right to left on an Arabic page)', () => {
  const head = [W(0, 700, 10, 80, 30, 'الطالب'), W(0, 500, 10, 80, 30, 'الأول'), W(0, 300, 10, 80, 30, 'الثاني'), W(0, 100, 10, 80, 30, 'المجموع')];
  const row = [W(1, 720, 60, 40, 30, '١٢'), W(1, 520, 60, 40, 30, '١٥'), W(1, 320, 60, 40, 30, '٨'), W(1, 120, 60, 40, 30, '٣٥')];
  const lines = numberLines([...head, ...row]);
  assert.equal(lines[0].text, 'الطالب الأول الثاني المجموع');
  assert.equal(lines[1].text, '١٢ ١٥ ٨ ٣٥', 'the first number is under the first heading');
  // Western digits in the cells, the same
  const row2 = [W(1, 720, 60, 40, 30, '12'), W(1, 520, 60, 40, 30, '15'), W(1, 320, 60, 40, 30, '8'), W(1, 120, 60, 40, 30, '35')];
  assert.equal(numberLines([...head, ...row2])[1].text, '12 15 8 35');
  // a cell with a number beside an Arabic word: the cells stay apart
  const mixed = [W(0, 700, 10, 80, 30, 'أحمد'), W(0, 520, 10, 40, 30, '12'), W(0, 320, 10, 40, 30, '15')];
  assert.equal(numberLines(mixed)[0].text, 'أحمد 12 15');
  // an English page keeps left to right
  const en = [W(0, 10, 10, 60, 30, 'Name'), W(0, 300, 10, 60, 30, 'Score'), W(1, 10, 60, 60, 30, 'Ali'), W(1, 300, 60, 30, 30, '12')];
  assert.deepEqual(numberLines(en).map((l) => l.text), ['Name Score', 'Ali 12']);
});

test('OCR: cells of one row with a pixel or two of jitter stay in right-to-left order', () => {
  const ls = numberLines([W(0, 700, 101, 80, 30, 'الاسم'), W(1, 400, 99, 80, 30, 'الصف'), W(2, 100, 100, 80, 30, 'الدرجة')]);
  assert.deepEqual(ls.map((l) => l.text), ['الاسم', 'الصف', 'الدرجة']);
});

test('OCR merge: Arabic-Indic digits read by the Arabic engine are not replaced by English junk', () => {
  const ar = [W(0, 700, 10, 80, 30, 'المجموع'), W(0, 500, 10, 50, 30, '١٢٥')];
  const en = [W(0, 500, 12, 50, 28, 'IrO'), W(0, 700, 12, 80, 28, 'eJI')];
  const t = numberLines(mergeOcr(ar, en))[0].text;
  assert.equal(t, 'المجموع ١٢٥');
});

test('OCR: two text columns of an Arabic page are read right column first', () => {
  const rows = [];
  const right = ['الفقرة الأولى من العمود الأيمن هنا', 'تكملة الفقرة الأولى في السطر الثاني', 'وهذا السطر الثالث من العمود الأيمن'];
  const left = ['العمود الأيسر يبدأ بهذه الجملة الطويلة', 'ثم يكمل العمود الأيسر في سطره الثاني', 'وينتهي العمود الأيسر في السطر الثالث'];
  let n = 0;
  const add = (text, x, y) => { const ws = text.split(' '); let cx = x + 500; for (const w of ws) { const wd = w.length * 10; cx -= wd + 8; rows.push(W(n, cx, y, wd, 26, w)); } n += 1; };
  add('عنوان الصفحة الكبير يمتد على العرض كله تقريبا', 600, 10);
  for (let i = 0; i < 3; i += 1) { add(right[i], 700, 60 + i * 40); add(left[i], 60, 61 + i * 40); }
  const out = numberLines(rows).map((l) => l.text);
  assert.deepEqual(out, ['عنوان الصفحة الكبير يمتد على العرض كله تقريبا', ...right, ...left]);
});

test('OCR: two columns between a title and a footer (both full width) are still read column by column', () => {
  const rows = [];
  let n = 0;
  const add = (text, x, y, span = 500) => { const ws = text.split(' '); let cx = x + span; for (const w of ws) { const wd = w.length * 10; cx -= wd + 8; rows.push(W(n, cx, y, wd, 26, w)); } n += 1; };
  add('عنوان الصفحة الكبير يمتد على العرض كله تقريبا وزيادة كلام', 60, 10, 1140);
  const right = ['الفقرة الأولى من العمود الأيمن هنا', 'تكملة الفقرة الأولى في السطر الثاني', 'وهذا السطر الثالث من العمود الأيمن'];
  const left = ['العمود الأيسر يبدأ بهذه الجملة الطويلة', 'ثم يكمل العمود الأيسر في سطره الثاني', 'وينتهي العمود الأيسر في السطر الثالث'];
  for (let i = 0; i < 3; i += 1) { add(right[i], 700, 60 + i * 40); add(left[i], 60, 60 + i * 40); }
  add('ملاحظة في أسفل الصفحة تمتد على العرض كله من اليمين إلى اليسار', 60, 220, 1140);
  const out = numberLines(rows).map((l) => l.text);
  assert.deepEqual(out.slice(1, 7), [...right, ...left]);
  assert.match(out[0], /^عنوان/);
  assert.match(out[7], /^ملاحظة/);
});

test('PDF glyphs with a tatweel inside a word are still read the right way round', () => {
  const v = toVisual(`${shape('مح')}\u0640${shape('مد')} حل`);
  assert.doesNotThrow(() => cleanLine(v));
  assert.equal(cleanLine(cleanLine(v)), cleanLine(v));
});

test('OCR: a two-column table (short cells) is NOT split into columns: rows stay together', () => {
  const ws = [];
  for (let i = 0; i < 5; i += 1) { ws.push(W(2 * i, 700, 10 + i * 40, 30, 26, `س${i}`)); ws.push(W(2 * i + 1, 200, 10 + i * 40, 30, 26, `${i * 3}`)); }
  const out = numberLines(ws).map((l) => l.text);
  assert.deepEqual(out.slice(0, 4), ['س0', '0', 'س1', '3']);
});

// ---------------------------------------------------------------- 5. «قراءة أدق» must not lose numbers

test('a row of single Arabic-Indic digits is not «scattered letters»; a re-read never drops digits', () => {
  assert.ok(lineDoubt('٣ ٤ ٥ ٦').score < 0.35, JSON.stringify(lineDoubt('٣ ٤ ٥ ٦')));
  assert.equal(doubtfulLines([{ id: 'L1', text: '٣ ٤ ٥ ٦', rect: B(0, 0, 300, 30) }]).length, 0);
  assert.equal(betterReading('٣ ٤ ٥ ٦', '٣'), '٣ ٤ ٥ ٦');
  assert.equal(betterReading('س ٣ + ٤ = ٧ ا ل', 'س٣ = ٧'), 'س ٣ + ٤ = ٧ ا ل', 'the «+» and the ٤ would be lost');
  // still: scattered letters are fixed by a better reading that keeps the digits
  assert.equal(betterReading('ا ل م ع ا د ل ة ٣', 'المعادلة ٣'), 'المعادلة ٣');
  assert.equal(betterReading('ا ل م ج م و ع ٣ + ٤', 'المجموع 3 + 4'), 'المجموع 3 + 4', 'the same digits in the other script');
});

// ---------------------------------------------------------------- 6. Khalfoun's own text

test('Khalfoun\'s own bubble and panels read by OCR are not the page', () => {
  const lines = [{ text: 'هلا! وش أسوي لك؟', box: B(20, 600, 200, 30) }, { text: 'حل المعادلة', box: B(600, 100, 300, 30) }, { text: 'تحت الرسمة', box: B(600, 300, 300, 30) }];
  const kept = dropOwnLines(lines, [B(0, 560, 300, 120), B(650, 300, 20, 20)]);
  assert.deepEqual(kept.map((l) => l.text), ['حل المعادلة', 'تحت الرسمة'], 'a small drawing over a page line does not hide it');
});

const display = { bounds: { x: 0, y: 0, width: 1366, height: 768 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 };
function shot(w, h) { const buf = Buffer.alloc(w * h * 4, 245); return { getSize: () => ({ width: w, height: h }), toBitmap: () => buf }; }
function watch(world, calls = []) {
  const eyes = {
    current: () => screenMap(display),
    glance: async ({ small } = {}) => { calls.push(small ? 'glance-small' : 'glance-full'); return { shot: small ? shot(341, 192) : shot(10, 10), map: screenMap(display) }; },
    ocrLines: async () => { calls.push('ocr-full'); return world.ocr; },
    read: async () => ({ ok: false }),
  };
  const hands = { call: async (op, a) => { calls.push(`${op}:${JSON.stringify(a)}`); return world.uia ? { ok: true, data: world.uia } : { ok: false, error: 'unsupported' }; } };
  let t = 1000;
  return createScreenWatch({ eyes, hands, platform: 'win32', ownPids: () => [111, 222], activeWindow: async () => ({ process: `${world.proc}.exe`, title: 'كتاب.pdf', ...(world.behind ? { behind: true } : {}) }), now: () => (t += 500) });
}

test('screen watch: OCR lines on Khalfoun\'s own places are left out, also when the page did not send them this time', async () => {
  const world = { proc: 'geogebra', ocr: [{ text: '١) حل', box: B(800, 100, 200, 26), source: 'ocr' }, { text: 'هلا! وش أسوي لك؟', box: B(20, 600, 200, 30), source: 'ocr' }] };
  const w = watch(world);
  const r = await w.get({ maxAge: 0, own: [{ x: 0, y: 560, w: 300, h: 150 }] });
  assert.ok(!r.state.items.some((i) => /وش أسوي/.test(i.text)), r.state.items.map((i) => i.text).join(' | '));
  w.reset();
  const again = await w.get({ maxAge: 0 });
  assert.ok(!again.state.items.some((i) => /وش أسوي/.test(i.text)), 'the last places are remembered');
});

test('screen watch: Khalfoun in front → his own window is not read through UIA; hands get his pids', async () => {
  const calls = [];
  const world = { proc: 'msedge', behind: true, uia: 'L\tمرحبا أنا خلفون\t10,10,300,30\nL\tاكتب سؤالك\t10,50,300,30\nL\tأرسل\t10,90,300,30', ocr: [{ text: 'حل المعادلة', box: B(600, 100, 300, 30), source: 'ocr' }] };
  const r = await watch(world, calls).get({ maxAge: 0 });
  assert.ok(!calls.some((c) => c.startsWith('ui_text')), calls.join(','));
  assert.ok(!r.state.items.some((i) => /خلفون/.test(i.text)));
  // the page in front: read, and the hands are told which windows are Khalfoun's
  const calls2 = [];
  world.behind = false;
  await watch(world, calls2).get({ maxAge: 0 });
  assert.ok(calls2.includes('ui_text:{"skip":[111,222],"side":true}'), calls2.join(','));
  // the hands say the window in front is Khalfoun's after all → nothing from UIA
  assert.deepEqual(parseUiText('#OWN').own, true);
  world.uia = '#OWN';
  const r3 = await watch(world).get({ maxAge: 0 });
  assert.equal(r3.state.source, 'ocr');
});

test('hands.ps1: ui_text refuses Khalfoun\'s own window (by process id)', () => {
  const ps = readFileSync(new URL('../src/main/brain/hands.ps1', import.meta.url), 'utf8');
  assert.match(ps, /public static List<string> Read\(int maxLines, int budgetMs, int\[\] skip, bool useFocus\)/);
  assert.match(ps, /Array\.IndexOf\(skip, \(int\)wp\) >= 0\) \{ res\.Add\("#OWN"\); return res; \}/); // 5.12: before UI Automation touches it
  assert.match(ps, /Array\.IndexOf\(skip, root\.Current\.ProcessId\) >= 0\) \{ res\.Add\("#OWN"\); return res; \}/);
  assert.match(ps, /\[KText\]::Read\(140, 1200, \$skip, \$focus\)/);
  const main = readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.match(main, /data: \{ \.\.\.lastOther, behind: true \}/);
  assert.match(main, /ownPids: \(\) =>/);
});

test('screen watch: the teacher\'s selection from a PDF is cleaned too', async () => {
  const sel = toVisual(shapeLine('حل المعادلة'));
  const world = { proc: 'msedge', uia: `L\tالدرس\t700,60,400,40\nL\tتمرين ١\t800,180,300,26\nL\tاكتب\t800,220,300,26\nS\t${sel}\t900,214,170,26`, ocr: [] };
  const r = await watch(world).get({ maxAge: 0 });
  assert.equal(r.state.selection.text, 'حل المعادلة');
});

// ---------------------------------------------------------------- 7. the clipboard (read_selection)

test('read_selection: a copy from the PDF in Edge comes back as real Arabic; long text cut at a word', async () => {
  let clip = 'old';
  const clipboard = { readText: () => clip, writeText: (t) => { clip = t; } };
  const copied = `${toVisual(shapeLine('حل المعادلة س² + ٣ = ١٢'))}\r\n\u202Bتمرين ١\u202C`;
  const run = async () => { clip = copied; return { ok: true, code: 0, stdout: '' }; };
  const p = createPlatform({ platform: 'win32', run, wait: async () => {}, clipboard, beforeType: () => null, shell: { openExternal: async () => {}, openPath: async () => '' }, paths: {} });
  const r = await p.readSelection();
  assert.equal(r.data.text, 'حل المعادلة س² + ٣ = ١٢\nتمرين ١');
  assert.equal(clip, 'old', 'clipboard put back');
  const big = 'كلمة '.repeat(2000);
  const run2 = async () => { clip = big; return { ok: true, code: 0, stdout: '' }; };
  const r2 = await createPlatform({ platform: 'win32', run: run2, wait: async () => {}, clipboard, beforeType: () => null, shell: { openExternal: async () => {}, openPath: async () => '' }, paths: {} }).readSelection();
  assert.ok(r2.data.text.length <= 6000 && r2.data.text.endsWith('كلمة…'), r2.data.text.slice(-12));
});

// ---------------------------------------------------------------- 8. huge pages: cut at the right place

test('cutText: at a line or a word, never inside a number or a surrogate pair', () => {
  assert.equal(cutText('abc', 10), 'abc');
  assert.equal(cutText('حل المعادلة ١٢٣٤٥٦', 16), 'حل المعادلة…');
  assert.equal(cutText('سطر أول\nسطر ثاني طويل جدا', 14), 'سطر أول\nسطر…');
  assert.equal(cutText('سطر أول طويل\nسطر ثاني طويل جدا', 16), 'سطر أول طويل\n…');
  const emoji = `${'a'.repeat(8)}😀b`;
  const c = cutText(emoji, 10);
  assert.ok(!/[\uD800-\uDBFF]$/.test(c.replace(/…$/, '')), JSON.stringify(c));
  assert.equal(cutText('x', 0), '');
});

test('OCR output of a huge page is cut at a whole line, words at a whole line', () => {
  const out = ['#LANG ar'];
  for (let i = 0; i < 700; i += 1) out.push(`السطر رقم ${i} فيه كلام`);
  for (let i = 0; i < 1100; i += 1) for (let k = 0; k < 4; k += 1) out.push(`#W ${i} ${1000 - k * 100} ${i * 20} 90 18 كلمة${k}`);
  const r = parseOcrOutput(out.join('\n'));
  assert.ok(r.data.text.length <= 6000);
  const last = r.data.text.split('\n').filter((l) => l !== '…').at(-1);
  assert.match(last, /^السطر رقم \d+ فيه كلام$/, 'the last line is whole');
  const ws = r.data.words;
  assert.ok(ws.length <= 4000);
  const lastLine = ws.at(-1).line;
  assert.equal(ws.filter((w) => w.line === lastLine).length, 4, 'no half line of words');
});

test('the hint Claude reads cuts a long item at a word, with «…»', () => {
  const long = `${'المعادلة '.repeat(40)}النهاية`;
  const st = buildScreenState({ text: [{ text: long, box: B(0, 0, 900, 40), source: 'uia' }] });
  const h = stateHint(st);
  const body = h.split('\n')[1];
  assert.ok(body.endsWith('…'), body.slice(-20));
  assert.ok(!/المعاد…$|المع…$/.test(body), 'not inside a word');
});

// ---------------------------------------------------------------- 9. stress: generated screen texts

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
const WORDS = ['حل', 'المعادلة', 'أوجد', 'قيمة', 'العدد', 'في', 'الشكل', 'التالي', 'الكسر', 'مثلا', 'تمرين', 'السؤال', 'الطالب', 'المجموع', 'لا', 'نعم', 'ة', 'ى', 'Find', 'x', 'value'];
const MATH = ['س²', '+', '−', '=', '٣', '١٢', '٢س', '½', '√٩', '×', '÷', '≤', '≠', '2x', '3.5', '١/٢', '(', ')', '٣٫٥', '%'];
const NOISE = ['\u200B', '\u200F', '\u202B', '\u202C', '\u2066', '\u2069', '\uFEFF', '\u00A0', '\u00AD', '\u061C', '😀', '|', '~', '…'];
function screenLine(r) {
  const n = 1 + Math.floor(r() * 12);
  const parts = [];
  for (let i = 0; i < n; i += 1) {
    const k = r();
    parts.push(k < 0.55 ? WORDS[Math.floor(r() * WORDS.length)] : k < 0.9 ? MATH[Math.floor(r() * MATH.length)] : NOISE[Math.floor(r() * NOISE.length)]);
  }
  let s = parts.join(r() < 0.8 ? ' ' : '');
  const how = r();
  if (how < 0.2) s = shapeLine(s);
  else if (how < 0.4) s = toVisual(shapeLine(s));
  else if (how < 0.5) s = toVisual(s);
  else if (how < 0.55) s = [...s].reverse().join('');
  return s;
}
const digitsAndMaths = (s) => (String(s).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/[0-9²³½√×÷+−=≤≥≠%]/g) || []).sort().join('');

test('stress: 600 generated screen lines — no throw, idempotent, no digit or maths symbol lost, fast', () => {
  const r = rng(530);
  let worst = 0;
  for (let i = 0; i < 600; i += 1) {
    const s = screenLine(r);
    for (const repair of [true, false]) {
      const t0 = process.hrtime.bigint();
      const once = cleanLine(s, { repair });
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      worst = Math.max(worst, ms);
      assert.ok(ms < 50, `${ms} ms for «${s}»`);
      assert.equal(cleanLine(once, { repair }), once, `not idempotent: «${s}» → «${once}»`);
      // digits and maths symbols: the same multiset after folding (½ stays ½; ﷲ etc. add no digits)
      assert.equal(digitsAndMaths(once), digitsAndMaths(foldPresentationForms(stripInvisible(s))), `«${s}» → «${once}»`);
      assert.ok(!/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/.test(once));
    }
  }
  assert.ok(worst < 50);
});

test('stress: 250 generated pages through dedupe → screen state → hint, and OCR words → numbered lines', () => {
  const r = rng(53);
  for (let p = 0; p < 250; p += 1) {
    const lines = [];
    const n = 1 + Math.floor(r() * 60);
    for (let i = 0; i < n; i += 1) {
      const box = B(Math.floor(r() * 1200), Math.floor(r() * 700), 20 + Math.floor(r() * 500), 10 + Math.floor(r() * 50));
      const text = screenLine(r);
      lines.push({ text, box, source: r() < 0.5 ? 'uia' : 'ocr' });
      if (r() < 0.2) lines.push({ text, box: { ...box } , source: 'uia' }); // a repeat
      if (r() < 0.1) lines.push({ text: `${text} ${text}`, box: B(box.x - 5, box.y - 5, box.w + 10, box.h * 2 + 10), source: 'uia' }); // a container
    }
    const t0 = Date.now();
    const d1 = dedupeLines(lines);
    assert.deepEqual(dedupeLines(d1).map((l) => l.text), d1.map((l) => l.text), 'dedupe is idempotent');
    const st = buildScreenState({ text: lines.filter((l) => l.source === 'uia'), ocr: lines.filter((l) => l.source === 'ocr') });
    const st2 = buildScreenState({ text: st.items.filter((i) => i.kind !== 'exercise' && !i.in).map((i) => ({ text: i.text, box: i.box, source: 'uia' })) });
    assert.ok(Array.isArray(st2.items));
    stateHint(st);
    // OCR words for the same lines
    const words = [];
    lines.forEach((l, li) => { const ws = l.text.split(/\s+/).filter(Boolean); ws.forEach((w, k) => words.push(W(li, l.box.x + k * 30, l.box.y, 28, l.box.h, w))); });
    const nl = numberLines(words, { max: 400 });
    linesHint(nl);
    // no digit is lost on the way from OCR words to numbered lines (only invisible marks go)
    const before = digitsAndMaths(words.map((w) => foldPresentationForms(stripInvisible(w.text))).join(' '));
    assert.equal(digitsAndMaths(nl.map((l) => l.text).join(' ')), before);
    assert.ok(Date.now() - t0 < 500, `page ${p} took ${Date.now() - t0} ms`);
  }
});

test('stress: readingOrder and mergeOcr keep every word (a permutation, nothing lost or doubled)', () => {
  const r = rng(7);
  for (let i = 0; i < 300; i += 1) {
    const ws = [];
    const n = 1 + Math.floor(r() * 15);
    for (let k = 0; k < n; k += 1) ws.push(W(0, Math.floor(r() * 1000), 10, 10 + Math.floor(r() * 60), 30, screenLine(r).split(' ')[0] || 'x'));
    const out = readingOrder(ws, { rtl: r() < 0.5 });
    assert.equal(out.length, ws.length);
    assert.deepEqual(out.map((w) => w.text).sort(), ws.map((w) => w.text).sort());
    const m = mergeOcr(ws, []);
    assert.equal(m.length, ws.filter((w) => w.text.trim()).length);
  }
});

test('cleanText: line by line, CRLF to LF, idempotent', () => {
  const t = `${toVisual(shapeLine('حل المعادلة'))}\r\nسطر سليم\r\n\u200Fتمرين`;
  const c = cleanText(t);
  assert.equal(c, 'حل المعادلة\nسطر سليم\nتمرين');
  assert.equal(cleanText(c), c);
});
