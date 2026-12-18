// Khalfoun 5.5 «أسرع وأهدى»: no new features, the existing ones made quicker, steadier and calmer.
//   • the first-word wait counts only a real word or tool call (thinking alone no longer hides a
//     stuck turn for 25 s), effort goes to every model, the tools are always loaded;
//   • a model switch happens in place (no restart mid-lesson), a humour change no longer restarts
//     the conversation, a new period does;
//   • the short lines he says while working come in a fixed order, not at random;
//   • the rest of his words is dropped when the teacher talks over him or says «خلاص»;
//   • one Omani voice in his instructions (no «مو / وش / تبي»), no «حاضر» on top of the reaction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ClaudeBrain, isFirstWord } from '../src/main/brain/claude-brain.js';
import { khalfounServer } from '../src/main/brain/tools.js';
import { personaPrompt } from '../src/core/claude-persona.js';
import { quickReaction } from '../src/core/quick-react.js';
import { pickWaiting, waitingPhrases } from '../src/core/waiting-phrases.js';
import { spokenReaction } from '../src/core/spoken-react.js';
import { nextLine } from '../src/core/rotate.js';
import { Vibe } from '../src/core/vibe.js';
import { MindClient } from '../src/renderer/mind-ui.js';

const ev = (event) => ({ type: 'stream_event', event });

test('5.5 first word: only real words or a tool call count, not the stream opening or thinking', () => {
  assert.equal(isFirstWord(ev({ type: 'message_start' })), false);
  assert.equal(isFirstWord(ev({ type: 'content_block_start', content_block: { type: 'thinking' } })), false);
  assert.equal(isFirstWord(ev({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: '…' } })), false);
  assert.equal(isFirstWord({ type: 'system', subtype: 'init' }), false);
  assert.equal(isFirstWord(ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'هلا' } })), true);
  assert.equal(isFirstWord(ev({ type: 'content_block_start', content_block: { type: 'tool_use', name: 'click' } })), true);
  assert.equal(isFirstWord({ type: 'assistant', message: { content: [{ type: 'thinking', thinking: '' }] } }), false);
  assert.equal(isFirstWord({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'feel' }] } }), true);
  assert.equal(isFirstWord({ type: 'result', subtype: 'success' }), true);
});

/** A fake SDK whose session only «thinks» (the case behind the 25 s silence). */
function thinkingOnlySdk() {
  const calls = [];
  let interrupted = 0;
  return {
    calls,
    get interrupted() { return interrupted; },
    tool: (name, d, s, h) => ({ name, handler: h }),
    createSdkMcpServer: (o) => ({ type: 'sdk', ...o }),
    query({ prompt, options }) {
      calls.push(options);
      const it = prompt[Symbol.asyncIterator]();
      const gen = (async function* () {
        yield { type: 'system', subtype: 'init', session_id: 's-think' };
        const { done } = await it.next();
        if (done) return;
        yield ev({ type: 'message_start' });
        yield ev({ type: 'content_block_start', content_block: { type: 'thinking' } });
        for (;;) { await new Promise((r) => setTimeout(r, 10)); yield ev({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: '.' } }); }
      }());
      gen.interrupt = async () => { interrupted += 1; };
      gen.close = () => {};
      return gen;
    },
  };
}

const brainWith = (sdk, extra = {}) => new ClaudeBrain({
  sdk, makeServer: () => ({ fake: true }), toolNames: ['feel'], persona: () => 'أنت خلفون', cwd: '/tmp', env: { PATH: '/bin', ANTHROPIC_API_KEY: 'sk-x' }, ...extra,
});

test('5.5 first word: a turn that only thinks times out at the first-word wait (the backup brain can answer)', async () => {
  const sdk = thinkingOnlySdk();
  const b = brainWith(sdk, { firstWordMs: 60, turnTimeoutMs: 60000 });
  const t0 = Date.now();
  const r = await b.ask('اشرح الكسور');
  assert.deepEqual(r, { ok: false, error: 'timeout' });
  assert.ok(Date.now() - t0 < 1500);
  assert.equal(sdk.interrupted, 1);
  b.close();
});

test('5.5 effort: low effort is sent for every model, Haiku included; thinking is never forced', async () => {
  for (const model of ['haiku', 'sonnet', 'opus']) {
    const sdk = thinkingOnlySdk();
    const b = brainWith(sdk, { model, effort: 'low', firstWordMs: 20 });
    await b.ask('هلا');
    assert.equal(sdk.calls[0].effort, 'low', model);
    assert.equal(sdk.calls[0].thinking, undefined, model);
    b.close();
  }
});

test('5.5 tools: Khalfoun\'s tools are always loaded (no tool search round trip, which he may not use)', () => {
  let seen = null;
  khalfounServer({ createSdkMcpServer: (o) => { seen = o; return o; } }, []);
  assert.equal(seen.alwaysLoad, true);
  assert.equal(seen.name, 'khalfoun');
});

test('5.5 model switch: done in place when the session can (the lesson\'s conversation stays)', async () => {
  const sdk = thinkingOnlySdk();
  const switched = [];
  const q0 = sdk.query.bind(sdk);
  sdk.query = (a) => { const g = q0(a); g.setModel = async (m) => { switched.push(m); }; return g; };
  const b = brainWith(sdk, { model: 'sonnet', firstWordMs: 20 });
  await b.ask('هلا');
  const session = b.session;
  b.setModel('haiku');
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(switched.length, 1);
  assert.equal(b.session, session, 'the same session goes on');
  assert.equal(sdk.calls.length, 1, 'no new session was started');
  b.close();
});

test('5.5 humour: the [الجو] line says how much he may joke, so a change needs no new conversation', () => {
  const v = new Vibe({ humor: 0 });
  v.lesson();
  assert.match(v.line(), /الضحك: هادئ/);
  v.setHumor(2);
  assert.match(v.line(), /المعلم يحب الضحك/);
  v.setHumor(1);
  assert.doesNotMatch(v.line(), /الضحك: هادئ|المعلم يحب الضحك/);
});

test('5.5 steady wording: reactions and waiting phrases come in a fixed order, never twice in a row', () => {
  assert.equal(nextLine(['أ', 'ب', 'ج'], null), 'أ');
  assert.equal(nextLine(['أ', 'ب', 'ج'], 'ب'), 'ج');
  assert.equal(nextLine(['أ', 'ب', 'ج'], 'ج'), 'أ');
  assert.equal(nextLine([], 'x'), null);
  // the same sentence gets the same reaction every lesson
  const a = quickReaction('حل المعادلة');
  assert.deepEqual(quickReaction('حل المعادلة'), a);
  const b = quickReaction('حل المعادلة', { last: a.line });
  assert.notEqual(b.line, a.line);
  // waiting phrases go round the whole list before one comes back
  const all = waitingPhrases();
  const seen = []; let last = null;
  for (let i = 0; i < all.length; i += 1) { last = pickWaiting(last); seen.push(last); }
  assert.equal(new Set(seen).size, all.length);
  assert.equal(spokenReaction('solve', null), spokenReaction('solve', null));
  // no hesitant «همم» in the quick reaction
  for (let i = 0, l = null; i < 8; i += 1) { l = quickReaction('شو رايك', { last: l }).line; assert.doesNotMatch(l, /همم/); }
});

test('5.5 interruption: the rest of his words is dropped, not said over the teacher', () => {
  const notes = [];
  const client = new MindClient({
    bridge: { mind: { ask: async () => ({ ok: true }), reply() {}, stop() {} } },
    brain: { memory: { data: {}, set() {} } },
    ink: {}, character: { setEmotion() {} }, animator: { play() {} },
    voiceOut: { enabled: true, speaking: true, stop() {}, speak() { return true; } },
    showBubble() {}, showChoices() {}, hideChoices() {}, localHear: () => null, note: (t) => notes.push(t),
  });
  clearInterval(client.timer);
  client.speech.push('الكسر جزء من الكل.', 'والبسط فوق.');
  assert.equal(client.hush('barge-in: voice'), 2);
  assert.deepEqual(client.speech, []);
  assert.ok(notes.some((n) => /2 waiting piece\(s\) dropped/.test(n)));
  assert.equal(client.hush(), 0);
});

test('5.5 one voice: his instructions use Omani words only, and no «حاضر» on top of the quick reaction', () => {
  const p = personaPrompt({ name: 'شاهر' });
  // persona-v2 names the words to avoid once («ابعد عن كلمات لهجات ثانية (وش، مو، تبي، شلون)»)
  const rest = p.replace(/ابعد عن كلمات لهجات ثانية \([^)]*\)/, '');
  for (const w of ['مو', 'وش', 'تبي', 'يبي']) assert.doesNotMatch(rest, new RegExp(`(?<![\\u0600-\\u06FF])${w}(?![\\u0600-\\u06FF])`), w);
  assert.match(p, /بدون كلمة تأكيد/);
  assert.doesNotMatch(p, /مع أول أداة \(مثل «حاضر»\)/);
  assert.doesNotMatch(p, /ولا نجوم/);
});
