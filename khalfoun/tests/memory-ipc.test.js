import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMemoryIpc } from '../src/main/memory-ipc.js';

function fakeIpc() {
  const h = {}; const on = {};
  return { h, on, ipcMain: { handle: (n, f) => { h[n] = f; }, on: (n, f) => { on[n] = f; } } };
}

test('memory ipc: only the app page may use it; inputs are checked and cut', async () => {
  const calls = [];
  const db = {
    list: () => ({ facts: [], episodes: [], status: {} }),
    recall: async (q) => { calls.push(['recall', q]); return [{ item: { id: 'f1', text: 'x', vec: [1, 2], vecModel: 'e5' }, type: 'fact', score: 1 }]; },
    remember: (f) => { calls.push(['remember', f]); return { op: 'add', fact: { id: 'f2' } }; },
    forget: (t) => { calls.push(['forget', t]); return [{}]; },
    edit: (id, t) => { calls.push(['edit', id, t]); return true; },
    pin: (id, on) => { calls.push(['pin', id, on]); return true; },
    remove: (id) => { calls.push(['remove', id]); return true; },
    setEncrypt: async (on) => { calls.push(['encrypt', on]); return true; },
    said: (t, p) => calls.push(['said', t, p]),
  };
  const { h, on, ipcMain } = fakeIpc();
  registerMemoryIpc({ ipcMain, fromApp: (e) => e?.ok === true, db: () => db, model: { status: async () => ({ ready: false }), download: async () => ({ ok: true }) } });
  const app = { ok: true }; const stranger = { ok: false };
  assert.equal(await h['memory:list'](stranger), null);
  assert.ok((await h['memory:list'](app)).model);
  const found = await h['memory:search'](app, { query: 'ك'.repeat(500), from: 5, to: 'bad' });
  assert.equal(calls[0][1].query.length, 200);
  assert.equal(calls[0][1].to, undefined);
  assert.equal(found[0].item.vec, undefined, 'vectors never go to the page');
  assert.equal((await h['memory:remember'](app, 'تذكر هذا')).op, 'add');
  assert.equal(calls[1][1].source, 'teacher');
  assert.equal(await h['memory:remember'](app, { not: 'text' }), null);
  assert.equal(await h['memory:forget'](app, 'احمد'), 1);
  assert.equal(await h['memory:edit'](app, 'f1', 'جديد'), true);
  assert.equal(await h['memory:edit'](app, 42, 'جديد'), false);
  assert.equal(await h['memory:pin'](app, 'f1', 1), true);
  assert.deepEqual(calls.find((c) => c[0] === 'pin'), ['pin', 'f1', true]);
  assert.equal(await h['memory:delete'](app, 'f1'), true);
  assert.equal(await h['memory:encrypt'](app, true), true);
  on['memory:said'](app, 'الواجب صفحة ٣٤', 'عاشر ٢');
  on['memory:said'](stranger, 'لا', '');
  assert.equal(calls.filter((c) => c[0] === 'said').length, 1);
  assert.deepEqual(await h['memory:model'](app), { ok: true });
});

test('memory ipc: no memory (it failed to open) answers quietly', async () => {
  const { h, ipcMain } = fakeIpc();
  registerMemoryIpc({ ipcMain, fromApp: () => true, db: () => null, model: { status: async () => ({}), download: async () => ({ ok: false }) } });
  assert.equal(await h['memory:list']({}), null);
  assert.deepEqual(await h['memory:search']({}, { query: 'x' }), []);
});
