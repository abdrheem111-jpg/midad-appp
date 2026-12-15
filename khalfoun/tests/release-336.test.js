import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, SCENE_KINDS } from '../src/core/live-scenes.js';
import { galtonDrop, choose } from '../src/core/teach-scenes.js';
import { newEscape, tryLock } from '../src/core/escape-room.js';
import { khalfounTools } from '../src/main/brain/tools.js';

const canvas = () => new Proxy({}, { get: (t, p) => (p in t ? t[p] : (...a) => { for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`bad number to ${String(p)}`); }), set: (t, p, v) => { t[p] = v; return true; } });

test('3.36: the Galton board drops the same balls for the same seed, and every ball lands in a bin', () => {
  const a = galtonDrop(6, 100, 3); const b = galtonDrop(6, 100, 3);
  assert.deepEqual(a.bins, b.bins);
  assert.equal(a.bins.reduce((x, y) => x + y, 0), 100);
  assert.equal(a.bins.length, 7);
  assert.equal(choose(6, 3), 20);
  const s = buildScene('galton', { rows: 8, balls: 150, seed: 2 });
  assert.ok(s.ok);
  assert.equal(s.beats.at(-1).state.dropped, 150);
  assert.ok(!buildScene('galton', { rows: 20 }).ok);
});

test('3.36: the mean is where the ruler balances; the sentence says which way it tilts, or that it already balances', () => {
  const s = buildScene('meanbeam', { values: [2, 3, 4, 11] });
  assert.equal(s.beats.at(-1).state.pivot, 5);
  assert.match(s.beats[1].say, /تميل لجهة الصغار/);
  const even = buildScene('meanbeam', { values: [4, 6, 8] });
  assert.match(even.beats[1].say, /بالضبط تتوازن/);
  assert.ok(!buildScene('meanbeam', { values: [3, 3] }).ok);
  assert.ok(!buildScene('meanbeam', { values: [1] }).ok);
});

test('3.36: the falaj tank fills along a straight line, and says when it is full', () => {
  const s = buildScene('falaj', { capacity: 1200, rate: 40, start: 200 });
  assert.equal(s.beats.at(-1).state.t, 25);
  assert.equal(s.beats.at(-1).state.level, 1200);
  const at = s.beats[1].state;
  assert.equal(at.level, 200 + 40 * at.t);
  assert.ok(!buildScene('falaj', { capacity: 100, rate: 0 }).ok);
  assert.ok(SCENE_KINDS.includes('falaj'));
});

test('3.36: the three new painters draw every beat without a bad number', async () => {
  const { LiveExplain } = await import('../src/renderer/live-explain.js');
  for (const [kind, data] of [['galton', { rows: 3, balls: 10 }], ['galton', { rows: 10, balls: 200 }], ['meanbeam', { values: [0, 100] }], ['meanbeam', { values: [5, 5, 7] }], ['falaj', { capacity: 10, rate: 10 }], ['falaj', { capacity: 99999, rate: 7, start: 3 }]]) {
    const s = buildScene(kind, data);
    assert.ok(s.ok, kind);
    const me = Object.create(LiveExplain.prototype);
    Object.assign(me, { cw: 900, ch: 470, k: 1, t: 1, digits: () => 'arabic', boxes: new Map(), scene: s, maths: () => ({ w: 10 }), confetti: () => {} });
    s.beats.forEach((b, i) => { me.i = i; for (const u of [0, 0.3, 0.7, 1]) me[me.painterOf(kind)](canvas(), u); });
  }
});

test('3.36: the Nizwa Fort escape room: four doors with checked answers, a hint after two wrong tries, a code at the end', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const g = newEscape(seed);
    assert.equal(g.locks.length, 4);
    for (const l of g.locks) assert.ok(Number.isInteger(l.answer) && l.answer > 0, l.q);
    assert.equal(g.code, g.locks.map((l) => l.answer % 10).join(''));
  }
  const g = newEscape(5);
  assert.match(tryLock(g, '-1').say, /جربوا/);
  assert.match(tryLock(g, '-1').say, /تلميح/);
  for (let i = 0; i < 3; i++) assert.ok(tryLock(g, String(g.locks[g.at].answer)).ok);
  const ar = String(g.locks[3].answer).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  const end = tryLock(g, ar);
  assert.ok(end.done);
  assert.match(end.say, new RegExp(g.code));
  assert.ok(!tryLock(g, '1').ok);
});

test('3.36: the escape_room tool runs a game for Claude', async () => {
  const ctx = { run: async () => ({ ok: true }), look: async () => ({}), find: async () => ({}), sleep: async () => {}, screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) }, ui: async () => ({}) };
  const t = Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x]));
  assert.ok((await t.escape_room.handler({ op: 'answer', answer: '3' })).isError);
  assert.match((await t.escape_room.handler({ op: 'start', seed: 9 })).content[0].text, /^بدأت اللعبة: ٤ أبواب\. البوابة الكبيرة/);
  const g = newEscape(9);
  assert.match((await t.escape_room.handler({ op: 'answer', answer: String(g.locks[0].answer) })).content[0].text, /انفتح البوابة الكبيرة/);
  assert.match((await t.escape_room.handler({ op: 'status' })).content[0].text, /الباب 2 من ٤/);
});
