// The review of 5.12: a Chrome ear that is stuck, slow or without internet is noticed, replaced and tried again soon
// (EARS-8, EARS-9), and an order cut short by a slow line is never carried out as if it were whole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { Hearing } from '../src/ear/hearing.js';
import { createChromeEar } from '../src/main/ears/chrome-ear.js';
import { createEars } from '../src/main/ears/index.js';
import { encodeWav } from '../src/renderer/wav.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const wavOf = (x) => encodeWav(x, 16000);
const sound = (ms) => new Float32Array(16 * ms).fill(0.1);

/** Chrome's recogniser on a line where every word comes `lat` ms after it was said (time runs ten times faster). */
function slowHearing(text, { lat, stopsAfter = Infinity, ends = true, lastMs } = {}) {
  const words = text ? text.split(' ') : []; const each = 330;
  return new Promise((done) => {
    let r; const t0 = Date.now(); const fast = (f, ms) => setTimeout(f, ms / 10);
    const h = new Hearing({ track: {}, lang: 'ar-OM', lastMs, go() {}, drain: () => setTimeout(() => h.drained(), 0), later: fast, never: clearTimeout,
      tell: (o) => { if (o.t === 'last') done({ text: o.text, error: o.error, ms: (Date.now() - t0) * 10 - words.length * each }); },
      make: () => { r = { start() { fast(() => r.onaudiostart?.(), 0); words.forEach((_, i) => { if (i < stopsAfter) fast(() => { r.onresult?.({ results: [Object.assign([{ transcript: words.slice(0, i + 1).join(' ') }], { isFinal: i === words.length - 1 })] }); if (i === words.length - 1 && ends) r.onend?.(); }, (i + 1) * each + lat); }); }, stop() { if (!words.length && ends) fast(() => r.onend?.(), lat); }, abort() {} }; return r; } });
    h.start(); fast(() => h.end(), words.length * each);
  });
}
const ORDER = 'يا خلفون امسح السؤال الأول بس وخل الباقي';

test('EARS-8: the words of a slow line are waited for while they still come: the order is whole', async () => {
  for (const lat of [300, 1000, 2500, 3200]) { const r = await slowHearing(ORDER, { lat }); assert.deepEqual([r.text, r.error], [ORDER, ''], `${lat} ms late`); }
});

test('EARS-8: what is cut short says so, and so does a service that says nothing', async () => {
  const cut = await slowHearing(ORDER, { lat: 1500, stopsAfter: 5 });
  assert.deepEqual([cut.text, cut.error], ['يا خلفون امسح السؤال الأول', 'late']); assert.ok(cut.ms < 8000, `${cut.ms} ms`);
  assert.deepEqual(await slowHearing('يا خلفون', { lat: 9000 }).then((r) => [r.text, r.error]), ['', 'late']);
  assert.deepEqual(await slowHearing('', { lat: 300 }).then((r) => [r.text, r.error]), ['', ''], 'a cough: it listened, and there were no words');
  assert.deepEqual(await slowHearing('كم الساعة', { lat: 300, ends: false }).then((r) => [r.text, r.error]), ['كم الساعة', ''], 'settled words are whole, whether its end comes or not');
  assert.deepEqual(await slowHearing('يا خلفون', { lat: 3000, lastMs: 3600 }).then((r) => [r.text, r.error]), ['يا خلفون', ''], 'asked again, it waits longer');
});

/** A stand-in for Chrome and the ws server; on(line, message) answers. */
function fakeChrome(on) {
  const spawned = []; const sent = [];
  class Line extends EventEmitter { send(x) { const m = typeof x === 'string' ? JSON.parse(x) : x; sent.push(m); on(this, m); } say(o) { setImmediate(() => this.emit('message', JSON.stringify(o), false)); } close() { setImmediate(() => this.emit('close')); } }
  class Server { handleUpgrade(_q, s, _h, done) { s.unref(); const l = new Line(); done(l); l.say({ t: 'ready', ok: true }); } }
  return { Server, spawned, sent, spawn: (_exe, args) => {
    const p = new EventEmitter(); p.kill = () => {}; spawned.push(p); const u = new URL(args.at(-1));
    const r = request({ host: u.hostname, port: u.port, path: u.pathname.replace('ear.html', 'line'), headers: { connection: 'Upgrade', upgrade: 'websocket', origin: u.origin } }); r.on('error', () => {}); r.on('socket', (s) => s.unref()); r.end();
    return p;
  } };
}
/** A school day on a made-up clock: he says something every 6 s, main looks after the ears every 15 s. */
async function day(answer, { from, to, until }) {
  let t = 1e6; const at = () => (t - 1e6) / 1000; let back = null; const notes = [];
  const f = fakeChrome((line, m) => { if (m.t === 'end') { const a = answer(at()); if (a) line.say({ t: 'last', id: m.id, ...a }); } });
  const chrome = createChromeEar({ dir: '/tmp/x', exe: '/chrome', spawn: f.spawn, Server: f.Server, now: () => t, log: (...a) => notes.push(`${Math.round(at())}s ${a.join(' ')}`) });
  const ears = createEars({ chrome, now: () => t, on: () => true });
  ears.warm(); await wait(40);
  for (; at() < until && back === null; t += 1000) {
    if (at() % 15 === 0) { ears.warm(); await wait(25); }
    if (at() % 6 === 0) { const s = ears.stream({ wav: wavOf }); if (s) { s.push(sound(1000)); const r = await s.end(60); if (at() >= to && r?.text) back = at() - to; } }
  }
  chrome.stop(); void from;
  return { back, spawned: f.spawned.length, notes };
}
const HEARD = { text: 'يا خلفون', error: '' };

test('EARS-9: the internet comes back after 5 minutes: he hears again within half a minute', async () => {
  for (const away of [60, 300]) { const r = await day((s) => (s < 60 || s >= 60 + away ? HEARD : { text: '', error: 'network' }), { from: 60, to: 60 + away, until: 60 + away + 900 }); assert.ok(r.back !== null && r.back <= 35, `${away} s away → ${r.back} s\n${r.notes.join('\n')}`); }
});

test('EARS-8: a page that does not answer any more is replaced by a fresh one, at once', async () => {
  const r = await day((s) => (s >= 60 && s < 90 ? null : HEARD), { from: 60, to: 90, until: 300 });
  assert.ok(r.spawned >= 2, 'a fresh Chrome was opened'); assert.ok(r.back <= 12, `${r.back} s`);
});

test('EARS-8, 9: a line that is slow for five minutes does not leave him deaf after it is good again', async () => {
  const r = await day((s) => (s >= 60 && s < 360 ? { text: '', error: 'late' } : HEARD), { from: 60, to: 360, until: 1200 });
  assert.ok(r.back !== null && r.back <= 35, `${r.back} s`);
});

test('EARS-8: a cough between words is not a failure; a Chrome that will not open still rests longer and longer', async () => {
  let n = 0; const r = await day(() => { n += 1; return n % 5 ? { text: '', error: 'late' } : HEARD; }, { from: 0, to: 9999, until: 400 });
  assert.equal(r.spawned, 1);
  let t = 1000; const ear = createChromeEar({ dir: '/tmp/x', exe: '/chrome', spawn: () => { const p = new EventEmitter(); p.kill = () => {}; setImmediate(() => p.emit('exit')); return p; }, Server: class {}, now: () => t });
  const rests = []; for (let i = 0; i < 3; i += 1) { await ear.start(); const from = t; while (!ear.usable) t += 1000; rests.push((t - from) / 1000); }
  assert.deepEqual(rests, [20, 120, 600]); ear.stop();
});

test('EARS-8: words he had when the line stopped are marked: they may not be all of it', async () => {
  const f = fakeChrome((line, m) => { if (m.t === 'start') line.say({ t: 'words', id: m.id, text: 'امسح السؤال الأول' }); });
  const ear = createChromeEar({ dir: '/tmp/x', exe: '/chrome', spawn: f.spawn, Server: f.Server }); await ear.start();
  const s = ear.session({}); await wait(10); const r = await s.end(20);
  assert.deepEqual([r.ok, r.text, r.late], [true, 'امسح السؤال الأول', true]);
  const a = ear.session({}); await wait(10); ear.session({}); // the next one took its place
  assert.equal((await a.end(20)).late, true);
  ear.stop();
});

test('EARS-8: another ear is asked about a sentence cut short; alone, it is handed on as not whole, and read again with patience', async () => {
  const ear = (name, ...answers) => ({ name, ready: true, usable: true, asked: [], start: async () => true, session(s) { this.asked.push(s); return { push() {}, end: async () => (answers.length > 1 ? answers.shift() : answers[0]), cancel() {} }; } });
  const cut = { ok: true, text: 'امسح السؤال', late: true };
  const both = createEars({ chrome: ear('chrome', cut), gemini: ear('gemini', { ok: true, text: 'امسح السؤال الأول بس وخل الباقي' }) });
  let s = both.stream({ wav: wavOf }); s.push(sound(1500));
  assert.deepEqual(await s.end(), { ok: true, text: 'امسح السؤال الأول بس وخل الباقي', service: 'gemini' });
  const chrome = ear('chrome', cut, { ok: true, text: 'امسح السؤال الأول بس وخل الباقي' }); const alone = createEars({ chrome });
  s = alone.stream({ wav: wavOf }); s.push(sound(1500));
  assert.equal((await s.end()).late, true);
  const again = await alone.batch(wavOf(sound(1500)));
  assert.equal(again.text, 'امسح السؤال الأول بس وخل الباقي'); assert.ok(chrome.asked.at(-1).lastMs > 1800);
});

test('EARS-8: a name check that failed is told to the page as failed', () => {
  assert.doesNotMatch(read('src/main/main.js'), /if \(isWake\) return \{ ok: true, text: '' \};/);
});

test('EARS-10: right words stay right on the screen and in his documents', async () => {
  const { cleanHeard } = await import('../src/core/heard-fix.js');
  for (const t of ['لا اله الا الله محمد رسول الله', 'اله الناس', 'المتجه الصفري', 'درس التشابه', 'المثلث المتشابه', 'شوفوا هالوجه', 'هالاتجاه', 'الوجوه', 'الترفيه', 'خذ العدد وقسمه على خمسين', 'خذ الورقة وصوره', 'النسبة 7:10', 'مقياس الرسم 1:50', 'بسط 12:18']) assert.equal(cleanHeard(t), t);
  for (const [was, is] of [['افتح الاله الحاسبه', 'افتح الآلة الحاسبة'], ['اله حاسبه', 'آلة حاسبة'], ['اله تصوير', 'آلة تصوير'], ['القسمه على ثلاثه', 'القسمة على ثلاثة'], ['قصه قصيره', 'قصة قصيرة'], ['لعبه للصف', 'لعبة للصف'], ['صوره المثلث', 'صورة المثلث'], ['المتشابهه', 'المتشابهة'], ['سبعة 7:10', 'سبعة 7 و10']]) assert.equal(cleanHeard(was), is);
});

test('EARS-14: Gemini’s ear on a slow line, or behind a school filter that answers 403, does not give itself up', async () => {
  const { createGeminiEar } = await import('../src/main/ears/gemini-ear.js');
  class Slow extends EventEmitter { // the line opens in 300 ms; closed before that it fails, as «ws» does
    constructor() { super(); this.a = setTimeout(() => { this.up = true; this.emit('open'); }, 300); }
    send(x) { const m = JSON.parse(x); if (m.setup) setTimeout(() => this.emit('message', JSON.stringify({ setupComplete: {} }))); if (m.realtimeInput?.activityEnd) setTimeout(() => this.emit('message', JSON.stringify({ serverContent: { inputTranscription: { text: 'يا خلفون' }, turnComplete: true } }))); }
    close() { clearTimeout(this.a); if (!this.up) setTimeout(() => { this.emit('error', new Error('WebSocket was closed before the connection was established')); this.emit('close', 1006, ''); }); }
    terminate() { this.close(); }
  }
  const ear = createGeminiEar({ key: () => 'k', WebSocket: Slow });
  const s = ear.session({}); s.push(sound(100)); assert.equal((await s.end(20)).ok, false, 'this sentence is too early'); await wait(10);
  assert.equal(ear.usable, true, 'the line goes on opening'); const c = ear.session({}); c.cancel(); await wait(5); assert.equal(ear.usable, true, 'also when a sentence was not for him');
  await wait(400); const b = ear.session({}); b.push(sound(100)); assert.equal((await b.end()).text, 'يا خلفون'); ear.stop();
  let t = 0; class No extends EventEmitter { constructor() { super(); setTimeout(() => { this.emit('error', new Error(`Unexpected server response: ${No.code}`)); this.emit('close', 1006, ''); }); } close() {} terminate() {} }
  No.code = 403; const e2 = createGeminiEar({ key: () => 'good', WebSocket: No, now: () => t }); await e2.session({}).end();
  assert.deepEqual([e2.usable, e2.problem], [false, '']); t += 301000; assert.equal(e2.usable, true);
  No.code = 401; const e3 = createGeminiEar({ key: () => 'bad', WebSocket: No, now: () => t }); await e3.session({}).end(); assert.equal(e3.problem, 'bad_key');
});
