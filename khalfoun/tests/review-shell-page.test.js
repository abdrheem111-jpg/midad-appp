// The review of 5.12, part «shell», in the whole real page (fixtures/ears-page.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudSecrets, DEFAULT_CLOUD } from '../src/main/secrets.js';
import { openPage, run } from './fixtures/ears-page.mjs';

const habit = { key: 'open_app:word', hour: 8, action: { type: 'open_app', params: { app: 'word' } }, summary: 'الوورد', lastRun: '' };
const p = await openPage({ memory: { routines: { 'ابدا الحصه': { name: 'ابدأ الحصة', steps: ['افتح الوورد', 'شغل مؤقت خمس دقايق'], at: 1 }, 0: habit } } });
const { k, b, $ } = p;
const says = async (text, ms = 900) => { k.hear(text, { typed: true }); await run(ms); return p.shown.splice(0); };

test('SHELL-2: the routines he records and the daily habits are two things: neither wipes the other, no order throws', async () => {
  const d = k.brain.memory.data;
  assert.deepEqual(Object.keys(d.voiceRoutines), ['ابدا الحصه'], 'a routine kept by 5.11 is still his');
  assert.deepEqual(d.routines.map((r) => r.key), [habit.key], 'and an old habit too');
  assert.doesNotThrow(() => k.brain.dueRoutines());
  await says('سجل روتين نهاية الحصة'); await says('كم الساعة'); await says('خلاص الروتين');
  assert.deepEqual(d.voiceRoutines[Object.keys(d.voiceRoutines)[1]].steps, ['كم الساعة']);
  const r = k.brain.hear('افتح الحاسبة');
  assert.doesNotThrow(() => k.brain.actionResult(r.action.id, { ok: true }));
  // the same two orders on two days: the pattern is looked for in every sentence
  d.cmdHistory = [{ text: 'شغل مؤقت خمس دقايق', at: Date.now() - 86400000 }, { text: 'اختار طالب', at: Date.now() - 86370000 }, { text: 'شغل مؤقت خمس دقايق', at: Date.now() - 30000 }];
  assert.ok((await says('اختار طالب')).length, 'the order is carried out');
  assert.ok((await says('كم الساعة')).length, 'and the one after it');
  await says('الغ العادات');
  assert.deepEqual(d.routines, []);
  assert.equal(Object.keys(d.voiceRoutines).length, 2, '«الغ العادات» leaves what he recorded');
});

test('SHELL-3: «تذكر إن …» and «انسَ إن …» are not written down as sentences of the lesson, and «انسَ كل شي» asks main to forget after memory.json was saved', async () => {
  const kept = []; const calls = [];
  b.memory = { ...(b.memory || {}), said: (t) => kept.push(t), remember: async () => ({ op: 'add', fact: {} }), forget: async () => 1 };
  await says('تذكر إن سالم عنده مرض السكري'); await says('انسَ إن سالم عنده مرض السكري'); await says('كم الساعة');
  assert.deepEqual(kept, ['كم الساعة']);
  assert.doesNotMatch(JSON.stringify(k.brain.memory.data.cmdHistory), /السكري/);
  k.brain.memory.set({ orders: [{ said: 'x' }], results: ['x'] });
  const save = b.saveMemory; const all = b.mind.forgetAll;
  b.saveMemory = async (d) => { calls.push(`save orders:${(d.orders || []).length} history:${(d.cmdHistory || []).length}`); return true; };
  b.mind.forgetAll = async () => { calls.push('forget'); return true; };
  window.confirm = () => true;
  p.shown.splice(0);
  $('st-forget').click(); await run(400);
  assert.deepEqual(calls.slice(0, 2), ['save orders:0 history:0', 'forget']);
  assert.match(p.shown.join(' '), /نسيت كل اللي تعلمته عنك.*باقية/);
  await run(1000); b.saveMemory = save; b.mind.forgetAll = all;
});

test('SHELL-13: when he is being closed the page saves at once', async () => {
  await run(2000);
  const saved = []; const save = b.saveMemory; b.saveMemory = async (d) => { saved.push(d.name); return true; };
  k.brain.memory.set({ name: 'جديد' });
  b._emit({ type: 'save-now' });
  assert.deepEqual(saved, ['جديد']);
  await run(1500); assert.equal(saved.length, 1, 'once');
  b.saveMemory = save;
});

test('SHELL-6: «امسح المفاتيح» removes every key there is, Audar’s and Hugging Face’s too', async () => {
  const s = new CloudSecrets({ read: async () => ({}), write: async () => {} }, { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(t), decryptString: (x) => String(x) });
  for (const [n, v] of Object.entries(DEFAULT_CLOUD)) if (v === '') s.data[n] = Buffer.from('x').toString('base64');
  const set = b.cloud.set; b.cloud.set = async (patch) => { assert.equal(await s.update(patch), null); return { ok: true, status: s.status() }; };
  $('cl-forget').click(); await run(300); b.cloud.set = set;
  assert.deepEqual(Object.entries(s.data).filter(([n, v]) => DEFAULT_CLOUD[n] === '' && v).map(([n]) => n), []);
});

test('HANDS-3: «تراجع» says what was done, never «مثل ما كانت» for a Ctrl+Z; in Excel it says it cannot', async () => {
  const undo = b.safety?.undo; const answer = async (r) => { b.safety = { ...(b.safety || {}), undo: async () => r }; p.shown.splice(0); await k.smartUndo(); await run(200); return p.shown.join(' '); };
  assert.match(await answer({ ok: true, data: { from: 'office_put', keys: true, process: 'WINWORD.EXE' } }), /^سويت تراجع في الوورد/);
  assert.match(await answer({ ok: true, data: { from: 'type_text', keys: true, process: 'msedge' } }), /^سويت تراجع ↶/);
  assert.match(await answer({ ok: true, data: { from: 'file_do' } }), /رجّعتها مثل ما كانت/);
  assert.match(await answer({ ok: false, error: 'nothing', data: { from: 'excel' } }), /ما أقدر أرجّع اللي سويته في الإكسل/);
  b.safety.undo = undo;
});
