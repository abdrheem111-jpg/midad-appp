// The full review of 5.12: his orders through the whole road (tests/orders-road.mjs), not the reader alone.
// The rule behind all of them: never a wrong thing done alone. A sentence in doubt goes to Claude whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { road, done, acts, NAMED, SESSION } from './orders-road.mjs';
import { parseOrder } from '../src/core/pilot.js';
import { worthAPlan } from '../src/core/quick-plan.js';

/** Every sentence of the list that did something, with what it did. */
async function wrong(list, o) { const out = []; for (const t of list) { const d = await done(t, o); if (d) out.push(`${t} → ${d}`); } return out; }
const RECENT = { opts: SESSION, first: 'افتح الوورد' };

// ---------------------------------------------------------------- ORDERS-1

test('«لا تسكر الوورد» is never done, by name or within 25 s of an order', async () => {
  const no = ['لا تسكر الوورد', 'لا تسكره', 'لا تحفظ', 'لا تحذف الشريحة', 'لا تقفل المتصفح', 'لا تكتم الصوت', 'لا توقف العرض', 'لا عاد تسكر الوورد', 'لاتسكر الوورد', 'لا لا تسكر الوورد', 'يا خلفون لا تسكر الوورد', 'لا يا خلفون لا تسكر الوورد',
    'ممكن لا تسكر الوورد', 'أبغاك لا تسكر الوورد', 'لا أبغاك تسكر الوورد', 'لا نسكر الوورد الحين', 'لا أحد يسكر الوورد', 'لا تسكرون الوورد', 'خل الوورد لا تسكره', 'لا تتراجع', 'لا تفتح الوورد افتح الإكسل', 'لا تنسى تحفظ الملف'];
  assert.deepEqual(await wrong(no), []);
  assert.deepEqual(await wrong(no, RECENT), []);
});

test('a sentence that forbids goes to Claude whole, not to the quick plan', async () => {
  assert.deepEqual(await road().say('لا تسكر الوورد'), ['CLAUDE «لا تسكر الوورد»']);
  assert.equal(worthAPlan('لا تسكر الوورد'), false);
  assert.equal(parseOrder('ممكن لا تفتح الواتساب', NAMED), null); // (the live words are read here too)
});

test('«لا» before an order is still a correction', async () => {
  assert.equal(await done('لا، افتح الإكسل'), 'PC open(app=excel)');
  assert.equal(await done('لا، تراجع'), 'PC key(key=undo)');
  assert.equal(await done('لا تبويب جديد'), 'PC key(key=new_tab)');
  assert.equal(await done('لا نزل الصفحة'), 'PC key(key=page_down)');
  assert.equal(await done('لا قصدي افتح البوربوينت'), 'PC open(app=powerpoint)');
});

// ---------------------------------------------------------------- ORDERS-2 and N1

test('a bare «امسحها», «شيله», «سكره», «اللي بعده» to a pupil deletes, closes and hides nothing', async () => {
  const it = ['امسحها', 'امسحه', 'شيلها', 'شيله', 'احذفها', 'طيره', 'خلاص امسحها', 'نزلها', 'خوزه', 'الغها', 'خلصها', 'امسحها وعيدها', 'اللي بعده', 'اللي بعدها', 'بعدها', 'امسحها يا أحمد', 'طفيها'];
  for (const first of ['روح لشريحة ٧', 'افتح ملف الدرس', 'افتح الكتاب صفحة ٢٠', 'خل الخط ٢٤']) assert.deepEqual(await wrong(it, { opts: SESSION, first }), [], first);
  const close = ['سكره', 'سكرها', 'اقفلها', 'قفله', 'صكه', 'بندها', 'طفيها'];
  assert.deepEqual(await wrong(close, { opts: SESSION }), []);
  for (const first of ['روح لشريحة ٧', 'افتح الكتاب صفحة ٢٠', 'خل الخط ٢٤']) assert.deepEqual(await wrong(close, { opts: SESSION, first }), [], first);
});

test('a slide is never deleted on «ها» alone, with his name neither', async () => {
  for (const t of ['امسحها', 'شيله', 'نزلها']) assert.equal(await done(t, { first: 'روح لشريحة ٧' }), '', t);
  assert.deepEqual(parseOrder('خوز الشريحة', { named: true, recent: true })?.steps, [{ op: 'office', do: 'delete_slide' }]);
});

test('«سكره» just after a window was opened, «كبرها» after a page, and by name, are his', async () => {
  assert.equal(await done('سكره', RECENT), 'PC window(do=close)');
  assert.equal(await done('صغرها', RECENT), 'PC window(do=minimize)');
  assert.equal(await done('كبرها', { opts: SESSION, first: 'افتح الكتاب صفحة ٢٠' }), 'PC key(key=zoom_in)');
  assert.equal(await done('سكره'), 'PC window(do=close)');
  assert.equal(await done('افتح المفكرة وسكرها', { opts: SESSION }), 'PC open(app=notepad) > PC window(do=close)');
});
