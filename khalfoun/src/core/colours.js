// 5.18 «بأي لون»: any colour he names becomes a real one. The 13 colours of the drawing tools
// (COLORS, known by an id) stay as they were; beside them: about 90 more names as they are said in
// Oman and the Gulf («عنابي», «فستقي», «كحلي»…), shades («أزرق فاتح», «أخضر غامق مرة», «وردي
// فسفوري»), two colours together («أخضر مايل للأزرق», «بين الأحمر والأصفر»), the colour of a thing
// («لون البحر»), English names and #codes. Pure: a table and a little arithmetic, no model.

import { normalize } from './arabic.js';

/** The drawing tools' own colours, by id (masculine, feminine and Gulf forms) → hex without «#». */
export const COLORS = {
  red: { ar: 'أحمر', hex: 'E63946', names: ['احمر', 'حمرا', 'حمراء', 'حمره', 'أحمر'] },
  blue: { ar: 'أزرق', hex: '1D70B8', names: ['ازرق', 'زرقا', 'زرقاء', 'زرقه'] },
  green: { ar: 'أخضر', hex: '2A9D5C', names: ['اخضر', 'خضرا', 'خضراء', 'خضره'] },
  yellow: { ar: 'أصفر', hex: 'F4C430', names: ['اصفر', 'صفرا', 'صفراء', 'صفره'] },
  orange: { ar: 'برتقالي', hex: 'F4842A', names: ['برتقالي', 'برتقاليه', 'برتقالي اللون'] },
  purple: { ar: 'بنفسجي', hex: '8E44AD', names: ['بنفسجي', 'بنفسجيه', 'موف', 'ليلكي'] },
  pink: { ar: 'وردي', hex: 'F06292', names: ['وردي', 'ورديه', 'زهري', 'زهريه', 'بمبي'] },
  black: { ar: 'أسود', hex: '222222', names: ['اسود', 'سودا', 'سوداء'] },
  white: { ar: 'أبيض', hex: 'FFFFFF', names: ['ابيض', 'بيضا', 'بيضاء'] },
  gray: { ar: 'رمادي', hex: '8A8F98', names: ['رمادي', 'رماديه', 'رصاصي', 'سكني'] },
  brown: { ar: 'بني', hex: '8B5A2B', names: ['بني', 'بنيه', 'قهوائي'] },
  gold: { ar: 'ذهبي', hex: 'C9962C', names: ['ذهبي', 'ذهبيه'] },
  sky: { ar: 'سماوي', hex: '4FC3F7', names: ['سماوي', 'سماويه', 'لبني'] },
};

// every other name: "hex names…" (each also with «ة», «ال», and without its last «ي»)
const MORE = `
E63946 حمر ريد red
1D70B8 زرق بلو blue
2A9D5C خضر قرين جرين green
F4C430 صفر يلو yellow
F4842A اورنج orange
8E44AD بيربل purple
F06292 بينك بنك pink وردى روز
222222 سود بلاك black
FFFFFF بيض وايت white
8A8F98 قري جراي gray grey فيراني جردوني
8B5A2B براون brown اسمر
C9962C قولد جولد gold دهبي
7B1E3A عنابي ماروني مارون maroon نبيتي
722F37 خمري نبيذي توتي
800020 بورجوندي برغندي burgundy
14284B كحلي نيفي navy
283593 نيلي indigo
2A4FC7 ملكي رويال
006994 بحري
17A2B0 تركواز تركوازي فيروزي فيروز turquoise
0F9D94 تيل teal
00BCD4 سيان cyan
0F5C6E بترولي
93C572 فستقي pistachio
6B7B2A زيتي زيتوني olive
4C9A2A عشبي حشيشي
C0D62B ليموني lime
8DB600 تفاحي
3EB489 نعناعي منت mint
1F8A5B زمردي emerald
9CAF88 مريمي sage
B06CC9 موف موفي mauve
C8A2C8 ليلكي lilac
B39DDB لافندر خزامي lavender
4B2142 باذنجاني بيتنجاني
9B1B6E ارجواني magenta
E91E8C فوشي فوشيا فوشيه فوشا fuchsia
DC143C قرمزي crimson
B00020 قاني قانى
B5122F كرزي
C2243A رماني
9B111E ياقوتي ruby
F2355B بطيخي
FF7F50 مرجاني كورال coral
FA8072 سلموني سلمون salmon
FFB07C مشمشي
FF9E80 خوخي peach
F6A5B8 لحمي
B5523B قرميدي طوبي آجري
B7410E صدئي صدى
E3A21A زعفراني كركمي
D4A017 خردلي mustard
FFB300 كهرماني عنبري amber
D98E04 عسلي
FFE135 موزي كناري
E8D3A2 بيج beige
FFF1D0 كريمي كريم cream
FFF6E0 سكري سكرى
F8F4E3 عاجي ivory
F0EDE5 لؤلؤي لولوي
FBFDFF ثلجي
D9B982 رملي صحراوي
C19A6B جملي كاميل camel
BDB76B كاكي khaki
A0845C ترابي
9C4A1A حناوي حنائي
5D3A1A شوكولاتي شوكلاتي شكلاتي كاكاوي بندقي
4B2E1E محروق
B87333 نحاسي copper
CD7F32 برونزي bronze
B9BEC6 فضي سلفر سيلفر silver
36454F فحمي charcoal
9A9DA3 دخاني
C6FF00 فسفوري فوسفوري فلوري نيون neon`;

/** The colour of a thing: «لون البحر», «مثل لون الرمان». */
const THINGS = `
4FC3F7 السما السماء
006994 البحر
4C9A2A العشب الزرع الحشيش الشجر
B00020 الدم الفلفل
D6246E الورد
C2243A الرمان الفراوله الطماط
C0D62B الليمون
F4842A البرتقال الجزر
FFE135 الموز
4B2142 الباذنجان
6B3F1D القهوه الخشب الشوكولاته
A0845C التراب
D9B982 الرمل الصحرا
D98E04 العسل
FFFFFF الثلج الحليب القطن
14284B الليل
222222 الفحم
F2541B النار
FFB300 الشمس
C9962C الذهب
B9BEC6 الفضه
6B7B2A الزيتون`;

/** CSS names in English that mean something else than the words above, or are often said. */
const CSS = 'aqua:00FFFF azure:F0FFFF chocolate:D2691E darkblue:00008B darkcyan:008B8B darkgray:A9A9A9 darkgreen:006400 darkmagenta:8B008B darkorange:FF8C00 darkred:8B0000 darkviolet:9400D3 deeppink:FF1493 deepskyblue:00BFFF dodgerblue:1E90FF firebrick:B22222 forestgreen:228B22 goldenrod:DAA520 greenyellow:ADFF2F hotpink:FF69B4 indianred:CD5C5C lawngreen:7CFC00 lightblue:ADD8E6 lightcoral:F08080 lightgray:D3D3D3 lightgreen:90EE90 lightpink:FFB6C1 lightsalmon:FFA07A lightseagreen:20B2AA lightskyblue:87CEFA lightyellow:FFFFE0 limegreen:32CD32 mediumblue:0000CD mediumpurple:9370DB mediumseagreen:3CB371 midnightblue:191970 olivedrab:6B8E23 orangered:FF4500 orchid:DA70D6 plum:DDA0DD powderblue:B0E0E6 rosybrown:BC8F8F royalblue:4169E1 saddlebrown:8B4513 sandybrown:F4A460 seagreen:2E8B57 sienna:A0522D skyblue:87CEEB slateblue:6A5ACD slategray:708090 springgreen:00FF7F steelblue:4682B4 tan:D2B48C tomato:FF6347 violet:EE82EE wheat:F5DEB3 yellowgreen:9ACD32';

const PLAIN = new Map(); // the 13 (a shade is made out of these); word → hex
const NAMED = new Map(); // all the others
const THING = new Map();
const add = (map, word, hex) => { const n = normalize(word); if (n && !map.has(n)) map.set(n, hex); };
for (const line of MORE.trim().split('\n')) {
  const [hex, ...names] = line.trim().split(' ');
  for (const n of names) { add(NAMED, n, hex); if (/ي$/.test(normalize(n))) add(NAMED, `${normalize(n)}ه`, hex); }
}
for (const c of Object.values(COLORS)) for (const n of c.names) if (!NAMED.has(normalize(n))) add(PLAIN, n, c.hex);
for (const [n, hex] of [...NAMED]) if (Object.values(COLORS).some((c) => c.hex === hex)) { PLAIN.set(n, hex); NAMED.delete(n); }
for (const line of THINGS.trim().split('\n')) { const [hex, ...names] = line.trim().split(' '); for (const n of names) add(THING, n, hex); }
for (const p of CSS.split(' ')) { const [n, hex] = p.split(':'); add(NAMED, n, hex); }

// ---------------------------------------------------------------- arithmetic

const parts = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, k) => { const x = parts(a); const y = parts(b); return toHex(x.map((v, i) => v + (y[i] - v) * k)); };
function hsl(hex) {
  const [r, g, b] = parts(hex).map((v) => v / 255); const hi = Math.max(r, g, b); const lo = Math.min(r, g, b); const d = hi - lo; const l = (hi + lo) / 2;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
function fromHsl(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}
/** How bright it looks (0 black … 1 white). */
export function brightness(hex) {
  const [r, g, b] = parts(String(hex).replace('#', '')).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** What people call a colour, roughly: its band on the wheel, or black, grey, white. */
function band(hex) {
  const [h, s, l] = hsl(hex);
  if (l < 0.16) return 'black'; if (l > 0.95) return 'white'; if (s < 0.14) return 'gray';
  if (h >= 15 && h < 45 && l < 0.42) return 'brown'; if (h >= 325 && l < 0.42) return 'red';
  return ['red', 'orange', 'yellow', 'green', 'sky', 'blue', 'purple', 'pink', 'red'][[15, 40, 68, 168, 198, 252, 292, 346, 361].findIndex((x) => h < x)];
}
/** Whether he would call them the same colour («الأخضر» for a pistachio green too). */
export function sameFamily(a, b) {
  const [x, y] = [a, b].map((h) => String(h).replace('#', '')); const p = parts(x); const q = parts(y);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 40 || band(x) === band(y);
}
/** The thin edge that keeps a colour readable on any page: white around dark colours, dark around pale ones. */
export const edgeFor = (hex) => (/^#?[0-9a-f]{6}$/i.test(hex || '') && brightness(hex) > 0.5 ? 'rgba(24,28,36,0.85)' : 'rgba(255,255,255,0.92)');

const LIGHTER = new Set(['فاتح', 'فاتحه', 'خفيف', 'خفيفه', 'هادي', 'هاديه', 'باهت', 'باهته', 'باستيل', 'افتح', 'light', 'مفتوح', 'مفتوحه']);
const DARKER = new Set(['غامق', 'غامقه', 'غامج', 'غامجه', 'داكن', 'داكنه', 'معتم', 'غميق', 'اغمق', 'ادكن', 'ثقيل', 'ثقيله', 'dark', 'دارك']);
const VIVID = new Set(['قوي', 'قويه', 'فاقع', 'فاقعه', 'صارخ', 'ساطع', 'ساطعه', 'زاهي', 'زاهيه', 'مشع', 'واضح', 'قاني']);
const NEON = new Set(['فسفوري', 'فسفوريه', 'فوسفوري', 'فوسفوريه', 'فلوري', 'نيون', 'neon']);
const VERY = new Set(['وايد', 'واجد', 'كثير', 'مره', 'جدا', 'حيل', 'مررره']);
const BIT = new Set(['شوي', 'شويه', 'قليل', 'خفيف', 'نص']);
/** «مزرق», «مخضر»: leaning to it. */
const LEANING = { مزرق: 'ازرق', مزرقه: 'ازرق', مخضر: 'اخضر', مخضره: 'اخضر', محمر: 'احمر', محمره: 'احمر', مصفر: 'اصفر', مصفره: 'اصفر' };

function shade(hex, way, much = 1) {
  const [h, s, l] = hsl(hex);
  if (way === 'light') return s < 0.08 ? mix(hex, 'FFFFFF', 0.45 * much) : fromHsl(h, Math.min(1, s * 0.95 + 0.05), Math.min(0.93, l + (0.86 - Math.min(l, 0.84)) * 0.62 * much));
  if (way === 'dark') return fromHsl(h, Math.min(1, s * 1.05), Math.max(0.07, l * (1 - 0.42 * much)));
  if (way === 'neon') return s < 0.08 ? 'C6FF00' : fromHsl(h > 100 && h < 160 ? 111 : h > 300 && h < 352 ? 322 : h > 40 && h < 60 ? 61 : h, 1, 0.54);
  return fromHsl(h, Math.min(1, s * 1.25 + 0.12), Math.max(0.4, Math.min(0.55, l))); // vivid
}

const al = (w) => (/^ال..+/.test(w) ? w.slice(2) : w);
const one = (w) => PLAIN.get(w) || NAMED.get(w) || PLAIN.get(al(w)) || NAMED.get(al(w)) || null;
const isPlain = (w) => PLAIN.has(w) || PLAIN.has(al(w));
const drop = (w, re) => { const m = re.exec(w); return m ? w.slice(m[0].length) : null; };

/**
 * Reads a colour at the start of a list of normalized words.
 * @param {string[]} w
 * @returns {{hex: string, used: number} | null} hex as '#RRGGBB'; used: how many words the colour took
 */
export function readColour(w) {
  let i = 0; let hex = null;
  const at = (k) => al(w[k] || '');
  if (w[0] === 'لون' && w.length > 1) i = 1;
  // «لون البحر», «زي السماء»
  let j = i; while (/^(?:مثل|زي|كلون|نفس|لون)$/.test(w[j] || '')) j += 1;
  if (j > 0 || i > 0) { const t = THING.get(w[j]) || THING.get(`ال${w[j]}`); if (t) { hex = t; i = j + 1; } }
  // «ما بين الأزرق والأخضر», «خليط من…», «خلطه احمر واصفر»
  const mixed = !hex && /^(?:بين|خليط|خلطه|مزيج|ما)$/.test(w[i] || '');
  if (mixed) while (/^(?:ما|بين|خليط|خلطه|مزيج|من|لون|اللون)$/.test(w[i] || '')) i += 1;
  if (!hex) {
    if (/^(?:فاتح|غامق|داكن|فاتحه)$/.test(at(i)) && one(w[i + 1] || '')) { hex = `#${shade(one(w[i + 1]), LIGHTER.has(at(i)) ? 'light' : 'dark')}`; return { hex, used: i + 2 }; }
    hex = one(w[i] || '');
    if (!hex) return null;
    i += 1;
  }
  if (mixed) {
    const k = w[i] === 'و' ? i + 1 : i; const b = one(w[k] || '') || one(drop(w[k] || '', /^و/) || '');
    if (b) return { hex: `#${mix(hex, b, 0.5)}`, used: k + 1 };
  }
  for (let guard = 0; guard < 4 && i < w.length; guard += 1) {
    const x = at(i);
    // «أزرق سماوي», «أحمر عنابي», «أصفر ليموني»: the finer name wins; «أحمر برتقالي»: between the two
    if (NAMED.has(x) && !NEON.has(x) && guard === 0) { hex = x === 'ملكي' && !isPlain(w[i - 1]) ? hex : NAMED.get(x); i += 1; continue; }
    if (x === 'سماوي' && guard === 0) { hex = COLORS.sky.hex; i += 1; continue; }
    if (NEON.has(x)) { hex = shade(hex, 'neon'); i += 1; continue; }
    const way = LIGHTER.has(x) ? 'light' : DARKER.has(x) ? 'dark' : VIVID.has(x) ? 'vivid' : null;
    if (way) {
      let much = 1; i += 1;
      while (VERY.has(w[i]) || BIT.has(w[i])) { much = VERY.has(w[i]) ? 1.5 : 0.5; i += 1; }
      hex = shade(hex, way, much); continue;
    }
    if (LEANING[x]) { hex = mix(hex, one(LEANING[x]), 0.4); i += 1; continue; }
    // «أخضر مايل للأزرق», «أزرق على أخضر»
    const lean = /^(?:مايل|يميل|ضارب|قريب)$/.test(x) ? 1 : x === 'علي' ? 0 : -1;
    if (lean >= 0) {
      let k = i + lean; if (/^(?:علي|الي|ل|من|لل)$/.test(w[k] || '') ) k += 1;
      const b = one(w[k] || '') || one((w[k] || '').replace(/^لل/, '')) || one((w[k] || '').replace(/^[لب](?:ال)?/, ''));
      if (b) { hex = mix(hex, b, 0.38); i = k + 1; continue; }
    }
    if (guard === 0 && PLAIN.has(x) && PLAIN.get(x) !== hex) { hex = mix(hex, PLAIN.get(x), 0.4); i += 1; continue; }
    break;
  }
  return { hex: hex[0] === '#' ? hex : `#${hex}`, used: i };
}

const CODE = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;
/**
 * Any way of naming a colour → '#RRGGBB': one of the ids, a #code, an English name, or his own words.
 * @param {string} value @param {string|null} [otherwise] what to give when it is not a colour
 */
export function hexOf(value, otherwise = null) {
  const v = String(value ?? '').trim();
  if (!v) return otherwise;
  if (Object.hasOwn(COLORS, v)) return `#${COLORS[v].hex}`;
  const m = CODE.exec(v);
  if (m && (v[0] === '#' || /\d/.test(v))) return `#${(m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]).toUpperCase()}`;
  const w = normalize(v).split(' ').filter(Boolean);
  if (w.length > 1 && /^(?:باللون|بلون|اللون)$/.test(w[0])) w[0] = 'لون'; else if (w.length) w[0] = w[0].replace(/^(?:بال|لل)(?=..)/, '');
  if (!w.length || w.length > 8) return otherwise;
  const latin = NAMED.get(w.join('')) || PLAIN.get(w.join(''));
  if (latin) return `#${latin}`;
  const r = readColour(w);
  return r && r.used === w.length ? r.hex : otherwise;
}

/** The drawing tools' id for a colour that is exactly one of theirs, else null («فستقي» has none). */
export function colourId(hex) {
  const h = String(hex || '').replace('#', '').toUpperCase();
  return Object.keys(COLORS).find((k) => COLORS[k].hex === h) || null;
}

/** A colour as the tools keep it: their id when it is one of theirs, else '#RRGGBB'; null when it is no colour. */
export const colourValue = (v) => { const h = hexOf(v); return h ? colourId(h) || h : null; };

/** «كل كلمة بلون», «بألوان مختلفة», «ملون»: these, one after the other. */
export const RAINBOW = Object.freeze(['#E63946', '#F4842A', '#2A9D5C', '#1D70B8', '#8E44AD', '#E91E8C']);
const MANY = /^(?:(?:ال)?الوان (?:مختلفه|متعدده|كثيره|منوعه)|قوس قزح|الوان قوس قزح|الوان قوس المطر)$/;

/**
 * Finds the colour he wants among normalized words, only where he says it as a colour: «باللون …»,
 * «بلون …», «بالأحمر», «لونه …». (In «اكتب أحب اللون الأحمر» the colour is what to write.)
 * @param {string[]} w
 * @returns {{hex: string|null, many?: boolean, from: number, to: number} | null} words from…to−1 are the colour's
 */
export function findColour(w) {
  for (let i = 0; i < w.length; i += 1) {
    const x = w[i];
    if (x === 'كل' && w[i + 1] === 'كلمه' && /^بلون/.test(w[i + 2] || '')) return { hex: null, many: true, from: i, to: i + 3 };
    if (/^(?:ملون|ملونه|بالالوان)$/.test(x)) return { hex: null, many: true, from: i, to: i + 1 };
    if (/^ب(?:ال)?(?:الوان|لوان)$|^بقوس$/.test(x)) for (const n of [4, 3, 2, 1]) if (i + n <= w.length && MANY.test([x.slice(1), ...w.slice(i + 1, i + n)].join(' '))) return { hex: null, many: true, from: i, to: i + n };
    let from = -1; // where the colour's own words start
    let first = null; // its first word, when «ب» is on it
    if (/^(?:باللون|بلون|بلونه|بلونها|لونه|لونها|لونهم|ولونه|ولونها)$/.test(x)) from = i + 1;
    else if ((x === 'ب' || x === 'في') && /^(?:لون|اللون)$/.test(w[i + 1] || '')) from = i + 2;
    else if (/^ب/.test(x) && one(x.slice(1))) { from = i; first = x.slice(1); } else if (/^بالقلم$/.test(x)) from = i + 1;
    else if (/^بقلم$/.test(x)) from = i + 1;
    if (from < 0 || from >= w.length) continue;
    const words = first ? [first, ...w.slice(i + 1)] : w.slice(from);
    if (/^(?:باللون|بلون)$/.test(x) && (THING.has(words[0]) || THING.has(`ال${words[0]}`)) && !one(words[0])) words.unshift('لون');
    const r = readColour(words);
    if (r) return { hex: r.hex, from: i, to: from + r.used - (words[0] === 'لون' && w[from] !== 'لون' ? 1 : 0) };
    const code = words[0] && CODE.exec(words[0]);
    if (code && /\d/.test(words[0])) return { hex: hexOf(`#${code[1]}`), from: i, to: from + 1 };
  }
  return null;
}

/** «أغمق», «أفتح شوي»: another shade of the colour that is there; null when it is not that. */
export function shadeAsked(w) {
  const x = al(w[0] || ''); const way = /^(?:اغمق|ادكن|اغمج|غمقه|غمقها|غمق)$/.test(x) ? 'dark' : /^(?:افتح|فتحه|فتحها|فتح|اخف)$/.test(x) ? 'light' : /^(?:اقوي|اوضح)$/.test(x) ? 'vivid' : null;
  if (!way || w.slice(1).some((y) => !VERY.has(y) && !BIT.has(y) && !/^(?:من|كذا|كذي|اللون|بعد)$/.test(y))) return null;
  return { way, much: w.some((y) => VERY.has(y)) ? 1 : w.some((y) => BIT.has(y)) ? 0.4 : 0.65 };
}
export const shadeOf = (hex, { way, much }) => `#${shade(String(hex).replace('#', '').toUpperCase(), way, much)}`;
