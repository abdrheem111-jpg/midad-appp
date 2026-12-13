// 3.25 «صوت خلفون المحلي»: his natural offline voice (engine faked here), the download, and who speaks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createLocalVoice, localSpeed, floatToPcm16, tidySamples, workerPath, LOCAL_MODEL, LOCAL_VOICES, LOCAL_VOICE_IDS,
} from '../src/main/voice/local-voice.js';
import { createVoiceRouter, PROVIDERS } from '../src/main/voice/providers.js';
import { CHUNK_MAX } from '../src/core/voice-text.js';

const wavRate = (wav) => new DataView(wav.buffer, wav.byteOffset).getUint32(24, true);

test('the model is pinned: a GitHub release address, its checksum and size, an open licence folder', () => {
  assert.match(LOCAL_MODEL.url, /^https:\/\/github\.com\/k2-fsa\/sherpa-onnx\/releases\/download\//);
  assert.match(LOCAL_MODEL.sha256, /^[0-9a-f]{64}$/);
  assert.ok(LOCAL_MODEL.size > 100e6);
  assert.ok(LOCAL_MODEL.files.includes('LICENSE'));
  assert.equal(LOCAL_VOICES[0].id, 'boy', 'Khalfoun is a boy by default');
  assert.ok(LOCAL_VOICES[0].pitch > 1, 'and his voice is raised a little');
  assert.ok(PROVIDERS.includes('offline'));
  assert.ok(CHUNK_MAX.offline > 0 && CHUNK_MAX.offline < 400, 'short pieces: the first one is heard at once');
});

test('speed follows his feeling and the teacher rate, within bounds', () => {
  assert.equal(localSpeed({ rate: 0 }), 1);
  assert.ok(localSpeed({ feeling: 'excited', rate: 0 }) > 1);
  assert.ok(localSpeed({ feeling: 'sad', rate: 0 }) < 1);
  assert.equal(localSpeed({ rate: -14 }), 0.86);
  assert.equal(localSpeed({ rate: 999 }), 1.15, 'the rate is clamped');
  assert.equal(localSpeed({ feeling: 'weird', rate: 0 }), 1);
});

test('samples: 16-bit PCM, quiet ends trimmed, level evened out, no click at the edges', () => {
  const pcm = floatToPcm16(Float32Array.from([0, 1, -1, 2]));
  const v = new DataView(pcm.buffer);
  assert.deepEqual([v.getInt16(0, true), v.getInt16(2, true), v.getInt16(4, true), v.getInt16(6, true)], [0, 32767, -32768, 32767]);
  const rate = 1000;
  const raw = new Float32Array(3000);
  for (let i = 1000; i < 2000; i++) raw[i] = 0.02 * Math.sin(i / 3);
  const out = tidySamples(raw, rate);
  assert.ok(out.length < 1300 && out.length > 1000, 'about a second of silence each side is gone');
  assert.equal(out[0], 0);
  let peak = 0; for (const s of out) peak = Math.max(peak, Math.abs(s));
  assert.ok(peak > 0.05 && peak <= 0.95, 'a quiet voice is brought up, never clipped');
  assert.equal(tidySamples(new Float32Array(500), rate).length, 0, 'silence stays silence');
});

test('the worker starts from the unpacked folder when the app is packed', () => {
  assert.equal(workerPath('C:\\Program Files\\Khalfoun\\resources\\app.asar\\src\\main\\voice\\local-voice-worker.cjs'),
    'C:\\Program Files\\Khalfoun\\resources\\app.asar.unpacked\\src\\main\\voice\\local-voice-worker.cjs');
  assert.equal(workerPath('/opt/k/resources/app.asar/src/w.cjs'), '/opt/k/resources/app.asar.unpacked/src/w.cjs');
  assert.equal(workerPath('/home/dev/khalfoun/src/w.cjs'), '/home/dev/khalfoun/src/w.cjs');
});

/** A small pretend model: a few bytes with their checksum, unpacked by a pretend tar. */
async function fakeSetup() {
  const dir = await mkdtemp(join(tmpdir(), 'k325-'));
  const bytes = new TextEncoder().encode('pretend model archive');
  const model = { ...LOCAL_MODEL, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), url: 'https://example.invalid/m.tar.bz2' };
  let fetched = 0;
  const fetchFn = async () => { fetched += 1; return new Response(bytes, { status: 200, headers: { 'content-length': String(bytes.length) } }); };
  const untarFn = async (file, into) => {
    await mkdir(join(into, model.folder), { recursive: true });
    for (const f of model.files) await writeFile(join(into, model.folder, f), 'x');
  };
  return { dir, model, fetchFn, untarFn, fetched: () => fetched };
}

/** A pretend engine thread: answers each sentence with a short tone (or stays silent / fails). */
function fakeWorker(seen, { mode = 'ok' } = {}) {
  return () => {
    const w = new EventEmitter();
    w.postMessage = (m) => {
      seen.push(m);
      if (mode === 'silent') return;
      if (mode === 'crash') { setImmediate(() => w.emit('error', new Error('boom'))); return; }
      const samples = Float32Array.from({ length: 4410 }, (_, i) => 0.3 * Math.sin(i / 5));
      setImmediate(() => w.emit('message', { id: m.id, ok: true, samples, sampleRate: 44100, ms: 5 }));
    };
    w.terminate = () => { w.terminated = true; };
    return w;
  };
}

test('download once (checksum checked), unpack, then speak in the boy voice as a raised WAV', async () => {
  const f = await fakeSetup();
  const seen = [];
  const lv = createLocalVoice({ dir: f.dir, model: f.model, fetchFn: f.fetchFn, untarFn: f.untarFn, makeWorker: fakeWorker(seen) });
  assert.equal((await lv.speak('هلا')).error, 'not_installed');
  assert.equal(lv.status().installed, false);
  const [a, b] = await Promise.all([lv.install(), lv.install()]);
  assert.ok(a.ok && b.ok);
  assert.equal(f.fetched(), 1, 'two clicks, one download');
  assert.equal(lv.status().installed, true);
  assert.deepEqual((await readdir(f.dir)).sort(), [f.model.folder], 'the archive and the temporary folder are gone');
  const r = await lv.speak('هلا يا شباب', { feeling: 'excited', rate: 0 });
  assert.ok(r.ok);
  assert.equal(r.provider, 'offline');
  assert.equal(wavRate(r.audio), Math.round(44100 * 1.12), 'played a little faster: a younger voice');
  assert.equal(seen[0].sid, LOCAL_VOICES[0].sid);
  assert.ok(Math.abs(seen[0].speed - localSpeed({ feeling: 'excited', rate: 0 }) / 1.12) < 1e-9, 'made slower by the same amount: the same length');
  const w = await lv.speak('هلا', { voice: 'woman' });
  assert.equal(wavRate(w.audio), 44100);
  assert.equal(seen[1].sid, LOCAL_VOICES.find((v) => v.id === 'woman').sid);
  assert.equal((await lv.speak('  ')).error, 'empty');
  assert.equal((await lv.install()).ok, true, 'already there: nothing downloaded again');
  assert.equal(f.fetched(), 1);
  lv.close();
});

test('a wrong download is refused and can be tried again', async () => {
  const f = await fakeSetup();
  const lv = createLocalVoice({ dir: f.dir, model: { ...f.model, sha256: '0'.repeat(64) }, fetchFn: f.fetchFn, untarFn: f.untarFn, makeWorker: fakeWorker([]) });
  const r = await lv.install();
  assert.equal(r.ok, false);
  assert.ok(lv.status().error);
  assert.equal(lv.status().installed, false);
  assert.equal(lv.status().installing, false);
});

test('a stuck or broken engine never leaves him waiting', async () => {
  const f = await fakeSetup();
  const slow = createLocalVoice({ dir: f.dir, model: f.model, fetchFn: f.fetchFn, untarFn: f.untarFn, makeWorker: fakeWorker([], { mode: 'silent' }) });
  await slow.install();
  assert.equal((await slow.speak('هلا', { timeoutMs: 30 })).error, 'timeout');
  slow.close();
  const broken = createLocalVoice({ dir: f.dir, model: f.model, makeWorker: fakeWorker([], { mode: 'crash' }) });
  assert.equal((await broken.speak('هلا')).error, 'worker');
  broken.close();
});

/** The router with a pretend offline voice and a pretend Azure that can fail. */
function router({ settings = {}, azure = false, azureFails = false, use = {}, ready = true } = {}) {
  const spoken = [];
  let clock = 1000;
  const local = { get ready() { return ready; }, speak: async (text, o) => { spoken.push(['offline', text, o.voice]); return { ok: true, audio: new Uint8Array([1, 2, 3]), format: 'wav' }; } };
  const fetchFn = async () => {
    spoken.push(['azure']);
    if (azureFails) throw new Error('fetch failed');
    return new Response(new Uint8Array(100), { status: 200, headers: { 'content-type': 'audio/wav' } });
  };
  const r = createVoiceRouter({
    secrets: { azure: azure ? { key: 'k', region: 'uaenorth' } : null, data: { use } },
    settings: () => settings, fetchFn, local, sleep: async () => {}, now: () => clock,
  });
  return { r, spoken, tick: (ms) => { clock += ms; } };
}

test('no key: his own natural voice instead of the Windows robot', () => {
  assert.equal(router().r.provider(), 'offline');
  assert.equal(router({ ready: false }).r.provider(), 'windows', 'until it is downloaded');
  assert.equal(router({ settings: { voiceProvider: 'windows' } }).r.provider(), 'windows', 'the teacher can still pick Windows');
  assert.equal(router({ azure: true }).r.provider(), 'azure', 'a cloud key still comes first');
  assert.equal(router({ azure: true, settings: { voiceProvider: 'offline' } }).r.provider(), 'offline');
  assert.equal(router({ settings: { voiceProvider: 'gemini' } }).r.provider(), 'offline', 'a service with no key falls to his voice');
  assert.equal(router({ azure: true, use: { voice: false } }).r.provider(), 'offline', 'cloud voices off: nothing goes out, he still speaks');
  assert.equal(router({ settings: { offlineVoice: 'girl' } }).r.voiceFor('offline'), 'girl');
  assert.equal(router({ settings: { offlineVoice: 'robot' } }).r.voiceFor('offline'), LOCAL_VOICE_IDS[0]);
});

test('the offline voice speaks and is cached', async () => {
  const cache = new Map();
  const { r, spoken } = router();
  const r2 = createVoiceRouter({
    secrets: { data: {} }, settings: () => ({}), cache: { get: async (k) => cache.get(k) || null, put: async (k, v) => { cache.set(k, v); } },
    local: { ready: true, speak: async (t) => { spoken.push(t); return { ok: true, audio: new Uint8Array([9]) }; } },
  });
  const a = await r2.speak('هلا');
  const b = await r2.speak('هلا');
  assert.ok(a.ok && b.ok);
  assert.equal(b.cached, true);
  assert.equal(spoken.length, 1, 'made once');
  assert.equal(a.provider, 'offline');
  assert.ok(r.candidates().some((c) => c.provider === 'offline'), 'in the blind voice test too');
});

test('the internet drops mid-lesson: his offline voice carries on for a minute, then the cloud is tried again', async () => {
  const { r, spoken, tick } = router({ azure: true, azureFails: true });
  const first = await r.speak('هلا يا شباب');
  assert.ok(first.ok, 'the sentence is still said');
  assert.equal(first.provider, 'offline');
  assert.equal(first.fellBack, 'azure');
  assert.equal(r.provider(), 'offline', 'the rest of the reply stays in one voice');
  const before = spoken.filter((s) => s[0] === 'azure').length;
  await r.speak('الجملة الثانية');
  assert.equal(spoken.filter((s) => s[0] === 'azure').length, before, 'no waiting on a dead connection');
  tick(61000);
  assert.equal(r.provider(), 'azure');
  const fixed = await r.speak('ثابتة', { provider: 'azure', voice: 'ar-OM-AbdullahNeural' });
  assert.equal(fixed.ok, false, 'a fixed choice (the voice test) is never swapped');
});
