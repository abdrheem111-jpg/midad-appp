import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { SileroVad, NeuralVad, SILERO_FRAME, SILERO_URL } from '../src/renderer/silero-vad.js';

const at = (p) => new URL(`../${p}`, import.meta.url);
const SHA = '2623a2953f6ff3d2c1e61740c6cdb7168133479b267dfef114a4a3cc5bdd788f';

test('the bundled Silero VAD is the pinned v5 file, with its MIT notice', async () => {
  const bytes = await readFile(at('assets/vad/silero_vad.onnx'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), SHA);
  const notice = await readFile(at('assets/vad/NOTICE.md'), 'utf8');
  assert.match(notice, /MIT License/);
  assert.match(notice, new RegExp(SHA));
  assert.match(SILERO_URL, /assets\/vad\/silero_vad\.onnx$/);
});

test('Silero runs in onnxruntime (wasm): silence scores low, its memory carries between frames', async () => {
  const ort = await import('../node_modules/onnxruntime-web/dist/ort.node.min.mjs');
  const vad = await SileroVad.create(ort, await readFile(at('assets/vad/silero_vad.onnx')));
  const quiet = new Float32Array(SILERO_FRAME);
  for (let i = 0; i < quiet.length; i += 1) quiet[i] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.001;
  let p = 0;
  for (let k = 0; k < 10; k += 1) p = await vad.prob(quiet);
  assert.ok(p >= 0 && p < 0.2, `silence scored ${p}`);
  // a voiced, pitch-moving sound: the score must move (the state is carried, not reset)
  const scores = [];
  for (let k = 0; k < 20; k += 1) {
    const f = new Float32Array(SILERO_FRAME);
    for (let i = 0; i < f.length; i += 1) { const t = (k * SILERO_FRAME + i) / 16000; f[i] = 0.3 * Math.sin(2 * Math.PI * (140 + 40 * Math.sin(t * 6)) * t) * (1 + 0.5 * Math.sin(2 * Math.PI * 900 * t)); }
    scores.push(await vad.prob(f));
  }
  assert.ok(scores.every((s) => s >= 0 && s <= 1));
  assert.ok(new Set(scores.map((s) => s.toFixed(3))).size > 3, 'scores never change');
  vad.reset();
  assert.ok((await vad.prob(quiet)) < 0.2);
});

/** A stand-in model: loud frames are a voice. */
const fakeModel = () => ({ calls: 0, async prob(f) { this.calls += 1; let s = 0; for (const x of f) s += x * x; return Math.sqrt(s / f.length) > 0.02 ? 0.95 : 0.03; }, reset() {} });
const tone = (ms, amp) => { const n = Math.round(16 * ms); const a = new Float32Array(n); for (let i = 0; i < n; i += 1) a[i] = amp * Math.sin(i / 3); return a; };

test('NeuralVad: 16 kHz sound in any chunk size → 32 ms frames → a sentence with its first moments', async () => {
  const model = fakeModel();
  const events = []; const frames = [];
  const vad = new NeuralVad({ model, onEvent: (e) => events.push(e), onFrame: (p, level) => frames.push([p, level]) });
  const all = [tone(640, 0.0005), tone(800, 0.2), tone(900, 0.0005)];
  for (const part of all) for (let i = 0; i < part.length; i += 700) await vad.push(part.subarray(i, i + 700));
  await vad.idle();
  assert.equal(events[0].type, 'start');
  const seg = events.find((e) => e.type === 'segment');
  assert.ok(seg, JSON.stringify(events.map((e) => e.type)));
  // the voice (800 ms) + the pre-roll before it + ~450 ms of silence after it
  const ms = (seg.samples.length / 16000) * 1000;
  assert.ok(ms >= 800 + 300 && ms <= 800 + 320 + 520, `segment ${ms} ms`);
  assert.equal(seg.ms, Math.round(ms));
  assert.ok(seg.voicedMs >= 700, `voiced ${seg.voicedMs}`);
  assert.ok(seg.silenceMs >= 420 && seg.silenceMs <= 520);
  assert.equal(frames.length, model.calls);
  assert.equal(frames.length, Math.floor((640 + 800 + 900) * 16 / SILERO_FRAME));
  assert.ok(vad.stats.frames === frames.length && vad.stats.ms >= 0);
});

test('NeuralVad: restart() drops what came before (his echo) and keeps only the last moment', async () => {
  const events = [];
  const vad = new NeuralVad({ model: fakeModel(), onEvent: (e) => events.push(e) });
  await vad.push(tone(3000, 0.2));
  await vad.idle();
  vad.restart();
  await vad.push(tone(500, 0.2));
  await vad.push(tone(800, 0.0005));
  await vad.idle();
  const starts = events.filter((e) => e.type === 'start');
  assert.equal(starts.length, 2);
  const seg = events.find((e) => e.type === 'segment');
  const ms = (seg.samples.length / 16000) * 1000;
  assert.ok(ms < 1500, `kept ${ms} ms (the echo before the restart was not dropped)`);
});

test('NeuralVad: extend() keeps the sentence open longer; reset() forgets it', async () => {
  const events = [];
  const vad = new NeuralVad({ model: fakeModel(), onEvent: (e) => events.push(e) });
  await vad.push(tone(500, 0.2));
  await vad.idle();
  vad.extend(1000);
  await vad.push(tone(1000, 0.0005));
  await vad.idle();
  assert.equal(events.filter((e) => e.type === 'segment').length, 0, 'ended before the extra wait');
  await vad.push(tone(600, 0.0005));
  await vad.idle();
  assert.equal(events.filter((e) => e.type === 'segment').length, 1);
  vad.reset();
  await vad.push(tone(64, 0.2));
  await vad.idle();
  assert.equal(events.filter((e) => e.type === 'start').length, 1, 'a 64 ms click after reset opened a sentence');
});

test('WakeListener: with the voice model the phone\'s sound goes through Silero; frames reach the barge-in check', async () => {
  const { WakeListener } = await import('../src/renderer/wake-listener.js');
  const got = []; const frames = []; const starts = [];
  const wake = new WakeListener({ onSentence: (wav, ms, head, info) => got.push({ wav, ms, info }), onSpeechStart: () => starts.push(1), onFrame: (p, level, floor) => frames.push([p, level, floor]) });
  wake.setVoiceModel(fakeModel());
  assert.ok(wake.neural, 'no neural VAD');
  wake.useExternal(true);
  for (const part of [tone(400, 0.0005), tone(900, 0.2), tone(800, 0.0005)]) for (let i = 0; i < part.length; i += 1360) wake.feed(part.subarray(i, i + 1360));
  await wake.neural.idle();
  assert.equal(got.length, 1, 'no sentence');
  assert.equal(starts.length, 1);
  assert.ok(got[0].info.neural && got[0].info.silenceMs >= 420 && got[0].info.voicedMs >= 800, JSON.stringify(got[0].info));
  assert.ok(got[0].wav.length > 44 + 2 * 16 * 900);
  assert.ok(frames.length >= 60 && frames.every(([p, l, f]) => p >= 0 && l >= 0 && f > 0));
  // a 160 ms click is too short to be a sentence
  for (const part of [tone(160, 0.2), tone(800, 0.0005)]) wake.feed(part);
  await wake.neural.idle();
  assert.equal(got.length, 1);
  // no model: back to the energy detector
  wake.setVoiceModel(null);
  assert.equal(wake.neural, null);
});
