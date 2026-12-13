// 3.26 «حي»: while the teacher talks to him, a listener's body. When she starts, he leans in a
// little; in her short pauses mid-thought (a breath, not the end of what she says) he nods, at
// most every few seconds and a few times a turn, the way people do. Visual only: no «إيه» sound
// (a sound would talk over her). Pure: fed the voice-activity probability of each audio frame.

const SPEAKING = 0.55; // probability above which she is speaking
const QUIET = 0.3; // below which it is a pause

const LEVEL = {
  light: { gap: 7, perTurn: 1, lean: false },
  normal: { gap: 3.6, perTurn: 3, lean: true },
  lively: { gap: 2.6, perTurn: 4, lean: true },
};

/**
 * @param {{level?: string, random?: () => number}} [o]
 * frame(prob, t) → 'lean' | 'nod' | null (t in seconds); reset() when the turn ends.
 */
export function createBackchannel({ level = 'normal', random = Math.random } = {}) {
  let cfg = LEVEL[level] || LEVEL.normal;
  let talking = false;
  let talkSince = 0; // when this stretch of speech began
  let quietSince = -1;
  let lastNod = -Infinity;
  let nods = 0;
  let leaned = false;
  let nodded = false; // already nodded in this pause

  return {
    setLevel(l) { cfg = LEVEL[l] || LEVEL.normal; },
    reset() { talking = false; quietSince = -1; nods = 0; leaned = false; nodded = false; },
    frame(prob, t) {
      const p = Number(prob) || 0;
      if (p >= SPEAKING) {
        quietSince = -1;
        nodded = false;
        if (!talking) {
          talking = true;
          talkSince = t;
          if (!leaned && cfg.lean) { leaned = true; return 'lean'; }
        }
        return null;
      }
      if (!talking || p > QUIET) return null;
      if (quietSince < 0) quietSince = t;
      const pause = t - quietSince;
      if (pause > 1.2) { talking = false; return null; } // she finished (the turn logic takes it from here)
      const spoke = quietSince - talkSince;
      if (!nodded && pause >= 0.25 && pause <= 0.9 && spoke >= 1.2 && t - lastNod >= cfg.gap && nods < cfg.perTurn) {
        nodded = true;
        if (random() < 0.25) return null; // not every pause: a nod on cue every time looks mechanical
        lastNod = t;
        nods += 1;
        return 'nod';
      }
      return null;
    },
  };
}
