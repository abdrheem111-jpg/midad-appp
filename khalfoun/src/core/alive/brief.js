// Khalfoun 5.13 «خلفون حي»: what the mind is told about the living teacher. Short on purpose: he picks
// his own movements for every step; the mind only says what the step teaches. Pure text plus one check.

import { MOVES, MOMENTS } from './moves/index.js';
import { checkMove } from './check.js';
import { layout, parseDisplay } from '../math-layout.js';

const EN = { arrive: 'the question comes in', write: 'writes', spot: 'draws the eye', operate: 'works on the numbers', split: 'breaks and shares', compare: 'compares', ask: 'asks and waits', slip: 'makes the usual mistake and finds it', seal: 'fixes the answer', between: 'between steps', topic: 'an idea with his body' };
const short = (v) => JSON.stringify(v).replace(/"([a-zA-Z][a-zA-Z0-9]*)":/g, '$1:');

export const LIVING_RULES = `Khalfoun himself stands in the card, alive: he throws, pulls, writes, circles, points and says it with his hands. He CHOOSES every movement and its moment by himself from what the step adds, marks, points at and says, for any subject, so never describe or order movements. Help him: name the thing in «say» with the same word it has on the board (it arrives when he says it); one new thing or one mark per beat; mark what the sentence is about; leave a beat to just talk now and then.`;

export const FIGURE_GUIDE = `figure {shape, title, color, at, near} → part {in: figureId, on, text, value, color}: a maths picture drawn to scale whose NAMED PARTS come later and are pointed at, marked, updated (same id) and removed like any item. shape: triangle {sides:[side1,side2,side3] | angles:[at vertex1,2,3] | base,height; right:true; names:['أ','ب','جـ']} · rect {w,h} · square {side} · parallelogram {base,height,slant} · trapezoid {a top, b bottom, h, right} · polygon {n: 3–12} · circle · angle {deg 1–359, names:[ray2 end, vertex, ray1 end]} · lines {kind: parallel|crossing|transversal, deg} · graph {fn:'2x+1' or fns:[up to 3], xmin,xmax,ymin,ymax; no fn = empty axes} · fraction {n, d ≤ 24, as: bar|circle} · solid {kind: cube|box|cylinder|cone|sphere|pyramid, dims:{w,d,h,r}} · venn {a, b: set names}. Vertices go clockwise from the top (from the top right when the top is flat); sideK goes from vertexK to the next, so triangle: side1 right, side2 base, side3 left; sides:[3,4,5] puts the right angle at vertex2. part.on: polygons side1…, angle1…, vertex1…, base, inside, edge, height, diagonal, diagonal2, hypotenuse · circle: radius, diameter, center, chord, arc, edge, inside · angle: arc, ray1, ray2, vertex · lines: line1, line2, transversal, angle1–4 at the upper crossing (up-left, up-right, down-left, down-right), angle5–8 the same at the lower one · graph: point {x, y?}, xint, yint, vertex, slope {x?}, area {x, x2}, curve, xaxis, yaxis; n: which function · fraction: piece {n}, colored, rest, whole · solid: height, radius, diameter, edge, face, top, base, slant, vertex, inside, length, width · venn: a, b, both, out (with text = a member). text = words, value = maths typeset («5 سم», «90°», «x+3»). Bring the figure first, then one part per beat with point on that part.`;

/** The living maths moves a beat may name, by what they are for, each with the numbers it takes. */
export const ACT_GUIDE = `act (maths only, optional): a whole beat done by his body with YOUR numbers on the big board: act: {id, …its fields}. The beat has say (and ask), no add. Use it when the step is exactly that operation; fields and formats as in these samples (plain maths, x y, digits 0-9; pieces of a line may be cut with |, a blank is □): ${Object.keys(MOMENTS).filter((k) => MOVES.some((m) => m.moment === k)).map((k) => `${EN[k]}: ${MOVES.filter((m) => m.moment === k).map((m) => `${m.id} ${short(m.demo)}`).join(' · ')}`).join(' | ')}. Wrong numbers are refused and the beat plays as an ordinary one.`;

const roughBox = (src, o) => layout(parseDisplay(src).tree, o);
/**
 * The move a beat names, made playable: {id, c} when its numbers work, the nearest thing his own hands
 * can do with the same line when they do not ({own, c}), or null. note says what was changed, for the mind.
 */
export function resolveAct(act, { box = roughBox, dir = 'rtl', digits = 'arabic' } = {}) {
  if (!act) return { move: null, note: '' }; const { id, ...c } = act; const m = MOVES.find((q) => q.id === id); if (!m) return { move: null, note: `act ${id}: no such move` };
  const ok = (cc) => { try { return !checkMove(id, { box, dir, digits, c: cc, maxSeconds: 16 }).problems.length; } catch { return false; } };
  const right = Object.keys(m.demo).some((k) => k in c) || !Object.keys(m.demo).length; if (right && ok(c)) return { move: { id, c }, note: '' };
  if (id === 'slip_add_the_bottoms' && ok({ a: c.b, b: c.a })) return { move: { id, c: { a: c.b, b: c.a } }, note: '' };
  if (id === 'slip_add_the_bottoms' && [c.a, c.b].every((q) => Array.isArray(q) && q.length === 2)) return { move: { own: 'write', c: { line: `${c.a.join('/')}+${c.b.join('/')}≠${c.a[0] + c.b[0]}/${c.a[1] + c.b[1]}` } }, note: '' };
  const line = typeof c.line === 'string' ? c.line : ''; const eq = (x) => typeof x === 'string' && x.includes('='); let own = null;
  if (line && id === 'op_take_from_both' && eq(c.result)) own = { own: 'same_on_both', c: { line, by: `−${c.n}`, next: c.result } };
  else if (line && id === 'op_add_same_to_both' && c.result) own = { own: 'same_on_both', c: { line, by: `+${c.n}`, next: eq(c.result) ? c.result : `${line.split(/[−-]/)[0]}=${c.result}` } };
  else if (line && id === 'op_share_into_trays' && c.each) own = { own: 'same_on_both', c: { line, by: `÷${c.k}`, next: `${c.x || 'x'}=${c.each}` } };
  else if (line && !line.includes('□')) own = { own: 'write', c: { line } };
  return { move: own, note: own ? '' : `act ${id}: takes ${m.takes}, like ${short(m.demo)}` };
}
/** Is this move real, and do its numbers work? → '' or what is wrong, in words for the mind. */
export const actProblem = (act) => resolveAct(act).note;
