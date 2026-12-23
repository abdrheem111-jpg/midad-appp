// Khalfoun 3.21: he updates himself from the project's GitHub releases.
//
// Never in the middle of a lesson: a new version downloads quietly in the background and is
// installed when he is closed (or at once, when the teacher picks «ثبّت التحديث الحين» from his
// icon by the clock). No internet is normal in a school: a failed check is written down, never
// shown. Once the project is private the check finds nothing: that is quiet too (5.18), and new versions are
// downloaded by hand from the project's page.
//
// The updater (electron-updater's autoUpdater) is passed in, so tests run with a fake one.

const HOUR = 60 * 60 * 1000;

/**
 * @param {{updater: any, log?: (...a: any[]) => void, onReady?: (version: string) => void,
 *   enabled?: () => boolean, firstCheckMs?: number, everyMs?: number,
 *   setTimer?: Function, setRepeat?: Function}} d
 */
export function createUpdater(d) {
  const log = d.log || (() => {});
  const enabled = d.enabled || (() => true);
  const setTimer = d.setTimer || setTimeout;
  const setRepeat = d.setRepeat || setInterval;
  const u = d.updater;
  let ready = null; // the version waiting to be installed
  let checking = false;
  let closed = false; // the project's page is not open to everyone (private): asked again only the next time he starts

  u.autoDownload = true;
  u.autoInstallOnAppQuit = true; // installed when he is closed, never while he works
  u.allowPrerelease = false;
  u.allowDowngrade = false;
  u.logger = null; // his own log (below) is enough

  u.on('update-available', (info) => log('update available', info?.version));
  u.on('update-not-available', () => log('update: already the newest'));
  u.on('update-downloaded', (info) => {
    const version = String(info?.version || '');
    if (ready === version) return;
    ready = version;
    log('update downloaded', version, '(installed when Khalfoun is closed)');
    d.onReady?.(version);
  });
  u.on('error', (err) => log('update check failed', String(err?.message || err).slice(0, 200)));

  async function check() {
    if (checking || ready || closed || !enabled()) return false;
    checking = true;
    try {
      await u.checkForUpdates();
      return true;
    } catch (err) {
      closed = /\b40[134]\b/.test(String(err?.message || err));
      log('update check failed', String(err?.message || err).slice(0, 200));
      return false;
    } finally {
      checking = false;
    }
  }

  return {
    check,
    /** The first look a little after he starts (the lesson comes first), then every few hours. */
    start() {
      setTimer(() => { check(); }, d.firstCheckMs ?? 3 * 60 * 1000);
      setRepeat(() => { check(); }, d.everyMs ?? 6 * HOUR);
    },
    /** The teacher asked for it: close, install quietly, open again. */
    installNow() {
      if (!ready) return false;
      log('update: installing now', ready);
      u.quitAndInstall(true, true);
      return true;
    },
    get ready() { return ready; },
  };
}

/** What he tells the teacher once, when a new version is ready. */
export function readyText(version) {
  const v = String(version || '').replace(/\d/g, (c) => '٠١٢٣٤٥٦٧٨٩'[Number(c)]);
  return `نزلت نسخة جديدة من خلفون (${v}). تتثبت لحالها لما تسكّر خلفون، أو من أيقونته جنب الساعة: «ثبّت التحديث الحين».`;
}
