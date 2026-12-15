// Khalfoun 3.32 «يرد في لمحة»: hiding names is his choice, three routes for Claude, a reaction
// that fits the sentence, whisper-server with the model in memory, the first piece cut sooner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { routeModel, nextModel } from '../src/core/route-model.js';
import { quickReaction, reactionKind } from '../src/core/quick-react.js';
import { memoryBlock } from '../src/main/brain/tools.js';
import { createWhisperServer, serverArgs } from '../src/main/whisper-server.js';
import { transcribe } from '../src/main/stt.js';
import { createSentenceStream } from '../src/core/sentence-stream.js';
import { createClaudeMind } from '../src/main/brain/index.js';
import { WHISPER_PROGRAM } from '../src/main/setup.js';

test('the three routes: a command to Haiku, an explanation to Sonnet, preparing to Opus', () => {
  assert.equal(routeModel('افتح البوربوينت'), 'fast');
  assert.equal(routeModel('يا خلفون الشريحة الجاية'), 'fast');
  assert.equal(routeModel('كم الساعة'), 'fast');
  assert.equal(routeModel('اشرح لهم قانون فيثاغورس'), 'smart');
  assert.equal(routeModel('حل المعادلة ٢س + ٣ = ١١'), 'smart');
  assert.equal(routeModel('حضر لي خطة درس الكسور للصف السابع'), 'best');
  assert.equal(routeModel('جهز لي ورقة عمل عن الزوايا'), 'best');
  assert.equal(routeModel('افتح الكتاب واشرح لهم الدرس'), 'smart'); // a command with an explanation is not quick
  assert.equal(routeModel('تمام'), null);
  assert.equal(nextModel('تمام', 'best'), 'best'); // no clear route: the session stays where it is
});

test('the quick reaction fits the sentence and is never the same twice in a row', () => {
  assert.equal(reactionKind('احسب ٣ في ٤'), 'solve');
  assert.equal(reactionKind('ارسم مثلث قائم'), 'draw');
  assert.equal(reactionKind('افتح الوورد'), 'command');
  assert.equal(reactionKind('السلام عليكم'), 'any');
  const a = quickReaction('حل هذي', { random: () => 0 });
  assert.equal(a.kind, 'solve');
  const b = quickReaction('حل هذي', { last: a.line, random: () => 0 });
  assert.notEqual(a.line, b.line);
});

test('with hiding off (the default now) the names in memory go as they are', () => {
  const hits = [{ type: 'episode', item: { start: Date.UTC(2026, 11, 1), cls: '٧/١', summary: 'الكسور', topics: [], students: ['أحمد سالم'], snippets: [] } }];
  assert.match(memoryBlock(hits, [], { hide: false }), /أحمد سالم/);
  assert.doesNotMatch(memoryBlock(hits, ['أحمد سالم']), /أحمد سالم/); // hiding on: as in 3.31
});

function fakeSdk(seen) {
  return {
    tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
    createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
    query({ prompt, options }) {
      seen.models.push(options.model);
      const it = prompt[Symbol.asyncIterator]();
      async function* run() {
        yield { type: 'system', subtype: 'init', session_id: 's', model: options.model };
        for (;;) {
          const { value, done } = await it.next();
          if (done) return;
          const t = typeof value.message.content === 'string' ? value.message.content : value.message.content.at(-1).text;
          seen.turns.push(t);
          yield { type: 'assistant', message: { content: [{ type: 'text', text: 'تم' }] } };
          yield { type: 'result', subtype: 'success', is_error: false, result: 'تم', total_cost_usd: 0, duration_ms: 1 };
        }
      }
      const g = run(); g.interrupt = async () => {}; g.close = () => {}; return g;
    },
  };
}
const eyes = { look: async () => ({ ok: false }), find: async () => ({ ok: true, boxes: [] }), changed() {}, screen: null };

test('the class list goes to Claude by name unless he turns hiding on', async () => {
  const seen = { models: [], turns: [] };
  const settings = { mind: 'claude', mindModel: 'smart' };
  const mind = createClaudeMind({ userData: '/tmp/kh332', exePath: '/tmp/claude.exe', platform: 'linux', sdk: fakeSdk(seen), eyes,
    run: async () => ({ ok: true }), hideWhile: (fn) => fn(), send() {}, log() {}, getSettings: () => settings });
  await mind.ask('نادِ أحمد', { students: ['أحمد سالم', 'مريم سعيد'] });
  assert.match(seen.turns.at(-1), /مريم سعيد/);
  await mind.ask('نادِ أحمد سالم', { students: ['أحمد سالم', 'مريم سعيد'], hideNames: true });
  assert.doesNotMatch(seen.turns.at(-1), /مريم سعيد|أحمد سالم/);
  assert.match(seen.turns.at(-1), /طالب 1/);
  mind.close();
});

test('«تلقائي»: the session moves to the route the sentence needs', async () => {
  const seen = { models: [], turns: [] };
  const settings = { mind: 'claude', mindModel: 'auto' };
  const mind = createClaudeMind({ userData: '/tmp/kh332b', exePath: '/tmp/claude.exe', platform: 'linux', sdk: fakeSdk(seen), eyes,
    run: async () => ({ ok: true }), hideWhile: (fn) => fn(), send() {}, log() {}, getSettings: () => settings });
  await mind.ask('اشرح لهم الكسور', {});
  await mind.ask('حضر لي خطة درس الكسور', {});
  assert.equal(seen.models[0], 'sonnet');
  assert.equal(seen.models.at(-1), 'opus');
  mind.close();
});

test('whisper-server: started for this computer only, the answer read from its JSON', async () => {
  assert.deepEqual(serverArgs({ model: 'm.bin', port: 18123, threads: 6 }).slice(0, 8), ['-m', 'm.bin', '-l', 'ar', '--host', '127.0.0.1', '--port', '18123']);
  const got = [];
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      got.push({ url: req.url, body });
      if (req.url === '/inference') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ text: ' افتح الكتاب ' })); } else res.end('ok');
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  let spawned = null;
  const server = createWhisperServer({ program: 'whisper-server.exe', model: 'm.bin', port, spawn: (p, a) => { spawned = { p, a }; return { on() {}, kill() {} }; } });
  const wav = new Uint8Array(44 + 32000);
  const r = await transcribe({ bin: 'whisper-cli.exe', model: 'm.bin' }, wav, { purpose: 'command', server, run: () => assert.fail('whisper-cli is not needed') });
  assert.equal(r.ok, true);
  assert.equal(r.text, 'افتح الكتاب');
  assert.equal(r.server, true);
  assert.equal(spawned.p, 'whisper-server.exe');
  assert.match(got.find((g) => g.url === '/inference').body, /name="prompt"/);
  server.stop();
  srv.close();
});

test('whisper-server down: whisper-cli answers exactly as before', async () => {
  const server = { transcribe: async () => { throw new Error('down'); } };
  const wav = new Uint8Array(44 + 32000);
  let ran = 0;
  const r = await transcribe({ bin: 'whisper-cli.exe', model: 'm.bin' }, wav, { purpose: 'command', server, run: (bin, a, o, cb) => { ran += 1; cb(null, 'شغل العرض', ''); } });
  assert.equal(r.ok, true);
  assert.equal(r.text, 'شغل العرض');
  assert.equal(ran, 1);
  assert.ok(WHISPER_PROGRAM.files.includes('whisper-server.exe'));
});

test('the first spoken piece is cut at a «،» after 30 letters (it was 70)', () => {
  const s = createSentenceStream({ firstClause: 30 });
  const out = s.push('هذي المعادلة فيها مجهول واحد بس، نبدأ بنقل الثلاثة للطرف الثاني ');
  assert.equal(out[0], 'هذي المعادلة فيها مجهول واحد بس،');
});
