// Khalfoon 5.17 «صوت أونلاين»: the page's end of the online voice. main/voice/edge-voice.js holds the
// Edge that speaks; here each piece gets a number and its own answers (it began, a word, it ended).

export class EdgeSynth {
  /** @param {{say: (id: number, text: string, opts: object) => void, hush: () => void, options?: () => object, onReady?: (on: boolean) => void}} d */
  constructor(d) {
    this.d = d;
    this.ready = false;
    this.ids = 0;
    this.now = null; // {id, on}
  }

  get speaking() { return Boolean(this.now); }

  /** @param {{start?: () => void, word?: (i: number, n: number) => void, end?: () => void, error?: (why: string) => void}} on */
  speak(text, on) {
    this.ids += 1;
    this.now = { id: this.ids, on };
    this.d.say(this.ids, text, this.d.options?.() || {});
  }

  cancel() { if (!this.now) return; this.now = null; this.d.hush(); }

  /** What main tells: see createEdgeVoice's onEvent. */
  event(e) {
    if (e?.t === 'ready') { const was = this.ready; this.ready = Boolean(e.ok); if (was !== this.ready) this.d.onReady?.(this.ready); return; }
    const c = this.now;
    if (!c || e?.id !== c.id) return;
    if (e.t === 'start') c.on.start?.();
    else if (e.t === 'word') c.on.word?.(e.i, e.n);
    else if (e.t === 'end') { this.now = null; c.on.end?.(); } else if (e.t === 'error') { this.now = null; c.on.error?.(e.why); }
  }
}
