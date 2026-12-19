// 5.6 «Gemini بدل Claude»: Gemini as a full mind (every hand), the words said as they come, and the
// screen picture going with the sentence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { khalfounTools } from '../src/main/brain/tools.js';
import { createHandsServer } from '../src/main/brain/hands-server.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { OpenAiBrain, toChatTools, speakableStream, readChatStream } from '../src/main/brain/openai-brain.js';
import { createGeminiBrain, geminiError, GEMINI } from '../src/main/brain/gemini-brain.js';
import { geminiSchema, reviveJson } from '../src/core/gemini-schema.js';
import { BrainRouter, BRAIN_IDS } from '../src/core/brain-router.js';
import { parseBrainSwitch, switchLine } from '../src/core/brain-intents.js';
import { coreRules, MIND_ADAPTERS } from '../src/core/mind-rules.js';

const sse = (chunks) => new Response(new ReadableStream({
  start(c) {
    for (const ch of chunks) c.enqueue(new TextEncoder().encode(typeof ch === 'string' ? ch : `data: ${JSON.stringify(ch)}\n\n`));
    c.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
    c.close();
  },
}), { status: 200, headers: { 'content-type': 'text/event-stream' } });

const FORBIDDEN = ['additionalProperties', 'propertyNames', '$schema', 'const', 'exclusiveMinimum', 'exclusiveMaximum'];
function badKeys(s, path = '', out = []) {
  if (!s || typeof s !== 'object') return out;
  for (const [k, v] of Object.entries(s)) {
    if (path.endsWith('.properties')) { badKeys(v, `${path}.${k}`, out); continue; }
    if (FORBIDDEN.includes(k)) out.push(`${path}.${k}`);
    if (k === 'enum' && s.type !== 'string') out.push(`${path}.enum on ${s.type}`);
    if (k === 'type' && Array.isArray(v)) out.push(`${path}.type[]`);
    if (v && typeof v === 'object') badKeys(v, `${path}.${k}`, out);
  }
  return out;
}

async function realToolList() {
  const tools = khalfounTools({ digits: () => 'arabic', run: async () => ({ ok: true }), ui: async () => null, log: () => {} });
  const hands = createHandsServer({ tools });
  const { url, key } = await hands.start();
  const client = new Client({ name: 't', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  const list = (await client.listTools()).tools;
  await client.close(); await hands.close();
  return { list, count: tools.length };
}

test('5.6: every one of Khalfoun\'s tools goes to Gemini in a shape it takes', async () => {
  const { list, count } = await realToolList();
  assert.ok(count >= 80, `all the hands (${count})`);
  const chat = toChatTools(list, null, { schemas: 'gemini', descMax: 480 });
  assert.equal(chat.length, count, 'no tool left out (Word, PDF, camera, stage…)');
  for (const n of ['office_pdf', 'camera_pick', 'stage', 'screen_write', 'look_screen', 'do_steps', 'school_template']) assert.ok(chat.some((t) => t.function.name === n), n);
  for (const t of chat) {
    assert.deepEqual(badKeys(t.function.parameters || {}), [], t.function.name);
    assert.ok(t.function.description.length <= 480, t.function.name);
    if (t.function.parameters) assert.ok(Object.keys(t.function.parameters.properties).length, `${t.function.name}: an object with fields`);
  }
  // a tool that takes nothing has no parameters at all (Gemini refuses an empty object)
  assert.equal(chat.find((t) => t.function.name === 'screen_clear').function.parameters, undefined);
  // maps are asked for as JSON text, and the way back is known
  assert.deepEqual(chat.jsonPaths.get('school_template'), [['values']]);
  assert.deepEqual(chat.jsonPaths.get('stage').map((p) => p.join('.')).sort(), ['beats.[]', 'params']);
  // without the Gemini form, the plain JSON Schema as before (ChatGPT, Groq, the PC)
  assert.ok(toChatTools(list).every((t) => t.function.parameters && !t.function.parameters.$schema));
});

test('5.6: geminiSchema keeps choices, numbers and nesting; reviveJson brings maps back', () => {
  const zs = z.object({
    kind: z.union([z.literal('translate'), z.literal('rotate')]),
    value: z.union([z.number(), z.string()]),
    n: z.number().positive(),
    values: z.record(z.string(), z.string()),
    beats: z.array(z.object({}).passthrough()),
    size: z.enum(['s', 'm']).optional(),
  });
  const json = z.toJSONSchema ? z.toJSONSchema(zs) : null;
  if (!json) return; // older zod: covered by the real tool list above
  const { schema, json: paths } = geminiSchema(json);
  assert.deepEqual(schema.properties.kind, { type: 'string', enum: ['translate', 'rotate'] });
  assert.equal(schema.properties.value.type, 'string');
  assert.equal(schema.properties.n.minimum, 0);
  assert.equal(schema.properties.values.type, 'string');
  assert.equal(schema.properties.beats.items.type, 'string');
  assert.deepEqual(schema.properties.size.enum, ['s', 'm']);
  const back = reviveJson({ values: '{"الاسم":"خلفون"}', beats: ['{"a":1}', { b: 2 }], kind: 'rotate' }, paths);
  assert.deepEqual(back, { values: { الاسم: 'خلفون' }, beats: [{ a: 1 }, { b: 2 }], kind: 'rotate' });
  assert.deepEqual(reviveJson({ values: 'مب جيسون' }, paths), { values: 'مب جيسون' }, 'not JSON: left for the tool\'s own check');
});

test('5.6: a streamed answer is read into one message; tool calls (and Gemini\'s signature) are kept', async () => {
  const pieces = [];
  const res = sse([
    { choices: [{ delta: { content: 'هلا ' } }] },
    { choices: [{ delta: { content: 'والله. ' } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: 'open_app', arguments: '{"name":' } , extra_content: { google: { thought_signature: 'SIG' } } }] } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '"الحاسبة"}' } }] } }] },
    { choices: [], usage: { total_tokens: 9 } },
  ]);
  const got = await readChatStream(res.body, { onDelta: (d) => pieces.push(d) });
  assert.deepEqual(pieces, ['هلا ', 'والله. ']);
  assert.equal(got.message.content, 'هلا والله. ');
  assert.deepEqual(got.message.tool_calls, [{ id: 'c1', type: 'function', function: { name: 'open_app', arguments: '{"name":"الحاسبة"}' }, extra_content: { google: { thought_signature: 'SIG' } } }]);
  assert.deepEqual(got.usage, { total_tokens: 9 });
});

test('5.6: thinking out loud is never said, even split across pieces', () => {
  const s = speakableStream();
  const out = ['<th', 'ink>خطة سرية', '</think>', 'هلا ', 'يا أستاذ', ' <|end', '|>'].map((p) => s.push(p)).join('');
  assert.equal(out, 'هلا يا أستاذ ');
});

test('5.6: Gemini answers with every hand, sees the screen, and its words start before the turn ends', async () => {
  const seen = [];
  const tools = [
    { name: 'open_app', description: 'Open a program.', schema: { name: z.string() }, handler: async ({ name }) => { seen.push(['open_app', name]); return { content: [{ type: 'text', text: `فتحت ${name}` }] }; } },
    { name: 'office_pdf', description: 'Save as PDF.', schema: {}, handler: async () => ({ content: [{ type: 'text', text: 'تم' }] }) },
    { name: 'look_screen', description: 'Look.', schema: {}, handler: async () => ({ content: [{ type: 'image', data: 'AAAA', mimeType: 'image/jpeg' }, { type: 'text', text: 'الشاشة' }] }) },
  ];
  const hands = createHandsServer({ tools });
  const bodies = [];
  let call = 0;
  const fetchFn = async (url, init) => {
    assert.match(String(url), /generativelanguage\.googleapis\.com\/v1beta\/openai\/chat\/completions$/);
    assert.equal(init.headers.authorization, 'Bearer AQ.test');
    bodies.push(JSON.parse(init.body));
    call += 1;
    if (call === 1) return sse([{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'a', function: { name: 'look_screen', arguments: '{}' } }] } }] }]);
    if (call === 2) return sse([{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'b', function: { name: 'open_app', arguments: '{"name":"الحاسبة"}' } }] } }] }]);
    return sse([{ choices: [{ delta: { content: 'فتحت ' } }] }, { choices: [{ delta: { content: 'الحاسبة.' } }] }]);
  };
  const events = [];
  const b = createGeminiBrain({ hands, getSettings: () => ({}), getKey: () => 'AQ.test', persona: (m) => `persona:${m}`, fetchFn, emit: (e) => events.push(e) });
  assert.equal(await b.ready(), true);
  const r = await b.ask('افتح الحاسبة', { image: { data: 'QkFTRTY0', mime: 'image/png' } });
  assert.equal(r.ok, true);
  assert.equal(r.text, 'فتحت الحاسبة.');
  assert.equal(r.acted, true);
  assert.deepEqual(seen, [['open_app', 'الحاسبة']]);
  // all hands, the full persona, the model he picked, streamed
  assert.deepEqual(bodies[0].tools.map((t) => t.function.name).sort(), ['look_screen', 'office_pdf', 'open_app']);
  assert.equal(bodies[0].messages[0].content, 'persona:gemini');
  assert.equal(bodies[0].model, GEMINI.models[0].id);
  assert.equal(bodies[0].stream, true);
  assert.equal(bodies[0].reasoning_effort, 'low');
  // the picture with the sentence, and the tool's picture after its answer
  const user = bodies[0].messages.at(-1);
  assert.equal(user.content[1].image_url.url, 'data:image/png;base64,QkFTRTY0');
  const after = bodies[1].messages.at(-1);
  assert.equal(after.role, 'user');
  assert.equal(after.content[1].image_url.url, 'data:image/jpeg;base64,AAAA');
  assert.ok(!('picture' in after), 'the page\'s own mark never goes to Google');
  // words came as pieces (said at once by the page), then the whole block
  assert.deepEqual(events.filter((e) => e.type === 'delta').map((e) => e.text), ['فتحت ', 'الحاسبة.']);
  assert.ok(events.some((e) => e.type === 'text' && e.text === 'فتحت الحاسبة.'));
  b.close(); await hands.close();
});

test('5.6: Gemini never answers in kids mode; a wrong key or a used-up day moves to the next mind', async () => {
  const b = createGeminiBrain({ hands: { start: async () => ({}) }, getSettings: () => ({ kidsMode: true }), getKey: () => 'AQ.x', persona: () => '' });
  assert.equal(await b.ready(), false);
  assert.equal(geminiError(400, '{"error":{"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}'), 'auth');
  assert.equal(geminiError(429, 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 250, GenerateRequestsPerDayPerProjectPerModel'), 'limit');
  assert.equal(geminiError(429, 'per minute'), 'busy');
  assert.equal(geminiError(500, ''), null);
  assert.equal(switchLine('gemini', 'not_for_pupils').includes('الطلاب'), true);
});

test('5.6: Claude out of credit → Gemini takes the same sentence; «خلك على جيميناي» puts it first', async () => {
  assert.deepEqual([...BRAIN_IDS], ['claude', 'chatgpt', 'gemini', 'groq', 'local']);
  const asked = [];
  const mk = (id, res) => ({ id, ask: async () => { asked.push(id); return res; } });
  const r = new BrainRouter({ brains: [mk('claude', { ok: false, error: 'limit' }), mk('gemini', { ok: true, text: 'هلا' }), mk('groq', { ok: true, text: 'x' })] });
  const a = await r.ask('اشرح الكسور');
  assert.equal(a.brain, 'gemini');
  assert.deepEqual(asked, ['claude', 'gemini']);
  assert.deepEqual(r.order(), ['gemini', 'groq', 'claude'], 'Claude rests at the back while its plan is out');
  for (const s of ['خلك على جيميناي', 'استخدم جمناي', 'حول على Gemini', 'خلك على العقل جيمناي']) assert.deepEqual(parseBrainSwitch(s), { op: 'pin', brain: 'gemini' }, s);
  assert.equal(parseBrainSwitch('خل الصوت جيميناي'), null, 'the voice, not the mind');
  assert.equal(parseBrainSwitch('استخدم قوقل كروم'), null);
  assert.ok(coreRules({ mind: 'gemini' }).includes(MIND_ADAPTERS.gemini));
});

test('5.6: the mind on the PC and Groq stream too, and a non-streamed answer still works', async () => {
  const hands = createHandsServer({ tools: [{ name: 'feel', description: 'Feel.', schema: {}, handler: async () => ({ content: [{ type: 'text', text: 'تم' }] }) }] });
  const events = [];
  const brain = new OpenAiBrain({ baseUrl: () => 'http://x/v1', apiKey: () => 'k', model: () => 'm', hands, persona: () => '', stream: true,
    onEvent: (e) => events.push(e),
    fetchFn: async () => new Response(JSON.stringify({ choices: [{ message: { content: 'جواب كامل' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }) });
  const r = await brain.ask('مرحبا');
  assert.equal(r.text, 'جواب كامل');
  assert.ok(events.some((e) => e.type === 'delta' && e.text === 'جواب كامل'));
  brain.close(); await hands.close();
});

test('5.6: a model name Google refuses is tried once more with the fixed name', async () => {
  const hands = createHandsServer({ tools: [{ name: 'feel', description: 'Feel.', schema: {}, handler: async () => ({ content: [{ type: 'text', text: 'تم' }] }) }] });
  const models = [];
  const fetchFn = async (url, init) => {
    const body = JSON.parse(init.body);
    models.push(body.model);
    if (body.model === 'gemini-flash-latest') return new Response('{"error":{"code":404,"message":"models/gemini-flash-latest is not found"}}', { status: 404 });
    return sse([{ choices: [{ delta: { content: 'تمام.' } }] }]);
  };
  const b = createGeminiBrain({ hands, getSettings: () => ({}), getKey: () => 'AQ.k', persona: () => '', fetchFn });
  const r = await b.ask('هلا');
  assert.equal(r.ok, true);
  assert.deepEqual(models, ['gemini-flash-latest', 'gemini-3.8-flash']);
  await b.ask('هلا');
  assert.equal(models.at(-1), 'gemini-3.8-flash', 'remembered for the rest of the run');
  b.close(); await hands.close();
});

test('5.6 speed: the first words reach the voice long before the whole answer is written', async () => {
  const hands = createHandsServer({ tools: [{ name: 'feel', description: 'Feel.', schema: {}, handler: async () => ({ content: [{ type: 'text', text: 'تم' }] }) }] });
  // a reply written in 4 sentences, 150 ms apart (a model writing a short explanation)
  const slow = () => new Response(new ReadableStream({
    async start(c) {
      for (const s of ['الكسر جزء من كل. ', 'البسط فوق. ', 'والمقام تحت. ', 'تمام؟']) {
        await new Promise((r) => setTimeout(r, 150));
        c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: s } }] })}\n\n`));
      }
      c.enqueue(new TextEncoder().encode('data: [DONE]\n\n')); c.close();
    },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const timeTo = async (stream) => {
    let first = null;
    const t0 = performance.now();
    const brain = new OpenAiBrain({ baseUrl: () => 'http://x/v1', apiKey: () => 'k', model: () => 'm', hands, persona: () => '', stream,
      onEvent: (e) => { if ((e.type === 'delta' || e.type === 'text') && first === null) first = performance.now() - t0; },
      fetchFn: async () => (stream ? slow() : (await new Promise((r) => setTimeout(r, 600)), new Response(JSON.stringify({ choices: [{ message: { content: 'الكسر جزء من كل. البسط فوق. والمقام تحت. تمام؟' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }))) });
    const r = await brain.ask('اشرح الكسر');
    const all = performance.now() - t0;
    brain.close();
    return { first, all, ok: r.ok };
  };
  const before = await timeTo(false);
  const after = await timeTo(true);
  assert.ok(before.ok && after.ok);
  assert.ok(after.first < 350, `first words streamed at ${Math.round(after.first)} ms`);
  assert.ok(before.first >= 590, `without streaming the first words wait for the whole answer (${Math.round(before.first)} ms)`);
  await hands.close();
});

test('5.6 speed: the voice service\'s line is opened while his words are recognised (once in 20 s, no key sent)', async () => {
  const { createVoiceRouter } = await import('../src/main/voice/providers.js');
  const calls = [];
  let t = 1000;
  const v = createVoiceRouter({ secrets: { azure: { key: 'k', region: 'uaenorth' }, data: { use: {} } }, settings: () => ({ voiceProvider: 'azure' }), now: () => t,
    fetchFn: async (url, init) => { calls.push([url, init.method, JSON.stringify(init.headers || {})]); return new Response(null, { status: 405 }); } });
  assert.equal(v.warm(), 'uaenorth.tts.speech.microsoft.com');
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(calls.map((c) => c.slice(0, 2)), [['https://uaenorth.tts.speech.microsoft.com/cognitiveservices/v1', 'HEAD']]);
  assert.ok(!calls[0][2].includes('k"'), 'no key goes with it');
  t += 5000; assert.equal(v.warm(), null);
  t += 20000; assert.equal(v.warm(), 'uaenorth.tts.speech.microsoft.com');
  const off = createVoiceRouter({ secrets: { data: {} }, settings: () => ({ voiceProvider: 'windows' }) });
  assert.equal(off.warm(), null, 'the Windows voice needs no line');
});
