// 5.18 «شغل أول واحد», «افتح أول نتيجة»: which link of a page of results is the first one. The page is read as
// a screen reader reads it (core/ui-resolve.js's list, in the order of the page), so what tells a result from
// the rest of the page is its name: on YouTube a video says how long it is, on Google a result carries its
// address. Paid ones are passed over where the page says so. Pure.

import { normalize } from './arabic.js';

const LONG = /(?:\d|[٠-٩]|واحد|دقيقت|ثانيت)\s*(?:hours?|minutes?|seconds?|ساع|دقيق|دقائق|ثاني|ثوان)|(?:ساعة|دقيقة|ثانية|دقيقتان|دقيقتين) ?(?:واحدة|و)/i;
const ADDRESS = /https?:\/\/|\bwww\.|\S+\.(?:com|net|org|edu|gov|om|sa|ae|qa|kw|io|co|info|tv|me)\b|›/i;
const PAID = /^(?:إعلان|اعلان|ممول|ممولة|sponsored|ad\b|ads\b)|(?:إعلان ممول|sponsored)/i;
const SHORT_WORDS = 3;

/**
 * @param {Array<{id: number, type: string, name: string, flags?: string}>} els in the page's order
 * @param {{engine?: string, query?: string}} [o]
 * @returns {object|null}
 */
export function firstResult(els, o = {}) {
  const links = (els || []).filter((e) => ['Hyperlink', 'ListItem', 'DataItem'].includes(e.type) && String(e.name || '').trim().length > 8 && !PAID.test(e.name.trim()) && !/(^|\s)d(\s|$)/.test(e.flags || ''));
  const words = normalize(o.query || '').split(' ').filter((x) => x.length >= SHORT_WORDS);
  const near = (e) => { const n = normalize(e.name); return words.length ? words.filter((x) => n.includes(x.replace(/^ال/, ''))).length / words.length : 0; };
  const kinds = o.engine === 'youtube' ? [LONG] : o.engine === 'google' ? [ADDRESS] : [LONG, ADDRESS];
  for (const r of kinds) {
    const some = links.filter((e) => r.test(e.name));
    if (o.n > 1) { if (some.length) return some.filter((e, i) => some.findIndex((x) => normalize(x.name) === normalize(e.name)) === i)[o.n - 1] || null; continue; }
    if (some.length) return some.slice(0, 3).find((e) => near(e) >= 0.34) || some[0]; // an unrelated first one is usually an ad
  }
  if (o.n > 1) return null; // (which one is the third is not guessed)
  // the page says neither: the first link that has his words, but not the search written again
  return links.find((e) => near(e) >= 0.5 && normalize(e.name) !== normalize(o.query || '')) || null;
}
