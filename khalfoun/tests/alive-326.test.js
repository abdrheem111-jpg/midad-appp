// 3.26 «حي»: blinks, darts and breath that follow his feeling; written actions and emojis that his
// body plays (never read aloud); a listener's nods; and the «الحركة» setting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { profileFor, nextBlink, blinkLid, nextDart, breath, canChangeFace, motionScale, MOTION_LEVELS } from '../src/core/idle-profile.js';
import { extractActs, actionOf, EMOJI_ACTS } from '../src/core/acts.js';
import { createBackchannel } from '../src/core/listen-backchannel.js';
import { frameInterval } from '../src/renderer/frame-rate.js';
import { createBodyLanguage } from '../src/renderer/body-language.js';
import { isGesture } from '../src/core/gestures.js';
import { FEELINGS } from '../src/core/claude-persona.js';
import { ANIMATIONS } from '../src/renderer/animations.js';
import { Brain } from '../src/core/brain.js';
import { defaultMemory } from '../src/core/memory.js';
import { gesturePrompt } from '../src/core/gesture-cues.js';

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('blinks: more while talking, fewer while concentrating, skewed gaps within 0.6–9 s, some doubles', () => {
  assert.ok(profileFor('calm', { talking: true }).blinkPerMin > profileFor('calm').blinkPerMin);
  assert.ok(profileFor('focused').blinkPerMin < profileFor('calm').blinkPerMin);
  const p = profileFor('calm');
  const gaps = [];
  let doubles = 0;
  let a = 12345;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 2000; i++) { const b = nextBlink(p, rnd); gaps.push(b.in); if (b.double) doubles++; }
  assert.ok(gaps.every((g) => g >= 0.6 && g <= 9));
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  assert.ok(mean > 2.4 && mean < 4.6, `about 17 a minute: ${mean.toFixed(2)} s`);
  assert.ok(new Set(gaps.map((g) => g.toFixed(1))).size > 15, 'never a metronome');
  assert.ok(doubles > 250 && doubles < 550, `about one in five is double: ${doubles}`);
});

test('a blink closes fast, opens slower; a double closes twice; then it is over', () => {
  assert.equal(blinkLid(0), 0);
  assert.ok(Math.abs(blinkLid(0.06) - 1) < 1e-9);
  assert.ok(blinkLid(0.11) > 0 && blinkLid(0.11) < 1);
  assert.equal(blinkLid(0.2), -1);
  assert.equal(blinkLid(0.2, true), 0, 'the short gap');
  assert.ok(Math.abs(blinkLid(0.28, true) - 1) < 1e-9, 'shut again');
  assert.equal(blinkLid(0.4, true), -1);
  assert.equal(canChangeFace(0.9), false);
  assert.equal(canChangeFace(0), true);
});

test('eyes: listening keeps them near the speaker; the motion level scales everything', () => {
  const free = profileFor('curious');
  const listen = profileFor('curious', { listening: true });
  assert.ok(listen.dartSize < free.dartSize && listen.dartEvery > free.dartEvery);
  const d = nextDart(listen, seq([0.9, 0.9, 0.1, 0.5]), { listening: true });
  assert.ok(Math.abs(d.x) < 0.1, 'hopped back near the centre');
  assert.ok(d.in > 0);
  assert.deepEqual(MOTION_LEVELS, ['light', 'normal', 'lively']);
  assert.ok(motionScale('light') < motionScale('normal') && motionScale('normal') < motionScale('lively'));
  assert.equal(motionScale('nonsense'), 1);
  assert.ok(profileFor('calm', { level: 'light' }).fidget < profileFor('calm', { level: 'lively' }).fidget);
  assert.ok(profileFor('excited').breathSec < profileFor('sad').breathSec, 'quicker breaths when excited');
  for (let t = 0; t < 10; t += 0.37) assert.ok(Math.abs(breath(t, profileFor('calm'))) <= 0.5 + 1e-9);
});

test('written actions and feelings play on his body and are never read aloud; maths in brackets stays', () => {
  const a = extractActs('هلا والله *يحك راسه* شو قصدك؟');
  assert.equal(a.text, 'هلا والله شو قصدك؟');
  assert.deepEqual(a.moves, ['scratch']);
  const b = extractActs('[laughing] صدق! حلوة');
  assert.deepEqual(b.feelings, ['laughing']);
  assert.equal(b.text, 'صدق! حلوة');
  assert.equal(extractActs('حلينا (س + ٣) = ٥ (مثلاً)').text, 'حلينا (س + ٣) = ٥ (مثلاً)', 'not an action: kept');
  assert.equal(extractActs('(يضحك) هههه').moves[0], 'laugh');
  assert.equal(extractActs('[weird] كلام').text, 'كلام', 'an unknown tag is never spoken');
  const p = extractActs('تمام [pause:0.8] نكمل');
  assert.equal(p.text, 'تمام، نكمل');
  assert.equal(p.pauses, 1);
  const t = extractActs('[gesture:point] شوفوا هني [happy]');
  assert.deepEqual(t.gestures, ['point']);
  assert.deepEqual(t.feelings, ['happy']);
  assert.equal(actionOf('يقول كلام طويل جداً عن الدرس اليوم'), null, 'a long bracket is text');
  // every move named is one the animator plays, every gesture and feeling exists
  for (const s of ['*يضحك*', '*يفكر*', '*يحك راسه*', '*يصفق*', '*يرقص*', '*ينط*', '*يلوح*', '*يهز راسه*', '*يتنهد*', '*يتثاوب*', '*يستحي*', '*يتفاجأ*', '*يغمز*', '*يكتب*', '*يشرب*']) {
    const m = extractActs(s).moves[0];
    if (m) assert.ok(ANIMATIONS[m], `${s} → ${m}`);
  }
  for (const [e, [g, f]] of Object.entries(EMOJI_ACTS)) {
    if (g) assert.ok(isGesture(g), `${e} → ${g}`);
    if (f) assert.ok(FEELINGS.includes(f), `${e} → ${f}`);
  }
});

test('emojis: a gesture and a feeling; the emoji stays in the bubble', () => {
  const e = extractActs('👍 تمام 🎉');
  assert.ok(e.gestures.includes('nod') && e.gestures.includes('celebrate'));
  assert.deepEqual(e.feelings, ['happy', 'excited']);
  assert.match(e.text, /👍/);
});

test('the body layer plays a sentence feeling and its written move when the voice reaches it', () => {
  const felt = []; const moved = []; const gestures = []; const timers = [];
  const character = { kind: '3d', gesture: (n) => { gestures.push(n); return true }, lookAtPoint() {} };
  const b = createBodyLanguage({ character, now: () => 0, timer: (fn, ms) => timers.push([ms, fn]), feel: (f) => felt.push(f), play: (m) => { moved.push(m); return true; }, random: () => 0 });
  assert.equal(b.sentence('*يحك راسه* خلني أفكر.', { spoken: true }), 'خلني أفكر.');
  assert.deepEqual(moved, [], 'waits for the voice');
  b.speaking('خلني أفكر.');
  assert.deepEqual(moved, ['scratch']);
  assert.deepEqual(felt, ['thinking']);
  assert.deepEqual(gestures, [], 'the move is the body language for that sentence');
  // an action alone (nothing to say) plays at once
  b.sentence('*يصفق*', { spoken: true });
  assert.deepEqual(moved, ['scratch', 'clap']);
});

test('«الحركة: خفيفة»: only gestures Claude asked for; the default keeps the chosen ones', () => {
  const run = (level) => {
    const played = [];
    const character = { kind: '3d', gesture: (n) => { played.push(n); return true; }, lookAtPoint() {} };
    const b = createBodyLanguage({ character, now: () => 0, level: () => level, random: () => 0 });
    b.sentence('عندنا ثلاث خطوات.');
    b.sentence('[gesture:welcome] هلا يا شباب.');
    return played;
  };
  assert.deepEqual(run('light'), ['welcome']);
  assert.ok(run('normal').length === 2);
});

test('a listener: leans in as she starts, nods in short pauses, not too often, never on the final silence', () => {
  const bc = createBackchannel({ random: () => 0.9 });
  const cues = [];
  let t = 0;
  const feed = (prob, sec) => { for (const end = t + sec; t < end; t += 0.032) { const c = bc.frame(prob, t); if (c) cues.push([c, Math.round(t * 10) / 10]); } };
  feed(0.9, 2); // she talks for two seconds
  feed(0.1, 0.5); // a breath
  feed(0.9, 1.5);
  feed(0.1, 0.5); // too soon after the first nod
  feed(0.9, 2.5);
  feed(0.1, 0.5);
  feed(0.1, 2); // she finished: no nod at the end
  assert.equal(cues[0][0], 'lean');
  const nods = cues.filter((c) => c[0] === 'nod');
  assert.equal(nods.length, 2, JSON.stringify(cues));
  assert.ok(nods[1][1] - nods[0][1] >= 3.6);
  const quiet = createBackchannel({ level: 'light', random: () => 0.9 });
  let q = 0; let n = 0;
  for (let k = 0; k < 6; k++) {
    for (const end = q + 2; q < end; q += 0.032) if (quiet.frame(0.9, q)) n += 0;
    for (const end = q + 0.5; q < end; q += 0.032) if (quiet.frame(0.1, q) === 'nod') n++;
  }
  assert.equal(n, 1, 'light: one nod a turn');
});

test('the motion setting is kept, the light level draws less at rest, and Claude is told about actions', () => {
  const brain = new Brain({ memoryData: defaultMemory(0), clock: () => 0 });
  brain.updateSettings({ motion: 'light' });
  assert.equal(brain.memory.data.motion, 'light');
  brain.updateSettings({ motion: 'wild' });
  assert.equal(brain.memory.data.motion, 'light', 'an unknown value is ignored');
  const rest = { asleep: false, mode: 'idle', playing: false, talking: false, busy: false };
  assert.equal(frameInterval(rest), 33);
  assert.equal(frameInterval({ ...rest, light: true }), 50);
  assert.equal(frameInterval({ ...rest, talking: true, light: true }), 0, 'always smooth while he talks');
  assert.match(gesturePrompt(), /\*يحك راسه\*/);
});
