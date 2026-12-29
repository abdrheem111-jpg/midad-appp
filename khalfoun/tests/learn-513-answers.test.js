// 5.13 «يتعلم من استعمالك»: which answers are kept, and that a wrong one never stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnswerMemory, keepable, openNumbers, saysWrong, saysKeep, parseTeach, parseReview, AGAIN_MS, RENEW_MS, WRONG_MS } from '../src/core/answer-memory.js';

const clock = (t = 1e12) => { const c = { t, now: () => c.t }; return c; };
const Q = 'خلفون ليش ما نقسم على صفر';
const A = '[happy] لأن القسمة توزيع، وما نقدر نوزع على لا أحد.';

test('a question of any day is kept', () => { assert.equal(keepable({ text: Q, reply: A }).ok, true); });
test('«قبل» is a word of maths here, not of the day', () => {
  assert.equal(keepable({ text: 'ليش نضرب قبل ما نجمع في ترتيب العمليات', reply: 'لأن الضرب جمع متكرر، فنخلصه أول ثم نجمع.' }).ok, true);
});
test('«هالطرف» is a word of the equation, not of the screen', () => {
  assert.equal(keepable({ text: 'ليش لما ننقل العدد من هالطرف للطرف الثاني تتغير اشارته', reply: 'لأننا نطرح نفس العدد من الطرفين، فيختفي هني ويطلع هناك بالعكس.' }).ok, true);
});
test('what hangs on the day, the screen or a pupil is not kept', () => {
  assert.equal(keepable({ text: 'ليش سالم طلع جواب المعادله غلط', reply: 'لأنه نسى الإشارة السالبة في أول خطوة.', names: ['سالم الحارثي'] }).ok, false);
  assert.equal(keepable({ text: 'ليش هذي المعادله ما لها حل', reply: 'لأن الطرفين ما يتساووا أبداً مهما كانت قيمة س.' }).ok, false);
  assert.equal(keepable({ text: 'ايش واجب المتباينات اليوم', reply: 'التمارين في آخر الدرس عن المتباينات.' }).ok, false);
});
test('a fraction said in words is not taken as a wrong sum', () => {
  assert.notDeepEqual(openNumbers('نص في نص يساوي ربع'), ['wrong']);
  assert.notDeepEqual(openNumbers('يعني نص ضرب نص يساوي ربع'), ['wrong']);
});
test('a wrong sum is caught, a true one is vouched for', () => {
  assert.deepEqual(openNumbers('ستة على ثلاثة يساوي أربعة'), ['wrong']);
  assert.deepEqual(openNumbers('ستة على ثلاثة يساوي اثنين'), []);
});

test('asked again in other words, he answers himself and says it in other words the third time', () => {
  const c = clock(); const m = new AnswerMemory({}, c);
  m.keep({ text: Q, reply: A });
  c.t += AGAIN_MS + 1;
  const f = m.find('الطالب يسأل ليش ما ينفع نقسم على الصفر');
  assert.equal(f.say, A); m.used(f.entry, f.say, Q);
  c.t += AGAIN_MS + 1; f.entry.says.push({ t: 'جرب توزع خمس تمرات على لا أحد!', by: 'review', n: 0 });
  assert.equal(m.find(Q).say, 'جرب توزع خمس تمرات على لا أحد!');
});
test('asked again at once means they did not get it: the live mind explains', () => {
  const c = clock(); const m = new AnswerMemory({}, c); m.keep({ text: Q, reply: A });
  c.t += AGAIN_MS + 1; const f = m.find(Q); m.used(f.entry, f.say, Q);
  c.t += 20000; assert.equal(m.find(Q).why, 'again');
});
test('«لا غلط» forgets the answer just said, and it does not come back from the other PC', () => {
  const c = clock(); const m = new AnswerMemory({}, c); m.keep({ text: Q, reply: A });
  const other = JSON.parse(JSON.stringify(m.toJSON().entries));
  c.t += AGAIN_MS + 1; const f = m.find(Q); m.used(f.entry, f.say, Q);
  c.t += WRONG_MS - 1; const w = m.wrong();
  assert.equal(w.mine, true); assert.equal(m.find(Q).entry, null);
  m.merge(other); assert.equal(m.find(Q).entry, null);
});
test('an answer with a number nobody proved waits, and the proof lets it out', () => {
  const c = clock(); const m = new AnswerMemory({}, c);
  m.keep({ text: 'ليش القطر يساوي ضعف نصف القطر', reply: 'لو نصف القطر ٣ يصير القطر ٦ لأنه رايح وجاي.' });
  const e = m.live()[0]; assert.equal(e.state, 'held'); assert.equal(m.find('ليش القطر يساوي ضعف نصف القطر').why, 'waits for its check');
  m.applyReview([{ id: e.id, ok: true, same: null, ways: [], again: [], checks: ['3*2 = 6'] }], () => true);
  assert.ok(m.find('ليش القطر يساوي ضعف نصف القطر').entry);
});
test('the second look throws out what is wrong and teaches him other ways to ask it', () => {
  const c = clock(); const m = new AnswerMemory({}, c); m.keep({ text: Q, reply: A });
  const id = m.live()[0].id;
  m.applyReview([{ id, ok: true, same: null, ways: ['ايش يمنعنا نقسم على صفر'], again: ['ما يصير نوزع على لا أحد، فالقسمة ما لها معنى.'], checks: [] }]);
  c.t += 1000; assert.equal(m.live()[0].says.length, 2);
  m.applyReview([{ id, ok: false, same: null, ways: [], again: [], checks: [] }]);
  assert.equal(m.find(Q).entry, null);
});
test('his own words win over Claude\'s and stay', () => {
  const c = clock(); const m = new AnswerMemory({}, c); m.keep({ text: Q, reply: A });
  const t = parseTeach('خلفون إذا سألوك ليش ما نقسم على صفر قول: جرب اقسم كيكة على ولا واحد');
  assert.ok(m.teach(t.q, t.a)); m.keep({ text: Q, reply: 'لأن ما فيه عدد نضربه في صفر ويطلع لنا العدد.' });
  assert.equal(m.find(Q).say, 'جرب اقسم كيكة على ولا واحد');
});
test('after a term it is asked again once; his own words are not', () => {
  const c = clock(); const m = new AnswerMemory({}, c); m.keep({ text: Q, reply: A }); c.t += RENEW_MS + 1;
  assert.equal(m.find(Q).why, 'old'); m.approve(m.live()[0].id); assert.ok(m.find(Q).entry);
});
test('two PCs that learned different answers end with both', () => {
  const c = clock(); const a = new AnswerMemory({}, c); const b = new AnswerMemory({}, c);
  a.keep({ text: Q, reply: A }); b.keep({ text: 'ايش الفرق بين المعادلة والعبارة الجبرية', reply: 'المعادلة فيها يساوي، والعبارة ما فيها.' });
  a.merge(b.toJSON().entries); b.merge(a.toJSON().entries);
  assert.equal(a.live().length, 2); assert.equal(b.live().length, 2);
});
test('what he says about an answer', () => {
  assert.ok(saysWrong('لا غلط')); assert.ok(saysWrong('خلفون جوابك مب صح')); assert.ok(!saysWrong('ليش هذا غلط')); assert.ok(!saysWrong('غلطت في الإشارة أنا'));
  assert.ok(saysKeep('خلفون احفظ هالجواب')); assert.ok(!saysKeep('احفظ الملف'));
});
test('a second look that is not JSON changes nothing', () => { assert.equal(parseReview('ما فهمت'), null); assert.equal(parseReview('{"items": 3}'), null); });
test('talk around a question he learned changes nothing; a word that may change it does', () => {
  const m = new AnswerMemory({}, { now: () => 1e12 }); m.keep({ text: 'خلفون ليش أي عدد أس صفر يساوي واحد', reply: 'لأننا نقسم العدد على نفسه.' });
  for (const t of ['واحد من الشباب مستغرب ليش 5 أس صفر يساوي واحد ممكن توضح له السبب', 'عندي طالب يقول ليش العدد اسس صفر يطلع واحد']) assert.match(m.find(t).say || t, /على نفسه/);
  assert.equal(m.find('ليش أي عدد أس صفر ما يساوي صفر').entry, null); assert.equal(m.find('متى العدد أس صفر يكون غير معرف').entry, null);
  m.keep({ text: 'ايش هو المتوسط', reply: 'نجمع ونقسم على العدد.' }); assert.equal(m.find('ايش هو المتوسط المتحرك').entry, null); assert.equal(m.find('ايش أصل كلمة المتوسط').entry, null);
});

test('he teaches an answer in any words, maths or not, and gets exactly his words back', () => {
  const c = clock();
  for (const [teach, say, ...asks] of [
    ['إذا سألتك عن سر الأسس قل الأس يعد كم مرة نضرب', 'الأس يعد كم مرة نضرب', 'وش سر الأسس', 'ايش سر الاسس خلفون'],
    ['خلفون إذا سألوك من صممك قول: الأستاذ شاهر', 'الأستاذ شاهر', 'من صممك', 'خلفون من اللي صممك', 'طالب يسأل من صممك'],
    ['إذا سألك طالب ليش ندرس الجبر قل له عشان ما يغلبك المجهول', 'عشان ما يغلبك المجهول', 'ليش ندرس الجبر'],
    ['إذا سألتك عن الصفر قل: عدد زوجي وله هيبته', 'عدد زوجي وله هيبته', 'ايش هو الصفر'],
    ['لو سألوك من أحسن معلم رد عليهم: شاهر', 'شاهر', 'خلفون من أحسن معلم'],
    ['إذا قلت لك شعار الصف قول رياضيات بلا خوف', 'رياضيات بلا خوف', 'شعار الصف'],
  ]) { const m = new AnswerMemory({}, c); const t = parseTeach(teach); assert.ok(t, teach); assert.ok(m.teach(t.q, t.a), teach); for (const q of asks) { const f = m.find(q); assert.equal(f.say, say, q); m.used(f.entry, f.say, q); } assert.equal(m.find('من صمم البرنامج هذا').entry, null); }
  const m = new AnswerMemory({}, c); const cut = parseTeach('إذا سألوك من صممك قول لأن'); assert.ok(!cut || !m.teach(cut.q, cut.a), 'a sentence cut in the middle is not learned');
});
test('what he taught him outside maths, or with a pupil in it, stays on this PC', () => {
  const m = new AnswerMemory({}, clock()); m.teach('من أشطر واحد', 'مازن طبعاً'); m.teach('ليش ما نقسم على صفر', 'اسأل سالم، أمس شرحها', { names: ['سالم الحارثي'] }); m.teach('ليش سالب في سالب موجب', 'عكس العكس يرجعك');
  assert.equal(m.toJSON().entries.length, 3); assert.deepEqual(m.toCloud().entries.map((e) => e.says[0].t), ['عكس العكس يرجعك']);
  const again = new AnswerMemory(JSON.parse(JSON.stringify(m.toJSON()))); assert.equal(again.toCloud().entries.length, 1); for (const e of again.live()) again.forget(e.id);
  assert.ok(!/اشطر|مازن|سالم/.test(JSON.stringify(again.toCloud())));
});
