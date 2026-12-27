// The pupils' names as people say and write them: «عبد الله» and «أبو بكر» are one name, «وليد» begins with
// و, «أحمد» and «محمد» are two boys although one letter apart. Used by the class list, the stars and the
// attendance. Pure.

import { normalize } from './arabic.js';

const HEAD = new Set(['عبد', 'ابو', 'ابا', 'ابي', 'ام', 'ابن', 'بن', 'بنت', 'ال', 'امه', 'ذو']); // joined to the word after them
const TAIL = new Set(['الله', 'الرحمن', 'الدين', 'الاسلام', 'الزهراء', 'الحق', 'المصطفي']); // joined to the word before them («سيف الدين»)
const WITH_W = new Set(('وليد ولد وفاء وفا وسام وسيم وسيمه وسيله وسن ورد ورده ورود وريد وضحي وضحاء وضحه وضاح وعد وعود ولاء ولا وجدان وجد وجود وجيه وجيهه وداد ودود وديع وديعه وديان وايل وايله وحيد وحيده وصال وصايف وصفي وصل'
  + ' وهيب وهيبه وهب وهبه وهبي وهج واصل واثق واثقه وافي وافيه وفي وفيه وفيق وفيقه ويام وئام وقار ونس وجنات واحه وسمي وسميه وزنه').split(' ').map(normalize));

const tidy = (w) => String(w).replace(/[.!؟?«»"()]/g, '').trim();
const bare = (w) => normalize(w);
/** «ومريم» → «مريم», «وليد» → «وليد». */
export const withoutAnd = (w) => (/^و\S{2,}/u.test(w) && !WITH_W.has(bare(w)) ? w.replace(/^و/u, '') : w);

/** The words of a name, a compound («عبد الله», «سيف الدين») as one. */
export function nameParts(text) {
  const out = [];
  let join = false;
  for (const w of String(text || '').split(/\s+/).map(tidy).filter(Boolean)) {
    if (out.length && (join || TAIL.has(bare(w)))) out[out.length - 1] += ` ${w}`; else out.push(w);
    join = HEAD.has(bare(withoutAnd(w)));
  }
  return out;
}

/** A name part so that spellings of one name are equal: «عبدالله», «أحمد»/«احمد», «رنا»/«رنى», «ظافر»/«ضافر». */
const partKey = (p) => bare(p).replace(/\s+/g, '').replace(/^(?:ابا|ابي)(?=\S{2,})/, 'ابو').replace(/^ال(?=\S{2,})/, '').replace(/ظ/g, 'ض').replace(/(.)\1+/g, '$1').replace(/(?<=\S{2})[يه]$/, 'ا');
const keysOf = (name) => nameParts(name).map(partKey).filter((k) => k !== 'بن' && k !== 'ابن' && k !== 'بنت' && k !== '')
  .map((k) => k.replace(/^(?:ابن|بن)(?=\S{3,})/, ''));

/**
 * Who a said name means: the pupil written so, else the only one who has all its parts, the first name
 * first («أحمد الهنائي» = «أحمد سالم الهنائي»). Never a pupil whose name is only alike.
 * @param {string[]} students @param {string} said
 * @returns {{name: string|null, many: string[], whole: boolean}} many: two pupils or more fit («أحمد»); whole: his name as written
 */
export function whichPupil(students, said) {
  const want = keysOf(said);
  if (!want.length) return { name: null, many: [], whole: false };
  const all = students.map((s) => ({ s, k: keysOf(s) }));
  const whole = all.filter(({ k }) => k.join(' ') === want.join(' '));
  if (whole.length) return { name: whole[0].s, many: [], whole: true };
  const fits = all.filter(({ k }) => { if (k[0] !== want[0]) return false; let i = 0; for (const x of k) if (x === want[i]) i += 1; return i === want.length; }).map((x) => x.s);
  return fits.length === 1 ? { name: fits[0], many: [], whole: false } : { name: null, many: fits, whole: false };
}

/** «أحمد، سعيد و مريم - عبد الله» → ['أحمد', 'سعيد', 'مريم', 'عبد الله'] (max 60). Without commas each word is a name, unless family names are said («أحمد الشكيلي وسالم البلوشي»). */
export function parseNames(raw) {
  const text = String(raw || '').replace(/[:：]/g, ' ');
  const written = /[،,;؛\n]|\s[-–]\s/u.test(text.trim());
  const out = [];
  for (const piece of text.split(/[،,;؛\n]+|\s+[-–]\s*|\s+و\s+/u)) {
    // «سعيد ومريم»: the «و» starts another name
    const runs = [[]];
    for (const p of nameParts(piece)) { const w = withoutAnd(p); if (w !== p && runs.at(-1).length) runs.push([]); runs.at(-1).push(w); }
    for (const run of runs) {
      if (written || run.slice(1).some((p) => /^(?:ال\S+(?:ي|يه)|ال \S+)$/.test(bare(p)))) out.push(run.join(' ')); else out.push(...run);
    }
  }
  return out.map((n) => n.trim()).filter((n) => n && n.length <= 40).filter((n, i, all) => all.findIndex((x) => normalize(x) === normalize(n)) === i).slice(0, 60);
}
