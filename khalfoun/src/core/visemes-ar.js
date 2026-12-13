// Khalfoun 3.13: mouth shapes from the words themselves, for every voice (the cloud voices, his
// own «صوتي» library and the Windows voice). The text he is saying becomes a timed track of the
// five VRM mouth shapes (aa ih ou ee oh), with closed lips for م ب ف and silence at pauses, then
// stretched to the real length of the audio. The page blends it with the loudness, so the mouth
// closes whenever the sound does.
//
// Azure's REST speech API returns audio only (viseme events need its Speech SDK), so the text
// track is used for Azure as well. Pure: no timers, no audio.

const W = (o = {}) => ({ aa: 0, ih: 0, ou: 0, ee: 0, oh: 0, ...o });

/** The mouth shapes the track uses. */
export const VISEMES = Object.freeze({
  closed: W(),
  aa: W({ aa: 0.85 }),
  ih: W({ ih: 0.65 }),
  ou: W({ ou: 0.7, oh: 0.2 }),
  ee: W({ ee: 0.6, ih: 0.3 }),
  oh: W({ oh: 0.75 }),
  back: W({ aa: 0.45 }),
  dental: W({ ih: 0.45, aa: 0.2 }),
  emphatic: W({ oh: 0.35, aa: 0.35 }),
  hush: W({ ou: 0.3, ih: 0.35 }),
  gap: W({ aa: 0.1 }),
});

// letter → [shape, length in units]; long vowels are longer, the lips meet briefly
const LETTERS = {};
const put = (chars, shape, len) => { for (const c of chars) LETTERS[c] = [shape, len]; };
put('بمپفڤ', 'closed', 0.8);
put('و', 'ou', 1.2);
put('اآأإىٱ', 'aa', 1.3);
put('ي', 'ee', 1.2);
put('ةهحعغخقكءئؤگ', 'back', 1);
put('صضطظ', 'emphatic', 1);
put('شجچ', 'hush', 1);
put('تثدذرزسلن', 'dental', 1);
// short vowel marks (Claude writes tashkeel for a correct reading)
put('ًَ', 'aa', 0.6); // fatha, tanween fath
put('ٍِ', 'ih', 0.6); // kasra, tanween kasr
put('ٌُ', 'ou', 0.6); // damma, tanween damm
// Latin letters (names, English words)
put('aA', 'aa', 1.2); put('eE', 'ee', 1.1); put('iI', 'ih', 1.1); put('oO', 'oh', 1.2); put('uU', 'ou', 1.2);
put('yY', 'ee', 0.9); put('mMbBpPfFvV', 'closed', 0.8); put('wW', 'ou', 0.9);
put('0123456789٠١٢٣٤٥٦٧٨٩', 'dental', 1);

const SHORT_PAUSE = new Set(['،', ',', '؛', ';', ':']);
const LONG_PAUSE = new Set(['.', '!', '?', '؟', '…', '\n']);
const SHADDA = 'ّ';
const LATIN_CONSONANT = /[A-Za-z]/;

/**
 * A timed track for a line of speech.
 * @param {string} text the words as sent to the voice
 * @param {number} duration seconds of the real audio
 * @returns {{t: number, d: number, w: object, pause?: boolean}[]}
 */
export function visemeTrack(text, duration) {
  const units = [];
  const add = (shape, len, pause = false) => {
    const last = units[units.length - 1];
    if (pause && last?.pause) { last.len = Math.max(last.len, len); return; }
    units.push({ shape, len, pause });
  };
  for (const ch of String(text || '')) {
    if (ch === SHADDA) { const last = units[units.length - 1]; if (last && !last.pause) last.len += 0.5; continue; }
    if (LONG_PAUSE.has(ch)) { if (units.length) add('closed', 3, true); continue; }
    if (SHORT_PAUSE.has(ch)) { if (units.length) add('closed', 1.5, true); continue; }
    if (/\s/.test(ch)) { const last = units[units.length - 1]; if (last && !last.pause && last.shape !== 'gap') add('gap', 0.3); continue; }
    const l = LETTERS[ch] || (LATIN_CONSONANT.test(ch) ? ['dental', 0.9] : null);
    if (l) add(l[0], l[1]);
  }
  while (units.length && (units[units.length - 1].pause || units[units.length - 1].shape === 'gap')) units.pop();
  const total = units.reduce((s, u) => s + u.len, 0);
  const dur = Number(duration);
  if (!total || !(dur > 0)) return [];
  const k = dur / total;
  let t = 0;
  const track = units.map((u) => {
    const seg = { t, d: u.len * k, w: VISEMES[u.shape], ...(u.pause ? { pause: true } : {}) };
    t += seg.d;
    return seg;
  });
  const last = track[track.length - 1];
  last.d = dur - last.t; // ends exactly with the audio
  return track;
}

const lerpW = (a, b, f) => W({ aa: a.aa + (b.aa - a.aa) * f, ih: a.ih + (b.ih - a.ih) * f, ou: a.ou + (b.ou - a.ou) * f, ee: a.ee + (b.ee - a.ee) * f, oh: a.oh + (b.oh - a.oh) * f });

/** The mouth at time t (seconds from the start of the track), or null outside it. */
export function visemeAt(track, t) {
  if (!track?.length || !(t >= 0)) return null;
  const end = track[track.length - 1].t + track[track.length - 1].d;
  if (t >= end) return null;
  let lo = 0; let hi = track.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (track[mid].t <= t) lo = mid; else hi = mid - 1; }
  const seg = track[lo];
  const f = seg.d > 0 ? (t - seg.t) / seg.d : 1;
  // the mouth moves into each shape during the first third of it (no snapping)
  if (lo > 0 && f < 0.35) return lerpW(track[lo - 1].w, seg.w, f / 0.35);
  return W(seg.w);
}

/** The shapes scaled by the loudness right now: silence closes the mouth. */
export function blendLoudness(w, level) {
  const L = Number(level) || 0;
  const env = L < 0.03 ? 0 : Math.min(1, 0.4 + L * 1.5);
  return W({ aa: (w?.aa || 0) * env, ih: (w?.ih || 0) * env, ou: (w?.ou || 0) * env, ee: (w?.ee || 0) * env, oh: (w?.oh || 0) * env });
}

/** About how long a voice takes to say this (for the Windows voice, which gives no audio). */
export function estimateSeconds(text) {
  let n = 0;
  for (const ch of String(text || '')) n += LETTERS[ch]?.[1] || (/\s/.test(ch) ? 0.3 : LATIN_CONSONANT.test(ch) ? 0.9 : 0);
  return n * 0.075;
}

/** The word a speech boundary event points at. */
export function wordAt(text, index, length) {
  const s = String(text || '');
  const i = Number(index) || 0;
  if (i < 0 || i >= s.length) return '';
  if (length > 0) return s.slice(i, i + length).trim();
  const rest = s.slice(i);
  return (/^\S+/.exec(rest)?.[0] || '').trim();
}

/** The pieces being played, one after another on one clock (gapless audio, or word by word). */
export class VisemePlayer {
  constructor() { this.pieces = []; }

  /** A piece of speech: its text, when it starts and how long it lasts (seconds). */
  add(text, start, duration) {
    const track = visemeTrack(text, duration);
    if (track.length) this.pieces.push({ start, end: start + duration, track });
  }

  /** 3.29: a piece whose mouth track is already timed (core/speech-timing.js timedVisemeTrack). */
  addTrack(track, start, duration) {
    if (Array.isArray(track) && track.length && duration > 0) this.pieces.push({ start, end: start + duration, track });
  }

  /** The mouth at this moment, or null when nothing is being said. */
  at(now) {
    while (this.pieces.length && this.pieces[0].end <= now) this.pieces.shift();
    const p = this.pieces.find((x) => x.start <= now && now < x.end);
    return p ? visemeAt(p.track, now - p.start) : null;
  }

  clear() { this.pieces = []; }
}
