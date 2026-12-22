// 5.4 «اضغط على زر حفظ» said to Khalfoun: the window in front is read (UI Automation), the spoken
// target is found on the PC (core/ui-resolve.js) and pressed through the executor, with no mind and no
// internet. Anything unclear goes back to the page, which hands the sentence to Claude: nothing found,
// two close matches, a password box, or a button that sends / deletes / submits (Claude's own press
// asks the teacher first). Every press still passes the executor's checks (permission level, the
// teacher's mouse, the target check).

import { listGen, parseUiLines, parsePressCommand, resolveTarget, opFor } from '../core/ui-resolve.js';
import { targetRisk } from '../core/target-risk.js';

/**
 * @param {{run: (action: object) => Promise<{ok: boolean, data?: any, error?: string}>, log?: Function}} deps
 */
export function createVoicePress(deps) {
  const log = deps.log || (() => {});
  /**
   * @param {string} sentence what the teacher said
   * @returns {Promise<{ok: true, name: string, op: string} | {ok: false, handOff?: boolean, why: string, name?: string, choices?: string[]}>}
   */
  async function press(sentence) {
    const want = parsePressCommand(sentence);
    if (!want) return { ok: false, handOff: true, why: 'not_a_press' };
    let list; let got;
    for (const fresh of [false, true]) { // (5.15: not in the list that was ready: read now, once)
      list = await deps.run({ type: 'ui_list', params: { quick: true, ...(fresh ? { fresh } : {}) } });
      if (!list?.ok) return { ok: false, handOff: true, why: list?.error || 'no_list' };
      got = resolveTarget(want, parseUiLines(list.data));
      if (got) break;
    }
    if (!got) return { ok: false, handOff: true, why: 'not_found' };
    if (got.ambiguous) return { ok: false, handOff: true, why: 'ambiguous', choices: got.ambiguous.map((e) => e.name).slice(0, 4) };
    const el = got.el;
    const risk = targetRisk(el);
    if (risk?.kind === 'secure') return { ok: false, why: 'secure', name: el.name };
    if (risk) return { ok: false, handOff: true, why: 'risky', name: el.name };
    const op = opFor(el);
    const gen = listGen(list.data);
    const res = await deps.run({ type: 'ui_do', params: { index: el.id, op, ...(gen !== null ? { gen } : {}) } });
    log('voice press', `«${el.name}» ${op}`, res?.ok ? 'ok' : `failed: ${res?.error}`);
    if (res?.ok) return { ok: true, name: el.name, op };
    // a list that went old under it, or the executor asking for a yes: Claude takes it from here
    return { ok: false, handOff: ['stale', 'needs_yes'].includes(res?.error), why: res?.error || 'failed', name: el.name };
  }
  return { press };
}
