// Khalfoun 5.1 «حركات الشرح»: hundreds of built-in teaching motions (writing, drawing, pointing, dragging, walking)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  TEACH_CATALOGUE, TEACH_CATEGORIES, TEACH_BODY, TEACH_BONES, BOARD, UNITS_PER_METRE, SHAPE_NAMES,
  isTeachId, teachClip, teachPose, searchTeach, writeClipFor, teachBvh, teachFileName,
} from '../src/core/teach-motions.js';
import { parseBvh, bvhSource, retarget, sampleWorld, localsOf } from '../src/core/mocap.js';
import { HAND_SHAPES } from '../src/core/gestures.js';

const PARENT = {
  spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck',
  leftShoulder: 'upperChest', leftUpperArm: 'leftShoulder', leftLowerArm: 'leftUpperArm', leftHand: 'leftLowerArm',
  rightShoulder: 'upperChest', rightUpperArm: 'rightShoulder', rightLowerArm: 'rightUpperArm', rightHand: 'rightLowerArm',
  leftUpperLeg: 'hips', leftLowerLeg: 'leftUpperLeg', leftFoot: 'leftLowerLeg', leftToes: 'leftFoot',
  rightUpperLeg: 'hips', rightLowerLeg: 'rightUpperLeg', rightFoot: 'rightLowerLeg', rightToes: 'rightFoot',
};
const rotate = ([x, y, z, w], v) => { // q v q*
  const ix = w * v[0] + y * v[2] - z * v[1]; const iy = w * v[1] + z * v[0] - x * v[2];
  const iz = w * v[2] + x * v[1] - y * v[0]; const iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
};
const at = (clip, bone, f) => clip.rot[bone].slice(f * 4, f * 4 + 4);
/** Forward kinematics from the baked world rotations: where the fingertip of a hand is (metres, body frame). */
function tipFromClip(clip, f, key) {
  const pos = { hips: [0, 0, 0] };
  for (const n of TEACH_BONES) {
    if (n === 'hips') continue;
    const p = PARENT[n]; const off = TEACH_BODY[n].map((v, i) => v - TEACH_BODY[p][i]);
    const r = rotate(at(clip, p, f), off); pos[n] = pos[p].map((v, i) => v + r[i]);
  }
  const hand = key === 'R' ? 'rightHand' : 'leftHand';
  const r = rotate(at(clip, hand, f), [key === 'R' ? -0.09 : 0.09, 0, 0]);
  return pos[hand].map((v, i) => v + r[i]);
}
const byId = (id) => TEACH_CATALOGUE.find((c) => c.id === id);

test('more than 300 different teaching motions, every id unique, every kind filled', () => {
  assert.ok(TEACH_CATALOGUE.length > 300, `${TEACH_CATALOGUE.length}`);
  assert.equal(new Set(TEACH_CATALOGUE.map((c) => c.id)).size, TEACH_CATALOGUE.length);
  assert.equal(new Set(TEACH_CATALOGUE.map((c) => c.name)).size, TEACH_CATALOGUE.length, 'every Arabic name differs too');
  for (const cat of Object.keys(TEACH_CATEGORIES)) assert.ok(TEACH_CATALOGUE.filter((c) => c.cat === cat).length >= 20, cat);
  for (const k of ['write', 'draw', 'point', 'move', 'walk']) assert.ok(TEACH_CATEGORIES[k]);
  assert.ok(SHAPE_NAMES.length >= 40);
  for (const c of TEACH_CATALOGUE) { assert.ok(isTeachId(c.id)); assert.match(c.name, /[؀-ۿ]/, c.id); }
  assert.equal(isTeachId('kt_nothing'), false);
  assert.equal(teachClip('../x'), null);
});

test('every clip builds: finite numbers, unit rotations, hand shapes that exist, and he always ends where he started', () => {
  for (const c of TEACH_CATALOGUE) {
    const clip = teachClip(c.id);
    assert.ok(clip.teach && clip.frames >= 2 && clip.seconds >= 1 && clip.seconds <= 14, `${c.id} ${clip.seconds}s`);
    assert.deepEqual(clip.bones, [...TEACH_BONES]);
    for (const b of clip.bones) {
      const r = clip.rot[b]; assert.equal(r.length, clip.frames * 4);
      for (let f = 0; f < clip.frames; f += 7) {
        const q = r.slice(f * 4, f * 4 + 4);
        assert.ok(q.every(Number.isFinite), `${c.id} ${b}`);
        assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-3, `${c.id} ${b} not a unit rotation`);
      }
    }
    assert.ok(clip.root.every(Number.isFinite));
    assert.deepEqual(clip.root.slice(-3).map((v) => Math.abs(v) < 1e-3), [true, true, true], `${c.id} ends back home`);
    for (const h of clip.hands) assert.ok(HAND_SHAPES[h.shape], `${c.id} hand shape ${h.shape}`);
    for (const p of clip.props) assert.ok(['chalk', 'marker', 'ball', 'box', 'card'].includes(p.kind));
    for (const t of clip.trail) assert.ok(t.to > t.from && t.to <= clip.seconds + 0.5, `${c.id} ink`);
  }
});

test('the baked bones put the fingertip exactly where the solver aimed, on the board', () => {
  const id = 'kt_draw_circle';
  const clip = teachClip(id);
  let worst = 0;
  for (let f = 0; f < clip.frames; f += 5) {
    const want = teachPose(id, f / clip.fps).tips.R;
    const got = tipFromClip(clip, f, 'R');
    worst = Math.max(worst, Math.hypot(...want.map((v, i) => v - got[i])));
  }
  assert.ok(worst < 0.003, `fingertip off by ${worst.toFixed(4)} m`);
  // while the chalk draws, the tip sits on the board and goes round a circle
  const pts = [];
  for (const s of clip.trail) for (let t = s.from; t <= s.to; t += 0.05) pts.push(tipFromClip(clip, Math.round(t * clip.fps), 'R'));
  assert.ok(pts.length > 20);
  for (const p of pts) assert.ok(Math.abs(p[2] - BOARD.z) < 0.01, `tip at z ${p[2].toFixed(3)}`);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length; const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const radii = pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
  const mean = radii.reduce((s, r) => s + r, 0) / radii.length;
  assert.ok(mean > 0.05 && Math.max(...radii.map((r) => Math.abs(r - mean))) < mean * 0.15, 'a round circle');
});

test('a walk really moves him across and back, a drag carries the ball from one side to the other', () => {
  const walk = teachClip('kt_walk_left');
  const xs = []; for (let f = 0; f < walk.frames; f += 1) xs.push(walk.root[f * 3]);
  assert.ok(Math.max(...xs.map(Math.abs)) > 0.4, 'he walks at least 40 cm');
  const drag = teachClip('kt_move_ball_right_to_left');
  const ball = drag.props.find((p) => p.kind === 'ball');
  assert.ok(ball && ball.grab < ball.release);
  const key = ball.hand;
  const a = tipFromClip(drag, Math.round(ball.grab * drag.fps), key); const b = tipFromClip(drag, Math.round(ball.release * drag.fps), key);
  assert.ok(Math.abs(a[0] - b[0]) > 0.2, `the hand carries it across (${a[0].toFixed(2)} → ${b[0].toFixed(2)})`);
});

test('Arabic words find writing, drawing, pointing, dragging and walking', () => {
  const first = (t, cat) => searchTeach(t, { limit: 1, cat })[0];
  assert.equal(first('ارسم دائرة').id, 'kt_draw_circle');
  assert.equal(first('يكتب').cat, 'write');
  assert.equal(first('امش يسار').cat, 'walk');
  assert.equal(first('يسحب الكرة').cat, 'move');
  assert.equal(first('أشر على السبورة').cat, 'point');
  assert.equal(first('مثلث', 'draw').cat, 'draw');
  assert.equal(writeClipFor({ side: 'r', row: 't' }), 'kt_write_word_tr');
  assert.ok(isTeachId(writeClipFor({ side: 'x', row: 'y', kind: 'nothing' })));
});

test('every motion exports as BVH that reads back to the same bones (for Blender)', () => {
  const clip = teachClip('kt_draw_triangle');
  const text = teachBvh(clip);
  assert.equal(teachFileName(clip), 'draw_triangle.bvh');
  const b = parseBvh(text);
  assert.equal(b.frames.length, clip.frames);
  assert.ok(Math.abs(b.frameTime - 1 / clip.fps) < 1e-6);
  const back = retarget(bvhSource(b), { fps: clip.fps });
  for (const bone of ['rightUpperArm', 'rightLowerArm', 'rightHand', 'leftUpperLeg']) {
    const f = Math.floor(clip.frames / 2);
    const want = at(clip, bone, f); const got = sampleWorld(back, bone, f / clip.fps);
    const d = Math.abs(want[0] * got[0] + want[1] * got[1] + want[2] * got[2] + want[3] * got[3]);
    assert.ok(d > 0.999, `${bone} ${d}`);
  }
});

test('the brain plays a teaching motion with nothing imported; the library finds and serves them', async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { createMotionLibrary } = await import('../src/main/motions.js');
  const { khalfounTools } = await import('../src/main/brain/tools.js');
  const root = await mkdtemp(join(tmpdir(), 'k-teach-'));
  const lib = createMotionLibrary({ dir: join(root, 'lib'), store: { read: async () => null, write: async () => {} } });
  assert.equal(lib.builtIn, TEACH_CATALOGUE.length);
  const hit = (await lib.search('يرسم مربع'))[0];
  assert.equal(hit.id, 'kt_draw_square');
  assert.equal((await lib.get(hit.id)).name, byId('kt_draw_square').name);
  assert.ok((await lib.search('walk', 8, { cat: 'walk' })).every((h) => h.id.startsWith('kt_walk')));
  const groups = lib.catalogue();
  assert.equal(groups.reduce((s, g) => s + g.clips.length, 0), TEACH_CATALOGUE.length);
  const out = await lib.exportTeach(join(root, 'bvh'));
  assert.equal(out.count, TEACH_CATALOGUE.length);
  assert.match(await readFile(join(root, 'bvh', 'index.txt'), 'utf8'), /draw_circle\.bvh\tرسم/);

  const calls = [];
  const tools = khalfounTools({ motions: lib, ui: async (k, p) => { calls.push([k, p]); return { ok: true }; }, screen: { toPhysical: (x, y) => ({ x, y }) }, run: async () => ({ ok: true }) });
  const tool = tools.find((t) => t.name === 'body_motion');
  const r = await tool.handler({ what: 'اكتب على السبورة', kind: 'write' });
  assert.ok(!r.isError, r.content[0].text);
  assert.equal(calls[0][0], 'motion');
  assert.equal(calls[0][1].clip.cat, 'write');
  assert.ok(calls[0][1].clip.trail.length > 0);
  const kinds = await tool.handler({ op: 'kinds' });
  for (const name of Object.values(TEACH_CATEGORIES)) assert.ok(kinds.content[0].text.includes(name), name);
});

test('on Khalfoun\'s own 3D body the drawing hand is raised in front of him (three.js bones)', async () => {
  const { THREE } = await import('../src/renderer/vendor/three-vrm.bundle.js');
  const { buildKhalfounBody } = await import('../src/renderer/character3d.js');
  const body = buildKhalfounBody({ outline: false });
  const clip = teachClip('kt_draw_circle');
  const t = clip.trail[0].from + 0.1;
  const world = Object.fromEntries(clip.bones.map((b) => [b, sampleWorld(clip, b, t)]));
  for (const [b, q] of Object.entries(localsOf(world, (n) => Boolean(body.bones[n])))) body.bones[b].quaternion.set(...q);
  body.root.updateMatrixWorld(true);
  const p = (n) => body.bones[n].getWorldPosition(new THREE.Vector3());
  const sh = p('rightUpperArm'); const hand = p('rightHand'); const lhand = p('leftHand'); const lsh = p('leftUpperArm');
  assert.ok(hand.z - sh.z > 20, `the right hand reaches forward to the board (${sh.z.toFixed(1)} → ${hand.z.toFixed(1)})`);
  assert.ok(lsh.y - lhand.y > 25, 'the other arm rests down');
});

test('the scene scale matches the motions, and the hand can hold a shape while a clip plays', async () => {
  const src = await readFile(new URL('../src/renderer/character3d.js', import.meta.url), 'utf8');
  assert.equal(Number(src.match(/const MOTION_UNITS = (\d+)/)[1]), UNITS_PER_METRE);
  const { buildKhalfounBody } = await import('../src/renderer/character3d.js');
  const { createGestureBody } = await import('../src/renderer/gesture-body.js');
  const body = buildKhalfounBody({ outline: false });
  const g = createGestureBody({ bone: (n) => body.bones[n] || null, root: body.root });
  const finger = body.bones.rightIndexProximal;
  for (let i = 0; i < 20; i += 1) g.apply(0.05, {});
  const relaxed = finger.quaternion.clone();
  g.handShape('R', 'fist');
  for (let i = 0; i < 20; i += 1) g.apply(0.05, {});
  assert.ok(finger.quaternion.angleTo(relaxed) > 0.3, 'the fingers curl into a fist');
  g.handShape('R', null); g.handShape('R', 'nothing'); g.handShape('X', 'fist');
});

test('on Khalfoun\'s own cartoon body the pen stays under his chin and the walks stay on the canvas', () => {
  const chin = 0.64; // metres above his hips (bottom of the big head, character3d built-in body)
  for (const id of ['kt_write_word_tc', 'kt_write_title', 'kt_draw_circle', 'kt_draw_star', 'kt_write_paragraph']) {
    const clip = teachClip(id, { body: 'cartoon' });
    assert.equal(clip.body, 'cartoon');
    for (const s of clip.trail) for (let t = s.from; t <= s.to; t += 0.1) {
      const tip = teachPose(id, t, { body: 'cartoon' }).tips[s.hand];
      assert.ok(tip[1] < chin, `${id} writes at ${tip[1].toFixed(2)} m, over his face`);
    }
  }
  for (const c of TEACH_CATALOGUE.filter((x) => x.cat === 'walk')) {
    const clip = teachClip(c.id, { body: 'cartoon' });
    let far = 0; for (let f = 0; f < clip.frames; f += 1) far = Math.max(far, Math.abs(clip.root[f * 3]));
    assert.ok(far * UNITS_PER_METRE < 140, `${c.id} walks ${Math.round(far * UNITS_PER_METRE)} units, off the canvas`);
  }
  assert.notEqual(teachClip('kt_draw_circle', { body: 'cartoon' }), teachClip('kt_draw_circle'));
});
