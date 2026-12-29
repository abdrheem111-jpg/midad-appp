// Khalfoun 5.13: grade 9 again, the other forms the exercises of semester 2 take (a price for one, a quarter
// of a circle, a rope round a pipe, an open tube, km a minute to km an hour, two brackets with any letters).
// Each topic belongs to a lesson of the book (core/curriculum-om-9-10.js) beside the main one. See
// maths-lessons-om9a.js for what a template is and core/om-kit.js for mk().

import { algebra, algText, algTerms, algValue, outerTerms } from './om-algebra.js';

export function om9f(add0, h) {
  const { range, dec, ev, fig, lines, mk, plug, polar, solid, bone, without, show } = h;
  const add = (t) => add0({ grade: 9, ...t });
  const clock = (s) => { const H = Math.floor(s / 3600); const M = Math.floor((s % 3600) / 60); const S = Math.round(s % 60); const w = (n, one, two, few) => (n === 1 ? one : n === 2 ? two : `${n} ${n <= 10 ? few : one}`); return [H ? w(H, 'ساعة', 'ساعتين', 'ساعات') : '', M ? w(M, 'دقيقة', 'دقيقتين', 'دقائق') : '', S ? w(S, 'ثانية', 'ثانيتين', 'ثواني') : ''].filter(Boolean).join(' و'); };

  // ==================================================== rates
  const U13 = 'المزيد من المعدلات';
  const PER = { ساع: ['ساعة', 'ساعات'], يوم: ['يوم', 'أيام'], ايا: ['يوم', 'أيام'], دقي: ['دقيقة', 'دقائق'], دقا: ['دقيقة', 'دقائق'], لتر: ['لتر', 'لترات'], كيل: ['كيلو', 'كيلو'], اسب: ['أسبوع', 'أسابيع'], شهر: ['شهر', 'شهور'], قلم: ['قلم', 'أقلام'], مبا: ['مباراة', 'مباريات'] };
  add({
    id: 'g9-unit-rate', unit: U13, name: 'المعدل: كم للواحد؟', aliases: ['معدل الوحده', 'كم في الساعه الواحده', 'كم سعر الواحد'], ways: ['story', 'table', 'steps'],
    read: (q) => {
      if (q.has(/%|:|سرع|[xy=]|اضافي/) || !q.has(/كم/)) return null; const tail = q.t.slice(q.t.lastIndexOf('كم')); const half = q.has(/ونص(?:ف)?(?=\s|,|$)/) ? 0.5 : q.has(/وربع(?=\s|,|$)/) ? 0.25 : 0;
      const m = /(?:في|لل|سعر|ثمن|لكل|كل|ب) ?(?:ال)?([ء-ي]+)(?: (?:ال)?واحد\S*)?\s*$/.exec(tail.trim()); if (!m || /\d/.test(tail)) return null; const w = m[1].replace(/^ال/, '').replace(/^ل(?=لتر)/, ''); const key = Object.keys(PER).find((k) => w.startsWith(k)); if (!key) return null; const root = bone(PER[key][0]);
      let n = [...q.n]; let t = null; const two = new RegExp(`(?:^|\\s)(?:ساعتين|يومين|دقيقتين|اسبوعين|شهرين)`).test(q.t); if (two && n.length === 1) t = 2 + half; else { const near = [...q.t.matchAll(/(\d+(?:\.\d+)?) ([ء-ي]+)/g)].find((z) => bone(z[2]).startsWith(root.slice(0, 2)) || PER[key].some((p) => bone(p) === bone(z[2]))); if (near) { t = Number(near[1]); n = without(q, [t]); t += half; } }
      return t && n.length === 1 && n[0] > 0 ? { v: n[0], t, u: PER[key][0], us: PER[key][1] } : null;
    },
    params: () => [[120, 2.5, 'ساعة', 'ساعات'], [354, 6, 'يوم', 'أيام'], [3, 5, 'لتر', 'لترات'], [240, 4, 'ساعة', 'ساعات'], [84, 7, 'يوم', 'أيام'], [9, 12, 'قلم', 'أقلام'], [135, 9, 'دقيقة', 'دقائق'], [18, 4, 'مباراة', 'مباريات']].map(([v, t, u, us]) => ({ v, t, u, us })),
    build: ({ v, t, u, us }) => {
      const r = v / t; const n = Math.min(8, Math.ceil(t)); const W = 10 / n;
      return mk({ T: `${dec(v)} في ${dec(t)} ${us}: كم في ال${u}؟`, G: 'المعدل: نقسم على العدد ونعرف نصيب الواحد', S: fig('كم للواحد؟', [0, 12, 0, 7], [{ t: 'poly', p: [[1, 4], [11, 4], [11, 5.6], [1, 5.6]], c: 'blue' }, { t: 'txt', p: [6, 4.8], s: dec(v), c: 'blue', size: 30 }, ...range(1, n - 1).map((i) => ({ t: 'seg', p: [[1 + i * W, 4], [1 + i * W, 5.6]], c: 'ink', w: 2 })), { t: 'poly', p: [[1, 1.4], [1 + W, 1.4], [1 + W, 3], [1, 3]], c: 'red' }, { t: 'txt', p: [Math.max(3.6, 2.6 + W), 2.2], s: `1 = ${dec(r)}`, c: 'red', size: 28 }], [{ say: `هذي ${dec(v)} كلها، مقسومة على ${dec(t)}`, upto: 1 + n }, { ask: 'كم نصيب الواحد؟ 🤔', say: `${dec(r)} لكل ${u}` }]),
        q: `${dec(v)} ÷ ${dec(t)}`, s: [[`${dec(v)} ÷ ${dec(t)}`, `نقسم على عدد ال${us}`], [dec(r), `لكل ${u}`]], v: ev(`${v}/${t}`, r), a: `${dec(r)} لكل ${u}`, table: [[`ال${us}`, dec(t), '1', '2'], ['الكمية', dec(v), dec(r), dec(2 * r)]], back: [`${dec(r)} × ${dec(t)} = ${dec(r * t)}`, 'نرجع بالضرب'], slip: [dec(t / v, 3), 'قسم بالعكس: نقسم على اللي نبي واحد منه'], hook: 'عرضين في المحل: أي واحد أرخص للواحد؟', ck: [`وكم في 3 ${us}؟`, `${v}/${t}*3`, 3 * r, [r + 3, r / 3, v + 3]] });
    },
  });
  add({
    id: 'g9-pace', unit: U13, name: 'زمن كل كيلومتر', aliases: ['دقايق وثواني لكل كيلومتر', 'الوتيره'], ways: ['steps', 'story', 'table'],
    read: (q) => { if (!q.has(/كل كيلو|الكيلومتر|لكل كم|كل كم|الكيلو/) || !q.has(/دقي|دقا/)) return null; const d = q.before(/كم(?=\s|,|$)|كيلو/); const m = q.before(/دقيقه|دقائق|دقايق/); const s = q.before(/ثانيه|ثواني|ثوان/) ?? 0; return d && m !== null && d > 1 && q.n.length === (s ? 3 : 2) ? { d, m, s } : null; },
    params: () => [[15, 4, 25], [10, 5, 30], [42.2, 4, 10], [5, 6, 12], [21, 4, 40], [8, 5, 45], [3, 7, 20], [12, 4, 50]].map(([d, m, s]) => ({ d, m, s })),
    build: ({ d, m, s }) => {
      const one = m * 60 + s; const all = Math.round(one * d); const a = clock(all); const H = Math.floor(all / 60);
      return mk({ T: `${dec(d)} كم، وكل كيلو ${m} دقيقة و ${s} ثانية`, G: 'نحول كله ثواني، نضرب، ثم نرجع دقايق وساعات', S: lines('زمن السباق', [[`${m} × 60 + ${s} = ${one}`, 'الكيلو الواحد بالثواني', 'blue'], [`${one} × ${dec(d)} = ${all}`, 'نضرب في المسافة', 'orange'], [a, 'نرجعها دقايق وساعات', 'red']]), q: `${dec(d)} × (${m} د ${s} ث)`, s: [[`${m} × 60 + ${s} = ${one} ثانية`, 'الكيلو الواحد'], [`${one} × ${dec(d)} = ${all} ثانية`, 'المسافة كلها'], [`${all} ÷ 60 = ${H} دقيقة والباقي ${all - H * 60}`, 'نحول دقايق'], [a, 'الزمن كله']], v: ev(`(${m}*60+${s})*${d}`, one * d), a, hook: `عداء يركض ${dec(d)} كم وساعته تقول ${m}:${String(s).padStart(2, '0')} لكل كيلو`, slip: [`${dec(d * Number(`${m}.${String(s).padStart(2, '0')}`))} دقيقة`, `${s} ثانية مو ${dec(s / 100)} دقيقة: الدقيقة ٦٠ ثانية`], back: [`${all} ÷ ${dec(d)} = ${dec(all / d)}`, 'نتأكد بالقسمة'], ck: ['وكم ثانية ياخذ 2 كيلو؟', `(${m}*60+${s})*2`, one * 2, [one, m * 200 + s * 2, one * 2 + 60]] });
    },
  });
  const CONV = { mh: ['كم في الدقيقة', 'كم في الساعة', 60, 'الساعة 60 دقيقة'], hm: ['كم في الساعة', 'كم في الدقيقة', 1 / 60, 'الساعة 60 دقيقة'], sh: ['متر في الثانية', 'كم في الساعة', 3.6, 'الساعة 3600 ثانية والكيلو 1000 متر'], hs: ['كم في الساعة', 'متر في الثانية', 1 / 3.6, 'الكيلو 1000 متر والساعة 3600 ثانية'] };
  add({
    id: 'g9-speed-units', unit: U13, name: 'تحويل وحدة السرعة', aliases: ['تحويل السرعه', 'كم في الدقيقه الي كم في الساعه', 'متر في الثانيه الي كم في الساعه'], ways: ['steps', 'story', 'compare'],
    read: (q) => { if (q.n.length !== 1 || !(q.n[0] > 0) || q.has(/تسارع|تباط|مسافه|كم (?:ال)?زمن/)) return null; const t = q.t.replace(/كيلو ?مترا?ت?|كيلو/g, 'كم').replace(/ (?:\/|لكل|ب) ?(?:ال)?(?=ساع|دقي|ثاني)/g, ' في '); const U = [...t.matchAll(/(كم|متر|م) في (?:ال)?(ساعه|دقيقه|ثانيه)/g)].map((m) => `${m[1] === 'كم' ? 'k' : 'm'}${{ ساعه: 'h', دقيقه: 'm', ثانيه: 's' }[m[2]]}`); if (U.length !== 2) return null; const k = { 'km kh': 'mh', 'kh km': 'hm', 'ms kh': 'sh', 'kh ms': 'hs' }[U.join(' ')]; return k ? { k, v: q.n[0] } : null; },
    params: () => [['mh', 1.5], ['sh', 20], ['hs', 90], ['hm', 120], ['sh', 12.5], ['mh', 0.8], ['hs', 54], ['hm', 45]].map(([k, v]) => ({ k, v })),
    build: ({ k, v }) => {
      const [from, to, f, why] = CONV[k]; const x = v * f; const sum = { mh: `${v}*60`, hm: `${v}/60`, sh: `${v}*3600/1000`, hs: `${v}*1000/3600` }[k]; const say = { mh: `${dec(v)} × 60`, hm: `${dec(v)} ÷ 60`, sh: `${dec(v)} × 3600 ÷ 1000`, hs: `${dec(v)} × 1000 ÷ 3600` }[k]; const a = `${dec(x)} ${to}`;
      return mk({ T: `سرعة ${dec(v)} ${from}: كم ${to}؟`, G: why, S: lines('نحول السرعة', [[`${dec(v)} ${from}`, 'المعطى', 'blue'], [say, why, 'orange'], [a, 'الجواب', 'red']]), q: say, s: [[`${dec(v)} ${from}`, 'المعطى'], [say, why], [a, 'السرعة نفسها بوحدة ثانية']], v: ev(sum, x), a, hook: 'عداد السيارة يقول كم في الساعة، والعداء نقيسه بالمتر في الثانية', slip: [`${dec(v / f)} ${to}`, 'قلب الضرب والقسمة: نسأل كم مرة يتكرر في الوقت الأطول'], back: [`${dec(x)} ${{ mh: '÷ 60', hm: '× 60', sh: '÷ 3.6', hs: '× 3.6' }[k]} = ${dec(v)}`, 'نرجع ونتأكد'], ck: [`وضعف هذي السرعة كم ${to}؟`, `2*(${sum})`, dec(2 * x), [dec(x), dec(x + 2), dec(x / 2)]] });
    },
  });

  // ==================================================== parts of a circle, open tubes, turns
  const U16 = 'القياس'; const PART = { 180: 'نصف دائرة', 90: 'ربع دائرة' };
  add({
    id: 'g9-part-circle', unit: U16, name: 'نصف الدائرة وربعها ومحيط القطاع', aliases: ['مساحه نصف دائره', 'محيط نصف دائره', 'مساحه ربع دائره', 'محيط ربع دائره', 'محيط القطاع الدائري'], ways: ['picture', 'hands', 'steps'],
    read: (q) => {
      if (!q.has(/محيط|مساح/) || q.has(/مقصوص|الباقي|مستطيل|مربع|مثلث|اسطوان|كره|داخل/)) return null; const deg = q.has(/(?:نصف|نص) (?:ال)?دائره/) ? 180 : q.has(/ربع (?:ال)?دائره/) ? 90 : q.has(/قطاع/) && q.has(/محيط/) ? q.after(/زاويته|زاويه|الزاويه|زاويتها/) : null; if (!deg || deg >= 360) return null;
      const t = q.t.replace(/(?:نصف|نص|ربع) (?:ال)?دائره/g, ' '); const num = (re) => { const m = re.exec(t); return m ? Number(m[1]) : null; }; const r = num(/(?:نصف (?:ال)?قطر\S*|نق)[^\d]{0,12}(\d+(?:\.\d+)?)/); const d = r === null ? num(/قطر\S*[^\d]{0,12}(\d+(?:\.\d+)?)/) : null; const R = r ?? (d === null ? null : d / 2); return R && q.n.length === (deg === 180 || deg === 90 ? (q.has(/قطاع/) ? 2 : 1) : 2) ? { r: R, deg, k: q.has(/محيط/) ? 'P' : 'A', ...(d ? { d } : {}) } : null;
    },
    params: () => [{ r: 8, deg: 90, k: 'A' }, { r: 3, deg: 180, k: 'P', d: 6 }, { r: 5, deg: 180, k: 'A' }, { r: 8, deg: 90, k: 'P' }, { r: 4, deg: 120, k: 'P' }, { r: 7, deg: 180, k: 'A', d: 14 }, { r: 10, deg: 90, k: 'A' }, { r: 6, deg: 60, k: 'P' }, { r: 2.5, deg: 180, k: 'P', d: 5 }],
    build: ({ r, deg, k, d }) => {
      const f = deg / 360; const per = k === 'P'; const arc = f * 2 * r; const ex = per ? arc : f * r * r; const v = ex * Math.PI + (per ? 2 * r : 0); const nm = PART[deg] || `قطاع زاويته ${deg}°`; const F = show(f).includes('.') ? `${deg}/360` : show(f); const side = deg === 180 ? `${dec(2 * r)}` : `2 × ${dec(r)}`;
      return mk({ T: `${per ? 'محيط' : 'مساحة'} ${nm}: ${d ? `القطر ${dec(d)}` : `نصف القطر ${dec(r)}`}`, G: per ? 'المحيط: القوس مع الخطين المستقيمين' : `${nm}: ${F} من مساحة الدائرة كلها`,
        S: fig(nm, [0, 12, 0, 8], [{ t: 'circle', p: [6, 3.6], r: 3.3, c: 'dim' }, { t: 'arc', p: [6, 3.6], r: 3.3, a0: 0, a1: deg, c: 'red', w: per ? 10 : 4, fill: !per }, { t: 'seg', p: [[6, 3.6], [9.3, 3.6]], c: 'blue', w: per ? 8 : 4, s: dec(r), side: 1 }, { t: 'seg', p: [[6, 3.6], polar(6, 3.6, 3.3, deg)], c: 'blue', w: per ? 8 : 4 }], [{ say: `الدائرة كاملة، ونحن معنا ${nm}`, upto: 2 }, { ask: per ? 'لو نلف خيط حوله، كم قطعة؟ 🤔' : 'أي جزء من الدائرة؟ 🤔', say: per ? 'قوس، ومعه خطين مستقيمين' : `${F} من الدائرة` }, { say: `الجواب ${dec(v)} تقريباً` }]),
        q: per ? `${F} × 2 × π × ${dec(r)} + ${side}` : `${F} × π × ${dec(r)}^2`, s: [d ? [`${dec(d)} ÷ 2 = ${dec(r)}`, 'نصف القطر من القطر'] : null, per ? [`${F} × 2 × π × ${dec(r)} = ${dec(arc, 3)}π`, 'طول القوس'] : [`${F} × π × ${dec(r)}^2`, `${nm} من مساحة الدائرة`], per ? [`${dec(arc, 3)}π + ${side}`, 'ونضيف الخطين المستقيمين'] : [`${dec(ex, 3)}π`, 'بدلالة π'], [`≈ ${dec(v)}`, 'الجواب']], v: ev(per ? `${deg}/360*2*pi*${r}+2*${r}` : `${deg}/360*pi*${r}^2`, v), a: `≈ ${dec(v)}`, hook: deg === 180 ? 'باب مسجد فوقه قوس على شكل نصف دائرة' : 'قطعة بيتزا: كم حدودها كلها؟', stage: 'نقص دائرة ورق ونطويها، ونلف خيط حول القطعة', slip: [`≈ ${dec(per ? arc * Math.PI : Math.PI * r * r)}`, per ? 'هذا القوس بس، نسى الخطين' : 'هذي مساحة الدائرة كلها'], cmp: [['المساحة: داخل القطعة', 'جزء من π × نق^2'], ['المحيط: حدود القطعة', 'القوس مع نصفين قطر']], ck: ['وكم مساحة الدائرة كلها بدلالة π؟', `pi*${r}^2`, `${dec(r * r)}π`, [`${dec(2 * r)}π`, `${dec(r * r / 2)}π`, `${dec(4 * r * r)}π`]] });
    },
  });
  add({
    id: 'g9-wheel', knows: /اسطوان/, unit: U16, name: 'لفات العجلة والحبل', aliases: ['كم لفه تلف العجله', 'لف حبل حول انبوب', 'لفات العجله'], ways: ['story', 'hands', 'steps'],
    read: (q) => { if (!q.has(/لف|دور[هة]|دورات|دار/) || !q.has(/عجل|حبل|سلك|خيط|انبوب|اطار|دولاب|بكر/) || q.n.length !== 2 || q.has(/زاوي|درجه|°/)) return null; const r = q.after(/نصف قطر\S*|نصف القطر/); const d = r === null ? q.after(/قطره|قطرها|(?:ال)?قطر/) : 2 * r; if (!d) return null; const x = without(q, [r ?? d])[0]; const count = q.before(/مره|مرات|لفه|لفات|دوره|دورات/); return count === x ? { d, n: x, ...(r ? { r } : {}) } : null; },
    params: () => [[600, 18], [70, 10], [0.5, 100], [28, 5], [1.2, 50], [40, 25], [65, 8], [2, 30]].map(([d, n]) => ({ d, n })),
    build: ({ d, n, r }) => {
      const v = Math.PI * d * n;
      return mk({ T: `${dec(n)} لفات و${r ? `نصف القطر ${dec(r)}` : `القطر ${dec(d)}`}: كم الطول؟`, G: 'كل لفة طولها محيط الدائرة، ونضرب في عدد اللفات', S: fig('اللفات', [0, 12, 0, 8], [{ t: 'circle', p: [3.4, 4.2], r: 2.2, c: 'blue' }, { t: 'seg', p: [[1.2, 4.2], [5.6, 4.2]], c: 'orange', s: dec(d), side: 1 }, { t: 'seg', p: [[3.4, 2], [11.4, 2]], c: 'red', arrow: true, w: 6 }, { t: 'txt', p: [8, 1.1], s: 'لفة وحدة = π × القطر', c: 'red', size: 20 }, { t: 'txt', p: [8.6, 5], s: `× ${dec(n)}`, c: 'green', size: 34 }], [{ say: 'اللفة الوحدة طولها محيط الدائرة', upto: 4 }, { ask: `و ${dec(n)} لفات؟ 🤔`, say: `نضرب: ${dec(v)} تقريباً` }]), q: `${dec(n)} × π × ${dec(d)}`, s: [r ? [`2 × ${dec(r)} = ${dec(d)}`, 'القطر'] : null, [`π × ${dec(d)} ≈ ${dec(Math.PI * d)}`, 'لفة وحدة'], [`${dec(n)} × ${dec(d)}π = ${dec(n * d)}π`, 'كل اللفات'], [`≈ ${dec(v)}`, 'الطول كله']], v: ev(`${n}*pi*${d}`, v), a: `≈ ${dec(v)}`, hook: 'سيكل يمشي من البيت للمدرسة: كم لفة تلف العجلة؟', stage: 'نلف خيط حول علبة خمس مرات، نقيسه، ونقارن بالحساب', slip: [`≈ ${dec(n * Math.PI * (d / 2) ** 2)}`, 'هذي مساحة، ونحن نبي طول: المحيط'], ck: ['لو تضاعفت اللفات، كم الطول بدلالة π؟', `2*${n}*pi*${d}`, `${dec(2 * n * d)}π`, [`${dec(n * d)}π`, `${dec(4 * n * d)}π`, `${dec(n * d + 2)}π`]] });
    },
  });
  add({
    id: 'g9-open-cylinder', unit: U16, name: 'سطح الأسطوانة المفتوحة', aliases: ['مساحه سطح اسطوانه مفتوحه', 'المساحه الجانبيه للاسطوانه', 'سطح انبوب'], ways: ['hands', 'picture', 'compare'],
    read: (q) => { if (!q.has(/اسطوان|انبوب|كوب|علبه/) || !q.has(/سطح|جانبي/) || !q.has(/مفتوح|بدون غطا|من غير غطا|جانبي/) || q.n.length !== 2) return null; const r0 = q.after(/نصف قطر\S*|نصف القطر|نق/); const d = r0 === null ? q.after(/قطره|قطرها|القطر|قطر/) : null; const r = r0 ?? (d === null ? null : d / 2); const H = q.after(/ارتفاعها|ارتفاعه|الارتفاع|ارتفاع|طولها|طوله/); const e = q.has(/الجهتين|الطرفين|جانبي/) ? 0 : 1; return r && H ? { r, h: H, e, ...(d ? { d } : {}) } : null; },
    params: () => [{ r: 3, h: 6, e: 0, d: 6 }, { r: 4, h: 10, e: 1 }, { r: 5, h: 12, e: 0 }, { r: 3.5, h: 9, e: 1, d: 7 }, { r: 2, h: 15, e: 0 }, { r: 6, h: 8, e: 1 }, { r: 10, h: 25, e: 0, d: 20 }],
    build: ({ r, h: H, e, d }) => {
      const x = 2 * r * H + e * r * r; const v = x * Math.PI;
      return mk({ T: `سطح أسطوانة مفتوحة ${e ? 'من فوق' : 'من الجهتين'}: ${d ? `القطر ${dec(d)}` : `نصف القطر ${dec(r)}`} والارتفاع ${dec(H)}`, G: e ? 'الجانب مستطيل، ومعه قاعدة وحدة' : 'نفتحها يطلع مستطيل بس', S: fig('نفتح الأسطوانة', [0, 12, 0, 8], [{ t: 'poly', p: [[1.5, 2.6], [10.5, 2.6], [10.5, 6.6], [1.5, 6.6]], c: 'blue' }, { t: 'txt', p: [6, 7.2], s: `2 × π × ${dec(r)}`, c: 'orange', size: 24 }, { t: 'txt', p: [11.3, 4.6], s: dec(H), c: 'green', size: 24 }, ...(e ? [{ t: 'circle', p: [6, 1.3], r: 1.2, c: 'red', fill: true }] : [])], [{ say: 'نقص الأسطوانة ونفردها: مستطيل', upto: 3 }, { ask: e ? 'وش باقي معه؟ 🤔' : 'فيه قواعد؟ 🤔', say: e ? 'قاعدة وحدة بس، لأن فوق مفتوح' : 'لا، مفتوحة من الجهتين' }]), q: `2 × π × ${dec(r)} × ${dec(H)}${e ? ` + π × ${dec(r)}^2` : ''}`, s: [d ? [`${dec(d)} ÷ 2 = ${dec(r)}`, 'نصف القطر'] : null, [`2 × π × ${dec(r)} × ${dec(H)} = ${dec(2 * r * H)}π`, 'الجانب: مستطيل طوله المحيط'], e ? [`π × ${dec(r)}^2 = ${dec(r * r)}π`, 'والقاعدة الوحدة'] : null, [`${dec(x)}π ≈ ${dec(v)}`, 'مساحة السطح']], v: ev(`2*pi*${r}*${H}+${e}*pi*${r}^2`, v), a: `≈ ${dec(v)}`, hook: 'كوب بدون غطا: كم ورق يغلفه؟', slip: [`≈ ${dec(2 * Math.PI * r * (r + H))}`, 'هذي للمقفولة: حسب قاعدتين'], ck: ['وكم مساحة الجانب بس بدلالة π؟', `2*pi*${r}*${H}`, `${dec(2 * r * H)}π`, [`${dec(r * H)}π`, `${dec(r * r * H)}π`, `${dec(2 * r * H + 2 * r * r + 1)}π`]] });
    },
  });

  // ==================================================== two brackets, any letters
  add({
    id: 'g9-expand-product', unit: 'المزيد من العمليات الجبرية', name: 'ضرب قوسين فيهم أسس أو حرفين', aliases: ['ضرب قوسين فيهم تربيع', 'فك قوسين بحرفين'], ways: ['table', 'steps', 'picture'],
    read: (q) => { const e = q.runs.find((r) => /^\s*\(([^()]*[xy][^()]*)\)\s*\*?\s*\(([^()]*[xy][^()]*)\)\s*$/.test(r)); if (!e || q.has(/حلل|تحليل|حل /)) return null; const m = /^\s*\(([^()]*)\)\s*\*?\s*\(([^()]*)\)/.exec(e); const [A, B] = [m[1], m[2]].map(algebra); if (!A || !B || A.size !== 2 || B.size !== 2) return null; return { a: algText(A), b: algText(B) }; },
    params: () => [['4x^2 - 3', '3x^2 + 1'], ['x + y', '2x - 3y'], ['x^2 + 5', 'x^2 - 2'], ['3x - y', 'x + 4y'], ['2x^2 + 1', 'x - 3'], ['x + 2y', 'x - 2y'], ['5 - x^2', '2 + x^2'], ['xy + 1', 'xy - 4']].map(([a, b]) => ({ a, b })),
    build: ({ a, b }) => {
      const [A, B] = [a, b].map((s) => outerTerms(s).map((z) => z.replace(/^\+\s*/, '').replace(/^-\s*/, '-'))); const e = `(${a})(${b})`; const P = algebra(e); const cell = (p, z) => algText(algebra(`(${p})*(${z})`)); const C = [cell(A[0], B[0]), cell(A[0], B[1]), cell(A[1], B[0]), cell(A[1], B[1])]; const join = C.map((z, i) => (i ? (z.startsWith('-') ? `- ${z.slice(1)}` : `+ ${z}`) : z)).join(' '); const ans = algText(P); const V = { x: 2, y: 3 }; const val = algValue(P, 2, 3); void algTerms;
      return mk({ T: `فك ${e}`, G: 'كل حد في الأول ينضرب في كل حد في الثاني: أربع ضربات', S: fig('جدول الضرب', [0, 12, 0, 8], [{ t: 'table', p: [1.5, 7], w: 9, h: 4.6, rows: [['×', B[0], B[1]], [A[0], C[0], C[1]], [A[1], C[2], C[3]]], side: true }, { t: 'txt', p: [6, 1.2], s: ans, c: 'red', size: 28 }], [{ say: 'نحط الأول على الجنب والثاني فوق', upto: 1 }, { ask: 'كم خانة نجمع؟ 🤔', say: 'أربع خانات، ونجمع المتشابه' }]), q: e, s: [[e, 'السؤال'], [join, 'أربع ضربات'], [ans, 'نجمع المتشابه']], v: ev(plug(e.replace(')(', ')*('), V), val), a: ans, table: [['×', B[0], B[1]], [A[0], C[0], C[1]], [A[1], C[2], C[3]]], slip: [`${C[0]} ${C[3].startsWith('-') ? `- ${C[3].slice(1)}` : `+ ${C[3]}`}`, 'ضرب الأول في الأول والثاني في الثاني بس: ناقص ضربتين'], back: [`لما x = 2 و y = 3: ${show(val)}`, 'نجرب عدد في السؤال وفي الجواب'], ck: ['كم قيمتها لما x = 1 و y = 1؟', plug(e.replace(')(', ')*('), { x: 1, y: 1 }), algValue(P, 1, 1), [algValue(P, 1, 1) + 2, algValue(P, 1, 1) - 3, algValue(P, 2, 1) + 7]] });
    },
  });

  // ==================================================== a root made simple, and roots added (asked in class beside the squares and roots)
  const cutRoot = (n) => { let s = 1; for (let i = 2; i * i <= n; i += 1) if (n % (i * i) === 0) s = i; return [s, n / (s * s)]; }; const R = (k, r) => (r === 1 ? String(k) : `${k === 1 ? '' : k === -1 ? '-' : k}√(${r})`);
  add({
    id: 'g9-root-simple', unit: 'أنواع الأعداد والعمليات عليها', name: 'تبسيط الجذر وجمع الجذور', aliases: ['تبسيط الجذر', 'تبسيط الجذور', 'جمع الجذور', 'طرح الجذور', 'ضرب الجذور'], ways: ['steps', 'compare', 'question'],
    read: (q) => {
      if (q.has(/تكعيب|[xy=]|انطاق|مساح|محيط|حجم|تقدير|قدر|تقريب|قرب/)) return null; const at = [...q.t.matchAll(/(\d*)\s*sqrt\s*(\d+)(?![\d.])/g)]; const L = at.map((m) => +m[2]); if (!L.length || L.some((v) => v > 2000) || q.n.length !== L.length || at.some((m) => m[1])) return null;
      if (L.length === 1) return q.has(/بسط|تبسيط|ابسط/) && cutRoot(L[0])[0] > 1 && cutRoot(L[0])[1] > 1 ? { n: L[0] } : null; if (L.length !== 2) return null; const mid = q.t.slice(at[0].index + at[0][0].length, at[1].index);
      const op = /\+/.test(mid) || (/^\s*و\s*$/.test(mid) && q.has(/اجمع|جمع|مجموع/)) ? '+' : /-/.test(mid) ? '-' : /\*|^\s*في\s*$/.test(mid) ? '*' : null; if (!op || q.has(/\//)) return null; const [a, b] = L; return op === '*' || (cutRoot(a)[1] === cutRoot(b)[1] && cutRoot(a)[1] > 1) ? { n: a, m: b, op } : null;
    },
    params: () => [{ n: 72 }, { n: 48 }, { n: 8, m: 18, op: '+' }, { n: 50 }, { n: 75, m: 12, op: '-' }, { n: 98 }, { n: 20, m: 45, op: '+' }, { n: 6, m: 3, op: '*' }, { n: 180 }, { n: 8, m: 2, op: '*' }],
    build: ({ n, m, op }) => {
      const [s, r] = cutRoot(n); const cut = (v) => { const [k, w] = cutRoot(v); return k > 1 ? `√(${k * k} × ${w})` : `√(${v})`; };
      if (!op) return mk({ T: `بسط √(${n})`, G: 'ندور على أكبر مربع كامل يقسم العدد ونطلعه برا الجذر', S: lines('تبسيط الجذر', [[`√(${n})`, 'السؤال', 'blue'], [cut(n), `أكبر مربع كامل فيه ${s * s}`, 'orange'], [R(s, r), `جذر ${s * s} هو ${s}`, 'red']]), q: `√(${n})`, s: [[`√(${n}) = ${cut(n)}`, `${n} = ${s * s} × ${r}`], [`√(${s * s}) × √(${r})`, 'نفصل الجذرين'], [R(s, r), `جذر ${s * s} هو ${s}`]], v: [ev(`sqrt(${n})`, Math.sqrt(n)), ev(`${s}*sqrt(${r})`, Math.sqrt(n))], a: R(s, r), back: [`${s}^2 × ${r} = ${n}`, 'نرجع العدد داخل الجذر'], slip: [R(s * s, r), `طلع ${s * s} نفسه، والمفروض جذره ${s}`], ck: [`كم ${s} × ${s} × ${r}؟`, `${s}*${s}*${r}`, n, [s * r, s * s, 2 * n]] });
      const [k, w] = cutRoot(m); if (op === '*') { const [z, y] = cutRoot(n * m); const A = R(z, y); return mk({ T: `√(${n}) × √(${m})`, G: 'نضرب اللي تحت الجذرين وبعدين نبسط', S: lines('ضرب الجذور', [[`√(${n}) × √(${m})`, 'السؤال', 'blue'], [`√(${n * m})`, 'جذر واحد', 'orange'], [A, 'أبسط صورة', 'red']]), q: `√(${n}) × √(${m})`, s: [[`√(${n} × ${m})`, 'نجمعهم تحت جذر واحد'], [`√(${n * m})`, 'نضرب'], [A, y === 1 ? 'مربع كامل' : `نطلع ${z * z}`]], v: ev(`sqrt(${n})*sqrt(${m})`, z * Math.sqrt(y)), a: A, slip: [`√(${n + m})`, 'جمع اللي تحت الجذر، والعملية ضرب'], ck: [`كم ${n} × ${m}؟`, `${n}*${m}`, n * m, [n + m, n * m + m, n * m - n]] }); }
      const t = op === '+' ? s + k : s - k; const A = t === 0 ? '0' : R(t, r); const o = op;
      return mk({ T: `√(${n}) ${o} √(${m})`, G: 'نبسط كل جذر، وبعدين نجمع المتشابه مثل ما نجمع س مع س', S: lines(op === '+' ? 'جمع الجذور' : 'طرح الجذور', [[`√(${n}) ${o} √(${m})`, 'السؤال', 'blue'], [`${R(s, r)} ${o} ${R(k, w)}`, 'بسطنا كل واحد', 'orange'], [A, `المتشابه √(${r})`, 'red']]), q: `√(${n}) ${o} √(${m})`, s: [...(s > 1 ? [[`√(${n}) = ${R(s, r)}`, `${n} = ${s * s} × ${r}`]] : []), ...(k > 1 ? [[`√(${m}) = ${R(k, w)}`, `${m} = ${k * k} × ${w}`]] : []), [`${R(s, r)} ${o} ${R(k, w)}`, 'صاروا متشابهين'], [A, `${s} ${o} ${k} = ${t}`]], v: ev(`sqrt(${n})${o}sqrt(${m})`, t * Math.sqrt(r)), a: A, slip: [`√(${op === '+' ? n + m : Math.abs(n - m)})`, op === '+' ? 'ما نجمع اللي تحت الجذر' : 'ما نطرح اللي تحت الجذر'], ck: [`كم ${s} ${o} ${k}؟`, `${s}${o}${k}`, t, [t + 1, s * k + 7, t + 3]] });
    },
  });
  void solid;
}
