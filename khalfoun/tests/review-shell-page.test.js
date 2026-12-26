// The review of 5.12, part «shell», in the whole real page (fixtures/ears-page.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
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
