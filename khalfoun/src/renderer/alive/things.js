// Khalfoun 5.13 «خلفون حي»: how each thing on the living stage is drawn. Numbers and signs are
// chunky typeset maths (core/math-layout.js) that he can pick up; while he writes, the ink appears
// only under his pen. Tools, ropes, boxes and the rest are built from simple shapes here in code:
// no pictures and no downloads. Each maker returns {obj, set(thing)}; thing comes from the player
// in core/alive/act.js.

import { THREE } from '../vendor/three-vrm.bundle.js';
import { drawCanvas } from '../math-render.js';
import { part, toon, softTube, tubeNormals, INK } from './body.js';

const RES = 2; // texture pixels per stage unit
const hex = (c) => new THREE.Color(c);
const shade = (c, k) => { const q = hex(c); return `#${q.multiplyScalar(k).getHexString()}`; };
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.ceil(w)); c.height = Math.max(2, Math.ceil(h)); return c; };
const texOf = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
const flatMat = (o = {}) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o });

function base(g, th) {
  g.position.set(...th.p); g.rotation.set(th.rx, th.ry, th.rot); g.scale.set(th.s * th.sx, th.s * th.sy, th.s);
}
const fade = (m, op) => { m.opacity = op; m.visible = op > 0.01; };

// ------------------------------------------------------------------ written maths
const PADX = 12; const PADY = 14;
function textThing(th) {
  const { box, size } = th.o; const w = box.w + PADX * 2; const h = box.asc + box.desc + PADY * 2;
  const full = canvasOf(w * RES, h * RES); const shown = canvasOf(w * RES, h * RES); const mask = canvasOf(w * RES, h * RES);
  const tex = texOf(shown); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flatMat({ map: tex }));
  m.position.y = 0; const g = new THREE.Group(); g.add(m); let color = null; let done = -1; let st = 0; let lastT = -1;
  const paint = (c) => {
    const x = full.getContext('2d'); x.setTransform(RES, 0, 0, RES, 0, 0); x.clearRect(0, 0, w, h);
    const depth = Math.max(3, size * 0.055); const by = PADY + box.asc;
    if (th.o.flat !== true) { for (let i = Math.ceil(depth); i > 0; i -= 1) drawCanvas(x, box, PADX, by + i, { color: shade(c, 0.48), halo: false }); }
    x.save(); x.globalCompositeOperation = 'destination-over'; x.lineJoin = 'round'; // a dark edge so it reads on any board
    const ed = canvasOf(w * RES, h * RES); const e = ed.getContext('2d'); e.setTransform(RES, 0, 0, RES, 0, 0); for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, depth + 2], [-1.5, -1.5], [1.5, -1.5], [-1.5, depth + 1], [1.5, depth + 1]]) drawCanvas(e, box, PADX + dx, by + dy, { color: '#0c2f36', halo: false }); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 0.75; x.drawImage(ed, 0, 0); x.restore();
    x.setTransform(RES, 0, 0, RES, 0, 0); drawCanvas(x, box, PADX, by, { color: c, halo: false });
  };
  const put = (useMask) => { const x = shown.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, shown.width, shown.height); x.drawImage(full, 0, 0); if (useMask) { x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0); } tex.needsUpdate = true; };
  const clearMask = () => { mask.getContext('2d').clearRect(0, 0, mask.width, mask.height); st = 0; };
  return {
    obj: g,
    set(t) {
      base(g, t); fade(m.material, t.op); m.material.visible = t.op > 0.01 && t.k > 0.001;
      const c = t.color || '#FFF7E3'; const again = c !== color; if (again) { color = c; paint(c); done = -1; }
      const writing = t.pen && t.pen.length && !(t.wrote && t.t >= t.wrote);
      if (!writing) { if (done !== 1) { put(false); done = 1; } return; }
      if (t.t < lastT) clearMask(); if (lastT < 0 || done === 1) clearMask(); lastT = t.t; done = 0;
      const x = mask.getContext('2d'); x.setTransform(RES, 0, 0, RES, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#000';
      for (const s of t.pen) { // everything the tip has passed by now
        const u = Math.min(1, Math.max(0, (t.t - s.t) / s.d)); if (t.t < s.t) break; const uu = u * 0.62 + (u * u * u * (10 + u * (6 * u - 15))) * 0.38; const n = Math.max(1, Math.round(uu * (s.pts.length - 1)));
        if (s.n === undefined || st === 0) s.n = 0; x.lineWidth = s.r * 2; x.beginPath(); const a = Math.max(0, s.n - 1);
        s.pts.slice(a, n + 1).forEach(([px, py], i) => { const X = PADX + px; const Y = PADY + box.asc - py; if (i) x.lineTo(X, Y); else { x.moveTo(X, Y); x.lineTo(X + 0.01, Y); } }); x.stroke(); s.n = n;
      }
      st = 1; put(true);
    },
    dispose() { tex.dispose(); m.geometry.dispose(); m.material.dispose(); },
  };
}

/** A paper card, a sign or a plate with maths or words on it. o: {src box, bg, edge, pad, round} */
function cardThing(th) {
  const o = th.o; const box = o.box; const pad = o.pad ?? 22; const w = Math.max(o.cw || 0, box.w + pad * 2); const h = Math.max(o.ch || 0, box.asc + box.desc + pad * 1.1); th.o.w = w; th.o.h = h;
  const c = canvasOf((w + 8) * RES, (h + 12) * RES); const tex = texOf(c); const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 8, h + 12), flatMat({ map: tex })); const g = new THREE.Group(); g.add(m); let col = null;
  const paint = (color) => {
    const x = c.getContext('2d'); x.setTransform(RES, 0, 0, RES, 0, 0); x.clearRect(0, 0, w + 8, h + 12); const r = o.round ?? 14; const rr = (X, Y, W, H, R) => { x.beginPath(); x.roundRect(X, Y, W, H, R); };
    x.fillStyle = shade(o.bg || '#FFF8E8', 0.6); rr(4, 9, w, h, r); x.fill(); x.fillStyle = o.bg || '#FFF8E8'; rr(4, 4, w, h, r); x.fill(); x.lineWidth = 3; x.strokeStyle = o.edge || '#2a1a12'; x.stroke();
    if (o.lines) { x.strokeStyle = 'rgba(30,90,130,.18)'; x.lineWidth = 1.5; for (let y = 26; y < h; y += 24) { x.beginPath(); x.moveTo(14, y); x.lineTo(w - 6, y); x.stroke(); } }
    drawCanvas(x, box, 4 + (w - box.w) / 2, 4 + h / 2 + (box.asc - box.desc) / 2, { color, halo: false });
  };
  return { obj: g, set(t) { base(g, t); fade(m.material, t.op); const q = t.color || '#153f47'; if (q !== col) { col = q; paint(q); tex.needsUpdate = true; } }, dispose() { tex.dispose(); } };
}

// ------------------------------------------------------------------ lines, ropes, dust
/** Ink of a free drawing: a ribbon of dots uncovered up to k. */
function inkThing(th) {
  const o = th.o; const R = o.width / 2; const pts = []; const step = Math.max(1.2, o.width / 5); let gap = 0;
  for (let i = 0; i + 1 < o.pts.length; i += 1) { const [a, b] = [o.pts[i], o.pts[i + 1]]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let d = gap; while (d < L) { pts.push([a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L]); d += step; } gap = d - L; }
  if (!pts.length) pts.push(o.pts[0]); const mk = (r, c, z) => { const m = new THREE.InstancedMesh(new THREE.CircleGeometry(r, 14), new THREE.MeshBasicMaterial({ color: hex(c), transparent: true, depthWrite: false }), pts.length); const M = new THREE.Matrix4(); let n = 0; const map = []; pts.forEach(([x, y], i) => { if (!o.dash || Math.floor((i * step) / (o.width * 2.6)) % 2 === 0) { m.setMatrixAt(n, M.makeTranslation(x, y, z)); n += 1; } map.push(n); }); m.userData.map = map; m.frustumCulled = false; return m; };
  const g = new THREE.Group(); const edge = mk(R + 1.7, '#0c2f36', 0); const ink = mk(R, th.color || o.color, 0.5); edge.material.opacity = 0.7; g.add(edge, ink);
  let col = null;
  return { obj: g, set(t) { base(g, t); const i = Math.min(pts.length - 1, Math.floor(t.k * pts.length)); for (const m of [edge, ink]) { m.count = t.k <= 0 ? 0 : m.userData.map[i]; } fade(ink.material, t.op); fade(edge.material, t.op * 0.7); if (t.color && t.color !== col) { col = t.color; ink.material.color.set(col); } }, dispose() { edge.dispose(); ink.dispose(); } };
}
/** A rope, a string or a pole between two ends, with sag (it hangs) and a tremble when tight. */
function ropeThing(th) {
  const o = th.o; const R = o.r ?? 3.4; const N = o.stiff ? 2 : 20; const geo = softTube(N, 8); const g = new THREE.Group(); const m = part(g, geo, toon(o.color || 0xc79a5b, { side: THREE.DoubleSide }), { line: 1.3 }); m.frustumCulled = false; m.userData.line.frustumCulled = false; const p = geo.attributes.position.array;
  return { obj: g, set(t) {
    const [a, b] = t.ends; const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1; const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; const nx = -d[1]; const ny = d[0]; g.visible = t.op > 0.05;
    for (let i = 0; i < N; i += 1) { const u = i / (N - 1); const s = 4 * u * (1 - u) * t.sag; const x = a[0] + (b[0] - a[0]) * u; const y = a[1] + (b[1] - a[1]) * u - s + (t.sag < 2 ? Math.sin(t.t * 40 + u * 9) * 0.8 * (o.stiff ? 0 : 1) * Math.sin(u * Math.PI) : 0); const z = a[2] + (b[2] - a[2]) * u; const r = R * t.s * (1 + (o.stiff ? 0 : 0.1 * Math.sin(u * L * 0.42)));
      for (let k = 0; k <= 8; k += 1) { const an = (k / 8) * Math.PI * 2; const q = (i * 9 + k) * 3; p[q] = x + nx * Math.cos(an) * r; p[q + 1] = y + ny * Math.cos(an) * r; p[q + 2] = z - Math.sin(an) * r; } }
    tubeNormals(geo);
  } };
}
function puffThing(th) {
  const g = new THREE.Group(); const n = th.o.n || 5; const ms = Array.from({ length: n }, (_, i) => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 16), flatMat({ color: hex(th.o.color || '#E9D9B8') })); g.add(m); m.userData.a = ((i + 0.5) / n) * Math.PI; return m; });
  return { obj: g, set(t) { g.position.set(...t.p); const s = th.o.size || 1; for (const [i, m] of ms.entries()) { const r = (14 + 44 * t.k) * s; m.position.set(Math.cos(m.userData.a) * r, Math.sin(m.userData.a) * r * 0.42 + t.k * 10, 0); m.scale.setScalar((5 + 8 * t.k + (i % 2) * 3) * s); fade(m.material, 0.75 * (1 - t.k)); } } };
}
function burstThing(th) {
  const g = new THREE.Group(); const n = th.o.n || 9; const ms = Array.from({ length: n }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flatMat({ color: hex(th.o.color) })); m.userData.a = (i / n) * Math.PI * 2 + 0.3; g.add(m); return m; });
  return { obj: g, set(t) { g.position.set(...t.p); for (const m of ms) { const r = th.o.r * (0.45 + 0.75 * t.k); m.position.set(Math.cos(m.userData.a) * r, Math.sin(m.userData.a) * r, 0); m.rotation.z = m.userData.a; m.scale.set(20 * (1 - t.k) + 3, 6 * (1 - t.k) + 1, 1); fade(m.material, 1 - t.k * t.k); } } };
}
/** A soft patch of light or a highlighter bar behind something. o: {w, h, round, soft} */
function glowThing(th) {
  const o = th.o; const c = canvasOf(256, 256 * Math.min(4, Math.max(0.25, o.h / o.w))); const x = c.getContext('2d'); const W = c.width; const H = c.height;
  if (o.soft) { const r = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.55, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.setTransform(1, 0, 0, H / W, 0, 0); x.fillStyle = r; x.fillRect(0, 0, W, W); } else { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(2, 2, W - 4, H - 4, Math.min(H, W) * (o.round ?? 0.24)); x.fill(); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), flatMat({ map: texOf(c), color: hex(o.color) })); const g = new THREE.Group(); g.add(m);
  return { obj: g, set(t) { base(g, t); fade(m.material, t.op * (o.alpha ?? 0.3)); m.scale.x = Math.max(0.001, t.k); m.position.x = ((o.from || 0) * o.w * (1 - t.k)) / 2; if (t.color) m.material.color.set(t.color); } };
}

// ------------------------------------------------------------------ solid things made of simple parts
function geoOf(q) {
  switch (q.t) {
    case 'box': return new THREE.BoxGeometry(...q.s);
    case 'cyl': return new THREE.CylinderGeometry(q.s[0], q.s[1], q.s[2], q.n || 22, 1, Boolean(q.open));
    case 'ball': return new THREE.SphereGeometry(q.s[0], 22, 16);
    case 'cone': return new THREE.ConeGeometry(q.s[0], q.s[1], q.n || 20);
    case 'torus': return new THREE.TorusGeometry(q.s[0], q.s[1], 8, 28, q.s[2] ?? Math.PI * 2);
    case 'cap': return new THREE.CapsuleGeometry(q.s[0], q.s[1], 5, 14);
    case 'lathe': return new THREE.LatheGeometry(q.s.map(([r, y]) => new THREE.Vector2(r, y)), 28);
    case 'poly': { const sh = new THREE.Shape(q.s.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(sh, { depth: q.d ?? 8, bevelEnabled: false, curveSegments: 20 }); }
    case 'round': { const [w, h, r, d = 8] = q.s; const sh = new THREE.Shape(); const X = -w / 2; const Y = -h / 2; sh.moveTo(X + r, Y); sh.lineTo(X + w - r, Y); sh.quadraticCurveTo(X + w, Y, X + w, Y + r); sh.lineTo(X + w, Y + h - r); sh.quadraticCurveTo(X + w, Y + h, X + w - r, Y + h); sh.lineTo(X + r, Y + h); sh.quadraticCurveTo(X, Y + h, X, Y + h - r); sh.lineTo(X, Y + r); sh.quadraticCurveTo(X, Y, X + r, Y); const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -d / 2); return g; }
    default: return new THREE.BoxGeometry(10, 10, 10);
  }
}
function solidThing(th) {
  const g = new THREE.Group(); const mats = new Set(); const clear = th.o.alpha !== undefined && th.o.alpha < 1;
  for (const q of th.o.parts) {
    const c = q.c ?? '#C89B5E'; const mat = q.flat || clear ? new THREE.MeshBasicMaterial({ color: hex(c), transparent: true, opacity: (q.a ?? 1) * (th.o.alpha ?? 1), side: THREE.DoubleSide, depthWrite: !clear }) : toon(hex(c).getHex(), q.open || q.two ? { side: THREE.DoubleSide } : {});
    if (mat.transparent) mats.add([mat, (q.a ?? 1) * (th.o.alpha ?? 1)]); const m = part(g, geoOf(q), mat, { pos: q.p, rot: q.r, scale: q.k, line: q.line ?? 1.4 }); if (clear && m.userData.line) m.userData.line.visible = q.line !== undefined;
  }
  const label = th.o.label ? textThing({ o: { box: th.o.label, size: th.o.labelSize || 40, flat: true } }) : null; if (label) { label.obj.position.set(...(th.o.labelAt || [0, 0, 20])); g.add(label.obj); }
  return { obj: g, set(t) { base(g, t); g.visible = t.op > 0.05; for (const [m, a] of mats) m.opacity = a * t.op; if (label) label.set({ ...t, p: th.o.labelAt || [0, 0, 20], rot: 0, rx: 0, ry: 0, s: 1, sx: 1, sy: 1, k: 1, pen: null, color: th.o.labelColor || '#FFF7E3' }); } };
}

/** Writing tools: the tip is at the origin, so the tip is exactly where the ink appears. */
function toolThing(th) {
  const g = new THREE.Group(); const b = new THREE.Group(); g.add(b); const col = hex(th.o.color || '#FFC93C').getHex(); const Y = (y) => [0, y, 0];
  const T = th.o.tool;
  if (T === 'chalk') part(b, new THREE.CylinderGeometry(4.2, 4.2, 26, 14), toon(0xfffaf0), { pos: Y(13), line: 1.2 });
  else if (T === 'brush') { part(b, new THREE.ConeGeometry(5.5, 16, 14), toon(col), { pos: Y(8), rot: [Math.PI, 0, 0], line: 1.1 }); part(b, new THREE.CylinderGeometry(5.8, 5.8, 8, 14), toon(0xb8bcc2), { pos: Y(19), line: 1.1 }); part(b, new THREE.CylinderGeometry(2.4, 4, 50, 12), toon(0x9b5f33), { pos: Y(47), line: 1.2 }); } else {
    const k = T === 'crayon' ? 2.1 : 1; part(b, new THREE.ConeGeometry(4.6 * k, 11 * k, 16), toon(col), { pos: Y(5.5 * k), rot: [Math.PI, 0, 0], line: 1.1 }); part(b, new THREE.CylinderGeometry(6 * k, 6 * k, 38 * k, 18), toon(T === 'crayon' ? col : 0xfffaf0), { pos: Y(30 * k), line: 1.3 }); part(b, new THREE.CylinderGeometry(6.4 * k, 6.4 * k, 9 * k, 18), toon(T === 'crayon' ? 0xfffaf0 : col), { pos: Y(46 * k), line: 1.2 });
  }
  b.rotation.set(0.62, 0, 0);
  return { obj: g, set(t) { g.position.set(...t.p); g.rotation.z = t.rot; g.scale.setScalar(t.s); g.visible = t.op > 0.05; } };
}

const MAKERS = { text: textThing, card: cardThing, ink: inkThing, rope: ropeThing, puff: puffThing, burst: burstThing, glow: glowThing, solid: solidThing, tool: toolThing };
export const THING_KINDS = Object.freeze(Object.keys(MAKERS));
/** Builds the drawing of a thing the first time it appears. */
export function makeThing(th) { const m = (MAKERS[th.kind] || solidThing)(th); m.obj.userData.id = th.id; return m; }
export { INK };
