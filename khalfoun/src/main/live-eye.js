// 5.15 «عين حية»: Khalfoun knows the window's buttons before the teacher gives his order. The watching itself
// is in hands.ps1 (class KUia: Pump and Reader), in the hands' own process, so a press lands on the very button
// that was read. Here is only when it watches, what it must never read, and the word that an order is near:
//   • on while the setting is on and Khalfoun is not stopped (the emergency stop closes the eye too);
//   • soon(): he began to speak, or opened the box: the window is read again every 0.8 s until he is done;
//   • what it reads stays in that process, one window at a time, until an order asks for it.

import { EYE_SKIPS } from '../core/privacy.js';

/** How long after his first word an order may still come. */
export const SOON_MS = 8000;

/** hands.ps1 «eye» → numbers for the log and the checks (never what a window says). */
export function parseEye(data) {
  const f = String(data || '').split('\t');
  if (f.length < 10) return null;
  const n = (i) => Number(f[i]) || 0;
  return { on: f[0] === 'on', reads: n(1), reused: n(2), readMs: n(3), lastTook: n(4), notices: n(5), marks: n(6), reading: f[7], items: n(8), ready: f[9].trim() === '1' };
}

/**
 * @param {{host: () => ({child: any, ready: boolean, call: Function}|null), wanted: () => boolean, ownPids: () => number[],
 *   start?: () => Promise<any>, log?: (...a: any[]) => void, now?: () => number, platform?: string}} d
 */
export function createLiveEye(d) {
  const now = d.now || Date.now;
  const log = d.log || (() => {});
  const platform = d.platform || process.platform;
  let told = null; // the helper that was told, and what
  let last = -1e9;

  /** Tells the hands' process what it does not know yet: nothing goes when nothing changed. */
  async function apply() {
    if (platform !== 'win32') return false;
    const host = d.host();
    if (!host?.ready) return false;
    const on = Boolean(d.wanted());
    if (told && told.child === host.child && told.on === on) return on;
    if (!on && (!told || told.child !== host.child)) { told = { child: host.child, on }; return false; } // (a new helper starts with it closed)
    const mine = { child: host.child, on }; told = mine;
    const r = await host.call('eye', { on, own: d.ownPids(), ...EYE_SKIPS }, 8000).catch(() => null);
    // (it may still reach the hands after we stopped waiting: whatever comes next is sent, «shut» above all)
    if (!r?.ok) { if (told === mine) told = { child: mine.child, on: null }; log('eye:', `did not ${on ? 'open' : 'close'} (${r?.error || '?'})`); return false; }
    log('eye:', on ? 'open' : 'closed');
    return on;
  }

  /** An order may be coming. Never waited for. */
  async function soon(ms = SOON_MS) {
    if (platform !== 'win32' || !d.wanted() || now() - last < 400) return;
    last = now();
    await d.start?.();
    if (await apply()) await d.host()?.call('eye', { soon: ms }, 4000).catch(() => null);
  }

  async function info() {
    const r = d.host()?.ready ? await d.host().call('eye', {}, 4000).catch(() => null) : null;
    return r?.ok ? parseEye(r.data) : null;
  }

  return { apply, soon, info };
}
