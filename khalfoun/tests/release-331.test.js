// 3.31 «أمين وصادق»: one privacy gate for everything sent to Claude, an honest speed meter,
// maths said the way a teacher says it, a serious-mode guard in code, and colour-blind-safe colours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gateText, namesFor, nameBoxes, restoreDeep } from '../src/core/outbound.js';
import { memoryBlock, khalfounTools } from '../src/main/brain/tools.js';
import { userTurn } from '../src/core/claude-persona.js';
import { speechEndedAt, SentenceTimes, MOMENTS } from '../src/core/latency.js';
import { teacherMath, fractionWords, sayBrackets, unitAgreement, sayLatinLetters } from '../src/core/teacher-math.js';
import { speakableText } from '../src/renderer/voice-out.js';
import { seriousReason, calmFeeling, calmText, allowEffect, seriousCommand } from '../src/core/serious-guard.js';
import { SAFE, SAFE_SERIES, simulate, deltaE, contrast, colorsCommand } from '../src/core/safe-colors.js';
import { planOnScreen } from '../src/core/on-screen-plan.js';
import { buildScreenState } from '../src/core/screen-state.js';
import { TEXTBOOK_OCR, TEXTBOOK_FIGURE } from './fixtures/screen-pages.js';

const CLASS = ['مريم سعيد', 'أحمد سالم', 'محمد علي', 'محمد خالد'];
const NAMES = /مريم|أحمد|احمد|سعيد|سالم|خالد/;

// ---------------------------------------------------------------- the privacy gate

test('privacy gate: full names, names after «و / ل», and a unique first name become «طالب N»', () => {
  const out = gateText('أحمد ممتاز، وأحمد سالم شارك، ومريم سعيد كذلك، ولمحمد علي كتاب', CLASS);
  assert.doesNotMatch(out, NAMES);
  assert.match(out, /^طالب 2 ممتاز، وطالب 2 شارك، وطالب 1 كذلك، ولطالب 3 كتاب$/);
});

test('privacy gate: a first name two students share has no number; the Prophet\'s name is not a student', () => {
  assert.equal(gateText('محمد غاب اليوم', CLASS), 'طالب غاب اليوم');
  assert.equal(gateText('قال محمد صلى الله عليه وسلم', CLASS), 'قال محمد صلى الله عليه وسلم');
  assert.equal(gateText('أحمد ممتاز', []), 'أحمد ممتاز');
});

test('privacy gate: the class list keeps its numbers; other names come after it', () => {
  assert.deepEqual(namesFor(['مريم', 'أحمد'], ['أحمد', 'خالد', '']), ['مريم', 'أحمد', 'خالد']);
});

test('the memory Claude reads has no student names (who took part and what he said about them)', () => {
  const hits = [{ type: 'episode', item: { start: new Date(2026, 11, 10).getTime(), cls: 'عاشر ١', summary: 'شرحنا الكسور', topics: [], students: ['أحمد سالم', 'خالد ناصر'], snippets: ['أحمد ممتاز في الكسور'] } }];
  const block = memoryBlock(hits, CLASS);
  assert.doesNotMatch(block, NAMES);
  assert.match(block, /شارك: طالب 2، طالب 5/);
  assert.match(block, /«طالب 2 ممتاز في الكسور»/);
});

test('read_screen: the slide title and text go to Claude without names', async () => {
  const tools = khalfounTools({ run: async () => ({ ok: true }), ui: async () => ({}), screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) }, students: () => CLASS, read: async () => ({ ok: true, source: 'ppt', slide: { index: 1, count: 3, title: 'مشروع مريم سعيد' }, lines: [] }) });
  const r = await tools.find((t) => t.name === 'read_screen').handler({});
  assert.match(r.content[0].text, /مشروع طالب 1/);
  assert.doesNotMatch(r.content[0].text, NAMES);
});

test('each sentence to Claude carries the class size, not the names', () => {
  const turn = userTurn(gateText('نادِ أحمد سالم', CLASS), { name: 'أ. شاهر', students: [], classSize: 4 });
  assert.doesNotMatch(turn, NAMES);
  assert.match(turn, /طلاب الصف: 4/);
  assert.match(turn, /«طالب 1» إلى «طالب 4»/);
  assert.ok(turn.endsWith('نادِ طالب 2'));
});

test('what Claude asks a tool to write or say gets the real names back on the PC', () => {
  assert.deepEqual(restoreDeep({ text: 'أحسنت يا طالب 2', steps: [{ say: 'طالب 1 جاوب' }], n: 3 }, CLASS), { text: 'أحسنت يا أحمد سالم', steps: [{ say: 'مريم سعيد جاوب' }], n: 3 });
  assert.equal(restoreDeep('طالب 2', []), 'طالب 2');
});

test('the screen picture: the words of a name are boxed to be painted over (a common two-letter word is not)', () => {
  const words = [{ text: 'أحمد', x: 10, y: 10, w: 40, h: 20 }, { text: 'سالم', x: 60, y: 10, w: 40, h: 20 }, { text: 'حل', x: 110, y: 10, w: 20, h: 20 }, { text: 'علي', x: 140, y: 10, w: 30, h: 20 }];
  const boxes = nameBoxes(words, CLASS);
  assert.equal(boxes.length, 3);
  assert.ok(boxes.every((b) => b.why === 'name' && b.w > 0));
  assert.deepEqual(nameBoxes(words, []), []);
});

// ---------------------------------------------------------------- the honest speed meter

test('the speed clock starts when he stopped talking, not when the silence after it was long enough', () => {
  assert.equal(speechEndedAt(10_000, { silenceMs: 450 }), 9_550);
  assert.equal(speechEndedAt(10_000, { silenceMs: 1450 }), 8_550);
  assert.equal(speechEndedAt(10_000, {}), 10_000);
  assert.equal(speechEndedAt(10_000, { silenceMs: -5 }), 10_000);
});

test('ten moments per sentence, each noted once, in order in the log', () => {
  assert.equal(MOMENTS.length, 10);
  const t = new SentenceTimes(1000);
  t.mark('cut', 1450); t.mark('text', 2200); t.mark('text', 9999); t.mark('play', 3100); t.mark('nonsense', 5);
  assert.equal(t.since('text'), 1200);
  assert.equal(t.line(), 'spoke_end +0 · cut +450 · text +1200 · play +2100');
});

// ---------------------------------------------------------------- maths said like a teacher

test('maths aloud: brackets are said, so (٢ + ٣) × ٤ is not heard as ٢ + ١٢', () => {
  assert.equal(speakableText('(٢ + ٣) × ٤'), 'قوس اثنين زائد ثلاثة سكر القوس ضرب أربعة');
  assert.equal(speakableText('٢(س + ١)'), 'اثنين في قوس سين زائد واحد سكر القوس');
  assert.equal(speakableText('(٣، ٤)'), 'ثلاثة، أربعة');
  assert.equal(speakableText('(-٣)'), 'سالب ثلاثة');
  assert.equal(sayBrackets('f(x)'), 'f(x)');
});

test('maths aloud: small fractions by their names; dates, mixed numbers and improper fractions as before', () => {
  assert.equal(speakableText('٣/٤'), 'ثلاثة أرباع');
  assert.equal(speakableText('١/٢'), 'نص');
  assert.equal(speakableText('٢/٥ من الطلاب'), 'اثنين أخماس من الطلاب');
  assert.equal(speakableText('٧/٣'), 'سبعة على ثلاثة');
  assert.equal(speakableText('٣ ١/٢'), 'ثلاثة ونص');
  assert.equal(speakableText('١٥/٣/٢٠٢٦'), 'خمسة عشر شهر ثلاثة سنة ألفين وستة وعشرين');
  assert.equal(fractionWords(2, 3), 'ثلثين');
  assert.equal(fractionWords(1, 11), null);
});

test('maths aloud: the unit agrees with its number (dual, 3–10 plural, 11+ singular)', () => {
  assert.equal(speakableText('٥ م³'), 'خمسة أمتار مكعبة');
  assert.equal(speakableText('١٠ سم²'), 'عشرة سنتيمترات مربعة');
  assert.equal(speakableText('٢ سم'), 'سنتيمترين');
  assert.equal(speakableText('١٥ م'), 'خمسة عشر متر');
  assert.equal(speakableText('١٠٣ م'), 'مئة وثلاثة أمتار');
  assert.equal(speakableText('٢٫٥ م'), 'اثنين فاصلة خمسة متر');
  assert.equal(speakableText('الساعة ١٠ م'), 'الساعة عشرة مساء');
  assert.equal(unitAgreement('عام ٢٠٢٤م'), 'عام ٢٠٢٤م');
});

test('maths aloud: a Latin x in an equation is said in Arabic; English words are left alone', () => {
  assert.equal(speakableText('x ≥ -3'), 'إكس أكبر من أو يساوي سالب ثلاثة');
  assert.equal(speakableText('2x + 3 = 7'), 'اثنين إكس زائد ثلاثة يساوي سبعة');
  assert.equal(sayLatinLetters('x-ray'), 'x-ray');
  assert.equal(teacherMath('مرحبا'), 'مرحبا');
});

// ---------------------------------------------------------------- the serious-mode guard

test('serious moments: the teacher\'s word, a religion lesson, a running quiz, a mistake a minute ago', () => {
  assert.equal(seriousReason({}), '');
  assert.equal(seriousReason({ manual: true }), 'المعلم طلب وضع جاد');
  assert.equal(seriousReason({ subject: 'التربية الإسلامية 8:00' }), 'حصة تربية إسلامية');
  assert.equal(seriousReason({ subject: 'رياضيات 8:00' }), '');
  assert.equal(seriousReason({ quizOn: true }), 'مسابقة شغالة');
  assert.equal(seriousReason({ wrongAt: 1000, now: 30_000 }), 'طالب غلط قبل شوي');
  assert.equal(seriousReason({ wrongAt: 1000, now: 90_000 }), '');
});

test('serious moments: no laughing face, no «ههه» or 😂, no playful effects or celebrations', () => {
  assert.equal(calmFeeling('laughing', true), 'calm');
  assert.equal(calmFeeling('laughing', false), 'laughing');
  assert.equal(calmFeeling('thinking', true), 'thinking');
  assert.equal(calmText('[laughing] هههههه زين 😂 نكمل', true), '[calm] زين نكمل');
  assert.equal(calmText('[laughing] هههه', false), '[laughing] هههه');
  assert.equal(allowEffect({ op: 'celebrate' }, true), false);
  assert.equal(allowEffect({ op: 'region', effect: 'crumple' }, true), false);
  assert.equal(allowEffect({ op: 'region', effect: 'zoom' }, true), true);
  assert.equal(allowEffect({ op: 'celebrate' }, false), true);
});

test('serious mode by voice: «وضع جاد» on, «رجع المزح» off, anything else untouched', () => {
  assert.equal(seriousCommand('يا خلفون وضع جاد'), true);
  assert.equal(seriousCommand('بدون مزح'), true);
  assert.equal(seriousCommand('رجع المزح'), false);
  assert.equal(seriousCommand('جد'), null);
  assert.equal(seriousCommand('افتح البوربوينت'), null);
});

// ---------------------------------------------------------------- colours for colour-blind students

test('safe colours: every pair stays clearly apart for red-blind and green-blind eyes, better than the old ones', () => {
  const OLD = ['#e0483e', '#2f6fd1', '#23935a', '#f2b51b', '#7d4fd8'];
  const worst = (set, kind) => { let m = Infinity; for (let i = 0; i < set.length; i += 1) for (let j = i + 1; j < set.length; j += 1) m = Math.min(m, deltaE(simulate(set[i], kind), simulate(set[j], kind))); return m; };
  for (const kind of ['protan', 'deutan', 'tritan']) assert.ok(worst(SAFE_SERIES, kind) > 15, `${kind}: ${worst(SAFE_SERIES, kind)}`);
  assert.ok(worst(SAFE_SERIES, 'deutan') > worst(OLD, 'deutan') * 3);
  assert.ok(contrast(SAFE.blue, '#ffffff') > 4.5);
  assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 0.01);
});

test('on-page explanations use the safe hex for the same colour name when asked', () => {
  const s = buildScreenState({ ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] }); s.items.forEach((i) => { i.ob = { ...i.box }; });
  const safe = planOnScreen([{ op: 'circle', target: 'q3', color: 'red' }], s, { safe: true, view: { w: 1366, h: 768 } });
  const old = planOnScreen([{ op: 'circle', target: 'q3', color: 'red' }], s, { view: { w: 1366, h: 768 } });
  assert.equal(safe.ops[0].hex, SAFE.red);
  assert.equal(old.ops[0].hex, '#E0442B');
});

test('colours by voice: «ألوان آمنة» / «ألوان عادية»', () => {
  assert.equal(colorsCommand('ألوان آمنة'), true);
  assert.equal(colorsCommand('يا خلفون وضع عمى الألوان'), true);
  assert.equal(colorsCommand('ألوان عادية'), false);
  assert.equal(colorsCommand('لون المثلث أحمر'), null);
});
