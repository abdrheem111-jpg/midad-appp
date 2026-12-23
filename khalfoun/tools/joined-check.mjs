// 5.12.0, the three together on a real Windows (CI): his ear (Chrome), his voice (Edge) and the hands in one Khalfoun:
// how soon each is ready, the memory they hold, the voice lock inside the real app, and that nothing stays behind.
//   node tools/joined-check.mjs <folder of NAME.wav>
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { downsample, encodeWav } from '../src/renderer/wav.js';

if (process.platform !== 'win32') { console.log('Windows only; skipped.'); process.exit(0); }
const root = fileURLToPath(new URL('..', import.meta.url)); const electron = createRequire(import.meta.url)('electron'); const folder = resolve(process.argv[2]);
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const until = async (fn, ms) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await sleep(100); } };
const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
let bad = 0; const say = (ok, t) => { if (!ok) bad += 1; console.log(`${ok ? 'ok' : 'not ok'} - ${t}`); };
const tmp = mkdtempSync(join(tmpdir(), 'khalfoun-joined-')); const data = join(tmp, 'app'); mkdirSync(data); const mic = join(tmp, 'mic.wav'); writeFileSync(mic, encodeWav(new Float32Array(16000 * 5), 16000));
/** Processes whose command line holds a word, and the memory that is only theirs. */
const held = () => JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', `$all=Get-CimInstance Win32_Process; function G($n,$w){ $p=@($all | Where-Object { $_.Name -eq $n -and $_.CommandLine -like $w -and $_.CommandLine -notlike '*Get-CimInstance*' }); $mb=0; foreach($x in $p){ $q=Get-Process -Id $x.ProcessId -ErrorAction SilentlyContinue; if($q){ $mb+=$q.PrivateMemorySize64/1MB } }; @{n=$p.Count; mb=[math]::Round($mb)} }; @{ khalfoun=(G 'electron.exe' '*'); ear=(G 'chrome.exe' '*chrome-ear*'); voice=(G 'msedge.exe' '*edge-voice*'); hands=(G 'powershell.exe' '*khalfoun-*') } | ConvertTo-Json -Compress`], { encoding: 'utf8' }));
writeFileSync(join(data, 'settings.json'), JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
writeFileSync(join(data, 'memory.json'), JSON.stringify({ name: 'تجربة', humor: 1, onboarded: true, level: 3, interactions: 5, alwaysListen: true, speak: true, sounds: false }));
const env = { ...process.env, KHALFOUN_SOFTGL: '1', KHALFOUN_USER_DATA: data }; delete env.NODE_OPTIONS;
const app = spawn(electron, ['--remote-debugging-port=9336', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${mic}`, root], { env, stdio: 'ignore' }); const opened = Date.now(); const after = () => Date.now() - opened;
const log = () => read(join(data, 'khalfoun-log.txt'));
try {
  const target = await until(async () => { try { return (await (await fetch('http://127.0.0.1:9336/json')).json()).find((x) => x.type === 'page' && /index\.html/.test(x.url)); } catch { return null; } }, 40000);
  if (!target) throw new Error('the page did not come up');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
  let id = 0; const waits = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); waits.get(d.id)?.(d); };
  const ev = (expression) => new Promise((r, no) => { id += 1; waits.set(id, (d) => { if (d.result?.exceptionDetails) no(new Error(JSON.stringify(d.result.exceptionDetails).slice(0, 400))); else r(d.result?.result?.value); }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
  const at = {};
  await until(async () => {
    if (!at.page && await ev("document.documentElement.dataset.ready === '1'").catch(() => false)) at.page = after();
    if (!at.voice && await ev('Boolean(window.__khalfoun?.voiceOut?.farReady)').catch(() => false)) at.voice = after();
    if (!at.ear && /hearing with chrome/.test(log())) at.ear = after();
    return at.page && at.voice && at.ear;
  }, 60000);
  say(at.page && at.voice && at.ear, `from opening Khalfoun: on the screen ${at.page} ms, hears ${at.ear} ms, speaks with عبدالله ${at.voice} ms`);
  await sleep(20000); const m = held(); console.log(`     memory of their own: ${Object.entries(m).map(([k, v]) => `${k} ${v.mb} MB in ${v.n}`).join(', ')}; together ${Object.values(m).reduce((n, v) => n + v.mb, 0)} MB`);
  say(m.ear.n > 0 && m.voice.n > 0, 'the ear and the voice are both open');
  // (the clips are 48 kHz, for a sound card; what the app's own microphone hands over is 16 kHz)
  const at16 = (name) => { const b = readFileSync(join(folder, `${name}.wav`)); const x = Float32Array.from({ length: (b.length - 44) >> 1 }, (_, i) => b.readInt16LE(44 + i * 2) / 32768); return Buffer.from(encodeWav(downsample(x, b.readUInt32LE(24), 16000), 16000)).toString('base64'); };
  const wav = (name) => `Uint8Array.from(atob('${at16(name)}'), (c) => c.charCodeAt(0))`;
  const hears = () => ev(`window.khalfoun.transcribe(${wav('timer')}, 'command').then((r) => JSON.stringify({ text: r?.text, by: r?.service, ms: r?.ms }))`); const once = await hears(); say(/مؤقت|موقت/.test(once || ''), `a recorded order is heard (${once})`);
  // «سكر المتصفح»: his own browser windows close, never the hidden Chrome and Edge that hear and speak
  spawn('cmd', ['/c', 'start', '', 'msedge', '--no-first-run', '--new-window', 'about:blank'], { detached: true, stdio: 'ignore' }).unref(); await sleep(9000);
  const before = held(); const seen = () => Number(execFileSync('powershell', ['-NoProfile', '-Command', "@(Get-Process msedge,chrome -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }).Count"], { encoding: 'utf8' }).trim()); const his = seen();
  const shut = await ev("window.khalfoun.runAction({ type: 'close_app', params: { app: 'browser' } }).then((r) => JSON.stringify(r).slice(0, 120))"); await sleep(4000); const now = held();
  const alive = await ev('Boolean(window.__khalfoun.voiceOut.farReady)');
  say(his > 0 && seen() === 0 && now.ear.n > 0 && now.voice.n > 0 && alive, `«سكر المتصفح» closes his window (${his} → ${seen()}) and leaves the ear and the voice (${before.ear.n}/${before.voice.n} → ${now.ear.n}/${now.voice.n}, ready ${alive}; ${shut})`);
  const still = await hears(); const again = await ev("window.khalfoun.runAction({ type: 'close_app', params: { app: 'browser' } }).then((r) => JSON.stringify(r).slice(0, 120))"); say(/not_running/.test(again || ''), `said again with no browser open, nothing is closed (${again})`);
  say(/مؤقت|موقت/.test(still || '') && /chrome/.test(still || ''), `and after that he still hears (${still})`);
  // «قفل على صوت المنادي»: the voice print inside the real app
  const off = await ev('window.khalfoun.voicePrint.status()'); say(off?.ownerOn === false && off?.lockOn === false, 'the voice lock is off unless he turns it on');
  const got = await ev('window.khalfoun.voicePrint.install()'); say(got?.ok !== false, `its model comes down (${JSON.stringify(got).slice(0, 120)})`);
  await ev('window.khalfoun.voicePrint.settings({ ownerOn: false, lockOn: true })');
  const one = await ev(`window.khalfoun.voicePrint.note(${wav('over')})`); await ev('window.khalfoun.voicePrint.wake()');
  const same = await ev(`window.khalfoun.voicePrint.note(${wav('timer')})`); const other = await ev(`window.khalfoun.voicePrint.note(${wav('class')})`);
  say(one?.ok === true && same?.callerScore > (other?.callerScore ?? 1), `it tells the caller from another voice: ${JSON.stringify({ same: same?.callerScore, other: other?.callerScore, caller: [same?.caller, other?.caller] })}`);
  await ev('window.khalfoun.voicePrint.settings({ ownerOn: false, lockOn: false })');
  await ev('window.khalfoun.quit ? window.khalfoun.quit() : window.close()').catch(() => {});
} catch (err) { say(false, String(err?.stack || err).slice(0, 600)); }
const gone = await until(() => app.exitCode !== null || app.signalCode, 10000); say(gone, 'Khalfoun closes by itself when he closes it'); try { app.kill(); } catch { /* closed */ }
const clean = await until(() => { const m = held(); return m.ear.n + m.voice.n + m.hands.n === 0 ? m : null; }, 15000);
say(Boolean(clean), `closed: no ear, no voice, no hands left behind (${JSON.stringify(clean || held())})`);
// what the two cost when he opens Khalfoun: the same computer, a second opening, without them and with them
const openTime = async (both) => {
  const d = mkdtempSync(join(tmp, 'open-')); writeFileSync(join(d, 'settings.json'), JSON.stringify({ onboarded: true, level: 3, kidsMode: false, ...(both ? {} : { voiceProvider: 'offline' }) })); if (!both) writeFileSync(join(d, 'cloud.json'), JSON.stringify({ use: { hear: false, brain: true, voice: true } })); writeFileSync(join(d, 'memory.json'), read(join(data, 'memory.json')) || '{}');
  const t0 = Date.now(); const p = spawn(electron, ['--remote-debugging-port=9337', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${mic}`, root], { env: { ...env, KHALFOUN_USER_DATA: d }, stdio: 'ignore' });
  const page = await until(async () => { try { return (await (await fetch('http://127.0.0.1:9337/json')).json()).find((x) => x.type === 'page' && /index\.html/.test(x.url)); } catch { return null; } }, 40000);
  const w = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { w.onopen = r; }); let n = 0; const back = new Map(); w.onmessage = (m) => { const x = JSON.parse(m.data); back.get(x.id)?.(x.result?.result?.value); };
  const ask = (expression) => new Promise((r) => { n += 1; back.set(n, r); w.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })); });
  await until(() => ask("document.documentElement.dataset.ready === '1'"), 40000); const ms = Date.now() - t0;
  await sleep(4000); await Promise.race([ask('window.khalfoun.quit()'), sleep(1000)]); await until(() => p.exitCode !== null, 12000); if (p.exitCode === null) p.kill(); await sleep(1500); return ms;
};
try {
  const t = { without: [], with: [] };
  for (let i = 0; i < 3; i += 1) { t.without.push(await openTime(false)); t.with.push(await openTime(true)); }
  console.log(`     on the screen, opened again: without the new ear and voice ${t.without.join(', ')} ms; with them ${t.with.join(', ')} ms`);
} catch (err) { console.log(`     opening times: ${String(err?.message || err).slice(0, 200)}`); }
if (!clean) console.log(execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*khalfoun-*' -and $_.CommandLine -notlike '*Get-CimInstance*' } | ForEach-Object { '     left: ' + $_.ProcessId + ' of ' + $_.ParentProcessId + ' since ' + $_.CreationDate.ToString('HH:mm:ss') + ' ' + $_.CommandLine }"], { encoding: 'utf8' }));
if (bad) console.log(log().split('\n').slice(-60).map((l) => `     ${l.slice(0, 220)}`).join('\n'));
process.exit(bad ? 1 : 0);
