// Khalfoun 5.16 «أذن كروم»: this small page runs in the teacher's own Chrome, out of sight, and uses
// the speech recognition Chrome gives every web page (Web Speech API, start(track)). Khalfoun
// sends it the sound of a sentence while it is being said; the words come back live. No key, no
// account. It holds nothing: when Khalfoun goes, it closes itself.

import { Hearing } from './hearing.js';

const secret = location.pathname.split('/')[1];
const line = new WebSocket(`ws://${location.host}/${secret}/line`);
line.binaryType = 'arraybuffer';
const tell = (o) => { if (line.readyState === WebSocket.OPEN) line.send(JSON.stringify(o)); };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let feed = null;
let track = null;
let now = null; // the sentence being heard
let ctx = null;
let quiet = null;
/** Between sentences the page sleeps (no work for the processor); a sentence wakes it at once. */
const rest = () => { clearTimeout(quiet); quiet = setTimeout(() => { if (!now) ctx?.suspend(); }, 20000); };

async function open() {
  if (!SR) { tell({ t: 'ready', ok: false, why: 'no_speech_recognition' }); return; }
  ctx = new AudioContext({ sampleRate: 16000 });
  await ctx.audioWorklet.addModule('feed-worklet.js');
  feed = new AudioWorkletNode(ctx, 'khalfoun-feed', { numberOfInputs: 0, outputChannelCount: [1] });
  const out = ctx.createMediaStreamDestination();
  feed.connect(out);
  [track] = out.stream.getAudioTracks();
  feed.port.onmessage = (e) => { if (e.data === 'empty') now?.drained(); };
  await ctx.resume();
  tell({ t: 'ready', ok: ctx.state === 'running' && Boolean(track), why: ctx.state });
  rest();
}

line.onopen = () => { open().catch((e) => tell({ t: 'ready', ok: false, why: String(e?.message || e).slice(0, 160) })); };
line.onclose = () => { now?.cancel(); setTimeout(() => window.close(), 200); };
line.onmessage = (e) => {
  if (typeof e.data !== 'string') { if (now && feed) feed.port.postMessage(new Float32Array(e.data)); return; }
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.t === 'start') {
    now?.cancel();
    clearTimeout(quiet);
    ctx.resume();
    feed.port.postMessage('hold');
    const h = new Hearing({
      make: () => new SR(), track, lang: m.lang || 'ar-OM', lastMs: Number(m.last) || 0,
      go: () => { if (now === h) feed.port.postMessage('go'); },
      wait: () => { if (now === h) feed.port.postMessage('wait'); },
      drain: () => { if (now === h) feed.port.postMessage('drain'); },
      tell: (o) => tell({ ...o, id: m.id }),
      done: () => { if (now === h) { now = null; rest(); } },
    });
    now = h;
    h.start();
  } else if (m.t === 'end') now?.end();
  else if (m.t === 'cancel') now?.cancel();
};
