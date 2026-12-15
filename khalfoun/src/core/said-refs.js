// Khalfoun 3.33: «اللي قلته قبل شوي»، «اللي شرحته»، «الثاني اللي ذكرته»: the teacher points at
// something in what Khalfoun himself said. The screen items Khalfoun named in his replies are kept
// (newest last), and such a sentence resolves to them.

import { normalize } from './arabic.js';

const SAID = /(?:^| )(?:اللي|الي)\s+(?:قلته|قلتها|قلت|ذكرته|ذكرتها|ذكرت|شرحته|شرحتها|شرحت|حليته|حليتها|حليت|رسمته|رسمتها|رسمت)(?:\s+(?:قبل شوي|قبل|الحين|اول|اخير))?/;

/** True when the sentence points at something Khalfoun said. */
export function pointsAtSaid(text) { return SAID.test(normalize(String(text || ''))); }

export class SaidRefs {
  constructor({ keep = 12, keepMs = 10 * 60000 } = {}) { this.keep = keep; this.keepMs = keepMs; this.list = []; this.lastReply = null; }

  /**
   * Khalfoun said `text`: the screen items whose label or number he named are remembered.
   * @param {string} text
   * @param {Array<{id: string, kind: string, n?: number, label?: string, text?: string}>} items the screen's items
   */
  heard(text, items = [], t = Date.now()) {
    const said = normalize(String(text || ''));
    if (!said) return [];
    const found = [];
    for (const i of items) {
      const lab = normalize(i.label || '');
      const num = i.n != null ? String(i.n) : null;
      const kindWord = { exercise: '(?:سوال|تمرين|مساله)', equation: 'معادله', figure: '(?:شكل|رسمه|جدول)' }[i.kind];
      const byNumber = num && kindWord && new RegExp(`(?:^| )(?:و|ف)?(?:بال|لل|ال)?${kindWord}\\s+(?:رقم\\s+)?${num}(?: |$)`).test(said);
      const byLabel = lab.length >= 4 && said.includes(lab);
      const byText = i.text && normalize(i.text).length >= 6 && said.includes(normalize(i.text).slice(0, 24));
      if (byNumber || byLabel || byText) found.push(i);
    }
    if (found.length) this.lastReply = { items: found, at: t };
    for (const i of found) { this.list = this.list.filter((x) => x.item.id !== i.id); this.list.push({ item: i, at: t }); }
    while (this.list.length > this.keep) this.list.shift();
    return found;
  }

  /**
   * The item the sentence means: the newest one Khalfoun named, or by order («الثاني اللي ذكرته»).
   * @returns {object|null}
   */
  resolve(text, t = Date.now()) {
    if (!pointsAtSaid(text)) return null;
    const live = this.list.filter((x) => t - x.at <= this.keepMs);
    if (!live.length) return null;
    const w = normalize(String(text || ''));
    const P = '(?:^| )(?:و|ف)?(?:بال|لل|ال)?';
    const ord = new RegExp(`${P}اول(?: |$)`).test(w) ? 1 : new RegExp(`${P}ثاني(?: |$)`).test(w) ? 2 : new RegExp(`${P}ثالث(?: |$)`).test(w) ? 3 : null;
    // «الثاني اللي ذكرته»: the second of the ones named in his last reply (in the screen's order)
    const lr = this.lastReply && t - this.lastReply.at <= this.keepMs ? this.lastReply.items : [];
    if (ord && lr[ord - 1]) return lr[ord - 1];
    return live[live.length - 1].item;
  }
}
