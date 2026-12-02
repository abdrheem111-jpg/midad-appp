// What the teacher says about 3D solids, understood without Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSolid } from '../src/core/solid-intents.js';

test('drawing a solid with the lesson\'s numbers', () => {
  assert.deepEqual(parseSolid('ارسم مكعب طول ضلعه ٤'), { op: 'show', solid: 'cube', dims: { a: 4 }, unit: '' });
  assert.deepEqual(parseSolid('ارسم متوازي مستطيلات ٣ في ٤ في ٥ سم'), { op: 'show', solid: 'cuboid', dims: { a: 3, b: 4, c: 5 }, unit: 'سم' });
  assert.deepEqual(parseSolid('يا خلفون ارسم اسطوانة نصف قطرها ٢ وارتفاعها ٥'), { op: 'show', solid: 'cylinder', dims: { r: 2, h: 5 }, unit: '' });
  assert.deepEqual(parseSolid('ارسم مخروط نق ٣ وارتفاعه ٤ واحسب حجمه'), { op: 'show', solid: 'cone', dims: { r: 3, h: 4 }, unit: '', formula: 'volume' });
  assert.equal(parseSolid('وريهم هرم رباعي').solid, 'square_pyramid');
  assert.equal(parseSolid('ارسم هرم ثلاثي').solid, 'triangular_pyramid');
  assert.equal(parseSolid('ارسم منشور ثلاثي طوله ٣ وارتفاعه ٦').dims.h, 6);
  assert.equal(parseSolid('ارسم منشور سداسي').solid, 'hexagonal_prism');
  assert.equal(parseSolid('ارسم كرة نصف قطرها ٣٫٥').dims.r, 3.5);
  assert.equal(parseSolid('ارسم مكعب طوله خمسه').dims.a, 5);
  assert.equal(parseSolid('ارسم مكعب وافرده').animate, 'unfold');
  assert.equal(parseSolid('ارسم اسطوانه قطرها ٦').dims.r, 3, 'a diameter is halved');
});

test('words about the solid on the screen count only while it is there; other drawings are not taken', () => {
  for (const [t, op] of [['افرد المجسم', 'unfold'], ['وريني الشبكه', 'unfold'], ['رجعه', 'fold'], ['دوره', 'spin'], ['وقف الدوران', 'stop'], ['احسب الحجم', 'formula'], ['المساحه الكليه', 'formula'], ['سكر المجسم', 'close']]) {
    assert.equal(parseSolid(t, { open: true, spinning: true })?.op, op, t);
    assert.equal(parseSolid(t), null, `${t}: nothing on the screen`);
  }
  assert.equal(parseSolid('احسب المساحة الكلية', { open: true }).formula, 'area');
  assert.equal(parseSolid('ارسم مثلث'), null);
  assert.equal(parseSolid('ارسم دائره نصف قطرها ٣'), null);
  assert.equal(parseSolid('خلاص', { open: true }), null, '«خلاص» ends a voice session, not the solid');
  assert.equal(parseSolid('افتح الوورد', { open: true }), null);
});

test('review: textbook wording keeps its numbers; a length without its number is not made up', () => {
  assert.equal(parseSolid('ارسم اسطوانة نصف قطر القاعدة ٣ وارتفاعها ٥').dims.r, 3);
  assert.equal(parseSolid('ارسم هرم رباعي طول ضلع القاعدة ٦ وارتفاعه ٤').dims.a, 6);
  assert.equal(parseSolid('ارسم اسطوانه نصف قطر قاعدتها ٣').dims.r, 3);
  const m = parseSolid('ارسم اسطوانه نصف قطرها وارتفاعها ٥');
  assert.equal(m.missing, 'نصف القطر');
  assert.equal(parseSolid('ارسم مكعب طوله ٤').missing, undefined);
  const tet = parseSolid('ارسم رباعي الاوجه طول حرفه ٤');
  assert.equal(tet.solid, 'triangular_pyramid');
  assert.ok(Math.abs(tet.dims.h - 4 * Math.sqrt(2 / 3)) < 0.01, 'the regular tetrahedron');
});

test('review: other features keep their words', () => {
  for (const t of ['اعرض الشريحه عن الهرم', 'جيب صوره هرم', 'اعرض المنشورات', 'اعرض الكره الارضيه', 'هرم ماسلو للاحتياجات', 'مكعب ٣', 'مكعب العدد ٣', 'ارسم كره القدم']) assert.equal(parseSolid(t), null, t);
  for (const t of ['وقف', 'وقفه', 'افتح', 'فك']) assert.equal(parseSolid(t, { open: true, spinning: true }), null, `${t}: Khalfoun's own word`);
  assert.equal(parseSolid('وقف الدوران', { open: true, spinning: false }), null, 'not turning: nothing to stop');
  assert.equal(parseSolid('خلاص المجسم', { open: true }).op, 'close');
});
