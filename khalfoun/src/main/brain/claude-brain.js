// Khalfoun's mind when the teacher links his Claude subscription: one long-lived Claude
// session (the Claude Agent SDK running the official `claude` program) that hears every
// sentence, decides, and acts through Khalfoun's own tools. No built-in file or shell tools:
// only Khalfoun's hands (an in-process MCP server) and web search.
//
// The SDK is passed in (`sdk`) so tests run with a fake one.

import { providerEnv } from './provider.js';
const DEFAULT_MODEL = 'sonnet';
/** Tools whose input goes to the page while Claude writes it (3.17: the stage plays each beat as soon as it is complete). */
export const STREAMED_TOOLS = new Set(['stage']);

export const MODELS = { fast: 'haiku', smart: 'sonnet', best: 'opus' };

/**
 * 5.5: a message that is Claude really answering: words being written, a tool being called, the
 * finished message, or the turn's result. The stream's start and thinking are not.
 */
export function isFirstWord(msg) {
  if (!msg || msg.type === 'system') return false;
  if (msg.type === 'stream_event') {
    const ev = msg.event || {};
    if (ev.type === 'content_block_delta') return ev.delta?.type === 'text_delta' || ev.delta?.type === 'input_json_delta';
    if (ev.type === 'content_block_start') return ev.content_block?.type === 'tool_use' || ev.content_block?.type === 'server_tool_use';
    return false;
  }
  if (msg.type === 'assistant') return (msg.message?.content || []).some((b) => (b.type === 'text' && b.text) || b.type === 'tool_use' || b.type === 'server_tool_use');
  return msg.type === 'result';
}

/** Errors as the person should hear about them. */
export function brainError(text = '') {
  const t = String(text);
  if (/can't use your Claude subscription|plan has ended/i.test(t)) return 'plan';
  if (/login|log in|authenticat|oauth|credential|api key|invalid.*key|401|not logged/i.test(t)) return 'auth';
  if (/usage limit|rate.?limit|quota|limit reached|hit your .*limit|exceeded|429|credit/i.test(t)) return 'limit';
  if (/overloaded|529|503|unavailable/i.test(t)) return 'busy';
  if (/ENOENT|spawn|executable|not found.*claude/i.test(t)) return 'no_program';
  if (/network|connection error|unable to connect|ECONN|ETIMEDOUT|fetch failed|ENOTFOUND|getaddrinfo|\b407\b|proxy or gateway/i.test(t)) return 'offline';
  if (/aborted|interrupt/i.test(t)) return 'stopped';
  return 'failed';
}

/** What Claude's own program calls its trouble (`error` on its message, or on a retry) → our word. */
const TROUBLE = { authentication_failed: 'auth', oauth_org_not_allowed: 'plan', billing_error: 'limit', rate_limit: 'limit', overloaded: 'busy', server_error: 'busy' };

/**
 * The program tells its own trouble as an ordinary English message, marked only by `error` (and the
 * model «<synthetic>»). Our word for it; the English is never shown or said.
 * @param {{kind?: string, status?: number|null, text?: string}} o
 */
export function troubleWord({ kind = '', status = null, text = '' } = {}) {
  // a wall between him and Claude (a school's filter) answers 403 or 407 too: his login is fine
  if (status === 407 || (kind === 'authentication_failed' && status === 403 && !/token|oauth|log ?in|authenticate/i.test(text))) return 'offline';
  return TROUBLE[kind] || brainError(text);
}

/** An async queue the SDK reads the teacher's sentences from. */
class Inbox {
  constructor() { this.items = []; this.waiters = []; this.closed = false; }
  push(item) {
    if (this.closed) return;
    const w = this.waiters.shift();
    if (w) w({ value: item, done: false }); else this.items.push(item);
  }
  close() {
    this.closed = true;
    for (const w of this.waiters.splice(0)) w({ value: undefined, done: true });
  }
  [Symbol.asyncIterator]() {
    return {
      next: () => {
        if (this.items.length) return Promise.resolve({ value: this.items.shift(), done: false });
        if (this.closed) return Promise.resolve({ value: undefined, done: true });
        return new Promise((r) => this.waiters.push(r));
      },
      return: () => { this.close(); return Promise.resolve({ value: undefined, done: true }); },
    };
  }
}

export class ClaudeBrain {
  /**
   * @param {{sdk: {query: Function}, exePath?: string, 
   *   makeServer: () => object, toolNames: string[], persona: () => string, model?: string,
   *   effort?: string, cwd: string, log?: (...a: any[]) => void, onEvent?: (e: object) => void,
   *   env?: object, idleResetMs?: number, turnTimeoutMs?: number, firstWordMs?: number, now?: () => number}} o
   */
  constructor(o) {
    this.o = o;
    this.model = o.model || DEFAULT_MODEL;
    this.session = null; // { q, inbox, loop }
    this.sessionId = null;
    this.turns = []; // pending turns: { resolve, text, started }
    this.current = null;
    this.status = 'off';
    this.lastUse = 0;
    this.now = o.now || Date.now;
    this.log = o.log || (() => {});
    // 5.3: every event carries the page's turn id (when it gave one), so a late word of an old
    // turn is never taken for the new one's
    this.emit = (e) => {
      const tag = this.current?.tag;
      try { o.onEvent?.(tag !== undefined && tag !== null ? { ...e, turn: tag } : e); } catch { /* the UI is gone */ }
    };
    // 5.3: after «وقف» the stopped turn's last messages still come out of Claude's program (its
    // interrupted answer, a tool it had started, its result). Until that result arrives (or
    // `drainMs`), they are thrown away and the next sentence waits, so none of it is taken for
    // the next sentence's.
    this.draining = false;
    this.drainTimer = null;
    // 5.3: results still owed by stopped turns. Claude's program answers the sentences in order, so
    // everything before a stopped turn's result is that turn's, even when it comes after `drainMs`
    // (the next sentence was already sent): it is thrown away until that result (or `owedMs`).
    this.owed = 0;
    this.owedUntil = 0;
  }

  /** True while the stopped turns' last messages may still come (nothing of them is used). */
  get settling() { return this.draining || this.owes(); }

  owes() {
    if (this.owed > 0 && this.now() >= this.owedUntil) { this.log('claude: gave up waiting for the stopped turn\'s result'); this.owed = 0; }
    return this.owed > 0;
  }

  setModel(model) {
    const m = MODELS[model] || model;
    if (!m || m === this.model) return;
    this.model = m;
    // 5.5: a running session changes model in place (same conversation, no new program, no wait).
    // Only a session that can't (an old Claude program) is started again.
    const q = this.session?.q;
    if (q && typeof q.setModel === 'function') {
      Promise.resolve().then(() => q.setModel(m)).catch((err) => { this.log('claude model switch failed, restarting', String(err?.message || err).slice(0, 120)); if (this.session?.q === q) this.restart(); });
      return;
    }
    this.restart();
  }

  options() {
    // the provider layer (provider.js) decides subscription or API key; nothing else touches keys
    const env = this.o.env ? { ...this.o.env } : providerEnv('subscription').env;
    // a key reaches Claude's program only when the teacher chose «مفتاح API» (never by accident)
    if (!this.o.apiKeyChosen) { delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; delete env.CLAUDE_CODE_OAUTH_TOKEN; }
    // web search yes; fetching any page no — a page could carry instructions, and student names are in every turn
    // (5.18 bare: the quick plan's own talk has no tools at all)
    const allowed = this.o.bare ? [] : [...this.o.toolNames.map((n) => `mcp__khalfoun__${n}`), 'WebSearch'];
    return {
      model: this.model,
      ...(this.o.exePath ? { pathToClaudeCodeExecutable: this.o.exePath } : {}),
      cwd: this.o.cwd,
      systemPrompt: this.o.persona(),
      tools: this.o.bare ? [] : ['WebSearch'],
      mcpServers: this.o.bare ? {} : { khalfoun: this.o.makeServer() },
      settingSources: [],
      strictMcpConfig: true,
      permissionMode: 'default',
      // Anything not on the list (shell, files, other servers) is refused.
      canUseTool: async (name, input) => (allowed.includes(name)
        ? { behavior: 'allow', updatedInput: input }
        : { behavior: 'deny', message: 'هذي الأداة مو متاحة لخلفون.' }),
      includePartialMessages: true,
      // Quick answers for a voice assistant. 5.5: every model gets it (Haiku 5.5 takes effort too,
      // and Claude's program drops it by itself for a model that has none). Thinking is left to the
      // model: the current Sonnet and Opus refuse «disabled», so low effort is what keeps it short.
      ...(this.o.effort ? { effort: this.o.effort } : {}),
      ...(this.sessionId ? { resume: this.sessionId } : {}),
      env,
      stderr: (d) => this.log('claude stderr', String(d).slice(0, 300)),
    };
  }

  start() {
    if (this.session) return this.session;
    const inbox = new Inbox();
    let q;
    try {
      q = this.o.sdk.query({ prompt: inbox, options: this.options() });
    } catch (err) {
      this.status = 'error';
      this.failAll(brainError(err?.message));
      return null;
    }
    this.status = 'starting';
    const session = { q, inbox };
    session.loop = this.read(session);
    this.session = session;
    return session;
  }

  async read(session) {
    let text = '';
    const blocks = new Map(); // streamed tool inputs: content block index → {name, id}
    try {
      for await (const msg of session.q) {
        if (this.session !== session) break;
        // 5.3: what the stopped turn still says is not the next turn's
        if ((this.draining || this.owes()) && msg.type !== 'system') {
          if (msg.type === 'result') {
            this.owed = Math.max(0, this.owed - 1);
            if (!this.owed) this.endDrain('its result came');
          }
          continue;
        }
        // 5.5: only a real word or a real action ends the first-word wait. The stream's start and
        // a long silent think are not an answer: before, they cleared the wait and the class sat
        // through 25 s of thinking with no fallback.
        if (isFirstWord(msg)) this.heard();
        if (msg.type === 'rate_limit_event') {
          const info = msg.rate_limit_info || {};
          if (this.current && info.status === 'rejected' && Number(info.resetsAt) > 0) this.current.back = Number(info.resetsAt) * 1000;
        } else if (msg.type === 'system' && msg.subtype === 'api_retry') {
          // it is trying again by itself: if no word ever comes, this says why
          if (this.current) this.current.retry = msg.error_status ? TROUBLE[msg.error] || null : 'offline';
        } else if (msg.type === 'system' && msg.subtype === 'init') {
          this.sessionId = msg.session_id || this.sessionId;
          this.status = 'ready';
          this.log('claude session', this.sessionId, msg.model || this.model, Array.isArray(msg.tools) ? `${msg.tools.length} tools${msg.tools.some((t) => /ToolSearch/i.test(String(t))) ? ' (tool search on)' : ''}` : '');
        } else if (msg.type === 'stream_event') {
          const ev = msg.event;
          if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
            text += ev.delta.text;
            this.emit({ type: 'delta', text: ev.delta.text });
          } else if (ev?.type === 'message_start') {
            text = '';
            blocks.clear();
          } else if (ev?.type === 'content_block_start' && ev.content_block?.type === 'tool_use') {
            // 3.17: a tool whose input is worth showing while it is written (the stage's beats)
            const name = String(ev.content_block.name || '').replace(/^mcp__khalfoun__/, '');
            if (STREAMED_TOOLS.has(name)) blocks.set(ev.index, { name, id: String(ev.content_block.id || `${name}-${Date.now()}`) });
          } else if (ev?.type === 'content_block_delta' && ev.delta?.type === 'input_json_delta' && blocks.has(ev.index)) {
            const b = blocks.get(ev.index);
            this.emit({ type: 'tool_stream', name: b.name, id: b.id, chunk: String(ev.delta.partial_json || '') });
          } else if (ev?.type === 'content_block_stop' && blocks.has(ev.index)) {
            const b = blocks.get(ev.index);
            blocks.delete(ev.index);
            this.emit({ type: 'tool_stream', name: b.name, id: b.id, end: true });
          }
        } else if (msg.type === 'assistant' && (msg.error || msg.message?.model === '<synthetic>')) {
          // the program's own words about its trouble (in English): kept as a word, never handed on as Claude's
          const said = (msg.message?.content || []).map((b) => b.text || '').join(' ');
          this.log('claude trouble', msg.error || '', msg.api_error_status || '', said.slice(0, 160));
          if (this.current) this.current.trouble = { kind: msg.error || '', status: msg.api_error_status ?? null, text: said };
        } else if (msg.type === 'assistant') {
          for (const block of msg.message?.content || []) {
            if (block.type === 'tool_use') this.emit({ type: 'tool', name: String(block.name).replace(/^mcp__khalfoun__/, ''), input: block.input });
            else if (block.type === 'text' && block.text) this.emit({ type: 'text', text: block.text });
          }
        } else if (msg.type === 'result') {
          const ok = !msg.is_error && msg.subtype === 'success';
          // 5.5: why a turn was slow, in the log (cache hits, how long until the first word)
          const u = msg.usage || {};
          const first = this.current?.firstAt ? this.current.firstAt - this.current.sentAt : null;
          this.log('claude usage', `first word ${first ?? '-'} ms`, `in ${u.input_tokens ?? '-'}`, `cache read ${u.cache_read_input_tokens ?? '-'}`, `cache write ${u.cache_creation_input_tokens ?? '-'}`, `out ${u.output_tokens ?? '-'}`, `${msg.duration_ms ?? '-'} ms`);
          const why = this.current?.trouble; const back = this.current?.back;
          const err = ok ? null : why ? troubleWord(why) : brainError(`${msg.subtype} ${msg.result || ''} ${(msg.errors || []).join(' ')}`);
          this.finish(ok ? { ok: true, text: String(msg.result || text || '').trim(), cost: msg.total_cost_usd, ms: msg.duration_ms }
            : { ok: false, error: err, text: String(msg.result || ''), ...(err === 'limit' && back ? { back } : {}) });
          text = '';
        }
      }
      if (this.session === session) this.lost('ended');
    } catch (err) {
      this.log('claude session failed', String(err?.message || err).slice(0, 300));
      if (this.session === session) this.lost(brainError(err?.message || String(err)));
    }
  }

  /** The session stopped: pending sentences fail, the next one starts a new session (resumed). */
  lost(reason) {
    this.session = null;
    this.owed = 0;
    this.draining = false; clearTimeout(this.drainTimer); // the session is gone: its last messages too
    this.status = reason === 'auth' ? 'auth' : 'off';
    this.failAll(reason === 'ended' ? 'failed' : reason);
  }

  failAll(error) {
    const all = [this.current, ...this.turns].filter(Boolean);
    this.current = null;
    this.turns = [];
    for (const t of all) { clearTimeout(t.timer); clearTimeout(t.quiet); t.resolve({ ok: false, error }); }
  }

  finish(result) {
    const t = this.current;
    this.current = null;
    if (t) { clearTimeout(t.timer); clearTimeout(t.quiet); t.resolve(result); }
    this.next();
  }

  next() {
    if (this.draining) return; // the stopped turn's last messages first (endDrain starts the next)
    if (this.current || !this.turns.length) { if (!this.current) this.status = this.session ? 'ready' : this.status; return; }
    const session = this.start();
    if (!session) return;
    this.current = this.turns.shift();
    this.status = 'busy';
    const ms = this.o.turnTimeoutMs || 180000;
    this.current.timer = setTimeout(() => this.stop('timeout'), ms);
    // No internet: Claude's program keeps retrying for minutes while the class waits. No first word
    // within this time and the classic engine takes the sentence instead.
    // 5.5: 15 s (was 30) — now that only a real word counts, a longer wait is a stuck turn.
    this.current.sentAt = this.now();
    this.current.quiet = setTimeout(() => this.stop('timeout'), this.o.firstWordMs ?? 15000);
    session.inbox.push({
      type: 'user',
      message: { role: 'user', content: this.current.content },
      parent_tool_use_id: null,
    });
  }

  /**
   * One sentence from the teacher. Resolves when Claude has finished acting and answering.
   * @param {string} text the sentence with its context (see core/claude-persona userTurn)
   * @param {{image?: {data: string, mime: string}}} [opts]
   */
  ask(text, opts = {}) {
    // A long silence: a fresh conversation (old context costs tokens and confuses).
    const idle = this.o.idleResetMs ?? 45 * 60000;
    if (this.lastUse && this.now() - this.lastUse > idle && !this.current) this.reset();
    this.lastUse = this.now();
    const content = opts.image
      ? [{ type: 'image', source: { type: 'base64', media_type: opts.image.mime, data: opts.image.data } }, { type: 'text', text }]
      : text;
    return new Promise((resolve) => {
      this.turns.push({ content, resolve, started: this.now(), tag: opts.tag ?? null });
      this.next();
    });
  }

  /** The first sign that Claude is answering this sentence. */
  heard() {
    if (this.current && !this.current.firstAt) this.current.firstAt = this.now();
    if (this.current?.quiet) { clearTimeout(this.current.quiet); this.current.quiet = null; }
  }

  get busy() { return Boolean(this.current) || this.turns.length > 0; }

  /**
   * «وقف»: stops what Claude is doing now — at once (the turn resolves in this tick). A stop by the
   * teacher also drops the sentences waiting behind it; a time limit only ends the slow one.
   */
  async stop(reason = 'stopped') {
    const s = this.session;
    const t = this.current;
    const byTeacher = reason !== 'timeout';
    if (byTeacher && this.turns.length) {
      const waiting = this.turns.splice(0);
      for (const w of waiting) w.resolve({ ok: false, error: 'stopped' });
      this.log('claude stop: dropped waiting sentences', waiting.length);
    }
    if (!t) return;
    // 4.1: the router may give a sentence that never got a first word to another brain
    this.lastQuiet = reason === 'timeout' && Boolean(t.quiet);
    this.lastRetry = t.retry || null; // what its program was trying again for
    if (s) { this.owed += 1; this.owedUntil = this.now() + (this.o.owedMs ?? 30000); this.startDrain(); }
    this.current = null;
    clearTimeout(t.timer); clearTimeout(t.quiet);
    t.resolve({ ok: false, error: byTeacher ? 'stopped' : 'timeout' });
    try { await s?.q.interrupt?.(); } catch { /* already stopped */ }
  }

  startDrain() {
    clearTimeout(this.drainTimer);
    this.draining = true;
    this.drainTimer = setTimeout(() => this.endDrain('waited long enough'), this.o.drainMs ?? 5000);
    this.drainTimer?.unref?.();
  }

  endDrain(why) {
    if (!this.draining) return;
    this.draining = false;
    clearTimeout(this.drainTimer);
    this.drainTimer = null;
    if (why) this.log('claude: the stopped turn is over', why);
    this.next();
  }

  /** «انسى»: a new conversation. */
  reset() {
    this.sessionId = null;
    this.restart();
  }

  restart() {
    const s = this.session;
    this.session = null;
    this.owed = 0;
    this.draining = false; clearTimeout(this.drainTimer); // a new session: nothing old to wait for
    if (s) { s.inbox.close(); try { s.q.close?.(); } catch { /* gone */ } }
    if (this.current) { clearTimeout(this.current.timer); clearTimeout(this.current.quiet); this.turns.unshift({ ...this.current, timer: null, quiet: null }); }
    this.current = null;
    if (this.turns.length) this.next(); else this.status = 'off';
  }

  close() {
    const s = this.session;
    this.session = null;
    this.owed = 0;
    this.draining = false; clearTimeout(this.drainTimer);
    this.failAll('stopped');
    if (s) { s.inbox.close(); try { s.q.close?.(); } catch { /* gone */ } }
    this.status = 'off';
  }
}
