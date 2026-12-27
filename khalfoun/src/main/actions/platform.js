// How each action is carried out on Windows, macOS and Linux. Every command
// target comes from a fixed list below; nothing the person says is ever passed
// to a shell. The OS hooks (launching, shell, clipboard, screen capture) are
// injected so the logic can be tested without touching the real system.

import { BLOCKED_PROGRAM } from '../../core/shell-guard.js';
import { spawn, execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readdir } from 'node:fs/promises';
import { matchInstalled } from '../../core/app-match.js';
import { cleanText, cutText } from '../../core/screen-clean.js';

const WIN_START = {
  calculator: 'calc.exe', notepad: 'notepad.exe', paint: 'mspaint.exe', explorer: 'explorer.exe',
  word: 'winword', excel: 'excel', powerpoint: 'powerpnt',
};
const MAC_APPS = {
  calculator: ['Calculator'], notepad: ['TextEdit'], paint: ['Preview'], explorer: ['Finder'],
  word: ['Microsoft Word', 'Pages'], excel: ['Microsoft Excel', 'Numbers'], powerpoint: ['Microsoft PowerPoint', 'Keynote'],
};
const LINUX_APPS = {
  calculator: [['gnome-calculator'], ['kcalc'], ['galculator'], ['mate-calc']],
  notepad: [['gnome-text-editor'], ['gedit'], ['kate'], ['mousepad'], ['xed']],
  paint: [['pinta'], ['kolourpaint'], ['gimp']],
  explorer: [['xdg-open', '~']],
  word: [['libreoffice', '--writer']], excel: [['libreoffice', '--calc']], powerpoint: [['libreoffice', '--impress']],
  settings: [['gnome-control-center'], ['systemsettings']],
};
const URL_APPS = { browser: 'https://www.google.com' };
/** Program files each app runs as, for closing it politely (like pressing its ✕). */
const WIN_PROCESSES = {
  calculator: ['CalculatorApp.exe', 'calc.exe'], notepad: ['notepad.exe'], paint: ['mspaint.exe'],
  word: ['WINWORD.EXE'], excel: ['EXCEL.EXE'], powerpoint: ['POWERPNT.EXE'],
  browser: ['msedge.exe', 'chrome.exe', 'firefox.exe', 'brave.exe', 'opera.exe'], settings: ['SystemSettings.exe'],
};
const MAC_QUIT = { ...MAC_APPS, browser: ['Safari', 'Google Chrome', 'Firefox', 'Microsoft Edge'], settings: ['System Settings', 'System Preferences'] };
const LINUX_PROCESSES = {
  calculator: ['gnome-calculator', 'kcalc', 'galculator', 'mate-calc'], notepad: ['gnome-text-editor', 'gedit', 'kate', 'mousepad', 'xed'],
  paint: ['pinta', 'kolourpaint', 'gimp'], browser: ['firefox', 'chrome', 'chromium'], word: ['soffice.bin'], excel: ['soffice.bin'], powerpoint: ['soffice.bin'],
};
/** How each key id is pressed: SendKeys on Windows, System Events on macOS, xdotool on Linux. */
export const KEY_WIN = {
  enter: '{ENTER}', tab: '{TAB}', escape: '{ESC}', space: ' ', backspace: '{BACKSPACE}', delete_word: '^{BACKSPACE}',
  copy: '^c', paste: '^v', cut: '^x', select_all: '^a', save: '^s', print: '^p', undo: '^z', redo: '^y', find: '^f',
  slideshow: '{F5}', next_slide: '{RIGHT}', prev_slide: '{LEFT}', end_show: '{ESC}',
  new_file: '^n', new_tab: '^t', close_tab: '^w', next_tab: '^{TAB}', prev_tab: '^+{TAB}', reopen_tab: '^+t',
  page_down: '{PGDN}', page_up: '{PGUP}', top: '^{HOME}', bottom: '^{END}',
  bold: '^b', italic: '^i', underline: '^u', align_center: '^e',
  zoom_in: '^{ADD}', zoom_out: '^{SUBTRACT}', zoom_reset: '^0', switch_window: '%{TAB}', fullscreen: '{F11}', refresh: '{F5}',
};
const KEY_MAC = {
  enter: ['key code 36'], tab: ['key code 48'], escape: ['key code 53'], space: ['key code 49'], backspace: ['key code 51'],
  delete_word: ['key code 51 using option down'], copy: ['keystroke "c" using command down'], paste: ['keystroke "v" using command down'],
  cut: ['keystroke "x" using command down'], select_all: ['keystroke "a" using command down'], save: ['keystroke "s" using command down'],
  print: ['keystroke "p" using command down'], undo: ['keystroke "z" using command down'], redo: ['keystroke "z" using {command down, shift down}'],
  find: ['keystroke "f" using command down'], new_file: ['keystroke "n" using command down'], slideshow: ['keystroke return using {command down, shift down}'], next_slide: ['key code 124'], prev_slide: ['key code 123'], end_show: ['key code 53'], new_tab: ['keystroke "t" using command down'], close_tab: ['keystroke "w" using command down'],
  next_tab: ['keystroke "]" using {command down, shift down}'], prev_tab: ['keystroke "[" using {command down, shift down}'],
  reopen_tab: ['keystroke "t" using {command down, shift down}'], page_down: ['key code 121'], page_up: ['key code 116'],
  top: ['key code 126 using command down'], bottom: ['key code 125 using command down'], bold: ['keystroke "b" using command down'], italic: ['keystroke "i" using command down'], underline: ['keystroke "u" using command down'], align_center: ['keystroke "e" using command down'], zoom_in: ['keystroke "=" using command down'],
  zoom_out: ['keystroke "-" using command down'], zoom_reset: ['keystroke "0" using command down'], switch_window: ['key code 48 using command down'],
  show_desktop: ['key code 103'], fullscreen: ['keystroke "f" using {command down, control down}'], refresh: ['keystroke "r" using command down'],
};
const KEY_LINUX = {
  enter: 'Return', tab: 'Tab', escape: 'Escape', space: 'space', backspace: 'BackSpace', delete_word: 'ctrl+BackSpace', copy: 'ctrl+c',
  paste: 'ctrl+v', cut: 'ctrl+x', select_all: 'ctrl+a', save: 'ctrl+s', print: 'ctrl+p', undo: 'ctrl+z', redo: 'ctrl+y', find: 'ctrl+f',
  slideshow: 'F5', next_slide: 'Right', prev_slide: 'Left', end_show: 'Escape',
  new_file: 'ctrl+n', new_tab: 'ctrl+t', close_tab: 'ctrl+w', next_tab: 'ctrl+Tab', prev_tab: 'ctrl+shift+Tab', reopen_tab: 'ctrl+shift+t',
  page_down: 'Next', page_up: 'Prior', top: 'ctrl+Home', bottom: 'ctrl+End', bold: 'ctrl+b', italic: 'ctrl+i', underline: 'ctrl+u', align_center: 'ctrl+e', zoom_in: 'ctrl+plus', zoom_out: 'ctrl+minus',
  zoom_reset: 'ctrl+0', switch_window: 'alt+Tab', show_desktop: 'super+d', fullscreen: 'F11', refresh: 'F5',
};

/** Folder windows («سكر الملفات») close through the shell, never by stopping explorer.exe itself. */
const FOLDER_IDS = new Set(['explorer', 'downloads', 'documents', 'pictures', 'desktop']);

export const SEARCH_URLS = {
  google: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  images: (q) => `https://www.google.com/search?udm=2&q=${encodeURIComponent(q)}`,
  youtube: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  translate: (q) => `https://translate.google.com/?sl=auto&tl=${/[\u0600-\u06FF]/.test(q) ? 'en' : 'ar'}&op=translate&text=${encodeURIComponent(q)}`,
  meaning: (q) => `https://www.almaany.com/ar/dict/ar-ar/${encodeURIComponent(q.trim().split(/\s+/)[0])}/`,
};

/** Default launcher: resolves true once the program started, false if it is missing. */
export function launchDetached(cmd, args = [], opts = {}) {
  return new Promise((resolve) => {
    try {
      const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true, ...opts });
      child.once('error', () => resolve(false));
      child.once('spawn', () => { child.unref(); resolve(true); });
    } catch {
      resolve(false);
    }
  });
}

/** Default runner for short commands that must finish. */
export function runCommand(cmd, args = [], opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: 15000, ...opts }, (err, stdout, stderr) => {
      resolve({ ok: !err, code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err ? String(err.message || err) : null });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** How long a quick action may wait for the always-open helper (5.10 «يد ثابتة»). */
export const KEYS_HOST_MS = 8000;
/** After this many helper failures in a row, this run goes back to one PowerShell per action. */
export const KEYS_HOST_MAX_FAILS = 3;
/** How long the helper may take to start (a cold PowerShell on a slow school PC). */
export const KEYS_HOST_WARM_MS = 30000;

/** A process id the helper may bring forward, or null (same rule as activate()). */
function pidOf(pid) {
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

/** PowerShell that brings a program (by process id) to the front before typing; empty when unknown. */
function activate(pid) {
  return Number.isInteger(pid) && pid > 0 ? `$null = $w.AppActivate(${pid}); Start-Sleep -Milliseconds 200; ` : '';
}

/**
 * @param {{platform?: string, launch?: typeof launchDetached, run?: typeof runCommand,
 *   shell: {openExternal: (u: string) => Promise<void>, openPath: (p: string) => Promise<string>},
 *   clipboard?: {readText: () => string, writeText: (t: string) => void},
 *   capture?: () => Promise<Buffer>, paths: Record<string, string>, home?: string,
 *   beforeType?: () => (number|null|void), wait?: (ms: number) => Promise<void>,
 *   keysHost?: {available: boolean, call: (op: string, args?: object, timeoutMs?: number) => Promise<{ok: boolean, data?: any, error?: string}>},
 *   ownPids?: () => number[],
 *   log?: (...a: any[]) => void, now?: () => number}} deps   ownPids: the browsers Khalfoun himself opened out of sight
 */
export function createPlatform(deps) {
  const platform = deps.platform || process.platform;
  const launch = deps.launch || launchDetached;
  const run = deps.run || runCommand;
  const wait = deps.wait || sleep;
  const { shell } = deps;

  const powershell = (script) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script]);
  const log = deps.log || (() => {});
  const now = deps.now || Date.now;

  // 5.10 «يد ثابتة»: the quick Windows actions go to one PowerShell that stays open (keys-host.ps1)
  // instead of starting a new PowerShell for every press. While that helper is not up yet (first
  // press, or after 45 quiet minutes) the press goes the old way at once and the helper is woken
  // for the next one. If a request never reached the helper (it could not start, it was restarted
  // before getting to it, the program could not be brought forward), the old way does it once.
  // A press the helper may already have made (it stopped or went quiet midway) is NOT repeated:
  // a slide skipped twice is worse than a press to say again.
  const hands = { fails: 0, notFront: 0, off: false, warming: null, host: { n: 0, ms: 0 }, oneOff: { n: 0, ms: 0 } };
  const NOT_SENT = /^(unsupported|host_start|host_write|host_restarted|not_front)/;
  const HELPER_TROUBLE = /^(unsupported|host_start|host_write|host_exit|host_error|timeout)/;
  const note = (path, op, ms, ok) => {
    const s = hands[path]; s.n += 1; s.ms += ms;
    log(`quick action: ${op} via ${path === 'host' ? 'the open helper' : 'a new PowerShell'} ${ms} ms${ok ? '' : ' (failed)'}`);
    if ((hands.host.n + hands.oneOff.n) % 20 === 0) log('quick actions so far:', JSON.stringify(quickStats()));
  };
  const trouble = (why) => {
    hands.fails += 1;
    if (hands.fails >= KEYS_HOST_MAX_FAILS && !hands.off) {
      hands.off = true;
      log(`quick action helper: ${hands.fails} failures in a row (${why}), one PowerShell per action again for this run`);
    }
  };
  /** Starts the helper (once at a time); a helper that does not come up counts as one failure. */
  function warmQuick() {
    const host = deps.keysHost;
    if (platform !== 'win32' || !host?.available || hands.off) return Promise.resolve(false);
    if (host.ready) return Promise.resolve(true);
    hands.warming ??= host.call('ping', {}, KEYS_HOST_WARM_MS).then((r) => {
      if (r.ok) { hands.fails = 0; log('quick action helper: ready'); return true; }
      log(`quick action helper: not ready (${String(r.error || '').slice(0, 120)})`);
      trouble(String(r.error || 'failed'));
      return false;
    }).catch(() => false).finally(() => { hands.warming = null; });
    return hands.warming;
  }
  /**
   * @param {string} op the helper's operation  @param {object} args  @param {string} script the old one-off command
   * @param {{repeatable?: boolean}} [o] repeatable: safe to do twice (closing what is open)
   */
  async function quick(op, args, script, o = {}) {
    const host = deps.keysHost;
    if (host?.available && !hands.off) {
      if (!host.ready) warmQuick(); // not up yet: this press goes the old way, the next one is quick
      else {
        const t0 = now();
        const r = await host.call(op, args, KEYS_HOST_MS);
        if (r.ok) {
          hands.fails = 0; hands.notFront = 0;
          note('host', op, now() - t0, true);
          return { ok: true, code: 0, stdout: typeof r.data === 'string' ? r.data : String(r.data ?? ''), stderr: '', error: null };
        }
        const err = String(r.error || 'failed');
        note('host', op, now() - t0, false);
        log(`quick action helper: ${op} → ${err.slice(0, 160)}`);
        if (HELPER_TROUBLE.test(err)) trouble(err);
        if (err === 'not_front' && ++hands.notFront >= KEYS_HOST_MAX_FAILS && !hands.off) {
          // this PC does not let the helper bring programs forward: stop paying for the try
          hands.off = true;
          log(`quick action helper: Windows did not let it bring the program forward ${hands.notFront} times in a row, one PowerShell per action again for this run`);
        }
        if (!NOT_SENT.test(err)) {
          // it failed in the helper (the old way would fail the same), or it may already have happened
          if (!HELPER_TROUBLE.test(err) || !o.repeatable) return { ok: false, code: 1, stdout: '', stderr: err, error: err };
        }
      }
    }
    const t0 = now();
    const r = await powershell(script);
    note('oneOff', op, now() - t0, r.ok);
    return r;
  }

  async function openApp(app) {
    if (URL_APPS[app]) { await shell.openExternal(URL_APPS[app]); return { ok: true }; }
    if (platform === 'win32') {
      if (app === 'settings') { await shell.openExternal('ms-settings:'); return { ok: true }; }
      const target = WIN_START[app];
      if (!target) return { ok: false, error: 'unknown_app' };
      // `start` finds Office apps through the App Paths registry. Target is from the fixed list above.
      const started = await launch('cmd.exe', ['/d', '/c', `start "" ${target}`], { windowsVerbatimArguments: true });
      return started ? { ok: true } : { ok: false, error: 'launch_failed' };
    }
    if (platform === 'darwin') {
      if (app === 'settings') { await shell.openExternal('x-apple.systempreferences:'); return { ok: true }; }
      for (const name of MAC_APPS[app] || []) {
        const r = await run('open', ['-a', name]);
        if (r.ok) return { ok: true };
      }
      return { ok: false, error: 'app_not_found' };
    }
    for (const [cmd, ...args] of LINUX_APPS[app] || []) {
      const real = args.map((a) => (a === '~' ? (deps.home || '.') : a));
      if (await launch(cmd, real)) return { ok: true };
    }
    return { ok: false, error: 'app_not_found' };
  }

  /** Closes an app the same way its ✕ button would, so it can still ask to save. */
  async function closeApp(app) {
    if (platform === 'win32') {
      if (FOLDER_IDS.has(app)) {
        const r = await quick('close_folders', {}, '$n = 0; (New-Object -ComObject Shell.Application).Windows() | Where-Object { $_.FullName -like "*explorer.exe" } | ForEach-Object { $_.Quit(); $n++ }; Write-Output $n', { repeatable: true });
        if (!r.ok) return { ok: false, error: 'close_failed' };
        return Number(r.stdout.trim()) > 0 ? { ok: true } : { ok: false, error: 'not_running' };
      }
      const names = WIN_PROCESSES[app];
      if (!names) return { ok: false, error: 'cannot_close' };
      // 5.18: his ear and his voice live in a Chrome and an Edge of their own, out of sight. «سكر المتصفح» by name
      // reached them too (even a part of them closed leaves him deaf): only a browser with a window he sees is closed.
      const ours = app === 'browser' ? (deps.ownPids?.() || []).filter((p) => pidOf(p)) : [];
      if (ours.length) {
        const list = names.map((n) => n.replace(/\.exe$/, ''));
        const seen = await quick('with_window', { names: list }, `Get-Process -Name ${list.join(',')} -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { $_.Id }`, { repeatable: true });
        if (!seen.ok) return { ok: false, error: 'close_failed' };
        const pids = [...new Set((seen.stdout.match(/\d+/g) || []).map(Number))].filter((p) => pidOf(p) && !ours.includes(p));
        if (!pids.length) return { ok: false, error: 'not_running' };
        const r = await run('taskkill.exe', pids.flatMap((p) => ['/PID', String(p)]));
        return r.ok ? { ok: true } : { ok: false, error: 'close_failed' };
      }
      let closed = false;
      for (const name of names) {
        const r = await run('taskkill.exe', ['/IM', name]);
        if (r.ok) closed = true;
      }
      return closed ? { ok: true } : { ok: false, error: 'not_running' };
    }
    if (platform === 'darwin') {
      for (const name of MAC_QUIT[app] || []) {
        const r = await run('osascript', ['-e', `if application "${name}" is running then tell application "${name}" to quit`]);
        if (r.ok) return { ok: true };
      }
      return { ok: false, error: 'not_running' };
    }
    let closed = false;
    for (const name of LINUX_PROCESSES[app] || []) {
      const r = await run('pkill', ['-x', name]);
      if (r.ok) closed = true;
    }
    return closed ? { ok: true } : { ok: false, error: LINUX_PROCESSES[app] ? 'not_running' : 'cannot_close' };
  }

  // ----- any installed program, by the name the person says
  let installedCache = null;
  /** Programs on the Start menu (Windows) or in Applications (macOS), cached for ten minutes. */
  async function listInstalled() {
    if (installedCache && Date.now() - installedCache.at < 10 * 60000) return installedCache.apps;
    let apps = [];
    if (platform === 'win32') {
      // a one-off command on purpose: it can take seconds and must not hold up presses in the helper
      const r = await powershell('[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress');
      if (r.ok && r.stdout.trim()) {
        try {
          const data = JSON.parse(r.stdout.trim());
          apps = (Array.isArray(data) ? data : [data]).map((a) => ({ name: String(a.Name || ''), id: String(a.AppID || '') })).filter((a) => a.name && a.id);
        } catch { apps = []; }
      }
    } else if (platform === 'darwin') {
      for (const dir of ['/Applications', '/System/Applications', join(deps.home || '', 'Applications')]) {
        try {
          for (const f of await readdir(dir)) if (f.endsWith('.app')) apps.push({ name: f.slice(0, -4), id: join(dir, f) });
        } catch { /* missing folder */ }
      }
    }
    installedCache = { at: Date.now(), apps };
    return apps;
  }

  async function openInstalled(name) {
    const app = matchInstalled(name, await listInstalled());
    if (!app) return { ok: false, error: 'not_installed' };
    // a near match must not land on a command line either («power…» → PowerShell)
    if (BLOCKED_PROGRAM.test(app.name) || BLOCKED_PROGRAM.test(String(app.id))) return { ok: false, error: 'blocked_program' };
    if (platform === 'win32') {
      // The id comes from Windows' own Start menu list; no shell is involved.
      const started = await launch('explorer.exe', [`shell:AppsFolder\\${app.id}`]);
      return started ? { ok: true, data: { name: app.name } } : { ok: false, error: 'launch_failed' };
    }
    if (platform === 'darwin') {
      const r = await run('open', [app.id]);
      return r.ok ? { ok: true, data: { name: app.name } } : { ok: false, error: 'launch_failed' };
    }
    return { ok: false, error: 'not_installed' };
  }

  /** Opens a file with its usual program (callers check the path first). */
  async function openPath(file) {
    return shell.openPath(file);
  }

  async function openUrl(url) {
    await shell.openExternal(url);
    return { ok: true };
  }

  async function openFolder(folder) {
    const dir = deps.paths[folder];
    if (!dir) return { ok: false, error: 'unknown_folder' };
    const err = await shell.openPath(dir);
    return err ? { ok: false, error: err } : { ok: true };
  }

  /** 5.18 «سو مجلد جديد على سطح المكتب باسم…»: an empty folder; one of that name that is there already is left as it is. */
  async function newFolder(folder, name) {
    const dir = deps.paths[folder];
    if (!dir) return { ok: false, error: 'unknown_folder' };
    try { await mkdir(join(dir, name)); return { ok: true, data: join(dir, name) }; } catch (e) { return { ok: false, error: e?.code === 'EEXIST' ? 'already_there' : 'failed' }; }
  }
  /** 5.18 «خل البروجكتر نفس الشاشة»: Windows' own switch, one of its four ways. */
  async function screens(way) {
    const arg = { duplicate: '/clone', extend: '/extend', pc: '/internal', projector: '/external' }[way];
    if (platform !== 'win32' || !arg) return { ok: false, error: 'unsupported' };
    const r = await run(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'DisplaySwitch.exe'), [arg]);
    return r.ok ? { ok: true } : { ok: false, error: 'failed' };
  }
  /** «اقفل الجهاز»: Windows' own lock screen; nothing is closed. */
  async function lock() {
    if (platform !== 'win32') return { ok: false, error: 'unsupported' };
    const r = await run(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), ['user32.dll,LockWorkStation']);
    return r.ok ? { ok: true } : { ok: false, error: 'failed' };
  }
  const folderPath = (folder) => deps.paths[folder] || null;

  /** One page of Windows' settings («افتح إعدادات الواي فاي»); the page comes from a fixed list. */
  async function openSettings(page) {
    if (platform !== 'win32' || !/^[a-z-]{3,40}$/.test(page)) return { ok: false, error: 'unsupported' };
    await shell.openExternal(`ms-settings:${page}`);
    return { ok: true };
  }

  async function search(query, engine, { safe = false } = {}) {
    const make = SEARCH_URLS[engine] || SEARCH_URLS.google;
    const url = make(query);
    await shell.openExternal(safe && /^https:\/\/www\.google\.com\/search\?/.test(url) ? `${url}&safe=active` : url); // «وضع الأطفال»: Google's own filter
    return { ok: true };
  }

  async function volume(direction) {
    if (platform === 'win32') {
      const key = direction === 'up' ? 175 : direction === 'down' ? 174 : 173;
      const times = direction === 'mute' ? 1 : 5;
      const r = await quick('volume', { key, times }, `$w = New-Object -ComObject WScript.Shell; 1..${times} | ForEach-Object { $w.SendKeys([char]${key}) }`);
      return r.ok ? { ok: true } : { ok: false, error: 'volume_failed' };
    }
    if (platform === 'darwin') {
      const script = direction === 'mute'
        ? 'set volume output muted not (output muted of (get volume settings))'
        : `set volume output volume ((output volume of (get volume settings)) ${direction === 'up' ? '+' : '-'} 10)`;
      const r = await run('osascript', ['-e', script]);
      return r.ok ? { ok: true } : { ok: false, error: 'volume_failed' };
    }
    const args = direction === 'mute' ? ['set-sink-mute', '@DEFAULT_SINK@', 'toggle'] : ['set-sink-volume', '@DEFAULT_SINK@', direction === 'up' ? '+10%' : '-10%'];
    const r = await run('pactl', args);
    return r.ok ? { ok: true } : { ok: false, error: 'volume_failed' };
  }

  /**
   * What he has on the clipboard, to be given back after Khalfoun used it: words with their look (a table
   * stays a table) or a picture. Copied files cannot be given back: he is told (deps.clipboardLost).
   */
  function hisClipboard(cb) {
    const text = cb.readText(); const kept = text ? { text } : {};
    if (text) { const html = cb.readHTML?.(); if (html) kept.html = html; const rtf = cb.readRTF?.(); if (rtf) kept.rtf = rtf; }
    else { const image = cb.readImage?.(); if (image && !image.isEmpty?.()) kept.image = image; }
    const files = !text && !kept.image && (cb.availableFormats?.() || []).some((f) => /uri-list|file/i.test(f));
    const flat = (t) => String(t ?? '').replace(/\r\n/g, '\n');
    return (mine) => {
      if (mine !== undefined && flat(cb.readText()) !== flat(mine)) return; // he copied something himself meanwhile: that is his clipboard now
      if (files) deps.clipboardLost?.();
      if (cb.write && (kept.html || kept.rtf || kept.image)) cb.write(kept); else cb.writeText(text);
    };
  }

  async function typeText(text) {
    const cb = deps.clipboard;
    if (!cb) return { ok: false, error: 'no_clipboard' };
    const giveBack = hisClipboard(cb);
    cb.writeText(text);
    // Give the focus back to the person's window; on Windows, bring that exact program forward.
    const target = deps.beforeType ? deps.beforeType() : null;
    await wait(300);
    let r;
    if (platform === 'win32') r = await quick('keys', { keys: '^v', pid: pidOf(target) }, `$w = New-Object -ComObject WScript.Shell; ${activate(target)}$w.SendKeys('^v')`);
    else if (platform === 'darwin') r = await run('osascript', ['-e', 'tell application "System Events" to keystroke "v" using command down']);
    else r = await run('xdotool', ['key', '--clearmodifiers', 'ctrl+v']);
    await wait(500);
    giveBack(text);
    return r.ok ? { ok: true } : { ok: false, error: 'paste_failed' };
  }

  /**
   * Pastes text into whatever has the keyboard focus now, without bringing any other window
   * forward: for the Claude mind, which has just clicked exactly where the text should go.
   * `press` presses Ctrl+V (the hands process).
   */
  async function pasteHere(text, press, o = {}) {
    const cb = deps.clipboard;
    if (!cb) return { ok: false, error: 'no_clipboard' };
    const giveBack = hisClipboard(cb);
    cb.writeText(text);
    await wait(60);
    const r = await press();
    // the program reads the clipboard a moment later: his own text goes back after that. 5.13 quick:
    // the pilot goes on to the next step meanwhile (it waits for `restored` before using the clipboard)
    const restored = wait(o.quick ? 900 : 450).then(() => giveBack(text)); // (Word on a slow PC takes its time)
    if (!o.quick) await restored;
    return r?.ok ? { ok: true, ...(o.quick ? { data: { restored } } : {}) } : { ok: false, error: r?.error || 'paste_failed' };
  }

  /**
   * Reads the text selected in the person's window: copies it (Ctrl+C), reads
   * the clipboard, then puts the clipboard back the way it was.
   */
  async function readSelection() {
    const cb = deps.clipboard;
    if (!cb) return { ok: false, error: 'no_clipboard' };
    const giveBack = hisClipboard(cb);
    cb.writeText('');
    const target = deps.beforeType ? deps.beforeType() : null;
    await wait(250);
    let r;
    if (platform === 'win32') r = await quick('keys', { keys: '^c', pid: pidOf(target) }, `$w = New-Object -ComObject WScript.Shell; ${activate(target)}$w.SendKeys('^c')`);
    else if (platform === 'darwin') r = await run('osascript', ['-e', 'tell application "System Events" to keystroke "c" using command down']);
    else r = await run('xdotool', ['key', '--clearmodifiers', 'ctrl+c']);
    await wait(400);
    const text = cb.readText();
    giveBack();
    if (!r.ok) return { ok: false, error: 'copy_failed' };
    // 5.3: a copy from a PDF in Edge can come with presentation forms in visual order (the
    // letters backwards) and bidi marks: put right, and cut at a word, never inside one
    return { ok: true, data: { text: cutText(cleanText(String(text || '')), 6000) } };
  }

  /** Presses one key or shortcut from the fixed list in the window the person was using. */
  async function pressKey(key) {
    const target = deps.beforeType ? deps.beforeType() : null; // give the focus back to the person's window
    await wait(250);
    let r;
    if (platform === 'win32') {
      if (key === 'show_desktop') r = await quick('desktop', {}, '(New-Object -ComObject Shell.Application).ToggleDesktop()');
      else if (KEY_WIN[key]) r = await quick('keys', { keys: KEY_WIN[key], pid: pidOf(target) }, `$w = New-Object -ComObject WScript.Shell; ${activate(target)}$w.SendKeys('${KEY_WIN[key]}')`);
      else return { ok: false, error: 'bad_key' };
    } else if (platform === 'darwin') {
      const k = KEY_MAC[key];
      if (!k) return { ok: false, error: 'bad_key' };
      r = await run('osascript', ['-e', `tell application "System Events" to ${k[0]}`]);
    } else {
      if (!KEY_LINUX[key]) return { ok: false, error: 'bad_key' };
      r = await run('xdotool', ['key', '--clearmodifiers', KEY_LINUX[key]]);
    }
    return r.ok ? { ok: true } : { ok: false, error: 'key_failed' };
  }

  async function screenshot(now = new Date()) {
    if (!deps.capture) return { ok: false, error: 'no_capture' };
    const png = await deps.capture();
    const dir = join(deps.paths.pictures, 'خلفون');
    await mkdir(dir, { recursive: true });
    const pad = (n) => String(n).padStart(2, '0');
    const name = `لقطة-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;
    const file = join(dir, name);
    await writeFile(file, png);
    return { ok: true, data: { file } };
  }

  /** How the quick actions went this run (for the diagnostic log and the Windows check). */
  function quickStats() {
    const avg = (x) => (x.n ? Math.round(x.ms / x.n) : null);
    return { helperOn: Boolean(deps.keysHost?.available) && !hands.off, helper: { count: hands.host.n, avgMs: avg(hands.host) }, oneOff: { count: hands.oneOff.n, avgMs: avg(hands.oneOff) } };
  }

  return { platform, quickStats, warmQuick, openApp, closeApp, openInstalled, listInstalled, pressKey, readSelection, openPath, openUrl, openWeb: openUrl, pasteHere, openFolder, newFolder, folderPath, lock, screens, openSettings, search, volume, typeText, screenshot };
}
