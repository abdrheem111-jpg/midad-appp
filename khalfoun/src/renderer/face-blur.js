// Faces are blurred on this computer before a class photo is sent to the cloud brain
// («شو تشوف بالكاميرا»): the brain can still say what is going on, but no student's face leaves the PC.

import { findFaces } from '../core/faces.js';
import { yunetPixels } from './live-pick.js';

/** The boxes to cover: each face, grown a little (hair, chin), kept inside the picture. */
export function coverBoxes(faces, w, h, grow = 0.35) {
  return faces.map((f) => {
    const gx = f.w * grow; const gy = f.h * grow;
    const x = Math.max(0, Math.floor(f.x - gx)); const y = Math.max(0, Math.floor(f.y - gy));
    return { x, y, w: Math.min(w, Math.ceil(f.x + f.w + gx)) - x, h: Math.min(h, Math.ceil(f.y + f.h + gy)) - y };
  }).filter((b) => b.w > 0 && b.h > 0);
}

/**
 * @param {string} base64 a JPEG
 * @param {{session: () => Promise<any>, Tensor: () => any}} d
 * @returns {Promise<{image: string, faces: number}>} the same picture with every face pixelated
 */
export async function blurFaces(base64, d) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  try {
    const session = await d.session();
    // every detection is covered, weak ones too (privacy first: a blurred chair costs nothing)
    const faces = (await findFaces(session, { width: bmp.width, height: bmp.height, pixels: yunetPixels(bmp, document.createElement('canvas')) }, { level: 'high', Tensor: d.Tensor() }));
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    const x = cv.getContext('2d');
    x.drawImage(bmp, 0, 0);
    // pixelate: shrink each face to a few blocks, then draw it back big with no smoothing
    const tiny = document.createElement('canvas'); const t = tiny.getContext('2d');
    for (const b of coverBoxes(faces, bmp.width, bmp.height)) {
      const n = 7; tiny.width = n; tiny.height = Math.max(1, Math.round(n * b.h / b.w));
      t.drawImage(cv, b.x, b.y, b.w, b.h, 0, 0, tiny.width, tiny.height);
      x.imageSmoothingEnabled = false;
      x.drawImage(tiny, 0, 0, tiny.width, tiny.height, b.x, b.y, b.w, b.h);
      x.imageSmoothingEnabled = true;
    }
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { image: btoa(bin), faces: faces.length };
  } finally { bmp.close?.(); }
}
