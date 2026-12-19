// Khalfoun 4.4: minds reached with a key the teacher types in the settings, all speaking the same
// «chat completions» language as the mind on the PC (OpenAiBrain), with the same 15 everyday hands
// and the short persona (Groq's free plan allows ~8,000 words-pieces a minute, so the small set
// matters).
//
// - Groq (free): a backup for the router after Claude and ChatGPT, before the PC.
// - DeepSeek and Kimi (his own paid keys, servers in China): never in the automatic order. They
//   answer only when he picks them («استخدم ديب سيك»), and never while pupils use Khalfoun (kids
//   mode), so a pupil's voice never goes to them.

import { OpenAiBrain } from './openai-brain.js';
import { shortPersona } from '../../core/short-persona.js';

export const KEY_MINDS = Object.freeze({
  groq: {
    label: 'Groq (مجاني)',
    baseUrl: 'https://api.groq.com/openai/v1',
    free: true,
    teacherOnly: false,
    models: [
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B ★ (أذكى)', extraBody: { reasoning_effort: 'low', include_reasoning: false } },
      { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B (أسرع)', extraBody: { reasoning_effort: 'low', include_reasoning: false } },
      { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B (تجريبي)', extraBody: { reasoning_effort: 'none' } },
    ],
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    free: false,
    teacherOnly: true,
    models: [
      { id: 'deepseek-flash', label: 'DeepSeek Flash ★ (أسرع وأرخص)', extraBody: { thinking: { type: 'disabled' } } },
      { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro (أذكى)', extraBody: { thinking: { type: 'disabled' } } },
    ],
  },
  kimi: {
    label: 'Kimi',
    baseUrl: 'https://api.moonshot.ai/v1',
    free: false,
    teacherOnly: true,
    models: [
      // its temperature is fixed by Moonshot: sending one is refused
      { id: 'kimi-k3.1-pro', label: 'Kimi K3.1 Pro ★', extraBody: { reasoning_effort: 'low' }, temperature: null },
      { id: 'kimi-k3.1-pro-highspeed', label: 'Kimi K3.1 Pro سريع', extraBody: { reasoning_effort: 'low' }, temperature: null },
    ],
  },
});

/** The model he picked for this mind (settings.keyModels[id]), or its first one. */
export function pickModel(id, settings = {}) {
  const m = KEY_MINDS[id];
  const want = settings?.keyModels?.[id];
  return m.models.find((x) => x.id === want) || m.models[0];
}

/**
 * @param {'groq'|'deepseek'|'kimi'} id
 * @param {{hands: {start: () => Promise<{url: string, key: string}>}, getSettings: () => object,
 *   getKey: (id: string) => string, log?: Function, emit?: Function, fetchFn?: typeof fetch, baseUrl?: string,
 *   firstWordMs?: number, turnTimeoutMs?: number}} deps
 */
export function createKeyBrain(id, deps) {
  const mind = KEY_MINDS[id];
  if (!mind) throw new Error(`unknown mind ${id}`);
  const settings = () => deps.getSettings() || {};
  let model = pickModel(id, settings());
  const brain = new OpenAiBrain({
    baseUrl: () => deps.baseUrl || mind.baseUrl,
    apiKey: () => deps.getKey(id) || '',
    model: () => model.id,
    hands: deps.hands,
    persona: () => {
      const s = settings();
      return shortPersona({ kidsMode: !!s.kidsMode, digits: s.digits, teacherTitle: s.teacherTitle, classGender: s.classGender, mind: id });
    },
    fetchFn: deps.fetchFn,
    log: deps.log,
    onEvent: deps.emit,
    firstWordMs: deps.firstWordMs ?? 30000,
    turnTimeoutMs: deps.turnTimeoutMs ?? 180000,
    temperature: 0.3,
    maxTokens: 500,
    stream: true, // 5.6: the first sentence is said while the rest is still being written
  });
  const allowedNow = () => Boolean(deps.getKey(id)) && !(mind.teacherOnly && settings().kidsMode);
  return {
    id,
    kind: 'cloud',
    // DeepSeek and Kimi are never in the automatic order: only when he picks them
    manual: mind.teacherOnly,
    ready: () => allowedNow(),
    ask: async (turn, opts) => {
      if (!allowedNow()) return { ok: false, error: mind.teacherOnly && settings().kidsMode ? 'not_for_pupils' : 'not_ready' };
      model = pickModel(id, settings());
      brain.o.extraBody = model.extraBody || {};
      brain.o.temperature = model.temperature === null ? null : 0.3;
      return brain.ask(turn, opts);
    },
    stop: () => brain.stop(),
    reset: () => brain.reset(),
    close: () => brain.close(),
    status: () => ({ id, label: mind.label, key: Boolean(deps.getKey(id)), model: pickModel(id, settings()).id, free: mind.free, teacherOnly: mind.teacherOnly }),
  };
}

/**
 * «جرّب» in the settings: asks the service for its list of models with his key. Costs nothing
 * (no words are sent), and says whether the key works.
 * @returns {Promise<{ok: boolean, ms?: number, error?: 'bad_key'|'no_credit'|'quota'|'offline'|'timeout'|string}>}
 */
export async function checkKey(id, key, { fetchFn = fetch, baseUrl, timeoutMs = 10000, now = Date.now } = {}) {
  const mind = KEY_MINDS[id];
  if (!mind || !key) return { ok: false, error: 'bad_key' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = now();
  try {
    const res = await fetchFn(`${(baseUrl || mind.baseUrl).replace(/\/$/, '')}/models`, { headers: { authorization: `Bearer ${key}` }, signal: ctrl.signal });
    if (res.ok) return { ok: true, ms: now() - t0 };
    if (res.status === 401 || res.status === 403) return { ok: false, error: 'bad_key' };
    if (res.status === 402) return { ok: false, error: 'no_credit' };
    if (res.status === 429) return { ok: false, error: 'quota' };
    return { ok: false, error: `http_${res.status}` };
  } catch (err) {
    return { ok: false, error: ctrl.signal.aborted ? 'timeout' : 'offline' };
  } finally { clearTimeout(timer); }
}
