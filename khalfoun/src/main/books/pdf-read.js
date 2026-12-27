// Khalfoun 5.4 «يعرف الكتاب»: reading a PDF on the teacher's PC with pdf.js (Mozilla, Apache-2.0).
// Every page gives its pieces of text with their places; core/book-text.js puts them back in
// reading order. A page with no text (a scanned book) is drawn to a picture (@napi-rs/canvas,
// MIT, which pdf.js uses by itself in Node) and read by the eyes given in `ocr` (Windows' own
// Arabic OCR on the teacher's PC, main/ocr.js). Nothing leaves the PC.

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assembleLines, fixPageLines, pageNeedsOcr, repairPages } from '../../core/book-text.js';

let pdfjs = null;
async function lib() {
  pdfjs ||= await import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjs;
}

/** pdf.js text pieces → {str, x, y, w, h}. */
export function itemsOf(textContent) {
  return (textContent?.items || []).filter((it) => typeof it.str === 'string').map((it) => ({
    str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.hypot(it.transform[2], it.transform[3]),
  }));
}

/** OCR text (one line per line) → lines with a nominal height. */
export function linesFromOcr(text) {
  return String(text || '').split(/\r?\n/).map((t) => t.trim()).filter(Boolean).map((t, i) => ({ text: t, y: -i, h: 0 }));
}

/**
 * @param {Uint8Array|Buffer} bytes
 * @param {{ocr?: (pngPath: string) => Promise<string>, maxPages?: number, scale?: number,
 *   onProgress?: (p: {page: number, pages: number, ocr: boolean}) => void, signal?: AbortSignal}} [o]
 * @returns {Promise<{pages: {n: number, lines: object[], ocr: boolean, empty: boolean}[], total: number, info: object}>}
 */
export async function readPdf(bytes, o = {}) {
  const { getDocument } = await lib();
  const doc = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  const total = doc.numPages;
  const max = Math.min(total, o.maxPages || 800);
  let info = {};
  try { info = (await doc.getMetadata())?.info || {}; } catch { /* no metadata */ }
  const pages = [];
  let tmp = null;
  try {
    for (let n = 1; n <= max; n += 1) {
      if (o.signal?.aborted) throw new Error('cancelled');
      const page = await doc.getPage(n);
      let lines = fixPageLines(assembleLines(itemsOf(await page.getTextContent())));
      let ocr = false;
      if (pageNeedsOcr(lines.map((l) => l.text).join(' ')) && o.ocr) {
        try {
          tmp ||= await mkdtemp(join(tmpdir(), 'khalfoun-book-'));
          const png = join(tmp, `p${n}.png`);
          await writeFile(png, await renderPng(doc, page, o.scale || 2.5));
          const read = linesFromOcr(await o.ocr(png));
          if (read.length) { lines = read; ocr = true; }
        } catch { /* the eyes could not read this page: it stays empty */ }
      }
      pages.push({ n, lines, ocr, empty: pageNeedsOcr(lines.map((l) => l.text).join(' ')) });
      page.cleanup();
      o.onProgress?.({ page: n, pages: max, ocr });
    }
  } finally {
    if (tmp) await rm(tmp, { recursive: true, force: true }).catch(() => {});
    await doc.destroy().catch(() => {});
  }
  return { pages: repairPages(pages), total, info: { title: typeof info.Title === 'string' ? info.Title : '' } };
}

/** One page as a PNG picture (for the eyes). */
export async function renderPng(doc, page, scale = 2.5) {
  const viewport = page.getViewport({ scale });
  const { canvas, context } = doc.canvasFactory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, canvas, viewport }).promise;
  return canvas.toBuffer('image/png');
}
