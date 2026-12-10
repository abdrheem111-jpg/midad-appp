import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openMemoryDb, MEMORY_FILE } from '../src/main/memory-db.js';

const DAY = 86400000;
const fakeSafe = (ok = true) => ({
  isEncryptionAvailable: () => ok,
  encryptString: (s) => Buffer.from(`ENC:${Buffer.from(s).toString('base64')}`),
  decryptString: (b) => { const t = String(b); if (!t.startsWith('ENC:')) throw new Error('bad'); return Buffer.from(t.slice(4), 'base64').toString(); },
});

async function tmp() { return mkdtemp(join(tmpdir(), 'k-mem-')); }

test('memory-db: first run copies the old memory once and leaves the old files as they were', async () => {
  const dir = await tmp();
  try {
    const old = { name: 'سعيد', claudeNotes: ['مدرستي مدرسة الخوض'], lessons: { episodes: [{ start: Date.now() - DAY, last: Date.now() - DAY + 1000, period: 'عاشر ٢', topics: ['الكسور'], students: [], stop: '' }] } };
    await writeFile(join(dir, 'memory.json'), JSON.stringify(old));
    await writeFile(join(dir, 'teacher-notes.json'), JSON.stringify({ notes: [{ id: 1, kind: 'like', text: 'يحب الردود القصيرة', at: 1 }], habits: {} }));
    const before = await readFile(join(dir, 'memory.json'), 'utf8');
    const db = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => old });
    await db.flush();
    assert.equal(await readFile(join(dir, 'memory.json'), 'utf8'), before);
    const l = db.list();
    assert.equal(l.facts.length, 2);
    assert.equal(l.episodes.length, 1);
    assert.ok(l.status.migrated);
    // second start: nothing doubled
    const db2 = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => old });
    assert.equal(db2.list().facts.length, 2);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('memory-db: optional encryption with safeStorage (no student name readable on disk)', async () => {
  const dir = await tmp();
  try {
    const db = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => ({}) });
    db.remember({ text: 'مريم عندها موعد طبيب الخميس' });
    assert.equal(await db.setEncrypt(true), true);
    await db.flush();
    const raw = await readFile(join(dir, MEMORY_FILE), 'utf8');
    assert.ok(!raw.includes('مريم'));
    assert.match(raw, /safeStorage/);
    const again = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => ({}) });
    assert.equal(again.list().facts[0].text, 'مريم عندها موعد طبيب الخميس');
    assert.equal(again.list().status.encrypt, true);
    // where Windows cannot encrypt, it says so and stays plain
    const plain = await openMemoryDb({ dir: join(dir, 'p'), safeStorage: fakeSafe(false), readLegacy: async () => ({}) });
    assert.equal(await plain.setEncrypt(true), false);
    await plain.flush(); await again.flush();
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('memory-db: an encrypted file this computer cannot open is kept aside, never overwritten', async () => {
  const dir = await tmp();
  try {
    await writeFile(join(dir, MEMORY_FILE), JSON.stringify({ enc: 'safeStorage', v: 1, data: Buffer.from('garbage').toString('base64') }));
    const logs = [];
    const db = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => ({}), log: (...a) => logs.push(a.join(' ')) });
    db.remember({ text: 'شي جديد بعد' });
    await db.flush();
    const files = await readdir(dir);
    assert.ok(files.some((f) => f.includes('.locked-')), files.join(','));
    assert.ok(logs.some((l) => /could not be opened/.test(l)));
    assert.equal(db.list().status.locked, true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('memory-db: the teacher\'s sentences and the lesson become an episode with a summary when the period ends', async () => {
  const dir = await tmp();
  try {
    let now = new Date(2026, 11, 9, 8, 10).getTime(); // Wednesday 8:10
    const asked = [];
    const db = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => ({}), now: () => now,
      summarize: async (ep) => { asked.push(ep); return 'شرحنا الكسور العشرية، والواجب صفحة ٣٤.'; } });
    db.said('يا خلفون الواجب صفحة ٣٤', 'عاشر ٢ ٨:٠٠ الصبح');
    db.said('ارسم خط الأعداد', 'عاشر ٢ ٨:٠٠ الصبح');
    const schedule = [{ id: 7, days: [3], hour: 8, minute: 0, subject: 'عاشر ٢' }];
    const lessons = { open: { start: now - 5 * 60000, last: now, period: 'عاشر ٢ ٨:٠٠ الصبح', topics: ['الكسور العشرية'], students: ['مريم'], stop: '' }, episodes: [] };
    assert.equal((await db.tick({ schedule, lessons })).length, 0, 'not yet');
    now = new Date(2026, 11, 9, 8, 50).getTime();
    const made = await db.tick({ schedule, lessons });
    assert.equal(made.length, 1);
    assert.equal(made[0].summary, 'شرحنا الكسور العشرية، والواجب صفحة ٣٤.');
    assert.equal(made[0].summaryBy, 'claude');
    assert.deepEqual(made[0].snippets, ['يا خلفون الواجب صفحة ٣٤', 'ارسم خط الأعداد']);
    assert.deepEqual(asked[0].students, ['مريم']);
    assert.equal((await db.tick({ schedule, lessons })).length, 0, 'once only');
    const hits = db.recall({ query: 'الواجب' });
    assert.equal((await hits)[0].item.id, made[0].id);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('memory-db: without Claude the summary is made offline; an empty period leaves nothing', async () => {
  const dir = await tmp();
  try {
    let now = new Date(2026, 11, 9, 9, 50).getTime();
    const db = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => ({}), now: () => now, summarize: async () => null });
    const schedule = [{ id: 1, days: [3], hour: 9, minute: 0, subject: 'سابع ١' }, { id: 2, days: [3], hour: 8, minute: 50, subject: 'فاضي' }];
    const lessons = { episodes: [{ start: new Date(2026, 11, 9, 9, 5).getTime(), last: new Date(2026, 11, 9, 9, 40).getTime(), period: 'سابع ١ ٩:٠٠ الصبح', topics: ['الزوايا'], students: [], stop: '' }] };
    const made = await db.tick({ schedule, lessons });
    assert.equal(made.length, 1);
    assert.equal(made[0].summaryBy, 'local');
    assert.match(made[0].summary, /شرحنا: الزوايا/);
    // the same lesson closed by the page is not added twice later
    now += 60 * 60000;
    assert.equal((await db.tick({ schedule, lessons })).length, 0);
    assert.equal(db.list().episodes.length, 1);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('memory-db: lessons without a timetable still come in once the page closes them', async () => {
  const dir = await tmp();
  try {
    const now = Date.now();
    const db = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => ({}), now: () => now, summarize: async () => null });
    const lessons = { episodes: [{ start: now - 3 * 3600000, last: now - 2 * 3600000, period: '', topics: ['المعادلات'], students: ['سالم'], stop: '' }] };
    const made = await db.tick({ schedule: [], lessons });
    assert.equal(made.length, 1);
    assert.equal((await db.tick({ schedule: [], lessons })).length, 0);
    await db.flush();
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('memory-db: meaning vectors are added in the background and used in recall', async () => {
  const dir = await tmp();
  try {
    const db = await openMemoryDb({ dir, safeStorage: fakeSafe(), readLegacy: async () => ({}) });
    db.remember({ text: 'عاشر ١ ضعيفين في الكسور' });
    db.remember({ text: 'الطلاب يحبون سباق الهجن' });
    const vec = (t) => (/كسور|مسايل|مسائل/.test(t) ? [1, 0] : [0, 1]);
    db.setEmbedder({ name: 'fake', embed: async (t) => vec(t) });
    await db.embedPending();
    const hits = await db.recall({ query: 'المسائل الصعبة' });
    assert.equal(hits[0].item.text, 'عاشر ١ ضعيفين في الكسور');
    assert.equal(db.list().status.model, 'fake');
    // a broken embedder never breaks recall
    db.setEmbedder({ name: 'broken', embed: async () => { throw new Error('x'); } });
    assert.ok(Array.isArray(await db.recall({ query: 'الكسور' })));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
