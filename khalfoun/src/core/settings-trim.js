// Khalfoon 5.8 «إعدادات أبسط»: the teacher keeps a few voices only, and the settings show nothing he does not use. The other voice services stay in the code as
// quiet fallbacks (no internet, no key): his offline voice is also the sample Audar copies.

/**
 * 5.17: the voices the settings offer: عبدالله online (edge: Microsoft Edge's own, no key), his own
 * voice of before (offline, no internet) and Audar. main/voice/providers.js keeps the rest as fallbacks.
 */
export const SETTINGS_VOICE_PROVIDERS = Object.freeze(['edge', 'offline', 'audar']);

/** 5.17: the voice he starts with («edge» or «offline»). This one line changes the default. */
export const DEFAULT_VOICE = 'edge';

/** The two Omani voices (Microsoft's: through his Edge with no key, or through Azure with his key). */
export const OMANI_VOICES = Object.freeze([
  Object.freeze({ id: 'ar-OM-AbdullahNeural', label: 'عبدالله (عُماني) ★' }),
  Object.freeze({ id: 'ar-OM-AyshaNeural', label: 'عائشة (عُمانية)' }),
]);
export const OMANI_VOICE_IDS = Object.freeze(OMANI_VOICES.map((v) => v.id));

/** Raised when the clean-up below changes; each version runs once on his saved settings. */
export const SETTINGS_TRIM_VERSION = 2; // 5.17: once more, for the online voice

/** The service the settings show for a saved one; a removed service (Azure with its key, «auto»…) shows as the default. */
export function settingsVoice(provider) {
  return SETTINGS_VOICE_PROVIDERS.includes(provider) ? provider : DEFAULT_VOICE;
}

/** The Azure voice the settings show for a saved one (a removed voice shows as Abdullah). */
export function omaniVoice(name) {
  return OMANI_VOICE_IDS.includes(name) ? name : OMANI_VOICE_IDS[0];
}

/**
 * Once after each change of the list above, on his saved settings: he starts on the default voice
 * (5.17: he asked for a human voice online in place of Audar on his PC, which came late), a removed
 * Azure voice becomes Abdullah, and «صوتي» (his own recorded voice, out of the settings since 5.8) is off.
 * What he chooses afterwards is his.
 * @param {object} s the saved settings
 * @returns {object|null} the change to save, or null when there is nothing to do
 */
export function trimSettings(s = {}) {
  if ((Number(s.settingsTrim) || 0) >= SETTINGS_TRIM_VERSION) return null;
  return {
    settingsTrim: SETTINGS_TRIM_VERSION,
    voiceProvider: DEFAULT_VOICE,
    voiceName: omaniVoice(s.voiceName),
    myVoice: false,
  };
}
