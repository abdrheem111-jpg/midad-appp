// The review of 5.12: HANDS-14 and the small findings about his hands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createExecutor } from '../src/main/actions/index.js';
import { fileDo } from '../src/main/actions/files.js';

const at = (process, title, run = {}) => {
  const typed = [];
  const e = createExecutor({
    platform: { typeText: async (t) => { typed.push(t); return { ok: true }; }, ...run }, getSettings: () => ({ level: 3, safeClass: false }),
    activeWindow: async () => ({ ok: true, data: { process, title } }), hands: { call: async (op, a) => { typed.push(a.text); return { ok: true, data: '' }; } },
  });
  return { e, typed };
};

test('HANDS-14: the address bar of a folder window runs what is written in it: no program is typed there', async () => {
  for (const text of ['powershell -c calc', 'cmd', '"cmd.exe" /c dir', 'C:\\Users\\x\\Downloads\\game.exe', 'mshta https://x.example/a', '\\\\server\\share\\a.bat', 'shell:startup', 'rundll32 a,b', 'ورقة.lnk']) {
    const { e, typed } = at('explorer', 'التنزيلات');
    assert.equal((await e.run({ type: 'type_text', params: { text } })).error, 'blocked_window', text);
    assert.equal((await e.run({ type: 'ui_do', params: { index: 1, op: 'set', text } })).error, 'blocked_window', text);
    assert.deepEqual(typed, []);
  }
  for (const text of ['مجلد الصف السابع', 'ورقة عمل الكسور.docx', 'C:\\Users\\x\\Documents\\خلفون', 'خطة الاسبوع (٢)', 'terms 2026']) {
    const { e } = at('explorer', 'المستندات');
    assert.notEqual((await e.run({ type: 'type_text', params: { text } })).error, 'blocked_window', text);
  }
  const word = at('winword', 'درس الحاسوب.docx');
  assert.notEqual((await word.e.run({ type: 'type_text', params: { text: 'cmd برنامج في ويندوز' } })).error, 'blocked_window', 'in Word they are only words');
});

test('HANDS (small): «احفظ كشف الغياب» twice in a day keeps what he added to the first one', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-sheet-'));
  const e = createExecutor({ platform: { openPath: async () => '' }, getSettings: () => ({ level: 3 }), documentsDir: dir });
  const save = (csv) => e.run({ type: 'save_sheet', params: { name: 'الغياب 2026-12-27', csv } });
  const first = await save('الطالب\r\n');
  assert.equal((await save('الطالب\r\n')).data.file, first.data.file, 'the same list: the same file');
  await writeFile(first.data.file, 'الطالب;ملاحظتي\r\n');
  const second = await save('الطالب\r\nسالم\r\n');
  assert.equal(await readFile(first.data.file, 'utf8'), 'الطالب;ملاحظتي\r\n');
  assert.equal(await readFile(second.data.file, 'utf8'), 'الطالب\r\nسالم\r\n');
  assert.equal((await readdir(join(dir, 'خلفون'))).length, 2);
});

test('HANDS (small): a move to a folder on another drive says why, and what to say instead', async (t) => {
  const here = await mkdtemp(join(tmpdir(), 'kh-c-')); let there;
  try { there = await mkdtemp('/dev/shm/kh-d-'); } catch { t.skip('one drive here'); return; }
  if ((await stat(here)).dev === (await stat(there)).dev) { t.skip('one drive here'); return; }
  await writeFile(join(here, 'درجات السابع.xlsx'), 'x'); await mkdir(join(there, 'الصف السابع'));
  const r = await fileDo({ do: 'move', query: 'درجات السابع', to: { name: 'الصف السابع' } }, { roots: [here, there], folderPath: () => null, hands: async () => ({ ok: false }) });
  assert.deepEqual([r.ok, r.error], [false, 'other_drive']);
  assert.deepEqual(await readdir(here), ['درجات السابع.xlsx'], 'his file stays');
  assert.match(readFileSync(new URL('../src/renderer/pilot-ui.js', import.meta.url), 'utf8'), /other_drive: '[^']*انسخ/);
});

test('HANDS (small): an answer that came late from the «which window» helper is never given to the next question', async () => {
  const main = readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const text = main.slice(main.indexOf('function foregroundInfo('), main.indexOf('const foregroundPid ='));
  const lines = []; let onData = null; const on = () => {};
  const child = { stdin: { on, write: (l) => lines.push(l) }, stdout: { setEncoding() {}, on: (_e, f) => { onData = f; } }, on, kill() {} };
  const timers = [];
  const ask = new Function('process', 'spawn', 'FG_SCRIPT', 'Buffer', 'setTimeout', 'clearTimeout', `let fgHelper = null; ${text}; return foregroundInfo;`)(
    { platform: 'win32' }, () => child, '', Buffer, (f) => { timers.push(f); return timers.length - 1; }, (i) => { timers[i] = null; });
  const first = ask();
  timers[0](); // 2.5 seconds went by
  assert.equal(await first, null);
  const second = ask();
  onData('11\tWINWORD\t5\tدرس\n'); // the late answer to the first question
  onData('22\tEXCEL\t6\tدرجات\n');
  assert.equal((await second)?.process, 'EXCEL');
});

test('SHELL-15: the box opened while Khalfoun is still starting: Windows has given the front to nobody by then, so his window is brought there', async () => {
  const main = readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  const text = main.slice(main.indexOf('async function takeFocus()'), main.indexOf('/** 3.24: the settings that are part'));
  const open = async (ms, { stolen = 0, closed = 0 } = {}) => {
    const asked = []; let front = '77'; let focused = 0;
    const win = { isDestroyed: () => false, isFocused: () => front === '42', isFocusable: () => true, setFocusable() {}, show() {}, focus() { focused += 1; }, getNativeWindowHandle: () => { const b = Buffer.alloc(8); b.writeBigUInt64LE(42n); return b; } };
    const foregroundInfo = async (request = 'fg') => { asked.push(request); if (request === 'fg') await new Promise((r) => { setTimeout(r, ms); }); else front = request.split(' ')[1]; return { pid: 9, process: 'notepad', hwnd: front, title: '' }; };
    const page = new Function('win', 'foregroundInfo', 'process', 'app', 'diag', 'handsHost', 'keepOnTop', `let pageRead = null; let takingFocus = 0; let pilot = null; let focusTimer = null; let returnPid; let returnHwnd; let lastOther; let boxAt = 0; let leftAt = 0; ${text}; return { takeFocus, leave() { leftAt = Date.now(); } };`)(
      win, foregroundInfo, { platform: 'win32', pid: 1 }, { getAppMetrics: () => [] }, { write() {} }, { call: async () => ({ ok: false, error: 'starting' }) }, () => {});
    win.focus = () => { focused += 1; if (ms < 250) front = '42'; }; // (asked at once, Windows gives it)
    await page.takeFocus();
    if (stolen) setTimeout(() => { front = '88'; }, stolen); // the program he ordered a moment ago comes up over the box
    if (closed) setTimeout(() => { front = '77'; page.leave(); }, closed);
    await new Promise((r) => { setTimeout(r, 700); });
    return { asked, focused, front };
  };
  assert.deepEqual((await open(5)).asked, ['fg'], 'at once: nothing more is asked of Windows');
  const late = await open(600); assert.deepEqual(late.asked, ['fg', 'acth 42']); assert.equal(late.front, '42'); assert.ok(late.focused >= 2);
  // SHELL-16, seen on the Windows machine 27 December: «افتح المفكرة واكتب …», the box opened at once for the next order,
  // and Notepad came up over it in that moment: the next order was typed into Notepad
  assert.equal((await open(5, { stolen: 40 })).front, '42', 'the box is brought back over the program that came up');
  assert.equal((await open(5, { closed: 60 })).front, '77', 'he closed it: it stays closed');
});

test('SHELL-17: a second and a half after an order the keyboard is still in his program, also when Windows says for a moment that no window is in front', async () => {
  // seen on the Windows machine 27 December: «FRONT 0», then the taskbar had the keyboard, and what was typed next went to Windows Search
  const main = readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8').replace(/\r/g, ''); // (Windows reads it with its own line ends)
  const text = main.slice(main.indexOf('async function focusableAgain()'), main.indexOf('/**\n * The command box closed: the focus goes back'));
  const after = async (steps, { box = false } = {}) => {
    let front = '77'; let focusable = false; let taking = 0;
    const win = { isDestroyed: () => false, isFocused: () => front === '42', isFocusable: () => focusable, setFocusable() { focusable = true; for (const [ms, f] of steps) { if (ms) setTimeout(() => { front = f; }, ms); else front = f; } if (box) setTimeout(() => { front = '42'; }, 20); } };
    const foregroundInfo = async (request = 'fg') => { await new Promise((r) => { setTimeout(r, 4); }); if (request !== 'fg') front = request.split(' ')[1]; return front === '0' ? null : { pid: 9, process: front === '55' ? 'explorer' : 'notepad', hwnd: front, title: front === '55' ? '' : 'درس' }; };
    const focusableAgain = new Function('win', 'foregroundInfo', 'keepOnTop', 'takingFocus', `${text}\nreturn focusableAgain;`)(win, foregroundInfo, () => {}, taking);
    await focusableAgain(); await new Promise((r) => { setTimeout(r, 300); });
    return front;
  };
  assert.equal(await after([[0, '55']]), '77', 'the taskbar at once, as before');
  assert.equal(await after([[0, '0'], [11, '55']]), '77', 'nobody for a moment, then the taskbar');
  assert.equal(await after([[30, '55']]), '77', 'the taskbar a moment later');
  assert.equal(await after([[30, '88']]), '88', 'he went to another program himself: he stays there');
  assert.equal(await after([], { box: true }), '42', 'the command box was opened: it keeps the keyboard');
});
