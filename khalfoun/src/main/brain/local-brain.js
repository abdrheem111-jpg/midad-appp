// Khalfoun 4.3: the mind on this PC as a brain for the router. It answers without internet (the
// router puts it first when the internet is gone) and when the cloud minds cannot. The server
// starts with the first sentence that needs it (or when the teacher picks it), stays warm while
// used, and stops after half an hour unused so the PC gets its memory back.

import { join } from 'node:path';
import { OpenAiBrain } from './openai-brain.js';
import { shortPersona } from '../../core/short-persona.js';
import {
  LOCAL_RUNTIME, LOCAL_MODELS, DEFAULT_LOCAL_MODEL, LocalServer, installLocal, localInstalled, modelPath,
  removeLocal, runtimeDir,
} from './local-setup.js';

/**
 * @param {{userData: string, hands: {start: () => Promise<{url: string, key: string}>}, getSettings: () => object,
 *   log?: Function, emit?: (e: object) => void, platform?: string, fetchFn?: typeof fetch, spawnFn?: Function,
 *   exePath?: string, runtime?: object, firstWordMs?: number, turnTimeoutMs?: number, startMs?: number}} deps
 */
export function createLocalBrain(deps) {
  const platform = deps.platform || process.platform;
  const log = deps.log || (() => {});
  const runtime = deps.runtime || LOCAL_RUNTIME[platform];
  const modelId = () => (LOCAL_MODELS[deps.getSettings().localModel] ? deps.getSettings().localModel : DEFAULT_LOCAL_MODEL);
  const server = new LocalServer({
    exe: () => deps.exePath || join(runtimeDir(deps.userData), runtime?.exe || 'llama-server.exe'),
    model: () => modelPath(deps.userData, modelId()),
    draft: () => (LOCAL_MODELS[modelId()].draft ? join(modelPath(deps.userData, modelId()), '..', LOCAL_MODELS[modelId()].draft.file) : null),
    ctx: LOCAL_MODELS[DEFAULT_LOCAL_MODEL].ctx, spawnFn: deps.spawnFn, fetchFn: deps.fetchFn, log, startMs: deps.startMs,
  });
  let conn = null;
  let installing = null;
  const brain = new OpenAiBrain({
    baseUrl: () => conn?.url || 'http://127.0.0.1:9',
    apiKey: () => conn?.key || '',
    model: () => modelId(),
    hands: deps.hands,
    persona: () => {
      const s = deps.getSettings();
      return shortPersona({ kidsMode: !!s.kidsMode, digits: s.digits, teacherTitle: s.teacherTitle, classGender: s.classGender, mind: 'local' });
    },
    fetchFn: deps.fetchFn, log, onEvent: deps.emit,
    // the processor reads the persona and the hands once, then they stay in its memory
    firstWordMs: deps.firstWordMs ?? 90000, turnTimeoutMs: deps.turnTimeoutMs ?? 240000,
    temperature: 0.3, maxTokens: 400, forceToolOnCommand: true,
    stream: true, // 5.6: on a laptop's processor the words come slowly: the first sentence is said at once
  });
  const have = () => localInstalled(deps.userData, { platform, model: modelId(), runtime });

  const adapter = {
    id: 'local',
    kind: 'local',
    ready: async () => !installing && (await have()).ready,
    ask: async (turn, opts) => {
      try { conn = await server.start(); } catch (err) {
        log('local mind did not start', String(err?.message || err).slice(0, 300));
        return { ok: false, error: 'failed_start' };
      }
      server.touch();
      const res = await brain.ask(turn, opts);
      // the server stopped under it (closed, out of memory): the next sentence starts it again
      if (!res.ok && res.error === 'not_ready') { server.stop(); conn = null; }
      return res;
    },
    /**
     * 5.4 «يعرف الكتاب»: one plain answer from the model on this PC (no tools, no persona), used to
     * write the cards of a book's lessons. Null when the model is not installed or did not answer.
     * @param {{system: string, user: string, maxTokens?: number, timeoutMs?: number}} req
     */
    complete: async (req) => {
      if (!(await have()).ready) return null;
      try { conn = await server.start(); } catch (err) { log('local mind did not start', String(err?.message || err).slice(0, 300)); return null; }
      server.touch();
      const f = deps.fetchFn || fetch;
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), req.timeoutMs || 180000);
      try {
        const res = await f(`${conn.url}/v1/chat/completions`, {
          method: 'POST', signal: ac.signal,
          headers: { 'content-type': 'application/json', authorization: `Bearer ${conn.key}` },
          body: JSON.stringify({ model: modelId(), temperature: 0.2, max_tokens: req.maxTokens || 700, messages: [{ role: 'system', content: String(req.system || '') }, { role: 'user', content: String(req.user || '') }] }),
        });
        if (!res.ok) { log('local mind: completion failed', res.status); return null; }
        const j = await res.json();
        server.touch();
        return typeof j?.choices?.[0]?.message?.content === 'string' ? j.choices[0].message.content : null;
      } catch (err) { log('local mind: completion failed', String(err?.message || err).slice(0, 200)); return null; } finally { clearTimeout(timer); }
    },
    /** Loads the model ahead (when he picks this mind), so the first sentence is not the slow one. */
    warm: async () => { if ((await have()).ready) { try { conn = await server.start(); return { ok: true }; } catch (err) { return { ok: false, error: String(err?.message || err).slice(0, 200) }; } } return { ok: false, error: 'not_installed' }; },
    stop: () => brain.stop(),
    reset: () => brain.reset(),
    close: () => { brain.close(); server.stop(); conn = null; },
    async status() {
      const h = await have();
      const m = LOCAL_MODELS[modelId()];
      return { supported: h.supported, program: h.program, hasModel: h.model, ready: h.ready, installing: Boolean(installing), running: server.running, model: modelId(), label: m.label, size: m.size + (m.draft?.size || 0) + (runtime?.size || 0) };
    },
    install(onProgress) {
      if (installing) return installing;
      installing = installLocal({ userData: deps.userData, platform, model: modelId(), fetchFn: deps.fetchFn, onProgress, runtime: deps.runtime })
        .then((r) => ({ ok: true, ...r }))
        .catch((err) => { log('local mind install failed', String(err?.message || err)); return { ok: false, error: String(err?.message || err) }; })
        .finally(() => { installing = null; });
      return installing;
    },
    async remove() {
      adapter.close();
      await removeLocal(deps.userData);
      return { ok: true };
    },
  };
  return adapter;
}
