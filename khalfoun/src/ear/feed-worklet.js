// Khalfoun 5.16: plays the sentence into the sound track Chrome listens to. The sound waits (hold)
// until Chrome's recogniser is really listening, so the first word is not lost; what piled up
// meanwhile is caught up by skipping its silent bits, never its words.
const QUIET = 0.0025; // RMS of a 128-sample block with nothing in it
const BEHIND = 1600; // 0.1 s: only when further behind than this is silence skipped

class KhalfounFeed extends AudioWorkletProcessor {
  constructor() {
    super();
    this.clear();
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m instanceof Float32Array) { this.queue.push(m); this.size += m.length; }
      else if (m === 'hold') { this.clear(); }
      else if (m === 'go') this.going = true;
      else if (m === 'wait') this.going = false; // Chrome starts listening again: nothing is played to nobody
      else if (m === 'drain') this.draining = true;
    };
  }

  clear() { this.queue = []; this.size = 0; this.at = 0; this.going = false; this.draining = false; }

  /** The next 128 samples, or what is left of them. */
  take(n) {
    const out = new Float32Array(n);
    let filled = 0;
    while (filled < n && this.queue.length) {
      const head = this.queue[0];
      const some = Math.min(head.length - this.at, n - filled);
      out.set(head.subarray(this.at, this.at + some), filled);
      filled += some; this.at += some; this.size -= some;
      if (this.at >= head.length) { this.queue.shift(); this.at = 0; }
    }
    return out;
  }

  process(_inputs, outputs) {
    const ch = outputs[0][0];
    if (!this.going) return true;
    if (this.size > 0) {
      let block = this.take(ch.length);
      while (this.size > BEHIND) {
        let s = 0; for (const v of block) s += v * v;
        if (Math.sqrt(s / block.length) > QUIET) break;
        block = this.take(ch.length);
      }
      ch.set(block);
    }
    if (this.draining && this.size <= 0) { this.draining = false; this.port.postMessage('empty'); }
    return true;
  }
}
registerProcessor('khalfoun-feed', KhalfounFeed);
