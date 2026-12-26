// The review of 5.12, explaining on the screen: the whole real page (fixtures/ears-page.mjs) with an explanation
// on the card. His voice is the online one's stand-in (a word every 420 ms), the teacher's sentences go in as sound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage, run } from './fixtures/ears-page.mjs';
import { TEXTBOOK_OCR, TEXTBOOK_FIGURE } from './fixtures/screen-pages.js';
import { buildScreenState } from '../src/core/screen-state.js';

const p = await openPage({ claude: true, voice: true, mind: () => [{ text: '[quiet]' }] });
const { k, b } = p; const L = k.liveExplain;
setInterval(() => { if (L.raf) L.frame(); }, 40); // the card's drawings (the fixture leaves the page's own frames out)
const talks = () => Boolean(k.voiceOut.speaking || k.voiceOut.farBusy);
const until = async (ok, ms = 60000) => { for (let i = 0; i < ms / 100 && !ok(); i += 1) await p.room(100); assert.ok(ok(), `not reached: ${JSON.stringify(L.state())}`); };
const at = (i, phase, voice) => () => L.i === i && L.phase === phase && talks() === voice;
/** «دورة الماء» plays in an open session: step 1 is a sentence, step 3 begins with a question to the class. */
const water = async () => { L.close(); await p.reset(); p.echo = 0.02; k.turn.barge.kNoRef = 0.02; k.turn.barge.learnedNoRefMs = 5000; k.hear('اشرح دورة الماء', { typed: true }); await run(200); k.startSession(); assert.equal(L.scene.title, 'دورة الماء في الطبيعة'); };
const SAYS = (i) => L.scene.beats[i].say;
const button = (label) => [...L.root.querySelectorAll('.live-btn')].find((x) => x.textContent === label);

// ---------------------------------------------------------------- EXPLAIN-1: he waits when he is told to, or talked over
for (const w of ['وقف', 'خلاص', 'اسكت', 'بس يا خلفون', 'لحظة', 'وقف الشرح', 'سالم اجلس مكانك وانتبه معي']) {
  test(`EXPLAIN-1: «${w}» said over an explanation: it waits, and «كمل» says the cut sentence again`, async () => {
    await water(); await until(at(1, 'play', true)); await p.room(1500); p.take();
    await p.says(w, { level: 0.3 }); await p.room(20000);
    assert.deepEqual(p.said, [], 'he says nothing more');
    assert.equal(L.paused, true); assert.equal(L.i, 1);
    assert.match(p.shown.at(-1) || '', /كمل/, 'the teacher is told how to go on');
    k.startSession();
    await p.says('كمل', { level: 0.3 });
    assert.deepEqual(p.said, [SAYS(1)]); assert.equal(L.paused, false);
    await until(() => L.i === 2);
  });
}

for (const w of ['خلاص', 'بس', 'اسكت', 'كفاية', 'وقف']) {
  test(`EXPLAIN-1: «${w}» while the class thinks about his question: the explanation waits, the session stays`, async () => {
    await water(); await until(at(2, 'ask', false)); p.take();
    await p.says(w); await p.room(15000);
    assert.deepEqual(p.said, []); assert.equal(L.paused, true);
    assert.equal(k.inSession, true);
    await p.says('كمل');
    assert.equal(L.paused, false);
  });
}

test('EXPLAIN-1: «خلاص» a second time, with the explanation already waiting, ends the session as always', async () => {
  await water(); await until(at(2, 'ask', false));
  await p.says('خلاص'); assert.equal(k.inSession, true);
  await p.says('خلاص'); assert.equal(k.inSession, false); assert.equal(L.paused, true);
});

test('EXPLAIN-1: «لحظة» after «وقف» does not start him again', async () => {
  await water(); await until(at(2, 'ask', false));
  await p.says('وقف'); await p.room(3000); p.take();
  await p.says('لحظة'); await p.room(9000);
  assert.equal(L.paused, true); assert.deepEqual(p.said, []);
});

test('EXPLAIN-1: «كمل» said over him goes on to the next step (not the same sentence again)', async () => {
  await water(); await until(at(0, 'hold', true)); p.take();
  await p.says('يا خلفون كمل', { level: 0.3 }); await until(() => p.said.length > 0, 9000);
  assert.deepEqual(p.said, [SAYS(1)]);
});

test('EXPLAIN-1: «أبطأ» said over him: slower, and he goes on by himself', async () => {
  await water(); await until(at(1, 'hold', true)); p.take();
  await p.says('يا خلفون أبطأ', { level: 0.3 });
  assert.ok(L.speed < 1); assert.equal(L.paused, false);
  await until(() => p.said.length > 0, 3000);
  assert.deepEqual(p.said, [SAYS(1)]);
});

test('EXPLAIN-1: the microphone button and the phone: he does not go on over the teacher', async () => {
  await water(); await until(at(1, 'play', true)); p.take();
  p.$('mic').click(); await run(200);
  assert.equal(L.paused, true); await p.room(9000); assert.ok(!p.said.some((t) => L.scene.beats.some((x) => x.say === t)));
  await water(); await until(at(1, 'play', true)); p.take();
  p.earAnswers = { ok: true, text: 'سالم اجلس مكانك' }; k.onPhoneSay(new Uint8Array(100)); await p.room(9000);
  assert.equal(L.paused, true); assert.deepEqual(p.said, []);
  p.earAnswers = { ok: true, text: 'كمل' }; k.onPhoneSay(new Uint8Array(100)); await run(300);
  assert.deepEqual(p.said, [SAYS(1)]);
});

// ---------------------------------------------------------------- EXPLAIN-7: nothing of the explanation is lost, no answer is given away
test('EXPLAIN-7: stopped in the middle of a sentence without talking over him (typed, or ⏸): «كمل» and ▶ say it again', async () => {
  await water(); await until(at(1, 'play', true)); await p.room(1000); p.take();
  k.hear('وقف الشرح', { typed: true }); await p.room(4000); assert.equal(talks(), false); assert.equal(L.paused, true);
  k.hear('كمل', { typed: true }); await run(100); assert.deepEqual(p.take().said, [SAYS(1)]);
  await p.room(1000); button('⏸').click(); await p.room(3000); p.take();
  button('▶').click(); await run(100); assert.deepEqual(p.said, [SAYS(1)]);
});

test('EXPLAIN-7: a pause after the sentence was over goes on from there', async () => {
  await water(); await until(at(2, 'ask', false)); p.take();
  k.hear('وقف الشرح', { typed: true }); await p.room(3000);
  k.hear('كمل', { typed: true }); await run(100); assert.deepEqual(p.said, [SAYS(2)]); // the class has thought: the answer
});

test('EXPLAIN-7: «عيد» while the class is thinking says the question again, not the answer', async () => {
  await water(); await until(at(2, 'ask', false)); p.take();
  await p.says('عيد');
  assert.deepEqual(p.said, [L.scene.beats[2].ask]); assert.equal(L.phase, 'ask');
  await until(() => p.said.length > 1, 30000); assert.equal(p.said[1], SAYS(2));
});

// ---------------------------------------------------------------- EXPLAIN-9: the buttons stop his voice
for (const label of ['⏸', '✕']) {
  test(`EXPLAIN-9: ${label} on the card stops his voice too`, async () => {
    await water(); await until(at(1, 'play', true)); await p.room(1000);
    button(label).click(); assert.equal(talks(), false);
  });
}

test('EXPLAIN-9: closing a card that has nothing more to say does not cut something else he is saying', async () => {
  await water(); await until(() => !L.running, 120000);
  k.voiceOut.speak('الواجب صفحة عشرين يا شباب.'); await p.room(500); button('✕').click();
  assert.equal(talks(), true); k.voiceOut.stop();
});

// ---------------------------------------------------------------- EXPLAIN-10: the explanation drawn on the book's own page
const LAYER = k.screenUi.layer;
const LONG = 'هذي المعطيات اللي نحتاجها في السؤال: الطول ثمانية سنتيمتر والعرض خمسة سنتيمتر، وانتبهوا إن الوحدة وحدة سنتيمتر في الطرفين، فما نحتاج نحول شي قبل ما نضرب.';
const STEPS = [
  { op: 'circle', target: 'q3', say: 'شوفوا السؤال الثالث، يطلب منا مساحة المستطيل.' },
  { op: 'underline', target: 'p2', text: 'المعطيات', say: LONG },
  { op: 'arrow', target: 'f1', text: 'هذا المستطيل', say: 'وهذا الشكل اللي يتكلم عنه السؤال.' },
];
const page = async (quietFirst = 0) => {
  L.close(); LAYER.clear(); await p.reset(); p.echo = 0.02; k.turn.barge.kNoRef = 0.02; k.turn.barge.learnedNoRefMs = 5000; k.startSession();
  const state = buildScreenState({ ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] }); state.items.forEach((i) => { i.ob = { ...i.box }; });
  assert.equal(k.screenUi.command({ steps: STEPS, state }).drawn, 3); await p.room(quietFirst);
};

for (const w of ['وقف', 'خلاص يا خلفون', 'اسكت', 'لحظة لحظة', 'وقف الشرح', 'سالم اجلس مكانك وانتبه معي']) {
  test(`EXPLAIN-10: «${w}» while he explains on the page: no new step, and «كمل» says the cut one again`, async () => {
    await page(1500); assert.deepEqual(p.take().said, [STEPS[0].say]);
    await p.says(w, { level: 0.3 }); await p.room(20000);
    assert.deepEqual(p.said, []); assert.equal(LAYER.i, 0); assert.equal(LAYER.open, true);
    assert.match(p.shown.at(-1) || '', /كمل/);
    k.startSession(); await p.says('كمل');
    assert.deepEqual(p.said, [STEPS[0].say]); assert.equal(LAYER.i, 0);
    await until(() => LAYER.i === 2, 60000); assert.deepEqual(p.said, STEPS.map((s) => s.say));
  });
}

test('EXPLAIN-10: a long sentence on the page is said to its end before the next step', async () => {
  const cut = []; const speak = k.voiceOut.speak; k.voiceOut.speak = (t, o) => { if (talks()) cut.push(t); return speak(t, o); };
  try { await page(); await until(() => LAYER.i === 2, 60000); await until(() => !talks()); } finally { k.voiceOut.speak = speak; }
  assert.deepEqual(cut, []); assert.deepEqual(p.said, STEPS.map((s) => s.say));
});

test('EXPLAIN-10: «كمل / عيد / رجع / عيد من البداية» move the explanation on the page', async () => {
  await page(1000); p.take();
  const typed = async (t) => { k.hear(t, { typed: true }); await run(200); return p.take().said; };
  assert.deepEqual(await typed('كمل'), [LONG]); assert.equal(LAYER.i, 1);
  assert.deepEqual(await typed('عيد'), [LONG]); assert.equal(LAYER.i, 1);
  assert.deepEqual(await typed('رجع'), [STEPS[0].say]); assert.equal(LAYER.i, 0);
  assert.equal(LAYER.root.querySelectorAll('.os-note').length, 0, 'the note of the step he left is gone');
  assert.deepEqual(await typed('كمل'), [LONG]);
  assert.deepEqual(await typed('عيد من البداية'), [STEPS[0].say]);
});

test('EXPLAIN-10: when it is over, «كمل» is Claude\'s again, and marks alone never take his words', async () => {
  await page(); await until(() => !LAYER.running, 60000); p.take();
  k.hear('كمل', { typed: true }); await run(500); assert.deepEqual(p.asked(), ['كمل']); assert.equal(LAYER.open, true);
  const state = buildScreenState({ ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] }); state.items.forEach((i) => { i.ob = { ...i.box }; });
  k.screenUi.command({ steps: [{ op: 'circle', target: 'q3' }], state }); p.take();
  k.hear('التالي', { typed: true }); await run(500); assert.deepEqual(p.asked(), ['التالي']); LAYER.clear();
});

test('no error was thrown on the page', () => { assert.deepEqual(p.errors || [], []); assert.ok(b); });
