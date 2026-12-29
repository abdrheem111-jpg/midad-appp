// 5.13: his memory in his own OneDrive folder: one file for each PC, joined on the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCloudCopy, oneDriveFolder, FOLDER } from '../src/main/learn/cloud-copy.js';

const dir = () => mkdtemp(join(tmpdir(), 'kh-od-'));
const pack = (q) => ({ v: 1, answers: { v: 1, entries: [{ id: q }] }, ways: {}, style: {}, talk: {}, orders: [] });

test('his own OneDrive is used, never the school\'s', async () => {
  const a = await dir(); const b = await dir();
  assert.deepEqual(oneDriveFolder({ OneDriveConsumer: a, OneDriveCommercial: b, OneDrive: b }), { dir: a });
  assert.deepEqual(oneDriveFolder({ OneDriveCommercial: b, OneDrive: b }), { dir: null, why: 'work_only' });
  assert.deepEqual(oneDriveFolder({ OneDrive: a }), { dir: a });
  assert.deepEqual(oneDriveFolder({}), { dir: null, why: 'none' });
  assert.deepEqual(oneDriveFolder({ OneDriveConsumer: join(a, 'gone') }), { dir: null, why: 'none' });
});
test('each PC writes its own file and reads the others\'', async () => {
  const root = await dir(); const one = createCloudCopy({ folder: () => ({ dir: root }), dev: 'aaaa', waitMs: 0 }); const two = createCloudCopy({ folder: () => ({ dir: root }), dev: 'bbbb', waitMs: 0 });
  one.push(pack('x')); await one.flush(); two.push(pack('y')); await two.flush();
  assert.deepEqual((await readdir(join(root, FOLDER))).filter((n) => n.endsWith('.json')).sort(), ['khalfoun-aaaa.json', 'khalfoun-bbbb.json']);
  assert.deepEqual((await one.pull()).map((x) => x.answers.entries[0].id), ['y']);
  assert.deepEqual(await one.pull(), []); // the same copy is not joined twice
  two.push(pack('z')); await two.flush(); assert.deepEqual((await one.pull()).map((x) => x.answers.entries[0].id), ['z']);
});
test('a half-synced or foreign file changes nothing', async () => {
  const root = await dir(); await mkdir(join(root, FOLDER)); await writeFile(join(root, FOLDER, 'khalfoun-cccc.json'), '{"v":1,"answers"'); await writeFile(join(root, FOLDER, 'khalfoun-dddd.json'), '[1,2]'); await writeFile(join(root, FOLDER, 'صورة.json'), '{"v":1}');
  assert.deepEqual(await createCloudCopy({ folder: () => ({ dir: root }), dev: 'aaaa' }).pull(), []);
});
test('no OneDrive, or a full one: nothing breaks and the state says why', async () => {
  const none = createCloudCopy({ folder: () => ({ dir: null, why: 'none' }), dev: 'aaaa', waitMs: 0 }); none.push(pack('x')); await none.flush(); assert.deepEqual(await none.pull(), []); assert.deepEqual(none.state(), { on: false, why: 'none', at: 0 });
  const root = await dir(); const full = createCloudCopy({ folder: () => ({ dir: root }), dev: 'aaaa', waitMs: 0, write: async () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); } }); full.push(pack('x')); await full.flush(); assert.equal(full.state().why, 'full');
});
test('forgetting everything empties his copy too', async () => {
  const root = await dir(); const one = createCloudCopy({ folder: () => ({ dir: root }), dev: 'aaaa', waitMs: 0 }); one.push(pack('x')); await one.flush();
  one.push({ v: 1, answers: { entries: [] } }); await one.flush(); assert.ok(!(await readFile(join(root, FOLDER, 'khalfoun-aaaa.json'), 'utf8')).includes('"x"')); await rm(root, { recursive: true });
});
