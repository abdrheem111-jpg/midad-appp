// 5.8 «إعدادات أبسط»: two voices (Azure's Omani voices and Audar), the unused settings gone, a switch for
// the speech bubble, and the Gemini key checked from the settings box to Google's server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trimSettings, settingsVoice, omaniVoice, OMANI_VOICE_IDS, SETTINGS_VOICE_PROVIDERS, SETTINGS_TRIM_VERSION } from '../src/core/settings-trim.js';
import { parseBubbleCommand } from '../src/core/bubble-pref.js';
import { recognize } from '../src/core/intents.js';
import { isFast } from '../src/core/fast-layer.js';
import { Brain } from '../src/core/brain.js';
import { defaultMemory } from '../src/core/memory.js';
import { TEMPLATES } from '../src/core/templates/ar-om.js';
import { PROVIDERS } from '../src/main/voice/providers.js';
import { CloudSecrets } from '../src/main/secrets.js';
import { createGeminiBrain, geminiError, thinkingFor, GEMINI } from '../src/main/brain/gemini-brain.js';
import { createHandsServer } from '../src/main/brain/hands-server.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const html = read('src/renderer/index.html');
const overlay = read('src/renderer/overlay.js');
const sse = (chunks) => new Response(new ReadableStream({
  start(c) {
    for (const ch of chunks) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(ch)}\n\n`));
    c.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
    c.close();
  },
}), { status: 200, headers: { 'content-type': 'text/event-stream' } });

test('5.8/5.17: the settings offer a few voices only: عبدالله online, his own without the internet, and Audar', () => {
  assert.deepEqual([...SETTINGS_VOICE_PROVIDERS], ['edge', 'offline', 'audar']);
  for (const p of SETTINGS_VOICE_PROVIDERS) assert.ok(PROVIDERS.includes(p), `${p} is a service the router knows`);
  const options = [...html.matchAll(/<select id="voice-provider">(.*?)<\/select>/gs)][0][1];
  assert.deepEqual([...options.matchAll(/value="([^"]+)"/g)].map((m) => m[1]), ['edge', 'offline', 'audar']);
  assert.deepEqual([...OMANI_VOICE_IDS], ['ar-OM-AbdullahNeural', 'ar-OM-AyshaNeural']);
  // main accepts no other service from the page
  assert.match(read('src/main/main.js'), /SETTINGS_VOICE_PROVIDERS\.includes\(patch\.voiceProvider\)/);
});

test('5.8/5.17: he starts once on عبدالله online; «صوتي» is switched off; what he picks later is his', () => {
  for (const was of [undefined, 'auto', 'gemini', 'elevenlabs', 'windows', 'azure']) assert.equal(settingsVoice(was), 'edge', String(was));
  for (const p of SETTINGS_VOICE_PROVIDERS) assert.equal(settingsVoice(p), p);
  assert.equal(omaniVoice('ar-SA-HamedNeural'), 'ar-OM-AbdullahNeural');
  assert.equal(omaniVoice('ar-OM-AyshaNeural'), 'ar-OM-AyshaNeural');
  assert.deepEqual(trimSettings({ voiceProvider: 'gemini', voiceName: 'ar-KW-FahedNeural', myVoice: true }),
    { settingsTrim: SETTINGS_TRIM_VERSION, voiceProvider: 'edge', voiceName: 'ar-OM-AbdullahNeural', myVoice: false });
  assert.equal(trimSettings({ settingsTrim: 1, voiceProvider: 'audar' }).voiceProvider, 'edge', 'from 5.8 to 5.11 «audar» meant the slow one on his PC');
  assert.equal(trimSettings({ settingsTrim: SETTINGS_TRIM_VERSION, voiceProvider: 'offline' }), null, 'once only: a later choice is his');
});

test('5.8: what left the settings is gone from the page, and the page still finds what it needs', () => {
  for (const id of ['voice-clip', 'voice-lab', 'voice-lab-go', 'gemini-voice', 'voice-style', 'cl-eleven', 'cl-eleven-voice', 'cl-groq',
    'cg-install', 'cg-signin', 'myvoice-row', 'k3-voiceowner', 'k3-metrics', 'k3-teach-export', 'offline-auto', 'offline-try',
    'voice-choice', 'voice-mood', 'audar-token', 'audar-install']) { // (the last four: 5.17)
    assert.ok(!html.includes(`id="${id}"`), `${id} is out of the settings`);
  }
  const brains = [...html.matchAll(/name="md-brain" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(brains, ['auto', 'claude', 'gemini', 'local']);
  // kept: the classroom, the brain, the voice he uses, the books, the moves, the remote, the maths writing
  for (const id of ['md-install', 'cl-gemini', 'cl-azure', 'audar-row', 'offline-voice', 'voice-provider', 'voice-rate', 'voice-try', 'k3-motions-import', 'rm-learn', 'mt-digits', 'st-speak', 'pron-row']) {
    assert.ok(html.includes(`id="${id}"`), `${id} stays`);
  }
  // every element the page reaches without «?.» is still in the page (or the code checks it first)
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const guarded = new Set(['k3-voiceowner', 'cg-state', 'cg-steps', 'cg-install', 'cg-signin', 'cg-signout', 'cg-priority', 'cg-progress', 'cg-result', 'cl-eleven-state', 'cl-eleven', 'cl-eleven-voice']);
  const bare = [...overlay.matchAll(/\$\('([a-z0-9-]+)'\)(?!\?)/g)].map((m) => m[1]).filter((id) => !ids.has(id) && !guarded.has(id));
  assert.deepEqual([...new Set(bare)], []);
  assert.doesNotMatch(overlay, /VoiceLab|MyVoicePanel|clipVoicePreset/);
});

test('5.8: «خبّي الفقاعة» and «رجّع الفقاعة» are understood at once, and only those', () => {
  const off = ['خبّي الفقاعة', 'يا خلفون شيل الفقاعة', 'طفي فقاعة الكلام', 'بدون فقاعة', 'ما ابا الفقاعة', 'لا تطلع الفقاعة', 'خل الفقاعة مخفية', 'خبي مربع الكلام', 'شيلها الفقاعة'];
  const on = ['رجّع الفقاعة', 'طلّع فقاعة الكلام', 'اظهر الفقاعة', 'خل الفقاعة تطلع', 'رجعها الفقاعة'];
  for (const s of off) assert.deepEqual(parseBubbleCommand(s), { on: false }, s);
  for (const s of on) assert.deepEqual(parseBubbleCommand(s), { on: true }, s);
  for (const s of ['الفقاعة', 'وين الفقاعة', 'اكتب في الفقاعة كلام كثير عن الكسور العشرية اليوم', 'خبي الملف', 'شيل الطالب احمد']) assert.equal(parseBubbleCommand(s), null, s);
  for (const s of [...off, ...on]) {
    const r = recognize(s);
    assert.equal(r.intent, 'bubble', s);
    assert.ok(isFast(r), `${s}: done on the PC, no mind needed`);
  }
});

test('5.8: the bubble choice is his: kept in his memory, said once, applied by the page', () => {
  const brain = new Brain({ memoryData: { ...defaultMemory(0), onboarded: true, level: 3, speak: true }, clock: () => 0 });
  const r = brain.hear('خبي الفقاعة');
  assert.equal(r.behavior, 'bubble:off');
  assert.equal(brain.memory.data.bubbleOff, true);
  assert.ok(r.say);
  const back = brain.hear('رجع الفقاعة');
  assert.equal(back.behavior, 'bubble:on');
  assert.equal(brain.memory.data.bubbleOff, false);
  for (const s of ['bubble_on', 'bubble_off']) assert.ok(TEMPLATES.filter((t) => t.s === s).length >= 2, s);
  // the page: one switch for the button, the badge, the settings box, the voice and the phone
  assert.match(html, /id="bubble-toggle"[^>]*aria-pressed="false"/);
  assert.match(html, /id="st-bubble"/);
  assert.match(overlay, /setBubbleHidden\(brain\.memory\.data\.bubbleOff === true/);
  assert.match(overlay, /case 'bubble': setBubbleHidden\(!bubbleHidden, \{ via: 'phone' \}\)/);
  assert.match(overlay, /case 'bubble:off': setBubbleHidden\(true, \{ keepCurrent: true/);
  assert.match(overlay, /a question waiting for his answer \(its buttons\) never disappears/);
  assert.match(overlay, /if \(bubbleHidden && lastAsked\) showBubble\(lastAsked\.text, lastAsked\.mood, true, 0, true\)/, 'a question asked with the bubble off shows with its buttons');
  assert.match(overlay, /BUBBLE_SILENT_LINE/, 'no bubble and no voice: he is told');
  assert.match(read('src/renderer/overlay.css'), /\.bubble-badge \{/);
});

test('5.8 Gemini: the key from the settings box reaches Google as his key, on the right road', async () => {
  const fakeSafe = { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(`enc:${t}`), decryptString: (b) => String(b).replace(/^enc:/, '') };
  let saved = null;
  const secrets = new CloudSecrets({ read: async () => ({}), write: async (d) => { saved = d; } }, fakeSafe);
  await secrets.load();
  assert.equal(await secrets.update({ geminiKey: 'not a key' }), 'bad_gemini_key');
  const key = `AIza${'x'.repeat(35)}`;
  assert.equal(await secrets.update({ geminiKey: `  ${key}  ` }), null, 'spaces around a pasted key are fine');
  assert.ok(!JSON.stringify(saved || secrets.data).includes(key), 'kept encrypted, never as written');
  assert.equal(secrets.geminiKey, key);
  assert.equal(secrets.status().gemini, true);
  assert.equal(await secrets.update({ geminiKey: 'AQ.Ab8RN6Kx-test_key.value12345' }), null, 'AI Studio\'s newer «AQ.» keys too');

  const hands = createHandsServer({ tools: [{ name: 'feel', description: 'Feel.', schema: {}, handler: async () => ({ content: [{ type: 'text', text: 'تم' }] }) }] });
  const seen = [];
  const fetchFn = async (url, init) => {
    seen.push({ url: String(url), auth: init.headers.authorization, body: JSON.parse(init.body) });
    return sse([{ choices: [{ delta: { content: 'هلا والله.' } }] }]);
  };
  // the same road main.js builds: the switch «Gemini يفكر» off hides the key from the mind
  const getKey = () => (secrets.data.use?.brain === false ? '' : secrets.geminiKey);
  const b = createGeminiBrain({ hands, getSettings: () => ({}), getKey, persona: () => 'p', fetchFn });
  assert.equal(await b.ready(), true);
  const r = await b.ask('هلا');
  assert.equal(r.ok, true);
  assert.equal(seen[0].url, `${GEMINI.baseUrl}/chat/completions`);
  assert.equal(seen[0].auth, 'Bearer AQ.Ab8RN6Kx-test_key.value12345');
  secrets.data.use.brain = false;
  assert.equal(await b.ready(), false);
  b.close(); await hands.close();
  // a key caught from the clipboard switches the smart mind on, as a typed one does
  assert.match(overlay, /ev\.id === 'gemini' && cloudInfo\?\.gemini && brain\?\.memory\.data\.mind !== 'claude'\) setMindSetting\(\{ mind: 'claude' \}\)/);
});

test('5.8 Gemini: a plain command never asks Flash for «minimal» thinking (Gemini 3.8 Flash refuses it)', () => {
  const flash = GEMINI.models.find((m) => m.id === 'gemini-flash-latest');
  const fixed = GEMINI.models.find((m) => m.id === 'gemini-3.8-flash');
  const lite = GEMINI.models.find((m) => m.id === 'gemini-flash-lite-latest');
  assert.deepEqual(thinkingFor(flash, { toolHint: true }), { reasoning_effort: 'low' });
  assert.deepEqual(thinkingFor(fixed, { toolHint: true }), { reasoning_effort: 'low' });
  assert.deepEqual(thinkingFor(lite, { toolHint: true }), { reasoning_effort: 'minimal' });
  assert.equal(geminiError(400, '{"error":{"code":400,"message":"Thinking level MINIMAL is not supported for this model.","status":"INVALID_ARGUMENT"}}'), 'effort');
  assert.equal(geminiError(400, '{"error":{"message":"reasoning_effort minimal is invalid for gemini-3.8-flash"}}'), 'effort');
  assert.equal(geminiError(400, '{"error":{"message":"API key not valid. Please pass a valid API key."}}'), 'auth');
});

test('5.8 Gemini: when Google refuses the thinking level, the same sentence goes again with the model\'s own', async () => {
  const hands = createHandsServer({ tools: [{ name: 'feel', description: 'Feel.', schema: {}, handler: async () => ({ content: [{ type: 'text', text: 'تم' }] }) }] });
  const sent = [];
  const fetchFn = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push(body.reasoning_effort ?? null);
    if (body.reasoning_effort) return new Response('{"error":{"code":400,"message":"Thinking level is not supported for this model.","status":"INVALID_ARGUMENT"}}', { status: 400 });
    if (body.stream) return sse([{ choices: [{ delta: { content: 'تمام.' } }] }]);
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ملخص' } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const b = createGeminiBrain({ hands, getSettings: () => ({ keyModels: { gemini: 'gemini-3.8-flash' } }), getKey: () => 'AQ.k', persona: () => '', fetchFn });
  const r = await b.ask('افتح الحاسبة', { toolHint: 'open_app' });
  assert.equal(r.ok, true);
  assert.equal(r.text, 'تمام.');
  assert.deepEqual(sent, ['low', null], 'refused once, then asked with the model\'s own level');
  await b.ask('هلا');
  assert.equal(sent.at(-1), null, 'remembered for the rest of the run');
  assert.equal(await b.oneShot('s', 'p'), 'ملخص');
  b.close(); await hands.close();
});
