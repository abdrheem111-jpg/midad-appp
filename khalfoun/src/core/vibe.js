// 3.24 «روح عُمانية»: the «[الجو: …]» line in front of each sentence the teacher says.
// It tells Claude what a person in the room would just know: the time of the lesson, whether the
// teacher is in a hurry, what happened a minute ago, how many jokes are left this lesson, and the
// openers Khalfoun used just now (so he doesn't start every reply with «حاضر»).
// Pure state with an injected clock; the brain feeds it and reads line().

const MAX_OPENERS = 8;
const MAX_MOMENTS = 6;
const HURRY_WINDOW_MS = 45_000;
/** Jokes per lesson by the teacher's humour setting (0 calm, 1 light, 2 lots). */
export const HUMOR_BUDGET = [1, 3, 6];

/** The first word or two of a reply, without the feeling tag and gestures, as Khalfoun said it. */
export function openerOf(reply) {
  const t = String(reply || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[!؟?.,،:؛…]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!t.length) return '';
  // «يلا نبدأ» and «حاضر» are one opener each; «هلا والله» is two words that go together.
  return (t[0] === 'هلا' || t[0] === 'أبشر' || t[0] === 'أبشري') && t[1] ? `${t[0]} ${t[1]}` : t[0];
}

/** Rough period phase from minutes into the lesson (a period is about 40 minutes in Oman). */
export function periodPhase(minutesIn, length = 40) {
  const m = Number(minutesIn);
  if (!Number.isFinite(m) || m < 0) return '';
  if (m < 5) return 'بداية الحصة';
  if (m >= length) return 'بعد وقت الحصة';
  if (length - m <= 5) return `آخر الحصة (باقي ${Math.max(1, Math.round(length - m))} دقايق)`;
  return 'نص الحصة';
}

/** Morning / noon / afternoon by the clock. */
export function dayPart(now) {
  const h = now.getHours();
  if (h < 11) return 'الصبح';
  if (h < 14) return 'الظهر';
  if (h < 18) return 'العصر';
  return 'الليل';
}

export class Vibe {
  constructor({ now = () => Date.now(), humor = 1 } = {}) {
    this.now = now;
    this.setHumor(humor);
    this.openers = [];
    this.moments = [];
    this.asks = [];
    this.jokes = 0;
    this.lessonAt = 0;
    this.mood = '';
    this.moodAt = 0;
  }

  setHumor(level) {
    const n = Math.round(Number(level));
    this.humor = Number.isFinite(n) ? Math.max(0, Math.min(2, n)) : 1;
  }

  /** A new lesson starts: the joke budget and the moments reset; the openers stay (they're about Khalfoun). */
  lesson(at = this.now()) {
    this.lessonAt = at;
    this.jokes = 0;
    this.moments = [];
  }

  /** The teacher said something (for the tempo). */
  noteAsk(at = this.now()) {
    this.asks.push(at);
    while (this.asks.length > 6) this.asks.shift();
  }

  /** Khalfoun replied: remember the opener, and count a joke when he laughed. */
  noteReply(reply) {
    const o = openerOf(reply);
    if (o) {
      this.openers.push(o);
      while (this.openers.length > MAX_OPENERS) this.openers.shift();
    }
    if (/^\s*\[laughing\]/.test(String(reply || ''))) this.jokes++;
  }

  /** Something worth coming back to («مريم حلت سؤال ١ صح»). Never a student's mistake. */
  noteMoment(text) {
    const t = String(text || '').replace(/[[\]\n\r·]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!t) return;
    this.moments = this.moments.filter((m) => m !== t);
    this.moments.push(t);
    while (this.moments.length > MAX_MOMENTS) this.moments.shift();
  }

  /** How the teacher sounds (from the voice or the words): 'hurry', 'relaxed', 'tense', 'scolding' or ''. */
  noteMood(mood, at = this.now()) {
    this.mood = ['hurry', 'relaxed', 'tense', 'scolding'].includes(mood) ? mood : '';
    this.moodAt = at;
  }

  /** 'hurry' when three asks came within 45 seconds; otherwise the last mood heard (for two minutes). */
  tempo(at = this.now()) {
    const recent = this.asks.filter((t) => at - t <= HURRY_WINDOW_MS);
    if (recent.length >= 3) return 'hurry';
    return this.mood && at - this.moodAt <= 120_000 ? this.mood : '';
  }

  humorLeft() {
    return Math.max(0, HUMOR_BUDGET[this.humor] - this.jokes);
  }

  /** Which openers Khalfoun used most recently (the last four, newest last). */
  recentOpeners() {
    return [...new Set(this.openers.slice(-4))];
  }

  /** The «[الجو: …]» text (without brackets), at most 250 characters. */
  line(at = this.now()) {
    const parts = [dayPart(new Date(at))];
    if (this.lessonAt) {
      const phase = periodPhase((at - this.lessonAt) / 60_000);
      if (phase) parts.push(phase);
    }
    const t = this.tempo(at);
    const label = { hurry: 'مستعجل', relaxed: 'رايق', tense: 'متوتر', scolding: 'يعاتب الصف' }[t];
    if (label) parts.push(label);
    // 5.5: the teacher's humour choice rides here (not in the standing instructions)
    if (this.humor === 0) parts.push('الضحك: هادئ');
    else if (this.humor === 2) parts.push('المعلم يحب الضحك');
    parts.push(`ميزانية الضحك ${this.humorLeft()}`);
    const o = this.recentOpeners();
    if (o.length) parts.push(`بدايات استعملتها توها: ${o.join('، ')}`);
    if (this.moments.length) parts.push(`لحظات الحصة: ${this.moments.slice(-3).join('؛ ')}`);
    let s = parts.join(' · ');
    if (s.length > 250) s = s.slice(0, 249) + '…';
    return s;
  }
}

/** Words that tell how the teacher sounds, read from the sentence itself (a cheap hint; voice can add more). */
export function moodOf(text) {
  const t = String(text || '');
  if (/(بسرعه|بسرعة|بسرعة|يلا يلا|استعجل|ما عندي وقت|خلصني)/.test(t)) return 'hurry';
  if (/(يا الله|علّق|علق|خربت|خربان|ما يشتغل|ليش ما)/.test(t)) return 'tense';
  if (/(اسكتوا|هدوء|خلاص يا|انتبهوا|كم مره قلت|كم مرة قلت)/.test(t)) return 'scolding';
  if (/(هههه|😂|تتفلسف|يا خلفون يا)/.test(t)) return 'relaxed';
  return '';
}

const PRAISE_SIGNS = new Set(['correct', 'excellent', 'great', 'well_done', 'genius', 'hundred', 'fire', 'star', 'trophy', 'medal', 'crown', 'level_up', 'wow']);

/** A moment worth remembering from a praise sign with a student's name; null for anything else (never a mistake). */
export function momentFromSign(input) {
  if (!input || !PRAISE_SIGNS.has(input.name)) return null;
  const t = String(input.text || '').replace(/\s+/g, ' ').trim();
  return t ? `انمدح: ${t.slice(0, 40)}` : null;
}

/** What Khalfoun says after doing a habit at once: varied, and not an opener he used just now. */
export const DONE_LINES = ['[happy] تم.', '[happy] حاضر، تم.', '[proud] سويتها.', '[happy] جاهز.', '[calm] خلاص.', '[happy] هذا هو.', '[proud] تمام، شوفوا.', '[happy] أبشر.'];
export function doneLine(recent = [], rnd = Math.random) {
  const used = new Set(recent);
  const fresh = DONE_LINES.filter((l) => !used.has(openerOf(l)));
  const pool = fresh.length ? fresh : DONE_LINES;
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
}
