// A corpus of realistic sentences: polite and dialect forms, typos, and the
// kind of mistakes speech recognition makes. Each line is
// [sentence, intent, expected slots (subset)].
import test from 'node:test';
import assert from 'node:assert/strict';
import { recognize } from '../src/core/intents.js';

const CORPUS = [
  // ---- heard on the teacher's PC with version 1.1 (Azure ar-OM), and the Word tests
  ['افتتاح المستند الفارغ', 'key', { key: 'new_file' }],
  ['افتح المستند الفارغ', 'key', { key: 'new_file' }],
  ['أريدك تكتب اللي أقوله', 'dictate', {}],
  ['هل تشوف الملف اللي قدامك؟', 'see', { source: 'screen' }],
  ['ما تدور على الشاشة؟', 'see', { source: 'screen' }],
  ['تصور الشاشة', 'screenshot', {}],
  ['اريدك تحل ذي المعادلة اللي مكتوبة توه هنا قدامك', 'see', { op: 'solve', source: 'screen' }],
  ['ما تشوف المسلق اللي قدامك يربح لها', 'see', { source: 'screen' }],
  ['حط دايرة على المحدد', 'office_circle', {}],
  ['ارسم دائرة حمراء حول الكلام المحدد', 'office_circle', {}],
  ['حوط المحدد', 'office_circle', {}],
  // Khalfoun 2 live test: «settings» opened Windows' settings; Khalfoun's own have their words
  ['افتح اعداداتك', 'open_settings', {}],
  ['افتح اعدادات الجهاز', 'open', { app: 'settings' }],
  // ---- opening apps, many ways
  ['افتح الحاسبة', 'open', { app: 'calculator' }],
  ['افتح لي الحاسبه لو سمحت', 'open', { app: 'calculator' }],
  ['ممكن تفتح الحاسبة', 'open', { app: 'calculator' }],
  ['تقدر تفتح لي الحاسبة؟', 'open', { app: 'calculator' }],
  ['ابغاك تفتح الحاسبة', 'open', { app: 'calculator' }],
  ['خلفون فج الحاسبة', 'open', { app: 'calculator' }],
  ['يا خلفون الله يخليك افتح الحاسبة بسرعة', 'open', { app: 'calculator' }],
  ['فتح لي الحاسبة', 'open', { app: 'calculator' }],
  ['افتحلي الآلة الحاسبة', 'open', { app: 'calculator' }],
  ['افتح الحاسيه', 'open', { app: 'calculator' }], // typo
  ['افنح الحاسبة', 'open', { app: 'calculator' }], // typo in the verb
  ['إفتح الحاسبة.', 'open', { app: 'calculator' }],
  ['شغل الحاسبة', 'open', { app: 'calculator' }],
  ['أبي الحاسبة', 'open', { app: 'calculator' }],
  ['ابغى المفكرة', 'open', { app: 'notepad' }],
  ['افتح النوت باد', 'open', { app: 'notepad' }],
  ['افتح المفكره يا الغالي', 'open', { app: 'notepad' }],
  ['افتح المتصفخ', 'open', { app: 'browser' }], // typo
  ['افتح كروم', 'open', { app: 'browser' }],
  ['افتح جوجل كروم', 'open', { app: 'browser' }],
  ['وديني يوتيوب', 'open', { app: 'youtube' }],
  ['شغل اليوتيوب', 'open', { app: 'youtube' }],
  ['افتح الواتس', 'open', { app: 'whatsapp' }],
  ['افتح الوتساب', 'open', { app: 'whatsapp' }], // typo
  ['افتح الوورد', 'open', { app: 'word' }],
  ['افتح برنامج الوورد', 'open', { app: 'word' }],
  ['افتح الاكسل', 'open', { app: 'excel' }],
  ['افتح الباوربوينت', 'open', { app: 'powerpoint' }],
  ['افتح مجلد التنزيلات', 'open', { app: 'downloads' }],
  ['افتح التحميلات', 'open', { app: 'downloads' }],
  ['افتح الصور', 'open', { app: 'pictures' }],
  ['افتح الرسام', 'open', { app: 'paint' }],
  ['افتح الملفات', 'open', { app: 'explorer' }],
  ['افتح اعدادات الجهاز', 'open', { app: 'settings' }],
  ['خلنا نفتح الحاسبة', 'open', { app: 'calculator' }],
  ['الحين افتح الحاسبة', 'open', { app: 'calculator' }],

  ['خذني لليوتيوب', 'open', { app: 'youtube' }],
  ['افتح سطح المكتب', 'open', { app: 'desktop' }],
  ['طيب افتح الحاسبة', 'open', { app: 'calculator' }],

  // ---- closing
  ['قفل الحاسبه', 'close', { app: 'calculator' }],
  ['صك الوورد', 'close', { app: 'word' }],
  ['سكر الحاسبة', 'close', { app: 'calculator' }],
  ['سكر المفكره', 'close', { app: 'notepad' }],
  ['اقفل الوورد', 'close', { app: 'word' }],
  ['طفي الحاسبة', 'close', { app: 'calculator' }],
  ['بند المتصفح', 'close', { app: 'browser' }],

  // ---- search
  ['دور لي عن صلاة الجمعة', 'search', { query: 'صلاة الجمعة', engine: 'google' }],
  ['دورلي على مطاعم في مسقط', 'search', { query: 'مطاعم في مسقط' }],
  ['ابحث عن الطقس في صلالة', 'search', { query: 'الطقس في صلالة' }],
  ['ممكن تدور لي عن وصفة عرسية', 'search', { query: 'وصفة عرسية' }],
  ['دور في اليوتيوب عن أناشيد أطفال', 'search', { query: 'أناشيد أطفال', engine: 'youtube' }],
  ['دور على شيلات في يوتيوب', 'search', { query: 'شيلات', engine: 'youtube' }],
  ['فتش عن جدول الامتحانات', 'search', { query: 'جدول الامتحانات' }],
  ['ابحت عن الطقس', 'search', { query: 'الطقس' }], // speech error ث→ت

  // ---- typing
  ['اكتب السلام عليكم', 'type_text', { text: 'السلام عليكم' }],
  ['اكتب لي صباح الخير يا أستاذ', 'type_text', { text: 'صباح الخير يا أستاذ' }],
  ['ممكن تكتب لي شكرا جزيلا', 'type_text', { text: 'شكرا جزيلا' }],
  ['اكتب هذا الكلام: الواجب يوم الأحد', 'type_text', { text: 'الواجب يوم الأحد' }],
  ['اكتب في البي دي اف تم التصحيح', 'pdf_write', { text: 'تم التصحيح' }],

  // ---- volume
  ['ارفع الصوت', 'volume', { direction: 'up' }],
  ['علّي الصوت شوي', 'volume', { direction: 'up' }],
  ['الصوت واجد عالي', 'volume', { direction: 'down' }],
  ['وطي الصوت', 'volume', { direction: 'down' }],
  ['نزل الصوت', 'volume', { direction: 'down' }],
  ['اكتم الصوت', 'volume', { direction: 'mute' }],
  ['ما اسمع شي ارفع الصوت', 'volume', { direction: 'up' }],
  ['خفض الصوت لو سمحت', 'volume', { direction: 'down' }],
  ['نقص الصوت', 'volume', { direction: 'down' }],
  ['هد الصوت شوي', 'volume', { direction: 'down' }],

  // ---- reminders
  ['ذكرني بعد خمس دقايق', 'reminder', { minutes: 5 }],
  ['ذكرني بعد ربع ساعة اشرب ماي', 'reminder', { minutes: 15, note: 'اشرب ماي' }],
  ['نبهني بعد نص ساعة', 'reminder', { minutes: 30 }],
  ['ذكرني بعد ساعتين بالاجتماع', 'reminder', { minutes: 120 }],
  ['ذكرني كل ساعة اقوم امشي', 'reminder', { minutes: 60, repeat: true }],
  ['ذكرني بعد ١٠ دقائق', 'reminder', { minutes: 10 }],
  ['الغ التذكيرات', 'cancel_reminders', {}],

  // ---- time and date
  ['كم الساعة', 'time', {}],
  ['الساعة كم الحين', 'time', {}],
  ['كم الساعه يا خلفون', 'time', {}],
  ['شو الوقت', 'time', {}],
  ['كم التاريخ اليوم', 'date', {}],
  ['شو اليوم', 'date', {}],

  // ---- other commands
  ['صور الشاشة', 'screenshot', {}],
  ['خذ لقطة شاشة', 'screenshot', {}],
  ['رتب التنزيلات', 'organize_downloads', {}],
  ['قول نكتة', 'joke', {}],
  ['ضحكني', 'joke', {}],
  ['عطني نكته', 'joke', {}],
  ['ارقص', 'dance', {}],
  ['تعال', 'come', {}],
  ['تعال هني', 'come', {}],
  ['روح الزاوية', 'away', {}],
  ['خلني أركز', 'away', {}],
  ['نام', 'sleep', {}],
  ['اختبرني', 'quiz', {}],
  ['اسألني سؤال رياضيات', 'quiz', {}],
  ['شو تقدر تسوي', 'help', {}],
  ['وقف', 'stop', {}],
  ['خلاص بس', 'stop', {}],
  ['اسمي سعيد', 'set_name', { name: 'سعيد' }],
  ['البس البشت', 'costume', { name: 'bisht' }],

  // ---- conversation
  ['السلام عليكم', 'greet', {}],
  ['صباح الخير', 'greet', { part: 'morning' }],
  ['شحالك', 'how_are_you', {}],
  ['شخبارك يا خلفون', 'how_are_you', {}],
  ['من انت', 'who', {}],
  ['مشكور', 'thanks', {}],
  ['يعطيك العافية', 'thanks', {}],
  ['كفو عليك', 'praise', {}],
  ['مع السلامة', 'goodbye', {}],
  ['أنا تعبان اليوم', 'feeling', { kind: 'tired' }],
  ['والله زهقان', 'feeling', { kind: 'bored' }],
  ['نجحت في الامتحان', 'feeling', { kind: 'success' }],

  // ---- newer abilities, said in different ways
  ['افتح chrome', 'open', { app: 'browser' }],
  ['افتح الحاسبة يا خلفون', 'open', { app: 'calculator' }],
  ['خلفون، افتح الحاسبة!', 'open', { app: 'calculator' }],
  ['الحاسبة', 'open', { app: 'calculator' }],
  ['عطني الحاسبة', 'open', { app: 'calculator' }],
  ['افتح سبوتيفاي', 'open_unknown', { name: 'سبوتيفاي' }],
  ['شغل زوم', 'open_unknown', { name: 'زوم' }],
  ['افتح', 'open_which', {}],
  ['سكرها', 'close', { it: true }],
  ['اقفله', 'close', { it: true }],
  ['افتحه مرة ثانية', 'open_again', {}],
  ['عيدها', 'repeat', {}],
  ['زيد', 'repeat', {}],
  ['كم ٢٥ ضرب ٤', 'calc', {}],
  ['احسب لي ١٥٪ من ٢٠٠', 'calc', {}],
  ['كم سبعة في ثمانية', 'calc', {}],
  ['ذكرني الساعة خمس العصر بالاجتماع', 'reminder', { note: 'الاجتماع' }],
  ['ذكرني بكرة الساعة ٧ الصبح', 'reminder', {}],
  ['لما اقول صباحو يعني افتح المتصفح', 'teach', { phrase: 'صباحو', command: 'افتح المتصفح' }],
  ['انس كلمة صباحو', 'forget_phrase', { phrase: 'صباحو' }],
  ['جهز الاستماع', 'setup', { part: 'voice' }],
  ['نزل عقلك', 'setup', { part: 'brain' }],
  ['اعداداتك', 'open_settings', {}],

  // ---- 5.8 the speech bubble («اريدك تسوي زر لإزالة فقاعة الكلام»)
  ['يا خلفون خبّي الفقاعة', 'bubble', { on: false }],
  ['شيل فقاعة الكلام', 'bubble', { on: false }],
  ['ما ابا الفقاعة', 'bubble', { on: false }],
  ['رجّع الفقاعة', 'bubble', { on: true }],
  ['طلّع فقاعة الكلام', 'bubble', { on: true }],
  // ---- yes / no
  ['ايوه', 'yes', {}],
  ['اكيد سوها', 'yes', {}],
  ['لا خلها', 'no', {}],
];

test('corpus: every realistic sentence is understood', () => {
  const failures = [];
  for (const [sentence, intent, slots] of CORPUS) {
    const r = recognize(sentence);
    const slotOk = Object.entries(slots).every(([k, v]) => r.slots[k] === v);
    if (r.intent !== intent || !slotOk) failures.push(`«${sentence}» → ${r.intent} ${JSON.stringify(r.slots)} (want ${intent} ${JSON.stringify(slots)})`);
  }
  const rate = 1 - failures.length / CORPUS.length;
  assert.equal(failures.length, 0, `${(rate * 100).toFixed(1)}% understood, ${failures.length} failed:\n${failures.join('\n')}`);
});

test('corpus: fuzzy matching does not invent commands from unrelated words', () => {
  for (const s of ['كتاب جميل', 'البحر حلو اليوم', 'شو رايك في المدرسة', 'السيارة خربانة', 'امي تسلم عليك', 'قرأت قصة عن الفضاء',
    'الكلام هذا حلو', 'وين راحت القطوة', 'ليش السما زرقا', 'احب الرياضيات', 'كم عمرك', 'شو تحب تاكل', 'الجو حار اليوم']) {
    assert.ok(['unknown', 'greet', 'feeling'].includes(recognize(s).intent), `${s} → ${recognize(s).intent}`);
  }
});

import { calculate } from '../src/core/calc.js';
import { Brain } from '../src/core/brain.js';
import { defaultMemory } from '../src/core/memory.js';

test('calculations said the Omani way', () => {
  const cases = [
    ['كم ٢٥ ضرب ٤', 100], ['احسب ١٥٪ من ٢٠٠', 30], ['جذر ٨١', 9], ['كم ثلاثة زائد خمسة', 8], ['كم خمسة وعشرين في اربعة', 100],
    ['100 / 8', 12.5], ['كم ٣ تربيع', 9], ['كم 2 اس 10', 1024], ['كم ١٠ بالمية من ٥٠', 5], ['كم ١٢ ناقص ٢٠', -8],
    ['كم ٣ + ٤ × ٢', 11], ['كم (٣ + ٤) × ٢', 14], ['احسب ٢٥٠ مقسوم على ٤', 62.5], ['كم نص زائد ربع', 0.75], ['كم ١٫٥ ضرب ٤', 6],
    ['كم ٩ مطروح منها ٤', 5], ['٧×٨', 56], ['كم 1,000 على 4', 250],
  ];
  for (const [text, want] of cases) assert.equal(calculate(text)?.value, want, text);
  assert.deepEqual(calculate('كم ٧ على ٠'), { ok: false, error: 'div_zero' });
  for (const text of ['كم الساعة', 'دور على مطاعم', 'ذكرني بعد ٥ دقايق', 'اكتب ٥ + ٥', 'افتح الحاسبة', 'كم عمرك', '٥']) assert.equal(calculate(text), null, text);
  assert.equal(recognize('كم ٢٥ ضرب ٤').intent, 'calc');
  assert.equal(recognize('ذكرني بعد ٥ دقايق').intent, 'reminder');
  assert.equal(recognize('اكتب ٥ + ٥').intent, 'type_text');
});

test('he answers calculations with the expression and result in Arabic digits', () => {
  const now = Date.UTC(2026, 10, 17, 8);
  const brain = new Brain({ memoryData: { ...defaultMemory(now), onboarded: true, level: 2 }, clock: () => now, rng: () => 0.1 });
  const r = brain.hear('كم ٢٥ ضرب ٤');
  assert.equal(r.situation, 'calc_result');
  assert.ok(r.say.includes('١٠٠') && r.say.includes('٢٥ × ٤'), r.say);
  assert.equal(brain.hear('كم ٧ على ٠').situation, 'calc_div_zero');
});

import { parseClock, clockToTime } from '../src/core/arabic.js';

test('clock times in reminders: periods, halves, «الا ربع», tomorrow', () => {
  const c = (t) => parseClock(t);
  assert.deepEqual(c('الساعة خمس العصر'), { hour: 5, minute: 0, period: 'pm', dayOffset: 0 });
  assert.deepEqual(c('بكرة الساعة ٧ الصبح'), { hour: 7, minute: 0, period: 'am', dayOffset: 1 });
  assert.deepEqual(c('الساعه 4:30'), { hour: 4, minute: 30, period: null, dayOffset: 0 });
  assert.deepEqual(c('الساعة سبعة الا ربع'), { hour: 6, minute: 45, period: null, dayOffset: 0 });
  assert.deepEqual(c('الساعة ٨ ونص'), { hour: 8, minute: 30, period: null, dayOffset: 0 });
  assert.equal(c('بعد خمس دقايق'), null);
  const at = (y, mo, d, h, mi) => new Date(y, mo, d, h, mi).getTime();
  const now = at(2026, 10, 17, 9, 0); // 9:00 in the morning
  assert.equal(clockToTime(c('الساعة خمس العصر'), now), at(2026, 10, 17, 17, 0));
  assert.equal(clockToTime(c('الساعة 10'), now), at(2026, 10, 17, 10, 0)); // next 10 o'clock: this morning
  assert.equal(clockToTime(c('الساعة 8'), now), at(2026, 10, 17, 20, 0)); // 8am passed → 8pm
  assert.equal(clockToTime(c('بكرة الساعة ٧ الصبح'), now), at(2026, 10, 18, 7, 0));
  assert.equal(clockToTime(c('الساعة ٧ الصبح'), now), at(2026, 10, 18, 7, 0)); // passed today → tomorrow
  assert.equal(clockToTime(c('الساعه ١٢ الليل'), now), at(2026, 10, 18, 0, 0));
  assert.equal(clockToTime(c('الساعه ٢ الليل'), now), at(2026, 10, 18, 2, 0));
  assert.equal(clockToTime(c('الساعه ١ الظهر'), now), at(2026, 10, 17, 13, 0));
});

test('«ذكرني الساعة خمس العصر بالاجتماع» sets a reminder for the right number of minutes', () => {
  const now = new Date(2026, 10, 17, 9, 0).getTime();
  const brain = new Brain({ memoryData: { ...defaultMemory(now), onboarded: true, level: 2 }, clock: () => now, rng: () => 0.1 });
  const r = brain.hear('ذكرني الساعة خمس العصر بالاجتماع');
  assert.equal(r.situation, 'reminder_set_at');
  assert.deepEqual(r.action.params, { minutes: 8 * 60, note: 'الاجتماع', repeat: false });
  assert.ok(r.say.includes('الاجتماع') && r.say.includes('الساعة'), r.say);
  const t = brain.hear('ذكرني بكرة الساعة ٧ الصبح اصحى');
  assert.equal(t.action.params.minutes, 22 * 60);
  assert.ok(t.say.includes('بكرة'), t.say);
  assert.equal(brain.hear('ذكرني بعد عشر دقايق').action.params.minutes, 10);
});

// ---- the lesson board (Khalfoun 3.4): the teacher asked to move drawings, divide the screen,
// choose where the steps and answers go, and carry an answer from one question to the next.
// These are said to the board before anything else (core/board-intents.js, after normalize).
import { normalize as normBoard } from '../src/core/arabic.js';
import { parseBoard } from '../src/core/board-intents.js';
import { parseLiveRequest, liveControl } from '../src/core/live-intents.js';
import { normalize } from '../src/core/arabic.js';

const BOARD_CORPUS = [
  ['قسم الشاشة نصين', { op: 'layout', layout: 'split' }],
  ['يا خلفون قسّم الشاشة لنصين', { op: 'layout', layout: 'split' }],
  ['ثلاث أعمدة', { op: 'layout', layout: 'three' }],
  ['قسم الشاشه ثلاثة أقسام', { op: 'layout', layout: 'three' }],
  ['خلها شاشة كاملة', { op: 'layout', layout: 'full' }],
  ['السؤال فوق والحل تحت', { op: 'layout', layout: 'focus' }],
  ['خل السؤال يمين والخطوات يسار', { op: 'layout', layout: 'split', mirrored: false }],
  ['ألغي التقسيم', { op: 'layout', layout: 'free' }],
  ['حرك الخطوات يسار', { op: 'move', target: 'steps', dir: 'left' }],
  ['انقل السؤال فوق', { op: 'move', target: 'question', dir: 'up' }],
  ['حرك الرسمة لليمين', { op: 'move', target: 'drawing', dir: 'right' }],
  ['ودي الجواب في النص', { op: 'move', target: 'answer', dir: 'center' }],
  ['كبر الجواب يا خلفون', { op: 'size', target: 'answer', factor: 1.25 }],
  ['صغر الرسم البياني', { op: 'size', target: 'graph', factor: 0.8 }],
  ['خبي الخطوات', { op: 'hide', target: 'steps' }],
  ['ثبت الجواب', { op: 'pin', target: 'answer' }],
  // «كبر السؤال» is the board's only while a question is on it (else it still takes the question to the board)
  ['كبر السؤال', { op: 'size', target: 'question', factor: 1.25 }],
  ['شغل التحريك', { op: 'moving', on: true }],
  ['بغيت أحرك الأشياء', { op: 'moving', on: true }],
  ['وقف التحريك', { op: 'moving', on: false }],
  ['استخدم جواب السؤال الأول', { op: 'use', ref: 1, mode: 'show', into: null }],
  ['استعمل ناتج س ٢', { op: 'use', ref: 2, mode: 'show', into: null }],
  ['جيب جواب السؤال السابق', { op: 'use', ref: 'previous', mode: 'show', into: null }],
  ['كمل على السؤال اللي قبل', { op: 'use', ref: 'previous', mode: 'show', into: null }],
  ['عوّض الناتج في السؤال الثاني', { op: 'use', ref: 'previous', mode: 'substitute', into: 2 }],
  ['عوض الجواب بالسؤال الثالث', { op: 'use', ref: 'previous', mode: 'substitute', into: 3 }],
  ['ذكرني بجواب السؤال الأول', { op: 'use', ref: 1, mode: 'show', into: null }],
];

test('the lesson board understands the teacher\'s sentences', () => {
  for (const [s, want] of BOARD_CORPUS) assert.deepEqual(parseBoard(normBoard(s)), want, s);
  // and leaves other commands alone
  for (const s of ['شل السؤال', 'كبر السؤال على السبورة', 'التالي', 'كمل', 'ارجع', 'حل ٢س + ٣ = ١١', 'وين وقفنا', 'امسح الشاشة', 'سكر السبورة']) assert.equal(parseBoard(normBoard(s)), null, s);
});

// ---- 3.16: live explanations, said the way the teacher says them (core/live-intents.js)
const LIVE_CORPUS = [
  ['اشرح لي حل ٢س + ٣ = ١١ بالميزان', 'balance'],
  ['يا خلفون وريهم ٥س - ٢ = ٣س + ٦ على الميزان', 'balance'],
  ['اشرح الكسور بالخبز', 'fraction'],
  ['فهمهم ثلاث ارباع بالخبزه', 'fraction'],
  ['اشرح ٣ × ٤ بالتمر', 'array'],
  ['اشرح سالب ٣ زائد ٧ على خط الأعداد', 'numberline'],
  ['اشرح القيمة المنزلية للعدد ٢٤٣', 'place'],
  ['اشرح ٢٥٪ من ٨٠ بالكاس', 'percent'],
  ['اشرح مساحة متوازي الأضلاع', 'area'],
  ['اشرح القصة: عند أحمد ٨ تمرات وأعطى سالم ٣ وأكل ٢', 'story'],
];
const LIVE_CONTROLS = [['كمل', 'next'], ['التالي', 'next'], ['رجع', 'back'], ['عيد', 'replay'], ['عيد من البداية', 'restart'], ['أسرع', 'faster'], ['أبطأ', 'slower'], ['وقف', 'pause'], ['سكر الشرح', 'close'], ['يا خلفون كمل', 'next']];

test('live explanations: the teacher\'s sentences open the right scene, and the controls are understood', () => {
  for (const [s, kind] of LIVE_CORPUS) assert.equal(parseLiveRequest(s)?.kind, kind, s);
  for (const [s, op] of LIVE_CONTROLS) assert.equal(liveControl(normalize(s)), op, s);
  // ordinary commands stay ordinary
  for (const s of ['حل ٢س + ٣ = ١١', 'افتح الحاسبة', 'اشرح الدرس', 'وقف المؤقت', 'ارسم مكعب طوله ٣']) assert.equal(parseLiveRequest(s), null, s);
  assert.equal(liveControl(normalize('وقف المؤقت')), null);
});

// ---- 3.17 the explanation stage: the teacher's sentences open the built-in lessons
import { parseStageRequest } from '../src/core/stage-intents.js';
const STAGE_CORPUS = [
  ['اشرح دورة الماء', 'water_cycle'], ['يا خلفون وضح لهم الدورة المائية', 'water_cycle'],
  ['أعرب ذهب الطالب إلى المدرسة', 'irab_dhahaba'], ['اعرب ذهب الطالب الى المدرسه', 'irab_dhahaba'],
  ['اشرح طبقات الأرض', 'earth_layers'], ['اشرح محافظات عمان', 'oman_map'],
  ['اشرح تاريخ عمان', 'oman_history'], ['علمهم الفواكه بالانجليزي', 'english_fruits'],
];
test('3.17 stage: the teacher\'s sentences open the right lesson; ordinary ones do not', () => {
  for (const [s, key] of STAGE_CORPUS) assert.equal(parseStageRequest(s)?.lesson, key, s);
  for (const s of ['وين دورة المياه', 'افتح الحاسبة', 'حل ٢س + ٣ = ١١', 'كمل']) assert.equal(parseStageRequest(s), null, s);
});

// ---- 3.18: the maths lesson library, said the way the teacher says it (core/lesson-intents.js).
// The library is asked before the 3.16 live explanation, so the live sentences must stay with 3.16.
import { parseLessonRequest } from '../src/core/lesson-intents.js';

const LESSON_CORPUS = [
  ['وريني دروس الصف السابع', { op: 'browse', grade: 7 }],
  ['يا خلفون وريني دروس الصف الحادي عشر', { op: 'browse', grade: 11 }],
  ['افتح مكتبة الدروس', { op: 'browse' }],
  ['اشرح درس نظرية فيثاغورس', { op: 'open', text: 'نظريه فيثاغورس' }],
  ['خلفون اشرح لهم درس المتباينات للصف التاسع', { op: 'open', text: 'المتباينات', grade: 9 }],
  ['ابغى درس عن الاحتمال', { op: 'open', text: 'الاحتمال' }],
  ['درس عشوائي في الكسور', { op: 'random', text: 'الكسور' }],
  ['اعطني درس عشوائي', { op: 'random' }],
  ['سكر مكتبة الدروس', { op: 'close' }],
];

test('the lesson library understands the teacher\'s sentences, and leaves the rest alone', () => {
  for (const [s, want] of LESSON_CORPUS) assert.deepEqual(parseLessonRequest(s), want, s);
  assert.deepEqual(parseLessonRequest('الدرس الجاي', { lessonOpen: true }), { op: 'next' });
  assert.equal(parseLessonRequest('الدرس الجاي'), null, '«next» only while a lesson plays');
  for (const [s] of LIVE_CORPUS) assert.equal(parseLessonRequest(s), null, s);
  for (const s of ['اشرح الدرس', 'كمل', 'التالي', 'حل ٢س + ٣ = ١١', 'افتح الحاسبة', 'وين وقفنا', 'افتح لي ملف وورد جديد عشان أكتب الدرس', 'شغل عرض الدرس']) assert.equal(parseLessonRequest(s), null, s);
});
