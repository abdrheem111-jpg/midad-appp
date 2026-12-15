import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { paragraphs, findFields, fillText, fillXml } from '../src/core/doc-template.js';
import { templateFields, fillTemplate } from '../src/main/office/template-fill.js';
import { parentMessages, unitPlan, levelPrintout, afterLesson, RoutineBook, describeScene, DYSCALCULIA_LINE } from '../src/core/colleague.js';
import { SchoolCalendar } from '../src/core/school-calendar.js';
import { ClassBook } from '../src/core/class-book.js';
import { buildScene } from '../src/core/live-scenes.js';
import { buildDocx } from '../src/main/office/docx.js';
import { khalfounTools } from '../src/main/brain/tools.js';

const run = (t) => `<w:r><w:rPr><w:b/></w:rPr><w:t>${t}</w:t></w:r>`;
const para = (...runs) => `<w:p><w:pPr><w:jc w:val="right"/></w:pPr>${runs.map(run).join('')}</w:p>`;
// Word splits runs anywhere: «{{الصف}}» arrives in three pieces, «المادة: ....» in two
const BODY = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${para('خطة درس يومية')}${para('{{ال', 'صف', '}}')}${para('المادة: ', '..........')}${para('الهدف: {{الهدف}} &amp; التقويم')}${para('ملاحظة عادية: بدون خانة')}</w:body></w:document>`;

async function docx(body = BODY, header = '') {
  const z = new JSZip();
  z.file('[Content_Types].xml', '<Types/>');
  z.file('word/document.xml', body);
  if (header) z.file('word/header1.xml', header);
  return z.generateAsync({ type: 'uint8array' });
}

test('3.40: the school form\'s fields are found even when Word split them into pieces', () => {
  const ps = paragraphs(BODY);
  assert.equal(ps.length, 5);
  assert.equal(ps[1].text, '{{الصف}}');
  assert.equal(ps[3].text, 'الهدف: {{الهدف}} & التقويم', 'XML entities read as text');
  assert.deepEqual(findFields(ps.map((p) => p.text)), [{ key: 'الصف', kind: 'brace' }, { key: 'المادة', kind: 'blank' }, { key: 'الهدف', kind: 'brace' }]);
  assert.equal(fillText('المادة: ______ الصف: ……', { المادة: 'رياضيات' }), 'المادة: رياضيات الصف: ……');
  assert.equal(fillText('{{ مجهول }}', {}), '{{ مجهول }}', 'an unknown field stays');
});

test('3.40: filling keeps the first run\'s look, escapes the text, and leaves other paragraphs byte for byte', () => {
  const r = fillXml(BODY, { الصف: 'العاشر ٢', المادة: 'رياضيات <جبر>', الهدف: 'حل معادلة' });
  assert.deepEqual(r.filled.sort(), ['الصف', 'المادة', 'الهدف'].sort());
  assert.match(r.xml, /<w:t xml:space="preserve">العاشر ٢<\/w:t>/);
  assert.match(r.xml, /المادة: رياضيات &lt;جبر&gt;/);
  assert.match(r.xml, /الهدف: حل معادلة &amp; التقويم/);
  assert.ok(r.xml.includes(para('خطة درس يومية')), 'a paragraph with no field is not touched');
  assert.ok(r.xml.includes(para('ملاحظة عادية: بدون خانة')));
  assert.equal((r.xml.match(/<w:b\/>/g) || []).length, (BODY.match(/<w:b\/>/g) || []).length, 'run formatting kept');
  assert.equal(fillXml(BODY, {}).xml, BODY);
});

test('3.40: a .docx is filled as a copy, headers too, and says which fields are left', async () => {
  const bytes = await docx(BODY, `<w:hdr xmlns:w="x">${para('المدرسة: {{المدرسة}}')}</w:hdr>`);
  const fields = await templateFields(bytes);
  assert.deepEqual(fields.map((f) => f.key), ['الصف', 'المادة', 'الهدف', 'المدرسة']);
  const r = await fillTemplate(bytes, { الصف: 'العاشر', المدرسة: 'مدرسة نزوى' });
  assert.deepEqual(r.filled.sort(), ['الصف', 'المدرسة'].sort());
  assert.deepEqual(r.missing, ['المادة', 'الهدف']);
  const z = await JSZip.loadAsync(r.bytes);
  assert.match(await z.file('word/header1.xml').async('string'), /مدرسة نزوى/);
  assert.match(await z.file('word/document.xml').async('string'), /العاشر/);
  const z0 = await JSZip.loadAsync(bytes);
  assert.match(await z0.file('word/document.xml').async('string'), /\{\{ال/, 'the school\'s own file is not changed');
  await assert.rejects(templateFields(await (new JSZip().file('a.txt', 'x').generateAsync({ type: 'uint8array' }))));
});

test('3.40: parent messages: one text with [الاسم], the names put in on this PC, nothing else let through', () => {
  const r = parentMessages('السلام عليكم، [الاسم] شارك اليوم زين في درس الكسور. شكراً لمتابعتكم.', ['سالم', 'مريم', 'سالم']);
  assert.ok(r.ok);
  assert.deepEqual(r.messages.map((m) => m.name), ['سالم', 'مريم']);
  assert.match(r.messages[1].text, /^السلام عليكم، مريم شارك/);
  assert.ok(parentMessages('{الاسم} ممتاز', ['أحمد']).ok);
  assert.equal(parentMessages('الطالب ممتاز', ['أحمد']).why, 'no_name_mark');
  assert.equal(parentMessages('[الاسم] زوروا https://x.com', ['أحمد']).why, 'link');
  assert.equal(parentMessages('[الاسم] اتصلوا ٩٩١٢٣٤٥٦', ['أحمد']).why, 'phone');
  assert.equal(parentMessages('[الاسم] وأحمد ممتازين', ['أحمد', 'سالم']).why, 'real_name');
  assert.equal(parentMessages('[الاسم] ممتاز', []).why, 'no_students');
  // twice in a row: the check is not fooled by a regex left mid-way
  assert.ok(parentMessages('[الاسم] ممتاز', ['أحمد']).ok);
  assert.ok(parentMessages('[الاسم] ممتاز', ['أحمد']).ok);
});

test('3.40: the unit plan goes week by week from Sunday and skips a break the teacher entered', () => {
  const cal = new SchoolCalendar();
  cal.set('break', 'إجازة', '٢٠/١٢/٢٠٢٦', '٣١/١٢/٢٠٢٦');
  const lessons = ['الكسور', 'جمع الكسور', 'طرح الكسور', 'ضرب الكسور', 'قسمة الكسور'];
  const weeks = unitPlan(lessons, { start: new Date(2026, 11, 16), perWeek: 2, cal });
  assert.equal(weeks[0].from.getDay(), 0, 'a week starts on Sunday');
  assert.equal(weeks[0].from.getDate(), 13);
  assert.deepEqual(weeks.map((w) => w.lessons.length), [2, 2, 1]);
  assert.equal(weeks[1].from.getMonth(), 0, 'the two break weeks are skipped');
  assert.equal(weeks[1].from.getDate(), 3);
  assert.deepEqual(weeks.flatMap((w) => w.lessons), lessons);
  assert.equal(unitPlan(lessons, { start: new Date(2026, 11, 16), perWeek: 5 }).length, 1, 'no calendar: every week counts');
});

test('3.40: printouts at three levels: one page each, answers worked out on a last page', async () => {
  const p = levelPrintout('fractions', { count: 4, seed: 7 }) || levelPrintout('percent', { count: 4, seed: 7 });
  assert.ok(p);
  assert.deepEqual(p.blocks.filter((b) => b.type === 'heading').map((b) => b.text), ['المستوى سهل', 'المستوى متوسط', 'المستوى متقدم', 'الأجوبة (للمعلم)']);
  assert.equal(p.blocks.filter((b) => b.type === 'pagebreak').length, 3);
  assert.equal(p.answers.easy.length, 4);
  assert.ok(p.answers.hard.every((a) => a.answer !== undefined && a.answer !== ''));
  assert.equal(levelPrintout('no-such-kind'), null);
  const bytes = await buildDocx({ kind: 'document', title: p.title, blocks: p.blocks });
  assert.ok(bytes.length > 1000, 'the Word builder takes the page breaks');
});

test('3.40: the after-lesson summary is for the teacher and says only what was recorded', () => {
  let now = 1e12;
  const book = new ClassBook({}, () => now);
  book.understood('عاشر ٢', '٧ من ١٠');
  book.notGot('عاشر ٢', 'الكسور');
  book.notGot('عاشر ٢', 'الكسور');
  book.impact('عاشر ٢', 'الكسور', 'before', '٤٠٪');
  book.impact('عاشر ٢', 'الكسور', 'after', '٧٠٪');
  const t = afterLesson({ cls: 'عاشر ٢', entry: book.classes['عاشر ٢'], did: [{ ok: true }, { ok: false }], due: ['الكسور'], notes: ['السؤال الثالث صعب'] });
  assert.match(t, /لك بس/);
  assert.match(t, /الفهم: تقريباً 70٪/);
  assert.match(t, /الكسور \(2 مرات\)/);
  assert.match(t, /من 40٪ إلى 70٪/);
  assert.match(t, /سويت على الجهاز 1 شي، و1 ما زبطت/);
  assert.match(t, /السؤال الثالث صعب/);
  assert.match(afterLesson({}), /ما عندي شي مسجل/);
});

test('3.40: «علّمني مرة»: a finished plan of steps kept under his name and found again by part of it', () => {
  const b = new RoutineBook();
  const steps = [{ tool: 'open_app', args: { name: 'word' } }, { tool: 'type_text', args: { text: 'العنوان' } }];
  assert.ok(b.save('فتح ورقة الحضور', steps).ok);
  assert.equal(b.save('', steps).why, 'name');
  assert.equal(b.save('x', []).why, 'steps');
  assert.equal(b.save('x', [{ tool: 'do_steps' }]).why, 'tool:do_steps', 'no plan inside a plan');
  assert.equal(b.save('x', [{ tool: 'nope' }], (n) => n !== 'nope').why, 'tool:nope');
  assert.equal(b.get('ورقة الحضور').steps.length, 2);
  assert.equal(b.get('فتح ورقه الحضور').name, 'فتح ورقة الحضور', 'ة and ه are one');
  b.used('فتح ورقة الحضور');
  const back = new RoutineBook(JSON.parse(JSON.stringify(b)));
  assert.equal(back.get('فتح ورقة الحضور').used, 1);
  assert.deepEqual(back.list(), ['فتح ورقة الحضور (2 خطوات)']);
  assert.ok(back.drop('ورقة الحضور'));
  assert.equal(back.get('فتح ورقة الحضور'), null);
});

test('3.40: the tools: a routine runs its steps; parent messages never return the names; scenes told in words', async () => {
  const ran = []; const docs = []; const ui = [];
  const ctx = {
    run: async (a) => { ran.push(a.type); return { ok: true }; },
    look: async () => ({}), find: async () => ({}), sleep: async () => {},
    screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) },
    ui: async (k, p) => { ui.push([k, p]); return { ok: true }; },
    classes: { book: new ClassBook(), cal: new SchoolCalendar(), current: () => 'عاشر ٢', names: () => ['سالم', 'مريم'], save: async () => {} },
    saveDoc: async (title, plan) => { docs.push({ title, plan }); return { ok: true }; },
  };
  const t = Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x]));
  assert.ok((await t.hand_routine.handler({ op: 'save', name: 'كتابة' })).isError, 'nothing finished yet');
  await t.do_steps.handler({ steps: [{ tool: 'type_text', args: { text: 'هلا' } }, { tool: 'press_keys', args: { keys: 'enter' } }] });
  assert.match((await t.hand_routine.handler({ op: 'save', name: 'كتابة' })).content[0].text, /حفظتها/);
  ran.length = 0;
  assert.match((await t.hand_routine.handler({ op: 'run', name: 'كتابة' })).content[0].text, /خلصت 2 خطوات/);
  assert.equal(ran.length, 2);
  const m = await t.parent_messages.handler({ text: 'مساء الخير، [الاسم] كان متعاون اليوم.' });
  const said = m.content[0].text;
  assert.match(said, /2 رسالة/);
  assert.ok(!said.includes('سالم') && !said.includes('مريم'), 'the names stay on the PC');
  assert.equal(docs[0].plan.blocks[0].text, 'سالم');
  assert.match((await t.after_lesson.handler({})).content[0].text, /جوال المعلم/);
  assert.equal(ui.at(-1)[0], 'note');
  assert.match(ui.at(-1)[1].body, /عاشر ٢/);
  assert.ok((await t.describe_scene.handler({})).isError);
  assert.match((await t.unit_plan.handler({ unit: 'الكسور', lessons: ['أ', 'ب', 'ج'], per_week: 2, start: '١٤/١٢/٢٠٢٦' })).content[0].text, /2 أسابيع/);
  assert.deepEqual(docs.at(-1).plan.columns, ['الأسبوع', 'من', 'إلى', 'الدروس']);
});

test('3.40: accessibility: scenes in words, the dyscalculia line, and every button and box has a name', () => {
  const scene = buildScene('fraction', { num: 3, den: 4 });
  if (scene.ok) {
    const d = describeScene(scene);
    assert.match(d, /^1\. /);
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(d), 'no emoji read aloud');
  }
  assert.equal(describeScene(null), '');
  assert.match(DYSCALCULIA_LINE, /خط الأعداد/);
  const html = readFileSync(new URL('../src/renderer/index.html', import.meta.url), 'utf8');
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    assert.ok(/aria-label=/.test(m[1]) || /[؀-ۿA-Za-z]/.test(m[2].replace(/<[^>]+>/g, '')), `button without a name: ${m[1]}`);
  }
  assert.match(html, /id="k3-dyscalc"/);
});
