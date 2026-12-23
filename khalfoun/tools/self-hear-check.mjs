// 5.16 + 5.17 together: his new ear (Chrome, live) and his online voice (Edge) in the real app, in one room. Edge's
// sound is not in the app's echo canceller, so the microphone hears him: he must not stop himself, nor take his own
// words for an order, and the teacher must still be heard over him and right after him.
// Linux with PulseAudio (CI): the speakers are a made-up sound card, a part of it goes back to the microphone with
// three echoes, and the teacher's sentences are played beside it.   node tools/self-hear-check.mjs <folder of NAME.wav>
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (process.platform !== 'linux') { console.log('Linux only; skipped.'); process.exit(0); }
const root = fileURLToPath(new URL('..', import.meta.url)); const electron = createRequire(import.meta.url)('electron'); const folder = resolve(process.argv[2]);
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const until = async (fn, ms) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await sleep(60); } };
const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
let bad = 0; const say = (ok, t) => { if (!ok) bad += 1; console.log(`${ok ? 'ok' : 'not ok'} - ${t}`); };
const pa = (...a) => execFileSync('pactl', a, { encoding: 'utf8' }).trim();
const words = (t) => t.replace(/[،.؛:!؟«»?]/g, ' ').split(/\s+/).filter(Boolean).length;

// ---- the room: speakers → microphone, quieter, three times (60, 95, 140 ms); the teacher goes straight to the microphone
const ECHO = Number(process.env.ECHO || 30); // % of the speakers' level that comes back first
pa('load-module', 'module-null-sink', 'sink_name=speakers', 'rate=48000'); pa('load-module', 'module-null-sink', 'sink_name=room', 'rate=48000');
for (const [ms, part] of [[60, 1], [95, 0.5], [140, 0.3]]) {
  const m = pa('load-module', 'module-loopback', 'source=speakers.monitor', 'sink=room', `latency_msec=${ms}`, 'source_dont_move=true', 'sink_dont_move=true');
  const list = JSON.parse(execFileSync('pactl', ['-f', 'json', 'list', 'sink-inputs'], { encoding: 'utf8' })); const i = list.find((x) => String(x.owner_module) === m || String(x.properties?.['module-stream.id'] || '') === m);
  pa('set-sink-input-volume', String(i.index), `${Math.round(ECHO * part)}%`);
}
pa('load-module', 'module-remap-source', 'master=room.monitor', 'source_name=mic', 'source_properties=device.description=RoomMic');
pa('set-default-sink', 'speakers'); pa('set-default-source', 'mic');
const teacher = (name) => spawnSync('paplay', ['--device=room', join(folder, `${name}.wav`)], { stdio: 'ignore' });
const teacherNow = (name) => spawn('paplay', ['--device=room', join(folder, `${name}.wav`)], { stdio: 'ignore' });

const tmp = mkdtempSync(join(tmpdir(), 'khalfoun-self-')); const data = join(tmp, 'app'); mkdirSync(data);
const wrap = (name, exe) => { const f = join(tmp, name); writeFileSync(f, `#!/bin/sh\nexec ${exe} --no-sandbox "$@" 2>/dev/null\n`); chmodSync(f, 0o755); return f; }; // (a throw-away test machine)
writeFileSync(join(data, 'settings.json'), JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
writeFileSync(join(data, 'memory.json'), JSON.stringify({ name: 'تجربة', humor: 1, onboarded: true, level: 3, interactions: 5, alwaysListen: true, speak: true, sounds: false }));
const env = { ...process.env, KHALFOUN_SOFTGL: '1', KHALFOUN_USER_DATA: data, KHALFOUN_EDGE: wrap('edge.sh', '/usr/bin/microsoft-edge'), KHALFOUN_CHROME: wrap('chrome.sh', '/usr/bin/google-chrome') }; delete env.NODE_OPTIONS;
const app = spawn(electron, ['--no-sandbox', '--remote-debugging-port=9335', '--use-fake-ui-for-media-stream', root], { env, stdio: 'ignore' }); const opened = Date.now();
const log = () => read(join(data, 'khalfoun-log.txt'));
const since = (n) => log().split('\n').slice(n); const mark = () => log().split('\n').length - 1;
const HEARD = /page: heard |heard «|session: |action /;
// what he says: with orders in it, his own name, the words that stop him, and plain teaching
const HIS = [
  'إذا تبي تعرف كم باقي من الوقت، قول لي: يا خلفون شغل المؤقت خمس دقايق.',
  'خلاص يا شباب، بس قبل لا نوقف نشوف الخطوة الأخيرة مع بعض.',
  'نطرح خمسة من الطرفين، وبعدين نقسم على اثنين، ويطلع لنا سين يساوي أربعة.',
  'افتح الكتاب على صفحة عشرين، وكبر الصورة عشان نشوف الشكل زين.',
  'أنا خلفون، واليوم معنا درس الجذور. جاهزين؟',
];
try {
  const target = await until(async () => { try { return (await (await fetch('http://127.0.0.1:9335/json')).json()).find((x) => x.type === 'page' && /index\.html/.test(x.url)); } catch { return null; } }, 40000);
  if (!target) throw new Error('the page did not come up');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
  let id = 0; const waits = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); waits.get(d.id)?.(d); };
  const ev = (expression) => new Promise((r, no) => { id += 1; waits.set(id, (d) => { if (d.result?.exceptionDetails) no(new Error(JSON.stringify(d.result.exceptionDetails).slice(0, 400))); else r(d.result?.result?.value); }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
  say(await until(() => ev('Boolean(window.__khalfoun?.voiceOut?.farReady)').catch(() => false), 60000), `عبدالله is ready ${Date.now() - opened} ms after Khalfoun was opened`);
  say(await until(() => /hearing with chrome/.test(log()), 45000), 'and he hears with Chrome');
  say(await until(() => ev('window.__khalfoun.wake.active'), 20000), 'the microphone is open');
  await ev(`(() => { const v = window.__khalfoun.voiceOut; const S = window.__S = { words: 0, ends: 0 }; const w = v.onWord; v.onWord = (...a) => { S.words += 1; w?.(...a); }; const e = v.onEnd; v.onEnd = (...a) => { S.ends += 1; e?.(...a); }; return 1; })()`);
  const speak = (t) => ev(`(() => { const S = window.__S; S.words = 0; S.ends = 0; window.__khalfoun.voiceOut.speak(${JSON.stringify(t)}); return 1; })()`);
  const S = () => ev('({ ...window.__S, speaking: window.__khalfoun.voiceOut.speaking, inSession: window.__khalfoun.inSession, mode: window.__khalfoun.voiceOut.reply?.mode })');
  const quiet = () => until(async () => !(await S()).speaking, 25000);
  const his = async (where) => {
    let cut = 0; let took = []; const kinds = [];
    for (const t of HIS) {
      const n = mark(); await speak(t); await until(async () => (await S()).words > 0, 8000); await quiet(); await sleep(3200); // (his echo has been read by then)
      const s = await S(); kinds.push(s.mode); const got = since(n); const did = got.filter((l) => /page: heard «|heard «.*→|session started| action |barge-in/.test(l) && !/taken off/.test(l));
      if (s.words < words(t) - 2) cut += 1; if (did.length) took.push(`«${t.slice(0, 40)}»: ${did.map((l) => l.slice(24, 200)).join(' | ')}`);
      console.log(`     ${where}: ${s.words}/${words(t)} words said; the ear wrote: ${got.filter((l) => /voice \(live|taken off|hearing:/.test(l)).map((l) => l.slice(24, 220)).join(' | ') || 'nothing'}`);
    }
    say(cut === 0, `${where}: he never stopped himself (${cut} of ${HIS.length} cut)`); say(!took.length, `${where}: none of his own words was taken for an order or a call (${took.length ? took.join('\n     ') : HIS.length})`);
  };
  await his('outside a session');
  // the teacher, over a quiet room
  let n = mark(); teacher('class'); await sleep(4000); say(!since(n).some((l) => /session started| action /.test(l)), 'a sentence to the class is left alone');
  n = mark(); teacher('call'); say(await until(async () => (await S()).inSession, 8000), 'the teacher calls him: he wakes'); await quiet(); await sleep(1500);
  await his('in a session');
  // the teacher over him
  await ev('window.__khalfoun.startSession()'); await speak(`${HIS[2]} ${HIS[3]} ${HIS[2]} ${HIS[3]}`); await until(async () => (await S()).words >= 5, 8000); n = mark(); let t0 = Date.now(); teacherNow('stop');
  // (louder than usual in the room, his first «خلاص» can drown in the voice from the speakers: a person says it again)
  let tries = 1; let stopped = await until(async () => !(await S()).speaking, 3000); let s1 = await S();
  if (!stopped) { tries = 2; t0 = Date.now(); teacherNow('stop'); stopped = await until(async () => !(await S()).speaking, 3000); s1 = await S(); }
  say(stopped && s1.words < 30, `«خلاص» over his voice stops him, said ${tries === 1 ? 'once' : 'TWICE'} (${s1.words} words said, ${Date.now() - t0} ms from the teacher's first sound)`); await quiet(); await sleep(2500);
  for (const [k, from] of [5, 9, 14].entries()) { // over the start, the middle and further on
    await ev('window.__khalfoun.startSession()'); await speak(`${HIS[2]} ${HIS[3]} ${HIS[2]}`); await until(async () => (await S()).words >= from, 12000); n = mark(); teacherNow('over');
    const got = await until(() => since(n).find((l) => /heard «.*(?:المؤقت|مؤقت)/.test(l) || /action .*(?:timer|remind)/.test(l)), 18000);
    const more = since(n).some((l) => /read once more/.test(l)) ? ', read a second time' : '';
    say(Boolean(got), `an order over his voice is heard, ${k + 1} of 3${more} (${got ? got.slice(24, 200) : since(n).filter((l) => /voice|barge|hear/.test(l)).map((l) => l.slice(24, 160)).join(' | ')})`); await quiet(); await sleep(3000);
  }
  // an order right after him
  await ev('window.__khalfoun.startSession()'); await speak(HIS[2]); await until(async () => (await S()).words > 3, 8000); await until(async () => !(await S()).speaking, 20000); await sleep(250); n = mark(); teacher('timer');
  const after = await until(() => since(n).find((l) => /heard «.*(?:المؤقت|مؤقت)/.test(l)), 9000);
  say(Boolean(after) && !/نطرح|الطرفين/.test(after || ''), `an order right after he ends is heard, without his words in it (${after ? after.slice(24, 200) : since(n).filter((l) => /voice|hear/.test(l)).map((l) => l.slice(24, 160)).join(' | ')})`);
  await ev('window.close()').catch(() => {});
} catch (err) { say(false, String(err?.stack || err).slice(0, 600)); }
await sleep(1500); try { app.kill(); } catch { /* closed */ } await sleep(4000);
const left = spawnSync('sh', ['-c', "ps -eo args | grep -E 'chrome-ear|edge-voice' | grep -v grep | wc -l"], { encoding: 'utf8' }).stdout.trim();
say(left === '0', `nothing of the ear or the voice stays behind (${left})`);
console.log(log().split('\n').filter((l) => /edge voice|chrome ear|hearing|barge|voice \(|session|vad|heard|taken off|wake/.test(l)).slice(-120).map((l) => `     ${l.slice(11, 230)}`).join('\n'));
process.exit(bad ? 1 : 0);
