// 3.31 «حارس الجد»: when the moment is serious, Khalfoun does not joke — enforced here in code,
// not only asked of Claude in words (a model can forget). While a serious reason holds, playful
// feelings play as calm, laughing emoji and «ههه» are taken out of what he says, and playful
// screen effects and celebrations are not played.

const RELIGIOUS = /(?:تربي[هة]\s*اسلامي[هة]|التربي[هة]\s*الاسلامي[هة]|اسلامي[هة]|قران|القران|تلاو[هة]|تجويد|حديث|فقه|عقيد[هة]|سير[هة]|دين)/;
const WRONG_MS = 60_000;

/** Feelings that would read as a joke; in a serious moment they become «calm». */
export const PLAYFUL_FEELINGS = new Set(['laughing', 'excited', 'love', 'shy', 'surprised']);
/** Screen effects that are play, not explanation. */
export const PLAYFUL_EFFECTS = new Set(['crumple', 'pop', 'shatter', 'confetti', 'balloons', 'fireworks', 'party', 'shake', 'wobble']);

const flat = (s) => String(s || '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ً-ْ]/g, '');

/**
 * Why this moment is serious, in Arabic for the log and the «[الجو]» line; '' when it is not.
 * @param {{manual?: boolean, subject?: string, quizOn?: boolean, wrongAt?: number, now?: number}} s
 */
export function seriousReason(s = {}) {
  const now = Number.isFinite(s.now) ? s.now : Date.now();
  if (s.manual) return 'المعلم طلب وضع جاد';
  if (RELIGIOUS.test(flat(s.subject))) return 'حصة تربية إسلامية';
  if (s.quizOn) return 'مسابقة شغالة';
  if (Number.isFinite(s.wrongAt) && s.wrongAt > 0 && now - s.wrongAt >= 0 && now - s.wrongAt < WRONG_MS) return 'طالب غلط قبل شوي';
  return '';
}

/** The feeling to play: a playful one becomes calm in a serious moment. */
export function calmFeeling(feeling, serious) {
  return serious && PLAYFUL_FEELINGS.has(feeling) ? 'calm' : feeling;
}

const LAUGH_EMOJI = /[\u{1F602}\u{1F923}\u{1F606}\u{1F605}\u{1F61C}\u{1F61D}\u{1F61B}\u{1F639}\u{1F92A}\u{1F973}\u{1F389}\u{1F38A}\u{1F388}]\u{FE0F}?/gu;
/** What he says, without laughter: «ههههه»، «😂»، «[laughing]». Other words are kept as written. */
export function calmText(text, serious) {
  if (!serious) return String(text ?? '');
  return String(text ?? '')
    .replace(/\[(?:laughing|excited)\]\s*/gi, '[calm] ')
    .replace(LAUGH_EMOJI, '')
    .replace(/(?<![\p{L}])(?:ه{3,}|هاها+|هه{2,}|lol+|haha+)(?![\p{L}])/giu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Whether a screen effect may play: celebrations and playful effects wait for a lighter moment. */
export function allowEffect(p, serious) {
  if (!serious || !p) return true;
  if (p.op === 'celebrate') return false;
  return !PLAYFUL_EFFECTS.has(String(p.effect || ''));
}

/** «وضع جاد» / «خلك جاد» on, «رجع المزح» off; null for any other sentence. */
export function seriousCommand(text) {
  const t = flat(text).replace(/[!؟?.،,]/g, '').replace(/\s+/g, ' ').trim().replace(/^يا خلفون\s*/, '');
  if (/^(?:وضع (?:جاد|الجد)|خلك جاد|بدون مزح|لا تمزح|جد الحين)$/.test(t)) return true;
  if (/^(?:رجع المزح|ارجع للمزح|خلاص الجد|وقف الوضع الجاد|عادي امزح|تقدر تمزح)$/.test(t)) return false;
  return null;
}
