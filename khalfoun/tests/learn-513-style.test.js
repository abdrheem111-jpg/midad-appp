// 5.13 «يعرف أسلوبي والعفوية والمزح كأنه بشري»: his words, what makes him laugh, and small talk at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HisWay } from '../src/core/his-way.js';
import { smallTalk, TALK_LINES, SmallTalk } from '../src/core/small-talk.js';

const sun = Date.parse('2026-12-27T04:10:00Z'); // Sunday 8:10 in Muscat
const DAY = 86400000;

test('he takes the word the teacher uses, after he heard it enough', () => {
  const h = new HisWay({}, { now: () => sun });
  h.hear('خلفون ايش هو الميل'); h.hear('ايش الجواب'); assert.equal(h.word('what'), null);
  h.hear('خلفون ايش يصير الحين'); h.hear('ايش رايك'); assert.equal(h.word('what'), 'ايش');
  assert.equal(h.own('[happy] شو رايكم نجرب؟ هذا مب صعب.'), '[happy] ايش رايكم نجرب؟ هذا مب صعب.');
});
test('a word inside another word is left alone', () => {
  const h = new HisWay({}, { now: () => sun }); for (let i = 0; i < 5; i += 1) h.hear('ويش هذا');
  assert.equal(h.own('الشوكة والشوربة'), 'الشوكة والشوربة');
});
test('a pupil\'s name never enters his style', () => {
  const h = new HisWay({}, { now: () => sun }); h.hear('خلفون مدح سالم كفو يا سالم', { names: ['سالم الحارثي'] });
  assert.ok(!JSON.stringify(h.toJSON()).includes('سالم'));
});
test('what made them laugh is told to the mind, and an old joke is not told again', () => {
  let t = sun; const h = new HisWay({}, { now: () => t });
  h.said('[laughing] أنا أشرب القهوة بعيوني بس، لأني رسمة!'); t += 5000; h.hear('هههه زين خلفون عجبتني');
  assert.match(h.line({ playful: true }), /القهوة|قهوة/); assert.match(h.line({ playful: true }), /أشرب القهوة بعيوني/);
  assert.ok(!/بعيوني/.test(h.line({ playful: false })));
});
test('a joke he did not like makes him joke less, and it is said so', () => {
  let t = sun; const h = new HisWay({}, { now: () => t });
  for (let i = 0; i < 3; i += 1) { h.said('[laughing] نكتة عن الكرة'); t += 4000; h.hear('خلفون مب وقت المزح'); t += 60000; }
  assert.equal(h.jokesWelcome(), false);
});
test('two PCs join their counts without doubling', () => {
  const a = new HisWay({}, { now: () => sun }); for (let i = 0; i < 4; i += 1) a.hear('ايش هذا');
  const b = new HisWay(a.toJSON(), { now: () => sun }); b.merge(a.toJSON()); assert.deepEqual(b.toJSON().words, a.toJSON().words);
});

test('a greeting is answered at once, by the day and the hour, and never the same twice', () => {
  const s = new SmallTalk(); const seen = new Set();
  for (let i = 0; i < 6; i += 1) { const r = s.answer('صباح الخير يا خلفون', { at: sun + i * DAY, name: 'أستاذ' }); if (!r) break; assert.ok(!seen.has(r.say), r.say); seen.add(r.say); assert.match(r.say, /صباح/); }
  assert.ok(seen.size >= 5);
});
test('what says more than the greeting goes to the mind', () => {
  for (const t of ['صباح الخير خلفون افتح الكتاب', 'ما شاء الله عليك خلفون صرت احسن مني', 'تسلم يا خلفون الخميس ونعسانين', 'خلفون قول لهم نكته رياضيات', 'شكرا حق سالم']) assert.equal(smallTalk(t), null, t);
  for (const [t, k] of [['صباح النور خلفون كيف حالك', 'morning'], ['يعطيك العافيه خلفون', 'thanks'], ['احسنت يا خلفون', 'praise'], ['مع السلامه خلفون نشوفك الاحد', 'bye'], ['شخبارك خلفون', 'how'], ['السلام عليكم يا خلفون', 'salam']]) assert.equal(smallTalk(t)?.kind, k, t);
});
test('no playful line in a serious moment', () => {
  for (let i = 0; i < 40; i += 1) { const r = new SmallTalk({}, { random: () => i / 40 }).answer('شكرا خلفون', { at: sun, playful: false }); assert.ok(!r.joke, r.say); }
});
test('Claude\'s own small talk joins his lines, without a pupil\'s name', () => {
  const s = new SmallTalk(); assert.equal(s.keep('شكرا خلفون', '[happy] العفو، والله ونستوني اليوم.', { names: [] }), true);
  assert.equal(s.keep('شكرا خلفون', '[happy] العفو، سلم على مازن.', { names: ['مازن البلوشي'] }), false);
});
test('every ready line is short, Omani and has a feeling', () => {
  for (const [k, list] of Object.entries(TALK_LINES)) for (const l of list) { assert.match(l.t, /^\[[a-z]+\] /, `${k}: ${l.t}`); assert.ok(l.t.split(' ').length <= 18, l.t); assert.ok(!/(?:^| )(?:وش|مو|تبي|شلون)(?= |$)/.test(l.t), l.t); }
});
test('a longer thank-you or goodbye that says nothing of its own is still answered at once; one that does is not', () => {
  for (const t of ['ألف شكر لك يا خلفون', 'مع السلامة يا خلفون نشوفك الأسبوع الجاي إن شاء الله', 'مشكور يا خلفون ما قصرت اليوم إجازة سعيدة', 'خلفون صباح الخير أسبوع جديد وهمة جديدة']) assert.ok(smallTalk(t), t);
  for (const t of ['صباح الخير خلفون كيف كانت إجازتك', 'تسلم يا خلفون الخميس ونعسانين', 'خلفون الشباب يقولون لك مساء الخير']) assert.equal(smallTalk(t), null, t);
});
