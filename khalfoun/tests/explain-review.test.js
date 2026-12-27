// The review of 5.12, explaining on the screen: the whole real page (fixtures/ears-page.mjs) with an explanation
// on the card. His voice is the online one's stand-in (a word every 420 ms), the teacher's sentences go in as sound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage, run } from './fixtures/ears-page.mjs';
import { TEXTBOOK_OCR, TEXTBOOK_FIGURE } from './fixtures/screen-pages.js';
import { buildScreenState } from '../src/core/screen-state.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { PICTURE_MAX, screenMap } from '../src/main/brain/eyes.js';
import { splitSay } from '../src/core/clear-explain.js';

let script = () => [{ text: '[quiet]' }]; // what Claude does with the next sentence
const p = await openPage({ claude: true, voice: true, mind: (t) => script(t) });
const { k, b } = p; const L = k.liveExplain;
setInterval(() => { if (L.raf) L.frame(); }, 40); // the card's drawings (the fixture leaves the page's own frames out)
const talks = () => Boolean(k.voiceOut.speaking || k.voiceOut.farBusy);
const until = async (ok, ms = 60000) => { for (let i = 0; i < ms / 100 && !ok(); i += 1) await run(100); assert.ok(ok(), `not reached: ${JSON.stringify(L.state())}`); };
const at = (i, phase, voice) => () => L.i === i && L.phase === phase && talks() === voice;
/** «دورة الماء» plays in an open session: step 1 is a sentence, step 3 begins with a question to the class. */
const water = async () => { L.close(); await p.reset(); p.echo = 0.02; k.turn.barge.kNoRef = 0.02; k.turn.barge.learnedNoRefMs = 5000; k.hear('اشرح دورة الماء', { typed: true }); await run(200); k.startSession(); assert.equal(L.scene.title, 'دورة الماء في الطبيعة'); };
const SAYS = (i) => L.scene.beats[i].say;
const button = (label) => [...L.root.querySelectorAll('.live-btn')].find((x) => x.textContent === label);

// ---------------------------------------------------------------- EXPLAIN-1: he waits when he is told to, or talked over
for (const w of ['وقف', 'خلاص', 'اسكت', 'بس يا خلفون', 'لحظة', 'وقف الشرح', 'سالم اجلس مكانك وانتبه معي']) {
  test(`EXPLAIN-1: «${w}» said over an explanation: it waits, and «كمل» says the cut sentence again`, async () => {
    await water(); await until(at(1, 'play', true)); await run(1500); p.take();
    await p.says(w, { level: 0.3 }); await run(20000);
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
    await p.says(w); await run(15000);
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
  await p.says('وقف'); await run(3000); p.take();
  await p.says('لحظة'); await run(9000);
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
  assert.equal(L.paused, true); await run(9000); assert.ok(!p.said.some((t) => L.scene.beats.some((x) => x.say === t)));
  await water(); await until(at(1, 'play', true)); p.take();
  p.earAnswers = { ok: true, text: 'سالم اجلس مكانك' }; k.onPhoneSay(new Uint8Array(100)); await run(9000);
  assert.equal(L.paused, true); assert.deepEqual(p.said, []);
  p.earAnswers = { ok: true, text: 'كمل' }; k.onPhoneSay(new Uint8Array(100)); await run(300);
  assert.deepEqual(p.said, [SAYS(1)]);
});

// ---------------------------------------------------------------- EXPLAIN-7: nothing of the explanation is lost, no answer is given away
test('EXPLAIN-7: stopped in the middle of a sentence without talking over him (typed, or ⏸): «كمل» and ▶ say it again', async () => {
  await water(); await until(at(1, 'play', true)); await run(1000); p.take();
  k.hear('وقف الشرح', { typed: true }); await run(4000); assert.equal(talks(), false); assert.equal(L.paused, true);
  k.hear('كمل', { typed: true }); await run(100); assert.deepEqual(p.take().said, [SAYS(1)]);
  await run(1000); button('⏸').click(); await run(3000); p.take();
  button('▶').click(); await run(100); assert.deepEqual(p.said, [SAYS(1)]);
});

test('EXPLAIN-7: a pause after the sentence was over goes on from there', async () => {
  await water(); await until(at(2, 'ask', false)); p.take();
  k.hear('وقف الشرح', { typed: true }); await run(3000);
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
    await water(); await until(at(1, 'play', true)); await run(1000);
    button(label).click(); assert.equal(talks(), false);
  });
}

test('EXPLAIN-9: closing a card that has nothing more to say does not cut something else he is saying', async () => {
  await water(); await until(() => !L.running, 120000);
  k.voiceOut.speak('الواجب صفحة عشرين يا شباب.'); await run(500); button('✕').click();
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
    await p.says(w, { level: 0.3 }); await run(20000);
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

// ---------------------------------------------------------------- EXPLAIN-12: seen on the Windows machine, 27 December
test('EXPLAIN-12: «سكر الشرح» closes his card, also while a suggestion chip lights up something on the page', async () => {
  const state = buildScreenState({ ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] }); state.items.forEach((i) => { i.ob = { ...i.box }; });
  const chipUp = () => { k.screenUi.intent.state = state; const target = state.items.find((i) => i.id === 'q3'); assert.ok(k.screenUi.chip.show({ target, options: [{ id: 'explain', label: 'أشرحه' }], say: '' })); };
  for (const w of ['سكر الشرح', 'يا خلفون سكر الشرح']) {
    await water(); await until(at(1, 'play', true)); chipUp(); assert.equal(LAYER.open, true, 'the thing glows');
    k.hear(w, { typed: true }); await run(500); assert.equal(L.open, false, w); assert.equal(LAYER.open, false);
  }
  await water(); await until(at(1, 'play', true)); chipUp(); p.take();
  k.hear('عيده', { typed: true }); await run(500); assert.equal(L.open, true); assert.ok(p.take().said.length > 0, 'the card says it again'); L.close(); LAYER.clear();
  // an explanation drawn on the page, no card: the words are for it, as before
  await page(1000); k.hear('سكر الشرح', { typed: true }); await run(500); assert.equal(LAYER.open, false); assert.deepEqual(p.asked(), []);
});

// ---------------------------------------------------------------- Claude's own explanation, written while it plays
// The stage tool is the app's own (main/brain/tools.js); its input reaches the page in pieces, as Claude writes it.
let sent = null; const tools = [];
khalfounTools({ run: async () => ({ ok: true }), look: async () => ({ ok: false }), find: async () => ({ ok: false }), screen: screenMap({ bounds: { x: 0, y: 0, width: 1280, height: 720 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 }, PICTURE_MAX, Infinity), ui: async (kind, payload) => { sent = { ui: kind, payload }; return { ok: true, beats: 1, added: 1 }; }, sleep: async () => {}, askFirst: () => true }, {}).forEach?.((t) => tools.push(t));
const stageTool = tools.find((t) => t.name === 'stage'); let calls = 0;
/** One call of the stage tool: {pieces: its input as it is written, ui: what the tool then sends to the page}. */
const call = async (input) => { sent = null; await stageTool.handler(input); calls += 1; return { id: `tu${calls}`, pieces: JSON.stringify(input).match(/[\s\S]{1,40}/g), ui: sent }; };
function* write(c, { part = 1, end = true, ms = 60 } = {}) {
  for (const chunk of c.pieces.slice(0, Math.floor(c.pieces.length * part))) { b._emit({ type: 'mind', data: { type: 'tool_stream', name: 'stage', id: c.id, chunk } }); yield { wait: ms }; }
  if (end) b._emit({ type: 'mind', data: { type: 'tool_stream', name: 'stage', id: c.id, end: true } });
}
const step = (n) => ({ say: `الخطوة رقم ${n} من الدرس.`, add: [{ id: `c${n}`, type: 'card', text: `بطاقة ${n}` }] });
const steps = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => step(from + i));
const lesson = (n) => ({ title: 'دورة الماء', subject: 'science', beats: steps(1, n) });
const says = (from, to) => steps(from, to).map((x) => x.say);
const steps_ = () => p.said.filter((t) => /^الخطوة رقم/.test(t));
/** He asks Claude for an explanation; Claude does what `run` yields. */
const asks = async (run_, words = 'اشرح لهم كيف يطلع المطر من البحر') => { script = () => run_; k.hear(words, { typed: true }); await run(100); };
const fresh = async () => { L.close(); L.i = -1; LAYER.clear(); await p.reset(); };

test('EXPLAIN-2: Claude adds steps («add») to the explanation that plays: nothing is wiped, every sentence is said once', async () => {
  await fresh(); const a = await call(lesson(3)); const more = await call({ op: 'add', beats: steps(4, 6) });
  await asks((function* turn() { yield* write(a); yield a.ui; yield { wait: 5000 }; yield* write(more); yield more.ui; })());
  await until(() => L.i === 5 && L.phase === 'wait', 60000);
  assert.equal(L.scene.title, 'دورة الماء'); assert.equal(L.scene.beats.length, 6);
  assert.deepEqual(L.scene.beats.at(-1).state.order.filter((id) => /^c/.test(id)), ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
  assert.deepEqual(steps_(), says(1, 6));
});

test('EXPLAIN-2: «زيد مثال» after the explanation is over', async () => {
  await fresh(); const a = await call(lesson(2)); const more = await call({ op: 'add', beats: steps(3, 3) });
  await asks((function* turn() { yield* write(a); yield a.ui; })()); await until(() => L.i === 1 && L.phase === 'wait', 60000);
  await asks((function* turn() { yield* write(more); yield more.ui; })(), 'زيد مثال ثاني'); await until(() => L.i === 2 && L.phase === 'wait', 60000);
  assert.deepEqual(steps_(), says(1, 3)); assert.equal(L.scene.beats.length, 3);
});

test('EXPLAIN-2: Claude writes «op: add» after the beats: they are still not said twice', async () => {
  await fresh(); const more = await call({ beats: steps(1, 3), op: 'add' });
  await asks((function* turn() { yield* write(more); yield more.ui; })()); await until(() => L.i === 2 && L.phase === 'wait', 60000); await run(9000);
  assert.deepEqual(steps_(), says(1, 3)); assert.equal(L.scene.beats.length, 3);
});

test('EXPLAIN-11: his living body has circled an answer: the steps Claude adds after it are still played', async () => {
  await fresh(); const enter = L.enterTeacher; // (no 3D in the fixture: a body that only answers)
  L.enterTeacher = function stand() { this.teacher = new Proxy({ settled: true, on: true, field: { x: 0, w: 800, h: 400 }, floor: 10 }, { get: (t, x) => (x in t ? t[x] : () => {}), set: (t, x, v) => { t[x] = v; return true; } }); };
  try {
    L.explain({ kind: 'stage', script: { title: 'الجمع', subject: 'math', beats: [{ say: 'عندنا ثلاثة وخمسة.', add: [{ id: 'a', type: 'math', text: '3 + 5' }] }, { say: 'المجموع ثمانية.', ask: 'كم المجموع؟', add: [{ id: 'b', type: 'math', text: '3 + 5 = 8' }] }] } });
    assert.ok(L.scene.beats[1].marked.some((m) => m.own), 'the answer is circled');
    assert.equal(L.command({ op: 'stage_add', beats: steps(1, 1) }).ok, true);
    await until(() => L.i === 2 && L.phase === 'wait', 60000); assert.deepEqual(steps_(), says(1, 1));
  } finally { L.close(); L.enterTeacher = enter; }
});

test('EXPLAIN-4: a long sentence is made two steps while it streams too, and nothing is said twice at the end', async () => {
  await fresh(); const input = lesson(4);
  input.beats[1].say = 'الشمس تسخّن ماء البحر كل يوم من الصبح لين المغرب، فالماء اللي فوق يدفى شوي شوي ويصير بخار خفيف ما نشوفه، ويطلع هالبخار لفوق مع الهوا لين يوصل مكان بارد.';
  const a = await call(input); assert.equal(a.ui.payload.script.beats.length, 5);
  await asks((function* turn() { yield* write(a); yield a.ui; })());
  await until(() => L.i === 4 && L.phase === 'wait', 90000);
  assert.deepEqual(p.said, [says(1, 1)[0], ...splitSay(input.beats[1].say), ...says(3, 4)]);
});

test('EXPLAIN-4: a piece the stream missed is still added, once', async () => {
  await fresh(); const input = lesson(4); input.beats[0].say = `${'الشمس تسخّن الماء، '.repeat(9)}فيطلع بخار.`;
  const a = await call(input);
  await asks((function* turn() { yield* write(a, { part: 0.7 }); yield a.ui; })());
  await until(() => L.scene?.beats.length === 5 && L.i === 4 && L.phase === 'wait', 90000);
  assert.deepEqual(steps_(), says(2, 4));
});

for (const how of ['the answer fails', 'nobody says a word']) {
  test(`EXPLAIN-3: Claude's explanation is cut in the middle (${how}): the card does not wait for ever, and «كمل» does not say it is finished`, async () => {
    await fresh(); const a = await call(lesson(8));
    await asks((function* turn() { yield* write(a, { part: 0.5, end: false }); yield { wait: how === 'the answer fails' ? 3000 : 400000 }; yield { error: 'network' }; })());
    await until(() => L.i === L.last && L.phase === 'wait', 60000);
    if (how !== 'the answer fails') { p.take(); k.hear('كمل', { typed: true }); await run(300); assert.deepEqual(p.said, [], 'the next step is still being written: nothing is over'); }
    await run(45000);
    assert.equal(L.running, false); assert.equal(L.streamOpen, false); assert.ok(L.scene.beats.length < 8);
    let frames = 0; const draw = L.draw; L.draw = (u) => { frames += 1; draw.call(L, u); }; await run(20000); delete L.draw; assert.ok(frames < 5, `${frames} drawings in 20 s of nothing`);
    p.take(); k.hear('كمل', { typed: true }); await run(300);
    assert.match(p.said.join(' '), /كمل الشرح من هنا/); assert.doesNotMatch(p.said.join(' '), /خلصنا/);
    k.mind.cancel(); p.take(); script = () => [{ text: '[quiet]' }];
    k.hear('كمل الشرح من هنا', { typed: true }); await run(500); assert.deepEqual(p.asked(), ['كمل الشرح من هنا']); // Claude goes on with it
  });
}

test('EXPLAIN-3: «وقف» while Claude is still writing, then «كمل»: what had come is said, and then that the rest did not come', async () => {
  await fresh(); k.startSession(); const a = await call(lesson(8));
  await asks((function* turn() { yield* write(a, { part: 0.5, end: false }); yield { wait: 60000 }; })());
  await until(() => L.i === 0 && L.phase === 'hold'); const n = L.scene.beats.length; assert.ok(n >= 3 && n < 8);
  p.echo = 0.02; await p.says('خلاص وقف', { level: 0.3 }); await run(5000); assert.equal(L.paused, true); assert.equal(L.i, 0); p.take();
  k.startSession(); await p.says('كمل'); await until(() => L.i === n - 1 && L.phase === 'wait', 60000); await run(1000);
  assert.deepEqual(steps_(), says(1, n)); assert.match(p.said.at(-1), /كمل الشرح من هنا/);
});

test('EXPLAIN-3: an explanation that came whole still ends with «خلصنا»', async () => {
  await fresh(); const a = await call(lesson(2));
  await asks((function* turn() { yield* write(a); yield a.ui; })()); await until(() => L.i === 1 && L.phase === 'wait', 60000); await run(3000);
  assert.deepEqual(p.said, says(1, 2)); k.hear('كمل', { typed: true }); await run(300); assert.match(p.said.at(-1), /خلصنا/);
});

// ---------------------------------------------------------------- EXPLAIN-6: what he asked for last stays
test('EXPLAIN-6: a ready lesson started while Claude writes is not thrown out when Claude has finished', async () => {
  await fresh(); const a = await call(lesson(6));
  await asks((function* turn() { yield* write(a); yield { wait: 2000 }; yield a.ui; })()); await until(() => L.open);
  k.hear('وريهم خريطة عمان', { typed: true }); await run(200); const title = L.scene.title; assert.notEqual(title, 'دورة الماء');
  await run(9000); assert.equal(L.scene.title, title); assert.ok(p.said.filter((t) => /رقم [2-9]/.test(t)).length === 0);
});

test('EXPLAIN-6: Claude writes something else after the script for a quarter of a minute: the explanation does not begin again', async () => {
  await fresh(); const a = await call(lesson(3));
  await asks((function* turn() { yield* write(a); yield { wait: 15000 }; yield a.ui; })());
  await run(40000); assert.deepEqual(steps_(), says(1, 3));
});

const engine = []; b.math = { ...b.math, solve: () => new Promise((r) => { engine.push(r); }) };
const balance = async (eq) => { k.hear(`اشرح حل ${eq} بالميزان`, { typed: true }); await run(100); };
test('EXPLAIN-6: the balance that had to wait for the maths engine does not come over what he started, nor after «وقف»', async () => {
  await fresh(); await balance('٢س + ٣ = ١١'); k.hear('اشرح دورة الماء', { typed: true }); await run(3000);
  engine.shift()({ ok: false }); await run(500); assert.equal(L.scene.title, 'دورة الماء في الطبيعة');
  await fresh(); await balance('٢س + ٣ = ١١'); k.hear('وقف', { typed: true }); await run(500);
  engine.shift()({ ok: false }); await run(1500); assert.equal(L.open, false);
  await fresh(); await balance('٢س + ٣ = ١١'); await balance('٣س = ٦');
  engine.shift()({ ok: false }); await run(300); assert.equal(L.open, false); engine.shift()({ ok: false }); await run(300); assert.match(L.scene.title, /٣س = ٦/);
});

// ---------------------------------------------------------------- EXPLAIN-5: no solution, on the page
test('EXPLAIN-5: «اشرح حل ٢س + ٣ = ٢س + ٥ بالميزان»: the card opens and says there is no solution; what he cannot show is said', async () => {
  await fresh(); await balance('٢س + ٣ = ٢س + ٥'); const [q, w] = ['2x + 3 = 2x + 5', 'غير صحيحة'];
  engine.shift()({ ok: true, steps: [{ expr: q, why: 'المسألة' }, { expr: w, why: 'ما فيها مجهول' }] }); await run(300);
  assert.equal(L.open, true); await until(() => !L.running, 90000);
  assert.match(p.said.at(-1), /ما لها حل/); assert.ok(p.said.every((t) => !/✔️/.test(t)));
  await fresh(); await balance('٢س + ٣ = ١١'); const show = L.explain; L.explain = () => { throw new Error('a bad step'); };
  try { engine.shift()({ ok: false }); await run(300); } finally { L.explain = show; }
  assert.match(p.shown.at(-1) || '', /ما قدرت/);
});

// ---------------------------------------------------------------- EXPLAIN-8: where Claude puts it
test('EXPLAIN-8: «حط الشرح على اليمين»: the place, the speed and «one step at a time» reach the card through the lesson board', async () => {
  // (the fixture's elements all stand in one place: the card stands where its style says)
  const E = Object.getPrototypeOf(document.createElement('div')); const box = E.getBoundingClientRect;
  E.getBoundingClientRect = function rect() { if (!this.classList.contains('live-card')) return box.call(this); const [x, y, w, h] = ['left', 'top', 'width', 'height'].map((q) => parseFloat(this.style[q]) || 0); return { left: x, top: y, x, y, width: w, height: h, right: x + w, bottom: y + h }; };
  const at_ = async (place) => { await fresh(); script = () => [{ ui: 'live', payload: { op: 'show', kind: 'balance', equation: '2x+3=11', place } }]; k.hear('اشرح لهم', { typed: true }); await run(500); const r = L.root.getBoundingClientRect(); return Math.round(r.right); };
  const edge = Math.round(innerWidth * 0.97); assert.ok((await at_(undefined)) < edge - 100); assert.equal(await at_('right'), edge);
  L.explain({ kind: 'balance', equation: '2x+3=11', speed: 1.5, autoplay: false }); assert.equal(L.speed, 1.5); assert.equal(L.autoplay, false); L.close();
  E.getBoundingClientRect = box;
});

test('no error was thrown on the page', () => { assert.deepEqual(p.errors || [], []); assert.ok(b); });
