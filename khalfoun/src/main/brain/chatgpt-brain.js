// Khalfoun 4.2 «ChatGPT باشتراكك»: ChatGPT as one of Khalfoun's minds, on the teacher's own ChatGPT
// plan. It runs OpenAI's open-source Codex program (installed once with a button, codex-setup.js),
// signed in with ChatGPT's own sign-in page in the browser: Khalfoun never sees or keeps the sign-in.
//
// Codex is set up so that it can do nothing on the PC by itself: no shell, no file edits (read-only
// sandbox), no web, no apps or plugins, no approvals to ask. Its only hands are Khalfoun's own tools,
// through the hands server on 127.0.0.1 (hands-server.js), which run Khalfoun's usual checks.
//
// Each sentence is one `codex exec --experimental-json` run that resumes the same conversation, so
// ChatGPT remembers the lesson like Claude does. The program is passed in (`spawnFn`) so tests run
// with a fake one.

import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { codexExePath, codexHome, codexInstalled, installCodex, CODEX_PROGRAM } from './codex-setup.js';

/**
 * Everything in Codex that could act on the PC, the web or other apps: off. With the code-mode host
 * off (and not installed), Codex's JavaScript tool fails closed; Khalfoun's tools are offered to the
 * model directly (features.code_mode.direct_only_tool_namespaces).
 */
export const CODEX_FEATURES_OFF = Object.freeze([
  'shell_tool', 'unified_exec', 'unified_exec_tty', 'shell_snapshot', 'computer_use', 'browser_use', 'browser_use_external',
  'browser_use_full_cdp_access', 'in_app_browser', 'image_generation', 'apps', 'plugins', 'remote_plugin', 'plugin_sharing',
  'view_image', 'hooks', 'goals', 'tool_suggest', 'memories', 'code_mode_host', 'sleep_tool',
  'skill_mcp_dependency_install', 'workspace_dependencies', 'daemon_auto_start', 'daemon_updates', 'in_app_updates',
  'in_app_local_automation', 'unbounded_connection_retries', 'pets', 'pets_creation', 'worktrees',
]);

/** The ChatGPT speeds he can pick (Codex's reasoning effort): faster answers think less. */
export const CHATGPT_EFFORT = Object.freeze({ fast: 'low', smart: 'medium', best: 'high' });

/** A TOML basic string (JSON's escapes are TOML's; DEL and lone surrogates are not allowed there). */
export function tomlString(s) {
  const clean = String(s ?? '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
  return JSON.stringify(clean).replace(/\u007f/g, '\\u007F');
}

function tomlValue(v) {
  if (typeof v === 'string') return tomlString(v);
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v)) return `[${v.map(tomlValue).join(', ')}]`;
  throw new Error('bad_toml_value');
}

const BARE = /^[A-Za-z0-9_-]+$/;
const key = (k) => (BARE.test(k) ? k : tomlString(k));

/** Plain object → TOML (tables for nested objects). */
export function toToml(obj, path = []) {
  const lines = [];
  const tables = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'object' && !Array.isArray(v)) tables.push([k, v]);
    else lines.push(`${key(k)} = ${tomlValue(v)}`);
  }
  const parts = [];
  if (lines.length) parts.push(path.length ? `[${path.map(key).join('.')}]\n${lines.join('\n')}` : lines.join('\n'));
  for (const [k, v] of tables) {
    const body = toToml(v, [...path, k]);
    if (body) parts.push(body);
  }
  return parts.join('\n\n');
}

/**
 * Codex's config.toml in Khalfoun's own Codex home.
 * @param {{handsUrl: string, persona: string, effort?: string, model?: string|null, extra?: object, featuresOff?: string[]}} o
 */
export function codexConfig(o) {
  const features = Object.fromEntries((o.featuresOff || CODEX_FEATURES_OFF).map((f) => [f, false]));
  const cfg = {
    forced_login_method: 'chatgpt', // his ChatGPT plan, never an API key found on the machine
    approval_policy: 'never',
    sandbox_mode: 'read-only',
    web_search: 'disabled',
    model_reasoning_effort: o.effort || 'low',
    ...(o.model ? { model: o.model } : {}),
    // Khalfoun's persona replaces Codex's own coding-agent instructions (shorter prompt, quicker answers)
    ...(o.instructionsFile ? { model_instructions_file: o.instructionsFile } : { developer_instructions: String(o.persona || '') }),
    check_for_update_on_startup: false, // the version is pinned and checked by Khalfoun
    analytics: { enabled: false },
    feedback: { enabled: false },
    history: { persistence: 'none' },
    skills: { bundled: { enabled: false }, include_instructions: false },
    ...(o.fast ? { service_tier: 'fast' } : {}),
    ...(o.extra || {}),
    features: { ...features, code_mode: { direct_only_tool_namespaces: ['mcp__khalfoun'] } },
    agents: { enabled: false }, // no helper agents of its own
    mcp_servers: {
      khalfoun: {
        url: o.handsUrl,
        bearer_token_env_var: 'KHALFOUN_HANDS_KEY',
        required: true,
        // Codex's own approval step would block every tool (approval_policy "never"); Khalfoun's
        // tools check themselves (permissions, then the action check), as with Claude
        default_tools_approval_mode: 'approve',
      },
    },
  };
  return `# Written by Khalfoun. Changes here are replaced.\n${toToml(cfg)}\n`;
}

/** The environment Codex runs with: its own home, the hands' key, and no API keys from the machine. */
export function codexEnv(base = process.env, { home, handsKey } = {}) {
  const env = { ...base };
  for (const k of Object.keys(env)) if (/^(OPENAI_|CODEX_)/i.test(k)) delete env[k];
  env.CODEX_HOME = home;
  if (handsKey) env.KHALFOUN_HANDS_KEY = handsKey;
  return env;
}

/** The command line for one sentence (the sentence itself goes in on stdin). */
export function codexArgs({ threadId = null, images = [], model = null, cwd = null } = {}) {
  const args = ['exec', '--experimental-json', '--skip-git-repo-check', '--sandbox', 'read-only'];
  if (model) args.push('--model', model);
  if (cwd) args.push('--cd', cwd);
  if (threadId) args.push('resume', threadId);
  for (const img of images) args.push('--image', img);
  return args;
}

/** Errors as the router should see them (auth / limit / offline move on to the next mind). */
export function codexError(text = '') {
  const t = String(text);
  if (/not logged in|log ?in|sign ?in|unauthori[sz]ed|\b401\b|refresh token|token (?:expired|revoked)|authenticat/i.test(t)) return 'auth';
  if (/usage limit|rate.?limit|\b429\b|quota|too many requests|limit reached|upgrade to|plan does not/i.test(t)) return 'limit';
  if (/overloaded|\b50[23]\b|unavailable|server error/i.test(t)) return 'busy';
  if (/ENOENT|EACCES|spawn|not recognized|cannot find/i.test(t)) return 'no_program';
  if (/network|ECONN|ETIMEDOUT|ENOTFOUND|getaddrinfo|dns|error sending request|stream disconnected|connection (?:reset|refused|closed)/i.test(t)) return 'offline';
  return 'failed';
}

/** Reads `codex login status`. */
export function parseCodexLogin(out, ok) {
  const t = String(out || '');
  if (!ok || /not logged in/i.test(t)) return { loggedIn: false, method: null };
  return { loggedIn: /logged in/i.test(t), method: /chatgpt/i.test(t) ? 'chatgpt' : /api key/i.test(t) ? 'apikey' : null };
}

/** The tool name as Khalfoun knows it (Codex reports the server and the tool apart). */
export function toolName(item) {
  return String(item?.tool || item?.name || '').replace(/^mcp__khalfoun__/, '');
}

export class ChatGptBrain {
  /**
   * @param {{exePath: string, home: string, cwd: string, env: () => object, spawnFn?: typeof spawn,
   *   model?: () => string|null, log?: (...a: any[]) => void, onEvent?: (e: object) => void,
   *   firstWordMs?: number, turnTimeoutMs?: number, idleResetMs?: number, now?: () => number}} o
   */
  constructor(o) {
    this.o = o;
    this.spawnFn = o.spawnFn || spawn;
    this.log = o.log || (() => {});
    this.emit = (e) => { try { o.onEvent?.(e); } catch { /* the UI is gone */ } };
    this.now = o.now || Date.now;
    this.threadId = null;
    this.current = null;
    this.queue = Promise.resolve();
    this.stops = 0; // «وقف»s so far (a waiting sentence remembers the count it was asked under)
    this.lastUse = 0;
    this.nextImage = 1;
  }

  get busy() { return Boolean(this.current); }

  /**
   * One sentence. Sentences wait for each other (one conversation).
   * @param {string} text
   * @param {{image?: {data: string, mime: string}}} [opts]
   * @returns {Promise<{ok: boolean, text?: string, error?: string, acted?: boolean}>}
   */
  ask(text, opts = {}) {
    // 5.3: a sentence still waiting behind another when «وقف» came is never asked (nor acted on) afterwards
    const gen = this.stops;
    const run = this.queue.then(() => (gen !== this.stops ? { ok: false, error: 'stopped', acted: false } : this.run(text, opts)));
    this.queue = run.catch(() => {});
    return run;
  }

  async run(text, opts) {
    const idle = this.o.idleResetMs ?? 45 * 60000;
    if (this.lastUse && this.now() - this.lastUse > idle) this.threadId = null;
    this.lastUse = this.now();
    const images = [];
    if (opts.image?.data) {
      const ext = /png/.test(opts.image.mime) ? 'png' : 'jpg';
      const file = join(this.o.cwd, `screen-${process.pid}-${this.nextImage++}.${ext}`);
      try { await mkdir(this.o.cwd, { recursive: true }); await writeFile(file, Buffer.from(opts.image.data, 'base64')); images.push(file); } catch (err) { this.log('chatgpt image not written', String(err?.message || err).slice(0, 120)); }
    }
    try { return await this.turn(String(text), images, opts?.tag); } finally { for (const f of images) rm(f, { force: true }).catch(() => {}); }
  }

  turn(text, images, tag = null) {
    return new Promise((resolve) => {
      let child;
      const args = codexArgs({ threadId: this.threadId, images, model: this.o.model?.() || null, cwd: this.o.cwd });
      try {
        child = this.spawnFn(this.o.exePath, args, { windowsHide: true, env: this.o.env(), cwd: this.o.cwd });
      } catch (err) { resolve({ ok: false, error: codexError(err?.message || err) === 'failed' ? 'failed_start' : codexError(err?.message || err) }); return; }
      const t = { child, heard: false, acted: false, texts: [], failure: null, stderr: '', done: false };
      this.current = t;
      // 5.3: the words and steps carry the page's turn id (like Claude's); lines Codex still prints after
      // the turn ended («وقف», a timeout) are never said
      const emit = (e) => { if (!t.done) this.emit(Number.isInteger(tag) ? { ...e, turn: tag } : e); };
      const finish = (res) => {
        if (t.done) return;
        t.done = true;
        clearTimeout(t.quiet); clearTimeout(t.timer);
        if (this.current === t) this.current = null;
        try { child.kill(); } catch { /* gone */ }
        resolve({ ...res, acted: t.acted });
      };
      t.stop = (reason) => {
        // no first word yet: another mind may take the sentence (nothing was done on the screen)
        if (reason === 'timeout') finish({ ok: false, error: t.heard ? 'timeout' : 'no_answer' });
        else finish({ ok: false, error: 'stopped' });
      };
      t.quiet = setTimeout(() => t.stop('timeout'), this.o.firstWordMs ?? 30000);
      t.timer = setTimeout(() => t.stop('timeout'), this.o.turnTimeoutMs ?? 180000);
      let buf = '';
      const onLine = (line) => {
        let ev;
        try { ev = JSON.parse(line); } catch { return; }
        if (ev.type === 'thread.started' && ev.thread_id) this.threadId = String(ev.thread_id);
        const item = ev.item;
        if (/^item\./.test(ev.type || '') && item && item.type !== 'error' && !t.heard) { t.heard = true; clearTimeout(t.quiet); }
        if (ev.type === 'item.started' && item?.type === 'mcp_tool_call') {
          t.acted = true;
          emit({ type: 'tool', name: toolName(item), input: item.arguments });
        }
        if (ev.type === 'item.completed' && item?.type === 'agent_message' && item.text) {
          t.texts.push(String(item.text));
          emit({ type: 'text', text: String(item.text) });
        }
        if (ev.type === 'item.completed' && item?.type === 'error') this.log('chatgpt note', String(item.message || '').slice(0, 200));
        if (ev.type === 'turn.failed') t.failure = String(ev.error?.message || 'failed');
        if (ev.type === 'error') t.failure = String(ev.message || 'failed');
        if (ev.type === 'turn.completed') {
          finish({ ok: true, text: t.texts.join('\n').trim(), usage: ev.usage || null });
        }
      };
      child.stdout?.on('data', (d) => {
        buf += String(d);
        let i;
        while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) onLine(line); }
      });
      child.stderr?.on('data', (d) => { if (t.stderr.length < 8000) t.stderr += String(d); });
      child.on('error', (err) => {
        const e = codexError(err?.message || err);
        finish({ ok: false, error: e === 'failed' ? 'failed_start' : e });
      });
      child.on('exit', (code) => {
        if (buf.trim()) onLine(buf.trim());
        if (t.done) return;
        const why = `${t.failure || ''} ${t.stderr}`;
        if (t.failure || code !== 0) {
          this.log('chatgpt failed', `exit ${code}`, why.replace(/\s+/g, ' ').slice(0, 300));
          // a conversation Codex cannot resume any more: the next sentence starts a new one
          if (/no (?:rollout|session|thread) found|could not find .*(?:session|thread)/i.test(why)) this.threadId = null;
          finish({ ok: false, error: codexError(why) });
        } else finish({ ok: Boolean(t.texts.length), text: t.texts.join('\n').trim(), error: t.texts.length ? undefined : 'failed' });
      });
      child.stdin?.on?.('error', () => {});
      try { child.stdin?.end(text); } catch { /* the exit handler answers */ }
    });
  }

  /** «وقف». */
  stop() { this.stops += 1; this.current?.stop('stopped'); }

  /** «انسى»: a new conversation. */
  reset() { this.threadId = null; }

  close() { this.stop(); this.threadId = null; }
}

/**
 * ChatGPT as a brain for the router, with its setup (install, sign in, sign out, status).
 * @param {{userData: string, hands: {start: () => Promise<{url: string, key: string}>}, persona: () => string,
 *   getSettings: () => object, log?: Function, emit?: (e: object) => void, spawnFn?: typeof spawn,
 *   exePath?: string|null, fetchFn?: typeof fetch, platform?: string, env?: object}} deps
 */
export function createChatGptBrain(deps) {
  const platform = deps.platform || process.platform;
  const spawnFn = deps.spawnFn || spawn;
  const log = deps.log || (() => {});
  const home = codexHome(deps.userData);
  const cwd = join(deps.userData, 'codex-work');
  const exe = () => (deps.exePath !== undefined ? deps.exePath : codexExePath(deps.userData, platform));
  const installed = async () => (deps.exePath !== undefined ? Boolean(deps.exePath) : codexInstalled(deps.userData, platform));
  let auth = { loggedIn: false, method: null, checked: 0 };
  let login = null;
  let brain = null;
  let hands = null; // {url, key} once the hands server runs
  let written = ''; // the config.toml last written

  const env = () => codexEnv(deps.env || process.env, { home, handsKey: hands?.key });

  function run(args, timeoutMs = 20000) {
    const file = exe();
    if (!file) return Promise.resolve({ ok: false, out: '', error: 'unsupported' });
    return new Promise((resolve) => {
      let out = '';
      let child;
      try { child = spawnFn(file, args, { windowsHide: true, env: env() }); } catch (err) { resolve({ ok: false, out: '', error: String(err?.message || err) }); return; }
      const timer = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve({ ok: false, out, error: 'timeout' }); }, timeoutMs);
      child.stdout?.on('data', (d) => { out += d; });
      child.stderr?.on('data', (d) => { out += d; });
      child.on('error', (err) => { clearTimeout(timer); resolve({ ok: false, out, error: String(err?.message || err) }); });
      child.on('exit', (code) => { clearTimeout(timer); resolve({ ok: code === 0, out, error: code === 0 ? null : `exit_${code}` }); });
    });
  }

  async function checkAuth() {
    if (!(await installed())) { auth = { loggedIn: false, method: null, checked: Date.now() }; return auth; }
    await mkdir(home, { recursive: true }).catch(() => {});
    const r = await run(['login', 'status'], 15000);
    auth = { ...parseCodexLogin(r.out, r.ok), checked: Date.now() };
    log('chatgpt auth', auth.loggedIn ? `in (${auth.method || '?'})` : 'out');
    return auth;
  }

  /** Writes Codex's settings (the persona changes with his settings, so before each new conversation). */
  async function configure() {
    if (!hands) hands = await deps.hands.start();
    const s = deps.getSettings();
    const persona = String(deps.persona('chatgpt') || ''); // 5.3: the shared rules + ChatGPT's own adapter
    const instructionsFile = join(home, 'khalfoun-persona.md');
    const toml = codexConfig({ handsUrl: hands.url, persona, instructionsFile, effort: CHATGPT_EFFORT[s.chatgptSpeed] || CHATGPT_EFFORT.fast,
      fast: s.chatgptSpeed === 'fast' && s.chatgptPriority === true, model: s.chatgptModel || null, extra: deps.configExtra, featuresOff: deps.featuresOff });
    if (toml + persona !== written) {
      await mkdir(home, { recursive: true });
      await mkdir(cwd, { recursive: true });
      await writeFile(instructionsFile, persona, 'utf8');
      await writeFile(join(home, 'config.toml'), toml, 'utf8');
      written = toml + persona;
    }
  }

  function getBrain() {
    if (!brain) {
      brain = new ChatGptBrain({ exePath: exe(), home, cwd, env, spawnFn, log, onEvent: deps.emit, firstWordMs: deps.firstWordMs, turnTimeoutMs: deps.turnTimeoutMs });
    }
    return brain;
  }

  const adapter = {
    id: 'chatgpt',
    kind: 'cloud',
    /** Installed and signed in (checked again at most once a minute). */
    ready: async () => {
      if (login) return false;
      if (!(await installed())) return false;
      if (Date.now() - auth.checked > 60000) await checkAuth();
      return auth.loggedIn;
    },
    ask: async (turn, opts) => {
      try { await configure(); } catch (err) { log('chatgpt setup failed', String(err?.message || err).slice(0, 160)); return { ok: false, error: 'failed_start' }; }
      const res = await getBrain().ask(turn, opts);
      if (!res.ok && res.error === 'auth') auth = { ...auth, loggedIn: false, checked: Date.now() };
      return res;
    },
    stop: () => brain?.stop(),
    reset: () => brain?.reset(),
    close: () => { brain?.close(); brain = null; try { login?.child.kill(); } catch { /* gone */ } },

    async status() {
      const has = await installed();
      if (has && Date.now() - auth.checked > 60000 && !login) await checkAuth();
      return { supported: Boolean(CODEX_PROGRAM[platform]) || deps.exePath !== undefined, installed: has, loggedIn: has && auth.loggedIn,
        method: auth.method, signingIn: Boolean(login), busy: Boolean(brain?.busy), speed: deps.getSettings().chatgptSpeed || 'fast' };
    },

    async install(onProgress) {
      try {
        await installCodex({ userData: deps.userData, platform, fetchFn: deps.fetchFn, onProgress });
        return { ok: true };
      } catch (err) {
        log('chatgpt install failed', String(err?.message || err));
        return { ok: false, error: String(err?.message || err) };
      }
    },

    /** ChatGPT's own sign-in page opens in the browser; Codex keeps the sign-in in Khalfoun's Codex home. */
    signIn() {
      if (login) return Promise.resolve({ ok: false, error: 'busy' });
      const file = exe();
      if (!file) return Promise.resolve({ ok: false, error: 'not_installed' });
      return new Promise((resolve) => {
        mkdir(home, { recursive: true }).catch(() => {}).then(() => {
          let child;
          try { child = spawnFn(file, ['login'], { windowsHide: true, env: env() }); } catch (err) { resolve({ ok: false, error: String(err?.message || err) }); return; }
          login = { child, output: '' };
          const onData = (d) => {
            login.output += String(d);
            const url = /https:\/\/auth\.openai\.com\/oauth\/authorize\S*/.exec(login.output)?.[0];
            if (url && !login.url) { login.url = url; deps.emit?.({ type: 'login', brain: 'chatgpt', step: 'browser', url }); }
          };
          child.stdout?.on('data', onData);
          child.stderr?.on('data', onData);
          const timer = setTimeout(() => { try { child.kill(); } catch { /* gone */ } }, 10 * 60000);
          const end = async (error) => {
            clearTimeout(timer);
            login = null;
            const a = await checkAuth();
            deps.emit?.({ type: 'login', brain: 'chatgpt', step: a.loggedIn ? 'done' : 'failed' });
            brain?.reset();
            resolve(a.loggedIn ? { ok: true, auth: a } : { ok: false, error: error || 'not_signed_in' });
          };
          child.on('error', (err) => end(String(err?.message || err)));
          child.on('exit', (code) => end(code === 0 ? null : `exit_${code}`));
        });
      });
    },

    async signOut() {
      brain?.close();
      brain = null;
      const r = await run(['logout'], 15000);
      await checkAuth();
      return { ok: r.ok };
    },
    checkAuth,
  };
  return adapter;
}
