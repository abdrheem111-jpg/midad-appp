// Small JSON file store with atomic writes (write to a temp file, then rename)
// so a crash or power cut never leaves a half-written file.
//
// The teacher's memory (students, timetable, lessons) must never be lost silently:
// - a broken file is kept aside (name.corrupt-<time>.json) and the last good backup is loaded;
// - a backup (name.bak) is refreshed at most once a day, from a file that was read correctly,
//   and daily copies are kept for a week (name.bak-YYYY-MM-DD).

import { mkdir, open, readFile, rename, copyFile, readdir, unlink } from 'node:fs/promises';
import { dirname, join, basename } from 'node:path';

const KEEP_DAYS = 7;

export class JsonStore {
  /**
   * @param {string} dir folder (normally app.getPath('userData'))
   * @param {string} name file name, e.g. "memory.json"
   * @param {object} fallback value used when the file is missing or broken
   * @param {{log?: (...a: any[]) => void, failed?: (err: Error) => void, backups?: boolean, today?: () => string}} [opts]
   */
  constructor(dir, name, fallback, opts = {}) {
    this.file = join(dir, name);
    this.fallback = fallback;
    this.queue = Promise.resolve();
    this.log = opts.log || ((...a) => console.error(...a));
    this.backups = opts.backups !== false;
    this.failed = opts.failed;
    this.today = opts.today || (() => new Date().toISOString().slice(0, 10));
    this.goodRead = false; // the file on disk was read correctly (only then is it copied as a backup)
    this.backedUp = '';
  }

  static parse(text) {
    const data = JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  }

  /** Two at once share one reading (a damaged file is put back once). */
  async read() {
    if (this.reading) return structuredClone(await this.reading);
    this.reading = this.readFile();
    try { return await this.reading; } finally { this.reading = null; }
  }

  async readFile() {
    let text;
    for (let i = 0; text === undefined; i += 1) {
      try { text = await readFile(this.file, 'utf8'); } catch (err) {
        if (err.code === 'ENOENT') return structuredClone(this.fallback); // first time
        if (i < 5) { await new Promise((r) => setTimeout(r, 200)); continue; } // another program holds it shut (an antivirus, a sync tool)
        this.log(`storage: ${basename(this.file)} could not be read (${err.code})`);
        this.unread = true; // it may be whole: the next save keeps it aside, and never writes over it
        return (await this.fromBackup()) || structuredClone(this.fallback);
      }
    }
    try {
      const data = JsonStore.parse(text);
      if (data) { this.goodRead = true; return data; }
      throw new Error('not an object');
    } catch (err) {
      // broken: keep it for a human, and come back from the backup (never start from nothing silently)
      const aside = `${this.file.replace(/\.json$/, '')}.corrupt-${Date.now()}.json`;
      await rename(this.file, aside).catch(() => {});
      this.log(`storage: ${basename(this.file)} was damaged (${err.message}); kept as ${basename(aside)}`);
      const data = await this.fromBackup();
      if (!data) return structuredClone(this.fallback);
      // back on the disk too: the next read, and the next start, find it
      await copyFile(join(dirname(this.file), this.restoredFrom), this.file).then(() => { this.goodRead = true; }, () => {});
      return data;
    }
  }

  /** The newest backup that can be read, or null. */
  async fromBackup() {
    for (const bak of await this.backupFiles()) {
      try {
        const data = JsonStore.parse(await readFile(bak, 'utf8'));
        if (data) { this.log(`storage: restored ${basename(this.file)} from ${basename(bak)}`); this.restoredFrom = basename(bak); return data; }
      } catch { /* try the next one */ }
    }
    this.log(`storage: no backup of ${basename(this.file)} could be read; starting fresh`);
    return null;
  }

  /** Backups, newest first: name.bak, then the daily copies. */
  async backupFiles() {
    const dir = dirname(this.file); const base = basename(this.file);
    let daily = [];
    try { daily = (await readdir(dir)).filter((f) => f.startsWith(`${base}.bak-`)).sort().reverse().map((f) => join(dir, f)); } catch { /* none */ }
    return [`${this.file}.bak`, ...daily];
  }

  /** Once a day, before the first save: the good file becomes the backup, and old daily copies go. */
  async backup() {
    const day = this.today();
    if (!this.backups || !this.goodRead || this.backedUp === day) return;
    this.backedUp = day;
    try {
      await copyFile(this.file, `${this.file}.bak`);
      await copyFile(this.file, `${this.file}.bak-${day}`);
      const dir = dirname(this.file); const base = basename(this.file);
      const daily = (await readdir(dir)).filter((f) => f.startsWith(`${base}.bak-`)).sort();
      for (const f of daily.slice(0, Math.max(0, daily.length - KEEP_DAYS))) await unlink(join(dir, f)).catch(() => {});
    } catch (err) { this.log(`storage: backup of ${basename(this.file)} failed: ${err.message}`); }
  }

  /** He asked to forget (or to lock) what is in here: the older copies beside the file go too; today's next save makes a new one. */
  dropBackups() {
    this.queue = this.queue.then(async () => {
      const dir = dirname(this.file); const name = basename(this.file); const stem = `${name.replace(/\.json$/, '')}.`;
      for (const f of await readdir(dir).catch(() => [])) {
        if (f.startsWith(`${name}.bak`) || (f.startsWith(stem) && /^(?:corrupt|unread)-\d+\.json$/.test(f.slice(stem.length)))) await unlink(join(dir, f)).catch(() => {});
      }
      this.backedUp = '';
    });
    return this.queue;
  }

  /** Writes are serialized so two saves never interleave. @returns {Promise<boolean>} false: it is not on the disk (SHELL-10) */
  write(data) {
    this.queue = this.queue.then(async () => {
      await mkdir(dirname(this.file), { recursive: true });
      await this.backup();
      if (this.unread) { this.unread = false; await rename(this.file, `${this.file.replace(/\.json$/, '')}.unread-${Date.now()}.json`).catch(() => {}); }
      const tmp = `${this.file}.${process.pid}.tmp`;
      const f = await open(tmp, 'w');
      try { await f.writeFile(JSON.stringify(data, null, 2), 'utf8'); await f.sync(); } finally { await f.close(); } // on the disk before it takes the old one's place (a power cut left zeros)
      await rename(tmp, this.file);
      this.goodRead = true; // what is on disk now is ours, and good
      return true;
    }).catch((err) => {
      this.log(`Could not save ${this.file}:`, err?.message || err);
      this.failed?.(err);
      return false;
    });
    return this.queue;
  }
}
