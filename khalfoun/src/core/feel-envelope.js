// 5.7 «حي أكثر»: how a feeling comes onto his face and leaves it. Idea from Visi (github
// joshkim456/visi, MIT): a feeling eases in (no snap), a reaction peaks a little and settles, and
// after a while it «holds» back to his resting mood instead of staying stuck on his face.
//   • a new feeling crossfades from the old one over FADE seconds;
//   • it overshoots to PEAK × its weight, then settles to 1 × over SETTLE seconds (a real face
//     shows a reaction most at its start);
//   • a reaction (happy, amazed, proud…) goes back to calm after HOLD seconds in which he is
//     neither talking nor listening. States (focused, sleepy, sad, bored…) stay until changed.
// Pure: time is passed in, unit-tested in Node.

export const REACTIONS = Object.freeze(['happy', 'excited', 'amazed', 'proud', 'confused', 'shy', 'grateful', 'scared', 'jealous', 'sulky', 'surprised', 'laughing']);
const FADE = 0.45;
const PEAK = 1.22;
const SETTLE = 0.7;
const HOLD = 7;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (u) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };

/**
 * @param {{rest?: string, fade?: number, hold?: number}} [o]
 * set(snap) when his feeling changes; tick(dt, {talking, listening}) every frame (returns the
 * resting snapshot when a reaction has just gone back to rest, else null); mix() → {cur, prev, f, gain}.
 */
export function createFeel({ rest = 'calm', fade = FADE, hold = HOLD } = {}) {
  let cur = { emotion: rest, intensity: 1 };
  let prev = null;
  let since = 10; // seconds since cur was set
  let quiet = 0; // seconds of neither talking nor listening since cur was set

  function set(snap) {
    if (!snap || typeof snap.emotion !== 'string') return;
    const next = { emotion: snap.emotion, intensity: Number(snap.intensity) || 1 };
    if (next.emotion === cur.emotion) { cur = next; quiet = 0; return; } // the same feeling again: no new fade
    prev = since < fade && prev ? (since / fade >= 0.5 ? cur : prev) : cur;
    cur = next;
    since = 0;
    quiet = 0;
  }

  return {
    set,
    tick(dt, { talking = false, listening = false } = {}) {
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.5) : 0;
      since += step;
      if (talking || listening) quiet = 0; else quiet += step;
      if (REACTIONS.includes(cur.emotion) && quiet > hold) {
        set({ emotion: rest, intensity: 1 });
        return { ...cur };
      }
      return null;
    },
    /** f: 0 = all prev, 1 = all cur; gain multiplies the feeling's expressions (overshoot, then 1). */
    mix() {
      const f = prev ? smooth(since / fade) : 1;
      const reaction = REACTIONS.includes(cur.emotion);
      let gain = 1;
      if (reaction && since < fade + SETTLE) {
        gain = since < fade ? 1 + (PEAK - 1) * smooth(since / fade) : PEAK - (PEAK - 1) * smooth((since - fade) / SETTLE);
      }
      return { cur, prev: f >= 1 ? null : prev, f, gain };
    },
    get current() { return cur; },
  };
}
