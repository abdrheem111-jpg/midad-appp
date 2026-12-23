// Khalfoon 5.17: the natural Omani voices Microsoft Edge gives web pages, for his online voice
// (main/voice/edge-voice.js). The ids are Azure's (the same two voices). `names`: Edge writes the name
// in Arabic or in English letters, depending on the computer. `rate`: 1 is how the teacher heard and
// picked عبدالله. Slower (0.95, 0.9, 0.85), vowel marks and more punctuation were measured on 20 class sentences: none
// made him clearer (about 11 letters of 100 misheard each way; his ح is the voice's own), so he is left as he is.
export const EDGE_VOICES = Object.freeze([
  { id: 'ar-OM-AbdullahNeural', lang: 'ar-OM', names: ['عبدالله', 'عبد الله', 'Abdullah'], rate: 1 },
  { id: 'ar-OM-AyshaNeural', lang: 'ar-OM', names: ['عائشة', 'Aysha'], rate: 1 },
].map((v) => Object.freeze({ ...v, names: Object.freeze(v.names) })));

/** The voice of an id (Abdullah for anything else). */
export function edgeVoice(id) { return EDGE_VOICES.find((v) => v.id === id) || EDGE_VOICES[0]; }

/** His pace setting (−14…6, −5 «هادئ» is the usual) as Edge's speed: the usual is the voice's own pace. */
export function edgeRate(voiceRate = -5) {
  const r = Number.isFinite(Number(voiceRate)) ? Number(voiceRate) : -5;
  return Math.min(1.3, Math.max(0.75, 1 + (r + 5) / 100));
}
