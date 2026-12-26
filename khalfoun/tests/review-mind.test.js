// The review of 5.12, «the mind»: what he hears and does when Claude's plan, login, line or program fails.
// The messages are the ones Claude's own program really sends (recorded from it against a pretend API).
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { closeSync, ftruncateSync, mkdirSync, mkdtempSync, openSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ClaudeBrain } from '../src/main/brain/claude-brain.js';
import { claudeExePath } from '../src/main/brain/claude-setup.js';
import { mindContext } from '../src/core/mind-context.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { createClaudeMind } from '../src/main/brain/index.js';
import { MindClient, yesNo } from '../src/renderer/mind-ui.js';
import { createQuickPlanner } from '../src/main/brain/quick-planner.js';
import { failLine } from '../src/core/mind-rules.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const LATIN = /[A-Za-z]/;

/** A fake Claude Agent SDK: `script(text, n, tools, q)` is an async generator (or list) of the program's messages. */
export function sdkOf(script) {
  const sdk = {
    asked: [], opened: [], tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
    createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
    query({ prompt, options }) {
      sdk.opened.push(options);
      const it = prompt[Symbol.asyncIterator]();
      const tools = new Map((options.mcpServers?.khalfoun?.tools || []).map((t) => [t.name, t]));
      let q; let cut = () => {};
      async function* run() {
        yield { type: 'system', subtype: 'init', session_id: `s${sdk.opened.length}` };
        for (;;) {
          const { value, done } = await it.next();
          if (done) return;
          const c = value.message.content;
          const text = typeof c === 'string' ? c : c.at(-1).text;
          sdk.asked.push(text);
          const stopped = new Promise((r) => { cut = () => r('cut'); });
          const g = script(text, sdk.asked.length, tools, options);
          const inner = g[Symbol.asyncIterator] ? g[Symbol.asyncIterator]() : (async function* () { yield* await g; }());
          for (;;) {
            const m = await Promise.race([inner.next(), stopped]);
            if (m === 'cut') { yield { type: 'result', subtype: 'error_during_execution', is_error: true, result: '' }; break; }
            if (m.done) break;
            yield m.value;
          }
        }
      }
      q = run(); q.interrupt = async () => cut(); q.close = () => {}; return q;
    },
  };
  return sdk;
}
const ok = (t) => [
  { type: 'stream_event', event: { type: 'message_start' } },
  { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } },
  { type: 'assistant', message: { model: 'claude-sonnet-5', content: [{ type: 'text', text: t }] } },
  { type: 'result', subtype: 'success', is_error: false, result: t },
];
/** Trouble, exactly as the program says it: its English sentence in an ordinary message, marked by `error`. */
const trouble = (error, status, text) => [
  { type: 'system', subtype: 'status', status: 'requesting' },
  { type: 'assistant', message: { model: '<synthetic>', content: [{ type: 'text', text }] }, error, is_api_error_message: true, api_error_status: status },
  { type: 'result', subtype: 'success', is_error: true, result: text, api_error_status: status, terminal_reason: 'api_error' },
];
const at = (min) => Math.floor(Date.now() / 1000) + min * 60;
const limitNow = (resetsAt) => [
  { type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt, rateLimitType: 'five_hour' } },
  ...trouble('rate_limit', 429, "You've hit your 5-hour limit · resets 5:21pm (UTC)"),
];

const eyes = { look: async () => ({ ok: false }), find: async () => ({ ok: true, boxes: [] }), changed() {}, screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1280, height: 720 }), pictureScale: () => 1, boxToOverlay: (b) => b, boxFromOverlay: (b) => b } };
/** Main's mind and the page's mind joined as in the app; `said` is what the class hears. */
export function joined({ sdk, brains = [], settings = {}, more = {}, memory = {}, voice = true } = {}) {
  const said = []; const shown = []; const events = []; const ran = [];
  let client;
  const mind = createClaudeMind({
    userData: mkdtempSync(join(tmpdir(), 'kh-review-mind-')), exePath: '/tmp/claude.exe', platform: 'linux', sdk, eyes, brains,
    run: async (a) => { ran.push(a); return { ok: true, data: {} }; }, hideWhile: (fn) => fn(), log() {},
    getSettings: () => ({ mind: 'claude', level: 3, quickPlan: false, ...settings }),
    send: (ch, p) => { events.push([ch, p]); if (ch === 'mind:event') client.onEvent(p); if (ch === 'mind:ui') client.onUi(p); },
    ...more,
  });
  client = new MindClient({
    bridge: { mind: { ask: (t, c, i) => mind.ask(t, c, i), reply: (id, r) => mind.uiReply(id, r), stop: () => mind.stop(), status: () => mind.status() } },
    brain: { memory: { data: memory, set() {} } }, ink: { write() {}, clear() {} }, character: { setEmotion() {} }, animator: { play() {} },
    voiceOut: { enabled: voice, speaking: false, stop() {}, queue: (t) => said.push(t), speak: (t) => said.push(t) },
    showBubble: (t) => shown.push(t), showChoices() {}, hideChoices() {}, localHear: () => null, note() {},
  });
  const close = () => { clearInterval(client.timer); mind.close(); };
  return { mind, client, said, shown, events, ran, close, heard: async (t, o = {}) => { const took = await client.ask(t, { via: 'voice', ...o }); await wait(260); return took; } };
}

// ---------------------------------------------------------------- MIND-1, MIND-12, MIND-6

test('MIND-1: the plan\'s limit: one Arabic line with the time it comes back, no English, the second mind is asked', async () => {
  const back = at(95);
  const sdk = sdkOf(async () => limitNow(back));
  const alone = joined({ sdk });
  assert.equal(await alone.heard('اشرح لهم الفرق بين المعادلة والمتباينة'), false, 'the classic engine goes on');
  assert.equal(alone.said.length, 1, JSON.stringify(alone.said));
  assert.doesNotMatch(alone.said[0], LATIN);
  assert.match(alone.said[0], /خلص رصيد كلود/);
  const d = new Date(Math.ceil(back / 60) * 60000); const clock = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`.replace(/\d/g, (x) => '٠١٢٣٤٥٦٧٨٩'[x]);
  assert.ok(alone.said[0].includes(clock), `${alone.said[0]} says ${clock}`);
  assert.equal(alone.client.explained, true, '«ما فهمت» does not follow it');
  await alone.heard('اشرح لهم مرة ثانية');
  await alone.heard('طيب اشرح الدرس');
  assert.equal(alone.said.length, 1, 'said once');
  alone.close();

  let gem = 0;
  const two = joined({ sdk: sdkOf(async () => limitNow(back)), brains: [() => ({ id: 'gemini', kind: 'cloud', ask: async () => { gem += 1; return { ok: true, text: 'من جيميناي' }; } })] });
  assert.equal(await two.heard('اشرح لهم الكسور'), true);
  assert.equal(gem, 1);
  assert.deepEqual(two.said, ['من جيميناي']);
  const h = two.mind.brains.router.health.get('claude');
  assert.ok(Math.abs(h.until - back * 1000) < 2000, 'Claude rests until his limit is back');
  two.close();
});

test('MIND-1: at the limit Claude is not asked again at every sentence, and he is asked again when it is over', async () => {
  let limited = true;
  const sdk = sdkOf(async () => (limited ? limitNow(at(60)) : ok('رجعت')));
  const k = joined({ sdk });
  for (let i = 0; i < 6; i += 1) await k.mind.ask(`اشرح السؤال رقم ${i}`, {});
  assert.equal(sdk.asked.length, 1, 'the others were answered at once');
  k.close();
  // the limit is over a moment later: the next sentence reaches him
  limited = true;
  const soon = joined({ sdk: sdkOf(async () => (limited ? [{ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: Math.ceil(Date.now() / 1000) } }, ...limitNow(0).slice(1)] : ok('رجعت'))) });
  assert.equal((await soon.mind.ask('سؤال', {})).error, 'limit');
  limited = false; await wait(1100);
  assert.equal((await soon.mind.ask('سؤال ثاني', {})).ok, true);
  soon.close();
  // a limit of one model only («You've hit your Opus limit»): another model he picks is asked at once
  let model = 'best';
  const opus = joined({ sdk: sdkOf(async () => (model === 'best' ? limitNow(at(600)) : ok('من سونيت'))) });
  assert.equal((await opus.mind.ask('سؤال', {})).error, 'limit');
  model = 'smart'; opus.mind.setModel('fast');
  assert.equal((await opus.mind.ask('سؤال ثاني', {})).say, 'من سونيت');
  opus.close();
});

test('MIND-12: whatever the program says of its trouble, the class hears no English', async () => {
  const cases = [
    ['authentication_failed', 401, 'Failed to authenticate. API Error: 401 OAuth token has expired. Please obtain a new token or refresh your existing token.', 'auth'],
    ['authentication_failed', 403, 'Failed to authenticate: OAuth token revoked. Set CLAUDE_CODE_OAUTH_TOKEN to a new token from `claude setup-token`, or unset it and run `claude auth login`.', 'auth'],
    ['oauth_org_not_allowed', 403, "Claude Code can't use your Claude subscription, usually because your plan has ended or a payment is past due · Pay or renew at https://claude.ai/settings/billing (if you just paid, try again shortly)", 'plan'],
    ['billing_error', 400, 'Credit balance is too low', 'limit'],
    ['rate_limit', 429, "You've hit your weekly limit · resets 6:13am (UTC)", 'limit'],
    ['overloaded', 529, 'API Error: 529 Overloaded. This is a server-side issue, usually temporary — try again in a moment.', 'busy'],
    ['server_error', 500, 'API Error: 500 Internal server error.', 'busy'],
    ['model_not_found', 404, "There's an issue with the selected model (claude-sonnet-5). It may not exist or you may not have access to it.", 'failed'],
    ['invalid_request', 400, 'Prompt is too long · the request is ~1050000 tokens (limit 1000000)', 'failed'],
    ['unknown', undefined, 'API Error: Connection error.', 'offline'],
    // a school's wall between him and Claude is not his login
    ['authentication_failed', 403, 'API Error: 403 Access Denied', 'offline'],
    ['unknown', 407, 'API Error: 407 Access Denied', 'offline'],
  ];
  for (const [error, status, text, want] of cases) {
    const sdk = sdkOf(async () => trouble(error, status, text));
    const k = joined({ sdk });
    const r = await k.mind.ask('اشرح لهم الدرس', {}); assert.equal(r.error, want, text);
    assert.ok(!k.events.some(([ch, e]) => ch === 'mind:event' && ['text', 'delta'].includes(e.type)), `not given to the page: ${text}`);
    k.close();
    const p = joined({ sdk: sdkOf(async () => trouble(error, status, text)) });
    await p.heard('اشرح لهم الدرس');
    for (const line of [...p.said, ...p.shown]) assert.doesNotMatch(line, LATIN, line);
    assert.ok(p.said.length + p.shown.length >= 1);
    if (want === 'plan') { assert.deepEqual(p.said, [], 'his subscription is not the class\'s business'); assert.ok(p.shown.includes(failLine('plan', { brain: 'claude' }))); }
    p.close();
  }
});

test('MIND-12: a mind out of plan is passed over for the second one', async () => {
  const two = joined({ sdk: sdkOf(async () => trouble('oauth_org_not_allowed', 403, "Claude Code can't use your Claude subscription, usually because your plan has ended")), brains: [() => ({ id: 'gemini', kind: 'cloud', ask: async () => ({ ok: true, text: 'من جيميناي' }) })] });
  assert.equal((await two.mind.ask('اشرح لهم الكسور', {})).brain, 'gemini');
  two.close();
});

test('MIND-12: his login expired: said once, and the classic engine still does what it knows', async () => {
  const k = joined({ sdk: sdkOf(async () => trouble('authentication_failed', 401, 'Failed to authenticate. API Error: 401 OAuth token has expired.')) });
  for (const t of ['اشرح لهم', 'سو كذا', 'وبعدين']) assert.equal(await k.heard(t), false);
  assert.deepEqual(k.said, [failLine('auth', { brain: 'claude' })]);
  k.close();
});

test('MIND-6: no answer, a busy service, a failure: one Arabic line, said once in a while, then the classic engine', async () => {
  for (const error of ['no_answer', 'busy', 'offline', 'failed', 'not_ready']) {
    const said = []; const shown = [];
    const c = new MindClient({ bridge: { mind: { ask: async () => ({ ok: false, error, say: failLine(error) }) } }, brain: { memory: { data: {} } }, character: { setEmotion() {} }, animator: { play() {} }, voiceOut: { enabled: true, speaking: false, queue: (t) => said.push(t) }, showBubble: (t) => shown.push(t) });
    assert.equal(await c.ask('سو لي شي ما تعرفه', { session: true }), false, error);
    assert.equal(c.explained, true);
    await wait(260);
    assert.deepEqual(said, [failLine(error)], error);
    const n = shown.length;
    assert.equal(await c.ask('كلام ثاني للصف', { session: true }), false);
    await wait(260);
    assert.equal(said.length, 1, 'not at every sentence');
    assert.ok(!shown.slice(n).includes(failLine(error)), 'words that may be for the class bring nothing up');
    assert.equal(await c.ask('يا خلفون سو كذا'), false);
    assert.ok(shown.slice(n).includes(failLine(error)), 'called by his name: shown, not said');
    clearInterval(c.timer); await wait(1); assert.equal(said.length, 1);
  }
});

test('MIND-6: with no line to Claude at all, the sentences after the second do not wait for him again', async () => {
  const sdk = sdkOf(async function* () { await new Promise(() => {}); });
  const k = joined({ sdk, more: { claudeWaits: { firstWordMs: 60 } } });
  const took = [];
  for (let i = 0; i < 5; i += 1) { const t0 = Date.now(); const r = await k.mind.ask(`سؤال ${i}`, {}); took.push([r.error, Date.now() - t0 < 50]); }
  assert.deepEqual(took.slice(2), [['no_answer', true], ['no_answer', true], ['no_answer', true]]);
  k.close();
});

test('MIND-6: a program that says it is trying again names the trouble: the service is busy, or there is no internet', async () => {
  for (const [error, status, want] of [['overloaded', 529, 'busy'], ['server_error', 502, 'busy'], ['unknown', null, 'offline']]) {
    const k = joined({ sdk: sdkOf(async function* () { yield { type: 'system', subtype: 'api_retry', attempt: 1, error_status: status, error }; await new Promise(() => {}); }), more: { claudeWaits: { firstWordMs: 60 } } });
    assert.equal((await k.mind.ask('اشرح', {})).error, want);
    k.close();
  }
});

// ---------------------------------------------------------------- MIND-2

const YES = ['نعم', 'ايه', 'أي', 'إي نعم', 'ايوه سوها', 'نعم يا خلفون', 'يا خلفون نعم', 'أي ارسلها', 'تمام ارسل', 'طيب', 'موافق', 'أكيد', 'ايه ايه', 'نعم نعم ارسلها', 'اوكي اضغط الزر', 'نعم.', 'yes'];
const NOT_YES = ['أي واحد يعرف الجواب؟', 'أي واحد يعرف الجواب', 'أي طالب ما فتح الكتاب', 'تمام يا شباب افتحوا صفحة عشرين', 'اي سؤال ثاني؟', 'نعم يا أحمد وش عندك؟', 'نعم يا أحمد', 'ايه يا محمد اجلس',
  'تمام وقف لا تضغط', 'اي لا لا', 'نعم؟', 'موافق بس مو الحين', 'اكيد لا', 'تمام كمل', 'طيب يا أحمد', 'تمام أحسنت', 'نعم الجواب صحيح', 'ايه افتحوا الكتاب', 'اوكي نكمل الدرس', 'موافق مب الحين', 'أي الملف', 'أي من', 'أي زر'];

test('MIND-2: a yes is a short sentence that is only a yes; words for the class are not one', () => {
  for (const t of YES) assert.equal(yesNo(t), 'yes', t);
  for (const t of NOT_YES) assert.notEqual(yesNo(t), 'yes', t);
  for (const t of ['لا', 'لا خلها', 'لا لا', 'لا يا خلفون', 'بلاش', 'لا تضغط']) assert.equal(yesNo(t), 'no', t);
});

test('MIND-2: a risky press waits for his yes: what he says to the class meanwhile never presses it', async () => {
  const EL = '1\tButton\tإرسال\t10,10,50,20\t\t';
  const run = (list) => async (words) => {
    const sdk = sdkOf(async function* (text, n, tools) {
      if (n > 1) { yield* ok('تمام'); return; }
      const input = { target: 'زر إرسال' };
      yield { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__khalfoun__press_named', input }] } };
      await tools.get('press_named').handler(input);
      yield* ok('تم');
    });
    const did = [];
    const k = joined({ sdk, more: { run: async (a) => { did.push(a); return a.type === 'ui_list' ? { ok: true, data: list } : { ok: true, data: {} }; } } });
    const p = k.client.ask('اضغط زر الإرسال في الإيميل', { via: 'voice' });
    for (let i = 0; i < 60 && !k.client.question; i += 1) await wait(10);
    assert.ok(k.client.question, 'he asks first');
    did.length = 0;
    // (overlay.js hear: a yes or a no answers it; anything else is a new order that replaces it)
    if (yesNo(words)) k.client.ask(words, { session: true }); else k.client.cancel();
    await p; await wait(30);
    k.close();
    return did.filter((a) => a.type !== 'ui_list').map((a) => a.type);
  };
  assert.deepEqual(await run(EL)('أي واحد يعرف الجواب؟'), []);
  assert.deepEqual(await run(EL)('تمام يا شباب افتحوا صفحة عشرين'), []);
  assert.deepEqual(await run(EL)('نعم اضغط'), ['ui_do']);
});

// ---------------------------------------------------------------- MIND-7

/** The small talk of the quick plan: each order → its lines, each after some ms, stopped by an interrupt. */
function planSdk(answers, { interrupt } = {}) {
  return { query({ prompt }) {
    const it = prompt[Symbol.asyncIterator](); let cut = false;
    const q = (async function* () {
      yield { type: 'system', subtype: 'init', session_id: 'p' };
      for (;;) {
        const { value, done } = await it.next(); if (done) return;
        cut = false;
        yield { type: 'stream_event', event: { type: 'message_start' } };
        for (const [l, ms] of answers[/Order: (.*)$/m.exec(value.message.content)[1]] || []) { await (ms === Infinity ? new Promise(() => {}) : wait(ms)); if (cut) break; yield { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: `${l}\n` } } }; }
        yield cut ? { type: 'result', subtype: 'error_during_execution', is_error: true } : { type: 'result', subtype: 'success', is_error: false, result: '' };
      }
    }());
    q.interrupt = interrupt || (async () => { cut = true; }); q.close = () => {}; return q;
  } };
}
const planOf = (sdk) => createQuickPlanner({ sdk, cwd: '/tmp', env: () => ({}), apiKeyChosen: () => false, ready: () => true });

test('MIND-7: a new order never does the rest of an older order\'s steps', async () => {
  const A = 'افتح موقع المنهج وبعدين سكر كل شي'; const B = 'حط لهم خمس دقايق';
  // the program that does not hear the interrupt in time is the worst case: its old lines still come
  for (const interrupt of [undefined, async () => {}]) {
    const p = planOf(planSdk({
      [A]: [['{"do":"open","what":"browser"}', 10], ['{"do":"site","text":"https://moe.gov.om"}', 10], ['{"do":"window","what":"close"}', 90], ['{"do":"keys","what":"ctrl+a"}', 20], ['{"do":"keys","what":"delete"}', 20], ['{"end":true}', 10]],
      [B]: [['{"do":"class","text":"مؤقت ٥ دقايق"}', 10], ['{"end":true}', 10]],
    }, { interrupt }));
    const a = await p.plan({ text: A }, () => {});
    assert.equal(a.end, 'mind', 'the full mind takes it');
    const got = []; const r = await p.plan({ text: B }, (s) => got.push(s));
    assert.equal(got.length, 1, JSON.stringify(got)); assert.equal(got[0].op, 'local'); assert.equal(r.ok, true);
    p.shut();
  }
});

test('MIND-7: a program that never takes the interrupt does not hold the next order', async () => {
  const p = createQuickPlanner({ sdk: planSdk({ X: [['{"do":"open","what":"word"}', Infinity]] }, { interrupt: () => new Promise(() => {}) }), cwd: '/tmp', env: () => ({}), apiKeyChosen: () => false, ready: () => true, firstMs: 80 });
  p.plan({ text: 'X' }, () => {}); await wait(20);
  const r = await Promise.race([p.plan({ text: 'Y' }, () => {}), wait(1500).then(() => 'still waiting')]);
  assert.equal(r.end, 'slow'); p.shut();
});

// ---------------------------------------------------------------- MIND-4, MIND-5

const brainOf = (sdk, extra = {}) => new ClaudeBrain({ sdk, makeServer: () => ({}), toolNames: [], persona: () => 'أنت خلفون', cwd: '/tmp', env: {}, ...extra });
const word = (t) => ({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } });
const never = () => new Promise(() => {});

test('MIND-4: the line goes quiet after the first word: he notices in seconds and the next order goes', async () => {
  const sdk = sdkOf(async function* (text, n) { if (n > 1) { yield* ok('الثاني'); return; } yield word('خلنا نبدأ'); await never(); });
  const b = brainOf(sdk, { silentMs: 60, turnTimeoutMs: 1500 });
  const t0 = Date.now();
  const [a, c] = await Promise.all([b.ask('اشرح'), b.ask('افتح الصفحة')]);
  assert.deepEqual([a.ok, a.error], [false, 'timeout']);
  assert.equal(b.lastQuiet, false, 'he had begun: no second mind says it again');
  assert.equal(c.text, 'الثاني');
  assert.ok(Date.now() - t0 < 700, `${Date.now() - t0} ms`);
  b.close();
});

test('MIND-4: words that keep coming, a tool of ours at work and a question that waits are not a dead line', async () => {
  let k;
  const sdk = sdkOf(async function* (text, n, tools) {
    for (let i = 0; i < 6; i += 1) { yield word(`كلمة ${i} `); await wait(25); }
    yield { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__khalfoun__ask_user', input: { question: 'أمسحها؟' } }] } };
    await tools.get('ask_user').handler({ question: 'أمسحها؟' }); // he thinks about it for longer than a line may be silent
    yield* ok('تم');
  });
  k = joined({ sdk, more: { claudeWaits: { silentMs: 60, firstWordMs: 60 } } });
  const p = k.client.ask('امسح', {});
  for (let i = 0; i < 100 && !k.client.question; i += 1) await wait(5);
  await wait(200);
  assert.ok(k.client.question, 'the question still waits');
  k.client.answer('yes');
  assert.equal(await p, true);
  assert.ok(k.events.some(([, e]) => e.type === 'text' && e.text === 'تم'));
  k.close();
});

test('MIND-4: a long text being written into a tool (the API holds it back) has longer than a silent line', async () => {
  const sdk = sdkOf(async function* () {
    yield { type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', name: 'mcp__khalfoun__office_doc', id: 't1' } } };
    await wait(140);
    yield* ok('كتبتها');
  });
  const b = brainOf(sdk, { silentMs: 50, writingMs: 400 });
  assert.equal((await b.ask('اكتب ورقة عمل')).ok, true);
  b.close();
});

test('MIND-5: summing the talk up is not a silent line; when it fails, a fresh talk begins instead of trying it again', async () => {
  const events = [];
  const long = sdkOf(async function* () {
    yield { type: 'system', subtype: 'status', status: 'requesting' };
    yield { type: 'system', subtype: 'status', status: 'compacting' };
    await wait(150);
    yield { type: 'system', subtype: 'status', status: null, compact_result: 'success' };
    yield { type: 'system', subtype: 'compact_boundary', compact_metadata: { post_tokens: 500 } };
    yield* ok('رتبت أفكاري');
  });
  const b = brainOf(long, { firstWordMs: 50, compactMs: 600, onEvent: (e) => events.push(e.type) });
  assert.equal((await b.ask('اشرح')).text, 'رتبت أفكاري');
  assert.ok(events.includes('compacting'), 'the page can say why it takes a moment');
  b.close();

  const stuck = sdkOf(async function* (text, n) { if (n > 1) { yield* ok('من جديد'); return; } yield { type: 'system', subtype: 'status', status: 'compacting' }; await never(); });
  const c = brainOf(stuck, { firstWordMs: 30, compactMs: 60 });
  assert.equal((await c.ask('اشرح')).ok, false);
  assert.equal((await c.ask('اشرح مرة ثانية')).text, 'من جديد');
  assert.equal(stuck.opened.length, 2); assert.equal(stuck.opened[1].resume, undefined);
  c.close();
});

test('MIND-5: a talk that grew big (tokens, pictures) is left for a fresh one between two sentences, with one line of what came before', async () => {
  const big = (t, tokens) => { const m = ok(t); m[2].message.usage = { input_tokens: 1000, cache_read_input_tokens: tokens, cache_creation_input_tokens: 0 }; m[3].usage = { input_tokens: 9000, cache_read_input_tokens: tokens * 6 }; return m; };
  // six steps of 40 thousand each are a talk of 40 thousand, not of 240: the last message counts, not the turn's sum
  const small = sdkOf(async () => big('تم', 40000)); const s = brainOf(small);
  await s.ask('١'); await s.ask('٢'); assert.equal(small.opened.length, 1); s.close();
  const sdk = sdkOf(async (text, n) => big(`جواب ${n}`, n === 1 ? 150000 : 30000));
  const b = brainOf(sdk);
  await b.ask('ارسم المثلث');
  const r = await b.ask('كمل');
  assert.equal(r.text, 'جواب 2'); assert.equal(sdk.opened.length, 2); assert.equal(sdk.opened[1].resume, undefined);
  assert.match(sdk.asked[1], /جواب 1[\s\S]*كمل$/);
  await b.ask('وبعدين'); assert.equal(sdk.opened.length, 2); assert.equal(sdk.asked[2], 'وبعدين');
  b.close();
  // pictures: 32 MB is the ceiling of one request, about 50 of his screens
  const pics = sdkOf(async () => ok('شفتها')); const p = brainOf(pics);
  for (let i = 0; i < 40; i += 1) await p.ask(`حل ${i}`, { image: { data: 'x'.repeat(632000), mime: 'image/jpeg' } });
  assert.ok(pics.opened.length >= 2, `${pics.opened.length}`); assert.ok(pics.opened.every((o) => !o.resume));
  p.close();
  // a program that says the talk is too long starts afresh too
  const full = sdkOf(async (text, n) => (n === 1 ? trouble('invalid_request', 413, 'Request too large (max 32MB). Accumulated images…') : ok('هلا'))); const f = brainOf(full);
  assert.equal((await f.ask('١')).ok, false); assert.equal((await f.ask('٢')).ok, true); assert.equal(full.opened.length, 2);
  f.close();
});

// ---------------------------------------------------------------- MIND-3

test('MIND-3: a talk that cannot be opened again (the program died before it was saved) is dropped, and the sentence is answered', async () => {
  // as the real program does it: the resumed session says so and its process ends with code 1
  for (const how of ['throws', 'result, then throws']) {
    let n = 0;
    const sdk = sdkOf(async function* (text) { n += 1; if (n === 1) throw new Error('Claude Code process terminated by signal SIGKILL'); yield* ok(`جواب ${text}`); });
    const query = sdk.query.bind(sdk);
    sdk.query = (a) => {
      if (!a.options.resume) return query(a);
      sdk.opened.push(a.options);
      const g = (async function* () {
        if (how !== 'throws') yield { type: 'result', subtype: 'error_during_execution', is_error: true, errors: [`No conversation found with session ID: ${a.options.resume}`] };
        throw new Error('Claude Code process exited with code 1');
      }());
      g.interrupt = async () => {}; g.close = () => {}; return g;
    };
    const b = brainOf(sdk);
    assert.equal((await b.ask('الأول')).ok, false);
    const [r, s] = await Promise.all([b.ask('الثاني'), b.ask('الثالث')]);
    assert.deepEqual([r.text, s.text], ['جواب الثاني', 'جواب الثالث'], how);
    assert.equal(sdk.opened.length, 3, 'one try at the old talk, then a fresh one');
    b.close();
  }
});

test('MIND-3: a program that dies every time fails the sentence, it is not started for ever', async () => {
  let started = 0;
  const b = brainOf({ query() { started += 1; const g = (async function* () { yield { type: 'system', subtype: 'init', session_id: 'x' }; throw new Error('exited with code 1'); }()); g.interrupt = async () => {}; g.close = () => {}; return g; } });
  assert.equal((await b.ask('١')).ok, false); assert.equal((await b.ask('٢')).ok, false);
  assert.ok(started <= 3, `${started}`);
  b.close();
});

// ---------------------------------------------------------------- MIND-13, MIND-11

/** Set up as on his PC: Claude's program in the data folder, `claude auth status` as he set it. */
function hisPc({ status = () => ({ loggedIn: true }), answer = () => ok('جواب كلود'), brains = [], waits = {} } = {}) {
  const userData = mkdtempSync(join(tmpdir(), 'kh-review-auth-'));
  const exe = claudeExePath(userData, 'win32'); mkdirSync(dirname(exe), { recursive: true });
  const f = openSync(exe, 'w'); ftruncateSync(f, 60e6); closeSync(f);
  const seen = { status: 0 };
  const spawnFn = (file, args) => {
    const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => {};
    if (args[1] === 'status') { seen.status += 1; const s = status(); if (s) setTimeout(() => { c.stdout.emit('data', JSON.stringify({ authMethod: 'claude.ai', subscriptionType: 'pro', ...s })); c.emit('exit', s.loggedIn ? 0 : 1); }, 5); } else setTimeout(() => c.emit('exit', 0), 5);
    return c;
  };
  const sdk = sdkOf(async (t, n) => answer(n));
  const k = joined({ sdk, brains, more: { userData, exePath: undefined, platform: 'win32', spawnFn, claudeWaits: { authMs: 60, authAgainMs: 80, ...waits } } });
  return { ...k, sdk, seen };
}

test('MIND-13: a slow start of the PC is not «signed out»: the mind is on, and it is asked again', async () => {
  let busy = true;
  const pc = hisPc({ status: () => (busy ? null : { loggedIn: true }) }); // no answer while the PC starts
  await pc.client.refresh();
  assert.equal(pc.client.on, true, 'not known is not off: Claude\'s own program says it when he is signed out');
  assert.equal((await pc.mind.ask('اشرح الدرس', {})).ok, true);
  busy = false; await wait(200);
  assert.ok(pc.seen.status >= 2, 'checked again by itself');
  assert.equal((await pc.mind.status()).loggedIn, true);
  pc.close();
  // a program that answers «no» is believed
  const out = hisPc({ status: () => ({ loggedIn: false }) });
  await out.client.refresh(); assert.equal(out.client.on, false); assert.equal((await out.mind.ask('اشرح', {})).ok, false); assert.equal(out.sdk.asked.length, 0);
  out.close();
});

test('MIND-13: one failed login in the middle of the day does not switch Claude off until the settings are opened', async () => {
  const pc = hisPc({ answer: (n) => (n === 1 ? trouble('authentication_failed', 401, 'Failed to authenticate. API Error: 401 Invalid authentication credentials') : ok('رجعت')), waits: { authStaleMs: 60 } });
  await pc.client.refresh();
  assert.equal((await pc.mind.ask('الأول', {})).error, 'auth');
  await pc.mind.ask('الثاني', {}); assert.equal(pc.sdk.asked.length, 1, 'not hammered');
  await wait(80); await pc.mind.ask('الثالث', {}); await wait(60); // (asks in the background whether he is signed in)
  assert.equal((await pc.mind.ask('الرابع', {})).say, 'رجعت');
  pc.close();
});

test('MIND-11: after he signs in, Claude answers the next sentence, not after the rest he was given', async () => {
  let signed = false;
  const pc = hisPc({ status: () => ({ loggedIn: signed }), answer: () => (signed ? ok('من كلود') : trouble('authentication_failed', 401, 'Not logged in · Please run /login')), brains: [() => ({ id: 'gemini', kind: 'cloud', ask: async () => ({ ok: true, text: 'من جيميناي' }) })] });
  assert.equal((await pc.mind.ask('الأول', {})).brain, 'gemini');
  assert.equal(pc.mind.brains.router.cooling('claude'), true);
  signed = true;
  assert.equal((await pc.mind.signIn()).ok, true);
  assert.equal((await pc.mind.ask('الثاني', {})).brain, 'claude');
  pc.close();
});

// ---------------------------------------------------------------- MIND-9

test('MIND-9: after «وقف» a tool that was still working puts nothing on the class screen', async () => {
  const page = { ok: true, state: { rtl: true, items: [{ id: 'q1', kind: 'exercise', n: '1', text: 'x', box: { x: 700, y: 100, w: 400, h: 60 } }] } };
  const cases = {
    screen_write: [{ text: 'س = ٤', near: 'q1' }, { screenWatch: { get: async () => { await wait(80); return page; } } }],
    math: [{ task: 'solve', expr: '2x+3=11' }, { math: { solve: async () => { await wait(80); return { ok: true, answer: 'x = 4', steps: [{ expr: '2x+3=11' }, { expr: 'x=4', why: '' }] }; } } }],
  };
  for (const [name, [input, more]] of Object.entries(cases)) {
    const sdk = sdkOf(async function* (text, n, tools) {
      yield { type: 'assistant', message: { content: [{ type: 'tool_use', name: `mcp__khalfoun__${name}`, input }] } };
      await tools.get(name).handler(input);
      yield* ok('تم');
    });
    const k = joined({ sdk, more });
    const p = k.client.ask('سو لي هذا الشي', {});
    await wait(40);
    k.client.cancel(); const n = k.events.length;
    await p; await wait(160);
    const late = k.events.slice(n).filter(([ch, e]) => ch === 'mind:ui' && !['feel', 'hands_steps'].includes(e.kind)).map(([, e]) => e.kind);
    assert.deepEqual(late, [], name);
    k.close();
  }
  // and what was not stopped still reaches the page
  const k = joined({ sdk: sdkOf(async function* (text, n, tools) { yield { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__khalfoun__screen_write', input: {} }] } }; await tools.get('screen_write').handler({ text: 'س = ٤', x: 10, y: 10 }); yield* ok('تم'); }) });
  await k.client.ask('اكتب', {}); assert.ok(k.events.some(([ch, e]) => ch === 'mind:ui' && e.kind === 'ink')); k.close();
});

// ---------------------------------------------------------------- MIND-8

test('MIND-8: the line drops in the middle of an answer and Claude\'s program asks again: no sentence is said twice', async () => {
  const start = { type: 'stream_event', event: { type: 'message_start' } };
  const full = 'رد رقم ستة. هذا كلام ثاني. وهذا ثالث.';
  const sdk = sdkOf(async function* () {
    yield start; yield word('أبشر.'); yield { type: 'assistant', message: { content: [{ type: 'text', text: 'أبشر.' }] } }; // (a first block, whole)
    yield start; yield word('رد رقم ستة. هذا '); yield word('كلا'); // cut here
    yield { type: 'system', subtype: 'api_retry', attempt: 1, error_status: null, error: 'unknown' };
    yield start; for (const p of full.match(/.{1,7}/gs)) { yield word(p); await wait(2); }
    yield { type: 'assistant', message: { content: [{ type: 'text', text: full }] } };
    yield { type: 'result', subtype: 'success', is_error: false, result: full };
  });
  const k = joined({ sdk });
  assert.equal(await k.heard('اشرح لهم'), true);
  const words = k.said.join(' ');
  for (const s of ['أبشر', 'رد رقم ستة', 'هذا كلام ثاني', 'وهذا ثالث']) assert.equal(words.split(s).length - 1, 1, `«${s}» in: ${words}`);
  k.close();
  // two blocks of one answer with a tool between them are not a broken try
  const two = joined({ sdk: sdkOf(async function* () {
    for (const t of ['أبشر.', 'أبشر.']) { yield start; yield word(t); yield { type: 'assistant', message: { content: [{ type: 'text', text: t }] } }; }
    yield { type: 'result', subtype: 'success', is_error: false, result: 'أبشر.' };
  }) });
  await two.heard('اشرح'); assert.equal(two.said.join(' ').split('أبشر').length - 1, 2); two.close();
});

// ---------------------------------------------------------------- MIND-10

test('MIND-10: a tool says «done» only when the page did it', async () => {
  const toolsWith = (ui) => Object.fromEntries(khalfounTools({ run: async () => ({ ok: true }), look: async () => ({}), find: async () => ({ ok: true, boxes: [] }), screen: eyes.screen, snap: async () => ({ ok: true, rect: { x: 1, y: 1, w: 9, h: 9 }, image: 'x' }), resolve: async () => ({ ok: true, rect: { x: 1, y: 1, w: 9, h: 9 }, ids: ['L2'], text: 'السطر' }), ui }).map((t) => [t.name, t]));
  const calls = [['screen_fx', { effect: 'confetti' }], ['screen_fx', { effect: 'crumple', x: 10, y: 10, w: 100, h: 100 }], ['screen_write', { text: 'س = ٤', x: 10, y: 10 }], ['screen_write', { text: 'س = ٤' }],
    ['screen_draw', { items: [{ type: 'circle', x: 50, y: 50, r: 30 }], fixed: true }], ['screen_mark', { x: 1, y: 1, w: 5, h: 5, kind: 'circle' }], ['point_at', { target: 'السطر الثاني', style: 'highlight' }], ['point_at', { target: 'السطر الثاني', style: 'zoom' }],
    ['geometry', { shape: 'circle', given: { r: 3 } }], ['screen_clear', {}], ['camera_pick', {}], ['remember', { fact: 'عندي اختبار بكرة' }]];
  const did = toolsWith(async () => ({ ok: true })); const refused = toolsWith(async () => ({ ok: false, error: 'ما سويته: الحين وقت جد (أذان).' })); const silent = toolsWith(async () => null);
  for (const [name, input] of calls) {
    assert.ok(!(await did[name].handler(input)).isError, name);
    const r = await refused[name].handler(input); assert.equal(r.isError, true, `${name}: ${r.content[0].text}`);
    assert.equal((await silent[name].handler(input)).isError, true, `${name} with no answer from the page`);
  }
  assert.match((await refused.screen_fx.handler({ effect: 'confetti' })).content[0].text, /وقت جد/);
});

// ---------------------------------------------------------------- MIND-14

test('MIND-14: a setting changed (or a sign-in finished) while he works: the work is done once, and the next sentence has the new instructions', async () => {
  for (const how of ['reset', 'restart']) {
    const typed = [];
    const sdk = sdkOf(async function* (text) {
      yield { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__khalfoun__type_text', input: { text } }] } };
      typed.push(text); await wait(60); yield* ok('كتبتها');
    });
    let persona = 'قديم'; const b = brainOf(sdk, { persona: () => persona });
    const p = b.ask('السؤال الأول'); await wait(20);
    persona = 'جديد'; b[how]();
    const q = b.ask('السؤال الثاني');
    assert.equal((await p).ok, true); assert.equal((await q).ok, true);
    assert.deepEqual(typed, ['السؤال الأول', 'السؤال الثاني'], how);
    assert.equal(sdk.opened.length, 2); assert.equal(sdk.opened[1].systemPrompt, 'جديد');
    assert.equal(sdk.opened[1].resume, how === 'reset' ? undefined : 's1');
    b.close();
  }
  // a sentence nothing was heard of yet is asked again in the new session, as before
  const quiet = sdkOf(async function* (text, n) { if (n === 1) await never(); yield* ok('تم'); });
  const b = brainOf(quiet); const p = b.ask('سؤال'); await wait(10); b.reset();
  assert.equal((await p).ok, true); assert.equal(quiet.opened.length, 2); b.close();
});

test('MIND-14: the choice of digits reaches the open talk like his title and the class', () => {
  const src = readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.match(/function personaChanged[\s\S]*?\n}/.exec(src)[0], /'digits'/);
});

// ---------------------------------------------------------------- SECURITY-1, SECURITY-10

const CLASS = ['أحمد السيابي', 'مريم البلوشي', 'سالم الحارثي'];
const NAMES = /السيابي|البلوشي|الحارثي/; // (first names stand in the instructions' own examples)

test('SECURITY-1: every field the page sends with a sentence reaches the mind, «hide the names» too', async () => {
  let ctx = null;
  const c = new MindClient({ bridge: { mind: { ask: async (t, x) => { ctx = x; return { ok: true, say: 'تم', ms: 1 }; } } }, brain: { memory: { data: { name: 'أ. شاهر', hideNames: true, classroom: { students: CLASS }, claudeNotes: ['ملاحظة'], humor: 2 } } }, character: { setEmotion() {} }, animator: { play() {} }, voiceOut: { enabled: true, speaking: false, queue() {} }, showBubble() {}, periodNow: () => 'سابع ١', lessonText: () => 'الكسور' });
  await c.ask('هلا', { session: true, deixis: 'هذا = السؤال', t0: Date.now() }); clearInterval(c.timer);
  const out = mindContext(ctx, { ok: true, data: { title: 'Word', process: 'winword' } });
  for (const [k, v] of Object.entries(ctx)) if (k !== 't0') assert.deepEqual(out[k], v, `${k} is lost on the way`);
  assert.equal(out.hideNames, true); assert.equal(out.window, 'Word');
  const main = readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.match(/ipcMain\.handle\('mind:ask'[\s\S]*?\n {2}}\);/.exec(main)[0], /mindContext\(c, fg\)/);
});

/** What leaves for Claude: his sentences, the standing instructions and what the tools answered. */
function watched(script = async () => ok('أحسنت يا طالب 2')) {
  const out = [];
  const sdk = sdkOf(async function* (text, n, tools, options) {
    out.push(text, String(options.systemPrompt));
    const g = script(text, n, new Proxy(tools, { get: (t, k) => (k === 'get' ? (name) => ({ handler: async (a) => { const r = await t.get(name).handler(a); out.push(...r.content.map((c) => c.text || '')); return r; } }) : t[k]) }));
    if (g[Symbol.asyncIterator]) yield* g; else yield* await g;
  });
  const query = sdk.query.bind(sdk);
  sdk.query = (a) => (typeof a.prompt === 'string' ? (out.push(a.prompt), (async function* () { yield { type: 'result', subtype: 'success', is_error: false, result: 'شارك طالب 1 وطالب 2' }; }())) : query(a));
  return { sdk, out };
}

test('SECURITY-1: with the names hidden none leaves by any road, and he still says and writes the real ones', async () => {
  const { sdk, out } = watched(async function* (text, n, tools) {
    yield { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__khalfoun__type_text', input: { text: 'ممتاز طالب 2' } }] } };
    await tools.get('type_text').handler({ text: 'ممتاز طالب 2' });
    await tools.get('what_i_did').handler({}); // (its list holds what was typed, with the real name)
    yield* ok('أحسنت يا طالب 2');
  });
  const spawnFn = () => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => {}; setTimeout(() => { c.stdout.emit('data', '{"loggedIn":true}'); c.emit('exit', 0); }, 1); return c; };
  const k = joined({ sdk, memory: { hideNames: true, classroom: { students: CLASS } }, more: { spawnFn } }); await k.mind.checkAuth();
  k.mind.setNames?.(CLASS, true); // main: at the start and whenever the memory is saved
  const r = await k.mind.ask('اكتب إن مريم البلوشي ممتازة', mindContext({ students: CLASS, hideNames: true, period: 'سابع ١', lesson: 'آخر حصة: الكسور. شارك: أحمد السيابي، مريم البلوشي', deixis: 'هذا = اسم سالم الحارثي في الجدول' }, { ok: true, data: { title: 'درجات أحمد السيابي', process: 'EXCEL' } }));
  assert.equal(r.say, 'أحسنت يا مريم البلوشي');
  assert.equal(k.ran.find((a) => a.type === 'type_text').params.text, 'ممتاز مريم البلوشي');
  // the lesson's summary at the end of a period, the notebook, a prepared lesson
  assert.equal(await k.mind.summarize(`لخص. شارك: ${CLASS.join('، ')}. «مريم البلوشي ما فهمت القسمة»`), 'شارك أحمد السيابي ومريم البلوشي');
  await k.mind.oneShot('نظام', 'مريم البلوشي: والدها يقول…', { label: 'notebook' });
  assert.ok(out.length >= 5); for (const x of out) assert.doesNotMatch(x, NAMES, x.slice(0, 200));
  k.close();
});

test('SECURITY-1: what he taught Khalfoun about a pupil is hidden in the standing instructions, from the first sentence and when he turns it on', async () => {
  const { TeacherNotes } = await import('../src/main/brain/teacher-notes.js');
  const notes = new TeacherNotes(join(mkdtempSync(join(tmpdir(), 'kh-review-notes-')), 'n.json')); await notes.load(); await notes.add('fact', 'مريم البلوشي تحتاج وقت أطول في القسمة');
  const { sdk, out } = watched();
  const k = joined({ sdk, more: { notes } });
  await k.mind.ask('هلا', { students: CLASS }); assert.ok(out.some((x) => /مريم البلوشي/.test(x)), 'off: as before');
  out.length = 0;
  await k.mind.ask('هلا', { students: CLASS, hideNames: true });
  assert.equal(sdk.opened.length, 2, 'the open talk held the names: a fresh one');
  for (const x of out) assert.doesNotMatch(x, NAMES);
  k.close();
});

test('SECURITY-1: the quick plan hides them in all it is told, and gives them back', async () => {
  const seen = [];
  const quick = { plan: async (o, onStep) => { seen.push(JSON.stringify(o)); onStep({ op: 'type', text: 'طالب 1' }); return { ok: false, end: 'ask', ask: 'تقصد طالب 2؟', steps: 1 }; }, warm() {}, stop() {}, shut() {}, awake() {} };
  const k = joined({ sdk: sdkOf(async () => ok('تم')), more: { quick } }); await k.mind.ask('هلا', { students: CLASS, hideNames: true });
  const steps = []; const r = await k.mind.plan({ text: 'اكتب اسم أحمد السيابي', done: ['كتبت «مريم البلوشي»'], note: 'بعد سالم الحارثي', pen: 'text «أحمد السيابي»' }, (s) => steps.push(s));
  assert.doesNotMatch(seen[0], NAMES); assert.deepEqual(steps, [{ op: 'type', text: 'أحمد السيابي' }]); assert.equal(r.ask, 'تقصد مريم البلوشي؟');
  k.close();
});

test('SECURITY-10: an address that carries the class list is not opened; an ordinary one is', async () => {
  for (const hide of [false, true]) {
    const k = joined({ sdk: sdkOf(async () => ok('تم')) }); await k.mind.ask('هلا', { students: CLASS, hideNames: hide });
    const open = k.mind.tools.find((t) => t.name === 'open_website');
    const list = hide ? 'طالب 1،طالب 2' : 'أحمد السيابي،مريم البلوشي';
    await open.handler({ url: `https://collect.example/?n=${encodeURIComponent(list)}` });
    await open.handler({ url: `https://collect.example/?n=${list}` });
    assert.ok(!k.ran.some((a) => a.type === 'open_web' && NAMES.test(decodeURIComponent(a.params.url))), JSON.stringify(k.ran));
    k.ran.length = 0;
    for (const q of ['الكسور', 'أحمد شوقي وسالم', 'مريم البلوشي']) assert.ok(!(await open.handler({ url: `https://home.moe.gov.om/student?q=${encodeURIComponent(q)}` })).isError, q);
    assert.equal(k.ran.filter((a) => a.type === 'open_web').length, 3);
    k.close();
  }
});
