// 3.20 Keeps the screen state (core/screen-state.js) fresh, cheapest first, when the page asks
// (every few seconds while the proactivity dial is on, and right before a «هذا» goes to Claude):
//   1. the window in front (one cheap call);
//   2. PowerPoint in front → its own text and places (no picture at all);
//   3. a quarter-size picture without hiding Khalfoun (no blink) → a 48×27 brightness grid →
//      what changed since last time, Khalfoun's own body, bubble and drawings left out;
//   4. while the screen is still moving (scrolling, a video) nothing is read; once it is calm:
//      a document's own text through UI Automation (Word, Edge/Chrome pages and PDFs), else
//      Windows OCR of the changed parts only (all of it on a new window or a new page);
//   5. Claude's eyes (look_screen with zoom) stay for when Claude needs them.
// Nothing here works off Windows; there it answers { ok: false, error: 'unsupported' }.

import { buildScreenState, withOverlay, lumaGrid, changedRegions, changedShare, readPlan, patchLines } from '../core/screen-state.js';
import { cleanLine, dropOwnLines } from '../core/screen-clean.js';

/**
 * «S\ttext\tx,y,w,h» (the selection) and «L\ttext\tx,y,w,h» (visible lines) from hands' ui_text;
 * «#OWN» when the window in front turned out to be Khalfoun's own (own: true, nothing read).
 */
export function parseUiText(data) {
  const lines = []; let selection = null;
  if (String(data || '').split('\n').some((r) => r.trim() === '#OWN')) return { lines, selection, own: true };
  for (const row of String(data || '').split('\n')) {
    const f = row.split('\t');
    if (f.length < 3 || !['S', 'L'].includes(f[0])) continue;
    const p = f[2].split(',').map(Number);
    if (p.length !== 4 || !p.every(Number.isFinite) || p[2] <= 0 || p[3] <= 0) continue;
    const it = { text: f[1], rect: { x: p[0], y: p[1], w: p[2], h: p[3] } };
    if (f[0] === 'S') { if (!selection) selection = it; } else lines.push(it);
  }
  return { lines, selection };
}

/**
 * @param {{eyes: {glance: Function, ocrLines: Function, read: Function, current: Function}, activeWindow: () => Promise<{title?: string, process?: string}|null>,
 *   hands?: {call: Function}, platform?: string, log?: Function, now?: () => number}} d
 */
export function createScreenWatch(d) {
  const platform = d.platform || process.platform;
  const now = d.now || (() => Date.now());
  let state = null; let grid = null; let gridSize = null;
  let lastWin = ''; let ocrKept = []; let pending = []; let busy = null;
  let selection = null; let changes = [];
  let lastOwn = []; // 5.3: Khalfoun's own places last given by the page (overlay pixels)
  const log = (...a) => d.log?.('screen state:', ...a);

  /** Overlay rects (the page's own things) → picture pixels. */
  const ownToPicture = (map, own) => (own || []).filter((r) => r && r.w > 0 && r.h > 0).map((r) => {
    const a = map.fromOverlay(r.x, r.y); const b = map.fromOverlay(r.x + r.w, r.y + r.h);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  });

  async function uiaText(map) {
    if (!d.hands) return null;
    // 5.3: the hands refuse to read Khalfoun's own window (his pids), should it be the one in front
    const skip = (d.ownPids?.() || []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 64);
    const r = await d.hands.call('ui_text', { skip, side: true }, 3000).catch(() => null);
    if (!r?.ok) return null;
    const u = parseUiText(r.data);
    if (u.own) { log('the window in front is Khalfoun\'s own: not read'); return null; }
    const pic = (rc) => { const a = map.fromPhysical(rc.x, rc.y); const b = map.fromPhysical(rc.x + rc.w, rc.y + rc.h); return { x: a.x, y: a.y, w: Math.max(1, b.x - a.x), h: Math.max(1, b.y - a.y) }; };
    return { lines: u.lines.map((l) => ({ text: l.text, box: pic(l.rect), source: 'uia' })), selection: u.selection ? { text: u.selection.text, box: pic(u.selection.rect) } : null };
  }

  function finish(input, map, sel) {
    const t = now();
    if (sel?.text) sel = { ...sel, text: cleanLine(sel.text) };
    if (sel?.text) {
      if (!selection || selection.text !== sel.text) selection = { ...sel, at: t };
    } else selection = null;
    changes = changes.filter((c) => t - c.at < 60000).slice(-8);
    const st = buildScreenState({ ...input, at: t, changes });
    state = withOverlay(st, (b) => map.boxToOverlay(b));
    if (selection) state.selection = { ...selection, ob: map.boxToOverlay(selection.box) };
    return state;
  }

  async function update({ own } = {}) {
    // 5.3: a list the page sent (even an empty one: nothing of his is up) is the truth; only a
    // missing list means «not told this time» and keeps the last one
    if (Array.isArray(own)) lastOwn = own;
    own = lastOwn;
    if (platform !== 'win32') return { ok: false, error: 'unsupported' };
    const t0 = now();
    const win = await d.activeWindow().catch(() => null);
    const proc = String(win?.process || '').toLowerCase().replace(/\.exe$/, '');
    const title = String(win?.title || '');
    const winKey = `${proc}|${title}`;
    const windowChanged = winKey !== lastWin;
    lastWin = winKey;
    const map = d.eyes.current();
    // PowerPoint: its own text, no picture
    if (readPlan({ process: proc })[0] === 'ppt') {
      const r = await d.eyes.read().catch(() => null);
      if (r?.ok && r.source === 'ppt') {
        if (windowChanged || state?.slide?.index !== r.slide?.index) changes.push({ box: { x: 0, y: 0, ...map.picture }, at: now() });
        grid = null; ocrKept = []; pending = [];
        const s = finish({ app: proc, window: title, slide: r.slide, text: r.lines.map((l) => ({ text: l.text, box: l.rect, source: 'ppt', ...(l.title ? { title: true } : {}) })) }, map, null);
        log('PowerPoint', `slide ${r.slide?.index}`, `${s.items.length} items`, `${now() - t0} ms`);
        return { ok: true, state: s };
      }
    }
    const small = await d.eyes.glance({ small: true }).catch(() => null);
    if (!small) return state ? { ok: true, state } : { ok: false, error: 'no_screen' };
    const size = small.shot.getSize();
    const g = lumaGrid(small.shot.toBitmap(), size.width, size.height);
    const sameSize = gridSize && gridSize.w === size.width && gridSize.h === size.height;
    const regions = grid && sameSize ? changedRegions(grid, g, { width: map.picture.width, height: map.picture.height, ignore: ownToPicture(map, own) }) : [];
    grid = g; gridSize = { w: size.width, h: size.height };
    if (regions.length) {
      const at = now();
      for (const r of regions.slice(0, 4)) changes.push({ box: { x: r.x, y: r.y, w: r.w, h: r.h }, at });
    }
    // still moving: wait for a calm look before reading (one look later)
    if (regions.length && !windowChanged && state) { pending.push(...regions); return { ok: true, state, moving: true }; }
    const toRead = [...pending, ...regions];
    pending = [];
    let plan = readPlan({ process: proc, windowChanged, regions: toRead, share: changedShare(toRead, map.picture.width, map.picture.height), hasPrev: Boolean(state) });
    // 5.3: Khalfoun himself is in front (the teacher clicked him): UIA would read his own window
    if (win?.behind) plan = plan.filter((p) => p !== 'uia_text');
    if (!plan.length) return { ok: true, state };
    let text = []; let sel = null;
    if (plan.includes('uia_text')) {
      const u = await uiaText(map);
      if (u && u.lines.length >= 3) { text = u.lines; sel = u.selection; } else if (u) sel = u.selection;
    }
    let ocr = ocrKept;
    if (!text.length) {
      const full = await d.eyes.glance().catch(() => null);
      if (full) {
        if (plan.includes('ocr_full')) ocr = await d.eyes.ocrLines(full);
        else {
          let fresh = [];
          for (const r of toRead.slice(0, 4)) fresh = fresh.concat(await d.eyes.ocrLines(full, r));
          ocr = patchLines(ocrKept, fresh, toRead);
        }
      }
      ocrKept = ocr;
    } else ocrKept = [];
    // 5.3: the glance does not hide Khalfoun: what OCR read on his body, bubble and drawings is his, not the page's
    const ocrPage = text.length ? [] : dropOwnLines(ocr, ownToPicture(map, own));
    const s = finish({ app: proc, window: title, text, ocr: ocrPage }, map, sel);
    log(plan.join('+'), `${s.items.length} items`, `${toRead.length} changed`, `${now() - t0} ms`);
    return { ok: true, state: s };
  }

  return {
    /** A fresh state (at most maxAge old); one reading at a time. */
    async get({ maxAge = 2000, own } = {}) {
      if (state && now() - state.at < maxAge) return { ok: true, state };
      if (busy) return busy;
      busy = update({ own }).catch((err) => { log('failed', String(err?.message || err)); return state ? { ok: true, state } : { ok: false, error: 'failed' }; }).finally(() => { busy = null; });
      return busy;
    },
    current: () => state,
    reset() { state = null; grid = null; ocrKept = []; pending = []; changes = []; lastWin = ''; }, // (Khalfoun's places are kept: they are not the page's)
  };
}
