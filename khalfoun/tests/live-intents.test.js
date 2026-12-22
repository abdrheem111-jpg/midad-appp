// Khalfoun 3.16: the live explanations by voice, offline (core/live-intents.js). The sentences are
// the way the teacher says them in class (and how speech recognition writes them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLiveRequest, liveControl, cardOrder, closesIt } from '../src/core/live-intents.js';
import { normalize } from '../src/core/arabic.js';
import { buildScene } from '../src/core/live-scenes.js';

const R = (t) => parseLiveRequest(t);

test('an equation on the balance', () => {
  for (const t of ['اشرح لي حل ٢س + ٣ = ١١ بالميزان', 'اشرح حل 2س+3=11 بالميزان', 'حل ٢س + ٣ = ١١ بالميزان', 'يا خلفون اشرح ٢س + ٣ = ١١ على الميزان', 'اشرح بالميزان ٢س + ٣ = ١١', 'وريهم ٢س + ٣ = ١١ بالكفتين']) {
    const r = R(t);
    assert.equal(r?.kind, 'balance', t);
    assert.equal(r.equation.replace(/\s/g, ''), '2س+3=11', t);
  }
  assert.equal(R('اشرح لي حل اثنين س زائد ثلاثه يساوي احدعش بالميزان').equation.replace(/\s/g, ''), '2س+3=11');
  assert.equal(R('اشرح المعادلات بالميزان').kind, 'balance');
  assert.ok(R('اشرح المعادلات بالميزان').equation, 'a default example');
});

test('fractions with bread', () => {
  assert.deepEqual(R('اشرح الكسور بالخبز'), { kind: 'fraction', data: { n: 3, d: 4 } });
  assert.deepEqual(R('اشرح ٣/٤ بالخبز'), { kind: 'fraction', data: { n: 3, d: 4 } });
  assert.deepEqual(R('اشرح ثلاث ارباع بالخبزه'), { kind: 'fraction', data: { n: 3, d: 4 } });
  assert.deepEqual(R('اشرح ١/٥ + ٢/٥ بالخبز'), { kind: 'fraction', data: { n: 1, d: 5, add: 2 } });
  assert.deepEqual(R('اشرح الكسر ٢ على ٣ بالبيتزا'), { kind: 'fraction', data: { n: 2, d: 3 } });
});

test('multiplication with dates, the number line, place value, percent, area', () => {
  assert.deepEqual(R('اشرح ٣ × ٤ بالتمر'), { kind: 'array', data: { rows: 3, cols: 4 } });
  assert.deepEqual(R('اشرح الضرب بالتمر'), { kind: 'array', data: { rows: 3, cols: 4 } });
  assert.deepEqual(R('اشرح ٥ في ٦ بالتمرات'), { kind: 'array', data: { rows: 5, cols: 6 } });
  assert.deepEqual(R('اشرح ٥ - ٨ على خط الاعداد'), { kind: 'numberline', data: { start: 5, steps: [-8] } });
  assert.deepEqual(R('اشرح سالب ٣ زائد ٧ على خط الأعداد'), { kind: 'numberline', data: { start: -3, steps: [7] } });
  assert.deepEqual(R('اشرح −٣ + ٧ − ٢ بخط الاعداد'), { kind: 'numberline', data: { start: -3, steps: [7, -2] } });
  assert.deepEqual(R('اشرح القيمة المنزلية للعدد ٣٤٥'), { kind: 'place', data: { n: 345 } });
  assert.deepEqual(R('اشرح ٣٤٥ بالحزم'), { kind: 'place', data: { n: 345 } });
  assert.deepEqual(R('اشرح ٢٥٪ من ٨٠ بالكاس'), { kind: 'percent', data: { p: 25, of: 80 } });
  assert.deepEqual(R('اشرح النسبه المئويه ٤٠ بالمية'), { kind: 'percent', data: { p: 40 } });
  assert.deepEqual(R('اشرح مساحة متوازي الأضلاع'), { kind: 'area', data: { shape: 'parallelogram', b: 6, h: 4 } });
  assert.deepEqual(R('اشرح مساحه المثلث قاعدته ٨ وارتفاعه ٥'), { kind: 'area', data: { shape: 'triangle', b: 8, h: 5 } });
  assert.deepEqual(R('اشرح مساحة المستطيل ٥ في ٣'), { kind: 'area', data: { shape: 'rect', b: 5, h: 3 } });
});

test('a word problem acted as a story', () => {
  const r = R('اشرح القصة: عند أحمد ٥ تمرات وأعطى سالم ٢');
  assert.equal(r.kind, 'story');
  assert.deepEqual(r.data.actors, ['أحمد', 'سالم']);
  assert.equal(r.data.start, 5); assert.equal(r.data.item, 'تمرات');
  assert.deepEqual(r.data.events, [{ op: 'give', n: 2, to: 1 }]);
  const e = R('اشرح المسأله بقصه عند مريم ٨ حلاوه واكلت ٣');
  assert.deepEqual(e.data.events, [{ op: 'eat', n: 3 }]);
  assert.deepEqual(R('اشرح بقصة: عند خالد ٤ كرات واشترى ٣').data.events, [{ op: 'buy', n: 3 }]);
  for (const t of ['اشرح القصة: عند أحمد ٥ تمرات وأعطى سالم ٢', 'اشرح المسأله بقصه عند مريم ٨ حلاوه واكلت ٣']) assert.ok(buildScene(R(t).kind, R(t).data).ok, t);
});

test('every request builds a scene that works', () => {
  for (const t of ['اشرح لي حل ٢س + ٣ = ١١ بالميزان', 'اشرح الكسور بالخبز', 'اشرح ٣ × ٤ بالتمر', 'اشرح ٥ - ٨ على خط الاعداد', 'اشرح ٣٤٥ بالحزم', 'اشرح ٢٥٪ من ٨٠ بالكاس', 'اشرح مساحة متوازي الأضلاع']) {
    const r = R(t);
    const s = buildScene(r.kind, r.kind === 'balance' ? { equation: r.equation } : r.data);
    assert.ok(s.ok, `${t}: ${s.error}`);
  }
});

test('not ours: ordinary maths and other commands go on as before', () => {
  for (const t of ['حل ٢س + ٣ = ١١', 'اشرح لي حل س² = ٩', 'افتح الحاسبة', 'اشرح الدرس', 'ارسم مكعب طوله ٣', 'كمل', 'خبز']) assert.equal(R(t), null, t);
});

test('5.13: explaining an equation is his own hands on the big board; «بالميزان» keeps the scale', () => {
  assert.deepEqual(R('اشرح لي حل ٢س + ٣ = ١١'), { kind: 'equation', equation: '2س + 3 = 11' });
  assert.equal(R('اشرح لي حل ٢س + ٣ = ١١ بالميزان').kind, 'balance');
});

test('controls while a scene plays (normalized like the rest of the brain)', () => {
  const C = (t) => liveControl(normalize(t));
  for (const t of ['كمل', 'التالي', 'بعدين', 'الخطوه الجايه', 'كمل يا خلفون']) assert.equal(C(t), 'next', t);
  for (const t of ['رجع', 'ارجع', 'السابق', 'رجع خطوه']) assert.equal(C(t), 'back', t);
  for (const t of ['عيد', 'عيدها', 'مره ثانيه', 'عيد الحركه']) assert.equal(C(t), 'replay', t);
  for (const t of ['عيد من البدايه', 'من الاول', 'ابدا من جديد']) assert.equal(C(t), 'restart', t);
  for (const t of ['أسرع', 'اسرع شوي', 'بسرعه']) assert.equal(C(t), 'faster', t);
  for (const t of ['أبطأ', 'ابطا', 'شوي شوي', 'على مهلك', 'بشويش']) assert.equal(C(t), 'slower', t);
  for (const t of ['وقف', 'لحظه', 'استنى', 'وقف شوي']) assert.equal(C(t), 'pause', t);
  for (const t of ['سكر الشرح', 'خلاص الشرح', 'سكر الميزان', 'اقفل الشرح']) assert.equal(C(t), 'close', t);
  for (const t of ['افتح الحاسبة', 'حل ٢س + ٣ = ١١', 'وقف الدوران']) assert.equal(C(t), null, t);
});

test('5.14: one sentence for the open card and the computer: each part goes where it belongs', () => {
  const P = (t, c = { playing: true, it: true }) => cardOrder(t, c)?.map((p) => p.op || p.text) ?? null;
  assert.deepEqual(P('سكر الشرح وافتح الوورد'), ['close', 'افتح الوورد']);
  assert.deepEqual(P('وقف الشرح وافتح الباوربوينت'), ['pause', 'افتح الباوربوينت']);
  assert.deepEqual(P('رجع خطوة وعيدها'), ['back', 'replay']); // (to the program behind it «رجع خطوة» is Ctrl+Z)
  assert.deepEqual(P('افتح الوورد وكمل الشرح'), ['افتح الوورد', 'next']);
  assert.deepEqual(P('خلاص الشرح ثم اكتب ٢س + ٣ = ١١'), ['close', 'اكتب ٢س + ٣ = ١١']);
  assert.deepEqual(P('سكرها وافتح الوورد'), ['close', 'افتح الوورد']);
  assert.equal(P('سكرها وافتح الوورد', { playing: true, it: false }), null); // a program came up last: the pilot's
  // words he wants written, a whole order, a lone card word and other sentences are not cut
  for (const t of ['افتح المفكرة واكتب مرحبا وكمل', 'افتح المفكرة واكتب مرحبا', 'كمل', 'كمل وخلصنا', 'اشرح دورة الماء', 'اكتب ٢ + ٣ وارجع']) assert.equal(P(t), null, t);
  for (const t of ['سكرها', 'سكره', 'اقفلها', 'يا خلفون سكرها']) assert.ok(closesIt(normalize(t)), t);
  for (const t of ['سكر الوورد', 'سكر النافذة', 'شيلها', 'طفيها']) assert.ok(!closesIt(normalize(t)), t);
});
