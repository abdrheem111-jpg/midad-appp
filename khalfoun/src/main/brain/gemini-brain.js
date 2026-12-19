// Khalfoun 5.6 «Gemini بدل Claude»: Google's Gemini with his own free key (the same key the voice and
// the hearing already use), as a full mind: ALL of Khalfoun's hands (82 tools through the hands MCP
// server on this PC, the same checks as Claude), the full persona, the screen picture with the
// sentence, and the words said as they come (streamed). When Claude's plan is used up or signed out,
// the router moves to Gemini by itself; «خلك على جيميناي» puts it first.
//
// Gemini's terms do not allow it in a service pupils use themselves, so it never answers in kids
// mode (the router skips it and goes to the next mind). On the free plan Google may use what is
// sent to improve its products: the settings say so beside the key.

import { OpenAiBrain } from './openai-brain.js';

export const GEMINI = Object.freeze({
  label: 'Gemini (مجاني)',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  models: Object.freeze([
    // Gemini 3 models cannot switch thinking off: «low» keeps a command quick and a lesson clear.
    // Google keeps renaming its models: the «latest» names follow the newest Flash (the voice uses them too).
    { id: 'gemini-flash-latest', label: 'Gemini Flash ★ (أحدث نسخة، ذكي وسريع)', extraBody: { reasoning_effort: 'low' } },
    { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite (الأسرع)', extraBody: { reasoning_effort: 'minimal' }, minimal: true },
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (ثابت)', extraBody: { reasoning_effort: 'low' } },
  ]),
});

/** The fixed name tried when a «latest» name is refused. */
export const GEMINI_FIXED = 'gemini-3.8-flash';
const unknown = new Set(); // names Google answered «not found» for, this run
// 5.8: models that refused the thinking level sent (Google's page for Gemini 3.8 Flash: «minimal» is
// not supported and returns an error): asked from then on with the model's own default
const plainThinking = new Set();

/**
 * 5.8: what is sent about thinking: the model's own level; a plain command (the router's tool hint)
 * thinks the least the model allows («minimal» only where the model takes it); nothing at all once
 * Google refused a level for this model.
 */
export function thinkingFor(model, { toolHint = false } = {}) {
  if (!model || plainThinking.has(model.id)) return {};
  return { ...(model.extraBody || {}), ...(toolHint && model.minimal ? { reasoning_effort: 'minimal' } : {}) };
}

/** The model he picked (settings.keyModels.gemini), or the first one (a name Google refused: the fixed one). */
export function geminiModel(settings = {}) {
  const want = settings?.keyModels?.gemini;
  const m = GEMINI.models.find((x) => x.id === want) || GEMINI.models[0];
  return unknown.has(m.id) ? GEMINI.models.find((x) => x.id === GEMINI_FIXED) : m;
}

/** What Gemini's server says, as the router's words (its quota message names «quota» or RESOURCE_EXHAUSTED). */
export function geminiError(status, body = '') {
  const t = String(body || '');
  if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(t)) return 'auth';
  if (status === 403 && /PERMISSION_DENIED|API key/i.test(t)) return 'auth';
  if (status === 429) return /per.?day|PerDay|daily/i.test(t) ? 'limit' : 'busy'; // a per-minute allowance: a short rest
  if (status === 404) return 'no_model'; // a model name Google no longer knows: the fixed one is tried
  // 5.8: a thinking level this model does not take (nothing was done yet): asked again without it
  if (status === 400 && /thinking|reasoning/i.test(t) && /level|effort|budget|not supported|unsupported|invalid/i.test(t)) return 'effort';
  return null;
}

/**
 * @param {{hands: {start: () => Promise<{url: string, key: string}>}, getSettings: () => object,
 *   getKey: () => string, persona: (mind: string) => string, log?: Function, emit?: Function,
 *   fetchFn?: typeof fetch, baseUrl?: string, firstWordMs?: number, turnTimeoutMs?: number}} deps
 */
export function createGeminiBrain(deps) {
  const settings = () => deps.getSettings() || {};
  const base = () => (deps.baseUrl || GEMINI.baseUrl).replace(/\/$/, '');
  let model = geminiModel(settings());
  const brain = new OpenAiBrain({
    baseUrl: base,
    apiKey: () => deps.getKey() || '',
    model: () => model.id,
    hands: deps.hands,
    toolNames: null, // every hand, like Claude
    schemas: 'gemini',
    descMax: 480,
    persona: () => deps.persona('gemini'),
    fetchFn: deps.fetchFn,
    log: deps.log,
    onEvent: deps.emit,
    firstWordMs: deps.firstWordMs ?? 25000,
    turnTimeoutMs: deps.turnTimeoutMs ?? 180000,
    maxSteps: 12,
    temperature: 0.4,
    maxTokens: 1500,
    stream: true,
    vision: true,
    httpError: geminiError,
  });
  const allowedNow = () => Boolean(deps.getKey()) && !settings().kidsMode;
  let warmedAt = -Infinity;
  const now = deps.now || Date.now;
  return {
    id: 'gemini',
    kind: 'cloud',
    ready: () => allowedNow(),
    ask: async (turn, opts) => {
      if (!allowedNow()) return { ok: false, error: settings().kidsMode ? 'not_ready' : 'auth' };
      model = geminiModel(settings());
      // a plain command («افتح…», «اقرا الشاشة»: the router's tool hint) needs the least thinking: quicker
      brain.o.extraBody = thinkingFor(model, { toolHint: opts?.toolHint });
      let res = await brain.ask(turn, opts);
      // 5.8: Google refused the thinking level (Gemini 3.8 Flash takes no «minimal»): once more with the model's own
      if (!res.ok && res.error === 'effort' && !res.acted && !plainThinking.has(model.id)) {
        deps.log?.('gemini refused the thinking level, using the default', model.id);
        plainThinking.add(model.id);
        brain.o.extraBody = {};
        res = await brain.ask(turn, opts);
      }
      // a «latest» name Google does not know (yet): once more with the fixed name (nothing was done yet)
      if (!res.ok && res.error === 'no_model' && !res.acted && model.id !== GEMINI_FIXED) {
        deps.log?.('gemini model not found, using', GEMINI_FIXED, model.id);
        unknown.add(model.id);
        model = geminiModel(settings());
        return brain.ask(turn, opts);
      }
      return res.error === 'no_model' || res.error === 'effort' ? { ...res, error: 'failed' } : res;
    },
    /**
     * Gets the first sentence's road ready (5.6 speed): the hands list read once and the secure line
     * to Google opened (a list of models: no words sent, costs nothing), so the first answer does not
     * pay for either.
     */
    warmLink: async () => {
      if (!allowedNow() || now() - warmedAt < 20000) return false;
      warmedAt = now();
      try {
        await brain.connect();
        await (deps.fetchFn || fetch)(`${base()}/models`, { headers: { authorization: `Bearer ${deps.getKey()}` }, signal: AbortSignal.timeout(8000) }).then((r) => r.body?.cancel?.()).catch(() => {});
        return true;
      } catch { return false; }
    },
    /**
     * One short request with no tools (a lesson's summary, the notebook): what Claude's oneShot did.
     * @returns {Promise<string|null>}
     */
    oneShot: async (system, prompt, { timeoutMs = 60000, maxTokens = 900 } = {}) => {
      if (!allowedNow()) return null;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const m = geminiModel(settings());
        const post = () => (deps.fetchFn || fetch)(`${base()}/chat/completions`, {
          method: 'POST', signal: ctrl.signal,
          headers: { 'content-type': 'application/json', authorization: `Bearer ${deps.getKey()}` },
          body: JSON.stringify({ model: m.id, max_tokens: maxTokens, temperature: 0.3, ...thinkingFor(m),
            messages: [{ role: 'system', content: String(system || '') }, { role: 'user', content: String(prompt || '') }] }),
        });
        let res = await post();
        if (res.status === 400 && !plainThinking.has(m.id) && geminiError(400, await res.clone().text().catch(() => '')) === 'effort') {
          plainThinking.add(m.id); // 5.8: the same refusal as above: once more with the model's own level
          res = await post();
        }
        if (!res.ok) { deps.log?.('gemini one-shot http', res.status); return null; }
        const data = await res.json();
        return String(data?.choices?.[0]?.message?.content || '').trim() || null;
      } catch (err) { deps.log?.('gemini one-shot failed', String(err?.message || err).slice(0, 120)); return null; } finally { clearTimeout(timer); }
    },
    stop: () => brain.stop(),
    reset: () => brain.reset(),
    close: () => brain.close(),
    status: () => ({ id: 'gemini', label: GEMINI.label, key: Boolean(deps.getKey()), model: geminiModel(settings()).id, free: true }),
  };
}

/**
 * «جرّب»: asks Gemini for its list of models with his key (no words sent, costs nothing).
 * @returns {Promise<{ok: boolean, ms?: number, error?: string}>}
 */
export async function checkGeminiKey(key, { fetchFn = fetch, baseUrl, timeoutMs = 10000, now = Date.now } = {}) {
  if (!key) return { ok: false, error: 'bad_key' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = now();
  try {
    const res = await fetchFn(`${(baseUrl || GEMINI.baseUrl).replace(/\/$/, '')}/models`, { headers: { authorization: `Bearer ${key}` }, signal: ctrl.signal });
    if (res.ok) return { ok: true, ms: now() - t0 };
    if (res.status === 400 || res.status === 401 || res.status === 403) return { ok: false, error: 'bad_key' };
    if (res.status === 429) return { ok: false, error: 'quota' };
    return { ok: false, error: `http_${res.status}` };
  } catch { return { ok: false, error: ctrl.signal.aborted ? 'timeout' : 'offline' }; } finally { clearTimeout(timer); }
}
