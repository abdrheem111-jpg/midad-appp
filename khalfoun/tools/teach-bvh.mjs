#!/usr/bin/env node
// Writes every built-in teaching motion (core/teach-motions.js) as a BVH file, for Blender or any
// animation tool: node tools/teach-bvh.mjs <folder>. Blender: File → Import → Motion Capture (.bvh).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TEACH_CATALOGUE, teachClip, teachBvh, teachFileName } from '../src/core/teach-motions.js';

const out = process.argv[2] || 'teach-bvh';
mkdirSync(out, { recursive: true });
const index = [];
for (const c of TEACH_CATALOGUE) {
  const clip = teachClip(c.id);
  writeFileSync(join(out, teachFileName(clip)), teachBvh(clip));
  index.push(`${teachFileName(clip)}\t${c.catName}\t${c.name}\t${clip.seconds}s`);
}
writeFileSync(join(out, 'index.txt'), `${index.join('\n')}\n`);
console.log(`${index.length} BVH files in ${out}`);
