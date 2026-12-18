import test from 'node:test';
import assert from 'node:assert/strict';
import { Endpointer, BargeIn, turnHoldMs, isUnfinished, isStopWords, TURN, HOLD } from '../src/core/turn-taking.js';

const F = TURN.frameMs; // 32 ms

/** Feeds `n` frames of the same kind; returns the events with the frame number they came on. */
function run(ep, n, prob, level, from = 0) {
  const out = [];
  for (let i = 0; i < n; i += 1) for (const e of ep.push(prob, level)) out.push({ ...e, at: from + i });
  return out;
}

// ------------------------------------------------------------------ the end of a sentence

test('endpointer: a sentence starts after ~100 ms of voice and ends ~450 ms after real silence', () => {
  const ep = new Endpointer();
  assert.deepEqual(run(ep, 30, 0.03, 0.001), []);
  const s = run(ep, 40, 0.92, 0.06, 30);
  assert.equal(s.length, 1);
  assert.equal(s[0].type, 'start');
  assert.ok(s[0].at - 30 <= 3, `started late: frame ${s[0].at - 30}`);
  assert.ok(s[0].preFrames >= 3, 'the first frames of the voice are kept');
  const e = run(ep, 40, 0.04, 0.001, 70);
  assert.equal(e.length, 1);
  assert.equal(e[0].type, 'end');
  const waited = (e[0].at - 70 + 1) * F;
  assert.ok(waited >= 300 && waited <= 512, `ended ${waited} ms after silence`);
  assert.ok(e[0].silenceMs >= 300 && e[0].silenceMs <= 512);
  assert.ok(e[0].voicedMs >= 40 * F - 4 * F, `voiced ${e[0].voicedMs}`);
  assert.equal(e[0].cut, false);
});

test('endpointer: a loud fan or a desk bang is not a sentence (the model says it is not a voice)', () => {
  const ep = new Endpointer();
  assert.deepEqual(run(ep, 100, 0.12, 0.09), []); // fan: loud, not a voice
  assert.deepEqual(run(ep, 2, 0.95, 0.3), []); // a bang that looks like a voice for 64 ms
  assert.deepEqual(run(ep, 40, 0.05, 0.002), []);
});

test('endpointer: far-away chatter much quieter than the room floor does not open a sentence', () => {
  const ep = new Endpointer();
  run(ep, 60, 0.05, 0.01); // a classroom murmur sets the floor
  assert.deepEqual(run(ep, 40, 0.8, 0.008), []);
  const near = run(ep, 10, 0.9, 0.08);
  assert.equal(near[0]?.type, 'start', 'the teacher close to the mic is heard');
});

test('endpointer: short pauses inside a sentence do not end it', () => {
  const ep = new Endpointer();
  run(ep, 20, 0.9, 0.05);
  assert.deepEqual(run(ep, 9, 0.1, 0.002), []); // 288 ms breath
  assert.deepEqual(run(ep, 20, 0.9, 0.05), []);
  assert.equal(run(ep, 20, 0.1, 0.002).filter((e) => e.type === 'end').length, 1);
});

test('endpointer: extend() waits longer before ending (the teacher is not done)', () => {
  const ep = new Endpointer();
  run(ep, 20, 0.9, 0.05);
  run(ep, 5, 0.1, 0.002);
  ep.extend(800);
  const e = run(ep, 60, 0.1, 0.002);
  const at = (e.find((x) => x.type === 'end').at + 1 + 5) * F;
  assert.ok(at >= TURN.endMs + 800 && at <= TURN.endMs + 800 + 2 * F, `ended at ${at}`);
  // the extra wait is for that sentence only
  run(ep, 20, 0.9, 0.05);
  const e2 = run(ep, 40, 0.1, 0.002);
  assert.ok((e2[0].at + 1) * F <= TURN.endMs + F);
});

test('endpointer: a very long sentence is cut at the limit; restart() opens a new one from now', () => {
  const ep = new Endpointer({ maxMs: 3000 });
  const ev = run(ep, 120, 0.9, 0.05);
  const end = ev.find((e) => e.type === 'end');
  assert.ok(end && end.cut, 'not cut');
  const ep2 = new Endpointer();
  run(ep2, 20, 0.9, 0.05);
  const r = ep2.restart();
  assert.equal(r.type, 'start');
  assert.ok(r.preFrames >= 1);
  assert.equal(ep2.inSpeech, true);
});

// ------------------------------------------------------------------ the smart pause

test('turn rule: Arabic words that mean «not done yet» wait longer for the rest', () => {
  for (const t of ['افتح الحاسبه و', 'اكتب في الوورد يعني', 'ارسم المثلث اللي', 'ابغاك تحل السؤال بس', 'حل المساله لان', 'اكتب الجواب على', 'ارسم دائرة ثم', 'افتح الملف عشان', 'خلفون اكتب…', 'اكتب ...']) {
    assert.ok(turnHoldMs(t) > 0, `should wait: ${t}`);
    assert.equal(isUnfinished(t), true, t);
  }
});

test('turn rule: a lone command verb waits for its object', () => {
  for (const t of ['افتح', 'اكتب', 'ارسم', 'احسب', 'أبغى', 'شغل']) assert.ok(turnHoldMs(t) > 0, t);
});

test('turn rule: complete sentences do not wait', () => {
  for (const t of ['افتح الحاسبة', 'كم الساعة', 'اكتب السلام عليكم', 'خلاص', 'ارسم مثلث قائم', 'شكرا يا خلفون', '', 'حل ٣ زائد ٥']) {
    assert.equal(turnHoldMs(t), 0, `should not wait: ${t}`);
  }
});

test('turn rule: in dictation a number or an operator at the end waits; outside dictation a number does not', () => {
  assert.ok(turnHoldMs('رقم الطالب ٩٩', { dictation: true }) > 0);
  assert.ok(turnHoldMs('ثلاثه زائد', { dictation: true }) > 0);
  assert.ok(turnHoldMs('اكتب خمسه ضرب') > 0);
  assert.ok(turnHoldMs('العدد عشرين', { dictation: true }) > 0);
  assert.equal(turnHoldMs('حل ٣ زائد ٥'), 0);
  assert.equal(turnHoldMs('السلام عليكم', { dictation: true }), 0);
});

test('stop words: «خلاص», «اسكت», «بس» (and his name with them) stop him; other sentences do not', () => {
  for (const t of ['خلاص', 'اسكت', 'بس', 'بس خلاص', 'خلاص يا خلفون', 'اسكت شوي', 'وقف', 'كفاية', 'اص', 'خلفون بس', 'خلاص خلاص', 'ششش', 'بس بس']) assert.equal(isStopWords(t), true, t);
  for (const t of ['افتح الحاسبة', 'بس افتح الوورد', 'خلاص افتح الملف', 'وقف المؤقت', '', 'كم الساعه']) assert.equal(isStopWords(t), false, t);
});

// ------------------------------------------------------------------ barge-in

/** His speech as heard by the speakers: words (loud) and short gaps, 32 ms frames. */
function hisVoice(i) {
  const inWord = i % 14 < 11;
  return inWord ? 0.12 + 0.1 * Math.abs(Math.sin(i * 0.9)) : 0.004;
}

/**
 * Runs a reply of `frames` frames. mic = echo of the output (coupling × output `delay` frames
 * ago) + room noise + the teacher from `teacherFrom` on. The VAD calls his echo a voice too.
 */
function simulate(b, { frames = 300, coupling = 0.3, delay = 3, teacherFrom = Infinity, teacher = 0.05, withRef = true, noise = 0.002 } = {}) {
  const outs = [];
  let fired = -1;
  for (let i = 0; i < frames; i += 1) {
    const out = hisVoice(i);
    outs.push(out);
    const echo = coupling * (outs[i - delay] ?? 0);
    const t = i >= teacherFrom ? teacher * (0.8 + 0.4 * Math.abs(Math.sin(i * 1.3))) : 0;
    const mic = Math.sqrt(echo * echo + t * t + noise * noise);
    const prob = echo > 0.01 || t > 0 ? 0.9 : 0.08;
    if (b.frame({ mic, prob, out: withRef ? out : null }) && fired < 0) fired = i;
  }
  return fired;
}

test('barge-in: his own voice coming back through the speakers never stops him (simulated echo)', () => {
  for (const coupling of [0.05, 0.3, 1, 2.5]) {
    const b = new BargeIn();
    b.begin();
    assert.equal(simulate(b, { coupling, frames: 600 }), -1, `stopped by his own echo (coupling ${coupling})`);
    // the next reply: still never
    b.begin();
    assert.equal(simulate(b, { coupling, frames: 400 }), -1, `second reply, coupling ${coupling}`);
  }
  // a slow sound card / Bluetooth speaker: the echo comes ~220 ms late
  const b = new BargeIn();
  b.begin();
  assert.equal(simulate(b, { coupling: 0.6, delay: 7, frames: 600 }), -1, 'late echo stopped him');
});

test('barge-in: the teacher talking over him for ~250 ms stops him', () => {
  const b = new BargeIn();
  b.begin();
  const fired = simulate(b, { coupling: 0.3, teacherFrom: 100, teacher: 0.15 });
  assert.ok(fired >= 100, 'fired before the teacher spoke');
  const ms = (fired - 100 + 1) * F;
  assert.ok(ms >= 224 && ms <= 420, `took ${ms} ms`);
});

test('barge-in: a quiet teacher under a loud echo is not mistaken, a normal one is heard', () => {
  const b = new BargeIn();
  b.begin();
  // teacher far quieter than his echo: not enough evidence
  assert.equal(simulate(b, { coupling: 1, teacherFrom: 100, teacher: 0.02 }), -1);
  b.begin();
  assert.ok(simulate(b, { coupling: 1, teacherFrom: 100, teacher: 0.4 }) >= 100);
});

test('barge-in: without his output level (the Windows voice) it learns his echo from the mic alone', () => {
  const b = new BargeIn();
  b.begin();
  assert.equal(simulate(b, { withRef: false, coupling: 0.4, frames: 500 }), -1, 'echo stopped him');
  b.begin();
  const fired = simulate(b, { withRef: false, coupling: 0.4, teacherFrom: 120, teacher: 0.3 });
  assert.ok(fired >= 120 && (fired - 120 + 1) * F <= 450, `fired at ${fired}`);
});

test('barge-in: a cough or a single word shorter than the limit does not stop him, and it fires once', () => {
  const b = new BargeIn();
  b.begin();
  // warm up on echo first
  simulate(b, { frames: 60 });
  let fired = 0;
  for (let i = 0; i < 4; i += 1) if (b.frame({ mic: 0.3, prob: 0.9, out: 0.01 })) fired += 1; // 128 ms
  for (let i = 0; i < 20; i += 1) if (b.frame({ mic: 0.002, prob: 0.05, out: 0.01 })) fired += 1;
  assert.equal(fired, 0);
  assert.ok(b.peakMs >= 96, 'the short voice is remembered (for the stop-word check)');
  for (let i = 0; i < 30; i += 1) if (b.frame({ mic: 0.3, prob: 0.9, out: 0.01 })) fired += 1;
  assert.equal(fired, 1);
});

test('barge-in: the teacher speaking right at the start of a reply is heard after the learned echo is kept', () => {
  const b = new BargeIn();
  b.begin();
  simulate(b, { frames: 200, coupling: 0.3 }); // first reply teaches the echo level
  b.begin();
  const fired = simulate(b, { coupling: 0.3, teacherFrom: 2, teacher: 0.15 });
  assert.ok(fired >= 2 && (fired - 2 + 1) * F <= 420, `fired at ${fired}`);
});

test('5.5: a command verb joined by «و» at the end waits for its object; a word that only starts with و does not', () => {
  assert.equal(turnHoldMs('افتح الوورد واكتب'), HOLD.verb);
  assert.equal(turnHoldMs('شغل الفيديو وارسم'), HOLD.verb);
  assert.equal(turnHoldMs('افتح الوورد'), 0);
  assert.equal(turnHoldMs('اكتب ورقه'), 0);
  assert.equal(turnHoldMs('حل السؤال الاول', { cut: true }), HOLD.hanging);
});
