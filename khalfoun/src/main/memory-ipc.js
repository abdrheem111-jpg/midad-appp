// The page's door to the long memory (3.14): the memory panel (see, search, edit, pin,
// delete, encrypt, download the meaning model) and the classic brain's quick recall. Only the
// app's own page may call; every input is checked and cut; vectors never leave main.

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
const time = (v) => (Number.isFinite(v) ? v : undefined);
const strip = (r) => { if (!r || typeof r !== 'object') return r; const { vec, vecModel, ...rest } = r; return rest; };

/**
 * @param {{ipcMain: object, fromApp: (event: object) => boolean, db: () => object|null,
 *   model: {status: () => Promise<object>, download: () => Promise<object>}, notes?: (text: string) => Promise<number>}} o
 *   notes: forgets the same words in what the mind noted about him
 */
export function registerMemoryIpc({ ipcMain, fromApp, db, model, notes = async () => 0 }) {
  const guard = (fn, empty = null) => async (event, ...a) => {
    if (!fromApp(event)) return null;
    const d = db();
    if (!d) return empty;
    return fn(d, ...a);
  };
  ipcMain.handle('memory:list', guard(async (d) => ({ ...d.list(), model: await model.status() })));
  ipcMain.handle('memory:search', guard(async (d, q) => {
    const query = str(q?.query, 200) ?? '';
    const hits = await d.recall({ query, from: time(q?.from), to: time(q?.to), limit: Math.min(20, Math.max(1, Number(q?.limit) || 8)), history: q?.history === true });
    return hits.map((h) => ({ ...h, item: strip(h.item) }));
  }, []));
  ipcMain.handle('memory:remember', guard((d, text) => {
    const t = str(text, 300);
    if (!t || t.trim().length < 3) return null;
    const r = d.remember({ text: t, source: 'teacher' });
    return { op: r.op, fact: strip(r.fact), closed: strip(r.closed) };
  }));
  ipcMain.handle('memory:forget', guard(async (d, text) => { const t = str(text, 200); return t ? d.forget(t).length + ((await notes(t)) || 0) : 0; }, 0));
  ipcMain.handle('memory:edit', guard((d, id, text) => { const i = str(id, 40); const t = str(text, 600); return Boolean(i && t && t.trim() && d.edit(i, t)); }, false));
  ipcMain.handle('memory:pin', guard((d, id, on) => { const i = str(id, 40); return Boolean(i && d.pin(i, Boolean(on))); }, false));
  ipcMain.handle('memory:delete', guard((d, id) => { const i = str(id, 40); return Boolean(i && d.remove(i)); }, false));
  ipcMain.handle('memory:encrypt', guard((d, on) => d.setEncrypt(Boolean(on)), false));
  ipcMain.handle('memory:model', async (event) => (fromApp(event) ? model.download() : null));
  ipcMain.on('memory:said', (event, text, period) => {
    if (!fromApp(event)) return;
    const t = str(text, 200);
    if (t) db()?.said(t, str(period, 60) || '');
  });
}
