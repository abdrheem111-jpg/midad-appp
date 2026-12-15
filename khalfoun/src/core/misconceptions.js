// Khalfoun 3.35: the common mistakes of school maths, in Arabic, written for Khalfoun (our own list,
// built on the well-known misconceptions teachers meet every year). Each says the wrong rule a student
// is following, a quick example of it, and the question that makes the student see it.

export const MISCONCEPTIONS = [
  { id: 'move_sign', topic: 'equations', ar: 'ينقل الحد للجهة الثانية وما يغيّر إشارته', wrong: '2x + 3 = 11 → 2x = 11 + 3', check: 'لو عوضنا الجواب في المعادلة الأصلية، تطلع صح؟' },
  { id: 'divide_one', topic: 'equations', ar: 'يقسم حد واحد بس بدل الجهة كاملة', wrong: '2x + 4 = 10 → x + 4 = 5', check: 'هل قسمنا كل الجهة اليسار على ٢، ولا جزء منها؟' },
  { id: 'add_tops_bottoms', topic: 'fractions', ar: 'يجمع البسطين ويجمع المقامين', wrong: '1/2 + 1/3 = 2/5', check: 'نص وثلث، أكبر من نص ولا أصغر؟ و٢/٥ أصغر من نص!' },
  { id: 'bigger_denominator', topic: 'fractions', ar: 'يحسب الكسر اللي مقامه أكبر هو الأكبر', wrong: '1/8 > 1/4', check: 'لو قسمنا خبزة على ٨ ولا على ٤، وين القطعة أكبر؟' },
  { id: 'minus_bracket', topic: 'algebra', ar: 'السالب قبل القوس ما يوزعه على كل اللي داخل', wrong: '10 − (4 − 1) = 10 − 4 − 1', check: 'احسب القوس أول: ٤ − ١ = ٣، و١٠ − ٣ = ؟' },
  { id: 'power_multiply', topic: 'powers', ar: 'يضرب الأسس بدل ما يجمعها عند ضرب نفس الأساس', wrong: '2³ × 2² = 2⁶', check: 'اكتبها ضرب: (٢×٢×٢)×(٢×٢)، كم ٢ عندنا؟' },
  { id: 'order_ops', topic: 'arithmetic', ar: 'يحسب من اليسار لليمين ويتجاهل أولوية الضرب', wrong: '3 + 4 × 2 = 14', check: 'وش نسوي أول: الجمع ولا الضرب؟' },
  { id: 'square_sum', topic: 'algebra', ar: 'يحسب مربع المجموع مجموع المربعات', wrong: '(a + b)² = a² + b²', check: 'جرّب أ=١ و ب=١: (١+١)² كم؟ و١²+١² كم؟' },
  { id: 'percent_back', topic: 'percent', ar: 'يحسب الزيادة بنسبة والنقص بنفس النسبة يرجّع السعر نفسه', wrong: '100 +10% −10% = 100', check: 'الـ١٠٪ الثانية من أي عدد انحسبت؟' },
  { id: 'multiply_bigger', topic: 'arithmetic', ar: 'يحسب الضرب دايماً يكبّر العدد', wrong: '8 × 0.5 أكبر من 8', check: 'نص الثمانية كم؟' },
  { id: 'decimal_longer', topic: 'decimals', ar: 'يحسب العدد العشري الأطول هو الأكبر', wrong: '0.25 > 0.5', check: 'اكتبهم ريالات وبيسات: ٢٥٠ بيسة ولا ٥٠٠؟' },
  { id: 'area_perimeter', topic: 'geometry', ar: 'يخلط بين المساحة والمحيط', wrong: 'مساحة مستطيل ٣×٤ = ١٤', check: 'المساحة تعد المربعات جوا، والمحيط يمشي على الحافة.' },
  { id: 'angle_length', topic: 'geometry', ar: 'يحسب الزاوية تكبر لما نطوّل ضلعيها', wrong: 'زاوية بضلعين طوال أكبر من نفس الزاوية بضلعين قصار', check: 'الزاوية قد إيش انفتحت، مو طول الخطين.' },
  { id: 'negative_compare', topic: 'integers', ar: 'يحسب −٧ أكبر من −٢ لأن ٧ أكبر', wrong: '−7 > −2', check: 'على خط الأعداد، مين أبعد يسار؟' },
  { id: 'zero_divide', topic: 'arithmetic', ar: 'يحسب القسمة على صفر تساوي صفر', wrong: '5 ÷ 0 = 0', check: 'كم مرة نوزع ٠ عشان نوصل ٥؟' },
  { id: 'x_squared_double', topic: 'algebra', ar: 'يحسب س² يعني ٢س', wrong: 'x² = 2x', check: 'لو س = ٥: ٥² كم؟ و٢×٥ كم؟' },
  { id: 'probability_sum', topic: 'probability', ar: 'يحسب الاحتمال ممكن يزيد عن ١', wrong: 'P = 7/5', check: 'ممكن يصير شي أكثر من «أكيد»؟' },
  { id: 'mean_middle', topic: 'statistics', ar: 'يخلط بين الوسط الحسابي والوسيط', wrong: 'وسط ١، ٢، ٩ = ٢', check: 'الوسط نجمع ونقسم، والوسيط نرتب وناخذ اللي في النص.' },
  { id: 'unit_mix', topic: 'measurement', ar: 'يجمع أطوال بوحدات مختلفة بدون تحويل', wrong: '2 م + 30 سم = 32', check: 'الـ٣٠ سم كم متر؟' },
  { id: 'slope_flip', topic: 'graphs', ar: 'يقسم الفرق في س على الفرق في ص لما يحسب الميل', wrong: 'الميل = Δx / Δy', check: 'الميل: كم نطلع لكل خطوة يمين؟' },
];

const BY_ID = new Map(MISCONCEPTIONS.map((m) => [m.id, m]));
export const misconceptionById = (id) => BY_ID.get(id) || null;

const TOPIC_WORDS = [
  ['equations', /معادل|حل.*س|المجهول|equation/i], ['fractions', /كسر|كسور|بسط|مقام|fraction/i], ['algebra', /جبر|قوس|أقواس|اقواس|تحليل|فك|algebra/i],
  ['powers', /أس|اس |أسس|قوى|power|exponent/i], ['arithmetic', /ضرب|قسمة|جمع|طرح|أولوي|ترتيب العمليات/i], ['percent', /نسب[ةه] مئوي|٪|%|خصم|زياد[ةه]/i],
  ['decimals', /عشري|فاصل[ةه]|decimal/i], ['geometry', /مساح|محيط|زاوي|مثلث|مستطيل|دائر/i], ['integers', /سالب|صحيح[ةه]|integers?/i],
  ['probability', /احتمال|نرد|عمل[ةه]/i], ['statistics', /وسط|وسيط|منوال|إحصاء|احصاء/i], ['measurement', /متر|سم|كيلو|وحد[ةه] قياس/i], ['graphs', /ميل|خط مستقيم|بياني|slope/i],
];

/** The likely mistakes for a lesson or a question, by its words. */
export function likelyMistakes(text, max = 3) {
  const s = String(text || '');
  const topics = TOPIC_WORDS.filter(([, re]) => re.test(s)).map(([t]) => t);
  return MISCONCEPTIONS.filter((m) => topics.includes(m.topic)).slice(0, max);
}
