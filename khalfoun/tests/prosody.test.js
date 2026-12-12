import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAzureSsml, sentencesOf, geminiStyle, elevenSettings, feelingOf, moodOf, VOICE_MOODS } from '../src/core/prosody.js';
import { speakAzure } from '../src/main/cloud.js';
import { createVoiceRouter } from '../src/main/voice/providers.js';

const V = 'ar-OM-AbdullahNeural';

test('sentences: questions, exclamations and Arabic wh-questions are told apart', () => {
  const s = sentencesOf('هلا يا شباب! تعرفون الجواب؟ كيف نحلها؟ نبدأ.\nخلاص');
  assert.deepEqual(s.map((x) => x.end), ['exclaim', 'question', 'question', 'statement', 'statement']);
  assert.equal(s[1].wh, false);
  assert.equal(s[2].wh, true, '«كيف…؟» is a wh-question');
  assert.equal(s[3].paragraphEnd, true);
});

test('Azure SSML: calm pace a bit slower than his setting, a yes/no question rises, «كيف؟» does not', () => {
  const x = buildAzureSsml('تعرفون الجواب؟ كيف نحلها؟', { voice: V, rate: -5 });
  assert.match(x, /^<speak version="1.0" xml:lang="ar-OM"><voice name="ar-OM-AbdullahNeural">/);
  const [yesNo, wh] = x.split('<break');
  assert.match(yesNo, /rate="-8%"/);
  assert.match(yesNo, /contour="\(0%,\+0%\) \(70%,\+3%\) \(100%,\+14%\)"/);
  assert.doesNotMatch(wh, /contour/);
});

test('Azure SSML: natural pauses at «،» and between sentences (longer after a long one); paragraphs pause longer', () => {
  const x = buildAzureSsml('أولاً، نجمع الحدود. بعدين نقسم على اثنين وكل شي يصير واضح وسهل للجميع.\nخلاص.', { voice: V });
  assert.match(x, /أولاً،<break time="140ms"\/>/);
  const gaps = [...x.matchAll(/<\/prosody><break time="(\d+)ms"\/>/g)].map((m) => Number(m[1]));
  assert.equal(gaps.length, 2);
  assert.ok(gaps[0] >= 300 && gaps[0] < 450, `${gaps}`);
  assert.equal(gaps[1], 450, 'a new paragraph');
  // lively: no fixed comma pauses (the neural voice breathes there on its own)
  assert.doesNotMatch(buildAzureSsml('أولاً، نجمع', { voice: V, mood: 'lively' }), /140ms|break time="0ms"/);
});

test('Azure SSML: key words are stressed gently (no <emphasis>: not offered for Arabic voices)', () => {
  const x = buildAzureSsml('انتبهوا، الجواب يساوي خمسة.', { voice: V });
  assert.match(x, /<prosody pitch="\+6%" rate="-6%">انتبهوا،<\/prosody>/);
  assert.match(x, /<prosody pitch="\+6%" rate="-6%">خمسة\.<\/prosody>/, 'the answer after «يساوي»');
  assert.doesNotMatch(x, /<emphasis|express-as/);
});

test('Azure SSML: the feeling colours the sentence; the mood changes pace and pitch', () => {
  const soft = buildAzureSsml('ما عليه، نحاول مرة ثانية.', { voice: V, feeling: 'soft' });
  assert.match(soft, /volume="-8%"/);
  assert.match(soft, /rate="-13%" pitch="-1%"/);
  const bright = buildAzureSsml('أحسنت!', { voice: V, feeling: 'bright', mood: 'lively' });
  assert.match(bright, /rate="\+4%"|rate="\+[0-9]+%"/);
  const story = buildAzureSsml('كان يا ما كان.', { voice: V, mood: 'story' });
  assert.match(story, /rate="-12%"/);
});

test('Azure SSML: nothing in the line can become markup', () => {
  const x = buildAzureSsml('<break time="9s"/> & "x"', { voice: V });
  assert.doesNotMatch(x, /<break time="9s"/);
  assert.match(x, /&lt;break/);
  assert.match(x, /&amp;/);
});

test('feelings and moods map safely; unknown values fall back', () => {
  assert.equal(feelingOf('excited'), 'bright');
  assert.equal(feelingOf('sad'), 'soft');
  assert.equal(feelingOf('curious'), 'curious');
  assert.equal(feelingOf('banana'), 'neutral');
  assert.equal(moodOf('x'), 'calm');
  assert.deepEqual(VOICE_MOODS, ['calm', 'lively', 'story']);
});

test('Gemini style: short, warm, with the feeling; the teacher\'s own line wins', () => {
  const s = geminiStyle({ mood: 'calm', feeling: 'bright' });
  assert.match(s, /هادئ ودافئ/);
  assert.match(s, /فرحانة/);
  assert.ok(s.length < 140, 'Google advises short styles (long notes make the voice drift)');
  assert.match(geminiStyle({ custom: 'بصوت جدي', feeling: 'soft' }), /^بصوت جدي، وبنبرة ناعمة/);
  assert.match(geminiStyle({ mood: 'story' }), /راوي قصص/);
});

test('ElevenLabs: steadier when calm, more colour when lively', () => {
  assert.ok(elevenSettings({ mood: 'calm' }).stability > elevenSettings({ mood: 'lively' }).stability);
  assert.ok(elevenSettings({ mood: 'lively', feeling: 'bright' }).style > elevenSettings({ mood: 'lively' }).style);
});

test('speakAzure: the richer SSML is used, and if Azure refuses it the plain form goes once in the same voice', async () => {
  const bodies = [];
  let n = 0;
  const fetchFn = async (url, init) => { bodies.push(init.body); n += 1; return n === 1 ? { ok: false, status: 400 } : { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(4) }; };
  const r = await speakAzure({ key: 'k', region: 'uaenorth' }, 'هلا؟', { fetchFn, voices: [V], ssml: (v, l) => buildAzureSsml(l, { voice: v }) });
  assert.equal(r.ok, true);
  assert.equal(r.voice, V);
  assert.match(bodies[0], /contour/);
  assert.doesNotMatch(bodies[1], /contour/);
  assert.match(bodies[1], /<prosody rate="-5%" pitch="\+2%">/);
});

test('the voice router sends the mood and his feeling to Azure, and caches each colour apart', async () => {
  const bodies = [];
  const store = new Map();
  const router = createVoiceRouter({
    secrets: { azure: { key: 'k', region: 'uaenorth' }, data: {} },
    settings: () => ({ voiceProvider: 'azure', voiceName: V, voiceMood: 'story', voiceRate: -5 }),
    fetchFn: async (url, init) => { bodies.push(init.body); return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(4) }; },
    cache: { get: async (k) => store.get(k) || null, put: async (k, v) => { store.set(k, v); } },
  });
  await router.speakTurn('أحسنت!', 1, { feeling: 'happy' });
  assert.match(bodies[0], /rate="-5%"|rate="-[0-9]+%"/);
  assert.match(bodies[0], /pitch="\+(1[0-5]|[5-9])%"/, 'a bright, lifted «!»');
  await router.speakTurn('أحسنت!', 2, { feeling: 'happy' });
  assert.equal(bodies.length, 1, 'cached');
  await router.speakTurn('أحسنت!', 3, { feeling: 'sad' });
  assert.equal(bodies.length, 2, 'a different feeling is a different sound');
  assert.match(bodies[1], /volume="-8%"/);
});
