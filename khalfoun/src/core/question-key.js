// 5.13 «يتعلم من استعمالك»: what a question asks, whatever words it came in. «ليش نقلب الإشارة إذا
// قسمنا على سالب» and «واحد من الشباب يسأل ليش الإشارة تنعكس لما نقسم على عدد سالب» are one question;
// «متى نقلب الإشارة» is another. A question becomes a key: how it asks (why, when, how…), the maths
// it names (each idea has one name), what else it says, and its numbers in order. Two questions are
// the same only when their keys are equal: one word that is not understood keeps them apart, and the
// live mind answers. A wrong «same» would say a wrong answer in front of the pupils; a missed one
// costs only a trip to Claude. Pure.

import { normalize } from './arabic.js';
import { saidList } from './study-same.js';

// ---------------------------------------------------------------- the words around the question

const NAME = /(?:^| )(?:يا )?(?:خلفون|خلفان|خلفو|يخلفون)(?= |$)/g;
/** «الطالب يسأل», «واحد من الشباب يقول», «سالم يسأل», «يسألوني», «قول لهم», «ذكرهم»: whose question it is changes nothing. */
const FRAME = /^(?:\S+ ){0,6}?(?:[يت]س[اي]ل\w*|سا?ل\w{0,3}|[يت]قول\w{0,2}|قال\w{0,2}|سمعت|[يت]?ستفسر\w*|[يت]بغ\S* [يت]عرف\w*|[يت]ب[اي] [يت]عرف\w*|ودهم [يت]عرف\w*|ما فهم\w*|مب فاهم\w*|مو فاهم\w*|محتار\w*|(?:قول|قل|وضح|اشرح|فهم|ذكر|خبر|جاوب|عط|فسر|بين)(?:ي|و)?(?:هم|نا|ني|ه|ها)?(?: (?:لهم|لنا|لي|له|لها|للشباب|للطلاب|للصف|للبنات|حالهم|عليهم|عليه|علي))?(?: (?:مره ثانيه|بسرعه|بكلام بسيط|باختصار|بشكل بسيط|ببساطه))?) (?=(?:\S+ ){0,2}?(?:ليش|ليه|لماذا|متى|متي|كيف|شلون|ايش|وش|ويش|شو|هل|وين|كم|ما |من هو|اي |الفرق))/;

const ASKS = [
  ['whether', /(?:^| )(?:يفرق|تفرق)(?: \S+){0,2} (?:لو|اذا)(?= )/],
  ['diff', /(?:^| )(?:ايش|وش|ويش|شو|ما|ما هو|كيف|فيه|في)? ?(?:ال)?فرق (?:ال\S+ )?بين(?= )|(?:^| )(?:ايش|وش|ويش|شو|كيف) (?:ي|ت|ن|ا)?(?:فرق|ختلف|ميز)\S*(?: بين| عن)?(?= |$)|(?:^| )غير عن(?= )|(?:^| )(?:ن|ا|ت)(?:فرق|ميز) بين(?= )|(?:^| )(?:ي|ت)ختلف\S*(?: عن)?(?= |$)|(?:^| )(?:ال)?فرق(?= |$)/],
  ['use', /(?:^| )(?:وين|فين|في اي مكان|متى|متي|ايش|وش|ويش|شو)(?: ممكن)? (?:[نايت]|ب)?(?:ستخدم|ستعمل|ستفيد|ستفاد|شوف|لقي|لقا|حتاج|صادف|فيد)\S*(?= )(?=.* (?:في )?(?:ال)?(?:حياه|حياتنا|حياتي|واقع|يوميه|دنيا)(?: |$))|(?:^| )(?:ايش|وش|ويش|شو) (?:ال)?(?:فايده|استخدام|استخدامات|تطبيقات|نستفيد|يفيدنا)(?: من)?(?= )|(?:^| )(?:مثال|امثله) (?:\S+ )?(?:من|في) (?:ال)?(?:حياه|حياتنا|واقع)(?= |$)|(?:^| )(?:في|ب) (?:ال)?(?:حياه|حياتنا|واقع|حياتنا اليوميه)(?= |$)/],
  ['mistake', /(?:^| )(?:اكثر |اشهر )?(?:ال)?(?:غلط\S*|خطا|اخطا|اغلاط)(?: \S+){0,2} (?:يسوو?\S*|يوقع\S*|يغلط\S*|الطلاب|شايع\S*|يقع\S*|يطيح\S*)(?: \S+){0,1}?(?= |$)|(?:^| )(?:وين|ايش|كيف) (?:الطلاب )?(?:ي|ت)غلط\S*(?: الطلاب)?(?: فيه)?(?= |$)|(?:^| )(?:ال)?(?:اخطا|اغلاط|غلط|خطا)\S* (?:ال)?شايع\S*(?= |$)/],
  ['why', /(?:^| )(?:ليش|ليه|لماذا|علاش|عشان ايش|لويش)(?= |$)|(?:^| )(?:ايش|وش|ويش|شو|ما) (?:ال)?(?:سبب|سالفه)(?: ان| في ان)?(?= )/],
  ['when', /(?:^| )(?:متى|متي)(?= |$)|(?:^| )(?:في )?اي حاله(?= )|(?:^| )(?:في )?اي وقت(?= )/],
  ['tell', /(?:^| )(?:كيف|شلون|من وين)(?: ممكن)? (?:[ناتي])?(?:عرف|تاكد|كتشف|ميز|تحقق)\S*(?= |$)/],
  ['find', /(?:^| )(?:كيف|شلون)(?: ممكن)? (?:[ناتي])?(?:حسب|طلع|جيب|يب|وجد|لقي|لقا|حصل|ستخرج)\S*(?= |$)|(?:^| )(?:ايش|وش|ويش|شو|ما|ما هو|ما هي)? ?(?!(?:ال)?(?:قانون|صيغه) (?:ال)?(?:عام|علميه|تربيعيه))(?:ال)?(?:قانون|قوانين|صيغه)\S*(?= |$)|(?:^| )طريقه (?:حساب|ايجاد)(?= )|(?:^| )(?:ايش|وش|ويش|شو) (?:ت|ي)قول(?= )/],
  ['how', /(?:^| )(?:كيف|شلون)(?= |$)|(?:^| )(?:ايش|وش|ويش|شو|ما) (?:ال)?(?:طريقه|خطوات)(?: عشان)?(?= )/],
  ['origin', /(?:^| )من وين (?:جا|جت|جات|طلع|طلعت|اجا|اجت)\S*(?= |$)/],
  ['many', /(?:^| )كم(?= |$)/],
  ['example', /(?:^| )(?:مثال|امثله)(?: (?:علي|عن))?(?= |$)|(?:^| )مثل ايش(?= |$)/],
  ['effect', /(?:^| )(?:ايش|وش|ويش|شو|ماذا) (?:راح |ب)?(?:[يتن])?(?:صير|حصل|حدث|تغير|سوي)\S*(?= |$)/],
  ['who', /(?:^| )(?:من|منو|مين) (?:هو|هي|اكتشف|اخترع)(?= )/],
  ['which', /(?:^| )(?:اي|اييهم|ايهم|انهو|انهي)(?= )/],
  ['what', /(?:^| )(?:ايش|وش|ويش|شو|شنو|ماذا|ما(?= (?:هو|هي|معني|المقصود|تعريف))|^ ?ما|يعني ايش|يعني وش|يعني شو)(?: (?:هو|هي|هذا|هذي|يعني|المقصود ب?|المقصود|معني|معنيه|معناه|معناها|تعريف))*(?= |$)|(?:^| )(?:عرف|عرفي|معني|تعريف|المقصود)(?= |$)/],
  ['whether', /(?:^| )(?:هل|ينفع|نقدر|يصير|اقدر|ممكن|لازم|يجوز|يضبط|دايما|صح ان|معقول)(?= |$)|(?:^| )ولا(?= )|(?:^| )(?:اكيد)(?= |$)/],
];
/** «ارسم …», «اشرح لهم …», «وضح …», «مثل …»: he wants to see it, not to hear a sentence. */
const WISH = /^(?:(?:ممكن|ابغاك|ابيك|اريدك|ابا|ابغي|اريد|ودي|نريد|نبغي|نبا|يلا|تعال|قوم) (?:ان )?)?(?:ت)?(?:ارسم|رسم|اشرح|شرح|وضح|مثل|بين|حرك|ور|وري|ورني|ورنا|ورهم|فرج|فهم|علم|سو رسمه|سوي رسمه|سو شرح|سوي? (?:لنا |لهم |لي )?حركه|عيد (?:ال)?شرح|عيد رسم|اعرض|خطط)(?:ي|و)?(?:لي|لنا|لهم|هم|نا|ني)?(?: (?:لي|لنا|لهم|حالهم|للشباب|للطلاب|للصف|عليهم))?(?= )/;
const WISH_MORE = /(?:^| )و?(?:بين|وضح|اشرح|ارسم|مثل|حرك)(?: (?:عليه|عليها|فيه|فيها|لهم|لنا|كيف))?(?= )|(?:^| )(?:قدامهم|قدام الصف|قدام الشباب|علي (?:ال)?(?:شاشه|سبوره)|بالرسم|برسمه|مره ثانيه|خطوه خطوه|خطوه بخطوه|من البدايه|بالتفصيل|بشكل واضح|بسرعه)(?= |$)/g;
/** «ابحث عن قانون المساحة», «افتح …», «اكتب …»: an order for the computer, whatever it names. */
const ORDER = /^(?:لو سمحت )?(?:ابحث|دور(?:لي)?|افتح|افتحي|سكر|اقفل|شغل|اكتب|اكتبي|انسخ|الصق|احفظ|اطبع|كبر|صغر|روح|انزل|اطلع|ارجع|اضغط|ظلل|لون|احذف|امسح|انقل|حمل|نزل|صور|ترجم|حول|ابعث|ارسل|رتب|زيد|نقص|قسم|اختر|اختار|جهز|سجل|ذكرني)(?:لي|لنا|لهم|ي)?(?= )/;
const ASK_WORD = /(?:^| )(?:ليش|ليه|لماذا|متى|متي|كيف|شلون|ايش|وش|ويش|شو|هل|وين|كم)(?= |$)/;

// ---------------------------------------------------------------- the maths, each idea with one name

/** [name, the ways it is said]. Read in order on the sentence after normalize(); longer sayings first. */
const w = (s) => new RegExp(`(?:^|(?<= ))(?:و|ف)?(?:ب|ل|ك|لل|بال|ال|وال|هال|هذا ال|هذي ال)?(?:${s})(?= |$)`, 'g');
const IDEAS = [
  ['pythagoras', '(?:نظريه )?فيثا ?غور\\S*'],
  ['lineform', '(?:ص|صاد) يساوي (?:م|ميم) (?:س|سين) زايد (?:ج|جيم|ب)(?= |$)'],
  ['negtimesneg', 'سالب (?:في|ضرب|ضرب في|مضروب في) سالب'],
  ['undefined', '(?:غير|مب|مو|ما هو) معر[فو]\\S*|ما (?:ينعرف|له قيمه|لها قيمه|له معني|لها معني)'],
  ['nosolution', '(?:ما|بدون|ليس) (?:يكون |يصير |فيه |في |عنده |عندها )?(?:له |لها |لهم )?(?:حل|حلول|جذور)(?: (?:حقيقي\\S*|ابدا|نهاييا))?'],
  ['infinite', '(?:عدد )?(?:لا ?نهاي\\S*|ما (?:لا )?نهايه|حلول كثيره|ما (?:له|لها) نهايه)(?: من ال?حلول)?'],
  ['endless', 'ما (?:تخلص|يخلص|تنتهي|ينتهي)'],
  ['system', '(?:نظام|انظمه) (?:ال)?(?:معادلات|معادلتين)|(?:معادلات|معادلتين) (?:ال)?(?:انيه|انيتين|خطيه انيه)|معادلتين|معادلتان'],
  ['halfdiameter', '(?:نصف|نص) (?:ال)?قطر\\S*|نق'],
  ['quadformula', '(?:قانون عام|القانون العام|صيغه تربيعيه|الصيغه التربيعيه)'],
  ['quadratic', '(?:معادل\\S*|عبار\\S*|دال\\S*) (?:ال)?تربيعي\\S*|من (?:ال)?درجه (?:ال)?ثانيه|تربيعي\\S*'],
  ['squarediff', 'فرق (?:بين )?مربعين'],
  ['squaresum', 'مجموع (?:ال)?مربعين'],
  ['commonfactor', '(?:عامل|عوامل) (?:ال)?مشترك\\S*'],
  ['gcf', 'قاسم (?:ال)?مشترك\\S*(?: (?:ال)?اكبر)?'],
  ['lcm', 'مضاعف (?:ال)?مشترك\\S*(?: (?:ال)?اصغر)?'],
  ['yintercept', 'مقطع(?= |$)(?! (?:ال)?(?:سيني|سينات|مع محور (?:ال)?سينات))|(?:جزء|مقطع) (?:ال)?(?:مقطوع|صادي)(?: من محور (?:ال)?صادات)?|مقطع (?:مع )?(?:محور )?(?:ال)?صادات'],
  ['xintercept', '(?:تقاطع|نقطه تقاطع)(?: \\S+){0,3} (?:محور )?(?:ال)?سينات|مقطع (?:ال)?سيني'],
  ['numberline', 'خط (?:ال)?اعداد'],
  ['scientific', '(?:صيغه|صوره) (?:ال)?علميه'],
  ['surface', '(?:مساحه|مساحات) (?:ال)?سطح\\S*(?: الكلي\\S*)?|سطحيه'],
  ['lateral', '(?:مساحه )?جانبي\\S*'],
  ['standarddev', 'انحراف (?:ال)?معياري'],
  ['mean', '(?:متوسط|وسط) (?:ال)?حسابي|متوسط|معدل'],
  ['median', 'وسيط\\S*'],
  ['mode', 'منوال\\S*'],
  ['range', 'مدي(?: (?:ال)?(?:بيانات|قيم))?'],
  ['iqr', 'مدي (?:ال)?ربيعي\\S*'],
  ['quartile', 'ربيع\\S*'],
  ['boxplot', '(?:مخطط |تمثيل )?(?:ال)?صندوق\\S*(?: (?:و)?(?:ال)?(?:طرفين|شعيرات|شارب\\S*))?'],
  ['histogram', 'مدرج (?:ال)?تكراري'],
  ['outlier', '(?:قيمه |قيم )?(?:ال)?متطرف\\S*|شاذه|قيمه بعيده'],
  ['frequency', 'تكرار\\S*'],
  ['discriminant', 'مميز\\S*'],
  ['vertex', 'راس (?:ال)?(?:منحني|قطع|دال\\S*)|نقطه (?:ال)?راس'],
  ['parabola', 'قطع (?:ال)?مكاف\\S*'],
  ['symmetryaxis', 'محور (?:ال)?تماثل'],
  ['domain', 'مجال\\S*'],
  ['codomain', 'مدي (?:ال)?دال\\S*'],
  ['function', 'دال(?:ه|تين|ات)|دوال|اقتران\\S*'],
  ['relation', 'علاقه رياضيه'],
  ['vline', 'اختبار (?:ال)?خط (?:ال)?(?:راسي|عمودي)'],
  ['inverse', 'معكوس\\S*|نظير\\S*'],
  ['sine', 'جيب(?! (?:ال)?تمام)|جا|ساين|sin'],
  ['cosine', 'جيب (?:ال)?تمام|جتا|كوساين|كوسين|cos'],
  ['tangent', '(?:ال)?ظل|ظا|تان|tan'],
  ['trig', '(?:نسب|نسبه|دوال) (?:ال)?مثلثي\\S*|مثلثي\\S*|حساب (?:ال)?مثلثات'],
  ['similar', '(?:م)?تشابه\\S*|مثلثات متشابهه'],
  ['congruent', '(?:م)?تطابق\\S*'],
  ['scale', '(?:معامل|مقياس|نسبه) (?:ال)?(?:تشابه|تكبير|تصغير|رسم)'],
  ['hypotenuse', 'وتر\\S*'],
  ['opposite', 'مقابل\\S*'],
  ['adjacent', 'مجاور\\S*'],
  ['rightangle', '(?:زاويه )?قايم\\S*'],
  ['circumference', 'محيط\\S*'],
  ['area', 'مساح\\S*'],
  ['volume', 'حجم\\S*|حجوم'],
  ['arc', 'طول (?:ال)?قوس(?= |$)(?! ثاني)|اقواس (?:ال)?دايره|قوس (?:ال)?دايره'],
  ['sector', 'قطاع\\S*(?: (?:ال)?دايري\\S*)?'],
  ['chord', 'وتر (?:ال)?دايره'],
  ['diameter', 'قطر\\S*'],
  ['circle', 'دايره\\S*|دواير'],
  ['pi', 'باي|ط(?= )|ط$|pi|(?:3|٣) (?:فاصله|و) (?:14|١٤)'],
  ['cylinder', 'اسطوان\\S*'], ['cone', 'مخروط\\S*'], ['sphere', 'كر(?:ه|ات)|كروي'], ['pyramid', 'هرم\\S*|اهرام'], ['prism', 'منشور\\S*'],
  ['cuboid', 'متوازي (?:ال)?مستطيلات'], ['cube', 'مكعب\\S*'], ['solid', 'مجسم\\S*'],
  ['parallelogram', 'متوازي (?:ال)?اضلاع'], ['trapezium', 'شبه (?:ال)?منحرف'], ['rhombus', 'معين\\S*'], ['rectangle', 'مستطيل\\S*'], ['polygon', 'مضلع\\S*'],
  ['equalsides', 'متساوي (?:ال)?(?:اضلاع|ساقين)'],
  ['triangle', 'مثلث\\S*'],
  ['angle', 'زاوي\\S*|زوايا\\S*'],
  ['side', '(?:ضلع|اضلاع)\\S*'],
  ['degree', 'درجات|درجه'], ['radian', 'راديان'],
  ['perpendicular', '(?:م)?تعامد\\S*|عمودي علي\\S*'],
  ['vertical', 'راسي\\S*|عمودي\\S*|(?:خط )?واقف'],
  ['horizontal', 'افقي\\S*|(?:خط )?نايم'],
  ['parallel', '(?:م|ي|ت)?توازي\\S*'],
  ['slope', 'مي[ل](?:ه|ها|هم|هما|ين)?|انحدار'],
  ['steep', '(?:اشد |اكثر )?انحدارا|حاد|مايل'],
  ['line', '(?:خط )?(?:ال)?مستقيم\\S*|خط(?:ين|وط)?'],
  ['midpoint', '(?:نقطه (?:ال)?منتصف|منتصف\\S*)'], ['distance', 'مساف\\S*'], ['point', 'نقط(?:ه|ها|تين)|نقاط'],
  ['plane', 'مستوي (?:ال)?احداثي|احداثي\\S*'], ['xaxis', 'محور (?:ال)?سينات'], ['yaxis', 'محور (?:ال)?صادات'], ['axis', 'محور\\S*|محاور'],
  ['ys', 'صادات\\S*|صاد(?:ي)?'], ['xs', 'سينات\\S*|سين(?:ي)?'],
  ['inequality', 'متباين\\S*'],
  ['equation', 'معادل(?:ه|ات|تنا)'],
  ['expression', '(?:مقدار|مقادير|عباره|عبارات|تعبير) (?:ال)?(?:جبري\\S*|رياضي\\S*)'],
  ['openclosed', '(?:دايره |نقطه )?(?:ال)?(?:مفتوح\\S*|مغلق\\S*|مسكر\\S*|مفرغ\\S*|مظلل\\S*)'],
  ['nthterm', '(?:حد|حدود) (?:ال)?(?:نوني|عام|نون)|قاعده (?:ال)?(?:متتابع|متتالي|متسلسل)\\S*'], ['algebra', 'جبر'],
  ['variable', 'متغير(?:ات|ين)?|مجهول\\S*|مجاهيل'], ['constant', 'ثابت(?:ه)?|ثوابت'], ['coefficient', 'معامل(?:ات)?'], ['term', '(?:حد|حدود|حدين)(?: متشابهه)?'],
  ['bracket', 'قوس(?:ين)?|اقواس'],
  ['substitution', '(?:ن|ا|ت)?عوض\\S*|تعويض'], ['elimination', '(?:ن|ا|ت)?حذف\\S*'],
  ['factorise', '(?:ن|ا|ت|ي)?(?:ت)?حلل\\S*|تحليل\\S*|(?:ن|ا)فكك\\S*'], ['expand', '(?:ن|ا)فك\\S*|فك'], ['simplify', '(?:ن|ا|ت)?بسط\\S*|تبسيط|(?:ن|ا)?ختصر\\S*|اختصار'],
  ['powzero', '(?:اس|قوه|مرفوع\\S* (?:ل|الي|لل)?(?: ?(?:ال)?(?:اس|قوه))?) (?:ال)?(?:صفر|0)'],
  ['negativepower', '(?:اس|اسس|قوه) (?:ال)?سالب\\S*'], ['fractionpower', '(?:اس|اسس|قوه) (?:ال)?كسري\\S*'],
  ['power', 'اس(?:س|ين)?|قوه|قوي|مرفوع\\S*'], ['base', 'اساس\\S*'],
  ['cuberoot', 'جذر (?:ال)?تكعيبي'], ['root', '(?:جذر|جذور|جذرين)(?: (?:ال)?تربيعي\\S*)?'], ['surd', 'اصم|صماء|جذور صم\\S*'],
  ['irrational', '(?:غير|مب|مو) نسبي\\S*|غير قياسي\\S*'], ['rational', 'نسبي(?:ه)?|انطاق\\S*'], ['prime', '(?:عدد|اعداد|رقم|ارقام|عوامل) (?:ال)?اولي\\S*|اوليه'], ['integer', 'صحيح(?:ه)?(?= |$)'],
  ['wholesquare', '(?:الكل|كله|كلها) تربيع|تربيع (?:ال)?قوس\\S*'], ['squared', 'تربيع\\S*|مربع\\S*'], ['cubed', 'تكعيب\\S*'],
  ['percent', '(?:نسبه|نسب) (?:ال)?ميويه|بالميه'], ['proportion', '(?:م)?تناسب\\S*'], ['ratio', 'نسبه|نسب'],
  ['fraction', 'كس(?:ر|ور|رين)'], ['numerator', 'بسط(?:ه)?'], ['denominator', 'مقام\\S*'], ['decimal', 'عشري\\S*'],
  ['probability', 'احتمال\\S*'], ['complement', 'متمم\\S*'], ['event', 'حدث(?:ين)?|احداث'], ['independent', 'مستقل\\S*'], ['theoretical', 'نظري|نضري'], ['experimental', 'تجريبي'], ['samplespace', 'فضا (?:ال)?عينه'],
  ['coin', '(?:قطعه )?(?:عمله|نقديه|نقود)|صوره|كتابه'], ['dice', 'نرد|حجر (?:ال)?نرد|زهر'],
  ['sequence', '(?:متتابع|متتالي|متسلسل)\\S*'], ['set', 'مجموع(?:ه|ات)'], ['union', 'اتحاد'], ['intersection', 'تقاطع\\S*'], ['matrix', 'مصفوف\\S*'], ['vector', 'متجه\\S*'],
  ['reflection', 'انعكاس\\S*'], ['rotation', 'دوران\\S*'], ['translation', 'انسحاب\\S*|ازاحه'], ['enlargement', 'تكبير|تصغير'], ['symmetry', 'تماثل\\S*'],
  ['equalsign', '(?:علامه |اشاره )?(?:ال)?(?:يساوي|مساواه)|(?:ن|ا|ت)ساوي\\S*'], ['sign', '(?:اشار|علام)\\S*'], ['symbol', 'رمز\\S*|رموز'],
  ['solution', 'حل(?:ول|ها|ين|ي|نا|هم)?|حليت|(?:ن|ا|ي)حل\\S*'], ['unit', 'وحد(?:ه|ات)(?: (?:ال)?(?:قياس|مساحه))?'],
  ['data', 'بيانات|قيم'], ['graph', 'رسم (?:ال)?بياني|تمثيل (?:ال)?بياني|بياني\\S*|منحني\\S*'], ['maths', 'رياضيات'], ['zero', 'صفر\\S*|سفر|0'],
  ['negative', 'سالب\\S*|سوالب'], ['positive', 'موجب\\S*'],
  ['times', '(?:ن|ا|ت|ي|ان)?ضرب(?:نا|ه|ها|ت|هم|نها)?|مضروب\\S*'], ['over', '(?:ن|ا|ت|ي|ان)?قسم(?:نا|ه|ها|ت|هم|نها)?|تقسيم|مقسوم\\S*'],
  ['plus', '(?:ن|ا|ت|ي)?جمع(?:نا|ه|ها|ت|هم)?|زايد'], ['minus', '(?:ن|ا|ت|ي)?طرح(?:نا|ه|ها|ت|هم)?|ناقص'],
  ['bothsides', 'طرفين|(?:ال)?طرف \\S+ وال?طرف \\S+|جهتين'], ['otherside', '(?:طرف|جهه) (?:ال)?(?:ثاني|ثانيه)'], ['oneside', 'طرف|جهه'], ['move', '(?:ن|ا|ت|ي)?(?:نقل(?!ب)|ودي)\\S*'],
  ['height', 'ارتفاع\\S*'], ['length', 'طول(?:ه|ها)?|اطوال\\S*'], ['longest', '(?:دايما? )?(?:اطول|اكبر)(?: (?:من|واحد))?'], ['order', 'ترتيب\\S*'], ['number', 'عدد|اعداد|رقم|ارقام\\S*'],
].map(([name, s]) => [name, w(s)]);
const MATHS = new Set(IDEAS.map(([n]) => n));
/** Ideas that say too little alone: a question needs one more («ليش الحل كذا»). */
const WEAK = new Set(['solution', 'number', 'sign', 'zero', 'negative', 'positive', 'times', 'over', 'plus', 'minus', 'oneside', 'bothsides', 'order', 'length', 'point', 'line', 'symbol', 'data', 'longest', 'move', 'steep', 'term', 'coin', 'xs', 'ys', 'equation', 'graph', 'openclosed', 'unit']);

/** …but these together are a question of their own on any day («ليش ما نقسم على صفر»). */
const SURE = [['over', 'by:zero'], ['negtimesneg'], ['bothsides', 'نفس'], ['solution', 'صح'], ['flipsign', 'negative'], ['flipsign', 'otherside'], ['flipsign', 'by:negative'], ['flipsign', 'move'], ['flipsign', 'bothsides'], ['order', 'عملي'], ['ys', 'فوق'], ['?tell', 'line', 'point']];

/** Words that change nothing in what is asked. A word that may change it stays, and keeps two questions apart. */
const EMPTY = new Set(normalize(`يا طيب زين اوكي تمام يعني الحين تو توا شوي بس لو سمحت ترى ترا هو هي هم اصلا بالضبط بالظبط بعد كمان برضو هذا هذي هذه ذا ذي هذاك ذاك هذيك الشي شي حاجه لما يوم اذا لين عشان لاجل حال مال مالت حق ان انه انها اني انا نحن احنا
  نقول يقول تقول قلنا نسوي اسوي يسوي تسوي سوينا نعمل يكون تكون يصير تصير صار كان كانت لازم دايم دايما ممكن نقدر اقدر يقدر نحتاج في من على الى عن مع عند عندي عندنا لنا لي لهم له لها فيه فيها اللي الي كذا هني هنا هناك واحد وحده بعض الاول هم هما وهو وهي و او ثم
  اكتبها اكتبه نكتبها نكتبه تمثل يمثل كانوا كانت نستخدم استخدم نستعمل استعمل نستخدمها نستخدمه نحط احط نكتب اكتب نشوف اشوف نجيب اجيب نطلع اطلع يطلع تطلع طلع طلعت نحسب احسب نوجد يا شباب الشباب الطلاب طالب الطالب بنات بسيط بسيطه بكلام كلام نفسه وايد واجد جدا مره اي معنى معني تعريف حتى بحيث ناخذ اخذ يطلعوا نلقى القى معلوم معلومه معطي معطى عرفت عرفنا اعرف نعرف يعرف مساله المساله يبغى تبغى يبغي تبغي قيمه يعطينا يعطي تعطي عطوني اعطوني عطانا عطاني ولا سوال السوال سالني`).split(' ').filter(Boolean));
/** Kept as they are: they turn a question round. */
const NOT = new Set(['ما', 'لا', 'مب', 'مو', 'مش', 'غير', 'بدون', 'ليس', 'مافي', 'مايصير']);
const SAME_WORD = new Map(Object.entries({ نفسها: 'نفس', نفسهم: 'نفس', اكبر: 'اكبر', جيم: 'ج', زاد: 'زاد', زادت: 'زاد', يزيد: 'زاد', تزيد: 'زاد', نزيد: 'زاد', زدنا: 'زاد', زياده: 'زاد', يقل: 'قل', تقل: 'قل', ينقص: 'قل', ضاعفنا: 'ضعف', الضعف: 'ضعف', ضعفين: 'ضعف', نضاعف: 'ضعف', يتضاعف: 'ضعف', فوق: 'فوق', تحت: 'تحت', قبل: 'قبل', اول: 'اول', اخر: 'اخر', الاخير: 'اخر', كل: 'كل' }));

/** One word, lightly stemmed, so «نقلب», «تنقلب», «اقلب» are one word. */
function stem(x) {
  let s = x;
  if (/^\d/.test(s) || s.length <= 2) return s;
  if (s.length > 4 && /^(?:وال|فال|بال|كال|هال)/.test(s)) s = s.slice(3); else if (s.length > 3 && s.startsWith('ال')) s = s.slice(2); else if (s.length > 4 && s.startsWith('لل')) s = s.slice(2); else if (s.length > 4 && /^[وفبل]/.test(s)) s = s.slice(1);
  if (s.length > 4 && /^(?:تن|ين|نن|ان)/.test(s)) s = s.slice(2); else if (s.length > 3 && /^[نتيا]/.test(s)) s = s.slice(1);
  if (s.length > 4 && /(?:ات|ين|ون|ها|هم|نا|تها)$/.test(s)) s = s.replace(/(?:تها|ات|ين|ون|ها|هم|نا)$/, ''); else if (s.length > 3 && /[هيوت]$/.test(s)) s = s.slice(0, -1);
  return s;
}

/**
 * What a sentence asks.
 * @param {string} text his words as they were heard
 * @returns {{key: string, ask: string, ideas: string[], rest: string[], nums: string[], strong: boolean}|null}
 *   strong: it names its subject itself, so it is the same question on any day. null: not a question he asks
 */
export function meaningOf(text, { wish = false } = {}) {
  const raw = normalize(String(text || '')).replace(NAME, ' ').replace(/\s+/g, ' ').trim();
  if (!raw || raw.length > 220) return null;
  let t = ` ${raw} `.replace(/ (?:متى) /g, ' متي ').replace(/^ (?:طيب|زين|اوكي|تمام|يلا|عيل|شباب|يا شباب|يالله|لحظه|اسمع|شوف) /, ' ').trim();
  if (!wish && ORDER.test(t)) return null;
  const wanted = wish ? WISH.exec(t) : null;
  if (wanted) t = t.slice(wanted[0].length).replace(WISH_MORE, ' ').replace(/\s+/g, ' ').trim();
  else if (wish) return null;
  const cut = wanted ? null : FRAME.exec(t);
  if (cut) t = t.slice(cut[0].length);
  t = t.replace(/(?:^| )(?:ما|ليس) (?:له|لها|لهم|عنده) ميل(?= |$)/g, ' ميله غير معرف').trim();
  t = t.replace(/^و(?=(?:ليش|متي|كيف|ايش|وش|شو|كم|هل) )/, '');
  // how he asks
  const asks = [];
  // «قائم ولا مب قائم», «صح ولا لا»: the other half says nothing new
  let left = ` ${t} `.replace(/ ولا (?:لا|(?:مب|مو|ما|مش|لا) \S+)(?= )/g, ' ');
  if (left.trim() !== t && !ASK_WORD.test(left)) left = ` هل${left}`;
  // «ينفع … في أي مثلث»: he asks whether; «أي» only says «every»
  const may = /^ ?(?:هل|ينفع|يصير|نقدر|يجوز|ممكن|يضبط|لازم)(?= )/.test(left);
  for (const [name, re] of ASKS) {
    if (may && name === 'which') continue;
    if (asks.length && ['which', 'what', 'whether', 'use', 'mistake', 'example'].includes(name)) continue;
    if (asks.includes('diff') && ['tell', 'find', 'how', 'when'].includes(name) && !/ متي /.test(left)) continue;
    if (!re.test(left)) continue;
    asks.push(name);
    left = left.replace(new RegExp(re.source, 'g'), ' ').replace(/\s+/g, ' ');
    left = ` ${left.trim()} `;
  }
  if (wanted) asks.unshift(`show:${/رسم|خطط/.test(wanted[0]) ? 'draw' : /مثل|حرك/.test(wanted[0]) ? 'act' : 'explain'}`);
  if (!asks.length) return null;
  // «كيف نطلع» after «كيف نعرف»…: one way of asking is enough when it is only how
  if (asks.includes('tell') || asks.includes('find')) for (const x of ['how']) { const i = asks.indexOf(x); if (i >= 0) asks.splice(i, 1); }
  left = ` ${left.trim()} `.replace(/ و?(?:متي|ايش|وش|ويش|شو|كيف|شلون|ليش)(?= )/g, ' '); // (asked twice: «متى … ومتى …»)
  // the ideas, each once, with «على» before what it stands under
  const ideas = [];
  const divides = /(?:^| )(?:ن|ا|ت|ي|ال)?قسم\S*(?= |$)/.test(left);
  for (const [name, re] of IDEAS) {
    re.lastIndex = 0;
    left = left.replace(re, (m, at) => {
      const before = left.slice(0, at);
      const by = divides && name !== 'over' && / (?:علي|ع) ?$/.test(before) ? 'by:' : '';
      if (!ideas.includes(by + name)) ideas.push(by + name);
      return ' ';
    });
    left = ` ${left.replace(/\s+/g, ' ').trim()} `;
  }
  // numbers and what is left of the words
  const list = saidList(left);
  const nums = list.filter((x) => /^\d/.test(x) || /^[xyz+×/=^√<>≤≥%|±-]$/.test(x)).filter((x) => x !== '|');
  const rest = [];
  for (const word of left.trim().split(' ')) {
    if (!word || /^\d/.test(word)) continue;
    const bare = word.length > 3 && /^و(?!احد|قت|سط|زن)/.test(word) ? word.slice(1) : word;
    if (NOT.has(bare)) { rest.push('!'); continue; }
    if (EMPTY.has(bare) || EMPTY.has(word) || EMPTY.has(bare.replace(/^ال/, ''))) continue;
    if (/^(?:س|ص|ع|م|ج|ب|ا)$/.test(bare)) { rest.push(bare); continue; }
    if (nums.length && saidList(bare).every((x) => nums.includes(x)) && saidList(bare).length) continue;
    const s = SAME_WORD.get(bare) || SAME_WORD.get(bare.replace(/^ال/, '')) || stem(bare);
    if (!rest.includes(s)) rest.push(s);
  }
  if (asks.some((x) => x !== 'whether')) { const i = rest.indexOf('نفع'); if (i >= 0) rest.splice(i, 1); } // «ليش ما ينفع نقسم» = «ليش ما نقسم»
  tidy(ideas, rest);
  const own = ideas.filter((x) => MATHS.has(x.replace(/^by:/, '')));
  // «ايش معنى معادلة», «عرف المتباينة»: what a word means is asked on any day; «ايش معنى الإشارة هذي» is about the board
  const defines = asks[0] === 'what' && !rest.length && !nums.length && ideas.length === 1 && own.length === 1 && / (?:معني|معناه|معناها|تعريف|عرف|عرفي|المقصود|يعني (?:ايش|وش|شو)|(?:ايش|وش|شو) يعني) /.test(` ${t} `) && !/ (?:هذا|هذي|هذه|ذا|ذي|هذاك|هذيك|هال\S+) /.test(` ${t} `);
  const strong = defines || SURE.some((k) => k.every((x) => ideas.includes(x) || rest.includes(x) || x === `?${asks[0]}`)) || own.some((x) => !WEAK.has(x.replace(/^by:/, ''))) || own.length + rest.filter((x) => x !== '!').length >= 3 && own.length >= 1;
  const key = `${[...asks].sort().join('+')}|${[...ideas].sort().join(',')}|${[...rest].sort().join(',')}|${nums.join(' ')}`;
  return { key, ask: asks[0], ideas, rest, nums, strong, text: t };
}

/** What one idea already says another need not («ميل المستقيم» is «الميل»), and words that belong together. */
function tidy(ideas, rest) {
  const has = (x) => ideas.includes(x);
  const drop = (x) => { const i = ideas.indexOf(x); if (i >= 0) ideas.splice(i, 1); };
  const dropRest = (re) => { for (let i = rest.length - 1; i >= 0; i -= 1) if (re.test(rest[i])) rest.splice(i, 1); };
  for (const side of ['negative', 'positive', 'zero']) if (has('by:number') && has(side) && !has(`by:${side}`)) { drop('by:number'); drop(side); ideas.push(`by:${side}`); } // «على عدد سالب» = «على سالب»
  if (has('equation') && has('line')) { drop('equation'); drop('line'); if (!has('lineform')) ideas.push('lineform'); }
  if (has('zero') || has('by:zero')) drop('equalsign');
  if (has('slope') || has('vertical') || has('horizontal') || has('parallel') || has('perpendicular') || has('yintercept') || has('xintercept')) drop('line');
  if (has('hypotenuse') && has('circle')) { drop('hypotenuse'); if (!has('chord')) ideas.push('chord'); }
  if (has('chord')) drop('circle');
  if (has('hypotenuse') || has('pythagoras')) { if (has('triangle') && !rest.length && ideas.length > 2) drop('triangle'); }
  if (has('halfdiameter') || has('diameter') || has('arc') || has('sector') || (has('pi') && (has('area') || has('circumference')))) { if (ideas.length > 1) drop('circle'); }
  // turning the sign round, however he says it
  if (has('sign')) {
    const n = rest.length;
    dropRest(/^(?:قلب|عكس|غير|تغير|غيرت|بدل|تبدل|نقلب|نعكس|تقلب|تعكس|انقلب)$/);
    if (rest.length < n || has('reflection')) { drop('sign'); drop('reflection'); ideas.push('flipsign'); drop('number'); }
  }
  if (has('undefined') || has('nosolution') || has('infinite')) drop('solution');
  if (has('quadratic') || has('quadformula') || has('system') || has('inequality') || has('discriminant')) drop('equation');
  if (has('quadratic') || has('discriminant')) drop('function');
  if (has('probability')) { if (ideas.length > 1) drop('event'); }
  if (has('surface') || has('lateral')) drop('area');
  if (has('power') || has('negativepower') || has('powzero')) { if (ideas.length > 1) drop('number'); }
  if (has('zero') || has('negative') || has('by:zero') || has('by:negative') || has('prime') || has('integer') || has('pi')) drop('number');
}

/** «أي رمز نستخدم في المتباينة…» is a question of any day; «أي معادلة أسهل» hangs on what is on the board. */
export const firmWhich = (m) => Boolean(m && m.ask === 'which' && m.ideas.length >= 2 && m.ideas.some((x) => MATHS.has(x) && !WEAK.has(x)));

/** Whether a sentence is a question to be answered in words (not an order, not «كم الساعة»). */
export function isKnowledgeAsk(text) {
  const m = meaningOf(text);
  return Boolean(m && m.strong && m.ask !== 'which' || m && firmWhich(m));
}
/** What he wants shown («ارسم ميزان ووضح كيف المعادلة تتوازن»), in the same shape as a question, or null. */
export function wishOf(text) {
  const m = meaningOf(text, { wish: true });
  return m && m.ideas.length && m.strong ? m : null;
}
export const hasAskWord = (text) => ASK_WORD.test(normalize(String(text || '')));

/** How near two questions are (0..1): for showing the mind an older one that may be the same. Never decides alone. */
export function nearness(a, b) {
  if (!a || !b) return 0;
  const x = new Set([...a.ideas, ...a.rest, `?${a.ask}`]); const y = new Set([...b.ideas, ...b.rest, `?${b.ask}`]);
  let both = 0; for (const i of x) if (y.has(i)) both += 1;
  return (2 * both) / (x.size + y.size);
}
