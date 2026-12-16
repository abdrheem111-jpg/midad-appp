// Khalfoun 5.0 «آلاف الحركات»: motion capture files (BVH, VRMA) retargeted to the VRM body.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBvh, bvhSource, retarget, sampleWorld, localsOf, qRot, qAxis, qMul, qInv, vrmBoneOf,
  motionTags, parseMotionIndex, searchMotions, motionId, vrmaSource,
} from '../src/core/mocap.js';

const close = (a, b, eps = 0.05) => a.every((v, i) => Math.abs(v - b[i]) < eps);

/** A small T-pose skeleton facing +Z (left hand toward +X), CMU-style names; `frames` rows of channel values. */
function bvh(frames, { leftZ = 1 } = {}) {
  const arm = (side, s) => `JOINT ${side}Shoulder { OFFSET ${s * 2} 0 0 CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT ${side}Arm { OFFSET ${s * 3} 0 0 CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT ${side}ForeArm { OFFSET ${s * 5} 0 0 CHANNELS 3 Zrotation Xrotation Yrotation
          JOINT ${side}Hand { OFFSET ${s * 4} 0 0 CHANNELS 3 Zrotation Xrotation Yrotation End Site { OFFSET ${s * 2} 0 0 } } } } }`;
  const leg = (side, s) => `JOINT ${side}UpLeg { OFFSET ${s * 2} 0 0 CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT ${side}Leg { OFFSET 0 -8 0 CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT ${side}Foot { OFFSET 0 -8 0 CHANNELS 3 Zrotation Xrotation Yrotation End Site { OFFSET 0 -1 2 } } } }`;
  const text = `HIERARCHY
ROOT Hips { OFFSET 0 0 0 CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT Spine { OFFSET 0 4 0 CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT Spine1 { OFFSET 0 4 0 CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT Neck { OFFSET 0 4 0 CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT Head { OFFSET 0 2 0 CHANNELS 3 Zrotation Xrotation Yrotation End Site { OFFSET 0 3 0 } } }
      ${arm('Left', leftZ)}
      ${arm('Right', -leftZ)} } }
  ${leg('Left', leftZ)}
  ${leg('Right', -leftZ)} }
MOTION
Frames: ${frames.length}
Frame Time: 0.0333333
${frames.map((r) => r.join(' ')).join('\n')}
`;
  return text;
}
const CH = 6 + 3 * 4 + 3 * 4 * 2 + 3 * 3 * 2; // root + spine..head + two arms + two legs
const zero = () => new Array(CH).fill(0);
// channel index of a joint's Zrotation, in file order
const ORDER = ['Hips', 'Spine', 'Spine1', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
const zAt = (name) => (name === 'Hips' ? 3 : 6 + (ORDER.indexOf(name) - 1) * 3);

test('BVH: joints, channels and frames are read; End Sites are not joints', () => {
  const b = parseBvh(bvh([zero(), zero()]));
  assert.equal(b.joints.length, ORDER.length);
  assert.deepEqual(b.joints.map((j) => j.name), ORDER);
  assert.equal(b.frames.length, 2);
  assert.equal(b.frames[0].length, CH);
  assert.ok(Math.abs(b.frameTime - 1 / 30) < 1e-3);
  assert.throws(() => parseBvh('hello'), /not_bvh/);
});

test('joint names from CMU, Mixamo and Unreal-style files map to VRM bones', () => {
  assert.equal(vrmBoneOf('LeftArm'), 'leftUpperArm');
  assert.equal(vrmBoneOf('mixamorig:RightForeArm'), 'rightLowerArm');
  assert.equal(vrmBoneOf('upperarm_l'), 'leftUpperArm');
  assert.equal(vrmBoneOf('RightUpLeg'), 'rightUpperLeg');
  assert.equal(vrmBoneOf('Spine1'), 'chest');
  assert.equal(vrmBoneOf('LeftFingerBase'), null);
});

test('a rest pose stays a T-pose; an arm lowered in the file is lowered on Khalfoun', () => {
  const down = zero(); down[zAt('LeftArm')] = -90; // +X arm turned about Z to point down
  const clip = retarget(bvhSource(parseBvh(bvh([zero(), zero(), down, down]))));
  assert.ok(clip && clip.bones.includes('leftUpperArm'));
  const rest = sampleWorld(clip, 'leftUpperArm', 0);
  assert.ok(close(qRot(rest, [1, 0, 0]), [1, 0, 0]), 'rest arm along +X');
  const last = sampleWorld(clip, 'leftUpperArm', 99);
  assert.ok(close(qRot(last, [1, 0, 0]), [0, -1, 0]), 'lowered arm points down');
  // the forearm follows (its world rotation carries the parent's turn)
  assert.ok(close(qRot(sampleWorld(clip, 'leftLowerArm', 99), [1, 0, 0]), [0, -1, 0]));
  // the other arm did not move
  assert.ok(close(qRot(sampleWorld(clip, 'rightUpperArm', 99), [-1, 0, 0]), [-1, 0, 0]));
});

test('a file facing the other way (left hand toward −X) still drives the left arm', () => {
  const down = zero(); down[zAt('LeftArm')] = 90; // its left arm is along −X; +90° about Z points it down
  const clip = retarget(bvhSource(parseBvh(bvh([zero(), down, down], { leftZ: -1 }))));
  const last = sampleWorld(clip, 'leftUpperArm', 99);
  assert.ok(close(qRot(last, [1, 0, 0]), [0, -1, 0]));
  const hips = sampleWorld(clip, 'hips', 0);
  assert.ok(close(qRot(hips, [0, 0, 1]), [0, 0, 1]), 'the clip starts facing the class');
});

test('the CMU T-pose first frame is dropped and the frame rate is reduced', () => {
  const a = zero(); a[zAt('LeftArm')] = -30;
  const rows = [zero(), ...Array.from({ length: 120 }, () => a)];
  const text = bvh(rows).replace('Frame Time: 0.0333333', 'Frame Time: 0.0083333'); // 120 fps
  const clip = retarget(bvhSource(parseBvh(text)), { fps: 30 });
  assert.ok(Math.abs(clip.fps - 30) < 1);
  assert.equal(clip.frames, 30);
  assert.ok(!close(qRot(sampleWorld(clip, 'leftUpperArm', 0), [1, 0, 0]), [1, 0, 0]), 'first kept frame is the motion, not the T-pose');
});

test('world rotations become local ones against the bones the model really has', () => {
  const w = { hips: qAxis([0, 1, 0], 0.5), spine: qAxis([0, 1, 0], 0.5), leftUpperArm: qMul(qAxis([0, 1, 0], 0.5), qAxis([0, 0, 1], -1)) };
  const all = localsOf(w);
  assert.ok(close(all.spine, [0, 0, 0, 1]));
  // the model has no shoulder, chest or upper chest: the arm is local to the nearest bone it has (spine)
  const has = (b) => b !== 'leftShoulder';
  const loc = localsOf(w, has);
  assert.ok(close(qMul(qInv(w.spine), w.leftUpperArm), loc.leftUpperArm));
});

test('tags turn English file names and CMU descriptions into Arabic search words', () => {
  const tags = motionTags('02_01', 'walk');
  assert.ok(tags.includes('يمشي'));
  const idx = parseMotionIndex('02_01\twalk\n05_03   dance - expressive arms\nrubbish');
  assert.equal(idx.get('05_03'), 'dance - expressive arms');
  assert.equal(idx.size, 2);
  const index = [
    { id: 'a', tags: motionTags('02_01', 'walk'), seconds: 4 },
    { id: 'b', tags: motionTags('05_03', 'dance - expressive arms'), seconds: 9 },
    { id: 'c', tags: motionTags('wave_hello'), seconds: 2 },
  ];
  assert.equal(searchMotions(index, 'خلّه يرقص')[0]?.id ?? searchMotions(index, 'يرقص')[0].id, 'b');
  assert.equal(searchMotions(index, 'يلوح')[0].id, 'c');
  assert.equal(searchMotions(index, 'walk')[0].id, 'a');
  assert.equal(searchMotions(index, 'طيران').length, 0);
  assert.equal(motionId('C:\\mocap\\05_03 dance.bvh'), '05_03_dance');
});

test('a file that is not VRMA is refused', () => {
  assert.throws(() => vrmaSource(new Uint8Array(30)), /not_glb/);
});

test('the library imports a folder once, finds clips by Arabic words and the brain tool plays them', async () => {
  const { mkdtemp, mkdir, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { createMotionLibrary } = await import('../src/main/motions.js');
  const { khalfounTools } = await import('../src/main/brain/tools.js');
  const root = await mkdtemp(join(tmpdir(), 'k-motions-'));
  const src = join(root, 'cmu', '05'); await mkdir(src, { recursive: true });
  const lowered = zero(); lowered[zAt('LeftArm')] = -90;
  await writeFile(join(src, '05_03.bvh'), bvh([zero(), lowered, lowered, lowered]));
  await writeFile(join(src, 'broken.bvh'), 'HIERARCHY nothing');
  await writeFile(join(root, 'cmu', 'cmu-mocap-index-text.txt'), '05_03\tdance - expressive arms\n');
  let saved = null;
  const store = { read: async () => saved, write: async (v) => { saved = JSON.parse(JSON.stringify(v)); } };
  const lib = createMotionLibrary({ dir: join(root, 'lib'), store });
  const steps = [];
  const r = await lib.importFolder(join(root, 'cmu'), { progress: (d, t) => steps.push([d, t]) });
  assert.equal(r.ok, true); assert.equal(r.added, 1); assert.equal(r.failed, 1); assert.equal(r.count, 1);
  assert.deepEqual(steps.at(-1), [2, 2]);
  assert.equal((await lib.importFolder(join(root, 'cmu'))).skipped, 1, 'a second import adds nothing twice');
  const hit = (await lib.search('ارقص يرقص'))[0];
  assert.equal(hit.id, '05_03');
  const clip = await lib.get(hit.id);
  assert.ok(clip.bones.includes('leftUpperArm'));
  assert.equal(await lib.get('../settings'), null, 'no path out of the library');

  const uiCalls = [];
  const tools = khalfounTools({ motions: lib, ui: async (k, p) => { uiCalls.push([k, p]); return { ok: true }; }, screen: { toPhysical: (x, y) => ({ x, y }) }, run: async () => ({ ok: true }) });
  const tool = tools.find((t) => t.name === 'body_motion');
  const played = await tool.handler({ what: 'يرقص' });
  assert.ok(!played.isError, played.content[0].text);
  assert.equal(uiCalls[0][0], 'motion');
  assert.equal(uiCalls[0][1].clip.bones.length, clip.bones.length);
  assert.ok((await tool.handler({ what: 'يسبح' })).isError);
  const empty = khalfounTools({ motions: createMotionLibrary({ dir: join(root, 'none'), store: { read: async () => null, write: async () => {} } }), ui: async () => ({}), screen: { toPhysical: (x, y) => ({ x, y }) }, run: async () => ({ ok: true }) }).find((t) => t.name === 'body_motion');
  assert.match((await empty.handler({ what: 'walk' })).content[0].text, /الإعدادات/);
});

test('on Khalfoun\'s own 3D body the lowered arm really hangs down (three.js bones)', async () => {
  const { THREE } = await import('../src/renderer/vendor/three-vrm.bundle.js');
  const { buildKhalfounBody } = await import('../src/renderer/character3d.js');
  const body = buildKhalfounBody({ outline: false });
  const down = zero(); down[zAt('LeftArm')] = -90;
  const clip = retarget(bvhSource(parseBvh(bvh([zero(), down, down]))));
  const world = Object.fromEntries(clip.bones.map((b) => [b, sampleWorld(clip, b, 99)]));
  for (const [b, q] of Object.entries(localsOf(world, (n) => Boolean(body.bones[n])))) body.bones[b].quaternion.set(...q);
  body.root.updateMatrixWorld(true);
  const p = (n) => body.bones[n].getWorldPosition(new THREE.Vector3());
  const shoulder = p('leftUpperArm'); const hand = p('leftHand');
  assert.ok(shoulder.y - hand.y > 30, `hand below the shoulder (${shoulder.y.toFixed(1)} → ${hand.y.toFixed(1)})`);
  assert.ok(Math.abs(hand.x - shoulder.x) < 5);
  const rhand = p('rightHand'); const rsh = p('rightUpperArm');
  assert.ok(Math.abs(rhand.y - rsh.y) < 3 && rhand.x < rsh.x - 30, 'the right arm stays out to the side');
});
