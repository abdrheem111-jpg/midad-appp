// One character object for overlay.js whatever body draws him: the 3D one (built-in or the
// teacher's VRM, renderer/character3d.js) or the original 2D SVG rig (renderer/character.js).
// It keeps what he is showing (emotion, costume, pen colour, facing) so a switch is seamless,
// and falls back to 2D on its own when WebGL is missing or the graphics process drops it.

import { createCharacter } from './character.js';
import { isGesture, FALLBACK_2D } from '../core/gestures.js';

export const AVATAR_KINDS = ['3d', 'vrm', '2d'];

/**
 * container: the stage element. options: { log(msg), loadVrm(): Promise<Uint8Array|null>,
 * load3d(): Promise<module> (to load three.js only when needed), allowSoftware (tests: 3D even
 * on software WebGL), play(name) (3.19: plays a 2D animation, for gestures on the flat body) }.
 */
export function createAvatar(container, options = {}) {
  const log = options.log || (() => {});
  const load3d = options.load3d || (() => import('./character3d.js'));
  let impl = createCharacter(container);
  let kind = '2d';
  let wanted = '2d';
  let switching = Promise.resolve();
  let talkLevel = 0;
  const state = { emotion: null, costume: undefined, pen: null, facing: 1, level: 'normal', listening: false };

  function replay(next) {
    if (state.emotion) next.setEmotion(state.emotion);
    if (state.costume !== undefined) next.setCostume(state.costume);
    if (state.pen) next.setPenColor(state.pen);
    next.setFacing(state.facing);
    next.setMotionLevel?.(state.level);
    next.setListening?.(state.listening);
  }

  function swap(next, nextKind) {
    const old = impl;
    replay(next);
    impl = next;
    kind = nextKind;
    if (old.dispose) old.dispose(); else old.el?.remove();
    container.dataset.avatar = nextKind;
  }

  function to2d(why) {
    if (kind === '2d') return;
    log(`avatar: 2D (${why})`);
    swap(createCharacter(container), '2d');
  }

  /** Switch body: '3d' (built-in), 'vrm' (the teacher's file, built-in if none) or '2d'. */
  function use(next) {
    wanted = AVATAR_KINDS.includes(next) ? next : '3d';
    switching = switching.then(async () => {
      if (wanted === '2d') { to2d('setting'); return kind; }
      try {
        const mod = await load3d();
        if (!mod.webglAvailable({ allowSoftware: options.allowSoftware === true })) { to2d('no graphics chip for 3D'); return kind; }
        const vrmBytes = wanted === 'vrm' ? await options.loadVrm?.().catch(() => null) : null;
        const next3d = mod.createCharacter3d(container, {
          vrmBytes,
          onLost: () => to2d('graphics lost'),
          onVrmError: (err) => log(`avatar: VRM failed: ${err?.message || err}`),
        });
        const body = await next3d.ready;
        swap(next3d, '3d');
        log(`avatar: 3D (${body})`);
      } catch (err) {
        log(`avatar: 3D failed: ${err?.message || err}`);
        to2d('3D failed');
      }
      return kind;
    }).then((k) => { container.dataset.avatar = k; return k; });
    return switching;
  }

  return {
    use,
    get kind() { return kind; },
    get wanted() { return wanted; },
    get el() { return impl.el; },
    get emotion() { return impl.emotion; },
    get costume() { return impl.costume; },
    render: (dt, pose, opts) => impl.render(dt, pose, opts),
    setTalk: (v) => { talkLevel = Number(v) || 0; impl.setTalk?.(v); },
    /** His voice loudness right now (0..1), for the body language layer. */
    get talkLevel() { return talkLevel; },
    setViseme: (w, s) => impl.setViseme?.(w, s),
    setEmotion: (snap) => { state.emotion = snap; impl.setEmotion(snap); },
    setCostume: (name) => { state.costume = name; impl.setCostume(name); },
    setPenColor: (hex) => { state.pen = hex; impl.setPenColor(hex); },
    setFacing: (dir) => { state.facing = dir; impl.setFacing(dir); },
    setVelocity: (vx) => impl.setVelocity(vx),
    /** 3.26: «الحركة» (light / normal / lively): blinks, darts, breathing and how often he gestures. */
    setMotionLevel: (l) => { state.level = l; impl.setMotionLevel?.(l); },
    get motionLevel() { return state.level; },
    /** 3.26: the teacher is talking to him: his eyes stay on her, he blinks a little less. */
    setListening: (on) => { state.listening = Boolean(on); impl.setListening?.(on); },
    lookAt: (x, y, s) => impl.lookAt(x, y, s),

    // 3.19 body language, the same on every body (the 2D one plays the nearest animation)
    /** A gesture from core/gestures.js by name; false for a name not in the list. */
    gesture(name) {
      if (!isGesture(name)) return false;
      if (impl.gesture) return impl.gesture(name);
      try { options.play?.(FALLBACK_2D[name]); } catch { /* no such move */ }
      return true;
    },
    /**
     * Points at a screen point (CSS px) and looks at it, then back to the class.
     * opts: { hold (s), hand: 'R' (open right hand) | 'L' (the cane) }. Returns the hand used.
     */
    pointAt(x, y, opts = {}) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      if (impl.pointAt) return impl.pointAt(x, y, opts);
      const r = container.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height * 0.3);
      const name = Math.abs(dy) > Math.abs(dx) * 1.4 ? (dy < 0 ? 'point_up' : 'point_down') : dx < 0 ? 'point_left' : 'point_right';
      try { options.play?.(name); } catch { /* no such move */ }
      impl.lookAt(Math.max(-1, Math.min(1, dx / 350)), Math.max(-1, Math.min(1, dy / 300)), Number(opts.hold) || 1.6);
      return dx < 0 ? 'R' : 'L';
    },
    /** Turns his eyes (and head in 3D) to a screen point (CSS px) for a while. */
    lookAtPoint(x, y, opts = {}) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (impl.lookAtPoint) { impl.lookAtPoint(x, y, opts); return; }
      const r = container.getBoundingClientRect();
      impl.lookAt(Math.max(-1, Math.min(1, (x - (r.left + r.width / 2)) / 350)), Math.max(-1, Math.min(1, (y - (r.top + r.height * 0.3)) / 300)), Number(opts.hold) || 1.5);
    },
    get gesturing() { return impl.gesturing || null; },
    get pointing() { return impl.pointing || null; },
    /** Where a hand is on the screen (3D only; null on the flat body). */
    handPoint: (k) => impl.handPoint?.(k) || null,
    /** 5.0: a whole-body clip from the motion library (3D only: false on the flat body). */
    playMotion: (clip, o = {}) => (typeof impl.playMotion === 'function' ? impl.playMotion(clip, o) : false),
    stopMotion: () => impl.stopMotion?.(),
    get moving() { return Boolean(impl.moving); },
  };
}
