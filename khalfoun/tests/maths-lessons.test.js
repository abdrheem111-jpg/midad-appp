// Khalfoun 3.18: the maths lesson library. Templates x parameters give more than 1000 distinct
// lessons; every worked answer and every check answer is verified twice: by an independent JS
// check (core/maths-verify.js) and by the real SymPy engine (main/math/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { allLessons, TEMPLATES, curriculum, lessonById, searchLessons, randomLesson, findTopics, lessonScene, sayMaths, GRADE_NAMES } from '../src/core/maths-lessons.js';
import { checkItem, engineAgrees, engineRequest, readEngineAnswer, evalExpr } from '../src/core/maths-verify.js';
import { buildScene, SCENE_KINDS } from '../src/core/live-scenes.js';
import { MATHS_KINDS, buildMathsScene } from '../src/core/maths-scenes.js';
import { parseLessonRequest, gradeOf } from '../src/core/lesson-intents.js';
import { ANIMATIONS } from '../src/renderer/animations.js';
import { createMathEngine } from '../src/main/math/engine.js';

const L = allLessons();
const LATIN_DIGIT = /[0-9]/;

test('3.18 the library has more than 1000 lessons, all distinct', () => {
  assert.ok(L.length > 1000, `only ${L.length} lessons`);
  assert.equal(new Set(L.map((l) => l.id)).size, L.length, 'ids are unique');
  assert.equal(new Set(L.map((l) => `${l.grade}|${l.title}`)).size, L.length, 'titles are unique within a grade');
  const body = (l) => JSON.stringify([l.topic, l.scene, l.example, l.check.q, l.check.choices]);
  assert.equal(new Set(L.map(body)).size, L.length, 'no two lessons have the same content');
});

test('3.18 the curriculum covers grades 1 to 12 with Arabic topic names', () => {
  const c = curriculum();
  for (let g = 1; g <= 12; g += 1) {
    const grade = c.find((x) => x.grade === g);
    assert.ok(grade && grade.topics.length >= 2, `grade ${g} has topics`);
    assert.equal(grade.name, GRADE_NAMES[g]);
    for (const t of grade.topics) assert.match(t.name, /[؀-ۿ]/, `${t.id} has an Arabic name`);
  }
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length, 'template ids are unique');
  assert.ok(TEMPLATES.length >= 60);
  // every template contributes at least a handful of lessons
  for (const t of TEMPLATES) assert.ok(L.filter((l) => l.topic === t.id).length >= 5, `${t.id} has at least 5 lessons`);
});

test('3.18 every lesson builds a scene, and every scene kind is used', () => {
  const used = new Set();
  for (const l of L) {
    const sc = buildScene(l.scene.kind, l.scene.data, {});
    assert.equal(sc.ok, true, `${l.id}: ${sc.error}`);
    used.add(l.scene.kind);
  }
  for (const k of MATHS_KINDS) assert.ok(used.has(k), `kind ${k} is used by some lesson`);
  for (const k of MATHS_KINDS) assert.ok(SCENE_KINDS.includes(k));
});

test('3.18 every answer passes the independent check (worked example and check question)', () => {
  let n = 0;
  for (const l of L) {
    assert.ok(l.verify.length >= 1, `${l.id} has something to verify`);
    for (const item of l.verify) {
      const r = checkItem(item);
      assert.equal(r.ok, true, `${l.id}: ${JSON.stringify(item)} → ${r.why}`);
      n += 1;
    }
  }
  assert.ok(n >= L.length);
});

test('3.18 the independent check catches a wrong answer', () => {
  assert.equal(checkItem({ task: 'solve', expr: '2x + 3 = 11', expect: [4] }).ok, true);
  assert.equal(checkItem({ task: 'solve', expr: '2x + 3 = 11', expect: [5] }).ok, false);
  assert.equal(checkItem({ task: 'evaluate', expr: '7*8', expect: 56 }).ok, true);
  assert.equal(checkItem({ task: 'evaluate', expr: '7*8', expect: 54 }).ok, false);
  assert.equal(checkItem({ task: 'factor', expr: 'x^2 + 5x + 6', expect: '(x + 2)(x + 3)' }).ok, true);
  assert.equal(checkItem({ task: 'factor', expr: 'x^2 + 5x + 6', expect: '(x + 1)(x + 6)' }).ok, false);
  assert.equal(evalExpr('2x + 3', { x: 4 }), 11);
  assert.deepEqual(readEngineAnswer('x = -1 (جذر مكرر)'), [-1]);
});

test('3.18 every answer agrees with the real SymPy engine', { timeout: 300000 }, async () => {
  const e = createMathEngine();
  const items = L.flatMap((l) => l.verify.map((v) => [l.id, v]));
  const seen = new Map();
  let bad = [];
  try {
    for (const [id, item] of items) {
      const req = engineRequest(item);
      const key = `${req.task}|${req.expr}`;
      if (!seen.has(key)) seen.set(key, await e.solve(req.task, req.expr));
      const r = seen.get(key);
      if (!r.ok || !engineAgrees(item, r)) bad.push(`${id}: ${key} → ${r.ok ? r.answer : r.error}`);
      if (bad.length > 10) break;
    }
  } finally { e.close(); }
  assert.deepEqual(bad, [], 'every item agrees with SymPy');
});

test('3.18 check questions have four distinct choices and the right answer index', () => {
  for (const l of L) {
    const c = l.check;
    assert.equal(c.choices.length, 4, l.id);
    assert.equal(new Set(c.choices.map(String)).size, 4, `${l.id}: choices are distinct`);
    assert.ok(Number.isInteger(c.answer) && c.answer >= 0 && c.answer < 4, l.id);
    assert.ok(c.q && c.q.length > 2, `${l.id}: there is a question`);
  }
  // the right answer does not always sit in the same place
  const places = new Set(L.map((l) => l.check.answer));
  assert.equal(places.size, 4);
});

test('3.18 a lesson plays as intro → scene → worked lines → quiz → reveal, with a pause to guess', () => {
  for (const l of L) {
    const s = lessonScene(l, buildScene, {});
    assert.equal(s.ok, true, l.id);
    const ops = s.beats.map((b) => b.op);
    assert.equal(ops[0], 'intro');
    assert.deepEqual(ops.slice(-2), ['quiz', 'reveal']);
    assert.ok(ops.includes('worked'), l.id);
    assert.ok(s.beats.some((b) => b.ask && b.op !== 'quiz'), `${l.id}: the class is asked during the lesson`);
    assert.ok(s.beats.find((b) => b.op === 'quiz').ask, `${l.id}: the quiz asks`);
    for (const b of s.beats) {
      for (const a of [b.anim, b.react?.anim].filter(Boolean)) assert.ok(ANIMATIONS[a], `${l.id}: no animation «${a}»`);
      for (const t of [b.say, b.ask].filter(Boolean)) {
        assert.ok(!LATIN_DIGIT.test(t), `${l.id}: Latin digit in «${t}»`);
        assert.ok(t.length <= 140, `${l.id}: too long «${t}»`);
      }
      assert.ok(b.state, `${l.id}: every beat has a state`);
    }
    assert.ok(!LATIN_DIGIT.test(s.title), `${l.id}: Latin digit in the title «${s.title}»`);
  }
});

test('3.18 Latin digits are kept when the teacher chose them', () => {
  const s = lessonScene(lessonById('g8-pythagoras-01'), buildScene, { digits: 'latin' });
  assert.ok(s.beats.some((b) => /[0-9]/.test(b.say || '')));
  assert.equal(sayMaths('x = 3'), 'س = ٣');
});

test('3.18 every new scene kind asks the class, and calm mode drops the surprises', () => {
  const byKind = new Map();
  for (const l of L) if (MATHS_KINDS.includes(l.scene.kind) && !byKind.has(l.scene.kind)) byKind.set(l.scene.kind, l);
  for (const [kind, l] of byKind) {
    const lively = buildMathsScene(kind, l.scene.data, {});
    assert.equal(lively.ok, true, kind);
    assert.ok(lively.beats.some((b) => b.ask), `${kind} asks «وين يروح؟/كم الجواب؟»`);
    const calm = buildMathsScene(kind, l.scene.data, { calm: true });
    assert.ok(calm.beats.every((b) => !b.surprise), `${kind}: no surprises when calm`);
  }
  const surprising = L.filter((l) => buildScene(l.scene.kind, l.scene.data, {}).beats.some((b) => b.surprise));
  assert.ok(surprising.length > 100, 'plenty of lessons have a small surprise');
});

test('3.18 search by grade, topic and words; random picks within the topic', () => {
  const g7 = searchLessons({ grade: 7 });
  assert.ok(g7.length > 0 && g7.every((l) => l.grade === 7));
  const py = searchLessons({ text: 'نظرية فيثاغورس' });
  assert.ok(py.length > 0 && py[0].topic.includes('pyth'), py[0]?.topic);
  assert.ok(findTopics('الكسور').length > 0);
  const r1 = randomLesson({ text: 'الكسور', seed: 1 }); const r2 = randomLesson({ text: 'الكسور', seed: 2 });
  assert.ok(r1 && r2);
  assert.match(r1.topicName + r1.unit, /كسر|كسور/);
  assert.equal(lessonById('nope'), null);
  // a one-letter alias (ط) must not match every word that has the letter
  assert.deepEqual(searchLessons({ text: 'الطبخ' }), []);
  assert.deepEqual(searchLessons({ text: 'ملف وورد جديد' }), []);
  assert.ok(lessonById(L[0].id));
});

test('3.18 the teacher asks for lessons by voice', () => {
  assert.deepEqual(parseLessonRequest('وريني دروس الصف السابع'), { op: 'browse', grade: 7 });
  assert.equal(parseLessonRequest('وريني دروس الصف الحادي عشر').grade, 11);
  const o = parseLessonRequest('اشرح درس نظرية فيثاغورس');
  assert.equal(o.op, 'open'); assert.match(o.text, /فيثاغورس/);
  const r = parseLessonRequest('درس عشوائي في الكسور');
  assert.equal(r.op, 'random'); assert.match(r.text, /الكسور/);
  assert.equal(parseLessonRequest('اشرح الكسور بالخبز'), null, 'left to the 3.16 live explanation');
  assert.equal(parseLessonRequest('الدرس التالي', { lessonOpen: true })?.op, 'next');
  assert.equal(parseLessonRequest('كيف حالك'), null);
  assert.equal(gradeOf('الصف الثاني عشر'), 12);
  assert.equal(gradeOf('الصف الثاني'), 2);
});
