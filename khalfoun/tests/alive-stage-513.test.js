// 5.13 «خلفون حي»: the living teacher with no screen. He plays whole explanations here; what is checked is
// what an eye would mind: a hand off its thing, something that never arrived, standing on what is read, a
// step that acts far longer than it talks, a tool left behind, and the wrong meaning at the wrong word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rehearse } from '../src/core/alive/rehearse.js';
import { crownAnswers, named, planBeat, newMemory, freshStep, boxesOf, placeOn, LEVELS } from '../src/core/alive/director.js';
import { MOVES } from '../src/core/alive/moves/index.js';
import { checkMove } from '../src/core/alive/check.js';
import { Act, createPlayer } from '../src/core/alive/act.js';
import { equationScene, perform } from '../src/core/alive/solve.js';
import { resolveAct, LIVING_RULES, ACT_GUIDE } from '../src/core/alive/brief.js';
import { ENTER, SAY, TALK, touch } from '../src/core/alive/teach.js';
import { buildStageScene } from '../src/core/stage-script.js';
import { LESSONS, lessonScript } from '../src/core/stage-lessons.js';
import { layout, parseDisplay } from '../src/core/math-layout.js';

const box = (src, o) => layout(parseDisplay(src).tree, o);
const script = (beats, o = {}) => ({ title: 'درس', subject: 'math', beats, ...o });
const did = (r, i) => r.steps.filter((s) => !s.ask)[i].did;

test('living: every maths move plays with no broken body and no floating hand', () => { assert.ok(MOVES.length >= 50); for (const m of MOVES) assert.deepEqual(checkMove(m.id, { box }).problems, [], m.id); });

test('living: every ready lesson is acted out with nothing for the eye to mind, both directions', () => {
  for (const key of Object.keys(LESSONS)) for (const rtl of [true, false]) { const r = rehearse(lessonScript(key), { box, rtl }); assert.ok(r.ok, key); assert.deepEqual(r.problems, [], `${key} ${rtl ? 'rtl' : 'ltr'}`); }
});

test('living: every meaning his hands know ends at rest and stays near his body', () => {
  for (const [g, f] of Object.entries(SAY)) {
    const s = new Act({ box, dir: 'rtl', seed: 3, x: -300 }); f(s, 'L', g === 'slope' ? -1 : 3); const end = s.t; assert.ok(end > 0.4 && end < 2.4, `${g} lasts ${end.toFixed(1)}s`); const pl = createPlayer(s); let r; for (let t = 0; t < end + 0.7; t += 1 / 30) { r = pl.step(1 / 30); const n = [...r.frame.grip.R, ...r.frame.grip.L, ...r.frame.head.c]; assert.ok(n.every(Number.isFinite), g); }
    for (const k of ['R', 'L']) assert.ok(r.frame.grip[k][1] < 130, `${g}: hand ${k} is down again`);
  }
  assert.ok(TALK.length >= 5);
});

test('living: the meaning of the line picks the movement', () => {
  const r = rehearse(script([
    { say: 'عندنا ٣ تفاحات و٤ موزات.', add: [{ id: 'a', type: 'card', text: '٣ تفاحات' }, { id: 'b', type: 'card', text: '٤ موزات' }] },
    { say: 'نجمعهم مع بعض، يطلعوا سبعة.', add: [{ id: 'c', type: 'math', text: '3 + 4 = 7' }] },
    { say: 'لكن ٧ ما تساوي ٨.', add: [{ id: 'd', type: 'math', text: '7 ≠ 8' }] },
    { say: 'ونمشي يمين على الخط.', add: [{ id: 'e', type: 'note', text: 'خطوة' }] },
  ]), { box });
  assert.deepEqual(r.problems, []); assert.ok(did(r, 1).includes('say_gather')); assert.ok(did(r, 2).includes('say_unequal')); assert.ok(!did(r, 2).includes('say_equal')); assert.ok(did(r, 3).includes('say_right'));
});

test('living: beside something sacred or sad nothing is thrown, blown or danced', () => {
  const loud = ['toss_up', 'blow_up', 'dart', 'lasso', 'whistle', 'from_cap', 'catch_drop', 'clap_in', 'clap_all', 'deal', 'seed', 'snap', 'stomp_up', 'blow_away', 'pull_rope'];
  for (const seed of [1, 2, 3, 4, 5, 6]) { const r = rehearse(script([{ say: 'أركان الإيمان ستة، أولها الإيمان بالله.', add: [{ id: 't', type: 'title', text: 'أركان الإيمان' }, { id: 'l', type: 'list', slots: 6 }, { id: 'l1', type: 'item', in: 'l', text: 'الإيمان بالله' }] }, { say: 'ثم الإيمان بالملائكة.', add: [{ id: 'l2', type: 'item', in: 'l', text: 'الملائكة' }] }, { say: 'والكتب والرسل.', add: [{ id: 'l3', type: 'item', in: 'l', text: 'الكتب' }, { id: 'l4', type: 'item', in: 'l', text: 'الرسل' }] }, { say: 'وهذي بطاقة نتذكر فيها.', add: [{ id: 'k', type: 'icon', icon: '📿', text: 'نتذكر' }] }], { subject: 'islamic' }), { box, seed }); assert.deepEqual(r.steps.flatMap((s) => s.did).filter((d) => loud.includes(d)), []); }
});

test('living: he points at a thing when he names it, at the right copy, and not at a word that stands twice', () => {
  const items = new Map([['a', { id: 'a', type: 'card', text: 'النواة' }], ['b', { id: 'b', type: 'card', text: 'الجدار الخلوي' }], ['w1', { id: 'w1', type: 'word', in: 's1', text: 'الأسد' }], ['w2', { id: 'w2', type: 'word', in: 's2', text: 'الأسد' }]]);
  assert.deepEqual(named('أول شي النواة، وبعدها الجدار الخلوي.', items).map((h) => h.q.id), ['a', 'b']); assert.deepEqual(named('نشوف الأسد هنا', items), []); assert.deepEqual(named('نشوف الأسد هنا', items, { focus: { id: 's2', type: 'sentence' } }).map((h) => h.q.id), ['w2']); assert.deepEqual(named('كلام ثاني', items), []);
});

test('living: the answer gets his pen once, and only when nobody marked it', () => {
  const s = buildStageScene(script([{ say: 'كم؟', add: [{ id: 'q', type: 'math', text: '6 × 7' }] }, { ask: 'كم يطلع؟', say: 'يطلع ٤٢.', add: [{ id: 'r', type: 'math', text: '6 × 7 = 42' }] }, { say: 'خلصنا.', add: [{ id: 'z', type: 'label', text: 'أحسنتم' }] }])); const c = crownAnswers(s);
  assert.equal(c.beats[1].marked[0].id, 'r'); assert.equal(c.beats[1].state.marks.r, c.beats[1].marked[0].style); assert.ok(!s.beats[1].marked.length, 'the scene that came in is untouched'); assert.equal(c.beats[2].state.marks.r, c.beats[1].marked[0].style, 'the mark stays');
  const own = buildStageScene(script([{ say: 'كم؟', add: [{ id: 'q', type: 'math', text: '6 × 7' }] }, { ask: 'كم يطلع؟', say: 'يطلع ٤٢.', add: [{ id: 'r', type: 'math', text: '6 × 7 = 42' }], mark: [{ id: 'r', style: 'check' }] }])); assert.equal(crownAnswers(own).beats[1].marked.length, 1);
});

test('living: a new step cuts in and nothing of the old one stays on the screen', () => {
  const P = placeOn(1174, 560); const s = new Act({ box, dir: 'rtl', seed: 4, x: P.side * (P.W / 2 - 90) }); s.o.bound = P.W / 2 - 62; const T = { items: new Map(), ghost: (it) => s.ghost(it.id, it) }; touch(s, T, { id: 'x', x: 200, y: 260, w: 90, h: 60 }); assert.ok(T.stick); const pl = createPlayer(s); pl.step(0.3); freshStep(s, pl.t); for (let t = 0; t < 1; t += 1 / 30) pl.step(1 / 30); const left = pl.step(1 / 30).things.filter((q) => q.kind !== 'none' && (q.op ?? 1) > 0.02); assert.deepEqual(left.map((q) => q.kind), []);
});

test('living: light motion does less, and off does nothing', () => {
  const S = lessonScript(Object.keys(LESSONS)[0]); const full = rehearse(S, { box }); const calm = rehearse(S, { box, level: LEVELS.calm }); const n = (r) => r.steps.reduce((m, q) => m + q.did.length, 0); assert.ok(n(calm) <= n(full)); assert.ok(!calm.steps.some((q) => q.did.some((d) => ENTER.find((a) => a.id === d)?.energy === 3))); assert.equal(planBeat(new Act({ box }), { beat: { say: 'س' }, items: new Map(), W: 900, H: 500, level: 0 }, newMemory()).why, 'off');
});

test('living: he solves equations with his own hands and the right answer', () => {
  for (const [eq, x] of [['3x+5=20', '5'], ['2x-7=5x+2', '-3'], ['4(x-1)=12', '4'], ['x/3=6', '18']]) { const s = equationScene({ equation: eq }, { box }); assert.ok(s?.beats?.length, eq); assert.match(JSON.stringify(s.beats.at(-1)).replace(/[−–]/g, '-').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)), new RegExp(`${x}(?!\\d)`), eq); for (const b of s.beats) if (b.act) perform(new Act({ box, dir: 'rtl', digits: 'arabic', seed: 5 }), b.act); }
  assert.equal(resolveAct({ id: 'nope' }).move, null); assert.ok(LIVING_RULES.length < 900); assert.match(ACT_GUIDE, /arrive_pull_rope/);
});

test('living: a grid with no names on top is a net of squares, and bars keep their feet when one joins', () => {
  const s = buildStageScene(script([{ say: 'هذي الشبكة.', add: [{ id: 'g', type: 'table', cols: ['', '', ''] }, { id: 'g1', type: 'row', in: 'g', cells: ['', '1', ''] }] }])); assert.ok(s.ok); assert.equal(s.beats[0].state.objs.g.grid, true); assert.deepEqual(s.dropped || [], []);
  const P = placeOn(1174, 560); assert.ok(boxesOf(s.beats[0].state, new Map(), P).size === 0);
});
