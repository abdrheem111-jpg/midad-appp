// The child of mainApp() below: starts the app's own main.js and runs the test's function in it.
import { register } from 'node:module';
import Module from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

register(new URL('./hook.mjs', import.meta.url).href);
const load = Module._load; // packages asked for with require()
Module._load = function (id, ...r) { try { return load.call(this, id, ...r); } catch (e) { if (e.code === 'MODULE_NOT_FOUND' && !id.startsWith('.')) return class {}; throw e; } };
const { world, app } = await import('electron');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ud = join(process.env.KH_HOME, 'Khalfoun3');
const event = (page = 'renderer', win = world.windows[0]) => ({ sender: win.webContents, senderFrame: { url: `app://khalfoun/src/${page}/index.html` } });
await import('../../../src/main/main.js');
for (let i = 0; i < 200 && !(world.windows.length && world.handlers.has('state:load')); i += 1) await sleep(50);
const a = {
  world, app, sleep, ud,
  invoke: (name, ...args) => world.handlers.get(name)(event(), ...args),
  from: (page, name, ...args) => world.handlers.get(name)(event(page, world.windows.at(-1)), ...args),
  post: (name, ...args) => world.listeners.get(name)(event(), ...args),
  read: (f) => { try { return readFileSync(join(ud, f), 'utf8'); } catch { return null; } },
  list: () => readdirSync(ud),
  log: () => { try { return readFileSync(join(ud, 'khalfoun-log.txt'), 'utf8'); } catch { return ''; } },
  events: (type) => world.sent.filter(([, d]) => d?.type === type).map(([, d]) => d),
};
const fn = new Function(`return (${readFileSync(process.env.KH_CODE, 'utf8')})`)();
let out;
try { out = { ok: true, value: await fn(a, JSON.parse(process.env.KH_ARG || 'null')) }; } catch (err) { out = { ok: false, error: String(err?.stack || err), log: a.log().slice(-1500) }; }
process.stdout.write(`\n@@RESULT ${JSON.stringify(out)}\n`, () => process.exit(0));
