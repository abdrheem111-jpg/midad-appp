// Khalfoun 4.9: a sharper read of the screen (broken lines read again, enlarged) and clearer, livelier explanations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lineDoubt, doubtfulLines, betterReading, rereadRect, doubtNote } from '../src/core/ocr-check.js';
import { clarify, clarifyNote, splitSay, LONG_SAY_WORDS, IDLE_VERBS } from '../src/core/clear-explain.js';
import { buildStageScene } from '../src/core/stage-script.js';
import { VERBS } from '../src/core/motion-verbs.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => readFileSync(join(ROOT, p), 'utf8');

test('4.9: clean lines are trusted, broken OCR lines are not', () => {
  for (const ok of ['حل المعادلة التالية: 2x + 3 = 11', 'الدرس الثالث: الكسور العشرية', 'Find the value of x', '٣٤٥ + ١٢٨ = ؟']) assert.ok(lineDoubt(ok).score < 0.35, ok);
  assert.ok(lineDoubt('ا ل م ع ا د ل ة').why.includes('scattered'));
  assert.ok(lineDoubt('سx2ص = ab٣').why.includes('mixed'));
  assert.ok(lineDoubt('| ~ ¦ ` | ~ ¦').score >= 0.35);
  assert.ok(lineDoubt('اااااا llllll').why.includes('repeat'));
  assert.equal(lineDoubt('').score, 1);
});

test('4.9: only the few worst real lines are read again, worst first', () => {
  const r = { x: 100, y: 50, w: 300, h: 24 };
  const lines = [
    { id: 'L1', text: 'الدرس الثالث', rect: r },
    { id: 'L2', text: 'ا ل م ع ا د ل ة', rect: r },
    { id: 'L3', text: '| ~ ¦ ` | ~ ¦ x', rect: r },
    { id: 'L4', text: 'سx2ص', rect: { ...r, w: 5 } }, // too small to read again
  ];
  const d = doubtfulLines(lines, { max: 3 });
  assert.deepEqual(d.map((l) => l.id).sort(), ['L2', 'L3']);
  assert.ok(d[0].doubt >= d[1].doubt);
  assert.equal(doubtfulLines(lines, { max: 1 }).length, 1);
});

test('4.9: the enlarged second reading wins only when it is clearly better', () => {
  assert.equal(betterReading('ا ل م ع ا د ل ة', 'المعادلة الأولى'), 'المعادلة الأولى');
  assert.equal(betterReading('حل المعادلة', 'ح ل ا ل'), 'حل المعادلة');
  assert.equal(betterReading('حل المعادلة', ''), 'حل المعادلة');
  assert.deepEqual(rereadRect({ x: 2, y: 3, w: 100, h: 20 }, { width: 104, height: 500 }), { x: 0, y: 0, w: 104, h: 32 });
  assert.match(doubtNote(['L2', 'L5']), /L2، L5/);
  assert.equal(doubtNote([]), '');
});

test('4.9: read_screen reads the unsure lines again and tells the brain which are still unsure', () => {
  const eyes = src('src/main/brain/eyes.js');
  assert.match(eyes, /doubtfulLines\(text\.lines, \{ max: 3 \}\)/);
  assert.match(eyes, /betterReading\(ln\.text, second\)/);
  assert.match(eyes, /text\.unsure = unsure/);
  assert.match(src('src/main/brain/tools.js'), /if \(r\.unsure\?\.length\) head\.push\(doubtNote\(r\.unsure\)\)/);
});

const long = 'الماء يتبخر من البحر لما تسخنه الشمس، ويطلع فوق في السماء على شكل بخار خفيف ما نشوفه، وبعدين يبرد هناك فوق ويتجمع على شكل غيوم كبيرة بيضاء ورمادية';

test('4.9: a long sentence becomes two beats, the second pointing back at the picture', () => {
  assert.ok(long.split(' ').length > LONG_SAY_WORDS);
  const parts = splitSay(long);
  assert.equal(parts.length, 2);
  assert.equal(parts.join(' '), long);
  assert.equal(splitSay('جملة قصيرة'), null);
  const script = { title: 'دورة الماء', subject: 'science', beats: [{ say: long, add: [{ type: 'icon', id: 'sun', icon: '☀️', text: 'الشمس' }] }] };
  const { script: s2, changes } = clarify(script);
  assert.equal(changes.split, 1);
  assert.equal(s2.beats.length, 2);
  assert.deepEqual(s2.beats[1].mark, [{ id: 'sun', style: 'glow' }]);
  assert.equal(script.beats.length, 1, 'the input is not changed');
  const scene = buildStageScene(s2);
  assert.ok(scene.ok);
  assert.equal(scene.beats.length, 2);
});

test('4.9: a beat that only talks moves something, with varied motions and gestures', () => {
  const beats = [{ say: 'هذا القلب', add: [{ type: 'icon', id: 'h', icon: '❤️', text: 'القلب' }] }, { say: 'يضخ الدم' }, { say: 'لكل الجسم' }, { say: 'طول الوقت' }];
  const { script, changes } = clarify({ title: 'القلب', subject: 'science', beats });
  assert.equal(changes.moved, 3);
  const verbs = script.beats.slice(1).map((b) => b.do[0].verb);
  assert.equal(new Set(verbs).size, 3, 'three different motions');
  for (const v of verbs) assert.ok(VERBS.includes(v) && IDLE_VERBS.includes(v));
  assert.equal(script.beats.at(-1).gesture, 'present');
  assert.ok(script.beats.every((b) => b.gesture));
  assert.ok(buildStageScene(script).ok);
  assert.match(clarifyNote(changes), /حركت شي في ٣|حركت شي في 3/);
});

test('4.9: the same motion three beats running is swapped for a cousin; the brain\'s own choices stay', () => {
  const add = [{ type: 'icon', id: 'a', icon: '⭐', text: 'نجمة' }];
  const beats = [{ say: 'واحد', add, do: [{ verb: 'pulse', id: 'a' }], gesture: 'nod' }, { say: 'اثنين', do: [{ verb: 'pulse', id: 'a' }], gesture: 'nod' }, { say: 'ثلاثة', do: [{ verb: 'pulse', id: 'a' }], gesture: 'nod' }];
  const { script, changes } = clarify({ title: 'عد', beats });
  assert.equal(changes.varied, 1);
  assert.notEqual(script.beats[2].do[0].verb, 'pulse');
  assert.ok(script.beats.every((b) => b.gesture === 'nod'));
  assert.equal(changes.gestures, 0);
  assert.equal(clarifyNote({ split: 0, moved: 0, varied: 0 }), '');
  // templates are hand-checked: only the brain's own scripts are tidied
  assert.match(src('src/main/brain/tools.js'), /if \(!p\.template\) \{ const c = clarify\(script\)/);
});
