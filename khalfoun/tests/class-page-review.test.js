// The review of 5.12, a lesson with Khalfoun: the whole real page (fixtures/ears-page.mjs), what the teacher
// types or says in, what he shows, says and does out. Claude is linked (his answers here are quiet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage, run } from './fixtures/ears-page.mjs';

const p = await openPage({ claude: true, voice: true });
const claude = (on) => { p.k.mind.setMind(on ? 'claude' : 'classic'); };
/** He types it (the same road as a sentence heard): what came of it. */
const says = async (text, ms = 600, opts = { typed: true }) => { p.k.hear(text, opts); await run(ms); return p.take(); };

test('BOOKS-16: a lesson number of his own book is not a grade 11 unit', async () => {
  for (const t of ['ذاكر درس 1-1', 'ذاكر درس ٣-١', 'اشرح الدرس ١-٢', 'اشرح الدرس ٤-٢', 'اشرح الدرس ٣-١ من الكتاب', 'اشرح الوحدة الثالثة', 'اشرح الدرس ٣-٢ للصف السابع']) {
    const r = await says(t);
    assert.deepEqual(r.asked, [t], `${t} → ${r.shown.join(' | ')}`);
    assert.ok(!r.shown.some((x) => /الحادي عشر|الثاني عشر/.test(x)), t);
  }
  // with the grade said, the index is right there
  const r = await says('اشرح الدرس ١-٢ للصف الحادي عشر أساسي');
  assert.deepEqual(r.asked, []);
  assert.match(r.shown.join(' '), /الحادي عشر/);
  p.k.liveExplain?.close?.();
});
