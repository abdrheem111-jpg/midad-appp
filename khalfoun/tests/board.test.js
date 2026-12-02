// The lesson board: layouts, moving things, the results memory (chained questions), the voice
// phrases and what changed between two steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../src/core/arabic.js';
import {
  createBoard, addObject, setLayout, moveDir, moveTo, resize, setFlag, hitTest, overlaps, zoneFor, serialize,
  inkTransform, shapesBox, findTarget, nudge, LAYOUT_NAMES, KHALFOUN_CORNER, RAIL, snapRect, toPixels,
} from '../src/core/board-model.js';
import { ResultsMemory, parseRef, valuesOf, substitute, withLastAnswer, labelOf, mathOf } from '../src/core/results-memory.js';
import { parseBoard, targetOf } from '../src/core/board-intents.js';
import { diffSteps, mathTokens, stepLines } from '../src/core/step-diff.js';
import { mathDeck } from '../src/core/math-deck.js';

const inside = (r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= 1.0001 && r.y + r.h <= 1.0001;

test('every layout: zones inside the screen, apart from each other, clear of Khalfoun and the rail', () => {
  for (const name of LAYOUT_NAMES.filter((n) => n !== 'free')) {
    for (const mirrored of [false, true]) {
      const zones = ['question', 'steps', 'answer'].map((k) => zoneFor(name, k, mirrored)).filter(Boolean);
      for (const z of zones) {
        assert.ok(inside(z), `${name} zone off screen`);
        assert.ok(!overlaps(z, KHALFOUN_CORNER), `${name} covers Khalfoun`);
        assert.ok(!overlaps(z, RAIL), `${name} covers the rail`);
        assert.ok(z.y >= 0.1, `${name} under the status strip`);
      }
      for (let i = 0; i < zones.length; i += 1) for (let j = i + 1; j < zones.length; j += 1) assert.ok(!overlaps(zones[i], zones[j]), `${name}: zones overlap`);
    }
  }
  // the question reads first: on the right (Arabic), unless mirrored
  assert.ok(zoneFor('split', 'question').x > zoneFor('split', 'steps').x);
  assert.ok(zoneFor('split', 'question', true).x < zoneFor('split', 'steps', true).x);
  assert.ok(zoneFor('three', 'question').x > zoneFor('three', 'steps').x && zoneFor('three', 'steps').x > zoneFor('three', 'answer').x);
  assert.equal(zoneFor('free', 'steps'), null);
});

test('objects take their zone, keep a place the teacher gave them, and come back home in the free layout', () => {
  const st = createBoard();
  const steps = addObject(st, { id: 'steps', kind: 'steps', home: { x: 0.3, y: 0.1, w: 0.4, h: 0.5 } });
  assert.deepEqual(steps.rect, { x: 0.3, y: 0.1, w: 0.4, h: 0.5 }); // free: where it was drawn
  setLayout(st, 'three');
  assert.deepEqual(steps.rect, zoneFor('three', 'steps'));
  addObject(st, { id: 'question', kind: 'question' });
  assert.deepEqual(findTarget(st, 'question').rect, zoneFor('three', 'question'));
  // «حرك الخطوات يمين»: the question is to the right → they swap
  moveDir(st, 'steps', 'right');
  assert.deepEqual(steps.rect, zoneFor('three', 'question'));
  assert.deepEqual(findTarget(st, 'question').rect, zoneFor('three', 'steps'));
  // re-added (a new solution) it stays where he put it
  addObject(st, { id: 'steps', kind: 'steps', home: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 } });
  assert.deepEqual(steps.rect, zoneFor('three', 'question'));
  // nothing that way: it slides
  const before = steps.rect.x;
  moveDir(st, 'steps', 'right');
  assert.ok(steps.rect.x >= before && inside(steps.rect));
  setLayout(st, 'free');
  assert.deepEqual(steps.rect, { x: 0.2, y: 0.2, w: 0.3, h: 0.3 });
});

test('resize, pin, hide, drag with snapping, hit test, and a saved board comes back the same', () => {
  const st = createBoard();
  setLayout(st, 'focus');
  const a = addObject(st, { id: 'answer', kind: 'answer' });
  const w0 = a.rect.w;
  resize(st, 'answer', 1.25);
  assert.ok(a.rect.w > w0 && inside(a.rect));
  setFlag(st, 'answer', 'pinned', true);
  setLayout(st, 'three');
  assert.notDeepEqual(a.rect, zoneFor('three', 'answer')); // pinned stays
  setFlag(st, 'answer', 'hidden', true);
  assert.equal(findTarget(st, 'answer'), null);
  setFlag(st, 'answer', 'hidden', false);
  const q = addObject(st, { id: 'question', kind: 'question' });
  // dropped near a zone: snaps into it
  const z = zoneFor('three', 'steps');
  moveTo(st, 'question', { ...z, x: z.x + 0.02, y: z.y - 0.01 });
  assert.deepEqual(q.rect, z);
  // dragged off screen: clamped
  moveTo(st, 'question', { x: 0.9, y: 0.95, w: 0.3, h: 0.3 });
  assert.ok(inside(q.rect));
  nudge(st, 'question', -0.02, 0);
  assert.ok(inside(q.rect));
  assert.equal(hitTest(st, q.rect.x + 0.01, q.rect.y + 0.01).id, 'question');
  assert.equal(hitTest(st, 0.005, 0.99), null);
  const back = createBoard(JSON.parse(JSON.stringify(serialize(st))));
  assert.deepEqual(serialize(back), serialize(st));
  // junk in the saved file is dropped
  assert.equal(createBoard({ objects: [{ id: 5, kind: 'x' }, null] }).objects.length, 0);
  assert.deepEqual(snapRect({ x: 0.5, y: 0.5, w: 0.1, h: 0.1 }, 'free'), { x: 0.5, y: 0.5, w: 0.1, h: 0.1 });
});

test('ink drawn in one place is shown in another with one even scale; boxes round drawings', () => {
  const t = inkTransform({ x: 0.25, y: 0.1, w: 0.5, h: 0.6 }, { x: 0.15, y: 0.11, w: 0.25, h: 0.73 }, 1000, 500);
  assert.equal(t.s, 0.5);
  assert.equal(t.ox, 500); assert.equal(t.oy, 200);
  assert.equal(t.dx, 275 - 500); // centres line up
  const box = shapesBox([{ type: 'text', x: 500, y: 100, text: '2x = 8', size: 40 }, { type: 'line', x1: 100, y1: 300, x2: 900, y2: 300 }], 1000, 500);
  assert.ok(box.x < 0.1 && box.x + box.w > 0.9 && box.y < 0.2 && inside(box));
  assert.equal(shapesBox([], 1000, 500), null);
  assert.deepEqual(toPixels({ x: 0.5, y: 0.25, w: 0.1, h: 0.1 }, 1366, 768), { x: 683, y: 192, w: 137, h: 77 });
});

test('results memory: labels «سؤال N», the previous answer, substitution, per class, a new lesson starts at ١', () => {
  let now = new Date('2026-11-30T08:00:00').getTime();
  const rm = new ResultsMemory({}, () => now);
  assert.equal(rm.reserve('عاشر ٢ ٨:٠٠ الصبح'), 'سؤال ١');
  const a = rm.add({ expr: '2x + 3 = 11', task: 'solve', answer: 'x = 4' }, 'عاشر ٢ ٨:٠٠ الصبح');
  assert.equal(a.label, 'سؤال ١');
  assert.deepEqual(a.values, { x: '4' });
  const b = rm.add({ expr: 'x^2 = 9', answer: 'x = 3 أو x = -3' }, 'عاشر ٢ ٨:٠٠ الصبح');
  assert.equal(b.label, 'سؤال ٢');
  assert.equal(rm.get('previous').label, 'سؤال ٢');
  assert.equal(rm.get('previous', 2).label, 'سؤال ١');
  assert.equal(rm.get(1), a);
  assert.equal(rm.get('سؤال ٢'), b);
  assert.equal(rm.get(7), null);
  rm.use(a, 'سؤال ٢');
  assert.match(rm.forClaude(), /سؤال ١: 2x \+ 3 = 11 ← x = 4 \(استُخدم في سؤال ٢\)/);
  // the label the teacher gave
  assert.equal(rm.add({ expr: 'y = 5', answer: 'y = 5', label: 'سؤال ٥' }, 'عاشر ٢').label, 'سؤال ٥');
  // per class, never another class's
  assert.equal(rm.lastFor('عاشر ٢ ١٠:٠٠ الصبح').label, 'سؤال ٥');
  assert.equal(rm.lastFor('تاسع ١'), null);
  // after a long quiet, a new lesson: back to سؤال ١
  now += 2 * 3600000;
  assert.equal(rm.add({ expr: '3x = 6', answer: 'x = 2' }, 'عاشر ٢').label, 'سؤال ١');
  assert.equal(rm.byClass['عاشر ٢'].length, 4);
  const back = new ResultsMemory({ lesson: rm.lessonJSON(), byClass: rm.classJSON() }, () => now);
  assert.equal(back.get(1).answer, 'x = 2');
  assert.equal(new ResultsMemory({ lesson: 'junk' }).items.length, 0);
  assert.equal(rm.add({ expr: 'x', answer: '' }), null);
});

test('answers become values, values go into the next question in brackets (never touching words)', () => {
  assert.deepEqual(valuesOf('x = 4'), { x: '4' });
  assert.deepEqual(valuesOf('س = ٤'), { x: '4' });
  assert.deepEqual(valuesOf('x = 2، y = 3'), { x: '2', y: '3' });
  assert.deepEqual(valuesOf('x = 5 (جذر مكرر)'), { x: '5' });
  assert.deepEqual(valuesOf('x = −2 أو x = 2'), { x: '-2' });
  assert.deepEqual(valuesOf('(x - 2)(x + 2)'), {});
  assert.equal(substitute('3x + 2', { x: '4' }), '3(4) + 2');
  assert.equal(substitute('٣س + ٢', { x: '4' }), '٣(4) + ٢');
  assert.equal(substitute('x^2 - y', { x: '2', y: '3' }), '(2)^2 - (3)');
  assert.equal(substitute('max + x', { x: '1' }), 'max + (1)');
  assert.equal(labelOf(12), 'سؤال ١٢');
  assert.equal(mathOf('احسب ٣س + ٢'), '٣س + ٢');
  assert.equal(mathOf('حل المعادلة: ٢س + ٣ = ١١'), '٢س + ٣ = ١١');
  assert.equal(mathOf('إذا كانت س = ٢ احسب قيمة ٣س + ٥ - ١'), '٣س + ٥ - ١');
  assert.equal(mathOf('اشرح الدرس'), '');
  assert.equal(parseRef('سوال 1'), 1);
  assert.equal(parseRef('س1'), 1);
  assert.equal(parseRef('س ٢'), 2);
  assert.equal(parseRef('السوال الثاني'), 2);
  assert.equal(parseRef('السابق'), 'previous');
  assert.equal(parseRef('الاخير'), 'previous');
  assert.equal(parseRef('سبعين'), null);
  assert.equal(withLastAnswer('آخر مرة اليوم شرحنا: المعادلات.', { label: 'سؤال ٣', expr: '2x + 3 = 11', answer: 'x = 4' }), 'آخر مرة اليوم شرحنا: المعادلات. وآخر جواب: سؤال ٣ (2x + 3 = 11): x = 4.');
  assert.equal(withLastAnswer(null, { label: 'x' }), null);
});

test('the teacher arranges the board by voice (normalized phrases)', () => {
  const P = (s) => parseBoard(normalize(s));
  assert.deepEqual(P('قسّم الشاشة نصين'), { op: 'layout', layout: 'split' });
  assert.deepEqual(P('يا خلفون ثلاث أعمدة'), { op: 'layout', layout: 'three' });
  assert.deepEqual(P('قسم الشاشة ثلاث أقسام'), { op: 'layout', layout: 'three' });
  assert.deepEqual(P('شاشة كاملة'), { op: 'layout', layout: 'full' });
  assert.deepEqual(P('السؤال فوق والخطوات تحت'), { op: 'layout', layout: 'focus' });
  assert.deepEqual(P('السؤال يمين والخطوات يسار'), { op: 'layout', layout: 'split', mirrored: false });
  assert.deepEqual(P('السؤال يسار والخطوات يمين'), { op: 'layout', layout: 'split', mirrored: true });
  assert.deepEqual(P('رجع الشاشة عادي'), { op: 'layout', layout: 'free' });
  assert.deepEqual(P('حرّك الخطوات يمين'), { op: 'move', target: 'steps', dir: 'right' });
  assert.deepEqual(P('ودي الجواب تحت'), { op: 'move', target: 'answer', dir: 'down' });
  assert.deepEqual(P('حط الرسم البياني في النص'), { op: 'move', target: 'graph', dir: 'center' });
  assert.deepEqual(P('حرك الرسمة يسار'), { op: 'move', target: 'drawing', dir: 'left' });
  assert.deepEqual(P('كبّر الجواب'), { op: 'size', target: 'answer', factor: 1.25 });
  assert.deepEqual(P('صغر الخطوات شوي'), { op: 'size', target: 'steps', factor: 0.8 });
  assert.deepEqual(P('خبي السجل'), { op: 'hide', target: 'rail' });
  assert.deepEqual(P('اظهر الخطوات'), { op: 'show', target: 'steps' });
  assert.deepEqual(P('ثبت السؤال مكانه'), { op: 'pin', target: 'question' });
  assert.deepEqual(P('فك التثبيت عن السؤال'), { op: 'unpin', target: 'question' });
  assert.deepEqual(P('وضع التحريك'), { op: 'moving', on: true });
  assert.deepEqual(P('أبي أحرك الأشياء'), { op: 'moving', on: true });
  assert.deepEqual(P('خلاص التحريك'), { op: 'moving', on: false });
  assert.deepEqual(P('استخدم جواب س١'), { op: 'use', ref: 1, mode: 'show', into: null });
  assert.deepEqual(P('استخدم جواب السؤال الأول'), { op: 'use', ref: 1, mode: 'show', into: null });
  assert.deepEqual(P('خذ الجواب السابق'), { op: 'use', ref: 'previous', mode: 'show', into: null });
  assert.deepEqual(P('كمل على السؤال السابق'), { op: 'use', ref: 'previous', mode: 'show', into: null });
  assert.deepEqual(P('عوّض الناتج في السؤال الثاني'), { op: 'use', ref: 'previous', mode: 'substitute', into: 2 });
  assert.deepEqual(P('عوض جواب السؤال الأول في السؤال الثالث'), { op: 'use', ref: 1, mode: 'substitute', into: 3 });
  assert.deepEqual(P('وين جواب السؤال الثاني؟'), { op: 'use', ref: 2, mode: 'show', into: null });
  // not the board: maths, the existing question-board words and anything long
  assert.equal(P('حل ٢س + ٣ = ١١'), null);
  assert.equal(P('كبر السؤال على السبورة'), null);
  assert.equal(P('التالي'), null);
  assert.equal(P('افتح الحاسبة'), null);
  assert.equal(P('حرك الخطوات'), null);
  assert.equal(targetOf('الخطوات'), 'steps');
  assert.equal(targetOf('القلم'), null);
});

test('what changed between two steps is found token by token', () => {
  assert.deepEqual(mathTokens('٢س + ٣ = ١١'), ['٢', 'س', '+', '٣', '=', '١١']);
  assert.equal(diffSteps('٢س + ٣ = ١١', '٢س = ٨').changed, '٨');
  assert.equal(diffSteps('2x = 8', 'x = 8 ÷ 2').changed, '÷ 2');
  assert.equal(diffSteps('x = 4', 'x = 4').changed, '');
  assert.equal(diffSteps('', 'x = 4').changed, '');
  const d = diffSteps('2x + 3 = 11', '2x = 8');
  assert.deepEqual(d.tokens.map((t) => t.changed), [false, false, false, true]);
  assert.deepEqual(stepLines([{ shapes: [{ type: 'numberline' }, { type: 'text', text: 'a' }] }, { shapes: [] }]), ['a', '']);
});

test('math-deck lays the steps inside a box of the board, and stays the same without one', async () => {
  // (3.4: steps are typeset maths items, lined up on «=»; the check is that each fits its zone)
  const { parseDisplay, layout } = await import('../src/core/math-layout.js');
  const r = { answer: 'x = 4', steps: [{ expr: '2x + 3 = 11', why: 'المسألة' }, { expr: '2x = 8', why: 'نطرح' }, { expr: 'x = 4', why: 'الحل' }], line: null };
  const plain = mathDeck(r, { show: 'steps', size: { width: 1568, height: 882 } });
  // a math item's x is where its «=» sits (align 'eq'), or its centre
  const span = (it, expr) => { const b = layout(parseDisplay(expr).tree, { size: it.size }); const left = it.align === 'eq' ? it.x - b.anchor : it.x - b.w / 2; return [left, left + b.w]; };
  const [l0, r0] = span(plain[0].items[0], '2x + 3 = 11');
  assert.ok(Math.abs((l0 + r0) / 2 - 784) < 120, 'without a box: around the middle of the screen');
  const box = { x: 100, y: 100, w: 300, h: 600 };
  const deck = mathDeck({ ...r, line: { at: 4, dir: 'right', closed: true } }, { show: 'steps', size: { width: 1568, height: 882 }, box });
  deck.forEach((st, i) => {
    for (const it of st.items) {
      if (it.type === 'math') {
        const [l, rr] = span(it, r.steps[i]?.expr || 'x = 4');
        assert.ok(l >= 100 - 1 && rr <= 400 + 1, `step ${i} fits across the column (${l}..${rr})`);
        assert.ok(it.y > 100 && it.y < 700, `y ${it.y}`);
      } else if (it.type === 'numberline') assert.ok(it.x1 >= 100 && it.x2 <= 400);
    }
  });
});

// ------------------------------------------------------------------ Claude's board tools
import { khalfounTools } from '../src/main/brain/tools.js';
import { PICTURE_MAX, screenMap } from '../src/main/brain/eyes.js';
import { personaPrompt } from '../src/core/claude-persona.js';

function boardTools(onUi) {
  const ui = [];
  const ctx = {
    run: async () => ({ ok: true }),
    screen: { ...screenMap({ bounds: { x: 0, y: 0, width: 1366, height: 768 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 }, PICTURE_MAX, Infinity) },
    ui: async (kind, payload) => { ui.push([kind, payload]); return onUi ? onUi(kind, payload) : { ok: true }; },
    sleep: async () => {},
    math: { solve: async () => ({ ok: true, task: 'solve', answer: 'x = 4', steps: [{ expr: '2x + 3 = 11', why: 'المسألة' }, { expr: '2x = 8', why: 'نطرح 3' }, { expr: 'x = 4', why: 'الحل' }] }) },
    askFirst: () => true,
  };
  return { tools: Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t])), ui, ctx };
}

test('the math tool lays the steps in the board\'s zone and keeps the answer as «سؤال N»', async () => {
  const zone = { x: 0.375, y: 0.11, w: 0.315, h: 0.73 };
  const { tools, ui, ctx } = boardTools((kind, p) => (kind === 'board' && p.op === 'zone' ? { ok: true, rect: zone } : kind === 'steps' ? { ok: true, label: 'سؤال ٢' } : { ok: true }));
  const r = await tools.math.handler({ task: 'solve', expr: '2x+3=11', label: 2 });
  assert.match(r.content[0].text, /سجل الحلول باسم «سؤال ٢»/);
  assert.deepEqual(ui[0], ['board', { op: 'zone', kind: 'steps' }]);
  const [, deck] = ui[1];
  assert.deepEqual(deck.meta, { expr: '2x+3=11', task: 'solve', answer: 'x = 4', label: 2, laidOut: true });
  const size = ctx.screen.size();
  const o = ctx.screen.toOverlay(zone.x * size.width, zone.y * size.height);
  const o2 = ctx.screen.toOverlay((zone.x + zone.w) * size.width, (zone.y + zone.h) * size.height);
  for (const st of deck.steps) for (const sh of st.shapes) if (sh.type === 'text') assert.ok(sh.x > o.x && sh.x < o2.x && sh.y > o.y && sh.y < o2.y, JSON.stringify(sh));
  // free layout: no zone, the middle of the screen as before
  const free = boardTools((kind) => (kind === 'board' ? { ok: true, rect: null } : { ok: true }));
  await free.tools.math.handler({ task: 'solve', expr: '2x+3=11' });
  assert.equal(free.ui[1][1].meta.laidOut, false);
});

test('board tools: layout, move, the results record and using an answer in another question', async () => {
  const { tools, ui } = boardTools((kind, p) => {
    if (p.op === 'list') return { ok: true, items: [{ label: 'سؤال ١', expr: '2x + 3 = 11', answer: 'x = 4', uses: ['سؤال ٢'] }] };
    if (p.op === 'use') return p.ref === 1 ? { ok: true, label: 'سؤال ١', answer: 'x = 4', expr: '2x + 3 = 11', into: 'سؤال ٢', substituted: '3(4) + 2' } : { ok: false, error: 'ما لقيت هالسؤال في سجل الحلول.' };
    if (p.op === 'move') return p.target === 'graph' ? { ok: false, error: 'ما فيه الرسم البياني على الشاشة.' } : { ok: true };
    return { ok: true };
  });
  assert.match((await tools.board_layout.handler({ layout: 'three' })).content[0].text, /رتبت/);
  assert.deepEqual(ui.at(-1), ['board', { op: 'layout', layout: 'three', mirrored: false, remember: true }]);
  await tools.board_move.handler({ target: 'steps', dir: 'right' });
  assert.deepEqual(ui.at(-1)[1], { op: 'move', target: 'steps', dir: 'right' });
  assert.equal((await tools.board_move.handler({ target: 'graph', size: 'bigger' })).isError, true);
  assert.match((await tools.list_results.handler({})).content[0].text, /سؤال ١: 2x \+ 3 = 11 ← x = 4 \(استُخدم في سؤال ٢\)/);
  const used = await tools.use_result.handler({ label: 1, mode: 'substitute', expr: '3x + 2' });
  assert.match(used.content[0].text, /بعد التعويض: 3\(4\) \+ 2/);
  assert.deepEqual(ui.at(-1)[1], { op: 'use', ref: 1, mode: 'substitute', into: null, expr: '3x + 2' });
  assert.equal((await tools.use_result.handler({ label: 7 })).isError, true);
  // the persona tells Claude to name the connection between questions
  const persona = personaPrompt({});
  assert.match(persona, /use_result/);
  assert.match(persona, /لاحظوا إن هذا نفس جواب سؤال ١/);
});

test('3.4 board: a long answer gets a short chip in «سجل الحلول» (the full answer stays in the answer box)', async () => {
  const { chipText } = await import('../src/renderer/board.js');
  assert.equal(chipText('x = 5/2 - √(13)/2 ≈ 0.697 أو x = √(13)/2 + 5/2 ≈ 4.303'), 'x ≈ 0.7 أو x ≈ 4.3');
  assert.equal(chipText('x = 4'), 'x = 4');
});


test('«رجّع السابق» brings a previous drawing back; the chained-answer words keep their meaning', async () => {
  const { parseBoard } = await import('../src/core/board-intents.js');
  for (const t of ['رجع السابق', 'رجع الرسمه السابقه', 'اعرض الحل السابق', 'رجع الحل اللي قبل']) assert.deepEqual(parseBoard(t), { op: 'back' }, t);
  assert.equal(parseBoard('كمل علي السوال السابق').op, 'use');
  assert.equal(parseBoard('استخدم جواب السابق').op, 'use');
});
