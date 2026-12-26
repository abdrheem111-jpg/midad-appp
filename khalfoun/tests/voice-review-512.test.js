// The review of 5.12, the voice: عبدالله when the internet goes, an interruption while Claude still
// writes, one word taken for an oath, a phrase said twice… Each test is one thing the class would hear.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEdgeVoice } from '../src/main/voice/edge-voice.js';
import { createVoiceRouter } from '../src/main/voice/providers.js';
import { VoiceCache } from '../src/main/voice/cache.js';
import { EdgeSynth } from '../src/renderer/edge-synth.js';
import { VoiceOut, speakableText } from '../src/renderer/voice-out.js';
import { omaniVoice } from '../src/core/style-guard.js';
import { MindClient } from '../src/renderer/mind-ui.js';
import { createBodyLanguage } from '../src/renderer/body-language.js';
import { createClaudeMind } from '../src/main/brain/index.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, ms = 4000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`waited too long: ${f}`); await wait(5); } }

/** A stand-in for the Edge page: a start, an event for each word, an end after a silent tail. */
function fakeEdge({ wordMs = 25, tailMs = 200, stall = () => false } = {}) {
  const edge = { heard: [], tell: null, close: null, cur: null };
  edge.spawn = (exe, args) => {
    const child = new EventEmitter(); child.kill = () => edge.close?.();
    const url = args.at(-1); const base = url.slice(0, url.lastIndexOf('/') + 1);
    let order = Promise.resolve();
    edge.tell = (m) => { order = order.then(() => fetch(`${base}said`, { method: 'POST', body: JSON.stringify(m) })).catch(() => {}); return order; };
    const speak = async (m) => {
      const mine = {}; edge.cur = mine; const on = () => edge.cur === mine;
      edge.tell({ t: 'start', id: m.id });
      for (const w of m.text.matchAll(/\S+/g)) {
        if (!on()) return;
        edge.tell({ t: 'word', id: m.id, i: w.index, n: w[0].length }); if (m.id !== -1) edge.heard.push(w[0]);
        if (stall(m, w)) return;
        await wait(wordMs);
      }
      await wait(tailMs); if (on()) { edge.cur = null; edge.tell({ t: 'end', id: m.id }); }
    };
    (async () => {
      const stop = new AbortController(); edge.close = () => stop.abort();
      const res = await fetch(`${base}line`, { signal: stop.signal }); await edge.tell({ t: 'ready', ok: true, voices: 2, net: true });
      let buf = '';
      for await (const part of res.body) {
        buf += Buffer.from(part).toString('utf8');
        for (let i = buf.indexOf('\n\n'); i >= 0; i = buf.indexOf('\n\n')) {
          const line = buf.slice(0, i); buf = buf.slice(i + 2);
          if (!line.startsWith('data: ')) continue;
          const m = JSON.parse(line.slice(6));
          if (m.t === 'say') speak(m); else if (m.t === 'stop') edge.cur = null; else if (m.t === 'bye') { stop.abort(); return; }
        }
      }
    })().catch(() => {});
    return child;
  };
  return edge;
}

/** A small AudioContext on the real clock; what sounds is told by its own bytes. */
function audioOf(log, durOf = () => 0.05) {
  const t0 = performance.now();
  return class { constructor() { this.destination = {}; this.state = 'running'; }

    get currentTime() { return (performance.now() - t0) / 1000; }

    async decodeAudioData(b) { const n = new Uint8Array(b); return { duration: durOf(n), tag: new TextDecoder().decode(n) }; }

    createBufferSource() {
      const c = this;
      const s = { connect() {}, onended: null, start(at) { s.a = setTimeout(() => log(s.buffer.tag), Math.max(0, (at - c.currentTime) * 1000)); s.b = setTimeout(() => s.onended?.(), Math.max(0, (at - c.currentTime + s.buffer.duration) * 1000)); }, stop() { clearTimeout(s.a); clearTimeout(s.b); } };
      return s;
    }
  };
}

/** The app's own road with عبدالله online: page → main → Edge, and the voice on the PC behind it. */
async function road(o = {}, more = {}) {
  const edge = fakeEdge(o); const pc = []; const count = { main: 0, edge: 0 }; const log = [];
  let vo;
  const ev = createEdgeVoice({ dir: 'x', exe: 'msedge.exe', spawn: edge.spawn, voice: () => 'ar-OM-AbdullahNeural', onEvent: (e) => setTimeout(() => vo.far.event(e), 1), ...more });
  const router = createVoiceRouter({
    secrets: { data: { use: { voice: true } } }, settings: () => ({ voiceProvider: 'edge' }), edge: ev, log: () => {},
    local: { ready: true, speak: async (t) => { await wait(20); return { ok: true, audio: new TextEncoder().encode(t) }; } },
  });
  vo = new VoiceOut({ synth: null, Audio: null, AudioContext: audioOf((t) => pc.push(t)) });
  vo.far = new EdgeSynth({ say: (id, text) => { count.edge += 1; ev.say(id, text, {}); }, hush: () => ev.hush() });
  vo.remote = async (text, turn, opts) => { // main.js «voice:speak»
    count.main += 1; await wait(1);
    if (router.provider() === 'edge' && opts?.far === true) return { ok: false, error: 'use_far', far: true };
    return router.speakTurn(text, turn, {});
  };
  vo.onCloudFail = (e) => log.push(e);
  vo.maxChunk = 240; vo.setEnabled(true);
  await ev.start(); await until(() => vo.farReady);
  return { vo, ev, edge, pc, count, log, close: () => { vo.stop(); ev.stop(); } };
}
const LONG = 'هذا شرح طويل عن الكسور والأعداد العشرية وكيف نجمعها مع بعض بسهولة';

// ------------------------------------------------------------------ the internet goes while he talks

test('review VOICE-1: the internet goes in the middle of a sentence and the teacher interrupts: the next answer is said, by his voice on the PC', async () => {
  const r = await road();
  try {
    r.vo.speak(LONG); await until(() => r.edge.heard.length >= 2);
    await r.edge.tell({ t: 'net', on: false }); await until(() => !r.ev.online);
    r.vo.stop(); await wait(30);
    r.count.main = 0; r.count.edge = 0;
    r.vo.speak('الجواب خمسة وعشرين.');
    await until(() => r.pc.length > 0, 1500);
    assert.match(r.pc.join(' '), /الجواب خمسة وعشرين/);
    assert.ok(r.count.main <= 2 && r.count.edge <= 1, `no going round between the two: main ${r.count.main}, Edge ${r.count.edge}`);
    assert.equal(r.ev.ready, false, 'nothing new is given to it without internet');
    await r.edge.tell({ t: 'net', on: true }); await until(() => r.ev.ready && r.vo.farReady); // and عبدالله comes back by himself
  } finally { r.close(); }
});

test('review VOICE-1: the internet goes, he ends his sentence, and the next line comes at once (a living explanation)', async () => {
  const r = await road({ tailMs: 900 });
  try {
    r.vo.speak('نجمع البسط مع البسط'); await until(() => r.edge.heard.length >= 2);
    await r.edge.tell({ t: 'net', on: false });
    await until(() => !r.vo.speaking, 6000); // his last word is out; Edge's own «end» is still to come
    assert.equal(r.edge.heard.join(' '), 'نجمع البسط مع البسط', 'the sentence itself ends well');
    r.vo.speak('والمقام يبقى مثل ما هو.');
    await until(() => r.pc.length > 0, 1500);
    assert.ok(r.count.main <= 2, `asked main ${r.count.main} times`);
  } finally { r.close(); }
});

test('review VOICE-1: a piece Edge has just refused is asked for as sound, never sent back to Edge', async () => {
  const asks = []; const said = [];
  const vo = new VoiceOut({ synth: null, Audio: null, AudioContext: audioOf((t) => said.push(t)) });
  vo.far = new EdgeSynth({ say: (id) => setTimeout(() => vo.far.event({ t: 'error', id, why: 'not_ready' }), 1), hush() {} });
  vo.far.event({ t: 'ready', ok: true });
  vo.remote = async (text, turn, opts) => { asks.push(Boolean(opts?.far)); return opts?.far ? { ok: false, error: 'use_far', far: true } : { ok: true, audio: new TextEncoder().encode(text) }; };
  vo.setEnabled(true);
  vo.speak('الجواب تسعة.');
  await until(() => said.length > 0, 1000).catch(() => {});
  vo.stop();
  assert.deepEqual(asks, [false]);
  assert.match(said.join(' '), /الجواب تسعة/);
});

// ------------------------------------------------------------------ Edge goes quiet in the middle

const STEPS = 'عشان نحل المعادلة نطرح خمسة من الطرفين. بعدين نقسم الطرفين على اثنين.';
/** Quiet after the 4th word of the first piece, with no event at all. */
const quietAfter4 = () => { let n = 0; return (m) => m.id === 1 && (n += 1) === 4; };

test('review VOICE-5: the internet goes and Edge falls silent in mid-sentence: his voice on the PC says the rest within seconds', async () => {
  const r = await road({ stall: quietAfter4() });
  try {
    r.vo.speak(STEPS); await until(() => r.edge.heard.length === 4);
    await r.edge.tell({ t: 'net', on: false }); const t0 = Date.now();
    await until(() => r.pc.length > 0, 5000);
    assert.ok(Date.now() - t0 > 1200, 'a pause between two sentences is not a silence');
    assert.match(r.pc.join(' '), /^نطرح خمسة من الطرفين/, 'from the word he had got to');
    await until(() => /اثنين/.test(r.pc.join(' ')) && !r.vo.speaking, 5000);
  } finally { r.close(); }
});

test('review VOICE-5: Edge hangs with the internet there: the same, and the next reply does not wait for it', async () => {
  const r = await road({ stall: quietAfter4() }, { quietMs: 300 });
  try {
    r.vo.speak(STEPS); await until(() => r.edge.heard.length === 4);
    await until(() => r.pc.length > 0, 1500);
    assert.match(r.pc.join(' '), /^نطرح خمسة من الطرفين/);
    assert.equal(r.edge.cur, null, 'Edge was told to stop first: never two voices');
    assert.equal(r.ev.ready, false);
  } finally { r.close(); }
});

test('review VOICE-5: a slow sentence with pauses is not taken for a silence', async () => {
  const r = await road({ wordMs: 220, tailMs: 20 }, { quietMs: 300 });
  try {
    r.vo.speak('نطرح خمسة من الطرفين.'); await until(() => r.edge.heard.length === 4); await until(() => !r.vo.speaking);
    assert.deepEqual([r.pc.length, r.log.length, r.ev.ready], [0, 0, true]);
  } finally { r.close(); }
});

// ------------------------------------------------------------------ what Claude writes is said once

/** Claude's program as the SDK gives it: the words one by one, the finished block, the result. */
const sdkSaying = (answer) => ({
  tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
  createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
  query({ prompt, options }) {
    const it = prompt[Symbol.asyncIterator]();
    async function* run() {
      yield { type: 'system', subtype: 'init', session_id: 's', model: options.model };
      while (!(await it.next()).done) {
        for (const text of answer.match(/\S+\s*/g)) { yield { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } }; await wait(2); }
        yield { type: 'assistant', message: { content: [{ type: 'text', text: answer }] } };
        yield { type: 'result', subtype: 'success', is_error: false, result: answer, total_cost_usd: 0, duration_ms: 1 };
      }
    }
    const g = run(); g.interrupt = async () => {}; g.close = () => {}; return g;
  },
});
const eyes = { look: async () => ({ ok: false }), find: async () => ({ ok: true, boxes: [] }), changed() {}, screen: null };

/** The page's mind and voice; `ask` answers for main. */
function page(ask, { data = {}, d = {} } = {}) {
  const heard = []; const shown = [];
  const vo = new VoiceOut({ synth: null, Audio: null, AudioContext: audioOf((t) => heard.push(t), () => 0.02) });
  vo.remote = async (t) => ({ ok: true, audio: new TextEncoder().encode(t) }); vo.setEnabled(true);
  const body = createBodyLanguage({ character: { kind: '3d', gesture: () => true, lookAtPoint() {} }, timer: () => {} });
  const m = new MindClient({ body, bridge: { mind: { ask, stop() {} } }, brain: { memory: { data } }, voiceOut: vo, showBubble: (t) => shown.push(t), character: { setEmotion() {} }, animator: { play() {} }, note() {}, setStatus() {}, ...d });
  m.info = { on: true, ready: true };
  return { m, vo, heard, shown, close: () => { clearInterval(m.timer); vo.stop(); } };
}

const TAGGED = [
  '[happy] [gesture:welcome] صباح الخير أستاذ! شحالكم اليوم؟ [look:class] يلا نبدأ.',
  '[proud] [gesture:celebrate] كفو هند! لاحظتوا؟',
  '[happy] أبشر. [gesture:nod] فتحته لك.',
  'خلنا نحسبها [gesture:think] الجواب ٢٥.',
  '*يحك راسه* طيب، الجواب ٢٥. صح؟',
  '[focused] نطرح ٥ من الطرفين، يعني ٢س = ٦. وبعدين نقسم على ٢، فيطلع س = ٣.',
];
test('review VOICE-11: an answer that begins with a tag for his body is said once, and no tag is ever shown', async () => {
  for (const answer of TAGGED) {
    let p; let given = '';
    const mind = createClaudeMind({ userData: '/tmp/kh512', exePath: '/tmp/claude.exe', platform: 'linux', sdk: sdkSaying(answer), eyes, run: async () => ({ ok: true }), hideWhile: (fn) => fn(),
      send: (ch, e) => { if (ch === 'mind:event') p.m.onEvent(e); }, log() {}, getSettings: () => ({ mind: 'claude', mindModel: 'smart' }) });
    p = page(async (text, o) => { const r = await mind.ask(text, o); given = r.say; return r; });
    try {
      await p.m.ask('سؤال', { via: 'typed' });
      await until(() => p.heard.length > 0 && !p.vo.speaking && !p.m.speech.length); await wait(260);
      const words = p.heard.join(' ').replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);
      const once = answer.replace(/\[[^\]]*\]|\*[^*]*\*/g, ' ');
      const last = once.replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/).at(0);
      assert.equal(words.filter((w) => w === last).length, 1, `${answer} → ${p.heard.join(' | ')}`);
      assert.doesNotMatch(p.shown.join(' '), /\[|gesture|يحك راسه/, answer);
      assert.doesNotMatch(given, /\[|يحك راسه/, 'nor kept in the studied lesson');
    } finally { p.close(); mind.close(); }
  }
});

test('review VOICE-11: names hidden from Claude: the answer that calls a student is said once, by the real name', async () => {
  const answer = 'أحسنت يا طالب 1، إجابتك صحيحة.';
  let p; p = page(async (_, o) => { for (const w of answer.match(/\S+\s*/g)) p.m.onEvent({ type: 'delta', text: w, turn: o.turn }); p.m.onEvent({ type: 'text', text: answer, turn: o.turn }); return { ok: true, say: answer, ms: 1 }; }, { data: { hideNames: true, classroom: { students: ['سالم'] } } });
  try {
    await p.m.ask('صحح له', { via: 'typed' }); await until(() => p.heard.length > 0 && !p.vo.speaking && !p.m.speech.length); await wait(260);
    assert.equal(p.heard.join(' ').match(/إجابتك/g).length, 1, p.heard.join(' | '));
    assert.doesNotMatch(p.shown.join(' '), /طالب 1/);
  } finally { p.close(); }
});

// ------------------------------------------------------------------ «اقسم» is an order in a maths class

test('review VOICE-7: «اقسم على ٢» is said whole; only the oath is dropped', () => {
  const said = (t) => speakableText(t, {}).replace(/[\u064B-\u0652]/g, '');
  assert.equal(said('اطرح ٥ من الطرفين، وبعدين اقسم على ٢'), 'اطرح خمسة من الطرفين، وبعدين اقسم على اثنين');
  assert.equal(said('اقسم الطرفين على ٣'), 'اقسم الطرفين على ثلاثة');
  assert.equal(said('اقسم ١٢ على ٤.'), 'اقسم اثنا عشر على أربعة.');
  assert.equal(omaniVoice('أقسم الطرفين على ٣'), 'أقسم الطرفين على ٣');
  assert.equal(omaniVoice('اقسم انت العدد'), 'اقسم انت العدد');
  assert.equal(omaniVoice('اقسم لكم الكعكة'), 'اقسم لكم الكعكة');
  assert.equal(omaniVoice('أقسم بالله الجواب صح'), 'الجواب صح');
  assert.equal(omaniVoice('أقسم لك إنه صح'), 'إنه صح');
  assert.equal(omaniVoice('طيب، اقسم بالله العظيم إنه سهل'), 'طيب، إنه سهل');
  assert.equal(omaniVoice('أحلف إنه صح، وحياتك'), 'إنه صح،');
});

// ------------------------------------------------------------------ the teacher interrupts

const ANSWER = ['طيب يا شباب، نبدأ بالكسر الأول.', 'نوحد المقامات أول شي.', 'بعدين نجمع البسط مع البسط.', 'والمقام يبقى مثل ما هو.'];
/** Claude writes the answer word by word; `after(p, i)` runs when sentence i is written. */
async function interrupted(cut, more = {}) {
  let p;
  p = page(async (_, o) => {
    for (const [i, s] of ANSWER.entries()) { for (const text of s.match(/\S+\s*/g)) { p.m.onEvent({ type: 'delta', text: `${text.trim()} `, turn: o.turn }); await wait(2); } await cut(p, i); }
    p.m.onEvent({ type: 'text', text: ANSWER.join(' '), turn: o.turn });
    return { ok: true, say: ANSWER.join(' '), ms: 1 };
  }, more);
  try { await p.m.ask('اشرح جمع الكسور', { via: 'typed' }); await wait(500); return { ...p, bubble: p.shown.at(-1) }; } finally { p.close(); }
}

test('review VOICE-2: the teacher talks over him while Claude still writes: nothing more of that answer is said, the bubble has it all', async () => {
  let at = null;
  const r = await interrupted(async (p, i) => { if (i === 1) { await until(() => p.heard.length > 0); p.vo.stop(); p.m.hush('barge-in: voice'); at = p.heard.length; } });
  assert.deepEqual(r.heard.slice(at), []);
  assert.match(r.bubble, /والمقام يبقى مثل ما هو/, 'what he was going to say is still on the screen');
});

test('review VOICE-2: his next question is answered aloud; and so is «وقفت» after an interruption', async () => {
  const r = await interrupted(async (p, i) => {
    if (i === 0) { p.vo.stop(); p.m.hush('mic button'); }
  });
  const p = page(async () => ({ ok: true, say: 'الجواب تسعة.', ms: 1 }));
  p.m.turnSeq = r.m.turnSeq; p.m.hushed = r.m.hushed;
  try { await p.m.ask('كم ثلاثة في ثلاثة', { via: 'typed' }); await until(() => p.heard.length > 0); assert.match(p.heard[0], /الجواب تسعة/); } finally { p.close(); }
  let finish; const q = page(() => new Promise((res) => { finish = res; }));
  try { q.m.ask('افتح الوورد', { via: 'typed' }); await wait(5); q.m.hush('barge-in: voice'); q.m.ask('وقف'); await until(() => q.heard.length > 0); assert.match(q.heard[0], /وقفت/); } finally { finish?.({ ok: false, error: 'stopped' }); q.close(); }
});

test('review VOICE-2: the mic button and the phone\'s button interrupt the same way', () => {
  const page5 = readFileSync(new URL('../src/renderer/overlay.js', import.meta.url), 'utf8');
  for (const f of ['async function listen() {', 'function onPhoneSay(wav) {']) {
    const at = page5.indexOf(f); assert.ok(at > 0, f);
    assert.match(page5.slice(at, at + 260), /voiceOut\.stop\(\);[^\n]*\n\s*mind\?\.hush\?\.\(/, f);
  }
});

// ------------------------------------------------------------------ on its way to Edge is already «talking»

/** The page's player with an Edge that answers only when told. */
function far() {
  const asked = []; const hushed = [];
  const vo = new VoiceOut({ synth: null, Audio: null, AudioContext: audioOf(() => {}) });
  vo.far = new EdgeSynth({ say: (id, text) => asked.push({ id, text }), hush: () => hushed.push(1) });
  vo.far.event({ t: 'ready', ok: true }); vo.setEnabled(true); hushed.length = 0;
  return { vo, asked, hushed, ev: (t, o = {}) => vo.far.event({ t, id: asked.at(-1).id, ...o }) };
}

test('review VOICE-8: a reminder in the moment before Edge begins waits for the answer, it does not wipe it out', async () => {
  const p = far();
  p.vo.speak('الجواب خمسة وعشرين.');
  p.vo.speak('باقي خمس دقايق على الحصة.', { priority: 'polite' });
  assert.deepEqual([p.asked.length, p.hushed.length], [1, 0], 'the answer goes on');
  p.ev('start'); p.ev('word', { i: 0, n: 6 }); p.ev('end');
  await until(() => p.asked.length === 2); assert.match(p.asked[1].text, /باقي خمس دقايق/);
  p.vo.stop();
  // a new reply that began just before the reminder's turn is not cut either
  const q = far(); q.vo.speak('أول.'); q.vo.speak('تذكير.', { priority: 'polite' }); q.ev('start'); q.ev('word', { i: 0, n: 3 }); q.ev('end');
  q.vo.queue('ثاني.'); await wait(450); assert.equal(q.asked.length, 2); assert.match(q.asked[1].text, /ثاني/);
  q.ev('end'); await until(() => q.asked.length === 3); assert.match(q.asked[2].text, /تذكير/); q.vo.stop();
});

test('review VOICE-8: started() waits for his first word, and says no when it never comes', async () => {
  const p = far(); let got = null;
  p.vo.speak('نجمع البسط.'); p.vo.started().then((v) => { got = v; });
  await wait(20); assert.equal(got, null, 'the movement of a beat waits for the voice');
  p.ev('start'); p.ev('word', { i: 0, n: 4 }); await wait(5); assert.equal(got, true);
  p.vo.stop();
  const q = far(); let no = null; q.vo.speak('نجمع.'); q.vo.started().then((v) => { no = v; }); q.vo.stop(); await wait(5); assert.equal(no, false);
  const z = far(); let gone = null; z.vo.speak('نجمع.'); z.vo.started().then((v) => { gone = v; }); z.ev('error', { why: 'late' }); await wait(5);
  assert.equal(gone, false, 'no voice at all: nobody waits for ever');
  assert.equal(await far().vo.started(), false);
});

// ------------------------------------------------------------------ the sound files he keeps

test('review VOICE-9: a sound file cut while it was written is made again, never kept mute for ever', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kh-cache-')); const key = 'a'.repeat(32); const half = 'b'.repeat(32);
  const wav = Buffer.alloc(244); wav.write('RIFF', 0); wav.writeUInt32LE(236, 4); wav.write('WAVE', 8);
  try {
    const c = new VoiceCache(dir);
    writeFileSync(join(dir, `${key}.wav`), ''); writeFileSync(join(dir, `${half}.wav`), wav.subarray(0, 120)); // the PC went off, the disk was full
    assert.equal(await c.has(key), false);
    assert.equal(await c.get(key), null); assert.equal(await c.get(half), null);
    let made = 0;
    const r = createVoiceRouter({ secrets: { data: { use: { voice: true } } }, settings: () => ({ voiceProvider: 'offline' }), cache: c, log: () => {}, local: { ready: true, speak: async () => { made += 1; return { ok: true, audio: new Uint8Array(wav) }; } } });
    assert.equal((await r.speak('أحسنت!')).ok, true); assert.equal((await r.speak('أحسنت!')).cached, true); assert.equal(made, 1);
    assert.equal(await c.put(key, new Uint8Array(wav)), true); assert.equal((await c.get(key)).length, 244);
    assert.deepEqual(readdirSync(dir).filter((n) => !n.endsWith('.wav')), [], 'nothing half written stays beside them');
    // the disk is full: what was there stays whole, and no empty file takes the sentence's place
    const full = new VoiceCache(join(dir, 'gone')); await full.ready; rmSync(join(dir, 'gone'), { recursive: true });
    assert.equal(await full.put(key, new Uint8Array(wav)), false); assert.equal(await full.get(key), null);
    assert.equal(await c.put(half, new Uint8Array([1, 2, 3])), true); assert.equal((await c.get(half)).length, 3, 'another kind of sound is not judged');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('review VOICE-9: a file is written aside and put in its place whole', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kh-cache-')); const key = 'c'.repeat(32);
  try {
    const c = new VoiceCache(dir); await c.ready;
    const big = new Uint8Array(8 * 1024 * 1024).fill(7); const seen = new Set();
    let done = false; const w = c.put(key, big).then(() => { done = true; });
    while (!done) { try { seen.add(statSync(join(dir, `${key}.wav`)).size); } catch { /* not there yet */ } await new Promise((r) => setImmediate(r)); }
    await w; assert.deepEqual([...seen].filter((n) => n !== big.length), [], 'never seen half written');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------ the voice on the PC: one worker, one line at a time

test('review VOICE-6: the show is stopped and he is asked something: the answer waits for a line or two, not for the whole show', async () => {
  const heard = []; const asked = []; let line = Promise.resolve(); const MAKE = 40;
  const vo = new VoiceOut({ synth: null, Audio: null, AudioContext: audioOf((t) => heard.push(t), () => 0.03) });
  vo.remote = (text) => { asked.push(text); line = line.then(() => wait(MAKE)); return line.then(() => ({ ok: true, audio: new TextEncoder().encode(text) })); }; // first come, first served
  vo.maxChunk = 240; vo.setEnabled(true);
  const show = Array.from({ length: 20 }, (_, i) => `هذي الحركة رقم ${i + 1} من العرض.`);
  assert.equal(vo.prefetch(show), 20);
  await wait(5); assert.ok(asked.length <= 2, `${asked.length} lines asked for at once`);
  vo.speak(show[0]); await until(() => heard.length === 1);
  vo.speak(show[1]); await until(() => heard.length === 2); // the show goes on, its lines ready ahead
  assert.equal(asked.filter((t) => t === asked[1]).length, 1, 'a line fetched ahead is not made twice');
  const before = asked.length;
  vo.stop(); vo.speak('الجواب خمسة وعشرين.'); const t0 = Date.now();
  await until(() => heard.some((t) => /الجواب/.test(t)));
  assert.ok(Date.now() - t0 < MAKE * 5, `${Date.now() - t0} ms`);
  await wait(MAKE * 6); assert.ok(asked.length <= before + 2, 'the lines of the stopped show are not made any more');
  vo.stop();
});
test('review VOICE-6: every line fetched ahead comes in the end, in order, and one said early is not asked for twice', async () => {
  const asked = [];
  const vo = new VoiceOut({ synth: null, Audio: null, AudioContext: audioOf(() => {}, () => 0.01) });
  vo.remote = async (text) => { asked.push(text); await wait(5); return text.includes('الثالث') ? { ok: false, error: 'failed' } : { ok: true, audio: new Uint8Array([1]) }; };
  vo.setEnabled(true);
  const lines = ['الأول هنا.', 'الثاني هنا.', 'الثالث هنا.', 'الرابع هنا.', 'الخامس هنا.'];
  vo.prefetch(lines); vo.prefetch(lines); // the same lines again: nothing new
  vo.speak('الخامس هنا.');
  await wait(120);
  assert.deepEqual([...asked].sort(), [...lines].sort(), 'each once');
  vo.stop();
});

// ------------------------------------------------------------------ his body stops with his voice

test('review VOICE-10: interrupted, he does not go on gesturing for the sentences he did not say', async () => {
  const cues = []; const moved = [];
  const body = createBodyLanguage({ character: { kind: '3d', gesture: (g) => { moved.push(g); return true; }, lookAtPoint() {} }, cue: (s) => cues.push(s), accent: (a) => moved.push(a) });
  const said = 'شوفوا هنا. وبعدين نجمع. وبعدين نطرح. وفي الأخير نقسم.';
  body.speaking(said, { durMs: 900 }); assert.equal(cues.length, 1);
  body.quiet(); moved.length = 0; await wait(1100);
  assert.deepEqual([cues.length, moved], [1, []]);
  body.speaking(said, { durMs: 900 }); await wait(1100); assert.equal(cues.length, 5, 'and the next answer has all of its own');
  // a tag of a sentence that was never said is not played over the next answer
  body.sentence('[gesture:celebrate] مبروك!', { spoken: true }); assert.equal(body.pending, 1);
  body.quiet(); assert.equal(body.pending, 1, 'the end of a piece is no interruption: the next sentence is on its way');
  body.quiet(true); assert.equal(body.pending, 0);
});
test('review VOICE-10: the page stops his body when his voice ends, and an interruption forgets what was waiting', async () => {
  const ui = readFileSync(new URL('../src/renderer/overlay.js', import.meta.url), 'utf8');
  assert.match(ui, /voiceOut\.onEnd = \(\) => \{ bodyLanguage\.quiet\(\); \w+\(\); \}/);
  let forgot = 0;
  const p = page(() => new Promise(() => {}), { d: { body: { sentence: (t) => t, quiet: (all) => { forgot += all ? 1 : 0; } } } });
  try { p.m.ask('اشرح', { via: 'typed' }); await wait(5); p.m.hush('barge-in: voice'); assert.equal(forgot, 1); } finally { p.close(); }
});
