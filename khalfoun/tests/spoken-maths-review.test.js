// The review of 5.12: maths said to the pupils. Every line goes the road of the app (speakableText:
// speechHygiene → teacherMath → prepareForTTS) and must come out as a maths teacher says it in Arabic:
// no sign lost, no power read as a factor, no bracket left open, no page number out of a point.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { speakableText } from '../src/renderer/voice-out.js';
import { mathDeck } from '../src/core/math-deck.js';
import { mathText } from '../src/core/math-sketch.js';
import { khalfounTools } from '../src/main/brain/tools.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
/** What the voice gets, without the few vowels it needs. */
const said = (t) => speakableText(t, {}).replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/\n/g, ' ');

// ------------------------------------------------------------------ his own solutions, as they are said

test('review VOICE-3: the steps of a solution keep their powers, in the bubble and in the voice (Claude\'s two tools)', async () => {
  const shown = []; let answer = '6x^5';
  const tools = khalfounTools({
    screen: { size: () => ({ width: 1280, height: 720 }), pictureScale: () => 1, toOverlay: (x, y) => ({ x, y }) }, students: () => [], settings: () => ({}), memory: () => ({ digits: 'arabic' }),
    math: { solve: async () => ({ ok: true, answer, steps: [{ expr: 'x', why: 'المسألة' }, { expr: answer, why: 'نبسّط' }] }) },
    ui: async (kind, p) => { if (kind === 'steps') shown.push(...p.steps.map((s) => s.say)); return { ok: true }; },
  });
  const solve = tools.find((t) => t.name === 'math'); const steps = tools.find((t) => t.name === 'steps');
  const last = async (a) => { shown.length = 0; answer = a; await solve.handler({ task: 'simplify', expr: 'x' }); return shown.at(-1); };
  assert.equal(await last('6x^5'), 'نبسّط. ٦س⁵'); assert.equal(said(shown.at(-1)), 'نبسط. ستة سين أس خمسة');
  assert.equal(said(await last('3x^2 + 2')), 'نبسط. ثلاثة سين تربيع زائد اثنين');
  assert.equal(said(await last('x^(-2)')), 'نبسط. سين أس سالب اثنين', 'never the opposite value');
  assert.equal(said(await last('2^10')), 'نبسط. اثنين أس عشرة');
  shown.length = 0; await steps.handler({ steps: [{ say: 'الجواب س^٧ + ٤س^٣' }, { say: 'س^(-٢)' }] });
  assert.deepEqual(shown.map(said), ['الجواب سين أس سبعة زائد أربعة سين تكعيب', 'سين أس سالب اثنين']);
});

test('review VOICE-3: the solution he says by himself (no Claude) and the lesson board go the same way', () => {
  const deck = mathDeck({ answer: '6x^5', steps: [{ expr: 'x^2 - 9', why: 'فرق بين مربعين: أ^2 - ب^2' }, { expr: '6x^5', why: 'نبسّط' }] }, { size: { width: 1280, height: 720 }, explain: true, digits: 'arabic' });
  const lines = deck.map((s) => said(mathText(s.say, { digits: 'arabic', office: true })));
  assert.match(lines[0], /تربيع ناقص .*تربيع/); assert.equal(lines[1], 'نبسط. ستة سين أس خمسة');
  assert.equal(mathText('x^(−2)', { digits: 'arabic', office: true }), 'س⁻²', 'the long minus is raised too');
  // the marks for the ink layer are never thrown away again: a voice and a bubble take the real raised signs
  for (const f of ['src/renderer/overlay.js', 'src/main/brain/tools.js']) assert.doesNotMatch(read(f), /mathText\([^\n]*\.replace\(\/\[\\uE000/, f);
});

// ------------------------------------------------------------------ brackets

test('review VOICE-12: every bracket that is closed was opened: two side by side, a common factor, signed numbers', () => {
  for (const [t, words] of [
    ['(س + ٣)(٢س + ١)', 'قوس سين زائد ثلاثة سكر القوس في قوس اثنين سين زائد واحد سكر القوس'],
    ['(س - ٢)(س - ٣) = ٠', 'قوس سين ناقص اثنين سكر القوس في قوس سين ناقص ثلاثة سكر القوس يساوي صفر'],
    ['(س + ١)²(س - ٢)', 'قوس سين زائد واحد سكر القوس تربيع في قوس سين ناقص اثنين سكر القوس'],
    ['س(س + ٣) = ٠', 'سين في قوس سين زائد ثلاثة سكر القوس يساوي صفر'],
    ['(-٣) + (-٥) = -٨', 'سالب ثلاثة زائد سالب خمسة يساوي سالب ثمانية'], // it was one bracket around both
    ['(-٣)(-٤) = ١٢', 'سالب ثلاثة ضرب سالب أربعة يساوي اثنا عشر'],
    ['٢(٣) + ١ = ٧', 'اثنين ضرب ثلاثة زائد واحد يساوي سبعة'],
    ['((س + ١)² - ٤)', 'قوس قوس سين زائد واحد سكر القوس تربيع ناقص أربعة سكر القوس'],
    ['السؤال ٣(٢)', 'السؤال ثلاثة اثنين'],
    ['افتح قوس (س + ١)', 'افتح قوس سين زائد واحد سكر القوس'],
  ]) assert.equal(said(t), words, t);
  const two = said('حلل: (٢س + ١)(س + ٣)(س - ٤)').split(' ');
  assert.equal(two.filter((w) => w === 'قوس').length, two.filter((w) => w === 'القوس').length);
});
