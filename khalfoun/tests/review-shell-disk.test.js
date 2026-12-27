// The review of 5.12, SHELL-10: a full disk is said, never waited on for ever and never answered with «done».
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { downloadVerified, setupErrorText } from '../src/main/setup.js';
import { JsonStore } from '../src/main/storage.js';
import { mainApp, NO_WINDOWS } from './fixtures/whole-main/index.mjs';

test('SHELL-10: the disk fills while something is downloading: it ends at once, with the words for it', { skip: process.platform !== 'linux', timeout: 8000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-full-'));
  await symlink('/dev/full', join(dir, 'model.bin.part')); // every write to it answers «no space left on device»
  const body = () => new ReadableStream({ start(c) { for (let i = 0; i < 40; i += 1) c.enqueue(new Uint8Array(65536)); c.close(); } });
  const err = await downloadVerified({ url: 'https://x/y', dest: join(dir, 'model.bin'), sha256: 'a', fetchFn: async () => new Response(body(), { status: 200 }) }).then(() => null, (e) => e);
  assert.equal(err?.code, 'ENOSPC');
  assert.match(setupErrorText(err), /مساحة/);
});

test('SHELL-10: a save that could not be written says so, once a day, and is not «ok»', { skip: NO_WINDOWS }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-ro-'));
  const s = new JsonStore(dir, 'x.json', {}, { log: () => {} });
  assert.equal(await s.write({ a: 1 }), true);
  await rm(join(dir, 'x.json'), { force: true }); await rm(dir, { recursive: true, force: true });
  await symlink('/dev/null', dir); // (the folder is gone: nothing can be written there)
  assert.equal(await s.write({ a: 2 }), false);
  await rm(dir, { force: true }); await mkdir(dir);
  assert.equal(await s.write({ a: 3 }), true, 'and the next one works again');

  const r = await mainApp({ run: async (a) => {
    const fs = await import('node:fs'); const { join: j } = await import('node:path');
    await a.invoke('state:load');
    const before = await a.invoke('memory:save', { version: 1, name: 'شاهر' });
    await a.sleep(300);
    // the disk refuses this one file
    for (const f of fs.readdirSync(a.ud)) if (f.startsWith('memory.json')) fs.rmSync(j(a.ud, f), { force: true });
    fs.mkdirSync(j(a.ud, 'memory.json')); fs.writeFileSync(j(a.ud, 'memory.json', 'x'), '1');
    const saved = [await a.invoke('memory:save', { version: 1, name: 'شاهر السيابي' }), await a.invoke('memory:save', { version: 1, name: 'شاهر' })];
    await a.sleep(200);
    return { before, saved, told: a.events('notice').map((n) => n.text) };
  } });
  assert.equal(r.before, true);
  assert.deepEqual(r.saved, [false, false]);
  assert.equal(r.told.length, 1);
  assert.match(r.told[0], /ما قدرت أحفظ/);
});
