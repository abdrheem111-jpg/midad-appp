// The review of 5.12, «is the maths right»: what the teacher says or types goes the app's road
// (mathCommand → toEngine → solver.py → the typeset line) and the answer and the lines are the book's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mathsEngine, skipMaths } from './fixtures/maths-engine.mjs';
import { mathCommand } from '../src/core/spoken-math.js';
import { toEngine } from '../src/core/math-input.js';
import { parseDisplay, mathPlain } from '../src/core/math-layout.js';
import { calculate } from '../src/core/calc.js';
import { parseArabicNumber, Quiz } from '../src/core/quiz.js';
import { parseQuizCommand } from '../src/core/quiz-show.js';
import { allLessons, lessonScene } from '../src/core/maths-lessons.js';
import { buildScene, linearSteps } from '../src/core/live-scenes.js';
import { parse as readFunction, evaluate as valueAt, roots } from '../src/core/math-expr.js';
import { parsePlane } from '../src/core/plane-intents.js';
import { parseSolid } from '../src/core/solid-intents.js';
import { ResultsMemory, substitute, valuesOf } from '../src/core/results-memory.js';
import { equationSteps } from '../src/core/alive/solve.js';
import { geometryFigure } from '../src/core/geometry.js';
import { cleanSketch } from '../src/core/math-sketch.js';
import { InkLayer } from '../src/renderer/ink.js';
import { LiveExplain } from '../src/renderer/live-explain.js';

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

// ------------------------------------------------------------------ MATHS-1 a function without brackets

test('review MATHS-1: a root, جا or لو without brackets takes what is next to it, not the whole product after it', opts, async () => {
  for (const [said, answer] of [
    ['احسب جذر تسعة ضرب أربعة', '12'], ['احسب جذر ستطعش في ثلاثة', '12'], ['احسب جذر ٢ ضرب جذر ٨', '4'], ['حل جذر س ضرب ٢ يساوي ٨', 'x = 16'], ['حل جذر س يساوي خمسة', 'x = 25'],
  ]) { const r = await ask(said); assert.equal(r.answer, answer, `${said}: ${r.error}`); }
  for (const [said, answer] of [
    ['جا ٣٠ × ٤', '2'], ['٢ × جا ٣٠ × ٥', '5'], ['جتا ٤٥ × ١٠', '5√(2) ≈ 7.071'], ['لو ١٠٠ × ٣', '6'], ['√٢ × √٨', '4'], ['√٢√٨', '4'], ['√١٦ ÷ ٢ × ٣', '6'], ['٢√٩ × ٥', '30'],
    ['جا ٣٠ جتا ٦٠', '1/4 ≈ 0.25'], ['جا −٣٠ × ٤', '-2'], ['√|−٩| × ٢', '6'], ['√جا ٩٠ × ٣', '3'], ['√٥² × ٢', '10'], ['√٩ + ١٦', '19'], ['√4 × 3', '6'],
  ]) { const r = await ask(said, 'evaluate'); assert.equal(r.answer, answer, `${said}: ${r.error}`); }
  assert.equal((await ask('جا س جتا س = ٠', 'solve')).answer, 'x = 0° أو x = 90° أو x = 180° أو x = 270°');
  assert.equal((await ask('جا س × ٢ = ١', 'solve')).answer, 'x = 30° أو x = 150°');
  assert.equal((await ask('جا ٢س = ١', 'solve')).answer, 'x = 45° أو x = 225°');
  assert.equal((await ask('√٢ س = ٤', 'solve')).answer, 'x = 2√(2) ≈ 2.828');
  assert.equal((await ask('√x × 3 = 6', 'solve')).answer, 'x = 4');
});

test('review MATHS-1: the first line is the problem, with the root sign and the names of the functions', opts, async () => {
  assert.equal(shown((await ask('حل جذر س يساوي خمسة')).steps[0].expr), '√x = 5');
  assert.equal(shown((await ask('احسب جذر تسعة ضرب أربعة')).steps[0].expr), '√9 × 4');
  assert.equal(shown((await ask('جا س جتا س = ٠', 'solve')).steps[0].expr), 'sin(x)cos x = 0');
  assert.equal(shown((await ask('٤ × جا ٣٠', 'evaluate')).steps[0].expr), '4 × sin 30');
});

test('review MATHS-1: a function without brackets that can be read in two ways is refused', () => {
  for (const t of ['√٢س = ٤', 'جذر ٢س', '√س(س + ١)', '√٢(س + ١)', '√سص', 'لو ٢س = ٣', 'لو س ص', 'جا س(س + ١)', 'جا س² = ١', 'جا ٣٠²', 'جا ٢س ص', 'جا س/٢ = ١', 'جا π/٦']) assert.equal(toEngine(t).ok, false, t);
  assert.equal(toEngine('حل').ok, false);
  assert.equal(mathCommand('حل جذر اثنين س يساوي اربعه').expr, '√ 2س = 4'); assert.equal(toEngine('√ 2س = 4').ok, false, '√(2x) or (√2)x: he is asked by Claude');
  for (const [t, e] of [['جا س', 'sin x'], ['جا(٣٠) × ٤', 'sin (30) * 4'], ['√(س + ٧) = س − ٥', 'sqrt ( x + 7) = x - 5']]) assert.equal(toEngine(t).expr, e);
});

// ------------------------------------------------------------------ MATHS-7 no solution, every number, x² on both sides

const lines = (r) => r.steps.map((s) => s.expr);
test('review MATHS-7: an equation whose unknown goes away has no solution or every number, and the board shows why', opts, async () => {
  let r = await ask('حل ٢س + ٣ = ٢س + ٥');
  assert.equal(r.answer, 'ما لها حل'); assert.deepEqual(lines(r), ['2x + 3 = 2x + 5', '3 = 5', 'ما لها حل']); assert.match(r.steps[1].why, /2x/);
  r = await ask('حل ٢(س+١) = ٢س + ٢');
  assert.equal(r.answer, 'كل الأعداد حلول'); assert.deepEqual(lines(r), ['2(x + 1) = 2x + 2', '2x + 2 = 2x + 2', '2 = 2', 'كل الأعداد حلول']);
  for (const [said, answer] of [
    ['(س+١)(س−١) = س² − ١', 'كل الأعداد حلول'], ['(س+١)² = س² + ٢س + ١', 'كل الأعداد حلول'], ['س² = س²', 'كل الأعداد حلول'], ['٠س = ٠', 'كل الأعداد حلول'], ['س = س + ١', 'ما لها حل'], ['س² + ١ = س² + ٢', 'ما لها حل'],
    ['س/٢ + ١ = س/٢ + ٣', 'ما لها حل'], ['٣(س − ١) = ٣س', 'ما لها حل'], ['٢ص + ١ = ٢ص + ١', 'كل الأعداد حلول'],
    // a letter under a fraction bar: never where it makes a zero there
    ['(س² − ٤)/(س − ٢) = س + ٢', 'كل الأعداد حلول ، x ≠ 2'], ['س/(س − ١) = ١ + ١/(س − ١)', 'كل الأعداد حلول ، x ≠ 1'], ['س/س = ١', 'كل الأعداد حلول ، x ≠ 0'], ['س/(س − ١) = ٢ + ١/(س − ١)', 'ما لها حل'],
    ['س²/س = ٠', 'ما لها حل'],
  ]) { r = await ask(said, 'solve'); assert.equal(r.answer, answer, `${said}: ${r.error} ${r.detail}`); }
  assert.equal((await ask('٣ + ٤ = ٧', 'solve')).answer, 'صحيحة'); assert.equal((await ask('٣ + ٤ = ٨', 'solve')).answer, 'غير صحيحة');
  // an identity he can't write as a line of the book is Claude's: never «no solution»
  for (const t of ['جا(س)^2 + جتا(س)^2 = ١', '٢^(س+١) = ٢ × ٢^س', '√س = √س', 'لو س = لو س', 'جا س = س']) assert.equal((await ask(t, 'solve')).ok, false, t);
  assert.equal((await ask('جا س = ٢', 'solve')).answer, 'ما لها حل بين ٠° و ٣٦٠°');
});

test('review MATHS-7: x² on both sides is taken away first, then it is a line', opts, async () => {
  const r = await ask('(س+١)² = س² + ٥', 'solve');
  assert.equal(r.answer, 'x = 2'); assert.deepEqual(lines(r), ['(x + 1)^2 = x^2 + 5', 'x^2 + 2x + 1 = x^2 + 5', '2x + 1 = 5', '2x = 5 - 1', '2x = 4', 'x = 4 / 2', 'x = 2']);
  assert.equal((await ask('س² + ٢س = س² + ٦', 'solve')).answer, 'x = 3');
  assert.equal((await ask('(س + ٢)(س − ٣) = (س − ١)(س + ٤)', 'solve')).answer, 'x = -1/2 ≈ -0.5');
});

test('review MATHS-16 (new): the real roots of a cubic are all found («ما لها حل حقيقي» was said of x³ − 3x + 1 = 0)', opts, async () => {
  assert.equal((await ask('س³ − ٣س + ١ = ٠', 'solve')).answer, 'x ≈ -1.879 أو x ≈ 0.347 أو x ≈ 1.532');
  assert.equal((await ask('س³ − ٤س + ١ = ٠', 'solve')).answer, 'x ≈ -2.115 أو x ≈ 0.254 أو x ≈ 1.861');
  assert.equal((await ask('س⁴ − ٤س + ١ = ٠', 'solve')).answer, 'x ≈ 0.251 أو x ≈ 1.493', 'no page of roots on the board');
  assert.equal((await ask('س⁵ − س − ١ = ٠', 'solve')).answer, 'x ≈ 1.167');
  assert.equal((await ask('س³ = ٢', 'solve')).answer, 'x = 2^(1/3) ≈ 1.26');
  assert.equal((await ask('س³ − ٦س² + ١١س − ٦ = ٠', 'solve')).answer, 'x = 1 أو x = 2 أو x = 3');
  assert.equal((await ask('س⁴ + ١ = ٠', 'solve')).answer, 'ما لها حل حقيقي');
});

// ------------------------------------------------------------------ MATHS-4 a system with more than one solution

test('review MATHS-4: every real solution of a system is told, and no line on the board is false for one of them', opts, async () => {
  for (const [said, answer] of [
    ['ص = س²، ص = س + ٢', 'x = -1، y = 1 أو x = 2، y = 4'], ['س² + ص² = ٢٥، س + ص = ٧', 'x = 3، y = 4 أو x = 4، y = 3'], ['س ص = ٦، س + ص = ٥', 'x = 2، y = 3 أو x = 3، y = 2'],
    ['س + ص = ٧، س² + ص² = ٢٥', 'x = 3، y = 4 أو x = 4، y = 3'], ['س² + ص² = ١، ص = ٥', 'ما له حل'], ['س² + ص² = ٢، س + ص = ٢', 'x = 1، y = 1'],
    ['س² + ص² = ٢٥، س² − ص² = ٧', 'x = -4، y = -3 أو x = -4، y = 3 أو x = 4، y = -3 أو x = 4، y = 3'], ['س² + ص = ٤، ص = ٤', 'x = 0، y = 4'],
    // as before
    ['س + ص = ٥، س − ص = ١', 'x = 3، y = 2'], ['س = ٣، س + ص = ٥', 'x = 3، y = 2'], ['٢س = ٦، ٣ص = ٩', 'x = 3، y = 3'], ['س + ص = ٣، س + ص = ٥', 'ما له حل'], ['٢س + ٣ص = ٦، ٤س + ٦ص = ١٢', 'عدد لا نهائي من الحلول'],
  ]) { const r = await ask(said, 'solve'); assert.equal(r.answer, answer, `${said}: ${r.error} ${r.detail}`); for (const l of lines(r)) assert.doesNotMatch(l, /√\(/, `${said}: ${l}`); }
  const local = await ask('حل س²+ص²=25, س+ص=7');
  assert.deepEqual(lines(local), ['x^2 + y^2 = 25  ،  x + y = 7', 'y = 7 - x', '2x^2 - 14x + 49 = 25', 'x = 3 أو x = 4', 'x = 3، y = 4 أو x = 4، y = 3']);
  for (const t of ['س² = ص²، س = ص', 'س ص = ٠، س = ٠']) assert.equal((await ask(t, 'solve')).ok, false, `${t}: a whole line of solutions is Claude's`);
});

// ------------------------------------------------------------------ MATHS-5 his own arithmetic when Claude is off: «واحد» was heard as zero

const ONES = ['صفر', 'واحد', 'اثنين', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'احدعش', 'اثنعش', 'ثلطعش', 'أربعطعش', 'خمسطعش', 'ستطعش', 'سبعطعش', 'ثمنطعش', 'تسعطعش'];
const TENS = ['', '', 'عشرين', 'ثلاثين', 'أربعين', 'خمسين', 'ستين', 'سبعين', 'ثمانين', 'تسعين'];
const HUNDREDS = ['', 'مية', 'ميتين', 'ثلاثمية', 'أربعمية', 'خمسمية', 'ستمية', 'سبعمية', 'ثمانمية', 'تسعمية'];
const inWords = (n) => {
  if (n < 20) return ONES[n];
  if (n < 100) return n % 10 ? `${ONES[n % 10]} و${TENS[Math.floor(n / 10)]}` : TENS[n / 10];
  if (n < 1000) return HUNDREDS[Math.floor(n / 100)] + (n % 100 ? ` و${inWords(n % 100)}` : '');
  const k = Math.floor(n / 1000);
  return (k === 1 ? 'ألف' : k === 2 ? 'ألفين' : k <= 10 ? `${inWords(k)} آلاف` : `${inWords(k)} ألف`) + (n % 1000 ? ` و${inWords(n % 1000)}` : '');
};
test('review MATHS-5: every number said in words is the number («واحد وعشرين» is 21, not 20)', () => {
  for (let n = 0; n <= 3000; n += 1) assert.equal(parseArabicNumber(inWords(n)), n, inWords(n));
  for (const n of [5000, 10000, 11000, 21021, 25000, 100000, 365421]) assert.equal(parseArabicNumber(inWords(n)), n, inWords(n));
  for (const [w, n] of [['الجواب واحد', 1], ['الواحد', 1], ['وحدة', 1], ['واحدة', 1], ['واحد وعشرين يا أستاذ', 21], ['ناقص واحد', -1], ['ثلاثة عشر', 13], ['حداشر', 11], ['ثلاث مية', 300], ['والله ما أدري', null], ['ولد', null]]) assert.equal(parseArabicNumber(w), n, w);
});

test('review MATHS-5: «كم …» counts right with واحد, ألف and ثلاثمية, and never takes a word it can\'t read for zero', () => {
  for (const [said, n] of [['كم واحد زائد واحد', 2], ['كم تسعة وتسعين زائد واحد', 100], ['كم خمسة ناقص واحد', 4], ['كم واحد وعشرين ضرب ثلاثة', 63], ['كم ألف ناقص ميتين', 800], ['كم ألف ناقص ميتين وخمسين', 750], ['كم ألفين زائد ثلاثة', 2003], ['كم ثلاثمية في اثنين', 600], ['كم أربعمية على أربعة', 100], ['كم ثلاثة آلاف زائد واحد', 3001], ['كم واحد ونص زائد واحد', 2.5], ['كم نص زائد ربع', 0.75], ['كم صفر زائد خمسة', 5], ['كم ثلاثة وربع ضرب أربعة', 13]]) {
    const r = calculate(said); assert.ok(r?.ok, said); assert.equal(r.value, n, `${said}: ${r.expr}`);
  }
  for (let a = 1; a <= 120; a += 1) assert.equal(calculate(`كم ${inWords(a)} زائد ${inWords(121 - a)}`)?.value, 121, inWords(a));
});

test('review MATHS-5: a pupil who says the right answer in words is right, and «ب واحد» counts one hand', () => {
  for (let level = 1; level <= 5; level += 1) {
    const quiz = new Quiz({ level });
    for (let i = 0; i < 200; i += 1) { quiz.level = level; const q = quiz.next(); assert.equal(quiz.answer(parseArabicNumber(inWords(q.answer))).correct, true, `${q.text} «${inWords(q.answer)}»`); }
  }
  assert.equal(parseQuizCommand('ب واحد', { open: true })?.n, 1); assert.equal(parseQuizCommand('ب واحد وعشرين', { open: true })?.n, 21);
});

// ------------------------------------------------------------------ MATHS-2, 8, 9 lessons and live scenes

const LESSONS = allLessons();
test('review MATHS-2: «قيمة الرقم …» asks about a digit that is in the number once, so one choice is right', () => {
  const place = LESSONS.filter((l) => l.topic === 'g2-place');
  assert.equal(place.length, 24);
  for (const l of place) {
    const [, digit, n] = /الرقم (\d) في العدد (\d+)/.exec(l.check.q);
    assert.equal([...n].filter((d) => d === digit).length, 1, l.check.q);
    const worth = [...n].map((d, i) => Number(d) * 10 ** (n.length - 1 - i)).filter((v, i) => n[i] === digit);
    assert.deepEqual(l.check.choices.filter((c) => worth.includes(Number(c))), [l.check.choices[l.check.answer]], l.check.q);
  }
});

const latin = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.');
const nums = (s) => [...latin(s).matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
/** Everything a scene writes on its card, beat by beat (the app's own painter on a canvas that only listens). */
function written(scene) {
  const out = scene.beats.map(() => []);
  let to = null;
  const ctx = new Proxy({}, { get: (t, p) => (p in t ? t[p] : p === 'measureText' ? (s) => ({ width: String(s).length * 10 }) : (...a) => { if (p === 'fillText') to.push(String(a[0])); }), set: (t, p, v) => { t[p] = v; return true; } });
  const me = Object.create(LiveExplain.prototype);
  Object.assign(me, { cw: 900, ch: 470, k: 1, t: 1, digits: () => 'arabic', boxes: new Map(), scene, maths: () => ({ w: 10 }), confetti: () => {} });
  scene.beats.forEach((b, i) => { me.i = i; to = out[i]; me[me.painterOf(scene.kind)](ctx, 1); });
  return out;
}
test('review MATHS-8: the rounding lift never contradicts itself: what he says and what is drawn are the numbers themselves', () => {
  let n = 0;
  for (const to of [0.01, 0.1, 1, 10, 100]) for (let i = 0; i < 200; i += 1) {
    const value = Math.round((Math.sin(i * 7.7 + to) + 1.5) * 20000) / 1000 * (to >= 10 ? 10 : 1);
    const s = buildScene('rounding', { value, to }, {}); if (!s.ok) continue; n += 1;
    const [a, lo, hi] = nums(s.beats[0].say); const [mid] = nums(s.beats[1].say); const said = s.beats[2].say; const why = `${value} to ${to}: ${s.beats.map((b) => b.say).join(' / ')}`;
    assert.ok(Math.abs(a - value) < 1e-9 && a > lo && a < hi && mid > lo && mid < hi, why);
    if (/بالضبط/.test(said)) assert.equal(a, mid, why); else assert.equal(/فوق/.test(said), a > mid, why);
    assert.equal(nums(said).at(-1), a >= mid ? hi : lo, why);
    assert.equal(nums(s.beats.at(-1).say.replace(/لأقرب جزء من \S+/, '')).at(-1), a >= mid ? hi : lo, why);
    if (i > 25) continue;
    const drawn = written(s);
    assert.deepEqual([...new Set(drawn[1].flatMap(nums))].sort((x, y) => x - y), [...new Set([lo, mid, a, hi])].sort((x, y) => x - y), `${why}: drawn ${drawn[1]}`);
  }
  assert.ok(n > 500);
  assert.match(buildScene('rounding', { value: 3.146, to: 0.01 }).beats[2].say, /٣٫١٤٦ فوق النص، فيروح فوق للـ٣٫١٥/);
});

test('review MATHS-9: a parabola that opens downwards is a hill with a highest point', () => {
  const say = (data) => { const b = buildScene('graph', { mode: 'quad', ...data }, {}).beats.find((x) => x.op === 'draw'); return `${b.say} ${b.ask}`; };
  assert.match(say({ a: 1, b: 2, c: 0 }), /الوادي.*أوطى نقطة/);
  assert.match(say({ a: -1, b: 2, c: 0 }), /الجبل.*أعلى نقطة/); assert.doesNotMatch(say({ a: -1, b: 2, c: 0 }), /وادي|أوطى/);
  const down = LESSONS.filter((l) => l.scene.data.mode === 'quad' && l.scene.data.a < 0);
  assert.ok(down.length >= 5);
  for (const l of down) assert.doesNotMatch(lessonScene(l, buildScene, {}).beats.map((b) => `${b.say} ${b.ask || ''}`).join(' '), /وادي|أوطى/, l.id);
});

// ------------------------------------------------------------------ MATHS-10 inequalities, and a division line whose divisor is a fraction

test('review MATHS-10: an inequality with fractions is cleared first, and no line of it is false', opts, async () => {
  let r = await ask('حل نص س أكبر من ثلاثة');
  assert.equal(r.answer, 'x > 6'); assert.deepEqual(lines(r).slice(1), ['x > 6']);
  r = await ask('س/٢ + ١ > س/٣', 'solve');
  assert.deepEqual(lines(r), ['x/2 + 1 > x/3', '3x + 6 > 2x', 'x > -6']);
  r = await ask('−٢/٣ س ≤ ١/٢', 'solve');
  assert.deepEqual(lines(r), ['-2/3x ≤ 1/2', '-4x ≤ 3', 'x ≥ 3 / (-4)', 'x ≥ -3/4 ≈ -0.75']);
  r = await ask('٢πس = ٢٠', 'solve');
  assert.ok(lines(r).includes('x = 20 / (2π)'), lines(r).join(' | '));
  assert.deepEqual(r.steps.map((s) => parseDisplay(s.expr).ok), r.steps.map(() => true));
});

test('review MATHS-10: the number that makes the denominator zero is in the sign table with «≠», and never in the answer', opts, async () => {
  let r = await ask('(س−١)/(س+٢) ≥ ٠', 'solve');
  assert.equal(r.answer, ']−∞ ، -2[ ∪ [1 ، ∞['); assert.equal(lines(r)[1], 'x = 1 ، x ≠ -2'); assert.match(r.steps[1].why, /المقام/);
  r = await ask('س²/س ≥ ٠', 'solve'); assert.equal(r.answer, ']0 ، ∞['); // x = 0 has no value there
  r = await ask('١/س > ٢', 'solve'); assert.equal(r.answer, ']0 ، 1/2 ≈ 0.5['); assert.equal(lines(r)[1], 'x = 1/2 ≈ 0.5 ، x ≠ 0');
  r = await ask('(س² − ١)/(س − ١) > ٠', 'solve'); assert.equal(r.answer, ']-1 ، 1[ ∪ ]1 ، ∞[');
});

test('review MATHS-10: any letter can be the unknown; two letters or an angle are Claude\'s', opts, async () => {
  for (const [t, a] of [['٢ص + ٣ > ٧', 'y > 2'], ['ن ≥ ٤ − ن', 'n ≥ 2'], ['م² < ٩', ']-3 ، 3['], ['−٢ < ٣ − ن < ٥', ']-2 ، 5['], ['|ك − ٣| ≤ ٥', '[-2 ، 8]'], ['٣ − ٢س < ٧', 'x > -2'], ['٢س + ٣ < ٢س + ٥', 'كل الأعداد الحقيقية'], ['٣ < ٥', 'صحيحة'], ['٧ < ٥', 'غير صحيحة'], ['√س < ٢', '[0 ، 4[']]) { const r = await ask(t, 'solve'); assert.equal(r.answer, a, `${t}: ${r.error} ${r.detail}`); }
  const r = await ask('٢ص + ٣ > ٧', 'solve'); assert.equal(r.line.at, 2); assert.equal(r.line.dir, 'right');
  for (const t of ['ص > ٢س + ١', 'ك س + ٣ > ٥', 'جا س > ١/٢']) assert.equal((await ask(t, 'solve')).ok, false, t);
});

test('review MATHS-10: the offline steps write a fraction in a division with its brackets', () => {
  const last = (t) => linearSteps(t).slice(-2).map((s) => s.expr);
  assert.deepEqual(last('2x/3 = 4'), ['x = 4 / (2/3)', 'x = 6']);
  assert.deepEqual(last('3x = 1/2'), ['x = (1/2) / 3', 'x = 1/6']);
  assert.deepEqual(last('-4x = 8'), ['x = 8 / (-4)', 'x = -2']);
  for (let i = 0; i < 400; i += 1) {
    const R = (a, b) => a + ((i * 7919 + a * 31 + b * 17) % (b - a + 1)); const a = R(2, 9); const b = R(1, 9); const c = R(2, 7); const d = R(1, 11);
    for (const st of linearSteps(`${a}x/${c} + ${b} = ${d}/${c}`) || []) {
      const p = parseDisplay(st.expr); assert.ok(p.ok, st.expr);
      assert.doesNotMatch(st.expr.replace(/\([^()]*\)/g, 'Q'), /\d\/\d+ \/|\/ -?\d+\/\d/, st.expr);
    }
  }
});

test('review MATHS (small): without the engine «(س + ٩)/٣ = ١» is not opened as س + ٩/٣ = ١ (it said −٢, the answer is −٦)', () => {
  for (const t of ['(س+٩)/٣=١', '٢(س+٣)/٤=٥', '(x+3)^2=9']) assert.equal(equationSteps(t).ok, false, t);
  assert.equal(equationSteps('٤(س+٢)=٢٠').value, 3);
});

// ------------------------------------------------------------------ MATHS-6 the angle arcs of a triangle

test('review MATHS-6: each angle of a drawn triangle is marked inside it, and its arc opens as much as its number says', () => {
  const degrees = (v) => (v * 180) / Math.PI;
  for (const given of [{ a: 6, b: 6, c: 6 }, { a: 5, b: 7, C: 60 }, { A: 50, B: 60, a: 10 }, { a: 5, b: 4, c: 8 }, { a: 3, b: 4, c: 5 }, { a: 4, b: 5, c: 3 }, { a: 5, b: 3, c: 4 }, { a: 9, b: 4, c: 6 }, { A: 20, B: 130, c: 7 }, { A: 25, B: 25, c: 7 }]) {
    const f = geometryFigure({ shape: 'triangle', given }, { x: 0, y: 0, w: 900, h: 900 }); assert.ok(f.ok, JSON.stringify(given));
    const arcs = []; const words = [];
    const ctx = new Proxy({ measureText: (t) => ({ width: t.length * 10 }), arc: (x, y, r, a, b, ccw) => arcs.push({ x, y, a, b, ccw: Boolean(ccw) }), fillText: (t, x, y) => words.push({ t, x, y }) }, { get: (o, p) => (p in o ? o[p] : () => {}), set: () => true });
    InkLayer.prototype.drawSketch.call({ ctx }, { shapes: cleanSketch(f.items, { pt: (x, y) => ({ x, y }), len: (v) => v, digits: 'latin' }), reveal: 1, color: '#000000' });
    const corners = f.items[0].points; const why = JSON.stringify(given);
    const inside = (x, y) => { const s = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); const d = [s(corners[0], corners[1]), s(corners[1], corners[2]), s(corners[2], corners[0])]; return d.every((v) => v >= 0) || d.every((v) => v <= 0); };
    const marked = f.items.filter((i) => i.type === 'angle' && !i.right);
    assert.equal(arcs.length, marked.length, why);
    marked.forEach((item, i) => {
      const { x, y, a, b, ccw } = arcs[i]; assert.deepEqual([x, y], [item.x, item.y], why);
      let sweep = ccw ? a - b : b - a; sweep = ((sweep % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      assert.ok(Math.abs(degrees(sweep) - parseFloat(item.label)) < 1.5, `${why} ${item.label}: the arc opens ${degrees(sweep)}°`);
      const m = ccw ? a - sweep / 2 : a + sweep / 2; assert.ok(inside(x + Math.cos(m) * 8, y + Math.sin(m) * 8), `${why} ${item.label}: marked outside`);
      const w = words.filter((q) => q.t.endsWith('°'))[i]; const toward = Math.atan2(w.y - y, w.x - x); // its number stands on the arc's middle line
      assert.ok(Math.abs(Math.cos(toward - m) - 1) < 0.05, `${why} ${item.label}: the number is on the other side`);
    });
  }
});

// ------------------------------------------------------------------ MATHS-13 the choices and the drawings of the lessons

/** The value of a choice as a number («3/4», «8π», «-2.5»), or null when it is words. */
const worth = (c) => { const m = /^\(?(-?\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?\)?(π|°)?$/.exec(String(c).trim()); return m ? (Number(m[1]) / Number(m[2] || 1)) * (m[3] === 'π' ? Math.PI : 1) : null; };
test('review MATHS-13: in every lesson the four choices differ in value, one is right, and none is a copy with a dash', () => {
  assert.ok(LESSONS.length > 1000);
  for (const l of LESSONS) {
    const c = l.check.choices; const v = c.map(worth); const why = `${l.id} ${l.check.q} ${c.join(' | ')}`;
    assert.equal(c.length, 4, why); assert.equal(new Set(c).size, 4, why);
    assert.doesNotMatch(JSON.stringify([l.title, l.goal, l.example, l.check]), /undefined|NaN|null|Infinity|′/, why);
    v.forEach((a, i) => v.forEach((b, j) => { if (j > i && a !== null && b !== null) assert.ok(Math.abs(a - b) > 1e-9, `two equal choices: ${why}`); }));
    // the question's own sums agree with the marked choice, and with no other
    const items = [l.check.verify].flat(); const e = items.length === 1 && items[0].task === 'evaluate' && Number.isFinite(items[0].expect) ? items[0].expect : null; const right = v[l.check.answer];
    if (e !== null && right !== null) for (const [i, a] of v.entries()) if (a !== null && Math.abs(a - e) < 1e-9) assert.equal(i, l.check.answer, `another choice is right too: ${why}`);
  }
});

test('review MATHS-13: a vector lesson draws the vector it is about', () => {
  const V = LESSONS.filter((l) => l.topic === 'g10-vectors'); assert.equal(V.length, 20);
  for (const l of V) {
    const [, dx, dy] = /\((-?\d+)، (-?\d+)\)/.exec(l.title); assert.deepEqual([l.scene.data.t.dx, l.scene.data.t.dy], [Number(dx), Number(dy)], l.title);
    assert.ok(lessonScene(l, buildScene, {}).ok, l.title); assert.ok(Number.isInteger(Math.hypot(dx, dy)), l.title);
  }
});

test('review MATHS-13: the enlarged side has a whole length, a percentage is simplified as a fraction, and jumps go in order', () => {
  for (const l of LESSONS.filter((x) => x.topic === 'g8-enlarge')) {
    const side = Number(/طوله ([\d.]+)/.exec(l.check.q)[1]); assert.ok(Number.isInteger(side), l.check.q);
    assert.equal(worth(l.check.choices[l.check.answer]), side * l.params.k, l.check.q);
    const pts = l.scene.data.points; assert.ok(pts.some((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) === side; }), `a side of the shape that is drawn: ${l.check.q}`);
  }
  for (const l of LESSONS.filter((x) => x.topic === 'g5-percent')) { const [a, b] = l.example.steps.map((s) => s.expr); assert.match(b, /^\d+\/\d+$/, b); assert.equal(worth(a), worth(b)); }
  for (const l of LESSONS.filter((x) => x.topic === 'g6-integers')) assert.doesNotMatch(l.example.steps.map((s) => s.why).join(' '), /اليسار لليمين/);
});

// ------------------------------------------------------------------ MATHS-12 the graph is the function he said, and the dots are where it is zero

test('review MATHS-12: a function without brackets is drawn as it is written, and one that can be read in two ways is not drawn', () => {
  for (const [t, f] of [['جا ٢س', (x) => Math.sin(2 * x)], ['sin 2x', (x) => Math.sin(2 * x)], ['ص = ٣جتا ٢س + ١', (x) => 3 * Math.cos(2 * x) + 1], ['جا ٢س جتا س', (x) => Math.sin(2 * x) * Math.cos(x)], ['جا ٢πس', (x) => Math.sin(2 * Math.PI * x)], ['√٢ س', (x) => Math.sqrt(2) * x], ['-جا ٣س', (x) => -Math.sin(3 * x)], ['|جا ٢س|', (x) => Math.abs(Math.sin(2 * x))],
    // as before
    ['جا س', Math.sin], ['٢جا س', (x) => 2 * Math.sin(x)], ['جا(٢س)/٢', (x) => Math.sin(2 * x) / 2], ['جا س²', (x) => Math.sin(x * x)], ['√س', Math.sqrt], ['٢√س + ١', (x) => 2 * Math.sqrt(x) + 1], ['√(س + ٤)', (x) => Math.sqrt(x + 4)], ['لو س', Math.log10], ['٣ لن س + ١', (x) => 3 * Math.log(x) + 1], ['جا(س) جتا(س)', (x) => Math.sin(x) * Math.cos(x)], ['س جا س', (x) => x * Math.sin(x)], ['|س − ٢| + |س|', (x) => Math.abs(x - 2) + Math.abs(x)]]) {
    const tree = readFunction(t);
    for (const x of [0.3, 1, 1.7, 2.6, 4.2, -1.3]) { const a = valueAt(tree, x); const b = f(x); assert.ok(Number.isFinite(b) ? Math.abs(a - b) < 1e-9 : Number.isNaN(a), `${t} at ${x}: ${a}, not ${b}`); }
  }
  assert.ok(Math.abs(valueAt(readFunction('a sin bx'), 0.7, { a: 2, b: 3 }) - 2 * Math.sin(2.1)) < 1e-9, 'a slider inside');
  for (const t of ['√٢س', 'لو ٢س', 'جا س/٢', 'جا س(س + ١)', 'لن س(س + ١)', 'sqrt2x']) assert.throws(() => readFunction(t), /أقواس/, t);
});

test('review MATHS-12: on the open plane, a function he said that is not clear goes to Claude, a clear one is drawn at once', () => {
  assert.deepEqual(parsePlane('ارسم ص = جا ٢س', { open: true }), { op: 'function', expr: 'جا 2س' });
  assert.equal(parsePlane('ارسم ص = √٢س', { open: true }), null);
  assert.equal(parsePlane('ارسم ص = س² + ١', { open: true }).op, 'function');
});

test('review MATHS-12: «الجذور» are only where the curve meets the axis: no dot at a break, one where it only touches', () => {
  const at = (t, a, b) => roots(readFunction(t), a, b);
  assert.deepEqual(at('tan(x)', -4, 4), [-3.142, 0, 3.142]); assert.deepEqual(at('ظا س', 1, 2), []);
  assert.deepEqual(at('1/(x-2)', -5, 5.3), []); assert.deepEqual(at('1/x', -10, 10), []); assert.deepEqual(at('abs(x)/x', -3.1, 3), []);
  for (const [a, b] of [[-4, 7], [-10, 10], [-2, 7], [0, 6.3]]) assert.deepEqual(at('(x-3)^2', a, b), [3]);
  assert.deepEqual(at('abs(x-1.25)', -10, 10), [1.25]); assert.deepEqual(at('x^2+1', -10, 10), []); assert.deepEqual(at('x^2+0.001', -10, 10), []); assert.deepEqual(at('2^x', -10, 10), []);
  assert.deepEqual(at('x^2-4', -10, 10), [-2, 2]); assert.deepEqual(at('x^3', -3, 3), [0]); assert.deepEqual(at('100x^3 - 100x', -3, 3), [-1, 0, 1]); assert.deepEqual(at('x^2 (x-3)^2', -4, 7), [0, 3]);
  // against the roots they were made from
  for (let i = 0; i < 300; i += 1) {
    const r = [((i * 37) % 81) / 10 - 4, ((i * 53) % 77) / 10 - 3.8].sort((a, b) => a - b); if (r[1] - r[0] < 0.2) continue; const k = [1, -2, 0.5, 30][i % 4];
    assert.deepEqual(at(`${k}(x - ${r[0]})(x - ${r[1]})`.replace(/- -/g, '+ '), -6, 6.1), r.map((v) => Math.round(v * 1000) / 1000 + 0), String(r));
  }
});

// ------------------------------------------------------------------ MATHS-11 «بسّط»

test('review MATHS-11: simplifying starts from the problem as it was written, and says every number the letters may not be', opts, async () => {
  for (const [t, answer, ...line] of [
    ['(٢س + ٤)/(س + ٢)', '2 ، x ≠ -2', '(2x + 4)/(x + 2)', '(2(x + 2)) / (x + 2)', '2', 'x ≠ -2'], ['س²/س', 'x ، x ≠ 0', 'x^2/x', 'x', 'x ≠ 0'], ['٤س²ص/(٦س ص²)', '2x/(3y) ، x ≠ 0، y ≠ 0', '4x^2y/(6xy^2)', '(2x) / (3y)', 'x ≠ 0، y ≠ 0'],
    ['٣(س + ٢) − ٢س', 'x + 6', '3(x + 2) - 2x', 'x + 6'], ['√٥٠', '5√(2)', '√(50)', '5√(2)'], ['(س² − ١)/(س + ١)', 'x - 1 ، x ≠ -1', '(x^2 - 1)/(x + 1)', '((x - 1)(x + 1)) / (x + 1)', 'x - 1', 'x ≠ -1'],
    ['س/س', '1 ، x ≠ 0', 'x/x', '1', 'x ≠ 0'], ['١٢/١٨', '2/3', '12/18', '2/3'], ['١/س + ١/(س+١)', '(2x + 1)/(x^2 + x) ، x ≠ -1، x ≠ 0', '1/x + 1/(x + 1)', '(2x + 1) / (x(x + 1))', 'x ≠ -1، x ≠ 0'], ['(١/س)/(١/س²)', 'x ، x ≠ 0', '(1/x)/(1/x^2)', 'x', 'x ≠ 0'],
  ]) {
    const r = await ask(t, 'simplify'); assert.equal(r.answer, answer, `${t}: ${r.error} ${r.detail}`);
    if (t !== '√٥٠') assert.deepEqual(lines(r), line, t); else assert.equal(shown(r.steps[0].expr), '√50');
    for (const s of r.steps) assert.ok(parseDisplay(s.expr).ok, s.expr);
  }
  assert.equal((await ask('٢/(س² + ١)', 'simplify')).answer, '2/(x^2 + 1)', 'nothing to say where the denominator is never zero');
  assert.equal((await ask('٢³٢⁴', 'evaluate')).ok && shown((await ask('٢³٢⁴', 'evaluate')).steps[0].expr).includes('32'), false, 'not 2^32^4');
});

// ------------------------------------------------------------------ MATHS-14 the tail of an answer

test('review MATHS-14: «عوّض الجواب» works for every kind of answer: the exact value goes in, not «5/2 ≈ 2.5»', opts, async () => {
  assert.deepEqual(valuesOf('x = 5/2 ≈ 2.5'), { x: '5/2' }); assert.deepEqual(valuesOf('x = 30° أو x = 150°'), { x: '30' }); assert.deepEqual(valuesOf('x = 1/2 ≈ 0.5، y = -√(5) ≈ -2.236'), { x: '1/2', y: '-√(5)' });
  for (const [eq, next, answer] of [['٢س + ٣ = ٨', '٣س + ٢', '19/2 ≈ 9.5'], ['٣س = ٢', 'س² + ١', '13/9 ≈ 1.444'], ['س² = ٥', 'س²', '5'], ['س+ص=١, س-ص=٢', 'س + ص', '1'], ['جا س = ٠٫٥', '٢س', '60'], ['٤س² − ١٢س + ٩ = ٠', '٢س', '3'], ['٢س + ٣ = ١١', '٣س + ٢', '14']]) {
    const r = await ask(eq, 'solve'); const kept = new ResultsMemory({}, () => 1e12).add({ expr: eq, answer: r.answer });
    const q = await ask(substitute(next, kept.values), 'evaluate'); assert.equal(q.ok, true, `${eq}: ${r.answer} → ${JSON.stringify(kept.values)}: ${q.error}`); assert.equal(q.answer, answer, eq);
  }
});

test('review MATHS-14: a calculation in degrees answers in degrees, π is π, and no digit is cut', opts, async () => {
  for (const [t, answer] of [
    ['٥ ظا ٣٥', '5×ظا(35°) ≈ 3.501'], ['جتا ٢٠ + ١', 'جتا(20°) + 1 ≈ 1.94'], ['٠٫٥ × جا ٣٥', 'جا(35°)/2 ≈ 0.287'], ['٢^٠٫٥', '√(2) ≈ 1.414'], ['√٢٫٢٥', '1.5'], ['جا ٢س', 'جا(2x°)'], ['١٢٣٤٥٦٧٨٩ × ٩٫٥', '1172839495.5'], ['٢٥٠٠٠٠٠٫٥ × ٤٠٠٠٠٠', '1000000200000'], ['٠٫٠٠٠٠٠١ × ٠٫٥', '0.0000005'], ['٠٫١ + ٠٫٢', '0.3'], ['١٫٢ + ٣٫٤', '4.6'], ['−١٫٥ × ٢', '-3'],
    ['١٫٥ ÷ ٧', '3/14 ≈ 0.214'], ['١/١٠٠٠٠', '1/10000 ≈ 0.0001'], ['٢π × ٣', '6π ≈ 18.85'], ['١/٢', '1/2 ≈ 0.5'], ['ظا ٩٠', 'غير معرّفة'], ['١/٠', 'غير معرّفة'],
  ]) { const r = await ask(t, 'evaluate'); assert.equal(r.answer, answer, `${t}: ${r.error} ${r.detail}`); for (const s of r.steps) assert.ok(parseDisplay(s.expr).ok, s.expr); }
  let r = await ask('٢πس = ٢٠', 'solve'); assert.equal(shown(r.steps[0].expr), '2πx = 20', 'it was ٢·p·i·س on the board'); assert.equal(shown(r.answer), 'x = 10/π ≈ 3.183');
  r = await ask('πس² = ٩π', 'solve'); assert.equal(shown(r.steps[0].expr), 'πx² = 9π'); assert.equal(r.answer, 'x = -3 أو x = 3');
});

test('review MATHS-14: the root of a negative number has no real value, whatever comes after it', opts, async () => {
  for (const t of ['√(−٤)', '√(−٤) × √(−٩)', 'لو(−٥)', '√(٣ − ٥) + ١']) assert.equal((await ask(t, 'evaluate')).answer, 'ما له قيمة حقيقية', t);
  for (const t of ['(−٨)^(١/٣)']) assert.equal((await ask(t, 'evaluate')).ok, false, `${t}: Claude's`);
  assert.equal((await ask('س + √(−٤) = ٢', 'solve')).ok, false);
  for (const t of ['س/٠ = ٣', '(س + ١)/(٢ − ٢) = ١']) assert.equal((await ask(t, 'solve')).ok, false, `${t}: it said x = 0`);
  assert.equal((await ask('√((−٣)²)', 'evaluate')).answer, '3');
});

test('review MATHS (small): a pupil\'s «٤ = س» is checked like «س = ٤», and a number that makes the denominator zero is no answer', opts, async () => {
  for (const [t, ok] of [['٤ = س | ٢س + ٣ = ١١', true], ['س = ٤ | ٢س + ٣ = ١١', true], ['٥ = س | ٢س + ٣ = ١١', false], ['س = ٠ | س²/س = ٠', false], ['س = ٢ | (س² − ٤)/(س − ٢) = ٤', false], ['س = ١/٢ | ٢س = ١', true]]) {
    const r = await ask(t, 'check'); assert.equal(r.correct, ok, `${t}: ${r.answer} ${r.error}`);
  }
  assert.equal((await ask('٤ = ٤ | ٢س = ٨', 'check')).ok, false);
});

// ------------------------------------------------------------------ MATHS-15 a number said in more than one word: solids and the plane

test('review MATHS-15: a solid takes the whole number he said', () => {
  for (const [said, dims] of [
    ['ارسم مكعب طول ضلعه ثلاثة ونص', { a: 3.5 }], ['ارسم مكعب ضلعه ٣ ونص', { a: 3.5 }], ['ارسم اسطوانة نصف قطرها خمسة وارتفاعها خمسة وعشرين', { r: 5, h: 25 }], ['ارسم اسطوانة قطرها ٦ وارتفاعها ٤ ونص', { r: 3, h: 4.5 }],
    ['ارسم اسطوانة ارتفاعها ٥ ونص قطرها ٣', { r: 3, h: 5 }], ['ارسم اسطوانة ارتفاعها خمسة ونص ونصف قطرها ٣', { r: 3, h: 5.5 }], ['ارسم مخروط ارتفاعه مية وخمسة وعشرين سم ونصف قطره واحد وعشرين', { h: 125, r: 21 }], ['ارسم متوازي مستطيلات خمسة وعشرين في ٤ ونص في ثلاثة', { a: 25, b: 4.5, c: 3 }],
    ['ارسم مكعب خمسة وعشرين سم', { a: 25 }], ['ارسم مكعب ثلاث ارباع', { a: 0.75 }], ['ارسم مكعب طول ضلعه خمسة عشر', { a: 15 }], ['ارسم متوازي مستطيلات طوله ٥ وعرضه ٣ وارتفاعه ٢ واحسب المساحة', { a: 5, b: 3, h: 2 }],
    // as before
    ['ارسم مكعب طول ضلعه ٤ واحسب حجمه', { a: 4 }], ['ارسم متوازي مستطيلات ٣ في ٤ في ٥', { a: 3, b: 4, c: 5 }], ['ارسم مخروط نصف قطره ٣ وارتفاعه ٤', { r: 3, h: 4 }], ['ارسم كرة قطرها ١٠', { r: 5 }], ['ارسم مكعب', {}], ['ارسم مكعب طول ضلعه ٣٫٥', { a: 3.5 }],
  ]) assert.deepEqual(parseSolid(said)?.dims, dims, said);
  // what is left over after the number is a part of it he would lose: Claude reads the sentence
  for (const t of ['ارسم مكعب طول ضلعه ثلاثة فاصلة خمسة', 'ارسم مكعب طول ضلعه خمسة ستة', 'ارسم مكعب طول ضلعه ٣ في ٢', 'ارسم مكعب طول ضلعه عشرين وخمسة', 'ارسم متوازي مستطيلات ٣ في ٤', 'ارسم مكعب ٣ ٤']) assert.equal(parseSolid(t), null, t);
});

test('review MATHS-15: the shape on the plane moves, turns and grows by the whole number, and a line that is not s = or p = a number is Claude\'s', () => {
  const T = (t) => parsePlane(t, { open: true, mode: '2d' })?.T ?? null;
  for (const [t, want] of [
    ['اسحبه خمسة وعشرين يمين', { kind: 'translate', dx: 25, dy: 0 }], ['اسحبه ٣ وحدات يسار و وحدتين تحت', { kind: 'translate', dx: -3, dy: -2 }], ['اسحبه ثلاثة ونص فوق', { kind: 'translate', dx: 0, dy: 3.5 }], ['اسحبه ٢ يمين ووحدة فوق', { kind: 'translate', dx: 2, dy: 1 }],
    ['دوره خمسة وأربعين درجة', { kind: 'rotate', angle: 45 }], ['كبره بمعامل اثنين ونص', { kind: 'dilate', k: 2.5 }], ['اعكسه حول ص = خمسة وعشرين', { kind: 'reflect', line: { y: 25 } }], ['اعكسه حول المستقيم س = ٢ ونص', { kind: 'reflect', line: { x: 2.5 } }],
    // as before
    ['اسحبه ٣ يمين و٢ فوق', { kind: 'translate', dx: 3, dy: 2 }], ['اسحبه اثنين يمين وثلاثة تحت', { kind: 'translate', dx: 2, dy: -3 }], ['انسحاب (٣، -٢)', { kind: 'translate', dx: 3, dy: -2 }], ['اسحبه ٤ يسار', { kind: 'translate', dx: -4, dy: 0 }], ['اسحبه ٣ لليمين', { kind: 'translate', dx: 3, dy: 0 }], ['اسحبه ٣ يمين لو سمحت', { kind: 'translate', dx: 3, dy: 0 }], ['اعكسه حول المستقيم الذي معادلته س = ٣', { kind: 'reflect', line: { x: 3 } }],
    ['اعكسه حول س = -٢', { kind: 'reflect', line: { x: -2 } }], ['اعكسه حول المستقيم ص = ٣', { kind: 'reflect', line: { y: 3 } }], ['اعكسه حول المستقيم ص = -س', { kind: 'reflect', line: 'y=-x' }], ['اعكسه حول المستقيم ص = س', { kind: 'reflect', line: 'y=x' }], ['اعكسه حول محور السينات', { kind: 'reflect', line: 'x' }],
    ['دوره ٩٠ درجة مع عقارب الساعة', { kind: 'rotate', angle: -90 }], ['دوره سالب ٩٠ درجة', { kind: 'rotate', angle: -90 }], ['كبره بمعامل ٣ مركزه النقطة (١، ٢)', { kind: 'dilate', k: 3, center: { x: 1, y: 2 } }], ['صغره للنص', { kind: 'dilate', k: 0.5 }], ['كبره مرتين', { kind: 'dilate', k: 2 }], ['صغره بمعامل ٢', { kind: 'dilate', k: 0.5 }], ['كبره ثلاث مرات', { kind: 'dilate', k: 3 }],
  ]) assert.deepEqual(T(t), want, t);
  for (const t of ['اعكسه حول ص = س + ٢', 'اعكسه حول ص = س − ٢', 'اعكسه حول المستقيم س = ص + ١', 'اعكسه حول ٢ص = س', 'اسحبه ٣ يمين ونص', 'انسحاب خمسة وعشرين', 'كبره بمعامل ثلاثة فاصلة خمسة', 'اسحبه ثلاثة فاصلة خمسة يمين']) assert.equal(T(t), null, t);
});
