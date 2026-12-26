// A small working stand-in for Electron (windows, IPC, screen, power, quitting) so the app's own
// src/main/main.js runs whole in plain Node. Everything it was asked to do is kept in `world`.
import { EventEmitter } from 'node:events';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const world = { sent: [], calls: [], handlers: new Map(), listeners: new Map(), windows: [], shortcuts: new Map(), notes: [], fetched: [], quit: false, id: '' };
const root = process.env.KH_HOME;
class App extends EventEmitter {
  isPackaged = false;
  paths = { userData: join(root, 'Khalfoun3'), appData: root, home: root, temp: join(root, 'tmp'), downloads: join(root, 'Downloads'), documents: join(root, 'Documents'), pictures: join(root, 'Pictures'), desktop: join(root, 'Desktop') };
  commandLine = { appendSwitch() {} };
  setName() {}
  setAppUserModelId(id) { world.id = id; }
  getVersion() { return '0.0.0'; }
  getPath(k) { const p = this.paths[k] || root; mkdirSync(p, { recursive: true }); return p; }
  setPath(k, v) { this.paths[k] = v; }
  getAppMetrics() { return [{ pid: process.pid }]; }
  requestSingleInstanceLock() { return true; }
  whenReady() { return Promise.resolve(); }
  getLoginItemSettings() { return { openAtLogin: false }; }
  setLoginItemSettings() {}
  relaunch() { world.calls.push(['relaunch']); }
  exit(code) { world.calls.push(['exit', code]); }
  /** As Electron does it: before-quit (which may say «not yet»), the windows, then will-quit; nothing is waited for after that. */
  quit() {
    if (world.quit) return;
    let held = false; const e = { preventDefault() { held = true; } };
    this.emit('before-quit', e);
    if (held) { world.calls.push(['quit held']); return; }
    world.quit = true;
    for (const w of world.windows) w.close();
    this.emit('will-quit', { preventDefault() {} });
    globalThis.__onQuit?.();
  }
}
export const app = new App();
export const ipcMain = { handle(n, f) { world.handlers.set(n, f); }, on(n, f) { world.listeners.set(n, f); } };
class WebContents extends EventEmitter {
  crashed = false; reloads = 0; id = 1;
  send(ch, data) { world.sent.push([ch, data]); }
  reload() { this.reloads += 1; this.crashed = false; }
  isCrashed() { return this.crashed; }
  isDestroyed() { return false; }
  setWindowOpenHandler() {}
  forcefullyCrashRenderer() {}
  async printToPDF() { return Buffer.alloc(0); }
  async executeJavaScript() { return true; }
}
export class BrowserWindow extends EventEmitter {
  constructor(o = {}) { super(); this.o = o; this.webContents = new WebContents(); this.vis = false; this.gone = false; world.windows.push(this); }
  isDestroyed() { return this.gone; }
  isVisible() { return this.vis; }
  isFocused() { return Boolean(this.focused); }
  isFocusable() { return true; }
  isMinimized() { return false; }
  setFocusable() {} setAlwaysOnTop() {} moveTop() {} setVisibleOnAllWorkspaces() {} setIgnoreMouseEvents() {} setMenuBarVisibility() {} setOpacity() {} setContentProtection() {} setBounds() {} setSkipTaskbar() {}
  getBounds() { return { x: 0, y: 0, width: 1920, height: 1040 }; }
  showInactive() { this.vis = true; } show() { this.vis = true; } hide() { this.vis = false; }
  focus() { this.focused = true; } blur() { this.focused = false; }
  async loadURL(u) { this.url = u; } async loadFile() {}
  close() { if (this.gone) return; this.gone = true; this.emit('closed'); }
  destroy() { this.close(); }
  getNativeWindowHandle() { return Buffer.alloc(8); }
}
export const protocol = { registerSchemesAsPrivileged() {}, handle() {} };
class Screen extends EventEmitter {
  d = { id: 1, scaleFactor: 1, size: { width: 1920, height: 1080 }, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  getPrimaryDisplay() { return this.d; }
  getAllDisplays() { return [this.d]; }
  getCursorScreenPoint() { return { x: 0, y: 0 }; }
  screenToDipRect(_w, r) { return r; }
}
export const screen = new Screen();
export const shell = { async openPath() { return ''; }, async openExternal(u) { world.calls.push(['openExternal', u]); } };
export const clipboard = { readText: () => '', writeText() {}, writeImage() {} };
export const desktopCapturer = { getSources: async () => [] };
export class Tray extends EventEmitter { constructor() { super(); world.tray = this; } setToolTip() {} setContextMenu(m) { world.menu = m; } displayBalloon(o) { world.notes.push(['balloon', o.content]); } }
export const Menu = { buildFromTemplate: (t) => t };
export const nativeImage = { createFromPath: () => ({ isEmpty: () => false, resize() { return this; } }), createFromBitmap() {} };
export const globalShortcut = { register(k, f) { world.shortcuts.set(k, f); return true; }, unregister(k) { world.shortcuts.delete(k); }, unregisterAll() { world.shortcuts.clear(); } };
export const dialog = { showMessageBox: async () => ({ response: 1 }), showOpenDialog: async () => ({ canceled: true, filePaths: [] }) };
export class Notification { static isSupported() { return true; } constructor(o) { this.o = o; } show() { world.notes.push(['toast', this.o.body]); } on() {} }
export const session = { defaultSession: { setPermissionRequestHandler() {}, setPermissionCheckHandler() {} } };
/** What the app sends out is kept; `globalThis.__net(url, init)` may answer it, otherwise there is no line. */
export const net = { fetch: async (url, init) => { world.fetched.push([String(url), init]); if (globalThis.__net) return globalThis.__net(String(url), init); throw new Error('offline'); }, isOnline: () => false };
class Power extends EventEmitter { isOnBatteryPower() { return true; } getSystemIdleTime() { return 0; } }
export const powerMonitor = new Power();
export const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(`enc:${s}`),
  decryptString: (b) => { const t = b.toString(); if (!t.startsWith('enc:')) throw new Error('cannot decrypt'); return t.slice(4); },
};
export default {};
