// A small diagnostics log on the person's own computer (never sent anywhere):
// what Khalfoun heard, what he decided, how each action went, and any errors.
// It lets the person open it from the tray and share it when something does
// not work. The file is capped; the previous part is kept as .old.

import { appendFile, rename, stat, rm } from 'node:fs/promises';
import { join } from 'node:path';

const LIMIT = 512 * 1024;
const PAGE_PER_MINUTE = 20;

export class DiagLog {
  /** @param {string} dir */
  constructor(dir, name = 'khalfoun-log.txt', { now = () => Date.now() } = {}) {
    this.file = join(dir, name);
    this.queue = Promise.resolve();
    this.now = now;
    this.seen = new Map(); // page message kind -> { at, skipped }
    this.minute = { at: -Infinity, lines: 0, skipped: 0 };
  }

  /**
   * A message from the page. The same kind of message is written once a minute (with how many
   * were left out), and at most PAGE_PER_MINUTE page lines a minute: a page stuck repeating an
   * error must not push the whole log out of the file.
   */
  page(prefix, message) {
    const t = this.now();
    const text = String(message);
    const kind = text.replace(/"[^"]*"/g, '"…"').replace(/\d+(\.\d+)?/g, '#').slice(0, 200);
    if (t - this.minute.at >= 60_000) {
      if (this.minute.skipped) this.write(prefix, `(${this.minute.skipped} more page messages left out in the last minute)`);
      this.minute = { at: t, lines: 0, skipped: 0 };
    }
    const seen = this.seen.get(kind);
    if (seen && t - seen.at < 60_000) { seen.skipped += 1; return this.queue; }
    if (this.minute.lines >= PAGE_PER_MINUTE) { this.minute.skipped += 1; return this.queue; }
    this.minute.lines += 1;
    if (this.seen.size > 500) this.seen.clear();
    this.seen.set(kind, { at: t, skipped: 0 });
    return this.write(prefix, seen?.skipped ? `${text} (repeated ${seen.skipped} more times)` : text);
  }

  /** Adds one line; never throws. */
  write(...parts) {
    const text = parts.map((p) => (typeof p === 'string' ? p : safeJson(p))).join(' ').replace(/\s*\n\s*/g, ' ⏎ ').slice(0, 2000);
    const line = `${new Date().toISOString()} ${text}\n`;
    this.queue = this.queue.then(() => this.append(line)).catch(() => {});
    return this.queue;
  }

  /** «انسَ كل شي»: his sentences in the log go too. */
  clear() {
    this.queue = this.queue.then(async () => { for (const f of [this.file, `${this.file}.old`]) await rm(f, { force: true }); }).catch(() => {});
    return this.queue;
  }

  async append(line) {
    try {
      if ((await stat(this.file)).size > LIMIT) {
        await rm(`${this.file}.old`, { force: true });
        await rename(this.file, `${this.file}.old`);
      }
    } catch { /* no file yet */ }
    await appendFile(this.file, line, 'utf8');
  }
}

function safeJson(value) {
  try { return JSON.stringify(value); } catch { return String(value); }
}
