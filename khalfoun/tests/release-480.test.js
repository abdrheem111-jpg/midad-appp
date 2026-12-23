// Khalfoun 4.8: «جيب المفتاح بضغطة» (the key page opens, the copied key is caught) and «صوت مثل المقطع».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY_PAGES, KEY_IDS, guessKey, catchKey, cleanKeyText, catchHint, maskKey, CATCH_MS } from '../src/core/key-links.js';
import { clipVoicePreset, CLIP_ELEVEN_VOICE, CLIP_AZURE_VOICE, CLIP_STYLE } from '../src/core/voice-preset.js';
import { VOICE_IDS } from '../src/core/speech-text.js';
import { GEMINI_VOICE_IDS } from '../src/main/voice/providers.js';
import { OUTBOUND } from '../src/core/approval-record.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => readFileSync(join(ROOT, p), 'utf8');
const KEYS = {
  groq: `gsk_${'a1B2'.repeat(13)}`,
  gemini: `AIza${'Sy0_-x'.repeat(6)}abc`,
  claude: `sk-ant-api03-${'Zz9_'.repeat(10)}`,
  eleven: `sk_${'0a1b2c3d'.repeat(6)}`,
  sk: `sk-${'f00d'.repeat(8)}`,
  azure: '0123456789abcdef0123456789abcdef',
};

test('4.8: every service with a key has its official https page, its box and its steps', () => {
  assert.deepEqual([...KEY_IDS].sort(), ['audar', 'azure', 'claude', 'deepseek', 'eleven', 'gemini', 'groq', 'kimi']);
  const record = OUTBOUND.map((o) => o.host).join(' ');
  for (const [id, p] of Object.entries(KEY_PAGES)) {
    const u = new URL(p.url);
    assert.equal(u.protocol, 'https:', id);
    assert.ok(record.includes(u.host), `${u.host} is in the approval record`);
    assert.match(p.field, /Key$/);
    assert.ok(catchHint(id).includes(p.name) && catchHint(id).includes('ألقط'));
  }
  assert.equal(CATCH_MS, 240000);
});

test('4.8: a copied key is recognised by its shape, with the quotes and «Bearer» people copy along', () => {
  assert.deepEqual(guessKey(KEYS.groq), { id: 'groq', key: KEYS.groq });
  assert.deepEqual(guessKey(`  "${KEYS.gemini}"  `), { id: 'gemini', key: KEYS.gemini });
  assert.equal(guessKey(`Bearer ${KEYS.claude}`).id, 'claude');
  assert.equal(guessKey(KEYS.eleven).id, 'eleven');
  assert.equal(guessKey(KEYS.azure).id, 'azure');
  assert.equal(cleanKeyText(`'${KEYS.groq}'`), KEYS.groq);
  for (const notKey of ['', 'مرحبا', 'hello world sk-123', 'https://console.groq.com/keys', 'x'.repeat(300), `gsk_ ${KEYS.groq}`]) assert.equal(guessKey(notKey), null, notKey);
});

test('4.8: DeepSeek and Kimi keys look alike, so the page he opened decides', () => {
  assert.equal(guessKey(KEYS.sk), null);
  assert.deepEqual(guessKey(KEYS.sk, 'deepseek'), { id: 'deepseek', key: KEYS.sk });
  assert.equal(guessKey(KEYS.sk, 'kimi').id, 'kimi');
  assert.equal(guessKey(KEYS.sk, 'groq'), null);
});

test('4.8: only a NEW copy, of a key for the page he opened, is caught (never into the wrong box)', () => {
  assert.equal(catchKey(KEYS.groq, { expect: 'groq', before: KEYS.groq }), null, 'what was already on the clipboard');
  assert.deepEqual(catchKey(KEYS.groq, { expect: 'groq', before: 'شي ثاني' }), { id: 'groq', key: KEYS.groq, field: 'groqKey' });
  assert.equal(catchKey(KEYS.gemini, { expect: 'groq' }), null, 'a Gemini key while waiting for Groq');
  assert.equal(catchKey(KEYS.groq, { expect: 'nothing' }), null);
  assert.equal(catchKey(KEYS.sk, { expect: 'kimi' }).field, 'kimiKey');
  assert.equal(catchKey(KEYS.azure, { expect: 'azure' }).field, 'azureKey');
});

test('4.8: caught keys pass the same checks the settings box uses, and are never shown whole', () => {
  const secrets = src('src/main/secrets.js');
  const re = (name) => new RegExp(new RegExp(`${name}[^/]*(/\\^[^\\n]*?\\$/)`).exec(secrets)[1].slice(1, -1));
  assert.ok(re('claudeKey').test(KEYS.claude));
  assert.ok(/^gsk_[A-Za-z0-9]{20,120}$/.test(KEYS.groq));
  assert.ok(/^(?:sk_)?[A-Za-z0-9]{24,80}$/.test(KEYS.eleven));
  assert.equal(maskKey(KEYS.groq), 'gsk_…a1B2');
  assert.ok(!maskKey(KEYS.claude).includes(KEYS.claude.slice(8, 20)));
});

test('4.8: main opens the page, watches the clipboard for a while, saves, tries, and tells the page', () => {
  const main = src('src/main/main.js');
  assert.match(main, /'cloud:catch-key'/);
  assert.match(main, /const before = clipboard\.readText\(\)/);
  assert.match(main, /catchKey\(clipboard\.readText\(\), \{ expect: id, before \}\)/);
  assert.match(main, /shell\.openExternal\(page\.url\)/);
  assert.match(main, /send\('cloud-key', \{ id, timeout: true \}\)/);
  assert.match(main, /patch\.elevenVoice = CLIP_ELEVEN_VOICE/);
  assert.match(src('src/main/preload.cjs'), /catchKey: \(id\) => ipcRenderer\.invoke\('cloud:catch-key'/);
  const page = src('src/renderer/overlay.js');
  assert.match(page, /case 'cloud-key': keyCaught\(ev\)/);
  assert.match(page, /label\.after\(b\)/, 'the button sits after the label, so the label still focuses its box');
});

test('4.8: «صوت مثل المقطع» picks the closest Gulf voice he has a key for', () => {
  assert.equal(clipVoicePreset({ eleven: true, azure: true }).provider, 'elevenlabs');
  assert.deepEqual(clipVoicePreset({ eleven: true }).cloud, { elevenVoice: CLIP_ELEVEN_VOICE });
  assert.equal(clipVoicePreset({ azure: true, gemini: true }).provider, 'azure');
  assert.equal(clipVoicePreset({ gemini: true }).provider, 'gemini');
  const none = clipVoicePreset({});
  assert.equal(none.provider, 'offline');
  assert.equal(none.missing, 'azure');
  assert.equal(none.cloud, null);
  const s = clipVoicePreset({ azure: true }).settings;
  assert.equal(s.voiceName, CLIP_AZURE_VOICE);
  assert.ok(VOICE_IDS.includes(s.voiceName), 'Fahed is one of the voices settings accept');
  assert.ok(GEMINI_VOICE_IDS.includes(s.geminiVoice));
  assert.equal(s.voiceMood, 'lively');
  assert.ok(s.voiceRate >= -25 && s.voiceRate <= 15);
  assert.ok(/^[A-Za-z0-9]{10,40}$/.test(CLIP_ELEVEN_VOICE));
  assert.ok(!/[\u0000-\u001f<>{}]/.test(CLIP_STYLE) && CLIP_STYLE.length <= 300);
  for (const has of [{ eleven: true }, { azure: true }, { gemini: true }, {}]) assert.ok(clipVoicePreset(has).say.length > 10);
  // 5.8: the button left the settings (two voices only); the preset stays for the code that uses it
  assert.doesNotMatch(src('src/renderer/index.html'), /id="voice-clip"/);
});
