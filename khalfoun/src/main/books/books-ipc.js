// 5.4 «مكتبة الكتب»: the page's door to the teacher's books. Only the app's own page may call;
// a PDF is picked in Windows' own file box (the page never gives a path), every input is checked
// and cut, and the reading runs in main.

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const isId = (v) => typeof v === 'string' && /^[a-f0-9]{16}$/.test(v);

/**
 * @param {{ipcMain: object, fromApp: (event: object) => boolean, store: () => object|null,
 *   pickPdf: () => Promise<string|null>, onProgress?: (p: object) => void}} o
 */
export function registerBooksIpc({ ipcMain, fromApp, store, pickPdf, onProgress }) {
  const guard = (fn, empty = null) => async (event, ...a) => {
    if (!fromApp(event)) return null;
    const s = store();
    if (!s) return empty;
    return fn(s, ...a);
  };
  ipcMain.handle('books:list', guard(async (s) => ({ books: await s.list(), progress: s.progress() }), { books: [], progress: {} }));
  ipcMain.handle('books:lessons', guard((s, id) => s.lessons(isId(id) ? id : undefined), []));
  ipcMain.handle('books:add', guard(async (s, meta) => {
    const path = await pickPdf();
    if (!path) return { ok: false, error: 'cancelled' };
    const timer = onProgress ? setInterval(() => onProgress(s.progress()), 700) : null;
    try {
      return await s.addPdf(path, { subject: str(meta?.subject, 40), grade: str(meta?.grade, 20), title: str(meta?.title, 120) || undefined });
    } finally { if (timer) clearInterval(timer); onProgress?.({ busy: false }); }
  }));
  ipcMain.handle('books:improve', guard((s, id) => (isId(id) ? s.improve(id) : { ok: false, error: 'bad_id' })));
  ipcMain.handle('books:remove', guard((s, id) => (isId(id) ? s.remove(id) : false), false));
  ipcMain.handle('books:rename', guard((s, id, meta) => (isId(id) ? s.rename(id, { title: str(meta?.title, 120), subject: meta?.subject == null ? undefined : str(meta.subject, 40), grade: meta?.grade == null ? undefined : str(meta.grade, 20) }) : false), false));
  ipcMain.handle('books:ask', guard((s, q) => s.lookup(str(q, 300)), { ok: false, text: '' }));
}
