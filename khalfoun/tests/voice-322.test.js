// 3.22 «ما يتقطع»: a voice that never goes silent half way and joins its pieces cleanly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchWhole, raceAbort } from '../src/main/net-timeout.js';
import { soundBounds, fadeEdges, gapAfter } from '../src/core/audio-join.js';
import { speechHygiene } from '../src/core/style-guard.js';
import { VoiceOut, speakableText } from '../src/renderer/voice-out.js';
import { speakAzure } from '../src/main/cloud.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the whole download has a time limit (bug: the timer stopped at the first byte)

test('a body that never ends is given up after the total limit', async () => {
  const fetchFn = async () => ({ ok: true, status: 200, arrayBuffer: () => new Promise(() => {}) });
  const t0 = Date.now();
  await assert.rejects(
    fetchWhole(fetchFn, 'https://x', {}, { firstMs: 30, totalMs: 60, read: (r) => r.arrayBuffer() }),
    (e) => e.name === 'AbortError',
  );
  assert.ok(Date.now() - t0 < 1000);
});

test('a server that never answers is given up after the first-byte limit', async () => {
  const fetchFn = () => new Promise(() => {});
  await assert.rejects(fetchWhole(fetchFn, 'https://x', {}, { firstMs: 20, totalMs: 500, read: async () => 1 }), { name: 'AbortError' });
});

test('a normal answer is read whole; an error answer is returned without reading it', async () => {
  const ok = await fetchWhole(async () => ({ ok: true, json: async () => ({ a: 1 }) }), 'u', {}, { firstMs: 100, read: (r) => r.json() });
  assert.deepEqual(ok.body, { a: 1 });
  let read = false;
  const bad = await fetchWhole(async () => ({ ok: false, status: 500 }), 'u', {}, { firstMs: 100, read: async () => { read = true; } });
  assert.equal(bad.res.status, 500);
  assert.equal(bad.body, undefined);
  assert.equal(read, false);
});

test('raceAbort rejects at once on an aborted signal and passes values through', async () => {
  const c = new AbortController();
  c.abort();
  await assert.rejects(raceAbort(new Promise(() => {}), c.signal), { name: 'AbortError' });
  assert.equal(await raceAbort(Promise.resolve(7), new AbortController().signal), 7);
});

test('Azure: a download that stalls after the first bytes ends as a timeout, not silence for ever', async () => {
  const fetchFn = async () => ({ ok: true, status: 200, arrayBuffer: () => new Promise(() => {}) });
  const res = await speakAzure({ key: 'k'.repeat(32), region: 'uaenorth' }, 'هلا', { fetchFn, timeoutMs: 30, totalMs: 60 });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'timeout');
});

// ---- clean joins

test('soundBounds trims the silence around a piece but keeps a small margin', () => {
  const rate = 1000;
  const s = new Float32Array(1000);
  for (let i = 300; i < 600; i += 1) s[i] = 0.5;
  const { start, end } = soundBounds(s, rate, { keepMs: 45 });
  assert.equal(start, 255);
  assert.equal(end, 645);
  assert.deepEqual(soundBounds(new Float32Array(50), rate), { start: 0, end: 0 }, 'all silence');
  assert.deepEqual(soundBounds([], rate), { start: 0, end: 0 });
});

test('fadeEdges starts and ends at zero (no click) and leaves the middle alone', () => {
  const s = new Float32Array(100).fill(1);
  fadeEdges(s, 1000, 10);
  assert.equal(s[0], 0);
  assert.equal(s[99], 0);
  assert.equal(s[50], 1);
  assert.ok(s[5] > 0 && s[5] < 1);
});

test('gapAfter: a breath after a sentence, a short rest after a comma, almost none mid-sentence', () => {
  assert.equal(gapAfter('خلصنا.'), 0.24);
  assert.equal(gapAfter('صح؟'), 0.24);
  assert.equal(gapAfter('أولاً،'), 0.13);
  assert.equal(gapAfter('ونكمل'), 0.05);
  assert.equal(gapAfter(''), 0.05);
});

// ---- what is spoken

test('speechHygiene: no laughter spelt out, no thinking noises, no trailing dots, no stretched letters', () => {
  assert.equal(speechHygiene('ههههه حلوة!'), 'حلوة!');
  assert.equal(speechHygiene('همم، خلني أشوف…'), 'خلني أشوف.');
  assert.equal(speechHygiene('تمام. همم خلني أفكر'), 'تمام. خلني أفكر');
  assert.equal(speechHygiene('امم… ٣ + ٤ = ٧'), '٣ + ٤ = ٧');
  assert.equal(speechHygiene('طيييب يااا شباب'), 'طيب يا شباب');
  assert.equal(speechHygiene('زين، دقيقة…\nنبدا'), 'زين، دقيقة.\nنبدا');
  assert.equal(speechHygiene('تمام!.'), 'تمام!');
});

test('speechHygiene leaves real words and dramatic pauses alone', () => {
  assert.equal(speechHygiene('ممتاز يا شباب'), 'ممتاز يا شباب');
  assert.equal(speechHygiene('الأمم المتحدة'), 'الأمم المتحدة');
  assert.equal(speechHygiene('طبول... الدور على أحمد!'), 'طبول... الدور على أحمد!');
  assert.equal(speechHygiene('الله يعطيك العافية'), 'الله يعطيك العافية');
  assert.equal(speechHygiene(''), '');
  assert.equal(speechHygiene(null), '');
});

test('the spoken copy goes through speechHygiene', () => {
  assert.equal(speakableText('ههههه زين'), 'زين');
});

// ---- the player

function fakeSynth(voices) {
  const spoken = [];
  return {
    spoken,
    speaking: false,
    getVoices: () => voices,
    speak(u) { spoken.push(u); u.onstart?.(); },
    cancel() { this.cancelled = (this.cancelled || 0) + 1; },
  };
}
class FakeUtterance { constructor(text) { this.text = text; } }

/** An AudioContext with real-looking buffers (samples), so trimming and pauses can be seen. */
class SampleCtx {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; this.started = []; SampleCtx.last = this; }
  createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, sampleRate: rate, length, duration: length / rate, getChannelData: (c) => data[c] };
  }
  // 1 byte = 1 s of sound, with half a second of silence before and after
  async decodeAudioData(buf) {
    const rate = 1000;
    const b = this.createBuffer(1, (buf.byteLength + 1) * rate, rate);
    const d = b.getChannelData(0);
    for (let i = 500; i < 500 + buf.byteLength * rate; i += 1) d[i] = 0.5;
    return b;
  }
  createBufferSource() {
    const ctx = this;
    return { connect() {}, start(at) { this.at = at; ctx.started.push(this); }, stop() { this.stopped = true; } };
  }
}

test('pieces are trimmed of their own silence and joined with a pause that fits the punctuation', async () => {
  const v = new VoiceOut({ synth: fakeSynth([]), Utterance: FakeUtterance, AudioContext: SampleCtx });
  v.remote = async () => ({ ok: true, audio: new Uint8Array(2) });
  v.setEnabled(true);
  v.queue('هلا يا أستاذ. اليوم بنحل المسألة الأولى مع بعض خطوة خطوة، وبعدها نكمل الدرس الثاني.');
  for (let i = 0; i < 8; i += 1) await tick();
  const [a, b] = SampleCtx.last.started;
  assert.ok(a && b, 'two pieces scheduled');
  // 2 s of sound + 45 ms margin each side, not the 3 s the service sent
  assert.ok(Math.abs(a.buffer.duration - 2.09) < 0.01, String(a.buffer.duration));
  assert.ok(Math.abs(b.at - (a.at + a.buffer.duration + 0.24)) < 1e-9, 'a breath after the full stop');
  assert.equal(a.buffer.getChannelData(0)[0], 0, 'faded in');
});

test('a piece that fails for a passing reason is asked for once more, and the reply goes on', async () => {
  const synth = fakeSynth([{ lang: 'ar-SA', name: 'Hoda' }]);
  const v = new VoiceOut({ synth, Utterance: FakeUtterance, AudioContext: SampleCtx });
  let calls = 0;
  v.remote = async () => { calls += 1; return calls === 1 ? { ok: false, error: 'timeout' } : { ok: true, audio: new Uint8Array(1) }; };
  const fails = [];
  v.onCloudFail = (e) => fails.push(e);
  v.setEnabled(true);
  v.queue('هلا يا شباب.');
  for (let i = 0; i < 8; i += 1) await tick();
  assert.equal(calls, 2);
  assert.deepEqual(fails, []);
  assert.equal(SampleCtx.last.started.length, 1);
  assert.equal(synth.spoken.length, 0, 'no second voice');
});

test('a final error (bad key) is not asked for again', async () => {
  const v = new VoiceOut({ synth: fakeSynth([]), Utterance: FakeUtterance, AudioContext: SampleCtx });
  let calls = 0;
  v.remote = async () => { calls += 1; return { ok: false, error: 'bad_key' }; };
  v.setEnabled(true);
  v.queue('هلا.');
  for (let i = 0; i < 8; i += 1) await tick();
  assert.equal(calls, 1);
});

test('a piece that never arrives is given up (then retried once), never silence for the rest of the reply', async () => {
  const synth = fakeSynth([{ lang: 'ar-SA', name: 'Hoda' }]);
  const v = new VoiceOut({ synth, Utterance: FakeUtterance, AudioContext: SampleCtx, pieceLimitMs: 20 });
  let calls = 0;
  v.remote = () => { calls += 1; return new Promise(() => {}); };
  const fails = [];
  v.onCloudFail = (e) => fails.push(e);
  v.setEnabled(true);
  v.queue('هلا يا شباب.');
  await wait(80);
  assert.equal(calls, 2, 'asked once more');
  assert.deepEqual(fails, ['timeout']);
  assert.equal(synth.spoken.length, 1, 'nothing was said yet: the Windows voice reads the reply');
});

test('a polite line (a reminder) waits for the reply to end instead of cutting it', async () => {
  const v = new VoiceOut({ synth: fakeSynth([]), Utterance: FakeUtterance, AudioContext: SampleCtx });
  const asked = [];
  v.remote = async (line) => { asked.push(line); return { ok: true, audio: new Uint8Array(1) }; };
  v.setEnabled(true);
  v.speak('نشرح درس الكسور.');
  for (let i = 0; i < 6; i += 1) await tick();
  const first = SampleCtx.last.started[0];
  assert.equal(v.speak('تذكير: اجتماع أولياء الأمور.', { priority: 'polite' }), true);
  assert.equal(first.stopped, undefined, 'the reply was not cut');
  assert.deepEqual(asked, ['نشرح درس الكسور.']);
  first.onended();
  await wait(400);
  for (let i = 0; i < 4; i += 1) await tick();
  assert.deepEqual(asked, ['نشرح درس الكسور.', 'تذكير: اجتماع أولياء الأمور.']);
});

test('a polite line is said at once when he is silent, and dropped when he is stopped', async () => {
  const v = new VoiceOut({ synth: fakeSynth([]), Utterance: FakeUtterance, AudioContext: SampleCtx });
  const asked = [];
  v.remote = async (line) => { asked.push(line); return { ok: true, audio: new Uint8Array(1) }; };
  v.setEnabled(true);
  v.speak('تذكير.', { priority: 'polite' });
  await tick(); await tick();
  assert.deepEqual(asked, ['تذكير.']);
  v.speak('تذكير ثاني.', { priority: 'polite' });
  v.stop();
  assert.deepEqual(v.later, []);
});

test('a normal reply still cuts what he was saying, and keeps a waiting reminder for after', async () => {
  const v = new VoiceOut({ synth: fakeSynth([]), Utterance: FakeUtterance, AudioContext: SampleCtx });
  v.remote = async () => ({ ok: true, audio: new Uint8Array(1) });
  v.setEnabled(true);
  v.speak('أول.');
  for (let i = 0; i < 6; i += 1) await tick();
  v.speak('تذكير.', { priority: 'polite' });
  v.speak('سؤال جديد.');
  assert.equal(SampleCtx.last.started[0].stopped, true);
  assert.deepEqual(v.later, ['تذكير.']);
});

test('the Windows voice moves on even when it loses its «end» event, and holds its utterances', async () => {
  const synth = fakeSynth([{ lang: 'ar-SA', name: 'Hoda' }]);
  const v = new VoiceOut({ synth, Utterance: FakeUtterance, AudioContext: null });
  let after = 0;
  // a very short line: the watchdog is about 3 s plus twice its length; shorten by faking timers
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, Math.min(ms, 5), ...rest);
  try {
    v.speakLocal('هلا', () => { after += 1; });
    assert.equal(v.utterances.size, 1, 'held until it ends');
    await wait(30);
  } finally { globalThis.setTimeout = realSetTimeout; }
  assert.equal(after, 1);
  assert.equal(v.utterances.size, 0);
  synth.spoken[0].onend(); // a late «end» does not move on twice
  assert.equal(after, 1);
});

test('Gemini and ElevenLabs: a stalled download ends as a timeout too', async () => {
  const { speakGemini, speakEleven } = await import('../src/main/voice/providers.js');
  const stall = async () => ({ ok: true, status: 200, json: () => new Promise(() => {}), arrayBuffer: () => new Promise(() => {}) });
  const g = await speakGemini({ key: 'k', model: 'gemini-tts', voice: 'Puck' }, 'هلا', { fetchFn: stall, timeoutMs: 20, totalMs: 40, retryMs: [], sleep: async () => {} });
  assert.deepEqual([g.ok, g.error], [false, 'timeout']);
  const e = await speakEleven({ key: 'k', voice: 'abcdefghij12' }, 'هلا', { fetchFn: stall, timeoutMs: 20, totalMs: 40, retryMs: [], sleep: async () => {} });
  assert.deepEqual([e.ok, e.error], [false, 'timeout']);
});
