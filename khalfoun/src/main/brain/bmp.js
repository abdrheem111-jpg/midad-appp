// A screenshot as a BMP file for Windows' OCR: no compression, so it is made in a few
// milliseconds (a PNG of a 2560×1440 screen takes hundreds, on the main process).

/**
 * @param {Uint8Array} bgra raw pixels, 4 bytes each (blue, green, red, alpha), rows top to bottom
 * @param {number} w @param {number} h
 * @returns {Buffer} a 32-bit top-down BMP
 */
export function bmpFromBgra(bgra, w, h) {
  if (!(w > 0 && h > 0) || bgra.length < w * h * 4) throw new Error('bad bitmap');
  const size = w * h * 4;
  const out = Buffer.allocUnsafe(54 + size);
  out.write('BM', 0, 'ascii');
  out.writeUInt32LE(54 + size, 2);
  out.writeUInt32LE(0, 6);
  out.writeUInt32LE(54, 10);
  out.writeUInt32LE(40, 14); // BITMAPINFOHEADER
  out.writeInt32LE(w, 18);
  out.writeInt32LE(-h, 22); // negative: rows from the top
  out.writeUInt16LE(1, 26);
  out.writeUInt16LE(32, 28);
  out.writeUInt32LE(0, 30); // BI_RGB
  out.writeUInt32LE(size, 34);
  out.writeInt32LE(2835, 38); out.writeInt32LE(2835, 42);
  out.writeUInt32LE(0, 46); out.writeUInt32LE(0, 50);
  Buffer.from(bgra.buffer, bgra.byteOffset, size).copy(out, 54);
  return out;
}
