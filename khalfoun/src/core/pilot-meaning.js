// 5.18 «يفهم بالمعنى»: an order in words nobody wrote down before. core/pilot.js knows many whole ways of
// saying a step; here a sentence is taken apart instead: which THING it is about (the page, the video, the
// slide, a program…), what he wants DONE with it, and how much. The reasons he gives, the pupils he speaks of
// and the politeness are put aside, and the meaning (FRAMES) that explains all the rest of his words is the
// one done. A word of an order that no meaning explains, a «لا تسكر», or two meanings that fit equally well:
// nothing is done here, and the quick plan reads the sentence. Only for sentences that are surely for
// Khalfoun (his name, his box, or while they work together). Pure: words in, steps out.

import { parseNumberToken } from './arabic.js';

const list = (s) => s.split(' ');

// ---------------------------------------------------------------- the words
// what he wants done
const DOING = {
  CLOSE: 'سكر بند صك طفي اطفي اقفل قفل اغلق غلق انه انهي خلص فصل افصل الغ الغي عطل',
  OPEN: 'افتح فج بطل فتح شغل دير ولع فعل شبك',
  SHOW: 'هات جيب طلع عطني اعطني عطيني وريني ورني اعرض عرض بين شوف حضر ظهر اظهر فرجني',
  GO: 'روح سير ودني وديني ود ودي وصل وصلني انتقل اذهب نط خذني خذنا ادخل خش قلب اقلب مش امش طوف تعال حول بدل غير كمل',
  BACK: 'ارجع رجع رجعني رجعنا رد ردني ردنا عود استرجع',
  MAKE: 'خل خلي سو سوي سويلي حط اجعل اعمل ضيف اضف زيد دخل ادخل ادرج انشي انشئ عطه ركب',
  MIN: 'خوز وخر ابعد خفي اخفي طيح لم غط غطي نزل شيل',
  BIGGER: 'كبر قرب وسع اكبر مكبر تكبير وضح اوضح',
  SMALLER: 'صغر اصغر تصغير ضيق',
  DOWN: 'نزل انزل نزول هبط نزلني',
  UP: 'اطلع طلع اصعد ارفع ارتفع رفع طلعني صعد',
  PLAY: 'شغل كمل ابدا بلش استمر بلاي ابدي دور',
  STOP: 'وقف اوقف قف ستوب بوز جمد ثبت',
  SKIP: 'قدم طوف عدي تخط تخطي تخطا تجاوز سكب نط سرع مرر',
  SAVE: 'احفظ سيف خزن حفظ',
  PRINT: 'اطبع برنت طباعه طلع',
  COPY: 'انسخ كوبي نسخ نسخه نسخ نسختين انسخلي',
  PASTE: 'الصق لصق بيست',
  CUT: 'قص',
  SELECT: 'حدد ظلل علم اختار اختر سلكت تحديد',
  DELETE: 'امسح احذف شيل شل امحي محي ازل حذف مسح دليت خوز طير',
  UNDO: 'تراجع اندو كنسل',
  REFRESH: 'حدث جدد نعش ريفرش رفرش تحديث',
  RAISE: 'ارفع زيد علي زود قوي رفع زياده كثر',
  LOWER: 'نزل قلل خفف وطي قصر خفض اخفض نقص خفت هدي',
  MUTE: 'اكتم كتم ميوت سكت اخرس صمت',
  FASTER: 'سرع اسرع سريع',
  SLOWER: 'بطي بطيء ابطا بطء ابطي بطيه',
  ROTATE: 'لف دور اقلب قلب دير ميل عدل',
  REPEAT: 'عيد كرر اعد رجع اعاده',
  RENAME: 'سم سمي',
  SORT: 'رتب فرز رتبلي صنف',
  SUM: 'اجمع جمع مجموع حاصل',
  AVERAGE: 'متوسط معدل المعدل',
  MERGE: 'ادمج دمج',
  LOCK: 'اقفل قفل سكر',
  TAKE: 'خذ صور لقط التقط اخذ',
  ALIGN: 'وسط سنتر حاذ',
};
// what it is about
const THINGS = {
  WINDOW: 'نافذه نوافذ برنامج برامج ويندو شباك تطبيق',
  PAGE: 'صفحه صفحات صفحتين موقع ورقه مستند',
  FILE: 'ملف ملفات فايل',
  SCREEN: 'شاشه سكرين',
  TAB: 'تبويب تبويبات تاب تابات تبويبه لسان',
  VIDEO: 'فيديو فديو مقطع كليب نشيد اغنيه فلم فيلم انشوده',
  SOUND: 'صوت سماعات سماعه سبيكر فوليوم',
  SLIDE: 'شريحه شرايح شرائح سلايد سلايدات سلايده شريحتين شريعه شريعتين سلايدين',
  SHOW_: 'عرض بريزنتيشن سلايدشو تقديم',
  TEXT: 'كلام نص كتابه كلمات سطر فقره حروف مكتوب',
  FONT: 'خط فونت حجم مقاس',
  TITLE: 'عنوان عناوين',
  SELECTED: 'محدد محدده مظلل مظلله حددته ظللته معلم مختار حددناه ظللناه',
  WORD_: 'كلمه جمله عباره',
  ZOOM: 'زوم زووم تكبير',
  BRIGHT: 'سطوع سطوح اضاءه ضوء ضو نور انوار برايتنس',
  NOTIF: 'اشعارات تنبيهات اشعار تنبيه نوتفكيشن رسايل',
  KEYBOARD: 'كيبورد كيبوورد لغه لوحه مفاتيح',
  BEAMER: 'بروجكتر بروجيكتر بروجكتور داتاشو داتا عارض',
  SPEED: 'سرعه',
  CAPTIONS: 'ترجمه كابشن سبتايتل',
  AD: 'اعلان اعلانات',
  DESKTOP: 'ديسكتوب سطح',
  TABLE: 'جدول',
  COLUMN: 'عمود اعمده عمودين كولوم',
  ROW: 'صف صفوف صفين',
  CELL: 'خليه خلايا خانه',
  BORDER: 'حدود اطار اطارات براويز',
  LINESPACE: 'اسطر سطور',
  SHOT: 'لقطه سكرينشوت شوت',
  FAVORITE: 'مفضله بوكمارك',
  HISTORY: 'سجل هستوري',
  DOWNLOADS: 'تنزيلات داونلود',
  FOLDER: 'مجلد فولدر',
  DEVICE: 'لابتوب كمبيوتر جهاز بيسي',
  WIFI: 'واي وايفاي فاي',
  BLUETOOTH: 'بلوتوث',
  NIGHT: 'ليلي ليليه',
  DARK: 'داكن غامق دارك مظلم',
  STEP: 'خطوه خطوات حركه حركات خطوتين حركتين',
  PDF: 'بي_دي_اف pdf',
  MARKS: 'نقاط تعداد',
  NUMBERS: 'ترقيم ارقام مرقم',
  EFFECTS: 'سوداء اسود سودا',
  WHITE: 'بيضاء ابيض بيضا',
  LASER: 'ليزر',
  DOC: 'كتاب كشف اختبار امتحان خطه درس ملخص واجب مراجعه شرح صوره صور',
};
// how, how much, which
const HOW = {
  LITTLE: 'شوي شويه شويتين حبه بسيط شوييه قليل نتفه',
  MUCH: 'واجد وايد كثير مره زياده اكثر بعد كمان جدا',
  ALL: 'كل كله كلها كلهم كلهن جميع كامل كامله بالكامل مره_وحده',
  FULL: 'ملي ملء ملا ملو كامل كامله كلها فل فول',
  START: 'اول اولها اوله بدايه بدايتها بدايته راس فوق_خالص اولي',
  END: 'اخر اخرها اخره نهايه نهايتها نهايته تحت_خالص اخير اخيره لاخر',
  NEXT: 'وراه جاي جايه تالي تاليه بعدها بعده قادم قادمه عقبها عقبه قدام لقدام ثاني ثانيه يليها وراها بعدهم عقب',
  PREV: 'سابق سابقه قبلها قبله ورا لورا فات فاتت راحت قبل ماضي ماضيه',
  NEW: 'جديد جديده فاضي فاضيه زياده ثاني ثانيه',
  THIS: 'هذا هذي هاذي هالشي ذا ذي هذاك هذيك مفتوح مفتوحه الحالي حاليه حالي قدامي نفسها',
  LEFT: 'يسار شمال',
  RIGHT: 'يمين',
  DOWNQ: 'تحت لتحت',
  UPQ: 'فوق لفوق',
  LOWQ: 'واطي ضعيف منخفض خافت ناصي هادي معتم معتمه مظلمه خفيف',
  HIGHQ: 'عالي مرتفع قوي مزعج قويه',
  SMALLQ: 'صغير صغيره',
  BIGQ: 'كبير كبيره',
  NORMAL: 'طبيعي طبيعيه عادي عاديه اصلي اصليه ميه',
  SAME: 'نفس مثل تكرار مكرر مرايه دبلكيت',
  EXTEND: 'امتداد توسيع تمديد منفصله',
  ONLY: 'بس فقط وحده بروحه لحاله',
  BOLD: 'عريض بولد متين ثخين غليظ',
  ITALIC: 'مايل مائل ايتاليك',
  UNDER: 'تحته تحتها مسطر',
  CENTER: 'وسط نص منتصف سنتر الوسط',
  ENGLISH: 'انجليزي انجليزيه انقليزي انقلش انكليزي انجلش',
  ARABIC: 'عربي عربيه',
  LASTDONE: 'سويته سويتها كتبته مسحته حذفته سكرته سكرتها قفلته تسكر انحذف انمسح تسكرت غلطه سويناه',
  FIRSTQ: 'اول اولي',
  WIDTH: 'عرض عرضها قد مقاس',
  UPWARD: 'تصاعدي الاصغر',
  DOWNWARD: 'تنازلي الاكبر الاعلي',
  MINUTE: 'دقيقه دقيقتين دقايق',
  SECOND: 'ثانيه ثواني ثانيتين ثوان',
  HALF: 'نص نصف',
};
/** Said, but nothing to be done with: they never stand in the way. */
const SMALL = new Set(list('يا خلفون خلفان لو سمحت ممكن بليز من فضلك في علي ع عن الي لين لي لنا لهم له لها من و ف ب ل اللي بو الي هني هنا هناك الحين تو توه الان طيب زين اوكي يلا يالله بس خلاص بسرعه حالا انت انا احنا نحن هو هي ترا تري عاد يعني طبعا كذا كذي جذي شي الشي واحد وحده مره مرتين اياه اياها عشاني تكفي الله يعافيك يعطيك العافيه مشكور تسلم ابغي ابغا ابا ابي اباه اباها ابغاه ابغاها بغيت اريد اريده اريدها باغي نبغي نبا نريد محتاج احتاج نحتاج اباك ابغاك ابيك اريدك تقدر تقدري خلنا خلينا رجاء حق مال هالحين لحظه ثواني شوف شوفي رقم درجه حد عند معي معنا كان كانت صار يكون تكون موجود موجوده فيه فيها منه منها عليه عليها به بها او'));
const PEOPLE = new Set(list('عيال طلاب طلبه شباب بنات طالبات اولاد صف حصه جمهور ناس كل_الصف'));
/** From here on he gives the reason, or says how things are: it asks for nothing. */
const REASON = new Set(list('عشان علشان لان لانه لانها لاني لاننا كي حتي مشان بسبب خلصنا خلصت تعبت نسيت نسينا مستعجل مستعجلين عندي عندنا بشرح بنشرح بنبدا بدينا باقي ودي احس اشوفه اشوفها يبين تبين يشوفوا يشوفون ينشاف تنشاف ينقرا يقروا يبان وقت قبل_لا خلهم خليهم'));
const WANTS = new Set(list('باغي ابغي ابغا ابا ابي اريد نبغي نبا نريد بغيت'));
/** Orders of another kind: with one of these in it, the sentence is not (only) for here. */
const NOT_HERE = new Set(list('اكتب اكتبلي سجل دون ابحث دور_عن اشرح لخص ترجم حل احسب اقرا ارسم لون لونه لونها حوط اشطب ارسل ابعث دز رسل راسل اتصل كلم قول قولي خبر ذكرني جهز صمم الف كون حضرلي اقترح صحح راجع قارن استبدل ادفع اشتر سجلني انشر شارك حذفها_نهاييا'));
const NO = new Set(list('لا مو مب مهب ما_ابغاك لاتسكر لاتفتح'));
const CORRECT = new Set(list('لا اقصد قصدي بالاصح بل اعني'));

const LEX = new Map(); // word → [{c: concept, doing}]
for (const [group, doing] of [[DOING, true], [THINGS, false], [HOW, false]]) for (const [c, words] of Object.entries(group)) for (const w of list(words)) { const k = w.replace(/_/g, ' '); if (!LEX.has(k)) LEX.set(k, []); if (!LEX.get(k).some((x) => x.c === c)) LEX.get(k).push({ c, doing }); }
/** «شريحتين», «دقيقتين»: the thing and how many. */
const DUAL = new Set(list('شريحتين شريعتين سلايدين صفحتين دقيقتين ثانيتين عمودين صفين خطوتين حركتين مرتين نسختين تبويبين'));

/** An order only as the first word: «علي الصوت» but «على الصفحة», «قوي الصوت» but «الصوت قوي». */
const LIKE = new Set(list('علي قوي سريع خفيف'));

/** The ways a word may stand for one in the list: {k, weak, it, and}. weak: told, not ordered («تطلع لي إشعارات»). */
function forms(x) {
  const out = []; const seen = new Set();
  const add = (k, o) => { if (k.length > 1 && !seen.has(k) && LEX.has(k)) { seen.add(k); out.push({ k, ...o }); } };
  const starts = [[x, {}]];
  if (/^[وف]..+/.test(x)) starts.push([x.slice(1), { and: x[0] === 'و' }]);
  for (const [s, o] of starts) {
    add(s, o);
    for (const [re, to] of [[/^(?:بهال|هال|بال|وال|عال|فال|كال|ال)(?=..)/, ''], [/^لل(?=..)/, ''], [/^[هبل](?=...)/, '']]) if (re.test(s)) { const b = s.replace(re, to); const n = /^(?:بهال|هال|بال|وال|عال|فال|كال|ال|لل)/.test(s) ? { ...o, noun: true } : o; add(b, n); add(b.replace(/(?:ها|ه|نا|ي|هم)$/, ''), n); }
    const m = /^(..+?)(?:لي|لنا|لهم|لك)?(?:ها|هم|هن|ه|ني|نا|وا|ي|و)?(?:لي|لنا|لهم)?$/.exec(s);
    for (const b of [m?.[1], s.replace(/(?:ها|هم|هن|ه)$/, ''), s.replace(/(?:ي|وا|و)$/, ''), s.replace(/(?:لي|لنا|لهم)$/, ''), s.replace(/(?:يها|يه|ليها|ليه|لياها)$/, '')]) if (b && b !== s && b.length > 1) { add(b, { ...o, it: /(?:ها|هم|هن|ه)(?:لي|لنا)?$/.test(s) }); add(`ا${b}`, { ...o, it: /(?:ها|هم|هن|ه)$/.test(s) }); }
    // «يطلع», «تكبر», «نشوف», «بتسكر»: how it is, or a polite order
    const y = /^(?:ب)?[يتن](..+?)(?:ها|هم|ه|وا|ون|و|ي|لي|لنا)?$/.exec(s);
    if (y) for (const b of [y[1], `ا${y[1]}`]) add(b, { ...o, weak: true });
  }
  return out;
}

const numOf = (n) => { const v = parseNumberToken(n); return Number.isInteger(v) ? v : null; };
/** «خمسة وعشرين», «مية وخمسة وأربعين» are one number. */
function numberAt(w, i) {
  if (!w[i]) return null;
  const one = (x) => { const v = numOf(x); if (v !== null) return v; const b = x.replace(/^(?:وال|ال|لل|ل|بال|ب|و)(?=..)/, ''); return b !== x ? numOf(b) : null; };
  const ten = /^عشره?$/.test(w[i + 1] || ''); // «خمسة عشر», «اثنا عشر» are one number too
  let v = ten && /^و?(?:ال|لل|ل|ب)?اثن(?:ا|ي|ين|تا)$/.test(w[i]) ? 2 : ten && /^و?(?:ال|لل|ل|ب)?احد[ي]?$/.test(w[i]) ? 1 : one(w[i]); if (v === null) return null;
  let n = 1; if (ten && v < 10) { v += 10; n = 2; }
  let step = v >= 100 ? 100 : v >= 20 ? 10 : v < 10 ? 1 : 0;
  while (i + n < w.length && /^و./.test(w[i + n])) {
    const more = numOf(w[i + n].slice(1)); if (more === null) break;
    if (step === 100 && more < 100) { v += more; step = more < 10 ? 1 : more >= 20 && more % 10 === 0 ? 10 : 0; } else if (step === 1 && more >= 20 && more < 100 && more % 10 === 0) { v += more; step = 0; } else break;
    n += 1;
  }
  return { v, n };
}

/**
 * The words with what each may mean.
 * @param {string[]} w normalized words @param {(name: string) => object|null} place
 */
function read(w, place) {
  const out = [];
  for (let i = 0; i < w.length;) {
    // a program, a site or a folder by its name
    let p = null; let n = 0;
    for (const k of [3, 2, 1]) {
      if (i + k > w.length) continue;
      const said = w.slice(i, i + k).join(' ');
      for (const s of [said, said.replace(/^و(?=ال|لل)/, ''), said.replace(/^(?:و)?(?:بهال|هال|بال|عال)(?=..)/, 'ال'), said.replace(/^(?:و)?لل(?=..)/, 'ال'), said.replace(/^(?:و)?[لب](?=..)/, '')]) { const g = place(s); if (g && !(k === 1 && g.op === 'program' && /^[a-z]+$/.test(s) && LEX.has(s))) { p = g; break; } }
      if (p) { n = k; break; }
    }
    if (p) { out.push({ w: w.slice(i, i + n).join(' '), at: i, place: p, c: k1(w[i], n), strong: true }); i += n; continue; }
    const num = numberAt(w, i);
    if (num && !(num.v === 1)) { const f = LEX.has(w[i]) ? LEX.get(w[i]).map((x) => x.c) : []; out.push({ w: w.slice(i, i + num.n).join(' '), at: i, num: num.v, c: ['NUM', ...f] }); i += num.n; continue; }
    const f = forms(w[i]);
    const c = [...new Set(f.flatMap((y) => LEX.get(y.k).filter((x) => !(x.doing && i > 0 && LIKE.has(w[i]))).map((x) => x.c)))];
    const strong = f.some((y) => !y.weak && !y.noun && LEX.get(y.k).some((x) => x.doing)) && !(i > 0 && LIKE.has(w[i]));
    if (/^و?نسختين$/.test(w[i])) c.push('NUM');
    out.push({ w: w[i], at: i, c, strong, small: SMALL.has(w[i]) || SMALL.has(w[i].replace(/^و(?=..)/, '')), it: f.some((y) => y.it), ...(DUAL.has(w[i].replace(/^(?:ال|و)/, '')) ? { num: 2 } : {}), not: NOT_HERE.has(w[i].replace(/^و(?=...)/, '')) || NOT_HERE.has(w[i].replace(/^و(?=...)/, '').replace(/(?:ها|ه|لي|لنا|ي)$/, '')) });
    i += 1;
  }
  return out;
}
/** A name that is also a thing («التنزيلات», «يوتيوب»). */
const k1 = (x, n) => (n === 1 ? [...new Set(forms(x).flatMap((y) => LEX.get(y.k).filter((z) => !z.doing).map((z) => z.c)))] : []);

/** Puts the reasons, the pupils and «how it is» aside: they may still say what it is about. */
function putAside(t) {
  const verb = (x) => x.strong && !x.aside;
  for (let i = 0; i < t.length; i += 1) {
    const x = t[i]; const b = x.w.replace(/^(?:و|ل|ب|ع)?(?:هال|ال)?/, '');
    // «للي ورا», «حق اللي قاعدين في الأخير»: whom it is for
    if (i && (x.w === 'للي' || (x.w === 'اللي' && /^(?:حق|عشان|لاجل)$/.test(t[i - 1].w)))) {
      if (x.w === 'اللي') { t[i - 1].aside = true; t[i - 1].c = []; }
      x.aside = true; x.c = [];
      for (let k = i + 1; k < t.length && /^(?:قاعد\S*|جالس\S*|يقعد\S*|في|ف|ب|ورا|وراء|بالاخير|الاخير|اخر|قدام|هناك|بعيد|بعيدين|الصف|بالخلف|الخلف)$/.test(t[k].w); k += 1) { t[k].aside = true; t[k].c = []; t[k].strong = false; }
    }
    if (PEOPLE.has(b) && !/^صف/.test(b)) { x.aside = true; x.c = []; x.strong = false; if (/^(?:ورا|وراء|قدام|هناك|بالاخير|بعيد|بعيدين)$/.test(t[i + 1]?.w)) { t[i + 1].aside = true; t[i + 1].c = []; } if (/^(?:قدام|عند|ورا|مع|حق|عن)$/.test(t[i - 1]?.w)) { t[i - 1].aside = true; t[i - 1].c = []; } if (t[i + 1]?.w === 'اللي') { t[i + 1].aside = true; if (t[i + 2] && !verb(t[i + 2])) { t[i + 2].aside = true; t[i + 2].c = []; if (/^(?:في|من|اخر)$/.test(t[i + 2].w) && t[i + 3]) { t[i + 3].aside = true; t[i + 3].c = []; } } } continue; }
    if (/^(?:عندي|عندنا)$/.test(x.w) && t.slice(0, i).some(verb)) { x.aside = true; x.c = []; continue; }
    if ((i > 1 && WANTS.has(x.w) && t.slice(0, i).some(verb)) || REASON.has(b) || REASON.has(x.w) || REASON.has(`${x.w} ${t[i + 1]?.w || ''}`.replace(' ', '_')) || (/^(?:ما|مو|مب|محد)$/.test(x.w) && t[i + 1] && !(t[i + 1].strong && /^ا/.test(t[i + 1].w)))) {
      // to the next word that asks for something
      x.aside = true; x.c = []; x.strong = false;
      const no = /^(?:ما|مو|مب|محد)$/.test(x.w); const from = i;
      for (let k = from + 1; k < t.length; k += 1) { if (k > from + (no ? 1 : 0) && verb(t[k]) && !/^[يتن]/.test(t[k].w)) break; t[k].aside = true; t[k].strong = false; if (no) t[k].c = t[k].c.filter((c) => c in THINGS); i = k; }
    }
  }
  return t;
}

/** «أكبر», «أوضح»: what is asked for by a word that compares. */
const MORE = { اكبر: 'BIGGER', اوضح: 'BIGGER', اقرب: 'BIGGER', اوسع: 'BIGGER', اصغر: 'SMALLER', اضيق: 'SMALLER', ابعد: 'SMALLER', اعلي: 'RAISE', اقوي: 'RAISE', اهدي: 'LOWER', اوطي: 'LOWER', اخفض: 'LOWER', اخف: 'LOWER', اقل: 'LOWER', اكثر: 'RAISE', اسرع: 'FASTER', ابطا: 'SLOWER' };

/** «ستة لا سبعة», «ثمانية وعشرين بدل عشرين», «خمس صفوف لا خلها ست»: only what he settled on. @returns {object[]|null} */
function settled(t) {
  let out = t;
  for (let i = 1; i < out.length; i += 1) if (/^(?:بدل|مو|مب|غير)$/.test(out[i - 1].w) && out[i].num !== undefined) { out = [...out.slice(0, i - 1), ...out.slice(i + 1)]; i = 0; }
  const at = out.findIndex((x, i) => i > 0 && CORRECT.has(x.w) && !/^(?:قبل|عن|او)$/.test(out[i - 1].w));
  if (at < 0) return out;
  let to = at; while (to < out.length && (CORRECT.has(out[to].w) || out[to].small)) to += 1;
  const before = out.slice(0, at); const after = out.slice(to);
  if (!after.length) return null;
  const kind = (x) => (x.num !== undefined ? 'num' : x.place ? 'place' : null);
  const kinds = new Set(after.map(kind).filter(Boolean));
  if (!kinds.size) return null;
  // «سلايدين لا ثلاث»: the thing stays, only how many goes
  for (const x of before) if (x.num !== undefined && x.c.length && !x.c.includes('NUM') && kinds.has('num')) { x.c = [...x.c]; delete x.num; x.dual = true; }
  // the number or the name goes, the last one of its kind only
  let kept = before;
  for (const k of kinds) { const j = kept.map(kind).lastIndexOf(k); if (j < 0 && k === 'num' && kept.some((x) => x.dual)) continue; if (j < 0) return null; kept = kept.filter((_, i) => i !== j); }
  return [...kept, ...after.filter((x) => kind(x) || !kept.some((y) => x.c.length && x.c.some((c) => y.c.includes(c))))];
}

// ---------------------------------------------------------------- the meanings
const key = (k, n = 1) => [n > 1 ? { op: 'key', key: k } : { op: 'key', key: k }];
const combo = (keys, times = 1) => [{ op: 'combo', keys, times: Math.max(1, Math.min(20, times)) }];
const local = (text) => [{ op: 'local', text }];
const press = (name, roles = null) => [{ op: 'press', target: { roles, roleWord: '', name, ordinal: null } }];
const pc = (what, value) => [{ op: 'pc', what, value }];
const fmt = (f, value) => [{ op: 'format', fmt: f, ...(value !== undefined ? { value } : {}) }];
const office = (what, o = {}) => [{ op: 'office', do: what, ...o }];
const win = (d, p) => [{ op: 'window', do: d, ...(p ? (p.op === 'open' ? { app: p.app } : { name: p.name }) : {}) }];
const COPIED = (s) => s.op === 'shot' || (s.op === 'key' && /^(?:copy|cut)$/.test(s.key));
/** What «ها» and «ه» stand for after a step. */
const itsThing = (s) => (!s ? null : ['open', 'program', 'focus', 'url', 'folder', 'window', 'settings', 'file', 'newest'].includes(s.op) ? 'WINDOW' : (s.op === 'search' && s.engine === 'youtube') || s.op === 'first' || (s.op === 'combo' && /^(?:mediaplay|f|0|left|right|shift\+n)$/.test(s.keys)) ? 'VIDEO' : s.op === 'slide' || (s.op === 'office' && /slide/.test(s.do)) ? 'SLIDE' : s.op === 'type' || s.op === 'format' || (s.op === 'key' && s.key === 'select_all') ? 'SELECTED' : s.op === 'page' || s.op === 'find' || s.op === 'scroll' ? 'PAGE' : s.op === 'key' && /tab/.test(s.key) ? 'TAB' : null);
const ITS_OWN = new Set(['BLUETOOTH', 'WIFI', 'NOTIF', 'BEAMER', 'KEYBOARD', 'CAPTIONS', 'BRIGHT', 'TAB', 'SLIDE', 'VIDEO', 'TABLE', 'COLUMN']);
const isProgram = (p) => p?.op === 'open' || p?.op === 'program';
const go = (p) => [p.op === 'open' ? { op: 'focus', app: p.app } : p.op === 'program' ? { op: 'focus', name: p.name } : p];
const pct = (m) => (m.num >= 0 && m.num <= 100 ? m.num : null);
const secs = (m) => (m.has('MINUTE') ? (m.has('HALF') ? 30 : (m.num ?? 1) * 60) : m.num ?? 10);
const fives = (m) => Math.max(1, Math.min(20, Math.round(secs(m) / 5)));
const times = (m) => (m.num >= 2 && m.num <= 20 ? m.num : 1);
const pages = (k) => (m) => (times(m) > 1 ? combo(k === 'next_slide' ? 'pagedown' : 'pageup', times(m)) : key(k));
const P = 'PAGE|FILE|PDF|SCREEN|TEXT|TABLE|THIS';

/**
 * [kind, what must be said, what may be said beside it, the steps]. «A|B»: one of them.
 * Every word of an order must be explained by the meaning that is taken: more words explained wins.
 */
const FRAMES = [
  // ---- windows
  ['windows', ['CLOSE|DELETE', 'PLACE'], 'WINDOW THIS ALL PAGE', (m) => (m.place.op === 'open' || (m.place.op === 'folder') ? [{ op: 'close', app: m.place.app || m.place.folder }] : m.place.op === 'program' ? win('close', m.place) : null)],
  ['windows', ['CLOSE', 'FILE'], 'THIS', (m) => (/سكر|صك|قفل|غلق|بند/.test(m.word('CLOSE')) ? key('close_tab') : null)],
  ['windows', ['CLOSE|DELETE', 'WINDOW'], 'THIS ALL', (m) => (m.has('ALL') ? null : win('close'))],
  ['windows', ['MIN|SMALLER|DOWN|LOWER', 'PLACE'], 'WINDOW THIS DOWNQ LITTLE', (m) => (isProgram(m.place) ? win('minimize', m.place) : null)],
  ['windows', ['MIN|SMALLER|DOWN|LOWER', 'WINDOW'], 'THIS DOWNQ LITTLE', (m) => (m.has('ALL') ? null : win('minimize'))],
  ['windows', ['MIN|SMALLER|DOWN|DELETE|CLOSE', 'WINDOW', 'ALL'], 'THIS DOWNQ DESKTOP SHOW', (m) => (m.w('CLOSE') && !m.w('MIN|SMALLER|DOWN') ? null : key('show_desktop'))],
  ['windows', ['SHOW|GO|BACK|OPEN|DOWN|UP', 'DESKTOP'], 'ALL PREV', () => key('show_desktop')],
  ['windows', ['BIGGER|MAKE|SHOW|OPEN|RAISE|GO', 'PLACE', 'FULL|BIGQ|SCREEN|WIDTH'], 'WINDOW THIS ALL', (m) => (isProgram(m.place) ? win('maximize', m.place) : null)],
  ['windows', ['BIGGER', 'PLACE'], 'WINDOW THIS ALL SCREEN MUCH', (m) => (isProgram(m.place) ? win('maximize', m.place) : null)],
  ['windows', ['BIGGER|MAKE|RAISE', 'WINDOW'], 'THIS ALL FULL SCREEN BIGQ MUCH WIDTH', (m) => (m.w('BIGGER') || m.has('FULL') || m.has('BIGQ') || m.has('WIDTH') ? win('maximize') : null)],
  ['windows', ['MAKE|GO|SHOW|MIN|OPEN|BACK', 'PLACE', 'LEFT|RIGHT'], 'WINDOW SCREEN HALF CENTER THIS', (m) => (isProgram(m.place) && !(m.has('LEFT') && m.has('RIGHT')) ? win(m.has('LEFT') ? 'left' : 'right', m.place) : null)],
  ['windows', ['MAKE|GO|SHOW|MIN', 'WINDOW', 'LEFT|RIGHT'], 'SCREEN HALF CENTER THIS', (m) => win(m.has('LEFT') ? 'left' : 'right')],
  ['windows', ['GO|BACK|SHOW|OPEN', 'WINDOW', 'PREV|NEXT|LASTDONE'], 'THIS LITTLE', () => key('switch_window')],
  ['windows', ['GO|BACK|SHOW|OPEN', 'PLACE'], 'WINDOW THIS PAGE LITTLE NEXT PREV', (m) => (m.w('OPEN') || !isProgram(m.place) ? [m.place] : go(m.place))],
  // ---- up and down a page, and how big it is
  ['page', ['DOWN|GO|LOWER', 'PAGE|FILE|PDF|TABLE|TEXT|SCREEN'], 'DOWNQ LITTLE MUCH THIS', (m) => (m.w('GO') && !m.has('DOWNQ') ? null : scroll('down', m))],
  ['page', ['DOWN|LOWER', 'DOWNQ|LITTLE|MUCH'], 'THIS', (m) => (m.perched ? null : scroll('down', m))], // (standing on a window, he climbs down himself)
  ['page', ['UP|RAISE|GO|BACK', 'PAGE|FILE|PDF|TABLE|TEXT|SCREEN', 'UPQ|LITTLE|MUCH'], 'THIS UPQ LITTLE MUCH', (m) => (m.w('GO|BACK') && !m.has('UPQ') ? null : scroll('up', m))],
  ['page', ['UP|RAISE', 'PAGE'], 'THIS', (m) => scroll('up', m)],
  ['page', ['UP|RAISE', 'UPQ|LITTLE|MUCH'], 'THIS UPQ LITTLE', (m) => (m.perched ? null : scroll('up', m))],
  ['page', ['GO|DOWN|SHOW|MAKE|SKIP|LOWER|BACK', 'END'], 'PAGE FILE PDF TABLE TEXT THIS DOWNQ ALL', () => key('bottom')],
  ['page', ['GO|UP|SHOW|MAKE|BACK|RAISE', 'START|UPQ'], 'PAGE FILE PDF TABLE TEXT THIS UPQ ALL', (m) => (m.has('START') || m.has('ALL') ? key('top') : null)],
  ['page', ['BIGGER|RAISE|MAKE', `${P}|ZOOM`], 'LITTLE MUCH BIGQ THIS SCREEN ZOOM PAGE', (m) => ((m.w('RAISE|MAKE') && !m.w('BIGGER') && !m.has('ZOOM') && !(m.has('BIGQ') && m.has('PAGE'))) || m.has('SELECTED') ? null : twice('zoom_in', m))],
  ['page', ['BIGGER', 'LITTLE|MUCH'], '', (m) => twice('zoom_in', m)],
  ['page', ['SMALLER|LOWER', 'PAGE|FILE|PDF|SCREEN|ZOOM|TABLE|THIS'], 'LITTLE MUCH THIS ZOOM', (m) => (m.w('LOWER') && !m.w('SMALLER') && !m.has('ZOOM') ? null : twice('zoom_out', m))],
  ['page', ['SMALLER|BIGGER', 'WIDTH'], 'LITTLE MUCH THIS SHOW_', (m) => (m.w('BIGGER') ? twice('zoom_in', m) : twice('zoom_out', m))],
  ['page', ['SMALLER', 'LITTLE|MUCH'], '', (m) => twice('zoom_out', m)],
  ['page', ['BACK|MAKE|SMALLER|REPEAT|GO', 'ZOOM|FONT|PAGE|SCREEN|SHOW_', 'NORMAL|PCT100'], 'THIS NUM FONT PAGE SHOW_ LASTDONE PREV', () => key('zoom_reset')],
  ['page', ['BACK', 'PAGE'], '', (m) => (/رجعني|ردني|رجعنا/.test(m.said) ? [{ op: 'back' }] : null)],
  ['page', ['REFRESH'], 'PAGE THIS SCREEN PLACE', () => key('refresh')],
  ['page', ['REPEAT|MAKE', 'REFRESH'], 'PAGE THIS', () => key('refresh')],
  ['page', ['BACK|GO', 'PAGE', 'PREV|LASTDONE'], 'THIS', (m) => (/سكر|قفل/.test(m.said) ? null : [{ op: 'back', ...(/صفحه ورا|ورا صفحه|صفحه السابقه|صفحه اللي قبل/.test(m.said) ? { page: true } : {}) }])],
  ['page', ['GO|SHOW|OPEN|SKIP|DOWN', 'PAGE', 'NEXT'], 'THIS NUM', (m) => (times(m) > 1 ? combo('pagedown', times(m)) : key('page_down'))],
  ['page', ['GO|BACK|SHOW|UP', 'PAGE', 'PREV', 'PDF|FILE'], 'THIS NUM', (m) => (times(m) > 1 ? combo('pageup', times(m)) : key('page_up'))],
  ['page', ['GO|OPEN|SHOW|SKIP|BACK|UP|DOWN', 'PAGE', 'NUM'], 'PDF FILE THIS DOC', (m) => (m.toks('NUM').length === 1 && m.num <= 2000 && m.numAfter('PAGE') ? [{ op: 'page', n: m.num }] : null)],
  ['page', ['BIGGER|MAKE|SHOW|OPEN|RAISE', 'SCREEN|PAGE', 'FULL'], 'THIS ALL PAGE SCREEN', (m) => (m.has('VIDEO') ? null : key('fullscreen'))],
  ['page', ['CLOSE|BACK|STOP|SMALLER|UP', 'SCREEN', 'FULL'], 'THIS ALL', () => key('escape')],
  ['page', ['PRINT'], 'PAGE FILE THIS TABLE PDF TEXT ALL', (m) => (/^و?(?:ا?طبع|برنت|طباعه)/.test(m.word('PRINT')) ? key('print') : null)],
  ['page', ['PRINT', 'NUM'], 'PAGE FILE THIS TABLE COPY PDF', (m) => (/طبع|برنت/.test(m.word('PRINT')) && m.has('COPY') && m.num <= 40 ? office('print', { n: m.num }) : null)],
  ['page', ['ROTATE', 'PAGE|PDF|FILE'], 'THIS RIGHT LEFT', (m) => combo(m.has('LEFT') ? 'ctrl+bracketleft' : 'ctrl+bracketright', /مقلوب/.test(m.said) ? 2 : 1)],
  // «لين مية وخمسين بالمية»: exactly this big
  ['page', ['BIGGER|SMALLER|RAISE|LOWER|MAKE', 'PAGE|ZOOM|TEXT|SCREEN|PDF', 'NUM'], 'THIS FULL PCT100 NORMAL', (m) => zoomTo(m)],
  ['page', ['MAKE|BIGGER|SMALLER|BACK', 'PAGE|PDF|FILE', 'WIDTH|ALL'], 'THIS SCREEN FULL', (m) => (m.has('SCREEN') || m.has('WIDTH') ? combo('ctrl+backslash') : null)],
  // ---- the browser
  ['page', ['GO|SKIP', 'NEXT'], 'THIS', (m) => (m.prev ? null : key('page_down'))],
  ['browser', ['OPEN|MAKE|SHOW', 'TAB|PAGE', 'NEW'], 'NUM PLACE', (m) => (m.has('PAGE') && !m.has('TAB') ? (m.place?.app === 'browser' ? key('new_tab') : null) : key('new_tab'))],
  ['browser', ['MAKE|OPEN', 'TAB'], '', (m) => (/زيد|ضيف|اضف/.test(m.word('MAKE|OPEN')) ? key('new_tab') : null)],
  ['browser', ['CLOSE|DELETE', 'TAB'], 'THIS ONLY PAGE', (m) => (m.has('ALL') ? null : key('close_tab'))],
  ['browser', ['CLOSE|DELETE', 'PAGE'], 'THIS ONLY', (m) => (m.has('ALL') ? null : key('close_tab'))],
  ['browser', ['BACK|OPEN|REPEAT|SHOW', 'TAB|PAGE', 'LASTDONE'], 'END THIS', () => key('reopen_tab')],
  ['browser', ['GO|OPEN|SHOW|BACK|SKIP', 'TAB', 'NEXT'], 'THIS', () => key('next_tab')],
  ['browser', ['GO|OPEN|SHOW|BACK', 'TAB', 'PREV'], 'THIS', () => key('prev_tab')],
  ['browser', ['GO|OPEN|SHOW|BACK', 'TAB', 'START'], 'THIS', () => combo('ctrl+1')],
  ['browser', ['GO|OPEN|SHOW|BACK', 'TAB', 'END'], 'THIS', () => combo('ctrl+9')],
  ['browser', ['GO|OPEN|SHOW|BACK', 'TAB', 'ORD'], 'THIS', (m) => (m.ord >= 1 && m.ord <= 8 ? combo(`ctrl+${m.ord}`) : null)],
  ['browser', ['MAKE|SAVE', 'FAVORITE'], 'PAGE THIS', () => combo('ctrl+d')],
  ['browser', ['OPEN|SHOW|GO', 'HISTORY'], 'PLACE', (m) => (m.place && !['browser'].includes(m.place.app) ? null : combo('ctrl+h'))],
  // ---- the video
  ['video', ['STOP', 'VIDEO'], 'THIS LITTLE', () => combo('mediaplay')],
  ['video', ['PLAY|OPEN|REPEAT', 'VIDEO'], 'THIS', (m) => (/^(?:عيد|كرر|اعد)/.test(m.word('PLAY|OPEN|REPEAT')) ? combo('0') : combo('mediaplay'))],
  ['video', ['SKIP|FASTER', 'VIDEO|SECOND|MINUTE'], 'VIDEO SECOND MINUTE NUM LITTLE NEXT HALF', (m) => (/^و?سرع/.test(m.word('SKIP|FASTER')) && !m.has('SECOND') && !m.has('MINUTE') ? null : m.has('LITTLE') ? combo('right', 2) : combo('right', fives(m)))],
  ['video', ['BACK', 'VIDEO|SECOND|MINUTE'], 'VIDEO SECOND MINUTE NUM LITTLE PREV HALF', (m) => (m.has('LITTLE') ? combo('left', 2) : m.has('SECOND') || m.has('MINUTE') ? combo('left', fives(m)) : null)],
  ['video', ['BACK|PLAY|REPEAT|OPEN|GO', 'VIDEO', 'START|NEW'], 'THIS', () => combo('0')],
  ['video', ['BIGGER|MAKE|OPEN|RAISE|SHOW', 'VIDEO'], 'FULL SCREEN BIGQ SMALLQ ALL THIS WIDTH', (m) => (m.w('BIGGER') || m.has('FULL') || m.has('SCREEN') || m.has('WIDTH') || m.has('BIGQ') ? combo('f') : null)],
  ['video', ['BIGGER|MAKE', 'VIDEO', 'FULL|SCREEN|ALL'], 'FULL SCREEN ALL BIGQ', () => combo('f')],
  ['video', ['SMALLER|BACK|MAKE', 'VIDEO'], 'SMALLQ NORMAL FULL SCREEN THIS', (m) => (m.w('SMALLER') || m.has('SMALLQ') || m.has('NORMAL') ? key('escape') : null)],
  ['video', ['FASTER|RAISE', 'VIDEO|SPEED'], 'VIDEO SPEED LITTLE MUCH THIS HALF', (m) => (/ضعف|دبل/.test(m.said) ? combo('shift+period', 4) : combo('shift+period', m.has('LITTLE') ? 1 : 2))],
  ['video', ['SLOWER|LOWER|MAKE', 'VIDEO|SPEED', 'SLOWER|SPEED|LITTLE'], 'VIDEO SPEED LITTLE MUCH THIS SLOWER', (m) => (m.has('SLOWER') || m.has('SPEED') ? combo('shift+comma', m.has('MUCH') ? 2 : 1) : null)],
  ['video', ['SLOWER', 'VIDEO|SPEED'], 'VIDEO SPEED LITTLE MUCH THIS', (m) => combo('shift+comma', m.has('MUCH') ? 2 : 1)],
  ['video', ['OPEN|PLAY|MAKE|SHOW|CLOSE|DELETE', 'CAPTIONS'], 'VIDEO THIS PLACE ARABIC ENGLISH', (m) => (m.has('ARABIC') || m.has('ENGLISH') ? null : combo('c'))],
  ['video', ['GO|SHOW|SKIP|PLAY|OPEN', 'VIDEO', 'NEXT'], 'THIS', () => combo('shift+n')],
  ['video', ['SKIP|CLOSE|DELETE', 'AD'], 'THIS', () => press('تخطي')],
  // ---- the sound and the PC's own dials
  ['pc', ['RAISE|MAKE|UP|BIGGER|LOWER|DOWN|GO', 'SOUND', 'NUM'], 'LITTLE SPEAKER NORMAL THIS DEVICE', (m) => (pct(m) === null ? null : pc('volume', m.num))],
  ['pc', ['RAISE|UP|BIGGER', 'SOUND'], 'LITTLE MUCH LOWQ SMALLQ THIS DEVICE VIDEO', () => local('ارفع الصوت')],
  ['pc', ['LOWER|DOWN|SMALLER', 'SOUND'], 'LITTLE MUCH HIGHQ BIGQ THIS DEVICE VIDEO', () => local('نزل الصوت')],
  ['pc', ['MUTE|CLOSE|STOP', 'SOUND'], 'ALL THIS DEVICE VIDEO', () => local('اكتم الصوت')],
  ['pc', ['MUTE'], 'DEVICE VIDEO', () => local('اكتم الصوت')],
  ['pc', ['BACK|OPEN|PLAY', 'SOUND'], 'THIS DEVICE', (m) => (/شبك|وصل/.test(m.said) ? null : local('اكتم الصوت'))], // (the same key both ways)
  ['pc', ['SOUND', 'LOWQ'], 'MUCH THIS', () => local('ارفع الصوت')],
  ['pc', ['SOUND', 'HIGHQ'], 'MUCH THIS', () => local('نزل الصوت')],
  ['pc', ['RAISE|MAKE|UP|LOWER|DOWN|GO', 'BRIGHT', 'HALF'], 'SCREEN DEVICE LITTLE', () => pc('brightness', 50)],
  ['pc', ['RAISE|MAKE|UP|LOWER|DOWN|GO', 'BRIGHT', 'NUM'], 'SCREEN DEVICE LITTLE', (m) => (pct(m) === null ? null : pc('brightness', m.num))],
  ['pc', ['RAISE|UP|BIGGER', 'BRIGHT'], 'SCREEN DEVICE LITTLE MUCH LOWQ', () => pc('brightness', 'up')],
  ['pc', ['LOWER|DOWN|SMALLER', 'BRIGHT'], 'SCREEN DEVICE LITTLE MUCH HIGHQ', () => pc('brightness', 'down')],
  ['pc', ['SCREEN|BRIGHT', 'LOWQ|DARK'], 'MUCH DEVICE RAISE BIGGER', () => pc('brightness', 'up')],
  ['pc', ['MAKE|SHOW|OPEN|REPEAT|UP|GO', 'BEAMER', 'SAME'], 'SCREEN DEVICE THIS ALL', () => pc('screens', 'duplicate')],
  ['pc', ['REPEAT|MAKE|COPY', 'SCREEN', 'SAME|BEAMER'], 'DEVICE BEAMER', () => pc('screens', 'duplicate')],
  ['pc', ['MAKE|OPEN|BIGGER', 'BEAMER|SCREEN', 'EXTEND'], 'SCREEN DEVICE BEAMER', () => pc('screens', 'extend')],
  ['pc', ['SHOW|MAKE|OPEN|GO', 'BEAMER', 'ONLY'], 'SCREEN UP CLOSE DEVICE', () => pc('screens', 'projector')],
  ['pc', ['CLOSE|STOP', 'BEAMER'], 'SCREEN THIS', () => pc('screens', 'pc')],
  ['pc', ['GO|MAKE|OPEN|BACK', 'KEYBOARD|TEXT', 'ENGLISH|ARABIC'], 'THIS TEXT', (m) => (m.has('KEYBOARD') || m.w('GO|BACK') ? pc('language', m.has('ENGLISH') ? 'en' : 'ar') : null)],
  ['pc', ['CLOSE|STOP|MUTE|DELETE', 'NOTIF'], 'THIS ALL DEVICE', () => [{ op: 'settings', page: 'notifications' }, ...press('عدم الازعاج')]],
  ['pc', ['OPEN|SHOW|GO|CLOSE', 'WIFI'], 'THIS', () => [{ op: 'settings', page: 'network-wifi' }]],
  ['pc', ['OPEN|SHOW|GO|CLOSE', 'BLUETOOTH'], 'THIS SOUND DEVICE', () => [{ op: 'settings', page: 'bluetooth' }]],
  ['pc', ['OPEN|MAKE|CLOSE|GO', 'NIGHT'], 'BRIGHT SCREEN DEVICE', () => [{ op: 'settings', page: 'nightlight' }]],
  ['pc', ['OPEN|MAKE|CLOSE|GO', 'DARK'], 'SCREEN DEVICE', () => [{ op: 'settings', page: 'colors' }]],
  ['pc', ['TAKE|MAKE', 'SHOT|SCREEN'], 'SCREEN THIS ALL SHOT DOC', (m) => (m.has('SHOT') || /^و?(?:خذ|صور|التقط|لقط)/.test(m.word('TAKE|MAKE')) ? [{ op: 'shot' }] : null)],
  ['pc', ['LOCK', 'DEVICE'], 'THIS', (m) => (/قفل/.test(m.word('LOCK')) ? pc('lock', 'now') : null)],
  // ---- PowerPoint
  ['powerpoint', ['PLAY|OPEN|SHOW|MAKE', 'SHOW_|SLIDE'], 'START SLIDE SHOW_ THIS SCREEN FULL ALL', (m) => (!m.has('SHOW_') && !m.has('ALL') ? null : m.has('SLIDE') && m.has('THIS') ? combo('shift+f5') : key('slideshow'))],
  ['powerpoint', ['PLAY|OPEN|SHOW', 'SHOW_', 'SLIDE', 'NUM|ORD'], 'THIS', (m) => [{ op: 'slide', n: m.num ?? m.ord }, ...combo('shift+f5')]],
  ['powerpoint', ['PLAY', 'SLIDE', 'NUM|ORD'], 'THIS SHOW_', (m) => [{ op: 'slide', n: m.num ?? m.ord }, ...combo('shift+f5')]],
  ['powerpoint', ['PLAY', 'SLIDE', 'THIS'], 'SHOW_', () => combo('shift+f5')],
  ['powerpoint', ['PASTE|MAKE', 'SHOW_'], 'THIS', (m) => (m.prev && COPIED(m.prev) && m.it ? [{ op: 'focus', app: 'powerpoint' }, ...key('paste')] : null)],
  ['powerpoint', ['PASTE|MAKE', 'SLIDE', 'NEW'], 'THIS', (m) => (m.prev && COPIED(m.prev) && m.it ? [{ op: 'focus', app: 'powerpoint' }, ...office('new_slide'), ...key('paste')] : null)],
  ['powerpoint', ['CLOSE|STOP|UP|BACK', 'SHOW_'], 'THIS SCREEN SLIDE', () => key('end_show')],
  ['powerpoint', ['GO|SHOW|SKIP|OPEN|DOWN|PLAY', 'SLIDE', 'NEXT'], 'NUM THIS', pages('next_slide')],
  ['powerpoint', ['GO|BACK|SHOW|UP|REPEAT', 'SLIDE', 'PREV'], 'NUM THIS', pages('prev_slide')],
  ['powerpoint', ['BACK', 'SLIDE'], 'THIS', (m) => (m.toks('SLIDE')[0]?.num === 2 ? combo('pageup', 2) : key('prev_slide'))],
  ['powerpoint', ['BACK', 'SLIDE', 'NUM'], 'PREV THIS', (m) => (m.numAfter('SLIDE') ? [{ op: 'slide', n: m.num }] : combo('pageup', times(m)))],
  ['powerpoint', ['SKIP', 'SLIDE', 'NUM'], 'NEXT', (m) => (m.numAfter('SLIDE') ? [{ op: 'slide', n: m.num }] : combo('pagedown', times(m)))],
  ['powerpoint', ['SKIP|GO', 'SLIDE'], 'THIS', (m) => (m.toks('SLIDE')[0]?.num === 2 ? combo('pagedown', 2) : m.w('SKIP') ? key('next_slide') : null)],
  ['powerpoint', ['GO|SHOW|OPEN|SKIP|BACK|UP', 'SLIDE', 'NUM|ORD'], 'THIS', (m) => (m.has('ORD') || m.numAfter('SLIDE') ? [{ op: 'slide', n: m.num ?? m.ord }] : null)],
  ['powerpoint', ['GO|SHOW|OPEN|SKIP|BACK', 'SLIDE', 'START'], 'THIS', () => [{ op: 'slide', n: 1 }]],
  ['powerpoint', ['GO|SHOW|OPEN|SKIP|BACK', 'SLIDE', 'END'], 'THIS', () => combo('end')],
  ['powerpoint', ['MAKE|OPEN|SHOW', 'SLIDE', 'NEW'], 'NUM MUCH THIS NEXT', () => office('new_slide')],
  ['powerpoint', ['COPY|REPEAT', 'SLIDE'], 'THIS SAME', (m) => (/نسخ|كرر/.test(m.word('COPY|REPEAT')) ? office('duplicate_slide') : null)],
  ['powerpoint', ['DELETE', 'SLIDE'], 'THIS', () => office('delete_slide')],
  ['powerpoint', ['MAKE|CLOSE|OPEN', 'SCREEN', 'EFFECTS'], 'SHOW_ THIS', () => combo('b')],
  // ---- words on a page
  ['word', ['UNDO'], 'STEP END LASTDONE THIS NUM', (m) => (times(m) > 1 ? combo('ctrl+z', times(m)) : key('undo'))],
  ['word', ['BACK|DELETE|CLOSE', 'STEP|LASTDONE'], 'END THIS NUM TEXT PREV', (m) => (m.has('TAB') ? null : times(m) > 1 ? combo('ctrl+z', times(m)) : key('undo'))],
  ['word', ['COPY', 'SELECTED|TEXT|THIS|TABLE'], 'TEXT SELECTED THIS WORD_ TITLE TABLE ALL', (m) => (m.has('ALL') ? [...key('select_all'), ...key('copy')] : key('copy'))],
  ['word', ['CUT', 'SELECTED|TEXT|THIS'], 'TEXT SELECTED THIS WORD_', () => key('cut')],
  ['word', ['PASTE'], 'TEXT THIS TABLE LASTDONE', () => key('paste')],
  ['word', ['PASTE', 'PLACE'], 'TEXT THIS TABLE FILE', (m) => (isProgram(m.place) ? [...go(m.place), ...key('paste')] : null)],
  ['word', ['SELECT', 'ALL'], 'TEXT PAGE FILE THIS TABLE', () => key('select_all')],
  ['word', ['DELETE', 'SELECTED'], 'TEXT THIS WORD_ TITLE', () => key('backspace')],
  ['word', ['SAVE'], 'FILE PAGE THIS TEXT SHOW_ TABLE ALL LASTDONE', () => key('save')],
  ['word', ['SAVE|MAKE|COPY|GO', 'PDF'], 'FILE PAGE THIS SHOW_ TABLE', () => office('pdf')],
  ['word', ['MAKE|OPEN', 'PAGE', 'NEW'], '', (m) => (m.prev && ['open', 'focus'].includes(m.prev.op) ? (m.prev.app === 'word' ? key('new_file') : m.prev.app === 'browser' ? key('new_tab') : null) : office('page_break'))],
  ['word', ['OPEN|MAKE', 'FILE|PAGE', 'NEW'], 'PLACE', (m) => (m.place && !['word', 'excel', 'powerpoint', 'notepad'].includes(m.place.app) ? null : m.has('PAGE') && !m.has('FILE') ? null : m.place ? [...go(m.place), ...key('new_file')] : key('new_file'))],
  ['word', ['MAKE|BIGGER|OPEN', 'TEXT|TITLE|SELECTED|FONT|THIS|WORD_', 'BOLD'], 'TEXT TITLE SELECTED THIS FONT', () => fmt('bold')],
  ['word', ['MAKE', 'TEXT|TITLE|SELECTED|FONT|THIS|WORD_', 'ITALIC'], 'TEXT TITLE SELECTED THIS FONT', () => fmt('italic')],
  ['word', ['MAKE', 'FONT', 'UNDER'], 'TEXT TITLE SELECTED THIS WORD_', () => fmt('underline')],
  ['word', ['MAKE|GO|ALIGN', 'TEXT|TITLE|SELECTED|THIS|WORD_', 'CENTER'], 'TEXT TITLE SELECTED THIS PAGE WORD_', () => fmt('center')],
  ['word', ['ALIGN', 'TEXT|TITLE|SELECTED|THIS|WORD_'], 'TEXT TITLE SELECTED THIS', () => fmt('center')],
  ['word', ['MAKE|GO', 'TEXT|TITLE|SELECTED', 'RIGHT|LEFT'], 'TEXT TITLE SELECTED THIS PAGE', (m) => fmt(m.has('RIGHT') ? 'right' : 'left')],
  ['word', ['BIGGER|RAISE', 'FONT|SELECTED|TITLE'], 'TEXT TITLE SELECTED THIS FONT LITTLE MUCH SMALLQ', () => fmt('grow')],
  ['word', ['SMALLER|LOWER', 'FONT|SELECTED|TITLE'], 'TEXT TITLE SELECTED THIS FONT LITTLE MUCH BIGQ', () => fmt('shrink')],
  ['word', ['MAKE|BIGGER|SMALLER|RAISE|LOWER|GO', 'FONT|TITLE|SELECTED|TEXT', 'NUM'], 'TEXT TITLE SELECTED THIS FONT', (m) => (m.num >= 6 && m.num <= 120 ? fmt('size', m.num) : null)],
  ['word', ['FONT', 'NUM'], 'TITLE SELECTED THIS TEXT FONT', (m) => (m.num >= 6 && m.num <= 120 ? fmt('size', m.num) : null)],
  ['word', ['MAKE|OPEN', 'MARKS'], 'TEXT SELECTED THIS', () => fmt('bullets')],
  ['word', ['MAKE|OPEN', 'NUMBERS'], 'TEXT SELECTED THIS MARKS', (m) => (m.has('MARKS') || /ترقيم|مرقم/.test(m.word('NUMBERS')) ? fmt('numbers') : null)],
  ['word', ['MAKE', 'TABLE', 'NUM'], 'COLUMN ROW NEW CELL THIS TEXT DOWNQ UPQ', (m) => { const c = m.near('COLUMN'); const r = m.near('ROW'); return c && r && c <= 20 && r <= 60 ? office('table', { cols: c, rows: r }) : null; }],
  // ---- Excel
  ['excel', ['SUM', 'COLUMN|SELECTED|THIS|CELL'], 'LETTER DOWNQ THIS ALL MAKE SELECTED SUM', (m) => (/(?:^| )و?(?:ضيف|اضف|زيد|ادرج|دخل)\S*(?: لي)? (?:ال)?عمود/.test(m.said) ? null : office('sum', m.letter ? { col: m.letter } : {}))], // («ضيف عمود المجموع» wants a new column)
  ['excel', ['AVERAGE', 'COLUMN|SELECTED|CELL'], 'LETTER DOWNQ THIS ALL MAKE SELECTED TAKE SHOW', (m) => office('average', m.letter ? { col: m.letter } : {})],
  ['excel', ['SORT', 'COLUMN|TABLE|SELECTED|THIS|UPWARD|DOWNWARD'], 'LETTER THIS UPWARD DOWNWARD COLUMN TABLE BIGGER SMALLER HIGHQ BIGQ SMALLQ LOWQ', (m) => { const up = m.at('UPWARD|SMALLQ|LOWQ'); const down = m.at('DOWNWARD|BIGQ|HIGHQ'); return office('sort', { ...(m.letter ? { col: m.letter } : {}), ...(down >= 0 && (up < 0 || down < up) ? { desc: true } : {}) }); }],
  ['excel', ['MAKE', 'ROW'], 'NEW THIS UPQ DOWNQ PREV NEXT', (m) => (m.has('NEW') || /^و?(?:ضيف|اضف|زيد|ادرج|دخل)/.test(m.word('MAKE')) ? office('insert_row') : null)],
  ['excel', ['MAKE', 'COLUMN'], 'NEW THIS RIGHT LEFT PREV NEXT LETTER', (m) => (/عمود (?:ال|لل)?(?:مجموع|متوسط|معدل)/.test(m.said) ? null : m.has('NEW') || /^و?(?:ضيف|اضف|زيد|ادرج|دخل)/.test(m.word('MAKE')) ? office('insert_col', m.letter ? { col: m.letter } : {}) : null)],
  ['excel', ['DELETE', 'ROW'], 'THIS NUM', (m) => (/(?:^| )(?:ال)?صف علي(?: |$)/.test(m.said) ? null : office('delete_row', m.num ? { n: m.num } : {}))], // («صف علي» is Ali's)
  ['excel', ['DELETE', 'COLUMN'], 'THIS LETTER', (m) => office('delete_col', m.letter ? { col: m.letter } : {})],
  ['excel', ['MAKE', 'BORDER'], 'TABLE CELL SELECTED THIS ALL', () => office('borders')],
  ['excel', ['MERGE', 'CELL|SELECTED|THIS'], 'CELL SELECTED THIS', () => office('merge')],
  ['excel', ['STOP|MAKE', 'ROW', 'START'], 'STOP', (m) => (/ثبت|جمد/.test(m.said) ? office('freeze') : null)],
  // ---- files
  ['files', ['OPEN|SHOW|GO', 'DOWNLOADS'], 'FOLDER FILE', () => [{ op: 'folder', folder: 'downloads' }]],
];
/** The browser's own steps of size: how many presses from 100%. */
const SIZES = { 110: 1, 125: 2, 150: 3, 175: 4, 200: 5, 250: 6, 300: 7 }; const SMALL_SIZES = { 90: 1, 80: 2, 75: 3, 67: 4, 50: 5 };
const zoomTo = (m) => { if (m.has('SOUND') || m.has('BRIGHT') || !/(?:بالميه|في الميه|بالمئه|زوم|تكبير)/.test(m.said)) return null; const n = m.toks('NUM').map((x) => x.num).find((x) => SIZES[x] || SMALL_SIZES[x]); return n ? [...key('zoom_reset'), ...combo(SIZES[n] ? 'ctrl+plus' : 'ctrl+minus', SIZES[n] || SMALL_SIZES[n])] : null; };
const scroll = (dir, m) => [{ op: 'scroll', dir, amount: m.has('MUCH') ? 15 : m.has('LITTLE') ? 3 : 7 }];
const twice = (k, m) => (m.has('MUCH') ? [...key(k), ...key(k), ...key(k)] : key(k));

const ORD = { اول: 1, اولي: 1, ثاني: 2, ثانيه: 2, ثالث: 3, ثالثه: 3, رابع: 4, رابعه: 4, خامس: 5, خامسه: 5, سادس: 6, سادسه: 6, سابع: 7, سابعه: 7, ثامن: 8, ثامنه: 8, تاسع: 9, تاسعه: 9, عاشر: 10, عاشره: 10 };
const LETTER = { اي: 'A', ايه: 'A', بي: 'B', سي: 'C', دي: 'D', اف: 'F', جي: 'G', اتش: 'H' };

// ---------------------------------------------------------------- what he names himself: files, words, sums

const FNOUN = '(?:ال|ه|هال)?(?:ملف|فايل|مستند|عرض|كتاب|ورقه|صوره|مجلد|فولدر|كشف|درس|اختبار|امتحان|خطه|ملخص|بوربوينت|وورد|اكسل|pdf|فيديو)';
const FOLDER = { 'سطح المكتب': 'desktop', ديسكتوب: 'desktop', الديسكتوب: 'desktop', مستندات: 'documents', المستندات: 'documents', تنزيلات: 'downloads', التنزيلات: 'downloads', صور: 'pictures', الصور: 'pictures' };
const USB = /^(?:ال)?(?:فلاش|فلاشه|فلاشي|فلاشتي|يو اس بي|usb|ذاكره|هارد|هاردسك)$/;
const KIND = [[/pdf/, 'pdf'], [/وورد|مستند/, 'word'], [/اكسل/, 'excel'], [/بوربوينت|عرض/, 'powerpoint'], [/صوره/, 'picture'], [/فيديو/, 'video']];
/** Where a file goes: one of his own folders, a folder by its name, or the stick. */
function whereTo(x) {
  const n = String(x || '').trim().replace(/^(?:(?:الي|علي|في|داخل|ل|ب) )+/, '').replace(/^لل(?=..)/, 'ال').replace(/^[بل](?=ال)/, '').trim();
  if (!n) return null;
  if (USB.test(n)) return { usb: true };
  if (FOLDER[n]) return { folder: FOLDER[n] };
  const m = /^(?:ال|ه|هال)?(?:مجلد|فولدر) (.{2,50})$/.exec(n);
  return m ? { name: m[1] } : null;
}
const MOVE = '(?:انقل|حرك|ود|ودي|وده|حول|شل)'; const COPY_ = '(?:انسخ|حط نسخه(?: من| منه| منها)?|سو نسخه(?: من| منه| منها)?|كوبي)';
/** The file's name out of «ملف الدرجات اللي في التنزيلات», or null. */
function fileName(x) {
  const n = String(x || '').replace(/ (?:اللي |الي |بو )?(?:من|في|علي)(?: ?(?:ال)?(?:تنزيلات|سطح المكتب|ديسكتوب|مستندات|صور|كمبيوتر|جهاز))$/, '').replace(new RegExp(`^${FNOUN} (?=..)`), '').replace(/^(?:ال)?(?:pdf|وورد|اكسل|بوربوينت) (?=..)/, '').replace(/ (?:ال)?(?:pdf|وورد|اكسل|بوربوينت)$/, '').trim();
  return n.length >= 2 && !/^(?:هذا|هذي|الملف|ملف)$/.test(n) && !forms(n.split(' ')[0]).some((y) => !y.noun && !y.weak && LEX.get(y.k).some((z) => z.doing)) ? n : null;
}
const kindIn = (x) => KIND.find(([r]) => r.test(x))?.[1];
/** The same words as he said them (names keep their letters). */
const asSaid = (w, raw, part) => { const p = part.split(' '); for (let i = 0; i + p.length <= w.length; i += 1) if (p.every((y, k) => w[i + k] === y)) return raw.slice(i, i + p.length).join(' ').replace(/^[«"“]+|[»"”.،,؛]+$/g, ''); return part; };
const FONTS = [[/^(?:ال)?تاهوما$/, 'Tahoma'], [/^(?:ال)?ا?ر[ي]?ال$|^اريال$/, 'Arial'], [/^(?:ال)?كال[يا]بري$/, 'Calibri'], [/^(?:ال)?تايمز(?: نيو رومان)?$/, 'Times New Roman'], [/^(?:ال)?كايرو$/, 'Cairo'], [/^(?:ال)?تجوال$|^(?:ال)?تجول$/, 'Tajawal'], [/^سي[جق]و(?: يو اي)?$/, 'Segoe UI'], [/^(?:ال)?(?:ساكال )?مجله$/, 'Sakkal Majalla'], [/^(?:ال)?(?:عربي تقليدي|ترادشنال ارابيك|تقليدي)$/, 'Traditional Arabic'], [/^دبي$/, 'Dubai'], [/^(?:ال)?امير[يه]*$/, 'Amiri']];
const SIGNS = [[/^(?:في|ضرب|مضروب|مضروبه)$/, '*'], [/^(?:علي|تقسيم|قسمه|مقسوم|مقسومه)$/, '/'], [/^(?:زايد|زائد|جمع|و|مع)$/, '+'], [/^(?:ناقص|طرح|من)$/, '-']];
const DO_SUM = { اضرب: '*', اقسم: '/', اجمع: '+', اطرح: '-', احسب: null, احسبلي: null, اضربلي: '*', حسب: null };

/** The same order with the word everybody uses for it: «وصلني لإعدادات…» → «افتح إعدادات…», «سجل فيها…» → «اكتب فيها…». */
export function plainWords(w, prev) {
  const f = forms(w[0]).filter((x) => !x.noun).flatMap((x) => LEX.get(x.k).filter((y) => y.doing).map((y) => y.c)); const out = [];
  const rest = w.slice(1).filter((x, i) => !(i === 0 && /^(?:لي|لنا|لهم|علي|الي)$/.test(x)));
  if (!rest.length) return out;
  const bare = [rest[0].replace(/^لل(?=..)/, 'ال').replace(/^ل(?=ا.{3,})/, ''), ...rest.slice(1)];
  if (/^(?:سجل|دون|حط|ضيف|خط)$/.test(w[0]) && /^(?:فيها|فيه)$/.test(rest[0]) && prev && ['open', 'program', 'focus'].includes(prev.op)) out.push(['اكتب', ...rest]);
  if (f.some((c) => ['OPEN', 'SHOW', 'GO', 'BACK'].includes(c))) out.push(['افتح', ...bare], ['روح', ...rest]);
  if (f.includes('CLOSE')) out.push(['سكر', ...bare]);
  return out.filter((x) => x.join(' ') !== w.join(' '));
}

const NTH = [/^ثاني(?:ه)?$/, /^ثالث(?:ه)?$/, /^رابع(?:ه)?$/, /^خامس(?:ه)?$/, /^سادس(?:ه)?$/, /^سابع(?:ه)?$/, /^ثامن(?:ه)?$/];
/** «هالملف», «هذا الملف», «الملف المحدد»: the one he picked, not a file of that name. */
const PICKED = /^(?:(?:هذا|هذي) (?:ال)?|ال|ه|هال)(?:ملف|فايل|مجلد|فولدر|صوره)(?: (?:هذا|هذي|(?:ال)?محدد|(?:ال)?محدده|اللي (?:محدده|محدد|حددته|حددتها)))?$/;
/** @returns {{steps: object[], kind: string}|null|undefined} undefined: not one of these */
function byName(w, raw, o) {
  const said = w.join(' '); let m;
  // «اضرب ١٤٥ في ١٧» in the calculator that was just opened
  if (['open', 'focus'].includes(o.prev?.op) && o.prev.app === 'calculator' && DO_SUM[w[0]] !== undefined) {
    const r = w.slice(1).filter((x) => !/^(?:فيها|فيه|لي|لنا|عليها|بها)$/.test(x)); const out = []; const base = DO_SUM[w[0]];
    for (let i = 0; i < r.length;) { const n = numberAt(r, i); if (n) { out.push(String(n.v)); i += n.n; continue; } const g = SIGNS.find(([re]) => re.test(r[i]))?.[1]; if (!g && out.length >= 3 && out.length % 2) break; if (!g || !out.length || /[*/+-]$/.test(out[out.length - 1])) return null; out.push(base && /^[*/+-]$/.test(g) && (base !== '-' || g !== '-') ? base : g); i += 1; }
    return out.length >= 3 && out.length % 2 === 1 ? { steps: [{ op: 'type', text: out.join('') }, { op: 'key', key: 'enter' }], kind: 'multi' } : null;
  }
  // «بدل نوع الخط إلى تاهوما»
  m = /^(?:غير|بدل|حول|خل|خلي|حط|سو|سوي|استعمل)(?: لي)? (?:(?:ال)?نوع )?(?:ال)?(?:خط|خطه|خطها|فونت)(?: (?:حق|مال) \S+)?(?: نوعه| نوعها)? (?:الي |ل ?|علي )?(?:خط )?(.{3,30})$/.exec(said);
  if (m) { const f = FONTS.find(([r]) => r.test(m[1])); if (f) return { steps: fmt('font', f[1]), kind: 'word' }; }
  // «من قائمة إدراج اختار أشكال»
  m = /^(?:من|في) (?:ال)?(?:قايمه|تبويب|شريط|تاب) (?!جديد)(\S+(?: \S+)?) (?:اختار|اختر|اضغط|افتح|شغل|دوس|خذ)(?: لي)?(?: علي)? (.{2,40})$/.exec(said);
  if (m) return { steps: [...press(m[1]), ...press(m[2])], kind: 'anyprogram' };
  // «الوورد يمين والكروم يسار»
  m = /^(?:خل |خلي |حط |ابغي |ابا |اريد )?(.{3,25}?) (?:علي |ع |في |جهه )?(?:ال)?(يمين|يسار|شمال) و(?:حط |خل )?(.{3,25}?) (?:علي |ع |في |جهه )?(?:ال)?(يمين|يسار|شمال)(?: جنب بعض| مع بعض)?$/.exec(said);
  if (m && m[2] !== m[4]) { const a = o.place(m[1]); const b = o.place(m[3]); if (isProgram(a) && isProgram(b)) return { steps: [...win(m[2] === 'يمين' ? 'right' : 'left', a), ...win(m[4] === 'يمين' ? 'right' : 'left', b)], kind: 'windows' }; }
  // «شغل أول واحد», «افتح أول نتيجة» after a search
  if (/^(?:شغل|افتح|بطل|فج|اختار|اختر|حط|ادخل|اضغط|خذ|هات|روح)(?: لي)?(?: علي| ل)? ?(?:ال)?(?:اول|اولي)(?: (?:واحد|واحده|وحده|نتيجه|فيديو|مقطع|موقع|رابط|شي|خيار|وحده تطلع|واحد يطلع))?(?: (?:يطلع|تطلع|طلع|منهم|فيهم|لي))*$/.test(said) && (o.prev?.op === 'search' || /نتيجه|فيديو|مقطع|موقع|رابط/.test(said))) return { steps: [{ op: 'first', ...(o.prev?.op === 'search' ? { query: o.prev.query, engine: o.prev.engine } : /فيديو|مقطع/.test(said) ? { engine: 'youtube' } : {}) }], kind: 'browser' };
  // «كبرها تملي الشاشة»: the window
  if (/^(?:كبر|وسع)(?:ها|ه) (?:و?(?:خل|خلي)(?:ها|ه) )?(?:تملي|تملا|يملي|يملا|تاخذ|ياخذ|ملي|ملء|علي قد) (?:ال)?شاشه(?: كلها| كامله)?$/.test(said)) return { steps: win('maximize'), kind: 'windows' };
  // «خلي الصفحة تطلع كاملة على الشاشة»: fitted, the window stays as it is
  if (/^(?:خل|خلي) (?:ال|هال)?(?:صفحه|ورقه) (?:تطلع|تبان|تبين|تظهر) (?:كامله|كلها)(?: (?:علي|في) (?:ال)?شاشه)?$/.test(said)) return { steps: [{ op: 'combo', keys: 'ctrl+backslash' }], kind: 'page' };
  // «افتح النتيجة الثالثة», «شغل ثاني فيديو»: by its place in the list of results
  m = /^(?:شغل|افتح|بطل|فج|ادخل|اضغط|هات)(?: لي)?(?: علي)? (?:(?:ال)?(نتيجه|رابط|فيديو|مقطع) (?:رقم |ال)?(\S+)|(\S+) (نتيجه|رابط|فيديو|مقطع))$/.exec(said);
  if (m) { const k = NTH.findIndex((r) => r.test((m[2] || m[3]).replace(/^ال/, ''))); const n = k >= 0 ? k + 2 : /رقم/.test(said) ? numOf(m[2]) : null; if (n >= 1 && n <= 10) return { steps: [{ op: 'first', n, ...(o.prev?.op === 'search' ? { query: o.prev.query, engine: o.prev.engine } : /فيديو|مقطع/.test(said) ? { engine: 'youtube' } : {}) }], kind: 'browser' }; }
  // «كل كلمة تمرين خلها نشاط», «بدل كلمة س بكلمة ص في الملف كله»
  const IN = '(?: (?:في|ب)(?: كل)? ?(?:ال|ه|هال)?(?:ملف|مستند|صفحه|ورقه|جدول|وورد|عرض)(?: كله| كلها| كامل)?)?'; const W = '(?:(?:ال|ه|هال)?(?:كلمه|كلمات|عباره|رقم) )?';
  m = new RegExp(`^(?:كل |اي |جميع )${W}(.{1,40}?)${IN} (?:خلها|خليها|خله|غيرها|بدلها|حولها|سوها|حط مكانها|حط بدالها|حط بدلها|اقلبها) (?:الي |ل |ب )?${W}(.{1,40}?)${IN}$`).exec(said)
    || new RegExp(`^(?:استبدل|بدل|غير|حول|شيل)(?: لي)? (?:كل |اي |جميع )?${W}(.{1,40}?)${IN} (?:(?:بكلمه|الي كلمه|وحط مكانها|وحط بدالها|وحط بدلها|وخلها|وخليها) |(?:الي |ب ?)(?:كلمه )?)${W}(.{1,40}?)${IN}$`).exec(said);
  if (m && /كلمه|كلمات|عباره|كل |جميع |استبدل/.test(said) && !/^(?:اسم|لون|حجم|خط|شريحه|صفحه|تبويب|نافذه)/.test(m[1]) && m[1].split(' ').length <= 4) return { steps: [{ op: 'office', do: 'replace', find: asSaid(w, raw, m[1]), with: asSaid(w, raw, m[2]) }], kind: 'word' };
  // a new name for a file
  m = new RegExp(`^(?:غير|بدل|عدل|حط)(?: لي)? (?:ال)?اسم(?:ه)? (.{2,60}?) (?:الي |ل ?|ب |باسم |وسمه |وخله |وخليه |خله |خليه |سمه )(.{2,60})$`).exec(said) || new RegExp(`^(?:سم|سمي|سمه)(?: لي)? (${FNOUN}(?: هذا| هذي)?|هذا) (?:باسم )?(.{2,60})$`).exec(said);
  if (m && new RegExp(`^(?:هذا |هذي )?${FNOUN}|^هذا$`).test(m[1])) { const own = /^(?:هذا |هذي |هال)?(?:ال|هال)?(?:ملف|مجلد|فولدر)(?: (?:هذا|هذي|المحدد|اللي حددته))?$|^هذا$/.test(m[1]); const q = own ? null : fileName(m[1]); return own || q ? { steps: [{ op: 'filedo', do: 'rename', ...(q ? { query: q } : { this: true }), name: asSaid(w, raw, m[2]) }], kind: 'files' } : null; }
  // a file to another folder or to the stick; «ملف الدرجات انقله إلى…»: the verb first
  if (new RegExp(`^${FNOUN}(?: |$)`).test(said)) { const k = w.findIndex((x, i) => i > 0 && /^(?:انقله|انقلها|حركه|حركها|وده|ودها|انسخه|انسخها)$/.test(x)); if (k > 0) { const v = w[k].replace(/(?:ها|ه)$/, ''); return byName([v, ...w.slice(0, k), ...w.slice(k + 1)], [v, ...raw.slice(0, k), ...raw.slice(k + 1)], o) ?? null; } }
  const mv = new RegExp(`^(${MOVE}|${COPY_})(?: لي)? (.{2,60}?)(?: من (?:ال)?(?:تنزيلات|سطح المكتب|ديسكتوب|مستندات|صور))? ((?:الي|علي|في|ل|لل|داخل|لمجلد|للفلاش|بالفلاش|لفولدر)(?: ?.{2,50}))$`).exec(said);
  if (mv && (new RegExp(`^${FNOUN}`).test(mv[2]) || whereTo(mv[3].replace(/^لل/, 'ال').replace(/^لمجلد/, 'مجلد')))) {
    const to = whereTo(mv[3].replace(/^بال/, 'ال').replace(/^لل/, 'ال').replace(/^ل(?=مجلد|فولدر)/, '')); const from = mv[2]; const q = PICKED.test(from) ? null : fileName(from);
    if (to && (q || PICKED.test(from))) return { steps: [{ op: 'filedo', do: new RegExp(`^${COPY_}$`).test(mv[1]) ? 'copy' : 'move', ...(q ? { query: q, ...(kindIn(from) ? { kind: kindIn(from) } : {}) } : { this: true }), to }], kind: 'files' };
  }
  // «كتاب الطالب افتحه على صفحة ٦٣»: the file, then its page
  m = new RegExp(`^(?:(?:افتح|هات|طلع|بطل|فج|شغل)(?: لي)? )?(${FNOUN} .{2,50}?) (?:افتحه |افتحها |وروح |وافتحه )?(?:علي|في|ل|عند|من) ?(?:ال)?صفحه (?:رقم )?(.+)$`).exec(said);
  if (m) { const n = numberAt(m[2].split(' '), 0); const q = fileName(m[1]); if (q && n && n.n === m[2].split(' ').length) return { steps: [{ op: 'file', query: q, ...(kindIn(m[1]) ? { kind: kindIn(m[1]) } : {}) }, { op: 'page', n: n.v }], kind: 'files' }; }
  return undefined;
}

/** «سجل حالي في المفكرة عندي اجتماع…»: a program is named, the words after it are his. @returns {object[]|null} */
export function writeInside(w, says, place) {
  const m = /^(?:اكتب|سجل|دون|حط|ضيف|اكتبلي|سجلي)$/.test(w[0]) ? 1 : 0; if (!m) return null;
  let i = 1; while (/^(?:لي|حالي|عندك|لنا|تو|الحين)$/.test(w[i] || '')) i += 1;
  let from = null;
  if (/^(?:في|داخل|علي)$/.test(w[i] || '')) from = i + 1; else if (/^بال/.test(w[i] || '')) from = i;
  if (from === null) return null;
  for (const n of [2, 1]) { const p = place(w.slice(from, from + n).join(' ').replace(/^بال/, 'ال')); if (p && ['word', 'powerpoint', 'excel'].includes(p.app)) return null; /* Office's own road writes there, open or not */ if (isProgram(p) && w.length > from + n) return [...go(p), { op: 'type', text: says.slice(from + n).filter(Boolean).join(' ').replace(/^[:،]\s*/, '').replace(/[.،,؛;]+$/, '') }]; }
  return null;
}

/**
 * One part of an order by its meaning.
 * @param {string[]} words normalized, without «يا خلفون»
 * @param {{place: (name: string) => object|null, exact?: boolean}} o exact: no word may be left over (he did not say
 *   Khalfoun's name)
 * @returns {{steps: object[], kind: string, score: number}|null}
 */
export function meaningOf(words, o) {
  const named = byName(words.join(' ').includes('بي دي اف') ? words.join(' ').replace(/بي دي اف/g, 'pdf').split(' ') : words, words.join(' ').includes('بي دي اف') ? words.join(' ').replace(/بي دي اف/g, 'pdf').split(' ') : o.raw || words, o);
  if (named !== undefined) return named && { ...named, score: 9 };
  const w = words.join(' ').replace(/بي دي اف/g, 'pdf').replace(/داتا شو/g, 'داتاشو').replace(/واي فاي/g, 'وايفاي').replace(/سكرين شوت/g, 'سكرينشوت').replace(/لوحه المفاتيح/g, 'كيبورد').split(' ').filter(Boolean);
  if (!w.length || w.length > 24) return null;
  // «خلها مثل ما كانت»: how it was is what taking back means
  for (const cut of [/ (?:و?خلها |و?خله |و?خليها )?(?:مثل|زي) (?:ما كان(?:ت)?|اول|قبل)$/]) { const j = w.join(' ').replace(cut, ''); if (j.split(' ').length >= 2) w.splice(0, w.length, ...j.split(' ')); }
  let t = read(w, (n) => (/^(?:ال)?(?:عرض|صوره|نص|كلام|ملف|صفحه|ساعه|صوت|شاشه)$/.test(n) ? null : o.place(n)));
  if (t.some((x) => x.not)) return null;
  t = settled(t); if (!t) return null;
  // «لا تسكر الوورد»
  if (t.some((x, i) => /^(?:لا|لاتسكر|لاتفتح)$/.test(x.w) && (i === 0 || /^ت/.test(t[i + 1]?.w || '')))) return null;
  for (let i = 0; i < t.length; i += 1) {
    const b = t[i].w.replace(/^و?(?:ال|لل|بال|هال)/, '');
    if (ORD[b]) { t[i].ord = ORD[b]; t[i].c = [...new Set([...t[i].c, 'ORD'])]; }
    if ((LETTER[b] || /^[a-h]$/.test(b)) && /^(?:ال)?(?:عمود|كولوم|خليه)$/.test(t[i - 1]?.w || '')) { t[i].letter = LETTER[b] || b.toUpperCase(); t[i].c = ['LETTER']; }
    if (t[i].w === 'ب' && /^(?:ال)?(?:عمود|كولوم)$/.test(t[i - 1]?.w || '')) t[i].small = false; // «العمود ب»: which one, not the little word
    if (t[i].num === 100) t[i].c.push('PCT100');
    if (/^(?:ب|في)?(?:ال)?(?:ميه|مئه)$/.test(t[i].w) && t[i - 1]?.num !== undefined) { t[i].c = []; t[i].small = true; delete t[i].num; }
  }
  t = putAside(t);
  // «خلي الصفحة أوضح», «خل الصوت أهدى»: the one word that says how much more is what he wants done
  const mk = t.findIndex((x) => !x.aside && x.c.includes('MAKE')); const more = mk < 0 ? -1 : t.findIndex((x, i) => i > mk && !x.aside && MORE[x.w]);
  if (more > 0 && !t.some((x) => !x.aside && x.c.includes('SORT')) && (!/RAISE|LOWER/.test(MORE[t[more].w]) || t.some((x) => x.c.some((c) => c === 'SOUND' || c === 'BRIGHT')))) { t[more].c = [MORE[t[more].w]]; t[more].strong = true; t[mk] = { ...t[mk], aside: true, strong: false, c: [] }; }
  const said = w.join(' ');
  // «في الوورد», «بالوورد»: where it is done, when something else is what he wants
  let where = null;
  const li = t.findIndex((x, i) => isProgram(x.place) && !x.aside && (/^(?:في|داخل|علي)$/.test(t[i - 1]?.w) || /^و?بال/.test(x.w) || (/^(?:ال)?(?:ملف|مستند|برنامج)$/.test(t[i - 1]?.w) && /^(?:في|ب)$/.test(t[i - 2]?.w))));
  const its = t.some((x) => (x.it || (/^(?:PREV|NEXT)$/.test(x.c.find((c) => /PREV|NEXT/.test(c)) || '') && /(?:ه|ها)$/.test(x.w))) && !x.aside);
  if (li >= 0) {
    const rest = t.filter((x, i) => i !== li && !(i === li - 1 && /^(?:في|داخل|علي|(?:ال)?(?:ملف|مستند|برنامج))$/.test(x.w)));
    // «انسخها وحطها في الوورد»
    if (o.prev && COPIED(o.prev) && rest.some((x) => x.strong && x.it && x.c.some((c) => c === 'MAKE' || c === 'PASTE'))) return { steps: [...go(t[li].place), ...key('paste')], kind: 'word', score: 3 };
    if (rest.some((x) => x.c.some((c) => c in THINGS && c !== 'WINDOW') || x.num !== undefined)) { where = t[li].place; t = rest; }
  }
  // «كبرها»: what was just worked on
  let byIt = false; // only «ها» says what
  if (its && o.prev && !t.some((x) => x.place || x.c.some((c) => c in THINGS && c !== 'SCREEN' && c !== 'TEXT'))) { const c = itsThing(o.prev); if (c) byIt = true; if (c) t = [...t, { w: '(ها)', at: 99, c: [c], strong: false }]; }
  let best = null; let second = null; let held = -1;
  for (const [kind, all, may, f] of FRAMES) {
    const got = fit(t, all, may, o.exact, kind); if (!got) continue;
    if (got.held) { held = Math.max(held, got.score); continue; }
    if (t.some((x, i) => x.aside && x.c.some((c) => ITS_OWN.has(c) && !all.some((a) => a.split('|').includes(c)) && !may.split(' ').includes(c)) && !x.place)) continue; // «السماعة ما تتشبك أظن البلوتوث مبند شغله»
    const m = view(t, said, got.used); m.prev = o.prev || null; m.it = its; m.perched = Boolean(o.perched);
    let steps = null; try { steps = f(m); } catch { steps = null; }
    if (!steps?.length) continue;
    if (where && !['word', 'excel', 'powerpoint', 'page', 'pdf'].includes(kind)) continue;
    const r = { steps: where ? [...go(where), ...steps] : steps, kind, score: got.score };
    if (!best || r.score > best.score + 1e-9) { if (best) second = best; best = r; } else if (!second || r.score > second.score) second = r;
  }
  if (!best) return null;
  // «امسحها», «شيله», «اللي بعده» after a step are said to a pupil at the board just the same: a slide is never deleted on
  // «ها» alone, and without his name nothing is closed, put away or wiped on it
  if (byIt && best.steps.some((x) => (x.op === 'office' && /^delete/.test(x.do)) || (o.exact && ((x.op === 'window' && /^(?:close|minimize)$/.test(x.do) && !/صغر/.test(said)) || x.op === 'close' || (x.op === 'key' && /^(?:close_tab|backspace)$/.test(x.key)))))) return null;
  if (held > best.score - 0.01) return null; // «نزل ورقة العمل» may be a file to bring down: it is no scroll just because the other reading is not done here
  if (second && Math.abs(second.score - best.score) < 0.01 && JSON.stringify(second.steps) !== JSON.stringify(best.steps)) return null; // two meanings fit: not guessed
  return best;
}

/** Words that only begin with «و». */
const WAW = /^(?:وضع|وقت|وجه|وزن|وزاره|ولد|واجب|وحده|وحدات|ورق|ورقه|وصف|وصله|ويندوز|ويب|وين|وصل|وسايل|وراء)/;

/** Whether a meaning explains the words: {score, used} or null. */
/** «واضرب», «وقلبها»: an order word of any kind after «و». */
export const startsOrder = (x) => /^و..+/.test(x) && !WAW.test(x) && (Object.hasOwn(DO_SUM, x.slice(1)) || forms(x.slice(1)).some((y) => !y.weak && !y.noun && LEX.get(y.k).some((z) => z.doing)));

/** One of these words is a thing he may give an order about («الصفحة», «هالجدول», «ضو»). */
export const thingIn = (ws) => ws.some((x) => forms(x).some((y) => !y.weak && LEX.get(y.k).some((z) => z.c in THINGS && z.c !== 'MARKS' && z.c !== 'EFFECTS' && z.c !== 'WHITE')));
/** Things people name, for a word that was heard a letter wrong. */
const HEARD = Object.entries(THINGS).filter(([c]) => !['DOC', 'EFFECTS', 'WHITE', 'MARKS', 'NUMBERS', 'WORD_', 'DEVICE', 'SHOT', 'NIGHT', 'DARK'].includes(c)).flatMap(([, v]) => list(v)).filter((x) => x.length >= 3 && !x.includes('_'));
/** «النافلة» → «النافذة», «الستور» → «السطور»: one letter away from a thing, and from one thing only. @returns {string|null} */
export function nearThing(x) {
  const m = /^(و?(?:بال|هال|لل|ال|ل|ب)?)(.{4,})$/.exec(x); if (!m || forms(x).length) return null;
  if (m[2].length < 3 || numOf(m[2]) !== null) return null;
  const near = HEARD.filter((k) => (m[2].length >= 5 || (k[0] !== m[2][0] && k.length === m[2].length && /ال$/.test(m[1]))) && Math.abs(k.length - m[2].length) <= 1 && away(k, m[2])); const c = new Set(near.map((k) => LEX.get(k)?.map((z) => z.c).join()));
  return near.length && c.size === 1 ? `${m[1]}${near[0]}` : null;
}
const ALIKE = ['سص', 'تط', 'دض', 'ذزظ', 'قكج', 'حهخ', 'ثس'];
function away(a, b) {
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (i === 0) return a.length === b.length && ALIKE.some((s) => s.includes(a[0]) && s.includes(b[0])) && a.slice(1) === b.slice(1); // (the first letter is heard, or one like it)
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
  return Math.max(a.length, b.length) - i - j === 1;
}

/** The number these words begin with: {v, n: how many words}, or null. */
export const numberIn = (w) => numberAt(w, 0);
export const _debug = { read, putAside, settled };
/** What may stand beside an order that saves, closes, deletes, counts or sorts and changes nothing of it. */
const BESIDE = /^(?:زر|زرار|لو|اذا|سمحت|ممكن|تقدر|بليز|الحين|الان|تو|فورا|عاد|يعني|والله|بالله|حبيبي|عزيزي|فديتك|معليش|تكفي|هيا|شكرا|مشكور|تسلم|بسرعه|شوي|رجاء|من|فضلك|يالله|يلا|خلاص|بس|زين|طيب|الله|يعطيك|العافيه|حقي|حقنا|مالي|مالنا|تبع\S*|كله|كلها|كامل|هني|هنا|ارقام|الارقام|درجات|الدرجات|اللي|تحت|مجموع|المجموع|كم|حسب|(?:ال|لل)(?:اعلي|ادني|اقل|اكثر|اكبر|اصغر)|تصاعدي|تنازلي)$/;
function fit(t, all, may, exact, kind) {
  const minds = kind === 'excel' || /^(?:CLOSE|DELETE|SAVE|SUM|AVERAGE|SORT|PRINT|MERGE|LOCK)/.test(all[0]);
  const used = new Map(); // requirement → the word that filled it
  const taken = new Set();
  for (const need of all) {
    const cs = need.split('|');
    let hit = -1;
    // a word he ordered with, before one in a reason; and never one word for two things
    for (const pass of [0, 1, 2]) {
      hit = t.findIndex((x, i) => !taken.has(i) && (pass === 0 ? !x.aside && !weakOnly(x, cs) : pass === 1 ? !x.aside : true) && (cs.some((c) => x.c.includes(c)) || (cs.includes('PLACE') && x.place)));
      if (hit >= 0) break;
    }
    if (hit < 0) return null;
    taken.add(hit); used.set(need, hit);
  }
  const ok = new Set([...may.split(' '), ...all.flatMap((x) => x.split('|'))]);
  let score = 0; let odd = 0; let inside = 0; let held = false; const harsh = t[used.get(all[0])].c.some((c) => /CLOSE|DELETE|LOCK/.test(c)); let lo = Infinity; let hi = -1;
  for (const i of taken) { if (!t[i].aside) { lo = Math.min(lo, i); hi = Math.max(hi, i); } }
  if (hi < 0) return null; // all of it only told
  // a doing is needed that he really ordered, unless the meaning is of how things are («الصوت واطي»)
  for (let i = 0; i < t.length; i += 1) {
    const x = t[i];
    if (taken.has(i)) { score += x.aside ? 0.6 : 1; continue; }
    if (x.aside || x.small && !x.strong && !x.place && x.num === undefined && !x.c.length) continue;
    if (x.small && !x.strong) { if (x.c.some((c) => ok.has(c))) score += 0.3; continue; }
    if (x.place) return null; // a second program is a second order
    if (i > 0 && x.strong && /^و/.test(x.w)) return null; // «…وقلبها»: and so is a second order word
    if (x.num !== undefined && !ok.has('NUM') && !x.c.some((c) => ok.has(c))) return null;
    if (x.c.some((c) => ok.has(c))) { score += 0.5; continue; }
    if (x.strong) return null;
    if (x.c.length && x.c.every((c) => c in DOING)) { odd += 0.5; continue; } // told, not ordered
    if (x.c.length) return null;
    // a word that says nothing here: before or after the order it may be anything he says beside it
    odd += 1;
    if (exact || (/^و/.test(x.w) && !WAW.test(x.w))) return null;
    // «خوز عمود الدرجة», «احفظ في الفلاش»: which one, or where to: not dropped, the quick plan sees the sheet
    if (minds && (!BESIDE.test(x.w) || (/درجات|مجموع/.test(x.w) && t[i - 1]?.c.some((c) => c === 'COLUMN' || c === 'ROW')))) held = true;
    if (i > lo && i < hi) { inside += 1; if (inside > 1 || harsh) return null; }
  }
  if (odd > 5) return null;
  return { score: score - odd * 0.05 + all.length * 0.01, used, held };
}
const weakOnly = (x, cs) => cs.some((c) => c in DOING) && !x.strong && !x.place;

function view(t, said, used) {
  const live = t.filter((x) => !x.aside); const any = (c) => t.filter((x) => c.split('|').some((k) => x.c.includes(k)));
  const taken = [...used.entries()];
  const nums = live.filter((x) => x.num !== undefined);
  return {
    said,
    has: (c) => any(c).length > 0,
    /** The doing that was taken is one of these. */
    w: (c) => taken.some(([need, i]) => need.split('|').some((k) => k in DOING) && c.split('|').some((k) => t[i].c.includes(k))),
    word: (c) => { const e = taken.find(([need]) => need === c) || taken.find(([need]) => c.split('|').some((k) => need.split('|').includes(k))); return e ? t[e[1]].w : ''; },
    toks: any,
    at: (c) => t.findIndex((x) => c.split('|').some((k) => x.c.includes(k))),
    get num() { return nums[0]?.num; },
    get ord() { return live.find((x) => x.ord)?.ord; },
    get letter() { return live.find((x) => x.letter)?.letter || null; },
    get place() { return live.find((x) => x.place)?.place || t.find((x) => x.place)?.place || null; },
    /** «شريحة سبعة», not «سبع شرايح». */
    numAfter: (c) => { const i = t.findIndex((x) => x.c.includes(c)); const n = t.findIndex((x) => x.num !== undefined && !x.aside); return i >= 0 && !t[i].dual && n > i && t.slice(i + 1, n).every((x) => x.small || x.c.includes('THIS')); },
    /** How many of a thing: «ثلاث أعمدة», «عمودين», «صفوفه خمسة». */
    near: (c) => { const i = t.findIndex((x) => x.c.includes(c)); if (i < 0) return null; if (t[i].num !== undefined) return t[i].num; if (t[i - 1]?.num !== undefined) return t[i - 1].num; if (t[i + 1]?.num !== undefined && t[i + 2]?.c.every((k) => !['COLUMN', 'ROW'].includes(k)) !== false) return t[i + 1].num; return null; },
  };
}
