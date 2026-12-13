// Khalfoun 3.27: «مئات الحركات» — a catalogue of ready animated explanations.
// Each entry is a TEMPLATE: a few parameters (numbers, words) → a stage script (core/stage-script.js)
// whose beats use the 3.27 verbs (core/motion-verbs.js). 30 templates × their parameters × 28
// verbs is how the stage reaches hundreds of different animations without anyone drawing pixels.
// Claude picks a template («stage» tool: template + params, or op search); the teacher asks by voice
// («اشرح المقارنة بالتمساح»، «وريني الأنميشنات»). Facts are the school-book ones; no Quran text.
//
// Pure: no DOM. Every entry is checked by tests/anim-catalog-327.test.js through the real builder.

import { normalize } from './arabic.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
/** A number in Arabic-Indic digits (for the spoken captions). */
const ar = (n) => String(n).replace(/[0-9]/g, (d) => AR[d]).replace('-', '−');
const clampInt = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
const word = (v, d, max = 20) => (typeof v === 'string' && v.trim() && v.trim().length <= max && !/[<>{}]/.test(v) ? v.trim() : d);
const pickOf = (v, list, d) => (list.includes(v) ? v : d);

// ------------------------------------------------------------------ maths

const crocodile = {
  id: 'crocodile_compare', subject: 'math', title: 'التمساح الجوعان: أكبر من وأصغر من', tags: ['مقارنه', 'اكبر من', 'اصغر من', 'التمساح', 'علامه', 'الاعداد'],
  params: { a: { type: 'int', min: 0, max: 999, default: 7 }, b: { type: 'int', min: 0, max: 999, default: 4 } },
  build({ a, b }) {
    if (a === b) b = a + 1 <= 999 ? a + 1 : a - 1;
    const big = a > b ? 'na' : 'nb';
    return { title: 'التمساح الجوعان 🐊', subject: 'math', beats: [
      { say: `عندنا رقمين: ${ar(a)} و ${ar(b)}. والتمساح جوعان، دايمًا ياكل الأكبر!`, add: [{ type: 'math', id: 'na', text: String(a), at: 'right' }, { type: 'math', id: 'nb', text: String(b), at: 'left' }], do: [{ verb: 'drop', id: 'na' }, { verb: 'drop', id: 'nb' }] },
      { say: 'أي رقم أكبر؟', ask: 'التمساح بيروح لأي رقم؟ 🐊', add: [{ type: 'icon', id: 'croc', icon: '🐊', text: 'التمساح', at: 'center' }], do: [{ verb: 'enter', id: 'croc', dir: 'down' }, { verb: 'wiggle', id: 'croc' }] },
      { say: `هام! فتح فمه على ${ar(Math.max(a, b))} لأنه الأكبر.`, gesture: 'amazed', emotion: 'excited', do: [{ verb: 'hit', id: 'croc', to: big }, { verb: 'shake', id: big, together: true }] },
      { say: `فنكتب: ${ar(a)} ${a > b ? 'أكبر من' : 'أصغر من'} ${ar(b)}. فم التمساح المفتوح دايمًا صوب الأكبر.`, add: [{ type: 'math', id: 'res', text: `${a} ${a > b ? '>' : '<'} ${b}`, at: 'bottom' }], mark: [{ id: 'res', style: 'glow' }], do: [{ verb: 'tada', id: 'res' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const likeTerms = {
  id: 'like_terms_merge', subject: 'math', title: 'جمع الحدود المتشابهة', tags: ['حدود متشابهه', 'تبسيط', 'جبر', 'متغير', 'س'],
  params: { a: { type: 'int', min: 1, max: 9, default: 3 }, b: { type: 'int', min: 1, max: 9, default: 2 }, c: { type: 'int', min: 1, max: 20, default: 4 } },
  build({ a, b, c }) {
    return { title: 'الحدود المتشابهة تتجمع', subject: 'math', beats: [
      { say: 'عندنا ثلاث حدود. خلونا نشوف مين يشبه مين.', add: [{ type: 'math', id: 't1', text: `${a}س`, at: 'right' }, { type: 'math', id: 't2', text: `${b}س`, at: 'center' }, { type: 'math', id: 't3', text: String(c), at: 'left' }] },
      { say: `${ar(a)}س و ${ar(b)}س فيهم نفس المتغير س، فهم أصحاب.`, ask: 'أي حدين متشابهين؟ 🤔', mark: [{ id: 't1', style: 'circle' }, { id: 't2', style: 'circle' }], do: [{ verb: 'bounce', id: 't1' }, { verb: 'bounce', id: 't2', together: true }] },
      { say: `والعدد ${ar(c)} ما فيه س، يبقى بروحه.`, do: [{ verb: 'shake', id: 't3' }] },
      { say: `نجمع المتشابهين: ${ar(a)} زائد ${ar(b)} يساوي ${ar(a + b)}، فيصير ${ar(a + b)}س.`, add: [{ type: 'math', id: 't1', text: `${a + b}س` }], unmark: ['t1', 't2'], do: [{ verb: 'merge', id: 't2', into: 't1' }, { verb: 'pulse', id: 't1' }] },
      { say: 'والنتيجة بعد التبسيط.', add: [{ type: 'math', id: 'res', text: `${a + b}س + ${c}`, at: 'bottom' }], mark: [{ id: 'res', style: 'glow' }], do: [{ verb: 'tada', id: 'res' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const fractionsAdd = {
  id: 'fraction_add_common', subject: 'math', title: 'جمع كسور مقاماتها متساوية', tags: ['كسور', 'جمع الكسور', 'مقام', 'بسط'],
  params: { a: { type: 'int', min: 1, max: 9, default: 1 }, b: { type: 'int', min: 1, max: 9, default: 3 }, d: { type: 'int', min: 2, max: 12, default: 5 } },
  build({ a, b, d }) {
    if (a + b > d) d = a + b;
    return { title: 'جمع الكسور', subject: 'math', beats: [
      { say: `عندنا كسرين: ${ar(a)} على ${ar(d)}، و ${ar(b)} على ${ar(d)}.`, add: [{ type: 'math', id: 'f1', text: `${a}/${d}`, at: 'right' }, { type: 'math', id: 'f2', text: `${b}/${d}`, at: 'left' }], do: [{ verb: 'drop', id: 'f1' }, { verb: 'drop', id: 'f2' }] },
      { say: `المقام نفسه ${ar(d)}، يعني القطع نفس الحجم.`, ask: 'وش تلاحظون على المقامين؟ 👀', add: [{ type: 'note', id: 'tip', text: 'المقام ما يتغير', at: 'top' }], do: [{ verb: 'nod', id: 'f1' }, { verb: 'nod', id: 'f2', together: true }] },
      { say: `نجمع البسط بس: ${ar(a)} زائد ${ar(b)} يساوي ${ar(a + b)}.`, add: [{ type: 'math', id: 'f1', text: `${a + b}/${d}` }], do: [{ verb: 'merge', id: 'f2', into: 'f1' }, { verb: 'heartbeat', id: 'f1' }] },
      { say: `يعني ${ar(a)} على ${ar(d)} زائد ${ar(b)} على ${ar(d)} يساوي ${ar(a + b)} على ${ar(d)}.`, add: [{ type: 'math', id: 'res', text: `${a}/${d} + ${b}/${d} = ${a + b}/${d}`, at: 'bottom' }], mark: [{ id: 'res', style: 'glow' }], do: [{ verb: 'tada', id: 'res' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const carry = {
  id: 'carry_regroup', subject: 'math', title: 'الجمع مع الحمل (إعادة التجميع)', tags: ['جمع', 'حمل', 'اعاده تجميع', 'منازل', 'احاد', 'عشرات'],
  params: { a: { type: 'int', min: 11, max: 89, default: 27 }, b: { type: 'int', min: 11, max: 89, default: 15 } },
  build({ a, b }) {
    let oa = a % 10; let ob = b % 10;
    if (oa + ob < 10) { a = Math.floor(a / 10) * 10 + 7; b = Math.floor(b / 10) * 10 + 5; oa = 7; ob = 5; }
    const ta = a - oa; const tb = b - ob; const ones = oa + ob;
    return { title: 'الجمع مع الحمل', subject: 'math', beats: [
      { say: `بنجمع ${ar(a)} و ${ar(b)}. نفصل كل عدد: عشرات وآحاد.`, add: [{ type: 'list', id: 'tens', title: 'العشرات', at: 'right', slots: 3 }, { type: 'item', id: 'ta', in: 'tens', text: ar(ta) }, { type: 'item', id: 'tb', in: 'tens', text: ar(tb) }, { type: 'list', id: 'ones', title: 'الآحاد', at: 'left', slots: 3 }, { type: 'item', id: 'oa', in: 'ones', text: ar(oa) }, { type: 'item', id: 'ob', in: 'ones', text: ar(ob) }] },
      { say: `نبدأ بالآحاد: ${ar(oa)} زائد ${ar(ob)} يساوي ${ar(ones)}.`, ask: `كم ${ar(oa)} زائد ${ar(ob)}؟ 🤔`, add: [{ type: 'item', id: 'oa', in: 'ones', text: ar(ones) }], do: [{ verb: 'merge', id: 'ob', into: 'oa' }, { verb: 'pulse', id: 'oa' }] },
      { say: `${ar(ones)} أكبر من تسعة! نفكها: عشرة و ${ar(ones - 10)}.`, add: [{ type: 'item', id: 'oa', in: 'ones', text: ar(ones - 10) }, { type: 'item', id: 'ten', in: 'ones', text: '١٠', icon: '🎒' }], do: [{ verb: 'shake', id: 'oa' }] },
      { say: 'العشرة تشيل شنطتها وتنتقل لبيت العشرات!', do: [{ verb: 'move', id: 'ten', to: 'tens' }], gesture: 'amazed', emotion: 'excited' },
      { say: `نجمع العشرات: ${ar(ta)} و ${ar(tb)} و ١٠ يساوي ${ar(ta + tb + 10)}.`, add: [{ type: 'item', id: 'ta', in: 'tens', text: ar(ta + tb + 10) }], do: [{ verb: 'merge', id: 'tb', into: 'ta' }, { verb: 'merge', id: 'ten', into: 'ta' }, { verb: 'pulse', id: 'ta' }] },
      { say: `والجواب: ${ar(a)} زائد ${ar(b)} يساوي ${ar(a + b)}.`, add: [{ type: 'math', id: 'res', text: `${a} + ${b} = ${a + b}`, at: 'bottom' }], mark: [{ id: 'res', style: 'glow' }], do: [{ verb: 'tada', id: 'res' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const ineqFlip = {
  id: 'inequality_flip_negative', subject: 'math', title: 'المتباينة: القسمة على عدد سالب تقلب الإشارة', tags: ['متباينه', 'متباينات', 'سالب', 'قلب الاشاره', 'قسمه'],
  params: { a: { type: 'int', min: -9, max: -2, default: -2 }, q: { type: 'int', min: -9, max: 9, default: -3 } },
  build({ a, q }) {
    const c = a * q;
    return { title: 'قلب إشارة المتباينة', subject: 'math', beats: [
      { say: `عندنا متباينة: ${ar(a)}س أصغر من ${ar(c)}.`, add: [{ type: 'math', id: 'ine', text: `${a}س < ${c}`, at: 'top' }] },
      { say: `نبي س بروحها، فنقسم الطرفين على ${ar(a)}.`, ask: 'وش يصير للإشارة لما نقسم على سالب؟ 🤔', add: [{ type: 'card', id: 'div', text: `÷ (${ar(a)})`, icon: '➗', at: 'center' }], do: [{ verb: 'visit', id: 'div', to: 'ine' }] },
      { say: 'لما نقسم أو نضرب في عدد سالب، الإشارة تنقلب!', add: [{ type: 'card', id: 'sign', text: '< تصير >', icon: '🔄', at: 'right' }], do: [{ verb: 'flip', id: 'sign' }, { verb: 'shake', id: 'ine', together: true }], gesture: 'amazed', emotion: 'surprised' },
      { say: `فيصير الجواب: س أكبر من ${ar(q)}.`, add: [{ type: 'math', id: 'res', text: `س > ${q}`, at: 'bottom' }], mark: [{ id: 'res', style: 'glow' }], do: [{ verb: 'tada', id: 'res' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const jumps = {
  id: 'multiply_jumps', subject: 'math', title: 'الضرب قفزات على خط الأعداد', tags: ['ضرب', 'جدول الضرب', 'قفزات', 'خط الاعداد', 'جمع متكرر'],
  params: { a: { type: 'int', min: 2, max: 10, default: 3 }, b: { type: 'int', min: 2, max: 6, default: 4 } },
  build({ a, b }) {
    const dots = Array.from({ length: b }, (_, k) => ({ type: 'dot', id: `d${k + 1}`, in: 'nl', at: a * (k + 1), text: ar(a * (k + 1)) }));
    return { title: `${ar(a)} × ${ar(b)} قفزات`, subject: 'math', beats: [
      { say: `${ar(a)} ضرب ${ar(b)} يعني: نقفز ${ar(b)} قفزات، كل قفزة ${ar(a)}.`, add: [{ type: 'numberline', id: 'nl', min: 0, max: a * b, step: a, at: 'center' }, { type: 'dot', id: 'd0', in: 'nl', at: 0, text: '٠' }, { type: 'icon', id: 'frog', icon: '🐸', at: 'top' }], do: [{ verb: 'bounce', id: 'frog' }] },
      { say: `الضفدع يقفز: ${dots.map((d) => d.text).join('، ')}.`, ask: `وين بيوصل الضفدع بعد ${ar(b)} قفزات؟ 🐸`, add: dots, do: [{ verb: 'wave', id: 'nl' }, { verb: 'jump', id: 'frog', together: true }] },
      { say: `وصل ${ar(a * b)}! يعني ${ar(a)} ضرب ${ar(b)} يساوي ${ar(a * b)}.`, add: [{ type: 'math', id: 'res', text: `${a} × ${b} = ${a * b}`, at: 'bottom' }], mark: [{ id: `d${b}`, style: 'circle' }], do: [{ verb: 'tada', id: 'res' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const distributive = {
  id: 'distributive_split', subject: 'math', title: 'خاصية التوزيع', tags: ['توزيع', 'خاصيه التوزيع', 'ضرب', 'اقواس'],
  params: { a: { type: 'int', min: 2, max: 9, default: 3 }, b: { type: 'int', min: 1, max: 20, default: 4 }, c: { type: 'int', min: 1, max: 20, default: 2 } },
  build({ a, b, c }) {
    return { title: 'خاصية التوزيع', subject: 'math', beats: [
      { say: `عندنا ${ar(a)} مضروب في قوس فيه ${ar(b)} زائد ${ar(c)}.`, add: [{ type: 'math', id: 'e', text: `${a} × (${b} + ${c})`, at: 'top' }] },
      { say: `الـ${ar(a)} يزور كل واحد داخل القوس ويضربه.`, ask: `${ar(a)} بيتوزع على مين؟ 🤔`, add: [{ type: 'math', id: 'p1', text: `${a} × ${b}`, at: 'right' }, { type: 'math', id: 'p2', text: `${a} × ${c}`, at: 'left' }], do: [{ verb: 'drop', id: 'p1' }, { verb: 'drop', id: 'p2' }, { verb: 'visit', id: 'e', to: 'p1' }, { verb: 'visit', id: 'e', to: 'p2' }] },
      { say: `${ar(a)} ضرب ${ar(b)} يساوي ${ar(a * b)}، و ${ar(a)} ضرب ${ar(c)} يساوي ${ar(a * c)}.`, add: [{ type: 'math', id: 'p1', text: String(a * b) }, { type: 'math', id: 'p2', text: String(a * c) }], do: [{ verb: 'pulse', id: 'p1' }, { verb: 'pulse', id: 'p2' }] },
      { say: `نجمعهم: ${ar(a * b)} زائد ${ar(a * c)} يساوي ${ar(a * (b + c))}.`, add: [{ type: 'math', id: 'res', text: `${a} × (${b} + ${c}) = ${a * b} + ${a * c} = ${a * (b + c)}`, at: 'bottom' }], mark: [{ id: 'res', style: 'glow' }], do: [{ verb: 'merge', id: 'p2', into: 'p1' }, { verb: 'tada', id: 'res' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const evenOdd = {
  id: 'even_odd_pairs', subject: 'math', title: 'الزوجي والفردي: كل واحد يلقى صاحبه', tags: ['زوجي', 'فردي', 'الاعداد الزوجيه', 'الاعداد الفرديه', 'ازواج'],
  params: { n: { type: 'int', min: 2, max: 12, default: 7 } },
  build({ n }) {
    const items = Array.from({ length: n }, (_, k) => ({ type: 'item', id: `s${k + 1}`, in: 'kids', text: `طالب ${ar(k + 1)}`, icon: '🧒' }));
    const pairs = Math.floor(n / 2);
    return { title: 'زوجي ولا فردي؟', subject: 'math', beats: [
      { say: `عندنا ${ar(n)} طلاب. بنخلي كل اثنين مع بعض.`, add: [{ type: 'list', id: 'kids', title: `${ar(n)} طلاب`, slots: n, at: 'right' }, ...items.slice(0, 6)], do: [{ verb: 'count', id: 'kids' }] },
      { say: 'نعدهم أزواج: اثنين اثنين.', ask: 'بيبقى أحد بدون صاحب؟ 🤔', add: [...items.slice(6), { type: 'list', id: 'pairs', title: 'أزواج', slots: pairs * 2, at: 'left' }], do: Array.from({ length: Math.min(4, pairs * 2) }, (_, k) => ({ verb: 'move', id: `s${k + 1}`, to: 'pairs', together: k % 2 === 1 })) },
      n % 2
        ? { say: `بقى طالب واحد بروحه! يعني ${ar(n)} عدد فردي.`, add: [{ type: 'label', id: 'res', text: `${ar(n)} فردي`, size: 'l', at: 'bottom', color: 'orange' }], do: [{ verb: 'shake', id: `s${n}` }, { verb: 'tada', id: 'res' }], emotion: 'surprised' }
        : { say: `كل واحد لقى صاحبه! يعني ${ar(n)} عدد زوجي.`, add: [{ type: 'label', id: 'res', text: `${ar(n)} زوجي`, size: 'l', at: 'bottom', color: 'green' }], do: [{ verb: 'tada', id: 'res' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

// ------------------------------------------------------------------ Arabic

const sunMoon = {
  id: 'sun_moon_letters', subject: 'arabic', title: 'اللام الشمسية واللام القمرية', tags: ['لام شمسيه', 'لام قمريه', 'الحروف الشمسيه', 'الحروف القمريه', 'ال التعريف'],
  params: {},
  build() {
    return { title: 'اللام الشمسية والقمرية', subject: 'arabic', beats: [
      { say: 'عندنا كلمتين تبدأ بـ«ال»: الشَّمس، والقَمر. اسمعوا اللام فيهم زين.', add: [{ type: 'compare', id: 'cmp', a: 'اللام الشمسية ☀️', b: 'اللام القمرية 🌙', at: 'center' }] },
      { say: 'في «الشَّمس» نقول: اَشّمس. اللام تنكتب لكن ما تنقرأ، والشين عليها شدة.', add: [{ type: 'point', id: 'p1', in: 'cmp', side: 'a', text: 'الشَّمس ← اَشّمس' }, { type: 'card', id: 'lam', text: 'ل', sub: 'تنكتب وما تنقرأ', icon: '🤫', at: 'top-right' }], do: [{ verb: 'blink', id: 'lam' }, { verb: 'exit', id: 'lam', dir: 'up' }], gesture: 'explain_hands' },
      { say: 'في «القَمر» نقول: اَلْقَمر. اللام تنقرأ واضحة وعليها سكون.', ask: 'سمعتوا اللام في القمر؟ 👂', add: [{ type: 'point', id: 'p2', in: 'cmp', side: 'b', text: 'القَمر ← اَلْقَمر' }], do: [{ verb: 'bounce', id: 'p2' }] },
      { say: 'أمثلة شمسية: التَّمر، النُّور، السَّماء. وأمثلة قمرية: الباب، الكتاب، المدرسة.', add: [{ type: 'point', in: 'cmp', side: 'a', text: 'التَّمر، النُّور، السَّماء' }, { type: 'point', in: 'cmp', side: 'b', text: 'الباب، الكتاب، المدرسة' }], do: [{ verb: 'wave', id: 'cmp' }] },
      { say: 'السر: الشمس تخفي اللام، والقمر يخليها تبان. أحسنتم!', mark: [{ id: 'cmp', style: 'glow' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const harakat = {
  id: 'harakat_fall', subject: 'arabic', title: 'الحركات: الفتحة والضمة والكسرة', tags: ['حركات', 'فتحه', 'ضمه', 'كسره', 'تشكيل'],
  params: { letter: { type: 'choice', of: ['ب', 'ت', 'د', 'ر', 'س', 'م', 'ن', 'ك'], default: 'ب' } },
  build({ letter }) {
    return { title: 'الحركات الثلاث', subject: 'arabic', beats: [
      { say: `هذا حرف ${letter}. بنحط عليه حركات ونسمع كيف يتغير صوته.`, add: [{ type: 'flow', id: 'f', slots: 3, at: 'center' }, { type: 'step', id: 'h1', in: 'f', text: `${letter}َ`, sub: 'فتحة' }, { type: 'step', id: 'h2', in: 'f', text: `${letter}ُ`, sub: 'ضمة' }, { type: 'step', id: 'h3', in: 'f', text: `${letter}ِ`, sub: 'كسرة' }], do: [{ verb: 'drop', id: 'h1' }, { verb: 'drop', id: 'h2' }, { verb: 'drop', id: 'h3' }] },
      { say: `الفتحة شرطة صغيرة فوق الحرف: ${letter}َ، نفتح فمنا.`, do: [{ verb: 'jump', id: 'h1' }], point: 'h1' },
      { say: `الضمة واو صغيرة فوق الحرف: ${letter}ُ، نضم شفايفنا.`, do: [{ verb: 'jump', id: 'h2' }], point: 'h2' },
      { say: `الكسرة شرطة تحت الحرف: ${letter}ِ، فمنا ينكسر لتحت.`, ask: 'مين يقولها معي؟ 🙋', do: [{ verb: 'jump', id: 'h3' }], point: 'h3' },
      { say: 'يلا نقولها كلنا مرة وحدة!', do: [{ verb: 'wave', id: 'f' }], gesture: 'celebrate', emotion: 'happy' },
    ] };
  },
};

const LETTERS = {
  'ع': ['عـ', 'ـعـ', 'ـع', 'ع', 'عين', 'سعيد', 'ربيع', 'شارع'],
  'ب': ['بـ', 'ـبـ', 'ـب', 'ب', 'باب', 'كبير', 'كتب', 'باب'],
  'ه': ['هـ', 'ـهـ', 'ـه', 'ه', 'هلال', 'سهل', 'وجه', 'كره'],
  'ج': ['جـ', 'ـجـ', 'ـج', 'ج', 'جمل', 'نجمة', 'ثلج', 'برج'],
  'س': ['سـ', 'ـسـ', 'ـس', 'س', 'سمك', 'مسجد', 'شمس', 'رأس'],
  'ك': ['كـ', 'ـكـ', 'ـك', 'ك', 'كتاب', 'سكر', 'سمك', 'ملك'],
  'م': ['مـ', 'ـمـ', 'ـم', 'م', 'مدرسة', 'سمكة', 'قلم', 'يوم'],
};
const letterForms = {
  id: 'letter_positions', subject: 'arabic', title: 'أشكال الحرف: أول ووسط وآخر الكلمة', tags: ['اشكال الحرف', 'موقع الحرف', 'اول الكلمه', 'وسط الكلمه', 'اخر الكلمه', 'حروف'],
  params: { letter: { type: 'choice', of: Object.keys(LETTERS), default: 'ع' } },
  build({ letter }) {
    const [b, m, e, alone, w1, w2, w3, w4] = LETTERS[letter];
    return { title: `أشكال حرف ${letter}`, subject: 'arabic', beats: [
      { say: `حرف ${letter} يغير شكله حسب مكانه في الكلمة. تعالوا نشوف.`, add: [{ type: 'card', id: 'big', text: letter, icon: '🔤', at: 'top' }], do: [{ verb: 'spin', id: 'big' }] },
      { say: `في أول الكلمة: ${b}، مثل ${w1}.`, add: [{ type: 'flow', id: 'f', slots: 4, at: 'center' }, { type: 'step', id: 's1', in: 'f', text: b, sub: `أول: ${w1}` }], do: [{ verb: 'enter', id: 's1', dir: 'right' }] },
      { say: `في وسط الكلمة: ${m}، مثل ${w2}.`, add: [{ type: 'step', id: 's2', in: 'f', text: m, sub: `وسط: ${w2}` }], do: [{ verb: 'drop', id: 's2' }] },
      { say: `في آخر الكلمة: ${e}، مثل ${w3}.`, ask: `تعرفون كلمة ثانية آخرها ${letter}؟ 🙋`, add: [{ type: 'step', id: 's3', in: 'f', text: e, sub: `آخر: ${w3}` }], do: [{ verb: 'drop', id: 's3' }] },
      { say: `ولما يجي بروحه بعد حرف ما يتصل: ${alone}، مثل ${w4}.`, add: [{ type: 'step', id: 's4', in: 'f', text: alone, sub: `منفصل: ${w4}` }], do: [{ verb: 'enter', id: 's4', dir: 'left' }, { verb: 'wave', id: 'f' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const kana = {
  id: 'kana_sisters', subject: 'arabic', title: 'كان وأخواتها: ترفع المبتدأ وتنصب الخبر', tags: ['كان واخواتها', 'كان', 'ناسخ', 'نواسخ', 'مبتدا', 'خبر', 'اسم كان', 'خبر كان'],
  params: {},
  build() {
    return { title: 'كان وأخواتها', subject: 'arabic', beats: [
      { say: 'عندنا جملة اسمية: الجوُّ جميلٌ. المبتدأ مرفوع، والخبر مرفوع.', add: [{ type: 'sentence', id: 'sen', at: 'top' }, { type: 'word', id: 'w1', in: 'sen', text: 'الجوُّ', role: 'mubtada', tag: 'مبتدأ مرفوع' }, { type: 'word', id: 'w2', in: 'sen', text: 'جميلٌ', role: 'khabar', tag: 'خبر مرفوع' }] },
      { say: 'جات «كان» ودخلت على الجملة!', ask: 'تتوقعون وش بيتغير؟ 🤔', add: [{ type: 'card', id: 'kana', text: 'كانَ', sub: 'فعل ماضٍ ناقص', icon: '👑', at: 'right' }], do: [{ verb: 'enter', id: 'kana', dir: 'right' }, { verb: 'tada', id: 'kana' }], gesture: 'amazed', emotion: 'surprised' },
      { say: 'المبتدأ صار اسم كان، ويبقى مرفوع: الجوُّ.', add: [{ type: 'word', id: 'w0', in: 'sen', text: 'كانَ', role: 'verb', tag: 'فعل ماضٍ ناقص' }, { type: 'word', id: 'w1', in: 'sen', text: 'الجوُّ', role: 'subject', tag: 'اسم كان مرفوع' }], do: [{ verb: 'merge', id: 'kana', into: 'w0' }, { verb: 'nod', id: 'w1' }] },
      { say: 'والخبر صار خبر كان، وصار منصوب: جميلًا.', add: [{ type: 'word', id: 'w2', in: 'sen', text: 'جميلًا', role: 'object', tag: 'خبر كان منصوب' }], mark: [{ id: 'w2', style: 'circle' }], do: [{ verb: 'shake', id: 'w2' }] },
      { say: 'كان ترفع الاسم وتنصب الخبر. وأخواتها: أصبح، أمسى، صار، ليس، ظل، بات.', add: [{ type: 'note', id: 'sis', text: 'أصبح · أمسى · صار · ليس · ظل · بات', at: 'bottom' }], do: [{ verb: 'float', id: 'sis' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

// ------------------------------------------------------------------ English

const WORDS = { cat: '🐱', dog: '🐶', sun: '☀️', hat: '🎩', pen: '🖊️', bus: '🚌', fox: '🦊', cup: '☕' };
const phonics = {
  id: 'phonics_blend', subject: 'english', title: 'Phonics: blend the sounds', tags: ['phonics', 'فونكس', 'اصوات الحروف', 'انجليزي', 'تهجئه', 'blend'],
  params: { word: { type: 'choice', of: Object.keys(WORDS), default: 'cat' } },
  build({ word: w }) {
    const ls = w.split('');
    return { title: `Phonics: ${w}`, subject: 'english', beats: [
      { say: `نقرأ كلمة إنجليزية حرف حرف: ${ls.join(' ')}.`, add: [{ type: 'flow', id: 'f', slots: ls.length, at: 'center' }, ...ls.map((l, k) => ({ type: 'step', id: `l${k + 1}`, in: 'f', text: l }))], do: ls.map((_, k) => ({ verb: 'drop', id: `l${k + 1}` })) },
      { say: 'كل حرف له صوت. نسمعهم واحد واحد.', ask: 'مين يطلع صوت أول حرف؟ 🙋', do: [{ verb: 'count', id: 'f' }] },
      { say: 'الحين نلصق الأصوات مع بعض بسرعة!', add: [{ type: 'card', id: 'word', text: w, icon: WORDS[w], at: 'bottom' }], do: ls.map((_, k) => ({ verb: 'merge', id: `l${k + 1}`, into: 'word', together: k > 0 })) },
      { say: `${w}! برافو عليكم 👏`, do: [{ verb: 'tada', id: 'word' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const NOUNS = { book: '📚', apple: '🍎', car: '🚗', cat: '🐱', pen: '🖊️', bird: '🐦', tree: '🌳', star: '⭐' };
const pluralS = {
  id: 'plural_s', subject: 'english', title: 'Plural -s: one and many', tags: ['plural', 'جمع', 'مفرد', 'انجليزي', 'singular'],
  params: { noun: { type: 'choice', of: Object.keys(NOUNS), default: 'book' } },
  build({ noun }) {
    const ic = NOUNS[noun];
    return { title: 'One and many', subject: 'english', beats: [
      { say: `هذا one ${noun}: واحد بس.`, add: [{ type: 'card', id: 'one', text: `one ${noun}`, icon: ic, at: 'right' }], do: [{ verb: 'drop', id: 'one' }] },
      { say: 'لما يصيروا أكثر من واحد، نضيف حرف s في الآخر.', ask: 'وش الحرف السحري؟ 🪄', add: [{ type: 'card', id: 's', text: 's', icon: '✨', at: 'left' }], do: [{ verb: 'enter', id: 's', dir: 'left' }, { verb: 'heartbeat', id: 's' }] },
      { say: `${noun} زائد s يصير ${noun}s.`, add: [{ type: 'card', id: 'one', text: `three ${noun}s`, icon: `${ic}${ic}${ic}` }], do: [{ verb: 'merge', id: 's', into: 'one' }, { verb: 'tada', id: 'one' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

// ------------------------------------------------------------------ science

const states = {
  id: 'states_of_matter', subject: 'science', title: 'حالات المادة: صلب وسائل وغاز', tags: ['حالات الماده', 'صلب', 'سائل', 'غاز', 'انصهار', 'تبخر', 'ثلج', 'بخار'],
  params: {},
  build() {
    return { title: 'حالات المادة', subject: 'science', beats: [
      { say: 'الماء له ثلاث حالات. نبدأ بالثلج: صلب، جزيئاته ملتصقة وترجف بمكانها.', add: [{ type: 'flow', id: 'f', slots: 3, at: 'center' }, { type: 'step', id: 'ice', in: 'f', text: 'صلب', sub: 'ثلج', icon: '🧊' }], do: [{ verb: 'shiver', id: 'ice' }] },
      { say: 'لما نسخّنه ينصهر ويصير ماء سائل، جزيئاته تتحرك وتنزلق.', ask: 'وش يصير للثلج تحت الشمس؟ ☀️', add: [{ type: 'step', id: 'water', in: 'f', text: 'سائل', sub: 'ماء', icon: '💧' }, { type: 'arrow', id: 'a1', from: 'ice', to: 'water', text: 'انصهار 🔥' }], do: [{ verb: 'wobble', id: 'water' }] },
      { say: 'ولما نسخّنه أكثر يتبخر ويصير غاز، جزيئاته تطير بعيد عن بعض.', add: [{ type: 'step', id: 'steam', in: 'f', text: 'غاز', sub: 'بخار', icon: '♨️' }, { type: 'arrow', id: 'a2', from: 'water', to: 'steam', text: 'تبخر 🔥' }], do: [{ verb: 'float', id: 'steam' }] },
      { say: 'نفس الماء، بس الحرارة غيّرت حالته. شفتوا؟', do: [{ verb: 'wave', id: 'f' }], mark: [{ id: 'f', style: 'glow' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const ionic = {
  id: 'ionic_transfer', subject: 'science', title: 'الرابطة الأيونية: الصوديوم يعطي الكلور إلكترون', tags: ['رابطه ايونيه', 'ايون', 'الكترون', 'صوديوم', 'كلور', 'ملح', 'كيمياء'],
  params: {},
  build() {
    return { title: 'الرابطة الأيونية', subject: 'science', beats: [
      { say: 'عندنا ذرة صوديوم وذرة كلور.', add: [{ type: 'card', id: 'na', text: 'Na', sub: 'صوديوم', icon: '⚪', at: 'right' }, { type: 'card', id: 'cl', text: 'Cl', sub: 'كلور', icon: '🟢', at: 'left' }] },
      { say: 'الصوديوم عنده إلكترون زايد في غلافه الخارجي، والكلور ناقصه إلكترون واحد.', ask: 'مين بيعطي مين؟ 🤔', add: [{ type: 'card', id: 'e', text: 'e⁻', icon: '🔵', near: 'na', at: 'auto' }], do: [{ verb: 'orbit', id: 'e', to: 'na' }] },
      { say: 'الصوديوم يعطي الإلكترون للكلور!', do: [{ verb: 'merge', id: 'e', into: 'cl' }, { verb: 'pulse', id: 'cl' }], gesture: 'amazed', emotion: 'excited' },
      { say: 'صار الصوديوم أيون موجب، والكلور أيون سالب.', add: [{ type: 'card', id: 'na', text: 'Na⁺', sub: 'أيون موجب' }, { type: 'card', id: 'cl', text: 'Cl⁻', sub: 'أيون سالب' }], do: [{ verb: 'bounce', id: 'na' }, { verb: 'bounce', id: 'cl', together: true }] },
      { say: 'والموجب والسالب يتجاذبون، فيتكوّن ملح الطعام: كلوريد الصوديوم.', add: [{ type: 'card', id: 'salt', text: 'NaCl', sub: 'ملح الطعام', icon: '🧂', at: 'bottom' }], do: [{ verb: 'visit', id: 'na', to: 'cl' }, { verb: 'tada', id: 'salt' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const circuit = {
  id: 'circuit_switch', subject: 'science', title: 'الدائرة الكهربائية: المفتاح يشغّل المصباح', tags: ['دائره كهربائيه', 'مفتاح', 'مصباح', 'بطاريه', 'كهرباء', 'دائره مغلقه', 'دائره مفتوحه'],
  params: {},
  build() {
    return { title: 'الدائرة الكهربائية', subject: 'science', beats: [
      { say: 'عندنا بطارية، ومفتاح، ومصباح، وأسلاك توصل بينهم.', add: [{ type: 'card', id: 'bat', text: 'بطارية', icon: '🔋', at: 'right' }, { type: 'card', id: 'sw', text: 'مفتاح مفتوح', icon: '🔓', at: 'center' }, { type: 'card', id: 'bulb', text: 'مصباح مطفي', icon: '💡', at: 'left' }, { type: 'arrow', id: 'w1', from: 'bat', to: 'sw', text: 'سلك' }] },
      { say: 'المفتاح مفتوح، فالدائرة مفتوحة والكهرباء ما تمر.', ask: 'ليش المصباح مطفي؟ 🤔', do: [{ verb: 'shake', id: 'sw' }] },
      { say: 'نسكر المفتاح… صارت الدائرة مغلقة، والكهرباء تمر!', add: [{ type: 'card', id: 'sw', text: 'مفتاح مغلق', icon: '🔒' }, { type: 'arrow', id: 'w2', from: 'sw', to: 'bulb', text: 'سلك' }], do: [{ verb: 'flip', id: 'sw' }] },
      { say: 'والمصباح اشتغل! 💡', add: [{ type: 'card', id: 'bulb', text: 'مصباح شغّال' }], mark: [{ id: 'bulb', style: 'glow' }], do: [{ verb: 'heartbeat', id: 'bulb' }], gesture: 'celebrate', emotion: 'excited' },
    ] };
  },
};

const plantNeeds = {
  id: 'plant_needs', subject: 'science', title: 'وش يحتاج النبات عشان يكبر؟', tags: ['النبات', 'احتياجات النبات', 'ضوء', 'ماء', 'هواء', 'بناء ضوئي', 'نمو'],
  params: {},
  build() {
    return { title: 'وش يحتاج النبات؟', subject: 'science', beats: [
      { say: 'هذي بذرة صغيرة. وش تحتاج عشان تكبر؟', ask: 'خمنوا ثلاث أشياء 🌱', add: [{ type: 'icon', id: 'p', icon: '🌱', text: 'بذرة', at: 'center' }], do: [{ verb: 'drop', id: 'p' }] },
      { say: 'تحتاج ضوء الشمس.', add: [{ type: 'icon', id: 'sun', icon: '☀️', text: 'ضوء', at: 'top-right' }], do: [{ verb: 'merge', id: 'sun', into: 'p' }, { verb: 'pulse', id: 'p' }] },
      { say: 'وتحتاج ماء.', add: [{ type: 'icon', id: 'w', icon: '💧', text: 'ماء', at: 'top' }], do: [{ verb: 'merge', id: 'w', into: 'p' }, { verb: 'pulse', id: 'p' }] },
      { say: 'وتحتاج هواء، وتربة فيها غذاء.', add: [{ type: 'icon', id: 'air', icon: '💨', text: 'هواء', at: 'top-left' }], do: [{ verb: 'merge', id: 'air', into: 'p' }, { verb: 'pulse', id: 'p' }] },
      { say: 'وبعد أيام… كبرت وصارت شجرة! 🌳', add: [{ type: 'icon', id: 'p', icon: '🌳', text: 'نبتة كبيرة' }], do: [{ verb: 'grow', id: 'p' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const foodChain = {
  id: 'food_chain', subject: 'science', title: 'السلسلة الغذائية', tags: ['سلسله غذائيه', 'منتج', 'مستهلك', 'غذاء', 'افتراس'],
  params: {},
  build() {
    return { title: 'السلسلة الغذائية', subject: 'science', beats: [
      { say: 'كل سلسلة غذائية تبدأ بنبات، لأنه يصنع غذاءه بنفسه من ضوء الشمس.', add: [{ type: 'flow', id: 'f', slots: 4, at: 'center' }, { type: 'step', id: 'c1', in: 'f', text: 'عشب', sub: 'منتج', icon: '🌿' }], do: [{ verb: 'grow', id: 'c1' }] },
      { say: 'الجرادة تاكل العشب.', add: [{ type: 'step', id: 'c2', in: 'f', text: 'جرادة', sub: 'مستهلك أول', icon: '🦗' }], do: [{ verb: 'hit', id: 'c2', to: 'c1' }] },
      { say: 'والضفدع ياكل الجرادة.', ask: 'وبعدين مين ياكل الضفدع؟ 🤔', add: [{ type: 'step', id: 'c3', in: 'f', text: 'ضفدع', sub: 'مستهلك ثاني', icon: '🐸' }], do: [{ verb: 'hit', id: 'c3', to: 'c2' }] },
      { say: 'والثعبان ياكل الضفدع.', add: [{ type: 'step', id: 'c4', in: 'f', text: 'ثعبان', sub: 'مستهلك ثالث', icon: '🐍' }], do: [{ verb: 'hit', id: 'c4', to: 'c3' }] },
      { say: 'والطاقة تنتقل من الشمس، للعشب، وبعدين من حيوان لحيوان.', do: [{ verb: 'wave', id: 'f' }], mark: [{ id: 'f', style: 'glow' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const magnets = {
  id: 'magnet_poles', subject: 'science', title: 'المغناطيس: الأقطاب المتشابهة تتنافر والمختلفة تتجاذب', tags: ['مغناطيس', 'اقطاب', 'تنافر', 'تجاذب', 'شمال', 'جنوب'],
  params: {},
  build() {
    return { title: 'أقطاب المغناطيس', subject: 'science', beats: [
      { say: 'كل مغناطيس له قطبين: شمالي وجنوبي.', add: [{ type: 'card', id: 'm1', text: 'ش | ج', sub: 'مغناطيس ١', icon: '🧲', at: 'right' }, { type: 'card', id: 'm2', text: 'ش | ج', sub: 'مغناطيس ٢', icon: '🧲', at: 'left' }] },
      { say: 'نقرّب الشمالي من الشمالي…', ask: 'بيلتصقون ولا يتباعدون؟ 🤔', do: [{ verb: 'hit', id: 'm2', to: 'm1' }, { verb: 'shake', id: 'm1', together: true }] },
      { say: 'تنافروا! الأقطاب المتشابهة تتنافر.', add: [{ type: 'label', id: 'l1', text: 'متشابهة ← تنافر', at: 'top', color: 'red' }], do: [{ verb: 'wobble', id: 'm2' }], emotion: 'surprised' },
      { say: 'الحين نقلب المغناطيس الثاني، فيصير الجنوبي قدام الشمالي.', add: [{ type: 'card', id: 'm2', text: 'ج | ش' }], do: [{ verb: 'flip', id: 'm2' }] },
      { say: 'التصقوا! الأقطاب المختلفة تتجاذب.', add: [{ type: 'label', id: 'l2', text: 'مختلفة ← تجاذب', at: 'bottom', color: 'green' }], do: [{ verb: 'move', id: 'm2', to: 'm1' }, { verb: 'heartbeat', id: 'm1' }], gesture: 'celebrate', emotion: 'excited' },
    ] };
  },
};

const dayNight = {
  id: 'day_night', subject: 'science', title: 'الليل والنهار: الأرض تدور حول نفسها', tags: ['ليل', 'نهار', 'دوران الارض', 'الشمس', 'محور'],
  params: {},
  build() {
    return { title: 'الليل والنهار', subject: 'science', beats: [
      { say: 'الشمس ثابتة تنوّر، والأرض قدامها.', add: [{ type: 'icon', id: 'sun', icon: '☀️', text: 'الشمس', at: 'right' }, { type: 'icon', id: 'earth', icon: '🌍', text: 'الأرض', at: 'left' }], do: [{ verb: 'pulse', id: 'sun' }] },
      { say: 'الأرض تدور حول نفسها دورة كاملة كل أربعة وعشرين ساعة.', ask: 'كم ساعة في اليوم؟ ⏰', do: [{ verb: 'spin', id: 'earth' }] },
      { say: 'الجهة اللي قدام الشمس يكون فيها نهار، والجهة الثانية ليل.', add: [{ type: 'compare', id: 'c', a: 'نهار ☀️', b: 'ليل 🌙', at: 'bottom' }, { type: 'point', in: 'c', side: 'a', text: 'الجهة اللي تواجه الشمس' }, { type: 'point', in: 'c', side: 'b', text: 'الجهة البعيدة عن الشمس' }], do: [{ verb: 'spin', id: 'earth' }] },
      { say: 'فلما يكون عندنا في عُمان نهار، يكون في أمريكا ليل!', do: [{ verb: 'spin', id: 'earth' }, { verb: 'tada', id: 'c' }], gesture: 'amazed', emotion: 'excited' },
    ] };
  },
};

const waterDrop = {
  id: 'water_cycle_drop', subject: 'science', title: 'رحلة قطرة ماء', tags: ['دوره الماء', 'تبخر', 'تكاثف', 'هطول', 'قطره', 'مطر'],
  params: {},
  build() {
    return { title: 'رحلة قطرة 💧', subject: 'science', beats: [
      { say: 'هذي قطرة ماء ساكنة في البحر.', add: [{ type: 'card', id: 'sea', text: 'البحر', icon: '🌊', at: 'bottom-right' }, { type: 'icon', id: 'drop', icon: '💧', text: 'قطرة', near: 'sea', at: 'auto' }], do: [{ verb: 'bounce', id: 'drop' }] },
      { say: 'الشمس تسخّنها، فتتبخر وتطير لفوق.', add: [{ type: 'icon', id: 'sun', icon: '☀️', at: 'top-right' }, { type: 'card', id: 'cloud', text: 'السحاب', icon: '☁️', at: 'top-left' }], do: [{ verb: 'pulse', id: 'sun' }, { verb: 'float', id: 'drop' }, { verb: 'move', id: 'drop', to: 'cloud' }] },
      { say: 'فوق الجو بارد، فتتكاثف مع قطرات ثانية وتصير سحابة.', ask: 'وش بيصير بعدين؟ 🌧️', do: [{ verb: 'shiver', id: 'drop' }, { verb: 'pulse', id: 'cloud', together: true }] },
      { say: 'السحابة تثقل… وتنزل مطر على الجبل.', add: [{ type: 'card', id: 'mount', text: 'الجبل', icon: '⛰️', at: 'bottom-left' }], do: [{ verb: 'bounce', id: 'drop' }, { verb: 'move', id: 'drop', to: 'mount' }] },
      { say: 'وتجري في الوادي وترجع للبحر، والرحلة تعيد من جديد!', do: [{ verb: 'move', id: 'drop', to: 'sea' }, { verb: 'tada', id: 'sea' }], gesture: 'celebrate', emotion: 'happy' },
    ] };
  },
};

// ------------------------------------------------------------------ social studies

const falaj = {
  id: 'falaj_flow', subject: 'social', title: 'الفلج العُماني: رحلة الماء للمزارع', tags: ['فلج', 'افلاج', 'الافلاج', 'ري', 'زراعه', 'عمان', 'ام الفلج', 'ساقيه'],
  params: {},
  build() {
    return { title: 'الفلج العُماني', subject: 'social', beats: [
      { say: 'الفلج قناة ماء قديمة يستعملها العمانيين يوصلون فيها الماء للمزارع.', add: [{ type: 'flow', id: 'f', slots: 4, at: 'center' }, { type: 'step', id: 'f1', in: 'f', text: 'أم الفلج', sub: 'منبع الماء', icon: '⛰️' }], do: [{ verb: 'drop', id: 'f1' }] },
      { say: 'الماء يجري تحت الأرض في قناة اسمها الساقية.', add: [{ type: 'step', id: 'f2', in: 'f', text: 'الساقية', sub: 'قناة تحت الأرض', icon: '〰️' }, { type: 'icon', id: 'drop', icon: '💧', at: 'top' }], do: [{ verb: 'visit', id: 'drop', to: 'f1' }, { verb: 'visit', id: 'drop', to: 'f2' }] },
      { say: 'يطلع الماء للحارة، والناس يشربون ويغسلون منه.', ask: 'من يعرف فلج قريب من بيته؟ 🙋', add: [{ type: 'step', id: 'f3', in: 'f', text: 'الشريعة', sub: 'وين يطلع الماء', icon: '🏘️' }], do: [{ verb: 'visit', id: 'drop', to: 'f3' }] },
      { say: 'وبعدين يتوزع على المزارع والنخيل بالدور، كل واحد له وقته.', add: [{ type: 'step', id: 'f4', in: 'f', text: 'المزارع', sub: 'النخيل والزرع', icon: '🌴' }], do: [{ verb: 'visit', id: 'drop', to: 'f4' }, { verb: 'grow', id: 'f4' }] },
      { say: 'وبعض الأفلاج العمانية مسجلة في قائمة التراث العالمي لليونسكو. نفتخر فيها!', do: [{ verb: 'wave', id: 'f' }], mark: [{ id: 'f', style: 'glow' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const omanRoute = {
  id: 'oman_map_route', subject: 'geography', title: 'رحلة على خريطة عُمان', tags: ['خريطه عمان', 'رحله', 'مسقط', 'نزوى', 'صلاله', 'صور', 'جغرافيا', 'محافظات'],
  params: { stops: { type: 'list', of: ['مسقط', 'نزوى', 'صور', 'صلالة', 'صحار', 'خصب', 'إبراء', 'البريمي', 'عبري', 'هيماء'], default: ['مسقط', 'نزوى', 'صلالة'], min: 2, max: 5 } },
  build({ stops }) {
    const pins = stops.map((p, k) => ({ type: 'pin', id: `p${k + 1}`, in: 'map', place: p, text: p }));
    return { title: 'رحلة في عُمان 🚗', subject: 'geography', beats: [
      { say: `بنسافر في عُمان من ${stops[0]} إلى ${stops[stops.length - 1]}.`, add: [{ type: 'map', id: 'map', region: 'oman', at: 'center' }, pins[0]], do: [{ verb: 'bounce', id: 'p1' }] },
      ...pins.slice(1).map((pin, k) => ({ say: `المحطة ${ar(k + 2)}: ${stops[k + 1]}.`, ...(k === 0 ? { ask: `مين زار ${stops[k + 1]}؟ 🙋` } : {}), add: [pin, { type: 'arrow', from: `p${k + 1}`, to: pin.id }], do: [{ verb: 'drop', id: pin.id }] })),
      { say: 'وهذي رحلتنا كاملة على الخريطة!', do: [{ verb: 'wave', id: 'map' }], gesture: 'celebrate', emotion: 'happy' },
    ] };
  },
};

const dhow = {
  id: 'dhow_trade', subject: 'history', title: 'السفن العُمانية وطرق التجارة', tags: ['تجاره', 'سفن', 'السفن العمانيه', 'زنجبار', 'الهند', 'الصين', 'تاريخ عمان', 'بحر'],
  params: {},
  build() {
    return { title: 'السفن العُمانية تبحر ⛵', subject: 'history', beats: [
      { say: 'من قديم، العُمانيين بحّارة وتجّار يسافرون بالسفن الخشبية.', add: [{ type: 'map', id: 'map', region: 'world', at: 'center' }, { type: 'pin', id: 'om', in: 'map', place: 'مسقط', text: 'عُمان', icon: '⛵' }], do: [{ verb: 'bounce', id: 'om' }] },
      { say: 'يبحرون لشرق أفريقيا، لزنجبار.', add: [{ type: 'pin', id: 'z', in: 'map', place: 'زنجبار', text: 'زنجبار' }, { type: 'arrow', from: 'om', to: 'z' }], do: [{ verb: 'drop', id: 'z' }] },
      { say: 'ويبحرون للهند.', ask: 'وش كانوا يجيبون من الهند؟ 🌶️', add: [{ type: 'pin', id: 'in', in: 'map', place: 'مومباي', text: 'الهند' }, { type: 'arrow', from: 'om', to: 'in' }], do: [{ verb: 'drop', id: 'in' }] },
      { say: 'ووصلوا لين الصين! يتاجرون بالتوابل والأقمشة والبخور.', add: [{ type: 'pin', id: 'cn', in: 'map', place: 'كانتون', text: 'الصين' }, { type: 'arrow', from: 'om', to: 'cn' }], do: [{ verb: 'drop', id: 'cn' }, { verb: 'wave', id: 'map' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const timelineWalk = {
  id: 'timeline_walk', subject: 'history', title: 'محطات من تاريخ عُمان', tags: ['خط زمني', 'تاريخ', 'تاريخ عمان', 'محطات', 'احداث'],
  params: {},
  build() {
    const ev = [
      ['٨ هـ', 'عُمان تدخل الإسلام', '🕌'],
      ['١٦٥٠', 'طرد البرتغاليين من مسقط', '⚔️'],
      ['١٩٧٠', 'بداية النهضة المباركة', '🌅'],
      ['٢٠٢٠', 'النهضة المتجددة', '🚀'],
    ];
    return { title: 'محطات من تاريخ عُمان', subject: 'history', beats: [
      { say: 'بنمشي على خط الزمن ونوقف عند محطات مهمة.', add: [{ type: 'timeline', id: 'tl', slots: ev.length, at: 'center' }, { type: 'icon', id: 'walker', icon: '🚶', at: 'top' }], do: [{ verb: 'bounce', id: 'walker' }] },
      ...ev.map(([when, text, icon], k) => ({ say: `سنة ${when}: ${text}.`, ...(k === 1 ? { ask: 'مين قاد طرد البرتغاليين؟ 🤔' } : {}), add: [{ type: 'event', id: `e${k + 1}`, in: 'tl', when, text, icon }], do: [{ verb: 'drop', id: `e${k + 1}` }, { verb: 'visit', id: 'walker', to: `e${k + 1}` }] })),
      { say: 'وهذي بس محطات قليلة من تاريخ طويل نفتخر فيه!', do: [{ verb: 'wave', id: 'tl' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

// ------------------------------------------------------------------ universal

const clean = (s, max = 40) => word(s, '', max);
const compareTwo = {
  id: 'compare_two', subject: 'other', title: 'مقارنة بين شيئين', tags: ['مقارنه', 'اوجه الشبه', 'اوجه الاختلاف', 'قارن', 'الفرق بين'],
  params: { a: { type: 'text', default: 'الشمس' }, b: { type: 'text', default: 'القمر' }, pa: { type: 'texts', default: ['نجم', 'تعطي ضوء وحرارة'] }, pb: { type: 'texts', default: ['تابع للأرض', 'يعكس ضوء الشمس'] } },
  build({ a, b, pa, pb }) {
    return { title: `${a} و${b}`, subject: 'other', beats: [
      { say: `بنقارن بين ${a} و${b}.`, add: [{ type: 'compare', id: 'c', a, b, at: 'center' }], do: [{ verb: 'pulse', id: 'c' }] },
      ...pa.map((t, k) => ({ say: `${a}: ${t}.`, add: [{ type: 'point', id: `a${k + 1}`, in: 'c', side: 'a', text: t }], do: [{ verb: 'enter', id: `a${k + 1}`, dir: 'right' }] })),
      ...pb.map((t, k) => ({ say: `${b}: ${t}.`, ...(k === 0 ? { ask: `وش الفرق بين ${a} و${b}؟ 🤔` } : {}), add: [{ type: 'point', id: `b${k + 1}`, in: 'c', side: 'b', text: t }], do: [{ verb: 'enter', id: `b${k + 1}`, dir: 'left' }] })),
      { say: 'هذي المقارنة كاملة. مين يلخصها بجملة؟', do: [{ verb: 'wave', id: 'c' }], gesture: 'present', emotion: 'curious' },
    ] };
  },
};

const sequence = {
  id: 'sequence_steps', subject: 'other', title: 'خطوات بالترتيب', tags: ['خطوات', 'ترتيب', 'مراحل', 'تسلسل', 'كيف'],
  params: { title: { type: 'text', default: 'خطوات الوضوء' }, steps: { type: 'texts', default: ['النية', 'غسل الكفين', 'المضمضة', 'غسل الوجه'], max: 8 } },
  build({ title, steps }) {
    return { title, subject: 'other', beats: [
      { say: `${title}، خطوة خطوة.`, add: [{ type: 'flow', id: 'f', slots: steps.length, at: 'center' }] },
      ...steps.map((s, k) => ({ say: `${k === 0 ? 'أول شي' : k === steps.length - 1 ? 'وآخر شي' : 'بعدين'}: ${s}.`, ...(k === 1 ? { ask: 'وش الخطوة اللي بعدها؟ 🤔' } : {}), add: [{ type: 'step', id: `s${k + 1}`, in: 'f', text: s }], do: [{ verb: k % 2 ? 'drop' : 'enter', id: `s${k + 1}`, ...(k % 2 ? {} : { dir: 'right' }) }] })),
      { say: 'نعيدها مع بعض بالترتيب!', do: [{ verb: 'count', id: 'f' }], gesture: 'celebrate', emotion: 'happy' },
    ] };
  },
};

const causeEffect = {
  id: 'cause_effect', subject: 'other', title: 'السبب والنتيجة', tags: ['سبب', 'نتيجه', 'السبب والنتيجه', 'يؤدي الى', 'ليش'],
  params: { cause: { type: 'text', default: 'نسقي النبتة' }, effect: { type: 'text', default: 'تكبر وتخضر' } },
  build({ cause, effect }) {
    return { title: 'السبب والنتيجة', subject: 'other', beats: [
      { say: `السبب: ${cause}.`, add: [{ type: 'card', id: 'c', text: cause, sub: 'السبب', icon: '👉', at: 'right' }], do: [{ verb: 'drop', id: 'c' }] },
      { say: 'وش بيصير؟', ask: 'خمنوا النتيجة 🤔', add: [{ type: 'card', id: 'e', text: '؟', sub: 'النتيجة', icon: '🎯', at: 'left' }] },
      { say: `النتيجة: ${effect}.`, add: [{ type: 'card', id: 'e', text: effect }, { type: 'arrow', id: 'ar', from: 'c', to: 'e', text: 'يؤدي إلى' }], do: [{ verb: 'hit', id: 'c', to: 'e' }, { verb: 'tada', id: 'e' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const zoomIn = {
  id: 'zoom_detail', subject: 'other', title: 'نقرّب ونشوف التفاصيل', tags: ['تكبير', 'تفاصيل', 'اجزاء', 'مكونات', 'نقرب'],
  params: { whole: { type: 'text', default: 'الخلية' }, icon: { type: 'emoji', default: '🔬' }, parts: { type: 'texts', default: ['النواة', 'الغشاء', 'السيتوبلازم'], max: 6 } },
  build({ whole, icon, parts }) {
    return { title: `أجزاء ${whole}`, subject: 'other', beats: [
      { say: `هذي ${whole}. بنقرّب ونشوف وش فيها.`, add: [{ type: 'card', id: 'w', text: whole, icon, at: 'top' }], do: [{ verb: 'zoom', id: 'w' }] },
      { say: `${whole} فيها أجزاء: ${parts.join('، ')}.`, ask: 'تعرفون جزء منها؟ 🙋', add: [{ type: 'list', id: 'l', slots: parts.length, at: 'center' }, ...parts.map((p, k) => ({ type: 'item', id: `i${k + 1}`, in: 'l', text: p }))], do: [{ verb: 'count', id: 'l' }] },
      { say: `كل جزء له شغله، ومع بعض يكوّنون ${whole}.`, do: [{ verb: 'wave', id: 'l' }, { verb: 'heartbeat', id: 'w' }], gesture: 'celebrate', emotion: 'proud' },
    ] };
  },
};

const vote = {
  id: 'class_vote', subject: 'other', title: 'تصويت الصف', tags: ['تصويت', 'استطلاع', 'رايكم', 'الصف', 'اختيار'],
  params: { q: { type: 'text', default: 'وش أحلى فاكهة؟' }, options: { type: 'texts', default: ['مانجو', 'موز', 'رطب'], max: 5 }, votes: { type: 'ints', default: [9, 5, 12] } },
  build({ q, options, votes }) {
    const v = options.map((_, k) => Math.max(0, Math.min(99, Math.round(votes[k] ?? 0))));
    const top = v.indexOf(Math.max(...v));
    return { title: q, subject: 'other', beats: [
      { say: `سؤال للصف: ${q}`, add: [{ type: 'bars', id: 'b', title: q, unit: 'صوت', at: 'center' }, ...options.map((o, k) => ({ type: 'bar', id: `o${k + 1}`, in: 'b', text: o, value: 0 }))], ask: 'ارفعوا أيديكم! ✋' },
      { say: 'نعد الأصوات…', add: options.map((o, k) => ({ type: 'bar', id: `o${k + 1}`, in: 'b', text: o, value: v[k] })), do: [{ verb: 'count', id: 'b' }] },
      { say: `الفايز: ${options[top]} بـ ${ar(v[top])} أصوات!`, mark: [{ id: `o${top + 1}`, style: 'glow' }], do: [{ verb: 'tada', id: `o${top + 1}` }], gesture: 'celebrate', emotion: 'excited' },
    ] };
  },
};

// ------------------------------------------------------------------ the registry

export const CATALOG = [
  crocodile, likeTerms, fractionsAdd, carry, ineqFlip, jumps, distributive, evenOdd,
  sunMoon, harakat, letterForms, kana,
  phonics, pluralS,
  states, ionic, circuit, plantNeeds, foodChain, magnets, dayNight, waterDrop,
  falaj, omanRoute, dhow, timelineWalk,
  compareTwo, sequence, causeEffect, zoomIn, vote,
];
const BY_ID = new Map(CATALOG.map((e) => [e.id, e]));

/** A catalogue entry by its id. */
export const entryById = (id) => BY_ID.get(String(id || '').trim()) || null;

const EMOJI = /^\p{Extended_Pictographic}[\u{FE0F}\u{200D}\p{Extended_Pictographic}]{0,6}$/u;
/** The entry's parameters, cleaned: a wrong or missing one takes its default. */
export function cleanParams(entry, raw = {}) {
  const out = {};
  const r = raw && typeof raw === 'object' ? raw : {};
  for (const [k, spec] of Object.entries(entry.params || {})) {
    const v = r[k];
    switch (spec.type) {
      case 'int': out[k] = clampInt(v, spec.min, spec.max, spec.default); break;
      case 'choice': out[k] = pickOf(v, spec.of, spec.default); break;
      case 'text': out[k] = clean(v) || spec.default; break;
      case 'emoji': out[k] = typeof v === 'string' && EMOJI.test(v.trim()) ? v.trim() : spec.default; break;
      case 'texts': {
        const list = Array.isArray(v) ? v.map((x) => clean(x, 36)).filter(Boolean).slice(0, spec.max || 6) : [];
        out[k] = list.length >= (spec.min || 1) ? list : spec.default;
        break;
      }
      case 'ints': out[k] = Array.isArray(v) && v.every((x) => Number.isFinite(Number(x))) ? v.map(Number) : spec.default; break;
      case 'list': {
        const list = Array.isArray(v) ? v.filter((x) => spec.of.includes(x)) : [];
        const uniq = [...new Set(list)].slice(0, spec.max);
        out[k] = uniq.length >= spec.min ? uniq : spec.default;
        break;
      }
      default: out[k] = spec.default;
    }
  }
  return out;
}

/** A ready stage script from a template and its parameters (null: no such template). */
export function catalogScript(id, params) {
  const e = entryById(id);
  if (!e) return null;
  const s = e.build(cleanParams(e, params));
  return { ...s, template: e.id };
}

const SUBJECT_WORDS = { math: 'رياضيات', arabic: 'عربي لغتي', english: 'انجليزي', science: 'علوم', social: 'اجتماعيات', geography: 'جغرافيا', history: 'تاريخ', other: 'عام' };
/**
 * Finds templates for Arabic (or English) words: «التمساح»، «الكسور»، «الرابطة الأيونية».
 * @returns {{id, title, subject, score}[]} best first
 */
export function searchCatalog(text, { limit = 8, subject = null } = {}) {
  const q = normalize(String(text || '')).replace(/\b(?:بالحركه|بالحركات|بانميشن|انميشن|انميشنات|اشرح|شرح|وريني|وريهم|لهم|لي)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const stem = (w) => w.replace(/^و(?=...)/, '').replace(/^(?:بال|لل|ال)(?=..)/, '').toLowerCase();
  const words = q.split(' ').filter((w) => w.length > 1).map(stem);
  const line = ` ${words.join(' ')} `;
  const out = [];
  for (const e of CATALOG) {
    if (subject && e.subject !== subject) continue;
    const hay = ` ${normalize([e.title, e.id.replace(/_/g, ' '), ...e.tags, SUBJECT_WORDS[e.subject] || ''].join(' ')).split(/[\s:،,()]+/).map(stem).join(' ')} `;
    let score = 0;
    for (const tag of e.tags) {
      const t = normalize(tag).split(' ').map(stem).join(' ');
      if (t.length > 2 && line.includes(` ${t} `)) score += 3 + t.split(' ').length;
    }
    for (const w of words) if (w.length > 1 && hay.includes(` ${w} `)) score += 1;
    if (!q) score = 1;
    if (score > 0) out.push({ id: e.id, title: e.title, subject: e.subject, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** How many different animations the catalogue can make (for the gallery's line and the README). */
export function catalogSize() {
  let n = 0;
  for (const e of CATALOG) {
    let k = 1;
    for (const spec of Object.values(e.params || {})) {
      if (spec.type === 'int') k *= Math.min(50, spec.max - spec.min + 1);
      else if (spec.type === 'choice') k *= spec.of.length;
      else if (spec.type === 'list') k *= spec.of.length * (spec.of.length - 1);
      else k *= 10;
    }
    n += k;
  }
  return n;
}

/** The gallery as a stage scene: the templates by subject («وريني الأنميشنات»). */
export function galleryScript() {
  const groups = {};
  for (const e of CATALOG) (groups[e.subject] ||= []).push(e);
  const NAMES = { math: '➗ رياضيات', arabic: '📖 لغتي', english: '🔤 English', science: '🔬 علوم', social: '🏛️ اجتماعيات', geography: '🗺️ جغرافيا', history: '⏳ تاريخ', other: '✨ لكل المواد' };
  const beats = [{ say: `هذي مكتبة حركاتي: ${ar(CATALOG.length)} شرح متحرك جاهز. قولوا «اشرح» واسم واحد منهم.`, add: [{ type: 'title', text: 'مكتبة حركات خلفون 🎬' }], gesture: 'present', emotion: 'excited' }];
  for (const [subj, list] of Object.entries(groups)) {
    beats.push({ say: `${NAMES[subj].replace(/^\S+ /, '')}: ${list.slice(0, 3).map((e) => e.title.split(':')[0]).join('، ')}${list.length > 3 ? '، وغيرها' : ''}.`, clear: beats.length > 1, add: [{ type: 'list', id: `g_${subj}`, title: NAMES[subj], slots: Math.min(list.length, 8), at: 'center' }, ...list.slice(0, 8).map((e) => ({ type: 'item', in: `g_${subj}`, text: e.title.split(':')[0] }))], do: [{ verb: 'wave', id: `g_${subj}` }] });
  }
  return { title: 'مكتبة الحركات', subject: 'other', beats };
}
