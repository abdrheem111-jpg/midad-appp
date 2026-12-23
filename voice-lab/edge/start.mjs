// Edge out of sight on Windows: does it open every time, how long until the first word, and do its
// voices work inside a closed frame (as on a shared page)?
import { createServer } from 'node:http';
import { mkdtemp } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EXE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const inner = `<!doctype html><meta charset=utf-8><script>
const t0=performance.now();const say=(o)=>parent.postMessage(o,'*');
(async()=>{let v=null;for(let i=0;i<150&&!v;i++){v=speechSynthesis.getVoices().find(x=>x.lang==='ar-OM'&&/online/i.test(x.name));if(!v)await new Promise(r=>setTimeout(r,60));}
if(!v){say({voices:0});return;}const ready=Math.round(performance.now()-t0);
const one=(t)=>new Promise(r=>{const u=new SpeechSynthesisUtterance(t);u.voice=v;const s=performance.now();const o={};u.onstart=()=>{o.start=Math.round(performance.now()-s)};u.onboundary=()=>{o.word??=Math.round(performance.now()-s)};u.onend=()=>r(o);u.onerror=(e)=>r({...o,error:e.error});window.k=u;speechSynthesis.speak(u);setTimeout(()=>r({...o,error:'timeout'}),15000);});
say({ready,first:await one('أبشر!'),second:await one('هلا والله يا شباب!')});})();
<\/script>`;
let got; let mode;
const srv = createServer(async (q, s) => {
  if (q.url === '/log') { let b = ''; for await (const c of q) b += c; s.end('ok'); got?.(JSON.parse(b)); return; }
  s.setHeader('content-type', 'text/html; charset=utf-8');
  if (q.url === '/inner') { s.end(inner); return; }
  s.end(`<!doctype html><meta charset=utf-8><script>addEventListener('message',(e)=>fetch('/log',{method:'POST',body:JSON.stringify(e.data)}))</script><iframe ${mode === 'closed' ? 'sandbox="allow-scripts"' : ''} src="/inner"></iframe>`);
}).listen(0, '127.0.0.1', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'edge-s-'));
  for (let i = 0; i < 14; i += 1) {
    mode = i % 2 ? 'closed' : 'open'; const t = Date.now();
    const p = spawn(EXE, ['--headless=new', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', `http://127.0.0.1:${srv.address().port}/`], { stdio: 'ignore', windowsHide: true });
    const r = await new Promise((res) => { got = res; setTimeout(() => res({ error: 'nothing in 40 s' }), 40000); });
    console.log('ROW ' + JSON.stringify({ i, mode, total: Date.now() - t, ...r }));
    p.kill(); await new Promise((r2) => setTimeout(r2, 1500));
  }
  process.exit(0);
});
