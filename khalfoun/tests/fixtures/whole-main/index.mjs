// The whole main part (src/main/main.js and all its modules) in a child process, on a stand-in for
// Electron: `await mainApp({ files, run: async (a) => … })` gives back what the function returned.
// `home` + `keep: true` starts it again on the files the first start left. The function runs in the child, so it may use only its own names, `a` and `arg` (see run.mjs).
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SETTINGS = { onboarded: true, level: 3, kidsMode: false, direct: 1, settingsTrim: 2, voiceProvider: 'edge', mind: 'off' };
/** On Windows main.js would start its real PowerShell helpers: these tests run on the other machine of the checks. */
export const NO_WINDOWS = process.platform === 'win32' ? 'the whole main part is started on Linux only' : false;

export async function mainApp({ files = {}, run, arg = null, env = {}, home = '', keep = false }) {
  const own = !home;
  if (own) home = mkdtempSync(join(tmpdir(), 'kh-main-'));
  const ud = join(home, 'Khalfoun3');
  mkdirSync(ud, { recursive: true });
  const all = keep ? files : { 'settings.json': SETTINGS, 'khalfoun-memory.json': { version: 1, meta: { migrated: { at: 1 } }, facts: [], episodes: [] }, ...files };
  for (const [name, v] of Object.entries(all)) if (v !== null) writeFileSync(join(ud, name), Buffer.isBuffer(v) ? v : JSON.stringify(v));
  const code = join(home, 'run-this.txt');
  writeFileSync(code, run.toString());
  const e = { ...process.env, KH_HOME: home, KH_CODE: code, KH_ARG: JSON.stringify(arg), KHALFOUN_NO_CHROME_EAR: '1', KHALFOUN_NO_UPDATE: '1', KHALFOUN_USER_DATA: '', LOCALAPPDATA: join(home, 'Local'), ...env };
  delete e.NODE_TEST_CONTEXT; if (!e.KHALFOUN_USER_DATA) delete e.KHALFOUN_USER_DATA;
  const imports = process.execArgv.flatMap((x, i, all) => (x.startsWith('--import=') ? [x] : x === '--import' ? [x, all[i + 1]] : []));
  const child = spawn(process.execPath, [...imports, fileURLToPath(new URL('./run.mjs', import.meta.url))], { env: e, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; let err = '';
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { err += d; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 50000);
  await new Promise((r) => { child.on('close', r); });
  clearTimeout(timer);
  const line = /@@RESULT (.*)/.exec(out);
  if (!line) throw new Error(`main.js gave no answer:\n${out.slice(-1500)}\n${err.slice(-3000)}`);
  const res = JSON.parse(line[1]);
  if (!res.ok) throw new Error(`${res.error}\n--- log\n${res.log}`);
  if (own) rmSync(home, { recursive: true, force: true });
  return res.value;
}
