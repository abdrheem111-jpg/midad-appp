// Run by Electron (tools/eye-app-check.mjs starts it): how long a sentence about the screen («حل هذي») waits for
// its picture after his last word, with the real screen, the real hands and Windows' own OCR:
//   as 5.10 did: the picture starts when he stops talking; as 5.15 does: when he begins to, and it is compared then.
import { app, BrowserWindow, screen, desktopCapturer, nativeImage } from 'electron';
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { OfficeHost } from '../src/main/office/office-host.js';
import { createEyes } from '../src/main/brain/eyes.js';
import { createHider } from '../src/main/capture-hide.js';
import { createLiveEye } from '../src/main/live-eye.js';
import { parseFront } from '../src/main/actions/pilot.js';

const say = (t) => appendFileSync(process.env.EYE_OUT, `${t}\n`);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  try {
    const dir = join(tmpdir(), `khalfoun-eyepic-${Date.now()}`); mkdirSync(dir, { recursive: true });
    const { bounds } = screen.getPrimaryDisplay();
    // the lesson is a page in Edge, another program than this one, as in his class
    const file = join(dir, 'lesson.html');
    writeFileSync(file, `<!doctype html><meta charset="utf-8"><title>lesson</title><body style="font:24px Arial;margin:20px">${Array.from({ length: Math.floor((bounds.height - 230) / 32) }, (_, i) => `<p style="margin:4px">Question ${i + 1}: solve 2x + ${i + 3} = ${i * 3 + 11} and explain each step</p>`).join('')}<script>if(location.hash==='#turn')setTimeout(()=>{document.body.innerHTML=document.body.innerHTML.replace(/Question/g,'Triangle').replace(/solve/g,'measure the side of')},9000)</script>`);
    const show = async (hash = '') => { spawn('cmd', ['/c', 'start', '', '/max', 'msedge', '--no-first-run', '--new-window', '--start-maximized', pathToFileURL(file).href + hash], { stdio: 'ignore' }); await sleep(5000); };
    await show();
    // Khalfoun's own window: clear, on top, hidden for the moment of the picture
    const own = new BrowserWindow({ x: 0, y: 0, width: bounds.width, height: bounds.height, transparent: true, frame: false, alwaysOnTop: true, focusable: false, show: false });
    await own.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent('<style>@keyframes k{to{transform:translateY(-14px)}}div{position:fixed;right:40px;bottom:60px;width:160px;height:240px;background:#963;border-radius:50px;animation:k .5s infinite alternate}</style><div></div>')}`);
    own.setIgnoreMouseEvents(true, { forward: true }); // (as the app does: the page under him goes on drawing)
    own.showInactive(); await sleep(1500);
    const hands = new OfficeHost({ tempDir: dir, scriptPath: join(ROOT, 'src', 'main', 'brain', 'hands.ps1'), copyName: 'khalfoun-eyepic-hands.ps1', sta: false, timeoutMs: 60000 });
    await hands.call('front', {}, 60000);
    const info = await hands.call('ocr_init', {}, 30000);
    let eyeOn = false; let blinks = 0;
    const eye = createLiveEye({ host: () => hands, wanted: () => eyeOn, ownPids: () => [process.pid] });
    const hide = createHider({ win: () => own, mode: () => 'opacity' });
    const lines = [];
    const eyes = createEyes({ electron: { screen, desktopCapturer, nativeImage }, hands: { call: (o, a, t) => hands.call(o, a, t) }, hideWhile: (fn) => { blinks += 1; return hide(fn); }, activeWindow: async () => ({ title: 'lesson', process: 'msedge' }), platform: 'win32',
      stamp: async () => (eyeOn ? parseFront((await hands.call('front', {}, 1500)).data).stamp || '' : ''), log: (...a) => lines.push(a.join(' ')) });
    if (info.ok) eyes.setOcrInfo?.(info.data);
    const body = [{ x: bounds.width - 215, y: bounds.height - 330, w: 190, h: 300 }];
    // he talks for 2.6 s; his words come 450 ms after the last one (an assumption, as in pilot-check)
    const sentence = async (talk) => {
      blinks = 0; const t0 = Date.now(); if (eyeOn) { eye.soon().catch(() => {}); eyes.ahead('start').catch(() => {}); }
      await sleep(talk); const end = Date.now(); eyes.ahead('end', { own: body }).catch(() => {});
      await sleep(450); const r = await eyes.look({ said: true }); if (!r.ok) throw new Error(JSON.stringify(r));
      if (!/Question/.test(r.layout || '')) throw new Error(`the picture's text: ${String(r.layout).slice(0, 200)}`);
      return { wait: Date.now() - end, blinks, all: Date.now() - t0 };
    };
    await sentence(1200); await sleep(1500); // (the first reading of all is slower)
    say(`     screen ${bounds.width}×${bounds.height}; in front: ${String((await hands.call('front', {})).data).split('\n')[1]}`);
    for (const talk of [1500, 2600]) {
      const got = {};
      for (const on of [false, true]) {
        eyeOn = on; await eye.apply(); await sleep(1500); got[on] = [];
        for (let i = 0; i < 5; i += 1) { got[on].push(await sentence(talk)); await sleep(6200 - talk); }
      }
      const w = (l) => l.map((x) => x.wait).join(', ');
      say(`ok - «حل هذي», ${talk / 1000} s of talking: from his last word to the picture being ready: ${median(got.false.map((x) => x.wait))} → ${median(got.true.map((x) => x.wait))} ms (${w(got.false)} → ${w(got.true)}); times he is hidden for it: ${got.false.map((x) => x.blinks).join('')} → ${got.true.map((x) => x.blinks).join('')}`);
      const all = lines.splice(0); const l = all.filter((x) => /ready since/.test(x)); const why = all.filter((x) => /changed since|a new picture/.test(x)); say(`     used what was ready: ${l.length} (${l.filter((x) => /began/.test(x)).length} since he began)${why.length ? `; ${why.slice(0, 3).join(' | ')}` : ''}`);
    }
    // the page changes by itself while he talks (nobody clicks): the picture must show what is there at the end
    eyeOn = true; await eye.apply(); const opened = Date.now(); await show('#turn'); await sleep(Math.max(0, 8300 - (Date.now() - opened)));
    eyes.ahead('start').catch(() => {}); await sleep(3600);
    eyes.ahead('end', { own: body }).catch(() => {}); await sleep(450); const r = await eyes.look({ said: true });
    const right = /Triangle/i.test(r.layout || '') && !/Question/.test(r.layout || '');
    say(`${right ? 'ok' : 'not ok'} - the page changed by itself while he talked: the picture that goes is of the new page${right ? '' : `\n     ${String(r.layout).slice(0, 300)}`}`);
    hands.stop();
  } catch (e) { say(`not ok - the picture check stopped: ${e.stack || e}`); }
  say('END'); app.exit(0);
});
