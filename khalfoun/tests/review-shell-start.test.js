// The review of 5.12, part «shell»: what the main part does around its page: reminders due while he
// was closed, a helper that dies, bringing him back. The app's own main.js on a stand-in for Electron.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OfficeHost } from '../src/main/office/office-host.js';
import { WindowWatcher } from '../src/main/windows-watcher.js';
import { mainApp, NO_WINDOWS } from './fixtures/whole-main/index.mjs';

test('SHELL-8: a reminder that came due while the laptop was off is said when his page is up, with its hour', { skip: NO_WINDOWS }, async () => {
  const at = new Date(Date.now() - 20 * 60000);
  const r = await mainApp({
    files: { 'reminders.json': { items: [{ id: 1, at: at.getTime(), minutes: 10, note: 'اجتماع الأولياء', repeat: false }, { id: 2, at: Date.now() + 3600000, minutes: 70, note: 'بعدين', repeat: false }] } },
    run: async (a) => {
      await a.sleep(300);
      const before = a.events('reminder').length;
      await a.invoke('state:load');
      await a.sleep(500);
      const tooEarly = a.events('reminder').length;
      for (let i = 0; i < 60 && !a.events('reminder').length; i += 1) await a.sleep(250);
      return { before, tooEarly, said: a.events('reminder'), toasts: a.world.notes.filter((n) => n[0] === 'toast'), left: JSON.parse(a.read('reminders.json')).items.map((x) => x.id), id: a.world.id };
    },
  });
  assert.deepEqual([r.before, r.tooEarly], [0, 0], 'not while the page is still starting');
  assert.equal(r.said.length, 1);
  assert.match(r.said[0].note, /^اجتماع الأولياء \(كان (?:يوم \S+ )?الساعة [٠-٩]+:[٠-٩]{2} \S+\)$/);
  assert.equal(r.toasts.length, 1);
  assert.deepEqual(r.left, [2]);
  assert.equal(r.id, 'om.khalfoun.desktop3', 'Windows shows a notification only for a program that has said its name');
});

test('SHELL-7: a helper that ends while something is being written to it fails that one request; Khalfoun stays', async () => {
  const stray = []; const keep = (e) => stray.push(e.code || String(e)); process.on('uncaughtException', keep);
  try {
    // (a real child that never reads: a PowerShell being ended; the order is bigger than the pipe)
    const kid = () => spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { stdio: ['pipe', 'pipe', 'pipe'] });
    const host = new OfficeHost({ platform: 'win32', tempDir: await mkdtemp(join(tmpdir(), 'kh-epipe-')), timeoutMs: 400, spawnFn: kid });
    assert.equal((await host.call('put', { big: 'x'.repeat(3e6) })).ok, false);
    await new Promise((r) => { setTimeout(r, 400); });
    let c;
    const watcher = new WindowWatcher({ platform: 'win32', selfPid: 1, intervalMs: 1000, scriptDir: await mkdtemp(join(tmpdir(), 'kh-watch-')), toDip: (r) => r, getWorkArea: () => ({ x: 0, y: 0 }), onChange() {}, spawnFn: () => (c = kid()) });
    await watcher.start();
    c.stdin.destroy(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })); // what Node does when the reader is gone
    await new Promise((r) => { setTimeout(r, 200); });
    watcher.stop(); c.kill();
    assert.deepEqual(stray, []);
    host.close();
  } finally { process.off('uncaughtException', keep); }
});

test('SHELL-7: a broken line to a helper, or a folder that cannot be watched any more, never restarts him; a real fault still does', { skip: NO_WINDOWS }, async () => {
  const r = await mainApp({ run: async (a) => {
    const at = (e) => { process.emit('uncaughtException', e); return a.world.calls.filter((c) => c[0] === 'relaunch').length; };
    const err = (code, syscall) => Object.assign(new Error(`${syscall} ${code}`), { code, syscall });
    const n = [at(err('EPIPE', 'write')), at(err('ECONNRESET', 'read')), at(err('EPERM', 'watch')), at(new TypeError('x is not a function'))];
    await a.sleep(300);
    return [...n, /stray stream error: write EPIPE/.test(a.log())];
  } });
  assert.deepEqual(r, [0, 0, 0, 1, true]);
});

test('SHELL-12: after repeated crashes, or when his own window was closed, the desktop icon, the tray and the keys all bring him back', { skip: NO_WINDOWS }, async () => {
  const r = await mainApp({ run: async (a) => {
    const his = () => a.world.windows.filter((w) => !w.gone && String(w.url).includes('renderer'));
    const roads = {
      icon: () => a.app.emit('second-instance'), tray: () => a.world.tray.emit('click'),
      type: () => a.world.shortcuts.get('CommandOrControl+Shift+K')(), talk: () => a.world.shortcuts.get('CommandOrControl+Shift+Space')(),
      menu: () => a.world.menu.find((x) => x.label === 'الإعدادات').click(), come: () => a.world.menu.find((x) => x.label === 'تعال يا خلفون').click(),
    };
    await a.invoke('state:load');
    await a.invoke('action:run', { id: 1, type: 'open_tool', params: { tool: 'board' } }); await a.sleep(100);
    const out = {};
    for (const [name, press] of Object.entries(roads)) {
      const w = his()[0];
      w.webContents.crashed = true; w.hide(); // he rests after too many crashes
      press(); await a.sleep(60);
      const back = !w.webContents.crashed && w.isVisible();
      his()[0].close(); await a.sleep(20); // Alt+F4; the board is still open, so the program goes on
      const gone = his().length;
      press(); await a.sleep(60);
      out[name] = [back, gone, his().length];
    }
    out.quit = a.world.quit;
    return out;
  } });
  for (const road of ['icon', 'tray', 'type', 'talk', 'menu', 'come']) assert.deepEqual(r[road], [true, 0, 1], road);
  assert.equal(r.quit, false);
});

test('SECURITY-6: what he dictates into his programs is not copied into the log, only how long it was', { skip: NO_WINDOWS }, async () => {
  const log = await mainApp({ run: async (a) => {
    await a.invoke('action:run', { id: 1, type: 'type_text', params: { text: 'كلمة سر البوابة كذا وكذا' } });
    await a.invoke('action:run', { id: 2, type: 'open_url', params: { url: 'https://moe.gov.om' } });
    await a.sleep(300);
    return a.log();
  } });
  assert.match(log, /action type_text .*24 letters/);
  assert.doesNotMatch(log, /البوابة/);
  assert.match(log, /action open_url .*moe\.gov\.om/);
});
