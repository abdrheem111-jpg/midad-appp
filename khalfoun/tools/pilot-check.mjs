// 5.13 «الطيّار» on a real Windows machine (CI, windows-latest): whole spoken orders done on real
// programs, and how long they take beside the way 5.10 did the same steps (its fixed waits, without
// the mind's own time, which needs his Claude account). Needs no packages.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPlatform } from '../src/main/actions/platform.js';
import { createExecutor } from '../src/main/actions/index.js';
import { createPilot, parseFront } from '../src/main/actions/pilot.js';
import { OfficeHost } from '../src/main/office/office-host.js';
import { parseOrder } from '../src/core/pilot.js';
import { parseUiLines } from '../src/core/ui-resolve.js';
import { TurnGate } from '../src/core/turn-gate.js';
import { createPilotUi } from '../src/renderer/pilot-ui.js';

if (process.platform !== 'win32') { console.log('هذا الفحص لويندوز فقط.'); process.exit(0); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(tmpdir(), `khalfoun-pilot-${Date.now()}`);
mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const assert = (c, m) => { if (!c) throw new Error(m); };
const kill = (image) => { try { execFileSync('taskkill', ['/IM', image, '/F'], { stdio: 'ignore' }); } catch { /* not running */ } };
const psFile = join(dir, 'ps.ps1');
const ps = (script) => { writeFileSync(psFile, `﻿[Console]::OutputEncoding = [Text.Encoding]::UTF8\n${script}`); return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psFile], { encoding: 'utf8', timeout: 20000 }).trim(); };
let bad = 0;
const late = (ms) => new Promise((_, no) => { setTimeout(() => no(new Error(`not finished after ${ms / 1000} s`)), ms).unref(); });
/** Starts a program and lets go of it (a browser that keeps our pipe open would hold the check forever). */
const start = (cmd, args) => spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
const check = async (name, fn) => {
  const t0 = Date.now();
  try { const x = await Promise.race([fn(), late(75000)]); console.log(`ok - ${name}${x ? `\n     ${x}` : ''}`); } catch (e) { bad += 1; console.log(`not ok - ${name}\n     ${e.message}\n     (${Date.now() - t0} ms)`); }
};

const hands = new OfficeHost({ tempDir: dir, scriptPath: join(ROOT, 'src', 'main', 'brain', 'hands.ps1'), copyName: 'khalfoun-pilot-hands.ps1', sta: false, timeoutMs: 60000 });
const call = (op, args, ms) => hands.call(op, args, Math.max(ms || 0, 20000));
let clip = 'نص المعلم'; // the clipboard, through one open PowerShell would be the app's own; here it is Windows' own
const platform = createPlatform({
  shell: { openExternal: async (u) => { start('cmd', ['/c', 'start', '', u]); }, openPath: async () => '' },
  clipboard: { readText: () => clip, writeText: (t) => { clip = t; ps(`Set-Clipboard -Value '${String(t).replace(/'/g, "''")}'`); } },
  paths: { downloads: '.', documents: '.', pictures: '.' },
});
const front = async () => { const r = await call('front', {}); return r.ok ? parseFront(r.data).win : null; };
const executor = createExecutor({
  platform, hands: { call }, getSettings: () => ({ level: 2, safeClass: true }), downloadsDir: dir, journal: null, scheduleReminder() {},
  checkTargets: true, activeWindow: async () => { const w = await front(); return w ? { ok: true, data: { process: w.process, title: w.title } } : { ok: false }; },
});
const lines = [];
const pilot = createPilot({ run: (a) => executor.run(a), hands: call, ownPids: () => [process.pid], log: (...x) => lines.push(x.join(' ')) });

/** A spoken order, start to end. */
async function fly(said) {
  const order = parseOrder(said, {});
  assert(order && !order.rest, `not read whole: ${JSON.stringify(order)}`);
  lines.length = 0; pilot.begin();
  const t0 = Date.now(); const each = [];
  for (const s of order.steps) {
    const r = await pilot.step(s);
    each.push(`${s.op} ${r.ms}`);
    assert(r.ok, `${s.op}: ${JSON.stringify(r)}\n     ${lines.join('\n     ')}`);
  }
  return { ms: Date.now() - t0, each: each.join(' · ') };
}
const textOf = async () => { await call('keys', { keys: 'ctrl+a', times: 1 }); await call('keys', { keys: 'ctrl+c', times: 1 }); await sleep(300); return ps('Get-Clipboard -Raw'); };

await check('hands.ps1 starts, and says which window is in front', async () => {
  const t0 = Date.now(); const r = await call('front', { arm: 2000 }, 60000); const up = Date.now() - t0;
  assert(r.ok, JSON.stringify(r));
  const n = 20; const t1 = Date.now(); for (let i = 0; i < n; i += 1) await call('front', {});
  return `ready in ${up} ms; then ${((Date.now() - t1) / n).toFixed(1)} ms a look; in front: ${JSON.stringify(parseFront(r.data).win)}`;
});

await check('starting the hands again (as after a long quiet), and what keeping them open costs', async () => {
  hands.stop(); await sleep(500);
  const t0 = Date.now(); const r = await call('front', {}, 60000); const up = Date.now() - t0;
  assert(r.ok, JSON.stringify(r));
  await call('ui_list', { quick: true }, 20000);
  const mem = execFileSync('powershell.exe', ['-NoProfile', '-Command', `$p = Get-Process -Id ${hands.child.pid}; '{0:n0} MB private, {1:n0} MB in memory' -f ($p.PrivateMemorySize64 / 1MB), ($p.WorkingSet64 / 1MB)`], { encoding: 'utf8' }).trim();
  return `ready again in ${up} ms; ${mem}`;
});

await check('«افتح المفكرة واكتب مرحبا يا صف»: opened, awaited and written', async () => {
  kill('notepad.exe'); await sleep(400);
  const f = await fly('افتح المفكرة واكتب مرحبا يا صف');
  const how = lines.filter((l) => /ready/.test(l)).join('; ');
  await sleep(600);
  const got = await textOf();
  assert(got.includes('مرحبا يا صف'), `Notepad holds ${JSON.stringify(got)}`);
  // the same two steps with the waits 5.10 had after each (tools.js: 1200 ms after opening a program)
  kill('notepad.exe'); await sleep(400);
  const t0 = Date.now();
  await executor.run({ type: 'open_app', params: { app: 'notepad' } }); await sleep(1200);
  const r = await executor.run({ type: 'type_text', params: { text: 'مرحبا يا صف', here: true } });
  return `pilot ${f.ms} ms (${f.each}; ${how}); 5.10's own steps ${Date.now() - t0} ms${r.ok ? '' : ` (its typing: ${r.error})`}, plus the mind's answers in between`;
});

await check('the button list: one request beside the old walk, on three real windows', async () => {
  const out = [];
  for (const [name, open, image, want] of [['Notepad', () => platform.openApp('notepad'), 'notepad.exe', /^notepad$/i], ['Explorer', async () => { start('explorer.exe', [process.env.USERPROFILE]); }, null, /^explorer$/i], ['Edge', async () => { start('cmd', ['/c', 'start', '', 'msedge', '--no-first-run', 'edge://settings']); }, 'msedge.exe', /^msedge$/i]]) {
    if (image) kill(image);
    await open(); let w = null;
    for (let i = 0; i < 40; i += 1) { await sleep(250); w = await front(); if (w && want.test(w.process) && w.cls !== 'Progman' && w.cls !== 'Shell_TrayWnd') break; w = null; }
    if (!w) { out.push(`${name}: did not come to the front`); continue; }
    await sleep(1500);
    const time = async (quick) => { const a = []; let n = 0; let names = []; for (let i = 0; i < 4; i += 1) { const t = Date.now(); const r = await call('ui_list', { hwnd: w.hwnd, budget: 2500, quick }); a.push(Date.now() - t); const l = r.ok ? parseUiLines(r.data) : []; n = l.length; names = l.map((e) => `${e.type}:${e.name}`); } return { ms: a.sort((x, y) => x - y)[1], n, names }; };
    const old = await time(false); const quick = await time(true);
    const missing = old.names.filter((x) => !quick.names.includes(x));
    out.push(`${name}: ${old.ms} → ${quick.ms} ms (${old.n} → ${quick.n} items${missing.length ? `; not in the quick one: ${missing.slice(0, 5).join(' | ')}` : ''})`);
    assert(quick.n > 0, `${name}: the quick list is empty`);
  }
  assert(out.some((l) => l.includes('→')), out.join('; '));
  return out.join('\n     ');
});

await check('«حط المفكرة يمين الشاشة» and «يسار»: exactly half of the screen', async () => {
  kill('notepad.exe'); await sleep(300); await fly('افتح المفكرة'); await sleep(1500);
  const w = await front(); const seen = []; const W = Number(ps('Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Width'));
  for (const [said, side] of [['حط المفكرة يمين', 'right'], ['حط المفكرة يسار', 'left']]) {
    await fly(said); await sleep(500);
    const now = await front(); const f = now?.rect; seen.push(`${side}: ${JSON.stringify(f)}`);
    assert(/^notepad$/i.test(now?.process || '') && f, `in front: ${now?.process}; ${seen.join('; ')}`);
    // (Windows counts an invisible border of about 8 pixels around a window)
    assert(Math.abs(f.w - W / 2) < 24 && Math.abs((side === 'right' ? f.x - W / 2 : f.x)) < 16, `not half of ${W}: ${seen.join('; ')}`);
  }
  return `before: ${w?.process}; screen ${W}; ${seen.join('; ')}`;
});

await check('«كليك يمين» opens the menu of the item, not a left press', async () => {
  const pad = await front();
  const l = await call('ui_list', { quick: true, budget: 2000 });
  const box = parseUiLines(l.data).find((e) => /v/.test(e.flags) && ['Document', 'Edit'].includes(e.type));
  assert(box, `no text box in ${JSON.stringify(pad)}: ${String(l.data || l.error).slice(0, 300)}`);
  const m = /^(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(box.rect);
  const r = await executor.run({ type: 'mouse_click', params: { x: +m[1] + 60, y: +m[2] + 60, button: 'right' } });
  assert(r.ok, JSON.stringify(r)); await sleep(700);
  const menu = ps(`Add-Type -Name W -Namespace T -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string t); [DllImport("user32.dll")] public static extern bool IsWindowVisible(System.IntPtr h);'; foreach ($c in '#32768','Xaml_WindowedPopupClass','Microsoft.UI.Content.PopupWindowSiteBridge') { $h = [T.W]::FindWindow($c, $null); if ($h -ne [IntPtr]::Zero -and [T.W]::IsWindowVisible($h)) { $c } }`);
  await call('keys', { keys: 'esc', times: 1 });
  assert(menu, `no menu came up in ${pad?.process}`);
  return `${pad?.process}: a menu came up (${menu.split(/\s+/)[0]})`;
});

await check('«اضغط على File» then «Exit»: real buttons found by name and pressed, the program really closes', async () => {
  kill('notepad.exe'); await sleep(500);
  const f = await fly('افتح المفكرة واضغط على File'); await sleep(300);
  const e = await fly('اضغط على Exit');
  let gone = false; for (let i = 0; i < 20 && !gone; i += 1) { await sleep(150); gone = !/notepad/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq notepad.exe', '/NH'], { encoding: 'utf8' })); }
  assert(gone, `Notepad is still open\n     ${lines.join('\n     ')}`);
  return `${f.each}; ${e.each}`;
});

await check('«افتح ملف …»: his own file by name, and the words go into it', async () => {
  const file = join(dir, 'khalfoun lesson plan.txt'); writeFileSync(file, 'start ');
  pilot.begin(); lines.length = 0;
  // (the search in his folders is not part of this check: the file it found is given)
  const real = executor.run; const run = (a) => (a.type === 'find_files' ? Promise.resolve({ ok: true, data: [{ path: file, score: 1 }] }) : a.type === 'open_file' ? (start('notepad.exe', [file]), Promise.resolve({ ok: true })) : real(a));
  const p2 = createPilot({ run, hands: call, ownPids: () => [process.pid], log: (...x) => lines.push(x.join(' ')) });
  const a = await p2.step({ op: 'file', query: 'lesson plan' }); const b = await p2.step({ op: 'type', text: 'مرحبا' });
  assert(a.ok && b.ok, `${JSON.stringify([a, b])}\n     ${lines.join('\n     ')}`);
  await sleep(700); const got = await textOf(); assert(got.includes('مرحبا') && got.includes('start'), JSON.stringify(got));
  kill('notepad.exe');
  return `open ${a.ms} · type ${b.ms} ms`;
});

await check('starting while he talks: the whole page side on real Windows, words arriving as in live hearing', async () => {
  // a word every 350 ms (a teacher's pace), the final text 650 ms after the last one (450 ms of silence
  // and the service's last words): both are assumptions, the rest is measured on this machine
  const WORD_MS = 350; const FINAL_MS = 650;
  const said = 'افتح المفكرة واكتب صباح الخير يا طلاب'; const words = said.split(' ');
  const once = async (early) => {
    kill('notepad.exe'); await sleep(700);
    let done; const over = new Promise((r) => { done = r; }); const shown = [];
    const gate = new TurnGate({});
    const page = createPilotUi({ pilot: { step: (s) => pilot.step(s), begin: () => pilot.begin(), stop: () => pilot.stop(), done() {} }, gate, steps() {}, show: (t) => { shown.push(t); if (t.startsWith('تم')) done(true); }, local() {}, toMind: () => done(false), mindOn: () => true, early: () => early });
    const t0 = Date.now();
    for (let i = 1; i <= words.length; i += 1) { page.words(words.slice(0, i).join(' '), true); await sleep(WORD_MS); }
    const end = Date.now(); await sleep(FINAL_MS);
    page.take(said, { typed: true });
    const ok = await Promise.race([over, sleep(20000).then(() => null)]);
    assert(ok === true, `early ${early}: ${ok === null ? 'not finished' : 'went to the mind'}; ${shown.join(' | ')}\n     ${lines.slice(-6).join('\n     ')}`);
    const ms = Date.now() - end; await sleep(500);
    const got = await textOf();
    assert(got.includes('صباح الخير يا طلاب') && got.split('صباح').length === 2, `Notepad holds ${JSON.stringify(got)}`);
    return { ms, speech: end - t0 };
  };
  lines.length = 0;
  const late = await once(false); const first = await once(true);
  return `from his last word to «تم»: ${late.ms} ms waiting for the end, ${first.ms} ms starting while he talks (speech ${first.speech} ms, simulated)`;
});

await check('Esc twice stops him in the middle of an order; one Esc, and his own Esc, do not', async () => {
  pilot.begin();
  assert((await pilot.step({ op: 'wait', ms: 200 })).ok, 'first wait');
  // his own Esc keys (through the hands) are not the teacher's
  await call('keys', { keys: 'esc', times: 1 }); await sleep(150); await call('keys', { keys: 'esc', times: 1 }); await sleep(500);
  assert((await pilot.step({ op: 'wait', ms: 300 })).ok, "Khalfoun's own Esc must not stop him");
  // the teacher's: another program presses them, like a keyboard does
  const press = (n) => spawn('powershell.exe', ['-NoProfile', '-Command', `Add-Type -Name K -Namespace T -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte v, byte s, uint f, System.UIntPtr e);'; for ($i = 0; $i -lt ${n}; $i++) { [T.K]::keybd_event(27,1,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 70; [T.K]::keybd_event(27,1,2,[UIntPtr]::Zero); Start-Sleep -Milliseconds 130 }`], { stdio: 'ignore' });
  press(1);
  assert((await pilot.step({ op: 'wait', ms: 5000 })).ok, 'one Esc must not stop him');
  const t0 = Date.now(); press(2);
  const r = await pilot.step({ op: 'wait', ms: 10000 });
  assert(!r.ok && r.why === 'stopped', JSON.stringify(r));
  return `stopped ${Date.now() - t0} ms after the keys were sent for (a new PowerShell included)`;
});

await check('«افتح الإعدادات على الواي فاي»-style pages open in Settings', async () => {
  const order = parseOrder('افتح إعدادات الصوت', {});
  assert(order?.steps?.[0]?.op === 'settings', JSON.stringify(order));
  pilot.begin(); const r = await pilot.step(order.steps[0]);
  assert(r.ok, JSON.stringify(r));
  let w = null; for (let i = 0; i < 30; i += 1) { await sleep(300); w = await front(); if (/systemsettings|applicationframehost/i.test(w?.process || '')) break; }
  return `in front: ${w?.process} «${w?.title}»`;
});

const PROBE_LANG = String.raw`
Add-Type -ReferencedAssemblies System.Core @'
using System; using System.Text; using System.Runtime.InteropServices; using System.Threading; using System.Collections.Generic;
public static class PL {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern IntPtr GetKeyboardLayout(uint t);
  [DllImport("user32.dll")] static extern int GetKeyboardLayoutList(int n, [Out] IntPtr[] l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr LoadKeyboardLayout(string id, uint f);
  [DllImport("user32.dll")] static extern IntPtr ActivateKeyboardLayout(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern void keybd_event(byte v, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [StructLayout(LayoutKind.Sequential)] struct G { public int cb, fl; public IntPtr act, foc, cap, menu, mv, car; public int l, t, r, b; }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint t, ref G g);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageW")] static extern IntPtr GetT(IntPtr h, uint m, IntPtr w, StringBuilder l);
  static string Typed(IntPtr f) { Key(0x51); Thread.Sleep(120); var s = new StringBuilder(256); GetT(f, 0x000D, (IntPtr)256, s); var x = s.ToString(); return x.Length == 0 ? "-" : ((int)x[x.Length - 1]).ToString("X4"); }
  static string C(IntPtr h) { var s = new StringBuilder(128); GetClassName(h, s, 128); return s.ToString(); }
  static string X(IntPtr p) { return (p.ToInt64() & 0xFFFFFFFF).ToString("X8"); }
  static string L() { var a = new IntPtr[32]; int n = GetKeyboardLayoutList(32, a); var s = ""; for (int i = 0; i < n; i++) s += X(a[i]) + " "; return s; }
  static void Key(params byte[] k) { foreach (var b in k) keybd_event(b, 0, 0, UIntPtr.Zero); for (int i = k.Length - 1; i >= 0; i--) keybd_event(k[i], 0, 2, UIntPtr.Zero); }
  public static string Run() {
    var o = new StringBuilder(); IntPtr w = GetForegroundWindow(); uint p; uint t = GetWindowThreadProcessId(w, out p);
    G g = new G(); g.cb = Marshal.SizeOf(typeof(G)); bool gi = GetGUIThreadInfo(t, ref g); IntPtr f = g.foc != IntPtr.Zero ? g.foc : w; uint ft = GetWindowThreadProcessId(f, out p);
    o.AppendLine("front " + C(w) + " focus " + gi + " " + C(f) + " same thread " + (t == ft) + " layout " + X(GetKeyboardLayout(t)) + " list " + L());
    IntPtr ar = LoadKeyboardLayout("00000401", 0), en = LoadKeyboardLayout("00000409", 0);
    o.AppendLine("ar " + X(ar) + " en " + X(en) + " list " + L());
    string[] names = { "post top 0", "post focus 0", "post top 1", "post top 2", "post top 4", "send top 0", "send focus 0", "alt+shift", "win+space", "attach+activate", "post top 0 en|FFFFFFFF" };
    for (int m = 0; m < names.Length; m++) {
      IntPtr r; PostMessage(w, 0x50, IntPtr.Zero, ar); Thread.Sleep(250); string a = X(GetKeyboardLayout(t)) + "/" + Typed(f);
      if (m == 0) PostMessage(w, 0x50, IntPtr.Zero, en);
      if (m == 1) PostMessage(f, 0x50, IntPtr.Zero, en);
      if (m == 2) PostMessage(w, 0x50, (IntPtr)1, en);
      if (m == 3) PostMessage(w, 0x50, (IntPtr)2, en);
      if (m == 4) PostMessage(w, 0x50, (IntPtr)4, en);
      if (m == 5) SendMessageTimeout(w, 0x50, IntPtr.Zero, en, 2, 500, out r);
      if (m == 6) SendMessageTimeout(f, 0x50, IntPtr.Zero, en, 2, 500, out r);
      if (m == 7) Key(0xA4, 0xA0);
      if (m == 8) Key(0x5B, 0x20);
      if (m == 9) { uint me = GetCurrentThreadId(); AttachThreadInput(me, t, true); ActivateKeyboardLayout(en, 0x100); AttachThreadInput(me, t, false); }
      if (m == 10) PostMessage(w, 0x50, IntPtr.Zero, (IntPtr)(int)(en.ToInt64() & 0xFFFFFFFF));
      Thread.Sleep(80); string b1 = X(GetKeyboardLayout(t)); Thread.Sleep(400);
      o.AppendLine(names[m] + ": " + a + " -> " + b1 + " -> " + X(GetKeyboardLayout(t)) + "/" + Typed(f) + "  mine " + X(GetKeyboardLayout(0)) + " front " + C(GetForegroundWindow()));
    }
    PostMessage(w, 0x50, IntPtr.Zero, en); Thread.Sleep(200); o.AppendLine("end " + X(GetKeyboardLayout(t)));
    return o.ToString();
  }
}
'@
[PL]::Run()
`;
// 5.18: the PC's own dials, a folder, the newest file, a page of a PDF: on real Windows
await check('5.18: the keyboard to English and back, an exact volume; a screen without a brightness of its own says so', async () => {
  // his PC has both languages; the test machine only English
  console.log('     languages of the machine: ' + ps("Set-WinUserLanguageList -LanguageList en-US,ar-SA -Force -WarningAction SilentlyContinue; Start-Sleep -Milliseconds 1500; (Get-WinUserLanguageList | ForEach-Object { $_.LanguageTag }) -join ' '").trim());
  await fly('افتح المفكرة'); await pilot.step({ op: 'land' }); await sleep(800);
  const lang = () => ps(`Add-Type -Name L -Namespace Q -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p); [DllImport("user32.dll")] public static extern IntPtr GetKeyboardLayout(uint t);'; ([Q.L]::GetKeyboardLayout([Q.L]::GetWindowThreadProcessId([Q.L]::GetForegroundWindow(), [IntPtr]::Zero)).ToInt64() -band 0x3FF)`).trim();
  console.log('     PROBE\n' + ps(PROBE_LANG).trim().split('\n').map((l) => `     ${l}`).join('\n'));
  const seen = [lang()];
  const ar = await pilot.step({ op: 'pc', what: 'language', value: 'ar' }); await sleep(500); seen.push(lang());
  const en = await pilot.step({ op: 'pc', what: 'language', value: 'en' }); await sleep(500); seen.push(lang());
  assert(ar.ok && en.ok, JSON.stringify([ar, en]));
  assert(seen[1] === '1' && seen[2] === '9', `languages of the window in front: ${seen.join(' → ')}`);
  const v = await fly('خل الصوت على ستين بالمية');
  const b = await pilot.step({ op: 'pc', what: 'brightness', value: 'up' });
  assert(b.ok || b.why === 'no_brightness' || /no_brightness/.test(b.why), JSON.stringify(b));
  return `languages ${seen.join(' → ')}; volume ${v.ms} ms; brightness: ${b.ok ? 'changed' : b.why} (${b.ms} ms)`;
});
await check('5.18: «سو مجلد جديد باسم…», «افتح مجلد…», «افتح آخر ملف نزلته», «روح صفحة ٢ في البي دي اف»', async () => {
  const home = join(dir, 'home'); mkdirSync(home, { recursive: true });
  const pages = 3; const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(' ')}] /Count ${pages} >>`, ...Array.from({ length: pages }, () => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>')];
  let pdf = '%PDF-1.4\n'; const at = objs.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }); const x = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  writeFileSync(join(home, 'new book.pdf'), pdf);
  const mine = createPlatform({ shell: { openExternal: async () => {}, openPath: async (f) => { start('cmd', ['/c', 'start', '', f]); return ''; } }, clipboard: { readText: () => clip, writeText: (t) => { clip = t; ps(`Set-Clipboard -Value '${String(t).replace(/'/g, "''")}'`); } }, paths: { downloads: home, documents: home, pictures: home, desktop: home } });
  const ex = createExecutor({ platform: mine, hands: { call }, getSettings: () => ({ level: 3 }), downloadsDir: home, journal: null, scheduleReminder() {}, fileRoots: [home], activeWindow: async () => { const w = await front(); return w ? { ok: true, data: { process: w.process, title: w.title } } : { ok: false }; } });
  const p = createPilot({ run: (a) => ex.run(a), hands: call, ownPids: () => [process.pid], log: (...y) => lines.push(y.join(' ')) }); lines.length = 0; p.begin();
  const out = [];
  for (const t of ['سو مجلد جديد في سطح المكتب باسم تاسع أ', 'افتح مجلد تاسع أ', 'افتح آخر ملف نزلته', 'روح صفحة ٢ في البي دي اف']) {
    const o = parseOrder(t, { named: true }); assert(o && !o.rest && o.steps.length === 1, JSON.stringify(o));
    if (t.startsWith('روح')) await sleep(6000); // (Edge's own first start on a new machine)
    const r = await p.step(o.steps[0]); out.push(`${o.steps[0].op} ${r.ok ? 'ok' : r.why} ${r.ms} ms`);
    if (o.steps[0].op !== 'page') { assert(r.ok, `${t}: ${JSON.stringify(r)}\n     ${lines.join('\n     ')}`); await p.step({ op: 'land' }); }
    else if (!r.ok) { const l = await call('ui_list', { quick: true, budget: 2500, fresh: true }); out.push(`boxes: ${parseUiLines(l.data).filter((e) => ['Edit', 'Spinner', 'ComboBox'].includes(e.type)).map((e) => `${e.type} «${e.name}»`).join(', ')} | in front: ${(await front())?.title}`); }
  }
  return out.join('; ');
});

for (const i of ['notepad.exe', 'msedge.exe']) kill(i);
hands.stop();
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
