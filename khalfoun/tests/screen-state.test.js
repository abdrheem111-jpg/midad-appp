// 3.20 the screen state: items with ids and kinds from the cheapest readers, Arabic maths glyphs
// kept, students' names redacted, exercises grouped, and only the changed parts read again.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exerciseNumber, pageMathScript, keepArabicGlyphs, mixedGlyphs, redactNames, restoreNames,
  buildScreenState, itemById, itemsAt, itemLabel, stateHint, lumaGrid, changedRegions, changedShare,
  readPlan, patchLines, uiaItem, withOverlay,
} from '../src/core/screen-state.js';
import { TEXTBOOK_OCR, TEXTBOOK_FIGURE, SLIDE_TEXT } from './fixtures/screen-pages.js';

test('exercise numbers: «١)», «(3)», «س٢:», «تمرين ٤», «السؤال الثالث»; letters and plain lines are not', () => {
  assert.equal(exerciseNumber('١) حل المعادلة'), 1);
  assert.equal(exerciseNumber('(3) Find x'), 3);
  assert.equal(exerciseNumber('١٢- أكمل'), 12);
  assert.equal(exerciseNumber('س٢: أوجد'), 2);
  assert.equal(exerciseNumber('تمرين ٤'), 4);
  assert.equal(exerciseNumber('السؤال الثالث: اختر'), 3);
  assert.equal(exerciseNumber('أ) ٣ + ٤'), null);
  assert.equal(exerciseNumber('الكسور المتكافئة'), null);
  assert.equal(exerciseNumber('٢س + ٣ = ١١'), null, 'an equation that starts with a digit is not a number line');
});

test('Arabic maths glyphs: the page writes ٢س, so OCR\'s «2x + 3 = 11» is kept as «٢س + ٣ = ١١»', () => {
  assert.equal(pageMathScript(TEXTBOOK_OCR.map((l) => l.text)), 'ar');
  assert.equal(pageMathScript(['Solve 2x + 3 = 11', 'Page 4']), 'latin');
  assert.equal(keepArabicGlyphs('2x + 3 = 11'), '٢س + ٣ = ١١');
  assert.equal(keepArabicGlyphs('y = 2.5x'), 'ص = ٢٫٥س');
  assert.equal(mixedGlyphs('٢x + 3 = ١١'), true);
  assert.equal(mixedGlyphs('٢س + ٣ = ١١'), false);
  assert.equal(mixedGlyphs('2x + 3 = 11'), false);
});

test('students\' names become «طالب N» before the screen text leaves the PC (spelling variants too), and come back locally', () => {
  const students = ['محمد علي', 'محمد', 'فاطمة'];
  const r = redactNames('درجات: محمد علي ٩، محمد ٧، فاطمه ١٠، والمحمدية مدرسة', students);
  assert.equal(r.text, 'درجات: طالب 1 ٩، طالب 2 ٧، طالب 3 ١٠، والمحمدية مدرسة');
  assert.equal(r.hits, 3);
  assert.equal(restoreNames('أحسنت يا طالب ٣', students), 'أحسنت يا فاطمة');
  assert.equal(restoreNames('طالب 9', students), 'طالب 9');
});

test('a textbook page read by OCR: title, exercises grouped with their lines, the equation kept in Arabic, the figure tied to its exercise', () => {
  const s = buildScreenState({ app: 'msedge', window: 'كتاب الرياضيات.pdf', ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] });
  assert.equal(s.source, 'ocr');
  assert.equal(s.script, 'ar');
  const ids = s.items.map((i) => i.id);
  assert.ok(ids.includes('t1') && ids.includes('q1') && ids.includes('q2') && ids.includes('q3'), ids.join(','));
  const q1 = itemById(s, 'Q1');
  assert.equal(q1.kind, 'exercise');
  assert.equal(q1.n, 1);
  assert.match(q1.text, /٢س \+ ٣ = ١١/);
  assert.ok(q1.glyphs.from.includes('2x + 3 = 11'), 'the OCR original is kept beside');
  const eq = s.items.find((i) => i.kind === 'equation' && i.in === 'q1');
  assert.equal(eq.text, '٢س + ٣ = ١١');
  assert.ok(q1.box.y <= 180 && q1.box.y + q1.box.h >= 240, 'the exercise box covers its lines');
  const q3 = itemById(s, 'q3');
  assert.equal(q3.figure, 'f1');
  assert.equal(itemLabel(q3), 'السؤال ٣');
  assert.match(s.key, /1,2,3/);
  // reading order: the title first, the exercises top to bottom
  assert.ok(ids.indexOf('t1') < ids.indexOf('q1') && ids.indexOf('q1') < ids.indexOf('q2') && ids.indexOf('q2') < ids.indexOf('q3'));
});

test('a slide from PowerPoint itself: exact text, the title, the equation; OCR over the same place is dropped', () => {
  const s = buildScreenState({ app: 'powerpnt', slide: { index: 4, count: 12 }, text: SLIDE_TEXT, ocr: [{ text: 'الكسور المتكافئه', box: { x: 302, y: 122, w: 750, h: 66 } }, { text: 'Khalfoun 2026', box: { x: 40, y: 700, w: 160, h: 20 } }] });
  assert.equal(s.source, 'ppt');
  assert.equal(itemById(s, 't1').text, 'الكسور المتكافئة');
  assert.ok(s.items.some((i) => i.kind === 'equation' && i.text === '١/٢ = ٢/٤ = ٤/٨'));
  assert.equal(s.items.filter((i) => /الكسور/.test(i.text)).length, 1, 'OCR of the same title is not kept twice');
  assert.ok(s.items.some((i) => i.text === 'Khalfoun 2026' && i.source === 'ocr'), 'OCR still fills what PowerPoint did not give');
  assert.match(s.key, /slide 4/);
});

test('UI Automation elements: buttons become items; edits and documents do not', () => {
  assert.deepEqual(uiaItem({ id: 3, type: 'Button', name: 'حفظ', rect: '10,20,80,30' }), { kind: 'button', text: 'حفظ', box: { x: 10, y: 20, w: 80, h: 30 }, source: 'uia', uia: 3 });
  assert.equal(uiaItem({ type: 'Document', name: 'x', rect: '0,0,10,10' }), null);
  const s = buildScreenState({ text: [{ text: 'نص', box: { x: 0, y: 100, w: 200, h: 30 }, source: 'uia' }], uia: [{ type: 'Button', name: 'التالي', rect: '500,700,90,30' }] });
  assert.equal(itemById(s, 'b1').text, 'التالي');
});

test('the hint for Claude: ids, kinds, boxes, names redacted, a warning on mixed maths glyphs', () => {
  const s = buildScreenState({ ocr: [...TEXTBOOK_OCR, { text: '٤) قارن بين حل محمد و 2x = ٨', box: { x: 700, y: 480, w: 480, h: 26 } }] });
  const h = stateHint(s, { students: ['محمد'] });
  assert.match(h, /^مصدر النص: قراءة الصورة \(OCR\)/);
  assert.match(h, /q1 \[سؤال 1\] \(\d+,\d+ \d+×\d+\)/);
  assert.match(h, /طالب 1/);
  assert.doesNotMatch(h, /محمد/);
  assert.match(h, /q4 .*⚠/);
});

test('items at a point (smallest first) and the overlay boxes', () => {
  const s = withOverlay(buildScreenState({ ocr: TEXTBOOK_OCR }), (b) => ({ x: b.x / 2, y: b.y / 2, w: b.w / 2, h: b.h / 2 }));
  const at = itemsAt(s, 1050, 225);
  assert.equal(at[0].kind, 'equation');
  assert.equal(at[1].id, 'q1');
  assert.equal(itemsAt(s, 525, 112, { field: 'ob' })[0].kind, 'equation');
});

test('cheap image diff: only the changed part is found, Khalfoun\'s own body is ignored', () => {
  const W = 480; const H = 270;
  const a = Buffer.alloc(W * H * 4, 250);
  const b = Buffer.from(a);
  const paint = (buf, x0, y0, w, h) => { for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) { const i = (y * W + x) * 4; buf[i] = buf[i + 1] = buf[i + 2] = 20; } };
  paint(b, 300, 40, 120, 40); // a new line of text
  paint(b, 20, 200, 60, 60); // Khalfoun walked here
  const ga = lumaGrid(a, W, H); const gb = lumaGrid(b, W, H);
  const r = changedRegions(ga, gb, { width: W, height: H, ignore: [{ x: 10, y: 190, w: 90, h: 80 }] });
  assert.equal(r.length, 1);
  assert.ok(r[0].x <= 300 && r[0].x + r[0].w >= 420 && r[0].y <= 40 && r[0].y + r[0].h >= 80, JSON.stringify(r[0]));
  assert.ok(changedShare(r, W, H) < 0.1);
  assert.deepEqual(changedRegions(ga, ga, { width: W, height: H }), []);
});

test('reading plan, cheapest first: PowerPoint → its own text; a browser → UIA text then OCR of the change only', () => {
  assert.deepEqual(readPlan({ process: 'POWERPNT.EXE', windowChanged: true }), ['ppt']);
  assert.deepEqual(readPlan({ process: 'msedge', windowChanged: true }), ['uia_text', 'ocr_full']);
  assert.deepEqual(readPlan({ process: 'msedge', hasPrev: true, regions: [{ x: 0, y: 0, w: 10, h: 10 }], share: 0.02 }), ['uia_text', 'ocr_regions']);
  assert.deepEqual(readPlan({ process: 'geogebra', hasPrev: true, regions: [] }), []);
  assert.deepEqual(readPlan({ process: 'geogebra', hasPrev: true, regions: [{}], share: 0.7 }), ['ocr_full']);
  const kept = patchLines([{ text: 'a', box: { x: 0, y: 0, w: 50, h: 20 } }, { text: 'old', box: { x: 0, y: 100, w: 50, h: 20 } }], [{ text: 'new', box: { x: 0, y: 100, w: 60, h: 20 } }], [{ x: 0, y: 90, w: 100, h: 40 }]);
  assert.deepEqual(kept.map((l) => l.text), ['a', 'new']);
});
