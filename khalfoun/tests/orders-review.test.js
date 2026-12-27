// The full review of 5.12: his orders through the whole road (tests/orders-road.mjs), not the reader alone.
// The rule behind all of them: never a wrong thing done alone. A sentence in doubt goes to Claude whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { road, done, acts, cut, NAMED, SESSION } from './orders-road.mjs';
import { parseOrder } from '../src/core/pilot.js';
import { recognize } from '../src/core/intents.js';
import { planStep, worthAPlan } from '../src/core/quick-plan.js';
import { learnFrom, learnMeant } from '../src/core/learned-orders.js';
import { Memory, defaultMemory } from '../src/core/memory.js';
import { createExecutor } from '../src/main/actions/index.js';
import { createPlatform } from '../src/main/actions/platform.js';

/** Every sentence of the list that did something, with what it did. */
async function wrong(list, o) { const out = []; for (const t of list) { const d = await done(t, o); if (d) out.push(`${t} → ${d}`); } return out; }
const RECENT = { opts: SESSION, first: 'افتح الوورد' };

// ---------------------------------------------------------------- the two lists
// (a) real orders and the step each must still give; (b) sentences that hold an order word and must give no step at
// all. When a change makes one of these fail, the change is wrong, not the list.

const ORDERS = [
  ['افتح الوورد', 'PC open(app=word)'],
  ['افتح لي الإكسل لو سمحت', 'PC open(app=excel)'],
  ['شغل اليوتيوب', 'PC url(app=youtube, url=https://www.youtube.com)'],
  ['افتح ملف الدرس', 'PC file(query=الدرس)'],
  ['افتح مجلد الصور', 'PC folder(folder=pictures)'],
  ['افتح الإعدادات', 'PC open(app=settings)'],
  ['افتح التيمز', 'PC program(name=teams)'],
  ['افتح المفكرة واكتب مرحبا يا صف', 'PC open(app=notepad) > PC type(text=مرحبا يا صف)'],
  ['افتح الوورد واكتب عنوان الدرس الكسور', 'PC open(app=word) > PC type(text=عنوان الدرس الكسور)'],
  ['سكر الوورد', 'PC close(app=word)'],
  ['سكر الصفحة', 'PC key(key=close_tab)'],
  ['سكر التبويب', 'BRAIN key_ok action press_key(close_tab)'],
  ['سكر اليوتيوب', 'PC window(do=close, name=youtube)'],
  ['سكر هالنافذة', 'PC window(do=close)'],
  ['صغر النافذة', 'PC window(do=minimize)'],
  ['كبر النافذة', 'PC window(do=maximize)'],
  ['صغر كل شي', 'PC key(key=show_desktop)'],
  ['حط الوورد يمين والمتصفح يسار', 'PC window(do=right, app=word) > PC window(do=left, app=browser)'],
  ['بدل بين النوافذ', 'PC key(key=switch_window)'],
  ['احفظ', 'BRAIN key_ok action press_key(save)'],
  ['احفظ الملف', 'BRAIN key_ok action press_key(save)'],
  ['احفظ الشغل', 'PC key(key=save)'],
  ['احفظ الملف وسكر الوورد', 'PC key(key=save) > PC close(app=word)'],
  ['اطبع الملف', 'BRAIN key_ok action press_key(print)'],
  ['اطبع ٢٥ نسخة', 'PC office(do=print, n=25)'],
  ['انسخ الكلام', 'PC key(key=copy)'],
  ['الصق', 'BRAIN key_ok action press_key(paste)'],
  ['حدد الكل', 'BRAIN key_ok action press_key(select_all)'],
  ['تراجع عن آخر شي', 'TAKES BACK'],
  ['رجع اللي حذفته', 'PC key(key=undo)'],
  ['الشريحة الجاية', 'BRAIN key_ok action press_key(next_slide)'],
  ['الشريحة اللي قبل', 'BRAIN key_ok action press_key(prev_slide)'],
  ['روح لشريحة سبعة', 'PC slide(n=7)'],
  ['ودني على شريحة خمسة عشر', 'PC slide(n=15)'],
  ['ابدأ العرض', 'BRAIN key_ok action press_key(slideshow)'],
  ['وقف العرض', 'BRAIN key_ok action press_key(end_show)'],
  ['انزل تحت شوي', 'PC scroll(dir=down, amount=3)'],
  ['انزل لآخر الصفحة', 'PC key(key=bottom)'],
  ['اطلع لأول الصفحة', 'PC key(key=top)'],
  ['ارجع ورا', 'PC back()'],
  ['قرب الصفحة', 'PC key(key=zoom_in)'],
  ['ابحث عن نظرية فيثاغورس', 'PC search(engine=google, query=نظرية فيثاغورس)'],
  ['ابحث في يوتيوب عن جدول الضرب', 'PC search(engine=youtube, query=جدول الضرب)'],
  ['افتح أول نتيجة', 'PC first()'],
  ['اضغط على موافق', 'PC press(target={"roles":null,"roleWord":"","name":"موافق","ordinal":null})'],
  ['اضغط انتر', 'BRAIN key_ok action press_key(enter)'],
  ['كنترول اس', 'PC combo(keys=ctrl+s, times=1)'],
  ['خل الخط أحمر', 'PC format(fmt=color, value=red)'],
  ['خل الخط ثمانية وعشرين', 'PC format(fmt=size, value=28)'],
  ['كبر الخط بعد شوي', 'PC format(fmt=grow)'],
  ['خل العنوان عريض', 'PC office(do=select, text=title) > PC format(fmt=bold)'],
  ['وسط الكلام', 'PC format(fmt=center)'],
  ['ارفع الصوت', 'BRAIN volume_up action volume(up)'],
  ['خل الصوت خمسين', 'PC pc(what=volume, value=50)'],
  ['خل السطوع سبعين', 'PC pc(what=brightness, value=70)'],
  ['اكتم الصوت', 'BRAIN volume_mute action volume(mute)'],
  ['كمل الفيديو', 'PC combo(keys=mediaplay, times=1)'],
  ['قدم الفيديو عشر ثواني', 'PC combo(keys=right, times=2)'],
  ['خوز العمود سي', 'PC office(do=delete_col, col=C)'],
  ['اجمع العمود دي', 'PC office(do=sum, col=D)'],
  ['رتب العمود بي من الكبير للصغير', 'PC office(do=sort, col=B, desc=true)'],
  ['روح للخلية بي خمسة', 'PC cell(ref=B5)'],
  ['انسخ عرض الكسور على الفلاش', 'PC filedo(do=copy, query=الكسور, kind=powerpoint, to={"usb":true})'],
  ['سم هالملف خطة الأسبوع', 'PC filedo(do=rename, this=true, name=خطة الأسبوع)'],
  ['حول الكيبورد عربي', 'PC pc(what=language, value=ar)'],
  ['اقفل الجهاز', 'PC pc(what=lock, value=now)'],
  ['خلصنا الدرس سكر البوربوينت', 'PC close(app=powerpoint)'],
  ['الخط مو واضح كبره', 'PC format(fmt=grow)'],
  ['ممكن تفتح الإكسل', 'PC open(app=excel)'],
  ['لا، افتح الإكسل', 'PC open(app=excel)'],
  ['لا تراجع', 'PC key(key=undo)'],
  ['سكر البوربوينت مو الوورد', 'PC close(app=powerpoint)'],
  ['قبل ما أشرح افتح ملف الدرس', 'PC file(query=الدرس)'],
  ['افتح جوجل كروم', 'PC open(app=browser)'],
];
/** Told not to, for later, only if, told of somebody else, asked about: by name and in class. */
const NOT_ORDERS = [
  'لا تصكر البرنامج', 'لا تسوي شي في الوورد', 'لا تروح لشريحة خمسة', 'لا تلمس الملف', 'لا تخلي الصوت عالي',
  'لا تنقل الملف للفلاش', 'لا تطلع من العرض للحين', 'يا خلفون لا تفتح شي', 'لا والله لا تسكر العرض', 'الله يخليك لا تحذف شي',
  'خله مثل ما هو لا تغيره', 'لا تكتب التاريخ', 'لا تقرب الصفحة', 'لا تخلي الخط أحمر', 'لا تفتح الواتساب قدام الطلاب',
  'سكر البوربوينت بعد ما يطلعون الطلاب', 'احفظ الملف إذا خلصت كتابة', 'لما يرن الجرس اطلع من العرض', 'اطبع الورقة لما أقول لك', 'بعد ما نحل السؤال روح لشريحة ثمانية',
  'بعد عشر دقايق شغل الفيديو', 'إذا خلصوا سكر النافذة', 'لو حد دخل سكر الصفحة', 'ارفع الصوت لما يبدأ الفيديو', 'آخر الدرس احفظ الملف وسكره',
  'باكر افتح لي ملف الاختبار', 'بكرة ذكرني أطبع الاختبار', 'وقت الفسحة شغل فيديو', 'أول ما أخلص سكر كل شي', 'الساعة ١١ افتح التيمز',
  'ما قلت لك افتح الإكسل', 'أنا ما طلبت تحفظ الملف', 'مو مطلوب تسكر الملف', 'مب وقته تفتح اليوتيوب', 'ما أبغاك تحذف الشريحة',
  'مو تحذف الشريحة', 'ممنوع تفتح الواتساب', 'إياكم تسكرون الوورد', 'مين قال لك تفتح الإكسل', 'منو سكر العرض',
  'سالم قال لي سكر الشاشة', 'المشرف يقول افتحوا الملف', 'قالوا لي احذف الشريحة', 'كنت بحفظ الملف بس نسيت', 'كنت أبغى أفتح الإكسل',
  'أمس سكر الوورد لحاله', 'كيف أسكر الوورد', 'ليش سكرت الوورد', 'وش يصير لو حذفت الشريحة', 'هل حفظت الملف',
  'متى أحفظ الملف', 'من اللي سكر الصفحة',
];
/** To the pupils, in class without his name, right after an order of his. */
const TO_PUPILS = [
  'افتح دفترك على صفحة عشرين', 'افتحوا الكتاب صفحة أربعين', 'اكتب الحل على السبورة', 'اكتب اسمك فوق', 'امسح السبورة يا أحمد',
  'امسحها وارجع مكانك', 'شيلها من هني', 'سكر الباب وراك', 'سكر الكتاب وركز', 'طفي الليت',
  'طفيها', 'اللي بعده يجي', 'غلط يا سالم', 'لا مو كذا', 'كبر خطك',
  'احذف العامل المشترك', 'اختصر الكسر', 'انقل العدد للطرف الثاني', 'حول الكسر إلى عشري', 'لا تكتب في الكتاب',
  'قلم أحمر لو سمحت', 'وقف عند السؤال الثالث', 'كمل القراءة يا محمد', 'ارجع لمكانك',
  'سكروا الدفاتر وطالعوا السبورة',
];

test('(a) his orders still give their steps, through the whole road', async () => {
  assert.ok(ORDERS.length >= 60);
  const bad = []; for (const [t, want] of ORDERS) { const d = await done(t); if (d !== want) bad.push(`${t}: ${d || 'nothing'} (should be ${want})`); }
  assert.deepEqual(bad, []);
});

test('(b) a sentence that is not an order for now does nothing, by name, in class, and right after an order', async () => {
  assert.ok(NOT_ORDERS.length + TO_PUPILS.length >= 60);
  for (const o of [{}, { opts: SESSION }, RECENT]) assert.deepEqual(await wrong(NOT_ORDERS, o), []);
  for (const o of [{ opts: SESSION }, { opts: SESSION, first: 'افتح ملف الدرس' }, { opts: SESSION, first: 'روح لشريحة ٧' }]) assert.deepEqual(await wrong(TO_PUPILS, o), []);
});

// ---------------------------------------------------------------- ORDERS-1

test('«لا تسكر الوورد» is never done, by name or within 25 s of an order', async () => {
  const no = ['لا تسكر الوورد', 'لا تسكره', 'لا تحفظ', 'لا تحذف الشريحة', 'لا تقفل المتصفح', 'لا تكتم الصوت', 'لا توقف العرض', 'لا عاد تسكر الوورد', 'لاتسكر الوورد', 'لا لا تسكر الوورد', 'يا خلفون لا تسكر الوورد', 'لا يا خلفون لا تسكر الوورد',
    'ممكن لا تسكر الوورد', 'أبغاك لا تسكر الوورد', 'لا أبغاك تسكر الوورد', 'لا نسكر الوورد الحين', 'لا أحد يسكر الوورد', 'لا تسكرون الوورد', 'خل الوورد لا تسكره', 'لا تتراجع', 'لا تفتح الوورد افتح الإكسل', 'لا تنسى تحفظ الملف'];
  assert.deepEqual(await wrong(no), []);
  assert.deepEqual(await wrong(no, RECENT), []);
});

test('a sentence that forbids goes to Claude whole, not to the quick plan', async () => {
  assert.deepEqual(await road().say('لا تسكر الوورد'), ['CLAUDE «لا تسكر الوورد»']);
  assert.equal(worthAPlan('لا تسكر الوورد'), false);
  assert.equal(parseOrder('ممكن لا تفتح الواتساب', NAMED), null); // (the live words are read here too)
});

test('«لا» before an order is still a correction', async () => {
  assert.equal(await done('لا، افتح الإكسل'), 'PC open(app=excel)');
  assert.equal(await done('لا، تراجع'), 'PC key(key=undo)');
  assert.equal(await done('لا تبويب جديد'), 'PC key(key=new_tab)');
  assert.equal(await done('لا نزل الصفحة'), 'PC key(key=page_down)');
  assert.equal(await done('لا قصدي افتح البوربوينت'), 'PC open(app=powerpoint)');
});

// ---------------------------------------------------------------- ORDERS-2 and N1

test('a bare «امسحها», «شيله», «سكره», «اللي بعده» to a pupil deletes, closes and hides nothing', async () => {
  const it = ['امسحها', 'امسحه', 'شيلها', 'شيله', 'احذفها', 'طيره', 'خلاص امسحها', 'نزلها', 'خوزه', 'الغها', 'خلصها', 'امسحها وعيدها', 'اللي بعده', 'اللي بعدها', 'بعدها', 'امسحها يا أحمد', 'طفيها'];
  for (const first of ['روح لشريحة ٧', 'افتح ملف الدرس', 'افتح الكتاب صفحة ٢٠', 'خل الخط ٢٤']) assert.deepEqual(await wrong(it, { opts: SESSION, first }), [], first);
  const close = ['سكره', 'سكرها', 'اقفلها', 'قفله', 'صكه', 'بندها', 'طفيها'];
  assert.deepEqual(await wrong(close, { opts: SESSION }), []);
  for (const first of ['روح لشريحة ٧', 'افتح الكتاب صفحة ٢٠', 'خل الخط ٢٤']) assert.deepEqual(await wrong(close, { opts: SESSION, first }), [], first);
});

test('a slide is never deleted on «ها» alone, with his name neither', async () => {
  for (const t of ['امسحها', 'شيله', 'نزلها']) assert.equal(await done(t, { first: 'روح لشريحة ٧' }), '', t);
  assert.deepEqual(parseOrder('خوز الشريحة', { named: true, recent: true })?.steps, [{ op: 'office', do: 'delete_slide' }]);
});

test('«سكره» just after a window was opened, «كبرها» after a page, and by name, are his', async () => {
  assert.equal(await done('سكره', RECENT), 'PC window(do=close)');
  assert.equal(await done('صغرها', RECENT), 'PC window(do=minimize)');
  assert.equal(await done('كبرها', { opts: SESSION, first: 'افتح الكتاب صفحة ٢٠' }), 'PC key(key=zoom_in)');
  assert.equal(await done('سكره'), 'PC window(do=close)');
  assert.equal(await done('افتح المفكرة وسكرها', { opts: SESSION }), 'PC open(app=notepad) > PC window(do=close)');
});

// ---------------------------------------------------------------- ORDERS-3 and N5

test('for later, or only if: before the order or after it, nothing is done now', async () => {
  const later = ['بعد خمس دقايق سكر الوورد', 'بعد شوي سكر العرض', 'لما أقول لك سكر الوورد', 'بعد ما أخلص سكر الوورد', 'لو خلصنا سكر الوورد', 'إذا رن الجرس سكر العرض', 'إذا طلبت منك احفظ الملف', 'الساعة عشر سكر العرض', 'آخر الحصة سكر الوورد',
    'بكرة الصبح افتح ملف الدرس', 'أول ما يدق الجرس سكر الوورد', 'لين أخلص سكر الوورد', 'خلها لين أخلص وبعدين سكرها', 'ذكرني أحفظ الملف', 'طيب بعد شوي سكر العرض', 'الفسحة سكر الوورد',
    'سكر الوورد بعد خمس دقايق', 'سكر الوورد بعد شوي', 'سكر الوورد بعدين', 'سكر الوورد لما أخلص', 'سكر الوورد إذا دق الجرس', 'سكر الوورد الساعة ١٠', 'سكر الوورد بكرة', 'سكر الوورد نهاية الحصة', 'سكر الوورد مو الحين', 'احفظ الملف بعد شوي', 'اقفل الجهاز لما أطلع', 'أبغاك تسكر الوورد بعد الحصة', 'خلك من الملف وسكره بعدين', 'ارفع الصوت بعد شوي واكتم الصوت'];
  assert.deepEqual(await wrong(later), []);
  assert.deepEqual(await wrong(later, RECENT), []);
  assert.deepEqual(await road().say('سكر الوورد لما أخلص'), ['CLAUDE «سكر الوورد لما أخلص»']); // whole, and not by the quick plan
});

test('told, or said that he did not ask: nothing is done', async () => {
  const told = ['ما قلت لك سكر الوورد', 'أنا ما قلت سكر الوورد', 'مو تسكر الوورد', 'مب لازم تسكر الوورد', 'مو لازم تحفظ', 'مو قصدي تسكر الوورد', 'ما أبغاك تسكر الصفحة', 'مو الحين تسكر الوورد', 'ممنوع تحذف الشريحة', 'إياك تسكر الوورد', 'حذاري تسكر الوورد',
    'من قال لك سكر الوورد', 'مين قال سكر الوورد', 'منو سكر الوورد', 'الولد سكر الوورد', 'خالد قال لي سكر الوورد', 'المدير قال سكروا الوورد', 'قال المدير سكر الوورد', 'كنت بسكر الوورد', 'كنت أقول سكر الوورد', 'أمس قلت لك سكر الوورد', 'بسكر الوورد', 'أنا بحفظ الملف', 'انسى سكر الوورد', 'لا حاجة تفتح الوورد', 'لا داعي تسكر الوورد', 'بلاش تسكر الوورد'];
  assert.deepEqual(await wrong(told), []);
  assert.deepEqual(await wrong(told, RECENT), []);
});

test('polite words, a complaint, a reason and «a little more» are not «later»', async () => {
  const same = { 'إذا سمحت سكر الوورد': 'PC close(app=word)', 'سكر الوورد إذا ممكن': 'PC close(app=word)', 'لو تقدر سكر الوورد': 'PC close(app=word)', 'بعد إذنك سكر الوورد': 'PC close(app=word)', 'سكر الوورد الحين': 'PC close(app=word)', 'خلصنا الدرس سكر البوربوينت': 'PC close(app=powerpoint)',
    'ما أحتاج الوورد سكره': 'PC close(app=word)', 'مو هذا افتح الوورد': 'PC open(app=word)', 'الخط مو واضح كبره': 'PC format(fmt=grow)', 'الطلاب ما يشوفون كبر الخط': 'PC format(fmt=grow)', 'قبل ما أشرح افتح ملف الدرس': 'PC file(query=الدرس)', 'سكر الصفحة قبل لا يشوفونها': 'PC key(key=close_tab)',
    'سكر الوورد وبعدين افتح الإكسل': 'PC close(app=word) > PC open(app=excel)', 'كبر الخط بعد شوي': 'PC format(fmt=grow)', 'اكتب لما نخلص الدرس نحل الواجب': 'PC type(text=لما نخلص الدرس نحل الواجب)', 'اكتب المدير قال سكروا الجوالات': 'PC type(text=المدير قال سكروا الجوالات)', 'لا مشكلة سكر الوورد': 'PC close(app=word)', 'ما تفتح الصفحة حدثها': 'PC key(key=refresh)', 'نزل لي هذا البرنامج تحت بس لا تسكره برجع له بعد شوي': 'PC window(do=minimize)' };
  for (const [t, want] of Object.entries(same)) assert.equal(await done(t), want, t);
  assert.ok(worthAPlan('لو العناوين في الوورد تصير بالعنابي يكون أحسن')); assert.ok(worthAPlan('لو تخلي عنوان الوورد يصير مثل لون الرمان')); // wishes, not «if»
});

test('a wait of five minutes in a plan is not cut to one', () => {
  assert.equal(planStep({ do: 'wait', what: '300' }), null);
  assert.deepEqual(planStep({ do: 'wait', what: '3' }), { op: 'wait', ms: 3000 });
});

// ---------------------------------------------------------------- ORDERS-6

test('what he tells his pupils, with no name and nothing just done: nothing is written, opened or closed', async () => {
  const cold = { opts: SESSION };
  assert.deepEqual(await wrong(['افتح الدفتر واكتب التاريخ', 'افتح دفترك واكتب المسألة', 'افتح دفترك واكتب العنوان والتاريخ', 'افتح الدفتر وانسخ السؤال', 'انزل تحت واكتب القانون', 'انزل سطر واكتب الناتج', 'انزل سطر جديد واكتب الحل النهائي',
    'كبر الخط واكتب من جديد', 'صغر الخط واكتب بترتيب', 'سكر النافذة', 'سكر النافذة وشغل المكيف', 'سكر النافذة وافتح الباب', 'سكر الدفتر وطالع السبورة', 'ابحث عن الجواب في الكتاب', 'ابحث عن المجهول'], cold), []);
  assert.deepEqual(await road().say('افتح الدفتر واكتب التاريخ', SESSION), ['CLAUDE «افتح الدفتر واكتب التاريخ»']);
});

test('orders for the computer without his name go on as before', async () => {
  const same = { 'افتح المفكرة واكتب مرحبا': 'PC open(app=notepad) > PC type(text=مرحبا)', 'افتح الوورد واكتب عنوان الدرس الكسور': 'PC open(app=word) > PC type(text=عنوان الدرس الكسور)', 'سكر النافذة هذي': 'PC window(do=close)', 'سكر الوورد': 'PC close(app=word)',
    'افتح ملف الكتاب': 'PC file(query=الكتاب)', 'ابحث عن قانون المساحة': 'PC search(engine=google, query=قانون المساحة)', 'افتح الدفتر': 'BRAIN tool_open_notebook action open_tool(notebook)', 'كبر الخط': 'PC format(fmt=grow)', 'سكر النافذة وافتح الإكسل': 'PC window(do=close) > PC open(app=excel)' };
  for (const [t, want] of Object.entries(same)) assert.equal(await done(t, { opts: SESSION }), want, t);
  assert.equal(await done('سكر النافذة'), 'PC window(do=close)'); // by name
  assert.equal(await done('سكر النافذة', RECENT), 'PC window(do=close)');
});

// ---------------------------------------------------------------- ORDERS-4 and HANDS-4

const box = () => { let l = []; return { all: () => l, keep: (x) => { l = x; } }; };

test('a learned order never brings back yesterday\'s slide, row or letter', () => {
  const plans = [
    ['احذف آخر شريحة', [{ do: 'slide', what: '20' }, { do: 'office', what: 'delete_slide' }]], ['احذف هالشريحة الفاضية', [{ do: 'office', what: 'delete_slide' }]], ['وديني شريحة الواجب', [{ do: 'slide', what: '7' }]],
    ['شيل صف ناصر من الكشف', [{ do: 'office', what: 'delete_row', n: 14 }]], ['روح لصفحة التمارين في الكتاب', [{ do: 'page', what: '89' }]], ['وقف الفيديو الحين', [{ do: 'keys', what: 'k' }]], ['كمل الفيديو من مكانه', [{ do: 'keys', what: 'space' }]], ['رتب الكشف مثل كل مرة', [{ do: 'office', what: 'sort', by: 'الدرجة' }]], ['اطبع نسخ للصف كله', [{ do: 'office', what: 'print', n: 31 }]],
  ];
  for (const [said, lines] of plans) { const steps = lines.map(planStep); assert.ok(steps.every(Boolean), said); assert.equal(learnFrom(said, steps, box()), null, said); assert.equal(learnMeant(said, steps, box()), null, said); }
});

test('a number he said himself, and steps that fit any file, are still learned', () => {
  assert.ok(learnFrom('ودني شريحة سبعة لو سمحت', [{ op: 'slide', n: 7 }], box()));
  assert.ok(learnFrom('اطبع لي من هذا خمسة وعشرين نسخة', [{ op: 'office', do: 'print', n: 25 }], box()));
  assert.ok(learnFrom('رتب الكشف حسب الدرجة', [{ op: 'office', do: 'sort', by: 'الدرجة' }], box()));
  assert.ok(learnMeant('زغرها شوي', [{ op: 'window', do: 'minimize' }], box()));
});

test('«احذف شريحة الواجب» another day, another file: the quick plan looks again', async () => {
  let plans = 0;
  const w = road({ plan: async (p, on) => { plans += 1; for (const s of [{ op: 'slide', n: 9 }, { op: 'office', do: 'delete_slide' }]) on(s); return { ok: true, end: 'done', steps: 2 }; } });
  await w.say('احذف شريحة الواجب'); w.wait(20 * 60000); await w.say('احذف شريحة الواجب');
  assert.equal(plans, 2);
});

// ---------------------------------------------------------------- HANDS-1 and N7

test('the column or the row he names is never dropped: not the one under the cursor', async () => {
  const which = ['خوز عمود الدرجة', 'طير عمود المشاركة', 'خوز صف احمد', 'طير صف علي', 'اجمع عمود الدرجات', 'اجمع عمود المشاركة', 'مجموع عمود الدرجة', 'كم مجموع عمود الدرجة', 'متوسط عمود الدرجة', 'رتب عمود الدرجة', 'رتب عمود الدرجة من الكبير للصغير', 'ضيف عمود المجموع', 'ضيف صف لناصر'];
  const bad = async (o) => (await wrong(which, o)).filter((x) => /office\(/.test(x));
  assert.deepEqual(await bad({ first: 'افتح الإكسل' }), []);
  assert.deepEqual(await bad({ first: 'افتح الإكسل', opts: SESSION }), []);
  assert.match(await done('احذف عمود الدرجة واحفظ'), /^PC office\(do=delete_col, by=درجه\)/); // by its name, or not at all
});

test('CLASS-16 «شغل لي مؤقت خمس دقايق» is the timer, not a program or a button of that name', async () => {
  // (seen 27 December: Chrome wrote «شغل المؤقت» as «شغلي مؤقت», and nothing happened)
  for (const [t, m] of [['شغل لي مؤقت خمس دقائق', 5], ['شغلي مؤقت خمس دقائق', 5], ['حط لي مؤقت ٥ دقايق', 5], ['حطلي مؤقت خمس دقايق', 5], ['سو لنا المؤقت دقيقتين', 2], ['ممكن تشغل لي مؤقت ٣ دقايق', 3], ['شغل المؤقت خمس دقايق', 5]]) {
    const r = recognize(t); assert.deepEqual([r.intent, r.slots.minutes], ['timer', m], t); assert.match((await road().say(t, NAMED)).join(' > '), /^BRAIN timer_started/, t);
  }
  // and the same for the other class orders: «لي / لنا» after the verb, or «اختاري» for «اختار»
  for (const [t, i] of [['اختر لنا طالب', 'pick_student'], ['اختاري طالب', 'pick_student'], ['لف لنا العجلة', 'wheel'], ['وقف لي المؤقت', 'timer_stop'], ['وقفي المؤقت', 'timer_stop'], ['سو لي أربع مجموعات', 'groups'], ['سوي لنا أربع مجموعات', 'groups'], ['ارم لي النرد', 'random_number'], ['صفر لي النقاط', 'points_reset']]) assert.equal(recognize(t).intent, i, t);
  for (const t of ['خل المؤقت', 'وقف المؤقت', 'شغل لي اليوتيوب', 'شغلي وايد اليوم', 'سو لي عرض عن المجموعات', 'حط لي صورة مؤقتة', 'اختر لي عنوان للدرس', 'اختاري الإجابة الصحيحة']) assert.notEqual(recognize(t).intent, 'timer', t);
});

test('ORDERS-15 «رتبهم من الأعلى للأدنى» is a sort, and «نزل ورقة العمل» (bring it down? go down?) is no scroll', async () => {
  for (const [t, step] of [['رتبهم من الأعلى للأدنى', 'PC office(do=sort, desc=true)'], ['رتب الدرجات من الأعلى للأدنى', 'PC office(do=sort, desc=true)'], ['رتب العمود بي من الأعلى للأدنى', 'PC office(do=sort, col=B, desc=true)'], ['نزل الصفحة شوي', 'PC key(key=page_down)']]) assert.equal((await road().say(t, NAMED)).join(' > '), step, t);
  for (const t of ['نزل ورقة العمل من الموقع هذا واطبع منها نسخة', 'نزل ورقة العمل من الموقع هذا', 'نزل ورقة العمل واطبعها']) assert.doesNotMatch((await road().say(t, NAMED)).join(' > '), /scroll|key=print/, t);
  // «العمود ب»: which one is never dropped (it summed and sorted the one he stood in)
  for (const t of ['اجمع العمود ب', 'رتب العمود ب تنازلي', 'رتب عمود ب من الأعلى للأدنى', 'احذف العمود ب']) assert.doesNotMatch((await road().say(t, NAMED)).join(' > '), /office/, t);
});

test('a column by its letter, by a number, or the one he stands in, is done at once', async () => {
  const same = { 'خوز العمود سي': 'PC office(do=delete_col, col=C)', 'خوز هالعمود': 'PC office(do=delete_col)', 'خوز صف خمسة': 'PC office(do=delete_row, n=5)', 'اجمع العمود دي': 'PC office(do=sum, col=D)', 'اجمع العمود يعطيك العافية': 'PC office(do=sum)', 'متوسط العمود دي': 'PC office(do=average, col=D)', 'رتب العمود بي من الكبير للصغير': 'PC office(do=sort, col=B, desc=true)', 'رتب حسب الدرجة': 'PC office(do=sort, by=درجه)', 'ضيف صف جديد': 'PC office(do=insert_row)' };
  for (const [t, want] of Object.entries(same)) assert.equal(await done(t), want, t);
});

test('«احفظ باسم» and «احفظ في الفلاش» never save over the open file', async () => {
  assert.deepEqual((await wrong(['احفظ باسم', 'احفظه باسم', 'احفظ الملف باسم', 'احفظ الملف باسم ثاني', 'احفظ الملف باسم اختبار نهائي', 'احفظ نسخة باسم ثاني', 'احفظ في الفلاش', 'احفظ الملف في الفلاش', 'احفظ الملف على سطح المكتب'])).filter((x) => /save/.test(x)), []); // (a button of that name is looked for, then the quick plan)
  for (const t of ['احفظ الشغل', 'احفظ كل شي', 'احفظ اللي كتبته', 'احفظ التعديلات']) assert.equal(await done(t), 'PC key(key=save)', t);
});

// ---------------------------------------------------------------- ORDERS-7

const slow = () => ({ plan: async () => ({ ok: false, end: 'slow', steps: 0 }) });

test('«لا، مو هذا» after a wrong step: Claude is told so, and never gets the bare order again', async () => {
  const w = road(slow()); await w.say('سكر النافذة');
  const got = await w.say('لا مو هذا');
  assert.equal(got.length, 1); assert.match(got[0], /^CLAUDE «سكر النافذة» \[.*مو هذا اللي يبيه.*لا تعيد/);
});

test('«لا», «غلط», «مو كذا» to a pupil within 25 s of an order take nothing back', async () => {
  const asked = [];
  for (const t of ['لا', 'غلط', 'خطأ', 'لا لا', 'لا غلط', 'غلط الجواب', 'مو كذا', 'لا مو كذا', 'مو هو', 'لا يا سالم']) {
    const w = road({ plan: async (p) => { asked.push(`${t}: ${p.text}`); return { ok: false, end: 'slow', steps: 0 }; } });
    await w.say('روح لشريحة ٧'); const got = await w.say(t, SESSION);
    assert.deepEqual(acts(got), [], t); assert.ok(!got.some((x) => /روح لشريحة/.test(x)), `${t}: ${got}`);
  }
  assert.deepEqual(asked, []);
});

test('in class he can still put an order right in his own words', async () => {
  const w = road(); await w.say('كبر الخط');
  assert.deepEqual(acts(await w.say('لا قصدي صغر الخط', SESSION)), ['PC format(fmt=shrink)']);
});

test('a question of Claude\'s is waiting: «لا» answers it, whatever was done just before', async () => {
  for (const opts of [NAMED, SESSION]) {
    const asked = []; const w = road({ plan: async (p) => { asked.push(p.text); return { ok: false, end: 'slow', steps: 0 }; } });
    await w.say('روح لشريحة ٧'); w.mind.question = { id: 1 };
    assert.deepEqual(await w.say('لا', opts), ['CLAUDE «لا»']); assert.deepEqual(asked, []);
  }
});

// ---------------------------------------------------------------- ORDERS-5

test('a two-digit number keeps its ten, with his name and without it', async () => {
  const n = { 'ثلاثة عشر': 13, 'خمسة عشر': 15, 'ثمانية عشر': 18, 'تسعة عشر': 19, 'اثنا عشر': 12, 'أحد عشر': 11, 'خمستعش': 15, 'خمسة وعشرين': 25, 'عشرة': 10 };
  const first = 'روح لشريحة ٧';
  for (const [w, v] of Object.entries(n)) for (const opts of [NAMED, SESSION]) assert.equal(await done(`روح للشريحة ${w}`, { opts, first }), `PC slide(n=${v})`, w);
  for (const opts of [NAMED, SESSION]) {
    assert.equal(await done('خل الصوت خمسة عشر', { opts, first }), 'PC pc(what=volume, value=15)');
    assert.equal(await done('كبر الخط لثمانية وعشرين', { opts, first }), 'PC format(fmt=size, value=28)');
    assert.equal(await done('خل الخط ستة عشر', { opts, first }), 'PC format(fmt=size, value=16)');
  }
  // no name and nothing just done: right, or left to Claude; never 8 and then 20
  for (const t of ['كبر الخط لثمانية وعشرين', 'خل الخط ستة وعشرين', 'روح للشريحة خمسة عشر']) assert.equal(await done(t, { opts: SESSION }), '', t);
});

test('a reading in doubt is not done without his name either', () => {
  for (const c of [{}, { recent: true, lastOp: 'open' }]) for (const t of ['سكر الكاميرا ما أريد يشوفوني', 'اكتب تحت السؤال الثالث اوجد قيمة س', 'في الجيوجبرا اكتب واي يساوي اكس تربيع ناقص ثلاثة']) assert.equal(parseOrder(t, c), null, t);
  assert.deepEqual(parseOrder('افتح جوجل كروم', {}).steps, [{ op: 'open', app: 'browser' }]);
  assert.equal(parseOrder('روح الخلية بي أربعة وحط فيها تسعة وعشرين', {}).steps.length, 2);
  assert.equal(parseOrder('ابحث في قوقل عن حل ٢س + ٣ = ١١', {}).steps[0].op, 'search');
  assert.equal(parseOrder('كم الساعة', { named: true }), null);
});

// ---------------------------------------------------------------- HANDS-5, HANDS-6, N3 and N6

/** The app's own reader and executor on real folders. ask: his words → the answer; here: what each folder holds. */
async function files(there, folders = []) {
  const root = await mkdtemp(join(tmpdir(), 'kh-orders-')); const D = (x) => join(root, x);
  for (const d of ['Desktop', 'Documents', 'Downloads', 'usb', ...folders]) await mkdir(D(d), { recursive: true });
  for (const f of there) await writeFile(D(f), 'x');
  let mem = {}; const keys = [];
  const platform = createPlatform({ platform: 'win32', shell: { openPath: async () => '' }, paths: { downloads: D('Downloads'), documents: D('Documents'), desktop: D('Desktop'), pictures: D('Desktop') }, run: async () => ({ ok: true, stdout: '' }) });
  const ex = createExecutor({ platform, getSettings: () => ({ level: 3 }), downloadsDir: D('Downloads'), journal: { read: async () => mem, write: async (x) => { mem = x; } }, fileRoots: [D('Desktop'), D('Documents'), D('Downloads')],
    hands: { call: async (op, a) => { if (op === 'keys') keys.push(a.keys); return op === 'sticks' ? { ok: true, data: D('usb') } : { ok: true }; } } });
  const all = async () => (await readdir(root, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => join(e.parentPath || e.path, e.name).slice(root.length + 1).replaceAll('\\', '/')).sort();
  return { ex, keys, all, ask: async (t) => { const { op, ...params } = parseOrder(t, NAMED_ORDER).steps[0]; assert.equal(op, 'filedo', t); return ex.run({ type: 'file_do', params }); } };
}
const NAMED_ORDER = { named: true };

test('a file is not moved to another class, nor another class\'s file taken', async () => {
  const cases = [['انقل ملف كشف الدرجات إلى مجلد الصف السابع', ['Desktop/كشف الدرجات.xlsx'], ['Documents/الصف الثامن']], ['انقل ملف درجات الصف السابع إلى الفلاش', ['Desktop/درجات الصف الثامن.xlsx'], []],
    ['انقل ملف اختبار الفصل الاول إلى الفلاش', ['Desktop/اختبار الفصل الثاني.docx'], []], ['انقل ملف كشف الدرجات إلى مجلد الصف السابع', ['Desktop/كشف الدرجات.xlsx'], ['Documents/الدرس 7']]];
  for (const [t, there, folders] of cases) { const w = await files(there, folders); const r = await w.ask(t); assert.equal(r.ok, false, t); assert.equal(r.error, 'many_files', t); assert.equal(r.data.names.length, 1); assert.deepEqual(await w.all(), there); }
  const p = road({ step: () => ({ ok: false, why: 'many_files', choices: ['الصف الثامن'] }) }); await p.say('انقل ملف كشف الدرجات إلى مجلد الصف السابع');
  assert.match(p.bubbles.at(-1), /ما لقيت هالاسم بالضبط. أقرب شي «الصف الثامن»/);
});

test('the right file and the right folder, however the class is written', async () => {
  for (const [name, folder] of [['الصف السابع', 'الصف السابع'], ['الصف السابع', 'صف سابع'], ['الصف السابع', 'الصف ٧'], ['الصف السابع', 'سابع أ'], ['الاختبارات', 'اختبارات']]) {
    const w = await files(['Desktop/كشف الدرجات.xlsx'], [`Documents/${folder}`, 'Documents/الصف الثامن']);
    assert.equal((await w.ask(`انقل ملف كشف الدرجات إلى مجلد ${name}`)).ok, true, folder); assert.deepEqual(await w.all(), [`Documents/${folder}/كشف الدرجات.xlsx`]);
  }
});

// (on Windows a stick is a drive letter: these two need one that a test can't make)
const NO_STICK = process.platform === 'win32';
test('«تراجع» after a copy to the stick, or a tidying that moved nothing, leaves an older move alone', { skip: NO_STICK }, async () => {
  const w = await files(['Downloads/عقد.pdf', 'Desktop/كشف الدرجات.xlsx']);
  assert.equal((await w.ex.run({ type: 'organize_downloads', params: {} })).data.moved, 1); const tidy = await w.all();
  assert.equal((await w.ask('انقل ملف كشف الدرجات للفلاش')).data.copied, true);
  assert.deepEqual(await w.ex.undo(), { ok: false, error: 'nothing', data: { from: 'file_do' } });
  await w.ex.run({ type: 'organize_downloads', params: {} }); assert.equal((await w.ex.undo()).ok, false);
  assert.deepEqual((await w.all()).filter((x) => /Downloads/.test(x)), tidy.filter((x) => /Downloads/.test(x)));
  // what did move is still brought back
  await w.ask('انقل ملف كشف الدرجات للمستندات'); assert.equal((await w.ex.undo()).ok, true); assert.ok((await w.all()).includes('Desktop/كشف الدرجات.xlsx'));
});

test('«هالملف», «هذا الملف», «الملف المحدد» is the file he picked', () => {
  for (const t of ['انقل هالملف للفلاش', 'انقل هذا الملف للفلاش', 'انسخ هالملف للفلاش', 'انسخ هذا الملف للفلاش', 'انقل هالملف إلى المستندات', 'انسخ الملف المحدد للفلاش', 'ود هالملف للفلاش', 'انقل هالملف لمجلد الصف السابع', 'حط نسخة من هالملف في الفلاش']) { const s = parseOrder(t, NAMED_ORDER).steps[0]; assert.equal(s.this, true, t); assert.equal(s.query, undefined, t); }
  assert.equal(parseOrder('انقل ملف الدرجات للفلاش', NAMED_ORDER).steps[0].query, 'الدرجات');
});

/** The page's own smartUndo over the real executor. */
async function takeBack(before, his) {
  const w = await files(['Desktop/كشف الدرجات.xlsx']); await before?.(w); const p = road();
  const S = { bridge: { safety: { undo: () => w.ex.undo() } }, showBubble: (t) => p.bubbles.push(t), graphPanel: {}, liveExplain: {}, bookPlane: {}, planeView: {}, solidView: {}, ink: {}, pilotUi: p.pilotUi, pilotOn: () => true };
  await new Function('S', `with (S) { ${cut('smartUndo')}; return smartUndo; }`)(S)(his); // eslint-disable-line no-new-func
  for (let i = 0; i < 20; i += 1) await new Promise((r) => { setImmediate(r); });
  return { keys: [...w.keys, ...acts(p.did)], said: p.bubbles.at(-1) };
}

test('«تراجع» when Khalfoun did nothing himself: Ctrl+Z in his program, or he is told', async () => {
  assert.deepEqual((await takeBack(null, true)).keys, ['PC key(key=undo)']);
  assert.deepEqual(await takeBack(null, false), { keys: [], said: 'ما فيه شي أتراجع عنه الحين.' }); // in class, without his name
  // after something of his own that Ctrl+Z does not take back: nothing of the teacher's is undone in its place
  if (!NO_STICK) assert.deepEqual(await takeBack((w) => w.ask('انقل ملف كشف الدرجات للفلاش'), true), { keys: [], said: 'نسخت الملف بس، والأصلي في مكانه. ما فيه شي أرجّعه.' });
  assert.deepEqual((await takeBack((w) => w.ex.run({ type: 'window_op', params: { hwnd: '12', op: 'close' } }), true)).keys, []);
});

// ---------------------------------------------------------------- ORDERS-8 and ORDERS-14

test('the older quick list no longer takes an order before the reader that knows it better', async () => {
  const want = { 'خل الصوت على خمسين': 'PC pc(what=volume, value=50)', 'خل الصوت على ستين بالمية': 'PC pc(what=volume, value=60)', 'ارفع الصوت لثمانين': 'PC pc(what=volume, value=80)', 'ارفع الصوت لين الآخر': 'PC pc(what=volume, value=100)', 'نزل الصوت لين عشرة': 'PC pc(what=volume, value=10)', 'وطي الصوت لعشرة': 'PC pc(what=volume, value=10)',
    'كبر النافذة': 'PC window(do=maximize)', 'رجع اللي مسحته': 'BRAIN key_ok action press_key(undo)', 'رجع اللي تراجعت عنه': 'BRAIN key_ok action press_key(redo)', 'صغر الزوم': 'PC key(key=zoom_out)', 'كبر الزوم': 'PC key(key=zoom_in)' };
  for (const [t, w] of Object.entries(want)) assert.equal(await done(t), w, t);
  for (const t of ['الصوت واطي', 'الصوت واطي ارفعه', 'الصوت ضعيف']) assert.equal(await done(t), 'CLASS «ارفع الصوت» action volume', t);
});

test('«الصوت طفى» is not «mute», and a complaint about the sound in class lowers nothing', async () => {
  for (const o of [{}, { opts: SESSION }, RECENT]) assert.deepEqual(await wrong(['الصوت طفى', 'الصوت طفى فجأة'], o), []);
  assert.doesNotMatch(await done('الصوت واطي ما ينسمع', { opts: SESSION }), /down/);
});

test('plain orders of the quick list stay as they were', async () => {
  const same = { 'ارفع الصوت': 'BRAIN volume_up action volume(up)', 'نزل الصوت': 'BRAIN volume_down action volume(down)', 'زيد الصوت شوي': 'BRAIN volume_up action volume(up)', 'علي الصوت': 'BRAIN volume_up action volume(up)', 'الصوت عالي': 'BRAIN volume_down action volume(down)', 'اكتم الصوت': 'BRAIN volume_mute action volume(mute)', 'كبر الشاشة': 'BRAIN key_ok action press_key(zoom_in)', 'احفظ الملف': 'BRAIN key_ok action press_key(save)' };
  for (const opts of [NAMED, SESSION]) for (const [t, want] of Object.entries(same)) assert.equal(await done(t, { opts }), want, t);
});

// ---------------------------------------------------------------- ORDERS-12

test('«اكتب التاريخ» writes the date of the day, not the word', async () => {
  const now = new Date(2026, 11, 27, 8, 5).getTime(); // the class's own clock
  const text = async (t) => /text=([^,)]*)/.exec(await done(t, { now, memory: { name: 'شاهر' } }))?.[1];
  for (const t of ['اكتب التاريخ', 'اكتب تاريخ اليوم', 'اكتب التاريخ في الوورد', 'افتح الوورد واكتب التاريخ', 'اكتب تاريخ اليوم بالأحمر', 'في المفكرة اكتب تاريخ اليوم']) assert.equal(await text(t), '٢٧ ديسمبر ٢٠٢٦', t);
  assert.equal(await text('اكتب اليوم والتاريخ'), 'الأحد ٢٧ ديسمبر ٢٠٢٦');
  assert.match(await text('اكتب الوقت'), /٨:٠٥/); assert.equal(await text('اكتب اسمي'), 'شاهر');
});

test('what the page does not know is found by the mind, and words are still written as he says them', async () => {
  const w = await wrong(['اكتب اسم المدرسة', 'اكتب أسماء الطلاب', 'اكتب البسملة', 'اكتب المجموع', 'اكتب الناتج', 'اكتب قانون المساحة', 'اكتب نفس الكلام', 'اكتب رقم الصفحة', 'اكتب التاريخ الهجري', 'اكتب التاريخ والمادة', 'اكتب عنوان الدرس']);
  assert.deepEqual(w.filter((x) => /type\(/.test(x)), []);
  for (const t of ['عنوان الدرس الكسور', 'بسم الله الرحمن الرحيم', 'الناتج يساوي خمسة', 'الدرس الأول', 'مرحبا']) assert.equal(await done(`اكتب ${t}`), `PC type(text=${t})`);
  assert.equal(parseOrder('اكتب التاريخ', { named: true }), null); // (nobody to tell the date: never the word)
});

// ---------------------------------------------------------------- ORDERS-11

test('in class, without his name, a pause in the middle of a sentence opens nothing', async () => {
  for (const s of ['افتح الواتساب', 'افتح الحاسبة', 'افتح الجيميل', 'افتح الإعدادات', 'افتح مجلد الصور', 'افتح المفكرة']) { const w = road(); assert.deepEqual(await w.live(s, false, 900), [], s); }
  const w = road(); await w.live('افتح الواتساب', false, 900); assert.deepEqual(acts(await w.say('افتح الواتساب في البيت وشوف الواجب', SESSION)), []);
  // said whole, it is still done
  assert.match(await done('افتح الواتساب', { opts: SESSION }), /^PC url\(app=whatsapp/);
});

test('his chats, mail and pictures never come up before the sentence is over, by name neither', async () => {
  for (const s of ['افتح الواتساب', 'افتح الجيميل', 'افتح مجلد الصور']) assert.deepEqual(await road().live(s, true, 900), [], s);
  assert.deepEqual(await road().live('افتح الواتساب وافتح الحاسبة', true, 900), []);
  assert.deepEqual(await road().live('افتح الحاسبة', true, 300), ['PC open(app=calculator)']); // by name, as before
  assert.deepEqual(await road().live('افتح الحاسبة وافتح المفكرة', false), ['PC open(app=calculator)']); // the next part is an order too
});

// ---------------------------------------------------------------- ORDERS-9 and ORDERS-13

test('safe class mode asks about sending and deleting by a shortcut too, and about nothing else', async () => {
  const press = async (keys, process, o = {}) => {
    const did = []; const ex = createExecutor({ platform: {}, getSettings: () => ({ level: 3, safeClass: true, ...o.settings }), activeWindow: async () => ({ ok: true, data: { process, title: o.title || 'x' } }), hands: { call: async (op, a) => { did.push(a.keys); return { ok: true }; } } });
    const r = await ex.run({ type: 'key_combo', params: { keys }, ...(o.confirmed ? { confirmed: true } : {}) }); return { r, did };
  };
  for (const [k, p, title] of [['ctrl+enter', 'OUTLOOK'], ['alt+s', 'olk'], ['ctrl+enter', 'msedge'], ['ctrl+enter', 'ms-teams'], ['delete', 'explorer', 'Program Manager'], ['ctrl+d', 'explorer', 'المستندات'], ['shift+delete', 'explorer', 'المستندات']]) {
    const { r, did } = await press(k, p, { title }); assert.equal(r.error, 'needs_yes', `${k} in ${p}`); assert.ok(r.data.question && r.data.label); assert.deepEqual(did, []);
  }
  for (const [k, p] of [['ctrl+enter', 'WINWORD'], ['delete', 'WINWORD'], ['ctrl+d', 'POWERPNT'], ['alt+f4', 'OUTLOOK'], ['ctrl+s', 'OUTLOOK'], ['ctrl+c', 'explorer']]) assert.deepEqual((await press(k, p)).did, [k], `${k} in ${p}`);
  assert.deepEqual((await press('ctrl+enter', 'OUTLOOK', { confirmed: true })).did, ['ctrl+enter']); // his yes
  assert.deepEqual((await press('ctrl+enter', 'OUTLOOK', { settings: { safeClass: false } })).did, ['ctrl+enter']);
});

test('«انسَ كل شي» forgets the learned orders too', () => {
  const m = new Memory({ ...defaultMemory(0), onboarded: true, orders: [{ key: 'احذف شريحه الواجب', parts: ['احذف'], steps: [], n: 1 }] });
  m.forget(); assert.deepEqual(m.data.orders || [], []);
});

test('with Claude off, or out of reach, the older list does none of them either', async () => {
  const off = async (t, opts) => { const w = road({ plan: null }); w.mind.on = false; return { did: acts(await w.say(t, opts)), said: w.bubbles.at(-1) }; };
  for (const t of [...NOT_ORDERS, 'لا تطفي الصوت', 'لا تكتم الصوت', 'سكر الوورد بعد شوي', 'سكر الوورد إذا دق الجرس', 'افتح الواتساب بعد الحصة']) for (const opts of [NAMED, SESSION]) assert.deepEqual((await off(t, opts)).did, [], t);
  for (const t of ['سكر النافذة', 'سكر النافذة البرد دخل', 'افتح الكتاب صفحة عشرين واكتب المسألة', 'اكتب اسمك فوق', 'اكتب الحل على السبورة', 'افتح دفترك واكتب التاريخ']) assert.deepEqual((await off(t, SESSION)).did, [], t);
  assert.match((await off('سكر الوورد بعد شوي', NAMED)).said, /ما سويت شي/); assert.equal((await off('سكر الوورد بعد شوي', SESSION)).said, undefined);
  // orders, reminders and his notebook go on
  for (const [t, want] of [['سكر الوورد', 'PC close(app=word)'], ['ارفع الصوت', 'BRAIN volume_up action volume(up)'], ['افتح الدفتر', 'BRAIN tool_open_notebook action open_tool(notebook)'], ['ذكرني بعد عشر دقايق أحفظ الملف', 'BRAIN reminder_set action reminder(10 أحفظ الملف false)']]) assert.deepEqual((await off(t, SESSION)).did, [want], t);
});
