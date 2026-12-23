// Khalfoon 5.17: the natural Arabic voices Microsoft Edge gives web pages, for his online voice
// (main/voice/edge-voice.js). The first is the one he starts with. `names`: Edge writes the name in
// Arabic or in English letters, depending on the computer. `rate`: the pace that suits a class.
export const EDGE_VOICES = Object.freeze([
  { id: 'hamdan', lang: 'ar-AE', names: ['حمدان', 'Hamdan'], label: 'حمدان (إماراتي) ★', rate: 1.12 },
  { id: 'hamed', lang: 'ar-SA', names: ['حامد', 'Hamed'], label: 'حامد (سعودي)', rate: 1.1 },
  { id: 'fahed', lang: 'ar-KW', names: ['فهد', 'Fahed'], label: 'فهد (كويتي)', rate: 1.12 },
  { id: 'moaz', lang: 'ar-QA', names: ['معاذ', 'Moaz'], label: 'معاذ (قطري)', rate: 1.12 },
  { id: 'abdullah', lang: 'ar-OM', names: ['عبدالله', 'عبد الله', 'Abdullah'], label: 'عبدالله (عُماني)', rate: 1 },
  { id: 'aysha', lang: 'ar-OM', names: ['عائشة', 'Aysha'], label: 'عائشة (عُمانية)', rate: 1 },
].map((v) => Object.freeze({ ...v, names: Object.freeze(v.names) })));
export const EDGE_VOICE_IDS = Object.freeze(EDGE_VOICES.map((v) => v.id));

/** The voice of an id (the first for anything else). */
export function edgeVoice(id) { return EDGE_VOICES.find((v) => v.id === id) || EDGE_VOICES[0]; }
