import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonStore } from '../src/main/storage.js';

test('storage: a damaged memory file is kept aside and the backup is loaded — never silently replaced (review R3)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-store-'));
  const logs = [];
  let day = '2026-11-01';
  const opts = { log: (m) => logs.push(m), today: () => day };
  const a = new JsonStore(dir, 'memory.json', {}, opts);
  await writeFile(join(dir, 'memory.json'), JSON.stringify({ classroom: { students: ['أحمد', 'مريم'] } }));
  assert.deepEqual((await a.read()).classroom.students, ['أحمد', 'مريم']);
  await a.write({ classroom: { students: ['أحمد', 'مريم', 'سالم'] } }); // first save of the day: the good file is backed up
  assert.ok((await readdir(dir)).includes('memory.json.bak'));
  assert.ok((await readdir(dir)).includes('memory.json.bak-2026-11-01'));
  // the file gets damaged (power cut, disk error)
  await writeFile(join(dir, 'memory.json'), '{"classroom": {"stud');
  const b = new JsonStore(dir, 'memory.json', {}, opts);
  const back = await b.read();
  assert.deepEqual(back.classroom.students, ['أحمد', 'مريم'], 'the backup came back');
  assert.ok((await readdir(dir)).some((f) => f.startsWith('memory.corrupt-')), 'the damaged file is kept for a human');
  assert.ok(logs.some((l) => /damaged/.test(l)) && logs.some((l) => /restored/.test(l)));
});

test('storage: daily backups are kept for a week, and a fresh install starts empty', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-store2-'));
  let day = 1;
  const s = new JsonStore(dir, 'memory.json', { fresh: true }, { log: () => {}, today: () => `2026-11-${String(day).padStart(2, '0')}` });
  assert.deepEqual(await s.read(), { fresh: true });
  await s.write({ n: 0 });
  for (day = 2; day <= 12; day += 1) await s.write({ n: day });
  const daily = (await readdir(dir)).filter((f) => f.startsWith('memory.json.bak-'));
  assert.equal(daily.length, 7);
  assert.equal(JSON.parse(await readFile(join(dir, 'memory.json'), 'utf8')).n, 12);
});

test('teacher notes: two notes at once both stay (atomic, one write at a time), and «انسَ» clears them (R2 R4)', async () => {
  const { TeacherNotes } = await import('../src/main/brain/teacher-notes.js');
  const dir = await mkdtemp(join(tmpdir(), 'kh-notes-'));
  const n = await new TeacherNotes(join(dir, 'teacher-notes.json')).load();
  await Promise.all([n.add('note', 'يحب الأمثلة من الحياة'), n.add('note', 'الحصة الثالثة يتعب الصف')]);
  const again = await new TeacherNotes(join(dir, 'teacher-notes.json')).load();
  assert.equal(again.data.notes.length, 2);
  await again.clear();
  assert.equal((await new TeacherNotes(join(dir, 'teacher-notes.json')).load()).data.notes.length, 0);
});
