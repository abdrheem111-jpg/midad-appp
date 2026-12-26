// The review of 5.12, «is the maths right»: what the teacher says or types goes the app's road
// (mathCommand → toEngine → solver.py → the typeset line) and the answer and the lines are the book's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mathsEngine, skipMaths } from './fixtures/maths-engine.mjs';
import { mathCommand } from '../src/core/spoken-math.js';
import { toEngine } from '../src/core/math-input.js';
import { parseDisplay, mathPlain } from '../src/core/math-layout.js';
import { calculate } from '../src/core/calc.js';

const engine = mathsEngine();
test.after(() => engine.close());
const opts = { skip: skipMaths, timeout: 180000 };
/** The sentence as the fast road takes it; `task: text` straight to the engine (Claude's tool, a check). */
const ask = async (said, task) => { const mc = task ? { task, expr: said } : mathCommand(said); assert.ok(mc, `not read as maths: ${said}`); return engine.solve(mc.task, mc.expr); };
/** A line as the class reads it on the board. */
const shown = (line) => { const p = parseDisplay(line); assert.ok(p.ok, `not typeset: ${line}`); return mathPlain(line, { digits: 'latin' }); };

// ------------------------------------------------------------------ MATHS-3 numbers written the school way

test('review MATHS-3: a mixed number, a fraction divided by a fraction, «1,500» and a decimal comma', opts, async () => {
  for (const [said, answer] of [
    ['احسب ٣ ١/٢ + ١ ١/٤', '19/4 ≈ 4.75'], ['احسب ١/٢ ÷ ١/٤', '2'], ['احسب 1,500 + 500', '2000'], ['حل س − ١ ١/٢ = ٣', 'x = 9/2 ≈ 4.5'],
    ['احسب 1,234,567 + 1', '1234568'], ['احسب ٤ ÷ ١/٢', '8'], ['احسب ٣ ١/٢ ÷ ١ ٣/٤', '2'],
    ['احسب ٢/٣ × ١/٢ ÷ ١/٤', '4/3 ≈ 1.333'], ['احسب ٥/٦ ÷ ٥', '1/6 ≈ 0.167'], ['حل س ÷ ١/٢ = ٦', 'x = 3'], ['حل ٢ ١/٢ س = ٥', 'x = 2'],
  ]) { const r = await ask(said); assert.equal(r.ok, true, `${said}: ${r.error} ${r.detail}`); assert.equal(r.answer, answer, said); }
  for (const [said, answer] of [['٢،٥ × ٤', '10'], ['١٬٥٠٠ + ٥٠٠', '2000'], ['1,500.75 + 0.25', '1501'], ['٢٠ ÷ ٤ × ٥', '25']]) assert.equal((await ask(said, 'evaluate')).answer, answer, said);
  const check = await ask('س = ٢ ١/٢ | ٢س = ٥', 'check');
  assert.equal(check.correct, true, 'a pupil\'s right answer is right');
  // letters: the fraction bar first, then ÷; a number with its letter is one thing after ÷
  assert.equal((await ask('٦س² ÷ ٢س', 'simplify')).answer.split(' ')[0], '3x');
  assert.match((await ask('(س/٢) ÷ س/٣', 'simplify')).answer, /^3\/2/);
  // a system keeps its comma
  assert.equal((await ask('س+ص=٣،٢س-ص=٣', 'solve')).answer, 'x = 2، y = 1');
  assert.equal((await ask('x + y = 1,500, x - y = 500', 'solve')).answer, 'x = 1000، y = 500');
});

test('review MATHS-3: the board shows the mixed number as it was written', opts, async () => {
  const r = await ask('احسب ٣ ١/٢ + ١ ١/٤');
  const t = parseDisplay(r.steps[0].expr).tree;
  assert.equal(t.t, 'sum'); assert.equal(t.kids.length, 2);
  for (const k of t.kids) { assert.equal(k.mixed, true, 'a whole beside a stacked fraction, not «31/2»'); assert.deepEqual([k.kids[0].t, k.kids[1].t], ['num', 'frac']); }
  assert.equal(shown(r.steps[0].expr), '3 1/2 + 1 1/4');
});

test('review MATHS-3: what can be read in two ways is refused, so Claude reads the sentence', () => {
  for (const t of ['١،٥٠٠ + ٢', '(٢،٥) + (١،٣)', '1,2,3', '٣ ٤', '٣ ٥/٤', '1/2/1/4', '٦ ÷ ٢(س + ١)', '٢^٣ ١/٢', '٣٫٥ ١/٢', '٦ ÷ ١/٢/٣']) assert.equal(toEngine(t).ok, false, t);
  assert.equal(toEngine('٠،٥ + ١').expr, '0.5 + 1');
});

test('review MATHS-3: a list is never an answer', opts, async () => {
  for (const t of ['1, 2', '٢ ، ٥ × ٤', 'x, y']) assert.equal((await ask(t, 'evaluate')).ok, false, t);
});

test('review MATHS-3: his own arithmetic («كم …») reads ÷ and the mixed number the same way', () => {
  assert.equal(calculate('كم ١/٢ ÷ ١/٤').value, 2); assert.equal(calculate('كم ٤ ÷ ١/٢').value, 8);
  assert.equal(calculate('كم ٣ ١/٢ + ١ ١/٤').value, 4.75); assert.equal(calculate('كم ٢٠ ÷ ٤ × ٥').value, 25);
  assert.equal(calculate('كم 1,500 + 500').value, 2000);
});
