// 5.7: Audar and the Omani Azure voices as plain choices, a shorter first piece on a slow local
// voice, Audar kept loaded, and «ذاكرة الكلام» (the sentences he says often are made ahead).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, utimes, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhraseMemory, phraseKey, PHRASE_LIMITS } from '../src/core/phrase-memory.js';
import { openPhraseMemory } from '../src/main/voice/phrase-memory.js';
import { createVoiceRouter } from '../src/main/voice/providers.js';
import { VoiceCache } from '../src/main/voice/cache.js';
import { voiceChunks, FIRST_MAX, CHUNK_MAX } from '../src/core/voice-text.js';
import { VoiceOut } from '../src/renderer/voice-out.js';
import { speedNote } from '../src/core/audar-voice.js';

const DAY = 24 * 3600 * 1000;

test('phrase memory: counts each sentence, the frequent and recent first, old habits fade', () => {
  let clock = 0;
  const m = createPhraseMemory({ now: () => clock });
  m.record('هلا يا شباب'); m.record('هلا  يا شباب '); m.record('أحسنت!');
  assert.equal(m.times('هلا يا شباب'), 2, 'spaces do not make a new sentence');
  assert.deepEqual(m.top(), ['هلا يا شباب'], 'said once is not made ahead');
  assert.deepEqual(m.top(5, { minTimes: 1 }), ['هلا يا شباب', 'أحسنت!']);
  // a month later, a new sentence said three times beats an old one said four times
  for (let i = 0; i < 2; i += 1) m.record('هلا يا شباب');
  clock += 60 * DAY;
  for (let i = 0; i < 3; i += 1) m.record('افتحوا الكتاب صفحة عشرين');
  assert.equal(m.top()[0], 'افتحوا الكتاب صفحة عشرين');
  assert.equal(m.record(''), 0);
  assert.equal(m.record('؟؟'), 0, 'nothing to say');
  assert.equal(phraseKey('ا'.repeat(PHRASE_LIMITS.maxChars + 1)), '', 'a long passage is not kept');
});

test('phrase memory: what was saved comes back and adds to what was said since; the list stays small', () => {
  let clock = 1000;
  const a = createPhraseMemory({ now: () => clock });
  a.record('صباح الخير'); a.record('صباح الخير');
  const saved = JSON.parse(JSON.stringify(a.toJSON()));
  const b = createPhraseMemory({ now: () => clock });
  b.record('صباح الخير');
  b.load(saved);
  assert.equal(b.times('صباح الخير'), 3);
  const small = createPhraseMemory({ max: 5, now: () => clock });
  for (let i = 0; i < 60; i += 1) small.record(`جملة رقم ${i}`);
  assert.ok(small.toJSON().list.length <= 5);
  assert.equal(createPhraseMemory({ data: { list: [{ text: 'x'.repeat(3), n: 'bad' }, null] } }).size, 0, 'a broken file is ignored');
});

test('phrase memory on disk: saved after a change and read back next time', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-phr-'));
  const file = join(dir, 'voice-phrases.json');
  const m = openPhraseMemory(file, { saveMs: 60000 });
  m.record('يلا نبدا'); m.record('يلا نبدا');
  assert.equal(await m.save(), true);
  assert.equal(await m.save(), false, 'nothing new: not written again');
  const again = openPhraseMemory(file);
  await again.loaded;
  assert.equal(again.times('يلا نبدا'), 2);
  await writeFile(file, '{broken');
  const broken = openPhraseMemory(file);
  await broken.loaded;
  assert.equal(broken.size, 0, 'a broken file starts again');
});

function memCache() {
  const files = new Map();
  let kept = [];
  return {
    files, get kept() { return kept; },
    get: async (k) => files.get(k) || null,
    put: async (k, v) => { files.set(k, v); return true; },
    has: async (k) => files.has(k),
    keep: (keys) => { kept = keys; },
  };
}

function setup({ settings = {}, audarReady = true, audarWorking = true, rtf = 0, azure = false, azureError = null, cache = memCache() } = {}) {
  const said = [];
  const phrases = createPhraseMemory();
  const local = { ready: true, speak: async (text, o) => { said.push(['offline', text, o.feeling]); return { ok: true, audio: new Uint8Array([1]) }; } };
  let warmed = 0;
  const audar = {
    get ready() { return audarReady; },
    status: () => ({ working: audarWorking, rtf }),
    warm: async () => { warmed += 1; return true; },
    speak: async (text) => { said.push(['audar', text]); return { ok: true, audio: new Uint8Array([2]) }; },
  };
  const fetchFn = async () => {
    said.push(['azure']);
    if (azureError) return new Response('', { status: azureError });
    return new Response(new Uint8Array(10), { status: 200 });
  };
  const r = createVoiceRouter({
    secrets: { azure: azure ? { key: 'k', region: 'uaenorth' } : null, data: {} },
    settings: () => settings, fetchFn, local, audar, phrases, cache, sleep: async () => {},
  });
  return { r, said, phrases, cache, warmedCount: () => warmed };
}

test('Audar: a sentence made once is found whatever his face shows (its key leaves out the feeling)', async () => {
  const { r, said } = setup({ settings: { voiceProvider: 'audar' } });
  await r.speakTurn('مرحبا يا طلاب', 1, { feeling: 'happy' });
  const again = await r.speakTurn('مرحبا يا طلاب', 2, { feeling: 'sad' });
  assert.equal(again.cached, true);
  assert.equal(said.filter((x) => x[0] === 'audar').length, 1);
});

test('ذاكرة الكلام: the sentences he says often are made ahead in the voice in use, once, and kept', async () => {
  const { r, said, cache } = setup({ settings: { voiceProvider: 'audar' } });
  for (const t of ['يلا نبدا الدرس', 'يلا نبدا الدرس', 'أحسنت يا بطل', 'أحسنت يا بطل', 'مرة وحدة بس']) r.phrases?.record?.(t);
  const ph = createPhraseMemory();
  // through speakTurn (what the page sends)
  const s2 = setup({ settings: { voiceProvider: 'audar' } });
  for (const t of ['يلا نبدا الدرس', 'أحسنت يا بطل', 'مرة وحدة بس']) s2.phrases.record(t);
  for (const t of ['يلا نبدا الدرس', 'أحسنت يا بطل']) s2.phrases.record(t);
  const first = await s2.r.learnAhead({ limit: 5 });
  assert.deepEqual(first, { made: 2, ready: 2, wanted: 2 });
  assert.equal(s2.cache.kept.length, 2, 'his frequent sentences are kept in the cache');
  const second = await s2.r.learnAhead({ limit: 5 });
  assert.equal(second.made, 0, 'already made: nothing asked again');
  assert.equal(second.ready, 2);
  const hit = await s2.r.speakTurn('أحسنت يا بطل', 9, { feeling: 'proud' });
  assert.equal(hit.cached, true, 'played at once');
  assert.ok(ph && said && cache);
});

test('ذاكرة الكلام: stops when the voice cannot make it now, waits while he talks, sends nothing with Windows', async () => {
  const s = setup({ settings: { voiceProvider: 'audar' } });
  for (let i = 0; i < 3; i += 1) { s.phrases.record('جملة أولى'); s.phrases.record('جملة ثانية'); }
  const busy = await s.r.learnAhead({ busy: () => true });
  assert.equal(busy.made, 0);
  const w = setup({ settings: { voiceProvider: 'windows' } });
  w.phrases.record('هلا'); w.phrases.record('هلا');
  assert.deepEqual(await w.r.learnAhead(), { made: 0, ready: 0, wanted: 0 });
  // a cloud voice spends his free characters: only what he says three times or more
  const az = setup({ azure: true, settings: { voiceProvider: 'azure' } });
  az.phrases.record('مرتين بس'); az.phrases.record('مرتين بس');
  assert.equal((await az.r.learnAhead()).wanted, 0);
  const down = setup({ azure: true, azureError: 401, settings: { voiceProvider: 'azure' } });
  for (let i = 0; i < 3; i += 1) { down.phrases.record('أولى'); down.phrases.record('ثانية'); }
  const r = await down.r.learnAhead({ limit: 5 });
  assert.equal(r.made, 0, 'a refused key stops the run');
});

test('a calm-tone copy made ahead is used when his face shows a feeling (cloud and offline voices)', async () => {
  const s = setup({ settings: { voiceProvider: 'offline' } });
  for (let i = 0; i < 2; i += 1) s.phrases.record('تعالوا نشوف');
  await s.r.learnAhead();
  const before = s.said.length;
  const r = await s.r.speak('تعالوا نشوف', {}, { feeling: 'happy' });
  assert.equal(r.cached, true);
  assert.equal(s.said.length, before);
});

test('Audar\'s engine starts loading while he is still talking (if it was closed while idle)', () => {
  const s = setup({ settings: { voiceProvider: 'audar' }, audarWorking: false });
  assert.equal(s.r.warm(), 'audar');
  assert.equal(s.warmedCount(), 1);
  const on = setup({ settings: { voiceProvider: 'audar' }, audarWorking: true });
  assert.equal(on.r.warm(), null);
  assert.equal(on.warmedCount(), 0);
});

test('a slow local voice starts with a shorter first piece; the cloud voices keep theirs', () => {
  assert.ok(FIRST_MAX.audar < 120 && FIRST_MAX.audar >= 30);
  assert.equal(FIRST_MAX.azure, undefined);
  // only on a PC that makes Audar's speech at least ~3× faster than it is said (else a pause would follow)
  assert.equal(setup({ settings: { voiceProvider: 'audar' }, rtf: 0.2 }).r.info().first, FIRST_MAX.audar);
  assert.equal(setup({ settings: { voiceProvider: 'audar' }, rtf: 0.9 }).r.info().first, 0);
  assert.equal(setup({ settings: { voiceProvider: 'audar' } }).r.info().first, 0, 'speed not known yet');
  assert.equal(setup({ settings: { voiceProvider: 'offline' } }).r.info().first, FIRST_MAX.offline);
  const reply = 'طيب شوف معي يا بطل، إذا كان إكس تربيع يساوي تسعة فإن إكس يساوي ثلاثة أو سالب ثلاثة. وهذا لأن ثلاثة في ثلاثة تسعة.';
  const old = voiceChunks(reply, { max: CHUNK_MAX.audar });
  const vo = new VoiceOut({});
  vo.firstMax = FIRST_MAX.audar;
  const now = voiceChunks(reply, { max: CHUNK_MAX.audar, ...vo.firstCut() });
  assert.ok(now[0].length < old[0].length, `${now[0]} | ${old[0]}`);
  assert.ok(now[0].length <= FIRST_MAX.audar + 20);
  assert.equal(now[1], 'إذا كان إكس تربيع يساوي تسعة فإن إكس يساوي ثلاثة أو سالب ثلاثة.', 'the rest of that sentence is made while the first piece plays');
  assert.equal(now.join(' ').replace(/\s+/g, ''), reply.replace(/\s+/g, ''), 'no word lost');
  vo.firstMax = 0;
  assert.deepEqual(vo.firstCut(), {}, 'cloud voices: as before');
});

test('a voice that cannot speak hands over to his offline voice and says why (for the note)', async () => {
  const s = setup({ azure: true, azureError: 429, settings: { voiceProvider: 'azure' } });
  const r = await s.r.speak('هلا');
  assert.equal(r.fellBack, 'azure');
  assert.equal(r.provider, 'offline');
  assert.ok(r.why);
});

test('the voice cache keeps his frequent sentences when it prunes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-vc-'));
  const c = new VoiceCache(dir, { maxFiles: 2, maxBytes: 1e9 });
  const keys = ['a'.repeat(40), 'b'.repeat(40), 'c'.repeat(40), 'd'.repeat(40)];
  for (const [i, k] of keys.entries()) {
    await c.put(k, new Uint8Array([i + 1]));
    await utimes(c.file(k), new Date(1000 * (i + 1)), new Date(1000 * (i + 1)));
  }
  c.keep([keys[0]]); // the oldest, but said often
  await c.prune();
  const left = (await readdir(dir)).map((n) => n.slice(0, -4)).sort();
  assert.deepEqual(left, [keys[0], keys[3]].sort());
  assert.equal(await c.has(keys[0]), true);
  assert.equal(await c.has('nope'), false);
});

test('Audar and the Omani Azure voices are plain choices, no «trial»', async () => {
  const html = readFileSync(new URL('../src/renderer/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /Audar[^<]*تجربة/);
  assert.match(html, /<option value="audar">Audar خليجي/);
  assert.match(html, /<option value="azure">Azure عُماني \(عبدالله أو عائشة\)/); // 5.8: one of the two voices left
  assert.doesNotMatch(speedNote(2, 6), /تجربة/);
  const src = await readFile(new URL('../src/main/voice/audar-voice.js', import.meta.url), 'utf8');
  assert.match(src, /IDLE_STOP_MS = 45 \* 60 \* 1000/, 'the engine stays loaded through a lesson');
});
