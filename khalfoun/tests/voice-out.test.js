// The optional speaking voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceOut, speakableText, pickArabicVoice } from '../src/renderer/voice-out.js';
import { Brain } from '../src/core/brain.js';
import { defaultMemory } from '../src/core/memory.js';
import { recognize } from '../src/core/intents.js';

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

test('spoken text drops hints, emoji and symbols', () => {
  assert.equal(speakableText('طبول... 🥁 الدور على أحمد!\n(قول «اكتبها» وأكتبها لك.)'), 'طبول... الدور على أحمد!'); // voice 3.4: no partial tashkeel
  assert.equal(speakableText('⏱ «مرحبا»'), 'مرحبا');
});

test('the Gulf Arabic voice is preferred; no Arabic voice means silence', () => {
  const v = pickArabicVoice([{ lang: 'en-US', name: 'Zira' }, { lang: 'ar-EG', name: 'Salma' }, { lang: 'ar-SA', name: 'Hoda' }]);
  assert.equal(v.name, 'Hoda');
  assert.equal(pickArabicVoice([{ lang: 'en-US' }]), null);
  const silent = new VoiceOut({ synth: fakeSynth([{ lang: 'en-US' }]), Utterance: FakeUtterance });
  silent.setEnabled(true);
  assert.equal(silent.available, false);
  assert.equal(silent.speak('هلا'), false);
});

test('speaking: only when enabled, with the Arabic voice, replacing the previous line', () => {
  const synth = fakeSynth([{ lang: 'ar-SA', name: 'Hoda' }]);
  const v = new VoiceOut({ synth, Utterance: FakeUtterance });
  let started = 0;
  v.onStart = () => { started += 1; };
  assert.equal(v.speak('هلا'), false, 'off by default');
  v.setEnabled(true);
  assert.equal(v.speak('هلا والله'), true);
  assert.equal(synth.spoken[0].text, 'هلا والله'); // voice 3.4: plain text, the voice reads it evenly
  assert.equal(synth.spoken[0].voice.name, 'Hoda');
  assert.ok(synth.spoken[0].pitch > 1);
  assert.equal(started, 1);
  v.speak('ثانية');
  assert.ok(synth.cancelled >= 1, 'previous line stopped');
});

test('«تكلم» / «لا تتكلم» turn the voice on and off and are remembered', () => {
  assert.deepEqual(recognize('تكلم').slots, { on: true });
  assert.deepEqual(recognize('لا تتكلم').slots, { on: false });
  const now = Date.now();
  let saved = null;
  const b = new Brain({ memoryData: { ...defaultMemory(now), onboarded: true, level: 2 }, onMemoryChange: (d) => { saved = d; } });
  assert.equal(b.hear('تكلم').behavior, 'speak:on');
  assert.equal(saved.speak, true);
  assert.equal(b.hear('لا تتكلم').behavior, 'speak:off');
  assert.equal(saved.speak, false);
});

// ---- voice 3.4: one voice per reply, few large requests, gapless
const tick = () => new Promise((r) => setTimeout(r, 0));
class FakeAudio {
  constructor(url) { this.url = url; FakeAudio.played.push(url); FakeAudio.last = this; }
  play() { return Promise.resolve(); }
  pause() {}
}
FakeAudio.played = [];
globalThis.URL.createObjectURL ??= () => 'blob:x';
globalThis.URL.revokeObjectURL ??= () => {};

/** An AudioContext that records when each piece is scheduled. */
class FakeCtx {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; this.started = []; FakeCtx.last = this; }
  createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
  async decodeAudioData(buf) { return { duration: buf.byteLength }; } // 1 byte = 1 s in this fake
  createBufferSource() {
    const ctx = this;
    return { connect() {}, start(at) { this.at = at; ctx.started.push(this); }, stop() { this.stopped = true; } };
  }
}

const LONG = 'هلا يا أستاذ. اليوم بنحل المسألة الأولى مع بعض خطوة خطوة، وبنكتب المعطيات: س² + ٣ = ١٢. بعدها ننقل الثلاثة للطرف الثاني ونطرح، وأخيراً ناخذ الجذر التربيعي للطرفين ونطلع الجواب، يعني س يساوي ثلاثة.';

test('voice 3.4: a reply is the first short sentence alone, then the rest in ONE request (never cut at «،»)', async () => {
  const fetched = [];
  const v = new VoiceOut({ synth: fakeSynth([]), Utterance: FakeUtterance, Audio: FakeAudio, AudioContext: null });
  v.remote = async (line) => { fetched.push(line); return { ok: true, audio: new Uint8Array([1, 2, 3]) }; };
  v.setEnabled(true);
  assert.equal(v.queue(LONG), true);
  await tick(); await tick();
  assert.equal(fetched.length, 2, fetched.join(' | '));
  assert.equal(fetched[0], 'هلا يا أستاذ.');
  assert.match(fetched[1], /سين تربيع زائد ثلاثة يساوي اثنا عشر/);
  assert.match(fetched[1], /للطرف الثاني ونطرح، وأخيرا ناخذ/, 'a comma stays inside one request');
  for (let i = 0; i < 4 && v.speaking; i += 1) { FakeAudio.last.onended(); await tick(); await tick(); }
  assert.equal(v.speaking, false);
  v.queue(LONG);
  v.stop();
  assert.equal(v.lines.length, 0);
});

test('voice 3.4: pieces of one turn queued before they are fetched join one request', async () => {
  const fetched = [];
  const v = new VoiceOut({ synth: fakeSynth([]), Utterance: FakeUtterance, Audio: FakeAudio, AudioContext: null });
  let release;
  v.remote = (line) => { fetched.push(line); return fetched.length === 1 ? new Promise((r) => { release = () => r({ ok: true, audio: new Uint8Array([1]) }); }) : Promise.resolve({ ok: true, audio: new Uint8Array([1]) }); };
  v.setEnabled(true);
  v.queue('حاضر.');
  await tick();
  // the first piece is being fetched; two more arrive: they become one request, not two
  v.queue('فتحت الوورد وكتبت العنوان.');
  v.queue('وحطيت المعادلة تحت.');
  release();
  for (let i = 0; i < 6; i += 1) { await tick(); FakeAudio.last?.onended?.(); }
  assert.equal(fetched.length, 2, fetched.join(' | '));
  assert.equal(fetched[1], 'فتحت الوورد وكتبت العنوان.\nوحطيت المعادلة تحت.');
});

test('voice 3.4: gapless — every piece is scheduled exactly when the previous ends, in one AudioContext', async () => {
  const v = new VoiceOut({ synth: fakeSynth([]), Utterance: FakeUtterance, AudioContext: FakeCtx });
  v.remote = async (line) => ({ ok: true, audio: new Uint8Array(line.length > 20 ? 5 : 2) });
  v.setEnabled(true);
  let ended = 0;
  v.onEnd = () => { ended += 1; };
  v.queue(LONG);
  for (let i = 0; i < 6; i += 1) await tick();
  const [a, b] = FakeCtx.last.started;
  assert.ok(a && b, 'two pieces scheduled');
  assert.equal(b.at, a.at + 2, 'the second starts the moment the first ends');
  assert.equal(v.speaking, true);
  a.onended(); b.onended();
  assert.equal(ended, 1);
  assert.equal(v.speaking, false);
});

test('voice 3.4: one voice per reply — a cloud failure half way never switches to the Windows voice', async () => {
  const synth = fakeSynth([{ lang: 'ar-SA', name: 'Hoda' }]);
  let t = 1000;
  const v = new VoiceOut({ synth, Utterance: FakeUtterance, AudioContext: FakeCtx, now: () => t });
  let calls = 0;
  v.remote = async () => { calls += 1; return calls === 1 ? { ok: true, audio: new Uint8Array([2]) } : { ok: false, error: 'quota' }; };
  const fails = [];
  v.onCloudFail = (e) => fails.push(e);
  v.setEnabled(true);
  v.queue(LONG);
  for (let i = 0; i < 6; i += 1) await tick();
  assert.deepEqual(fails, ['quota']);
  assert.equal(synth.spoken.length, 0, 'the rest of this reply stays in the bubble, no second voice');
  assert.equal(v.queue('وبعد كلام زيادة في نفس الرد.'), true);
  assert.equal(synth.spoken.length, 0, 'still the same reply: no Windows voice');
  FakeCtx.last.started[0].onended();
  assert.equal(v.speaking, false);
  // the next reply: the Windows voice, from its start
  v.queue('الرد الجديد.');
  assert.equal(synth.spoken.length, 1);
  assert.equal(calls, 2, 'the cloud rests a while after failing');
  synth.spoken[0].onend();
  // after the rest, the cloud voice is tried again
  t += 120000;
  v.queue('رد بعد شوي.');
  await tick();
  assert.equal(calls, 3);
});

test('voice 3.4: if the cloud fails before saying anything, the whole reply is read by the Windows voice', async () => {
  const synth = fakeSynth([{ lang: 'ar-SA', name: 'Hoda' }]);
  const v = new VoiceOut({ synth, Utterance: FakeUtterance, AudioContext: FakeCtx });
  v.remote = async () => ({ ok: false, error: 'offline' });
  v.setEnabled(true);
  v.queue('هلا يا شباب. نبدأ الدرس الحين.');
  for (let i = 0; i < 4; i += 1) await tick();
  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].text, 'هلا يا شباب. نبدا الدرس الحِين.', 'the whole reply, one voice');
  synth.spoken[0].onend();
  assert.equal(v.speaking, false);
});

test('3.3 voice: pages, times, titles, powers, fractions, dates and decimals are read as people say them (review P1 P2 P3 P5)', () => {
  const say = (t) => speakableText(t, {});
  assert.doesNotMatch(say('الساعة ١٠:٣٠ ص'), /صاد|صَاد/);
  assert.match(say('الساعة ١٠:٣٠ ص'), /عشرة ونص صباحا/);
  assert.match(say('افتحوا الكتاب ص ٢٣'), /صفحة ثلاثة وعشرين/);
  assert.match(say('أ. شاهر'), /الأستاذ/);
  assert.doesNotMatch(say('أ. ٣ ب. ٥'), /الأستاذ/, 'choices stay choices');
  assert.match(say('٣س-٢=٧'), /ناقص/);
  assert.doesNotMatch(say('س^(-٢)'), /\^/);
  assert.match(say('½'), /نص/);
  assert.match(say('٣ ١/٢'), /ثلاثة ونص/);
  assert.match(say('س/٢'), /على اثنين/);
  assert.match(say('١٥/٣/٢٠٢٦'), /خمسة عشر شهر ثلاثة سنة ألفين وستة وعشرين/);
  assert.match(say('٣٫٥'), /ثلاثة فاصلة خمسة/);
  assert.match(say('1,000'), /ألف/);
  assert.match(say('√16'), /جذر ستة عشر/);
  assert.match(say('۳ + ۴'), /ثلاثة زائد أربعة/);
});

test('3.3 voice (re-review): a quiz answer «أ.» stays a choice; times with a dot stay times', () => {
  const say = (t) => speakableText(t, {});
  assert.doesNotMatch(say('الإجابة الصحيحة أ. أحسنتم'), /الأستاذ/);
  assert.doesNotMatch(say('اخترت د. ممتاز'), /الدكتور/);
  assert.match(say('شكرا أ. شاهر'), /الأستاذ/);
  assert.match(say('الساعة ٨.١٥'), /ثمانية وربع/);
  assert.match(say('من ٩.٣٠ إلى ١٠.١٠'), /تسعة ونص إلى عشرة وعشرة/);
  assert.match(say('العدد ٣.٥ مليون'), /ثلاثة فاصلة خمسة/);
});

test('3.4 review: one voice for a whole turn of the mind — a cloud failure after a tool pause never brings the Windows voice', async () => {
  const synth = fakeSynth([{ lang: 'ar-SA', name: 'Hoda' }]);
  const v = new VoiceOut({ synth, Utterance: FakeUtterance, AudioContext: FakeCtx, now: () => 1000 });
  let calls = 0;
  v.remote = async () => { calls += 1; return calls === 1 ? { ok: true, audio: new Uint8Array([2]) } : { ok: false, error: 'quota' }; };
  v.setEnabled(true);
  v.beginTurn();
  v.queue('حاضر، بفتح الوورد.');
  for (let i = 0; i < 4; i += 1) await tick();
  FakeCtx.last.started[0].onended(); // the first part is said; then the mind uses a tool (a pause)
  assert.equal(v.speaking, false);
  v.queue('كتبت لك المعادلة.'); // the second part of the same turn: the cloud fails now
  for (let i = 0; i < 4; i += 1) await tick();
  assert.equal(synth.spoken.length, 0, 'the same turn: it stays in the bubble, no Windows voice');
  v.endTurn();
  v.queue('رد جديد.');
  assert.equal(synth.spoken.length, 1, 'a new turn chooses again (the cloud is resting: Windows voice)');
});

test('his own voice: words not in his library yet go to the Windows voice without making the next replies wait', async () => {
  const synth = fakeSynth([{ lang: 'ar-SA', name: 'Hoda' }]);
  const v = new VoiceOut({ synth, Utterance: FakeUtterance, AudioContext: FakeCtx, now: () => 1000 });
  const turns = [];
  v.remote = async (line, turn) => { turns.push(turn); return { ok: false, error: 'use_windows' }; };
  const fails = [];
  v.onCloudFail = (e) => fails.push(e);
  v.setEnabled(true);
  v.queue('جملة جديدة.');
  for (let i = 0; i < 4; i += 1) await tick();
  assert.equal(synth.spoken.length, 1, 'said by the Windows voice');
  assert.deepEqual(fails, [], 'not a failure');
  assert.equal(v.cloudReady, true, 'the next reply asks his voice again');
  synth.spoken[0].onend?.();
  v.queue('جملة ثانية.');
  await tick();
  assert.equal(turns.length, 2);
  assert.notEqual(turns[0], turns[1], 'each reply has its own number');
});
