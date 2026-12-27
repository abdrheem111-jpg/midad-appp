// The review of 5.12, SHELL-4: clock times and days as he says them, in reminders and in the timetable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClock, clockToTime } from '../src/core/arabic.js';
import { parseClassEntry, parseDays } from '../src/core/schedule.js';
import { recognize } from '../src/core/intents.js';

const at = (s) => { const c = parseClock(s); return c && `${c.hour}:${String(c.minute).padStart(2, '0')}`; };

test('SHELL-4: the minutes said in words are read, never dropped', () => {
  for (const [said, want] of [
    ['الساعة ٧ وعشر', '7:10'], ['الساعة ٧ وعشر دقايق', '7:10'], ['الساعة سبع وعشر', '7:10'], ['الساعة ٧ وخمس', '7:05'], ['الساعة ٧ و١٠', '7:10'], ['الساعة ٧ و ١٠ دقايق', '7:10'],
    ['الساعة ٩ إلا عشر', '8:50'], ['الساعة ٨ الا خمس دقايق', '7:55'], ['الساعة ٨ إلا ثلث', '7:40'], ['الساعة ٨ إلا ربع', '7:45'], ['الساعة ٨ وثلث', '8:20'],
    ['الساعة سبع وخمس وخمسين', '7:55'], ['الساعة سبع وخمسة وعشرين دقيقة', '7:25'], ['الساعة ٧ و٥٥ دقيقة', '7:55'], ['الساعة ٨ وأربعين دقيقة', '8:40'], ['الساعة ٧ وخمسة عشر', '7:15'], ['الساعة ٨ ودقيقتين', '8:02'], ['الساعة ٧ و٨ دقايق', '7:08'],
    ['الساعة ٩ ونص وخمس', '9:35'], ['الساعة ٨ ونص إلا خمس', '8:25'], ['الساعة ٧ الصبح وعشر دقايق', '7:10'], ['الساعة عشر وعشر', '10:10'], ['الساعة ٧:١٠', '7:10'], ['الساعة ٧ ونص', '7:30'], ['الساعة ٧', '7:00'],
    ['الساعة وحدة إلا ربع', '12:45'], ['الساعة ثنتين ونص', '2:30'],
  ]) assert.equal(at(said), want, said);
});

test('SHELL-4: what is not a minute is not read as one, and what he may have meant otherwise is asked', () => {
  assert.equal(at('الساعة ٧ وافتح الدفتر'), '7:00');
  assert.equal(at('كل أحد الساعة ٨ واثنين الساعة ٩'), '8:00', '«واثنين» is Monday');
  assert.equal(at('الساعة ٧ وثلاث طلاب'), null);
  for (const s of ['الساعة ٩ إلا شوي', 'الساعة ٧ و٨']) assert.equal(at(s), null, s);
  for (const s of ['ذكرني الساعة ٩ إلا شوي بالاجتماع', 'ذكرني الساعة ٩ إلا كم دقيقة بالاجتماع']) {
    const r = recognize(s);
    assert.deepEqual([r.intent, r.slots.clock, r.slots.minutes], ['reminder', null, null], s);
  }
});

test('SHELL-4: «ذكرني الساعة ٩ إلا عشر بالاجتماع» is ten minutes before nine', () => {
  const now = new Date(2026, 11, 27, 7, 30).getTime();
  const r = recognize('ذكرني الساعة ٩ إلا عشر بالاجتماع');
  assert.equal(clockToTime(r.slots.clock, now), new Date(2026, 11, 27, 8, 50).getTime());
  assert.equal(r.slots.note, 'الاجتماع');
  assert.equal(recognize('ذكرني الساعة ثنتين ونص بالاجتماع').slots.note, 'الاجتماع');
  assert.equal(clockToTime(parseClock('يوم الثلاثاء الساعة ١٢ إلا ربع الظهر'), now), new Date(2026, 11, 29, 11, 45).getTime());
  assert.equal(clockToTime(parseClock('الساعة وحدة إلا ربع'), now), new Date(2026, 11, 27, 12, 45).getTime());
  assert.equal(clockToTime(parseClock('يوم الثلوث الساعة ٩ الصبح'), now), new Date(2026, 11, 29, 9, 0).getTime());
});

test('SHELL-4: every day he names is in the timetable', () => {
  for (const [said, want] of [
    ['أحد وثلاثاء', [0, 2]], ['الأحد وثلاثاء', [0, 2]], ['احد و ثلاثاء', [0, 2]], ['الأحد والثلاثاء', [0, 2]], ['أحد واثنين وأربعاء', [0, 1, 3]], ['الخميس وأحد', [4, 0]], ['ثلاثاء وخميس', [2, 4]],
    ['الثلوث', [2]], ['ربوع', [3]], ['كل أحد الساعة اثنين الظهر', [0]], ['كل خميس الساعة واحد', [4]], ['كل خميس صف واحد', [4]],
  ]) assert.deepEqual(parseDays(said), want, said);
  const e = parseClassEntry('كل أحد وثلاثاء الساعة ٧ وعشر عندي حصة رياضيات سابع ٢ وافتح البوربوينت');
  assert.deepEqual(e, { days: [0, 2], hour: 7, minute: 10, subject: 'رياضيات سابع ٢', command: 'افتح البوربوينت' });
  assert.equal(parseClassEntry('كل أحد الساعة ١٢ إلا ربع الظهر عندي حصة رياضيات').hour, 11);
  assert.deepEqual(parseClassEntry('عندي حصة رياضيات عاشر كل ثلوث الساعة ٧ ونص وخمس'), { days: [2], hour: 7, minute: 35, subject: 'رياضيات عاشر', command: null });
});
