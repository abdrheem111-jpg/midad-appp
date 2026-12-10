import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE } from '../src/renderer/vendor/three-vrm.bundle.js';
import { buildKhalfounBody } from '../src/renderer/character3d.js';
import { createGestureBody } from '../src/renderer/gesture-body.js';
import { createBodyLanguage } from '../src/renderer/body-language.js';
import { GESTURE_NAMES, GESTURES } from '../src/core/gestures.js';
import { poseToRig } from '../src/core/pose3d.js';

function rig() {
  const body = buildKhalfounBody({ outline: false });
  body.root.scale.setScalar(1.2);
  const inner = createGestureBody({ bone: (n) => body.bones[n] || null, root: body.root, cane: true });
  // like character3d.render: the 2D idle pose first (arms hanging), then the gesture layer
  const rest = poseToRig({});
  const g = Object.create(inner, { apply: { value: (dt, o) => { for (const [n, r] of Object.entries(rest.bones)) body.bones[n]?.rotation.set(r.x, r.y, r.z); return inner.apply(dt, o); } } });
  return { body, g };
}
const world = (node) => { node.updateWorldMatrix(true, false); return node.getWorldPosition(new THREE.Vector3()); };

test('the built-in body has VRM finger bones on both hands', () => {
  const { body } = rig();
  for (const side of ['right', 'left']) for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) assert.ok(body.bones[`${side}${f}Proximal`], `${side}${f}`);
});

test('every gesture plays on the real 3D body without a single invalid number', () => {
  const { body, g } = rig();
  for (const name of GESTURE_NAMES) {
    assert.ok(g.play(name));
    for (let t = 0; t < GESTURES[name].dur + 0.4; t += 1 / 15) {
      g.apply(1 / 15, { talk: Math.abs(Math.sin(t * 9)), free: true });
      body.root.traverse((o) => {
        for (const v of [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.position.x, o.position.y]) assert.ok(Number.isFinite(v), `${name} ${o.name}`);
      });
    }
  }
});

test('pointing: the open right hand really goes toward the point (FK in three.js), then comes back to rest', () => {
  const { body, g } = rig();
  g.apply(1 / 30, {});
  const rest = world(body.bones.rightHand);
  const target = new THREE.Vector3(-400, 260, 40);
  assert.equal(g.pointAt(target, { hold: 1 }), 'R');
  for (let i = 0; i < 20; i += 1) g.apply(1 / 30, {});
  const hand = world(body.bones.rightHand);
  const shoulder = world(body.bones.rightUpperArm);
  const want = target.clone().sub(shoulder).normalize();
  const got = hand.clone().sub(shoulder).normalize();
  assert.ok(got.dot(want) > 0.94, `hand direction off (a little toward the class on purpose): ${got.dot(want)}`);
  assert.ok(hand.distanceTo(target) < rest.distanceTo(target) - 40);
  for (let i = 0; i < 60; i += 1) g.apply(1 / 30, {});
  assert.equal(g.pointing, null);
  assert.ok(world(body.bones.rightHand).distanceTo(rest) < 6, 'the arm did not come back');
});

test('pointing to his left side uses the cane like a stick, aimed at the point', () => {
  const { body, g } = rig();
  const target = new THREE.Vector3(500, 220, 40);
  assert.equal(g.pointAt(target), 'L');
  let r;
  for (let i = 0; i < 20; i += 1) r = g.apply(1 / 30, {});
  assert.ok(r.cane, 'no cane direction');
  const from = world(body.bones.leftHand);
  assert.ok(r.cane.dot(target.clone().sub(from).normalize()) > 0.99);
  assert.ok(r.look.active, 'he should look at what he points at');
});

test('nothing piles up frame after frame (bones pose3d does not set start from rest)', () => {
  const { body, g } = rig();
  for (let i = 0; i < 400; i += 1) g.apply(1 / 30, { free: true });
  assert.ok(Math.abs(body.bones.chest.quaternion.x) < 0.05, 'the breathing turn accumulated');
  assert.ok(Math.abs(body.bones.hips.position.x) < 2, 'the weight shift drifted');
});

test('counting curls the right fingers: three straight for count_3', () => {
  const { body, g } = rig();
  g.play('count_3');
  for (let i = 0; i < 30; i += 1) g.apply(1 / 30, {});
  const angle = (n) => 2 * Math.acos(Math.min(1, Math.abs(body.bones[n].quaternion.w)));
  const straight = ['Index', 'Middle', 'Ring'].map((f) => angle(`right${f}Proximal`));
  const bent = angle('rightLittleProximal');
  assert.ok(straight.every((a) => a < 0.4), `straight: ${straight}`);
  assert.ok(bent > 1.2, `little finger: ${bent}`);
});

test('body language: a tagged sentence waits for the voice; each sentence of a spoken piece gets its gesture on time', () => {
  const played = []; const looked = []; const timers = [];
  const character = { kind: '3d', gesture: (n) => { played.push(n); return true; }, lookAtPoint: (x, y) => looked.push([x, y]) };
  let t = 0;
  const b = createBodyLanguage({ character, now: () => t, timer: (fn, ms) => timers.push([ms, fn]), lookPoint: (id) => (id === 'board' ? { x: 10, y: 20 } : null), random: () => 0 });
  assert.equal(b.sentence('[gesture:count_2] عندنا خطوتين.', { spoken: true }), 'عندنا خطوتين.');
  assert.equal(b.sentence('[look:board] شوفوا هني.', { spoken: true }), 'شوفوا هني.');
  assert.deepEqual(played, [], 'waits for the voice');
  b.speaking('عندنا خطوتين.\nشوفوا هني.');
  assert.deepEqual(played, ['count_2']);
  assert.equal(timers.length, 1);
  assert.ok(timers[0][0] > 300, 'the second sentence comes later');
  t = 5; timers[0][1]();
  assert.deepEqual(looked, [[10, 20]]);
  assert.equal(b.pending, 0);
});

test('body language: without a voice it plays at once; the flat body skips small automatic gestures', () => {
  const played = [];
  const flat = { kind: '2d', gesture: (n) => { played.push(n); return true; }, lookAtPoint: () => {} };
  const b = createBodyLanguage({ character: flat, now: () => 0, random: () => 0 });
  b.sentence('كيف نحلها؟');
  assert.deepEqual(played, [], 'open palms is not worth a 2D animation');
  const b2 = createBodyLanguage({ character: flat, now: () => 10, random: () => 0 });
  b2.sentence('عندنا ثلاث خطوات');
  assert.deepEqual(played, ['count_3']);
});
