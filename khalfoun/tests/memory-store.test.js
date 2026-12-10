import test from 'node:test';
import assert from 'node:assert/strict';
import { tokens, Bm25, cosine, rrf } from '../src/core/memory-text.js';
import { MemoryStore, factKey } from '../src/core/memory-store.js';

const DAY = 86400000;
const T0 = new Date(2026, 11, 6, 9, 0).getTime(); // a Sunday morning

test('memory-text: Arabic is normalized and lightly stemmed before indexing', () => {
  assert.deepEqual(tokens('الصفُّ العاشرُ'), tokens('صف العاشر'));
  assert.deepEqual(tokens('المدرسة'), tokens('مدرسه'));
  assert.ok(tokens('والطلاب').includes(tokens('طلاب')[0]));
  assert.ok(!tokens('عن الصف في المدرسة').includes('في'), 'stop words dropped');
  assert.deepEqual(tokens('٢٥ طالب'), ['25', 'طالب']);
});

test('memory-text: BM25 ranks the document with the rare word first', () => {
  const idx = new Bm25();
  idx.add('a', tokens('الصف العاشر عنده اختبار الكسور يوم الخميس'));
  idx.add('b', tokens('الصف السابع يحب سباق الهجن'));
  idx.add('c', tokens('اختبار الصف الثامن'));
  const hits = idx.search(tokens('وش عن الكسور'));
  assert.equal(hits[0].id, 'a');
  assert.equal(hits.length, 1);
});

test('memory-text: cosine and reciprocal rank fusion', () => {
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([1, 0], null), 0);
  const fused = rrf([['a', 'b', 'c'], ['c', 'a']]);
  assert.equal(fused[0].id, 'a');
  assert.equal(fused.at(-1).id, 'b');
});

test('memory-store: a fact is added, a duplicate is ignored (more uses)', () => {
  let t = T0;
  const m = new MemoryStore({}, { now: () => t });
  assert.equal(m.remember({ text: 'عاشر ٢ عندهم اختبار الكسور يوم الخميس' }).op, 'add');
  t += 1000;
  const again = m.remember({ text: 'عاشر ٢ عندهم اختبار الكسور يوم الخميس.' });
  assert.equal(again.op, 'noop');
  assert.equal(m.current().length, 1);
  assert.equal(m.current()[0].uses, 2);
});

test('memory-store: a changed fact closes the old one with a date (history kept)', () => {
  let t = T0;
  const m = new MemoryStore({}, { now: () => t });
  m.remember({ text: 'عدد طلاب عاشر ٢: ٢٥' });
  t += 3 * DAY;
  const r = m.remember({ text: 'عدد طلاب عاشر ٢: ٢٧' });
  assert.equal(r.op, 'update');
  const all = m.facts;
  assert.equal(all.length, 2);
  const [old, cur] = all;
  assert.equal(old.to, t, 'old fact closed now');
  assert.equal(cur.from, t);
  assert.equal(cur.to, null);
  assert.deepEqual(m.current().map((f) => f.text), ['عدد طلاب عاشر ٢: ٢٧']);
  // what was true back then is still found
  assert.equal(m.validAt(T0 + DAY).find((f) => f.key === old.key).text, 'عدد طلاب عاشر ٢: ٢٥');
});

test('memory-store: fact keys come from «X: Y», «X هو Y», or are given', () => {
  assert.equal(factKey('عدد طلاب عاشر ٢: ٢٥'), factKey('عدد طلاب عاشر 2 : 30'));
  assert.equal(factKey('اسم المدير هو سالم'), factKey('اسم المدير هو خالد'));
  assert.equal(factKey('مدرستي مدرسة الخوض'), factKey('مدرستي مدرسة السيب'));
  assert.equal(factKey('أحب الخط الكبير'), '');
  const m = new MemoryStore({}, { now: () => T0 });
  m.remember({ text: 'مكان الاجتماع غرفة ٣', key: 'الاجتماع' });
  assert.equal(m.remember({ text: 'الاجتماع صار في المكتبة', key: 'الاجتماع' }).op, 'update');
});

test('memory-store: forgetting deletes for real (privacy), and pinned facts lead the profile', () => {
  const m = new MemoryStore({}, { now: () => T0 });
  m.remember({ text: 'أحمد عنده حساسية من الفول السوداني' });
  const b = m.remember({ text: 'المعلم يحب الخط الكبير على السبورة' }).fact;
  m.remember({ text: 'اجتماع أولياء الأمور الأربعاء' });
  const gone = m.forget('حساسية احمد');
  assert.equal(gone.length, 1);
  assert.ok(!JSON.stringify(m.toJSON()).includes('الفول'));
  m.pin(b.id, true);
  const p = m.profile({ name: 'سعيد' });
  assert.ok(p.startsWith('المعلم: سعيد'));
  assert.ok(p.indexOf('الخط الكبير') < p.indexOf('اجتماع'));
  assert.ok(p.length <= 700);
});

test('memory-store: edit, pin, delete by id', () => {
  const m = new MemoryStore({}, { now: () => T0 });
  const f = m.remember({ text: 'الحصة الأولى تبدأ ٧:٣٠' }).fact;
  assert.ok(m.edit(f.id, 'الحصة الأولى تبدأ ٧:١٥'));
  assert.equal(m.get(f.id).text, 'الحصة الأولى تبدأ ٧:١٥');
  assert.equal(m.get(f.id).vec, undefined, 'an edited text loses its old meaning vector');
  assert.ok(m.pin(f.id, true));
  assert.ok(m.remove(f.id));
  assert.equal(m.get(f.id), null);
  assert.equal(m.remove('nope'), false);
});

test('memory-store: episodes are searched by words and by time range', () => {
  const m = new MemoryStore({}, { now: () => T0 });
  m.addEpisode({ kind: 'lesson', period: 'عاشر ٢ ٨:٠٠ الصبح', start: T0 - 8 * DAY, end: T0 - 8 * DAY + 45 * 60000, topics: ['الكسور العشرية'], students: ['مريم'], snippets: ['قلت لهم الاختبار الخميس'], summary: 'شرحنا الكسور العشرية' });
  m.addEpisode({ kind: 'lesson', period: 'سابع ١ ٩:٠٠ الصبح', start: T0 - 2 * DAY, end: T0 - 2 * DAY + 45 * 60000, topics: ['الزوايا'], students: [], snippets: [], summary: 'شرحنا الزوايا' });
  const all = m.search('الصف العاشر');
  assert.equal(all[0].item.cls, 'عاشر ٢');
  const lastWeek = m.search('العاشر', { from: T0 - 14 * DAY, to: T0 - 7 * DAY });
  assert.equal(lastWeek.length, 1);
  assert.equal(m.search('العاشر', { from: T0 - 3 * DAY, to: T0 }).length, 0);
  // a time range with no words: everything in it
  assert.equal(m.search('', { from: T0 - 3 * DAY, to: T0 })[0].item.cls, 'سابع ١');
});

test('memory-store: hybrid search fuses meaning with words (RRF)', () => {
  const m = new MemoryStore({}, { now: () => T0 });
  const a = m.remember({ text: 'الطلاب يحبون سباق الهجن' }).fact;
  const b = m.remember({ text: 'عاشر ١ ضعيفين في الكسور' }).fact;
  m.setVector(a.id, [0, 1], 'e5');
  m.setVector(b.id, [1, 0], 'e5');
  // «المسائل» shares no word with either; only the meaning vector finds b
  const hits = m.search('المسائل الصعبه', { vector: [0.9, 0.1], model: 'e5' });
  assert.equal(hits[0].item.id, b.id);
  // vectors from another model are ignored
  assert.equal(m.search('المسائل الصعبه', { vector: [0.9, 0.1], model: 'other' }).length, 0);
});

test('memory-store: needsVector lists rows without a vector for the model', () => {
  const m = new MemoryStore({}, { now: () => T0 });
  const a = m.remember({ text: 'شي أول' }).fact;
  m.remember({ text: 'شي ثاني' });
  m.setVector(a.id, [1], 'e5');
  assert.deepEqual(m.needsVector('e5').map((x) => x.text), ['شي ثاني']);
});

test('memory-store: survives a broken file shape and keeps limits', () => {
  const m = new MemoryStore({ facts: 'x', episodes: [null, { start: 'bad' }] }, { now: () => T0 });
  assert.deepEqual(m.facts, []);
  assert.equal(m.episodes.length, 0);
  for (let i = 0; i < 2100; i += 1) m.remember({ text: `معلومة رقم ${i} عن شي مختلف ${i * 7}` });
  assert.ok(m.facts.length <= 2000);
  assert.equal(new MemoryStore(JSON.parse(JSON.stringify(m.toJSON()))).facts.length, m.facts.length);
});

test('memory-store: the old memory.json and teacher notes come in once, untouched', () => {
  const m = new MemoryStore({}, { now: () => T0 });
  const old = {
    name: 'سعيد', claudeNotes: ['مدرستي مدرسة الخوض', 'عاشر ٢ عندهم مشروع'],
    lessons: { episodes: [{ start: T0 - DAY, last: T0 - DAY + 1800000, period: 'عاشر ٢ ٨:٠٠ الصبح', topics: ['حل 2x+3=11'], students: ['مريم'], stop: 'حل 2x+3=11' }], open: null },
  };
  const before = JSON.stringify(old);
  const notes = { notes: [{ id: 1, kind: 'like', text: 'يحب الردود القصيرة', at: T0 - 5 * DAY, uses: 3 }, { id: 2, kind: 'fact', text: 'مدرستي مدرسة الخوض', at: T0 }] };
  const n = m.importLegacy(old, notes);
  assert.equal(JSON.stringify(old), before, 'old data not changed');
  assert.equal(n.facts, 3);
  assert.equal(n.episodes, 1);
  assert.equal(m.episodes[0].cls, 'عاشر ٢');
  assert.ok(m.episodes[0].summary.includes('2x+3=11'));
  assert.equal(m.current().find((f) => f.text.includes('الردود')).kind, 'like');
  // twice changes nothing
  assert.deepEqual(m.importLegacy(old, notes), { facts: 0, episodes: 0 });
});
