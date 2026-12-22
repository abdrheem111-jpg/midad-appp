// 5.13 «خلفون حي»: what a spoken line means for his body. The lines come from explanations written by
// people who did not know the gestures; every one of these was once read wrongly (or not at all).
import test from 'node:test';
import assert from 'node:assert/strict';
import { sense, words, mood, askKind, grows } from '../src/core/alive/sense.js';

const all = (say, o) => sense(say, o).map((c) => c.g);
const best = (say, o) => sense(say, o).reduce((m, c) => (!m || c.k > m.k ? c : m), null)?.g ?? null;

test('sense: the operation is heard in every form people say it', () => {
  for (const [say, g] of [['نجمعهم ونشوف', 'gather'], ['المجموع ثمانية ريالات', 'gather'], ['مع بعض يخلصوا خمسة أجزاء', 'gather'], ['نشيلها، ويخلص', 'take'], ['ننقص ٣ من الطرفين', 'take'], ['٥ ناقص ٣', 'take'], ['نضرب في ٤', 'times'], ['٦ في ٤', 'times'], ['القوس مضروب في نفسه', 'times'], ['نقسمها على ٣', 'cut'], ['كل خبزة فيها نصين', 'half'], ['تقاطع القطر يعطي نصف الدائرة', 'half'], ['إشارة السين تنقلب', 'flip'], ['تتبدل السين والصاد', 'swap'], ['يبقى ٥', 'remain']]) assert.equal(best(say), g, say);
});
test('sense: a not turns the meaning, or silences it', () => {
  assert.equal(best('١٦ ما تساوي ١٠'), 'unequal'); assert.equal(best('ما نفس الشي'), 'unequal'); assert.equal(best('المسافة ما تتغير'), 'steady'); assert.ok(!all('العشرة ما نقصت').includes('down'));
  assert.equal(best('وفي القمر ما في هواء'), 'none'); assert.equal(best('النظام ما له حل'), 'none'); assert.ok(!all('فما حد ياخذ حق غيره').includes('take')); assert.ok(!all('قبل ما نقسم على سالب').includes('cut')); assert.equal(best('لا، البنك ما يطلبها أبدًا'), 'no');
  assert.ok(all('وكل ما ارتفع يبرد').includes('up'), 'كل ما is not a not'); assert.ok(all('الوقت يزيد ولا ينقص؟').includes('down'), 'ولا in a question is or'); assert.equal(best('ابدأ من القوس'), null, 'start is not never');
});
test('sense: words with another meaning stay quiet', () => {
  for (const [say, g] of [['أكبر من أو تساوي ٦', 'equal'], ['والثانية في نفس الجهة', 'equal'], ['البكتيريا تتكاثر بنفسها', 'equal'], ['يطلع سالب ١', 'down'], ['قبل أكثر من ١٤٠٠ سنة', 'versus'], ['الارتفاع مقابل الزاوية', 'versus'], ['ناخذ مثال ثاني', 'take'], ['الباص يشيل خمسة وأربعين', 'take'], ['ياخذ ست ساعات', 'take'], ['نصف قطرها ٣', 'half'], ['القمر في النص بين الشمس والأرض', 'half'], ['لخبطة بين البحّارة', 'hot'], ['والقواعد ملمسها ينزلق', 'down'], ['الحين هو في مكان ثاني', 'count'], ['الخصم ٥٪ من السعر', 'count'], ['قائمة التراث العالمي', 'angle'], ['ندوّر على حل', 'circle'], ['يمين القلب يضخ للرئتين', 'right'], ['الجبل نفسه كان قاع بحر', 'steady'], ['يبدأ يوم كانت الساعة ٧ بالضبط', 'yes']]) assert.ok(!all(say).includes(g), `${say} → ${all(say)}`);
  assert.ok(!all('حتى لو جمعه بالألف والتاء', { subject: 'arabic' }).includes('gather'), 'a plural is not an adding'); assert.ok(!all('تبدأ بصوت ساكن', { subject: 'english' }).includes('steady')); assert.equal(best('الميل ٠، المنحنى مسطّح'), 'line');
});
test('sense: directions, sides and counting', () => {
  assert.equal(best('والمنحنى راح يمين!'), 'right'); assert.equal(best('فيروح يسار'), 'left'); assert.equal(best('من اليسار لليمين'), 'left_right');
  assert.deepEqual(sense('الدجاجة لها رجلين').map((c) => [c.g, c.n]), [['count', 2]]); assert.ok(all('مرة نكتب الواو ومرة نكتب الياء').includes('either')); assert.equal(best('القمر في النص'), 'middle'); assert.equal(best('طبقات فوق بعض'), 'stack');
  const c = sense('نجمع أول شي، وبعدها نضرب في اثنين'); assert.ok(c[0].at < c.at(-1).at && c.every((x) => x.at >= 0 && x.at < 1), 'each cue knows its moment');
});
test('sense: the mood of a line, how a question is asked, what may be blown up', () => {
  assert.equal(mood('بايعوا الإمام ناصر بن مرشد'), 'grave'); assert.equal(mood('أركان الإيمان: الإيمان بالله'), 'sacred'); assert.equal(mood('نقسم الخبزة'), null); assert.equal(askKind('صح ولا خطأ؟ ارفعوا أيديكم'), 'hand_up'); assert.equal(askKind('قولوا hour بصوت عالي'), 'ear'); assert.ok(grows('البالون يكبر')); assert.ok(!grows('كرة حديد ثقيلة'));
  assert.deepEqual(sense(''), []); assert.deepEqual(sense(null), []); assert.equal(words('٣، ٤').length, 2);
});
