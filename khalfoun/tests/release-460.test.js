// Khalfoun 4.6 «صوت حي مثل Muse»: the spoken reaction fits the question, and a few words while he works.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spokenReaction, narrationFor, doingGroup, shouldNarrate, NARRATE_QUIET_MS, NARRATE_GAP_MS } from '../src/core/spoken-react.js';
import { quickReaction } from '../src/core/quick-react.js';
import { waitingPhrases } from '../src/core/waiting-phrases.js';
import { TEMPLATES } from '../src/core/templates/ar-om.js';
import { MindClient } from '../src/renderer/mind-ui.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('4.6: the spoken reaction fits what was asked', () => {
  const solve = TEMPLATES.filter((t) => t.s === 'voice_react_solve').map((t) => t.t);
  assert.ok(solve.includes(spokenReaction(quickReaction('حل المعادلة').kind)));
  const cmd = TEMPLATES.filter((t) => t.s === 'voice_react_command').map((t) => t.t);
  assert.ok(cmd.includes(spokenReaction(quickReaction('افتح الملف').kind)));
  // nothing special: a general waiting phrase
  assert.ok(waitingPhrases().includes(spokenReaction(quickReaction('شو رايك').kind)));
});

test('4.6: never the same spoken reaction twice in a row', () => {
  const first = spokenReaction('solve', null, () => 0);
  for (let i = 0; i < 20; i++) assert.notEqual(spokenReaction('solve', first), first);
});

test('4.6: no emoji or symbol is ever said aloud in the new lines', () => {
  for (const t of TEMPLATES.filter((x) => /^voice_(?:react|do)_/.test(x.s))) {
    assert.doesNotMatch(t.t, /[\u{1F300}-\u{1FAFF}☀-➿]/u, t.id);
    assert.ok(t.t.length <= 40, `${t.id} is short`);
  }
});

test('4.6: each kind of work has its own short line; quiet tools say nothing', () => {
  assert.equal(doingGroup('screen_write'), 'write');
  assert.equal(doingGroup('look_screen'), 'look');
  assert.equal(doingGroup('open_file'), 'open');
  assert.equal(doingGroup('click'), 'hands');
  assert.equal(doingGroup('quiz_make'), 'prepare');
  assert.equal(doingGroup('feel'), null);
  assert.equal(narrationFor('remember'), null);
  for (const g of ['write', 'look', 'open', 'hands', 'prepare']) assert.ok(TEMPLATES.some((t) => t.s === `voice_do_${g}`), g);
  const a = narrationFor('screen_write', null, () => 0);
  assert.notEqual(narrationFor('screen_write', a), a);
});

test('4.6: a «doing» line only after a quiet moment, not over his voice, not too often', () => {
  const now = 100000;
  assert.equal(shouldNarrate({ now, lastTalkAt: now - NARRATE_QUIET_MS - 1 }), true);
  assert.equal(shouldNarrate({ now, lastTalkAt: now - 200 }), false, 'just talked');
  assert.equal(shouldNarrate({ now, speaking: true }), false, 'talking now');
  assert.equal(shouldNarrate({ now, lastNarrateAt: now - NARRATE_GAP_MS + 10 }), false, 'just said one');
});

function mind() {
  const log = { fillers: [], queued: [] };
  let finish;
  const voiceOut = {
    enabled: true, speaking: false,
    queue(t) { log.queued.push(t); return true; }, speak(t) { log.queued.push(t); return true; },
    filler(t) { log.fillers.push(t); return true; }, beginTurn() {}, endTurn() {}, stop() {},
  };
  const client = new MindClient({
    bridge: { mind: { ask: () => new Promise((r) => { finish = r; }), stop() {} } },
    brain: { memory: { data: {} } }, ink: {}, animator: { play() {} }, character: { setEmotion() {} },
    voiceOut, showBubble() {}, localHear: () => null, note() {},
  });
  clearInterval(client.timer);
  return { client, log, done: (r) => finish(r) };
}

test('4.6: the reaction said aloud is the one that fits the sum', async () => {
  const { client, log, done } = mind();
  const asked = client.ask('احسب ٣ في ٤', { via: 'voice', t0: Date.now() - 5000 });
  await sleep(200);
  const solve = TEMPLATES.filter((t) => t.s === 'voice_react_solve').map((t) => t.t);
  assert.equal(log.fillers.length, 1);
  assert.ok(solve.includes(log.fillers[0]), log.fillers[0]);
  done({ ok: true, say: '١٢.', ms: 900 });
  await asked;
});

test('4.6: while he writes on the screen after a quiet moment, he says so in a few words, once', async () => {
  const { client, log, done } = mind();
  const asked = client.ask('سؤال', { via: 'typed' });
  client.lastTalkAt = Date.now() - 5000;
  client.onEvent({ type: 'tool', name: 'screen_write', input: {} });
  const write = TEMPLATES.filter((t) => t.s === 'voice_do_write').map((t) => t.t);
  assert.equal(log.fillers.length, 1);
  assert.ok(write.includes(log.fillers[0]));
  client.onEvent({ type: 'tool', name: 'screen_write', input: {} });
  assert.equal(log.fillers.length, 1, 'not again at once');
  client.onEvent({ type: 'tool', name: 'feel', input: {} });
  assert.equal(log.fillers.length, 1);
  done({ ok: true, say: 'تم.', ms: 900 });
  await asked;
});

test('4.6: no «doing» line when the answer is silent or the voice is off', async () => {
  const { client, log, done } = mind();
  const asked = client.ask('سؤال', { via: 'voice', silent: true });
  client.lastTalkAt = 0;
  client.onEvent({ type: 'tool', name: 'look_screen', input: {} });
  assert.equal(log.fillers.length, 0);
  done({ ok: true, say: 'تم.', ms: 900 });
  await asked;
});
