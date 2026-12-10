// Writes every gesture of core/gestures.js as a .vrma file (VRM Animation), playable on any VRM
// character in three-vrm-animation, UniVRM or the Blender VRM add-on.
// Usage: node tools/export-vrma.mjs [outDir]   (default: vrma/)
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GESTURE_NAMES } from '../src/core/gestures.js';
import { bakeTracks, encodeVrma } from '../src/core/vrma.js';

const out = process.argv[2] || 'vrma';
await mkdir(out, { recursive: true });
for (const name of GESTURE_NAMES) {
  const bytes = encodeVrma(bakeTracks(name));
  await writeFile(join(out, `${name}.vrma`), bytes);
  console.log(`${name}.vrma  ${bytes.length} bytes`);
}
