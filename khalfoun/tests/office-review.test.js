// The review of 5.12, the files he makes: Word pages in Arabic, blanks and headings of a worksheet or a table.
import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { cleanPlan } from '../src/core/office-plan.js';
import { buildDocx } from '../src/main/office/docx.js';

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
