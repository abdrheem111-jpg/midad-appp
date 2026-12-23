// Khalfoun 5.16: the sentence being said, sent to his ear while it is said. Each sentence keeps its
// own sound and its own words, and they go out one after the other: before this, a sentence that
// waited its turn could take the words of the one said after it.
//
//   begin(sound from just before) → frame(…) while he talks → take() the moment he stops

const KEEP_FRAMES = 400; // ~34 s: the sound kept while the ear opens

export class LiveEar {
  /** @param {{stt: {streamStart: Function, streamPush: Function, streamEnd: Function, streamCancel: Function}}} o */
  constructor(o) {
    this.stt = o.stt;
    this.now = null;
    this.turn = Promise.resolve(); // the one before has sent all it had
  }

  /**
   * He starts talking.
   * @param {Float32Array} pre the sound from just before
   * @param {{wait?: boolean, toHim?: boolean} & Record<string, any>} [about] wait: keep the sound here until open();
   *   toHim: said in a session or after the button (else what the class said is not written in the log);
   *   the rest stays with the sentence (what the page wants to know about it when its words come)
   */
  begin(pre, about = {}) {
    this.drop();
    const { wait = false, ...rest } = about;
    const st = { ...rest, buf: pre?.length ? [pre] : [], live: false, waits: true, over: false, dropped: false, opening: null, sent: null };
    this.now = st;
    if (!wait) this.open();
    return st;
  }

  /** The sound may go out now, from the start of the sentence. */
  open() {
    const st = this.now;
    if (!st || !st.waits) return;
    st.waits = false;
    const before = this.turn;
    this.turn = new Promise((r) => { st.sent = r; });
    st.opening = before.then(() => (st.over ? null : this.stt.streamStart(Boolean(st.toHim || st.press || st.named)))).then((r) => {
      if (st.over) { if (r?.ok) this.stt.streamCancel(); st.sent(); return false; }
      if (!r?.ok) { st.buf = null; st.sent(); return false; }
      for (const f of st.buf) this.stt.streamPush(f);
      st.buf = null; st.live = true;
      return true;
    }).catch(() => { st.buf = null; st.sent(); return false; });
  }

  /** @param {Float32Array} f */
  frame(f) {
    const st = this.now;
    if (!st) return;
    if (st.live) this.stt.streamPush(f);
    else if (st.buf && st.buf.length < KEEP_FRAMES) st.buf.push(f);
  }

  /**
   * He stopped: the sentence is taken off, and its last words are asked for at once.
   * @returns {null | {st: object, words: Promise<null | {ok: boolean, text?: string}>}} words null: it was never opened
   */
  take() {
    const st = this.now;
    this.now = null;
    if (!st) return null;
    if (!st.opening || st.over) return { st, words: Promise.resolve(null) };
    const words = st.opening.then((ok) => {
      if (!ok) return null;
      const last = this.stt.streamEnd();
      st.live = false;
      st.sent();
      return last;
    }).catch(() => null);
    return { st, words };
  }

  /** Not for him (or nothing was said): no more sound goes out. The sentence itself is still known. */
  quiet() {
    const st = this.now;
    if (!st || st.over) return;
    st.over = true; st.dropped = true; st.buf = null;
    // (5.18: still opening: open() ends it when the answer comes, and only then may the next one start.
    // Else its cancel would arrive after the next sentence had begun, and end that one)
    if (st.live) { st.live = false; this.stt.streamCancel(); st.sent?.(); }
  }

  /** Forget the sentence. */
  drop() { this.quiet(); this.now = null; }
}
