import test from 'node:test';
import assert from 'node:assert/strict';
import { createTalkGestures, cueOf } from '../src/core/talk-gestures.js';
import { ANIMATIONS } from '../src/renderer/animations.js';

const seeded = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
// a voice: syllables ~4 per second, loud then dipping
const voice = (t) => Math.max(0, Math.sin(t * Math.PI * 4)) * 0.8;

test('silence leaves his pose exactly as the animation made it', () => {
  const g = createTalkGestures({ random: seeded() });
  const pose = ANIMATIONS.idle.pose(0.4, 1);
  for (let i = 0; i < 60; i += 1) assert.deepEqual(g.apply(pose, 1 / 30, 0), pose);
});

test('his voice makes hand beats and a sway, and it settles back after he stops', () => {
  const g = createTalkGestures({ random: seeded() });
  let maxArm = 0;
  let t = 0;
  for (; t < 3; t += 1 / 30) {
    const p = g.apply({}, 1 / 30, voice(t));
    maxArm = Math.max(maxArm, p.armL || 0, p.armR || 0);
    for (const v of Object.values(p)) assert.ok(Number.isFinite(v));
  }
  assert.ok(maxArm > 12 && maxArm < 80, `beats should be visible but small: ${maxArm}`);
  let last;
  for (let i = 0; i < 45; i += 1) last = g.apply({ armL: 5 }, 1 / 30, 0);
  assert.deepEqual(last, { armL: 5 });
});

test('while another animation owns the body only a light sway is added (no hand beats)', () => {
  const g = createTalkGestures({ random: seeded() });
  const wave = ANIMATIONS.wave.pose(0.3, 1);
  for (let t = 0; t < 2; t += 1 / 30) {
    const p = g.apply(wave, 1 / 30, voice(t), { free: false });
    assert.equal(p.armL, wave.armL);
    assert.equal(p.armR, wave.armR);
  }
});

test('a sentence picks its cue: question, explaining a list, excitement', () => {
  assert.equal(cueOf('وش رايك نبدأ؟'), 'question');
  assert.equal(cueOf('كيف حالك يا أستاذ'), 'question');
  assert.equal(cueOf('أولاً نجمع، ثانياً نقسم'), 'explain');
  assert.equal(cueOf('أحسنت يا أحمد!'), 'excited');
  assert.equal(cueOf('تمام'), null);
  assert.equal(cueOf(''), null);
  const g = createTalkGestures({ random: seeded() });
  assert.equal(g.cue('ليش ما جربت؟'), 'question');
  let up = 0;
  for (let t = 0; t < 1.2; t += 1 / 30) { const p = g.apply({}, 1 / 30, 0.3); up = Math.max(up, Math.min(p.armL || 0, p.armR || 0)); }
  assert.ok(up > 25, `both palms come up for a question: ${up}`);
});

test('a broken time step or level never makes NaN', () => {
  const g = createTalkGestures({ random: seeded() });
  for (const [dt, level] of [[NaN, 0.5], [-1, 0.9], [1 / 30, NaN], [Infinity, 'x']]) {
    for (const v of Object.values(g.apply({ armL: 3 }, dt, level))) assert.ok(Number.isFinite(v));
  }
});
