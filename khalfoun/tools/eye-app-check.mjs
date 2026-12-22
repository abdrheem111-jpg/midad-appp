// 5.15 «عين حية» inside the real app on Windows (CI): does it cost Khalfoun any of his movement while he explains,
// and how much sooner is the picture of «حل هذي» ready (tools/eye-picture.mjs).
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (process.platform !== 'win32') { console.log('Windows only; skipped.'); process.exit(0); }
const root = fileURLToPath(new URL('..', import.meta.url));
const electron = createRequire(import.meta.url)('electron');
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const tmp = mkdtempSync(join(tmpdir(), 'khalfoun-eyeapp-'));
const env = { ...process.env, KHALFOUN_SOFTGL: '1' }; delete env.NODE_OPTIONS;
const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
const until = async (fn, ms) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await sleep(200); } };
let bad = 0; const say = (ok, t) => { if (!ok) bad += 1; console.log(`${ok ? 'ok' : 'not ok'} - ${t}`); };

/** One call to the page over the debugger's own line. */
async function page(port) {
  const target = await until(async () => { try { return (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page' && /index\.html/.test(t.url)); } catch { return null; } }, 40000);
  if (!target) throw new Error('the page did not come up');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
  let id = 0; const wait = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); wait.get(d.id)?.(d); };
  return (expression) => new Promise((r, no) => { id += 1; wait.set(id, (d) => { if (d.result?.exceptionDetails) no(new Error(JSON.stringify(d.result.exceptionDetails).slice(0, 400))); else r(d.result?.result?.value); }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
}
/** The screens of his classes are bigger than this machine's 1024×768. */
const RES = `Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class D {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)] public struct DM { [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string n; public short sv, dv, sz, ex; public int f; public int px, py, o, fo; public short c, d, y, t, col; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string fn; public short lp; public int bpp, w, h, df, hz, a1, a2, a3, a4, a5, a6, a7, a8; }
  [DllImport("user32.dll", CharSet = CharSet.Ansi)] public static extern int EnumDisplaySettings(string n, int i, ref DM m);
  [DllImport("user32.dll", CharSet = CharSet.Ansi)] public static extern int ChangeDisplaySettings(ref DM m, int f);
  public static string Go(int w, int h) { var m = new DM(); m.sz = (short)Marshal.SizeOf(typeof(DM)); EnumDisplaySettings(null, -1, ref m); m.w = w; m.h = h; m.f = 0x180000; return w + "x" + h + " -> " + ChangeDisplaySettings(ref m, 0); }
}
"@
[D]::Go(1920, 1080)`;
const resFile = join(tmp, 'res.ps1'); writeFileSync(resFile, RES);
try { console.log(`     screen: ${execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', resFile], { encoding: 'utf8' }).trim()} (0 = done)`); } catch (e) { console.log(`     the screen's size stayed: ${String(e.message).slice(0, 120)}`); }
const FRAMES = (ms) => `new Promise((done) => { let n = 0; let worst = 0; let was = performance.now(); const t0 = was; const f = (t) => { n += 1; worst = Math.max(worst, t - was); was = t; if (t - t0 < ${ms}) requestAnimationFrame(f); else done({ fps: Math.round(n / (t - t0) * 10000) / 10, worst: Math.round(worst) }); }; requestAnimationFrame(f); })`;

const data = join(tmp, 'app');
execFileSync('cmd', ['/c', 'mkdir', data]);
writeFileSync(join(data, 'settings.json'), JSON.stringify({ onboarded: true, level: 3, kidsMode: false, liveEye: true }));
writeFileSync(join(data, 'memory.json'), JSON.stringify({ name: 'تجربة', humor: 1, onboarded: true, level: 3, interactions: 5 }));
const app = spawn(electron, ['--remote-debugging-port=9333', root], { env: { ...env, KHALFOUN_USER_DATA: data }, stdio: 'ignore' });
try {
  const ev = await page(9333);
  await until(() => /eye: open/.test(read(join(data, 'khalfoun-log.txt'))), 25000);
  await sleep(4000);
  // a real page in front for the eye to read, with parts that come and go
  const f = join(tmp, 'busy.html'); writeFileSync(f, `<!doctype html><meta charset=utf-8><title>درس</title><div id=l></div>${Array.from({ length: 250 }, (_, i) => `<button>ب ${i}</button>`).join('')}<script>let n=0;setInterval(()=>{l.innerHTML='<button>جديد '+(++n)+'</button>'},300)</script>`);
  spawn('cmd', ['/c', 'start', '', 'msedge', '--no-first-run', '--new-window', f], { stdio: 'ignore' }); await sleep(6000);
  const started = await ev(`(async () => { const f = document.getElementById('command'); const i = f.querySelector('input'); i.value = 'اشرح دورة الماء'; f.dispatchEvent(new Event('submit', { cancelable: true })); return 'yes'; })()`);
  const log = () => read(join(data, 'khalfoun-log.txt'));
  const living = await until(() => /living: his body is in the card/.test(log()), 20000);
  await sleep(3000);
  const rows = [];
  for (let k = 0; k < 3; k += 1) {
    for (const on of [false, true]) {
      await ev(`window.khalfoun.updateSettings ? window.khalfoun.updateSettings({ liveEye: ${on} }).then(() => 1) : 0`); await sleep(700);
      // with the eye open, he talks all the time: the busiest it ever gets
      if (on) await ev(`(window.__eyeT = setInterval(() => window.khalfoun.eye.soon(false), 1000), 1)`);
      rows.push({ on, ...(await ev(FRAMES(5000))) });
      if (on) await ev(`(clearInterval(window.__eyeT), 1)`);
    }
  }
  const med = (on, k) => rows.filter((r) => r.on === on).map((r) => r[k]).sort((a, b) => a - b)[1];
  const shut = med(false, 'fps'); const open = med(true, 'fps');
  say(open >= shut * 0.9, `frames a second ${living ? 'while he explains with his living body' : `with Khalfoun on the screen (the explanation did not start: ${started})`}: ${shut} → ${open} (longest gap ${med(false, 'worst')} → ${med(true, 'worst')} ms); ${rows.map((r) => `${r.on ? 'open' : 'shut'} ${r.fps}`).join(', ')}`);
  say(/eye: closed[\s\S]*eye: open/.test(log()), 'the setting shuts the eye and opens it again');
  console.log(log().split('\n').filter((l) => /eye|living|hands:/.test(l)).slice(-14).map((l) => `     ${l}`).join('\n'));
} catch (e) { say(false, `the app: ${e.message}\n${read(join(data, 'khalfoun-log.txt')).split('\n').slice(-12).join('\n')}`); }
app.kill(); try { execFileSync('taskkill', ['/IM', 'msedge.exe', '/F'], { stdio: 'ignore' }); } catch { /* none */ }
await sleep(1500);

const out = join(tmp, 'picture.txt');
const pic = spawn(electron, [join(root, 'tools', 'eye-picture.mjs')], { env: { ...env, EYE_OUT: out }, stdio: 'ignore' });
await until(() => /END/.test(read(out)), 170000);
const text = read(out).replace(/END\s*$/, '').trim(); console.log(text || 'not ok - the picture check said nothing');
bad += (text.match(/^not ok/gm) || []).length + (/END/.test(read(out)) ? 0 : 1);
pic.kill();
rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
