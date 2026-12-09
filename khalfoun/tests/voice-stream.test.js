// Khalfoun 3.13: faster, clearer voice — sentence streaming, waiting phrases, text visemes, latency.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSentenceStream } from '../src/core/sentence-stream.js';
import { waitingPhrases, pickWaiting, waitDelay, WAIT_AFTER_MS } from '../src/core/waiting-phrases.js';
import { visemeTrack, visemeAt, blendLoudness, VisemePlayer, wordAt, VISEMES } from '../src/core/visemes-ar.js';
import { TARGETS, FirstAudio } from '../src/core/latency.js';
import { TEMPLATES } from '../src/core/templates/ar-om.js';
import { COMMON_PHRASES } from '../src/main/voice/cache.js';
import { buildCorpus } from '../src/core/voice-corpus.js';
import { prepareForTTS } from '../src/core/voice-text.js';

// ------------------------------------------------------------------ sentence streaming

test('3.13: a streamed reply is cut at . ؟ ? ! as soon as each sentence is complete', () => {
  const s = createSentenceStream();
  assert.deepEqual(s.push('هلا يا أستاذ'), []);
  assert.deepEqual(s.push('. اليوم بن'), ['هلا يا أستاذ.']);
  assert.deepEqual(s.push('حل المسألة؟ '), ['اليوم بنحل المسألة؟']);
  assert.deepEqual(s.push('يلا!'), [], 'the last mark waits for what follows it');
  assert.equal(s.flush(), 'يلا!');
  assert.equal(s.flush(), '');
});

test('3.13: never cut inside a number, a list marker, brackets or maths', () => {
  const s = createSentenceStream();
  assert.deepEqual(s.push('الجواب 3.5 تقريباً'), []);
  assert.deepEqual(s.push(' والنقطة (2. 3) هنا'), [], 'inside brackets');
  assert.deepEqual(s.push('\n1. '), ['الجواب 3.5 تقريباً والنقطة (2. 3) هنا']);
  assert.deepEqual(s.push('نطرح ٣ من الطرفين. '), ['1. نطرح ٣ من الطرفين.'], 'the list number stays with its line');
  const m = createSentenceStream();
  assert.deepEqual(m.push('المعادلة $x. y$ سهلة. '), ['المعادلة $x. y$ سهلة.']);
});

test('3.13: a long «،» clause is cut (the first one sooner), a short one never', () => {
  const s = createSentenceStream({ firstClause: 40, clause: 80 });
  assert.deepEqual(s.push('زين، '), [], 'short clause');
  const long = 'زين، اليوم بنشوف كيف نحل المعادلة خطوة بخطوة مع بعض، ';
  const out = s.push(long.slice(5));
  assert.equal(out.length, 1);
  assert.match(out[0], /مع بعض،$/);
  // the next pieces need the longer clause before a comma cut
  assert.deepEqual(s.push('وبعدها نتحقق، '), []);
});

test('3.13: take() gives the part of a finished block that was not said yet', () => {
  const s = createSentenceStream();
  s.push('[happy] هلا والله. كيف ال');
  assert.equal(s.take('[happy] هلا والله. كيف الحال؟'), 'كيف الحال؟');
  // a block with no deltas at all (a path that does not stream): all of it
  assert.equal(s.take('فتحت الحاسبة.'), 'فتحت الحاسبة.');
  // two blocks streamed one after the other
  const t = createSentenceStream();
  t.push('أول جملة. ثانية');
  t.push('ثالثة. ');
  assert.equal(t.take('أول جملة. ثانية'), '');
  assert.equal(t.take('ثالثة. '), '');
});

// ------------------------------------------------------------------ waiting phrases

test('3.13: waiting phrases come from the reply bank, are short, Omani and never repeat back to back', () => {
  const list = waitingPhrases();
  assert.ok(list.length >= 5, String(list.length));
  for (const p of list) { assert.ok(p.length <= 30, p); assert.doesNotMatch(p, /\{/); }
  assert.ok(list.some((p) => /لحظة، خلني أشوف/.test(p)));
  let last = null;
  for (let i = 0; i < 60; i += 1) { const p = pickWaiting(last, () => (i * 0.37) % 1); assert.notEqual(p, last); last = p; }
  assert.ok(TEMPLATES.filter((t) => t.s === 'voice_wait').every((t) => !t.t.includes('{name}')));
});

test('3.13: the waiting phrase comes ~700 ms after the teacher stopped (sooner when hearing took time)', () => {
  assert.equal(WAIT_AFTER_MS, 700);
  assert.equal(waitDelay(null, 5000), 700);
  assert.equal(waitDelay(5000, 5200), 500);
  assert.equal(waitDelay(5000, 9000), 150, 'never at once: a quick first sentence still wins');
});

test('3.13: waiting phrases are made ahead (cloud cache and the teacher\'s own voice library)', () => {
  for (const p of waitingPhrases()) assert.ok(COMMON_PHRASES.includes(p), p);
  const corpus = buildCorpus({ name: 'سالم' });
  for (const p of waitingPhrases()) assert.ok(corpus.includes(prepareForTTS(p)), p);
});

// ------------------------------------------------------------------ visemes from text

test('3.13: Arabic text becomes a timed viseme track scaled to the real audio length', () => {
  const track = visemeTrack('مَا بُو', 1.2);
  assert.ok(track.length >= 4);
  assert.equal(track[0].t, 0);
  const end = track.at(-1).t + track.at(-1).d;
  assert.ok(Math.abs(end - 1.2) < 1e-9, String(end));
  assert.deepEqual(track[0].w, VISEMES.closed, 'م closes the lips');
  assert.ok(track.some((s) => s.w.aa > 0.6), 'ا opens the jaw');
  assert.ok(track.some((s) => s.w.ou > 0.5), 'و / ُ rounds the lips');
});

test('3.13: pauses close the mouth; Latin text works too; empty text gives nothing', () => {
  const tr = visemeTrack('نعم، طيب. ok', 2);
  const comma = tr.find((s) => s.pause);
  assert.ok(comma && Object.values(comma.w).every((v) => v === 0));
  assert.ok(tr.some((s) => s.w.oh > 0.5), 'o from the Latin word');
  assert.deepEqual(visemeTrack('', 1), []);
  assert.deepEqual(visemeTrack('   ', 1), []);
});

test('3.13: visemeAt blends neighbours, closes outside the track; loudness closes the mouth on silence', () => {
  const tr = visemeTrack('ما', 1);
  const mid = visemeAt(tr, 0.75);
  assert.ok(mid.aa > 0.5);
  assert.equal(visemeAt(tr, 5), null);
  assert.equal(visemeAt(tr, -1), null);
  const loud = blendLoudness({ aa: 1, ih: 0, ou: 0, ee: 0, oh: 0 }, 1);
  const quiet = blendLoudness({ aa: 1, ih: 0, ou: 0, ee: 0, oh: 0 }, 0.01);
  assert.ok(loud.aa > 0.8);
  assert.equal(quiet.aa, 0);
});

test('3.13: the viseme player follows gapless pieces on one clock', () => {
  const p = new VisemePlayer();
  p.add('ما', 0, 1);
  p.add('بو', 1, 1);
  assert.ok(p.at(0.7).aa > 0.5);
  assert.ok(p.at(1.8).ou > 0.4);
  assert.equal(p.at(2.5), null);
  assert.equal(p.pieces.length, 0, 'finished pieces are dropped');
  p.add('ما', 3, 1); p.clear();
  assert.equal(p.at(3.5), null);
});

test('3.13: wordAt finds the word a Windows-voice boundary points at', () => {
  assert.equal(wordAt('هلا والله يا أستاذ', 4), 'والله');
  assert.equal(wordAt('هلا والله', 4, 5), 'والله');
  assert.equal(wordAt('هلا', 10), '');
});

// ------------------------------------------------------------------ latency

test('3.13: first audio after the teacher stopped is measured once, and not from a stale sentence', () => {
  assert.ok(TARGETS.first_audio && TARGETS.first_audio.ms > 0);
  const f = new FirstAudio();
  assert.equal(f.sound(1000), null);
  f.heard(1000);
  assert.equal(f.sound(1900), 900);
  assert.equal(f.sound(2500), null, 'once per sentence');
  f.heard(1000);
  assert.equal(f.sound(1000 + 40000), null, 'too old: unrelated speech');
});

// ------------------------------------------------------------------ the voice (renderer/voice-out.js)

import { VoiceOut } from '../src/renderer/voice-out.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
class Utt { constructor(text) { this.text = text; } }
const synthOf = (voices = []) => ({ spoken: [], speaking: false, getVoices: () => voices, speak(u) { this.spoken.push(u); u.onstart?.(); }, cancel() {} });
class Ctx {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; this.started = []; Ctx.last = this; }
  createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
  async decodeAudioData(buf) { return { duration: buf.byteLength }; }
  createBufferSource() { const ctx = this; return { connect() {}, start(at) { this.at = at; ctx.started.push(this); }, stop() {} }; }
}

test('3.13: a waiting phrase is its own little reply: the turn keeps its own voice id', async () => {
  const asked = [];
  const v = new VoiceOut({ synth: synthOf(), Utterance: Utt, AudioContext: Ctx });
  v.remote = async (line, turn) => { asked.push([line, turn]); return { ok: true, audio: new Uint8Array([1]) }; };
  v.setEnabled(true);
  v.beginTurn();
  assert.equal(v.filler('لحظة، خلني أشوف…'), true);
  await tick(); await tick();
  v.queue('هلا يا أستاذ.');
  for (let i = 0; i < 4; i += 1) await tick();
  assert.equal(asked.length, 2);
  assert.notEqual(asked[0][1], asked[1][1], 'the filler does not choose the voice of the reply (his own voice)');
  assert.equal(asked[1][1], v.turn.id);
  assert.equal(Ctx.last.started.length, 2);
});

test('3.13: a waiting phrase is dropped when the reply is ready first, and never said over speech', async () => {
  let release;
  const asked = [];
  const v = new VoiceOut({ synth: synthOf(), Utterance: Utt, AudioContext: Ctx });
  v.remote = (line) => { asked.push(line); return asked.length === 1 ? new Promise((r) => { release = () => r({ ok: true, audio: new Uint8Array([1]) }); }) : Promise.resolve({ ok: true, audio: new Uint8Array(2) }); };
  v.setEnabled(true);
  v.beginTurn();
  v.filler('زين، دقيقة…');
  await tick();
  v.queue('الجواب خمسة.'); // the reply came before the filler's audio
  release();
  for (let i = 0; i < 6; i += 1) await tick();
  assert.equal(Ctx.last.started.length, 1, 'only the reply plays');
  assert.equal(Ctx.last.started[0].buffer.duration, 2);
  assert.equal(v.filler('لحظة…'), false, 'he is talking: no filler');
});

test('3.13: a waiting phrase that fails is just skipped (no «cloud failed», the reply still chooses)', async () => {
  let fails = 0;
  const v = new VoiceOut({ synth: synthOf([{ lang: 'ar-SA', name: 'Hoda' }]), Utterance: Utt, AudioContext: Ctx, now: () => 1000 });
  v.remote = async () => ({ ok: false, error: 'use_windows' });
  v.onCloudFail = () => { fails += 1; };
  v.setEnabled(true);
  v.beginTurn();
  v.filler('تمام، لحظة…');
  for (let i = 0; i < 4; i += 1) await tick();
  assert.equal(fails, 0);
  assert.equal(v.speaking, false);
  assert.equal(v.synth.spoken.length, 0, 'no Windows voice for a filler');
});

test('3.13: every piece tells when its sound starts (filler or reply), for the latency log', async () => {
  const starts = [];
  const v = new VoiceOut({ synth: synthOf(), Utterance: Utt, AudioContext: Ctx });
  v.remote = async () => ({ ok: true, audio: new Uint8Array([1]) });
  v.onPieceStart = (info) => starts.push(info);
  v.setEnabled(true);
  v.beginTurn();
  v.filler('لحظة، خلني أشوف…');
  for (let i = 0; i < 4; i += 1) await tick();
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(starts.map((s) => s.filler), [true]);
});

test('3.13: while a cloud piece plays the mouth follows its words (text visemes × loudness)', async () => {
  const v = new VoiceOut({ synth: synthOf(), Utterance: Utt, AudioContext: Ctx });
  v.remote = async () => ({ ok: true, audio: new Uint8Array([1, 1]) }); // 2 s
  v.setEnabled(true);
  v.queue('ما ما ما');
  for (let i = 0; i < 4; i += 1) await tick();
  const at = Ctx.last.started[0].at;
  Ctx.last.currentTime = at + 0.3;
  const m = v.mouth(0.8);
  assert.ok(m && Object.values(m).some((x) => x > 0.3), JSON.stringify(m));
  assert.ok(Object.values(v.mouth(0)).every((x) => x === 0), 'silence: closed');
  v.stop();
  assert.equal(v.mouth(0.8), null);
});

test('3.13: the Windows voice moves the mouth word by word from its boundary events', () => {
  let t = 5000;
  const synth = synthOf([{ lang: 'ar-SA', name: 'Hoda' }]);
  const v = new VoiceOut({ synth, Utterance: Utt, AudioContext: null, now: () => t });
  v.setEnabled(true);
  v.speak('هلا والله');
  synth.spoken[0].onboundary({ charIndex: 4, name: 'word' });
  t += 60;
  const m = v.mouth();
  assert.ok(m && Object.values(m).some((x) => x > 0.2), JSON.stringify(m));
  t += 5000;
  assert.equal(v.mouth(), null);
});

// ------------------------------------------------------------------ the page side of the mind (renderer/mind-ui.js)

import { MindClient } from '../src/renderer/mind-ui.js';

function mindWith({ voice = true } = {}) {
  const log = { queued: [], fillers: [], bubbles: [], notes: [] };
  let finish;
  const voiceOut = {
    enabled: voice, speaking: false,
    queue(t) { log.queued.push(t); this.speaking = true; return true; },
    speak(t) { log.queued.push(t); return true; },
    filler(t) { log.fillers.push(t); return true; },
    beginTurn() {}, endTurn() {}, stop() {},
  };
  const client = new MindClient({
    bridge: { mind: { ask: () => new Promise((r) => { finish = r; }), stop() {} } },
    brain: { memory: { data: {} } }, ink: {}, animator: { play() {} }, character: { setEmotion() {} },
    voiceOut, showBubble: (t, mood, long, keep) => log.bubbles.push([t, keep || 0]), localHear: () => null,
    note: (n) => log.notes.push(n),
  });
  clearInterval(client.timer);
  return { client, log, voiceOut, done: (res) => finish(res) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('3.13: the first streamed sentence is spoken at once, before Claude finishes the block', async () => {
  const { client, log, done } = mindWith();
  const asked = client.ask('اشرح لي الكسور', { via: 'voice', t0: Date.now() });
  client.onEvent({ type: 'delta', text: '[happy] الكسر جزء من ' });
  assert.deepEqual(log.queued, []);
  client.onEvent({ type: 'delta', text: 'كل. مثلاً النص ' });
  assert.deepEqual(log.queued, ['الكسر جزء من كل.'], 'said before the block is complete');
  client.onEvent({ type: 'delta', text: 'واحد على اثنين.' });
  client.onEvent({ type: 'text', text: '[happy] الكسر جزء من كل. مثلاً النص واحد على اثنين.' });
  client.speakNext(true);
  assert.equal(log.queued.join('\n'), 'الكسر جزء من كل.\nمثلاً النص واحد على اثنين.', 'the rest once, nothing twice');
  // the bubble grows with what he says (the typewriter keeps what was shown)
  assert.deepEqual(log.bubbles.slice(-2), [['الكسر جزء من كل.', 0], ['الكسر جزء من كل. مثلا النص واحد على اثنين.', 17]]);
  done({ ok: true, say: 'الكسر جزء من كل. مثلاً النص واحد على اثنين.', ms: 900 });
  await asked;
  client.speakNext(true);
  assert.equal(log.queued.length, 2, 'the final text is not said again');
});

test('3.13: with the voice off nothing streams: the bubble shows each block as before', async () => {
  const { client, log, done } = mindWith({ voice: false });
  const asked = client.ask('هلا', { via: 'typed' });
  client.onEvent({ type: 'delta', text: 'هلا والله. ' });
  assert.equal(log.bubbles.filter(([t]) => t === 'هلا والله.').length, 0);
  client.onEvent({ type: 'text', text: 'هلا والله. شحالك؟' });
  assert.equal(log.bubbles.at(-1)[0], 'هلا والله. شحالك؟');
  done({ ok: true, say: 'هلا والله. شحالك؟', ms: 100 });
  await asked;
});

test('3.13: a waiting phrase ~700 ms after the teacher stopped, only if nothing is ready, never twice in a row', async () => {
  const { client, log, done } = mindWith();
  let asked = client.ask('ليش السما زرقا؟', { via: 'voice', t0: Date.now() - 5000 });
  await sleep(200);
  assert.equal(log.fillers.length, 1);
  done({ ok: true, say: 'عشان الضوء الأزرق يتشتت.', ms: 2000 });
  await asked;
  asked = client.ask('وليش الغروب احمر؟', { via: 'voice', t0: Date.now() - 5000 });
  await sleep(200);
  assert.equal(log.fillers.length, 2);
  assert.notEqual(log.fillers[0], log.fillers[1]);
  done({ ok: true, say: 'نفس السبب.', ms: 2000 });
  await asked;
  // the first sentence came first: no waiting phrase
  asked = client.ask('كم ٢ + ٢؟', { via: 'voice', t0: Date.now() - 5000 });
  client.onEvent({ type: 'delta', text: 'أربعة. ' });
  await sleep(200);
  assert.equal(log.fillers.length, 2);
  done({ ok: true, say: 'أربعة.', ms: 300 });
  await asked;
  // typed or whispered: never
  asked = client.ask('سؤال مكتوب', { via: 'typed', t0: Date.now() - 5000 });
  await sleep(200);
  assert.equal(log.fillers.length, 2);
  done({ ok: true, say: 'تمام.', ms: 300 });
  await asked;
});

test('3.13: a final answer that still carries its feeling tag is not said again after streaming', async () => {
  const { client, log, done } = mindWith();
  const asked = client.ask('هلا', { via: 'voice' });
  client.onEvent({ type: 'delta', text: '[happy] هلا يا أستاذ. اليوم بنحل المسألة.' });
  client.onEvent({ type: 'text', text: '[happy] هلا يا أستاذ. اليوم بنحل المسألة.' });
  const shown = log.bubbles.length;
  done({ ok: true, say: '[happy] هلا يا أستاذ. اليوم بنحل المسألة.', ms: 500 });
  await asked;
  assert.equal(log.bubbles.length, shown);
});
