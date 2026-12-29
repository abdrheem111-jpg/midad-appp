// 5.13 «يتعلم من استعمالك» (main process). Between his sentence and Claude stand the things Khalfoon can
// do by himself now: a sum he knows, small talk, a question he learned the answer of, an explanation he
// already drew. Everything else goes to Claude with one line on what fits (the way, the scene, the move)
// and on how the teacher talks; what Claude answers joins what he knows. In a quiet minute the new answers
// are read again in one small request, their sums proved by the maths engine.
//
// The file: <userData>/khalfoon-learned.json (main/storage.js: atomic, with backups). No pupil's name, mark,
// voice or screen is in it, so it can be copied to his own OneDrive (./cloud-copy.js).

import { AnswerMemory, HERE, askedFor, saysWrong, saysKeep, parseTeach, parseReview, reviewPrompt } from '../../core/answer-memory.js';
import { isKnowledgeAsk, wishOf } from '../../core/question-key.js';
import { knownSum } from '../../core/known-sums.js';
import { mathCommand } from '../../core/spoken-math.js';
import { WayMemory, rightWay, wayLine } from '../../core/right-way.js';
import { HisWay } from '../../core/his-way.js';
import { SmallTalk, smallTalk } from '../../core/small-talk.js';
import { normalize } from '../../core/arabic.js';
import { gradeIn } from '../../core/curriculum-om.js';
import { wantsAnotherWay } from '../../core/explain-ways.js';

/** The second look: this long after the last word, with this many new answers (or one a day old). */
export const QUIET_MS = 3 * 60 * 1000;
const REVIEW_MIN = 3;
const HOUR = 3600 * 1000;
/** The answers that came with him are read this long after his start, when the page is up. */
const BANK_WAIT_MS = 6000;
/** A second look that failed is not tried again before this. */
const REVIEW_REST = HOUR;
const NAMED = /(?:^|[\s،,])(?:يا\s*)?(?:خلفون|خلفان)(?=$|[\s،,.!؟?])/;
const PROGRAM = /(?:باوربوينت|بوربوينت|وورد|اكسل|السلايد|الشريحه|المستند|الملف|المتصفح|نافذه|النافذه|كروم|يوتيوب)/;
/** «كم تعلمت», «ايش تعلمت مني», «وريني اللي تعلمته» */
const HOW_MUCH = /^(?:كم (?:سوال |شي |حاجه )?(?:تعلمت|حفظت|صرت تعرف)|(?:ايش|شو|وش|ويش) (?:اللي )?تعلمت(?: مني| اليوم)?|كم صرفت من كلود|كم (?:وفرت|قللت)(?: من كلود)?)(?: (?:مني|اليوم|لين الحين))*$/;
const FORGET_IT = /^(?:انس|انسي|امسح|احذف) (?:(?:ال|هال|هذا ال)جواب(?: هذا)?|جوابك(?: هذا)?)$/;
/** «ارسمها لهم», «وريهم بالرسم»: the question answered just now, drawn. */
const DRAW_IT = /^(?:(?:ممكن|يلا|زين|طيب|تمام|الحين) )?(?:(?:ارسم|رسم|وضح)(?:ها|ه)|ارسم(?= لهم|$)|وري(?:هم|نا)?(?:ها| اياها)?|ور(?:هم|نا)(?: اياها)?|وضح(?= لهم بال)|اشرحها(?= (?:لهم )?بال))(?: (?:لهم|لنا|لي|للشباب|للطلاب|للصف|ياها|الحين|بالرسم|برسمه|بالرسمه|بالحركه|بحركه|علي الشاشه|علي السبوره|قدامهم))*$/;
const strip = (t) => normalize(t).replace(/(?:^| )(?:يا )?خلفون(?= |$)/g, ' ').replace(/\s+/g, ' ').trim();
const ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

/** «جواب واحد», «جوابين», «٣ أجوبة», «١١ جواب»: a number as people say it. */
export const counted = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : `${ar(n)} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`);
const TIMES = ['مرة وحدة', 'مرتين', 'مرات', 'مرة'];

/**
 * @param {{store: {read: () => Promise<object>, write: (d: object) => Promise<any>}, oneShot?: (system: string, prompt: string, o?: object) => Promise<string|null>,
 *   math?: {solve: (task: string, expr: string) => Promise<any>}, busy?: () => boolean, cloud?: {push: (data: object) => void, pull: () => Promise<object[]>, state?: () => object},
 *   bank?: object[], orders?: () => Promise<object[]>|object[], log?: Function, now?: () => number, dev?: string}} d
 */
export function createLearner(d) {
  const log = d.log || (() => {}); const now = d.now || Date.now;
  let answers = new AnswerMemory({}, { now }); let ways = new WayMemory({}, { now }); let style = new HisWay({}, { now }); let talk = new SmallTalk();
  let stats = { days: {} }; let ready = null; let bank = null; let bankLater = null; let timer = null; let lastWord = 0; let reviewing = false; let restUntil = 0; let on = true; let othersOrders = [];
  let told = []; // what he answered by himself since Claude's last turn
  let shown = null; // {text, way, at}: the last way of explaining, for «فهموا / ما فهموا»
  let asked = null; // {text, at}: the question answered just now, for «ارسمها لهم»
  let fixing = ''; // «غلط» just now: what was wrong, for Claude

  /** The answers that came with him, a few at a time: reading some hundreds of questions in one go held the whole program for half a second. */
  function readBank() {
    clearTimeout(bankLater); const mine = answers;
    bank ??= (async () => { for (let i = 0; i < (d.bank?.length || 0); i += 4) { mine.addBank(d.bank.slice(i, i + 4)); await new Promise((r) => { setImmediate(r); }); } })();
    return bank;
  }
  function load() {
    ready ??= Promise.resolve(d.store.read()).catch(() => ({})).then(async (x) => {
      const data = x || {};
      answers = new AnswerMemory(data.answers, { now, dev: d.dev }); ways = new WayMemory(data.ways, { now }); style = new HisWay(data.style, { now }); talk = new SmallTalk(data.talk);
      stats = { days: { ...(data.stats?.days || {}) } }; on = data.on !== false;
      bankLater = setTimeout(readBank, BANK_WAIT_MS); bankLater.unref?.(); // (the page opens first; a question before that reads it at once)
      await pull().catch(() => 0);
      log('learned', `${answers.live().length} answers, ${ways.size()} ways, ${Object.keys(style.words).length} words of his`);
    });
    return ready;
  }
  /** What goes to the file, and (without the day's figures) to his OneDrive. */
  const data = () => ({ v: 1, answers: answers.toJSON(), ways: ways.toJSON(), style: style.toJSON(), talk: talk.toJSON() });
  function save(soon = 1500) {
    if (timer) return;
    timer = setTimeout(() => { timer = null; flush().catch(() => {}); }, soon); timer.unref?.();
  }
  async function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    const all = data();
    await d.store.write({ ...all, stats, on });
    d.cloud?.push?.({ ...all, answers: answers.toCloud(), orders: await Promise.resolve(d.orders?.()).catch(() => []) || [] });
  }
  /** What his other PC learned joins this one's. */
  async function pull() {
    let n = 0;
    for (const o of await d.cloud?.pull?.() || []) {
      n += answers.merge(o.answers?.entries) + ways.merge(o.ways) + style.merge(o.style) + talk.merge(o.talk);
      if (Array.isArray(o.orders)) othersOrders = [...othersOrders, ...o.orders].slice(-400);
    }
    if (n) { log('learned on his other PC', n); save(); }
    return n;
  }

  const dayOf = (at) => { const x = new Date(at); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  /** One answer, by whom and how long until its first word. */
  function count(kind, ms) {
    const k = dayOf(now()); const t = (stats.days[k] ||= {}); const c = (t[kind] ||= [0, 0]); c[0] += 1; if (Number.isFinite(ms) && ms >= 0) c[1] += Math.min(ms, 120000);
    const keys = Object.keys(stats.days).sort(); while (keys.length > 200) delete stats.days[keys.shift()];
  }
  function totals() {
    const sum = {}; for (const t of Object.values(stats.days)) for (const [k, [n, ms]] of Object.entries(t)) { (sum[k] ||= [0, 0]); sum[k][0] += n; sum[k][1] += ms; }
    const self = ['answer', 'show', 'sum', 'talk'].reduce((a, k) => a + (sum[k]?.[0] || 0), 0); const selfMs = ['answer', 'show', 'sum', 'talk'].reduce((a, k) => a + (sum[k]?.[1] || 0), 0);
    const claude = sum.claude?.[0] || 0;
    return { self, claude, reviews: sum.review?.[0] || 0, selfMs: self ? selfMs / self : 0, claudeMs: claude ? sum.claude[1] / claude : 0, known: answers.live().filter((e) => !e.plan && e.state !== 'held').length, shows: answers.live().filter((e) => e.plan).length, waiting: answers.live().filter((e) => e.state === 'held').length };
  }
  function howMuch() {
    const s = totals();
    if (!s.known && !s.shows) return `[calm] بعدني في البداية معك.${s.self >= 3 ? ` رديت بروحي ${counted(s.self, TIMES)} من اللي جيت أعرفه.` : ''} كل سؤال جديد تسألني عنه أحفظ جوابه، والمرة الجاية أرد بروحي.`;
    const parts = [`[proud] تعلمت ${[s.known && counted(s.known, ['جواب واحد', 'جوابين', 'أجوبة', 'جواب']), s.shows && counted(s.shows, ['شرح مرسوم واحد', 'شرحين مرسومين', 'شروحات مرسومة', 'شرح مرسوم'])].filter(Boolean).join(' و')}.`];
    if (s.self) parts.push(`رديت بروحي ${counted(s.self, TIMES)}${s.claude ? ` من ${ar(s.self + s.claude)}` : ''}.`);
    if (s.self >= 5 && s.claude >= 5 && s.claudeMs - s.selfMs > 400) parts.push(`ردي منها أسرع بحوالي ${ar((Math.round((s.claudeMs - s.selfMs) / 100) / 10).toFixed(1).replace(/\.0$/, '')).replace('.', '٫')} ثانية.`);
    return parts.join(' ');
  }

  /** In class, heard without his name: it may be the teacher asking his pupils. Claude decides, as before. */
  const forHim = (text, ctx) => !(ctx.session === true && ctx.via !== 'typed' && !NAMED.test(text));
  const gradeOf = (ctx) => gradeIn(ctx.period || '') ?? null;

  /**
   * What he can do with this sentence by himself; null when Claude has to.
   * @param {string} text @param {object} ctx the page's context (core/mind-context.js) @param {{playful?: boolean, name?: string, stopped?: () => boolean}} [o]
   * @returns {Promise<{say: string, kind: 'answer'|'show'|'sum'|'talk'|'command', plan?: object[], lead?: string, done?: () => void}|null>}
   */
  async function answer(text, ctx = {}, { playful = true, name = '' } = {}) {
    await load(); await readBank();
    const names = ctx.students || [];
    lastWord = now(); style.hear(text, { names });
    const t = strip(text);
    // «لا، غلط» right after an answer: it is forgotten, and Claude answers in its place
    if (saysWrong(text)) { const w = answers.wrong(); if (w) { fixing = `قلت «${w.say.slice(0, 160)}» على «${w.q.slice(0, 120)}» والمعلم يقول غلط: عطه الجواب الصح الحين بجملة`; log('an answer was wrong, forgotten', `«${w.q}»`); save(); } return null; }
    if (shown && now() - shown.at < 4 * 60000) {
      if (/^(?:فهموا|فهمو|فهموها|واضح|وضحت|تمام فهموا|زين فهموا)$/.test(t)) { ways.note(shown.text, shown.way, true); shown = null; save(); }
      else if (wantsAnotherWay(text)) { ways.note(shown.text, shown.way, false); if (shown.id) answers.lastSaid = { id: shown.id, at: now(), text }; save(); }
    }
    if (!on) return null;
    if (HOW_MUCH.test(t)) return { say: howMuch(), kind: 'command' };
    if (saysKeep(text)) { const e = answers.approve(); if (e) { save(); return { say: '[proud] حفظته، وبقوله كذا كل مرة.', kind: 'command' }; } }
    if (FORGET_IT.test(t)) { const w = answers.wrong() || null; if (w) { save(); return { say: '[calm] نسيته. المرة الجاية أفكر فيه من جديد.', kind: 'command' }; } }
    const teach = parseTeach(text);
    if (teach) { const e = answers.teach(teach.q, teach.a, { names }); if (e) { save(); return { say: '[proud] تمام، حفظتها بكلامك.', kind: 'command' }; } }
    if (!forHim(text, ctx)) return null;
    // small talk: like a person, at once
    const own = answers.taught(text); // (his own words for these very words come first)
    const hi = own ? null : talk.answer(text, { at: now(), name: name || 'أستاذ', playful: playful && ctx.serious !== true && style.jokesWelcome() });
    if (hi) { save(); return { say: style.own(hi.say), kind: 'talk', done: () => told.push(`«${t.slice(0, 60)}» → «${plain(hi.say)}»`) }; }
    // «ارسمها لهم» right after an answer: the scene that fits that question, at once
    if (DRAW_IT.test(t) && asked && now() - asked.at < 4 * 60000) {
      const about = asked.text; const w = rightWay(about, { rank: ways });
      if (w?.step && (w.fits || w.learned)) return { say: '', kind: 'show', plan: [w.step], done: () => { shown = { text: about, way: w.way, at: now() }; asked = { text: about, at: now() }; told.push(`عرضت رسم «${strip(about).slice(0, 80)}» (${w.step.name} ${w.step.input.kind || w.step.input.template || ''})`); } };
    }
    // a sum he knows how to do
    const sum = own ? null : knownSum(text);
    if (sum) return { say: `[proud] ${sum.say}`, kind: 'sum', plan: [sum.show || { name: 'body_math', input: { move: 'point', lines: sum.lines.slice(-5) } }], soft: true, done: () => told.push(`حسبت بروحي «${t.slice(0, 60)}»: ${sum.answer}`) };
    // a question he learned
    const f = answers.find(text, { grade: gradeOf(ctx) });
    if (f.entry) {
      const say = f.entry.by === 'teacher' ? f.say : style.own(f.say);
      return { say, kind: f.plan.length ? 'show' : 'answer', plan: f.plan, lead: f.entry.lead || '', done: () => {
        answers.used(f.entry, f.say, text); save(); asked = { text, at: now() };
        if (f.plan.length) shown = { text, way: f.entry.way || rightWay(text, { rank: ways })?.way || 'picture', at: now(), id: f.entry.id };
        told.push(`«${t.slice(0, 80)}» → ${f.plan.length ? 'عرضت شرحها المرسوم' : `«${plain(say).slice(0, 160)}»`}`);
      } };
    }
    // a wish he is sure of («ارسم لهم س أصغر من ٣ على خط الأعداد»): the scene starts now, with his numbers
    if (!PROGRAM.test(t) && (f.why === 'new' || f.why === 'not a question of its own' && !HERE.test(t))) {
      const w = rightWay(text, { rank: ways });
      if (w?.sure) return { say: '', kind: 'show', plan: [w.step], done: () => { shown = { text, way: w.way, at: now() }; told.push(`عرضت بنفسي «${t.slice(0, 80)}» (${w.step.name} ${w.step.input.kind || w.step.input.template || ''})`); } };
    }
    return null;
  }
  const plain = (s) => String(s || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();

  /** What goes to Claude with a sentence he did not take himself: one or two short lines. */
  function hint(text, ctx = {}) {
    const out = [];
    if (told.length) { out.push(`[جاوبت بنفسي قبل شوي، لا تعيده: ${told.slice(-3).join(' | ')}]`); told = []; }
    if (fixing) { out.push(`[${fixing}]`); fixing = ''; }
    // (the idea of its book lesson goes with the question and names the way that fits it: one voice, unless his classes taught him another)
    const book = /\(([a-z]+)\)\. الدرس الجاهز/.exec(ctx.book || '')?.[1];
    const w = PROGRAM.test(strip(text)) ? null : rightWay(text, { rank: ways, lessonWay: book ? { way: book } : null });
    const line = wayLine(w); if (line) out.push(line);
    const chat = Boolean(smallTalk(text)) || /(?:نكت|مزح|ضحك|سولف|سالفه|هههه)/.test(normalize(text)) || (!w && !isKnowledgeAsk(text) && !/^(?:افتح|سكر|حط|شغل|كبر|صغر|اكتب|احفظ|اطبع|انقل|امسح)/.test(strip(text)));
    const s = style.line({ playful: chat && ctx.serious !== true }); if (s) out.push(s);
    return out.join('\n');
  }

  /**
   * Claude answered: what is true on any day joins what he knows.
   * @param {{text: string, reply: string, steps?: object[], ctx?: object, picture?: boolean, ms?: number, lead?: string}} o reply: with its tags
   */
  async function learn({ text, reply, steps = [], ctx = {}, picture = false, ms, lead = '' }) {
    await load(); await readBank();
    const names = ctx.students || [];
    count('claude', ms); style.said(reply, { names });
    if (!on) { save(); return null; }
    if (smallTalk(text)) { if (!steps.some((s) => !['feel', 'move'].includes(s.name)) && forHim(text, ctx)) talk.keep(text, reply, { names }); save(); return null; }
    if (isKnowledgeAsk(text)) asked = { text, at: now() };
    const way = rightWay(text, { rank: ways });
    const k = answers.keep({ text, reply, names, steps, picture, grade: gradeOf(ctx), way: way?.way });
    if (k?.entry?.plan && lead) k.entry.lead = plain(lead) ? lead.slice(0, 300) : '';
    const drew = steps.some((s) => s.ok !== false && ['live_explain', 'stage', 'maths_lesson', 'body_math'].includes(s.name));
    if (drew) shown = { text, way: steps.find((s) => s.name === 'explain_another_way')?.input?.prefer || way?.way || 'picture', at: now(), id: k?.entry?.id };
    if (k) log(k.isNew ? 'learned an answer' : 'another way to say an answer', `«${k.entry.q.slice(0, 70)}»`, k.entry.state === 'held' ? '(its numbers wait for the check)' : '', k.entry.plan ? '(drawn)' : '');
    save();
    return k;
  }

  /** The quick plan is only for orders: a question, a wish, a sum or small talk goes straight on. */
  function skipsPlan(text) {
    const t = strip(text); if (parseTeach(text) || answers.taught(text)) return true; if (PROGRAM.test(t)) return false;
    return Boolean(DRAW_IT.test(t) && asked && now() - asked.at < 4 * 60000 || smallTalk(text) || isKnowledgeAsk(text) || knownSum(text) || (mathCommand(text) && !mathCommand(text).bare) || (wishOf(text) && askedFor(text)) || (!HERE.test(t) && rightWay(text, { rank: ways })?.sure) || HOW_MUCH.test(t) || saysKeep(text) || /^(?:قول|قل)(?: (?:لهم|لنا|لي))? نكته/.test(t));
  }

  /** The new answers read again in a quiet minute, in one small request. @returns {Promise<object|null>} */
  async function review({ force = false } = {}) {
    await load();
    const list = answers.toReview(); const old = list.some((e) => now() - e.at > 12 * HOUR);
    if (!on || reviewing || !list.length || !d.oneShot || (!force && (now() - lastWord < QUIET_MS || now() < restUntil || d.busy?.() || (list.length < REVIEW_MIN && !old)))) return null;
    reviewing = true;
    try {
      const { system, prompt } = reviewPrompt(list.map((e) => ({ e, near: answers.near(e) })));
      const rows = parseReview(await d.oneShot(system, prompt, { label: 'second look', model: 'sonnet', timeoutMs: 120000 }));
      if (!rows?.length) { restUntil = now() + REVIEW_REST; log('second look: no answer, later'); return null; }
      count('review', 0);
      const proof = new Map();
      for (const r of rows) if (r.checks.length) proof.set(r.id, await prove(r.checks));
      const res = answers.applyReview(rows, (id) => (proof.has(id) ? proof.get(id) : null));
      log('second look', `${rows.length} answers: ${res.ok} right, ${res.dropped} dropped, ${res.joined} joined, ${res.ways} more ways to ask`);
      save(); return res;
    } catch (err) { restUntil = now() + REVIEW_REST; log('second look failed', String(err?.message || err).slice(0, 120)); return null; } finally { reviewing = false; }
  }
  /** true: every sum holds; false: one is wrong; null: the engine could not say. */
  async function prove(checks) {
    let sure = true;
    for (const c of checks) {
      const sides = c.split('='); if (sides.length !== 2 || /[a-z]/i.test(c.replace(/pi|sqrt/gi, ''))) { sure = false; continue; } // (letters: an identity, not one of its sums)
      const r = await Promise.resolve(d.math?.solve?.('evaluate', `(${sides[0]})-(${sides[1]})`)).catch(() => null);
      if (!r?.ok) { sure = false; continue; }
      if (!/^-?[0٠](?:[.,٫][0٠]+)?$/.test(String(r.answer ?? '').replace(/\s+/g, ''))) return false;
    }
    return sure ? true : null;
  }

  let clock = null;
  return {
    load, answer, hint, learn, skipsPlan, review, flush, pull, count,
    /** Whether he answers this himself (nothing counted). */
    knows: (text, ctx = {}) => answers.knows(text, { grade: gradeOf(ctx) }),
    start() { load(); clock ??= setInterval(() => { review().catch(() => {}); }, 60000); clock.unref?.(); },
    stop() { clearInterval(clock); clock = null; return flush(); },
    totals, howMuch,
    /** The class laughed at his last joke, or nobody did (the class ear). */
    laughed: (ok) => { style.laughed(ok); save(); },
    /** A lesson's plan began, and how it went (core/om-teach.js through the page). */
    plan: (p) => { if (p?.way) shown = { text: `lesson|${String(p.lesson || '').slice(0, 40)}`, way: p.way, at: now() }; },
    result: (p, ok) => { if (p?.lesson && p?.way && typeof ok === 'boolean') { ways.note(`lesson|${String(p.lesson).slice(0, 40)}`, String(p.way), ok); save(); } },
    /** The same plans, what worked with his classes first. */
    rank: (key, plans) => { const b = ways.best(`lesson|${key}`, plans?.[0]?.way); const i = b ? plans.findIndex((p) => p.way === b.way) : -1; return i > 0 ? [plans[i], ...plans.filter((_, j) => j !== i)] : plans; },
    /** For «ذاكرة خلفون»: each answer with what is asked, newest first. */
    list: () => answers.live().sort((a, b) => b.t - a.t).slice(0, 400).map((e) => ({ id: e.id, q: e.q, say: plain(e.says.at(-1)?.t || ''), drawn: Boolean(e.plan), by: e.by, state: e.state, uses: e.uses, pinned: e.pinned === true })),
    forget: (id) => { const ok = answers.forget(String(id)); if (ok) save(); return ok; },
    approve: (id) => { const e = answers.approve(String(id)); if (e) save(); return Boolean(e); },
    forgetWords: (text) => { const n = answers.forgetWords(text); if (n) save(); return n; },
    async clear() { await load(); answers.clear(); ways = new WayMemory({}, { now }); style = new HisWay({}, { now }); talk = new SmallTalk(); stats = { days: {} }; told = []; fixing = ''; asked = null; shown = null; othersOrders = []; await flush(); },
    setOn: async (v) => { await load(); on = v !== false; await flush(); }, isOn: () => on,
    others: async () => { await load(); return othersOrders; },
    cloud: () => d.cloud?.state?.() || { on: false },
  };
}
