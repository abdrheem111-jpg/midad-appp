// Khalfoun 3.30 «مراجعة أول الحصة»: three questions at the start of a lesson on what THIS class got
// wrong before. Each game show («مسابقة خلفون») leaves its missed questions with the class it was
// played in; a question the class later gets right (80% or more) is dropped. The warm-up picks the
// weakest ones that are old enough to be worth recalling (not today's), preferring about a day, a
// week or a month later (spaced recall), and never the same question two lessons running.
// Class-level only: no student names are kept. Pure: the store is a plain object the page saves.

const DAY = 24 * 3600 * 1000;
const PER_CLASS = 40;
const MASTERED = 80;
const MISSED = 70;
/** The class from the timetable label «رياضيات الصف الخامس ٨:٠٠ الصبح» → «رياضيات الصف الخامس» (same class every day). */
export const classKey = (label) => String(label || '').replace(/\s*[٠-٩0-9]{1,2}:[٠-٩0-9]{2}\s+\S+$/u, '').trim().slice(0, 40) || 'عام';
const key = (q) => String(q || '').replace(/\s+/g, ' ').trim();
const clean = (it) => ({ q: it.q, choices: it.choices, answer: it.answer, ...(it.why ? { why: it.why } : {}), ...(it.topic ? { topic: it.topic } : {}) });

/**
 * A game show's results into the class's store: missed questions kept (or updated), mastered ones dropped.
 * @param {object} store {[className]: item[]}
 * @param {string} cls the class now («٧/٢»), or '' when unknown
 * @param {{missed?: object[], perQuestion?: {q, percent}[]}} results from createGameShow().results()
 * @returns {object} a new store
 */
export function noteResults(store, cls, results, now) {
  const name = String(cls || 'عام').slice(0, 40);
  const list = [...((store || {})[name] || [])];
  const byQ = new Map(list.map((it, i) => [key(it.q), i]));
  for (const p of results?.perQuestion || []) {
    const i = byQ.get(key(p.q));
    if (i !== undefined && p.percent !== null && p.percent >= MASTERED) list[i] = null; // learned: gone
  }
  for (const m of results?.missed || []) {
    if (!m?.q || !Array.isArray(m.choices) || !Number.isInteger(m.answer) || !(m.percent < MISSED)) continue;
    const i = byQ.get(key(m.q));
    const item = { ...clean(m), percent: m.percent, at: now, shown: i !== undefined && list[i] ? list[i].shown || 0 : 0 };
    if (i !== undefined && list[i]) list[i] = item; else { byQ.set(key(m.q), list.length); list.push(item); }
  }
  const kept = list.filter(Boolean).sort((a, b) => b.at - a.at).slice(0, PER_CLASS);
  return { ...(store || {}), [name]: kept };
}

/** How much a question is worth recalling now: weak, and about a day / a week / a month old. */
function scoreOf(it, now) {
  const age = (now - it.at) / DAY;
  const near = (d) => Math.max(0, 1 - Math.abs(age - d) / (d * 0.6));
  const spacing = Math.max(near(1), near(7), near(30));
  return (100 - (it.percent ?? 50)) + 40 * spacing;
}

/**
 * Up to n questions for the warm-up.
 * @returns {object[]} questions in the quiz format ({q, choices, answer, why?, topic?})
 */
export function pickWarmup(store, cls, now, { n = 3 } = {}) {
  const list = (store || {})[String(cls || 'عام').slice(0, 40)] || [];
  return list
    .filter((it) => now - it.at >= 0.8 * DAY && !(it.lastShown && now - it.lastShown < 0.8 * DAY))
    .sort((a, b) => scoreOf(b, now) - scoreOf(a, now))
    .slice(0, n)
    .map(clean);
}

/** The questions just shown, so the next lesson starts with different ones. */
export function markShown(store, cls, questions, now) {
  const name = String(cls || 'عام').slice(0, 40);
  const shown = new Set((questions || []).map((q) => key(q.q)));
  const list = ((store || {})[name] || []).map((it) => (shown.has(key(it.q)) ? { ...it, lastShown: now, shown: (it.shown || 0) + 1 } : it));
  return { ...(store || {}), [name]: list };
}

/**
 * «مراجعة أول الحصة»، «سو مراجعة للصف»، «نبدأ بمراجعة أول الحصة»، «اسئلة مراجعة».
 * A bare «المراجعة» stays the notebook's review cards (intents.js), so a class word is needed.
 */
export function parseWarmupAsk(text) {
  const t = String(text || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[؟?!،,.]/g, ' ').replace(/^(?:يا )?(?:خلفون|خلفان)\s+/, '').replace(/\s+/g, ' ').trim();
  if (/^(?:اسئله|سوالات) (?:ال)?مراجعه(?: (?:للصف|اول (?:ال)?حصه))?$/.test(t)) return true;
  return /^(?:(?:سو|سوي|ابدا|نبدا|خلنا نبدا|يلا|شغل)(?: لنا| لهم)? (?:ب)?)?(?:ال)?مراجعه(?: سريعه)? (?:(?:في |ب)?(?:اول|بدايه) (?:ال)?حصه|للصف|مع الصف|الصف)$/.test(t);
}
