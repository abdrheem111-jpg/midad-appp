// Khalfoun 5.13: Oman's grade 9 maths, semester 2 (the 2025 student book), units 10 to 13. See
// maths-lessons-om9a.js for what a template is and core/om-kit.js for mk() and the drawings.

export function om9c(add0, h) {
  const { range, show, dec, neg, sgn, gcd, ev, fig, lines, mk, strip, bone, pairUp, namesOf, polyOf, evalExpr, fmtPoly, plug, ratioOf, without, rootsOf, curve, frame } = h;
  const add = (t) => add0({ grade: 9, ...t });

  // ==================================================== 10 percentages, ratio, proportion
  const U10 = 'النسب المئوية والنسبة والتناسب';
  add({
    id: 'g9-percent-change', unit: U10, name: 'الزيادة والنقصان بنسبة مئوية', aliases: ['النسب المئويه', 'الزياده المئويه', 'النقصان المئوي', 'نسبه التغير', 'الخصم'], ways: ['story', 'picture', 'steps'],
    read: (q) => {
      const was = q.before(/%/) === null && q.has(/نسب\S* (?:ال)?(?:مئويه )?(?:ل|ال)?ل?(?:زياده|نقصان|نقص|تغير|انخفاض|ارتفاع|خصم|تخفيض)/) && !q.has(/ربح|خساره/) ? without(q, [q.before(/(?:سنوات|سنين|سنه|شهور|اشهر|ايام)(?=\s|$)/)].filter((v) => v !== null)) : null; if (was?.length === 2) return { k: 'find', a: was[0], b: was[1], ...(q.n.length > 2 ? { over: without(q, was) } : {}) };
      if (q.has(/قبل|الاصلي|الاول|كان سعر|فائده|سنوات|سنه|عموله|مركب|سنين|كل (?:شهر|سنه|يوم)|قيمه (?:ال)?(?:خصم|زياده|تخفيض|ضريبه)|كم (?:ال)?(?:خصم|تخفيض|ضريبه)(?=\s|$)/)) return null; const p = q.before(/%/); if ((q.t.match(/%/g) || []).length > 1) return null;
      if (p === null) return q.has(/نسبه (?:ال)?(?:زياده|نقصان|نقص|تغير|انخفاض|ارتفاع)|(?:زياده|نقصان|تغير|انخفاض) (?:ال)?مئوي/) && q.n.length === 2 ? { k: 'find', a: q.n[0], b: q.n[1] } : null;
      const a = without(q, [p])[0]; if (a === undefined || q.n.length !== 2) return null; const down = q.has(/خصم|تخفيض|نقص|انقص|انخفض|قلل|خفض|خساره/); return down || q.has(/زد|زياده|ارتفع|زاد|زود|اضف|ضريبه|ربح|اكبر/) ? { k: down ? 'down' : 'up', a, p } : null;
    },
    params: () => [['up', 80, 15], ['down', 40, 20], ['find', 50, 60], ['up', 250, 12], ['down', 120, 35], ['find', 80, 68], ['up', 36, 25], ['down', 15, 10], ['find', 200, 250], ['down', 64, 12.5], ['up', 18.5, 20], ['find', 45, 36]].map(([k, a, b]) => (k === 'find' ? { k, a, b } : { k, a, p: b })),
    build: ({ k, a, b, p }) => {
      if (k === 'find') {
        const d = b - a; const x = (d / a) * 100; const up = d > 0; const A = dec(Math.abs(x));
        return mk({ T: `من ${dec(a)} إلى ${dec(b)}: كم النسبة؟`, G: 'التغير على الأصل، ثم في ١٠٠',
          S: fig('نسبة التغير', [0, 12, 0, 7], [...strip(4.2, 1.6, [[a, `الأصل ${dec(a)}`, 'blue']], { x1: 1 + (10 * a) / Math.max(a, b) }), ...strip(1.4, 1.6, up ? [[a, dec(a), 'blue'], [d, dec(d), 'green']] : [[b, dec(b), 'green'], [-d, dec(-d), 'red', { dash: true }]], { x1: 1 + 10 })], [{ say: `الأصل ${dec(a)}`, upto: 2 }, { ask: up ? 'كم زاد؟ 🤔' : 'كم نقص؟ 🤔', say: `${up ? 'زاد' : 'نقص'} ${dec(Math.abs(d))}، يعني ${A}٪ من الأصل` }]),
          q: `${dec(a)} → ${dec(b)}`, s: [[`${dec(b)} - ${dec(a)} = ${dec(d)}`, 'التغير'], [`${dec(Math.abs(d))}/${dec(a)} × 100`, 'نقسم على الأصل'], [`${A}%`, up ? 'زيادة' : 'نقصان']], v: ev(`(${b}-${a})/${a}*100`, x), a: `${up ? 'زيادة' : 'نقصان'} ${A}%`,
          slip: [`${dec(Math.abs(d))}/${dec(b)} × 100 = ${dec(Math.abs((d / b) * 100))}%`, 'القسمة على العدد الأصلي، مو الجديد'], back: [`${dec(a)} × ${dec(b / a, 4)} = ${dec(b)}`, 'نتأكد'], hook: `سعر كيلو الروبيان كان ${dec(a)} وصار ${dec(b)}`, ck: ['كم التغير نفسه؟', `${b}-${a}`, d, [b, a, -d]] });
      }
      const s = k === 'up' ? 1 : -1; const part = (a * p) / 100; const v = a + s * part; const m = 1 + (s * p) / 100; const O = k === 'up' ? '+' : '-';
      return mk({ T: `${k === 'up' ? 'زيادة' : 'خصم'} ${dec(p)}٪ على ${dec(a)}`, G: k === 'up' ? 'الأصل ١٠٠٪ ونضيف عليه' : 'الأصل ١٠٠٪ ونشيل منه',
        S: fig(k === 'up' ? 'زيادة' : 'خصم', [0, 12, 0, 7], [...strip(4, 1.7, [[100, `100% = ${dec(a)}`, 'blue']], { x1: k === 'up' ? 1 + 1000 / (100 + p) : 11 }), ...strip(1.3, 1.7, k === 'up' ? [[100, '100%', 'blue'], [p, p >= 8 ? `${dec(p)}%` : '', 'green']] : [[100 - p, `${dec(100 - p)}%`, 'green'], [p, p >= 8 ? `${dec(p)}%` : '', 'red', { dash: true }]])], [{ say: `هذا الأصل: ${dec(a)}`, upto: 2 }, { say: `${dec(p)}٪ منه = ${dec(part)}`, upto: 6 }, { ask: 'كم صار؟ 🤔', say: `صار ${dec(v)}` }]),
        q: `${dec(a)} ${O} ${dec(p)}%`, s: [[`100 ${O} ${dec(p)} = ${dec(100 + s * p)}%`, 'النسبة الجديدة'], [`${dec(a)} × ${dec(m, 4)}`, 'نضرب في المضاعف'], [dec(v), 'الجواب']], v: ev(`${a}*(100${O}${p})/100`, v), a: dec(v), hook: k === 'up' ? `راتب ${dec(a)} ريال وزاد ${dec(p)}٪` : `ثوب سعره ${dec(a)} ريال وعليه خصم ${dec(p)}٪`, back: [`${dec(v)} ÷ ${dec(m, 4)} = ${dec(a)}`, 'نرجع للأصل'],
        slip: [`${dec(a)} ${O} ${dec(p)} = ${dec(a + s * p)}`, 'النسبة مو عدد نضيفه، لازم نحسبها من الأصل'], cmp: [[`${dec(a)} × ${dec(p / 100, 4)} = ${dec(part)}`, 'هذا مقدار التغير بس'], [`${dec(a)} × ${dec(m, 4)} = ${dec(v)}`, 'وهذا السعر الجديد على طول']], ck: [`كم ${dec(p)}٪ من ${dec(a)}؟`, `${a}*${p}/100`, part, [v, p, part * 2]] });
    },
  });
  add({
    id: 'g9-reverse-percent', unit: U10, name: 'النسبة المئوية العكسية', aliases: ['السعر قبل الخصم', 'السعر الاصلي', 'النسب العكسيه', 'ايجاد الاصل'], ways: ['reverse', 'picture', 'example'],
    read: (q) => { const p = q.before(/%/); if (p === null || q.n.length !== 2 || !q.has(/قبل|الاصلي|كان|الاول/)) return null; const v = without(q, [p])[0]; const down = q.has(/خصم|تخفيض|نقص|انخفض|خفض/); return v !== undefined && (down || q.has(/زياده|زاد|ارتفع|ضريبه|ربح/)) ? { v, p, k: down ? 'down' : 'up' } : null; },
    params: () => [[48, 20, 'down'], [66, 10, 'up'], [90, 25, 'down'], [84, 5, 'up'], [30, 40, 'down'], [57.5, 15, 'up'], [170, 15, 'down'], [240, 20, 'up'], [35, 30, 'down'], [135, 8, 'up']].map(([v, p, k]) => ({ v, p, k })),
    build: ({ v, p, k }) => {
      const s = k === 'up' ? 1 : -1; const O = s > 0 ? '+' : '-'; const m = 1 + (s * p) / 100; const o = v / m; const bad = v * (1 - (s * p) / 100);
      return mk({ T: `بعد ${k === 'up' ? 'زيادة' : 'خصم'} ${dec(p)}٪ صار ${dec(v)}: كم كان؟`, G: 'العدد الجديد ما هو ١٠٠٪: نقسم على المضاعف',
        S: fig('نرجع للأصل', [0, 12, 0, 7], [...strip(4, 1.7, [[1, `${dec(100 + s * p)}% = ${dec(v)}`, 'green']], { x1: k === 'up' ? 11 : 1 + 10 * m }), ...strip(1.3, 1.7, [[1, '100% = ؟', 'blue']], { x1: k === 'up' ? 1 + 10 / m : 11 })], [{ say: `${dec(v)} هي ${dec(100 + s * p)}٪ من الأصل`, upto: 2 }, { ask: 'والـ ١٠٠٪ كم؟ 🤔', say: `الأصل ${dec(o)}` }]),
        q: `? × ${dec(m, 4)} = ${dec(v)}`, s: [[`${dec(v)} = ${dec(100 + s * p)}%`, `100 ${O} ${dec(p)}`], [`${dec(v)} ÷ ${dec(m, 4)}`, 'نقسم على المضاعف'], [dec(o), 'السعر الأصلي']], v: ev(`${v}/((100${O}${p})/100)`, o), a: dec(o), hook: `دفعت ${dec(v)} ريال بعد ${k === 'up' ? 'الضريبة' : 'التخفيض'} ${dec(p)}٪، كم كان مكتوب على البضاعة؟`, back: [`${dec(o)} × ${dec(m, 4)} = ${dec(v)}`, 'نطبق النسبة ونتأكد'],
        slip: [`${dec(v)} × ${dec(1 - (s * p) / 100, 4)} = ${dec(bad)}`, 'النسبة كانت من الأصل، مو من السعر الجديد'], cmp: [[`${dec(v)} × ${dec(1 - (s * p) / 100, 4)} = ${dec(bad)}`, 'غلط: النسبة من الجديد'], [`${dec(v)} ÷ ${dec(m, 4)} = ${dec(o)}`, 'صح: نقسم ونرجع']], ck: ['كم ريال الفرق بين السعرين؟', `${v}/((100${O}${p})/100)-${v}`, o - v, [o, (v * p) / 100, v - o]] });
    },
  });
  add({
    id: 'g9-share-ratio', unit: U10, name: 'التقسيم بنسبة معطاة', aliases: ['التعامل مع النسبه', 'تقسيم الكميه بنسبه', 'النسبه', 'توزيع بنسبه', 'تبسيط النسبه'], ways: ['hands', 'story', 'steps'],
    read: (q) => { const r = ratioOf(q); if (!r || !q.has(/قسم|وزع|اقسم|توزيع|تقسيم|شارك|تقاسم|خلط|كلها|كله|المجموع|مجموعهم|كلهم/) || q.has(/مقياس|خريطه|متشابه/)) return null; const T = without(q, r)[0]; if (!T || !r.every((v) => v > 0)) return null; const who = namesOf(q.t, r.length); const ask = who && (/كم[^\d]*$/.exec(q.t)?.[0] || '').split(/\s+/).map(bone); const i = ask ? who.findIndex((w) => ask.some((z) => z.length > 1 && z === bone(w))) : -1; return { T, r, ...(i >= 0 ? { i, who: who[i] } : {}) }; },
    params: () => [[60, [2, 3]], [48, [1, 3]], [90, [4, 5]], [72, [1, 2, 3]], [350, [3, 4]], [120, [5, 7]], [54, [2, 7]], [200, [2, 3, 5]], [99, [4, 7]], [36, [5, 1]]].map(([T, r]) => ({ T, r })),
    build: ({ T, r, i: one, who }) => {
      const n = r.reduce((a, b) => a + b, 0); const u = T / n; const P = r.map((v) => v * u); const C = ['blue', 'orange', 'green']; const N = ['سالم', 'مريم', 'أحمد']; const few = r.every(Number.isInteger) && n <= 14;
      return mk({ T: `نقسم ${dec(T)} بنسبة ${r.join(':')}`, G: 'نجمع الأجزاء، نعرف الجزء الواحد، ثم نضرب',
        S: fig('التقسيم بنسبة', [0, 12, 0, 7], [...strip(4, 1.7, r.flatMap((v, i) => (few ? range(1, v).map(() => [1, '', C[i]]) : [[v, '', C[i]]]))), ...strip(1.2, 1.7, r.map((v, i) => [v, dec(P[i]), C[i]]))], [{ say: `${dec(n)} أجزاء متساوية`, upto: few ? n : r.length }, { ask: 'كم الجزء الواحد؟ 🤔', say: `${dec(T)} على ${dec(n)} = ${dec(u)}، والأنصبة ${P.map((v) => dec(v)).join(' و ')}` }]),
        q: `${dec(T)}, ${r.join(':')}`, s: [[`${r.join(' + ')} = ${dec(n)}`, 'مجموع الأجزاء'], [`${dec(T)} ÷ ${dec(n)} = ${dec(u)}`, 'الجزء الواحد', r.length === 2 && few && r.every((v) => v <= 6) && Number.isInteger(u) && T <= 60 ? { id: 'split_falaj_turns', total: T, a: r[0], b: r[1] } : undefined], [r.map((v) => `${v} × ${dec(u)}`).join('، '), 'نضرب في كل نصيب'], [P.map((v) => dec(v)).join('، '), 'الأنصبة']], v: r.map((v, i) => ev(`${T}/(${r.join('+')})*${v}`, P[i])), a: one === undefined ? P.map((v) => dec(v)).join(' و ') : `${who}: ${dec(P[one])} (الأنصبة ${P.map((v) => dec(v)).join('، ')})`,
        hook: `${N.slice(0, r.length).join(' و')} تشاركوا في مشروع بنسبة ${r.join(' إلى ')}، والربح ${dec(T)} ريال`, back: [`${P.map((v) => dec(v)).join(' + ')} = ${dec(T)}`, 'نجمعهم ونرجع للكل'], slip: [`${dec(T)} ÷ ${r[0]} = ${dec(T / r[0])}`, 'نقسم على مجموع الأجزاء، مو على جزء واحد'], ck: ['كم الفرق بين أول نصيبين؟', `${T}/(${r.join('+')})*(${r[1]}-${r[0]})`, P[1] - P[0], [P[0], u + 1, P[0] - P[1]]] });
    },
  });
  add({
    id: 'g9-scale', unit: U10, name: 'النسبة ومقياس الرسم', aliases: ['مقياس الرسم', 'الخرائط', 'المسافه على الخريطه', 'المسافه الحقيقيه'], ways: ['story', 'picture', 'steps'],
    read: (q) => { if (!q.has(/مقياس|خريطه|خارطه/)) return null; const r = ratioOf(q); if (!r || r[0] !== 1) return null; const d = without(q, r)[0]; if (d === undefined) return null; return { n: r[1], d, k: q.has(new RegExp(`${d}\\s*(?:كم|كيلو)`)) ? 'km' : q.has(new RegExp(`${d}\\s*(?:م|متر)(?=\\s|$)`)) ? 'm' : 'cm' }; },
    params: () => [[50000, 4, 'cm'], [25000, 6, 'cm'], [100000, 7.5, 'cm'], [200000, 30, 'km'], [500, 8, 'cm'], [50, 12, 'm'], [1000000, 3.2, 'cm'], [20000, 5, 'km'], [100, 9, 'm'], [40000, 3.5, 'cm']].map(([n, d, k]) => ({ n, d, k })),
    build: ({ n, d, k }) => {
      const map = k === 'cm'; const f = k === 'km' ? 100000 : 100; const cm = map ? d * n : d * f; const [x, u, by] = map ? (cm >= 100000 ? [cm / 100000, 'كم', 100000] : [cm / 100, 'م', 100]) : [cm / n, 'سم', n]; const U = { cm: 'سم', km: 'كم', m: 'م' }[k];
      return mk({ T: `مقياس 1:${n}، ${map ? 'على الخريطة' : 'في الحقيقة'} ${dec(d)} ${U}`, G: 'كل ١ سم على الخريطة يقابله عدد المقياس من السنتيمترات في الحقيقة',
        S: fig('الخريطة والحقيقة', [0, 12, 0, 7], [{ t: 'poly', p: [[0.8, 3.8], [11.2, 3.8], [11.2, 6.6], [0.8, 6.6]], c: 'yellow' }, { t: 'pt', p: [2.6, 5.4], c: 'red' }, { t: 'pt', p: [9.4, 5.4], c: 'red' }, { t: 'seg', p: [[2.6, 5.4], [9.4, 5.4]], c: 'red', dash: true, s: map ? `${dec(d)} سم` : '؟ سم' }, { t: 'seg', p: [[0.8, 1.8], [11.2, 1.8]], c: 'green', arrow: true, s: map ? `؟ ${u}` : `${dec(d)} ${U}` }], [{ say: 'على الخريطة المسافة صغيرة', upto: 4 }, { ask: 'وفي الحقيقة كم مرة أكبر؟ 🤔', say: `أكبر ${n} مرة: الجواب ${dec(x)} ${u}` }]),
        q: `1:${n}, ${dec(d)} ${U}`, s: map ? [[`${dec(d)} × ${n} = ${dec(cm)}`, 'بالسنتيمتر في الحقيقة'], [`${dec(cm)} ÷ ${by}`, u === 'كم' ? 'الكيلومتر ١٠٠٠٠٠ سم' : 'المتر ١٠٠ سم'], [`${dec(x)} ${u}`, 'المسافة الحقيقية']] : [[`${dec(d)} × ${f} = ${dec(cm)}`, 'نحول لسنتيمتر'], [`${dec(cm)} ÷ ${n}`, 'نقسم على المقياس'], [`${dec(x)} سم`, 'على الخريطة']], v: ev(map ? `${d}*${n}/${by}` : `${d}*${f}/${n}`, x), a: `${dec(x)} ${u}`,
        hook: `خريطة عمان مقياسها 1:${n}: ${map ? `المسافة بين مكانين عليها ${dec(d)} سم` : `الطريق طوله ${dec(d)} ${U}`}`, slip: [map ? `${dec(cm)} ${u}` : `${dec(d * n)} سم`, map ? 'نسى يحول من سنتيمتر' : 'من الحقيقة للخريطة نقسم، ما نضرب'], ck: ['كم سنتيمتر في الكيلومتر؟', '1000*100', 100000, [1000, 10000, 100]] });
    },
  });
  add({
    id: 'g9-direct-prop', knows: /دقي|دقا|ثاني|ثواني/, unit: U10, name: 'التناسب الطردي بالوحدة', aliases: ['التناسب', 'التناسب الطردي', 'طريقه الوحده', 'سعر الوحده'], ways: ['story', 'table', 'steps'],
    read: (q) => { if (q.n.length !== 3 || q.has(/%|:|عكسي|عمال|عامل|حنفي|مضخ|سرعه|شبه|متشابه|تشابه|فائده|الي|نسبه|[xy]|حجم|مساح|محيط|زاوي|متتالي|عمر|مثلث|(?:^|\s)و[ء-ي]{3,}ين(?=\s|$)/)) return null; const [a, b, c] = q.n; if (q.has(/مربع|مكعب|جذر|اضافي|ساعه ونص|ساعه ونصف|راتب|بلتر|قسط/)) return null; const w = pairUp(q); if (w) return w; return q.has(/طردي/) && !q.has(/[ء-ي]{2,}\s+\d+.*\d+\s+[ء-ي]{2,}/) ? { a, b, c } : null; },
    params: () => [[5, 2, 8], [3, 4.5, 10], [6, 9, 14], [4, 10, 7], [8, 12, 5], [10, 3, 25], [2, 7, 9], [12, 18, 20], [9, 13.5, 4], [15, 6, 40]].map(([a, b, c]) => ({ a, b, c })),
    build: ({ a, b, c, pre }) => {
      const u = b / a; const v = u * c;
      return mk({ T: `${dec(a)} بـ ${dec(b)}، كم ${dec(c)}؟`, G: 'نعرف الواحد أول، ثم نضرب',
        S: fig('التناسب الطردي', [0, 12, 0, 8], [{ t: 'table', p: [1.5, 7.2], w: 9, h: 3.4, rows: [['العدد', dec(a), '1', dec(c)], ['القيمة', dec(b), dec(u, 4), dec(v)]], side: true }, { t: 'txt', p: [8, 2.6], s: `÷ ${dec(a)}`, c: 'blue', size: 28 }, { t: 'txt', p: [4, 2.6], s: `× ${dec(c)}`, c: 'orange', size: 28 }, { t: 'txt', p: [6, 1], s: `= ${dec(v)}`, c: 'red', size: 32 }], [{ say: 'إذا زاد واحد زاد الثاني معه بنفس المعدل', upto: 1 }, { ask: 'كم الواحد؟ 🤔', say: `${dec(b)} على ${dec(a)} = ${dec(u, 4)}`, upto: 2 }, { say: `نضرب في ${dec(c)}: ${dec(v)}` }]),
        q: `${dec(a)} → ${dec(b)}, ${dec(c)} → ?`, s: [pre, [`${dec(b)} ÷ ${dec(a)} = ${dec(u, 4)}`, 'قيمة الواحد'], [`${dec(u, 4)} × ${dec(c)}`, 'نضرب في العدد المطلوب'], [dec(v), 'الجواب']], v: ev(`${b}/${a}*${c}`, v), a: dec(v), hook: `${dec(a)} كيلو تمر بـ ${dec(b)} ريال، نبي ${dec(c)} كيلو`, table: [['العدد', dec(a), dec(2 * a), dec(c)], ['القيمة', dec(b), dec(2 * b), dec(v)]], back: [`${dec(v)} ÷ ${dec(c)} = ${dec(u, 4)}`, 'نفس سعر الواحد'], slip: [dec(b + (c - a)), 'التناسب ضرب وقسمة، مو جمع الفرق'], ck: ['كم مرة تغير العدد؟', `${c}/${a}`, c / a, [c - a, u, a]] });
    },
  });
  add({
    id: 'g9-inverse-prop', unit: U10, name: 'التناسب العكسي', aliases: ['العمال والايام', 'تناسب عكسي', 'كلما زاد قل'], ways: ['story', 'compare', 'table'],
    read: (q) => {
      if (q.has(/%|:|[xy]|الجذر|تربيع|مربع/) || !q.has(/كم/)) return null; if (q.has(/سرع/) && q.n.length === 3 && q.has(/ساعات|ساعه/)) { const S = [...q.t.matchAll(/(?:ب|ال|لو |زادت |صارت )?سرع\S*\s*(?:الي |كانت |صارت )?(\d+(?:\.\d+)?)/g)].map((m) => +m[1]); const T = q.before(/ساعات|ساعه/); return S.length === 2 && T && without(q, S)[0] === T ? { a: S[0], b: T, c: S[1], who: ['السرعة', 'الساعات'] } : null; }
      const n = q.n.length === 2 && q.has(/(?:^|\s)عاملين(?=\s)/) ? (q.t.search(/عاملين/) < q.t.search(/\d/) ? [2, ...q.n] : [...q.n, 2]) : q.n; if (n.length !== 3 || !q.has(/عكسي|عمال|عامل|حنفي|صنابير|مضخ|طباخين|رسامين|بنائين|آلات|الات/)) return null; const U = (v) => new RegExp(`(?<![\\d.])${v} (?:ايام|يوم|ساعات|ساعه|دقائق|دقيقه|اسابيع)`).test(q.t); const time = n.filter((v) => U(v)); return time.length === 1 && U(n[1]) ? { a: n[0], b: n[1], c: n[2] } : time.length === 1 && U(n[0]) ? { a: n[1], b: n[0], c: n[2] } : time.length ? null : { a: n[0], b: n[1], c: n[2] };
    },
    params: () => [[4, 6, 8], [6, 10, 4], [3, 12, 9], [5, 8, 10], [8, 15, 12], [2, 9, 6], [10, 6, 4], [12, 5, 15], [9, 4, 6], [6, 14, 21]].map(([a, b, c]) => ({ a, b, c })),
    build: ({ a, b, c, who = ['العمال', 'الأيام'] }) => {
      const W = a * b; const wk = who[0] === 'العمال'; const v = W / c; const X = (d) => 1 + 10 * (d / Math.max(b, v)); const Y = (n) => 2.5 * (n / Math.max(a, c)); const R = (y, d, n, col) => ({ t: 'poly', p: [[1, y], [X(d), y], [X(d), y + Y(n)], [1, y + Y(n)]], c: col });
      return mk({ T: wk ? `${dec(a)} عمال في ${dec(b)} أيام، ${dec(c)} في كم؟` : `بسرعة ${dec(a)} في ${dec(b)} ساعات، وبسرعة ${dec(c)}؟`, G: 'الشغل نفسه: نضرب أول، ثم نقسم',
        S: fig('التناسب العكسي', [0, 12, 0, 8], [R(4.4, b, a, 'blue'), { t: 'txt', p: [6, 7.5], s: `${dec(a)} × ${dec(b)} = ${dec(W)}`, c: 'blue', size: 24 }, R(0.6, v, c, 'orange'), { t: 'txt', p: [6, 3.7], s: `${dec(c)} × ${dec(v)} = ${dec(W)}`, c: 'orange', size: 24 }], [{ say: wk ? 'المستطيل هو الشغل كله: عمال في أيام' : 'المستطيل هو الطريق كله: سرعة في زمن', upto: 2 }, { ask: `${c > a ? (wk ? 'زاد' : 'زادت') : (wk ? 'قل' : 'قلت')} ${who[0]}، و${who[1]}؟ 🤔`, say: `نفس المساحة: ${dec(v)} ${wk ? 'أيام' : 'ساعات'}` }]),
        q: `${dec(a)} × ${dec(b)} = ${dec(c)} × ?`, s: [[`${dec(a)} × ${dec(b)} = ${dec(W)}`, wk ? 'الشغل كله' : 'الطريق كله'], [`${dec(W)} ÷ ${dec(c)}`, 'نقسمه على العدد الجديد'], [dec(v), 'الجواب']], v: ev(`${a}*${b}/${c}`, v), a: dec(v), hook: wk ? `${dec(a)} عمال يصبغون المدرسة في ${dec(b)} أيام، وصاروا ${dec(c)} عمال` : `باص يمشي ${dec(a)} كم في الساعة ويوصل في ${dec(b)} ساعات`, table: [[who[0], dec(a), dec(c)], [who[1], dec(b), dec(v)], ['الضرب', dec(W), dec(W)]], back: [`${dec(c)} × ${dec(v)} = ${dec(W)}`, 'نفس الشغل'],
        slip: [dec((b / a) * c), wk ? (c > a ? 'عمال أكثر يخلصون أسرع، ما يصير الأيام تزيد' : 'عمال أقل ياخذون وقت أكثر') : 'أسرع يعني وقت أقل، مو أكثر'], cmp: [['طردي: نقسم ثم نضرب', 'يزيدون مع بعض'], ['عكسي: نضرب ثم نقسم', 'واحد يزيد والثاني يقل']], ck: [wk ? 'وعامل واحد كم يوم يحتاج؟' : 'كم الطريق كله؟', `${a}*${b}`, W, [a + b, b, v]] });
    },
  });
  add({
    id: 'g9-change-ratio', unit: U10, name: 'زيادة أو إنقاص كمية بنسبة', aliases: ['زياده كميه بنسبه معطاه', 'انقاص كميه بنسبه', 'زياده او نقصان الكميه بنسبه معطاه'], ways: ['picture', 'steps', 'example'],
    read: (q) => { const r = ratioOf(q); if (!r || r.length !== 2 || r[0] === r[1] || q.has(/مقياس|قسم|وزع|تشابه/)) return null; const v = without(q, r)[0]; const up = q.has(/زد|زياده|كبر/); if (v === undefined || (!up && !q.has(/انقص|انقاص|نقص|صغر|قلل/))) return null; const [a, b] = [Math.max(...r), Math.min(...r)]; return up ? { v, m: a, n: b } : { v, m: b, n: a }; },
    params: () => [[40, 5, 4], [60, 2, 3], [72, 7, 6], [90, 4, 5], [28, 9, 7], [150, 3, 10], [32, 11, 8], [45, 5, 9], [120, 5, 3], [84, 5, 12]].map(([v, m, n]) => ({ v, m, n })),
    build: ({ v, m, n }) => {
      const x = (v * m) / n; const up = m > n; const M = Math.max(m, n); const bar = (y, k, c) => strip(y, 1.6, k <= 14 ? range(1, k).map(() => [1, '', c]) : [[1, `${k}`, c]], { x1: 1 + (10 * k) / M }); const B1 = bar(3.9, n, 'blue');
      return mk({ T: `${up ? 'نزيد' : 'ننقص'} ${dec(v)} بنسبة ${m}:${n}`, G: 'القديم هو العدد الثاني من النسبة، والجديد الأول',
        S: fig('التغيير بنسبة', [0, 12, 0, 7], [...B1, { t: 'txt', p: [6, 6.2], s: `${dec(v)} = ${n} أجزاء`, c: 'blue' }, ...bar(0.7, m, 'orange'), { t: 'txt', p: [6, 3], s: `${m} أجزاء = ؟`, c: 'orange' }], [{ say: `${dec(v)} مقسومة ${n} أجزاء، كل جزء ${dec(v / n)}`, upto: B1.length + 1 }, { ask: `و${m} أجزاء كم؟ 🤔`, say: `${m} × ${dec(v / n)} = ${dec(x)}` }]),
        q: `${dec(v)} × ${m}/${n}`, s: [[`${dec(v)} ÷ ${n} = ${dec(v / n)}`, 'الجزء الواحد'], [`${dec(v / n)} × ${m}`, 'نضرب في الجديد'], [dec(x), 'الجواب']], v: ev(`${v}*${m}/${n}`, x), a: dec(x), hook: `صورة عرضها ${dec(v)} سم ${up ? 'كبرناها' : 'صغرناها'} بنسبة ${m} إلى ${n}`, back: [`${dec(x)} × ${n}/${m} = ${dec(v)}`, 'نرجع للأصل'], slip: [dec((v * n) / m), up ? 'طلع أصغر، والمطلوب زيادة' : 'طلع أكبر، والمطلوب إنقاص'], ck: ['كم التغير؟', `${v}*${m}/${n}-${v}`, x - v, [x, v / n, v - x]] });
    },
  });

  // ==================================================== 11 factorising
  const U11 = 'التحليل إلى عوامل وحل المعادلات التربيعية';
  const lin = (a, b) => `(${fmtPoly([b, a])})`;
  const brk = (e) => [...e.replace(/\s+/g, '').matchAll(/\(([^()]+)\)(?:\^(\d))?/g)].flatMap((m) => Array(Number(m[2] || 1)).fill(m[1])).map((s) => polyOf(s));
  const grid = (A, B, say) => {
    const cell = (x, y, s, c) => [{ t: 'poly', p: [[x, y], [x + 4, y], [x + 4, y + 2.4], [x, y + 2.4]], c }, { t: 'txt', p: [x + 2, y + 1.2], s, c, size: 26 }];
    return fig('شبكة الضرب', [0, 12, 0, 7.4], [{ t: 'txt', p: [5, 6.7], s: fmtPoly([0, A[1]]), c: 'blue', size: 28 }, { t: 'txt', p: [9, 6.7], s: show(A[0]), c: 'orange', size: 28 }, { t: 'txt', p: [2, 4.8], s: fmtPoly([0, B[1]]), c: 'blue', size: 28 }, { t: 'txt', p: [2, 2.4], s: show(B[0]), c: 'orange', size: 28 }, ...cell(3, 3.6, fmtPoly([0, 0, A[1] * B[1]]), 'blue'), ...cell(7, 3.6, fmtPoly([0, A[0] * B[1]]), 'green'), ...cell(3, 1.2, fmtPoly([0, A[1] * B[0]]), 'green'), ...cell(7, 1.2, show(A[0] * B[0]), 'orange')], [{ say: 'مستطيل: قوس فوق وقوس على الجنب', upto: 4 }, { say: 'أربع قطع: كل واحد في كل واحد', upto: 12 }, { ask: 'وش اللي يتجمع مع بعض؟ 🤔', say: `الخضراء مع بعض: ${say}` }]);
  };
  add({
    id: 'g9-expand-double', unit: U11, name: 'فك أكثر من مجموعتي أقواس', aliases: ['ضرب قوسين', 'فك القوسين', 'مربع كامل', 'فك اكثر من مجموعتي اقواس', 'ضرب ذات الحدين'], ways: ['picture', 'steps', 'example'],
    read: (q) => { const e = q.runs.find((r) => /\(/.test(r) && !/[=<>y/]/.test(r)); if (!e || q.has(/حل |حلل|تحليل|بيان|رسم/)) return null; const s = e.replace(/\s+/g, ''); if (!/^(?:\([^()]+\)(?:\^[23])?\*?){1,3}$/.test(s)) return null; const g = brk(s); if (g.length < 2 || g.length > 3 || g.some((p) => !p || p[2] || p[3] || !p[1])) return null; return { e: s.replace(/\*/g, '').replace(/([+-])/g, (m, c, i) => (s.replace(/\*/g, '')[i - 1] === '(' ? m : ` ${m} `)) }; },
    params: () => ['(x + 2)(x + 3)', '(x - 4)(x + 6)', '(x + 5)^2', '(2x + 1)(x - 3)', '(x - 7)(x - 2)', '(3x - 2)(2x + 5)', '(x - 6)^2', '(x + 9)(x - 9)', '(4x + 3)(x + 1)', '(x + 1)(x + 2)(x + 3)', '(x - 1)(x + 4)(x + 2)'].map((e) => ({ e })),
    build: ({ e }) => {
      const g = brk(e); const [A, B, C] = g; const P = polyOf(e); const a = fmtPoly(P); const m = fmtPoly(polyOf(`(${fmtPoly(A)})*(${fmtPoly(B)})`)); const four = [[0, 0, A[1] * B[1]], [0, A[1] * B[0]], [0, A[0] * B[1]], [A[0] * B[0]]].map((c) => fmtPoly(c)); const join = four.map((t, i) => (i ? (t.startsWith('-') ? ` - ${t.slice(1)}` : ` + ${t}`) : t)).join(''); const bad = C ? fmtPoly([P[0], 0, 0, P[3]]) : fmtPoly([A[0] * B[0], 0, A[1] * B[1]]);
      return mk({ T: `فك ${e}`, G: 'كل واحد في القوس الأول ينضرب في كل واحد في الثاني', S: C ? lines(e, [[e, 'ثلاث أقواس', 'blue'], [`(${m})(${fmtPoly(C)})`, 'نضرب أول قوسين', 'orange'], [a, 'ثم في الثالث', 'red']]) : grid(A, B, a),
        q: e, s: [[e, 'العبارة'], ...(/\^/.test(e) ? [[g.map((p) => `(${fmtPoly(p)})`).join(''), 'المربع يعني القوس في نفسه']] : []), [C ? `(${join})(${fmtPoly(C)})` : join, 'كل حد في كل حد'], ...(C ? [[`(${m})(${fmtPoly(C)})`, 'نجمع المتشابه']] : []), [a, 'الجواب']], v: { task: 'expand', expr: e, expect: a }, a, slip: [`${e} = ${bad}`, 'نسى الحدود اللي في النص'], back: [`${show(evalExpr(e, { x: 1 }))} = ${show(evalExpr(a, { x: 1 }))}`, 'نجرب س = ١ في الاثنين'],
        cmp: C ? undefined : [[`${e} = ${bad}`, 'غلط: ضرب الأول في الأول والثاني في الثاني بس'], [`${e} = ${a}`, 'صح: أربع ضربات']], ck: ['كم الحد الثابت؟', g.map((p) => `(${p[0]})`).join('*'), P[0], [g.reduce((x, p) => x + p[0], 0), -P[0], P[1]]] });
    },
  });
  const sq = (n) => (Number.isInteger(n) && n > 0 && Number.isInteger(Math.sqrt(n)) ? Math.sqrt(n) : null);
  const wantsFactor = (q) => q.has(/حلل|تحليل|عوامل/) && !q.has(/اوليه|اولي |=/);
  /** «مبنى ظله ١٢ وعصا طولها ٢ ظلها ٣ كم ارتفاع المبنى»: the asked thing's own shadow by its name, the other shadow with the known height. */
  const shadows = (q, sh, b) => {
    const m = /(?:ارتفاع|طول) (?:ال)?([ء-ي]+)[^\d]*$/.exec(q.t); const w = m && bone(m[1]); if (!w || w.length < 2) return null; const W = [...q.t.slice(0, m.index).matchAll(/[ء-ي]+|\d+(?:\.\d+)?/g)].map((z) => z[0]); const at = W.findIndex((z) => bone(z) === w); if (at < 0) return null;
    const s = W.findIndex((z, i) => i > at && /^ظل/.test(z)); const before = s < 0 ? W.findIndex((z, i) => i < at && /^(?:و)?ظل/.test(z)) : -1; const from = s >= 0 ? s : before; const n = W.slice(from + 1).find((z) => /^\d/.test(z)); if (from < 0 || !n || !sh.includes(+n)) return null;
    if (s >= 0 && W.slice(at + 1, s).some((z) => /^\d/.test(z))) return null; const a = without({ n: sh }, [+n])[0]; return { a, b, A: +n }; // (a number between its name and the shadow: not clear whose it is)
  };
  const quadRun = (q, eq = false) => { const e = q.runs.find((r) => /x\^2|x\s*\(|\)\s*\(/.test(r) && /=/.test(r) === eq && !/[y<>]/.test(r)); if (!e) return null; if (!eq) { const c = polyOf(e); return c && !c[3] && c[2] && c.every(Number.isInteger) ? { c, e } : null; } const [L, R] = e.split('='); const a = polyOf(L); const b = polyOf(R); if (!a || !b) return null; const c = a.map((v, i) => v - b[i]); return !c[3] && c[2] ? { c, e: e.trim() } : null; };
  add({
    id: 'g9-diff-squares', unit: U11, name: 'الفرق بين مربعين', aliases: ['فرق مربعين', 'فرق بين مربعين'], ways: ['picture', 'steps', 'example'],
    read: (q) => { const r = wantsFactor(q) ? quadRun(q) : null; if (!r) return null; const { c } = r; return c[1] === 0 && c[0] < 0 && sq(c[2]) && sq(-c[0]) ? { a: sq(c[2]), b: sq(-c[0]) } : null; },
    params: () => [[1, 3], [1, 5], [2, 3], [1, 7], [3, 4], [1, 10], [5, 2], [1, 12], [4, 9], [2, 11]].map(([a, b]) => ({ a, b })),
    build: ({ a, b }) => {
      const e = fmtPoly([-b * b, 0, a * a]); const X = fmtPoly([0, a]); const A = `(${X} - ${b})(${X} + ${b})`;
      return mk({ T: `حلل ${e}`, G: 'مربع ناقص مربع = الفرق في المجموع',
        S: fig('الفرق بين مربعين', [0, 14, 0, 8], [{ t: 'poly', p: [[0.8, 1], [6, 1], [6, 6.2], [0.8, 6.2]], c: 'blue' }, { t: 'txt', p: [2.6, 4], s: a === 1 ? 'x^2' : `(${X})^2`, c: 'blue', size: 26 }, { t: 'poly', p: [[4.2, 1], [6, 1], [6, 2.8], [4.2, 2.8]], c: 'red', dash: true }, { t: 'txt', p: [5.1, 1.9], s: `${b}^2`, c: 'red', size: 20 }, { t: 'poly', p: [[8, 2.6], [13.4, 2.6], [13.4, 4.9], [8, 4.9]], c: 'green' }, { t: 'txt', p: [10.7, 5.6], s: `${X} + ${b}`, c: 'green', size: 24 }, { t: 'txt', p: [10.7, 3.75], s: `${X} - ${b}`, c: 'green', size: 24 }], [{ say: 'مربع كبير', upto: 2 }, { say: 'نقص منه مربع صغير', upto: 4 }, { ask: 'لو قصينا الباقي ورصيناه؟ 🤔', say: `يصير مستطيل: ${A}` }]),
        q: e, s: [[e, 'العبارة'], [`(${X})^2 - ${b}^2`, 'كل واحد مربع'], [A, 'الفرق في المجموع']], v: { task: 'factor', expr: e, expect: A }, a: A, back: [`${A} = ${e}`, 'نفك ونتأكد: الحدود الوسطى راحت'], slip: [`(${X} - ${b})^2`, 'هذا يطلع فيه حد وسط'], cmp: [[`(${X} - ${b})^2 = ${fmtPoly([b * b, -2 * a * b, a * a])}`, 'مربع الفرق'], [`${A} = ${e}`, 'الفرق بين مربعين']], ck: [`حل ${e} = 0: الجذر الموجب؟`, `${b}/${a}`, b / a, [-b / a, b * b, a * b + 1]] });
    },
  });
  const split = (s, p) => { for (let i = 1; i <= Math.abs(p); i += 1) if (p % i === 0) for (const [m, n] of [[i, p / i], [-i, -p / i]]) if (m + n === s) return Math.abs(m) <= Math.abs(n) ? [m, n] : [n, m]; return null; };
  const pairsTable = (b, c) => { const L = []; for (let i = 1; i * i <= Math.abs(c); i += 1) if (c % i === 0) for (const [m, n] of [[i, c / i], [-i, -c / i]]) L.push([m, n]); const [m, n] = split(b, c); const other = L.filter(([x, y]) => !(x === m && y === n) && !(x === n && y === m)).slice(0, 3); return [['العددين', 'ضربهم', 'مجموعهم'], ...[...other, [m, n]].map(([x, y]) => [`${show(x)}، ${show(y)}`, show(x * y), show(x + y)])]; };
  add({
    id: 'g9-factor-quad', unit: U11, name: 'تحليل العبارة التربيعية', aliases: ['التحليل الي عوامل', 'تحليل التربيعيه', 'التحليل الى عوامل', 'عددين ضربهم ومجموعهم'], ways: ['table', 'picture', 'reverse'],
    read: (q) => { const r = wantsFactor(q) ? quadRun(q) : null; if (!r) return null; const { c } = r; return c[2] === 1 && c[1] && c[0] && split(c[1], c[0]) ? { b: c[1], c: c[0] } : null; },
    params: () => [[7, 12], [-5, 6], [2, -15], [-3, -10], [9, 20], [-8, 16], [1, -12], [-11, 24], [10, 25], [4, -21], [-2, -8], [13, 42]].map(([b, c]) => ({ b, c })),
    build: ({ b, c }) => {
      const [m, n] = split(b, c); const e = fmtPoly([c, b, 1]); const A = m === n ? `(x ${sgn(m)})^2` : `(x ${sgn(m)})(x ${sgn(n)})`; const T = pairsTable(b, c);
      return mk({ T: `حلل ${e}`, G: 'عددين ضربهم الحد الثابت ومجموعهم معامل س',
        S: m > 0 && n > 0 && n <= 6 ? { kind: 'tiles', data: { mode: 'factor', p: m, q: n } } : fig('ندور على العددين', [0, 12, 0, 8], [{ t: 'txt', p: [6, 7.2], s: e, c: 'blue', size: 30 }, { t: 'table', p: [1.5, 6.2], w: 9, h: 4.2, rows: T }, { t: 'txt', p: [6, 0.9], s: A, c: 'red', size: 30 }], [{ say: `نبي عددين ضربهم ${show(c)}`, upto: 1 }, { ask: `وأي زوج مجموعه ${show(b)}؟ 🤔`, say: `${show(m)} و ${show(n)}`, upto: 2 }, { say: 'كل واحد يروح لقوس' }]),
        q: e, s: [[e, 'العبارة'], [`${neg(m)} × ${neg(n)} = ${show(c)}، ${neg(m)} + ${neg(n)} = ${show(b)}`, 'ندور على العددين'], [A, 'كل عدد في قوس']], v: [{ task: 'factor', expr: e, expect: A }, ev(`(${m})*(${n})`, c)], a: A, table: T, back: [`${A} = ${e}`, 'نفك ونتأكد'], slip: [`(x ${sgn(-m)})(x ${sgn(-n)})`, 'الإشارات انقلبت: جرب مجموعهم'], ck: ['كم مجموع العددين؟', `(${m})+(${n})`, b, [c, -b, m * n + b]] });
    },
  });
  add({
    id: 'g9-factor-a', unit: U11, name: 'تحليل التربيعية ومعامل س² غير ١', aliases: ['التحليل بالتجميع', 'تحليل ا س تربيع', 'معامل س تربيع اكبر من واحد'], ways: ['steps', 'picture', 'reverse'],
    read: (q) => { const r = wantsFactor(q) ? quadRun(q) : null; if (!r) return null; const { c } = r; if (c[2] < 2 || !c[1] || !c[0]) return null; return split(c[1], c[2] * c[0]) && c.filter(Boolean).reduce((x, y) => gcd(x, y)) === 1 ? { a: c[2], b: c[1], c: c[0] } : null; },
    params: () => [[2, 7, 3], [3, -10, 8], [2, 5, -12], [6, 11, 3], [5, -13, -6], [4, 4, -15], [3, 14, 8], [2, -9, 9], [6, -1, -2], [8, 10, 3]].map(([a, b, c]) => ({ a, b, c })),
    build: ({ a, b, c }) => {
      const [m, n] = split(b, a * c); const e = fmtPoly([c, b, a]); const g1 = gcd(a, m); const X = [m / g1, a / g1]; const g2 = n / X[1]; const F1 = `(${fmtPoly(X)})`; const A = `${F1}(${fmtPoly([g2, g1])})`;
      return mk({ T: `حلل ${e}`, G: 'نقسم الحد الأوسط حدين، ثم نجمع كل اثنين', S: grid(X, [g2, g1], A), q: e,
        s: [[`${a} × ${neg(c)} = ${a * c}`, 'نضرب الأول في الأخير'], [`${neg(m)} × ${neg(n)} = ${a * c}، ${neg(m)} + ${neg(n)} = ${b}`, 'عددين ضربهم كذا ومجموعهم الأوسط'], [`${fmtPoly([0, m, a])} ${n < 0 ? '-' : '+'} ${fmtPoly([0, Math.abs(n)])} ${sgn(c)}`, 'نقسم الأوسط'], [`${fmtPoly([0, g1])}${F1} ${g2 < 0 ? '-' : '+'} ${Math.abs(g2) === 1 ? '' : Math.abs(g2)}${F1}`, 'عامل مشترك من كل اثنين'], [A, 'القوس صار مشترك']],
        v: { task: 'factor', expr: e, expect: A }, a: A, back: [`${A} = ${e}`, 'نفك ونتأكد'], slip: [`(x ${sgn(m)})(x ${sgn(n)})`, `نسى معامل س تربيع ${a}`], ck: [`كم ${a} × ${neg(c)}؟`, `${a}*(${c})`, a * c, [a + c, -a * c, b]] });
    },
  });
  const parab = (T, c, marks, beats) => { const h1 = -c[1] / (2 * c[2]); const f = (x) => c[2] * x * x + c[1] * x + c[0]; const w = Math.max(2.5, ...marks.map((m) => Math.abs(m[0] - h1) + 1.2)); return fig(T, frame([[Math.min(h1 - w, -0.4), 0], [Math.max(h1 + w, 0.4), 0], [h1, f(h1)], [h1, f(h1 + w)]]), [curve(f, h1 - w, h1 + w), ...marks.map(([x, y]) => ({ t: 'pt', p: [x, y], s: show(x), c: 'red', dy: c[2] > 0 ? -24 : 26 }))], beats, { x: 'س', y: 'ص' }); };
  const denOf = (r) => { for (let k = 1; k <= 60; k += 1) if (Math.abs(Math.round(r * k) / k - r) < 1e-7) return k; return 1; };
  const factorOf = (r) => { const d = denOf(r); const n = Math.round(r * d); return d === 1 && !n ? 'x' : lin(d, -n); };
  add({
    id: 'g9-solve-quad', unit: U11, name: 'حل المعادلة التربيعية بالتحليل', aliases: ['حل المعادلات التربيعيه', 'المعادله التربيعيه', 'المعادلات التربيعيه', 'الجذور', 'خاصيه الضرب الصفري'], ways: ['steps', 'picture', 'reverse'],
    read: (q) => { if (q.has(/بيانيا|رسم|بالقانون|الصيغه|اكمال|مربع كامل|القانون العام|د\(|مميز|(?:كم|عدد) (?:عدد )?(?:ال)?(?:حل|حلول|جذور)(?:ها)?(?=\s|$)/)) return null; const cut = q.has(/يقطع|تقاطع|قطع/) && q.has(/محور (?:ال)?(?:سينات|x)(?=\s|$)|السينات/) ? q.runs.find((z) => /^y\s*=.*x\^2/.test(z) || (/x\^2/.test(z) && !/[=<>y]/.test(z))) : null; if (cut) { const c = polyOf(cut.split('=').at(-1).trim()); if (!c || c[3] || !c.every(Number.isInteger)) return null; const D0 = c[1] * c[1] - 4 * c[2] * c[0]; return D0 >= 0 && Number.isInteger(Math.sqrt(D0)) ? { c: c.slice(0, 3), src: `${fmtPoly(c.slice(0, 3))} = 0`, cut: true } : null; } const r = quadRun(q, true); if (!r || !r.c.every(Number.isInteger)) return null; const g = r.c.filter(Boolean).reduce((x, y) => gcd(x, y)) * Math.sign(r.c[2]); const c = r.c.slice(0, 3).map((v) => v / g || 0); const D = c[1] * c[1] - 4 * c[2] * c[0]; return D >= 0 && Number.isInteger(Math.sqrt(D)) ? { c, ...(g !== 1 || !/=\s*0$/.test(r.e) || /\(/.test(r.e) ? { src: r.e } : {}) } : null; },
    params: () => [[6, -5, 1], [12, 7, 1], [-10, -3, 1], [0, -6, 1], [-16, 0, 1], [9, -6, 1], [-3, 5, 2], [-24, 2, 1], [0, 8, 1], [4, -8, 3], [-25, 0, 4], [35, -12, 1]].map((c) => ({ c })),
    build: ({ c, src, cut }) => {
      const R = rootsOf(c); const e = `${fmtPoly(c)} = 0`; const [r1, r3] = R.length === 2 ? R : [R[0], R[0]]; const F = [factorOf(r1), factorOf(r3)].sort((a, b) => a.length - b.length).join(''); const Z = R.length === 1 ? `x = ${show(r1)}` : `x = ${show(r1)} أو x = ${show(r3)}`;
      return mk({ T: cut ? `وين يقطع y = ${fmtPoly(c)} محور السينات؟` : `حل ${src || e}`, G: 'نحلل، وكل قوس نساويه بالصفر', S: parab('وين يقطع محور السينات؟', c, R.map((r) => [r, 0]), [{ say: 'المنحنى حق المعادلة', upto: 1 }, { ask: 'وين يلمس محور السينات؟ 🤔', say: `الجذور: ${R.map(show).join(' و ')}` }]),
        q: src || e, s: [[src || e, cut ? 'عند محور السينات ص = ٠' : 'المعادلة'], ...(src && !cut ? [[e, 'نرتبها ونخلي طرف صفر']] : []), [`${F} = 0`, 'نحلل'], [R.length === 1 ? `${factorOf(r1).replace(/[()]/g, '')} = 0` : `${factorOf(r1).replace(/[()]/g, '')} = 0 أو ${factorOf(r3).replace(/[()]/g, '')} = 0`, 'ضربهم صفر: واحد منهم صفر'], [Z, 'الحل']], v: { task: 'solve', expr: src || e, expect: R }, a: Z, back: [`${plug(fmtPoly(c), { x: r3 }).replace(/\*/g, ' × ')} = 0`, 'نعوض ونتأكد'],
        slip: [`x = ${show(-r1)}${R.length > 1 ? ` أو x = ${show(-r3)}` : ''}`, 'القوس نساويه بالصفر، فتنقلب الإشارة'], ck: ['كم مجموع الجذرين؟', `-(${c[1]})/${c[2]}`, -c[1] / c[2], [c[1] / c[2], c[0], r1 * r3 + 1]] });
    },
  });
  add({
    id: 'g9-quad-problem', unit: U11, name: 'مسائل على المعادلات التربيعية', aliases: ['مسائل تطبيقيه', 'مسائل المعادله التربيعيه', 'مستطيل مساحته معلومه'], ways: ['story', 'steps', 'reverse'],
    read: (q) => { if (q.has(/مستطيل/) && q.has(/مساح/) && q.has(/يزيد|اطول|اكبر/) && q.n.length === 2) { const A = q.after(/مساحته|مساحه (?:ال)?مستطيل|المساحه/) ?? Math.max(...q.n); const d = without(q, [A])[0]; return Number.isInteger(Math.sqrt(d * d + 4 * A)) ? { k: 'rect', d, A, ...(q.has(/محيط/) ? { per: true } : {}) } : null; } return q.has(/متتالي/) && q.has(/ضرب/) && q.n.length === 1 && Number.isInteger(Math.sqrt(1 + 4 * q.n[0])) ? { k: 'con', d: 1, A: q.n[0] } : null; },
    params: () => [['rect', 3, 40], ['con', 1, 56], ['rect', 5, 24], ['rect', 2, 63], ['con', 1, 132], ['rect', 7, 60], ['con', 1, 72], ['rect', 4, 96], ['con', 1, 210], ['rect', 6, 55]].map(([k, d, A]) => ({ k, d, A })),
    build: ({ k, d, A, per }) => {
      const x = (-d + Math.sqrt(d * d + 4 * A)) / 2; const e = `x^2 + ${d === 1 ? '' : d}x - ${A} = 0`; const rect = k === 'rect'; const w = rect ? `مستطيل طوله يزيد عن عرضه ${d} ومساحته ${A}` : `عددين متتاليين حاصل ضربهم ${A}`;
      return mk({ T: per ? `${w}: كم محيطه؟` : w, G: 'نسمي الأصغر س، ونكتب معادلة تربيعية', S: fig(rect ? 'المستطيل' : 'العددين', [0, 12, 0, 8], [{ t: 'poly', p: [[2, 1.6], [10, 1.6], [10, 6], [2, 6]], c: 'blue' }, { t: 'txt', p: [1, 3.8], s: 'x', c: 'red', size: 28 }, { t: 'txt', p: [6, 0.8], s: `x + ${d}`, c: 'orange', size: 28 }, { t: 'txt', p: [6, 3.8], s: `${A}`, c: 'blue', size: 32 }], [{ say: 'نرسم مستطيل: الضرب هو المساحة', upto: 2 }, { ask: 'لو العرض س، الطول كم؟ 🤔', say: `س + ${d}، والمساحة ${A}` }]),
        q: w, s: [[`x(x + ${d}) = ${A}`, rect ? 'العرض في الطول' : 'الأول في الثاني'], [e, 'نفك ونخلي طرف صفر'], [`(x - ${x})(x + ${x + d}) = 0`, 'نحلل'], [`x = ${x} أو x = ${-(x + d)}`, 'الحلين'], [`${x} و ${x + d}`, rect ? 'السالب ما يصلح للطول' : 'الموجبين'], per ? [`2 × (${x} + ${x + d}) = ${2 * (2 * x + d)}`, 'المحيط'] : null], v: { task: 'solve', expr: e, expect: [-(x + d), x] }, a: per ? `المحيط ${2 * (2 * x + d)} (${x} و ${x + d})` : `${x} و ${x + d}`, hook: rect ? `حوش بيت طوله يزيد عن عرضه ${d} متر ومساحته ${A}` : w, back: [`${x} × ${x + d} = ${A}`, 'نضربهم ونتأكد'],
        slip: [`x = ${-(x + d)}`, rect ? 'الطول ما يصير سالب' : 'هذا حل، بس الموجبين المطلوبين هنا'], ck: [rect ? 'كم محيط المستطيل؟' : 'كم مجموعهم؟', rect ? `2*(${x}+${x + d})` : `${x}+${x + d}`, rect ? 2 * (2 * x + d) : 2 * x + d, [A, x, x + d]] });
    },
  });

  // ==================================================== 12 congruence and similarity
  const U12 = 'التطابق والتشابه';
  const tri = (x, y, s) => [[x, y], [x + 5 * s, y], [x + 1.6 * s, y + 3.4 * s]];
  const CG = { sss: ['ثلاثة أضلاع', 'ض.ض.ض', true], sas: ['ضلعين والزاوية المحصورة بينهم', 'ض.ز.ض', true], asa: ['زاويتين وضلع مناظر', 'ز.ض.ز', true], rhs: ['قائم الزاوية: الوتر وضلع', 'و.ق.ض', true], aaa: ['ثلاث زوايا بس', 'تشابه مو تطابق', false] };
  add({
    id: 'g9-congruent', unit: U12, name: 'تطابق المثلثات', aliases: ['المثلثات المتطابقه', 'حالات التطابق', 'التطابق', 'المثلثان المتطابقان'], ways: ['hands', 'compare', 'question'],
    read: (q) => {
      if (!q.has(/تطابق|متطابق/) || q.has(/متطابق (?:الضلعين|الاضلاع)|تماثل/)) return null; const n = q.n.filter((v) => v > 0);
      if (q.has(/وتر/)) return n.length === 2 && n[0] !== n[1] ? { k: 'rhs', a: Math.min(...n), c: Math.max(...n), b: Math.sqrt(Math.max(...n) ** 2 - Math.min(...n) ** 2) } : { k: 'rhs', a: 6, b: 8, c: 10 }; if (q.has(/ثلاث\S* زوايا|3 زوايا|زواياهم? متساوي/)) return { k: 'aaa', a: 50, b: 60, c: 70 };
      if (q.has(/ثلاث\S* اضلاع|3 اضلاع|اضلاع\S* (?:ال)?(?:ثلاث|3)/)) return { k: 'sss', a: 5, b: 6, c: 7 }; if (q.has(/زاويتين|زاويتان/)) return { k: 'asa', a: 40, b: 65, c: 8 }; return q.has(/ضلعين|ضلعان/) && q.has(/زاوي/) ? { k: 'sas', a: 5, b: 7, c: 50 } : null;
    },
    params: () => [['sss', 5, 6, 7], ['sas', 5, 7, 50], ['asa', 40, 65, 8], ['rhs', 6, 8, 10], ['aaa', 50, 60, 70], ['sss', 4, 8, 9], ['rhs', 5, 12, 13], ['asa', 30, 100, 6], ['sas', 9, 4, 80], ['rhs', 9, 12, 15]].map(([k, a, b, c]) => ({ k, a, b, c })),
    build: ({ k, a, b, c }) => {
      const [w, s, ok] = CG[k]; const R = (T) => (k === 'rhs' ? [T[0], T[1], [T[0][0], T[2][1]]] : T); const A = R(tri(0.8, 2, 1)); const B = R(tri(7.6, 2, k === 'aaa' ? 0.72 : 1)); const tk = (p, q, n) => ({ t: 'tick', p: [p, q], n, c: 'red' });
      const mark = (T) => (k === 'sss' ? [tk(T[0], T[1], 1), tk(T[1], T[2], 2), tk(T[2], T[0], 3)] : k === 'sas' ? [tk(T[0], T[1], 1), { t: 'ang', p: T[0], a: T[1], b: T[2], s: `${c}°`, c: 'red' }, tk(T[0], T[2], 2)] : k === 'asa' ? [{ t: 'ang', p: T[0], a: T[1], b: T[2], s: `${a}°`, c: 'red' }, tk(T[0], T[1], 1), { t: 'ang', p: T[1], a: T[2], b: T[0], s: `${b}°`, c: 'red' }] : k === 'aaa' ? [0, 1, 2].map((i) => ({ t: 'ang', p: T[i], a: T[(i + 1) % 3], b: T[(i + 2) % 3], c: 'red', r: 22 })) : [{ t: 'ang', p: T[0], a: T[1], b: T[2], right: true, c: 'red' }, tk(T[1], T[2], 2), tk(T[0], T[2], 1)]);
      const [x, vv] = k === 'sss' ? [a + b + c, `${a}+${b}+${c}`] : k === 'rhs' ? [b, `sqrt(${c}^2-${a}^2)`] : k === 'sas' ? [a + b, `${a}+${b}`] : [180 - a - b, `180-${a}-${b}`];
      return mk({ T: `${w}: ${k === 'rhs' ? `وتر ${c} وضلع ${a}` : k === 'sas' ? `${a}، ${b}، ${c}°` : k === 'sss' ? `${a}، ${b}، ${c}` : `${a}°، ${b}°`}`, G: ok ? `هذا يكفي للتطابق: ${s}` : 'نفس الزوايا يعني نفس الشكل، والحجم ممكن يختلف',
        S: fig(s, [0, 13.4, 0.6, 6.4], [{ t: 'poly', p: A, c: 'blue' }, { t: 'poly', p: B, c: 'orange' }, ...mark(A), ...mark(B)], [{ say: 'مثلثين جنب بعض', upto: 2 }, { say: `العلامات تقول وش المتساوي: ${w}`, upto: 8 }, { ask: 'متطابقين ولا لا؟ 🤔', say: ok ? `نعم: ${s}` : 'لا، متشابهين بس' }]),
        q: w, s: [[w, 'المعطى'], [ok ? s : 'نفس الزوايا وأحجام مختلفة', ok ? 'حالة تطابق' : 'مو حالة تطابق'], ...(k === 'rhs' ? [[`√(${c}^2 - ${a}^2) = ${show(b)}`, 'والضلع الثالث نفسه في الاثنين']] : k === 'asa' || k === 'aaa' ? [[`180 - ${a} - ${b} = ${x}°`, 'والزاوية الثالثة نفسها']] : []), [ok ? 'المثلثين متطابقين' : 'المثلثين متشابهين فقط', 'الجواب']], v: ev(vv, x), a: ok ? `نعم، ${s}` : 'لا، متشابهين بس', stage: 'كل طالبين يقصون مثلث من ورق بنفس القياسات ويحطون واحد فوق الثاني',
        slip: [ok ? 'ما نقدر نعرف، ناقص معلومات' : 'متطابقين لأن الزوايا متساوية', ok ? 'ثلاث معلومات من هالنوع تكفي' : 'كبر الصورة: نفس الزوايا وحجم ثاني'], cmp: [['ض.ض.ض، ض.ز.ض، ز.ض.ز، و.ق.ض', 'تكفي للتطابق'], ['ز.ز.ز', 'تشابه بس']], ck: [k === 'sss' ? 'كم محيط المثلث الثاني؟' : k === 'rhs' ? 'كم الضلع الثالث في المثلث الثاني؟' : k === 'sas' ? 'كم مجموع الضلعين المعروفين في الثاني؟' : 'كم الزاوية الثالثة في المثلث الثاني؟', vv, x, [x + 10, a, x + 4]] });
    },
  });
  add({
    id: 'g9-similar', unit: U12, name: 'تشابه المثلثات', aliases: ['المثلثات المتشابهه', 'التشابه', 'المثلثان المتشابهان', 'ايجاد ضلع بالتشابه', 'معامل التشابه'], ways: ['picture', 'steps', 'story'],
    read: (q) => { if (q.n.length !== 3 || !q.n.every((v) => v > 0) || q.has(/مساح|حجم|:/)) return null; if (q.has(/متشابه|تشابه/)) return { a: q.n[0], b: q.n[1], A: q.n[2] }; const sh = [...q.t.matchAll(/ظل(?:ه|ها|هم)?(?: (?!كم)[ء-ي]+){0,2} (\d+(?:\.\d+)?)/g)].map((m) => +m[1]); const hs = without(q, sh); return sh.length === 2 && hs.length === 1 && q.has(/كم (?:هو |يكون )?(?:ال)?(?:ارتفاع|طول)|(?:اوجد|احسب|ما) (?:ال)?(?:ارتفاع|طول)/) && !q.has(/زاوي/) ? shadows(q, sh, hs[0]) : null; },
    params: () => [[4, 6, 10], [3, 5, 9], [8, 12, 6], [5, 7, 15], [6, 9, 8], [2.5, 4, 10], [12, 9, 4], [7, 10, 21], [4, 3, 14], [9, 15, 12]].map(([a, b, A]) => ({ a, b, A })),
    build: ({ a, b, A }) => {
      const k = A / a; const x = b * k; const P = tri(0.8, 1.6, k > 1 ? 0.62 : 1); const Q = tri(7, 1.6, k > 1 ? 1 : 0.62);
      return mk({ T: `مثلثين متشابهين: ${dec(a)}، ${dec(b)} و ${dec(A)}، ؟`, G: 'كل ضلع ينضرب في نفس المعامل',
        S: fig('مثلثين متشابهين', [0, 13, 0.4, 5.6], [{ t: 'poly', p: P, c: 'blue' }, { t: 'poly', p: Q, c: 'orange' }, { t: 'seg', p: [P[0], P[1]], c: 'blue', s: dec(a) }, { t: 'seg', p: [P[1], P[2]], c: 'blue', s: dec(b), side: -1 }, { t: 'seg', p: [Q[0], Q[1]], c: 'orange', s: dec(A) }, { t: 'seg', p: [Q[1], Q[2]], c: 'red', s: 'x', side: -1 }], [{ say: 'نفس الشكل، حجم مختلف', upto: 2 }, { say: `الضلع ${dec(a)} صار ${dec(A)}: المعامل ${show(k)}`, upto: 5 }, { ask: `والضلع ${dec(b)} كم يصير؟ 🤔`, say: `${dec(b)} × ${show(k)} = ${dec(x)}` }]),
        q: `${dec(a)}/${dec(A)} = ${dec(b)}/x`, s: [[`${dec(A)} ÷ ${dec(a)} = ${show(k)}`, 'معامل التشابه من الضلعين المتناظرين'], [`x = ${dec(b)} × ${show(k)}`, 'نفس المعامل للضلع الثاني'], [`x = ${dec(x)}`, 'الجواب']], v: ev(`${b}*${A}/${a}`, x), a: `x = ${dec(x)}`, hook: `ظل عصا طولها ${dec(b)} متر هو ${dec(a)} متر، وظل النخلة ${dec(A)} متر: كم طول النخلة؟`, back: [`${dec(x)} ÷ ${dec(b)} = ${show(k)}`, 'نفس المعامل'], slip: [`x = ${dec(b + A - a)}`, 'التشابه ضرب في معامل، مو جمع فرق'], ck: ['كم معامل التشابه؟', `${A}/${a}`, k, [A - a, a / A, k + 1]] });
    },
  });
  add({
    id: 'g9-similar-area-volume', knows: /سطح|اسطوان|هرم|مخروط|منشور|كره|محيط/, unit: U12, name: 'التشابه والمساحة والحجم', aliases: ['نسبه المساحات', 'نسبه الحجوم', 'تطبيقات على التشابه', 'مساحه الاشكال المتشابهه', 'حجم المجسمات المتشابهه'], ways: ['picture', 'compare', 'steps'],
    read: (q) => { if (!q.has(/متشابه|تشابه/) || !q.has(/مساح|حجم/)) return null; let r = ratioOf(q); const one = !r && q.n.length === 2 ? q.after(/معامل (?:ال)?(?:تشابه|تكبير|تصغير)/) : null; if (one && one !== 1) r = [1, one]; if (!r && q.n.length === 3) { const at = q.after(/(?:ال)?مساح\S*(?: السطحيه)?|(?:ال)?حجم\S*/); const L = at === null ? [] : without(q, [at]); r = L.length === 2 && L[0] !== L[1] && !q.has(/زاوي|نسبه/) ? L : null; } if (!r || r.length !== 2) return null; const V = (one ? without(q, [one]) : without(q, r))[0]; if (V === undefined) return null; const [s, b] = [Math.min(...r), Math.max(...r)]; const big = new RegExp(`(?:كبير|اكبر|كبري)\\S*\\s*(?:=|هي|هو)?\\s*${V}`).test(q.t) || /كم [^\d]*(?:صغير|اصغر|صغري)/.test(q.t); return { p: big ? b : s, q: big ? s : b, V, d: q.has(/حجم/) ? 3 : 2 }; },
    params: () => [[2, 3, 20, 2], [1, 2, 7, 3], [3, 5, 27, 2], [2, 3, 16, 3], [1, 4, 5, 2], [3, 2, 54, 3], [5, 2, 100, 2], [1, 3, 4, 3], [4, 5, 48, 2], [5, 3, 250, 3]].map(([p, q, V, d]) => ({ p, q, V, d })),
    build: ({ p, q, V, d }) => {
      const x = V * (q / p) ** d; const nm = d === 2 ? 'المساحة' : 'الحجم'; const M = Math.max(p, q); const s1 = 1 + (2.4 * p) / M; const s2 = 1 + (2.4 * q) / M;
      const sqr = (x0, s, c) => [{ t: 'poly', p: [[x0, 1.4], [x0 + s, 1.4], [x0 + s, 1.4 + s], [x0, 1.4 + s]], c }, ...(d === 3 ? [{ t: 'poly', p: [[x0, 1.4 + s], [x0 + s * 0.35, 1.4 + s * 1.3], [x0 + s * 1.35, 1.4 + s * 1.3], [x0 + s, 1.4 + s]], c }, { t: 'poly', p: [[x0 + s, 1.4], [x0 + s * 1.35, 1.4 + s * 0.3], [x0 + s * 1.35, 1.4 + s * 1.3], [x0 + s, 1.4 + s]], c }] : [])]; const L = sqr(1, s1, 'blue'); const R = sqr(7, s2, 'orange');
      return mk({ T: `نسبة الأطوال ${p}:${q}، ${nm} ${dec(V)}`, G: d === 2 ? 'المساحة تكبر بمربع المعامل' : 'الحجم يكبر بمكعب المعامل',
        S: fig('شكلين متشابهين', [0, 13, 0, 6.4], [...L, { t: 'txt', p: [1 + s1 / 2, 0.8], s: String(p), c: 'blue' }, ...R, { t: 'txt', p: [7 + s2 / 2, 0.8], s: String(q), c: 'orange' }, { t: 'txt', p: [1 + s1 / 2, 1.4 + s1 / 2], s: dec(V), c: 'blue' }, { t: 'txt', p: [7 + s2 / 2, 1.4 + s2 / 2], s: dec(x), c: 'red' }], [{ say: `الأطوال بنسبة ${p} إلى ${q}`, upto: L.length + R.length + 2 }, { ask: `و${nm} بأي نسبة؟ 🤔`, say: `بنسبة ${p ** d} إلى ${q ** d}` }]),
        q: `${dec(V)}, ${p}:${q}`, s: [[`المعامل = ${q}/${p}`, 'الثاني على الأول'], [`(${q}/${p})^${d} = ${q ** d}/${p ** d}`, d === 2 ? 'للمساحة نربع' : 'للحجم نكعب'], [`${dec(V)} × ${q ** d}/${p ** d}`, 'نضرب'], [dec(x), nm]], v: ev(`${V}*(${q}/${p})^${d}`, x), a: dec(x), hook: d === 3 ? 'دلة صغيرة ودلة كبيرة بنفس الشكل: لو طولها الضعف، قهوتها كم مرة؟' : 'سجادتين بنفس الشكل: لو الطول الضعف، المساحة كم مرة؟',
        slip: [dec((V * q) / p), d === 2 ? 'نسى التربيع: المساحة بعدين' : 'نسى التكعيب: الحجم ثلاثة أبعاد'], cmp: [['الأطوال × المعامل', 'بعد واحد'], ['المساحة × المعامل^2، الحجم × المعامل^3', 'بعدين وثلاثة']], ck: ['لو المعامل ٣، المساحة تكبر كم مرة؟', '3^2', 9, [3, 27, 6]] });
    },
  });

  // ==================================================== 13 time and rates
  const U13 = 'الزمن والمعدلات';
  const hm = (t) => { const m = ((Math.round(t) % 1440) + 1440) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
  const dur = (m) => { const H = Math.floor(m / 60 + 1e-9); const M = Math.round(m - H * 60); return [H ? (H === 1 ? 'ساعة' : H === 2 ? 'ساعتين' : `${H} ${H <= 10 ? 'ساعات' : 'ساعة'}`) : '', M ? `${M} دقيقة` : ''].filter(Boolean).join(' و'); };
  add({
    id: 'g9-time', unit: U13, name: 'الزمن', aliases: ['حساب الزمن', 'الوقت', 'جداول المواعيد', 'المده الزمنيه'], ways: ['picture', 'story', 'steps'],
    read: (q) => {
      const T = [...q.t.matchAll(/(\d{1,2}) : (\d{2})(?!\d)/g)].map((m) => +m[1] * 60 + +m[2]).filter((v) => v < 1440); if (T.length === 2) return { a: T[0], b: T[1] > T[0] ? T[1] : T[1] + (T[1] + 720 > T[0] && T[1] < 780 && T[0] < 780 ? 720 : 1440) }; if (T.length !== 1 || !q.has(/بعد|استغرق|مده|دقيقه|ساعه|ساعات|ساعتين|وصل|يوصل/)) return null;
      const H = q.has(/ساعتين/) ? 2 : q.before(/ساعات|ساعه/) ?? (q.has(/ساعه/) && !q.has(/الساعه/) ? 1 : 0); const M = q.before(/دقيقه|دقائق/) ?? (q.has(/وربع/) ? 15 : q.has(/ونص/) ? 30 : 0); return H * 60 + M ? { a: T[0], d: H * 60 + M } : null;
    },
    params: () => [[525, 680], [580, 715], [430, 790], [855, 1000], [370, 505], [1125, 1290], [475, 900], [700, 815], [605, 757], [1310, 1475]].map(([a, b]) => ({ a, b })),
    build: ({ a, b, d }) => {
      const plus = d !== undefined; const D = plus ? d : b - a; const e = a + D; const next = Math.ceil((a + 1) / 60) * 60; const last = Math.floor(e / 60) * 60; const whole = a % 60 === 0; const hops = next > last || next >= e ? [[a, e]] : [...(whole ? [] : [[a, next]]), ...(last > (whole ? a : next) ? [[whole ? a : next, last]] : []), ...(e > last ? [[last, e]] : [])]; const X = (t) => 1 + (10 * (t - a)) / D; const stops = [a, ...hops.map((z) => z[1])];
      return mk({ T: plus ? `${hm(a)} وبعد ${dur(D)}` : `من ${hm(a)} إلى ${hm(e)}`, G: 'نقفز للساعة الكاملة أول، ثم الساعات، ثم الباقي',
        S: fig('خط الزمن', [0, 12, 0, 6], [{ t: 'seg', p: [[0.6, 2.2], [11.4, 2.2]], c: 'ink' }, ...stops.map((t, i) => ({ t: 'pt', p: [X(t), 2.2], s: hm(t), c: i === 0 ? 'blue' : i === stops.length - 1 ? 'red' : 'green', dy: i % 2 ? 58 : 30 })), ...hops.map(([p, z]) => ({ t: 'hop', x0: X(p), x1: X(z), y: 2.5, c: 'orange', s: z - p >= 60 && (z - p) % 60 === 0 ? `${(z - p) / 60} س` : `${z - p} د` }))], [{ say: `نبدأ من ${hm(a)}`, upto: 2 }, { ask: plus ? 'وين نوصل؟ 🤔' : 'كم المدة؟ 🤔', say: plus ? `نوصل ${hm(e)}` : dur(D) }]),
        q: plus ? `${hm(a)} + ${dur(D)}` : `${hm(a)} → ${hm(e)}`, s: [...hops.map(([p, z], i) => [`${hm(p)} إلى ${hm(z)} = ${z - p} دقيقة`, i === 0 && !whole ? 'لأول ساعة كاملة' : i === hops.length - 1 ? 'الباقي' : 'ساعات كاملة']), plus ? [`الساعة ${hm(e)}`, 'وقت الوصول'] : [`${D} دقيقة = ${dur(D)}`, 'نجمع القفزات']], v: ev(plus ? `${a}+${D}` : `(${Math.floor(e / 60)}*60+${e % 60})-(${Math.floor(a / 60)}*60+${a % 60})`, plus ? e : D), a: plus ? hm(e) : dur(D),
        hook: `باص يتحرك من مسقط الساعة ${hm(a)}${plus ? ` والطريق ${dur(D)}` : ` ويوصل ${hm(e)}`}`, slip: [plus ? `${Math.floor(a / 60) + Math.floor(D / 60)}:${(a % 60) + (D % 60)}` : `${show(Math.abs(Math.floor(e / 60) * 100 + (e % 60) - Math.floor(a / 60) * 100 - (a % 60)))} دقيقة`, 'الساعة ٦٠ دقيقة مو ١٠٠'], ck: ['كم دقيقة المدة كلها؟', `${Math.floor(D / 60)}*60+${D % 60}`, D, [Math.floor(D / 60) * 100 + (D % 60), D + 60, D > 60 ? D - 60 : D + 30]] });
    },
  });
  add({
    id: 'g9-speed', unit: U13, name: 'المعدلات والسرعة', aliases: ['المعدل', 'السرعه المتوسطه', 'السرعه والمسافه والزمن', 'المعدلات', 'السرعه'], ways: ['story', 'table', 'steps'],
    read: (q) => {
      if (!q.has(/سرع|مسافه|قطع/) || q.has(/كم .*(?:في|ب)ال?(?:ساعه|دقيقه|ثانيه).*(?:تساوي|=|يعادل).*(?:دقيقه|ساعه|ثانيه)|في (?:ال)?دقيقه|تسارع|رسم|منحن|تمثيل|:|عمال|كم (?:ال)?ميل/)) return null; const v = /(\d+(?:\.\d+)?) ?(?:كم|كيلو\S*(?: متر)?|م|متر\S*)\s*(?:\/|في|لكل)\s*(?:x|ال)?(?:ساعه|ث|ثانيه)?(?=\s|$)/.exec(q.t); const per = v && /\/|الساعه|الثانيه|لكل|في (?:ساعه|ثانيه)$/.test(v[0].trim()) ? v : null; const V = per ? +per[1] : null; const rest = per ? q.t.replace(per[0], ' ') : q.t;
      let t = Number(/(\d+(?:\.\d+)?) ?(?:ساعات|ساعه)/.exec(rest)?.[1] || 0); if (/ساعتين/.test(rest)) t = 2; else if (/ساعه/.test(rest) && !t) t = 1; if (/ونص/.test(rest)) t += 0.5; if (/وربع/.test(rest)) t += 0.25; if (/نص ساعه|نصف ساعه/.test(rest)) t = 0.5; const min = /(\d+(?:\.\d+)?) ?(?:دقيقه|دقائق)/.exec(rest); if (min) t = (/ساع/.test(rest) ? t : 0) + min[1] / 60;
      const dm = /(\d+(?:\.\d+)?) ?(?:كم|كيلو\S*|متر\S*|م)(?=\s|$)/.exec(rest); const d = dm ? +dm[1] : null; if (d !== null && t && V === null) return { k: 'v', d, t }; if (V !== null && t && d === null) return { k: 'd', v: V, t }; return V !== null && d !== null && !t ? { k: 't', d, v: V } : null;
    },
    params: () => [{ k: 'v', d: 180, t: 2 }, { k: 'd', v: 90, t: 3 }, { k: 't', d: 240, v: 80 }, { k: 'v', d: 150, t: 2.5 }, { k: 'd', v: 110, t: 1.5 }, { k: 't', d: 45, v: 60 }, { k: 'v', d: 420, t: 4 }, { k: 'd', v: 65, t: 0.4 }, { k: 't', d: 330, v: 120 }, { k: 'v', d: 27, t: 0.45 }],
    build: ({ k, d, v, t }) => {
      const D = d ?? v * t; const T = t ?? d / v; const V = v ?? d / t; const [F, x, un, vx, bad] = { v: [`${dec(D)} ÷ ${dec(T, 4)}`, V, 'كم/س', `${D}/${T}`, D * T], d: [`${dec(V)} × ${dec(T, 4)}`, D, 'كم', `${V}*${T}`, V / T], t: [`${dec(D)} ÷ ${dec(V)}`, T, 'ساعة', `${D}/${V}`, V / D] }[k];
      return mk({ T: { v: `${dec(D)} كم في ${dec(T, 4)} ساعة: كم السرعة؟`, d: `سرعة ${dec(V)} لمدة ${dec(T, 4)} ساعة`, t: `${dec(D)} كم بسرعة ${dec(V)}: كم ساعة؟` }[k], G: 'المسافة = السرعة × الزمن، والمثلث يذكرنا',
        S: fig('مثلث السرعة', [0, 12, 0, 8], [{ t: 'poly', p: [[1, 1], [8.8, 1], [4.9, 7.2]], c: 'blue' }, { t: 'seg', p: [[2.8, 3.8], [7, 3.8]], c: 'blue' }, { t: 'seg', p: [[4.9, 1], [4.9, 3.8]], c: 'blue' }, { t: 'txt', p: [4.9, 4.8], s: 'المسافة', c: k === 'd' ? 'red' : 'ink', size: 18 }, { t: 'txt', p: [6.5, 2.1], s: 'السرعة', c: k === 'v' ? 'red' : 'ink', size: 18 }, { t: 'txt', p: [3.3, 2.1], s: 'الزمن', c: k === 't' ? 'red' : 'ink', size: 18 }, { t: 'txt', p: [10.2, 5], s: F, c: 'orange', size: 22 }, { t: 'txt', p: [10.2, 3], s: `= ${dec(x, 4)}`, c: 'red', size: 28 }], [{ say: 'المسافة فوق، والسرعة والزمن تحت', upto: 6 }, { ask: `نغطي ${{ v: 'السرعة', d: 'المسافة', t: 'الزمن' }[k]}: وش باقي؟ 🤔`, say: `${F} = ${dec(x, 4)}` }]),
        q: F, s: [[{ v: 'السرعة = المسافة ÷ الزمن', d: 'المسافة = السرعة × الزمن', t: 'الزمن = المسافة ÷ السرعة' }[k], 'القانون'], [F, 'نعوض'], [`${dec(x, 4)} ${un}`, k === 't' && !Number.isInteger(x) ? `يعني ${dur(x * 60)}` : 'الجواب']], v: ev(vx, x), a: `${dec(x, 4)} ${un}${k === 't' && !Number.isInteger(x) ? ` (${dur(x * 60)})` : ''}`, hook: 'سيارة على طريق الباطنة، ونبي نعرف متى توصل', table: [['الزمن', '1', '2', dec(T, 4)], ['المسافة', dec(V), dec(2 * V), dec(D)]], back: [`${dec(V, 4)} × ${dec(T, 4)} = ${dec(D)}`, 'نتأكد بالضرب'],
        slip: [`${dec(bad)} ${un}`, k === 'd' ? 'المسافة ضرب، مو قسمة' : 'هنا قسمة، والمسافة فوق دايماً'], ck: ['كم كيلو يقطع في نص ساعة؟', `${V}*0.5`, V / 2, [V, V * 2, V + 30]] });
    },
  });
}
