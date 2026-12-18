// 5.4 «يضغط بالصوت»: «اضغط على زر حفظ» found in the window's own list and pressed on the PC,
// with the safety floor (password boxes, «موافق» in a «حذف؟» dialog) checked in main too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { targetRisk, targetQuestion, stripInvisible, backsOut } from '../src/core/target-risk.js';
import { parseUiLines, parsePressCommand, parseTarget, resolveTarget, nameScore, opFor } from '../src/core/ui-resolve.js';
import { createExecutor } from '../src/main/actions/index.js';
import { khalfounTools, parseUiElements } from '../src/main/brain/tools.js';
import { createVoicePress } from '../src/main/ui-voice.js';

const src = (p) => readFile(new URL(`../src/${p}`, import.meta.url), 'utf8');

// a Save dialog over Explorer (mirrored in Arabic: the list order is the window's, not left-to-right)
const WINDOW = [
  '0\tButton\tSave\t900,40,60,24\t',
  '1\tButton\tحفظ باسم\t820,40,70,24\t',
  '2\tListItem\tالدرس الأول.pdf\t700,200,120,20\t',
  '3\tListItem\tالدرس الثاني.pdf\t500,200,120,20\t',
  '4\tListItem\tالدرس الثالث.pdf\t300,200,120,20\t',
  '5\tTabItem\tالصفحة الرئيسية\t600,10,80,20\t',
  '6\tTabItem\tإدراج\t500,10,80,20\t',
  '7\tEdit\tاسم الملف\t300,400,300,24\tv',
  '8\tEdit\tكلمة المرور\t300,440,300,24\tp',
  '9\tButton\tطباعة\t100,40,60,24\td',
].join('\n');
const DIALOG = [
  '0\tButton\tموافق\t600,500,80,24\t',
  '1\tButton\tموافق\t700,600,80,24\t\tحذف الملف | هل تريد حذف «الدرس الثاني.pdf» نهائياً؟',
  '2\tButton\tإلغاء\t800,600,80,24\t\tحذف الملف | هل تريد حذف «الدرس الثاني.pdf» نهائياً؟',
].join('\n');

// ------------------------------------------------------------------ the safety floor (pure)

test('target risk: the button\'s own name, the dialog it sits in, and invisible marks', () => {
  assert.equal(targetRisk({ name: 'إرسال' })?.kind, 'send');
  assert.equal(targetRisk({ name: 'Delete' })?.kind, 'delete');
  assert.equal(targetRisk({ name: 'ح\u200Cذف' })?.kind, 'delete', 'a zero-width mark does not hide «حذف»');
  assert.equal(targetRisk({ name: 'إر\u200Fسال' })?.kind, 'send');
  assert.equal(stripInvisible('ح\u200Bذ\u202Eف'), 'حذف');
  assert.equal(targetRisk({ name: 'حفظ' }), null);
  // «موافق» is as risky as the question it answers
  const ok = targetRisk({ name: 'موافق', dialog: 'حذف الملف | هل تريد حذف الملف نهائياً؟' });
  assert.equal(ok.kind, 'delete');
  assert.equal(ok.from, 'dialog');
  assert.match(targetQuestion(ok), /^أضغط «موافق»؟ النافذة تقول إنه يحذف شي، وما ينرد\.$/);
  assert.equal(targetRisk({ name: 'OK', dialog: 'Send this message to 32 students?' })?.kind, 'send');
  assert.equal(targetRisk({ name: 'موافق', dialog: 'تم حفظ الملف' }), null);
  // backing out of the question is always safe
  assert.equal(targetRisk({ name: 'إلغاء', dialog: 'هل تريد حذف الملف؟' }), null);
  assert.equal(targetRisk({ name: 'Cancel', dialog: 'Delete 3 items?' }), null);
  assert.ok(backsOut('لا') && backsOut('Not now') && !backsOut('نعم'));
  // throwing the teacher's work away, and a password box
  assert.equal(targetRisk({ name: 'لا تحفظ' })?.kind, 'delete');
  assert.equal(targetRisk({ name: "Don't Save" })?.kind, 'delete');
  assert.equal(targetRisk({ name: 'كلمة المرور', flags: 'p' })?.kind, 'secure');
  assert.equal(targetRisk({ name: 'كلمة المرور', flags: 'd p' })?.kind, 'secure');
  assert.equal(targetRisk({ name: 'كلمة المرور', flags: 'v' }), null);
});

// ------------------------------------------------------------------ the spoken target (pure)

test('the hands\' lines: an old five-column line is read as before, a dialog column is kept', () => {
  assert.deepEqual(parseUiLines('0\tButton\tحفظ\t1,2,3,4\t'), [{ id: 0, type: 'Button', name: 'حفظ', rect: '1,2,3,4', flags: '' }]);
  assert.equal(parseUiLines(DIALOG)[1].dialog, 'حذف الملف | هل تريد حذف «الدرس الثاني.pdf» نهائياً؟');
  assert.equal(parseUiElements, parseUiLines, 'the brain\'s tools read the same lines');
});

test('«اضغط/دوس/انقر/اختار/افتح … X»: what is a press, and what keeps its own way', () => {
  assert.deepEqual(parsePressCommand('اضغط على زر حفظ'), { verb: 'press', roles: ['Button', 'SplitButton'], roleWord: 'زر', name: 'حفظ', ordinal: null });
  assert.equal(parsePressCommand('يا خلفون دوس موافق').name, 'موافق');
  assert.equal(parsePressCommand('اضغط زر «حفظ باسم»').name, 'حفظ باسم');
  assert.equal(parsePressCommand('افتح الملف الثاني').ordinal, 2);
  assert.equal(parsePressCommand('اختار التبويب الأخير').ordinal, -1);
  assert.equal(parsePressCommand('انقر ثاني تبويب').ordinal, 2);
  assert.equal(parsePressCommand('اضغط على الملف رقم ٣').ordinal, 3);
  // not presses: keys, programs and files by name, the class's own «اختار»، a plan of steps, a bare ordinal
  for (const t of ['اضغط انتر', 'اضغط كنترول اس', 'افتح الوورد', 'افتح ملف الكسور', 'اختار طالب', 'اختار الثاني',
    'افتح ملف الدرس، وروح الصفحة الخامسة', 'اضغط حفظ ثم سكر', 'شغل مؤقت', 'اضغط']) {
    assert.equal(parsePressCommand(t), null, t);
  }
  assert.deepEqual(parseTarget('الملف الثاني'), { roles: ['ListItem', 'DataItem', 'TreeItem'], roleWord: 'الملف', name: '', ordinal: 2 });
  assert.equal(parseTarget('الثاني'), null);
});

test('the spoken name finds its element: Arabic for an English button, the closest name, the window\'s own order', () => {
  const els = parseUiLines(WINDOW);
  assert.equal(nameScore('حفظ', 'Save'), 100);
  assert.equal(resolveTarget(parsePressCommand('اضغط على زر حفظ'), els).el.id, 0, '«حفظ» is «Save», not «حفظ باسم»');
  assert.equal(resolveTarget(parsePressCommand('اضغط حفظ باسم'), els).el.id, 1);
  // ordinals follow the list (Explorer is mirrored: the second file is further LEFT)
  assert.equal(resolveTarget(parsePressCommand('افتح الملف الثاني'), els).el.name, 'الدرس الثاني.pdf');
  assert.equal(resolveTarget(parsePressCommand('اختار الملف الأخير'), els).el.name, 'الدرس الثالث.pdf');
  assert.equal(resolveTarget(parsePressCommand('افتح الملف الخامس'), els), null);
  assert.equal(resolveTarget(parsePressCommand('اختار التبويب الثاني'), els).el.name, 'إدراج');
  assert.equal(resolveTarget(parsePressCommand('اضغط ادراج'), els).el.name, 'إدراج');
  // a disabled button and a name that is not there are not found
  assert.equal(resolveTarget(parsePressCommand('اضغط طباعة'), els), null);
  assert.equal(resolveTarget(parsePressCommand('اضغط زر مشاركة'), els), null);
  assert.equal(opFor(els[7]), 'focus');
  assert.equal(opFor(els[0]), 'invoke');
});

test('two «موافق»: the one in the dialog on top wins; two dialogs alike are asked about', () => {
  const els = parseUiLines(DIALOG);
  assert.equal(resolveTarget(parsePressCommand('دوس موافق'), els).el.id, 1);
  const two = parseUiLines(`${DIALOG}\n3\tButton\tموافق\t1,1,8,8\t\tنافذة ثانية`);
  const r = resolveTarget(parsePressCommand('دوس موافق'), two);
  assert.deepEqual(r.ambiguous.map((e) => e.id), [1, 3]);
  const save = parseUiLines('0\tButton\tحفظ\t1,1,2,2\t\n1\tButton\tحفظ\t5,5,2,2\t');
  assert.equal(resolveTarget(parsePressCommand('اضغط حفظ'), save).ambiguous.length, 2);
});

// ------------------------------------------------------------------ the executor checks it too

function exec({ at = '', info = '', settings = { level: 3 }, check = true } = {}) {
  const calls = [];
  const e = createExecutor({
    platform: {},
    checkTargets: check,
    getSettings: () => settings,
    hands: {
      call: async (op, args) => {
        calls.push(op);
        if (op === 'ui_at') return at === null ? { ok: false, error: 'input: x' } : { ok: true, data: at };
        if (op === 'ui_info') return { ok: true, data: info };
        return { ok: true, data: 'ok' };
      },
    },
  });
  return { e, calls };
}

test('main: a pixel click on «إرسال» needs the teacher\'s yes in safe class mode, whoever asked', async () => {
  const { e, calls } = exec({ at: 'Button\tإرسال\t10,10,60,24\t\t' });
  const r = await e.run({ type: 'mouse_click', params: { x: 30, y: 20 } });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'needs_yes');
  assert.equal(r.data.question, 'أضغط «إرسال»؟ هذا يرسل أو ينشر لناس ثانيين وما ينرد.');
  assert.deepEqual(calls, ['ui_at'], 'nothing was clicked');
  assert.equal((await e.run({ type: 'mouse_click', params: { x: 30, y: 20 }, confirmed: true })).ok, true);
  assert.ok(calls.includes('click'));
  // safe class mode off: done at once, as he asked
  assert.equal((await exec({ at: 'Button\tإرسال\t10,10,60,24\t\t', settings: { level: 3, safeClass: false } }).e.run({ type: 'mouse_click', params: { x: 30, y: 20 } })).ok, true);
  // a right click only opens a menu: nothing is read
  const right = exec({ at: 'Button\tإرسال\t10,10,60,24\t\t' });
  assert.equal((await right.e.run({ type: 'mouse_click', params: { x: 30, y: 20, button: 'right' } })).ok, true);
  assert.ok(!right.calls.includes('ui_at'));
});

test('main: «موافق» in a «حذف؟» dialog asks; a password box is never touched, even confirmed', async () => {
  const dlg = exec({ info: 'Button\tموافق\t1,1,80,24\t\tهل تريد حذف الملف؟' });
  assert.equal((await dlg.e.run({ type: 'ui_do', params: { index: 1, op: 'invoke' } })).error, 'needs_yes');
  assert.equal((await dlg.e.run({ type: 'ui_do', params: { index: 1, op: 'invoke' }, confirmed: true })).ok, true);
  const pwd = exec({ info: 'Edit\tكلمة المرور\t1,1,80,24\tp\t', at: 'Edit\tكلمة المرور\t1,1,80,24\tp\t' });
  assert.equal((await pwd.e.run({ type: 'ui_do', params: { index: 8, op: 'set', text: 'x' }, confirmed: true })).error, 'secure');
  assert.equal((await pwd.e.run({ type: 'ui_do', params: { index: 8, op: 'focus' } })).error, 'secure');
  assert.equal((await pwd.e.run({ type: 'mouse_click', params: { x: 5, y: 5 }, confirmed: true })).error, 'secure');
  // filling an ordinary box is not about its name
  const box = exec({ info: 'Edit\tإرسال إلى\t1,1,80,24\tv\t' });
  assert.equal((await box.e.run({ type: 'ui_do', params: { index: 2, op: 'set', text: 'سلام' } })).ok, true);
});

test('main: nothing under the point (or no reading) goes on as before; without the check nothing extra is asked', async () => {
  assert.equal((await exec({ at: null }).e.run({ type: 'mouse_click', params: { x: 3, y: 3 } })).ok, true);
  assert.equal((await exec({ at: '' }).e.run({ type: 'mouse_click', params: { x: 3, y: 3 } })).ok, true);
  const off = exec({ at: 'Button\tإرسال\t1,1,1,1\t\t', check: false });
  assert.equal((await off.e.run({ type: 'mouse_click', params: { x: 3, y: 3 } })).ok, true);
  assert.deepEqual(off.calls, ['click']);
});

// ------------------------------------------------------------------ Claude's tools

function tools({ list = WINDOW, run, answer = 'yes', voice } = {}) {
  const ran = []; const asked = [];
  const ctx = {
    run: async (a) => { ran.push(a); if (a.type === 'ui_list') return { ok: true, data: list }; return run ? run(a) : { ok: true }; },
    look: async () => ({}), find: async () => ({}), sleep: async () => {},
    screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) },
    ui: async (kind, p) => { if (kind === 'ask') { asked.push(p.question); return { answer }; } return {}; },
    ...(voice ? { voiceOk: () => voice } : {}),
  };
  return { t: Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x])), ran, asked };
}

test('press_named: one call finds and presses «زر حفظ»; a box is focused; two alike are listed, not pressed', async () => {
  const a = tools();
  assert.equal((await a.t.press_named.handler({ target: 'زر حفظ' })).content[0].text, 'ضغطت «Save».');
  assert.deepEqual(a.ran.at(-1), { type: 'ui_do', params: { index: 0, op: 'invoke' } });
  assert.equal((await a.t.press_named.handler({ target: 'الملف الثاني' })).content[0].text, 'ضغطت «الدرس الثاني.pdf».');
  assert.equal((await a.t.press_named.handler({ target: 'خانة اسم الملف' })).content[0].text, 'حطيت المؤشر في «اسم الملف».');
  assert.deepEqual(a.ran.at(-1).params, { index: 7, op: 'focus' });
  const two = tools({ list: '0\tButton\tحفظ\t1,1,2,2\t\n1\tButton\tحفظ\t5,5,2,2\t' });
  const r = (await two.t.press_named.handler({ target: 'حفظ' })).content[0].text;
  assert.match(r, /أكثر من واحد/);
  assert.ok(!two.ran.some((x) => x.type === 'ui_do'));
  const none = await tools().t.press_named.handler({ target: 'زر مشاركة' });
  assert.ok(none.isError);
  assert.equal(tools().t.press_named.schema.target.safeParse('x'.repeat(81)).success, false);
});

test('press_named and ui_press ask before «موافق» in a «حذف؟» dialog, and never touch a password box', async () => {
  const yes = tools({ list: DIALOG });
  assert.equal((await yes.t.press_named.handler({ target: 'موافق' })).content[0].text, 'ضغطت «موافق».');
  assert.equal(yes.asked[0], 'أضغط «موافق»؟ النافذة تقول إنه يحذف شي، وما ينرد.');
  assert.deepEqual(yes.ran.at(-1), { type: 'ui_do', params: { index: 1, op: 'invoke' }, confirmed: true });
  const no = tools({ list: DIALOG, answer: 'no' });
  assert.equal((await no.t.press_named.handler({ target: 'موافق' })).content[0].text, 'المعلم ما وافق، ما ضغطت.');
  assert.ok(!no.ran.some((x) => x.type === 'ui_do'));
  const other = tools({ list: DIALOG, voice: { ok: false, say: 'هذا مو صوت المعلم.' } });
  assert.ok((await other.t.press_named.handler({ target: 'موافق' })).isError);
  const pwd = tools();
  assert.ok((await pwd.t.press_named.handler({ target: 'خانة كلمة المرور' })).isError);
  assert.ok(!pwd.ran.some((x) => x.type === 'ui_do'));
  // ui_press reads the dialog too
  const up = tools({ list: DIALOG });
  await up.t.ui_elements.handler({});
  assert.equal((await up.t.ui_press.handler({ id: 1 })).content[0].text, 'ضغطته.');
  assert.match(up.asked[0], /النافذة تقول إنه يحذف/);
  assert.equal(up.ran.at(-1).confirmed, true);
});

test('a click the executor finds risky is asked about in the tool, and only a yes runs it again', async () => {
  const risky = (a) => (a.confirmed ? { ok: true } : { ok: false, error: 'needs_yes', data: { question: 'أضغط «إرسال»؟ هذا يرسل أو ينشر لناس ثانيين وما ينرد.' } });
  const y = tools({ run: risky });
  assert.equal((await y.t.click.handler({ x: 5, y: 5 })).content[0].text, 'نقرت.');
  assert.equal(y.asked.length, 1);
  assert.deepEqual(y.ran.map((a) => Boolean(a.confirmed)), [false, true]);
  const n = tools({ run: risky, answer: 'no' });
  const r = await n.t.click.handler({ x: 5, y: 5 });
  assert.ok(r.isError);
  assert.match(r.content[0].text, /المعلم ما وافق/);
  assert.equal(n.ran.length, 1);
  // the executor's other «needs_yes» (no question with it) is not asked here
  const plain = tools({ run: () => ({ ok: false, error: 'needs_yes' }) });
  await plain.t.click.handler({ x: 5, y: 5 });
  assert.equal(plain.asked.length, 0);
});

// ------------------------------------------------------------------ the voice path in main

test('the voice press: one clear, safe match is pressed; the rest goes to the mind (or is refused)', async () => {
  const runs = [];
  const make = (list, res = { ok: true }) => createVoicePress({ run: async (a) => { runs.push(a); return a.type === 'ui_list' ? { ok: true, data: list } : res; } });
  assert.deepEqual(await make(WINDOW).press('اضغط على زر حفظ'), { ok: true, name: 'Save', op: 'invoke' });
  assert.deepEqual(runs.at(-1), { type: 'ui_do', params: { index: 0, op: 'invoke' } });
  assert.equal((await make(WINDOW).press('افتح الملف الثالث')).name, 'الدرس الثالث.pdf');
  assert.deepEqual(await make(DIALOG).press('دوس موافق'), { ok: false, handOff: true, why: 'risky', name: 'موافق' });
  assert.deepEqual(await make(WINDOW).press('اضغط على خانة كلمة المرور'), { ok: false, why: 'secure', name: 'كلمة المرور' });
  assert.equal((await make(WINDOW).press('اضغط زر مشاركة')).why, 'not_found');
  assert.equal((await make('0\tButton\tحفظ\t1,1,2,2\t\n1\tButton\tحفظ\t5,5,2,2\t').press('اضغط حفظ')).why, 'ambiguous');
  assert.equal((await make(WINDOW).press('شغل مؤقت')).why, 'not_a_press');
  const stale = await make(WINDOW, { ok: false, error: 'stale' }).press('اضغط حفظ');
  assert.deepEqual(stale, { ok: false, handOff: true, why: 'stale', name: 'Save' });
  const low = await make(WINDOW, { ok: false, error: 'level_too_low' }).press('اضغط حفظ');
  assert.equal(low.handOff, false);
});

// ------------------------------------------------------------------ the wiring

test('the hands script: password boxes, the dialog\'s text, the stale check, two read-only ops, the MIT notice', async () => {
  const ps = await src('main/brain/hands.ps1');
  assert.match(ps, /if \(c\.IsPassword\) return \(flags \+ " p"\)\.Trim\(\);/);
  assert.match(ps, /if \(cur\.IsPassword\) throw new Exception\("secure"\);/);
  assert.match(ps, /if \(Sig\(cur\) != cacheSig\[i\][^\n]*throw new Exception\("stale"\);/);
  assert.match(ps, /c\.ClassName == "#32770"/);
  assert.match(ps, /'ui_info' \{ \$data = Ui-Info \$a \}/);
  assert.match(ps, /'ui_at' \{ \$data = Ui-At \$a \}/);
  assert.match(ps, /\$p = Check-Point \$a\.x \$a\.y\s+try \{ return \[KUia\]::At/);
  assert.match(ps, /stale\|secure\|unsupported/);
  assert.match(ps, /Freefall[\s\S]{0,120}MIT License/);
  assert.doesNotMatch(ps, /Invoke-Expression|iex |Start-Process|\[scriptblock\]/i);
});

test('the page presses by name before the mind, and the main process wires the check on Windows only', async () => {
  const overlay = await src('renderer/overlay.js');
  assert.match(overlay, /const press = !opts\.noPress && bridge\.hands\?\.pressNamed \? parsePressCommand\(t\) : null;/);
  assert.ok(overlay.indexOf('localPress(press, t, opts)') < overlay.indexOf("if (mind?.on && !opts.local) {"), 'before Claude');
  assert.match(overlay, /decide\(\{ type: 'ui_do', params: \{ index: 0, op: 'invoke' \} \}, brain\.memory\.data\)\.allowed/);
  const pre = await src('main/preload.cjs');
  assert.match(pre, /pressNamed: \(sentence\) => ipcRenderer\.invoke\('hands:press-named'/);
  const main = await src('main/main.js');
  assert.match(main, /checkTargets: process\.platform === 'win32' && !SMOKE,/);
  assert.match(main, /ipcMain\.handle\('hands:press-named', async \(event, sentence\) => \{\s+if \(!fromApp\(event\)/);
  for (const f of ['core/target-risk.js', 'core/ui-resolve.js']) assert.match(await src(f), /Freefall[\s\S]{0,140}MIT License/);
});
