import test from 'node:test';
import assert from 'node:assert/strict';
import { GESTURES, GESTURE_NAMES, HAND_SHAPES, FALLBACK_2D, sampleGesture, GesturePlayer, isGesture, blendSamples } from '../src/core/gestures.js';
import { extractBodyTags, gestureFor, countIn, createGestureChooser, LOOK_TARGETS, openTagAt, gesturePrompt } from '../src/core/gesture-cues.js';
import { ANIMATIONS } from '../src/renderer/animations.js';
import { solveArm } from '../src/core/arm-ik.js';

const finiteDeep = (o, p = '') => {
  if (o === null || typeof o === 'string') return;
  if (typeof o === 'number') { assert.ok(Number.isFinite(o), `${p} = ${o}`); return; }
  for (const [k, v] of Object.entries(o)) finiteDeep(v, `${p}.${k}`);
};

test('the library has every gesture the research asked for, and each falls back to a real 2D animation', () => {
  for (const n of ['present', 'point', 'this_big', 'count_1', 'count_3', 'count_5', 'think', 'welcome', 'wait', 'nod', 'shake', 'listen', 'celebrate', 'shrug', 'sweep', 'write_air', 'open_palms', 'contrast']) {
    assert.ok(isGesture(n), `missing ${n}`);
  }
  for (const n of GESTURE_NAMES) assert.ok(ANIMATIONS[FALLBACK_2D[n]], `${n} falls back to unknown 2D animation ${FALLBACK_2D[n]}`);
  assert.equal(isGesture('toString'), false);
  assert.equal(isGesture('fly'), false);
});

test('every clip samples to finite values at every moment, starts and ends at rest', () => {
  for (const n of GESTURE_NAMES) {
    const d = GESTURES[n].dur;
    for (let t = 0; t <= d + 0.01; t += d / 23) finiteDeep(sampleGesture(n, t), `${n}@${t.toFixed(2)}`);
    for (const t of [0, d]) {
      const s = sampleGesture(n, t);
      for (const side of ['R', 'L']) if (s[side]) assert.ok(s[side].w < 1e-6, `${n} ${side} not at rest at ${t}`);
      assert.ok(Math.max(...s.head.map(Math.abs), ...s.spine.map(Math.abs)) < 0.12, `${n} body not near rest at ${t}`);
    }
  }
});

test('clips stay calm: short, and every hand goal is reachable by a normal arm', () => {
  for (const n of GESTURE_NAMES) {
    const c = GESTURES[n];
    assert.ok(c.dur >= 0.8 && c.dur <= 3, `${n} lasts ${c.dur}s`);
    for (let t = 0; t <= c.dur; t += 0.1) {
      const s = sampleGesture(n, t);
      for (const a of [s.R, s.L]) {
        if (!a || a.w < 0.5) continue;
        const r = Math.hypot(...a.at);
        assert.ok(r <= 1.05 && r >= 0.3, `${n}@${t.toFixed(1)}: hand at ${r.toFixed(2)} arm lengths`);
        const sol = solveArm({ target: a.at.map((v) => v * 51), upper: 27, lower: 24, side: 1 });
        assert.ok(sol.reach > 0.95, `${n} reach ${sol.reach}`);
      }
    }
  }
});

test('Gulf etiquette: no clip ever aims a lone index finger forward; counting points the fingers up', () => {
  const lone = (c) => c[1] < 0.3 && c[2] > 0.7 && c[3] > 0.7 && c[4] > 0.7;
  for (const n of GESTURE_NAMES) {
    for (let t = 0; t <= GESTURES[n].dur; t += 0.1) {
      const s = sampleGesture(n, t);
      for (const a of [s.R, s.L]) {
        if (!a || a.w < 0.5 || !lone(a.curls)) continue;
        // a single raised finger is only allowed with the palm to the class and the hand raised
        assert.ok(n === 'count_1', `${n} shows a lone index finger`);
        assert.ok(a.palm[2] > 0.8 && a.flex < -0.3, 'count_1 must face the class with the fingers up');
      }
    }
  }
  assert.equal(HAND_SHAPES.count_1[1], 0);
});

test('counting shows the right number of straight fingers', () => {
  for (let n = 1; n <= 5; n += 1) {
    const straight = HAND_SHAPES[`count_${n}`].slice(1, 5).filter((c) => c < 0.2).length + (HAND_SHAPES[`count_${n}`][0] < 0.2 ? 1 : 0);
    assert.equal(straight, n, `count_${n}`);
  }
});

test('the player crossfades: a new gesture blends in over the old, the old fades out, nothing jumps', () => {
  const p = new GesturePlayer({ fadeSec: 0.25 });
  assert.equal(p.sample(), null);
  assert.equal(p.play('nope'), false);
  p.play('present');
  for (let i = 0; i < 20; i += 1) p.update(1 / 30);
  const before = p.sample();
  p.play('this_big');
  p.update(1 / 30);
  const mid = p.sample();
  assert.ok(Math.abs(mid.R.at[0] - before.R.at[0]) < 0.2, 'the right hand jumped at the switch');
  assert.ok(mid.L.w < 0.3, 'the left hand should still be coming in');
  for (let i = 0; i < 10; i += 1) p.update(1 / 30);
  assert.equal(p.prev, null);
  for (let i = 0; i < 90; i += 1) p.update(1 / 30);
  assert.equal(p.playing, null);
  assert.equal(p.sample(), null);
});

test('blendSamples keeps the weights between the two and handles nulls', () => {
  const a = sampleGesture('present', 1); const b = sampleGesture('shrug', 1);
  const m = blendSamples(a, b, 0.5);
  finiteDeep(m);
  assert.ok(m.R.w > 0.9);
  assert.ok(blendSamples(null, b, 0.5).R.w < b.R.w);
});

test('Claude\'s body tags are taken out of the text and checked against the fixed lists', () => {
  const r = extractBodyTags('[gesture:count_3] عندنا [look:board] ثلاث [gesture:fly] [look:moon] خطوات.');
  assert.equal(r.text, 'عندنا ثلاث خطوات.');
  assert.deepEqual(r.gestures, ['count_3']);
  assert.deepEqual(r.looks, ['board']);
  assert.equal(extractBodyTags('[GESTURE: Welcome] هلا').gestures[0], 'welcome');
  assert.equal(extractBodyTags('بدون شي').text, 'بدون شي');
  assert.ok(LOOK_TARGETS.includes('class'));
  assert.ok(openTagAt('عندنا [gest') > 0);
  assert.equal(openTagAt('عندنا خطوات.'), -1);
  assert.match(gesturePrompt(), /count_3/);
});

test('the words choose a meaningful gesture (real sentences Khalfoun says)', () => {
  const cases = {
    'أولاً نجمع الحدود المتشابهة': 'count_1', 'ثانياً نقسم على ٢': 'count_2', 'عندنا ثلاث خطوات بس': 'count_3', 'فيه ٤ طرق للحل': 'count_4',
    'هلا والله بالشباب!': 'welcome', 'لحظة، خلني أشوف': 'wait', 'كيف نحل هذي؟': 'open_palms', 'الرقم كبير وايد': 'this_big',
    'أحسنت يا مريم!': 'celebrate', 'لكن انتبهوا للإشارة': 'contrast', 'ما أدري والله': 'shrug', 'خلني أفكر شوي': 'think',
    'شوفوا يا شباب': 'sweep', 'هذا هو الجواب': 'present',
  };
  for (const [s, want] of Object.entries(cases)) assert.equal(gestureFor(s), want, s);
  assert.equal(gestureFor('الساعة عشر'), null);
  assert.equal(countIn('عندنا ٧ خطوات'), 0, 'more than five fingers is not counted');
});

test('automatic gestures keep a gap (calm body); tags always play', () => {
  const ch = createGestureChooser({ random: () => 0 });
  assert.equal(ch.choose('كيف نحلها؟', { now: 0 }).name, 'open_palms');
  assert.equal(ch.choose('ليش كذا؟', { now: 1 }), null, 'too soon');
  assert.equal(ch.choose('بدون شي', { now: 1.2, tags: ['nod'] }).name, 'nod');
  assert.equal(ch.choose('عندنا ثلاث خطوات', { now: 3 }).name, 'count_3', 'strong gestures need only half the gap');
  assert.equal(ch.choose('الساعة عشر', { now: 20 }), null);
  const shy = createGestureChooser({ random: () => 0.99 });
  assert.equal(shy.choose('كيف؟', { now: 0 }), null, 'chance keeps some sentences still');
});
