// 5.17 «صوت كأنه إنسان»: Audar's cloud voices with his own key, the speaking marks (a laugh, a
// lift) used sparingly, every piece at the same loudness, and who speaks when the cloud cannot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AUDAR_API, AUDAR_CLOUD_VOICES, AUDAR_CLOUD_VOICE_IDS, AUDAR_CLOUD_MODELS, AUDAR_CLOUD_STEPS, audarCloudVoice, audarTag, audarLine, audarSpeed, createPace, readBalance, creditLine,
} from '../src/core/audar-cloud.js';
import { speakAudarCloud, audarBalance, addAudarVoice } from '../src/main/voice/audar-cloud.js';
import { levelWav, readWav16 } from '../src/main/voice/level.js';
import { speechRms } from '../src/main/voice/local-voice.js';
import { createVoiceRouter, pcmToWav, PROVIDERS } from '../src/main/voice/providers.js';
import { CloudSecrets, DEFAULT_CLOUD } from '../src/main/secrets.js';
import { KEY_PAGES, catchKey, guessKey } from '../src/core/key-links.js';
import { SETTINGS_VOICE_PROVIDERS } from '../src/core/settings-trim.js';
import { CHUNK_MAX, FIRST_MAX } from '../src/core/voice-text.js';
import { gapAfter } from '../src/core/audio-join.js';
import { OUTBOUND } from '../src/core/approval-record.js';

const KEY = `ak_${'t3st'.repeat(8)}`; // made up here, not a real key
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/** A spoken-like WAV: a tone at `amp`, with one sharp click at full level when `spike`. */
function tone(amp, { secs = 0.6, rate = 24000, spike = false } = {}) {
  const n = Math.round(secs * rate); const pcm = new Int16Array(n);
  for (let i = 0; i < n; i += 1) pcm[i] = Math.round(Math.sin((i / rate) * 2 * Math.PI * 180) * amp * 32767);
  if (spike) for (let i = 0; i < 24; i += 1) pcm[Math.floor(n / 2) + i] = i % 2 ? 32000 : -32000;
  return pcmToWav(new Uint8Array(pcm.buffer), rate);
}
const answer = (status, body, type = 'audio/wav') => new Response(body, { status, headers: { 'content-type': type } });

test('5.17: one request a piece: his key in the header, the voice by name, the most natural model first', async () => {
  const calls = [];
  const fetchFn = async (url, init) => { calls.push({ url, init }); return answer(200, tone(0.3)); };
  const r = await speakAudarCloud({ key: KEY, voice: 'Aisha', model: AUDAR_CLOUD_MODELS[0] }, 'هلا يا شباب.', { fetchFn });
  assert.equal(r.ok, true);
  assert.equal(new TextDecoder().decode(r.audio.subarray(0, 4)), 'RIFF');
  assert.equal(calls[0].url, `${AUDAR_API}/speech/audio/speech?provider=Audar-TTS-v1.2-Pro`);
  assert.equal(calls[0].init.headers['X-API-Key'], KEY);
  assert.ok(!calls[0].url.includes(KEY), 'the key is never in an address');
  assert.deepEqual(JSON.parse(calls[0].init.body), { text: 'هلا يا شباب.', voice: 'Aisha', response_format: 'wav' });
  assert.equal(audarCloudVoice('someone else'), AUDAR_CLOUD_VOICE_IDS[0]);
});

test('5.17: what the service answers is named, a busy service is asked again, a page is not a voice', async () => {
  const cfg = { key: KEY, voice: 'Fahad' };
  const by = (list) => { let i = 0; return async () => list[Math.min(i++, list.length - 1)](); };
  const sleep = async () => {};
  for (const [status, name] of [[401, 'bad_key'], [402, 'no_credit'], [404, 'no_voice'], [500, 'http_500']]) {
    assert.equal((await speakAudarCloud(cfg, 'هلا', { fetchFn: by([() => answer(status, '{}')]), sleep })).error, name);
  }
  assert.equal((await speakAudarCloud(cfg, 'هلا', { fetchFn: by([() => answer(503, ''), () => answer(200, tone(0.3))]), sleep })).ok, true);
  assert.equal((await speakAudarCloud(cfg, 'هلا', { fetchFn: by([() => answer(200, '<html>login</html>')]), sleep })).error, 'no_audio');
  assert.equal((await speakAudarCloud(cfg, 'هلا', { fetchFn: async () => { throw new Error('getaddrinfo ENOTFOUND'); } })).error, 'offline');
  assert.equal((await speakAudarCloud({ key: 'nope' }, 'هلا')).error, 'not_configured', 'nothing is sent without a real key');
});

test('5.17: a person does not laugh or shout in every sentence: most lines get no mark', () => {
  assert.equal(audarTag('الله عليك يا سالم! إجابتك صح.'), 'excited');
  assert.equal(audarTag('ممتاز، صفقوا له!', 'proud'), 'excited');
  assert.equal(audarTag('هههههه ضحكتني يا أحمد'), 'laughs');
  assert.equal(audarTag('شو رايكم؟', 'curious'), 'curious');
  assert.equal(audarLine('شو رايكم؟', 'curious'), '[curious] شو رايكم؟');
  // plain teaching stays plain
  for (const l of ['نطرح خمسة من الطرفين.', 'سين زائد خمسة يساوي اثنا عشر!', 'افتحوا الكتاب.', 'كم الناتج؟', 'عادي يا أحمد، كلنا نغلط.']) assert.equal(audarTag(l, 'happy'), '', l);
  assert.equal(audarTag('خمسين طالب جاوبوا، ممتاز!'), 'excited', '«خمسين» is not the letter س');
  // never in a sacred or a sad line
  for (const l of ['قال رسول الله صلى الله عليه وسلم!', 'هذي سورة عظيمة!', 'توفي جده أمس، ممتاز لو تعزّونه!']) assert.equal(audarTag(l, 'excited'), '', l);
});

test('5.17: two slow answers in a row and a lighter model takes over; one slow answer changes nothing', () => {
  const p = createPace({ slowMs: 1000 });
  assert.equal(p.took(2000), false); assert.equal(p.took(300), false); assert.equal(p.took(2000), false);
  assert.equal(p.model(), AUDAR_CLOUD_MODELS[0]);
  assert.equal(p.took(2000), true); assert.equal(p.model(), AUDAR_CLOUD_MODELS[1]);
  p.took(2000); p.took(2000); p.took(2000); p.took(2000);
  assert.equal(p.model(), AUDAR_CLOUD_MODELS.at(-1), 'the lightest is the last');
});

test('5.17: every piece comes out at the same loudness, even with one sharp moment in it', () => {
  const level = (wav) => { const w = readWav16(wav); return speechRms(w.samples, w.rate); };
  const quiet = levelWav(tone(0.08)); const loud = levelWav(tone(0.6));
  assert.ok(Math.abs(level(quiet) - level(loud)) < 0.01, `${level(quiet)} / ${level(loud)}`);
  const before = tone(0.08, { spike: true });
  assert.equal(readWav16(levelWav(before)).rate, 24000);
  const odd = new Uint8Array([82, 73, 70, 70, 1, 2, 3]);
  assert.equal(levelWav(odd), odd, 'what cannot be read is played as it came');
  // a streamed WAV that gives no real size is still read
  const open = tone(0.3); new DataView(open.buffer).setUint32(40, 0xffffffff, true);
  assert.ok(readWav16(open).samples.length > 14000);
});

function router({ key = true, use = { voice: true }, fetchFn, audar, local = { ready: true, speak: async () => ({ ok: true, audio: new Uint8Array([7]) }) }, provider = 'audar', clock = { t: 0 }, settings = {} } = {}) {
  const store = new Map(); const logs = [];
  const cache = { get: async (k) => store.get(k) || null, put: async (k, a) => { store.set(k, a); }, has: async (k) => store.has(k) };
  const r = createVoiceRouter({
    secrets: { audarKey: key ? KEY : '', data: { use } }, settings: () => ({ voiceProvider: provider, ...settings }),
    fetchFn: fetchFn || (async () => answer(200, tone(0.3))), cache, local, audar, sample: async () => new Uint8Array([82, 73, 70, 70]), now: () => clock.t, sleep: async () => {}, log: (...a) => logs.push(a.join(' ')),
  });
  return { r, store, logs, clock };
}

test('5.17: «Audar» means its cloud when his key is there, the one on his PC when it is not', () => {
  assert.ok(PROVIDERS.includes('audarcloud'));
  assert.ok(!SETTINGS_VOICE_PROVIDERS.includes('audarcloud'), 'the settings still show two voices');
  const audar = { ready: true, speak: async () => ({ ok: true, audio: new Uint8Array([9]) }) };
  assert.equal(router({ audar }).r.provider(), 'audarcloud');
  assert.equal(router({ audar, key: false }).r.provider(), 'audar');
  assert.equal(router({ key: false }).r.provider(), 'offline');
  assert.equal(router({ audar, use: { voice: false } }).r.provider(), 'audar', 'the cloud switch is respected');
  assert.equal(router({ provider: 'azure' }).r.provider(), 'offline', 'a key alone does not change the voice he chose');
  assert.ok(CHUNK_MAX.audarcloud > 0 && FIRST_MAX.audarcloud > 0);
});

test('5.17: a cloud that fails mid-lesson: the Audar on his PC says it, then his usual voice; no credit rests longer', async () => {
  let asked = 0; const down = async () => { asked += 1; return answer(402, '{"code":402}'); };
  const audar = { ready: true, speak: async () => ({ ok: true, audio: new Uint8Array([9]) }) };
  const a = router({ audar, fetchFn: down });
  const one = await a.r.speakTurn('هلا يا شباب.', 1);
  assert.deepEqual([one.ok, one.provider, one.fellBack, one.why], [true, 'audar', 'audarcloud', 'no_credit']);
  a.clock.t += 5 * 60000;
  assert.equal(a.r.provider(), 'audar', 'not asked again for half an hour');
  assert.equal(asked, 1);
  a.clock.t += 30 * 60000;
  assert.equal(a.r.provider(), 'audarcloud');
  a.r.wake();
  const b = router({ audar: { ready: true, speak: async () => ({ ok: false, error: 'warming' }) }, fetchFn: async () => { throw new Error('fetch failed'); } });
  const two = await b.r.speakTurn('هلا يا شباب.', 1);
  assert.deepEqual([two.ok, two.provider, two.fellBack], [true, 'offline', 'audarcloud'], 'its engine still loading: his usual voice');
  b.clock.t += 61000;
  assert.equal(b.r.provider(), 'audarcloud', 'no internet: tried again after a minute');
  a.clock.t = 0; const c = router({ audar, fetchFn: down }); await c.r.speak('هلا'); assert.equal(c.r.provider(), 'audar'); c.r.wake(); assert.equal(c.r.provider(), 'audarcloud', 'a new key is tried at once');
});

test('5.17: the mark is sent to Audar and kept apart in the cache; the same plain line is made once', async () => {
  const said = [];
  const x = router({ fetchFn: async (u, i) => { said.push(JSON.parse(i.body).text); return answer(200, tone(0.3)); } });
  await x.r.speak('شو رايكم؟', {}, { feeling: 'curious' });
  await x.r.speak('شو رايكم؟', {}, { feeling: 'curious' });
  await x.r.speak('شو رايكم؟', {}, {});
  await x.r.speak('شو رايكم؟', {}, { feeling: 'happy' });
  assert.deepEqual(said, ['[curious] شو رايكم؟', 'شو رايكم؟']);
  assert.equal(audarSpeed(-5), 1); assert.ok(audarSpeed(-14) < 1 && audarSpeed(6) > 1);
});

test('5.17: his key is caught from the clipboard, checked, encrypted, and never reaches the page', async () => {
  assert.deepEqual(guessKey(` "${KEY}" `), { id: 'audar', key: KEY });
  assert.equal(catchKey(KEY, { expect: 'audar', before: '' }).field, 'audarKey');
  assert.equal(catchKey(KEY, { expect: 'audar', before: KEY }), null);
  assert.equal(catchKey(KEY, { expect: 'groq', before: '' }), null, 'never into another box');
  assert.match(KEY_PAGES.audar.url, /^https:\/\/account\.audarai\.com/);
  let saved = null;
  const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(`enc:${s}`), decryptString: (b) => String(b).replace(/^enc:/, '') };
  const s = await new CloudSecrets({ read: async () => saved || DEFAULT_CLOUD, write: async (d) => { saved = structuredClone(d); } }, safe).load();
  assert.equal(await s.update({ audarKey: 'ak_no' }), 'bad_audar_key');
  assert.equal(await s.update({ audarKey: KEY }), null);
  assert.equal(s.audarKey, KEY);
  assert.equal(s.status().audar, true);
  assert.ok(!JSON.stringify(s.status()).includes(KEY) && !JSON.stringify(saved).includes(KEY));
  assert.ok(AUDAR_CLOUD_STEPS.some((t) => t.includes('حساب')), 'the account is his own step, said plainly');
});

test('5.17: what is left of the credit, in hours of talking', async () => {
  assert.deepEqual(readBalance({ code: 0, data: { currency: 'USD', balance: 99.5, reserved: 0.5 } }), { left: 99, currency: 'USD' });
  assert.deepEqual(readBalance({ currency: 'USD', balance: '12' }), { left: 12, currency: 'USD' });
  assert.equal(readBalance({ message: 'x' }), null);
  assert.match(creditLine({ left: 99, currency: 'USD' }), /99 دولار، تكفي حوالي \d+ ساعة/);
  assert.match(creditLine({ left: 0, currency: 'USD' }), /خلص/);
  const ok = await audarBalance(KEY, { fetchFn: async (u) => { assert.equal(u, `${AUDAR_API}/account/balance`); return answer(200, JSON.stringify({ code: 0, data: { currency: 'USD', balance: 100, reserved: 0 } }), 'application/json'); } });
  assert.equal(ok.ok, true); assert.equal(ok.balance.left, 100);
  assert.equal((await audarBalance(KEY, { fetchFn: async () => answer(401, '{}') })).error, 'bad_key');
});

test('5.17: the page, the bridge and the record know the new voice', () => {
  const html = read('src/renderer/index.html');
  for (const id of ['ac-status', 'ac-steps', 'ac-key', 'ac-voice', 'ac-try', 'audar-local']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(read('src/main/preload.cjs'), /audarCloud: \{/);
  assert.ok(OUTBOUND.some((o) => o.host.includes('api.audarai.com')), 'the address is in the record');
  assert.ok(AUDAR_CLOUD_VOICES.some((v) => v.label.includes('عُمانية')));
});

test('5.17: Audar on his PC copies a human-sounding sample, with its exact words; his old choice still works', async () => {
  const { mkdtemp, readFile } = await import('node:fs/promises');
  const { existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { createAudarVoice } = await import('../src/main/voice/audar-voice.js');
  const { AUDAR_SAMPLES, audarCopies, audarSample } = await import('../src/core/audar-voice.js');
  const { LOCAL_VOICE_IDS } = await import('../src/main/voice/local-voice.js');
  assert.equal(audarCopies(undefined, LOCAL_VOICE_IDS), AUDAR_SAMPLES[0].id, 'the human-sounding one unless he chooses');
  assert.equal(audarCopies('boy', LOCAL_VOICE_IDS), 'boy');
  assert.equal(audarCopies('../x', LOCAL_VOICE_IDS), AUDAR_SAMPLES[0].id);
  const dir = await mkdtemp(join(tmpdir(), 'k517-'));
  const asked = [];
  const av = createAudarVoice({
    engineDir: join(dir, 'engine'), dataDir: join(dir, 'data'), workerScript: async () => 'w.py', spawnFn: () => { throw new Error('not here'); },
    makeRef: async (v) => { asked.push(`made ${v}`); return new Uint8Array([1]); }, sample: async (f) => { asked.push(`sample ${f}`); return new Uint8Array([2, 3]); }, exists: (p) => existsSync(p),
  });
  for (const s of AUDAR_SAMPLES) {
    const file = await av.reference(s.id);
    assert.deepEqual([...await readFile(file)], [2, 3], 'copied out of the program so the engine can read it');
    // the real file: spoken length, mono, and words that a voice reads (no digits, no marks of ours)
    const wav = readWav16(readFileSync(new URL(`../assets/voice/${s.file}`, import.meta.url)));
    const secs = wav.samples.length / wav.rate;
    assert.ok(secs >= 4 && secs <= 15, `${s.id}: ${secs}s`);
    assert.doesNotMatch(s.text, /[0-9٠-٩[\]<|>]/);
    assert.equal(audarSample(s.id).text, s.text);
  }
  await av.reference('man');
  assert.deepEqual(asked, [...AUDAR_SAMPLES.map((s) => `sample ${s.file}`), 'made man']);
  const audar = { ready: true, speak: async () => ({ ok: true, audio: new Uint8Array([9]) }) };
  assert.equal(router({ audar, key: false }).r.voiceFor('audar'), AUDAR_SAMPLES[0].id);
  assert.equal(router({ audar, key: false, settings: { audarSample: 'man' } }).r.voiceFor('audar'), 'man');
});

test('5.17: his own invented voice is added to the account once, when the service does not know it', async () => {
  const seen = []; let known = false;
  const fetchFn = async (url, init) => {
    if (url.endsWith('/audio/speakers')) { seen.push(['add', init.body.get('name'), init.body.get('transcript').slice(0, 9), init.body.get('audio_file').size, init.headers['X-API-Key'] === KEY]); known = true; return answer(200, '{}'); }
    seen.push(['say', JSON.parse(init.body).voice]);
    return known ? answer(200, tone(0.3)) : answer(404, '{"code":404}');
  };
  const x = router({ fetchFn });
  assert.equal(x.r.voiceFor('audarcloud'), 'Khalfoon-young', 'the same voice as on his PC unless he picks another');
  assert.equal((await x.r.speak('هلا يا شباب.')).ok, true);
  assert.equal((await x.r.speak('يلا نبدا.')).ok, true);
  assert.deepEqual(seen, [['say', 'Khalfoon-young'], ['add', 'Khalfoon-young', 'هلا والله', 4, true], ['say', 'Khalfoon-young'], ['say', 'Khalfoon-young']]);
  assert.equal(router({ settings: { audarSample: 'kid' } }).r.voiceFor('audarcloud'), 'Khalfoon-kid', 'the sample he picks is his voice in the cloud too');
  assert.equal(router({ settings: { audarSample: 'man' } }).r.voiceFor('audarcloud'), 'Khalfoon-young', 'an old machine voice is never sent there');
  // a voice of the service's own is never added
  const y = router({ fetchFn: async (u) => { assert.ok(!u.endsWith('/speakers')); return answer(404, '{}'); }, settings: { audarCloudVoice: 'Aisha' } });
  assert.equal((await y.r.speak('هلا', { provider: 'audarcloud', voice: 'Aisha' })).error, 'no_voice');
  assert.equal((await addAudarVoice(KEY, { name: 'x', text: 'y', wav: null })).error, 'no_sample');
});

test('5.17: pauses like a speaker, not a metronome', () => {
  assert.equal(gapAfter('خلصنا.'), 0.24);
  assert.ok(gapAfter('كم يطلع الجواب؟') > gapAfter('بسيطة، صح؟'), 'a real question waits for the class');
  const long = 'نطرح خمسة من الطرفين عشان نعزل المجهول، وبعدين نقسم الطرفين على اثنين ونشوف شو يطلع معنا.';
  assert.ok(gapAfter(long) > gapAfter('افتحوا الكتاب.'));
  assert.equal(gapAfter(`${long} يلا.`), 0.24, 'the last sentence of the piece decides');
});
