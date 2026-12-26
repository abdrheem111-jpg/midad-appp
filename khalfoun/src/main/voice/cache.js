// A small cache of Khalfoun's spoken audio on this computer (%APPDATA%\Khalfoun3\voice-cache):
// the same words in the same voice are played from disk, at once and identical every time.
// The least recently used files go first when it grows past its limits. Nothing leaves the PC.

import { readFile, writeFile, readdir, rename, stat, unlink, utimes, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { waitingPhrases } from '../../core/waiting-phrases.js';

const KEY_RE = /^[a-f0-9]{16,64}$/;

/** Short things he says often, made ahead of time (the same text the page sends, see voice-text.js). */
export const COMMON_PHRASES = ['لحظة', 'ثواني بس', 'خلني أشوف', 'أبشر', 'حاضر', 'تم', 'وقفت.', 'من عيوني', 'أحسنت!', 'ممتاز!', ...waitingPhrases()];

/** A sound cut while it was written (the disk full, the PC switched off): empty, or a WAV shorter than its own header says. */
function cutShort(data) {
  if (!data.length) return true;
  if (data.length < 12 || data.toString('latin1', 0, 4) !== 'RIFF') return false;
  const says = data.readUInt32LE(4) + 8;
  return says > data.length + 64 && says < 0x40000000; // (a header written before the length was known says a huge number)
}

export class VoiceCache {
  /** @param {string} dir @param {{maxFiles?: number, maxBytes?: number}} [opts] */
  // 5.7: room for the sentences he says often in a local voice (Audar's are WAV, ~50 KB a second)
  constructor(dir, { maxFiles = 1200, maxBytes = 250 * 1024 * 1024 } = {}) {
    this.dir = dir;
    this.maxFiles = maxFiles;
    this.maxBytes = maxBytes;
    this.kept = new Set(); // 5.7 «ذاكرة الكلام»: his frequent sentences, never pruned while they stay frequent
    this.ready = mkdir(dir, { recursive: true }).catch(() => {});
    this.writes = 0;
  }

  file(key) { return join(this.dir, `${key}.wav`); }

  /**
   * 5.7: the keys of his frequent sentences (kept through pruning; replaces the earlier list).
   * 5.9: lists by name, so a studied lesson's lines («study») and the frequent ones («phrases») are
   * kept side by side; each name replaces only its own list.
   */
  keep(keys, group = 'phrases') {
    this.groups ||= new Map();
    this.groups.set(String(group), [...(keys || [])].filter((k) => KEY_RE.test(String(k))).slice(0, group === 'phrases' ? 600 : 1500));
    this.kept = new Set([...this.groups.values()].flat());
  }

  /** True when this audio is on disk (no reading). */
  async has(key) {
    if (!KEY_RE.test(String(key))) return false;
    await this.ready;
    try { return (await stat(this.file(key))).size > 0; } catch { return false; }
  }

  /** @returns {Promise<Uint8Array|null>} */
  async get(key) {
    if (!KEY_RE.test(String(key))) return null;
    await this.ready;
    try {
      const data = await readFile(this.file(key));
      if (cutShort(data)) { await unlink(this.file(key)).catch(() => {}); return null; } // made again
      const now = new Date();
      utimes(this.file(key), now, now).catch(() => {}); // recently used: kept longer
      return new Uint8Array(data);
    } catch { return null; }
  }

  async put(key, bytes) {
    if (!KEY_RE.test(String(key)) || !bytes?.length) return false;
    await this.ready;
    this.writes += 1;
    // written aside, then put in its place whole
    const aside = join(this.dir, `${key}.${process.pid}-${this.writes}.tmp`);
    try { await writeFile(aside, bytes); await rename(aside, this.file(key)); } catch { await unlink(aside).catch(() => {}); return false; }
    if (this.writes % 10 === 1) await this.prune();
    return true;
  }

  /** Removes the least recently used files beyond the limits. */
  async prune() {
    let names;
    try { names = await readdir(this.dir); } catch { return 0; }
    for (const n of names) if (n.endsWith('.tmp') && !n.includes(`.${process.pid}-`)) await unlink(join(this.dir, n)).catch(() => {}); // left by a run that was cut
    names = names.filter((n) => n.endsWith('.wav'));
    const files = [];
    for (const n of names) {
      try { const s = await stat(join(this.dir, n)); files.push({ n, t: s.mtimeMs, size: s.size }); } catch { /* gone */ }
    }
    // the kept ones count first, then the most recently used
    files.sort((a, b) => (this.kept.has(b.n.slice(0, -4)) - this.kept.has(a.n.slice(0, -4))) || (b.t - a.t));
    let total = 0; let removed = 0;
    for (const [i, f] of files.entries()) {
      total += f.size;
      if (i >= this.maxFiles || total > this.maxBytes) { await unlink(join(this.dir, f.n)).catch(() => {}); removed += 1; }
    }
    return removed;
  }
}
