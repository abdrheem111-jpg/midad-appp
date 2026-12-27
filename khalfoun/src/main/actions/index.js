// Runs actions requested by the page, after checking them again here: the
// action must be well formed, its values must come from the allowed lists,
// and the permission level stored in the main process must allow it.

import { ACTION_RISK, decide, colorOf, undoFor } from '../../core/permissions.js';
import { APPS } from '../../core/intents.js';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { OFFICE_APPS, KINDS, SHAPES, cleanPlan } from '../../core/office-plan.js';
import { hexOf } from '../../core/colours.js';
import { join } from 'node:path';
import { freeName, organizeFolder, undoMoves } from './organize.js';
import { KEY_IDS } from '../../core/keys.js';
import { findFiles, fileDo, insideRoots, OPENABLE } from './files.js';
import { BLOCKED_PROGRAM, blockedKeys, isShellWindow, isFolderWindow, startsProgram } from '../../core/shell-guard.js';
import { extname, isAbsolute } from 'node:path';
import { targetRisk, targetQuestion } from '../../core/target-risk.js';
import { parseUiLines } from '../../core/ui-resolve.js';
import { FONT_NAME, SETTINGS_PAGES, cleanStep } from '../../core/pilot.js';

const APP_IDS = new Set(APPS.filter((a) => a.kind === 'app').map((a) => a.id));
const URLS = new Set(APPS.filter((a) => a.kind === 'url').map((a) => a.url));
const FILE_KINDS = new Set(['pdf', 'word', 'powerpoint', 'excel', 'picture', 'video']);
const FOLDERS = new Set(['downloads', 'documents', 'pictures', 'desktop']);
const CLOSABLE = new Set([...APP_IDS, ...FOLDERS]);
/** Khalfoun's own windows: the maths whiteboard and the AI notebook. */
export const TOOLS = new Set(['board', 'notebook', 'reading']);
export const OFFICE_FORMATS = new Set(['bold', 'italic', 'underline', 'grow', 'shrink', 'size', 'color', 'center', 'right', 'left', 'heading', 'bullets', 'numbers', 'highlight', 'font', 'fill']);
const MAX_REMINDER_MIN = 7 * 24 * 60;
/** A slide show: next, previous, go to a number, start, end (PowerPoint itself, else its keys). */
export const SLIDE_STEPS = ['next', 'prev', 'goto', 'start', 'end'];
const SLIDE_KEYS = { next: 'next_slide', prev: 'prev_slide', start: 'slideshow', end: 'end_show' };
const KEY_SLIDES = { next_slide: 'next', prev_slide: 'prev', slideshow: 'start', end_show: 'end' };
/** Screen pixels: whole numbers on any realistic screen (several monitors included). */
const coord = (v) => Number.isInteger(v) && v >= -20000 && v <= 20000;
const KEY_NAME = '(?:ctrl|alt|shift|win|enter|tab|esc|escape|space|backspace|delete|del|insert|home|end|pageup|pagedown|left|up|right|down|printscreen|capslock|menu|apps|plus|equal|minus|comma|period|dot|slash|semicolon|quote|bracketleft|bracketright|backslash|backquote|volumemute|volumedown|volumeup|medianext|mediaprev|mediaplay|[a-z0-9]|f(?:[1-9]|1[0-2]))';
export const KEY_COMBO = new RegExp(`^${KEY_NAME}(?:\\+${KEY_NAME}){0,3}$`); // «ذكرني بكرة الساعة ٧» and up to a week ahead

/**
 * Checks shape and values. Returns an error code or null.
 * @param {any} action
 */
export function validateAction(action) {
  if (!action || typeof action !== 'object' || typeof action.type !== 'string') return 'bad_action';
  const p = action.params && typeof action.params === 'object' ? action.params : {};
  const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
  switch (action.type) {
    case 'open_app': return APP_IDS.has(p.app) ? null : 'bad_app';
    case 'close_app': return CLOSABLE.has(p.app) ? null : 'bad_app';
    case 'open_installed': if (!str(p.name, 60)) return 'bad_app'; return BLOCKED_PROGRAM.test(p.name) ? 'blocked_program' : null;
    case 'press_key': return KEY_IDS.has(p.key) ? null : 'bad_key';
    case 'open_url': return URLS.has(p.url) ? null : 'bad_url';
    case 'open_settings': return typeof p.page === 'string' && Object.hasOwn(SETTINGS_PAGES, p.page) ? null : 'bad_folder';
    case 'open_folder': return FOLDERS.has(p.folder) || p.folder === 'usb' ? null : 'bad_folder';
    case 'search': return str(p.query, 300) && ['google', 'youtube', 'images', 'translate', 'meaning'].includes(p.engine) ? null : 'bad_search';
    case 'read_selection': case 'read_screen': case 'active_window': return null;
    case 'find_on_screen': return str(p.text, 60) ? null : 'bad_text';
    case 'open_download': return str(p.name, 255) && !/[\\/]|^\.\.?$/.test(p.name) && OPENABLE.has(extname(p.name).toLowerCase()) ? null : 'bad_file';
    case 'volume': return ['up', 'down', 'mute'].includes(p.direction) ? null : 'bad_volume';
    case 'pc_set':
      if (p.what === 'brightness') return ['up', 'down'].includes(p.value) || (Number.isInteger(p.value) && p.value >= 0 && p.value <= 100) ? null : 'bad_value';
      if (p.what === 'volume') return Number.isInteger(p.value) && p.value >= 0 && p.value <= 100 ? null : 'bad_value';
      if (p.what === 'screens') return ['duplicate', 'extend', 'pc', 'projector'].includes(p.value) ? null : 'bad_value';
      if (p.what === 'lock') return p.value === 'now' ? null : 'bad_value';
      return p.what === 'language' && ['ar', 'en'].includes(p.value) ? null : 'bad_value';
    case 'new_folder': return FOLDERS.has(p.folder) && str(p.name, 80) && !/[\\/:*?"<>|\u0000-\u001f]|^\.|\.$/.test(p.name) ? null : 'bad_folder';
    case 'screenshot': return null;
    case 'type_text': return str(p.text, 2000) && (p.here === undefined || typeof p.here === 'boolean') ? null : 'bad_text';
    case 'mouse_click':
      if (!coord(p.x) || !coord(p.y)) return 'bad_point';
      if (p.button !== undefined && !['left', 'right', 'middle'].includes(p.button)) return 'bad_point';
      if (p.clicks !== undefined && ![1, 2, 3].includes(p.clicks)) return 'bad_point';
      return p.modifiers === undefined || p.modifiers === '' || /^(?:(?:ctrl|alt|shift)\+?){1,3}$/.test(p.modifiers) ? null : 'bad_point';
    case 'mouse_move': return coord(p.x) && coord(p.y) ? null : 'bad_point';
    case 'mouse_drag': return [p.x1, p.y1, p.x2, p.y2].every(coord) ? null : 'bad_point';
    case 'mouse_scroll':
      return coord(p.x) && coord(p.y) && ['up', 'down', 'left', 'right'].includes(p.direction) && Number.isInteger(p.amount) && p.amount >= 1 && p.amount <= 30 ? null : 'bad_point';
    case 'key_combo':
      if (typeof p.keys !== 'string' || !KEY_COMBO.test(p.keys)) return 'bad_key';
      if (blockedKeys(p.keys)) return 'blocked_keys';
      return p.times === undefined || (Number.isInteger(p.times) && p.times >= 1 && p.times <= 50) ? null : 'bad_key';
    case 'find_files':
      if (p.newest === true) return FOLDERS.has(p.folder) && (p.kind === undefined || FILE_KINDS.has(p.kind)) ? null : 'bad_text';
      return str(p.query, 120) && (p.kind === undefined || p.kind === 'folder' || FILE_KINDS.has(p.kind)) ? null : 'bad_text';
    case 'open_file':
      return typeof p.path === 'string' && p.path.length <= 600 && isAbsolute(p.path) && (p.folder === true || OPENABLE.has(extname(p.path).toLowerCase())) ? null : 'bad_file';
    case 'window_list': return null;
    case 'ui_list':
      if ((p.quick !== undefined && typeof p.quick !== 'boolean') || (p.fresh !== undefined && typeof p.fresh !== 'boolean')) return 'bad_window';
      if (p.budget !== undefined && !(Number.isInteger(p.budget) && p.budget >= 200 && p.budget <= 2500)) return 'bad_window';
      return p.hwnd === undefined || (typeof p.hwnd === 'string' && /^\d{1,20}$/.test(p.hwnd)) ? null : 'bad_window';
    case 'ui_do':
      if (!Number.isInteger(p.index) || p.index < 0 || p.index > 999 || !['invoke', 'focus', 'set'].includes(p.op)) return 'bad_element';
      if (p.gen !== undefined && !(Number.isInteger(p.gen) && p.gen >= 0)) return 'bad_element';
      return p.op !== 'set' || (typeof p.text === 'string' && p.text.length <= 2000) ? null : 'bad_text';
    case 'window_op':
      return typeof p.hwnd === 'string' && /^\d{1,20}$/.test(p.hwnd) && ['focus', 'minimize', 'maximize', 'restore', 'close', 'left', 'right'].includes(p.op) ? null : 'bad_window';
    case 'open_web': {
      if (typeof p.url !== 'string' || p.url.length > 2000) return 'bad_url';
      try { const u = new URL(p.url); return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password ? null : 'bad_url'; } catch { return 'bad_url'; }
    }
    case 'reminder':
      if (!(Number.isFinite(p.minutes) && p.minutes >= 1 && p.minutes <= MAX_REMINDER_MIN)) return 'bad_reminder';
      if (p.repeat !== undefined && typeof p.repeat !== 'boolean') return 'bad_reminder';
      if (p.repeat && p.minutes < 5) return 'bad_reminder';
      return p.note === undefined || (typeof p.note === 'string' && p.note.length <= 200) ? null : 'bad_reminder';
    case 'cancel_reminders': return null;
    case 'pdf_write':
      if (p.page !== undefined && !(Number.isInteger(p.page) && p.page >= 1 && p.page <= 2000)) return 'bad_pdf';
      return str(p.text, 3000) && ['top', 'middle', 'bottom'].includes(p.position) ? null : 'bad_pdf';
    case 'organize_downloads': case 'undo_organize': return null;
    case 'open_tool': case 'close_tool': return TOOLS.has(p.tool) ? null : 'bad_tool';
    case 'office_put': {
      if (!OFFICE_APPS.includes(p.app) || !p.plan || typeof p.plan !== 'object' || !KINDS[p.plan.kind]) return 'bad_office';
      let size = 0;
      try { size = JSON.stringify(p.plan).length; } catch { return 'bad_office'; }
      if (p.digits !== undefined && !['arabic', 'latin'].includes(p.digits)) return 'bad_office';
      return size <= 300000 && cleanPlan(p.plan.kind, p.plan) ? null : 'bad_office';
    }
    case 'office_draw':
      if (p.app !== null && p.app !== undefined && !['word', 'powerpoint', 'excel'].includes(p.app)) return 'bad_office';
      if (!SHAPES[p.shape] || (p.color !== null && p.color !== undefined && !hexOf(p.color))) return 'bad_office';
      if (!Number.isInteger(p.count) || p.count < 1 || p.count > 12) return 'bad_office';
      return typeof p.text === 'string' && p.text.length <= 80 ? null : 'bad_office';
    case 'office_format':
      if (!OFFICE_FORMATS.has(p.op)) return 'bad_office';
      if (p.op === 'size') return Number.isInteger(p.value) && p.value >= 6 && p.value <= 120 ? null : 'bad_office';
      if (p.op === 'color' || p.op === 'fill') return hexOf(p.value) ? null : 'bad_office';
      if (p.op === 'font') return typeof p.value === 'string' && FONT_NAME.test(p.value) ? null : 'bad_office';
      return null;
    case 'office_slide': return p.title === undefined || (typeof p.title === 'string' && p.title.length <= 120) ? null : 'bad_office';
    case 'office_equation':
      if (p.app !== null && p.app !== undefined && !['word', 'powerpoint', 'excel'].includes(p.app)) return 'bad_office';
      return str(p.text, 300) ? null : 'bad_office';
    case 'office_circle': case 'office_pdf': return null;
    case 'office_do': return cleanStep({ ...p, op: 'office' }) ? null : 'bad_office';
    case 'file_do': return cleanStep({ ...p, op: 'filedo' }) ? null : 'bad_file';
    case 'slide':
      if (!SLIDE_STEPS.includes(p.action)) return 'bad_slide';
      return p.action !== 'goto' || (Number.isInteger(p.n) && p.n >= 1 && p.n <= 999) ? null : 'bad_slide';
    case 'save_sheet':
      // A new spreadsheet in Documents\خلفون: a plain name (letters, digits, spaces, dashes) and CSV text.
      if (!str(p.name, 80) || !/^[\p{L}\p{N} _-]+$/u.test(p.name) || /^\.|\.$/.test(p.name)) return 'bad_sheet';
      return typeof p.csv === 'string' && p.csv.length > 0 && p.csv.length <= 500000 ? null : 'bad_sheet';
    default: return 'unknown_action';
  }
}

/**
 * @param {{platform: ReturnType<import('./platform.js').createPlatform>, getSettings: () => {level: number, kidsMode: boolean},
 *   downloadsDir: string, journal: import('../storage.js').JsonStore, scheduleReminder: (minutes: number, note: string, repeat?: boolean) => void, cancelReminders?: () => number}} deps
 */
export function createExecutor(deps) {
  const { platform } = deps;
  const hands = (op, args) => (deps.hands ? deps.hands.call(op, args) : Promise.resolve({ ok: false, error: 'unsupported' }));

  let lastUndo = null; // { action, at } — what «تراجع» takes back
  let touchedAt = 0; // when he last closed, moved or pressed something that Ctrl+Z does not take back
  const beyondCtrlZ = ({ type, params: p = {} }) => (type === 'press_key' ? p.key === 'close_tab' : type === 'key_combo' ? /^(?:alt\+f4|ctrl\+(?:shift\+)?w|ctrl\+f4)$/.test(p.keys) : type === 'window_op' ? p.op !== 'focus'
    : ['modify', 'destructive'].includes(ACTION_RISK[type]) && !/^(?:type_text|office_)/.test(type));

  async function run(action) {
    const invalid = validateAction(action);
    if (invalid) return { ok: false, error: invalid };
    // the emergency stop: nothing is done until the teacher lets go of it
    if (deps.isHalted?.() && !['active_window', 'window_list', 'find_files'].includes(action.type)) return { ok: false, error: 'halted' };
    const verdict = decide(action, deps.getSettings());
    if (!verdict.allowed) return { ok: false, error: verdict.reason };
    // destructive actions need the teacher's own yes, whoever asked for them (the second check of «confirm»)
    if (verdict.confirm && verdict.reason === 'destructive' && action.confirmed !== true) return { ok: false, error: 'needs_yes' };
    // 5.4: what a press or a click lands on is checked here too, not only by the tool that asked:
    // a password box is never touched, and a button that sends / deletes / submits (or «موافق» in a
    // «حذف؟» dialog) needs the teacher's yes in safe class mode, whoever asked for it
    if (deps.checkTargets && (action.type === 'mouse_click' || action.type === 'ui_do')) {
      const target = await targetOf(action);
      if (target?.risk?.kind === 'secure') return { ok: false, error: 'secure' };
      // his yes was for that button only: another one is under the point by now (a window came up, he went elsewhere)
      if (action.confirmed === true && action.forLabel && target?.risk?.label !== action.forLabel) return { ok: false, error: 'not_that_button' };
      if (target?.risk && action.confirmed !== true && deps.getSettings().safeClass !== false) {
        return { ok: false, error: 'needs_yes', data: { label: target.risk.label, say: target.risk.say, question: targetQuestion(target.risk) } };
      }
    }
    // the same two things by a shortcut: ctrl+enter and alt+s send in a mail or a chat (in Word ctrl+enter is only a new page),
    // delete and ctrl+d throw away files in a folder and on the desktop itself
    if (action.type === 'key_combo' && action.confirmed !== true && deps.activeWindow && deps.getSettings().safeClass !== false && /^(?:ctrl\+enter|alt\+s|(?:ctrl\+|shift\+)?del(?:ete)?|ctrl\+d)$/.test(action.params.keys)) {
      const w = await deps.activeWindow().catch(() => null); const front = String(w?.data?.process || '').replace(/\.exe$/i, '');
      const sends = /^(?:ctrl\+enter|alt\+s)$/.test(action.params.keys);
      if (w?.ok && (sends ? /^(?:outlook|olk|hxoutlook|thunderbird|(?:ms-?)?teams|whatsapp(?:\.root)?|telegram|slack|discord|messenger|msedge|chrome|firefox|brave|opera)$/i : /^explorer$/i).test(front)) {
        return { ok: false, error: 'needs_yes', data: { label: sends ? 'إرسال' : 'حذف', question: sends ? 'أرسلها؟ هالاختصار يرسل، وما ينرد.' : 'أحذف الملف المحدد؟' } };
      }
    }
    // keys and typing never go into a command line, the Run box or the Start search
    if ((['type_text', 'key_combo', 'press_key'].includes(action.type) || (action.type === 'ui_do' && action.params?.op === 'set')) && deps.activeWindow) {
      const w = await deps.activeWindow().catch(() => null);
      if (w?.ok && (isShellWindow(w.data) || (isFolderWindow(w.data) && startsProgram(action.params?.text)))) return { ok: false, error: 'blocked_window' };
    }
    // yellow: shown for three seconds, the teacher can cancel
    if (deps.softConfirm && deps.getSettings().yellowCountdown === true && colorOf(action, deps.getSettings()) === 'yellow') {
      if (!(await deps.softConfirm(action))) return { ok: false, error: 'cancelled' };
    }
    // 4.7: the teacher took the mouse, or the same action again and again: not done
    if (deps.handsGuard) {
      let pointer = null;
      try { pointer = deps.pointer?.() || null; } catch { pointer = null; }
      const g = deps.handsGuard.check(action, pointer);
      if (!g.ok) { try { deps.onHandsStop?.(g.error, action); } catch { /* only a notice */ } return { ok: false, error: g.error }; }
    }
    // 5.12 «يتأكد بعينه»: what can be checked afterwards is noted first (the windows open now)
    const watch = Boolean(deps.verifier?.watches(action));
    const was = watch ? await Promise.race([deps.verifier.before(action).catch(() => null), new Promise((r) => { setTimeout(() => r(null), 300).unref?.(); })]) : null;
    const res = await perform(action);
    // …and looked at after the answer, in the background: the reply is never held up by it
    if (watch && res?.ok) deps.verifier.after(action, res, was).catch(() => {});
    if (res?.ok) deps.handsGuard?.done(action, res);
    if (res?.ok) {
      const u = undoFor(action, res); const files = ['organize_downloads', 'file_do'].includes(action.type);
      // a copy (to the stick too), or a tidying that moved nothing: «تراجع» must not bring back an older move from its journal
      if (files && !(res.data?.moves?.length || res.data?.moved > 0)) lastUndo = { action: null, from: action.type, at: Date.now() };
      else if (u) lastUndo = { action: u, from: action.type, at: Date.now() };
      else if (u === null && undoFor(action)) lastUndo = { action: null, from: res.data?.mode === 'file' ? 'new_file' : 'excel', at: Date.now() };
      else if (beyondCtrlZ(action) && lastUndo?.action?.type === 'key_combo') lastUndo = { action: null, from: action.type, at: Date.now() }; // (Ctrl+Z would land in what came after it)
      if (beyondCtrlZ(action)) touchedAt = Date.now();
    }
    try { deps.onDone?.(action, res); } catch { /* the log never gets in the way */ }
    return res;
  }

  /** 5.4: the element a click or a press lands on, and what pressing it would do (null when it can't be read). */
  async function targetOf(action) {
    const p = action.params || {};
    let res;
    if (action.type === 'ui_do') res = await hands('ui_info', { index: p.index }).catch(() => null);
    else if ((p.button || 'left') === 'left') res = await hands('ui_at', { x: p.x, y: p.y }).catch(() => null);
    if (!res?.ok || typeof res.data !== 'string' || !res.data) return null;
    const el = parseUiLines(`0\t${res.data}`)[0];
    if (!el) return null;
    // typing into a box only focuses it: only its being a password box matters then
    if (action.type === 'ui_do' && action.params.op !== 'invoke') return /(^|\s)p(\s|$)/.test(el.flags) ? { el, risk: targetRisk(el) } : { el, risk: null };
    return { el, risk: targetRisk(el) };
  }

  /** «تراجع»: takes back the last action that can be (within five minutes). */
  async function undo() {
    // ('idle': Khalfoun himself did nothing here lately, so «تراجع» can only mean the program in front)
    if (!lastUndo || Date.now() - lastUndo.at > 5 * 60 * 1000) return { ok: false, error: Date.now() - touchedAt > 5 * 60 * 1000 ? 'idle' : 'nothing' };
    const u = lastUndo; lastUndo = null;
    if (!u.action) return { ok: false, error: 'nothing', data: { from: u.from } };
    if (u.action.type === 'key_combo') {
      if (!deps.hands) return { ok: false, error: 'unsupported' };
      const w = await deps.activeWindow?.().catch(() => null);
      const r = await deps.hands.call('keys', { keys: 'ctrl+z' });
      return r?.ok ? { ok: true, data: { from: u.from, keys: true, process: w?.ok ? String(w.data?.process || '') : '' } } : { ok: false, error: r?.error || 'failed' };
    }
    const r = await perform(u.action);
    return r?.ok ? { ok: true, data: { from: u.from } } : r;
  }

  async function perform(action) {
    const p = action.params || {};
    try {
      switch (action.type) {
        case 'open_app': return await platform.openApp(p.app);
        case 'close_app': return await platform.closeApp(p.app);
        case 'open_installed': return await platform.openInstalled(p.name.trim());
        case 'press_key': {
          // «الشريحة الجاية» with PowerPoint in front: PowerPoint itself moves (the keys could land
          // in Khalfoun's own window or move the cursor in the normal view); else the key as before
          if (KEY_SLIDES[p.key] && deps.office?.slideShow && deps.activeWindow) {
            const w = await deps.activeWindow().catch(() => null);
            if (w?.ok && /^powerpnt(\.exe)?$/i.test(String(w.data?.process || ''))) {
              const r = await deps.office.slideShow({ action: KEY_SLIDES[p.key] }).catch(() => null);
              if (r?.ok || r?.error === 'timeout') return r; // (PowerPoint is slow, and may still move: the key as well would be two slides)
            }
          }
          return await platform.pressKey(p.key);
        }
        case 'slide': {
          const r = deps.office?.slideShow ? await deps.office.slideShow({ action: p.action, n: p.n }).catch(() => null) : null;
          if (r?.ok || r?.error === 'timeout') return r;
          // PowerPoint not reachable: its keys go to the window in front (a PDF, a show in a browser)
          if (SLIDE_KEYS[p.action]) { const k = await platform.pressKey(SLIDE_KEYS[p.action]); return k?.ok ? { ...k, data: { ...(k.data || {}), by: 'keys' } } : k; }
          return r || { ok: false, error: 'no_office' };
        }
        case 'read_selection': return await platform.readSelection();
        case 'open_download': {
          // Only a plain file name inside the Downloads folder, and only if it is there.
          const file = join(deps.downloadsDir, p.name);
          try { await access(file); } catch { return { ok: false, error: 'no_file' }; }
          const err = await platform.openPath(file);
          return err ? { ok: false, error: err } : { ok: true };
        }
        case 'read_screen': return deps.readScreen ? await deps.readScreen() : { ok: false, error: 'unsupported' };
        case 'find_on_screen': return deps.findOnScreen ? await deps.findOnScreen(p.text) : { ok: false, error: 'unsupported' };
        case 'active_window': return deps.activeWindow ? await deps.activeWindow() : { ok: false, error: 'unsupported' };
        case 'open_tool': return deps.openTool ? deps.openTool(p.tool) : { ok: false, error: 'unsupported' };
        case 'office_do': {
          if (!deps.office) return { ok: false, error: 'unsupported' };
          const { op: _, ...o } = cleanStep({ ...p, op: 'office' });
          return o.do === 'pdf' ? await deps.office.pdf() : await deps.office.act(o);
        }
        case 'file_do': {
          const { op: _, ...o } = cleanStep({ ...p, op: 'filedo' });
          const r = await fileDo(o, { roots: deps.fileRoots || [], folderPath: platform.folderPath, hands });
          // a move or a new name can be taken back like the tidying of the downloads («رجع الملفات»)
          if (r.ok && r.data.moves?.length) await deps.journal?.write({ at: Date.now(), moves: r.data.moves });
          return r;
        }
        case 'office_put': case 'office_draw': case 'office_format': case 'office_slide': case 'office_equation': case 'office_circle': case 'office_pdf': {
          if (!deps.office) return { ok: false, error: 'unsupported' };
          const fn = { office_put: 'put', office_draw: 'draw', office_format: 'format', office_slide: 'slide', office_equation: 'equation', office_circle: 'circle', office_pdf: 'pdf' }[action.type];
          // The plan is checked once more before anything is written.
          const params = action.type === 'office_put' ? { ...p, plan: cleanPlan(p.plan.kind, p.plan) } : p;
          return await deps.office[fn](params);
        }
        case 'save_sheet': {
          if (!deps.documentsDir) return { ok: false, error: 'unsupported' };
          const dir = join(deps.documentsDir, 'خلفون');
          await mkdir(dir, { recursive: true });
          let file = join(dir, `${p.name.trim()}.csv`); // the same list again: the same file; anything else beside it, never over it
          if (await readFile(file, 'utf8').catch(() => p.csv) !== p.csv) file = await freeName(dir, `${p.name.trim()}.csv`);
          await writeFile(file, p.csv, 'utf8');
          const err = deps.openSaved === false ? 'skipped' : await platform.openPath(file);
          return { ok: true, data: { file, opened: !err } };
        }
        case 'close_tool': return deps.closeTool ? deps.closeTool(p.tool) : { ok: false, error: 'unsupported' };
        case 'open_url': return await platform.openUrl(p.url);
        case 'open_folder': {
          if (p.folder !== 'usb') return await platform.openFolder(p.folder);
          const all = await deps.hands?.call('sticks', {}).catch(() => null); const stick = String(all?.data || '').split('\n').map((x) => x.trim()).find((x) => /^[A-Z]:\\$/.test(x));
          if (!stick) return { ok: false, error: 'no_stick' };
          const e = await platform.openPath(stick); return e ? { ok: false, error: 'failed' } : { ok: true };
        }
        case 'open_settings': return platform.openSettings ? await platform.openSettings(p.page) : { ok: false, error: 'unsupported' };
        case 'search': return await platform.search(p.query.trim(), p.engine, { safe: deps.getSettings().kidsMode === true });
        case 'volume': return await platform.volume(p.direction);
        case 'screenshot': return await platform.screenshot();
        // The Claude mind clicked where the text goes: paste right there (no window switching).
        case 'type_text':
          if (p.here === true && deps.hands && platform.pasteHere) return await platform.pasteHere(p.text, () => hands('keys', { keys: 'ctrl+v' }), { quick: p.quick === true });
          return await platform.typeText(p.text);
        case 'mouse_click': deps.beforeClick?.(p); return await hands('click', { x: p.x, y: p.y, button: p.button || 'left', double: p.clicks === 2, triple: p.clicks === 3, modifiers: p.modifiers || '' });
        case 'mouse_move': return await hands('move', { x: p.x, y: p.y });
        case 'mouse_drag': deps.beforeClick?.({ x: p.x1, y: p.y1 }); return await hands('drag', { x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 });
        case 'mouse_scroll': deps.beforeClick?.(p); return await hands('scroll', { x: p.x, y: p.y, direction: p.direction, amount: p.amount });
        case 'key_combo': return await hands('keys', { keys: p.keys, times: p.times || 1 });
        case 'pc_set': return p.what === 'lock' ? await platform.lock() : p.what === 'screens' ? await platform.screens(p.value) : await hands('pc', { what: p.what, value: p.value });
        case 'new_folder': return await platform.newFolder(p.folder, p.name);
        case 'find_files':
          if (p.newest) { const dir = platform.folderPath(p.folder); return { ok: true, data: dir ? await findFiles([dir], '', { kind: p.kind, depth: 0, max: 3 }) : [] }; }
          return { ok: true, data: await findFiles(deps.fileRoots || [], String(p.query || ''), { kind: p.kind }) };
        case 'open_file': {
          // Only a document inside his own folders, checked again with links resolved.
          if (!(await insideRoots(deps.fileRoots || [], p.path))) return { ok: false, error: 'no_file' };
          const err = await platform.openPath(p.path);
          return err ? { ok: false, error: err } : { ok: true };
        }
        case 'window_list': return await hands('win_list', {});
        // the window's own buttons and boxes (UI Automation); a button with no other way is clicked
        case 'ui_list': return await hands('ui_list', { ...(p.hwnd ? { hwnd: p.hwnd } : {}), ...(p.budget ? { budget: p.budget } : {}), ...(p.quick ? { quick: true } : {}), ...(p.fresh ? { fresh: true } : {}) });
        case 'ui_do': {
          const res = await hands('ui_do', { index: p.index, op: p.op, ...(p.op === 'set' ? { text: p.text } : {}), ...(Number.isInteger(p.gen) ? { gen: p.gen } : {}) });
          if (res?.ok && p.op === 'set' && res.data === 'paste') {
            return await platform.pasteHere?.(p.text, () => hands('keys', { keys: 'ctrl+v' })) ?? { ok: false, error: 'unsupported' };
          }
          const m = res?.ok && /^click:(-?\d+),(-?\d+)$/.exec(String(res.data || ''));
          if (!m) return res;
          const at = { x: Number(m[1]), y: Number(m[2]) };
          deps.beforeClick?.(at);
          const clicked = await hands('click', { ...at, button: 'left', double: false, triple: false, modifiers: '' });
          if (!clicked?.ok || p.op !== 'set') return clicked?.ok ? { ok: true, data: { clicked: at } } : clicked;
          return await platform.pasteHere?.(p.text, () => hands('keys', { keys: 'ctrl+v' })) ?? { ok: false, error: 'unsupported' };
        }
        case 'window_op': return await hands('win_do', { hwnd: p.hwnd, op: p.op });
        case 'open_web': return platform.openWeb ? await platform.openWeb(p.url) : { ok: false, error: 'unsupported' };
        case 'reminder':
          deps.scheduleReminder(Math.round(p.minutes), p.note || '', Boolean(p.repeat));
          return { ok: true };
        case 'pdf_write': {
          if (!deps.writePdf) return { ok: false, error: 'unsupported' };
          return await deps.writePdf(p.text, p.position, p.page || 1);
        }
        case 'cancel_reminders':
          return { ok: true, data: { cancelled: deps.cancelReminders ? deps.cancelReminders() : 0 } };
        case 'organize_downloads': {
          const { moves } = await organizeFolder(deps.downloadsDir);
          if (moves.length) await deps.journal.write({ at: Date.now(), moves });
          return { ok: true, data: { moved: moves.length } };
        }
        case 'undo_organize': {
          const last = await deps.journal.read();
          if (!last?.moves?.length) return { ok: true, data: { restored: 0 } };
          const { restored } = await undoMoves(last.moves);
          await deps.journal.write({ at: Date.now(), moves: [] });
          return { ok: true, data: { restored } };
        }
        default: return { ok: false, error: 'unknown_action' };
      }
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }

  return { run, undo };
}
