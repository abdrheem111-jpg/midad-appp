// 5.3 «أمر واحد في وقته»: commands no longer pile on top of each other. One job at a time with a
// turn id (core/turn-gate.js), stop words that stop everything at once, the same words twice done
// once, a stopped turn's late words / tool steps / results thrown away (renderer/mind-ui.js,
// main/brain/claude-brain.js, main/brain/index.js), and a stress run that fires hundreds of
// mixed commands at the real pieces with a slow, failing fake Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TurnGate, GATE, commandKind, keyOf } from '../src/core/turn-gate.js';
import { ClaudeBrain } from '../src/main/brain/claude-brain.js';
import { createClaudeMind } from '../src/main/brain/index.js';
import { MindClient } from '../src/renderer/mind-ui.js';
import { TurnTaking } from '../src/renderer/turn-ui.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms, what) => Promise.race([p, sleep(ms).then(() => { throw new Error(`${what}: not settled in ${ms} ms`); })]);

// ------------------------------------------------------------------ a fake Claude Agent SDK

/** A message that answers with a delta, the text and a success result. */
const said = (t) => [
  { type: 'stream_event', event: { type: 'message_start' } },
  { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } },
  { type: 'assistant', message: { content: [{ type: 'text', text: t }] } },
  { type: 'result', subtype: 'success', is_error: false, result: t },
];

/**
 * A fake SDK whose turns are async generators: `script(text, ctx)` yields the messages of one turn;
 * ctx.interrupted() tells it the turn was interrupted; ctx.tools are the MCP tools Khalfoun gave.
 */
function scriptedSdk(script) {
  const sdk = {
    sent: [],
    interrupts: 0,
    tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
    createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
    query({ prompt, options }) {
      const it = prompt[Symbol.asyncIterator]();
      let interrupted = false;
      const tools = new Map((options.mcpServers?.khalfoun?.tools || []).map((t) => [t.name, t]));
      async function* run() {
        yield { type: 'system', subtype: 'init', session_id: 'sess-530' };
        for (;;) {
          const { value, done } = await it.next();
          if (done) return;
          interrupted = false;
          const text = typeof value.message.content === 'string' ? value.message.content : value.message.content.at(-1).text;
          sdk.sent.push(text);
          yield* script(text, { interrupted: () => interrupted, tools });
        }
      }
      const gen = run();
      gen.interrupt = async () => { interrupted = true; sdk.interrupts += 1; };
      gen.close = () => {};
      return gen;
    },
  };
  return sdk;
}

const brainOn = (sdk, extra = {}) => new ClaudeBrain({
  sdk, makeServer: () => ({ fake: true }), toolNames: ['feel'], persona: () => 'أنت خلفون', cwd: '/tmp', env: { PATH: '/bin' }, ...extra,
});

/** A promise and the function that resolves it. */
function latch() { let open; const p = new Promise((r) => { open = r; }); return { p, open }; }

// ------------------------------------------------------------------ the rule (core/turn-gate.js)

test('5.3: what a sentence is to the gate: stop words, corrections, commands', () => {
  for (const t of ['وقف', 'خلاص', 'بس', 'اسكت', 'خلاص يا خلفون', 'كفاية', 'الغِ', 'كنسل', 'خلاص وقف']) assert.equal(commandKind(t), 'stop', t);
  for (const t of ['لا، افتح الإكسل', 'مو هذا، الثاني', 'قصدي الصف العاشر']) assert.equal(commandKind(t), 'correction', t);
  for (const t of ['افتح الوورد', 'وقف المؤقت', 'لا', 'لا لا', 'بس افتح الوورد', 'خلاص الروتين']) assert.notEqual(commandKind(t), 'stop', t);
  assert.equal(commandKind('  '), 'empty');
  assert.equal(keyOf('يا خلفون، افتح الوورد!'), keyOf('افتح الوورد'), 'his name and the punctuation do not make it another command');
});

/** A fake clock and timers for the gate. */
function fakeTime() {
  let now = 0;
  const timers = new Map();
  let seq = 0;
  return {
    now: () => now,
    setTimer: (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimer: (id) => { timers.delete(id); },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.fn(); }
    },
    pending: () => timers.size,
  };
}

test('5.3: one job at a time; the next one waits its turn and starts when the first ends', async () => {
  const clock = fakeTime();
  const gate = new TurnGate(clock);
  const order = [];
  const a = latch();
  const r1 = gate.begin('افتح الوورد', (id) => { order.push(`start ${id}`); return a.p; });
  const r2 = gate.begin('اكتب العنوان', (id) => { order.push(`start ${id}`); });
  assert.deepEqual([r1.act, r2.act], ['run', 'queue']);
  assert.equal(gate.active.id, r1.id);
  assert.deepEqual(order, [`start ${r1.id}`], 'the second does not start while the first works');
  a.open();
  await sleep(0);
  assert.deepEqual(order, [`start ${r1.id}`, `start ${r2.id}`]);
  await sleep(0);
  assert.equal(gate.busy, false);
  assert.equal(clock.pending(), 0, 'no watchdog left behind');
});

test('5.3: a stop word stops the job being done and every waiting one, in the same tick', () => {
  const stopped = [];
  const gate = new TurnGate({ ...fakeTime(), onCancel: (job, why) => stopped.push([job.id, why]) });
  const ran = [];
  const j1 = gate.begin('جهز مسابقة', () => new Promise(() => {}));
  gate.begin('افتح الوورد', () => ran.push('word'));
  gate.begin('اختار طالب', () => ran.push('pick'));
  const g = gate.heard('خلاص يا خلفون');
  assert.equal(g.act, 'stop');
  assert.equal(g.cancelled.length, 3);
  assert.equal(gate.busy, false, 'nothing runs or waits right after the stop');
  assert.deepEqual(stopped, [[j1.id, 'stop words']]);
  assert.deepEqual(ran, [], 'the waiting jobs never run');
  assert.equal(gate.live(j1.id), false);
});

test('5.3: a correction replaces the job being done; the waiting ones keep their place', async () => {
  const stopped = [];
  const gate = new TurnGate({ ...fakeTime(), onCancel: (job) => stopped.push(job.id) });
  const ran = [];
  const j1 = gate.begin('افتح الوورد', () => new Promise(() => {}));
  const j2 = gate.begin('اختار طالب', () => { ran.push('pick'); });
  const j3 = gate.begin('لا افتح الاكسل', (id) => { ran.push(`excel ${id}`); return sleep(1); }, { supersede: true });
  assert.equal(j3.act, 'replace');
  assert.deepEqual(stopped, [j1.id]);
  assert.deepEqual(ran, [`excel ${j3.id}`], 'the correction runs now');
  await sleep(5);
  assert.deepEqual(ran, [`excel ${j3.id}`, 'pick'], 'then the one that was waiting');
  assert.equal(gate.live(j2.id), false);
});

test('5.3: the same words twice are done once; stepping words and typed repeats are not dropped', () => {
  const clock = fakeTime();
  const gate = new TurnGate(clock);
  assert.equal(gate.heard('افتح الوورد').act, 'go');
  assert.equal(gate.heard('يا خلفون افتح الوورد').act, 'drop', 'two microphones / a repeated wake');
  clock.advance(GATE.dupMs + 1);
  assert.equal(gate.heard('افتح الوورد').act, 'go', 'later on, it is a new command');
  // still being done: repeating it (Khalfoun looked slow) does not do it again
  gate.begin('افتح الاكسل', () => new Promise(() => {}), { key: keyOf('افتح الاكسل') });
  clock.advance(GATE.dupMs * 4);
  assert.deepEqual(gate.heard('افتح الاكسل'), { act: 'drop', kind: 'command', key: 'افتح الاكسل', why: 'duplicate' });
  assert.equal(gate.heard('كمل').act, 'go');
  assert.equal(gate.heard('كمل').act, 'go', '«كمل» twice is two steps');
  assert.equal(gate.heard('اكتب س').act, 'go');
  assert.equal(gate.heard('اكتب س', { repeat: true }).act, 'go', 'typed twice on purpose');
  assert.equal(gate.heard('اكتب ص').act, 'go');
  assert.equal(gate.heard('اكتب ص', { internal: true }).act, 'go', 'the page passing its own sentence on is never a duplicate');
});

test('5.3: too many waiting: the oldest waiting one is dropped, the newest words win', () => {
  const gate = new TurnGate({ ...fakeTime(), maxQueue: 2 });
  gate.begin('a', () => new Promise(() => {}));
  const b = gate.begin('b', () => {});
  gate.begin('c', () => {});
  const d = gate.begin('d', () => {});
  assert.equal(d.dropped, b.id);
  assert.deepEqual(gate.queue.map((q) => q.label), ['c', 'd']);
});

test('5.3: a job that never ends is let go (stopped) and the next one runs; a throwing job ends too', async () => {
  const clock = fakeTime();
  const stopped = [];
  const gate = new TurnGate({ ...clock, maxTurnMs: 1000, onCancel: (j, why) => stopped.push(why) });
  const ran = [];
  gate.begin('stuck', () => new Promise(() => {}));
  gate.begin('next', () => { ran.push('next'); });
  clock.advance(999);
  assert.deepEqual(ran, []);
  clock.advance(1);
  assert.deepEqual(stopped, ['took too long']);
  assert.deepEqual(ran, ['next']);
  await sleep(0);
  gate.begin('throws', () => { throw new Error('boom'); });
  gate.begin('rejects', () => Promise.reject(new Error('boom')));
  gate.begin('after', () => { ran.push('after'); });
  await sleep(1);
  assert.deepEqual(ran, ['next', 'after']);
  assert.equal(gate.busy, false);
});

test('5.3: callbacks a stopped job left behind do nothing (the next parts of a plan, a queued reply)', () => {
  const gate = new TurnGate(fakeTime());
  const done = [];
  gate.begin('plan', () => new Promise(() => {}));
  const part2 = gate.guard(() => done.push('part 2'));
  const id = gate.active.id;
  assert.equal(gate.end(id + 99), false, 'a stale end changes nothing');
  gate.cancel('stop');
  part2();
  assert.deepEqual(done, []);
  gate.guard(() => done.push('new'))();
  assert.deepEqual(done, ['new']);
});

// ------------------------------------------------------------------ the held sentence (renderer/turn-ui.js)

test('5.3: «افتح…» held for the rest, then «خلاص»: the stop is not joined to it («افتح خلاص»)', () => {
  const tt = new TurnTaking({ wake: {}, voiceOut: { speaking: false } });
  const ran = [];
  assert.equal(tt.hold('افتح', (t) => ran.push(t)), true);
  assert.equal(tt.merge('خلاص'), 'خلاص');
  assert.equal(tt.held, null, 'the held start is dropped');
  assert.deepEqual(ran, []);
  // the ordinary case still joins
  tt.hold('افتح', (t) => ran.push(t));
  assert.equal(tt.merge('الوورد'), 'افتح الوورد');
});

// ------------------------------------------------------------------ Claude's session (main/brain/claude-brain.js)

test('5.3: «وقف» drops the sentences waiting behind the one being done (they are never sent to Claude)', async () => {
  const release = latch();
  const sdk = scriptedSdk(async function* (text) {
    if (text === 'الأولى') await release.p;
    yield* said(`تم ${text}`);
  });
  const b = brainOn(sdk);
  const p1 = b.ask('الأولى');
  const p2 = b.ask('الثانية');
  await sleep(5);
  b.stop();
  assert.equal(b.busy, false, 'not busy right after the stop');
  assert.deepEqual(await within(p1, 500, 'first'), { ok: false, error: 'stopped' });
  assert.deepEqual(await within(p2, 500, 'second'), { ok: false, error: 'stopped' });
  release.open();
  await sleep(10);
  assert.deepEqual(sdk.sent, ['الأولى'], 'the waiting sentence never reached Claude');
  b.close();
});

test('5.3: the stopped turn\'s late words and result never become the next sentence\'s', async () => {
  const release = latch();
  const events = [];
  const sdk = scriptedSdk(async function* (text) {
    if (text === 'الأولى') {
      yield { type: 'stream_event', event: { type: 'message_start' } };
      await release.p; // Claude still writing when «وقف» comes
      yield* said('جواب الأولى');
      return;
    }
    yield* said(`جواب ${text}`);
  });
  const b = brainOn(sdk, { onEvent: (e) => events.push(e) });
  const p1 = b.ask('الأولى', { tag: 1 });
  await sleep(5);
  b.stop();
  const p2 = b.ask('الثانية', { tag: 2 });
  release.open();
  assert.equal((await p1).error, 'stopped');
  const r2 = await within(p2, 1000, 'second');
  assert.equal(r2.text, 'جواب الثانية', 'the second sentence gets its own answer');
  assert.ok(!events.some((e) => /الأولى/.test(e.text || '')), 'nothing of the stopped turn reaches the page');
  assert.ok(events.filter((e) => e.type === 'delta').every((e) => e.turn === 2), 'every event carries its turn');
  b.close();
});

test('5.3: when Claude\'s program says nothing after the stop, the next sentence still goes (after a short wait)', async () => {
  const sdk = scriptedSdk(async function* (text) {
    if (text === 'الأولى') { await new Promise(() => {}); }
    yield* said(`جواب ${text}`);
  });
  const b = brainOn(sdk, { drainMs: 30 });
  b.ask('الأولى');
  await sleep(5);
  b.stop();
  // (the fake's first turn never ends: a new session is the only way on in real life too, so here
  // the second sentence just has to be pushed after the wait, not hang behind the drain)
  const p2 = b.ask('الثانية');
  await sleep(60);
  assert.equal(b.draining, false);
  assert.ok(b.current, 'the second sentence went to Claude');
  b.close();
  assert.equal((await p2).ok, false);
});

// ------------------------------------------------------------------ the mind on the PC (main/brain/index.js)

function mindOn(sdk, extra = {}) {
  const runs = [];
  const mind = createClaudeMind({
    userData: join(tmpdir(), `kh530-${Math.random().toString(36).slice(2)}`), exePath: '/tmp/claude.exe', platform: 'linux', sdk,
    eyes: { look: extra.look || (async () => ({ ok: false })), find: async () => ({ ok: true, boxes: [] }), changed() {}, screen: null },
    run: async (a) => { runs.push(a); return extra.run ? extra.run(a) : { ok: true, data: {} }; },
    hideWhile: (fn) => fn(), send: extra.send || (() => {}), log() {}, getSettings: () => ({ mind: 'claude', level: 3 }),
  });
  return { mind, runs };
}

test('5.3: «وقف» while the screen is being read: the sentence is not sent to Claude afterwards', async () => {
  const look = latch();
  const sdk = scriptedSdk(async function* (text) { yield* said(`تم ${text}`); });
  const { mind } = mindOn(sdk, { look: () => look.p });
  const p = mind.ask('حل المسألة اللي على الشاشة', {});
  await sleep(5);
  mind.stop();
  look.open({ ok: false });
  const r = await within(p, 1000, 'ask');
  assert.equal(r.error, 'stopped');
  assert.deepEqual(sdk.sent, [], 'Claude never heard it');
  mind.close();
});

test('5.3: a step Claude takes after «وقف» is refused (the PC is not touched)', async () => {
  const go = latch();
  let refused = null;
  const sdk = scriptedSdk(async function* (text, ctx) {
    if (text.endsWith('هلا')) { yield* said('هلا والله'); return; }
    yield { type: 'stream_event', event: { type: 'message_start' } };
    await go.p; // Claude decided to type, but the teacher said «وقف» first
    refused = await ctx.tools.get('type_text').handler({ text: 'كلام' });
    yield { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'interrupted' };
  });
  const { mind, runs } = mindOn(sdk);
  const p = mind.ask('اكتب كلام', {});
  await sleep(5);
  mind.stop();
  go.open();
  assert.equal((await p).error, 'stopped');
  await sleep(10);
  assert.deepEqual(runs, [], 'nothing typed');
  assert.equal(refused?.isError, true);
  // the next sentence works again
  const next = await within(mind.ask('هلا', {}), 1000, 'next');
  assert.equal(next.ok, true);
  mind.close();
});

test('5.3: a sentence the mind already acted on comes back marked «acted» (the classic engine must not redo it)', async () => {
  const sdk = scriptedSdk(async function* (text, ctx) {
    yield { type: 'stream_event', event: { type: 'message_start' } };
    await ctx.tools.get('type_text').handler({ text: 'العنوان' });
    yield { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'boom' };
  });
  const { mind, runs } = mindOn(sdk);
  const r = await mind.ask('اكتب العنوان', {});
  assert.equal(r.ok, false);
  assert.equal(r.acted, true);
  assert.equal(runs.length, 1);
  mind.close();
});

// ------------------------------------------------------------------ the page side (renderer/mind-ui.js)

function client({ voice = true } = {}) {
  const log = { queued: [], asks: [], stops: 0, bubbles: [] };
  const pending = [];
  const voiceOut = {
    enabled: voice, speaking: false, stopped: 0,
    queue(t) { log.queued.push(t); return true; }, speak(t) { log.queued.push(t); return true; },
    filler() { return false; }, beginTurn() {}, endTurn() {}, stop() { this.stopped += 1; },
  };
  const c = new MindClient({
    bridge: { mind: { ask: (text, ctx) => { log.asks.push([text, ctx.turn]); return new Promise((r) => pending.push(r)); }, stop() { log.stops += 1; } } },
    brain: { memory: { data: {} } }, ink: {}, animator: { play() {} }, character: { setEmotion() {} },
    voiceOut, showBubble: (t) => log.bubbles.push(t), localHear: () => null, note() {},
  });
  clearInterval(c.timer);
  return { c, log, voiceOut, answer: (res) => pending.shift()(res), pending };
}

test('5.3: two sentences at once: the second waits; the first answer is said once, the second\'s words are said', async () => {
  const { c, log, answer, pending } = client();
  const a1 = c.ask('اشرح الكسور', { via: 'voice' });
  c.onEvent({ type: 'delta', text: 'الكسر جزء من الكل. ', turn: 1 });
  const a2 = c.ask('واكتبها على السبورة', { via: 'voice' });
  await sleep(0);
  assert.equal(log.asks.length, 1, 'the second is not sent while the first is answered');
  answer({ ok: true, say: 'الكسر جزء من الكل.', ms: 100 });
  assert.equal(await a1, true);
  await sleep(0);
  assert.equal(log.asks.length, 2);
  assert.equal(pending.length, 1);
  c.onEvent({ type: 'delta', text: 'كتبتها على السبورة. ', turn: log.asks[1][1] });
  c.speakNext(true);
  answer({ ok: true, say: 'كتبتها على السبورة.', ms: 100 });
  assert.equal(await a2, true);
  c.speakNext(true);
  const all = log.queued.join('\n');
  assert.equal(all.split('الكسر جزء من الكل').length - 1, 1, `said once: ${all}`);
  assert.match(all, /كتبتها على السبورة/);
});

test('5.3: after «وقف» nothing of the stopped turn is said, even its late words and its late answer', async () => {
  const { c, log, voiceOut, answer } = client();
  const a1 = c.ask('جهز مسابقة', { via: 'voice' });
  c.onEvent({ type: 'delta', text: 'أبدأ بالسؤال الأول. ' });
  assert.equal(await c.ask('وقف'), true);
  assert.equal(c.busy, false, 'free at once');
  assert.equal(log.stops, 1);
  assert.ok(voiceOut.stopped >= 1);
  assert.equal(await within(a1, 100, 'the stopped ask'), true, 'the stopped sentence ends at once');
  const before = log.queued.length;
  c.onEvent({ type: 'delta', text: 'والسؤال الثاني عن الكسور. ' }); // still on its way from main
  c.onEvent({ type: 'text', text: 'والسؤال الثاني عن الكسور.' });
  answer({ ok: true, say: 'والسؤال الثاني عن الكسور.', ms: 100 }); // main's late answer
  await sleep(0);
  c.speakNext(true);
  const after = log.queued.slice(before).join('\n');
  assert.doesNotMatch(after, /الكسور/, after);
  assert.match(log.queued.join('\n'), /وقفت/, 'he says he stopped');
});

test('5.3: words tagged with another turn are dropped', () => {
  const { c, log } = client();
  c.ask('سؤال', { via: 'voice' });
  const turn = log.asks[0][1];
  c.onEvent({ type: 'delta', text: 'كلام قديم. ', turn: turn - 1 });
  c.onEvent({ type: 'tool', name: 'type_text', input: {}, turn: turn + 5 });
  c.speakNext(true);
  assert.deepEqual(log.queued, []);
  c.onEvent({ type: 'delta', text: 'كلام جديد. ', turn });
  c.speakNext(true);
  assert.match(log.queued.join(' '), /كلام جديد/);
});

test('5.3: «خلاص» while he works stops him (not a new question to Claude)', async () => {
  const { c, log } = client();
  c.ask('جهز درس', { via: 'voice' });
  assert.equal(await c.ask('خلاص'), true);
  assert.equal(log.stops, 1);
  assert.equal(log.asks.length, 1);
});

test('5.3: the mind already acted, then failed: the classic engine is not asked to do it again', async () => {
  const { c, answer } = client();
  const a = c.ask('افتح الوورد واكتب العنوان', { via: 'voice' });
  answer({ ok: false, error: 'timeout', acted: true });
  assert.equal(await a, true);
});

test('5.3: a new order instead of answering his yes/no question lets the question go (nothing waits 58 s)', async () => {
  const { c, log } = client();
  const replies = [];
  c.ask_(7, 'أسكر الوورد؟', (r) => replies.push(r));
  c.ask('افتح الاكسل', { via: 'voice' });
  assert.deepEqual(replies, [{ answer: 'none' }]);
  assert.equal(c.question, null);
  assert.equal(log.asks.length, 1);
});

test('5.3: the page uses the gate for every route (source check)', () => {
  const page = readFileSync(new URL('../src/renderer/overlay.js', import.meta.url), 'utf8');
  assert.match(page, /const g = gate\.heard\(t, /);
  assert.match(page, /gate\.begin\(`mind «/);
  assert.match(page, /return gate\.begin\(`action \$\{action\.type\}`/);
  assert.match(page, /setTimeout\(gate\.guard\(\(\) => \{ const r = brain\.hear\(part\)/, 'a plan\'s next parts die with «وقف»');
  assert.match(page, /commandKind\(said\) === 'stop'\) \{ hear\(said/, '«خلاص» in a session stops the work first');
  assert.match(page, /case 'stop': gate\.cancel\('phone stop'\)/);
  assert.ok(page.indexOf("const g = gate.heard(t, ") > page.indexOf('if (brain.dictation && !opts.routineStep)'), 'dictation keeps its own «خلاص»');
});

// ------------------------------------------------------------------ the stress run

/** A small seeded random (mulberry32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('5.3 stress: hundreds of mixed commands fired fast at the real pieces keep every promise', async () => {
  const rnd = seeded(530);
  const pick = (n) => Math.floor(rnd() * n);
  let clockN = 0; // the order things happen in
  const tick = () => ++clockN;
  const unhandled = [];
  const onUnhandled = (e) => unhandled.push(e);
  process.on('unhandledRejection', onUnhandled);

  const cancelledAt = new Map(); // marker → when its job was stopped
  const executed = new Map(); // marker → how many times its action ran
  const late = []; // problems found
  const markerOf = (s) => Number((String(s).match(/#(\d+)/) || [])[1]) || 0;

  // the fake Claude: slow, sometimes failing, sometimes acting first; it ends an interrupted turn (late)
  const sdk = scriptedSdk(async function* (text, ctx) {
    const m = markerOf(text);
    yield { type: 'stream_event', event: { type: 'message_start' } };
    await sleep(pick(4));
    if (ctx.interrupted()) { yield { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'interrupted' }; return; }
    yield { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: `أبشر #${m}. ` } } };
    if (rnd() < 0.6) await ctx.tools.get('type_text').handler({ text: `#${m}` });
    await sleep(pick(5));
    if (ctx.interrupted()) { await sleep(pick(3)); yield { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'interrupted' }; return; }
    if (rnd() < 0.15) { yield { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'boom' }; return; }
    yield* said(`تم #${m}.`);
  });

  let client = null;
  let bridgeInFlight = 0;
  const asking = new Set();
  const { mind } = mindOn(sdk, {
    send: (ch, e) => { if (ch === 'mind:event') client?.onEvent(e); },
    run: async (a) => {
      const m = markerOf(a.params?.text);
      const t = tick();
      if (cancelledAt.has(m) && cancelledAt.get(m) < t) late.push(`action of stopped #${m}`);
      executed.set(m, (executed.get(m) || 0) + 1);
      await sleep(pick(3));
      if (rnd() < 0.1) throw new Error('the hands failed');
      return rnd() < 0.1 ? { ok: false, error: 'failed' } : { ok: true, data: {} };
    },
  });

  // his voice: who is speaking now (cut on every stop)
  const voiceOut = {
    enabled: true, speaking: false, stops: 0,
    queue(t) {
      const m = markerOf(t);
      if (m && cancelledAt.has(m)) late.push(`words of stopped #${m}`);
      return true;
    },
    speak(t) { return this.queue(t); }, filler() { return false; }, beginTurn() {}, endTurn() {},
    stop() { this.stops += 1; },
  };
  client = new MindClient({
    bridge: { mind: {
      // never two live questions: any other question still on its way to the mind was stopped
      ask: async (text, ctx) => {
        const mine = { gen: client.cancelGen };
        for (const other of asking) if (other.gen === client.cancelGen) late.push('two live questions to the mind at once');
        asking.add(mine);
        bridgeInFlight += 1;
        try { return await mind.ask(text, ctx); } finally { bridgeInFlight -= 1; asking.delete(mine); }
      },
      stop: () => mind.stop(),
      reply() {},
    } },
    brain: { memory: { data: {} } }, ink: {}, animator: { play() {} }, character: { setEmotion() {} },
    voiceOut, showBubble() {}, localHear: () => null, note() {},
  });
  clearInterval(client.timer);

  // the page: the same wiring as overlay.js (gate → mind or a local action; the classic fallback)
  const jobOf = new Map(); // gate job id → marker
  let maxActive = 0;
  const gate = new TurnGate({
    dupMs: 1000, // every command has its own number: only the doubles below share one
    onStart: () => { maxActive = Math.max(maxActive, gate.active ? 1 : 0); },
    onCancel: (job) => {
      const t = tick();
      const m = jobOf.get(job.id);
      if (m) cancelledAt.set(m, t);
      if (client.cancel) client.cancel(); else client.stopNow(); // (stopNow: how 5.2 stopped)
    },
  });
  const origCancel = gate.cancel.bind(gate);
  gate.cancel = (why) => {
    for (const q of gate.queue) { const m = jobOf.get(q.id); if (m) cancelledAt.set(m, tick()); }
    return origCancel(why);
  };
  const localAction = (m) => {
    const r = gate.begin(`local #${m}`, async (id) => {
      await sleep(pick(3));
      if (!gate.live(id)) return;
      const t = tick();
      if (cancelledAt.has(m) && cancelledAt.get(m) < t) late.push(`local action of stopped #${m}`);
      executed.set(m, (executed.get(m) || 0) + 1);
    });
    jobOf.set(r.id, m);
  };
  let stopsChecked = 0;
  const hear = (text, m, kind) => {
    const g = gate.heard(text);
    if (g.act === 'drop') return;
    if (g.act === 'stop') {
      // the promise: in the same tick nothing runs, nothing waits, the mind is free
      if (gate.busy) late.push('a job still ran after a stop');
      if (client.busy) late.push('the mind was still busy after a stop');
      stopsChecked += 1;
      return;
    }
    if (kind === 'local') { localAction(m); return; }
    const r = gate.begin(`mind #${m}`, (id) => client.ask(text, { via: 'voice' }).then((took) => {
      if (!took && gate.live(id)) localAction(m); // the classic engine takes it (once)
    }), { key: g.key, supersede: g.kind === 'correction' });
    jobOf.set(r.id, m);
  };

  const N = 400;
  for (let i = 1; i <= N; i += 1) {
    const roll = rnd();
    if (roll < 0.1) hear(['وقف', 'خلاص', 'بس', 'اسكت'][pick(4)], 0, 'stop');
    else {
      const kind = roll < 0.45 ? 'local' : 'mind';
      const text = roll > 0.95 ? `لا، اكتب الجواب #${i}` : `اكتب السؤال #${i}`;
      hear(text, i, kind);
      if (rnd() < 0.2) { await sleep(pick(3)); hear(`يا خلفون ${text}`, i, kind); } // a second microphone, the same words
    }
    if (rnd() < 0.7) await sleep(pick(4));
  }
  // let everything finish
  for (let w = 0; w < 400 && (gate.busy || client.busy || bridgeInFlight); w += 1) await sleep(10);
  await sleep(50);
  process.off('unhandledRejection', onUnhandled);

  assert.ok(stopsChecked > 10, 'stops were tried');
  assert.equal(maxActive, 1);
  for (const [m, n] of executed) if (n > 1) late.push(`#${m} done ${n} times`);
  assert.deepEqual(late, [], 'nothing of a stopped job happened after the stop, nothing was done twice');
  assert.ok(executed.size > 50, `actions ran (${executed.size})`);
  assert.deepEqual(unhandled, []);
  // nothing grows
  assert.deepEqual(gate.size().queue, 0);
  assert.equal(gate.active, null);
  assert.ok(gate.size().recent <= GATE.recentMax);
  assert.equal(client.busy, false);
  assert.equal(client.inFlight, null);
  assert.equal(client.cancelWaiters.size, 0);
  assert.equal(client.speech.length <= 2, true);
  mind.close();
});
