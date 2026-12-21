// 5.12 «يتأكد بعينه»: after Khalfoun does something, he looks that it really happened, instead of
// taking the command's «ok» on trust (5.10 showed why: a paste reported done that never reached
// Notepad). He checks what he can check for sure, on this PC, after the action has answered:
//   - a program he opened: a new window, or that program in front, within a few seconds;
//   - text he typed or pasted: the words are on the page in front (read like a screen reader).
// When he can't see it, he tells the teacher in one short line (a notice), and changes nothing:
// a paste or an «open» is never done again on its own, because doing it twice is worse.
// When the page can't be read at all (a game, a picture), he says nothing: no guessing.

/** How long a program may take to show its window. */
export const OPEN_WAIT_MS = 8000;
const OPEN_STEP_MS = 500;
/** How long after a paste the page is read (the program draws the words first). */
export const TYPE_WAIT_MS = 400;

/** Letters only, so line breaks, wrapping, spaces and marks don't decide what was seen. */
export function squash(text) {
  return String(text || '').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase();
}

/** The end of what was typed (what is surely on the screen right at the caret), squashed. */
export function typedTail(text, letters = 24) {
  const s = squash(text);
  return s.length > letters ? s.slice(-letters) : s;
}

/** «L\ttext\tbox» lines of the page (hands.ps1 ui_text) → the visible text, squashed; null when nothing was read. */
export function pageText(data) {
  const lines = String(data || '').split('\n').map((l) => l.split('\t')).filter((f) => (f[0] === 'L' || f[0] === 'S') && f.length >= 2).map((f) => f[1]);
  return lines.length ? squash(lines.join('')) : null;
}

/** «hwnd\tprocess\tstate\trect\ttitle» lines (hands.ps1 win_list) → [{hwnd, process}], top window first. */
export function windowsOf(data) {
  return String(data || '').split('\n').map((l) => l.split('\t')).filter((f) => /^\d+$/.test(f[0]))
    .map((f) => ({ hwnd: f[0], process: String(f[1] || '').toLowerCase() }));
}

/**
 * @param {{hands: (op: string, args?: object) => Promise<{ok: boolean, data?: any, error?: string}>,
 *   ownProcesses?: () => string[], ownPids?: () => number[], onMiss?: (miss: {why: string, action: object}) => void,
 *   wait?: (ms: number) => Promise<void>, now?: () => number, log?: (...a: any[]) => void, platform?: string}} d
 */
export function createVerifier(d) {
  const wait = d.wait || ((ms) => new Promise((r) => { setTimeout(r, ms); }));
  const now = d.now || Date.now;
  const log = d.log || (() => {});
  const platform = d.platform || process.platform;
  const own = () => new Set((d.ownProcesses?.() || []).map((p) => String(p).toLowerCase()));
  const listWindows = async () => {
    const r = await d.hands('win_list', {}).catch(() => null);
    return r?.ok ? windowsOf(r.data).filter((w) => !own().has(w.process)) : null;
  };
  const miss = (why, action) => { log('verify: not seen', why, action.type); try { d.onMiss?.({ why, action }); } catch { /* only a notice */ } };

  /** Taken just before the action, for the check after it. */
  async function before(action) {
    if (platform !== 'win32') return null;
    if (action.type === 'open_app' || action.type === 'open_installed') {
      const wins = await listWindows();
      return wins ? { hwnds: new Set(wins.map((w) => w.hwnd)), front: wins[0]?.hwnd || null } : null;
    }
    return null;
  }

  async function checkOpen(action, was) {
    if (!was) return 'unknown';
    const until = now() + OPEN_WAIT_MS;
    while (now() < until) {
      await wait(OPEN_STEP_MS);
      const wins = await listWindows();
      if (!wins) return 'unknown';
      if (wins.some((w) => !was.hwnds.has(w.hwnd))) return 'seen'; // a new window
      if (wins[0] && wins[0].hwnd !== was.front) return 'seen'; // a window that was already open came to the front
    }
    return 'missed';
  }

  async function checkTyped(action) {
    const tail = typedTail(action.params?.text);
    if (tail.length < 2) return 'unknown';
    await wait(TYPE_WAIT_MS);
    const r = await d.hands('ui_text', { skip: d.ownPids?.() || [] }).catch(() => null);
    if (!r?.ok) return 'unknown';
    const seen = pageText(r.data);
    if (seen === null || seen.length === 0) return 'unknown'; // a page that can't be read: no claim either way
    return seen.includes(tail) ? 'seen' : 'missed';
  }

  /**
   * Called after the action answered ok. Runs in the background (the reply is not held up) and
   * resolves to 'seen' | 'missed' | 'unknown'; a miss is also told through onMiss.
   */
  async function after(action, res, was) {
    if (platform !== 'win32' || !res?.ok) return 'unknown';
    let out = 'unknown';
    try {
      if (action.type === 'open_app' || action.type === 'open_installed') out = await checkOpen(action, was);
      else if (action.type === 'type_text') out = await checkTyped(action);
    } catch { out = 'unknown'; }
    if (out === 'missed') miss(action.type === 'type_text' ? 'not_typed' : 'not_opened', action);
    else if (out === 'seen') log('verify: seen', action.type);
    return out;
  }

  /** Which actions are looked at afterwards. */
  // (the browser is left out: it often opens a tab in a window that is already in front)
  const watches = (action) => platform === 'win32' && ['open_app', 'open_installed', 'type_text'].includes(action?.type)
    && !(action.type === 'open_app' && action.params?.app === 'browser');

  return { before, after, watches };
}
