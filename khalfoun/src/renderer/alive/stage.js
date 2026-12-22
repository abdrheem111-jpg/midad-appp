// Khalfoun 5.13 «خلفون حي»: the living stage. One small three.js scene where Khalfoun and the real
// maths stand in the same space, so his hand truly holds the number and his pen truly writes it.
// It plays a script made by core/alive/act.js. Nothing runs unless render() is called.

import { THREE } from '../vendor/three-vrm.bundle.js';
import { createBody } from './body.js';
import { makeThing } from './things.js';
import { createPlayer, STAGE } from '../../core/alive/act.js';

const FOV = 13; // a long lens: depth is felt, sizes on the board stay true

function backdrop() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576; const g = c.getContext('2d');
  const W = c.width; const H = c.height; const fl = H * 0.86;
  let r = g.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.46, W * 0.66); r.addColorStop(0, '#1F6A72'); r.addColorStop(0.55, '#15525B'); r.addColorStop(1, '#0C3841'); g.fillStyle = r; g.fillRect(0, 0, W, H);
  r = g.createLinearGradient(0, fl, 0, H); r.addColorStop(0, '#D9B37C'); r.addColorStop(0.14, '#C99E63'); r.addColorStop(1, '#9A7040'); g.fillStyle = r; g.fillRect(0, fl, W, H - fl);
  g.fillStyle = 'rgba(12,40,46,.55)'; g.fillRect(0, fl - 3, W, 3); g.fillStyle = 'rgba(255,240,205,.5)'; g.fillRect(0, fl, W, 2);
  return c;
}

export class AliveStage {
  /** canvas: where to draw. o: {ratio (max device pixel ratio), clear (transparent board)} */
  constructor(canvas, o = {}) {
    this.canvas = canvas; this.o = o;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: Boolean(o.clear), powerPreference: o.power || 'default', preserveDrawingBuffer: Boolean(o.keep) });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, o.ratio || 2));
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 200, 12000);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xc2a888, 1.55)); const sun = new THREE.DirectionalLight(0xffffff, 1.75); sun.position.set(-300, 520, 620); this.scene.add(sun);
    if (!o.clear) this.makeRoom();
    this.body = createBody(); this.scene.add(this.body.root, this.body.shadow);
    this.views = new Map(); this.player = null; this.frameBox = { x: 0, y: STAGE.h / 2 - 20, w: STAGE.w, h: STAGE.h }; this.cam = null; this.resize();
  }

  makeRoom() {
    const tex = new THREE.CanvasTexture(backdrop()); tex.colorSpace = THREE.SRGBColorSpace;
    // the wall and the floor are bigger than any framing, and the floor line sits at y = 0
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(3400, 1912), new THREE.MeshBasicMaterial({ map: tex, depthWrite: false })); wall.position.set(0, 1912 * (0.86 - 0.5) + 12, -160); wall.renderOrder = -10; this.scene.add(wall); this.wall = wall;
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const r = g.createRadialGradient(128, 128, 10, 128, 128, 128); for (let i = 0; i <= 10; i += 1) r.addColorStop(i / 10, `rgba(255,244,214,${(0.26 * (1 - i / 10) ** 2).toFixed(3)})`); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    this.spot = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.spot.renderOrder = -9; this.scene.add(this.spot);
  }

  resize(w, h) {
    const W = w || this.canvas.clientWidth || this.canvas.width || 960; const H = h || this.canvas.clientHeight || this.canvas.height || 540;
    this.renderer.setSize(W, H, false); this.camera.aspect = W / Math.max(1, H); this.camera.updateProjectionMatrix(); this.aim(1);
  }
  /** Frames a part of the stage: {x, y (centre), w, h}; the camera eases there. */
  focus(box) { this.frameBox = box || { x: 0, y: STAGE.h / 2 - 20, w: STAGE.w, h: STAGE.h }; }
  aim(k) {
    const b = this.frameBox; const need = Math.max(b.h, b.w / this.camera.aspect); const want = { x: b.x, y: b.y, d: need / 2 / Math.tan((FOV * Math.PI) / 360) };
    // keep the floor near the bottom edge instead of floating him in the middle of a tall picture
    if (need > b.h) want.y = Math.max(need / 2 - 46, b.y - (need - b.h) * 0.25);
    if (!this.cam) this.cam = want; for (const q of ['x', 'y', 'd']) this.cam[q] += (want[q] - this.cam[q]) * k;
    this.camera.position.set(this.cam.x, this.cam.y, this.cam.d); this.camera.lookAt(this.cam.x, this.cam.y, 0);
  }

  /** Starts a script from its beginning. */
  load(act, o = {}) {
    for (const v of this.views.values()) { this.scene.remove(v.obj); v.dispose?.(); } this.views.clear();
    this.act = act; this.player = createPlayer(act, o); this.first = true; this.events = []; return this;
  }
  /** Goes on with a script that is already playing (the card changes between the lesson and the big board). */
  use(act, player) {
    if (this.act === act) return this; this.sets ||= new Map(); this.sets.set(this.act, this.views); for (const v of this.views.values()) v.obj.visible = false; this.views = this.sets.get(act) || new Map(); this.sets.delete(act); this.act = act; this.player = player; return this;
  }
  /** Lets go of a script's things. */
  drop(act) { const V = this.act === act ? null : this.sets?.get(act); if (!V) return; for (const v of V.values()) { this.scene.remove(v.obj); v.dispose?.(); } this.sets.delete(act); }
  /** The board room behind him (wall, floor, light) fades in or out over a transparent card. */
  room(on) { if (on && !this.wall) { this.makeRoom(); this.wall.material.transparent = true; this.wall.material.opacity = 0; this.roomK = 0; } this.roomOn = Boolean(on); }

  /** Moves the script by dt seconds and draws. hold: he waits (breathing) while the script stands still. */
  render(dt, { hold = false, draw = true } = {}) {
    if (!this.player) return []; let ev = []; let left = Math.min(Math.max(dt, 0), 2); let r = null;
    do { const h = Math.min(left, 1 / 40); r = this.player.step(h, { hold }); ev = ev.concat(r.events); left -= h; } while (left > 1e-6);
    this.last = r; if (draw) this.paint(r, this.first ? 1 : 1 - Math.exp(-dt / 0.045)); this.first = false; return ev;
  }
  paint(r, k = 1) {
    this.body.draw(r.frame, k); const seen = new Set();
    for (const th of r.things) { if (th.kind === 'ghost' || th.kind === 'none') continue; seen.add(th.id); let v = this.views.get(th.id); if (!v) { v = makeThing(th); this.views.set(th.id, v); this.scene.add(v.obj); } v.obj.visible = true; v.set(th); }
    for (const [id, v] of this.views) if (!seen.has(id)) v.obj.visible = false;
    if (this.roomK !== undefined) { this.roomK += ((this.roomOn ? 1 : 0) - this.roomK) * (this.o.cut ? 1 : Math.min(1, k * 0.35)); if (this.roomK > 0.985 && this.roomOn) this.roomK = 1; if (this.roomK < 0.02 && !this.roomOn) this.roomK = 0; this.wall.material.opacity = this.roomK; this.wall.visible = this.roomK > 0; this.spot.visible = this.roomK > 0.5; }
    if (this.spot) this.spot.position.set(r.frame.root[0], 170 + r.frame.root[1] * 0.6, -120);
    this.aim(this.first ? 1 : 0.08); this.renderer.render(this.scene, this.camera);
  }
  /** Where a stage point is on the canvas, 0..1 (for a speech bubble). */
  place(p) { const v = new THREE.Vector3(...p).project(this.camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; }
  get done() { return !this.player || this.player.t >= this.act.end; }
  dispose() { for (const V of [this.views, ...(this.sets?.values() || [])]) for (const v of V.values()) v.dispose?.(); this.body.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss?.(); }
}
