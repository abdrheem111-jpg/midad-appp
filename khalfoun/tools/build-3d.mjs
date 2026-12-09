// Bundles three.js + the VRM loader into one ES module the overlay page can import
// (the page's CSP allows only 'self' scripts and bare imports like 'three' need a bundler).
// Run after changing the three / @pixiv/three-vrm versions:  npm run build:3d
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
await build({
  stdin: {
    contents: [
      "export * as THREE from 'three';",
      "export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';",
      "export { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';",
    ].join('\n'),
    resolveDir: root,
    loader: 'js',
  },
  bundle: true,
  format: 'esm',
  minify: true,
  legalComments: 'eof',
  target: 'es2022',
  outfile: `${root}src/renderer/vendor/three-vrm.bundle.js`,
});
console.log('built src/renderer/vendor/three-vrm.bundle.js');
