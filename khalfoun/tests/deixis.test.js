// 3.20 «هذا» / «السؤال الثاني» / «الشكل اللي فوق»: resolved from the screen state and the
// teacher's own signals (selection, mouse rest, last change, focus, Khalfoun's last drawing),
// with a two-choice question only when the two best guesses are close.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDeixis, resolveDeixis, answerChoice, deixisNote, DwellTracker, defaultFocus } from '../src/core/deixis.js';
import { buildScreenState } from '../src/core/screen-state.js';
import { TEXTBOOK_OCR, TEXTBOOK_FIGURE, SLIDE_TEXT } from './fixtures/screen-pages.js';

const page = () => buildScreenState({ ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] });
const NOW = 1_000_000;

test('parseDeixis: demonstratives, kinds with ordinals, positions; ordinary sentences point at nothing', () => {
  assert.deepEqual(parseDeixis('وش هذا؟'), { deictic: true, kind: null, ordinal: null, position: null });
  assert.deepEqual(parseDeixis('اشرح السؤال الثاني'), { deictic: false, kind: 'exercise', ordinal: 2, position: null });
  assert.deepEqual(parseDeixis('حل التمرين ٣'), { deictic: false, kind: 'exercise', ordinal: 3, position: null });
  assert.deepEqual(parseDeixis('وضح الشكل اللي فوق'), { deictic: false, kind: 'figure', ordinal: null, position: 'above' });
  assert.deepEqual(parseDeixis('هذي المعادلة'), { deictic: true, kind: 'equation', ordinal: null, position: null });
  assert.equal(parseDeixis('آخر سؤال').ordinal, -1);
  assert.equal(parseDeixis('ثاني سؤال').ordinal, 2);
  assert.equal(parseDeixis('اشرح هني').deictic, true);
  assert.equal(parseDeixis('افتح الحاسبة'), null);
  assert.equal(parseDeixis('اذا خلصتوا ارفعوا ايديكم'), null, '«اذا» is not «ذا»');
  assert.equal(parseDeixis('ارفعه فوق'), null);
});

test('ordinals come from the screen: «السؤال الثالث» is exercise ٣ by its own number, «آخر معادلة» the last one', () => {
  const s = page();
  assert.equal(resolveDeixis(parseDeixis('السؤال الثالث'), s).item.id, 'q3');
  assert.equal(resolveDeixis(parseDeixis('آخر معادلة'), s).item.text, '٣س - ٤ = ٨');
  assert.equal(resolveDeixis(parseDeixis('السؤال العاشر'), s), null, 'no made-up exercise');
  assert.equal(resolveDeixis(parseDeixis('الشكل'), s).item.id, 'f1', 'the only figure');
});

test('positions: «المعادلة اللي تحت» from the mouse, «السؤال اللي فوق» with no mouse is the top one', () => {
  const s = page();
  const r = resolveDeixis(parseDeixis('المعادلة اللي تحت'), s, { cursor: { x: 1050, y: 190, dwellMs: 900, at: NOW }, now: NOW });
  assert.equal(r.item.text, '٢س + ٣ = ١١');
  assert.equal(resolveDeixis(parseDeixis('السؤال اللي فوق'), s, { now: NOW }).item.id, 'q1');
});

test('«هذا»: the selected text wins over everything', () => {
  const s = page();
  const r = resolveDeixis(parseDeixis('وش هذا'), s, { selection: { text: '٣س - ٤ = ٨', at: NOW - 2000 }, cursor: { x: 1000, y: 420, dwellMs: 2000, at: NOW - 500 }, now: NOW });
  assert.equal(r.item.kind, 'equation');
  assert.equal(r.item.in, 'q2');
  assert.ok(r.via.includes('selection'));
  assert.equal(r.ask, null);
});

test('«هذا»: the mouse resting on a line points at it; «هذا السؤال» lifts it to the exercise', () => {
  const s = page();
  const sig = { cursor: { x: 1060, y: 225, dwellMs: 1200, at: NOW - 300 }, now: NOW };
  const r = resolveDeixis(parseDeixis('اشرح هذا'), s, sig);
  assert.equal(r.item.text, '٢س + ٣ = ١١');
  assert.deepEqual(r.via, ['cursor']);
  assert.equal(resolveDeixis(parseDeixis('اشرح هذا السؤال'), s, sig).item.id, 'q1');
});

test('«هذا»: the most recent change on the screen, then the slide\'s focus, then Khalfoun\'s last drawing', () => {
  const s = page();
  const changed = resolveDeixis(parseDeixis('حل هذا'), s, { changes: [{ box: { x: 640, y: 370, w: 560, h: 80 }, at: NOW - 3000 }], now: NOW });
  assert.equal(changed.item.id, 'q3');
  const slide = buildScreenState({ app: 'powerpnt', slide: { index: 2, count: 5 }, text: SLIDE_TEXT });
  assert.equal(defaultFocus(slide).id, 't1');
  assert.equal(resolveDeixis(parseDeixis('وش هذا'), slide, { now: NOW }).item.id, 't1');
  const drawn = resolveDeixis(parseDeixis('كمل هذا'), s, { drawn: { box: { x: 880, y: 270, w: 310, h: 80 }, at: NOW - 5000 }, now: NOW });
  assert.equal(drawn.item.id, 'q2');
});

test('two close guesses → one two-choice question, and the teacher\'s answer picks', () => {
  const s = page();
  // the mouse rested on exercise ١ a while ago, and exercise ٣ just changed: neither clearly wins
  const r = resolveDeixis(parseDeixis('اشرح هذا'), s, { cursor: { x: 1000, y: 190, dwellMs: 600, at: NOW - 2500 }, changes: [{ box: { x: 640, y: 370, w: 560, h: 80 }, at: NOW - 1000 }], now: NOW });
  assert.ok(r.ask, JSON.stringify(r.candidates.map((c) => [c.item.id, c.score.toFixed(2)])));
  assert.match(r.ask.question, /^تقصد .+ ولا .+؟$/);
  const ids = r.ask.options.map((o) => o.id);
  assert.equal(answerChoice('الثاني', r.ask).id, ids[1]);
  assert.equal(answerChoice('السؤال ٣', r.ask).id, 'q3');
  assert.equal(answerChoice('ولا شي', r.ask), null);
});

test('a selection that matches no item becomes its own target; nothing at all → null', () => {
  const s = page();
  const r = resolveDeixis(parseDeixis('ترجم هذا'), s, { selection: { text: 'photosynthesis', at: NOW }, now: NOW });
  assert.equal(r.item.id, 'sel');
  assert.equal(resolveDeixis(parseDeixis('وش هذا'), buildScreenState({ ocr: [] }), { now: NOW }), null);
});

test('deixisNote tells Claude the id, the text and why', () => {
  const s = page();
  const r = resolveDeixis(parseDeixis('اشرح هذا'), s, { cursor: { x: 1060, y: 225, dwellMs: 1200, at: NOW }, now: NOW });
  assert.match(deixisNote(r), /^«هذا\/هني» في كلامه = m1 المعادلة .* عرفته من: الماوس واقف عليه$/);
});

test('DwellTracker: a rest counts after ~½ s, survives the mouse moving away, and fades when parked long ago', () => {
  const d = new DwellTracker();
  d.move(100, 100, 0); d.move(104, 102, 200);
  assert.equal(d.current(300), null);
  assert.equal(d.current(800).dwellMs, 800);
  d.move(600, 400, 900); // moved on
  const last = d.current(1000);
  assert.equal(last.x, 104 - 4); assert.ok(last.dwellMs >= 450);
  assert.ok(d.current(60000).at < 60000 - 50000, 'a mouse parked a minute ago is old news');
});

test('a little prefix is taken off («بالسؤال الثاني»), and a kind alone with nothing to go on is left to Claude (no question)', () => {
  assert.deepEqual(parseDeixis('اكتب سؤال شبيه بالسؤال الثاني'), { deictic: false, kind: 'exercise', ordinal: 2, position: null });
  assert.equal(parseDeixis('وضح للشكل').kind, 'figure');
  const s = page();
  assert.equal(resolveDeixis(parseDeixis('سو سؤال شبيه'), s, { now: NOW }), null);
  assert.ok(resolveDeixis(parseDeixis('حل هذا السؤال'), s, { now: NOW }).ask, '«هذا السؤال» with nothing to go on asks which');
});
