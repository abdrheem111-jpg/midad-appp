// What does he do with an explanation he never saw? node tools/alive-teach.mjs [script.json | built-in lesson …] [--brief]
// Plays each script without a screen and prints his choice for every step, and any problem.
import fs from 'node:fs';
import { rehearse } from '../src/core/alive/rehearse.js';
import { LESSONS, lessonScript } from '../src/core/stage-lessons.js';
import { layout, parseDisplay } from '../src/core/math-layout.js';

const box = (src, o) => layout(parseDisplay(src).tree, o); const args = process.argv.slice(2); const brief = args.includes('--brief'); const names = args.filter((a) => !a.startsWith('--'));
const jobs = names.length ? names.flatMap((n) => { if (!fs.existsSync(n)) return [[n, lessonScript(n)]]; const j = JSON.parse(fs.readFileSync(n, 'utf8')); return (Array.isArray(j) ? j : [j]).map((q, i) => [`${n.split('/').pop()}#${q.id || i + 1}`, q.script || q]); }) : Object.keys(LESSONS).map((k) => [k, lessonScript(k)]);
let bad = 0; const used = new Map(); let steps = 0;
for (const [name, script] of jobs) for (const rtl of [true, false]) {
  const r = rehearse(script, { box, rtl }); bad += r.problems.length; if (rtl) for (const q of r.steps) { steps += 1; for (const d of q.did) used.set(d, (used.get(d) || 0) + 1); }
  if (!rtl && !r.problems.length) continue; console.log(`\n${r.problems.length ? '✗' : '✓'} ${name} ${rtl ? '' : '(ltr) '}${r.title || ''}`); if (!r.ok) { console.log('  ', r.error); continue; }
  if (rtl && !brief) for (const q of r.steps) console.log(`   ${q.i + 1}${q.ask ? '؟' : ' '} ${(q.end || 0).toFixed(1).padStart(4)}s ${q.talk ? `/${q.talk.toFixed(1)}` : ''} still ${q.still}%  [${q.did.join(' ')}]  ${q.added?.length ? `+${q.added.join(',')} ` : ''}«${q.say.slice(0, 76)}»`); for (const p of r.problems) console.log(`   - ${p}`);
}
console.log(`\n${jobs.length} explanations, ${steps} steps, ${bad} problems`); if (!brief) console.log([...used].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ')); process.exitCode = bad ? 1 : 0;
