// Voice 3.4: the speaking-voice services (main/voice/providers.js), their cache, the secrets they
// need, the blind voice test and the text a voice reads (core/voice-text.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { speakAzure } from '../src/main/cloud.js';
import { speakGemini, speakEleven, pickGeminiTtsModel, createVoiceRouter, pcmToWav, DEFAULT_STYLE, audioKey } from '../src/main/voice/providers.js';
import { VoiceCache, COMMON_PHRASES } from '../src/main/voice/cache.js';
import { CloudSecrets, DEFAULT_CLOUD } from '../src/main/secrets.js';
import { prepareForTTS, numberWords, numbersToWords, voiceChunks, stripMarks } from '../src/core/voice-text.js';
import { choicePatch, labRows } from '../src/renderer/voice-lab.js';
import { MindClient } from '../src/renderer/mind-ui.js';
import { wordKey } from '../src/core/pronounce.js';

const AZ = { key: 'k', region: 'uaenorth' };
const reply = (status, body = {}, bytes = new Uint8Array([9, 9]).buffer) => ({ ok: status >= 200 && status < 300, status, json: async () => body, arrayBuffer: async () => bytes });
const noSleep = async () => {};

// ------------------------------------------------------------------ the text a voice reads

test('voice text: no partial tashkeel — all marks go, except a few misread words and the teacher\'s corrections', () => {
  const s = prepareForTTS('هَلَا وَاللّٰه يَا أُسْتَاذ، اليَوْمُ بَنَحِلّ المُعَادَلَة فِي الحِصَّة مَعَ خَلْفُون فِي عُمَان');
  assert.equal(s, 'هلا والله يا أستاذ، اليوم بنحل المعادلة في الحِصَّة مع خَلْفُون في عُمَان');
  // the teacher's own words keep exactly his vowels (pron-fix and «انطق X كذا» still work)
  assert.equal(prepareForTTS('افتح الطابعة', { [wordKey('الطابعة')]: 'الطّابِعَة' }), 'افتح الطّابِعَة');
  assert.equal(prepareForTTS('والطابعة', { [wordKey('الطابعة')]: 'الطّابِعَة' }), 'والطّابِعَة');
  // English names still come out in Arabic sounds, without vowels
  assert.equal(prepareForTTS('افتح PDF في Word'), 'افتح بي دي إف في وورد');
  // no two-consonant dialect spellings reach the voice
  assert.doesNotMatch(prepareForTTS('شوي وبعدين نسوي ونكمل'), /[ْ]/);
});

test('voice text: numbers in words, one way every time; times, decimals, long codes', () => {
  assert.deepEqual([0, 7, 11, 12, 21, 100, 200, 305, 1000, 2000, 5000, 11000, 2026, 1500000].map(numberWords),
    ['صفر', 'سبعة', 'أحد عشر', 'اثنا عشر', 'واحد وعشرين', 'مئة', 'مئتين', 'ثلاث مئة وخمسة', 'ألف', 'ألفين', 'خمس آلاف', 'أحد عشر ألف', 'ألفين وستة وعشرين', 'مليون وخمس مئة ألف']);
  assert.equal(numbersToWords('الساعة 10:30 و 7:15 و 9:00'), 'الساعة عشرة ونص و سبعة وربع و تسعة');
  assert.equal(numbersToWords('0 فاصلة 05'), 'صفر فاصلة صفر خمسة');
  assert.equal(numbersToWords('رقم 96891234567'), 'رقم تسعة ستة ثمانية تسعة واحد اثنين ثلاثة أربعة خمسة ستة سبعة');
  assert.equal(prepareForTTS('٢٥ طالب و ٣٫٥ و ١٠٪'), 'خمسة وعشرين طالب و ثلاثة فاصلة خمسة و عشرة بالمئة');
});

test('voice text: no emoji or symbols, paragraphs kept, hints and feelings dropped', () => {
  assert.equal(prepareForTTS('[happy] برافو 👏🎉✓ يا شباب!\n\n(قول «التالي») السؤال الثاني ⭐'), 'برافو يا شباب!\nالسؤال الثاني');
  assert.equal(stripMarks('مُعَادَلَةٌ'), 'معادلة');
});

test('voice text: a reply goes in few requests — first short sentence alone, then paragraphs up to the limit, never cut at «،»', () => {
  const para = 'جملة فيها فاصلة، وكلام بعدها طويل شوي عشان نختبر.';
  const text = `حاضر يا أستاذ. ${para}\n${para}\n${para}`;
  const chunks = voiceChunks(text, { max: 1500 });
  assert.deepEqual(chunks, ['حاضر يا أستاذ.', `${para}\n${para}\n${para}`]);
  const small = voiceChunks(text, { max: 120 });
  assert.ok(small.length >= 3 && small.every((c) => c.length <= 120), small.join(' | '));
  assert.ok(small.every((c) => !/^[،,]/.test(c) && !/،$/.test(c)), 'never cut at a comma');
  assert.deepEqual(voiceChunks('هلا!', { max: 1500 }), ['هلا!']);
});

// ------------------------------------------------------------------ Azure: the same voice, always

test('Azure voice: busy (429) → the SAME voice again after 0.5 s and 1.5 s; never another voice for that', async () => {
  const calls = []; const waits = [];
  let n = 0;
  const fetchFn = async (url, init) => { calls.push(init.body); n += 1; return n < 3 ? reply(429) : reply(200); };
  const r = await speakAzure(AZ, 'هلا', { fetchFn, voices: ['ar-OM-AbdullahNeural', 'ar-SA-HamedNeural'], sleep: async (ms) => waits.push(ms), format: 'wav' });
  assert.equal(r.ok, true);
  assert.equal(r.voice, 'ar-OM-AbdullahNeural');
  assert.deepEqual(waits, [500, 1500]);
  assert.ok(calls.every((b) => /ar-OM-AbdullahNeural/.test(b)), 'the same voice every time');
  // still busy after the retries: an error (the page keeps the bubble), not Hamed
  const busy = await speakAzure(AZ, 'هلا', { fetchFn: async () => reply(429), voices: ['ar-OM-AbdullahNeural', 'ar-SA-HamedNeural'], sleep: noSleep });
  assert.equal(busy.error, 'quota');
  // a server error is not a reason to change voice either
  const down = []; await speakAzure(AZ, 'هلا', { fetchFn: async (u, i) => { down.push(i.body); return reply(500); }, voices: ['ar-OM-AbdullahNeural', 'ar-SA-HamedNeural'], sleep: noSleep });
  assert.equal(down.length, 1);
});

test('Azure voice: only «not offered here» (400/404) moves to the next voice; WAV is asked for', async () => {
  const seen = []; const formats = [];
  const fetchFn = async (url, init) => { seen.push(/name="([^"]+)"/.exec(init.body)[1]); formats.push(init.headers['X-Microsoft-OutputFormat']); return seen.length === 1 ? reply(404) : reply(200); };
  const r = await speakAzure(AZ, 'هلا', { fetchFn, voices: ['ar-OM-AyshaNeural', 'ar-SA-HamedNeural'], format: 'wav' });
  assert.deepEqual(seen, ['ar-OM-AyshaNeural', 'ar-SA-HamedNeural']);
  assert.equal(r.voice, 'ar-SA-HamedNeural');
  assert.equal(formats[0], 'riff-24khz-16bit-mono-pcm');
  // a long paragraph is no longer cut at 600 characters when the caller allows more
  let body = '';
  await speakAzure(AZ, 'ا'.repeat(1400), { fetchFn: async (u, i) => { body = i.body; return reply(200); }, maxChars: 1600 });
  assert.ok(body.includes('ا'.repeat(1400)));
});

// ------------------------------------------------------------------ Gemini and ElevenLabs

test('Gemini speech model: found in the key\'s model list, never hard-coded', () => {
  const m = (name, methods = ['generateContent']) => ({ name: `models/${name}`, supportedGenerationMethods: methods });
  assert.equal(pickGeminiTtsModel([m('gemini-2.5-flash'), m('gemini-2.5-flash-preview-tts'), m('gemini-2.5-pro-preview-tts'), m('gemini-3.8-flash-lite-tts'), m('gemini-3.8-flash-tts')]), 'gemini-3.8-flash-tts');
  assert.equal(pickGeminiTtsModel([m('gemini-3.1-flash-tts-preview'), m('gemini-2.5-flash-preview-tts')]), 'gemini-3.1-flash-tts-preview');
  assert.equal(pickGeminiTtsModel([m('gemini-3.8-flash-tts', ['countTokens'])]), null);
  assert.equal(pickGeminiTtsModel([m('gemini-2.5-flash')]), null);
});

test('Gemini speech: one request with the fixed persona line, the chosen voice; PCM comes back as WAV', async () => {
  let sent;
  const pcm = Buffer.from([1, 0, 2, 0]);
  const fetchFn = async (url, init) => { sent = { url, init }; return reply(200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm.toString('base64') } }] } }] }); };
  const r = await speakGemini({ key: 'g-key', model: 'gemini-3.8-flash-tts', voice: 'Charon' }, 'هلا يا شباب', { fetchFn });
  assert.equal(r.ok, true);
  assert.match(sent.url, /\/models\/gemini-3\.8-flash-tts:generateContent$/);
  assert.equal(sent.init.headers['x-goog-api-key'], 'g-key');
  const body = JSON.parse(sent.init.body);
  assert.deepEqual(body.generationConfig.responseModalities, ['AUDIO']);
  assert.equal(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Charon');
  assert.equal(body.contents[0].parts[0].text, `${DEFAULT_STYLE}:\nهلا يا شباب`);
  assert.equal(Buffer.from(r.audio.subarray(0, 4)).toString(), 'RIFF');
  assert.equal(r.audio.length, 44 + 4);
  // busy → the same request again; a refused key is named
  let n = 0;
  const busy = await speakGemini({ key: 'k', model: 'm-tts' }, 'هلا', { fetchFn: async () => { n += 1; return n === 1 ? reply(429) : reply(200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: 'AAA=' } }] } }] }); }, sleep: noSleep });
  assert.equal(busy.ok, true);
  assert.equal((await speakGemini({ key: 'k', model: 'm' }, 'هلا', { fetchFn: async () => reply(403) })).error, 'bad_key');
});

test('ElevenLabs speech: his voice id, xi-api-key, PCM 24 kHz → WAV', async () => {
  let sent;
  const r = await speakEleven({ key: 'sk_abc', voice: '21m00Tcm4TlvDq8ikWAM' }, 'هلا', { fetchFn: async (url, init) => { sent = { url, init }; return reply(200, {}, new Uint8Array([0, 0]).buffer); } });
  assert.equal(r.ok, true);
  assert.equal(sent.url, 'https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM?output_format=pcm_24000');
  assert.equal(sent.init.headers['xi-api-key'], 'sk_abc');
  assert.equal(JSON.parse(sent.init.body).text, 'هلا');
  assert.equal((await speakEleven({ key: 'k', voice: '../x' }, 'هلا')).error, 'not_configured');
  const wav = pcmToWav(new Uint8Array([1, 2]), 16000);
  assert.equal(new DataView(wav.buffer).getUint32(24, true), 16000);
});

// ------------------------------------------------------------------ the router, the cache, the secrets

function fakeSecrets({ azure = true, gemini = false, eleven = false, voiceUse = true } = {}) {
  return {
    azure: azure ? AZ : null,
    geminiKey: gemini ? 'g' : '',
    eleven: eleven ? { key: 'sk_x', voice: 'abcdefghij12' } : null,
    data: { gemini: gemini ? 'enc' : '', use: { voice: voiceUse } },
  };
}

test('voice router: «auto» keeps the old behaviour; a chosen service without its key falls back to Windows', () => {
  let settings = {};
  const r = createVoiceRouter({ secrets: fakeSecrets(), settings: () => settings });
  assert.equal(r.provider(), 'azure');
  assert.equal(createVoiceRouter({ secrets: fakeSecrets({ azure: false }), settings: () => ({}) }).provider(), 'windows');
  settings = { voiceProvider: 'gemini' };
  assert.equal(r.provider(), 'windows', 'no Gemini key');
  assert.equal(createVoiceRouter({ secrets: fakeSecrets({ gemini: true }), settings: () => settings }).provider(), 'gemini');
  assert.equal(createVoiceRouter({ secrets: fakeSecrets({ voiceUse: false }), settings: () => ({}) }).provider(), 'windows', 'cloud voice turned off');
  assert.deepEqual(createVoiceRouter({ secrets: fakeSecrets({ gemini: true }), settings: () => settings }).info(), { provider: 'gemini', far: false, sound: true, max: 4000, first: 0, mine: false }); // 5.17: far, sound
});

test('voice router: the voice that works here is kept; the cache answers the same words in the same voice', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-voice-'));
  try {
    const cache = new VoiceCache(dir);
    const saved = [];
    let calls = 0;
    const fetchFn = async (url, init) => { calls += 1; return /ar-OM-AyshaNeural/.test(init.body) ? reply(400) : reply(200); };
    const r = createVoiceRouter({ secrets: fakeSecrets(), settings: () => ({ voiceName: 'ar-OM-AyshaNeural' }), fetchFn, cache, saveVoice: (p, v) => saved.push([p, v]) });
    const a = await r.speak('هلا يا شباب');
    assert.equal(a.ok, true);
    assert.deepEqual(saved, [['azure', 'ar-SA-HamedNeural']]);
    const before = calls;
    // the saved voice is now the one asked (as main does)
    const r2 = createVoiceRouter({ secrets: fakeSecrets(), settings: () => ({ voiceName: 'ar-SA-HamedNeural' }), fetchFn, cache });
    const b = await r2.speak('هلا يا شباب');
    assert.equal(b.cached, true);
    assert.equal(calls, before, 'played from the disk, no request');
    assert.equal(audioKey('a', 'b').length, 40);
    // made ahead: the common phrases (each once)
    const made = await r2.prerender(COMMON_PHRASES.slice(0, 3), { sleep: noSleep });
    assert.equal(made, 3);
    assert.equal(await r2.prerender(COMMON_PHRASES.slice(0, 3), { sleep: noSleep }), 0, 'already there');
    // the cache keeps to its limits (least recently used first)
    const small = new VoiceCache(dir, { maxFiles: 2 });
    for (let i = 0; i < 4; i += 1) await small.put(audioKey('x', i), new Uint8Array([i + 1]));
    await small.prune();
    assert.ok((await readdir(dir)).filter((f) => f.endsWith('.wav')).length <= 2);
    assert.equal(await small.get('../../etc/passwd'), null, 'only its own keys');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('voice router: the blind test asks every service with a key, shuffled, labelled أ ب ج', async () => {
  const fetchFn = async (url) => (/generativelanguage/.test(url)
    ? (/models\?/.test(url) ? reply(200, { models: [{ name: 'models/gemini-3.8-flash-tts', supportedGenerationMethods: ['generateContent'] }] }) : reply(200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: 'AAA=' } }] } }] }))
    : reply(200));
  const r = createVoiceRouter({ secrets: fakeSecrets({ gemini: true, eleven: true }), settings: () => ({}), fetchFn });
  const list = await r.compare('هلا', { random: () => 0 });
  assert.deepEqual(list.map((c) => c.label), ['أ', 'ب', 'ج', 'د']);
  assert.deepEqual(new Set(list.map((c) => c.provider)), new Set(['azure', 'gemini', 'elevenlabs']));
  assert.ok(list.every((c) => c.ok && c.audio));
  // the page turns a choice into settings
  assert.deepEqual(choicePatch({ provider: 'gemini', voice: 'Charon' }), { voiceProvider: 'gemini', geminiVoice: 'Charon' });
  assert.deepEqual(choicePatch({ provider: 'azure', voice: 'ar-OM-AbdullahNeural' }), { voiceProvider: 'azure', voiceName: 'ar-OM-AbdullahNeural' });
  assert.deepEqual(labRows([{ label: 'أ', ok: false, error: 'quota', provider: 'azure' }])[0].note, 'خلص الحد');
});

test('secrets: the ElevenLabs key and voice id are checked, stored encrypted and never shown to the page', async () => {
  let saved = null;
  const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(`enc:${s}`), decryptString: (b) => String(b).replace(/^enc:/, '') };
  const s = await new CloudSecrets({ read: async () => saved || DEFAULT_CLOUD, write: async (d) => { saved = structuredClone(d); } }, safe).load();
  assert.equal(await s.update({ elevenKey: 'bad key!' }), 'bad_eleven_key');
  assert.equal(await s.update({ elevenVoice: '../../x' }), 'bad_eleven_voice');
  const key = `sk_${'a1'.repeat(24)}`;
  assert.equal(await s.update({ elevenKey: key, elevenVoice: '21m00Tcm4TlvDq8ikWAM' }), null);
  assert.ok(!JSON.stringify(saved).includes(key));
  assert.deepEqual(s.eleven, { key, voice: '21m00Tcm4TlvDq8ikWAM' });
  assert.equal(s.status().eleven, true);
  assert.ok(!JSON.stringify(s.status()).includes(key));
});

// ------------------------------------------------------------------ Claude's pieces of one turn

test('mind: the pieces Claude says close together in one turn are spoken as one', () => {
  const queued = [];
  const client = new MindClient({
    bridge: { mind: {} }, brain: { memory: { data: {} } }, ink: {}, animator: { play() {} }, character: { setEmotion() {} },
    voiceOut: { enabled: true, speaking: false, queue: (t) => queued.push(t) },
    showBubble() {}, localHear: () => null,
  });
  clearInterval(client.timer);
  client.busy = true;
  client.onEvent({ type: 'text', text: '[happy] حاضر.' });
  client.onEvent({ type: 'text', text: 'فتحت الوورد.' });
  client.speakNext();
  assert.equal(queued.length, 0, 'a piece that has just come waits a moment for the rest');
  client.lastSayAt -= 300;
  client.speakNext();
  assert.deepEqual(queued, ['حاضر.\nفتحت الوورد.']);
});
