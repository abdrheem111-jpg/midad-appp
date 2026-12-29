// What the page may tell the mind with a sentence, checked field by field (main's «mind:ask»). Every field that
// renderer/mind-ui.js sends must come out here: «إخفاء أسماء الطلاب» was dropped on the way, so it did nothing
// (tests/review-mind.test.js holds the two together). Pure.

const text = (v, max) => String(v || '').slice(0, max);

/**
 * @param {object} c the page's context
 * @param {{ok: boolean, data?: {title?: string, process?: string}}|null} [front] the window in front
 */
export function mindContext(c = {}, front = null) {
  return {
    name: text(c.name, 60), via: c.via === 'typed' ? 'typed' : 'voice', session: c.session === true, voice: c.voice === true,
    // the whole list (a name past the 40th must be known to be hidden; core/claude-persona.js shows 40 at most)
    students: Array.isArray(c.students) ? c.students.map((x) => String(x).slice(0, 40)).slice(0, 300) : [],
    hideNames: c.hideNames === true, // the names go to no mind: «طالب 1»…
    notes: Array.isArray(c.notes) ? c.notes.map((x) => String(x).slice(0, 200)).slice(-12) : [],
    lesson: text(c.lesson, 600),
    period: text(c.period, 80),
    deixis: String(c.deixis || '').replace(/[<>]/g, ' ').slice(0, 400), // 3.20 what «هذا» was resolved to on the PC
    book: String(c.book || '').replace(/[<>[\]\n\r]/g, ' ').slice(0, 520), // 5.13 the idea of the book lesson his question belongs to (core/om-idea.js)
    humor: [0, 1, 2].includes(c.humor) ? c.humor : 1, // 3.24 the teacher's humour setting (the joke budget)
    ...(c.serious === true ? { serious: true } : {}), // 5.13: a quiz, a religion lesson, «وضع جاد»: no playful line of his own
    window: front?.ok ? front.data.title : '', app: front?.ok ? front.data.process : '',
    ...(Number.isInteger(c.turn) && c.turn > 0 ? { turn: c.turn } : {}), // 5.3: the page's turn id (its events carry it back)
  };
}
