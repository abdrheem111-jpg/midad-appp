// Khalfoun 5.13: the many ways an exercise of the grade 9 and 10 books is put, asked in a teacher's own words with
// numbers of our own (every answer below was worked out by hand), and the questions that must be left to Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ownQuestion } from '../src/core/om-ask.js';
import { teachScene } from '../src/core/om-teach.js';
import { buildScene } from '../src/core/live-scenes.js';
import { algebra, algText, commonOut, fracSteps, fText, outerTerms } from '../src/core/om-algebra.js';
import { parseLiveRequest } from '../src/core/live-intents.js';
import { BookTalk } from '../src/renderer/book-talk.js';

const ASKED = [
  ['أي من هذي الأعداد مربعات: ٧، ٩، ١٢، ٢٥، ٣٠', 'g9-pick-numbers', '9، 25'],
  ['اكتب أول أربع مضاعفات للعدد ٩', 'g9-factors-multiples', '9، 18، 27، 36'],
  ['بسط ٧س ص + ٢س - ٣س ص', 'g9-collect-letters', '4xy + 2x'],
  ['حلل ٦س - ٩س ص', 'g9-factor-letters', '3x(2 - 3y)'],
  ['وين يتقاطع المستقيمين ص = ٣س - ٥ و ص = ٧ - س', 'g9-elimination', '(3، 4)'],
  ['متتالية ٥، ٨، ١١، ١٤ اكتب حدها العام', 'g9-nth-term', '3n + 2'],
  ['مضلع له ١٢ ضلع، كم مجموع زواياه الخارجية؟', 'g9-polygon', '360°'],
  ['كان سعر الكتاب ٨ ريال وصار ١٠، كم النسبة المئوية للزيادة؟', 'g9-percent-change', 'زيادة 25%'],
  ['٣ عمال يخلصون الشغل في ٨ أيام، كم يوم يحتاج ٤ عمال؟', 'g9-inverse-prop', '6'],
  ['تمشي السيارة ١٥٠ كم في ٣ ساعات، كم كيلومتر تمشي في ٥ ساعات؟', 'g9-direct-prop', '250'],
  ['الطريق ياخذ ٦ ساعات بسرعة ٦٠ كم في الساعة، كم ساعة ياخذ بسرعة ٩٠؟', 'g9-inverse-prop', '4'],
  ['ماكينة تطبع ٩٠ ورقة كل ٣٠ دقيقة، كم ورقة في ٤ ساعات؟', 'g9-direct-prop', '720'],
  ['شرب ١٨ لتر في ٦ أيام، كم لتر في اليوم؟', 'g9-unit-rate', '3 لكل يوم'],
  ['حول ٢٥ متر في الثانية إلى كم في الساعة', 'g9-speed-units', '90 كم في الساعة'],
  ['مساحة ربع دائرة نصف قطرها ١٠', 'g9-part-circle', '≈ 78.54'],
  ['كم محيط نصف دائرة قطرها ١٠؟', 'g9-part-circle', '≈ 25.71'],
  ['عجلة قطرها ٥٠ سم لفت ٢٠ لفة، كم مشت؟', 'g9-wheel', '≈ 3141.59'],
  ['فك (٢س² + ١)(س² - ٣)', 'g9-expand-product', '2x^4 - 5x^2 - 3'],
  ['حلل ص² - ٧ص + ١٢', 'g9-factor-quad', '(y - 3)(y - 4)'],
  ['ماء خزان أسطواني قطره ٤ وارتفاعه ٥، كم حجمه؟', 'g9-volume', '≈ 62.83'],
  ['السيارة ٢٥٪ في مخطط دائري، كم زاوية قطاعها؟', 'g10-pie', '90°'],
  ['أوجد ناتج (س + ١)/٣ × ٦/(س + ١)', 'g10-alg-frac-mul', '2'],
  ['كم الزاوية بين المماس ونصف القطر؟', 'g10-circle-right', '90°'],
  ['رباعي دائري زاويتين متقابلتين ٢س و ٣س، كم س؟', 'g10-cyclic-x', 'x = 36'],
  ['القيم ١، ٢، ٣، ٤ والتكرار ٢، ٧، ٥، ٣، كم الوسيط؟', 'g10-freq-median', '2'],
  ['كلما زاد البعد قل الصوت، وش نوع الارتباط؟', 'g10-corr-words', 'ارتباط سالب'],
  ['د(س) = س + ٢ وع(س) = ٣س، أوجد (د∘ع)(س)', 'g10-composite-formula', '(د∘ع)(x) = 3x + 2'],
  ['المعادلة س² - ٧س + ٢ = ٠، كم مجموع الحلين؟', 'g10-roots-sum', '7'],
  ['سلة فيها ٤ تفاحات و ٥ موزات وبرتقالة، ما احتمال تفاحة؟', 'g10-prob-bag', '2/5'],
  ['احتمال الفوز ٣/٨، كم احتمال ما يفوز؟', 'g10-prob-not', '5/8'],
  ['نختار حرف من كلمة مسقط، ما احتمال يكون س؟', 'g10-prob-letters', '1/4'],
  ['رمينا حجري نرد، ما احتمال العددين متساويين؟', 'g10-dice-pairs', '1/6'],
  ['مثلث أضلاعه ٧ و ٨ و ٩، كم مساحته؟', 'g10-three-sides', '≈ 26.83'],
  ['كم جتا ١٨٠؟', 'g10-trig-quadrant', '-1'],
  ['المتجه م = (٤، -١)، أوجد ٥م', 'g10-vector-times', '(20، -5)'],
  ['كيس فيه ٣ أقلام حمر و ٤ زرق، سحبنا ثنتين بدون إرجاع، ما احتمال الثنتين حمر؟', 'g10-tree-prob', '1/7'],
  ['مثلث فيه ضلعين ٥ و ٧ والزاوية بينهم ٦٠، كم الضلع الثالث؟', 'g10-cosine-rule', '≈ 6.24'],
  ['ص تتناسب طرديا مع مربع س، ص = ١٢ لما س = ٢، كم ص لما س = ٥؟', 'g10-proportion', 'y = 75'],
];
test('an exercise however it is put: the right idea and the right answer on his numbers', () => {
  for (const [said, topic, ans] of ASKED) {
    const r = ownQuestion(said, { bare: true }); assert.equal(r?.topic ?? null, topic, said); assert.equal(String(r.answer), ans, said);
    assert.equal(teachScene(r.plan, r.lesson, buildScene, { mine: true, quiz: false }).ok, true, said);
  }
});

test('a question he understood only in part is left to Claude, never answered wrong', () => {
  for (const said of ['خزان أسطواني قطره ٤ وارتفاعه ٥ مليان نصه، كم حجم الماي الباقي؟', 'مستطيل ٨ في ٥ مقصوص منه ربع دائرة نصف قطرها ٢، كم المساحة الباقية؟', 'غرف مرقمة من ١ إلى ١٢ والأول أخذ غرفة رقمها زوجي، ما احتمال الثاني ياخذ زوجي؟', 'زاد الراتب ٥٪ كل سنة لمدة سنتين وصار ٨٨٢، كم كان قبل سنتين؟', 'أوجد ناتج س/٢ + س/٣ + ٥ في أبسط صورة', 'سرعة ٢ كم في الدقيقة، كم يقطع في ساعة ونص؟', 'سفينة على زاوية اتجاه ٠٥٠ والمسافة شمالا ٣٠ كم، كم المسافة شرقا؟', 'اكتب معادلة س زائد اثنين يساوي خمسة', 'كيس فيه ٥ حمر و ٣ زرق، سحبنا ثنتين مع إرجاع، كم احتمال الثانية زرقاء إذا الأولى حمراء؟']) assert.equal(ownQuestion(said, { bare: true }), null, said);
});

test('his ص stays ص on the board, and the check keeps its own letter', () => {
  const r = ownQuestion('حل المعادلة ص² - ٧ص + ١٢ = ٠', { bare: true }); assert.equal(r.answer, 'y = 3 أو y = 4'); assert.ok(r.lesson.example.steps.every((s) => !/x/.test(s.expr)));
});

test('exact algebra: fractions stay fractions, letters keep their powers', () => {
  assert.equal(fText(fracSteps('5/6 * (1/4 + 1/8)').value), '5/16'); assert.equal(fracSteps('1/0'), null); assert.equal(algText(algebra('9xy + 3x + 6xy - 2x')), '15xy + x'); assert.equal(algText(algebra('3x * 2x^3y^2')), '6x^4y^2');
  assert.equal(algText(algebra('(81x^6)^(1/2)')), '9x^3'); assert.equal(commonOut(algebra('2x - 12xy')).out, '2x'); assert.deepEqual(outerTerms('2x(4 - x) + 3(x - 1)'), ['2x(4 - x)', '+ 3(x - 1)']); assert.equal(algebra('x +'), null);
});

test('a shape he named keeps its own cut-and-slide scene; «الدرس التالي» in the library is the library\'s', () => {
  const said = 'اشرح مساحة متوازي الأضلاع'; let opened = 0; const lessons = { teaching: true, taught: { lesson: { grade: 5 } }, where: () => ({ parts: 0, part: 0, next: null }), ask: async () => {}, openKey: () => { opened += 1; return { ok: false }; } };
  const talk = new BookTalk({ lessons, bubble() {}, period: () => null }); assert.equal(talk.name(said, { scene: parseLiveRequest(said).kind }), false); assert.equal(talk.control('الدرس التالي'), false); assert.equal(opened, 0);
});
