// 3.40 «قالب مدرستك» in main: a .docx opened with JSZip, its body, headers and footers searched for
// fields and filled; the school's file itself is never changed (a filled copy is written).

import JSZip from 'jszip';
import { paragraphs, findFields, fillXml } from '../../core/doc-template.js';

const PARTS = /^word\/(document|header\d*|footer\d*)\.xml$/;

/** The fields of a Word file: [{key, kind}], or throws on a file that is not .docx. */
export async function templateFields(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const texts = [];
  for (const name of Object.keys(zip.files).filter((n) => PARTS.test(n)).sort()) texts.push(...paragraphs(await zip.file(name).async('string')).map((p) => p.text));
  if (!zip.file('word/document.xml')) throw new Error('not a Word file');
  return findFields(texts);
}

/** A filled copy: {bytes, filled: [keys], missing: [keys of the template left empty]}. */
export async function fillTemplate(bytes, values) {
  const zip = await JSZip.loadAsync(bytes);
  if (!zip.file('word/document.xml')) throw new Error('not a Word file');
  const all = await templateFields(bytes);
  const filled = new Set();
  for (const name of Object.keys(zip.files).filter((n) => PARTS.test(n))) {
    const r = fillXml(await zip.file(name).async('string'), values);
    r.filled.forEach((k) => filled.add(k));
    zip.file(name, r.xml);
  }
  const out = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { bytes: out, filled: [...filled], missing: all.map((f) => f.key).filter((k) => !filled.has(k)) };
}
