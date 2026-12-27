// The review of 5.12, part «shell»: his data, starting and closing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rmdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonStore } from '../src/main/storage.js';
import { CloudSecrets } from '../src/main/secrets.js';
import { openMemoryDb } from '../src/main/memory-db.js';
import { createExecutor } from '../src/main/actions/index.js';
import { createPlatform } from '../src/main/actions/platform.js';
import { createPhoneMic, signPhone } from '../src/main/phone-mic.js';
import { TeacherNotes } from '../src/main/brain/teacher-notes.js';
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

const AT = new Date(2026, 11, 22, 8, 5).getTime(); // Tuesday 08:05, in class
const TIMETABLE = [{ id: 1, days: [2], hour: 8, minute: 0, subject: 'رياضيات عاشر' }];

test('SHELL-3: «انسَ إن …» takes the fact, his own sentence about it, and what a past lesson kept of it', async () => {
  let clock = AT; const dir = await folder();
  const db = await openMemoryDb({ dir, now: () => clock });
  db.store.addEpisode({ kind: 'lesson', period: 'رياضيات عاشر', start: AT - 86400000, summary: 'شرحنا الكسور. ومن كلامك: «سالم عنده مرض السكري لازم يطلع»', topics: ['الكسور'], snippets: ['سالم عنده مرض السكري لازم يطلع', 'الواجب صفحة عشرين'] });
  db.remember({ text: 'سالم عنده مرض السكري' });
  db.said('سالم عنده مرض السكري انتبهوا له', 'رياضيات عاشر'); db.said('اليوم نراجع القسمة', 'رياضيات عاشر');
  assert.ok(db.forget('سالم عنده مرض السكري').length >= 1);
  clock += 50 * 60000;
  await db.tick({ schedule: TIMETABLE, lessons: {} });
  await db.flush();
  const kept = JSON.stringify(await db.recall({ query: 'سالم السكري' })) + JSON.stringify(db.list()) + db.profile() + await readFile(join(dir, 'khalfoun-memory.json'), 'utf8');
  assert.doesNotMatch(kept, /السكري/);
  assert.match(kept, /نراجع القسمة/, 'the rest of the lesson stays');
  assert.match(kept, /الواجب صفحة عشرين/);
});

test('SHELL-3: what Claude noted about him goes with «انسَ إن …» too', async () => {
  const n = await new TeacherNotes(join(await folder(), 'teacher-notes.json')).load();
  await n.add('fact', 'سالم عنده مرض السكري'); await n.add('like', 'يحب الأمثلة من الحياة');
  assert.equal(await n.forgetWords('سالم عنده السكري'), 1);
  assert.deepEqual(n.data.notes.map((x) => x.text), ['يحب الأمثلة من الحياة']);
});

test('SHELL-3, SECURITY-3: «انسَ كل شي» in the whole app: nothing he told is left in any file, nor in the copies beside them', { skip: NO_WINDOWS }, async () => {
  const secret = 'سالم عنده مرض السكري';
  const files = {
    'khalfoun-memory.json': { version: 1, meta: { migrated: { at: 1 }, said: [{ t: Date.now(), text: secret }] }, facts: [{ id: 'f1', text: secret }], episodes: [{ id: 'e1', kind: 'lesson', period: 'عاشر', start: 5, summary: secret, topics: ['الكسور'], snippets: [secret] }] },
    'khalfoun-memory.json.bak': { facts: [{ text: secret }] }, 'khalfoun-memory.json.bak-2026-12-20': { facts: [{ text: secret }] },
    'teacher-notes.json': { notes: [{ id: 1, kind: 'fact', text: secret }], habits: {} }, 'teacher-notes.json.bak': { notes: [{ id: 1, kind: 'fact', text: secret }] },
    'memory.json': { version: 1, claudeNotes: [secret], classroom: { students: ['سالم'] } }, 'memory.json.bak': { claudeNotes: [secret] }, 'memory.corrupt-1700000000000.json': { claudeNotes: [secret] },
    'voice-phrases.json': { v: 1, list: [{ text: `أبشر، ${secret}`, n: 3, s: 3, t: Date.now() }] },
    'khalfoun-log.txt': Buffer.from(`heard «${secret}»\n`), 'khalfoun-log.txt.old': Buffer.from(`heard «${secret}»\n`),
  };
  const left = await mainApp({ files, arg: secret, run: async (a, text) => {
    await a.sleep(600);
    await a.invoke('memory:save', { version: 1, classroom: { students: ['سالم'] } }); // what the page keeps
    const said = await a.invoke('mind:forget-all');
    await a.sleep(300);
    const l = await a.invoke('memory:list');
    return { said, facts: l.facts.length, episodes: l.episodes.length, holds: a.list().filter((f) => (a.read(f) || '').includes(text)), students: JSON.parse(a.read('memory.json')).classroom.students };
  } });
  assert.deepEqual(left, { said: true, facts: 0, episodes: 0, holds: [], students: ['سالم'] });
});

test('SHELL-5: a lesson he deleted in the memory panel stays deleted', async () => {
  let clock = AT; let asked = 0;
  const lessons = { episodes: [{ period: 'رياضيات عاشر', start: AT - 7200000, last: AT - 3600000, topics: ['مشكلة سالم في البيت'], students: ['سالم'], stop: '' }] };
  const db = await openMemoryDb({ dir: await folder(), now: () => clock, summarize: async () => { asked += 1; return null; } });
  await db.tick({ schedule: [], lessons });
  assert.equal(db.remove(db.list().episodes[0].id), true);
  clock += 60000;
  assert.equal((await db.tick({ schedule: [], lessons })).length, 0);
  assert.equal(db.list().episodes.length, 0);
  assert.equal(asked, 1, 'and no new summary is asked for');
});

test('SHELL-13: closing him right after «تذكر إن …» keeps it, and what the page was about to save', { skip: NO_WINDOWS }, async () => {
  const at = await mainApp({ run: async (a) => {
    const page = a.world.windows[0].webContents; const send = page.send.bind(page);
    page.send = (ch, d) => { send(ch, d); if (d?.type === 'save-now') a.invoke('memory:save', { version: 1, name: 'شاهر' }); };
    await a.sleep(300);
    await a.invoke('memory:remember', 'اسم المدير هو خالد');
    return new Promise((r) => { globalThis.__onQuit = () => r({ fact: (a.read('khalfoun-memory.json') || '').includes('خالد'), page: (a.read('memory.json') || '').includes('شاهر') }); a.app.quit(); });
  } });
  assert.deepEqual(at, { fact: true, page: true });
  // a page that does not answer does not keep him open
  const ms = await mainApp({ run: async (a) => { await a.sleep(300); const t = Date.now(); return new Promise((r) => { globalThis.__onQuit = () => r(Date.now() - t); a.app.quit(); }); } });
  assert.ok(ms < 1700, `${ms} ms`);
});

const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(`enc:${s}`), decryptString: (b) => { const t = b.toString(); if (!t.startsWith('enc:')) throw new Error('another profile'); return t.slice(4); } };

test('SHELL-6: a key this Windows user cannot open is not «set», and a key he removed leaves the older copies too', async () => {
  const dir = await folder();
  await writeFile(join(dir, 'cloud.json'), JSON.stringify({ gemini: Buffer.from('other').toString('base64'), audar: safe.encryptString('ak').toString('base64') }));
  await writeFile(join(dir, 'cloud.json.bak'), JSON.stringify({ audar: safe.encryptString('ak').toString('base64') }));
  const s = await new CloudSecrets(new JsonStore(dir, 'cloud.json', {}, { log: () => {} }), safe).load();
  assert.equal(s.status().gemini, false); assert.equal(s.status().audar, true);
  assert.equal(await s.update({ audarKey: '' }), null);
  assert.equal(s.status().audar, false);
  assert.ok(!(await readdir(dir)).some((f) => f.includes('.bak')), 'no older copy holds it');
});

test('SHELL-14: «اقفل الذاكرة بتشفير ويندوز» leaves no readable copy beside it', async () => {
  const dir = await folder();
  for (const n of ['khalfoun-memory.json', 'khalfoun-memory.json.bak', 'khalfoun-memory.json.bak-2026-12-20']) await writeFile(join(dir, n), JSON.stringify({ meta: { migrated: { at: 1 } }, facts: [{ id: 'f1', text: 'مريم عندها صعوبات قراءة' }] }));
  const db = await openMemoryDb({ dir, safeStorage: safe });
  assert.equal(await db.setEncrypt(true), true);
  db.remember({ text: 'الصف العاشر عنده اختبار' }); await db.flush(); // the next backup is made from the locked file
  for (const f of await readdir(dir)) assert.doesNotMatch(await readFile(join(dir, f), 'utf8'), /مريم/, f);
  assert.ok((await readdir(dir)).includes('khalfoun-memory.json.bak'));
  assert.equal((await openMemoryDb({ dir, safeStorage: safe })).list().facts.length, 2);
});

test('SECURITY-2: the reading-aloud check: a pupil’s voice stays on this PC in children’s mode, and with hearing online off', { skip: NO_WINDOWS }, async () => {
  const key = (s) => Buffer.from(`enc:${s}`).toString('base64');
  const read = (settings, use) => mainApp({
    files: { 'settings.json': { ...SETTINGS, ...settings }, 'cloud.json': { gemini: key(`AIza${'q'.repeat(35)}`), azureKey: key('c'.repeat(32)), azureRegion: 'uaenorth', use: { hear: true, brain: true, voice: true, ...use } } },
    run: async (a) => {
      globalThis.__net = async (url) => (/generateContent/.test(url) ? Response.json({ candidates: [{ content: { parts: [{ text: 'ذهب أحمد' }] } }] }) : Response.json({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] }));
      const real = globalThis.fetch; const out = []; globalThis.fetch = async (u) => { out.push(String(u)); return new Response('no', { status: 500 }); };
      await a.invoke('action:run', { type: 'open_tool', params: { tool: 'reading' } }); a.world.fetched.length = 0;
      const r = await a.from('reading', 'rd:transcribe', new Uint8Array(32044).fill(1));
      const info = await a.from('reading', 'rd:info'); globalThis.fetch = real;
      return { service: r.service || r.error, sent: a.world.fetched.length + out.length > 0, cloud: info.cloud };
    },
  });
  assert.deepEqual(await read({ kidsMode: true }, {}), { service: 'no_hearing', sent: false, cloud: false });
  assert.deepEqual(await read({}, { hear: false }), { service: 'no_hearing', sent: false, cloud: false });
  assert.equal((await read({}, {})).sent, true, 'with neither, the ear he set up is used');
});

test('SECURITY-8: a photo of the QR gives nobody his place on the phone page, however long his phone is quiet; on another network the QR is a new one', { skip: process.platform !== 'linux' }, async () => {
  const dir = await folder();
  const makeCert = await import('selfsigned').then((m) => (a, o) => m.default.generate(a, o), () => () => {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k'), '-out', join(dir, 'c'), '-days', '2', '-subj', '/CN=x'], { stdio: 'ignore' });
    return { cert: readFileSync(join(dir, 'c'), 'utf8'), private: readFileSync(join(dir, 'k'), 'utf8') };
  });
  const said = []; const moved = []; const intruders = []; let mine = ['127.0.0.1'];
  const mic = createPhoneMic({ dir, pagePath: new URL('../src/phone/index.html', import.meta.url), makeCert, toQr: async (u) => u, ports: [0], addresses: () => mine.map((address) => ({ address })),
    onAudio() {}, onSay() {}, onStatus() {}, onWhisper: (t) => said.push(t), onNewPhone: (ip) => moved.push(ip), onIntruder: (ip) => intruders.push(ip), getInbox: () => [{ id: 'g1', title: 'تصحيح ورقة مريم' }] });
  const info = await mic.start(); const u = new URL(info.url); const key = u.searchParams.get('k');
  let ts = Date.now(); let secret = '';
  const ask = (from, method, path, { body = '', cookie = '' } = {}) => new Promise((done, bad) => {
    const [name, q = ''] = path.split('?'); ts += 1;
    const r = request({ host: '127.0.0.1', port: u.port, localAddress: from, method, path, rejectUnauthorized: false, headers: { 'x-kh-ts': String(ts), 'x-kh-sig': signPhone(key, method, name, q, ts), ...(cookie ? { cookie } : {}) } },
      (s) => { if (from === '127.0.0.2') secret ||= String(s.headers['set-cookie'] || '').split(';')[0]; s.resume(); s.on('end', () => done(s.statusCode)); });
    r.on('error', bad); r.end(body);
  });
  const realNow = Date.now;
  try {
    assert.equal(await ask('127.0.0.2', 'GET', `/?k=${key}`), 200, 'his phone');
    assert.equal(await ask('127.0.0.2', 'POST', '/hello'), 200);
    Date.now = () => realNow() + 45000; ts = Date.now(); // his phone was in his pocket, locked, for 45 seconds
    assert.equal(await ask('127.0.0.3', 'GET', `/?k=${key}`), 403, 'a pupil with a photo of the QR');
    assert.equal(await ask('127.0.0.3', 'POST', '/whisper', { body: 'افتح الواتساب' }), 403);
    assert.equal(await ask('127.0.0.3', 'POST', '/inbox', { cookie: 'kh=guess' }), 403);
    assert.deepEqual([said, intruders, moved], [[], ['127.0.0.3'], []]);
    assert.equal(await ask('127.0.0.2', 'POST', '/hello'), 200, 'his phone is not locked out');
    assert.equal(await ask('127.0.0.4', 'POST', '/hello', { cookie: secret }), 200, 'his phone with a new address');
    assert.deepEqual(moved, ['127.0.0.4']);
    mine = ['10.0.0.9'];
    const again = new URL((await mic.info()).url);
    assert.notEqual(again.searchParams.get('k'), key, 'on another network: a new QR'); assert.equal(await ask('127.0.0.3', 'GET', `/?k=${key}`), 403);
  } finally { Date.now = realNow; mic.stop(); }
});

test('SECURITY-4: «وضع الأطفال … مواقع آمنة فقط»: no other site opens, by any road, and a search is a safe one', async () => {
  const opened = []; let kidsMode = true;
  const platform = createPlatform({ platform: 'win32', shell: { openExternal: async (u) => { opened.push(u); } }, paths: {}, wait: async () => {}, run: async () => ({ ok: true, stdout: '' }) });
  const ex = createExecutor({ platform, getSettings: () => ({ level: 3, kidsMode }) });
  const web = (url) => ex.run({ type: 'open_web', params: { url } });
  assert.equal((await web('https://any-site.example/')).error, 'kids_mode'); assert.deepEqual(opened, []);
  assert.equal((await web('https://www.youtube.com/watch?v=x')).ok, true); assert.equal((await web('https://www.geogebra.org')).ok, true);
  await ex.run({ type: 'search', params: { query: 'الكسور', engine: 'images' } }); assert.match(opened.at(-1), /google\.com\/search\?udm=2&q=[^&]+&safe=active$/);
  kidsMode = false; assert.equal((await web('https://any-site.example/')).ok, true);
  await ex.run({ type: 'search', params: { query: 'الكسور', engine: 'google' } }); assert.doesNotMatch(opened.at(-1), /safe=/);
});
