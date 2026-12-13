// 3.23 «اللقطة»: the balance moves like the reel (springs, squash), big captions follow his voice,
// the next beats' voice is fetched ahead, and «عرض خلفون» plays a short show.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { springStep, anticipate, squash, landing } from '../src/core/ease.js';
import { captionWords, captionTrack, wordIndexAt, spokenProgress } from '../src/core/caption-words.js';
import { SHOWCASE, isShowcaseAsk, partScene, showcaseLines } from '../src/core/showcase.js';
import { normalize } from '../src/core/arabic.js';
import { VoiceOut } from '../src/renderer/voice-out.js';
import { ShowcasePlayer } from '../src/renderer/showcase-player.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

// ---- easing

test('springStep starts at 0, ends exactly at 1, overshoots a little and never goes wild', () => {
  assert.equal(springStep(0), 0);
  assert.equal(springStep(1), 1);
  let max = 0;
  for (let i = 0; i <= 200; i += 1) {
    const v = springStep(i / 200);
    assert.ok(Number.isFinite(v));
    max = Math.max(max, v);
  }
  assert.ok(max > 1.05 && max < 1.4, `overshoot ${max}`);
  assert.equal(springStep(NaN), 0);
});

test('anticipate dips first, then reaches 1', () => {
  assert.ok(anticipate(0.15, 0.06) < 0);
  assert.ok(anticipate(0.15, 0.06) >= -0.06);
  assert.equal(anticipate(0, 0.06), 0);
  assert.ok(Math.abs(anticipate(1, 0.06) - 1) < 1e-9);
});

test('squash keeps the area (sx × sy = 1) and landing is still at both ends', () => {
  for (const a of [-0.5, 0, 0.3, 0.9, 5]) {
    const { sx, sy } = squash(a);
    assert.ok(Math.abs(sx * sy - 1) < 1e-9);
  }
  assert.equal(landing(0), 0);
  assert.equal(landing(1), 0);
  assert.ok(landing(0.05) > 0.4);
});

// ---- captions

test('a maths term never lights up in pieces: «+ ٢ص» is one caption word', () => {
  const words = captionWords('نشيل + ٢ص من الجهتين').map((w) => w.text);
  assert.deepEqual(words, ['نشيل', '+ ٢ص', 'من', 'الجهتين']);
  assert.deepEqual(captionWords(''), []);
  assert.deepEqual(captionWords(null), []);
});

test('caption words cover the line from 0 to 1 in order, and an emoji weighs nothing', () => {
  const tr = captionTrack('شوفوا الميزان كيف يميل! 👏');
  assert.equal(tr.words[0].start, 0);
  assert.equal(tr.words.at(-1).end, 1);
  for (let i = 1; i < tr.words.length; i += 1) assert.equal(tr.words[i].start, tr.words[i - 1].end);
  const clap = tr.words.at(-1);
  assert.equal(clap.end - clap.start, 0);
});

test('the lit word moves forward with progress and stays on the line', () => {
  const tr = captionTrack('واحد اثنين ثلاثة أربعة');
  assert.equal(wordIndexAt(tr, -0.1), -1);
  let last = -1;
  for (let p = 0; p <= 1.2; p += 0.05) {
    const i = wordIndexAt(tr, p);
    assert.ok(i >= last && i < tr.words.length);
    last = i;
  }
  assert.equal(wordIndexAt(tr, 1), 3);
  assert.equal(wordIndexAt({ words: [] }, 0.5), -1);
});

test('spokenProgress follows the voice pieces, and waits at the end of a piece for the next', () => {
  const w = [{ chars: 10, at: 1000, dur: 1000 }, { chars: 10, at: 2500, dur: 1000 }];
  assert.equal(spokenProgress(w, 20, 500), 0);
  assert.ok(Math.abs(spokenProgress(w, 20, 1500) - 0.25) < 1e-9);
  assert.ok(Math.abs(spokenProgress(w, 20, 2200) - 0.5) < 1e-9, 'between pieces');
  assert.equal(spokenProgress(w, 20, 9000), 1);
  assert.equal(spokenProgress([], 20, 9000), 0);
});

// ---- the voice: fetched ahead, started, windows

function fakeSynth() {
  return { spoken: [], speaking: false, getVoices: () => [], speak(u) { this.spoken.push(u); u.onstart?.(); }, cancel() {} };
}
class FakeUtterance { constructor(text) { this.text = text; } }
class Ctx {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
  createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length).fill(0.5));
    return { numberOfChannels: channels, sampleRate: rate, length, duration: length / rate, getChannelData: (c) => data[c] };
  }
  async decodeAudioData(buf) { return this.createBuffer(1, Math.max(1, buf.byteLength) * 1000, 1000); }
  createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
}

test('a line fetched ahead is not asked for again when it is said', async () => {
  const v = new VoiceOut({ synth: fakeSynth(), Utterance: FakeUtterance, AudioContext: Ctx });
  const asked = [];
  v.remote = async (text) => { asked.push(text); return { ok: true, audio: new Uint8Array(1) }; };
  v.setEnabled(true);
  assert.ok(v.prefetch(['شوفوا الميزان.']) >= 1);
  await tick();
  const before = asked.length;
  v.speak('شوفوا الميزان.');
  for (let i = 0; i < 8; i += 1) await tick();
  assert.equal(asked.length, before, 'no second fetch');
});

test('started() resolves when his voice sounds, and tells each piece\'s window to the captions', async () => {
  const v = new VoiceOut({ synth: fakeSynth(), Utterance: FakeUtterance, AudioContext: Ctx });
  v.remote = async () => ({ ok: true, audio: new Uint8Array(1) });
  const windows = [];
  v.onWindow = (w) => windows.push(w);
  v.setEnabled(true);
  assert.ok(v.speak('هلا يا شباب.'));
  const p = v.started();
  for (let i = 0; i < 8; i += 1) await tick();
  assert.equal(await p, true);
  assert.equal(windows.length, 1);
  assert.ok(windows[0].text.includes('هلا'));
  assert.ok(windows[0].dur > 0 && windows[0].inMs >= 0);
});

test('started() resolves false when he is stopped before he sounds', async () => {
  const v = new VoiceOut({ synth: fakeSynth(), Utterance: FakeUtterance, AudioContext: Ctx });
  v.remote = () => new Promise(() => {});
  v.setEnabled(true);
  v.speak('هلا يا شباب.');
  const p = v.started();
  v.stop();
  assert.equal(await p, false);
  assert.equal(await new VoiceOut({ synth: fakeSynth(), Utterance: FakeUtterance, AudioContext: Ctx }).started(), false, 'nothing to say');
});

test('a piece fetched ahead that never comes is given up like any other piece', async () => {
  const v = new VoiceOut({ synth: fakeSynth(), Utterance: FakeUtterance, AudioContext: Ctx, pieceLimitMs: 20 });
  let calls = 0;
  v.remote = () => { calls += 1; return calls === 1 ? new Promise(() => {}) : Promise.resolve({ ok: true, audio: new Uint8Array(1) }); };
  v.setEnabled(true);
  v.prefetch(['هلا يا شباب.']);
  v.speak('هلا يا شباب.');
  const ok = await Promise.race([v.started(), new Promise((r) => setTimeout(() => r('stuck'), 800))]);
  assert.equal(ok, true);
  assert.equal(calls, 2, 'asked for again after the limit');
});

// ---- «عرض خلفون»

test('the show is asked for in the teacher\'s words, and not by other sentences', () => {
  for (const s of ['عرض خلفون', 'يا خلفون عرض خلفون', 'سو عرض للطلاب', 'سوي عرضك', 'اعمل عرض للصف', 'ورهم شو تقدر تسوي', 'وريهم ايش تقدر تسوي؟', 'ورينا شو تقدر تسوي يا خلفون']) {
    assert.ok(isShowcaseAsk(normalize(s)), s);
  }
  for (const s of ['العرض', 'سكر العرض', 'عرض الشاشة', 'اشرح الكسور', 'وش تسوي', 'عرض تقديمي عن الماء', '']) {
    assert.equal(isShowcaseAsk(normalize(s)), false, s);
  }
});

test('every scene of the show builds, and every line is short enough to say', () => {
  for (const part of SHOWCASE) {
    if (part.type !== 'scene') continue;
    const scene = partScene(part, { digits: 'arabic' });
    assert.ok(scene?.ok, `${part.kind}: ${scene?.error}`);
    assert.ok(scene.beats.length >= 3);
  }
  const lines = showcaseLines(SHOWCASE, { digits: 'arabic' });
  assert.ok(lines.length >= 10);
  for (const l of lines) assert.ok(l.length <= 220, l);
});

function fakeShow({ closeAt = null, sceneOk = true } = {}) {
  const log = [];
  let clock = 0;
  let talk = 0;
  const live = {
    open: false,
    onDone: null,
    explain(p) {
      log.push(`scene:${p.kind}:${p.ask === false ? 'noask' : 'ask'}`);
      if (!sceneOk) return { ok: false, error: 'no' };
      this.open = true;
      const me = this; const n = log.filter((x) => x.startsWith('scene:')).length;
      setTimeout(() => { if (closeAt === n) { me.open = false; return; } me.onDone?.(); }, 5);
      return { ok: true };
    },
    close() { this.open = false; log.push('close'); },
  };
  const d = {
    liveExplain: live,
    say: (text) => { log.push(`say:${text.slice(0, 8)}`); talk = 3; return true; },
    play: (a) => log.push(`play:${a}`),
    speaking: () => talk-- > 0,
    prefetch: (lines) => log.push(`prefetch:${lines.length}`),
    curtain: (n) => log.push(`curtain:${n}`),
    sleep: () => new Promise((r) => setTimeout(r, 1)),
    now: () => (clock += 10),
  };
  return { d, log, live };
}

test('the show fetches its lines, counts down, then plays every part in order without questions', async () => {
  const { d, log } = fakeShow();
  const player = new ShowcasePlayer(d);
  const r = await player.start();
  assert.equal(r.ok, true);
  assert.ok(log[0].startsWith('prefetch:'));
  assert.deepEqual(log.filter((x) => x.startsWith('curtain:')).slice(0, 4), ['curtain:3', 'curtain:2', 'curtain:1', 'curtain:null']);
  assert.deepEqual(log.filter((x) => x.startsWith('scene:')), ['scene:balance:noask', 'scene:fraction:noask', 'scene:stage:noask']);
  assert.ok(log.indexOf('scene:balance:noask') > log.findIndex((x) => x.startsWith('say:هلا')));
  assert.equal(player.running, false);
});

test('closing the card stops the show; a second ask while it plays is ignored', async () => {
  const { d, log } = fakeShow({ closeAt: 1 });
  const player = new ShowcasePlayer(d);
  const run = player.start();
  assert.equal((await player.start()).ok, false);
  const r = await run;
  assert.equal(r.why, 'closed');
  assert.deepEqual(log.filter((x) => x.startsWith('scene:')), ['scene:balance:noask']);
});

test('«سكر العرض» stops it between parts too', async () => {
  const { d, log } = fakeShow();
  const player = new ShowcasePlayer(d);
  const run = player.start();
  await new Promise((r) => setTimeout(r, 2));
  assert.equal(player.stop(), true);
  const r = await run;
  assert.equal(r.ok, false);
  assert.ok(!log.includes('scene:fraction:noask'));
  assert.equal(player.stop(), false, 'nothing left to stop');
});

test('a scene that cannot be built is skipped and the show goes on', async () => {
  const { d, log } = fakeShow({ sceneOk: false });
  const r = await new ShowcasePlayer(d).start();
  assert.equal(r.ok, true);
  assert.ok(log.some((x) => x.startsWith('say:هذا خلف')));
});

// ---- the wiring

test('the card moves with his voice, fetches ahead, and the overlay starts the show by voice', () => {
  const live = readFileSync(new URL('../src/renderer/live-explain.js', import.meta.url), 'utf8');
  assert.match(live, /VOICE_WAIT_MS/);
  assert.match(live, /this\.d\.prefetch\?\.\(ahead\)/);
  assert.match(live, /voiceWindow\(w = \{\}\)/);
  assert.match(live, /springStep/);
  const overlay = readFileSync(new URL('../src/renderer/overlay.js', import.meta.url), 'utf8');
  assert.match(overlay, /isShowcaseAsk\(nt\)/);
  assert.match(overlay, /voiceOut\.onWindow = /);
  assert.match(overlay, /voiceOut\.started\(\)/);
  // the stop words come before the live card's own controls («سكر العرض» would only close the card)
  assert.ok(overlay.indexOf('showcase.stop()') < overlay.indexOf('liveControl(nt)'));
});
