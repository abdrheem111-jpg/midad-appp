import test from 'node:test';
import assert from 'node:assert/strict';
import { TurnTaking } from '../src/renderer/turn-ui.js';
import { HOLD } from '../src/core/turn-taking.js';

function rig({ enabled = true, level = () => 0.15, moreMs = 30 } = {}) {
  const notes = []; const barges = [];
  const voiceOut = { speaking: true, stops: 0, stop() { this.speaking = false; this.stops += 1; } };
  const wake = { restarts: 0, held: [], restartSegment() { this.restarts += 1; }, holdLonger(ms) { this.held.push(ms); }, setVoiceModel(m) { this.model = m; } };
  const waiting = [];
  const tt = new TurnTaking({ wake, voiceOut, note: (t) => notes.push(t), enabled: () => enabled, outputLevel: level, onBarge: (why) => barges.push(why), onWaiting: (t) => waiting.push(t), moreMs });
  return { tt, voiceOut, wake, notes, barges, waiting };
}

test('turn-taking glue: his own echo during a reply never stops him (simulated through the mic frames)', () => {
  const { tt, voiceOut, notes } = rig({ level: () => 0.15 });
  tt.begin();
  for (let i = 0; i < 400; i += 1) tt.onFrame(0.9, 0.15 * 0.4, 0.003); // echo: 0.4 × his output, called a voice
  assert.equal(voiceOut.stops, 0);
  assert.ok(!notes.some((n) => /barge-in/.test(n)));
});

test('turn-taking glue: the teacher over him → he stops, the sentence restarts from now, a note in the log', () => {
  const { tt, voiceOut, wake, notes, barges } = rig({ level: () => 0.15 });
  tt.begin();
  for (let i = 0; i < 60; i += 1) tt.onFrame(0.9, 0.06, 0.003);
  let n = 0;
  while (voiceOut.speaking && n < 40) { tt.onFrame(0.95, 0.4, 0.003); n += 1; }
  assert.equal(voiceOut.stops, 1);
  assert.ok(n * 32 >= 250 && n * 32 <= 400, `${n * 32} ms`);
  assert.equal(wake.restarts, 1);
  assert.deepEqual(barges, ['voice']);
  assert.ok(notes.some((x) => /^barge-in: voice/.test(x)), notes.join('\n'));
  assert.ok(tt.recentlyBarged());
});

test('turn-taking glue: the setting off means no barge-in; nothing is done while he is quiet', () => {
  const off = rig({ enabled: false });
  off.tt.begin();
  for (let i = 0; i < 60; i += 1) off.tt.onFrame(0.9, 0.06, 0.003);
  for (let i = 0; i < 40; i += 1) off.tt.onFrame(0.95, 0.5, 0.003);
  assert.equal(off.voiceOut.stops, 0);
  const quiet = rig();
  quiet.voiceOut.speaking = false;
  for (let i = 0; i < 40; i += 1) quiet.tt.onFrame(0.95, 0.5, 0.003);
  assert.equal(quiet.voiceOut.stops, 0);
  assert.equal(quiet.tt.bargeIn('x'), false);
});

test('turn-taking glue: a short voice over him is checked for stop words once', () => {
  const { tt } = rig();
  tt.begin();
  for (let i = 0; i < 60; i += 1) tt.onFrame(0.9, 0.06, 0.003);
  for (let i = 0; i < 4; i += 1) tt.onFrame(0.95, 0.4, 0.003);
  for (let i = 0; i < 10; i += 1) tt.onFrame(0.05, 0.002, 0.003);
  assert.equal(tt.takeStopCheck(), true);
  assert.equal(tt.takeStopCheck(), false);
});

test('turn-taking glue: an unfinished sentence is held and joined with the next one', async () => {
  const { tt } = rig();
  const heard = [];
  assert.equal(tt.hold('افتح الوورد و', (t) => heard.push(t), { ms: 40 }), true);
  assert.equal(tt.merge('اكتب اسمي'), 'افتح الوورد و اكتب اسمي');
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(heard, [], 'the held part ran on its own too');
  // a complete sentence is not held
  assert.equal(tt.hold('افتح الحاسبة', (t) => heard.push(t)), false);
  // nothing follows: the held part runs alone after the wait
  assert.equal(tt.hold('ارسم', (t) => heard.push(t), { ms: 30 }), true);
  await new Promise((r) => setTimeout(r, 140));
  assert.deepEqual(heard, ['ارسم']);
  assert.equal(tt.merge('كم الساعة'), 'كم الساعة');
});

test('turn-taking glue: a new sentence starting keeps the held part waiting; partial words extend the endpointer', async () => {
  const { tt, wake } = rig();
  const heard = [];
  tt.hold('اكتب الجواب على', (t) => heard.push(t), { ms: 30 });
  tt.speechStarted();
  await new Promise((r) => setTimeout(r, 70));
  assert.deepEqual(heard, []);
  assert.equal(tt.merge('السبورة'), 'اكتب الجواب على السبورة');
  tt.partial('افتح الملف عشان');
  tt.partial('افتح الملف');
  assert.deepEqual(wake.held, [HOLD.hanging, 0]);
});

test('turn-taking glue: the voice model loads through the given runtime and is handed to the listener', async () => {
  const { tt, wake, notes } = rig();
  const ort = await import('../node_modules/onnxruntime-web/dist/ort.node.min.mjs');
  const { readFile } = await import('node:fs/promises');
  const ok = await tt.loadVad({ ort, bytes: await readFile(new URL('../assets/vad/silero_vad.onnx', import.meta.url)) });
  assert.equal(ok, true);
  assert.ok(wake.model && typeof wake.model.prob === 'function');
  assert.ok(notes.some((n) => /^vad ready: silero v5/.test(n)), notes.join('\n'));
  const bad = rig();
  assert.equal(await bad.tt.loadVad({ ort, bytes: new Uint8Array([1, 2, 3]) }), false);
  assert.ok(bad.notes.some((n) => /^vad failed to load/.test(n)));
  assert.equal(bad.wake.model, undefined);
});

test('5.5 cut-off guard: a half command waits once more (the page shows he is listening) before it is acted on', async () => {
  const { tt, waiting, notes } = rig({ moreMs: 60 });
  const heard = [];
  assert.equal(tt.hold('افتح', (t) => heard.push(t), { ms: 20 }), true);
  await new Promise((r) => setTimeout(r, 45));
  assert.deepEqual(heard, [], 'not sent after the first wait');
  assert.deepEqual(waiting, ['افتح']);
  assert.ok(notes.some((n) => /still unfinished/.test(n)));
  // the rest arrives during the second wait: joined, nothing ran alone
  assert.equal(tt.merge('الوورد'), 'افتح الوورد');
  await new Promise((r) => setTimeout(r, 90));
  assert.deepEqual(heard, []);
  // nothing ever comes: it runs once, after both waits
  tt.hold('اكتب الجواب على', (t) => heard.push(t), { ms: 20 });
  await new Promise((r) => setTimeout(r, 140));
  assert.deepEqual(heard, ['اكتب الجواب على']);
});

test('5.5 cut-off guard: a complete sentence held by a fixed wait (ms) is not held twice', async () => {
  const { tt, waiting } = rig({ moreMs: 500 });
  const heard = [];
  assert.equal(tt.hold('افتح الحاسبة', (t) => heard.push(t), { ms: 20 }), true);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(heard, ['افتح الحاسبة']);
  assert.deepEqual(waiting, []);
});

test('5.5 cut-off guard: a sentence cut at the listener limit is held', () => {
  const { tt } = rig();
  assert.equal(tt.hold('السؤال الثالث في الصفحه عشرين', () => {}), false);
  assert.equal(tt.hold('السؤال الثالث في الصفحه عشرين', () => {}, { cut: true }), true);
  tt.clearHeld();
});
