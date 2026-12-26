// Stands in for src/main/math/worker.mjs where there is no Pyodide: one Python process, one JSON request a line.
import { parentPort, workerData } from 'node:worker_threads';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const run = `
import sys
sys.path[:0] = sys.argv[2:]
g = {'__name__': 'solver'}
exec(compile(open(sys.argv[1], encoding='utf8').read(), 'solver.py', 'exec'), g)
for line in sys.stdin: print(g['handle'](line), flush=True)
`;
const p = spawn('python3', ['-I', '-X', 'utf8', '-c', run, workerData.solver, ...workerData.wheels], { stdio: ['pipe', 'pipe', 'inherit'] });
const waiting = [];
createInterface({ input: p.stdout }).on('line', (out) => parentPort.postMessage({ id: waiting.shift(), out }));
parentPort.on('message', ({ id, req }) => { waiting.push(id); p.stdin.write(`${JSON.stringify(req)}\n`); });
parentPort.postMessage({ ready: true });
