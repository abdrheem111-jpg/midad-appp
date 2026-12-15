// Khalfoun 3.35: a hint ladder. When a student is stuck, Khalfoun does not give the answer at once:
// it climbs four rungs, from a question that points the way to a worked step (the idea of
// scaffolding moves from the MathDial study: focus, probe, tell). Pure.

export const RUNGS = [
  { id: 'focus', ar: 'سؤال يوجّه', how: 'Ask ONE short question that points at the first thing to look at (e.g. «وش المجهول هني؟»). Give nothing away.' },
  { id: 'nudge', ar: 'تلميح عام', how: 'Name the idea or rule to use, without using it on this question (e.g. «تذكّر: اللي نسويه في جهة نسويه في الثانية»).' },
  { id: 'point', ar: 'تلميح محدد', how: 'Show the first step of THIS question only, and ask the student to do the next one.' },
  { id: 'show', ar: 'الحل خطوة', how: 'Show the full worked solution step by step, then give a very similar question to try alone.' },
];

/** Tracks how far up the ladder each question has gone. */
export class HintLadder {
  constructor() { this.at = new Map(); }

  _k(q) { return String(q || '').replace(/\s+/g, ' ').trim().slice(0, 120) || '_'; }

  /** The next hint rung for this question (stays on the last rung once reached). */
  next(question) {
    const k = this._k(question);
    const i = Math.min(RUNGS.length - 1, (this.at.get(k) ?? -1) + 1);
    this.at.set(k, i);
    return { rung: RUNGS[i], step: i + 1, of: RUNGS.length, last: i === RUNGS.length - 1 };
  }

  /** The student got it: start over next time. */
  solved(question) { this.at.delete(this._k(question)); }

  /** Back down one rung (the hint was too much). */
  back(question) {
    const k = this._k(question);
    const i = Math.max(-1, (this.at.get(k) ?? 0) - 2);
    this.at.set(k, i);
    return this.next(question);
  }
}
