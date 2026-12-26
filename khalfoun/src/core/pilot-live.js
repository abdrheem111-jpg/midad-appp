// 5.13 «الطيّار»: starting while he is still talking, like a person who hears «افتح المفكرة و…» and is
// already on his way to it. The live words (Azure streaming) are read again each time they grow; a step
// may start before the sentence ends only when
//   • it opens something or goes to it (EARLY_OPS): nothing written, pressed, closed or sent;
//   • he has gone on to the next part, or (only when he said Khalfoun's name) his words have not changed for a moment;
//   • it is nothing of his own that the class should not see (his WhatsApp, his mail, his pictures);
//   • every step before it has started too, and the words before it have not changed.
// When the sentence is final its steps are compared with what was started, so nothing is done twice.
// Pure: words, a clock and the reader come from outside.

import { EARLY_OPS, sameStep } from './pilot.js';

/** Words that stay the same this long are taken as said. Without his name never: «افتح الحاسبة … حقتك وحل» is for the class. */
export const STILL_MS = 260;

/** 5.18: things that hurt nothing and are undone in a word may begin on this pause, when they are all he asked for. */
export const STILL_EASY_MS = 400;
export const isEasy = (s) => s?.op === 'scroll' || (s?.op === 'key' && ['zoom_in', 'zoom_out', 'zoom_reset', 'page_down', 'page_up', 'top', 'bottom'].includes(s.key)) || (s?.op === 'window' && s.do !== 'close') || (s?.op === 'pc' && ['volume', 'brightness'].includes(s.what)) || s?.op === 'focus';

/** What may open on a pause alone, before anything follows it: a name heard half-way is not enough for the rest. */
const ON_A_PAUSE = new Set(['open', 'settings', 'folder', 'url']);
/** The mind's Office tools open these themselves, and a search opens its own site: only once the next part is known. */
const LATER = (s) => (s.op === 'open' && ['word', 'excel', 'powerpoint', 'browser'].includes(s.app)) || (s.op === 'url' && ['youtube', 'google'].includes(s.app));
/** Never before the sentence ends: «افتح الواتساب … في البيت وشوفوا الواجب» would show his chats on the projector. */
const PRIVATE = (s) => /^(?:whatsapp|gmail|outlook|mail|teams|telegram|messenger|instagram|photos|pictures)$/i.test(s.app || s.folder || s.name || '');

export class LiveOrder {
  /** @param {{read: (text: string, named: boolean) => ({steps: object[], rest: string}|null)}} o read: core/pilot.js parseOrder */
  constructor(o) { this.o = o; this.reset(); }

  /** A new sentence. */
  reset() {
    this.text = ''; this.since = 0; this.named = false;
    this.order = null;
    /** @type {object[]} the steps already started, in order */
    this.started = [];
    this.off = false; // the words before a started step changed: nothing more starts early
  }

  /**
   * The words so far.
   * @returns {object[]} steps to start now
   */
  words(text, now, named = false) {
    const t = String(text || '').trim();
    if (t !== this.text || named !== this.named) {
      this.text = t; this.named = named; this.since = now;
      this.order = t ? this.o.read(t, named) : null;
    }
    return this.due(now);
  }

  /** Steps whose moment has come (called again while the words stay the same). */
  due(now) {
    const out = [];
    if (this.off || !this.order) return out;
    const { steps, rest } = this.order;
    if (this.started.some((s, i) => !steps[i] || !sameStep(s, steps[i]))) { this.off = true; return out; }
    const still = this.named && now - this.since >= STILL_MS;
    for (let i = this.started.length; i < steps.length; i += 1) {
      const s = steps[i];
      if (this.easy() && now - this.since >= STILL_EASY_MS) { this.started.push(s); out.push(s); break; }
      if (!EARLY_OPS.has(s.op) || PRIVATE(s)) break;
      const next = steps[i + 1];
      // «افتح يوتيوب وابحث…»: the search opens the site; «افتح الوورد وسوي ورقة»: the mind does both
      if (LATER(s) ? !next || next.op === 'search' : !(next || (rest && this.named) || (still && ON_A_PAUSE.has(s.op)))) break;
      this.started.push(s);
      out.push(s);
    }
    return out;
  }

  /** All he asked for so far is one easy thing, and he said Khalfoun's name or wrote it. */
  easy() { return Boolean(this.named && this.order && !this.order.rest && this.order.steps.length === 1 && !this.started.length && isEasy(this.order.steps[0])); }

  /** How long until the words count as said, or null when nothing waits on that. */
  waitMs(now) {
    if (this.off || !this.order) return null;
    if (this.easy()) return Math.max(0, STILL_EASY_MS - (now - this.since));
    const s = this.order.steps[this.started.length];
    if (!s || !this.named || !EARLY_OPS.has(s.op) || !ON_A_PAUSE.has(s.op) || LATER(s) || PRIVATE(s)) return null;
    return Math.max(0, STILL_MS - (now - this.since));
  }

  /**
   * The whole sentence is known.
   * @param {object[]|null} steps its steps
   * @returns {{skip: number, extra: object[]}} skip: how many of them are already started; extra: what was
   *   started and is not in the sentence after all
   */
  settle(steps) {
    let skip = 0;
    // «كبر الصفحة… مرتين»: once is done already
    const [a, b] = [this.started[0], steps?.[0]];
    if (this.started.length === 1 && b && a.op === 'key' && b.op === 'key' && a.key === b.key && (b.times || 1) > (a.times || 1)) { steps[0] = { ...b, times: (b.times || 1) - (a.times || 1) }; return { skip: 0, extra: [] }; }
    while (skip < this.started.length && steps?.[skip] && sameStep(this.started[skip], steps[skip])) skip += 1;
    return { skip, extra: this.started.slice(skip) };
  }
}
