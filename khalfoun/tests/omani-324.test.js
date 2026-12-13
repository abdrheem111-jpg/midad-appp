// 3.24 «روح عُمانية»: the persona block, the room's feel, oaths and dialect in the voice, and
// lesson words a voice used to read wrong.
import test from 'node:test';
import assert from 'node:assert/strict';
import { personalityBlock, classAddress } from '../src/core/persona-v2.js';
import { personaPrompt, turnContext } from '../src/core/claude-persona.js';
import { Vibe, openerOf, periodPhase, moodOf, momentFromSign, doneLine, DONE_LINES } from '../src/core/vibe.js';
import { omaniVoice, speechHygiene } from '../src/core/style-guard.js';
import { spokenExtras, omaniMoney, countNoun } from '../src/core/spoken-extras.js';
import { prepareForTTS } from '../src/core/voice-text.js';

test('the persona block comes first and keeps the old instructions after it', () => {
  const p = personaPrompt({});
  assert.ok(p.startsWith('<شخصية_خلفون>'));
  for (const tag of ['<كيف_تتكلم>', '<اقرا_الجو>', '<الضحك>', '<الدين_والعادات>', '<التنويع>', '<أمثلة>']) assert.ok(p.includes(tag), tag);
  assert.match(p, /أنت «خلفون»: شخصية كرتونية عُمانية/);
  assert.match(p, /\[happy\]/);
});

test('the teacher is addressed as they chose, and the class is never guessed from names', () => {
  assert.match(personalityBlock({ teacherTitle: 'أستاذة' }), /أبشري/);
  assert.doesNotMatch(personalityBlock({ teacherTitle: 'أستاذ' }), /أبشري/);
  assert.equal(classAddress('boys'), 'يا شباب');
  assert.equal(classAddress('girls'), 'يا بنات');
  assert.equal(classAddress('anything'), 'يا أبطال');
  assert.match(personalityBlock({ classGender: 'girls' }), /يا بنات/);
  // a bad setting falls back safely; a name can't carry markup into the prompt
  assert.doesNotMatch(personalityBlock({ teacherTitle: 'دكتور', teacherName: '<x>]' }), /<x>|دكتور/);
});

test('humour and stage shape the block', () => {
  assert.match(personalityBlock({ humor: 0 }), /لا تمزح من عندك أبداً/);
  assert.match(personalityBlock({ humor: 2 }), /يحب الضحك/);
  assert.match(personalityBlock({ stage: 'post' }), /١٠ إلى ١٢/);
  assert.match(personalityBlock({ kidsMode: true }), /١ إلى ٤/);
  assert.match(personaPrompt({ humor: 0 }), /هادئ/);
});

test('«والله» is not an oath that backs a fact, and no oath by anything else', () => {
  const b = personalityBlock({});
  assert.match(b, /هلا والله/);
  assert.match(b, /لا تقولها عشان تأكد معلومة/);
  assert.match(b, /لا تحلف بغير الله/);
});

test('the room line: openers, jokes left, tempo, the lesson phase', () => {
  let now = new Date(2026, 11, 13, 9, 0).getTime();
  const v = new Vibe({ now: () => now, humor: 1 });
  v.lesson(now);
  v.noteReply('[happy] حاضر، تم.');
  v.noteReply('[laughing] هههه حلوة');
  assert.deepEqual(v.recentOpeners(), ['حاضر', 'هههه']);
  assert.equal(v.humorLeft(), 2);
  for (let i = 0; i < 3; i++) { v.noteAsk(now); now += 10_000; }
  const line = v.line(now);
  assert.match(line, /الصبح/);
  assert.match(line, /بداية الحصة/);
  assert.match(line, /مستعجل/);
  assert.match(line, /ميزانية الضحك ٢|ميزانية الضحك 2/);
  assert.match(line, /بدايات استعملتها توها: حاضر/);
  assert.ok(line.length <= 250);
  now += 3 * 60_000;
  assert.doesNotMatch(v.line(now), /مستعجل/);
});

test('a new lesson resets the jokes and the moments, not the openers', () => {
  const v = new Vibe({ now: () => 0, humor: 0 });
  v.noteReply('[laughing] يا سلام');
  v.noteMoment('مريم حلت سؤال ١ صح');
  assert.equal(v.humorLeft(), 0);
  v.lesson(0);
  assert.equal(v.humorLeft(), 1);
  assert.deepEqual(v.moments, []);
  assert.deepEqual(v.recentOpeners(), ['يا']);
});

test('the room line goes in front of the sentence', () => {
  const c = turnContext({ now: new Date(2026, 11, 13, 10, 0), vibe: 'الصبح · رايق' });
  assert.match(c, /\[الجو: الصبح · رايق\]/);
  assert.doesNotMatch(turnContext({ now: new Date(2026, 11, 13, 10, 0) }), /الجو/);
  // brackets inside the vibe can't close the context early
  assert.doesNotMatch(turnContext({ vibe: 'a] [b' }), /a\] \[b/);
});

test('openers, phases and moods', () => {
  assert.equal(openerOf('[happy] [gesture:wave] هلا والله يا أستاذ'), 'هلا والله');
  assert.equal(openerOf('[proud] كفو!'), 'كفو');
  assert.equal(openerOf(''), '');
  assert.equal(periodPhase(2), 'بداية الحصة');
  assert.equal(periodPhase(20), 'نص الحصة');
  assert.match(periodPhase(37), /آخر الحصة/);
  assert.equal(periodPhase(-1), '');
  assert.equal(moodOf('بسرعة افتح الملف'), 'hurry');
  assert.equal(moodOf('يا الله شو صار في الشاشة علقت'), 'tense');
  assert.equal(moodOf('اسكتوا شوي'), 'scolding');
  assert.equal(moodOf('افتح الوورد'), '');
});

test('only praise with a name becomes a moment; a mistake never does', () => {
  assert.equal(momentFromSign({ name: 'excellent', text: 'أحسنت يا مريم' }), 'انمدح: أحسنت يا مريم');
  assert.equal(momentFromSign({ name: 'wrong', text: 'سالم' }), null);
  assert.equal(momentFromSign({ name: 'try_again', text: 'سالم' }), null);
  assert.equal(momentFromSign({ name: 'star' }), null);
});

test('a habit done at once is answered with a line not used just now', () => {
  const line = doneLine(['تم', 'حاضر', 'سويتها', 'جاهز', 'خلاص', 'هذا', 'تمام'], () => 0);
  assert.equal(line, '[happy] أبشر.');
  assert.ok(DONE_LINES.includes(doneLine([], () => 0.99)));
  assert.ok(DONE_LINES.includes(doneLine(DONE_LINES.map(openerOf), () => 0.5)), 'all used: any line still comes');
});

test('the voice: «والله» only as a greeting or in surprise, no oaths, Omani words', () => {
  assert.equal(omaniVoice('هلا والله يا أستاذ'), 'هلا والله يا أستاذ');
  assert.equal(omaniVoice('لا والله؟! صدق؟'), 'لا والله؟! صدق؟');
  assert.equal(omaniVoice('والله الجواب صحيح'), 'صدق الجواب صحيح');
  assert.equal(omaniVoice('أقسم بالله إنها صح'), 'إنها صح');
  assert.equal(omaniVoice('وربي، حلوة'), 'حلوة');
  assert.equal(omaniVoice('هلا والله! هلا والله'), 'هلا والله! هلا');
  assert.equal(omaniVoice('وش تبي؟ مو مشكلة، وايد زين'), 'شو تبا؟ مب مشكلة، واجد زين');
  assert.equal(omaniVoice('الموضوع موجود'), 'الموضوع موجود', 'only whole words');
  assert.equal(speechHygiene('همم، والله ما أدري'), 'صدق ما أدري');
});

test('Omani money and counts', () => {
  assert.equal(omaniMoney('2', '500'), 'ريالين وخمس مئة بيسة');
  assert.equal(omaniMoney('0', '100'), 'مئة بيسة');
  assert.equal(omaniMoney('1', '0'), 'ريال واحد');
  assert.equal(countNoun(5, 'دقيقة', { two: 'دقيقتين', fem: true, plural: 'دقايق' }), 'خمس دقايق');
  assert.equal(spokenExtras('السعر 2.500 ر.ع'), 'السعر ريالين وخمس مئة بيسة');
  assert.equal(spokenExtras('٣٫٢٥٠ ريال عماني'), 'ثلاثة ريالات ومئتين وخمسين بيسة');
});

test('lesson words read right', () => {
  const say = (t) => prepareForTTS(t);
  assert.equal(say('الحصة تبدأ 9:45 وتخلص 10:20'), 'الحِصَّة تبدأ عشرة إلا ربع وتخلص عشرة وثلث');
  assert.equal(say('8:40'), 'تسعة إلا ثلث');
  assert.equal(say('النسبة 3:4'), 'النسبة ثلاثة إلى أربعة');
  assert.equal(say('باي 3.14159'), 'باي ثلاثة فاصلة واحد أربعة واحد خمسة تسعة');
  assert.equal(say('الحرارة 40 °م'), 'الحرارة أربعين درجة مئوية');
  assert.equal(say('السرعة 60 كم/س'), 'السرعة ستين كيلومتر في الساعة');
  assert.equal(say('|−5| = 5'), 'القيمة المطلقة للعدد سالب خمسة يساوي خمسة');
  assert.match(say('(س + 2)² = 25'), /الكل تربيع/);
  assert.match(say('3(س+2) = 12'), /ثلاثة في قوس سين زائد اثنين/);
  assert.equal(say('√(16) = 4'), 'جذر ستة عشر يساوي أربعة');
  assert.match(say('√(س+1)'), /جذر القوس/);
  assert.equal(say('∴ س = 3'), 'إذن سين يساوي ثلاثة');
  assert.equal(say('الصف 7 الوحدة 3'), 'الصف السابع الوحدة الثالثة');
  assert.equal(say('صف 7'), 'صف سبعة', 'no «ال», no ordinal');
  assert.equal(say('عندنا 2 دقيقة و 5 معادلات و 5 حيوانات'), 'عندنا دقيقتين و خمس معادلات و خمسة حيوانات');
  assert.equal(say('1. افتحوا الكتاب\n2. حلوا السؤال'), 'أولا، افتحوا الكتاب\nثانيا، حلوا السؤال');
  assert.equal(say('3 - 2 = 1'), 'ثلاثة ناقص اثنين يساوي واحد', 'a sum at the start of a line is not a list');
  assert.equal(say('H2O و CO2'), 'إتش تُو أو و سي أو تُو');
  assert.equal(say('١٢٬٥٠٠ طالب'), 'اثنا عشر ألف وخمس مئة طالب');
});

test('«قطر» is a diameter only next to a shape; otherwise the country', () => {
  assert.equal(prepareForTTS('نصف قطرها 3 سم'), 'نصف قُطْرها ثلاثة سنتيمتر');
  assert.equal(prepareForTTS('قطر الدائرة 10'), 'قُطْر الدائرة عشرة');
  assert.equal(prepareForTTS('مباراة عمان وقطر'), 'مباراة عُمَان وقطر');
});
