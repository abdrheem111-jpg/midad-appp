// Khalfoun 5.13 «خلفون حي»: the library of movements. Each file holds the moves of a few lesson
// moments; each move is {id, ar, moment, takes, demo, run(s, c)}: a short script for the director
// (core/alive/act.js) that acts on the real maths it is given. `demo` is what the gallery shows.
import { ARRIVE } from './arrive.js';
import { WRITE } from './write.js';
import { SPOT } from './spot.js';
import { OPERATE } from './operate.js';
import { SPLIT } from './split.js';
import { ASK } from './ask.js';
import { SEAL } from './seal.js';
import { BETWEEN } from './between.js';
import { TOPIC } from './topic.js';
import { ARRIVE2 } from './arrive2.js';
import { SPOT2 } from './spot2.js';
import { OPERATE2 } from './operate2.js';
import { SPLIT2 } from './split2.js';
import { COMPARE } from './compare.js';
import { ASK2 } from './ask2.js';
import { SLIP } from './slip.js';
import { TOPIC2 } from './topic2.js';
import { WRITE2 } from './write2.js';
import { SEAL2 } from './seal2.js';
import { BETWEEN2 } from './between2.js';
import { OPERATE3 } from './operate3.js';
import { TOPIC3 } from './topic3.js';

export const MOMENTS = Object.freeze({
  arrive: 'يدخّل السؤال', write: 'يكتب ويرسم', spot: 'يلفت الانتباه', operate: 'يشتغل على الأعداد', split: 'يفكك ويجمع',
  compare: 'يقارن ويقيس', ask: 'يسأل وينتظر', slip: 'يغلط ويصحح', seal: 'يثبّت الجواب', between: 'حي بين الخطوات', topic: 'الفكرة بجسمه',
});
export const MOVES = [...ARRIVE, ...WRITE, ...SPOT, ...OPERATE, ...SPLIT, ...ASK, ...SEAL, ...BETWEEN, ...TOPIC,
  ...ARRIVE2, ...SPOT2, ...OPERATE2, ...SPLIT2, ...COMPARE, ...ASK2, ...SLIP, ...TOPIC2, ...WRITE2, ...SEAL2, ...BETWEEN2, ...OPERATE3, ...TOPIC3];
export const byId = new Map(MOVES.map((m) => [m.id, m]));
/** Runs one move on a script; c: the maths (the move's own demo when none is given). */
export function play(s, id, c = null) { const m = byId.get(id); if (!m) return null; m.run(s, { ...m.demo, ...(c || {}) }); s.last = id; return m; }
