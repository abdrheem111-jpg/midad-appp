// 5.15 «عين حية» on a real Windows machine (CI, windows-latest): the same orders with the eye shut and open,
// that nothing is pressed or listed from an old reading, that private windows are never read, and what it costs
// the machine. Needs no packages.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPlatform } from '../src/main/actions/platform.js';
import { createExecutor } from '../src/main/actions/index.js';
import { createPilot, parseFront } from '../src/main/actions/pilot.js';
import { createLiveEye } from '../src/main/live-eye.js';
import { OfficeHost } from '../src/main/office/office-host.js';
import { parseUiLines } from '../src/core/ui-resolve.js';

if (process.platform !== 'win32') { console.log('هذا الفحص لويندوز فقط.'); process.exit(0); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(tmpdir(), `khalfoun-eye-${Date.now()}`);
mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const assert = (c, m) => { if (!c) throw new Error(m); };
const kill = (image) => { try { execFileSync('taskkill', ['/IM', image, '/F'], { stdio: 'ignore' }); } catch { /* not running */ } };
const psFile = join(dir, 'ps.ps1');
const ps = (script) => { writeFileSync(psFile, `﻿[Console]::OutputEncoding = [Text.Encoding]::UTF8\n${script}`); return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psFile], { encoding: 'utf8', timeout: 30000 }).trim(); };
const start = (cmd, args) => spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
let bad = 0;
const late = (ms) => new Promise((_, no) => { setTimeout(() => no(new Error(`not finished after ${ms / 1000} s`)), ms).unref(); });
const check = async (name, fn, ms = 120000) => {
  const t0 = Date.now();
  try { const x = await Promise.race([fn(), late(ms)]); console.log(`ok - ${name}${x ? `\n     ${x}` : ''}`); } catch (e) { bad += 1; console.log(`not ok - ${name}\n     ${e.message}\n     (${Date.now() - t0} ms)`); }
};
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

const hands = new OfficeHost({ tempDir: dir, scriptPath: join(ROOT, 'src', 'main', 'brain', 'hands.ps1'), copyName: 'khalfoun-eye-hands.ps1', sta: false, timeoutMs: 60000 });
const call = (op, args, ms) => hands.call(op, args, Math.max(ms || 0, 20000));
const platform = createPlatform({ shell: { openExternal: async (u) => { start('cmd', ['/c', 'start', '', u]); }, openPath: async () => '' }, clipboard: { readText: () => '', writeText: () => {} }, paths: { downloads: '.', documents: '.', pictures: '.' } });
const front = async () => { const r = await call('front', {}); return r.ok ? { ...parseFront(r.data).win, stamp: parseFront(r.data).stamp || '' } : null; };
const executor = createExecutor({
  platform, hands: { call }, getSettings: () => ({ level: 2, safeClass: true }), downloadsDir: dir, journal: null, scheduleReminder() {},
  checkTargets: true, activeWindow: async () => { const w = await front(); return w ? { ok: true, data: { process: w.process, title: w.title } } : { ok: false }; },
});
const lines = [];
const pilot = createPilot({ run: (a) => executor.run(a), hands: call, ownPids: () => [process.pid], log: (...x) => lines.push(x.join(' ')) });
let open = false;
const eye = createLiveEye({ host: () => hands, wanted: () => open, ownPids: () => [process.pid], log: (...x) => lines.push(x.join(' ')) });
const set = async (on) => { open = on; await eye.apply(); };
const until = async (fn, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await sleep(120); } };
/** Windows does not always give a new program the front here: the hands bring it, as the pilot does. */
const bring = async (want) => {
  await sleep(700); const w = await front(); if (w && (want.test(w.process) || want.test(w.title))) return;
  const l = await call('win_list', {}); const row = String(l.data || '').split('\n').map((x) => x.split('\t')).find((f) => want.test(f[4] || ''));
  if (row) await call('win_do', { hwnd: row[0], op: 'focus' });
};
const inFront = (want) => until(async () => { const w = await front(); return w && want.test(w.process) && !/Progman|Shell_TrayWnd/.test(w.cls) ? w : null; });
const html = (name, body) => { const f = join(dir, name); writeFileSync(f, `<!doctype html><meta charset="utf-8">${body}`); return pathToFileURL(f).href; };
const edge = async (url) => { start('cmd', ['/c', 'start', '', 'msedge', '--no-first-run', '--new-window', url]); };
/** Opens a page and waits until its window is in front (by its title). */
const openPage = async (url, title) => {
  await edge(url); await bring(title);
  const w = await until(async () => { const x = await front(); return x && title.test(x.title) ? x : null; }, 9000);
  if (!w) { await bring(title); assert(await until(async () => title.test((await front())?.title || ''), 5000), `the page did not come to the front: ${JSON.stringify(await front())}`); }
};
const names = (r) => (r.ok ? parseUiLines(r.data).map((e) => e.name) : []);
/** Real clicks and keys by another program, like the teacher's own. */
const NATIVE = `Add-Type -Name N -Namespace T -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, System.UIntPtr e);';`;
const clickAt = (x, y) => ps(`${NATIVE} [void][T.N]::SetCursorPos(${x}, ${y}); Start-Sleep -Milliseconds 60; [T.N]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [T.N]::mouse_event(4,0,0,0,[UIntPtr]::Zero)`);

await check('hands.ps1 starts with the eye in it', async () => {
  const t0 = Date.now(); const r = await call('front', {}, 60000);
  assert(r.ok, JSON.stringify(r));
  const i = await eye.info(); assert(i && !i.on, `closed until told: ${JSON.stringify(i)}`);
  await set(true); await sleep(300); const j = await eye.info(); assert(j?.on, JSON.stringify(j));
  return `ready in ${Date.now() - t0} ms`;
});

const memory = () => ps(`$p = Get-Process -Id ${hands.child.pid}; [math]::Round($p.PrivateMemorySize64 / 1MB)`);
await check('memory of the hands: before the eye, and after half a minute of talking with it open', async () => {
  await set(false); await openPage(html('mem.html', `<title>ذاكرة</title>${Array.from({ length: 200 }, (_, i) => `<button>م ${i}</button>`).join(' ')}`), /ذاكرة/); await sleep(2000);
  for (let i = 0; i < 3; i += 1) await call('ui_list', { quick: true, budget: 2500 });
  const a = memory(); await set(true); const m = [];
  for (let i = 0; i < 30; i += 1) { await call('eye', { soon: 8000 }); await sleep(1000); if (i % 10 === 9) m.push(memory()); }
  return `${a} MB → ${m.join(', ')} MB (${(await eye.info()).reads} readings)`;
});

const WINDOWS = [
  ['Explorer', async () => start('explorer.exe', [process.env.USERPROFILE]), /^explorer$/i],
  ['Notepad', async () => { await platform.openApp('notepad'); await bring(/notepad/i); }, /^notepad$/i],
  ['Settings', async () => start('cmd', ['/c', 'start', '', 'ms-settings:display']), /systemsettings|applicationframehost/i],
  ['Edge (a page with 300 buttons)', async () => edge(html('many.html', `<title>درس الكسور</title><h1>تمارين</h1>${Array.from({ length: 300 }, (_, i) => `<button>تمرين ${i + 1}</button>`).join(' ')}`)), /^msedge$/i],
];
await check('the list of buttons an order needs: with the eye shut, and open (he spoke for 1.2 s before it)', async () => {
  const out = [];
  for (const [name, go, want] of WINDOWS) {
    await go(); const w = await inFront(want); if (!w) { out.push(`${name}: did not come to the front`); continue; }
    await sleep(2500);
    const time = async (on) => {
      await set(on); await sleep(700); const a = []; let n = 0; const before = await eye.info();
      for (let i = 0; i < 7; i += 1) {
        if (on) await call('eye', { soon: 8000 });
        await sleep(1200);
        const t = Date.now(); const r = await call('ui_list', { quick: true, budget: 1500 }); a.push(Date.now() - t); n = names(r).length;
      }
      const after = await eye.info();
      return { ms: median(a), max: Math.max(...a), n, reused: after.reused - before.reused, took: after.lastTook };
    };
    await call('ui_list', { quick: true, budget: 2500 }); // (the first reading of a program is always slower)
    const shut = await time(false); const seen = await time(true);
    out.push(`${name}: ${shut.ms} → ${seen.ms} ms (worst ${shut.max} → ${seen.max}; ${shut.n} and ${seen.n} items; ready ${seen.reused} of 7; its own reading ${seen.took} ms)`);
    assert(Math.abs(shut.n - seen.n) <= Math.max(3, shut.n * 0.05), `${name}: a different list: ${shut.n} and ${seen.n}`);
  }
  assert(out.filter((l) => l.includes('→')).length >= 2, out.join('; '));
  return out.join('\n     ');
}, 200000);

await check('the first order after a program or a page opens (3 s after it came up): shut, and open', async () => {
  const out = [];
  const cases = [
    ['Edge, just opened', 'msedge.exe', /^msedge$/i, (k) => edge(html(`first${k}.html`, `<title>صفحة ${k}</title>${Array.from({ length: 200 }, (_, i) => `<button>زر ${i + 1}</button>`).join(' ')}`))],
    ['Settings, just opened', 'SystemSettings.exe', /systemsettings|applicationframehost/i, async () => start('cmd', ['/c', 'start', '', 'ms-settings:sound'])],
    ['Notepad, just opened', 'notepad.exe', /^notepad$/i, async () => { await platform.openApp('notepad'); await bring(/notepad/i); }],
  ];
  for (const [name, image, want, go] of cases) {
    const got = { false: [], true: [] }; let n = [];
    for (let k = 0; k < 6; k += 1) {
      const on = k % 2 === 1; kill(image); await sleep(900); await set(on);
      await go(k); if (!(await inFront(want))) { out.push(`${name}: did not come to the front`); break; }
      await sleep(1900); if (on) await call('eye', { soon: 8000 }); await sleep(1100); // (he speaks for a second)
      const t = Date.now(); const r = await call('ui_list', { quick: true, budget: 1500 }); got[on].push(Date.now() - t); n.push(names(r).length);
    }
    if (got.true.length === 3) out.push(`${name}: ${median(got.false)} → ${median(got.true)} ms (${got.false.join(', ')} → ${got.true.join(', ')}; items ${n.join(', ')})`);
  }
  assert(out.some((l) => l.includes('→')), out.join('; '));
  return out.join('\n     ');
}, 150000);

await check('a slide show is left alone (a window of the class PowerPoint gives its show)', async () => {
  const src = join(dir, 'show.ps1');
  writeFileSync(src, `\uFEFFAdd-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class S {
  public delegate IntPtr P(IntPtr h, uint m, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct WC { public uint style; public P proc; public int a; public int b; public IntPtr inst; public IntPtr icon; public IntPtr cur; public IntPtr bg; public string menu; public string name; }
  [StructLayout(LayoutKind.Sequential)] public struct M { public IntPtr h; public uint m; public IntPtr w; public IntPtr l; public uint t; public int x; public int y; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern ushort RegisterClass(ref WC c);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(uint ex, string c, string t, uint s, int x, int y, int w, int h, IntPtr p, IntPtr m, IntPtr i, IntPtr z);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr DefWindowProc(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern int GetMessage(out M m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref M m);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  static P keep = DefWindowProc;
  public static void Go() {
    var c = new WC(); c.proc = keep; c.name = "screenClass"; c.bg = (IntPtr)5; RegisterClass(ref c);
    var h = CreateWindowEx(0, "screenClass", "PowerPoint Slide Show - [lesson.pptx]", 0x90000000, 0, 0, 1200, 900, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
    CreateWindowEx(0, "BUTTON", "on the slide", 0x50000000, 40, 40, 200, 60, h, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
    SetForegroundWindow(h); M m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) DispatchMessage(ref m);
  }
}
"@
[S]::Go()`.replace('\\uFEFF', '\uFEFF'));
  await set(true);
  const show = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', src], { stdio: 'ignore' });
  try {
    let w = await until(async () => { const x = await front(); return x?.cls === 'screenClass' ? x : null; }, 6000);
    if (!w) { const l = await call('win_list', {}); const row = String(l.data || '').split('\n').find((x) => /Slide Show/.test(x)); if (row) await call('win_do', { hwnd: row.split('\t')[0], op: 'focus' }); w = await until(async () => { const x = await front(); return x?.cls === 'screenClass' ? x : null; }, 5000); }
    assert(w, `the show did not come to the front: ${JSON.stringify(await front())}`);
    await sleep(200); const a = await eye.info(); await call('eye', { soon: 8000 }); await sleep(2500); const b = await eye.info();
    assert(/show/.test(b.reading) && b.reads === a.reads && b.items === 0, JSON.stringify(b));
    return `${b.reading}, 0 readings`;
  } finally { show.kill(); }
});

await check('a whole order «اضغط على …» on a real page: shut, and open', async () => {
  const url = html('press.html', `<title>اختبار الضغط</title>${Array.from({ length: 120 }, (_, i) => `<button>خيار ${i + 1}</button>`).join(' ')}<p><button onclick="n=(window.n||0)+1;document.title='ضغطات '+n">الحل</button>`);
  await openPage(url, /اختبار الضغط/); await sleep(2500);
  const run = async (on) => {
    await set(on); const a = []; let done = 0;
    for (let i = 0; i < 6; i += 1) {
      if (on) await call('eye', { soon: 8000 });
      await sleep(1300); pilot.begin(); lines.length = 0;
      const was = Number(/ضغطات (\d+)/.exec((await front())?.title || '')?.[1] || 0);
      const t = Date.now(); const r = await pilot.step({ op: 'press', target: { name: 'الحل', ordinal: null } }); a.push(Date.now() - t);
      assert(r.ok, `${JSON.stringify(r)}\n     ${lines.join('\n     ')}`);
      if (await until(async () => Number(/ضغطات (\d+)/.exec((await front())?.title || '')?.[1] || 0) === was + 1, 2500)) done += 1;
    }
    assert(done === 6, `only ${done} of 6 presses arrived once each`);
    return a;
  };
  const shut = await run(false); const seen = await run(true);
  return `${median(shut)} → ${median(seen)} ms (all: ${shut.join(', ')} → ${seen.join(', ')}); every press arrived, once`;
});

await check('«اضغط على الحل» as the first order on a page that has just opened: shut, and open', async () => {
  const got = { false: [], true: [] }; const why = [];
  for (let k = 0; k < 8; k += 1) {
    const on = k % 2 === 1; kill('msedge.exe'); await sleep(900); await set(on);
    const T = new RegExp(`جديدة${k}`);
    await openPage(html(`new${k}.html`, `<title>جديدة${k}</title>${Array.from({ length: 150 }, (_, i) => `<button>زر ${i + 1}</button>`).join(' ')}<p><button onclick="document.title='انضغط ${k}'">الحل</button>`), T);
    await sleep(1500); if (on) await call('eye', { soon: 8000 }); await sleep(1100);
    pilot.begin(); lines.length = 0; const t = Date.now(); const r = await pilot.step({ op: 'press', target: { name: 'الحل', ordinal: null } });
    const hit = r.ok && await until(async () => new RegExp(`انضغط ${k}`).test((await front())?.title || ''), 3000);
    if (hit) got[on].push(Date.now() - t); else why.push(`${on ? 'open' : 'shut'}: ${JSON.stringify(r)}`);
  }
  assert(got.true.length >= 3, `open: ${got.true.length} of 4 arrived; ${why.join('; ')}`);
  return `from the order to the page having changed: ${got.false.length ? median(got.false) : '-'} → ${median(got.true)} ms (${got.false.join(', ')} → ${got.true.join(', ')}); arrived ${got.false.length} of 4 → ${got.true.length} of 4${why.length ? `; ${why.join('; ')}` : ''}`;
}, 150000);

await check('it is true at the moment of the order: a page that changes by itself, a click of his, another page', async () => {
  const url = html('moves.html', '<title>يتغير</title><div id="b"><button>الأول</button></div><script>let n=0;function next(){n+=1;b.innerHTML="<button>زر "+n+"</button>"}setInterval(next,1700)</script>');
  await openPage(url, /يتغير/); await sleep(2500);
  await set(true); await call('eye', { soon: 20000 }); await sleep(1500);
  let old = 0; let looked = 0; let reused = 0; const gaps = [];
  // his orders at any moment of the page's life: the list must hold the button that is there now
  for (let i = 0; i < 24; i += 1) {
    if (i % 6 === 0) await call('eye', { soon: 20000 });
    await sleep(230 + (i * 97) % 410); const i0 = await eye.info();
    const a = names(await call('ui_list', { quick: true, budget: 1500 })).find((n) => /^زر /.test(n)); const i1 = await eye.info();
    const b = names(await call('ui_list', { quick: true, fresh: true, budget: 1500 })).find((n) => /^زر /.test(n));
    looked += 1; if (i1.reused > i0.reused) reused += 1;
    const gap = Number(/\d+/.exec(b || '0')) - Number(/\d+/.exec(a || '0'));
    if (gap > 0) { gaps.push(gap); if (i1.reused > i0.reused) old += 1; }
  }
  // (the page may turn between the two readings; more than that is an old list)
  assert(old <= 2 && gaps.every((g) => g <= 1), `${old} of ${reused} ready lists were old; ${JSON.stringify(gaps)}`);
  return `${looked} looks, ${reused} of them ready before; behind the page: ${old}`;
});

await check('what was read ends with his click, a key, a change of the title or place, and Khalfoun\'s own press', async () => {
  const url = html('still.html', '<title>ساكنة</title><button>واحد</button><button>اثنين</button><p style="height:300px">نص</p>');
  await openPage(url, /ساكنة/); await sleep(2500);
  await set(true);
  const ready = async () => until(async () => { await call('eye', { soon: 8000 }); return (await eye.info()).ready; }, 8000);
  const w = await front(); const out = [];
  const ends = async (what, act) => { assert(await ready(), `${what}: nothing was ready before it: ${JSON.stringify(await eye.info())}`); const a = await front(); await act(); await sleep(60); const b = await front(); assert(a.stamp && a.stamp !== b.stamp, `${what}: the stamp stayed ${a.stamp}`); out.push(what); };
  await ends('a click of his', async () => clickAt(w.rect.x + Math.round(w.rect.w / 2), w.rect.y + Math.round(w.rect.h * 0.75)));
  await ends('a key by Khalfoun', async () => call('keys', { keys: 'tab', times: 1 }));
  await ends('the window moved', async () => call('win_do', { hwnd: w.hwnd, op: 'left' }));
  await ends('another window', async () => { await platform.openApp('notepad'); await bring(/notepad/i); await inFront(/^notepad$/i); });
  return out.join(', ');
});

await check('private windows are never read: a chat, a mail and a video call; the password box is marked and never read out', async () => {
  const out = [];
  for (const title of ['WhatsApp', 'Inbox (3) - someone@example.com - Gmail', 'Zoom Meeting']) {
    await openPage(html(`p${out.length}.html`, `<title>${title}</title><button>سر</button><p>كلام خاص</p>`), new RegExp(`^${title.slice(0, 5)}`));
    await sleep(400); const a = await eye.info(); await call('eye', { soon: 9000 }); await sleep(2600); const b = await eye.info();
    assert(/private/.test(b.reading) && b.items === 0 && b.reads === a.reads, `${title}: ${JSON.stringify(b)}`);
    out.push(`«${title.split(' ')[0]}» ${b.reading}, 0 readings`);
  }
  await edge(html('pass.html', '<title>دخول</title><label>كلمة السر <input type="password" value="hunter2secret"></label><button>دخول</button>'));
  await until(async () => /^دخول/.test((await front())?.title || '')); await call('eye', { soon: 9000 }); await sleep(2500);
  const l = await call('ui_list', { quick: true, budget: 1500 });
  assert(l.ok && !l.data.includes('hunter2secret'), 'the password itself is in the list');
  assert(parseUiLines(l.data).some((e) => /p/.test(e.flags)), `no box is marked as a password: ${l.data.slice(0, 400)}`);
  return `${out.join('; ')}; the password box is marked`;
});

await check('typing goes on whole while it watches', async () => {
  kill('notepad.exe'); await sleep(400); await platform.openApp('notepad'); await bring(/notepad/i); assert(await inFront(/^notepad$/i), `Notepad did not open: ${JSON.stringify(await front())}`); await sleep(1500);
  await set(true); const want = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
  for (let k = 0; k < 3; k += 1) await call('eye', { soon: 9000 });
  ps(`Add-Type -AssemblyName System.Windows.Forms; foreach ($w in '${want}'.Split(' ')) { [System.Windows.Forms.SendKeys]::SendWait($w + ' '); Start-Sleep -Milliseconds 45 }`);
  await sleep(500); await call('keys', { keys: 'ctrl+a', times: 1 }); await call('keys', { keys: 'ctrl+c', times: 1 }); await sleep(300);
  const got = ps('Get-Clipboard -Raw').trim(); assert(got === want, `Notepad holds ${JSON.stringify(got.slice(0, 200))}`);
  const i = await eye.info(); kill('notepad.exe');
  return `40 words while the window was read (${i.reads} readings so far)`;
});

await check('reading the screen (OCR) does not hold the hands: the window in front answers while it works', async () => {
  const png = join(dir, 'page.png');
  ps(`Add-Type -AssemblyName System.Drawing; $b = New-Object System.Drawing.Bitmap 1920,1080; $g = [System.Drawing.Graphics]::FromImage($b); $g.Clear([System.Drawing.Color]::White); $f = New-Object System.Drawing.Font 'Arial',18; for ($y = 10; $y -lt 1050; $y += 30) { $g.DrawString('The quick brown fox jumps over the lazy dog 12345 = 67890 and again the quick brown fox jumps', $f, [System.Drawing.Brushes]::Black, 10, $y) }; $b.Save('${png.replace(/'/g, "''")}'); $g.Dispose(); $b.Dispose()`);
  const info = await call('ocr_init', {}); if (!info.ok) return `no OCR on this machine: ${info.error}`;
  const one = Date.now(); const first = await call('ocr', { path: png, langs: ['en'] }); const alone = Date.now() - one;
  assert(first.ok && JSON.stringify(first.data).includes('quick'), JSON.stringify(first).slice(0, 300));
  let over = false; const t0 = Date.now(); const reading = Promise.all([1, 2, 3].map(() => call('ocr', { path: png, langs: ['en'] }))).then((r) => { over = true; return r; });
  const waits = []; while (!over && waits.length < 60) { const t = Date.now(); await call('front', {}); waits.push(Date.now() - t); await sleep(15); }
  const all = await reading; assert(all.every((r) => r.ok), JSON.stringify(all.find((r) => !r.ok)));
  assert(median(waits) < 40, `front waited ${median(waits)} ms`);
  return `one reading ${alone} ms; three together ${Date.now() - t0} ms, and «which window» answered ${waits.length} times meanwhile: median ${median(waits)} ms, worst ${Math.max(...waits)} ms`;
});

const ticks = () => { const o = {}; for (const l of ps(`$h = Get-Process -Id ${hands.child.pid}; "hands=" + $h.TotalProcessorTime.TotalMilliseconds; "mem=" + ($h.PrivateMemorySize64 / 1MB); $e = 0; Get-Process msedge -ErrorAction SilentlyContinue | ForEach-Object { try { $e += $_.TotalProcessorTime.TotalMilliseconds } catch {} }; "edge=" + $e; "cores=" + [Environment]::ProcessorCount`).split(/\r?\n/)) { const [k, v] = l.split('='); o[k] = Number(v); } return o; };
await check('what it costs: processor time of the hands and of the browser, eye shut and open', async () => {
  const out = []; const SEC = 20; const drawn = async () => Number(/تتحرك (\d+)/.exec((await front())?.title || '')?.[1] || 0);
  const pages = [
    ['a quiet page', html('quiet.html', `<title>هادئة</title>${Array.from({ length: 200 }, (_, i) => `<button>ب ${i}</button>`).join('')}`), false],
    ['a page that moves all the time', html('busy.html', `<title>تتحرك</title><canvas id=c width=900 height=400></canvas><div id=l></div>${Array.from({ length: 150 }, (_, i) => `<button>ب ${i}</button>`).join('')}<script>const g=c.getContext('2d');let t=0;(function f(){t+=1;g.clearRect(0,0,900,400);g.fillRect((t*7)%900,100,60,60);requestAnimationFrame(f)})();setInterval(()=>{document.title='تتحرك '+t},9000);setInterval(()=>{l.innerHTML='<button>جديد '+t+'</button>'},250)</script>`), false],
    ['the busy page while he talks to Khalfoun all the time', null, true],
    ['the busy page after that, quiet again (the browser knows it is being read)', null, false],
  ];
  for (const [name, url, talking] of pages) {
    if (url) { kill('msedge.exe'); await sleep(800); await edge(url); assert(await inFront(/^msedge$/i), 'Edge did not open'); await sleep(5000); }
    const row = {};
    for (const on of [false, true]) {
      await set(on); await sleep(1500); const a = ticks(); const t = Date.now(); const i0 = await eye.info(); const d0 = await drawn();
      while (Date.now() - t < SEC * 1000) { if (talking && on) await call('eye', { soon: 8000 }); await sleep(1000); }
      const ms = Date.now() - t; const b = ticks(); const i1 = await eye.info(); const d1 = await drawn();
      row[on] = { hands: ((b.hands - a.hands) / ms) * 100, edge: ((b.edge - a.edge) / ms) * 100, mem: b.mem, reads: i1.reads - i0.reads, readMs: i1.readMs - i0.readMs, cores: b.cores, drawn: d1 - d0 };
    }
    const f = (v) => v.toFixed(1);
    out.push(`${name}: hands ${f(row.false.hands)}% → ${f(row.true.hands)}% of one core; browser ${f(row.false.edge)}% → ${f(row.true.edge)}%; memory of the hands ${f(row.false.mem)} → ${f(row.true.mem)} MB; ${row.true.reads} readings in ${SEC} s, ${row.true.readMs} ms in all (${row.true.cores} cores)${row.true.drawn ? `; the page drew ${row.false.drawn} → ${row.true.drawn} frames` : ''}`);
  }
  return out.join('\n     ');
}, 260000);

await check('a page with 6000 buttons (like a very full sheet): it is not read again and again', async () => {
  kill('msedge.exe'); await sleep(800); await edge(html('huge.html', `<title>كبيرة</title>${Array.from({ length: 6000 }, (_, i) => `<button>خ${i}</button>`).join('')}<script>let n=0;setInterval(()=>{const b=document.createElement('button');b.textContent='+'+(++n);document.body.prepend(b)},2500)</script>`));
  assert(await inFront(/^msedge$/i), 'Edge did not open'); await sleep(4000); await set(true); const i0 = await eye.info();
  await sleep(25000); const i1 = await eye.info(); for (let k = 0; k < 6; k += 1) { await call('eye', { soon: 8000 }); await sleep(1000); } const i2 = await eye.info();
  const quiet = i1.readMs - i0.readMs; assert(quiet < 25000 * 0.05 + 2500 + i1.lastTook, `${quiet} ms of reading in 25 s`);
  const t = Date.now(); const r = await call('ui_list', { quick: true, budget: 1500 }); const ms = Date.now() - t;
  return `quiet: ${i1.reads - i0.reads} readings in 25 s (${quiet} ms); while he talks: ${i2.reads - i1.reads} in 6 s (${i2.readMs - i1.readMs} ms); the last took ${i2.lastTook} ms; an order's list then ${ms} ms, ${names(r).length} items`;
});

await check('shut again: it stops at once and keeps nothing', async () => {
  await set(false); await sleep(400); const a = await eye.info(); await call('eye', { soon: 5000 }); await sleep(1500); const b = await eye.info();
  assert(!b.on && b.reads === a.reads && b.items === 0, JSON.stringify(b));
  const w = await front(); assert(w && !w.stamp, 'no stamp while it is shut');
});

for (const i of ['notepad.exe', 'msedge.exe', 'SystemSettings.exe']) kill(i);
hands.stop();
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
