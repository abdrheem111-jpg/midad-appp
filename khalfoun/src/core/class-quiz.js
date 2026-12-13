// Khalfoun 3.28 «مسابقة خلفون»: the class game show that KNOWS the result. The old quiz board only
// showed questions; now the class plays: a timer, teams answer (a key, a word, or the teacher says it),
// or the teacher counts raised hands per choice («ب ١٢»), then a drumroll, the right answer, how many
// got it, the most common wrong answer and why, points with a streak bonus, a leaderboard and a podium.
// Pure: no DOM, no clock of its own (every call gets `now`), so it is tested move by move.

import { makeQuestion } from './quiz.js';

export const LETTERS = ['أ', 'ب', 'ج', 'د'];
export const TEAM_NAMES = ['الفريق الأحمر', 'الفريق الأزرق', 'الفريق الأخضر', 'الفريق الأصفر', 'الفريق البنفسجي', 'الفريق البرتقالي'];
export const TEAM_ICONS = ['🔴', '🔵', '🟢', '🟡', '🟣', '🟠'];
export const TEAM_COLORS = ['#e5484d', '#3e7bfa', '#2fa86b', '#f2b705', '#8e5cd9', '#f07c2a'];
export const LIMITS = { teams: 6, questions: 20, minSeconds: 5, maxSeconds: 120 };
const AR = '٠١٢٣٤٥٦٧٨٩';
export const ar = (n) => String(n).replace(/[0-9]/g, (d) => AR[d]);

const clampInt = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };

/** Kahoot-style points: 1000 for an instant answer, 500 at the bell; plus 100 per answer in a row (max 500). */
export function pointsFor({ right, at, seconds, streak = 0 }) {
  if (!right) return 0;
  const T = Math.max(1, seconds) * 1000;
  const t = Math.max(0, Math.min(T, at));
  return Math.round(1000 * (1 - t / (2 * T))) + Math.min(500, 100 * Math.max(0, streak));
}

/** Cleans the questions (the old quiz format, plus optional `why` per choice and `topic`). */
export function cleanQuestions(list) {
  return (Array.isArray(list) ? list : []).filter((q) => q && typeof q.q === 'string' && q.q.trim() && Array.isArray(q.choices) && q.choices.length >= 2
    && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < Math.min(4, q.choices.length))
    .slice(0, LIMITS.questions)
    .map((q) => {
      const choices = q.choices.slice(0, 4).map((c) => String(c).slice(0, 120));
      const why = Array.isArray(q.why) ? choices.map((_, k) => (typeof q.why[k] === 'string' ? q.why[k].slice(0, 160) : '')) : choices.map(() => '');
      return { q: String(q.q).slice(0, 300), choices, answer: q.answer, why, ...(typeof q.topic === 'string' ? { topic: q.topic.slice(0, 60) } : {}) };
    });
}

/**
 * A game show over a list of questions.
 * @param {{questions, teams?: number, seconds?: number, title?: string}} opts
 *   teams 2–6: teams answer and score; teams 0: «hands» — the teacher says how many chose each answer
 */
export function createGameShow(opts = {}) {
  const questions = cleanQuestions(opts.questions);
  if (!questions.length) return null;
  const teams = opts.teams ? clampInt(opts.teams, 2, LIMITS.teams, 2) : 0;
  const seconds = clampInt(opts.seconds, LIMITS.minSeconds, LIMITS.maxSeconds, 20);
  const g = {
    title: String(opts.title || 'مسابقة خلفون').slice(0, 60),
    questions, teams, seconds,
    mode: teams ? 'teams' : 'hands',
    i: 0,
    phase: 'ready', // ready → open → locked → revealed → … → done
    openedAt: 0, lockedAt: 0,
    answers: new Map(), // team (1-based) → {choice, at}
    counts: [0, 0, 0, 0], // hands mode: how many chose each choice
    scores: Array(teams).fill(0),
    streaks: Array(teams).fill(0),
    rightCount: Array(teams).fill(0),
    history: [],
    last: null,
  };

  const q = () => g.questions[g.i];
  const limit = () => g.openedAt + g.seconds * 1000;

  const api = {
    get state() { return g; },
    get question() { return q(); },
    get phase() { return g.phase; },
    get number() { return g.i + 1; },
    get total() { return g.questions.length; },
    get mode() { return g.mode; },
    get teams() { return g.teams; },
    get seconds() { return g.seconds; },
    get title() { return g.title; },

    /** Starts the timer for the current question. */
    open(now) {
      if (g.phase !== 'ready') return false;
      g.phase = 'open'; g.openedAt = now; g.answers = new Map(); g.counts = [0, 0, 0, 0];
      return true;
    },
    /** Seconds left (0 when time is up or the answers are locked). */
    left(now) { return g.phase === 'open' ? Math.max(0, Math.ceil((limit() - now) / 1000)) : 0; },
    /** True in the last five seconds (Khalfoun bites his nails, the ticks get faster). */
    lastFive(now) { const l = api.left(now); return g.phase === 'open' && l > 0 && l <= 5; },
    timeUp(now) { return g.phase === 'open' && now >= limit(); },

    /**
     * A team's answer. One per team per question; the first counts; late answers are ignored.
     * @returns {{ok: boolean, why?: string, all?: boolean}}
     */
    answer(team, choice, now) {
      const t = Math.round(Number(team)); const c = Math.round(Number(choice));
      if (g.mode !== 'teams') return { ok: false, why: 'hands' };
      if (g.phase !== 'open') return { ok: false, why: 'closed' };
      if (!(t >= 1 && t <= g.teams)) return { ok: false, why: 'team' };
      if (!(c >= 0 && c < q().choices.length)) return { ok: false, why: 'choice' };
      if (now > limit()) return { ok: false, why: 'late' };
      if (g.answers.has(t)) return { ok: false, why: 'already' };
      g.answers.set(t, { choice: c, at: now - g.openedAt });
      return { ok: true, all: g.answers.size === g.teams };
    },
    /** Hands mode: how many students chose a choice (the teacher counts, or says «ب ١٢»). */
    count(choice, n) {
      const c = Math.round(Number(choice)); const k = Math.round(Number(n));
      if (g.mode !== 'hands' || !['open', 'locked'].includes(g.phase)) return false;
      if (!(c >= 0 && c < q().choices.length) || !(k >= 0 && k <= 99)) return false;
      g.counts[c] = k;
      return true;
    },
    answered() { return g.mode === 'teams' ? g.answers.size : g.counts.reduce((a, b) => a + b, 0); },

    lock(now) {
      if (g.phase !== 'open') return false;
      g.phase = 'locked'; g.lockedAt = now;
      return true;
    },

    /** Shows the answer: who got it, the points, the most common wrong answer and its «why». */
    reveal(now = g.lockedAt) {
      if (g.phase === 'open') api.lock(now);
      if (g.phase !== 'locked') return g.last;
      const Q = q();
      const picks = [0, 0, 0, 0].slice(0, Q.choices.length);
      const gained = Array(g.teams).fill(0);
      if (g.mode === 'teams') {
        for (const [t, a] of g.answers) picks[a.choice] += 1;
        for (let t = 1; t <= g.teams; t++) {
          const a = g.answers.get(t);
          const right = Boolean(a && a.choice === Q.answer);
          gained[t - 1] = right ? pointsFor({ right, at: a.at, seconds: g.seconds, streak: g.streaks[t - 1] }) : 0;
          g.scores[t - 1] += gained[t - 1];
          g.streaks[t - 1] = right ? g.streaks[t - 1] + 1 : 0;
          if (right) g.rightCount[t - 1] += 1;
        }
      } else for (let c = 0; c < picks.length; c++) picks[c] = g.counts[c] || 0;
      const total = picks.reduce((a, b) => a + b, 0);
      const right = picks[Q.answer] || 0;
      let wrong = null;
      picks.forEach((n, c) => { if (c !== Q.answer && n > 0 && (wrong === null || n > picks[wrong])) wrong = c; });
      const out = {
        n: g.i + 1, answer: Q.answer, picks, total, right,
        percent: total ? Math.round((100 * right) / total) : null,
        topWrong: wrong === null ? null : { choice: wrong, n: picks[wrong], why: Q.why?.[wrong] || '' },
        gained, scores: [...g.scores],
        winners: g.mode === 'teams' ? [...g.answers].filter(([, a]) => a.choice === Q.answer).map(([t]) => t).sort((a, b) => a - b) : [],
        topic: Q.topic || null,
      };
      g.history.push(out); g.last = out;
      g.phase = 'revealed';
      return out;
    },

    /** The next question (or the end). */
    next() {
      if (g.phase !== 'revealed') return false;
      if (g.i >= g.questions.length - 1) { g.phase = 'done'; return 'done'; }
      g.i += 1; g.phase = 'ready'; g.answers = new Map(); g.counts = [0, 0, 0, 0];
      return true;
    },

    /** Teams by score, best first (ties keep the team order). */
    leaderboard() {
      return g.scores.map((s, k) => ({ team: k + 1, name: TEAM_NAMES[k], icon: TEAM_ICONS[k], score: s, right: g.rightCount[k], streak: g.streaks[k] }))
        .sort((a, b) => b.score - a.score || a.team - b.team);
    },

    /** What the class did, for Claude («quiz_results») and the lesson memory: no student names. */
    results() {
      const asked = g.history.length;
      const pct = g.history.filter((h) => h.percent !== null);
      return {
        title: g.title, mode: g.mode, asked, of: g.questions.length,
        average: pct.length ? Math.round(pct.reduce((s, h) => s + h.percent, 0) / pct.length) : null,
        hardest: [...pct].sort((a, b) => a.percent - b.percent).slice(0, 2).map((h) => ({ n: h.n, q: g.questions[h.n - 1].q, percent: h.percent, topWrong: h.topWrong ? LETTERS[h.topWrong.choice] : null })),
        leaderboard: g.mode === 'teams' ? api.leaderboard().map(({ team, name, score, right }) => ({ team, name, score, right })) : [],
        done: g.phase === 'done',
        // 3.30: what the class got wrong (for «مراجعة أول الحصة») and how each question went
        missed: pct.filter((h) => h.percent < 70).map((h) => ({ ...g.questions[h.n - 1], percent: h.percent })),
        perQuestion: g.history.map((h) => ({ q: g.questions[h.n - 1].q, percent: h.percent })),
      };
    },
  };
  return api;
}

// ------------------------------------------------------------------ an offline maths round

/**
 * A multiple-choice maths round without Claude (from the adaptive mental-maths questions):
 * the right answer and three close distractors (±1, ±10, a common slip), in random places.
 */
export function mathsRound({ level = 2, n = 5, rng = Math.random } = {}) {
  const L = clampInt(level, 1, 5, 2);
  const out = []; const seen = new Set();
  for (let guard = 0; out.length < clampInt(n, 1, 10, 5) && guard < 200; guard++) {
    const { text, answer } = makeQuestion(L, rng);
    if (seen.has(text)) continue;
    seen.add(text);
    const opts = new Set([answer]);
    for (const d of [1, -1, 10, -10, 2, 5, -2, 11]) { if (opts.size >= 4) break; const v = answer + d; if (v >= 0 && rng() < 0.75) opts.add(v); }
    for (let d = 3; opts.size < 4; d++) opts.add(answer + d);
    const choices = [...opts].sort(() => rng() - 0.5);
    out.push({ q: text, choices: choices.map((v) => ar(v)), answer: choices.indexOf(answer), why: choices.map((v) => (v === answer ? '' : Math.abs(v - answer) === 10 ? 'غلطة في المنازل (العشرات)' : Math.abs(v - answer) === 1 ? 'غلطة صغيرة في العد' : '')), topic: 'الحساب الذهني' });
  }
  return out;
}
