// 5.13 «الطيّار»: a whole spoken order understood on the PC, step by step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../src/core/arabic.js';
import { parseTarget } from '../src/core/ui-resolve.js';
import { parseOrder, keyCombo, soundsLikeControl, stepText, EARLY_OPS } from '../src/core/pilot.js';

const named = { named: true };
/** A short form of the steps: «open:word type:مرحبا». */
const short = (o) => (o ? o.steps.map((s) => {
  switch (s.op) {
    case 'open': case 'url': case 'close': return `${s.op}:${s.app}`;
    case 'program': return `program:${s.name}`;
    case 'folder': return `folder:${s.folder}`;
    case 'settings': return `settings:${s.page}`;
    case 'focus': return `focus:${s.app || s.name}`;
    case 'window': return `win:${s.do}${s.app || s.name ? `:${s.app || s.name}` : ''}`;
    case 'press': return `press:${s.target.name || s.target.roleWord}${s.target.ordinal != null ? `#${s.target.ordinal}` : ''}${s.button ? `:${s.button}` : ''}${s.clicks ? `:x${s.clicks}` : ''}`;
    case 'type': return `type${s.field ? `[${s.field}]` : ''}:${s.text}`;
    case 'key': return `key:${s.key}`;
    case 'combo': return `combo:${s.keys}${s.times > 1 ? `x${s.times}` : ''}`;
    case 'scroll': return `scroll:${s.dir}${s.amount}`;
    case 'search': return `search:${s.engine}:${s.query}`;
    case 'find': return `find:${s.text}`;
    case 'format': return `format:${s.fmt}${s.value ? `:${s.value}` : ''}`;
    case 'file': return `file:${s.query}${s.kind ? `:${s.kind}` : ''}`;
    case 'wait': return `wait:${s.ms}`;
    case 'local': return `local:${s.text}`;
    default: return s.op;
  }
}).join(' | ') + (o.rest ? ` >> ${o.rest}` : '') : null);

const CASES = {
  // one step
  'افتح الوورد': 'open:word',
  'يا خلفون افتح البوربوينت لو سمحت': 'open:powerpoint',
  'افتح يوتيوب': 'url:youtube',
  'افتح المتصفح': 'open:browser',
  'افتح جيوجبرا': 'program:geogebra',
  'افتح GeoGebra': 'program:geogebra',
  'افتح التنزيلات': 'folder:downloads',
  'افتح الإعدادات': 'open:settings',
  'افتح إعدادات الواي فاي': 'settings:network-wifi',
  'افتح إعدادات البلوتوث': 'settings:bluetooth',
  'افتح ملف الكسور': 'file:الكسور',
  'افتح الملف الثاني': 'press:الملف#2:x2',
  'سكر الوورد': 'close:word',
  'سكر النافذة': 'win:close',
  'صغر النافذة': 'win:minimize',
  'كبر النافذة': 'win:maximize',
  'صغر الوورد': 'win:minimize:word',
  'صغر كل النوافذ': 'key:show_desktop',
  'رجع النافذة': 'win:restore',
  'بدل بين النوافذ': 'key:switch_window',
  'روح للوورد': 'focus:word',
  'ارجع للبوربوينت': 'focus:powerpoint',
  'جيب البوربوينت قدام': 'focus:powerpoint',
  'حط الوورد يمين': 'win:right:word',
  'حرك النافذة يسار': 'win:left',
  'حط الوورد يمين والمتصفح يسار': 'win:right:word | win:left:browser',
  'احفظ الملف': 'key:save',
  'انسخ هذا والصقه في الوورد': 'key:copy | focus:word | key:paste',
  'حدد الكل': 'key:select_all',
  'اطبع الصفحة': 'key:print',
  'انزل تحت': 'scroll:down7',
  'انزل شوي': 'scroll:down3',
  'انزل في الصفحة كثير': 'scroll:down15',
  'اطلع في الصفحة': 'key:page_up',
  'روح لأول الصفحة': 'key:top',
  'روح لآخر الصفحة': 'key:bottom',
  'ارجع للصفحة السابقة': 'back',
  'اضغط انتر': 'key:enter',
  'اضغط انتر مرتين': 'combo:enterx2',
  'اضغط كنترول اس': 'combo:ctrl+s',
  'اضغط سهم يمين ثلاث مرات': 'combo:rightx3',
  'اضغط على زر حفظ': 'press:حفظ',
  'كليك يمين على الملف الأول': 'press:الملف#1:right',
  'اضغط مرتين على الملف الأول': 'press:الملف#1:x2',
  'ابحث عن المثلث القائم في قوقل': 'search:google:المثلث القائم',
  'ابحث في يوتيوب عن شرح الكسور': 'search:youtube:شرح الكسور',
  'دور على كلمة الكسور في الصفحة': 'find:الكسور',
  'شغل الفيديو': 'combo:mediaplay',
  'وقف الفيديو': 'combo:mediaplay',
  'خذ صورة للشاشة': 'shot',
  'وسط العنوان': 'office | format:center',
  'خل الخط عريض': 'format:bold',
  'خلي الكلام أحمر': 'format:color:red',
  'كبر الخط': 'format:grow',
  'اكتب السلام عليكم': 'type:السلام عليكم',
  'اكتب في خانة البحث مثلث قائم': 'type[البحث]:مثلث قائم',
  'اكتب السلام عليكم في المفكرة': 'focus:notepad | type:السلام عليكم',
  // several steps in one breath
  'افتح الوورد واكتب عنوان الدرس الكسور': 'open:word | type:عنوان الدرس الكسور',
  'افتح المفكرة واكتب السلام عليكم وبعدين احفظ': 'open:notepad | type:السلام عليكم | key:save',
  'افتح المفكرة واكتب مرحبا وحدد الكل وانسخ': 'open:notepad | type:مرحبا | key:select_all | key:copy',
  'افتح يوتيوب وابحث عن شرح الكسور': 'search:youtube:شرح الكسور',
  'افتح يوتيوب وشغل لي فيديو عن دورة الماء': 'search:youtube:دورة الماء',
  'سكر المتصفح وافتح البوربوينت': 'close:browser | open:powerpoint',
  'اضغط على إدراج واختار جدول': 'press:ادراج | press:جدول',
  'افتح الحاسبة، وبعدها صغر النافذة': 'open:calculator | win:minimize',
  'افتح الوورد وشغل مؤقت خمس دقايق': 'open:word | local:شغل مؤقت خمس دقايق',
  // the hearing drops «و» now and then
  'افتح المفكرة اكتب مرحبا': 'open:notepad | type:مرحبا',
  // he changes his mind
  'افتح الوورد لا البوربوينت': 'open:powerpoint',
  'افتح الوورد لا افتح البوربوينت': 'open:powerpoint',
};

for (const [said, want] of Object.entries(CASES)) {
  test(`«${said}»`, () => assert.equal(short(parseOrder(said, named)), want));
}

test('«اضغط على ملف» means the File button by name, then the next press', () => {
  const o = parseOrder('اضغط على قائمة ملف وبعدين اضغط على حفظ باسم', named);
  assert.equal(o.steps.length, 2);
  assert.equal(o.steps[1].target.name, 'حفظ باسم');
});

test('words to be written keep their own «و» and verbs', () => {
  assert.equal(short(parseOrder('اكتب أحمد ومحمد وعلي', named)), 'type:أحمد ومحمد وعلي');
  assert.equal(short(parseOrder('اكتب المثلثات والدوائر وغير ذلك', named)), 'type:المثلثات والدوائر وغير ذلك');
  // words or two jobs? never guessed
  assert.equal(parseOrder('اكتب حل السؤال وافتح الكتاب', named), null);
  assert.equal(parseOrder('اكتب اقرأ الدرس واكتب الواجب', named), null);
  assert.equal(short(parseOrder('اكتب مرحبا واضغط انتر', named)), 'type:مرحبا | key:enter');
  assert.equal(short(parseOrder('اكتب مرحبا وافتح الوورد', named)), 'type:مرحبا | open:word');
  assert.equal(parseOrder('اكتب مرحبا وسوي جدول', named), null); // the mind decides
});

test('what it does not know goes to the mind, after the steps it knows', () => {
  const o = parseOrder('افتح المتصفح وسوي لي ملخص عن الكسور', named);
  assert.equal(short(o), 'open:browser >> وسوي لي ملخص عن الكسور');
  // Office alone before a job for the mind: its own Office tools open the program
  assert.equal(parseOrder('افتح الوورد وسوي ورقة عمل عن الكسور', named), null);
});

test('«اكتب لي ورقة عمل…» is composing: never typed as words', () => {
  for (const s of ['افتح المفكرة واكتب ملخص بسيط لدرس فيثاغورس', 'اكتب لي ورقة عمل عن الكسور', 'افتح الايميل واكتب رسالة لولي أمر طالب', 'افتح المفكرة واكتب قصة قصيرة عن الصفر']) {
    const o = parseOrder(s, named);
    assert.ok(!o || (o.rest && o.steps.every((x) => x.op !== 'type')), s);
  }
});

test('«سكره», «كبرها», «حطها يسار» mean the window he just worked on', () => {
  assert.equal(short(parseOrder('افتح الحاسبة وكبرها', named)), 'open:calculator | win:maximize');
  assert.equal(short(parseOrder('شغل الحاسبة وحطها يسار', named)), 'open:calculator | win:left');
  assert.equal(short(parseOrder('احفظ الملف واطبعه وبعدين غلق البرنامج', named)), 'key:save | key:print | win:close');
  const o = parseOrder('اكتب الدوال الخطية وكبره', named); // the text, not the window
  assert.deepEqual(o.steps[1], { op: 'format', fmt: 'grow', on: 'typed' });
});

test('polite forms, and Omani words', () => {
  assert.equal(short(parseOrder('ممكن تفتح لي إعدادات الطابعة', named)), 'settings:printers');
  assert.equal(short(parseOrder('سير على البوربوينت والصق', named)), 'focus:powerpoint | key:paste');
  assert.equal(short(parseOrder('أبغى تاب جديد', named)), 'key:new_tab');
  assert.equal(short(parseOrder('اضغط هروب بعدين اف خمسة', named)), 'combo:esc | combo:f5');
  assert.equal(short(parseOrder('خوز هالنافذة وجيب لي الإكسل', named)), 'win:minimize | focus:excel');
});

test('names pressed one after the other', () => {
  assert.equal(short(parseOrder('اضغط ملف ثم حفظ باسم ثم اكتب واجب ثالث ثم انتر', named)), 'press:ملف | press:حفظ باسم | type:واجب ثالث | combo:enter');
});

test('«مجلد الصف العاشر» is a name, not the tenth thing', () => {
  assert.equal(parseTarget('مجلد الصف العاشر').name, normalize('الصف العاشر'));
  assert.equal(parseTarget('الملف العاشر').ordinal, 10);
});

test('something only eyes can find goes to the mind', () => {
  for (const s of ['اضغط على الشي الأزرق اللي فوق', 'اضغط على اللي جنبه', 'اضغط عليه']) assert.equal(parseOrder(s, named), null, s);
});

test('questions, «لا تفتح», words to the class, and secrets are not orders', () => {
  for (const s of ['كيف أفتح الوورد؟', 'لا تفتح الوورد', 'من فتح اليوتيوب على جهازي', 'هل تقدر تفتح الوورد', 'ليش ما انفتح الوورد', 'افتح الوورد؟', 'اكتب يا أحمد الجواب', 'اكتب في دفترك الحل', 'اكتب كلمة السر', 'افتحوا الكتاب', 'اشرح لي الكسور', 'وش هذا', 'افتح الباب', 'افتح السي ام دي', 'افتح باورشيل', 'اضغط ويندوز ار', 'سكر كل النوافذ', '']) {
    assert.equal(short(parseOrder(s, named)), null, s);
  }
});

test('the class\'s own commands stay with the class', () => {
  for (const s of ['اختار طالب', 'شغل مؤقت خمس دقايق', 'الشريحة اللي بعدها خلها حمرا']) {
    const o = parseOrder(s, named);
    assert.ok(o === null || o.steps.every((x) => x.op !== 'press'), s);
  }
  assert.equal(parseOrder('شغل مؤقت خمس دقايق واختار طالب', named), null);
});

test('in a class session «اكتب…» alone needs his name; after a step it does not', () => {
  assert.equal(parseOrder('اكتب السلام عليكم', { named: false }), null);
  assert.equal(short(parseOrder('افتح المفكرة واكتب السلام عليكم', { named: false })), 'open:notepad | type:السلام عليكم');
  assert.equal(short(parseOrder('اكتب السلام عليكم', { named: false, recent: true })), 'type:السلام عليكم');
});

test('«انزل» is Khalfoun\'s own climbing while he stands on a window', () => {
  assert.equal(parseOrder('انزل', named), null);
  assert.equal(parseOrder('انزل تحت', { ...named, perched: true }), null);
  assert.equal(short(parseOrder('انزل', { ...named, lastOp: 'scroll' })), 'scroll:down7');
});

test('shortcuts: blocked ones never come out', () => {
  assert.deepEqual(keyCombo(['كنترول', 'شفت', 'esc']), null);
  assert.deepEqual(keyCombo(['التر', 'تاب']), { keys: 'alt+tab', times: 1 });
  assert.equal(keyCombo(['حفظ']), null);
  assert.equal(keyCombo(['كنترول']), null);
});

test('only opening and going somewhere may start before he finishes', () => {
  for (const op of ['type', 'press', 'key', 'combo', 'close', 'window', 'search', 'scroll', 'file']) assert.ok(!EARLY_OPS.has(op), op);
});

test('every step has Arabic words for the list, and control sentences are known as such', () => {
  for (const said of Object.keys(CASES)) for (const s of parseOrder(said, named)?.steps || []) assert.match(stepText(s), /[\u0600-\u06FF]/);
  assert.ok(soundsLikeControl('اضغط على الزر اللي فوق يمين'));
  assert.ok(!soundsLikeControl('اشرح لي الكسور'));
});

test('more ways to say it (learned from sentences written without seeing this code)', () => {
  const want = {
    'تو سكر هالنافذه': 'win:close', 'كبر نافذة الوورد على الشاشه كامله': 'win:maximize:word', 'خلي الكروم على نص الشاشه اليمين': 'win:right:browser',
    'احفظ الملف الله يعطيك العافيه': 'key:save', 'تراجع عن اخر شي سويته': 'key:undo', 'ارفع الصفحه لين فوق': 'key:top', 'ارجع للشريحه اللي قبلها': 'key:prev_slide',
    'باغي صفحة الواي فاي مال الاعدادات': 'settings:network-wifi', 'اقفل الزووم يا خلفون': 'win:close:zoom', 'طفي الواتساب لو سمحت': 'win:close:whatsapp',
    'افتح الاعدادات وروح لصفحة الشاشه': 'open:settings | settings:display', 'سكر التبويب هذا وارجع لاول تبويب': 'key:close_tab | combo:ctrl+1',
    'طلع الوورد وعقب الصق اللي نسخته': 'open:word | key:paste', 'سوي نسخ حق الكلام المحدد': 'key:copy', 'افتح ملف خطة الدرس اللي على سطح المكتب': 'file:خطه الدرس',
    'ودني على موقع البوابه التعليميه': 'search:google:البوابه التعليميه', 'خش على الجيميل واضغط على انشاء': 'url:gmail | press:انشاء', 'روح على موقع جيوجبرا': 'url:geogebra', 'افتح جيوجبرا': 'program:geogebra',
  };
  for (const [said, steps] of Object.entries(want)) assert.equal(short(parseOrder(said, named)), steps, said);
  assert.deepEqual(parseOrder('سو حجم الخط عشرين ووسط الكلام', named).steps, [{ op: 'format', fmt: 'size', value: 20 }, { op: 'format', fmt: 'center' }]);
  assert.deepEqual(parseOrder('اكتب المعادلات الخطيه وخلها بخط عريض', named).steps[1], { op: 'format', fmt: 'bold', on: 'typed' });
  // somebody else is called, or something is to be chosen or composed: not done here
  for (const s of ['اضغط على علامة يساوي في حاسبتك يا طلال', 'افتح الوورد واكتب شهادة شكر للطالب المتفوق', 'شغل اليوتيوب ودور لي شي يناسب طلاب ضعاف في القسمه', 'افتح الباب يا سالم']) {
    const o = parseOrder(s, { named: false, recent: true }); assert.ok(!o || o.rest, s);
  }
  assert.equal(short(parseOrder('اكتب مرحبا يا صف', named)), 'type:مرحبا يا صف');
});

test('his own features keep their sentences: a PDF, the notebook, the board, a cell are not «the window in front»', async () => {
  const { ownedElsewhere } = await import('../src/core/pilot.js');
  for (const s of ['اكتب السلام عليكم ورحمة الله في ملف البي دي اف', 'اكتب مرحبا في الدفتر', 'اكتب على السبورة مرحبا', 'اكتب الناتج في الخلية بي اربعة']) assert.equal(parseOrder(s, named), null, s);
  assert.equal(ownedElsewhere('اكتب السلام عليكم ورحمة الله في ملف البي دي اف'), true);
  assert.equal(ownedElsewhere('افتح المفكرة'), false);
  assert.equal(short(parseOrder('اكتب مرحبا في الوورد', named)), 'focus:word | type:مرحبا');
});

test('words to a pupil: his name, his pen, his handwriting', () => {
  for (const s of ['اكتب اسمك على الورقه قبل لا تسلمها', 'اضغط على القلم زين خطك ما يبان', 'اكتب حلك', 'اضغط على رقم جوالك']) assert.equal(parseOrder(s, { named: false, recent: true }), null, s);
});

test('still more ways to say it, and what must stay out (from a second set written without seeing this code)', () => {
  const want = {
    'هات الحاسبه شوي': 'focus:calculator', 'بند الواتساب عن يطلع قدام الطلاب': 'win:close:whatsapp', 'احفظ الشغل قبل لا تنقطع الكهربا': 'key:save',
    'علم على الكلام كله': 'key:select_all', 'خذ نسخه من الجدول اللي معلم عليه': 'key:copy', 'وقف الفيديو لحظه': 'combo:mediaplay',
    'بطل الوورد': 'open:word', 'في التيمز اضغط الانضمام الان': 'focus:teams | press:الانضمام الان', 'في خانه البحث اكتب كتاب الرياضيات واضغط انتر': 'type[البحث]:كتاب الرياضيات | key:enter',
    'خذ صوره للشاشه وحطها في الوورد': 'shot | focus:word | key:paste', 'افتح تاب ثاني وسير على موقع جيوجبرا': 'key:new_tab | url:geogebra', 'قص هالفقره وانزل لاخر المستند والصقها': 'key:cut | key:bottom | key:paste',
  };
  for (const [said, steps] of Object.entries(want)) assert.equal(short(parseOrder(said, named)), steps, said);
  assert.deepEqual(parseOrder('وديني على سلايد رقم سبعه', named).steps, [{ op: 'slide', n: 7 }]);
  assert.deepEqual(parseOrder('حدد كل شي وخليه ازرق', named).steps[1], { op: 'format', fmt: 'color', value: 'blue' });
  assert.equal(parseOrder('ابحث في النت وقول لي اي موقع احسن حق الاختبارات', named), null);
  assert.equal(short(parseOrder('اكتب ممنوع الغش عشان النتيجة تكون عادلة', named)), 'type:ممنوع الغش عشان النتيجة تكون عادلة', 'a reason inside words to write is part of them');
});

test('a little further down is not the end of the page; the places inside Settings, the ribbon and the web', () => {
  const one = (x) => parseOrder(x, { named: true })?.steps;
  assert.deepEqual(one('نزل الصفحة تحت شوي'), [{ op: 'scroll', dir: 'down', amount: 3 }]);
  assert.deepEqual(one('نزل الصفحة تحت'), [{ op: 'scroll', dir: 'down', amount: 7 }]);
  assert.deepEqual(one('ارفع الصفحة فوق شوي'), [{ op: 'scroll', dir: 'up', amount: 3 }]);
  assert.deepEqual(one('نزل الصفحة لين تحت'), [{ op: 'key', key: 'bottom' }]);
  assert.deepEqual(one('ظهر لي سطح المكتب'), [{ op: 'key', key: 'show_desktop' }]);
  assert.deepEqual(one('افتح الإعدادات وروح على البلوتوث').at(-1), { op: 'settings', page: 'bluetooth' });
  assert.deepEqual(one('روح على إدراج واختار جدول').map((s) => s.target.name), ['ادراج', 'جدول']);
  assert.equal(one('ممكن تفتح واتساب ويب')[0].url, 'https://web.whatsapp.com');
  assert.deepEqual(one('روح على البلوتوث'), [{ op: 'settings', page: 'bluetooth' }]);
  assert.equal(parseOrder('روح على البلوتوث', {}), null); // (not said to him: it could be anything)
});

test('what he wants written keeps its signs: maths, fractions, brackets, commas inside', () => {
  const typed = (x) => parseOrder(x, { named: true })?.steps.find((s) => s.op === 'type')?.text;
  assert.equal(typed('افتح الوورد واكتب ٢س + ٣ = ١١'), '٢س + ٣ = ١١');
  assert.equal(typed('افتح المفكرة واكتب س² - ٩ = ٠'), 'س² - ٩ = ٠');
  assert.equal(typed('افتح المفكرة واكتب (س + ٢)(س - ٢)'), '(س + ٢)(س - ٢)');
  assert.equal(typed('افتح المفكرة واكتب ٣/٤'), '٣/٤');
  assert.equal(typed('افتح المفكرة واكتب ٣.١٤'), '٣.١٤');
  assert.equal(typed('اكتب س+١=٥ في الوورد'), 'س+١=٥');
  assert.equal(typed('افتح المفكرة واكتب ٥٠ % وبعدين احفظ'), '٥٠ %');
  assert.equal(typed('افتح المفكرة، واكتب ٧ - ٣ = ٤، واحفظ'), '٧ - ٣ = ٤');
  assert.equal(typed('افتح المفكرة واكتب العنوان: الدرس الأول، الوحدة الثانية.'), 'العنوان: الدرس الأول، الوحدة الثانية');
  assert.equal(typed('افتح المفكرة - واكتب مرحبا'), 'مرحبا');
  assert.equal(parseOrder('ابحث في قوقل عن حل ٢س + ٣ = ١١', { named: true }).steps[0].query, 'حل ٢س + ٣ = ١١');
});
