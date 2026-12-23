// Khalfoun 5.16: one sentence through a page's speech recognition. Pure (the recogniser, the sound
// and the clock are given), so it is tested in Node.
//
//   start → the recogniser says it is listening → the sound is let go → live words → end():
//   what is left of the sound is played, the recogniser is stopped, its last words are the answer.
// Chrome ends a recognition by itself now and then (a long pause, its own limit): it is started
// again and what was heard before stays.

const OPEN_MS = 700; // the sound does not wait longer than this for «I'm listening»
const LAST_MS = 1800; // …and the last words not longer than this after the end of the sound
const STUCK_MS = 35000; // the sound itself never ended (a whole recording is at most 25 s long)
const TAIL_MS = 60;

export class Hearing {
  /**
   * @param {{make: () => object, track: object, lang: string, go: () => void, wait?: () => void, drain: () => void,
   *   tell: (o: object) => void, done?: () => void, later?: typeof setTimeout, never?: typeof clearTimeout}} o
   */
  constructor(o) {
    this.o = o;
    this.later = o.later || ((f, ms) => setTimeout(f, ms));
    this.never = o.never || ((t) => clearTimeout(t));
    this.before = ''; // heard by a recognition that ended while he still talks
    this.fixed = ''; // this recognition's settled words
    this.live = ''; // its words that may still change
    this.closing = false; this.over = false; this.error = ''; this.again = 0;
  }

  get text() { return [this.before, this.fixed, this.live].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(); }

  start() {
    const rec = this.o.make();
    this.rec = rec;
    rec.lang = this.o.lang; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
    let open = false;
    const go = () => { if (open || this.over || this.rec !== rec) return; open = true; this.o.go(); if (this.closing) this.o.drain(); };
    rec.onaudiostart = go;
    this.later(go, OPEN_MS);
    rec.onresult = (e) => {
      if (this.over || this.rec !== rec) return;
      const fixed = []; const live = [];
      for (let i = 0; i < e.results.length; i += 1) (e.results[i].isFinal ? fixed : live).push(String(e.results[i][0]?.transcript || '').trim());
      this.fixed = fixed.join(' '); this.live = live.join(' ');
      this.o.tell({ t: 'words', text: this.text });
    };
    rec.onerror = (e) => { if (!['no-speech', 'aborted'].includes(e.error)) this.error = String(e.error || 'error'); };
    rec.onend = () => {
      if (this.over || this.rec !== rec) return;
      if (this.closing || this.error || this.again >= 6) { this.finish(); return; }
      this.again += 1; this.before = this.text; this.fixed = ''; this.live = '';
      this.o.wait?.();
      this.start();
    };
    try { rec.start(this.o.track); } catch (e) { this.error = `start: ${String(e?.message || e).slice(0, 80)}`; this.finish(); }
  }

  /** He stopped talking: play what is left, then ask for the last words. */
  end() {
    if (this.over || this.closing) return;
    this.closing = true;
    this.last = this.later(() => this.finish(), STUCK_MS);
    this.o.drain();
  }

  /** Everything he said has been played to the recogniser. */
  drained() {
    if (!this.closing || this.over) return;
    this.never(this.last);
    this.last = this.later(() => this.finish(), LAST_MS);
    this.later(() => { try { this.rec.stop(); } catch { this.finish(); } }, TAIL_MS);
  }

  finish() {
    if (this.over) return;
    this.over = true;
    this.never(this.last);
    try { this.rec?.abort(); } catch { /* ended */ }
    this.o.tell({ t: 'last', text: this.text, error: this.error });
    this.o.done?.();
  }

  cancel() {
    if (this.over) return;
    this.over = true;
    this.never(this.last);
    try { this.rec?.abort(); } catch { /* ended */ }
    this.o.done?.();
  }
}
