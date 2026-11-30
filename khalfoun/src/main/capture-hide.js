// Khalfoun must never appear in his own pictures of the screen. Two ways:
//   'opacity' (the default, the way that has always worked): the overlay turns invisible for a
//              moment (a short blink on the class screen), the screen is captured, it comes back.
//   'protect': Windows is asked to leave the window out of captures (SetWindowDisplayAffinity,
//              Electron's setContentProtection) only while the screen is captured — no blink. It is
//              never left on: it would also hide Khalfoun from Teams sharing and from projectors
//              that work by capturing the screen, and on Windows older than 10 (2004) it paints
//              the window black instead (the whole screenshot would be black).
//   'auto':    reserved for a later self-test (a canary dot that must not be in the picture);
//              until then it means 'opacity'.

export const CAPTURE_HIDE_MODES = ['opacity', 'protect', 'auto'];

/** The way actually used for this setting on this system. */
export function captureHideMode(setting, platform = process.platform) {
  if (setting === 'protect' && platform === 'win32') return 'protect';
  return 'opacity';
}

/**
 * @param {{win: () => any, mode: () => string, platform?: string, log?: Function, sleep?: (ms: number) => Promise<void>, blinkMs?: number}} d
 * @returns {(fn: () => Promise<any>) => Promise<any>}
 */
export function createHider(d) {
  const sleep = d.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const platform = d.platform || process.platform;
  let told = '';
  return async function hideWhile(fn) {
    const w = d.win();
    const alive = w && !(w.isDestroyed?.());
    const mode = captureHideMode(d.mode?.(), platform);
    if (mode !== told) { told = mode; d.log?.('capture: Khalfoun is kept out of screen pictures by', mode, d.mode?.() === 'auto' ? '(auto: the self-test is not built yet)' : ''); }
    if (!alive) return fn();
    if (mode === 'protect') {
      try { w.setContentProtection(true); } catch (err) { d.log?.('capture: content protection failed:', String(err?.message || err)); return opacity(w, fn); }
      await sleep(60); // one or two frames for the compositor
      try { return await fn(); } finally { try { if (!w.isDestroyed?.()) w.setContentProtection(false); } catch { /* closed */ } }
    }
    return opacity(w, fn);
  };

  async function opacity(w, fn) {
    w.setOpacity(0);
    await sleep(d.blinkMs ?? 160);
    try { return await fn(); } finally { if (!w.isDestroyed?.()) w.setOpacity(1); }
  }
}
