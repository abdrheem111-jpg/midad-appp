// 5.17: every piece of a reply at the same loudness. Audar sets each piece by its loudest single
// moment, so a sentence with one sharp «!» came out quieter than its neighbours, and a reply
// breathed up and down between sentences: one of the things that gives a machine away. The level of
// the speech itself is evened instead, with the quiet ends trimmed, as the voice on this PC already does.
import { tidySamples, floatToPcm16 } from './local-voice.js';
import { pcmToWav } from './providers.js';

/** Reads a 16-bit PCM WAV: its samples (mono, −1…1) and rate, or null for anything else. */
export function readWav16(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (b.length < 44) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let rate = 0; let channels = 0; let at = 12;
  while (at + 8 <= b.length) {
    const id = tag(at); const size = v.getUint32(at + 4, true); const start = at + 8;
    if (id === 'fmt ') {
      if (v.getUint16(start, true) !== 1 || v.getUint16(start + 14, true) !== 16) return null;
      channels = v.getUint16(start + 2, true); rate = v.getUint32(start + 4, true);
    } else if (id === 'data') {
      if (!rate || !channels) return null;
      const n = Math.floor(Math.min(size, b.length - start) / 2 / channels); // a streamed WAV may give no real size
      const out = new Float32Array(n);
      for (let i = 0; i < n; i += 1) {
        let s = 0;
        for (let c = 0; c < channels; c += 1) s += v.getInt16(start + (i * channels + c) * 2, true);
        out[i] = s / channels / 32768;
      }
      return { samples: out, rate };
    }
    at = start + size + (size % 2);
  }
  return null;
}

/** The same piece at the usual loudness; what cannot be read is returned as it came. */
export function levelWav(bytes) {
  const w = readWav16(bytes);
  if (!w || !w.samples.length) return bytes;
  const tidy = tidySamples(w.samples, w.rate);
  return tidy.length ? pcmToWav(floatToPcm16(tidy), w.rate) : bytes;
}
