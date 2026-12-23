// 5.17 «صوت كأنه إنسان»: Audar's own cloud service, the same maker as the Audar voice he already
// likes, with its larger models and voices of its own (one of them Omani). A new account comes with
// free credit; nothing is charged unless a card is added (at zero credit the service answers 402 and
// Khalfoun goes on in his voice on this PC). The key is the teacher's own, kept in secrets.js.
// Also here: the small speaking marks Audar understands ([laughs], [excited], [curious]), chosen
// from the feeling on his face and the sentence itself, sparingly and never in a sacred or sad line.
// Pure helpers: no requests, tested in tests/human-voice-517.test.js.

import { mood } from './alive/sense.js';
import { AUDAR_REF_TEXT } from './audar-voice.js';

export const AUDAR_API = 'https://api.audarai.com/v1';
/** What his secret key looks like. */
export const AUDAR_KEY_RE = /^ak_[A-Za-z0-9_-]{16,200}$/;

/**
 * The voices offered here, by the name the service knows (men first: he is a boy). «own» is
 * Khalfoun's own voice, the one the Audar on his PC copied and the teacher liked: a short sample of
 * it (made by a machine, nobody's recording) is added once to the teacher's account, private to it.
 */
export const AUDAR_CLOUD_VOICES = Object.freeze([
  Object.freeze({ id: 'Khalfoon', label: 'خلفون نفسه ★', own: true }),
  Object.freeze({ id: 'Fahad', label: 'فهد (خليجي، حيوي)' }),
  Object.freeze({ id: 'Zain', label: 'زين (إماراتي)' }),
  Object.freeze({ id: 'Rashid', label: 'راشد (إماراتي)' }),
  Object.freeze({ id: 'Saeed', label: 'سعيد (إماراتي)' }),
  Object.freeze({ id: 'Turki', label: 'تركي (سعودي)' }),
  Object.freeze({ id: 'Aisha', label: 'عائشة (عُمانية)' }),
  Object.freeze({ id: 'Maitha', label: 'ميثاء (خليجية)' }),
  Object.freeze({ id: 'Fatima', label: 'فاطمة (خليجية)' }),
]);
export const AUDAR_CLOUD_VOICE_IDS = Object.freeze(AUDAR_CLOUD_VOICES.map((v) => v.id));
export const audarCloudVoice = (id) => (AUDAR_CLOUD_VOICE_IDS.includes(id) ? id : AUDAR_CLOUD_VOICE_IDS[0]);
/** The sample his own voice in the cloud is made from (assets/voice), and exactly what it says. */
export const AUDAR_OWN_SAMPLE = Object.freeze({ voice: 'Khalfoon', file: 'khalfoon.wav', text: AUDAR_REF_TEXT });

/** The models, the most natural first; a slow answer steps down one (see createPace). */
export const AUDAR_CLOUD_MODELS = Object.freeze(['Audar-TTS-v1.2-Pro', 'Audar-TTS-v1.2-Turbo', 'Audar-TTS-v1.2-Flash']);

/**
 * Which model to ask: the most natural one while it answers in good time. Two slow answers in a
 * row (a sentence waited longer than `slowMs`) and the next lighter model takes over until
 * Khalfoun is opened again: in class, a voice that comes late is worse than a slightly plainer one.
 */
export function createPace({ models = AUDAR_CLOUD_MODELS, slowMs = 3500 } = {}) {
  let at = 0; let slow = 0;
  return {
    model: () => models[at],
    /** @returns {boolean} true when it stepped down just now */
    took(ms) {
      slow = Number(ms) > slowMs ? slow + 1 : 0;
      if (slow < 2 || at >= models.length - 1) return false;
      at += 1; slow = 0;
      return true;
    },
  };
}

// ---------------------------------------------------------------- how a line is said

const PRAISE = /(ممتاز|احسنت|أحسنت|الله عليك|كفو|برافو|مبروك|صفقوا|عاش|بطل|رائع)/;
const LAUGH = /ه{4,}|(?<![ء-ي])(?:هه+|ضحكتني|أضحك|اضحك)(?![ء-ي])/;
// everyday words of praise and hope that carry the holy name: they are not a sacred text
const DAILY = /(?:ما شاء |إن شاء |ان شاء |و|يا ?)الله|الله (?:عليك(?:م)?|يعطيك(?:م)? العافية|يسلمك)/g;
const SUM = /(يساوي|تساوي|زائد|ناقص|ضرب|على اثنين)|(?<![ء-ي])(سين|صاد)(?![ء-ي])/;
export const AUDAR_TAGS = Object.freeze(['laughs', 'excited', 'curious']);

/**
 * The one speaking mark a line gets, or ''. A person does not laugh or shout in every sentence, so
 * most lines get none: the voice reads the words' own tone. Never in a sacred or sad line, never in
 * a line that states a sum (the class needs it plain).
 * @param {string} line the prepared line
 * @param {string} [emotion] the feeling on his face (core/emotions)
 */
export function audarTag(line, emotion = '') {
  const t = String(line || '').replace(/[ً-ْٰـ]/g, '');
  if (!t.trim() || mood(t.replace(DAILY, ' '))) return '';
  if (emotion === 'laughing' || LAUGH.test(t)) return 'laughs';
  if (SUM.test(t)) return '';
  const glad = ['excited', 'proud', 'amazed', 'surprised'].includes(emotion);
  if (/!/.test(t) && (glad || PRAISE.test(t))) return 'excited';
  if (/؟\s*$/.test(t) && ['curious', 'confused', 'surprised'].includes(emotion)) return 'curious';
  return '';
}

/** The line with its mark in front, as Audar reads it. */
export function audarLine(line, emotion = '') {
  const tag = audarTag(line, emotion);
  return tag ? `[${tag}] ${line}` : String(line || '');
}

/** His speed choice as the service's speed: only a real choice changes it (a stretched voice sounds less human). */
export const audarSpeed = (rate) => (Number(rate) <= -10 ? 0.92 : Number(rate) >= 5 ? 1.06 : 1);

// ---------------------------------------------------------------- what the settings say

/** What is left of the credit, from the service's answer (with or without its envelope). */
export function readBalance(json) {
  const d = json && typeof json === 'object' ? (json.data && typeof json.data === 'object' ? json.data : json) : {};
  const n = Number(d.balance);
  return Number.isFinite(n) ? { left: Math.max(0, n - (Number(d.reserved) || 0)), currency: String(d.currency || 'USD').slice(0, 4) } : null;
}

const PRICE = { 'Audar-TTS-v1.2-Pro': 0.025, 'Audar-TTS-v1.2-Turbo': 0.018, 'Audar-TTS-v1.2-Flash': 0.012 }; // dollars a 1,000 letters, their price page, December 2026
/** The credit in words he can use: how many hours of talking are left (about 13 letters a second). */
export function creditLine(balance, model = AUDAR_CLOUD_MODELS[0]) {
  if (!balance) return '';
  const hours = (balance.left / (PRICE[model] || PRICE[AUDAR_CLOUD_MODELS[0]])) * 1000 / 13 / 3600;
  const left = `${Math.round(balance.left * 100) / 100} ${balance.currency === 'USD' ? 'دولار' : balance.currency}`;
  if (balance.left <= 0) return 'خلص الرصيد المجاني، فخلفون يتكلم بصوت عبدالله.';
  return `باقي من الرصيد المجاني ${left}، تكفي حوالي ${hours >= 1 ? `${Math.round(hours)} ساعة كلام` : 'أقل من ساعة كلام'}.`;
}

export const AUDAR_CLOUD_ERRORS = Object.freeze({
  bad_key: 'المفتاح ما اشتغل. انسخه مرة ثانية من صفحة المفاتيح.',
  no_credit: 'خلص الرصيد المجاني.',
  no_voice: 'الخدمة ما تعرف هذا الصوت.',
  offline: 'ما فيه إنترنت.', timeout: 'الخدمة تأخرت.', quota: 'طلبات كثيرة مرة وحدة، جرّب بعد شوي.',
});

/** The steps beside the button: the account and its terms are his own to open and accept. */
export const AUDAR_CLOUD_STEPS = Object.freeze([
  'ادخل بحساب Google، أو اضغط «Create account» وسوّ حساب مجاني. صفحة أسعارهم تقول إن لكل حساب ١٠٠ دولار رصيد تجربة. لا تضيف بطاقة، فما ينسحب منك شي.',
  'افتح «API & Usage» ثم «API Keys» واضغط «Create API Key»، وخلّ النوع «secret».',
  'انسخ المفتاح (يبدأ بـ ak_). أنا ألقطه لحالي وأحفظه مشفّر، ويصير «Audar السحابي» خيار في «صوته».',
  'لو قال لك الموقع «waitlist»، حسابك ينتظر موافقتهم. ولو طوّلت وما لقطت المفتاح، اضغط الزر مرة ثانية وانسخه من جديد.',
]);
