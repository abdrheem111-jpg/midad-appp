import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { z } from 'zod';
import { createHandsServer } from '../src/main/brain/hands-server.js';
import { httpError } from '../src/main/brain/openai-brain.js';
import { KEY_MINDS, createKeyBrain, pickModel, checkKey } from '../src/main/brain/key-brains.js';
import { BrainRouter, BRAIN_IDS, EXTRA_BRAIN_IDS, brainLine } from '../src/core/brain-router.js';
import { parseBrainSwitch, switchLine } from '../src/core/brain-intents.js';
import { CloudSecrets, DEFAULT_CLOUD } from '../src/main/secrets.js';
import { OUTBOUND } from '../src/core/approval-record.js';

/** A chat-completions server on 127.0.0.1 that answers from a script and keeps what it was sent. */
async function chatServer(script) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => {
      seen.push({ url: req.url, method: req.method, auth: req.headers.authorization, body: b ? JSON.parse(b) : null });
      const step = script.shift() || { text: 'تم' };
      if (step.status) {
        res.writeHead(step.status, { 'content-type': 'application/json', ...(step.headers || {}) }).end(JSON.stringify({ error: { message: step.why || 'x' } }));
        return;
      }
      if (req.method === 'GET') { res.writeHead(200, { 'content-type': 'application/json' }).end('{"data":[]}'); return; }
      const message = step.calls
        ? { role: 'assistant', content: '', reasoning_content: step.reasoning, tool_calls: step.calls.map((c, i) => ({ id: `c${i}`, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) }
        : { role: 'assistant', content: step.text };
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/v1`, seen, close: () => new Promise((r) => { srv.closeAllConnections?.(); srv.close(r); }) };
}

function handsWith(log) {
  return createHandsServer({ tools: [
    { name: 'open_app', description: 'Open a program.', schema: { name: z.string() }, handler: async (a) => { log.push(a); return { content: [{ type: 'text', text: 'فتحت' }] }; } },
  ] });
}

function keyBrain(id, srv, hands, settings = {}, keys = { [id]: 'k-123' }) {
  return createKeyBrain(id, { hands, getSettings: () => settings, getKey: (k) => keys[k] || '', baseUrl: srv.url, firstWordMs: 5000 });
}

test('4.4: Groq is the free backup in the automatic order; DeepSeek and Kimi only by name', () => {
  assert.deepEqual([...BRAIN_IDS], ['claude', 'chatgpt', 'gemini', 'groq', 'local']); // 5.6: Gemini after the two plans
  assert.deepEqual([...EXTRA_BRAIN_IDS], ['deepseek', 'kimi']);
  const b = (id, manual = false) => ({ id, manual, ask: async () => ({ ok: true, text: id }) });
  const r = new BrainRouter({ brains: [b('claude'), b('groq'), b('deepseek', true), b('kimi', true), { ...b('local'), kind: 'local' }] });
  assert.deepEqual(r.order(), ['claude', 'groq', 'local']);
  assert.equal(r.pin('deepseek'), 'deepseek');
  assert.deepEqual(r.order(), ['deepseek', 'claude', 'groq', 'local']);
  assert.match(brainLine(r.status(), null), /DeepSeek/);
  r.pin(null);
  assert.deepEqual(r.order(), ['claude', 'groq', 'local']);
  assert.equal(new BrainRouter({ brains: [], pinned: 'kimi' }).pinned, 'kimi');
});

test('4.4: «استخدم ديب سيك» and «خلك على كيمي» pick them; while pupils use Khalfoun they say no', () => {
  assert.deepEqual(parseBrainSwitch('استخدم ديب سيك'), { op: 'pin', brain: 'deepseek' });
  assert.deepEqual(parseBrainSwitch('خلك على ديبسيك'), { op: 'pin', brain: 'deepseek' });
  assert.deepEqual(parseBrainSwitch('خلك على كيمي'), { op: 'pin', brain: 'kimi' });
  assert.deepEqual(parseBrainSwitch('استخدم جروك'), { op: 'pin', brain: 'groq' });
  assert.match(switchLine('kimi', 'not_for_pupils'), /لشغلك أنت بس/);
  assert.match(switchLine('deepseek', true), /DeepSeek/);
  assert.match(switchLine('deepseek', false), /مو مربوط/);
});

test('4.4: each key mind talks to its own server with its model, the 15 hands and no thinking aloud', async () => {
  assert.equal(KEY_MINDS.groq.baseUrl, 'https://api.groq.com/openai/v1');
  assert.equal(KEY_MINDS.deepseek.baseUrl, 'https://api.deepseek.com');
  assert.equal(KEY_MINDS.kimi.baseUrl, 'https://api.moonshot.ai/v1');
  assert.equal(pickModel('groq', {}).id, 'openai/gpt-oss-120b');
  assert.equal(pickModel('groq', { keyModels: { groq: 'openai/gpt-oss-20b' } }).id, 'openai/gpt-oss-20b');
  assert.equal(pickModel('groq', { keyModels: { groq: 'made-up' } }).id, 'openai/gpt-oss-120b');
  const log = [];
  const hands = handsWith(log);
  for (const [id, check] of [
    ['groq', (body) => { assert.equal(body.model, 'openai/gpt-oss-120b'); assert.equal(body.include_reasoning, false); assert.equal(body.reasoning_effort, 'low'); assert.equal(body.temperature, 0.3); }],
    ['deepseek', (body) => { assert.equal(body.model, 'deepseek-flash'); assert.deepEqual(body.thinking, { type: 'disabled' }); }],
    ['kimi', (body) => { assert.equal(body.model, 'kimi-k3.1-pro'); assert.equal('temperature' in body, false); }],
  ]) {
    const srv = await chatServer([{ calls: [{ name: 'open_app', args: { name: 'الحاسبة' } }], reasoning: id === 'kimi' ? 'أفكر' : undefined }, { text: 'فتحتها' }]);
    const b = keyBrain(id, srv, hands);
    assert.equal(await b.ready(), true);
    const r = await b.ask('افتح الحاسبة');
    assert.equal(r.ok, true, id);
    assert.equal(r.acted, true);
    assert.equal(r.text, 'فتحتها');
    assert.equal(srv.seen[0].url, '/v1/chat/completions');
    assert.equal(srv.seen[0].auth, 'Bearer k-123');
    check(srv.seen[0].body);
    assert.deepEqual(srv.seen[0].body.tools.map((t) => t.function.name), ['open_app']);
    assert.ok(srv.seen[0].body.messages[0].content.length < 2000, 'the short persona');
    // Kimi gets its own reasoning back beside its tool call; the others send none
    const back = srv.seen[1].body.messages.find((m) => m.role === 'assistant');
    assert.equal(back.reasoning_content, id === 'kimi' ? 'أفكر' : undefined);
    b.close(); await srv.close();
  }
  assert.equal(log.length, 3);
  await hands.close();
});

test('4.4: no key, or DeepSeek/Kimi while pupils use Khalfoun: not ready, nothing is sent', async () => {
  const hands = handsWith([]);
  const srv = await chatServer([]);
  assert.equal(await keyBrain('groq', srv, hands, {}, {}).ready(), false);
  const kids = { kidsMode: true };
  assert.equal(await keyBrain('groq', srv, hands, kids).ready(), true);
  const ds = keyBrain('deepseek', srv, hands, kids);
  assert.equal(await ds.ready(), false);
  assert.deepEqual(await ds.ask('هلا'), { ok: false, error: 'not_for_pupils' });
  assert.equal(await keyBrain('kimi', srv, hands, kids).ready(), false);
  assert.equal(srv.seen.length, 0);
  // the router passes over them and answers with the next mind
  const r = new BrainRouter({ brains: [ds, { id: 'claude', ask: async () => ({ ok: true, text: 'هلا' }) }], pinned: 'deepseek' });
  assert.equal((await r.ask('هلا')).brain, 'claude');
  await srv.close(); await hands.close();
});

test('4.4: Groq\'s per-minute allowance waits seconds; an empty balance or a wrong key moves on', async () => {
  assert.equal(httpError(429, 'Rate limit reached for model in organization on tokens per minute (TPM)', '7'), 'busy');
  assert.equal(httpError(429, 'Rate limit reached ... tokens per day (TPD)', '3600'), 'limit');
  assert.equal(httpError(429, 'rate limit'), 'limit');
  assert.equal(httpError(402, 'Insufficient Balance'), 'limit');
  assert.equal(httpError(401, ''), 'auth');
  const hands = handsWith([]);
  const srv = await chatServer([{ status: 429, headers: { 'retry-after': '5' }, why: 'tokens per minute' }, { status: 402, why: 'Insufficient Balance' }]);
  assert.deepEqual(await keyBrain('groq', srv, hands).ask('هلا'), { ok: false, error: 'busy', acted: false });
  assert.deepEqual(await keyBrain('deepseek', srv, hands).ask('هلا'), { ok: false, error: 'limit', acted: false });
  await srv.close(); await hands.close();
});

test('4.4: «جرّب» asks for the list of models with his key, and costs nothing', async () => {
  const srv = await chatServer([{}, { status: 401 }, { status: 402 }]);
  const ok = await checkKey('groq', 'gsk_x', { baseUrl: srv.url });
  assert.equal(ok.ok, true);
  assert.equal(srv.seen[0].method, 'GET');
  assert.equal(srv.seen[0].url, '/v1/models');
  assert.equal(srv.seen[0].auth, 'Bearer gsk_x');
  assert.deepEqual(await checkKey('deepseek', 'sk-x', { baseUrl: srv.url }), { ok: false, error: 'bad_key' });
  assert.deepEqual(await checkKey('kimi', 'sk-x', { baseUrl: srv.url }), { ok: false, error: 'no_credit' });
  assert.deepEqual(await checkKey('groq', '', { baseUrl: srv.url }), { ok: false, error: 'bad_key' });
  await srv.close();
  const gone = await checkKey('groq', 'gsk_x', { fetchFn: async () => { throw new TypeError('fetch failed'); } });
  assert.deepEqual(gone, { ok: false, error: 'offline' });
});

test('4.4: the keys are kept encrypted, checked for their shape, and never shown to the page', async () => {
  let saved = null;
  const safe = { isEncryptionAvailable: () => true, encryptString: (v) => Buffer.from(`enc:${v}`), decryptString: (b) => b.toString().replace(/^enc:/, '') };
  const s = await new CloudSecrets({ read: async () => saved || DEFAULT_CLOUD, write: async (d) => { saved = structuredClone(d); } }, safe).load();
  assert.equal(await s.update({ groqKey: 'not-a-key' }), 'bad_groq_key');
  assert.equal(await s.update({ deepseekKey: 'gsk_abc' }), 'bad_deepseek_key');
  assert.equal(await s.update({ groqKey: `gsk_${'a'.repeat(40)}`, deepseekKey: `sk-${'b'.repeat(32)}`, kimiKey: `sk-${'c'.repeat(40)}` }), null);
  assert.equal(s.mindKey('groq'), `gsk_${'a'.repeat(40)}`);
  assert.equal(s.mindKey('kimi'), `sk-${'c'.repeat(40)}`);
  assert.equal(s.mindKey('claude'), '');
  assert.ok(!JSON.stringify(saved).includes('aaaa'), 'stored encrypted');
  const st = s.status();
  assert.deepEqual([st.groq, st.deepseek, st.kimi], [true, true, true]);
  assert.ok(!JSON.stringify(st).includes('aaaa'));
  assert.equal(await s.update({ deepseekKey: '' }), null);
  assert.equal(s.status().deepseek, false);
});

test('4.4: where the words go is in the processing record', () => {
  const hosts = OUTBOUND.map((o) => o.host).join(' ');
  for (const h of ['api.groq.com', 'api.deepseek.com', 'api.moonshot.ai']) assert.ok(hosts.includes(h), h);
  const china = OUTBOUND.find((o) => o.host.includes('api.deepseek.com'));
  assert.match(china.country, /الصين/);
  assert.match(china.guard, /الطلاب/);
});
