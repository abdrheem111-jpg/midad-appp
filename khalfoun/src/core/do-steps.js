// Khalfoun 3.34: several hand steps in one go («افتح وورد واكتب العنوان واحفظ»),
// stopping at the first one that fails so Claude can look and try another way.

/**
 * @param {Array<{tool: string, args?: object}>} steps
 * @param {(tool: string, args: object) => Promise<{content: Array<{text: string}>, isError?: boolean}>} call
 * @param {{allowed?: (tool: string) => boolean, max?: number}} [o]
 * @returns {Promise<{done: number, total: number, stoppedAt: number|null, lines: string[], isError: boolean}>}
 */
export async function runSteps(steps, call, o = {}) {
  const max = o.max ?? 12;
  const allowed = o.allowed || (() => true);
  const list = Array.isArray(steps) ? steps.slice(0, max) : [];
  const lines = [];
  let done = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i] || {};
    const tool = String(s.tool || '');
    if (!allowed(tool)) {
      lines.push(`${i + 1}. ${tool || '؟'}: ما ينفع داخل الخطوات.`);
      return { done, total: list.length, stoppedAt: i, lines, isError: true };
    }
    let r;
    try { r = await call(tool, s.args || {}); } catch (err) { r = { content: [{ text: `خطأ: ${String(err?.message || err).slice(0, 120)}` }], isError: true }; }
    const said = (r?.content || []).map((c) => c.text).filter(Boolean).join(' ').slice(0, 300);
    lines.push(`${i + 1}. ${tool}: ${said || 'تم.'}`);
    if (r?.isError || /^المعلم ما وافق/.test(said)) return { done, total: list.length, stoppedAt: i, lines, isError: !!r?.isError };
    done++;
  }
  if (Array.isArray(steps) && steps.length > max) lines.push(`(وقفت عند ${max} خطوات، الباقي اطلبه بعدين)`);
  return { done, total: list.length, stoppedAt: null, lines, isError: false };
}
