// Khalfoun 3.30 «فهرس المنهج» + «مراجعة أول الحصة».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UNITS, UNCERTAIN_TOPICS, parseCurriculumAsk, lookup, findByText, addressOf, forClaude } from '../src/core/curriculum-om.js';
import { TEMPLATES } from '../src/core/maths-lessons.js';
import { CATALOG } from '../src/core/anim-catalog.js';
import { noteResults, pickWarmup, markShown, parseWarmupAsk, classKey } from '../src/core/warmup.js';
import { createGameShow } from '../src/core/class-quiz.js';
import { khalfounTools } from '../src/main/brain/tools.js';

const DAY = 24 * 3600 * 1000;

test('every link in the index points at a real lesson topic or animation; ids are unique', () => {
  const topicIds = new Set(TEMPLATES.map((t) => t.id));
  const sceneIds = new Set(CATALOG.map((c) => c.id));
  const ids = new Set();
  for (const u of UNITS) {
    assert.ok(!ids.has(u.id), `duplicate ${u.id}`); ids.add(u.id);
    for (const t of u.topics) assert.ok(topicIds.has(t), `${u.id}: no lesson topic ${t}`);
    for (const s of u.scenes) assert.ok(sceneIds.has(s), `${u.id}: no animation ${s}`);
    for (const t of u.topics) assert.equal(TEMPLATES.find((x) => x.id === t).grade, u.grade, `${u.id}: ${t} is another grade`);
    assert.ok(u.numbered ? Number.isInteger(u.unit) : u.unit === null, `${u.id}: a number only where a source showed it`);
    assert.ok(u.source && u.title, u.id);
  }
  for (const id of Object.keys(UNCERTAIN_TOPICS)) assert.ok(topicIds.has(id), `uncertain ${id} exists`);
});

test('the index holds no book text: titles are short own words, not copied sentences', () => {
  for (const u of UNITS) {
    assert.ok(u.title.split(' ').length <= 7, `${u.id} title is short`);
    for (const l of u.lessons || []) assert.ok(l.title.split(' ').length <= 6, `${u.id} ${l.code}`);
  }
  const size = readFileSync(new URL('../src/core/curriculum-om.js', import.meta.url)).length;
  assert.ok(size < 60000, 'small enough for a weak PC, no network');
});

test('the teacher names a place in the books', () => {
  assert.deepEqual(parseCurriculumAsk('اشرح درس ٥-٢ ثاني عشر أساسي'), { grade: 12, track: 'basic', term: null, unit: 5, lesson: '5-2', subject: 'maths' });
  assert.equal(parseCurriculumAsk('وش في الوحدة الخامسة للصف الثاني عشر').unit, 5);
  assert.equal(parseCurriculumAsk('الوحدة ٣ حادي عشر').grade, 11);
  assert.equal(parseCurriculumAsk('الوحدة الثالثة الفصل الأول').term, 1);
  assert.equal(parseCurriculumAsk('كم ٥-٢'), null, 'a subtraction is not a lesson code');
  assert.equal(parseCurriculumAsk('اشرح الكسور'), null);
  assert.equal(parseCurriculumAsk('الوحدة الكبيرة'), null);
});

test('an address finds its unit and lesson; an unclear one lists the choices; a unit number never seen is never claimed', () => {
  const a = lookup({ grade: 12, unit: 5, lesson: '5-2' });
  assert.equal(a.unit.title, 'التكامل');
  assert.equal(a.lesson.title, 'التكامل غير المحدد');
  assert.match(addressOf(a.unit, a.lesson), /درس ٥-٢.*الوحدة ٥.*الثاني عشر أساسي.*الفصل الثاني/);
  const two = lookup({ unit: 5 });
  assert.equal(two.unit, null);
  assert.deepEqual(two.candidates.map((c) => c.grade).sort((x, y) => x - y), [9, 10, 11, 12], '5.13: the grade 9 and 10 books are in the index');
  assert.equal(lookup({ grade: 8, unit: 4 }).unit, null, 'grade 8 unit numbers were not in the source');
  assert.equal(lookup({ grade: 12, unit: 5, track: 'advanced' }).unit, null);
  assert.equal(findByText('المتتاليات')[0].id, 'om-m11b-1-3');
  assert.equal(findByText('المتتابعات')[0].id, 'om-m11b-1-3', 'the library\'s word finds the book\'s unit');
  assert.equal(findByText('الكسور', { grade: 8 })[0].title, 'الكسور');
  assert.ok(findByText('المغناطيس', { subject: 'science' }).every((u) => u.subject === 'science'));
  assert.match(addressOf(findByText('الكسور')[0]), /وحدة «الكسور»/);
  const c = forClaude(a.unit, a.lesson);
  assert.equal(c.lesson, '5-2 التكامل غير المحدد');
  assert.deepEqual(c.khalfoonLessons, ['g12-integral']);
});

test('the warm-up: missed questions are kept per class, learned ones dropped, today\'s never asked', () => {
  const Q = [
    { q: 'كم ٣ × ٤؟', choices: ['٧', '١٢', '٣٤'], answer: 1, why: ['جمع', '', 'جنب بعض'] },
    { q: 'كم ١٠ − ٣؟', choices: ['٧', '١٣'], answer: 0 },
    { q: 'كم ٢ + ٢؟', choices: ['٤', '٥'], answer: 0 },
  ];
  const g = createGameShow({ questions: Q, teams: 0 });
  const plan = [[1, 2, 9], [3, 7], [10, 0]]; // first two missed by many (17%, 30%), the third right
  for (const counts of plan) { g.open(0); counts.forEach((n, c) => g.count(c, n)); g.reveal(1); g.next(); }
  const r = g.results();
  assert.equal(r.missed.length, 2);
  assert.equal(r.perQuestion.length, 3);
  const t0 = 1_000_000_000_000;
  let store = noteResults({}, 'رياضيات الصف الخامس', r, t0);
  assert.equal(store['رياضيات الصف الخامس'].length, 2);
  assert.equal(JSON.stringify(store).includes('أحمد'), false);
  assert.deepEqual(pickWarmup(store, 'رياضيات الصف الخامس', t0 + 3600e3), [], 'not in the same lesson');
  const next = pickWarmup(store, 'رياضيات الصف الخامس', t0 + DAY);
  assert.equal(next.length, 2);
  assert.equal(next[0].q, 'كم ٣ × ٤؟', 'the weakest first');
  assert.deepEqual(next[0].why, ['جمع', '', 'جنب بعض']);
  assert.deepEqual(pickWarmup(store, 'رياضيات الصف السادس', t0 + DAY), [], 'another class has its own');
  store = markShown(store, 'رياضيات الصف الخامس', next, t0 + DAY);
  assert.deepEqual(pickWarmup(store, 'رياضيات الصف الخامس', t0 + DAY + 3600e3), [], 'not twice in a row');
  // the warm-up itself: the class now gets the first one right → it is dropped
  const w = createGameShow({ questions: next, teams: 0 });
  w.open(0); w.count(1, 9); w.count(0, 1); w.reveal(1); w.next();
  w.open(0); w.count(1, 6); w.count(0, 4); w.reveal(1); w.next();
  store = noteResults(store, 'رياضيات الصف الخامس', w.results(), t0 + DAY + 60e3);
  assert.deepEqual(store['رياضيات الصف الخامس'].map((x) => x.q), ['كم ١٠ − ٣؟']);
});

test('spacing: about a week old beats yesterday\'s when both are equally weak; the store stays small', () => {
  const t0 = 2_000_000_000_000;
  const mk = (q, at) => ({ q, choices: ['أ', 'ب'], answer: 0, percent: 40, at });
  const store = { ص: [mk('أمس', t0 - 1.5 * DAY), mk('من أسبوع', t0 - 7 * DAY), mk('من ثلاث أيام', t0 - 3.5 * DAY)] };
  assert.equal(pickWarmup(store, 'ص', t0, { n: 1 })[0].q, 'من أسبوع');
  let big = {};
  for (let i = 0; i < 60; i += 1) big = noteResults(big, 'ص', { missed: [{ q: `س${i}`, choices: ['أ', 'ب'], answer: 0, percent: 10 }] }, t0 + i);
  assert.equal(big['ص'].length, 40);
});

test('what starts a warm-up, and the class key ignores the time of day', () => {
  for (const t of ['مراجعة أول الحصة', 'سو مراجعة للصف', 'نبدأ بمراجعة أول الحصة', 'أسئلة مراجعة']) assert.equal(parseWarmupAsk(t), true, t);
  for (const t of ['المراجعة', 'ابدأ المراجعة', 'مراجعة', 'راجع البطاقات']) assert.equal(parseWarmupAsk(t), false, `${t}: the notebook's review cards`);
  assert.equal(classKey('رياضيات الصف الخامس ٨:٠٠ الصبح'), 'رياضيات الصف الخامس');
  assert.equal(classKey('رياضيات الصف الخامس ١٠:٣٠ الظهر'), 'رياضيات الصف الخامس');
  assert.equal(classKey(''), 'عام');
});

test('Claude\'s curriculum tool reads the index and never guesses a missing unit', async () => {
  const ctx = { ui: async () => ({ ok: true }), run: async () => ({ ok: true }), sleep: async () => {}, askFirst: () => true };
  const tools = Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t]));
  const cur = tools.curriculum;
  assert.ok(cur);
  const one = JSON.parse((await cur.handler({ grade: 12, lesson: '5-3' })).content[0].text);
  assert.equal(one.lesson, '5-3 إيجاد ثابت التكامل');
  assert.equal(one.verified, true);
  const both = JSON.parse((await cur.handler({ unit: 5 })).content[0].text);
  assert.equal(both.length, 4, '5.13: grades 9, 10, 11 and 12 each have a unit 5');
  const byText = JSON.parse((await cur.handler({ text: 'الانحراف المعياري' })).content[0].text);
  assert.match(JSON.stringify(byText), /مقاييس التشتت/);
  assert.match((await cur.handler({ grade: 7, unit: 2 })).content[0].text, /لا تخمن/);
});
