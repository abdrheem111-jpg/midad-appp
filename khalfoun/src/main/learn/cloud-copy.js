// 5.13: a copy of what Khalfoon learned in the teacher's own OneDrive folder (he chose OneDrive). Windows
// itself takes the folder to his account and to his other PC: no key, no server, no sign-in here. Each PC
// writes one file of its own, so two never write over each other, and joins what the others wrote.
// What goes: lesson answers, ways of explaining, his style, his orders. Never: pupils' names and marks, his
// voice, the screen (the learner keeps them out; core/approval-record.js says so to the ministry).
// The school's OneDrive (OneDriveCommercial) is not used: it belongs to the school, he said his own.

import { mkdir, open, readFile, readdir, rename, stat, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const FOLDER = 'Khalfoun';
const MINE = /^khalfoun-([a-z0-9]{4,16})\.json$/;
const MAX = 8e6;
const ABOUT = 'هذي ذاكرة خلفون: أجوبة الدروس اللي تعلمها، وطرق الشرح، وأسلوبك، وأوامرك.\r\nما فيها أسماء طلاب ولا درجات ولا صوت.\r\nلا تمسح المجلد إذا تبا خلفون يتذكر على جهاز ثاني.\r\n';

/** His own OneDrive's folder on this PC. @returns {{dir: string|null, why?: 'none'|'work_only'}} */
export function oneDriveFolder(env = process.env, exists = existsSync) {
  const own = env.OneDriveConsumer; const work = env.OneDriveCommercial; const any = env.OneDrive;
  if (own && exists(own)) return { dir: own };
  if (any && any !== work && exists(any)) return { dir: any };
  return { dir: null, why: work && exists(work) ? 'work_only' : 'none' };
}

async function writeWhole(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  const f = await open(tmp, 'w');
  try { await f.writeFile(text, 'utf8'); await f.sync().catch(() => {}); } finally { await f.close(); }
  try { await rename(tmp, file); } catch (err) { await unlink(tmp).catch(() => {}); throw err; }
}

/** @param {{folder?: () => {dir: string|null, why?: string}, dev: string, log?: Function, waitMs?: number, write?: Function, now?: () => number}} o dev: this PC's short random name */
export function createCloudCopy({ folder = oneDriveFolder, dev, log = () => {}, waitMs = 60000, write = writeWhole, now = Date.now }) {
  let last = null; let timer = null; let at = 0; let why = null; let broke = null; const seen = new Map(); let queue = Promise.resolve(); let said = '';
  const place = () => { const f = folder(); why = f.dir ? null : f.why || 'none'; return f.dir ? join(f.dir, FOLDER) : null; };
  const tell = (t) => { if (t !== said) { said = t; log('onedrive', t); } };
  async function flush() {
    clearTimeout(timer); timer = null;
    const data = last; last = null; if (!data) return queue;
    queue = queue.then(async () => {
      const dir = place(); if (!dir) { tell(why === 'work_only' ? 'only the school account is here: not used' : 'no OneDrive on this PC'); return; }
      try {
        await mkdir(dir, { recursive: true });
        const note = join(dir, 'اقرأني.txt'); if (!existsSync(note)) await writeWhole(note, ABOUT).catch(() => {});
        await write(join(dir, `khalfoun-${dev}.json`), JSON.stringify({ ...data, dev, savedAt: now() }));
        at = now(); broke = null; tell('copy saved');
      } catch (err) { broke = ['ENOSPC', 'EDQUOT'].includes(err?.code) ? 'full' : 'failed'; tell(`copy failed: ${err?.code || err?.message}`); }
    });
    return queue;
  }
  return {
    push(data) { last = data; if (!timer) { timer = setTimeout(() => { flush().catch(() => {}); }, waitMs); timer.unref?.(); } },
    flush,
    /** What the other PCs wrote since the last time. */
    async pull() {
      const dir = place(); if (!dir) return [];
      const out = [];
      for (const n of await readdir(dir).catch(() => [])) {
        const id = MINE.exec(n)?.[1]; if (!id || id === dev) continue;
        try {
          const s = await stat(join(dir, n)); if (s.size > MAX || seen.get(n) === s.mtimeMs) continue;
          const x = JSON.parse(await readFile(join(dir, n), 'utf8'));
          if (x && typeof x === 'object' && !Array.isArray(x) && x.v === 1) { seen.set(n, s.mtimeMs); out.push(x); }
        } catch { /* still coming down, or not his: next time */ }
      }
      return out;
    },
    state: () => { const dir = place(); return { on: Boolean(dir), ...(why || broke ? { why: why || broke } : {}), at }; },
  };
}
