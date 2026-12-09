// Body language while he speaks: small hand beats on the stressed syllables of his real voice,
// a nod now and then, a gentle sway, and a sentence-level cue (palms up for a question, a bigger
// beat for an exclamation, open hands when he explains a list). Works on any pose of
// renderer/animations.js, so the 2D and the 3D body both get it. Pure and deterministic with a
// given random(), so it is unit-tested in Node.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const bell = (u) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2); // 0 → 1 → 0

/** Sentence cues: what kind of line he is about to say. */
export function cueOf(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (/[؟?]\s*$/.test(t) || /^(ليش|كيف|متى|وين|وش|شو|ايش|إيش|هل|ممكن|تبا|تبغى)(\s|$)/.test(t)) return 'question';
  if (/(اولا|أولاً|أولا|ثانيا|ثانياً|الخطوة|الخطوه|١\.|1\.|\n\s*[-•])/.test(t)) return 'explain';
  if (/!\s*$|ممتاز|احسنت|أحسنت|برافو|رائع|يا سلام/.test(t)) return 'excited';
  return null;
}

const CUE_POSES = {
  // both palms open and up, head tilted: «what do you think?»
  question: { dur: 1.1, pose: (e) => ({ armL: 42 * e, armR: 38 * e, headRot: 7 * e, bodyRot: -2 * e }) },
  // both hands open in front, a little apart: «look, it goes like this»
  explain: { dur: 1.4, pose: (e, t) => ({ armL: (30 + Math.sin(t * 7) * 8) * e, armR: (26 + Math.sin(t * 7 + 1.5) * 8) * e, headRot: -4 * e }) },
  // a quick lift of the free hand
  excited: { dur: 0.8, pose: (e) => ({ armL: 70 * e, headRot: -5 * e, bodyY: -1.5 * e }) },
};

/**
 * Creates the gesture layer. random: () => [0, 1) (Math.random in the app, seeded in tests).
 * Call apply(pose, dt, level, {free}) every frame: level is his voice loudness 0..1, free is
 * false while another animation or a walk owns the body (only the head and sway are added then).
 */
export function createTalkGestures({ random = Math.random } = {}) {
  let t = 0;
  let prev = 0;
  let quietFor = 1;
  let sinceBeat = 9;
  let beat = null; // {t0, dur, side, amp, nod}
  let cue = null; // {name, t0}
  let speakingFor = 0;

  function trigger(level) {
    // the free hand (his right on screen = armL) beats most; the cane hand sometimes joins
    const side = random() < 0.72 ? 'armL' : 'armR';
    beat = { t0: t, dur: 0.32 + random() * 0.18, side, amp: 14 + level * 26 + random() * 8, nod: random() < 0.45 };
    sinceBeat = 0;
  }

  return {
    /** A sentence is starting: pick its body-language cue from the words. */
    cue(text) { const name = cueOf(text); cue = name ? { name, t0: t } : null; return name; },
    get speaking() { return speakingFor > 0.15; },
    apply(pose, dt, level, { free = true } = {}) {
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      t += step;
      sinceBeat += step;
      const L = clamp(Number(level) || 0, 0, 1);
      if (L > 0.05) { speakingFor += step; quietFor = 0; } else { quietFor += step; if (quietFor > 0.6) speakingFor = 0; }
      // a syllable onset: the voice jumps up after a dip (no faster than ~3 beats a second)
      const onset = L > 0.28 && L - prev > 0.12 && sinceBeat > 0.33;
      prev = L;
      if (onset && free && speakingFor > 0.1) trigger(L);

      const base = pose || {};
      if (speakingFor <= 0 && !beat && !cue) return base;
      const out = { ...base };
      const add = (k, v) => { if (v) out[k] = (Number.isFinite(out[k]) ? out[k] : 0) + v; };

      // a slow sway and breathing while he talks
      const talkWeight = clamp(speakingFor / 0.4, 0, 1) * (quietFor > 0 ? clamp(1 - quietFor / 0.6, 0, 1) : 1);
      add('bodyRot', Math.sin(t * 1.7) * 1.6 * talkWeight);
      add('headRot', Math.sin(t * 2.3 + 0.7) * 2.2 * talkWeight);

      if (beat) {
        const u = (t - beat.t0) / beat.dur;
        if (u >= 1) beat = null;
        else if (free) {
          const e = bell(u);
          add(beat.side, beat.amp * e);
          if (beat.side === 'armR') add('cane', -beat.amp * 0.5 * e);
          if (beat.nod) add('headY', 2.4 * e);
        }
      }
      if (cue) {
        const c = CUE_POSES[cue.name];
        const u = (t - cue.t0) / c.dur;
        if (u >= 1 || !c) cue = null;
        else if (free) {
          const p = c.pose(bell(Math.min(1, u * 1.15)), t);
          for (const [k, v] of Object.entries(p)) add(k, v);
          if (p.armR) add('cane', -p.armR * 0.4);
        }
      }
      return out;
    },
  };
}
