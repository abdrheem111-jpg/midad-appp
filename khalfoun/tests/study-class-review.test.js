// The review of 5.12, BOOKS-15: the lesson studied is for its own class. The one studied last does not answer in
// every class for ever, and does not push out the lesson being taught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStudy } from '../src/main/study/study.js';

const H = 3600000;
const pack = (title, intro) => JSON.stringify({ title, solutions: [], lines: [{ kind: 'intro', say: intro, triggers: ['ابدا الدرس'] }] });
const S7 = 'رياضيات سابع ٢ ٨:٠٠ الصبح';
const S9 = 'رياضيات تاسع ٩:٠٠ الصبح';
async function two() {
  let next; let t = Date.UTC(2026, 11, 20, 16); const dir = await mkdtemp(join(tmpdir(), 'kh-review-b15-'));
  const d = { dir, oneShot: async () => next, now: () => t };
  const s = createStudy(d);
  const study = async (title, grade, intro) => { next = pack(title, intro); return s.prepare({ title, grade }); };
  await study('جمع الكسور', 'السابع', 'اليوم بنتعلم جمع الكسور.');
  t += H / 6;
  await study('نظرية فيثاغورس', 'تاسع', 'اليوم بنتعلم نظرية فيثاغورس.');
  return { s, study, dir, d, later: (ms) => { t += ms; }, say: (period, x = s) => x.match('يا خلفون ابدا الدرس', { period })?.line.say || null };
}

test('BOOKS-15: two lessons studied in the evening: each class gets its own', async () => {
  const { s, later, say, dir, d } = await two();
  later(15 * H);
  assert.match(say(S7), /الكسور/);
  assert.match(s.summary(S7), /جمع الكسور/);
  assert.match(say(S9), /فيثاغورس/);
  assert.equal(say('علوم ثامن ١٠:٠٠ الصبح'), null); // a class nothing was studied for
  assert.equal(s.summary('علوم ثامن ١٠:٠٠ الصبح'), '');
  assert.equal(await s.learn('وش الفرق بين الكسور والأعداد', 'الكسر جزء من واحد.', 'علوم ثامن ١٠:٠٠ الصبح'), null);
  assert.match(say(S7), /الكسور/);
  const again = createStudy(d); void dir; await again.load(); // restarted
  assert.match(say(S9, again), /فيثاغورس/);
  // he chose one by name: his word, in any class, for this lesson
  await s.choose('نظرية فيثاغورس');
  assert.match(say(S7), /فيثاغورس/);
  later(2 * H);
  assert.match(say(S7), /الكسور/);
});

test('BOOKS-15: without a timetable a lesson that was taught rests the next day until he asks for it', async () => {
  const { s, later, say } = await two();
  later(60 * H); // studied on Thursday for Sunday
  assert.match(say(''), /فيثاغورس/);
  later(2 * H);
  assert.match(say(''), /فيثاغورس/);
  later(26 * H);
  assert.equal(say(''), null);
  assert.equal(s.summary(''), '');
  assert.match(say(S9), /فيثاغورس/); // the same grade's other section, a day later
  await s.choose('فيثاغورس');
  assert.match(say(''), /فيثاغورس/);
});

test('BOOKS-15: next week\'s lesson studied in the middle of a class does not push out the one being taught', async () => {
  const { s, study, later, say } = await two();
  later(15 * H);
  assert.match(say(S9), /فيثاغورس/);
  later(H / 4);
  const r = await study('الجذور', 'تاسع', 'اليوم بنتعلم الجذور.');
  assert.deepEqual([r.ok, r.waits], [true, 'نظرية فيثاغورس']);
  assert.match(say(S9), /فيثاغورس/);
  await s.choose('الجذور');
  assert.match(say(S9), /الجذور/);
});
