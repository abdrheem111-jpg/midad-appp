// Audio worklet: forwards raw microphone samples to the page.
class KhalfounRecorder extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor('khalfoun-recorder', KhalfounRecorder);

// Khalfoun 3.15: the always-on listener takes ~32 ms batches (one voice-model frame at 16 kHz)
// instead of a message every 128 samples: far fewer wake-ups for the page.
class KhalfounListener extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.round(sampleRate * 0.032);
    this.buf = new Float32Array(this.size);
    this.len = 0;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    let i = 0;
    while (i < channel.length) {
      const take = Math.min(channel.length - i, this.size - this.len);
      this.buf.set(channel.subarray(i, i + take), this.len);
      this.len += take; i += take;
      if (this.len === this.size) { this.port.postMessage(this.buf.slice(0)); this.len = 0; }
    }
    return true;
  }
}
registerProcessor('khalfoun-listener', KhalfounListener);
