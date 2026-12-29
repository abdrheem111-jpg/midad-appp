// Khalfoun 5.13: Oman's grade 9 maths, semester 1 (the 2026 student book: 9 units, 40 lessons), as lesson
// templates for core/maths-lessons.js. The order of units and lessons follows the ministry's book; every
// word, number, example and drawing here is our own. A template is as before (params → build) and also says:
//   ways   the strategies (core/explain-ways.js ids) that suit it, best first,
//   read   a teacher's own question (core/om-read.js) → its parameters, or null,
// and build() may add slip (the common mistake with THESE numbers), hook (the same maths in an Omani day),
// back (the check, going backwards), table (rows) and act on a worked line (a living move, core/alive).
// Pure and deterministic. The helpers are handed in, so there is no circular import.

export function om9a(add0, h) {
  const { range, show, neg, sgn, gcd, r2, ev, fig, polyOf, linearOf, reduceSteps, primesOf, evalExpr } = h;
  const add = (t) => add0({ grade: 9, ...t });

  // ==================================================== 1 numbers
  const U1 = 'أنواع الأعداد والعمليات عليها';
  const KINDS = [['sqrt(2)', 0], ['5', 1], ['-8', 1], ['3/8', 1], ['sqrt(49)', 1], ['pi', 0], ['0.75', 1], ['sqrt(10)', 0], ['-2/3', 1], ['sqrt(81)', 1], ['sqrt(15)', 0], ['0', 1]];
  add({
    id: 'g9-number-kinds', unit: U1, name: 'أنواع الأعداد', aliases: ['الاعداد النسبيه', 'الاعداد غير النسبيه', 'نسبي وغير نسبي', 'انواع الاعداد'], ways: ['compare', 'picture', 'question'],
    read: (q) => { if (!q.has(/نسبي|نوع العدد|صنف/) || q.has(/نسبيه? مئويه/)) return null; const m = /sqrt\s*\(?(\d+)\)?|(-?\d+\/\d+)|\b(pi)\b|(-?\d+(?:\.\d+)?)/.exec(q.t); return m ? { v: m[1] ? `sqrt(${m[1]})` : m[2] || m[3] || m[4] } : null; },
    params: () => KINDS.map(([v]) => ({ v })),
    build: ({ v }) => {
      const x = evalExpr(v); const root = /^sqrt\((\d+)\)$/.exec(v); const whole = Number.isInteger(x); const rational = whole || (!root && v !== 'pi'); const kind = whole ? (x >= 1 ? 'طبيعي، يعني صحيح ونسبي' : 'صحيح، يعني نسبي') : rational ? 'نسبي، مو صحيح' : 'غير نسبي';
      const t = root ? `√${root[1]}` : v === 'pi' ? 'π' : v; const s = root ? Math.floor(x) : 0;
      return {
        title: `العدد ${t}: من أي نوع؟`, goal: 'النسبي ينكتب كسر، وغير النسبي ما ينكتب كسر أبداً',
        scene: fig(`وين مكان ${t}؟`, [0, 16, 0, 10], [
          { t: 'poly', p: [[0.4, 0.6], [15.6, 0.6], [15.6, 9.4], [0.4, 9.4]], c: 'dim' }, { t: 'txt', p: [13.3, 8.6], s: 'الأعداد الحقيقية', c: 'dim', size: 18 },
          { t: 'poly', p: [[1, 1.2], [10.6, 1.2], [10.6, 7.6], [1, 7.6]], c: 'blue' }, { t: 'txt', p: [9.4, 6.9], s: 'نسبية', c: 'blue' }, { t: 'poly', p: [[1.5, 1.7], [8, 1.7], [8, 6.2], [1.5, 6.2]], c: 'green' }, { t: 'txt', p: [6.9, 5.5], s: 'صحيحة', c: 'green' },
          { t: 'poly', p: [[2, 2.2], [5.4, 2.2], [5.4, 4.8], [2, 4.8]], c: 'orange' }, { t: 'txt', p: [4.3, 4.1], s: 'طبيعية', c: 'orange' }, { t: 'txt', p: [13.2, 2], s: 'غير نسبية', c: 'red' },
          { t: 'pt', p: rational ? (whole ? (x >= 1 ? [3.6, 3] : [6.8, 3]) : [9.4, 3.4]) : [13.2, 4.6], s: t, c: 'red', size: 30, dy: -28 },
        ], [{ say: 'كل عدد له بيت: نرسم بيوت الأعداد', upto: 2 }, { say: 'النسبية جواها الصحيحة، والصحيحة جواها الطبيعية', upto: 9 }, { ask: `وين نحط ${t}؟ 🤔`, say: `${t}: ${kind}` }]),
        example: { q: `هل ${t} عدد نسبي؟`, steps: [{ expr: root || v === 'pi' ? `${root ? `√(${root[1]})` : 'π'} = ${whole ? x : `${x.toFixed(4)}...`}` : t, why: root ? (whole ? 'الجذر طلع صحيح' : `بين ${s} و ${s + 1}، والأرقام ما تنتهي وما تتكرر`) : v === 'pi' ? 'الأرقام ما تنتهي وما تتكرر' : 'العدد' }, ...(rational && !whole ? [{ expr: `${t} = ${show(x)}`, why: 'ينكتب كسر بسطه ومقامه صحيحين' }] : whole ? [{ expr: `${x} = ${x}/1`, why: 'كل عدد صحيح ينكتب كسر' }] : []), { expr: `${t}: ${kind}`, why: 'الجواب' }], verify: ev(v, x) },
        ans: kind, slip: { wrong: root && whole ? `√(${root[1]}) غير نسبي لأن عليه جذر` : root ? `√(${root[1]}) نسبي لأنه = ${r2(x)}` : v === 'pi' ? 'π = 22/7 يعني نسبي' : `${t} غير نسبي`, why: root && whole ? 'مو كل جذر غير نسبي: المربع الكامل جذره صحيح' : rational ? 'أي عدد ينكتب كسر فهو نسبي' : 'هذا تقريب بس، والعدد نفسه ما ينتهي' },
        cmp: [[`√(49) = 7 = 7/1`, 'نسبي: انكتب كسر'], [`√(7) = 2.6457...`, 'غير نسبي: ما ينتهي ولا يتكرر']],
        check: { q: `بين أي عددين صحيحين يقع ${t}؟ العدد الأصغر أو المساوي:`, verify: ev(`${Math.floor(x)} + 0`, Math.floor(x)), answer: String(Math.floor(x)), wrong: [Math.floor(x) + 1, Math.floor(x) - 1, Math.floor(x) + 2] },
      };
    },
  });
  const pf = (n) => primesOf(n); const pows = (l) => { const m = new Map(); for (const p of l) m.set(p, (m.get(p) || 0) + 1); return [...m].map(([p, k]) => (k > 1 ? `${p}^${k}` : `${p}`)).join(' × '); };
  add({
    id: 'g9-primes', unit: U1, name: 'التحليل إلى العوامل الأولية', aliases: ['الاعداد الاوليه', 'العوامل الاوليه', 'شجره العوامل', 'عوامل اوليه'], ways: ['picture', 'steps', 'reverse'],
    read: (q) => { const n = q.n.find((v) => Number.isInteger(v) && v >= 4 && v <= 100000); return n && q.has(/اولي|شجره العوامل/) && !q.has(/المشترك/) && q.n.length === 1 ? { n } : null; },
    params: () => [12, 18, 20, 24, 30, 36, 40, 45, 48, 54, 60, 72, 75, 84, 90, 100, 120, 126, 140, 180].map((n) => ({ n })),
    build: ({ n }) => {
      const p = pf(n); const steps = [{ expr: `${n}`, why: 'نقسم على أصغر عدد أولي كل مرة' }]; let left = n; const done = [];
      for (const q of p.slice(0, -1)) { left /= q; done.push(q); steps.push({ expr: `${n} = ${done.join(' × ')} × ${left}`, why: `${left * q} ÷ ${q} = ${left}` }); }
      const last = pows(p); if (p.length < 2) return { title: `العدد ${n} أولي`, goal: 'الأولي ما ينقسم إلا على ١ وعلى نفسه', scene: { kind: 'numberline', data: { start: 0, steps: [Math.min(19, n)] } }, example: { q: `${n}`, steps: [{ expr: `${n}`, why: 'جربنا كل عدد أولي لين جذره' }, { expr: `${n} = 1 × ${n}`, why: 'ما انقسم: عدد أولي' }], verify: ev(`1*${n}`, n) }, ans: 'عدد أولي', check: { q: `${n} × 2 = ؟`, verify: ev(`${n}*2`, 2 * n), answer: String(2 * n), wrong: [n, n + 2, 3 * n] } };
      const four = p.length === 4 ? { parts: [[p[0], p[2]], [p[1], p[3]]] } : null;
      return {
        title: `عوامل ${n} الأولية`, goal: 'نفكك العدد لين ما يبقى إلا أعداد أولية', scene: n <= 500 && p.length <= 7 ? { kind: 'factors', data: { n } } : fig(`${n}`, [0, 10, 0, 6], [{ t: 'txt', p: [5, 4], s: `${n} = ${p.join(' × ')}`, c: 'blue', size: 34 }], [{ say: `${n} نفككه لأعداد أولية` }]),
        example: { q: `${n}`, steps: [...steps.slice(0, 5), { expr: `${n} = ${last}`, why: 'نكتبها بالأسس', ...(four ? { act: { id: 'split_wedge_primes', n, parts: four.parts } } : {}) }].filter((s, i, a) => i === 0 || s.expr !== a[i - 1].expr), verify: ev(last.replace(/×/g, '*'), n) },
        ans: last, back: { expr: `${p.join(' × ')} = ${n}`, why: 'نضربها ونرجع للعدد' }, slip: { wrong: `${n} = ${p[0]} × ${n / p[0]}`, why: pf(n / p[0]).length > 1 ? `${n / p[0]} مو أولي، لازم نكمل` : 'هنا خلصنا، بس تأكد إن الاثنين أولية' },
        check: { q: `كم عامل أولي مختلف للعدد ${n}؟`, verify: ev([...new Set(p)].map(() => '1').join('+'), new Set(p).size), answer: String(new Set(p).size), wrong: [p.length, new Set(p).size + 1, n / p[0]] },
      };
    },
  });
  add({
    id: 'g9-hcf-lcm', unit: U1, name: 'العامل المشترك الأكبر والمضاعف المشترك الأصغر', aliases: ['العامل المشترك الاكبر', 'المضاعف المشترك الاصغر', 'ع م ا', 'م م ا'], ways: ['table', 'steps', 'story'],
    read: (q) => { if (!q.has(/المشترك (?:الاكبر|الاعلي|الاصغر|الادني)|(?:^|\s)ع\.? ?م\.? ?[اأ](?=\s|$)|(?:^|\s)م\.? ?م\.? ?[اأ](?=\s|$)/) || q.n.length !== 2 || q.has(/[xy]/)) return null; const [a, b] = q.n; return [a, b].every((v) => Number.isInteger(v) && v > 1 && v < 5000) ? { a: Math.max(a, b), b: Math.min(a, b), want: q.has(/المضاعف|م\.? ?م\.? ?[اأ]/) ? 'lcm' : 'hcf' } : null; },
    params: () => [[24, 18], [36, 24], [30, 20], [48, 36], [45, 30], [28, 12], [60, 48], [42, 18], [50, 40], [54, 36]].flatMap(([a, b]) => [{ a, b, want: 'hcf' }, { a, b, want: 'lcm' }]),
    build: ({ a, b, want }) => {
      const g = gcd(a, b); const l = (a / g) * b; const w = want === 'hcf' ? g : l; const name = want === 'hcf' ? 'العامل المشترك الأكبر' : 'المضاعف المشترك الأصغر';
      return {
        title: `${name}: ${a} و ${b}`, goal: want === 'hcf' ? 'نضرب العوامل الأولية المشتركة بينهم' : 'نضرب كل العوامل الأولية، والمشترك مرة وحدة',
        scene: fig(name, [0, 16, 0, 10], [{ t: 'circle', p: [6, 5], r: 3.7, c: 'blue', fill: true }, { t: 'circle', p: [10, 5], r: 3.7, c: 'red', fill: true }, { t: 'txt', p: [3.4, 9.2], s: `${a}`, c: 'blue', size: 30 }, { t: 'txt', p: [12.6, 9.2], s: `${b}`, c: 'red', size: 30 }, { t: 'txt', p: [8, 5], s: pf(g).join(' × ') || '1', c: 'green', size: 22 }, { t: 'txt', p: [4.1, 5], s: a / g > 1 ? pf(a / g).join(' × ') : '1', c: 'blue', size: 22 }, { t: 'txt', p: [11.9, 5], s: b / g > 1 ? pf(b / g).join(' × ') : '1', c: 'red', size: 22 }], [{ say: `دائرة لعوامل ${a} ودائرة لعوامل ${b}`, upto: 4 }, { ask: 'وش العوامل اللي في الاثنين؟ 🤔', say: `المشترك في النص: ${pf(g).join(' × ') || '1'} = ${g}`, upto: 5 }, { say: want === 'hcf' ? `الأكبر المشترك = ${g}` : `نضرب كل اللي في الدائرتين = ${l}` }]),
        example: { q: `${a}, ${b}`, steps: [{ expr: `${a} = ${pows(pf(a))}`, why: 'نحلل الأول' }, { expr: `${b} = ${pows(pf(b))}`, why: 'نحلل الثاني' }, { expr: want === 'hcf' ? `${pf(g).join(' × ') || '1'}` : `${pows(pf(l))}`, why: want === 'hcf' ? 'المشترك بأصغر أس' : 'كل العوامل بأكبر أس' }, { expr: `${w}`, why: name }], verify: want === 'hcf' ? [ev(`${a}/${g}`, a / g), ev(`${b}/${g}`, b / g)] : [ev(`${l}/${a}`, l / a), ev(`${a}*${b}/${g}`, l)] },
        ans: String(w), table: [['', String(a), String(b)], ['÷', String(g), String(g)], ['=', String(a / g), String(b / g)]],
        hook: want === 'hcf' ? `عندنا ${a} تمرة و ${b} حبة لوز، ونبي أكبر عدد أكياس متساوية` : `باص يمر كل ${a} دقيقة وباص كل ${b} دقيقة، متى يلتقون؟`, slip: { wrong: want === 'hcf' ? `الأكبر المشترك = ${l}` : `الأصغر المشترك = ${g}`, why: want === 'hcf' ? 'العامل ما يصير أكبر من العدد نفسه' : 'المضاعف ما يصير أصغر من العدد نفسه' },
        check: { q: `وكم ${want === 'hcf' ? 'المضاعف المشترك الأصغر' : 'العامل المشترك الأكبر'} لهم؟`, verify: want === 'hcf' ? ev(`${a}*${b}/${g}`, l) : ev(`${a}*${b}/${l}`, g), answer: String(want === 'hcf' ? l : g), wrong: [a * b, w, want === 'hcf' ? a + b : a - b] },
      };
    },
  });
  add({
    id: 'g9-powers-roots', unit: U1, name: 'القوى والجذور', aliases: ['المربعات والجذور', 'الجذر التربيعي', 'الجذر التكعيبي', 'القوي والجذور'], ways: ['picture', 'reverse', 'steps'],
    read: (q) => { let m = /(?:الجذر التكعيبي|جذر تكعيبي) (?:ل|لل|للعدد|لعدد|of)?\s*(-?\d+)/.exec(q.t); if (m) return { op: 'cbrt', n: Number(m[1]) }; if (/نوني|x|y|\+|=|ارسم|حجم|مساح|(?:^|\s)سم(?=\s|$)/.test(q.t)) return null; m = /sqrt\s*(\d+(?:\.\d+)?)|(?:الجذر التربيعي) (?:ل|لل|للعدد|لعدد)?\s*(\d+(?:\.\d+)?)/.exec(q.t); if (m && q.n.length === 1 && !q.has(/نسبي/) && !(q.has(/بسط|تبسيط|ابسط/) && !Number.isInteger(Math.sqrt(Number(m[1] || m[2]))))) return { op: 'sqrt', n: Number(m[1] || m[2]) }; m = /^(\d+(?:\.\d+)?)\^([23])$/.exec(q.runs[0] || ''); if (m && q.runs.length === 1 && q.n.length === 1) return { op: m[2] === '2' ? 'sq' : 'cube', n: Number(m[1]) }; m = /(?:مربع|مكعب) (?:العدد )?(-?\d+(?:\.\d+)?)/.exec(q.t); return m && q.n.length === 1 ? { op: /مربع/.test(m[0]) ? 'sq' : 'cube', n: Number(m[1]) } : null; },
    params: () => [...[4, 7, 9, 12, 13, 15].map((n) => ({ op: 'sq', n })), ...[2, 3, 4, 5, 6].map((n) => ({ op: 'cube', n })), ...[36, 64, 121, 144, 169, 225].map((n) => ({ op: 'sqrt', n })), ...[8, 27, 64, 125, 216].map((n) => ({ op: 'cbrt', n }))],
    build: ({ op, n }) => {
      const v = op === 'sq' ? n * n : op === 'cube' ? n ** 3 : op === 'sqrt' ? Math.sqrt(n) : Math.cbrt(n); const exact = Math.abs(v - Math.round(v)) < 1e-9; const a = exact ? Math.round(v) : v; const pic = op === 'sq' ? n : op === 'sqrt' ? a : null; const T = { sq: `مربع ${n}`, cube: `مكعب ${n}`, sqrt: `الجذر التربيعي لـ ${n}`, cbrt: `الجذر التكعيبي لـ ${n}` }[op]; const e = { sq: `${neg(n)}^2`, cube: `${neg(n)}^3`, sqrt: `√(${n})`, cbrt: `${n}^(1/3)` }[op];
      const res = exact ? String(a) : `≈ ${r2(a)}`; const root = op === 'sqrt' || op === 'cbrt';
      return {
        title: T, goal: root ? 'الجذر عكس القوة: أي عدد ضربناه في نفسه؟' : 'القوة ضرب مكرر، مو ضرب في الأس',
        scene: pic && Number.isInteger(pic) && pic >= 2 && pic <= 10 ? { kind: 'array', data: { rows: pic, cols: pic } } : fig(T, [0, 12, 0, 8], [{ t: 'poly', p: [[4, 1.2], [8, 1.2], [8, 5.2], [4, 5.2]], c: 'blue' }, { t: 'txt', p: [6, 0.5], s: root ? '?' : `${n}`, c: 'red', size: 26 }, { t: 'txt', p: [3.2, 3.2], s: root ? '?' : `${n}`, c: 'red', size: 26 }, ...(op === 'cube' || op === 'cbrt' ? [{ t: 'poly', p: [[4, 5.2], [5.4, 6.4], [9.4, 6.4], [8, 5.2]], c: 'blue' }, { t: 'poly', p: [[8, 1.2], [9.4, 2.4], [9.4, 6.4], [8, 5.2]], c: 'blue' }] : []), { t: 'txt', p: [6, 3.2], s: root ? `${n}` : res, c: 'green', size: 30 }], [{ say: op === 'sq' || op === 'sqrt' ? 'مربع: ضلعه مضروب في نفسه' : 'مكعب: ضلعه مضروب في نفسه ثلاث مرات', upto: op === 'cube' || op === 'cbrt' ? 5 : 3 }, { ask: root ? 'كم طول الضلع؟ 🤔' : 'كم المجموع؟ 🤔', say: root ? `الضلع ${res}` : `${res}` }]),
        example: { q: e, steps: [{ expr: e, why: T }, { expr: op === 'sq' ? `${neg(n)} × ${neg(n)}` : op === 'cube' ? `${neg(n)} × ${neg(n)} × ${neg(n)}` : op === 'sqrt' ? `? × ? = ${n}` : `? × ? × ? = ${n}`, why: root ? 'ندور على العدد' : 'ضرب مكرر' }, { expr: res, why: root && exact ? (op === 'sqrt' ? `لأن ${a} × ${a} = ${n}` : `لأن ${neg(a)} × ${neg(a)} × ${neg(a)} = ${n}`) : 'الجواب' }], verify: ev(op === 'cbrt' ? (n < 0 ? `-(${-n}^(1/3))` : `${n}^(1/3)`) : e.replace('√', 'sqrt'), a) },
        ans: res, back: root && exact ? { expr: op === 'sqrt' ? `${a}^2 = ${n}` : `${neg(a)}^3 = ${n}`, why: 'نرجع بالقوة ونتأكد' } : undefined,
        slip: { wrong: op === 'sq' ? `${n}^2 = ${2 * n}` : op === 'cube' ? `${n}^3 = ${3 * n}` : op === 'sqrt' ? `√(${n}) = ${show(n / 2)}` : `الجذر = ${show(n / 3)}`, why: root ? 'الجذر مو قسمة' : 'الأس يقول كم مرة نضرب، مو في كم نضرب' },
        check: { q: root ? `كم ${neg(a)} × ${neg(a)}؟` : `كم ${n} + ${n}؟`, verify: root ? ev(`(${a})*(${a})`, a * a) : ev(`${n}+${n}`, 2 * n), answer: root ? show(r2(a * a)) : String(2 * n), wrong: [show(r2(v)), show(r2(2 * a + 1)), show(r2(a * 3))] },
      };
    },
  });
  add({
    id: 'g9-directed', unit: U1, name: 'الأعداد الموجهة', aliases: ['الاعداد السالبه', 'الاعداد الصحيحه', 'الموجهه', 'جمع السالب', 'طرح السالب'], ways: ['act', 'picture', 'story'],
    read: (q) => { const m = /(?:^|[\s=])\(?(-?\d+(?:\.\d+)?)\)?\s*([+\-*/])\s*\(?(-?\d+(?:\.\d+)?)\)?\s*(?:=\s*)?$/.exec(q.t); if (!m || q.has(/[xy%]/)) return null; const a = Number(m[1]); const b = Number(m[3]); if (a >= 0 && b >= 0 && !(m[2] === '-' && b > a)) return null; if ((m[2] === '/' && b === 0) || q.n.length > 2) return null; return { a, op: m[2], b }; },
    params: () => [[-7, '+', 3], [-4, '+', -5], [5, '-', -2], [-6, '-', -9], [3, '-', 8], [-2, '-', 6], [-3, '*', 4], [-5, '*', -6], [20, '/', -4], [-18, '/', -3], [9, '+', -12], [-8, '+', 8], [-1, '-', -7], [6, '*', -7], [-24, '/', 6]].map(([a, op, b]) => ({ a, op, b })),
    build: ({ a, op, b }) => {
      const O = { '+': '+', '-': '-', '*': '×', '/': '÷' }[op]; const v = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b; const q = `${a} ${O} ${neg(b)}`; const flip = op === '-' ? -b : b; const small = (op === '+' || op === '-') && [a, flip, v].every((x) => Number.isInteger(x) && Math.abs(x) <= 18) && flip !== 0; const sign = Math.sign(a) * Math.sign(b);
      const steps = op === '-' ? [{ expr: q, why: b < 0 ? 'ناقص سالب' : 'السؤال' }, { expr: `${a} + ${neg(-b)}`, why: b < 0 ? 'طرح السالب يصير جمع' : 'الطرح جمع المعكوس', ...(b < 0 && a > 0 && a < 10 && b > -10 ? { act: { id: 'turn_then_backstep', a, b: -b } } : {}) }, { expr: show(v), why: 'الجواب' }] : op === '+' ? [{ expr: q, why: 'السؤال' }, { expr: `${a} ${b < 0 ? '-' : '+'} ${Math.abs(b)}`, why: b < 0 ? 'نمشي لورا' : 'نمشي لقدام' }, { expr: show(v), why: 'الجواب' }] : [{ expr: q, why: 'السؤال' }, { expr: `${Math.abs(a)} ${O} ${Math.abs(b)} = ${show(Math.abs(v))}`, why: 'نحسب بدون إشارة' }, { expr: show(v), why: sign < 0 ? 'إشارتين مختلفتين: سالب' : 'إشارتين متشابهتين: موجب' }];
      return {
        title: `${q}`, goal: op === '+' || op === '-' ? 'على خط الأعداد: الموجب يمين والسالب يسار' : 'نفس الإشارة موجب، ومختلفة سالب',
        scene: small ? { kind: 'numberline', data: { start: a, steps: [flip] } } : fig(q, [0, 12, 0, 7], [{ t: 'table', p: [1.5, 6], w: 9, h: 4.6, rows: [['×', '+', '−'], ['+', '+', '−'], ['−', '−', '+']], side: true }, { t: 'txt', p: [6, 0.7], s: `${q} = ${show(v)}`, c: 'red', size: 30 }], [{ say: 'جدول الإشارات: متشابهة موجب، مختلفة سالب', upto: 1 }, { ask: 'وش إشارة الجواب؟ 🤔', say: `${q} = ${show(v)}` }]),
        example: { q, steps, verify: ev(`(${a})${op}(${b})`, v) }, ans: show(v), hook: op === '+' || op === '-' ? `الحرارة في جبل شمس ${a} درجة، و${flip >= 0 ? `ارتفعت ${show(flip)}` : `نزلت ${show(-flip)}`} درجات` : undefined,
        stage: 'خط أعداد على أرضية الصف: طالب يوقف على العدد الأول ويمشي بالعدد الثاني، والسالب يمشي لورا', slip: { wrong: `${q} = ${show(op === '-' ? a + b : op === '+' ? (a < 0 && b < 0 ? -v : -v || Math.abs(a) + Math.abs(b)) : -v)}`, why: op === '-' && b < 0 ? 'سالبين ورا بعض يصيرون جمع' : 'انتبه للإشارة قبل الحساب' },
        check: { q: `كم ${b} ${O === '÷' ? '×' : O} ${neg(a)}؟`, verify: ev(`(${b})${op === '/' ? '*' : op}(${a})`, op === '+' ? v : op === '-' ? b - a : a * b), answer: show(op === '+' ? v : op === '-' ? b - a : a * b), wrong: [show(-(op === '+' ? v : op === '-' ? b - a : a * b) || 1), show(Math.abs(a) + Math.abs(b) + 1), show(a - b - 1)] },
      };
    },
  });
  add({
    id: 'g9-order', unit: U1, name: 'ترتيب العمليات', aliases: ['ترتيب العمليات الحسابيه', 'اولويات العمليات', 'اولويه العمليات'], ways: ['compare', 'steps', 'question'],
    read: (q) => { const r = q.runs[0]; if (!r || /[xy=<>a-w]/.test(r) || q.has(/بالصيغه العلميه|قرب|قدر/) || (r.match(/\*\s*10\s*\^/g) || []).length > 1) return null; if ((r.replace(/\(\s*-/g, '(').replace(/^-/, '').match(/[+\-*/^]/g) || []).length < 2 || /\d\s+\d/.test(r)) return null; const s = reduceSteps(r); if (!s || s.length < 3 || s.length > 9 || s.some((l) => /\.\d{4}/.test(l)) || (/\d\/\d/.test(r) && s.some((l) => /\./.test(l)))) return null; return { e: r.replace(/\s+/g, '') }; },
    params: () => ['3+4*2', '20-6/2', '(5+3)*4', '2+3*4-1', '18/(2+4)', '5+2^3', '(7-2)^2+1', '4*(9-5)/2', '30-2*(3+6)', '6+12/3*2', '2*3^2-8', '(10+2)/(9-5)', '50-(4+3)*6', '8+2*5^2'].map((e) => ({ e })),
    build: ({ e }) => {
      const s = reduceSteps(e); const nice = (x) => x.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/([\d)])([+-])/g, '$1 $2 '); const v = Number(s.at(-1)); const op = /\((?!-)/.test(e) ? 'القوس أول شي' : /\^/.test(e) ? 'القوة قبل الضرب' : 'الضرب والقسمة قبل الجمع والطرح'; const simple = /^(\d+)([+-])(\d+)\*(\d+)$/.exec(e);
      const whys = s.slice(1).map((l, i) => (/\((?!-)/.test(s[i]) ? 'القوس' : /\^/.test(s[i]) ? 'القوة' : /[*/]/.test(s[i]) ? 'الضرب والقسمة' : 'الجمع والطرح')); const left = (() => { let r = Number(/^\(*(\d+)/.exec(e)?.[1]); for (const m of e.replace(/[()]/g, '').matchAll(/([+\-*/^])(\d+)/g)) { const b = Number(m[2]); r = m[1] === '+' ? r + b : m[1] === '-' ? r - b : m[1] === '*' ? r * b : m[1] === '/' ? r / b : r ** b; } return r2(r); })(); const wrong = left === v ? v + 2 : left;
      return {
        title: `${nice(e)}`, goal: 'القوس، ثم القوة، ثم الضرب والقسمة، ثم الجمع والطرح',
        scene: fig('ترتيب العمليات', [0, 14, 0, 9], [{ t: 'poly', p: [[1, 6.8], [5, 6.8], [5, 8.4], [1, 8.4]], c: 'red' }, { t: 'txt', p: [3, 7.6], s: '١ القوس', c: 'red', size: 24 }, { t: 'poly', p: [[1, 4.8], [5, 4.8], [5, 6.4], [1, 6.4]], c: 'orange' }, { t: 'txt', p: [3, 5.6], s: '٢ القوة', c: 'orange', size: 24 }, { t: 'poly', p: [[1, 2.8], [5, 2.8], [5, 4.4], [1, 4.4]], c: 'blue' }, { t: 'txt', p: [3, 3.6], s: '٣ × و ÷', c: 'blue', size: 24 }, { t: 'poly', p: [[1, 0.8], [5, 0.8], [5, 2.4], [1, 2.4]], c: 'green' }, { t: 'txt', p: [3, 1.6], s: '٤ + و −', c: 'green', size: 24 }, { t: 'txt', p: [9.8, 6.2], s: nice(e), c: 'ink', size: 34 }, { t: 'txt', p: [9.8, 3.4], s: `= ${show(v)}`, c: 'red', size: 34 }], [{ say: 'أربع درجات، ننزل عليها بالترتيب', upto: 8 }, { ask: `${nice(e)}: وش نحسب أول؟ 🤔`, say: op, upto: 9 }, { say: `الجواب ${show(v)}` }]),
        example: { q: nice(e), steps: [{ expr: nice(s[0]), why: 'المسألة' }, ...s.slice(1).map((l, i) => ({ expr: nice(l), why: whys[i], ...(i === 0 && simple ? { act: { id: 'spot_circle_it', line: `${simple[1]}${simple[2] === '-' ? '−' : '+'}${simple[3]}×${simple[4]}`, from: 2, to: 4 } } : {}) }))], verify: ev(e, v) },
        ans: show(v), slip: { wrong: `${nice(e)} = ${show(wrong)}`, why: 'حسبها بالترتيب من أول السطر، ونسى الأولوية' }, cmp: [[`${nice(e)} = ${show(wrong)}`, 'بالترتيب من الأول: غلط'], [`${nice(e)} = ${show(v)}`, `${op}: صح`]],
        check: { q: `وش نحسب أول في ${nice(e)}؟ الناتج بعد أول خطوة، اجمع عليه 0:`, verify: ev(`${e} + 0`, v), answer: show(v), wrong: [show(wrong), show(v + 1), show(v * 2 + 1)] },
      };
    },
  });

  // ==================================================== 2 fractions and percentages
  const U2 = 'الكسور والنسب المئوية';
  const frac = (n, d) => show(n / d);
  add({
    id: 'g9-equiv-fractions', unit: U2, name: 'الكسور المتكافئة', aliases: ['تبسيط الكسور', 'ابسط صوره', 'كسور متكافئه'], ways: ['hands', 'picture', 'steps'],
    read: (q) => { const m = /(\d+)\/(\d+)/.exec(q.t); if (!m || q.has(/[+*xy=]|دوري|من \d|%| - /) || (q.t.match(/\//g) || []).length > 1) return null; return q.has(/بسط|ابسط|متكاف|اختصر/) && Number(m[2]) ? { n: Number(m[1]), d: Number(m[2]) } : null; },
    params: () => [[6, 8], [9, 12], [10, 15], [12, 18], [4, 10], [15, 20], [8, 12], [14, 21], [18, 24], [20, 25], [16, 40], [21, 28], [24, 36], [30, 45]].map(([n, d]) => ({ n, d })),
    build: ({ n, d }) => {
      const g = gcd(n, d); const a = n / g; const b = d / g; const bread = d <= 12 && n <= d;
      return {
        title: `أبسط صورة: ${n}/${d}`, goal: 'نقسم البسط والمقام على نفس العدد، والكسر ما يتغير', scene: bread ? { kind: 'fraction', data: { d, n } } : fig(`${n}/${d}`, [0, 12, 0, 7], [{ t: 'poly', p: [[1, 4.2], [11, 4.2], [11, 6], [1, 6]], c: 'dim', fill: false }, { t: 'poly', p: [[1, 4.2], [1 + 10 * Math.min(1, n / d), 4.2], [1 + 10 * Math.min(1, n / d), 6], [1, 6]], c: 'blue' }, { t: 'txt', p: [6, 5.1], s: `${n}/${d}`, c: 'blue' }, { t: 'poly', p: [[1, 1.4], [11, 1.4], [11, 3.2], [1, 3.2]], c: 'dim', fill: false }, { t: 'poly', p: [[1, 1.4], [1 + 10 * Math.min(1, n / d), 1.4], [1 + 10 * Math.min(1, n / d), 3.2], [1, 3.2]], c: 'green' }, { t: 'txt', p: [6, 2.3], s: b === 1 ? `${a}` : `${a}/${b}`, c: 'green' }], [{ say: `الشريط الأزرق ${n}/${d}`, upto: 3 }, { ask: 'والأخضر نفس الطول؟ 🤔', say: `نفس الطول بالضبط: ${show(n / d)}` }]),
        example: { q: `${n}/${d}`, steps: [{ expr: `${n}/${d}`, why: 'الكسر' }, { expr: `(${n} ÷ ${g})/(${d} ÷ ${g})`, why: `العامل المشترك الأكبر ${g}` }, { expr: show(n / d), why: g === 1 ? 'هو أصلاً في أبسط صورة' : 'أبسط صورة' }], verify: ev(`${n}/${d}`, n / d) },
        ans: show(n / d), hook: `كيكة مقسومة ${d} قطع وأكلنا ${n}: نفس ${show(n / d)} الكيكة`, slip: { wrong: `${n}/${d} = ${n - g}/${d - g || 1}`, why: 'نقسم على نفس العدد، ما نطرح' }, back: { expr: `(${a} × ${g})/(${b} × ${g}) = ${n}/${d}`, why: 'نضرب ونرجع لنفس الكسر' },
        check: { q: `${show(n / d)} = ؟/${b * 4}`, verify: ev(`${b * 4}*${n}/${d}`, 4 * a), answer: String(4 * a), wrong: [a + 4, a, 4 * a + 1] },
      };
    },
  });
  const MIX = (n, d) => (Math.abs(n) > d && d !== 1 && n % d ? `${Math.trunc(n / d)} ${Math.abs(n % d)}/${d}` : show(n / d));
  add({
    id: 'g9-fraction-ops', unit: U2, name: 'العمليات على الكسور', aliases: ['جمع الكسور', 'طرح الكسور', 'ضرب الكسور', 'قسمه الكسور', 'الاعداد الكسريه'], ways: ['example', 'steps', 'hands'],
    read: (q) => { const f = String.raw`(?:(\d+)\s+)?(\d+)\/(\d+)`; let m = new RegExp(`${f}\\s*([+\\-*/])\\s*${f}`).exec(q.t.replace(/[()]/g, '')); const mk = (w, n, d) => [Number(w || 0) * Number(d) + Number(n), Number(d)]; if (q.has(/[xy]/)) return null; if (m) { const [a, b] = mk(m[1], m[2], m[3]); const [c, d] = mk(m[5], m[6], m[7]); return b && d && c ? { a, b, op: m[4], c, d } : null; } m = new RegExp(`${f}\\s*([+\\-*/])\\s*(\\d+)(?![\\/\\d])`).exec(q.t); if (m) { const [a, b] = mk(m[1], m[2], m[3]); return b ? { a, b, op: m[4], c: Number(m[5]), d: 1 } : null; } return null; },
    params: () => [[1, 2, '+', 1, 3], [3, 4, '+', 1, 6], [5, 6, '-', 1, 4], [2, 3, '*', 3, 5], [3, 8, '/', 3, 4], [7, 10, '-', 2, 5], [4, 5, '*', 10, 12], [5, 9, '/', 2, 3], [5, 2, '+', 4, 3], [7, 4, '-', 5, 6], [2, 7, '+', 1, 2], [6, 7, '/', 3, 14], [5, 8, '*', 4, 15], [9, 4, '-', 2, 3]].map(([a, b, op, c, d]) => ({ a, b, op, c, d })),
    build: ({ a, b, op, c, d }) => {
      const O = { '+': '+', '-': '-', '*': '×', '/': '÷' }[op]; const q = `${a}/${b} ${O} ${c}/${d}`; const l = (b * d) / gcd(b, d); let N; let D; let steps;
      if (op === '+' || op === '-') { const x = a * (l / b); const y = c * (l / d); N = op === '+' ? x + y : x - y; D = l; steps = [{ expr: q, why: 'المقامات مختلفة' }, { expr: `${x}/${l} ${O} ${y}/${l}`, why: `نوحد المقامات: ${l}` }, { expr: `${N}/${l}`, why: `${op === '+' ? 'نجمع' : 'نطرح'} البسط بس` }]; if (b === d) steps.splice(1, 1); } else { const [e, f] = op === '*' ? [c, d] : [d, c]; N = a * e; D = b * f; steps = [{ expr: q, why: 'السؤال' }, ...(op === '/' ? [{ expr: `${a}/${b} × ${d}/${c}`, why: 'نضرب في مقلوب الثاني' }] : []), { expr: `(${a} × ${e})/(${b} × ${f}) = ${N}/${D}`, why: 'بسط في بسط ومقام في مقام' }]; }
      const g = gcd(N, D); const ans = D / g === 1 ? String(N / g) : `${N / g}/${D / g}`; if (g > 1 || D === 1) steps.push({ expr: ans, why: `نبسط على ${g}` }); if (Math.abs(N) > D && N % D) steps.push({ expr: `${ans} = ${MIX(N / g, D / g)}`, why: 'أو عدد كسري' });
      const same = (op === '+' || op === '-'); const bad = op === '+' ? `${a + c}/${b + d}` : op === '-' ? `${Math.abs(a - c)}/${Math.abs(b - d) || 1}` : op === '*' ? `${a * d}/${b * c}` : `${a * c}/${b * d}`; if (same && a < b && c < d && op === '+' && (a !== 1 || c !== 1 || b !== d)) steps[0].act = { id: 'slip_add_the_bottoms', a: [a, b], b: [c, d] };
      const B = (n, m, y, col) => [{ t: 'poly', p: [[1, y], [11, y], [11, y + 1.5], [1, y + 1.5]], c: 'dim', fill: false }, { t: 'poly', p: [[1, y], [1 + 10 * Math.min(1, n / m), y], [1 + 10 * Math.min(1, n / m), y + 1.5], [1, y + 1.5]], c: col }, { t: 'txt', p: [6, y + 0.75], s: `${n}/${m}`, c: col }];
      return {
        title: q, goal: same ? 'لازم نفس المقام قبل ما نجمع أو نطرح' : op === '*' ? 'بسط في بسط، ومقام في مقام' : 'القسمة على كسر: نضرب في مقلوبه', scene: fig(q, [0, 12, 0, 8], [...B(a, b, 5.8, 'blue'), ...B(c, d, 3.6, 'orange'), { t: 'txt', p: [6, 1.6], s: `${q} = ${ans}`, c: 'green', size: 30 }], [{ say: `الأول ${a}/${b}`, upto: 3 }, { say: `والثاني ${c}/${d}`, upto: 6 }, { ask: 'كم الناتج؟ 🤔', say: `${ans}` }]),
        example: { q, steps, verify: ev(`(${a}/${b})${op}(${c}/${d})`, N / D) }, ans, slip: { wrong: `${q} = ${bad}`, why: same ? 'ما نجمع المقامات: هي اسم القطعة مو عددها' : op === '*' ? 'هذي طريقة القسمة' : 'نسى يقلب الكسر الثاني' }, hook: same ? `شربنا ${a}/${b} لتر الصبح و ${c}/${d} لتر العصر` : undefined, cmp: [[`${q} = ${bad}`, 'غلط'], [`${q} = ${ans}`, 'صح']],
        check: { q: `كم ${c}/${d} × 2؟`, verify: ev(`${c}/${d}*2`, (2 * c) / d), answer: show((2 * c) / d), wrong: [`${2 * c}/${2 * d}`, show(c / (2 * d)), `${c + 2}/${d}`] },
      };
    },
  });
  add({
    id: 'g9-percent-of', unit: U2, name: 'النسب المئوية', aliases: ['النسبه المئويه', 'النسبه المئويه من مقدار', 'كم بالميه'], ways: ['hands', 'picture', 'steps'],
    read: (q) => { const part0 = /كم (?:قيمه |مقدار |يكون )?(?:ال)?(?:خصم|تخفيض|ضريبه|عموله|زكاه)(?=\s|$)|قيمه (?:ال)?(?:خصم|زياده|تخفيض|ضريبه)/; if (q.has(/زياد|زاد|ارتفع|نقص|خصم|تخفيض|انخفض|ربح|خسار|فائد|ضريب|عمول/) && !(q.has(part0) && q.n.length === 2)) return null; let m = /(\d+(?:\.\d+)?) (?:طالب|طالبه|شخص|موظف|متسابق|كتاب|لاعب|سياره)\S* .*?(\d+(?:\.\d+)?)\s*% (?:منهم|منها)/.exec(q.t); if (m && q.n.length === 2) return { p: Number(m[2]), of: Number(m[1]) }; m = /(\d+(?:\.\d+)?)\s*% (?:من )?(?:ال)?(?:عدد |مبلغ |مقدار |راتب |سعر )?(\d+(?:\.\d+)?)/.exec(q.t); if (m) return { p: Number(m[1]), of: Number(m[2]) }; m = /(\d+(?:\.\d+)?) (?:طالب |طالبه |ريال |درجه )?من (?:اصل )?(\d+(?:\.\d+)?)/.exec(q.t); return m && q.has(/%|نسبه|بالم|مئوي/) && Number(m[2]) ? { part: Number(m[1]), of: Number(m[2]) } : null; },
    params: () => [...[[10, 250], [25, 80], [30, 150], [45, 200], [15, 60], [70, 90], [5, 340], [12, 50]].map(([p, of]) => ({ p, of })), ...[[18, 72], [27, 60], [12, 40], [45, 50], [33, 75], [14, 35]].map(([part, of]) => ({ part, of }))],
    build: ({ p, part, of }) => {
      const find = part === undefined; const P = find ? p : (part / of) * 100; const v = find ? (p * of) / 100 : P; const a = String(r2(v));
      return {
        title: find ? `${p}% من ${of}` : `${part} من ${of}: كم بالمية؟`, goal: 'بالمية يعني من كل ١٠٠', scene: P <= 100 && P > 0 && Number.isInteger(P) ? { kind: 'percent', data: { p: P, of } } : fig(`${r2(P)}%`, [0, 12, 0, 6], [{ t: 'poly', p: [[1, 2], [11, 2], [11, 4], [1, 4]], c: 'dim', fill: false }, { t: 'poly', p: [[1, 2], [1 + Math.min(10, P / 10), 2], [1 + Math.min(10, P / 10), 4], [1, 4]], c: 'blue' }, { t: 'txt', p: [11, 1.2], s: `${of}`, c: 'dim' }, { t: 'txt', p: [1 + Math.min(10, P / 10), 4.8], s: `${r2(P)}%`, c: 'red', size: 26 }], [{ say: `الشريط كله ${of} يعني ١٠٠٪`, upto: 1 }, { say: `${r2(P)}% منه` }]),
        example: { q: find ? `${p}% × ${of}` : `${part}/${of} × 100`, steps: find ? [{ expr: `${p}/100 × ${of}`, why: 'النسبة كسر من ١٠٠' }, { expr: `${r2(p * of)}/100`, why: 'نضرب' }, { expr: a, why: 'نقسم على ١٠٠' }] : [{ expr: `${part}/${of}`, why: 'الجزء على الكل' }, { expr: `${part}/${of} × 100`, why: 'نحوله من ١٠٠' }, { expr: `${a}%`, why: 'الجواب' }], verify: ev(find ? `${p}/100*${of}` : `${part}/${of}*100`, v) },
        ans: find ? a : `${a}%`, hook: find ? `${of} طالب في المدرسة، و${p}% منهم يجون بالباص` : `جاب ${part} من ${of} في الاختبار`, slip: { wrong: find ? `${p}% من ${of} = ${show(r2(of / p))}` : `${part} من ${of} = ${show(r2((of / part) * 100))}%`, why: find ? 'نضرب في النسبة على ١٠٠، ما نقسم على النسبة' : 'الجزء فوق والكل تحت' }, back: { expr: find ? `${a} ÷ ${of} × 100 = ${p}` : `${a}/100 × ${of} = ${part}`, why: 'نرجع ونتأكد' },
        check: { q: `كم ${find ? '10' : '50'}% من ${of}؟`, verify: ev(`${find ? 10 : 50}/100*${of}`, (find ? 10 : 50) / 100 * of), answer: show(r2((find ? 10 : 50) / 100 * of)), wrong: [show(r2(of / (find ? 5 : 4))), show(r2(of * 0.9)), show(r2(of / 100))] },
      };
    },
  });
  // the scientific form: any positive number as a × 10^k, with a kept exact
  const sci = (s) => { const v = Number(s); if (!v) return null; const k = Math.floor(Math.log10(Math.abs(v)) + 1e-12); const a = Number((v / 10 ** k).toPrecision(10)); return { a, k, v }; };
  const plain = (v) => { let s = Number(v.toPrecision(12)); if (Math.abs(s) >= 1e21 || (Math.abs(s) < 1e-6 && s)) { const [m, e] = s.toExponential().split('e'); const d = m.replace('.', ''); const x = Number(e); s = x < 0 ? `0.${'0'.repeat(-x - 1)}${d}` : d + '0'.repeat(x - (d.length - 1)); } return String(s); };
  const hops = (v, k) => { const s = plain(v); const n = Math.min(9, Math.abs(k)); return fig(s, [0, 12, 0, 7], [{ t: 'txt', p: [6, 5], s, c: 'ink', size: Math.min(44, 460 / s.length) }, ...range(1, n).map((i) => ({ t: 'hop', x0: k > 0 ? 10 - (i - 1) * 0.95 : 2 + (i - 1) * 0.95, x1: k > 0 ? 10 - i * 0.95 : 2 + i * 0.95, y: 2.6, c: 'red', s: String(i) })), { t: 'txt', p: [6, 1], s: `${sci(v).a} × 10^${sci(v).k}`, c: 'green', size: 34 }], [{ say: `هذا العدد ${s.length > 12 ? 'طويل!' : s}`, upto: 1 }, { ask: 'كم خانة تمشي الفاصلة؟ 🤔', say: `الفاصلة تمشي ${Math.abs(k)} ${k > 0 ? 'خانات لليسار' : 'خانات لليمين'}`, upto: 1 + n }, { say: `${sci(v).a} × 10^${sci(v).k}`.replace('^', ' أس ') }]); };
  add({
    id: 'g9-standard-form', unit: U2, name: 'الصيغة العلمية', aliases: ['الصوره العلميه', 'الصيغه القياسيه', 'كتابه العدد بالصيغه العلميه'], ways: ['picture', 'steps', 'reverse'],
    read: (q) => { if (!q.has(/علمي|قياسي|عادي|عشري/)) return null; const m = /(-?\d+(?:\.\d+)?)\s*\*\s*10\s*\^\s*\(?\s*(-?\d+)/g; const all = [...q.t.matchAll(m)]; if (all.length > 1 || (all.length === 1 && q.has(/[+\/]| - /))) return null; if (all.length === 1) return Math.abs(Number(all[0][2])) <= 15 ? { v: Number(all[0][1]) * 10 ** Number(all[0][2]), back: true } : null; return q.has(/علمي|قياسي/) && q.n.length === 1 && q.n[0] && !q.has(/[*+]/) ? { v: q.n[0] } : null; },
    params: () => [...[45000, 3200000, 6000, 780, 91500000, 0.0032, 0.00045, 0.07, 0.0000061, 0.9, 1000000, 505000].map((v) => ({ v })), ...[2.7e4, 5e6, 8.4e-3, 1.25e-5].map((v) => ({ v: Number(v.toPrecision(6)), back: true }))],
    build: ({ v, back }) => {
      const { a, k } = sci(v); const s = plain(v); const S = `${a} × 10^${k}`; const zeros = /^([1-9])(0+)$/.exec(s);
      return {
        title: back ? `${S} بالصورة العادية` : `${s} بالصيغة العلمية`, goal: 'عدد بين ١ و ١٠ مضروب في قوة للعشرة', scene: hops(v, k),
        example: { q: back ? S : s, steps: back ? [{ expr: S, why: 'الصيغة العلمية' }, { expr: `الفاصلة ${Math.abs(k)} خانات ${k > 0 ? 'لليمين' : 'لليسار'}`, why: k > 0 ? 'الأس موجب: العدد يكبر' : 'الأس سالب: العدد يصغر' }, { expr: s, why: 'الصورة العادية' }] : [{ expr: s, why: 'العدد', ...(zeros && zeros[2].length >= 3 && zeros[2].length <= 9 ? { act: { id: 'arrive_roll_the_zeros', lead: zeros[1], zeros: zeros[2].length } } : {}) }, { expr: `${a}`, why: 'نحط الفاصلة بعد أول رقم' }, { expr: S, why: k > 0 ? `مشت ${k} خانات: الأس ${k}` : k < 0 ? `العدد أصغر من ١: الأس ${k}` : 'ما تحركت: الأس صفر' }], verify: ev(`${a}*10^(${k})`, v) },
        ans: back ? s : S, back: { expr: `${S} = ${s}`, why: 'نرجع الفاصلة ونتأكد' }, slip: { wrong: k < 0 ? `${s} = ${a} × 10^${-k}` : `${s} = ${r2(a * 10)} × 10^${k - 1}`, why: k < 0 ? 'العدد الصغير أسه سالب' : 'العدد الأول لازم بين ١ و ١٠' },
        check: { q: `كم أس العشرة في ${plain(v * 10)}؟`, verify: ev(`${k} + 1`, k + 1), answer: String(k + 1), wrong: [k, k + 2, -(k + 1) || 1] },
      };
    },
  });
  add({
    id: 'g9-standard-calc', unit: U2, name: 'الحساب بالصيغة العلمية', aliases: ['الاله الحاسبه والصيغه العلميه', 'ضرب الصيغه العلميه', 'قسمه الصيغه العلميه'], ways: ['steps', 'compare', 'question'],
    read: (q) => { const m = /\(?\s*(\d+(?:\.\d+)?)\s*\*\s*10\s*\^\s*\(?\s*(-?\d+)\s*\)?\s*\)?\s*([*/+-])\s*\(?\s*(\d+(?:\.\d+)?)\s*\*\s*10\s*\^\s*\(?\s*(-?\d+)/.exec(q.t); return m ? { a: Number(m[1]), m: Number(m[2]), op: m[3], b: Number(m[4]), n: Number(m[5]) } : null; },
    params: () => [[3, 4, '*', 2, 5], [6, 7, '/', 3, 2], [4, 3, '*', 5, 6], [8, -2, '/', 2, 3], [2.5, 6, '*', 4, -2], [9, 5, '/', 4.5, 8], [3, 5, '+', 4, 4], [7, 6, '-', 5, 5], [1.2, 3, '*', 6, 4], [5, -3, '*', 7, -4]].map(([a, m, op, b, n]) => ({ a, m, op, b, n })),
    build: ({ a, m, op, b, n }) => {
      const O = { '*': '×', '/': '÷', '+': '+', '-': '-' }[op]; const q = `(${a} × 10^${m}) ${O} (${b} × 10^${n})`; const A = a * 10 ** m; const B = b * 10 ** n; const v = op === '*' ? A * B : op === '/' ? A / B : op === '+' ? A + B : A - B; const R = sci(v); const F = `${r2(R.a) === R.a ? R.a : Number(R.a.toPrecision(4))} × 10^${R.k}`; const x = op === '*' ? Number((a * b).toPrecision(8)) : Number((a / b).toPrecision(6)); const e = op === '*' ? m + n : m - n;
      const lo = Math.min(m, n); const steps = op === '*' || op === '/' ? [{ expr: q, why: 'السؤال' }, { expr: `(${a} ${O} ${b}) × 10^(${m} ${op === '*' ? '+' : '-'} ${neg(n)})`, why: op === '*' ? 'الأعداد نضربها، والأسس نجمعها' : 'الأعداد نقسمها، والأسس نطرحها' }, { expr: `${x} × 10^${e}`, why: 'نحسب' }, ...(R.k !== e ? [{ expr: F, why: 'نعدل: الأول بين ١ و ١٠' }] : [])] : [{ expr: q, why: 'الأسس مختلفة' }, { expr: `(${plain(a * 10 ** (m - lo))} ${O} ${plain(b * 10 ** (n - lo))}) × 10^${lo}`, why: 'نوحد أس العشرة' }, { expr: `${plain(Number((v / 10 ** lo).toPrecision(8)))} × 10^${lo}`, why: 'نحسب' }, { expr: F, why: 'نرتبها: بين ١ و ١٠' }];
      return {
        title: q, goal: op === '*' || op === '/' ? 'الأعداد مع بعض، وقوى العشرة مع بعض' : 'لازم نفس قوة العشرة قبل الجمع والطرح', scene: hops(Number(v.toPrecision(10)), R.k),
        example: { q, steps: steps.filter((s, i, l) => !i || s.expr !== l[i - 1].expr), verify: ev(`(${a}*10^(${m}))${op}(${b}*10^(${n}))`, v) }, ans: F, slip: { wrong: op === '*' ? `= ${x} × 10^${m * n}` : op === '/' ? `= ${x} × 10^${show(m / n)}` : `= ${r2(op === '+' ? a + b : a - b)} × 10^${m + n}`, why: op === '*' ? 'الأسس نجمعها، ما نضربها' : op === '/' ? 'الأسس نطرحها، ما نقسمها' : 'ما نجمع قبل ما نوحد قوة العشرة' }, cmp: [[`10^${m} × 10^${n} = 10^${m + n}`, 'في الضرب نجمع الأسس'], [`10^${m} ÷ 10^${n} = 10^${m - n}`, 'في القسمة نطرحها']],
        check: { q: `كم الأس لما نبسط 10^${m} × 10^2؟`, verify: ev(`${m} + 2`, m + 2), answer: String(m + 2), wrong: [m * 2, m - 2, m + 3] },
      };
    },
  });
  add({
    id: 'g9-recurring', unit: U2, name: 'تحويل العدد الدوري إلى كسر', aliases: ['الكسر الدوري', 'العدد الدوري', 'النسبيه وغير النسبيه', 'الاعداد العشريه الدوريه'], ways: ['steps', 'compare', 'reverse'],
    read: (q) => { if (!q.has(/دوري/)) return null; const m = /0\.(\d{1,6})/.exec(q.t); if (!m) return null; const rep = /(\d) (?:ال)?دوري(?:ه)?/.exec(q.t); const d = m[1].replace(/^(\d+?)\1+$/, '$1'); return { rep: rep && !m[1] ? rep[1] : d }; },
    params: () => ['3', '6', '7', '12', '45', '27', '81', '123', '09', '5'].map((rep) => ({ rep })),
    build: ({ rep }) => {
      const L = rep.length; const T = 10 ** L; const N = Number(rep); const D = T - 1; const ans = show(N / D) === String(r2(N / D)) ? `${N / gcd(N, D)}/${D / gcd(N, D)}` : `${N / gcd(N, D)}${D / gcd(N, D) === 1 ? '' : `/${D / gcd(N, D)}`}`; const s = `0.${rep.repeat(Math.ceil(4 / L) + 1).slice(0, Math.max(4, 2 * L))}...`;
      return {
        title: `${s} إلى كسر`, goal: 'نضرب لين يتطابق الدوري ونطرح فيروح', scene: fig(s, [0, 12, 0, 7], [{ t: 'txt', p: [6, 5.6], s: `${T}x = ${rep}.${rep.repeat(3).slice(0, 4)}...`, c: 'blue', size: 32 }, { t: 'txt', p: [6, 4], s: `x = ${s}`, c: 'orange', size: 32 }, { t: 'seg', p: [[2.5, 3.2], [9.5, 3.2]], c: 'ink' }, { t: 'txt', p: [6, 2.2], s: `${D}x = ${N}`, c: 'green', size: 36 }, { t: 'txt', p: [6, 0.8], s: `x = ${ans}`, c: 'red', size: 32 }], [{ say: `نفس الأرقام بعد الفاصلة في السطرين`, upto: 2 }, { ask: 'لو طرحنا، وش يروح؟ 🤔', say: `الدوري كله راح: ${D} س = ${N}`, upto: 4 }, { say: `س = ${ans}` }]),
        example: { q: s, steps: [{ expr: `x = ${s}`, why: 'نسميه س' }, { expr: `${T}x = ${rep}.${rep.repeat(3).slice(0, 4)}...`, why: `نضرب في ${T}: الدوري ${L === 1 ? 'رقم واحد' : `${L} أرقام`}` }, { expr: `${D}x = ${N}`, why: 'نطرح السطرين', act: { own: 'next', c: { line: `${T}x−x`, next: `${D}x=${N}` } } }, { expr: `x = ${ans}`, why: 'نقسم ونبسط' }], verify: { task: 'solve', expr: `${D}x = ${N}`, expect: [N / D] } },
        ans, back: { expr: `${N} ÷ ${D} = ${s}`, why: 'نقسم بالحاسبة ونتأكد' }, slip: { wrong: `${s} = ${N}/${T}`, why: `هذا ${N / T} بس، مو الدوري. المقام ${D}` }, cmp: [[`0.${rep} = ${show(N / T)}`, 'منتهي: المقام قوة للعشرة'], [`${s} = ${ans}`, `دوري: المقام ${D}`]],
        check: { q: `كم مقام 0.4444... قبل التبسيط؟`, verify: ev('10 - 1', 9), answer: '9', wrong: [10, 99, 4] },
      };
    },
  });
}
