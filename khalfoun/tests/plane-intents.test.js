// The coordinate plane by voice, without Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlane } from '../src/core/plane-intents.js';

const O = { open: true, mode: '2d' };
test('opening the plane, 2D or 3D', () => {
  for (const t of ['افتح المستوى الإحداثي', 'ارسم المستوى الاحداثي', 'المستوى الإحداثي', 'ارسم المحاور الاحداثية']) assert.deepEqual(parsePlane(t), { op: 'open', mode: '2d' }, t);
  for (const t of ['افتح المستوى الإحداثي ثلاثي الأبعاد', 'مستوى احداثي ثلاثي الابعاد', 'ارسم المحاور ثلاثية الابعاد']) assert.deepEqual(parsePlane(t), { op: 'open', mode: '3d' }, t);
});

test('points, with negative numbers, names and 3D', () => {
  assert.deepEqual(parsePlane('حدد النقطة ٢ و ٣'), { op: 'points', points: [{ x: 2, y: 3 }], mode: '2d' });
  assert.deepEqual(parsePlane('عين النقطة أ (٢، -٣)').points, [{ x: 2, y: -3, label: 'أ' }]);
  assert.deepEqual(parsePlane('حدد النقطه سالب ٤ و ١').points, [{ x: -4, y: 1 }]);
  assert.deepEqual(parsePlane('حدد النقاط (١،٢) (٣،٤)').points, [{ x: 1, y: 2 }, { x: 3, y: 4 }]);
  assert.deepEqual(parsePlane('حدد النقطة (١، ٢، ٣)'), { op: 'points', points: [{ x: 1, y: 2, z: 3 }], mode: '3d' });
  assert.deepEqual(parsePlane('حدد النقطه ٢٫٥ و ١').points, [{ x: 2.5, y: 1 }]);
});

test('shapes and curves', () => {
  assert.deepEqual(parsePlane('ارسم مثلث رؤوسه (١،١) (٤،١) (١،٣)'), { op: 'shape', kind: 'triangle', points: [{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 1, y: 3 }] });
  assert.deepEqual(parsePlane('ارسم مربع', O), { op: 'shape', kind: 'square', points: [] });
  assert.equal(parsePlane('ارسم مربع'), null, 'a plain square with no plane: not ours (Claude draws it)');
  assert.deepEqual(parsePlane('ارسم ص = ٢س + ١', O), { op: 'function', expr: '2س + 1' });
  assert.equal(parsePlane('ارسم ص = ٢س + ١'), null, 'no plane open: the graph tool keeps it');
});

test('the four transformations, as the teacher says them', () => {
  const T = (t) => parsePlane(t, O)?.T;
  assert.deepEqual(T('اعكسه حول محور السينات'), { kind: 'reflect', line: 'x' });
  assert.deepEqual(T('اعكس الشكل حول محور الصادات'), { kind: 'reflect', line: 'y' });
  assert.deepEqual(T('اعكسه حول المستقيم ص = س'), { kind: 'reflect', line: 'y=x' });
  assert.deepEqual(T('اعكسه حول ص يساوي سالب س'), { kind: 'reflect', line: 'y=-x' });
  assert.deepEqual(T('اعكسه حول نقطة الأصل'), { kind: 'reflect', line: 'origin' });
  assert.deepEqual(T('اعكسه حول المستقيم س = ٢'), { kind: 'reflect', line: { x: 2 } });
  assert.deepEqual(T('دوره ٩٠ درجة'), { kind: 'rotate', angle: 90 });
  assert.deepEqual(T('دوره ٩٠ درجة مع عقارب الساعة'), { kind: 'rotate', angle: -90 });
  assert.deepEqual(T('دوره ١٨٠ درجه حول النقطه ١ و ١'), { kind: 'rotate', angle: 180, center: { x: 1, y: 1 } });
  assert.deepEqual(T('دوره ربع لفه'), { kind: 'rotate', angle: 90 });
  assert.deepEqual(T('كبره بمعامل ٢'), { kind: 'dilate', k: 2 });
  assert.deepEqual(T('كبره مرتين'), { kind: 'dilate', k: 2 });
  assert.deepEqual(T('صغره للنص'), { kind: 'dilate', k: 0.5 });
  assert.deepEqual(T('صغره بمعامل ٢'), { kind: 'dilate', k: 0.5 });
  assert.deepEqual(T('اسحبه ٣ يمين و ٢ فوق'), { kind: 'translate', dx: 3, dy: 2 });
  assert.deepEqual(T('حركه ٤ وحدات لليسار'), { kind: 'translate', dx: -4, dy: 0 });
  assert.deepEqual(T('انسحاب (٣، -٢)'), { kind: 'translate', dx: 3, dy: -2 });
});

test('words of other features stay theirs; follow-ups only while the plane is open', () => {
  for (const t of ['اعكسه حول محور السينات', 'دوره ٩٠ درجه', 'كبره مرتين', 'اسحبه ٣ يمين', 'رجعه', 'سكر المستوى']) assert.equal(parsePlane(t), null, t);
  for (const t of ['كبر الجواب', 'حرك الخطوات يمين', 'دوره', 'كبره', 'افتح الوورد']) assert.equal(parsePlane(t, O), null, t);
  assert.equal(parsePlane('ارسم مثلث', O).kind, 'triangle', 'with the plane open, a triangle goes on it');
  assert.deepEqual(parsePlane('رجعه', O), { op: 'undo' });
  assert.deepEqual(parsePlane('امسح المستوى', O), { op: 'clear' });
  assert.deepEqual(parsePlane('سكر المستوى الاحداثي', O), { op: 'close' });
});

test('review: clockwise said every way, the shape named, «ص = -س» typed, number words with «و», and other features keep their words', () => {
  const T = (t) => parsePlane(t, O)?.T;
  for (const t of ['دوره ٩٠ درجه باتجاه عقارب الساعه', 'دوره ٩٠ درجه في اتجاه حركة عقارب الساعة', 'دوره ٩٠ درجه مع اتجاه حركه عقارب الساعه']) assert.equal(T(t).angle, -90, t);
  assert.equal(T('دوره ٩٠ درجه عكس عقارب الساعه').angle, 90);
  assert.deepEqual(T('اعكس المثلث حول محور السينات'), { kind: 'reflect', line: 'x' });
  assert.deepEqual(T('دور المثلث ٩٠ درجه'), { kind: 'rotate', angle: 90 });
  assert.deepEqual(T('كبر المثلث بمعامل ٢'), { kind: 'dilate', k: 2 });
  assert.deepEqual(T('اعكسه حول ص = -س'), { kind: 'reflect', line: 'y=-x' });
  assert.deepEqual(parsePlane('حدد النقطه اثنين وثلاثه').points, [{ x: 2, y: 3 }]);
  assert.equal(parsePlane('امسح الرسم', O), null, '«امسح الرسم» clears everything (not only the plane)');
  assert.equal(parsePlane('انقل الجواب ٢ يمين', O), null);
  assert.equal(parsePlane('ارسم مربع طوله ٤'), null, 'a drawing for Claude, not a plane');
  assert.equal(parsePlane('ارسم مربع ضلعه ٥ سم'), null);
});
