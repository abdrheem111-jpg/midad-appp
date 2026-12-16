// Khalfoun 4.8 «صوت مثل المقطع»: one button that gives Khalfoun the voice the teacher liked in the
// clip he sent: a young Gulf (Kuwaiti) man talking to camera, natural, quick, confident and smiling,
// like a content creator chatting with friends; not a news reader and not a robot.
//
// The closest free or already-supported voices (researched 16 Dec 2026):
// - ElevenLabs «Ghawi»: a Gulf-accent male voice, «professional and dynamic» (his own key; the free
//   tier gives a few minutes a month).
// - Azure «Fahed» (ar-KW-FahedNeural): Microsoft's Kuwaiti male voice; Azure's free F0 tier is enough
//   for a classroom. Khalfoun's «حماسي» delivery and a slightly quicker pace bring it closer to the clip.
// - Gemini: a style line that asks for exactly that delivery, in the «Puck» (upbeat) voice.
// - Offline: «حماسي» on his own offline voice, so it is never silent.
// Cloning the presenter's own voice is not offered: it is a real person's voice.
//
// Pure: returns the settings patch; the page saves it with the usual calls.

export const CLIP_ELEVEN_VOICE = 'DANw8bnAVbjDEHwZIoYa'; // «Ghawi» (Gulf, male, dynamic)
export const CLIP_AZURE_VOICE = 'ar-KW-FahedNeural';
export const CLIP_GEMINI_VOICE = 'Puck';
export const CLIP_STYLE = 'اقرأ بصوت شاب خليجي حماسي وطبيعي يسولف مع ربعه، واثق ومبتسم، سريع شوي ومتحمس مثل صانع محتوى، بدون صراخ وبدون تكلّف';
export const CLIP_RATE = 4; // the teacher's pace setting (−25..15); «حماسي» adds its own lift on top

/**
 * The settings for «صوت مثل المقطع», given which keys he has.
 * @param {{azure?: boolean, eleven?: boolean, gemini?: boolean, offline?: boolean}} has
 * @returns {{settings: object, cloud: object|null, provider: string, say: string, missing: string|null}}
 */
export function clipVoicePreset(has = {}) {
  const provider = has.eleven ? 'elevenlabs' : has.azure ? 'azure' : has.gemini ? 'gemini' : 'offline';
  const settings = { voiceProvider: provider, voiceMood: 'lively', voiceRate: CLIP_RATE, voiceName: CLIP_AZURE_VOICE, geminiVoice: CLIP_GEMINI_VOICE, voiceStyle: CLIP_STYLE };
  const cloud = has.eleven ? { elevenVoice: CLIP_ELEVEN_VOICE } : null;
  const say = {
    elevenlabs: 'هلا والله! هذا صوتي الجديد الخليجي، شرايك؟ أحس إني صرت أسولف معاك أكثر.',
    azure: 'هلا والله! هذا صوت فهد الكويتي، وحطيته حماسي مثل المقطع. شرايك؟',
    gemini: 'هلا والله! هذا صوتي الحماسي الجديد، شرايك؟',
    offline: 'هلا! حطيت صوتي حماسي. ولو تبي أقرب صوت للمقطع، جيب مفتاح Azure المجاني بضغطة من الإعدادات.',
  }[provider];
  const missing = provider === 'offline' ? 'azure' : provider === 'gemini' ? 'azure' : null;
  return { settings, cloud, provider, say, missing };
}
