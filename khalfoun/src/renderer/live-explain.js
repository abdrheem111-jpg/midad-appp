// Khalfoun 3.16: live, playful explanations on a card. The scenes come from core/live-scenes.js as
// beats (what moves, what is said, the state after it); this card plays them on one canvas:
// the equation on a tilting balance with little helpers in dishdasha and kumma carrying terms
// across «=», khubz cut and shared, dates in rows, a hop along the number line, bundles of sticks,
// a dallah pouring into a glass, a shape cut and moved, a story in a think bubble.
//
// Light on a school laptop: drawn at most 30 times a second, and only while something moves (the
// loop stops when a beat has settled or the teacher paused). Reduced effects: no particles, no
// slips. Khalfoun takes part through the hooks in `d` (say, play, pointAt, sound, talking).

import { buildScene, layoutBalance, termText } from '../core/live-scenes.js';
import { mathBox, drawCanvas, mathPrefs } from './math-render.js';
// 3.17: the explanation stage for any lesson plays on this same card (kind 'stage')
import { buildStageScene, createStageBuilder, createScriptStream, sceneOf, beatOfId, withTitle, SUBJECT_NAMES } from '../core/stage-script.js';
import { lessonScript } from '../core/stage-lessons.js';
import { splitBeat } from '../core/clear-explain.js';
import { StagePainter } from './stage.js';
// 5.13 «خلفون حي»: his living body acts the explanation out inside the card
import { Teacher } from './alive/teacher.js';
import { livingGap, PaceKeeper } from './alive/pace.js';
import { webglAvailable } from './gl-name.js';
import { equationScene, equationSteps, bodyScene, galleryLiving } from '../core/alive/solve.js';
import { resolveAct } from '../core/alive/brief.js';
import { crownAnswers, aboutOf } from '../core/alive/director.js';
// 3.18: the lesson library's scenes and the lesson beats (intro card, worked example, check question)
import { installMathsPainters, LESSON_OPS, MATHS_PAINTERS } from './maths-painters.js';
import { installTeachPainters, TEACH_PAINTERS } from './teach-painters.js';
// 3.23 «اللقطة»: springs and squash for the balance, big captions that follow the voice
import { arabicTerms } from '../core/math-layout.js';
import { springStep, anticipate, landing, squash } from '../core/ease.js';
import { captionTrack, wordIndexAt, spokenProgress } from '../core/caption-words.js';
import { speakableText } from './voice-out.js';

const FRAME_MS = 33;
const ASK_MS = 7000;
/** A beat's motion waits this long at most for his voice to start (a slow network never freezes the scene). */
export const VOICE_WAIT_MS = 1200;
/** Claude's script has been silent this long in the middle of being written: the rest is not coming. */
export const STREAM_QUIET_MS = 30000;
const FONT = "Tajawal, 'Segoe UI', Tahoma, sans-serif";
const TAU = Math.PI * 2;
const AR = '٠١٢٣٤٥٦٧٨٩';
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const lerp = (a, b, t) => a + (b - a) * t;
const sub = (u, a, b) => clamp01((u - a) / (b - a));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const backOut = (t) => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const bump = (t) => Math.sin(Math.PI * clamp01(t));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
/** A small deterministic random (the bread's toasted spots stay where they are). */
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const TILE = { x: ['#e7f0ff', '#2f6fd1'], y: ['#f1eaff', '#7d4fd8'], '': ['#fff1dc', '#d07a12'], '?': ['#eef5f3', '#16948f'] };
const HELPER_COLORS = ['#2f6fd1', '#d23b3b', '#23935a'];

// ------------------------------------------------------------------ the little helpers

/**
 * A mini Khalfoun: white dishdasha with its furakha, an embroidered kumma, brown face.
 * (x, y): his feet; h: his height in pixels. Returns where his hands and head are.
 * @param {{pose?: string, t?: number, face?: number, color?: string, rot?: number, walk?: boolean, mouth?: string}} o
 */
export function drawHelper(ctx, x, y, h, o = {}) {
  const s = h / 100; const t = o.t || 0; const face = o.face || 1;
  let aL = 0.25; let aR = 0.25; let bob = Math.sin(t * 3) * 0.8; let step = 0; let jx = 0;
  const walking = o.walk || o.pose === 'walk';
  if (walking) { step = Math.sin(t * 11); bob = -Math.abs(step) * 2.5; aL = 0.3 + step * 0.35; aR = 0.3 - step * 0.35; }
  switch (o.pose) {
    case 'carry': aL = 2.75; aR = 2.75; break;
    case 'cheer': aL = 2.55 + Math.sin(t * 12) * 0.25; aR = 2.55 - Math.sin(t * 12) * 0.25; bob = -Math.abs(Math.sin(t * 6)) * 9; break;
    case 'clap': aL = 1.05 + Math.sin(t * 15) * 0.32; aR = 1.05 + Math.sin(t * 15) * 0.32; break;
    case 'point': aR = 1.65; aL = 0.2; break;
    case 'slip': aL = 2.3 + Math.sin(t * 22) * 0.4; aR = 1.3 - Math.sin(t * 22) * 0.4; break;
    case 'hang': aL = 3.05; aR = 3.05; break;
    case 'balance': aL = 1.55 + Math.sin(t * 7) * 0.2; aR = 1.55 - Math.sin(t * 7) * 0.2; break;
    case 'cold': aL = 1.15; aR = 1.15; jx = Math.sin(t * 70) * 1.3; break;
    case 'cut': aR = 1.35 + Math.sin(t * 10) * 0.45; aL = 0.45; break;
    case 'pour': aR = 1.85; aL = 1.25; break;
    case 'give': aR = 1.45; aL = 0.3; break;
    case 'eat': aR = 2.35 + Math.sin(t * 14) * 0.15; aL = 0.3; break;
    case 'think': aR = 2.4; aL = 0.6; break;
    default: break;
  }
  ctx.save();
  ctx.translate(x + jx * s, y);
  if (o.rot) ctx.rotate(o.rot);
  ctx.scale(s * face, s);
  ctx.translate(0, bob);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // shadow
  if (!o.rot && o.pose !== 'hang') { ctx.fillStyle = 'rgba(20,40,70,0.13)'; ctx.beginPath(); ctx.ellipse(0, -bob + 1, 19, 4, 0, 0, TAU); ctx.fill(); }
  // sandals
  ctx.fillStyle = '#5a3b26';
  ctx.beginPath(); ctx.ellipse(-7 + step * 5, -2, 7, 3.4, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(7 - step * 5, -2, 7, 3.4, 0, 0, TAU); ctx.fill();
  // arms behind the robe are drawn after; shoulders
  const sh = { l: [-12, -60], r: [12, -60] }; const L = 30;
  const hand = (side, a) => (side === 'l' ? [sh.l[0] - Math.sin(a) * L, sh.l[1] + Math.cos(a) * L] : [sh.r[0] + Math.sin(a) * L, sh.r[1] + Math.cos(a) * L]);
  const hl = hand('l', aL); const hr = hand('r', aR);
  // the dishdasha
  ctx.fillStyle = '#fbfcfe'; ctx.strokeStyle = '#8fa3bb'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-12, -63); ctx.quadraticCurveTo(-15, -30, -18, -5); ctx.quadraticCurveTo(0, -1, 18, -5); ctx.quadraticCurveTo(15, -30, 12, -63); ctx.quadraticCurveTo(0, -67, -12, -63);
  ctx.fill(); ctx.stroke();
  // the furakha (tassel at the neck)
  ctx.strokeStyle = '#c7a25a'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(0, -62); ctx.quadraticCurveTo(1.5, -50, 0, -40); ctx.stroke();
  ctx.fillStyle = '#c7a25a'; ctx.beginPath(); ctx.ellipse(0, -38, 1.8, 3.2, 0, 0, TAU); ctx.fill();
  // arms (sleeves) and hands
  for (const [sx, sy, hx, hy] of [[...sh.l, ...hl], [...sh.r, ...hr]]) {
    ctx.strokeStyle = '#8fa3bb'; ctx.lineWidth = 9.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = '#fbfcfe'; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = '#c98b5c'; ctx.beginPath(); ctx.arc(hx, hy, 4, 0, TAU); ctx.fill();
  }
  // head
  ctx.fillStyle = '#c98b5c'; ctx.strokeStyle = '#8a5a37'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, -77, 13, 0, TAU); ctx.fill(); ctx.stroke();
  // face: eyes, cheeks, mouth
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath(); ctx.arc(3.2, -77.5, 1.7, 0, TAU); ctx.arc(9.2, -77.5, 1.7, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(226,110,90,0.35)'; ctx.beginPath(); ctx.arc(1, -72.5, 2.4, 0, TAU); ctx.arc(10.5, -72.5, 2.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#4a2a16'; ctx.lineWidth = 1.6;
  const mouth = o.mouth || ({ slip: 'o', hang: 'o', cold: 'wave', cheer: 'open' }[o.pose] || 'smile');
  ctx.beginPath();
  if (mouth === 'o') { ctx.arc(6.5, -70.5, 2.2, 0, TAU); ctx.stroke(); } else if (mouth === 'open') { ctx.fillStyle = '#7a2a1a'; ctx.arc(6.5, -71.5, 3.3, 0, Math.PI); ctx.fill(); } else if (mouth === 'wave') { ctx.moveTo(2.5, -70.5); ctx.lineTo(4.5, -72); ctx.lineTo(6.5, -70.5); ctx.lineTo(8.5, -72); ctx.lineTo(10.5, -70.5); ctx.stroke(); } else { ctx.arc(6.5, -73, 3.6, 0.25, Math.PI - 0.25); ctx.stroke(); }
  // the kumma: cream cap with a band of embroidery
  ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#b9a98a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-13.5, -84); ctx.lineTo(-12.5, -95); ctx.quadraticCurveTo(0, -98.5, 12.5, -95); ctx.lineTo(13.5, -84); ctx.quadraticCurveTo(0, -86.5, -13.5, -84); ctx.fill(); ctx.stroke();
  ctx.fillStyle = o.color || HELPER_COLORS[0];
  for (let i = -10; i <= 10; i += 4) { ctx.beginPath(); ctx.arc(i, -89.5, 1.25, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = o.color || HELPER_COLORS[0]; ctx.lineWidth = 1;
  ctx.beginPath(); for (let i = -11; i <= 9; i += 4) { ctx.moveTo(i, -93); ctx.lineTo(i + 2, -94.8); ctx.lineTo(i + 4, -93); } ctx.stroke();
  ctx.restore();
  const W = (p) => ({ x: x + p[0] * s * face, y: y + (p[1] + bob) * s });
  return { handL: W(hl), handR: W(hr), head: W([0, -77]), top: W([0, -98]) };
}

// ------------------------------------------------------------------ the card

const NOTHING = Object.freeze({ order: [], marks: {}, objs: {} });

export class LiveExplain {
  /**
   * @param {{parent?: HTMLElement, digits?: () => string, calm?: () => boolean, now?: () => number,
   *   say?: (text: string, mood?: string) => void, play?: (anim: string) => void, pointAt?: (x: number, y: number) => void,
   *   sound?: (name: string) => void, talking?: () => boolean, note?: (t: string) => void,
   *   prefetch?: (lines: string[]) => void, hush?: () => boolean}} d
   *   hush: his voice stops if it is saying this card's sentence (true when it was)
   * 3.23: `say` may return a promise that resolves when his voice starts (the beat moves with it).
   */
  constructor(d = {}) {
    this.d = d;
    this.root = null;
    this.raf = 0;
    this.boxes = new Map();
    this.layouts = new WeakMap();
    this.scene = null;
    this.showN = 0; // goes up when a card opens or the teacher closes one (what had to wait checks it)
  }

  get open() { return Boolean(this.root); }
  /** Something is still to be said or shown (not standing at the end of its last step). */
  get running() { return Boolean(this.root && this.scene) && !(this.phase === 'wait' && this.i >= this.last && !this.streamOpen); }
  now() { return this.d.now?.() ?? performance.now(); }
  digits() { return this.d.digits?.() === 'latin' ? 'latin' : 'arabic'; }
  /** A line as this class writes and says it: in a maths lesson in Arabic, x and y are س and ص. */
  line(t) { return this.digits() === 'arabic' && this.scene?.subject === 'math' ? arabicTerms(t) : String(t ?? ''); }
  calm() { return Boolean(this.d.calm?.()) || this.stillPc(); }
  /** Windows itself is set to show no animations (a test machine is, always: there the drawing is what is checked). */
  stillPc() { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches && !this.d.software?.(); }
  get dir() { return mathPrefs().dir === 'ltr' ? 'ltr' : 'rtl'; }

  placeOf(place) {
    const W = innerWidth; const H = innerHeight;
    if (place && typeof place === 'object') return place;
    const big = this.scene?.kind === 'stage';
    const w = big ? Math.min(1180, W * 0.7) : Math.min(980, W * 0.62); const h = big ? Math.min(740, H * 0.86) : Math.min(660, H * 0.8);
    if (place === 'right') return { x: W - w - W * 0.03, y: H * 0.07, w, h };
    if (place === 'center') return { x: (W - w) / 2, y: H * 0.06, w, h };
    return { x: Math.max(W * 0.03, (W - w) / 2 - W * 0.1), y: H * 0.06, w, h };
  }

  /**
   * Builds a scene and plays it. p: {kind, data?, steps?, equation?, lines?, ask?, speed?, place?, autoplay?}
   * @returns {{ok: boolean, error?: string, beats?: number, title?: string}}
   */
  explain(p = {}) {
    if (p.kind === 'stage') return this.stage(p.script || lessonScript(p.lesson), p);
    if (p.kind === 'gallery') return this.canLive() ? this.show(galleryLiving(), p) : { ok: false };
    if (p.kind === 'body') { const sc = this.canLive() ? bodyScene(p.spec, { digits: this.digits(), dir: this.dir, box: (src, o) => mathBox(src, o).box }) : null; return sc ? this.show(sc, p) : { ok: false }; }
    // 5.13: an equation is solved by his own hands on the big board, on its own numbers; «بالميزان» keeps the scale
    if (p.kind === 'equation') { const eq = this.canLive() ? equationScene({ equation: p.equation, steps: p.steps }, { digits: this.digits(), dir: this.dir, box: (src, o) => mathBox(src, o).box }) : { ok: false }; if (eq.ok) return this.show(eq, p); p = { ...p, kind: 'balance' }; }
    const data = p.kind === 'balance' ? { steps: p.steps, equation: p.equation } : (p.data || {});
    const scene = buildScene(p.kind, data, { digits: this.digits(), calm: this.calm() });
    if (!scene.ok) return scene;
    if (Array.isArray(p.lines)) p.lines.forEach((line, i) => { if (scene.beats[i] && typeof line === 'string' && line.trim()) scene.beats[i].say = line.trim().slice(0, 160); });
    if (p.ask === false) for (const b of scene.beats) delete b.ask;
    return this.show(scene, p);
  }

  /** Plays a built scene. */
  show(scene, o = {}) {
    if (!scene?.ok || !scene.beats?.length) return { ok: false, error: 'no_scene' };
    this.close(true); this.showN += 1; this.streamOpen = false; this.streamCut = false;
    this.scene = scene; this.spec = { kind: scene.kind, place: o.place };
    this.speed = Math.max(0.4, Math.min(2.5, Number(o.speed) || 1));
    this.paused = false; this.cut = false; this.autoplay = o.autoplay !== false;
    this.asked = new Set(); this.boxes.clear();
    const rect = this.placeOf(o.place);
    const root = el('section', `live-card fx-ui kind-${scene.kind}${scene.subject ? ` subject-${scene.subject}` : ''}`);
    root.setAttribute('aria-label', scene.title || 'شرح');
    Object.assign(root.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
    const head = el('div', 'live-head');
    this.titleEl = el('b', 'live-title', scene.kind === 'stage' ? SUBJECT_NAMES[scene.subject] || SUBJECT_NAMES.other : scene.title || 'شرح');
    this.countEl = el('span', 'live-count');
    this.speedEl = el('span', 'live-speed');
    head.append(this.titleEl, this.countEl, this.speedEl);
    const canvas = el('canvas', 'live-canvas');
    this.caption = el('div', 'live-caption');
    const bar = el('div', 'live-bar');
    const btn = (label, title, f, cls = '') => { const b = el('button', `live-btn fx-ui ${cls}`, label); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); bar.append(b); return b; };
    btn('⏮', 'من البداية', () => this.restart());
    btn('⏪', 'رجوع', () => this.back());
    this.playBtn = btn('⏸', 'وقف', () => this.toggle(), 'main');
    btn('⏩', 'كمل', () => this.next());
    btn('🐢', 'أبطأ', () => this.slower());
    btn('🐇', 'أسرع', () => this.faster());
    this.dots = el('div', 'live-dots');
    bar.append(this.dots);
    btn('✕', 'سكّر', () => this.close(), 'close');
    root.append(head, canvas, this.caption, bar);
    (this.d.parent || document.body).append(root);
    this.root = root; this.canvas = canvas;
    canvas.addEventListener('pointerdown', (e) => this.click(e));
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    this.d.opened?.();
    this.enterTeacher();
    if (this.teacher) { const own = crownAnswers(scene); if (own !== scene) scene.beats.splice(0, scene.beats.length, ...own.beats); this.about = aboutOf(scene); } // 5.13: he marks the answer himself (in the same list: more steps can still join it)
    this.resize();
    this.teacher?.start({ seed: scene.beats.length + String(scene.title || '').length });
    this.go(0);
    this.d.note?.(`live explain ${scene.kind}: ${scene.beats.length} beats`);
    return { ok: true, beats: scene.beats.length, title: scene.title };
  }

  /** He lives in the card on a PC with a graphics chip that keeps up; otherwise the card is as it was before 5.13. */
  canLive() {
    if (!this.d.living || this.tooSlow || this.calm() || !(this.d.level?.() ?? 2)) return false;
    this.chip ??= webglAvailable({ allowSoftware: Boolean(this.d.software?.()) }); return this.chip;
  }
  /** Why he is not in the card, for the log («he does not move on my PC» is then one look). */
  whyNot() { return this.tooSlow ? 'the drawings came too slowly' : this.stillPc() ? 'Windows shows no animations' : this.d.calm?.() ? 'effects are off' : this.chip === false ? 'no graphics chip' : 'his body could not be drawn'; }
  /** Can he solve this equation with his own hands, here and now? */
  solves(equation) { return this.canLive() && Boolean(equationSteps(equation).ok); }
  /** The drawings while he acts: too slow → sharpness goes down, still too slow → he steps out (until the app starts again). */
  keepPace(now) {
    if (this.d.software?.()) return; const what = (this.keeper ||= new PaceKeeper()).drawn(now); if (!what) return;
    this.d.note?.(`living teacher ${what}: the drawings came too slowly`);
    if (what === 'lighter') { this.teacher.lighter(); return; }
    this.tooSlow = true; this.teacher.close(); this.teacher = null; this.root.classList.remove('living'); this.d.living(false); this.resize();
  }
  /** What he does when a step begins: the lesson's things, a move on the big board, or presenting a scene that draws itself. */
  teach(b) {
    const T = this.teacher; if (!T) return; const act = this.actOf(b);
    if (act) { T.board(act, { say: b.say, go: this.scene.kind === 'living' && !b.fresh && this.i > 0 && this.actI === this.i - 1 }); this.actI = this.i; return; }
    if (this.scene.kind === 'stage') T.beat(b, { painter: this.painter, prev: this.from || NOTHING, cur: b.state, beats: this.scene.beats.length, index: this.i, about: this.about, subject: this.scene.subject });
    else { this.sceneWait = true; }
  }
  /** The living maths move a step asks for (stage: act {id, …numbers}), when its numbers really work. */
  actOf(b) {
    if (!b.act) return null; if (b.act.own || b.act.c) return b.act;
    if (b.actMove === undefined) { const a = resolveAct(b.act, { box: (src, o) => mathBox(src, o).box, dir: this.dir, digits: this.digits() }); b.actMove = a.move; if (a.note) this.d.note?.(`living move refused: ${a.note.slice(0, 160)}`); }
    return b.actMove;
  }
  /** 5.13 «خلفون حي»: his living body stands in the card and acts the explanation out (renderer/alive/teacher.js). */
  enterTeacher() {
    this.teacher = null; if (!this.canLive()) { if (this.d.living) this.d.note?.(`living: not in the card (${this.whyNot()})`); return; } this.keeper?.skip();
    const T = new Teacher({ box: (src, o) => mathBox(src, o).box, digits: () => this.digits(), dir: () => this.dir, level: () => this.d.level?.() ?? 2, sound: (n) => this.d.sound?.(n, { alive: true }), talking: () => Boolean(this.d.talking?.()), note: this.d.note, keep: this.d.keepPixels });
    if (T.mount(this.root, { before: this.caption })) { this.teacher = T; this.root.classList.add('living'); this.d.living(true); } else this.d.note?.('living: not in the card (his body could not be drawn)');
  }

  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    // the laid-out size: while the card pops in it is scaled, and a measured box would be too small for good
    this.fullW = Math.max(120, this.canvas.offsetWidth); this.fullH = Math.max(120, this.canvas.offsetHeight);
    this.canvas.width = Math.round(this.fullW * dpr); this.canvas.height = Math.round(this.fullH * dpr);
    // 5.13: the living teacher keeps a strip and a floor; the scenes draw in what is left
    const T = this.teacher; if (T) { T.resize(this.fullW, this.fullH); T.place(this.canvas); } this.ox = T ? T.field.x : 0; this.cw = T ? T.field.w : this.fullW; this.ch = T ? T.field.h : this.fullH;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layouts = new WeakMap();
    this.lastDraw = 0;
    this.kick(true);
  }

  place(r) {
    if (!this.root) return;
    Object.assign(this.root.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    this.resize();
  }

  close(quiet = false) {
    cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.rest); this.quietAt = 0;
    const was = Boolean(this.root);
    if (!quiet && this.running) this.d.hush?.(); // the card is closed in the middle: its sentence stops too
    if (this.onResize) window.removeEventListener('resize', this.onResize);
    if (this.teacher) { this.teacher.close(); this.teacher = null; this.d.living?.(false); }
    this.root?.remove();
    this.root = null; this.canvas = null; this.ctx = null;
    this.onDone = null; this.voiceGate = 0; this.capSpans = null; this.capWindows = [];
    if (!quiet) {
      if (was) this.showN += 1;
      if (this.streamBuilder && this.scene?.builder === this.streamBuilder) this.streamClosedBy = this.streamBuilder; // the teacher closed it: the rest of the stream stays closed
      this.scene = null; this.spec = null; this.streamOpen = false;
    }
    return was;
  }

  state() { return this.scene ? { kind: this.scene.kind, beat: this.i, beats: this.scene.beats.length, speed: this.speed, paused: this.paused, phase: this.phase } : null; }

  // ------------------------------------------------------------------ 3.17: the stage

  /** How long the class has to think before the answer (a stage beat can ask for longer). */
  get askMs() { return this.beat?.askMs || ASK_MS; }

  /**
   * Plays a stage script (core/stage-script.js) — Claude's or a built-in lesson.
   * @returns {{ok: boolean, error?: string, beats?: number, title?: string, dropped?: string[]}}
   */
  stage(script, o = {}) {
    if (!script) return { ok: false, error: 'ما لقيت هالدرس.' };
    const scene = buildStageScene(script, { calm: this.calm() });
    if (!scene.ok) return scene;
    if (o.ask === false) for (const b of scene.beats) delete b.ask;
    this.streamOpen = false; this.streamId = null;
    const r = this.show(scene, o);
    return r.ok ? { ...r, dropped: scene.dropped.slice(0, 10) } : r;
  }

  /**
   * Claude's stage tool input as it is written: {id, chunk} pieces, then {id, end: true}. The card
   * opens with the first complete beat and each next beat joins the scene the moment it is complete.
   * When the tool call itself arrives (stageFinal), beats the stream already played are kept.
   */
  stageStream(ev = {}) {
    if (!ev.id) return false;
    if (ev.id !== this.streamId) {
      if (ev.end) return false;
      this.streamId = ev.id; this.streamer = createScriptStream(); this.streamNew = true; this.streamSkip = false;
      this.streamMeta = { title: '', subject: 'other' };
    }
    this.streamAt = this.now();
    if (ev.chunk) {
      const got = this.streamer.push(ev.chunk);
      if (got.title) this.streamMeta.title = got.title;
      if (got.subject) this.streamMeta.subject = got.subject;
      if (got.op && got.op !== 'show') this.streamSkip = true; // «add»: its beats join the open explanation when the call is whole (stageAdd)
      if (this.streamSkip) return true;
      if (this.streamNew && got.beats.length) { this.streamNew = false; this.streamBuilder = createStageBuilder({ calm: this.calm() }); this.streamBuilder.call = { streamer: this.streamer, meta: this.streamMeta }; this.streamShown = false; }
      if (!this.streamNew) {
        for (const raw of got.beats) for (const beat of splitBeat(raw)) this.streamBuilder.add(withTitle(beat, this.streamMeta.title, this.streamBuilder));
        if (this.scene?.builder === this.streamBuilder) { this.streamOpen = true; this.streamCut = false; }
        this.streamCatchUp();
      }
    }
    if (ev.end) { this.streamOpen = false; this.kick(true); }
    return true;
  }

  /** Claude's answer is over, or silent for long, and the rest of the script did not come: the card waits for nothing more. */
  streamDied() {
    if (!this.streamOpen) return false;
    this.streamOpen = false; this.streamCut = true;
    this.d.note?.(`live: the explanation was cut after ${this.scene?.beats.length} beats`);
    this.kick(true); return true;
  }
  /** The line at the end: the explanation is over, or its rest never came. */
  sayEnd() { this.d.say?.(this.streamCut ? 'انقطع الشرح هنا. قول «كمل الشرح من هنا» وأكمله لك.' : 'خلصنا الشرح 👏 قول «عيد من البداية» لو تبغاه مرة ثانية.', this.streamCut ? 'calm' : 'happy'); }

  /** Shows the streamed scene once it has a beat, and lets a card waiting at its end go on. */
  streamCatchUp() {
    const b = this.streamBuilder;
    if (!b?.beats.length) return;
    if (!this.streamShown) {
      this.streamShown = true;
      const scene = sceneOf(this.streamMeta, b);
      this.show(scene, { place: this.streamPlace });
      this.streamOpen = true; // (show() closed the old card)
      return;
    }
    if (this.scene?.builder !== b) return; // the teacher closed it, or another explanation took the card
    this.updateUi();
    if (this.phase === 'wait' && this.i < this.last && !this.paused) this.go(this.i + 1);
    else this.kick(true);
  }

  /**
   * The finished tool call: the same script whole. If the stream already shows it, only beats it
   * missed are added; otherwise it is played from the start.
   */
  stageFinal(script, o = {}) {
    // the stream that just came is this same call (the tool runs the moment its input is complete)
    // (it can also run later: Claude was still writing something else in the same message)
    const ago = this.now() - (this.streamAt || 0); const title = this.streamBuilder?.call?.meta.title;
    const b = this.streamBuilder && (ago < 10000 || (ago < 120000 && title && title === script?.title)) ? this.streamBuilder : null;
    this.streamBuilder = null;
    if (b && this.streamClosedBy === b) { this.streamId = null; this.streamOpen = false; return { ok: false, error: 'closed' }; }
    if (this.open && b && this.scene?.builder === b) {
      const all = Array.isArray(script?.beats) ? script.beats : []; const given = b.call?.streamer.given || 0;
      all.forEach((raw, k) => { if ((o.from?.[k] ?? k) >= given) b.add(raw); }); // (a long sentence is two beats here: they are counted as Claude wrote them)
      this.streamOpen = false; this.streamCut = false; this.streamId = null;
      if (script?.title) this.scene.title = String(script.title).slice(0, 60);
      if (script?.subject && SUBJECT_NAMES[script.subject] && this.scene.subject !== script.subject) {
        this.root.classList.remove(`subject-${this.scene.subject}`); this.scene.subject = script.subject;
        this.root.classList.add(`subject-${script.subject}`); this.titleEl.textContent = SUBJECT_NAMES[script.subject];
      }
      this.updateUi();
      if (this.phase === 'wait' && this.i < this.last && !this.paused) this.go(this.i + 1);
      this.kick(true);
      return { ok: true, beats: b.beats.length, title: this.scene.title, streamed: true, dropped: b.dropped.slice(0, 10) };
    }
    if (b && this.streamShown) return { ok: false, error: 'closed' }; // the teacher started something else meanwhile: that stays
    return this.stage(script, o);
  }

  /** Adds beats to the stage already open (Claude continuing the same explanation). */
  stageAdd(beats = []) {
    if (!this.open || this.scene?.kind !== 'stage') return { ok: false, error: 'no_stage' };
    const b = this.scene.builder;
    this.streamOpen = false; this.streamCut = false;
    // Claude wrote «op» after the beats: they were taken for a new explanation and are on the card already
    const shown = b === this.streamBuilder && !this.streamSkip && b.call?.streamer === this.streamer && this.now() - (this.streamAt || 0) < 10000;
    const before = shown ? 0 : b.beats.length;
    for (const raw of shown ? beats.slice(this.streamer.given) : beats) b.add(raw);
    this.updateUi();
    if (this.phase === 'wait' && this.i < this.last && !this.paused) this.go(this.i + 1);
    return { ok: b.beats.length > before, beats: b.beats.length, added: b.beats.length - before };
  }

  /** The big board: his own scene covers the card (renderer/alive/teacher.js); nothing to draw under it. */
  drawBoard() { this.focus = null; }
  get painter() { this.stagePainter ||= new StagePainter(this); return this.stagePainter; }
  drawStage(ctx, u) {
    this.painter.draw(ctx, u);
  }

  // ------------------------------------------------------------------ playing

  get beat() { return this.scene?.beats[this.i]; }
  get from() { return this.i > 0 ? this.scene.beats[this.i - 1].state : null; }
  get last() { return this.scene ? this.scene.beats.length - 1 : 0; }

  /** Goes to beat i and plays it (asking the class first, once, when the beat asks). */
  go(i, { ask = true } = {}) {
    if (!this.scene) return false;
    this.i = Math.max(0, Math.min(this.last, i)); this.cut = false;
    this.clock = 0; this.askClock = 0; this.reacted = false; this.popped = false;
    const b = this.beat;
    if (b.ask && ask && !this.asked.has(this.i)) {
      this.asked.add(this.i);
      this.phase = 'ask'; this.phaseAt = this.now();
      this.d.say?.(this.line(b.ask), 'calm'); this.d.play?.('think');
      if (this.teacher) { if (this.scene.kind === 'living' || (this.actOf(b) && this.teacher.onBoard)) this.teacher.boardAsk(b); else if (this.scene.kind === 'stage') this.teacher.ask(b, { painter: this.painter, prev: this.from || NOTHING, about: this.about }); else this.teacher.askScene(b); }
      this.setCaption(this.line(b.ask), true);
    } else this.startPlay();
    // 3.23: the next beats' voice is fetched while this one plays, so they start without a wait
    const ahead = [];
    for (let k = this.i + 1; k <= Math.min(this.last, this.i + 2); k += 1) {
      const nb = this.scene.beats[k];
      if (nb.ask && !this.asked.has(k)) ahead.push(this.line(nb.ask));
      if (nb.say) ahead.push(this.line(nb.say));
    }
    if (ahead.length) this.d.prefetch?.(ahead);
    this.updateUi();
    this.kick(true);
    return true;
  }

  startPlay() {
    const b = this.beat;
    this.phase = 'play'; this.clock = 0; this.phaseAt = this.now(); this.reacted = false; this.popped = false;
    this.voiceGate = 0;
    const started = b.say ? this.d.say?.(this.line(b.say), b.emotion || 'happy') : null;
    // 3.23: the motion starts with his voice (never later than VOICE_WAIT_MS)
    if (started && typeof started.then === 'function') {
      const gate = this.now() + VOICE_WAIT_MS; this.voiceGate = gate;
      started.then(() => {
        if (this.voiceGate !== gate) return;
        this.voiceGate = 0; this.phaseAt = this.now(); this.capAt = this.now(); this.kick(true);
      }, () => {});
    }
    if (b.anim) this.d.play?.(b.anim);
    this.teach(b);
    this.setCaption(this.line(b.say), false);
    this.needPoint = true;
    this.kick(true);
  }

  readMs(text) { return text ? (700 + Array.from(text).length * 48) / Math.sqrt(this.speed) : 250; }

  next() {
    if (!this.scene) return false;
    if (this.paused && this.cut) return this.replay();
    this.paused = false;
    if (this.phase === 'ask') this.startPlay();
    else if (this.phase === 'play' && (this.clock < this.beat.ms || this.teacher?.settled === false)) { this.voiceGate = 0; this.clock = this.beat.ms; this.teacher?.finish(); this.kick(true); }
    else if (this.i < this.last) this.go(this.i + 1);
    else if (this.streamOpen) this.kick(true); // the next step is still being written: it comes by itself
    else { this.sayEnd(); return false; }
    this.updateUi();
    return true;
  }

  back() { if (!this.scene) return false; this.paused = false; this.go(Math.max(0, this.i - (this.phase === 'play' && this.clock < 400 ? 2 : 1)), { ask: false }); return true; }
  /** The step again; a question the class is still thinking about is asked again (not answered). */
  replay() { if (!this.scene) return false; this.paused = false; const ask = this.phase === 'ask'; if (ask) this.asked.delete(this.i); this.go(this.i, { ask }); return true; }
  restart() { if (!this.scene) return false; this.paused = false; this.asked.clear(); this.go(0); return true; }
  faster() { this.speed = Math.min(2.5, Math.round(this.speed * 1.5 * 100) / 100); this.updateUi(); return this.speed; }
  slower() { this.speed = Math.max(0.4, Math.round((this.speed / 1.5) * 100) / 100); this.updateUi(); return this.speed; }
  /**
   * Stands still, and his voice with it. A sentence that is cut here («cut»: it was cut a moment ago, by the teacher
   * talking over him) is said again by «كمل» and ▶, so the class loses nothing.
   */
  pause(cut = false) {
    if (!this.paused) this.cut = false;
    if ((this.d.hush?.() || cut || this.d.talking?.()) && this.phase !== 'wait') this.cut = true;
    this.paused = true; this.updateUi(); return true;
  }
  resume() { if (this.paused && this.cut) return this.replay(); this.paused = false; this.updateUi(); this.kick(true); return true; }
  toggle() { return this.paused ? this.resume() : this.pause(); }

  /** «كمل / رجع / عيد …» by voice (core/live-intents.js liveControl). */
  control(op) {
    switch (op) {
      case 'next': return this.next();
      case 'back': return this.back();
      case 'replay': return this.replay();
      case 'restart': return this.restart();
      case 'faster': return this.faster();
      case 'slower': return this.slower();
      case 'pause': return this.paused ? this.resume() : this.pause();
      case 'resume': return this.resume();
      case 'close': return this.close();
      default: return false;
    }
  }

  /** From Claude's tool (renderer/mind-ui.js): {op: show|next|back|replay|restart|faster|slower|pause|resume|close, …}. */
  command(p = {}) {
    const op = p.op || 'show';
    if (op === 'show') return this.explain(p);
    if (op === 'stage') return this.stageFinal(p.script, p);
    if (op === 'stage_add') return this.stageAdd(p.beats);
    if (!this.open) return { ok: false, error: 'no_scene' };
    const r = this.control(op);
    return { ok: r !== false, ...this.state() };
  }

  /** A tap on a tile replays the move that brought it there; elsewhere, the beat again. */
  click(e) {
    if (!this.scene || !this.canvas) return;
    const b = this.canvas.getBoundingClientRect();
    const x = e.clientX - b.left - (this.ox || 0); const y = e.clientY - b.top;
    if (this.scene.kind === 'stage') {
      // the smallest thing under the finger (an item before its container): its beat plays again
      const under = (this.hits || []).filter((h) => h.stageId && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h).sort((a, c) => a.w * a.h - c.w * c.h);
      const j = under.length ? beatOfId(this.scene, under[0].stageId) : -1;
      if (j >= 0) { this.paused = false; this.go(j, { ask: false }); this.autoplayAfterClick = true; return; }
      this.replay();
      return;
    }
    const hit = (this.hits || []).find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
    if (hit && hit.choice !== undefined) { this.pickChoice(hit.choice); return; } // 3.18: a tap on an answer card
    if (hit?.tile) {
      const beats = this.scene.beats;
      let j = -1;
      for (let k = Math.min(this.i, beats.length - 1); k >= 0; k -= 1) if (beats[k].tile === hit.tile) { j = k; break; }
      if (j < 0) j = beats.findIndex((bt) => bt.tile === hit.tile);
      if (j >= 0) { this.paused = false; this.go(j, { ask: false }); this.autoplayAfterClick = true; return; }
    }
    this.replay();
  }

  /** The scene reached its end: whoever waits for it (the show) goes on. One shot. */
  finished() {
    const f = this.onDone; this.onDone = null;
    if (typeof f === 'function') { try { f(); } catch (err) { this.d.note?.(`live done hook: ${err?.message || err}`); } }
  }

  /**
   * 3.23: the caption is the beat's words, big, and each one lights up as his voice says it (like the
   * reel the owner sent). Without a voice the words light up at reading pace.
   */
  setCaption(text, asking) {
    if (!this.caption) return;
    const line = String(text || '');
    this.caption.classList.toggle('asking', Boolean(asking));
    this.capText = line;
    this.capTrack = captionTrack(line);
    this.capFlat = speakableText(line).replace(/\s+/g, '');
    this.capWindows = []; this.capAt = this.now(); this.capIdx = -2;
    if (this.teacher) this.teacher.pace = 1;
    this.caption.textContent = '';
    const words = this.capTrack.words;
    this.capSpans = words.map((w, i) => {
      const sp = el('span', 'cw', this.digits() === 'arabic' && /[\u0600-\u06ff]/.test(line) ? w.text.replace(/[0-9]/g, (d) => AR[d]) : w.text);
      this.caption.append(sp);
      if (i < words.length - 1) this.caption.append(document.createTextNode(' '));
      return sp;
    });
    if (!words.length && line) this.caption.textContent = line;
    this.caption.classList.toggle('karaoke', words.length > 1);
    // 5.13: under the living teacher the caption keeps its height, so a long line gets smaller letters
    const C = this.caption; const over = () => this.teacher && C.scrollHeight > C.clientHeight + 6; C.classList.remove('long', 'longer'); if (over()) { C.classList.add('long'); if (over()) { C.classList.remove('long'); C.classList.add('longer'); } }
    this.captionTick(this.capAt);
  }

  /** A piece of his voice is about to sound ({text, inMs, dur}); the caption follows it when it is this line. */
  voiceWindow(w = {}) {
    if (!this.capTrack?.words.length || !w.text) return false;
    const flat = speakableText(String(w.text)).replace(/\s+/g, '');
    if (!flat || !this.capFlat.includes(flat.slice(0, 12))) return false;
    this.capWindows.push({ chars: flat.length, at: this.now() + (Number(w.inMs) || 0), dur: Math.max(1, Number(w.dur) || 1), ...(Array.isArray(w.marks) && w.marks.length ? { marks: w.marks } : {}) });
    this.teacher?.follow(this.capText, flat.length / Math.max(1, this.capFlat.length), Number(w.dur) || 0);
    this.kick();
    return true;
  }

  /** Lights the word being said now; said words stay solid, the rest wait dimmed. */
  captionTick(now = this.now()) {
    if (!this.capSpans?.length) return;
    const n = this.capSpans.length;
    let idx;
    if (this.phase === 'wait') idx = n;
    else if (this.capWindows?.length) idx = wordIndexAt(this.capTrack, spokenProgress(this.capWindows, this.capFlat.length, now));
    else if (this.voiceGate) idx = -1; // his voice is about to start
    else {
      const pace = Math.max(400, this.readMs(this.capText) * 0.85);
      idx = (now - this.capAt) >= pace ? n : wordIndexAt(this.capTrack, (now - this.capAt) / pace);
    }
    if (idx === this.capIdx) return;
    this.capIdx = idx;
    this.capSpans.forEach((sp, i) => { sp.className = i < idx ? 'cw said' : i === idx ? 'cw now' : 'cw'; });
  }

  updateUi() {
    if (!this.root) return;
    const n = this.scene.beats.length;
    const num = (v) => (this.digits() === 'latin' ? String(v) : String(v).replace(/[0-9]/g, (dg) => AR[dg]).replace('.', '٫'));
    this.countEl.textContent = `${num(this.i + 1)} / ${num(n)}`;
    this.speedEl.textContent = this.speed !== 1 ? `×${num(this.speed)}` : '';
    this.speedEl.hidden = this.speed === 1;
    this.playBtn.textContent = this.paused ? '▶' : '⏸';
    this.playBtn.title = this.paused ? 'كمل' : 'وقف';
    this.root.classList.toggle('paused', this.paused);
    if (this.dots.childElementCount !== n) { this.dots.textContent = ''; for (let k = 0; k < n; k += 1) this.dots.append(el('i')); }
    [...this.dots.children].forEach((dt, k) => { dt.className = k < this.i ? 'done' : k === this.i ? 'now' : ''; });
  }

  kick(force = false) {
    if (force) { this.lastDraw = 0; clearTimeout(this.rest); this.quietAt = 0; }
    if (!this.raf && this.root) this.raf = requestAnimationFrame(() => this.frame());
  }

  /** One drawing: advances the beat (unless paused), draws, and asks for the next only if needed. */
  frame() {
    this.raf = 0;
    if (!this.root || !this.ctx) return;
    if (document.hidden || this.root.style.visibility === 'hidden') return;
    const now = this.now();
    if (this.lastDraw && now - this.lastDraw < FRAME_MS - 2) { this.raf = requestAnimationFrame(() => this.frame()); return; }
    const dt = Math.min(100, now - (this.lastTick || now)); this.lastTick = now; this.lastDraw = now;
    this.t = now / 1000;
    const b = this.beat;
    if (this.streamOpen && now - this.streamAt > STREAM_QUIET_MS) this.streamDied();
    if (!this.paused) {
      if (this.phase === 'ask') { this.askClock += dt; if (this.askClock >= this.askMs) this.startPlay(); } else if (this.phase === 'play') {
        if (this.voiceGate && now >= this.voiceGate) this.voiceGate = 0;
        if (!this.voiceGate) this.clock += dt * this.speed;
        const u = this.clock / b.ms;
        if (b.react && !this.reacted && u >= b.react.at) { this.reacted = true; this.d.play?.(b.react.anim); }
        if (u >= 1) { this.phase = 'hold'; }
      } else if (this.phase === 'hold') {
        if (now - this.phaseAt >= this.readMs(b.say) + (b.ms + (b.holdMs || 0)) / this.speed && !this.d.talking?.() && (!this.teacher || this.teacher.settled)) {
          if ((this.autoplay || this.autoplayAfterClick) && this.i < this.last) { this.autoplayAfterClick = false; this.go(this.i + 1); return; }
          this.phase = 'wait';
          if (this.i >= this.last && !this.streamOpen) { this.finished(); if (this.streamCut) this.sayEnd(); }
        }
      }
    }
    const u = this.phase === 'ask' ? 0 : this.phase === 'play' ? clamp01(this.clock / b.ms) : 1;
    if (this.teacher) this.teacher.tick((dt / 1000) * (this.phase === 'play' || this.phase === 'hold' ? this.speed : 1), { hold: this.paused || Boolean(this.voiceGate) });
    this.draw(u);
    if (this.teacher && this.scene.kind !== 'stage') { this.teacher.busyAt(this.focus); if (this.sceneWait && this.phase !== 'ask') { this.sceneWait = false; this.teacher.scene(b, { index: this.i, beats: this.scene.beats.length }); } }
    this.captionTick(now);
    if (this.needPoint && this.focus && (this.scene.kind === 'stage' || !b.anim || /point/.test(b.anim))) {
      this.needPoint = false;
      const r = this.canvas.getBoundingClientRect();
      this.d.pointAt?.(r.left + (this.ox || 0) + this.focus.x, r.top + this.focus.y, { gesture: b.anim });
    }
    // (the stage keeps a few frames going while Claude is still writing the next beats: the «…» moves)
    const moving = !this.paused && (this.phase !== 'wait' || (this.streamOpen && this.i === this.last));
    if (this.teacher && !moving) { // he only waits: gently, then hardly at all (alive/pace.js)
      this.keeper?.skip(); this.quietAt ||= now; const gap = livingGap(now - this.quietAt);
      if (gap) { clearTimeout(this.rest); this.rest = setTimeout(() => this.kick(), gap); return; }
    } else if (this.teacher) { this.quietAt = 0; this.keepPace(now); }
    if (moving || this.phase === 'hold' || this.teacher) this.raf = requestAnimationFrame(() => this.frame());
  }

  /** The whole picture for the current beat at progress u (0..1). Exposed for the speed check. */
  draw(u = 1) {
    const { ctx, cw, ch } = this;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.fullW || cw, this.fullH || ch);
    this.hits = []; this.focus = null;
    this.k = Math.min(cw / 900, ch / 470);
    const lessonOp = LESSON_OPS[this.beat?.op];
    const painter = lessonOp || this.painterOf(this.scene.kind);
    ctx.save(); if (this.ox) ctx.translate(this.ox, 0);
    try { this[painter](ctx, u); } catch (err) { this.d.note?.(`live draw failed: ${err?.message || err}`); }
    if (this.teacher?.on) this.floor(ctx, this.teacher.floor);
    if (this.phase === 'ask' && this.scene.kind !== 'balance' && this.scene.kind !== 'stage' && !lessonOp) this.askBadge(ctx, cw / 2, 64 * this.k);
    else if (this.phase === 'ask' && this.beat?.op === 'worked') this.askBadge(ctx, cw * 0.88, 64 * this.k);
    ctx.restore();
  }
  /** The wooden floor he stands on (5.13). */
  floor(ctx, h) {
    const w = this.fullW; const x = -(this.ox || 0); const y = this.fullH - h * 1.12; const g = ctx.createLinearGradient(0, y, 0, this.fullH);
    g.addColorStop(0, '#E7C896'); g.addColorStop(0.2, '#D9B37C'); g.addColorStop(1, '#BC9158');
    ctx.fillStyle = 'rgba(60,40,15,0.16)'; ctx.fillRect(x, y - 3, w, 3); ctx.fillStyle = g; ctx.fillRect(x, y, w, this.fullH - y); ctx.fillStyle = 'rgba(255,248,228,0.7)'; ctx.fillRect(x, y, w, 2);
  }

  painterOf(kind) { return { balance: 'drawBalance', fraction: 'drawFraction', array: 'drawArray', numberline: 'drawLine', place: 'drawPlace', percent: 'drawPercent', area: 'drawArea', story: 'drawStory', stage: 'drawStage', living: 'drawBoard', ...MATHS_PAINTERS, ...TEACH_PAINTERS }[kind]; }

  // ------------------------------------------------------------------ drawing helpers

  /** Typeset maths (the board's own layout), centred on (cx, cy). */
  maths(ctx, text, cx, cy, size, color = '#173257', o = {}) {
    const key = `${text}|${Math.round(size)}`;
    let box = this.boxes.get(key);
    if (!box) { box = mathBox(String(text), { size: Math.round(size) }).box; this.boxes.set(key, box); if (this.boxes.size > 400) this.boxes.clear(); }
    drawCanvas(ctx, box, cx - box.w / 2, cy + (box.asc - box.desc) / 2, { color, halo: o.halo !== false });
    return box;
  }
  mathW(text, size) {
    const key = `${text}|${Math.round(size)}`;
    let box = this.boxes.get(key);
    if (!box) { box = mathBox(String(text), { size: Math.round(size) }).box; this.boxes.set(key, box); }
    return box.w;
  }
  words(ctx, text, x, y, size, color = '#173257', { weight = 800, align = 'center', halo = false } = {}) {
    ctx.save();
    ctx.font = `${weight} ${Math.round(size)}px ${FONT}`; ctx.direction = 'rtl'; ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (halo) { ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineJoin = 'round'; ctx.strokeText(text, x, y); }
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.restore();
  }
  /** How wide these words come out at this size (as words() writes them). */
  wordsW(ctx, text, size, weight = 800) { ctx.save(); ctx.font = `${weight} ${Math.round(size)}px ${FONT}`; const w = ctx.measureText(text).width; ctx.restore(); return w; }
  num(v) {
    const s = Number.isInteger(v) ? String(Math.abs(v)) : String(Math.round(Math.abs(v) * 10) / 10);
    const t = this.digits() === 'latin' ? s : s.replace('.', '٫').replace(/[0-9]/g, (dg) => AR[dg]);
    return v < 0 ? `−${t}` : t;
  }
  rrect(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

  /** «؟» with a countdown ring: the class has a few seconds to guess. */
  askBadge(ctx, x, y) {
    const k = this.k; const r = 30 * k;
    const left = 1 - this.askClock / this.askMs;
    const pulse = 1 + Math.sin(this.t * 5) * 0.06;
    ctx.save();
    ctx.translate(x, y); ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = '#c98a00'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = 5 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r + 7 * k, -Math.PI / 2, -Math.PI / 2 + TAU * left); ctx.stroke();
    ctx.restore();
    this.words(ctx, '؟', x, y + 2 * k, 40 * k, '#5a3a00', { weight: 900 });
  }

  sparkles(ctx, x, y, t, n = 8, r = 30, color = '#ffb400') {
    if (this.calm()) return;
    ctx.save();
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + t * 0.6; const d = r * (0.6 + t * 0.8);
      const px = x + Math.cos(a) * d; const py = y + Math.sin(a) * d;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.fillStyle = i % 2 ? color : '#ff6b6b';
      ctx.beginPath(); ctx.moveTo(px, py - 5 * this.k); ctx.lineTo(px + 2 * this.k, py); ctx.lineTo(px, py + 5 * this.k); ctx.lineTo(px - 2 * this.k, py); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  confetti(ctx, u) {
    if (this.calm() || u <= 0 || u >= 1) return;
    const R = rnd(7);
    ctx.save();
    for (let i = 0; i < 46; i += 1) {
      const x0 = R() * this.cw; const sp = 0.6 + R() * 0.8; const c = PARTY[i % PARTY.length];
      const y = -20 + (this.ch + 40) * ((u * sp + R() * 0.3) % 1.2);
      const x = x0 + Math.sin(u * 9 + i) * 18;
      ctx.globalAlpha = 1 - sub(u, 0.75, 1);
      ctx.fillStyle = c; ctx.save(); ctx.translate(x, y); ctx.rotate(u * 12 + i); ctx.fillRect(-4 * this.k, -2.5 * this.k, 8 * this.k, 5 * this.k); ctx.restore();
    }
    ctx.restore();
  }

  /** A soft ground line for the scenes that stand on something. */
  ground(ctx, y) {
    const g = ctx.createLinearGradient(0, y, 0, this.ch);
    g.addColorStop(0, 'rgba(47,111,209,0.10)'); g.addColorStop(1, 'rgba(47,111,209,0)');
    ctx.fillStyle = g; ctx.fillRect(0, y, this.cw, this.ch - y);
    ctx.strokeStyle = 'rgba(23,50,87,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(this.cw - 18, y); ctx.stroke();
  }

  // ------------------------------------------------------------------ the balance

  balanceLayout(st, fs) {
    let byFs = this.layouts.get(st);
    if (!byFs) { byFs = new Map(); this.layouts.set(st, byFs); }
    const key = Math.round(fs * 10);
    if (byFs.has(key)) return byFs.get(key);
    const pad = fs * 0.42; const k = this.k;
    const L = layoutBalance(st, { measure: (t) => Math.max(fs * 1.6, this.mathW(t, fs) + pad * 2), dir: this.dir, gap: 10 * k, opW: 24 * k, eqW: 40 * k });
    const map = new Map(L.items.map((it) => [it.id, it]));
    const out = { ...L, map };
    byFs.set(key, out);
    return out;
  }

  /** The font size that lets both states of this beat fit on the beam. */
  balanceFs(states, beamHalf) {
    let fs = 44 * this.k;
    for (let n = 0; n < 3; n += 1) {
      const half = Math.max(...states.filter(Boolean).map((s) => this.balanceLayout(s, fs).half));
      if (half <= beamHalf * 0.96) break;
      fs = Math.max(20 * this.k, fs * (beamHalf * 0.96) / half);
    }
    return fs;
  }

  drawBalance(ctx, u) {
    const { cw, ch, k } = this; const b = this.beat; const A = this.from; const B = b.state;
    const t = this.t; const calm = this.calm();
    const pivot = { x: cw / 2, y: ch * 0.6 };
    const beamHalf = Math.min(cw * 0.45, 470 * k);
    const fs = this.balanceFs([A, B], beamHalf);
    const th = fs * 1.5; const beamT = 12 * k;
    const LA = A ? this.balanceLayout(A, fs) : null; const LB = this.balanceLayout(B, fs);
    const rtl = this.dir === 'rtl';
    const screenSide = (side) => ((side === 'L') === rtl ? 1 : -1); // +1: on the right of the pivot
    // ---- tilt: a term in the air leaves its side lighter
    let tilt = 0; let carrying = false;
    if (b.op === 'move') {
      const s = screenSide(b.from);
      const amp = (11 + (b.surprise ? 4 : 0)) * (calm ? 0.7 : 1);
      // 3.23: the beam swings on a spring (overshoots, comes back) like the reel; calm mode keeps it gentle
      const swing = calm ? ease : springStep;
      const up = swing(sub(u, 0.16, 0.34)); const down = swing(sub(u, 0.8, 0.97));
      tilt = -s * amp * (up - down);
      carrying = u > 0.16 && u < 0.92;
    } else if (b.op === 'show' && !calm) tilt = Math.sin(u * Math.PI * 3) * 6 * (1 - u);
    else if (b.op === 'done' && !calm) tilt = Math.sin(u * Math.PI * 4) * 2 * (1 - u);
    else if (b.op === 'never' && b.heavy) tilt = screenSide(b.heavy) * 11 * (calm ? 0.7 : 1) * ease(sub(u, 0.1, 0.5)); // no number solves it: it falls to one side and stays
    if (this.phase === 'ask' && b.op === 'move' && !calm) tilt = Math.sin(t * 2.2) * 1.2;
    const rad = (tilt * Math.PI) / 180;
    const toWorld = (bx, by) => ({ x: pivot.x + bx * Math.cos(rad) - by * Math.sin(rad), y: pivot.y + bx * Math.sin(rad) + by * Math.cos(rad) });
    // ---- the stand
    this.ground(ctx, pivot.y + 120 * k);
    const intro = b.op === 'show' ? easeOut(sub(u, 0, 0.3)) : 1;
    ctx.save();
    ctx.globalAlpha = intro;
    ctx.fillStyle = '#8c5a2b'; ctx.strokeStyle = '#5b3a1c'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.moveTo(pivot.x, pivot.y + beamT / 2); ctx.lineTo(pivot.x - 52 * k, pivot.y + 120 * k); ctx.lineTo(pivot.x + 52 * k, pivot.y + 120 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9a35a'; ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 9 * k, 0, TAU); ctx.fill(); ctx.stroke();
    // ---- the beam (and everything on it) turns around the pivot
    ctx.translate(pivot.x, pivot.y); ctx.rotate(rad);
    const g = ctx.createLinearGradient(0, -beamT / 2, 0, beamT / 2);
    g.addColorStop(0, '#5d7aa6'); g.addColorStop(1, '#2c4670');
    ctx.fillStyle = g; this.rrect(ctx, -beamHalf, -beamT / 2, beamHalf * 2, beamT, beamT / 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-beamHalf + 8 * k, -beamT / 2 + 2 * k, beamHalf * 2 - 16 * k, 2 * k);
    // ends: little stoppers
    for (const sx of [-1, 1]) { ctx.fillStyle = '#2c4670'; this.rrect(ctx, sx * beamHalf - 5 * k, -beamT * 1.4, 10 * k, beamT * 1.9, 4 * k); ctx.fill(); }
    // «=» on the pivot
    this.maths(ctx, '=', 0, -th / 2 - beamT / 2, fs * 1.05, '#173257');
    ctx.restore();
    // ---- tiles
    const top = -th / 2 - beamT / 2;
    const tileOf = (id, st) => [...st.left, ...st.right].find((x) => x.id === id);
    const drawTile = (tile, label, cx, cy, o = {}) => {
      const w = Math.max(fs * 1.6, this.mathW(label, fs) + fs * 0.84);
      const [fill, stroke] = TILE[tile.raw ? '?' : tile.v] || TILE[''];
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(o.rot ?? rad); ctx.scale((o.sx ?? 1) * (o.s ?? 1) * (o.wx ?? 1), (o.s ?? 1) * (o.wy ?? 1));
      ctx.globalAlpha = o.alpha ?? 1;
      if (o.glow) { ctx.shadowColor = o.glow; ctx.shadowBlur = 22 * k; }
      ctx.fillStyle = o.fill || fill; ctx.strokeStyle = stroke; ctx.lineWidth = 3 * k;
      this.rrect(ctx, -w / 2, -th / 2, w, th, 12 * k); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; this.rrect(ctx, -w / 2 + 5 * k, -th / 2 + 4 * k, w - 10 * k, th * 0.22, 6 * k); ctx.fill();
      ctx.restore();
      if (o.sign && (o.sx ?? 1) > 0.15) {
        // the travelling sign, on the side the term is read from
        const bxs = (this.dir === 'rtl' ? 1 : -1) * (w / 2) * (o.sx ?? 1);
        const rr = o.rot ?? rad; const up = th * 0.42; const q = { x: cx + Math.cos(rr) * bxs + Math.sin(rr) * up, y: cy + Math.sin(rr) * bxs - Math.cos(rr) * up };
        ctx.save(); ctx.globalAlpha = o.alpha ?? 1;
        ctx.fillStyle = o.sign === '+' ? '#23935a' : '#d23b3b'; ctx.beginPath(); ctx.arc(q.x, q.y, th * 0.3, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * k; ctx.lineCap = 'round'; ctx.beginPath(); const r = th * 0.14;
        ctx.moveTo(q.x - r, q.y); ctx.lineTo(q.x + r, q.y); if (o.sign === '+') { ctx.moveTo(q.x, q.y - r); ctx.lineTo(q.x, q.y + r); } ctx.stroke();
        ctx.restore();
      }
      if ((o.sx ?? 1) > 0.15) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.rot ?? rad); ctx.scale((o.sx ?? 1) * (o.wx ?? 1), o.wy ?? 1); ctx.globalAlpha = o.alpha ?? 1;
        this.maths(ctx, label, 0, 0, fs * (o.s ?? 1), stroke === TILE[''][1] ? '#8a4a00' : stroke, { halo: false });
        ctx.restore();
      }
      return w;
    };
    const restLabel = (L, id, st) => { const tile = tileOf(id, st); const side = L.map.get(id)?.side; const list = side === 'L' ? st.left : st.right; return termText(tile, { first: list[0]?.id === id }); };
    const hit = (id, p, w) => this.hits.push({ tile: id, x: p.x - w / 2, y: p.y - th / 2, w, h: th });
    // sign chips between tiles
    const chips = (L, alpha) => {
      if (alpha <= 0.01) return;
      for (const op of L.ops) {
        const p = toWorld(op.x, top);
        ctx.save(); ctx.globalAlpha = alpha;
        this.maths(ctx, op.sign === '-' ? '−' : '+', p.x, p.y, fs * 0.95, '#173257');
        ctx.restore();
      }
    };
    const op = b.op;
    const moving = op === 'move' ? b.tile : null;
    const absorbed = new Map(); // id → into
    for (const gr of b.groups || []) for (const f of gr.from) absorbed.set(f, gr.into);
    const vanish = new Set(b.vanish || []);
    // the chips: the old ones fade while things move, the new ones come in at the end
    if (op === 'show') chips(LB, sub(u, 0.5, 0.8));
    else if (op === 'move') { chips(LA, 1 - sub(u, 0.2, 0.32)); chips(LB, sub(u, 0.86, 1)); } else if (op === 'divide' || op === 'scale' || op === 'merge' || op === 'rewrite' || op === 'tidy') { chips(LA, 1 - sub(u, 0.1, 0.35)); chips(LB, sub(u, 0.7, 0.95)); } else chips(LB, 1);
    // ---- the helpers' places
    const helperH = th * 1.9;
    const idleX = rtl ? -beamHalf * 0.9 : beamHalf * 0.9; // at the far end, out of the tiles' way
    let carrier = { bx: idleX, pose: 'stand', face: rtl ? 1 : -1, walk: false, rot: 0 };
    let carried = null;
    // ---- the tiles of the beat
    const drawn = [];
    for (const it of LB.items) {
      const id = it.id; const tile = it.tile;
      if (id === moving) continue;
      const pa = LA?.map.get(id); const pb = it;
      let x = pb.x; let alpha = 1; let s = 1; let label = restLabel(LB, id, B); let dy = 0; let glow = null;
      if (op === 'show') {
        const j = LB.items.indexOf(it); const v = sub(u, 0.12 + j * 0.08, 0.42 + j * 0.08);
        dy = -(1 - backOut(v)) * ch * 0.45 * (v < 1 ? 1 : 0); alpha = v > 0 ? 1 : 0;
      } else if (pa) {
        const win = op === 'move' ? [0.3, 0.8] : op === 'merge' ? [0.45, 0.9] : [0.25, 0.85];
        x = lerp(pa.x, pb.x, ease(sub(u, ...win)));
        if (op === 'merge' && (b.groups || []).some((gr) => gr.into === id)) {
          const pop = sub(u, 0.5, 0.75); s = 1 + bump(pop) * 0.28;
          if (u < 0.55) label = restLabel(LA, id, A);
          if (u > 0.5 && u < 0.85) glow = '#ffcc33';
          if (!this.popped && u > 0.52) { this.popped = true; this.d.sound?.('pop'); }
        } else if (op === 'scale') {
          s = 1 + bump(sub(u, 0.3, 0.7)) * 0.25; if (u < 0.5) label = restLabel(LA, id, A);
        } else if (op === 'rewrite' || op === 'tidy') {
          if (u < 0.5 && restLabel(LA, id, A) !== label) { label = restLabel(LA, id, A); alpha = 1 - sub(u, 0.3, 0.5); } else if (restLabel(LA, id, A) !== label) alpha = sub(u, 0.5, 0.7);
        } else if (op === 'divide') {
          const was = tileOf(id, A);
          const n = b.k < 0 ? 1 : Math.min(6, b.k); if (b.k < 0 && u > 0.15 && u < 0.6) glow = '#ff6b6b'; const piece = { c: was.c / b.k, v: was.v };
          const pieceLabel = termText(piece, { first: true });
          const spread = ease(sub(u, 0.05, 0.35)); const away = ease(sub(u, 0.5, 0.82));
          if (u < 0.2) label = restLabel(LA, id, A);
          else {
            label = u < 0.82 ? pieceLabel : label;
            // the tile splits into |k| equal groups stacked up; all but one float away
            const base = toWorld(pa.x, top);
            for (let c = 1; c < n; c += 1) {
              const yy = base.y - c * th * 0.92 * spread - away * th * (1.5 + c * 0.4);
              const xx = base.x + Math.sin(c * 1.7 + this.t * 2) * 4 * k * away;
              drawTile(tile, pieceLabel, xx, yy, { s: 0.86, alpha: 1 - away, rot: 0 });
            }
            if (spread > 0.5 && away < 0.5) { ctx.save(); ctx.strokeStyle = 'rgba(210,59,59,0.7)'; ctx.setLineDash([6 * k, 5 * k]); ctx.lineWidth = 2.5 * k; for (let c = 1; c < n; c += 1) { const yy = base.y - (c - 0.5) * th * 0.92 * spread; ctx.beginPath(); ctx.moveTo(base.x - th * 0.9, yy); ctx.lineTo(base.x + th * 0.9, yy); ctx.stroke(); } ctx.restore(); }
            x = lerp(pa.x, pb.x, ease(sub(u, 0.75, 1)));
            s = lerp(1, 0.86, spread) + ease(sub(u, 0.75, 1)) * 0.14;
          }
        }
      } else {
        // new here (merged into, or written fresh): pops in
        const v = sub(u, op === 'move' ? 0.85 : 0.5, op === 'move' ? 1 : 0.8); s = backOut(v); alpha = v;
      }
      if (op === 'done') { glow = u < 0.85 ? '#ffd34d' : null; dy = -bump(sub(u, 0.05 + (drawn.length * 0.05), 0.35 + drawn.length * 0.05)) * 14 * k; }
      if (alpha <= 0.01) continue;
      const p = toWorld(x, top + dy);
      const w = drawTile(tile, label, p.x, p.y, { alpha, s, glow });
      hit(id, p, w); drawn.push(id);
    }
    // tiles that leave: merged into another, or gone (cancelled)
    if (LA && op !== 'move') {
      for (const it of LA.items) {
        if (LB.map.has(it.id)) continue;
        const into = absorbed.get(it.id);
        const pa = it; const target = into ? LB.map.get(into) : null;
        const v = ease(sub(u, 0.08, 0.55));
        const x = target ? lerp(pa.x, target.x, v) : pa.x;
        const y = top - bump(v) * th * 1.3 + (target ? 0 : -v * th);
        const alpha = target ? 1 - sub(u, 0.45, 0.58) : 1 - sub(u, 0.2, 0.6);
        if (alpha <= 0.01) continue;
        const p = toWorld(x, y);
        drawTile(it.tile, restLabel(LA, it.id, A), p.x, p.y, { alpha, s: target ? 1 - v * 0.3 : 1 + v * 0.3 });
        if (!target && vanish.has(it.id)) this.sparkles(ctx, p.x, p.y, v, 6, 26 * k, '#9fb0c4');
      }
    }
    // a «0» the carried term lands on goes away when it lands
    if (op === 'move' && LA) {
      for (const it of LA.items) {
        if (LB.map.has(it.id) || it.id === moving) continue;
        const v = sub(u, 0.82, 0.92); const p = toWorld(it.x, top);
        if (v < 1) drawTile(it.tile, restLabel(LA, it.id, A), p.x, p.y, { alpha: 1 - v, s: 1 - v * 0.5 });
        if (v > 0) this.sparkles(ctx, p.x, p.y, v, 6, 26 * k, '#9fb0c4');
      }
    }
    // ---- the move: walk to the tile, lift, carry across «=», flip in the air, put it down
    if (op === 'move' && LA) {
      const pa = LA.map.get(moving); const pb = LB.map.get(moving);
      const before = b.before; const after = b.after; const tile = tileOf(moving, B);
      const ask = this.phase === 'ask';
      const cross = clamp01(0.32 + 0.46 * (Math.abs(pa.x) / (Math.abs(pa.x) + Math.abs(pb.x) || 1)));
      let tx = pa.x; let ty = top; let sx = 1; let label = termText(before, { first: true }); let rot = rad; let sign = before.c >= 0 ? '+' : '';
      // 3.23: he bends a little before he lifts (anticipation), unless calm
      const walkTo = sub(u, 0, 0.16); const lift = calm ? ease(sub(u, 0.16, 0.3)) : anticipate(sub(u, 0.16, 0.3), 0.06); const carry = ease(sub(u, 0.3, 0.78)); const land = ease(sub(u, 0.8, 0.92)); const leave = sub(u, 0.92, 1);
      if (ask) ty = top - (8 + Math.sin(t * 4) * 6) * k;
      const up = lift * (1 - land);
      if (u > 0.16) tx = lerp(pa.x, pb.x, carry);
      if (u >= cross) { label = termText(after, { first: true }); sign = after.c >= 0 ? '+' : ''; }
      if (u > 0.95) { label = restLabel(LB, moving, B); sign = ''; }
      const flip = sub(u, cross - 0.035, cross + 0.035);
      if (flip > 0 && flip < 1) sx = Math.abs(Math.cos(flip * Math.PI));
      if (!this.popped && u >= cross) { this.popped = true; this.d.sound?.('pop'); }
      // the slip: on the tilted beam his feet go, the tile wobbles, he gets it back
      let slipX = 0; let slipRot = 0;
      if (b.surprise === 'slip' && !calm) {
        const sv = sub(u, 0.44, 0.64);
        slipX = -Math.sign(pb.x - pa.x) * bump(sv) * 34 * k; slipRot = -Math.sign(pb.x - pa.x) * bump(sv) * 0.55;
        if (sv > 0 && sv < 1) rot = rad + Math.sin(t * 18) * 0.25 * bump(sv);
      }
      // the carrier
      const cxNow = u <= 0.16 ? lerp(idleX, pa.x - Math.sign(pa.x || 1) * 0, walkTo) : u < 0.92 ? tx + slipX : lerp(pb.x, idleX, leave);
      const face = u <= 0.16 ? Math.sign(pa.x - idleX) || 1 : u < 0.92 ? Math.sign(pb.x - pa.x) || 1 : Math.sign(idleX - pb.x) || 1;
      carrier = { bx: ask ? idleX : cxNow, pose: ask ? 'point' : carrying ? (slipRot && Math.abs(slipRot) > 0.05 ? 'slip' : 'carry') : u < 0.16 || u > 0.92 ? 'walk' : 'stand', face: ask ? Math.sign(pa.x - idleX) || 1 : face, walk: !ask && (u < 0.16 || (u > 0.3 && u < 0.78) || u > 0.92), rot: slipRot };
      carried = { tile, label, sign, tx: tx + (u > 0.16 && u < 0.92 ? slipX : 0), ty, up, sx, rot: lerp(rot, rot - rad * 0.8, up), cross, u, flip, thud: calm ? 0 : sub(u, 0.91, 1) };
      if (ask) carried = { tile, label, sign, tx, ty, up: 0, sx: 1, rot, glow: '#ffcc33', ask: true };
    }
    // ---- the second helper at the far end: holds on when the beam tilts
    const endX = rtl ? beamHalf * 0.93 : -beamHalf * 0.93;
    const endUp = (tilt < 0) === (endX > 0); // this end rises
    const hang = !calm && Math.abs(tilt) > 9 && endUp;
    const e = toWorld(endX, -beamT / 2);
    if (hang) {
      const swing = Math.sin(t * 5) * 0.18;
      drawHelper(ctx, e.x + 2 * k, e.y + helperH * 0.98, helperH, { pose: 'hang', t, face: endX > 0 ? -1 : 1, color: HELPER_COLORS[1], rot: swing });
    } else {
      const pose = op === 'done' ? 'cheer' : op === 'merge' && u < 0.9 ? 'clap' : Math.abs(tilt) > 4 ? 'balance' : 'stand';
      drawHelper(ctx, e.x, e.y, helperH, { pose, t: t + 1.3, face: endX > 0 ? -1 : 1, color: HELPER_COLORS[1] });
    }
    // ---- the carrier (on the beam)
    const intoView = op === 'show' ? ease(sub(u, 0.3, 0.8)) : 1;
    if (intoView > 0) {
      const p = toWorld(carrier.bx, -beamT / 2);
      const pose = op === 'done' ? 'cheer' : op === 'merge' ? 'clap' : op === 'divide' || op === 'scale' ? 'point' : carrier.pose;
      ctx.save(); ctx.globalAlpha = intoView;
      drawHelper(ctx, p.x, p.y + (1 - intoView) * 40 * k, helperH, { pose, t, face: carrier.face, color: HELPER_COLORS[0], walk: carrier.walk, rot: carrier.rot });
      ctx.restore();
      if (op !== 'move' || this.phase === 'ask') this.focus = this.focus || p;
    }
    // ---- the carried tile, on top of everything
    if (carried) {
      // on the beam, or held up over his head (straight up, whatever the beam does)
      const rest = toWorld(carried.tx, carried.ty); const feet = toWorld(carried.tx, -beamT / 2);
      const head = { x: feet.x, y: feet.y - helperH * 1.12 - th * 0.5 };
      const p = { x: lerp(rest.x, head.x, carried.up), y: lerp(rest.y, head.y, carried.up) };
      // 3.23: it lands with a squash and a puff of dust
      const thud = carried.thud > 0 && carried.thud < 1 ? squash(0.45 * landing(carried.thud)) : null;
      if (thud) this.dust(ctx, p.x, p.y + th * 0.5, carried.thud, th);
      const w = drawTile(carried.tile, carried.label, p.x, p.y, { sign: carried.sign, sx: carried.sx, rot: carried.rot, wx: thud?.sx, wy: thud?.sy, glow: carried.glow || (carried.flip > 0 && carried.flip < 1 ? '#ff6b6b' : null) });
      if (!carried.ask && carried.u >= carried.cross && carried.u < carried.cross + 0.18) {
        const v = sub(carried.u, carried.cross, carried.cross + 0.18);
        ctx.save(); ctx.strokeStyle = `rgba(210,59,59,${1 - v})`; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.arc(p.x, p.y, th * (0.6 + v * 1.1), 0, TAU); ctx.stroke(); ctx.restore();
        this.sparkles(ctx, p.x, p.y, v, 10, th * 0.9);
      }
      if (carried.ask) this.askBadge(ctx, p.x, p.y - th * 1.4);
      hit(moving, p, w);
      this.focus = p;
    }
    // ---- divide / scale badges over each side
    if ((op === 'divide' || op === 'scale') && u < 0.95) {
      const kk = b.k < 0 ? `(سالب ${this.num(-b.k)})` : this.num(b.k); const tag = op === 'divide' ? `÷ ${kk}` : `× ${kk}`;
      for (const s of [-1, 1]) {
        const p = toWorld(s * beamHalf * 0.5, top - th * 2.2);
        ctx.save(); ctx.globalAlpha = bump(sub(u, 0, 0.95)) ** 0.4;
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = 3 * k; const bw = (b.k < 0 ? 160 : 100) * k; this.rrect(ctx, p.x - bw / 2, p.y - 26 * k, bw, 52 * k, 26 * k); ctx.fill(); ctx.stroke();
        this.words(ctx, tag, p.x, p.y, fs * (b.k < 0 ? 0.42 : 0.62), '#d23b3b', { weight: 900 });
        ctx.restore();
      }
    }
    if (op === 'done') this.confetti(ctx, u);
    // ---- the screen's readout (like the video): tilt and balance
    this.hud(ctx, tilt);
  }

  /** 3.23: a small puff of dust where a tile lands (v 0..1 through the landing). */
  dust(ctx, x, y, v, size) {
    const a = (1 - v) * 0.5; if (a <= 0.01) return;
    ctx.save(); ctx.fillStyle = `rgba(160,140,110,${a})`;
    for (const d of [-1, 1]) for (let i = 0; i < 3; i += 1) {
      const r = size * (0.12 + i * 0.05) * (0.6 + v);
      ctx.beginPath(); ctx.arc(x + d * size * (0.5 + i * 0.35) * (0.4 + v), y - r * 0.4 - i * size * 0.04 * v, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  hud(ctx, tilt) {
    const k = this.k;
    const ok = Math.abs(tilt) < 0.8;
    const status = ok ? 'متوازن' : 'غير متوازن';
    const x = this.cw / 2; const y = 26 * k;
    // 3.23: while it leans, the readout pulses (the reel's «غير متوازن» that throbs)
    const pulse = ok || this.calm() ? 1 : 1 + 0.06 * Math.max(0, Math.sin(this.t * 9));
    ctx.save(); ctx.translate(x, y); ctx.scale(pulse, pulse); ctx.translate(-x, -y);
    ctx.save();
    ctx.font = `900 ${Math.round(19 * k)}px ${FONT}`; ctx.direction = 'rtl';
    const w = ctx.measureText(status).width + 54 * k;
    ctx.fillStyle = ok ? 'rgba(35,147,90,0.13)' : 'rgba(210,59,59,0.13)'; this.rrect(ctx, x - w / 2, y - 17 * k, w, 34 * k, 17 * k); ctx.fill();
    const blink = ok || Math.sin(this.t * 10) > -0.3;
    ctx.fillStyle = ok ? '#23935a' : '#d23b3b'; if (blink) { ctx.beginPath(); ctx.arc(x + w / 2 - 18 * k, y, 6 * k, 0, TAU); ctx.fill(); }
    ctx.restore();
    this.words(ctx, `${ok ? '✓' : '⚠'} ${status}`, x - 6 * k, y + 1, 19 * k, ok ? '#1d7a4b' : '#b02a2a', { weight: 900 });
    ctx.restore();
    const deg = ok ? 0 : Math.round(-tilt * 10) / 10;
    const s = `${deg > 0 ? '+' : deg < 0 ? '−' : ''}${this.num(Math.abs(deg))}°`;
    const side = this.dir === 'rtl' ? 26 * k : this.cw - 26 * k;
    this.words(ctx, 'الميل', side + (this.dir === 'rtl' ? 0 : 0), y - 1, 15 * k, '#5b6f8f', { weight: 700, align: this.dir === 'rtl' ? 'left' : 'right' });
    ctx.save(); ctx.font = `800 ${Math.round(17 * k)}px Consolas, 'Cascadia Mono', ${FONT}`; ctx.fillStyle = ok ? '#36507a' : '#b02a2a'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr';
    ctx.textAlign = this.dir === 'rtl' ? 'left' : 'right';
    ctx.fillText(s, side + (this.dir === 'rtl' ? 44 * k : -44 * k), y); ctx.restore();
  }

  // ------------------------------------------------------------------ fractions: khubz

  bread(ctx, cx, cy, R, seed = 3) {
    const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    g.addColorStop(0, '#f6d9a0'); g.addColorStop(0.7, '#e3b267'); g.addColorStop(1, '#b97a35');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8a5524'; ctx.lineWidth = 3 * this.k; ctx.stroke();
    const r = rnd(seed); ctx.fillStyle = 'rgba(120,64,20,0.45)';
    for (let i = 0; i < 26; i += 1) { const a = r() * TAU; const d = Math.sqrt(r()) * R * 0.85; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, (2 + r() * 5) * this.k, (1.5 + r() * 3) * this.k, r() * 3, 0, TAU); ctx.fill(); }
  }

  wedge(ctx, cx, cy, R, a0, a1, fill, stroke) {
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3 * this.k; ctx.stroke(); }
  }

  drawFraction(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const B = b.state;
    const d = B.d; const two = B.b > 0;
    const R = two ? Math.min(ch * 0.17, cw * 0.12) : Math.min(ch * 0.27, cw * 0.2);
    const groundY = ch * (two ? 0.92 : 0.86);
    this.ground(ctx, groundY);
    const rtlS = this.dir === 'rtl' ? 1 : -1;
    const c1 = two ? { x: cw * (0.5 + 0.24 * rtlS), y: ch * 0.36 } : { x: cw * 0.6, y: ch * 0.46 };
    const c2 = { x: cw * (0.5 - 0.24 * rtlS), y: ch * 0.36 };
    const plate = { x: cw * 0.5, y: ch * 0.66 };
    const slice = TAU / d; const a0 = -Math.PI / 2;
    const intro = b.op === 'show' ? backOut(sub(u, 0, 0.5)) : 1;
    const cutsNow = b.op === 'cut' ? d * sub(u, 0.1, 0.9) : B.cuts;
    const takenNow = b.op === 'share' ? B.taken * sub(u, 0.1, 0.8) : B.taken;
    const addNow = b.op === 'add' ? B.added * sub(u, 0.1, 0.8) : B.added;
    const combine = b.op === 'combine' ? ease(sub(u, 0.05, 0.85)) : B.combined;
    const GOLD = 'rgba(255,196,77,0.97)'; const GREEN = 'rgba(120,200,140,0.97)';
    // the plate for the sum
    if (two && (B.combined || b.op === 'combine')) {
      ctx.save(); ctx.globalAlpha = b.op === 'combine' ? sub(u, 0, 0.2) : 1;
      ctx.fillStyle = '#f4f7fb'; ctx.strokeStyle = '#9fb0c4'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.ellipse(plate.x, plate.y, R * 1.3, R * 1.18, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.setLineDash([6 * k, 6 * k]); ctx.beginPath(); ctx.arc(plate.x, plate.y, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < d; i += 1) { const a = a0 + i * slice; ctx.beginPath(); ctx.moveTo(plate.x, plate.y); ctx.lineTo(plate.x + Math.cos(a) * R, plate.y + Math.sin(a) * R); ctx.stroke(); }
      ctx.restore();
    }
    /** One loaf: cut lines, and its first `taken` slices pulled out and coloured (or flying to the plate). */
    const loaf = (c, taken, color, seed, plateFrom) => {
      if (intro <= 0) return;
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(intro, intro); ctx.translate(-c.x, -c.y);
      this.bread(ctx, c.x, c.y, R, seed);
      ctx.strokeStyle = '#7a4518'; ctx.lineWidth = 3 * k; ctx.lineCap = 'round';
      const cn = c === c1 ? cutsNow : B.cuts;
      for (let i = 0; i < Math.ceil(cn - 1e-6); i += 1) { const f = Math.min(1, cn - i); const a = a0 + i * slice; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + Math.cos(a) * R * f, c.y + Math.sin(a) * R * f); ctx.stroke(); }
      ctx.restore();
      for (let i = 0; i < Math.ceil(taken - 1e-6); i += 1) {
        const v = ease(clamp01(taken - i)); const mid = a0 + (i + 0.5) * slice;
        let x = c.x + Math.cos(mid) * R * 0.32 * v; let y = c.y + Math.sin(mid) * R * 0.32 * v; let a = a0 + i * slice;
        // the hole it leaves
        this.wedge(ctx, c.x, c.y, R, a, a + slice, `rgba(240,244,250,${0.9 * v})`, null);
        if (plateFrom !== null && combine > 0) {
          const j = plateFrom + i; const pc = j >= d ? { x: plate.x + R * 2.7 * rtlS * -1, y: plate.y } : plate;
          const w = combine; x = lerp(x, pc.x, w); y = lerp(y, pc.y, w) - bump(w) * R * 0.6; a = lerp(a, a0 + (j % d) * slice, w);
        }
        this.wedge(ctx, x, y, R, a, a + slice, color, '#7a4518');
        if (!two || combine <= 0) { const m = a + slice / 2; this.words(ctx, this.num(i + 1), x + Math.cos(m) * R * 0.62, y + Math.sin(m) * R * 0.62, 24 * k, '#7a4518', { weight: 900, halo: true }); }
      }
    };
    loaf(c1, takenNow, GOLD, 5, two ? 0 : null);
    if (two && (B.cuts || b.op === 'add')) loaf(c2, addNow, GREEN, 9, B.a);
    if (two && B.combined && B.a + B.b > d && combine >= 1) this.words(ctx, `${this.num(1)} + ${this.num(B.a + B.b - d)}/${this.num(d)}`, plate.x, plate.y + R * 1.45, 22 * k, '#173257');
    // the helper with the knife, then sharing
    const hx = this.dir === 'rtl' ? cw * 0.1 : cw * 0.9; const hh = two ? R * 1.3 : R * 0.95;
    const pose = b.op === 'cut' && u < 0.95 ? 'cut' : b.op === 'share' || b.op === 'add' ? 'give' : b.op === 'done' || b.op === 'combine' ? 'cheer' : 'stand';
    const hands = drawHelper(ctx, hx, groundY, hh, { pose, t, face: this.dir === 'rtl' ? 1 : -1, color: HELPER_COLORS[0] });
    if (pose === 'cut') { ctx.save(); ctx.translate(hands.handR.x, hands.handR.y); ctx.rotate(-0.6 + Math.sin(t * 10) * 0.4); ctx.fillStyle = '#c9d3df'; ctx.strokeStyle = '#6b7a8c'; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26 * k, -4 * k); ctx.lineTo(26 * k, 2 * k); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#5a3b26'; ctx.fillRect(-10 * k, -3 * k, 10 * k, 6 * k); ctx.restore(); }
    if (b.surprise === 'crumbs' && !this.calm() && u > 0.75) { const v = sub(u, 0.75, 1); ctx.fillStyle = '#b97a35'; for (let i = 0; i < 7; i += 1) { ctx.beginPath(); ctx.arc(hands.head.x + (i - 3) * 5 * k, hands.head.y + 14 * k + v * 60 * k * (0.6 + (i % 3) * 0.3), 2.2 * k, 0, TAU); ctx.fill(); } }
    this.focus = { x: c1.x, y: c1.y };
    // the fraction, big
    const fsz = 54 * k;
    const lx = two ? cw * 0.5 : cw * 0.25; const ly = two ? ch * 0.13 : ch * 0.42;
    if (B.taken || b.op === 'share') {
      const show = two ? (B.combined ? `${B.a}/${d} + ${B.b}/${d} = ${B.a + B.b}/${d}` : B.added ? `${B.a}/${d} + ${B.b}/${d}` : `${B.a}/${d}`) : `${B.a}/${d}`;
      ctx.save(); ctx.globalAlpha = b.op === 'share' ? sub(u, 0.6, 0.9) : 1;
      if (!two) this.words(ctx, `${this.num(B.taken)} من ${this.num(d)}`, lx, ly - fsz * 1.5, 26 * k, '#5b6f8f');
      this.maths(ctx, show, lx, ly, two ? fsz * 0.9 : fsz * 1.2, '#9a4d00');
      ctx.restore();
    } else if (B.cuts) {
      ctx.save(); ctx.globalAlpha = b.op === 'cut' ? sub(u, 0.7, 1) : 1;
      this.words(ctx, 'كل قطعة', lx, ly - fsz * 1.4, 24 * k, '#5b6f8f');
      this.maths(ctx, `1/${d}`, lx, ly, fsz * 1.1, '#7a4518');
      ctx.restore();
    }
    if (b.op === 'done') this.confetti(ctx, u);
  }

  // ------------------------------------------------------------------ multiplication: dates

  date(ctx, x, y, r, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    const g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#9b5a2a'); g.addColorStop(1, '#4a230f');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.62, r, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,190,0.45)'; ctx.beginPath(); ctx.ellipse(-r * 0.18, -r * 0.35, r * 0.14, r * 0.32, -0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d9b26a'; ctx.beginPath(); ctx.ellipse(0, -r * 0.95, r * 0.22, r * 0.12, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawArray(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const A = this.from || { ...b.state, filled: 0, rotated: 0, total: 0 }; const B = b.state;
    const rot = b.op === 'turn' ? ease(sub(u, 0.1, 0.8)) : B.rotated;
    const rows = B.rows; const cols = B.cols;
    // sized so the tray still fits while it turns (its diagonal)
    const cell = Math.min((cw * 0.5) / Math.max(rows, cols), (ch * 0.7) / Math.hypot(rows + 0.9, cols + 0.9), 64 * k);
    const cx = cw * 0.52; const cy = ch * 0.57;
    const w = cols * cell; const h = rows * cell;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-rot * Math.PI / 2);
    // the tray (a woven sahn)
    const tw = w + cell * 0.9; const thh = h + cell * 0.9;
    ctx.fillStyle = '#e9c98f'; ctx.strokeStyle = '#a8763a'; ctx.lineWidth = 4 * k; this.rrect(ctx, -tw / 2, -thh / 2, tw, thh, cell * 0.4); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(168,118,58,0.35)'; ctx.lineWidth = 2 * k;
    for (let i = 1; i < 9; i += 1) { ctx.beginPath(); ctx.moveTo(-tw / 2 + (tw * i) / 9, -thh / 2 + 6 * k); ctx.lineTo(-tw / 2 + (tw * i) / 9 - 10 * k, thh / 2 - 6 * k); ctx.stroke(); }
    const filledNow = b.op === 'row' ? A.filled + sub(u, 0, 0.85) : B.filled;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const order = r + c / cols; // a row fills from its first date (reading side)
        const v = clamp01((filledNow - order) * cols / Math.max(1, cols * 0.35));
        if (v <= 0) continue;
        const colX = this.dir === 'rtl' ? w / 2 - (c + 0.5) * cell : -w / 2 + (c + 0.5) * cell;
        let x = colX; let y = -h / 2 + (r + 0.5) * cell - (1 - backOut(v)) * cell * 2.5;
        let rr = 0;
        if (b.surprise === 'roll' && r === 1 && c === cols - 1 && b.op === 'row' && !this.calm()) {
          const s = sub(u, 0.35, 0.95); const away = bump(s);
          x += (this.dir === 'rtl' ? -1 : 1) * away * cell * 3.2; rr = s * TAU * 2;
          y += 0;
        }
        this.date(ctx, x, y, cell * 0.36, rr + Math.sin(t * 2 + r + c) * 0.04);
      }
    }
    ctx.restore();
    // skip counting beside each row (not while the tray turns)
    if (rot < 0.02) {
      for (let r = 0; r < Math.floor(filledNow + 1e-6); r += 1) {
        const y = cy - h / 2 + (r + 0.5) * cell;
        const x = this.dir === 'rtl' ? cx - tw / 2 - 40 * k : cx + tw / 2 + 40 * k;
        this.words(ctx, this.num((r + 1) * cols), x, y, 28 * k, '#9a4d00', { weight: 900 });
      }
    }
    // labels: rows × cols
    const fs = 46 * k;
    if (B.total || b.op === 'total') {
      ctx.save(); ctx.globalAlpha = b.op === 'total' ? sub(u, 0.1, 0.6) : 1;
      const txt = rot > 0.5 ? `${cols} × ${rows} = ${rows * cols}` : `${rows} × ${cols} = ${rows * cols}`;
      this.maths(ctx, txt.replace(/\d+/g, (m) => m), cw / 2, ch * 0.08 + fs * 0.5, fs, '#173257');
      ctx.restore();
    }
    // helper
    const hx = this.dir === 'rtl' ? cw * 0.88 : cw * 0.12;
    drawHelper(ctx, hx, ch * 0.9, cell * 2.1, { pose: b.op === 'turn' || b.op === 'total' ? 'cheer' : b.op === 'row' ? 'give' : 'stand', t, face: this.dir === 'rtl' ? -1 : 1, color: HELPER_COLORS[2] });
    this.focus = { x: cx, y: cy - h / 2 + (Math.max(0, Math.floor(filledNow) - 0.5)) * cell };
  }

  // ------------------------------------------------------------------ the number line

  drawLine(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const B = b.state;
    const min = B.min; const max = B.max; const span = max - min;
    const y = ch * 0.68; const x0 = cw * 0.06; const x1 = cw * 0.94;
    const X = (v) => lerp(x0, x1, (v - min) / span);
    // cold below zero
    ctx.fillStyle = 'rgba(120,180,255,0.12)'; ctx.fillRect(x0 - 10 * k, y - ch * 0.5, X(0) - x0 + 10 * k, ch * 0.5 + 40 * k);
    this.words(ctx, 'تحت الصفر', (x0 + X(0)) / 2, y - ch * 0.46, 18 * k, 'rgba(47,111,209,0.6)');
    ctx.strokeStyle = '#173257'; ctx.lineWidth = 4 * k; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0 - 18 * k, y); ctx.lineTo(x1 + 18 * k, y); ctx.stroke();
    for (const [xx, dirn] of [[x0 - 18 * k, -1], [x1 + 18 * k, 1]]) { ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx - dirn * 12 * k, y - 8 * k); ctx.moveTo(xx, y); ctx.lineTo(xx - dirn * 12 * k, y + 8 * k); ctx.stroke(); }
    const fs = Math.min(30 * k, (x1 - x0) / span * 0.55);
    for (let v = min; v <= max; v += 1) {
      const x = X(v);
      ctx.lineWidth = v === 0 ? 4 * k : 2.5 * k;
      ctx.beginPath(); ctx.moveTo(x, y - (v === 0 ? 14 : 9) * k); ctx.lineTo(x, y + (v === 0 ? 14 : 9) * k); ctx.stroke();
      this.maths(ctx, String(v), x, y + 34 * k, v === 0 ? fs * 1.15 : fs, v === 0 ? '#d23b3b' : v < 0 ? '#2f6fd1' : '#173257');
    }
    // the trail of hops already done
    const unitW = (x1 - x0) / span;
    const arcs = [...(this.from?.trail || [])];
    const drawArc = (a, c, prog, color) => {
      const n = Math.abs(c - a); const dirn = Math.sign(c - a);
      ctx.strokeStyle = color; ctx.lineWidth = 3 * k;
      for (let i = 0; i < n; i += 1) {
        const f = clamp01(prog * n - i); if (f <= 0) break;
        const xa = X(a + dirn * i); const xb = X(a + dirn * (i + 1));
        ctx.beginPath();
        for (let s = 0; s <= 12 * f; s += 1) { const q = s / 12; const px = lerp(xa, xb, q); const py = y - 6 * k - Math.sin(q * Math.PI) * unitW * 0.55; if (s) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.stroke();
      }
      if (prog >= 1) this.maths(ctx, `${c > a ? '+' : '-'}${n}`, (X(a) + X(c)) / 2, y - unitW * 0.55 - 34 * k, 30 * k, color);
    };
    arcs.forEach(([a, c], i) => drawArc(a, c, 1, i % 2 ? '#8e44ad' : '#d57d16'));
    // the hopper
    let pos = B.pos; let hopY = 0; let pose = 'stand'; let face = 1;
    if (b.op === 'hop') {
      const n = Math.abs(b.to - b.from); const dirn = Math.sign(b.to - b.from); face = dirn;
      const prog = sub(u, 0.05, 0.92); const hopsDone = prog * n; const i = Math.min(n - 1, Math.floor(hopsDone)); const f = hopsDone - i;
      pos = b.from + dirn * (i + ease(f)); hopY = Math.sin(clamp01(f) * Math.PI) * unitW * 0.5;
      if (prog >= 1) { pos = b.to; hopY = 0; }
      drawArc(b.from, b.to, prog, arcs.length % 2 ? '#8e44ad' : '#d57d16');
      pose = hopY > 2 ? 'cheer' : 'stand';
      if (b.surprise === 'cold' && pos < 0) pose = hopY > 2 ? 'cheer' : 'cold';
    } else if (b.op === 'show') { pos = B.pos; hopY = (1 - backOut(sub(u, 0, 0.6))) * ch * 0.4; } else if (b.op === 'done') { pose = 'cheer'; hopY = Math.abs(Math.sin(u * Math.PI * 3)) * 12 * k; }
    const cold = pos < 0 && this.scene.beats.some((x) => x.surprise === 'cold');
    if (cold && pose === 'stand') pose = 'cold';
    const hh = Math.min(unitW * 1.6, 110 * k);
    drawHelper(ctx, X(pos), y - 4 * k - hopY, hh, { pose, t, face, color: HELPER_COLORS[0] });
    if (cold && !this.calm()) { ctx.fillStyle = 'rgba(160,200,255,0.9)'; const r = rnd(4); for (let i = 0; i < 12; i += 1) { const sx = X(pos) + (r() - 0.5) * hh * 1.4; const sy = (y - hh * 1.3) + ((t * 30 * (0.5 + r()) + r() * 200) % (hh * 1.4)); ctx.beginPath(); ctx.arc(sx, sy, 2.4 * k, 0, TAU); ctx.fill(); } }
    this.focus = { x: X(pos), y: y - hh * 0.6 };
    if (b.op === 'done') {
      const steps = this.scene.beats.filter((x) => x.op === 'hop');
      const expr = [String(steps[0]?.from ?? B.pos), ...steps.map((s) => `${s.to > s.from ? '+' : '-'} ${Math.abs(s.to - s.from)}`)].join(' ');
      ctx.save(); ctx.globalAlpha = sub(u, 0, 0.4); this.maths(ctx, `${expr} = ${B.pos}`, cw / 2, ch * 0.13, 48 * k, '#173257'); ctx.restore();
    }
  }

  // ------------------------------------------------------------------ place value: bundles of sticks

  stick(ctx, x, y, len, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 7 * this.k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, -len / 2); ctx.lineTo(0, len / 2); ctx.stroke();
    ctx.strokeStyle = '#d6a15e'; ctx.lineWidth = 4 * this.k; ctx.beginPath(); ctx.moveTo(0, -len / 2); ctx.lineTo(0, len / 2); ctx.stroke();
    ctx.restore();
  }
  bundle(ctx, x, y, len, s = 1) {
    const k = this.k * s;
    for (let i = 0; i < 10; i += 1) this.stick(ctx, x + (i - 4.5) * 3.6 * k, y, len, (i - 4.5) * 0.015);
    ctx.fillStyle = '#d23b3b'; ctx.fillRect(x - 21 * k, y - 5 * k, 42 * k, 10 * k);
    ctx.fillStyle = '#ffd34d'; ctx.fillRect(x - 21 * k, y - 1.5 * k, 42 * k, 3 * k);
  }

  drawPlace(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const A = this.from || { ...b.state, h: 0, t: 0, o: 0, tie: 0 }; const B = b.state;
    const top = ch * 0.3; const bottom = ch * 0.95;
    const hasH = B.n >= 100;
    const colsN = hasH ? 3 : 2; const colW = (cw * 0.86) / colsN; const left = cw * 0.07;
    // columns in the book's order: ones on the right (rtl)
    const names = hasH ? ['مئات', 'عشرات', 'آحاد'] : ['عشرات', 'آحاد'];
    const keys = hasH ? ['h', 't', 'o'] : ['t', 'o'];
    const order = this.dir === 'rtl' ? [0, 1, 2] : [2, 1, 0];
    const colors = { h: '#2f6fd1', t: '#d23b3b', o: '#23935a' };
    const colX = {};
    keys.forEach((key, i) => {
      const slot = this.dir === 'rtl' ? i : colsN - 1 - i;
      const x = left + slot * colW;
      colX[key] = x + colW / 2;
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.strokeStyle = 'rgba(23,50,87,0.18)'; ctx.lineWidth = 2 * k; this.rrect(ctx, x + 6 * k, top, colW - 12 * k, bottom - top, 16 * k); ctx.fill(); ctx.stroke();
      this.words(ctx, names[i], x + colW / 2, top + 24 * k, 24 * k, colors[key], { weight: 900 });
    });
    void order;
    // the number on top, each digit in its column's colour
    const digitsOf = String(B.n).padStart(hasH ? 3 : 2, '0').split('');
    keys.forEach((key, i) => { this.maths(ctx, digitsOf[i], colX[key], ch * 0.1, 56 * k, colors[key]); });
    const len = Math.min(70 * k, (bottom - top) * 0.22);
    // ones: loose sticks
    const oNow = b.op === 'ones' ? B.o * sub(u, 0.05, 0.85) : B.o;
    for (let i = 0; i < Math.ceil(oNow - 1e-6); i += 1) { const v = clamp01(oNow - i); const x = colX.o + ((i % 5) - 2) * 18 * k; const y = top + 80 * k + Math.floor(i / 5) * (len + 14 * k) + len / 2; this.stick(ctx, x, y - (1 - backOut(v)) * 80 * k, len); }
    // tens: bundles
    const tNow = b.op === 'tens' ? B.t * sub(u, 0.05, 0.85) : B.t;
    for (let i = 0; i < Math.ceil(tNow - 1e-6); i += 1) { const v = clamp01(tNow - i); const x = colX.t + ((i % 3) - 1) * 54 * k; const y = top + 80 * k + Math.floor(i / 3) * (len + 12 * k) + len / 2; ctx.save(); ctx.globalAlpha = v; this.bundle(ctx, x, y - (1 - backOut(v)) * 80 * k, len); ctx.restore(); }
    // hundreds: ten bundles tied in a big block
    if (hasH) {
      const hNow = b.op === 'hundreds' ? B.h * sub(u, 0.05, 0.85) : B.h;
      for (let i = 0; i < Math.ceil(hNow - 1e-6); i += 1) {
        const bw = Math.min(120 * k, colW * 0.8); const per = Math.max(1, Math.floor((colW - 16 * k) / (bw + 10 * k))); const s = bw / (120 * k);
        const v = clamp01(hNow - i); const x = colX.h + ((i % per) - (per - 1) / 2) * (bw + 10 * k); const y = top + 90 * k + Math.floor(i / per) * (len * 0.8 + 18 * k) + len * 0.4;
        ctx.save(); ctx.globalAlpha = v; ctx.translate(0, -(1 - backOut(v)) * 80 * k);
        for (let j = 0; j < 5; j += 1) this.bundle(ctx, x + (j - 2) * 22 * k * s, y, len * 0.8, 0.5);
        ctx.strokeStyle = '#2f6fd1'; ctx.lineWidth = 3 * k; this.rrect(ctx, x - bw / 2, y - len * 0.45, bw, len * 0.9, 8 * k); ctx.stroke();
        ctx.restore();
      }
    }
    // the tying: ten loose sticks gather and a ribbon goes round them
    if (b.op === 'tie' || (b.op === 'show' && false)) {
      const g = ease(sub(u, 0.05, 0.55)); const tie = sub(u, 0.55, 0.8);
      const cx = cw / 2 - 60 * k * (this.dir === 'rtl' ? 1 : -1); const cy = ch * 0.6;
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.strokeStyle = 'rgba(154,77,0,0.35)'; ctx.lineWidth = 2 * k; ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 18 * k;
      this.rrect(ctx, cw / 2 - 220 * k, cy - len * 1.15, 440 * k, len * 2.75, 22 * k); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke(); ctx.restore();
      for (let i = 0; i < 10; i += 1) { const sx = cx + (i - 4.5) * lerp(26, 3.6, g) * k; this.stick(ctx, sx, cy, len * 1.2, (i - 4.5) * 0.015 * g + (1 - g) * Math.sin(i * 7) * 0.3); }
      if (tie > 0) { ctx.fillStyle = '#d23b3b'; ctx.fillRect(cx - 21 * k, cy - 5 * k, 42 * k * tie, 10 * k); }
      if (b.surprise === 'snap' && !this.calm() && u > 0.8) this.sparkles(ctx, cx, cy, sub(u, 0.8, 1), 8, 40 * k);
      this.words(ctx, `${this.num(10)} = ${this.num(1)} حزمة`, cx, cy + len * 0.95, 22 * k, '#9a4d00');
      const hands = drawHelper(ctx, cx + 170 * k * (this.dir === 'rtl' ? 1 : -1), cy + len * 1.05, len * 1.5, { pose: 'clap', t, face: this.dir === 'rtl' ? -1 : 1, color: HELPER_COLORS[1] });
      void hands; this.focus = { x: cx, y: cy };
    } else this.focus = { x: colX[{ ones: 'o', tens: 't', hundreds: 'h' }[b.op] || 'o'] || cw / 2, y: top + 100 * k };
    if (b.op === 'done') { ctx.save(); ctx.globalAlpha = sub(u, 0, 0.4); const parts = [B.h * 100, B.t * 10, B.o].filter(Boolean).join(' + '); this.maths(ctx, `${B.n} = ${parts}`, cw / 2, ch * 0.205, 30 * k, '#173257'); ctx.restore(); this.confetti(ctx, u); }
  }

  // ------------------------------------------------------------------ percent: a dallah fills a glass

  dallah(ctx, x, y, s, tilt) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(s, s);
    const gold = ctx.createLinearGradient(-30, 0, 30, 0); gold.addColorStop(0, '#9c7424'); gold.addColorStop(0.5, '#f2d17a'); gold.addColorStop(1, '#9c7424');
    ctx.fillStyle = gold; ctx.strokeStyle = '#6f5113'; ctx.lineWidth = 2;
    // body
    ctx.beginPath(); ctx.moveTo(-26, 30); ctx.quadraticCurveTo(-34, 0, -14, -14); ctx.lineTo(-10, -30); ctx.lineTo(10, -30); ctx.lineTo(14, -14); ctx.quadraticCurveTo(34, 0, 26, 30); ctx.closePath(); ctx.fill(); ctx.stroke();
    // lid and finial
    ctx.beginPath(); ctx.moveTo(-12, -30); ctx.quadraticCurveTo(0, -46, 12, -30); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -48, 4, 0, TAU); ctx.fill(); ctx.stroke();
    // the long spout (the Omani beak)
    ctx.beginPath(); ctx.moveTo(-18, 6); ctx.quadraticCurveTo(-46, -2, -58, -28); ctx.lineTo(-52, -30); ctx.quadraticCurveTo(-40, -8, -16, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    // handle
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(14, -18); ctx.quadraticCurveTo(44, -8, 24, 22); ctx.stroke();
    ctx.restore();
    return { x: x + Math.cos(tilt) * -58 * s - Math.sin(tilt) * -28 * s, y: y + Math.sin(tilt) * -58 * s + Math.cos(tilt) * -28 * s };
  }

  drawPercent(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const B = b.state;
    const gw = Math.min(170 * k, cw * 0.2); const gh = Math.min(ch * 0.62, 330 * k);
    const gx = cw * 0.42; const gy = ch * 0.9; // glass bottom centre
    const level = b.op === 'pour' ? B.level * ease(sub(u, 0.15, 0.9)) : B.level;
    this.ground(ctx, gy + 2 * k);
    // the drink (karak colour)
    const lh = gh * level; const wave = level > 0 && level < 1 && b.op === 'pour' && u < 0.95 ? Math.sin(t * 8) * 3 * k : 0;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(gx - gw / 2, gy - gh); ctx.lineTo(gx - gw * 0.42, gy); ctx.lineTo(gx + gw * 0.42, gy); ctx.lineTo(gx + gw / 2, gy - gh); ctx.closePath(); ctx.clip();
    const g = ctx.createLinearGradient(0, gy - lh, 0, gy); g.addColorStop(0, '#e2a35a'); g.addColorStop(1, '#a8652a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(gx - gw, gy); ctx.lineTo(gx - gw, gy - lh + wave); ctx.quadraticCurveTo(gx, gy - lh - wave * 2, gx + gw, gy - lh + wave); ctx.lineTo(gx + gw, gy); ctx.closePath(); ctx.fill();
    ctx.restore();
    // the glass
    ctx.strokeStyle = '#7f95b3'; ctx.lineWidth = 4 * k; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(gx - gw / 2, gy - gh - 6 * k); ctx.lineTo(gx - gw * 0.42, gy); ctx.lineTo(gx + gw * 0.42, gy); ctx.lineTo(gx + gw / 2, gy - gh - 6 * k); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 5 * k; ctx.beginPath(); ctx.moveTo(gx - gw * 0.36, gy - gh * 0.9); ctx.lineTo(gx - gw * 0.32, gy - gh * 0.2); ctx.stroke();
    // marks every 10 %
    for (let i = 1; i <= 10; i += 1) {
      const yy = gy - (gh * i) / 10; const xr = gx + lerp(gw * 0.42, gw / 2, i / 10);
      ctx.strokeStyle = '#36507a'; ctx.lineWidth = (i % 5 ? 2 : 3.5) * k; ctx.beginPath(); ctx.moveTo(xr - (i % 5 ? 12 : 22) * k, yy); ctx.lineTo(xr, yy); ctx.stroke();
      if (i % 2 === 0) this.words(ctx, `${this.num(i * 10)}٪`, xr + 34 * k, yy, 18 * k, '#36507a', { weight: 800 });
    }
    if (B.of) this.words(ctx, `المليان = ${this.num(B.of)}`, gx - gw * 0.55, gy - gh - 34 * k, 22 * k, '#9a4d00', { weight: 900 });
    // the dallah, tilted while it pours
    const pouring = b.op === 'pour' && u > 0.08 && u < 0.92;
    const tilt = b.op === 'pour' ? -0.9 * bump(sub(u, 0.0, 1)) ** 0.5 : 0;
    const lift = b.op === 'pour' ? ease(sub(u, 0, 0.12)) * (1 - ease(sub(u, 0.9, 1))) : 0;
    const dx = lerp(gx + gw * 1.25, gx + gw * 0.62, lift); const dy = lerp(gy - gh - 10 * k, gy - gh - 60 * k, lift);
    const spout = this.dallah(ctx, dx, dy, 1.25 * k, tilt);
    if (pouring) {
      ctx.strokeStyle = '#c9843f'; ctx.lineWidth = 5 * k; ctx.lineCap = 'round';
      const ex = Math.max(gx - gw * 0.3, Math.min(gx + gw * 0.3, spout.x)); ctx.beginPath(); ctx.moveTo(spout.x, spout.y); ctx.quadraticCurveTo(spout.x, (spout.y + gy - lh) / 2, ex, gy - lh); ctx.stroke();
      if (b.surprise === 'drip' && !this.calm()) { ctx.fillStyle = '#c9843f'; const dpy = spout.y + ((t * 220) % 70) * k; ctx.beginPath(); ctx.arc(spout.x + 14 * k, dpy, 3 * k, 0, TAU); ctx.fill(); }
    }
    drawHelper(ctx, dx + 80 * k, gy, 130 * k, { pose: b.op === 'pour' ? 'pour' : b.op === 'done' ? 'cheer' : 'stand', t, face: -1, color: HELPER_COLORS[1] });
    this.focus = { x: gx, y: gy - lh };
    // the level line and the answer
    if (level > 0) {
      const yy = gy - lh;
      ctx.setLineDash([8 * k, 6 * k]); ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(gx - gw * 0.95, yy); ctx.lineTo(gx - gw * 0.5, yy); ctx.stroke(); ctx.setLineDash([]);
      this.words(ctx, `${this.num(Math.round(level * 100))}٪`, gx - gw * 1.2, yy, 30 * k, '#d23b3b', { weight: 900 });
    }
    if (b.op === 'done') {
      ctx.save(); ctx.globalAlpha = sub(u, 0, 0.4);
      const txt = B.of ? `${this.num(B.p)}٪ من ${this.num(B.of)} = ${this.num((B.p * B.of) / 100)}` : `${this.num(B.p)}٪ = ${this.num(B.p)} من ${this.num(100)}`;
      this.words(ctx, txt, this.dir === 'rtl' ? cw * 0.2 : cw * 0.8, ch * 0.3, 34 * k, '#173257', { weight: 900, halo: true });
      ctx.restore();
      this.confetti(ctx, u);
    }
  }

  // ------------------------------------------------------------------ area: cut and move

  drawArea(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const B = b.state;
    const shape = B.shape; const bw = B.b; const hh = B.h;
    const slant = shape === 'parallelogram' ? Math.max(1, Math.round(hh * 0.5)) : 0;
    const unitsW = bw + (shape === 'triangle' ? bw : slant) + 1; const unitsH = hh + 1;
    const unit = Math.min((cw * 0.78) / unitsW, (ch * 0.62) / unitsH);
    const ox = cw / 2 - ((bw + (shape === 'triangle' ? 0 : slant)) * unit) / 2; const oy = ch * 0.8;
    const P = (x, y) => ({ x: ox + x * unit, y: oy - y * unit });
    // grid
    ctx.strokeStyle = 'rgba(47,111,209,0.16)'; ctx.lineWidth = 1.2 * k;
    for (let x = -1; x <= unitsW + 1; x += 1) { const a = P(x, -0.5); const c = P(x, hh + 0.6); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); }
    for (let y = 0; y <= hh + 0.5; y += 1) { const a = P(-1, y); const c = P(unitsW + 1, y); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); }
    const poly = (pts, fill, stroke, dash) => { ctx.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 4 * k; ctx.setLineDash(dash ? [10 * k, 8 * k] : []); ctx.stroke(); ctx.setLineDash([]); } };
    const intro = b.op === 'show' ? ease(sub(u, 0, 0.6)) : 1;
    ctx.save(); ctx.globalAlpha = intro;
    let focus = P(bw / 2, hh / 2);
    if (shape === 'rect') {
      poly([[0, 0], [bw, 0], [bw, hh], [0, hh]], 'rgba(47,111,209,0.10)', '#2f6fd1');
      const filled = b.op === 'fill' ? hh * sub(u, 0.05, 0.9) : B.filled;
      for (let r = 0; r < Math.ceil(filled - 1e-6); r += 1) for (let c = 0; c < bw; c += 1) {
        const v = clamp01((filled - r) * bw - c * 0.9); if (v <= 0) continue;
        const q = P(c + 0.08, r + 0.92); ctx.fillStyle = r % 2 ? 'rgba(255,196,77,0.85)' : 'rgba(255,170,60,0.85)';
        ctx.save(); ctx.globalAlpha = intro * v; this.rrect(ctx, q.x, q.y, unit * 0.84, unit * 0.84, 5 * k); ctx.fill(); ctx.restore();
      }
      focus = P(bw / 2, Math.min(hh, filled));
    } else if (shape === 'parallelogram') {
      const cut = b.op === 'cut' ? sub(u, 0.1, 0.8) : B.cut; const slide = b.op === 'slide' ? ease(sub(u, 0.1, 0.85)) : B.slide;
      // the body without the cut triangle (when cut), and the triangle that moves
      if (cut < 1 && !B.slide) poly([[0, 0], [bw, 0], [bw + slant, hh], [slant, hh]], 'rgba(142,68,173,0.13)', '#8e44ad');
      else {
        poly([[slant, 0], [bw, 0], [bw + slant, hh], [slant, hh]], 'rgba(142,68,173,0.13)', '#8e44ad');
        const dx = slide * bw; const lift = bump(slide) * 0.6;
        ctx.save(); if (b.surprise === 'wobble' && !this.calm() && slide > 0.4 && slide < 0.9) { const q = P(dx + slant / 2, hh / 2); ctx.translate(q.x, q.y); ctx.rotate(Math.sin(t * 20) * 0.06); ctx.translate(-q.x, -q.y); }
        poly([[dx, -lift * 0 + lift], [slant + dx, lift], [slant + dx, hh + lift]], 'rgba(255,196,77,0.75)', '#d57d16');
        ctx.restore();
        focus = P(dx + slant / 2, hh / 2);
      }
      if (cut > 0 && cut < 1) { const a = P(slant, hh); const c = P(slant, hh - hh * cut); ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = 4 * k; ctx.setLineDash([10 * k, 8 * k]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); ctx.setLineDash([]); this.words(ctx, '✂', c.x + 16 * k, c.y, 30 * k, '#d23b3b'); focus = c; }
      if (B.slide && b.op !== 'slide') poly([[slant, 0], [bw + slant, 0], [bw + slant, hh], [slant, hh]], null, '#23935a');
      // height
      const hA = P(slant, 0); const hB = P(slant, hh);
      ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = 2.5 * k; ctx.setLineDash([6 * k, 6 * k]); ctx.beginPath(); ctx.moveTo(hA.x, hA.y); ctx.lineTo(hB.x, hB.y); ctx.stroke(); ctx.setLineDash([]);
    } else {
      const copy = b.op === 'copy' ? ease(sub(u, 0.1, 0.85)) : B.copy;
      poly([[0, 0], [bw, 0], [bw * 0.35, hh]], 'rgba(35,147,90,0.16)', '#23935a');
      if (copy > 0) {
        // the copy turns half a turn around the middle of the slanted side and fits
        const m = P((bw + bw * 0.35) / 2, hh / 2);
        ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(Math.PI * copy); ctx.translate(-m.x, -m.y);
        ctx.globalAlpha = intro * Math.min(1, copy * 2);
        poly([[0, 0], [bw, 0], [bw * 0.35, hh]], 'rgba(255,196,77,0.6)', '#d57d16', true);
        ctx.restore();
        focus = m;
      }
    }
    ctx.restore();
    // measures
    const bA = P(shape === 'parallelogram' && B.slide ? slant : 0, 0); const bB = P(shape === 'parallelogram' && B.slide ? bw + slant : bw, 0);
    this.words(ctx, `القاعدة = ${this.num(bw)}`, (bA.x + bB.x) / 2, bA.y + 30 * k, 22 * k, '#173257', { weight: 900 });
    const hx = shape === 'parallelogram' ? P(slant, 0).x : P(0, 0).x;
    if (shape === 'triangle') { const hA = P(bw * 0.35, 0); const hB = P(bw * 0.35, hh); ctx.strokeStyle = '#d23b3b'; ctx.lineWidth = 2.5 * k; ctx.setLineDash([6 * k, 6 * k]); ctx.beginPath(); ctx.moveTo(hA.x, hA.y); ctx.lineTo(hB.x, hB.y); ctx.stroke(); ctx.setLineDash([]); }
    this.words(ctx, `الارتفاع = ${this.num(hh)}`, hx - 70 * k, P(0, hh / 2).y, 22 * k, '#d23b3b', { weight: 900 });
    drawHelper(ctx, this.dir === 'rtl' ? cw * 0.9 : cw * 0.1, ch * 0.9, Math.min(140 * k, unit * 2.4), { pose: b.op === 'cut' ? 'cut' : b.op === 'slide' || b.op === 'copy' ? 'give' : b.op === 'done' ? 'cheer' : 'point', t, face: this.dir === 'rtl' ? -1 : 1, color: HELPER_COLORS[2] });
    this.focus = focus;
    if (b.op === 'done') {
      ctx.save(); ctx.globalAlpha = sub(u, 0, 0.4);
      const txt = shape === 'triangle' ? `½ × ${bw} × ${hh} = ${(bw * hh) / 2}` : `${bw} × ${hh} = ${bw * hh}`;
      this.maths(ctx, txt, cw / 2, ch * 0.1, 42 * k, '#173257');
      ctx.restore();
      this.confetti(ctx, u);
    }
  }

  // ------------------------------------------------------------------ a story in a think bubble

  item(ctx, kind, x, y, r) {
    if (/حلا|حلو|بسكو|شوكو/.test(kind)) {
      ctx.save(); ctx.translate(x, y); const c = ['#e63946', '#2a9d8f', '#f4a261', '#8e44ad'][Math.abs(Math.round(x + y)) % 4];
      ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.7, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(-r * 1.7, -r * 0.6); ctx.lineTo(-r * 1.7, r * 0.6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(r * 1.7, -r * 0.6); ctx.lineTo(r * 1.7, r * 0.6); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (/كر|كور/.test(kind)) {
      ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * this.k; ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0.3, 2.6); ctx.stroke();
    } else if (/تفاح|برتقال|موز|فواك/.test(kind)) {
      ctx.fillStyle = /برتقال/.test(kind) ? '#f4a261' : '#e63946'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#2a9d8f'; ctx.beginPath(); ctx.ellipse(x + r * 0.3, y - r, r * 0.35, r * 0.18, -0.5, 0, TAU); ctx.fill();
    } else this.date(ctx, x, y, r * 1.2, 0.3);
  }

  drawStory(ctx, u) {
    const { cw, ch, k, t } = this; const b = this.beat; const A = this.from || { ...b.state, counts: b.state.counts.map((c, i) => (i ? 0 : this.scene.beats[0].state.counts[0])) }; const B = b.state;
    // the think bubble
    const open = b.op === 'open' ? backOut(sub(u, 0, 0.5)) : 1;
    const bx = cw / 2; const by = ch * 0.5; const bw = cw * 0.44; const bh = ch * 0.4;
    ctx.save(); ctx.translate(bx, by); ctx.scale(open, open);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#9fb0c4'; ctx.lineWidth = 3 * k;
    ctx.beginPath();
    const bumps = 14;
    for (let i = 0; i <= bumps; i += 1) { const a = (i / bumps) * TAU; const px = Math.cos(a) * bw; const py = Math.sin(a) * bh; const r = Math.min(bw, bh) * 0.32; ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, TAU); }
    ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 0, bw, bh, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // little bubbles towards the corner where Khalfoun usually stands
    for (let i = 0; i < 3; i += 1) { ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#9fb0c4'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(cw * (0.8 + i * 0.06), ch * (0.86 + i * 0.03), (14 - i * 4) * k * open, 0, TAU); ctx.fill(); ctx.stroke(); }
    if (open < 0.6) return;
    const n = B.actors.length; const groundY = by + bh * 0.62;
    const ax = (i) => (this.dir === 'rtl' ? bx + bw * 0.55 - (i * bw * 1.1) / Math.max(1, n - 1 || 1) : bx - bw * 0.55 + (i * bw * 1.1) / Math.max(1, n - 1 || 1));
    const X = (i) => (n === 1 ? bx + (this.dir === 'rtl' ? bw * 0.35 : -bw * 0.35) : ax(i));
    const hh = bh * 0.95; const ir = 11 * k;
    const pile = (i, j) => ({ x: X(i) + (this.dir === 'rtl' ? -1 : 1) * (hh * 0.45 + (j % 4) * ir * 2.3), y: groundY - ir - Math.floor(j / 4) * ir * 2.1 });
    const actorPose = (i) => {
      if (b.op === 'give') return i === 0 ? 'give' : i === b.to ? (u > 0.8 ? 'cheer' : 'stand') : 'stand';
      if (b.op === 'eat' && i === 0) return 'eat';
      if (b.op === 'buy' && i === 0) return 'cheer';
      if (b.op === 'done') return 'cheer';
      return 'stand';
    };
    B.actors.forEach((name, i) => {
      drawHelper(ctx, X(i), groundY, hh, { pose: actorPose(i), t: t + i, face: this.dir === 'rtl' ? -1 : 1, color: HELPER_COLORS[i % 3] });
      this.words(ctx, name, X(i), groundY + 22 * k, 22 * k, HELPER_COLORS[i % 3], { weight: 900 });
    });
    // items: piles, and the ones on the move
    const moving = b.op === 'give' || b.op === 'eat' || b.op === 'buy';
    B.actors.forEach((_, i) => {
      const before = A.counts[i] ?? 0; const after = B.counts[i];
      const keep = moving ? Math.min(before, after) : after;
      for (let j = 0; j < keep; j += 1) { const p = pile(i, j); this.item(ctx, B.item, p.x, p.y, ir); }
      this.words(ctx, this.num(moving && u < 0.9 ? before : after), X(i), groundY - hh - 26 * k, 30 * k, '#173257', { weight: 900, halo: true });
    });
    if (moving) {
      const cnt = b.n;
      for (let j = 0; j < cnt; j += 1) {
        const v = ease(sub(u, 0.1 + j * (0.6 / cnt), 0.35 + j * (0.6 / cnt)));
        if (b.op === 'give') {
          const from = pile(0, (A.counts[0] - 1) - j); const to = pile(b.to, (A.counts[b.to] ?? 0) + j);
          this.item(ctx, B.item, lerp(from.x, to.x, v), lerp(from.y, to.y, v) - bump(v) * hh * 0.5, ir);
        } else if (b.op === 'eat') {
          const from = pile(0, (A.counts[0] - 1) - j); const mouth = { x: X(0), y: groundY - hh * 0.75 };
          if (v < 1) this.item(ctx, B.item, lerp(from.x, mouth.x, v), lerp(from.y, mouth.y, v), ir * (1 - v * 0.6));
          if (b.surprise === 'crumbs' && v > 0.9 && !this.calm()) { ctx.fillStyle = '#b97a35'; for (let c = 0; c < 4; c += 1) { ctx.beginPath(); ctx.arc(mouth.x + (c - 1.5) * 6 * k, mouth.y + 10 * k + (t * 40 % 30) * k, 2 * k, 0, TAU); ctx.fill(); } }
        } else {
          const to = pile(0, (A.counts[0] ?? 0) + j);
          this.item(ctx, B.item, to.x, lerp(by - bh, to.y, backOut(v)), ir);
        }
      }
      this.focus = { x: X(b.op === 'give' ? b.to : 0), y: groundY - hh * 0.5 };
    } else this.focus = { x: X(0), y: groundY - hh * 0.5 };
    if (b.op === 'done' || B.done) {
      ctx.save(); ctx.globalAlpha = b.op === 'done' ? sub(u, 0.1, 0.5) : 1;
      this.words(ctx, b.say.replace(/\s*✔️\s*$/, ''), cw / 2, ch * 0.08, 40 * k, '#173257', { weight: 900, halo: true });
      ctx.restore();
      if (b.op === 'done') this.confetti(ctx, u);
    }
  }
}

const PARTY = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#8ecae6', '#c77dff', '#43aa8b', '#ff70a6'];

installMathsPainters(LiveExplain);
installTeachPainters(LiveExplain);
