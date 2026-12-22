// Checks the living stage's moves without a screen: node tools/alive-check.mjs [id or part of an id …]
import { checkMove } from '../src/core/alive/check.js';
import { MOVES, MOMENTS } from '../src/core/alive/moves/index.js';
import { layout, parseDisplay } from '../src/core/math-layout.js';

export const box = (src, o) => layout(parseDisplay(src).tree, o);
const want = process.argv.slice(2); const list = MOVES.filter((m) => !want.length || want.some((w) => m.id.includes(w))); let bad = 0;
for (const m of list) for (const [dir, digits] of [['rtl', 'arabic'], ['ltr', 'latin']]) {
  let r; try { r = checkMove(m.id, { box, dir, digits }); } catch (e) { r = { end: 0, problems: [e.stack.split('\n').slice(0, 3).join(' ')], texts: [] }; }
  if (!MOMENTS[m.moment]) r.problems.push(`unknown moment ${m.moment}`); if (r.problems.length) { bad += 1; console.log(`✗ ${m.id} (${dir}) ${r.end.toFixed(1)}s\n   - ${r.problems.join('\n   - ')}`); } else if (want.length) console.log(`✓ ${m.id} (${dir}) ${r.end.toFixed(1)}s  ends with: ${r.texts.join(' ')}`);
}
console.log(`${list.length} moves, ${bad} with problems`); process.exitCode = bad ? 1 : 0;
