import test from 'node:test';
import assert from 'node:assert/strict';
import { WAYS, WaysTracker, wayFromWords, wantsAnotherWay } from '../src/core/explain-ways.js';
import { HintLadder } from '../src/core/hint-ladder.js';
import { MISCONCEPTIONS, likelyMistakes } from '../src/core/misconceptions.js';
import { plantedError, ERROR_KINDS, seeded, frac } from '../src/core/find-the-error.js';
import { threeLevels, LEVEL_KINDS } from '../src/core/three-levels.js';
import { makeAnalogy, guardAnalogy, ANALOGIES } from '../src/core/omani-analogies.js';
import { buildScene, SCENE_KINDS, SCENE_NAMES } from '../src/core/live-scenes.js';
import { factorSplits, primeText } from '../src/core/teach-scenes.js';
import { khalfounTools } from '../src/main/brain/tools.js';

test('3.35: ten ways, never the same twice in a row, back to the concrete after two misses, up a rung after a success', () => {
  assert.equal(WAYS.length, 10);
  assert.equal(new Set(WAYS.map((w) => w.id)).size, 10);
  const t = new WaysTracker();
  const first = t.next('الكسور');
  t.record('الكسور', first.way.id, false);
  const second = t.next('الكسور');
  assert.notEqual(second.way.id, first.way.id);
  t.record('الكسور', second.way.id, false);
  const third = t.next('الكسور');
  assert.equal(third.rung, 'pictorial');
  assert.match(third.why, /مرتين/);
  t.record('الكسور', third.way.id, false);
  t.record('الكسور', t.next('الكسور').way.id, false);
  assert.equal(t.next('الكسور').rung, 'concrete');
  const u = new WaysTracker();
  u.record('النسبة', 'hands', true);
  assert.equal(u.next('النسبة').rung, 'pictorial');
  assert.equal(u.next('النسبة', { prefer: 'story' }).way.id, 'story');
  assert.equal(wayFromWords('اشرحها بقصة'), 'story');
  assert.equal(wayFromWords('خطوة خطوة لو سمحت'), 'steps');
  assert.equal(wayFromWords('ارسمها لهم'), 'picture');
  assert.ok(wantsAnotherWay('اشرحها بطريقة ثانية'));
  assert.ok(wantsAnotherWay('ما فهموا'));
  assert.ok(!wantsAnotherWay('كمل الدرس'));
});

test('3.35: the hint ladder climbs four rungs, stays on the last, starts over when solved, and can step back', () => {
  const h = new HintLadder();
  const q = 'حل 2x + 3 = 11';
  assert.deepEqual([1, 2, 3, 4, 4].map(() => h.next(q).step), [1, 2, 3, 4, 4]);
  h.solved(q);
  assert.equal(h.next(q).step, 1);
  h.next(q); h.next(q);
  assert.equal(h.back(q).step, 2);
});

test('3.35: «وين الغلط؟» plants one real mistake: the right answer checks, the wrong one differs, every kind', () => {
  for (const kind of ERROR_KINDS) {
    for (let s = 1; s <= 40; s++) {
      const r = plantedError({ kind, rand: seeded(s) });
      assert.ok(r, `${kind} ${s}`);
      assert.notEqual(r.answer, r.wrongAnswer, `${kind} ${s}`);
      assert.equal(r.right[0], r.wrong[0]);
      assert.notEqual(r.right[r.at], r.wrong[r.at]);
      assert.ok(r.mistake?.ar, kind);
    }
  }
  // the equations really solve: a·x + b = c with x the answer
  for (let s = 1; s <= 30; s++) {
    const r = plantedError({ kind: 'move_sign', rand: seeded(s) });
    const [, a, b, c] = r.question.match(/(\d+)x \+ (\d+) = (\d+)/).map(Number);
    assert.equal(a * Number(r.answer) + b, c);
  }
  assert.deepEqual(frac(6, -8), { n: -3, d: 4 });
  assert.equal(plantedError({ topic: 'fractions', rand: seeded(3) }).kind, 'add_tops_bottoms');
});

test('3.35: three levels of one exercise, with answers worked out exactly', () => {
  for (const kind of LEVEL_KINDS) {
    for (let s = 1; s <= 25; s++) {
      const L = threeLevels(kind, s);
      assert.deepEqual(L.map((l) => l.level), ['easy', 'medium', 'hard']);
      assert.deepEqual(L.map((l) => l.ar), ['سهل', 'متوسط', 'متقدم']);
    }
  }
  for (let s = 1; s <= 25; s++) {
    const hard = threeLevels('equation', s)[2];
    const [, a, b, c, d] = hard.q.match(/(\d+)x \+ (\d+) = (\d+)x \+ (-?\d+)/).map(Number);
    const x = Number(hard.answer.replace('x = ', ''));
    assert.equal(a * x + b, c * x + d);
  }
  assert.equal(threeLevels('nothing'), null);
});

test('3.35: an Omani analogy is said only when it keeps the lesson\'s numbers and says no wrong rule', () => {
  const ok = makeAnalogy('halwa_fractions', { n: 3, d: 8 });
  assert.ok(ok.ok, ok.problems.join());
  assert.match(ok.text, /3\/8/);
  assert.ok(!guardAnalogy('صحن فيه ٨ قطع وأكلنا ٣ وزدنا ٢', [3, 8]).ok);
  assert.ok(!guardAnalogy('صحن فيه ٨ قطع', [3, 8]).ok);
  assert.ok(!guardAnalogy('عشان نجمع الكسرين نجمع المقامات ٣ و٨', [3, 8]).ok);
  assert.ok(!makeAnalogy('halwa_fractions', { n: 3 }).ok);
  for (const a of ANALOGIES) {
    const vals = Object.fromEntries(a.vars.map((v, i) => [v, i + 2]));
    if (a.id === 'temperature') Object.assign(vals, { a: 5, b: 8, c: -3 });
    if (a.id === 'baisa_decimals') Object.assign(vals, { a: 0.25, b: 250 });
    if (a.id === 'trip_speed') Object.assign(vals, { d: 300, v: 100, t: 3 });
    assert.ok(makeAnalogy(a.id, vals).ok, a.id);
  }
  assert.ok(likelyMistakes('درس جمع الكسور').some((m) => m.id === 'add_tops_bottoms'));
  assert.ok(MISCONCEPTIONS.length >= 20);
});

test('3.35: the factor tree and the rounding lift are live scenes, checked like the others', async () => {
  assert.ok(SCENE_KINDS.includes('factors') && SCENE_KINDS.includes('rounding'));
  assert.equal(SCENE_NAMES.factors, 'شجرة العوامل');
  assert.deepEqual(factorSplits(72), [[72, 2, 36], [36, 2, 18], [18, 2, 9], [9, 3, 3]]);
  assert.equal(primeText(72), '2^3 × 3^2');
  assert.equal(primeText(97), '97');
  const tree = buildScene('factors', { n: 60 });
  assert.ok(tree.ok);
  assert.match(tree.beats.at(-1).say, /٦٠ = ٢ أس ٢ × ٣ × ٥/);
  assert.ok(!buildScene('factors', { n: 13 }).ok);
  const lift = buildScene('rounding', { value: 345, to: 10 });
  assert.equal(lift.beats.at(-1).state.target, 350);
  assert.equal(buildScene('rounding', { value: 344.9, to: 10 }).beats.at(-1).state.target, 340);
  assert.equal(buildScene('rounding', { value: 2.35, to: 0.1 }).beats.at(-1).state.target, 2.4);
  assert.ok(!buildScene('rounding', { value: 340, to: 10 }).ok);
  assert.ok(!buildScene('rounding', { value: 5, to: 7 }).ok);
  for (const s of [tree, lift]) for (const b of s.beats) { assert.ok(b.ms >= 600 && b.ms <= 9000); assert.ok(b.say.trim()); }
  // the painters draw every beat without a bad number (a canvas that only counts)
  const { LiveExplain } = await import('../src/renderer/live-explain.js');
  const ctx = new Proxy({}, { get: (t, p) => (p in t ? t[p] : (...a) => { for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`bad number to ${String(p)}`); }), set: (t, p, v) => { t[p] = v; return true; } });
  for (const s of [tree, lift, buildScene('rounding', { value: 2.35, to: 0.1 })]) {
    const me = Object.create(LiveExplain.prototype);
    Object.assign(me, { cw: 900, ch: 470, k: 1, t: 1, digits: () => 'arabic', boxes: new Map(), scene: s, maths: () => ({ w: 10 }), confetti: () => {} });
    s.beats.forEach((b, i) => { me.i = i; for (const u of [0, 0.5, 1]) me[me.painterOf(s.kind)](ctx, u); });
  }
});

test('3.35: the teaching tools answer Claude in plain steps', async () => {
  const ctx = { run: async () => ({ ok: true }), look: async () => ({}), find: async () => ({}), sleep: async () => {}, screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) }, ui: async () => ({}) };
  const t = Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x]));
  const w1 = (await t.explain_another_way.handler({ topic: 'جمع الكسور' })).content[0].text;
  assert.match(w1, /^الطريقة: /);
  assert.match(w1, /أغلاط شائعة/);
  const w2 = (await t.explain_another_way.handler({ topic: 'جمع الكسور', prefer: 'بقصة' })).content[0].text;
  assert.match(w2, /بقصة/);
  assert.match((await t.hint.handler({ question: 'q' })).content[0].text, /درجة التلميح 1 من 4/);
  assert.match((await t.hint.handler({ question: 'q' })).content[0].text, /درجة التلميح 2 من 4/);
  const e = (await t.find_the_error.handler({ kind: 'order_ops', seed: 5 })).content[0].text;
  assert.match(e, /الغلط في الخطوة 2/);
  assert.equal(e, (await t.find_the_error.handler({ kind: 'order_ops', seed: 5 })).content[0].text);
  assert.match((await t.three_levels.handler({ kind: 'percent', seed: 2 })).content[0].text, /^سهل: .*\nمتوسط: .*\nمتقدم: /);
  assert.match((await t.omani_analogy.handler({ id: 'dates_rows', values: { a: 3, b: 4 } })).content[0].text, /^سليم/);
  assert.ok((await t.omani_analogy.handler({ text: 'نضرب الأسس ٢ و٣', numbers: [2, 3] })).isError);
});
