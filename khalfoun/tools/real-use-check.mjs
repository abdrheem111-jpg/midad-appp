// Windows only. Uses Khalfoun the way a person does: starts the real app (not
// the self-test mode), presses Ctrl+Shift+K on the real keyboard, types an
// Arabic command with real key presses and Enter, then checks that the
// command ran. Prints Khalfoun's own diagnostics log at the end.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (process.platform !== 'win32') { console.log('Windows only; skipped.'); process.exit(0); }

const root = fileURLToPath(new URL('..', import.meta.url));
const userData = await mkdtemp(join(tmpdir(), 'khalfoun-real-'));
await writeFile(join(userData, 'settings.json'), JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
await writeFile(join(userData, 'memory.json'), JSON.stringify({ name: 'تجربة', humor: 1, onboarded: true, level: 3, interactions: 5 }));
const logFile = join(userData, 'khalfoun-log.txt');
const readLog = async () => { try { return await readFile(logFile, 'utf8'); } catch { return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(300); }
  return false;
}

const exe = process.env.KHALFOUN_APP_EXE;
const electron = createRequire(import.meta.url)('electron');
const env = { ...process.env, KHALFOUN_USER_DATA: userData, KHALFOUN_SOFTGL: '1' }; // (no graphics chip here: 5.14 draws his living body all the same)
delete env.NODE_OPTIONS;
delete env.KHALFOUN_SMOKE;
const app = spawn(exe || electron, exe ? [] : [root], { env, stdio: 'ignore' });

const PS = String.raw`
param([string]$Text)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class Keys {
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit, Size = 40)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(8)] public KEYBDINPUT ki; }
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
  static INPUT K(ushort vk, ushort scan, uint flags) { var i = new INPUT(); i.type = 1; i.ki.wVk = vk; i.ki.wScan = scan; i.ki.dwFlags = flags; return i; }
  public static void Send(INPUT[] a) { SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))); }
  public static void Combo(ushort[] vks) {
    var list = new System.Collections.Generic.List<INPUT>();
    foreach (var v in vks) list.Add(K(v, 0, 0));
    for (int i = vks.Length - 1; i >= 0; i--) list.Add(K(vks[i], 0, 2));
    Send(list.ToArray());
  }
  public static void Type(string s) {
    foreach (char c in s) { Send(new[] { K(0, c, 4), K(0, c, 4 | 2) }); System.Threading.Thread.Sleep(15); }
  }
}
"@
[Keys]::Combo(@(0x11, 0x10, 0x4B))   # Ctrl+Shift+K
Start-Sleep -Milliseconds 1500
[Keys]::Type($Text)
Start-Sleep -Milliseconds 300
[Keys]::Combo(@(0x0D))               # Enter
`;
const psFile = join(userData, 'keys.ps1');
await writeFile(psFile, `﻿${PS}`, 'utf8');
// Keys straight to the window in front, as the teacher types in his own program: no shortcut, no box.
const rawFile = join(userData, 'raw.ps1');
const copyFile = join(userData, 'copy.ps1');
const head = PS.slice(0, PS.indexOf('[Keys]::Combo(@(0x11, 0x10'));
await writeFile(rawFile, `\uFEFF${head}foreach ($c in $Text.ToCharArray()) { [Keys]::Type([string]$c); Start-Sleep -Milliseconds 110 }\n`, 'utf8');
await writeFile(copyFile, `\uFEFF${head}[Keys]::Combo(@(0x11, 0x41)); Start-Sleep -Milliseconds 300; [Keys]::Combo(@(0x11, 0x43)); Start-Sleep -Milliseconds 400\n[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw\n`, 'utf8');
const ps = (file, text) => { try { return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file, '-Text', text], { encoding: 'utf8' }); } catch { return ''; } };
// Only what the log says after this command counts as its answer: an earlier «key_combo … → ok» does not.
let mark = 0;
const said = async () => (await readLog()).slice(mark);
const typeCommand = (text) => { try { mark = readFileSync(logFile, 'utf8').length; } catch { mark = 0; } execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile, '-Text', text], { stdio: 'inherit' }); };
const notepadCount = () => {
  try { return execFileSync('powershell', ['-NoProfile', '-Command', '(Get-Process notepad -ErrorAction SilentlyContinue | Measure-Object).Count'], { encoding: 'utf8' }).trim(); } catch { return '0'; }
};

// Which window is in front, with its class, each time it changes: printed beside Khalfoun's own log.
const WATCH = String.raw`
Add-Type -Name W -Namespace K -MemberDefinition @'
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
'@
$was = [IntPtr](-1)
while ($true) {
  $h = [K.W]::GetForegroundWindow()
  if ($h -ne $was) {
    $was = $h; $p = 0; [void][K.W]::GetWindowThreadProcessId($h, [ref]$p)
    $c = New-Object System.Text.StringBuilder 256; [void][K.W]::GetClassName($h, $c, 256)
    $t = New-Object System.Text.StringBuilder 256; [void][K.W]::GetWindowText($h, $t, 256)
    [Console]::Out.WriteLine([DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ') + " FRONT $([long]$h) pid $p [$c]"); [Console]::Out.Flush()
  }
  Start-Sleep -Milliseconds 10
}
`;
let fronts = '';
const watch = spawn('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(WATCH, 'utf16le').toString('base64')], { stdio: ['ignore', 'pipe', 'ignore'] });
watch.stdout.on('data', (d) => { fronts += d; });

const results = [];
const step = (name, ok, extra) => { results.push({ name, ok }); console.log(`${ok ? 'ok' : 'not ok'} - ${name}${!ok && extra ? `\n  ${extra}` : ''}`); };
try {
  step('app starts and writes its log', await until(async () => /shortcuts/.test(await readLog()), 30000));
  step('keyboard shortcuts registered', /"Ctrl\+Shift\+K":true/.test(await readLog()), (await readLog()).split('\n').find((l) => l.includes('shortcuts')));
  await sleep(4000); // let the greeting finish

  // KHALFOUN_PART: 'first' or 'together' runs one half alone (two machines at the same time); nothing = both
  if (process.env.KHALFOUN_PART !== 'together') {
  typeCommand('كم الساعة');
  step('typed «كم الساعة» reaches him', await until(async () => /heard «كم الساعة» → time/.test(await said()), 10000));
  // The speech bubble must show the whole sentence, not stay empty.
  const bubbleRe = /bubble «[^»]*[٠-٩][^»]*» shows (\d+)\/(\d+) chars.*frames\/s=(\d+)/;
  await until(async () => bubbleRe.test(await said()), 8000);
  const m = bubbleRe.exec(await said());
  step('the time reply is fully written in the bubble', m && m[1] === m[2] && Number(m[2]) > 3, m ? m[0] : 'no bubble report');
  step('Khalfoun keeps drawing (frames per second)', m && Number(m[3]) >= 20, m ? `frames/s=${m[3]}` : 'no report');

  const before = Number(notepadCount());
  typeCommand('افتح المفكرة');
  const heard = await until(async () => /heard «افتح المفكرة»/.test(await said()), 10000);
  step('typed «افتح المفكرة» reaches him', heard);
  step('the open action runs', await until(async () => /action open_app .*→ ok/.test(await said()), 10000));
  step('Notepad actually opens', await until(async () => Number(notepadCount()) > before, 10000), `notepad processes: ${notepadCount()}`);

  // Follow-up: «سكرها» closes what he just opened.
  await sleep(1500);
  typeCommand('سكرها');
  step('«سكرها» closes Notepad', await until(async () => Number(notepadCount()) <= before, 10000), `notepad processes: ${notepadCount()}`);

  // 5.13 «الطيّار»: a whole order, done step by step, each step waiting for the window it needs
  await sleep(1500);
  const t0 = Date.now();
  typeCommand('افتح المفكرة واكتب صباح الخير يا طلاب');
  const flew = await until(async () => /action type_text \{"text":"صباح الخير يا طلاب"[^\n]*→ ok/.test(await said()), 20000);
  step('«افتح المفكرة واكتب صباح الخير يا طلاب»: opened, awaited, written', flew, (await said()).split('\n').filter((l) => /pilot|type_text/.test(l)).slice(-6).join('\n  '));
  if (flew) console.log(`  (${Date.now() - t0} ms, the typing of the order included)`);
  await sleep(800);
  typeCommand('حدد الكل وانسخ');
  await until(async () => /action key_combo \{"keys":"ctrl\+c"\} → ok/.test(await said()), 8000);
  await sleep(600);
  let note = '';
  try { note = execFileSync('powershell', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw'], { encoding: 'utf8' }); } catch { /* empty */ }
  step('…and the words are in Notepad, once', note.split('صباح الخير يا طلاب').length === 2, `clipboard: ${JSON.stringify(note.slice(0, 80))}`);
  try { execFileSync('taskkill', ['/IM', 'notepad.exe', '/F'], { stdio: 'ignore' }); } catch { /* none */ }
  await sleep(1000);

  // Dictation into a fresh Notepad, then «حدد الكل» + «انسخ» to read back what landed there.
  typeCommand('افتح المفكرة');
  await until(async () => Number(notepadCount()) > before, 10000);
  await sleep(2500);
  // Make sure Notepad is the window in front, as when a person clicks into it.
  try { execFileSync('powershell', ['-NoProfile', '-Command', '$p = Get-Process notepad | Sort-Object StartTime -Descending | Select-Object -First 1; (New-Object -ComObject WScript.Shell).AppActivate($p.Id) | Out-Null'], { stdio: 'ignore' }); } catch { /* best effort */ }
  await sleep(500);
  typeCommand('ابدأ الإملاء');
  step('dictation starts', await until(async () => /heard «ابدأ الإملاء» → dictation_start/.test(await said()), 8000));
  typeCommand('مرحبا فاصلة هذا اختبار');
  step('a dictated sentence is typed with punctuation', await until(async () => /action type_text \{"text":"مرحبا، هذا اختبار "\} → ok/.test(await said()), 10000));
  typeCommand('خلاص');
  await until(async () => /heard «خلاص» → dictation_done/.test(await said()), 8000);
  typeCommand('حدد الكل');
  await until(async () => /action (?:press_key \{"key":"select_all"\}|key_combo \{"keys":"ctrl\+a"\}) → ok/.test(await said()), 8000);
  typeCommand('انسخ');
  await until(async () => /action press_key \{"key":"copy"\} → ok/.test(await said()), 8000);
  await sleep(800);
  let clip = '';
  try { clip = execFileSync('powershell', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw'], { encoding: 'utf8' }); } catch { /* empty */ }
  step('the dictated words really reached Notepad (copied back by voice)', clip.includes('مرحبا، هذا اختبار'), `clipboard: ${JSON.stringify(clip.slice(0, 80))}`);

  // Eyes: the selection (still selected in Notepad) is read with «شو مكتوب».
  typeCommand('شو مكتوب');
  step('«شو مكتوب» reads the selected text in Notepad', await until(async () => /action read_selection \{\} → ok text\(\): «مرحبا، هذا اختبار/.test(await said()), 10000));
  // Eyes: English words typed into Notepad are read back from the screen with Windows OCR.
  typeCommand('ابدأ الإملاء');
  await until(async () => /heard «ابدأ الإملاء» → dictation_start/.test(await said()), 8000);
  typeCommand('Khalfoun can read this screen');
  await until(async () => /Khalfoun can read this screen \"\} → ok/.test(await said()), 10000);
  typeCommand('خلاص');
  await sleep(1500);
  typeCommand('اقرأ الشاشة');
  step('«اقرأ الشاشة» reads words on the screen with Windows OCR', await until(async () => /(action read_screen \{\} → ok text\([^)]*\)|present: read \w+ \d+ lines):? «[^»]*(Khalfoun|read this screen|Notepad|File Edit)/i.test(await said()), 45000));

  // Any installed program by its Arabic name, found in the Start menu.
  typeCommand('افتح لوحة التحكم');
  step('«افتح لوحة التحكم» finds and opens an installed program', await until(async () => /action open_installed .*→ ok/.test(await said()), 15000));
  // …but never a command line (security: a hidden instruction must not reach one)
  typeCommand('افتح باورشيل');
  step('«افتح باورشيل» is refused for safety', await until(async () => /action open_installed .*→ failed: blocked_program/.test(await said()), 15000));

  }
  if (process.env.KHALFOUN_PART !== 'first') {
  // 5.14: he explains with his living body, and the teacher works on the same PC meanwhile
  try { execFileSync('taskkill', ['/IM', 'notepad.exe', '/F'], { stdio: 'ignore' }); } catch { /* none */ }
  await sleep(1000);
  const none = Number(notepadCount());
  typeCommand('افتح المفكرة');
  await until(async () => Number(notepadCount()) > none, 10000);
  await sleep(2500);
  typeCommand('اشرح دورة الماء');
  step('«اشرح دورة الماء»: his living body explains in the card', await until(async () => /living: his body is in the card/.test(await said()), 15000), (await said()).split('\n').slice(-6).join('\n  '));
  await sleep(2500); // (longer than the second and a half after which the taskbar once took the focus)
  const frontsBefore = fronts.length;
  const mine = 'he moves and I write 12345 and no key is lost';
  ps(rawFile, mine);
  const moved = fronts.slice(frontsBefore).trim();
  const got = ps(copyFile, 'copy');
  step('what the teacher types in Notepad while he moves arrives whole', got.trim() === mine, `Notepad: ${JSON.stringify(got.slice(0, 120))}`);
  step('…the window in front never changed meanwhile', moved === '', moved);
  step('…and he was explaining all that time', !/left the card|the explanation waits/.test(await said()), (await said()).split('\n').slice(-6).join('\n  '));

  const one = Number(notepadCount());
  typeCommand('افتح المفكرة');
  step('an order while he explains is done: Notepad opens, the explanation waits', await until(async () => Number(notepadCount()) > one && /the explanation waits/.test(await said()), 12000), `notepad processes: ${notepadCount()}`);
  await sleep(2000);
  typeCommand('سكرها');
  step('«سكرها» closes that program, not the card', await until(async () => Number(notepadCount()) <= one, 10000) && !/closes his card/.test(await said()), `notepad processes: ${notepadCount()}`);
  await sleep(1000);
  typeCommand('سكرها');
  step('…and said again it closes the card, not his other program', await until(async () => /closes his card/.test(await said()), 8000) && Number(notepadCount()) === one, `notepad processes: ${notepadCount()}`);
  await sleep(800);
  typeCommand('افتح المفكرة واكتب ٢س + ٣ = ١١');
  const orderLog = mark;
  typeCommand('اشرح دورة الماء');
  const both = async () => (await readLog()).slice(orderLog);
  step('an explanation right after an order: the words are written with their signs, and he explains', await until(async () => /action type_text \{"text":"٢س \+ ٣ = ١١"[^\n]*→ ok/.test(await both()) && /living: his body is in the card/.test(await said()), 25000), (await both()).split('\n').filter((l) => /pilot|type_text|living/.test(l)).slice(-8).join('\n  '));
  await sleep(1500);
  const sum = ps(copyFile, 'copy');
  step('…and they are really in Notepad', sum.trim() === '٢س + ٣ = ١١', `Notepad: ${JSON.stringify(sum.slice(0, 120))}`);
  typeCommand('سكر الشرح');
  step('«سكر الشرح» closes the card', await until(async () => /living: his body left the card/.test(await said()), 8000));
  }

} finally {
  console.log('\n----- khalfoun-log.txt -----');
  watch.kill();
  console.log(`${await readLog()}\n${fronts.replace(/\r/g, '')}`.split('\n').filter(Boolean).sort().join('\n'));
  console.log('----------------------------');
  app.kill();
  try { execFileSync('taskkill', ['/IM', 'notepad.exe', '/F'], { stdio: 'ignore' }); } catch { /* none */ }
  await sleep(1000);
  await rm(userData, { recursive: true, force: true }).catch(() => {});
}
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `\n${failed.length} step(s) failed.` : '\nاستخدام حقيقي بالكيبورد نجح.');
process.exit(failed.length ? 1 : 0);
