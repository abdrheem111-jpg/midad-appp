import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeTracks, encodeVrma, decodeGlb } from '../src/core/vrma.js';
import { GESTURE_NAMES } from '../src/core/gestures.js';

test('every gesture bakes into unit-quaternion tracks for a normalized VRM humanoid', () => {
  for (const name of GESTURE_NAMES) {
    const t = bakeTracks(name, { fps: 15 });
    assert.ok(t.times.length >= 2);
    for (let i = 1; i < t.times.length; i += 1) assert.ok(t.times[i] > t.times[i - 1]);
    for (const [bone, qs] of Object.entries(t.rotations)) {
      assert.equal(qs.length, t.times.length, bone);
      for (const q of qs) assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-6, `${name} ${bone}`);
    }
    assert.ok(t.rotations.rightIndexIntermediate && t.rotations.leftThumbMetacarpal);
  }
});

test('a .vrma file is a valid GLB with the VRMC_vrm_animation extension, one channel per bone and expression', () => {
  const t = bakeTracks('count_3');
  const bytes = encodeVrma(t);
  assert.equal(bytes.length % 4, 0);
  const { json, bin } = decodeGlb(bytes);
  const ext = json.extensions.VRMC_vrm_animation;
  assert.equal(ext.specVersion, '1.0');
  for (const b of ['hips', 'head', 'rightUpperArm', 'rightIndexProximal']) assert.ok(Number.isInteger(ext.humanoid.humanBones[b].node), b);
  assert.ok(ext.expressions.preset.happy);
  const anim = json.animations[0];
  assert.equal(anim.channels.length, Object.keys(t.rotations).length + Object.keys(t.expressions).length);
  for (const a of json.accessors) {
    const view = json.bufferViews[a.bufferView];
    assert.equal(view.byteLength, a.count * { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type] * 4);
    assert.ok(view.byteOffset + view.byteLength <= bin.length);
  }
  // the times read back from the binary
  const v0 = json.bufferViews[json.accessors[0].bufferView];
  const times = new Float32Array(bin.slice(v0.byteOffset, v0.byteOffset + v0.byteLength).buffer);
  assert.ok(Math.abs(times[times.length - 1] - t.duration) < 1e-5);
});

test('baking an unknown gesture is refused', () => {
  assert.throws(() => bakeTracks('rude_finger'));
});
