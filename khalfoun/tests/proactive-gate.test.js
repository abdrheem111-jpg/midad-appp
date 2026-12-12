// 3.20 knowing when to act: the dial (ساكت / يقترح / ينفذ), a new exercise or slide that stays,
// a calm moment, cooldowns that grow when ignored, never while the teacher speaks, and the
// choices ordered by what this teacher picks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ProactiveGate, noticeOf, chipAnswer, proactivityOf, OPTIONS } from '../src/core/proactive-gate.js';
import { buildScreenState } from '../src/core/screen-state.js';
import { TEXTBOOK_OCR, SLIDE_TEXT } from './fixtures/screen-pages.js';

const page = buildScreenState({ ocr: TEXTBOOK_OCR });
const slide = (index = 3) => buildScreenState({ app: 'powerpnt', slide: { index, count: 9 }, text: SLIDE_TEXT });
function clocked(mode = 'suggest', o = {}) {
  let t = 100000;
  const g = new ProactiveGate({ mode: () => mode, now: () => t, ...o });
  return { g, at: (ms) => { t += ms; return t; } };
}

test('the dial: unknown values fall back to «يقترح»', () => {
  assert.equal(proactivityOf('silent'), 'silent');
  assert.equal(proactivityOf(undefined), 'suggest');
  assert.equal(proactivityOf('loud'), 'suggest');
});

test('a new exercise on the page is noticed; one already offered is not', () => {
  const n = noticeOf(page);
  assert.equal(n.target.id, 'q1');
  assert.equal(noticeOf(page, new Set([n.key])).target.id, 'q2');
  assert.equal(noticeOf(slide()).target.kind, 'slide');
});

test('يقترح: after the exercise stays and the teacher is quiet, one chip with three choices', () => {
  const { g, at } = clocked();
  g.screen(page);
  assert.equal(g.tick(), null, 'not at once: it must stay on the screen');
  at(2000);
  const c = g.tick();
  assert.equal(c.type, 'chip');
  assert.equal(c.target.id, 'q1');
  assert.deepEqual(c.options.map((o) => o.label), ['أشرح السؤال ١؟', 'أحلّه خطوة خطوة؟', 'أسوي سؤال شبيه؟']);
  assert.match(c.options[0].say, /on_screen.*q1/);
  assert.equal(g.tick(), null, 'one chip at a time');
});

test('never while the teacher speaks, and only after a calm moment', () => {
  const { g, at } = clocked();
  g.screen(page); at(2000);
  assert.equal(g.tick({ speaking: true }), null);
  g.teacherSpoke(at(0));
  at(1000);
  assert.equal(g.tick(), null, 'he just spoke');
  assert.equal(g.tick({ busy: true }), null);
  at(3000);
  assert.equal(g.tick().type, 'chip');
});

test('ساكت: nothing ever; ينفذ: the first choice is done by itself', () => {
  const s = clocked('silent');
  s.g.screen(page); s.at(5000);
  assert.equal(s.g.tick(), null);
  const a = clocked('act');
  a.g.screen(slide()); a.at(5000);
  const d = a.g.tick();
  assert.equal(d.type, 'act');
  assert.equal(d.option.id, 'explain');
  assert.match(d.option.say, /الشريحة/);
});

test('cooldowns: no second offer within the cooldown, longer after offers that were ignored; a seen thing is not offered again', () => {
  const { g, at } = clocked('suggest', { cooldownMs: 60000 });
  g.screen(page); at(2000);
  assert.ok(g.tick());
  g.feedback(null); // ignored
  assert.equal(g.stats.streak, 1);
  g.screen(page); at(2000);
  assert.equal(g.pending.target.id, 'q2', 'the next exercise waits');
  at(60000);
  assert.equal(g.tick(), null, 'after one ignore the wait doubles');
  at(61000);
  assert.ok(g.tick());
  g.feedback('explain');
  assert.equal(g.stats.streak, 0);
  // the same slide again is not offered twice in 20 minutes
  const s = clocked();
  s.g.screen(slide(5)); s.at(2000); s.g.tick(); s.g.feedback(null);
  s.at(10 * 60000); s.g.screen(slide(5)); s.at(2000);
  assert.equal(s.g.tick(), null);
});

test('the teacher\'s own request handles it: no chip for what he already asked about', () => {
  const { g, at } = clocked();
  const p = g.screen(page);
  g.handled(p.key);
  g.screen(page); at(2000);
  assert.equal(g.tick().target.id, 'q2');
});

test('learning: a teacher who always picks «سؤال شبيه» sees it first; the counts survive a restart', () => {
  const { g, at } = clocked('suggest', { cooldownMs: 0 });
  for (let i = 0; i < 6; i += 1) {
    g.seen.clear();
    g.screen(page); at(2000);
    const c = g.tick();
    assert.ok(c, `offer ${i}`);
    g.feedback('similar');
  }
  assert.equal(g.rank('exercise')[0].id, 'similar');
  const again = new ProactiveGate({ stats: JSON.parse(JSON.stringify(g.toJSON())) });
  assert.equal(again.rank('exercise')[0].id, 'similar');
  assert.equal(new ProactiveGate({ stats: { kinds: { exercise: { bogus: { shown: 5 } } }, streak: 'x' } }).stats.streak, 0);
  assert.equal(OPTIONS.exercise.length, 4);
});

test('answering the chip by voice', () => {
  const ids = ['explain', 'steps', 'similar'];
  assert.equal(chipAnswer('الثاني', ids), 'steps');
  assert.equal(chipAnswer('يا خلفون اشرحه', ids), 'explain');
  assert.equal(chipAnswer('سؤال شبيه', ids), 'similar');
  assert.equal(chipAnswer('لا شكراً', ids), 'dismiss');
  assert.equal(chipAnswer('اقرأه', ids), null, 'not one of the choices shown');
  assert.equal(chipAnswer('افتح الحاسبة', ids), null);
});

// Found by the Windows real-use check (3.20): during dictation a chip appeared for the words just
// typed into Notepad, and the teacher's «خلاص» (end dictation) was taken as «no thanks» to the
// chip, so dictation stayed on and the next commands were typed into the page.
test('while dictating, the chip never takes the teacher\'s words, and no chip is offered', () => {
  const ids = ['explain', 'steps', 'similar'];
  assert.equal(chipAnswer('خلاص', ids, { dictating: true }), 'yield', '«خلاص» belongs to dictation');
  assert.equal(chipAnswer('الثاني', ids, { dictating: true }), 'yield');
  assert.equal(chipAnswer('خلاص', ids), 'yield', '«خلاص» also ends a voice session: the chip goes, the sentence goes on');
  const { g, at } = clocked('suggest');
  g.screen(page);
  at(20000);
  assert.equal(g.tick({ busy: true }), null, 'dictation counts as busy: nothing is offered');
});

// Found by the Windows real-use check (3.20.1): a chip was open when the teacher said «سكرها» to close
// Notepad; the chip took it as «no thanks», and Notepad stayed open.
test('a command that sounds like «no» is never swallowed by the chip', () => {
  const ids = ['explain', 'steps', 'similar'];
  for (const w of ['سكرها', 'يا خلفون سكرها', 'سكره', 'اقفلها', 'وقف', 'بس']) assert.equal(chipAnswer(w, ids), 'yield', w);
  for (const w of ['لا', 'لا شكرا', 'مو الحين', 'بعدين']) assert.equal(chipAnswer(w, ids), 'dismiss', w);
});
