import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createUpdater, readyText } from '../src/main/updater.js';

/** electron-updater's autoUpdater, as far as Khalfoun uses it. */
function fakeUpdater({ fail = false } = {}) {
  const u = new EventEmitter();
  u.checks = 0;
  u.installs = [];
  u.checkForUpdates = async () => { u.checks += 1; if (fail) throw new Error('net::ERR_INTERNET_DISCONNECTED'); return null; };
  u.quitAndInstall = (silent, relaunch) => u.installs.push([silent, relaunch]);
  return u;
}

test('a new version downloads quietly and waits for him to be closed (never restarts in a lesson)', async () => {
  const u = fakeUpdater();
  const ready = [];
  const up = createUpdater({ updater: u, onReady: (v) => ready.push(v) });
  assert.equal(u.autoDownload, true);
  assert.equal(u.autoInstallOnAppQuit, true);
  assert.equal(u.allowPrerelease, false);
  assert.equal(up.installNow(), false); // nothing ready: nothing happens
  assert.equal(await up.check(), true);
  u.emit('update-downloaded', { version: '3.21.1' });
  u.emit('update-downloaded', { version: '3.21.1' }); // told once
  assert.deepEqual(ready, ['3.21.1']);
  assert.equal(up.ready, '3.21.1');
  assert.deepEqual(u.installs, []); // he does not close himself
  assert.equal(await up.check(), false); // already waiting: no more checks
  assert.equal(u.checks, 1);
  // the teacher picks «ثبّت التحديث الحين»: quietly, and he opens again
  assert.equal(up.installNow(), true);
  assert.deepEqual(u.installs, [[true, true]]);
});

test('no internet at school: the check fails quietly and is written down only', async () => {
  const u = fakeUpdater({ fail: true });
  const logs = [];
  const up = createUpdater({ updater: u, log: (...a) => logs.push(a.join(' ')) });
  assert.equal(await up.check(), false);
  u.emit('error', new Error('net::ERR_NAME_NOT_RESOLVED'));
  assert.equal(logs.filter((l) => l.startsWith('update check failed')).length, 2);
});

test('switched off from his icon: no checks at all', async () => {
  const u = fakeUpdater();
  let on = false;
  const up = createUpdater({ updater: u, enabled: () => on });
  assert.equal(await up.check(), false);
  assert.equal(u.checks, 0);
  on = true;
  assert.equal(await up.check(), true);
});

test('the first look waits a few minutes after he starts, then every six hours', () => {
  const timers = [];
  const up = createUpdater({ updater: fakeUpdater(), setTimer: (f, ms) => timers.push(['once', ms]), setRepeat: (f, ms) => timers.push(['every', ms]) });
  up.start();
  assert.deepEqual(timers, [['once', 180000], ['every', 21600000]]);
});

test('the teacher is told once, in Arabic digits, how it gets installed', () => {
  assert.match(readyText('3.21.1'), /٣\.٢١\.١/);
  assert.match(readyText('3.21.1'), /لما تسكّر خلفون/);
  assert.match(readyText('3.21.1'), /ثبّت التحديث الحين/);
});

test('the installer is published to this project\'s GitHub releases, unsigned updates allowed', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(pkg.build.publish, [{ provider: 'github', owner: 'abdrheem111-jpg', repo: 'midad-appp', releaseType: 'release' }]);
  assert.equal(pkg.build.win.publisherName, undefined); // no signature check until the installer is signed
  assert.ok(pkg.dependencies['electron-updater']);
  // building never publishes by itself: CI publishes only from Khalfoun's main branch
  assert.match(pkg.scripts['dist:win'], /--publish never/);
});

test('5.18: the project is private: nothing is shown, and it is not asked again until he starts again', async () => {
  let asked = 0; const lines = []; const u = { on() {}, checkForUpdates: async () => { asked += 1; throw new Error('HttpError: 404 "method: GET url: https://github.com/…/releases.atom"'); } };
  let told = 0; const up = createUpdater({ updater: u, log: (...a) => lines.push(a.join(' ')), onReady: () => { told += 1; } });
  assert.equal(await up.check(), false); assert.equal(await up.check(), false); assert.equal(asked, 1); assert.equal(told, 0); assert.equal(lines.length, 1);
  // no internet is another thing: asked again later
  let n = 0; const off = createUpdater({ updater: { on() {}, checkForUpdates: async () => { n += 1; throw new Error('net::ERR_INTERNET_DISCONNECTED'); } } }); await off.check(); await off.check(); assert.equal(n, 2);
});
