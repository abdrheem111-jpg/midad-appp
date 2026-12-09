# Silero VAD (voice activity detection)

- `silero_vad.onnx` is **Silero VAD v5** by the Silero Team (https://github.com/snakers4/silero-vad),
  released under the MIT License (below). Khalfoun runs it on the teacher's computer
  (onnxruntime-web, WebAssembly, one thread) to tell a voice from noise; no sound leaves the page
  because of it.
- The file was taken unchanged from the npm package `@ricky0123/vad-web@0.0.31`
  (`dist/silero_vad_v5.onnx`, ISC), which redistributes the upstream model.
- sha256 `2623a2953f6ff3d2c1e61740c6cdb7168133479b267dfef114a4a3cc5bdd788f`, 2 327 524 bytes
  (checked in `tests/silero-vad.test.js`).

```
MIT License

Copyright (c) 2020-present Silero Team

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.```
