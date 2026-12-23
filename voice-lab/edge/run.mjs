// The voices Microsoft Edge itself gives every web page (the documented speechSynthesis API): which
// Arabic ones, how soon they start, whether they work out of sight. No key, no Microsoft address touched.
import { createServer } from 'node:http';
import { readFile, mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
const [, , mode = 'window', langs = 'ar-OM', idle = '45', names = '', only = ''] = process.argv;
const here = new URL('./', import.meta.url);
const EXE = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'].find(existsSync);
if (!EXE) { console.log('no Edge here'); process.exit(1); }
const sentences = JSON.parse(await readFile(process.env.SENTENCES ? new URL(process.env.SENTENCES, here) : new URL('../sentences.json', here), 'utf8'));
const rows = []; let finish; const over = new Promise((r) => { finish = r; });
const srv = createServer(async (q, s) => {
  if (q.url === '/plan') { s.end(JSON.stringify({ sentences, plan: { langs: langs.split(','), idleMs: Number(idle) * 1000, names: names ? names.split(',') : [], only: Boolean(only), beep: Boolean(names), warm: only === 'warm' } })); return; }
  if (q.url === '/log') { let b = ''; for await (const c of q) b += c; s.end('ok'); const o = JSON.parse(b); rows.push(o); console.log('ROW ' + JSON.stringify({ mode, ...o })); if (o.k === 'end') finish(); return; }
  s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(await readFile(new URL('page.html', here)));
}).listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const dir = await mkdtemp(join(tmpdir(), 'edge-'));
  const args = [`--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ...(mode === 'headless' ? ['--headless=new', url] : mode === 'offscreen' ? [`--app=${url}`, '--window-size=200,200', '--window-position=-32000,-32000'] : mode === 'nonet' ? [`--app=${url}`, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] : [`--app=${url}`, '--window-size=320,240'])];
  console.log('RUN', mode, EXE, args.join(' '));
  if (process.platform === 'linux') args.unshift('--no-sandbox'); // a throw-away test machine
  const p = spawn(EXE, args, { stdio: ['ignore', 'ignore', process.platform === 'linux' ? 'inherit' : 'ignore'] });
  p.on('exit', (c) => console.log('edge exit', c));
  // a page that never came: opened again, in a clean profile
  if (!process.env.EDGE_AGAIN) setTimeout(() => { if (rows.length) return; console.log('no page in 25 s: once more'); const again = spawn(EXE, [...args.filter((a) => !a.startsWith('--user-data-dir')), `--user-data-dir=${dir}2`], { stdio: 'ignore' }); over.then(() => again.kill()); }, 25000);
  const t = setTimeout(() => { console.log('OUT OF TIME'); finish(); }, 22 * 60000); await over; clearTimeout(t);
  await mkdir(new URL('../out/edge/', here), { recursive: true });
  await writeFile(new URL(`../out/edge/${process.platform}-${mode}.json`, here), JSON.stringify(rows, null, 1));
  p.kill(); srv.close(); process.exit(0);
});
