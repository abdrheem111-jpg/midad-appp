// Writes docs/approval/processing-record.md and docs/approval/licenses.md from
// src/core/approval-record.js and package-lock.json. Run: node tools/approval-docs.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { processingRecordMd, licensesMd } from '../src/core/approval-record.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
writeFileSync(join(root, 'docs/approval/processing-record.md'), processingRecordMd());
writeFileSync(join(root, 'docs/approval/licenses.md'), licensesMd(lock));
console.log('docs/approval written');
