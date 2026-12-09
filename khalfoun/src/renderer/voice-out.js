// Khalfoun's optional speaking voice. With the teacher's key, a cloud voice (Azure, Gemini or
// ElevenLabs — chosen in main, see main/voice/providers.js); otherwise the Arabic voice Windows
// already has, through the browser speech API. Off by default.
//
// So he sounds like one person:
//   • one voice per reply: a reply that starts in the cloud voice never changes to the Windows
//     voice half way. If the cloud fails, the rest of that reply is only shown in the bubble, and
//     the next replies use the Windows voice for a while (unless nothing was said yet: then the
//     whole reply is read by the Windows voice);
//   • few, large requests: the first short sentence alone (he starts at once), then whole
//     paragraphs in one request each (one even tune), the next fetched while one plays;
//   • gapless: every piece is decoded and scheduled right after the previous one in one
//     AudioContext; the mouth follows one analyser.

import { sentenceChunks } from '../core/speech-text.js';
import { prepareForTTS, voiceChunks } from '../core/voice-text.js';

/**
 * Text as it should be spoken: no emoji, no «(قول ...)» hints, maths and numbers read as words,
 * no partial tashkeel except a few words and the teacher's own corrections (core/voice-text.js).
 * @param {Record<string, string>} [lexicon] the teacher's own corrections
 */
export function speakableText(text, lexicon) {
  return prepareForTTS(text, lexicon || {});
}

/** The best Arabic voice in a list (Omani or Gulf first), or null. */
export function pickArabicVoice(voices) {
  const ar = (voices || []).filter((v) => /^ar(-|_|$)/i.test(v.lang || ''));
  const order = ['ar-OM', 'ar-AE', 'ar-SA', 'ar-KW', 'ar-QA', 'ar-BH', 'ar-EG'];
  for (const lang of order) {
    const v = ar.find((x) => (x.lang || '').toLowerCase() === lang.toLowerCase());
    if (v) return v;
  }
  return ar[0] || null;
}

/** After the cloud voice failed, replies use the Windows voice this long before trying again. */
export const CLOUD_REST_MS = 90 * 1000;

export class VoiceOut {
  /**
   * @param {{synth?: SpeechSynthesis, Utterance?: typeof SpeechSynthesisUtterance, Audio?: typeof Audio,
   *   AudioContext?: typeof AudioContext | null, lexicon?: () => Record<string, string>, now?: () => number}} [deps]
   */
  constructor(deps = {}) {
    this.synth = deps.synth ?? (typeof speechSynthesis !== 'undefined' ? speechSynthesis : null);
    this.Utterance = deps.Utterance ?? (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
    this.enabled = false;
    this.speaking = false;
    this.onStart = null;
    this.onText = null;
    this.onEnd = null;
    /** @type {null | ((line: string) => Promise<{ok: boolean, audio?: Uint8Array, error?: string}>)} cloud voice */
    this.remote = null;
    /** how many characters one cloud request may carry (set from the chosen service) */
    this.maxChunk = 1500;
    /** @type {() => Record<string, string>} the teacher's pronunciation corrections */
    this.lexicon = deps.lexicon || (() => ({}));
    this.AudioCtor = deps.Audio ?? (typeof Audio !== 'undefined' ? Audio : null);
    this.CtxCtor = deps.AudioContext !== undefined ? deps.AudioContext : (typeof AudioContext !== 'undefined' ? AudioContext : null);
    this.now = deps.now || (() => Date.now());
    this.seq = 0;
    this.audio = null; // the <audio> element when there is no AudioContext
    this.lines = []; // pieces still to say: {text, audio: Promise|null} (cloud) or strings (Windows voice)
    this.reply = null; // {mode: 'cloud'|'local', played: boolean} while a reply is being said
    this.cloudFailedAt = 0;
    this.pumping = false;
    this.sources = new Set(); // scheduled pieces in the AudioContext
    this.nextTime = 0;
    /** @type {null | ((level: number) => void)} the mouth: loudness 0..1, every frame */
    this.onLevel = null;
    /** @type {null | ((error: string) => void)} */
    this.onCloudFail = null;
  }

  get voice() {
    return this.synth ? pickArabicVoice(this.synth.getVoices()) : null;
  }

  /** True when this computer has an Arabic voice to speak with. */
  get localAvailable() {
    return Boolean(this.synth && this.Utterance && this.voice);
  }

  get cloudPlayable() {
    return Boolean(this.remote && (this.CtxCtor || this.AudioCtor));
  }

  get available() {
    return this.cloudPlayable || this.localAvailable;
  }

  /** The cloud voice is used for a new reply (it has not failed a moment ago). */
  get cloudReady() {
    if (!this.cloudPlayable) return false;
    if (!this.localAvailable) return true; // nothing else to speak with: always try
    return !this.cloudFailedAt || this.now() - this.cloudFailedAt > CLOUD_REST_MS;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) this.stop();
  }

  /** Speaks a line (replacing whatever he was saying). Returns false when it could not. */
  speak(text) {
    if (!this.enabled || !this.available) return false;
    if (!speakableText(text, this.lexicon())) return false;
    this.stop();
    this.onText?.(text); // the words he is about to say (his body language picks a cue from them)
    return this.queue(text);
  }

  /** Adds to what he is saying (the same reply keeps the same voice). */
  queue(text) {
    if (!this.enabled || !this.available) return false;
    const line = speakableText(text, this.lexicon());
    if (!line) return false;
    // one voice for a whole turn of the mind (its parts come with pauses for tools in between): the turn's choice is kept
    if (!this.reply) this.reply = this.turn || this.newReply();
    if (this.reply.mode === 'none') return false;
    if (this.reply.mode === 'local') { this.addLocal(line); return true; }
    if (this.reply.failed) return true; // this reply stays in the bubble now (never a second voice)
    const token = this.seq;
    const max = Math.max(200, Number(this.maxChunk) || 1500);
    const chunks = voiceChunks(line, { max, firstAlone: !this.speaking && !this.lines.length });
    chunks.forEach((c, i) => {
      const last = this.lines[this.lines.length - 1];
      // a piece queued earlier and not asked for yet takes the new words with it: one request, one tune
      if (i === 0 && last && !last.audio && `${last.text}\n${c}`.length <= max) last.text = `${last.text}\n${c}`;
      else this.lines.push({ text: c, audio: null });
    });
    if (!this.speaking) { this.speaking = true; this.onStart?.(); }
    if (!this.pumping) this.pump(token);
    return true;
  }

  fetch(item) {
    const turn = this.reply?.id;
    if (!item.audio) item.audio = Promise.resolve().then(() => this.remote(item.text, turn)).catch(() => null);
    return item.audio;
  }

  /** Plays the cloud pieces in order, the next one fetched while one plays. */
  async pump(token) {
    this.pumping = true;
    try {
      while (token === this.seq && this.lines.length) {
        const item = this.lines[0];
        this.fetch(item);
        if (this.lines[1]) this.fetch(this.lines[1]);
        const res = await item.audio;
        if (token !== this.seq) return;
        this.lines.shift();
        if (!res?.ok || !res.audio) { this.cloudFailed(token, item, res?.error || 'failed'); return; }
        this.reply.played = true;
        await this.play(res.audio, token);
      }
    } finally {
      if (token === this.seq) { this.pumping = false; this.maybeFinish(); }
    }
  }

  /**
   * The cloud failed in the middle of a reply. Never a second voice in the same reply: if he
   * already said part of it, the rest stays in the bubble; if nothing was said yet, the whole
   * reply goes to the Windows voice. The next replies use the Windows voice for a while.
   */
  cloudFailed(token, item, error) {
    // «use_windows»: his own voice does not have these words yet (and no cloud voice is set): not a failure
    if (error !== 'use_windows') { this.cloudFailedAt = this.now(); this.onCloudFail?.(error); }
    this.reply.failed = true;
    const rest = [item.text, ...this.lines.map((l) => l.text)];
    this.lines = [];
    if (!this.reply.played && this.localAvailable) {
      this.reply.mode = 'local';
      this.addLocal(rest.join('\n'));
    }
  }

  ctx() {
    if (!this.CtxCtor) return null;
    if (!this.audioCtx) {
      try {
        this.audioCtx = new this.CtxCtor();
        this.analyser = this.audioCtx.createAnalyser?.() || null;
        if (this.analyser) { this.analyser.fftSize = 512; this.analyser.connect(this.audioCtx.destination); }
      } catch { this.CtxCtor = null; return null; }
    }
    return this.audioCtx;
  }

  /** Schedules one piece right after the previous (gapless). Resolves once it is scheduled. */
  async play(bytes, token) {
    const ctx = this.ctx();
    if (!ctx) return this.playElement(bytes, token);
    if (ctx.state === 'suspended') await ctx.resume?.().catch(() => {});
    let buffer;
    try {
      const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      buffer = await ctx.decodeAudioData(copy);
    } catch { return undefined; } // a broken piece is skipped, the reply goes on
    if (token !== this.seq) return undefined;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.analyser || ctx.destination);
    const at = Math.max(ctx.currentTime + 0.02, this.nextTime);
    this.nextTime = at + buffer.duration;
    this.sources.add(src);
    src.onended = () => { this.sources.delete(src); if (token === this.seq) this.maybeFinish(); };
    src.start(at);
    this.watchLevel();
    return undefined;
  }

  /** Without an AudioContext: one <audio> after another (resolves when it ends). */
  playElement(bytes, token) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      const a = new this.AudioCtor(url);
      this.audio = a;
      this.lipSync?.(a);
      const done = () => { URL.revokeObjectURL(url); if (this.audio === a) this.audio = null; resolve(); };
      a.onended = done;
      a.onerror = done;
      a.play().catch(done);
      void token;
    });
  }

  /** The mouth follows the loudness of what is playing. */
  watchLevel() {
    if (this.levelLoop || !this.analyser || !this.onLevel || typeof requestAnimationFrame === 'undefined') return;
    const buf = new Uint8Array(this.analyser.fftSize);
    const step = () => {
      if (!this.sources.size) { this.levelLoop = null; this.onLevel?.(0); return; }
      this.analyser.getByteTimeDomainData(buf);
      let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
      this.onLevel?.(Math.min(1, Math.sqrt(sum / buf.length) * 5));
      this.levelLoop = requestAnimationFrame(step);
    };
    this.levelLoop = requestAnimationFrame(step);
  }

  /** The mind starts answering: every part of this answer is said by the same voice. */
  beginTurn() { this.turn = this.newReply(); }

  /** A reply: its voice is chosen once; its number tells main which pieces belong together (his own voice). */
  newReply() {
    this.replies = (this.replies || 0) + 1;
    return { id: this.replies, mode: this.cloudReady ? 'cloud' : (this.localAvailable ? 'local' : 'none'), played: false };
  }
  /** The answer is complete: the next one chooses again. */
  endTurn() { this.turn = null; }

  maybeFinish() {
    if (this.pumping || this.lines.length || this.sources.size || this.audio) return;
    if (this.reply?.mode === 'local' && (this.synth?.speaking || this.localBusy)) return;
    this.finish();
  }

  finish() {
    this.reply = null;
    if (this.speaking) { this.speaking = false; this.onEnd?.(); }
  }

  // ---------------------------------------------------------------- the Windows voice

  addLocal(line) {
    for (const c of sentenceChunks(String(line).replace(/([.!?؟…])?[ \t]*\n+[ \t]*/g, (m, p) => (p ? `${p} ` : '. ')))) this.lines.push(c);
    if (!this.localBusy) this.pumpLocal();
  }

  pumpLocal() {
    const line = this.lines.shift();
    if (typeof line !== 'string') { this.localBusy = false; this.maybeFinish(); return; }
    this.localBusy = true;
    this.speakLocal(line, () => this.pumpLocal());
  }

  /** The Windows voice. */
  speakLocal(line, after) {
    if (!this.localAvailable) { after?.(); return false; }
    const u = new this.Utterance(line);
    u.voice = this.voice;
    u.lang = u.voice.lang;
    u.rate = 1.02;
    u.pitch = 1.3; // a little higher: a cartoon voice
    u.onstart = () => { if (!this.speaking) { this.speaking = true; this.onStart?.(); } };
    // the PC's own voice gives no sound to measure: the mouth moves with each word instead
    u.onboundary = () => { this.onWord?.(); };
    const token = this.seq;
    const end = () => { if (token === this.seq) after?.(); };
    u.onend = end;
    u.onerror = end;
    this.synth.speak(u);
    return true;
  }

  stop() {
    this.seq += 1;
    this.lines = [];
    this.pumping = false;
    this.localBusy = false;
    for (const s of this.sources) { try { s.onended = null; s.stop(); } catch { /* ended */ } }
    this.sources.clear();
    this.nextTime = 0;
    this.onLevel?.(0);
    if (this.audio) { try { this.audio.pause(); } catch { /* gone */ } this.audio = null; }
    if (this.synth && (this.speaking || this.synth.speaking)) this.synth.cancel();
    this.reply = null;
    if (this.speaking) { this.speaking = false; this.onEnd?.(); }
  }
}
