// Khalfoun 5.13: grade 10, the short questions a class asks beside the exercises: the discriminant alone, how many
// solutions, a solution that keeps its root, جا and جتا from two sides or of 30, 45 and 60, the straight distance to a
// plane, a machine that multiplies and takes away, and the range between two quartiles. Each topic belongs to a lesson
// of the book (core/curriculum-om-9-10.js) beside the main one. See maths-lessons-om9a.js for what a template is.

export function om10e(add0, h) {
  const { show, dec, neg, sgn, gcd, fr, ev, fig, lines, mk, polyOf, fmtPoly, plug, without, frame, curve } = h;
  const add = (t) => add0({ grade: 10, ...t });
  const near = (v, k = 2) => (Math.abs(v * 10 ** k - Math.round(v * 10 ** k)) < 1e-7 ? dec(v, k) : `≈ ${dec(v, k)}`); const rad = (d) => (d * Math.PI) / 180;
  const cutRoot = (n) => { let s = 1; for (let i = 2; i * i <= n; i += 1) if (n % (i * i) === 0) s = i; return [s, n / (s * s)]; };
  const quadOf = (q) => { const e = q.runs.find((r) => /x\^2/.test(r) && !/y/.test(r)); if (!e) return null; const [L, R] = e.split('='); const a = polyOf(L); const b = R === undefined ? [0, 0, 0, 0] : polyOf(R.trim() || '0'); if (!a || !b) return null; const c = a.map((v, i) => v - b[i]); return c[2] && !c[3] && c.every(Number.isInteger) ? c.slice(0, 3) : null; };

  // ==================================================== 9 the discriminant, and how many solutions
  const U9 = 'المزيد من المعادلات';
  add({
    id: 'g10-disc', unit: U9, name: 'المميز وعدد الحلول', aliases: ['المميز', 'عدد حلول المعادله التربيعيه', 'اشاره المميز'], ways: ['steps', 'picture', 'table'],
    read: (q) => {
      const n = q.has(/(?:كم|عدد|وش عدد) (?:عدد )?(?:ال)?(?:حل|حلول|جذر|جذور)(?:ها|ه|ل)?(?=\s|$)/); const known = /ب ?(?:\^2|تربيع) ?- ?4 ?(?:\* ?)?ا ?(?:\* ?)?ج/.test(q.t);
      if (known) { const V = ['ا', 'ب', 'ج'].map((z) => new RegExp(`(?<![ء-ي])و?${z} ?= ?(-?\\d+)(?![\\d.])`).exec(q.t)); return V.every(Boolean) && +V[0][1] ? { c: [+V[2][1], +V[1][1], +V[0][1]], k: 'D', src: 'ب^2 - 4أج' } : null; }
      if ((!q.has(/مميز/) || q.has(/بالمميز|بالقانون|القانون/)) && !n) return null; if (!n && !q.has(/كم|احسب|اوجد|طلع|جيب|قيمه|ما (?:هو )?(?:ال)?مميز|وش/)) return null; const c = quadOf(q); return c ? { c, k: n ? 'n' : 'D' } : null;
    },
    params: () => [[[7, 4, 1], 'D'], [[1, -4, 4], 'n'], [[-3, 5, 2], 'D'], [[5, 2, 1], 'n'], [[-6, 1, 1], 'n'], [[9, 6, 1], 'D'], [[2, -7, 3], 'n'], [[1, 1, 3], 'D']].map(([c, k]) => ({ c, k })),
    build: ({ c, k }) => {
      const [c0, b, a] = c; const D = b * b - 4 * a * c0; const e = fmtPoly(c); const how = D < 0 ? 'ما لها حل حقيقي' : D === 0 ? 'حل واحد' : 'حلين'; const xv = -b / (2 * a); const f = (x) => a * x * x + b * x + c0; const w = Math.max(2, D > 0 ? Math.sqrt(D) / Math.abs(2 * a) + 1 : 2); const R = D < 0 ? [] : D === 0 ? [xv] : [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)];
      return mk({ T: k === 'n' ? `كم حل لـ ${e} = 0؟` : `مميز ${e} = 0`, G: 'المميز ب² - ٤أجـ: إشارته تقول كم حل قبل ما نحل', S: fig('المميز على الرسم', frame([[xv - w, f(xv - w)], [xv + w, f(xv)], [0, 0]], 0.08), [curve(f, xv - w, xv + w), ...R.map((r) => ({ t: 'pt', p: [r, 0], c: 'red', s: dec(r), dy: a > 0 ? 24 : -20 }))], [{ say: 'الحلول هي وين المنحنى يقطع محور السينات', upto: 1 }, { ask: 'كم مرة يقطعه؟ 🤔', say: `${D < 0 ? 'ولا مرة' : D === 0 ? 'يلمسه مرة' : 'مرتين'}: المميز ${D < 0 ? 'سالب' : D === 0 ? 'صفر' : 'موجب'}` }], { x: 'x', y: 'y' }),
        q: `${e} = 0`, s: [[`أ = ${show(a)}، ب = ${show(b)}، جـ = ${show(c0)}`, 'المعاملات'], [`${neg(b)}^2 - 4 × ${neg(a)} × ${neg(c0)}`, 'نعوض في المميز'], [`${b * b} ${sgn(-4 * a * c0)} = ${D}`, 'المميز'], [how, D < 0 ? 'سالب: ما ناخذ جذره' : D === 0 ? 'صفر: الحلين صاروا واحد' : 'موجب: مرة زائد ومرة ناقص']], v: ev(`(${b})^2-4*(${a})*(${c0})`, D), a: k === 'n' ? how : String(D),
        table: [['المميز', 'عدد الحلول'], ['موجب', '2'], ['صفر', '1'], ['سالب', 'ما فيه']], slip: [String(b * b + 4 * a * c0 === D ? D + 4 : b * b + 4 * a * c0), 'غلط في إشارة ٤أجـ'], ck: [`كم ${neg(b)} × ${neg(b)}؟`, `(${b})*(${b})`, b * b, [2 * b, b * b + 1, -b * b - 2]] });
    },
  });
  add({
    id: 'g10-formula-exact', unit: U9, name: 'الحل بصورة جذر بدون تقريب', aliases: ['الحل بالجذور', 'الحل بدون تقريب', 'القيمه الدقيقه للحل'], ways: ['steps', 'compare', 'question'],
    read: (q) => { if (!q.has(/بالجذور|بالجذر|بصوره (?:ال)?جذ|صوره (?:ال)?جذ|بدون تقريب|من غير تقريب|بدل(?:اله| له) (?:ال)?جذ|(?:ال)?(?:قيمه|قيم|حلول|حل) (?:ال)?(?:دقيقه|دقيق|مضبوط\S*)/)) return null; const c = quadOf(q); if (!c) return null; const D = c[1] * c[1] - 4 * c[2] * c[0]; return D > 0 && !Number.isInteger(Math.sqrt(D)) ? { c } : null; },
    params: () => [[-4, -2, 1], [1, -6, 1], [-1, 2, 2], [2, 4, 1], [-3, 2, 1], [1, 5, 1], [-5, -4, 2], [-2, -1, 1]].map((c) => ({ c })),
    build: ({ c }) => {
      const k = c[2] < 0 ? -1 : 1; const [c0, b, a] = c.map((v) => v * k || 0); const D = b * b - 4 * a * c0; const [s, r] = cutRoot(D); const g = gcd(gcd(b, s), 2 * a); const [B, Z, N] = [-b / g || 0, s / g, (2 * a) / g]; const root = `${Z > 1 ? Z : ''}√(${r})`; const top = B ? `${B} ± ${root}` : `± ${root}`; const A = N === 1 ? `x = ${top}` : `x = (${top})/${N}`; const e = fmtPoly(c);
      return mk({ T: `${e} = 0 بصورة جذر`, G: 'نخلي الجذر مكانه ونبسطه: هذا الجواب المضبوط', S: lines('الحل بصورة جذر', [[`${e} = 0`, 'السؤال', 'blue'], [`x = (${-b} ± √(${D}))/${2 * a}`, 'الصيغة', 'orange'], ...(s > 1 ? [[`√(${D}) = ${s}√(${r})`, 'نبسط الجذر', 'green']] : []), [A, 'الجواب', 'red']]), q: `${e} = 0`, s: [[`${neg(b)}^2 - 4 × ${neg(a)} × ${neg(c0)} = ${D}`, 'المميز'], [`x = (${-b} ± √(${D}))/${2 * a}`, 'الصيغة'], ...(s > 1 ? [[`√(${D}) = ${s}√(${r})`, `${D} = ${s * s} × ${r}`]] : []), [A, g > 1 ? `نختصر على ${g}` : 'ما يختصر أكثر']],
        v: [ev(plug(fmtPoly([c0, b, a]), { x: `((${B}+${Z}*sqrt(${r}))/${N})` }), 0), ev(plug(fmtPoly([c0, b, a]), { x: `((${B}-${Z}*sqrt(${r}))/${N})` }), 0)], a: A, slip: [s > 1 ? `√(${D}) = ${s * s}√(${r})` : `x = (${b} ± √(${D}))/${2 * a}`, s > 1 ? 'طلع المربع نفسه بدل جذره' : 'نسى يغير إشارة ب'], ck: ['كم المميز؟', `(${b})^2-4*(${a})*(${c0})`, D, [b * b + 4 * a * c0 === D ? D + 8 : b * b + 4 * a * c0, D + 4, D - 1]] });
    },
  });

  // ==================================================== 11 جا، جتا، ظا
  const U11 = 'المثلث القائم الزاوية'; const RN = { s: 'جا', c: 'جتا', t: 'ظا' }; const SAY = { s: 'المقابل ÷ الوتر', c: 'المجاور ÷ الوتر', t: 'المقابل ÷ المجاور' };
  const ratio = (q) => (q.has(/كوساين|كوسين|جتا|جيب (?:ال)?تمام/) ? 'c' : q.has(/(?:^|\s)(?:ال)?(?:تان|ظا|ظل)(?=\s|$)/) ? 't' : q.has(/ساين|(?:^|\s)(?:ال)?(?:جا|جيب)(?=\s|$)/) ? 's' : null);
  const EXACT = { s: { 0: '0', 30: '1/2', 45: '√(2)/2', 60: '√(3)/2', 90: '1' }, c: { 0: '1', 30: '√(3)/2', 45: '√(2)/2', 60: '1/2', 90: '0' }, t: { 0: '0', 30: '√(3)/3', 45: '1', 60: '√(3)' } };
  add({
    id: 'g10-trig-ratio', unit: U11, name: 'قيمة جا وجتا وظا', aliases: ['النسبه من ضلعين', 'جا وجتا للزوايا الخاصه', 'الزوايا الخاصه', 'قيمه الجيب'], ways: ['picture', 'steps', 'table'],
    read: (q) => {
      const r = ratio(q); if (!r || q.has(/قانون|مساح|معكوس|\^|[xy]|شجره|برج|عمود|سلم|عصا/)) return null; const S = {}; for (const [k, w] of [['h', 'وتر'], ['o', 'مقابل'], ['a', 'مجاور']]) { const m = new RegExp(`(?:ال)?${w}\\S*\\s*(?:=|طوله|هو|يساوي|له)?\\s*(\\d+(?:\\.\\d+)?)`).exec(q.t); if (m) S[k] = +m[1]; }
      if (Object.keys(S).length === 2 && q.n.length === 2 && !q.has(/زاويه \d|درجه|°/)) { if (S.h && Math.max(S.o || 0, S.a || 0) >= S.h) return null; const need = { s: ['o', 'h'], c: ['a', 'h'], t: ['o', 'a'] }[r]; const full = { h: S.h ?? Math.hypot(S.o, S.a), o: S.o ?? Math.sqrt(S.h ** 2 - S.a ** 2), a: S.a ?? Math.sqrt(S.h ** 2 - S.o ** 2) }; return need.every((k) => Number.isInteger(full[k] * 10)) ? { r, ...S } : null; }
      if (Object.keys(S).length || q.n.length !== 1 || q.t.split(' ').length > 9) return null; const A = q.n[0]; return A >= 0 && A <= 90 && !(r === 't' && A === 90) && new RegExp(`(?:ساين|كوساين|جا|جتا|جيب|تمام|تان|ظا|ظل)\\S*(?: (?:ال)?زاويه)? ${A}(?!\\d)`).test(q.t) ? { r, A } : null;
    },
    params: () => [{ r: 's', o: 3, h: 5 }, { r: 'c', A: 60 }, { r: 't', o: 5, a: 12 }, { r: 's', A: 45 }, { r: 'c', a: 8, h: 10 }, { r: 't', A: 60 }, { r: 'c', o: 6, h: 10 }, { r: 's', A: 30 }, { r: 't', A: 45 }],
    build: ({ r, A, o, a, h: H }) => {
      if (A !== undefined) {
        const f = { s: Math.sin, c: Math.cos, t: Math.tan }[r]; const v = f(rad(A)); const X = EXACT[r][A]; const ans = X ? (/√/.test(X) ? `${X} ≈ ${dec(v)}` : X) : near(v, 4); const half = A === 30 || A === 60; const P = A === 45 ? [[2, 1], [7, 1], [7, 6]] : A === 0 || A === 90 ? [[2, 1], [9, 1], [9, 5]] : [[2, 1], [2 + 7 * Math.min(1, 1 / Math.max(0.6, Math.tan(rad(A)))) * 0.95, 1], [2 + 7 * Math.min(1, 1 / Math.max(0.6, Math.tan(rad(A)))) * 0.95, 1 + Math.min(6, 7 * Math.min(1, 1 / Math.max(0.6, Math.tan(rad(A)))) * 0.95 * Math.tan(rad(A)))]];
        const side = A === 45 ? ['1', '1', '√(2)'] : A === 30 ? ['√(3)', '1', '2'] : A === 60 ? ['1', '√(3)', '2'] : ['المجاور', 'المقابل', 'الوتر'];
        return mk({ T: `${RN[r]} ${dec(A)}°`, G: X ? (half ? 'نص مثلث متساوي الأضلاع: ١، ٢، √٣' : A === 45 ? 'نص مربع: ضلعين ١ و١ والوتر √٢' : 'نشوف وش يصير للمثلث لما الزاوية توصل الطرف') : 'النسبة ثابتة للزاوية نفسها، كبر المثلث أو صغر', S: fig(`${RN[r]} ${dec(A)}°`, [0, 12, 0, 8], [{ t: 'poly', p: P, c: 'blue' }, { t: 'seg', p: [P[0], P[1]], c: 'green', s: side[0] }, { t: 'seg', p: [P[1], P[2]], c: 'red', s: side[1] }, { t: 'seg', p: [P[0], P[2]], c: 'orange', s: side[2], side: -1 }, ...(A > 0 && A < 90 ? [{ t: 'ang', p: P[0], a: P[1], b: P[2], s: `${dec(A)}°`, c: 'purple' }] : [])], [{ say: 'مثلث قائم فيه هالزاوية', upto: 1 }, { ask: `${RN[r]} يعني أي ضلع على أي ضلع؟ 🤔`, say: SAY[r] }]),
          q: `${RN[r]} ${dec(A)}°`, s: [[`${RN[r]} = ${SAY[r]}`, 'التعريف'], ...(X && A > 0 && A < 90 ? [[`${RN[r]} ${dec(A)}° = ${r === 's' ? `${side[1]} ÷ ${side[2]}` : r === 'c' ? `${side[0]} ÷ ${side[2]}` : `${side[1]} ÷ ${side[0]}`}`, 'من المثلث الخاص']] : []), [ans, X ? 'القيمة المضبوطة' : 'بالحاسبة، وهي على نظام الدرجات']], v: ev(`${{ s: 'sin', c: 'cos', t: 'tan' }[r]}(${A})`, v), a: ans, table: [['الزاوية', '30', '45', '60'], ['جا', '1/2', '√(2)/2', '√(3)/2'], ['جتا', '√(3)/2', '√(2)/2', '1/2'], ['ظا', '√(3)/3', '1', '√(3)']], slip: [r === 't' ? `ظا ${dec(A)}° = جا ÷ الوتر` : `${RN[r]} ${dec(A)}° = ${EXACT[r === 's' ? 'c' : 's'][A] || near(r === 's' ? Math.cos(rad(A)) : Math.sin(rad(A)), 4)}`, r === 't' ? 'الظل ما فيه الوتر' : 'خلط بين جا وجتا'], ck: ['كم الزاوية الحادة الثانية؟', `90-${A}`, 90 - A, [A === 45 ? 60 : A, 180 - A, 100 - A]] });
      }
      const F = { h: H ?? Math.hypot(o, a), o: o ?? Math.sqrt(H * H - a * a), a: a ?? Math.sqrt(H * H - o * o) }; const [p, d] = r === 's' ? [F.o, F.h] : r === 'c' ? [F.a, F.h] : [F.o, F.a]; const made = r === 't' ? H !== undefined : (r === 's' ? o : a) === undefined || H === undefined; const w = 7; const k = Math.min(1, 5.6 / ((F.o / F.a) * w)); const P = [[2, 1], [2 + w * k, 1], [2 + w * k, 1 + w * k * (F.o / F.a)]]; const lab = (z) => dec(F[z]); const ans = fr(Math.round(p * 10), Math.round(d * 10));
      const third = r === 't' ? (o === undefined ? 'o' : 'a') : H === undefined ? 'h' : r === 's' ? 'o' : 'a'; const sq = (z) => `${lab(z)}^2`;
      return mk({ T: `${RN[r]} من ${[o && `المقابل ${dec(o)}`, a && `المجاور ${dec(a)}`, H && `الوتر ${dec(H)}`].filter(Boolean).join(' و')}`, G: `${RN[r]} = ${SAY[r]}`, S: fig(`${RN[r]} من ضلعين`, [0, 12, 0, 8], [{ t: 'poly', p: P, c: 'blue' }, { t: 'seg', p: [P[0], P[1]], c: 'green', s: a || (made && third === 'a') ? lab('a') : 'المجاور' }, { t: 'seg', p: [P[1], P[2]], c: 'red', s: o || (made && third === 'o') ? lab('o') : 'المقابل' }, { t: 'seg', p: [P[0], P[2]], c: 'orange', s: H || (made && third === 'h') ? lab('h') : 'الوتر', side: -1 }], [{ say: 'نسمي الأضلاع من الزاوية', upto: 1 }, { ask: `${RN[r]}: أي ضلع على أي ضلع؟ 🤔`, say: SAY[r] }]),
        q: `${RN[r]} = ${dec(p)}/${dec(d)}`, s: [[`${RN[r]} = ${SAY[r]}`, 'التعريف'], ...(made ? [[third === 'h' ? `√(${sq('o')} + ${sq('a')}) = ${lab('h')}` : `√(${sq('h')} - ${sq(third === 'o' ? 'a' : 'o')}) = ${lab(third)}`, 'الضلع الناقص بفيثاغورث']] : []), [`${RN[r]} = ${dec(p)}/${dec(d)}`, 'نعوض'], [ans, 'أبسط صورة']], v: ev(`${p}/${d}`, p / d), a: ans, slip: [fr(Math.round(d * 10), Math.round(p * 10)), 'قلب الكسر'], ck: ['كم مجموع الزاويتين الحادتين؟', '180-90', 90, [180, 45, 60]] });
    },
  });
  add({
    id: 'g10-sight-line', unit: U11, name: 'المسافة المباشرة من زاوية الارتفاع', aliases: ['خط النظر', 'المسافه المباشره', 'البعد المباشر', 'طول الحبل من زاويه الارتفاع'], ways: ['story', 'picture', 'steps'],
    read: (q) => {
      if (!q.has(/زاوي/) || !q.has(/مباشر|خط (?:ال)?نظر|طول (?:ال)?(?:حبل|خيط|سلك|كيبل)/) || q.n.length !== 2) return null; const A = q.before(/درجه|°/) ?? q.after(/زاويه (?:ال)?(?:ارتفاع|انخفاض|ميل)\S*(?: \S+){0,3}?/) ?? q.after(/زاوي\S*/); if (!A || A >= 90) return null; const v = without(q, [A])[0];
      const H = q.has(/(?:ارتفاعه|ارتفاعها|علي ارتفاع|تطير علي|يطير علي|طوله|طولها|ارتفاع (?:ال)?(?!زاوي)[ء-ي]+) (?:هو )?\d/) && q.after(/ارتفاعه|ارتفاعها|علي ارتفاع|ارتفاع/) === v; return H ? { A, h: v } : q.has(/بعيد|يبعد|تبعد|بعده|البعد (?:ال)?افقي|افقي/) ? { A, d: v } : null;
    },
    params: () => [{ A: 30, h: 1000 }, { A: 60, d: 20 }, { A: 40, h: 12 }, { A: 25, d: 50 }, { A: 53, h: 40 }, { A: 35, d: 15 }],
    build: ({ A, h: H, d }) => {
      const up = H !== undefined; const g = up ? H : d; const x = up ? H / Math.sin(rad(A)) : d / Math.cos(rad(A)); const f = up ? 'جا' : 'جتا'; const t = Math.tan(rad(A)); const w = Math.min(8, 6 / t); const P = [[1.8, 1], [1.8 + w, 1], [1.8 + w, 1 + w * t]];
      return mk({ T: `زاوية الارتفاع ${dec(A)}° و${up ? 'الارتفاع' : 'البعد الأفقي'} ${dec(g)} م: كم المسافة المباشرة؟`, G: 'المسافة المباشرة هي الوتر، مو الضلع الأفقي', S: fig('خط النظر', [0, 12, 0, 8], [{ t: 'poly', p: P, c: 'dim' }, { t: 'seg', p: [P[0], P[1]], c: up ? 'ink' : 'green', s: up ? '' : `${dec(d)} م` }, { t: 'seg', p: [P[1], P[2]], c: up ? 'green' : 'ink', s: up ? `${dec(H)} م` : '' }, { t: 'seg', p: [P[0], P[2]], c: 'red', s: '?', side: -1 }, { t: 'ang', p: P[0], a: P[1], b: P[2], s: `${dec(A)}°`, c: 'orange' }], [{ say: 'من عيننا لين الشي مباشرة: هذا الوتر', upto: 4 }, { ask: `عندنا ${up ? 'المقابل' : 'المجاور'} ونبي الوتر: أي نسبة؟ 🤔`, say: `${f}، والجواب ${near(x)} متر` }]),
        q: `${f} ${dec(A)}° = ${dec(g)}/x`, s: [[`${up ? 'الارتفاع مقابل' : 'البعد الأفقي مجاور'}، والمباشرة وتر`, 'نرسم المثلث'], [`${f} ${dec(A)}° = ${dec(g)}/x`, `${f} = ${up ? 'المقابل' : 'المجاور'} ÷ الوتر`], [`x = ${dec(g)} ÷ ${f} ${dec(A)}°`, 'نقسم'], [`${near(x)} م`, 'الجواب']], v: ev(`${g}/${up ? 'sin' : 'cos'}(${A})`, x), a: `${near(x)} م`, slip: [`${near(up ? H / t : d * t)} م`, up ? 'هذا البعد الأفقي، مو المباشر' : 'هذا الارتفاع، مو المسافة المباشرة'], ck: ['كم الزاوية الثالثة في المثلث؟', `90-${A}`, 90 - A, [A === 45 ? 60 : A, 180 - A, 90]] });
    },
  });

  // ==================================================== 8 a function as a machine
  add({
    id: 'g10-machine', unit: 'الدوال', name: 'الدالة مكينة: ندخل ويطلع', aliases: ['مكينه الدوال', 'اله الدوال', 'مدخل ومخرج الداله'], ways: ['story', 'table', 'steps'],
    read: (q) => {
      if (!q.has(/(?:^|\s)(?:ال)?(?:اله|مكينه|ماكينه)(?=\s|$)/)) return null; const O = []; const re = /(تضرب|يضرب|نضرب|تضربه|\*) (?:\S+ )?(?:في |ب ?)?(\d+)|(تجمع|تزيد|تضيف|يزيد|نزيد|تزود|\+) (?:عليه |له |\S+ )?(?:ب ?)?(\d+)|(تطرح|تنقص|ينقص|نطرح|-) (?:منه |\S+ )?(?:ب ?)?(\d+)|(تقسم|يقسم|نقسم|\/) (?:\S+ )?(?:علي )?(\d+)/g; let m;
      while ((m = re.exec(q.t))) O.push(m[1] ? ['*', +m[2]] : m[3] ? ['+', +m[4]] : m[5] ? ['-', +m[6]] : ['/', +m[8]]); if (!O.length || O.length > 3) return null; const L = without(q, O.map((z) => z[1])); if (L.length !== 1) return null; const back = q.has(/كم (?:ا)?دخل|وش (?:ا)?دخل/) && q.has(/طلع \S*\s?\d/);
      return back ? { ops: O, y: L[0] } : q.has(/دخل|حطينا|نحط|تدخل/) ? { ops: O, x: L[0] } : null;
    },
    params: () => [{ ops: [['*', 3], ['-', 4]], x: 5 }, { ops: [['+', 2], ['*', 4]], x: 3 }, { ops: [['*', 2], ['+', 7]], y: 19 }, { ops: [['/', 2], ['+', 5]], x: 12 }, { ops: [['*', 5], ['-', 1]], y: 24 }, { ops: [['-', 3], ['*', 6]], x: 10 }],
    build: ({ ops, x, y }) => {
      const step = (v, [o, n]) => (o === '*' ? v * n : o === '/' ? v / n : o === '+' ? v + n : v - n); const inv = { '*': '/', '/': '*', '+': '-', '-': '+' }; const back = y !== undefined; const chain = back ? [...ops].reverse().map(([o, n]) => [inv[o], n]) : ops; const from = back ? y : x; const V = chain.reduce((L, o) => [...L, step(L.at(-1), o)], [from]); const res = V.at(-1); const SG = { '*': '×', '/': '÷', '+': '+', '-': '-' };
      const n = ops.length; const W = 14 / (2 * n + 1); const row = back ? [...V].reverse() : V; const items = row.flatMap((v, i) => [{ t: 'txt', p: [1 + W * (2 * i + 0.5), 3], s: back && i === 0 ? '?' : !back && i === n ? '?' : dec(v), c: i === 0 ? 'blue' : i === n ? 'red' : 'ink', size: 28 }, ...(i < n ? [{ t: 'poly', p: [[1 + W * (2 * i + 1.05), 1.9], [1 + W * (2 * i + 1.95), 1.9], [1 + W * (2 * i + 1.95), 4.1], [1 + W * (2 * i + 1.05), 4.1]], c: 'orange' }, { t: 'txt', p: [1 + W * (2 * i + 1.5), 3], s: `${SG[ops[i][0]]} ${ops[i][1]}`, c: 'orange', size: 26 }] : [])]);
      const ex = chain.map(([o, k], i) => [`${neg(dec(V[i]))} ${SG[o]} ${k} = ${dec(V[i + 1])}`, back ? `عكس ${SG[inv[o]]} هو ${SG[o]}` : 'حسب ترتيب المكينة']); const expr = chain.reduce((s, [o, k]) => `(${s}${o}${k})`, `(${from})`); const rule = ops.map(([o, k]) => `${SG[o]} ${k}`).join(' ثم ');
      return mk({ T: back ? `المكينة ${rule}: طلع ${dec(y)}، كم دخل؟` : `المكينة ${rule}: دخل ${dec(x)}، كم يطلع؟`, G: 'الدالة مكينة: كل عدد يدخل يطلع له عدد واحد', S: fig('مكينة الدالة', [0, 16, 0, 6], items, [{ say: 'العدد يدخل من جهة ويطلع من الثانية' }, { ask: back ? 'نرجع من الآخر: وش العكس؟ 🤔' : 'كم يطلع؟ 🤔', say: `${back ? 'دخل' : 'طلع'} ${dec(res)}` }]), q: `${dec(from)}${chain.map(([o, k]) => ` ${SG[o]} ${k}`).join(' ثم')}`, s: [...ex, [dec(res), back ? 'اللي دخل' : 'اللي يطلع']], v: ev(expr, res), a: dec(res), table: [['يدخل', '1', '2', '3', '4'], ['يطلع', ...[1, 2, 3, 4].map((v) => dec(ops.reduce(step, v)))]], slip: [dec(back ? ops.reduce(step, y) : [...ops].reverse().reduce(step, x)) === dec(res) ? dec(res + 1) : dec(back ? ops.reduce(step, y) : [...ops].reverse().reduce(step, x)), back ? 'مشى مع المكينة بدل ما يرجع' : 'قلب ترتيب الخطوات'], back: back ? [ops.reduce((s, [o, k]) => `(${s} ${SG[o]} ${k})`, dec(res)).replace(/^\((.*)\)$/, '$1') + ` = ${dec(y)}`, 'ندخله ونتأكد'] : undefined, ck: ['لو دخل 0 كم يطلع؟', ops.reduce((s, [o, k]) => `(${s}${o}${k})`, '(0)'), ops.reduce(step, 0), [ops.reduce(step, 1), ops.reduce(step, 0) + 3, ops.reduce(step, 0) - 2]] });
    },
  });

  // ==================================================== 5 the range between the quartiles, when they are given
  add({
    id: 'g10-iqr', unit: 'القياسات والمقاييس الإحصائية', name: 'المدى الربيعي من الربيعين', aliases: ['المدي بين الربيعين', 'الفرق بين الربيعين'], ways: ['picture', 'steps', 'question'],
    read: (q) => { if (!q.has(/ربيع/) || q.n.length !== 2 || !q.has(/مدي|فرق/)) return null; const a = q.after(/ربيع\S* (?:ال)?(?:اول|ادني|اصغر|سفلي)/); const b = q.after(/ربيع\S* (?:ال)?(?:ثالث|اعلي|اكبر|علوي)/); return a !== null && b !== null && b > a ? { a, b } : null; },
    params: () => [[12, 20], [35, 52], [4.5, 11], [60, 78], [7, 15], [140, 165]].map(([a, b]) => ({ a, b })),
    build: ({ a, b }) => mk({ T: `الربيع الأدنى ${dec(a)} والأعلى ${dec(b)}: كم المدى الربيعي؟`, G: 'المدى الربيعي عرض الصندوق: فيه نص البيانات اللي في الوسط', S: fig('المدى الربيعي', [0, 12, 0, 6], [{ t: 'seg', p: [[1, 3], [3.5, 3]], c: 'ink' }, { t: 'seg', p: [[8.5, 3], [11, 3]], c: 'ink' }, { t: 'poly', p: [[3.5, 2], [8.5, 2], [8.5, 4], [3.5, 4]], c: 'blue' }, { t: 'txt', p: [3.5, 1.2], s: dec(a), c: 'blue', size: 24 }, { t: 'txt', p: [8.5, 1.2], s: dec(b), c: 'blue', size: 24 }, { t: 'seg', p: [[3.5, 4.8], [8.5, 4.8]], c: 'red', s: '?', arrow: true }], [{ say: 'الصندوق من الربيع الأدنى للأعلى', upto: 5 }, { ask: 'كم عرض الصندوق؟ 🤔', say: `${dec(b)} - ${dec(a)} = ${dec(b - a)}` }]), q: `${dec(b)} - ${dec(a)}`, s: [[`الربيع الأعلى ${dec(b)}، والأدنى ${dec(a)}`, 'المعطى'], [`${dec(b)} - ${dec(a)}`, 'الأعلى ناقص الأدنى'], [dec(b - a), 'المدى الربيعي']], v: ev(`${b}-${a}`, b - a), a: dec(b - a), slip: [dec(a + b), 'جمع بدل ما يطرح'], ck: ['كم نص هالفرق؟', `(${b}-${a})/2`, (b - a) / 2, [b - a, (a + b) / 2, b]] }),
  });
}
