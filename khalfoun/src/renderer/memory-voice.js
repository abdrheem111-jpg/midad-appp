// 3.14: the long memory by voice, in the page. «تذكر إن …» / «احفظ عندك …» and «انسَ إن …»
// are done at once (with any brain). «وش قلت لك عن الصف العاشر الأسبوع الماضي؟» is answered
// from the memory by the classic brain; with the Claude mind on, Claude answers it (recall tool).

import { parseRecall, parseRememberCmd, recallAnswer } from '../core/recall.js';

/**
 * @param {string} text what the teacher said
 * @param {{memory?: object, claudeOn: () => boolean, show: (text: string, mood: string) => void,
 *   speak?: (text: string) => void, now?: () => number}} d
 * @returns {boolean} true when the sentence was the memory's (the work goes on in the background)
 */
export function memoryVoice(text, d) {
  const mem = d.memory;
  if (!mem?.remember) return false;
  const now = d.now ? d.now() : Date.now();
  const cmd = parseRememberCmd(text);
  if (cmd?.op === 'remember') {
    mem.remember(cmd.text).then((r) => {
      if (!r) { d.show('ما قدرت أحفظها.', 'sorry'); return; }
      const say = r.op === 'update' ? `حدّثتها 👍 (كانت: ${r.closed?.text || ''})` : r.op === 'noop' ? 'حافظها من قبل 👍' : 'حفظتها في ذاكرتي 👍';
      d.show(say, 'happy'); d.speak?.(r.op === 'update' ? 'حدّثتها' : r.op === 'noop' ? 'حافظها من قبل' : 'حفظتها');
    }).catch(() => d.show('ما قدرت أحفظها.', 'sorry'));
    return true;
  }
  if (cmd?.op === 'forget') {
    mem.forget(cmd.text).then((n) => d.show(n ? `نسيتها ومسحتها من ذاكرتي (${n.toLocaleString('ar-EG')}).` : 'ما لقيت شي بهالكلام في ذاكرتي.', 'calm')).catch(() => {});
    return true;
  }
  const q = parseRecall(text, now);
  if (!q || d.claudeOn()) return false;
  // «وش تعرف عني؟»: no words and no time → what he knows now
  const find = !q.query && q.from == null
    ? mem.list().then((l) => (l?.facts || []).filter((f) => f.to === null || f.to === undefined).slice(0, 4).map((item) => ({ type: 'fact', item })))
    : mem.search({ query: q.query, from: q.from, to: q.to, limit: 4, history: true });
  find.then((hits) => {
    const say = recallAnswer(hits || [], { now, label: q.label, query: q.query });
    d.show(say, hits?.length ? 'calm' : 'sorry');
    d.speak?.(say);
  }).catch(() => d.show('ما قدرت أفتح ذاكرتي الحين.', 'sorry'));
  return true;
}
