// Windows CI: installs ChatGPT's program exactly as the «نزّل ChatGPT» button does (OpenAI's pinned
// official Codex build from npm, SHA-256 checked, unpacked), checks it reports «not signed in»
// cleanly, then has the real program answer one sentence through Khalfoun's own settings with a
// stand-in for OpenAI's server on this PC: it must call Khalfoun's hand and say the reply.
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { z } from 'zod';
import { installCodex, codexInstalled, codexHome } from '../src/main/brain/codex-setup.js';
import { createChatGptBrain, codexEnv } from '../src/main/brain/chatgpt-brain.js';
import { createHandsServer } from '../src/main/brain/hands-server.js';

const fail = (why) => { console.error('FAIL', why); process.exit(1); };
const userData = await mkdtemp(join(tmpdir(), 'kh-codex-install-'));
let last = -1;
const exe = await installCodex({
  userData,
  onProgress: (done, total, phase) => {
    const pct = total ? Math.floor((done / total) * 10) * 10 : 0;
    if (pct !== last || phase === 'unpack') { last = pct; console.log(phase, `${pct}%`); }
  },
});
if (!(await codexInstalled(userData))) fail('not installed');
const env = codexEnv(process.env, { home: codexHome(userData) });
const version = execFileSync(exe, ['--version'], { encoding: 'utf8', env }).trim();
console.log('installed', exe, version);
if (!/codex/i.test(version)) fail('version');
const status = spawnSync(exe, ['login', 'status'], { encoding: 'utf8', env });
const said = `${status.stdout}${status.stderr}`.replace(/\s+/g, ' ').slice(0, 200);
console.log('login status', status.status, said);
if (!/not logged in/i.test(said)) fail('login status');

// One sentence through the real program, Khalfoun's settings and hands, and a local stand-in server.
let called = null;
const hands = createHandsServer({ tools: [{ name: 'open_app', description: 'Open a program.', schema: { name: z.string() },
  handler: async (a) => { called = a; return { content: [{ type: 'text', text: 'فتحت' }] }; } }] });
let n = 0;
const srv = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    if (!req.url.includes('responses')) { res.writeHead(404).end(); return; }
    n += 1;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    ev('response.created', { response: { id: `r${n}` } });
    if (n === 1) ev('response.output_item.done', { item: { type: 'function_call', id: 'fc1', call_id: 'c1', name: 'open_app', namespace: 'mcp__khalfoun', arguments: JSON.stringify({ name: 'الحاسبة' }) } });
    else ev('response.output_item.done', { item: { type: 'message', role: 'assistant', id: 'm1', content: [{ type: 'output_text', text: 'فتحت الحاسبة' }] } });
    ev('response.completed', { response: { id: `r${n}`, usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2, input_tokens_details: { cached_tokens: 0 }, output_tokens_details: { reasoning_tokens: 0 } } } });
    res.end();
  });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const g = createChatGptBrain({
  userData, hands, persona: () => 'أنت خلفون', getSettings: () => ({}), exePath: exe, log: (...a) => console.log('[log]', ...a),
  env: { ...process.env, KHALFOUN_CHECK_KEY: 'x' }, firstWordMs: 60000,
  configExtra: { model_provider: 'check', model_providers: { check: { name: 'check', base_url: `http://127.0.0.1:${srv.address().port}/v1`, wire_api: 'responses', env_key: 'KHALFOUN_CHECK_KEY' } } },
});
const t0 = Date.now();
const r = await g.ask('افتح الحاسبة', {});
console.log('answer', JSON.stringify(r), Date.now() - t0, 'ms');
g.close();
srv.close();
await hands.close();
if (!r.ok || !r.acted || !/الحاسبة/.test(r.text || '')) fail('the sentence was not answered');
if (called?.name !== 'الحاسبة') fail('Khalfoun\'s hand was not called');
await rm(userData, { recursive: true, force: true }).catch(() => {});
console.log('ok');
