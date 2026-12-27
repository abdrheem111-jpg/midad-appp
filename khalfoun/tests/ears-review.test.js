// The review of 5.12, his ears: the whole real page in a room (fixtures/ears-page.mjs), sound in, what he does out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage, run } from './fixtures/ears-page.mjs';
import { withoutOwnWords } from '../src/core/own-echo.js';
import { isStopWords, quietsHim, turnHoldMs } from '../src/core/turn-taking.js';
import { isOrderBefore, orderToHim, toSomeoneElse } from '../src/core/for-him.js';
import { findWakeWord } from '../src/core/wake.js';
import { cleanHeard } from '../src/core/heard-fix.js';
import { commandKind } from '../src/core/turn-gate.js';

// Claude: he answers what is for him, and says nothing to what is for the pupils
const CLASS = ['شباب افتحوا الكتاب صفحة ثلاثة وأربعين', 'من يعرف كيف نحل هالمسألة', 'أحمد قوم اكتب الحل على السبورة', 'لا هذا غلط شوف الإشارة', 'أحسنت يا سالم', 'اللي ورا اسكتوا شوي', 'نطرح ثلاثة من الطرفين', 'كم الناتج يا محمد', 'انقلوا السؤال في الدفتر', 'صح', 'كم الساعة الحين', 'خلونا نراجع درس أمس', 'ليش ضربنا في سالب واحد', 'حلوا التمرين الثاني لحالكم', 'تعال هنا يا أحمد', 'الواجب صفحة عشرين'];
let slow = 0; // how long Claude thinks
let fails = ''; // why he cannot
const p = await openPage({ claude: true, voice: true, mind: (t) => fails ? [{ error: fails }] : [{ wait: slow }, { text: CLASS.includes(t) ? '[quiet]' : 'أبشر، هذا هو.' }] });
const { k } = p;
const later = (ms, f) => setTimeout(f, ms);
/** In an open session, nothing said, nothing waiting. */
const inSession = async () => { await p.reset(); k.startSession(); };

// ---------------------------------------------------------------- whose words are these: his or the teacher's (EARS-2, 5, 6, CHECK-EV-2)
for (const [who, level, echo] of [['a loud teacher', 0.2, 0.02], ['a softer teacher', 0.03, 0.02], ['headphones, no echo', 0.05, 0]]) {
  test(`EARS-2: Khalfoun starts to speak over a running sentence (${who}): the whole sentence is still taken`, async () => {
    await inSession(); p.echo = echo;
    // his echo was learned from the lines before this one
    k.turn.barge.kNoRef = 0.03; k.turn.barge.learnedNoRefMs = 5000;
    later(900, () => k.voiceOut.speak('لحظة، خلني أشوف.'));
    await p.says('اكتب في أول سطر عنوان الدرس نظرية فيثاغورس', { level, after: 4000 });
    assert.deepEqual(p.take().asked, ['اكتب في أول سطر عنوان الدرس نظرية فيثاغورس']);
  });
}

test('EARS-2: a sentence that begins with his own echo is still started again when the teacher takes over', async () => {
  await inSession(); p.echo = 0.02; k.turn.barge.kNoRef = 0.02; k.turn.barge.learnedNoRefMs = 5000;
  k.voiceOut.speak('نطرح ثلاثة من الطرفين وبعدين نقسم على اثنين ونشوف الجواب مع بعض يا شباب.');
  await p.room(3000);
  await p.says('اختار طالب من القائمة', { level: 0.3, after: 4000 });
  assert.ok(p.notes.some((n) => /^barge-in: voice/.test(n)), 'he stopped');
  assert.match(p.notes.filter((n) => /^heard «/.test(n)).at(-1), /طالب من القائمة/);
});

for (const [asks, answer] of [['قبل لا أسوي حذف الملف، أكمل؟', 'كمل'], ['أكيد تبغى الجدول، صح؟', 'صح'], ['متأكد أطفي الجهاز؟ قول نعم أو لا.', 'لا'], ['تقصد السؤال الثالث ولا الشكل؟', 'الشكل']]) {
  for (const gap of [250, 700]) {
    test(`EARS-5: «${asks}», and ${gap} ms after his last word the teacher answers «${answer}»`, async () => {
      await inSession(); p.echo = 0.02;
      k.voiceOut.speak(asks);
      const n = asks.match(/[\p{L}\p{N}]+/gu).length;
      await p.room(100 + (n - 1) * 420 + 400 + 150 + gap); // to the end of the last word, and the gap
      p.notes.length = 0;
      await p.says(answer, { after: 1500 });
      assert.ok(p.notes.some((x) => x.startsWith(`heard «${answer}»`)), p.notes.join('\n'));
    });
  }
}

test('EARS-5: his own «أكمل؟» coming back while he talks is still not an answer', async () => {
  await inSession(); p.echo = 0.02; p.notes.length = 0;
  k.voiceOut.speak('قبل لا أسوي حذف الملف، أكمل؟');
  await p.room(5000);
  assert.equal(p.notes.some((x) => x.startsWith('heard «')), false, p.notes.join('\n'));
});

const LINE = 'نطرح ثلاثة من الطرفين وبعدين نقسم على اثنين ونشوف الجواب مع بعض يا شباب خطوة خطوة.';
for (const [room, level, echo] of [['quiet speakers or headphones', 0.05, 0], ['his echo, the teacher only half again as loud', 0.03, 0.02]]) {
  for (const word of ['خلاص', 'اسكت', 'وقف خلاص', 'يا خلفون', 'يا خلفون خلاص']) {
    test(`EARS-6: «${word}» said over him makes him quiet (${room})`, async () => {
      for (const inside of [true, false]) {
        await p.reset(); if (inside) k.startSession();
        p.echo = echo; k.turn.barge.begin(); k.turn.barge.kNoRef = echo || 0.05; k.turn.barge.learnedNoRefMs = 5000;
        k.voiceOut.speak(LINE);
        await p.room(2200); // (CHECK-EV-2: his echo and the teacher's word are one sentence for the ear)
        assert.equal(k.voiceOut.speaking, true);
        await p.says(word, { level, after: 1000 });
        // («يا خلفون» alone: he is quiet, then answers the call)
        assert.equal(k.voiceOut.speaking && p.said.at(-1) === LINE, false, `${inside ? 'in' : 'outside'} a session he goes on talking`);
      }
    });
  }
}

test('EARS-6: an order with his name said over him: he is quiet, and does it', async () => {
  await p.reset(); p.echo = 0; k.voiceOut.speak(LINE);
  await p.room(1500);
  await p.says('يا خلفون اشرح لهم الكسور', { level: 0.05, after: 3000 });
  assert.equal(k.voiceOut.speaking, false);
  assert.deepEqual(p.take().asked, ['اشرح لهم الكسور']);
});

test('EARS-6: a pupil’s «بس», and his own words with خلاص and his name in them, do not stop him', async () => {
  await inSession(); p.echo = 0.02; k.turn.barge.kNoRef = 0.03; k.turn.barge.learnedNoRefMs = 5000;
  k.voiceOut.speak(LINE);
  await p.room(1500); await p.says('بس', { level: 0.02, after: 700 });
  assert.equal(k.voiceOut.speaking, true, '«بس» still needs the loudness of the teacher');
  await p.reset(); p.echo = 0.02;
  const own = 'إذا خلصتوا قولوا خلاص يا خلفون وقف المؤقت. وأنا خلفون أسمعكم يا شباب.';
  k.voiceOut.speak(own);
  for (let i = 0; i < 14; i += 1) { await p.room(300); assert.equal(k.voiceOut.speaking, true, `he stopped himself after ${i * 300} ms`); }
});

// ---------------------------------------------------------------- his name after the order, in the middle of it, or only about him (EARS-3, 4, 13)
/** What he takes a sentence for: null (not for him), or the words after his name. */
const takes = (t) => { const h = findWakeWord(cleanHeard(t), { isOrder: isOrderBefore, toOthers: toSomeoneElse }); return h.found ? h.rest : null; };
test('EARS-3: an order that ends with his bare name is that order; «يخلفون» is his name said fast', () => {
  for (const [t, rest] of [['وقف خلفون', 'وقف'], ['خلاص خلفون', 'خلاص'], ['اسكت خلفون', 'اسكت'], ['بس خلفون', 'بس'], ['شكرا خلفون', 'شكرا'], ['كمل خلفون', 'كمل'], ['التالي خلفون', 'التالي'], ['وقف يخلفون', 'وقف'], ['افتح الحاسبة يخلفون', 'افتح الحاسبة'], ['افتح الحاسبة خلفون', 'افتح الحاسبة'],
    ['اختار طالب خلفون', 'اختار طالب'], ['وقف يا خلفون', 'وقف'], ['هلا خلفون', ''], ['خلفون', ''], ['يا خلفون', ''], ['طيب خلفون افتح الحاسبة', 'افتح الحاسبة']]) assert.equal(takes(t), rest, t);
  for (const t of ['وقف يخلفون', 'اسكت يخلفون']) { assert.equal(commandKind(t), 'stop', t); assert.equal(isStopWords(t), true, t); }
});
test('EARS-4: his name in the middle of an order: all of the order', () => {
  for (const [t, rest] of [['افتح الوورد يا خلفون واكتب فيه الدرس', 'افتح الوورد واكتب فيه الدرس'], ['افتح الآلة الحاسبة يا خلفون بسرعة', 'افتح الآلة الحاسبة بسرعة'], ['كبر الشاشة يا خلفون شوي', 'كبر الشاشة شوي'],
    ['احسب لي 25 في 4 يا خلفون كم يطلع', 'احسب لي 25 في 4 كم يطلع'], ['ارسم لي مثلث يا خلفون وحط عليه الزوايا', 'ارسم لي مثلث وحط عليه الزوايا'],
    // not an order before it: only what comes after, as before
    ['لو سمحت يا خلفون افتح الحاسبة', 'افتح الحاسبة'], ['ممكن يا خلفون تفتح المتصفح', 'تفتح المتصفح'], ['خلاص يا خلفون افتح الوورد', 'افتح الوورد'], ['افتح الحاسبة يا خلفون لو سمحت', 'افتح الحاسبة'],
    // he says it again after his name: once
    ['افتح الوورد يا خلفون افتح الإكسل', 'افتح الإكسل']]) assert.equal(takes(t), rest, t);
});
test('EARS-13: talk about him to the class does not wake him', () => {
  for (const t of ['الطلاب يحبون خلفون', 'الحين خلفون بيشرح لكم الدرس', 'شوفوا خلفون كيف يرسم', 'سمعتوا خلفون', 'هذا خلفون', 'مين خلفون', 'اسألوا خلفون', 'سكتوا خلونا نسمع خلفون', 'من يعرف جواب سؤال خلفون', 'خلفون غلطان يا شباب', 'خلفوه في الإدارة', 'الناس يخلفون']) assert.equal(takes(t), null, t);
});
test('EARS-3, 4, 13 on the whole page', async () => {
  await inSession(); await p.says('شكرا خلفون'); assert.equal(k.inSession, false, '«شكرا خلفون» ends the session');
  await inSession(); slow = 8000; await p.says('اشرح لهم الكسور', { after: 1500 }); assert.equal(k.mind.busy, true); await p.says('وقف خلفون'); assert.equal(k.mind.busy, false, '«وقف خلفون» stops the job'); slow = 0;
  await p.reset(); await p.says('افتح الوورد يا خلفون واكتب فيه الدرس', { after: 2000 }); assert.deepEqual(p.take().asked, ['افتح الوورد واكتب فيه الدرس']);
  await p.reset(); await p.says('الطلاب يحبون خلفون', { after: 2000 }); assert.deepEqual(p.take(), { shown: [], said: [], asked: [] }); assert.equal(k.inSession, false);
  await p.says('خلاص خلفون', { after: 2000 }); assert.equal(k.inSession, false, '«خلاص» does not begin a session');
});

// ---------------------------------------------------------------- his boards are up: he hears the words he himself asks for (CLASS-1)
test('CLASS-1: a contest is run by voice', async () => {
  await inSession(); await p.says('مسابقة رياضيات بين ثلاث فرق', { after: 9000 });
  assert.equal(k.gameShow.open, true); assert.equal(k.gameShow.g.phase, 'ready');
  await p.says('ابدأ', { after: 1500 }); assert.equal(k.gameShow.g.phase, 'open', '«ابدأ»');
  await p.says('الفريق الثاني ب', { after: 1500 }); assert.equal(k.gameShow.g.state.answers.size, 1, '«الفريق الثاني ب»');
  await p.says('يا خلفون وقف المسابقة', { after: 1500 }); assert.equal(k.gameShow.open, false, '«وقف المسابقة»');
});
test('CLASS-1: raised hands: «ب ١٢», the very words he tells the teacher to say', async () => {
  await inSession(); await p.says('مسابقة رياضيات برفع الإيد', { after: 9000 }); await p.says('ابدأ'); await p.room(31000);
  await p.says('ب ١٢'); assert.deepEqual([...k.gameShow.g.state.counts], [0, 12, 0, 0]); k.gameShow.close();
});
test('CLASS-1: the yellow countdown is cancelled with «لا», the quiz board and the move mode hear him, and so does the phone’s button', async () => {
  await inSession(); window.__softAnswers = [];
  p.b._emit({ type: 'soft-confirm', id: 1, text: 'أسكر الوورد', seconds: 3 }); await p.room(300); assert.equal(k.safety.counting, true);
  await p.says('لا', { after: 1000 }); assert.equal(k.safety.counting, false); await run(5000); assert.deepEqual(window.__softAnswers.map((x) => x.ok), [false], 'it was not done');
  k.board.setMoving(true); assert.equal(k.board.moving, true); await p.says('خلاص التحريك'); assert.equal(k.board.moving, false);
  p.b._emit({ type: 'inbox-act', kind: 'quiz', action: 'show', data: { title: 'م', questions: [{ q: '٢+٢', choices: ['٣', '٤'], answer: 1 }, { q: '٣+٢', choices: ['٣', '٥'], answer: 1 }] } }); await p.room(500);
  p.take(); await p.says('التالي'); assert.deepEqual(p.take().shown, ['الجواب ب: ٤'], '«التالي» on the quiz board');
  const n = p.transcribed.length; p.b._emit({ type: 'phone-say', wav: new Uint8Array(3200) }); await run(500); assert.equal(p.transcribed.length, n + 1, 'the phone’s button');
  document.dispatchEvent(new p.Ev('keydown', { key: 'Escape' })); await run(100);
});
test('CLASS-1: with the settings open he still takes nothing for an order', async () => {
  await inSession(); k.hear('افتح اعداداتك', { typed: true }); await run(300); assert.equal(p.$('settings').hidden, false); p.take();
  await p.says('اختار طالب'); assert.deepEqual(p.take(), { shown: [], said: [], asked: [] }); p.$('st-close').click(); await run(300);
});

// ---------------------------------------------------------------- words that end an order (EARS-11)
test('EARS-11: «عطني مثال بعد», «كمان», «مثلا» are whole orders: done at once, not glued to what he tells a pupil', async () => {
  for (const t of ['عطني مثال بعد', 'عطه نجمة كمان', 'سؤال ثاني مثلا']) assert.equal(turnHoldMs(t), 0, t);
  for (const t of ['افتح الحاسبة و', 'اكتب الجواب على', 'ابغاك تحل السؤال بس']) assert.ok(turnHoldMs(t) > 0, t);
  await inSession(); await p.says('عطني مثال بعد', { after: 1000 }); assert.deepEqual(p.take().asked, ['عطني مثال بعد']); await p.room(4000); // (he answers)
  await p.says('امسح السؤال الأول بس', { after: 1000 }); assert.deepEqual(p.take().asked, [], '«بس»: the rest may be coming');
  await p.room(2500); assert.deepEqual(p.take().asked, ['امسح السؤال الأول بس'], '…but it is an order as it stands: one wait, not two'); await p.room(4000);
  await p.says('افتح', { after: 4000 }); assert.deepEqual(p.take().asked, [], 'half an order still waits twice'); await p.says('الوورد', { after: 1000 }); assert.deepEqual(p.take().asked, ['افتح الوورد']);
});

// ---------------------------------------------------------------- a slow line (EARS-8)
test('EARS-8: an order cut short by a slow line is read again whole before it is done; cut again, it is not done', async () => {
  await inSession(); p.cut = 3; p.transcribed.length = 0;
  await p.says('امسح السؤال الأول بس وخل الباقي', { after: 2000 }); assert.deepEqual(p.take().asked, ['امسح السؤال الأول بس وخل الباقي']);
  assert.equal(p.transcribed.length, 1);
  p.cutAgain = 3; await p.says('يا خلفون اكتب السؤال الثاني بس وخل الباقي', { after: 2000 });
  const got = p.take(); assert.deepEqual(got.asked, []); assert.ok(got.shown.some((t) => t.includes('عيدها')), 'he says that it did not come whole');
  await p.says('اكتب السؤال الثالث بس وخل الباقي', { after: 2000 }); assert.deepEqual(p.take(), { shown: [], said: [], asked: [] }, 'without his name it may be for the class: nothing');
  await p.reset(); p.cut = 5; await p.says('يا خلفون امسح السؤال الأول بس وخل الباقي', { after: 2000 }); assert.deepEqual(p.take().asked, ['امسح السؤال الأول بس وخل الباقي'], 'and outside a session');
  await p.reset(); k.startSession(); p.cut = 1; p.cutAgain = 1; slow = 8000; await p.says('يا خلفون', { after: 900 }); p.cut = 0; await p.says('اشرح لهم الكسور', { after: 1000 }); assert.equal(k.mind.busy, true);
  p.cut = 1; await p.says('وقف', { after: 900 }); assert.equal(k.mind.busy, false, 'a stop never waits'); slow = 0; p.cut = 0; p.cutAgain = 0;
});
test('EARS-8: when his name cannot be heard he says so, once; a check skipped because another was running does not count', async () => {
  const live = p.b.stt.streamStart; p.b.stt.streamStart = async () => ({ ok: false });
  const says = async (error) => { p.earAnswers = { ok: false, error }; for (let i = 0; i < 4; i += 1) await p.says('يا خلفون'); return p.take().shown.filter((t) => t.includes('ما أقدر أسمع ندائي')).length; };
  await p.reset(); assert.equal(await says('busy'), 0); assert.equal(await says('late'), 1); assert.equal(await says('late'), 0);
  p.b.stt.streamStart = live;
});

// ---------------------------------------------------------------- a session is for him, not for the class (EARS-7, ORDERS-10, CHECK-EV-1)
test('EARS-7: one «يا خلفون», then only talk to the pupils: the session closes by itself', async () => {
  await p.reset(); await p.says('يا خلفون اشرح لهم الكسور', { after: 5000 });
  assert.equal(k.inSession, true);
  let i = 0;
  for (let min = 0; min < 6; min += 0.5) { await p.says(CLASS[i % CLASS.length], { after: 3000 }); i += 1; await run(30000 - 3000 - 2400); }
  assert.equal(k.inSession, false, 'after six minutes without one word to him');
  p.take(); await p.says(CLASS[0], { after: 3000 }); assert.deepEqual(p.take(), { shown: [], said: [], asked: [] }, 'and the class is not sent to Claude any more');
});

test('EARS-7: a teacher who goes on working with him keeps the session, without his name', async () => {
  await p.reset(); await p.says('يا خلفون اشرح لهم الكسور', { after: 5000 });
  for (const order of ['وريني مثال ثاني', 'مؤقت دقيقة', 'اختار طالب', 'ارسم مكعب طوله ٤', 'سو لي ورقة عمل']) {
    await run(3.5 * 60000); await p.says(CLASS[1], { after: 3000 });
    assert.equal(k.inSession, true, `before «${order}»`);
    await p.says(order, { after: 6000 });
  }
  await run(3.5 * 60000); assert.equal(k.inSession, true);
  k.solidView.close(); await run(20000);
});

test('EARS-7: outside a session, talk to the class right after an answer does not keep his ear open sentence after sentence', async () => {
  await p.reset(); k.hear('اشرح لهم الكسور', { typed: true }); await p.room(3000); p.take();
  for (const t of CLASS.slice(0, 8)) await p.says(t, { after: 3000 });
  assert.ok(p.take().asked.length <= 2, 'only what came in the nine seconds after his answer');
});

test('CHECK-EV-1: after a sentence to the pupils he says nothing, not even «لحظة…»; an order by name still gets it', async () => {
  await inSession(); slow = 1500; p.take();
  for (const t of CLASS.slice(0, 8)) await p.says(t, { after: 4000 });
  const got = p.take();
  assert.deepEqual([got.said, got.shown], [[], []]);
  await p.says('يا خلفون اشرح لهم الكسور', { after: 4000 });
  assert.ok(p.take().said.length >= 1, 'he says something while he thinks, then the answer');
  k.endSession('test'); k.hear('اشرح لهم الجذور', { typed: true }); await p.room(4000); p.take(); // a follow-up without a session is the same
  await p.says(CLASS[1], { after: 4000 }); const after = p.take(); slow = 0;
  assert.deepEqual([after.said, after.shown], [[], []]);
});

test('EARS-7: the end of a session by itself is shown, never said over the lesson', async () => {
  await inSession(); const rng = k.brain.rng; k.brain.rng = () => 0; await run(5.1 * 60000); k.brain.rng = rng;
  const got = p.take();
  assert.equal(k.inSession, false); assert.ok(got.shown.some((t) => t.includes('نادني')), got.shown.join('|')); assert.deepEqual(got.said, []);
});

test('CLASS-13: called by name in a session, he always answers, also when Claude cannot and his own rules do not know the words', async () => {
  const ASK = 'يا خلفون اشرح لهم الفرق بين المحيط والمساحة';
  for (const why of ['limit', 'offline', 'failed']) {
    await inSession(); fails = why; k.mind.limitSaidAt = 0; k.mind.slowSaidAt = 0;
    for (let i = 0; i < 2; i += 1) { p.take(); await p.says(ASK, { after: 9000 }); const { shown } = p.take(); assert.ok(shown.some((t) => /Claude|كلود|العقل/.test(t)), `${why}, time ${i + 1}: ${JSON.stringify(shown)}`); }
    p.take(); await p.says('اشرح لهم الفرق بين المحيط والمساحة', { after: 9000 }); assert.deepEqual(p.take().shown, [], 'without his name it may be for the class: nothing');
  }
  fails = ''; await inSession(); window.__mindLoggedIn = false; await k.mind.refresh(); assert.equal(Boolean(k.mind.on), false); p.take();
  await p.says(ASK, { after: 5000 }); assert.equal(p.take().shown.length, 1, 'Claude off: one line');
  window.__mindLoggedIn = true; await k.mind.refresh(); assert.equal(Boolean(k.mind.on), true);
});

test('EARS-7: what his local rules know and still is not for him', () => {
  for (const t of ['أحسنت يا سالم', 'صح', 'لا', 'طيب', 'كم الساعة', 'اكتب الجواب يا فهد', 'امسح السبورة يا علي', 'تعال هنا يا أحمد', 'انقلوا السؤال', 'يا شباب افتحوا الكتاب', 'هدوء']) assert.equal(orderToHim(t), false, t);
  for (const t of ['مؤقت خمس دقايق', 'اختار طالب', 'افتح الحاسبة يا خلفون', 'نجمة لأحمد', 'وقف المؤقت', 'امسح الشاشة']) assert.equal(orderToHim(t), true, t);
  for (const t of ['اشرح لهم الكسور', 'وريني مثال ثاني', 'كمل', 'كبرها', 'اكتب نظرية فيثاغورس في وسط الصفحة']) assert.equal(toSomeoneElse(t), false, t);
});

test('CHECK-EV-2: a «خلاص» at the end of his echo is the teacher’s; a broken last word of his is still his', () => {
  const said = 'نطرح ثلاثة من الطرفين وبعدين نقسم على اثنين';
  for (const [heard, left] of [['نطرح ثلاثة من الطرفين خلاص', 'خلاص'], ['نطرح ثلاثة من الطرفين وبعدين اسكت', 'اسكت'], [`${said} خلاص خلفون`, 'خلاص خلفون'], ['ثلاثة من الطرفين وبعدين يا خلفون', 'يا خلفون'], ['نطرح ثلاثة من الطرفين وبعد', ''], [said, '']]) assert.equal(withoutOwnWords(heard, said), left, heard);
});

test('EARS-6: at no moment of his own lines would his echo make him quiet, heard well or with every third word broken', () => {
  const lines = ['إذا تبي تعرف كم باقي من الوقت، قول لي: يا خلفون شغل المؤقت خمس دقايق.', 'خلاص يا شباب، بس قبل لا نوقف نشوف الخطوة الأخيرة مع بعض.', 'بس كذا خلصنا. وقف القلم.', 'أنا خلفون، ولما تقول خلاص أسكت على طول.', 'نطرح خمسة من الطرفين، وبعدين نقسم على اثنين.'];
  for (const line of lines) {
    const w = line.match(/[\p{L}\p{N}]+/gu);
    for (const broken of [false, true]) for (let from = 0; from < w.length; from += 1) for (let to = from + 1; to <= w.length; to += 1) {
      const heard = w.slice(from, to).map((x, i) => (broken && i % 3 === 1 && x.length > 3 ? x.slice(1) : x)).join(' ');
      assert.equal(quietsHim(withoutOwnWords(heard, w.slice(Math.max(0, from - 2), to).join(' '))), '', `«${heard}» of «${line}»`);
    }
  }
  // seen 27 December: he was saying «قول لي: يا خلفون شغل المؤقت», and it came back as «الواو اللي يخلفون شغل المؤقت»:
  // while he says his own name himself, a name that soft is his
  const his = 'إذا تبي تعرف كم باقي من الوقت قول لي يا خلفون شغل المؤقت';
  assert.equal(quietsHim(withoutOwnWords('الواو اللي يخلفون شغل المؤقت', his), his), '');
  assert.equal(quietsHim('يا خلفون افتح', 'نطرح ثلاثة من الطرفين'), 'name'); assert.equal(quietsHim('خلاص', his), 'stop');
  assert.deepEqual(['خلاص', 'اسكت يا خلفون', 'وقف', 'يا خلفون', 'ثلاثة يا خلفون افتح', 'بس', 'وقف المؤقت', 'الطلاب يحبون خلفون', ''].map((t) => quietsHim(t)), ['stop', 'stop', 'stop', 'name', 'name', '', '', '', '']);
});
