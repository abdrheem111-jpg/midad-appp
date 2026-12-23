// 5.2 «صوت Audar الخليجي»: a Gulf-Arabic voice made on this PC beside his usual offline voice
// (5.7: a normal choice, no longer a trial). The model is Audar-TTS-V1-Flash (AudarAI Open License v1.0: free, also
// for commercial use) run with llama.cpp on the CPU; its sound decoder is NeuCodec (Apache-2.0),
// which Hugging Face lets anyone download once they accept its terms with a free account and a
// read token. Accepting the terms and making the token are the teacher's own steps.
// Pure helpers here (no Electron, no files): tested in tests/release-520.test.js.

/** Where the model comes from (downloaded once, into %LOCALAPPDATA%\Khalfoun3\audar-voice). */
export const AUDAR_MODEL = {
  repo: 'audarai/Audar-TTS-V1-Flash',
  file: 'Audar-TTS-V1-Flash-Q4_K_M.gguf',
  license: 'AudarAI Open License v1.0',
  codec: 'neuphonic/neucodec',
  codecLicense: 'Apache-2.0',
  approxGB: 4, // the model, the decoder (with w2v-bert) and the Python packages together
};

/**
 * What Audar copies: a short sentence said by Khalfoun's own offline voice. Audar needs a voice
 * sample and its exact words; making the sample with his own voice keeps him sounding like himself.
 */
export const AUDAR_REF_TEXT = 'هلا والله يا شباب، أنا خلفون. اليوم بنتعلم الرياضيات سوا خطوة بخطوة، وأي سؤال عندكم قولوه بدون خوف.';

/**
 * 5.17: human-sounding samples for Audar to copy, shipped in assets/voice. Audar gives back the kind
 * of voice it is given: copying his offline (synthetic) voice kept its machine sound, so by default
 * it now copies one of these. Nobody recorded them: a voice model invented each voice from a short
 * description, so they are no real person's voice. `text` is exactly what the sample says.
 */
const SAMPLE_TEXT = 'هلا والله يا شباب! أنا خلفون. جاهزين؟ اليوم بنلعب بالأرقام، وبتشوفوا إن الرياضيات أسهل مما تتخيلون!';
export const AUDAR_SAMPLES = Object.freeze([
  Object.freeze({ id: 'young', label: 'شاب مرح ★', file: 'young.wav', text: SAMPLE_TEXT }),
  Object.freeze({ id: 'teen', label: 'شاب صغير', file: 'teen.wav', text: SAMPLE_TEXT }),
  Object.freeze({ id: 'kid', label: 'ولد', file: 'kid.wav', text: SAMPLE_TEXT }),
  Object.freeze({ id: 'calm', label: 'رجّال على مهله', file: 'calm.wav', text: SAMPLE_TEXT }),
]);
export const audarSample = (id) => AUDAR_SAMPLES.find((s) => s.id === id) || null;
/** What Audar copies for a saved choice: one of the samples, or (kept from before) an offline voice. */
export function audarCopies(saved, offlineIds = []) {
  return audarSample(saved) || offlineIds.includes(saved) ? saved : AUDAR_SAMPLES[0].id;
}

/** The two pages he opens for the free token: the decoder's terms, then a new read token. */
export const HF_PAGES = {
  terms: 'https://huggingface.co/neuphonic/neucodec',
  token: 'https://huggingface.co/settings/tokens/new?tokenType=read',
};

/** The steps shown beside the button (Omani, short). */
export const HF_STEPS = [
  'سوّ حساب مجاني في Hugging Face أو ادخل لحسابك.',
  'في صفحة NeuCodec اقرأ الشروط، وإذا وافقت عليها اضغط زر الموافقة.',
  'في صفحة المفاتيح اختار Read وسمّه خلفون واضغط Create، وبعدين انسخ المفتاح.',
  'أنا ألقط المفتاح لحالي أول ما تنسخه.',
];

/** A Hugging Face token in what he copied (null when there is none, or it is what was there before). */
export function catchHfToken(text, before = '') {
  const clean = (s) => String(s || '').trim();
  if (clean(text) === clean(before)) return null;
  const m = /\bhf_[A-Za-z0-9]{30,60}\b/.exec(String(text || ''));
  return m ? m[0] : null;
}

/** Speech is about 50 sound codes a second; the longest a sentence may be before Audar is asked. */
export const AUDAR_MAX_CHARS = 260;
/** How long one sentence may take before his usual voice says it instead (seconds). */
export function audarTimeoutMs(text) {
  const letters = [...String(text || '')].filter((c) => /\p{L}/u.test(c)).length;
  const audioS = Math.max(1, letters / 12.5);
  return Math.round(Math.min(90, Math.max(20, audioS * 4)) * 1000);
}

/** The speed he sees after a sample: how many seconds of work per second of speech. */
export function speedNote(audioS, tookS) {
  const a = Number(audioS); const t = Number(tookS);
  if (!(a > 0) || !(t >= 0)) return '';
  const rtf = t / a;
  const r = Math.round(rtf * 10) / 10;
  if (rtf <= 0.8) return `سريع على جهازك: ثانية الكلام تاخذ ${r} ثانية.`;
  if (rtf <= 1.5) return `مقبول على جهازك: ثانية الكلام تاخذ ${r} ثانية، يمكن يتأخر شوي في الجمل الطويلة.`;
  return `بطيء على جهازك: ثانية الكلام تاخذ ${r} ثانية. الجمل اللي يقولها كثير يجهزها من قبل، واللي يتأخر يقوله خلفون بصوته العادي.`;
}

/** One status line for settings. */
export function audarStatusText(st = {}) {
  if (st.unsupported) return 'صوت Audar يشتغل على ويندوز بس.';
  if (st.installing) return `جاري التركيب: ${INSTALL_STEPS[st.step] || 'يبدأ'}…`;
  if (st.error && !st.installed) return `ما كمل التركيب: ${INSTALL_ERRORS[st.error] || st.error}`;
  if (!st.installed) return st.hf ? 'المفتاح محفوظ. اضغط «ركّب صوت Audar».' : 'يحتاج مفتاح Hugging Face مجاني أول، بعدين التركيب (حوالي ٤ جيجا مرة وحدة).';
  if (st.warming) return 'مركّب. يجهّز المحرك الحين…';
  if (st.error) return `مركّب، بس آخر جملة ما زبطت (${String(st.error).slice(0, 60)}). خلفون قالها بصوته العادي.`;
  return st.speed ? `مركّب وجاهز. ${st.speed}` : 'مركّب وجاهز. اضغط «اسمعه» تجرّبه.';
}

export const INSTALL_STEPS = {
  start: 'يبدأ', python: 'يجهّز بايثون', packages: 'ينزّل المكتبات', model: 'ينزّل نموذج Audar', codec: 'ينزّل مفكك الصوت', check: 'يتأكد',
};
export const INSTALL_ERRORS = {
  no_python: 'ما لقيت بايثون، وما قدرت أركّبه.',
  packages: 'ما قدرت أنزّل المكتبات. تأكد من الإنترنت وجرّب مرة ثانية.',
  model: 'ما قدرت أنزّل نموذج Audar.',
  codec: 'Hugging Face ما سمح بتنزيل مفكك الصوت. تأكد إنك وافقت على شروط NeuCodec وإن المفتاح Read.',
  no_token: 'يحتاج مفتاح Hugging Face أول.',
  unsupported: 'يشتغل على ويندوز بس.',
};
