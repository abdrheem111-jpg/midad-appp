// 5.7: how soon Khalfoun's first word sounds, and how long he goes silent mid-reply, with a voice
// made on this PC (Audar, the offline voice): the old first piece against the 5.7 one, and a
// sentence he says often (made ahead, from the cache). A model of the queue in voice-out.js: pieces
// are made one after another, each takes rtf × its length in speech, and plays when ready.
// Run: node tools/voice-speed-bench.mjs
import { voiceChunks, CHUNK_MAX, FIRST_MAX } from '../src/core/voice-text.js';

const REPLIES = [
  'طيب شوف معي يا بطل، إذا كان إكس تربيع يساوي تسعة فإن إكس يساوي ثلاثة أو سالب ثلاثة. وهذا لأن ثلاثة في ثلاثة تسعة.',
  'أبشر، الحين بفتح لكم درس الكسور، وبنبدا بمثال سهل عن البيتزا. لو قسمنا البيتزا أربع قطع، كل قطعة ربع.',
  'سؤال حلو! المساحة نحسبها بضرب الطول في العرض، يعني خمسة في ثلاثة يساوي خمسطعش سنتيمتر مربع.',
  'ممتاز يا شباب، جاوبتوا كلكم صح. يلا ننتقل للسؤال الثاني.',
  'خلني أشرح لكم بطريقة ثانية، لأن الفكرة مهمة، تخيلوا عندكم ميزان، وكل اللي نسويه في طرف لازم نسويه في الطرف الثاني.',
];
const CHARS_PER_S = 12.5; // how many letters of Arabic speech in a second
const say = (t) => t.replace(/\s/g, '').length / CHARS_PER_S;

function run(pieces, rtf, overhead = 0.15) {
  let made = 0; let playEnd = 0; let first = null; let gaps = 0;
  for (const p of pieces) {
    made += overhead + rtf * say(p); // the engine makes pieces one at a time
    const start = Math.max(made, playEnd);
    if (first === null) first = start; else gaps += Math.max(0, made - playEnd);
    playEnd = start + say(p);
  }
  return { first, gaps, end: playEnd };
}

const fmt = (n) => n.toFixed(2).padStart(5);
for (const rtf of [0.1, 0.3, 0.8]) {
  let o = { first: 0, gaps: 0 }; let n = { first: 0, gaps: 0 };
  for (const r of REPLIES) {
    const old = run(voiceChunks(r, { max: CHUNK_MAX.audar }), rtf);
    const first = rtf <= 0.35 ? FIRST_MAX.audar : 120; // providers.js firstMax(): only on a quick PC
    const cut = first < 120 ? { firstMax: first, firstClause: Math.round(first * 0.6) } : {};
    const neu = run(voiceChunks(r, { max: CHUNK_MAX.audar, ...cut }), rtf);
    o.first += old.first; o.gaps += old.gaps; n.first += neu.first; n.gaps += neu.gaps;
  }
  const k = REPLIES.length;
  console.log(`rtf ${rtf}: first word ${fmt(o.first / k)} s → ${fmt(n.first / k)} s; pauses mid-reply ${fmt(o.gaps / k)} s → ${fmt(n.gaps / k)} s`);
}
const often = 'يلا نبدا الدرس يا شباب، طلعوا كتبكم.';
console.log(`a sentence he says often, rtf 0.8: ${fmt(run([often], 0.8).first)} s → ${fmt(0.05)} s (made ahead, played from the cache)`);
