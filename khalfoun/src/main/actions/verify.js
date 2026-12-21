// 5.12 «يتأكد بعينه»: after Khalfoun does something, he looks that it really happened, instead of
// taking the command's «ok» on trust (5.10 showed why: a paste reported done that never reached
// Notepad). He checks what he can check for sure, on this PC, after the action has answered:
//   - a program he opened: a new window, or that program in front, within a few seconds;
//   - text he typed or pasted: the words are on the page in front (read like a screen reader).
// When he can't see it, he tells the teacher in one short line (a notice), and changes nothing:
// a paste or an «open» is never done again on its own, because doing it twice is worse.
// When the page can't be read at all (a game, a picture), he says nothing: no guessing.

/** How long a program may take to show its window (a cold Office or GeoGebra on a school PC). */
export const OPEN_WAIT_MS = 15000;
const OPEN_STEP_MS = 1000;
/** The windows each known program shows (open_app ids), to know it is the one in front. */
const APP_PROCESS = {
  notepad: /^notepad$/i, calculator: /^(calculatorapp|calc|applicationframehost)$/i, paint: /^mspaint$/i, word: /^winword$/i,
  excel: /^excel$/i, powerpoint: /^powerpnt$/i, explorer: /^explorer$/i, settings: /^(systemsettings|applicationframehost)$/i,
};
/** Browsers often open a tab in a window that is already in front: nothing to see for sure. */
const BROWSER = /chrome|edge|firefox|brave|opera|browser|كروم|ايدج|إيدج|فايرفوكس|متصفح/i;
/** How long after a paste the page is read (the program draws the words first). */
export const TYPE_WAIT_MS = 400;

/** Letters, digits and maths signs only, so line breaks, wrapping, spaces and marks don't decide what was seen. */
export function squash(text) {
  return String(text || '').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[\s\p{P}]+/gu, '').replace(/[^\P{S}+=×÷<>^√]/gu, '').toLowerCase();
}

/** The end of what was typed (what is surely on the screen right at the caret), squashed. */
export function typedTail(text, letters = 24) {
  const s = squash(text);
  return s.length > letters ? s.slice(-letters) : s;
}

/**
 * Is what was typed just before the caret? The last letters must be there; one word changed by the
 * program (AutoCorrect) still counts, so three overlapping pieces of the end are tried.
 */
export function typedOnPage(text, page) {
  const tail = typedTail(text);
  if (page.includes(tail)) return true;
  if (tail.length < 18) return false;
  return [tail.slice(0, 10), tail.slice(7, 17), tail.slice(-10)].some((piece) => page.includes(piece));
}

/** «hwnd\tprocess\tstate\trect\ttitle» lines (hands.ps1 win_list) → [{hwnd, process}], top window first. */
export function windowsOf(data) {
  return String(data || '').split('\n').map((l) => l.split('\t')).filter((f) => /^\d+$/.test(f[0]))
    .map((f) => ({ hwnd: f[0], process: String(f[1] || '').toLowerCase() }));
}

/**
 * @param {{caretText?: (skip: number[]) => Promise<{ok: boolean, data?: string, error?: string}|null>,
 *   windowIds?: () => (Set<string>|null), front?: () => Promise<{process?: string, title?: string}|null>,
 *   ownPids?: () => number[], onMiss?: (miss: {why: string, action: object}) => void,
 *   wait?: (ms: number) => Promise<void>, now?: () => number, log?: (...a: any[]) => void, platform?: string}} d
 * windowIds: the open windows the window watcher sees now (its own PowerShell); front: the person's window in front (the focus helper); caretText: the text just
 * before the caret in that window, read by the keys helper that is already open (keys-host.ps1),
 * so nothing new starts while the person types (a helper starting can take the focus for a moment).
 */
export function createVerifier(d) {
  const wait = d.wait || ((ms) => new Promise((r) => { setTimeout(r, ms); }));
  const now = d.now || Date.now;
  const log = d.log || (() => {});
  const platform = d.platform || process.platform;
  const miss = (why, action) => { log('verify: not seen', why, action.type); try { d.onMiss?.({ why, action }); } catch { /* only a notice */ } };
  const ids = () => { try { const s = d.windowIds?.(); return s ? new Set(s) : null; } catch { return null; } };
  const frontNow = async () => { try { return (await d.front?.()) || null; } catch { return null; } };
  const keyOf = (f) => (f ? `${String(f.process || '').toLowerCase()}\u0000${f.title || ''}` : '');

  /** Taken just before the action, for the check after it (fast: no hands call). */
  async function before(action) {
    if (platform !== 'win32') return null;
    if (action.type === 'open_app' || action.type === 'open_installed') {
      // the window watcher's list when it runs; the window in front always
      const front = await frontNow();
      const wins = ids();
      if (!wins && !front) return null;
      return { ids: wins, front: keyOf(front) };
    }
    return null;
  }

  async function checkOpen(action, was) {
    if (!was) return 'unknown';
    const want = action.type === 'open_app' ? APP_PROCESS[action.params?.app] : null;
    const until = now() + OPEN_WAIT_MS;
    while (now() < until) {
      await wait(OPEN_STEP_MS);
      const wins = was.ids ? ids() : null;
      if (wins) for (const id of wins) if (!was.ids.has(id)) return 'seen'; // a new window
      const f = await frontNow();
      if (f && want && want.test(String(f.process || '').replace(/\.exe$/i, ''))) return 'seen'; // that program is in front
      if (f && keyOf(f) !== was.front) return 'seen'; // a window that was already open came to the front
    }
    return 'missed';
  }

  async function checkTyped(action) {
    const tail = typedTail(action.params?.text);
    if (tail.length < 2) return 'unknown';
    if (!d.caretText) return 'unknown';
    await wait(TYPE_WAIT_MS);
    const r = await d.caretText(d.ownPids?.() || []).catch(() => null);
    if (!r?.ok || typeof r.data !== 'string') return 'unknown'; // a box that can't be read: no claim either way
    const before = squash(r.data);
    if (before.length === 0) return 'unknown';
    return typedOnPage(action.params?.text, before) ? 'seen' : 'missed';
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
    && !(action.type === 'open_app' && action.params?.app === 'browser')
    && !(action.type === 'open_installed' && BROWSER.test(String(action.params?.name || '')));

  return { before, after, watches };
}
