// 5.18: what he feels most in class is an order done wrongly. These were done wrongly by the PC alone on
// sentences nobody had seen before; each is now either right, or left to the quick plan (null here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOrder, flyStep } from '../src/core/pilot.js';
import { riskOf } from '../src/core/risky-action.js';
import { targetRisk } from '../src/core/target-risk.js';
import { firstResult } from '../src/core/first-result.js';
import { QUICK_PROMPT } from '../src/core/quick-plan.js';

const me = { named: true, recent: true };
const read = (t, c = me) => { const o = parseOrder(t, c); return o ? o.steps.map((s) => { const { op, ...r } = s; return `${op} ${Object.values(r).map((v) => (typeof v === 'object' && v ? v.name : v)).join(' ')}`.trim(); }).join(' > ') + (o.rest ? ` …${o.rest}` : '') : null; };

test('a number he said that no step holds: not done here', () => {
  for (const t of ['بدّل بين الشريحة الرابعة والخامسة، ترتيبهن غلط', 'نط على الدقيقة ثلاث ونص من هناك يبدأ يحل المثال', 'في مربع النص اللي تحت اكتب مساحة الدائرة وكبّر خطها لين أربعين', 'وسط العمود رقم سبعة وعشرين']) assert.equal(read(t), null, t);
  assert.equal(read('في سي سبعة اكتب خمسة وعشرين'), 'cell C7 > type 25');
});

test('what he took back, seconds, percents and «مرة وحدة» are not left numbers', () => {
  assert.equal(read('نط على شريحة ستة لا سبعة'), 'slide 7');
  assert.equal(read('روح صفحة ستين لا خمسة وستين التمارين هناك'), 'page 65');
  assert.equal(read('خط العنوان المحدد أباه ثمانية وعشرين بدل عشرين'), 'format size 28');
  assert.equal(read('قدّم عشر ثواني'), 'combo right 2');
  assert.equal(read('المقدمة طويلة طوفها قدم ثلاثين ثانية'), 'combo right 6');
  assert.equal(read('خل الصوت على ستين بالمية'), 'pc volume 60');
  assert.equal(read('وصلني لآخر الملف مرة وحدة'), 'key bottom');
  assert.equal(read('خربت علي التكبير رجعه مية بالمية مثل ما كان'), 'key zoom_reset');
  assert.equal(read('الكتابة صغيرة، زيدها لين توصل مية وخمسين في المية')?.startsWith('key zoom_reset') || /ctrl\+0/.test(read('الكتابة صغيرة، زيدها لين توصل مية وخمسين في المية') || ''), true);
});

test('«من أول وجديد» is the video again, not the top of the page', () => assert.equal(read('رده من أول وجديد في طالبين توهم داخلين'), null));

test('the third result, the second video; which one is third is never guessed', () => {
  assert.equal(read('افتح النتيجة الثالثة'), 'first 3'); assert.equal(read('شغل ثاني فيديو'), 'first 2 youtube'); assert.equal(read('افتح الرابط رقم اربعة'), 'first 4');
  assert.deepEqual(flyStep({ do: 'first_result', what: 'google', n: 3 }), { op: 'first', n: 3, engine: 'google' });
  const e = (id, name) => ({ id, type: 'Hyperlink', name, flags: '' }); const g = [e(1, 'المخروط - موضوع https://mawdoo3.com'), e(2, 'المخروط - موضوع https://mawdoo3.com'), e(3, 'حجم المخروط https://ar.wikipedia.org'), e(4, 'شرح المخروط https://almanahj.com')];
  assert.equal(firstResult(g, { engine: 'google', n: 3 }).id, 4); assert.equal(firstResult(g, { engine: 'google', n: 5 }), null); assert.equal(firstResult([e(1, 'رابط طويل عن المخروط')], { query: 'المخروط', n: 2 }), null);
});

test('«سكر اليوتيوب»: its tab, never the browser', () => {
  assert.equal(read('سكر اليوتيوب'), 'window close youtube');
  assert.equal(read('صك اليوتيوب وافتح البوربوينت'), 'window close youtube > open powerpoint');
});

test('emptying the bin and turning the computer off are asked about, in Arabic Windows too', () => {
  assert.equal(riskOf('إفراغ سلة المحذوفات').kind, 'delete'); assert.equal(riskOf('إيقاف التشغيل').kind, 'off'); assert.equal(riskOf('Shut down').kind, 'off'); assert.equal(riskOf('Restart').kind, 'off');
  assert.equal(targetRisk({ name: 'إعادة التشغيل', type: 'MenuItem' }).kind, 'off');
  assert.equal(targetRisk({ name: 'إعادة التشغيل', type: 'Button' }), null); // a video's «again»
  assert.equal(riskOf('إيقاف التشغيل التلقائي'), null); assert.equal(riskOf('إيقاف مؤقت'), null);
});

test('«افتح المفكرة واكتب مرحبا يا صف» is his order without his name; a pupil called by name is not', () => {
  assert.equal(read('افتح المفكرة واكتب مرحبا يا صف', {}), 'open notepad > type مرحبا يا صف');
  for (const t of ['يا عبدالله افتح الكتاب', 'افتح الكتاب يا عبدالله', 'محمد افتح الكتاب واكتب الحل يا ولد', 'اكتب مرحبا يا شباب']) assert.equal(read(t, {}), null, t);
});

test('the quick plan is told not to guess what it cannot see, and to leave what is not taken back', () => {
  assert.match(QUICK_PROMPT, /never guess a cell, a column or a range/); assert.match(QUICK_PROMPT, /emptying the recycle bin, deleting files: \{"mind":true\}/);
});
