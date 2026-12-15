import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createHandsServer } from '../src/main/brain/hands-server.js';

const tools = (seen) => [
  { name: 'open_app', description: 'Open a program.', schema: { name: z.string() },
    handler: async ({ name }) => { seen.push(name); return { content: [{ type: 'text', text: `فتحت ${name}` }] }; } },
  { name: 'boom', description: 'Fails.', schema: {}, handler: async () => { throw new Error('bad'); } },
];

const connect = async (url, key) => {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return client;
};

test('4.1: another mind sees and uses Khalfoun\'s hands through the local MCP server', async () => {
  const seen = [];
  const hands = createHandsServer({ tools: tools(seen) });
  const { url, key } = await hands.start();
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
  const client = await connect(url, key);
  const list = await client.listTools();
  assert.deepEqual(list.tools.map((t) => t.name).sort(), ['boom', 'open_app']);
  const r = await client.callTool({ name: 'open_app', arguments: { name: 'الحاسبة' } });
  assert.equal(r.content[0].text, 'فتحت الحاسبة');
  assert.deepEqual(seen, ['الحاسبة']);
  const bad = await client.callTool({ name: 'boom', arguments: {} });
  assert.equal(bad.isError, true);
  assert.equal(hands.calls, 2);
  await client.close();
  await hands.close();
});

test('4.1: without the key, from a web page, or under another host name, the hands refuse', async () => {
  const seen = [];
  const hands = createHandsServer({ tools: tools(seen) });
  const { url, key } = await hands.start();
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open_app', arguments: { name: 'x' } } });
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const port = new URL(url).port;
  assert.equal((await fetch(url, { method: 'POST', headers, body })).status, 401);
  assert.equal((await fetch(url, { method: 'POST', headers: { ...headers, authorization: 'Bearer nope' }, body })).status, 401);
  assert.equal((await fetch(url, { method: 'POST', headers: { ...headers, authorization: `Bearer ${key}`, origin: 'https://evil.example' }, body })).status, 403);
  assert.equal((await fetch(url.replace('/mcp', '/other'), { method: 'POST', headers: { ...headers, authorization: `Bearer ${key}` }, body })).status, 404);
  assert.equal((await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'GET', headers: { authorization: `Bearer ${key}` } })).status, 405);
  assert.deepEqual(seen, [], 'nothing was done');
  await hands.close();
  assert.equal(hands.url(), null);
});

test('4.1: the hands server listens on this PC only', async () => {
  const hands = createHandsServer({ tools: tools([]) });
  const { url } = await hands.start();
  assert.equal(new URL(url).hostname, '127.0.0.1');
  assert.equal((await hands.start()).url, url, 'started once');
  await hands.close();
});
