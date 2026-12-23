// 3.22: clean joins between the pieces of one reply. Every cloud piece comes with its own
// silence at the start and the end, different each time, and starts or stops on a sample that
// is not zero (a click). Played back to back that sounds like stuttering: sometimes a rush,
// sometimes a hole, sometimes a tick. So each piece is trimmed to its sound, given a tiny fade
// at both ends, and followed by one even pause chosen from its last punctuation mark.
// Pure numbers, no audio API: the page applies it to the decoded samples.

/**
 * Where the sound starts and ends in a piece (sample indexes), keeping a short margin so no
 * breath or soft first letter is cut.
 * @param {Float32Array|number[]} samples one channel
 * @param {number} rate samples per second
 * @param {{threshold?: number, keepMs?: number}} [o]
 * @returns {{start: number, end: number}} end is exclusive; start === end when it is all silence
 */
export function soundBounds(samples, rate, { threshold = 0.004, keepMs = 45 } = {}) {
  const n = samples?.length || 0;
  if (!n) return { start: 0, end: 0 };
  let first = -1;
  for (let i = 0; i < n; i += 1) if (Math.abs(samples[i]) > threshold) { first = i; break; }
  if (first < 0) return { start: 0, end: 0 };
  let last = first;
  for (let i = n - 1; i > first; i -= 1) if (Math.abs(samples[i]) > threshold) { last = i; break; }
  const keep = Math.round((Math.max(0, keepMs) / 1000) * rate);
  return { start: Math.max(0, first - keep), end: Math.min(n, last + 1 + keep) };
}

/**
 * A short linear fade in and out, in place (no click at the joins or when he is stopped).
 * @param {Float32Array|number[]} samples
 * @param {number} rate
 * @param {number} [ms]
 */
export function fadeEdges(samples, rate, ms = 6) {
  const n = samples?.length || 0;
  const k = Math.min(Math.floor(n / 2), Math.round((ms / 1000) * rate));
  for (let i = 0; i < k; i += 1) {
    const g = i / k;
    samples[i] *= g;
    samples[n - 1 - i] *= g;
  }
  return samples;
}

/**
 * The pause after a piece, from how its text ends: a full stop or a question is a breath, a
 * comma a short rest, anything else (a piece cut for length) almost none. 5.17: the same pause after
 * every sentence is a machine's: a real question is left hanging a little, and a long sentence is
 * followed by a fuller breath.
 * @param {string} text
 * @returns {number} seconds
 */
export function gapAfter(text) {
  const t = String(text || '').replace(/[\s‏‎]+$/u, '');
  if (!t) return 0.05;
  if (/[.!?؟…]$/u.test(t)) {
    const last = t.split(/(?<=[.!?؟…])\s+/u).pop();
    if (/[?؟]$/u.test(t)) return last.split(/\s+/).length >= 3 ? 0.38 : 0.24; // «صح؟» is quick, «كم يطلع الجواب؟» waits
    return last.length > 70 ? 0.34 : 0.24;
  }
  if (/[،,؛;:]$/u.test(t)) return 0.13;
  return 0.05;
}
