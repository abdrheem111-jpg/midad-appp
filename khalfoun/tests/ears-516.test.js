// 5.16: the ears — which one hears, in what order, and what happens when one fails. The services are
// stand-ins here; the real Chrome is tried on Windows (tools/ear-check.mjs, the khalfoun-ears-real workflow).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanHeard } from '../src/core/heard-fix.js';
import { EAR_WORDS } from '../src/core/ear-words.js';
import { findWakeWord } from '../src/core/wake.js';
import { recognize } from '../src/core/intents.js';
import { createEars, wavSamples } from '../src/main/ears/index.js';
import { createGeminiEar, setupMessage, closeReason, pcm64, GEMINI_EAR_LANGS } from '../src/main/ears/gemini-ear.js';
import { createChromeEar, chromeArgs, findChrome } from '../src/main/ears/chrome-ear.js';
import { Hearing } from '../src/ear/hearing.js';
import { LiveEar } from '../src/renderer/live-ear.js';
import { pressVad } from '../src/renderer/silero-vad.js';
import { encodeWav } from '../src/renderer/wav.js';
import { findWhisper } from '../src/main/stt.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const sound = (ms) => new Float32Array(16 * ms).fill(0.1);

// ------------------------------------------------------------------ the words after hearing

test('5.16: what the ears write by habit is put right, and nothing else is touched', () => {
  assert.equal(cleanHeard('سبعة 7:10 '), 'سبعة 7 و10');
  assert.equal(cleanHeard('الساعة 7:10'), 'الساعة 7:10');
  assert.equal(cleanHeard('ذكرني 7:30 بالاجتماع'), 'ذكرني 7:30 بالاجتماع');
  assert.equal(cleanHeard('يا خل فون افتح الحاسبة'), 'يا خلفون افتح الحاسبة');
  assert.equal(cleanHeard('يخلفون كم الساعة.'), 'يا خلفون كم الساعة.');
  assert.equal(cleanHeard('لو سمحت يخلفون ارفع الصوت'), 'لو سمحت يا خلفون ارفع الصوت');
  assert.equal(cleanHeard('خلفونمسح سبورة'), 'خلفون امسح سبورة');
  assert.equal(cleanHeard('خلف ونمسح السبوره'), 'خلفون امسح السبورة');
  assert.equal(cleanHeard('وقف خلف وناظر الباب'), 'وقف خلف وناظر الباب');
  assert.equal(cleanHeard('يا خلفونكتب الأحمر'), 'يا خلفون اكتب الأحمر');
  assert.equal(cleanHeard('خلفون يفتح الآلة الحاسبة'), 'خلفون افتح الآلة الحاسبة');
  assert.equal(cleanHeard('يا خلفوني ارسم مثلث'), 'يا خلفون ارسم مثلث');
  assert.equal(cleanHeard('زين يا خلفون شغلي المؤقت'), 'زين يا خلفون شغل المؤقت');
  assert.equal(cleanHeard('الطالب يفتح الكتاب'), 'الطالب يفتح الكتاب');
  assert.equal(cleanHeard('اكتبي يا سارة'), 'اكتبي يا سارة');
  assert.equal(cleanHeard('يا خلفون افتح الحاسبة'), 'يا خلفون افتح الحاسبة');
  assert.equal(cleanHeard('الطلاب يخلفون المواعيد'), 'الطلاب يخلفون المواعيد');
  assert.equal(cleanHeard('مساحة المثلث 5 في 10'), 'مساحة المثلث 5 في 10');
  assert.equal(cleanHeard(null), '');
  for (const t of ['يخلفون حل المعادلة', 'يخلفون افتح البوربوينت', 'خلفونمسح سبورة']) assert.equal(findWakeWord(cleanHeard(t)).found, true, t);
});

test('5.16: what goes into his documents is spelled right, and «his» stays «his»', () => {
  for (const [was, is] of [
    ['مساحه المثلث تساوي نص القاعده في الارتفاع', 'مساحة المثلث تساوي نص القاعدة في الارتفاع'], ['اكتبوا على السبوره السؤال الثاني', 'اكتبوا على السبورة السؤال الثاني'],
    ['ابغاك تسوي اختبار قصير عشر اسئله', 'ابغاك تسوي اختبار قصير عشر أسئلة'], ['المتوسط الحسابي للاعداد اربعه وسته وثمانيه', 'المتوسط الحسابي للأعداد أربعة وستة وثمانية'],
    ['يا خلفون اكتب بالاحمر', 'يا خلفون اكتب بالأحمر'], ['خلفون اشرح المساله', 'خلفون اشرح المسألة'], ['عيدها مره ثانيه بشويش', 'عيدها مرة ثانية بشويش'],
  ]) assert.equal(cleanHeard(was), is);
  // his notebook, his hand, write it, the clock's alarm, and words already right
  for (const t of ['اللي يخلص يجيب دفتره', 'يرفع يده', 'امسح اللي كتبته', 'المنبه', 'بسم الله', 'الوجه الثاني', 'الاتجاه', 'مساحة المثلث', 'سكرها']) assert.equal(cleanHeard(t), t);
  assert.equal(cleanHeard('سكرها النافذه'), 'سكرها النافذة');
});

test('5.16: «شغل المؤقت خمس دقايق» is the timer, not a program called «المؤقت خمس دقايق»', () => {
  for (const t of ['شغل المؤقت خمس دقايق', 'شغل المؤقت خمس دقائق', 'حط المؤقت 5 دقائق', 'مؤقت خمس دقايق']) {
    const r = recognize(cleanHeard(t)); assert.equal(r.intent, 'timer', t); assert.equal(r.slots.minutes, 5);
  }
  assert.notEqual(recognize('وقف المؤقت').intent, 'timer');
});

test('5.16: his name alone, cut short by the ear, still wakes him; a pupil called خلف does not', () => {
  assert.deepEqual(findWakeWord('خلف'), { found: true, rest: '' });
  assert.deepEqual(findWakeWord('يا خلف.'), { found: true, rest: '' });
  assert.equal(findWakeWord('خلف', { students: ['خلف بن سالم'] }).found, false);
  assert.equal(findWakeWord('خلف الباب').found, false);
});

test('5.16: the words an ear is told to expect are general ones, a hundred at most', () => {
  assert.ok(EAR_WORDS.length <= 100 && EAR_WORDS.length > 60);
  assert.equal(new Set(EAR_WORDS).size, EAR_WORDS.length);
  assert.ok(EAR_WORDS.includes('خلفون'));
});

// ------------------------------------------------------------------ which ear

/** A stand-in ear. */
function fakeEar(name, { answer = { ok: true, text: `من ${name}` }, ready = true, usable = true, endMs = 5 } = {}) {
  const e = { name, ready, usable, answer, started: 0, sessions: [],
    async look() { return true; }, async start() { e.started += 1; e.ready = true; return true; }, stop() { e.usable = false; },
    session(s) {
      const one = { sound: 0, cancelled: false, order: [] };
      e.sessions.push(one);
      return { service: name, push(x) { one.sound += x.length; s.onPartial?.('كلام'); }, async end() { await wait(endMs); return typeof e.answer === 'function' ? e.answer(one) : e.answer; }, cancel() { one.cancelled = true; } };
    } };
  return e;
}
const wavOf = (x) => encodeWav(x, 16000);

test('5.16: Chrome hears first, then Gemini, then Azure; nothing when the setting is off', async () => {
  const chrome = fakeEar('chrome'); const gemini = fakeEar('gemini'); let on = true;
  const azure = { usable: () => true, session: () => null, batch: async () => ({ ok: true, text: 'أزور' }) };
  const ears = createEars({ chrome, gemini, azure, on: () => on });
  assert.equal(ears.name, 'chrome'); assert.equal(ears.free, true);
  const parts = [];
  const s = ears.stream({ onPartial: (t) => parts.push(t), wav: wavOf });
  s.push(sound(100));
  assert.deepEqual(await s.end(), { ok: true, text: 'من chrome', service: 'chrome' });
  assert.deepEqual(parts, ['كلام']);
  chrome.usable = false; assert.equal(ears.name, 'gemini');
  gemini.usable = false; assert.equal(ears.name, 'azure'); assert.equal(ears.free, false);
  on = false; assert.equal(ears.any, false); assert.equal(ears.stream({ wav: wavOf }), null);
});

test('5.16: while Chrome opens, the ready one hears; alone, a recorded sentence waits for it', async () => {
  const chrome = fakeEar('chrome', { ready: false }); const gemini = fakeEar('gemini');
  const both = createEars({ chrome, gemini });
  const s = both.stream({ wav: wavOf });
  assert.equal(s.service, 'gemini'); assert.equal(chrome.started, 1);
  const alone = fakeEar('chrome', { ready: false }); const ears = createEars({ chrome: alone });
  assert.equal(ears.stream({ wav: wavOf }), null);
  alone.ready = false;
  assert.equal((await ears.batch(wavOf(sound(200)))).text, 'من chrome');
});

test('5.16: an ear that fails gives the same sound to the next one: the sentence is not lost', async () => {
  const chrome = fakeEar('chrome', { answer: { ok: false, error: 'network' } }); const gemini = fakeEar('gemini');
  const ears = createEars({ chrome, gemini });
  const s = ears.stream({ wav: wavOf });
  for (let i = 0; i < 10; i += 1) s.push(sound(85));
  const r = await s.end();
  assert.equal(r.text, 'من gemini');
  assert.equal(gemini.sessions[0].sound, 16 * 850, 'all of it, from the first word');
  // …and it is not asked again about a sentence right after its failure
  assert.equal((await ears.batch(wavOf(sound(300)))).service, 'gemini');
});

test('5.16: no words in the sound is an answer (a cough), not a failure', async () => {
  const chrome = fakeEar('chrome', { answer: { ok: false, error: 'empty' } });
  const ears = createEars({ chrome });
  const s = ears.stream({ wav: wavOf }); s.push(sound(600));
  assert.deepEqual(await s.end(), { ok: true, text: '', ms: 0, service: 'chrome' });
  assert.equal((await ears.batch(wavOf(sound(300)))).ok, true);
});

test('5.16: a short call that came back empty is asked about once more, louder; not while he says the next thing', async () => {
  let n = 0; const sizes = [];
  const chrome = fakeEar('chrome', { answer: (one) => { n += 1; sizes.push(one.sound); return n === 2 ? { ok: true, text: 'خلفون' } : { ok: false, error: 'empty' }; } });
  const ears = createEars({ chrome });
  const s = ears.stream({ wav: wavOf }); s.push(sound(900));
  assert.equal((await s.end()).text, 'خلفون');
  assert.deepEqual(sizes, [14400, 18400]);
  const long = ears.stream({ wav: wavOf }); long.push(sound(5000)); assert.equal((await long.end()).text, ''); assert.equal(n, 3, 'a long one is not');
  const a = ears.stream({ wav: wavOf }); a.push(sound(900)); const end = a.end(); const b = ears.stream({ wav: wavOf });
  assert.equal((await end).text, ''); assert.equal(n, 4); b.cancel();
});

test('5.16: two sentences one after the other keep their own words and their order', async () => {
  let n = 0;
  const chrome = fakeEar('chrome', { endMs: 40, answer: (one) => { n += 1; return { ok: true, text: `${n}:${one.sound / 16}` }; } });
  const ears = createEars({ chrome });
  const a = ears.stream({ wav: wavOf }); a.push(sound(500));
  const endA = a.end();
  const b = ears.stream({ wav: wavOf }); b.push(sound(300)); // he goes on before the first one's last words came
  assert.equal(chrome.sessions.length, 1, 'the second waits for the first to finish');
  b.push(sound(200));
  assert.equal((await endA).text, '1:500');
  assert.equal((await b.end()).text, '2:500', 'and has all its sound');
});

test('5.16: WAV bytes come back as the samples they were', () => {
  const x = Float32Array.from([0, 0.5, -0.5, 0.25]);
  const y = wavSamples(encodeWav(x, 16000));
  assert.equal(y.length, 4); for (let i = 0; i < 4; i += 1) assert.ok(Math.abs(x[i] - y[i]) < 0.001);
});

// ------------------------------------------------------------------ the page's sentence

test('5.16: a sentence on the page: its sound waits for the ear, then goes from the start; its words are its own', async () => {
  const log = []; let opened;
  const stt = { streamStart: () => new Promise((r) => { opened = () => { log.push('start'); r({ ok: true }); }; }), streamPush: (f) => log.push(f.length), streamEnd: async () => { log.push('end'); return { ok: true, text: 'نص' }; }, streamCancel: () => log.push('cancel') };
  const ear = new LiveEar({ stt });
  ear.begin(sound(1)); ear.frame(sound(2));
  await wait(1); opened(); await wait(1);
  ear.frame(sound(3));
  const first = ear.take();
  assert.equal(ear.now, null);
  assert.deepEqual(await first.words, { ok: true, text: 'نص' });
  assert.deepEqual(log, ['start', 16, 32, 48, 'end']);
});

test('5.16: the next sentence never takes the words of the one before it, even when the ear opens late', async () => {
  const log = []; const waiting = [];
  const stt = { streamStart: () => new Promise((r) => { log.push('start'); waiting.push(() => r({ ok: true })); }), streamPush: (f) => log.push(f.length / 16), streamEnd: async () => { log.push('end'); return { ok: true, text: String(log.filter((x) => x === 'end').length) }; }, streamCancel: () => log.push('cancel') };
  const ear = new LiveEar({ stt });
  ear.begin(sound(1)); const a = ear.take(); // over before the ear opened
  ear.begin(sound(2)); await wait(1);
  assert.deepEqual(log, ['start'], 'the second is not started before the first sent its end');
  waiting.shift()(); assert.equal((await a.words).text, '1'); await wait(1);
  waiting.shift()(); await wait(1);
  assert.equal((await ear.take().words).text, '2');
  assert.deepEqual(log, ['start', 1, 'end', 'start', 2, 'end']);
});

test('5.18: he is interrupted: the sentence starts again twice in a moment, and the dropped one never cancels the new one', async () => {
  // the main process as it is: one stream at a time, a cancel ends whichever is open
  let open = null; let n = 0; const later = (v) => new Promise((r) => { setTimeout(() => r(v), 4); });
  const stt = { streamStart: () => { n += 1; open = { id: n, got: 0 }; return later({ ok: true }); }, streamPush: (f) => { if (open) open.got += f.length; },
    streamEnd: () => { const s = open; open = null; return later(s ? { ok: true, text: `«${s.got}»` } : { ok: false, error: 'none' }); }, streamCancel: () => { open = null; } };
  const ear = new LiveEar({ stt });
  ear.begin(new Float32Array(1)); await wait(12); ear.frame(new Float32Array(2)); // over his own voice
  ear.begin(new Float32Array(10)); await null; ear.begin(new Float32Array(10)); // his voice stops: two restarts
  ear.frame(new Float32Array(20)); await wait(25); ear.frame(new Float32Array(30));
  assert.deepEqual(await ear.take().words, { ok: true, text: '«60»' });
});

test('5.16: a sentence that is not for him stops going out, and one kept for his own ear never starts', async () => {
  const log = [];
  const stt = { streamStart: async () => { log.push('start'); return { ok: true }; }, streamPush: () => log.push('push'), streamEnd: async () => { log.push('end'); return { ok: true, text: 'x' }; }, streamCancel: () => log.push('cancel') };
  const ear = new LiveEar({ stt });
  ear.begin(sound(1)); await wait(1);
  ear.quiet(); ear.frame(sound(1));
  const t = ear.take(); assert.equal(t.st.dropped, true);
  assert.deepEqual(log, ['start', 'push', 'cancel']);
  ear.begin(sound(1), { wait: true }); ear.frame(sound(1));
  assert.equal(await ear.take().words, null);
  assert.equal(log.length, 3, 'no sound of it went out');
  ear.begin(sound(1), { wait: true }); ear.open(); await wait(1);
  assert.equal((await ear.take().words).ok, true);
});

// ------------------------------------------------------------------ Chrome's page

test('5.16: a recogniser that ends early starts again and keeps the words before', async () => {
  const said = []; const recs = []; const cues = [];
  const h = new Hearing({ make: () => { const r = { start() { recs.push(r); setTimeout(() => r.onaudiostart?.()); }, stop() { setTimeout(() => r.onend()); }, abort() {} }; return r; },
    track: {}, lang: 'ar-OM', go: () => cues.push('go'), wait: () => cues.push('wait'), drain: () => { cues.push('drain'); setTimeout(() => h.drained()); }, tell: (o) => said.push(o) });
  const words = (r, list) => r.onresult({ results: list.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: f })) });
  h.start(); await wait(3);
  words(recs[0], [['اكتب على', false]]); words(recs[0], [['اكتب على السبورة', true]]);
  recs[0].onend(); await wait(3); // Chrome ended by itself
  assert.equal(recs.length, 2);
  words(recs[1], [['السؤال الثاني', false]]);
  assert.equal(said.at(-1).text, 'اكتب على السبورة السؤال الثاني');
  h.end(); await wait(90);
  assert.deepEqual(said.at(-1), { t: 'last', text: 'اكتب على السبورة السؤال الثاني', error: '' });
  assert.deepEqual(cues, ['go', 'wait', 'go', 'drain']);
});

test('5.18: a whole recording is played at the speed of speech: its last words are waited for from its end, not from the moment it was given', async () => {
  const said = []; let rec = null;
  const h = new Hearing({ make: () => { rec = { start() { setTimeout(() => rec.onaudiostart()); }, stop() { rec.onresult({ results: [Object.assign([{ transcript: 'شغل المؤقت خمس دقائق' }], { isFinal: true })] }); rec.onend(); }, abort() {} }; return rec; },
    track: {}, lang: 'ar-OM', go: () => {}, drain: () => { setTimeout(() => h.drained(), 300); }, tell: (o) => said.push(o), later: (f, ms) => setTimeout(f, ms / 10), never: clearTimeout }); // (its waits ten times shorter)
  h.start(); await wait(5);
  rec.onresult({ results: [Object.assign([{ transcript: 'شغل المؤ' }], { isFinal: false })] });
  h.end(); await wait(250);
  assert.notEqual(said.at(-1).t, 'last'); // still playing
  await wait(90);
  assert.deepEqual(said.at(-1), { t: 'last', text: 'شغل المؤقت خمس دقائق', error: '' });
});

/** A stand-in for the ws server, and a Chrome that answers like the page. */
function fakeChrome({ ready = true, hear = () => ({ text: 'يا خلفون' }) } = {}) {
  const spawned = []; let onMsg = null; const sent = [];
  class Line extends EventEmitter { send(x) { sent.push(x); if (typeof x === 'string') { const m = JSON.parse(x); if (m.t === 'end') setTimeout(() => this.emit('message', JSON.stringify({ t: 'last', id: m.id, error: '', ...hear() }), false)); } } close() { this.sock.destroy(); this.emit('close'); } }
  class Server { handleUpgrade(q, s, h, done) { onMsg = new Line(); onMsg.sock = s; done(onMsg); setTimeout(() => onMsg.emit('message', JSON.stringify({ t: 'ready', ok: ready }), false)); } }
  return { Server, spawned, sent, spawn: (exe, args) => {
    const p = new EventEmitter(); p.kill = () => { p.killed = true; }; spawned.push({ exe, args, p });
    // the page opens its line
    const u = new URL(args.at(-1));
    import('node:http').then(({ request }) => { const r = request({ host: u.hostname, port: u.port, path: u.pathname.replace('ear.html', 'line'), headers: { connection: 'Upgrade', upgrade: 'websocket', origin: u.origin } }); r.on('error', () => {}); r.end(); });
    return p;
  } };
}

test('5.16: the Chrome ear opens its own page once, hears a sentence, and rests when the service fails', async () => {
  let t = 1000; const fake = fakeChrome(); const notes = [];
  const ear = createChromeEar({ dir: '/tmp/x', exe: '/chrome', spawn: fake.spawn, Server: fake.Server, now: () => t, log: (...a) => notes.push(a.join(' ')) });
  assert.equal(ear.ready, false); assert.equal(ear.session({}), null);
  assert.equal(await ear.start(), true); await ear.start();
  assert.equal(fake.spawned.length, 1); assert.equal(ear.ready, true);
  const s = ear.session({}); s.push(sound(10));
  const r = await s.end();
  assert.equal(r.text, 'يا خلفون'); assert.equal(r.service, 'chrome');
  assert.ok(fake.sent.some((x) => Buffer.isBuffer(x) && x.length === 640), 'the sound goes as it is');
  ear.stop(); assert.equal(ear.usable, false);

  const bad = fakeChrome({ hear: () => ({ text: '', error: 'network' }) });
  const ear2 = createChromeEar({ dir: '/tmp/x', exe: '/chrome', spawn: bad.spawn, Server: bad.Server, now: () => t });
  await ear2.start();
  for (let i = 0; i < 3; i += 1) assert.equal((await ear2.session({}).end()).ok, false);
  assert.equal(ear2.usable, false, 'three failures in a row: the next ear is used');
  t += 21000; assert.equal(ear2.usable, true, '…and this one is tried again later');
  ear2.stop();
  const none = createChromeEar({ dir: '/tmp/x', find: async () => null, Server: fake.Server });
  assert.equal(await none.start(), false); assert.equal(none.usable, false);
});

test('5.16: Chrome runs out of sight with a profile of its own, and only what the page needs is served', async () => {
  const args = chromeArgs({ url: 'http://127.0.0.1:1/s/ear.html', dir: 'C:\\x' });
  assert.ok(args.includes('--headless=new') && args.includes('--user-data-dir=C:\\x'));
  assert.ok(!args.some((a) => /disable-web-security|no-sandbox|remote-debugging/.test(a)));
  const dir = await mkdtemp(join(tmpdir(), 'chrome-')); await writeFile(join(dir, 'c.exe'), '');
  assert.equal(await findChrome({ env: { KHALFOUN_CHROME: join(dir, 'c.exe') }, platform: 'win32' }), join(dir, 'c.exe'));
  const fake = fakeChrome(); const ear = createChromeEar({ dir, exe: '/chrome', spawn: fake.spawn, Server: fake.Server });
  await ear.start();
  const url = fake.spawned[0].args.at(-1);
  assert.equal((await fetch(url)).status, 200);
  assert.equal((await fetch(new URL('/ear.html', url))).status, 404, 'not without the secret');
  assert.equal((await fetch(url.replace('ear.html', '..%2f..%2fpackage.json'))).status, 404);
  ear.stop();
});

// ------------------------------------------------------------------ Gemini's line

function fakeGoogle(behave) {
  const made = [];
  return { made, WebSocket: class extends EventEmitter {
    constructor(url, opts) { super(); this.url = url; this.opts = opts; this.got = []; made.push(this); setTimeout(() => this.emit('open')); }
    send(x) { const m = JSON.parse(x); this.got.push(m); setTimeout(() => behave(this, m, made.length)); }
    close() { this.shut = true; }
    say(o) { this.emit('message', JSON.stringify(o)); }
  } };
}

test('5.16: Gemini hears a sentence live, marked by our own detector, with his words to expect', async () => {
  const g = fakeGoogle((w, m) => {
    if (m.setup) w.say({ setupComplete: {} });
    if (m.realtimeInput?.audio) w.say({ serverContent: { interimInputTranscription: { text: 'يا خلفون اكتب' } } });
    if (m.realtimeInput?.activityEnd) w.say({ serverContent: { inputTranscription: { text: 'يا خلفون اكتب بالأحمر' }, turnComplete: true } });
  });
  const ear = createGeminiEar({ key: () => 'k', WebSocket: g.WebSocket, words: () => EAR_WORDS });
  const parts = []; const s = ear.session({ onPartial: (t) => parts.push(t) });
  s.push(sound(100)); await wait(10); s.push(sound(100)); await wait(5);
  const r = await s.end();
  assert.equal(r.text, 'يا خلفون اكتب بالأحمر'); assert.equal(parts[0], 'يا خلفون اكتب');
  const w = g.made[0];
  assert.equal(w.opts.headers['x-goog-api-key'], 'k'); assert.ok(!w.url.includes('key='), 'the key is never in an address');
  assert.deepEqual(w.got.map((m) => Object.keys(m.realtimeInput || m)[0]), ['setup', 'activityStart', 'audio', 'audio', 'activityEnd']);
  assert.deepEqual(w.got[0].setup.inputAudioTranscription.languageCodes, GEMINI_EAR_LANGS[0]);
  ear.stop();
});

test('5.16: what Gemini refuses is left out step by step; a bad key stops it, a full quota rests it', async () => {
  const seen = [];
  const g = fakeGoogle((w, m) => {
    if (!m.setup) return;
    const h = m.setup.inputAudioTranscription; seen.push([h.languageCodes?.[0] || 'auto', Boolean(h.customVocabulary)]);
    if (h.languageCodes?.[0] === 'ar-OM') w.emit('close', 1007, 'language code ar-OM is not supported');
    else if (h.customVocabulary) w.emit('close', 1007, 'custom vocabulary is not available');
    else w.say({ setupComplete: {} });
  });
  const ear = createGeminiEar({ key: () => 'k', WebSocket: g.WebSocket, words: () => ['خلفون'] });
  assert.equal(await ear.open(), true);
  assert.deepEqual(seen, [['ar-OM', true], ['ar-EG', true], ['ar-EG', false]]);
  let key = 'bad';
  const no = fakeGoogle((w) => w.emit('close', 1007, 'API key not valid. Please pass a valid API key.'));
  const e2 = createGeminiEar({ key: () => key, WebSocket: no.WebSocket });
  assert.equal((await e2.session({}).end()).ok, false);
  assert.equal(e2.usable, false); assert.equal(e2.problem, 'bad_key');
  key = 'new'; assert.equal(e2.usable, true);
  key = ''; assert.equal(e2.usable, false, 'no key (or the kids\u2019 mode): not used');
  let t = 0; const full = fakeGoogle((w) => w.emit('close', 1011, 'You exceeded your current quota'));
  const e3 = createGeminiEar({ key: () => 'k', WebSocket: full.WebSocket, now: () => t });
  await e3.session({}).end(); assert.equal(e3.usable, false);
  t += 1800001; assert.equal(e3.usable, true);
});

test('5.16: a dropped Gemini sentence closes its line, so its words never land in the next one', async () => {
  const g = fakeGoogle((w, m) => { if (m.setup) w.say({ setupComplete: {} }); if (m.realtimeInput?.activityEnd) w.say({ serverContent: { inputTranscription: { text: 'الثانية' }, turnComplete: true } }); });
  const ear = createGeminiEar({ key: () => 'k', WebSocket: g.WebSocket });
  const a = ear.session({}); a.push(sound(50));
  for (let i = 0; i < 200 && !g.made[0].got.some((m) => m.realtimeInput?.audio); i += 1) await wait(5); // the line is up (Windows' timers are slower)
  a.cancel();
  assert.equal(g.made[0].shut, true);
  const b = ear.session({}); b.push(sound(50));
  g.made[0].say({ serverContent: { inputTranscription: { text: 'الأولى' } } });
  await wait(8); assert.equal((await b.end()).text, 'الثانية');
  ear.stop();
  assert.equal(closeReason(1011, 'RESOURCE_EXHAUSTED'), 'quota'); assert.equal(closeReason(1006, ''), 'closed');
  assert.equal(Buffer.from(pcm64(Float32Array.from([1, -1])), 'base64').readInt16LE(0), 32767);
  assert.equal(setupMessage({ model: 'm', langs: [], words: [] }).setup.realtimeInputConfig.automaticActivityDetection.disabled, true);
});

// ------------------------------------------------------------------ the button, the local ear, the page

test('5.16: the button waits a longer pause than the listener, and a knock does not end it', async () => {
  const probs = []; const model = { prob: async () => probs.shift() ?? 0, reset() {} };
  const v = pressVad(model, { endMs: 900 });
  const run = async (frames, p) => { for (let i = 0; i < frames; i += 1) probs.push(p); const x = new Float32Array(512 * frames).fill(p ? 0.2 : 0.0001); await v.push(x); };
  await run(4, 0.9); assert.equal(v.spoke, true); // a knock: 130 ms
  await run(30, 0); assert.equal(v.ended, false); assert.equal(v.spoke, false);
  await run(20, 0.9); await run(20, 0); // he pauses 640 ms
  assert.equal(v.ended, false);
  await run(10, 0.9); await run(30, 0); assert.equal(v.ended, true);
});

test('5.16: the «دقيق» pack really runs the strong model, and the quick one stays for the name', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'voice-'));
  for (const f of ['whisper-cli.exe', 'ggml-base.bin', 'ggml-large-v3-turbo-q5_0.bin']) await writeFile(join(dir, f), 'x');
  const w = await findWhisper({ dirs: [dir], env: {} });
  assert.match(w.model, /turbo-q5_0/); assert.match(w.wakeModel, /ggml-base/);
});

test('5.16: the wiring: every sentence takes its own words, and nothing of the kids\u2019 mode goes to Gemini', () => {
  const overlay = read('src/renderer/overlay.js'); const main = read('src/main/main.js');
  assert.match(overlay, /const live = recorder\.active \? null : liveEar\.take\(\);/);
  assert.doesNotMatch(overlay, /streaming\.named/);
  assert.match(overlay, /onReady: \(\) => \{ sounds\.cue\('start'\);/, 'the sound comes when the microphone is open');
  assert.match(main, /fast: sttFast \|\| \(hasStrong\(\) && strongEar !== 'quick'\)/, 'the heavy local model hears only where it is quick');
  assert.match(main, /settings\.kidsMode \? '' : secrets\.geminiKey/);
  assert.match(main, /ears\?\.stop\(\); whisperServer\?\.stop\(\)/, 'his Chrome closes with him');
  assert.match(read('src/renderer/index.html'), /id="hear-now"/);
});
