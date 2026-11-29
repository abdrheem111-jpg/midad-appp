import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKED_PROGRAM, blockedKeys, isShellWindow } from '../src/core/shell-guard.js';
import { createExecutor } from '../src/main/actions/index.js';

test('shell guard: command lines and code runners are never opened (security audit #1)', () => {
  for (const n of ['cmd', 'Command Prompt', 'Windows PowerShell', 'PowerShell 7', 'pwsh', 'Terminal', 'Windows Terminal', 'wsl', 'Ubuntu', 'Git Bash', 'regedit', 'Registry Editor', 'mshta', 'موجه الاوامر', 'سطر الاوامر', 'باورشيل', 'بور شيل', 'سي ام دي', 'ترمينال', 'محرر التسجيل', 'Microsoft.WindowsTerminal_8wekyb3d8bbwe!App']) assert.ok(BLOCKED_PROGRAM.test(n), n);
  for (const n of ['Word', 'Microsoft PowerPoint', 'Calculator', 'GeoGebra', 'Paint', 'Notepad', 'الحاسبة', 'Snipping Tool', 'Commander Keen', 'bashir', 'Microsoft Edge']) assert.ok(!BLOCKED_PROGRAM.test(n), n);
});

test('shell guard: the keys that open «Run» and the power menu are refused', () => {
  for (const k of ['win+r', 'r+win', 'WIN+R', 'win+x', 'ctrl+shift+esc', 'shift+ctrl+esc', 'ctrl+shift+escape', 'ctrl+alt+delete']) assert.ok(blockedKeys(k), k);
  for (const k of ['ctrl+c', 'ctrl+v', 'win+d', 'alt+tab', 'ctrl+z', 'win+shift+s']) assert.ok(!blockedKeys(k), k);
});

test('shell guard: no typing into a shell, the Run box or the Start search', () => {
  for (const w of [{ process: 'powershell.exe' }, { process: 'cmd' }, { process: 'WindowsTerminal' }, { process: 'SearchHost' }, { process: 'explorer', title: 'Run' }, { process: 'explorer', title: 'تشغيل' }, { process: 'conhost', title: 'Administrator: Windows PowerShell' }, { process: 'Taskmgr', title: 'Create new task' }]) assert.ok(isShellWindow(w), JSON.stringify(w));
  for (const w of [{ process: 'chrome', title: 'Windows PowerShell tutorial - YouTube' }, { process: 'WINWORD', title: 'Administrator: notes' }, { process: 'WINWORD', title: 'درس الكسور' }, { process: 'explorer', title: 'Downloads' }, { process: 'POWERPNT' }, null]) assert.ok(!isShellWindow(w), JSON.stringify(w));
});

const exec = (extra = {}) => {
  const calls = [];
  const platform = new Proxy({}, { get: (_, k) => async (...a) => { calls.push([k, ...a]); return { ok: true }; } });
  const e = createExecutor({ platform, getSettings: () => ({ level: 3, askFirst: false }), downloadsDir: '/tmp', ...extra });
  return { e, calls };
};

test('executor: shells, Run keys and typing into a shell are refused in the main process', async () => {
  const { e, calls } = exec({ activeWindow: async () => ({ ok: true, data: { process: 'powershell', title: 'Windows PowerShell' } }) });
  assert.equal((await e.run({ type: 'open_installed', params: { name: 'Windows PowerShell' } })).error, 'blocked_program');
  assert.equal((await e.run({ type: 'open_installed', params: { name: 'موجه الاوامر' } })).error, 'blocked_program');
  assert.equal((await e.run({ type: 'key_combo', params: { keys: 'win+r' } })).error, 'blocked_keys');
  assert.equal((await e.run({ type: 'type_text', params: { text: 'Remove-Item -Recurse C:\\' } })).error, 'blocked_window');
  assert.equal((await e.run({ type: 'key_combo', params: { keys: 'ctrl+v' } })).error, 'blocked_window');
  assert.equal(calls.length, 0, 'nothing reached the system');
});

test('executor: Downloads opens only safe file types (security audit #3)', async () => {
  const { e } = exec();
  for (const name of ['x.hta', 'a.js', 'b.lnk', 'c.bat', 'd.exe', 'e.vbs', 'f.ps1', 'g.cmd', 'h.msi', 'noext']) assert.equal((await e.run({ type: 'open_download', params: { name } })).error, 'bad_file', name);
});

test('executor: a destructive action needs an explicit yes, even in direct mode (audit #2)', async () => {
  const { decide } = await import('../src/core/permissions.js');
  assert.equal(decide({ type: 'delete_files', params: {} }, { level: 3 }).confirm, true);
});

test('OCR: a Windows user name with a curly quote cannot break out of the PowerShell string (audit #8)', async () => {
  const { ocrScript } = await import('../src/main/ocr.js');
  const s = ocrScript('C:\\Users\\O’Neil\\AppData\\Local\\Temp\\k.png');
  assert.ok(s.includes("'C:\\Users\\O’’Neil\\AppData\\Local\\Temp\\k.png'"));
  assert.ok(ocrScript("C:\\it's.png").includes("'C:\\it''s.png'"));
});
