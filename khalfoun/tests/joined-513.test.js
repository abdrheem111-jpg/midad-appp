// 5.13: the lessons of grades 9 and 10 and «يتعلم من استعمالك» in one program. Each was tested alone; here is what
// has to hold when both are there: who answers a free question, what goes to Claude with it, what is drawn at once,
// and what is learned from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLearner } from '../src/main/learn/learner.js';
import { LESSON_ANSWERS } from '../src/core/lesson-answers.js';
import { rightWay } from '../src/core/right-way.js';
import { mindContext } from '../src/core/mind-context.js';
import { turnContext } from '../src/core/claude-persona.js';
import { road, NAMED, SESSION } from './orders-road.mjs';

const learner = async () => { let file = {}; const l = createLearner({ store: { read: async () => file, write: async (d) => { file = d; } }, bank: LESSON_ANSWERS, dev: 't' }); await l.load(); return l; };
/** His sentence on the page, then in the main process: who answers it, and what Claude is given. */
async function whole(t, opts = NAMED, l = null) {
  const w = road({ grade: 9 }); const did = await w.say(t, opts); const asked = w.asked.at(-1);
  if (!did.some((x) => x.startsWith('CLAUDE'))) return { by: did.join(' > ') || 'nothing', did };
  l ||= await learner(); const ctx = mindContext({ ...asked, via: asked?.via || 'voice' }); const own = await l.answer(t, ctx, {});
  return own ? { by: `himself ${own.kind}`, say: own.say, plan: own.plan, did } : { by: 'claude', hint: l.hint(t, ctx), turn: turnContext(ctx), did };
}

test('a free question of the two books goes to Claude with the idea of its lesson, never guessed and never tried as an order first', async () => {
  for (const t of ['أسطوانة مجوفة نصف قطرها الخارجي ٥ والداخلي ٣ وارتفاعها ١٠ كم حجم المادة', 'سيارة انخفضت قيمتها ١٥٪ كل سنة وسعرها ٨٠٠٠ كم تصير بعد ٣ سنوات', 'قطعنا من مخروط ارتفاعه ١٢ مخروط أصغر ارتفاعه ٤ كم نسبة حجم الباقي', 'مثلث أضلاعه ٧ و ٨ و ٩ كم أكبر زاوية فيه', 'دائرتين متشابهتين نسبة مساحتهم ٤ إلى ٩ كم نسبة أقطارهم']) {
    const r = await whole(t); assert.equal(r.by, 'claude', `${t}: ${r.by} ${r.say || ''}`); assert.ok(!r.did.some((x) => x.startsWith('PLAN')), t);
  }
  const r = await whole('سيارة انخفضت قيمتها ١٥٪ كل سنة وسعرها ٨٠٠٠ كم تصير بعد ٣ سنوات'); assert.match(r.turn, /درس الكتاب لسؤاله: التاسع، الفصل الثاني، درس 15-3/); assert.match(r.turn, /maths_lesson op=open grade=9 lesson=15-3/);
});
test('one voice on the way of explaining: the line on the scene and the move takes the way of the book lesson, unless his classes taught him another', async () => {
  const l = await learner(); const q = 'متى نستخدم جيب التمام'; const r = await whole(q, NAMED, l); assert.equal(r.by, 'claude');
  const book = /يناسبه الشرح [^(]*\(([a-z]+)\)/.exec(r.turn)?.[1]; assert.ok(book); assert.match(r.hint, new RegExp(`الأنسب لهالسؤال: [^(]*\\(${book}\\)`));
});
test('a short sum and a question he learned are said here; an equation is solved by the engine; a lesson by name opens at once', async () => {
  assert.match((await whole('كم ٢٠% من ٣٥٠')).by, /himself sum/); assert.match((await whole('ليش نقلب الإشارة لما نقسم على سالب')).by, /himself answer/);
  assert.match((await whole('حل ٣س - ٧ = ١١')).by, /^MATH/); assert.match((await whole('اشرح قانون الجيب')).by, /^BOOK g10-sine-rule/); assert.match((await whole('درس ٤-٢ تاسع')).by, /^BOOK/);
});
test('an equation alone in class, without his name, is the teacher talking to his pupils', async () => {
  for (const t of ['٢س زائد ٣ يساوي ١١', '٣س تربيع يساوي ٤٨']) assert.doesNotMatch((await whole(t, SESSION)).by, /MATH|himself/, t);
  assert.match((await whole('٢س زائد ٣ يساوي ١١')).by, /^MATH/);
});
test('what he draws at once is what was named: an enlargement is not «تطابق», a square is not a cube root', () => {
  for (const t of ['ارسم لهم تطابق المثلثات', 'وريهم حالات التطابق', 'ارسم لهم مساحة متوازي الأضلاع', 'وريهم الجذر التكعيبي', 'ارسم لهم ضرب قوسين', 'ارسم لهم العامل المشترك', 'وريهم المضاعف المشترك الأصغر', 'ارسم لهم الوسيط', 'وريهم المدى الربيعي', 'ارسم مخطط الصندوق', 'ارسم لهم مدرج تكراري', 'وريهم ميل المنحنى عند نقطة', 'ارسم لهم تقاطع مستقيم ومنحنى', 'وريهم قسمة الكسور', 'ارسم لهم جمع المتجهات', 'وريهم التماثل الدوراني', 'ارسم لهم احتمال حدثين', 'ارسم بيتزا مقسمه ثمان قطع وبين زاويه القطعه']) { const w = rightWay(t); assert.ok(!w?.sure && !w?.step, `${t}: ${JSON.stringify(w?.step)}`); }
  for (const t of ['ارسم لهم تشابه المثلثات', 'وريهم الجذر التربيعي', 'ارسم لهم المتوسط', 'وريهم الميل', 'ارسم لهم نظرية فيثاغورس', 'كبر المثلث بمعامل ٣ من نقطة الأصل', 'ارسم بيتزا وبين زاوية القطعة']) assert.ok(rightWay(t)?.sure, t);
});
test('a lesson shown on the numbers of one question is not learned as the show of another day', async () => {
  const l = await learner(); const show = (op) => [{ name: 'maths_lesson', input: { op, ...(op === 'mine' ? { answer: '7' } : { grade: 10, lesson: '13-3' }) }, ok: true }];
  assert.equal(await l.learn({ text: 'ليش قانون جيب التمام صحيح', reply: 'شوفوا الارتفاع.', steps: show('mine'), ctx: { via: 'typed' } }), null);
  assert.ok((await l.learn({ text: 'ليش قانون جيب التمام صحيح', reply: 'شوفوا الارتفاع.', steps: show('open'), ctx: { via: 'typed' } }))?.entry.plan.length);
});
