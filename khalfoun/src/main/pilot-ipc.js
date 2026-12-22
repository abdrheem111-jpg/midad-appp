// 5.13 «الطيّار»: the page's door to the pilot (main/actions/pilot.js). One step per call; every step is
// checked again there (core/pilot.js cleanStep), and the executor checks the action itself.

/**
 * @param {{ipcMain: object, fromApp: (event: any) => boolean, pilot: () => object|null,
 *   begin?: () => void, done?: (lines: string[]) => void}} d begin: a new order (his hands are free
 *   again); done: what was done, for the mind's next turn
 */
export function registerPilotIpc(d) {
  d.ipcMain.handle('pilot:step', async (event, step) => {
    const p = d.pilot();
    if (!d.fromApp(event) || !p) return { ok: false, handOff: true, why: 'forbidden', ms: 0 };
    return p.step(step);
  });
  d.ipcMain.on('pilot:begin', (event) => { if (d.fromApp(event)) { d.begin?.(); d.pilot()?.begin(); } });
  d.ipcMain.on('pilot:stop', (event) => { if (d.fromApp(event)) d.pilot()?.stop(); });
  d.ipcMain.on('pilot:done', (event, lines) => {
    if (!d.fromApp(event) || !Array.isArray(lines)) return;
    d.done?.(lines.filter((l) => typeof l === 'string').map((l) => l.slice(0, 80)).slice(0, 12));
  });
}
