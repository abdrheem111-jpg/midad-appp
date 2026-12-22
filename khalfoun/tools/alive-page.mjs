// Builds the page that shows the living stage's moves on a phone (one self-contained HTML file):
//   node tools/alive-page.mjs <out.html> [ideas.json] [thumbs.jpg]
// ideas.json: [{id, ar, moment, topic?, d, m}] = the catalogue; thumbs.jpg: a sprite, 6 across, in MOVES order.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url)); const root = join(here, '..'); const [out, ideasFile, thumbs] = process.argv.slice(2);
const js = async (entry, format) => (await build({ entryPoints: [entry], bundle: true, format, minify: true, write: false, target: 'safari15', legalComments: 'none', define: { 'process.env.NODE_ENV': '"production"' } })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const b64 = (f) => readFileSync(f).toString('base64');
const fonts = [[400, 'arabic'], [400, 'latin'], [700, 'arabic'], [700, 'latin']].map(([w, s]) => { const css = readFileSync(join(root, 'assets/fonts/fonts.css'), 'utf8'); const range = css.split('@font-face').find((q) => q.includes(`Tajawal-${w}-${s}`)).match(/unicode-range:[^;}]+/)?.[0] || ''; return `@font-face{font-family:Tajawal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64(join(root, `assets/fonts/Tajawal-${w}-${s}.woff2`))}) format('woff2');${range}}`; }).join('');
const ideas = ideasFile && existsSync(ideasFile) ? JSON.parse(readFileSync(ideasFile, 'utf8')) : [];
/** The explanation card's own look, from the app's stylesheet. */
function cardCss() { const css = readFileSync(join(root, 'src/renderer/overlay.css'), 'utf8'); const a = css.indexOf('/* ---------- live explanations'); const b = css.indexOf('/* 3.18: the maths lesson library */'); if (a < 0 || b < a) throw new Error('overlay.css: the live card moved'); return css.slice(a, b); }
const page = readFileSync(join(here, 'alive-page/page.html'), 'utf8')
  .replace('/*FONTS*/', () => fonts)
  .replace('/*THUMBS*/', () => (thumbs && existsSync(thumbs) ? `--thumbs:url(data:image/jpeg;base64,${b64(thumbs)})` : '--thumbs:none'))
  .replace('/*CARD*/', () => cardCss())
  .replace('/*LESSONS*/', () => readFileSync(join(here, 'alive-page/lessons.json'), 'utf8').replace(/</g, '\\u003c'))
  .replace('/*IDEAS*/', () => JSON.stringify(ideas).replace(/</g, '\\u003c'));
const app = await js(join(here, 'alive-page/app.js'), 'iife');
writeFileSync(out, page.replace('</body>', () => `<script>${app}</script></body>`)); console.log(out, `${Math.round((page.length + app.length) / 1024)} KB`);
