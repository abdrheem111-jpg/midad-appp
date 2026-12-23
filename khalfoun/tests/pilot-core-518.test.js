// 5.18 «لبّ الكلام»: the short order out of what people really say, and what must never be made of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOrder, cleanStep, findPlace } from '../src/core/pilot.js';
import { heardRight } from '../src/core/pilot-core.js';
import { nearThing } from '../src/core/pilot-meaning.js';

const named = { named: true, recent: true };
const brief = (o) => (o ? o.steps.map((s) => { const { op, target, ...r } = s; const v = Object.values(target ? { name: target.name, ...(target.ordinal ? { n: target.ordinal } : {}) } : r).map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)); return `${op}:${v.join(',')}`; }).join(' ') + (o.rest ? ` …${o.rest}` : '') : null);
const is = (list) => { for (const [said, want] of list) assert.equal(brief(parseOrder(said, named)), want, said); };

test('the story before and the reason after: only the order is done', () => is([
  ['ما باين الجدول كامل صغر العرض شوي', 'key:zoom_out'],
  ['ودني على الإكسل اللي كنت شغال عليه من شوي', 'focus:excel'],
  ['بطلع دقيقتين عند الإدارة اقفل الجهاز لا حد يلعب فيه', 'pc:lock,now'],
  ['لوحة المفاتيح حولها إنجليزي بكتب س وص بالحروف الأجنبية', 'pc:language,en'],
  ['صور لي الشاشة كذا مثل ما هي قبل تتغير', 'shot:'],
  ['أحتاج شريحة فاضية بعد هذي أكتب فيها المثال', 'office:new_slide'],
  ['قرب الصفحة شوي عشان تبان وخذ لي لقطة منها', 'key:zoom_in shot:'],
  ['اقفل الكروم ده كله لو سمحت مش عايزه دلوقتي', 'close:browser'],
]));

test('the thing first, the order after: the last thing he named', () => is([
  ['كأنها معلقة هالصفحة حدثها من جديد', 'key:refresh'],
  ['السماعة ما تتشبك أظن البلوتوث مبند شغله', 'settings:bluetooth'],
  ['ضو الشاشة قوي على عيوني نزله للنص', 'pc:brightness,50'],
  ['أوه سكرت الصفحة بالغلط رجعها لي دخيلك', 'key:reopen_tab'],
  ['كل ما أنزل تروح الأسماء اللي في الصف الأول ثبته', 'office:freeze'],
  ['عمود الملاحظات ما أستخدمه أبد احذفه', 'office:delete_col,ملاحظات'],
  ['عجبني تنسيق هالشريحة سوي منها نسخة ثانية', 'office:duplicate_slide'],
]));

test('what he settled on, not what he said first', () => is([
  ['سكر هالنافذة لا لا استنى بس صغرها تحت', 'window:minimize'],
  ['ادخل مجلد الصور لا مب الصور المستندات', 'folder:documents'],
  ['قدم عشر ثواني لا لا قصدي رده ورا عشر ما سمعوا إيش قال', 'combo:left,2'],
  ['نزل لي هذا البرنامج تحت بس لا تسكره برجع له بعد شوي', 'window:minimize'],
  ['اللي مظللنه لونه أحمر لا أزرق أحسن', 'format:color,blue'],
]));

test('a button, a box, a tab or a tool by where he says it is', () => is([
  ['راجعت كل شي تمام زر الإرسال تحت دوسه', 'press:الارسال'],
  ['في الإعدادات على الجنب مكتوب التخصيص اضغط عليه', 'press:التخصيص'],
  ['المربع اللي جنب تذكرني حط عليه صح', 'press:تذكرني'],
  ['خانة عنوان الدرس اكتب فيها المتتابعات الحسابية', 'type:المتتابعات الحسابية,عنوان الدرس'],
  ['في الجيوجبرا اختار لي أداة المضلع', 'focus:geogebra press:المضلع'],
  ['الطلاب مزعجين في التيمز اضغط كتم صوت الجميع', 'press:كتم صوت الجميع'],
  ['من قايمة عرض شيل علامة الشبكة ما أريدها تبان', 'press:عرض press:الشبكه'],
]));

test('several orders, each read by itself', () => is([
  ['رتب الأسماء أبجدي وثبت الصف الأول واطبع لي نسختين', 'office:sort,الاسم office:freeze office:print,2'],
  ['احفظ اللي كتبته وسكر الملف وطلع لي سطح المكتب', 'key:save key:close_tab folder:desktop'],
  ['في تبويب جديد افتح يوتيوب ودور أنشودة جدول الضرب وشغل أول وحدة تطلع', 'key:new_tab search:youtube,أنشودة جدول الضرب first:أنشودة جدول الضرب,youtube'],
]));

test('a word heard one letter wrong is put right, never a word that is his own', () => {
  is([['روح الخالية بي سبعة وحط فيها ثمنطعش', 'cell:B7 type:18'], ['موقع زين هذا احفظه عندي في المفصلة', 'combo:ctrl+d,1']]);
  assert.equal(nearThing('النافلة'.replace('ة', 'ه')), 'النافذه'); for (const w of ['المكتب', 'سبعه', 'الجبر', 'احمد', 'الدرجات', 'المدرسه']) assert.equal(nearThing(w), null, w);
  const o = { isOrder: () => false, place: findPlace }; for (const t of ['اكتب النافلة خير', 'سمه المفصلة', 'ابحث عن صلاة النافلة']) assert.equal(heardRight(t, o), t);
});

test('nothing is made of a question, a «لا تفعل», words to be written, or talk to the pupils', () => {
  for (const t of ['كيف أفتح الوورد؟', 'هل تقدر تفتح الوورد', 'لا تسكر الصفحة بشرح منها', 'اكتب حل السؤال وافتح الكتاب', 'اشرح لهم الجدول بعدين نكمل', 'احذف العمود الثاني من الناتج في الدفتر']) { const o = parseOrder(t, named); assert.ok(!o || !o.steps.some((s) => ['close', 'type', 'open'].includes(s.op)), `${t} → ${brief(o)}`); }
  assert.equal(brief(parseOrder('اكتب الطلاب ما حلوا الواجب عشان الاختبار', named)), 'type:الطلاب ما حلوا الواجب عشان الاختبار');
  for (const t of ['الصفحة ما تنشاف زين يا أحمد قرب', 'الورقة اللي قدامك اقلبها وحل السؤال', 'الدفتر سكره وركز معي']) assert.equal(parseOrder(t, { recent: true }), null, t);
});

test('a column by its name, a range of cells, the stick: only plain values pass', () => {
  assert.deepEqual(cleanStep({ op: 'office', do: 'sort', by: 'المجموع', desc: true }), { op: 'office', do: 'sort', by: 'المجموع', desc: true });
  assert.equal(cleanStep({ op: 'office', do: 'merge', range: 'A1:F1; calc' }), null); assert.deepEqual(cleanStep({ op: 'office', do: 'merge', range: 'A1:F1' }), { op: 'office', do: 'merge', range: 'A1:F1' });
  assert.deepEqual(cleanStep({ op: 'folder', folder: 'usb' }), { op: 'folder', folder: 'usb' }); assert.equal(cleanStep({ op: 'folder', folder: 'C:\\Windows' }), null);
});
