// 3.23 «اللقطة»: «عرض خلفون», a short show for the first lesson (and whenever the teacher asks:
// «عرض خلفون»، «ورهم شو تقدر تسوي»، «سو عرض للطلاب»). It plays what he already does best, one
// after another: the equation on the balance (the reel the owner sent: «+٢» crosses «=» and the
// beam tilts), fractions with khubz, a science lesson on the stage, and he asks the class what
// to explain next. Pure: the script and the lines to fetch before the curtain opens.

import { buildScene } from './live-scenes.js';
import { buildStageScene } from './stage-script.js';
import { lessonScript } from './stage-lessons.js';

/** The show, part by part. `intro` is said before a scene opens; `say` parts stand alone. */
export const SHOWCASE = Object.freeze([
  { type: 'say', text: 'هلا والله يا شباب! أنا خلفون، وجاي أوريكم كيف الدرس يصير حي قدامكم.', anim: 'wave', mood: 'happy' },
  { type: 'scene', kind: 'balance', equation: '2x + 2y + 2 = 0', intro: 'أول شي الميزان: شوفوا الرقم كيف يعبر اليساوي، والميزان يميل ويرجع يتوازن.' },
  { type: 'scene', kind: 'fraction', data: { n: 3, d: 4 }, intro: 'والحين الكسور، بالخبز العُماني.' },
  { type: 'scene', kind: 'stage', lesson: 'water_cycle', intro: 'ومب بس رياضيات! هذي دورة الماء.' },
  { type: 'say', text: 'هذا خلفون! أي درس تبونه، أشرحه لكم كذا. يلا، شو نشرح اليوم؟', anim: 'cheer', mood: 'excited' },
]);

/** Words that start the show (matched on normalized text: ة→ه، ى→ي، أ→ا). */
const ASKS = /^(?:يا خلفون )?(?:عرض خلفون|اعرض (?:لهم |لنا )?عرض خلفون|(?:سو|سوي|اعمل|اعرض) (?:لنا |لهم )?(?:عرض|عرضك)(?: للطلاب| للصف| للعيال)?|(?:ورهم|وريهم|ورينا|وريني|ورني) (?:شو|ايش|وش|شنو) تقدر تسوي)(?: يا خلفون)?$/;

/** True when the teacher asks for the show. */
export function isShowcaseAsk(normalized) {
  const t = String(normalized || '').replace(/[؟?!.،]/g, ' ').replace(/\s+/g, ' ').trim();
  return Boolean(t) && t.length <= 40 && ASKS.test(t);
}

/** The scene of one part (null for a part that only speaks). */
export function partScene(part, o = {}) {
  if (part?.type !== 'scene') return null;
  if (part.kind === 'stage') return buildStageScene(lessonScript(part.lesson), o);
  if (part.kind === 'balance') return buildScene('balance', { equation: part.equation }, o);
  return buildScene(part.kind, part.data || {}, o);
}

/**
 * Everything he will say in the show, in order (fetched before the curtain opens, so the show
 * never waits for the network). Questions to the class are skipped in the show.
 * @param {readonly object[]} [parts]
 */
export function showcaseLines(parts = SHOWCASE, o = {}) {
  const out = [];
  for (const p of parts) {
    if (p.type === 'say') { out.push(p.text); continue; }
    if (p.intro) out.push(p.intro);
    const scene = partScene(p, o);
    for (const b of scene?.beats || []) if (b.say) out.push(b.say);
  }
  return out.filter((s) => typeof s === 'string' && s.trim());
}
