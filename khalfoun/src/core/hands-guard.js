// Khalfoun 4.7 «يتحكم بالجهاز بصوتك، وأنت الأقوى»: ideas from open-source voice agents that drive
// a computer (Freefall, MIT): the teacher always wins over Khalfoun's hands.
//  • He takes the mouse: if the pointer is somewhere Khalfoun did not put it (more than 30 px away)
//    while Khalfoun is working with the mouse, the next hand action is not done. Khalfoun stops and
//    says so, until the teacher asks him again.
//  • Going round in circles: the same action on the same spot three times in a minute is stopped,
//    so Claude looks again or asks instead of clicking forever.
//  • The cursor shows what it is about to do («أضغط هني»), so the class sees it before it happens.
// Pure: main feeds it the real pointer.

/** Hand actions: the ones that move the mouse or type. Reading the screen is never stopped. */
export const HAND_TYPES = new Set(['mouse_click', 'mouse_move', 'mouse_drag', 'mouse_scroll', 'type_text', 'key_combo', 'ui_do']);
const MOUSE_TYPES = new Set(['mouse_click', 'mouse_move', 'mouse_drag', 'mouse_scroll']);

export const TAKEOVER_PX = 30;
/** A hand session: the teacher's own mouse only counts while Khalfoun has been using it lately. */
export const SESSION_MS = 20000;
export const LOOP_MS = 60000;
export const LOOP_TIMES = 3;

/** Where a mouse action leaves the pointer, or null. */
export function endPoint(action) {
  const p = action?.params || {};
  if (action?.type === 'mouse_drag') return Number.isFinite(p.x2) && Number.isFinite(p.y2) ? { x: p.x2, y: p.y2 } : null;
  if (MOUSE_TYPES.has(action?.type)) return Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
  return null;
}

/** One action, as a key for spotting circles (points rounded to 20 px, text cut). */
export function actionKey(action) {
  const p = action?.params || {};
  const r = (v) => (Number.isFinite(v) ? Math.round(v / 20) : '');
  return [action?.type, r(p.x ?? p.x1), r(p.y ?? p.y1), r(p.x2), r(p.y2), String(p.keys || p.text || p.op || '').slice(0, 40), p.index ?? ''].join('|');
}

/** What the cursor label says before the action. */
export function cursorLabel(action) {
  switch (action?.type) {
    case 'mouse_click': return action.params?.clicks === 2 ? 'أضغط ضغطتين' : 'أضغط هني';
    case 'mouse_drag': return 'أسحب من هني';
    case 'mouse_scroll': return action.params?.direction === 'up' ? 'أطلع فوق' : 'أنزل تحت';
    case 'mouse_move': return 'هني';
    case 'ui_do': return 'أضغط الزر';
    default: return '';
  }
}

export class HandsGuard {
  constructor({ takeoverPx = TAKEOVER_PX, sessionMs = SESSION_MS } = {}) {
    this.takeoverPx = takeoverPx;
    this.sessionMs = sessionMs;
    this.last = null; // { x, y, at }: where Khalfoun left the pointer
    this.recent = []; // [{ key, at }]
    this.stoppedAt = 0;
  }

  /**
   * Before a hand action.
   * @param {{type: string, params?: object}} action
   * @param {{x: number, y: number}|null} pointer where the pointer is now (screen pixels)
   * @returns {{ok: true} | {ok: false, error: 'teacher_mouse'|'loop'}}
   */
  check(action, pointer, now = Date.now()) {
    if (!HAND_TYPES.has(action?.type)) return { ok: true };
    if (this.stoppedAt) return { ok: false, error: 'teacher_mouse' };
    if (this.last && pointer && now - this.last.at < this.sessionMs) {
      const moved = Math.hypot(pointer.x - this.last.x, pointer.y - this.last.y);
      if (moved > this.takeoverPx) { this.stoppedAt = now; this.last = null; return { ok: false, error: 'teacher_mouse' }; }
    }
    const key = actionKey(action);
    this.recent = this.recent.filter((r) => now - r.at < LOOP_MS);
    if (this.recent.filter((r) => r.key === key).length >= LOOP_TIMES - 1) { this.recent = []; return { ok: false, error: 'loop' }; }
    return { ok: true };
  }

  /** After a hand action was done. */
  done(action, res = null, now = Date.now()) {
    if (!HAND_TYPES.has(action?.type)) return;
    this.recent.push({ key: actionKey(action), at: now });
    const c = res?.data?.clicked;
    const end = endPoint(action) || (c && Number.isFinite(c.x) && Number.isFinite(c.y) ? { x: c.x, y: c.y } : null);
    if (end) this.last = { ...end, at: now };
  }

  /** A new request from the teacher: his hands are free again. */
  reset() { this.stoppedAt = 0; this.last = null; this.recent = []; }
}

const STEP_WORDS = {
  open_app: (a) => `أفتح ${a.name || a.app || 'البرنامج'}`,
  open_file: (a) => `أفتح ${String(a.name || a.query || 'الملف').slice(0, 30)}`,
  open_website: () => 'أفتح الموقع',
  type_text: (a) => `أكتب «${String(a.text || '').slice(0, 24)}${String(a.text || '').length > 24 ? '…' : ''}»`,
  press_keys: (a) => `أضغط ${String(a.keys || '').slice(0, 20)}`,
  click: () => 'أضغط على الشاشة',
  ui_press: () => 'أضغط الزر',
  ui_fill: () => 'أعبي الخانة',
  press_named: (a) => `أضغط «${String(a.target || 'الزر').slice(0, 24)}»`,
  drag: () => 'أسحب',
  scroll: (a) => (a.direction === 'up' ? 'أطلع فوق' : 'أنزل تحت'),
  wait: () => 'أستنى شوي',
  look_screen: () => 'أشوف الشاشة',
  find_text: (a) => `أدور «${String(a.text || '').slice(0, 20)}»`,
  windows: () => 'أرتب النوافذ',
};

/** A step of do_steps in a few Arabic words, for the checklist the class sees. */
export function stepLabel(tool, args = {}) {
  const f = STEP_WORDS[tool];
  return f ? f(args || {}) : String(tool || '؟');
}
