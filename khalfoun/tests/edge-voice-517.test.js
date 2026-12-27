// 5.17 «صوت أونلاين»: عبدالله through the Edge on his PC (no key), his voice of before the moment the
// internet goes, Audar's cloud giving way to عبدالله, and Khalfoun never taking his own online voice for the teacher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { createEdgeVoice, edgeArgs, findEdge } from '../src/main/voice/edge-voice.js';
import { EDGE_VOICES, edgeRate, edgeVoice } from '../src/core/edge-voices.js';
import { DEFAULT_VOICE, SETTINGS_VOICE_PROVIDERS } from '../src/core/settings-trim.js';
import { withoutOwnWords, missedOverHim } from '../src/core/own-echo.js';
import { READY_MS } from '../src/main/voice/edge-voice.js';
import { BargeIn } from '../src/core/turn-taking.js';
import { createVoiceRouter } from '../src/main/voice/providers.js';
import { EdgeSynth } from '../src/renderer/edge-synth.js';
import { VoiceOut } from '../src/renderer/voice-out.js';
import { OUTBOUND } from '../src/core/approval-record.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, ms = 3000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('waited too long'); await wait(5); } }

/** A stand-in for Edge: opens the page's address, reads the line and answers as voice.js does. */
function fakeEdge({ voices = 2, net = true, onSay } = {}) {
  const edge = { opened: [], said: [], stops: 0, tell: null, close: null };
  edge.spawn = (exe, args) => {
    const child = new EventEmitter(); child.kill = () => { edge.killed = true; edge.close?.(); };
    const url = args.at(-1); edge.opened.push({ exe, args });
    const base = url.slice(0, url.lastIndexOf('/') + 1);
    edge.tell = (m) => fetch(`${base}said`, { method: 'POST', body: JSON.stringify(m) }).catch(() => {});
    (async () => {
      const stop = new AbortController(); edge.close = () => stop.abort();
      const res = await fetch(`${base}line`, { signal: stop.signal });
      await edge.tell({ t: 'ready', ok: voices > 0, voices, net });
      let buf = '';
      for await (const part of res.body) {
        buf += Buffer.from(part).toString('utf8');
        for (let i = buf.indexOf('\n\n'); i >= 0; i = buf.indexOf('\n\n')) {
          const line = buf.slice(0, i); buf = buf.slice(i + 2);
          if (!line.startsWith('data: ')) continue;
          const m = JSON.parse(line.slice(6));
          if (m.t === 'say') { edge.said.push(m); await (onSay || (async (x) => { await edge.tell({ t: 'start', id: x.id }); }))(m, edge); } else if (m.t === 'stop') edge.stops += 1; else if (m.t === 'bye') { stop.abort(); return; }
        }
      }
    })().catch(() => {});
    return child;
  };
  return edge;
}
function makeEdge(edge, o = {}) {
  const events = []; const logs = [];
  const v = createEdgeVoice({ dir: 'x', exe: 'msedge.exe', spawn: edge.spawn, onEvent: (e) => events.push(e), log: (...a) => logs.push(a.join(' ')), readyMs: 1500, startMs: 120, probeMs: 200, ...o });
  return { v, events, logs };
}

test('5.17 Edge: the page is his own, hidden, and only this PC can reach it', async () => {
  const edge = fakeEdge(); const { v } = makeEdge(edge);
  assert.equal(await v.start(), true);
  const { args } = edge.opened[0];
  assert.ok(args.includes('--headless=new') && args.some((a) => a.startsWith('--user-data-dir=')), 'a profile of its own: his own Edge and its tabs are not touched');
  assert.match(args.at(-1), /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{36}\/voice\.html$/);
  const u = new URL(args.at(-1));
  assert.equal((await fetch(`${u.origin}/voice.html`)).status, 404, 'nothing without the secret in the address');
  assert.equal((await fetch(new URL('voice.js', u))).status, 200);
  assert.equal((await fetch(new URL('line', u))).status, 404, 'one line only');
  v.stop();
  assert.ok(edgeArgs({ url: 'http://x', dir: 'd' }).includes('--no-first-run'));
  assert.equal(await findEdge({ platform: 'linux', env: {}, can: async () => { throw new Error('no'); } }), null);
});

test('5.17 Edge: «ready» only after a silent word was really spoken; a piece carries عبدالله and his pace', async () => {
  const edge = fakeEdge(); const { v, events } = makeEdge(edge);
  assert.equal(v.ready, false);
  assert.equal(await v.start(), true);
  assert.equal(edge.said.length, 1);
  assert.deepEqual([edge.said[0].id, edge.said[0].volume], [-1, 0], 'nobody hears the first word');
  assert.deepEqual(events, [{ t: 'ready', ok: true }], 'the silent word is not told to the page');
  assert.equal(v.say(7, 'هلا يا شباب', { voice: 'ar-OM-AbdullahNeural', rate: edgeRate(-5) }), true);
  await until(() => events.some((e) => e.t === 'start'));
  const said = edge.said.at(-1);
  assert.equal(said.voice.lang, 'ar-OM');
  assert.ok(said.voice.names.includes('عبدالله') && said.voice.names.includes('Abdullah'), 'whichever way Edge writes his name');
  assert.equal(said.rate, EDGE_VOICES[0].rate);
  assert.ok(edgeRate(-14) < 1 && edgeRate(-5) === 1 && edgeRate(6) > 1);
  assert.equal(edgeVoice('nobody').id, 'ar-OM-AbdullahNeural');
  await edge.tell({ t: 'word', id: 7, i: 0, n: 3 }); await edge.tell({ t: 'end', id: 7 });
  await until(() => events.some((e) => e.t === 'end'));
  v.stop();
});

test('5.17 Edge: no online voice, a voice that never answers, or no internet: never «ready»', async () => {
  const none = makeEdge(fakeEdge({ voices: 0 }));
  assert.equal(await none.v.start(), false); assert.equal(none.v.ready, false); none.v.stop();
  const mute = fakeEdge({ onSay: async () => {} }); const m = makeEdge(mute);
  assert.equal(await m.v.start(), false, 'the silent word was not spoken'); assert.equal(m.v.ready, false);
  assert.equal(await m.v.start(), false, 'and it rests before it is tried again'); assert.equal(mute.said.length, 1); m.v.stop();
  const cut = fakeEdge({ net: false }); const c = makeEdge(cut);
  assert.equal(await c.v.start(), false); assert.equal(cut.said.length, 0, 'nothing is asked for without internet');
  await cut.tell({ t: 'net', on: true });
  await until(() => c.v.ready); // it comes by itself when the internet is back
  c.v.stop();
  const gone = createEdgeVoice({ dir: 'x', exe: null, spawn: () => { throw new Error('never'); } });
  assert.equal(await gone.start(), false, 'no Edge on the PC'); gone.stop();
});

test('5.17 Edge: the internet goes: off at once; a piece that does not start is given back in time', async () => {
  let silent = false;
  const edge = fakeEdge({ onSay: async (m, e) => { if (!silent) await e.tell({ t: 'start', id: m.id }); } }); const { v, events } = makeEdge(edge);
  await v.start();
  silent = true;
  const t0 = Date.now();
  v.say(1, 'هلا', {});
  await until(() => events.some((e) => e.t === 'error'));
  assert.ok(Date.now() - t0 < 1000);
  assert.deepEqual(events.filter((e) => e.t !== 'start'), [{ t: 'ready', ok: true }, { t: 'error', id: 1, why: 'late' }, { t: 'ready', ok: false }]);
  assert.equal(v.say(2, 'هلا', {}), false); assert.equal(events.at(-1).why, 'not_ready');
  v.stop();
  const two = fakeEdge(); const b = makeEdge(two); await b.v.start();
  await two.tell({ t: 'net', on: false });
  await until(() => !b.v.ready); assert.equal(b.v.online, false);
  await two.tell({ t: 'net', on: true }); await until(() => b.v.ready);
  b.v.sleep(); assert.equal(b.v.ready, false, 'another voice was chosen'); await wait(20);
  assert.equal(await b.v.start(), true, 'and back again'); assert.equal(two.opened.length, 2);
  b.v.stop(); assert.equal(await b.v.start(), false, 'closed with Khalfoun');
});

// ------------------------------------------------------------------ who speaks

const secretsOf = (over = {}) => ({ data: { use: { voice: true } }, ...over });
function router({ provider = 'edge', edge = { ready: true }, offline = true, secrets = {}, fetchFn, clock = { t: 0 } } = {}) {
  const said = [];
  const r = createVoiceRouter({
    secrets: secretsOf(secrets), settings: () => ({ voiceProvider: provider }), now: () => clock.t, log: () => {},
    fetchFn: fetchFn || (async () => { throw new Error('fetch failed'); }), edge, sleep: async () => {},
    local: { ready: offline, speak: async (t) => { said.push(t); return { ok: true, audio: new Uint8Array([7]) }; } },
  });
  return { r, said, clock };
}

test('5.17: عبدالله online first, his voice of before when he cannot, and either can be chosen', async () => {
  assert.equal(DEFAULT_VOICE, 'edge');
  assert.deepEqual([...SETTINGS_VOICE_PROVIDERS], ['edge', 'offline', 'audar']);
  const edge = { ready: true }; const x = router({ edge });
  assert.equal(x.r.provider(), 'edge'); assert.deepEqual([x.r.info().far, x.r.info().sound], [true, true]);
  edge.ready = false;
  assert.equal(x.r.provider(), 'offline');
  const line = await x.r.speak('هلا يا شباب.');
  assert.deepEqual([line.ok, line.provider], [true, 'offline']);
  edge.ready = true;
  assert.equal((await x.r.speak('يلا نبدا.')).provider, 'offline', 'asked for sound itself (a file, a preview): the voice on his PC');
  assert.equal(router({ provider: 'offline' }).r.provider(), 'offline', 'his voice of before, chosen, with the internet there');
  assert.equal(router({ secrets: { data: { use: { voice: false } } } }).r.provider(), 'offline', 'the cloud switch covers it');
  assert.equal(router({ edge: { ready: false }, offline: false }).r.provider(), 'windows');
  assert.equal(await x.r.prerender(['هلا']), 0, 'nothing to make ahead');
});

test('5.17: Audar chosen, its credit runs out: the piece goes to عبدالله, and Audar rests half an hour', async () => {
  const key = `ak_${'t3st'.repeat(8)}`; let asked = 0;
  const x = router({ provider: 'audar', secrets: { audarKey: key }, fetchFn: async () => { asked += 1; return new Response('{"code":402}', { status: 402 }); } });
  assert.equal(x.r.provider(), 'audarcloud'); assert.equal(x.r.info().far, false);
  const one = await x.r.speakTurn('هلا يا شباب.', 1, {});
  assert.deepEqual([one.ok, one.far, one.fellBack, one.why], [false, true, 'audarcloud', 'no_credit']);
  assert.equal(x.said.length, 0, 'no second voice is made for it');
  assert.equal(x.r.provider(), 'edge'); x.clock.t += 29 * 60000; assert.equal(x.r.provider(), 'edge'); assert.equal(asked, 1);
  x.clock.t += 2 * 60000; assert.equal(x.r.provider(), 'audarcloud');
  // no internet at all: his voice on the PC says that same piece
  const y = router({ provider: 'audar', edge: { ready: false }, secrets: { audarKey: key } });
  const two = await y.r.speakTurn('هلا يا شباب.', 1, {});
  assert.deepEqual([two.ok, two.provider, two.fellBack], [true, 'offline', 'audarcloud']);
});

// ------------------------------------------------------------------ the player

class Ctx {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; Ctx.last = this; this.playing = []; }

  async decodeAudioData(b) { return { duration: 0.5, tag: new Uint8Array(b)[0] }; }

  createBufferSource() { const s = { connect() {}, start: () => { this.playing.push(s); }, stop() {} }; return s; }

  endAll() { const l = this.playing; this.playing = []; for (const s of l) s.onended?.(); }
}
function player({ first = true, ready = true, remote } = {}) {
  const asked = []; const hushed = []; const cloud = []; const log = [];
  const vo = new VoiceOut({ synth: null, AudioContext: Ctx, Audio: null });
  vo.enabled = true; vo.farFirst = first;
  vo.remote = async (text, turn, o) => { cloud.push([text, Boolean(o?.far)]); return (remote || (async () => ({ ok: true, audio: new Uint8Array([1]) })))(text, o); };
  vo.far = new EdgeSynth({ say: (id, text) => asked.push({ id, text }), hush: () => hushed.push(1) });
  vo.far.event({ t: 'ready', ok: ready });
  vo.onStart = () => log.push('start'); vo.onEnd = () => log.push('end'); vo.onCloudFail = (e) => log.push(`fail ${e}`);
  const ev = (t, o = {}) => vo.far.event({ t, id: asked.at(-1).id, ...o });
  return { vo, asked, hushed, cloud, log, ev };
}

test('5.17: a reply said by عبدالله: what waits goes as one piece, and he is done when the last word is out', async () => {
  const p = player();
  p.vo.speak('هلا يا شباب.');
  p.vo.queue('اليوم بنتعلم.'); p.vo.queue('يلا نبدا.');
  assert.equal(p.asked.length, 1); assert.equal(p.cloud.length, 0, 'no sound is made for it');
  p.ev('start'); p.ev('word', { i: 0, n: 3 }); assert.equal(p.vo.speaking, true);
  assert.equal(await p.vo.started(), true);
  p.ev('end');
  assert.equal(p.asked.length, 2); assert.match(p.asked[1].text, /بنتعلم[^]*نبدا/);
  p.ev('word', { i: p.asked[1].text.indexOf('نبدا'), n: 4 });
  const t0 = Date.now(); await until(() => !p.vo.speaking); // Edge's own «end» comes nearly a second later: not waited for
  assert.ok(Date.now() - t0 < 1000);
  assert.deepEqual(p.log, ['start', 'end']);
  p.vo.speak('سؤال جديد؟'); const h = p.hushed.length; p.vo.stop(); assert.equal(p.hushed.length, h + 1, 'silence is told to Edge');
  assert.match(p.vo.farWords(Date.now() - 5000), /هلا.*نبدا/);
  assert.equal(p.vo.farWords(Date.now() + 1), '');
});

test('5.17: the internet goes in the middle: his voice of before says the rest, from the word he had got to', async () => {
  const p = player();
  p.vo.speak('نطرح خمسة من الطرفين وبعدين نقسم على اثنين.');
  p.vo.queue('كم يطلع؟');
  p.ev('start'); p.ev('word', { i: 0, n: 4 });
  const at = p.asked[0].text.indexOf('الطرفين'); p.ev('word', { i: at, n: 7 });
  p.vo.far.event({ t: 'ready', ok: false }); p.ev('error', { why: 'synthesis-failed' });
  await until(() => p.cloud.length > 0);
  const rest = p.cloud.map((c) => c[0]).join(' ');
  assert.ok(rest.startsWith('الطرفين') && !rest.includes('خمسة'), rest);
  await until(() => p.cloud.map((c) => c[0]).join(' ').includes('كم يطلع'));
  assert.equal(p.cloud[0][1], false, 'and main is not told that عبدالله can take it');
  p.vo.queue('جاوبوني.'); assert.equal(p.asked.length, 1, 'the reply stays in that voice');
});

test('5.17: Audar chosen: عبدالله only stands by, and takes over from the piece Audar could not say', async () => {
  let n = 0;
  const p = player({ first: false, remote: async () => { n += 1; return n === 1 ? { ok: true, audio: new Uint8Array([1]) } : { ok: false, error: 'no_credit', far: true }; } });
  p.vo.speak('هلا يا شباب.'); p.vo.queue('اليوم عندنا درس جديد.');
  await until(() => p.log.some((l) => l.startsWith('fail')));
  assert.deepEqual(p.cloud.map((c) => c[1]), [true, true]);
  assert.equal(p.asked.length, 0, 'not over the piece that is still sounding');
  Ctx.last.endAll();
  assert.equal(p.asked.length, 1); assert.match(p.asked[0].text, /درس جديد/);
  p.ev('word', { i: 0, n: 3 }); p.ev('end');
  await until(() => !p.vo.speaking);
  // while Audar rests main says so at once: nothing is made, nothing failed
  const q = player({ first: false, remote: async () => ({ ok: false, error: 'use_far', far: true }) });
  q.vo.speak('هلا.'); await until(() => q.asked.length === 1); assert.ok(!q.log.some((l) => l.startsWith('fail')));
});

// ------------------------------------------------------------------ he does not take himself for the teacher

test('5.17: his own words are taken off what the microphone heard; the teacher\'s stay', () => {
  const said = 'نطرح خمسة من الطرفين عشان نعزل المجهول، وبعدين نقسم الطرفين على اثنين. كم يطلع الجواب؟';
  assert.equal(withoutOwnWords('وبعدين نقسم الطرفين على اثنين كم يطلع الجواب', said), '');
  assert.equal(withoutOwnWords('وبعدين نجسم الطرفين على اثنين كم يطلع الجواب خلاص يا خلفون', said), 'خلاص يا خلفون', 'a word that came back broken is still his');
  assert.equal(withoutOwnWords('بعدين نقسم الطرفين على ثنين افتح لي صفحة عشرين', said), 'افتح لي صفحة عشرين');
  for (const t of ['افتح الحاسبة', 'يا خلفون كم الناتج', 'الجواب سبعة', 'خمسة', 'عيد الخطوة الأخيرة']) assert.equal(withoutOwnWords(t, said), t, t);
  assert.equal(withoutOwnWords('هلا', ''), 'هلا');
});

test('5.17: a voice the echo canceller does not know: its loud moments do not stop him, the teacher close to the mic does', () => {
  // his voice from the speakers: soft words, then loud ones (measured on عبدالله: ×4 between them)
  const his = (n, seed = 0) => Array.from({ length: n }, (_, i) => ((i + seed) % 40 < 25 ? 0.01 : 0.04) * (0.7 + 0.3 * Math.sin(i * 1.7)));
  const b = new BargeIn();
  for (let reply = 0; reply < 6; reply += 1) { b.begin(); for (const mic of his(150, reply * 7)) assert.equal(b.frame({ mic, prob: 0.95, out: null, floor: 0.002 }), false); }
  b.begin();
  for (const mic of his(40)) b.frame({ mic, prob: 0.95, out: null, floor: 0.002 });
  let heard = -1; for (let i = 0; i < 40 && heard < 0; i += 1) if (b.frame({ mic: 0.16, prob: 0.95, out: null, floor: 0.002 })) heard = i;
  assert.ok(heard >= 0 && heard <= 12, `heard after ${heard} frames`);
});

test('5.17: his voice without the internet works inside the real app: the engine is told that this is Electron', () => {
  // (found by tools/edge-voice-check.mjs in the real app on Windows; plain Node never shows it)
  assert.match(read('src/main/voice/local-voice-worker.cjs'), /enableExternalBuffer: false/);
});

test('5.17: the settings: three voices, Audar only with his key; the record says what goes to Microsoft', () => {
  const html = read('src/renderer/index.html'); const overlay = read('src/renderer/overlay.js'); const main = read('src/main/main.js');
  const sel = /<select id="voice-provider">(.*?)<\/select>/s.exec(html)[1];
  assert.deepEqual([...sel.matchAll(/value="([^"]+)"/g)].map((m) => m[1]), ['edge', 'offline', 'audar']);
  assert.match(sel, /<option value="audar" hidden disabled>/);
  assert.match(overlay, /audar\.hidden = audar\.disabled = !cloudInfo\?\.audar && p !== 'audar'/);
  assert.doesNotMatch(overlay, /voiceSettings\.voiceProvider = 'audar'/, 'a new key does not change his voice by itself');
  assert.match(main, /function useAudarKey\(\) \{ audarCredit = null; voice\?\.wake\(\); \}/);
  assert.ok(OUTBOUND.some((o) => o.host.includes('Edge') && o.who.includes('Microsoft')));
  // the page Edge opens is ours and small, and it asks for nothing but the voices every web page may use
  const page = read('src/edge/voice.js');
  assert.match(page, /speechSynthesis/); assert.doesNotMatch(page, /https?:\/\/(?!127)/);
});

test('5.18: he spoke over him and only Khalfoun\u2019s own word came live: the sound is read once more', () => {
  const left = withoutOwnWords('وبعدين', 'نطرح ثلاثة من الطرفين وبعدين');
  assert.equal(left, '');
  assert.equal(missedOverHim({ barged: true, left, voicedMs: 2144 }), true);
  assert.equal(missedOverHim({ barged: true, left, voicedMs: 600 }), false); // only the end of his own echo
  assert.equal(missedOverHim({ barged: false, left, voicedMs: 2144 }), false); // nobody interrupted: it was only him
  assert.equal(missedOverHim({ barged: true, left: 'شغل المؤقت', voicedMs: 2144 }), false);
});

test('review EARS-16: an order over his voice that came live as «يا خلفون شغل» is read once more, not asked about', () => { // (three times on 27 December, each a whole order of 2.2 s)
  for (const left of ['يا خلفون شغل', 'شغل', 'خلفون افتح']) assert.equal(missedOverHim({ barged: true, left, voicedMs: 2176 }), true, left);
  for (const left of ['خلاص', 'يا خلفون وقف', 'يا خلفون شغل المؤقت', 'سكر الوورد']) assert.equal(missedOverHim({ barged: true, left, voicedMs: 2176 }), false, left);
  assert.equal(missedOverHim({ barged: true, left: 'يا خلفون كمل', voicedMs: 900 }), false); // short sound, short words: all of it came
  assert.equal(missedOverHim({ barged: false, left: 'يا خلفون شغل', voicedMs: 2176 }), false);
});

test('review VOICE-14: a cold Edge on a slow PC is given half a minute before it is closed and started again', () => {
  // (seen twice: closed at 15 s, twice over, so عبدالله came only after 61 s; the third start took 7 s)
  assert.ok(READY_MS >= 30000, `${READY_MS}`);
});
