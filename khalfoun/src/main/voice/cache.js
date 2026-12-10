// A small cache of Khalfoun's spoken audio on this computer (%APPDATA%\Khalfoun3\voice-cache):
// the same words in the same voice are played from disk, at once and identical every time.
// The least recently used files go first when it grows past its limits. Nothing leaves the PC.

import { readFile, writeFile, readdir, stat, unlink, utimes, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { waitingPhrases } from '../../core/waiting-phrases.js';

const KEY_RE = /^[a-f0-9]{16,64}$/;

/** Short things he says often, made ahead of time (the same text the page sends, see voice-text.js). */
export const COMMON_PHRASES = ['لحظة', 'ثواني بس', 'خلني أشوف', 'أبشر', 'حاضر', 'تم', 'وقفت.', 'من عيوني', 'أحسنت!', 'ممتاز!', ...waitingPhrases()];

export class VoiceCache {
  /** @param {string} dir @param {{maxFiles?: number, maxBytes?: number}} [opts] */
  constructor(dir, { maxFiles = 300, maxBytes = 40 * 1024 * 1024 } = {}) {
    this.dir = dir;
    this.maxFiles = maxFiles;
    this.maxBytes = maxBytes;
    this.ready = mkdir(dir, { recursive: true }).catch(() => {});
    this.writes = 0;
  }

  file(key) { return join(this.dir, `${key}.wav`); }

  /** @returns {Promise<Uint8Array|null>} */
  async get(key) {
    if (!KEY_RE.test(String(key))) return null;
    await this.ready;
    try {
      const data = await readFile(this.file(key));
      const now = new Date();
      utimes(this.file(key), now, now).catch(() => {}); // recently used: kept longer
      return new Uint8Array(data);
    } catch { return null; }
  }

  async put(key, bytes) {
    if (!KEY_RE.test(String(key)) || !bytes?.length) return false;
    await this.ready;
    try { await writeFile(this.file(key), bytes); } catch { return false; }
    this.writes += 1;
    if (this.writes % 10 === 1) await this.prune();
    return true;
  }

  /** Removes the least recently used files beyond the limits. */
  async prune() {
    let names;
    try { names = (await readdir(this.dir)).filter((n) => n.endsWith('.wav')); } catch { return 0; }
    const files = [];
    for (const n of names) {
      try { const s = await stat(join(this.dir, n)); files.push({ n, t: s.mtimeMs, size: s.size }); } catch { /* gone */ }
    }
    files.sort((a, b) => b.t - a.t);
    let total = 0; let removed = 0;
    for (const [i, f] of files.entries()) {
      total += f.size;
      if (i >= this.maxFiles || total > this.maxBytes) { await unlink(join(this.dir, f.n)).catch(() => {}); removed += 1; }
    }
    return removed;
  }
}
