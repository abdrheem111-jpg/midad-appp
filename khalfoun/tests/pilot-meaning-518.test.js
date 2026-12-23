// 5.18: orders by their meaning, any program by the names in its window, files and Office in one go.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseOrder, pressByName, cleanStep, stepText, flyStep } from '../src/core/pilot.js';
import { firstResult } from '../src/core/first-result.js';
import { fileDo } from '../src/main/actions/files.js';
import { validateAction } from '../src/main/actions/index.js';
import { LiveOrder, STILL_EASY_MS } from '../src/core/pilot-live.js';

const named = { named: true, recent: true };
const short = (o) => (o ? o.steps.map((s) => `${s.op}${s.do ? `.${s.do}` : ''}${s.key || s.keys ? `:${s.key || s.keys}${s.times > 1 ? `×${s.times}` : ''}` : ''}${s.app ? `(${s.app})` : ''}${s.n ? `#${s.n}` : ''}${s.value !== undefined ? `=${s.value}` : ''}${s.col ? `@${s.col}` : ''}`).join(' ') + (o.rest ? ` …${o.rest}` : '') : null);
const is = (list) => { for (const [said, want] of list) assert.equal(short(parseOrder(said, named)), want, said); };

test('the thing, what he wants with it, and how much: whatever the words and their order', () => {
  is([
    ['العيال اللي ورا ما يشوفوا قرب الصفحة شوي', 'key:zoom_in'],
    ['وصلني لآخر الملف مرة وحدة', 'key:bottom'],
    ['ليش الفيديو صغير خليه ملي الشاشة', 'combo:f'],
    ['قدم المقطع نص دقيقة', 'combo:right×6'],
    ['قصر على السماعات لين أربعين', 'pc=40'],
    ['السطوع قوي على عيوني خففه شوي', 'pc=down'],
    ['نزل الكروم تحت ما أباه يبين قدام الطلاب', 'window.minimize(browser)'],
    ['رد على البرنامج اللي كنت فيه قبل شوي', 'key:switch_window'],
    ['خط العنوان المحدد أباه ثمانية وعشرين بدل عشرين', 'format=28'],
    ['ارجع ورا سلايدين لا ثلاث', 'combo:pageup×3'],
    ['ما أريد إشعارات تطلع لي وقت الحصة طفيها', 'settings press'],
  ]);
});

test('the reason, the pupils and kind words change nothing; a second order is not swallowed', () => {
  is([
    ['خلفون سكر الوورد خلصنا منه', 'close(word)'],
    ['ما عليك أمر ردني على البوربوينت', 'focus(powerpoint)'],
    ['طلع الآلة الحاسبة وقلبها على العلمي', 'open(calculator) …وقلبها على العلمي'],
    ['انسخ الفقرة المحددة وحطها في ملف الوورد', 'key:copy focus(word) key:paste'],
    ['خذ لقطة للشاشة والصقها في شريحة جديدة', 'shot focus(powerpoint) office.new_slide key:paste'],
  ]);
});

test('inside Word, Excel and PowerPoint in one go', () => {
  is([
    ['ضيف جدول في الوورد ثلاث أعمدة وخمس صفوف لا خلها ست صفوف', 'focus(word) office.table'],
    ['كل كلمة تمرين في الملف خلها نشاط', 'office.replace'],
    ['استبدل كلمة الطلبة بكلمة الطلاب في الملف كامل', 'office.replace'],
    ['اجمع درجات العمود سي وخل المجموع يطلع تحتهم', 'office.sum@C'],
    ['رتب درجات العمود سي من الكبير للصغير', 'office.sort@C'],
    ['هالورقة اطبع منها خمسة وعشرين نسخة', 'office.print#25'],
    ['هالسلايد ما له فايدة احذفه من العرض', 'office.delete_slide'],
  ]);
  assert.deepEqual(parseOrder('ضيف جدول ثلاث أعمدة وست صفوف', named).steps[0], { op: 'office', do: 'table', rows: 6, cols: 3 });
  assert.equal(parseOrder('رتب درجات العمود سي من الكبير للصغير', named).steps[0].desc, true);
  const r = parseOrder('كل كلمة تمرين في الملف خلها نشاط', named).steps[0]; assert.deepEqual([r.find, r.with], ['تمرين', 'نشاط']);
  assert.equal(cleanStep({ op: 'office', do: 'print', n: 400 }), null); assert.equal(cleanStep({ op: 'office', do: 'format_disk' }), null);
  assert.equal(validateAction({ type: 'office_do', params: { do: 'table', rows: 2, cols: 2 } }), null); assert.equal(validateAction({ type: 'office_do', params: { do: 'x' } }), 'bad_office');
});

test('his files: moved, copied, given a name; a page of a book', () => {
  const s = (t) => parseOrder(t, named).steps[0];
  assert.deepEqual(s('ملف الدرجات انقله من التنزيلات إلى مجلد الصف السابع'), { op: 'filedo', do: 'move', query: 'الدرجات', to: { name: 'الصف السابع' } });
  assert.deepEqual(s('انسخ عرض الكسور على الفلاش'), { op: 'filedo', do: 'copy', query: 'الكسور', kind: 'powerpoint', to: { usb: true } });
  assert.deepEqual(s('بدل اسم هذا الملف وسمه خطة الأسبوع العاشر'), { op: 'filedo', do: 'rename', this: true, name: 'خطة الأسبوع العاشر' });
  assert.equal(short(parseOrder('كتاب الطالب البي دي اف افتحه على صفحة ثلاثة وستين', named)), 'file page#63');
  assert.equal(cleanStep({ op: 'filedo', do: 'rename', this: true, name: '..\\x' }), null); assert.equal(cleanStep({ op: 'filedo', do: 'delete', query: 'x' }), null);
  assert.equal(stepText(s('انسخ عرض الكسور على الفلاش')), 'أنسخ «الكسور» للفلاش');
  assert.deepEqual(flyStep({ do: 'move_file', what: 'الدرجات', text: 'التنزيلات' }), { op: 'filedo', do: 'move', query: 'الدرجات', to: { folder: 'downloads' } });
});

test('a file is really moved, copied and named; nothing is written over, and nothing outside his folders is touched', async () => {
  const home = await mkdtemp(join(tmpdir(), 'kh-')); const out = await mkdtemp(join(tmpdir(), 'kh-out-'));
  await mkdir(join(home, 'تاسع أ')); await writeFile(join(home, 'درجات الفصل.xlsx'), 'one'); await writeFile(join(home, 'تاسع أ', 'درجات الفصل.xlsx'), 'two'); await writeFile(join(out, 'secret.pdf'), 'x');
  let picked = ''; const d = { roots: [home], folderPath: (id) => (id === 'desktop' ? home : null), hands: async (op) => (op === 'picked' ? { ok: true, data: picked } : { ok: true, data: `${out}` }) };
  await writeFile(join(home, 'خطة.docx'), 'plan');
  const c = await fileDo({ do: 'copy', query: 'خطة', to: { name: 'تاسع أ' } }, d); assert.ok(c.ok, JSON.stringify(c)); assert.ok((await stat(join(home, 'خطة.docx'))).isFile());
  picked = join(home, 'درجات الفصل.xlsx');
  const m = await fileDo({ do: 'move', this: true, to: { name: 'تاسع أ' } }, d); assert.ok(m.ok); assert.equal(m.data.moves.length, 1);
  assert.deepEqual((await readdir(join(home, 'تاسع أ'))).sort(), ['خطة.docx', 'درجات الفصل (2).xlsx', 'درجات الفصل.xlsx'].sort());
  picked = join(home, 'خطة.docx'); const r = await fileDo({ do: 'rename', this: true, name: 'خطة الأسبوع' }, d); assert.ok(r.ok); assert.ok((await stat(join(home, 'خطة الأسبوع.docx'))).isFile());
  picked = join(out, 'secret.pdf'); assert.equal((await fileDo({ do: 'move', this: true, to: { folder: 'desktop' } }, d)).error, 'not_his');
  assert.equal((await fileDo({ do: 'move', query: 'ما فيه مثله', to: { folder: 'desktop' } }, d)).error, 'no_file');
  picked = join(home, 'خطة الأسبوع.docx'); const u = await fileDo({ do: 'move', this: true, to: { usb: true } }, d);
  // (on Windows only the root of a drive is a stick, and a folder is not one)
  if (process.platform === 'win32') assert.equal(u.error, 'no_stick'); else assert.ok(u.ok && u.data.copied, JSON.stringify(u));
  assert.ok((await stat(join(home, 'خطة الأسبوع.docx'))).isFile());
});

test('the first result of a search: a video says how long it is, a page its address; an ad is passed over', () => {
  const e = (id, name, type = 'Hyperlink') => ({ id, type, name, flags: '' });
  const yt = [e(1, 'YouTube Home'), e(2, 'Shorts and more things'), e(3, 'إعلان: دورة رياضيات 1 minute, 2 seconds'), e(4, 'نشيد جدول ضرب 6 للأطفال 2 minutes, 41 seconds'), e(5, 'جدول الضرب كامل 10 minutes')];
  assert.equal(firstResult(yt, { engine: 'youtube', query: 'نشيد جدول ضرب ستة' }).id, 4);
  const g = [e(1, 'تسجيل الدخول إلى الحساب'), e(2, 'الصور والفيديوهات'), e(3, 'مساحة القطاع الدائري - موضوع https://mawdoo3.com › رياضيات'), e(4, 'القطاع الدائري https://ar.wikipedia.org')];
  assert.equal(firstResult(g, { engine: 'google', query: 'مساحة القطاع الدائري' }).id, 3); assert.equal(firstResult([], {}), null);
  assert.equal(short(parseOrder('ابحث في يوتيوب عن نشيد جدول ضرب ستة وشغل أول واحد وبعدين كبره على الشاشة كلها وارفع الصوت', named)), 'search first combo:f local');
});

test('any program: a button, a tab or a menu by its own name, only when nothing else fits', () => {
  assert.deepEqual(pressByName('فعل المشاركة'), { steps: [{ op: 'press', target: { roles: null, roleWord: '', name: 'المشاركه', ordinal: null }, soft: true }], rest: '' });
  assert.equal(pressByName('وين الملف'), null); assert.equal(pressByName('افتح كلمة السر'), null); assert.equal(pressByName('سكر'), null);
  assert.equal(cleanStep(pressByName('فعل المشاركة').steps[0]).soft, true);
});

test('to the pupils: never read by meaning, not even while he works on the screen', () => {
  for (const s of ['محمد اضغط على الحاسبة زين وشوف كم يطلع لك', 'اقلب الورقة وحل السؤال اللي في ظهرها', 'سكروا الكتب', 'ارفع صوتك يا أحمد', 'كبر خطك في الدفتر', 'افتح كتابك على صفحة عشرين', 'امسح اللوح لو سمحت']) {
    assert.equal(parseOrder(s, {}), null, s); assert.equal(parseOrder(s, { recent: true })?.steps, undefined, s);
  }
  assert.equal(parseOrder('لا تكبر الصفحة', named), null);
});

test('easy things begin on a short pause, before the sentence is closed; nothing else does', () => {
  const live = new LiveOrder({ read: (t, n) => parseOrder(t, { named: n, recent: true }) });
  assert.deepEqual(live.words('كبر الصفحة شوي', 1000, true), []); assert.equal(live.waitMs(1000), STILL_EASY_MS);
  assert.equal(live.due(1000 + STILL_EASY_MS)[0].key, 'zoom_in'); assert.deepEqual(live.due(3000), []);
  live.reset(); live.words('سكر الوورد', 1000, true); assert.deepEqual(live.due(9000), []);
  live.reset(); live.words('كبر الصفحة شوي', 1000, false); assert.deepEqual(live.due(9000), []); // (his name was not said)
});

test('a word that compares is what he wants done: «أوضح», «أهدى», «أسرع»; whom it is for changes nothing', () => {
  is([
    ['خلي الصفحة أوضح للي ورا', 'key:zoom_in'], ['كبر الخط للي جالسين في الأخير', 'format'], ['سوي الخط أكبر', 'format'], ['خلي السطوع أقوى', 'pc=up'], ['خلي الصوت أعلى شي', 'pc=100'], ['سرع الفيديو', 'combo:shift+period×2'],
  ]);
  assert.deepEqual(parseOrder('خل الصوت أهدى شوي', named).steps, [{ op: 'local', text: 'نزل الصوت' }]); assert.deepEqual(parseOrder('خلي الصوت أعلى', named).steps, [{ op: 'local', text: 'ارفع الصوت' }]);
  assert.equal(parseOrder('نزل الصوت', named), null); // (its own quick road)
});
