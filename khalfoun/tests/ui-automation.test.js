import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { khalfounTools, parseUiElements } from '../src/main/brain/tools.js';
import { validateAction, createExecutor } from '../src/main/actions/index.js';
import { decide, colorOf } from '../src/core/permissions.js';

const LIST = ['0\tButton\tحفظ\t100,50,60,24\t', '1\tEdit\tاسم الملف\t200,300,300,24\tv', '2\tCheckBox\tتذكرني\t200,340,20,20\toff', '3\tButton\tإلغاء\t300,380,60,24\td'].join('\n');

function tools(run) {
  const ran = [];
  const ctx = { run: async (a) => { ran.push(a); return run(a); }, look: async () => ({}), find: async () => ({}), screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) }, ui: async () => ({}), sleep: async () => {} };
  return { t: Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x])), ran };
}

test('the hands process lines become numbered elements', () => {
  const els = parseUiElements(`${LIST}\nnonsense\n`);
  assert.equal(els.length, 4);
  assert.deepEqual(els[1], { id: 1, type: 'Edit', name: 'اسم الملف', rect: '200,300,300,24', flags: 'v' });
});

test('ui_elements lists the window\'s buttons and boxes for Claude, and filters by name', async () => {
  const { t, ran } = tools(() => ({ ok: true, data: LIST }));
  const all = (await t.ui_elements.handler({})).content[0].text;
  assert.match(all, /\[0\] Button «حفظ»/);
  assert.match(all, /\[1\] Edit «اسم الملف» \(v\)/);
  assert.match(all, /\[3\] Button «إلغاء» \(d\)/);
  assert.deepEqual(ran[0], { type: 'ui_list', params: {} });
  const some = (await t.ui_elements.handler({ filter: 'حفظ', window_id: '123' })).content[0].text;
  assert.equal(some, '[0] Button «حفظ»');
  assert.deepEqual(ran[1], { type: 'ui_list', params: { hwnd: '123' } });
  const none = await tools(() => ({ ok: true, data: '' })).t.ui_elements.handler({});
  assert.match(none.content[0].text, /look_screen/);
});

test('ui_press and ui_fill go through the executor; a stale list says to read it again', async () => {
  const { t, ran } = tools((a) => (a.params.index === 9 ? { ok: false, error: 'stale' } : { ok: true }));
  assert.equal((await t.ui_press.handler({ id: 0 })).content[0].text, 'ضغطته.');
  assert.equal((await t.ui_fill.handler({ id: 1, text: 'درس الكسور' })).content[0].text, 'كتبت فيه.');
  assert.deepEqual(ran.map((a) => a.params), [{ index: 0, op: 'invoke' }, { index: 1, op: 'set', text: 'درس الكسور' }]);
  const stale = await t.ui_press.handler({ id: 9 });
  assert.ok(stale.isError);
  assert.match(stale.content[0].text, /ui_elements/);
});

test('the actions are checked: shape, permission level and colour', () => {
  assert.equal(validateAction({ type: 'ui_list', params: {} }), null);
  assert.equal(validateAction({ type: 'ui_list', params: { hwnd: '12;rm' } }), 'bad_window');
  assert.equal(validateAction({ type: 'ui_do', params: { index: 3, op: 'invoke' } }), null);
  assert.equal(validateAction({ type: 'ui_do', params: { index: -1, op: 'invoke' } }), 'bad_element');
  assert.equal(validateAction({ type: 'ui_do', params: { index: 1, op: 'run' } }), 'bad_element');
  assert.equal(validateAction({ type: 'ui_do', params: { index: 1, op: 'set' } }), 'bad_text');
  assert.equal(validateAction({ type: 'ui_do', params: { index: 1, op: 'set', text: 'x'.repeat(2001) } }), 'bad_text');
  assert.equal(decide({ type: 'ui_list', params: {} }, { level: 1 }).allowed, true);
  assert.equal(decide({ type: 'ui_do', params: { index: 0, op: 'invoke' } }, { level: 1 }).allowed, false);
  assert.equal(decide({ type: 'ui_do', params: { index: 0, op: 'invoke' } }, { level: 3 }).allowed, true);
  assert.equal(colorOf({ type: 'ui_do', params: { index: 0, op: 'invoke' } }, { level: 3 }), 'green');
});

test('the executor presses by pattern, clicks the middle when there is none, and never fills a command window', async () => {
  const calls = [];
  let answer = { ok: true, data: 'ok' };
  let front = { process: 'WINWORD', title: 'مستند1' };
  const exec = createExecutor({
    platform: { pasteHere: async (text, press) => { calls.push(['paste', text]); await press(); return { ok: true }; } },
    getSettings: () => ({ level: 3 }),
    activeWindow: async () => ({ ok: true, data: front }),
    hands: { call: async (op, args) => { calls.push([op, args]); return op === 'ui_do' ? answer : { ok: true }; } },
  });
  assert.deepEqual(await exec.run({ type: 'ui_do', params: { index: 0, op: 'invoke' } }), { ok: true, data: 'ok' });
  answer = { ok: true, data: 'click:640,360' };
  const clicked = await exec.run({ type: 'ui_do', params: { index: 2, op: 'invoke' } });
  assert.deepEqual(clicked, { ok: true, data: { clicked: { x: 640, y: 360 } } });
  assert.deepEqual(calls.at(-1), ['click', { x: 640, y: 360, button: 'left', double: false, triple: false, modifiers: '' }]);
  calls.length = 0;
  await exec.run({ type: 'ui_do', params: { index: 1, op: 'set', text: 'سلام' } });
  assert.deepEqual(calls.map((c) => c[0]), ['ui_do', 'click', 'paste', 'keys']);
  // a rich text area (Windows 11 Notepad) has no value to set: the hands put the caret there and it is pasted, no click
  answer = { ok: true, data: 'paste' };
  calls.length = 0;
  assert.deepEqual(await exec.run({ type: 'ui_do', params: { index: 0, op: 'set', text: 'خلفون' } }), { ok: true });
  assert.deepEqual(calls.map((c) => c[0]), ['ui_do', 'paste', 'keys']);
  front = { process: 'powershell', title: 'Windows PowerShell' };
  calls.length = 0;
  assert.deepEqual(await exec.run({ type: 'ui_do', params: { index: 1, op: 'set', text: 'del *' } }), { ok: false, error: 'blocked_window' });
  assert.equal(calls.length, 0);
});

test('the hands script reads UI Automation with fixed operations only', async () => {
  const ps = await readFile(new URL('../src/main/brain/hands.ps1', import.meta.url), 'utf8');
  assert.match(ps, /'ui_list' \{ \$data = Ui-List \$a \}/);
  assert.match(ps, /\$op -notin @\('invoke', 'focus', 'set'\)/);
  assert.match(ps, /ValuePattern|InvokePattern|TogglePattern/);
  assert.match(ps, /TextArea\(c\)\) flags \+= "v"/, 'a rich text area is listed as fillable');
  assert.doesNotMatch(ps, /Invoke-Expression|iex |Start-Process|\[scriptblock\]/i);
});
