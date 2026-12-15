// 3.38 «أذن الصف»: Khalfoun hears the room the way a person in it would — laughing, clapping,
// chatter, quiet — and reacts like a small teacher, not a machine:
//  - the class laughed at his joke → he laughs along, a beat later (0.3–0.6 s), not at once;
//  - he joked and nobody laughed → he jokes less for the rest of the lesson;
//  - they laughed right after a student got something wrong → he never laughs; he protects the
//    student with one kind sentence;
//  - clapping → a small bow; long chatter → a gentle «نرجع لنا؟», once in a while.
// The sounds come from a small audio-tagging model on the PC (CED, Apache-2.0, run by
// sherpa-onnx); this file only decides. Nothing heard is recorded or sent anywhere.

/** AudioSet class names (as the model's labels file has them) → the five things we care about. */
const GROUPS = {
  laugh: ['Laughter', 'Giggle', 'Belly laugh', 'Chuckle, chortle', 'Snicker', 'Baby laughter'],
  applause: ['Applause', 'Clapping', 'Cheering'],
  chatter: ['Chatter', 'Hubbub, speech noise, speech babble', 'Crowd', 'Conversation', 'Children shouting', 'Children playing'],
  speech: ['Speech', 'Male speech, man speaking', 'Female speech, woman speaking', 'Child speech, kid speaking'],
  silence: ['Silence'],
};
const INDEX = new Map(Object.entries(GROUPS).flatMap(([g, names]) => names.map((n) => [n.toLowerCase(), g])));

/** The model's top labels [{name, prob}] → {laugh, applause, chatter, speech, silence} (0–1, the strongest of each group). */
export function mapTags(events) {
  const out = { laugh: 0, applause: 0, chatter: 0, speech: 0, silence: 0 };
  for (const e of Array.isArray(events) ? events : []) {
    const g = INDEX.get(String(e?.name || '').toLowerCase());
    const p = Number(e?.prob);
    if (g && Number.isFinite(p)) out[g] = Math.max(out[g], Math.min(1, Math.max(0, p)));
  }
  return out;
}

const HEARD = { laugh: 0.35, applause: 0.4, chatter: 0.45 };
const JOKE_WINDOW_MS = 4000; // a laugh this soon after his joke is about the joke
const WRONG_WINDOW_MS = 6000; // a laugh this soon after a wrong answer may be at the student
const CHATTER_MS = 12000; // chatter this long before he says anything
const SETTLE_GAP_MS = 120000; // at most one «نرجع لنا؟» in two minutes

export const PROTECT_LINES = [
  'الغلط جزء من التعلم، وكلنا نغلط. شكراً إنك جربت.',
  'حلو إنك حاولت، الغلط يعلمنا وين نركز.',
  'اللي يجرب يتعلم أسرع. يلا نشوفها مع بعض.',
];
export const SETTLE_LINES = ['يلا نرجع لنا؟', 'شباب، خلونا نكمل.', 'نركز شوي ونخلصها.'];

export class RoomEar {
  /** @param {{random?: () => number}} [o] */
  constructor(o = {}) {
    this.random = o.random || Math.random;
    this.jokeAt = 0;
    this.jokeAnswered = true;
    this.wrongAt = 0;
    this.serious = false;
    this.missedJokes = 0;
    this.lessHumor = false;
    this.chatterSince = 0;
    this.settledAt = -Infinity;
    this.lastLaughAt = -Infinity;
    this.protectI = 0;
  }

  /** A new lesson: what the room taught him about jokes starts again. */
  lesson() { this.missedJokes = 0; this.lessHumor = false; this.jokeAt = 0; this.jokeAnswered = true; this.chatterSince = 0; }

  /** He just told a joke (a playful line). */
  joke(at) { this.jokeAt = at; this.jokeAnswered = false; }
  /** A student's answer was just marked wrong. */
  wrong(at) { this.wrongAt = at; }
  setSerious(v) { this.serious = !!v; }

  /**
   * One second of the room, as mapTags gave it. Returns what to do, or null.
   * @returns {null | {do: 'laugh', delayMs: number} | {do: 'protect', say: string} | {do: 'bow'} | {do: 'settle', say: string}}
   */
  hear(s, at) {
    const laugh = (s?.laugh || 0) >= HEARD.laugh;
    const clap = (s?.applause || 0) >= HEARD.applause;
    const chatter = (s?.chatter || 0) >= HEARD.chatter && !laugh && !clap;
    this.chatterSince = chatter ? this.chatterSince || at : 0;
    if (laugh) {
      // laughing after a wrong answer: never join, protect the student (once per wrong answer)
      if (this.wrongAt && at - this.wrongAt <= WRONG_WINDOW_MS) {
        this.wrongAt = 0;
        const say = PROTECT_LINES[this.protectI++ % PROTECT_LINES.length];
        return { do: 'protect', say };
      }
      if (!this.jokeAnswered && at - this.jokeAt <= JOKE_WINDOW_MS) {
        this.jokeAnswered = true;
        this.missedJokes = 0;
        if (this.serious || at - this.lastLaughAt < 3000) return null;
        this.lastLaughAt = at;
        return { do: 'laugh', delayMs: 300 + Math.round(this.random() * 300) };
      }
      return null;
    }
    if (clap) return this.serious ? null : { do: 'bow' };
    if (this.chatterSince && at - this.chatterSince >= CHATTER_MS && at - this.settledAt >= SETTLE_GAP_MS) {
      this.settledAt = at;
      this.chatterSince = 0;
      return { do: 'settle', say: SETTLE_LINES[Math.floor(this.random() * SETTLE_LINES.length)] };
    }
    return null;
  }

  /**
   * Called every second: a joke nobody laughed at is noticed once its window closes.
   * After two in a row he jokes less for the rest of the lesson.
   * @returns {null | {do: 'less_humor'}}
   */
  tick(at) {
    if (this.jokeAnswered || at - this.jokeAt <= JOKE_WINDOW_MS) return null;
    this.jokeAnswered = true;
    this.missedJokes += 1;
    if (this.missedJokes >= 2 && !this.lessHumor) { this.lessHumor = true; return { do: 'less_humor' }; }
    return null;
  }
}
