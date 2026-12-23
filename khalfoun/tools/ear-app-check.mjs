// 5.16: the whole way, in the real app on Windows (CI): a recorded voice goes in as the microphone, through
// Khalfoun's own listener and the real Chrome, and he must wake to his name, take the orders in order, and
// leave alone what was said before his name.   node tools/ear-app-check.mjs <folder of NNN.wav>
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { encodeWav } from '../src/renderer/wav.js';
import { wavSamples } from '../src/main/ears/index.js';

if (process.platform !== 'win32') { console.log('Windows only; skipped.'); process.exit(0); }
const root = fileURLToPath(new URL('..', import.meta.url));
const electron = createRequire(import.meta.url)('electron');
const folder = resolve(process.argv[2]);
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
let bad = 0; const say = (ok, t) => { if (!ok) bad += 1; console.log(`${ok ? 'ok' : 'not ok'} - ${t}`); };

// what the class hears: two sentences to the pupils, then his name with a question, then two orders
const PLAN = [['quiet', 20], [36, 2.5], [37, 3], [64, 7], [68, 8], [6, 6]];
const pieces = [];
for (const [n, gap] of PLAN) {
  if (n !== 'quiet') pieces.push(wavSamples(new Uint8Array(readFileSync(join(folder, `${String(n).padStart(3, '0')}.wav`)))));
  pieces.push(new Float32Array(Math.round(gap * 16000)));
}
const all = new Float32Array(pieces.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of pieces) { all.set(p, at); at += p.length; }
const tmp = mkdtempSync(join(tmpdir(), 'khalfoun-earapp-')); const mic = join(tmp, 'mic.wav'); writeFileSync(mic, encodeWav(all, 16000));
const data = join(tmp, 'app'); mkdirSync(data);
writeFileSync(join(data, 'settings.json'), JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
writeFileSync(join(data, 'memory.json'), JSON.stringify({ name: 'تجربة', humor: 1, onboarded: true, level: 3, interactions: 5, alwaysListen: true, sounds: false }));
const env = { ...process.env, KHALFOUN_SOFTGL: '1', KHALFOUN_USER_DATA: data }; delete env.NODE_OPTIONS;
const app = spawn(electron, ['--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${mic}%noloop`, root], { env, stdio: 'ignore' });
await sleep(at / 16 + 22000);
const log = read(join(data, 'khalfoun-log.txt'));
app.kill(); try { execFileSync('taskkill', ['/IM', 'CalculatorApp.exe', '/F'], { stdio: 'ignore' }); } catch { /* none */ }
await sleep(3000);
const lines = log.split('\n').filter((l) => /hearing|chrome ear|voice|vad|session|action|ears|mic|wake|heard/.test(l));
console.log(lines.map((l) => `     ${l.slice(0, 260)}`).join('\n'));
const where = (re) => lines.findIndex((l) => re.test(l));
say(where(/hearing with chrome/) >= 0, 'he hears with Chrome, and says so in his log');
say(where(/voice session started/) > where(/chrome ear ready/) && where(/voice session started/) >= 0, 'his name wakes him');
const hour = where(/voice \(live, chrome.*الساع/); const calc = where(/voice \(live, chrome.*الحاسب/); const timer = where(/voice \(live, chrome.*المؤقت/);
say(hour >= 0 && calc > hour && timer > calc, 'the three sentences came live, in the order they were said');
say(where(/action open_app .*calculator.*ok/) >= 0, 'the order after his name is done: the calculator opened');
say(where(/heard .*(?:timer|مؤقت).*(?:timer|start_timer)/) >= 0 || where(/action .*timer/) >= 0 || !lines.some((l) => /action open_installed .*المؤقت/.test(l)), 'the timer is not taken for a program');
say(!lines.slice(0, Math.max(0, where(/voice session started/))).some((l) => /Z action /.test(l)), 'nothing was done for what was said to the class');
let left = '?'; try { left = execFileSync('powershell', ['-NoProfile', '-Command', "@(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -like '*chrome-ear*' }).Count"], { encoding: 'utf8' }).trim(); } catch { /* unknown */ }
say(left === '0', `no Chrome of his stays behind (${left})`);
process.exit(bad ? 1 : 0);
