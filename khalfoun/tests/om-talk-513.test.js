// Khalfoun 5.13: questions as they are really said in class (numbers joined by «و», powers and roots in words, a function
// by its letter), and lessons asked for by describing them. Every answer below was worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonByName, ownQuestion } from '../src/core/om-ask.js';
import { plainAsk } from '../src/core/om-read.js';
import { BookTalk } from '../src/renderer/book-talk.js';

const SAID = [
  ['3س زائد ص يساوي 11 وس زائد ص يساوي 5', 9, 'g9-elimination', 'x = 3، y = 2'], ['كم يساوي 3 أس 2 في 3 أس 3', 9, 'g9-order', '243'], ['64 أس ثلثين كم يطلع', 9, 'g9-frac-index', '16'], ['5 أس سالب 2 كم يكون عدد عشري', 9, 'g9-frac-index', '0.04'],
  ['بسط جذر 50', 9, 'g9-root-simple', '5√(2)'], ['اجمع جذر 12 وجذر 27', 9, 'g9-root-simple', '5√(3)'], ['كم جذر 81', 9, 'g9-powers-roots', '9'], ['2 في 10 أس 6 ضرب 3 في 10 أس 4 كم بالصيغة العلمية', 9, 'g9-standard-calc', '6 × 10^10'],
  ['إذا د س تساوي 5س ناقص 2 كم د 4', 10, 'g10-function-value', '18'], ['كم ميل المستقيم اللي يمر بالنقطة 1 و 4 والنقطة 3 و 10', 9, 'g9-gradient', '3'], ['نقطة المنتصف بين 1 و 5 وبين 7 و 9', 9, 'g9-segment', '(4، 7)'], ['وين يقطع المنحنى س تربيع ناقص 16 محور السينات', 9, 'g9-solve-quad', 'x = -4 أو x = 4'],
  ['حل 3 في س زائد 2 يساوي 21 القوس فيه س زائد 2', 9, 'g9-linear-eq', 'x = 5'], ['الوتر 17 وضلع 8 كم الضلع الثاني', 10, 'g10-pyth', '15'], ['زاوية 30 مقابلها 6 وزاوية 90 كم الضلع المقابل لها', 10, 'g10-sine-rule', '12'], ['نخلة ظلها 15 متر وعصا طولها 2 متر ظلها 5 كم طول النخلة', 9, 'g9-similar', 'x = 6'],
  ['عصا طولها 2 متر وظلها 5 متر ونخلة ظلها 15 كم طول النخلة', 9, 'g9-similar', 'x = 6'], ['متوسط 6 طلاب 12 كم مجموع درجاتهم', 10, 'g10-mean-total', '72'], ['متوسط 4 أعداد هو 9 وعندنا 7 و 8 و 10 كم العدد الناقص', 10, 'g10-mean-total', 'x = 11'], ['كم الحد العاشر في المتتالية 3 و 8 و 13 و 18', 9, 'g9-nth-term', '5n - 2؛ الحد رقم 10 = 48'],
  ['متتالية هندسية أولها 3 وأساسها 2 كم الحد الخامس', 9, 'g10-geometric', '48'], ['كم ضلع للمضلع اللي مجموع زواياه 900', 9, 'g9-polygon', '7'], ['المجموعة أ فيها 1 و 3 و 5 والمجموعة ب فيها 3 و 5 و 7 و 9 كم عنصر في التقاطع', 9, 'g9-set-ops', '2'], ['الصف فيه 28 طالب 15 يلعبوا كرة و 12 يسبحوا و 5 يسووا الاثنين كم واحد ما يسوي ولا شي', 10, 'g10-venn-prob', '6 طالب'],
  ['كيف نفك س زائد 4 في س زائد 5', 9, 'g9-expand-double', 'x^2 + 9x + 20'],
];
test('the way a question is said in class: the topic and the answer', () => {
  const off = SAID.map(([s, grade, topic, ans]) => { const r = ownQuestion(s, { grade, bare: true }); return r && r.topic === topic && r.answer === ans ? null : `${s} → ${r ? `${r.topic} = ${r.answer}` : 'none'}`; }).filter(Boolean); assert.deepEqual(off, []);
});

test('talk about who answered, two givens and two percentages are not worked out as another question', () => {
  for (const s of ['منو اللي جاوب أمس على سؤال جذر 81', 'السعر زاد 20 بالمية وبعدين نقص 20 بالمية يرجع مثل أول ولا لا', 'مبنى ظله 12 وعصا طولها 2 ظلها 3 كم ارتفاع الشجرة']) assert.equal(ownQuestion(s, { grade: 9, bare: true }), null, s);
  assert.notEqual(ownQuestion('س = ٢٫٥ وص = ٣٫٤ أوجد الحد الأعلى لحاصل ضربهم', { grade: 9 })?.topic, 'g9-elimination'); assert.match(plainAsk('كم واحد ما يسبح'), /كم واحد ما/); assert.match(plainAsk('الحد الخامس عشر'), /الحد 15/);
});

const TOLD = [
  ['اشرح لهم ليش نجمع الأسس لما نضرب خطوة خطوة', 'g9-index-laws', 'steps'], ['سو لهم قصة عن الدالة كأنها مكينة', 'g10-function-value', 'story'], ['باغي طالبين يمثلوا مستقيمين متعامدين قدام الصف', 'g9-parallel-perp', 'act'], ['ورهم المربعات على أضلاع المثلث القائم', 'g10-pyth', 'picture'],
  ['اقطع زوايا المثلث الثلاث عشان يشوفوا مجموعهن', 'g9-triangle-angles', 'hands'], ['حط الحل بالتحليل والحل بالقانون العام جنب بعض وخلهم يقارنوا', 'g10-formula', 'compare'], ['ذكرهم ليش نقلب إشارة المتباينة', 'g9-inequalities', null], ['فهمهم وش الفرق بين المتوسط والوسيط', 'g10-averages', 'compare'],
  ['ارسم لهم شجرة الاحتمالات', 'g10-tree-outcomes', 'picture'], ['خل العجلة تدور عشان يشوفوا المحيط', 'g9-circle-area', 'hands'],
];
test('a lesson asked for by describing it opens in the way he describes', () => {
  const off = TOLD.map(([s, topic, way]) => { const r = lessonByName(`خلفون ${s}`, { grade: 9 }); return r?.told && r.topic === topic && r.way === way ? null : `${s} → ${r ? `${r.topic} ${r.way}` : 'none'}`; }).filter(Boolean); assert.deepEqual(off, []);
});
test('what is another job, or has its own numbers, or two ideas, opens no lesson', () => {
  for (const s of ['سو لهم سباق المجموعات اللي تخلص أول', 'سو لهم مسابقة في الكسور', 'قول لهم يطلعوا كتاب الرياضيات ونبدا في المتباينات', 'عطهم دقيقتين وبعدين اسألهم عن الميل', 'خبرهم الفرق بين مجال الدالة ومداها', 'اشرح لهم الفرق بين التشابه والتطابق', 'كبر لهم المثلث بمعامل 3 وورهم الصورة', 'اشرح لهم هذا السؤال عن الاحتمال', 'سو لهم ورقة عمل في الاحتمال', 'اشرح لهم فيثاغورث وبعده درس الاحتمال']) assert.equal(lessonByName(s, { grade: 9 })?.told, undefined, s);
  assert.equal(lessonByName('ذكرهم ليش نقلب إشارة المتباينة', { grade: 7 }), null); // the hour is a grade 7 class
});
test('a scene he describes himself is shown as he says it, not the lesson', () => {
  const talk = new BookTalk({ lessons: { teaching: false, where: () => ({}), openKey: () => ({ ok: true }) }, bubble() {}, period: () => null }); assert.equal(talk.name('ارسم لهم شجرة الاحتمالات', { scene: 'tree' }), false);
});
