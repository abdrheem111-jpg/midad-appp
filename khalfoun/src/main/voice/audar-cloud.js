// 5.17 «صوت كأنه إنسان»: speech from Audar's cloud with the teacher's own key (core/audar-cloud.js).
// One request a piece, WAV back, the usual limits on the whole answer (net-timeout.js).
import { fetchWhole } from '../net-timeout.js';
import { AUDAR_API, AUDAR_KEY_RE, audarCloudVoice, ownSample, readBalance } from '../../core/audar-cloud.js';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const errorName = (err) => {
  if (err?.name === 'AbortError') return 'timeout';
  const m = String(err?.message || err);
  return /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|ERR_INTERNET|ERR_NAME|fetch failed|network/i.test(m) ? 'offline' : m.slice(0, 120);
};
const STATUS = { 401: 'bad_key', 402: 'no_credit', 403: 'bad_key', 404: 'no_voice', 429: 'quota' };

/**
 * One piece of speech.
 * @param {{key: string, voice?: string, model?: string, speed?: number}} cfg
 * @param {string} text the line, already with its speaking mark if it has one
 * @returns {Promise<{ok: true, audio: Uint8Array, voice: string, format: 'wav', ms: number} | {ok: false, error: string}>}
 */
export async function speakAudarCloud(cfg, text, { fetchFn = fetch, timeoutMs = 15000, totalMs = 30000, retryMs = [400, 1200], sleep = pause, now = Date.now } = {}) {
  if (!AUDAR_KEY_RE.test(cfg?.key || '')) return { ok: false, error: 'not_configured' };
  const line = String(text || '').slice(0, 1200).trim();
  if (!line) return { ok: false, error: 'empty' };
  const voice = ownSample(cfg.voice) ? cfg.voice : audarCloudVoice(cfg.voice);
  const url = `${AUDAR_API}/speech/audio/speech${cfg.model ? `?provider=${encodeURIComponent(cfg.model)}` : ''}`;
  const speed = Math.max(0.7, Math.min(1.3, Number(cfg.speed) || 1));
  const body = JSON.stringify({ text: line, voice, response_format: 'wav', ...(speed !== 1 ? { speed } : {}) });
  for (let attempt = 0; ; attempt += 1) {
    const t0 = now();
    let res; let data;
    try {
      ({ res, body: data } = await fetchWhole(fetchFn, url, {
        method: 'POST', headers: { 'X-API-Key': cfg.key, 'Content-Type': 'application/json', Accept: 'audio/wav' }, body,
      }, { firstMs: timeoutMs, totalMs, read: async (r) => new Uint8Array(await r.arrayBuffer()) }));
    } catch (err) { return { ok: false, error: errorName(err) }; }
    if ((res.status === 429 || res.status === 502 || res.status === 503) && attempt < retryMs.length) { await sleep(retryMs[attempt]); continue; }
    if (!res.ok) return { ok: false, error: STATUS[res.status] || `http_${res.status}` };
    if (!data?.length || String.fromCharCode(...data.subarray(0, 4)) !== 'RIFF') return { ok: false, error: 'no_audio' };
    return { ok: true, audio: data, voice, format: 'wav', ms: now() - t0 };
  }
}

/**
 * Khalfoun's own invented voice added to the teacher's account, private to it (their form: name,
 * transcript, the sound file). Done once, the first time the service does not know the voice.
 */
export async function addAudarVoice(key, { name, text, wav }, { fetchFn = fetch, timeoutMs = 30000 } = {}) {
  if (!AUDAR_KEY_RE.test(key || '')) return { ok: false, error: 'bad_key' };
  if (!name || !text || !wav?.length) return { ok: false, error: 'no_sample' };
  const form = new FormData();
  form.set('name', name);
  form.set('transcript', text);
  form.set('language', 'Arabic');
  form.set('description', 'Khalfoon: an invented voice, no real person');
  form.set('audio_file', new Blob([wav], { type: 'audio/wav' }), `${name}.wav`);
  try {
    const { res } = await fetchWhole(fetchFn, `${AUDAR_API}/speech/audio/speakers`, { method: 'POST', headers: { 'X-API-Key': key, Accept: 'application/json' }, body: form }, { firstMs: timeoutMs, read: async () => null });
    if (res.ok || res.status === 409) return { ok: true }; // 409: it is there already
    return { ok: false, error: STATUS[res.status] || `http_${res.status}` };
  } catch (err) { return { ok: false, error: errorName(err) }; }
}

/** The key tried without spending anything: what is left of his credit, or why not. */
export async function audarBalance(key, { fetchFn = fetch, timeoutMs = 10000, now = Date.now } = {}) {
  if (!AUDAR_KEY_RE.test(key || '')) return { ok: false, error: 'bad_key' };
  const t0 = now();
  try {
    const { res, body } = await fetchWhole(fetchFn, `${AUDAR_API}/account/balance`, { headers: { 'X-API-Key': key, Accept: 'application/json' } }, { firstMs: timeoutMs, read: (r) => r.json().catch(() => null) });
    if (!res.ok) return { ok: false, error: STATUS[res.status] || `http_${res.status}` };
    const balance = readBalance(body);
    if (balance && balance.left <= 0) return { ok: false, error: 'no_credit', balance };
    return { ok: true, ms: now() - t0, balance };
  } catch (err) { return { ok: false, error: errorName(err) }; }
}
