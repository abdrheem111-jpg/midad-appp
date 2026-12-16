import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile, stat, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CODEX_FEATURES_OFF, CHATGPT_EFFORT, tomlString, toToml, codexConfig, codexEnv, codexArgs, codexError,
  parseCodexLogin, toolName, ChatGptBrain, createChatGptBrain,
} from '../src/main/brain/chatgpt-brain.js';
import { CODEX_PROGRAM, codexExePath, codexHome, installCodex } from '../src/main/brain/codex-setup.js';
import { extractManyFromTgz } from '../src/main/brain/claude-setup.js';
import { createClaudeMind } from '../src/main/brain/index.js';

// ------------------------------------------------------------------ a fake Codex program

/** A child process that plays back Codex's JSONL lines, then exits. */
function fakeChild(lines, { code = 0, stderr = '', delay = 1, hang = false, auto = false } = {}) {
  const c = new EventEmitter();
  c.stdout = new EventEmitter();
  c.stderr = new EventEmitter();
  c.input = '';
  c.killed = false;
  c.kill = () => { c.killed = true; };
  c.stdin = {
    end: (t) => {
      c.input = String(t ?? '');
      setTimeout(() => {
        for (const l of lines) c.stdout.emit('data', `${typeof l === 'string' ? l : JSON.stringify(l)}\n`);
        if (stderr) c.stderr.emit('data', stderr);
        if (!hang) c.emit('exit', code);
      }, delay);
    },
  };
  if (auto) c.stdin.end(''); // programs that read nothing (login status, logout)
  return c;
}
function fakeSpawn(script) {
  const calls = [];
  const fn = (file, args, opts) => {
    const next = script.shift() || { lines: [] };
    const child = fakeChild(next.lines || [], next);
    calls.push({ file, args, opts, child });
    return child;
  };
  fn.calls = calls;
  return fn;
}
const said = (text, thread = 't-1') => [
  { type: 'thread.started', thread_id: thread },
  { type: 'turn.started' },
  { type: 'item.completed', item: { id: 'i1', type: 'agent_message', text } },
  { type: 'turn.completed', usage: { input_tokens: 5, output_tokens: 2 } },
];
const brainWith = (spawnFn, extra = {}) => new ChatGptBrain({
  exePath: '/x/codex.exe', home: '/x/home', cwd: join(tmpdir(), 'kh420-work'), env: () => ({ CODEX_HOME: '/x/home' }), spawnFn, ...extra,
});

// ------------------------------------------------------------------ settings Codex runs with

test('4.2: Codex settings: only Khalfoun\'s hands, nothing that runs code or browses', () => {
  const toml = codexConfig({ handsUrl: 'http://127.0.0.1:5000/mcp', persona: 'أنا خلفون', instructionsFile: 'C:\\kh\\persona.md', effort: 'low', fast: false });
  assert.match(toml, /^forced_login_method = "chatgpt"$/m);
  assert.match(toml, /^approval_policy = "never"$/m);
  assert.match(toml, /^sandbox_mode = "read-only"$/m);
  assert.match(toml, /^web_search = "disabled"$/m);
  assert.match(toml, /^model_reasoning_effort = "low"$/m);
  assert.match(toml, /^model_instructions_file = "C:\\\\kh\\\\persona\.md"$/m, 'Windows paths are escaped');
  assert.doesNotMatch(toml, /developer_instructions/, 'the persona goes in its own file when there is one');
  assert.doesNotMatch(toml, /service_tier/, 'the faster (dearer) tier only when he turns it on');
  for (const f of ['shell_tool', 'unified_exec', 'computer_use', 'browser_use', 'image_generation', 'plugins', 'memories', 'code_mode_host']) {
    assert.match(toml, new RegExp(`^${f} = false$`, 'm'), f);
  }
  assert.ok(CODEX_FEATURES_OFF.includes('shell_tool'));
  assert.match(toml, /^\[features\.code_mode\]\ndirect_only_tool_namespaces = \["mcp__khalfoun"\]$/m, 'GPT models see the hands as plain tools');
  assert.match(toml, /^\[agents\]\nenabled = false$/m);
  assert.match(toml, /^\[skills\.bundled\]\nenabled = false$/m);
  assert.match(toml, /^\[analytics\]\nenabled = false$/m);
  assert.match(toml, /^\[history\]\npersistence = "none"$/m);
  assert.match(toml, /^\[mcp_servers\.khalfoun\]$/m);
  assert.match(toml, /^url = "http:\/\/127\.0\.0\.1:5000\/mcp"$/m);
  assert.match(toml, /^bearer_token_env_var = "KHALFOUN_HANDS_KEY"$/m, 'the key is never written to disk');
  assert.match(toml, /^default_tools_approval_mode = "approve"$/m);
  assert.doesNotMatch(toml, /^\[mcp_servers\]$/m, 'no empty parent tables');
  const fast = codexConfig({ handsUrl: 'u', persona: 'p', effort: 'low', fast: true, model: 'gpt-5.5' });
  assert.match(fast, /^service_tier = "fast"$/m);
  assert.match(fast, /^model = "gpt-5\.5"$/m);
  assert.match(fast, /^developer_instructions = "p"$/m, 'no file: the persona goes in the settings');
  assert.deepEqual(CHATGPT_EFFORT, { fast: 'low', smart: 'medium', best: 'high' });
});

test('4.2: TOML strings are escaped and tables nest', () => {
  assert.equal(tomlString('a"b\\c\nd'), '"a\\"b\\\\c\\nd"');
  assert.equal(toToml({ a: 1, b: { c: true, d: { e: ['x', 'y'] } } }), 'a = 1\n\n[b]\nc = true\n\n[b.d]\ne = ["x", "y"]');
});

test('4.2: Codex never sees API keys from the computer, only its own home and the hands\' key', () => {
  const env = codexEnv({ PATH: '/bin', OPENAI_API_KEY: 'sk-x', OPENAI_BASE_URL: 'http://evil', CODEX_API_KEY: 'k', codex_home: 'h' }, { home: '/kh', handsKey: 'hk' });
  assert.equal(env.PATH, '/bin');
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.OPENAI_BASE_URL, undefined);
  assert.equal(env.CODEX_API_KEY, undefined);
  assert.equal(env.codex_home, undefined);
  assert.equal(env.CODEX_HOME, '/kh');
  assert.equal(env.KHALFOUN_HANDS_KEY, 'hk');
});

test('4.2: the command line: read-only, JSON, resume and pictures', () => {
  assert.deepEqual(codexArgs(), ['exec', '--experimental-json', '--skip-git-repo-check', '--sandbox', 'read-only']);
  const a = codexArgs({ threadId: 'th', images: ['s.png'], model: 'gpt-5.5', cwd: '/w' });
  assert.deepEqual(a.slice(5), ['--model', 'gpt-5.5', '--cd', '/w', 'resume', 'th', '--image', 's.png']);
});

test('4.2: Codex errors become the router\'s words (so the next mind takes over when it should)', () => {
  assert.equal(codexError('Not logged in'), 'auth');
  assert.equal(codexError('401 Unauthorized'), 'auth');
  assert.equal(codexError("You've hit your usage limit. Upgrade to Pro"), 'limit');
  assert.equal(codexError('429 Too Many Requests'), 'limit');
  assert.equal(codexError('503 Service Unavailable'), 'busy');
  assert.equal(codexError('spawn codex.exe ENOENT'), 'no_program');
  assert.equal(codexError('error sending request for url'), 'offline');
  assert.equal(codexError('something else'), 'failed');
  assert.deepEqual(parseCodexLogin('Logged in using ChatGPT', true), { loggedIn: true, method: 'chatgpt' });
  assert.deepEqual(parseCodexLogin('Not logged in', false), { loggedIn: false, method: null });
  assert.equal(toolName({ server: 'khalfoun', tool: 'open_app' }), 'open_app');
  assert.equal(toolName({ name: 'mcp__khalfoun__click' }), 'click');
});

// ------------------------------------------------------------------ one sentence

test('4.2: a sentence is answered, and the next one continues the same conversation', async () => {
  const spawnFn = fakeSpawn([{ lines: said('هلا أستاذ') }, { lines: said('تم', 't-1') }]);
  const texts = [];
  const b = brainWith(spawnFn, { onEvent: (e) => texts.push(e) });
  const r = await b.ask('سلام');
  assert.deepEqual({ ok: r.ok, text: r.text, acted: r.acted }, { ok: true, text: 'هلا أستاذ', acted: false });
  assert.equal(spawnFn.calls[0].child.input, 'سلام', 'the sentence goes in on stdin, never on the command line');
  assert.ok(!spawnFn.calls[0].args.includes('سلام'));
  assert.deepEqual(texts, [{ type: 'text', text: 'هلا أستاذ' }]);
  await b.ask('افتح الحاسبة');
  assert.deepEqual(spawnFn.calls[1].args.slice(-2), ['resume', 't-1']);
  b.reset();
  await b.ask('ثاني').catch(() => {});
  assert.ok(!spawnFn.calls[2].args.includes('resume'), '«انسى» starts a new conversation');
});

test('4.2: a tool call marks the turn as acted (never sent to a second mind) and is shown', async () => {
  const events = [];
  const spawnFn = fakeSpawn([{ lines: [
    { type: 'thread.started', thread_id: 't' },
    { type: 'item.started', item: { id: 'm', type: 'mcp_tool_call', server: 'khalfoun', tool: 'open_app', arguments: { name: 'calc' } } },
    { type: 'item.completed', item: { id: 'm', type: 'mcp_tool_call', server: 'khalfoun', tool: 'open_app', status: 'completed' } },
    { type: 'item.completed', item: { id: 'a', type: 'agent_message', text: 'فتحتها' } },
    { type: 'turn.completed', usage: {} },
  ] }]);
  const r = await brainWith(spawnFn, { onEvent: (e) => events.push(e) }).ask('افتح الحاسبة');
  assert.equal(r.ok, true);
  assert.equal(r.acted, true);
  assert.deepEqual(events[0], { type: 'tool', name: 'open_app', input: { name: 'calc' } });
});

test('4.2: signed out or out of credit: the error says so, and nothing was done', async () => {
  const spawnFn = fakeSpawn([
    { lines: [{ type: 'thread.started', thread_id: 't' }, { type: 'turn.failed', error: { message: "You've hit your usage limit" } }], code: 1 },
    { lines: [], code: 1, stderr: 'Error: Not logged in' },
  ]);
  const b = brainWith(spawnFn);
  assert.deepEqual(await b.ask('هلا'), { ok: false, error: 'limit', acted: false });
  assert.deepEqual(await b.ask('هلا'), { ok: false, error: 'auth', acted: false });
});

test('4.2: silence before a first word lets another mind answer; «وقف» stops the turn', async () => {
  const silent = fakeSpawn([{ lines: [{ type: 'thread.started', thread_id: 't' }, { type: 'turn.started' }], hang: true }]);
  const r = await brainWith(silent, { firstWordMs: 30 }).ask('هلا');
  assert.deepEqual(r, { ok: false, error: 'no_answer', acted: false });
  assert.equal(silent.calls[0].child.killed, true);
  const slow = fakeSpawn([{ lines: [{ type: 'item.started', item: { type: 'reasoning', text: '' } }], hang: true }]);
  const b = brainWith(slow);
  const p = b.ask('اكتب الدرس');
  await new Promise((res) => setTimeout(res, 20));
  assert.equal(b.busy, true);
  b.stop();
  assert.deepEqual(await p, { ok: false, error: 'stopped', acted: false });
  assert.equal(b.busy, false);
});

test('4.2: a lost conversation starts again on the next sentence', async () => {
  const spawnFn = fakeSpawn([{ lines: said('أول', 'old') }, { lines: [], code: 1, stderr: 'Error: no rollout found for thread id old' }, { lines: said('جديد', 'new') }]);
  const b = brainWith(spawnFn);
  await b.ask('1');
  assert.equal((await b.ask('2')).ok, false);
  await b.ask('3');
  assert.ok(!spawnFn.calls[2].args.includes('resume'));
});

test('4.2: a screenshot goes to ChatGPT as a picture and is removed afterwards', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'kh420-img-'));
  const spawnFn = fakeSpawn([{ lines: said('شفت الشاشة') }]);
  const b = brainWith(spawnFn, { cwd });
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  const r = await b.ask('شو في الشاشة؟', { image: { data: png, mime: 'image/png' } });
  assert.equal(r.ok, true);
  const args = spawnFn.calls[0].args;
  const img = args[args.indexOf('--image') + 1];
  assert.match(img, /screen-\d+-1\.png$/);
  await new Promise((res) => setTimeout(res, 20));
  assert.deepEqual(await readdir(cwd), [], 'the picture is not kept');
});

// ------------------------------------------------------------------ the brain in the mind

test('4.2: installed, signed in through the browser, then ready', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'kh420-ud-'));
  const emitted = [];
  let signedIn = false;
  const spawnFn = (file, args) => {
    if (args[0] === 'login' && args[1] === 'status') return fakeChild([signedIn ? 'Logged in using ChatGPT' : 'Not logged in'], { code: signedIn ? 0 : 1, auto: true });
    if (args[0] === 'login') {
      const c = fakeChild([], { hang: true });
      setTimeout(() => {
        c.stderr.emit('data', 'Starting local login server on http://localhost:1455.\nIf your browser did not open, navigate to this URL to authenticate:\n\nhttps://auth.openai.com/oauth/authorize?response_type=code&client_id=app_x\n');
        setTimeout(() => { signedIn = true; c.emit('exit', 0); }, 10);
      }, 5);
      return c;
    }
    if (args[0] === 'logout') { signedIn = false; return fakeChild([], { code: 0, auto: true }); }
    return fakeChild(said('هلا'));
  };
  const hands = { start: async () => ({ url: 'http://127.0.0.1:1/mcp', key: 'k' }) };
  const g = createChatGptBrain({ userData, exePath: '/x/codex.exe', hands, persona: () => 'أنا خلفون', getSettings: () => ({ chatgptSpeed: 'smart' }), emit: (e) => emitted.push(e), spawnFn });
  assert.equal(g.id, 'chatgpt');
  assert.equal(await g.ready(), false);
  const st = await g.status();
  assert.equal(st.installed, true);
  assert.equal(st.loggedIn, false);
  assert.equal(st.speed, 'smart');
  const r = await g.signIn();
  assert.equal(r.ok, true);
  assert.deepEqual(emitted[0], { type: 'login', brain: 'chatgpt', step: 'browser', url: 'https://auth.openai.com/oauth/authorize?response_type=code&client_id=app_x' });
  assert.deepEqual(emitted.at(-1), { type: 'login', brain: 'chatgpt', step: 'done' });
  assert.equal(await g.ready(), true);
  const a = await g.ask('هلا');
  assert.equal(a.text, 'هلا');
  const toml = await readFile(join(codexHome(userData), 'config.toml'), 'utf8');
  assert.match(toml, /model_reasoning_effort = "medium"/);
  assert.equal(await readFile(join(codexHome(userData), 'khalfoun-persona.md'), 'utf8'), 'أنا خلفون');
  await g.signOut();
  assert.equal((await g.status()).loggedIn, false);
  g.close();
});

test('4.2: ChatGPT answers when Claude is out, and «وقف» reaches it too', async () => {
  const sdk = {
    tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
    createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
    query({ prompt }) {
      const it = prompt[Symbol.asyncIterator]();
      async function* run() {
        yield { type: 'system', subtype: 'init', session_id: 's' };
        for (;;) { const { done } = await it.next(); if (done) return; yield { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'usage limit reached', errors: [] }; }
      }
      const g = run(); g.interrupt = async () => {}; g.close = () => {}; return g;
    },
  };
  let stopped = 0;
  const gpt = () => ({ id: 'chatgpt', kind: 'cloud', ready: async () => true, ask: async () => ({ ok: true, text: 'من شات' }), stop: () => { stopped += 1; } });
  const mind = createClaudeMind({
    userData: join(tmpdir(), `kh420-${Math.random().toString(36).slice(2)}`), exePath: '/tmp/claude.exe', platform: 'linux', sdk,
    eyes: { look: async () => ({ ok: false }), find: async () => ({ ok: true, boxes: [] }), changed() {}, screen: null },
    run: async () => ({ ok: true }), hideWhile: (fn) => fn(), send() {}, log() {}, getSettings: () => ({ mind: 'claude' }), brains: [gpt],
  });
  const r = await mind.ask('هلا', {});
  assert.equal(r.brain, 'chatgpt');
  mind.stop();
  assert.equal(stopped, 1);
  mind.close();
});

// ------------------------------------------------------------------ installing the program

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

test('4.2: several files come out of the package in one pass; a missing one fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh420-tgz-'));
  const a = Buffer.alloc(1000, 1); const b = Buffer.alloc(3000, 2);
  await writeFile(join(dir, 'p.tgz'), tgz({ 'package/a': a, 'package/skip': Buffer.from('x'), 'package/b': b }));
  await extractManyFromTgz(join(dir, 'p.tgz'), { 'package/a': join(dir, 'a'), 'package/b': join(dir, 'b') });
  assert.deepEqual(await readFile(join(dir, 'a')), a);
  assert.deepEqual(await readFile(join(dir, 'b')), b);
  await assert.rejects(extractManyFromTgz(join(dir, 'p.tgz'), { 'package/a': join(dir, 'a2'), 'package/none': join(dir, 'n') }), /entry_not_found/);
});

test('4.2: ChatGPT\'s program is the official pinned build, checked before it is unpacked', async () => {
  assert.equal(CODEX_PROGRAM.win32.url, `https://registry.npmjs.org/@openai/codex/-/codex-${CODEX_PROGRAM.version}-win32-x64.tgz`);
  assert.match(CODEX_PROGRAM.win32.sha256, /^[0-9a-f]{64}$/);
  assert.equal(codexExePath('/u', 'linux'), null);
  const dir = await mkdtemp(join(tmpdir(), 'kh420-inst-'));
  const exe = Buffer.alloc(5000, 9);
  const pkg = tgz({ 'package/x/bin/codex.exe': exe, 'package/x/helper.exe': Buffer.from('h') });
  const sha256 = createHash('sha256').update(pkg).digest('hex');
  const fetchFn = async () => new Response(pkg, { status: 200, headers: { 'content-length': String(pkg.length) } });
  const program = { url: 'https://registry.npmjs.org/x.tgz', sha256, size: pkg.length, exe: 'bin/codex.exe',
    files: { 'package/x/bin/codex.exe': 'bin/codex.exe', 'package/x/helper.exe': 'res/helper.exe' } };
  const phases = [];
  const out = await installCodex({ userData: dir, platform: 'win32', fetchFn, program, onProgress: (d, t, p) => phases.push(p) });
  assert.deepEqual(await readFile(out), exe);
  assert.equal(String(await readFile(join(out, '..', '..', 'res', 'helper.exe'))), 'h');
  assert.ok(phases.includes('unpack'));
  await assert.rejects(stat(join(out, '..', '..', 'package.tgz')), 'the download is removed');
  assert.ok((await stat(codexHome(dir))).isDirectory());
  await assert.rejects(installCodex({ userData: join(dir, 'b'), platform: 'win32', fetchFn, program: { ...program, sha256: '0'.repeat(64) } }), /checksum_mismatch/);
});
