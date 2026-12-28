// 5.13 «كأنه بشري»: «صباح الخير», «شكراً», «كيف حالك», «مع السلامة» are answered at once, the way a person
// in the room does: by the hour and the day, never with the line he said last week, playful only when the
// moment lets him. The words Claude answered with join these lines. A sentence that says more than the
// greeting («الخميس ونعسانين») goes to the live mind: that is where the wit is. Pure.

import { normalize } from './arabic.js';

const KINDS = [
  ['salam', /(?:^| )السلام عليكم(?: ورحمه الله(?: وبركاته)?)?(?= |$)/],
  ['morning', /(?:^| )(?:صباح (?:الخير|النور|الورد|الفل)|صبحك الله بالخير)(?= |$)/],
  ['evening', /(?:^| )(?:مساء|مسا) (?:الخير|النور)(?= |$)/],
  ['bye', /(?:^| )(?:مع السلامه|في امان الله|باي(?: باي)?|تصبح علي خير|نشوفك (?:باكر|بكره|الاحد|الاثنين|الثلاثا|الاربعا|الخميس|الاسبوع الجاي|علي خير)?)(?= |$)/],
  ['thanks', /(?:^| )(?:شكرا?(?: لك| جزيلا)?|مشكور|تسلم(?: ايدك)?|يعطيك العافيه|الله يعطيك العافيه|عساك علي القوه|ما قصرت|جزاك الله خير)(?= |$)/],
  ['praise', /(?:^| )(?:احسنت|كفو(?: عليك)?|ممتاز|بطل|شاطر|ما شاء الله(?: عليك)?|برافو|عاش|ابدعت|حلو|عجبتني|زين)(?= |$)/],
  ['how', /(?:^| )(?:كيف (?:حالك|الحال|اصبحت|انت)|شخبارك|ايش اخبارك|شو اخبارك|شحالك|علومك|كيفك)(?= |$)/],
  ['hi', /(?:^| )(?:هلا(?: والله)?|اهلا|اهلين|مرحبا|هاي|حياك(?: الله)?)(?= |$)/],
];
const FILL = new Set(normalize('يا خلفون خلفان اليوم والله زين طيب انت وانت حبيبي عزيزي صديقي هههه هه عليك').split(' '));

/** Kind words that say nothing of the day («إن شاء الله», «إجازة سعيدة»). */
const NICE = / (?:ان شاء الله|(?:ال)?اسبوع (?:ال)?جاي|(?:و)?(?:اسبوع جديد|همه جديده|يوم جديد)|(?:اجازه|عطله|نهايه اسبوع) (?:سعيده|حلوه|طيبه)|الف|لك(?: مني)?|جزيلا|جدا|وايد|علي (?:كل شي|المساعده|مساعدتك|تعبك))(?= )/g;
/** @returns {{kind: string, also: string[]}|null} null: not small talk, or it says more than that */
export function smallTalk(text) {
  let t = ` ${normalize(String(text || ''))} `.replace(/ ه{2,}(?= )/g, ' ').replace(NICE, ' '); const kinds = [];
  for (const [k, re] of KINDS) if (re.test(t)) { kinds.push(k); t = ` ${t.replace(new RegExp(re.source, 'g'), ' ').replace(/\s+/g, ' ').trim()} `; }
  if (!kinds.length || t.trim().split(' ').some((w) => w && !FILL.has(w))) return null;
  if (kinds.length === 1 && kinds[0] === 'praise' && /^(?:يا )?(?:خلفون )?(?:زين|حلو|ممتاز)(?: (?:يا )?خلفون)?$/.test(normalize(text)) && !/خلفون/.test(normalize(text))) return null; // «زين» alone goes on with the lesson
  return { kind: kinds[0], also: kinds.slice(1) };
}

/** when: day (0 = Sunday … 4 = Thursday), part ('am'|'noon'|'pm'); j: playful. {t}: how he calls the teacher. */
const L = (t, o = {}) => ({ t, ...o });
export const TALK_LINES = Object.freeze({
  salam: [L('[happy] وعليكم السلام ورحمة الله، حيا الله {t}.'), L('[happy] وعليكم السلام والرحمة! جاهز متى ما تبا.'), L('[proud] وعليكم السلام ورحمة الله، نورت الصف {t}.'), L('[happy] وعليكم السلام، كنت أحسب متى تجي.', { j: 1 }), L('[calm] وعليكم السلام ورحمة الله وبركاته.'), L('[happy] وعليكم السلام! وين نبدأ اليوم؟')],
  morning: [L('[happy] صباح النور {t}! يوم جديد وعقل جديد.'), L('[happy] صباح الورد! جاهز، بس أعطني المسألة.'), L('[happy] صباح النور {t}، كُمتي مرتبة وأنا جاهز.', { j: 1 }), L('[excited] صباح الخير والنشاط! بداية أسبوع حلوة إن شاء الله.', { day: 0 }), L('[happy] صباح النور! الخميس له طعم ثاني، صح؟', { day: 4, j: 1 }), L('[calm] صباح النور {t}، الله يبارك في يومك.'), L('[happy] صباح الفل! شحالكم اليوم؟'), L('[happy] صباح النور! القهوة عليك والحل علي.', { j: 1 })],
  evening: [L('[happy] مساء النور {t}.'), L('[happy] مساء الورد! بعدك تشتغل؟ أنا معك.'), L('[calm] مساء النور {t}، الله يعطيك العافية.'), L('[happy] مساء النور! خلنا نخلصها ونرتاح.')],
  bye: [L('[happy] مع السلامة {t}، بحفظ الله.'), L('[calm] في أمان الله، ما قصرت اليوم.'), L('[happy] في حفظ الرحمن! بكون هني لما ترجع.'), L('[happy] مع السلامة! عطلة سعيدة، ولا تحل مسائل فيها.', { day: 4, j: 1 }), L('[happy] مع السلامة، أنا ساكن هني أصلاً.', { j: 1 }), L('[calm] الله معك {t}، نكمل المرة الجاية.')],
  thanks: [L('[shy] العفو {t}، هذا شغلي.'), L('[happy] الله يعافيك! أي وقت.'), L('[happy] ولو، بينا هالكلام؟'), L('[shy] العفو، التعب عليك أنت.'), L('[happy] العفو! حاسبني بحبة حلوى، ولو بالرسم.', { j: 1 }), L('[proud] تسلم {t}، الفضل لصفك.'), L('[happy] العفو، على راسي، يعني على الكُمة.', { j: 1 }), L('[calm] الله يسلمك.')],
  praise: [L('[shy] تسلم {t}، خجلتني.'), L('[proud] هذا من ذوقك!'), L('[shy] بديت أحمر، وأنا أصلاً رسمة.', { j: 1 }), L('[happy] الله يبارك فيك! نكمل؟'), L('[proud] تعلمت منك {t}.'), L('[happy] جدي خلفون بيفتخر فيني اليوم.', { j: 1 }), L('[shy] الله يرفع قدرك، الشطارة عند الصف.'), L('[happy] كلمتك هذي تشغلني أسبوع كامل.')],
  how: [L('[happy] بخير دامك بخير {t}. وأنت؟'), L('[happy] الحمد لله زين! وأنت شحالك؟'), L('[excited] في أحسن حال، أبا مسألة صعبة.'), L('[happy] بخير، بس الطباشير اشتاقت لي.', { j: 1 }), L('[calm] الحمد لله، مرتاح وجاهز.'), L('[happy] تمام التمام! نايم زين، لأن الرسوم ما تسهر.', { j: 1 }), L('[happy] الحمد لله على كل حال. وين نبدأ؟')],
  hi: [L('[happy] هلا والله {t}!'), L('[happy] هلا هلا! أمرني.'), L('[excited] يا مرحبا! جاهز.'), L('[happy] أهلين {t}، شو عندنا اليوم؟'), L('[happy] هلا وغلا! كنت أعد البلاط من الملل.', { j: 1 }), L('[calm] حياك الله.')],
});
const DAY = 86400000;
/** He does not say a line again before this many days. */
export const REST_DAYS = 12;

export class SmallTalk {
  /** @param {{said?: Record<string, number>, lines?: {k: string, t: string}[]}} [data] */
  constructor(data = {}, { random = Math.random } = {}) {
    this.random = random;
    this.saidAt = new Map(Object.entries(data?.said || {}).filter(([, at]) => Number.isFinite(at)).slice(-400));
    this.lines = (Array.isArray(data?.lines) ? data.lines : []).filter((x) => TALK_LINES[x?.k] && typeof x.t === 'string').map((x) => ({ k: x.k, t: x.t.slice(0, 200), ...(x.j ? { j: 1 } : {}) })).slice(-120);
  }

  toJSON() { return { said: Object.fromEntries([...this.saidAt].slice(-400)), lines: this.lines }; }

  /**
   * @param {string} text @param {{at?: number, name?: string, playful?: boolean, zone?: number}} [o] playful: the moment lets him joke; zone: hours from UTC (his PC's own when not given)
   * @returns {{say: string, kind: string, joke: boolean}|null} null: not small talk, or he has nothing new to say (the live mind answers)
   */
  answer(text, { at = Date.now(), name = 'أستاذ', playful = true, zone } = {}) {
    const s = smallTalk(text); if (!s) return null;
    const d = zone === undefined ? new Date(at) : new Date(at + (zone * 60 + new Date(at).getTimezoneOffset()) * 60000);
    const pool = [...TALK_LINES[s.kind], ...this.lines.filter((x) => x.k === s.kind)]
      .filter((l) => (l.day === undefined || l.day === d.getDay()) && (playful || !l.j) && at - (this.saidAt.get(l.t) ?? -Infinity) > REST_DAYS * DAY);
    if (!pool.length) return null;
    const own = pool.filter((l) => l.day !== undefined); // a line about today is the liveliest
    const l = own.length && this.random() < 0.6 ? own[0] : pool[Math.min(pool.length - 1, Math.floor(this.random() * pool.length))];
    this.saidAt.delete(l.t); this.saidAt.set(l.t, at);
    return { say: l.t.replace(/ ?\{t\}/g, name ? ` ${name}` : ''), kind: s.kind, joke: Boolean(l.j) };
  }

  /** What the live mind answered to small talk joins his lines (never with a pupil's name or anything of the moment). */
  keep(text, reply, { names = [] } = {}) {
    const s = smallTalk(text); const t = String(reply || '').replace(/\[(?:gesture|look|anim)[^\]]*\]\s*/g, '').replace(/\s+/g, ' ').trim();
    const n = ` ${normalize(t)} `; const count = t.replace(/\[[^\]]*\]/g, '').trim().split(' ').length;
    if (!s || !/^\[[a-z]+\] /.test(t) || count < 2 || count > 18 || /\d|https?:/.test(t)) return false;
    if (names.some((x) => { const f = normalize(String(x)).split(' ')[0]; return f.length > 1 && n.includes(` ${f} `); }) || /(?: )(?:حصه|درس|سوال|تمرين|شاشه|سبوره|اختبار|الاحد|الاثنين|الثلاثا|الاربعا|الخميس)\S*(?= )/.test(n)) return false;
    if (this.lines.some((x) => x.t === t) || TALK_LINES[s.kind].some((x) => x.t === t)) return false;
    this.lines.push({ k: s.kind, t, ...(/^\[laughing\]/.test(t) ? { j: 1 } : {}) }); if (this.lines.length > 120) this.lines.shift();
    return true;
  }

  merge(data) {
    let n = 0; const o = new SmallTalk(data);
    for (const x of o.lines) if (!this.lines.some((y) => y.t === x.t)) { this.lines.push(x); n += 1; }
    for (const [t, at] of o.saidAt) if ((this.saidAt.get(t) || 0) < at) this.saidAt.set(t, at);
    return n;
  }
}
