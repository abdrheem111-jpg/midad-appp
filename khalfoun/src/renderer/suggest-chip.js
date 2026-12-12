// 3.20 The suggestion chip: when a new exercise or slide appears and the teacher is quiet,
// a small, silent bubble beside Khalfoun with up to three choices («أشرح السؤال ٣؟ / أحلّه خطوة
// خطوة؟ / أسوي سؤال شبيه؟»). It never blocks anything: it fades by itself (that counts as
// «ignored»), a mouse over it holds it, and the teacher answers with a click or a word.

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export class SuggestChip {
  /**
   * @param {{parent?: HTMLElement, anchor?: () => DOMRect|null, onPick: (id: string, offer: object) => void,
   *   onIgnore?: (offer: object) => void, ttlMs?: number}} d
   */
  constructor(d) {
    this.d = d;
    this.parent = d.parent || document.body;
    this.root = null;
    this.offer = null;
    this.timer = null;
  }

  get open() { return Boolean(this.root); }
  get optionIds() { return this.offer ? this.offer.options.map((o) => o.id) : []; }

  /** @param {{target: object, options: Array<{id: string, label: string}>, title?: string}} offer */
  show(offer) {
    this.close();
    this.offer = offer;
    const root = el('div', 'suggest-chip fx-ui');
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', 'اقتراح من خلفون');
    const head = el('div', 'sc-head');
    head.append(el('span', 'sc-bulb', '💡'), el('span', 'sc-title', offer.title || 'شي جديد على الشاشة'));
    const x = el('button', 'sc-x', '✕');
    x.type = 'button'; x.title = 'لا شكراً';
    x.addEventListener('click', (e) => { e.stopPropagation(); this.dismiss(); });
    head.append(x);
    const row = el('div', 'sc-row');
    offer.options.slice(0, 3).forEach((o, i) => {
      const b = el('button', `sc-opt${i === 0 ? ' main' : ''}`, o.label);
      b.type = 'button';
      b.dataset.id = o.id;
      b.addEventListener('click', (e) => { e.stopPropagation(); this.pick(o.id); });
      row.append(b);
    });
    root.append(head, row);
    root.addEventListener('mouseenter', () => clearTimeout(this.timer));
    root.addEventListener('mouseleave', () => this.arm());
    this.parent.append(root);
    this.root = root;
    this.place();
    this.arm();
    return true;
  }

  /** Beside Khalfoun, above his head, inside the screen. */
  place() {
    if (!this.root) return;
    const a = this.d.anchor?.();
    const w = this.root.offsetWidth || 360; const h = this.root.offsetHeight || 96;
    const vw = window.innerWidth; const vh = window.innerHeight;
    const fit = (c) => ({ x: Math.max(10, Math.min(vw - w - 10, c.x)), y: Math.max(10, Math.min(vh - h - 10, c.y)) });
    // above his head, else beside him: the place that covers least of the page and of his bubble
    const cands = a ? [{ x: a.left + a.width / 2 - w / 2, y: a.top - h - 10 }, { x: a.right + 8, y: a.top + 10 }, { x: a.left - w - 8, y: a.top + 10 }, { x: a.left + a.width / 2 - w / 2, y: a.top - h - 140 }].map(fit) : [fit({ x: vw - w - 24, y: vh - h - 120 })];
    const avoid = (this.d.avoid?.() || []).filter(Boolean);
    if (a) for (let k = 0; k < 3; k += 1) avoid.push({ x: a.left, y: a.top, w: a.width, h: a.height }); // never over Khalfoun himself
    const cover = (c) => avoid.reduce((sum, r) => {
      const ix = Math.max(0, Math.min(c.x + w, r.x + r.w) - Math.max(c.x, r.x)); const iy = Math.max(0, Math.min(c.y + h, r.y + r.h) - Math.max(c.y, r.y));
      return sum + ix * iy;
    }, 0);
    const best = cands.reduce((b, c) => (cover(c) < cover(b) - 1 ? c : b), cands[0]);
    Object.assign(this.root.style, { left: `${Math.round(best.x)}px`, top: `${Math.round(best.y)}px` });
  }

  arm() { clearTimeout(this.timer); this.timer = setTimeout(() => this.ignore(), this.d.ttlMs ?? 14000); }

  pick(id) {
    const o = this.offer;
    this.close();
    if (o) this.d.onPick(id, o);
  }

  /** Closed by the teacher («لا» / ✕): counted like ignored, it was not wanted now. */
  dismiss() { this.ignore(); }

  ignore() {
    const o = this.offer;
    if (!o) return;
    this.root?.classList.add('sc-out');
    const r = this.root;
    setTimeout(() => r?.remove(), 300);
    this.root = null; this.offer = null; clearTimeout(this.timer);
    this.d.onIgnore?.(o);
  }

  close() {
    clearTimeout(this.timer);
    this.root?.remove();
    this.root = null;
    this.offer = null;
  }
}
