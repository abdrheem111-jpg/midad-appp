// 3.39 «بصمة صوتك» and «قفل على صوت المنادي»: the decisions, kept in code.
//  - بصمة صوتك: from the teacher's own recording (the one in «صوتي»), Khalfoun keeps a voice
//    print — a list of numbers, not a recording. When it is on, a sensitive step asked by voice
//    (send, delete, submit, save grades) only goes ahead if the voice was his.
//  - قفل على صوت المنادي: after «يا خلفون», for a short while Khalfoun listens to the one who
//    called him; another voice in the room (a student shouting a command) is not taken as one.
// The numbers come from a speaker-embedding model on the PC (CAM++ by 3D-Speaker, Apache-2.0,
// run by sherpa-onnx). Everything stays on the computer.

export const OWNER_THRESHOLD = 0.5; // same speaker above this (CAM++ cosine; about 1% false accept on VoxCeleb)
export const CALLER_THRESHOLD = 0.4; // looser: the same person a few seconds later, same mic
export const LOCK_MS = 20000; // the caller's lock lasts this long after the last sentence of theirs
export const FRESH_MS = 60000; // a voice check is about the command of the last minute only

export function cosine(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return 0;
  let dot = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i += 1) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** The mean of several unit-length vectors (the print from several pieces of the recording). */
export function meanVector(list) {
  const vs = (list || []).filter((v) => v && v.length);
  if (!vs.length) return null;
  const n = vs[0].length;
  const out = new Array(n).fill(0);
  for (const v of vs) {
    if (v.length !== n) return null;
    let norm = 0; for (const x of v) norm += x * x;
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < n; i += 1) out[i] += v[i] / norm;
  }
  return out.map((x) => Math.round((x / vs.length) * 1e6) / 1e6);
}

/** 16-bit PCM bytes → float samples (−1…1). */
export function pcm16ToFloat(pcm) {
  const n = Math.floor(pcm.length / 2);
  const v = new DataView(pcm.buffer, pcm.byteOffset, n * 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = v.getInt16(i * 2, true) / 32768;
  return out;
}

/** Cuts a long recording into pieces of `seconds` (skipping almost-silent ones), at most `max`. */
export function pieces(samples, rate, seconds = 4, max = 8) {
  const len = Math.round(rate * seconds);
  const out = [];
  for (let at = 0; at + len <= samples.length && out.length < max; at += len) {
    const p = samples.subarray(at, at + len);
    let sum = 0; for (let i = 0; i < p.length; i += 8) sum += p[i] * p[i];
    if (Math.sqrt(sum / (p.length / 8)) > 0.01) out.push(p);
  }
  return out;
}

export class VoiceGate {
  /** @param {{owner?: number[]|null, ownerOn?: boolean, lockOn?: boolean}} data */
  constructor(data = {}) {
    this.owner = Array.isArray(data.owner) && data.owner.length ? data.owner : null;
    this.ownerOn = data.ownerOn === true;
    this.lockOn = data.lockOn === true;
    this.lock = null; // {vec, until}
    this.last = null; // {at, owner: bool|null, ownerScore, via}
  }

  toJSON() { return { owner: this.owner, ownerOn: this.ownerOn, lockOn: this.lockOn }; }

  setOwner(vec) { this.owner = vec && vec.length ? Array.from(vec) : null; return Boolean(this.owner); }
  forget() { this.owner = null; this.ownerOn = false; }

  /** «يا خلفون» was heard in this voice: lock to it. */
  called(vec, at) { if (vec?.length) this.lock = { vec: Array.from(vec), until: at + LOCK_MS }; }

  /**
   * A spoken sentence's voice. Returns whether it is the owner's (null when no print or off) and
   * whether it is the caller's (null when no lock is running). A caller's sentence keeps the lock alive.
   */
  heard(vec, at) {
    const ownerScore = this.owner ? cosine(vec, this.owner) : null;
    const owner = this.ownerOn && this.owner ? ownerScore >= OWNER_THRESHOLD : null;
    let caller = null;
    let callerScore = null;
    if (this.lockOn && this.lock && at <= this.lock.until) {
      callerScore = cosine(vec, this.lock.vec);
      caller = callerScore >= CALLER_THRESHOLD;
      if (caller) this.lock.until = at + LOCK_MS;
    }
    this.last = { at, owner, ownerScore, via: 'voice' };
    return { owner, ownerScore, caller, callerScore };
  }

  /** A spoken command whose voice could not be read: with the print on, it is not taken as his. */
  unknown(at) { this.last = { at, owner: this.ownerOn && this.owner ? false : null, ownerScore: null, via: 'voice' }; }

  /** A typed command (keyboard, his phone): not a voice to check. */
  typed(at) { this.last = { at, owner: null, ownerScore: null, via: 'typed' }; }

  /**
   * May a sensitive step go ahead now? Only the last minute's spoken command is judged; a typed
   * one (keyboard, his signed phone) is his. Off, or no print → yes.
   */
  allowSensitive(at) {
    if (!this.ownerOn || !this.owner) return { ok: true };
    const l = this.last;
    if (!l || at - l.at > FRESH_MS || l.via !== 'voice' || l.owner !== false) return { ok: true };
    return { ok: false, say: 'هالأمر حساس، وما ينفذ إلا بصوتك أنت يا أستاذ (أو اكتبه من جهازك).' };
  }
}
