// Khalfoun 3.35: Omani analogies for maths ideas, with a guard. An analogy helps only while it keeps
// the maths true, so every one is checked before the class hears it: its numbers must be the lesson's
// numbers (none added, none lost), and it must not say a known wrong rule out loud.

export const ANALOGIES = [
  { id: 'halwa_fractions', topic: 'fractions', text: 'صحن حلوى مقسوم {d} قطع متساوية، وأكلنا {n} منها: أكلنا {n}/{d} من الصحن.', vars: ['n', 'd'] },
  { id: 'bread_equal', topic: 'fractions', text: 'خبز رخال قسمناه {d} قطع، كل قطعة {1}/{d} من الخبزة.', vars: ['d'] },
  { id: 'dates_rows', topic: 'multiplication', text: 'صحن تمر فيه {a} صفوف، وكل صف {b} تمرات: {a} × {b} تمرة.', vars: ['a', 'b'] },
  { id: 'falaj_share', topic: 'division', text: 'ماء الفلج يتوزع على {b} مزارع بالتساوي، والماء كله {a} ساعة: كل مزرعة {a} ÷ {b} ساعة.', vars: ['a', 'b'] },
  { id: 'souq_balance', topic: 'equations', text: 'في سوق نزوى الميزان متساوي: لو شلنا {b} من كفة، لازم نشيل {b} من الكفة الثانية عشان يبقى متساوي.', vars: ['b'] },
  { id: 'temperature', topic: 'integers', text: 'في جبل شمس الحرارة {a} درجة بالليل، ولو نزلت {b} درجات تصير {c}.', vars: ['a', 'b', 'c'] },
  { id: 'baisa_decimals', topic: 'decimals', text: 'الريال ألف بيسة، فـ {a} ريال يعني {b} بيسة.', vars: ['a', 'b'] },
  { id: 'trip_speed', topic: 'rates', text: 'من مسقط لصور {d} كيلومتر، ولو مشينا {v} كيلو في الساعة نوصل في {t} ساعة.', vars: ['d', 'v', 't'] },
  { id: 'khanjar_angle', topic: 'geometry', text: 'انحناءة الخنجر مثل زاوية: كل ما انفتحت أكثر كبرت الزاوية، مو كل ما طال النصل.', vars: [] },
  { id: 'sablah_mean', topic: 'statistics', text: 'لو كل واحد في السبلة جاب تمر، وجمعناه ووزعناه بالتساوي، نصيب الواحد هو الوسط الحسابي.', vars: [] },
];

// wrong rules that an analogy must never say
const WRONG_RULES = [
  /نجمع (ال)?مقامات/, /المقام الأكبر (يعني|هو) الأكبر/, /الضرب (دايم|دائم)ا? يكبّ?ر/, /نضرب (ال)?أسس/, /الزاوية تكبر (لما|إذا|اذا) (ي)?طول/,
  /القسمة على (ال)?صفر (تساوي|=) ?صفر/, /السالب الأكبر رقما? (هو )?الأكبر/,
];

const AR = '٠١٢٣٤٥٦٧٨٩';
const latin = (s) => String(s).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/٫/g, '.');
/** The numbers said in a text (Arabic or Western digits, decimals, minus). */
export function numbersIn(s) { return (latin(s).match(/−?-?\d+(?:\.\d+)?/g) || []).map((x) => Number(x.replace('−', '-'))); }

/**
 * Is an analogy safe to say for these maths numbers?
 * @param {string} text the analogy as it will be said
 * @param {number[]} maths the lesson's numbers it must keep
 * @returns {{ok: boolean, problems: string[]}}
 */
export function guardAnalogy(text, maths = []) {
  const problems = [];
  const said = numbersIn(text);
  const want = maths.map(Number).filter((v) => Number.isFinite(v));
  for (const v of said) if (!want.some((w) => Math.abs(Math.abs(w) - Math.abs(v)) < 1e-9)) problems.push(`فيه رقم مو من المسألة: ${v}`);
  for (const w of want) if (!said.some((v) => Math.abs(Math.abs(w) - Math.abs(v)) < 1e-9)) problems.push(`ضاع رقم من المسألة: ${w}`);
  for (const re of WRONG_RULES) if (re.test(text)) problems.push('التشبيه يقول قاعدة غلط');
  return { ok: problems.length === 0, problems };
}

/** Fill an analogy with the lesson's numbers, and guard it. */
export function makeAnalogy(id, values = {}) {
  const a = ANALOGIES.find((x) => x.id === id);
  if (!a) return { ok: false, problems: ['ما أعرف هالتشبيه'] };
  for (const k of a.vars) if (!Number.isFinite(Number(values[k]))) return { ok: false, problems: [`ناقص ${k}`] };
  const text = a.text.replace(/\{(\w+)\}/g, (m, k) => (k === '1' ? '1' : String(values[k])));
  const nums = [...a.vars.map((k) => Number(values[k])), ...(/\{1\}/.test(a.text) ? [1] : [])];
  const g = guardAnalogy(text, nums);
  return { ...g, text };
}

/** The analogies for a topic. */
export const analogiesFor = (topic) => ANALOGIES.filter((a) => a.topic === topic);
