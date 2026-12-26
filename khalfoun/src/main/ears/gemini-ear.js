// Khalfoun 5.16 «أذن Gemini»: live hearing with the free Gemini key (Google's Gemini Transcribe Live,
// December 2026). One WebSocket stays open while he is being talked to; each sentence is marked by
// our own voice detector (activityStart … activityEnd), so its last words come right after he
// stops. It also takes a list of words to expect: his name, the orders, the lesson's terms.
//
// Google closes a line after 10 minutes, or after 2 without sound: it is opened again at the next
// sentence (the sound waits here meanwhile). Pupils' names are never in the word list, and nothing is
// sent in the kids' mode. The key stays in the main process.

export const GEMINI_EAR_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
export const GEMINI_EAR_MODELS = ['gemini-transcribe-live-1', 'gemini-3.5-transcribe-live'];
/** Asked for in this order: a list the service refuses is dropped for the next one, once. */
export const GEMINI_EAR_LANGS = [['ar-OM'], ['ar-EG'], []];
const IDLE_MS = 100000; // closed by us before Google's own two minutes
const OPEN_MS = 6000;
const REST_MS = [15000, 60000, 300000, 1800000];
const MAX_WORDS = 100; // Google: best with about a hundred or fewer

/** The first message of a line. */
export function setupMessage({ model, langs, words }) {
  const hear = {};
  if (langs.length) hear.languageCodes = langs;
  if (words.length) hear.customVocabulary = words;
  return {
    setup: {
      model: `models/${model}`,
      generationConfig: { responseModalities: ['TEXT'] },
      inputAudioTranscription: hear,
      realtimeInputConfig: { automaticActivityDetection: { disabled: true } },
    },
  };
}

/** 16 kHz samples as base64 16-bit sound. */
export function pcm64(samples) {
  const pcm = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i += 1) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2);
  return pcm.toString('base64');
}

/** What a closed line means: is it the key, the quota, something in our setup, or the network? */
export function closeReason(code, reason = '') {
  const r = String(reason || '');
  if (/API key not valid|API_KEY_INVALID|PERMISSION|unauthenticated/i.test(r)) return 'bad_key';
  if (/quota|rate limit|RESOURCE_EXHAUSTED|exceeded/i.test(r) || code === 1013) return 'quota';
  if (/location is not supported/i.test(r)) return 'region_blocked';
  if (/language|languageCode/i.test(r)) return 'language';
  if (/vocabular/i.test(r)) return 'words';
  if (/not found|not supported for bidi|model/i.test(r)) return 'model';
  if (code === 1007 || code === 1003) return 'setup';
  return 'closed';
}

/**
 * @param {{key: () => string, WebSocket: any, words?: () => string[], log?: Function, now?: () => number,
 *   url?: string, openMs?: number, idleMs?: number}} o   WebSocket: the client of the «ws» package
 */
export function createGeminiEar(o) {
  const log = o.log || (() => {});
  const now = o.now || (() => Date.now());
  const idleMs = o.idleMs ?? IDLE_MS;
  let ws = null; let opening = null; let up = false; let idle = null; let current = null; let stopped = false;
  let model = 0; let lang = 0; let noWords = false; let fails = 0; let restUntil = 0; let dead = ''; let deadKey = '';

  const send = (m) => { try { ws?.send(JSON.stringify(m)); } catch { /* closing */ } };
  const sleep = () => { clearTimeout(idle); idle = setTimeout(() => shut(), idleMs); idle.unref?.(); };

  function shut() {
    clearTimeout(idle);
    const w = ws; ws = null; up = false; opening = null;
    try { w?.close(); } catch { /* closed */ }
  }

  /** A sentence is let go: a line that is still opening goes on (cut off, it would count as a failure on a slow line). */
  const drop = () => { if (!opening) shut(); };

  function failed(why) {
    fails += 1;
    if (why === 'bad_key' || why === 'region_blocked') { dead = why; deadKey = o.key(); log('gemini ear stopped', why); return; }
    restUntil = now() + (why === 'quota' ? REST_MS[3] : why === 'refused' ? REST_MS[2] : REST_MS[Math.min(fails - 1, REST_MS.length - 1)]);
    log('gemini ear rests', why, `${Math.round((restUntil - now()) / 1000)} s`);
  }

  /** The line, ready to take a sentence: true or false. */
  function open() {
    if (up && ws) return Promise.resolve(true);
    if (opening) return opening;
    if (!usable()) return Promise.resolve(false);
    opening = (async () => {
      for (let tries = 0; tries < 6; tries += 1) {
        const why = await once();
        if (why === 'ready') { fails = 0; return true; }
        if (stopped) return false;
        // the setup is loosened one step at a time: the language list, then the words, then the older model
        if ((why === 'language' || why === 'setup') && lang < GEMINI_EAR_LANGS.length - 1) { lang += 1; log('gemini ear: language list refused, next one', GEMINI_EAR_LANGS[lang].join(',') || 'automatic'); continue; }
        if ((why === 'words' || why === 'setup') && !noWords) { noWords = true; log('gemini ear: word list refused, without it'); continue; }
        if ((why === 'model' || why === 'setup') && model < GEMINI_EAR_MODELS.length - 1) { model += 1; lang = 0; noWords = false; log('gemini ear: model refused, next one', GEMINI_EAR_MODELS[model]); continue; }
        failed(why);
        return false;
      }
      failed('setup');
      return false;
    })().finally(() => { opening = null; });
    return opening;
  }

  function once() {
    return new Promise((resolve) => {
      let told = false; const tell = (x) => { if (!told) { told = true; clearTimeout(timer); resolve(x); } };
      const w = new o.WebSocket(o.url || GEMINI_EAR_URL, { headers: { 'x-goog-api-key': o.key() } });
      const timer = setTimeout(() => { tell('timeout'); try { w.terminate?.(); } catch { /* gone */ } }, o.openMs ?? OPEN_MS);
      ws = w; up = false;
      w.on('open', () => {
        const words = noWords ? [] : [...new Set((o.words?.() || []).map((x) => String(x || '').trim()).filter((x) => x && x.length <= 40))].slice(0, MAX_WORDS);
        try { w.send(JSON.stringify(setupMessage({ model: GEMINI_EAR_MODELS[model], langs: GEMINI_EAR_LANGS[lang], words }))); } catch { /* closing */ }
      });
      w.on('message', (data) => {
        let m; try { m = JSON.parse(String(data)); } catch { return; }
        if (m.setupComplete) { if (ws === w) { up = true; sleep(); } tell('ready'); return; }
        if (m.goAway && ws === w && !current) shut();
        if (m.serverContent && ws === w) current?.content(m.serverContent);
      });
      w.on('error', (e) => { // (403 may be the school's filter: only a 401 or Google's own words speak about the key)
        tell(/\b401\b/.test(String(e?.message)) ? 'bad_key' : /\b403\b/.test(String(e?.message)) ? 'refused' : /\b429\b/.test(String(e?.message)) ? 'quota' : 'offline'); });
      w.on('close', (code, reason) => {
        const why = closeReason(code, reason);
        if (!told) log('gemini ear closed at the start', code, String(reason || '').slice(0, 160));
        tell(why);
        if (ws === w) { ws = null; up = false; clearTimeout(idle); const c = current; current = null; c?.fail(why); if (c && ['quota', 'bad_key'].includes(why)) failed(why); }
      });
    });
  }

  function usable() {
    const key = o.key();
    if (dead && key !== deadKey) dead = ''; // a new key: a new start
    return Boolean(key) && !dead && !stopped && now() >= restUntil;
  }

  /**
   * One sentence, heard while it is said (the same shape as stream-stt.js).
   * @param {{onPartial?: (text: string) => void}} [s]
   */
  function session(s = {}) {
    if (!usable()) return null;
    if (current) { const c = current; current = null; drop(); c.fail('replaced'); }
    const t0 = now();
    let waiting = []; let live = false; let ended = false; let done = null; let settled = ''; let interim = ''; let grace = null;
    let finish; const end = new Promise((r) => { finish = r; });
    const text = () => [settled, interim].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    const settle = (r) => { if (done) return; clearTimeout(grace); done = { ...r, ms: now() - t0, service: 'gemini-live' }; if (current === me) current = null; if (ws) sleep(); finish(done); };
    const give = () => { const t = text(); settle(t ? { ok: true, text: t } : { ok: false, error: 'empty' }); };
    const me = {
      content(c) {
        if (done) return;
        if (c.interimInputTranscription) { interim = String(c.interimInputTranscription.text || '').trim(); }
        if (c.inputTranscription) { const t = String(c.inputTranscription.text || '').trim(); if (t) settled = `${settled} ${t}`.trim(); interim = ''; }
        const t = text();
        if (t && !ended) s.onPartial?.(t);
        // after he stopped: the settled words, a breath for one more piece, and it is the answer
        if (ended && (c.turnComplete || c.generationComplete)) { if (settled) give(); } else if (ended && c.inputTranscription) { clearTimeout(grace); grace = setTimeout(give, 140); }
      },
      fail(why) { const t = text(); settle(t ? { ok: true, text: t, ...(interim ? { late: true } : {}) } : { ok: false, error: why }); },
    };
    current = me;
    const sound = (f) => send({ realtimeInput: { audio: { data: pcm64(f), mimeType: 'audio/pcm;rate=16000' } } });
    open().then((good) => {
      if (done) return;
      if (!good) { me.fail('not_open'); return; }
      clearTimeout(idle);
      send({ realtimeInput: { activityStart: {} } });
      for (const f of waiting) sound(f);
      waiting = null; live = true;
      if (ended) send({ realtimeInput: { activityEnd: {} } });
    });
    return {
      service: 'gemini-live',
      push(samples) { if (done || ended) return; if (live) sound(samples); else if (waiting.length < 600) waiting.push(samples); },
      async end(waitMs = 2200) {
        if (!done && !ended) { ended = true; if (live) send({ realtimeInput: { activityEnd: {} } }); }
        if (!done) { const t = setTimeout(() => { me.fail('timeout'); if (!current) drop(); }, waitMs); await end; clearTimeout(t); }
        return done;
      },
      // (the line is closed with it: words of the dropped sentence must not land in the next one)
      cancel() { if (done) return; done = { ok: false, error: 'cancelled' }; clearTimeout(grace); if (current === me) { current = null; drop(); } finish(done); },
    };
  }

  return {
    name: 'gemini', live: true, session, open,
    get ready() { return up; },
    get usable() { return usable(); },
    /** Why it is off for this key ('' = it is not). */
    get problem() { return dead; },
    stop() { stopped = true; shut(); },
  };
}
