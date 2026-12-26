// 5.13 «الطيّار»: starting while he is still talking (core/pilot-live.js), and the page's side of an
// order (renderer/pilot-ui.js): nothing twice, nothing after «وقف», and the mind gets only what is left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveOrder, STILL_MS } from '../src/core/pilot-live.js';
import { parseOrder } from '../src/core/pilot.js';
import { createPilotUi } from '../src/renderer/pilot-ui.js';
import { TurnGate } from '../src/core/turn-gate.js';

const reader = () => new LiveOrder({ read: (t, named) => parseOrder(t, { named }) });
/** Says a sentence word by word, a word every `gap` ms; returns what started and when. */
function say(live, sentence, { gap = 300, named = true, tail = 2000 } = {}) {
  const words = sentence.split(' '); const out = []; let t = 0;
  for (let i = 1; i <= words.length; i += 1) {
    for (const s of live.words(words.slice(0, i).join(' '), t, named)) out.push([s.op, s.app || s.name || s.page || s.folder, i, t]);
    const until = t + (i === words.length ? tail : gap);
    for (; t < until; t += 20) for (const s of live.due(t)) out.push([s.op, s.app || s.name || s.page || s.folder, i, t]);
  }
  return out;
}

test('«افتح المفكرة واكتب مرحبا»: Notepad starts opening on «واكتب», nothing is written early', () => {
  const got = say(reader(), 'افتح المفكرة واكتب مرحبا يا صف', { gap: 200 });
  assert.deepEqual(got.map((x) => x.slice(0, 2)), [['open', 'notepad']]);
  assert.ok(got[0][2] <= 4, 'before the end of the sentence');
});

test('a pause after «افتح المفكرة» is enough, but only when he said the name', () => {
  assert.equal(say(reader(), 'افتح المفكرة')[0][3], 300 + STILL_MS);
  assert.deepEqual(say(reader(), 'افتح المفكرة', { named: false }), []); // (it may be for the class: the whole sentence decides)
  assert.equal(say(reader(), 'افتح المفكرة واكتب مرحبا يا صف', { named: false }).length, 1);
});

// (5.18: scrolling, zoom and the size of a window begin on a pause too: tests/pilot-meaning-518)
test('nothing but opening starts early: no typing, pressing, closing, searching or sending', () => {
  for (const s of ['اكتب مرحبا يا صف', 'اضغط على زر حفظ', 'سكر الوورد', 'ابحث عن الدائرة في قوقل', 'احفظ الملف']) assert.deepEqual(say(reader(), s), [], s);
});

test('«لا تفتح…», the class, and half a name start nothing', () => {
  for (const s of ['لا تفتح المفكرة', 'ما اريد تفتح المفكرة', 'افتح']) assert.deepEqual(say(reader(), s), [], s);
  assert.deepEqual(say(reader(), 'افتحوا الكتاب صفحة عشرة', { named: false }), []);
});

test('a search opens its own site, and Word waits until the next part is known', () => {
  assert.deepEqual(say(reader(), 'افتح يوتيوب وابحث عن الكسور'), []);
  assert.deepEqual(say(reader(), 'افتح الوورد'), []);
  assert.deepEqual(say(reader(), 'افتح الوورد واكتب عنوان الدرس').map((x) => x[1]), ['word']);
});

test('the words change after a step started: nothing more starts, and the end says what was extra', () => {
  const l = reader();
  l.words('افتح المفكرة', 0, true); assert.equal(l.due(STILL_MS).length, 1);
  assert.deepEqual(l.words('افتح الرسام وافتح الحاسبة وافتح', 900, true), []);
  const fin = parseOrder('افتح الرسام وافتح الحاسبة', { named: true });
  const s = l.settle(fin.steps);
  assert.equal(s.skip, 0); assert.deepEqual(s.extra.map((x) => x.app), ['notepad']);
});

// ------------------------------------------------------------------- the page

function page({ mind = true, results = {}, slow = 0 } = {}) {
  const log = { steps: [], shown: [], mind: [], done: [], local: [], stops: 0, begins: 0, lands: 0, list: [] };
  let clock = 0; let release = [];
  const gate = new TurnGate({ onCancel: () => ui.stop() });
  const pilot = {
    step: async (s) => { if (s.op === 'land') { log.lands += 1; return { ok: true }; } log.steps.push(s.op + (s.app ? `:${s.app}` : '')); if (slow) await new Promise((r) => { release.push(r); }); return results[s.op] || { ok: true, ms: 1 }; },
    begin: () => { log.begins += 1; }, stop: () => { log.stops += 1; }, done: (l) => log.done.push(...l),
  };
  const ui = createPilotUi({ pilot, gate, steps: (p) => log.list.push(p && `${p.at}${p.state}`), show: (t) => log.shown.push(t), local: (t) => log.local.push(t), toMind: (t) => log.mind.push(t), mindOn: () => mind, now: () => clock });
  const idle = async () => { for (let i = 0; i < 40; i += 1) await new Promise((r) => { setTimeout(r, 1); }); };
  return { ui, log, gate, idle, tick: (ms) => { clock += ms; }, go: () => { const r = release; release = []; r.forEach((f) => f()); } };
}

test('an order understood here never reaches the mind, and is shown step by step', async () => {
  const p = page();
  assert.equal(p.ui.take('افتح المفكرة واكتب مرحبا يا صف', { typed: true }), true);
  await p.idle();
  assert.deepEqual(p.log.steps, ['open:notepad', 'type']); assert.deepEqual(p.log.mind, []);
  assert.deepEqual(p.log.list, ['0doing', '0done', '1doing', '1done']);
  assert.equal(p.log.shown.at(-1), 'تم 👍'); assert.equal(p.gate.busy, false);
  assert.equal(p.log.done.length, 2, 'the mind knows of both with his next sentence');
});

test('what started from the live words is not done again', async () => {
  const p = page();
  p.ui.words('افتح المفكرة', true); p.tick(300); p.ui.words('افتح المفكرة واكتب', true); await p.idle();
  assert.deepEqual(p.log.steps, ['open:notepad']);
  p.ui.take('افتح المفكرة واكتب مرحبا يا صف', { typed: true }); await p.idle();
  assert.deepEqual(p.log.steps, ['open:notepad', 'type']); assert.equal(p.log.begins, 1);
  p.ui.take('افتح المفكرة', { typed: true }); await p.idle();
  assert.deepEqual(p.log.steps.at(-1), 'open:notepad', 'a new order is done anew');
});

test('a step he is not sure of, and what is left of a sentence, go to the mind with what was done', async () => {
  const p = page({ results: { press: { ok: false, handOff: true, why: 'not_found' } } });
  p.ui.take('افتح المفكرة واضغط على إدراج', { typed: true }); await p.idle();
  assert.deepEqual(p.log.mind, ['افتح المفكرة واضغط على إدراج']); assert.deepEqual(p.log.done, ['أفتح المفكرة']);
});

test('no mind: he says plainly why, and does nothing after the failed step', async () => {
  const p = page({ mind: false, results: { press: { ok: false, handOff: true, why: 'not_found' } } });
  p.ui.take('اضغط على إدراج واكتب مرحبا', { typed: true }); await p.idle();
  assert.deepEqual(p.log.steps, ['press']); assert.match(p.log.shown.at(-1), /ما لقيته/);
});

test('«وقف» in the middle: no next step, no late «تم», nothing for the mind', async () => {
  const p = page({ slow: 1 });
  p.ui.take('افتح المفكرة واكتب مرحبا يا صف', { typed: true }); await p.idle();
  p.gate.heard('وقف'); p.go(); await p.idle();
  assert.deepEqual(p.log.steps, ['open:notepad']); assert.equal(p.log.stops, 1); assert.deepEqual(p.log.mind, []);
  assert.ok(!p.log.shown.includes('تم 👍'));
});

test('Esc twice: he says he stopped, and the mind does not carry on', async () => {
  const p = page({ results: { type: { ok: false, why: 'stopped', by: 'esc' } } });
  p.ui.take('افتح المفكرة واكتب مرحبا يا صف', { typed: true }); await p.idle();
  assert.equal(p.log.shown.at(-1), 'وقفت 👍'); assert.deepEqual(p.log.mind, []);
});

test('live words that turn out to be for the mind: it is told what already started', async () => {
  const p = page();
  p.ui.words('افتح المفكرة وبعدين', true); p.tick(400); p.ui.words('افتح المفكرة وبعدين حل', true); await p.idle();
  if (!p.log.steps.length) return; // (nothing had started: nothing to tell)
  assert.equal(p.ui.take('اشرح لي نظرية فيثاغورس', { typed: true }), false);
  assert.deepEqual(p.log.done, ['أفتح المفكرة']);
});

test('two orders one after the other: the second waits for the first', async () => {
  const p = page({ slow: 1 });
  p.ui.take('افتح المفكرة', { typed: true }); await p.idle();
  p.ui.take('افتح الحاسبة', { typed: true }); await p.idle();
  assert.deepEqual(p.log.steps, ['open:notepad']);
  p.go(); await p.idle(); p.go(); await p.idle();
  assert.deepEqual(p.log.steps, ['open:notepad', 'open:calculator']);
});
