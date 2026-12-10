// Prints the commit and SHA-256 of the memory's meaning model files on Hugging Face, to pin them
// in src/main/setup.js (EMBED_MODEL: E5_REVISION and each file's sha256). Needs the internet.
//   node tools/pin-embed-model.mjs
import { EMBED_MODEL } from '../src/main/setup.js';

const api = `https://huggingface.co/api/models/${EMBED_MODEL.id}`;
const info = await (await fetch(`${api}/revision/main`)).json();
const rev = info.sha;
console.log(`revision: ${rev}`);
for (const f of EMBED_MODEL.files) {
  const path = f.url.split('/resolve/')[1].split('/').slice(1).join('/');
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  const tree = await (await fetch(`${api}/tree/${rev}/${dir}`)).json();
  const entry = tree.find((e) => e.path === path);
  console.log(`${f.name}: sha256 ${entry?.lfs?.oid || '(not an LFS file: pin by hand)'} size ${entry?.lfs?.size ?? entry?.size}`);
}
