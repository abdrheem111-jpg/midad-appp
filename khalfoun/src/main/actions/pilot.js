// 5.13 «الطيّار»: does one step of an order (core/pilot.js) and gets the next one ready, without the
// fixed sleeps the hands had before. After «افتح المفكرة», the next step does not wait 1.2 seconds: it
// waits until Notepad is really in front (asked every 60 ms), and a press waits until its button is
// really there. So an order runs as fast as the programs themselves do, on a fast PC and a slow one.
//
// Everything still goes through the executor (permission level, password boxes, buttons that send or
// delete, shell windows, his own mouse). What the pilot is not sure of comes back as `handOff`: the
// page gives the rest of the sentence to the mind. A step that may have happened is never repeated.
// Esc twice, «وقف», or taking the mouse stops it before the next step.

import { resolveTarget, parseUiLines, listGen, opFor } from '../../core/ui-resolve.js';
import { firstResult } from '../../core/first-result.js';
import { targetRisk } from '../../core/target-risk.js';
import { cleanStep } from '../../core/pilot.js';
import { hexOf } from '../../core/colours.js';

export const POLL_MS = 60;
/** How long a program may take to come to the front, and a button to show up. */
export const OPEN_MS = 15000;
export const PRESS_MS = 1500;
export const PRESS_AFTER_MS = 6000;
export const READY_MS = 6000;
/** A program that is up but not in front by now is brought forward (Windows leaves it behind his window). */
export const LIFT_MS = 200;

/** The windows each known program shows: its process, and for a Store app (all in one host) its title. */
const HOST = /^applicationframehost$/i;
export const PROGRAM = {
  word: { process: /^winword$/i }, excel: { process: /^excel$/i }, powerpoint: { process: /^powerpnt$/i },
  notepad: { process: /^notepad$/i }, paint: { process: /^mspaint$/i }, explorer: { process: /^explorer$/i, notTitle: /^Program Manager$/ },
  browser: { process: /^(?:msedge|chrome|firefox|brave|opera)$/i },
  calculator: { process: /^(?:calculatorapp|calc|win32calc)$/i, title: /calculator|الحاسبة/i },
  settings: { process: /^systemsettings$/i, title: /^(?:settings|الإعدادات)$/i },
};
/** The box with the page's number on a PDF reader's bar. */
const PAGE_BOX = /page ?number|^page$|رقم الصفحة|^الصفحة/i;
const BROWSER = PROGRAM.browser.process;
const SITE = /^(?:youtube|whatsapp|gmail|google|geogebra)$/i; // read by name as pages, not programs
/** Word and Excel start on a page of templates: this is the empty one. */
const BLANK = /^(?:blank document|blank workbook|مستند فارغ|مصنف فارغ)$/i;

/** Shortcuts by the key's id (core/keys.js); the rest (slides, the desktop) keep their own way. */
/** How long a page of results is waited for («ابحث عن… وشغل أول واحد»). */
const FIRST_MS = 8000;
/** «روح صفحة ٥»: how long the bar of a PDF may take to appear. */
const PAGE_MS = 2500;
const COMBO = {
  enter: 'enter', tab: 'tab', escape: 'esc', space: 'space', backspace: 'backspace', delete_word: 'ctrl+backspace',
  copy: 'ctrl+c', paste: 'ctrl+v', cut: 'ctrl+x', select_all: 'ctrl+a', save: 'ctrl+s', print: 'ctrl+p', undo: 'ctrl+z', redo: 'ctrl+y', find: 'ctrl+f',
  new_file: 'ctrl+n', new_tab: 'ctrl+t', close_tab: 'ctrl+w', next_tab: 'ctrl+tab', prev_tab: 'ctrl+shift+tab', reopen_tab: 'ctrl+shift+t',
  page_down: 'pagedown', page_up: 'pageup', top: 'ctrl+home', bottom: 'ctrl+end', zoom_in: 'ctrl+plus', zoom_out: 'ctrl+minus', zoom_reset: 'ctrl+0',
  switch_window: 'alt+tab', fullscreen: 'f11', refresh: 'f5',
};
const USES_CLIPBOARD = new Set(['copy', 'paste', 'cut']);

/** A window that carries this name, in its title or its program («zoom», «كشف الدرجات»). */
const plain = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const called = (name, w) => { const n = plain(name); return n.length > 1 && (plain(w.title).includes(n) || plain(w.process).replace(/ /g, '').includes(n.replace(/ /g, ''))); };
const matches = (want, w) => Boolean(want && w && ((want.process.test(w.process) && !(want.notTitle?.test(w.title))) || (want.title && HOST.test(w.process) && want.title.test(w.title))));

/** A window that asks him something: Windows' own dialogs and Office's. */
export const DIALOG = /^(?:#32770|NUIDialog|bosa_sdm)/;

/** hands.ps1 «front»: "<esc stops>\n<hwnd>\t<pid>\t<program>\t<class>\t<x,y,w,h>\t<title>\n<the eye's stamp>". */
export function parseFront(data) {
  const [stops, line = '', stamp = ''] = String(data || '').split('\n');
  const f = line.split('\t');
  const r = /^(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(f[4] || '');
  return { stops: Number(stops) || 0, ...(stamp.trim() ? { stamp: stamp.trim() } : {}), win: /^\d+$/.test(f[0]) ? { hwnd: f[0], pid: Number(f[1]) || 0, process: f[2] || '', cls: f[3] || '', rect: r ? { x: +r[1], y: +r[2], w: +r[3], h: +r[4] } : null, title: f.slice(5).join('\t') } : null };
}

/** hands.ps1 «win_list» lines, top window first. */
const parseWins = (data) => String(data || '').split('\n').map((l) => l.split('\t')).filter((f) => /^\d+$/.test(f[0])).map((f) => ({ hwnd: f[0], process: f[1] || '', state: f[2] || '', title: f.slice(4).join('\t') }));

const centre = (rect) => { const m = /^(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(String(rect || '')); return m ? { x: Math.round(+m[1] + m[3] / 2), y: Math.round(+m[2] + m[4] / 2) } : null; };

/**
 * @param {{run: (action: object) => Promise<{ok: boolean, data?: any, error?: string}>,
 *   hands: (op: string, args?: object, timeoutMs?: number) => Promise<{ok: boolean, data?: any, error?: string}>,
 *   ownPids?: () => number[], wait?: (ms: number) => Promise<void>, now?: () => number,
 *   bring?: (hwnd: string) => Promise<any>, boxAt?: () => number, ready?: () => Promise<any>, copyImage?: (file: string) => void, log?: (...a: any[]) => void, platform?: string}} d run: the executor (with its checks)
 */
export function createPilot(d) {
  const wait = d.wait || ((ms) => new Promise((r) => { setTimeout(r, ms); }));
  const now = d.now || Date.now;
  const log = d.log || (() => {});
  const platform = d.platform || process.platform;
  let gen = 0; // goes up on every stop: a step still waiting ends quietly
  let stopsAt = null; // Esc-twice count when the order began
  /** What the last step set off that the next one must see first: {want, was, had, at, app}. */
  let pending = null;
  let lastWindow = null; // the window he last minimised or moved («رجع النافذة»)
  let clipboard = Promise.resolve(); // his own clipboard being put back after a paste

  class Stopped extends Error {}
  const check = (g) => { if (g !== gen) throw new Stopped('stopped'); };

  /** The window in front (never Khalfoun's own), and whether Esc was pressed twice. */
  async function front(g) {
    const r = await d.hands('front', { arm: 15000 }, 3000);
    check(g);
    if (!r?.ok) return null;
    const f = parseFront(r.data);
    if (stopsAt === null) stopsAt = f.stops;
    if (f.stops > stopsAt) { stopsAt = f.stops; gen += 1; throw new Stopped('esc'); }
    if (!f.win) return null;
    return (d.ownPids?.() || []).includes(f.win.pid) ? { ...f.win, own: true } : f.win;
  }

  /** The windows open now, top one first (never Khalfoun's own). */
  async function windows(g) {
    const r = await d.hands('win_list', {}, 4000);
    check(g);
    return r?.ok ? parseWins(r.data).filter((w) => !/^(?:khalfoun3?|electron)$/i.test(w.process)) : [];
  }

  /** Brings a window forward: the app's own way of giving the focus back when it has one (no key is ever pressed for it). */
  const bring = (hwnd) => (d.bring ? d.bring(hwnd) : d.hands('win_do', { hwnd, op: 'focus' }, 3000));

  /**
   * «سكرها» typed in Khalfoun's box: his program gets the focus back a moment later. Until then the
   * window in front is Khalfoun's own, which no step is ever about.
   */
  async function his(g) {
    const until = now() + 900;
    const nobody = (x) => !x || x.own || x.cls === 'Shell_TrayWnd'; // (the taskbar has it when he closed or minimised a window)
    let w = await front(g);
    while (nobody(w) && now() < until) { await wait(POLL_MS); check(g); w = await front(g); }
    if (!nobody(w)) return;
    const top = (await windows(g)).find((x) => x.state !== 'min' && x.title !== 'Program Manager');
    if (top) { await bring(top.hwnd); check(g); }
  }

  /** Waits for what the last step opened. @returns {Promise<{ok: true, win: object|null}|{ok: false, why: string}>} */
  async function settle(g) {
    if (!pending) return { ok: true, win: null };
    const p = pending;
    // two may wait for the same program (the end of one order and the start of the next): one answer
    p.landing ??= land(p, g).then((r) => { if (pending === p) pending = null; return r; }, (e) => { p.landing = null; throw e; });
    const r = await p.landing;
    check(g);
    return r;
  }

  async function land(p, g) {
    const until = p.at + OPEN_MS;
    let seen = null; let since = 0; let lift = p.at + LIFT_MS; let lifted = null;
    while (now() < until && pending === p) {
      const w = await front(g);
      const fresh = w && !w.own && w.hwnd !== p.was?.hwnd && !p.had?.has(w.hwnd);
      const other = w && !w.own && (!p.was || w.hwnd !== p.was.hwnd);
      const retitled = w && !w.own && !other && w.title !== p.was.title;
      // A file or a program known only by its name: its own name must be on the window (or its process).
      // Another new window in front is taken only after a while, and then nothing is written in it.
      const named = w && !w.own && p.name && called(p.name, w);
      // the program itself in front: a new window of it, or (it was already open) the same one after a moment
      const there = w && !w.own && (p.want
        ? matches(p.want, w) && (fresh || (p.want === PROGRAM.browser && (other || retitled)) || now() - p.at > 1500)
        : (named && (other || retitled || now() - p.at > 1500)) || (fresh && now() - p.at > 1500));
      if (there) {
        if (seen === w.hwnd) { if (now() - since >= POLL_MS) { log('pilot: ready', w.process, `${now() - p.at} ms after it was asked for${lifted === w.hwnd ? ' (brought forward)' : ''}`); return { ok: true, win: w, sure: Boolean(p.want || named) }; } } else { seen = w.hwnd; since = now(); }
      } else {
        seen = null;
        // he opened Khalfoun's box since, to type the next order: nothing is brought over it
        const box = Boolean(w?.own) && (d.boxAt?.() || 0) > p.at;
        if (box && p.last) return { ok: true, win: null };
        if (!box && now() >= lift) {
          lift = now() + LIFT_MS;
          const all = await windows(g); const list = all.filter((x) => (p.want ? matches(p.want, x) : p.name ? called(p.name, x) : false));
          const born = !p.want && now() - p.at > 2500 && p.had ? all.filter((x) => !p.had.has(x.hwnd)) : []; // («لوحة التحكم» opens with a name of its own)
          // its new window; or, when it answers with one it already had (a browser's new tab), that one
          const up = list.find((x) => p.had && !p.had.has(x.hwnd)) || (now() - p.at > 1200 ? list[0] : null) || (born.length === 1 ? born[0] : null);
          if (up && up.hwnd !== w?.hwnd) { await bring(up.hwnd); check(g); lifted = up.hwnd; continue; }
        }
      }
      await wait(POLL_MS); check(g);
    }
    return { ok: false, why: 'not_opened' };
  }

  const opened = (want, was, had, app = null, name = '') => { pending = { want: want || null, was, had: had || null, at: now(), app, name }; };
  /** The windows there before, or null when they could not be read (then only the one in front counts as «before»). */
  const idsNow = async (g) => { const l = await windows(g); return l.length ? new Set(l.map((w) => w.hwnd)) : null; };

  /** The window's buttons and boxes, all in one request. fresh: read now, not what «عين حية» has ready (5.15). */
  async function items(g, fresh = true) {
    const r = await d.run({ type: 'ui_list', params: { quick: true, budget: 1500, ...(fresh ? { fresh: true } : {}) } });
    check(g);
    return r?.ok ? { els: parseUiLines(r.data), gen: listGen(r.data) } : null;
  }

  /**
   * Finds a spoken target; keeps looking while the window may still be drawing it. The first look may be the one
   * the eye has ready, unless something was just opened or pressed (moved); every look after it is a new one.
   */
  async function find(target, g, ms, moved = false) {
    const until = now() + ms;
    let got = null;
    for (let fresh = moved; ; fresh = true) {
      const l = await items(g, fresh);
      got = l ? resolveTarget(target, l.els) : null;
      if (got && !got.ambiguous) return { ...got, gen: l.gen };
      if (fresh && now() >= until) return got;
      await wait(POLL_MS * 2); check(g);
      await front(g); // Esc twice is seen here too
    }
  }

  const done = (extra = {}) => ({ ok: true, ...extra });
  const pass = (why, extra = {}) => ({ ok: false, handOff: true, why, ...extra }); // the mind takes it from here
  const act = async (action, g) => {
    const r = await d.run(action);
    check(g);
    if (r?.ok) return done({ data: r.data });
    // a button that sends or deletes: the mind asks him first, as before; the rest are plain refusals
    return ['needs_yes', 'stale', 'not_installed', 'app_not_found', 'no_window', 'unsupported', 'no_office'].includes(r?.error) ? pass(r.error) : { ok: false, why: r?.error || 'failed' };
  };

  const want = (s) => (s.app ? PROGRAM[s.app] : { process: new RegExp(`^${String(s.name).replace(/[^\p{L}\p{N}]+/gu, '.*')}`, 'iu'), title: null });

  /** His program's window by name, top one first. */
  async function windowOf(s, g) {
    const w0 = want(s);
    return (await windows(g)).find((w) => matches(w0, w) || (s.name && w.title.toLowerCase().includes(String(s.name).toLowerCase()))) || null;
  }

  async function open(s, g) {
    const was = await front(g); const had = await idsNow(g);
    const ACT = {
      open: () => ({ type: 'open_app', params: { app: s.app } }), program: () => ({ type: 'open_installed', params: { name: s.name } }),
      url: () => ({ type: ['gmail', 'geogebra'].includes(s.app) ? 'open_web' : 'open_url', params: { url: s.url } }), web: () => ({ type: 'open_web', params: { url: s.url } }), folder: () => ({ type: 'open_folder', params: { folder: s.folder } }),
      settings: () => ({ type: 'open_settings', params: { page: s.page } }), search: () => ({ type: 'search', params: { query: s.query, engine: s.engine } }),
    };
    const r = await act(ACT[s.op](), g);
    if (r.ok) opened(s.op === 'open' ? PROGRAM[s.app] : s.op === 'folder' ? PROGRAM.explorer : s.op === 'settings' ? PROGRAM.settings : s.op === 'program' ? null : PROGRAM.browser, was, had, s.app || null, s.name || '');
    return r;
  }

  let writing = null;
  async function type(s, g, ready, sure = true) {
    if (ready && !sure) return pass('not_sure'); // something came up, but not clearly what he asked for: no words go into it
    if (s.field) {
      const f = await find({ roles: ['Edit', 'ComboBox', 'Document'], roleWord: 'خانه', name: s.field, ordinal: null }, g, ready ? PRESS_AFTER_MS : PRESS_MS, Boolean(ready));
      if (!f) return pass('not_found');
      if (f.ambiguous) return pass('ambiguous');
      return act({ type: 'ui_do', params: { index: f.el.id, op: 'set', text: s.text, ...(f.gen !== null ? { gen: f.gen } : {}) } }, g);
    }
    // just opened: wait for the place he will write in (Word and Excel first show their templates)
    if (ready) {
      const until = now() + READY_MS; let blankDone = false;
      if (matches(PROGRAM.powerpoint, ready)) return pass('office'); // which box on the slide? the mind's Office tools
      for (;;) {
        const l = await items(g);
        const blank = !blankDone && l?.els.find((e) => BLANK.test(e.name));
        if (blank) { const p = centre(blank.rect); blankDone = true; if (p) await act({ type: 'mouse_click', params: p }, g); } else if (l?.els.some((e) => /(^|\s)v(\s|$)|v/.test(e.flags) && ['Document', 'Edit'].includes(e.type))) break;
        if (now() >= until) { if (matches(PROGRAM.word, ready) || matches(PROGRAM.excel, ready)) return pass('not_ready'); break; }
        await wait(POLL_MS * 2); check(g);
      }
    }
    await clipboard;
    if (s.color) return colour(s, g, ready);
    if (ready) { // another window jumped in front meanwhile: his words must not go into it
      const w = await front(g);
      if (w && !w.own && w.process !== ready.process) return pass('lost_window');
    }
    const going = act({ type: 'type_text', params: { text: s.text, here: true, quick: true } }, g);
    const mine = going.catch(() => {}); writing = mine;
    const r = await going.finally(() => { if (writing === mine) writing = null; });
    if (r.data?.restored) clipboard = Promise.resolve(r.data.restored).catch(() => {});
    return r.ok ? done() : r;
  }

  /**
   * 5.18 «اكتب مرحبا باللون الأحمر»: in Word, PowerPoint and Excel the words get the colour; in a program
   * just opened that has no colours they are only written; else they go on the screen itself (the page does it).
   */
  async function colour(s, g, ready) {
    const w = ready || (await front(g));
    const excel = matches(PROGRAM.excel, w || {});
    if (!excel && !matches(PROGRAM.word, w || {}) && !matches(PROGRAM.powerpoint, w || {})) {
      return ready ? perform({ op: 'type', text: s.text }, g) : done({ ink: { op: 'ink', do: 'write', text: s.text, color: hexOf(s.color) } });
    }
    const paint = () => perform({ op: 'format', fmt: 'color', value: s.color, ...(excel ? {} : { on: 'typed' }) }, g);
    if (excel) { const c = await paint(); if (!c.ok) return c; }
    const t = await perform({ op: 'type', text: s.text }, g);
    if (t.ok && !excel) await paint(); // (the words are there: a colour that failed does not write them again)
    return t;
  }

  async function press(s, g, after) {
    // any program: only a button with this very name, and one look
    if (s.soft) {
      const r = await d.run({ type: 'ui_list', params: { quick: true, budget: 450 } }); check(g);
      const l = r?.ok ? { els: parseUiLines(r.data), gen: listGen(r.data) } : null; const f = l ? resolveTarget(s.target, l.els) : null;
      if (!f?.el || f.why !== 'name') return pass('not_found');
      if (targetRisk(f.el)) return pass('risky', { name: f.el.name });
      const p = await act({ type: 'ui_do', params: { index: f.el.id, op: opFor(f.el), ...(l.gen !== null ? { gen: l.gen } : {}) } }, g);
      return p.ok ? { ...p, name: f.el.name } : pass(p.why);
    }
    for (let again = 0; again < 2; again += 1) {
      const f = await find(s.target, g, after ? PRESS_AFTER_MS : PRESS_MS, Boolean(after) || again > 0);
      if (!f) return pass('not_found');
      if (f.ambiguous) return pass('ambiguous', { choices: f.ambiguous.map((e) => e.name).slice(0, 4) });
      const risk = targetRisk(f.el);
      if (risk?.kind === 'secure') return { ok: false, why: 'secure' };
      if (risk && s.button !== 'right') return pass('risky', { name: f.el.name });
      if (s.button || s.clicks) {
        const p = centre(f.el.rect);
        return p ? act({ type: 'mouse_click', params: { ...p, ...(s.button ? { button: s.button } : {}), ...(s.clicks ? { clicks: s.clicks } : {}) } }, g) : pass('no_place');
      }
      const r = await act({ type: 'ui_do', params: { index: f.el.id, op: opFor(f.el), ...(f.gen !== null ? { gen: f.gen } : {}) } }, g);
      if (r.ok || r.why !== 'stale') return { ...r, name: f.el.name };
    }
    return pass('stale');
  }

  /** The window a «كبر / صغر / سكر» step is about. */
  async function windowStep(s, g) {
    let hwnd = null;
    if (s.app || s.name) {
      const w = await windowOf(s, g);
      if (!w) return s.do === 'close' && !SITE.test(s.name || '') ? { ok: false, why: 'not_running' } : pass('no_window'); // (a site may be in a tab behind)
      // YouTube, WhatsApp as a page in his browser: only the tab that shows it, never the window with his other pages
      if (s.do === 'close' && s.name && BROWSER.test(w.process)) {
        if (!SITE.test(s.name)) return pass('in_browser');
        const f = await act({ type: 'window_op', params: { hwnd: w.hwnd, op: 'focus' } }, g); if (!f.ok) return pass('in_browser');
        const top = await front(g); if (!top || top.hwnd !== w.hwnd || !top.title.toLowerCase().includes(s.name.toLowerCase())) return pass('in_browser');
        return act({ type: 'key_combo', params: { keys: 'ctrl+w' } }, g);
      }
      // (his document about «zoom» is not Zoom: closing goes by the program, never by a title)
      if (s.do === 'close' && s.name && !matches(want(s), w) && !(HOST.test(w.process) && called(s.name, w))) return pass('no_window');
      hwnd = w.hwnd;
    } else if (s.do === 'restore' && lastWindow) hwnd = lastWindow;
    else { const w = await front(g); if (!w || w.own || /^(?:Progman|WorkerW|Shell_TrayWnd)$/.test(w.cls)) return pass('no_window'); hwnd = w.hwnd; }
    const r = await act({ type: 'window_op', params: { hwnd, op: s.do } }, g);
    if (r.ok) lastWindow = s.do === 'close' ? null : hwnd;
    return r;
  }

  async function perform(s, g) {
    // opening, closing by name, and waiting need nothing from the step before
    if (['open', 'program', 'url', 'web', 'folder', 'settings', 'search'].includes(s.op)) return open(s, g);
    if (s.op === 'close') return act({ type: 'close_app', params: { app: s.app } }, g);
    if (s.op === 'dialog') { const w = (await front(g)) || {}; return done({ open: !w.own && DIALOG.test(w.cls || ''), title: String(w.title || '').slice(0, 60) }); }
    if (s.op === 'shot') { const r = await act({ type: 'screenshot', params: {} }, g); if (r.ok && r.data?.file) { await clipboard; await d.copyImage?.(r.data.file); } return r; } // («…والصقها في الوورد»)
    if (s.op === 'wait') { const until = now() + s.ms; while (now() < until) { await wait(Math.min(200, until - now())); check(g); await front(g); } return done(); }
    if (s.op === 'pc') return act({ type: 'pc_set', params: { what: s.what, value: s.value } }, g);
    if (s.op === 'filedo') { const { op: _, ...o } = s; const r = await d.run({ type: 'file_do', params: o }); check(g); return r?.ok ? done({ data: r.data }) : { ok: false, why: r?.error || 'failed', ...(r?.data?.names ? { choices: r.data.names } : {}) }; }
    if (s.op === 'mkdir') return act({ type: 'new_folder', params: { folder: s.folder, name: s.name } }, g);
    if (s.op === 'newest') {
      const was = await front(g); const had = await idsNow(g);
      const f = await d.run({ type: 'find_files', params: { newest: true, folder: s.folder, ...(s.kind ? { kind: s.kind } : {}) } }); check(g);
      const a = f?.ok && Array.isArray(f.data) ? f.data[0] : null;
      if (!a) return pass('no_file');
      const r = await act({ type: 'open_file', params: { path: a.path } }, g);
      if (r.ok) opened(null, was, had, null, String(a.path).split(/[\\/]/).pop().replace(/\.[^.]+$/, ''));
      return r;
    }
    if (s.op === 'file') {
      const was = await front(g); const had = await idsNow(g);
      const f = await d.run({ type: 'find_files', params: { query: s.query, ...(s.kind ? { kind: s.kind } : {}) } });
      check(g);
      const list = f?.ok && Array.isArray(f.data) ? f.data : [];
      const [a, b] = list;
      if (!a) return pass('no_file');
      if (b && !(a.score >= 0.99 && b.score < a.score)) return pass('ambiguous');
      const r = await act({ type: 'open_file', params: { path: a.path, ...(s.kind === 'folder' ? { folder: true } : {}) } }, g);
      if (r.ok) opened(s.kind === 'folder' ? PROGRAM.explorer : null, was, had, null, String(a.path).split(/[\\/]/).pop().replace(/\.[^.]+$/, ''));
      return r;
    }
    if (s.op === 'focus') {
      if (pending?.app && pending.app === s.app) return done();
      const w = await windowOf(s, g);
      if (!w) return open(s.app ? { op: 'open', app: s.app } : { op: 'program', name: s.name }, g);
      pending = null;
      const r = await act({ type: 'window_op', params: { hwnd: w.hwnd, op: 'focus' } }, g);
      if (r.ok && r.data === false) opened(want(s), null, null, s.app || null);
      return r;
    }
    // everything else works on the window in front: first the one just opened must really be there
    if (s.op === 'land' && pending) pending.last = true;
    const st = await settle(g);
    if (!st.ok) return pass(st.why);
    if (s.op === 'land') return done();
    const after = Boolean(st.win);
    if (!after) await his(g);
    switch (s.op) {
      case 'window': return windowStep(s, g);
      case 'press': return press(s, g, after || pressedAt > now() - 3000);
      case 'type': return type(s, g, st.win, st.sure !== false);
      case 'key': {
        if (USES_CLIPBOARD.has(s.key)) await clipboard;
        // a video's own full screen, when a video page is in front
        if (s.key === 'fullscreen') { const w = await front(g); if (BROWSER.test(w?.process || '') && /youtube/i.test(w?.title || '')) return act({ type: 'press_key', params: { key: 'f' } }, g); }
        return COMBO[s.key] ? act({ type: 'key_combo', params: { keys: COMBO[s.key] } }, g) : act({ type: 'press_key', params: { key: s.key } }, g);
      }
      case 'combo': {
        // deleting his files is asked about, never a quick key
        if (/(?:^|\+)delete$/.test(s.keys) && matches(PROGRAM.explorer, (await front(g)) || {})) return pass('risky', { name: 'حذف' });
        if (/^ctrl\+[cvx]$/.test(s.keys)) await clipboard;
        return act({ type: 'key_combo', params: { keys: s.keys, ...(s.times > 1 ? { times: s.times } : {}) } }, g);
      }
      case 'scroll': {
        const w = await front(g);
        const c = await d.hands('cursor', {}, 2000); check(g);
        const r = w?.rect; const at = c?.ok && c.data && r && c.data.x > r.x && c.data.x < r.x + r.w && c.data.y > r.y && c.data.y < r.y + r.h ? { x: c.data.x, y: c.data.y } : r ? { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) } : null;
        return at ? act({ type: 'mouse_scroll', params: { ...at, direction: s.dir, amount: s.amount } }, g) : pass('no_window');
      }
      case 'find': {
        const k = await act({ type: 'key_combo', params: { keys: 'ctrl+f' } }, g);
        if (!k.ok) return k;
        await wait(250); check(g); await clipboard;
        const t = await act({ type: 'type_text', params: { text: s.text, here: true } }, g);
        return t.ok ? act({ type: 'key_combo', params: { keys: 'enter' } }, g) : t;
      }
      case 'format': {
        // «…وخله عريض»: the paragraph he had written is selected first (only in Word and PowerPoint), then let go
        const sel = s.on === 'typed';
        if (sel) {
          await clipboard;
          const w = await front(g);
          if (!matches(PROGRAM.word, w || {}) && !matches(PROGRAM.powerpoint, w || {})) return pass('no_office');
          const k = await act({ type: 'key_combo', params: { keys: 'ctrl+shift+up' } }, g);
          if (!k.ok) return k;
        }
        const r = await act({ type: 'office_format', params: { op: s.fmt, ...(s.value !== undefined ? { value: s.value } : {}) } }, g);
        if (sel) await act({ type: 'key_combo', params: { keys: 'end' } }, g);
        return r;
      }
      // «روح صفحة ٨٩»: Word has its own box for it, a PDF in Edge, Chrome or Acrobat shows one on its bar
      case 'page': {
        const w = st.win || (await front(g));
        if (matches(PROGRAM.word, w || {})) {
          const k = await act({ type: 'key_combo', params: { keys: 'ctrl+g' } }, g); if (!k.ok) return k;
          await wait(350); check(g); await clipboard;
          const t = await act({ type: 'type_text', params: { text: String(s.n), here: true } }, g); if (!t.ok) return t;
          const e = await act({ type: 'key_combo', params: { keys: 'enter' } }, g); if (!e.ok) return e;
          return act({ type: 'key_combo', params: { keys: 'escape' } }, g);
        }
        // (a book just opened draws its own bar a moment after the page)
        let l = null; let box = null;
        for (const until = now() + PAGE_MS; ;) {
          l = await items(g); box = l?.els.find((e) => ['Edit', 'Spinner', 'ComboBox'].includes(e.type) && PAGE_BOX.test(e.name));
          if (box) break;
          if (now() >= until) return pass('not_found');
          await wait(POLL_MS * 4); check(g); await front(g);
        }
        const r = await act({ type: 'ui_do', params: { index: box.id, op: 'focus', ...(l.gen !== null ? { gen: l.gen } : {}) } }, g); if (!r.ok) return r;
        await act({ type: 'key_combo', params: { keys: 'ctrl+a' } }, g); await clipboard;
        const t = await act({ type: 'type_text', params: { text: String(s.n), here: true } }, g);
        return t.ok ? act({ type: 'key_combo', params: { keys: 'enter' } }, g) : t;
      }
      // «روح للخلية بي خمسة»: Excel's «Go To»
      case 'cell': {
        const w = st.win || (await front(g));
        if (!matches(PROGRAM.excel, w || {})) return pass('no_office');
        const k = await act({ type: 'key_combo', params: { keys: 'ctrl+g' } }, g); if (!k.ok) return k;
        await wait(350); check(g); await clipboard;
        const t = await act({ type: 'type_text', params: { text: s.ref, here: true } }, g);
        return t.ok ? act({ type: 'key_combo', params: { keys: 'enter' } }, g) : t;
      }
      case 'office': { const { op: _, ...o } = s; if (o.do === 'print') await clipboard; const r = await act({ type: 'office_do', params: o }, g); return !r.ok && /^com/.test(r.why || '') ? pass('failed') : r; }
      // «شغل أول واحد»: the page of results may still be coming
      case 'first': {
        const until = now() + FIRST_MS;
        for (;;) {
          const l = await items(g); const el = l ? firstResult(l.els, s) : null;
          if (el) return act({ type: 'ui_do', params: { index: el.id, op: 'invoke', ...(l.gen !== null ? { gen: l.gen } : {}) } }, g);
          if (now() >= until) return pass('not_found');
          await wait(POLL_MS * 4); check(g); await front(g);
        }
      }
      case 'slide': return act({ type: 'slide', params: { action: 'goto', n: s.n } }, g);
      case 'back': { const w = await front(g); return BROWSER.test(w?.process || '') && !(s.page && /\.pdf\b/i.test(w?.title || '')) ? act({ type: 'key_combo', params: { keys: 'alt+left' } }, g) : act({ type: 'key_combo', params: { keys: 'pageup' } }, g); }
      default: return pass('unknown');
    }
  }
  let pressedAt = 0;

  /**
   * One step. Resolves {ok, ms} or {ok: false, why, handOff?}: handOff = nothing of this step was done
   * and the mind should take the sentence from here.
   * @param {object} raw core/pilot.js's step  @param {{mind?: boolean}} [o] mind: asked by the mind's «fly»
   */
  async function step(raw, o = {}) {
    // the end of an order that opened something: «تم» only when it is really there, in front
    const s = raw?.op === 'land' ? { op: 'land' } : o.mind && raw?.op === 'web' ? { op: 'web', url: String(raw.url) } : cleanStep(raw); // (an address only from the mind; the executor checks it)
    if (!s) return { ok: false, handOff: true, why: 'bad_step', ms: 0 };
    if (platform !== 'win32') return { ok: false, handOff: true, why: 'unsupported', ms: 0 };
    const t0 = now(); const g = gen;
    let r;
    try { await d.ready?.(); check(g); r = await perform(s, g); } catch (e) {
      if (e instanceof Stopped) r = { ok: false, why: 'stopped', by: e.message };
      else { log('pilot: step failed', s.op, String(e?.message || e).slice(0, 160)); r = { ok: false, handOff: true, why: 'failed' }; }
    }
    if (r.ok && (s.op === 'press' || s.op === 'key' || s.op === 'combo')) pressedAt = now();
    const ms = now() - t0;
    log('pilot:', s.op, JSON.stringify({ ...s, op: undefined }).slice(0, 120), '→', r.ok ? 'ok' : `${r.why}${r.handOff ? ' (to the mind)' : ''}`, `${ms} ms`);
    const { data, ...rest } = r;
    return { ...rest, ms };
  }

  return {
    step,
    /** A new order: his hands are free, and Esc is counted from here. */
    begin() { stopsAt = null; }, // (what he just opened is still waited for: «افتح المفكرة» … «اكتب مرحبا»)
    /** «وقف», a correction, the stop button. */
    stop() { gen += 1; pending = null; },
    /** Whether the step before opened something that is still coming up. */
    get waiting() { return Boolean(pending); },
    /** While words are being written into his program: a promise of their end, else null (his command box waits for it). */
    get writing() { return writing; },
  };
}
