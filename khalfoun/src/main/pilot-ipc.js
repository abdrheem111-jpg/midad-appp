// 5.13 «الطيّار»: the page's door to the pilot (main/actions/pilot.js). One step per call; every step is
// checked again there (core/pilot.js cleanStep), and the executor checks the action itself.

/**
 * @param {{ipcMain: object, fromApp: (event: any) => boolean, pilot: () => object|null,
 *   plan?: (o: object, onStep: (s: object) => void) => Promise<object>, stopPlan?: () => void, send?: (type: string, payload: object) => void,
 *   begin?: () => void, done?: (lines: string[]) => void}} d plan: 5.18 the quick plan; its steps reach the page one by one (send); begin: a new order (his hands are free
 *   again); done: what was done, for the mind's next turn
 */
export function registerPilotIpc(d) {
  d.ipcMain.handle('pilot:step', async (event, step) => {
    const p = d.pilot();
    if (!d.fromApp(event) || !p) return { ok: false, handOff: true, why: 'forbidden', ms: 0 };
    return p.step(step);
  });
  // 5.18: an order the page did not understand → steps, each sent the moment it is written
  d.ipcMain.handle('pilot:plan', async (event, o) => {
    const text = String(o?.text || '').trim().slice(0, 600); const id = Number(o?.id) || 0;
    if (!d.fromApp(event) || !d.plan || !text) return { ok: false, end: 'off', steps: 0 };
    const line = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
    try {
      return await d.plan({ text, ...(o.look === true ? { look: true } : {}), pen: line(o.pen, 300), note: line(o.note, 500), done: (Array.isArray(o.done) ? o.done : []).filter((l) => typeof l === 'string').map((l) => l.slice(0, 80)).slice(0, 12) }, (step) => d.send?.('plan-step', { id, step }));
    } catch { return { ok: false, end: 'slow', steps: 0 }; }
  });
  d.ipcMain.on('pilot:begin', (event) => { if (d.fromApp(event)) { d.begin?.(); d.pilot()?.begin(); } });
  d.ipcMain.on('pilot:stop', (event) => { if (d.fromApp(event)) { d.stopPlan?.(); d.pilot()?.stop(); } });
  d.ipcMain.on('pilot:done', (event, lines) => {
    if (!d.fromApp(event) || !Array.isArray(lines)) return;
    d.done?.(lines.filter((l) => typeof l === 'string').map((l) => l.slice(0, 80)).slice(0, 12));
  });
}
