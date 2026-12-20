// 5.9 «أكثر من مفتاح Gemini»: up to four keys; a used-up allowance moves to another Gemini model on
// the same key (Google counts limits per project and per model, not per key), a refused key gives way
// to the next one, and past the free allowance only a key he marked «مدفوع» is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GeminiKeyRing, nextPacificMidnight, MAX_GEMINI_KEYS, BAD_KEY_MS, BUSY_MS } from '../src/core/gemini-keys.js';
import { CloudSecrets, DEFAULT_CLOUD } from '../src/main/secrets.js';
import { createGeminiBrain, geminiModelOrder, GEMINI } from '../src/main/brain/gemini-brain.js';
import { createHandsServer } from '../src/main/brain/hands-server.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const K1 = `AQ.${'a'.repeat(30)}`;
const K2 = `AQ.${'b'.repeat(30)}`;
const K3 = `AIza${'c'.repeat(35)}`;
const K4 = `AQ.${'d'.repeat(30)}`;
const MODELS = ['m-flash', 'm-lite', 'm-fixed'];
const fakeSafe = () => ({ isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(`enc:${s}`), decryptString: (b) => String(b).replace(/^enc:/, '') });
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const answer = (text) => json({ choices: [{ message: { content: text } }] });
const quotaDay = () => json({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded for metric: generate_content_free_tier_requests, limit: GenerateRequestsPerDayPerProjectPerModel-FreeTier' } }, 429);
const quotaMinute = () => json({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded: GenerateRequestsPerMinutePerProjectPerModel-FreeTier' } }, 429);
const badKey = () => json({ error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } }, 400);

const ring = (keys, now = () => Date.UTC(2026, 11, 20, 9, 0)) => new GeminiKeyRing({ keys: () => keys, models: () => MODELS, now });

test('5.9: Google resets the day at midnight in California (winter and summer)', () => {
  // 09:00 UTC on 20 Dec is 01:00 in California (PST, UTC-8): the next midnight is 08:00 UTC on 21 Dec
  assert.equal(nextPacificMidnight(Date.UTC(2026, 11, 20, 9, 0)), Date.UTC(2026, 11, 21, 8, 0));
  // July (PDT, UTC-7): midnight is 07:00 UTC
  assert.equal(nextPacificMidnight(Date.UTC(2026, 6, 1, 12, 0)), Date.UTC(2026, 6, 2, 7, 0));
});

test('5.9: a used-up model moves to the next model on the SAME key; the free allowance is not carried to another free key', () => {
  const r = ring([{ key: K1 }, { key: K2 }]);
  assert.deepEqual(r.pick(), { key: K1, slot: 1, paid: false, model: 'm-flash' });
  r.report(1, 'm-flash', 'limit');
  assert.equal(r.pick().model, 'm-lite');
  assert.equal(r.pick().slot, 1);
  r.report(1, 'm-lite', 'limit');
  r.report(1, 'm-fixed', 'limit');
  assert.equal(r.pick(), null, 'key 2 is free too: Google\'s terms do not allow getting round the free allowance with it');
  assert.equal(r.status()[0].state, 'used_up');
  assert.equal(r.status()[1].state, 'ready');
});

test('5.9: past the free allowance, a key he marked «مدفوع» takes over', () => {
  const r = ring([{ key: K1 }, { key: K2 }, { key: K3, paid: true }]);
  for (const m of MODELS) r.report(1, m, 'limit');
  assert.deepEqual(r.pick(), { key: K3, slot: 3, paid: true, model: 'm-flash' });
  assert.equal(r.currentKey(), K3, 'the voice and the hearing follow the same key');
  assert.equal(r.status()[2].state, 'in_use');
});

test('5.9: a key Google refuses gives way to the next key (free or paid), and is tried again later', () => {
  let t = Date.UTC(2026, 11, 20, 9, 0);
  const r = ring([{ key: K1 }, { key: K2 }], () => t);
  r.report(1, 'm-flash', 'auth');
  assert.deepEqual(r.pick(), { key: K2, slot: 2, paid: false, model: 'm-flash' });
  assert.equal(r.status()[0].state, 'refused');
  t += BAD_KEY_MS + 1;
  assert.equal(r.pick().slot, 1);
});

test('5.9: the minute\'s allowance rests that model a minute only', () => {
  let t = Date.UTC(2026, 11, 20, 9, 0);
  const r = ring([{ key: K1 }], () => t);
  r.report(1, 'm-flash', 'busy');
  assert.equal(r.pick().model, 'm-lite');
  t += BUSY_MS + 1;
  assert.equal(r.pick().model, 'm-flash');
});

test('5.9: new keys forget what was learnt about the old ones; at most four keys', () => {
  const keys = [{ key: K1 }];
  const r = ring(keys);
  r.report(1, 'm-flash', 'auth');
  assert.equal(r.pick(), null);
  keys[0] = { key: K2 };
  assert.equal(r.pick().key, K2);
  assert.equal(MAX_GEMINI_KEYS, 4);
  assert.equal(ring([{ key: K1 }, { key: K2 }, { key: K3 }, { key: K4 }, { key: K1 }]).status().length, 4);
});

test('5.9: the keys are stored encrypted in four slots, checked, marked paid, removed; the page never gets one', async () => {
  let saved = null;
  const store = { read: async () => saved || DEFAULT_CLOUD, write: async (d) => { saved = structuredClone(d); } };
  const s = await new CloudSecrets(store, fakeSafe()).load();
  assert.equal(await s.update({ geminiKey: K1, geminiKey3: 'nope' }), 'bad_gemini_key');
  assert.equal(s.hasGemini, false, 'a wrong key saves nothing, not even the right one beside it');
  assert.equal(await s.update({ geminiKey: K1, geminiKey2: K2, geminiKey4: K4 }), null);
  assert.equal(saved.geminiMore[0], Buffer.from(`enc:${K2}`).toString('base64'));
  assert.ok(!JSON.stringify(saved).includes(K2), 'never saved in the clear');
  assert.deepEqual(s.geminiKeys.map((k) => k.key), [K1, K2, '', K4]);
  assert.equal(await s.update({ geminiPaid: [null, null, null, true] }), null);
  assert.deepEqual(s.geminiKeys.map((k) => k.paid), [false, false, false, true]);
  const st = s.status();
  assert.equal(st.gemini, true);
  assert.deepEqual(st.geminiKeys.map((k) => [k.slot, k.set, Boolean(k.paid)]), [[1, true, false], [2, true, false], [3, false, false], [4, true, true]]);
  for (const k of [K1, K2, K4]) assert.ok(!JSON.stringify(st).includes(k), 'the page learns states, never a key');
  assert.equal(s.geminiKey, K1);
  // removing a key takes its «paid» mark with it
  assert.equal(await s.update({ geminiKey4: '' }), null);
  assert.deepEqual(s.geminiKeys.map((k) => k.paid), [false, false, false, false]);
  // an older file (one key, no slots) still loads
  const old = await new CloudSecrets({ read: async () => ({ gemini: Buffer.from(`enc:${K1}`).toString('base64') }), write: async () => {} }, fakeSafe()).load();
  assert.deepEqual(old.geminiKeys.map((k) => k.key), [K1, '', '', '']);
});

test('5.9: one sentence: a used-up day on the first model is answered by the next model, then by a paid key', async () => {
  const keys = [{ key: K1 }, { key: K2 }, { key: K3, paid: true }];
  const r = new GeminiKeyRing({ keys: () => keys, models: () => geminiModelOrder({}) });
  const calls = [];
  const fetchFn = async (url, init) => {
    const body = JSON.parse(init.body);
    const key = init.headers.authorization.replace('Bearer ', '');
    calls.push([key, body.model]);
    if (key === K1) return quotaDay();
    return answer(`جواب من ${body.model}`);
  };
  const logs = [];
  const b = createGeminiBrain({ hands: { start: async () => ({}) }, getSettings: () => ({}), getKey: () => r.currentKey(), ring: r, persona: () => '', fetchFn, log: (...a) => logs.push(a) });
  const res = await b.oneShot('sys', 'سؤال');
  // every model on key 1 (its own allowance each), never key 2 (free), then the paid key 3
  assert.deepEqual(calls.map(([k]) => k), [K1, K1, K1, K3]);
  assert.deepEqual(calls.slice(0, 3).map(([, m]) => m), GEMINI.models.map((m) => m.id));
  assert.equal(res, `جواب من ${GEMINI.models[0].id}`);
  assert.ok(!JSON.stringify(logs).includes(K1) && !JSON.stringify(logs).includes(K3), 'the log names slots, never a key');
  // the next request goes straight to the paid key: key 1's models rest till midnight in California
  calls.length = 0;
  await b.oneShot('sys', 'سؤال ثاني');
  assert.deepEqual(calls.map(([k]) => k), [K3]);
  b.close();
});

test('5.9: a minute\'s allowance moves to the next model; a refused key moves to the next key', async () => {
  const keys = [{ key: K1 }, { key: K2 }];
  const r = new GeminiKeyRing({ keys: () => keys, models: () => geminiModelOrder({}) });
  const calls = [];
  const fetchFn = async (url, init) => {
    const body = JSON.parse(init.body);
    const key = init.headers.authorization.replace('Bearer ', '');
    calls.push([key, body.model]);
    if (key === K1 && body.model === GEMINI.models[0].id) return quotaMinute();
    if (key === K1) return badKey();
    return answer('تمام');
  };
  const b = createGeminiBrain({ hands: { start: async () => ({}) }, getSettings: () => ({}), getKey: () => r.currentKey(), ring: r, persona: () => '', fetchFn });
  assert.equal(await b.oneShot('s', 'p'), 'تمام');
  assert.deepEqual(calls, [[K1, GEMINI.models[0].id], [K1, GEMINI.models[1].id], [K2, GEMINI.models[0].id]]);
  b.close();
});

test('5.9: a spoken sentence (streamed, with the hands) carries on with the next model when the day is used up', async () => {
  const hands = createHandsServer({ tools: [{ name: 'feel', description: 'Feel.', schema: {}, handler: async () => ({ content: [{ type: 'text', text: 'تم' }] }) }] });
  const r = new GeminiKeyRing({ keys: () => [{ key: K1 }], models: () => geminiModelOrder({}) });
  const models = [];
  const sse = (text) => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`)); c.close(); } }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const fetchFn = async (url, init) => {
    const body = JSON.parse(init.body);
    models.push(body.model);
    return body.model === GEMINI.models[0].id ? quotaDay() : sse('الكسر جزء من كل.');
  };
  const b = createGeminiBrain({ hands, getSettings: () => ({}), getKey: () => r.currentKey(), ring: r, persona: () => '', fetchFn });
  let res;
  try { res = await b.ask('اشرح الكسور'); } finally { b.close(); await hands.close(); }
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(res.text, 'الكسر جزء من كل.');
  assert.deepEqual(models, [GEMINI.models[0].id, GEMINI.models[1].id]);
  assert.equal(b.status().model, GEMINI.models[1].id, 'the settings show the model answering now');
});

test('5.9: with every key used up the mind says «limit» (the router moves on), never asking Google again', async () => {
  const r = new GeminiKeyRing({ keys: () => [{ key: K1 }], models: () => geminiModelOrder({}) });
  for (const m of geminiModelOrder({})) r.report(1, m, 'limit');
  let asked = 0;
  const b = createGeminiBrain({ hands: { start: async () => ({}) }, getSettings: () => ({}), getKey: () => r.currentKey(), ring: r, persona: () => '', fetchFn: async () => { asked += 1; return answer('x'); } });
  const res = await b.ask('اشرح الكسور');
  assert.deepEqual([res.ok, res.error], [false, 'limit']);
  assert.equal(asked, 0);
  b.close();
});

test('5.9: his chosen model goes first, the others follow', () => {
  const ids = GEMINI.models.map((m) => m.id);
  assert.deepEqual(geminiModelOrder({}), ids);
  assert.deepEqual(geminiModelOrder({ keyModels: { gemini: ids[1] } }), [ids[1], ids[0], ids[2]]);
});

test('5.9: the settings show three more key boxes, «مدفوع», and say why free keys are not rotated', () => {
  const html = read('src/renderer/index.html');
  const overlay = read('src/renderer/overlay.js');
  for (const n of [2, 3, 4]) {
    assert.match(html, new RegExp(`id="cl-gemini${n}" type="password"`), `key ${n} is a hidden box`);
    assert.match(html, new RegExp(`id="cl-gemini-paid${n}"`));
    assert.match(html, new RegExp(`id="cl-gemini${n}-del"`));
  }
  assert.match(html, /id="cl-gemini-paid1"/);
  assert.match(html, /لكل مشروع، مب لكل مفتاح/);
  assert.match(html, /شروط جوجل ما تسمح/);
  assert.match(overlay, /patch\[`geminiKey\$\{n\}`\]/);
  assert.match(overlay, /geminiKey2: '', geminiKey3: '', geminiKey4: ''/, '«امسح المفاتيح» clears all four');
  // main: the Gemini mind, the voice and the hearing share one ring; a caught key fills the first empty slot
  const main = read('src/main/main.js');
  assert.match(main, /ring: secrets\.geminiRing/);
  assert.match(main, /free === 0 \? 'geminiKey' : `geminiKey\$\{free \+ 1\}`/);
});
