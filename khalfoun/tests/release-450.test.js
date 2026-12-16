// Khalfoun 4.5: writing on the screen is the default, and it finds the empty space beside the question.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findSpace, placeAnswer, answerTarget, splitAnswer, textBlockSize, placeWords } from '../src/core/free-space.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { PICTURE_MAX, screenMap } from '../src/main/brain/eyes.js';
import { shortPersona } from '../src/core/short-persona.js';
import { personaPrompt } from '../src/core/claude-persona.js';

const VIEW = { w: 1366, h: 768 };
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);

// an Arabic book page: exercise 3 on the right half, its lines under it, a figure further down
const pageState = () => ({
  rtl: true,
  items: [
    { id: 't1', kind: 'title', text: 'الوحدة الثالثة', box: { x: 900, y: 30, w: 380, h: 50 } },
    { id: 'q3', kind: 'exercise', n: 3, text: 'حل المعادلة ٢س + ٣ = ١١', box: { x: 760, y: 140, w: 560, h: 90 } },
    { id: 'p4', kind: 'paragraph', text: 'تمرين ٤ …', box: { x: 760, y: 420, w: 560, h: 200 } },
  ],
});

test('4.5: an answer goes in the empty margin left of the question, level with it, never over text', () => {
  const s = pageState();
  const need = textBlockSize('٢س = ٨\nس = ٤', 40);
  const p = placeAnswer({ view: VIEW, need, state: s, near: 'q3' });
  assert.equal(p.target.id, 'q3');
  assert.equal(p.side, 'left');
  assert.equal(p.scale, 1);
  for (const it of s.items) assert.ok(!overlaps(p.box, it.box), `over ${it.id}`);
  assert.ok(p.box.y < 230 && p.box.y + p.box.h > 140, 'level with the question');
  assert.ok(p.box.x + p.box.w <= 760, 'left of it');
});

test('4.5: when the left is full, the answer goes under the question', () => {
  const s = pageState();
  s.items.push({ id: 'p9', kind: 'paragraph', text: 'نص', box: { x: 0, y: 0, w: 740, h: 768 } });
  const need = textBlockSize('س = ٤', 40);
  const p = placeAnswer({ view: VIEW, need, state: s, near: 'السؤال ٣' });
  assert.equal(p.side, 'below');
  for (const it of s.items) assert.ok(!overlaps(p.box, it.box), `over ${it.id}`);
});

test('4.5: a tight space makes the writing smaller before it covers anything', () => {
  const near = { x: 600, y: 300, w: 200, h: 60 };
  const obstacles = [{ x: 0, y: 0, w: 1366, h: 280 }, { x: 0, y: 380, w: 1366, h: 388 }, { x: 0, y: 280, w: 420, h: 100 }, { x: 980, y: 280, w: 386, h: 100 }];
  const r = findSpace(VIEW, { w: 200, h: 110 }, obstacles, { near });
  assert.ok(r.scale < 1, `scale ${r.scale}`);
  assert.equal(r.covered, 0);
  assert.ok(!overlaps(r, near));
});

test('4.5: with no room at all it covers as little as it can, and never the question itself', () => {
  const near = { x: 500, y: 300, w: 300, h: 80 };
  const r = findSpace(VIEW, { w: 500, h: 200 }, [{ x: 0, y: 0, w: 1366, h: 768 }], { near });
  assert.ok(!overlaps(r, near));
  assert.ok(r.covered > 0);
  assert.match(placeWords({ ...r, target: null }), /غطى/);
});

test('4.5: the next answer for the same question goes straight under the last one', () => {
  const s = pageState();
  const need = textBlockSize('س = ٤', 40);
  const first = placeAnswer({ view: VIEW, need, state: s, near: 'q3', now: 1000 });
  const last = { box: first.box, scale: first.scale, target: 'q3', at: 1000 };
  const second = placeAnswer({ view: VIEW, need, state: s, near: 'q3', last, own: [first.box], now: 5000 });
  assert.equal(second.side, 'below-last');
  assert.equal(second.box.y, first.box.y + first.box.h + 8);
  assert.ok(Math.abs(second.box.x + second.box.w - (first.box.x + first.box.w)) <= 1, 'right edges line up');
  // a minute later, or another question, it searches again
  const later = placeAnswer({ view: VIEW, need, state: s, near: 'q3', last, own: [first.box], now: 70000 });
  assert.notEqual(later.side, 'below-last');
});

test('4.5: what the answer belongs to: what was named, else the selection, else the only exercise', () => {
  const s = pageState();
  assert.equal(answerTarget(s, 'q3').id, 'q3');
  assert.equal(answerTarget(s, '').id, 'q3');
  const sel = { ...s, selection: { text: 'ص', box: { x: 10, y: 10, w: 30, h: 20 } } };
  assert.equal(answerTarget(sel, '').id, 'sel');
  const two = { ...s, items: [...s.items, { id: 'q4', kind: 'exercise', n: 4, text: 'x', box: { x: 760, y: 640, w: 560, h: 60 } }] };
  assert.equal(answerTarget(two, ''), null);
  assert.equal(answerTarget(null, 'q3'), null);
});

test('4.5: an answer is split into its lines (new lines and «؛»), eight at most', () => {
  assert.deepEqual(splitAnswer('٢س = ٨؛ س = ٤'), ['٢س = ٨', 'س = ٤']);
  assert.equal(splitAnswer(Array.from({ length: 12 }, (_, i) => `${i}`).join('\n')).length, 8);
  const one = textBlockSize('س = ٤', 40); const two = textBlockSize('س = ٤\nص = ٢', 40);
  assert.equal(two.lines, 2);
  assert.ok(two.h > one.h * 1.8);
});

// ------------------------------------------------------------------ the tool

function toolsWith(over = {}) {
  const ui = [];
  const map = screenMap({ bounds: { x: 0, y: 0, width: 1366, height: 768 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 }, PICTURE_MAX, Infinity);
  const ctx = {
    screen: { ...map },
    ui: async (kind, p) => { ui.push([kind, p]); return over.ui ? over.ui(kind, p) : { ok: true, items: [] }; },
    screenState: over.screenState === null ? undefined : async () => ({ ok: true, state: over.state || pageState() }),
    sleep: async () => {},
  };
  return { tools: Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t])), ui, map };
}

test('4.5: screen_write without a place reads the screen and writes beside the question, line by line', async () => {
  const { tools, ui, map } = toolsWith();
  const r = await tools.screen_write.handler({ text: '٢س = ٨\nس = ٤', near: 'q3' });
  assert.match(r.content[0].text, /جنب السؤال ٣ يساره/);
  const writes = ui.filter(([k, p]) => k === 'ink' && p.op === 'write');
  assert.equal(writes.length, 2);
  const q = map.boxToOverlay(pageState().items[1].box);
  for (const [, p] of writes) {
    assert.ok(p.at.x < q.x, 'left of the question');
    assert.equal(p.anchor, 'center');
  }
  assert.ok(writes[1][1].at.y > writes[0][1].at.y, 'the second line under the first');
  // the next write for the same question continues under it
  const r2 = await tools.screen_write.handler({ text: 'التحقق: ٢×٤ + ٣ = ١١', near: 'q3' });
  assert.match(r2.content[0].text, /تحت اللي قبله/);
  const third = ui.filter(([k, p]) => k === 'ink' && p.op === 'write')[2][1];
  assert.ok(third.at.y > writes[1][1].at.y);
  // after screen_clear it searches again
  await tools.screen_clear.handler({});
  const r3 = await tools.screen_write.handler({ text: 'س = ٤', near: 'q3' });
  assert.doesNotMatch(r3.content[0].text, /تحت اللي قبله/);
});

test('4.5: it keeps clear of Khalfoun himself and of his own drawings', async () => {
  // Khalfoun stands in the left margin, beside the question
  const body = { x: 380, y: 100, w: 360, h: 300 };
  const { tools, ui, map } = toolsWith({ ui: (k, p) => (k === 'board' && p.op === 'drawn' ? { ok: true, items: [], keep: [body] } : { ok: true }) });
  await tools.screen_write.handler({ text: 'س = ٤', near: 'q3' });
  const w = ui.find(([k, p]) => k === 'ink' && p.op === 'write')[1];
  const pic = map.fromOverlay(w.at.x, w.at.y);
  assert.ok(!(pic.x > body.x && pic.x < body.x + body.w && pic.y > body.y && pic.y < body.y + body.h), 'not on Khalfoun');
});

test('4.5: on the white page the answer goes under its question, not on the book behind it', async () => {
  const page = { x: 100, y: 80, w: 1100, h: 200 };
  const { tools, ui } = toolsWith({ ui: (k, p) => (k === 'board' && p.op === 'drawn' ? { ok: true, items: [{ kind: 'question', box: { x: 0, y: 0, w: 1366, h: 768 } }], keep: [], page } : { ok: true }) });
  const r = await tools.screen_write.handler({ text: 'س = ٤' });
  assert.equal(r.isError, undefined);
  const w = ui.find(([k, p]) => k === 'ink' && p.op === 'write')[1];
  assert.ok(w.at.y > page.y + page.h, `under the question (${w.at.y})`);
});

test('4.5: an exact place still wins, and without a screen reader it writes at the top as before', async () => {
  const { tools, ui } = toolsWith();
  await tools.screen_write.handler({ text: 'أحسنت', x: 683, y: 100 });
  assert.deepEqual(ui[0][1].at, { x: 683, y: 100 });
  const none = toolsWith({ screenState: null });
  const r = await none.tools.screen_write.handler({ text: 'أحسنت' });
  assert.match(r.content[0].text, /فوق في النص/);
  assert.equal(none.ui.find(([k]) => k === 'ink')[1].at, null);
});

test('4.5: a name it cannot find on the screen is said, and the writing still goes in free space', async () => {
  const { tools } = toolsWith();
  const r = await tools.screen_write.handler({ text: 'س = ٤', near: 'السؤال العاشر' });
  assert.match(r.content[0].text, /ما لقيت «السؤال العاشر»/);
});

test('4.5: both personas make on-screen writing the default and keep the white page for when it is asked', () => {
  const s = shortPersona({});
  assert.ok(s.length < 2000);
  assert.match(s, /screen_write/);
  assert.match(s, /near/);
  assert.match(s, /الصفحة البيضاء بس لما المعلم يطلبها/);
  const p = personaPrompt({});
  assert.match(p, /الكتابة على الشاشة هي الأصل/);
});
