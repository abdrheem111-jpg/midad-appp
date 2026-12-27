// The review of 5.12, SHELL-9 + SECURITY-5, 6, 7: what people read about where the words, the voice
// and the names go is true for 5.12 as it is at the start, on every screen and in the approval papers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DEFAULT_VOICE } from '../src/core/settings-trim.js';
import { defaultMemory } from '../src/core/memory.js';
import { mainApp, NO_WINDOWS, SETTINGS } from './fixtures/whole-main/index.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const GOOGLE = /قوقل|Google/; const MICROSOFT = /مايكروسوفت|Microsoft/;

test('SHELL-9: the welcome says who hears him, who speaks for Khalfoon and what Claude gets', () => {
  const html = read('src/renderer/index.html');
  const card = html.slice(html.indexOf('id="onboarding"'), html.indexOf('id="settings"'));
  assert.doesNotMatch(card, /معلوماتك تبقى على جهازك/);
  for (const who of [GOOGLE, MICROSOFT, /Claude/, /أسماء طلابك/]) assert.match(card, who);
  // the box that hides the names says what happens while it is off (it is off at the start)
  assert.match(/<label class="check"><input id="k3-hidenames"[\s\S]*?<\/label>/.exec(html)[0], /لو مطفي/);
  assert.doesNotMatch(html, /صوته الحين/, 'since 5.12 «his voice now» is عبدالله');
});

test('SHELL-9: the line under «صوته» says that Microsoft gets his words', () => {
  const js = read('src/renderer/overlay.js');
  const note = js.slice(js.indexOf("$('voice-note').textContent ="), js.indexOf('renderOffline();', js.indexOf("$('voice-note').textContent =")));
  assert.equal(DEFAULT_VOICE, 'edge');
  assert.match(note, /p === 'edge' \? '[^']*مايكروسوفت/);
  assert.match(note, /Audar/);
});

test('SECURITY-7: the notebook never says «كل شي على جهازك» while its buttons send the note to Claude', () => {
  const js = read('src/notebook/notebook.js');
  assert.doesNotMatch(js + read('src/notebook/index.html'), /كل شي على جهازك/);
  const lines = [...js.matchAll(/setStatus\(aiAvailable \? ([A-Z_]+|'[^']*')/g)];
  assert.equal(lines.length, 2);
  assert.match(js, /ملاحظاتك محفوظة على جهازك، ولما تضغط أداة يروح نص الملاحظة لـ Claude/);
});

test('SECURITY-5: the phone page says where a photo and a voice go after the laptop', () => {
  const html = read('src/phone/index.html');
  assert.doesNotMatch(html, /لجهاز خلفون بس|في نفس الشبكة بس/);
  assert.match(/id="camstate">([^<]*)</.exec(html)[1], /التصحيح[^<]*Claude/);
  assert.match(html, /الصوت يروح لجهاز خلفون[^<]*قوقل/);
});

test('SECURITY-5, SECURITY-6: the papers for the school say the same as the record', () => {
  const parent = read('docs/approval/consent-parent.md');
  assert.doesNotMatch(parent, /ما يرسل اسم الطالب خارج الحاسوب/);
  for (const who of [GOOGLE, MICROSOFT, /Claude/, /ورقته/, /خارج عمان/, /إخفاء أسماء الطلاب/]) assert.match(parent, who);
  const abroad = read('docs/approval/consent-outside-oman.md');
  for (const who of [/كروم/, /Edge/, /Claude/, /ChatGPT/, /Azure/, /Audar/, /كشف أسماء/, /من البداية/]) assert.match(abroad, who);
  assert.doesNotMatch(abroad, /\(أسماء الطلاب مخفية\)/);
  const dpo = read('docs/approval/dpo.md');
  for (const where of ['%APPDATA%\\Khalfoun3', '%USERPROFILE%\\.claude\\projects', 'Documents\\خلفون', 'Pictures\\خلفون']) assert.ok(dpo.includes(where), where);
  assert.doesNotMatch(read('docs/approval/README.md'), /يخفي أسماء الطلاب قبل ما يرسل/);
  // while hiding the names is off at the start, no paper and no screen may promise that they are hidden
  assert.notEqual(defaultMemory().hideNames, true);
  for (const f of readdirSync(new URL('../docs/approval/', import.meta.url))) assert.doesNotMatch(read(`docs/approval/${f}`), /الاسم يطلع «طالب ١»\.$/m, f);
});

const quick = `const st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...x) => st(f, ms >= 8000 ? 60 : ms, ...x);`;
const news = new Function('a', `return (async () => { ${quick} await a.invoke('state:load'); await a.sleep(900); return a.events('notice').map((n) => n.text).filter((t) => /عبدالله/.test(t)); })()`);

test('SHELL-9: after an update from 5.11 he is told once that his voice changed, where it goes and how to go back', { skip: NO_WINDOWS }, async () => {
  const { mkdtemp } = await import('node:fs/promises'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
  const home = await mkdtemp(join(tmpdir(), 'kh-news-'));
  const files = { 'settings.json': { ...SETTINGS, settingsTrim: 1, voiceProvider: 'offline' }, 'memory.json': { version: 1, speak: true } };
  const first = await mainApp({ home, files, run: news });
  assert.equal(first.length, 1);
  for (const said of [MICROSOFT, /الإعدادات/, /صوته/]) assert.match(first[0], said);
  assert.deepEqual(await mainApp({ home, keep: true, run: news }), [], 'the next start');
  // a first start (nobody had another voice), and a teacher whose Khalfoon does not talk: nothing is said
  assert.deepEqual(await mainApp({ files: { 'settings.json': null, 'memory.json': { version: 1, speak: true } }, run: news }), []);
  assert.deepEqual(await mainApp({ files: { ...files, 'memory.json': { version: 1, speak: false } }, run: news }), []);
});
