// «وش قلت لك عن الصف العاشر الأسبوع الماضي؟» — questions about what Khalfoun remembers, the
// time they point at, and the classic brain's answer from the memory store. Also the plain
// sentences that add or remove a memory: «تذكر إن …», «احفظ عندك …», «انسَ إن …». Pure.

import { normalize, toArabicDigits } from './arabic.js';
import { asksWhereWeStopped } from './lesson-memory.js';
import { WEEKDAYS } from './schedule.js';

const DAY = 86400000;
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const startOf = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const endOf = (t) => startOf(t) + DAY - 1;
const NUM = { واحد: 1, يوم: 1, يومين: 2, اثنين: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, عشر: 10, عشره: 10 };

const TIME_RE = /(?:^| )(الاسبوع (?:الماضي|اللي فات|الفايت|السابق)|(?:ها|هذا )الاسبوع|هالاسبوع|الشهر (?:الماضي|اللي فات|الفايت|السابق)|(?:ها|هذا )الشهر|هالشهر|اليوم|امس|البارحه|اول امس|قبل (?:\d+|[^ ]+) (?:ايام|يوم|اسابيع|اسبوع)|قبل (?:يومين|اسبوع|اسبوعين|شهر)|(?:يوم )?(?:ال)?(?:احد|اثنين|ثلاثاء|ثلاثا|اربعاء|اربعا|خميس|جمعه|سبت) (?:اللي فات|الماضي)|يوم (?:ال)?(?:احد|اثنين|ثلاثاء|ثلاثا|اربعاء|اربعا|خميس|جمعه|سبت))$/;

/** The time a phrase points at (local time; the school week starts on Sunday), or null. */
export function rangeOf(text, now = Date.now()) {
  const t = normalize(text);
  const m = TIME_RE.exec(t);
  if (!m) return null;
  const w = m[1];
  const today = startOf(now);
  const weekStart = today - new Date(now).getDay() * DAY;
  const r = (from, to, label) => ({ from, to, label, phrase: w });
  if (/^الاسبوع/.test(w)) return r(weekStart - 7 * DAY, weekStart - 1, 'الأسبوع الماضي');
  if (/الاسبوع$/.test(w)) return r(weekStart, endOf(now), 'هالأسبوع');
  if (/^الشهر/.test(w)) { const d = new Date(now); return r(new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime() - 1, 'الشهر الماضي'); }
  if (/الشهر$/.test(w)) { const d = new Date(now); return r(new Date(d.getFullYear(), d.getMonth(), 1).getTime(), endOf(now), 'هالشهر'); }
  if (w === 'اليوم') return r(today, endOf(now), 'اليوم');
  if (w === 'امس' || w === 'البارحه') return r(today - DAY, today - 1, 'أمس');
  if (w === 'اول امس') return r(today - 2 * DAY, today - DAY - 1, 'أول أمس');
  const ago = /^قبل (\S+)(?: (\S+))?$/.exec(w);
  if (ago) {
    let n = Number(ago[1]) || NUM[ago[1]] || 1;
    let unit = ago[2] || ago[1];
    if (['يومين'].includes(ago[1])) { n = 2; unit = 'يوم'; }
    if (ago[1] === 'اسبوعين') { n = 2; unit = 'اسبوع'; }
    if (ago[1] === 'شهر') return r(today - 30 * DAY, today - 1, 'قبل شهر');
    const days = /اسبوع|اسابيع/.test(unit) ? n * 7 : n;
    return r(today - days * DAY, today - days * DAY + DAY - 1, `قبل ${toArabicDigits(days)} ${days === 1 ? 'يوم' : 'أيام'}`);
  }
  const dayWord = w.replace(/^يوم /, '').replace(/ (?:اللي فات|الماضي)$/, '').replace(/^ال/, '');
  const dn = WEEKDAYS.get(dayWord) ?? WEEKDAYS.get(`ال${dayWord}`);
  if (dn !== undefined) {
    let back = (new Date(now).getDay() - dn + 7) % 7;
    if (back === 0 || / (?:اللي فات|الماضي)$/.test(w)) back = back || 7;
    return r(today - back * DAY, today - back * DAY + DAY - 1, `يوم ${DAYS[dn]}`);
  }
  return null;
}

const ASK = [
  /^(?:(?:تتذكر|تذكر|فاكر) )?(?:وش|شو|ايش|ماذا|شنو) (?:قلت لك|قلتلك|قلت|قلنا|خبرتك|علمتك|حكيت لك) (?:عن|بخصوص|على|حول) (.+)$/,
  /^(?:وش|شو|ايش|ماذا|شنو) (?:تتذكر|تذكر|تعرف) (?:عن )?(.+)$/,
  /^(?:وش|شو|ايش|ماذا|شنو) (?:شرحنا|خذينا|درسنا|سوينا) (?:مع |في )?(.+)$/,
];

/**
 * A question about the memory → {query (normalized), from?, to?, label}, or null.
 * «وين وقفنا؟» is not one (it has its own quick answer from the lessons).
 */
export function parseRecall(text, now = Date.now()) {
  const n = normalize(text).replace(/^(?:يا )?خلفون /, '').replace(/ (?:يا )?خلفون$/, '');
  if (!n || asksWhereWeStopped(n)) return null;
  for (const re of ASK) {
    const m = re.exec(n);
    if (!m) continue;
    let rest = m[1].trim();
    const range = rangeOf(rest, now);
    if (range) rest = rest.slice(0, rest.length - range.phrase.length).trim();
    if (/^(?:عني|عنا|عننا)$/.test(rest) || rest === '') rest = '';
    rest = rest.replace(/^لل/, 'ال').replace(/^ل(?=[^ا])/, '');
    if (re === ASK[2] && !rest && !range) return null;
    if (re === ASK[1] && /^(?:الوقت|الساعه|اليوم)$/.test(rest)) return null;
    return { query: rest, ...(range ? { from: range.from, to: range.to, label: range.label } : { label: '' }) };
  }
  return null;
}

/** «تذكر إن …» / «احفظ عندك …» → remember; «انسَ إن …» → forget; null otherwise. */
export function parseRememberCmd(raw) {
  const s = String(raw || '').trim().replace(/^(?:يا\s+)?خلفون[،,\s]+/u, '');
  const m = /^(تذكر|تذكّر|احفظ|إحفظ|انس|انسى|انسَ|إنسى|امسح)(\s+(?:عندك|في ذاكرتك|من ذاكرتك|من راسك))?(\s*[:،,])?\s+((?:إن|ان|أن|إنه|انه|بأن|بان)\s+)?(.+)$/u.exec(s);
  if (!m) return null;
  const verb = normalize(m[1]);
  // «احفظ / انسَ / امسح» are other commands too (save, the dictionary, the board): only with
  // «إن …», «عندك / من ذاكرتك», or a colon. «تذكر …» is only ever a memory.
  if (verb !== 'تذكر' && !m[2] && !m[3] && !m[4]) return null;
  const text = m[5].replace(/^[:،,\s]+/u, '').trim();
  if (text.length < 4) return null;
  const nt = normalize(text);
  if (/^(?:كلمه|عباره|جمله|الكلمه|العباره|التذكير|التذكيرات|العادات|الروتين)( |$)/.test(nt)) return null;
  if (/^(?:الشاشه|السبوره|الملف|كل شي|اللي تعلمته)( |$)/.test(nt)) return null;
  return { op: /^(?:انس|انسي|امسح)$/.test(verb) ? 'forget' : 'remember', text };
}

const when = (t, now) => {
  const days = Math.round((startOf(now) - startOf(t)) / DAY);
  if (days === 0) return 'اليوم';
  if (days === 1) return 'أمس';
  if (days < 7) return `يوم ${DAYS[new Date(t).getDay()]}`;
  const d = new Date(t);
  return `${DAYS[d.getDay()]} ${toArabicDigits(d.getDate())}/${toArabicDigits(d.getMonth() + 1)}`;
};

/** The classic brain's spoken answer from search hits. */
export function recallAnswer(hits, { now = Date.now(), label = '', query = '' } = {}) {
  if (!hits?.length) return `ما أتذكر شي${query ? ` عن ${query}` : ''}${label ? ` ${label}` : ''}.`;
  const lines = [];
  for (const h of hits.slice(0, 4)) {
    const r = h.item;
    if (h.type === 'episode') {
      const said = r.snippets?.length ? ` وقلت: «${r.snippets[r.snippets.length - 1]}»` : '';
      lines.push(`${when(r.start, now)}${r.cls ? ` (${r.cls})` : ''}: ${r.summary || r.topics.join('، ')}.${said}`);
    } else {
      lines.push(`${r.to !== null ? `(كان، وتغيّر بعدين) ` : ''}قلت لي ${when(r.from, now)}: ${r.text}.`);
    }
  }
  return `${label ? `${label}، ` : ''}هذا اللي أتذكره:\n${lines.join('\n')}`.slice(0, 700);
}
