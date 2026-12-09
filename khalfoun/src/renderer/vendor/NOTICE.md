# three-vrm.bundle.js

Built by `npm run build:3d` (tools/build-3d.mjs, esbuild) from:
- three.js 0.187.0 — MIT License, Copyright © 2010-2026 three.js authors — https://github.com/mrdoob/three.js
- @pixiv/three-vrm 3.6.1 — MIT License, Copyright (c) 2019-2026 pixiv Inc. — https://github.com/pixiv/three-vrm

Do not edit by hand. Change the versions in package.json and rebuild.

# The memory's meaning model (3.14) — not shipped, downloaded only by the teacher's button

- `multilingual-e5-small` by intfloat (Liang Wang et al., «Multilingual E5 Text Embeddings»,
  2024) — MIT License — https://huggingface.co/intfloat/multilingual-e5-small
- The int8 ONNX export and tokenizer.json from https://huggingface.co/Xenova/multilingual-e5-small
  (same MIT terms). Kept in `%APPDATA%\Khalfoun3\memory-model\`; checked by SHA-256 before use
  (src/main/setup.js `EMBED_MODEL`, `tools/pin-embed-model.mjs`).
- Chosen over EmbeddingGemma-300M (Gemma Terms of Use, not an OSI licence, 2.5× bigger) and
  BGE-M3 (MIT, but 568M parameters — too heavy next to the voice models on the teacher's laptop).
