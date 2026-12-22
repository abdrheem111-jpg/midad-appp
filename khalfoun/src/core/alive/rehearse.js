// Khalfoun 5.13 «خلفون حي»: plays a whole explanation with no screen and reports what he chose for
// every step, how long it took, and what the eye would mind: a body that breaks, a hand that floats
// off what it holds, standing on what the class reads, a thing that never arrived, too much moving.
// Used by tools/alive-teach.mjs and tests/alive-stage-513.test.js.
import { Act, createPlayer } from './act.js';
import { planBeat, planAsk, freshStep, newMemory, placeOn, boxesOf, sayTime, crownAnswers, aboutOf } from './director.js';
import { buildStageScene } from '../stage-script.js';
import { layoutStage } from '../stage-layout.js';
import { checkMove } from './check.js';
import { resolveAct } from './brief.js';

const EMPTY = Object.freeze({ order: [], marks: {}, objs: {} });
/** @returns {{ok, steps: [{i, ask, say, did, end, still, added, problems}], problems, memory}} */
export function rehearse(script, { cw = 1174, ch = 560, rtl = true, level = 2, box, measure, digits = 'arabic', seed: seed0 = null } = {}) {
  const scene = crownAnswers(buildStageScene(script, { calm: false })); const about = aboutOf(scene); const seed = seed0 ?? (scene.beats?.length || 0) + String(scene.title || '').length; if (!scene.ok) return { ok: false, error: scene.error, steps: [], problems: ['the script was refused'] };
  const P = placeOn(cw, ch, rtl); const s = new Act({ box, dir: rtl ? 'rtl' : 'ltr', digits, seed, x: P.side * (P.W / 2 + 60) }); s.o.bound = P.W / 2 - 62; const M = newMemory(); const pl = createPlayer(s); const steps = [];
  const lay = new Map(); const layout = (st) => { if (!lay.has(st)) lay.set(st, layoutStage(st.objs, st.order, { W: P.field.w, H: P.field.h, ...(measure ? { measure } : {}) }).rects); return lay.get(st); }; const dt = 1 / 30;
  const clear = () => freshStep(s, pl.t);
  const run = (step, sec, items) => {
    let bad = 0; let prev = null; let moving = 0; const say = (p) => { if (!step.problems.includes(p)) step.problems.push(p); }; let last = null;
    for (let t = 0; t < sec; t += dt) {
      const r = pl.step(dt); const f = r.frame; const nums = [...f.head.c, ...f.grip.R, ...f.grip.L, ...f.root, f.cap?.y ?? 0, f.face?.pupil ?? 1, ...r.things.flatMap((q) => q.p)]; if (!nums.every(Number.isFinite)) { say(`not a number at ${t.toFixed(2)}s`); break; }
      let g = 0; for (const k of ['R', 'L']) if (!r.goal.hand(k, f.env).idle) g = Math.max(g, f.gap[k]); bad = g > 20 ? bad + dt : 0; if (bad > 0.25) { say(`hand ${Math.round(g)} units off at ${t.toFixed(1)}s`); bad = -99; }
      if (prev) { const j = Math.hypot(f.root[0] - prev.root[0], f.root[1] - prev.root[1]); if (j > 60) say(`he jumps ${Math.round(j)} units at ${t.toFixed(2)}s`); const h = Math.max(...['R', 'L'].map((k) => Math.hypot(...f.grip[k].map((v, i) => v - prev.grip[k][i])))); if (h > 2.2 || j > 1.2) moving += dt; } prev = f; last = r;
    }
    step.x = Math.round(s.x); step.lim = Math.round(P.W / 2 - 84); step.off = Math.abs(s.x) > P.W / 2 - 76; step.still = Math.round((1 - moving / Math.max(sec, dt)) * 100);
    if (last) { const f = last.frame; const over = (q) => Math.max(0, Math.min(f.root[0] + 42, q.x + q.w / 2) - Math.max(f.root[0] - 42, q.x - q.w / 2)) * Math.max(0, Math.min(f.head.c[1] + 40, q.y + q.h / 2) - Math.max(0, q.y - q.h / 2)); for (const q of items.values()) if (q.solid && !['map', 'tree', 'cycle', 'flow', 'timeline', 'numberline', 'table', 'compare', 'layers', 'bars', 'sentence', 'list', 'figure'].includes(q.type) && over(q) > q.w * q.h * 0.2) say(`he ends in front of «${q.text || q.id}»`);
      for (const q of last.things) if (q.kind === 'ghost' && !q.id.startsWith('mark:')) { const it = items.get(q.id); if (it && (Math.abs(q.p[0] - it.x) > 3 || Math.abs(q.p[1] - it.y) > 3 || q.k < 0.99 || q.op < 0.99)) say(`«${it.text || it.id}» did not arrive`); } if (Math.abs(f.root[0]) > P.W / 2) say('he ends off the card'); }
  };
  scene.beats.forEach((b, i) => {
    const prev = i ? scene.beats[i - 1].state : EMPTY; const before = boxesOf(prev, layout(prev), P); const items = boxesOf(b.state, layout(b.state), P);
    if (b.ask) { clear(); const step = { i, ask: true, say: b.ask, did: [], problems: [] }; try { const p = planAsk(s, { about, beat: b, items: before, W: P.W, H: P.H, side: P.side, level, seed }, M, 7); step.did = p.did; step.end = p.end - pl.t; } catch (e) { step.problems.push(`crash: ${e.stack.split('\n').slice(0, 3).join(' ')}`); } run(step, 7, before); steps.push(step); }
    if (b.act) { const a = resolveAct(b.act, { box, dir: rtl ? 'rtl' : 'ltr', digits }); if (a.move) { const r = a.move.id ? checkMove(a.move.id, { box, c: a.move.c, dir: rtl ? 'rtl' : 'ltr', digits, maxSeconds: 16 }) : { end: 6, problems: [] }; steps.push({ i, say: b.say || '', did: [`act:${a.move.id || `own ${a.move.own} (${b.act.id})`}`], end: r.end, talk: sayTime(b.say), still: 0, problems: r.problems, added: [] }); return; } steps.push({ i, refused: true, say: '', did: [], problems: [], note: a.note }); }
    clear(); const t0 = pl.t; const step = { i, say: b.say || '', did: [], problems: [], added: (b.added || []).map((id) => b.state.objs[id]?.type) }; const mf = b.moves?.length ? b.motionFrom ?? 1 : 1;
    try { const p = planBeat(s, { about, subject: scene.subject, beat: b, items, before, W: P.W, H: P.H, side: P.side, level, beats: scene.beats.length, seed, moveTime: (e) => [e + 0.12, e + 0.12 + Math.max(0.9, ((1 - mf) * b.ms) / 1000)] }, M); step.did = p.did; step.end = p.end - t0; } catch (e) { step.problems.push(`crash: ${e.stack.split('\n').slice(0, 3).join(' ')}`); clear(); }
    step.talk = sayTime(b.say); run(step, Math.max(step.end || 0, step.talk) + 0.4, items); if (step.end > Math.max(step.talk, 2) + 4.5) step.problems.push(`acts ${step.end.toFixed(1)}s for ${step.talk.toFixed(1)}s of talk`); steps.push(step);
  });
  return { ok: true, title: scene.title, steps, problems: steps.flatMap((q) => q.problems.map((p) => `step ${q.i + 1}${q.ask ? '?' : ''}: ${p}`)), dropped: scene.dropped, memory: M };
}
