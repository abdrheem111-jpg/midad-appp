// Khalfoun 3.15: a neural voice detector on the teacher's computer (Silero VAD v5, MIT, ONNX,
// ~2 MB in assets/vad/). Tells a voice from a fan, a desk or a door, so a sentence can end
// ~450 ms after he really stops (core/turn-taking.js decides), and gives the barge-in check its
// per-frame speech probability. 16 kHz sound, 512-sample frames (32 ms), one WebAssembly thread.
// The ONNX runtime is passed in (the page's WebAssembly one, or Node's in the tests).

import { Endpointer } from '../core/turn-taking.js';

export const SILERO_FRAME = 512; // 32 ms at 16 kHz
const CONTEXT = 64; // the official wrapper feeds the last 64 samples of the previous frame first
/** Where the model is, relative to this file (served by the app:// protocol and the preview server). */
export const SILERO_URL = '../../assets/vad/silero_vad.onnx';

export class SileroVad {
  /**
   * @param {object} ort onnxruntime (web or node build)
   * @param {Uint8Array} bytes the model
   */
  static async create(ort, bytes) {
    const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    return new SileroVad(ort, session);
  }

  constructor(ort, session) {
    this.ort = ort;
    this.session = session;
    this.sr = new ort.Tensor('int64', BigInt64Array.from([16000n]), []);
    this.reset();
  }

  reset() {
    this.state = new this.ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
    this.context = new Float32Array(CONTEXT);
  }

  /**
   * The probability (0..1) that this 32 ms frame is a voice.
   * @param {Float32Array} frame SILERO_FRAME samples, -1..1
   */
  async prob(frame) {
    const x = new Float32Array(CONTEXT + SILERO_FRAME);
    x.set(this.context, 0);
    x.set(frame.subarray(0, SILERO_FRAME), CONTEXT);
    this.context = x.slice(x.length - CONTEXT);
    const out = await this.session.run({ input: new this.ort.Tensor('float32', x, [1, x.length]), state: this.state, sr: this.sr });
    this.state = out.stateN;
    return out.output.data[0];
  }
}

const rmsOf = (f) => { let s = 0; for (let i = 0; i < f.length; i += 1) s += f[i] * f[i]; return Math.sqrt(s / f.length); };
const RING = 24; // frames kept from before a sentence starts (pre-roll + the start itself)

/**
 * The voice detector as a stream: 16 kHz sound in (any chunk size), events out —
 * {type:'start'} and {type:'segment', samples (16 kHz), ms, voicedMs, silenceMs, cut} — plus
 * onFrame(prob, level) for every 32 ms frame (the barge-in check listens to it).
 */
export class NeuralVad {
  /**
   * @param {{model: {prob: (f: Float32Array) => Promise<number>, reset?: () => void}, onEvent?: Function,
   *   onFrame?: (prob: number, level: number) => void, endpointer?: object}} o
   */
  constructor(o) {
    this.model = o.model;
    this.onEvent = o.onEvent || (() => {});
    this.onFrame = o.onFrame || null;
    this.ep = new Endpointer(o.endpointer || {});
    this.stats = { frames: 0, ms: 0 };
    this.chain = Promise.resolve();
    this.gen = 0;
    this.clear();
  }

  clear() {
    this.pending = new Float32Array(0);
    this.ring = [];
    this.segment = null;
  }

  /** The room's own loudness level (the endpointer's gate). */
  get floor() { return this.ep.gate; }

  /** @param {Float32Array} samples 16 kHz, -1..1 */
  push(samples) {
    // fell behind by more than 8 s (the page was stuck): skip the backlog, never pile up work
    const back = this.pending.length > 16000 * 8 ? new Float32Array(0) : this.pending;
    const joined = new Float32Array(back.length + samples.length);
    joined.set(back, 0);
    joined.set(samples, back.length);
    this.pending = joined;
    const gen = this.gen;
    this.chain = this.chain.then(() => this.drain(gen)).catch(() => {});
    return this.chain;
  }

  async drain(gen) {
    while (gen === this.gen && this.pending.length >= SILERO_FRAME) {
      const frame = this.pending.slice(0, SILERO_FRAME);
      this.pending = this.pending.slice(SILERO_FRAME);
      const t0 = performance.now();
      const prob = await this.model.prob(frame);
      if (gen !== this.gen) return;
      this.stats.frames += 1;
      this.stats.ms += performance.now() - t0;
      const level = rmsOf(frame);
      this.ring.push(frame);
      if (this.ring.length > RING) this.ring.shift();
      if (this.segment) this.segment.push(frame);
      this.onFrame?.(prob, level);
      for (const ev of this.ep.push(prob, level)) {
        if (ev.type === 'start') { this.segment = this.ring.slice(-ev.preFrames); this.onEvent({ type: 'start' }); }
        if (ev.type === 'end') this.finish(ev);
      }
    }
  }

  finish(ev) {
    const frames = this.segment || [];
    this.segment = null;
    const samples = new Float32Array(frames.length * SILERO_FRAME);
    frames.forEach((f, i) => samples.set(f, i * SILERO_FRAME));
    this.onEvent({ type: 'segment', samples, ms: Math.round((samples.length / 16000) * 1000), voicedMs: ev.voicedMs, silenceMs: ev.silenceMs, cut: ev.cut });
  }

  /** Start the current sentence again from the last moment (what came before was his own echo). */
  restart() {
    const gen = this.gen;
    this.chain = this.chain.then(() => {
      if (gen !== this.gen) return;
      const r = this.ep.restart();
      if (r) { this.segment = this.ring.slice(-r.preFrames); this.onEvent({ type: 'start' }); }
    });
    return this.chain;
  }

  /** The words so far end hanging: wait this much longer before ending the sentence. */
  extend(ms) { this.ep.extend(ms); }

  /** Forget everything (paused, the microphone changed). Work in flight is dropped. */
  reset() {
    this.gen += 1;
    this.model.reset?.();
    this.ep.reset();
    this.clear();
  }

  /** Resolves once all the sound pushed so far has been looked at. */
  idle() { return this.chain; }
}

/**
 * 5.16: for the microphone button — one sentence, over when he really stopped (a longer wait than the
 * always-on listener: he pressed to say something), however loud the class is.
 * @param {{prob: Function, reset?: Function}} model a voice model of its own (it keeps a state)
 */
export function pressVad(model, { endMs = 900, minMs = 200 } = {}) {
  const v = { spoke: false, ended: false };
  const n = new NeuralVad({ model, endpointer: { endMs }, onEvent: (ev) => {
    if (ev.type === 'start') v.spoke = true;
    else if (ev.voicedMs >= minMs) v.ended = true;
    else v.spoke = false; // a knock: still waiting for him
  } });
  return Object.assign(v, { push: (s) => n.push(s), extend: (ms) => n.extend(ms), idle: () => n.idle() });
}
