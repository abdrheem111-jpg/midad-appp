// 5.12 review, prepared lessons (BOOKS-1, 2, 3): the pack answers only the very same question (numbers in
// their order, signs, operation, unknown, what is asked, units, «no») and only with an answer the engine
// proved or the teacher approved; what is learned in class is about the lesson, never about the day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseStudyPack, mathChecks, applyChecks, indexPack, matchStudy, learnedLine, sayable } from '../src/core/study-pack.js';
import { createStudy } from '../src/main/study/study.js';

const RAW = {
  title: 'حل المعادلات والمساحات والكسور',
  goals: ['نحل معادلة بخطوتين'], terms: ['المتغير: الرقم المجهول'],
  solutions: [
    { problem: '٢س + ٣ = ١١', task: 'solve', expr: '2x+3=11', answer: 'x=4', methods: [{ name: 'الميزان', steps: ['نطرح ٣'] }] },
    { problem: '٣/٤ + ١/٢', task: 'evaluate', expr: '3/4+1/2', answer: '5/4', methods: [{ name: 'توحيد', steps: ['المقام ٤'] }] },
    { problem: '٥ × ٤', task: 'evaluate', expr: '5*4', answer: '20', methods: [{ name: 'ضرب', steps: ['٥ × ٤'] }] },
    { problem: '٧ - ٣', task: 'evaluate', expr: '7-3', answer: '4', methods: [{ name: 'طرح', steps: ['٧ - ٣'] }] },
    { problem: 'س² = ٩', task: 'solve', expr: 'x^2=9', answer: 'x=3, x=-3', methods: [{ name: 'الجذر', steps: ['نأخذ الجذر'] }] },
    { problem: 'مستطيل ٥ في ٨', task: 'evaluate', expr: '5*8', answer: '40', methods: [{ name: 'القانون', steps: ['الطول في العرض'] }] },
    { problem: '٣ أس ٢', task: 'evaluate', expr: '3^2', answer: '9', methods: [{ name: 'القوة', steps: ['٣ × ٣'] }] },
    { problem: '٢٠ ÷ ٤', task: 'evaluate', expr: '20/4', answer: '5', methods: [{ name: 'قسمة', steps: ['٢٠ ÷ ٤'] }] },
  ],
  lines: [
    { kind: 'intro', say: 'اليوم بنتعلم كيف نحل معادلة بخطوتين.', triggers: ['يا خلفون ابدا الدرس', 'وش درسنا اليوم', 'افتتح الدرس', 'عرفنا على الدرس'] },
    { kind: 'answer', say: 'نطرح ثلاثة من الطرفين، ونقسم على اثنين، فتطلع س تساوي أربعة.', solution: 0,
      triggers: ['حل ٢س + ٣ = ١١', 'كيف نحل ٢س زائد ٣ يساوي ١١', 'كم قيمة س في ٢س زائد ٣ يساوي ١١', 'حل المعادلة ٢ س زائد ٣ يساوي ١١', 'اشرح حل اثنين س زائد ثلاثة يساوي احدعش'] },
    { kind: 'answer', say: 'نوحد المقامات، فيطلع خمسة أرباع.', solution: 1,
      triggers: ['كم ٣/٤ + ١/٢', 'اجمع ثلاثة أرباع ونص', 'كم ثلاثة أرباع زائد نص', 'كيف نجمع ٣ على ٤ مع ١ على ٢'] },
    { kind: 'answer', say: 'خمسة في أربعة يساوي عشرين.', solution: 2, triggers: ['كم ٥ × ٤', 'كم خمسة في أربعة', 'كم يساوي خمسة ضرب أربعة', 'احسب ٥ × ٤'] },
    { kind: 'answer', say: 'سبعة ناقص ثلاثة يساوي أربعة.', solution: 3, triggers: ['كم ٧ - ٣', 'كم سبعة ناقص ثلاثة', 'اطرح ثلاثة من سبعة', 'احسب ٧ - ٣'] },
    { kind: 'answer', say: 'س تساوي ثلاثة أو ناقص ثلاثة.', solution: 4, triggers: ['حل س² = ٩', 'كم قيمة س لو س تربيع يساوي ٩', 'كيف نحل س تربيع يساوي تسعة'] },
    { kind: 'answer', say: 'المساحة أربعين سنتيمتر مربع: الطول في العرض.', solution: 5,
      triggers: ['كم مساحة المستطيل اللي طوله ٨ سم وعرضه ٥ سم', 'احسب مساحة مستطيل طوله ٨ وعرضه ٥', 'مساحة المستطيل ٨ في ٥ كم', 'أوجد مساحة مستطيل طوله ثمانية وعرضه خمسة'] },
    { kind: 'answer', say: 'ثلاثة تربيع يساوي تسعة.', solution: 6, triggers: ['كم ٣ تربيع', 'كم ٣ أس ٢', 'كم ثلاثة تربيع', 'احسب ٣²'] },
    { kind: 'answer', say: 'عشرين على أربعة يساوي خمسة.', solution: 7, triggers: ['كم ٢٠ ÷ ٤', 'كم عشرين على أربعة', 'اقسم عشرين على أربعة'] },
    { kind: 'explain', say: 'نسوي نفس الشي على الطرفين عشان الميزان يبقى متساوي.', triggers: ['ليش نطرح من الطرفين', 'ليش نسوي نفس العملية على الجهتين', 'ليش نطرح ثلاثة من الطرفين', 'وضح ليش نطرح من الجهتين'] },
    { kind: 'explain', say: 'مساحة المثلث نص القاعدة في الارتفاع.', triggers: ['كيف نحسب مساحة المثلث', 'وش قانون مساحة المثلث', 'اشرح مساحة المثلث', 'قانون مساحة المثلث كم'] },
    { kind: 'explain', say: 'البسط هو الرقم اللي فوق في الكسر.', triggers: ['وش هو البسط', 'ايش يعني البسط', 'عرف البسط', 'اشرح معنى البسط'] },
    { kind: 'explain', say: 'لما نضرب سالب في سالب يطلع موجب.', triggers: ['ليش سالب في سالب موجب', 'اشرح قاعدة ضرب السالب في السالب', 'كم سالب ضرب سالب', 'سالب في سالب وش يطلع'] },
    { kind: 'explain', say: 'الأس يقول لنا كم مرة نضرب العدد في نفسه.', triggers: ['وش يعني الأس', 'اشرح الأس', 'وش معنى القوة'] },
    { kind: 'explain', say: 'أكبر عدد يقسم العددين بدون باقي.', triggers: ['وش هو القاسم المشترك الأكبر', 'اشرح القاسم المشترك الأكبر', 'عرف القاسم المشترك الأكبر', 'كيف نطلع القاسم المشترك الأكبر'] },
    { kind: 'explain', say: 'في المثلث القائم مربع الوتر يساوي مجموع مربعي الضلعين.', triggers: ['وش نظرية فيثاغورس', 'اشرح نظرية فيثاغورس', 'كيف نحسب طول الوتر', 'كيف نطلع الوتر في المثلث القائم'] },
    { kind: 'explain', say: 'نقرّب لأقرب عشرة ونشوف رقم الآحاد.', triggers: ['كيف نقرب لأقرب عشرة', 'اشرح التقريب لأقرب عشرة', 'وش طريقة التقريب لاقرب عشره'] },
    { kind: 'example', say: 'المثال الأول: ثلاثة س تساوي اثنعش، نقسم على ثلاثة، فتطلع س أربعة.', triggers: ['عطنا مثال', 'اعطنا مثال ثاني', 'حل لنا المثال الأول', 'هات مثال على الدرس'] },
    { kind: 'check', say: 'سؤال سريع: س زائد خمسة يساوي تسعة، كم س؟', triggers: ['اعطهم سؤال سريع', 'سؤال تأكد', 'اسألهم سؤال'] },
    { kind: 'praise', say: 'أحسنتوا يا شباب.', triggers: ['امدحهم', 'شجعهم', 'قول لهم احسنتوا'] },
    { kind: 'summary', say: 'الخلاصة: نعكس العمليات خطوة خطوة.', triggers: ['لخص الدرس', 'عطنا خلاصة الدرس', 'خلاصة الدرس وش'] },
  ],
};

// near questions: each is another question than the one prepared
const NEAR = [
  // sign / operation changed (written, as Chrome's ear and the box give it)
  'حل ٢س - ٣ = ١١','حل ٢س × ٣ = ١١','حل ٣س + ٢ = ١١','حل ١١س + ٣ = ٢','حل ٢س + ١١ = ٣','حل ٢ص + ٣ = ١١','حل ٢س² + ٣ = ١١','حل ٢(س + ٣) = ١١','حل ٢س + ٣ < ١١','حل ٢س + ٣ > ١١',
  'كيف نحل ٢س ناقص ٣ يساوي ١١','كيف نحل ٣س زائد ٢ يساوي ١١','كيف نحل ١١س زائد ٣ يساوي ٢','كيف نحل ٢س زائد ٣ أكبر من ١١','كيف نحل ٢ص زائد ٣ يساوي ١١','كيف نحل ٢س زائد ٣ص يساوي ١١',
  'كم قيمة س في ٢س ناقص ٣ يساوي ١١','كم قيمة س في ٣س زائد ٢ يساوي ١١','كم قيمة س في ٢س زائد ٣ يساوي سالب ١١','كم قيمة س في ٢س زائد ١١ يساوي ٣','كم قيمة ص في ٢ص زائد ٣ يساوي ١١',
  'حل المعادلة ٢ س ناقص ٣ يساوي ١١','حل المعادلة ٣ س زائد ٢ يساوي ١١','حل المعادلة ٢ س زائد ١١ يساوي ٣','حل المتباينة ٢ س زائد ٣ أكبر من ١١','حل المعادلة ٢ س تربيع زائد ٣ يساوي ١١',
  'اشرح حل ثلاثة س زائد اثنين يساوي احدعش','اشرح حل اثنين س ناقص ثلاثة يساوي احدعش','اشرح حل احدعش س زائد ثلاثة يساوي اثنين',
  'حل ٢س زائد ٣ يساوي ١١ لو س سالب','ارسم ٢س + ٣ = ١١',
  // fractions
  'كم ٣/٤ - ١/٢','كم ٣/٤ × ١/٢','كم ٣/٤ ÷ ١/٢','كم ٤/٣ + ١/٢','كم ٣/٤ + ٢/١','كم ٣/٢ + ١/٤','كم ١/٣ + ٤/٢','كم ١/٤ + ٣/٢','كم ٢/٤ + ١/٣',
  'اطرح ثلاثة أرباع ونص','اجمع ثلاثة أرباع وربع','اجمع ثلاثة أخماس ونص','كم ثلاثة أرباع ناقص نص','كم ثلاثة أرباع ضرب نص','كم ثلاثة أرباع زائد ربع','كم ثلاثة أرباع زائد ثلث','كم ثلاثة أرباع على نص',
  'كيف نطرح ٣ على ٤ مع ١ على ٢','كيف نضرب ٣ على ٤ مع ١ على ٢','كيف نجمع ٤ على ٣ مع ١ على ٢','كيف نجمع ٣ على ٢ مع ١ على ٤','كيف نطرح ١ على ٢ من ٣ على ٤',
  // times / minus / divide / power
  'كم ٥ + ٤','كم ٥ - ٤','كم ٤ - ٥','كم ٥ ÷ ٤','كم ٥ / ٤','كم ٤/٥','كم ٥^٤','كم ٥ أس ٤','كم ٥ على ٤','كم خمسة زائد أربعة','كم خمسة ناقص أربعة','كم خمسة على أربعة','كم خمسة أس أربعة','كم خمسة وأربعة',
  'كم يساوي خمسة زائد أربعة','كم يساوي خمسة ناقص أربعة','كم يساوي خمسة قسمة أربعة','كم يساوي خمسة أس أربعة','احسب ٥ + ٤','احسب ٥ - ٤','احسب ٥ ÷ ٤','احسب ٤ - ٥','احسب ٥,٤','احسب ٥٫٤','كم -٥ × ٤','كم -٥ × -٤','كم سالب خمسة في أربعة','كم سالب خمسة ضرب أربعة','كم خمسة في سالب أربعة',
  'كم ٧ + ٣','كم ٣ - ٧','كم ٧ × ٣','كم ٧ ÷ ٣','كم سبعة زائد ثلاثة','كم ثلاثة ناقص سبعة','كم سبعة في ثلاثة','كم سبعة على ثلاثة','اطرح سبعة من ثلاثة','اضرب ثلاثة في سبعة','اجمع ثلاثة مع سبعة','احسب ٧ + ٣','احسب ٣ - ٧','احسب ٧/٣','اقسم ثلاثة على سبعة',
  'حل س = ٩','حل س + س = ٩','حل س² = -٩','حل س³ = ٩','حل ص² = ٩','حل س - س² = ٩','كم قيمة س لو س تكعيب يساوي ٩','كم قيمة س لو جذر س يساوي ٩','كم قيمة س لو س تربيع يساوي سالب ٩','كيف نحل س تكعيب يساوي تسعة','كيف نحل جذر س يساوي تسعة','كيف نحل س تربيع أكبر من تسعة','كيف نحل س تربيع يساوي سالب تسعة','كيف نحل س تربيع زائد س يساوي تسعة',
  'كم ٣ تكعيب','كم ٣ ضرب ٢','كم ٢ أس ٣','كم ٣ + ٢','كم ٣ - ٢','كم ٣ × ٢','كم ٣ نص','كم سالب ثلاثة تربيع','كم ثلاثة تكعيب','كم جذر ثلاثة','كم نص ثلاثة','احسب ٣','احسب ٣٢','احسب ٣³',
  'كم ٢٠ + ٤','كم ٢٠ × ٤','كم ٢٠ - ٤','كم ٤ ÷ ٢٠','كم أربعة على عشرين','كم عشرين في أربعة','كم عشرين ناقص أربعة','كم عشرين زائد أربعة','اقسم أربعة على عشرين','اضرب عشرين في أربعة','كم أربعة وعشرين',
  // area: shape / unit / what is asked
  'كم محيط المستطيل اللي طوله ٨ سم وعرضه ٥ سم','كم مساحة المثلث اللي طوله ٨ سم وعرضه ٥ سم','كم مساحة المستطيل اللي طوله ٨ متر وعرضه ٥ سم','كم مساحة المستطيل اللي طوله ٨ م وعرضه ٥ م','كم حجم المستطيل اللي طوله ٨ سم وعرضه ٥ سم','كم مساحة المعين اللي طوله ٨ سم وعرضه ٥ سم','كم قطر المستطيل اللي طوله ٨ سم وعرضه ٥ سم',
  'احسب محيط مستطيل طوله ٨ وعرضه ٥','احسب مساحة مثلث طوله ٨ وعرضه ٥','احسب مساحة مستطيل محيطه ٨ وعرضه ٥','احسب قطر مستطيل طوله ٨ وعرضه ٥','محيط المستطيل ٨ في ٥ كم','مساحة المثلث ٨ في ٥ كم','أوجد محيط مستطيل طوله ثمانية وعرضه خمسة','أوجد طول مستطيل مساحته ثمانية وعرضه خمسة',
  // meaning changed, no numbers
  'ليش نقسم على الطرفين','ليش نضرب الطرفين','ليش نجمع على الطرفين','ليش نقسم ثلاثة على الطرفين','ليش نجمع ثلاثة على الطرفين',
  'كيف نحسب محيط المثلث','كيف نحسب مساحة المربع','كيف نحسب مساحة المستطيل','كيف نحسب مساحة الدائرة','وش قانون محيط المثلث','وش قانون مساحة المربع','اشرح محيط المثلث','اشرح مساحة الدائرة','قانون محيط المثلث كم','كيف نحسب مساحة المثلث القائم','كيف نحسب زوايا المثلث',
  'وش هو المقام','ايش يعني المقام','عرف المقام','اشرح معنى المقام','ليش سالب في موجب سالب','ليش موجب في سالب سالب','اشرح قاعدة ضرب السالب في الموجب','اشرح قاعدة جمع السالب مع السالب','كم سالب زائد سالب','كم سالب ضرب موجب','سالب في موجب وش يطلع','سالب زائد سالب وش يطلع','سالب على سالب وش يطلع',
  'وش هو القاسم المشترك الأصغر','وش هو المضاعف المشترك الأصغر','اشرح المضاعف المشترك الأصغر','عرف المضاعف المشترك الأكبر','كيف نطلع المضاعف المشترك الأصغر','كيف نطلع القاسم المشترك الأصغر','كيف نطلع العامل المشترك الأكبر',
  'كيف نحسب طول الضلع','كيف نحسب طول القاعدة','كيف نطلع الضلع في المثلث القائم','كيف نطلع الزاوية في المثلث القائم','اشرح عكس نظرية فيثاغورس','اشرح نظرية طاليس',
  'كيف نقرب لأقرب مية','كيف نقرب لأقرب ألف','كيف نقرب لأقرب جزء من عشرة','اشرح التقريب لأقرب مية','وش طريقة التقريب لاقرب ميه','كيف نقرب لأقرب عشر',
  'حل لنا المثال الثاني','حل لنا المثال الثالث','حل لنا المثال الأخير','حل لنا التمرين الأول','حل لنا السؤال الأول','لخص الدرس الماضي','لخص الفصل','ابدا الدرس الثاني','وش درسنا أمس','وش درسنا الحصة الماضية','وش درسنا بكره',
];

/** The engine's answers as SymPy gives them for these packs (the real engine is Python). */
const ROOTS = { '2x+3=11': ['4'], 'x^2=9': ['-3', '3'], '3x=12': ['4'], '2x=8': ['4'] };
const FACTORED = { 'x^2-5x+6': '(x - 3)(x - 2)', 'x^3-4x': 'x(x - 2)(x + 2)' };
const engine = async (task, expr) => {
  if (task === 'check') {
    const [given, eq] = expr.split('|').map((s) => s.replace(/\s+/g, ''));
    const correct = (ROOTS[eq] || []).includes(given.split('=')[1]);
    return { ok: true, correct, answer: correct ? 'صحيح' : 'غلط' };
  }
  if (task === 'solve') return ROOTS[expr] ? { ok: true, roots: ROOTS[expr] } : { ok: false };
  if (task === 'factor') return FACTORED[expr] ? { ok: true, answer: FACTORED[expr] } : { ok: false };
  return { ok: true, answer: '0' };
};
async function checked(raw) {
  const p = parseStudyPack(JSON.stringify(raw));
  const results = [];
  for (const c of mathChecks(p.pack)) results.push({ check: c, result: await engine(c.task, c.expr) });
  return applyChecks(p.pack, results).pack;
}
const M = [{ name: 'م', steps: ['خطوة'] }];

test('BOOKS-1: a near question is never answered with the prepared one', async () => {
  const idx = indexPack(await checked(RAW));
  const wrong = [...new Set(NEAR)].map((q) => [q, matchStudy(idx, q)?.line.say]).filter(([, say]) => say);
  assert.deepEqual(wrong, []);
  for (const q of ['كيف نحول من متر إلى سنتيمتر', 'كم مساحة المستطيل اللي طوله ٥ سم وعرضه ٨ سم']) assert.equal(matchStudy(idx, q), null, q);
});

test('BOOKS-1: his own question, in digits or in words, is still answered at once', async () => {
  const idx = indexPack(await checked(RAW));
  const say = (t) => matchStudy(idx, t)?.line.say || null;
  for (const [q, want] of [
    ['يا خلفون ابدا الدرس', /بنتعلم/], ['كيف نحل ٢س زائد ٣ يساوي ١١؟', /أربعة/], ['خلفون كيف نحل اثنين س زائد ثلاثة يساوي احدعش', /أربعة/], ['حل ٢س+٣=١١', /أربعة/],
    ['كم ٣/٤ + ١/٢', /خمسة أرباع/], ['كم ثلاثة أرباع زائد نص؟', /خمسة أرباع/], ['كم ٥×٤', /عشرين/], ['كم خمسة في أربعة', /عشرين/], ['كم ٣²', /تسعة/],
    ['حل س² = ٩', /ناقص ثلاثة/], ['كم مساحة المستطيل اللي طوله ٨ سم وعرضه ٥ سم', /أربعين/], ['ليش نطرح من الطرفين يا خلفون', /الميزان/],
    ['ايش هو البسط', /فوق/], ['ليش سالب في سالب موجب', /موجب/], ['لو سمحت لخص الدرس', /الخلاصة/],
  ]) assert.match(String(say(q)), want, q);
});

test('BOOKS-2: an answer nobody proved, and one the proof contradicts, goes to Claude', async () => {
  const ask = async (raw, q) => matchStudy(indexPack(await checked(raw)), q)?.line.say || null;
  // no «solution» number: nothing was proved
  const a = { solutions: [], lines: [
    { kind: 'example', say: 'جذر تسعة وأربعين يساوي ثمانية.', triggers: ['كم جذر ٤٩'] },
    { kind: 'answer', say: 'المساحة ثلاثين.', triggers: ['كم مساحة الشكل'] },
    { kind: 'explain', say: 'نقسم على ثلاثة فتطلع س خمسة.', triggers: ['اشرح القسمة'] },
    { kind: 'explain', say: 'نقسم الطرفين على نفس العدد.', triggers: ['وش نسوي بعدها'] }] };
  assert.equal(await ask(a, 'كم جذر ٤٩'), null);
  assert.equal(await ask(a, 'كم مساحة الشكل'), null);
  assert.equal(await ask(a, 'اشرح القسمة'), null);
  assert.match(await ask(a, 'وش نسوي بعدها'), /نقسم/);
  // the engine proved 4, the sentence says 5
  const b = (say) => ({ solutions: [{ problem: '٢س+٣=١١', task: 'solve', expr: '2x+3=11', answer: 'x=4', methods: M }], lines: [{ kind: 'answer', say, triggers: ['كيف نحل ٢س زائد ٣ يساوي ١١'], solution: 0 }] });
  const Q = 'كيف نحل ٢س زائد ٣ يساوي ١١';
  assert.equal(await ask(b('نطرح ثلاثة ونقسم على اثنين، فتطلع س تساوي خمسة.'), Q), null);
  assert.equal(await ask(b('نطرح أربعة ونقسم على اثنين، فتطلع س تساوي خمسة.'), Q), null);
  assert.equal(await ask(b('نطرح ثلاثة ونقسم على اثنين، فتطلع س تساوي سالب أربعة.'), Q), null);
  assert.match(await ask(b('نطرح ثلاثة ونقسم على اثنين، فتطلع س تساوي ٤.'), Q), /٤/);
  // a trigger that is not the problem that was proved
  assert.equal(await ask({ ...b('فتطلع أربعة.'), lines: [{ kind: 'answer', say: 'فتطلع أربعة.', triggers: ['كيف نحل ٢س زائد ٥ يساوي ١١'], solution: 0 }] }, 'كيف نحل ٢س زائد ٥ يساوي ١١'), null);
  // a solution with no steps is dropped: the numbers after it do not slide
  const c = { solutions: [
    { problem: 'تعريف', task: 'solve', expr: '', answer: '', methods: [] },
    { problem: '٣س=١٢', task: 'solve', expr: '3x=12', answer: 'x=5', methods: M },
    { problem: '٢س=٨', task: 'solve', expr: '2x=8', answer: 'x=4', methods: M }],
  lines: [{ kind: 'answer', say: 'نقسم على ثلاثة، فتطلع س تساوي خمسة.', triggers: ['كيف نحل ٣س يساوي ١٢'], solution: 1 }, { kind: 'answer', say: 'نقسم على اثنين، فتطلع أربعة.', triggers: ['كيف نحل ٢س يساوي ٨'], solution: 2 }] };
  assert.equal(await ask(c, 'كيف نحل ٣س يساوي ١٢'), null);
  assert.match(await ask(c, 'كيف نحل ٢س يساوي ٨'), /أربعة/);
  // one root of two, and a «factor» that is not a product (or not finished)
  const d = { solutions: [
    { problem: 'س²=٩', task: 'solve', expr: 'x^2=9', answer: 'x=3', methods: M },
    { problem: 'س²-٥س+٦', task: 'factor', expr: 'x^2-5x+6', answer: 'x*(x-5)+6', methods: M },
    { problem: 'س³-٤س', task: 'factor', expr: 'x^3-4x', answer: 'x*(x^2-4)', methods: M },
    { problem: 'س²-٥س+٦', task: 'factor', expr: 'x^2-5x+6', answer: '(x-2)*(x-3)', methods: M }],
  lines: [
    { kind: 'answer', say: 'س تساوي ثلاثة.', triggers: ['حل س تربيع يساوي تسعة'], solution: 0 },
    { kind: 'answer', say: 'التحليل: س في قوس س ناقص خمسة، زائد ستة.', triggers: ['حلل أ'], solution: 1 },
    { kind: 'answer', say: 'س في قوس س تربيع ناقص أربعة.', triggers: ['حلل ب'], solution: 2 },
    { kind: 'answer', say: 'الجواب س ناقص اثنين، في س ناقص ثلاثة.', triggers: ['حلل ج'], solution: 3 }] };
  for (const q of ['حل س تربيع يساوي تسعة', 'حلل أ', 'حلل ب']) assert.equal(await ask(d, q), null, q);
  assert.match(await ask(d, 'حلل ج'), /ناقص اثنين/);
  // what the teacher approved is his word
  assert.equal(sayable({ solutions: [] }, { say: 'جذر تسعة وأربعين يساوي سبعة.', kind: 'answer', solution: null, approved: true }), true);
});

const DAY = [ // [he says, Claude answers without a tool]
  ['وش الجواب الحين', 'الجواب س يساوي خمسة.'], ['كيف طلعت هذي', 'قسمنا الطرفين على ثلاثة فطلعت خمسة.'], ['من غايب اليوم', 'سالم وأحمد غايبين اليوم.'],
  ['وش عندي الحصة الجاية', 'عندك الصف السابع ب، درس النسب.'], ['متى الاختبار', 'الاختبار يوم الأحد الجاي إن شاء الله.'], ['صح ولا غلط يا خلفون', 'غلط، راجع الإشارة.'],
  ['يا خلفون جاوب أحمد صح', 'إي نعم، جواب أحمد صح، بارك الله فيه.'], ['وش عندنا بعد درس المعادلات', 'عندك المتباينات بكره.'], ['كيف نحل هذي المعادلة', 'نطرح من الطرفين ثم نقسم.'],
  ['ليش هالمعادلة صعبة', 'لأن فيها كسور.'], ['وش الفرق بين المعادلة ٢س والعبارة', 'المعادلة فيها يساوي.'], ['وش ناتج المعادلة', 'الناتج خمسة.'],
];

test('BOOKS-3: only a question about the lesson joins it; the day, the pupils and «this one» never', async () => {
  const pack = await checked(RAW);
  for (const [q, a] of DAY) assert.equal(learnedLine(pack, q, a, 1), null, q);
  const kept = learnedLine(pack, 'وش الفرق بين المعادلة والعبارة', 'المعادلة فيها يساوي، والعبارة ما فيها.', 2);
  assert.equal(kept?.say, 'المعادلة فيها يساوي، والعبارة ما فيها.');
  assert.equal(sayable(pack, kept), true);
});

test('BOOKS-3: lines a former version learned about a day are not said any more', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-review-study-'));
  const math = { solve: engine };
  const s = createStudy({ dir, oneShot: async () => JSON.stringify(RAW), math });
  const { id } = await s.prepare({ title: 'المعادلات' });
  const file = join(dir, `${id}.json`);
  const saved = JSON.parse(await readFile(file, 'utf8'));
  saved.lines.push(...DAY.map(([q, a], i) => ({ id: `k${i}`, kind: 'answer', say: a, triggers: [q], solution: null, approved: null, learned: true })));
  await writeFile(file, JSON.stringify(saved));
  const next = createStudy({ dir, oneShot: async () => null, math });
  await next.load();
  for (const [q] of DAY) assert.equal(next.match(q)?.line.say, undefined, q);
  assert.match(next.match('ليش نطرح من الطرفين').line.say, /الميزان/);
});
