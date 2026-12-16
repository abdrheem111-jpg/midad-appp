// Khalfoun 4.7 «يتحكم بالجهاز بصوتك، وأنت الأقوى»: the teacher's own mouse wins, no going round in
// circles, a cursor that says what it will do, and the steps as a checklist with a stop button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HandsGuard, cursorLabel, stepLabel, endPoint, TAKEOVER_PX, SESSION_MS } from '../src/core/hands-guard.js';
import { runSteps } from '../src/core/do-steps.js';
import { createExecutor } from '../src/main/actions/index.js';

const click = (x, y) => ({ type: 'mouse_click', params: { x, y } });

test('4.7: the teacher moves the mouse while Khalfoun uses it: the next hand action is not done', () => {
  const g = new HandsGuard();
  assert.deepEqual(g.check(click(100, 100), { x: 0, y: 0 }, 1000), { ok: true });
  g.done(click(100, 100), { ok: true }, 1000);
  assert.deepEqual(g.check(click(300, 300), { x: 105, y: 102 }, 2000), { ok: true }, 'a small shake is not him');
  g.done(click(300, 300), { ok: true }, 2000);
  assert.deepEqual(g.check(click(500, 500), { x: 300 + TAKEOVER_PX + 20, y: 300 }, 3000), { ok: false, error: 'teacher_mouse' });
  // stays stopped (typing too) until a new request
  assert.equal(g.check({ type: 'type_text', params: { text: 'x' } }, null, 3500).ok, false);
  // reading the screen is never stopped
  assert.equal(g.check({ type: 'screenshot', params: {} }, null, 3600).ok, true);
  g.reset();
  assert.equal(g.check(click(500, 500), { x: 900, y: 900 }, 4000).ok, true);
});

test('4.7: an old pointer position does not count once the hand work is over', () => {
  const g = new HandsGuard();
  g.done(click(100, 100), { ok: true }, 0);
  assert.equal(g.check(click(10, 10), { x: 800, y: 800 }, SESSION_MS + 10).ok, true);
});

test('4.7: a button found by its name counts where it was clicked', () => {
  const g = new HandsGuard();
  g.done({ type: 'ui_do', params: { index: 3, op: 'press' } }, { ok: true, data: { clicked: { x: 400, y: 50 } } }, 0);
  assert.equal(g.check(click(10, 10), { x: 402, y: 51 }, 100).ok, true);
  assert.equal(g.check(click(10, 10), { x: 600, y: 300 }, 200).error, 'teacher_mouse');
});

test('4.7: the same action on the same spot a third time in a minute is stopped', () => {
  const g = new HandsGuard();
  for (let i = 0; i < 2; i++) {
    assert.equal(g.check(click(200, 200), { x: 200, y: 200 }, i * 1000).ok, true);
    g.done(click(201, 199), { ok: true }, i * 1000);
  }
  assert.deepEqual(g.check(click(200, 200), { x: 201, y: 199 }, 2500), { ok: false, error: 'loop' });
  // a different spot is fine
  assert.equal(g.check(click(600, 200), { x: 201, y: 199 }, 2600).ok, true);
});

test('4.7: the cursor and the steps are said in Arabic', () => {
  assert.equal(cursorLabel(click(1, 1)), 'أضغط هني');
  assert.equal(cursorLabel({ type: 'mouse_click', params: { clicks: 2 } }), 'أضغط ضغطتين');
  assert.equal(cursorLabel({ type: 'mouse_scroll', params: { direction: 'up' } }), 'أطلع فوق');
  assert.equal(stepLabel('open_app', { name: 'وورد' }), 'أفتح وورد');
  assert.equal(stepLabel('type_text', { text: 'العنوان' }), 'أكتب «العنوان»');
  assert.equal(stepLabel('press_keys', { keys: 'ctrl+s' }), 'أضغط ctrl+s');
  assert.deepEqual(endPoint({ type: 'mouse_drag', params: { x1: 1, y1: 2, x2: 30, y2: 40 } }), { x: 30, y: 40 });
});

test('4.7: do_steps tells the checklist each step as it goes', async () => {
  const seen = [];
  const r = await runSteps([{ tool: 'a' }, { tool: 'b' }, { tool: 'c' }], async (t) => (t === 'c' ? { content: [{ text: 'لا' }], isError: true } : { content: [{ text: 'تم' }] }), { onStep: (s) => seen.push(`${s.i}:${s.state}`) });
  assert.equal(r.stoppedAt, 2);
  assert.deepEqual(seen, ['0:doing', '0:done', '1:doing', '1:done', '2:doing', '2:failed']);
  // a broken checklist never breaks the steps
  const r2 = await runSteps([{ tool: 'a' }], async () => ({ content: [] }), { onStep: () => { throw new Error('x'); } });
  assert.equal(r2.done, 1);
});

test('4.7: the executor does not move the mouse once the teacher took it, and says why', async () => {
  const calls = [];
  const stops = [];
  let pointer = { x: 0, y: 0 };
  const ex = createExecutor({
    platform: {}, getSettings: () => ({ level: 3, permissionLevel: 3 }),
    hands: { call: async (op, args) => { calls.push(op); pointer = { x: args.x, y: args.y }; return { ok: true }; } },
    handsGuard: new HandsGuard(), pointer: () => pointer, onHandsStop: (why) => stops.push(why),
  });
  const a = await ex.run({ type: 'mouse_click', params: { x: 100, y: 100 } });
  assert.equal(a.ok, true);
  pointer = { x: 700, y: 500 };
  const b = await ex.run({ type: 'mouse_click', params: { x: 300, y: 300 } });
  assert.deepEqual(b, { ok: false, error: 'teacher_mouse' });
  assert.deepEqual(stops, ['teacher_mouse']);
  assert.equal(calls.filter((c) => c === 'click').length, 1);
});
