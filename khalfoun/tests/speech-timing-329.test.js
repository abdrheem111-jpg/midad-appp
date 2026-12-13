// Khalfoun 3.29 «فم صادق»: real word timings for the mouth and the big captions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromElevenAlignment, fromText, findPauses, alignLite, shiftTiming, wordIndexAtTime, timedVisemeTrack, captionMarks, marksAt } from '../src/core/speech-timing.js';
import { visemeAt, VisemePlayer } from '../src/core/visemes-ar.js';
import { spokenProgress } from '../src/core/caption-words.js';
import { speakEleven } from '../src/main/voice/providers.js';
import { VoiceOut } from '../src/renderer/voice-out.js';

const RATE = 1000; // samples per second in these fake recordings
/** A fake recording: loud where the plan says sound, silent elsewhere. */
function audio(plan) {
  const n = Math.round(plan.reduce((s, [d]) => s + d, 0) * RATE);
  const out = new Float32Array(n);
  let i = 0;
  for (const [d, loud] of plan) { const e = i + Math.round(d * RATE); for (let k = i; k < e; k += 1) out[k] = loud ? 0.5 * Math.sin(k) + 0.3 : 0; i = e; }
  return out;
}

test('ElevenLabs alignment → words with their real start and end', () => {
  const chars = [...'هلا يا شباب'];
  const st = chars.map((_, i) => i * 0.1); const en = chars.map((_, i) => i * 0.1 + 0.1);
  const t = fromElevenAlignment({ characters: chars, character_start_times_seconds: st, character_end_times_seconds: en });
  assert.deepEqual(t.words.map((w) => w.text), ['هلا', 'يا', 'شباب']);
  assert.ok(Math.abs(t.words[1].start - 0.4) < 1e-9 && Math.abs(t.words[1].end - 0.6) < 1e-9);
  assert.ok(Math.abs(t.end - 1.1) < 1e-9);
  assert.equal(t.source, 'eleven');
  assert.equal(fromElevenAlignment({ characters: ['a'], character_start_times_seconds: [], character_end_times_seconds: [] }), null);
  assert.equal(fromElevenAlignment(null), null);
});

test('the estimate spreads the words over the audio, in order, ending with it', () => {
  const t = fromText('واحد، اثنين. ثلاثة', 3);
  assert.equal(t.words.length, 3);
  for (let i = 1; i < 3; i += 1) assert.ok(t.words[i].start >= t.words[i - 1].end - 1e-9);
  assert.ok(Math.abs(t.words[2].end - 3) < 1e-9);
  assert.equal(fromText('', 3), null);
});

test('pauses inside the audio are found; the silent edges are not pauses', () => {
  const p = findPauses(audio([[0.2, false], [0.8, true], [0.4, false], [0.6, true], [0.05, false], [0.5, true], [0.3, false]]), RATE);
  assert.equal(p.length, 1, 'the 50 ms dip is a consonant, not a pause');
  assert.ok(Math.abs(p[0].start - 1.0) < 0.03 && Math.abs(p[0].end - 1.4) < 0.03);
  assert.deepEqual(findPauses(new Float32Array(500), RATE), []);
});

test('align-lite pins the comma on the real pause: the mouth is shut and the caption waits there', () => {
  // «أولاً،» then a long breath, then a long sentence: the even estimate puts the break far too late
  const text = 'أولاً، نجمع الأعداد الصغيرة مع بعضها ونكتب الناتج';
  const samples = audio([[0.4, true], [0.6, false], [3.0, true]]);
  const t = alignLite(text, samples, RATE);
  assert.equal(t.source, 'align');
  assert.ok(Math.abs(t.words[0].end - 0.4) < 0.03, `first word ends at the pause (${t.words[0].end})`);
  assert.ok(Math.abs(t.words[1].start - 1.0) < 0.03, 'the next word starts when the voice comes back');
  assert.ok(Math.abs(t.words.at(-1).end - 4.0) < 1e-6);
  const track = timedVisemeTrack(t);
  const inPause = visemeAt(track, 0.7);
  assert.ok(inPause && Object.values(inPause).every((v) => v === 0), 'the lips are closed in the pause');
  assert.equal(wordIndexAtTime(t, 0.7), 0, 'the first word stays lit in the pause');
  assert.equal(wordIndexAtTime(t, 1.05), 1);
  const est = fromText(text, 4);
  assert.ok(est.words[0].end < 0.9, 'sanity: the plain estimate differs');
});

test('align-lite with no pause is the estimate; a pause far from every gap is a breath inside a word', () => {
  const t = alignLite('مرحبا بكم', audio([[1, true]]), RATE);
  assert.equal(t.words.length, 2);
  assert.ok(Math.abs(t.end - 1) < 1e-9);
  assert.equal(alignLite('', audio([[1, true]]), RATE), null);
});

test('the timing moves with the silence the player cut, and stays inside the audio', () => {
  const t = { words: [{ text: 'أ', start: 0.3, end: 0.6 }, { text: 'ب', start: 0.7, end: 1.2 }], end: 1.2, source: 'eleven' };
  const s = shiftTiming(t, -0.25, 0.9);
  assert.ok(Math.abs(s.words[0].start - 0.05) < 1e-9);
  assert.ok(Math.abs(s.words[1].end - 0.9) < 1e-9);
  assert.equal(s.end, 0.9);
  assert.equal(shiftTiming(null, 0, 1), null);
});

test('caption marks: the share of letters said moves only during words', () => {
  const t = { words: [{ text: 'هلا', start: 0, end: 0.5 }, { text: 'شباب', start: 1.5, end: 2 }], end: 2 };
  const m = captionMarks(t);
  assert.ok(Math.abs(marksAt(m, 500) - 3 / 7) < 1e-9);
  assert.ok(Math.abs(marksAt(m, 1200) - 3 / 7) < 1e-9, 'nothing said in the pause');
  assert.equal(marksAt(m, 2500), 1);
  // spokenProgress uses the marks when a piece has them, and the old even spread otherwise
  const timed = [{ chars: 7, at: 1000, dur: 2000, marks: m }];
  assert.ok(Math.abs(spokenProgress(timed, 7, 2200) - 3 / 7) < 1e-9);
  assert.ok(Math.abs(spokenProgress([{ chars: 7, at: 1000, dur: 2000 }], 7, 2000) - 0.5) < 1e-9);
});

test('the player plays a timed track as given', () => {
  const p = new VisemePlayer();
  const t = { words: [{ text: 'ما', start: 0.2, end: 0.6 }], end: 1 };
  p.addTrack(timedVisemeTrack(t), 10, 1);
  assert.ok(Object.values(p.at(10.1)).every((v) => v === 0), 'closed before the word');
  assert.ok(Object.values(p.at(10.5)).some((v) => v > 0), 'open during it');
  assert.equal(p.at(11.5), null);
  p.addTrack([], 0, 1); // nothing to add
});

test('ElevenLabs: asks for timestamps and returns the audio with its word timing', async () => {
  const sent = [];
  const chars = [...'هلا يا'];
  const body = { audio_base64: Buffer.from(new Uint8Array([0, 0, 1, 0])).toString('base64'), alignment: { characters: chars, character_start_times_seconds: chars.map((_, i) => i / 10), character_end_times_seconds: chars.map((_, i) => i / 10 + 0.1) } };
  const fetchFn = async (url, init) => { sent.push({ url, init }); return { ok: true, status: 200, json: async () => body }; };
  const r = await speakEleven({ key: 'sk_abc', voice: '21m00Tcm4TlvDq8ikWAM' }, 'هلا يا', { fetchFn });
  assert.equal(r.ok, true);
  assert.match(sent[0].url, /\/with-timestamps\?output_format=pcm_24000$/);
  assert.deepEqual(r.timing.words.map((w) => w.text), ['هلا', 'يا']);
  assert.equal(String.fromCharCode(...r.audio.slice(0, 4)), 'RIFF');
  assert.equal(sent.length, 1);
});

test('ElevenLabs: a broken timed answer falls back to the plain audio; a bad key stays a bad key', async () => {
  const urls = [];
  const fetchFn = async (url) => { urls.push(url); return url.includes('with-timestamps') ? { ok: false, status: 422, json: async () => ({}) } : { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([0, 0]).buffer }; };
  const r = await speakEleven({ key: 'k', voice: 'abcdefghij12' }, 'هلا', { fetchFn });
  assert.equal(r.ok, true);
  assert.equal(r.timing, undefined);
  assert.equal(urls.length, 2);
  assert.doesNotMatch(urls[1], /with-timestamps/);
  const bad = await speakEleven({ key: 'k', voice: 'abcdefghij12' }, 'هلا', { fetchFn: async () => ({ ok: false, status: 401, json: async () => ({}) }) });
  assert.equal(bad.error, 'bad_key');
  const off = await speakEleven({ key: 'k', voice: 'abcdefghij12' }, 'هلا', { fetchFn, timestamps: false });
  assert.equal(off.ok, true);
});

// ---- the voice on the page: the piece's timing reaches the mouth and the captions

function fakeSynth() { return { spoken: [], speaking: false, getVoices: () => [], speak(u) { this.spoken.push(u); u.onstart?.(); }, cancel() {} }; }
class FakeUtterance { constructor(text) { this.text = text; } }
function ctxWith(samples) {
  return class Ctx {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, sampleRate: rate, length, duration: length / rate, getChannelData: (c) => data[c] };
    }
    async decodeAudioData() {
      const b = this.createBuffer(1, samples.length, RATE);
      b.getChannelData(0).set(samples);
      return b;
    }
    createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
  };
}

test('a piece without timings is aligned on its own pauses: the caption window carries marks', async () => {
  const Ctx = ctxWith(audio([[0.4, true], [0.6, false], [3.0, true]]));
  const v = new VoiceOut({ synth: fakeSynth(), Utterance: FakeUtterance, AudioContext: Ctx });
  const windows = [];
  v.onWindow = (w) => windows.push(w);
  await v.play(new Uint8Array(4), v.seq, { text: 'أولاً، نجمع الأعداد الصغيرة مع بعضها ونكتب الناتج' });
  assert.equal(windows.length, 1);
  assert.ok(Array.isArray(windows[0].marks) && windows[0].marks.length > 4);
  const share = (ms) => marksAt(windows[0].marks, ms);
  assert.ok(Math.abs(share(500) - share(900)) < 1e-9, 'the captions wait in the pause');
});

test('a piece with ElevenLabs timings uses them, moved by the silence the player cut', async () => {
  const Ctx = ctxWith(audio([[0.2, false], [1.0, true]]));
  const v = new VoiceOut({ synth: fakeSynth(), Utterance: FakeUtterance, AudioContext: Ctx });
  const windows = [];
  v.onWindow = (w) => windows.push(w);
  const timing = { words: [{ text: 'هلا', start: 0.2, end: 0.6 }, { text: 'شباب', start: 0.7, end: 1.2 }], end: 1.2, source: 'eleven' };
  await v.play(new Uint8Array(4), v.seq, { text: 'هلا شباب', timing });
  const m = windows[0].marks;
  assert.ok(m, 'marks from the given timing');
  const firstWordStart = m.find((x) => x.f === 0 && x.t > 0)?.t ?? 0;
  assert.ok(firstWordStart < 150, `the first word starts near the cut start (${firstWordStart} ms)`);
});
