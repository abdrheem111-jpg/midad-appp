// Khalfoun 4.3: a mind that speaks the common «chat completions» language (the model on this PC
// through llama.cpp, and Groq's free backup in 4.4). It works the screen with Khalfoun's own hands:
// it connects to the hands server on this PC as an MCP client, so every tool goes through the same
// checks as with Claude. Small models get a short list of hands and a short persona, so a sentence
// stays quick on a laptop's processor.

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { shortDescription } from '../../core/tool-guide.js';

/** The hands a small mind gets: the everyday ones (open, click, type, read the screen, write on it). */
export const SMALL_HANDS = Object.freeze([
  'open_app', 'open_file', 'open_website', 'windows', 'click', 'type_text', 'press_keys', 'scroll',
  'find_text', 'read_screen', 'ui_press', 'ui_fill', 'press_named', 'screen_write', 'feel', 'what_i_did',
]);

/** A sentence that asks for something done on the PC («افتح الحاسبة», «اكتب...»): a small mind must use a hand. */
export const COMMAND_RE = /^(?:يا\s*خلفون[\s،,]*)?(?:لو\s*سمحت\s*)?(?:افتح|فتح|اكتب|اضغط|سكر|سكّر|اقفل|شغل|شغّل|روح|ابحث|دور|اقرا|اقرأ|كبر|كبّر|صغر|صغّر|انسخ|الصق|امسح|حط|ارسم|اختار|اختر|نزل|طلع)(?:\s|$)/;

/** MCP tools → the chat-completions «tools» list (only the names asked for, in that order). */
export function toChatTools(mcpTools, names = null) {
  const byName = new Map(mcpTools.map((t) => [t.name, t]));
  const pick = names ? names.filter((n) => byName.has(n)).map((n) => byName.get(n)) : mcpTools;
  return pick.map((t) => {
    const params = { ...(t.inputSchema || { type: 'object', properties: {} }) };
    delete params.$schema;
    // 5.3: cut at the end of a sentence, keeping the «Not for» line (core/tool-guide.js)
    return { type: 'function', function: { name: t.name, description: shortDescription(t.description, 600), parameters: params } };
  });
}

/** A tool's answer as text for the model (pictures are named, not sent: small minds read text). */
export function toolResultText(res) {
  const parts = [];
  for (const c of res?.content || []) {
    if (c.type === 'text') parts.push(c.text);
    else if (c.type === 'image') parts.push('[صورة]');
  }
  const text = parts.join('\n').trim() || (res?.isError ? 'ما انسوى.' : 'تم.');
  return text.length > 4000 ? `${text.slice(0, 4000)}…` : text;
}

/** The server's answer as the router's words. */
export function httpError(status, body = '', retryAfter = null) {
  const t = String(body || '');
  if (status === 401 || status === 403) return 'auth';
  // a per-minute allowance (Groq's free plan): wait a few seconds, not the long «out of credit» rest
  const wait = retryAfter === null || retryAfter === undefined || retryAfter === '' ? NaN : Number(retryAfter);
  if (status === 429 && Number.isFinite(wait) && wait >= 0 && wait <= 90) return 'busy';
  if (status === 402 || /insufficient.?balance|insufficient_quota/i.test(t)) return 'limit';
  if (status === 429 || /rate.?limit|quota|tokens per (?:minute|day)/i.test(t)) return 'limit';
  if (status === 413 || /context|too (?:long|large)/i.test(t)) return 'failed';
  if (status >= 500) return 'busy';
  return 'failed';
}

export function fetchError(err) {
  const m = String(err?.cause?.code || err?.code || err?.message || err);
  if (/ECONNREFUSED/.test(m)) return 'not_ready';
  if (/ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ENETUNREACH|fetch failed|network/i.test(m)) return 'offline';
  return 'failed';
}

/** Takes away a model's thinking out loud, which must never be read to the class. */
export function cleanReply(text) {
  return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<\|[^|>]*\|>/g, '').trim();
}

export class OpenAiBrain {
  /**
   * @param {{baseUrl: () => string, apiKey: () => string, model: () => string,
   *   hands: {start: () => Promise<{url: string, key: string}>}, persona: () => string,
   *   toolNames?: string[]|null, fetchFn?: typeof fetch, log?: Function, onEvent?: (e: object) => void,
   *   firstWordMs?: number, turnTimeoutMs?: number, maxSteps?: number, historyTurns?: number,
   *   idleResetMs?: number, temperature?: number, maxTokens?: number, extraBody?: object, now?: () => number}} o
   */
  constructor(o) {
    this.o = o;
    this.fetchFn = o.fetchFn || fetch;
    this.log = o.log || (() => {});
    this.emit = (e) => { try { o.onEvent?.(e); } catch { /* the UI is gone */ } };
    this.now = o.now || Date.now;
    this.history = []; // [{role, content}] of earlier sentences (no tool chatter)
    this.client = null;
    this.tools = null;
    this.current = null;
    this.queue = Promise.resolve();
    this.stops = 0; // «وقف»s so far (a waiting sentence remembers the count it was asked under)
    this.lastUse = 0;
  }

  get busy() { return Boolean(this.current); }

  async connect() {
    if (this.client && this.tools) return;
    const { url, key } = await this.o.hands.start();
    const client = new Client({ name: 'khalfoun-mind', version: '4.3.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    const listed = (await client.listTools()).tools;
    this.client = client;
    this.tools = toChatTools(listed, this.o.toolNames === undefined ? SMALL_HANDS : this.o.toolNames);
    this.allowed = new Set(this.tools.map((t) => t.function.name));
  }

  ask(text, opts = {}) {
    // 5.3: a sentence still waiting behind another when «وقف» came is never asked (nor acted on) afterwards
    const gen = this.stops;
    const run = this.queue.then(() => (gen !== this.stops ? { ok: false, error: 'stopped', acted: false } : this.run(String(text), opts)));
    this.queue = run.catch(() => {});
    return run;
  }

  async run(text, opts = {}) {
    const idle = this.o.idleResetMs ?? 45 * 60000;
    if (this.lastUse && this.now() - this.lastUse > idle) this.history = [];
    this.lastUse = this.now();
    try { await this.connect(); } catch (err) {
      this.log('mind hands not reached', String(err?.message || err).slice(0, 160));
      this.client = null; this.tools = null;
      return { ok: false, error: 'failed_start', acted: false };
    }
    const t = { acted: false, heard: false, stopped: false, ctrl: null };
    this.current = t;
    // 5.3: the words and steps carry the page's turn id (like Claude's), and none go out once this turn was stopped
    const emit = (e) => { if (!t.stopped) this.emit(Number.isInteger(opts.tag) ? { ...e, turn: opts.tag } : e); };
    const started = this.now();
    // 5.3: the tool that fits a plain request (core/mind-route.js toolHint), told to the small mind when it has it
    const hint = opts.toolHint && this.allowed?.has(opts.toolHint) ? `[الأداة الأنسب غالباً: ${opts.toolHint}]\n` : '';
    const messages = [{ role: 'system', content: String(this.o.persona() || '') }, ...this.history, { role: 'user', content: `${hint}${text}` }];
    const said = [];
    try {
      for (let step = 0; step < (this.o.maxSteps ?? 8); step++) {
        const left = (this.o.turnTimeoutMs ?? 180000) - (this.now() - started);
        if (left <= 0) return this.end(t, { ok: false, error: t.acted ? 'timeout' : 'no_answer' });
        const wait = t.heard ? left : Math.min(left, this.o.firstWordMs ?? 30000);
        // a small mind that answers a command with words only («أفتح الحاسبة») is asked again, this time
        // to use a hand: it must never say it did something it did not do
        let reply = await this.call(t, messages, wait);
        if (reply.ok && step === 0 && this.o.forceToolOnCommand && this.tools.length && COMMAND_RE.test(text.trim())
          && !(reply.message?.tool_calls || []).length) {
          this.log('mind answered a command without a hand; asking again with tools required');
          const again = await this.call(t, messages, Math.max(1000, (this.o.turnTimeoutMs ?? 180000) - (this.now() - started)), { tool_choice: 'required' });
          if (again.ok && (again.message?.tool_calls || []).length) reply = again;
        }
        if (!reply.ok) return this.end(t, reply);
        t.heard = true;
        const msg = reply.message;
        const content = cleanReply(msg.content);
        if (content) { said.push(content); emit({ type: 'text', text: content }); }
        const calls = (msg.tool_calls || []).filter((c) => c?.function?.name);
        if (!calls.length) {
          const answer = said.join('\n').trim();
          this.remember(text, answer);
          return this.end(t, { ok: Boolean(answer) || t.acted, text: answer, error: answer || t.acted ? undefined : 'failed', usage: reply.usage });
        }
        // a thinking model (Kimi) needs its own reasoning back beside its tool calls; never read aloud
        messages.push({ role: 'assistant', content: msg.content || '', tool_calls: calls, ...(msg.reasoning_content ? { reasoning_content: msg.reasoning_content } : {}) });
        for (const c of calls) {
          if (t.stopped) return this.end(t, { ok: false, error: 'stopped' });
          let args = {};
          try { args = c.function.arguments ? (typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments) : c.function.arguments) : {}; } catch { args = null; }
          let result;
          if (!this.allowed.has(c.function.name)) result = `الأداة «${c.function.name}» مب متاحة.`;
          else if (args === null || typeof args !== 'object') result = 'المدخلات مب مفهومة، جرب مرة ثانية.';
          else {
            t.acted = true;
            emit({ type: 'tool', name: c.function.name, input: args });
            try { result = toolResultText(await this.client.callTool({ name: c.function.name, arguments: args })); } catch (err) { result = `ما انسوى: ${String(err?.message || err).slice(0, 200)}`; }
          }
          messages.push({ role: 'tool', tool_call_id: c.id || c.function.name, content: result });
        }
      }
      const answer = said.join('\n').trim();
      this.remember(text, answer);
      return this.end(t, { ok: true, text: answer || 'خلصت.' });
    } catch (err) {
      return this.end(t, { ok: false, error: t.stopped ? 'stopped' : 'failed', why: String(err?.message || err) });
    }
  }

  async call(t, messages, waitMs, more = {}) {
    const ctrl = new AbortController();
    t.ctrl = ctrl;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, waitMs);
    try {
      const body = { model: this.o.model(), messages, tools: this.tools.length ? this.tools : undefined, stream: false,
        temperature: this.o.temperature === null ? undefined : (this.o.temperature ?? 0.4), max_tokens: this.o.maxTokens ?? 600, ...(this.o.extraBody || {}), ...more };
      const res = await this.fetchFn(`${this.o.baseUrl().replace(/\/$/, '')}/chat/completions`, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.o.apiKey()}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const why = await res.text().catch(() => '');
        this.log('mind http', res.status, why.replace(/\s+/g, ' ').slice(0, 200));
        return { ok: false, error: httpError(res.status, why, res.headers?.get?.('retry-after')) };
      }
      const data = await res.json();
      const message = data?.choices?.[0]?.message;
      if (!message) return { ok: false, error: 'failed' };
      return { ok: true, message, usage: data.usage || null };
    } catch (err) {
      if (t.stopped) return { ok: false, error: 'stopped' };
      if (timedOut) return { ok: false, error: t.acted ? 'timeout' : 'no_answer' };
      return { ok: false, error: fetchError(err) };
    } finally { clearTimeout(timer); t.ctrl = null; }
  }

  remember(user, answer) {
    if (!answer) return;
    this.history.push({ role: 'user', content: user }, { role: 'assistant', content: answer });
    const keep = (this.o.historyTurns ?? 6) * 2;
    if (this.history.length > keep) this.history = this.history.slice(-keep);
  }

  end(t, res) {
    if (this.current === t) this.current = null;
    return { ...res, acted: t.acted };
  }

  /** «وقف». */
  stop() {
    this.stops += 1;
    const t = this.current;
    if (!t) return;
    t.stopped = true;
    try { t.ctrl?.abort(); } catch { /* gone */ }
  }

  /** «انسى». */
  reset() { this.history = []; }

  close() {
    this.stop();
    this.history = [];
    const c = this.client;
    this.client = null; this.tools = null;
    c?.close().catch(() => {});
  }
}
