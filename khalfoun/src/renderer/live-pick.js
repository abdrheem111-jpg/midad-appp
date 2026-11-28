// The live camera pick: the class, live from the teacher's phone (or the PC's camera), on a
// screen Khalfoun holds above his head. He finds the faces as the picture moves, then the light
// jumps from face to face, slows down, stops on one student — and the screen moves in on that
// student's face (and keeps following it), so the whole class sees who was chosen.
//
// The pictures never leave the PC and are never saved: each frame is drawn, looked at, and dropped.

import { YUNET_SIZE, findFaces, sureFaces, chooseFace } from '../core/faces.js';
import { trackFaces, zoomView, fullView, blendView, followChosen, sourceRect } from '../core/live-track.js';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LESSON_MS = 60 * 60000;
const ar = (n) => Number(n).toLocaleString('ar-EG');

export class LivePick {
  /**
   * @param {{session: () => Promise<any>, Tensor: () => any, level?: () => string, cue?: Function, celebrate?: Function, say?: Function,
   *   note?: Function, stageRect?: () => DOMRect|null, hold?: (on: boolean) => void, onOpen?: Function, onClose?: Function, onState?: Function,
   *   getUserMedia?: Function}} d
   */
  constructor(parent, d) {
    this.parent = parent; this.d = d;
    this.root = null; this.frame = null; this.source = null;
    this.tracked = []; this.picked = []; this.chosen = null; this.state = 'off';
    this.view = null; this.viewFrom = null; this.viewTo = null; this.viewT = 1;
    this.lit = null; this.ringsOn = true; this.lastFrameAt = 0;
  }

  get open() { return Boolean(this.root); }

  /** @param {'phone'|'webcam'} source */
  async start(source = 'phone') {
    if (this.open && this.source === source) return true;
    this.close(false);
    this.source = source;
    this.build();
    this.status(source === 'phone' ? '📱 أنتظر بث جوالك…' : '📷 أفتح كاميرا الجهاز…');
    this.d.onOpen?.();
    this.d.hold?.(true);
    if (source === 'webcam' && !(await this.openWebcam())) { this.status('ما قدرت أفتح كاميرا الجهاز.'); return false; }
    this.loop();
    this.detectLoop();
    return true;
  }

  build() {
    const tv = el('section', 'live-tv fx-ui');
    const bezel = el('div', 'ltv-bezel');
    const canvas = el('canvas', 'ltv-canvas');
    const badge = el('div', 'ltv-badge', '● مباشر');
    const st = el('div', 'ltv-status');
    const bar = el('div', 'ltv-bar');
    const btn = (label, fn, cls = '') => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); bar.append(b); return b; };
    this.pickBtn = btn('🎲 اختار طالب', () => this.pick(), 'go');
    this.againBtn = btn('🔁 غيره', () => this.pick());
    this.backBtn = btn('🔍 الصف كله', () => this.zoomOut());
    btn('✕', () => this.close());
    this.againBtn.hidden = true; this.backBtn.hidden = true;
    bezel.append(canvas, badge, st);
    this.hands = [el('i', 'ltv-hand'), el('i', 'ltv-hand')];
    tv.append(bar, bezel, ...this.hands);
    this.parent.append(tv);
    this.root = tv; this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.statusEl = st;
    this.place();
    this.onResize = () => this.place();
    addEventListener('resize', this.onResize);
  }

  /** Above Khalfoun's head, as if he were holding it up (kept on the screen). */
  place() {
    if (!this.root) return;
    const W = innerWidth; const H = innerHeight;
    const w = Math.round(Math.min(W * 0.5, 760, (H * 0.62) * (16 / 10)));
    const h = Math.round(w * 10 / 16);
    const s = this.d.stageRect?.();
    const cx = s ? s.left + s.width / 2 : W / 2;
    const headTop = s ? s.top + s.height * 0.12 : H * 0.8;
    // the buttons are on top, so the screen's bottom edge rests in his raised hands
    const barH = 46; const bezelPad = 24;
    let left = Math.round(cx - w / 2); let top = Math.round(headTop + 6 - (h + bezelPad) - barH);
    left = Math.max(8, Math.min(W - w - 8, left));
    const above = top >= 8;
    if (!above) top = Math.max(8, Math.round((H - h) / 2 - 40)); // no room above him: the middle of the screen
    Object.assign(this.root.style, { left: `${left}px`, top: `${top}px`, width: `${w}px` });
    // his two hands, a shoulder apart, where his arms reach (hidden when the screen could not go above him)
    const span = s ? Math.max(40, s.width * 0.36) : 60;
    this.hands.forEach((hd, i) => {
      hd.hidden = !above || !s;
      hd.style.left = `${Math.round(cx - left + (i ? span : -span) / 2 - 17)}px`;
    });
    const dpr = devicePixelRatio || 1;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.canvas.style.height = `${h}px`;
    this.aspect = w / h;
  }

  status(t) { if (this.statusEl) this.statusEl.textContent = t; }

  // ---------------------------------------------------------------- frames

  /** A JPEG frame from the phone. Only the newest is kept. */
  async feed(bytes) {
    if (!this.open || this.source !== 'phone' || this.decoding) return;
    this.decoding = true;
    try {
      const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      this.frame?.close?.();
      this.frame = bmp;
      this.lastFrameAt = performance.now();
      if (this.state === 'off') { this.state = 'live'; this.status('👀 أدوّر الوجوه…'); this.d.onState?.(this.state); }
    } catch { /* a broken frame: the next one comes */ } finally { this.decoding = false; }
  }

  async openWebcam() {
    try {
      const gum = this.d.getUserMedia || ((c) => navigator.mediaDevices.getUserMedia(c));
      this.stream = await gum({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.srcObject = this.stream;
      await v.play();
      this.video = v;
      this.state = 'live';
      return true;
    } catch (err) { this.d.note?.(`live pick: webcam failed ${err?.message || err}`); return false; }
  }

  /** The current picture (the phone's newest frame or the webcam), with its size. */
  current() {
    if (this.video && this.video.videoWidth) return { img: this.video, w: this.video.videoWidth, h: this.video.videoHeight };
    if (this.frame) return { img: this.frame, w: this.frame.width, h: this.frame.height };
    return null;
  }

  // ---------------------------------------------------------------- drawing

  loop() {
    const tick = () => {
      if (!this.open) return;
      this.draw();
      // he keeps holding the screen up
      if (performance.now() - (this.holdAt || 0) > 2000) { this.holdAt = performance.now(); this.d.hold?.(true); }
      if (this.source === 'phone' && this.state !== 'off' && performance.now() - this.lastFrameAt > 4000) this.status('📱 البث وقف… تأكد إن الجوال مفتوح على صفحة خلفون.');
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  draw() {
    const cur = this.current();
    const c = this.ctx; const W = this.canvas.width; const H = this.canvas.height;
    if (!cur) { c.fillStyle = '#10151d'; c.fillRect(0, 0, W, H); return; }
    const full = fullView(cur.w, cur.h, this.aspect);
    if (!this.view) this.view = full;
    // the view moves smoothly towards its target (the class, or the chosen face)
    if (this.viewTo) {
      this.viewT = Math.min(1, this.viewT + 1 / 50);
      this.view = blendView(this.viewFrom, this.viewTo, this.viewT);
      // once there, keep following the chosen face as he moves (gently)
      if (this.state === 'chosen' && this.viewT >= 1 && this.chosenLive) { this.viewFrom = this.view; this.viewTo = zoomView(this.chosenLive, cur.w, cur.h, this.aspect); this.viewT = 0.85; }
    } else this.view = full;
    const v = this.view;
    c.fillStyle = '#10151d'; c.fillRect(0, 0, W, H);
    const r0 = sourceRect(v, cur.w, cur.h, W, H);
    if (r0) c.drawImage(cur.img, r0.sx, r0.sy, r0.sw, r0.sh, r0.dx, r0.dy, r0.dw, r0.dh);
    const k = W / v.w;
    const toCanvas = (f) => ({ x: (f.x - v.x) * k, y: (f.y - v.y) * k, w: f.w * k, h: f.h * k });
    const dpr = devicePixelRatio || 1;
    // the rings round the faces
    if (this.ringsOn && this.state !== 'chosen') {
      for (const f of this.faces || this.tracked) {
        const r = toCanvas(f);
        const lit = this.lit === f;
        c.lineWidth = (lit ? 6 : 2.5) * dpr;
        c.strokeStyle = lit ? '#ffd166' : f.done ? 'rgba(160,160,160,.75)' : 'rgba(255,255,255,.85)';
        if (lit) { c.shadowColor = '#ffd166'; c.shadowBlur = 24 * dpr; }
        c.beginPath(); c.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.62, r.h * 0.7, 0, 0, Math.PI * 2); c.stroke();
        c.shadowBlur = 0;
      }
    }
    if (this.state === 'chosen' && this.chosenLive) {
      const r = toCanvas(this.chosenLive);
      c.lineWidth = 7 * dpr; c.strokeStyle = '#ffd166'; c.shadowColor = '#ffd166'; c.shadowBlur = 30 * dpr;
      c.beginPath(); c.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.66, r.h * 0.76, 0, 0, Math.PI * 2); c.stroke();
      c.shadowBlur = 0;
    }
  }

  // ---------------------------------------------------------------- finding faces

  pixelsOf(img, iw, ih) {
    const cv = this.pcv || (this.pcv = Object.assign(document.createElement('canvas'), { width: YUNET_SIZE, height: YUNET_SIZE }));
    const x = cv.getContext('2d', { willReadFrequently: true });
    void iw; void ih;
    return (vw) => {
      const s = YUNET_SIZE / Math.max(vw.w, vw.h);
      x.fillStyle = '#000'; x.fillRect(0, 0, YUNET_SIZE, YUNET_SIZE);
      x.drawImage(img, vw.x, vw.y, vw.w, vw.h, 0, 0, Math.round(vw.w * s), Math.round(vw.h * s));
      const d = x.getImageData(0, 0, YUNET_SIZE, YUNET_SIZE).data;
      const P = YUNET_SIZE * YUNET_SIZE;
      const out = new Float32Array(3 * P);
      for (let i = 0, j = 0; i < P; i += 1, j += 4) { out[i] = d[j + 2]; out[P + i] = d[j + 1]; out[2 * P + i] = d[j]; }
      return { data: out, scale: s };
    };
  }

  /** Faces in the current picture. level 'live' is quick (several times a second); 'high' looks harder. */
  detect(level = 'live') {
    // one look at a time (the face model runs one picture at a time)
    const run = (this.lock || Promise.resolve()).then(() => this.detectNow(level));
    this.lock = run.catch(() => null);
    return run;
  }

  async detectNow(level) {
    const cur = this.current();
    if (!cur) return null;
    // a still copy, so the picture does not change under the detector
    const snap = await createImageBitmap(cur.img);
    try {
      const session = await this.d.session();
      const faces = await findFaces(session, { width: snap.width, height: snap.height, pixels: this.pixelsOf(snap, snap.width, snap.height) }, { level, Tensor: this.d.Tensor() });
      return { faces, w: snap.width, h: snap.height };
    } finally { snap.close?.(); }
  }

  async detectLoop() {
    while (this.open) {
      const t0 = performance.now();
      if (!this.busy && this.current()) {
        try {
          const r = await this.detect('live');
          if (r && this.open) {
            this.tracked = trackFaces(this.tracked, sureFaces(r.faces), { now: Date.now() });
            if (this.state === 'chosen') this.chosenLive = followChosen(this.tracked, this.chosenLive) || this.chosenLive;
            if (this.state === 'live') {
              const n = this.tracked.length;
              this.status(n ? `👀 شايف ${ar(n)} ${n === 1 ? 'وجه' : n === 2 ? 'وجهين' : n <= 10 ? 'وجوه' : 'وجه'} — قول «اختار طالب»` : '👀 ما شايف وجوه بعد… وجّه الكاميرا على الصف');
            }
          }
        } catch (err) { this.d.note?.(`live detect: ${err?.message || err}`); await wait(1000); }
      }
      // a few times a second is enough, and leaves the PC free
      await wait(Math.max(120, 260 - (performance.now() - t0)));
    }
  }

  // ---------------------------------------------------------------- the pick

  async pick() {
    if (!this.open || this.busy) return null;
    if (!this.current()) { this.status('📱 ما وصلتني صورة بعد.'); return null; }
    this.busy = true;
    const token = (this.token = (this.token || 0) + 1);
    try {
      this.zoomOut(true); // from the last chosen face back to the whole class
      this.state = 'picking'; this.d.onState?.(this.state);
      this.againBtn.hidden = true; this.backBtn.hidden = true; this.pickBtn.hidden = true;
      this.status('🥁 أدوّر بين الوجوه…');
      // a careful look at this moment (the live rings are quick; the pick looks harder)
      const r = await this.detect(this.d.level?.() || 'high');
      if (!r || token !== this.token || !this.open) return null;
      const faces = sureFaces(r.faces);
      if (!faces.length) { this.status('ما شفت وجوه واضحة 🤔 قرّب الجوال أو زيد الإضاءة.'); this.state = 'live'; return null; }
      this.picked = this.picked.filter((p) => Date.now() - p.at < LESSON_MS);
      const near = (f) => this.picked.some((q) => Math.hypot((f.x + f.w / 2) / r.w - q.x, (f.y + f.h / 2) / r.h - q.y) < 0.06);
      for (const f of faces) f.done = near(f);
      this.faces = faces;
      this.d.note?.(`live pick: ${faces.length} faces`);
      // the light jumps from face to face, slowing down, and stops on the chosen one
      const chosen = chooseFace(faces, this.picked, { width: r.w, height: r.h });
      const n = faces.length; const hops = Math.min(24, 9 + n);
      let last = null;
      for (let h = 0; h < hops; h += 1) {
        let f;
        if (h === hops - 1) f = chosen;
        else { do { f = faces[Math.floor(Math.random() * n)]; } while (n > 2 && (f === last || f === chosen)); }
        this.lit = f; last = f;
        this.d.cue?.('tick');
        await wait(60 + (h / hops) ** 2.4 * 540);
        if (token !== this.token || !this.open) return null;
      }
      // in on the chosen student's face — and follow it while he moves
      this.picked.push({ x: (chosen.x + chosen.w / 2) / r.w, y: (chosen.y + chosen.h / 2) / r.h, at: Date.now() });
      this.chosenLive = { ...chosen };
      this.tracked = trackFaces([], faces, { now: Date.now() });
      this.chosenLive = followChosen(this.tracked, chosen) || this.chosenLive;
      this.state = 'chosen'; this.d.onState?.(this.state);
      this.lit = null; this.faces = null;
      const cur = this.current();
      this.viewFrom = this.view || fullView(cur.w, cur.h, this.aspect);
      this.viewTo = zoomView(this.chosenLive, cur.w, cur.h, this.aspect);
      this.viewT = 0;
      this.d.cue?.('win');
      this.d.celebrate?.();
      const left = faces.filter((f) => !near(f) && f !== chosen).length;
      this.status(left ? `أنت! 👏 (باقي ${ar(left)} ما جاهم الدور)` : 'أنت! 👏 (كلكم جاكم الدور، نبدأ من جديد)');
      if (!left) this.picked = [];
      this.d.say?.('جاء دورك يا بطل!');
      this.againBtn.hidden = false; this.backBtn.hidden = false;
      clearTimeout(this.idle);
      this.idle = setTimeout(() => this.zoomOut(), 25000);
      return chosen;
    } finally {
      if (token === this.token) this.busy = false;
      if (this.state === 'picking') { this.state = 'live'; this.pickBtn.hidden = false; }
    }
  }

  /** Back to the whole class. */
  zoomOut(quiet = false) {
    if (!this.open) return;
    clearTimeout(this.idle);
    const cur = this.current();
    if (cur && this.state === 'chosen') { this.viewFrom = this.view; this.viewTo = fullView(cur.w, cur.h, this.aspect); this.viewT = 0; }
    this.chosenLive = null;
    if (!quiet) { this.state = 'live'; this.pickBtn.hidden = false; this.againBtn.hidden = true; this.backBtn.hidden = true; this.d.onState?.(this.state); }
    setTimeout(() => { if (this.state !== 'chosen') this.viewTo = null; }, 1100);
  }

  close(tell = true) {
    if (!this.root) return;
    this.token = (this.token || 0) + 1;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.idle);
    removeEventListener('resize', this.onResize);
    this.root.remove(); this.root = null;
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video = null;
    this.frame?.close?.(); this.frame = null;
    this.tracked = []; this.faces = null; this.chosenLive = null; this.viewTo = null; this.view = null;
    this.state = 'off'; this.busy = false; this.source = null;
    this.d.hold?.(false);
    if (tell) { this.d.onClose?.(); this.d.onState?.('off'); }
  }
}
