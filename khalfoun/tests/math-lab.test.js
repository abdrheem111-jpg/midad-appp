import test from 'node:test';
import assert from 'node:assert/strict';
import { toEngine, taskFromWords } from '../src/core/math-input.js';
import { spokenToMath, mathCommand } from '../src/core/spoken-math.js';
import { mathDeck } from '../src/core/math-deck.js';
import { solveTriangle, geometryFigure } from '../src/core/geometry.js';
import { createMathEngine } from '../src/main/math/engine.js';
import { cleanSketch } from '../src/core/math-sketch.js';

test('maths input: the teacher\'s Arabic notation becomes the engine\'s; anything else is refused', () => {
  assert.deepEqual(toEngine('٢س + ٣ = ١١'), { ok: true, expr: '2 x + 3 = 11' });
  assert.equal(toEngine('س² − ٩').expr, 'x ^(2) - 9');
  assert.equal(toEngine('٢س + ص = ٧، س − ص = ٢').expr, '2 x + y = 7, x - y = 2');
  assert.equal(toEngine('س ≥ ٣').expr, 'x >= 3');
  assert.equal(toEngine('ص = ٢س + ١').expr, '2 x + 1');
  assert.equal(toEngine('جا س').expr, 'sin x');
  assert.equal(toEngine('٢٫٥س = ٥').expr, '2.5 x = 5');
  for (const bad of ['process.exit()', 'import os', '__class__', 'x; y', 'eval(1)', 'open("f")', '`ls`']) assert.equal(toEngine(bad).ok, false, bad);
  assert.equal(toEngine('(x+1').ok, false);
  assert.equal(taskFromWords('حلل العباره'), 'factor');
  assert.equal(taskFromWords('بسط الكسر'), 'simplify');
});

test('spoken maths: «حل اثنين س زائد ثلاثة يساوي احدعش» is solved locally; other sentences are not maths', () => {
  assert.deepEqual(mathCommand('حل اثنين س زائد ثلاثة يساوي احدعش'), { task: 'solve', expr: '2س + 3 = 11', explain: false });
  assert.deepEqual(mathCommand('حلل س تربيع ناقص تسعة'), { task: 'factor', expr: 'س^2 - 9', explain: false });
  assert.equal(mathCommand('اشرح لي حل ٢س + ٣ = ١١').explain, true);
  assert.equal(mathCommand('حل س اكبر من او يساوي ٣').expr, 'س >= 3');
  assert.equal(mathCommand('احسب خمسة وعشرين ضرب اربعة').expr, '25 * 4');
  assert.equal(mathCommand('حل الواجب'), null);
  assert.equal(mathCommand('حل هذي المسألة اللي في الشاشة'), null); // Claude looks at the screen for that
  assert.equal(spokenToMath('كيف حالك'), null);
});

test('maths deck: one line per step, reasons under them in «اشرح لي», a number line for an inequality', () => {
  const r = { answer: 'x > -3', steps: [{ expr: '-3x + 2 < 11', why: 'المتباينة' }, { expr: '-3x < 9', why: 'نجمع' }, { expr: 'x > -3', why: 'الحل' }], line: { at: -3, dir: 'right', closed: false } };
  const d = mathDeck(r, { show: 'steps', explain: true, size: { width: 1568, height: 882 } });
  assert.equal(d.length, 4);
  assert.equal(d[1].items.length, 2); // the step and its reason
  assert.ok(d[1].items[1].y > d[1].items[0].y);
  assert.equal(d[3].items[0].type, 'numberline');
  assert.deepEqual(d[3].items[0].ray, { at: -3, dir: 'right', closed: false });
  assert.match(d.at(-1).say, /فاضية/);
  const shapes = cleanSketch(d[3].items, { pt: (x, y) => ({ x, y }), len: (v) => v, digits: 'arabic' });
  assert.deepEqual(shapes[0].ray, { at: -3, dir: 'right', closed: false });
  assert.equal(mathDeck(r, { show: 'answer', size: { width: 1000, height: 600 } }).length, 1);
});

test('geometry: triangles solved exactly (SSS, SAS, ASA), impossible ones refused, figures fit the box', () => {
  const t = solveTriangle({ a: 3, b: 4, c: 5 });
  assert.deepEqual([t.C, t.area, t.perimeter, t.right], [90, 6, 12, 'C']);
  assert.equal(solveTriangle({ b: 5, c: 7, A: 60 }).a, 6.24);
  assert.equal(solveTriangle({ A: 50, B: 60, a: 10 }).C, 70);
  assert.equal(solveTriangle({ a: 1, b: 2, c: 5 }).ok, false);
  assert.equal(solveTriangle({ A: 100, B: 90, a: 3 }).ok, false);
  const box = { x: 800, y: 100, w: 700, h: 700 };
  const f = geometryFigure({ shape: 'triangle', given: { a: 3, b: 4, c: 5 } }, box);
  for (const [x, y] of f.items[0].points) assert.ok(x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h);
  assert.equal(f.items.filter((i) => i.type === 'angle' && i.right).length, 1);
  assert.equal(geometryFigure({ shape: 'circle', given: { r: 4 } }, box).measures.area, 50.27);
  assert.equal(geometryFigure({ shape: 'rectangle', given: { w: 6, h: 8 } }, box).measures.diagonal, 10);
});

test('the real maths engine (SymPy in Pyodide, on this PC) solves step by step', { timeout: 180000 }, async () => {
  const e = createMathEngine();
  try {
    const lin = await e.solve('solve', '٢س + ٣ = ١١');
    assert.equal(lin.ok, true, JSON.stringify(lin));
    assert.equal(lin.answer, 'x = 4');
    assert.deepEqual(lin.steps.map((s) => s.expr), ['2x + 3 = 11', '2x = 11 - 3', '2x = 8', 'x = 8 / 2', 'x = 4']);
    assert.match(lin.steps[1].why, /نطرح/);
    const q = await e.solve('solve', 'x^2 - 5x + 6 = 0');
    assert.equal(q.answer, 'x = 2 أو x = 3');
    assert.ok(q.steps.some((s) => /\(x - 3\)\(x - 2\)|\(x - 2\)\(x - 3\)/.test(s.expr)));
    const iq = await e.solve('solve', '-3x + 2 < 11');
    assert.equal(iq.task, 'inequality');
    assert.equal(iq.answer, 'x > -3');
    assert.ok(iq.steps.some((s) => /نقلب/.test(s.why)));
    assert.deepEqual(iq.line, { at: -3, label: '-3', dir: 'right', closed: false });
    assert.equal((await e.solve('factor', 'x^2 - 9')).answer, '(x - 3)(x + 3)');
    assert.equal((await e.solve('simplify', '(x^2-1)/(x+1)')).answer, 'x - 1 ، x ≠ -1');
    assert.equal((await e.solve('solve', '2x+y=7, x-y=2')).answer, 'x = 3، y = 1');
    assert.equal((await e.solve('check', 'x=5 | 2x+3=11')).correct, false);
    assert.equal((await e.solve('solve', 'x^2+x+1=0')).answer, 'ما لها حلول حقيقية');
    assert.equal((await e.solve('derivative', 'x^3+2x')).answer, '3x^2 + 2');
    assert.equal((await e.solve('solve', 'process.exit()')).ok, false); // refused before it reaches Python
  } finally { e.close(); }
});

test('3.3 spoken maths: division, powers, hundreds and fractions by voice (review M2)', () => {
  assert.equal(mathCommand('حل س على اثنين يساوي اربعه').expr, 'س / 2 = 4');
  assert.equal(mathCommand('احسب اثنين اس خمسه').expr, '2^5');
  assert.equal(mathCommand('احسب مية وخمسين زائد عشره').expr, '150 + 10');
  assert.equal(mathCommand('احسب ميتين وخمسه وعشرين ناقص خمسه').expr, '225 - 5');
  assert.equal(mathCommand('احسب نص زائد ربع').expr.replace(/\s+/g, ''), '(1/2)+(1/4)');
  assert.equal(mathCommand('احسب ثلاث ارباع ضرب ثمانيه').expr.replace(/\s+/g, ''), '(3/4)*8');
});

test('3.3 maths engine: degrees, no crashes on common class problems, clean decimals (review M1 M3 M4)', { timeout: 180000 }, async () => {
  const e = createMathEngine();
  try {
    assert.equal((await e.solve('evaluate', 'جا ٣٠')).answer, '1/2 ≈ 0.5', 'school trig is in degrees');
    assert.equal((await e.solve('solve', 'جا س = ٠٫٥')).answer, 'x = 30° أو x = 150°');
    assert.equal((await e.solve('solve', 'cos(x)=0')).answer, 'x = 90° أو x = 270°');
    assert.equal((await e.solve('derivative', 'sin(x)')).answer, 'جتا(x)', 'calculus stays in radians, Arabic names');
    assert.equal((await e.solve('integral', '1/x')).answer, 'لن(x) + ث');
    assert.equal((await e.solve('solve', 'x+2y=4, 2x+4y=8')).answer, 'عدد لا نهائي من الحلول');
    assert.equal((await e.solve('solve', 'x+y=3, x+y=5')).answer, 'ما له حل');
    assert.equal((await e.solve('solve', '|x-3|=5')).answer, 'x = -2 أو x = 8');
    assert.equal((await e.solve('solve', 'k x + 3 = 7')).answer, 'x = 4/k');
    assert.match((await e.solve('solve', '-2 < 2x+1 < 5')).answer, /-3\/2.*2/);
    const dec = await e.solve('solve', '0.5x + 1 = 3');
    assert.equal(dec.answer, 'x = 4');
    assert.ok(!dec.steps.some((s) => /0000/.test(s.expr)), 'no long decimals on the board');
    assert.equal((await e.solve('evaluate', '1.2 + 3.4')).answer, '4.6');
    const ev = await e.solve('evaluate', '3 + 4×2');
    assert.equal(ev.steps[0].why, 'العبارة'); assert.doesNotMatch(ev.steps[0].expr, /^11$/);
    const sq = await e.solve('solve', 'x² = 9');
    assert.doesNotMatch(sq.steps[0].expr, /\^\(/, 'a typed ² is shown as ²');
    const rep = (await e.solve('solve', 'x/4 = 3/2')).steps.map((s) => s.expr);
    assert.ok(rep.every((s, i) => i === 0 || s !== rep[i - 1]), 'no line twice in a row');
  } finally { e.close(); }
});

test('3.3 maths engine (re-review): constants inside trig, any angle, undefined values, |x|, Arabic names on the board', { timeout: 180000 }, async () => {
  const e = createMathEngine();
  try {
    assert.equal((await e.solve('solve', 'x + جا ٣٠ = -٥')).answer, 'x = -11/2 ≈ -5.5', 'a constant inside جا is just a number');
    assert.equal((await e.solve('solve', 'x^2 = جا ٩٠')).answer, 'x = -1 أو x = 1');
    assert.equal((await e.solve('solve', 'جا س = ٠٫٣')).answer, 'x = 17.5° أو x = 162.5°');
    assert.equal((await e.solve('evaluate', 'ظا ٩٠')).answer, 'غير معرّفة');
    assert.equal((await e.solve('simplify', 'sqrt(x^2)')).answer, '|x|');
    assert.match((await e.solve('evaluate', 'جا ٣٠')).steps[0].expr, /^جا/);
    const f = await e.solve('factor', 'x^2+1');
    assert.ok(f.steps.some((s) => /ما تتحلّل/.test(s.why)), 'the reason is kept');
  } finally { e.close(); }
});
