// Khalfoun's speaking voice in the cloud, with the teacher's own keys (kept in secrets.js, never
// sent to the page). One service for a whole reply, one fixed persona, as few requests as
// possible, and every answer as 24 kHz mono WAV so the page plays them back to back.
//   azure      — Azure Speech (Arabic neural voices), the voice he had before
//   gemini     — Google's speech model with the Gemini key he already saved (model found at run time)
//   elevenlabs — optional: his ElevenLabs key and the voice id he chose
//   offline    — 3.25: «صوت خلفون» made on this PC (local-voice.js), no internet and no key
//   audar      — 5.2: the Audar Gulf voice made on this PC (audar-voice.js), copying his offline voice
//                (5.7: a normal choice, no longer a trial)
//   edge       — 5.17: Microsoft's online voices in the Edge on his PC (edge-voice.js): no key; the sound comes
//                from Edge, so nothing is returned here, and speak() gives the voice that steps in for it.
//   audarcloud — 5.17: the same maker's cloud voices with his own free-credit key (audar-cloud.js).
//                Not a choice of its own: «Audar» in the settings uses it whenever the key is there
//   windows    — the page uses the Windows voice (only when nothing better is there)
// 'auto': Azure when it has a key, otherwise his own offline voice once downloaded, otherwise Windows.
// A cloud voice that fails mid-lesson hands over to the offline voice for a minute (no robot voice).

import { createHash } from 'node:crypto';
import { fetchWhole } from '../net-timeout.js';
import { speakAzure, AZURE_VOICES } from '../cloud.js';
import { VOICE_IDS } from '../../core/speech-text.js';
import { CHUNK_MAX, FIRST_MAX } from '../../core/voice-text.js';
import { fromElevenAlignment } from '../../core/speech-timing.js';
import { buildAzureSsml, geminiStyle, elevenSettings, moodOf, feelingOf } from '../../core/prosody.js';
import { LOCAL_VOICE_IDS } from './local-voice.js';
import { speakAudarCloud, addAudarVoice } from './audar-cloud.js';
import { levelWav } from './level.js';
import { edgeVoice } from '../../core/edge-voices.js';
import { AUDAR_API, AUDAR_OWN_SAMPLE, audarCloudVoice, audarLine, audarTag, audarSpeed, createPace } from '../../core/audar-cloud.js';

export const PROVIDERS = ['auto', 'edge', 'azure', 'gemini', 'elevenlabs', 'offline', 'audar', 'audarcloud', 'windows'];
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const ELEVEN_BASE = 'https://api.elevenlabs.io/v1';

/** Google's built-in voices offered to the teacher (the first is the default). */
export const GEMINI_VOICES = [
  { id: 'Achird', label: 'ودود ★' }, { id: 'Charon', label: 'واضح' }, { id: 'Iapetus', label: 'صافي' },
  { id: 'Umbriel', label: 'هادي' }, { id: 'Puck', label: 'مرح' }, { id: 'Orus', label: 'ثابت' },
];
export const GEMINI_VOICE_IDS = GEMINI_VOICES.map((v) => v.id);

/** The one way Khalfoun sounds: said before every Gemini request, the same each time. */
export const DEFAULT_STYLE = 'اقرأ النص التالي بصوت معلّم عُماني دافئ ومبتسم، بلهجة خليجية خفيفة، بسرعة ثابتة متوسطة، واضح لطلاب الصف، بدون مبالغة';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** 5.7: Audar's speed (seconds of work per second of speech) from which a short first piece pays off */
export const AUDAR_QUICK_RTF = 0.35;

async function withTimeout(fetchFn, url, init, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try { return await fetchFn(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(timer); }
}

function errorName(err) {
  if (err?.name === 'AbortError') return 'timeout';
  const m = String(err?.message || err);
  return /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|fetch failed|network/i.test(m) ? 'offline' : m.slice(0, 120);
}

/** Raw 16-bit little-endian mono PCM → a WAV file. */
export function pcmToWav(pcm, sampleRate = 24000) {
  const data = pcm instanceof Uint8Array ? pcm : new Uint8Array(pcm);
  const out = new Uint8Array(44 + data.length);
  const v = new DataView(out.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i += 1) out[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + data.length, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, data.length, true);
  out.set(data, 44);
  return out;
}

/**
 * The best speech model in Google's list for this key: newest version, a full «flash» before a
 * «lite», a released model before a preview. Never hard-coded: names change often.
 */
export function pickGeminiTtsModel(models) {
  const names = (models || [])
    .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
    .map((m) => String(m.name || m).replace(/^models\//, ''))
    .filter((n) => /^gemini-[\d.]+-.*tts/.test(n));
  const ver = (n) => Number(/^gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] || 0);
  const score = (n) => ver(n) * 100 + (/flash/.test(n) && !/lite/.test(n) ? 20 : /pro/.test(n) ? 5 : 10) + (/preview|exp/.test(n) ? 0 : 3);
  return names.sort((a, b) => score(b) - score(a))[0] || null;
}

/**
 * Gemini speech: the persona line, then the text, as one request. Returns WAV.
 * @param {{key: string, model: string, voice?: string, style?: string}} cfg
 */
export async function speakGemini(cfg, text, { fetchFn = fetch, timeoutMs = 25000, totalMs = 45000, retryMs = [500, 1500], sleep = pause } = {}) {
  if (!cfg?.key || !cfg.model) return { ok: false, error: 'not_configured' };
  const line = String(text || '').slice(0, 4000).trim();
  if (!line) return { ok: false, error: 'empty' };
  const voice = GEMINI_VOICE_IDS.includes(cfg.voice) ? cfg.voice : GEMINI_VOICE_IDS[0];
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: `${String(cfg.style || DEFAULT_STYLE).slice(0, 300)}:\n${line}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
  });
  for (let attempt = 0; ; attempt += 1) {
    let res; let data;
    try {
      // 3.22: the limit covers the whole answer (a stalled download never hangs him)
      ({ res, body: data } = await fetchWhole(fetchFn, `${GEMINI_BASE}/models/${encodeURIComponent(cfg.model)}:generateContent`, {
        method: 'POST', headers: { 'x-goog-api-key': cfg.key, 'Content-Type': 'application/json' }, body,
      }, { firstMs: timeoutMs, totalMs, read: (r) => r.json().catch(() => null) }));
    } catch (err) { return { ok: false, error: errorName(err) }; }
    if (res.status === 401 || res.status === 403) return { ok: false, error: 'bad_key' };
    if (res.status === 429 && attempt < retryMs.length) { await sleep(retryMs[attempt]); continue; }
    if (res.status === 404) return { ok: false, error: 'no_model' };
    if (!res.ok) return { ok: false, error: res.status === 429 ? 'quota' : `http_${res.status}` };
    const part = (data?.candidates?.[0]?.content?.parts || []).find((p) => p?.inlineData?.data);
    if (!part) return { ok: false, error: 'no_audio' };
    const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || '')?.[1]) || 24000;
    const raw = Buffer.from(part.inlineData.data, 'base64');
    const isWav = raw.subarray(0, 4).toString('latin1') === 'RIFF';
    return { ok: true, audio: isWav ? new Uint8Array(raw) : pcmToWav(new Uint8Array(raw), rate), voice, format: 'wav' };
  }
}

/**
 * ElevenLabs speech (his key and voice id). Returns WAV.
 * 3.29: asks for the «with-timestamps» answer first (the same audio plus when each character is
 * said), so his mouth and the captions follow the real words; any trouble with that answer falls
 * back to the plain audio endpoint, so the voice never depends on it.
 */
export async function speakEleven(cfg, text, { fetchFn = fetch, timeoutMs = 20000, totalMs = 40000, retryMs = [500, 1500], sleep = pause, model = 'eleven_multilingual_v2', settings = null, timestamps = true } = {}) {
  if (!cfg?.key || !/^[A-Za-z0-9]{10,40}$/.test(cfg.voice || '')) return { ok: false, error: 'not_configured' };
  const line = String(text || '').slice(0, 2500).trim();
  if (!line) return { ok: false, error: 'empty' };
  const body = JSON.stringify({ text: line, model_id: model, voice_settings: settings || { stability: 0.6, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true } });
  const headers = { 'xi-api-key': cfg.key, 'Content-Type': 'application/json' };
  let stamped = timestamps;
  for (let attempt = 0; ; attempt += 1) {
    let res; let data;
    const url = `${ELEVEN_BASE}/text-to-speech/${cfg.voice}${stamped ? '/with-timestamps' : ''}?output_format=pcm_24000`;
    try {
      // 3.22: the limit covers the whole audio (a stalled download never hangs him)
      ({ res, body: data } = await fetchWhole(fetchFn, url, {
        method: 'POST', headers: { ...headers, Accept: stamped ? 'application/json' : 'audio/pcm' }, body,
      }, { firstMs: timeoutMs, totalMs, read: stamped ? (r) => r.json().catch(() => null) : async (r) => new Uint8Array(await r.arrayBuffer()) }));
    } catch (err) {
      if (stamped && errorName(err) !== 'timeout') { stamped = false; attempt -= 1; continue; }
      return { ok: false, error: errorName(err) };
    }
    if (res.status === 401 || res.status === 403) return { ok: false, error: 'bad_key' };
    if (res.status === 429 && attempt < retryMs.length) { await sleep(retryMs[attempt]); continue; }
    if (stamped && (!res.ok || typeof data?.audio_base64 !== 'string' || !data.audio_base64)) {
      if (res.status === 429) return { ok: false, error: 'quota' };
      stamped = false; attempt -= 1; continue; // the timed answer is unusable here: the plain audio
    }
    if (!res.ok) return { ok: false, error: res.status === 429 ? 'quota' : `http_${res.status}` };
    if (!stamped) return { ok: true, audio: pcmToWav(data, 24000), voice: cfg.voice, format: 'wav' };
    const pcm = new Uint8Array(Buffer.from(data.audio_base64, 'base64'));
    const timing = fromElevenAlignment(data.alignment || data.normalized_alignment);
    return { ok: true, audio: pcmToWav(pcm, 24000), voice: cfg.voice, format: 'wav', ...(timing ? { timing } : {}) };
  }
}

/** The cache key of a piece of audio: everything that changes how it sounds. */
export const audioKey = (...parts) => createHash('sha256').update(parts.map(String).join('\u0000')).digest('hex').slice(0, 40);

/**
 * Picks the service for each reply and keeps the voice the teacher chose.
 * @param {{secrets: object, settings: () => object, fetchFn?: typeof fetch, cache?: {get: Function, put: Function},
 *   saveVoice?: (provider: string, voice: string) => void, log?: (...a: any[]) => void, sleep?: Function,
 *   mine?: {lookup: (text: string) => Promise<Uint8Array|null>, want: (text: string, p?: number) => Promise<number>, status: () => object}}} d
 *   d.mine: the teacher's own voice (my-voice.js), used before the service whenever it has the words
 *   d.local: 3.25, the offline voice (local-voice.js): {ready, speak(text, {voice, feeling, rate})}
 *   d.audar: 5.2, the Audar voice (audar-voice.js): {ready, speak(text, {voice}), warm(), status()}
 *   d.phrases: 5.7 «ذاكرة الكلام» (core/phrase-memory.js): {record(text), top(n)}
 *   d.edge: 5.17, the online voice in his Edge (edge-voice.js): {ready}
 *   d.sample: 5.17, a shipped voice sample's bytes by file name (assets/voice)
 *   d.now: the clock (tests)
 */
export function createVoiceRouter(d) {
  const fetchFn = d.fetchFn || fetch;
  const log = d.log || (() => {});
  let geminiModel = null;

  const azureOn = () => Boolean(d.secrets.azure);
  const geminiOn = () => Boolean(d.secrets.data?.gemini);
  const elevenOn = () => Boolean(d.secrets.eleven);
  const offlineOn = () => Boolean(d.local?.ready);
  const audarOn = () => Boolean(d.audar?.ready);
  const audarCloudOn = () => Boolean(d.secrets.audarKey);
  const edgeOn = () => Boolean(d.edge?.ready);
  const available = { azure: azureOn, gemini: geminiOn, elevenlabs: elevenOn, offline: offlineOn, audar: audarOn, audarcloud: audarCloudOn };
  const pace = createPace(); // 5.17: the most natural cloud model while it answers in good time
  const now = d.now || Date.now;
  let cloudDownUntil = 0; // after a cloud failure: the offline voice carries on for a minute
  const CLOUD_REST_MS = 60000;
  const KEY_REST_MS = 30 * 60000; // 5.17: no credit or a refused key will not mend itself in a minute

  /** 5.17: who speaks while the online voice cannot: his own voice of before; Azure's only where that one is not on the PC. */
  function standIn() {
    if (offlineOn()) return 'offline';
    return azureOn() && d.secrets.data?.use?.voice !== false && now() >= cloudDownUntil ? 'azure' : 'windows';
  }

  /** The service used now ('windows' when no other voice can be used). */
  function provider() {
    const chosen = PROVIDERS.includes(d.settings().voiceProvider) ? d.settings().voiceProvider : 'auto';
    // the cloud switch (use.voice) turns off cloud voices only: his offline voice sends nothing out
    const cloudOff = d.secrets.data?.use?.voice === false;
    const fallback = offlineOn() && chosen !== 'windows' ? 'offline' : 'windows';
    if (chosen === 'windows') return 'windows';
    if (chosen === 'offline') return fallback;
    if (chosen === 'edge') return edgeOn() && !cloudOff ? 'edge' : standIn(); // 5.17
    if ((chosen === 'audar' || chosen === 'audarcloud') && audarCloudOn() && !cloudOff && now() >= cloudDownUntil) return 'audarcloud'; // 5.17
    // 5.17: no credit, no internet or the cloud switched off: the online voice of Edge, then his voice on this PC
    if ((chosen === 'audar' || chosen === 'audarcloud') && audarCloudOn()) return edgeOn() && !cloudOff ? 'edge' : standIn();
    if (chosen === 'audar' || chosen === 'audarcloud') return audarOn() ? 'audar' : edgeOn() && !cloudOff ? 'edge' : fallback; // made on this PC: the cloud switch does not touch it
    if (cloudOff || now() < cloudDownUntil) return fallback;
    if (chosen === 'auto') return azureOn() ? 'azure' : fallback;
    return available[chosen]() ? chosen : fallback;
  }

  function voiceFor(p) {
    const s = d.settings();
    if (p === 'edge') return edgeVoice(s.voiceName).id;
    if (p === 'azure') return VOICE_IDS.includes(s.voiceName) ? s.voiceName : VOICE_IDS[0];
    if (p === 'gemini') return GEMINI_VOICE_IDS.includes(s.geminiVoice) ? s.geminiVoice : GEMINI_VOICE_IDS[0];
    if (p === 'elevenlabs') return d.secrets.eleven?.voice || '';
    if (p === 'audarcloud') return audarCloudVoice(s.audarCloudVoice);
    if (p === 'offline' || p === 'audar') return LOCAL_VOICE_IDS.includes(s.offlineVoice) ? s.offlineVoice : LOCAL_VOICE_IDS[0];
    return '';
  }

  async function findGeminiModel() {
    if (geminiModel) return geminiModel;
    try {
      const res = await withTimeout(fetchFn, `${GEMINI_BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': d.secrets.geminiKey } }, 8000);
      if (!res.ok) return null;
      geminiModel = pickGeminiTtsModel((await res.json())?.models || []);
      log('voice: gemini speech model', geminiModel || 'none listed');
    } catch (err) { log('voice: gemini models', errorName(err)); }
    return geminiModel;
  }

  // «صوتي»: on, recorded and with some library; per reply (turn) one voice: a reply that started in
  // his voice stays in it while the library has the words, a reply that started in the usual voice stays there
  const mineOn = () => Boolean(d.mine && d.settings().myVoice === true && d.mine.status().recorded);
  const turns = new Map();
  function turnVoice(turn, v) {
    if (turn === undefined || turn === null) return;
    turns.set(String(turn), v);
    if (turns.size > 30) turns.delete(turns.keys().next().value);
  }

  /**
   * One piece of speech, in his own voice when the library has it (see speak for the service).
   * @param {string} text prepared for a voice
   * @param {string|number} [turn] the reply it belongs to (the page's)
   */
  async function speakTurn(text, turn, opts = {}) {
    d.phrases?.record(text); // 5.7: what he says often is made ahead next time
    if (mineOn()) {
      const was = turn === undefined || turn === null ? undefined : turns.get(String(turn));
      const audio = was === 'other' ? null : await d.mine.lookup(text).catch(() => null);
      if (audio) { turnVoice(turn, 'mine'); return { ok: true, audio, format: 'wav', provider: 'mine', voice: 'mine', cached: true }; }
      d.mine.want(text, 2).catch(() => {}); // made in his voice later: next time it is his
      turnVoice(turn, was || 'other');
      if (provider() === 'windows') return { ok: false, error: 'use_windows', provider: 'mine' };
    }
    return speak(text, {}, opts);
  }

  /**
   * The cache key of a line in a service and voice. Audar does not change with the mood (5.7: its
   * key leaves it out, so a sentence made once is found every time); 5.17: only its speaking mark
   * ([laughs], [excited]…) makes another piece of the same words.
   */
  function keyFor(p, voice, line, { feeling = 'neutral', emotion = '' } = {}) {
    const s = d.settings();
    const mood = moodOf(s.voiceMood);
    const tone = p === 'audar' || p === 'audarcloud' ? audarTag(line, emotion) : p === 'gemini' ? geminiStyle({ custom: s.voiceStyle, mood, feeling }) : `${mood}/${feeling}`;
    const rate = s.voiceRate ?? -5;
    return audioKey(p, voice, tone, p === 'azure' || p === 'offline' ? rate : p === 'audarcloud' ? audarSpeed(rate) : '', line);
  }

  /**
   * One piece of speech.
   * @param {string} text already prepared for a voice (core/voice-text.js)
   * @param {{provider?: string, voice?: string}} [want] a fixed service and voice (the voice test)
   * @param {{feeling?: string}} [opts] 3.19: his emotion now (the sentence's colour)
   */
  async function speak(text, want = {}, opts = {}) {
    let p = want.provider || provider();
    if (p === 'edge') p = standIn(); // 5.17: asked for sound itself: the voice that steps in for it
    if (p === 'windows' || !available[p]?.()) return { ok: false, error: 'local' };
    const voice = want.voice || voiceFor(p);
    const s = d.settings();
    // 3.19: the voice style (هادئ/حماسي/قصصي) and the feeling on his face shape every request
    const mood = moodOf(s.voiceMood);
    const feeling = feelingOf(String(opts.feeling || ''));
    const style = geminiStyle({ custom: s.voiceStyle, mood, feeling });
    const rate = s.voiceRate ?? -5;
    const line = String(text || '').trim();
    if (!line) return { ok: false, error: 'empty' };
    const emotion = String(opts.feeling || '');
    const key = keyFor(p, voice, line, { feeling, emotion });
    // 5.7: a sentence he says often was made ahead in a calm tone: played at once in that tone
    const hit = await d.cache?.get(key).catch?.(() => null)
      || (feeling !== 'neutral' ? await d.cache?.get(keyFor(p, voice, line)).catch?.(() => null) : null);
    if (hit) return { ok: true, audio: hit, format: 'wav', provider: p, voice, cached: true };
    let res;
    if (p === 'offline') {
      res = await d.local.speak(line, { voice, feeling, rate });
      if (!res.ok) { log('voice failed', p, res.error); return { ...res, provider: p }; }
      await d.cache?.put(key, res.audio).catch?.(() => {});
      return { ok: true, audio: res.audio, format: 'wav', provider: p, voice };
    }
    if (p === 'audar') {
      // 5.2 trial: while its engine warms up, or a sentence is too slow, his offline voice says it
      res = await d.audar.speak(audarLine(line, emotion), { voice });
      if (res.ok) {
        const audio = levelWav(res.audio); // 5.17: every piece at the same loudness
        await d.cache?.put(key, audio).catch?.(() => {});
        return { ok: true, audio, format: 'wav', provider: p, voice };
      }
      if (res.error !== 'warming') log('voice failed', p, res.error);
      if (!want.provider && offlineOn()) {
        const alt = await speak(line, { provider: 'offline' }, opts);
        if (alt.ok) return { ...alt, fellBack: p, why: res.error };
      }
      return { ...res, provider: p };
    }
    if (p === 'azure') {
      res = await speakAzure(d.secrets.azure, line, { fetchFn, format: 'wav', maxChars: CHUNK_MAX.azure + 100, voices: [...new Set([voice, ...AZURE_VOICES])], rate, sleep: d.sleep, ssml: (v, l) => buildAzureSsml(l, { voice: v, mood, feeling, rate }) });
      if (res.ok && res.voice !== voice && !want.voice) d.saveVoice?.('azure', res.voice); // the voice that works here is kept for next time
    } else if (p === 'gemini') {
      const model = await findGeminiModel();
      res = model ? await speakGemini({ key: d.secrets.geminiKey, model, voice, style }, line, { fetchFn, sleep: d.sleep }) : { ok: false, error: 'no_model' };
      if (res.error === 'no_model') geminiModel = null; // looked up again next time
    } else if (p === 'audarcloud') {
      const model = pace.model();
      const ask = () => speakAudarCloud({ key: d.secrets.audarKey, voice, model, speed: audarSpeed(rate) }, audarLine(line, emotion), { fetchFn, sleep: d.sleep });
      res = await ask();
      const own = AUDAR_OWN_SAMPLE;
      if (res.error === 'no_voice' && voice === own.voice) { // his own voice is not in the account yet: added once, then asked again
        const added = await addAudarVoice(d.secrets.audarKey, { name: voice, text: own.text, wav: await d.sample?.(own.file).catch(() => null) }, { fetchFn });
        log('voice: audar cloud, his own voice added', added.ok ? 'ok' : added.error);
        if (added.ok) res = await ask();
      }
      if (res.ok) {
        res.audio = levelWav(res.audio);
        log('voice: audar cloud', model, `${line.length} letters in ${res.ms} ms`);
        if (pace.took(res.ms)) log('voice: audar cloud was slow, next pieces from', pace.model());
      }
    } else {
      res = await speakEleven({ key: d.secrets.eleven.key, voice }, line, { fetchFn, sleep: d.sleep, settings: elevenSettings({ mood, feeling }) });
    }
    if (!res.ok) {
      log('voice failed', p, res.error);
      // 3.25: no internet / no credit mid-lesson → his offline voice says it, and the next minute too
      // 5.17: Audar's cloud gives way to the online voice of Edge first: the page says the piece with it (`far`)
      const far = p === 'audarcloud' && edgeOn();
      if (!want.provider && res.error !== 'empty' && (offlineOn() || far)) {
        cloudDownUntil = now() + (res.error === 'no_credit' || res.error === 'bad_key' ? KEY_REST_MS : CLOUD_REST_MS);
        if (far) return { ...res, provider: p, far: true, fellBack: p, why: res.error };
        const alt = await speak(line, { provider: 'offline' }, opts);
        if (alt.ok) return { ...alt, fellBack: p, why: res.error };
      }
      return { ...res, provider: p };
    }
    await d.cache?.put(keyFor(p, res.voice, line, { feeling, emotion }), res.audio).catch?.(() => {});
    return { ok: true, audio: res.audio, format: 'wav', provider: p, voice: res.voice, ...(res.timing ? { timing: res.timing } : {}) };
  }

  /** The candidates for the blind voice test: every service with a key, in its chosen voice. */
  function candidates() {
    const out = [];
    if (azureOn()) {
      out.push({ provider: 'azure', voice: voiceFor('azure') });
      if (voiceFor('azure') !== 'ar-OM-AbdullahNeural') out.push({ provider: 'azure', voice: 'ar-OM-AbdullahNeural' });
    }
    if (geminiOn()) out.push({ provider: 'gemini', voice: voiceFor('gemini') });
    if (elevenOn()) out.push({ provider: 'elevenlabs', voice: voiceFor('elevenlabs') });
    if (offlineOn()) out.push({ provider: 'offline', voice: voiceFor('offline') });
    if (audarOn()) out.push({ provider: 'audar', voice: voiceFor('audar') });
    if (audarCloudOn()) out.push({ provider: 'audarcloud', voice: voiceFor('audarcloud') });
    return out.slice(0, 5);
  }

  /** The same sentence in each candidate voice, in a shuffled order (the teacher chooses by ear). */
  async function compare(text, { random = Math.random } = {}) {
    const list = candidates();
    const results = [];
    for (const c of list) {
      const r = await speak(text, c);
      results.push({ ...c, ok: r.ok, audio: r.ok ? r.audio : null, error: r.ok ? undefined : r.error });
    }
    for (let i = results.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [results[i], results[j]] = [results[j], results[i]]; }
    return results.map((r, i) => ({ ...r, label: 'أبجد'[i] || String(i + 1) }));
  }

  /** Common short phrases made ahead of time, so they play at once and always sound the same. */
  async function prerender(lines, { gapMs = 400, sleep = pause } = {}) {
    if (provider() === 'windows' || provider() === 'edge') return 0; // (the online voice starts at once: nothing to make ahead)
    let made = 0;
    for (const line of lines) {
      const r = await speak(line);
      if (!r.ok) break; // no internet or no credit: try another day
      if (!r.cached) { made += 1; await sleep(gapMs); }
    }
    return made;
  }

  /**
   * 5.6 speed: when the teacher stops talking, the line to the voice service is opened before the
   * answer exists (a bare HEAD: no key, nothing billed), so the first sentence does not wait for a
   * new secure connection. At most once every 20 s.
   * @returns {string|null} the host warmed, or null
   */
  let warmedAt = -Infinity;
  function warm() {
    // 5.7: Audar's engine (if it was closed while idle) starts loading while he is still talking
    if (provider() === 'audar' && d.settings().voiceProvider === 'audar' && d.audar?.ready && !d.audar.status?.().working) {
      d.audar.warm?.().catch?.(() => {});
      return 'audar';
    }
    if (now() - warmedAt < 20000) return null;
    const p = provider();
    const url = p === 'azure' && d.secrets.azure?.region ? `https://${d.secrets.azure.region}.tts.speech.microsoft.com/cognitiveservices/v1`
      : p === 'elevenlabs' ? 'https://api.elevenlabs.io/v1/models'
        : p === 'audarcloud' ? AUDAR_API
          : p === 'gemini' ? 'https://generativelanguage.googleapis.com/v1beta/models' : null;
    if (!url) return null;
    warmedAt = now();
    Promise.resolve().then(() => fetchFn(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) })).then((r) => r?.body?.cancel?.()).catch(() => {});
    return new URL(url).host;
  }

  /**
   * 5.7 «ذاكرة الكلام»: the sentences he says often, made ahead in the voice in use while nothing is
   * being said, and kept in the cache. At most `limit` new ones a run; stops at the first failure
   * (no internet, no credit, Audar still loading) and tries again next time.
   * @param {{limit?: number, busy?: () => boolean, sleep?: Function, gapMs?: number}} [o]
   * @returns {Promise<{made: number, ready: number, wanted: number}>}
   */
  async function learnAhead({ limit = 6, busy = () => false, sleep = pause, gapMs = 300 } = {}) {
    const out = { made: 0, ready: 0, wanted: 0 };
    const p = provider();
    if (!d.phrases || p === 'windows' || p === 'edge' || !d.cache) return out;
    const voice = voiceFor(p);
    const list = d.phrases.top(80, { minTimes: p === 'audar' || p === 'offline' ? 2 : 3 }); // a cloud voice spends his free characters: only the really frequent
    out.wanted = list.length;
    const keys = list.map((line) => keyFor(p, voice, line));
    d.cache.keep?.(keys);
    for (const [i, line] of list.entries()) {
      if (await d.cache.has?.(keys[i])) { out.ready += 1; continue; }
      if (out.made >= limit || busy()) break;
      const r = await speak(line, { provider: p, voice });
      if (!r.ok) break;
      out.made += 1; out.ready += 1;
      await sleep(gapMs);
    }
    return out;
  }

  /**
   * 5.7: the longest first piece for this service. On Audar only when this PC makes speech at least
   * three times faster than it is said: the rest is then ready before the short first piece ends
   * (on a slower PC a short first piece would leave a pause after it, so the usual cut stays).
   */
  function firstMax(p) {
    if (p !== 'audar') return FIRST_MAX[p] || 0;
    const rtf = Number(d.audar?.status?.().rtf) || 0;
    return rtf > 0 && rtf <= AUDAR_QUICK_RTF ? FIRST_MAX.audar : 0;
  }

  return {
    provider, voiceFor, speak, wake: () => { cloudDownUntil = 0; }, audarModel: () => pace.model(), speakTurn, mineOn, compare, candidates, prerender, warm, learnAhead, keyFor,
    // 5.7: first: how long the first piece of a reply may be (a short first piece is heard sooner on a slow local voice)
    // 5.17: far: the online voice is his choice; max and first are then those of the voice that steps in for it
    info: () => { const p = provider(); const q = p === 'edge' ? standIn() : p; return { provider: p, far: d.settings().voiceProvider === 'edge', sound: q !== 'windows', max: CHUNK_MAX[q] || 0, first: firstMax(q), mine: mineOn() }; },
  };
}
