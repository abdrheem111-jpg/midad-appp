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

for (const i of ['notepad.exe', 'msedge.exe']) kill(i);
hands.stop();
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
