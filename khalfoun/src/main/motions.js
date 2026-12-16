// Khalfoun 5.0 «آلاف الحركات»: the motion library on the teacher's PC (userData/motions).
// He points Khalfoun at a folder of motion files once (the free CMU library, Mixamo downloads, his
// own Blender exports...). Each file is retargeted to Khalfoun's body (core/mocap.js) and kept as a
// small clip; motions.json holds the names and Arabic search words. Nothing leaves the PC.
import { readdir, readFile, writeFile, mkdir, stat, rm } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { parseBvh, bvhSource, vrmaSource, retarget, motionTags, parseMotionIndex, searchMotions, motionId } from '../core/mocap.js';

export const MOTION_EXTS = Object.freeze(['.bvh', '.vrma']);
export const MAX_MOTION_FILES = 6000;
export const MAX_MOTION_BYTES = 25 * 1024 * 1024;

/** Every motion file and index text under a folder (depth-limited, no links followed). */
export async function findMotionFiles(dir, { depth = 6, max = MAX_MOTION_FILES } = {}) {
  const files = []; const indexes = [];
  const walk = async (d, left) => {
    if (left < 0 || files.length >= max) return;
    let list; try { list = await readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (files.length >= max) return;
      const p = join(d, e.name);
      if (e.isDirectory()) await walk(p, left - 1);
      else if (e.isFile()) {
        const x = extname(e.name).toLowerCase();
        if (MOTION_EXTS.includes(x)) files.push(p);
        else if (x === '.txt' && /index|desc|readme|list/i.test(e.name)) indexes.push(p);
      }
    }
  };
  await walk(dir, depth);
  return { files, indexes };
}

/**
 * @param {{dir: string, store: {read: () => Promise<any>, write: (v: any) => Promise<void>}, log?: Function}} o
 */
export function createMotionLibrary({ dir, store, log = () => {} }) {
  let index = null;
  const ready = () => (index ? Promise.resolve(index) : store.read().then((d) => (index = Array.isArray(d?.clips) ? d.clips : [])).catch(() => (index = [])));
  const save = () => store.write({ clips: index });
  let busy = false;

  /** Imports a folder: progress(done, total). Returns {ok, added, skipped, failed, count}. */
  async function importFolder(folder, { progress = () => {}, stop = () => false } = {}) {
    if (busy) return { ok: false, error: 'busy' };
    busy = true;
    try {
      await ready();
      await mkdir(dir, { recursive: true });
      const { files, indexes } = await findMotionFiles(folder);
      const desc = new Map();
      for (const t of indexes) for (const [k, v] of parseMotionIndex(await readFile(t, 'utf8').catch(() => ''))) desc.set(k, v);
      const have = new Set(index.map((c) => c.id));
      let added = 0; let skipped = 0; let failed = 0;
      for (const [i, f] of files.entries()) {
        if (stop()) break;
        if (i % 10 === 0) { progress(i, files.length); await new Promise((r) => setImmediate(r)); }
        const id = motionId(f);
        if (have.has(id)) { skipped += 1; continue; }
        try {
          const st = await stat(f);
          if (st.size > MAX_MOTION_BYTES) { failed += 1; continue; }
          const src = extname(f).toLowerCase() === '.vrma' ? vrmaSource(await readFile(f)) : bvhSource(parseBvh(await readFile(f, 'utf8')));
          const clip = retarget(src, { fps: 30, maxSeconds: 20 });
          if (!clip) { failed += 1; continue; }
          const name = basename(f, extname(f));
          const about = desc.get(name) || desc.get(name.replace(/^0+/, '')) || '';
          await writeFile(join(dir, `${id}.json`), JSON.stringify(clip));
          index.push({ id, name, about, tags: motionTags(`${name} ${basename(join(f, '..'))}`, about), seconds: Math.round(((clip.frames - 1) / clip.fps) * 10) / 10 });
          have.add(id); added += 1;
        } catch (err) {
          failed += 1; if (failed <= 5) log('motions: could not read', basename(f), String(err?.message || err));
        }
        if (added && added % 200 === 0) await save();
      }
      await save();
      progress(files.length, files.length);
      log(`motions: imported ${added}, skipped ${skipped}, failed ${failed}, total ${index.length}`);
      return { ok: true, added, skipped, failed, found: files.length, count: index.length };
    } finally { busy = false; }
  }

  return {
    importFolder,
    get busy() { return busy; },
    async count() { return (await ready()).length; },
    async search(text, limit = 8) { return searchMotions(await ready(), text, { limit }).map(({ id, name, about, seconds }) => ({ id, name, about, seconds })); },
    async get(id) {
      if (!/^[A-Za-z0-9_-]{1,60}$/.test(String(id || ''))) return null;
      try { return JSON.parse(await readFile(join(dir, `${id}.json`), 'utf8')); } catch { return null; }
    },
    async clear() { await ready(); index = []; await save(); await rm(dir, { recursive: true, force: true }).catch(() => {}); return true; },
  };
}
