// Transformations on the coordinate plane: right images, honest in-between frames, the book's rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, tween, imageOf, ruleOf, shapeOf, viewFor, coord, distance, mirrorLine, keeps } from '../src/core/transform2d.js';

const P = { x: 2, y: 3 };
test('each transformation sends a point where the book says', () => {
  assert.deepEqual(apply({ kind: 'translate', dx: 3, dy: -2 }, P), { x: 5, y: 1 });
  assert.deepEqual(apply({ kind: 'reflect', line: 'x' }, P), { x: 2, y: -3 });
  assert.deepEqual(apply({ kind: 'reflect', line: 'y' }, P), { x: -2, y: 3 });
  assert.deepEqual(apply({ kind: 'reflect', line: 'y=x' }, P), { x: 3, y: 2 });
  assert.deepEqual(apply({ kind: 'reflect', line: 'y=-x' }, P), { x: -3, y: -2 });
  assert.deepEqual(apply({ kind: 'reflect', line: 'origin' }, P), { x: -2, y: -3 });
  assert.deepEqual(apply({ kind: 'reflect', line: { x: 1 } }, P), { x: 0, y: 3 });
  assert.deepEqual(apply({ kind: 'reflect', line: { y: -1 } }, P), { x: 2, y: -5 });
  assert.deepEqual(apply({ kind: 'rotate', angle: 90 }, P), { x: -3, y: 2 });
  assert.deepEqual(apply({ kind: 'rotate', angle: 180 }, P), { x: -2, y: -3 });
  assert.deepEqual(apply({ kind: 'rotate', angle: -90 }, P), { x: 3, y: -2 });
  assert.deepEqual(apply({ kind: 'rotate', angle: 90, center: { x: 1, y: 1 } }, P), { x: -1, y: 2 });
  assert.deepEqual(apply({ kind: 'dilate', k: 2 }, P), { x: 4, y: 6 });
  assert.deepEqual(apply({ kind: 'dilate', k: 0.5, center: { x: 2, y: 1 } }, P), { x: 2, y: 2 });
});

test('the frames in between: a reflection crosses its mirror, a rotation keeps its distance from the centre, a dilation stays on its ray', () => {
  const R = { kind: 'reflect', line: 'y=x' };
  const mid = tween(R, P, 0.5);
  assert.ok(Math.abs(mid.x - mid.y) < 1e-9, 'halfway it is on the mirror');
  const rot = { kind: 'rotate', angle: 90, center: { x: 1, y: 1 } };
  for (const t of [0.2, 0.5, 0.8]) assert.ok(Math.abs(distance(tween(rot, P, t), { x: 1, y: 1 }) - distance(P, { x: 1, y: 1 })) < 1e-6);
  const D = { kind: 'dilate', k: 3 };
  const d = tween(D, P, 0.5);
  assert.ok(Math.abs(d.x / d.y - P.x / P.y) < 1e-9, 'on the ray from the centre');
  assert.deepEqual(tween(D, P, 1), apply(D, P));
  assert.deepEqual(tween(R, P, 0), P);
  assert.ok(mirrorLine('x') && !mirrorLine('origin'));
});

test('the rule and the name, in Arabic, the way the book writes them', () => {
  assert.deepEqual(ruleOf({ kind: 'translate', dx: 3, dy: -2 }), { name: 'انسحاب بمقدار (٣، −٢)', rule: '(س، ص) ← (س + ٣، ص − ٢)' });
  assert.equal(ruleOf({ kind: 'reflect', line: 'x' }).rule, '(س، ص) ← (س، −ص)');
  assert.equal(ruleOf({ kind: 'rotate', angle: 90 }).name, 'دوران ٩٠° عكس عقارب الساعة حول نقطة الأصل');
  assert.equal(ruleOf({ kind: 'rotate', angle: 90 }).rule, '(س، ص) ← (−ص، س)');
  assert.equal(ruleOf({ kind: 'rotate', angle: -90 }).rule, '(س، ص) ← (ص، −س)');
  assert.equal(ruleOf({ kind: 'dilate', k: 2 }).name, 'تكبير بمعامل ٢ ومركزه نقطة الأصل');
  assert.equal(ruleOf({ kind: 'dilate', k: 0.5 }).name, 'تصغير بمعامل ٠٫٥ ومركزه نقطة الأصل');
  assert.equal(coord({ x: -2.5, y: 3 }), '(−٢٫٥، ٣)');
  assert.equal(coord({ x: 1, y: 2 }, 'latin'), '(1، 2)');
  assert.match(keeps({ kind: 'dilate', k: 2 }), /٢/);
});

test('shapes get their vertex names, images get a dash, and the view holds everything', () => {
  const s = shapeOf('triangle', [{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 1, y: 3 }]);
  assert.deepEqual(s.names, ['أ', 'ب', 'ج']);
  const im = imageOf({ kind: 'translate', dx: 2, dy: 0 }, s);
  assert.deepEqual(im.names, ['أ′', 'ب′', 'ج′']);
  assert.deepEqual(im.points[0], { x: 3, y: 1 });
  assert.equal(shapeOf('square').points.length, 4);
  const v = viewFor([{ x: 7, y: -2 }]);
  assert.ok(v.x1 >= 8 && v.x0 <= -8 && v.y1 === v.x1, JSON.stringify(v));
  assert.deepEqual(viewFor([]), { x0: -5, x1: 5, y0: -5, y1: 5 });
});
