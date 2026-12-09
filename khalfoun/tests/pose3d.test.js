import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { poseToRig, armAngles, expressionWeights, talkVisemes, EMOTION_EXPRESSIONS, EXPRESSION_NAMES } from '../src/core/pose3d.js';
import { ANIMATIONS } from '../src/renderer/animations.js';
import { THREE } from '../src/renderer/vendor/three-vrm.bundle.js';
import { buildKhalfounBody } from '../src/renderer/character3d.js';

const finite = (obj, path = '') => {
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'object' && v) finite(v, `${path}.${k}`);
    else assert.ok(Number.isFinite(v), `${path}.${k} = ${v}`);
  }
};

test('every 2D animation becomes a valid 3D pose at every moment', () => {
  for (const [name, anim] of Object.entries(ANIMATIONS)) {
    for (const t of [0, anim.dur * 0.25, anim.dur * 0.5, anim.dur * 0.99]) {
      const rig = poseToRig(anim.pose(t, 1), { facing: -1, moving: 0.5, tilt: 4, lookX: 0.3, lookY: -0.2 });
      try { finite(rig); } catch (err) { assert.fail(`${name} @${t}: ${err.message}`); }
    }
  }
});

test('a pose with missing or broken numbers never poisons the rig (the 2D face once kept a NaN)', () => {
  finite(poseToRig({ armL: NaN, x: undefined, sy: Infinity, rot: 'x' }, { facing: undefined, moving: NaN }));
  finite(poseToRig(undefined));
});

test('arms: 0 hangs a little away from the dishdasha, 90 straight out, 180 up; the two sides mirror', () => {
  const deg = (r) => Math.round(r / (Math.PI / 180));
  assert.equal(deg(armAngles(0, 1).upper.z), 78);
  assert.equal(deg(armAngles(90, 1).upper.z), 0);
  assert.equal(deg(armAngles(180, 1).upper.z), -90);
  assert.equal(armAngles(45, -1).upper.z, -armAngles(45, 1).upper.z);
  assert.equal(armAngles(-116, -1).lower.y, -armAngles(-116, 1).lower.y);
  // across the body changes smoothly (no jump between the fitted points)
  let prev = armAngles(0, 1);
  for (let a = -1; a >= -175; a -= 1) {
    const cur = armAngles(a, 1);
    assert.ok(Math.abs(cur.upper.x - prev.upper.x) < 0.06 && Math.abs(cur.lower.y - prev.lower.y) < 0.06, `jump at ${a}`);
    prev = cur;
  }
});

test('the built-in 3D body puts his hands where the 2D animation means', () => {
  const body = buildKhalfounBody({ outline: false });
  const hand = (pose) => {
    const rig = poseToRig(pose, {});
    for (const [n, r] of Object.entries(rig.bones)) body.bones[n]?.rotation.set(r.x, r.y, r.z);
    body.root.updateMatrixWorld(true);
    return body.bones.rightHand.getWorldPosition(new THREE.Vector3());
  };
  const rest = hand({});
  assert.ok(rest.x < -28 && rest.y < 70, `resting hand should hang outside the robe: ${rest.toArray()}`);
  const wave = hand(ANIMATIONS.wave.pose(0.1, 1));
  assert.ok(wave.y > 115, `waving hand should be up: ${wave.toArray()}`);
  const think = hand(ANIMATIONS.think.pose(0.5, 1));
  assert.ok(think.y > 115 && think.y < 135 && think.z > 30 && Math.abs(think.x) < 15, `thinking hand should be at the chin: ${think.toArray()}`);
  const shush = hand(ANIMATIONS.shush.pose(0.5, 1));
  assert.ok(shush.y > 125 && shush.z > 30, `shush finger should be at the mouth: ${shush.toArray()}`);
});

test('expressions stay between 0 and 1 for every emotion, mouth shape and eye mode', () => {
  for (const emotion of Object.keys(EMOTION_EXPRESSIONS)) {
    for (const mouth of ['smile', 'laugh', 'bigO', 'pout', 'teeth', 'unknown']) {
      for (const eyeMode of [null, 'arc', 'x', 'stars', 'spiral']) {
        for (const talk of [0, 0.5, 1]) {
          const w = expressionWeights({ emotion: { emotion, intensity: 3 }, talk, blink: 0.5, pose: { mouth, eyeMode }, t: 1.3 });
          assert.deepEqual(Object.keys(w), EXPRESSION_NAMES);
          for (const [n, v] of Object.entries(w)) assert.ok(v >= 0 && v <= 1, `${emotion}/${mouth}/${eyeMode}/${talk}: ${n}=${v}`);
        }
      }
    }
  }
  const unknown = expressionWeights({ emotion: { emotion: 'nope' } });
  assert.equal(unknown.relaxed, expressionWeights({ emotion: { emotion: 'calm' } }).relaxed);
});

test('lip sync: silence closes the mouth, his voice opens it and the shape keeps changing', () => {
  assert.deepEqual(talkVisemes(0, 3), { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 });
  const shapes = new Set();
  for (let t = 0; t < 1; t += 0.05) {
    const v = talkVisemes(0.8, t);
    assert.ok(v.aa > 0.15, 'the jaw opens while he speaks');
    shapes.add(v.oh > v.ih ? 'round' : 'wide');
  }
  assert.equal(shapes.size, 2, 'round and wide shapes both appear');
  const talking = expressionWeights({ emotion: { emotion: 'happy', intensity: 3 }, talk: 0.9, t: 0.2 });
  const silent = expressionWeights({ emotion: { emotion: 'happy', intensity: 3 }, talk: 0, t: 0.2 });
  assert.ok(talking.aa > 0.2 && silent.aa === 0);
  assert.ok(talking.happy < silent.happy, 'the voice owns the mouth while he talks');
  const vis = expressionWeights({ emotion: { emotion: 'calm' }, viseme: { ou: 0.9 } });
  assert.equal(vis.ou, 0.9);
});

test('the 3D files load the bundled three.js, and the bundle is up to date with package.json', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const bundle = readFileSync(new URL('../src/renderer/vendor/three-vrm.bundle.js', import.meta.url), 'utf8');
  const vrmVersion = pkg.devDependencies['@pixiv/three-vrm'].replace(/^[^\d]*/, '');
  assert.ok(bundle.includes(`@pixiv/three-vrm v${vrmVersion}`), 'run npm run build:3d after changing three-vrm');
  assert.equal(THREE.REVISION, pkg.devDependencies.three.replace(/^[^\d]*0\.(\d+).*/, '$1'));
  for (const f of ['character3d.js', 'avatar.js']) {
    const src = readFileSync(new URL(`../src/renderer/${f}`, import.meta.url), 'utf8');
    assert.ok(!/from 'three'|from '@pixiv/.test(src), `${f} must import the bundle, not bare packages (the page has no import map)`);
  }
});

test('3D only on a real graphics chip: software WebGL keeps him 2D (it would eat the processor)', async () => {
  const { SOFTWARE_GL } = await import('../src/renderer/character3d.js');
  for (const name of ['Google SwiftShader', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', 'llvmpipe (LLVM 15.0.7, 256 bits)']) assert.ok(SOFTWARE_GL.test(name), name);
  for (const name of ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)']) assert.ok(!SOFTWARE_GL.test(name), name);
});
