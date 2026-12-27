// Finding the teacher's own files by what he calls them («البي دي إف حق الصف العاشر», «درس
// الكسور») and opening one. Only inside his Desktop, Documents and Downloads folders, only
// documents, pictures and videos — never a program, a script or a shortcut.

import { readdir, stat, realpath, rename, cp } from 'node:fs/promises';
import { join, extname, basename, dirname, relative, isAbsolute, resolve } from 'node:path';
import { normalize } from '../../core/arabic.js';

import { OPENABLE } from '../../core/openable.js';
import { freeName } from './organize.js';
export { OPENABLE };

const KINDS = {
  pdf: ['.pdf'], word: ['.docx', '.doc', '.rtf', '.odt'], powerpoint: ['.pptx', '.ppt', '.ppsx', '.odp'],
  excel: ['.xlsx', '.xls', '.csv', '.ods'], picture: ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp'], video: ['.mp4', '.wmv', '.avi', '.mkv'],
};

// «الصف العاشر» and «الصف 10» should find each other.
const ORDINALS = [['الحادي عشر', '11'], ['الثاني عشر', '12'], ['الاول', '1'], ['الثاني', '2'], ['الثالث', '3'], ['الرابع', '4'], ['الخامس', '5'],
  ['السادس', '6'], ['السابع', '7'], ['الثامن', '8'], ['التاسع', '9'], ['العاشر', '10']].map(([w, n]) => [normalize(w), n]);
// «سابع», «السابعة» and ٧ are the same class
const BARE = new Map(ORDINALS.filter(([w]) => !w.includes(' ')).map(([w, n]) => [w.replace(/^ال/, ''), n]));
const STOP = new Set(['ملف', 'الملف', 'حق', 'حقت', 'مال', 'مع', 'في', 'من', 'على', 'اللي', 'هذا', 'ذا', 'افتح', 'لي', 'pdf', 'بي', 'دي', 'اف', 'ال']);

function words(text) {
  let t = ` ${normalize(String(text || '').replace(/[_\-.()[\]]+/g, ' '))} `;
  for (const [w, n] of ORDINALS) t = t.split(` ${w} `).join(` ${n} `);
  return t.split(/\s+/).filter((w) => w && !STOP.has(w)).map((w) => BARE.get(w) || BARE.get(w.replace(/^ال/, '').replace(/ه$/, '')) || w.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}
/** Every word he said is in the name: half of them are enough to show a file, never to move one alone («السابع» is not «الثامن»). */
const allSaid = (query, name) => {
  const q = words(query);
  // («سابع أ» is «الصف السابع» too, «الدرس ٧» is not)
  const bareClass = () => words(basename(name, extname(name))).every((x) => x.length <= 2 || x === 'صف' || q.includes(x) || q.includes(`ال${x}`));
  return q.every((w) => matchScore(w, name) > 0 || (/^(?:ال)?صف$/.test(w) && bareClass()));
};

/** How well a file name matches what was said (0 = not at all). */
export function matchScore(query, fileName) {
  const q = words(query);
  if (!q.length) return 0;
  const name = ` ${words(basename(fileName, extname(fileName))).join(' ')} `;
  let hit = 0;
  for (const w of q) {
    if (name.includes(` ${w} `)) hit += 1;
    else if (w.length >= 3 && name.includes(w)) hit += 0.6;
    else if (w.startsWith('ال') && w.length > 4 && name.includes(w.slice(2))) hit += 0.6;
  }
  return hit / q.length;
}

/**
 * Looks through the folders (a few levels deep) for files whose names match.
 * @param {string[]} roots
 * @param {string} query
 * @param {{kind?: string, max?: number, depth?: number, limitScan?: number}} [opts]
 */
export async function findFiles(roots, query, opts = {}) {
  const exts = KINDS[opts.kind] ? new Set(KINDS[opts.kind]) : OPENABLE;
  const found = [];
  let scanned = 0;
  const limit = opts.limitScan || 6000;
  async function walk(dir, depth) {
    if (scanned > limit) return;
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (scanned++ > limit) return;
      if (e.name.startsWith('.') || e.name.startsWith('~$') || /^(node_modules|AppData|\$RECYCLE\.BIN)$/i.test(e.name)) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        // 5.18 «افتح مجلد الصف التاسع»: one of his own folders, by its name
        const fits = opts.kind === 'folder' && query ? matchScore(query, `${e.name}.`) : 0;
        if (fits >= 0.5) found.push({ path: full, name: e.name, score: fits, modified: 0 });
        if (depth > 0) await walk(full, depth - 1);
        continue;
      }
      if (opts.kind === 'folder' || !e.isFile() || !exts.has(extname(e.name).toLowerCase())) continue;
      const score = query ? matchScore(query, e.name) : 1;
      if (score < 0.5) continue;
      let modified = 0;
      try { modified = (await stat(full)).mtimeMs; } catch { /* still listed */ }
      found.push({ path: full, name: e.name, score, modified });
    }
  }
  for (const r of roots.filter(Boolean)) await walk(r, opts.depth ?? 4);
  found.sort((a, b) => b.score - a.score || b.modified - a.modified);
  const seen = new Set();
  return found.filter((f) => (seen.has(f.path) ? false : seen.add(f.path))).slice(0, opts.max || 12);
}

/** True when `file` really lies inside one of the roots (links resolved) and may be opened. */
export async function insideRoots(roots, file) {
  if (typeof file !== 'string' || !isAbsolute(file)) return false;
  let real;
  try { real = await realpath(resolve(file)); if (!OPENABLE.has(extname(file).toLowerCase()) && !(await stat(real)).isDirectory()) return false; } catch { return false; }
  for (const r of roots.filter(Boolean)) {
    let base;
    try { base = await realpath(r); } catch { continue; }
    const rel = relative(base, real);
    if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return true;
  }
  return false;
}

/**
 * 5.18 «انقل ملف الدرجات إلى مجلد السابع», «حط نسخة منه في الفلاش», «سم هالملف خطة الأسبوع»: one file (or folder)
 * of his own copied, moved or given another name. Nothing is ever written over or deleted.
 * @param {{do: 'move'|'copy'|'rename', query?: string, kind?: string, this?: boolean, name?: string, to?: {folder?: string, name?: string, usb?: boolean}}} p
 * @param {{roots: string[], folderPath: (id: string) => string|null, hands: (op: string, args: object) => Promise<any>}} d
 * @returns {Promise<{ok: boolean, error?: string, data?: any}>}
 */
export async function fileDo(p, d) {
  let from = null;
  if (p.this) {
    const r = await d.hands('picked', {});
    const list = r?.ok ? String(r.data || '').split('\n').map((x) => x.trim()).filter(Boolean) : [];
    if (!list.length) return { ok: false, error: ['no_explorer', 'many_tabs'].includes(r?.error) ? r.error : 'nothing_picked' };
    if (list.length > 1) return { ok: false, error: 'many_picked' };
    [from] = list;
  } else {
    const all = await findFiles(d.roots, p.query, { ...(p.kind ? { kind: p.kind } : {}) }); if (!all.length) return { ok: false, error: 'no_file' };
    const a = all.find((x) => allSaid(p.query, x.name)); if (!a) return { ok: false, error: 'many_files', data: { names: [all[0].name] } };
    const b = all.find((x) => x !== a);
    if (b && !(a.score >= 0.99 && b.score < a.score) && a.name !== b.name) return { ok: false, error: 'many_files', data: { names: [a.name, b.name] } };
    from = a.path;
  }
  if (!(await inOwn(d.roots, from))) return { ok: false, error: 'not_his' };
  const info = await stat(from).catch(() => null);
  if (!info) return { ok: false, error: 'no_file' };
  if (p.do === 'rename') {
    const ext = info.isDirectory() ? '' : extname(from);
    const to = join(dirname(from), p.name.toLowerCase().endsWith(ext.toLowerCase()) && ext ? p.name : `${p.name}${ext}`);
    if (to === from) return { ok: true, data: { file: to, moves: [] } };
    if (await stat(to).catch(() => null)) return { ok: false, error: 'already_there' };
    try { await rename(from, to); } catch (e) { return { ok: false, error: busy(e) }; }
    return { ok: true, data: { file: to, moves: [{ from, to }] } };
  }
  let dir = null; let stick = false;
  if (p.to?.folder) dir = d.folderPath(p.to.folder);
  else if (p.to?.usb) {
    const r = await d.hands('sticks', {}); const all = r?.ok ? String(r.data || '').split('\n').map((x) => x.trim()).filter((x) => /^[A-Z]:\\$/.test(x) || (process.platform !== 'win32' && isAbsolute(x))) : [];
    if (!all.length) return { ok: false, error: 'no_stick' };
    [dir] = all; stick = true;
  } else if (p.to?.name) {
    const all = await findFiles(d.roots, p.to.name, { kind: 'folder' }); if (!all.length) return { ok: false, error: 'no_folder' };
    const a = all.find((x) => allSaid(p.to.name, `${x.name}.`)); if (!a) return { ok: false, error: 'many_files', data: { names: [all[0].name] } };
    const b = all.find((x) => x !== a && allSaid(p.to.name, `${x.name}.`));
    if (b && a.score === b.score && a.name !== b.name) return { ok: false, error: 'many_files', data: { names: [a.name, b.name] } };
    dir = a.path;
  }
  if (!dir) return { ok: false, error: 'no_folder' };
  if (info.isDirectory()) { const rel = relative(from, dir); if (!rel || (!rel.startsWith('..') && !isAbsolute(rel))) return { ok: false, error: 'bad_folder' }; }
  if (dirname(from) === dir && p.do === 'move') return { ok: true, data: { file: from, moves: [] } };
  const to = await freeName(dir, basename(from));
  try {
    // to the stick it is always a copy: his own stays on the computer
    if (p.do === 'copy' || stick) { await cp(from, to, { recursive: true, errorOnExist: true, force: false }); return { ok: true, data: { file: to, copied: true } }; }
    await rename(from, to);
    return { ok: true, data: { file: to, moves: [{ from, to }] } };
  } catch (e) { return { ok: false, error: busy(e) }; }
}
const busy = (e) => (['EBUSY', 'EPERM', 'EACCES'].includes(e?.code) ? 'file_busy' : e?.code === 'ENOSPC' ? 'no_space' : e?.code === 'EXDEV' ? 'other_drive' : 'failed');
/** Really inside one of his own folders (links resolved), whatever its kind. */
async function inOwn(roots, file) {
  let real; try { real = await realpath(resolve(file)); } catch { return false; }
  for (const r of roots.filter(Boolean)) { let base; try { base = await realpath(r); } catch { continue; } const rel = relative(base, real); if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return true; }
  return false;
}
