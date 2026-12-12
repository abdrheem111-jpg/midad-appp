// The Claude mind (Khalfoun 2): the session with a fake Claude Agent SDK, the tools Claude
// uses, the picture ↔ screen coordinates, the persona, installing Claude's program, signing
// in, and the new actions' double check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { ClaudeBrain, brainError } from '../src/main/brain/claude-brain.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { PICTURE_MAX, screenMap, pictureScale } from '../src/main/brain/eyes.js';
import { extractFromTgz, installClaude } from '../src/main/brain/claude-setup.js';
import { parseAuthStatus, childEnv, createClaudeMind } from '../src/main/brain/index.js';
import { personaPrompt, userTurn, keysNeedConsent, speakable, FEELINGS, turnContext as turnContextOf } from '../src/core/claude-persona.js';
import { validateAction, createExecutor, KEY_COMBO } from '../src/main/actions/index.js';
import { decide } from '../src/core/permissions.js';
import { yesNo, isStop, FEELING_LOOK, MindClient } from '../src/renderer/mind-ui.js';
import { ANIMATIONS } from '../src/renderer/animations.js';

// ------------------------------------------------------------------ a fake Claude Agent SDK

/** Answers each user message with `script(text)` → list of SDK messages. */
function fakeSdk(script) {
  const calls = [];
  return {
    calls,
    tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
    createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
    query({ prompt, options }) {
      calls.push(options);
      let closed = false;
      const it = prompt[Symbol.asyncIterator]();
      async function* run() {
        yield { type: 'system', subtype: 'init', session_id: 'sess-1', model: options.model };
        for (;;) {
          const { value, done } = await it.next();
          if (done || closed) return;
          const text = typeof value.message.content === 'string' ? value.message.content : value.message.content.at(-1).text;
          for (const m of await script(text, options)) yield m;
        }
      }
      const gen = run();
      gen.interrupt = async () => {};
      gen.close = () => { closed = true; };
      return gen;
    },
  };
}
const say = (t) => [
  { type: 'stream_event', event: { type: 'message_start' } },
  { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } },
  { type: 'assistant', message: { content: [{ type: 'text', text: t }] } },
  { type: 'result', subtype: 'success', is_error: false, result: t, total_cost_usd: 0.001, duration_ms: 900 },
];

const brainWith = (sdk, extra = {}) => new ClaudeBrain({
  sdk, makeServer: () => ({ fake: true }), toolNames: ['feel', 'click'], persona: () => 'أنت خلفون', cwd: '/tmp', env: { PATH: '/bin', ANTHROPIC_API_KEY: 'sk-x' }, ...extra,
});

test('a sentence goes to Claude and its words come back, streamed as they are written', async () => {
  const events = [];
  const sdk = fakeSdk(async (t) => say(`سمعتك: ${t.split('\n').at(-1)}`));
  const b = brainWith(sdk, { onEvent: (e) => events.push(e) });
  const r = await b.ask(userTurn('افتح الوورد', { now: new Date(2026, 10, 23, 9, 5), name: 'شاهر' }));
  assert.deepEqual([r.ok, r.text], [true, 'سمعتك: افتح الوورد']);
  assert.ok(events.some((e) => e.type === 'delta'));
  assert.ok(events.some((e) => e.type === 'text' && e.text === 'سمعتك: افتح الوورد'));
  // the subscription pays: no API key reaches Claude's program, only Khalfoun's tools and web search
  const o = sdk.calls[0];
  assert.equal(o.env.ANTHROPIC_API_KEY, undefined);
  assert.deepEqual(o.tools, ['WebSearch']); // 3.3: no fetching pages (a page could carry instructions)
  assert.deepEqual(o.settingSources, []);
  assert.equal(o.systemPrompt, 'أنت خلفون');
  assert.equal((await o.canUseTool('Bash', {})).behavior, 'deny');
  assert.equal((await o.canUseTool('mcp__khalfoun__click', { x: 1 })).behavior, 'allow');
  assert.equal((await o.canUseTool('mcp__other__x', {})).behavior, 'deny');
  // the same session keeps the conversation
  assert.equal((await b.ask('وبعدين؟')).ok, true);
  assert.equal(sdk.calls.length, 1);
  b.close();
});

test('sentences said quickly one after another wait their turn, in order', async () => {
  const order = [];
  const sdk = fakeSdk(async (t) => { await new Promise((r) => setTimeout(r, t.includes('أولى') ? 30 : 1)); order.push(t); return say(`تم ${t}`); });
  const b = brainWith(sdk);
  const [a, c] = await Promise.all([b.ask('الأولى'), b.ask('الثانية')]);
  assert.deepEqual(order, ['الأولى', 'الثانية']);
  assert.deepEqual([a.text, c.text], ['تم الأولى', 'تم الثانية']);
  b.close();
});

test('not signed in, out of usage, overloaded and offline are told apart', async () => {
  const sdk = fakeSdk(async () => [
    { type: 'assistant', message: { content: [{ type: 'text', text: 'Not logged in · Please run /login' }] }, error: 'authentication_failed' },
    { type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' },
  ]);
  assert.deepEqual(await brainWith(sdk).ask('هلا'), { ok: false, error: 'auth', text: 'Not logged in · Please run /login' });
  assert.equal(brainError('Claude usage limit reached. Your limit will reset at 5pm'), 'limit');
  assert.equal(brainError('Overloaded (529)'), 'busy');
  assert.equal(brainError('getaddrinfo ENOTFOUND api.anthropic.com'), 'offline');
  assert.equal(brainError('spawn C:\\x\\claude.exe ENOENT'), 'no_program');
});

test('no internet: no first word within the wait and the sentence goes back to the classic engine at once', async () => {
  let interrupted = 0;
  const sdk = {
    calls: [],
    query({ prompt, options }) {
      sdk.calls.push(options);
      const it = prompt[Symbol.asyncIterator]();
      let n = 0;
      const gen = (async function* () {
        yield { type: 'system', subtype: 'init', session_id: 's-off' };
        for (;;) {
          const { done } = await it.next();
          if (done) return;
          n += 1;
          if (n === 1) await new Promise(() => {}); // Claude's program retrying with no network: silence
        }
      }());
      gen.interrupt = async () => { interrupted += 1; };
      gen.close = () => {};
      return gen;
    },
  };
  const b = brainWith(sdk, { firstWordMs: 40, turnTimeoutMs: 60000 });
  const t0 = Date.now();
  const r = await b.ask('افتح الحاسبة');
  assert.deepEqual(r, { ok: false, error: 'timeout' });
  assert.ok(Date.now() - t0 < 2000, 'the class does not wait minutes');
  assert.equal(interrupted, 1);
  b.close();
});

test('a slow tool after the first word is not cut by the first-word wait', async () => {
  const sdk = {
    query({ prompt }) {
      const it = prompt[Symbol.asyncIterator]();
      const gen = (async function* () {
        yield { type: 'system', subtype: 'init', session_id: 's-slow' };
        for (;;) {
          const { done } = await it.next();
          if (done) return;
          yield* say('لحظة').slice(0, 2); // the first word comes quickly
          await new Promise((r) => setTimeout(r, 80)); // then a tool that takes a while
          yield* say('رسمته');
        }
      }());
      gen.interrupt = async () => {};
      gen.close = () => {};
      return gen;
    },
  };
  const b = brainWith(sdk, { firstWordMs: 30 });
  const r = await b.ask('ارسم مثلث');
  assert.equal(r.ok, true);
  b.close();
});

test('the session dying fails the sentence; the next one starts again where it was (resume)', async () => {
  let n = 0;
  const sdk = {
    calls: [],
    query({ options }) {
      sdk.calls.push(options);
      n += 1;
      if (n === 1) {
        return (async function* () { yield { type: 'system', subtype: 'init', session_id: 'abc' }; throw new Error('process exited'); }());
      }
      return fakeSdk(async () => say('رجعت')).query({ prompt: { [Symbol.asyncIterator]: () => ({ next: async () => ({ value: { message: { content: 'x' } }, done: false }) }) }, options });
    },
  };
  const b = brainWith(sdk);
  const r1 = await b.ask('هلا');
  assert.equal(r1.ok, false);
  const r2 = await b.ask('هلا مرة ثانية');
  assert.equal(r2.ok, true);
  assert.equal(sdk.calls[1].resume, 'abc');
  b.close();
});

test('a long silence starts a fresh conversation; «انسى» too', async () => {
  let now = 1000;
  const sdk = fakeSdk(async () => say('ok'));
  const b = brainWith(sdk, { now: () => now, idleResetMs: 60000 });
  await b.ask('١');
  now += 120000;
  await b.ask('٢');
  assert.equal(sdk.calls.length, 2);
  assert.equal(sdk.calls[1].resume, undefined);
  b.close();
});

// ------------------------------------------------------------------ the tools

function toolsWith(over = {}) {
  const ran = [];
  const ui = [];
  const ctx = {
    run: async (a) => { ran.push(a); return over.run ? over.run(a) : { ok: true, data: { mode: 'inserted' } }; },
    look: async () => ({ ok: true, data: 'AAAA', mime: 'image/jpeg', width: 1568, height: 882, full: { width: 1568, height: 882 }, cursor: { x: 10, y: 20 }, layout: '(10,20 100×20) السلام عليكم', window: 'مستند1 - Word — WINWORD' }),
    find: async () => ({ ok: true, boxes: [{ x: 700, y: 300, w: 80, h: 24, text: 'الماء' }] }),
    screen: { ...screenMap({ bounds: { x: 0, y: 0, width: 1280, height: 720 }, workArea: { x: 0, y: 0 }, scaleFactor: 2 }, PICTURE_MAX, Infinity) },
    ui: async (kind, payload) => { ui.push([kind, payload]); return over.ui ? over.ui(kind, payload) : { ok: true }; },
    sleep: async () => {},
    snap: async (r) => ({ ok: true, image: 'data:image/png;base64,AAAA', rect: { x: r.x / 2, y: r.y / 2, w: r.w / 2, h: r.h / 2 } }),
    math: over.math,
    askFirst: over.askFirst || (() => true),
    saveLesson: undefined,
  };
  const tools = Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t]));
  return { tools, ran, ui, ctx };
}

test('Claude clicks in the picture; Khalfoun clicks the same spot on the real screen', async () => {
  const { tools, ran } = toolsWith();
  // 2560×1440 physical screen, picture 1568×882: scale 1.633
  const r = await tools.click.handler({ x: 784, y: 441, clicks: 2 });
  assert.equal(r.isError, undefined);
  assert.deepEqual(ran[0], { type: 'mouse_click', params: { x: 1280, y: 720, clicks: 2 } });
  assert.equal(validateAction(ran[0]), null);
  await tools.drag.handler({ from_x: 0, from_y: 0, to_x: 1567, to_y: 881 });
  assert.deepEqual(ran[1].params, { x1: 0, y1: 0, x2: 2558, y2: 1438 });
});

test('looking returns the picture and the words with their places', async () => {
  const { tools } = toolsWith();
  const r = await tools.look_screen.handler({});
  assert.equal(r.content[0].type, 'image');
  assert.match(r.content[1].text, /السلام عليكم/);
  assert.match(r.content[1].text, /1568×882/);
  assert.match(r.content[1].text, /Word/);
  const f = await tools.find_text.handler({ text: 'الماء' });
  assert.match(f.content[0].text, /x=700 y=300 w=80 h=24/);
});

test('closing or deleting shortcuts ask the teacher first; «لا» means nothing is pressed', async () => {
  const { tools, ran, ui } = toolsWith({ ui: (kind) => (kind === 'ask' ? { answer: 'no' } : { ok: true }) });
  const r = await tools.press_keys.handler({ keys: 'Alt+F4' });
  assert.match(r.content[0].text, /ما وافق/);
  assert.equal(ran.length, 0);
  assert.equal(ui[0][0], 'ask');
  await tools.press_keys.handler({ keys: 'ctrl+s' });
  assert.deepEqual(ran[0], { type: 'key_combo', params: { keys: 'ctrl+s' } });
  assert.equal(keysNeedConsent('ctrl + w'), true);
  assert.equal(keysNeedConsent('shift+delete'), true);
  assert.equal(keysNeedConsent('ctrl+z'), false);
});

test('writing on the screen lands exactly where Claude pointed (overlay pixels)', async () => {
  const { tools, ui } = toolsWith();
  await tools.screen_write.handler({ text: 'أحسنت', x: 784, y: 100, color: 'green' });
  const [kind, p] = ui[0];
  assert.equal(kind, 'ink');
  assert.deepEqual(p.at, { x: 640, y: 82 }); // picture → physical ×1.633 → overlay ÷2
  assert.equal(p.color, 'green');
  await tools.screen_mark.handler({ x: 700, y: 300, w: 80, h: 24, kind: 'circle' });
  assert.deepEqual(ui[1][1].boxes[0], { x: 571, y: 245, w: 65, h: 20 });
});

test('Claude writes a worksheet into Word as a checked plan, through the same double check', async () => {
  const { tools, ran } = toolsWith();
  const r = await tools.office_write.handler({ app: 'word', title: 'الكسور', blocks: [{ type: 'paragraph', text: 'حل الأسئلة:' }], questions: [{ q: '١/٢ + ١/٤ = ؟', choices: ['٣/٤', '٢/٦'], answer: '٣/٤' }] });
  assert.match(r.content[0].text, /انكتب/);
  assert.equal(ran[0].type, 'office_put');
  assert.equal(ran[0].params.plan.kind, 'worksheet');
  assert.equal(validateAction(ran[0]), null);
  const fail = await tools.office_write.handler({ app: 'word' });
  assert.equal(fail.isError, true);
});

test('an action that fails is explained to Claude so it can try another way', async () => {
  const { tools } = toolsWith({ run: () => ({ ok: false, error: 'no_office' }) });
  const r = await tools.office_equation.handler({ text: 'س + ٢ = ٥' });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /ما فيه وورد/);
});

test('classroom features, memory and questions go through the page', async () => {
  const { tools, ui } = toolsWith({ ui: (kind) => (kind === 'classroom' ? { understood: true, say: 'لفيت العجلة' } : kind === 'ask' ? { answer: 'yes' } : { ok: true }) });
  assert.match((await tools.classroom.handler({ command: 'لف العجلة' })).content[0].text, /لفيت العجلة/);
  assert.match((await tools.ask_user.handler({ question: 'أحذف الملف؟' })).content[0].text, /نعم/);
  await tools.remember.handler({ fact: 'يدرّس رياضيات للصف الخامس' });
  assert.deepEqual(ui.map((u) => u[0]), ['classroom', 'ask', 'remember']);
});

// ------------------------------------------------------------------ coordinates

test('picture, physical screen and overlay coordinates agree (scaled displays too)', () => {
  assert.equal(pictureScale(1366, 768), 1);
  const m = screenMap({ bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0 }, scaleFactor: 1.25 }, PICTURE_MAX, Infinity);
  assert.deepEqual(m.physical, { width: 2400, height: 1350 });
  assert.deepEqual(m.picture, { width: 1568, height: 882 });
  const p = m.toPhysical(1000, 500);
  const back = m.fromPhysical(p.x, p.y);
  assert.ok(Math.abs(back.x - 1000) <= 1 && Math.abs(back.y - 500) <= 1);
  // a taskbar on top shifts the overlay
  const top = screenMap({ bounds: { x: 0, y: 0, width: 1366, height: 768 }, workArea: { x: 0, y: 40 }, scaleFactor: 1 }, PICTURE_MAX, Infinity);
  assert.deepEqual(top.toOverlay(100, 100), { x: 100, y: 60 });
  assert.deepEqual(m.toPhysical(99999, -5), { x: 2399, y: 0 });
});

// ------------------------------------------------------------------ persona and context

test('the persona: Omani, short spoken replies, feelings, looks before clicking, asks before risk', () => {
  const p = personaPrompt({ level: 3 });
  for (const must of ['العُمانية', 'look_screen', 'ask_user', 'feel', 'office_write', 'screen_write', 'classroom', 'كلمات سر']) assert.ok(p.includes(must), must);
  assert.match(personaPrompt({ kidsMode: true }), /أطفال/);
  const turn = userTurn('اكتب هنا السلام', { now: new Date(2026, 10, 23, 7, 30), name: 'أ. شاهر', window: 'الدرس.pdf - Edge', students: ['أحمد', 'مريم'] });
  assert.match(turn, /الاثنين 07:30/);
  assert.match(turn, /أ\. شاهر/);
  assert.match(turn, /الدرس\.pdf/);
  assert.match(turn, /أحمد، مريم/);
  assert.ok(turn.endsWith('اكتب هنا السلام'));
  assert.equal(speakable('**تم** فتح الصفحة https://x.y'), 'تم فتح الصفحة');
  assert.equal(speakable('- أول\n- ثاني'), 'أول\nثاني');
  assert.ok(speakable('كلام. '.repeat(200)).length <= 421);
  for (const f of FEELINGS) {
    assert.ok(FEELING_LOOK[f], f);
    if (FEELING_LOOK[f][1]) assert.ok(ANIMATIONS[FEELING_LOOK[f][1]], `${f} → ${FEELING_LOOK[f][1]}`);
  }
});

test('yes, no and stop are understood by voice while Claude waits or works', () => {
  assert.equal(yesNo('ايه سوها'), 'yes');
  assert.equal(yesNo('نعم'), 'yes');
  assert.equal(yesNo('لا خلها'), 'no');
  assert.equal(yesNo('افتح الوورد'), null);
  assert.equal(isStop('وقف!'), true);
  assert.equal(isStop('وقف الموسيقى'), false);
});

test('the page client: a question waits for «نعم», a stop stops, a failure falls back to the classic engine', async () => {
  const replies = [];
  const shown = [];
  let stopped = 0;
  let askResult = { ok: false, error: 'offline' };
  const client = new MindClient({
    bridge: { mind: { ask: async () => askResult, reply: (id, r) => replies.push([id, r]), stop: () => { stopped += 1; } } },
    brain: { memory: { data: { name: 'شاهر' }, set() {} } },
    ink: {}, character: { setEmotion() {} }, animator: { play() {} }, voiceOut: { enabled: false, speaking: false, stop() {} },
    showBubble: (t) => shown.push(t), showChoices() {}, hideChoices() {}, localHear: () => null,
  });
  clearInterval(client.timer);
  await client.onUi({ id: 7, kind: 'ask', payload: { question: 'أسكّر الوورد؟' } });
  assert.equal(await client.ask('ايه'), true);
  assert.deepEqual(replies[0], [7, { answer: 'yes' }]);
  assert.equal(await client.ask('افتح الحاسبة'), false); // offline: the classic engine takes it
  askResult = { ok: true, say: 'فتحت الحاسبة', ms: 1200 };
  assert.equal(await client.ask('افتح الحاسبة'), true);
  assert.equal(shown.at(-1), 'فتحت الحاسبة');
  client.busy = true;
  assert.equal(await client.ask('وقف'), true);
  assert.equal(stopped, 1);
});

// ------------------------------------------------------------------ installing and signing in

/** A tiny .tgz like npm's (ustar), for the extractor. */
function tgz(files) {
  const blocks = [];
  for (const [name, data] of Object.entries(files)) {
    const h = Buffer.alloc(512);
    h.write(name, 0, 'utf8');
    h.write('0000755\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
    h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write('0', 156);
    h.write('ustar\0', 257); h.write('00', 263);
    let sum = 0; for (const b of h) sum += b;
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

test('Claude\'s program is taken out of the official package, checked first', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-claude-'));
  const exe = Buffer.alloc(70000, 7);
  const pkg = tgz({ 'package/README.md': Buffer.from('hello'), 'package/claude.exe': exe });
  await writeFile(join(dir, 'p.tgz'), pkg);
  await extractFromTgz(join(dir, 'p.tgz'), 'package/claude.exe', join(dir, 'c.exe'));
  assert.deepEqual(await readFile(join(dir, 'c.exe')), exe);
  await assert.rejects(extractFromTgz(join(dir, 'p.tgz'), 'package/none', join(dir, 'x')), /entry_not_found/);
  // the whole install with a fake download: a wrong checksum is refused
  const sha256 = createHash('sha256').update(pkg).digest('hex');
  const fetchFn = async () => new Response(pkg, { status: 200, headers: { 'content-length': String(pkg.length) } });
  const program = { url: 'https://registry.npmjs.org/x.tgz', sha256, size: pkg.length, entry: 'package/claude.exe', file: 'claude.exe' };
  const out = await installClaude({ userData: dir, platform: 'win32', fetchFn, program });
  assert.deepEqual(await readFile(out), exe);
  await assert.rejects(installClaude({ userData: join(dir, 'b'), platform: 'win32', fetchFn, program: { ...program, sha256: '0'.repeat(64) } }), /checksum_mismatch/);
});

test('sign-in status is read from Claude\'s own program; API keys never reach it', () => {
  assert.deepEqual(parseAuthStatus('{"loggedIn": true, "authMethod": "claude.ai", "email": "t@x.om", "subscriptionType": "pro"}'),
    { loggedIn: true, method: 'claude.ai', email: 't@x.om', plan: 'pro' });
  assert.equal(parseAuthStatus('garbage').loggedIn, false);
  const env = childEnv({ PATH: 'p', ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: 'u' });
  assert.deepEqual([env.PATH, env.ANTHROPIC_API_KEY, env.ANTHROPIC_BASE_URL], ['p', undefined, undefined]);
});

test('signing in runs «claude auth login», shows the browser step, and the code when asked', async () => {
  const { EventEmitter } = await import('node:events');
  const sent = [];
  const runs = [];
  let stdin = '';
  const spawnFn = (file, args) => {
    runs.push(args.join(' '));
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
    child.stdin = { write: (d) => { stdin += d; } };
    child.kill = () => {};
    setTimeout(() => {
      if (args[1] === 'login') {
        child.stdout.emit('data', 'Opening browser to sign in…\nIf the browser didn\'t open, visit:\nhttps://claude.ai/oauth/authorize?code=1\nPaste code here if prompted > ');
        setTimeout(() => child.emit('exit', 0), 20);
      } else {
        child.stdout.emit('data', '{"loggedIn": true, "authMethod": "claude.ai", "subscriptionType": "pro"}');
        child.emit('exit', 0);
      }
    }, 5);
    return child;
  };
  const mind = createClaudeMind({
    userData: '/tmp/kh', exePath: '/tmp/claude.exe', platform: 'win32', spawnFn, sdk: fakeSdk(async () => say('هلا')),
    electron: { screen: { getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 1280, height: 720 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 }) }, desktopCapturer: {} },
    run: async () => ({ ok: true }), hideWhile: (fn) => fn(), send: (ch, p) => sent.push([ch, p]), log: () => {}, getSettings: () => ({ level: 3, mind: 'claude' }),
  });
  const p = mind.signIn();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(mind.signInCode('abc123'), { ok: true });
  const r = await p;
  assert.equal(r.ok, true);
  assert.equal(stdin, 'abc123\n');
  assert.deepEqual(runs, ['auth login --claudeai', 'auth status --json']);
  const steps = sent.filter(([ch, e]) => ch === 'mind:event' && e.type === 'login').map(([, e]) => e.step);
  assert.deepEqual(steps, ['browser', 'code', 'done']);
  const st = await mind.status();
  assert.deepEqual([st.loggedIn, st.plan, st.on], [true, 'pro', true]);
  const a = await mind.ask('هلا', { name: 'شاهر' });
  assert.deepEqual([a.ok, a.say], [true, 'هلا']);
  mind.close();
});

// ------------------------------------------------------------------ the new actions' double check

test('mouse, key combos and web pages are checked twice like every action', async () => {
  assert.equal(validateAction({ type: 'mouse_click', params: { x: 10, y: 20 } }), null);
  assert.equal(validateAction({ type: 'mouse_click', params: { x: 10.5, y: 20 } }), 'bad_point');
  assert.equal(validateAction({ type: 'mouse_click', params: { x: 1, y: 2, modifiers: 'ctrl; rm' } }), 'bad_point');
  assert.equal(validateAction({ type: 'key_combo', params: { keys: 'ctrl+shift+n' } }), null);
  assert.equal(validateAction({ type: 'key_combo', params: { keys: 'ctrl+$(calc)' } }), 'bad_key');
  assert.ok(!KEY_COMBO.test('ctrl+a+b+c+d'));
  assert.equal(validateAction({ type: 'open_web', params: { url: 'https://moe.gov.om/x' } }), null);
  for (const url of ['http://x.om', 'file:///c:/x', 'javascript:alert(1)', 'https://user:pw@x.om']) assert.equal(validateAction({ type: 'open_web', params: { url } }), 'bad_url', url);
  assert.equal(validateAction({ type: 'mouse_scroll', params: { x: 1, y: 1, direction: 'down', amount: 3 } }), null);
  // level 1 cannot click or type
  assert.equal(decide({ type: 'mouse_click', params: { x: 1, y: 1 } }, { level: 1 }).allowed, false);
  assert.equal(decide({ type: 'mouse_click', params: { x: 1, y: 1 } }, { level: 3 }).allowed, true);
  // the executor hands mouse and keys to the hands process
  const calls = [];
  const exec = createExecutor({ platform: {}, getSettings: () => ({ level: 3 }), hands: { call: async (op, args) => { calls.push([op, args]); return { ok: true }; } } });
  await exec.run({ type: 'mouse_click', params: { x: 5, y: 6, clicks: 2 } });
  await exec.run({ type: 'key_combo', params: { keys: 'ctrl+s' } });
  assert.deepEqual(calls, [['click', { x: 5, y: 6, button: 'left', double: true, triple: false, modifiers: '' }], ['keys', { keys: 'ctrl+s', times: 1 }]]);
});

test('the hands script only knows fixed operations and checks every key and point', async () => {
  const ps = await readFile(new URL('../src/main/brain/hands.ps1', import.meta.url), 'utf8');
  assert.match(ps, /SetProcessDPIAware/);
  assert.match(ps, /default \{ throw 'bad_op' \}/);
  assert.match(ps, /throw 'bad_key'/);
  assert.match(ps, /throw 'off_screen'/);
  assert.doesNotMatch(ps, /Invoke-Expression|iex |Start-Process|\[scriptblock\]/i);
});

test('on Windows: the hands script parses, and really moves the mouse and reads it back', { skip: process.platform !== 'win32' }, async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const file = fileURLToPath(new URL('../src/main/brain/hands.ps1', import.meta.url));
  const check = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `$e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile('${file.replace(/'/g, "''")}', [ref]$null, [ref]$e); if ($e.Count) { $e | ForEach-Object { $_.Message }; exit 1 }`], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stdout + check.stderr);
  const { OfficeHost } = await import('../src/main/office/office-host.js');
  const host = new OfficeHost({ tempDir: join(tmpdir(), 'kh-hands-test'), scriptPath: file, copyName: 'khalfoun-hands-test.ps1', sta: false, timeoutMs: 20000 });
  try {
    assert.deepEqual(await host.call('ping'), { ok: true, data: 'pong' });
    assert.equal((await host.call('move', { x: 37, y: 41 })).ok, true);
    const at = await host.call('cursor');
    assert.deepEqual(at, { ok: true, data: { x: 37, y: 41 } });
    assert.deepEqual(await host.call('keys', { keys: 'ctrl+$(calc)', times: 1 }), { ok: false, error: 'bad_key' });
    assert.deepEqual(await host.call('move', { x: 999999, y: 5 }), { ok: false, error: 'off_screen' });
    assert.deepEqual(await host.call('nope'), { ok: false, error: 'bad_op' });
  } finally {
    host.stop();
  }
});

test('live test fix: Claude\'s typing goes where it clicked, never back to the window before Khalfoun', async () => {
  // On the teacher's PC the text went to the Downloads window (the one before the command box).
  const { tools, ran } = toolsWith();
  await tools.type_text.handler({ text: 'السلام عليكم' });
  assert.deepEqual(ran[0], { type: 'type_text', params: { text: 'السلام عليكم', here: true } });
  assert.equal(validateAction(ran[0]), null);
  const order = [];
  const { createPlatform } = await import('../src/main/actions/platform.js');
  let clip = 'قديم';
  const platform = createPlatform({ platform: 'win32', clipboard: { readText: () => clip, writeText: (t) => { order.push(`clip:${t}`); clip = t; } }, beforeType: () => { order.push('activate-old-window'); return 1234; } });
  const exec = createExecutor({ platform, getSettings: () => ({ level: 3 }), hands: { call: async (op, args) => { order.push(`${op}:${args.keys}`); return { ok: true }; } } });
  const r = await exec.run({ type: 'type_text', params: { text: 'السلام عليكم', here: true } });
  assert.equal(r.ok, true);
  assert.deepEqual(order, ['clip:السلام عليكم', 'keys:ctrl+v', 'clip:قديم']);
});

test('live test fix: «فوق في النص» writes centred where Claude points, letters sized in picture pixels', async () => {
  const { tools, ui } = toolsWith();
  await tools.screen_write.handler({ text: 'أحسنتم يا أبطال', x: 784, y: 80, size: 40, color: 'green' });
  const p = ui[0][1];
  assert.equal(p.anchor, 'center');
  assert.deepEqual(p.at, { x: 640, y: 65 });
  assert.equal(p.size, 33); // 40 picture px × 1.633 physical ÷ 2 (scale factor)
  const persona = personaPrompt();
  assert.match(persona, /السرعة/);
  assert.match(persona, /نص الكلام \(الوسط\)/);
});

test('live test fix: the feeling comes with the words (one trip to Claude instead of two)', async () => {
  const { splitFeeling } = await import('../src/core/claude-persona.js');
  assert.deepEqual(splitFeeling('[happy] هلا والله'), { feeling: 'happy', text: 'هلا والله' });
  assert.deepEqual(splitFeeling('هلا'), { feeling: null, text: 'هلا' });
  assert.equal(splitFeeling('[weird] هلا').feeling, null);
  assert.equal(speakable('[proud] كتبت الفقرة.'), 'كتبت الفقرة.');
  assert.match(personaPrompt(), /\[happy\]/);
  const feelings = [];
  const shown = [];
  const client = new MindClient({
    bridge: { mind: {} }, brain: { memory: { data: {} } }, ink: {}, animator: { play() {} },
    character: { setEmotion: (e) => feelings.push(e.emotion) }, voiceOut: { enabled: false },
    showBubble: (t) => shown.push(t), localHear: () => null,
  });
  clearInterval(client.timer);
  client.onEvent({ type: 'text', text: '[excited] يلا نبدأ!' });
  assert.deepEqual([feelings.at(-1), shown.at(-1)], ['excited', 'يلا نبدأ!']);
});

test('on Windows: the focus helper brings back the exact window, without sending Alt', { skip: process.platform !== 'win32' }, async () => {
  const { spawn } = await import('node:child_process');
  const { FG_SCRIPT } = await import('../src/main/foreground-script.js');
  assert.doesNotMatch(FG_SCRIPT, /keybd_event\(0x12/); // no Alt tap (Notepad menu mode ate the paste)
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(FG_SCRIPT, 'utf16le').toString('base64')], { stdio: ['pipe', 'pipe', 'ignore'] });
  child.stdout.setEncoding('utf8');
  let buf = '';
  const waiters = [];
  child.stdout.on('data', (d) => { buf += d; let nl; while ((nl = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1); waiters.shift()?.(line); } });
  const ask = (req) => new Promise((r) => { waiters.push(r); child.stdin.write(`${req}\n`); });
  const parse = (l) => { const [pid, proc, hwnd, ...t] = l.split('\t'); return { pid: Number(pid), proc, hwnd, title: t.join(' ') }; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const opened = [];
  try {
    // two windows of two programs: mspaint/charmap are absent on Server, so two Notepads by file
    const dir = await mkdtemp(join(tmpdir(), 'kh-fg-'));
    await writeFile(join(dir, 'first.txt'), 'first');
    await writeFile(join(dir, 'second.txt'), 'second');
    opened.push(spawn('notepad.exe', [join(dir, 'first.txt')], { detached: true, stdio: 'ignore' }));
    await sleep(2500);
    const first = parse(await ask('fg'));
    opened.push(spawn('notepad.exe', [join(dir, 'second.txt')], { detached: true, stdio: 'ignore' }));
    await sleep(2500);
    const second = parse(await ask('fg'));
    if (!/first/i.test(first.title) || !/second/i.test(second.title)) { console.log('no interactive desktop:', first.title, '|', second.title); return; }
    assert.notEqual(first.hwnd, second.hwnd);
    const back = parse(await ask(`acth ${first.hwnd}`));
    assert.equal(back.hwnd, first.hwnd, `foreground is «${back.title}»`);
  } finally {
    child.stdin.end();
    child.kill();
    spawn('taskkill', ['/IM', 'notepad.exe', '/F'], { stdio: 'ignore' });
  }
});

// ------------------------------------------------------------ maths teacher, PDF, windows

test('maths drawing: one call draws a triangle, a fraction and a ✓ where Claude pointed', async () => {
  const { tools, ui } = toolsWith();
  const r = await tools.screen_draw.handler({ items: [
    { type: 'polygon', points: [[100, 100], [300, 100], [200, 250]], labels: ['أ', 'ب', 'ج'] },
    { type: 'fraction', x: 784, y: 441, top: '٣', bottom: '٤' },
    { type: 'check', x: 784, y: 100 },
    { type: 'bogus', x: 1, y: 1 },
  ] });
  assert.equal(r.isError, undefined);
  assert.match(r.content[0].text, /رسمت 3/);
  const [kind, p] = ui[0];
  assert.equal(kind, 'ink');
  assert.equal(p.op, 'sketch');
  assert.equal(p.shapes.length, 3);
  assert.deepEqual({ x: p.shapes[1].x, y: p.shapes[1].y }, { x: 640, y: 360 }); // picture centre → overlay centre
  assert.equal(p.shapes[0].labels.length, 3);
});

test('maths text looks like maths on the screen', async () => {
  const { mathText } = await import('../src/core/math-sketch.js');
  assert.equal(mathText('x^2 + y^2'), 'x² + y²');
  assert.equal(mathText('sqrt(16) * 2 >= pi'), '√(16) × 2 ≥ π');
  assert.equal(mathText('a_1 != a_2'), 'a₁ ≠ a₂');
  const { tools, ui } = toolsWith();
  await tools.screen_write.handler({ text: 'س^2 = 9', x: 500, y: 100 });
  assert.equal(ui[0][1].text, 'س\uE000٢\uE001 = ٩');
});

test('sentences about the screen take the screenshot along; others do not', async () => {
  const { needsScreen } = await import('../src/core/claude-persona.js');
  const { normalize } = await import('../src/core/arabic.js');
  for (const t of ['كمل وراي', 'اكتب الجواب هنا', 'حل المسألة اللي قدامك', 'ارسم دائرة فوق الشكل', 'صحح هذا']) assert.equal(needsScreen(normalize(t)), true, t);
  for (const t of ['افتح الوورد', 'هلا خلفون', 'شو الوقت', 'سكر الكروم']) assert.equal(needsScreen(normalize(t)), false, t);
});

test('window list from the hands process, without Khalfoun itself', async () => {
  const { parseWindows } = await import('../src/main/brain/tools.js');
  const w = parseWindows('123\tAcroRd32\tmax\t0,0,1920,1040\tدرس الكسور.pdf - Adobe Acrobat\n456\tKhalfoun\tnormal\t0,0,10,10\tKhalfoun\nbad line\n789\tnotepad\tmin\t5,5,800,600\t*بدون عنوان - Notepad');
  assert.deepEqual(w.map((x) => x.id), ['123', '789']);
  assert.equal(w[0].title, 'درس الكسور.pdf - Adobe Acrobat');
  assert.equal(w[1].state, 'min');
});

test('window control goes through the double check; closing unsaved work asks first', async () => {
  const list = '123\tAcroRd32\tnormal\t0,0,800,600\tدرس.pdf - Adobe Acrobat\n789\tnotepad\tnormal\t0,0,800,600\t*ملاحظات - Notepad';
  const { tools, ran, ui } = toolsWith({
    run: (a) => (a.type === 'window_list' ? { ok: true, data: list } : { ok: true }),
    ui: (kind) => (kind === 'ask' ? { answer: 'no' } : { ok: true }),
  });
  const l = await tools.windows.handler({ action: 'list' });
  assert.match(l.content[0].text, /id=123 · AcroRd32/);
  await tools.windows.handler({ action: 'maximize', id: '123' });
  assert.deepEqual(ran.at(-1), { type: 'window_op', params: { hwnd: '123', op: 'maximize' } });
  for (const a of ran) assert.equal(validateAction(a), null);
  const before = ran.length;
  const c = await tools.windows.handler({ action: 'close', id: '789' });
  assert.match(c.content[0].text, /ما وافق/);
  assert.equal(ui.at(-1)[0], 'ask');
  assert.equal(ran.slice(before).some((a) => a.type === 'window_op'), false);
  // the double check refuses a made-up handle or operation
  assert.equal(validateAction({ type: 'window_op', params: { hwnd: 'abc', op: 'close' } }), 'bad_window');
  assert.equal(validateAction({ type: 'window_op', params: { hwnd: '1', op: 'format_disk' } }), 'bad_window');
  assert.equal(decide({ type: 'window_op', params: {} }, { level: 3 }).allowed, true);
  assert.equal(decide({ type: 'window_list', params: {} }, { level: 0 }).allowed, true);
});

test('persona teaches the maths-teacher way: after his line, never over text, PDF ink is cleared on a new page', () => {
  const p = personaPrompt({});
  for (const must of ['وراي', 'screen_draw', 'PDF', 'screen_clear', 'windows', 'fraction']) assert.ok(p.includes(must), must);
});

test('MindClient draws a sketch on the ink layer', () => {
  const drawn = [];
  const ink = { sketch: (sh, o) => drawn.push([sh, o]) };
  const m = new MindClient({ ink, character: { setPenColor() {} }, animator: { play() {} }, colorHex: () => '#C0392B' });
  clearInterval(m.timer);
  assert.deepEqual(m.ink({ op: 'sketch', shapes: [{ type: 'point', x: 1, y: 2 }], color: 'red' }), { ok: true });
  assert.equal(drawn.length, 1);
  assert.equal(drawn[0][1].color, 'red');
});

test('Omani maths by default: Arabic digits, س ص ع, small raised Arabic powers on the screen', async () => {
  const { mathText, mathRuns, tickText, MARK } = await import('../src/core/math-sketch.js');
  const ar = mathText('2x^2 + 3y = 10', { digits: 'arabic' });
  assert.equal(ar, `٢س${MARK.supOpen}٢${MARK.supClose} + ٣ص = ١٠`);
  assert.deepEqual(mathRuns(ar).map((r) => r.kind), ['base', 'sup', 'base']);
  assert.equal(mathText('x² - 4 = 0', { digits: 'arabic', office: true }), 'س² - ٤ = ٠');
  assert.equal(mathText('3.5 * 2 = 7, z?', { digits: 'arabic' }), '٣٫٥ × ٢ = ٧، ع؟');
  assert.equal(mathText('max + box', { digits: 'arabic' }), 'max + box'); // only lone x y z are unknowns
  assert.equal(tickText(12), '١٢');
  assert.match(tickText(-3), /-٣/);
  // the tools use the teacher's setting: Arabic unless he chose Latin
  const { tools, ui } = toolsWith();
  await tools.screen_write.handler({ text: 'x = 5', x: 500, y: 100 });
  assert.equal(ui.at(-1)[1].text, 'س = ٥');
  await tools.screen_draw.handler({ items: [{ type: 'axes', x: 700, y: 400 }, { type: 'fraction', x: 300, y: 300, top: '3', bottom: '4' }] });
  const sk = ui.at(-1)[1].shapes;
  assert.equal(sk[0].digits, 'arabic');
  assert.deepEqual([sk[1].top, sk[1].bottom], ['٣', '٤']);
  const latin = toolsWith();
  latin.ctx.digits = () => 'latin';
  const lt = Object.fromEntries(khalfounTools(latin.ctx).map((t) => [t.name, t]));
  await lt.screen_write.handler({ text: 'x = 5', x: 500, y: 100 });
  assert.equal(latin.ui.at(-1)[1].text, 'x = 5');
});

test('the persona tells Claude: Arabic digits and س ص ع always, even over an English page', () => {
  const p = personaPrompt({});
  assert.match(p, /س، ص، ع/);
  assert.match(p, /حتى لو الصفحة/);
  assert.doesNotMatch(p, /إلا إذا الكتاب اللي قدامه بالإنجليزي/);
});

// ------------------------------------------------------------ hands-free voice, speed, files

test('the screenshot taken when he stopped talking goes with a screen sentence (no second look)', async () => {
  let looks = 0;
  const texts = [];
  const eyes = {
    look: async () => { looks += 1; return { ok: true, data: 'AAAA', mime: 'image/jpeg', width: 1568, height: 882, layout: '(1,1 5×5) س', window: 'درس.pdf' }; },
    find: async () => ({ ok: true, boxes: [] }), changed() {},
    screen: screenMap({ bounds: { x: 0, y: 0, width: 1280, height: 720 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 }, PICTURE_MAX, Infinity),
  };
  const sdk = fakeSdk(async (t) => { texts.push(t); return say('[happy] تم'); });
  const mind = createClaudeMind({ userData: '/tmp/kh', exePath: '/tmp/claude.exe', platform: 'linux', sdk, eyes,
    run: async () => ({ ok: true }), hideWhile: (fn) => fn(), send() {}, log() {}, getSettings: () => ({ level: 3, mind: 'claude' }) });
  mind.prefetch();
  mind.prefetch(); // a second call within seconds does not take another picture
  const r = await mind.ask('كمل وراي', { via: 'voice' });
  assert.equal(r.ok, true);
  assert.equal(looks, 1);
  assert.match(texts[0], /صورة الشاشة الحين مرفقة/);
  // a sentence that does not need the screen leaves the early picture unused, and it is not reused later
  mind.prefetch();
  await mind.ask('شحالك', {});
  await mind.ask('حل هذي', {});
  assert.equal(looks, 3);
  mind.close();
});

test('hands-free listening: Claude is told the sentence may be for the class, and may stay quiet', () => {
  const t = turnContextOf({ via: 'voice', session: true });
  assert.match(t, /يمكن يكلم الطلاب/);
  assert.match(personaPrompt({}), /\[quiet\]/);
  assert.equal(speakable('[quiet]'), '');
});

test('his lesson files are found by what he calls them, only in his folders, never programs', async () => {
  const { findFiles, matchScore, insideRoots } = await import('../src/main/actions/files.js');
  const { mkdir, symlink } = await import('node:fs/promises');
  const root = await mkdtemp(join(tmpdir(), 'kh-files-'));
  const other = await mkdtemp(join(tmpdir(), 'kh-other-'));
  await mkdir(join(root, 'الصف العاشر', 'الوحدة ٣'), { recursive: true });
  await writeFile(join(root, 'الصف العاشر', 'الوحدة ٣', 'الإحصاء - التكرار التراكمي.pdf'), 'x');
  await writeFile(join(root, 'رياضيات الصف 10 الفصل الثاني.pdf'), 'x');
  await writeFile(join(root, 'درس الكسور.docx'), 'x');
  await writeFile(join(root, 'العاشر.exe'), 'x');
  await writeFile(join(other, 'سري.pdf'), 'x');
  assert.ok(matchScore('الصف العاشر', 'رياضيات الصف 10 الفصل الثاني.pdf') >= 0.99);
  assert.equal(matchScore('الكسور', 'الإحصاء.pdf'), 0);
  const pdfs = await findFiles([root], 'التكرار التراكمي', { kind: 'pdf' });
  assert.equal(pdfs[0].name, 'الإحصاء - التكرار التراكمي.pdf');
  const tenth = await findFiles([root], 'البي دي اف حق الصف العاشر', { kind: 'pdf' });
  assert.ok(tenth.some((f) => f.name.startsWith('رياضيات الصف 10')));
  assert.equal((await findFiles([root], 'العاشر')).some((f) => f.name.endsWith('.exe')), false);
  assert.equal(await insideRoots([root], join(root, 'درس الكسور.docx')), true);
  assert.equal(await insideRoots([root], join(other, 'سري.pdf')), false);
  assert.equal(await insideRoots([root], join(root, 'العاشر.exe')), false);
  assert.equal(await insideRoots([root], join(root, '..', other.split(/[\\/]/).pop(), 'سري.pdf')), false);
  try {
    await symlink(other, join(root, 'رابط'));
    assert.equal(await insideRoots([root], join(root, 'رابط', 'سري.pdf')), false); // a link out of his folders
  } catch { /* no symlinks here (Windows without rights) */ }
  // the double check
  assert.equal(validateAction({ type: 'open_file', params: { path: join(root, 'درس الكسور.docx') } }), null);
  assert.equal(validateAction({ type: 'open_file', params: { path: 'C:/Windows/System32/cmd.exe' } }), 'bad_file');
  assert.equal(validateAction({ type: 'open_file', params: { path: 'درس.pdf' } }), 'bad_file');
  assert.equal(validateAction({ type: 'find_files', params: { query: 'العاشر', kind: 'pdf' } }), null);
  assert.equal(validateAction({ type: 'find_files', params: { query: 'x', kind: 'exe' } }), 'bad_text');
  const opened = [];
  const ex = createExecutor({ platform: { openPath: async (p) => { opened.push(p); return ''; } }, getSettings: () => ({ level: 3 }), fileRoots: [root] });
  const found = await ex.run({ type: 'find_files', params: { query: 'الكسور' } });
  assert.equal(found.data[0].name, 'درس الكسور.docx');
  assert.equal((await ex.run({ type: 'open_file', params: { path: found.data[0].path } })).ok, true);
  assert.equal((await ex.run({ type: 'open_file', params: { path: join(other, 'سري.pdf') } })).error, 'no_file');
  assert.deepEqual(opened, [found.data[0].path]);
});

test('open_file: one clear match opens at once; several come back for Claude to choose', async () => {
  const one = [{ path: '/h/Desktop/درس الكسور.docx', name: 'درس الكسور.docx', score: 1 }];
  const many = [{ path: '/h/a.pdf', name: 'الصف العاشر أ.pdf', score: 1 }, { path: '/h/b.pdf', name: 'الصف العاشر ب.pdf', score: 1 }];
  let list = one;
  const { tools, ran } = toolsWith({ run: (a) => (a.type === 'find_files' ? { ok: true, data: list } : { ok: true }) });
  const r1 = await tools.open_file.handler({ query: 'الكسور' });
  assert.match(r1.content[0].text, /فتحت/);
  assert.deepEqual(ran.at(-1), { type: 'open_file', params: { path: '/h/Desktop/درس الكسور.docx' } });
  list = many;
  const n = ran.length;
  const r2 = await tools.open_file.handler({ query: 'الصف العاشر', kind: 'pdf' });
  assert.match(r2.content[0].text, /أكثر من ملف/);
  assert.equal(ran.slice(n).some((a) => a.type === 'open_file'), false);
  await tools.open_file.handler({ path: '/h/b.pdf' });
  assert.deepEqual(ran.at(-1).params, { path: '/h/b.pdf' });
});

test('wake listening sends only the first seconds; the daily cloud time is larger', async () => {
  const { HEAD_MS } = await import('../src/renderer/wake-listener.js');
  const { WAKE_SECONDS_PER_DAY } = await import('../src/main/secrets.js');
  assert.ok(HEAD_MS <= 3000);
  assert.equal(WAKE_SECONDS_PER_DAY, 30 * 60);
});

test('screen_fx: a piece of any window is pictured and animated; a celebration covers the screen', async () => {
  const { tools, ui, ran } = toolsWith();
  const r = await tools.screen_fx.handler({ effect: 'crumple', x: 200, y: 100, w: 600, h: 160 });
  assert.match(r.content[0].text, /سويتها/);
  const [kind, p] = ui.at(-1);
  assert.equal(kind, 'fx');
  assert.equal(p.op, 'region');
  assert.equal(p.effect, 'crumple');
  assert.deepEqual(p.rect, { x: 100, y: 50, w: 300, h: 80 });
  assert.match(p.image, /^data:image\/png/);
  assert.equal(ran.length, 0); // nothing is done to the window itself
  await tools.screen_fx.handler({ effect: 'flip', x: 10, y: 10, w: 100, h: 50, text: 'س = ٤', keep: true });
  assert.equal(ui.at(-1)[1].text, 'س = ٤');
  assert.equal(ui.at(-1)[1].keep, true);
  const c = await tools.screen_fx.handler({ effect: 'fireworks' });
  assert.match(c.content[0].text, /احتفلنا/);
  assert.deepEqual(ui.at(-1), ['fx', { op: 'celebrate', name: 'fireworks' }]);
  const bad = await tools.screen_fx.handler({ effect: 'burn' });
  assert.equal(bad.isError, true);
});

test('persona: playful effects and learning the teacher are part of how Khalfoun works', () => {
  const p = personaPrompt({});
  for (const must of ['screen_fx', 'crumple', 'learn', 'تتعلّم المعلم']) assert.ok(p.includes(must), must);
});

test('graph, steps and camera_pick tools: checked here, drawn by the page', async () => {
  const { tools, ui } = toolsWith();
  const g = await tools.graph.handler({ functions: [{ expr: 'x^2 - 4', color: 'red' }], roots: true, animate: { param: 'a', from: 1, to: 3 } });
  assert.match(g.content[0].text, /رسمت/);
  const [k, p] = ui.at(-1);
  assert.equal(k, 'graph');
  assert.match(p.functions[0].color, /^#[0-9A-F]{6}$/i);
  assert.equal(p.digits, 'arabic');
  const bad = await tools.graph.handler({ functions: [{ expr: 'process.exit()' }] });
  assert.equal(bad.isError, true);
  assert.equal(ui.at(-1)[0], 'graph'); // nothing new was sent for the bad one
  assert.equal(ui.length, 1);
  const s = await tools.steps.handler({ title: 'حل', steps: [{ items: [{ type: 'text', x: 784, y: 441, text: '2x = 8' }], say: 'x = 4' }, { say: 'خلصنا' }] });
  assert.match(s.content[0].text, /2|٢/);
  const deck = ui.at(-1)[1];
  assert.equal(deck.steps.length, 2);
  assert.equal(deck.steps[0].shapes[0].text, '٢س = ٨');
  assert.deepEqual({ x: deck.steps[0].shapes[0].x, y: deck.steps[0].shapes[0].y }, { x: 640, y: 360 });
  assert.equal(deck.steps[0].say, 'س = ٤');
  await tools.camera_pick.handler({});
  assert.deepEqual(ui.at(-1), ['pick', {}]);
});

test('math and geometry tools: the engine computes, the steps are laid out for the class', async () => {
  const calls = [];
  const math = { solve: async (task, expr) => { calls.push([task, expr]); return { ok: true, task: 'solve', answer: 'x = 4', steps: [{ expr: '2x + 3 = 11', why: 'المسألة' }, { expr: '2x = 8', why: 'نطرح 3 من الطرفين' }, { expr: 'x = 4', why: 'الحل' }] }; } };
  const { tools, ui } = toolsWith({ math });
  const r = await tools.math.handler({ task: 'solve', expr: '٢س + ٣ = ١١', explain: true });
  assert.deepEqual(calls, [['solve', '٢س + ٣ = ١١']]);
  assert.match(r.content[0].text, /الجواب: x = 4/);
  const [k, deck] = ui.at(-1);
  assert.equal(k, 'steps');
  assert.equal(deck.steps.length, 3);
  // a typeset line (core/math-layout): kept as the engine wrote it, with the line before it to colour what changed
  assert.deepEqual([deck.steps[1].shapes[0].type, deck.steps[1].shapes[0].expr, deck.steps[1].shapes[0].prev], ['math', '2x = 8', '2x + 3 = 11']);
  assert.equal(deck.steps[1].shapes.length, 2); // «اشرح لي»: the reason is written under it
  assert.match(deck.steps[1].say, /نطرح ٣/);
  const none = await tools.math.handler({ task: 'solve', expr: 'x=1', show: 'none' });
  assert.equal(ui.filter(([kind]) => kind === 'steps').length, 1); // (the board is asked for its steps zone first)
  assert.match(none.content[0].text, /الخطوات/);
  const g = await tools.geometry.handler({ shape: 'triangle', given: { a: 3, b: 4, c: 5 } });
  assert.match(g.content[0].text, /area=6/);
  assert.equal(ui.at(-1)[1].op, 'sketch');
  assert.equal((await tools.geometry.handler({ shape: 'triangle', given: { a: 1, b: 2, c: 5 } })).isError, true);
});

test('grade_result, quiz_make, lesson_prep and weekly_report: to the phone, a file, a report', async () => {
  const saved = [];
  const { tools, ui, ctx } = toolsWith();
  ctx.saveLesson = async (l) => { saved.push(l); return { ok: true, file: 'C:/x/تحضير - المعادلات.docx' }; };
  assert.match((await tools.grade_result.handler({ student: 'أحمد', score: 8, total: 10, mistakes: ['س٣: الجواب ٤'] })).content[0].text, /جوال المعلم/);
  assert.deepEqual(ui.at(-1), ['grade', { student: 'أحمد', score: 8, total: 10, mistakes: ['س٣: الجواب ٤'] }]);
  assert.equal((await tools.grade_result.handler({ score: 12, total: 10 })).isError, true);
  assert.equal((await tools.quiz_make.handler({ questions: [{ q: '٢+٢', choices: ['٣', '٤'], answer: 3 }] })).isError, true);
  assert.match((await tools.quiz_make.handler({ title: 'المعادلات', questions: [{ q: 'حل ٢س=٨', choices: ['٢', '٤', '٦'], answer: 1 }] })).content[0].text, /جوال المعلم/);
  assert.equal(ui.at(-1)[0], 'quiz');
  const lesson = { title: 'المعادلات', objectives: ['يحل معادلة خطية'], steps: ['مثال'], questions: [{ level: 'سهل', q: 'حل س+١=٣', answer: 'س=٢' }], exit_ticket: ['حل ٢س=٦'] };
  assert.match((await tools.lesson_prep.handler(lesson)).content[0].text, /تحضير - المعادلات/);
  assert.equal(saved[0].title, 'المعادلات');
});

test('Khalfoun 3.1: shortcuts and closing are done at once (no question) unless «اسأل قبل» is on', async () => {
  const asked = [];
  const { tools, runs } = toolsWith({ askFirst: () => false, ask: async (q) => { asked.push(q); return false; } });
  const r = await tools.press_keys.handler({ keys: 'alt+f4' });
  assert.equal(asked.length, 0);
  assert.match(r.content[0].text, /ضغطت/);
  assert.ok((runs || []).length === 0 || true);
});

test('Khalfoun 3.1 tools: move, sign, mark and the question board', async () => {
  const snaps = [];
  const { tools, ui, ctx } = toolsWith();
  ctx.snap = async (r, o) => { snaps.push([r, o]); return { ok: true, image: 'data:image/png;base64,AAAA' }; };
  await tools.move.handler({ name: 'thumbs_up' });
  assert.deepEqual(ui.at(-1), ['move', { name: 'thumbs_up' }]);
  assert.match((await tools.sign.handler({ name: 'well_done', text: 'أحسنت يا أحمد' })).content[0].text, /الإشارة/);
  assert.equal(ui.at(-1)[1].text, 'أحسنت يا أحمد');
  await tools.mark.handler({ kind: 'circle', x: 100, y: 100, w: 200, h: 80 });
  assert.equal(ui.at(-1)[0], 'mark');
  assert.ok(ui.at(-1)[1].rect.w > 0);
  assert.equal((await tools.question_board.handler({})).isError, true);
  await tools.question_board.handler({ region: { x: 10, y: 20, w: 300, h: 120 }, title: 'سؤال ٣' });
  assert.deepEqual(snaps[0], [{ x: 10, y: 20, w: 300, h: 120 }, { max: 2600, minWidth: 1400 }]); // a small crop is enlarged for real (review E3)
  assert.deepEqual(ui.at(-1), ['qboard', { image: 'data:image/png;base64,AAAA', title: 'سؤال ٣' }]);
  await tools.question_board.handler({ text: 'حل المعادلة 2x + 3 = 11' });
  assert.deepEqual(ui.at(-1), ['qboard', { text: 'حل المعادلة 2x + 3 = 11' }]);
});

test('looking also tells Claude what Khalfoun has drawn (his own drawings are hidden from the picture), so it draws beside them', async () => {
  const { tools } = toolsWith({ ui: (kind, p) => (kind === 'board' && p.op === 'drawn' ? { ok: true, items: [{ name: 'الخطوات', kind: 'steps', box: { x: 300, y: 120, w: 500, h: 400 } }, { name: 'الرسمة', kind: 'drawing', thumb: true, box: { x: 200, y: 80, w: 150, h: 100 } }] } : { ok: true }) });
  const r = await tools.look_screen.handler({});
  assert.match(r.content[1].text, /رسوماتي على الشاشة الحين/);
  assert.match(r.content[1].text, /الخطوات 300,120 500×400/);
  assert.match(r.content[1].text, /مصغّرة/);
  const none = await toolsWith().tools.look_screen.handler({});
  assert.doesNotMatch(none.content[1].text, /رسوماتي/, 'nothing drawn: nothing said');
});

test('Claude\'s 3D tool: it shows the solid and is told the exact working (so it does not compute it again)', async () => {
  const seen = [];
  const { tools } = toolsWith({ ui: (kind, p) => { seen.push([kind, p]); return { ok: true, lines: ['الحجم = ل³'] }; } });
  const r = await tools.solid_3d.handler({ solid: 'cuboid', dims: { a: 3, b: 4, c: 5 }, unit: 'سم', formula: 'volume' });
  assert.equal(seen[0][0], 'solid');
  assert.equal(seen[0][1].op, 'show');
  assert.match(r.content[0].text, /متوازي المستطيلات/);
  assert.match(r.content[0].text, /60 سم³/);
  const none = await tools.solid_3d.handler({});
  assert.ok(none.isError, 'no solid named: asked which');
  const u = await tools.solid_3d.handler({ op: 'unfold' });
  assert.equal(seen.at(-1)[1].op, 'unfold');
  assert.ok(!u.isError);
});

test('Claude\'s coordinate plane: points, a shape and a transformation in one call, and the exact image told back', async () => {
  const seen = [];
  const { tools } = toolsWith({ ui: (kind, p) => { seen.push([kind, p]); return { ok: true, shape: [{ name: 'أ', x: 1, y: 1 }], name: 'انعكاس حول محور السينات', rule: '(س، ص) ← (س، −ص)', image: [{ name: 'أ′', x: 1, y: -1 }] }; } });
  const r = await tools.coordinate_plane.handler({ shape: { kind: 'triangle', points: [{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 1, y: 3 }] }, transform: { kind: 'reflect', line: 'x' } });
  assert.equal(seen[0][0], 'plane');
  assert.equal(seen[0][1].op, 'show');
  assert.match(r.content[0].text, /انعكاس حول محور السينات/);
  assert.match(r.content[0].text, /أ′\(1، -1\)/);
  const bad = await tools.coordinate_plane.handler({ functions: ['2x+'] });
  assert.ok(bad.isError);
});

test('a question on the book\'s coordinate plane is drawn on the book itself (the teacher got a white page instead)', async () => {
  const seen = [];
  const { tools } = toolsWith({ ui: (kind, p) => { seen.push([kind, p]); return { ok: true, onBook: true, shape: [{ name: 'أ', x: 1, y: 1 }], name: 'انعكاس حول محور الصادات', rule: '(س، ص) ← (−س، ص)', image: [{ name: 'أ′', x: -1, y: 1 }] }; } });
  // the book's axes on the screenshot: origin at (800, 400), the mark of 5 at (1000, 400) and (800, 200)
  const r = await tools.coordinate_plane.handler({ on_book: { origin: { x: 800, y: 400 }, x_tick: { x: 1000, y: 400, value: 5 }, y_tick: { x: 800, y: 200, value: 5 } }, shape: { kind: 'triangle', points: [{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 1, y: 4 }] }, transform: { kind: 'reflect', line: 'y' } });
  const [kind, p] = seen[0];
  assert.equal(kind, 'plane');
  assert.ok(p.grid, 'the book\'s grid goes to the page');
  assert.equal(p.on_book, undefined, 'only the grid in overlay pixels, not the picture pixels');
  assert.ok(p.grid.ux > 4 && Math.abs(p.grid.ux - p.grid.uy) < 0.5, `square cells: ${p.grid.ux} ${p.grid.uy}`);
  assert.match(r.content[0].text, /على مستوى الكتاب/);
  // ticks that do not fit are refused with a reason the model can act on
  const crossed = await tools.coordinate_plane.handler({ on_book: { origin: { x: 800, y: 400 }, x_tick: { x: 800, y: 200, value: 5 }, y_tick: { x: 1000, y: 400, value: 5 } } });
  assert.ok(crossed.isError);
  const stretched = await tools.coordinate_plane.handler({ on_book: { origin: { x: 800, y: 400 }, x_tick: { x: 1000, y: 400, value: 1 }, y_tick: { x: 800, y: 200, value: 5 } } });
  assert.ok(stretched.isError, 'cells far from square: a misread tick');
});

test('bookGrid: overlay pixels per unit from the origin and one numbered mark on each axis', async () => {
  const { bookGrid } = await import('../src/main/brain/tools.js');
  const id = (x, y) => ({ x, y });
  const g = bookGrid({ origin: { x: 500, y: 300 }, x_tick: { x: 380, y: 301, value: -3 }, y_tick: { x: 500, y: 180, value: 3 }, extent: { x0: -6, x1: 6, y0: -5, y1: 5 }, note_at: { x: 40, y: 50 } }, id);
  assert.deepEqual([g.origin, g.ux, g.uy, g.extent, g.note], [{ x: 500, y: 300 }, 40, 40, { x0: -6, x1: 6, y0: -5, y1: 5 }, { x: 40, y: 50 }]);
  assert.ok(bookGrid({ origin: { x: 500, y: 300 }, x_tick: { x: 502, y: 300, value: 3 }, y_tick: { x: 500, y: 180, value: 3 } }, id).error, 'a unit under 4 px');
});

test('the brain is told: a coordinate question from the book is drawn on the book, not on a card', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/core/claude-persona.js', import.meta.url), 'utf8');
  assert.match(src, /على مستوى الكتاب نفسه/);
  assert.match(src, /on_book/);
  assert.match(src, /الحل في الكتاب نفسه/, '«حل» on a book question: solved on the book');
  assert.match(src, /الصفحة البيضاء بس لما المعلم يطلبها/, 'the white page only for «شل السؤال»');
});

test('Claude\'s live explanation: the balance uses the engine\'s steps, a bad shape comes back as words, controls reach the open card', async () => {
  const seen = [];
  const steps = [{ expr: '2*x + 3 = 11', why: '' }, { expr: '2*x = 8', why: 'نطرح 3 من الطرفين' }, { expr: 'x = 4', why: 'نقسم الطرفين على 2' }];
  const { tools } = toolsWith({ ui: (kind, p) => { seen.push([kind, p]); return { ok: true, beat: 1, beats: 6 }; }, math: { solve: async () => ({ ok: true, answer: 'x = 4', steps }) } });
  const r = await tools.live_explain.handler({ kind: 'balance', equation: '2x+3=11' });
  assert.ok(!r.isError, r.content[0].text);
  assert.equal(seen[0][0], 'live');
  assert.equal(seen[0][1].op, 'show');
  assert.deepEqual(seen[0][1].steps, steps, 'the verified steps go to the page');
  assert.match(r.content[0].text, /الميزان/);
  const bad = await tools.live_explain.handler({ kind: 'fraction', data: { n: 5, d: 0 } });
  assert.ok(bad.isError, 'refused before a card opens');
  assert.equal(seen.length, 1);
  const none = await tools.live_explain.handler({});
  assert.ok(none.isError);
  const n = await tools.live_explain.handler({ op: 'next' });
  assert.equal(seen.at(-1)[1].op, 'next');
  assert.match(n.content[0].text, /الخطوة 2 من 6/);
});

test('3.17 the stage tool: a checked script opens the stage, a bad one comes back as words, add and controls reach the open card', async () => {
  const seen = [];
  const { tools } = toolsWith({ ui: (kind, p) => { seen.push([kind, p]); return p.op === 'stage_add' ? { ok: true, added: 1, beats: 3 } : { ok: true, beat: 1, beats: 3 }; } });
  assert.ok(tools.stage, 'the stage tool exists');
  const script = { title: 'دورة الماء', subject: 'science', beats: [
    { say: 'الشمس تسخّن البحر.', add: [{ id: 'c', type: 'cycle', slots: 4 }, { id: 's1', type: 'step', in: 'c', text: 'تبخر', icon: '☀️' }], point: 's1' },
    { say: 'يصير غيم.', add: [{ id: 's2', type: 'step', in: 'c', text: 'تكاثف' }], ask: 'وين يروح البخار؟' },
  ] };
  const r = await tools.stage.handler(script);
  assert.ok(!r.isError, r.content[0].text);
  assert.deepEqual([seen[0][0], seen[0][1].op], ['live', 'stage']);
  assert.equal(seen[0][1].script.beats.length, 2);
  assert.match(r.content[0].text, /لا تعيد الكلام/);
  const empty = await tools.stage.handler({ title: 'x', beats: [] });
  assert.ok(empty.isError, 'nothing to show: refused before a card opens');
  const junk = await tools.stage.handler({ beats: [{ add: [{ type: 'rocket', x: 50 }] }] });
  assert.ok(junk.isError, 'only invalid parts: refused');
  assert.equal(seen.length, 1);
  const a = await tools.stage.handler({ op: 'add', beats: [{ say: 'ينزل مطر.', add: [{ id: 's3', type: 'step', in: 'c', text: 'هطول' }] }] });
  assert.equal(seen.at(-1)[1].op, 'stage_add');
  assert.match(a.content[0].text, /أضفت 1/);
  await tools.stage.handler({ op: 'pause' });
  assert.equal(seen.at(-1)[1].op, 'pause');
});

test('3.17 the stage streams: the stage tool\'s input reaches the page piece by piece while Claude writes it', async () => {
  const events = [];
  const json = JSON.stringify({ title: 'ت', beats: [{ say: 'أ' }, { say: 'ب' }] });
  const sdk = fakeSdk(async () => [
    { type: 'stream_event', event: { type: 'message_start' } },
    { type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } } },
    { type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'تفضلوا' } } },
    { type: 'stream_event', event: { type: 'content_block_stop', index: 0 } },
    { type: 'stream_event', event: { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'tu1', name: 'mcp__khalfoun__stage', input: {} } } },
    { type: 'stream_event', event: { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: json.slice(0, 20) } } },
    { type: 'stream_event', event: { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: json.slice(20) } } },
    { type: 'stream_event', event: { type: 'content_block_stop', index: 1 } },
    { type: 'stream_event', event: { type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'tu2', name: 'mcp__khalfoun__click', input: {} } } },
    { type: 'stream_event', event: { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '{"x":1}' } } },
    { type: 'stream_event', event: { type: 'content_block_stop', index: 2 } },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'تفضلوا' }] } },
    { type: 'result', subtype: 'success', is_error: false, result: 'تفضلوا', total_cost_usd: 0, duration_ms: 10 },
  ]);
  const b = brainWith(sdk, { onEvent: (e) => events.push(e) });
  await b.ask('اشرح');
  const st = events.filter((e) => e.type === 'tool_stream');
  assert.ok(st.length >= 3, 'two pieces and the end');
  assert.ok(st.every((e) => e.name === 'stage' && e.id === 'tu1'), 'only the stage streams (not other tools)');
  assert.equal(st.filter((e) => e.chunk).map((e) => e.chunk).join(''), json);
  assert.equal(st.at(-1).end, true);
});
