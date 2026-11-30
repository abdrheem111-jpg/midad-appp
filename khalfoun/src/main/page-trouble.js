// When Khalfoun's page crashes or freezes, the teacher's computer must never look frozen.
// The overlay covers the whole screen and is on top: if it was catching the mouse at that
// moment (Khalfoun or a panel under the pointer), every click would land on a dead page.
// So the mouse is given back to the desktop first, then the page is brought back.

const STUCK_MS = 10000; // frozen this long: the page is restarted
const MAX_CRASHES = 3; // in two minutes: then it rests (hidden) and the teacher is told

/**
 * @param {{win: any, log: (...a:any[]) => void, notify?: (text: string) => void, reload?: () => void, now?: () => number, setTimer?: Function, clearTimer?: Function, smoke?: boolean}} d
 */
export function watchPage(d) {
  const now = d.now || Date.now;
  const setT = d.setTimer || setTimeout; const clearT = d.clearTimer || clearTimeout;
  let crashes = [];
  let stuckTimer = null;
  const alive = () => d.win && !d.win.isDestroyed();
  const freeMouse = () => { if (alive()) { try { d.win.setIgnoreMouseEvents(true, { forward: true }); } catch { /* gone */ } } };
  const reload = () => { if (!alive()) return; d.log('page reloaded'); (d.reload || (() => d.win.webContents.reload()))(); };

  function crashed(details) {
    freeMouse();
    d.log('page crashed:', details);
    const t = now();
    crashes = crashes.filter((c) => t - c < 120000);
    crashes.push(t);
    if (d.smoke) return;
    if (crashes.length <= MAX_CRASHES) setT(reload, 1000);
    else {
      d.log('page crashed too often: resting');
      try { d.win.hide(); } catch { /* gone */ }
      d.notify?.('خلفون تعب شوي وارتاح 😴 افتحه من أيقونته جنب الساعة.');
    }
  }
  function unresponsive() {
    freeMouse();
    d.log('page not responding');
    clearT(stuckTimer);
    stuckTimer = setT(() => {
      stuckTimer = null;
      if (!alive()) return;
      d.log('page still frozen: restarting it');
      // the crash handler (crashed) then reloads it — once
      try { d.win.webContents.forcefullyCrashRenderer(); } catch { setT(reload, 500); }
    }, STUCK_MS);
  }
  function responsive() { clearT(stuckTimer); stuckTimer = null; d.log('page responding again'); }
  return { crashed, unresponsive, responsive };
}
