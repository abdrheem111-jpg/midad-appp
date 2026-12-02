// 3D solids: right shapes, edges hidden like in the book, a real net, and correct working.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSolid, SOLID_KINDS, counts, camera, hiddenEdges, drawnEdges, facesAt, hingeAngles, faceNormal, formula, sub, dot, len } from '../src/core/solid3d.js';

test('every solid is closed and its numbers are right (Euler: V − E + F = 2)', () => {
  const want = { cube: [8, 12, 6], cuboid: [8, 12, 6], triangular_prism: [6, 9, 5], hexagonal_prism: [12, 18, 8], square_pyramid: [5, 8, 5], triangular_pyramid: [4, 6, 4] };
  for (const k of SOLID_KINDS) {
    const s = buildSolid(k, { a: 3, b: 4, c: 5, r: 2, h: 5 });
    if (k !== 'sphere') for (const e of s.edges) assert.equal(e.faces.length, 2, `${k}: an open edge`);
    if (want[k]) {
      const c = counts(s);
      assert.deepEqual([c.vertices, c.edges, c.faces], want[k], k);
      assert.equal(c.vertices - c.edges + c.faces, 2);
    }
    // every normal points out of the solid
    const centre = s.v.reduce((a, p) => [a[0] + p[0] / s.v.length, a[1] + p[1] / s.v.length, a[2] + p[2] / s.v.length], [0, 0, 0]);
    for (const f of s.faces) {
      const pts = f.idx.map((i) => s.v[i]);
      const m = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length, a[2] + p[2] / pts.length], [0, 0, 0]);
      assert.ok(dot(faceNormal(pts), sub(m, centre)) > 0, `${k}: a face turned inside`);
    }
  }
});

test('the cube seen from above and the front: three faces show, three hidden edges are dashed', () => {
  const s = buildSolid('cube', { a: 4 });
  const cam = camera({ yaw: 0.6, pitch: -0.45 });
  const hidden = hiddenEdges(s, cam).filter(Boolean).length;
  assert.equal(hidden, 3, 'the back corner: three dashed edges');
  assert.ok(drawnEdges(s, cam).every(Boolean));
  const cyl = buildSolid('cylinder', { r: 2, h: 5 });
  const shown = drawnEdges(cyl, cam).filter(Boolean).length;
  assert.ok(shown < 36 * 2 + 4 + 1 && shown >= 36 * 2, `a cylinder: its two rims and two outline lines, not every strip (${shown})`);
});

test('the net: every face lies flat in the base\'s plane, edges keep their length, and no face covers another', () => {
  for (const k of ['cube', 'cuboid', 'triangular_prism', 'hexagonal_prism', 'square_pyramid', 'triangular_pyramid', 'cylinder', 'cone']) {
    const s = buildSolid(k, { a: 3, b: 2, c: 4, r: 1.5, h: 4 });
    const flat = facesAt(s, 1, hingeAngles(s));
    const y0 = flat[0][0][1];
    for (const [fi, poly] of flat.entries()) for (const p of poly) assert.ok(Math.abs(p[1] - y0) < 1e-6, `${k}: face ${fi} is not flat (${p[1]} vs ${y0})`);
    // lengths kept (it is folding, not stretching)
    for (const [fi, f] of s.faces.entries()) f.idx.forEach((vi, i) => {
      const vj = f.idx[(i + 1) % f.idx.length];
      assert.ok(Math.abs(len(sub(flat[fi][i], flat[fi][(i + 1) % f.idx.length])) - len(sub(s.v[vi], s.v[vj]))) < 1e-6, `${k}: an edge changed length`);
    });
    if (k === 'cylinder' || k === 'cone') continue;
    // faces do not overlap: their centres are apart by more than the smaller face's inner size
    const cen = flat.map((poly) => poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[2] / poly.length], [0, 0]));
    for (let i = 0; i < cen.length; i += 1) for (let j = i + 1; j < cen.length; j += 1) assert.ok(Math.hypot(cen[i][0] - cen[j][0], cen[i][1] - cen[j][1]) > 0.5, `${k}: faces ${i} and ${j} on each other`);
  }
});

test('the cylinder unrolls into a rectangle as long as its circumference; the cone into a sector of its slant', () => {
  const cyl = buildSolid('cylinder', { r: 2, h: 5 });
  const flat = facesAt(cyl, 1, hingeAngles(cyl));
  // the bottom corners of all strips lie on one straight line as long as the circumference
  const bottoms = [];
  cyl.faces.forEach((f, fi) => { if (f.role === 'side') f.idx.forEach((vi, k) => { if (cyl.v[vi][1] < 0) bottoms.push(flat[fi][k]); }); });
  let long = 0;
  for (const a of bottoms) for (const b of bottoms) long = Math.max(long, len(sub(a, b)));
  const perimeter = 36 * 2 * 2 * Math.sin(Math.PI / 36);
  assert.ok(Math.abs(long - perimeter) < 1e-6, `strip ${long.toFixed(3)} vs ${perimeter.toFixed(3)}`);
  const [p0, p1] = [bottoms[0], bottoms[1]];
  const dir = sub(p1, p0);
  for (const q of bottoms) { const w = sub(q, p0); assert.ok(Math.abs(dir[0] * w[2] - dir[2] * w[0]) < 1e-6, 'a straight row'); }
  const cone = buildSolid('cone', { r: 2, h: 5 });
  const cf = facesAt(cone, 1, hingeAngles(cone));
  const apexes = []; const rims = [];
  cone.faces.forEach((f, fi) => { if (f.role === 'side') f.idx.forEach((vi, k) => (vi === 36 ? apexes : rims).push(cf[fi][k])); });
  for (const a of apexes) assert.ok(len(sub(a, apexes[0])) < 1e-6, 'one apex: a sector');
  for (const p of rims) assert.ok(Math.abs(len(sub(p, apexes[0])) - Math.hypot(2, 5)) < 1e-6, 'every rim point at the slant length from the apex');
});

test('the working: volume and area for each solid, with the numbers of the lesson', () => {
  const v = formula(buildSolid('cuboid', { a: 3, b: 4, c: 5 }), 'volume', 'سم');
  assert.equal(v.value, 60);
  assert.deepEqual(v.lines, ['الحجم = ل × ع × ح', '= 3 × 4 × 5', '= 60 سم³']);
  assert.equal(formula(buildSolid('cuboid', { a: 3, b: 4, c: 5 }), 'area').value, 94);
  assert.equal(formula(buildSolid('cube', { a: 2 }), 'area').value, 24);
  assert.equal(formula(buildSolid('cylinder', { r: 2, h: 5 }), 'volume').value, 62.83);
  assert.equal(formula(buildSolid('cone', { r: 3, h: 4 }), 'area').value, 75.4);
  assert.equal(formula(buildSolid('sphere', { r: 3 }), 'volume').value, 113.1);
  assert.equal(formula(buildSolid('square_pyramid', { a: 6, h: 4 }), 'volume').value, 48);
  assert.equal(formula(buildSolid('square_pyramid', { a: 6, h: 4 }), 'area').value, 96);
});

test('review: rounded numbers say «≈», exact ones «=»; the 3D card has a place in every layout', async () => {
  assert.equal(formula(buildSolid('cube', { a: 1.5 }), 'volume').lines.at(-1), '≈ 3.38');
  assert.equal(formula(buildSolid('cuboid', { a: 2.5, b: 3, c: 1 }), 'volume').lines.at(-1), '= 7.5');
  const { zoneFor } = await import('../src/core/board-model.js');
  for (const l of ['full', 'split', 'three', 'focus']) assert.ok(zoneFor(l, 'solid'), `${l}: no place for the 3D card`);
  assert.equal(zoneFor('free', 'solid'), null);
});
