// Live checks that only make sense on a real Windows machine (run in CI on
// windows-latest): reading open windows through the PowerShell helper and
// carrying out actions with the real system.
import { execFileSync, spawn } from 'node:child_process';
import { WindowWatcher } from '../src/main/windows-watcher.js';
import { createPlatform } from '../src/main/actions/platform.js';
import { visiblePlatforms } from '../src/renderer/platforms.js';
import { OfficeHost } from '../src/main/office/office-host.js';
import { createVerifier } from '../src/main/actions/verify.js';
import { parseOcrOutput } from '../src/main/ocr.js';
import { numberLines } from '../src/core/screen-text.js';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform !== 'win32') {
  console.log('هذا الفحص لويندوز فقط.');
  process.exit(0);
}

const results = [];
const check = async (name, fn) => {
  try {
    const extra = await fn();
    results.push({ name, ok: true });
    console.log(`ok - ${name}${extra ? ` (${extra})` : ''}`);
  } catch (err) {
    results.push({ name, ok: false });
    console.log(`not ok - ${name}\n  ${err.message}`);
  }
};
const assert = (c, m) => { if (!c) throw new Error(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const running = (image) => execFileSync('tasklist', ['/FI', `IMAGENAME eq ${image}`, '/NH'], { encoding: 'utf8' }).toLowerCase().includes(image.toLowerCase());
const kill = (image) => { try { execFileSync('taskkill', ['/IM', image, '/F'], { stdio: 'ignore' }); } catch { /* not running */ } };
const ps = (script) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' }).trim();

const platform = createPlatform({
  shell: { openExternal: async () => {}, openPath: async () => '' },
  clipboard: { readText: () => ps('Get-Clipboard -Raw'), writeText: (t) => ps(`Set-Clipboard -Value '${String(t).replace(/'/g, "''")}'`) },
  paths: { downloads: '.', documents: '.', pictures: '.' },
});

await check('opening Notepad through the real command starts it', async () => {
  kill('notepad.exe');
  const r = await platform.openApp('notepad');
  assert(r.ok, JSON.stringify(r));
  let ok = false;
  for (let i = 0; i < 20 && !ok; i += 1) { await sleep(500); ok = running('notepad.exe'); }
  assert(ok, 'notepad.exe not running');
});

await check('the window helper lists real open windows with sane positions', async () => {
  const lists = [];
  const watcher = new WindowWatcher({
    onChange: (l) => lists.push(l), toDip: (r) => r, getWorkArea: () => ({ x: 0, y: 0 }), selfPid: process.pid, intervalMs: 400,
  });
  assert(await watcher.start(), 'did not start');
  for (let i = 0; i < 40 && !lists.some((l) => l.length); i += 1) await sleep(250);
  watcher.stop();
  const list = lists.find((l) => l.length);
  assert(list, `no windows reported: ${JSON.stringify(lists)}`);
  for (const w of list) assert(Number.isFinite(w.x) && w.w > 0 && w.h > 0, JSON.stringify(w));
  const plats = visiblePlatforms(list, { width: 3840, height: 2160 }, { width: 170, height: 209 });
  return `${list.length} windows, ${plats.length} platforms`;
});

await check('a window that moves is reported again with its new position', async () => {
  const lists = [];
  const watcher = new WindowWatcher({ onChange: (l) => lists.push(l), toDip: (r) => r, getWorkArea: () => ({ x: 0, y: 0 }), selfPid: process.pid, intervalMs: 300 });
  await watcher.start();
  for (let i = 0; i < 30 && !lists.some((l) => l.length); i += 1) await sleep(200);
  const before = lists.length;
  ps(`Add-Type @"
using System; using System.Runtime.InteropServices;
public static class MoveIt { [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool r); }
"@
$p = Get-Process notepad | Select-Object -First 1
[void][MoveIt]::MoveWindow($p.MainWindowHandle, 200, 300, 640, 400, $true)`);
  for (let i = 0; i < 20 && lists.length === before; i += 1) await sleep(200);
  watcher.stop();
  assert(lists.length > before, 'move not reported');
  const moved = lists.at(-1).find((w) => Math.abs(w.y - 300) < 12 && Math.abs(w.x - 200) < 12);
  assert(moved, `no window near (200,300): ${JSON.stringify(lists.at(-1))}`);
});

await check('volume keys run without errors', async () => {
  const r = await platform.volume('up');
  assert(r.ok, JSON.stringify(r));
  const d = await platform.volume('down');
  assert(d.ok, JSON.stringify(d));
});

await check('typing pastes into the program in front and keeps the clipboard', async () => {
  ps("Set-Clipboard -Value 'before-khalfoun'");
  ps('$w = New-Object -ComObject WScript.Shell; [void]$w.AppActivate((Get-Process notepad | Select-Object -First 1).Id)');
  await sleep(500);
  const r = await platform.typeText('السلام عليكم');
  assert(r.ok, JSON.stringify(r));
  assert(ps('Get-Clipboard -Raw') === 'before-khalfoun', 'clipboard not restored');
});

// 5.10 «يد ثابتة»: the same quick actions through the PowerShell that stays open, and how much
// quicker each press is than starting a new PowerShell for it (numbers printed for the log).
await check('the always-open helper brings Notepad forward from behind another window, pastes, copies, and is quicker', async () => {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const dir = join(tmpdir(), `khalfoun-keys-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  const keysHost = new OfficeHost({ tempDir: dir, scriptPath: join(ROOT, 'src', 'main', 'actions', 'keys-host.ps1'), copyName: 'khalfoun-keys-check.ps1', sta: true, timeoutMs: 60000 });
  const targetPid = Number(ps('(Get-Process notepad | Select-Object -First 1).Id'));
  const notepadPid = () => targetPid;
  const quick = createPlatform({
    shell: { openExternal: async () => {}, openPath: async () => '' },
    // readSelection empties the clipboard first, and Set-Clipboard refuses an empty value
    clipboard: { readText: () => ps('Get-Clipboard -Raw') || '', writeText: (t) => (String(t) ? ps(`Set-Clipboard -Value '${String(t).replace(/'/g, "''")}'`) : ps('Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.Clipboard]::Clear()')) },
    paths: { downloads: '.', documents: '.', pictures: '.' },
    beforeType: notepadPid,
    keysHost,
  });
  const slow = createPlatform({ shell: { openExternal: async () => {}, openPath: async () => '' }, paths: { downloads: '.', documents: '.', pictures: '.' }, beforeType: notepadPid });
  try {
    const warm = await keysHost.call('ping', {}, 60000);
    assert(warm.ok, `ping: ${JSON.stringify(warm)}`);
    // another window in front: the helper itself must bring the person's Notepad forward
    const other = Number(ps('(Start-Process notepad -PassThru).Id'));
    await sleep(1500);
    ps(`$w = New-Object -ComObject WScript.Shell; [void]$w.AppActivate(${other})`);
    await sleep(500);
    ps("Set-Clipboard -Value 'before-khalfoun'");
    const typed = await quick.typeText('steady hands 510');
    assert(typed.ok, JSON.stringify(typed));
    assert(ps('Get-Clipboard -Raw') === 'before-khalfoun', 'clipboard not restored');
    assert((await quick.pressKey('select_all')).ok, 'select all');
    const read = await quick.readSelection();
    assert(read.ok && read.data.text.includes('steady hands 510'), `Notepad holds: ${JSON.stringify(read)}`);
    try { execFileSync('taskkill', ['/PID', String(other), '/F'], { stdio: 'ignore' }); } catch { /* gone */ }
    const time = async (p) => { const t0 = Date.now(); for (let i = 0; i < 5; i += 1) { const r = await p.pressKey('bottom'); assert(r.ok, JSON.stringify(r)); } return Math.round((Date.now() - t0) / 5); };
    const viaHelper = await time(quick);
    const viaNew = await time(slow);
    const s = quick.quickStats();
    assert(s.oneOff.count === 0, `fell back to a new PowerShell ${s.oneOff.count} times (not_front?)`);
    return `per press: helper ${viaHelper} ms, new PowerShell ${viaNew} ms (each includes the 250 ms wait)`;
  } finally { keysHost.stop(); ps("Set-Clipboard -Value 'after-khalfoun'"); }
});

// Reading the screen: both OCR engines on one picture with Arabic, English and maths (the
// Arabic part is skipped, and said so, when Windows has no Arabic OCR — GitHub's runners usually don't).
await check('screen reading: Arabic + English OCR engines read one picture together (Arabic, English, maths)', async () => {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const dir = join(tmpdir(), 'khalfoun-wincheck');
  mkdirSync(dir, { recursive: true });
  const png = join(dir, 'ocr-check.png');
  const draw = `
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 1400, 520
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$f = New-Object System.Drawing.Font('Arial', 40)
$b = [System.Drawing.Brushes]::Black
$g.DrawString('Hello Khalfoun lesson one', $f, $b, 40, 30)
$fm = New-Object System.Drawing.Font('Consolas', 56)
$g.DrawString('2x + 3 = 11', $fm, $b, 40, 150)
$rtl = New-Object System.Drawing.StringFormat([System.Drawing.StringFormatFlags]::DirectionRightToLeft)
$g.DrawString('${'الدرس الأول: حل المعادلة'}', $f, $b, (New-Object System.Drawing.RectangleF(40, 300, 1320, 140)), $rtl)
$bmp.Save('${png.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
`;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(draw, 'utf16le').toString('base64')], { stdio: 'ignore' });
  const hands = new OfficeHost({ tempDir: dir, scriptPath: join(ROOT, 'src', 'main', 'brain', 'hands.ps1'), copyName: 'khalfoun-hands-check.ps1', sta: false, timeoutMs: 60000 });
  try {
    const info = await hands.call('ocr_init', {}, 60000);
    assert(info.ok && Array.isArray(info.data?.langs) && info.data.langs.length, `ocr_init: ${JSON.stringify(info)}`);
    const r = await hands.call('ocr', { path: png, langs: ['ar', 'en'] }, 60000);
    assert(r.ok, `ocr: ${JSON.stringify(r)}`);
    const parsed = parseOcrOutput(r.data);
    assert(parsed.ok, JSON.stringify(parsed));
    const lines = numberLines(parsed.data.words || []);
    const all = lines.map((l) => `[${l.lang}] ${l.text}`).join(' | ');
    assert(/hello|khalfoun|lesson/i.test(all), `English not read: ${all}`);
    const langs = info.data.langs.join('+');
    // Windows' OCR engine on a runner may skip a line of digits and symbols; then the maths part is
    // reported as not checked here (not a failure), and the merge itself is covered by unit tests
    const maths = lines.some((l) => l.lang === 'math' && /11/.test(l.text));
    // (it may read the digits but drop «+» and «=»: then it is reported, the merge is unit-tested)
    if (!maths && lines.some((l) => /11/.test(l.text))) return `${langs}; this OCR engine read the numbers but not the signs of «2x + 3 = 11» here (${all.slice(0, 120)})`;
    if (!maths && !lines.some((l) => /\d/.test(l.text))) return `${langs}; this OCR engine read no digits at all here: the maths line is not checked (${all.slice(0, 80)})`;
    assert(maths, `no maths line: ${all}`);
    if (!info.data.langs.some((l) => /^ar/i.test(l))) return `${langs}; Arabic OCR not installed here: the Arabic part is skipped`;
    assert(lines.some((l) => l.lang !== 'en' && /الدرس|المعادل/.test(l.text)), `Arabic not read: ${all}`);
    return `${langs}; ${lines.length} lines: ${all.slice(0, 160)}`;
  } finally { hands.stop(); }
});

// The fast way Khalfoun now hands a screenshot to OCR: a raw 32-bit BMP (made in milliseconds) instead of a PNG
await check('screen reading: Windows OCR reads the fast BMP picture Khalfoun makes (no slow PNG)', async () => {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { bmpFromBgra } = await import('../src/main/brain/bmp.js');
  const dir = join(tmpdir(), 'khalfoun-wincheck');
  mkdirSync(dir, { recursive: true });
  const raw = join(dir, 'ocr-raw.bin');
  const draw = `
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 1200, 300, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.DrawString('Fast picture for Khalfoun', (New-Object System.Drawing.Font('Arial', 44)), [System.Drawing.Brushes]::Black, 40, 80)
$d = $bmp.LockBits((New-Object System.Drawing.Rectangle(0, 0, 1200, 300)), [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$bytes = New-Object byte[] ($d.Stride * 300)
[System.Runtime.InteropServices.Marshal]::Copy($d.Scan0, $bytes, 0, $bytes.Length)
$bmp.UnlockBits($d)
[System.IO.File]::WriteAllBytes('${raw.replace(/'/g, "''")}', $bytes)
`;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(draw, 'utf16le').toString('base64')], { stdio: 'ignore' });
  const file = join(dir, 'ocr-fast.bmp');
  writeFileSync(file, bmpFromBgra(new Uint8Array(readFileSync(raw)), 1200, 300));
  const hands = new OfficeHost({ tempDir: dir, scriptPath: join(ROOT, 'src', 'main', 'brain', 'hands.ps1'), copyName: 'khalfoun-hands-check2.ps1', sta: false, timeoutMs: 60000 });
  try {
    await hands.call('ocr_init', {}, 60000);
    const r = await hands.call('ocr', { path: file, langs: ['ar', 'en'] }, 60000);
    assert(r.ok, `ocr of a BMP: ${JSON.stringify(r)}`);
    const words = parseOcrOutput(r.data).data?.words || [];
    const text = words.map((w) => w.text).join(' ');
    assert(/fast|picture|khalfoun/i.test(text), `BMP not read: ${text}`);
    const w = words.find((x) => /khalfoun/i.test(x.text));
    assert(!w || (w.y > 40 && w.y < 220), `upside down? ${JSON.stringify(w)}`);
    return text.slice(0, 80);
  } finally { hands.stop(); }
});

await check('UI Automation: Khalfoun reads Notepad\'s own controls, fills the text box and presses a menu', async () => {
  kill('notepad.exe');
  await platform.openApp('notepad');
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const dir = join(tmpdir(), `khalfoun-uia-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  const hands = new OfficeHost({ tempDir: dir, scriptPath: join(ROOT, 'src', 'main', 'brain', 'hands.ps1'), copyName: 'khalfoun-hands-uia.ps1', sta: false, timeoutMs: 60000 });
  try {
    let win = null;
    for (let i = 0; i < 30 && !win; i += 1) {
      await sleep(500);
      const r = await hands.call('win_list', {}, 30000);
      win = r.ok ? String(r.data || '').split('\n').map((l) => l.split('\t')).find((f) => /^notepad$/i.test(f[1])) : null;
    }
    assert(win, 'no Notepad window');
    await hands.call('win_do', { hwnd: win[0], op: 'focus' }, 30000);
    const t0 = Date.now();
    const list = await hands.call('ui_list', { hwnd: win[0] }, 60000);
    const ms = Date.now() - t0;
    assert(list.ok, `ui_list: ${JSON.stringify(list)}`);
    const els = String(list.data || '').split('\n').map((l) => l.split('\t')).filter((f) => f.length >= 4);
    assert(els.length >= 2, `too few elements: ${list.data}`);
    const box = els.find((f) => /v/.test(f[4] || '') && /Edit|Document/.test(f[1]));
    assert(box, `no fillable text box: ${els.map((f) => `${f[1]}:${f[2]}:${f[4]}`).join(' | ')}`);
    // 5.11: every list has a number; a press that names an older list is refused, nothing is done
    const gen = Number((String(list.data).match(/^G\t(\d+)$/m) || [])[1]);
    assert(Number.isInteger(gen) && gen > 0, `no list number: ${String(list.data).slice(0, 40)}`);
    const old = await hands.call('ui_do', { index: Number(box[0]), op: 'focus', gen: gen - 1 }, 30000);
    assert(!old.ok && old.error === 'stale', `an older list's press must be stale: ${JSON.stringify(old)}`);
    const words = 'Khalfoun UIA خلفون';
    const set = await hands.call('ui_do', { index: Number(box[0]), op: 'set', text: words, gen }, 30000);
    assert(set.ok, `ui_do set: ${JSON.stringify(set)}`);
    if (set.data === 'paste') { // a rich text area: the caret is there now, and Khalfoun pastes (as the executor does)
      const pasted = await platform.pasteHere(words, () => hands.call('keys', { keys: 'ctrl+v', times: 1 }, 30000));
      assert(pasted?.ok, `paste: ${JSON.stringify(pasted)}`);
    }
    await sleep(300);
    await hands.call('keys', { keys: 'ctrl+a', times: 1 }, 30000);
    await hands.call('keys', { keys: 'ctrl+c', times: 1 }, 30000);
    await sleep(300);
    const got = ps('[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Clipboard -Raw');
    assert(got.includes('Khalfoun UIA'), `the box holds: ${JSON.stringify(got)}`);
    const stale = await hands.call('ui_do', { index: 999, op: 'invoke' }, 30000);
    assert(!stale.ok && stale.error === 'stale', `an old number must say stale: ${JSON.stringify(stale)}`);
    const menu = els.find((f) => /MenuItem|Button|TabItem/.test(f[1]) && !/d/.test(f[4] || ''));
    let pressed = 'no menu here';
    if (menu) {
      const r = await hands.call('ui_do', { index: Number(menu[0]), op: 'invoke' }, 30000);
      assert(r.ok, `ui_do invoke: ${JSON.stringify(r)}`);
      pressed = `${menu[1]} «${menu[2]}» → ${r.data}`;
      await hands.call('keys', { keys: 'esc', times: 1 }, 30000);
    }
    return `${els.length} elements in ${ms} ms; filled ${box[1]}; pressed ${pressed}`;
  } finally { hands.stop(); kill('notepad.exe'); }
});

// 5.12 «يتأكد بعينه»: on real Windows, a program that opens is seen, typed words are seen on the
// page, and words that are not there are reported as not seen.
await check('Khalfoun looks that a program opened and that typed words reached the page', async () => {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const dir = join(tmpdir(), `khalfoun-verify-${Date.now()}`);
  mkdirSync(dir, { recursive: true });
  // the text is read by the keys helper, as in the app (nothing new starts while the person types)
  const keys = new OfficeHost({ tempDir: dir, scriptPath: join(ROOT, 'src', 'main', 'actions', 'keys-host.ps1'), copyName: 'khalfoun-keys-verify.ps1', sta: true, timeoutMs: 30000 });
  const misses = [];
  // the window list comes from the window watcher, as in the app
  let wins = null;
  const watcher = new WindowWatcher({ onChange: (l) => { wins = l; }, toDip: (r) => r, getWorkArea: () => ({ x: 0, y: 0 }), selfPid: process.pid, intervalMs: 400 });
  const v = createVerifier({ caretText: (skip) => keys.call('caret_text', { skip }, 30000), windowIds: () => (wins ? new Set(wins.map((w) => String(w.id))) : null), ownPids: () => [process.pid], onMiss: (m) => misses.push(m.why) });
  try {
    assert(await watcher.start(), 'the window watcher did not start');
    const pong = await keys.call('ping', {}, 30000);
    assert(pong.ok, `keys helper: ${JSON.stringify(pong)}`);
    for (let i = 0; i < 40 && !wins; i += 1) await sleep(250);
    kill('notepad.exe');
    await sleep(500);
    const open = { type: 'open_app', params: { app: 'notepad' } };
    const was = await v.before(open);
    assert(was, 'the window list could not be read');
    const r = await platform.openApp('notepad');
    assert(r.ok, JSON.stringify(r));
    const seenOpen = await v.after(open, r, was);
    assert(seenOpen === 'seen', `opening Notepad: ${seenOpen}`);
    ps('$w = New-Object -ComObject WScript.Shell; [void]$w.AppActivate((Get-Process notepad | Select-Object -First 1).Id)');
    await sleep(500);
    const words = 'Khalfoun checked this line';
    const typed = await platform.typeText(words);
    assert(typed.ok, JSON.stringify(typed));
    const seenText = await v.after({ type: 'type_text', params: { text: words } }, typed);
    const absent = await v.after({ type: 'type_text', params: { text: 'qqzz words that were never typed' } }, { ok: true });
    if (seenText !== 'seen') {
      const raw = await keys.call('caret_text', { skip: [process.pid] }, 30000).catch((e) => ({ error: String(e) }));
      assert(false, `typed words: ${seenText} (${JSON.stringify(raw).slice(0, 300)})`);
    }
    assert(absent === 'missed' && misses.includes('not_typed'), `words that are not there: ${absent}`);
    return 'open seen, typed seen, absent words reported';
  } finally { watcher.stop(); keys.stop(); kill('notepad.exe'); }
});

kill('notepad.exe');
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\n${failed} فحص فشل على ويندوز.` : '\nكل فحوصات ويندوز الحقيقية نجحت.');
process.exit(failed ? 1 : 0);
