// 5.18: the same orders in the words of a Gulf teacher, and what he says to his pupils stays theirs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOrder } from '../src/core/pilot.js';

const steps = (t, named = true) => { const o = parseOrder(t, { named }); return o && !o.rest ? o.steps : o; };
const one = (t) => { const s = steps(t); return s?.length === 1 ? s[0] : s; };

test('the thing first, then the verb', () => {
  assert.deepEqual(one('الوورد كبره'), { op: 'window', do: 'maximize', app: 'word' });
  assert.deepEqual(one('المتصفح حطه يمين'), { op: 'window', do: 'right', app: 'browser' });
  assert.deepEqual(one('العنوان اللي محدد خله عريض'), { op: 'format', fmt: 'bold' });
  assert.deepEqual(one('الكلام المحدد لونه أحمر'), { op: 'format', fmt: 'color', value: 'red' });
  assert.deepEqual(one('الفيديو وقفه'), { op: 'combo', keys: 'mediaplay', times: 1 });
  assert.deepEqual(steps('خلاص من التيمز سكره وشغل الزوم'), [{ op: 'window', do: 'close', name: 'teams' }, { op: 'program', name: 'zoom' }]);
});

test('«الصوت واطي زيده» is up, whatever the first words say', () => {
  assert.deepEqual(one('الصوت واطي واجد زيده'), { op: 'local', text: 'زيد الصوت' });
  assert.deepEqual(one('الخط صغير كبره'), { op: 'format', fmt: 'grow' });
});

test('windows, in all his ways', () => {
  for (const t of ['وخر هالنافذة', 'وخر هالنافذه نزلها تحت', 'شيل النافذة هذي من قدامي', 'ابعد هالنافذة']) assert.deepEqual(one(t), { op: 'window', do: 'minimize' }, t);
  for (const t of ['خلي الكروم ماخذ الشاشة كلها', 'خلي المتصفح طول الشاشة', 'كبر المتصفح على كامل الشاشة']) assert.deepEqual(one(t), { op: 'window', do: 'maximize', app: 'browser' }, t);
  for (const t of ['ابغى الوورد في نص الشاشة اليمين بس', 'خلي الوورد على جنب اليمين']) assert.deepEqual(one(t), { op: 'window', do: 'right', app: 'word' }, t);
  assert.deepEqual(steps('افتح الإكسل وخله كبير على الشاشة'), [{ op: 'open', app: 'excel' }, { op: 'window', do: 'maximize' }]);
});

test('the video, the page, the browser, the last thing undone', () => {
  assert.deepEqual(one('رد الفيديو عشر ثواني ورا'), { op: 'combo', keys: 'left', times: 2 });
  assert.deepEqual(one('قدم الفيديو دقيقة'), { op: 'combo', keys: 'right', times: 12 });
  for (const t of ['ملي الشاشة بالفيديو', 'خلي الفيديو ملء الشاشة']) assert.equal(one(t).target.name, 'ملء الشاشه', t);
  assert.equal(one('سكب الإعلان').target.name, 'تخطي');
  assert.equal(one('انزل بالصفحة شوي شوي').dir, 'down');
  assert.deepEqual(one('زيد لي تاب جديد في المتصفح'), { op: 'key', key: 'new_tab' });
  assert.deepEqual(one('صك هالتاب بس لا تصك الكروم كله'), { op: 'key', key: 'close_tab' });
  for (const t of ['لا لا غلطت رجع اللي كان قبل', 'رجع مثل ما كان']) assert.deepEqual(one(t), { op: 'key', key: 'undo' }, t);
  assert.deepEqual(steps('ابحث في الصفحة عن كلمة مساحة وروح لثاني نتيجة')[1], { op: 'combo', keys: 'enter', times: 1 });
});

test('his own files and folders, sites and settings', () => {
  assert.deepEqual(one('افتح مجلد الصف التاسع'), { op: 'file', query: 'الصف التاسع', kind: 'folder' });
  for (const c of ['تاسع أ', 'سابع أول', 'ثامن ٣']) assert.equal(one(`افتح مجلد ${c}`).op, 'file', c);
  assert.equal(one('افتح المجلد الثاني').op, 'press');
  assert.deepEqual(one('هات الإكسل مال درجات الصف التاسع'), { op: 'file', query: 'درجات الصف التاسع', kind: 'excel' });
  assert.equal(one('شوف لي في قوقل موعد إجازة نص السنة').query, 'موعد إجازة نص السنة');
  assert.equal(one('ودني البوابة التعليمية لو سمحت').op, 'search');
  assert.deepEqual(one('محتاج صفحة إعدادات البلوتوث ما عليك أمر'), { op: 'settings', page: 'bluetooth' });
  assert.deepEqual(one('ردني على البوربوينت اللي كان مفتوح'), { op: 'focus', app: 'powerpoint' });
  assert.deepEqual(one('باغي الوورد تو'), { op: 'open', app: 'word' });
  assert.deepEqual(steps('ممكن تفتح الوورد وتكتب فيه مرحبا'), [{ op: 'open', app: 'word' }, { op: 'type', text: 'مرحبا' }]);
  assert.equal(one('ادخل على رابط دليل المعلم اللي في الصفحة').target.name, 'دليل المعلم');
  assert.equal(one('اضغط على الزر اللي مكتوب عليه متابعة').target.name, 'متابعه');
});

test('to the pupils, in class: none of it is an order', () => {
  for (const t of ['سكر الباب', 'الباب سكره', 'الدفتر افتحه', 'الكتاب افتحه', 'شوف كيف نحل هذي', 'طلع كتابك', 'نزل ايدك', 'شيل شنطتك', 'ارفع صوتك', 'كبر خطك', 'حط القلم على الطاولة', 'الجواب اكتبه في الدفتر',
    'المثلث ارسمه', 'السؤال حله', 'خلي الجواب في النص', 'حرك س على اليمين', 'حط س في اليسار', 'خلي المجهول في جهة اليمين', 'خلي الكسر على جنب', 'انقل الخمسة يمين', 'رجع الكتاب مكانه', 'ارجع مكانك', 'ارجع للسؤال اللي قبل', 'اطلع السبورة',
    'نزل الناتج تحت', 'كمل الحل', 'وقف مكانك', 'صغر الكسر', 'احفظ جدول الضرب', 'احفظ القانون', 'اقلب الورقة', 'افتح الصفحة الخامسة', 'انسخ السؤال', 'انسخ المعادلة', 'عدي على الطلاب', 'امسح السبورة', 'وين كلمة المساحة في السؤال', 'عطني الجواب', 'هات الدفتر', 'شيل الصفحة'])
    assert.equal(parseOrder(t, { named: false }), null, t);
  assert.equal(parseOrder('وين كلمة السر', { named: true }), null);
});

test('5.18: the PC\'s dials, the projector, Excel, a PDF page, the newest file, a folder', () => {
  const want = { 'خل الصوت على ستين بالمية': { op: 'pc', what: 'volume', value: 60 }, 'ارفع السطوع شوي': { op: 'pc', what: 'brightness', value: 'up' }, 'خل البروجكتر نفس شاشة الجهاز': { op: 'pc', what: 'screens', value: 'duplicate' }, 'غير الكيبورد للانجليزي': { op: 'pc', what: 'language', value: 'en' },
    'افتح آخر ملف نزلته': { op: 'newest', folder: 'downloads' }, 'سو مجلد جديد في سطح المكتب باسم تاسع أ': { op: 'mkdir', name: 'تاسع أ', folder: 'desktop' }, 'روح صفحة ٨٩ في البي دي اف': { op: 'page', n: 89 }, 'ابدا العرض من هالشريحة': { op: 'combo', keys: 'shift+f5', times: 1 } };
  for (const [t, s] of Object.entries(want)) assert.deepEqual(one(t), s, t);
  assert.deepEqual(steps('روح الخلية بي أربعة وحط فيها تسعة وعشرين'), [{ op: 'cell', ref: 'B4' }, { op: 'type', text: '29' }]);
  assert.equal(steps('خفف الإضاءة', false), null); // the lights of the classroom
});

test('5.18: several looks in one breath are all done, and one he does not know leaves the whole to the mind', () => {
  const looks = (t) => parseOrder(t, { named: true, recent: true })?.steps.map((s) => (s.op === 'format' ? `${s.fmt}${s.value ? `=${s.value}` : ''}${s.on ? '@typed' : ''}` : s.op)).join(' ') ?? null;
  assert.equal(looks('خل العنوان أكبر وفي الوسط'), 'office grow center');
  assert.equal(looks('خل العنوان في الوسط وأكبر'), 'office center grow');
  assert.equal(looks('خل النص أكبر وعريض'), 'grow bold');
  assert.equal(looks('خل الخط أحمر وعريض'), 'color=red bold');
  assert.equal(looks('خل العنوان عريض وأحمر وفي الوسط'), 'office bold color=red center');
  assert.equal(looks('افتح المفكرة واكتب مرحبا وخله أحمر وعريض'), 'open type color=red@typed bold@typed');
  assert.equal(looks('خل العنوان أكبر وواضح'), null);
  assert.equal(looks('خل الخط وردي'), 'color=pink'); // «و» of its own, not «and»
});
