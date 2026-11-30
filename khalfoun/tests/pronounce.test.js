import test from 'node:test';
import assert from 'node:assert/strict';
import { applyLexicon, pausal, forVoice, pronounceCommand, howDoYouSay, wordKey, BUILTIN } from '../src/core/pronounce.js';
import { speakableText } from '../src/renderer/voice-out.js';
import { speakAzure } from '../src/main/cloud.js';

test('pronunciation dictionary: English names, Omani words and school words are said right, prefixes kept', () => {
  assert.equal(applyLexicon('افتح ملف PDF في الوورد'), 'افتح ملف بي دي إف في الوُورْد');
  assert.equal(applyLexicon('تو وايد زين'), 'تُو وَايِد زِين');
  assert.equal(applyLexicon('والمعادلة للطلاب بالرياضيات'), 'والمُعَادَلَة لِلطُّلَّاب بالرِّيَاضِيَّات');
  assert.equal(applyLexicon('وبعدين'), 'وبَعْدِين');
  assert.equal(applyLexicon('كلمة ما نعرفها'), 'كلمة ما نعرفها'); // unknown words untouched
  // the teacher's correction wins over the built-in one
  assert.equal(applyLexicon('المعادلة', { [wordKey('المعادلة')]: 'المُعادَلَه' }), 'المُعادَلَه');
  assert.equal(wordKey('المُعَادَلَةُ'), 'المعادله');
  for (const v of Object.values(BUILTIN)) assert.ok(v.trim().length > 0);
});

test('the natural stop: no case ending before a pause', () => {
  assert.equal(pausal('ذَهَبَ الطَّالِبُ إِلَى الصَّفِّ.'), 'ذَهَبَ الطَّالِبُ إِلَى الصَّفّ.');
  assert.equal(pausal('شُكْراً'), 'شُكْرا');
  assert.equal(pausal('أَنَا خَلْفُونُ، وَهٰذَا صَوْتِي'), 'أَنَا خَلْفُون، وَهٰذَا صَوْتِي');
  assert.equal(forVoice('هلا، تو نحل المعادلة.'), 'هَلَا، تُو نحل المُعَادَلَة.');
});

test('the voice text: maths and numbers as words, no partial tashkeel (the bubble keeps the words as written)', () => {
  const s = speakableText('[happy] تو نحل: س² = ٩ 🎉');
  assert.match(s, /تُو/); // a word a voice misreads keeps its vowels
  assert.match(s, /سين تربيع يساوي تسعة/); // everything else plain, numbers in words
  assert.doesNotMatch(s, /🎉|\[happy\]/);
  assert.match(speakableText('افتح الطابعة', { [wordKey('الطابعة')]: 'الطّابِعَة' }), /الطّابِعَة/);
});

test('the teacher teaches a word: «انطق X كذا: Y», «X تنقال Y», «كيف تنطق X؟»', () => {
  assert.deepEqual(pronounceCommand('انطق الطابعة كذا: الطّابِعَة'), { word: 'الطابعة', say: 'الطّابِعَة' });
  assert.deepEqual(pronounceCommand('يا خلفون قل كلمة الفلج مثل الفَلَج'), { word: 'الفلج', say: 'الفَلَج' });
  assert.deepEqual(pronounceCommand('نزوى تنقال نِزْوَى'), { word: 'نزوى', say: 'نِزْوَى' });
  assert.equal(pronounceCommand('افتح الوورد'), null);
  assert.equal(howDoYouSay('كيف تنطق المعادلة؟'), 'المعادلة');
  assert.equal(howDoYouSay('كيف حالك'), null);
});

test('Azure gets a calm, clear pace (and the teacher\'s choice)', async () => {
  const bodies = [];
  const fetchFn = async (url, o) => { bodies.push(o.body); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; };
  await speakAzure({ key: 'k', region: 'uaenorth' }, 'هلا', { fetchFn, voices: ['ar-SA-HamedNeural'] });
  assert.match(bodies[0], /rate="-5%" pitch="\+2%"/);
  await speakAzure({ key: 'k', region: 'uaenorth' }, 'هلا', { fetchFn, voices: ['ar-SA-HamedNeural'], rate: -14 });
  assert.match(bodies[1], /rate="-14%"/);
});

// ---- 3.2: a stronger voice
import { expandShortForms, wordAround } from '../src/core/pronounce.js';
import { withPauses } from '../src/main/cloud.js';

test('pronounce 3.2: students\' names and Omani places are said right', () => {
  const v = forVoice('يا محمد ويا شيخة ويا ميثاء، من نزوى وصحار وصلالة؟', {});
  for (const w of ['مُحَمَّد', 'شَيْخَة', 'مَيْثَاء', 'نِزْوَى', 'صُحَار', 'صَلَالَة']) assert.ok(v.includes(w), `${w} in ${v}`);
  assert.ok(forVoice('عبدالله', {}).includes('عَبْدُ اللّٰه'));
  // words spelt like another word are left alone (no wrong guess)
  assert.equal(forVoice('على الطاولة كم', {}), 'على الطاولة كم');
});

test('pronounce 3.2: units and money are read as words', () => {
  assert.equal(expandShortForms('٥ ر.ع'), '٥ رِيَال عُمَانِي');
  assert.equal(expandShortForms('الطول 12 سم'), 'الطول 12 سَنْتِيمِتْر');
  assert.equal(expandShortForms('20 سم²'), '20 سَنْتِيمِتْر مُرَبَّع');
  assert.equal(expandShortForms('٣ كم و ٤ م'), '٣ كِيلُومِتْر و ٤ مِتْر');
  assert.equal(expandShortForms('زاوية 90°'), 'زاوية 90 دَرَجَة');
  assert.equal(expandShortForms('50%'), '50 بالمِئَة');
  // a word that only starts with those letters is not touched
  assert.equal(expandShortForms('سمير ومريم'), 'سمير ومريم');
});

test('pronounce 3.2 (voice 3.4): the Azure voice pauses only between paragraphs (the voice breathes at commas itself), safely', () => {
  const s = withPauses('هلا يا أحمد، كيفك؟ تمام.\nنبدأ <b>&');
  assert.match(s, /هلا يا أحمد، كيفك؟ تمام\. <break time="450ms"\/> نبدأ/);
  assert.equal((s.match(/<break/g) || []).length, 1, 'no fixed breaks at commas and full stops');
  assert.match(s, /&lt;b&gt;&amp;$/);
});

test('pronounce 3.2: right-click a word in the bubble to fix it', () => {
  assert.equal(wordAround('يا أحمد تعال', 4), 'أحمد');
  assert.equal(wordAround('يا أحمد', 7), 'أحمد');
  assert.equal(wordAround('١ + ٢', 2), null);
  assert.equal(applyLexicon('الطابعة', { [wordKey('الطابعة')]: 'الطّابِعَة' }), 'الطّابِعَة');
  assert.equal(applyLexicon('المعادلة', {}), 'المُعَادَلَة');
});

test('pronounce 3.2.1: times, years and other currencies are not taken for metres or Omani riyals (review findings)', () => {
  assert.equal(expandShortForms('عام 2024م'), 'عام 2024 مِيلَادِي');
  assert.equal(expandShortForms('عام ١٤٤٦هـ'), 'عام ١٤٤٦ هِجْرِي');
  assert.equal(expandShortForms('الساعة 10 م'), 'الساعة 10 مَسَاءً');
  assert.equal(expandShortForms('الساعة ٧:٣٠ ص'), 'الساعة ٧:٣٠ صَبَاحًا');
  assert.equal(expandShortForms('المسافة 5 م'), 'المسافة 5 مِتْر');
  assert.equal(expandShortForms('5 ريال سعودي'), '5 ريال سعودي');
  assert.equal(expandShortForms('5 ريالات'), '5 ريالات');
  assert.equal(expandShortForms('5ر.ع'), '5 رِيَال عُمَانِي');
  assert.equal(expandShortForms('3 كم²'), '3 كِيلُومِتْر مُرَبَّع');
  assert.equal(expandShortForms('50٪'), '50 بالمِئَة');
});

test('pronounce 3.2.1: short names never eat the ends of other words (review findings)', () => {
  for (const w of ['بجيب لك', 'وجود حل', 'بقيس', 'بحمد الله', 'المعامل']) assert.equal(applyLexicon(w, {}), w, w);
  assert.equal(applyLexicon('ومحمد وشيخة', {}), 'ومُحَمَّد وشَيْخَة');
  // the teacher's own words still work with any prefix
  assert.equal(applyLexicon('بقيس', { [wordKey('قيس')]: 'قِيس' }), 'بقِيس');
});

test('pronounce 3.2.1: distances and decimals stay metres; ordinary words keep their prefixes (second review)', () => {
  assert.equal(expandShortForms('المسافة 1500 م'), 'المسافة 1500 مِتْر');
  assert.equal(expandShortForms('طول الضلع 2.50 م'), 'طول الضلع 2.50 مِتْر');
  assert.equal(expandShortForms('عام 2024 م'), 'عام 2024 مِيلَادِي');
  assert.equal(expandShortForms('٢٠٢٤م'), '٢٠٢٤ مِيلَادِي');
  assert.equal(expandShortForms('10:15 م'), '10:15 مَسَاءً');
  assert.equal(applyLexicon('ونصف', {}), 'ونِصْف');
  assert.equal(applyLexicon('بدرجة', {}), 'بدَرَجَة');
  assert.equal(applyLexicon('بجيب', {}), 'بجيب');
  assert.equal(applyLexicon('جيب', {}), 'جَيْب');
});
