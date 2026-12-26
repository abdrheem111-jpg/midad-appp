// Push-to-talk microphone recording that stops by itself after the person
// stops speaking, then returns a 16 kHz WAV for speech recognition.

import { earContext, micChoice } from './wake-listener.js';
import { downsample, encodeWav, rms } from './wav.js';

const TARGET_RATE = 16000;
const SILENCE_RMS = 0.012;
const SILENCE_AFTER_SPEECH_MS = 1300;
// A whole question read aloud (12 s cut his questions). The end is found by his voice dropping
// against its own level, so a noisy class does not keep the recording open until the limit.
const MAX_MS = 20000; // a whole question read aloud (12 s cut his questions)
const NO_SPEECH_MS = 5000;

export class Recorder {
  constructor() {
    this.active = false;
  }

  /**
   * Records until silence. Resolves with {wav, spoke} or rejects on mic errors.
   * @param {(level: number) => void} [onLevel] loudness 0..1 for the UI
   * @param {{maxMs?: number, silenceMs?: number|null, noSpeechMs?: number, worklet?: string, trim?: boolean,
   *   onReady?: () => void, onChunk?: (samples16k: Float32Array) => void, vad?: {push: Function, spoke: boolean, ended: boolean}}} [opts]
   *   silenceMs null: keep recording through pauses (a student reading) until stop() or maxMs.
   *   trim: return only the spoken part (ms = its length).
   *   onReady: the microphone is really open now (what he says from here is not lost).
   *   onChunk: the sound as it comes (16 kHz, ~85 ms pieces). vad: tells a voice from the class, and ends the sentence.
   */
  async record(onLevel, opts = {}) {
    const maxMs = opts.maxMs || MAX_MS;
    const silenceMs = opts.silenceMs === null ? Infinity : (opts.silenceMs || SILENCE_AFTER_SPEECH_MS);
    const noSpeechMs = opts.noSpeechMs || NO_SPEECH_MS;
    if (this.active) throw new Error('busy');
    this.active = true;
    let stream;
    let ctx;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, ...micChoice() } });
      ctx = earContext();
      await ctx.audioWorklet.addModule(opts.worklet || 'recorder-worklet.js');
      const src = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, 'khalfoun-recorder');
      const chunks = [];
      let spoke = false;
      let lastLoud = performance.now();
      let voice = 0; // his speaking level, smoothed
      const started = performance.now();
      const vad = opts.vad || null;
      let piece = []; let pieceLen = 0;
      const pass = () => {
        if (!pieceLen) return;
        const all = new Float32Array(pieceLen); let at = 0;
        for (const c of piece) { all.set(c, at); at += c.length; }
        piece = []; pieceLen = 0;
        const s16 = downsample(all, ctx.sampleRate, TARGET_RATE);
        vad?.push(s16);
        opts.onChunk?.(s16);
      };
      // (the limits below are looked at when sound comes: if it stops coming, this ends it)
      let clock;
      await new Promise((resolve) => {
        this.finish = resolve; clock = setTimeout(resolve, maxMs + (opts.afterMs ?? 1500));
        node.port.onmessage = (e) => {
          const chunk = e.data;
          chunks.push(chunk);
          const level = rms(chunk);
          if (onLevel) onLevel(Math.min(1, level * 12));
          const now = performance.now();
          // Quiet = below a fixed floor, or well below his own voice (a room with fans or pupils).
          const quiet = level <= SILENCE_RMS || (voice > 0 && level < voice * 0.3);
          if (!quiet) { spoke = true; lastLoud = now; voice = voice ? voice * 0.9 + level * 0.1 : level; }
          if (vad || opts.onChunk) { piece.push(chunk); pieceLen += chunk.length; if (pieceLen >= ctx.sampleRate * 0.085) pass(); }
          if (vad) { // the voice model hears when he stops, whatever the class does
            if (vad.ended || now - started > maxMs || (!vad.spoke && now - started > noSpeechMs)) { spoke = vad.spoke; resolve(); }
            return;
          }
          if ((spoke && now - lastLoud > silenceMs) || now - started > maxMs || (!spoke && now - started > noSpeechMs)) resolve();
        };
        src.connect(node);
        opts.onReady?.();
      });
      clearTimeout(clock);
      node.port.onmessage = null;
      src.disconnect();
      if (vad) spoke = vad.spoke;
      pass();
      // trim: keep only the spoken part (with a little air around it), for training clips.
      let keep = chunks;
      if (opts.trim && spoke) {
        const loud = chunks.map((c) => rms(c) > SILENCE_RMS);
        const first = loud.indexOf(true);
        const last = loud.lastIndexOf(true);
        const pad = Math.ceil((0.15 * ctx.sampleRate) / (chunks[0]?.length || 128));
        keep = chunks.slice(Math.max(0, first - pad), Math.min(chunks.length, last + 1 + pad));
      }
      const total = keep.reduce((n, c) => n + c.length, 0);
      const all = new Float32Array(total);
      let off = 0;
      for (const c of keep) { all.set(c, off); off += c.length; }
      const wav = encodeWav(downsample(all, ctx.sampleRate, TARGET_RATE), TARGET_RATE);
      return { wav, spoke, ms: (total / ctx.sampleRate) * 1000 };
    } finally {
      this.active = false;
      this.finish = null;
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (ctx) ctx.close().catch(() => {});
    }
  }

  /** Stops early (second press of the talk button). */
  stop() { if (this.finish) this.finish(); }
}
