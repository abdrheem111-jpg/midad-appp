import test from 'node:test';
import assert from 'node:assert/strict';
import {
  solveArm, handTwist, quatRotate, quatMul, restAxis, REST_PALM, len, sub, add, dot, norm, scale,
  gazeAngles, screenToWorld, pointTarget, quatSlerp, quatAxisAngle, curlAxis,
} from '../src/core/arm-ik.js';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);
/** Forward kinematics of the two bones from the solved rotations. */
function fk(sol, side, upper, lower) {
  const elbow = scale(quatRotate(sol.upper, restAxis(side)), upper);
  const fore = quatMul(sol.upper, sol.lower);
  return { elbow, hand: add(elbow, scale(quatRotate(fore, restAxis(side)), lower)) };
}

test('two-bone IK puts the hand exactly on any reachable target, both arms', () => {
  const targets = [[-30, -10, 20], [-20, 15, 25], [10, 20, 30], [-40, -20, 0], [0, -35, 15], [-5, 40, 10], [20, -30, 20]];
  for (const side of [1, -1]) {
    for (const t0 of targets) {
      const t = side > 0 ? t0 : [-t0[0], t0[1], t0[2]];
      const sol = solveArm({ target: t, upper: 27, lower: 24, side });
      const { elbow, hand } = fk(sol, side, 27, 24);
      assert.ok(len(sub(hand, t)) < 1e-6, `side ${side} target ${t}: hand at ${hand}`);
      near(len(elbow), 27, 1e-9, 'upper length kept');
      near(sol.reach, 1, 1e-9, 'reach');
    }
  }
});

test('an unreachable target: the arm stretches straight toward it and reports how far it got', () => {
  const sol = solveArm({ target: [-200, 50, 80], upper: 27, lower: 24, side: 1 });
  const { hand } = fk(sol, 1, 27, 24);
  const dir = norm([-200, 50, 80]);
  assert.ok(dot(norm(hand), dir) > 0.9999, 'points along the line');
  near(len(hand), 51 * 0.999, 1e-6, 'nearly straight');
  assert.ok(sol.reach < 0.25);
});

test('the elbow follows the pole: down and out, never up through the shoulder', () => {
  for (const t of [[-25, 5, 30], [-10, 25, 25], [-35, -15, 10]]) {
    const sol = solveArm({ target: t, upper: 27, lower: 24, side: 1 });
    const { elbow } = fk(sol, 1, 27, 24);
    // the elbow sits below the shoulder → hand line (a natural arm)
    const along = scale(norm(t), dot(elbow, norm(t)));
    assert.ok(sub(elbow, along)[1] < 0, `elbow above the line for ${t}`);
  }
});

test('the rest pose is the identity: a straight arm out to the side needs no turn', () => {
  const sol = solveArm({ target: [-51, 0, 0], upper: 27, lower: 24, side: 1 });
  const { hand } = fk(sol, 1, 27, 24);
  assert.ok(len(sub(hand, [-51 * 0.999, 0, 0])) < 0.5);
});

test('NaN or missing numbers never break the arm', () => {
  const sol = solveArm({ target: [NaN, undefined, 3], upper: NaN, lower: 24, side: 1 });
  for (const q of [sol.upper, sol.lower]) for (const v of Object.values(q)) assert.ok(Number.isFinite(v));
});

test('the hand twists so the palm faces the way asked (up for «present», toward the class for counting)', () => {
  for (const side of [1, -1]) {
    const sol = solveArm({ target: [side * -28, -12, 30], upper: 27, lower: 24, side });
    for (const palm of [[0, 1, 0], [0, 0, 1], [side * -1, 0, 0.2]]) {
      const h = handTwist({ upperQ: sol.upper, lowerQ: sol.lower, side, palm });
      const q = quatMul(quatMul(sol.upper, sol.lower), h);
      const got = quatRotate(q, REST_PALM);
      const axis = quatRotate(q, restAxis(side));
      const want = norm(sub(palm, scale(axis, dot(palm, axis))));
      assert.ok(dot(got, want) > 0.999, `side ${side} palm ${palm}: ${got}`);
    }
  }
});

test('finger curl axes turn a finger toward the palm', () => {
  for (const dir of [[-1, 0, 0], [1, 0, 0], [-0.5, -0.2, 0.8]]) {
    const q = quatAxisAngle(curlAxis(dir), 0.5);
    const moved = quatRotate(q, norm(dir));
    assert.ok(dot(moved, REST_PALM) > dot(norm(dir), REST_PALM), `${dir} did not curl toward the palm`);
  }
});

test('pointing: the hand target is along the line to the point, a little toward the class', () => {
  const t = pointTarget([-25, 140, 0], [-600, 300, 0], 51);
  near(len(t), 51 * 0.92, 1e-9, 'reach');
  assert.ok(t[0] < 0 && t[1] > 0 && t[2] > 0, `${t}`);
});

test('gaze: turns toward the point within a comfortable neck range, eyes do the rest', () => {
  const g = gazeAngles([0, 160, 0], [-500, 200, 40]);
  assert.ok(g.yaw < 0 && g.yaw >= -0.75);
  assert.ok(g.eyeX < 0);
  const down = gazeAngles([0, 160, 0], [0, 0, 100]);
  assert.ok(down.pitch > 0, 'looking down is a positive pitch');
  const ahead = gazeAngles([0, 160, 0], [0, 160, 600]);
  near(ahead.yaw, 0, 1e-9, 'yaw'); near(ahead.pitch, 0, 1e-9, 'pitch');
});

test('screen → world follows the canvas mapping, also outside the canvas', () => {
  const view = { left: -200, right: 200, top: 400, bottom: -20 };
  const rect = { left: 100, top: 50, width: 310, height: 420 };
  assert.deepEqual(screenToWorld(100, 50, rect, view, 0), [-200, 400, 0]);
  assert.deepEqual(screenToWorld(410, 470, rect, view, 0), [200, -20, 0]);
  const far = screenToWorld(1200, 50, rect, view);
  assert.ok(far[0] > 200);
});

test('slerp ends where it should and stays a unit quaternion', () => {
  const a = quatAxisAngle([0, 1, 0], 0.2); const b = quatAxisAngle([1, 0, 0], 1.4);
  const m = quatSlerp(a, b, 0.5);
  near(Math.hypot(m.x, m.y, m.z, m.w), 1, 1e-9, 'unit');
  const e = quatSlerp(a, b, 1);
  near(Math.abs(e.x * b.x + e.y * b.y + e.z * b.z + e.w * b.w), 1, 1e-9, 'end');
});

test('handAim points the fingers and the palm exactly where asked (counting to the class)', async () => {
  const { handAim } = await import('../src/core/arm-ik.js');
  for (const side of [1, -1]) {
    const sol = solveArm({ target: [side * -24, -10, 30], upper: 27, lower: 24, side });
    const h = handAim({ upperQ: sol.upper, lowerQ: sol.lower, side, fingers: [0, 1, 0], palm: [0, 0, 1] });
    const q = quatMul(quatMul(sol.upper, sol.lower), h);
    assert.ok(dot(quatRotate(q, restAxis(side)), [0, 1, 0]) > 0.9999, 'fingers up');
    assert.ok(dot(quatRotate(q, REST_PALM), [0, 0, 1]) > 0.9999, 'palm to the class');
  }
});
