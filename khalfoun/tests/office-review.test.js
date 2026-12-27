// The review of 5.12, the files he makes: Word pages in Arabic, blanks and headings of a worksheet or a table.
import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { cleanPlan } from '../src/core/office-plan.js';
import { buildDocx } from '../src/main/office/docx.js';
import { asNumber } from '../src/main/office/xlsx.js';
import { fillText } from '../src/core/doc-template.js';
import { readFileSync } from 'node:fs';

const part = async (plan, name) => (await JSZip.loadAsync(await buildDocx(plan))).file(`word/${name}.xml`).async('string');

test('BOOKS-7: in a right-to-left paragraph «right» is the end of the line (the left side): nothing in his Word files says it', async () => {
  const plans = [
    cleanPlan('worksheet', { title: 'ورقة عمل', questions: [{ q: 'ما نصف ٨؟', choices: ['٢', '٤'], answer: '٤' }, { q: 'اكتب كسراً', lines: 2, answer: '١/٢' }, { q: 'اختر', choices: ['جواب طويل جداً من كلمات كثيرة', 'ب'], answer: 'ب' }] }),
    { kind: 'text', title: 'خطة', blocks: [{ type: 'heading', text: 'الأهداف' }, { type: 'bullets', items: ['أ', 'ب'] }, { type: 'numbered', items: ['١', '٢'] }, { type: 'paragraph', text: 'نص' }] },
    cleanPlan('table', { title: 'ج', columns: ['أ'], rows: [['١']] })];
  for (const plan of plans) {
    const xml = await part(plan, 'document'); const num = await part(plan, 'numbering');
    assert.match(xml, /<w:bidi\/>/);
    assert.doesNotMatch(xml, /<w:jc w:val="(?:right|end)"\/>/); assert.doesNotMatch(xml, /<w:ind [^>]*w:(?:right|end)=/);
    assert.doesNotMatch(num, /<w:(?:lvlJc|jc) w:val="(?:right|end)"\/>/); assert.doesNotMatch(num, /<w:ind [^>]*w:(?:right|end)=/);
  }
  assert.match(await part(plans[0], 'document'), /<w:jc w:val="center"\/>/); // the title stays in the middle
});

test('BOOKS-8: the blank of a question, a power and an empty first heading stay', async () => {
  const w = cleanPlan('worksheet', { title: '**ورقة عمل**', questions: [{ q: 'أكمل الفراغ: ٥ + ____ = ٩', answer: '٤' }, { q: 'اكتب 2**3 على شكل ضرب، و`س` = __', answer: '٨' }, { q: 'ما **ناتج** ٣ × ٤؟ و__مهم__ جداً ____', answer: '١٢' }] });
  const q = w.blocks.find((b) => b.type === 'questions').items.map((x) => x.q);
  assert.deepEqual(q, ['أكمل الفراغ: ٥ + ____ = ٩', 'اكتب 2**3 على شكل ضرب، وس = __', 'ما ناتج ٣ × ٤؟ ومهم جداً ____']);
  assert.equal(w.title, 'ورقة عمل');
  const t = cleanPlan('table', { title: 'جدول', columns: ['', 'الأحد', 'الاثنين', 'الثلاثاء'], rows: [['الحصة ١', 'سابع أ', 'تاسع ب', 'سابع ج']] });
  assert.deepEqual([t.columns, t.rows], [['', 'الأحد', 'الاثنين', 'الثلاثاء'], [['الحصة ١', 'سابع أ', 'تاسع ب', 'سابع ج']]]);
  assert.equal(cleanPlan('table', { title: 'ج', columns: ['', ''], rows: [['١']] }), null);
});

test('BOOKS-17: a phone or a school number keeps its zeros in Excel, and the date blank of the school form is filled whole', () => {
  for (const v of ['0096891234567', '00123456', '٠٠١٢', '968912345678']) assert.equal(asNumber(v), null, v);
  for (const [v, n] of [['12', 12], ['٣٫٥', 3.5], ['0', 0], ['0.5', 0.5], ['-4', -4], ['٩٩٩٩٩٩', 999999]]) assert.equal(asNumber(v), n, v);
  assert.equal(fillText('اليوم والتاريخ : ...../..../........', { 'اليوم والتاريخ': '٢٥/١٢/٢٠٢٦' }), 'اليوم والتاريخ : ٢٥/١٢/٢٠٢٦');
  assert.equal(fillText('الاسم: ....... / الصف: ........', { الصف: 'السابع' }), 'الاسم: ....... / الصف: السابع');
});

test('BOOKS-17: a book with a password or a damaged one is said in Arabic', () => {
  const panel = readFileSync(new URL('../src/renderer/memory-panel.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const f = new Function('e', `${/const PDF_ERR = [\s\S]*?;\n/.exec(panel)[0]} return PDF_ERR(e);`);
  assert.match(f('No password given'), /كلمة سر/); assert.match(f('Invalid PDF structure.'), /خربان/); assert.equal(f('no_text'), null);
});
