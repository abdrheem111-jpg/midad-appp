// The maths engine for the review's tests: the app's own (SymPy in Pyodide) wherever Pyodide is installed;
// on a machine without it, the same solver.py and the same SymPy wheels on the system's Python 3, so the
// sums are checked there too. With neither, the tests are left out (`skipMaths`).
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMathEngine, enginePaths } from '../../src/main/math/engine.js';

const paths = enginePaths();
const pyodide = existsSync(paths.pyodideMjs);
const python = !pyodide && spawnSync('python3', ['-I', '-c', 'import sys; sys.exit(sys.version_info < (3, 9))']).status === 0;
export const skipMaths = pyodide || python ? false : 'no Pyodide and no Python 3 on this machine';

export function mathsEngine() {
  if (!python) return createMathEngine();
  return createMathEngine({ paths: { ...paths, worker: fileURLToPath(new URL('./maths-python-worker.mjs', import.meta.url)), pyodideMjs: paths.solver }, callMs: 60000 });
}
