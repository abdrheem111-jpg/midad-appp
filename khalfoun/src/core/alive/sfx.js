// Khalfoun 5.13 «خلفون حي»: the little sounds of the living stage: a knock, a slide, a stamp. Pure
// data in the same form as renderer/sounds.js (a short list of tones), so there are no audio files.
// noise + band: a breath of noise around that pitch, which is what cloth, chalk and dust sound like.

const tone = (t, dur, freq, o = {}) => ({ t, dur, freq, freqEnd: o.to ?? freq, type: o.type || 'sine', gain: o.gain ?? 0.2, noise: false });
const air = (t, dur, band, gain, to = band) => ({ t, dur, freq: 0, freqEnd: 0, type: 'sine', gain, noise: true, band, bandEnd: to });
const many = (n, step, f) => Array.from({ length: n }, (_, i) => f(i * step, i));

const PLANS = {
  step: [tone(0, 0.05, 150, { to: 90, gain: 0.1 }), air(0, 0.04, 900, 0.05)],
  tip: [air(0, 0.03, 1600, 0.03)],
  tap: [tone(0, 0.035, 900, { to: 700, gain: 0.1 })],
  grab: [air(0, 0.06, 700, 0.12), tone(0, 0.05, 240, { to: 320, gain: 0.08 })],
  place: [tone(0, 0.09, 220, { to: 130, gain: 0.2 }), air(0, 0.05, 1200, 0.06)],
  slam: [tone(0, 0.2, 130, { to: 52, gain: 0.36 }), air(0, 0.14, 500, 0.2)],
  thud: [tone(0, 0.18, 120, { to: 55, gain: 0.32 }), air(0, 0.1, 400, 0.12)],
  land: [tone(0, 0.13, 140, { to: 70, gain: 0.24 }), air(0, 0.08, 700, 0.09)],
  jump: [tone(0, 0.2, 240, { to: 520, type: 'triangle', gain: 0.14 })],
  pop: [tone(0, 0.07, 620, { to: 1050, gain: 0.15 })],
  ding: [tone(0, 0.5, 1046, { gain: 0.14 }), tone(0.01, 0.35, 2093, { gain: 0.05 })],
  whoosh: [air(0, 0.24, 500, 0.12, 2200)],
  drag: [air(0, 0.34, 260, 0.14, 420), air(0.12, 0.2, 520, 0.06)],
  slide: [air(0, 0.26, 900, 0.09, 500)],
  creak: [...many(4, 0.055, (t, i) => tone(t, 0.045, 190 + i * 22, { to: 240 + i * 26, type: 'sawtooth', gain: 0.045 }))],
  crack: [air(0, 0.03, 2600, 0.24), tone(0.015, 0.06, 420, { to: 180, type: 'square', gain: 0.08 })],
  pour: [...many(6, 0.05, (t, i) => tone(t, 0.06, 520 + ((i * 137) % 240), { to: 760 + ((i * 91) % 200), gain: 0.05 })), air(0, 0.32, 1800, 0.03)],
  knock: [tone(0, 0.06, 330, { to: 250, gain: 0.24 }), air(0, 0.02, 1500, 0.08)],
  hollow: [tone(0, 0.2, 170, { to: 150, gain: 0.3 }), tone(0, 0.12, 340, { gain: 0.1 })],
  scratch: [...many(3, 0.07, (t) => air(t, 0.05, 2400, 0.05))],
  dust: [air(0, 0.2, 1500, 0.06, 700)],
  cloth: [air(0, 0.14, 1100, 0.07, 600)],
  ahem: [tone(0, 0.09, 200, { to: 170, type: 'triangle', gain: 0.14 }), tone(0.13, 0.15, 215, { to: 150, type: 'triangle', gain: 0.15 })],
  whistle: [tone(0, 0.16, 1250, { to: 1650, gain: 0.08 }), tone(0.2, 0.22, 1550, { to: 1150, gain: 0.08 })],
  trip: [tone(0, 0.16, 420, { to: 180, type: 'triangle', gain: 0.16 }), tone(0.16, 0.16, 130, { to: 60, gain: 0.26 })],
  heave: [tone(0, 0.26, 130, { to: 190, type: 'triangle', gain: 0.12 })],
};
export const SFX_NAMES = Object.freeze(Object.keys(PLANS));
export const sfxPlan = (name) => PLANS[name] || [];
