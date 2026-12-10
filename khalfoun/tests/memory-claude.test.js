import test from 'node:test';
import assert from 'node:assert/strict';
import { khalfounTools } from '../src/main/brain/tools.js';
import { turnContext, personaPrompt } from '../src/core/claude-persona.js';
import { MemoryStore } from '../src/core/memory-store.js';

const DAY = 86400000;
const NOW = new Date(2026, 11, 9, 10, 0).getTime();

function withMemory() {
  const store = new MemoryStore({}, { now: () => NOW - 6 * DAY });
  const asked = [];
  const memory = {
    remember: (f) => store.remember(f),
    recall: async (q) => { asked.push(q); return store.search(q.query, q); },
    now: () => NOW,
  };
  const ui = [];
  const learned = [];
  const ctx = { ui: async (k, p) => { ui.push([k, p]); return { ok: true }; }, learn: async (k, n) => learned.push([k, n]), memory, screen: {}, run: async () => ({ ok: true }) };
  return { tools: Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t])), store, asked, ui, learned };
}

test('claude: remember goes to the long memory, with a key so a changed fact replaces the old', async () => {
  const { tools, store, learned } = withMemory();
  await tools.remember.handler({ fact: 'عدد طلاب عاشر ٢ هو ٢٥', key: 'عدد طلاب عاشر ٢' });
  const r = await tools.remember.handler({ fact: 'صاروا ٢٧ طالب في عاشر ٢', key: 'عدد طلاب عاشر ٢' });
  assert.match(r.content[0].text, /حدّثت/);
  assert.equal(store.current().length, 1);
  assert.equal(store.facts.length, 2);
  assert.equal(learned.length, 0, 'not stored twice in the old notes when the long memory is there');
});

test('claude: recall searches with words and a time range, and labels the result as memory data', async () => {
  const { tools, store, asked } = withMemory();
  store.remember({ text: 'عاشر ٢ عندهم اختبار الكسور الخميس' });
  const r = await tools.recall.handler({ query: 'الصف العاشر', range: 'last_week' });
  assert.equal(asked[0].query, 'الصف العاشر');
  assert.equal(new Date(asked[0].from).getDay(), 0);
  assert.match(r.content[0].text, /اختبار الكسور/);
  assert.match(r.content[0].text, /<memory/);
  const dated = await tools.recall.handler({ query: 'الكسور', from: '2026-12-01', to: '2026-12-05' });
  assert.equal(new Date(asked[1].from).getDate(), 1);
  assert.equal(new Date(asked[1].to).getDate(), 5);
  assert.match(dated.content[0].text, /اختبار الكسور/);
  const none = await tools.recall.handler({ query: 'الهجن' });
  assert.match(none.content[0].text, /ما لقيت/);
});

test('claude: without the long memory, remember still works the old way', async () => {
  const ui = []; const learned = [];
  const tools = Object.fromEntries(khalfounTools({ ui: async (k, p) => { ui.push([k, p]); return { ok: true }; }, learn: async (k, n) => learned.push([k, n]), screen: {} }).map((t) => [t.name, t]));
  await tools.remember.handler({ fact: 'يدرّس رياضيات' });
  assert.deepEqual(learned, [['fact', 'يدرّس رياضيات']]);
  assert.match((await tools.recall.handler({ query: 'x' })).content[0].text, /ما فيه ذاكرة/);
});

test('claude: the short profile goes with every turn; the persona tells Claude about recall', () => {
  const c = turnContext({ now: new Date(NOW), profile: 'اللي تعرفه:\n- مدرستي مدرسة الخوض' });
  assert.match(c, /ملفه: اللي تعرفه: - مدرستي مدرسة الخوض/);
  assert.ok(!/ملفه/.test(turnContext({ now: new Date(NOW) })));
  assert.match(personaPrompt(), /recall/);
});
