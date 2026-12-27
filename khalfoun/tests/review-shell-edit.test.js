// The review of 5.12, SHELL-11: ✎ in the memory screen. Electron has no prompt() (it throws), so the
// words are changed in a field inside the row.
import test from 'node:test';
import assert from 'node:assert/strict';
import { install, Element_ } from './fixtures/ears-dom.mjs';

test('SHELL-11: ✎ opens a field in the row: Enter or ✓ saves, Esc leaves it as it was', async () => {
  const real = { setTimeout: globalThis.setTimeout, Date: globalThis.Date };
  install();
  Object.assign(globalThis, real); // (this page needs no clock of its own)
  globalThis.window.prompt = globalThis.prompt = () => { throw new Error('prompt() is and will not be supported.'); };
  const { MemoryPanel } = await import('../src/renderer/memory-panel.js');
  let data = { pronounce: { جذر: 'جَذْر' }, dictionary: { السالفه: 'الموضوع' } };
  const edited = [];
  const bridge = { mind: { learned: async () => ({ notes: [], habits: [] }), forget: async () => {} }, memory: {
    list: async () => ({ facts: [{ id: 'f1', text: 'رقم اللوحة ٤٥' }], episodes: [] }), status: async () => ({}), search: async () => [], edit: async (id, t) => { edited.push([id, t]); }, pin: async () => {}, remove: async () => {},
  } };
  const panel = new MemoryPanel(document.body, { bridge, getData: () => data, setData: (p) => { data = { ...data, ...p }; } });
  const key = (el, k) => { const e = { type: 'keydown', key: k, bubbles: true, preventDefault() {}, stopPropagation() { this.stopped = true; } }; el.dispatchEvent(e); return e; };
  const wait = () => new Promise((r) => { real.setTimeout(r, 20); });
  const rowOf = (words) => document.querySelectorAll('.mp-row').find((r) => r.textContent.includes(words));
  const pencil = (words) => rowOf(words).querySelectorAll('button').find((b) => b.textContent === '✎').click();

  await panel.show('memory');
  pencil('جذر');
  let box = rowOf('جذر').querySelector('input');
  assert.ok(box instanceof Element_, 'a field is there');
  assert.equal(box.value, 'جَذْر');
  box.value = 'جِذْر';
  assert.equal(key(box, 'Enter').stopped, true, 'the key stays in the field');
  await wait();
  assert.equal(data.pronounce.جذر, 'جِذْر');

  pencil('السالفه');
  box = rowOf('السالفه').querySelector('input');
  box.value = 'شي ثاني'; key(box, 'Escape'); await wait();
  assert.equal(data.dictionary.السالفه, 'الموضوع');
  assert.equal(rowOf('السالفه').querySelector('input'), null);

  await panel.show('long');
  pencil('رقم اللوحة');
  const row = rowOf('رقم اللوحة');
  row.querySelector('input').value = 'رقم اللوحة ٤٦';
  row.querySelectorAll('button').find((b) => b.textContent === '✓').click();
  await wait();
  assert.deepEqual(edited, [['f1', 'رقم اللوحة ٤٦']]);
});
