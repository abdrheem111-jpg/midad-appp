// How Khalfoun's voice sounds (3.19): soft, warm and natural, like a kind Omani teacher.
//   • a voice style the teacher picks: هادئ (calm, the default), حماسي (lively), قصصي (story);
//   • per sentence: a little slower than the voice's own pace, a short natural pause at «،» and
//     between sentences (longer after a long sentence), a rising end for a yes/no question
//     (an Arabic «كيف/ليش» question falls, so it only gets a lighter lift), a lift for «!»,
//     and a gentle stress on the key words («مهم», «انتبهوا», the answer after «يساوي»);
//   • the feeling on his face colours the sentence (bright, warm, soft, curious).
// Azure gets SSML (prosody rate/pitch/contour and breaks: supported for neural voices; Azure's
// <emphasis> and speaking styles are not offered for Arabic voices, so stress is a small local
// prosody change). Gemini gets a short natural-language style line (Google advises short
// styles: long director's notes make the voice drift). ElevenLabs gets voice settings.
// Pure text building: no requests here, unit-tested in Node. Everything the line says is
// escaped first: nothing in it can become SSML.

export const VOICE_MOODS = Object.freeze(['calm', 'lively', 'story']);
export const MOOD_LABELS = Object.freeze({ calm: 'هادئ ★', lively: 'حماسي', story: 'قصصي' });
export const moodOf = (m) => (VOICE_MOODS.includes(m) ? m : 'calm');

// rate: % added to the teacher's own pace setting; pitch %; pauses in ms; rise: % at a question's end
const MOOD = {
  calm: { rate: -3, pitch: 0, comma: 140, sentence: 300, rise: 14, emph: 6, exclaim: 3 },
  lively: { rate: 4, pitch: 3, comma: 0, sentence: 200, rise: 18, emph: 9, exclaim: 6 },
  story: { rate: -7, pitch: 1, comma: 220, sentence: 420, rise: 12, emph: 8, exclaim: 4 },
};

/** Khalfoun's emotions (core/emotions + Claude's feelings) in five voice colours. */
const FEELINGS = {
  bright: ['happy', 'excited', 'proud', 'amazed', 'laughing', 'surprised'],
  warm: ['grateful', 'shy', 'love', 'calm'],
  soft: ['sad', 'longing', 'sorry', 'sulky', 'scared', 'sleepy', 'bored', 'tired', 'jealous'],
  curious: ['curious', 'confused', 'focused', 'thinking'],
};
export function feelingOf(emotion) {
  for (const [k, list] of Object.entries(FEELINGS)) if (list.includes(emotion)) return k;
  return 'neutral';
}
const FEEL = {
  bright: { rate: 3, pitch: 4, volume: 0 },
  warm: { rate: 0, pitch: 1, volume: 0 },
  soft: { rate: -5, pitch: -3, volume: -8 },
  curious: { rate: -2, pitch: 2, volume: 0 },
  neutral: { rate: 0, pitch: 0, volume: 0 },
};

const escapeXml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
const pct = (v) => `${v >= 0 ? '+' : ''}${Math.round(v)}%`;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const MARKS = /[ً-ْٰـ]/g;
const plainWord = (w) => w.replace(MARKS, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

// words said with a little weight, and words whose NEXT word carries the weight (the answer)
const STRESS = new Set(['مهم', 'مهمه', 'جدا', 'انتبهوا', 'انتبه', 'ابدا', 'دايما', 'دائما', 'لازم', 'بالضبط', 'ممتاز', 'احسنت', 'صح', 'غلط']);
const BEFORE = new Set(['يساوي', 'تساوي', 'الجواب', 'النتيجه', 'الناتج']);
const WH = /^(كيف|ليش|ليه|متى|وين|منو|من|وش|شو|ايش|كم|لماذا|ماذا|أين|اين|ما)$/;

/** A prepared line split into sentences, each with what kind of sentence it is. */
export function sentencesOf(text) {
  const out = [];
  for (const para of String(text || '').split(/\n+/)) {
    const parts = para.match(/[^.!?؟…]+[.!?؟…]*\s*/g) || [];
    parts.forEach((s, i) => {
      const t = s.trim();
      if (!t) return;
      const end = /[؟?]$/.test(t) ? 'question' : /!$/.test(t) ? 'exclaim' : 'statement';
      const first = plainWord(t.split(/\s+/)[0] || '');
      out.push({ text: t, end, wh: end === 'question' && WH.test(first), paragraphEnd: i === parts.length - 1 });
    });
  }
  return out;
}

/** The words of one sentence as SSML, with stressed words and short comma pauses. */
function sentenceBody(text, m) {
  const words = text.split(/(\s+)/);
  let stressNext = false;
  return words.map((w) => {
    if (/^\s+$/.test(w) || !w) return w;
    const bare = plainWord(w.replace(/[،,.!?؟…:؛]+$/, ''));
    const tail = /[،,]$/.test(w) && m.comma ? `<break time="${m.comma}ms"/>` : '';
    const esc = escapeXml(w);
    const stress = STRESS.has(bare) || stressNext;
    stressNext = BEFORE.has(bare);
    return (stress ? `<prosody pitch="+${m.emph}%" rate="-6%">${esc}</prosody>` : esc) + tail;
  }).join('');
}

/**
 * The whole SSML document for Azure.
 * @param {string} text prepared for a voice (core/voice-text.js)
 * @param {{voice: string, mood?: string, feeling?: string, rate?: number, pitch?: number}} o
 *   rate: the teacher's pace setting (−25..15, default −5); feeling: one of feelingOf()'s colours
 */
export function buildAzureSsml(text, { voice, mood = 'calm', feeling = 'neutral', rate = -5, pitch = 2 } = {}) {
  const m = MOOD[moodOf(mood)];
  const f = FEEL[feeling] || FEEL.neutral;
  const lang = /^[a-z]{2}-[A-Z]{2}/.test(String(voice)) ? voice.slice(0, 5) : 'ar-SA';
  const baseRate = clamp((Number.isFinite(Number(rate)) ? Number(rate) : -5) + m.rate + f.rate, -30, 20);
  const basePitch = clamp((Number.isFinite(Number(pitch)) ? Number(pitch) : 2) + m.pitch + f.pitch, -15, 15);
  const list = sentencesOf(text);
  const body = list.map((s, i) => {
    let r = baseRate; let p = basePitch; let contour = '';
    if (s.end === 'question' && !s.wh) contour = ` contour="(0%,+0%) (70%,+3%) (100%,+${m.rise}%)"`; // yes/no question: rises
    else if (s.end === 'question') p += 2; // «كيف/ليش…؟» falls in Arabic: only a lighter, interested tone
    else if (s.end === 'exclaim') { p += m.exclaim; r += 2; }
    const vol = f.volume ? ` volume="${pct(f.volume)}"` : '';
    const words = s.text.split(/\s+/).length;
    const gap = i === list.length - 1 ? '' : `<break time="${s.paragraphEnd ? 450 : Math.round(m.sentence + Math.min(160, words * 10))}ms"/>`;
    return `<prosody rate="${pct(r)}" pitch="${pct(p)}"${contour}${vol}>${sentenceBody(s.text, m)}</prosody>${gap}`;
  }).join(' ');
  return `<speak version="1.0" xml:lang="${lang}"><voice name="${escapeXml(voice)}">${body}</voice></speak>`;
}

const MOOD_STYLE = {
  calm: 'اقرأ بصوت معلّم عُماني هادئ ودافئ، بلطف ووضوح، ببطء خفيف ووقفات طبيعية',
  lively: 'اقرأ بصوت معلّم عُماني متحمس ومبتسم، بطاقة ووضوح بدون صراخ',
  story: 'اقرأ مثل راوي قصص عُماني دافئ، بتأنٍّ وتشويق ووقفة قبل المفاجأة',
};
const FEEL_STYLE = { bright: 'وبنبرة فرحانة', warm: 'وبنبرة ودودة', soft: 'وبنبرة ناعمة حنونة', curious: 'وبنبرة فضول', neutral: '' };

/** The short style line said before the text to Gemini (the teacher's own line wins). */
export function geminiStyle({ custom = '', mood = 'calm', feeling = 'neutral' } = {}) {
  const base = String(custom || '').trim() || MOOD_STYLE[moodOf(mood)];
  const extra = FEEL_STYLE[feeling] || '';
  return `${base}${extra ? `، ${extra}` : ''}`.slice(0, 300);
}

/** ElevenLabs voice settings: steadier when calm, more colour for a story or when lively. */
export function elevenSettings({ mood = 'calm', feeling = 'neutral' } = {}) {
  const base = { calm: { stability: 0.62, style: 0.12 }, lively: { stability: 0.45, style: 0.35 }, story: { stability: 0.5, style: 0.3 } }[moodOf(mood)];
  const lift = feeling === 'bright' ? 0.08 : feeling === 'soft' ? -0.04 : 0;
  return { stability: base.stability, similarity_boost: 0.8, style: clamp(base.style + lift, 0, 1), use_speaker_boost: true };
}
