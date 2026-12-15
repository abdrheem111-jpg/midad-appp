// Khalfoun 3.34: what Khalfoun did with its hands, so the teacher can ask «ويش سويت؟» and take a step back.

const MAX = 60;

export class ActionLog {
  constructor({ now = () => Date.now(), max = MAX } = {}) {
    this.now = now;
    this.max = max;
    /** @type {Array<{t: number, tool: string, what: string, ok: boolean, undo: string|null}>} */
    this.items = [];
  }

  /** Record one step. undo says how to take it back (e.g. 'ctrl+z'), or null when it can't be. */
  add(tool, what, { ok = true, undo = null } = {}) {
    this.items.push({ t: this.now(), tool: String(tool), what: String(what).slice(0, 160), ok: !!ok, undo });
    if (this.items.length > this.max) this.items.splice(0, this.items.length - this.max);
  }

  /** The last n steps within the last `withinMs` (newest last). */
  recent(n = 10, withinMs = 30 * 60 * 1000) {
    const since = this.now() - withinMs;
    return this.items.filter((i) => i.t >= since).slice(-n);
  }

  /** The newest step that can be taken back. */
  lastUndoable() {
    for (let i = this.items.length - 1; i >= 0; i--) if (this.items[i].ok && this.items[i].undo) return this.items[i];
    return null;
  }

  /** A short Arabic list for Claude or the phone. */
  text(n = 10) {
    const list = this.recent(n);
    if (!list.length) return 'ما سويت شي بيديني في آخر نص ساعة.';
    const ago = (t) => {
      const s = Math.max(0, Math.round((this.now() - t) / 1000));
      return s < 60 ? `قبل ${s} ث` : `قبل ${Math.round(s / 60)} د`;
    };
    return list.map((i, k) => `${k + 1}. ${i.what}${i.ok ? '' : ' (ما زبط)'} · ${ago(i.t)}${i.undo ? ` · يتراجع بـ ${i.undo}` : ''}`).join('\n');
  }
}
