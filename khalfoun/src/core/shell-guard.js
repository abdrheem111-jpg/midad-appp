// Programs and keys that open a command line (or run any program by name). Khalfoun never needs
// them for teaching, and they are exactly what a hidden instruction — on a web page, a screen,
// or a student's paper — would try to reach. Checked in the main process before any action runs.

/** A Start-menu program name or app id that is a shell, a terminal, or can run code. */
export const BLOCKED_PROGRAM = /(?:^|[\s\\/._-])(?:cmd|command\s*prompt|power\s*shell|pwsh|windows\s*terminal|terminal|wt|wsl|bash|ubuntu|debian|kali|git\s*bash|regedit|registry\s*editor|mshta|wscript|cscript|run\s*dialog)(?:$|[\s\\/._!-])|موجه\s*الاوامر|سطر\s*الاوامر|باور\s*شيل|البور\s*شيل|بور\s*شيل|سي\s*ام\s*دي|ترمينال|الطرفيه|محرر\s*التسجيل|محرر\s*السجل/i;

/** Key combinations that open «Run», the power-user menu, or Task Manager's «run new task». */
const BLOCKED_KEYS = new Set(['win+r', 'win+x', 'ctrl+shift+esc', 'ctrl+alt+del']);
const SAME_KEY = { escape: 'esc', delete: 'del' };
export function blockedKeys(keys) {
  const sorted = String(keys || '').toLowerCase().replace(/\s+/g, '').split('+').map((k) => SAME_KEY[k] || k).sort().join('+');
  for (const b of BLOCKED_KEYS) if (b.split('+').sort().join('+') === sorted) return true;
  return false;
}

/** The window in front is a shell, the Run box, or the Start search (typing there runs programs). */
const SHELL_PROCESS = /^(?:cmd|powershell|pwsh|windowsterminal|wt|conhost|openconsole|wsl|bash|mintty|regedit|mshta|wscript|cscript|searchhost|searchapp|searchui|startmenuexperiencehost)(?:\.exe)?$/i;
const RUN_TITLE = /^(?:run|تشغيل|ausführen|exécuter|ejecutar|create new task|إنشاء مهمة جديدة|انشاء مهمة جديدة)$/i;
// window titles are only trusted for the windows that host a command line or a «run» box
// (a YouTube tab or a Word file may well have «PowerShell» in its title)
const TITLE_HOSTS = /^(?:explorer|taskmgr|conhost|openconsole|windowsterminal|applicationframehost)(?:\.exe)?$/i;
export function isShellWindow(w) {
  if (!w) return false;
  const proc = String(w.process || '').trim();
  const title = String(w.title || '').trim();
  if (SHELL_PROCESS.test(proc)) return true;
  if (!TITLE_HOSTS.test(proc)) return false;
  if (RUN_TITLE.test(title)) return true;
  return /administrator:|windows powershell|command prompt|موجه الأوامر|موجه الاوامر/i.test(title);
}
