// 3.23 «اللقطة»: plays «عرض خلفون» (core/showcase.js). A curtain with a 3-2-1 count opens while
// every line of the show is fetched, then the parts play one after another on the live card:
// he greets the class, the balance, the khubz fractions, a stage lesson, and he asks what to
// explain today. The teacher stops it any time («سكر العرض», or closing the card).
// All the outside world comes in through `d`, so the order and the stopping can be checked in tests.

import { SHOWCASE, showcaseLines } from '../core/showcase.js';

const COUNT_MS = 750;
const AFTER_PART_MS = 550;
const SCENE_LIMIT_MS = 150000; // a scene that never reports its end does not hold the show forever
const SAY_LIMIT_MS = 20000;
const AR = '٠١٢٣٤٥٦٧٨٩';

export class ShowcasePlayer {
  /**
   * @param {{liveExplain: object, say: (text: string, mood?: string) => boolean, play?: (anim: string) => void,
   *   speaking?: () => boolean, prefetch?: (lines: string[]) => void, note?: (t: string) => void,
   *   digits?: () => string, calm?: () => boolean, parent?: HTMLElement,
   *   sleep?: (ms: number) => Promise<void>, now?: () => number, curtain?: (n: number|null) => void,
   *   parts?: readonly object[]}} d
   */
  constructor(d) {
    this.d = d;
    this.run = 0;
    this.el = null;
  }

  get running() { return this.run > 0 && this.current === this.run; }

  sleep(ms) { return this.d.sleep ? this.d.sleep(ms) : new Promise((r) => setTimeout(r, ms)); }
  now() { return this.d.now ? this.d.now() : performance.now(); }

  /** Starts the show (a second ask while it plays is ignored). */
  async start() {
    if (this.running) return { ok: false, error: 'already' };
    this.run += 1; this.current = this.run;
    const id = this.run;
    const parts = this.d.parts || SHOWCASE;
    const o = { digits: this.d.digits?.(), calm: this.d.calm?.() };
    try { this.d.prefetch?.(showcaseLines(parts, o)); } catch (err) { this.d.note?.(`showcase prefetch: ${err?.message || err}`); }
    this.d.note?.('showcase: start');
    for (const n of [3, 2, 1]) {
      if (!this.alive(id)) return this.ended(id, 'stopped');
      this.curtain(n);
      await this.sleep(COUNT_MS);
    }
    this.curtain(null);
    for (const part of parts) {
      if (!this.alive(id)) return this.ended(id, 'stopped');
      if (part.type === 'say') {
        if (part.anim) this.d.play?.(part.anim);
        await this.say(id, part.text, part.mood || 'happy');
      } else if (part.type === 'scene') {
        if (part.intro) { this.d.play?.('present'); await this.say(id, part.intro, 'happy'); }
        if (!this.alive(id)) return this.ended(id, 'stopped');
        const ok = await this.scene(id, part);
        if (ok === 'closed') return this.ended(id, 'closed');
      }
      await this.sleep(AFTER_PART_MS);
    }
    return this.ended(id, 'done');
  }

  /** Stops the show (the card is closed too). */
  stop() {
    if (!this.running) return false;
    this.current = 0;
    this.curtain(null);
    if (this.d.liveExplain?.open) this.d.liveExplain.close();
    this.d.note?.('showcase: stopped');
    return true;
  }

  alive(id) { return this.current === id; }

  ended(id, why) {
    if (this.current === id) this.current = 0;
    this.curtain(null);
    this.d.note?.(`showcase: ${why}`);
    return { ok: why === 'done', why };
  }

  /** Says a line and waits until it has been said (or its reading time, without a voice). */
  async say(id, text, mood) {
    const spoke = this.d.say(text, mood);
    const t0 = this.now();
    const read = 900 + Array.from(text).length * 55;
    if (!spoke) { await this.sleep(read); return; }
    // his voice may take a moment to begin: wait for it to start, then for it to end
    let began = false;
    while (this.alive(id) && this.now() - t0 < SAY_LIMIT_MS) {
      const talking = Boolean(this.d.speaking?.());
      if (talking) began = true;
      if (began && !talking) break;
      if (!began && this.now() - t0 > Math.max(2500, read)) break; // it never started: go on
      await this.sleep(120);
    }
  }

  /** Plays one scene on the live card and waits for its end. 'closed' when the teacher closed it. */
  async scene(id, part) {
    const live = this.d.liveExplain;
    const p = part.kind === 'stage' ? { kind: 'stage', lesson: part.lesson } : part.kind === 'balance' ? { kind: 'balance', equation: part.equation } : { kind: part.kind, data: part.data };
    const r = live.explain({ ...p, ask: false, speed: 1.1, autoplay: true });
    if (!r?.ok) { this.d.note?.(`showcase: scene ${part.kind} skipped (${r?.error || 'no scene'})`); return 'skipped'; }
    let done = false;
    live.onDone = () => { done = true; };
    const t0 = this.now();
    while (!done) {
      if (!this.alive(id)) return 'closed';
      if (!live.open) return 'closed';
      if (this.now() - t0 > SCENE_LIMIT_MS) break;
      await this.sleep(200);
    }
    return 'done';
  }

  /** The curtain: a big number over the screen, or nothing. */
  curtain(n) {
    if (this.d.curtain) { this.d.curtain(n); return; }
    if (typeof document === 'undefined') return;
    if (n == null) { this.el?.remove(); this.el = null; return; }
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'showcase-curtain fx-ui';
      this.el.setAttribute('aria-live', 'polite');
      const title = document.createElement('b'); title.className = 'showcase-title'; title.textContent = 'عرض خلفون';
      const num = document.createElement('span'); num.className = 'showcase-count';
      this.el.append(title, num);
      (this.d.parent || document.body).append(this.el);
    }
    const num = this.el.querySelector('.showcase-count');
    num.textContent = String(n).replace(/\d/g, (x) => AR[x]);
    num.classList.remove('tick'); void num.offsetWidth; num.classList.add('tick');
  }
}
