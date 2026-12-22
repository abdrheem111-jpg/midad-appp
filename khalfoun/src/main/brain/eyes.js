// What Claude sees: the primary screen at its real resolution, sent as a picture of at most
// 1568 px on the long side (what Claude reads best), with the text on it as numbered lines and
// where each line is: from PowerPoint itself when it is in front, else Windows' OCR (Arabic and
// English engines, merged; small text read again enlarged). Every coordinate Claude uses is in
// that picture; this module turns them into physical pixels (the mouse) and overlay pixels (ink).

import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findOnScreen } from '../../core/screen-find.js';
import { numberLines, linesHint, resolveTarget, officeRects, officeLines, screenHash, LruCache, upscaleFor, medianHeight } from '../../core/screen-text.js';
import { doubtfulLines, betterReading, rereadRect, lineDoubt } from '../../core/ocr-check.js';
import { parseOcrOutput } from '../ocr.js';
import { bmpFromBgra } from './bmp.js';
import { maskBitmap } from '../../core/privacy.js';
import { nameBoxes } from '../../core/outbound.js';
import { changedRegions } from '../../core/screen-state.js';

export const PICTURE_MAX = 1568;
// Claude's own resize limit is on the area too (about 1.15 megapixels): a 1568×882 picture would be
// made smaller again on the way, and every click would land off by several percent.
export const PICTURE_AREA = 1_150_000;

/** Picture pixels per physical pixel, for a screen of this physical size. */
export function pictureScale(width, height, max = PICTURE_MAX, area = PICTURE_AREA) {
  return Math.max(1, Math.max(width, height) / max, Math.sqrt((width * height) / area));
}

/**
 * Pure mapping between the picture, the physical screen and the overlay window.
 * @param {{bounds: {x:number,y:number,width:number,height:number}, workArea: {x:number,y:number}, scaleFactor: number}} display
 */
export function screenMap(display, max = PICTURE_MAX, area = PICTURE_AREA) {
  const sf = display.scaleFactor || 1;
  const W = Math.round(display.bounds.width * sf);
  const H = Math.round(display.bounds.height * sf);
  const s = pictureScale(W, H, max, area);
  const ox = Math.round(display.bounds.x * sf); const oy = Math.round(display.bounds.y * sf);
  const offX = display.workArea.x - display.bounds.x; const offY = display.workArea.y - display.bounds.y;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const map = {
    physical: { width: W, height: H },
    picture: { width: Math.round(W / s), height: Math.round(H / s) },
    scale: s,
    pictureScale: () => s / sf, // picture px -> overlay px factor
    toPhysical: (x, y) => ({ x: ox + clamp(Math.round(x * s), 0, W - 1), y: oy + clamp(Math.round(y * s), 0, H - 1) }),
    toOverlay: (x, y) => ({ x: Math.round((x * s) / sf - offX), y: Math.round((y * s) / sf - offY) }),
    boxToOverlay: (b) => {
      const p = map.toOverlay(b.x, b.y);
      return { x: p.x, y: p.y, w: Math.max(1, Math.round((b.w * s) / sf)), h: Math.max(1, Math.round((b.h * s) / sf)) };
    },
    fromPhysical: (x, y) => ({ x: Math.round((x - ox) / s), y: Math.round((y - oy) / s) }),
    fromOverlay: (x, y) => ({ x: ((x + offX) * sf) / s, y: ((y + offY) * sf) / s }),
    size: () => map.picture,
  };
  return map;
}

/** Mean brightness (BGRA) of 48×27 cells, every pixel counted: one changed word is seen. */
export function meanGrid(buf, width, height, gw = 48, gh = 27) {
  const sum = new Float64Array(gw * gh); const n = new Uint32Array(gw * gh);
  for (let y = 0; y < height; y += 1) {
    const gy = Math.floor((y * gh) / height) * gw;
    for (let x = 0; x < width; x += 1) { const i = (y * width + x) * 4; const k = gy + Math.floor((x * gw) / width); sum[k] += buf[i] * 0.114 + buf[i + 1] * 0.587 + buf[i + 2] * 0.299; n[k] += 1; }
  }
  return Uint8Array.from(sum, (v, k) => (n[k] ? Math.round(v / n[k]) : 0));
}

/** 5.15: how long a picture taken ahead stands for the screen, when nothing is known to have changed. */
export const AHEAD_MS = 3500;
/** …and after this long it is compared with the screen before it is used. */
export const LOOK_AGAIN_MS = 1500;

/**
 * @param {{electron: {screen: any, desktopCapturer: any}, ocrImage?: Function, hideWhile: (fn: () => Promise<any>) => Promise<any>,
 *   activeWindow?: () => Promise<{title?: string, process?: string}|null>, stamp?: () => Promise<string>, platform?: string, log?: Function}} deps
 *   stamp (5.15): changes whenever the window in front may have changed; '' when nobody can tell
 */
export function createEyes(deps) {
  const { screen, desktopCapturer } = deps.electron;
  const platform = deps.platform || process.platform;
  const current = () => screenMap(screen.getPrimaryDisplay());

  async function capture() {
    const display = screen.getPrimaryDisplay();
    const map = screenMap(display);
    const shot = await deps.hideWhile(async () => {
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: map.physical });
      const source = sources.find((s) => s.display_id === String(display.id)) || sources[0];
      return source?.thumbnail || null;
    });
    if (!shot || shot.isEmpty?.()) return null;
    const safe = await masked(shot);
    if (!safe) return null;
    return { shot: safe, map, display };
  }

  /** Paints over the OCR words that belong to a student's name (physical pixels, like the words). */
  async function hideNames(shot, words, students) {
    const rects = nameBoxes(words, students);
    if (!rects.length || !deps.electron.nativeImage) return shot;
    const size = shot.getSize();
    const buf = Buffer.from(shot.toBitmap());
    const n = maskBitmap(buf, size.width, size.height, rects);
    if (!n) return shot;
    deps.log?.('privacy: hid', n, 'name word(s) in the picture');
    return deps.electron.nativeImage.createFromBitmap(buf, { width: size.width, height: size.height });
  }

  /** Covers camera and video-call windows (students' faces) before the picture is used at all. */
  async function masked(shot) {
    if (!deps.sensitiveRects || !deps.electron.nativeImage) return shot;
    let rects = [];
    // if the windows cannot be listed, the picture is not used at all (it could show the class): one more try, then no
    try { rects = await deps.sensitiveRects(); } catch {
      try { rects = await deps.sensitiveRects(); } catch { deps.log?.('privacy: windows could not be checked: the screen is not used'); return null; }
    }
    if (!rects.length) return shot;
    const size = shot.getSize();
    const buf = Buffer.from(shot.toBitmap());
    const n = maskBitmap(buf, size.width, size.height, rects);
    if (!n) return shot;
    deps.log?.('privacy: covered', n, 'window(s) before the screen was used', rects.map((r) => r.why).join(','));
    return deps.electron.nativeImage.createFromBitmap(buf, { width: size.width, height: size.height });
  }

  // What Windows' OCR can do on this PC (from ocr_init): its languages and the largest picture.
  let ocrInfo = { langs: null, max: 0 };
  const maxDim = () => Math.min(ocrInfo.max > 0 ? ocrInfo.max : 4000, 4000);
  const cache = new LruCache(6);
  const CACHE_MS = 3000;
  let bmpWorks = true; // Windows' OCR reads BMP files; if this PC's ever refuses one, PNG it is
  /** A fingerprint of the (masked) screen: the same screen is not read twice. */
  function hashOf(img) {
    try { const small = img.resize({ width: 64, height: 36, quality: 'good' }); return screenHash(small.toBitmap(), 64, 36); } catch { return ''; }
  }

  /**
   * Reads the words of the screen (physical pixels): the fast way is the long-lived hands process
   * (OCR engines already loaded), else a one-off PowerShell. region (physical pixels) is cut out
   * and enlarged first; scale enlarges the whole screen (small letters on a laptop).
   */
  async function ocrWords(shot, { region = null, scale = 1, hash = '' } = {}) {
    if (platform !== 'win32') return [];
    let img = shot; let ox = 0; let oy = 0; let k = 1;
    try {
      if (region) { img = shot.crop(region); ox = region.x; oy = region.y; }
      const sz = img.getSize();
      k = region ? upscaleFor(sz.width, sz.height, { maxDim: maxDim() }) : Math.max(1, Math.min(scale, Math.floor(maxDim() / Math.max(sz.width, sz.height)) || 1));
      if (k > 1) img = img.resize({ width: sz.width * k, height: sz.height * k, quality: 'best' });
    } catch { img = shot; ox = 0; oy = 0; k = 1; }
    const key = hash ? `${hash}|${region ? `${region.x},${region.y},${region.width},${region.height}` : 'all'}|${k}` : '';
    // (only for a few seconds: a tiny change — one digit typed on a white page — may not change the fingerprint)
    if (key) { const c = cache.get(key); if (c && Date.now() - c.at < CACHE_MS) return c.words; }
    const dir = await mkdtemp(join(tmpdir(), 'khalfoun-eyes-'));
    let file = join(dir, 's.png');
    try {
      // a BMP is made in milliseconds; the PNG (slow on a big screen) only if this PC's OCR refused a BMP
      const t0 = Date.now();
      let bmp = null;
      if (bmpWorks && deps.hands) { try { const sz = img.getSize(); bmp = bmpFromBgra(img.toBitmap(), sz.width, sz.height); } catch { bmp = null; } }
      if (bmp) { file = join(dir, 's.bmp'); await writeFile(file, bmp); } else await writeFile(file, img.toPNG());
      const made = Date.now() - t0;
      let r = null;
      if (deps.hands) {
        let h = await deps.hands.call('ocr', { path: file, langs: ['ar', 'en'] }, 25000);
        if (bmp && !h?.ok && !/timeout|time out|busy/i.test(String(h?.error || ''))) {
          bmpWorks = false; // a decode error: this PC's OCR does not take BMPs (a slow moment is not that)
          deps.log?.('eyes: OCR refused a BMP, back to PNG', h?.error || '');
          file = join(dir, 's.png'); await writeFile(file, img.toPNG());
          h = await deps.hands.call('ocr', { path: file, langs: ['ar', 'en'] }, 25000);
        }
        r = h?.ok ? parseOcrOutput(h.data) : null;
      }
      if (made > 120) deps.log?.('eyes: picture for OCR', `${bmp ? 'bmp' : 'png'} ${made} ms`);
      if (!r && deps.ocrImage) r = await deps.ocrImage(file, { words: true });
      let words = r?.ok ? r.data.words || [] : [];
      if (k > 1 || ox || oy) words = words.map((w) => ({ ...w, x: Math.round(ox + w.x / k), y: Math.round(oy + w.y / k), w: Math.max(1, Math.round(w.w / k)), h: Math.max(1, Math.round(w.h / k)) }));
      if (key && words.length) cache.set(key, { at: Date.now(), words: words });
      return words;
    } catch { return []; } finally { rm(dir, { recursive: true, force: true }).catch(() => {}); }
  }

  /** The whole screen's words; read again at twice the size when the letters are tiny. */
  async function screenWords(shot, hash) {
    let words = await ocrWords(shot, { hash });
    const mh = medianHeight(words);
    if (words.length && mh > 0 && mh < 13) {
      const big = await ocrWords(shot, { hash, scale: 2 });
      deps.log?.('eyes: small letters', `${mh}px`, '→ read again enlarged:', `${big.length} words (was ${words.length})`);
      if (big.length >= words.length) words = big;
    }
    return words;
  }

  // The last reading, reused by find_text when nothing was done on the screen since.
  let last = null;
  let changes = 0;
  let acts = 0; // only real actions (clicks, keys…): Khalfoun's own ink does not change the screen under it
  const fresh = () => last && last.changes === changes && Date.now() - last.at < 4000;
  let lastText = null; // { text: ScreenText, acts, at } — what Claude was last shown, for point_at

  /**
   * A piece of the screen as a picture, for a playful effect on it (a question crumpled into a
   * ball...): the region in picture pixels → a PNG at the overlay's size and where it sits there.
   */
  async function snap(region, { max = 1800, overlay = false, minWidth = 0 } = {}) {
    const c = await capture();
    if (!c) return { ok: false, error: 'no_screen' };
    const { shot, map } = c;
    if (overlay) { // a rectangle the teacher drew on the overlay (overlay pixels) → picture pixels
      const a = map.fromOverlay(region.x, region.y); const b = map.fromOverlay(region.x + region.w, region.y + region.h);
      region = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    }
    const p1 = map.toPhysical(region.x, region.y); const p2 = map.toPhysical(region.x + region.w, region.y + region.h);
    const size = shot.getSize();
    const x = Math.max(0, Math.min(size.width - 8, p1.x)); const y = Math.max(0, Math.min(size.height - 8, p1.y));
    const rect = { x, y, width: Math.max(8, Math.min(size.width - x, p2.x - p1.x)), height: Math.max(8, Math.min(size.height - y, p2.y - p1.y)) };
    let img = shot.crop(rect);
    if (rect.width > max) img = img.resize({ width: max, quality: 'best' }); // plenty for an animation; the board keeps more
    // a small question is enlarged for real (sharp up to 3×), so the board shows it big (review E3)
    else if (minWidth && rect.width < minWidth) img = img.resize({ width: Math.round(rect.width * Math.min(3, minWidth / rect.width)), quality: 'best' });
    const o1 = map.toOverlay(region.x, region.y); const o2 = map.toOverlay(region.x + region.w, region.y + region.h);
    return { ok: true, image: `data:image/png;base64,${img.toPNG().toString('base64')}`, rect: { x: o1.x, y: o1.y, w: Math.max(4, o2.x - o1.x), h: Math.max(4, o2.y - o1.y) } };
  }

  // 5.15 «عين حية»: the picture taken before it is asked for. It is used only when nothing happened in between.
  let ready = null; // {at, stamp, acts, when, promise, got, grid, own}
  let lastStart = 0;
  const stampNow = async () => { try { return String(await deps.stamp?.() || ''); } catch { return ''; } };
  const still = (r, stamp, keepMs) => r.acts === acts && Date.now() - r.at < keepMs && (r.stamp ? r.stamp === stamp : r.when === 'end');

  /**
   * when 'start': he has just begun to speak; 'end': his sentence ended and its words are being recognised.
   * What the start took is kept at the end when nothing happened in the window and the screen still looks the same
   * (a quarter-size look, without hiding Khalfoun; own: his places, left out). Else a new picture is taken.
   */
  async function ahead(when = 'end', { own = [] } = {}) {
    const stamp = await stampNow();
    // no stamp: nobody could tell later whether it is still true. And Khalfoun is hidden for the moment of the picture,
    // so not one more at every breath of a long talk
    if (when === 'start' && (!stamp || Date.now() - lastStart < 6000)) return;
    if (when === 'start') lastStart = Date.now();
    const old = ready;
    if (old && still(old, stamp, old.stamp ? AHEAD_MS * 2 : 2500)) {
      if (when === 'start' || !old.stamp || (old.when === 'end' && Date.now() - old.at < LOOK_AGAIN_MS)) return;
      await old.promise;
      if (await looksSame(old, own)) { old.at = Date.now(); old.own = own; return; }
      if (ready !== old) return; // his sentence took it meanwhile
    } else if (old && old.when === 'start') deps.log?.('claude look: a new picture,', old.acts !== acts ? 'he did something' : old.stamp !== stamp ? 'the window changed' : 'the first is old');
    const mine = { at: Date.now(), stamp, acts, when, own, promise: null, got: null };
    ready = mine;
    setTimeout(() => { if (ready === mine) ready = null; }, 20000).unref?.(); // not kept after its sentence
    // what the screen looked like at that moment, by the same small look that it is compared with later
    mine.promise = shoot({}, () => { if (stamp) mine.grid = smallGrid(); }).catch(() => null);
    mine.got = await mine.promise;
  }

  /** The brightness of the screen in 48×27 cells: enough to see a page turn or a video, never to read. */
  const smallGrid = async () => { try { const g = await glance({ small: true }); const z = g.shot.getSize(); return { map: g.map, cells: meanGrid(g.shot.toBitmap(), z.width, z.height) }; } catch { return null; } };

  async function looksSame(r, own = []) {
    if (!r.grid || !r.got?.ok) return false;
    const [a, b] = await Promise.all([r.grid, smallGrid()]);
    if (!a || !b) return false;
    const { map } = b; const pic = map.picture;
    const ignore = own.filter((o) => o && o.w > 0 && o.h > 0).map((o) => { const p = map.fromOverlay(o.x, o.y); const q = map.fromOverlay(o.x + o.w, o.y + o.h); return { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y }; });
    const moved = changedRegions(a.cells, b.cells, { width: pic.width, height: pic.height, ignore });
    if (moved.length) deps.log?.('claude look: the screen changed since the picture', moved.slice(0, 3).map((m) => `${m.x},${m.y} ${m.w}×${m.h}`).join(' · '));
    return !moved.length;
  }

  /**
   * The picture taken ahead, if it is still what the screen shows (null otherwise). wait false: only if it is done already.
   * said: it is for the very sentence it was taken for. Only then may it be one without a stamp (nobody can check it).
   */
  async function takeReady(wait = true, said = false) {
    const r = ready;
    if (!r || (!wait && !r.got) || (!said && !r.stamp)) return null;
    ready = null; // used once: the next look is a new one
    if (!still(r, await stampNow(), r.stamp ? AHEAD_MS * 2 : 15000)) return null;
    const got = await r.promise;
    if (!got?.ok || (r.stamp && !still(r, await stampNow(), AHEAD_MS * 3))) return null;
    // Claude may ask for it some seconds after his words: a page that moved by itself since then is looked at anew
    if (r.stamp && Date.now() - r.at > LOOK_AGAIN_MS && !(await looksSame(r, r.own))) return null;
    deps.log?.('claude look: ready since', r.when === 'start' ? 'he began to speak' : 'he stopped talking', `${Date.now() - r.at} ms`);
    // the mouse may have moved since («هذا» while he points at it)
    const cur = screen.getCursorScreenPoint(); const sf = screen.getPrimaryDisplay().scaleFactor || 1;
    return { ...got, cursor: current().fromPhysical(Math.round(cur.x * sf), Math.round(cur.y * sf)) };
  }

  /** His sentence was not about the screen: a picture nobody can check later goes; one with a stamp waits for look_screen. */
  function leave() { if (ready && !ready.stamp) ready = null; }

  /** look_screen, and the picture that goes with a sentence about the screen. */
  async function look(o = {}) {
    return (o.zoom ? null : await takeReady(true, o.said === true)) || shoot(o);
  }

  async function shoot({ zoom } = {}, taken = null) {
    const c = await capture();
    if (!c) return { ok: false, error: 'no_screen' };
    taken?.(c.shot);
    let { shot } = c;
    const { map } = c;
    const t0 = Date.now();
    // Reading the text runs in another process while the picture is made here.
    // one pass here (the picture goes along); read_screen and find_text read small letters again enlarged
    const reading = ocrWords(shot, { hash: hashOf(shot) });
    // 3.31: with a class list, the words of students' names are painted over before the picture leaves
    const students = deps.students?.() || [];
    if (students.length) shot = await hideNames(shot, await reading, students);
    const winP = deps.activeWindow?.().catch(() => null);
    let img;
    if (zoom && zoom.w > 4 && zoom.h > 4) {
      const p1 = map.toPhysical(zoom.x, zoom.y); const p2 = map.toPhysical(zoom.x + zoom.w, zoom.y + zoom.h);
      const rect = { x: p1.x, y: p1.y, width: Math.max(8, p2.x - p1.x), height: Math.max(8, p2.y - p1.y) };
      img = shot.crop(rect);
      const s = pictureScale(rect.width, rect.height);
      if (s > 1) img = img.resize({ width: Math.round(rect.width / s), quality: 'best' });
      else if (rect.width < 1000) {
        // a small piece (an equation, a fraction) is enlarged, so Claude reads it sharp
        const f = Math.min(3, 1000 / rect.width, 1 / pictureScale(rect.width * 3, rect.height * 3) * 3);
        if (f > 1.05) img = img.resize({ width: Math.round(rect.width * f), quality: 'best' });
      }
    } else {
      img = shot.resize({ width: map.picture.width, height: map.picture.height, quality: 'best' });
    }
    const size = img.getSize();
    const data = img.toJPEG(85).toString('base64');
    const [words, win] = await Promise.all([reading, winP]);
    last = { at: Date.now(), changes, words, map };
    const lines = numberLines(words, { scale: map.scale, max: 120 });
    lastText = { text: { ok: true, source: 'ocr', lines, at: Date.now() }, acts, at: Date.now() };
    const cur = screen.getCursorScreenPoint();
    const sf = c.display.scaleFactor || 1;
    const cursor = map.fromPhysical(Math.round(cur.x * sf), Math.round(cur.y * sf));
    const layout = linesHint(lines, 90);
    deps.log?.('claude look', `${size.width}x${size.height}`, `${words.length} words`, zoom ? 'zoom' : '', `${Date.now() - t0} ms`);
    return {
      ok: true, data, mime: 'image/jpeg', width: size.width, height: size.height,
      full: map.picture, cursor, layout, window: win?.title ? `${win.title}${win.process ? ` — ${win.process}` : ''}` : '',
      toPicture: (x, y) => map.fromPhysical(x, y), // 5.11: the window's buttons go with the picture
      ownFront: Boolean(win?.behind), // Khalfoun himself is in front: his own buttons are not the teacher's window
    };
  }

  /** find_text */
  async function find(text) {
    if (platform !== 'win32') return { ok: false, error: 'unsupported' };
    let words; let map;
    if (fresh()) ({ words, map } = last);
    else {
      const c = await capture();
      if (!c) return { ok: false, error: 'no_screen' };
      words = await screenWords(c.shot, hashOf(c.shot));
      map = c.map;
      last = { at: Date.now(), changes, words, map };
    }
    const boxes = findOnScreen(words, text, { scale: map.scale });
    deps.log?.('claude find', `«${String(text).slice(0, 30)}»`, `${boxes.length} of ${words.length} words`);
    return { ok: true, boxes };
  }

  /**
   * read_screen: the text of the screen as numbered lines (ScreenText). PowerPoint in front →
   * its own text and places (no picture is taken at all); else OCR of the (masked) screen, or of
   * one region enlarged.
   * @param {{region?: {x:number,y:number,w:number,h:number}}} [o] region in picture pixels
   */
  async function read({ region } = {}) {
    const t0 = Date.now();
    if (!region && deps.slideRead) {
      const win = await deps.activeWindow?.().catch(() => null);
      if (/^powerpnt(\.exe)?$/i.test(String(win?.process || ''))) {
        const r = await deps.slideRead().catch((err) => ({ ok: false, error: String(err?.message || err) }));
        if (r?.ok && r.data) {
          const display = screen.getPrimaryDisplay();
          const map = screenMap(display);
          const sf = display.scaleFactor || 1;
          const o = officeRects(r.data, { dpi: 96 * sf, screen: map.physical });
          const ox = Math.round(display.bounds.x * sf); const oy = Math.round(display.bounds.y * sf);
          const cx = o ? o.frame.x + o.frame.w / 2 : -1; const cy = o ? o.frame.y + o.frame.h / 2 : -1;
          if (o && o.lines.length && cx >= ox && cx <= ox + map.physical.width && cy >= oy && cy <= oy + map.physical.height) {
            const d = r.data;
            const text = {
              ok: true, source: 'ppt', at: Date.now(), lines: officeLines(o.lines, map.fromPhysical),
              slide: { index: Number(d.index) || 0, count: Number(d.count) || 0, title: String(d.title || '').trim().slice(0, 200), notes: String(d.notes || '').trim().slice(0, 2000), inShow: Boolean(d.inShow) },
            };
            lastText = { text, acts, at: Date.now() };
            deps.log?.('screen read: PowerPoint', `slide ${text.slide.index}/${text.slide.count}`, `${text.lines.length} lines`, `${Date.now() - t0} ms`);
            return text;
          }
          deps.log?.('screen read: the slide is not on this screen (or has no text) → OCR');
        } else deps.log?.('screen read: PowerPoint did not answer →', r?.error || 'nothing', '→ OCR');
      }
    }
    const c = await capture();
    if (!c) return { ok: false, error: 'no_screen' };
    if (platform !== 'win32') return { ok: false, error: 'unsupported' };
    const { shot, map } = c;
    const hash = hashOf(shot);
    let words;
    if (region && region.w > 4 && region.h > 4) {
      const p1 = map.toPhysical(region.x, region.y); const p2 = map.toPhysical(region.x + region.w, region.y + region.h);
      words = await ocrWords(shot, { region: { x: p1.x, y: p1.y, width: Math.max(8, p2.x - p1.x), height: Math.max(8, p2.y - p1.y) }, hash });
    } else {
      words = await screenWords(shot, hash);
      last = { at: Date.now(), changes, words, map };
    }
    const text = { ok: true, source: 'ocr', at: Date.now(), languages: ocrInfo.langs, lines: numberLines(words, { scale: map.scale, max: 120 }) };
    // 4.9: the few lines that came out broken are read again, cut out and enlarged; the better reading wins
    if (!region) {
      const unsure = [];
      for (const ln of doubtfulLines(text.lines, { max: 3 })) {
        const r = rereadRect(ln.rect, { width: map.picture?.width ?? Infinity, height: map.picture?.height ?? Infinity });
        const p1 = map.toPhysical(r.x, r.y); const p2 = map.toPhysical(r.x + r.w, r.y + r.h);
        const again = await ocrWords(shot, { region: { x: p1.x, y: p1.y, width: Math.max(8, p2.x - p1.x), height: Math.max(8, p2.y - p1.y) }, hash }).catch(() => []);
        const second = numberLines(again, { scale: map.scale, max: 4 }).map((l) => l.text).join(' ');
        const keep = betterReading(ln.text, second);
        const target = text.lines.find((l) => l.id === ln.id);
        if (keep !== ln.text && target) { target.text = keep; target.reread = true; }
        if (lineDoubt(keep).score >= 0.35) unsure.push(ln.id);
      }
      if (unsure.length) text.unsure = unsure;
    }
    lastText = { text, acts, at: Date.now() };
    deps.log?.('screen read: OCR', `${text.lines.length} lines`, region ? 'region' : '', ocrInfo.langs ? ocrInfo.langs.join('+') : '', `${Date.now() - t0} ms`);
    return text;
  }

  /**
   * Where «L3», «السطر الثاني», «المعادلة», a few words… are, from what Claude was just shown
   * (read again when the screen was changed since, or when it is not found there).
   * @returns {Promise<{ok: true, rect: {x,y,w,h}, ids: string[], text: string, source: string} | {ok: false, error: string}>}
   */
  async function resolve(spec) {
    const recent = lastText && lastText.acts === acts && Date.now() - lastText.at < 45000 && lastText.text.source !== 'ppt' ? lastText.text : null;
    let t = recent || await read();
    if (!t?.ok) return { ok: false, error: t?.error || 'no_screen' };
    let hit = resolveTarget(t.lines, spec, { padding: 4 });
    if (!hit && recent) { t = await read(); if (t?.ok) hit = resolveTarget(t.lines, spec, { padding: 4 }); }
    return hit ? { ok: true, ...hit, source: t.source } : { ok: false, error: 'not_found' };
  }

  /**
   * 3.20 a cheap look for the screen state: no blink (Khalfoun is not hidden — his own places are
   * left out of the diff by the caller), the camera/call windows still covered. small: a quarter
   * size picture, enough to see what changed.
   */
  async function glance({ small = false } = {}) {
    const display = screen.getPrimaryDisplay();
    const map = screenMap(display);
    const size = small ? { width: Math.max(64, Math.round(map.picture.width / 4)), height: Math.max(36, Math.round(map.picture.height / 4)) } : map.physical;
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
    const source = sources.find((x) => x.display_id === String(display.id)) || sources[0];
    const shot = source?.thumbnail;
    if (!shot || shot.isEmpty?.()) return null;
    const safe = await masked(shot);
    return safe ? { shot: safe, map, display } : null;
  }

  /** 3.20 OCR lines of a full-size glance (all of it, or one region in picture pixels), boxes in picture pixels. */
  async function ocrLines(g, region = null) {
    if (platform !== 'win32' || !g?.shot) return [];
    const { shot, map } = g;
    let words;
    if (region) {
      const p1 = map.toPhysical(region.x, region.y); const p2 = map.toPhysical(region.x + region.w, region.y + region.h);
      words = await ocrWords(shot, { region: { x: p1.x, y: p1.y, width: Math.max(8, p2.x - p1.x), height: Math.max(8, p2.y - p1.y) }, hash: hashOf(shot) });
    } else words = await screenWords(shot, hashOf(shot));
    return numberLines(words, { scale: map.scale, max: 160 }).map((l) => ({ text: l.text, box: l.rect, source: 'ocr' }));
  }

  const screenApi = {
    toPhysical: (x, y) => current().toPhysical(x, y),
    toOverlay: (x, y) => current().toOverlay(x, y),
    boxToOverlay: (b) => current().boxToOverlay(b),
    /** An overlay-pixel box back in picture pixels (Khalfoun's own drawings, for Claude). */
    boxFromOverlay: (b) => { const m = current(); const a = m.fromOverlay(b.x, b.y); const c = m.fromOverlay(b.x + b.w, b.y + b.h); return { x: Math.round(a.x), y: Math.round(a.y), w: Math.round(c.x - a.x), h: Math.round(c.y - a.y) }; },
    pictureScale: () => current().pictureScale(),
    size: () => current().size(),
  };
  return {
    look, ahead, takeReady, leave, find, snap, read, resolve, glance, ocrLines, current, screen: screenApi,
    changed: (kind) => { changes += 1; if (kind !== 'ink') acts += 1; },
    setOcrInfo: (info) => { ocrInfo = { langs: Array.isArray(info?.langs) ? info.langs.map(String) : null, max: Number(info?.max) || 0 }; cache.clear(); },
  };
}
