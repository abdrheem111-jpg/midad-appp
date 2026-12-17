// 5.3 «صوت طبيعي»: what made Khalfoun sound like a robot, each reproduced on the real pipeline
// (reply text → speakableText → voiceChunks → the offline engine's text), then a stress run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { speakableText } from '../src/renderer/voice-out.js';
import { prepareForTTS, voiceChunks, clauseCut, CHUNK_MAX } from '../src/core/voice-text.js';
import { cleanForSpeech, sayLatin, tidySpoken, LETTER_NAMES } from '../src/core/speech-clean.js';
import { engineText, speechRms, tidySamples, LOCAL_VOICES, LOCAL_VOICE_IDS } from '../src/main/voice/local-voice.js';

const say = (t) => speakableText(t);
const LEAK = /[A-Za-z]|[^\s\p{Script=Arabic}\p{M}،,.!?؟:\n…]/u;

// ------------------------------------------------------------------ what is read out

test('a Markdown bullet is never read as «ناقص», and bold, headings and quotes are not read', () => {
  const out = say('- أولاً: نحدد المجهول\n- ثانياً: نعزله\n* نتحقق\n## الخلاصة\n> **مهم:** نراجع');
  assert.doesNotMatch(out, /ناقص/);
  assert.doesNotMatch(out, /[-*#>]/);
  assert.equal(out, 'أولا: نحدد المجهول\nثانيا: نعزله\nنتحقق\nالخلاصة\nمهم: نراجع');
});

test('a minus sign in maths is still «ناقص» / «سالب» (only a bullet at the start of a line goes)', () => {
  assert.equal(say('س² - 9 = 0'), 'سين تربيع ناقص تسعة يساوي صفر');
  assert.match(say('العدد -12 سالب'), /سالب اثنا عشر/);
});

test('a web or mail address is «الرابط», never spelt; a Markdown link keeps its words', () => {
  assert.equal(say('شاهد الرابط https://example.com/lesson للتفاصيل.'), 'شاهد الرابط للتفاصيل.');
  assert.equal(say('ادخل https://www.desmos.com/calculator'), 'ادخل الرابط');
  assert.equal(say('اقرأ [الدرس الثالث](https://a.b/c) قبل الدرس'), 'اقرأ الدرس الثالث قبل الدرس');
  assert.doesNotMatch(say('راسلني على teacher@school.om'), /[A-Za-z@]/);
});

test('a table is read row by row, not as «القيمة المطلقة»', () => {
  const out = say('| العدد | مربعه |\n|---|---|\n| 3 | 9 |');
  assert.doesNotMatch(out, /القيمة المطلقة|\|/);
  assert.equal(out, 'العدد، مربعه\nثلاثة، تسعة');
});

test('arrows of a solution are words: «⇐» يعطي, «⇔» يكافئ', () => {
  assert.equal(say('2س = 8 ⇐ س = 4'), 'اثنين سين يساوي ثمانية يعطي سين يساوي أربعة');
  assert.match(say('س + 1 = 3 ⇔ س = 2'), /يكافئ/);
});

test('no Latin letter reaches the voice: f(x), brand names, capitals, short forms', () => {
  assert.equal(say('الدالة f(x) = 2x + 1'), 'الدالة إف إكس يساوي اثنين إكس زائد واحد');
  assert.equal(say('استخدم Desmos أو GeoGebra'), 'استخدم ديزموس أو جيوجبرا');
  assert.equal(say('e.g. الأعداد الزوجية'), 'مثلا الأعداد الزوجية');
  assert.equal(sayLatin('HTML'), 'إتش تي إم إل');
  assert.equal(sayLatin('a'), LETTER_NAMES.a);
  assert.doesNotMatch(say('Hello يا شباب, this is Khalfoun vs Zorro etc.'), /[A-Za-z]/);
});

test('answer choices are said by the letter name; «أ» keeps its vowels (not «ألْف», a thousand)', () => {
  assert.equal(say('الإجابة (ب) صحيحة'), 'الإجابة باء صحيحة');
  assert.equal(say('ج) 12 سم ب) 15 سم أ) 18 سم'), 'جيم اثنا عشر سنتيمتر باء خمسة عشر سنتيمتر أَلِف ثمانية عشر سنتيمتر');
  assert.match(say('تمرين 3 (أ)'), /أَلِف/);
  // a letter inside a bracketed sum is an unknown, not a choice
  assert.doesNotMatch(say('(س + ج) × 2'), /جيم/);
});

test('degrees agree with their count; an angle before an unknown is not Celsius', () => {
  assert.equal(say('درجة الحرارة -5°'), 'درجة الحرارة سالب خمس درجات');
  assert.equal(say('الزاوية 2°'), 'الزاوية درجتين');
  assert.equal(say('مجموع الزوايا 180°'), 'مجموع الزوايا مئة وثمانين درجة');
  assert.doesNotMatch(say('12° س² + 1'), /مئوية/);
  assert.match(say('الحرارة 30°م'), /مئوية/);
});

test('a digit against a one-letter unknown is two words («2ن» → «اثنين ن»)', () => {
  assert.equal(say('الحد العام 2ن + 1'), 'الحد العام اثنين ن زائد واحد');
});

test('punctuation is said once: «!!» «!», «؟!» «؟»; a mid-line «...» stays a dramatic pause', () => {
  assert.equal(say('ممتاز يا أحمد!! 🎉🎉'), 'ممتاز يا أحمد!');
  assert.equal(say('صح؟! متأكد'), 'صح؟ متأكد');
  assert.equal(tidySpoken('طبول... الدور على أحمد!'), 'طبول... الدور على أحمد!');
  assert.equal(tidySpoken('، بداية'), 'بداية');
});

test('an unknown in braces or brackets is still «سين» (it used to be left a bare letter)', () => {
  assert.equal(say('{س} + 1'), 'سين زائد واحد');
  assert.equal(say('[س] = 2'), 'سين يساوي اثنين');
  assert.equal(prepareForTTS('[happy] برافو'), 'برافو', 'feeling tags are still dropped');
});

test('cleanForSpeech leaves plain Arabic and maths untouched', () => {
  const plain = 'نضرب البسط في البسط، والمقام في المقام. 3/4 + 1/4 = 1';
  assert.equal(cleanForSpeech(plain), plain);
});

// ------------------------------------------------------------------ how it is cut

test('a long sentence is cut after a comma or before a joining word, never mid-phrase', () => {
  const s = 'قبل كل شي خلونا نراجع. نضرب البسط في البسط والمقام في المقام ثم نبسط الكسر إلى أبسط صورة ممكنة لأن الكسر المبسط أسهل في المقارنة وبعدين نتحقق من الجواب مع بعض في الدفتر ونكتب الخطوات كاملة بشكل مرتب وواضح عشان المعلم يقدر يصحح بسهولة ونعرف وين الغلط لو صار فيه غلط في الحل ونرجع للقاعدة إذا نسينا شي من الخطوات اللي درسناها الأسبوع الماضي.';
  const chunks = voiceChunks(s, { max: 240 });
  assert.ok(chunks.every((c) => c.length <= 240));
  // before: «… لو صار فيه | غلط في الحل»
  assert.ok(!chunks.some((c) => /فيه$/.test(c)), chunks.join(' | '));
  // every cut is at a sentence end, after a clause mark, or before a joining word
  chunks.slice(0, -1).forEach((c, i) => assert.ok(/[.؟!،]$/u.test(c) || /^(?:عشان|لأن|ثم|وبعدين|و\S)/u.test(chunks[i + 1]), `${c} | ${chunks[i + 1]}`));
  const withComma = 'أول شي نجمع الحدود المتشابهة في الطرف الأيسر من المعادلة كلها، وبعدين ننقل الأعداد الثابتة للطرف الأيمن مع تغيير الإشارة لكل عدد ننقله من مكانه';
  assert.equal(clauseCut(withComma, 100), withComma.indexOf('،') + 1);
});

test('the offline voice starts with a short first clause (heard in about a second), the cloud keeps one tune', () => {
  const long = 'عشان نحل هذي المعادلة لازم أول شي نجمع الحدود المتشابهة في الطرف الأيسر، وبعدين ننقل الأعداد الثابتة للطرف الأيمن مع تغيير الإشارة، ثم نقسم الطرفين على معامل سين.';
  const off = voiceChunks(long, { max: CHUNK_MAX.offline });
  assert.ok(off[0].length <= 90 && off[0].length >= 20, off[0]);
  assert.equal(off.join(' '), long, 'nothing lost or doubled');
  assert.deepEqual(voiceChunks(long, { max: CHUNK_MAX.azure }), [long], 'the cloud gets the sentence whole');
  // a short first sentence still goes alone, as before
  assert.equal(voiceChunks('هلا! ' + long, { max: CHUNK_MAX.offline })[0], 'هلا!');
});

// ------------------------------------------------------------------ the offline engine

test('engine text: marks the engine has no sound for become pauses; a lone «و» joins its word', () => {
  assert.equal(engineText('نجمع؛ ثم نقسم'), 'نجمع، ثم نقسم');
  assert.equal(engineText('طبول... الدور على أحمد!'), 'طبول، الدور على أحمد!');
  assert.equal(engineText('سطر أول\nسطر ثاني.\nثالث'), 'سطر أول. سطر ثاني. ثالث');
  assert.equal(engineText('واحد و سبعة عشر'), 'واحد وسبعة عشر');
  assert.equal(engineText('نعم…'), 'نعم.');
});

test('the offline voice sends the engine its own text', async () => {
  const { createLocalVoice } = await import('../src/main/voice/local-voice.js');
  const { mkdtemp, mkdir, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { EventEmitter } = await import('node:events');
  const { LOCAL_MODEL } = await import('../src/main/voice/local-voice.js');
  const dir = await mkdtemp(join(tmpdir(), 'k530-'));
  await mkdir(join(dir, LOCAL_MODEL.folder), { recursive: true });
  for (const f of LOCAL_MODEL.files) await writeFile(join(dir, LOCAL_MODEL.folder, f), 'x');
  const seen = [];
  const lv = createLocalVoice({ dir, makeWorker: () => {
    const w = new EventEmitter();
    w.postMessage = (m) => { seen.push(m); setImmediate(() => w.emit('message', { id: m.id, ok: true, samples: Float32Array.from({ length: 4410 }, (_, i) => 0.3 * Math.sin(i / 5)), sampleRate: 44100 })); };
    w.terminate = () => {};
    return w;
  } });
  assert.ok((await lv.speak('واحد و اثنين؛ ثلاثة')).ok);
  assert.equal(seen[0].text, 'واحد واثنين، ثلاثة');
  lv.close();
});

test('loudness is the speech, not its pauses: a piece with a long pause is not pushed louder', () => {
  const rate = 8000;
  const tone = (n, a) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(i / 3));
  const steady = tone(8000, 0.2);
  const paused = new Float32Array(16000); paused.set(tone(4000, 0.2), 0); paused.set(tone(4000, 0.2), 12000);
  assert.ok(Math.abs(speechRms(steady, rate) - speechRms(paused, rate)) < 0.01, 'the same voice level');
  const a = tidySamples(steady, rate); const b = tidySamples(paused, rate);
  const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(Math.abs(peak(a) - peak(b)) < 0.02, `${peak(a)} vs ${peak(b)}`);
  assert.equal(speechRms(new Float32Array(0), rate), 0);
});

test('a child-range voice is offered beside the boy voice (the boy stays the default)', () => {
  assert.equal(LOCAL_VOICES[0].id, 'boy');
  const kid = LOCAL_VOICES.find((v) => v.id === 'kid');
  assert.ok(kid && kid.pitch > 1 && kid.sid <= 4, 'a woman\'s voice raised a little: a child\'s pitch');
  assert.ok(LOCAL_VOICE_IDS.includes('kid'));
});

// ------------------------------------------------------------------ stress

/** A small seeded random source, so a failure can be run again exactly. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

test('stress: 400 generated teacher replies — no error, nothing unspeakable, chunks within limits, idempotent, fast', () => {
  const r = rng(530);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const n = () => String(Math.floor(r() * (r() < 0.5 ? 20 : 50000)));
  const ar = (s) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  const parts = [
    () => `${n()}س + ${n()} = ${n()}`, () => `${n()}/${n()}`, () => `${n()}.${n()}`, () => `-${n()}`, () => `${n()}%`, () => `-${n()}°`,
    () => `س² - ${n()}س + ${n()} = 0`, () => `(${n()} + ${n()}) × ${n()}`, () => `${n()} ÷ ${n()}`, () => `√${n()}`, () => `${n()} سم²`,
    () => `f(x) = ${n()}x + ${n()}`, () => `${n()}:${n()}`, () => `${n()} ر.ع`,
    () => pick(['**مهم:**', '### الخطوة', '- ', '* ', '1. ', '> ', '`كود`', '[رابط](https://a.b/c)', 'https://www.moe.gov.om', 'teacher@school.om', '✅', '❌',
      '👍🏽', '😊', '🎉', '→', '⇐', '←', '⇔', '≈', '∴', '•', '…', '...', '!!', '؟!', '(أ)', 'ب)', 'e.g.', 'i.e.', 'etc.', 'vs', 'GeoGebra', 'Desmos',
      'Excel', 'PDF', 'AI', 'OK', 'Wi-Fi', 'x^2', 'y_1', 'a²+b²=c²', '2x', '3y', 'π', '∞', '≠', '≤', '|−3|', '10^-2', 'ن', 'أ_ن', '١٥/٣/٢٠٢٦',
      '10:30', '#رياضيات', '@خلفون', '&', '$5', '€', '~', '“اقتباس”', '«قوس»', '{س}', '[ملاحظة]', '| أ | ب |', '|---|---|', '\t', '\n\n', 'ههههه', 'طيييب', 'همم،']),
    () => pick(['نجمع البسط مع البسط', 'انتبهوا يا شباب', 'الجواب صحيح', 'هل فهمتوا؟', 'ممتاز!', 'خلنا نشوف', 'المعادلة التربيعية لها حلين',
      'نعوض في المعادلة', 'الحين دورك', 'زين،', 'أحسنت يا محمد', 'نرسم المستقيم', 'الكسر في أبسط صورة', 'عشان نتأكد من الحل', 'وبعدين نقسم على اثنين']),
  ];
  const t0 = Date.now();
  let count = 0;
  for (let i = 0; i < 400; i += 1) {
    let text = Array.from({ length: 2 + Math.floor(r() * 10) }, () => pick(parts)()).join(pick([' ', ' ', '، ', '. ', '\n']));
    if (r() < 0.4) text = ar(text);
    const spoken = say(text);
    assert.equal(typeof spoken, 'string');
    assert.doesNotMatch(spoken, LEAK, `${JSON.stringify(text)} → ${JSON.stringify(spoken)}`);
    assert.doesNotMatch(spoken, /^[،,.!?؟:]|  /, spoken);
    assert.equal(prepareForTTS(spoken), spoken, `idempotent: ${JSON.stringify(spoken)}`);
    for (const [, max] of Object.entries(CHUNK_MAX)) {
      const chunks = voiceChunks(spoken, { max });
      assert.ok(chunks.every((c) => c.length > 0 && c.length <= max), `${max}: ${chunks.map((c) => c.length)}`);
      assert.equal(chunks.join(' ').replace(/\s+/g, ' '), spoken.replace(/\s+/g, ' '), 'nothing lost or added by cutting');
      for (const c of chunks) {
        const e = engineText(c);
        assert.doesNotMatch(e, /[؛…\n]/);
        assert.ok(e.length > 0);
      }
    }
    count += 1;
  }
  assert.equal(count, 400);
  assert.ok(Date.now() - t0 < 20000, `bounded time: ${Date.now() - t0} ms`);
});
