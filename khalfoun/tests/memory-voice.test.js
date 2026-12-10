import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryVoice } from '../src/renderer/memory-voice.js';

const tick = () => new Promise((r) => setTimeout(r, 5));

function page(claude = false) {
  const shown = []; const calls = [];
  const memory = {
    remember: async (t) => { calls.push(['remember', t]); return { op: 'add' }; },
    forget: async (t) => { calls.push(['forget', t]); return 1; },
    search: async (q) => { calls.push(['search', q]); return [{ type: 'fact', item: { text: 'عاشر ٢ عندهم اختبار', from: Date.now(), to: null } }]; },
  };
  return { shown, calls, d: { memory, claudeOn: () => claude, show: (t, m) => shown.push([t, m]), now: () => Date.now() } };
}

test('memory by voice: «تذكر إن …» is kept at once, «انسَ إن …» deletes', async () => {
  const p = page();
  assert.equal(memoryVoice('تذكر ان اجتماع اولياء الامور الاربعاء', p.d), true);
  assert.equal(memoryVoice('انسى ان احمد عنده موعد', p.d), true);
  await tick();
  assert.deepEqual(p.calls.map((c) => c[0]), ['remember', 'forget']);
  assert.match(p.shown[0][0], /حفظتها/);
  assert.match(p.shown[1][0], /نسيتها/);
});

test('memory by voice: the classic brain answers «وش قلت لك عن …»; with Claude on it goes to Claude', async () => {
  const p = page(false);
  assert.equal(memoryVoice('وش قلت لك عن الصف العاشر الاسبوع الماضي', p.d), true);
  await tick();
  assert.equal(p.calls[0][1].query, 'الصف العاشر');
  assert.match(p.shown[0][0], /الأسبوع الماضي/);
  const me = page(false);
  me.d.memory.list = async () => ({ facts: [{ text: 'مدرستي مدرسة الخوض', from: Date.now(), to: null }, { text: 'قديمة', from: 1, to: 2 }] });
  assert.equal(memoryVoice('وش تعرف عني', me.d), true);
  await tick();
  assert.match(me.shown[0][0], /مدرسة الخوض/);
  assert.ok(!/قديمة/.test(me.shown[0][0]));
  const c = page(true);
  assert.equal(memoryVoice('وش قلت لك عن الصف العاشر', c.d), false);
  assert.equal(memoryVoice('افتح الوورد', page().d), false);
  assert.equal(memoryVoice('تذكر ان شي', { ...page().d, memory: null }), false, 'no memory bridge (browser preview)');
});
