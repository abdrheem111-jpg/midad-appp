// Always-on listening for «يا خلفون». The microphone feeds a voice detector;
// only short spoken sentences are turned into a WAV and handed on for local
// recognition. Silence and background noise never leave this page.

import { VoiceActivityDetector } from './vad.js';
import { downsample, encodeWav } from './wav.js';
import { NeuralVad } from './silero-vad.js';

const TARGET_RATE = 16000;
const MIN_SENTENCE_MS = 300; // of actual voice (not counting the lead-in and the silence after)
/** «يا خلفون» comes at the start: only this much is sent to check for his name. */
export const HEAD_MS = 2500;

/** The microphone he chose in settings (a wireless one), or the computer's default. */
let chosenMic = '';
export function setMicChoice(id) { chosenMic = typeof id === 'string' ? id : ''; }
export const micChoice = () => (chosenMic ? { deviceId: { ideal: chosenMic } } : {});

/**
 * 5.16: the sound at 16 kHz from the start: Chromium's own converter keeps the letters clear (ours
 * averaged samples, and at 44.1 kHz it also dropped a few in every piece). Its rate is what counts.
 */
export function earContext() {
  try { return new AudioContext({ sampleRate: TARGET_RATE }); } catch { return new AudioContext(); }
}

export class WakeListener {
  /**
   * @param {{onSentence: (wav: Uint8Array, ms: number, head: Uint8Array) => void, onError?: (err: Error) => void,
   *   onAudio?: (samples16k: Float32Array) => void}} opts
   *   head: the first HEAD_MS of the sentence (enough to hear his name, a fraction of the cost)
   *   onAudio: all the sound at 16 kHz, in batches of about 85 ms (Khalfoun's own ear listens to it)
   */
  constructor(opts) {
    this.onSentence = opts.onSentence;
    this.onAudio = opts.onAudio || null;
    // streaming: the sound of a sentence as it is said (with a little from just before it started)
    this.onSpeechStart = opts.onSpeechStart || null;
    this.onSpeechFrame = opts.onSpeechFrame || null;
    this.onSpeechNothing = opts.onSpeechNothing || null; // 5.16: too short to be words (a cough, a desk)
    // Khalfoun 3.15: every 32 ms frame's speech probability and loudness (the barge-in check)
    this.onFrame = opts.onFrame || null;
    /** @type {NeuralVad|null} Silero, when its model loaded; else the energy detector */
    this.neural = null;
    this.ring = []; this.speaking = false;
    this.batch = [];
    this.batchLen = 0;
    this.onError = opts.onError || (() => {});
    this.active = false;
    this.paused = false;
  }

  async start() {
    if (this.active) return;
    this.active = true;
    // Windows sends several «device changed» for one headset, each a stop() and a start(): an opening
    // that was overtaken closes what it opened, so there is never a second microphone beside the first
    const run = this.run = (this.run || 0) + 1;
    let stream = null; let ctx = null;
    const overtaken = () => {
      if (run === this.run) return false;
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
      return true;
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...micChoice() } });
      if (overtaken()) return;
      this.stream = stream;
      // The microphone went away under him (a headset switched off, the laptop slept): without
      // this he would stay «listening» and hear nothing for the rest of the lesson.
      for (const track of stream.getAudioTracks?.() || []) {
        track.addEventListener?.('ended', () => {
          if (this.stream !== stream || !this.active) return;
          this.stop();
          this.onError(new Error('mic_ended'));
        });
      }
      ctx = earContext();
      await ctx.audioWorklet.addModule('recorder-worklet.js');
      if (overtaken()) return;
      this.ctx = ctx;
      this.neural?.reset();
      // Long enough for a whole question read from the board (was 9 s: questions were cut).
      this.vad = new VoiceActivityDetector({ sampleRate: this.ctx.sampleRate, maxMs: 25000 });
      this.src = this.ctx.createMediaStreamSource(this.stream);
      // ~32 ms batches from the worklet (a dozen times fewer messages than 128-sample chunks)
      this.node = new AudioWorkletNode(this.ctx, 'khalfoun-listener');
      this.node.port.onmessage = (e) => {
        if (this.paused || this.external) return; // the phone is the microphone now
        if (this.neural || this.onAudio) {
          const s16 = downsample(e.data, this.ctx.sampleRate, TARGET_RATE);
          this.neural?.push(s16);
          if (this.onAudio) this.batch16(s16);
        }
        if (this.neural) return;
        for (const ev of this.vad.push(e.data)) {
          if (ev.type === 'start') this.speechStart();
          if (ev.type === 'segment') this.speaking = false;
          // (counted on the loud part only: lead-in and the closing silence would let a desk bang through)
          if (ev.type === 'segment' && (ev.voicedMs ?? ev.ms) >= MIN_SENTENCE_MS) this.sentence(downsample(ev.samples, this.ctx.sampleRate, TARGET_RATE), ev.ms);
        }
      };
      this.src.connect(this.node);
    } catch (err) {
      if (overtaken()) return; // (not a failure: another start() took its place)
      if (!this.ctx) ctx?.close().catch(() => {});
      this.stop();
      this.onError(err);
    }
  }

  /** His ear and the streaming hearing take the sound in batches of about 85 ms. */
  batch16(s16) {
    this.batch.push(s16);
    this.batchLen += s16.length;
    if (this.batchLen < TARGET_RATE * 0.085) return;
    const all = new Float32Array(this.batchLen);
    let off = 0;
    for (const c of this.batch) { all.set(c, off); off += c.length; }
    this.batch = []; this.batchLen = 0;
    this.onAudio(all);
    this.stream16(all);
  }

  /**
   * Khalfoun 3.15: the Silero voice model (renderer/silero-vad.js SileroVad, or anything with
   * prob(frame) and reset()); null goes back to the energy detector.
   */
  setVoiceModel(model) {
    this.neural?.reset();
    this.neural = model ? new NeuralVad({
      model,
      onEvent: (ev) => this.neuralEvent(ev),
      onFrame: (prob, level) => this.onFrame?.(prob, level, this.neural?.floor ?? 0),
    }) : null;
  }

  neuralEvent(ev) {
    if (this.paused) return;
    if (ev.type === 'start') this.speechStart();
    if (ev.type !== 'segment') return;
    this.speaking = false;
    if (ev.voicedMs >= MIN_SENTENCE_MS) this.sentence(ev.samples, ev.ms, { neural: true, voicedMs: ev.voicedMs, silenceMs: ev.silenceMs, cut: ev.cut });
    else this.onSpeechNothing?.();
  }

  /** The teacher interrupted him: the sentence starts again from now (his own echo dropped). */
  restartSegment() { this.neural?.restart(); }

  /** The words so far end hanging (core/turn-taking.js): wait longer before ending the sentence. */
  holdLonger(ms) { this.neural?.extend(ms); }

  /** Keeps the last ~0.7 s, and streams while he is talking. */
  stream16(s16) {
    if (this.speaking) this.onSpeechFrame?.(s16);
    this.ring.push(s16);
    if (this.ring.length > 8) this.ring.shift();
  }

  speechStart() {
    this.speaking = true;
    if (!this.onSpeechStart) return;
    const len = this.ring.reduce((n, r) => n + r.length, 0);
    const pre = new Float32Array(len);
    let off = 0;
    for (const r of this.ring) { pre.set(r, off); off += r.length; }
    this.onSpeechStart(pre);
  }

  sentence(pcm, ms, info = { neural: false }) {
    const wav = encodeWav(pcm, TARGET_RATE);
    const headLen = Math.round((HEAD_MS / 1000) * TARGET_RATE);
    const head = pcm.length > headLen ? encodeWav(pcm.subarray(0, headLen), TARGET_RATE) : wav;
    this.onSentence(wav, ms, head, info);
  }

  /**
   * The phone as the microphone: its sound (16 kHz, -1..1) goes through the same steps (his
   * ear, sentences, «يا خلفون»), and the computer's microphone is ignored meanwhile.
   * @param {boolean} on
   */
  useExternal(on) {
    if (Boolean(on) !== Boolean(this.external)) this.neural?.reset();
    this.external = Boolean(on);
    if (on && !this.extVad) this.extVad = new VoiceActivityDetector({ sampleRate: TARGET_RATE, maxMs: 25000 });
    if (!on) this.extVad = null;
  }

  /** @param {Float32Array} samples16k */
  feed(samples16k) {
    if (!this.external || this.paused) return;
    this.onAudio?.(samples16k);
    this.stream16(samples16k);
    if (this.neural) { this.neural.push(samples16k); return; }
    for (const ev of this.extVad.push(samples16k)) {
      if (ev.type === 'start') this.speechStart();
      if (ev.type === 'segment') this.speaking = false;
      if (ev.type === 'segment' && (ev.voicedMs ?? ev.ms) >= MIN_SENTENCE_MS) this.sentence(ev.samples, ev.ms);
    }
  }

  /** Stops listening and releases the microphone. */
  stop() {
    this.active = false;
    this.run = (this.run || 0) + 1;
    this.neural?.reset();
    try { this.src?.disconnect(); } catch { /* already gone */ }
    if (this.node) this.node.port.onmessage = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.stream = null;
    this.ctx = null;
    this.src = null;
    this.node = null;
  }

  /** Ignores sound for a while (e.g. during a push-to-talk command) without closing the mic. */
  pause() {
    this.paused = true;
    this.neural?.reset();
    this.vad?.reset();
    this.extVad?.reset();
  }

  resume() {
    this.paused = false;
    this.neural?.reset();
    this.vad?.reset();
    this.extVad?.reset();
  }
}
