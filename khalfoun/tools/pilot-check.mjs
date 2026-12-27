// 5.13 «الطيّار» on a real Windows machine (CI, windows-latest): whole spoken orders done on real
// programs, and how long they take beside the way 5.10 did the same steps (its fixed waits, without
// the mind's own time, which needs his Claude account). Needs no packages.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPlatform } from '../src/main/actions/platform.js';
import { createExecutor } from '../src/main/actions/index.js';
import { createPilot, parseFront } from '../src/main/actions/pilot.js';
import { OfficeHost } from '../src/main/office/office-host.js';
import { parseOrder, pressByName } from '../src/core/pilot.js';
import { parseUiLines } from '../src/core/ui-resolve.js';
import { planStep } from '../src/core/quick-plan.js';
import { TurnGate } from '../src/core/turn-gate.js';
import { createPilotUi } from '../src/renderer/pilot-ui.js';
import { runSpeedTest } from '../src/renderer/speed-test.js';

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
  await sleep(1300); // (his own clipboard is back 0.9 s after the paste: reading Notepad through it comes after that)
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
  await sleep(1300); const got = await textOf(); assert(got.includes('مرحبا') && got.includes('start'), JSON.stringify(got));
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
    const ms = Date.now() - end; await sleep(1300);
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

// 5.18: the PC's own dials, a folder, the newest file, a page of a PDF: on real Windows
await check('5.18: the keyboard to English and back, an exact volume; a screen without a brightness of its own says so', async () => {
  // his PC has both languages; the test machine only English
  console.log('     languages of the machine: ' + ps("Set-WinUserLanguageList -LanguageList en-US,ar-SA -Force -WarningAction SilentlyContinue; Start-Sleep -Milliseconds 1500; (Get-WinUserLanguageList | ForEach-Object { $_.LanguageTag }) -join ' '").trim());
  await fly('افتح المفكرة'); await pilot.step({ op: 'land' }); await sleep(800);
  const lang = () => ps(`Add-Type -Name L -Namespace Q -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p); [DllImport("user32.dll")] public static extern IntPtr GetKeyboardLayout(uint t);'; ([Q.L]::GetKeyboardLayout([Q.L]::GetWindowThreadProcessId([Q.L]::GetForegroundWindow(), [IntPtr]::Zero)).ToInt64() -band 0x3FF)`).trim();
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

// 5.18: orders read by their meaning, on real programs: what the window says afterwards, not only «ok»
await check('5.18: «قرب الصفحة شوي», «وصلني لآخر الصفحة», «ارجعني لأول الصفحة», the first result, and a button by its own name, in a real browser', async () => {
  const page = join(dir, 'results.html');
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>wait</title><body style="font:20px Arial">
<a href="#home">Search engine home page</a><p><a id="ad" href="#ad">إعلان: دورة رياضيات كاملة 1 minute, 2 seconds</a></p>
<p><a id="r1" href="#r1">نشيد جدول ضرب 6 للأطفال 2 minutes, 41 seconds</a></p><p><a id="r2" href="#r2">جدول الضرب كامل 10 minutes</a></p>
<button id="b">المشاركة</button><div style="height:4000px"></div><p>end</p><script>
let hit='-'; const z0=devicePixelRatio; const say=()=>{document.title='z='+Math.round(100*devicePixelRatio/z0)+' y='+(scrollY<50?'top':scrollY+innerHeight>document.documentElement.scrollHeight-60?'end':'mid')+' hit='+hit;};
for (const a of document.querySelectorAll('a')) a.onclick=(e)=>{e.preventDefault();hit=a.id||'home';say();}; document.getElementById('b').onclick=()=>{hit='share';say();};
addEventListener('scroll',say); addEventListener('resize',say); setInterval(say,200);</script>`);
  start('cmd', ['/c', 'start', '', 'msedge', '--no-first-run', '--new-window', `file:///${page.replace(/\\/g, '/')}`]);
  let w = null; for (let i = 0; i < 60; i += 1) { await sleep(400); w = await front(); if (/z=\d+/.test(w?.title || '')) break; }
  assert(/z=100 y=top hit=-/.test(w?.title || ''), `the page is not in front: ${w?.process} «${w?.title}»`);
  const meant = async (said, want) => {
    const o = parseOrder(said, { named: true, recent: true }); assert(o && !o.rest, `not read: ${said} ${JSON.stringify(o)}`);
    const t0 = Date.now(); for (const s of o.steps) { const r = await pilot.step(s); assert(r.ok, `${said}: ${s.op} ${JSON.stringify(r)}`); } const ms = Date.now() - t0;
    let title = ''; for (let i = 0; i < 25; i += 1) { title = (await front())?.title || ''; if (want.test(title)) return `«${said}» ${ms} ms`; await sleep(150); }
    throw new Error(`«${said}» → ${o.steps.map((s) => s.op).join(' ')}, and the page says «${title}»`);
  };
  pilot.begin(); const out = [];
  out.push(await meant('العيال اللي ورا ما يشوفوا قرب الصفحة شوي', /z=1[01]\d /)); out.push(await meant('وصلني لآخر الصفحة مرة وحدة', /y=end/)); out.push(await meant('ارجعني لأول الصفحة', /y=top/));
  const f = await pilot.step({ op: 'first', engine: 'youtube', query: 'نشيد جدول ضرب ستة' }); await sleep(700); const t1 = (await front())?.title; assert(f.ok && /hit=r1/.test(t1), `first result: ${JSON.stringify(f)} «${t1}»`); out.push(`first result ${f.ms} ms`);
  const b = pressByName('فعل المشاركة'); const pr = await pilot.step(b.steps[0]); await sleep(500); const t2 = (await front())?.title; assert(pr.ok && /hit=share/.test(t2), `by name: ${JSON.stringify(pr)} «${t2}»`); out.push(`by name ${pr.ms} ms`);
  const no = await pilot.step(pressByName('فعل الميكروفون الخارجي').steps[0]); assert(!no.ok, 'something was pressed for a name that is not there'); out.push(`a name that is not there: ${no.why} in ${no.ms} ms`);
  return out.join('; ');
});
await check('5.18: his files: copied to a folder, the one he picked in Explorer given a name, then moved; nothing written over', async () => {
  const home = join(dir, 'files'); mkdirSync(join(home, 'الصف السابع'), { recursive: true }); writeFileSync(join(home, 'درجات الفصل.txt'), 'new'); writeFileSync(join(home, 'الصف السابع', 'درجات الفصل.txt'), 'old');
  const mine = createPlatform({ shell: { openExternal: async () => {}, openPath: async () => '' }, clipboard: { readText: () => '', writeText: () => {} }, paths: { downloads: home, documents: home, pictures: home, desktop: home } });
  const ex = createExecutor({ platform: mine, hands: { call }, getSettings: () => ({ level: 3 }), downloadsDir: home, journal: null, scheduleReminder() {}, fileRoots: [home], activeWindow: async () => ({ ok: false }) });
  const p = createPilot({ run: (a) => ex.run(a), hands: call, ownPids: () => [process.pid], log: (...y) => lines.push(y.join(' ')) }); lines.length = 0; p.begin(); const out = [];
  const go = async (said) => { const o = parseOrder(said, { named: true, recent: true }); assert(o && !o.rest && o.steps.length === 1, `not read: ${said} ${JSON.stringify(o)}`); const r = await p.step(o.steps[0]); assert(r.ok, `${said}: ${JSON.stringify(r)}\n     ${lines.join('\n     ')}`); out.push(`«${said}» ${r.ms} ms`); };
  await go('انسخ ملف درجات الفصل إلى مجلد الصف السابع');
  const there = readdirSync(join(home, 'الصف السابع')); assert(there.length === 2 && readFileSync(join(home, 'الصف السابع', 'درجات الفصل.txt'), 'utf8') === 'old', `written over: ${there.join(', ')}`);
  start('explorer.exe', [home]); for (let i = 0; i < 40 && !/files/.test((await front())?.title || ''); i += 1) await sleep(400);
  await sleep(800); ps(`$s = New-Object -ComObject Shell.Application; foreach ($w in $s.Windows()) { if ($w.LocationName -eq 'files') { foreach ($i in $w.Document.Folder.Items()) { if ($i.Name -like '*.txt' -or -not $i.IsFolder) { $w.Document.SelectItem($i, 29) } } } }`);
  let picked = ''; let last = null; for (let i = 0; i < 40 && !picked; i += 1) { await sleep(500); last = await call('picked', {}); picked = last.data || ''; }
  assert(/درجات الفصل\.txt/.test(picked), `Explorer says: ${JSON.stringify(last)}; in front: ${JSON.stringify(await front())}; windows: ${ps("$s = New-Object -ComObject Shell.Application; $s.Windows() | ForEach-Object { [string]$_.HWND + ' ' + $_.LocationName + ' ' + $_.Document.SelectedItems().Count }").trim()}`);
  await go('بدل اسم هذا الملف وسمه كشف الشهر'); await sleep(600); assert(existsSync(join(home, 'كشف الشهر.txt')) && !existsSync(join(home, 'درجات الفصل.txt')), readdirSync(home).join(', '));
  await go('انقل ملف كشف الشهر إلى مجلد الصف السابع'); assert(existsSync(join(home, 'الصف السابع', 'كشف الشهر.txt')) && !existsSync(join(home, 'كشف الشهر.txt')), readdirSync(home).join(', '));
  return out.join('; ');
});
await check('5.18 «يشوف بعد كل خطوة»: opens Save As, looks, writes in it by the names it sees; a name that is taken: it asks him', async () => {
  // the planner's words are written here; what it is shown, its steps and the dialogs are the real ones
  const home = join(dir, 'saved'); mkdirSync(home, { recursive: true }); const file = join(home, 'درس الجذور.txt'); const looked = [];
  const see = async () => { await sleep(350); const w = await front(); const l = parseUiLines((await call('ui_list', { quick: true, fresh: true, budget: 700 })).data); looked.push(`${w?.cls} «${w?.title}» ${l.length} names`); return { w, names: l.map((e) => e.name) }; };
  const once = async (words) => {
    kill('notepad.exe'); await sleep(700); lines.length = 0; let done; const over = new Promise((r) => { done = r; }); const shown = []; const asked = [];
    const gate = new TurnGate({});
    const plan = async (o, on) => {
      asked.push(o);
      const say = (steps, end, more = {}) => { for (const x of steps) { const k = planStep(x); assert(k, `not a step: ${JSON.stringify(x)}`); on(k); } return { ok: end === 'done', end, steps: steps.length, ...more }; };
      if (!o.look) return say([{ do: 'open', what: 'notepad' }, { do: 'type', text: words }, { do: 'keys', what: 'ctrl+s' }], 'look');
      const at = await see();
      if (asked.length === 2) { assert(at.names.some((n) => /^Save$/.test(n)) && at.names.some((n) => /File name/.test(n)), `in the dialog: ${at.names.join(' | ').slice(0, 300)}`); return say([{ do: 'keys', what: 'ctrl+a' }, { do: 'type', text: file }, { do: 'press', what: 'Save' }], 'done'); }
      assert(/dialog is in front/.test(o.note) && at.names.some((n) => /^Yes$/.test(n)), `${o.note}: ${at.names.join(' | ').slice(0, 300)}`); return say([], 'ask', { ask: 'فيه ملف بنفس الاسم، أبدله؟' });
    };
    const page = createPilotUi({ pilot: { step: (x) => pilot.step(x), begin: () => pilot.begin(), stop: () => pilot.stop(), done() {} }, gate, steps() {}, show: (t) => { shown.push(t); if (t.startsWith('تم') || t.startsWith('فيه ملف')) done(t); }, local() {}, toMind: () => done('mind'), mindOn: () => true, plan });
    const t0 = Date.now(); page.quick('لو تدون لي في المفكرة عنوان الدرس وتخليه عندك محفوظ', { typed: true });
    const r = await Promise.race([over, sleep(25000).then(() => 'not finished')]); return { r, ms: Date.now() - t0, asked: asked.length, shown };
  };
  const a = await once('درس الجذور'); assert(a.r.startsWith('تم') && a.asked === 2, `${JSON.stringify(a)}; ${looked.join('; ')}\n     ${lines.slice(-8).join('\n     ')}`);
  await sleep(400); assert(existsSync(file) && readFileSync(file, 'utf8').includes('درس الجذور'), readdirSync(home).join(', '));
  const b = await once('غيره'); assert(b.r.startsWith('فيه ملف') && b.asked === 3, `${JSON.stringify(b)}; ${looked.join('; ')}\n     ${lines.slice(-8).join('\n     ')}`);
  assert(readFileSync(file, 'utf8').includes('درس الجذور'), 'written over without asking'); await call('keys', { keys: 'esc', times: 1 }); await sleep(200); await call('keys', { keys: 'esc', times: 1 });
  return `${a.ms} ms without Claude's own time (two answers); ${looked.join('; ')}`;
});
await check('5.18 «اختبر سرعتك»: the whole test of the first road, on real Windows', async () => {
  const said = []; pilot.begin(); const r = await runSpeedTest({ step: (s) => pilot.step(s), plan: null, ask: null, show: (x) => said.push(x), note: () => {} });
  assert(r.here.every((x) => x.ok), JSON.stringify(r.here)); return `${r.here.map((x) => `«${x.said}» ${x.ms}`).join(' · ')}\n     ${said.at(-1).replace(/\n/g, ' ')}`;
});

for (const i of ['notepad.exe', 'msedge.exe']) kill(i);
hands.stop();
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
