// 5.7 «ذاكرة الكلام» on disk: %APPDATA%\Khalfoun3\voice-phrases.json (core/phrase-memory.js has the
// logic). Ready at once; what was saved before is added when the file has been read. Saved a little
// after a change, never on every sentence. Nothing leaves the PC.

import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createPhraseMemory } from '../../core/phrase-memory.js';

/**
 * @param {string} file
 * @param {{saveMs?: number, now?: () => number, log?: Function}} [o]
 */
export function openPhraseMemory(file, { saveMs = 30000, now = Date.now, log = () => {} } = {}) {
  const mem = createPhraseMemory({ now });
  let timer = null;
  const loaded = readFile(file, 'utf8').then((t) => { mem.load(JSON.parse(t)); }).catch(() => {}); // first time, or a broken file: start again

  async function save() {
    if (timer) { clearTimeout(timer); timer = null; }
    await loaded;
    if (!mem.dirty()) return false;
    try {
      await mkdir(dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      await writeFile(tmp, JSON.stringify(mem.toJSON()));
      await rename(tmp, file);
      return true;
    } catch (err) { log('phrase memory: not saved', String(err?.message || err)); return false; }
  }

  const record = mem.record;
  return Object.assign(mem, {
    record(text) {
      const n = record(text);
      if (n && !timer) { timer = setTimeout(() => { save().catch(() => {}); }, saveMs); timer.unref?.(); }
      return n;
    },
    loaded,
    save,
  });
}
