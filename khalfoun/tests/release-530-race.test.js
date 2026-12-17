// 5.3: «وقف» said while Claude's program is still being got ready (the first sentence of the day:
// its work folder is made, then the session starts). Found by the commands stress test on CI:
// the stop came while the router was between its own awaits, so Claude got the sentence after the
// stop and its step ran on the PC. Now a sentence carries the stop count it began under to the
// mind, and a tool step checks it again right before the hands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClaudeMind } from '../src/main/brain/index.js';

function sdkThatTypes() {
  const sdk = {
    sent: [],
    tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
    createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
    query({ prompt, options }) {
      const it = prompt[Symbol.asyncIterator]();
      const tools = new Map((options.mcpServers?.khalfoun?.tools || []).map((t) => [t.name, t]));
      async function* run() {
        yield { type: 'system', subtype: 'init', session_id: 'race' };
        for (;;) {
          const { value, done } = await it.next();
          if (done) return;
          const text = typeof value.message.content === 'string' ? value.message.content : value.message.content.at(-1).text;
          sdk.sent.push(text);
          // never looks at an interrupt: the worst case (the interrupt came before it read the sentence)
          await tools.get('type_text').handler({ text: 'جواب' });
          yield { type: 'result', subtype: 'success', is_error: false, result: 'تم' };
        }
      }
      const gen = run();
      gen.interrupt = async () => {};
      gen.close = () => {};
      return gen;
    },
  };
  return sdk;
}

const ticks = (n) => new Promise((r) => { let k = 0; const step = () => (k++ >= n ? r() : setImmediate(step)); step(); });

test('5.3 race: «وقف» at any moment while the first sentence is on its way never lets its step reach the PC', async () => {
  for (let k = 0; k < 40; k += 1) {
    const runs = [];
    const sdk = sdkThatTypes();
    const mind = createClaudeMind({
      userData: join(tmpdir(), `kh530race-${k}-${Math.random().toString(36).slice(2)}`), exePath: '/tmp/claude.exe', platform: 'linux', sdk,
      eyes: { look: async () => ({ ok: false }), find: async () => ({ ok: true, boxes: [] }), changed() {}, screen: null },
      run: async (a) => { runs.push(a); return { ok: true, data: {} }; },
      hideWhile: (fn) => fn(), send: () => {}, log() {}, getSettings: () => ({ mind: 'claude', level: 3 }),
    });
    const p = mind.ask('اكتب الجواب', {});
    await ticks(k % 20);
    mind.stop();
    const stoppedAt = runs.length;
    const r = await p;
    await new Promise((res) => setTimeout(res, 30));
    assert.equal(runs.length, stoppedAt, `tick ${k % 20}: nothing done on the PC after «وقف»`);
    if (stoppedAt === 0) assert.equal(r.ok, false, 'the stopped sentence is not answered');
    mind.close?.();
  }
});

// 5.3 (CI's interface check): the duplicate rule was eating commands said twice on purpose.
import { TurnGate } from '../src/core/turn-gate.js';

test('5.3: points and stars said twice count twice; the same words after another command are a new command', () => {
  let t = 0;
  const gate = new TurnGate({ now: () => t, setTimer: () => 0, clearTimer: () => {} });
  assert.equal(gate.heard('نقطة للفريق الثاني').act, 'go');
  assert.equal(gate.heard('نقطة للفريق الثاني').act, 'go', 'the camel race: two points');
  assert.equal(gate.heard('نجمة لأحمد').act, 'go');
  assert.equal(gate.heard('نجمة لأحمد').act, 'go', 'two stars');
  assert.equal(gate.heard('اشرح دورة الماء').act, 'go');
  t += 800;
  assert.equal(gate.heard('سكر الشرح').act, 'go');
  t += 800;
  assert.equal(gate.heard('اشرح دورة الماء').act, 'go', 'opened again after it was closed');
  t += 100;
  assert.equal(gate.heard('يا خلفون اشرح دورة الماء').act, 'drop', 'still: the second microphone right after');
});
