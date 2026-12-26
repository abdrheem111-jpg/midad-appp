// The review of 5.12, part «shell»: his data, starting and closing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonStore } from '../src/main/storage.js';
import { mainApp, NO_WINDOWS, SETTINGS } from './fixtures/whole-main/index.mjs';

const folder = () => mkdtemp(join(tmpdir(), 'kh-shell-'));
const src = (p) => readFile(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('SHELL-1: a damaged file is put back from its backup on the disk too, for every later read and every later start', async () => {
  const dir = await folder();
  await writeFile(join(dir, 'memory.json.bak'), JSON.stringify({ classroom: { students: ['أحمد', 'مريم'] } }));
  await writeFile(join(dir, 'memory.json'), Buffer.alloc(400)); // what a power cut leaves
  const s = new JsonStore(dir, 'memory.json', {}, { log: () => {} });
  for (let i = 0; i < 2; i += 1) assert.deepEqual((await s.read()).classroom?.students, ['أحمد', 'مريم'], `read ${i + 1}`);
  const next = new JsonStore(dir, 'memory.json', {}, { log: () => {} });
  assert.deepEqual((await next.read()).classroom?.students, ['أحمد', 'مريم'], 'the next start');
});

test('SHELL-1: a file that cannot be read for a moment is not «the first time»: it is tried again, and never written over', async () => {
  const dir = await folder(); const f = join(dir, 'memory.json');
  await mkdir(f); // (a folder in its place: every read fails, as while another program holds the file shut)
  const s = new JsonStore(dir, 'memory.json', {}, { log: () => {} });
  setTimeout(async () => { await rmdir(f); await writeFile(f, JSON.stringify({ name: 'شاهر' })); }, 300);
  assert.equal((await s.read()).name, 'شاهر');
  // it stays shut: the backup is used, and what was there is kept beside the new file
  const dir2 = await folder(); const f2 = join(dir2, 'memory.json');
  await mkdir(f2); await writeFile(join(f2, 'whole.txt'), 'x'); await writeFile(`${f2}.bak`, JSON.stringify({ name: 'أمس' }));
  const s2 = new JsonStore(dir2, 'memory.json', {}, { log: () => {} });
  assert.equal((await s2.read()).name, 'أمس');
  await s2.write({ name: 'اليوم' });
  assert.equal(JSON.parse(await readFile(f2, 'utf8')).name, 'اليوم');
  assert.ok((await readdir(dir2)).some((x) => x.startsWith('memory.unread-')));
});

test('SHELL-1: the whole app: memory.json and settings.json left as zeros come back, however late the page asks, and the next day too', { skip: NO_WINDOWS }, async () => {
  const files = {
    'memory.json.bak': { version: 1, classroom: { students: ['أحمد', 'مريم', 'سالم'] } }, 'settings.json.bak': { ...SETTINGS, teacherTitle: 'أستاذ' },
    'memory.json': Buffer.alloc(800), 'settings.json': Buffer.alloc(300),
  };
  const home = await folder();
  const look = async (a, wait) => { await a.sleep(wait); const s = await a.invoke('state:load'); return [s.memory?.classroom?.students?.length, s.settings.onboarded, s.settings.level]; };
  assert.deepEqual(await mainApp({ home, files, run: look, arg: 2500 }), [3, true, 3]);
  assert.deepEqual(await mainApp({ home, keep: true, run: look, arg: 0 }), [3, true, 3], 'the next start');
});
