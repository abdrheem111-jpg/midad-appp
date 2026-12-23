// 5.18: any colour he names, and his orders for the pen on the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hexOf, findColour, readColour, colourValue, colourId, edgeFor, brightness, sameFamily, shadeOf, shadeAsked } from '../src/core/colours.js';
import { parseOrder, cleanStep, stepText, flyStep } from '../src/core/pilot.js';
import { recognize } from '../src/core/intents.js';
import { normalize } from '../src/core/arabic.js';
import { createInkOrders } from '../src/renderer/ink-orders.js';
import { cleanSketch } from '../src/core/math-sketch.js';

const named = { named: true };
const one = (t, ctx = named) => { const o = parseOrder(t, ctx); return o && !o.rest && o.steps.length === 1 ? o.steps[0] : o; };
const near = (hex, want) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const [a, b] = [p(hex), p(want)]; return Math.hypot(...a.map((v, i) => v - b[i])) < 60; };

test('a colour in his words: names, shades, two together, the colour of a thing, codes and English', () => {
  assert.equal(hexOf('أحمر'), '#E63946'); assert.equal(hexOf('red'), '#E63946'); assert.equal(hexOf('الحمراء'), '#E63946');
  for (const [t, want] of Object.entries({ 'عنابي': '#7B1E3A', 'فستقي': '#93C572', 'كحلي': '#14284B', 'تركوازي': '#17A2B0', 'لون البحر': '#006994', 'مثل لون السماء': '#4FC3F7', 'أصفر ليموني': '#C0D62B', '#ff8800': '#FF8800', '#f80': '#FF8800', 'hot pink': '#FF69B4', 'light blue': '#ADD8E6', 'بينك': '#F06292', 'فسفوري': '#C6FF00' })) assert.equal(hexOf(t), want, t);
  assert.ok(brightness(hexOf('أزرق فاتح')) > brightness(hexOf('أزرق'))); assert.ok(brightness(hexOf('أزرق غامق')) < brightness(hexOf('أزرق')));
  assert.ok(brightness(hexOf('أزرق غامق مرة')) < brightness(hexOf('أزرق غامق'))); assert.ok(brightness(hexOf('أزرق غامق شوي')) > brightness(hexOf('أزرق غامق')));
  assert.ok(near(hexOf('أخضر مايل للأزرق'), '#258C7F')); assert.ok(near(hexOf('بين الأحمر والأصفر'), '#ED7F3B'));
  for (const t of ['مرحبا', 'لون', 'كشمش', '', null, 'الدرس', 'red dog', '120 x']) assert.equal(hexOf(t), null, String(t));
  assert.equal(colourValue('blue'), 'blue'); assert.equal(colourValue('أزرق'), 'blue'); assert.equal(colourValue('فستقي'), '#93C572'); assert.equal(colourId('#93C572'), null);
  assert.equal(readColour(['احمر', 'غامق', 'كبير']).used, 2);
});

test('the colour is found only where he says it as a colour; pale colours get a dark edge', () => {
  const f = (t) => findColour(normalize(t).split(' '));
  assert.equal(f('أحب اللون الأحمر'), null); assert.equal(f('مرحبا في البيت'), null);
  assert.deepEqual([f('مرحبا باللون الأزرق الفاتح').from, f('مرحبا باللون الأزرق الفاتح').to], [1, 4]);
  assert.equal(f('مرحبا بلون البحر').hex, '#006994'); assert.equal(f('كل كلمة بلون').many, true); assert.equal(f('بألوان مختلفة').many, true);
  assert.match(edgeFor('#F4C430'), /^rgba\(24/); assert.match(edgeFor('#1D70B8'), /^rgba\(255/);
  assert.ok(sameFamily('#93C572', '#2A9D5C')); assert.ok(!sameFamily('#93C572', '#F4C430'));
  assert.ok(brightness(shadeOf('#1D70B8', shadeAsked(['اغمق']))) < brightness('#1D70B8')); assert.equal(shadeAsked(['مرحبا']), null);
});

test('writing on the screen, in the colour, size and place he says', () => {
  assert.deepEqual(one('اكتب على الشاشة السلام عليكم باللون الأحمر'), { op: 'ink', do: 'write', text: 'السلام عليكم', color: '#E63946' });
  assert.deepEqual(one('اكتب بالأزرق الفاتح على الشاشة أهلا وسهلا').text, 'أهلا وسهلا');
  assert.deepEqual(one('اكتب أهلا بالطلاب على الشاشة بخط كبير وبلون عنابي'), { op: 'ink', do: 'write', text: 'أهلا بالطلاب', color: '#7B1E3A', size: 1.7 });
  assert.equal(one('اكتب في الشاشة ٢س + ٣ = ١١ بالأخضر').text, '٢س + ٣ = ١١');
  assert.equal(one('اكتب على الشاشة فوق يمين كلمة الواجب باللون البرتقالي').at, 'top-right');
  assert.equal(one('اكتب أحب اللون الأحمر على الشاشة').text, 'أحب اللون الأحمر');
  assert.equal(one('اكتب على الشاشة ممنوع الكلام كل كلمة بلون').many, true);
  assert.deepEqual(one('حط على الشاشة كلمة استراحة بلون ذهبي كبيرة'), { op: 'ink', do: 'write', text: 'استراحة', color: '#C9962C', size: 1.7 });
  // what has to be found or made is the mind's, and what is for a pupil is nobody's
  for (const t of ['اكتب الجواب على الشاشة بالأحمر', 'اكتب على الشاشة ملخص الدرس', 'اكتب على الشاشة قانون مساحة الدائرة', 'اكتب اسمك على الشاشة بالأزرق']) assert.equal(parseOrder(t, named), null, t);
  assert.equal(parseOrder('اكتب مرحبا بالأحمر', {}), null); // in class, without his name
});

test('two parts, and what comes right after: «خلها حمرا», «أغمق», «حطها فوق», «امسحها»', () => {
  const o = parseOrder('اكتب على الشاشة مرحبا بالأحمر وارسم قلب وردي', named);
  assert.deepEqual(o.steps.map((s) => s.do), ['write', 'shape']); assert.equal(o.rest, '');
  const after = { named: true, recent: true, lastOp: 'ink', ink: true };
  assert.deepEqual(one('خلها حمرا', after), { op: 'ink', do: 'colour', which: 'last', color: '#E63946' });
  assert.equal(one('خله أغمق', after).shade.way, 'dark'); assert.equal(one('غير لون الكتابة لبنفسجي فاتح', after).which, 'text');
  assert.deepEqual(one('غير الأحمر إلى أزرق', after), { op: 'ink', do: 'colour', which: '#E63946', color: '#1D70B8' });
  assert.equal(one('كبرها شوي', after).factor, 1.2); assert.equal(one('حطها فوق', after).at, 'top'); assert.equal(one('امسحها', after).do, 'erase'); assert.equal(one('تراجع', after).do, 'erase');
  assert.equal(one('امسح آخر شي كتبته', after).which, 'text');
  // with nothing on the screen, or after something else, these keep their old meaning
  assert.deepEqual(one('كبرها شوي', { named: true, recent: true, lastOp: 'format' }), { op: 'format', fmt: 'grow' });
  assert.deepEqual(one('لون الخط أحمر', named), { op: 'format', fmt: 'color', value: 'red' });
  assert.equal(one('تراجع', named).key, 'undo'); assert.equal(one('سكر الوورد', after).op, 'close');
});

test('shapes and marks in any colour; Office colours too', () => {
  assert.deepEqual(one('ارسم ٣ نجوم صفرا كبيرة على الشاشة'), { op: 'ink', do: 'shape', shape: 'star', count: 3, color: '#F4C430', size: 1.7 });
  assert.equal(one('ارسم مربع بلون البحر في نص الشاشة').color, '#006994');
  assert.deepEqual(one('حوط كلمة الكسور بالأخضر'), { op: 'ink', do: 'mark', mark: 'circle', text: 'الكسور', color: '#2A9D5C' });
  assert.equal(one('حط خط أحمر تحت كلمة الناتج').mark, 'underline'); assert.equal(one('ظلل كلمة مساحة بالوردي').mark, 'highlight');
  assert.equal(one('ارسم مثلث قائم الزاوية أبعاده ٣ و٤ على الشاشة'), null);
  assert.deepEqual(one('لون الخط أزرق غامق'), { op: 'format', fmt: 'color', value: hexOf('أزرق غامق') });
  assert.deepEqual(one('اكتب مرحبا باللون الأحمر'), { op: 'type', text: 'مرحبا', color: '#E63946' });
  assert.deepEqual(flyStep({ do: 'format', what: 'عنابي' }), { op: 'format', fmt: 'color', value: '#7B1E3A' }); assert.deepEqual(flyStep({ do: 'format', what: '20' }), { op: 'format', fmt: 'size', value: 20 });
  assert.deepEqual(recognize('خلي القلم أزرق غامق').slots.color, hexOf('أزرق غامق')); assert.equal(recognize('قلم فستقي').slots.color, '#93C572'); assert.equal(recognize('القلم رفيع').slots.width, 3);
  assert.equal(cleanSketch([{ type: 'point', x: 1, y: 1, color: 'أخضر زيتي' }], { pt: (x, y) => ({ x, y }), len: (v) => v })[0].color, '#6B7B2A');
});

test('the door takes only its own fields', () => {
  assert.equal(cleanStep({ op: 'ink', do: 'run' }), null); assert.equal(cleanStep({ op: 'ink', do: 'write' }), null);
  assert.deepEqual(cleanStep({ op: 'ink', do: 'write', text: 'س', color: 'nothing', at: 'javascript:', size: 9999, extra: 1 }), { op: 'ink', do: 'write', text: 'س' });
  assert.equal(cleanStep({ op: 'ink', do: 'colour', which: 'last' }), null); assert.match(stepText({ op: 'ink', do: 'write', text: 'مرحبا' }), /على الشاشة/);
});

function fakeInk() {
  const ink = {
    w: 1366, h: 768, items: [], pointer: { x: 100, y: 90 }, usedAt: -1e9,
    write: (text, o) => { const it = { kind: 'text', text, ...o, x: o.at?.x ?? 683, y: o.at?.y ?? 138, w: text.length * o.size * 0.5, h: o.size }; ink.items.push(it); return it; },
    draw: (o) => { const l = Array.from({ length: o.count }, () => ({ kind: 'shape', ...o })); ink.items.push(...l); return l; },
    mark: (b, o) => { const l = b.map((x) => ({ kind: 'mark', ...x, ...o })); ink.items.push(...l); return l; },
    bind() {}, keepIn() {}, boxOf: (l) => ({ x: l[0].x - l[0].w / 2, y: l[0].y - l[0].h / 2, w: l[0].w, h: l[0].h }),
    recolor: (which, c) => { const it = ink.items.at(-1); if (!it) return 0; it.color = typeof c === 'function' ? c(it.color) : c; return 1; },
    resizeItems: () => ink.items.length, moveItems: () => ink.items.length, erase: () => ink.items.splice(-1).length,
  };
  return ink;
}

test('the page does it: an empty place when it is known in time, the next line under it, honest when there is nothing', async () => {
  const ink = fakeInk(); let asked = 0; let t = 0;
  const state = { ok: true, state: { rtl: true, items: [{ id: 'p1', kind: 'text', ob: { x: 0, y: 0, w: 1366, h: 300 } }] } };
  const o = createInkOrders({ ink, digits: () => 'arabic', now: () => t, screenState: async () => { asked += 1; return state; }, find: async (w) => (w === 'الكسور' ? [{ x: 5, y: 5, w: 50, h: 20 }] : []) });
  assert.deepEqual(await o.do({ op: 'ink', do: 'colour', which: 'last', color: '#E63946' }), { ok: false, handOff: true, why: 'nothing_there' });
  assert.equal((await o.do({ op: 'ink', do: 'write', text: 'مرحبا', color: '#7B1E3A' })).ok, true);
  assert.ok(ink.items[0].y > 300, `written over the page's text: ${ink.items[0].y}`); assert.equal(ink.items[0].color, '#7B1E3A');
  t = 5000; await o.do({ op: 'ink', do: 'write', text: 'ثانية' });
  assert.ok(ink.items[1].y > ink.items[0].y); assert.equal(ink.items[1].color, '#7B1E3A'); assert.equal(asked, 1); // the same pen, straight under it
  await o.do({ op: 'ink', do: 'write', text: 'عند الماوس', at: 'mouse' }); assert.equal(ink.items[2].x, 100);
  assert.equal((await o.do({ op: 'ink', do: 'mark', text: 'الكسور', mark: 'circle' })).ok, true); assert.equal((await o.do({ op: 'ink', do: 'mark', text: 'غيره', mark: 'circle' })).why, 'not_found');
  const slow = createInkOrders({ ink: fakeInk(), digits: () => 'arabic', screenState: () => new Promise(() => {}), later: (f) => f() });
  assert.equal((await slow.do({ op: 'ink', do: 'write', text: 'مرحبا' })).ok, true); // a page that does not answer never holds him up
});
