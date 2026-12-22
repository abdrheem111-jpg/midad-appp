// Khalfoun 5.13: the stage's drawn figures and their named parts (core/stage-figures.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStageScene, createStageBuilder, CONTAINERS } from '../src/core/stage-script.js';
import { layoutStage } from '../src/core/stage-layout.js';
import { SHAPES, placesOf, polyUnits, graphWindow, graphRoots, turning, fnTree } from '../src/core/stage-figures.js';
import { hitBox, boxesOf, placeOn } from '../src/core/alive/director.js';
import { StagePainter } from '../src/renderer/stage.js';

const SIZE = { W: 970, H: 690 };
const NAMES = ['أ', 'ب', 'جـ'];
/** One figure with its parts, laid out: {scene, rects, geo, r (id → rect)}. */
function lay(figure, parts = [], size = SIZE) {
  const scene = buildStageScene({ beats: [{ say: 'شوفوا', add: [{ type: 'figure', id: 'f', ...figure }] }, ...parts.map((p, i) => ({ say: 'جزء', add: [{ type: 'part', in: 'f', id: `p${i}`, ...p }] }))] });
  assert.ok(scene.ok, `no scene: ${scene.dropped}`);
  const st = scene.beats.at(-1).state; const { rects, field } = layoutStage(st.objs, st.order, size);
  return { scene, st, rects, field, geo: rects.get('f:geo'), r: (id) => rects.get(id) };
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const inside = (a, b, t = 1) => a.x >= b.x - t && a.y >= b.y - t && a.x + a.w <= b.x + b.w + t && a.y + a.h <= b.y + b.h + t;
const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const finite = (r) => ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(r[k])) && r.w > 0 && r.h > 0;

test('a 3-4-5 triangle is to scale, stands on its base and has its right angle at a bottom corner', () => {
  assert.equal(CONTAINERS.figure, 'part');
  const { geo, r } = lay({ shape: 'triangle', sides: [3, 4, 5], names: NAMES }, [{ on: 'hypotenuse', text: 'الوتر', value: '5' }, { on: 'angle2' }]);
  const [A, B, C] = geo.pts; const u = dist(A, B) / 3;
  assert.ok(Math.abs(dist(B, C) - 4 * u) < 0.01 && Math.abs(dist(C, A) - 5 * u) < 0.01, 'the sides keep their ratio');
  assert.ok(Math.abs((A[0] - B[0]) * (C[0] - B[0]) + (A[1] - B[1]) * (C[1] - B[1])) < 0.01, 'right angle at vertex2');
  assert.ok(Math.abs(B[1] - C[1]) < 0.01 && A[1] < B[1] && B[0] > C[0], 'the base is at the bottom, vertex2 on the right');
  // «الوتر» became the side facing the right angle, and its line is that side
  const h = r('p0'); assert.deepEqual(h.ink.lines[0].pts, [C, A]); assert.equal(h.label.rows[0].s, 'الوتر = 5');
  // he circles its middle and its words, not the whole triangle
  const hit = hitBox({ type: 'part' }, h); assert.ok(hit.w < h.w * 0.8 && hit.h < h.h * 0.8 && inside(hit, h, 2));
  // a right angle is a square corner, three points
  assert.equal(r('p1').ink.lines[0].pts.length, 3);
});

test('triangles from angles, from base and height, and right ones from their legs', () => {
  const ang = (P, i) => { const a = P[i]; const b = P[(i + 1) % 3]; const c = P[(i + 2) % 3]; return (Math.acos(((b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1])) / (dist(a, b) * dist(a, c))) * 180) / Math.PI; };
  const t = lay({ shape: 'triangle', angles: [50, 60] }).geo.pts; [50, 60, 70].forEach((d, i) => assert.ok(Math.abs(ang(t, i) - d) < 0.01));
  const w = lay({ shape: 'triangle', base: 8, height: 5 }).geo.pts; assert.ok(Math.abs((w[1][0] - w[2][0]) / (w[1][1] - w[0][1]) - 8 / 5) < 0.01);
  const k = lay({ shape: 'right triangle', base: 4, height: 3 }).geo.pts; assert.ok(Math.abs(ang(k, 1) - 90) < 0.01);
  const legs = lay({ shape: 'triangle', right: true, sides: [6, 8] }).geo.pts; assert.ok(Math.abs(dist(legs[0], legs[2]) / dist(legs[0], legs[1]) - 10 / 6) < 0.01);
  // what is not a triangle is drawn as a plain one, and the author hears why
  const bad = lay({ shape: 'triangle', sides: [1, 2, 9] }); assert.ok(bad.scene.dropped.some((d) => /not to scale/.test(d))); assert.equal(bad.geo.pts.length, 3);
  assert.equal(polyUnits({ shape: 'rect', w: 100, h: 2 }).scaled, false, 'a strip 50 times as long as it is high is shortened');
});

test('the height falls on the base, or on its line carried on, or is a side that stands straight', () => {
  const low = (L) => Math.max(...L.geo.pts.map((p) => p[1]));
  for (const f of [{ shape: 'triangle', base: 8, height: 5 }, { shape: 'triangle', sides: [9, 5, 5.5] }, { shape: 'parallelogram', base: 7, height: 4 }, { shape: 'trapezoid', a: 3, b: 7, h: 4 }, { shape: 'trapezoid', a: 7, b: 3, h: 4 }]) {
    const L = lay(f, [{ on: 'height', value: 'ع' }]); const [a, b] = L.r('p0').ink.lines[0].pts;
    assert.ok(Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[1] - low(L)) < 0.01, JSON.stringify(f)); assert.equal(L.r('p0').ink.lines[0].dash, true);
  }
  for (const f of [{ shape: 'rect', w: 6, h: 3 }, { shape: 'triangle', sides: [3, 4, 5] }, { shape: 'trapezoid', a: 3, b: 7, h: 4, right: true }]) assert.ok(!lay(f, [{ on: 'height' }]).r('p0').ink.lines[0].dash, JSON.stringify(f));
});

test('a graph point lies on its curve, and the slope triangle goes across 1 and up m', () => {
  const L = lay({ shape: 'graph', fn: 'y = 2x+1' }, [{ on: 'point', x: 1 }, { on: 'slope', x: 0 }, { on: 'yint' }, { on: 'xint' }]);
  const { X, Y, curves } = L.geo; const p = L.r('p0').ink.dots[0];
  assert.ok(dist(p, [X(1), Y(3)]) < 1e-6);
  const near = Math.min(...curves[0].flat().map((q) => dist(q, p))); assert.ok(near < 3, `the point is ${near} px off the curve`);
  assert.deepEqual(L.r('p0').label.rows.map((q) => q.s), ['(1 ، 3)'], 'a bare point tells its coordinates');
  const [run, rise] = L.r('p1').ink.lines.map((l) => l.pts);
  assert.ok(Math.abs(run[1][0] - run[0][0] - (X(1) - X(0))) < 1e-6 && run[0][1] === run[1][1]);
  assert.ok(Math.abs(rise[0][1] - rise[1][1] - 2 * (Y(0) - Y(1))) < 1e-6 && rise[0][0] === rise[1][0]);
  assert.equal(L.r('p1').label.rows[0].s, '2');
  assert.ok(dist(L.r('p2').ink.dots[0], [X(0), Y(1)]) < 1e-6 && dist(L.r('p3').ink.dots[0], [X(-0.5), Y(0)]) < 1e-6);
  // square cells: 1 across is as long as 1 up
  assert.ok(Math.abs((X(1) - X(0)) / (Y(0) - Y(1)) - 1) < 0.01);
});

test('the axes show what matters on the curve and only grow for a point that falls outside', () => {
  const w = graphWindow({ fns: ['x^2-3'] }); assert.ok(w.x0 < -1.8 && w.x1 > 1.8 && w.y0 < -3 && w.y1 > 1);
  assert.deepEqual(turning(fnTree('x^2-3')), [0]); assert.deepEqual(graphRoots(fnTree('x^2-4')), [-2, 2]); assert.deepEqual(graphRoots(fnTree('(x-1)^2')), [1]);
  const same = graphWindow({ fns: ['2x+1'] }, [{ on: 'point', x: 1 }]); const plain = graphWindow({ fns: ['2x+1'] });
  assert.deepEqual([same.x0, same.x1, same.y0, same.y1], [plain.x0, plain.x1, plain.y0, plain.y1]);
  const far = graphWindow({ fns: ['2x+1'] }, [{ on: 'point', x: 12 }]); assert.ok(far.x1 >= 12 && far.y1 >= 25);
  const own = graphWindow({ fns: ['x'], xmin: -2, xmax: 6, ymin: -1, ymax: 8 }); assert.deepEqual([own.x0, own.x1, own.y0, own.y1], [-2, 6, -1, 8]);
  // 1/x is two pieces: nothing joins them across the axis
  assert.equal(lay({ shape: 'graph', fn: '1/x' }).geo.curves[0].length, 2);
  // two lines meet inside the window
  const two = graphWindow({ fns: ['x+1', '-x+9'] }); assert.ok(two.x1 > 4 && two.y1 > 5);
});

test('a function is read, never run; what cannot be read is left out', () => {
  assert.equal(fnTree('process.exit(1)'), null); assert.equal(fnTree('alert`1`'), null); assert.equal(fnTree('m x + b'), null, 'unknown letters have no graph');
  const L = lay({ shape: 'graph', fns: ['x+1', 'constructor("x")()', '2س'] }); assert.deepEqual(L.st.objs.f.fns, ['x+1', '2س']); assert.ok(L.scene.dropped.some((d) => /could not read/.test(d)));
  const b = createStageBuilder(); b.add({ say: 'أ', add: [{ type: 'figure', id: 'g', shape: 'graph', fn: 'x+20x' }, { type: 'part', in: 'g', on: 'vertex' }, { type: 'part', in: 'g', on: 'point' }] });
  assert.equal(b.beats[0].added.length, 1); assert.ok(b.dropped.some((d) => /no turning point/.test(d)) && b.dropped.some((d) => /no x/.test(d)));
});

const MANY = {
  triangle: { sides: [5, 6, 7], names: NAMES }, rect: { w: 6, h: 3 }, square: { side: 4 }, parallelogram: { base: 6, height: 4 }, trapezoid: { a: 3, b: 6, h: 3 }, polygon: { n: 6 }, circle: { r: 3 }, angle: { deg: 70 },
  lines: { kind: 'transversal' }, graph: { fn: 'x^2-4' }, fraction: { n: 3, d: 8, as: 'circle' }, solid: { kind: 'box' }, venn: { a: 'زوجي', b: 'أولي' },
};
test('every part of every shape has a box inside its figure, and its words cover no other words', () => {
  const list = [...SHAPES.map((s) => ({ shape: s, ...MANY[s] })), ...['cube', 'cylinder', 'cone', 'sphere', 'pyramid'].map((kind) => ({ shape: 'solid', kind })), { shape: 'fraction', n: 2, d: 5 }, { shape: 'lines', kind: 'crossing' }, { shape: 'lines', kind: 'parallel' }, { shape: 'angle', deg: 250 }, { shape: 'angle', deg: 8 }];
  for (const f of list) {
    for (const size of [SIZE, { W: 620, H: 380 }]) {
      const at = lay(f).st.objs.f; const fig = `${f.shape} ${f.kind || f.deg || ''}`;
      for (const on of placesOf(at)) {
        if (on === 'hypotenuse') continue;
        const L = lay(f, [{ on, x: 1, n: 2, text: 'اسم الجزء', value: '12' }], size); const r = L.r('p0'); assert.ok(r, `${fig} has no ${on}: ${L.scene.dropped}`);
        assert.ok(finite(r) && finite(L.r('f')) && inside(r, L.r('f'), 0.5), `${fig}.${on} leaves the figure: ${JSON.stringify(r)}`);
        assert.ok(inside(L.r('f'), L.field, 0.5), `${fig} leaves the stage`); assert.ok(r.label && inside(r.label, r, 0.5), `${fig}.${on} has its words outside its box`);
        for (const l of L.geo.lines) if (l.c !== 'grid') for (const [x, y] of l.pts) assert.ok(x > L.r('f').x - 2 && x < L.r('f').x + L.r('f').w + 2 && y > L.r('f').y - 2 && y < L.r('f').y + L.r('f').h + 2, `${fig} is cut`);
      }
    }
  }
  const words = lay({ shape: 'triangle', base: 8, height: 5 }, [{ on: 'base', text: 'القاعدة', value: '8' }, { on: 'height', text: 'الارتفاع', value: '5' }, { on: 'side1', value: 'س' }, { on: 'side3', value: 'ص' }, { on: 'angle2', value: '40°' }]);
  const B = [0, 1, 2, 3, 4].map((i) => words.r(`p${i}`).label); for (const [i, a] of B.entries()) for (const b of B.slice(i + 1)) assert.ok(over(a, b) < 1, 'two labels cover each other');
});

test('a part that comes later leaves the earlier ones where they are', () => {
  const parts = [{ on: 'side3', text: 'الوتر' }, { on: 'side2', value: '8' }, { on: 'inside', value: '24' }]; const f = { shape: 'triangle', sides: [6, 8, 10] };
  const a = lay(f, parts.slice(0, 1)); const b = lay(f, parts); assert.deepEqual(b.r('p0'), a.r('p0')); assert.deepEqual(b.geo.pts, a.geo.pts);
});

test('building with figures: parts find their figure, bad ones are dropped with a reason, an update replaces', () => {
  const sc = buildStageScene({ title: 'فيثاغورس', subject: 'math', beats: [
    { say: 'مثلث', add: [{ type: 'figure', id: 't', shape: 'triangle', sides: ['٣', '٤', '٥'] }, { type: 'part', id: 'h', on: 'hypotenuse', text: 'الوتر' }] },
    { say: 'الأضلاع', add: [{ type: 'part', on: 'side 1', value: '3cm' }, { type: 'part', on: 'side9' }, { type: 'part', on: '<script>' }, { type: 'figure', shape: 'hologram' }], point: 'h', mark: [{ id: 'h', style: 'circle' }] },
    { say: 'خمسة', add: [{ type: 'part', id: 'h', text: 'الوتر', value: '5' }] },
  ] });
  assert.deepEqual(sc.beats[0].added.slice(1), ['t', 'h']); assert.equal(sc.elements.get('h').on, 'side3'); assert.deepEqual(sc.elements.get('t').sides, [3, 4, 5]);
  assert.equal(sc.beats[1].added.length, 1); assert.equal(sc.elements.get(sc.beats[1].added[0]).value, '3 سم'); assert.equal(sc.beats[1].point, 'h'); assert.deepEqual(sc.beats[1].state.marks, { h: 'circle' });
  assert.equal(sc.dropped.filter((d) => /not on a triangle/.test(d)).length, 2); assert.ok(sc.dropped.some((d) => /unknown shape hologram/.test(d)));
  assert.deepEqual(sc.beats[2].updated, ['h']); assert.equal(sc.elements.get('h').value, '5'); assert.equal(sc.elements.get('h').in, 't'); assert.equal(sc.beats[1].state.objs.h.value, undefined);
  // a lone part has nothing to sit on
  assert.equal(buildStageScene({ beats: [{ add: [{ type: 'part', on: 'side1' }] }] }).ok, false);
  // a figure given again: the new size replaces the old way of saying it, the order number is not a count
  const b = createStageBuilder(); b.add({ say: 'أ', add: [{ type: 'figure', id: 'x', shape: 'polygon', n: 5 }, { type: 'figure', id: 'g', shape: 'graph', fn: 'x' }, { type: 'figure', id: 's', shape: 'triangle', sides: [3, 4, 5] }] });
  b.add({ say: 'ب', add: [{ type: 'figure', id: 'x', color: 'red' }, { type: 'figure', id: 'g', fn: 'x^2' }, { type: 'figure', id: 's', base: 6, height: 2 }] });
  const o = b.beats[1].state.objs; assert.equal(o.x.count, 5); assert.equal(o.x.color, 'red'); assert.deepEqual(o.g.fns, ['x^2']); assert.equal(o.s.sides, undefined); assert.equal(o.s.base, 6);
  // the character sees the parts as boxes of their own
  const st = sc.beats[2].state; const L = layoutStage(st.objs, st.order, SIZE); const q = boxesOf(st, L.rects, placeOn(1180, 740)).get('h'); assert.ok(q && q.in === 't' && q.w > 0 && q.h > 0);
});

test('nonsense never crashes: any shape, any field, any part', () => {
  const junk = [undefined, null, '', 'x', -5, 0, 1e12, NaN, Infinity, [], {}, [1, 'a', null], true, '٧', '1/0', '((', 'x^x^x', 'sqrt(-1)', '<b>', [3, 4, 5], ['x', 'x']];
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const any = () => junk[Math.floor(rnd() * junk.length)];
  const keys = ['sides', 'angles', 'right', 'base', 'height', 'names', 'w', 'h', 'side', 'slant', 'a', 'b', 'n', 'r', 'deg', 'kind', 'fn', 'fns', 'xmin', 'xmax', 'ymin', 'ymax', 'd', 'as', 'dims', 'title', 'color', 'at'];
  for (let i = 0; i < 700; i += 1) {
    const shape = i % 9 === 8 ? any() : SHAPES[i % SHAPES.length]; const fig = { type: 'figure', id: 'f', shape }; for (const k of keys) if (rnd() < 0.35) fig[k] = any(); if (rnd() < 0.5) fig.kind = ['cube', 'cone', 'sphere', 'pyramid', 'cylinder', 'parallel', 'crossing'][Math.floor(rnd() * 7)]; if (rnd() < 0.4) fig.fn = ['1/x', 'tan(x)', '2^x', '1000x', 'x^3-x', '7', 'ln(x)', 'x/0', '|x|-2'][Math.floor(rnd() * 9)];
    const places = ['side1', 'side5', 'angle3', 'angle8', 'vertex', 'height', 'base', 'diagonal', 'inside', 'radius', 'arc', 'point', 'xint', 'yint', 'slope', 'area', 'piece', 'both', 'out', 'ray1', 'hypotenuse', 'curve', any()];
    const parts = Array.from({ length: 5 }, (_, j) => ({ type: 'part', in: 'f', id: `p${j}`, on: places[Math.floor(rnd() * places.length)], x: rnd() < 0.6 ? any() : 2, y: rnd() < 0.3 ? any() : undefined, n: any(), text: any(), value: any() }));
    const b = createStageBuilder(); b.add({ say: 'أ', add: [fig, ...parts] }); if (rnd() < 0.3) b.add({ say: 'ب', add: [{ type: 'figure', id: 'f', shape: SHAPES[Math.floor(rnd() * SHAPES.length)], n: 3 }] }); if (!b.beats.length) continue;
    const st = b.beats.at(-1).state; const { rects } = layoutStage(st.objs, st.order, { W: 300 + rnd() * 900, H: 200 + rnd() * 600 });
    for (const id of st.order) assert.ok(finite(rects.get(id)), `${id} of ${JSON.stringify([fig, parts])}`);
    const g = rects.get('f:geo'); if (g) for (const l of g.lines) assert.ok(l.pts.flat().every(Number.isFinite), JSON.stringify(fig));
  }
});

test('the painter draws figures at every moment: coming, marked, updated, moving, leaving', () => {
  let depth = 0; let drawn = 0; const noop = () => {}; const grad = { addColorStop: noop };
  const own = { measureText: (t) => ({ width: String(t).length * 9 }), createLinearGradient: () => grad, createRadialGradient: () => grad, save: () => { depth += 1; }, restore: () => { depth -= 1; }, moveTo: (x, y) => { drawn += 1; assert.ok(Number.isFinite(x) && Number.isFinite(y)); }, scale: (x, y) => assert.ok(Number.isFinite(x) && Number.isFinite(y)) };
  const ctx = new Proxy(own, { get: (o, k) => (k in o ? o[k] : noop), set: () => true }); globalThis.document ??= { createElement: () => ({ getContext: () => ctx }) };
  const all = SHAPES.map((s, i) => ({ type: 'figure', id: `f${i}`, shape: s, ...MANY[s], title: i % 2 ? 'شكل' : '' }));
  for (const f of all) {
    const on = placesOf(createStageBuilder().add({ say: 'x', add: [f] }).state.objs[f.id]).filter((o) => o !== 'hypotenuse');
    const scene = buildStageScene({ title: 'أشكال', subject: 'math', beats: [
      { say: 'أ', add: [f] }, { say: 'ب', add: on.slice(0, 4).map((o, i) => ({ type: 'part', id: `p${i}`, on: o, x: 1, text: 'كلمة' })), mark: [{ id: 'p0', style: 'highlight' }, { id: 'p1', style: 'circle' }] },
      { say: 'ج', add: [{ type: 'part', id: 'p0', value: '7' }, { type: 'card', id: 'c', text: 'بطاقة' }], mark: [{ id: 'p0', style: 'glow' }, { id: 'p2', style: 'check' }], do: [{ verb: 'jump', id: f.id }, { verb: 'pulse', id: 'p1' }, { verb: 'spin', id: 'p2' }] },
      { say: 'د', add: on.slice(4, 12).map((o) => ({ type: 'part', on: o, x: 1 })), do: [{ verb: 'merge', id: 'p1', into: 'c' }] }, { say: 'هـ', remove: ['c'], do: [{ verb: 'exit', id: f.id }] }, { say: 'و', clear: true, add: [{ type: 'card', text: 'خلاص' }] },
    ] });
    assert.equal(scene.beats.length, 6, String(scene.dropped));
    for (const digits of ['arabic', 'latin']) {
      const le = { ctx, cw: 1100, ch: 680, scene, i: 0, phase: 'play', t: 0, hits: [], digits: () => digits, calm: () => false, sparkles: noop, askBadge: noop, last: 5, maths: noop }; const painter = new StagePainter(le);
      scene.beats.forEach((b, i) => { le.i = i; le.beat = b; for (const u of [0, 0.05, 0.2, 0.4, 0.6, 0.8, 1]) { le.t = u * 5; le.hits = []; painter.draw(ctx, u); assert.equal(depth, 0, `${f.shape}: a save without its restore`); } if (i === 1) assert.ok(le.hits.some((h) => h.stageId === 'p0'), 'a part can be pressed'); });
    }
  }
  assert.ok(drawn > 1000);
});
