// Khalfoun 3.16: live explanations. The pure timelines (core/live-scenes.js): an equation on a
// balance driven by the real solver steps, and the other scene kinds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSide, parseLine, balanceScene, linearSteps, buildScene, layoutBalance, termText, SCENE_KINDS, SCENE_NAMES, sideValue } from '../src/core/live-scenes.js';
import { ANIMATIONS } from '../src/renderer/animations.js';

// the solver's own output (src/main/math/solver.py, run through the engine on 2026-12-09)
const SYMPY = {
  '2x+3=11': [['2x + 3 = 11', 'المسألة'], ['2x = 11 - 3', 'نطرح 3 من الطرفين'], ['2x = 8', 'نبسّط'], ['x = 8 / 2', 'نقسم الطرفين على 2'], ['x = 4', 'الحل']],
  '5x-2=3x+6': [['5x - 2 = 3x + 6', 'المسألة'], ['2x - 2 = 6', 'نطرح 3x من الطرفين'], ['2x = 6 + 2', 'نضيف 2 للطرفين'], ['2x = 8', 'نبسّط'], ['x = 8 / 2', 'نقسم الطرفين على 2'], ['x = 4', 'الحل']],
  '3x=12-x': [['3x = 12 - x', 'المسألة'], ['4x = 12', 'نضيف x للطرفين'], ['x = 12 / 4', 'نقسم الطرفين على 4'], ['x = 3', 'الحل']],
  '2(x+1)=10': [['2(x + 1) = 10', 'المسألة'], ['2x + 2 = 10', 'نفك الأقواس ونرتّب'], ['2x = 10 - 2', 'نطرح 2 من الطرفين'], ['2x = 8', 'نبسّط'], ['x = 8 / 2', 'نقسم الطرفين على 2'], ['x = 4', 'الحل']],
  'x/2+1=4': [['x/2 + 1 = 4', 'المسألة'], ['x + 2 = 8', 'نضرب الطرفين في 2 عشان نتخلص من الكسور'], ['x = 8 - 2', 'نطرح 2 من الطرفين'], ['x = 6', 'الحل']],
  '7-2x=1': [['7 - 2x = 1', 'المسألة'], ['-2x = 1 - 7', 'نطرح 7 من الطرفين'], ['-2x = -6', 'نبسّط'], ['x = -6 / (-2)', 'نقسم الطرفين على -2'], ['x = 3', 'الحل']],
  '2x+2y+2=0': [['2x + 2y + 2 = 0', 'المسألة'], ['x = -y - 1', 'نعزل x (الحروف الثانية نعاملها مثل الأعداد)']],
  '3x+4=2': [['3x + 4 = 2', 'المسألة'], ['3x = 2 - 4', 'نطرح 4 من الطرفين'], ['3x = -2', 'نبسّط'], ['x = -2 / 3', 'نقسم الطرفين على 3'], ['x = -2/3 ≈ -0.667', 'الحل']],
};
const steps = (k) => SYMPY[k].map(([expr, why]) => ({ expr, why }));
const ops = (s) => s.beats.map((b) => b.op);
const at = (tiles, vals) => tiles.reduce((n, t) => n + t.c * (t.v ? vals[t.v] : 1), 0);

test('a side of the equation as signed terms (the solver\'s plain form and the teacher\'s Arabic)', () => {
  assert.deepEqual(parseSide('2x + 3').map(({ c, v }) => [c, v]), [[2, 'x'], [3, '']]);
  assert.deepEqual(parseSide('11 - 3').map(({ c, v }) => [c, v]), [[11, ''], [-3, '']]);
  assert.deepEqual(parseSide('-x').map(({ c, v }) => [c, v]), [[-1, 'x']]);
  assert.deepEqual(parseSide('٢س + ٣').map(({ c, v }) => [c, v]), [[2, 'x'], [3, '']]);
  assert.deepEqual(parseSide('−٢ص − ١').map(({ c, v }) => [c, v]), [[-2, 'y'], [-1, '']]);
  const q = parseSide('8 / 2');
  assert.equal(q.length, 1); assert.equal(q[0].c, 4); assert.equal(q[0].text, '8/2');
  assert.equal(parseSide('-6 / (-2)')[0].c, 3);
  assert.equal(parseSide('-2/3 ≈ -0.667')[0].c, -2 / 3);
  assert.equal(parseSide('x/2')[0].c, 0.5);
  assert.equal(parseSide('x/2')[0].v, 'x');
  assert.equal(parseSide('2(x + 1)'), null, 'brackets: not tiles');
  assert.equal(parseSide('x^2 + 1'), null, 'not linear');
  assert.equal(parseLine('2x + 3 = 11').right[0].c, 11);
  assert.equal(parseLine('x > 3'), null);
});

test('the balance scene of 2x + 3 = 11 follows the solver: show, carry «+3» across, merge, divide, the answer', () => {
  const s = balanceScene({ steps: steps('2x+3=11') });
  assert.ok(s.ok);
  assert.deepEqual(ops(s), ['show', 'move', 'merge', 'divide', 'merge', 'done']);
  const mv = s.beats[1];
  assert.equal(mv.from, 'L'); assert.equal(mv.to, 'R');
  assert.equal(mv.before.c, 3); assert.equal(mv.after.c, -3, 'the sign flips when it crosses «=»');
  assert.ok(mv.ask, 'the first move asks the class where it goes');
  const moved = s.beats[0].state.left.find((t) => t.c === 3);
  assert.equal(mv.tile, moved.id, 'the carried tile keeps its id');
  assert.ok(mv.state.right.some((t) => t.id === moved.id && t.c === -3));
  const end = s.beats.at(-1).state;
  assert.deepEqual(end.left.map(({ c, v }) => [c, v]), [[1, 'x']]);
  assert.deepEqual(end.right.map(({ c, v }) => [c, v]), [[4, '']]);
  assert.match(s.beats.at(-1).say, /س = ٤/);
  assert.equal(s.beats[3].k, 2, 'divided into two equal groups');
});

test('5x − 2 = 3x + 6: the solver\'s one line becomes a carry (3x leaves the right) and a merge', () => {
  const s = balanceScene({ steps: steps('5x-2=3x+6') });
  assert.deepEqual(ops(s), ['show', 'move', 'merge', 'move', 'merge', 'divide', 'merge', 'done']);
  assert.equal(s.beats[1].from, 'R'); assert.equal(s.beats[1].before.c, 3); assert.equal(s.beats[1].before.v, 'x');
  assert.equal(s.beats[3].from, 'L'); assert.equal(s.beats[3].after.c, 2);
  assert.ok(!s.beats[3].ask, 'only the first move waits for the class');
});

test('every state of every balance stays a true equation (the beam is fair)', () => {
  for (const k of Object.keys(SYMPY)) {
    const s = balanceScene({ steps: steps(k) });
    assert.ok(s.ok, k);
    for (const vals of [{ x: 4, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }, { x: -2 / 3, y: 0 }, { x: -3, y: 2 }]) {
      const first = s.beats[0].state;
      if (first.left.some((t) => t.raw) || first.right.some((t) => t.raw)) continue;
      const ok0 = Math.abs(at(first.left, vals) - at(first.right, vals)) < 1e-9;
      for (const b of s.beats) {
        if (b.state.left.some((t) => t.raw) || b.state.right.some((t) => t.raw)) continue;
        const ok = Math.abs(at(b.state.left, vals) - at(b.state.right, vals)) < 1e-9;
        assert.equal(ok, ok0, `${k} beat ${b.op} at ${JSON.stringify(vals)}`);
      }
    }
  }
});

test('brackets, fractions and a negative coefficient: rewrite, multiply, divide by −2', () => {
  assert.deepEqual(ops(balanceScene({ steps: steps('2(x+1)=10') })).slice(0, 3), ['show', 'rewrite', 'move']);
  const half = balanceScene({ steps: steps('x/2+1=4') });
  assert.equal(half.beats[1].op, 'scale'); assert.equal(half.beats[1].k, 2);
  const neg = balanceScene({ steps: steps('7-2x=1') });
  const d = neg.beats.find((b) => b.op === 'divide');
  assert.equal(d.k, -2);
  assert.deepEqual(neg.beats.at(-1).state.right.map((t) => t.c), [3]);
});

test('2x + 2y + 2 = 0 (the video): the solver jumps, so the exact same solving is shown term by term', () => {
  const s = balanceScene({ steps: steps('2x+2y+2=0') });
  assert.ok(!ops(s).includes('rewrite'), ops(s).join(','));
  const moves = s.beats.filter((b) => b.op === 'move');
  assert.equal(moves[0].before.c, 2); assert.equal(moves[0].before.v, '', 'the «+2» goes first, as in the video');
  assert.equal(moves[0].after.c, -2);
  const afterFirst = moves[0].state;
  assert.deepEqual(afterFirst.right.map(({ c, v }) => [c, v]), [[-2, '']], 'it lands on the 0 and replaces it: 2x + 2y = −2');
  const end = s.beats.at(-1).state;
  assert.deepEqual(end.left.map(({ c, v }) => [c, v]), [[1, 'x']]);
  assert.deepEqual(end.right.map(({ c, v }) => [c, v]).sort(), [[-1, ''], [-1, 'y']].sort());
});

test('the offline solver writes the same lines as SymPy for linear equations', () => {
  assert.deepEqual(linearSteps('2x+3=11').map((s) => s.expr), SYMPY['2x+3=11'].map(([e]) => e));
  assert.deepEqual(linearSteps('٢س + ٣ = ١١').map((s) => s.expr), SYMPY['2x+3=11'].map(([e]) => e));
  assert.deepEqual(linearSteps('3x+4=2').map((s) => s.expr).slice(0, 4), SYMPY['3x+4=2'].map(([e]) => e).slice(0, 4));
  assert.equal(linearSteps('3x+4=2').at(-1).expr, 'x = -2/3');
  assert.equal(linearSteps('x^2=4'), null);
  const s = balanceScene({ equation: '٢س + ٣ = ١١' });
  assert.ok(s.ok);
  assert.deepEqual(ops(s), ops(balanceScene({ steps: steps('2x+3=11') })));
});

test('the beam layout: right to left like the book, «=» on the pivot, nothing overlaps', () => {
  const s = balanceScene({ steps: steps('5x-2=3x+6') });
  const st = s.beats[0].state;
  const measure = (t) => 30 + String(t).length * 18;
  const L = layoutBalance(st, { measure, dir: 'rtl', gap: 20 });
  const left = L.items.filter((i) => i.side === 'L'); const right = L.items.filter((i) => i.side === 'R');
  assert.ok(left.every((i) => i.x > 0), 'the first side is on the right in rtl');
  assert.ok(right.every((i) => i.x < 0));
  assert.ok(left[0].x > left[1].x, 'the first term is the outermost (read first, from the right)');
  assert.ok(right[0].x > right[1].x, 'the right side starts next to «=»');
  const all = [...L.items].sort((a, b) => a.x - b.x);
  for (let i = 1; i < all.length; i += 1) assert.ok(all[i].x - all[i].w / 2 >= all[i - 1].x + all[i - 1].w / 2 - 1e-6, 'tiles overlap');
  const ltr = layoutBalance(st, { measure, dir: 'ltr', gap: 20 });
  assert.ok(ltr.items.filter((i) => i.side === 'L').every((i) => i.x < 0));
  assert.equal(termText({ c: -3, v: '' }, { first: false }), '3');
  assert.equal(termText({ c: -3, v: '' }, { first: true }), '-3');
  assert.equal(termText({ c: 1, v: 'x' }, { signed: true }), '+x');
  assert.equal(termText({ c: -1, v: 'y' }, { first: true }), '-y');
});

test('a sum on each side: sideValue', () => {
  assert.equal(sideValue(parseSide('2x + 3'), { x: 4 }), 11);
});

const SCENES = {
  fraction: { n: 3, d: 4 },
  array: { rows: 3, cols: 4 },
  numberline: { start: 5, steps: [-8] },
  place: { n: 345 },
  percent: { p: 25, of: 80 },
  area: { shape: 'parallelogram', b: 6, h: 4 },
  story: { actors: ['أحمد', 'سالم'], item: 'تمرات', start: 5, events: [{ op: 'give', n: 2, to: 1 }] },
};

test('eight scene kinds, each named in Arabic', () => {
  assert.deepEqual(SCENE_KINDS.slice(0, 8), ['balance', 'fraction', 'array', 'numberline', 'place', 'percent', 'area', 'story']);
  for (const k of SCENE_KINDS) assert.ok(SCENE_NAMES[k], k);
});

test('every scene: beats with time, short Omani lines, Arabic digits, and only moves Khalfoun has', () => {
  const all = { balance: { equation: '2x+3=11' }, ...SCENES };
  for (const [kind, data] of Object.entries(all)) {
    const s = buildScene(kind, data);
    assert.ok(s.ok, `${kind}: ${s.error}`);
    assert.ok(s.beats.length >= 3, kind);
    assert.ok(s.title, kind);
    for (const b of s.beats) {
      assert.ok(b.ms > 0 && b.ms <= 8000, `${kind} ${b.op} ms ${b.ms}`);
      assert.ok(b.state && typeof b.state === 'object', `${kind} ${b.op} state`);
      if (b.say) { assert.ok(b.say.length <= 140, `${kind}: too long «${b.say}»`); assert.doesNotMatch(b.say, /[0-9]/, `${kind}: Latin digits in «${b.say}»`); }
      for (const a of [b.anim, b.react?.anim].filter(Boolean)) assert.ok(ANIMATIONS[a], `${kind}: no animation «${a}»`);
    }
    assert.ok(s.beats.some((b) => b.ask), `${kind}: no moment for the class to guess`);
    const latin = buildScene(kind, data, { digits: 'latin' });
    assert.ok(latin.beats.some((b) => /[0-9]/.test(b.say || '')), `${kind}: latin digits ignored`);
  }
});

test('fractions with khubz: cut into equal pieces, share; same-denominator addition fills a plate', () => {
  const s = buildScene('fraction', { n: 3, d: 4 });
  assert.ok(ops(s).includes('cut') && ops(s).includes('share'));
  assert.equal(s.beats.at(-1).state.taken, 3);
  assert.equal(s.beats.at(-1).state.d, 4);
  const add = buildScene('fraction', { n: 1, d: 5, add: 2 });
  assert.equal(add.beats.at(-1).state.combined, 1);
  assert.match(add.beats.at(-1).say, /٣/);
  assert.equal(buildScene('fraction', { n: 1, d: 0 }).ok, false);
  assert.equal(buildScene('fraction', { n: 1, d: 40 }).ok, false);
});

test('dates in rows: one row per beat with skip counting, then turned round (same total)', () => {
  const s = buildScene('array', { rows: 3, cols: 4 });
  assert.equal(s.beats.filter((b) => b.op === 'row').length, 3);
  assert.match(s.beats.filter((b) => b.op === 'row')[2].say, /١٢/);
  assert.equal(s.beats.at(-1).state.rotated, 1);
  assert.equal(buildScene('array', { rows: 30, cols: 4 }).ok, false);
});

test('the number line: hops one by one; going below zero makes the helper shiver', () => {
  const s = buildScene('numberline', { start: 5, steps: [-8] });
  assert.equal(s.beats.at(-1).state.pos, -3);
  assert.ok(s.beats.some((b) => b.surprise === 'cold'));
  assert.equal(s.beats.find((b) => b.surprise === 'cold').react.anim, 'shiver');
  const up = buildScene('numberline', { start: -3, steps: [7] });
  assert.equal(up.beats.at(-1).state.pos, 4);
  assert.ok(up.beats[0].state.min <= -3 && up.beats[0].state.max >= 4);
});

test('place value with bundles, percent with a dallah, area by cutting, a story in a think bubble', () => {
  const p = buildScene('place', { n: 345 }).beats.at(-1);
  assert.deepEqual([p.state.h, p.state.t, p.state.o], [3, 4, 5]);
  assert.match(p.say, /٣٠٠/);
  const g = buildScene('percent', { p: 25, of: 80 }).beats.at(-1);
  assert.equal(g.state.level, 0.25); assert.match(g.say, /٢٠/);
  const a = buildScene('area', { shape: 'parallelogram', b: 6, h: 4 });
  assert.ok(ops(a).includes('cut') && ops(a).includes('slide'));
  assert.match(a.beats.at(-1).say, /٢٤/);
  assert.match(buildScene('area', { shape: 'triangle', b: 6, h: 4 }).beats.at(-1).say, /١٢/);
  assert.equal(buildScene('area', { shape: 'rect', b: 5, h: 3 }).beats.at(-1).state.filled, 3);
  const st = buildScene('story', SCENES.story);
  assert.deepEqual(st.beats.at(-1).state.counts, [3, 2]);
  assert.match(st.beats.at(-1).say, /٥ − ٢ = ٣/);
  const eat = buildScene('story', { actors: ['مريم'], item: 'حلاوه', start: 8, events: [{ op: 'eat', n: 3 }] });
  assert.deepEqual(eat.beats.at(-1).state.counts, [5]);
});

test('reduced effects: no slips or other surprises', () => {
  const s = buildScene('balance', { equation: '5x-2=3x+6' });
  assert.ok(s.beats.some((b) => b.surprise));
  const calm = buildScene('balance', { equation: '5x-2=3x+6' }, { calm: true });
  assert.ok(!calm.beats.some((b) => b.surprise));
  assert.ok(!buildScene('numberline', { start: 5, steps: [-8] }, { calm: true }).beats.some((b) => b.surprise));
});

test('unknown kinds and bad data are refused, not drawn', () => {
  assert.equal(buildScene('magic', {}).ok, false);
  assert.equal(buildScene('balance', { equation: 'x^2 = 4' }).ok, false);
  assert.equal(buildScene('place', { n: 5000 }).ok, false);
  assert.equal(buildScene('numberline', { start: 0, steps: [] }).ok, false);
  assert.equal(buildScene('percent', { p: 140 }).ok, false);
});

test('tile ids are unique in every state, and a tile that only slides keeps its id', () => {
  for (const k of Object.keys(SYMPY)) {
    const s = balanceScene({ steps: steps(k) });
    for (const b of s.beats) {
      const ids = [...b.state.left, ...b.state.right].map((t) => t.id);
      assert.equal(new Set(ids).size, ids.length, `${k} ${b.op}: ${ids}`);
      assert.ok(ids.every((id) => /^t\d+$/.test(id)), `${k} ${b.op}: ${ids}`);
    }
  }
  const v = balanceScene({ equation: '2x+2y+2=0' });
  const x0 = v.beats[0].state.left[0].id;
  assert.equal(v.beats.at(-1).state.left[0].id, x0, 'the x tile is the same tile from start to end');
});
