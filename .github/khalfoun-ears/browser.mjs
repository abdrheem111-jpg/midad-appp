// The browser's own speech service (Web Speech API) on Windows, fed with recorded clips through a
// sound track: does it hear Omani, how well, how soon. No key, nothing signed in.
import { createServer } from 'node:http';
import { readFile, readdir, mkdtemp } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
const [, , which, lang, kind, count, mode] = process.argv;
const EXE = { edge: ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'], chrome: ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'] }[which].find(existsSync);
const files = (await readdir(`clips/${kind}`)).filter((f) => f.endsWith('.wav')).sort().slice(0, Number(count));
const PAGE = `<!doctype html><meta charset=utf8><title>ear</title><script>
const say = (o) => fetch('/log', { method: 'POST', body: JSON.stringify(o) });
const files = ${JSON.stringify(files)};
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
async function one(f) {
  const ctx = new AudioContext(); await ctx.resume();
  const buf = await ctx.decodeAudioData(await (await fetch('/clip/' + f)).arrayBuffer());
  const dest = ctx.createMediaStreamDestination(); const src = ctx.createBufferSource(); src.buffer = buf; src.connect(dest);
  const rec = new SR(); rec.lang = '${lang}'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
  let fin = []; let last = ''; let err = ''; let t0 = 0; let tEnd = 0; let tFirst = 0; let tFinal = 0; let playEnd = 0;
  const done = new Promise((r) => { rec.onend = r; setTimeout(r, (buf.duration + 9) * 1000); });
  rec.onerror = (e) => { err += e.error + ' ' + (e.message || '') + ';'; };
  rec.onresult = (e) => { if (!tFirst) tFirst = performance.now(); fin = []; last = ''; for (const r of e.results) { if (r.isFinal) { fin.push(r[0].transcript); tFinal = performance.now(); } else last += r[0].transcript; } };
  rec.onaudiostart = () => { };
  try { rec.start(dest.stream.getAudioTracks()[0]); } catch (e) { err += 'start: ' + e.message; }
  await new Promise((r) => setTimeout(r, 400));
  t0 = performance.now(); src.start(); src.onended = () => { playEnd = performance.now(); setTimeout(() => { try { rec.stop(); } catch {} }, 700); };
  await done; try { rec.abort(); } catch {} await ctx.close();
  return { n: Number(f.slice(0, 3)), t: (fin.join(' ') + ' ' + (fin.length ? '' : last)).replace(/\\s+/g, ' ').trim(), err, first: Math.round(tFirst - t0), lag: tFinal ? Math.round(tFinal - playEnd) : null };
}
(async () => {
  await say({ info: navigator.userAgent, has: Boolean(SR), startLen: SR && SR.prototype.start.length });
  for (const f of files) { const r = await one(f).catch((e) => ({ n: f, t: '', err: String(e) })); await say(r); }
  await say({ end: true });
})();
</script>`;
let fails = 0; let finish; const over = new Promise((r) => { finish = r; });
const srv = createServer(async (q, s) => {
  if (q.url.startsWith('/clip/')) { s.end(await readFile(`clips/${kind}/${q.url.slice(6).replace(/[^0-9a-z.]/g, '')}`)); return; }
  if (q.url === '/log') { let b = ''; for await (const c of q) b += c; s.end('ok'); const o = JSON.parse(b); if (o.end) { finish(); return; } if (o.info) { console.log('INFO', JSON.stringify(o)); return; } if (!o.t) fails += 1; console.log('HYP ' + JSON.stringify({ e: `${which}-${lang}${mode || ''}`, k: kind, ...o })); if (fails >= 10 && o.n < 12) finish(); return; }
  s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(PAGE);
}).listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const dir = await mkdtemp(join(tmpdir(), 'ear-'));
  const args = [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--disable-features=msEdgeFirstRunExperience', ...(mode === 'headless' ? ['--headless=new', url] : [`--app=${url}`, '--window-size=320,200']), ...(mode === 'fakeui' ? ['--use-fake-ui-for-media-stream'] : [])];
  console.log('RUN', EXE, args.join(' '));
  const p = spawn(EXE, args, { stdio: 'ignore' });
  const t = setTimeout(finish, 25 * 60000); await over; clearTimeout(t); p.kill(); srv.close(); process.exit(0);
});
