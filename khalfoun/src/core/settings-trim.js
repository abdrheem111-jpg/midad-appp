// Khalfoon 5.8 «إعدادات أبسط»: the teacher keeps two voices only, Azure's Omani voices and Audar,
// and the settings show nothing he does not use. The other voice services stay in the code as
// quiet fallbacks (no internet, no key): his offline voice is also the sample Audar copies.

/** The voice services the settings offer (main/voice/providers.js keeps the rest as fallbacks). */
export const SETTINGS_VOICE_PROVIDERS = Object.freeze(['azure', 'audar']);

/** Azure's two Omani voices, the only Azure voices offered. */
export const OMANI_VOICES = Object.freeze([
  Object.freeze({ id: 'ar-OM-AbdullahNeural', label: 'عبدالله (عُماني) ★' }),
  Object.freeze({ id: 'ar-OM-AyshaNeural', label: 'عائشة (عُمانية)' }),
]);
export const OMANI_VOICE_IDS = Object.freeze(OMANI_VOICES.map((v) => v.id));

/** Raised when the clean-up below changes; each version runs once on his saved settings. */
export const SETTINGS_TRIM_VERSION = 1;

/** The service the settings show for a saved one: Audar stays Audar, anything else is Azure. */
export function settingsVoice(provider) {
  return provider === 'audar' ? 'audar' : 'azure';
}

/** The Azure voice the settings show for a saved one (a removed voice shows as Abdullah). */
export function omaniVoice(name) {
  return OMANI_VOICE_IDS.includes(name) ? name : OMANI_VOICE_IDS[0];
}

/**
 * Once, on his saved settings: a removed voice service moves to Azure (with no Azure key the
 * router still speaks in his offline voice, as «auto» did), a removed Azure voice to Abdullah,
 * and «صوتي» (his own recorded voice, now out of the settings) is switched off.
 * @param {object} s the saved settings
 * @returns {object|null} the change to save, or null when there is nothing to do
 */
export function trimSettings(s = {}) {
  if ((Number(s.settingsTrim) || 0) >= SETTINGS_TRIM_VERSION) return null;
  return {
    settingsTrim: SETTINGS_TRIM_VERSION,
    voiceProvider: settingsVoice(s.voiceProvider),
    voiceName: omaniVoice(s.voiceName),
    myVoice: false,
  };
}
