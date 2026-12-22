// Khalfoun 5.13 «خلفون حي»: what a sentence MEANS for his body. The director asks this file which
// gestures a spoken line offers, when in the line, and how sure we are. It reads whole phrases, not
// single words: «ما تساوي» is not "equal", «أكبر من أو تساوي» is a comparison, «نفس الجهة» is not an
// equality, «قبل ما نقسم» divides nothing, «زايد ٢٤ رجل» is a surplus, «في القلب» has no plus in it.
//
// Tested on lines written by people who did not know the gestures (tests/alive-sense-513.test.js).
// Omani and standard Arabic first; the common maths words in English too. Pure: strings in, data out.

const AR = '٠١٢٣٤٥٦٧٨٩';
/** One spelling for the forms people write: no vowel marks, one alef, ة→ه, ى→ي. */
export const plain = (w) => String(w).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[٠-٩]/g, (d) => AR.indexOf(d)).toLowerCase();
const SMALL = { واحد: 1, وحده: 1, اثنين: 2, اثنان: 2, ثنتين: 2, ثلاثه: 3, ثلاث: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5 };
const WORDS = /^(صفر|واحد|وحده|اثن|ثنت|ثلاث|اربع|خمس|ست|سبع|ثمان|تسع|عشر|ميه|ميت|مايه|الف|مليون|نص|ربع|ثلث)/;
const SYMBOL = /^(\d*(س|ص|ع|[a-z])[²³]?|جذر|سين|تربيع|تكعيب|ثابت)$/;

/** Words whose first و/ف is their own letter. */
const OWN = /^(فكر|فوق|فرق|فرع|فصل|فلج|فلوس|فعل|فاعل|فاصل|فتر|فيزي|فهم|فوتو|فولت|فاتور|وزن|وزع|وسط|وسيط|وقت|وحد|ورق|وجه|واحد|واقف|وصل|وضع|وضوح|وراث|وادي|ولد|وليد|والد|وتر|وحل|وريد|فضاء|فايز|فرد|فقر)/;
/** The line as words with the time each starts (0..1), its bare form, and where a clause ends. */
export function words(say) {
  const out = []; const text = String(say || ''); const total = text.length || 1; const re = /\S+/g; let m;
  while ((m = re.exec(text))) {
    const raw = m[0]; const w = plain(raw.replace(/([ا|إ]بد)أ/, '$1ء')) // «ابدأ» (start) is not «أبدًا» (never)
     .replace(/[^\p{L}\p{N}.٫,/+=×÷−-]/gu, '').replace(/^[.,،-]+|[.,،]+$/g, ''); if (!w) { if (/[،,:؛;.!؟?…—-]/.test(raw) && out.length) out[out.length - 1].end = true; continue; }
    const b0 = OWN.test(w) ? w : w.replace(/^[وف](?=.{3})/, ''); const b1 = b0.replace(/^(?:[بلك]?ال|لل|هال)(?=.{2})/, ''); const bare = b1 !== b0 ? b1 : b0.replace(/^[بلك](?=.{3})/, (x) => (/^(كثير|كبير|كلهم|كتل|كره|كرات|كسر|كسور|كميه|بارد|بحار|بعيد|بطي|بحر|بعد|بعض|باقي|بقي|لازم|لكن|لون|ليل|ليست|كهرب|كوكب|كيلو|بيت|بدون|بسرعه|كامل|كانت)/.test(b0) ? x : ''));
    out.push({ raw, w, b: bare, at: m.index / total, num: /^[وف]?[-−]?\d+([.,٫/]\d+)?$/.test(w) || (WORDS.test(b0) && !/^(ثلاثا|واحده?ت)/.test(b0)), end: /[،,:؛;.!؟?…]$/.test(raw), shadda: /ّ/.test(raw) });
  }
  return out;
}

const NOT = /^([وف]?ما|مو|مب|مش|مهو|ماهو|مهي|ليس|ليست|ليسوا|لا|بدون|بلا|غير|محد|لم|لن|not|no|never|without)$/;
/** After these, «ما» is not a negation (كل ما ارتفع، بعد ما نجمع، مثل ما). */
const NOT_A_NOT = /^[وف]?(كل|بعد|مثل|عند|وقت|اول|حسب|بين|لحد|لين|مهما|كيف|زي)$/;
const TWINS = /^(عدد|قيمه|طول|كميه|مقدار|ناتج|شي|شيء|كتله|سعر|نسبه|مساحه|حجم|عرض|نتيجه|وزن|جواب|سرعه|ارتفاع|زاويه|فرصه|لحظه|وقت|محيط|number|size|value|amount|thing|answer)$/;

/** Rule: g (gesture), k (how much it is worth), re (on the bare word), and what the words around must be. */
const RULES = [
  // the operations: the heart of a maths line
  ['flip', 3.5, /^(ينقلب|تنقلب|نقلب\S*|اقلب\S*|انقلب\S*|قلبنا\S*|مقلوب\S*|ينعكس|تنعكس|انعكاس|نعكس\S*|عكس\S*|معكوس\S*|flip|reverse|opposite)$/, (c) => !/^(صحيح|هذا|ساعه|عقارب)$/.test(c.n1.b)],
  ['swap', 3.5, /^(تتبدل|يتبدل|نبدل|بدلنا|يتبادل\S*|تتبادل\S*|تبديل|swap)$/], ['flip', 2.7, /^(يتحول|تتحول|نحول\S*|حولنا\S*|تحويل|يصير بدال|convert|becomes?)$/],
  ['gather', 3.3, /^(ن?جمع(نا|هم|ها|هن|ه|وا)?|نجمع(هم|ها|هن|ه|وا)?|تجمع|يجمع|تتجمع|يتجمع|يجتمع\S*|تجتمع|اجمع\S*|مجموع(ه|ها|هم|هن|ك|نا)?|جمع|نضيف\S*|ضفنا|اضف\S*|يضاف|نضم\S*|يتحد\S*|تتحد|وحد|يوحد\S*|توحد\S*|اتحاد|اتحد\S*|اجمالي|يلتقي|يلتقو\S*|تلتقي|يلتقوا|تقارب|نلصق\S*|تلتصق|add|plus|sum|together|total|altogether)$/, (c) => !(c.words && /جمع/.test(c.b)) && !(c.words && /^(اضف|نضيف|يضاف|ضفنا)/.test(c.b))],
  ['gather', 3.2, /^(زايد|زاءد|زد|زائد)$/, (c) => (c.p1.num || SYMBOL.test(c.p1.b)) && (c.n1.num || SYMBOL.test(c.n1.b) || c.n1.w === '')],
  ['remain', 2.6, /^(باقي\S{0,3}|يتبقي|تبقت|left)$/, (c) => !/^(مثل|هنا|في)$/.test(c.n1.b)], ['remain', 2.8, /^(يبقي|تبقي|بقي|بقت|بقوا)$/, (c) => [c.n1, c.n2].some((x) => x.num || SYMBOL.test(x.b)) || c.p1.b === 'كم' || c.p1.b === 'كره'], ['versus', 2.6, /^(زايد|زاءد)$/, (c) => c.p1.b === 'يعني' && c.n1.num],
  ['gather', 2.9, /^(بعض|سوا)$/, (c) => c.b === 'سوا' ? c.p1.w !== 'ما' : c.p1.b === 'مع'],
  ['take', 3.3, /^(نطرح\S*|اطرح\S*|طرحنا\S*|طرح|نشيل\S*|شلنا\S*|نحذف\S*|حذفنا|نسحب\S*|سحبنا\S*|ناخذ\S*|ياخذ\S*|تاخذ\S*|اخذنا|نفقد|نخصم\S*|ننقص\S*|نقصنا|subtract|minus|remove|take)$/, (c) => !/^[ينتا]ا?خذ/.test(c.b) || (!/[a-z]/.test(c.n1.w) && [c.n1, c.n2, c.n3].some((x) => /^(من\S{0,3}|حصت\S*|حق\S*)$/.test(x.w)) && !/^(يوم|ساع\S*|دقي\S*|سن\S*|شهر|اسبوع|وقت)$/.test(c.n2.b))],
  ['take', 3.2, /^(ناقص)$/, (c) => (c.p1.num || SYMBOL.test(c.p1.b)) && (c.n1.num || SYMBOL.test(c.n1.b))],
  ['times', 3.2, /^(نضرب\S*|اضرب\S*|ضربنا\S*|[تين]نضرب\S*|انضرب\S*|مضروب\S*|ضرب|ضعف\S*|اضعاف|يتضاعف|تتضاعف|نضاعف|مضاعف\S*|times|multiply|double|twice)$/, (c) => c.n1.b !== 'مشترك'],
  ['times', 2.8, /^(في)$/, (c) => (c.p1.num || SYMBOL.test(c.p1.b)) && (c.n1.num || SYMBOL.test(c.n1.b))],
  ['middle', 2.9, /^(نص|نصف|منتصف\S*|وسط|middle|centre|center)$/, (c) => (/^(النص|النصف|الوسط)$/.test(c.w) && c.p1.b === 'في') || (/^بالن/.test(c.w) && !/قسم/.test(c.p1.b)) || /^منتصف/.test(c.b)], ['half', 3.3, /^(نص|نصه|نصها|نصهم|نصين|نصف|نصفه|نصفها|نصفين|half|halves)$/, (c) => !/^(قطر\S*|نهار|ليل|كره|سنه)$/.test(c.n1.b)],
  ['cut', 3.1, /^(نقسم\S*|اقسم\S*|قسمنا\S*|يقسم|تقسم|ينقسم\S*|تنقسم\S*|قسمه|مقسوم\S*|نوزع\S*|وزعنا\S*|توزيع|نقطع\S*|قطعنا\S*|نجزي\S*|نجزء\S*|نفكك\S*|تفكك|تتفكك|تحلل|divide|split|cut|share)$/],
  ['cut', 1.2, /^(ربع|ثلث|ارباع|اثلاث|اخماس|كسر|جزء|اجزاء|حصص|قطع|قطعه|شريحه|شرايح)$/],
  // the same, or not
  ['equal', 3.1, /^(يساوي|تساوي|يتساوي|تتساوي|يتساوو\S*|نساوي\S*|متساوي|متساويه|متساوين|متساويين|متساويات|متساويتين|يعادل\S*|تعادل\S*|متعادل\S*|تكافي|يكافي|متكافي\S*|توازن|متوازن\S*|يتوازن|تتوازن|يتزن|متطابق\S*|تطابق|متماثل\S*|equal|equals|same)$/, (c) => !(/^ال/.test(c.w) && /^(اضلاع|ساقين|ضلعين|زوايا)$/.test(c.n1.b))], ['equal', 2.6, /^(يوافق\S*|توافق\S*|يطابق\S*|تطابق\S*|يناسب|تناسب)$/, (c) => !/^ال/.test(c.w)],
  ['equal', 3, /^(نفس)$/, (c) => TWINS.test(c.n1.b)], ['equal', 3, /^(نفسه|نفسها)$/, (c) => /^(هو|هي)$/.test(c.p1.b)],
  ['equal', 3, /^(قد|كثر)$/, (c) => /^(هذا|هذي|ضلع|واحد|بعض)$/.test(c.n1.b) || /^(هذا|هذي)$/.test(c.n1.b)],
  ['steady', 2.9, /^(ثابت|ثابته|واقف|واقفه|ساكن|ساكنه|constant|fixed)$/, (c) => !c.words && c.n1.w === '' && !/^(حد|عدد|رقم|زايد|ناقص)$/.test(c.p1.b)], ['steady', 2.8, /^(نفسه|نفسها)$/, (c) => c.end && c.i === 1 && !/^ب/.test(c.w)],
  // comparing
  ['versus', 3.1, /^(اكبر|اصغر|اكثر|اقل|اطول|اقصر|اثقل|اخف|اعلي|اوطي|اسرع|ابطا|ابعد|اقرب|احر|ابرد|اوسع|اغلي|ارخص|greater|less|more|bigger|smaller|than)$/, (c) => (/^(من|than)$/.test(c.n1.w) && (!c.n2.num || c.p1.num || SYMBOL.test(c.p1.b)) && !/^(قبل|بعد|من|منذ|حوالي)$/.test(c.p1.b)) || /^من(ه|ها|هم)$/.test(c.n1.w)],
  ['versus', 2.7, /^(اكبر|اصغر|اكثر|اقل|اطول|اقصر|اثقل|اخف|اعلي|ابطا|ابعد|اقرب|اغلي|ارخص)$/, (c) => c.n1.w === '' && !/^(ال)/.test(c.w) && c.p1.w !== 'او'], ['versus', 3.1, /^(نقارن\S*|قارنوا|مقارنه|فرق|بينما|compare|difference|versus)$/, (c) => c.b !== 'فرق' || /^(ال|بين)/.test(c.w) || c.n1.w === 'بين'],
  // where, and which way
  ['right', 2.8, /^شرق$/, (c) => /^(كم|كيلو|متر|الي|نحو)$/.test(c.p1.b)], ['left', 2.8, /^غرب$/, (c) => /^(كم|كيلو|متر|الي|نحو)$/.test(c.p1.b)], ['right', 3.3, /^(يمين|ليمين|يمينه|يمينها|right)$/, (c) => !c.body && !/^(زاويه|صح|all)$/.test(c.p1.b) && !/^(angle|now|answer)$/.test(c.n1.w)], ['left', 3.3, /^(يسار|ليسار|يساره|يسارها|شمال|left)$/, (c) => !c.body && (c.b !== 'شمال' || false)],
  ['up', 3, /^(يرتفع\S*|ترتفع|ارتفع\S*|يصعد\S*|تصعد|صعد\S*|يتبخر\S*|تتبخر|تبخر|يعلي|يطير|تطير|طار|يزيد\S*|تزيد|زاد|زادت|زادوا|يزداد|تزداد|نزيد\S*|نمشي لفوق|غلت|يغلي|ينمو|تنمو|rise|rises|increase|increases|grow|grows|up)$/], ['up', 2.9, /^(فوق)$/, (c) => /^(ل|الي)$/.test(c.p1.w) || /^لفوق$/.test(c.w)], ['up', 2.6, /^(اعلي|قمه|قمته|شمال)$/, (c) => !/^من/.test(c.n1.w) && (c.b !== 'شمال' || /^(كم|كيلو|متر|الي|نحو)$/.test(c.p1.b) || /^لل/.test(c.w))], ['vert', 2.2, /^(ارتفاع|ارتفاعه|ارتفاعها)$/],
  ['down', 3, /^(ينزل(وا|ها|ه)?|تنزل|ننزل|نزل(ت|وا|نا|ها|ه)?|انزل|ادني|ينخفض\S*|تنخفض|انخفض\S*|يهبط\S*|تهبط|هبط\S*|يسقط\S*|تسقط|سقط\S*|سقوط|يطيح\S*|تطيح|طاح\S*|يغرق|تغرق|ينحدر|يقل|تقل|ينقص|تنقص|نقص|نقصت|رخصت|تترسب|يترسب|falls?|drops?|decreases?|sinks?|down)$/], ['down', 3, /^قلت$/, (c) => c.shadda], ['down', 2.9, /^(تحت)$/, (c) => /^لتحت$/.test(c.w)], ['down', 2.4, /^(عمق|عميق|عميقه|قاع|اسفل|جنوب)$/, (c) => c.b !== 'جنوب' || /^(كم|كيلو|متر|الي|نحو)$/.test(c.p1.b)],
  ['slope', 3.1, /^(مايل|مايله|ميل|ميله|ميلان|نميل|يميل|تميل|منحدر|انحدار|slope|tilt|tilted|slanted)$/], ['vert', 3, /^(عمودي|عموديه|راسي|راسيه|vertical)$/], ['line', 2.5, /^(مستقيم|افقي|افقيه|مسطح|مسطحه|مستوي|horizontal|straight|flat)$/, (c) => !/^(غير)$/.test(c.p1.b)], ['line', 2.6, /^خط$/, (c) => /^(واحد|مستقيم)$/.test(c.n1.b)],
  ['circle', 2.8, /^(تدور|يدور|دوران|يلف|تلف|نلف|دوره|حول|عقارب|rotate|rotates|spins?|orbits?|around|cycle)$/, (c) => (c.b !== 'حول' || !c.n1.num) && !(/^(ندور|يدور|تدور)$/.test(c.b) && /^(علي|عن|له)$/.test(c.n1.b)) && (!/^[يتن]لف$/.test(c.b) || [c.n1, c.n2, c.n3].some((x) => /^(حول\S*|درجه|نفسها|نفسه|دوره)$/.test(x.b) || x.num))],
  ['near', 2.8, /^(نقرب|يقرب|تقرب)$/, (c) => /^من/.test(c.n1.w)], ['near', 2.7, /^(يقترب\S*|تقترب|نقترب|قرب|قريب|قريبه|جنب|closer|near)$/, (c) => c.b !== 'جنب'], ['long', 2.4, /^(بعيد|بعيده|يبتعد\S*|تبتعد|طويل|طويله|مسافه|امتداد|يمتد|تمتد|far|long|distance)$/],
  // shapes: only worth it when nothing happens in the line
  ['angle', 2.9, /^(قايمه|متعامد|متعامده|متعامدين|تعامد|perpendicular)$/, (c) => c.b !== 'قايمه' || (!c.words && (/(زاوي|مثلث|درج|ضلع|عمود|وتر|مستطيل|محيطي)/.test(c.text)))], ['angle', 1.9, /^(زاويه|زوايا|زاويتين|زاويته|angle|angles)$/], ['parallel', 2.9, /^(متوازي|متوازيه|متوازيين|متوازيان|متوازيات|توازي|يوازي|parallel)$/, (c) => !/^(ال)?(اضلاع|مستطيلات)$/.test(c.n1.b)],
  ['tri', 1.9, /^(مثلث|مثلثات|هرم|triangle|pyramid)$/], ['frame', 1.9, /^(مستطيل|rectangle)$/], ['frame', 1.7, /^(مربع|square)$/, (c) => !/^(سم|متر|كيلو)$/.test(c.p1.b) && !/^\d/.test(c.p1.w) && !/^(كامل)$/.test(c.n1.b)], ['ball', 1.9, /^(دايره|قرص|circle|sphere)$/], ['ball', 1.2, /^(كره|ball)$/],
  // how things are
  ['big', 2.1, /^(كبير|كبيره|ضخم|ضخمه|هايل|هايله|واسع|واسعه|يكبر|تكبر|كبر|كبرت|مليون|ملايين|مليار|huge|big|giant)$/], ['small', 2.1, /^(صغير|صغيره|صغار|ضيق|ضيقه|ذره|ذرات|جسيمات|يصغر|تصغر|نادر|tiny|small)$/],
  ['search', 2.6, /^(ندور\S*|دوروا|دور|نبحث|ابحث\S*|يدوروا|search|find)$/, (c) => (c.b === 'ندور' || c.b === 'دور' ? /وّ/.test(c.raw) || /^(علي|عن|في)$/.test(c.n1.b) : true)], ['fast', 2.6, /^(سريع|سريعه|بسرعه|سرعان|اسرع|استعجال|مستعجل\S*|عاجل|عاجله|فورا|ينطلق\S*|تنطلق|يركض\S*|fast|quick|faster|speeds?)$/, (c) => c.b !== 'سرعه' && !(/^بسرعه$/.test(c.w) && (c.n1.num || /^(ثابته)$/.test(c.n1.b)))], ['heavy', 2.5, /^(ثقيل|ثقيله|heavy)$/], ['hot', 2.7, /^(حار|حاره|يسخن\S*|تسخن|سخن|نسخن\S*|تسخين|نار|يحترق|يغلي|حر|hot|heat|burns?)$/], ['cold', 2.7, /^(بارد|بارده|يبرد|تبرد|نبرد\S*|تبريد|ثلج|يتجمد|تتجمد|يتكثف|تتكثف|تكثف|cold|ice|freezes?)$/], ['water', 2, /^(ماي|ماء|امواج|موج|فلج|مطر|يسيل|تسيل|يجري|تجري|water|waves?)$/, (c) => c.b !== 'يجري' && c.b !== 'تجري'],
  // talking with them
  ['no', 3, /^(غلط|خطا|مستحيل|ممنوع|ابدا|ابد|wrong|impossible|never)$/, (c) => !/^(ولا|او|وله|في)$/.test(c.p1.w) && !/^ل(ا|لا)$/.test(c.p1.w) && !/^(بال|ب|ال)/.test(c.w)], ['yes', 2.7, /^(صح|احسنتوا|احسنت|ممتاز|برافو|بالضبط|correct|exactly|yes)$/, (c) => !/^ال/.test(c.w) && !/(مو|مب|مش|ما هو|غلط)/.test(c.text.slice(0, 12)) && (c.b !== 'ضبط' && c.w !== 'بالضبط' || (c.first && c.end)) && !/^(ولا|او)$/.test(c.n1.w) && c.p1.w !== 'او'],
  ['watch', 2.7, /^(شوفوا|شوفو|شوف|لاحظوا|لاحظو|انتبهوا|انتبهو|انتبه|انتبهي|ركزوا|ركزو|طالعوا|انظروا|احذروا|حاسبوا|شفتوا|يراقبوا|يراقبو\S*|نراقب|راقبوا|look|watch|notice|careful)$/], ['hear', 2.7, /^(اسمعوا|اسمعو|نسمع|يسمع|صوت|اصوات|نستمع|يستمع\S*|listen|sound)$/], ['think', 2.5, /^(فكروا|فكرو|نفكر|تخيلوا|تخيلو|نتخيل|ياتري|خمنوا|think|imagine)$/],
  ['write', 2.4, /^(نكتب\S*|اكتب\S*|يكتب\S*|كتبنا\S*|سجلوا|نسجل\S*|نرسم\S*|ارسم\S*|write|draw)$/], ['next', 1.4, /^(بعدين|بعدها|نكمل|ننتقل|يتكرر|تتكرر|next|then)$/], ['idea', 1.2, /^(قاعده|خلاصه|فكره|سر|مفتاح|rule|idea|key|secret)$/, (c) => c.p1.w === ''], ['tally', 2.6, /^(نعد(هم|ها|ه|وا)?|عدينا\S*|عدوا|عدوهم|count)$/], ['tally', 2.6, /^عد$/, (c) => /^(ابد|نبد|كمل|نكمل)/.test(c.p1.b)], ['inspect', 2.8, /^(نفحص\S*|افحص\S*|دققوا|دقق|ندقق|نفتش|محقق|محققين|نكبرها|inspect|examine)$/], ['open', 2.5, /^(نفتح\S*|يفتح|تفتح|انفتح\S*|نفرد\S*|فردنا\S*|open)$/], ['close', 2.5, /^(نسكر\S*|تسكر|يسكر|نقفل\S*|يقفل|تقفل|تتقفل|تنغلق|نغلق\S*|close)$/], ['stack', 2.9, /^فوق$/, (c) => c.n1.b === 'بعض'], ['inside', 2.4, /^(داخل|داخله|داخلها|جوا|inside)$/, (c) => !/^ال/.test(c.w)], ['middle', 2.5, /^بين$/, (c) => !c.p1.w || !/^(فرق|نقارن|قارن|مقارنه|علاقه|من|نسبه|اختار|يختار|نختار|خلط)$/.test(c.p1.b)], ['none', 2.6, /^صفر$/, (c) => c.w === 'صفر' && /^\p{L}{3,}$/u.test(c.n1.w) && !/^و/.test(c.n1.w) && !c.n1.num && !UNIT.test(c.n1.b) && !/^(اس|يساوي|تساوي|عند|علي|الي|من|في)$/.test(c.p1.b) && !SYMBOL.test(c.n1.b)], ['heart', 2.5, /^(نحب|احب|يحب|شكرا|قلب|قلبه|قلبك|قلوبنا|قلوب|love|thanks)$/, (c) => !c.body && !/^(الكسر|المعادله|الاشاره)$/.test(c.n1.b)],
];
/** Said after «ما / مو / بدون…» these turn into another meaning; the rest say nothing. */
const TURNED = { equal: 'unequal', up: 'steady', down: 'steady', swap: 'steady', flip: 'steady' };
/** «ما في هواء»، «ما حد»، «ما له حل»: open empty hands. */
const EMPTY = /^(في|فيه|فيها|حد|احد|له|لها|لهم|عندنا|عنده|عندها|عندهم|بقي|يبقي|باقي|موجود|يوجد|توجد|هناك)$/;
/** Between a «ما» and its verb these may stand. */
const LIGHT = /^(يعني|كان\S*|يكون|تكون|هو|هي|هم|لازم|ممكن|نقدر|تقدر|يقدر|راح|عاد|بعد|صار|صارت|في|شي|رح)$/;
const CHANGE = /^(يتغير(وا)?|تتغير|تغيرت|نغير(ه|ها)?|يتحرك\S*|تتحرك|يتاثر\S*|تتاثر)$/;
const GONE = /^(يختفي|تختفي|اختفي|اختفت|يروح|راح|راحت|ينتهي|تنتهي|تلاشي|يتلاشي|تتلاشي|يذوب|تذوب|disappears?|gone|vanish(es)?)$/;
const ORDINAL = { اولا: 1, اول: 1, ثانيا: 2, ثاني: 2, ثالثا: 3, ثالث: 3, رابعا: 4, رابع: 4, first: 1, second: 2, third: 3 };
/** Counting on fingers is for a few whole things, never for a value, a unit, a place on an axis or a piece of a number. */
const UNIT = /^(سم|متر|امتار|كيلو\S*|كم|درجه|درجات|ريال\S*|بيسه|ساعه|ساعات|دقيقه|دقايق|ثانيه|ثواني|اوم|فولت|امبير|جرام|غرام|لتر|نيوتن|من|علي|في|الي|لين|زايد|ناقص|و|او|يساوي|تساوي|س|ص|x|y|الاف|الف|ميه|مليون|عشر|بالميه|اضعاف|ضعف|جذر|km|cm|m|kg|of|ثم|اس|ضرب|جمع|قسمه|طرح|to|and|times|plus|minus|عصر\S?|صباح\S?|ظهر\S?|مساء?\S?|ليل\S?|قدام|لكل|مو|مش|ولا|بعد|قبل|ورا|وراء|هو|هي|يعني|يصير|لان\S*|واحد|اصغر|اكبر|اقل|اكثر|سنتيمتر|عند|تحت|اللي|هذا|هذي)$/;
const BODY = /(الرئ|الدم |الشريان|الوريد|بطين|اذين|يضخ|نبض)/;
const none = { w: '', b: '', raw: '', num: false };

/** The gestures a line offers: [{at 0..1, g, k (worth), n?, w}] in order. subject: in a language lesson «جمع»، «ساكن»، «قائمة» are its own terms. */
export function sense(say, { subject = '' } = {}) {
  const lang = /^(arabic|english)$/.test(subject);
  const W = words(say); const out = []; const text = plain(say || ''); const body = BODY.test(text); const push = (i, g, k, x = {}) => out.push({ at: W[i].at, g, k, w: W[i].raw, i, ...x });
  let no = -9; let noEnd = false; let mute = -1; // «ما حد ياخذ»: the taking does not happen
  for (let i = 0; i < W.length; i += 1) {
    const q = W[i]; const p1 = i && !W[i - 1].end ? W[i - 1] : none; const p0 = W[i - 1] || none; const n1 = !q.end && W[i + 1] ? W[i + 1] : none; const n2 = n1 !== none && !n1.end && W[i + 2] ? W[i + 2] : none;
    // negation holds for the next two words, inside its clause
    if (NOT.test(q.b) || NOT.test(q.w)) { const never = W.slice(i, i + 6).findIndex((x) => /^(ابدا|ابد)$/.test(x.b));
      const before = /^(قبل|بدل)$/.test(p1.b); const real = !NOT_A_NOT.test(p1.w) && !(/ما$/.test(q.w) && /^(هو|هي)$/.test(n1.b) && /^(ال)/.test(n2.w)); if (before || real) { no = i; noEnd = false; }
      if (real && !before) {
        if (EMPTY.test(n1.b) || q.b === 'محد' || (n1.b === 'في' && n2 !== none)) { push(i, 'none', 3.2); no = -9; i += n1 === none ? 0 : 1; mute = i + 1; continue; }
        if (/^(لا|no)$/.test(q.w) && (q.end || i === 0) && !(W[i + 1] && /^(تنس|تخاف)/.test(W[i + 1].b))) { push(i, 'no', q.end ? 3.1 : 2.6); if (q.end) no = -9; }
        if (/^لا$/.test(q.w) && /^(تنس|تخلط|تغلط)/.test(n1.b)) { push(i, 'watch', 2.8); no = -9; }
        else if (/^لا$/.test(q.w) && !q.end && /^ت\S{2,}$/.test(n1.w) && !n1.num) { push(i, 'no', 2.9); no = -9; mute = i + 1; }
        if (never >= 0) { push(i, 'no', 3); no = -9; i += never; continue; }
      }
      continue;
    }
    if (i === mute && /^[يت]/.test(q.b)) continue;
    const neg = no >= 0 && !noEnd && (i - no === 1 || (i - no <= 3 && /^(بدون|بلا|without)$/.test(W[no].b)) || (i - no === 2 && LIGHT.test(W[no + 1].b))); const before = neg && W[no - 1]?.b === 'قبل';
    if (CHANGE.test(q.b)) { if (neg) push(i, 'steady', 3); else push(i, 'next', 1.6); }
    else if (GONE.test(q.b)) { if (neg) { if (/ينتهي|تنتهي/.test(q.b)) push(i, 'long', 2.4); } else if (!(/^(راح|يروح|ينتهي|تنتهي)/.test(q.b) && n1 !== none)) push(i, 'gone', 2.9); }
    else {
      const n = /خُمس|سُدس|عُشر|[%٪]/.test(q.raw) ? 0 : SMALL[q.b] ?? (/^[1-5]$/.test(q.w) ? Number(q.w) : 0); const ord = ORDINAL[q.b];
      const n3 = n2 !== none && !n2.end && W[i + 3] ? W[i + 3] : none; const c = { ...q, p1, p0, n1, n2, n3, body, words: lang, text, i, first: !i || W[i - 1].end }; const r = RULES.find(([, , re, ok]) => (re.test(q.b) || re.test(q.w.replace(/^[وف](?=.{3})/, ''))) && (!ok || ok(c)));
      if (r) {
        let [g, k] = r;
        if (g === 'equal' && (/^(او|or)$/.test(p1.b) || /^(او|or)$/.test(p1.w))) g = null; // أكبر من أو تساوي
        if (g && neg && /^(up|down)$/.test(g) && /^(عن|علي)$/.test(n1.b)) g = null; // «ما يزيد عن ٦» is a limit
        if (g && neg) { g = before ? null : TURNED[g] || null; k = g ? 3.1 : 0; if (g) no = -9; }
        if (g) push(i, g, k);
      } else if (ord && !neg) { if ((/^(ال)/.test(plain(q.raw)) && /^(خطوه|دليل|طريقه|سبب|حاله|شي|نوع|مرحله)$/.test(p1.b)) || /[اًا]$/.test(q.w) && /^(اولا|ثانيا|ثالثا|رابعا)$/.test(q.b) || (/^(اول|ثاني|ثالث)$/.test(q.w) && /^(شي|خطوه|دليل|سبب|طريقه)$/.test(n1.b))) push(i, 'count', 2.7, { n: ord }); }
      else if (n && !neg && !p1.num && !SYMBOL.test(p1.b) && !/^(ناقص|زايد|في|علي|عند|الي|سالب|موجب|رقم|جذر|قيمته|اس|يساوي|تساوي|يعني|تطلع|يطلع|من|او|بين|س|كل|سنه)$/.test(p1.b) && !n1.num && !UNIT.test(n1.b) && !(SMALL[q.b] === 1) && n1 !== none && !/^(ال|و|ل|ب\d|\d|سالب|موجب|[يتن]\S{3,}(وا|ون)?$)/.test(n1.w)) push(i, 'count', /^ال/.test(plain(q.raw)) ? 1.5 : /^(بس|انواع|اشياء|خطوات|اجزاء|حالات|اسباب|مرات|طرق|مراحل)$/.test(n1.b) ? 2.8 : 2.1, { n });
      else if (/^(عندي|عندنا|له|لها|لهم|فيه|فيها|معه|معنا|معانا)$/.test(p1.b) && /^\p{L}{3,6}ين$/u.test(q.b) && !/^(اثنين|ثنتين|عشرين|تبين)$/.test(q.b)) push(i, 'count', 2.6, { n: 2 });
      else if (!neg && (/^(طريقين|نوعين|قسمين|فريقين|شكلين|خيارين|سببين|مسارين|رقمين|عددين|شرطين|طرفين|شيئين)$/.test(q.b) || (/^\p{L}{2,}تين$/u.test(q.b) && !/^(ستين|اثنتين|ثنتين|متين|وتين|لتين|هاتين|بعدتين)$/.test(q.b)))) push(i, 'count', 2.3, { n: 2 });
    }
    if (q.end) noEnd = true;
  }
  // a flat slope is not a slanting one
  if (/(مسطح|افقي|مستوي|يساوي صفر|يساوي 0|ميله? (صفر|0)|= ?0)/.test(text)) for (const c of out) if (c.g === 'slope') { c.g = 'line'; c.k = 2.9; }
  // a comparison that names two directions in one breath goes from one to the other
  const seen = out.filter((c) => c.g === 'right' || c.g === 'left'); if (seen.length === 2 && seen[1].i - seen[0].i <= 2) { const [a, b] = seen; a.g = a.g === 'left' ? 'left_right' : 'right_left'; out.splice(out.indexOf(b), 1); }
  // «مرة كذا ومرة كذا»، «يا هذا يا هذا»: one hand, then the other
  for (const [a, b] of [[/^(مره)$/, /^(ومره|مره)$/], [/^(يا)$/, /^(يا)$/], [/^(اما)$/, /^(او|واما)$/], [/^(either)$/, /^(or)$/]]) { const x = W.findIndex((q) => a.test(q.w) || a.test(q.b)); const y = x < 0 ? -1 : W.findIndex((q, j) => j > x + 1 && j < x + 7 && b.test(q.w)); if (y > 0) { push(x, 'either', 2.9, { gap: W[y].at - W[x].at }); break; } }
  out.sort((p, q) => p.i - q.i);
  // of two shapes in a line, the last is what is being made; a shape next to an operation says less
  const SH = ['tri', 'frame', 'ball', 'angle']; const sh = out.filter((c) => SH.includes(c.g) && c.k < 2.5); for (const c of sh.slice(0, -1)) c.k -= 0.8;
  return out;
}

/** What kind of moment the line is: the answer, a rule, a warning, something sad or sacred. */
const SACRED = /(الله|الاسلام|اسلامي|المسلم|القران|قرانيه|الايه|ايات|حديث شريف|النبي|الرسول|رسول|الصلاه|صلاه|الزكاه|زكاه|الصيام|الحج|الصحابه|صحابي|الخليفه|المسجد|سوره|الوضوء|مناسك|العقيده|التوحيد)/;
const GRAVE = /(الامام|السلطان|بايع|شهيد|شهداء|استشهد|توفي|وفاه|ماتوا|مات |قتل|حرب|معركه|غزو|احتلال|سرطان|جلطه|مريض|مرضي|مرض |تنمر|اعتداء|كارثه|زلزال|اعصار|حريق|غرق|يتيم|فقر|مجاعه|حادث)/;
export const mood = (text) => { const t = `${plain(text || '')} `; return SACRED.test(t) ? 'sacred' : GRAVE.test(t) ? 'grave' : null; };
/** The line gives the result. */
export const isAnswer = (say) => /(الجواب|الناتج|النتيجه|يطلع|تطلع|يصير|تصير|يساوي|تساوي|اذن|اذا |يعني|بالتالي|طلعت|صار|يبقي|المجموع)/.test(plain(say || ''));
/** Things that would be wrong to blow up like a balloon unless the line says they grow. */
export const grows = (say) => /(يكبر|تكبر|ينتفخ|تنتفخ|بالون|فقاع|غيم|سحاب|ينمو|تنمو|يتمدد|تتمدد|هواء|ننفخ|يزيد حجم|كبير|grow|balloon|bubble|cloud)/.test(plain(say || ''));
/** How the question wants to be answered: hands up, voices, a whisper, thinking. */
export const askKind = (say) => { const t = plain(say || ''); return /(ارفع|صوتوا|تصويت|ايديكم|منو يعرف|من يعرف|hands)/.test(t) ? 'hand_up' : /(اسمع|قولوا|سمعوني|قولو|كلكم|بصوت|say)/.test(t) ? 'ear' : /(تخيل|تتوقع|توقعوا|خمنوا|تخمين|برايكم|راييكم|guess|imagine)/.test(t) ? 'think_with_you' : /(فكروا|ليش|لماذا|السبب|كيف|why|how)/.test(t) ? 'pace_think' : null; };
