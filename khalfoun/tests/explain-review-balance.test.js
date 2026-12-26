// The review of 5.12, EXPLAIN-5 / MATHS-7: equations with no solution, or that every number solves, on the balance;
// and the lines written without the maths engine are true ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, linearSteps, parseLine } from '../src/core/live-scenes.js';
import { parse, evaluate } from '../src/core/math-expr.js';

const why = (list) => list.map(([expr, w]) => ({ expr, why: w }));
const lastSay = (s) => s.beats.at(-1).say;
/** What the engine may answer: its one word (5.12), or the solving and then the word. */
const engineOf = (eq, word) => [[[eq, 'المسألة'], [word, 'ما فيها مجهول']]];

for (const [eq, end] of [['2x + 3 = 2x + 5', '٣ = ٥'], ['x = x + 1', '٠ = ١'], ['5 - 3x = 1 - 3x', '٥ = ١'], ['2(x + 1) = 2x + 5', ''], ['4y = 4y - 7', '٠ = −٧']]) {
  test(`EXPLAIN-5: ${eq} has no solution, and the balance says so`, () => {
    const roads = [{ steps: why(engineOf(eq, 'غير صحيحة')[0]) }, { steps: why(engineOf(eq, 'ما لها حل')[0]) }, { steps: why([[eq, 'المسألة'], ['2x + 2 = 2x + 5', 'نفك القوس'], ['2 = 5', 'نطرح 2x من الطرفين'], ['ما لها حل', 'مستحيل']]) }];
    if (!eq.includes('(')) roads.push({ equation: eq });
    for (const data of roads) {
      const s = buildScene('balance', data, {});
      assert.equal(s.ok, true, s.error);
      assert.ok(s.beats.every((b) => !/✔️/.test(b.say)), s.beats.map((b) => b.say).join('\n'));
      assert.match(lastSay(s), /ما لها حل/); assert.notEqual(s.beats.at(-1).op, 'done');
      if (end && !data.steps?.some((x) => /^2x \+ 2/.test(x.expr))) assert.ok(lastSay(s).includes(end), lastSay(s));
    }
  });
}

for (const eq of ['2x + 3 = 2x + 3', '3x = 3x', 'x + 1 = 1 + x', '2x + 2 = 2(x + 1)']) {
  test(`EXPLAIN-5: ${eq}: every number solves it`, () => {
    const roads = [{ steps: why(engineOf(eq, 'صحيحة')[0]) }, { steps: why(engineOf(eq, 'كل الأعداد حلول')[0]) }];
    if (!eq.includes('(')) roads.push({ equation: eq });
    for (const data of roads) {
      const s = buildScene('balance', data, {});
      assert.equal(s.ok, true, s.error); assert.match(lastSay(s), /أي عدد/); assert.doesNotMatch(lastSay(s), /ما لها حل/);
    }
  });
}

test('EXPLAIN-5: words he does not know from the engine are refused, never a crash or a tick', () => {
  const s = buildScene('balance', { steps: why([['2(x + 1) = 8', 'المسألة'], ['غير معرّفة', '؟']]) }, {});
  assert.equal(s.ok, false); assert.ok(s.error);
});

test('EXPLAIN-5: the beam falls to the heavier side when there is no solution', () => {
  const a = buildScene('balance', { equation: '2x+3=2x+5' }, {}).beats.at(-1); const b = buildScene('balance', { equation: '2x+5=2x+3' }, {}).beats.at(-1);
  assert.equal(a.heavy, 'R'); assert.equal(b.heavy, 'L');
});

for (const [eq, answer] of [['x/3 = 4', 12], ['x/2 + 1 = 5', 8], ['2x/3 = 4', 6], ['-x/4 = 2', -8], ['3x/4 - 2 = 1', 4], ['0.1x + 0.2x = 0.6', 2], ['5 - 2x = 1', 2]]) {
  test(`EXPLAIN-5: without the engine every line of ${eq} is true, and it ends with the answer`, () => {
    const steps = linearSteps(eq);
    for (const { expr } of steps) {
      const [l, r] = expr.split('=').map((side) => evaluate(parse(side.replace(/(\d)x/g, '$1*x')), answer));
      assert.ok(Math.abs(l - r) < 1e-9, `${expr}: ${l} is not ${r} at x = ${answer}`);
    }
    assert.equal(steps.at(-1).expr, `x = ${answer}`);
    const s = buildScene('balance', { equation: eq }, {});
    assert.ok(s.beats.every((b) => !/\(\d*\/\d*\)\/\d/.test(b.say)), s.beats.map((b) => b.say).join('\n'));
    assert.match(lastSay(s), /✔️/);
  });
}

test('EXPLAIN-5: when x goes away and y stays, y is found', () => {
  assert.equal(linearSteps('2x+y=2x+3').at(-1).expr, 'y = 3');
  assert.ok(parseLine('x/3 = 4'));
});
