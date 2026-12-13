// Khalfoun 3.28 «مسابقة خلفون»: the class game show (core/class-quiz.js, core/quiz-show.js,
// renderer/game-show.js) and the quiz_make / quiz_results tools.
import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createGameShow, pointsFor, cleanQuestions, mathsRound, LETTERS, ar } from '../src/core/class-quiz.js';
import { reactionFor, parseQuizCommand, quizKey } from '../src/core/quiz-show.js';
import { khalfounTools } from '../src/main/brain/tools.js';

const Q = [
  { q: 'كم ٣ × ٤؟', choices: ['٧', '١٢', '٣٤', '١٤'], answer: 1, why: ['جمع بدل ضرب', '', 'كتب الرقمين جنب بعض', 'غلطة في العد'], topic: 'الضرب' },
  { q: 'كم ١٠ − ٣؟', choices: ['٧', '١٣'], answer: 0 },
];

test('points: 1000 at once, 500 at the bell, a streak bonus up to 500, nothing when wrong', () => {
  assert.equal(pointsFor({ right: true, at: 0, seconds: 20 }), 1000);
  assert.equal(pointsFor({ right: true, at: 20000, seconds: 20 }), 500);
  assert.equal(pointsFor({ right: true, at: 99999, seconds: 20 }), 500);
  assert.equal(pointsFor({ right: true, at: 0, seconds: 20, streak: 2 }), 1200);
  assert.equal(pointsFor({ right: true, at: 0, seconds: 20, streak: 9 }), 1500);
  assert.equal(pointsFor({ right: false, at: 0, seconds: 20, streak: 3 }), 0);
});

test('the questions are cleaned: bad ones dropped, why padded to the choices, old format still works', () => {
  const c = cleanQuestions([...Q, { q: '', choices: ['a', 'b'], answer: 0 }, { q: 'x', choices: ['a'], answer: 0 }, { q: 'y', choices: ['a', 'b'], answer: 2 }]);
  assert.equal(c.length, 2);
  assert.deepEqual(c[1].why, ['', '']);
  assert.equal(c[0].topic, 'الضرب');
  assert.equal(createGameShow({ questions: [] }), null);
});

test('a team game: open, answers (one each, none late), lock, reveal, points, next, done', () => {
  const g = createGameShow({ questions: Q, teams: 3, seconds: 10 });
  assert.equal(g.state.mode, 'teams');
  assert.equal(g.answer(1, 1, 0).why, 'closed', 'no answers before the clock starts');
  assert.ok(g.open(1000));
  assert.equal(g.left(1000), 10);
  assert.equal(g.lastFive(1000), false);
  assert.equal(g.lastFive(7000), true);
  assert.deepEqual(g.answer(1, 1, 1000), { ok: true, all: false }); // right, instantly
  assert.equal(g.answer(1, 0, 2000).why, 'already');
  assert.equal(g.answer(9, 0, 2000).why, 'team');
  assert.equal(g.answer(2, 7, 2000).why, 'choice');
  assert.ok(g.answer(2, 2, 3000).ok); // wrong
  assert.equal(g.answer(3, 1, 12000).why, 'late');
  assert.equal(g.timeUp(11000), true);
  const r = g.reveal(11000);
  assert.deepEqual(r.picks, [0, 1, 1, 0]);
  assert.equal(r.total, 2); assert.equal(r.right, 1); assert.equal(r.percent, 50);
  assert.deepEqual(r.topWrong, { choice: 2, n: 1, why: 'كتب الرقمين جنب بعض' });
  assert.deepEqual(r.winners, [1]);
  assert.deepEqual(r.gained, [1000, 0, 0]);
  assert.equal(r.topic, 'الضرب');
  assert.equal(g.next(), true);
  g.open(20000);
  g.answer(1, 0, 20000); g.answer(2, 0, 25000);
  const all = g.answer(3, 0, 25000);
  assert.equal(all.all, true, 'everyone answered: the board can lock early');
  const r2 = g.reveal(25000);
  assert.equal(r2.gained[0], 1100, 'the second right answer in a row gets the streak bonus');
  assert.equal(r2.gained[1], 750);
  assert.equal(g.next(), 'done');
  const lb = g.leaderboard();
  assert.equal(lb[0].team, 1); assert.equal(lb[0].score, 2100); assert.equal(lb[0].right, 2);
  const res = g.results();
  assert.equal(res.asked, 2); assert.equal(res.done, true); assert.equal(res.average, 75);
  assert.equal(res.hardest[0].n, 1); assert.equal(res.hardest[0].topWrong, LETTERS[2]);
  assert.ok(!JSON.stringify(res).match(/أحمد|محمد/), 'class-level only');
});

test('hands mode: the teacher counts raised hands per answer', () => {
  const g = createGameShow({ questions: Q, teams: 0 });
  assert.equal(g.state.mode, 'hands');
  assert.equal(g.answer(1, 0, 0).why, 'hands');
  assert.equal(g.count(1, 5), false, 'not before the question opens');
  g.open(0);
  assert.ok(g.count(1, 18)); assert.ok(g.count(0, 4)); assert.ok(g.count(2, 6));
  assert.equal(g.count(1, 200), false);
  assert.equal(g.answered(), 28);
  const r = g.reveal(5000);
  assert.equal(r.percent, 64);
  assert.equal(r.topWrong.choice, 2);
  assert.deepEqual(g.leaderboard(), []);
  assert.deepEqual(g.results().leaderboard, []);
});

test('the offline maths round: 4 different choices, the right one marked, Arabic digits', () => {
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const round = mathsRound({ level: 2, n: 5, rng });
  assert.equal(round.length, 5);
  for (const q of round) {
    assert.equal(q.choices.length, 4);
    assert.equal(new Set(q.choices).size, 4);
    assert.ok(q.answer >= 0 && q.answer < 4);
    assert.match(q.choices.join(''), /^[٠-٩−-]+$/);
  }
  const g = createGameShow({ questions: round, teams: 2 });
  assert.ok(g, 'a maths round plays as a game show');
});

test('Khalfoun reacts to the class result, never with a name', () => {
  const rng = () => 0;
  const hi = reactionFor({ percent: 90, answer: 1 }, { rng });
  assert.equal(hi.emotion, 'excited'); assert.equal(hi.confetti, true); assert.match(hi.line, /٩٠٪/);
  const mid = reactionFor({ percent: 50, answer: 1, topWrong: { choice: 2, why: 'كتب الرقمين جنب بعض' } }, { rng });
  assert.equal(mid.gesture, 'nod'); assert.match(mid.line, /ج/); assert.match(mid.line, /الرقمين/); assert.equal(mid.offerExplain, true);
  const lo = reactionFor({ percent: 20, answer: 0, topWrong: { choice: 1, why: '' } }, { rng });
  assert.equal(lo.emotion, 'thinking'); assert.equal(lo.offerExplain, true);
  const none = reactionFor({ percent: null, answer: 3 }, { rng });
  assert.equal(none.gesture, 'shrug'); assert.match(none.line, /د/);
});

test('what the teacher says: only a class game starts the show; the solo game and Claude\'s quiz stay', () => {
  assert.deepEqual(parseQuizCommand('سو مسابقة فرق'), { op: 'start', teams: 2, subject: 'lesson', about: null, level: null });
  const three = parseQuizCommand('مسابقة رياضيات بين ثلاث فرق');
  assert.equal(three.teams, 3); assert.equal(three.subject, 'maths');
  const times = parseQuizCommand('مسابقة ضرب للفرق');
  assert.equal(times.subject, 'maths'); assert.equal(times.level, 3);
  assert.equal(parseQuizCommand('مسابقة فرق عن الكسور').about, 'الكسور');
  assert.equal(parseQuizCommand('مسابقة برفع الايد').teams, 0);
  assert.equal(parseQuizCommand('ابدأ مسابقة'), null, 'the one-child mental maths game');
  assert.equal(parseQuizCommand('سو مسابقة'), null);
  assert.equal(parseQuizCommand('مسابقة عن الكسور'), null, 'Claude makes it with quiz_make');
  assert.equal(parseQuizCommand('الفريق الثاني ب'), null, 'answers only while a game is open');
  const open = { open: true };
  assert.deepEqual(parseQuizCommand('الفريق الثاني ب', open), { op: 'answer', team: 2, choice: 1 });
  assert.deepEqual(parseQuizCommand('فريق ٣ ج', open), { op: 'answer', team: 3, choice: 2 });
  assert.deepEqual(parseQuizCommand('الازرق د', open), { op: 'answer', team: 2, choice: 3 });
  assert.deepEqual(parseQuizCommand('ب ١٢', open), { op: 'count', choice: 1, n: 12 });
  assert.equal(parseQuizCommand('التالي', open).op, 'next');
  assert.equal(parseQuizCommand('الترتيب', open).op, 'board');
  assert.equal(parseQuizCommand('وقف المسابقة', open).op, 'stop');
});

test('the keyboard: a team number, then its letter; Enter locks', () => {
  assert.deepEqual(quizKey('2', null, 3), { pending: 2 });
  assert.deepEqual(quizKey('b', 2, 3), { answer: { team: 2, choice: 1 } });
  assert.deepEqual(quizKey('ش', 1, 3), { answer: { team: 1, choice: 0 } });
  assert.equal(quizKey('5', null, 3), null, 'no team 5 in a 3-team game');
  assert.deepEqual(quizKey('Enter'), { lock: true });
  assert.equal(quizKey('x'), null);
});

test('the board on the class screen: start, answers, reveal, explain, podium (fake DOM)', async () => {
  const made = [];
  const node = (tag) => {
    const n = { tag, children: [], className: '', textContent: '', style: { setProperty() {} }, dataset: {}, listeners: {},
      append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, remove() { this.removed = true; },
      addEventListener(k, f) { this.listeners[k] = f; }, setAttribute() {}, focus() {}, classList: { add() {}, remove() {}, toggle() {} },
      querySelector() { return null; } };
    made.push(n); return n;
  };
  const prev = globalThis.document;
  globalThis.document = { createElement: node };
  const realSet = globalThis.setInterval; const realClear = globalThis.clearInterval;
  globalThis.setInterval = () => 1; globalThis.clearInterval = () => {};
  try {
    const { GameShowBoard } = await import('../src/renderer/game-show.js');
    let t = 0; const said = []; const explained = []; let done = null;
    const parent = node('div');
    const b = new GameShowBoard(parent, { now: () => t, say: (s) => said.push(s), sound() {}, celebrate() {}, react() {}, explain: (x) => explained.push(x), onDone: (r) => { done = r; }, calm: () => true });
    assert.ok(b.show({ title: 'الضرب', questions: Q, teams: 2, seconds: 10 }));
    assert.ok(b.open); assert.match(said[0], /فرق/);
    assert.ok(b.start());
    assert.ok(b.key('1')); assert.ok(b.key('a'));
    assert.ok(b.key('2')); assert.ok(b.key('c'));
    t = 11000; b.tick();
    assert.notEqual(b.g.phase, 'open', 'time up locks the answers');
    if (b.g.phase === 'locked') b.reveal();
    assert.equal(b.g.phase, 'revealed');
    assert.ok(b.partial().asked >= 1);
    b.close();
    assert.equal(b.open, false);
    assert.ok(done && done.asked === 1, 'closing mid-game still reports what the class did');
  } finally {
    globalThis.document = prev; globalThis.setInterval = realSet; globalThis.clearInterval = realClear;
  }
});

test('quiz_make takes the game-show options and stays backward compatible; quiz_results reads the class only', async () => {
  const ui = [];
  let results = null;
  const ctx = { ui: async (kind, p) => { ui.push([kind, p]); return kind === 'quiz_results' ? (results ? { ok: true, results } : { ok: false }) : { ok: true }; }, run: async () => ({ ok: true }), sleep: async () => {}, askFirst: () => true };
  const tools = Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t]));
  const mk = tools.quiz_make;
  const schema = z.object(mk.schema);
  assert.ok(schema.safeParse({ title: 'المعادلات', questions: [{ q: 'حل ٢س=٨', choices: ['٢', '٤', '٦'], answer: 1 }] }).success, 'the old form still validates');
  assert.ok(schema.safeParse({ mode: 'collect', teams: 4, seconds: 30, questions: [{ ...Q[0] }] }).success);
  assert.equal(schema.safeParse({ mode: 'collect', teams: 9, questions: [Q[1]] }).success, false);
  const r = await mk.handler({ mode: 'collect', teams: 3, questions: Q });
  assert.match(r.content[0].text, /٣|3/); assert.match(r.content[0].text, /فرق/);
  assert.equal(ui.at(-1)[0], 'quiz'); assert.equal(ui.at(-1)[1].mode, 'collect');
  assert.match((await mk.handler({ questions: Q })).content[0].text, /جوال المعلم/);
  const qr = tools.quiz_results;
  assert.ok(qr, 'quiz_results exists');
  assert.match((await qr.handler({})).content[0].text, /ما فيه نتائج/);
  const g = createGameShow({ questions: Q, teams: 2 }); g.open(0); g.answer(1, 1, 0); g.reveal(1); results = g.results();
  const out = JSON.parse((await qr.handler({})).content[0].text);
  assert.equal(out.asked, 1); assert.equal(out.average, 100);
  assert.equal(ar(12), '١٢');
});

test('the game tells the board its mode, teams, seconds and title (the board reads them directly)', () => {
  const g = createGameShow({ questions: Q, teams: 4, seconds: 15, title: 'الضرب' });
  assert.deepEqual([g.mode, g.teams, g.seconds, g.title], ['teams', 4, 15, 'الضرب']);
  const h = createGameShow({ questions: Q });
  assert.deepEqual([h.mode, h.teams, h.seconds], ['hands', 0, 20]);
});
