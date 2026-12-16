// Windows CI (informational): installs the mind on this PC exactly as the «نزّل العقل اللي على الجهاز» button
// does (llama.cpp's pinned official build and Google's Gemma 4 E4B, both SHA-256 checked), starts it,
// and has it answer one sentence that needs Khalfoun's hand. It must call the hand and say a reply.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { createLocalBrain } from '../src/main/brain/local-brain.js';
import { createHandsServer } from '../src/main/brain/hands-server.js';

const fail = (why) => { console.error('FAIL', why); process.exit(1); };
const userData = await mkdtemp(join(tmpdir(), 'kh-local-mind-'));
let called = null;
const hands = createHandsServer({ tools: [{ name: 'open_app', description: 'Open a program on this PC by its name.', schema: { name: z.string() },
  handler: async (a) => { called = a; return { content: [{ type: 'text', text: 'فتحت البرنامج' }] }; } }] });
const local = createLocalBrain({ userData, hands, getSettings: () => ({}), log: (...a) => console.log('[log]', ...a) });

let last = '';
const t0 = Date.now();
const inst = await local.install((p) => {
  const pct = p.total ? Math.floor((p.done / p.total) * 10) * 10 : 0;
  const line = `${p.step} ${pct}%`;
  if (line !== last) { last = line; console.log(line); }
});
console.log('installed in', Math.round((Date.now() - t0) / 1000), 's', JSON.stringify(inst), JSON.stringify(await local.status()));
if (!inst.ok || !(await local.ready())) fail('not ready after install');

const t1 = Date.now();
const w = await local.warm();
if (!w.ok) fail(`server did not start: ${w.error}`);
console.log('server up in', Math.round((Date.now() - t1) / 1000), 's');

const t2 = Date.now();
const r = await local.ask('افتح برنامج الحاسبة', {});
console.log('answer', JSON.stringify(r), Math.round((Date.now() - t2) / 1000), 's');
const t3 = Date.now();
const r2 = await local.ask('قول للطلاب صباح الخير بجملة قصيرة', {});
console.log('second answer', JSON.stringify(r2), Math.round((Date.now() - t3) / 1000), 's');
local.close();
await hands.close();
await rm(userData, { recursive: true, force: true }).catch(() => {});
if (!r.ok || !r.text) fail('the sentence was not answered');
if (!called) fail('Khalfoun\'s hand was not called');
if (!r2.ok || !r2.text) fail('the second sentence was not answered');
console.log('ok');
