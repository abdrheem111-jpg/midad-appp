// Khalfoun 3.35 «يشرح بعشر طرق»: when the class didn't get it, explain it another way, chosen first.
// Ten ways, each on one rung of the concrete → pictorial → abstract ladder (محسوس ← رسم ← رمز).
// When the class didn't get it twice, Khalfoun steps down a rung (back to something they can hold or see).
// Pure: the tool hands Claude the chosen way and how to do it; Claude then writes the explanation.

export const RUNGS = ['concrete', 'pictorial', 'abstract'];
export const RUNG_AR = { concrete: 'محسوس', pictorial: 'رسم', abstract: 'رمز' };

export const WAYS = [
  { id: 'hands', ar: 'بالأشياء', rung: 'concrete', how: 'Use real things the class can picture holding (dates, bread, coins, marbles). Count them, split them, move them. One short sentence per move.', scene: ['fraction', 'array', 'tiles', 'balance'] },
  { id: 'story', ar: 'بقصة', rung: 'concrete', how: 'Tell a 3-sentence story from an Omani day (the souq, a trip to Nizwa, sharing a halwa plate) where the maths happens, then name the maths in it.', scene: ['story'] },
  { id: 'act', ar: 'بالتمثيل', rung: 'concrete', how: 'Have two or three students act it out at the front (standing in rows, stepping on a number line drawn on the floor). Say exactly what each one does.', scene: [] },
  { id: 'picture', ar: 'بالرسم', rung: 'pictorial', how: 'Draw it: a bar model, a number line, an area box or a tree. Build the drawing one part at a time and point at each part as you name it.', scene: ['numberline', 'area', 'percent', 'chart'] },
  { id: 'table', ar: 'بجدول ونمط', rung: 'pictorial', how: 'Make a small table of 3 to 5 rows and let the class see the pattern grow, then ask what the next row is.', scene: ['pattern'] },
  { id: 'compare', ar: 'بالمقارنة', rung: 'pictorial', how: 'Put two worked examples side by side (two methods, or a right one and a near-miss) and ask what is the same and what is different.', scene: [] },
  { id: 'steps', ar: 'خطوة خطوة', rung: 'abstract', how: 'Solve it in small numbered steps, one move per step, saying why each step is allowed. Stop after each step and ask the class for the next one.', scene: ['balance'] },
  { id: 'reverse', ar: 'بالعكس', rung: 'abstract', how: 'Start from the answer and go backwards to the question (check by undoing), so the class sees why the answer must be right.', scene: [] },
  { id: 'example', ar: 'بمثال مضاد', rung: 'abstract', how: 'Show the tempting wrong rule with numbers that break it (a counter-example), then the right rule with the same numbers.', scene: [] },
  { id: 'question', ar: 'بالأسئلة', rung: 'abstract', how: 'Do not explain: ask 3 to 4 short guiding questions, each one a small step, and let the class build the idea from their answers.', scene: [] },
];

const BY_ID = new Map(WAYS.map((w) => [w.id, w]));
export const wayById = (id) => BY_ID.get(id) || null;

/**
 * Remembers which ways were tried for one idea and how they went, and picks the next one.
 * Rules: never the same way twice in a row; after two misses step down a rung; after a success
 * on a lower rung, the next try may climb back up one rung (concreteness fading).
 */
export class WaysTracker {
  constructor() { this.topics = new Map(); }

  _t(topic) {
    const k = String(topic || '').trim().toLowerCase().slice(0, 80) || '_';
    if (!this.topics.has(k)) this.topics.set(k, { tried: [], misses: 0, rung: null });
    return this.topics.get(k);
  }

  /** Record how a way went: ok true (they got it) or false (they didn't). */
  record(topic, wayId, ok) {
    const t = this._t(topic);
    const w = wayById(wayId);
    if (!w) return;
    t.tried.push({ id: w.id, ok: !!ok });
    t.rung = w.rung;
    t.misses = ok ? 0 : t.misses + 1;
  }

  /**
   * The next way for this idea.
   * @param {string} topic
   * @param {{prefer?: string, rung?: string}} [o] prefer a way id the teacher asked for («بقصة»)
   * @returns {{way: object, why: string, rung: string}}
   */
  next(topic, o = {}) {
    const t = this._t(topic);
    if (o.prefer && wayById(o.prefer)) return { way: wayById(o.prefer), rung: wayById(o.prefer).rung, why: 'المعلم طلبها' };
    const last = t.tried.at(-1);
    let rung = RUNGS.includes(o.rung) ? o.rung : t.rung || 'abstract';
    let why = 'طريقة ما جربناها';
    if (last && !last.ok && t.misses >= 2) {
      const i = RUNGS.indexOf(rung);
      if (i > 0) { rung = RUNGS[i - 1]; why = `ما فهموا مرتين، نرجع خطوة للـ${RUNG_AR[rung]}`; }
    } else if (last && last.ok) {
      const i = RUNGS.indexOf(rung);
      if (i < RUNGS.length - 1) { rung = RUNGS[i + 1]; why = `فهموها بالـ${RUNG_AR[RUNGS[i]]}، نطلع خطوة للـ${RUNG_AR[rung]}`; }
    }
    const used = new Set(t.tried.map((x) => x.id));
    const onRung = WAYS.filter((w) => w.rung === rung);
    const way = onRung.find((w) => !used.has(w.id) && w.id !== last?.id)
      || WAYS.find((w) => !used.has(w.id) && w.id !== last?.id)
      || onRung.find((w) => w.id !== last?.id)
      || WAYS.find((w) => w.id !== last?.id);
    return { way, rung: way.rung, why };
  }

  /** The ways tried so far for an idea, in Arabic. */
  history(topic) {
    return this._t(topic).tried.map((x) => `${wayById(x.id).ar}${x.ok ? ' ✓' : ' ✗'}`);
  }
}

/** Which way the teacher named in his words («اشرحها بقصة», «بالرسم», «خطوة خطوة»), or null. */
export function wayFromWords(text) {
  const s = String(text || '');
  const table = [
    ['story', /بقص[ةه]|حكاي[ةه]/], ['hands', /بالأشياء|بالاشياء|بالتمر|بالخبز|بالحب|بالأغراض/], ['act', /بالتمثيل|مثّلها|مثلها/],
    ['picture', /بالرسم|ارسمها|برسم/], ['table', /بجدول|بالجدول|بالنمط/], ['compare', /بالمقارن[ةه]|قارن/],
    ['steps', /خطو[ةه] (ب)?خطو[ةه]|بالخطوات/], ['reverse', /بالعكس|من الجواب/], ['example', /مثال مضاد|مثال يكسر/], ['question', /بالأسئل[ةه]|بالاسئل[ةه]|اسألهم/],
  ];
  for (const [id, re] of table) if (re.test(s)) return id;
  return null;
}

/** Did the teacher ask for another way? («اشرحها بطريقة ثانية», «ما فهموا», «بأسلوب ثاني») */
export function wantsAnotherWay(text) {
  return /(بطريق[ةه]|بأسلوب|باسلوب)\s*(ثاني[ةه]?|غير|ثانيه|أسهل|اسهل)|ما فهموا|ما فهمو|ما فهموها|اشرحها (مر[ةه] )?ثاني[ةه]/.test(String(text || ''));
}
