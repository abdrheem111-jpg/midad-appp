// 5.17 «صوت أونلاين» on a real Windows with its real Edge (CI): how soon he can speak, that silence is
// silence, that a dead line is given up in time, that nothing of Edge stays behind; then the same inside
// the real app, with the voice cut in the middle of a sentence.   node tools/edge-voice-check.mjs [module|app]
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createEdgeVoice, findEdge } from '../src/main/voice/edge-voice.js';

if (process.platform !== 'win32') { console.log('Windows only; skipped.'); process.exit(0); }
const what = process.argv[2] || 'all';
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const until = async (fn, ms) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await sleep(40); } };
const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
let bad = 0; const say = (ok, t) => { if (!ok) bad += 1; console.log(`${ok ? 'ok' : 'not ok'} - ${t}`); };
const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
/** The Edge processes opened with this profile folder, and the memory they hold. */
const edges = (dir) => JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', `$p=@(Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${dir}*' }); @{n=$p.Count; mb=[math]::Round((($p | ForEach-Object { (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).PrivateMemorySize64 } | Measure-Object -Sum).Sum)/1MB)} | ConvertTo-Json -Compress`], { encoding: 'utf8' }));
const tmp = mkdtempSync(join(tmpdir(), 'khalfoun-edgevoice-'));
const LINES = ['هلا والله يا شباب! جاهزين للحصة؟', 'نطرح خمسة من الطرفين، وبعدين نحسب الحل.', 'صح عليك يا محمد!', 'وين الغلط في هالخطوة؟ شوفوها بهدوء.', 'أحسنت، إجابتك واضحة.'];

if (what !== 'app') {
  say(Boolean(await findEdge()), 'Edge is on the computer');
  const events = []; const v = createEdgeVoice({ dir: join(tmp, 'one'), onEvent: (e) => events.push({ ...e, at: Date.now() }), log: (...a) => console.log('    ', ...a) });
  let t = Date.now();
  say(await v.start(), `ready to speak ${Date.now() - t} ms after opening (a new profile)`);
  const firsts = []; let words = 0;
  for (const [i, line] of LINES.entries()) {
    t = Date.now(); v.say(i, line, { rate: 1 });
    const w = await until(() => events.find((e) => e.t === 'word' && e.id === i), 5000);
    if (w) firsts.push(w.at - t);
    await until(() => events.find((e) => (e.t === 'end' || e.t === 'error') && e.id === i), 15000);
    words += events.filter((e) => e.t === 'word' && e.id === i).length;
  }
  say(firsts.length === LINES.length && Math.max(...firsts) < 3000, `the first word comes after ${mid(firsts)} ms (${firsts.join(', ')})`);
  say(words >= LINES.join(' ').split(/\s+/).length - 3, `every word tells when it is said (${words})`);
  v.say(90, `${LINES.join(' ')} ${LINES.join(' ')}`, {}); await until(() => events.find((e) => e.t === 'word' && e.id === 90), 5000);
  const n = events.length; v.hush(); await sleep(900);
  say(events.length === n, 'silence is silence at once');
  t = Date.now(); v.say(91, LINES[2], {});
  say(await until(() => events.find((e) => e.t === 'word' && e.id === 91), 4000), `and he speaks again after it (${Date.now() - t} ms)`);
  const held = edges('one'); console.log(`     Edge out of sight: ${held.n} processes, ${held.mb} MB of its own memory`);
  v.stop(); await sleep(2500);
  say(edges('one').n === 0, 'nothing of Edge stays behind');
  // no way out to the internet: never «ready», and the lesson does not wait for it
  const off = createEdgeVoice({ dir: join(tmp, 'two'), extraArgs: ['--proxy-server=127.0.0.1:9'], log: (...a) => console.log('    ', ...a) });
  t = Date.now(); const was = await off.start();
  say(was === false && off.ready === false, `without a way to the service he does not say «ready» (known after ${Date.now() - t} ms, nobody waiting)`);
  off.stop(); await sleep(2500);
}

if (what !== 'module') {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const electron = createRequire(import.meta.url)('electron');
  const data = join(tmp, 'app'); mkdirSync(data);
  writeFileSync(join(data, 'settings.json'), JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
  writeFileSync(join(data, 'memory.json'), JSON.stringify({ name: 'تجربة', humor: 1, onboarded: true, level: 3, interactions: 5, speak: true, sounds: false }));
  const env = { ...process.env, KHALFOUN_SOFTGL: '1', KHALFOUN_USER_DATA: data }; delete env.NODE_OPTIONS;
  const app = spawn(electron, ['--remote-debugging-port=9334', root], { env, stdio: 'ignore' }); const opened = Date.now();
  const log = () => read(join(data, 'khalfoun-log.txt'));
  try {
    const target = await until(async () => { try { return (await (await fetch('http://127.0.0.1:9334/json')).json()).find((x) => x.type === 'page' && /index\.html/.test(x.url)); } catch { return null; } }, 40000);
    if (!target) throw new Error('the page did not come up');
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
    let id = 0; const waits = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); waits.get(d.id)?.(d); };
    const ev = (expression) => new Promise((r, no) => { id += 1; waits.set(id, (d) => { if (d.result?.exceptionDetails) no(new Error(JSON.stringify(d.result.exceptionDetails).slice(0, 400))); else r(d.result?.result?.value); }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
    const ready = await until(async () => await ev('Boolean(window.__khalfoun?.voiceOut?.farReady)').catch(() => false), 45000);
    say(ready, `the app: عبدالله is ready ${Date.now() - opened} ms after Khalfoun was opened, by itself`);
    const off = await ev('(async () => { const st = await window.khalfoun.localVoice.status(); return st.installed ? { ok: true } : window.khalfoun.localVoice.install(); })()');
    say(await until(async () => await ev('window.khalfoun.localVoice.status().then((s) => s.installed)'), 180000), `the app: his voice without the internet is on the PC (${JSON.stringify(off?.status?.sizeMB)} MB)`);
    const alone = await ev('window.khalfoun.localVoice.preview("boy").then((r) => ({ ok: r.ok, error: r.error, bytes: r.audio?.length, ms: r.ms }))');
    say(alone.ok === true && alone.bytes > 50000, `the app: and it speaks (${JSON.stringify(alone)})`);
    await sleep(1500);
    await ev(`(() => { const v = window.__khalfoun.voiceOut; const L = window.__L = []; const t0 = performance.now(); window.__at = () => Math.round(performance.now() - t0);
      const word = v.onWord; v.onWord = () => { L.push(['word', window.__at(), v.reply?.mode]); word?.(); };
      const piece = v.onPieceStart; v.onPieceStart = (i) => { L.push(['sound', window.__at(), v.reply?.mode]); piece?.(i); };
      const end = v.onEnd; v.onEnd = () => { L.push(['end', window.__at()]); end?.(); }; return 1; })()`);
    const run = async (text) => { await ev(`(() => { window.__L.length = 0; window.__L.push(['ask', window.__at()]); return window.__khalfoun.voiceOut.speak(${JSON.stringify(text)}); })()`); };
    const L = () => ev('window.__L');
    const over = (ms) => until(async () => (await L()).some((x) => x[0] === 'end'), ms);
    const first = [];
    for (const line of LINES) { await run(line); await over(20000); const l = await L(); first.push((l.find((x) => x[0] === 'sound')?.[1] ?? 99999) - l[0][1]); }
    say(Math.max(...first) < 3000, `the app: from the sentence to his first word ${mid(first)} ms (${first.join(', ')})`);
    // the voice is cut in the middle: the rest comes from his voice on the PC
    await run(`${LINES[1]} ${LINES[3]} ${LINES[0]} ${LINES[1]}`);
    await until(async () => (await L()).filter((x) => x[0] === 'word').length >= 4, 8000);
    const cutAt = await ev('window.__at()');
    execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*edge-voice*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"]);
    await over(40000);
    const l = await L(); const carried = l.find((x) => x[0] === 'sound' && x[1] > cutAt && x[2] === 'cloud');
    say(Boolean(carried), `the app: Edge was killed in the middle; his voice on the PC carried on ${carried ? `${carried[1] - cutAt} ms after the kill (the kill itself takes about a second)` : `never: ${JSON.stringify(l.slice(-6))}`}`);
    say(await until(async () => await ev('window.__khalfoun.voiceOut.farReady'), 45000), 'the app: عبدالله comes back by himself');
    const held = edges('edge-voice'); console.log(`     Edge out of sight: ${held.n} processes, ${held.mb} MB of its own memory`);
    // the switch in the settings
    const pick = (p) => ev(`(async () => { const s = document.getElementById('voice-provider'); s.value = '${p}'; s.dispatchEvent(new Event('change')); await new Promise((r) => setTimeout(r, 2500)); window.__khalfoun.voiceOut.stop(); return window.__khalfoun.voiceOut.newReply().mode; })()`);
    const a = await pick('offline'); await sleep(1500);
    say(a === 'cloud' && edges('edge-voice').n === 0, `the switch: his voice of before, and Edge is closed (${a})`);
    await pick('edge'); say(await until(async () => await ev("window.__khalfoun.voiceOut.newReply().mode === 'far'"), 30000), 'the switch: عبدالله again');
    await ev('window.close()').catch(() => {});
  } catch (err) { say(false, `the app: ${String(err?.stack || err).slice(0, 500)}`); }
  await sleep(1500); try { app.kill(); } catch { /* closed */ }
  await until(() => edges('edge-voice').n === 0, 9000);
  say(edges('edge-voice').n === 0, 'the app is closed: nothing of Edge stays behind');
  console.log(log().split('\n').filter((x) => /edge voice|voice:|voice failed|local voice/.test(x)).map((x) => `     ${x.slice(0, 220)}`).join('\n'));
}
process.exit(bad ? 1 : 0);
