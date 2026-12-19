// 5.6 «خلفون يشتغل بيده»: the moves where Khalfoun's own body does the maths.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOVES, MOVE_NAMES, SAMPLES, cleanMove, describeMove, linesOf, formatMath, termsOf, toInt, parseMovesRequest } from '../src/core/body-math.js';
import { parseStageRequest } from '../src/core/stage-intents.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { TOOL_GUIDE } from '../src/core/tool-guide.js';
import { ANIMATIONS } from '../src/renderer/animations.js';

test('5.6: one gallery sample for every move, and every sample is a valid move', () => {
  assert.deepEqual(SAMPLES.map((s) => s.move), MOVES);
  for (const m of MOVES) assert.ok(MOVE_NAMES[m], m);
  for (const s of SAMPLES) {
    const c = cleanMove(s);
    assert.ok(c.ok, `${s.move}: ${c.error}`);
    assert.ok(describeMove(c.spec).length > 5);
    assert.ok(Object.keys(linesOf(c.spec)).length >= 1);
  }
});

test('5.6: a wrong shape is refused with words the mind can fix', () => {
  assert.match(cleanMove({ move: 'fly' }).error, /move: one of/);
  assert.match(cleanMove({ move: 'carry', problem: '8 + 5 = 13', answer: '5' }).error, /blank/);
  assert.match(cleanMove({ move: 'sort', problem: '9 × 6 = _', answer: '54', wrong: ['54'] }).error, /wrong/);
  assert.match(cleanMove({ move: 'hop', start: 2, step: 0 }).error, /step/);
  assert.match(cleanMove({ move: 'hop', start: 2, step: 11 }).error, /step/);
  assert.match(cleanMove({ move: 'split', total: 10, groups: 3 }).error, /equal/);
  assert.match(cleanMove({ move: 'morph', lines: ['x = 5'] }).error, /lines/);
  assert.match(cleanMove({ move: 'write', text: 'x'.repeat(41) }).error, /text/);
  assert.ok(!cleanMove(null).ok);
});

test('5.6: the move fills in what it can: choices around the answer, the answer of a written line, the number line', () => {
  const c = cleanMove({ move: 'carry', problem: '8 + _ = 13', answer: '5' }).spec;
  assert.deepEqual(c.choices, ['3', '5', '7']);
  const k = cleanMove({ move: 'carry', problem: '8 + _ = 13', answer: '5', choices: ['4', '6', '9', '10'] }).spec;
  assert.equal(k.choices.length, 4); assert.ok(k.choices.includes('5'), 'the right answer is always there');
  assert.equal(cleanMove({ move: 'write', text: '12 × 3 = 36' }).spec.answer, '36');
  const h = cleanMove({ move: 'hop', start: '٣', step: '−4' }).spec;
  assert.deepEqual([h.start, h.step, h.end, h.lo, h.hi], [3, -4, -1, -2, 4]);
  assert.deepEqual(cleanMove({ move: 'point', lines: ['12 + 7 × 2'], focus: ['8 × 2'] }).spec.focus, [''], 'a focus that is not in the line is dropped');
  assert.deepEqual(cleanMove({ move: 'split', total: 12, groups: 4 }).spec.per, 3);
});

test('5.6: no markup or hidden direction marks reach the card', () => {
  const c = cleanMove({ move: 'pull', question: '<b>6 × 7</b> \u202e= ؟' }).spec;
  assert.doesNotMatch(c.question, /[<>\u202e]/);
});

test('5.6: maths as the class writes it, and terms split for the walking numbers', () => {
  assert.equal(formatMath('-2 + 5 = 3.5'), '−٢ + ٥ = ٣٫٥');
  assert.equal(formatMath('12 - 3', 'latin'), '12 - 3', 'taking away keeps its sign; only a negative number gets −');
  assert.deepEqual(termsOf('3x+5=20'), ['3x', '+', '5', '=', '20']);
  assert.deepEqual(termsOf('2x - 4 = −2'), ['2x', '−', '4', '=', '−2']);
  assert.equal(toInt('١٢'), 12); assert.ok(Number.isNaN(toInt('1.5')));
});

test('5.6: «وريني حركات خلفون» and «سكر الحركات» by voice, without taking the stage library\'s words', () => {
  for (const t of ['وريني حركات خلفون', 'يا خلفون وريني حركات خلفون', 'شغل حركات خلفون', 'وريهم الحركات الجديدة', 'حركات خلفون']) assert.deepEqual(parseMovesRequest(t), { op: 'gallery' }, t);
  for (const t of ['سكر الحركات', 'وقف الحركات']) assert.deepEqual(parseMovesRequest(t), { op: 'close' }, t);
  for (const t of ['افتح مكتبة الحركات', 'الحركات الجاهزة', 'تحرك يمين', 'اشرح الكسور']) assert.equal(parseMovesRequest(t), null, t);
  assert.equal(parseStageRequest('وريني حركات خلفون'), null, 'the stage leaves his moves alone');
});

test('5.6: the body_math tool checks the move first, then shows it on the card', async () => {
  const ui = [];
  const ctx = { run: async () => ({ ok: true }), ui: async (kind, p) => { ui.push([kind, p]); return { ok: true }; }, sleep: async () => {}, askFirst: () => true };
  const tools = Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t]));
  const t = tools.body_math;
  assert.ok(t, 'the tool exists');
  assert.match(t.description, /^Not for /m);
  assert.ok(TOOL_GUIDE.body_math);
  const r = await t.handler({ move: 'carry', problem: '8 + _ = 13', answer: '5', choices: ['3', '5', '7'] });
  assert.ok(!r.isError, r.content[0].text);
  assert.equal(ui[0][0], 'body_math');
  assert.equal(ui[0][1].op, 'show'); assert.equal(ui[0][1].move, 'carry');
  assert.match(r.content[0].text, /يشيل الرقم/);
  const bad = await t.handler({ move: 'split', total: 10, groups: 3 });
  assert.ok(bad.isError);
  assert.equal(ui.length, 1, 'nothing opened for a wrong shape');
  await t.handler({ op: 'close' });
  assert.deepEqual(ui.at(-1), ['body_math', { op: 'close' }]);
});

test('5.6: the moves he makes with his whole body are real animations, and the mind is told to use them', () => {
  for (const n of ['present', 'clap']) assert.ok(ANIMATIONS[n], n);
  const persona = readFileSync(new URL('../src/core/claude-persona.js', import.meta.url), 'utf8');
  assert.match(persona, /body_math/);
  assert.match(persona, /شغّال دايماً/);
});
