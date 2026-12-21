// 5.12 «يتأكد بعينه»: after opening a program or typing, Khalfoon looks that it really happened,
// and tells the teacher when he can't see it. Nothing is ever done a second time on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createVerifier, squash, typedTail, typedOnPage, pageText, windowsOf, OPEN_WAIT_MS } from '../src/main/actions/verify.js';
import { createExecutor } from '../src/main/actions/index.js';
import { readFile } from 'node:fs/promises';

function make({ answers = {}, platform = 'win32', windows = null, fronts = null } = {}) {
  const calls = [];
  const misses = [];
  let t = 0;
  const v = createVerifier({
    platform,
    hands: async (op, args) => {
      calls.push([op, args]);
      const a = answers[op];
      if (Array.isArray(a)) return a.length > 1 ? a.shift() : a[0];
      return a || { ok: false, error: 'unsupported' };
    },
    windowIds: () => (windows ? (windows.length > 1 ? windows.shift() : windows[0]) : null),
    front: async () => (fronts ? (fronts.length > 1 ? fronts.shift() : fronts[0]) : null),
    ownPids: () => [11, 12],
    onMiss: (m) => misses.push(m),
    wait: async (ms) => { t += ms; },
    now: () => t,
  });
  return { v, calls, misses };
}

const WINS = (...rows) => ({ ok: true, data: rows.map(([h, p]) => `${h}\t${p}\tnormal\t0,0,10,10\tt`).join('\n') });

test('letters only decide what was seen: spaces, line breaks, punctuation and marks are ignored', () => {
  assert.equal(squash('مرحبًا، هذا\nاختبار!'), 'مرحباهذااختبار');
  assert.equal(typedTail('a'.repeat(40) + ' xyz', 5), 'aaxyz');
  assert.deepEqual(pageText('L\tمرحبا، هذا\t1,1,1,1\nL\tاختبار\t1,1,1,1'), { text: 'مرحباهذااختبار', cut: false });
  assert.equal(pageText(''), null);
  assert.deepEqual(windowsOf('12\tnotepad\tnormal\t0,0,1,1\tبلا عنوان\nx\ty'), [{ hwnd: '12', process: 'notepad' }]);
});

test('typed words that are on the page: seen, nothing said', async () => {
  const { v, calls, misses } = make({ answers: { ui_text: { ok: true, data: 'L\tمرحبا، هذا اختبار\t1,1,1,1' } } });
  const out = await v.after({ type: 'type_text', params: { text: 'مرحبا، هذا اختبار ' } }, { ok: true });
  assert.equal(out, 'seen');
  assert.deepEqual(misses, []);
  assert.deepEqual(calls, [['ui_text', { skip: [11, 12], focus: false }]], 'Khalfoon\'s own window is never read as the page, and the focus is not asked');
});

test('typed words that never reached the page (the 5.10 bug): the teacher is told, and nothing is typed again', async () => {
  const { v, calls, misses } = make({ answers: { ui_text: { ok: true, data: 'L\tالنص القديم\t1,1,1,1' } } });
  const out = await v.after({ type: 'type_text', params: { text: 'مرحبا، هذا اختبار ' } }, { ok: true });
  assert.equal(out, 'missed');
  assert.equal(misses[0].why, 'not_typed');
  assert.deepEqual(calls.map((c) => c[0]), ['ui_text']);
});

test('a page that can\'t be read (a game, a picture) makes no claim either way', async () => {
  for (const ans of [{ ok: false, error: 'unsupported' }, { ok: true, data: '' }]) {
    const { v, misses } = make({ answers: { ui_text: ans } });
    assert.equal(await v.after({ type: 'type_text', params: { text: 'مرحبا' } }, { ok: true }), 'unknown');
    assert.deepEqual(misses, []);
  }
});

test('a program that opens a new window, or comes to the front, is seen (the hands are not used for it)', async () => {
  const a = make({ windows: [['5'], ['5', '9']], fronts: [{ process: 'explorer', title: 'التنزيلات' }] });
  const was = await a.v.before({ type: 'open_app', params: { app: 'notepad' } });
  assert.equal(await a.v.after({ type: 'open_app', params: { app: 'notepad' } }, { ok: true }, was), 'seen');
  assert.deepEqual(a.calls, []);
  const b = make({ fronts: [{ process: 'explorer', title: 'التنزيلات' }, { process: 'WINWORD', title: 'مستند1 - Word' }] });
  const was2 = await b.v.before({ type: 'open_app', params: { app: 'word' } });
  assert.equal(was2.ids, null, 'no window list (the watcher is off): the window in front is enough');
  assert.equal(await b.v.after({ type: 'open_app', params: { app: 'word' } }, { ok: true }, was2), 'seen');
});

test('the program that was already in front, «opened» again, is seen (no false alarm)', async () => {
  const { v, misses } = make({ fronts: [{ process: 'notepad', title: 'درس.txt - Notepad' }] });
  const was = await v.before({ type: 'open_app', params: { app: 'notepad' } });
  assert.equal(await v.after({ type: 'open_app', params: { app: 'notepad' } }, { ok: true }, was), 'seen');
  assert.deepEqual(misses, []);
});

test(`a program that shows nothing within ${OPEN_WAIT_MS / 1000} s: the teacher is told, and it is not opened again`, async () => {
  const { v, calls, misses } = make({ windows: [['5']], fronts: [{ process: 'explorer', title: 'التنزيلات' }] });
  const action = { type: 'open_installed', params: { name: 'جيوجبرا' } };
  const was = await v.before(action);
  assert.equal(await v.after(action, { ok: true }, was), 'missed');
  assert.equal(misses[0].why, 'not_opened');
  assert.equal(misses[0].action.params.name, 'جيوجبرا');
  assert.deepEqual(calls, []);
});

test('maths signs count, a word changed by AutoCorrect still counts, and a long cut line proves nothing', async () => {
  assert.equal(squash('٢ + ٣ = ٥'), '٢+٣=٥');
  assert.equal(typedOnPage('this is a lovely teh day for us all here', squash('this is a lovely the day for us all here')), true);
  assert.equal(typedOnPage('٣+٤', squash('٣٤')), false);
  const long = 'x'.repeat(300);
  const { v, misses } = make({ answers: { ui_text: { ok: true, data: `L\t${long}\t1,1,1,1` } } });
  assert.equal(await v.after({ type: 'type_text', params: { text: 'the end of a long dictated line' } }, { ok: true }), 'unknown');
  assert.deepEqual(misses, []);
});

test('only what can be checked is watched: not the browser, not off Windows, not a failed action', async () => {
  const { v } = make();
  assert.equal(v.watches({ type: 'open_app', params: { app: 'browser' } }), false);
  assert.equal(v.watches({ type: 'open_installed', params: { name: 'Google Chrome' } }), false);
  assert.equal(v.watches({ type: 'mouse_click', params: {} }), false);
  assert.equal(v.watches({ type: 'type_text', params: { text: 'x' } }), true);
  assert.equal(make({ platform: 'linux' }).v.watches({ type: 'type_text', params: {} }), false);
  assert.equal(await v.after({ type: 'type_text', params: { text: 'مرحبا' } }, { ok: false }), 'unknown');
});

test('the executor looks after the action without holding up the answer', async () => {
  const order = [];
  let release;
  const verifier = {
    watches: (a) => a.type === 'open_app',
    before: async () => { order.push('before'); return { hwnds: new Set() }; },
    after: () => { order.push('after-start'); return new Promise((r) => { release = () => { order.push('after-end'); r('seen'); }; }); },
  };
  const ex = createExecutor({
    platform: { openApp: async () => { order.push('open'); return { ok: true }; } },
    getSettings: () => ({ level: 3, kidsMode: false }),
    verifier,
  });
  const res = await ex.run({ type: 'open_app', params: { app: 'notepad' } });
  assert.deepEqual(res, { ok: true });
  assert.deepEqual(order, ['before', 'open', 'after-start'], 'the answer came back while the check still runs');
  release();
  await new Promise((r) => setImmediate(r));
  assert.equal(order.at(-1), 'after-end');
});

test('the page\'s text reader is built when Khalfoon starts, never in the middle of typing', async () => {
  const hands = await readFile(new URL('../src/main/brain/hands.ps1', import.meta.url), 'utf8');
  assert.ok(hands.includes("'text_ready' { Build-KText; $data = 'ready' }"));
  assert.ok(/function Ui-Text\(\$a\) \{\s+Build-KText/.test(hands));
  const own = hands.indexOf('GetWindowThreadProcessId(w, out wp)'); const touch = hands.indexOf('root = AutomationElement.FromHandle(w)');
  assert.ok(own > 0 && touch > own, 'Khalfoon\'s own window is skipped before UI Automation touches it');
  assert.ok(hands.includes('if (useFocus) try {'));
  const main = await readFile(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("handsHost.call('text_ready', {}, 60000)"), 'built at start');
  assert.ok(main.includes("if (!handsHost || !textReady) return Promise.resolve({ ok: false, error: 'unsupported' });"), 'typed words are not checked until it is built');
  assert.ok(main.includes('await Promise.race([pageRead, '), 'the command box waits for a page read to end before taking the focus');
  assert.ok(main.indexOf('await Promise.race([pageRead, ') < main.indexOf("diag.write('focus taken from program'"));
  assert.ok(main.includes('if (takingFocus || (win && !win.isDestroyed() && win.isFocused()))'), 'no read starts while the box takes the focus');
});
