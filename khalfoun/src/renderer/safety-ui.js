// What the teacher sees of Khalfoun's safety rules:
//   • the yellow countdown — «بسكّر وورد… ٣» with a cancel button, before an action that can annoy;
//   • 4.7: the checklist of a hand task with a stop button (5.18: no ring and no arrow before a press);
//   • the emergency banner — everything stopped until Ctrl+Alt+End (or the phone) lets go.

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const ar = (n) => Number(n).toLocaleString('ar-EG');

export class SafetyUi {
  /** @param {{answer: (id: string, ok: boolean) => void, onInteractive?: (on: boolean) => void, note?: Function}} d */
  constructor(parent, d) {
    this.parent = parent;
    this.d = d;
    this.pending = null; // { id, chip, timer }
    this.banner = null;
  }

  get counting() { return Boolean(this.pending); }

  /** The yellow countdown. Goes ahead by itself after `seconds` unless cancelled. */
  soft({ id, text, seconds = 3 }) {
    this.finish(true); // a newer one replaces an older one (which goes ahead)
    const chip = el('div', 'soft-chip fx-ui');
    const label = el('span', 'soft-text', text);
    const count = el('b', 'soft-count', ar(seconds));
    const cancel = el('button', 'soft-cancel', '✕ إلغاء');
    cancel.type = 'button';
    cancel.addEventListener('click', () => this.cancel());
    chip.append(label, count, cancel);
    this.parent.append(chip);
    this.d.onInteractive?.(true);
    let left = seconds;
    const timer = setInterval(() => {
      left -= 1;
      if (left > 0) count.textContent = ar(left);
      else this.finish(true);
    }, 1000);
    this.pending = { id, chip, timer };
  }

  /** «لا / الغ / وقف» or the button. */
  cancel() { return this.finish(false); }

  finish(ok) {
    const p = this.pending;
    if (!p) return false;
    this.pending = null;
    clearInterval(p.timer);
    p.chip.classList.add(ok ? 'went' : 'cancelled');
    setTimeout(() => p.chip.remove(), ok ? 150 : 900);
    if (!ok) p.chip.querySelector('.soft-text').textContent = 'انلغى ✋';
    this.d.answer(p.id, ok);
    this.d.note?.(`yellow ${p.id} → ${ok ? 'ahead' : 'cancelled'}`);
    this.d.onInteractive?.(false);
    return true;
  }

  /** The checklist never sits where Khalfoun is about to press (screen coordinates of the overlay). */
  clearOf(x, y) {
    if (!this.stepsBox) return;
    const r = this.stepsBox.getBoundingClientRect();
    if (x >= r.left - 20 && x <= r.right + 20 && y >= r.top - 20 && y <= r.bottom + 20) this.stepsBox.classList.toggle('other-side');
  }

  /** 4.7: the steps of a hand task as a checklist, with a stop button. null hides it. */
  steps(p) {
    if (!p || !Array.isArray(p.items) || !p.items.length) {
      if (this.stepsBox) { this.stepsBox.remove(); this.stepsBox = null; }
      return;
    }
    if (!this.stepsBox) {
      this.stepsBox = el('div', 'hands-steps fx-ui');
      const stop = el('button', 'hands-stop', '✋ وقف');
      stop.type = 'button';
      stop.addEventListener('click', () => { this.d.onStop?.(); this.steps(null); });
      this.stepsBox.append(el('b', 'hands-title', 'خلفون يشتغل'), el('ol', 'hands-list'), stop);
      // only clickable under the mouse (like the bubble): Khalfoun's own clicks pass through the overlay
      this.parent.append(this.stepsBox);
    }
    const list = this.stepsBox.querySelector('.hands-list');
    list.textContent = '';
    p.items.forEach((t, i) => {
      const done = i < p.at || (i === p.at && p.state === 'done');
      const mark = i === p.at && p.state === 'failed' ? '✗' : done ? '✓' : i === p.at ? '●' : '○';
      const li = el('li', done ? 'done' : i === p.at ? `now ${p.state}` : '', `${mark} ${t}`);
      list.append(li);
    });
    clearTimeout(this.stepsTimer);
    const last = p.at >= p.items.length - 1 && p.state === 'done';
    if (last || p.state === 'failed') this.stepsTimer = setTimeout(() => this.steps(null), last ? 2500 : 6000);
  }

  /** The emergency stop. */
  halt(on) {
    if (on && !this.banner) {
      this.banner = el('div', 'halt-banner fx-ui');
      this.banner.append(el('b', '', '⛔ خلفون موقوف'), el('span', '', ' لا يسمع ولا يلمس شي. للرجوع: Ctrl+Alt+End أو زر الطوارئ في الجوال.'));
      this.parent.append(this.banner);
    } else if (!on && this.banner) {
      this.banner.remove();
      this.banner = null;
    }
  }
}
