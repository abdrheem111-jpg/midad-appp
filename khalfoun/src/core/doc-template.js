// 3.40 «قالب مدرستك»: the school's own Word form, filled in. Fields are found in two ways:
//   {{اسم الحقل}}                         — a field the teacher marked once in his template
//   «الصف: ........» / «المادة: ______»   — a label followed by a dotted or underlined blank
// Word splits text into runs at random places, so a paragraph is read as the join of its <w:t>
// pieces and, when one of its fields is filled, its whole text goes into the first piece (keeping
// that run's font) and the other pieces are emptied. Paragraphs with no field are left byte for byte.

const PARA = /<w:p[ >][\s\S]*?<\/w:p>/g;
const TEXT = /(<w:t(?:\s[^>]*)?>)([\s\S]*?)(<\/w:t>)/g;
const BRACE = /\{\{\s*([^{}]{1,60}?)\s*\}\}/g;
// a label (Arabic or Latin words, up to 40 letters) then «:» then a blank of 4+ dots, ـ or _
const DOTS = /([\p{L}\p{N}][\p{L}\p{N} ()/]{0,39}?)\s*[:：]\s*([.…_ـ]{2,}(?:\s*\/\s*[.…_ـ]{2,})+|[.…_ـ]{4,}|(?:…\s*){2,})/gu;

export const unxml = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
export const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The paragraphs of a Word XML part: [{text, start, end}] (start/end: the paragraph in the XML). */
export function paragraphs(docXml) {
  const out = [];
  for (const m of String(docXml).matchAll(PARA)) {
    let text = '';
    for (const t of m[0].matchAll(TEXT)) text += unxml(t[2]);
    out.push({ text, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

const keyOf = (s) => String(s).replace(/\s+/g, ' ').trim();

/** The fields in some paragraph texts: [{key, kind: 'brace'|'blank'}], each key once, in order. */
export function findFields(texts) {
  const seen = new Set();
  const out = [];
  for (const t of texts) {
    for (const m of String(t).matchAll(BRACE)) { const key = keyOf(m[1]); if (!seen.has(key)) { seen.add(key); out.push({ key, kind: 'brace' }); } }
    for (const m of String(t).replace(BRACE, ' ').matchAll(DOTS)) { const key = keyOf(m[1]); if (key && !seen.has(key)) { seen.add(key); out.push({ key, kind: 'blank' }); } }
  }
  return out;
}

/** One paragraph's text with the values put in (fields with no value stay as they were). */
export function fillText(text, values) {
  const v = (k) => { const x = values[keyOf(k)]; return x === undefined || x === null || x === '' ? null : String(x); };
  let out = String(text).replace(BRACE, (all, k) => v(k) ?? all);
  out = out.replace(DOTS, (all, label, blank) => { const x = v(label); return x === null ? all : all.slice(0, all.length - blank.length) + x; });
  return out;
}

/**
 * A Word XML part with the values filled in. values: {key: text}.
 * @returns {{xml: string, filled: string[]}}
 */
export function fillXml(docXml, values = {}) {
  const src = String(docXml);
  const filled = new Set();
  let out = '';
  let at = 0;
  for (const p of paragraphs(src)) {
    const next = fillText(p.text, values);
    if (next === p.text) continue;
    for (const f of findFields([p.text])) if (values[f.key] !== undefined && values[f.key] !== '') filled.add(f.key);
    let first = true;
    const body = src.slice(p.start, p.end).replace(TEXT, (all, open, _t, close) => {
      if (!first) return `${open}${close}`;
      first = false;
      const o = /xml:space=/.test(open) ? open : open.replace('<w:t', '<w:t xml:space="preserve"');
      return `${o}${xml(next)}${close}`;
    });
    out += src.slice(at, p.start) + body;
    at = p.end;
  }
  return { xml: out + src.slice(at), filled: [...filled] };
}
