// 5.16: the real Chrome ear, as Khalfoun runs it, on a real computer: recorded sentences go in at the
// speed of speech, in the listener's own pieces, and the words, their delay and their order are printed.
//   node tools/ear-check.mjs <folder of NNN.wav> [say|order|sleep|close] [count] [from]
import { readdir, readFile, mkdtemp } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createChromeEar } from '../src/main/ears/chrome-ear.js';
import { createEars, wavSamples } from '../src/main/ears/index.js';
import { encodeWav } from '../src/renderer/wav.js';

const [, me, folder, what = 'say', count = '999', from = '0'] = process.argv;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const dir = process.env.EAR_DIR || await mkdtemp(join(tmpdir(), 'khalfoun-ear-'));
const t0 = Date.now();
const chrome = createChromeEar({ dir, Server: WebSocketServer, log: (...a) => console.log('LOG', a.join(' ')) });
const ears = createEars({ chrome, log: (...a) => console.log('LOG', a.join(' ')) });
if (!(await ears.look())) { console.log('RESULT no Chrome here'); process.exit(2); }
if (!(await chrome.start())) { console.log('RESULT Chrome did not get ready'); process.exit(1); }
console.log(`RESULT ready in ${Date.now() - t0} ms`);
if (what === 'child') { console.log('CHILD up'); setTimeout(() => process.exit(0), 1500); await wait(5000); }

const PIECE = 1360; // 85 ms
async function say(samples) {
  let first = 0; let last = ''; const start = Date.now();
  const s = ears.stream({ onPartial: (t) => { if (!first) first = Date.now() - start; last = t; }, wav: (x) => encodeWav(x, 16000) });
  if (!s) return { ok: false, error: 'no_stream' };
  for (let i = 0; i < samples.length; i += PIECE) { s.push(samples.subarray(i, i + PIECE)); await wait(Math.max(0, start + (i + PIECE) / 16 - Date.now())); }
  const stop = Date.now(); const r = await s.end();
  return { ...r, first, lag: Date.now() - stop, partial: last };
}
const files = (await readdir(folder)).filter((f) => f.endsWith('.wav')).sort().slice(Number(from), Number(from) + Number(count));
const gain = Number(process.env.EAR_GAIN) || 1; // a quiet microphone: 0.04 is 28 dB down
const load = async (f) => wavSamples(new Uint8Array(await readFile(join(folder, f)))).map((v) => Math.round(v * gain * 32767) / 32767);

if (what === 'say') {
  for (const f of files) {
    const r = await say(await load(f));
    console.log('HYP ' + JSON.stringify({ e: 'khalfoun-chrome-ear', k: `${folder.split(/[\\/]/).pop()}${gain === 1 ? '' : `×${gain}`}`, n: Number(f.slice(0, 3)), t: r.text || '', err: r.ok ? '' : r.error, first: r.first, lag: r.lag }));
    await wait(250);
  }
} else if (what === 'order') { // the next sentence begins the moment the last one ends
  const all = []; const sounds = await Promise.all(files.map(load));
  for (const [i, x] of sounds.entries()) {
    const s = ears.stream({ wav: (y) => encodeWav(y, 16000) }); const start = Date.now();
    for (let j = 0; j < x.length; j += PIECE) { s?.push(x.subarray(j, j + PIECE)); await wait(Math.max(0, start + (j + PIECE) / 16 - Date.now())); }
    all.push(s ? s.end().then((r) => ({ n: Number(files[i].slice(0, 3)), t: r.text || '', err: r.ok ? '' : r.error })) : { n: i, t: '', err: 'no_stream' });
  }
  for (const r of await Promise.all(all)) console.log('HYP ' + JSON.stringify({ e: 'back-to-back', k: 'cmd', ...r }));
} else if (what === 'sleep') { // nothing said for longer than the page stays awake, then a sentence
  for (const f of files) { await wait(26000); const r = await say(await load(f)); console.log('HYP ' + JSON.stringify({ e: 'after-26s-quiet', k: 'cmd', n: Number(f.slice(0, 3)), t: r.text || '', err: r.ok ? '' : r.error, first: r.first, lag: r.lag })); }
  const r = await ears.batch(new Uint8Array(await readFile(join(folder, files[0])))); console.log('BATCH', JSON.stringify(r));
} else if (what === 'close') { // Khalfoun is killed: his Chrome must not stay behind
  chrome.stop(); await wait(2500);
  const d2 = await mkdtemp(join(tmpdir(), 'khalfoun-ear2-'));
  const p = spawn(process.execPath, [me ?? fileURLToPath(import.meta.url), folder, 'child'], { env: { ...process.env, EAR_DIR: d2 }, stdio: 'inherit' });
  await new Promise((r) => { p.on('exit', r); });
  const left = (d) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', `@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${d.split(/[\\/]/).pop()}*' }).Count`], { encoding: 'utf8' }).trim(); } catch (e) { return String(e.message).slice(0, 200); } };
  await wait(4000);
  console.log(`RESULT Chromes left after stop: ${left(dir)}, after Khalfoun died: ${left(d2)}`);
}
chrome.stop();
setTimeout(() => process.exit(0), 1800);
