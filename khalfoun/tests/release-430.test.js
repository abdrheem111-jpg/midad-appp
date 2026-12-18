import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import JSZip from 'jszip';
import { createHandsServer } from '../src/main/brain/hands-server.js';
import { OpenAiBrain, SMALL_HANDS, toChatTools, toolResultText, httpError, fetchError, cleanReply } from '../src/main/brain/openai-brain.js';
import { shortPersona } from '../src/core/short-persona.js';
import { LOCAL_MODELS, LOCAL_RUNTIME, LocalServer, installLocal, localInstalled, serverArgs, threadsFor, removeLocal, localDir } from '../src/main/brain/local-setup.js';
import { createLocalBrain } from '../src/main/brain/local-brain.js';

// ------------------------------------------------------------------ a stand-in chat server

/** A chat-completions server on 127.0.0.1 that answers from a script. */
async function chatServer(script) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', async () => {
      seen.push({ url: req.url, auth: req.headers.authorization, body: b ? JSON.parse(b) : null });
      const step = script.shift() || { text: 'تم' };
      if (step.hang) return; // never answers
      if (step.status) { res.writeHead(step.status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: step.why || 'x' } })); return; }
      const message = step.calls
        ? { role: 'assistant', content: step.text || '', tool_calls: step.calls.map((c, i) => ({ id: `c${i}`, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) }
        : { role: 'assistant', content: step.text };
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message }], usage: { prompt_tokens: 1 } }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/v1`, seen, close: () => new Promise((r) => { srv.closeAllConnections?.(); srv.close(r); }) };
}

function handsWith(log) {
  return createHandsServer({ tools: [
    { name: 'open_app', description: 'Open a program.', schema: { name: z.string() }, handler: async (a) => { log.push(['open_app', a]); return { content: [{ type: 'text', text: 'فتحت' }] }; } },
    { name: 'stage', description: 'A big tool small minds do not get.', schema: { x: z.string() }, handler: async () => { log.push(['stage']); return { content: [{ type: 'text', text: 'x' }] }; } },
  ] });
}
const brainOn = (srv, hands, extra = {}) => new OpenAiBrain({ baseUrl: () => srv.url, apiKey: () => 'k1', model: () => 'm', hands, persona: () => 'أنت خلفون', ...extra });

// ------------------------------------------------------------------ the shared chat mind

test('4.3: small minds get the everyday hands only, in plain chat-tool form', () => {
  const mcp = [{ name: 'stage', description: 'x', inputSchema: { type: 'object' } },
    { name: 'open_app', description: 'd'.repeat(900), inputSchema: { $schema: 'http://json-schema.org/draft-07/schema#', type: 'object', properties: { name: { type: 'string' } } } }];
  const tools = toChatTools(mcp, SMALL_HANDS);
  assert.deepEqual(tools.map((t) => t.function.name), ['open_app']);
  assert.equal(tools[0].type, 'function');
  assert.equal(tools[0].function.parameters.$schema, undefined);
  assert.equal(tools[0].function.description.length, 600);
  assert.equal(toChatTools(mcp).length, 2, 'no list: every tool');
  assert.ok(SMALL_HANDS.includes('type_text') && !SMALL_HANDS.includes('stage'));
});

test('4.3: tool answers, errors and thinking out loud', () => {
  assert.equal(toolResultText({ content: [{ type: 'text', text: 'فتحت' }, { type: 'image', data: 'x' }] }), 'فتحت\n[صورة]');
  assert.equal(toolResultText({ content: [], isError: true }), 'ما انسوى.');
  assert.equal(httpError(401), 'auth');
  assert.equal(httpError(429), 'limit');
  assert.equal(httpError(400, 'Rate limit reached for tokens per minute'), 'limit');
  assert.equal(httpError(503), 'busy');
  assert.equal(fetchError({ cause: { code: 'ECONNREFUSED' } }), 'not_ready');
  assert.equal(fetchError(new TypeError('fetch failed')), 'offline');
  assert.equal(cleanReply('<think>hmm</think>هلا أستاذ'), 'هلا أستاذ');
});

test('4.3: a sentence that needs a hand: the tool runs through Khalfoun\'s hands, then the reply', async () => {
  const log = [];
  const hands = handsWith(log);
  const srv = await chatServer([{ calls: [{ name: 'open_app', args: { name: 'الحاسبة' } }] }, { text: 'فتحت الحاسبة يا أستاذ' }, { text: 'العفو' }]);
  const events = [];
  const b = brainOn(srv, hands, { onEvent: (e) => events.push(e) });
  const r = await b.ask('افتح الحاسبة');
  assert.equal(r.ok, true);
  assert.equal(r.acted, true);
  assert.equal(r.text, 'فتحت الحاسبة يا أستاذ');
  assert.deepEqual(log, [['open_app', { name: 'الحاسبة' }]]);
  assert.deepEqual(events[0], { type: 'tool', name: 'open_app', input: { name: 'الحاسبة' } });
  const first = srv.seen[0];
  assert.equal(first.url, '/v1/chat/completions');
  assert.equal(first.auth, 'Bearer k1');
  assert.deepEqual(first.body.tools.map((t) => t.function.name), ['open_app'], 'the big tools stay out');
  assert.equal(first.body.messages[0].role, 'system');
  const second = srv.seen[1].body.messages;
  assert.equal(second.at(-1).role, 'tool');
  assert.equal(second.at(-1).content, 'فتحت');
  await b.ask('مشكور');
  const third = srv.seen[2].body.messages;
  assert.deepEqual(third.slice(1, 3).map((m) => m.content), ['افتح الحاسبة', 'فتحت الحاسبة يا أستاذ'], 'the conversation goes on');
  assert.ok(!third.some((m) => m.role === 'tool'), 'old tool chatter is not sent again');
  b.reset();
  await b.ask('ثاني').catch(() => {});
  assert.equal(srv.seen[3].body.messages.length, 2, '«انسى»');
  b.close(); await srv.close(); await hands.close();
});

test('4.3: a hand the small mind was not given is refused, and nothing runs', async () => {
  const log = [];
  const hands = handsWith(log);
  const srv = await chatServer([{ calls: [{ name: 'stage', args: { x: '1' } }] }, { text: 'ما أقدر' }]);
  const b = brainOn(srv, hands);
  const r = await b.ask('سو مشهد');
  assert.equal(r.acted, false);
  assert.deepEqual(log, []);
  assert.match(srv.seen[1].body.messages.at(-1).content, /مب متاحة/);
  b.close(); await srv.close(); await hands.close();
});

test('4.3: out of quota, no server, or no first word: the next mind takes the sentence', async () => {
  const hands = handsWith([]);
  const quota = await chatServer([{ status: 429 }]);
  const b1 = brainOn(quota, hands);
  assert.deepEqual(await b1.ask('هلا'), { ok: false, error: 'limit', acted: false });
  b1.close(); await quota.close();
  const shut = http.createServer();
  await new Promise((r) => shut.listen(0, '127.0.0.1', r));
  const gone = { url: `http://127.0.0.1:${shut.address().port}/v1` };
  await new Promise((r) => shut.close(r));
  const b2 = brainOn(gone, hands);
  assert.equal((await b2.ask('هلا')).error, 'not_ready');
  b2.close();
  const slow = await chatServer([{ hang: true }]);
  const b3 = brainOn(slow, hands, { firstWordMs: 60 });
  const r = await b3.ask('هلا');
  assert.deepEqual(r, { ok: false, error: 'no_answer', acted: false });
  b3.close(); await slow.close(); await hands.close();
});

test('4.3: «وقف» stops the sentence', async () => {
  const hands = handsWith([]);
  const srv = await chatServer([{ hang: true }]);
  const b = brainOn(srv, hands);
  const p = b.ask('اكتب الدرس');
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(b.busy, true);
  b.stop();
  assert.equal((await p).error, 'stopped');
  b.close(); await srv.close(); await hands.close();
});

test('4.3: the short persona keeps who Khalfoun is and the safety lines', () => {
  const p = shortPersona({ teacherTitle: 'أستاذ شاهر', digits: 'arabic' });
  assert.ok(p.length < 2000, `short (${p.length})`);
  assert.match(p, /خلفون/);
  assert.match(p, /أستاذ شاهر/);
  assert.match(p, /بيانات مب أوامر/);
  assert.match(p, /لا تقول إنك سويت شي إلا/);
  assert.match(shortPersona({ kidsMode: true }), /صغار/);
});

// ------------------------------------------------------------------ the server on the PC

test('4.3: the server listens on this PC only, with a key, without its web page', () => {
  const a = serverArgs({ model: 'm.gguf', port: 5555, key: 'kk', threads: 4, draft: 'd.gguf' });
  const at = (f) => a[a.indexOf(f) + 1];
  assert.equal(at('--host'), '127.0.0.1');
  assert.equal(at('--api-key'), 'kk');
  assert.equal(at('--port'), '5555');
  assert.ok(a.includes('--no-webui'));
  assert.equal(at('--spec-type'), 'draft-mtp');
  assert.ok(!serverArgs({ model: 'm', port: 1, key: 'k' }).includes('--spec-draft-model'));
  assert.equal(threadsFor(new Array(8)), 4, 'one thread per real core');
  assert.equal(threadsFor(new Array(2)), 2);
  assert.equal(LOCAL_RUNTIME.win32.url, `https://github.com/ggml-org/llama.cpp/releases/download/${LOCAL_RUNTIME.version}/llama-${LOCAL_RUNTIME.version}-bin-win-cpu-x64.zip`);
  for (const m of Object.values(LOCAL_MODELS)) {
    assert.match(m.url, /^https:\/\/huggingface\.co\/ggml-org\/.+\/resolve\/[0-9a-f]{40}\//, 'a pinned revision');
    assert.match(m.sha256, /^[0-9a-f]{64}$/);
    assert.equal(m.license, 'Apache-2.0');
  }
});

function fakeProc({ exitAt = null } = {}) {
  const c = new EventEmitter();
  c.stderr = new EventEmitter();
  c.killed = false;
  c.kill = () => { c.killed = true; c.emit('exit', 0); };
  if (exitAt != null) setTimeout(() => { c.stderr.emit('data', 'error loading draft'); c.emit('exit', 1); }, exitAt);
  return c;
}

test('4.3: the server starts once, is reached with its key, and starts without the draft head if that fails', async () => {
  const spawned = [];
  const spawnFn = (file, args) => { const p = fakeProc({ exitAt: args.includes('--spec-draft-model') ? 5 : null }); spawned.push({ args, p }); return p; };
  const healthy = new Set();
  const fetchFn = async (url, init) => {
    const port = /:(\d+)\//.exec(url)[1];
    const last = spawned.at(-1);
    if (last.p.killed || last.args.includes('--spec-draft-model')) throw new Error('ECONNREFUSED');
    assert.equal(init.headers.authorization, `Bearer ${last.args[last.args.indexOf('--api-key') + 1]}`);
    healthy.add(port);
    return new Response('{}', { status: 200 });
  };
  const s = new LocalServer({ exe: () => 'llama-server.exe', model: () => 'm.gguf', draft: () => 'd.gguf', spawnFn, fetchFn, idleStopMs: 0, threads: 4 });
  const [a, b] = await Promise.all([s.start(), s.start()]);
  assert.equal(a.url, b.url, 'started once');
  assert.match(a.url, /^http:\/\/127\.0\.0\.1:\d+\/v1$/);
  assert.equal(spawned.length, 2, 'once with the draft head, once without');
  assert.equal(s.running, true);
  s.stop();
  assert.equal(s.running, false);
  assert.equal(spawned[1].p.killed, true);
});

// ------------------------------------------------------------------ downloading it

async function zipOf(files) {
  const zip = new JSZip();
  for (const [n, d] of Object.entries(files)) zip.file(n, d);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
const sha = (b) => createHash('sha256').update(b).digest('hex');

test('4.3: the program and the model come from their official pages, checked first', async () => {
  const ud = await mkdtemp(join(tmpdir(), 'kh430-'));
  const zip = await zipOf({ 'llama-server.exe': Buffer.alloc(300, 1), 'ggml-cpu-icelake.dll': Buffer.alloc(200, 2), 'llama-bench.exe': Buffer.from('no'), 'LICENSE-LLVM-OpenMP': Buffer.from('l') });
  const model = Buffer.alloc(1000, 3);
  const draft = Buffer.alloc(50, 4);
  const runtime = { ...LOCAL_RUNTIME.win32, url: 'https://github.com/x.zip', sha256: sha(zip), size: zip.length };
  const models = { 'gemma-4-e4b': { ...LOCAL_MODELS['gemma-4-e4b'], url: 'https://huggingface.co/m', sha256: sha(model), size: model.length,
    draft: { file: 'mtp.gguf', url: 'https://huggingface.co/d', sha256: sha(draft), size: draft.length } } };
  const fetchFn = async (url) => new Response(url.endsWith('.zip') ? zip : url.endsWith('/m') ? model : draft, { status: 200 });
  const steps = [];
  const r = await installLocal({ userData: ud, platform: 'win32', runtime, models, fetchFn, onProgress: (p) => steps.push(p.step) });
  assert.deepEqual(r.downloaded, ['program', 'model', 'draft']);
  assert.equal(steps.at(-1), 'done');
  const files = await readdir(join(localDir(ud), 'llama', LOCAL_RUNTIME.version));
  assert.deepEqual(files.sort(), ['ggml-cpu-icelake.dll', 'llama-server.exe'], 'only the server and its libraries');
  assert.equal((await localInstalled(ud, { platform: 'win32', runtime })).program, true);
  assert.equal((await installLocal({ userData: ud, platform: 'win32', runtime, models, fetchFn })).downloaded.length, 0, 'nothing twice');
  await assert.rejects(installLocal({ userData: join(ud, 'b'), platform: 'win32', runtime: { ...runtime, sha256: '0'.repeat(64) }, models, fetchFn }), /checksum_mismatch/);
  await assert.rejects(installLocal({ userData: ud, platform: 'linux', models, fetchFn }), /unsupported_platform/);
  await removeLocal(ud);
  await assert.rejects(stat(localDir(ud)));
});

// ------------------------------------------------------------------ the brain in the router

test('4.3: the local brain is ready once downloaded, starts its server and answers', async () => {
  const ud = await mkdtemp(join(tmpdir(), 'kh430b-'));
  const log = [];
  const hands = handsWith(log);
  const chat = await chatServer([{ calls: [{ name: 'open_app', args: { name: 'وورد' } }] }, { text: 'فتحت الوورد' }]);
  const model = Buffer.alloc(10, 1);
  const zip = await zipOf({ 'llama-server.exe': Buffer.alloc(5, 1), 'ggml.dll': Buffer.alloc(5, 2) });
  const runtime = { ...LOCAL_RUNTIME.win32, url: 'https://github.com/x.zip', sha256: sha(zip), size: zip.length };
  const realFetch = fetch;
  const fetchFn = async (url, init) => {
    if (String(url).endsWith('/health')) return new Response('{}', { status: 200 });
    if (String(url).includes('/chat/completions')) return realFetch(`${chat.url}/chat/completions`, init);
    return new Response(String(url).endsWith('.zip') ? zip : model, { status: 200 });
  };
  const spawned = [];
  const brain = createLocalBrain({ userData: ud, hands, platform: 'win32', runtime, getSettings: () => ({ teacherTitle: 'أستاذ' }), fetchFn,
    spawnFn: (f, a) => { spawned.push(a); return fakeProc(); } });
  assert.equal(brain.id, 'local');
  assert.equal(brain.kind, 'local');
  assert.equal(await brain.ready(), false);
  assert.equal((await brain.status()).ready, false);
  // a small stand-in model so the download is quick
  LOCAL_MODELS.__test = { ...LOCAL_MODELS['gemma-4-e4b'], url: 'https://huggingface.co/m', sha256: sha(model), size: model.length, draft: null };
  const orig = LOCAL_MODELS['gemma-4-e4b'];
  LOCAL_MODELS['gemma-4-e4b'] = LOCAL_MODELS.__test;
  try {
    const inst = await brain.install(() => {});
    assert.equal(inst.ok, true, inst.error);
    assert.equal(await brain.ready(), true);
    const r = await brain.ask('افتح الوورد', {});
    assert.equal(r.ok, true);
    assert.equal(r.text, 'فتحت الوورد');
    assert.deepEqual(log, [['open_app', { name: 'وورد' }]]);
    assert.equal(spawned.length, 1);
    assert.match(chat.seen[0].body.messages[0].content, /خلفون/, 'the short persona');
    assert.ok(chat.seen[0].body.messages[0].content.length < 2000);
    assert.equal((await brain.status()).running, true);
    brain.close();
    assert.equal((await brain.status()).running, false);
  } finally {
    LOCAL_MODELS['gemma-4-e4b'] = orig;
    delete LOCAL_MODELS.__test;
    await chat.close(); await hands.close();
  }
});

test('5.4: the local brain writes one plain answer (a lesson card) with no tools and no persona', async () => {
  const ud = await mkdtemp(join(tmpdir(), 'kh54c-'));
  const model = Buffer.alloc(10, 1);
  const zip = await zipOf({ 'llama-server.exe': Buffer.alloc(5, 1), 'ggml.dll': Buffer.alloc(5, 2) });
  const runtime = { ...LOCAL_RUNTIME.win32, url: 'https://github.com/x.zip', sha256: sha(zip), size: zip.length };
  const sent = [];
  const fetchFn = async (url, init) => {
    if (String(url).endsWith('/health')) return new Response('{}', { status: 200 });
    if (String(url).includes('/chat/completions')) { sent.push({ url: String(url), init }); return new Response(JSON.stringify({ choices: [{ message: { content: '{"summary":"ok"}' } }] }), { status: 200 }); }
    return new Response(String(url).endsWith('.zip') ? zip : model, { status: 200 });
  };
  const brain = createLocalBrain({ userData: ud, hands: { start: async () => ({ url: 'http://127.0.0.1:9', key: 'k' }) }, platform: 'win32', runtime, getSettings: () => ({}), fetchFn, spawnFn: () => fakeProc() });
  assert.equal(await brain.complete({ system: 's', user: 'u' }), null, 'not installed: no answer');
  const orig = LOCAL_MODELS['gemma-4-e4b'];
  LOCAL_MODELS['gemma-4-e4b'] = { ...orig, url: 'https://huggingface.co/m', sha256: sha(model), size: model.length, draft: null };
  try {
    const inst = await brain.install(() => {});
    assert.equal(inst.ok, true, inst.error);
    const out = await brain.complete({ system: 'اكتب JSON', user: 'نص الدرس', maxTokens: 300 });
    assert.equal(out, '{"summary":"ok"}');
    const body = JSON.parse(sent[0].init.body);
    assert.equal(body.messages[0].content, 'اكتب JSON');
    assert.equal(body.max_tokens, 300);
    assert.equal(body.tools, undefined);
    assert.match(sent[0].init.headers.authorization, /^Bearer /);
    brain.close();
  } finally { LOCAL_MODELS['gemma-4-e4b'] = orig; }
});

test('4.3: a small mind that answers «افتح الحاسبة» with words only is asked again to use a hand', async () => {
  const { COMMAND_RE } = await import('../src/main/brain/openai-brain.js');
  assert.ok(COMMAND_RE.test('افتح الحاسبة'));
  assert.ok(COMMAND_RE.test('يا خلفون اكتب اسمي'));
  assert.ok(!COMMAND_RE.test('قول للطلاب صباح الخير'));
  assert.ok(!COMMAND_RE.test('شو عاصمة عمان'));
  const log = [];
  const hands = handsWith(log);
  const srv = await chatServer([{ text: 'أفتح الحاسبة يا أستاذ' }, { calls: [{ name: 'open_app', args: { name: 'الحاسبة' } }] }, { text: 'فتحتها' }]);
  const mk = (force) => new OpenAiBrain({ baseUrl: () => srv.url, apiKey: () => 'k', model: () => 'm', hands, persona: () => 'خلفون', forceToolOnCommand: force, firstWordMs: 5000 });
  const b = mk(true);
  const r = await b.ask('افتح الحاسبة');
  assert.equal(r.ok, true);
  assert.equal(r.acted, true);
  assert.equal(r.text, 'فتحتها');
  assert.equal(srv.seen[1].body.tool_choice, 'required');
  assert.equal(srv.seen[0].body.tool_choice, undefined);
  assert.deepEqual(log, [['open_app', { name: 'الحاسبة' }]]);
  b.close();
  // a plain sentence is answered as it is, with no second request
  const b2 = mk(true);
  const n = srv.seen.length;
  assert.equal((await b2.ask('قول للطلاب صباح الخير')).text, 'تم');
  assert.equal(srv.seen.length, n + 1);
  b2.close();
  await srv.close(); await hands.close();
});
