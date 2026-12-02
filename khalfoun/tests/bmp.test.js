// The quick picture handed to Windows' OCR.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bmpFromBgra } from '../src/main/brain/bmp.js';

test('a screenshot becomes a top-down 32-bit BMP, fast', () => {
  const w = 3; const h = 2;
  const px = Uint8Array.from({ length: w * h * 4 }, (_, i) => i);
  const b = bmpFromBgra(px, w, h);
  assert.equal(b.toString('ascii', 0, 2), 'BM');
  assert.equal(b.readUInt32LE(2), 54 + 24);
  assert.equal(b.readInt32LE(18), 3);
  assert.equal(b.readInt32LE(22), -2, 'rows from the top (like the screenshot)');
  assert.equal(b.readUInt16LE(28), 32);
  assert.deepEqual([...b.subarray(54)], [...px]);
  assert.throws(() => bmpFromBgra(new Uint8Array(4), 3, 2));
  const big = new Uint8Array(2560 * 1440 * 4);
  const t0 = performance.now();
  bmpFromBgra(big, 2560, 1440);
  assert.ok(performance.now() - t0 < 200, `${Math.round(performance.now() - t0)} ms`);
});

test('a cropped picture with padded rows is copied row by row (not sheared)', () => {
  const w = 2; const h = 2; const stride = 12; // 3 pixels per row in memory, 2 used
  const px = Uint8Array.from([1, 1, 1, 1, 2, 2, 2, 2, 9, 9, 9, 9, 3, 3, 3, 3, 4, 4, 4, 4, 9, 9, 9, 9]);
  const b = bmpFromBgra(px, w, h);
  assert.deepEqual([...b.subarray(54)], [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4]);
  assert.throws(() => bmpFromBgra(new Uint8Array(17), 2, 2), 'rows that do not divide evenly are refused (PNG then)');
});
