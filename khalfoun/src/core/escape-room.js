// Khalfoun 3.36 «غرفة هروب قلعة نزوى»: four locked doors of Nizwa Fort, each opened by a maths answer.
// The numbers are made and checked here (whole-number answers only), so the class can't be stuck on a
// lock that has no answer. The last door opens with a code built from the four answers' last digits.

import { seeded } from './find-the-error.js';
import { factorSplits } from './teach-scenes.js';

export const ROOMS = ['البوابة الكبيرة', 'البرج الدائري', 'مخزن التمر', 'غرفة الخزينة'];

const pick = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

const LOCKS = [
  (rand) => { const a = pick(rand, 2, 7); const x = pick(rand, 2, 12); const b = pick(rand, 1, 15); return { q: `حارس البوابة يقول: ${a}س + ${b} = ${a * x + b}. كم س؟`, answer: x, hint: `انقل ${b} للجهة الثانية وغيّر إشارته، بعدين اقسم على ${a}.` }; },
  (rand) => { const r = pick(rand, 3, 9); const h = pick(rand, 2, 6); return { q: `البرج الدائري: كم مكعب طوله ١ يحتاج عمود مربع قاعدته ${r}×${r} وارتفاعه ${h}؟`, answer: r * r * h, hint: 'الحجم = مساحة القاعدة × الارتفاع.' }; },
  (rand) => { let n; do { n = pick(rand, 24, 120); } while (!factorSplits(n).length); const primes = [...factorSplits(n).map((s) => s[1]), factorSplits(n).at(-1)[2]]; return { q: `في مخزن التمر ${n} تمرة. حللها لعوامل أولية، وكم مجموع العوامل كلها (مع التكرار)؟`, answer: primes.reduce((a, c) => a + c, 0), hint: 'ابدأ بالقسمة على ٢ لين ما تقدر، بعدين ٣، بعدين ٥…' }; },
  (rand) => { const p = [10, 20, 25, 50][pick(rand, 0, 3)]; const n = 20 * pick(rand, 2, 20); return { q: `الخزينة فيها ${n} ريال، وناخذ منها ${p}٪. كم ريال ناخذ؟`, answer: (p * n) / 100, hint: `${p}٪ يعني ${p} من كل ١٠٠.` }; },
];

/** A new game: four locks, each with its question, answer and one hint. */
export function newEscape(seed = Date.now()) {
  const rand = seeded(seed);
  const locks = LOCKS.map((make, i) => ({ room: ROOMS[i], ...make(rand), open: false, tries: 0 }));
  const code = locks.map((l) => String(Math.abs(l.answer) % 10)).join('');
  return { locks, code, at: 0, done: false };
}

const AR = '٠١٢٣٤٥٦٧٨٩';
const toNum = (s) => Number(String(s).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/٫/g, '.').replace(/[^\d.\-]/g, ''));

/** Try an answer on the current lock. Returns what happened, in Arabic. */
export function tryLock(game, answer) {
  if (!game || game.done) return { ok: false, say: 'اللعبة خلصت. نبدأ وحدة جديدة؟' };
  const l = game.locks[game.at];
  l.tries += 1;
  if (toNum(answer) !== l.answer) return { ok: false, say: `${l.room}: ما انفتح 🔒${l.tries >= 2 ? ` تلميح: ${l.hint}` : ' جربوا مرة ثانية.'}` };
  l.open = true;
  game.at += 1;
  if (game.at >= game.locks.length) { game.done = true; return { ok: true, done: true, say: `انفتحت ${l.room}! 🎉 والرمز السري من آخر رقم في كل جواب: ${game.code}. طلعتوا من القلعة!` }; }
  return { ok: true, say: `انفتح ${l.room} 🔓 الحين: ${game.locks[game.at].room}. ${game.locks[game.at].q}` };
}
