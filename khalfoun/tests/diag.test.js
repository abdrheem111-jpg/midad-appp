import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DiagLog } from '../src/main/diag.js';

test('a flood of page errors does not push the whole log out (the teacher lost his log in 12 seconds)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kdiag-'));
  let now = 0;
  const log = new DiagLog(dir, 'log.txt', { now: () => now });
  await log.write('my voice: engine ready');
  for (let i = 0; i < 5000; i += 1) { log.page('page error:', `Error: <g> attribute transform: Expected number, "rotate(NaN ${i % 7} -160)".`); now += 2; }
  log.page('page error:', 'Error: something else');
  await log.queue;
  let text = await readFile(join(dir, 'log.txt'), 'utf8');
  assert.match(text, /my voice: engine ready/, 'what came before is still there');
  assert.ok(text.split('\n').length < 60, `${text.split('\n').length} lines`);
  assert.match(text, /something else/, 'a different error still gets written');
  now += 61_000;
  log.page('page error:', 'Error: <g> attribute transform: Expected number, "rotate(NaN 1 -160)".');
  await log.queue;
  text = await readFile(join(dir, 'log.txt'), 'utf8');
  assert.match(text, /repeated \d+ more times/, 'how many were left out is said');
});
