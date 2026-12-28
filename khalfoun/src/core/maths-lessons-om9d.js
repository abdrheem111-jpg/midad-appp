// Khalfoun 5.13: Oman's grade 9 maths, semester 2 (the 2025 student book), units 14 to 17. See
// maths-lessons-om9a.js for what a template is and core/om-kit.js for mk() and the drawings.

export function om9d(add0, h) {
  const { range, show, dec, neg, sgn, r2, ev, fig, mk, strip, curve, frame, solid, polar, polyOf, evalExpr, fmtPoly, plug, without, rootsOf, point, pointDec } = h;
  const add = (t) => add0({ grade: 9, ...t });
  const AX = { x: 'س', y: 'ص' };
  const yRun = (q) => { const e = q.runs.find((r) => /^y\s*=/.test(r)); return e ? e.split('=').slice(1).join('=').trim() : null; };
  const times = (s) => s.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ');

  // ==================================================== 14 graphs of functions
  const U14 = 'التمثيل البياني للدوال';
  add({
    id: 'g9-quad-table', unit: U14, name: 'رسم الدالة التربيعية بجدول', aliases: ['التمثيلات البيانيه للدوال التربيعيه', 'جدول قيم', 'رسم القطع المكافئ', 'الداله التربيعيه', 'رسم الداله التربيعيه'], ways: ['table', 'picture', 'steps'],
    read: (q) => { if (!q.has(/ارسم|رسم|مثل|تمثيل|جدول|منحن/) || q.has(/راس|تماثل|اكمال/)) return null; const e = yRun(q); if (!e || /\/\s*x|y/.test(e)) return null; const c = polyOf(e); return c && c[2] && !c[3] && Math.abs(c[2]) <= 5 ? { c: c.slice(0, 3) } : null; },
    params: () => [[0, 0, 1], [-4, 0, 1], [0, -2, 1], [3, -4, 1], [2, 0, -1], [-3, 2, 1], [1, 0, 2], [5, 4, -1], [-6, 1, 1], [0, 3, -1]].map((c) => ({ c })),
    build: ({ c }) => {
      const f = (x) => c[2] * x * x + c[1] * x + c[0]; const h1 = Math.round(-c[1] / (2 * c[2])); const xs = range(h1 - 3, h1 + 3); const p = fmtPoly(c); const e = `y = ${p}`; const x0 = xs[5]; const P = xs.map((x) => [x, f(x)]); const shape = c[2] > 0 ? 'قطع مكافئ مفتوح لفوق' : 'قطع مكافئ مفتوح لتحت';
      return mk({ T: `ارسم ${e}`, G: 'نحسب جدول، نحط النقط، ونوصلها بمنحنى ناعم',
        S: fig('الدالة التربيعية', frame([...P, [0, 0]]), [...P.map((q) => ({ t: 'pt', p: q, c: 'red' })), curve(f, xs[0] - 0.25, xs[6] + 0.25)], [{ say: `نحسب ص لكل س من ${xs[0]} إلى ${xs[6]}`, upto: 4 }, { ask: 'وش شكل النقط؟ 🤔', say: 'متماثلة على الجهتين', upto: 7 }, { say: `نوصلها: ${shape}` }], AX),
        q: e, s: [[e, 'الدالة'], [`x = ${x0}: ${plug(p, { x: x0 }).replace(/\*/g, ' × ')} = ${show(f(x0))}`, 'نعوض كل س'], [`x = ${h1}: y = ${show(f(h1))}`, 'عند الرأس أو قريب منه'], [shape, 'نحط النقط ونوصلها']], v: xs.slice(0, 3).map((x) => ev(plug(p, { x }), f(x))), a: shape, table: [['x', ...xs.slice(1, 6).map(String)], ['y', ...xs.slice(1, 6).map((x) => show(f(x)))]], slip: ['يوصل النقط بالمسطرة', 'التربيعية منحنى ناعم، مو خطوط مستقيمة'], ck: ['وين يقطع محور الصادات؟', plug(p, { x: 0 }), c[0], [c[1], c[0] + 2, f(1)]] });
    },
  });
  add({
    id: 'g9-reciprocal', unit: U14, name: 'رسم ص = أ ÷ س', aliases: ['رسم التمثيل البياني للمقلوب', 'الداله النسبيه', 'خط التقارب', 'منحنى المقلوب', 'القطع الزائد'], ways: ['table', 'picture', 'question'],
    read: (q) => { const e = yRun(q); const m = e && /^(-?\d+(?:\.\d+)?)\s*\/\s*\(?\s*x\s*\)?$/.exec(e); return m ? { a: +m[1] } : null; },
    params: () => [6, 12, -4, 8, 1, -10, 24, 3, -6, 20].map((a) => ({ a })),
    build: ({ a }) => {
      const f = (x) => a / x; const n = 5; const m = Math.abs(a) * 1.35; const e = `y = ${a}/x`;
      return mk({ T: `ارسم ${e}`, G: 'فرعين، وما يلمسون المحورين أبداً',
        S: fig('دالة المقلوب', [-n, n, -m, m], [curve(f, 0.76, n), curve(f, -n, -0.76), ...[1, 2, 4, -1, -2, -4].map((x) => ({ t: 'pt', p: [x, f(x)], c: 'red' }))], [{ say: a > 0 ? 'لما س موجب، ص موجب' : 'لما س موجب، ص سالب', upto: 1 }, { say: 'والفرع الثاني في الجهة المقابلة', upto: 2 }, { ask: 'ولو س = ٠؟ 🤔', say: 'ما نقدر نقسم على صفر: المنحنى ما يلمس المحور' }], AX),
        q: e, s: [[e, 'الدالة'], [`x = 1: y = ${a}`, 'نعوض'], [`x = 2: y = ${show(a / 2)}`, 'كل ما كبرت س قرب المنحنى من الصفر'], [`x = -1: y = ${-a}`, 'الفرع الثاني'], ['المحورين خطي تقارب', 'يقرب منهم وما يوصل']], v: [ev(`${a}/2`, a / 2), ev(`${a}/(-1)`, -a)], a: 'منحنى من فرعين، والمحورين خطي تقارب', table: [['x', '1', '2', '4', '-1', '-2'], ['y', ...[1, 2, 4, -1, -2].map((x) => show(a / x))]], slip: ['x = 0: y = 0', 'القسمة على صفر ما تصير'], ck: ['كم ص لما x = 4؟', `${a}/4`, a / 4, [4 * a, a - 4, 4 / a]] });
    },
  });
  add({
    id: 'g9-solve-graph', unit: U14, name: 'حل التربيعية من الرسم', aliases: ['استخدام التمثيلات البيانيه لحل المعادلات', 'الحل البياني', 'حل المعادلات التربيعيه بيانيا'], ways: ['picture', 'question', 'steps'],
    read: (q) => { if (!q.has(/بيانيا|من الرسم|بالرسم|من التمثيل|من المنحن/)) return null; const e = q.runs.find((r) => (r.match(/=/g) || []).length === 1 && /x\^2/.test(r) && !/y/.test(r)); if (!e) return null; const [L, R] = e.split('='); const a = polyOf(L); const b = polyOf(R); if (!a || !b || b[2] || b[1] || a[3] || !a[2]) return null; return rootsOf([a[0] - b[0], a[1], a[2]]).length ? { c: a.slice(0, 3), k: b[0] } : null; },
    params: () => [[[0, 0, 1], 5], [[-3, -2, 1], 0], [[1, -4, 1], 0], [[0, 2, 1], 4], [[-2, 1, 1], 3], [[6, 0, -1], 2], [[0, -3, 1], 1], [[-5, 0, 1], -1], [[2, 3, -1], -1], [[-1, -1, 1], 2]].map(([c, k]) => ({ c, k })),
    build: ({ c, k }) => {
      const R = rootsOf([c[0] - k, c[1], c[2]]); const f = (x) => c[2] * x * x + c[1] * x + c[0]; const h1 = -c[1] / (2 * c[2]); const w = Math.max(2.6, ...R.map((r) => Math.abs(r - h1) + 0.9)); const T = R.map((r) => dec(r, 1)); const p = fmtPoly(c); const Q = (z) => ev(plug(p, { x: z }), c[2] * z * z + c[1] * z + c[0]);
      return mk({ T: `حل ${p} = ${show(k)} من الرسم`, G: k ? 'نرسم المنحنى والخط، والحل وين يتقاطعون' : 'الحل وين يقطع المنحنى محور السينات',
        S: fig('الحل من الرسم', frame([[h1 - w, k], [h1 + w, 0], [h1, f(h1)], [h1, f(h1 + w)], [0, 0]], 0.06), [curve(f, h1 - w, h1 + w), ...(k ? [{ t: 'seg', p: [[h1 - w, k], [h1 + w, k]], c: 'orange' }] : []), ...R.flatMap((r) => [...(k ? [{ t: 'seg', p: [[r, k], [r, 0]], c: 'red', dash: true, w: 3 }] : []), { t: 'pt', p: [r, k], c: 'red', s: `≈ ${dec(r, 1)}`, dy: c[2] > 0 ? -24 : 26 }])], [{ say: `نرسم ص = ${p}`, upto: 1 }, ...(k ? [{ say: `ونرسم الخط ص = ${show(k)}`, upto: 2 }] : []), { ask: 'وين يتقاطعون؟ 🤔', say: `ننزل لمحور السينات: ${T.join(' و ')}` }], AX),
        q: `${p} = ${show(k)}`, s: [[`y = ${p}، y = ${show(k)}`, 'كل طرف رسمة'], ['نقط التقاطع', 'ننزل منها لمحور السينات'], [T.map((v) => `x ≈ ${v}`).join(' أو '), 'نقرأ س لأقرب عشر']], v: R.map((r) => ({ ...Q(r), expect: k })).map((v, i) => (Math.abs(evalExpr(v.expr) - k) < 1e-9 ? v : Q(R[i]))), a: T.map((v) => `x ≈ ${v}`).join(' أو '), slip: [`x = ${show(k)}`, 'هذي قيمة ص، ونحن نبي س'], back: [`${plug(p, { x: +T[0] }).replace(/\*/g, ' × ')} ≈ ${dec(f(+T[0]), 1)}`, 'نعوض ونشوف قريب'], ck: ['كم حل للمعادلة؟', `${R.length}+0`, R.length, [0, 3, R.length === 1 ? 2 : 1]] });
    },
  });
  add({
    id: 'g9-line-curve', unit: U14, name: 'حل معادلة خطية وتربيعية من الرسم', aliases: ['خطيه وغير خطيه بيانيا', 'المعادلات الانيه بيانيا', 'تقاطع مستقيم ومنحنى', 'استخدام التمثيلات البيانيه لحل المعادلات الانيه'], ways: ['picture', 'question', 'steps'],
    read: (q) => { if (!q.has(/بيانيا|رسم|تقاطع/)) return null; const E = q.t.match(/y\s*=\s*[0-9x.+\-*/^() ]+/g) || []; if (E.length !== 2) return null; const P = E.map((e) => polyOf(e.split('=')[1].trim())); if (P.some((p) => !p || p[3])) return null; const c = P.find((p) => p[2]); const l = P.find((p) => !p[2]); return c && l ? { c: c.slice(0, 3), m: l[1], n: l[0] } : null; },
    params: () => [[[0, 0, 1], 1, 2], [[-4, 0, 1], 0, 5], [[0, 0, 1], 2, 3], [[1, 0, 1], 3, -1], [[-3, 0, 1], -2, 0], [[4, 0, -1], 1, 2], [[0, -1, 1], 1, 3], [[2, 0, 1], -3, 0], [[0, 0, 1], -1, 6], [[-1, 2, 1], 1, 5]].map(([c, m, n]) => ({ c, m, n })),
    build: ({ c, m, n }) => {
      const f = (x) => c[2] * x * x + c[1] * x + c[0]; const g = (x) => m * x + n; const R = rootsOf([c[0] - n, c[1] - m, c[2]]); const P = R.map((r) => [r2(r), r2(g(r))]); const mid = -c[1] / (2 * c[2]); const lo = Math.min(...R, 0, mid) - 1.2; const hi = Math.max(...R, 0, mid) + 1.2; const E1 = `y = ${fmtPoly(c)}`; const E2 = `y = ${fmtPoly([n, m])}`; const A = R.length ? P.map(pointDec).join(' و ') : 'ما فيه حل';
      return mk({ T: `${E1} و ${E2}`, G: 'الحل نقطة أو نقطتين: وين يتقاطع الخط والمنحنى',
        S: fig('خط ومنحنى', frame([[lo, f(lo)], [hi, f(hi)], [mid, f(mid)], [lo, g(lo)], [hi, g(hi)], [0, 0]], 0.05), [curve(f, lo, hi), curve(g, lo, hi, 'orange', 2), ...P.map((p, i) => ({ t: 'pt', p, s: pointDec(p), c: 'red', dx: i ? 46 : -46, dy: 18 }))], [{ say: 'المنحنى أول', upto: 1 }, { say: 'والخط فوقه', upto: 2 }, { ask: 'كم نقطة يتقابلون؟ 🤔', say: R.length ? A : 'ولا نقطة: ما فيه حل' }], AX),
        q: `${E1}, ${E2}`, s: [[`${E1}، ${E2}`, 'المعادلتين'], ['نرسمهم على نفس المحاور', 'منحنى وخط'], [A, 'نقط التقاطع هي الحل']], v: R.length ? R.map((r) => ev(`(${plug(fmtPoly(c), { x: r })}) - (${plug(fmtPoly([n, m]), { x: r })})`, 0)) : ev(`(${c[1] - m})^2-4*(${c[2]})*(${c[0] - n})`, (c[1] - m) ** 2 - 4 * c[2] * (c[0] - n)), a: A, slip: ['حل واحد بس', 'الخط ممكن يقطع المنحنى مرتين'], back: P.length ? [`${dec(m)} × ${neg(dec(P[0][0]))} ${sgn(n)} = ${dec(P[0][1])}`, 'النقطة تحقق الخط'] : undefined, ck: ['كم نقطة تقاطع؟', `${R.length}+0`, R.length, [3, R.length === 0 ? 1 : 0, R.length === 2 ? 1 : 2]] });
    },
  });
  const SHP = { 3: 'منحنى تكعيبي على شكل موجة', '-2': 'فرعين في نفس الجهة' };
  add({
    id: 'g9-power-graphs', unit: U14, name: 'المزيد من الدوال غير الخطية', aliases: ['المزيد من التمثيلات البيانيه غير الخطيه', 'الداله التكعيبيه', 'اشكال المنحنيات', 'س تكعيب'], ways: ['compare', 'picture', 'table'],
    read: (q) => { const e = yRun(q); if (!e) return null; let m = /^(-?\d*)\s*\*?\s*x\^3$/.exec(e); if (m) return { a: m[1] === '-' ? -1 : +(m[1] || 1), n: 3 }; m = /^(-?\d+)\s*\/\s*\(?\s*x\^2\s*\)?$/.exec(e); return m ? { a: +m[1], n: -2 } : null; },
    params: () => [[1, 3], [2, 3], [-1, 3], [4, -2], [1, -2], [0.5, 3], [-2, 3], [9, -2], [3, 3], [-4, -2]].map(([a, n]) => ({ a, n })),
    build: ({ a, n }) => {
      const f = (x) => a * x ** n; const cube = n > 0; const e = cube ? `y = ${fmtPoly([0, 0, 0, a])}` : `y = ${show(a)}/x^2`; const m = cube ? Math.abs(f(2.2)) : Math.abs(a) * 1.8; const S = a > 0 ? 1 : -1;
      return mk({ T: `شكل ${e}`, G: 'الأس يحدد الشكل، والعدد يحدد كم هو مفتوح',
        S: fig('شكل المنحنى', cube ? [-2.6, 2.6, -m, m] : [-4, 4, S > 0 ? -m * 0.1 : -m, S > 0 ? m : m * 0.1], cube ? [curve(f, -2.2, 2.2), { t: 'pt', p: [1, f(1)], s: point([1, f(1)]), c: 'red', dx: 50, dy: 0 }, { t: 'pt', p: [2, f(2)], s: point([2, f(2)]), c: 'red', dx: -52, dy: 0 }] : [curve(f, 0.76, 4), curve(f, -4, -0.76), { t: 'pt', p: [1, f(1)], s: point([1, f(1)]), c: 'red', dx: 50, dy: 0 }, { t: 'pt', p: [2, f(2)], s: point([2, f(2)]), c: 'red', dx: 26, dy: -26 * S }], [{ say: 'نحسب كم نقطة ونوصلها', upto: cube ? 1 : 2 }, { ask: 'وش يشبه؟ 🤔', say: SHP[n] }], AX),
        q: e, s: [[e, 'الدالة'], [`x = 1: y = ${show(f(1))}`, 'نعوض'], [`x = 2: y = ${show(f(2))}`, 'نعوض'], [`x = -1: y = ${show(f(-1))}`, cube ? 'الأس فردي: الإشارة تنقلب' : 'الأس زوجي: نفس الإشارة'], [SHP[n], 'الشكل']], v: [ev(cube ? `${a}*2^3` : `${a}/2^2`, f(2)), ev(cube ? `${a}*(-1)^3` : `${a}/(-1)^2`, f(-1))], a: SHP[n], cmp: [['x^2: نفس الارتفاع على الجهتين', 'زوجي'], ['x^3: جهة فوق وجهة تحت', 'فردي']], table: [['x', '-2', '-1', '1', '2'], ['y', ...[-2, -1, 1, 2].map((x) => show(f(x)))]], slip: [`x = -1: y = ${show(-f(-1))}`, cube ? 'سالب تكعيب يبقى سالب' : 'سالب تربيع يصير موجب'], ck: ['كم ص لما x = 3؟', cube ? `${a}*3^3` : `${a}/3^2`, f(3), [a * 9, a * n * 3, f(2)]] });
    },
  });

  // ==================================================== 15 exponential
  const U15 = 'النمو والاضمحلال الأسي';
  const stepsFig = (T, a, m, n, unit) => {
    const k = Math.min(n, 6); const mx = Math.max(a, a * m ** k); const d = mx >= 100 ? 0 : 1; const fin = dec(a * m ** n, Math.abs(a * m ** n) >= 100 ? 0 : 2);
    return fig(T, [-0.6, k + 0.6, -mx * 0.02, mx * 1.18], range(0, k).map((i) => ({ t: 'bar', x0: i - 0.36, x1: i + 0.36, h: a * m ** i, c: i === k ? 'red' : 'blue', s: dec(a * m ** i, d), size: 17 })), [{ say: `نبدأ من ${dec(a)}`, upto: 1 }, { say: `كل ${unit} نضرب في ${dec(m, 4)}`, upto: Math.max(2, k - 1) }, { ask: 'وش يصير بعدها؟ 🤔', say: n > k ? `نكمل لين ${n}: ${fin}` : `بعد ${n}: ${fin}` }], { x: '', ys: false, xs: [[0, '0'], ...range(1, k).map((i) => [i, String(i)])], grid: false });
  };
  add({
    id: 'g9-exp-growth', unit: U15, name: 'فهم النمو والاضمحلال الأسي', aliases: ['النمو الاسي', 'الاضمحلال الاسي', 'التضاعف', 'يتضاعف', 'فهم النمو الاسي'], ways: ['picture', 'table', 'story'],
    read: (q) => { const m = q.has(/تتضاعف|يتضاعف|تضاعف/) ? 2 : q.has(/ثلاث\S* امثال|3 امثال/) ? 3 : q.has(/(?:الي|الى) (?:ال)?(?:نصف|نص)|للنصف|للنص|نصف العمر|تنتصف|يبقي نص/) ? 0.5 : null; if (!m || q.has(/%/) || q.has(/عدد .{0,8}(?:و|ناقص|زائد|مضاف)/)) return null; const n = q.after(/بعد/) ?? q.before(/ساعات|ايام|سنوات|دقائق|مرات|ساعه|يوم/); if (n === null) return null; const a = q.n.find((v) => v !== n && !(m === 3 && v === 3)); return a && Number.isInteger(n) && n <= 40 ? { a, m, n } : null; },
    params: () => [[50, 2, 6], [3, 2, 8], [800, 0.5, 4], [5, 3, 4], [120, 2, 5], [640, 0.5, 6], [2, 3, 5], [10, 2, 10], [96, 0.5, 5], [7, 2, 7]].map(([a, m, n]) => ({ a, m, n })),
    build: ({ a, m, n }) => {
      const v = a * m ** n; const M = neg(show(m)); const B = m < 1 ? `(${show(m)})` : show(m);
      return mk({ T: `نبدأ ${dec(a)} ونضرب في ${show(m)} ${n} مرات`, G: m > 1 ? 'النمو الأسي: ضرب متكرر، مو جمع متكرر' : 'الاضمحلال الأسي: كل مرة يبقى نفس الجزء من الباقي', S: stepsFig(m > 1 ? 'نمو' : 'اضمحلال', a, m, n, 'خطوة'), q: `${dec(a)} × ${B}^${n}`,
        s: [[`${dec(a)} × ${M} = ${dec(a * m)}`, 'أول خطوة'], [`${dec(a)} × ${M} × ${M} = ${dec(a * m * m)}`, 'ثاني خطوة'], [`${dec(a)} × ${B}^${n}`, `بعد ${n} خطوات`], [dec(v, 4), 'الجواب']], v: ev(`${a}*(${m})^${n}`, v), a: dec(v, 4), hook: m > 1 ? `خبر وصل لـ ${dec(a)} طلاب، وكل ساعة كل واحد يقوله ${m === 2 ? 'لواحد جديد' : 'لاثنين جديدين'}` : `دواء ${dec(a)} ملغ، وكل ساعة يبقى نصه`, table: [['الخطوة', '0', '1', '2', '3'], ['القيمة', ...[0, 1, 2, 3].map((i) => dec(a * m ** i))]],
        slip: [dec(a * m * n), 'الضرب يتكرر، ما نضرب في عدد المرات'], cmp: [[`${dec(a)} + ${dec(a)} × ${n} = ${dec(a + a * n)}`, 'نمو خطي: جمع متكرر'], [`${dec(a)} × ${B}^${n} = ${dec(v, 4)}`, 'أسي: ضرب متكرر']], ck: ['كم بعد ٣ خطوات؟', `${a}*(${m})^3`, a * m ** 3, [a * m * 3, a * m ** 2, a + 3 * m]] });
    },
  });
  add({
    id: 'g9-exp-graph', unit: U15, name: 'رسم الدوال الأسية', aliases: ['التمثيلات البيانيه للدوال الاسيه', 'الداله الاسيه', 'منحنى الداله الاسيه', 'التمثيلات البيانيه الاسيه'], ways: ['table', 'picture', 'compare'],
    read: (q) => { const e = yRun(q); const m = e && /^(?:(\d+)\s*\*\s*)?\(?\s*(\d+(?:\.\d+)?(?:\/\d+)?)\s*\)?\s*\^\s*\(?\s*(-?)\s*x\s*\)?$/.exec(e); if (!m) return null; const b = evalExpr(m[2]); return b > 0 && b !== 1 ? { a: +(m[1] || 1), b: m[3] ? 1 / b : b } : null; },
    params: () => [[1, 2], [1, 3], [1, 0.5], [2, 2], [1, 4], [3, 2], [1, 1 / 3], [5, 2], [1, 1.5], [2, 3]].map(([a, b]) => ({ a, b })),
    build: ({ a, b }) => {
      const f = (x) => a * b ** x; const up = b > 1; const xs = up ? range(-2, 3) : range(-3, 2); const B = show(b); const e = `y = ${a === 1 ? '' : `${a} × `}${B.includes('/') ? `(${B})` : B}^x`; const hi = f(up ? 3 : -3); const nm = up ? 'منحنى نمو' : 'منحنى اضمحلال';
      return mk({ T: `ارسم ${e}`, G: up ? 'يطلع أسرع وأسرع، وما ينزل تحت الصفر' : 'ينزل ويقرب من الصفر وما يوصله',
        S: fig('الدالة الأسية', [xs[0] - 0.5, xs[5] + 0.5, -hi * 0.08, hi * 1.1], [...xs.map((x) => ({ t: 'pt', p: [x, f(x)], c: 'red', ...(x === 0 ? { s: point([0, a]), dx: up ? -52 : 52, dy: -14 } : {}) })), curve(f, xs[0] - 0.4, xs[5] + 0.08)], [{ say: 'نحسب جدول من نقط', upto: 2 }, { ask: 'ولما س = ٠؟ 🤔', say: `أي عدد أس صفر = ١، فيقطع الصادات عند ${a}`, upto: 6 }, { say: 'نوصلها بمنحنى ناعم' }], AX),
        q: e, s: [[e, 'الدالة'], [`x = 0: y = ${a}`, 'يقطع محور الصادات'], [`x = 2: y = ${show(f(2))}`, 'نعوض'], [`x = -1: y = ${show(f(-1))}`, 'الأس السالب مقلوب'], [nm, 'الشكل']], v: [ev(`${a}*(${B})^2`, f(2)), ev(`${a}*(${B})^(-1)`, f(-1))], a: nm, table: [['x', '-1', '0', '1', '2'], ['y', ...[-1, 0, 1, 2].map((x) => show(f(x)))]], cmp: [['y = 2^x: يطلع', 'الأساس أكبر من ١'], ['y = (1/2)^x: ينزل', 'الأساس بين ٠ و ١']], slip: ['x = 0: y = 0', 'أي عدد أس صفر يساوي ١'], ck: ['وين يقطع محور الصادات؟', `${a}*(${B})^0`, a, [0, f(1), a + 1]] });
    },
  });
  add({
    id: 'g9-exp-life', unit: U15, name: 'تطبيقات النمو والاضمحلال', aliases: ['تطبيقات حياتيه', 'النمو السكاني', 'انخفاض قيمه السياره', 'تناقص القيمه', 'تطبيقات حياتيه على النمو'], ways: ['story', 'steps', 'picture'],
    read: (q) => { const p = q.before(/%/); if (p === null || q.has(/فائده|فوائد|بسيطه|استثمر|بنك|وديعه/) || !q.has(/سنوي|كل سنه|كل عام|في السنه|كل شهر|كل ساعه|كل يوم|كل اسبوع/)) return null; const n = q.has(/سنتين/) ? 2 : q.before(/سنوات|سنين|اعوام|شهور|اشهر|ساعات|ايام/) ?? q.after(/بعد/); const a = without(q, [p, n])[0]; const down = q.has(/تنخفض|ينخفض|تنقص|ينقص|تقل|يقل|تفقد|يفقد|تخسر|يخسر|انخفاض|تتناقص|يتناقص|تنزل/); return n && a ? { a, p, n, k: down ? 'down' : 'up' } : null; },
    params: () => [[2000, 5, 3, 'up'], [8000, 15, 4, 'down'], [500, 10, 5, 'up'], [12000, 20, 2, 'down'], [3500, 2, 10, 'up'], [900, 8, 3, 'down'], [150, 30, 4, 'up'], [6400, 25, 3, 'down'], [10000, 3, 6, 'up'], [420, 12, 2, 'down']].map(([a, p, n, k]) => ({ a, p, n, k })),
    build: ({ a, p, n, k }) => {
      const s = k === 'up' ? 1 : -1; const O = s > 0 ? '+' : '-'; const m = 1 + (s * p) / 100; const v = a * m ** n;
      return mk({ T: `${dec(a)} ${k === 'up' ? 'تزيد' : 'تنقص'} ${dec(p)}٪ كل سنة لمدة ${n}`, G: k === 'up' ? 'القيمة = الأصل × (١ + النسبة) أس السنين' : 'القيمة = الأصل × (١ − النسبة) أس السنين', S: stepsFig(k === 'up' ? 'نمو' : 'اضمحلال', a, m, n, 'سنة'), q: `${dec(a)} × ${dec(m, 4)}^${n}`,
        s: [[`100% ${O} ${dec(p)}% = ${dec(100 + s * p)}% = ${dec(m, 4)}`, 'المضاعف السنوي'], [`${dec(a)} × ${dec(m, 4)}^${n}`, `نضرب ${n} مرات`], [`≈ ${dec(v)}`, 'الجواب']], v: ev(`${a}*(1${O}${p}/100)^${n}`, v), a: `≈ ${dec(v)}`, hook: k === 'up' ? `قرية سكانها ${dec(a)} ويزيدون ${dec(p)}٪ كل سنة` : `سيارة بـ ${dec(a)} ريال وتخسر ${dec(p)}٪ من قيمتها كل سنة`, table: [['السنة', '0', '1', '2'], ['القيمة', dec(a), dec(a * m), dec(a * m * m)]],
        slip: [dec(a * (1 + (s * p * n) / 100)), `ما نضرب النسبة في ${n}: كل سنة النسبة من القيمة الجديدة`], ck: ['كم بعد سنة وحدة؟', `${a}*(100${O}${p})/100`, a * m, [(a * p) / 100, a + s * p, a * m * m]] });
    },
  });

  // ==================================================== 16 area and volume
  const U16 = 'المساحة والحجم';
  add({
    id: 'g9-area-shapes', unit: U16, name: 'مساحة الأشكال ثنائية الأبعاد', aliases: ['مساحه المثلث', 'مساحه شبه المنحرف', 'مساحه متوازي الاضلاع', 'محيط ومساحه الاشكال ثنائيه الابعاد', 'مساحه المعين'], ways: ['picture', 'hands', 'steps'],
    read: (q) => {
      if (!q.has(/مساح/) || q.has(/دائر|حجم|متشابه|تشابه|اسطوان|كره|مخروط|سطح|جا |زاوي|قطاع|يزيد|%|هرم|منشور/)) return null; const n = q.n.filter((v) => v > 0);
      if (q.has(/شبه (?:ال)?منحرف/) && n.length === 3) { const H = q.after(/ارتفاعه|الارتفاع|ارتفاع/) ?? n[2]; const [a, b] = without({ n }, [H]); return { k: 'trap', a, b, h: H }; }
      if (n.length !== 2) return null; return q.has(/متوازي (?:ال)?اضلاع/) ? { k: 'par', a: n[0], h: n[1] } : q.has(/مثلث/) && !q.has(/ضلعاه|ضلعين/) ? { k: 'tri', a: n[0], h: n[1] } : q.has(/معين/) ? { k: 'rho', a: n[0], h: n[1] } : null;
    },
    params: () => [{ k: 'trap', a: 6, b: 10, h: 4 }, { k: 'tri', a: 9, h: 6 }, { k: 'par', a: 8, h: 5 }, { k: 'rho', a: 10, h: 6 }, { k: 'trap', a: 5, b: 9, h: 7 }, { k: 'tri', a: 14, h: 5 }, { k: 'par', a: 12, h: 7 }, { k: 'trap', a: 3.5, b: 6.5, h: 6 }, { k: 'rho', a: 9, h: 8 }, { k: 'tri', a: 7, h: 11 }],
    build: ({ k, a, b, h: H }) => {
      const N = { trap: 'شبه المنحرف', tri: 'المثلث', par: 'متوازي الأضلاع', rho: 'المعين' }[k]; const v = k === 'trap' ? ((a + b) / 2) * H : k === 'par' ? a * H : (a * H) / 2; const vx = k === 'trap' ? `(${a}+${b})/2*${H}` : k === 'par' ? `${a}*${H}` : `${a}*${H}/2`;
      const L = Math.max(a, b || 0); const s = Math.min(8.6 / L, 4.6 / H); const w = L * s; const y = H * s; const x0 = 6 - w / 2; const t = k === 'trap' ? Math.min(a, b) * s : 0;
      const P = k === 'trap' ? [[x0, 1.5], [x0 + w, 1.5], [x0 + (w - t) * 0.6 + t, 1.5 + y], [x0 + (w - t) * 0.6, 1.5 + y]] : k === 'tri' ? [[x0, 1.5], [x0 + w, 1.5], [x0 + w * 0.36, 1.5 + y]] : k === 'par' ? [[x0 - 0.7, 1.5], [x0 + w - 0.7, 1.5], [x0 + w + 0.7, 1.5 + y], [x0 + 0.7, 1.5 + y]] : [[6, 1.5], [6 + w / 2, 1.5 + y / 2], [6, 1.5 + y], [6 - w / 2, 1.5 + y / 2]]; const hx = k === 'tri' ? x0 + w * 0.36 : k === 'par' ? x0 + 0.7 : P[3][0];
      const marks = k === 'rho' ? [{ t: 'seg', p: [P[0], P[2]], c: 'red', dash: true }, { t: 'txt', p: [6.5, 1.5 + y * 0.78], s: dec(H), c: 'red' }, { t: 'seg', p: [P[1], P[3]], c: 'orange', dash: true }, { t: 'txt', p: [6 + w * 0.26, 1.1 + y / 2], s: dec(a), c: 'orange' }] : [{ t: 'seg', p: [[hx, 1.5], [hx, 1.5 + y]], c: 'red', dash: true, s: dec(H) }, { t: 'txt', p: [k === 'par' ? 5.3 : 6, 0.9], s: dec(L), c: 'orange' }, ...(k === 'trap' ? [{ t: 'txt', p: [(P[2][0] + P[3][0]) / 2, 2.1 + y], s: dec(Math.min(a, b)), c: 'orange' }] : [])];
      return mk({ T: `مساحة ${N}: ${[a, b, H].filter((q) => q !== undefined).map((q) => dec(q)).join('، ')}`, G: { trap: 'معدل القاعدتين في الارتفاع', tri: 'نص القاعدة في الارتفاع', par: 'القاعدة في الارتفاع العمودي', rho: 'نص حاصل ضرب القطرين' }[k], S: fig(N, [0, 12, 0, 7.4], [{ t: 'poly', p: P, c: 'blue' }, ...marks], [{ say: `هذا ${N}`, upto: 1 }, { say: k === 'rho' ? 'نحتاج القطرين' : 'نحتاج القاعدة والارتفاع العمودي', upto: 1 + marks.length }, { ask: 'كم المساحة؟ 🤔', say: `المساحة ${dec(v)}` }]),
        q: times(vx), s: [[{ trap: 'مجموع القاعدتين ÷ 2 × الارتفاع', tri: '1/2 × القاعدة × الارتفاع', par: 'القاعدة × الارتفاع', rho: '1/2 × القطر × القطر' }[k], 'القانون'], [k === 'trap' ? `(${dec(a)} + ${dec(b)}) ÷ 2 × ${dec(H)}` : k === 'par' ? `${dec(a)} × ${dec(H)}` : `1/2 × ${dec(a)} × ${dec(H)}`, 'نعوض'], [dec(v), 'المساحة بالوحدات المربعة']], v: ev(vx, v), a: `${dec(v)} وحدة مربعة`, slip: [dec(k === 'trap' ? (a + b) * H : k === 'par' ? (a * H) / 2 : a * H), k === 'par' ? 'النص للمثلث، مو لمتوازي الأضلاع' : 'نسى النص'], stage: 'نقص الشكل من ورق ونحرك القطع لين يصير مستطيل', ck: ['لو تضاعف الارتفاع، كم المساحة؟', `2*(${vx})`, 2 * v, [v, 4 * v, v + 2]] });
    },
  });
  add({
    id: 'g9-circle-area', unit: U16, name: 'محيط الدائرة ومساحتها', aliases: ['محيط الدائره', 'مساحه الدائره', 'باي نق تربيع'], ways: ['picture', 'compare', 'steps'],
    read: (q) => { if (!q.has(/دائره|دائري|بيتزا|عجله|كعكه|دوار/) || !q.has(/محيط|مساح/) || q.has(/قطاع|قوس|معادله|زاوي|اسطوان|نصف دائره|مخروط|كره|لفات|لفه/)) return null; if (q.has(/(?:كم|اوجد|احسب|طلع|جد|ما) (?:طول )?(?:نصف )?(?:ال)?قطر/) && q.n.length === 1) { const A = q.has(/مساح/); const v = q.n[0]; const R0 = A ? Math.sqrt(v / Math.PI) : v / (2 * Math.PI); return v > 0 ? { r: R0, k: A ? 'A' : 'C', from: v, ...(q.has(/(?:كم|اوجد|احسب|طلع|جد|ما) (?:طول )?(?:ال)?قطر/) ? { w: 2 } : {}) } : null; } const r = q.after(/نصف قطرها|نصف القطر|نصف قطر|نق/); const d = r === null ? q.after(/قطرها|القطر|قطر/) : null; const R = r ?? (d === null ? null : d / 2); return R ? { r: R, k: q.has(/مساح/) ? 'A' : 'C', ...(d ? { d } : {}) } : null; },
    params: () => [[7, 'C'], [5, 'A'], [3, 'A'], [10, 'C'], [6, 'A'], [4.5, 'C'], [12, 'A'], [8, 'C'], [2.5, 'A'], [15, 'C']].map(([r, k]) => ({ r, k })).concat([44, 62.8].map((v) => ({ r: v / (2 * Math.PI), k: 'C', from: v })), [50, 154].map((v) => ({ r: Math.sqrt(v / Math.PI), k: 'A', from: v }))),
    build: ({ r, k, d, from, w }) => {
      const C = k === 'C'; if (from) { const W = w === 2 ? 2 * r : r; const wn = w === 2 ? 'القطر' : 'نصف القطر'; const two = w === 2 ? [[`2 × ${dec(r)} = ${dec(W)}`, 'القطر ضعف نصف القطر']] : []; const back = C ? 2 * Math.PI * r : Math.PI * r * r;
        return mk({ T: `${wn} لدائرة ${C ? 'محيطها' : 'مساحتها'} ${dec(from)}`, G: C ? 'نقسم المحيط على ٢ × π' : 'نقسم المساحة على π ثم نأخذ الجذر', S: fig('الدائرة', [0, 12, 0, 8], [{ t: 'circle', p: [6, 4], r: 3.2, c: 'blue', fill: !C }, { t: 'pt', p: [6, 4], c: 'ink' }, { t: 'seg', p: [[6, 4], [9.2, 4]], c: 'red', s: 'نق', side: -1 }], [{ say: `${C ? 'المحيط' : 'المساحة'} ${dec(from)}`, upto: 2 }, { ask: 'كم نصف القطر؟ 🤔', say: `≈ ${dec(r)}` }]),
          q: C ? `2 × π × نق = ${dec(from)}` : `π × نق^2 = ${dec(from)}`, s: C ? [[`2 × π × نق = ${dec(from)}`, 'قانون المحيط'], [`نق = ${dec(from)} ÷ (2 × π)`, 'نقسم الطرفين'], [`نق ≈ ${dec(r)}`, 'الجواب'], ...two] : [[`π × نق^2 = ${dec(from)}`, 'قانون المساحة'], [`نق^2 = ${dec(from)} ÷ π ≈ ${dec(r * r)}`, 'نقسم الطرفين'], [`نق ≈ ${dec(r)}`, 'الجذر التربيعي'], ...two],
          v: ev(C ? `${from}/(${w === 2 ? 1 : 2}*pi)` : `${w === 2 ? '2*' : ''}sqrt(${from}/pi)`, W), a: `≈ ${dec(W)}`, slip: [`≈ ${dec(C ? from / Math.PI : from / Math.PI)}`, C ? 'قسم على π بس ونسى الـ ٢' : 'نسى يأخذ الجذر'], back: [`${C ? `2 × π × ${dec(r)}` : `π × ${dec(r)}^2`} ≈ ${dec(back)}`, 'نرجع نحسبها من نصف القطر'], hook: C ? `حبل طوله ${dec(from)} متر لفيناه دائرة: كم نصف قطرها؟` : `عندنا سجادة دائرية مساحتها ${dec(from)}: كم نصف قطرها؟`, ck: ['وكم قطرها ونصف قطرها مجموعين؟', C ? `3*${from}/(2*pi)` : `3*sqrt(${from}/pi)`, dec(3 * r), [dec(2 * r + 1), dec(r + 1), dec(4 * r)]] }); }
      const v = C ? 2 * Math.PI * r : Math.PI * r * r; const ex = C ? 2 * r : r * r;
      return mk({ T: `${C ? 'محيط' : 'مساحة'} دائرة ${d ? `قطرها ${dec(d)}` : `نصف قطرها ${dec(r)}`}`, G: C ? 'المحيط = ٢ × π × نق' : 'المساحة = π × نق²', S: Number.isInteger(r) && r <= 30 ? { kind: 'circle', data: { mode: C ? 'circumference' : 'area', r } } : fig('الدائرة', [0, 12, 0, 8], [{ t: 'circle', p: [6, 4], r: 3.2, c: 'blue', fill: !C }, { t: 'pt', p: [6, 4], c: 'ink' }, { t: 'seg', p: [[6, 4], [9.2, 4]], c: 'red', s: dec(r), side: -1 }], [{ say: `نصف القطر ${dec(r)}`, upto: 3 }, { ask: C ? 'كم نمشي حولها؟ 🤔' : 'كم داخلها؟ 🤔', say: `≈ ${dec(v)}` }]),
        q: C ? `2 × π × ${dec(r)}` : `π × ${dec(r)}^2`, s: [...(d ? [[`${dec(d)} ÷ 2 = ${dec(r)}`, 'نصف القطر من القطر']] : []), [C ? `2 × π × ${dec(r)}` : `π × ${dec(r)}^2`, 'نعوض في القانون'], [`${dec(ex)}π`, 'بدلالة π'], [`≈ ${dec(v)}`, 'الجواب']], v: ev(C ? `2*pi*${r}` : `pi*${r}^2`, v), a: `${dec(ex)}π ≈ ${dec(v)}`, hook: C ? `عجلة نصف قطرها ${dec(r)}: كم تمشي في لفة وحدة؟` : `بركة دائرية نصف قطرها ${dec(r)} متر، كم متر مربع أرضها؟`, slip: [`≈ ${dec(C ? Math.PI * r * r : 2 * Math.PI * r)}`, C ? 'هذي المساحة: المحيط ما فيه تربيع' : 'هذا المحيط: المساحة فيها تربيع'],
        cmp: [['2 × π × نق', 'المحيط: طول'], ['π × نق^2', 'المساحة: مربعات']], ck: [C ? 'ومساحتها بدلالة π؟' : 'ومحيطها بدلالة π؟', C ? `pi*${r}^2` : `2*pi*${r}`, `${dec(C ? r * r : 2 * r)}π`, [`${dec(ex)}π`, `${dec(r)}π`, `${dec(4 * r + 1)}π`]] });
    },
  });
  add({
    id: 'g9-sector', unit: U16, name: 'القوس والقطاع الدائري', aliases: ['طول القوس ومساحه القطاع الدائري', 'القوس والقطاع', 'مساحه قطاع', 'طول قوس'], ways: ['picture', 'steps', 'story'],
    read: (q) => { if (!q.has(/قطاع|طول القوس|طول قوس/) || q.has(/بيانات|طلاب|قطاعات/)) return null; const r = q.after(/نصف قطره|نصف قطرها|نصف القطر|نصف قطر|نق/); const deg = q.after(/زاويته|زاويه|الزاويه|زاويتها/) ?? (r !== null ? without(q, [r])[0] : null); return r && deg > 0 && deg < 360 ? { r, deg, k: q.has(/قوس/) && !q.has(/مساح/) ? 'L' : 'A' } : null; },
    params: () => [[6, 60, 'L'], [9, 40, 'A'], [12, 150, 'L'], [5, 72, 'A'], [10, 90, 'L'], [8, 135, 'A'], [7, 210, 'L'], [4, 45, 'A'], [15, 24, 'L'], [3, 300, 'A']].map(([r, deg, k]) => ({ r, deg, k })),
    build: ({ r, deg, k }) => {
      const f = deg / 360; const L = k === 'L'; const ex = L ? f * 2 * r : f * r * r; const v = ex * Math.PI; const F = show(f).includes('.') ? `${deg}/360` : show(f);
      return mk({ T: `${L ? 'طول قوس' : 'مساحة قطاع'} ${deg}° ونصف القطر ${dec(r)}`, G: 'جزء من الدائرة: الزاوية على ٣٦٠',
        S: fig(L ? 'القوس' : 'القطاع', [0, 12, 0, 8], [{ t: 'circle', p: [6, 4], r: 3.3, c: 'dim' }, { t: 'arc', p: [6, 4], r: 3.3, a0: 0, a1: deg, c: 'red', w: L ? 10 : 4, fill: !L }, { t: 'seg', p: [[6, 4], [9.3, 4]], c: 'blue', s: dec(r), side: 1 }, { t: 'seg', p: [[6, 4], polar(6, 4, 3.3, deg)], c: 'blue' }, { t: 'ang', p: [6, 4], a: [9, 4], b: polar(6, 4, 3, deg), s: `${deg}°`, c: 'orange', r: 32, ...(deg > 180 ? { reflex: true } : {}) }], [{ say: 'الدائرة كاملة ٣٦٠°', upto: 1 }, { say: `ونحن ناخذ ${deg}° بس`, upto: 5 }, { ask: 'أي جزء منها؟ 🤔', say: `${F} من الدائرة: ${dec(v)} تقريباً` }]),
        q: L ? `${deg}/360 × 2 × π × ${dec(r)}` : `${deg}/360 × π × ${dec(r)}^2`, s: [[`${deg}/360${F === `${deg}/360` ? '' : ` = ${F}`}`, 'أي جزء من الدائرة'], [L ? `${F} × 2 × π × ${dec(r)}` : `${F} × π × ${dec(r)}^2`, L ? 'من المحيط' : 'من المساحة'], [`${dec(ex, 3)}π ≈ ${dec(v)}`, 'الجواب']], v: ev(L ? `${deg}/360*2*pi*${r}` : `${deg}/360*pi*${r}^2`, v), a: `≈ ${dec(v)}`, hook: 'شريحة بيتزا: كم طول قشرتها؟ وكم مساحتها؟', slip: [`≈ ${dec((L ? f * r * r : f * 2 * r) * Math.PI)}`, L ? 'هذي مساحة القطاع' : 'هذا طول القوس'], ck: ['كم درجة باقي الدائرة؟', `360-${deg}`, 360 - deg, [deg, 180, Math.abs(180 - deg)]] });
    },
  });
  add({
    id: 'g9-volume', unit: U16, name: 'حجم المنشور والأسطوانة ومساحة السطح', aliases: ['حجم الاسطوانه', 'حجم المنشور', 'حجم متوازي المستطيلات', 'مساحه السطح', 'المساحه السطحيه', 'مساحه الاشكال ثلاثيه الابعاد وحجمها'], ways: ['picture', 'hands', 'steps'],
    read: (q) => {
      if (!q.has(/حجم|سطح/) || q.has(/متشابه|تشابه|كره|مخروط|هرم/)) return null; const S = q.has(/سطح/);
      if (q.has(/اسطوان/)) { const r = q.after(/نصف قطر\S*|نصف القطر|نق/) ?? (q.after(/قطرها|القطر/) ?? NaN) / 2; const H = q.after(/ارتفاعها|الارتفاع|ارتفاع|طولها/); return r && H ? { k: 'cyl', r, h: H, S } : null; }
      if (q.has(/مكعب/) && !q.has(/متر مكعب|سم مكعب/) && q.n.length === 1) return { k: 'box', a: q.n[0], b: q.n[0], h: q.n[0], S }; if (q.has(/متوازي (?:ال)?مستطيلات|صندوق|خزان|كرتون/) && q.n.length === 3) return { k: 'box', a: q.n[0], b: q.n[1], h: q.n[2], S };
      if (q.has(/منشور/) && q.n.length === 2 && !S) { const B = q.after(/مساحه قاعدته|مساحه القاعده|قاعدته/) ?? q.n[0]; return { k: 'pr', B, h: without(q, [B])[0] ?? B }; } return null;
    },
    params: () => [{ k: 'cyl', r: 3, h: 10 }, { k: 'box', a: 4, b: 5, h: 6 }, { k: 'pr', B: 12, h: 7 }, { k: 'cyl', r: 5, h: 8, S: true }, { k: 'box', a: 3, b: 4, h: 5, S: true }, { k: 'cyl', r: 2.5, h: 6 }, { k: 'pr', B: 24.5, h: 10 }, { k: 'box', a: 6, b: 6, h: 6 }, { k: 'cyl', r: 7, h: 12 }, { k: 'box', a: 8, b: 3, h: 2, S: true }],
    build: ({ k, r, a, b, B, h: H, S }) => {
      const cube = k === 'box' && a === b && b === H; const N = { cyl: 'الأسطوانة', box: cube ? 'المكعب' : 'متوازي المستطيلات', pr: 'المنشور' }[k]; const cyl = k === 'cyl'; const V = cyl ? r * r * H : k === 'box' ? a * b * H : B * H;
      const [v, vx, law, sub, tail] = cyl ? (S ? [2 * Math.PI * r * (r + H), `2*pi*${r}^2+2*pi*${r}*${H}`, '2 × π × نق^2 + 2 × π × نق × ع', `2 × π × ${dec(r)}^2 + 2 × π × ${dec(r)} × ${dec(H)}`, `${dec(2 * r * (r + H))}π`] : [Math.PI * V, `pi*${r}^2*${H}`, 'π × نق^2 × ع', `π × ${dec(r)}^2 × ${dec(H)}`, `${dec(V)}π`]) : k === 'box' ? (S ? [2 * (a * b + b * H + a * H), `2*(${a}*${b}+${b}*${H}+${a}*${H})`, 'مجموع مساحات الأوجه الستة', `2 × (${dec(a * b)} + ${dec(b * H)} + ${dec(a * H)})`] : [V, `${a}*${b}*${H}`, 'الطول × العرض × الارتفاع', `${dec(a)} × ${dec(b)} × ${dec(H)}`]) : [V, `${B}*${H}`, 'مساحة القاعدة × الارتفاع', `${dec(B)} × ${dec(H)}`];
      const body = cyl ? solid('cylinder', { r: 2.3 }) : k === 'box' ? solid('box') : solid('prism', { n: 3 }); const dims = cyl ? [{ t: 'seg', p: [[6, 6.1], [8.3, 6.1]], c: 'red', s: dec(r), side: -1 }, { t: 'txt', p: [9.2, 3.8], s: dec(H), c: 'orange', size: 26 }] : k === 'box' ? [{ t: 'txt', p: [5.1, 0.5], s: dec(a), c: 'red', size: 26 }, { t: 'txt', p: [9.4, 1.5], s: dec(b), c: 'orange', size: 26 }, { t: 'txt', p: [2, 2.6], s: dec(H), c: 'green', size: 26 }] : [{ t: 'txt', p: [6, 0.4], s: `القاعدة ${dec(B)}`, c: 'red' }, { t: 'txt', p: [9.8, 3.9], s: dec(H), c: 'orange', size: 26 }];
      return mk({ T: `${S ? 'مساحة سطح' : 'حجم'} ${N}: ${(cyl ? [r, H] : k === 'box' ? [a, b, H] : [B, H]).map((q) => dec(q)).join('، ')}`, G: S ? 'نفتح المجسم شبكة ونجمع مساحات الأوجه' : 'مساحة القاعدة في الارتفاع: طبقات فوق بعض', S: fig(N, [0, 12, 0, 8], [...body, ...dims], [{ say: `نرسم ${N}`, upto: body.length }, { ask: S ? 'كم وجه له؟ 🤔' : 'كم طبقة فوق القاعدة؟ 🤔', say: `الجواب ${tail ? 'تقريباً ' : ''}${dec(v)}` }]),
        q: sub, s: [[law, 'القانون'], [sub, 'نعوض'], ...(tail ? [[tail, 'بدلالة π']] : []), [`${tail ? '≈ ' : ''}${dec(v)}`, S ? 'بالوحدات المربعة' : 'بالوحدات المكعبة']], v: ev(vx, v), a: `${tail ? '≈ ' : ''}${dec(v)}`, hook: cyl ? 'خزان ماء على شكل أسطوانة: كم ياخذ ماء؟' : 'كرتون: كم ياخذ؟ وكم ورق نغلفه؟', slip: [dec(cyl ? 2 * Math.PI * r * H : k === 'box' ? (S ? a * b + b * H + a * H : 2 * (a * b + b * H + a * H)) : B + H), cyl ? (S ? 'نسى القاعدتين' : 'هذي المساحة الجانبية، مو الحجم') : k === 'box' ? (S ? 'كل وجه له توأم: نضرب في ٢' : 'هذي مساحة السطح') : 'ضرب مو جمع'],
        stage: 'نرص مكعبات طبقة فوق طبقة ونعد', cmp: [['الحجم: وحدات مكعبة', 'كم ياخذ داخله'], ['السطح: وحدات مربعة', 'كم نحتاج نغلفه']], ck: ['لو تضاعف الارتفاع، كم الحجم؟', cyl ? `pi*${r}^2*${2 * H}` : k === 'box' ? `${a}*${b}*${2 * H}` : `${B}*${2 * H}`, cyl ? `${dec(2 * V)}π` : 2 * V, cyl ? [`${dec(4 * V)}π`, `${dec(V)}π`, `${dec(V + 2)}π`] : [V, 4 * V, V + 2]] });
    },
  });
  add({
    id: 'g9-cone-sphere', unit: U16, name: 'حجم الهرم والمخروط والكرة', aliases: ['حجم المخروط', 'حجم الكره', 'حجم الهرم', 'مساحه سطح الكره'], ways: ['picture', 'compare', 'steps'],
    read: (q) => { if (!q.has(/حجم|سطح/) || q.has(/متشابه|تشابه/)) return null; const r = q.after(/نصف قطر\S*|نصف القطر|نق/) ?? (q.after(/قطرها|قطره|القطر/) ?? NaN) / 2; if (q.has(/كره(?! قدم)/)) return r ? { k: 'sph', r, S: q.has(/سطح/) } : null; const H = q.after(/ارتفاعه|ارتفاعها|الارتفاع|ارتفاع/); if (q.has(/سطح/) || !H) return null; if (q.has(/مخروط/)) return r ? { k: 'cone', r, h: H } : null; if (!q.has(/هرم/)) return null; const L = without(q, [H]); return L.length === 1 ? { k: 'pyr', B: q.has(/مساحه (?:ال)?قاعد/) ? L[0] : L[0] ** 2, h: H } : L.length === 2 ? { k: 'pyr', B: L[0] * L[1], h: H } : null; },
    params: () => [{ k: 'cone', r: 3, h: 7 }, { k: 'sph', r: 6 }, { k: 'pyr', B: 36, h: 10 }, { k: 'sph', r: 5, S: true }, { k: 'cone', r: 6, h: 11 }, { k: 'pyr', B: 25, h: 9 }, { k: 'sph', r: 3 }, { k: 'cone', r: 4.5, h: 8 }, { k: 'pyr', B: 48, h: 5.5 }, { k: 'sph', r: 10, S: true }],
    build: ({ k, r, B, h: H, S }) => {
      const N = { cone: 'المخروط', sph: 'الكرة', pyr: 'الهرم' }[k]; const ball = k === 'sph';
      const [v, vx, law, sub, ex] = k === 'cone' ? [(Math.PI * r * r * H) / 3, `1/3*pi*${r}^2*${H}`, '1/3 × π × نق^2 × ع', `1/3 × π × ${dec(r)}^2 × ${dec(H)}`, (r * r * H) / 3] : ball ? (S ? [4 * Math.PI * r * r, `4*pi*${r}^2`, '4 × π × نق^2', `4 × π × ${dec(r)}^2`, 4 * r * r] : [(4 / 3) * Math.PI * r ** 3, `4/3*pi*${r}^3`, '4/3 × π × نق^3', `4/3 × π × ${dec(r)}^3`, (4 * r ** 3) / 3]) : [(B * H) / 3, `1/3*${B}*${H}`, '1/3 × مساحة القاعدة × الارتفاع', `1/3 × ${dec(B)} × ${dec(H)}`, null];
      const body = k === 'cone' ? solid('cone', { r: 2.6 }) : ball ? solid('sphere') : solid('pyramid');
      return mk({ T: `${S ? 'مساحة سطح' : 'حجم'} ${N}: ${(k === 'pyr' ? [B, H] : k === 'cone' ? [r, H] : [r]).map((q) => dec(q)).join('، ')}`, G: ball ? (S ? 'سطح الكرة = ٤ دوائر من نفس القطر' : 'أربعة أثلاث π في نق تكعيب') : 'ثلث المنشور أو الأسطوانة اللي بنفس القاعدة والارتفاع',
        S: fig(N, [0, 12, 0, 8], [...body, ...(k === 'pyr' ? [] : [{ t: 'seg', p: ball ? [[6, 4], [9, 4]] : [[6, 1.7], [8.6, 1.7]], c: 'red', s: dec(r), side: ball ? -1 : 1 }]), ...(H ? [{ t: 'seg', p: [[6, 1.8], [6, 6]], c: 'orange', dash: true, s: dec(H) }] : [])], [{ say: `نرسم ${N}`, upto: body.length }, { ask: ball ? 'وش نحتاج بس؟ 🤔' : 'كم مخروط أو هرم يملأ المنشور اللي مثله؟ 🤔', say: ball ? `نصف القطر بس، والجواب ${dec(v)}` : `ثلاثة، فحجمه الثلث: ${dec(v)}` }]),
        q: sub, s: [[law, 'القانون'], [sub, 'نعوض'], ...(ex !== null ? [[`${dec(ex, 3)}π`, 'بدلالة π']] : []), [`${ex !== null ? '≈ ' : ''}${dec(v)}`, 'الجواب']], v: ev(vx, v), a: `${ex !== null ? '≈ ' : ''}${dec(v)}`, hook: k === 'cone' ? 'مخروط آيسكريم: كم ياخذ؟' : ball ? 'كرة قدم: كم هواء داخلها؟' : 'خيمة على شكل هرم: كم هواء داخلها؟', slip: [dec(ball ? (S ? (4 / 3) * Math.PI * r ** 3 : 4 * Math.PI * r * r) : 3 * v), ball ? (S ? 'هذا الحجم' : 'هذي مساحة السطح') : 'نسى الثلث'],
        stage: ball ? undefined : 'نعبي مخروط ورق رمل ونفرغه في أسطوانة بنفس القاعدة والارتفاع: ثلاث مرات', cmp: [['الأسطوانة: π × نق^2 × ع', 'كاملة'], ['المخروط: 1/3 × π × نق^2 × ع', 'الثلث']], ck: ball ? ['لو تضاعف نصف القطر، الحجم كم مرة؟', '2^3', 8, [2, 4, 6]] : ['المنشور بنفس القاعدة والارتفاع كم مرة أكبر؟', '1/(1/3)', 3, [2, 6, 9]] });
    },
  });

  // ==================================================== 17 money
  const U17 = 'النقود'; const COIN = 'ريال\\S*|دولار\\S*|درهم\\S*|يورو|جنيه\\S*|ين|روبيه|بيسه';
  add({
    id: 'g9-exchange', unit: U17, name: 'سعر الصرف', aliases: ['تحويل العملات', 'سعر الصرف', 'العملات الاجنبيه'], ways: ['story', 'table', 'steps'],
    read: (q) => { const m = new RegExp(`(?:1\\s+)?(${COIN})(?: عماني)?\\s*(?:=|يساوي|ب)\\s*(\\d+(?:\\.\\d+)?)\\s*(${COIN})`).exec(q.t); if (!m) return null; const rest = q.t.replace(m[0], ' '); const v = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${COIN})?`).exec(rest); if (!v) return null; const root = (s) => (s || '').slice(0, 4); return { rate: +m[2], v: +v[1], k: root(v[2]) && root(v[2]) === root(m[3]) && root(m[3]) !== root(m[1]) ? 'back' : 'to', A: m[1], B: m[3] }; },
    params: () => [[2.6, 50, 'to', 'ريال', 'دولار'], [9.55, 40, 'to', 'ريال', 'درهم'], [2.6, 130, 'back', 'ريال', 'دولار'], [2.2, 75, 'to', 'ريال', 'يورو'], [9.55, 382, 'back', 'ريال', 'درهم'], [9.75, 20, 'to', 'ريال', 'ريال سعودي'], [2, 90, 'back', 'ريال', 'جنيه'], [220, 15, 'to', 'ريال', 'روبية'], [400, 2000, 'back', 'ريال', 'ين']].map(([rate, v, k, A, B]) => ({ rate, v, k, A, B })),
    build: ({ rate, v, k, A, B }) => {
      const to = k === 'to'; const x = to ? v * rate : v / rate; const [f, t] = to ? [A, B] : [B, A]; const op = to ? '×' : '÷';
      return mk({ T: `${dec(v)} ${f}: كم ${t}؟ (1 ${A} = ${dec(rate)} ${B})`, G: to ? 'كل واحد يعطينا سعر الصرف: نضرب' : 'نرجع: نقسم على سعر الصرف', S: fig('سعر الصرف', [0, 12, 0, 8], [{ t: 'table', p: [1.6, 7.2], w: 8.8, h: 3.4, rows: [[A, '1', dec(to ? v : x)], [B, dec(rate), dec(to ? x : v)]], side: true }, { t: 'txt', p: [6, 2.6], s: `${op} ${dec(rate)}`, c: 'orange', size: 30 }, { t: 'txt', p: [6, 1], s: dec(x), c: 'red', size: 32 }], [{ say: `1 ${A} = ${dec(rate)} ${B}`, upto: 1 }, { ask: 'نضرب ولا نقسم؟ 🤔', say: `${to ? 'نضرب' : 'نقسم'}: ${dec(x)} ${t}` }]),
        q: `${dec(v)} ${op} ${dec(rate)}`, s: [[`1 ${A} = ${dec(rate)} ${B}`, 'سعر الصرف'], [`${dec(v)} ${op} ${dec(rate)}`, to ? 'نضرب في السعر' : 'نقسم على السعر'], [`${dec(x)} ${t}`, 'الجواب']], v: ev(to ? `${v}*${rate}` : `${v}/${rate}`, x), a: `${dec(x)} ${t}`, hook: 'مسافر ويبي يصرف فلوسه', table: [[A, '1', '10', dec(to ? v : x)], [B, dec(rate), dec(10 * rate), dec(to ? x : v)]], back: [`${dec(x)} ${to ? '÷' : '×'} ${dec(rate)} = ${dec(v)}`, 'نرجع ونتأكد'], slip: [dec(to ? v / rate : v * rate), to ? 'كل واحد يعطي أكثر من واحد: نضرب' : 'نرجع للعملة الأولى: نقسم'], ck: [`كم ${B} في 10 ${A}؟`, `10*${rate}`, 10 * rate, [rate, 10 + rate, 100 * rate]] });
    },
  });
  add({
    id: 'g9-wages', unit: U17, name: 'المكسب والأجور والعمولة', aliases: ['المكسب', 'الراتب', 'الاجر', 'العموله', 'الاجر الاضافي', 'صافي الراتب'], ways: ['story', 'steps', 'table'],
    read: (q) => {
      const p = q.before(/%/); if (q.has(/عموله/) && p !== null) { const L = without(q, [p]); if (L.length === 2) { const s = q.after(/باع|مبيعات\S*/) ?? Math.max(...L); return { k: 'com', b: without({ n: L }, [s])[0] ?? L[0], s, p }; } return L.length === 1 ? { k: 'com', b: 0, s: L[0], p } : null; }
      if (q.has(/اضافي/) && q.has(/ساع/) && q.n.length === 3) return { k: 'ot', h: q.n[0], r: q.n[1], o: q.n[2] }; return q.has(/راتب/) && p !== null && q.has(/خصم|استقطاع|تقاعد|ضريبه|صافي/) && q.n.length === 2 ? { k: 'net', b: without(q, [p])[0], p } : null;
    },
    params: () => [{ k: 'com', b: 300, s: 4000, p: 5 }, { k: 'ot', h: 40, r: 2, o: 6 }, { k: 'net', b: 650, p: 8 }, { k: 'com', b: 0, s: 2500, p: 12 }, { k: 'ot', h: 45, r: 1.8, o: 10 }, { k: 'net', b: 1200, p: 7 }, { k: 'com', b: 250, s: 6200, p: 3 }, { k: 'ot', h: 38, r: 2.5, o: 4 }, { k: 'net', b: 480, p: 6.5 }],
    build: ({ k, b, s, p, h: H, r, o }) => {
      const part = k === 'com' ? (s * p) / 100 : k === 'net' ? (b * p) / 100 : o * r * 1.5; const v = k === 'com' ? b + part : k === 'net' ? b - part : H * r + part; const vx = k === 'com' ? `${b}+${s}*${p}/100` : k === 'net' ? `${b}-${b}*${p}/100` : `${H}*${r}+${o}*${r}*1.5`; const base = k === 'ot' ? H * r : b; const bar = strip(3.4, 2, k === 'net' ? [[v, dec(v), 'green'], [Math.max(part, v * 0.16), dec(part), 'red', { dash: true }]] : [...(base ? [[base, dec(base), 'blue']] : []), [Math.max(part, base * 0.16), dec(part), 'orange']]);
      return mk({ T: { com: b ? `راتب ${dec(b)} وعمولة ${dec(p)}٪ على ${dec(s)}` : `عمولة ${dec(p)}٪ على ${dec(s)}`, ot: `${dec(H)} ساعة بـ ${dec(r)} و ${dec(o)} إضافية`, net: `راتب ${dec(b)} وخصم ${dec(p)}٪` }[k], G: { com: 'العمولة نسبة من المبيعات تنضاف للراتب', ot: 'الساعة الإضافية بساعة ونص', net: 'الصافي = الإجمالي ناقص الاستقطاع' }[k],
        S: fig('كم ياخذ؟', [0, 12, 0, 7], [{ t: 'txt', p: [6, 6.2], s: { com: b ? 'الراتب والعمولة' : 'العمولة', ot: 'الأجر العادي والإضافي', net: 'الصافي والاستقطاع' }[k], c: 'ink', size: 20 }, ...bar, { t: 'txt', p: [6, 1.6], s: `= ${dec(v)}`, c: 'red', size: 32 }], [{ say: k === 'net' ? 'الراتب كله هالشريط' : 'نبدأ بالجزء الثابت', upto: 1 + Math.min(2, bar.length) }, { ask: 'والجزء الثاني كم؟ 🤔', say: `${dec(part)}، والجواب ${dec(v)}` }]),
        q: times(vx), s: k === 'ot' ? [[`${dec(H)} × ${dec(r)} = ${dec(H * r)}`, 'الأجر العادي'], [`${dec(r)} × 1.5 = ${dec(r * 1.5)}`, 'أجر الساعة الإضافية'], [`${dec(o)} × ${dec(r * 1.5)} = ${dec(part)}`, 'أجر الإضافي'], [`${dec(H * r)} + ${dec(part)} = ${dec(v)}`, 'المجموع']] : k === 'com' ? [[`${dec(s)} × ${dec(p / 100, 4)} = ${dec(part)}`, 'العمولة'], ...(b ? [[`${dec(b)} + ${dec(part)}`, 'نضيفها على الراتب']] : []), [dec(v), 'المكسب']] : [[`${dec(b)} × ${dec(p / 100, 4)} = ${dec(part)}`, 'الاستقطاع'], [`${dec(b)} - ${dec(part)}`, 'نطرحه'], [dec(v), 'الصافي']],
        v: ev(vx, v), a: dec(v), hook: { com: 'بياع في محل عطور ياخذ نسبة من اللي يبيعه', ot: 'فني يشتغل بالساعة', net: 'موظف يستلم راتبه في آخر الشهر' }[k], slip: [dec(k === 'ot' ? (H + o) * r : k === 'com' ? (b + s) * (p / 100) : part), k === 'ot' ? 'الساعة الإضافية أغلى من العادية' : k === 'com' ? 'النسبة من المبيعات بس' : 'هذا المخصوم، مو الصافي'], ck: [k === 'ot' ? 'كم أجر الساعة الإضافية؟' : k === 'com' ? 'كم العمولة بس؟' : 'كم المخصوم؟', k === 'ot' ? `${r}*1.5` : k === 'com' ? `${s}*${p}/100` : `${b}*${p}/100`, k === 'ot' ? r * 1.5 : part, [v, p || r * 2, k === 'ot' ? r : part * 2]] });
    },
  });
  const interestRead = (q) => { const r = q.before(/%/); if (r === null || !q.has(/فائده|فوائد|استثمر|وديعه|بنك|قرض|اقترض|ادخر|مركب/)) return null; const t = q.has(/سنتين/) ? 2 : q.before(/سنوات|سنه|سنين|اعوام/) ?? q.after(/لمده|بعد/); const P = without(q, [r, t])[0]; return t && P ? { P, r, t } : null; };
  add({
    id: 'g9-simple-interest', unit: U17, name: 'الفائدة البسيطة', aliases: ['اقتراض النقود واستثمارها', 'الفائده البسيطه', 'القرض'], ways: ['steps', 'table', 'story'],
    read: (q) => (q.has(/مركب/) ? null : interestRead(q)),
    params: () => [[500, 4, 3], [1200, 5, 2], [800, 3, 5], [2500, 6, 4], [350, 2, 10], [6000, 3.5, 2], [900, 7, 3], [1500, 2.5, 6], [400, 8, 5], [3200, 4.5, 3]].map(([P, r, t]) => ({ P, r, t })),
    build: ({ P, r, t }) => {
      const one = (P * r) / 100; const I = one * t; const A = P + I; const k = Math.min(Math.max(1, Math.floor(t)), 6);
      return mk({ T: `فائدة بسيطة: ${dec(P)} بـ ${dec(r)}٪ لمدة ${dec(t)}`, G: 'كل سنة نفس الفائدة، محسوبة من المبلغ الأول', S: fig('الفائدة البسيطة', [-0.6, k + 0.6, 0, (P + one * k) * 1.18], range(0, k).map((i) => ({ t: 'bar', x0: i - 0.36, x1: i + 0.36, h: P + one * i, c: i ? 'green' : 'blue', s: dec(P + one * i), size: 17 })), [{ say: `نبدأ بـ ${dec(P)}`, upto: 1 }, { ask: 'كم يزيد كل سنة؟ 🤔', say: `نفس الزيادة: ${dec(one)} كل سنة` }], { ys: false, xs: range(0, k).map((i) => [i, String(i)]), grid: false }),
        q: `${dec(P)} × ${dec(r)} × ${dec(t)} ÷ 100`, s: [['المبلغ × المعدل × الزمن ÷ 100', 'قانون الفائدة البسيطة'], [`${dec(P)} × ${dec(r)} × ${dec(t)} ÷ 100`, 'نعوض'], [dec(I), 'الفائدة كلها'], [`${dec(P)} + ${dec(I)} = ${dec(A)}`, 'المبلغ النهائي']], v: [ev(`${P}*${r}*${t}/100`, I), ev(`${P}+${P}*${r}*${t}/100`, A)], a: `الفائدة ${dec(I)} والمجموع ${dec(A)}`, table: [['السنة', '1', '2', dec(t)], ['الفائدة', dec(one), dec(2 * one), dec(I)]], slip: [dec(one), 'هذي فائدة سنة وحدة بس'], hook: `شركة اقترضت ${dec(P)} ريال بمعدل ${dec(r)}٪ في السنة`, back: [`${dec(I)} ÷ ${dec(t)} = ${dec(one)}`, 'فائدة كل سنة'], ck: ['كم فائدة سنة وحدة؟', `${P}*${r}/100`, one, [I, A, r * t]] });
    },
  });
  add({
    id: 'g9-compound-interest', unit: U17, name: 'الفائدة المركبة', aliases: ['الفائده المركبه', 'الاستثمار المركب'], ways: ['compare', 'table', 'steps'],
    read: (q) => { const p = q.has(/مركب/) ? interestRead(q) : null; return p && Number.isInteger(p.t) ? p : null; },
    params: () => [[500, 4, 3], [1000, 5, 2], [2000, 3, 4], [750, 10, 3], [1500, 2, 5], [4000, 6, 2], [600, 8, 3], [250, 5, 6], [8000, 2.5, 3], [1200, 7, 2]].map(([P, r, t]) => ({ P, r, t })),
    build: ({ P, r, t }) => {
      const m = 1 + r / 100; const A = P * m ** t; const simple = P + (P * r * t) / 100;
      return mk({ T: `فائدة مركبة: ${dec(P)} بـ ${dec(r)}٪ لمدة ${t}`, G: 'كل سنة الفائدة تنحسب من المبلغ الجديد', S: stepsFig('الفائدة المركبة', P, m, t, 'سنة'), q: `${dec(P)} × ${dec(m, 4)}^${t}`, s: [[`1 + ${dec(r)}/100 = ${dec(m, 4)}`, 'المضاعف السنوي'], [`${dec(P)} × ${dec(m, 4)}^${t}`, `نضرب ${t} مرات`], [`≈ ${dec(A)}`, 'المبلغ النهائي'], [`${dec(A)} - ${dec(P)} = ${dec(r2(A) - P)}`, 'الفائدة']], v: ev(`${P}*(1+${r}/100)^${t}`, A), a: `≈ ${dec(A)}`, table: [['السنة', '0', '1', '2'], ['المبلغ', dec(P), dec(P * m), dec(P * m * m)]],
        cmp: [[`بسيطة: ${dec(simple)}`, 'نفس الفائدة كل سنة'], [`مركبة: ${dec(A)}`, 'الفائدة تكبر كل سنة']], slip: [dec(simple), 'هذي فائدة بسيطة: المركبة تنحسب من المبلغ الجديد'], hook: `حساب ادخار فيه ${dec(P)} ريال وما نسحب منه`, ck: ['كم يصير بعد سنة وحدة؟', `${P}*(1+${r}/100)`, P * m, [(P * r) / 100, P * m * m, P + r]] });
    },
  });
  add({
    id: 'g9-profit-loss', unit: U17, name: 'الربح والخسارة في البيع والشراء', aliases: ['البيع والشراء', 'الربح والخساره', 'نسبه الربح', 'سعر التكلفه وسعر البيع'], ways: ['story', 'picture', 'steps'],
    read: (q) => { if (q.before(/%/) !== null || q.n.length !== 2 || !q.has(/ربح|خساره|خسر/)) return null; const c = q.after(/اشتري|اشترى|شراه|شراء|شراها|شري|تكلفه|التكلفه/); const s = q.after(/باع|باعه|باعها|بيع|البيع/); return c !== null && s !== null && c !== s ? { c, s } : null; },
    params: () => [[40, 50], [25, 30], [80, 68], [120, 150], [15, 12], [200, 260], [60, 45], [32, 40], [500, 575], [18, 27]].map(([c, s]) => ({ c, s })),
    build: ({ c, s }) => {
      const d = s - c; const p = (d / c) * 100; const up = d > 0; const w = up ? 'الربح' : 'الخسارة'; const M = Math.max(c, s); const D = dec(Math.abs(d)); const Q = dec(Math.abs(p));
      return mk({ T: `اشترى بـ ${dec(c)} وباع بـ ${dec(s)}`, G: 'نسبة الربح أو الخسارة دايماً من سعر الشراء', S: fig(w, [0, 12, 0, 7], [...strip(4.2, 1.6, [[1, `الشراء ${dec(c)}`, 'blue']], { x1: 1 + (10 * c) / M }), ...strip(1.4, 1.6, [[1, `البيع ${dec(s)}`, up ? 'green' : 'red']], { x1: 1 + (10 * s) / M })], [{ say: `هذا سعر الشراء: ${dec(c)}`, upto: 2 }, { ask: up ? 'كم ربح؟ 🤔' : 'كم خسر؟ 🤔', say: `${w} ${D}، يعني ${Q}٪` }]),
        q: `(${dec(s)} - ${dec(c)}) ÷ ${dec(c)} × 100`, s: [[`${dec(M)} - ${dec(Math.min(s, c))} = ${D}`, w], [`${D} ÷ ${dec(c)} × 100`, 'من سعر الشراء'], [`${Q}%`, `نسبة ${w}`]], v: ev(`(${s}-${c})/${c}*100`, p), a: `${w} ${D}، ونسبته ${Q}%`, hook: `تاجر في سوق نزوى اشترى خنجر بـ ${dec(c)} ريال وباعه بـ ${dec(s)}`, back: [`${dec(c)} × ${dec(s / c, 4)} = ${dec(s)}`, 'نتأكد من سعر البيع'], slip: [`${D} ÷ ${dec(s)} × 100 = ${dec(Math.abs((d / s) * 100))}%`, 'قسم على سعر البيع، والمفروض الشراء'], ck: [`كم ${w} بالريال؟`, `${M}-${Math.min(s, c)}`, Math.abs(d), [Math.abs(p), s, c]] });
    },
  });
}
