// 5.18: what he feels most in class is an order done wrongly. These were done wrongly by the PC alone on
// sentences nobody had seen before; each is now either right, or left to the quick plan (null here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOrder, flyStep } from '../src/core/pilot.js';
import { riskOf } from '../src/core/risky-action.js';
import { targetRisk } from '../src/core/target-risk.js';
import { firstResult } from '../src/core/first-result.js';
import { QUICK_PROMPT, notJustThat } from '../src/core/quick-plan.js';
import { recognize } from '../src/core/intents.js';
import { isFast } from '../src/core/fast-layer.js';

const me = { named: true, recent: true };
const read = (t, c = me) => { const o = parseOrder(t, c); return o ? o.steps.map((s) => { const { op, ...r } = s; return `${op} ${Object.values(r).map((v) => (typeof v === 'object' && v ? v.name : v)).join(' ')}`.trim(); }).join(' > ') + (o.rest ? ` …${o.rest}` : '') : null; };

test('a number he said that no step holds: not done here', () => {
  for (const t of ['بدّل بين الشريحة الرابعة والخامسة، ترتيبهن غلط', 'نط على الدقيقة ثلاث ونص من هناك يبدأ يحل المثال', 'في مربع النص اللي تحت اكتب مساحة الدائرة وكبّر خطها لين أربعين', 'وسط العمود رقم سبعة وعشرين']) assert.equal(read(t), null, t);
  assert.equal(read('في سي سبعة اكتب خمسة وعشرين'), 'cell C7 > type 25');
});

test('what he took back, seconds, percents and «مرة وحدة» are not left numbers', () => {
  assert.equal(read('نط على شريحة ستة لا سبعة'), 'slide 7');
  assert.equal(read('روح صفحة ستين لا خمسة وستين التمارين هناك'), 'page 65');
  assert.equal(read('خط العنوان المحدد أباه ثمانية وعشرين بدل عشرين'), 'format size 28');
  assert.equal(read('قدّم عشر ثواني'), 'combo right 2');
  assert.equal(read('المقدمة طويلة طوفها قدم ثلاثين ثانية'), 'combo right 6');
  assert.equal(read('خل الصوت على ستين بالمية'), 'pc volume 60');
  assert.equal(read('وصلني لآخر الملف مرة وحدة'), 'key bottom');
  assert.equal(read('خربت علي التكبير رجعه مية بالمية مثل ما كان'), 'key zoom_reset');
  assert.equal(read('الكتابة صغيرة، زيدها لين توصل مية وخمسين في المية')?.startsWith('key zoom_reset') || /ctrl\+0/.test(read('الكتابة صغيرة، زيدها لين توصل مية وخمسين في المية') || ''), true);
});

test('«من أول وجديد» is the video again, not the top of the page', () => assert.equal(read('رده من أول وجديد في طالبين توهم داخلين'), null));

test('the third result, the second video; which one is third is never guessed', () => {
  assert.equal(read('افتح النتيجة الثالثة'), 'first 3'); assert.equal(read('شغل ثاني فيديو'), 'first 2 youtube'); assert.equal(read('افتح الرابط رقم اربعة'), 'first 4');
  assert.deepEqual(flyStep({ do: 'first_result', what: 'google', n: 3 }), { op: 'first', n: 3, engine: 'google' });
  const e = (id, name) => ({ id, type: 'Hyperlink', name, flags: '' }); const g = [e(1, 'المخروط - موضوع https://mawdoo3.com'), e(2, 'المخروط - موضوع https://mawdoo3.com'), e(3, 'حجم المخروط https://ar.wikipedia.org'), e(4, 'شرح المخروط https://almanahj.com')];
  assert.equal(firstResult(g, { engine: 'google', n: 3 }).id, 4); assert.equal(firstResult(g, { engine: 'google', n: 5 }), null); assert.equal(firstResult([e(1, 'رابط طويل عن المخروط')], { query: 'المخروط', n: 2 }), null);
});

test('«سكر اليوتيوب»: its tab, never the browser', () => {
  assert.equal(read('سكر اليوتيوب'), 'window close youtube');
  assert.equal(read('صك اليوتيوب وافتح البوربوينت'), 'window close youtube > open powerpoint');
});

test('emptying the bin and turning the computer off are asked about, in Arabic Windows too', () => {
  assert.equal(riskOf('إفراغ سلة المحذوفات').kind, 'delete'); assert.equal(riskOf('إيقاف التشغيل').kind, 'off'); assert.equal(riskOf('Shut down').kind, 'off'); assert.equal(riskOf('Restart').kind, 'off');
  assert.equal(targetRisk({ name: 'إعادة التشغيل', type: 'MenuItem' }).kind, 'off');
  assert.equal(targetRisk({ name: 'إعادة التشغيل', type: 'Button' }), null); // a video's «again»
  assert.equal(riskOf('إيقاف التشغيل التلقائي'), null); assert.equal(riskOf('إيقاف مؤقت'), null);
});

test('«افتح المفكرة واكتب مرحبا يا صف» is his order without his name; a pupil called by name is not', () => {
  assert.equal(read('افتح المفكرة واكتب مرحبا يا صف', {}), 'open notepad > type مرحبا يا صف');
  for (const t of ['يا عبدالله افتح الكتاب', 'افتح الكتاب يا عبدالله', 'محمد افتح الكتاب واكتب الحل يا ولد', 'اكتب مرحبا يا شباب']) assert.equal(read(t, {}), null, t);
});

test('the quick plan is told not to guess what it cannot see, and to leave what is not taken back', () => {
  assert.match(QUICK_PROMPT, /never guess a cell, a column or a range/); assert.match(QUICK_PROMPT, /emptying the recycle bin, deleting files: \{"mind":true\}/);
});

test('where to write is not what to write; the meeting\'s microphone is not the sound; many files are not one', () => {
  for (const t of ['اكتب تحت السؤال الثالث اوجد قيمة س', 'انقل كل صور الرحلة من سطح المكتب لمجلد الصور', 'اكتم المايك في الزوم', 'سكر الكاميرا ما أريد يشوفوني', 'شبك السماعة اللي شبكناها أمس بالبلوتوث',
    'روح على التاب الثالث لا مو الثالث اللي بعده اللي فيه البريد', 'النت فاصل من الصبح شوفه وحوله على شبكة المعلمين',
    'افتح التيمز وادخل اجتماع القسم لا خله بعدين أول شي افتح لي ملف الخطة', 'في الجيوجبرا اكتب واي يساوي اكس تربيع ناقص ثلاثة', 'افتح الرسام وارسم دايرة', 'طلع لي الملف اللي سويته أمس', 'كبر الكتابة هذي اللي بقلمك خلها ضعفين']) assert.equal(read(t), null, t);
  assert.match(read('افتح لي موقع جيوجبرا في تاب ثاني وبعدها ارجعني هنا'), /^url geogebra \S+ …ارجعني هنا$/);
  assert.equal(read('اكتب السؤال الثالث اوجد قيمة س'), 'type السؤال الثالث اوجد قيمة س'); assert.equal(read('بدل بين النوافذ'), 'key switch_window');
});

test('the keyboard that writes English goes to Arabic; the names by their letters; the page fitted, not the window', () => {
  assert.equal(read('الكيبورد يكتب إنجليزي حوله'), 'pc language ar'); assert.equal(read('الكيبورد صار عربي غيره'), 'pc language en'); assert.equal(read('حول الكيبورد عربي'), 'pc language ar');
  assert.equal(read('رتب الأسامي على الحروف'), 'office sort الاسم'); assert.equal(read('خلي الصفحة تطلع كاملة على الشاشة'), 'combo ctrl+backslash 1');
  assert.equal(read('دور لي في الصفحة هذي على كلمة المنوال'), 'find المنوال'); assert.equal(read('رجع النافذة اللي كانت قبل هذي'), 'key switch_window'); assert.equal(read('بطئ الفيديو شوي'), 'combo shift+comma 1');
});

test('a long order for the computer is not swallowed by «تعال» or by its first half', () => {
  const r = (t) => { const x = recognize(t); return isFast(x) && !notJustThat(t, x); };
  assert.equal(r('تعال شغل لي مقطع عن مساحة الدائرة من اليوتيوب'), false); assert.equal(r('علي الصوت للآخر وشغل المقطع اللي فاتح في الكروم'), false);
  assert.equal(r('تعال هنا'), true); assert.equal(r('اكتم الصوت بسرعة المدير داخل علينا'), true); assert.equal(r('علي الصوت شوي'), true);
});

test('the last set nobody had seen: a place for the table, a video to be found, the size and not the last step, the meeting and not the zoom', () => {
  for (const t of ['حط لي جدول ثلاثة أعمدة وخمس صفوف تحت السؤال الثاني', 'واجد كبير صار رجعه مثل ما كان', 'عندي طالب مريض ينتظر في الزوم من ربع ساعة دخله من غرفة الانتظار وافتح لي الكاميرا']) assert.equal(read(t), null, t);
  assert.doesNotMatch(read('شغل لي مقطع في اليوتوب عن مساحة الدايرة يكون قصير ما يعدي خمس دقايق') || '', /mediaplay/);
  assert.equal(read('حط لي جدول ثلاثة أعمدة وخمس صفوف'), 'office table 5 3'); assert.equal(read('رجع مثل ما كان'), 'key undo');
  assert.equal(read('وين راح البوربوينت مالي'), 'focus powerpoint'); assert.equal(read('كبرها تملي الشاشة'), 'window maximize'); assert.equal(read('اضغط موافق وخلصنا'), 'press موافق');
  assert.equal(read('صور الشاشة واحفظها عندك بحتاجها في التقرير'), 'shot'); assert.equal(read('دور لي في هالصفحة وين كاتبين نظرية فيثاغورس'), 'find نظرية فيثاغورس');
  const r = recognize('شوف لي كم تاريخ اليوم بالهجري'); assert.equal(isFast(r) && !notJustThat('شوف لي كم تاريخ اليوم بالهجري', r), false);
});

test('«اكتب في الوورد: …» stays with Office\'s own road (Word may not be open), and «تراجع عن الترتيب» is not Ctrl+Z', () => {
  for (const t of ['اكتب في الوورد: السلام عليكم يا طلاب الصف 5', 'اكتب في الوورد عنوان الدرس الجذور', 'تراجع عن الترتيب']) assert.equal(read(t), null, t);
  assert.equal(read('تراجع'), 'key undo'); assert.equal(read('تراجع عن آخر خطوة'), 'key undo'); assert.equal(read('اكتب في المفكرة السلام عليكم'), 'focus notepad > type السلام عليكم');
});

test('the title he names is picked first; other parts of the document, and more than was understood, are not done here', () => {
  assert.equal(read('خل العنوان أكبر'), 'office select title > format grow'); assert.equal(read('وسّط العنوان وخليه عريض'), 'office select title > format center > format bold');
  assert.equal(read('العنوان اللي محدد خله عريض'), 'format bold');
  for (const t of ['خل السؤال الثاني عريض', 'كبر خط الجدول', 'العنوان اللي كتبته أول شي خله نيلي', 'ضيف ناصر آخر القايمة', 'اطبعه على الوجهين']) assert.equal(read(t), null, t);
  assert.equal(read('زيد لي تاب جديد في المتصفح'), 'key new_tab');
});
