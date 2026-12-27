// The review of 5.12: the whole real page (overlay.js) in a room. Sound goes in as 32 ms pieces and passes the
// app's own road: WakeListener → NeuralVad → TurnTaking → LiveEar → onLiveWords / onWakeSentence → hear().
// Only the ends are stand-ins: a voice model that knows a voiced piece, an ear that reads the word written
// into each piece, an Edge that says his words one by one, and the preview bridge's Claude.
// One page for a test file (the page is a singleton). The clock is virtual: run(ms) lets the page's time pass.
import { install, run, errors, clock } from './ears-dom.mjs';
export { run, errors, clock };

const realTimeout = globalThis.setTimeout;
const PIECE = 512; // 32 ms at 16 kHz
const words = []; // every word gets a number, and the number is written into the sound
const codeOf = (w) => { let i = words.indexOf(w); if (i < 0) i = words.push(w) - 1; return 0.1 + i / 2000; };
const wordOf = (v) => (v > 0.09 ? words[Math.round((v - 0.1) * 2000)] || '' : '');

/** The words in a piece of sound: a word counts when at least half of it is there. */
function read(samples, each) {
  const out = []; let last = ''; let n = 0;
  const close = () => { if (last && n * 32 >= each * 0.5) out.push(last); n = 0; };
  for (let i = 0; i + PIECE <= samples.length; i += PIECE) { const w = wordOf(samples[i + 1]); if (w !== last) { close(); last = w; } n += 1; }
  close();
  return out;
}
const wavSamples = (wav) => { const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength); const x = new Float32Array((wav.byteLength - 44) / 2); for (let i = 0; i < x.length; i += 1) x[i] = v.getInt16(44 + i * 2, true) / 32767; return x; };

/**
 * @param {{memory?: object, settings?: object, claude?: boolean, mind?: (t: string) => object[], voice?: boolean, live?: boolean, wait?: number}} [o]
 *   claude: Claude is linked and on; mind: his scripted answers; voice: he speaks, with the online voice; live: words come while he talks
 */
export async function openPage(o = {}) {
  const { defaultMemory } = await import('../../src/core/memory.js');
  const { cleanHeard } = await import('../../src/core/heard-fix.js');
  const on = Boolean(o.claude);
  const memory = o.fresh ? null : { ...defaultMemory(clock.now), onboarded: true, level: 3, name: 'شاهر', speak: Boolean(o.voice), alwaysListen: true, listenAutoDone: true, mind: on ? 'claude' : 'classic', classroom: { students: ['سالم', 'محمد', 'أحمد', 'خالد', 'علي', 'سعيد', 'حمد'], points: {}, picked: [] }, ...(o.memory || {}) };
  const settings = o.fresh ? null : { onboarded: true, level: 3, kidsMode: false, mind: on ? 'claude' : 'classic', ...(o.settings || {}) };
  const { store, Ev } = install({ memory, settings });
  const { getBridge } = await import('../../src/renderer/bridge.js');
  const b = getBridge();
  const p = { b, store, Ev, notes: [], shown: [], said: [], echo: 0, each: 400, edgeSaying: null, transcribed: [], earAnswers: true, clock };
  b.note = (t) => { p.notes.push(String(t)); };
  window.__mindLoggedIn = on; window.__fakeMind = o.mind || (() => [{ text: '[quiet]' }]);
  { // main hands the answer on without its tags (main/brain/index.js): «[quiet]» comes to the page as nothing
    const { speakable } = await import('../../src/core/claude-persona.js'); const { spokenGuard } = await import('../../src/core/mind-rules.js');
    const ask = b.mind.ask.bind(b.mind); b.mind.ask = async (...a) => { const r = await ask(...a); return r.ok ? { ...r, say: spokenGuard(speakable(r.say)) } : r; };
  }
  // the ear: the words are read out of the sound itself
  let line = null;
  b.stt = {
    streamStart: async () => { if (o.live === false || !p.earAnswers) return { ok: false }; line = { x: [], n: 0 }; return { ok: true }; },
    streamPush(f) { if (!line) return; line.x.push(...f); const w = read(line.x, p.each); if (w.length !== line.n) { line.n = w.length; const text = cleanHeard(w.join(' ')); const at = line; setTimeout(() => { if (line === at) b._emit({ type: 'stt-partial', text }); }, 250); } },
    streamEnd: async () => { const l = line; line = null; const w = l ? read(l.x, p.each) : []; return l ? { ok: true, text: cleanHeard(w.slice(0, p.cut || w.length).join(' ')), ...(p.cut ? { late: true } : {}) } : { ok: false, error: 'none' }; }, // p.cut: a slow line gave only so many words
    streamCancel() { line = null; },
  };
  b.transcribe = async (wav, purpose) => {
    if (typeof p.earAnswers === 'object') return p.earAnswers;
    const text = p.earAnswers ? cleanHeard(read(wavSamples(wav), p.each).join(' ')) : ''; p.transcribed.push({ text, purpose });
    if (p.earAnswers && p.cutAgain) return { ok: true, text: text.split(' ').slice(0, p.cutAgain).join(' '), late: true };
    return p.earAnswers ? { ok: true, text } : { ok: false, error: 'network' };
  };
  // Edge: every word is an event, as main hands them on; the sound of it comes back into the room when p.echo > 0
  b.edgeVoice = {
    ready: async () => true,
    say(id, text) {
      const ws = [...String(text).matchAll(/[\p{L}\p{N}]+/gu)]; const mine = { id }; p.edgeSaying = mine;
      const tell = (e) => { if (p.edgeSaying === mine) b._emit({ type: 'edge-voice', e: { ...e, id } }); };
      setTimeout(() => tell({ t: 'start' }), 60);
      ws.forEach((m, k) => setTimeout(() => { mine.word = { w: m[0], till: clock.now + 400 }; tell({ t: 'word', i: m.index, n: m[0].length }); }, 100 + k * 420));
      setTimeout(() => { tell({ t: 'end' }); if (p.edgeSaying === mine) p.edgeSaying = null; }, 100 + ws.length * 420 + 850);
    },
    hush() { p.edgeSaying = null; },
  };
  window.khalfoun = b;
  o.before?.(p);
  await import('../../src/renderer/overlay.js');
  await run(o.wait ?? 100);
  for (let i = 0; i < 400 && !window.__khalfoun; i += 1) { await new Promise((r) => realTimeout(r, 5)); await run(10); }
  const k = window.__khalfoun; if (!k) throw new Error(`the page did not start: ${errors.map((e) => e?.stack || e).join('\n')}`);
  p.k = k;
  // the microphone: open, its sound comes from p.says(); a voice is known by the word written into it
  const w = k.wake; w.start = async function start() { this.active = true; }; w.stop = function stop() { this.active = false; };
  k.wake.useExternal(true);
  k.wake.setVoiceModel({ prob: async (f) => (wordOf(f[1]) ? 0.95 : 0.02), reset() {} });
  k.turn.ready = true;
  k.brain.tick = () => null; k.brain.chatter = () => null; // (his own idle talk is not what these tests are about)
  if (o.chrome !== false) b._emit({ type: 'hear', on: true, now: 'chrome', free: true, list: [{ name: 'chrome', usable: true, ready: true }] });
  const bub = document.getElementById('bubble'); const set = bub.setAttribute.bind(bub);
  bub.setAttribute = (a, v) => { if (a === 'aria-label') p.shown.push(v); set(a, v); };
  for (const how of ['speak', 'queue', 'filler']) { const f = k.voiceOut[how].bind(k.voiceOut); k.voiceOut[how] = (t, x) => { const r = f(t, x); if (r && how !== 'queue') p.said.push(String(t)); return r; }; }
  p.$ = (id) => document.getElementById(id);
  const piece = (word, level) => { const f = new Float32Array(PIECE).fill(0); if (word) { for (let i = 0; i < PIECE; i += 1) f[i] = i % 2 ? level : -level; f[1] = codeOf(word); } return f; };
  /** The room for `ms`: the teacher's words (from the first moment), else his own voice coming back. */
  p.room = async (ms, text = '', level = 0.2) => {
    const ws = text ? text.split(/\s+/) : [];
    for (let at = 0; at < ms; at += 32) {
      const his = p.echo && p.edgeSaying?.word && clock.now < p.edgeSaying.word.till ? p.edgeSaying.word.w : '';
      const mine = ws[Math.floor(at / p.each)] || '';
      k.wake.feed(piece(mine || his, mine ? level : p.echo));
      await run(32);
    }
  };
  /** He says a sentence and is quiet for `after` ms (his sentence is over 0.45 s after its last word). */
  p.says = async (text, { level, after = 1200 } = {}) => { await p.room(text.split(/\s+/).length * p.each, text, level); await p.room(after); };
  p.asked = () => b._mindAsks.map((x) => x.text);
  /** What came since the last take(): words shown, words he spoke, what went to Claude. */
  p.take = () => ({ shown: p.shown.splice(0), said: p.said.splice(0), asked: b._mindAsks.splice(0).map((x) => x.text) });
  /** From the start again: silent, no session. */
  p.reset = async () => { k.voiceOut.stop(); k.mind?.cancel?.(); k.endSession('test'); k.endFollow(); k.turn.bargedAt = 0; k.turn.clearHeld(); p.echo = 0; p.earAnswers = true; p.cut = 0; p.cutAgain = 0; await p.room(600); k.endFollow(); p.take(); };
  await run(o.settle ?? 12000); // his greeting is over
  p.take();
  return p;
}
