// Khalfoun 4.2: ChatGPT's program (OpenAI's open-source Codex, Apache-2.0) onto the computer once,
// with a button, like Claude's: the official Windows build from the npm registry, pinned to a
// version and checked against its SHA-256 before anything is unpacked. Only the program and the
// two small helpers it runs with are kept (no voice parts, no code-running host).

import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { downloadVerified } from '../setup.js';
import { extractManyFromTgz } from './claude-setup.js';

const V = 'package/vendor/x86_64-pc-windows-msvc/';

export const CODEX_PROGRAM = {
  version: '0.177.4',
  win32: {
    url: 'https://registry.npmjs.org/@openai/codex/-/codex-0.177.4-win32-x64.tgz',
    sha256: '1974a4c0f4d21b92f01a957c4f98b638abf82c98232c66830743048e4dcbffb1',
    size: 165918406,
    // entry in the archive → where it goes (the package's own layout, so the program finds its helpers)
    files: {
      [`${V}bin/codex.exe`]: 'bin/codex.exe',
      [`${V}codex-resources/codex-command-runner.exe`]: 'codex-resources/codex-command-runner.exe',
      [`${V}codex-resources/codex-windows-sandbox-setup.exe`]: 'codex-resources/codex-windows-sandbox-setup.exe',
      [`${V}codex-path/rg.exe`]: 'codex-path/rg.exe',
      [`${V}codex-package.json`]: 'codex-package.json',
    },
    exe: 'bin/codex.exe',
  },
};

/** Where Khalfoun keeps ChatGPT's program. */
export function codexDir(userData) {
  return join(userData, 'codex', CODEX_PROGRAM.version);
}

export function codexExePath(userData, platform = process.platform) {
  const p = CODEX_PROGRAM[platform];
  return p ? join(codexDir(userData), ...p.exe.split('/')) : null;
}

/** Codex's own home for Khalfoun (its sign-in and settings), apart from any Codex he uses himself. */
export function codexHome(userData) {
  return join(userData, 'codex-home');
}

export async function codexInstalled(userData, platform = process.platform) {
  const exe = codexExePath(userData, platform);
  if (!exe) return false;
  try { return (await stat(exe)).size > 50e6; } catch { return false; }
}

/**
 * Downloads (resuming), checks and unpacks ChatGPT's program.
 * @param {{userData: string, platform?: string, fetchFn?: typeof fetch, signal?: AbortSignal,
 *   onProgress?: (done: number, total: number, phase: string) => void, program?: object}} o
 */
export async function installCodex(o) {
  const platform = o.platform || process.platform;
  const p = o.program || CODEX_PROGRAM[platform];
  if (!p) throw new Error('unsupported');
  const dir = codexDir(o.userData);
  const exe = join(dir, ...p.exe.split('/'));
  if (!o.program && await codexInstalled(o.userData, platform)) return exe;
  await mkdir(dir, { recursive: true });
  const tgz = join(dir, 'package.tgz');
  await downloadVerified({
    url: p.url, dest: tgz, sha256: p.sha256, size: p.size, fetchFn: o.fetchFn, signal: o.signal,
    onProgress: (d, t) => o.onProgress?.(d, t, 'download'),
  });
  o.onProgress?.(p.size, p.size, 'unpack');
  const wanted = {};
  for (const [entry, rel] of Object.entries(p.files)) {
    const dest = join(dir, ...rel.split('/'));
    await mkdir(join(dest, '..'), { recursive: true });
    wanted[entry] = `${dest}.part`;
  }
  await extractManyFromTgz(tgz, wanted);
  // the program last, so a half-unpacked folder never counts as installed
  const parts = Object.values(wanted).sort((a, b) => (a === `${exe}.part`) - (b === `${exe}.part`));
  for (const part of parts) await rename(part, part.slice(0, -'.part'.length));
  await rm(tgz, { force: true });
  await mkdir(codexHome(o.userData), { recursive: true });
  await writeFile(join(dir, 'khalfoun.json'), JSON.stringify({ version: p === CODEX_PROGRAM[platform] ? CODEX_PROGRAM.version : 'test', sha256: p.sha256, at: new Date().toISOString() }));
  return exe;
}
