// «Fix how you say this word»: right-click a word in Khalfoun's bubble, hear how he says it,
// write it the way it should sound (with the vowels that matter), try it, and keep it.

import { wordAround, wordKey, applyLexicon } from '../core/pronounce.js';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** The word under the pointer inside an element (null if none). */
export function wordAtPoint(x, y) {
  const r = document.caretRangeFromPoint?.(x, y);
  if (!r || r.startContainer.nodeType !== Node.TEXT_NODE) return null;
  return wordAround(r.startContainer.textContent, r.startOffset);
}

export class PronFix {
  /** @param {{mine: () => Record<string,string>, save: (key: string, say: string|null) => void, speak: (t: string) => boolean, onOpen?: Function, onClose?: Function}} d */
  constructor(parent, d) { this.parent = parent; this.d = d; this.root = null; }

  get open() { return Boolean(this.root); }

  show(word, x, y) {
    clearTimeout(this.doneTimer); // a «saved» message of an earlier box must not close this one
    this.close();
    if (!word) return;
    const key = wordKey(word);
    const now = applyLexicon(word, this.d.mine()); // how he says it now
    const box = el('section', 'pron-pop fx-ui');
    box.setAttribute('role', 'dialog');
    box.append(el('h4', '', `كيف أنطق «${word}»؟`));
    const input = el('input');
    input.value = now; input.dir = 'rtl'; input.setAttribute('aria-label', 'النطق');
    const hint = el('p', 'pron-hint', 'اكتبها مثل ما تنقال، وحط الحركات المهمة (مثال: الحِصَّة).');
    const row = el('div', 'pron-row');
    const b = (label, fn, cls = '') => { const x = el('button', cls, label); x.type = 'button'; x.addEventListener('click', fn); row.append(x); return x; };
    b('🔊 جرّب', () => { if (!this.d.speak(input.value.trim() || word)) hint.textContent = 'شغّل صوتي أول من الإعدادات.'; });
    b('💾 احفظ', () => { const v = input.value.trim(); if (v) { this.d.save(key, v); this.done(`تمام، من الحين أقول «${word}» كذا 👍`); } }, 'go');
    if (this.d.mine()?.[key]) b('↩ رجّع', () => { this.d.save(key, null); this.done('رجعت أنطقها مثل قبل.'); });
    b('✕', () => this.close());
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') row.querySelector('.go').click(); if (e.key === 'Escape') this.close(); e.stopPropagation(); });
    box.append(input, hint, row);
    this.parent.append(box);
    const w = 320;
    Object.assign(box.style, { left: `${Math.max(8, Math.min(innerWidth - w - 8, x - w / 2))}px`, top: `${Math.max(8, Math.min(innerHeight - 190, y + 14))}px`, width: `${w}px` });
    this.root = box; this.hint = hint;
    this.d.onOpen?.();
    setTimeout(() => { input.focus(); input.select(); }, 0);
  }

  done(msg) {
    if (this.hint) this.hint.textContent = msg;
    const box = this.root;
    clearTimeout(this.doneTimer);
    this.doneTimer = setTimeout(() => { if (this.root === box) this.close(); }, 1300);
  }

  close() { if (!this.root) return; this.root.remove(); this.root = null; this.d.onClose?.(); }
}
