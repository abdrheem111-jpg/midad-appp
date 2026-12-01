// «اقرا الشاشه»: what Khalfoun reads aloud.
import test from 'node:test';
import assert from 'node:assert/strict';

test('«اقرا الشاشه» reads the window in front, not the logs of a window behind it', async () => {
  const { frontLines } = await import('../src/core/present.js');
  const L = (text, x, y) => ({ text, rect: { x, y, w: 200, h: 20 } });
  const lines = [L('{"level":"INFO","ts":1796147238}', 10, 10), L('Khalfoun can read this screen', 400, 300), L('File Edit View', 400, 260)];
  const win = { x: 350, y: 240, w: 700, h: 500 };
  assert.deepEqual(frontLines(lines, win).map((l) => l.text), ['Khalfoun can read this screen', 'File Edit View']);
  assert.equal(frontLines(lines, null).length, 3, 'no window known: everything');
  assert.equal(frontLines(lines, { x: 2000, y: 2000, w: 300, h: 300 }).length, 3, 'nothing read inside it: everything');
});
