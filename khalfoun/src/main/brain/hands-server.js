// Khalfoun 4.1 «يدين للكل»: Khalfoun's hands (the same tools Claude uses) as one MCP server on this
// PC, so every mind (ChatGPT through Codex, the model on the PC) works the screen the same way.
//
// Safety: it listens on 127.0.0.1 only, on a random port, and every request needs the random key
// made when it starts (handed only to the minds Khalfoun starts itself). A web page cannot reach
// it: requests that carry a browser's Origin header, or name another host, are refused. Each tool
// still goes through Khalfoun's own checks (permissions, then the action check) as with Claude.

import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

const MAX_BODY = 4 * 1024 * 1024;

function sameKey(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * @param {{tools: Array<{name: string, description: string, schema: object, handler: (a: any) => Promise<any>}>,
 *   log?: (...a: any[]) => void, key?: string}} o
 * @returns {{start: () => Promise<{url: string, key: string}>, url: () => string|null, key: string, close: () => Promise<void>, calls: number}}
 */
export function createHandsServer(o) {
  const log = o.log || (() => {});
  const key = o.key || randomBytes(32).toString('hex');
  let http = null;
  let port = 0;
  let starting = null;
  const state = { calls: 0 };

  function mcp() {
    const server = new McpServer({ name: 'khalfoun', version: '4.1.0' });
    for (const t of o.tools) {
      server.registerTool(t.name, { description: t.description, inputSchema: t.schema }, async (args) => {
        state.calls += 1;
        try { return await t.handler(args); } catch (err) {
          // 5.3: the program's English message goes to the log, the mind gets Arabic words
          log('hands tool failed', t.name, String(err?.message || err).slice(0, 200));
          return { isError: true, content: [{ type: 'text', text: 'ما انسوى: صار خلل في الأداة. جرّب طريقة ثانية أو قل للمعلم إنها ما زبطت.' }] };
        }
      });
    }
    return server;
  }

  function refuse(res, code, why) {
    res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify({ error: why }));
  }

  async function handle(req, res) {
    // a browser page (DNS rebinding, a link he opened) always sends Origin: never ours
    if (req.headers.origin) return refuse(res, 403, 'origin');
    const host = String(req.headers.host || '');
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return refuse(res, 403, 'host');
    const auth = String(req.headers.authorization || '');
    if (!auth.startsWith('Bearer ') || !sameKey(auth.slice(7), key)) return refuse(res, 401, 'key');
    if (new URL(req.url, 'http://x').pathname !== '/mcp') return refuse(res, 404, 'path');
    if (req.method !== 'POST') return refuse(res, 405, 'method'); // stateless: no streams kept open
    let size = 0;
    const chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > MAX_BODY) return refuse(res, 413, 'size');
      chunks.push(c);
    }
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return refuse(res, 400, 'json'); }
    const server = mcp();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close().catch(() => {}); server.close().catch(() => {}); });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  }

  async function start() {
    if (http) return { url: url(), key };
    if (starting) return starting;
    starting = new Promise((resolve, reject) => {
      const s = createServer((req, res) => {
        handle(req, res).catch((err) => {
          log('hands server request failed', String(err?.message || err).slice(0, 160));
          if (!res.headersSent) refuse(res, 500, 'failed');
        });
      });
      s.on('error', (err) => { starting = null; reject(err); });
      s.listen(0, '127.0.0.1', () => {
        http = s;
        port = s.address().port;
        log('hands server on', `127.0.0.1:${port}`, `${o.tools.length} tools`);
        resolve({ url: url(), key });
      });
    });
    return starting;
  }

  function url() { return http ? `http://127.0.0.1:${port}/mcp` : null; }

  async function close() {
    const s = http;
    http = null;
    starting = null;
    if (s) await new Promise((r) => s.close(() => r()));
  }

  return { start, url, key, close, get calls() { return state.calls; } };
}
