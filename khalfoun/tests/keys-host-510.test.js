// 5.10 «يد ثابتة»: the quick Windows actions go to one PowerShell that stays open, with the old
// one-PowerShell-per-action way as the fallback; a press that may already have happened is never
// repeated; the helper script only runs fixed operations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { tmpdir } from 'node:os';
import { createPlatform, KEY_WIN, KEYS_HOST_MAX_FAILS, KEYS_HOST_WARM_MS } from '../src/main/actions/platform.js';
import { OfficeHost } from '../src/main/office/office-host.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '../src/main/actions/keys-host.ps1');

/** A fake helper: answers from a list (one per call), and records what it was asked. */
function fakeHost(answers, available = true, ready = true) {
  const calls = [];
  return {
    calls,
    available,
    ready,
    async call(op, args, timeoutMs) {
      calls.push({ op, args, timeoutMs });
      const a = answers.length > 1 ? answers.shift() : answers[0];
      return typeof a === 'function' ? a(op, args) : a;
    },
  };
}

function make({ host, platform = 'win32', runOk = true, stdout = '', pid = 4242 } = {}) {
  const runs = [];
  const logs = [];
  let clip = 'before';
  let t = 0;
  const p = createPlatform({
    platform,
    keysHost: host,
    run: async (cmd, args) => { runs.push({ cmd, args }); return { ok: runOk, code: runOk ? 0 : 1, stdout, stderr: '' }; },
    shell: { openExternal: async () => {}, openPath: async () => '' },
    clipboard: { readText: () => clip, writeText: (x) => { clip = x; } },
    paths: { pictures: '.', downloads: '.' },
    beforeType: () => pid,
    wait: async () => {},
    log: (...a) => logs.push(a.join(' ')),
    now: () => { t += 30; return t; },
  });
  return { p, runs, logs };
}

test('a key press goes to the open helper, with the person\'s program, and no new PowerShell starts', async () => {
  const host = fakeHost([{ ok: true, data: 'sent' }]);
  const { p, runs } = make({ host });
  const r = await p.pressKey('next_slide');
  assert.deepEqual(r, { ok: true });
  assert.equal(runs.length, 0);
  assert.deepEqual(host.calls[0], { op: 'keys', args: { keys: '{RIGHT}', pid: 4242 }, timeoutMs: 8000 });
});

test('paste, copy, show desktop, volume and closing folders use the helper; the slow Start list does not', async () => {
  const host = fakeHost([(op) => ({ ok: true, data: op === 'close_folders' ? 2 : 'sent' })]);
  const { p, runs } = make({ host, stdout: '[{"Name":"Notepad","AppID":"np"}]' });
  assert.equal((await p.typeText('مرحبا')).ok, true);
  assert.equal((await p.readSelection()).ok, true);
  assert.equal((await p.pressKey('show_desktop')).ok, true);
  assert.equal((await p.volume('mute')).ok, true);
  assert.deepEqual(await p.closeApp('explorer'), { ok: true });
  assert.equal(runs.length, 0);
  assert.deepEqual(await p.listInstalled(), [{ name: 'Notepad', id: 'np' }]);
  assert.equal(runs.length, 1, 'Get-StartApps stays a one-off command (it must not hold up presses)');
  assert.deepEqual(host.calls.map((c) => c.op), ['keys', 'keys', 'desktop', 'volume', 'close_folders']);
  assert.deepEqual(host.calls[0].args, { keys: '^v', pid: 4242 });
  assert.deepEqual(host.calls[1].args, { keys: '^c', pid: 4242 });
  assert.deepEqual(host.calls[3].args, { key: 173, times: 1 });
});

test('no person\'s program known: the helper gets no process id (nothing brought forward)', async () => {
  const host = fakeHost([{ ok: true, data: 'sent' }]);
  const { p } = make({ host, pid: null });
  await p.pressKey('copy');
  assert.deepEqual(host.calls[0].args, { keys: '^c', pid: null });
});

test('the helper could not start: the press is made the old way, once', async () => {
  const host = fakeHost([{ ok: false, error: 'host_start: spawn powershell.exe ENOENT' }]);
  const { p, runs } = make({ host });
  assert.deepEqual(await p.pressKey('next_slide'), { ok: true });
  assert.equal(runs.length, 1);
  assert.equal(runs[0].cmd, 'powershell.exe');
  assert.ok(runs[0].args.at(-1).includes("SendKeys('{RIGHT}')"));
  assert.ok(runs[0].args.at(-1).includes('AppActivate(4242)'));
});

test('the helper went quiet or stopped midway: a key press is NOT made again (no slide skipped twice)', async () => {
  for (const error of ['timeout', 'host_exit', 'host_error']) {
    const host = fakeHost([{ ok: false, error }]);
    const { p, runs } = make({ host });
    assert.deepEqual(await p.pressKey('next_slide'), { ok: false, error: 'key_failed' }, error);
    assert.equal(runs.length, 0, error);
  }
});

test('…but closing folder windows (safe to do twice) is tried again the old way', async () => {
  const host = fakeHost([{ ok: false, error: 'timeout' }]);
  const { p, runs } = make({ host, stdout: '3' });
  assert.deepEqual(await p.closeApp('downloads'), { ok: true });
  assert.equal(runs.length, 1);
});

test('a press that waited behind a stuck one never ran: it is made the old way, and is not counted as a failure', async () => {
  const host = fakeHost([{ ok: false, error: 'host_restarted' }]);
  const { p, runs } = make({ host });
  for (let i = 0; i < KEYS_HOST_MAX_FAILS + 1; i += 1) assert.deepEqual(await p.pressKey('next_slide'), { ok: true });
  assert.equal(runs.length, KEYS_HOST_MAX_FAILS + 1);
  assert.equal(p.quickStats().helperOn, true, 'presses that never ran do not turn the helper off');
});

test('Windows did not let the helper bring the program forward: nothing was pressed, so the old way presses', async () => {
  const host = fakeHost([{ ok: false, error: 'not_front' }]);
  const { p, runs } = make({ host });
  assert.deepEqual(await p.pressKey('copy'), { ok: true });
  assert.equal(runs.length, 1);
  assert.ok(runs[0].args.at(-1).includes('AppActivate(4242)'));
  assert.equal(p.quickStats().helperOn, true);
});

test('if Windows never lets the helper bring programs forward, it stops trying after three', async () => {
  const host = fakeHost([{ ok: false, error: 'not_front' }]);
  const { p, runs } = make({ host });
  for (let i = 0; i < KEYS_HOST_MAX_FAILS + 2; i += 1) assert.deepEqual(await p.pressKey('copy'), { ok: true });
  assert.equal(host.calls.length, KEYS_HOST_MAX_FAILS);
  assert.equal(runs.length, KEYS_HOST_MAX_FAILS + 2);
  assert.equal(p.quickStats().helperOn, false);
});

test('while the helper is not up yet (first press, after 45 quiet minutes) the press goes the old way and the helper is woken', async () => {
  const host = fakeHost([{ ok: true, data: 'pong' }], true, false);
  const { p, runs } = make({ host });
  assert.deepEqual(await p.pressKey('next_slide'), { ok: true });
  assert.equal(runs.length, 1, 'no waiting for a cold PowerShell');
  assert.deepEqual(host.calls.map((c) => [c.op, c.timeoutMs]), [['ping', KEYS_HOST_WARM_MS]]);
});

test('a helper that never comes up counts as a failure each time; after three the old way is used without trying', async () => {
  const host = fakeHost([{ ok: false, error: 'host_exit' }], true, false);
  const { p, runs } = make({ host });
  for (let i = 0; i < KEYS_HOST_MAX_FAILS; i += 1) { assert.equal(await p.warmQuick(), false); }
  assert.equal(p.quickStats().helperOn, false);
  await p.pressKey('enter');
  assert.equal(runs.length, 1);
  assert.equal(host.calls.length, KEYS_HOST_MAX_FAILS);
  assert.equal(await p.warmQuick(), false);
  assert.equal(host.calls.length, KEYS_HOST_MAX_FAILS, 'not woken again');
});

test('two wake-ups at once share one start', async () => {
  let release;
  const host = fakeHost([() => new Promise((r) => { release = () => r({ ok: true, data: 'pong' }); })], true, false);
  const { p } = make({ host });
  const a = p.warmQuick();
  const b = p.warmQuick();
  await new Promise((r) => setImmediate(r));
  release();
  assert.deepEqual(await Promise.all([a, b]), [true, true]);
  assert.equal(host.calls.length, 1);
});

test('the action itself failed inside the helper: no second try the old way', async () => {
  const host = fakeHost([{ ok: false, error: 'ps: Access is denied.' }]);
  const { p, runs } = make({ host });
  assert.deepEqual(await p.pressKey('copy'), { ok: false, error: 'key_failed' });
  assert.equal(runs.length, 0);
  const host2 = fakeHost([{ ok: false, error: 'bad_keys' }]);
  const b = make({ host: host2 });
  assert.equal((await b.p.pressKey('copy')).ok, false);
  assert.equal(b.runs.length, 0);
});

test(`after ${KEYS_HOST_MAX_FAILS} helper failures in a row this run goes back to one PowerShell per action`, async () => {
  const host = fakeHost([{ ok: false, error: 'host_start: blocked' }]);
  const { p, runs, logs } = make({ host });
  for (let i = 0; i < KEYS_HOST_MAX_FAILS; i += 1) assert.equal((await p.pressKey('enter')).ok, true);
  assert.equal(host.calls.length, KEYS_HOST_MAX_FAILS);
  await p.pressKey('enter');
  assert.equal(host.calls.length, KEYS_HOST_MAX_FAILS, 'the helper is not asked again');
  assert.equal(runs.length, KEYS_HOST_MAX_FAILS + 1);
  assert.equal(p.quickStats().helperOn, false);
  assert.ok(logs.some((l) => l.includes('one PowerShell per action again')));
});

test('a success in between starts the failure count again', async () => {
  const host = fakeHost([{ ok: false, error: 'host_write' }, { ok: false, error: 'host_write' }, { ok: true, data: 'sent' }, { ok: false, error: 'host_write' }, { ok: false, error: 'host_write' }, { ok: true, data: 'sent' }]);
  const { p } = make({ host });
  for (let i = 0; i < 6; i += 1) await p.pressKey('tab');
  assert.equal(host.calls.length, 6);
  assert.equal(p.quickStats().helperOn, true);
});

test('timings are kept for both ways and written to the log', async () => {
  const host = fakeHost([{ ok: true, data: 'sent' }, { ok: false, error: 'host_start: x' }]);
  const { p, logs } = make({ host });
  await p.pressKey('copy');
  await p.pressKey('paste');
  const s = p.quickStats();
  assert.equal(s.helper.count, 2); // one success, one failed try
  assert.equal(s.oneOff.count, 1);
  assert.equal(s.helper.avgMs, 30);
  assert.ok(logs.some((l) => /quick action: keys via the open helper 30 ms$/.test(l)));
  assert.ok(logs.some((l) => /via a new PowerShell 30 ms/.test(l)));
});

test('without a helper (or off Windows) nothing changes', async () => {
  const a = make({ host: undefined, stdout: '' });
  assert.equal((await a.p.pressKey('copy')).ok, true);
  assert.equal(a.runs[0].cmd, 'powershell.exe');
  const host = fakeHost([{ ok: true, data: 'sent' }], false);
  const b = make({ host });
  await b.p.pressKey('copy');
  assert.equal(host.calls.length, 0);
  const host3 = fakeHost([{ ok: true, data: 'sent' }]);
  const c = make({ host: host3, platform: 'linux' });
  await c.p.pressKey('copy');
  assert.equal(host3.calls.length, 0);
  assert.equal(c.runs[0].cmd, 'xdotool');
});

test('the helper script only runs fixed operations and never evaluates text', async () => {
  const ps = await readFile(SCRIPT, 'utf8');
  for (const bad of ['Invoke-Expression', 'iex ', 'Start-Process', 'ScriptBlock', '& $', 'Add-Type -TypeDefinition', 'Add-Type -Path']) assert.ok(!ps.includes(bad), bad);
  assert.equal((ps.match(/Add-Type(?! -AssemblyName UIAutomationClient, UIAutomationTypes;)/g) || []).length, 1, 'one fixed Win32 definition only (5.12 loads the built-in UI Automation, nothing compiled)');
  for (const op of ['ping', 'keys', 'desktop', 'volume', 'close_folders', 'caret_text']) assert.ok(ps.includes(`'${op}' {`), op);
  const caret = ps.slice(ps.indexOf("'caret_text' {"), ps.indexOf("'close_folders' {"));
  for (const bad of ['SendKeys', 'keybd_event', 'SetValue', 'Select(', 'Bring-Front']) assert.ok(!caret.includes(bad), `caret_text only reads: ${bad}`);
  assert.ok(caret.includes("$skip -contains $fp) { throw 'not_front' }"), 'Khalfoon\'s own window is never read');
  assert.ok(ps.includes("if ((Front-Pid) -ne $n) { throw 'not_front' }"), 'keys never go to a window that is not really in front');
  const bring = ps.indexOf('Bring-Front $a.pid'); const send = ps.indexOf('$shell.SendKeys($k)');
  assert.ok(bring > 0 && send > bring, 'the program is checked before any key is sent');
  assert.ok(ps.includes("default { throw 'bad_op' }"));
  if (process.platform === 'win32') {
    const check = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `$e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile('${SCRIPT.replace(/'/g, "''")}', [ref]$null, [ref]$e); if ($e.Count) { $e | ForEach-Object { $_.Message }; exit 1 }`], { encoding: 'utf8' });
    assert.equal(check.status, 0, check.stdout + check.stderr);
  }
});

test('every key in Khalfoun\'s table passes the helper\'s own key check, and odd strings do not', async () => {
  const ps = await readFile(SCRIPT, 'utf8');
  const m = ps.match(/\$s -notmatch '([^']+)'/);
  assert.ok(m, 'key check found');
  const allowed = new RegExp(m[1]);
  for (const [id, keys] of Object.entries(KEY_WIN)) assert.ok(allowed.test(keys) && keys.length <= 24, `${id}: ${keys}`);
  for (const bad of ['$(calc)', "'; calc; '", 'a;b', 'x`y', '(1)', '"q"']) assert.ok(!allowed.test(bad), bad);
});

test('a helper can be kept open longer than the Office helper (idleMs)', () => {
  const h = new OfficeHost({ tempDir: '.', platform: 'linux', idleMs: 45 * 60000 });
  assert.equal(h.idleMs, 45 * 60000);
  assert.equal(new OfficeHost({ tempDir: '.', platform: 'linux' }).idleMs, 10 * 60000);
});

/** A fake PowerShell for OfficeHost: answers each request line after `delay` ms. */
function fakeSpawn(spawned, delay = 0) {
  return () => {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => child.emit('exit');
    let buf = '';
    child.stdin.on('data', (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const req = JSON.parse(Buffer.from(buf.slice(0, nl), 'base64').toString('utf8'));
        buf = buf.slice(nl + 1);
        setTimeout(() => child.stdout.write(`${Buffer.from(JSON.stringify({ id: req.id, ok: true, data: 'pong' })).toString('base64')}\n`), delay);
      }
    });
    spawned.push(child);
    return child;
  };
}

test('two requests before the helper exists start ONE PowerShell (none left running), and «ready» follows the first answer', async () => {
  const spawned = [];
  const h = new OfficeHost({ tempDir: join(tmpdir(), `kh-${process.pid}`), platform: 'win32', scriptPath: SCRIPT, spawnFn: fakeSpawn(spawned, 5) });
  assert.equal(h.ready, false);
  const [a, b] = await Promise.all([h.call('ping', {}, 2000), h.call('ping', {}, 2000)]);
  assert.ok(a.ok && b.ok);
  assert.equal(spawned.length, 1);
  assert.equal(h.ready, true);
  h.stop();
  assert.equal(h.ready, false, 'a stopped helper is not ready');
});
