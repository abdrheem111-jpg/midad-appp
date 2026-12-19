// 5.7 «حي أكثر» (idea from Visi, github joshkim456/visi, MIT): accents just before the words that
// matter, feelings that ease in, peak and go back to calm, a face that keeps its feeling while he
// talks, a talking body as lively as his feeling, and body language timed to the real voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accentsOf, accentPose, ACCENTS, ACCENT_LEAD, ACCENT_SECONDS } from '../src/core/accents.js';
import { createFeel, REACTIONS } from '../src/core/feel-envelope.js';
import { createTalkGestures, energyOf } from '../src/core/talk-gestures.js';
import { emotionTone, expressionWeights } from '../src/core/pose3d.js';
import { estimateSeconds } from '../src/core/visemes-ar.js';
import { createBodyLanguage } from '../src/renderer/body-language.js';

const names = (s) => accentsOf(s).map((a) => a.name);

test('accents: the word picks the move', () => {
  assert.deepEqual(names('انتبهوا هني'), ['lean']);
  assert.deepEqual(names('لا، مب كذا'), ['shake']);
  assert.deepEqual(names('ممتاز يا شباب'), ['lift']);
  assert.deepEqual(names('الجواب يساوي ٧'), ['nod']);
  assert.deepEqual(names('شو رايكم'), []);
  assert.deepEqual(names('كم يساوي هذا؟'), ['tilt'], 'a question ends with a tilt');
  assert.deepEqual(names('ونمشي على الصفحة'), [], 'a plain sentence has none');
  assert.deepEqual(accentsOf(''), []);
});

test('accents: called before the word (its lead), at most two, never close together', () => {
  const s = 'عندنا مسألة حلوة اليوم، والجواب يساوي ٩';
  const [a] = accentsOf(s);
  const wordAt = estimateSeconds(s.slice(0, s.indexOf('٩')));
  assert.equal(a.name, 'nod');
  assert.ok(Math.abs(a.at - (wordAt - ACCENT_LEAD)) < 0.01, `${a.at} vs ${wordAt}`);
  const many = accentsOf('انتبهوا، لا تنسون، ممتاز، يمكن، صح، ١ ٢ ٣ ٤');
  assert.ok(many.length <= 2);
  for (let i = 1; i < many.length; i++) assert.ok(many[i].at - many[i - 1].at >= 1.1);
  assert.ok(many.every((x) => ACCENTS.includes(x.name)));
});

test('accent pose: a small wind-up the other way, then the main move, then nothing', () => {
  const wind = accentPose('nod', 0.07);
  const main = accentPose('nod', ACCENT_LEAD + 0.05);
  assert.ok(wind.headY < 0, 'up first');
  assert.ok(main.headY > 2, 'then down on the word');
  assert.equal(accentPose('nod', ACCENT_SECONDS.nod + 0.01), null);
  assert.equal(accentPose('wave', 0.1), null);
  const calm = accentPose('lift', 0.4, { energy: 1 });
  const big = accentPose('lift', 0.4, { energy: 1.4 });
  assert.ok(big.armL > calm.armL, 'livelier feeling, bigger move');
  assert.equal(accentPose('lift', 0.4, { free: false }).armL, undefined, 'the hands stay when the body is busy');
  // a shake goes both ways
  const sides = new Set();
  for (let u = 0.05; u < 0.6; u += 0.03) sides.add(Math.sign(accentPose('shake', u).headRot));
  assert.ok(sides.has(1) && sides.has(-1));
});

test('talking body: accents play on any pose; livelier feelings and a louder voice move more', () => {
  const g = createTalkGestures({ random: () => 0.99 });
  assert.equal(g.accent('wave'), false);
  assert.ok(g.accent('nod'));
  let peak = 0;
  for (let i = 0; i < 20; i++) peak = Math.max(peak, g.apply({}, 1 / 30, 0, { free: true }).headY || 0);
  assert.ok(peak > 3, `nod: ${peak}`);
  assert.ok(energyOf('excited') > energyOf('calm') && energyOf('calm') > energyOf('sad'));
  const swing = (feeling, level) => {
    const t = createTalkGestures({ random: () => 0.99 });
    let m = 0;
    for (let i = 0; i < 150; i++) m = Math.max(m, Math.abs(t.apply({}, 1 / 30, level, { free: false, feeling }).headRot || 0));
    return m;
  };
  assert.ok(swing('excited', 0.6) > swing('calm', 0.6) * 1.2, 'excited sways more');
  assert.ok(swing('sad', 0.6) < swing('calm', 0.6) * 0.8, 'sad sways less');
  assert.ok(swing('calm', 0.8) > swing('calm', 0.1), 'a louder voice sways more');
});

test('feelings: ease in from the old one, peak a little, settle', () => {
  const f = createFeel();
  f.tick(5);
  f.set({ emotion: 'happy', intensity: 2 });
  let m = f.mix();
  assert.equal(m.cur.emotion, 'happy');
  assert.equal(m.prev.emotion, 'calm');
  assert.ok(m.f < 0.05, 'no snap');
  f.tick(0.2);
  m = f.mix();
  assert.ok(m.f > 0.2 && m.f < 0.8, `half-way: ${m.f}`);
  let peak = 0;
  for (let i = 0; i < 30; i++) { f.tick(0.05, { talking: true }); peak = Math.max(peak, f.mix().gain); }
  assert.ok(peak > 1.15, `a reaction peaks: ${peak}`);
  for (let i = 0; i < 20; i++) f.tick(0.05, { talking: true });
  m = f.mix();
  assert.equal(m.prev, null);
  assert.equal(m.gain, 1);
  // the same feeling again does not fade again
  f.set({ emotion: 'happy', intensity: 3 });
  assert.equal(f.mix().prev, null);
});

test('feelings: a reaction goes back to calm after a quiet while; not while talking; states stay', () => {
  const f = createFeel();
  f.set({ emotion: 'excited', intensity: 3 });
  for (let i = 0; i < 100; i++) assert.equal(f.tick(0.1, { talking: true }), null, 'not while he talks');
  let back = null;
  for (let i = 0; i < 80 && !back; i++) back = f.tick(0.1);
  assert.deepEqual(back, { emotion: 'calm', intensity: 1 });
  assert.equal(f.current.emotion, 'calm');
  const g = createFeel();
  g.set({ emotion: 'focused', intensity: 2 });
  for (let i = 0; i < 200; i++) assert.equal(g.tick(0.1), null, 'focused is a state, not a reaction');
  assert.ok(!REACTIONS.includes('sleepy') && REACTIONS.includes('amazed'));
});

test('his face keeps the feeling while he talks (the built-in face: brows, eyes, cheeks)', () => {
  const happy = { emotion: 'happy', intensity: 2 };
  const talking = expressionWeights({ emotion: happy, talk: 0.8, t: 1 });
  const tone = emotionTone(happy);
  assert.ok(talking.happy < 0.5, 'the mouth gives way to the voice');
  assert.ok(tone.happy >= 0.79, `the eyes and cheeks still smile: ${tone.happy}`);
  assert.deepEqual(Object.keys(emotionTone(null)).sort(), ['angry', 'happy', 'relaxed', 'sad', 'surprised']);
});

test('body language follows the real voice: stretched to its length, cue and accents per sentence', () => {
  const timers = []; const cues = []; const accents = []; const played = [];
  const character = { kind: '3d', gesture: (n) => { played.push(n); return true; }, lookAtPoint: () => {} };
  let t = 0;
  const b = createBodyLanguage({ character, now: () => t, timer: (fn, ms) => timers.push([ms, fn]), random: () => 0, cue: (s) => cues.push(s), accent: (a) => accents.push(a) });
  // the mind wrote numbers as digits; the voice says them in words: the oldest waiting sentence is it
  b.sentence('[gesture:count_2] عندنا 2 خطوات.', { spoken: true });
  const chunk = 'عندنا اثنين خطوات. انتبهوا، الجواب يساوي تسعة.';
  const slow = estimateSeconds(chunk) * 1000 * 1.8;
  b.speaking(chunk, { durMs: slow });
  assert.deepEqual(played, ['count_2'], 'the tagged gesture is played though the words changed');
  assert.deepEqual(cues, ['عندنا اثنين خطوات.']);
  const second = timers.find(([, fn]) => fn.toString().includes('cue'));
  const plain = estimateSeconds(' عندنا اثنين خطوات.') * 1000;
  assert.ok(second && second[0] > plain * 1.6, `stretched to the slow voice: ${second?.[0]} vs ${plain}`);
  for (const [, fn] of timers) fn();
  assert.equal(cues.length, 2);
  assert.ok(accents.includes('lean') || accents.includes('nod'), accents.join(','));
  // «الحركة: خفيفة»: no accents
  const quiet = [];
  const b2 = createBodyLanguage({ character, now: () => 0, timer: (fn) => fn(), random: () => 0, accent: (a) => quiet.push(a), level: () => 'light' });
  b2.speaking('انتبهوا، الجواب يساوي تسعة.');
  assert.deepEqual(quiet, []);
});

test('overlay: body language starts when each piece of the voice really sounds', () => {
  const src = readFileSync(new URL('../src/renderer/overlay.js', import.meta.url), 'utf8');
  assert.ok(!/voiceOut\.onText\s*=/.test(src), 'not on onText (only speak() calls it, before the audio)');
  const win = src.slice(src.indexOf('voiceOut.onWindow ='), src.indexOf('voiceOut.onWindow =') + 500);
  assert.match(win, /bodyLanguage\.speaking\(w\.text, \{ durMs: w\.dur \}\)/);
  assert.match(src, /accent: \(name\) => talkGestures\.accent\(name\)/);
  assert.match(src, /feeling: character\.emotion\?\.emotion/);
});
