// Khalfoun 4.1: the teacher switches minds by voice. «خلك على شات جي بي تي», «رجع لكلود»,
// «استخدم العقل اللي على الجهاز», «خلها تلقائي», and «أي عقل تستخدم؟». Checked on the PC before
// the sentence goes to any mind (the switch itself costs nothing and needs no internet).

import { normalize } from './arabic.js';

// written in normalize() form (ة→ه, ى→ي, أ→ا)
const NAMES = [
  ['chatgpt', /(?:شات|تشات|جات)\s*(?:جي\s*بي\s*تي|gpt|جبت)|chat\s*gpt|chatgpt|\bgpt\b|جي\s*بي\s*تي|اوبن\s*اي\s*اي|openai/],
  ['claude', /كلود|كلاود|claude/],
  ['gemini', /جي?مي?ناي|جيميني|جمني|gemini/],
  ['groq', /جروك|قروك|groq/],
  ['deepseek', /دي[بب]\s*سي[كق]|ديبسي[كق]|deep\s*seek/],
  ['kimi', /كيمي|kimi|مون\s*شوت|moonshot/],
  ['local', /(?:العقل|المخ|النموذج)\s*(?:اللي|الي)?\s*(?:علي|في)\s*(?:الجهاز|اللابتوب|الكمبيوتر|الحاسوب)|(?:اللي|الي)?\s*(?:علي|في)\s*(?:الجهاز|اللابتوب)|المحلي|بدون\s*(?:نت|انترنت)|اوفلاين|offline/],
  ['auto', /تلقا(?:ئ|ي)ي(?:\s|$)|اوتوماتيك|اوتو(?:\s|$)|auto|الاسرع|(?:اللي|الي)\s*يشتغل|كلهم/],
];

const MIND_WORD = /عقل|مخ|نموذج|ذكاء/;
const SWITCH = /^(?:يا\s*خلفون\s*)?(?:خلك|خليك|خل|خلي|استخدم|استعمل|حول|حوّل|غير|بدل|رجع|ارجع|خليها|خلها|خله|فكر)(?:\s|$)/;
const ASK = /(?:اي|اي\s*واحد|وش|شو|ايش|منو|ويش)\s*(?:العقل|عقل|المخ|عقلك|مخك|الذكاء)|(?:عقلك|مخك)\s*(?:منو|وش|شو|ايش|ويش)|(?:على|علي)\s*(?:اي|وش|ويش|شو)\s*(?:عقل|مخ)\s*(?:ماشي|تشتغل|شغال)/;

/**
 * @param {string} text what the teacher said
 * @returns {{op: 'pin', brain: 'claude'|'chatgpt'|'gemini'|'groq'|'local'|'deepseek'|'kimi'|null} | {op: 'which'} | null}
 *   brain null = automatic (the fastest that can answer)
 */
export function parseBrainSwitch(text) {
  const t = normalize(String(text || '')).replace(/^يا\s*خلفون\s*/, '');
  if (!t || t.split(' ').length > 9) return null;
  if (ASK.test(t)) return { op: 'which' };
  // «شغل» also opens programs, so it switches minds only with a word about minds
  if (!SWITCH.test(t) && !(/^شغل\s/.test(t) && MIND_WORD.test(t))) return null;
  // a mind must be named, and the sentence must be about minds (not «استخدم الآلة الحاسبة»)
  for (const [id, re] of NAMES) {
    if (!re.test(t)) continue;
    // 5.6: «خل الصوت جيميناي» is about the voice, not the mind
    if (id === 'gemini' && /صوت/.test(t) && !MIND_WORD.test(t)) return null;
    if (id === 'auto') {
      // «خلها تلقائي» / «العقل التلقائي»: only with a word about minds, or very short
      if (!/عقل|مخ|ذكاء|تلقا(?:ئ|ي)ي/.test(t)) return null;
      return { op: 'pin', brain: null };
    }
    if (id === 'local' && !MIND_WORD.test(t) && !/المحلي|بدون\s*(?:نت|انترنت)|اوفلاين|offline/.test(t)
      // «خليك على الجهاز» alone is a switch; «خلي الملف على الجهاز» is not
      && !/^\S+\s+(?:اللي\s+|الي\s+)?(?:علي|في)\s+(?:الجهاز|اللابتوب)$/.test(t)) return null;
    return { op: 'pin', brain: id };
  }
  return null;
}

/** What Khalfoun says after a switch. */
export function switchLine(brain, available) {
  const NAME = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', groq: 'Groq', local: 'العقل اللي على الجهاز', deepseek: 'DeepSeek', kimi: 'Kimi' };
  if (!brain) return 'تمام، أختار الأسرع اللي يشتغل لحالي.';
  // 4.4: his own-key minds in China answer his own work only, never the pupils
  if (brain === 'gemini' && available === 'not_for_pupils') return 'Gemini ما أستخدمه والطلاب يكلموني (شروط Google). أكمل بالعقل اللي شغال.';
  if ((brain === 'deepseek' || brain === 'kimi') && available === 'not_for_pupils') return `${NAME[brain]} لشغلك أنت بس، ما أستخدمه والطلاب يكلموني. أكمل بالعقل اللي شغال.`;
  if (!available) return `${NAME[brain]} مو مربوط عندي للحين. اربطه من الإعدادات ← العقول، وأكمل الحين بالعقل اللي شغال.`;
  return `تمام، خليتها على ${NAME[brain]}. ولو تعطّل أتحول للي بعده لحالي.`;
}
