import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDisplay, layout, alignSteps, diffSteps, mathPlain, keyOf, isMathy, MIRROR } from '../src/core/math-layout.js';
import { mathDeck } from '../src/core/math-deck.js';
import { cleanSketch } from '../src/core/math-sketch.js';
import { createMathEngine } from '../src/main/math/engine.js';

const K = (s) => keyOf(parseDisplay(s).tree);
const texts = (box) => box.items.filter((it) => it.k === 't');
const glyph = (box, s) => texts(box).find((it) => it.s === s);
const cx = (it) => it.x + it.w / 2;

test('math layout: the solver\'s lines become trees (SymPy\'s reading: 1/2x is ½·x)', () => {
  assert.equal(K('2x + 3 = 11'), 'rel(sum(prod(num:2·id:x)+num:3)=num:11)');
  assert.equal(K('x = 11/2'), 'rel(id:x=frac(num:11/num:2))');
  assert.equal(K('1/2x'), 'prod(frac(num:1/num:2)·id:x)', '1/2x is (1/2)·x, as the engine solved it');
  assert.equal(K('1/(2x)'), 'frac(num:1/prod(num:2·id:x))');
  assert.equal(K('2x/3'), 'frac(prod(num:2·id:x)/num:3)');
  assert.equal(K('x = (5 ± √13) / 2'), 'rel(id:x=frac(sum(num:5±sqrt(num:13))/num:2))');
  assert.equal(K('x^(1/2)'), 'pow(id:x^frac(num:1/num:2))', 'the brackets of a power go: the exponent is raised');
  assert.equal(K('|x - 3| = 5'), 'rel(abs(sum(id:x−num:3))=num:5)');
  assert.equal(K('جا(30°)'), 'fn:sin((post(num:30°)))');
  assert.equal(K('جا ٣٠'), 'fn:sin(num:30)');
  assert.equal(K('x ≤ -2'), 'rel(id:x≤neg(num:2))');
  assert.equal(K(']−∞ ، 4]'), 'iv(falseneg(inf:∞),num:4true)', 'open at −∞, closed at 4');
  assert.equal(K('[3 ، ∞['), 'iv(truenum:3,inf:∞false)');
  assert.equal(K('س = ٤/ك'), K('x = 4/k'), 'Arabic and Latin are the same maths');
  assert.equal(K('٢س² + ٣٫٥ = ١١'), 'rel(sum(prod(num:2·pow(id:x^num:2))+num:3.5)=num:11)');
  assert.equal(K('-1/x^2'), 'neg(frac(num:1/pow(id:x^num:2)))', 'the minus goes in front of the fraction');
  assert.equal(K('المميز = ب² − ٤أج = 13'), 'rel(text:المميز=sum(pow(id:b^num:2)−prod(num:4·id:a·id:c))=num:13)');
  const words = parseDisplay('ما لها حلول حقيقية');
  assert.equal(words.ok, true); assert.equal(words.tree.t, 'text');
  assert.equal(isMathy(words.tree).maths, false);
  assert.equal(isMathy(parseDisplay('٢س + ٣ = ١١').tree).maths, true);
  const broken = parseDisplay('(x + 1 = 2');
  assert.equal(broken.ok, false, 'never throws: a broken line comes back as text');
  assert.equal(broken.tree.t, 'text');
});

test('math layout: right to left as the Omani book reads, digits never reordered, signs mirrored', () => {
  const box = layout(parseDisplay('2x + 3 = 11').tree, { size: 40 });
  const two = glyph(box, '٢'); const x = glyph(box, 'س'); const eleven = glyph(box, '١١');
  assert.ok(two && x && eleven, JSON.stringify(texts(box).map((t) => t.s)));
  assert.ok(cx(two) > cx(x), 'the coefficient ٢ is read first: on the right of س');
  assert.ok(cx(eleven) < cx(glyph(box, '=')), '١١ is on the left of «=»');
  assert.ok(texts(box).every((t) => !/[0-9xy]/.test(t.s)), 'Arabic digits and س ص');
  // left to right is the exact mirror
  const ltr = layout(parseDisplay('2x + 3 = 11').tree, { size: 40, dir: 'ltr' });
  for (const t of texts(box)) {
    const twin = texts(ltr).find((u) => u.s === t.s);
    assert.ok(Math.abs(cx(t) - (box.w - cx(twin))) < 0.01, t.s);
  }
  // ≤ read from the right is drawn as ≥ (Unicode mirroring done by us, not the browser)
  const ineq = layout(parseDisplay('x <= 4').tree, { size: 40 });
  assert.ok(glyph(ineq, '≥') && !glyph(ineq, '≤'));
  assert.ok(glyph(layout(parseDisplay('x <= 4').tree, { size: 40, dir: 'ltr' }), '≤'));
  assert.equal(MIRROR['<'], '>');
  // decimals: ٫ in Arabic, . in Latin
  assert.ok(glyph(layout(parseDisplay('x = 3.5').tree, {}), '٣٫٥'));
  assert.ok(glyph(layout(parseDisplay('x = 3.5').tree, { digits: 'latin', dir: 'ltr' }), '3.5'));
  assert.ok(glyph(layout(parseDisplay('x = 4/k').tree, {}), 'ك'), 'no Latin k on an Arabic board');
});

test('math layout: stacked fractions, raised powers on the reading side, a mirrored root sign', () => {
  const f = layout(parseDisplay('x = (5 ± √13) / 2').tree, { size: 40 });
  const bar = f.items.find((it) => it.k === 'r');
  assert.ok(bar, 'a fraction bar');
  const five = glyph(f, '٥'); const two = glyph(f, '٢');
  assert.ok(five.y < bar.y && two.y > bar.y + bar.h, 'numerator above the bar, denominator under it');
  assert.ok(bar.w >= Math.max(...texts(f).filter((t) => t.y < bar.y).map((t) => t.x + t.w)) - Math.min(...texts(f).filter((t) => t.y < bar.y).map((t) => t.x)), 'the bar covers the numerator');
  assert.ok(Math.abs(cx(two) - (bar.x + bar.w / 2)) < 0.5, 'the denominator is centred');
  assert.ok(!f.items.some((it) => it.k === 't' && /[()]/.test(it.s)), 'no brackets around a stacked numerator');
  // the root: hook on the right in right-to-left, the bar running left over the number
  const r = layout(parseDisplay('√(13)').tree, { size: 40 });
  const path = r.items.find((it) => it.k === 'p');
  const top = path.pts.at(-1); const hook = path.pts[0];
  assert.ok(hook[0] > top[0], 'right to left: the hook is on the right');
  const rl = layout(parseDisplay('√(13)').tree, { size: 40, dir: 'ltr' }).items.find((it) => it.k === 'p');
  assert.ok(rl.pts[0][0] < rl.pts.at(-1)[0], 'left to right: the hook is on the left');
  // the power: small, raised, after its base in reading order (left of it in right to left)
  const p = layout(parseDisplay('x^2').tree, { size: 40 });
  const base = glyph(p, 'س'); const exp = glyph(p, '٢');
  assert.ok(exp.size < base.size && exp.y < base.y - 10 && cx(exp) < cx(base));
  // nested fractions get smaller but stay readable; mixed numbers when asked
  const n = layout(parseDisplay('(1/2)/(3/4)').tree, { size: 40 });
  assert.ok(Math.min(...texts(n).map((t) => t.size)) >= 40 * 0.6);
  const mixed = layout(parseDisplay('7/2').tree, { size: 40, mixed: true });
  assert.ok(glyph(mixed, '٣') && glyph(mixed, '١') && glyph(mixed, '٢'), '٧/٢ → ٣ ½');
  assert.ok(cx(glyph(mixed, '٣')) > cx(glyph(mixed, '١')), 'the whole number is read first');
});

test('math layout: the minus sign follows the direction, or stays where the teacher wants it', () => {
  const at = (o) => { const b = layout(parseDisplay('x = -2').tree, { size: 40, ...o }); return cx(glyph(b, '−')) - cx(glyph(b, '٢')); };
  assert.ok(at({}) > 0, 'right to left: the minus is read first, on the right');
  assert.ok(at({ minusSide: 'left' }) < 0);
  assert.ok(at({ dir: 'ltr' }) < 0);
  assert.ok(at({ dir: 'ltr', minusSide: 'right' }) > 0);
});

test('math layout: every «=» in one column, and the part that changed is marked', () => {
  const lines = ['2x + 3 = 11', '2x = 11 - 3', '2x = 8', 'x = 8 / 2', 'x = 4'];
  const boxes = lines.map((l) => layout(parseDisplay(l).tree, { size: 40 }));
  const lefts = alignSteps(boxes, 500);
  const cols = boxes.map((b, i) => lefts[i] + b.anchor);
  assert.ok(cols.every((c) => Math.abs(c - cols[0]) < 0.01), JSON.stringify(cols));
  // the changed part: only «− ٣» is new in the second line
  const t = parseDisplay('2x = 11 - 3').tree;
  const ids = diffSteps('2x + 3 = 11', t);
  assert.equal(ids.size, 1);
  const marked = layout(t, { size: 40, highlight: ids });
  assert.deepEqual(texts(marked).filter((it) => it.hl).map((it) => it.s).sort(), ['٣', '−'].sort());
  assert.equal(marked.hls.length, 1);
  assert.equal(diffSteps('2x = 8', 'x = 8 / 2').size, 2, 'both sides changed');
  assert.equal(diffSteps(null, '2x = 8').size, 0);
  assert.equal(diffSteps('x = (5 ± √13) / 2', 'x = 5/2 - √(13)/2 ≈ 0.697').size, 3, 'two new terms, and a new «≈» side as a whole');
  assert.equal(diffSteps('x^2 - 4 < 0', 'نختبر إشارة كل فترة').size, 0);
});

test('math layout: plain text for speech and Word', () => {
  assert.equal(mathPlain('2x^2 + 3 = 11'), '٢س² + ٣ = ١١');
  assert.equal(mathPlain('x = (5 ± √13) / 2'), 'س = (٥ ± √١٣)/٢');
  assert.equal(mathPlain(']−∞ ، 4]'), ']−∞ ، ٤]');
  assert.equal(mathPlain('x = 3.5', { digits: 'latin' }), 'x = 3.5');
});

test('maths deck: typeset lines with «=» in one column, the previous line for colouring, inside a box', () => {
  const r = { answer: 'x = 4', steps: [{ expr: '2x + 3 = 11', why: 'المسألة' }, { expr: '2x = 8', why: 'نطرح ٣' }, { expr: 'x = (5 ± √13) / 2', why: 'القانون' }, { expr: 'x = 4', why: 'الحل' }] };
  const d = mathDeck(r, { show: 'steps', size: { width: 1568, height: 882 } });
  const items = d.map((s) => s.items[0]);
  assert.ok(items.every((it) => it.type === 'math' && it.align === 'eq'));
  assert.ok(items.every((it) => it.x === items[0].x), 'one column for «=»');
  assert.equal(items[0].prev, undefined); assert.equal(items[1].prev, '2x + 3 = 11');
  assert.ok(items[0].size >= 34, 'big enough for a projector');
  assert.ok(items[2].y - items[1].y > items[1].y - items[0].y + 10, 'a fraction line takes more room');
  const box = { x: 100, y: 200, w: 600, h: 400 };
  const inBox = mathDeck(r, { show: 'steps', size: { width: 1568, height: 882 }, box });
  for (const s of inBox) for (const it of s.items) assert.ok(it.y >= box.y && it.y <= box.y + box.h && it.x >= box.x && it.x <= box.x + box.w, JSON.stringify(it));
  const shapes = cleanSketch(d[1].items, { pt: (x, y) => ({ x: x / 2, y: y / 2 }), len: (v) => v / 2, digits: 'arabic' });
  assert.deepEqual([shapes[0].type, shapes[0].expr, shapes[0].prev, shapes[0].align], ['math', '2x = 8', '2x + 3 = 11', 'eq']);
  assert.equal(shapes[0].x, items[1].x / 2);
});

test('every line the real maths engine writes is typeset (no fallback to plain text)', { timeout: 240000 }, async () => {
  const e = createMathEngine();
  const cases = [['solve', '٢س + ٣ = ١١'], ['solve', 'x^2-5x+3=0'], ['solve', 'x^2 - 4 < 0'], ['solve', '-2 < 2x+1 < 5'], ['solve', 'x/4 = 3/2'],
    ['simplify', '(x^2-1)/(x+1)'], ['solve', '3/(x-1) = 2'], ['solve', 'k x + 3 = 7'], ['integral', 'x^(1/2)'], ['solve', '2x^2 + 3x - 2 = 0'],
    ['solve', 'x^2 >= 9'], ['evaluate', 'sqrt(50)'], ['factor', '4x^2-25'], ['solve', '0.5x + 1 = 3'], ['derivative', 'sqrt(x)+1/x'], ['solve', '1/2x + 3 = 7'],
    ['solve', '-3x + 2 < 11'], ['solve', '2x+y=7, x-y=2'], ['solve', 'جا س = ٠٫٥'], ['evaluate', 'جا ٣٠'], ['solve', '|x-3|=5'], ['check', 'x=4 | 2x+3=11'],
    ['solve', 'x^2+x+1=0'], ['solve', 'x^2 - 6x + 9 = 0'], ['simplify', 'sqrt(x^2)'], ['evaluate', 'ظا ٩٠'], ['solve', '2(x+1) = 3(x-2)']];
  try {
    for (const [task, expr] of cases) {
      const r = await e.solve(task, expr);
      assert.equal(r.ok, true, `${task} ${expr}: ${r.error}`);
      for (const line of [r.answer, ...r.steps.map((s) => s.expr)]) {
        const p = parseDisplay(line);
        assert.equal(p.ok, true, `«${line}» (${task} ${expr}) did not parse: ${p.warnings}`);
        assert.ok(layout(p.tree, { size: 40 }).w > 0);
      }
    }
    const q = await e.solve('solve', 'x^2-5x+3=0');
    assert.ok(q.steps.some((s) => s.expr.includes('√(13)')), 'the root comes with its brackets');
  } finally { e.close(); }
});

test('3.4 a stacked fraction drops the brackets around its top and bottom (as the book writes it)', async () => {
  const { parseDisplay } = await import('../src/core/math-layout.js');
  const t = parseDisplay('(x^2 - 1)/(x + 1)').tree;
  const f = t.t === 'frac' ? t : (t.kids || []).find((k) => k.t === 'frac') || t;
  assert.equal(f.t, 'frac');
  assert.notEqual(f.num.t, 'group');
  assert.notEqual(f.den.t, 'group');
});
