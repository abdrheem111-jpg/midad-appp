// 3.39 «اختبار سمع عُماني ثابت»: 60 fixed Omani classroom sentences the teacher reads once into
// the microphone. Every speech engine Khalfoun can use (Whisper on the PC, Azure, Gemini…) then
// hears the same 60 clips, and a board shows each one's word and letter error rates and the
// sentences it got most wrong — so the choice of «أذن» is made on his own voice and dialect, not
// on a generic benchmark. The sentences are our own, written for this test.

export const OMANI_BENCH = [
  // commands to Khalfoun
  'يا خلفون افتح الباوربوينت حق درس الكسور',
  'خلفون كبر الشاشة شوي',
  'سكر هالنافذة وافتح المتصفح',
  'وين وقفنا الحصة اللي فاتت',
  'اكتب على السبورة السؤال الثاني',
  'امسح اللي كتبته وارجع للصفحة الأولى',
  'شغل المؤقت خمس دقايق',
  'اختار لي طالب عشوائي',
  'حط نجمة للفريق الثالث',
  'وقف لحظة خلني أشرح',
  'كمل',
  'عيدها مرة ثانية بشويش',
  'وريني الحل خطوة خطوة',
  'ابغاك تسوي اختبار قصير عشر أسئلة',
  'احفظ الدرس في ملف الصف العاشر',
  // maths read aloud
  'اثنين س زائد ثلاثة يساوي أحد عشر',
  'س تربيع ناقص تسعة يساوي صفر',
  'ثلاثة أرباع زائد ربع كم يساوي',
  'الجذر التربيعي لمية وأربعة وأربعين',
  'خمسة وعشرين بالمية من ثمانين',
  'مساحة المثلث تساوي نص القاعدة في الارتفاع',
  'الزاوية القائمة تسعين درجة',
  'ميل الخط المستقيم اثنين على ثلاثة',
  'ص يساوي اثنين س ناقص واحد',
  'مشتقة س تكعيب ثلاثة س تربيع',
  'المتوسط الحسابي للأعداد أربعة وستة وثمانية',
  'حجم الأسطوانة باي نق تربيع في ع',
  'سبعة ضرب ثمانية ستة وخمسين',
  'كسر ثلاثة على خمسة نحوله لعدد عشري',
  'المتباينة س أكبر من أو يساوي خمسة',
  // classroom talk
  'يا شباب ركزوا معي شوي',
  'من يعرف الجواب يرفع يده',
  'أحسنت يا سالم كفو عليك',
  'ما عليه جرب مرة ثانية',
  'طلعوا الكتاب صفحة اثنين وأربعين',
  'الواجب التمارين من واحد لين خمسة',
  'بكرة عندنا اختبار قصير في الوحدة الثالثة',
  'اللي خلص يجيب دفتره',
  'افتحوا الدفاتر وانقلوا المسألة',
  'هدوء لو سمحتوا',
  'منو ما فهم يقول لي',
  'خلونا نراجع درس أمس بسرعة',
  'الحين نبدأ الدرس الجديد',
  'شوفوا هالرسمة زين',
  'تعال يا محمد حل على السبورة',
  // Omani words and places
  'الفلج يصب في الخزان كل ساعة أربعين لتر',
  'اشترينا حلوى عمانية بخمسة ريال وميتين بيسة',
  'المسافة من مسقط لنزوى مية وستين كيلو',
  'قلعة نزوى فيها أربع بوابات',
  'التمر في السبلة على صحون',
  'الخنجر العماني زاويته منفرجة',
  'نوزع الخبز بالتساوي على ستة',
  'درجة الحرارة في صلالة خمسة وعشرين',
  // mixed and hard
  'افتح ملف الإكسل حق درجات الصف التاسع واحد',
  'ارسم دائرة نصف قطرها أربعة سنتيمتر',
  'حول الجدول لرسم بياني بالأعمدة',
  'قرب على النقطة اللي فوق يمين',
  'خلفون ليش نقلب إشارة المتباينة لما نضرب في سالب',
  'اعطني ثلاث مستويات من نفس السؤال',
  'سجل إن الصف فهم سبعة من عشرة',
];

const TASHKEEL = /[ً-ْٰـ]/g;
const AR = '٠١٢٣٤٥٦٧٨٩';

/** Text made comparable: no tashkeel or punctuation, one alef, ى→ي, ة→ه, Arabic digits → Latin. */
export function benchNormalize(text) {
  return String(text || '')
    .replace(TASHKEEL, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Edit distance between two sequences. */
export function editDistance(a, b) {
  const m = a.length; const n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** Word and letter errors of one sentence: {wordErr, words, charErr, chars}. */
export function sentenceErrors(ref, hyp) {
  const r = benchNormalize(ref); const h = benchNormalize(hyp);
  const rw = r ? r.split(' ') : []; const hw = h ? h.split(' ') : [];
  const rc = Array.from(r.replace(/ /g, '')); const hc = Array.from(h.replace(/ /g, ''));
  return { wordErr: editDistance(rw, hw), words: rw.length, charErr: editDistance(rc, hc), chars: rc.length };
}

/**
 * The board. results: [{engine, n (1-based sentence number), text, ms?, error?}].
 * @returns {{engine: string, wer: number, cer: number, done: number, failed: number, ms: number, worst: {n: number, ref: string, hyp: string, wer: number}[]}[]}
 */
export function benchBoard(results, sentences = OMANI_BENCH) {
  const by = new Map();
  for (const r of results || []) {
    if (!r || !r.engine || !(r.n >= 1 && r.n <= sentences.length)) continue;
    if (!by.has(r.engine)) by.set(r.engine, []);
    by.get(r.engine).push(r);
  }
  const rows = [];
  for (const [engine, list] of by) {
    let we = 0; let w = 0; let ce = 0; let c = 0; let ms = 0; let msN = 0; let failed = 0;
    const per = [];
    for (const r of list) {
      const ref = sentences[r.n - 1];
      if (r.error) { failed += 1; const e = sentenceErrors(ref, ''); we += e.wordErr; w += e.words; ce += e.charErr; c += e.chars; per.push({ n: r.n, ref, hyp: '', wer: 1 }); continue; }
      const e = sentenceErrors(ref, r.text);
      we += e.wordErr; w += e.words; ce += e.charErr; c += e.chars;
      if (Number.isFinite(r.ms)) { ms += r.ms; msN += 1; }
      per.push({ n: r.n, ref, hyp: String(r.text || ''), wer: e.words ? e.wordErr / e.words : 0 });
    }
    per.sort((a, b) => b.wer - a.wer || a.n - b.n);
    rows.push({ engine, wer: w ? Math.round((we / w) * 1000) / 10 : 0, cer: c ? Math.round((ce / c) * 1000) / 10 : 0, done: list.length, failed, ms: msN ? Math.round(ms / msN) : 0, worst: per.filter((p) => p.wer > 0).slice(0, 5) });
  }
  return rows.sort((a, b) => a.wer - b.wer || a.cer - b.cer);
}

/** The board in a few Arabic lines for the teacher. */
export function boardText(rows) {
  if (!rows.length) return 'ما فيه نتائج بعد: سجّل الجمل أول.';
  const ar = (n) => String(n).replace(/\d/g, (d) => AR[d]);
  return rows.map((r, i) => `${ar(i + 1)}. ${r.engine}: أخطاء الكلمات ${ar(r.wer)}٪، الحروف ${ar(r.cer)}٪${r.ms ? `، ${ar((r.ms / 1000).toFixed(1))} ث للجملة` : ''}${r.failed ? `، فشل في ${ar(r.failed)}` : ''}`).join('\n');
}
