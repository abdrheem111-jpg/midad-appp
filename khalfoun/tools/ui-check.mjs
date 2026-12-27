// End-to-end check of the overlay page in a real Chromium (browser preview
// mode, where actions are simulated). Usage: node tools/ui-check.mjs [outDir]
// Needs Playwright: npm i -D playwright && npx playwright install chromium

import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeWav } from '../src/renderer/wav.js';
import { startServer } from './serve.mjs';
import { buildScreenState } from '../src/core/screen-state.js';
import { TEXTBOOK_OCR, TEXTBOOK_FIGURE, SLIDE_TEXT } from '../tests/fixtures/screen-pages.js';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright غير مثبت. ثبّته بـ: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const outDir = process.argv[2] || 'ui-shots';
await mkdir(outDir, { recursive: true });
const server = await startServer(0);
const base = `http://127.0.0.1:${server.address().port}/`;
// A simulated microphone lets the voice path run for real: Chromium plays a
// generated file with speech-length sounds (about a second) separated by pauses.
const RATE = 16000;
const pattern = [];
for (let k = 0; k < 6; k += 1) pattern.push([1200, 0], [1000, 0.22]);
const total = pattern.reduce((n, [ms]) => n + (RATE * ms) / 1000, 0);
const samples = new Float32Array(total);
let pos = 0;
for (const [ms, amp] of pattern) {
  const n = (RATE * ms) / 1000;
  for (let i = 0; i < n; i += 1) samples[pos + i] = amp * Math.sin((2 * Math.PI * 200 * i) / RATE) * (0.6 + 0.4 * Math.sin(i / 300));
  pos += n;
}
const micFile = join(tmpdir(), `khalfoun-mic-${process.pid}.wav`);
await writeFile(micFile, encodeWav(samples, RATE));
const browser = await chromium.launch({ ...(process.env.KHALFOUN_CHROME ? { executablePath: process.env.KHALFOUN_CHROME } : {}), args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${micFile}`] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));

let step = 0;
async function check(name, fn) {
  step += 1;
  try {
    await fn();
    console.log(`ok ${step} - ${name}`);
  } catch (err) {
    problems.push(`${name}: ${err.message}`);
    console.log(`not ok ${step} - ${name}\n  ${err.message}`);
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const bubble = () => page.locator('#bubble-text').textContent();
const ready = () => page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 10000 });
const hear = async (text, wait = 900) => { await page.evaluate((t) => window.__khalfoun.hear(t), text); await page.waitForTimeout(wait); };

await page.goto(`${base}?avatar=2d&softgl=1`);
await ready();

await check('first run shows the permission screen with Khalfoun knocking', async () => {
  assert(await page.locator('#onboarding').isVisible(), 'onboarding hidden');
  await page.waitForTimeout(1500);
  assert((await bubble()).includes('أدخل'), `bubble: ${await bubble()}`);
  await page.screenshot({ path: `${outDir}/1-onboarding.png` });
});

await check('finishing onboarding stores name and level and greets by name', async () => {
  await page.fill('#ob-name', 'عبدالرحيم');
  await page.check('input[name="ob-level"][value="3"]');
  await page.click('input[name="ob-humor"][value="2"] + span');
  await page.click('#ob-go');
  await page.waitForTimeout(1500);
  assert(!(await page.locator('#onboarding').isVisible()), 'onboarding still visible');
  assert((await bubble()).includes('عبدالرحيم'), `bubble: ${await bubble()}`);
  const level = await page.evaluate(() => window.__khalfoun.brain.memory.data.level);
  assert(level === 3, `level ${level}`);
});

await check('open command runs an action and talks about it', async () => {
  await hear('افتح الحاسبة');
  assert((await bubble()).includes('الحاسبة'), `bubble: ${await bubble()}`);
  const last = await page.evaluate(() => window.__khalfoun.bridge._actions.at(-1));
  assert(last.type === 'open_app' && last.params.app === 'calculator', JSON.stringify(last));
  await page.screenshot({ path: `${outDir}/2-open.png` });
});

await check('two commands in one sentence run one after the other, and «سكرها» closes the last one', async () => {
  const before = await page.evaluate(() => window.__khalfoun.bridge._actions.length);
  await page.evaluate(() => window.__khalfoun.hear('افتح المفكرة وبعدين الرسام'));
  await page.waitForTimeout(2600);
  const acts = await page.evaluate((n) => window.__khalfoun.bridge._actions.slice(n), before);
  assert(acts.length === 2 && acts[0].params.app === 'notepad' && acts[1].params.app === 'paint', JSON.stringify(acts));
  await page.evaluate(() => window.__khalfoun.hear('سكرها'));
  await page.waitForTimeout(600);
  const last = await page.evaluate(() => window.__khalfoun.bridge._actions.at(-1));
  assert(last.type === 'close_app' && last.params.app === 'paint', JSON.stringify(last));
});

await check('dictation: badge, every sentence typed with punctuation, «خلاص» ends it', async () => {
  await page.evaluate(() => window.__khalfoun.hear('ابدأ الإملاء'));
  await page.waitForTimeout(400);
  assert(!(await page.evaluate(() => document.getElementById('dictation').hidden)), 'badge hidden');
  await page.screenshot({ path: `${outDir}/13-dictation.png` });
  const before = await page.evaluate(() => window.__khalfoun.bridge._actions.length);
  await page.evaluate(() => window.__khalfoun.hear('السلام عليكم فاصلة كيف حالك علامة استفهام'));
  await page.evaluate(() => window.__khalfoun.hear('افتح الحاسبة'));
  // 3.20.2: sentences other features know (sign words) are typed too while dictating
  await page.evaluate(() => window.__khalfoun.hear('عد للثلاثه'));
  await page.evaluate(() => window.__khalfoun.hear('اقلام فوق'));
  await page.waitForTimeout(800);
  const acts = await page.evaluate((n) => window.__khalfoun.bridge._actions.slice(n), before);
  assert(acts.length === 4 && acts[0].params.text === 'السلام عليكم، كيف حالك؟ ' && acts.slice(1).every((a) => a.type === 'type_text'), JSON.stringify(acts));
  await page.evaluate(() => window.__khalfoun.hear('خلاص'));
  await page.waitForTimeout(400);
  assert(await page.evaluate(() => document.getElementById('dictation').hidden), 'badge still shown');
});

await check('movement on command: right, stay, free', async () => {
  const x0 = await page.evaluate(() => { window.__khalfoun.motion.paused = false; return window.__khalfoun.motion.x; });
  await page.evaluate(() => window.__khalfoun.hear('روح يسار'));
  await page.waitForTimeout(3500);
  const x1 = await page.evaluate(() => window.__khalfoun.motion.x);
  assert(x1 < x0 - 150, `x ${x0} → ${x1}`);
  await page.evaluate(() => window.__khalfoun.hear('اثبت مكانك'));
  await page.waitForTimeout(300);
  assert((await page.evaluate(() => window.__khalfoun.motion.mode)) === 'focus', 'not staying');
  await page.evaluate(() => window.__khalfoun.hear('تحرك براحتك'));
  await page.waitForTimeout(300);
  assert(!(await page.evaluate(() => window.__khalfoun.motion.focus)), 'still focused');
});

await check('classroom: class list, random student, timer on screen, stars', async () => {
  await page.evaluate(() => window.__khalfoun.hear('أسماء الطلاب: أحمد، سعيد، مريم، فاطمة'));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__khalfoun.hear('اختار طالب'));
  await untilOn(page, () => /أحمد|سعيد|مريم|فاطمة/.test(document.getElementById('bubble-text').textContent), 4000);
  await page.evaluate(() => window.__khalfoun.hear('مؤقت دقيقة'));
  await untilOn(page, () => !document.getElementById('timer').hidden && /٠٠:٥٩|٠١:٠٠/.test(document.getElementById('timer').textContent), 3000);
  await page.screenshot({ path: `${outDir}/15-classroom-timer.png` });
  await page.evaluate(() => window.__khalfoun.hear('وقف المؤقت'));
  await untilOn(page, () => document.getElementById('timer').hidden, 2000);
  await page.evaluate(() => window.__khalfoun.hear('نجمة لمريم'));
  await untilOn(page, () => /مريم/.test(document.getElementById('bubble-text').textContent), 3000);
});

await check('living: a newly opened PDF gets a remark; chase and hide-and-seek games', async () => {
  await page.evaluate(() => window.__khalfoun.hear('تعال'));
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const k = window.__khalfoun;
    k.desktop.lastAny = -Infinity;
    k.desktop.lastByKind.clear();
    k.desktop.known = null;
    k.noticeWindows([{ id: 'n', x: 140, y: 250, w: 460, h: 300, t: 'المفكرة' }]);
    k.noticeWindows([{ id: 'n', x: 140, y: 250, w: 460, h: 300, t: 'المفكرة' }, { id: 'p', x: 700, y: 120, w: 500, h: 400, t: 'ورقة عمل.pdf - Adobe Acrobat' }]);
  });
  await untilOn(page, () => window.__khalfoun.lastReply?.situation === 'win_pdf', 3000);
  await page.evaluate(() => window.__khalfoun.hear('طاردني'));
  await untilOn(page, () => window.__khalfoun.game?.name === 'chase', 2000);
  const box = await page.locator('#stage').boundingBox();
  await page.mouse.move(box.x - 300, box.y + 50);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  await untilOn(page, () => window.__khalfoun.game?.score >= 1, 3000);
  await page.mouse.move(10, 10);
  await page.evaluate(() => window.__khalfoun.hear('غميضة'));
  await untilOn(page, () => document.getElementById('stage').classList.contains('hiding'), 8000);
  await page.screenshot({ path: `${outDir}/16-hide-and-seek.png` });
  const hid = await page.locator('#stage').boundingBox();
  await page.mouse.click(hid.x + hid.width / 2, hid.y + hid.height / 2);
  await untilOn(page, () => window.__khalfoun.lastReply?.situation === 'game_found', 3000);
  assert(!(await page.evaluate(() => document.getElementById('stage').classList.contains('hiding'))), 'still hiding');
});

await check('search and typing at full trust', async () => {
  await hear('دور لي عن مطاعم في مسقط');
  let last = await page.evaluate(() => window.__khalfoun.bridge._actions.at(-1));
  assert(last.type === 'search' && last.params.query === 'مطاعم في مسقط', JSON.stringify(last));
  await hear('اكتب السلام عليكم');
  last = await page.evaluate(() => window.__khalfoun.bridge._actions.at(-1));
  assert(last.type === 'type_text', JSON.stringify(last));
});

await check('reminder fires and he comes to say it', async () => {
  await hear('ذكرني بعد دقيقة بالصلاة', 2600);
  assert((await bubble()).includes('الصلاة'), `bubble: ${await bubble()}`);
});

await check('dragging him up and letting go makes him fall back to the floor', async () => {
  await page.waitForTimeout(800);
  const box = await page.locator('#stage').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 120, box.y - 250, { steps: 12 });
  const mid = await page.evaluate(() => ({ mode: window.__khalfoun.motion.mode, y: window.__khalfoun.motion.y }));
  assert(mid.mode === 'drag', `mode ${mid.mode}`);
  await page.mouse.up();
  await page.waitForTimeout(1600);
  const end = await page.evaluate(() => {
    const m = window.__khalfoun.motion;
    return { y: m.y, floor: m.floor, mode: m.mode, support: m.support, h: m.size.height };
  });
  const onFloor = Math.abs(end.y - end.floor) < 1 && !end.support;
  const onWindow = end.support && Math.abs(end.y + end.h - end.support.y) < 1;
  assert(onFloor || onWindow, `not standing anywhere: ${JSON.stringify(end)}`);
});

await check('double-click opens the command box; typed commands work', async () => {
  await page.waitForTimeout(3000);
  const box = await page.locator('#stage').boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(500);
  assert(await page.locator('#command').isVisible(), 'command box hidden');
  await page.fill('#command-input', 'كم الساعة');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  assert(/[٠-٩]/.test(await bubble()), `bubble: ${await bubble()}`);
  await page.screenshot({ path: `${outDir}/3-command.png` });
  await page.keyboard.press('Escape');
});

await check('voice button explains that speech is not installed in preview', async () => {
  await page.evaluate(() => window.__khalfoun.bridge._emit({ type: 'ptt' }));
  await page.waitForTimeout(1200);
  assert((await bubble()).length > 5, 'no reply');
});

await check('settings open by voice and show the action log', async () => {
  await hear('الصلاحيات');
  assert(await page.locator('#settings').isVisible(), 'settings hidden');
  const items = await page.locator('#st-log li').count();
  assert(items >= 3, `log items ${items}`);
  await page.screenshot({ path: `${outDir}/4-settings.png` });
  await page.click('#st-close');
});

await check('emotion and animation commands do not break anything', async () => {
  for (const t of ['قول نكتة', 'هههههه', 'ارقص', 'شاطر', 'انت غبي', 'روح نام', 'يا خلفون', 'خلني اركز', 'تعال', 'وقف']) await hear(t, 500);
  assert(await page.evaluate(() => typeof window.__khalfoun.brain.emotions.mood === 'number'), 'brain broken');
  await page.screenshot({ path: `${outDir}/5-after.png` });
});

await check('dropped above a window he lands and stands on it', async () => {
  await page.evaluate(() => { const k = window.__khalfoun; k.preview.move('notes', 140, 300); k.preview.move('browser', 900, 420); });
  await page.waitForTimeout(300);
  const box = await page.locator('#stage').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(370, 40, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(1500);
  const st = await page.evaluate(() => ({ support: window.__khalfoun.motion.support, y: window.__khalfoun.motion.y }));
  assert(st.support && st.support.id === 'notes' && st.y === 300 - 209, JSON.stringify(st));
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${outDir}/7-on-window.png` });
});

await check('yanking the window away makes him fall, complaining', async () => {
  await page.evaluate(() => window.__khalfoun.motion.paused = true);
  await page.evaluate(() => { window.__khalfoun.recentSituations.length = 0; window.__khalfoun.preview.move('notes', 140, 520); });
  await page.waitForTimeout(1600);
  const st = await page.evaluate(() => ({ support: window.__khalfoun.motion.support, mode: window.__khalfoun.motion.mode }));
  assert(!st.support || st.support.y !== 300, JSON.stringify(st));
  // He complains as the window goes; a landing remark may follow, so check what he said, not the last bubble.
  const said = await page.evaluate(() => [...window.__khalfoun.recentSituations]);
  assert(said.includes('slip'), `said: ${said.join(', ')} / bubble: ${await bubble()}`);
});

await check('closing the window under him drops him to what is below', async () => {
  await page.waitForTimeout(2500);
  const box = await page.locator('#stage').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(1100, 60, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(1500);
  let st = await page.evaluate(() => window.__khalfoun.motion.support);
  assert(st && st.id === 'browser', `should be on the browser window: ${JSON.stringify(st)}`);
  await page.evaluate(() => window.__khalfoun.preview.close('browser'));
  await page.waitForTimeout(1600);
  st = await page.evaluate(() => ({ support: window.__khalfoun.motion.support, y: window.__khalfoun.motion.y, floor: window.__khalfoun.motion.floor }));
  assert(!st.support && Math.abs(st.y - st.floor) < 1, JSON.stringify(st));
});

await check('turning off walking on windows hides them from him', async () => {
  await page.evaluate(() => { const k = window.__khalfoun; k.brain.memory.set({ walkOnWindows: false }); k.updateWindowWatch(); });
  const st = await page.evaluate(() => ({ climb: window.__khalfoun.motion.climb, platforms: window.__khalfoun.motion.platforms.length }));
  assert(st.climb === false && st.platforms === 0, JSON.stringify(st));
  await page.evaluate(() => { const k = window.__khalfoun; k.brain.memory.set({ walkOnWindows: true }); k.updateWindowWatch(); k.motion.paused = false; });
});

await check('maths quiz: question, typed answer, score at the end', async () => {
  await hear('اختبرني', 1200);
  const q = await bubble();
  assert(/[٠-٩]/.test(q) && q.includes('؟'), `question: ${q}`);
  const answer = await page.evaluate(() => window.__khalfoun.brain.quiz.current.answer);
  await page.evaluate(() => window.__khalfoun.motion.paused = true);
  const box = await page.locator('#stage').boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(400);
  await page.fill('#command-input', String(answer));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  assert(/صح|برافو|تمام|ما شاء الله/.test(await bubble()), `after right answer: ${await bubble()}`);
  await page.keyboard.press('Escape');
  await hear('وقف', 1200);
  assert(/١ من ١/.test(await bubble()), `end: ${await bubble()}`);
  await page.screenshot({ path: `${outDir}/8-quiz.png` });
});

await check('outfits: bisht on request, flag for National Day, and off again', async () => {
  await hear('البس البشت', 1000);
  assert(await page.evaluate(() => window.__khalfoun.character.costume) === 'bisht', 'no bisht');
  await page.screenshot({ path: `${outDir}/9-bisht.png` });
  await hear('ارفع العلم', 800);
  assert(await page.evaluate(() => window.__khalfoun.character.costume) === 'flag', 'no flag');
  await hear('شيل العلم', 800);
  assert(await page.evaluate(() => window.__khalfoun.character.costume) === null, 'outfit not removed');
});

await check('he responds kindly to how you feel', async () => {
  await hear('والله تعبان اليوم', 1200);
  const felt = await page.evaluate(() => window.__khalfoun.brain.memory.data.lastFeeling?.kind);
  assert(felt === 'tired' && (await bubble()).length > 10, `tired: ${felt} / ${await bubble()}`);
  await hear('نجحت في الامتحان', 1200);
  const won = await page.evaluate(() => window.__khalfoun.brain.memory.data.lastFeeling?.kind);
  assert(won === 'success' && (await bubble()).length > 10, `success: ${won} / ${await bubble()}`);
  await page.evaluate(() => window.__khalfoun.motion.paused = false);
});

await check('he makes sounds in a real browser and stays silent when muted', async () => {
  const before = await page.evaluate(() => window.__khalfoun.sounds.played);
  await hear('قول نكتة', 900);
  const after = await page.evaluate(() => window.__khalfoun.sounds.played);
  assert(after > before, `no sound played (${before} -> ${after})`);
  await hear('اسكت الأصوات', 900);
  const muted = await page.evaluate(() => window.__khalfoun.sounds.played);
  await hear('قول نكتة', 900);
  assert(await page.evaluate(() => window.__khalfoun.sounds.played) === muted, 'sound played while muted');
  await hear('شغل الأصوات', 600);
  assert(await page.evaluate(() => window.__khalfoun.sounds.enabled), 'sounds not back on');
});

await check('the 3D body draws every animation with every emotion and talks, then the 2D one comes back', async () => {
  const before = problems.length;
  const r = await page.evaluate(async () => {
    const k = window.__khalfoun;
    const { FACES } = await import('/src/renderer/character.js');
    const { ANIMATIONS } = await import('/src/renderer/animations.js');
    const kind = await k.character.use('3d');
    const canvas = document.querySelector('#stage canvas.khalfoun-3d');
    const errors = [];
    for (const emotion of Object.keys(FACES)) {
      k.character.setEmotion({ emotion, intensity: 3 });
      for (const [name, anim] of Object.entries(ANIMATIONS)) {
        try { k.character.setTalk(name.length % 2 ? 0.7 : 0); k.character.render(1 / 30, anim.pose(anim.dur * 0.4, 1)); } catch (err) { errors.push(`${emotion}/${name}: ${err.message}`); break; }
      }
    }
    k.character.setTalk(0);
    k.character.setEmotion({ emotion: 'calm', intensity: 1 });
    const back = await k.character.use('2d');
    return { kind, canvas: Boolean(canvas), errors, svg: Boolean(document.querySelector('#stage svg.khalfoun-svg')), left: Boolean(document.querySelector('#stage canvas')) };
  });
  assert(r.kind === '3d' && r.canvas, `3D did not start (${r.kind})`);
  assert(r.errors.length === 0, r.errors.slice(0, 3).join(' | '));
  assert(r.svg && !r.left, 'the 2D drawing did not come back cleanly');
  assert(problems.length === before, problems.slice(before).join(' | '));
});

await check('lip sync from a real voice never breaks his face (the teacher saw NaN errors the moment he spoke)', async () => {
  const before = problems.length;
  const r = await page.evaluate(async () => {
    const k = window.__khalfoun;
    await k.character.use('2d'); // these checks read the SVG
    const quiet = k.character.el.innerHTML;
    k.character.setTalk(0.8);
    await new Promise((res) => setTimeout(res, 150));
    const open = k.character.el.innerHTML !== quiet;
    for (const v of [0.1, 0.6, 0]) k.character.setTalk(v);
    await new Promise((res) => setTimeout(res, 300));
    return { html: k.character.el.innerHTML, open };
  });
  assert(!/NaN|Infinity/.test(r.html), 'the face has NaN after talking');
  assert(r.open, 'the mouth does not move with the voice');
  assert(problems.length === before, problems.slice(before).join(' | '));
});

await check('every expression with every animation draws without invalid values', async () => {
  const bad = await page.evaluate(async () => {
    const { FACES } = await import('/src/renderer/character.js');
    const { ANIMATIONS } = await import('/src/renderer/animations.js');
    const k = window.__khalfoun;
    const problems = [];
    for (const emotion of Object.keys(FACES)) {
      for (const intensity of [1, 3]) {
        k.character.setEmotion({ emotion, intensity, secondary: null });
        for (const [name, anim] of Object.entries(ANIMATIONS)) {
          for (const t of [0, anim.dur * 0.5]) k.character.render(1 / 60, anim.pose(t, 1));
          if (/NaN|Infinity|undefined/.test(k.character.el.innerHTML)) { problems.push(`${emotion}/${intensity}/${name}`); break; }
        }
      }
    }
    k.character.setEmotion({ emotion: 'calm', intensity: 1, secondary: null });
    return problems;
  });
  assert(bad.length === 0, `invalid drawing: ${bad.slice(0, 5).join(', ')}`);
});

await check('memory survives a reload (no onboarding the second time)', async () => {
  await page.waitForTimeout(900);
  await page.reload();
  await ready();
  await page.waitForTimeout(1200);
  assert(!(await page.locator('#onboarding').isVisible()), 'onboarding shown again');
  const name = await page.evaluate(() => window.__khalfoun.brain.memory.data.name);
  assert(name === 'عبدالرحيم', `name ${name}`);
});

// ---------------------------------------------------------------- wake word
const vpage = await browser.newPage({ viewport: { width: 1280, height: 760 } });
vpage.on('pageerror', (e) => problems.push(`voice page error: ${e.message}`));
vpage.on('console', (m) => { if (m.type() === 'error') problems.push(`voice console: ${m.text()}`); });
// (the fake microphone plays tones, not speech: Silero rightly says they are not a voice, so these
// scenarios run on the loudness detector; the 3.15 check below runs Silero itself)
await vpage.goto(`${base}?fakevoice=1&vad=energy`);
await vpage.evaluate(() => {
  localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
  localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', alwaysListen: true, humor: 1 }));
});
await vpage.reload();
await vpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
const vbubble = () => vpage.locator('#bubble-text').textContent();
/** Polls a condition in the page; returns true, or throws with the last error seen. */
async function until(fnSource, ms) {
  const end = Date.now() + ms;
  let lastErr = null;
  while (Date.now() < end) {
    try {
      if (await vpage.evaluate(fnSource)) return true;
    } catch (err) { lastErr = err; }
    await vpage.waitForTimeout(250);
  }
  if (lastErr) throw new Error(`while waiting: ${lastErr.message}`);
  return false;
}

await check('always-listening shows the mic badge and keeps the mic open', async () => {
  await vpage.waitForTimeout(800);
  assert(await vpage.locator('#ear').isVisible(), 'mic badge hidden');
  assert(await vpage.evaluate(() => window.__khalfoun.wake.active), 'listener not active');
});

await check('a sentence without his name is ignored; «يا خلفون افتح الحاسبة» runs at once', async () => {
  await vpage.evaluate(() => { window.__fakeTranscripts = ['كلام عادي عن التلفون', 'يا خلفون افتح الحاسبة']; });
  const ok = await until("window.__khalfoun.bridge._actions.some((a) => a.type === 'open_app' && a.params.app === 'calculator')", 20000);
  const calls = await vpage.evaluate(() => window.__khalfoun.bridge._transcribeCalls);
  assert(ok, `no action; transcribe calls: ${JSON.stringify(calls)}`);
  assert(calls.length >= 2 && calls.every((c) => c.purpose === 'wake' && c.bytes > 44), JSON.stringify(calls));
  const opened = await vpage.evaluate(() => window.__khalfoun.bridge._actions.filter((a) => a.type === 'open_app').length);
  assert(opened === 1, `opened ${opened} times`);
});

await check('just «يا خلفون» makes him answer and listen for the command', async () => {
  await vpage.waitForTimeout(1500);
  await vpage.evaluate(() => { window.__fakeTranscripts = ['يا خلفون', 'كم الساعة', 'خلاص']; window.__khalfoun.bridge._transcribeCalls.length = 0; });
  const ok = await until("window.__khalfoun.bridge._transcribeCalls.some((c) => c.purpose === 'command')", 25000);
  assert(ok, `never listened for a command: ${JSON.stringify(await vpage.evaluate(() => window.__khalfoun.bridge._transcribeCalls))}`);
  // In the session the next sentence is the command: the time comes back.
  const told = await until("/[٠-٩]/.test(document.getElementById('bubble-text').textContent)", 12000);
  assert(told, `bubble: ${await vbubble()}`);
  await vpage.screenshot({ path: `${outDir}/6-wake.png` });
});

await check('turning the setting off releases the microphone', async () => {
  await vpage.evaluate(() => { window.__khalfoun.brain.updateSettings({ alwaysListen: false }); window.__khalfoun.updateWake(); });
  assert(!(await vpage.evaluate(() => window.__khalfoun.wake.active)), 'still listening');
  assert(!(await vpage.locator('#ear').isVisible()), 'badge still shown');
});

await check('5.16: with a free ear his name is caught while he talks, and a sentence that is not for him stops going out', async () => {
  const hpage = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  hpage.on('pageerror', (e) => problems.push(`5.16 page error: ${e.message}`));
  await hpage.goto(`${base}?fakevoice=1&vad=energy&avatar=2d`);
  await hpage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', alwaysListen: false, humor: 1 }));
  });
  await hpage.reload();
  await hpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  await hpage.waitForTimeout(500);
  const r = await hpage.evaluate(async () => {
    const k = window.__khalfoun; const b = k.bridge; const wait = (ms) => new Promise((f) => { setTimeout(f, ms); });
    const out = {}; const wav = new Uint8Array(3200); const piece = new Float32Array(1360);
    b._emit({ type: 'hear', on: true, now: 'chrome', free: true, list: [{ name: 'chrome', usable: true, ready: true }] });
    out.line = document.getElementById('hear-now').textContent;
    k.endFollow(); window.__fakeLive = [];
    // the class talks: seven words and no name → no more of it goes out, and nothing is read afterwards
    k.wake.onSpeechStart(piece); await wait(20); k.wake.onSpeechFrame(piece);
    b._emit({ type: 'stt-partial', text: 'اليوم بنشرح درس الكسور ونحل التمارين مع' });
    const sent = b.stt.pushed; k.wake.onSpeechFrame(piece); k.wake.onSpeechFrame(piece);
    out.stopped = b.stt.cancelled === 1 && b.stt.pushed === sent && sent === 2720;
    await k.onWakeSentence(wav, wav, 3000);
    out.notRead = b._transcribeCalls.length === 0 && !k.inSession;
    // his name: seen before the sentence is over, and the sentence is not read a second time
    window.__fakeLive = [{ ok: true, text: 'يا خلفون افتح الحاسبة', service: 'chrome' }];
    k.wake.onSpeechStart(piece); await wait(20);
    b._emit({ type: 'stt-partial', text: 'يا خلفون افتح' });
    out.seen = document.getElementById('ear').classList.contains('heard');
    out.shown = document.getElementById('heard').textContent;
    await k.onWakeSentence(wav, wav, 1800);
    await wait(1500);
    out.opened = b._actions.filter((a) => a.type === 'open_app').map((a) => a.params.app);
    out.reads = b._transcribeCalls.length;
    return out;
  });
  assert(/أذن كروم/.test(r.line), r.line);
  assert(r.stopped && r.notRead, JSON.stringify(r));
  assert(r.seen && /افتح/.test(r.shown), JSON.stringify(r));
  assert(r.opened.length === 1 && r.opened[0] === 'calculator' && r.reads === 0, JSON.stringify(r));
  await hpage.close();
});

await check('3.15: Silero hears through the page; his own echo never interrupts him, the teacher does (barge-in, «اسكت», the smart pause)', async () => {
  const tpage = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  tpage.on('pageerror', (e) => problems.push(`3.15 page error: ${e.message}`));
  await tpage.goto(`${base}?fakevoice=1&avatar=2d`);
  await tpage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', alwaysListen: true, humor: 1 }));
  });
  await tpage.reload();
  await tpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  const K = (fn, arg) => tpage.evaluate(fn, arg);
  const until = (src, ms) => untilOn(tpage, src, ms).then(() => true, () => false);
  assert(await until('window.__khalfoun.turn.ready && window.__khalfoun.wake.neural && window.__khalfoun.wake.neural.stats.frames > 20', 15000), 'Silero not loaded or no mic frames through it');
  // the real model in the page's WebAssembly runtime: silence is not a voice
  const quiet = await K(async () => { const m = window.__khalfoun.wake.neural.model; let p = 0; for (let i = 0; i < 8; i += 1) p = await m.prob(new Float32Array(512)); return p; });
  assert(quiet < 0.2, `silence scored ${quiet}`);
  await K(() => { window.__notes = []; window.__khalfoun.bridge.note = (t) => window.__notes.push(String(t)); window.__khalfoun.wake.pause(); window.__khalfoun.endFollow(); });
  // he speaks (Windows voice: no output level, the echo is learned from the mic); his echo is called a voice too
  const echo = await K(() => {
    const k = window.__khalfoun; k.voiceOut.speaking = true; k.turn.begin();
    for (let i = 0; i < 300; i += 1) k.turn.onFrame(0.9, i % 14 < 11 ? 0.05 + 0.02 * Math.abs(Math.sin(i)) : 0.003, 0.003);
    return { speaking: k.voiceOut.speaking, notes: window.__notes.slice() };
  });
  assert(echo.speaking && !echo.notes.some((n) => /barge-in/.test(n)), `his own echo stopped him: ${JSON.stringify(echo)}`);
  // the teacher talks over him: he stops within ~a third of a second, opens his hand («تفضل») and listens
  const barge = await K(() => {
    const k = window.__khalfoun; let n = 0;
    while (k.voiceOut.speaking && n < 30) { k.turn.onFrame(0.95, 0.3, 0.003); n += 1; }
    return { n, speaking: k.voiceOut.speaking, status: k.statusNow, anim: k.animator.action?.name, notes: window.__notes.slice() };
  });
  assert(!barge.speaking && barge.n * 32 <= 400, `not stopped: ${JSON.stringify(barge)}`);
  assert(barge.status === 'listening' && barge.anim === 'present', JSON.stringify(barge));
  assert(barge.notes.some((n) => /^barge-in: voice/.test(n)), barge.notes.join('\n'));
  await tpage.screenshot({ path: `${outDir}/6b-barge-in.png` });
  // «اسكت» (too short to stop him by itself): the sentence is read and he stops
  const stop = await K(async () => {
    const k = window.__khalfoun; k.voiceOut.speaking = true; k.turn.begin();
    for (let i = 0; i < 60; i += 1) k.turn.onFrame(0.9, 0.05, 0.003);
    for (let i = 0; i < 4; i += 1) k.turn.onFrame(0.95, 0.3, 0.003);
    for (let i = 0; i < 8; i += 1) k.turn.onFrame(0.05, 0.002, 0.003);
    window.__fakeTranscripts = ['اسكت'];
    await k.onWakeSentence(new Uint8Array(3244), new Uint8Array(3244), 600);
    return { speaking: k.voiceOut.speaking, notes: window.__notes.slice() };
  });
  assert(!stop.speaking && stop.notes.some((n) => /barge-in: stop words/.test(n)), JSON.stringify(stop));
  // the smart pause: «افتح» … «الحاسبة» said with a pause becomes one command
  const opened0 = await K(() => window.__khalfoun.bridge._actions.filter((a) => a.type === 'open_app').length);
  await K(async () => {
    const k = window.__khalfoun; k.voiceOut.speaking = false; k.startSession();
    window.__fakeTranscripts = ['افتح'];
    await k.onWakeSentence(new Uint8Array(3244), new Uint8Array(3244), 600);
    window.__fakeTranscripts = ['الحاسبة'];
    await k.onWakeSentence(new Uint8Array(3244), new Uint8Array(3244), 900);
  });
  assert(await until("window.__khalfoun.bridge._actions.filter((a) => a.type === 'open_app' && a.params.app === 'calculator').length > 0", 4000), 'the two halves were not joined into «افتح الحاسبة»');
  const opened = await K(() => window.__khalfoun.bridge._actions.filter((a) => a.type === 'open_app').length);
  assert(opened === opened0 + 1, `opened ${opened - opened0} times`);
  assert((await K(() => window.__notes)).some((n) => /^turn: «افتح» sounds unfinished/.test(n)), 'no turn note');
  await K(() => { window.__khalfoun.endSession('words'); window.__khalfoun.wake.resume(); });
  await tpage.close();
});

// ---- the cloud keys (the person's own): status only, never the key itself
const apage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await apage.goto(`${base}?fakeclaude=1`);
await apage.evaluate(() => {
  localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
  localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1 }));
});
await apage.reload();
await apage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });

await check('the cloud keys section is in settings; keys are password fields', async () => {
  await apage.evaluate(() => window.__khalfoun.hear('افتح الاعدادات'));
  await apage.evaluate(() => document.getElementById('settings').hidden || true);
  const types = await apage.evaluate(() => [document.getElementById('cl-claude').type, document.getElementById('cl-azure').type]);
  assert(types[0] === 'password' && types[1] === 'password', JSON.stringify(types));
  const state = await apage.evaluate(() => document.getElementById('cl-claude-state').textContent);
  assert(/مضبوط|مفتاح/.test(state), state);
});
await apage.close();

/** Waits until `fn` is true on `pg`, or fails the check after `ms`. */
async function untilOn(pg, fn, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await pg.evaluate(fn).catch(() => false)) return;
    await pg.waitForTimeout(150);
  }
  throw new Error(`timed out waiting for: ${String(fn).slice(0, 120)}`);
}

// ----- one-click setup from the settings panel (simulated downloads)
const spage = await browser.newPage({ viewport: { width: 1280, height: 760 } });
spage.on('pageerror', (e) => problems.push(`setup page error: ${e.message}`));
await spage.goto(base);
await spage.evaluate(() => {
  localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 2, kidsMode: false }));
  localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1 }));
});
await spage.reload();
await spage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
const sbubble = () => spage.locator('#bubble-text').textContent();

await check('«جهّز الاستماع» opens the setup cards with sizes, balanced chosen', async () => {
  await spage.waitForTimeout(1200);
  await spage.evaluate(() => window.__khalfoun.hear('جهز الاستماع'));
  await untilOn(spage, () => !document.getElementById('settings').hidden);
  await untilOn(spage, () => document.getElementById('su-voice-pack').options.length === 3);
  const info = await spage.evaluate(() => ({
    state: document.getElementById('su-voice-state').textContent,
    pack: document.getElementById('su-voice-pack').value,
    labels: [...document.getElementById('su-voice-pack').options].map((o) => o.textContent),
  }));
  assert(info.state === 'غير مركّب', info.state);
  assert(info.pack === 'balanced', info.pack);
  assert(info.labels.some((l) => l.includes('٦٣٩ ميجا')), info.labels.join(' | '));
  await untilOn(spage, () => /تجهيز خلفون|اختار حجم/.test(document.getElementById('bubble-text').textContent), 4000).catch(async () => { throw new Error(`bubble: ${await sbubble()}`); });
});

await check('pressing «جهّز الاستماع» shows progress, then voice becomes ready', async () => {
  await spage.click('#su-voice-go');
  await untilOn(spage, () => !document.getElementById('su-progress').hidden);
  await untilOn(spage, () => /٪/.test(document.getElementById('su-progress-text').textContent));
  await spage.screenshot({ path: `${outDir}/11-setup-progress.png` });
  assert(await spage.evaluate(() => document.getElementById('su-voice-go').disabled), 'button stays enabled while busy');
  await untilOn(spage, () => document.getElementById('su-voice-state').textContent === 'جاهز', 8000);
  assert(await spage.evaluate(() => document.getElementById('su-progress').hidden), 'progress still shown');
  assert(!(await spage.evaluate(() => document.getElementById('st-listen').disabled)), 'always-listen still disabled');
  await untilOn(spage, () => /أسمعك|آذاني|أسمع/.test(document.getElementById('bubble-text').textContent), 4000).catch(async () => { throw new Error(`bubble: ${await sbubble()}`); });
  const calls = await spage.evaluate(() => window.__khalfoun.bridge._setup.calls);
  assert(JSON.stringify(calls) === '[["voice","balanced"]]', JSON.stringify(calls));
});

// ------------------------------------------------------------------ Khalfoun X: classroom joy
const xpage = await browser.newPage({ viewport: { width: 1366, height: 768 } });
xpage.on('pageerror', (e) => problems.push(`X page error: ${e.message}`));
xpage.on('console', (m) => { if (m.type() === 'error') problems.push(`X console: ${m.text()}`); });
await xpage.goto(`${base}?fakevoice=1`);
await xpage.evaluate(() => {
  localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
  localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1, classroom: { students: ['أحمد', 'مريم', 'سالم', 'فاطمة', 'خالد', 'نورة'], points: {}, picked: [] } }));
});
await xpage.reload();
await xpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
const xbubble = () => xpage.locator('#bubble-text').textContent();
const xhear = async (t, wait = 600) => { await xpage.evaluate((s) => window.__khalfoun.hear(s), t); await xpage.waitForTimeout(wait); };

await check('X: «احتفل» covers the screen with confetti and the canvas lets clicks through', async () => {
  await xhear('احتفل', 1200);
  const st = await xpage.evaluate(() => ({ on: document.querySelector('.fx-canvas').classList.contains('on'), parts: window.__khalfoun.effects.parts.length, pe: getComputedStyle(document.querySelector('.fx-canvas')).pointerEvents }));
  assert(st.on && st.parts > 50, JSON.stringify(st));
  assert(st.pe === 'none', st.pe);
  await xpage.screenshot({ path: `${outDir}/x1-confetti.png` });
});

await check('X: National Day flags and fireworks, then «شيل الزينة» clears the screen', async () => {
  await xhear('زينة العيد الوطني', 2600);
  const flags = await xpage.evaluate(() => window.__khalfoun.effects.parts.filter((p) => p.kind === 'flag').length);
  assert(flags === 7, `flags: ${flags}`);
  await xpage.screenshot({ path: `${outDir}/x2-national.png` });
  await xhear('شيل الزينة', 400);
  assert(await xpage.evaluate(() => !document.querySelector('.fx-canvas').classList.contains('on')), 'effects still on');
});

await check('X: every effect starts and draws without errors', async () => {
  for (const name of ['fireworks', 'rain', 'snow', 'lanterns', 'balloons', 'stars', 'hearts', 'bubbles']) {
    const ok = await xpage.evaluate((n) => window.__khalfoun.effects.play(n), name);
    assert(ok, name);
    await xpage.waitForTimeout(700);
    if (name === 'lanterns') await xpage.screenshot({ path: `${outDir}/x3-lanterns.png` });
  }
  await xpage.evaluate(() => window.__khalfoun.effects.stop());
});

await check('X: the name wheel spins and names the student only when it stops', async () => {
  await xhear('لف العجلة', 300);
  assert(await xpage.locator('.wheel-box').isVisible(), 'no wheel');
  const early = await xpage.evaluate(() => document.getElementById('bubble').hidden || !/العجلة|الدور|الحظ/.test(document.getElementById('bubble-text').textContent));
  assert(early, 'name said before the wheel stopped');
  await xpage.waitForTimeout(2600);
  await xpage.screenshot({ path: `${outDir}/x4-wheel-spinning.png` });
  await xpage.waitForTimeout(3400);
  const label = await xpage.locator('.wheel-label').textContent();
  const said = await xbubble();
  assert(said.includes(label), `wheel ${label} vs bubble ${said}`);
  await xpage.screenshot({ path: `${outDir}/x5-wheel-done.png` });
  // The slice under the pointer is the chosen name.
  const under = await xpage.evaluate(() => {
    const disc = document.querySelector('.wheel-disc');
    const m = /rotate\(([-\d.]+)deg\)/.exec(disc.style.transform);
    const names = [...disc.querySelectorAll('.wheel-name')].map((t) => t.textContent);
    const deg = ((360 - (Number(m[1]) % 360)) % 360);
    return names[Math.floor(deg / (360 / names.length))];
  });
  assert(under === label, `pointer at ${under}, label ${label}`);
  await xpage.click('.wheel-box');
});

await check('X: the camel race board moves the right camel and crowns the winner', async () => {
  await xhear('ابدأ سباق الهجن', 500);
  assert(await xpage.locator('.race-board').isVisible(), 'no race board');
  await xhear('نقطة للفريق الثاني', 300);
  await xhear('نقطة للفريق الثاني', 300);
  const scores = await xpage.locator('.race-score').allTextContents();
  assert(scores.join(',') === '٠,٢', scores.join(','));
  await xpage.waitForTimeout(900);
  await xpage.screenshot({ path: `${outDir}/x6-race.png` });
  for (let i = 0; i < 8; i += 1) await xpage.evaluate(() => window.__khalfoun.hear('نقطة للفريق الثاني'));
  await xpage.waitForTimeout(800);
  assert(await xpage.locator('.race-lane.winner').count() === 1, 'no winner lane');
  assert(/فاز|أبطال/.test(await xbubble()), await xbubble());
  await xpage.click('.race-board .race-close');
  assert(await xpage.locator('.race-board').count() === 0, 'race board still there');
  await xpage.evaluate(() => window.__khalfoun.effects.stop());
});

await check('X: «وضع الصف» makes Khalfoun big and the bubble bigger, «صغر نفسك» undoes it', async () => {
  await xhear('وضع الصف', 3000);
  const big = await xpage.evaluate(() => ({ cls: document.documentElement.classList.contains('classmode'), tf: document.getElementById('stage').style.transform, h: document.getElementById('stage').getBoundingClientRect().height }));
  assert(big.cls && /scale\(1\.9\)/.test(big.tf) && big.h > 350, JSON.stringify(big));
  await xpage.screenshot({ path: `${outDir}/x7-classmode.png` });
  await xhear('صغر نفسك', 500);
  assert(await xpage.evaluate(() => !document.documentElement.classList.contains('classmode')), 'still class mode');
});

await check('X: the guide lists the commands and a click puts one in the command box', async () => {
  await xhear('الدليل', 500);
  assert(await xpage.locator('#guide').isVisible(), 'guide hidden');
  const n = await xpage.locator('.guide-cmd').count();
  assert(n > 30, `only ${n} commands`);
  await xpage.screenshot({ path: `${outDir}/x8-guide.png` });
  await xpage.locator('.guide-cmd', { hasText: 'لف العجلة' }).click();
  assert(await xpage.locator('#guide').isHidden(), 'guide still open');
  assert((await xpage.inputValue('#command-input')) === 'لف العجلة', await xpage.inputValue('#command-input'));
  await xpage.keyboard.press('Escape');
});

await check('X: «حل من الكاميرا» opens the camera, sends a photo, shows the answer', async () => {
  await xpage.evaluate(() => { window.__fakeCamera = { ok: true, text: 'السؤال: ٢ + ٣\nالحل:\n١. نجمع ٢ و ٣\nالجواب: ٥', saved: true }; });
  await xhear('حل من الكاميرا', 1800);
  assert(await xpage.locator('.camera-panel').isVisible(), 'no camera panel');
  await untilOn(xpage, () => document.querySelector('.camera-video')?.videoWidth > 0, 8000);
  await xpage.click('.camera-panel button.primary');
  await untilOn(xpage, () => document.querySelector('.camera-answer') && !document.querySelector('.camera-answer').hidden, 5000);
  assert(/الجواب: ٥/.test(await xpage.locator('.camera-answer').textContent()), 'no answer');
  const sent = await xpage.evaluate(() => window.__khalfoun.bridge._chatCalls.find((c) => c.camera));
  assert(sent && sent.bytes > 1000, JSON.stringify(sent));
  await xpage.waitForTimeout(1200);
  assert(/دفتر/.test(await xbubble()), await xbubble());
  await xpage.screenshot({ path: `${outDir}/x9-camera.png` });
  await xpage.keyboard.press('Escape');
  assert(await xpage.locator('.camera-panel').count() === 0, 'camera panel still open');
  // The camera is released.
  assert(await xpage.evaluate(() => !window.__khalfoun.cameraPanel.stream), 'camera still on');
});

await check('X: the voice test runs sentence by sentence and scores what was understood', async () => {
  await xpage.evaluate(() => { window.__fakeTranscripts = ['افتح الحاسبة', 'ارفع الصوت', 'شي ثاني']; });
  await xhear('اختبر السمع', 600);
  assert(await xpage.locator('.voice-test').isVisible(), 'no voice test');
  for (let i = 0; i < 3; i += 1) {
    await xpage.click('.voice-test button.primary');
    await untilOn(xpage, new Function(`return document.querySelectorAll('.vt-list li').length >= ${i + 1}`), 20000);
  }
  const items = await xpage.locator('.vt-list li').allTextContents();
  assert(items[0].startsWith('✓') && items[1].startsWith('✓') && items[2].startsWith('✗'), items.join(' | '));
  for (let i = 3; i < 12; i += 1) await xpage.click('.voice-test button:has-text("تخطّ")');
  await xpage.waitForTimeout(400);
  assert(/فهمت ٦٧٪/.test(await xpage.locator('.vt-phrase').textContent()), await xpage.locator('.vt-phrase').textContent());
  await xpage.screenshot({ path: `${outDir}/x10-voicetest.png` });
  await xpage.keyboard.press('Escape');
});

await check('X: push-to-talk beeps and shows «سمعتك» with what was heard', async () => {
  await xpage.evaluate(() => { window.__fakeTranscripts = ['كم الساعة']; window.__khalfoun.sounds.setEnabled(true); window.__khalfoun.sounds.played = 0; });
  await xpage.click('#stage', { position: { x: 85, y: 100 } }).catch(() => {});
  await xpage.evaluate(() => document.getElementById('mic').click());
  await untilOn(xpage, () => !document.getElementById('heard').hidden, 30000);
  assert(/سمعتك: «كم الساعة»/.test(await xpage.locator('#heard').textContent()), await xpage.locator('#heard').textContent());
  assert(await xpage.evaluate(() => window.__khalfoun.sounds.played) >= 4, 'no beeps');
});

await check('X: the noise meter listens, shows a gauge and stops', async () => {
  await xhear('مقياس الهدوء', 1500);
  assert(await xpage.locator('.noise-box').isVisible(), 'no meter');
  assert(await xpage.evaluate(() => window.__khalfoun.noise.active), 'meter not active');
  await xpage.screenshot({ path: `${outDir}/x11-noise.png` });
  await xhear('وقف مقياس الهدوء', 300);
  assert(await xpage.locator('.noise-box').count() === 0, 'meter still shown');
});

await check('X: attendance by voice and the day list', async () => {
  await xhear('غايب أحمد ومريم', 400);
  // the bubble types its text out: wait for the last name
  for (let i = 0; i < 20 && !/مريم/.test(await xbubble()); i += 1) await new Promise((r) => setTimeout(r, 150));
  assert(/أحمد/.test(await xbubble()) && /مريم/.test(await xbubble()), await xbubble());
  await xhear('منو غايب اليوم', 400);
  // the bubble types its text out: wait for the whole line
  for (let i = 0; i < 20 && !/الغياب \(٢\)/.test(await xbubble()); i += 1) await new Promise((r) => setTimeout(r, 150));
  assert(/الغياب \(٢\)/.test(await xbubble()), await xbubble());
});

// The reading-aloud window (its own page).
const rpage = await browser.newPage({ viewport: { width: 1180, height: 780 } });
rpage.on('pageerror', (e) => problems.push(`reading page error: ${e.message}`));
rpage.on('console', (m) => { if (m.type() === 'error') problems.push(`reading console: ${m.text()}`); });
await rpage.goto(`${base}src/reading/index.html`);
await rpage.waitForFunction(() => window.__readingReady === true, null, { timeout: 10000 });

await check('X: the reading check records a student and marks the words', async () => {
  await rpage.selectOption('#samples', '1');
  await rpage.fill('#student', 'مريم');
  assert(!(await rpage.isDisabled('#go')), 'start disabled with a passage');
  await rpage.click('#go');
  assert(await rpage.locator('#step-read').isVisible(), 'reading step hidden');
  await rpage.click('#rec');
  await rpage.waitForTimeout(3500);
  await rpage.screenshot({ path: `${outDir}/x12-reading-rec.png` });
  await rpage.click('#rec');
  await rpage.waitForFunction(() => !document.getElementById('step-result').hidden, null, { timeout: 10000 });
  const r = await rpage.evaluate(() => window.__rdResult);
  assert(r.total > 20 && r.accuracy < 100 && r.accuracy > 80, JSON.stringify({ total: r.total, acc: r.accuracy }));
  assert(await rpage.locator('#res-words .w.bad').count() >= 2, 'no marked words');
  assert(/مريم/.test(await rpage.locator('#history').textContent()), 'no history');
  await rpage.screenshot({ path: `${outDir}/x13-reading-result.png`, fullPage: true });
});

// ------------------------------------------------------------------ writing, drawing, the voice session
const opage = await browser.newPage({ viewport: { width: 1366, height: 768 } });
opage.on('pageerror', (e) => problems.push(`office page error: ${e.message}`));
opage.on('console', (m) => { if (m.type() === 'error') problems.push(`office console: ${m.text()}`); });
await opage.goto(`${base}?fakevoice=1&avatar=2d`);
await opage.evaluate(() => {
  localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
  localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1 }));
});
await opage.reload();
await opage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
const obubble = () => opage.locator('#bubble-text').textContent();
const ohear = async (t, wait = 700) => { await opage.evaluate((s) => window.__khalfoun.hear(s), t); await opage.waitForTimeout(wait); };
const lastAction = () => opage.evaluate(() => { const a = window.__khalfoun.bridge._actions; return a[a.length - 1] || null; });

await check('W: «اكتب فقرة عن النخلة في الوورد» asks the cloud brain, then writes a Word document', async () => {
  await ohear('اكتب فقرة عن النخلة في الوورد', 2200);
  const call = await opage.evaluate(() => window.__khalfoun.bridge._chatCalls.find((c) => c.compose));
  assert(call && call.compose === 'text' && call.topic === 'النخلة', JSON.stringify(call));
  const a = await lastAction();
  assert(a && a.type === 'office_put' && a.params.app === 'word' && a.params.plan.blocks[0].text.includes('النخلة'), JSON.stringify(a));
  assert(/ملف جديد|الوورد/.test(await obubble()), await obubble());
});

await check('W: «افتح الوورد واكتب فقرة عن الماء» waits for Word before writing', async () => {
  await opage.evaluate(() => { window.__khalfoun.bridge._actions.length = 0; });
  await ohear('افتح الوورد واكتب فقرة عن الماء', 4200);
  const types = await opage.evaluate(() => window.__khalfoun.bridge._actions.map((x) => x.type));
  assert(types[0] === 'open_app' && types.includes('office_put'), types.join(','));
});

await check('W: drawing with no Office open lands on the screen in a hand-drawn style', async () => {
  await ohear('ارسم ٣ نجوم صفرا', 1500);
  const n = await opage.evaluate(() => window.__khalfoun.ink.items.filter((i) => i.kind === 'shape').length);
  assert(n === 3, `shapes on screen: ${n}`);
  assert(await opage.evaluate(() => document.querySelector('.ink-canvas').classList.contains('on')), 'ink hidden');
  await ohear('اكتب على الشاشة مرحبا يا طلاب', 1800);
  await ohear('اكتب معادلة س زائد اثنين يساوي خمسة', 2000);
  const texts = await opage.evaluate(() => window.__khalfoun.ink.items.filter((i) => i.kind === 'text').map((i) => i.text));
  const maths = await opage.evaluate(() => window.__khalfoun.ink.items.filter((i) => i.kind === 'math').map((i) => i.src)); // an equation is typeset (K3.4)
  assert(texts.includes('مرحبا يا طلاب') && maths.includes('س + ٢ = ٥'), `${texts.join(' | ')} / ${maths.join(' | ')}`);
  await opage.screenshot({ path: `${outDir}/w1-screen-ink.png` });
});

await check('W: «دور عليه» with no Office circles the spot under the mouse', async () => {
  await opage.mouse.move(900, 300);
  await ohear('دور عليه', 1200);
  const c = await opage.evaluate(() => window.__khalfoun.ink.items.at(-1));
  assert(c.kind === 'shape' && c.outline && Math.abs(c.x - 900) < 2 && Math.abs(c.y - 300) < 2, JSON.stringify(c));
});

await check('W: pen mode: the teacher draws with the mouse, then «امسح الشاشة» clears everything', async () => {
  await ohear('قلم', 600);
  assert(await opage.locator('.ink-bar').isVisible(), 'no pen toolbar');
  await opage.mouse.move(500, 500);
  await opage.mouse.down();
  for (let i = 1; i <= 10; i += 1) await opage.mouse.move(500 + i * 20, 500 - i * 8);
  await opage.mouse.up();
  const strokes = await opage.evaluate(() => window.__khalfoun.ink.items.filter((i) => i.kind === 'stroke').length);
  assert(strokes === 1, `strokes: ${strokes}`);
  await opage.screenshot({ path: `${outDir}/w2-pen.png` });
  await opage.keyboard.press('Escape');
  await opage.waitForTimeout(400);
  assert(await opage.locator('.ink-bar').count() === 0, 'toolbar still open');
  await ohear('امسح الشاشة', 400);
  assert(await opage.evaluate(() => window.__khalfoun.ink.items.length === 0), 'ink not cleared');
});

await check('W: «لون القلم أخضر» turns the pen green; he holds his marker while writing', async () => {
  await ohear('لون القلم أخضر', 700);
  assert(await opage.locator('.ink-bar').isVisible(), 'no pen toolbar');
  const color = await opage.evaluate(() => window.__khalfoun.ink.color);
  assert(color.toUpperCase() === '#2A9D5C', color);
  const sel = await opage.evaluate(() => getComputedStyle(document.querySelector('.ink-btn.swatch.sel')).getPropertyValue('--c').trim());
  assert(sel.toUpperCase() === '#2A9D5C', `selected swatch ${sel}`);
  await opage.keyboard.press('Escape');
  await opage.waitForTimeout(300);
  await ohear('اكتب على الشاشة السلام عليكم', 500);
  const pen = await opage.evaluate(() => document.querySelector('[data-part="pen"]').getAttribute('opacity'));
  assert(pen === '1', `marker opacity ${pen}`);
  await opage.screenshot({ path: `${outDir}/w3-marker.png` });
  await ohear('امسح الشاشة', 400);
});

await check('W: «حط دايرة على كلمة الماء» circles the word where it is on the screen', async () => {
  await opage.evaluate(() => { window.__fakeWords = [{ x: 400, y: 260, w: 120, h: 40, text: 'الماء' }, { x: 300, y: 500, w: 90, h: 40, text: 'النخلة' }]; });
  await ohear('حط دايرة على كلمة الماء', 1400);
  const m = await opage.evaluate(() => window.__khalfoun.ink.items.filter((i) => i.kind === 'mark'));
  assert(m.length === 1 && m[0].x === 400 && m[0].y === 260 && m[0].mark === 'circle', JSON.stringify(m));
  await ohear('ظلل كلمة النخلة', 1400);
  const h = await opage.evaluate(() => window.__khalfoun.ink.items.filter((i) => i.kind === 'mark').at(-1));
  assert(h.mark === 'highlight' && h.x === 300, JSON.stringify(h));
  await opage.screenshot({ path: `${outDir}/w4-marks.png` });
  await ohear('امسح الشاشة', 400);
});

// ----- the Claude mind (Khalfoun 2): a scripted Claude in the preview bridge
await check('M: linking the subscription in settings turns the Claude mind on', async () => {
  await opage.evaluate(() => window.__khalfoun.handle({ say: '' }));
  await opage.evaluate(async () => { await window.__khalfoun.bridge.mind.signIn(); });
  await opage.evaluate(async () => { const k = window.__khalfoun; await k.bridge.updateSettings({ mind: 'claude' }); k.brain.memory.set({ mind: 'claude' }); await k.mind.refresh(); k.renderMind(); });
  assert(await opage.evaluate(() => window.__khalfoun.mind.on), 'mind not on');
  await opage.evaluate(() => document.getElementById('settings').hidden = false);
  const state = await opage.locator('#md-state').textContent();
  assert(/مربوط/.test(state), state);
  await opage.screenshot({ path: `${outDir}/m1-settings.png` });
  await opage.evaluate(() => document.getElementById('settings').hidden = true);
});

await check('M: every sentence goes to Claude with its context; Claude\'s words show and his feeling plays', async () => {
  await opage.evaluate(() => {
    window.__fakeMind = (t) => [{ ui: 'feel', payload: { feeling: 'excited' } }, { text: 'حاضر يا أستاذ، بفتح الوورد.' }, { text: 'تم، الوورد مفتوح.' }];
  });
  await ohear('افتح لي ملف وورد جديد عشان أكتب الدرس', 900);
  const asks = await opage.evaluate(() => window.__khalfoun.bridge._mindAsks.at(-1));
  assert(asks.text.includes('ملف وورد'), JSON.stringify(asks));
  assert(asks.context.via === 'voice', JSON.stringify(asks.context));
  const b = await obubble();
  assert(/تم، الوورد مفتوح|حاضر/.test(b), b);
  const mood = await opage.evaluate(() => window.__khalfoun.mind.mood);
  assert(mood === 'excited', mood);
});

await check('3.13: Claude\'s streamed reply: the first sentence is said and shown at once, the bubble grows, nothing twice', async () => {
  await opage.evaluate(() => {
    const v = window.__khalfoun.voiceOut;
    window.__said = []; window.__fillers = [];
    window.__voiceWas = { enabled: v.enabled, queue: v.queue, filler: v.filler };
    v.enabled = true;
    v.queue = (t) => { window.__said.push(t); return true; };
    v.filler = (t) => { window.__fillers.push(t); return true; };
    window.__fakeMind = () => [{ delta: '[happy] هلا يا أستاذ. اليوم ' }, { wait: 900 }, { delta: 'بنحل المسألة مع بعض.' }, { text: '[happy] هلا يا أستاذ. اليوم بنحل المسألة مع بعض.' }];
  });
  await opage.evaluate(() => window.__khalfoun.hear('اشرح لي المسألة الأولى', { t0: Date.now() }));
  await opage.waitForTimeout(450);
  const early = await obubble();
  assert(/^هلا يا أستاذ\.?$/.test(early.trim()), `first sentence not shown at once: «${early}»`);
  assert((await opage.evaluate(() => window.__said.join('|'))) === 'هلا يا أستاذ.', 'first sentence not said at once: ' + (await opage.evaluate(() => JSON.stringify(window.__said))));
  await opage.waitForTimeout(1300);
  const full = await obubble();
  assert(/هلا يا أستاذ\. اليوم بنحل المسألة مع بعض/.test(full), full);
  const said = await opage.evaluate(() => window.__said.join('\n'));
  assert(said === 'هلا يا أستاذ.\nاليوم بنحل المسألة مع بعض.', said);
  assert((await opage.evaluate(() => window.__fillers.length)) === 0, 'a waiting phrase although the reply was ready');
});

await check('3.13: no first sentence ~700 ms after the teacher stopped: one short waiting phrase', async () => {
  await opage.evaluate(() => {
    window.__said = []; window.__fillers = [];
    window.__fakeMind = () => [{ wait: 1500 }, { text: 'لقيت الملف.' }];
  });
  await opage.evaluate(() => window.__khalfoun.hear('دور لي ملف درس الكسور', { t0: Date.now() }));
  await opage.waitForTimeout(1100);
  const f = await opage.evaluate(() => window.__fillers);
  assert(f.length === 1 && /لحظة|دقيقة|خلني|ثواني/.test(f[0]), JSON.stringify(f));
  await opage.waitForTimeout(900);
  await opage.evaluate(() => { const v = window.__khalfoun.voiceOut; Object.assign(v, window.__voiceWas); });
});

await check('M: Claude writes and circles exactly where it decided on the screen; Khalfoun holds his pen', async () => {
  await opage.evaluate(() => {
    window.__fakeMind = () => [
      { ui: 'ink', payload: { op: 'write', text: 'أحسنت يا سالم', at: { x: 900, y: 200 }, color: 'green' } },
      { ui: 'ink', payload: { op: 'mark', boxes: [{ x: 500, y: 400, w: 120, h: 40 }], mark: 'circle', color: 'red' } },
      { text: 'كتبتها وحطيت دايرة.' },
    ];
  });
  await ohear('اكتب أحسنت يا سالم فوق، وحط دايرة على الجواب', 1000);
  const items = await opage.evaluate(() => window.__khalfoun.ink.items.map((i) => ({ kind: i.kind, x: Math.round(i.x), y: Math.round(i.y), text: i.text || '' })));
  const t = items.find((i) => i.kind === 'text');
  assert(t && t.text === 'أحسنت يا سالم' && t.x < 900 && t.y > 200, JSON.stringify(items));
  assert(items.some((i) => i.kind === 'mark' && i.x === 500 && i.y === 400), JSON.stringify(items));
  const pen = await opage.evaluate(() => document.querySelector('[data-part="pen"]').getAttribute('opacity'));
  assert(pen === '1', `pen ${pen}`);
  await opage.screenshot({ path: `${outDir}/m2-ink.png` });
  await ohear('امسح الشاشة', 300); // instant, not sent to Claude
  assert((await opage.evaluate(() => window.__khalfoun.ink.items.length)) === 0, 'not cleared');
  const last = await opage.evaluate(() => window.__khalfoun.bridge._mindAsks.at(-1).text);
  assert(!/امسح/.test(last), 'clear went to Claude');
});

await check('M: a new drawing never lands on the old one (the teacher saw drawings drawn over each other)', async () => {
  const tri = (dx) => ({ ui: 'ink', payload: { op: 'sketch', color: 'blue', shapes: [
    { type: 'polygon', points: [{ x: 700 + dx, y: 520 }, { x: 980 + dx, y: 520 }, { x: 840 + dx, y: 300 }], closed: true, labels: ['أ', 'ب', 'ج'] },
    { type: 'math', x: 840 + dx, y: 580, expr: 'س^٢ + ص^٢ = ع^٢', size: 40 },
  ] } });
  await opage.evaluate(() => { window.__khalfoun.ink.clear(); });
  for (const [i, words] of ['ارسم مثلث قائم', 'ارسم مثلث ثاني', 'ارسم مثلث ثالث'].entries()) {
    await opage.evaluate(({ step, i }) => { window.__fakeMind = () => [step, { text: `رسمت ${i + 1}.` }]; }, { step: tri(i * 8), i });
    await ohear(words, 900);
  }
  const boxes = await opage.evaluate(() => {
    const st = window.__khalfoun.board.state;
    return st.objects.filter((o) => o.kind === 'drawing' && !o.hidden).map((o) => o.rect);
  });
  assert(boxes.length === 3, JSON.stringify(boxes));
  const hit = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 && w * h > 0.06 * Math.min(a.w * a.h, b.w * b.h); };
  for (let i = 0; i < 3; i += 1) for (let j = i + 1; j < 3; j += 1) assert(!hit(boxes[i], boxes[j]), `drawings ${i} and ${j} overlap: ${JSON.stringify(boxes)}`);
  const me = await opage.evaluate(() => { const b = document.getElementById('stage').getBoundingClientRect(); return { x: b.left / innerWidth, y: b.top / innerHeight, w: b.width / innerWidth, h: b.height / innerHeight }; });
  for (const b of boxes) assert(!hit(b, me), `a drawing covers Khalfoun: ${JSON.stringify(b)} / ${JSON.stringify(me)}`);
  await opage.screenshot({ path: `${outDir}/m-no-overlap.png` });
  await ohear('امسح الشاشة', 300);
});

await check('M: the next question\'s solution: the previous one shrinks aside with a tag, «رجّع السابق» brings it back', async () => {
  await opage.evaluate(() => window.__khalfoun.ink.clear());
  const deck = (a, b) => ({ title: 'حل', steps: [
    { shapes: [{ type: 'math', x: 760, y: 260, expr: a, size: 46, align: 'eq' }], say: 'أول خطوة' },
    { shapes: [{ type: 'math', x: 760, y: 340, expr: b, size: 46, align: 'eq' }], say: 'ثاني خطوة' },
    { shapes: [{ type: 'math', x: 760, y: 420, expr: b, size: 46, align: 'eq' }], say: 'ثالث خطوة' },
  ] });
  await opage.evaluate((d) => window.__khalfoun.stepsDeck.start(d), deck('٢س + ٣ = ١١', '٢س = ٨'));
  await opage.waitForTimeout(400);
  await opage.evaluate((d) => window.__khalfoun.stepsDeck.start(d), deck('٣ص - ٤ = ٨', '٣ص = ١٢'));
  await opage.waitForTimeout(900);
  const st = await opage.evaluate(() => window.__khalfoun.board.state.objects.filter((o) => !o.hidden && o.rect).map((o) => ({ id: o.id, kind: o.kind, thumb: Boolean(o.thumb), rect: o.rect })));
  const hit = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 && w * h > 0.06 * Math.min(a.w * a.h, b.w * b.h); };
  const ink = st.filter((o) => ['steps', 'drawing'].includes(o.kind));
  assert(ink.length === 2, JSON.stringify(st));
  assert(!hit(ink[0].rect, ink[1].rect), `the two solutions overlap: ${JSON.stringify(ink)}`);
  const moved = await opage.locator('.board-thumb-tag').count() + (ink.some((o) => !o.thumb && o.kind === 'drawing') ? 1 : 0);
  assert(moved >= 1, 'the previous solution was neither moved nor shrunk with a tag');
  await opage.screenshot({ path: `${outDir}/m-next-solution.png` });
  if (await opage.locator('.board-thumb-tag').count()) {
    await ohear('رجع السابق', 500);
    const back = await opage.evaluate(() => window.__khalfoun.board.state.objects.find((o) => o.kind === 'drawing' && !o.hidden));
    assert(back && !back.thumb, `not brought back: ${JSON.stringify(back)}`);
    await opage.screenshot({ path: `${outDir}/m-previous-back.png` });
  }
  await opage.evaluate(() => window.__khalfoun.onPhoneCommand('clear'));
  await ohear('امسح الشاشة', 300);
});

await check('3D: a solid builds itself, sways, shows dashed hidden edges, unfolds into its net, and works out its volume', async () => {
  const pixels = () => opage.evaluate(() => { const c = document.querySelector('.solid-canvas'); if (!c) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 40) n += 1; return n / (d.length / 16); });
  await ohear('ارسم متوازي مستطيلات ٥ في ٣ في ٤ سم واحسب حجمه', 0);
  await opage.waitForTimeout(120);
  assert(await opage.locator('.solid-card').isVisible(), 'no 3D card');
  const early = await pixels();
  await opage.waitForTimeout(3000);
  const built = await pixels();
  assert(built > early * 1.5 && built > 0.05, `it does not build up (${early.toFixed(3)} → ${built.toFixed(3)} of the card)`);
  const lines = await opage.locator('.solid-line').allTextContents();
  assert(lines.some((l) => /٦٠/.test(l)), `the volume 60 is not worked out: ${lines.join(' | ')}`);
  assert(/٦ أوجه/.test(await opage.locator('.solid-counts').textContent()), 'faces / edges / vertices not counted');
  await opage.screenshot({ path: `${outDir}/3d-cuboid.png` });
  // the card is a board object and keeps clear of Khalfoun
  const card = await opage.evaluate(() => { const b = document.querySelector('.solid-card').getBoundingClientRect(); const k = document.getElementById('stage').getBoundingClientRect(); return { hit: !(b.right < k.left || k.right < b.left || b.bottom < k.top || k.bottom < b.top), obj: Boolean(window.__khalfoun.board.state.objects.find((o) => o.kind === 'solid')) }; });
  assert(card.obj, 'the 3D card is not on the lesson board');
  // the net
  await ohear('افرد المجسم', 1200);
  await opage.screenshot({ path: `${outDir}/3d-unfolding.png` });
  await opage.waitForTimeout(1600);
  await opage.screenshot({ path: `${outDir}/3d-net.png` });
  await ohear('رجعه', 2600);
  // turn it with the mouse
  const box = await opage.locator('.solid-canvas').boundingBox();
  const before = await opage.evaluate(() => document.querySelector('.solid-canvas').toDataURL().length);
  await opage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await opage.mouse.down(); await opage.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 30, { steps: 6 }); await opage.mouse.up();
  await opage.waitForTimeout(200);
  const after = await opage.evaluate(() => document.querySelector('.solid-canvas').toDataURL().length);
  assert(before !== after, 'dragging does not turn it');
  // round solids
  await ohear('ارسم اسطوانه نصف قطرها ٢ وارتفاعها ٥', 2800);
  await opage.screenshot({ path: `${outDir}/3d-cylinder.png` });
  await ohear('افرد المجسم', 3000);
  await opage.screenshot({ path: `${outDir}/3d-cylinder-net.png` });
  await ohear('ارسم مخروط نق ٣ وارتفاعه ٤', 2800);
  await ohear('احسب المساحه الكليه', 2200);
  await opage.screenshot({ path: `${outDir}/3d-cone.png` });
  await ohear('افرد المجسم', 3000);
  await opage.screenshot({ path: `${outDir}/3d-cone-net.png` });
  // a frame costs little (it is redrawn 60 times a second while it moves)
  const ms = await opage.evaluate(() => { const v = window.__khalfoun.solidView; const t0 = performance.now(); for (let i = 0; i < 30; i += 1) v.draw(1); return (performance.now() - t0) / 30; });
  assert(ms < 8, `a frame takes ${ms.toFixed(1)} ms`);
  await ohear('ارسم هرم رباعي', 2800);
  await opage.screenshot({ path: `${outDir}/3d-pyramid.png` });
  await ohear('سكر المجسم', 300);
  assert(!(await opage.locator('.solid-card').count()), 'not closed');
  // an idle card rests: after its few seconds of sway no frame is drawn any more
  await ohear('ارسم مكعب طوله ٣', 0);
  await opage.waitForTimeout(9000);
  assert(await opage.evaluate(() => window.__khalfoun.solidView.raf === 0), 'the card keeps drawing frames while nothing moves');
  await ohear('امسح الشاشة', 300);
  assert(!(await opage.locator('.solid-card').count()), '«امسح الشاشة» left the 3D card');
});

await check('Plane: axes grow, points pop with their coordinates, a triangle is reflected, turned, enlarged and slid with the rule written; 3D axes with a point', async () => {
  await ohear('افتح المستوى الاحداثي', 1100);
  assert(await opage.locator('.plane-card').isVisible(), 'no plane card');
  await ohear('حدد النقطه ٢ و ٣', 900);
  await ohear('حدد النقطه سالب ٤ و ١', 900);
  await opage.screenshot({ path: `${outDir}/plane-points.png` });
  await ohear('امسح المستوى', 200);
  await ohear('ارسم مثلث رؤوسه (١،١) (٤،١) (١،٣)', 1500);
  await ohear('اعكسه حول محور السينات', 1300);
  await opage.screenshot({ path: `${outDir}/plane-reflect-moving.png` });
  await opage.waitForTimeout(2600);
  const work = await opage.locator('.plane-line').allTextContents();
  assert(work.some((l) => /محور السينات/.test(l)) && work.some((l) => /س، −ص/.test(l)), `the rule is not written: ${work.join(' | ')}`);
  assert(work.some((l) => /أ′\(١، −١\)/.test(l)), `the image's coordinates are wrong: ${work.join(' | ')}`);
  await opage.screenshot({ path: `${outDir}/plane-reflect.png` });
  // two moves then «رجعه»: back to the first move's image (not the second's)
  await ohear('دوره ٩٠ درجه', 2800);
  await ohear('رجعه', 300);
  assert(await opage.evaluate(() => window.__khalfoun.planeView.items.shapes.at(-1).T.kind) === 'reflect', '«رجعه» after two moves did not go back to the reflection');
  await ohear('رجعه', 300);
  await ohear('دوره ٩٠ درجه', 1300);
  await opage.screenshot({ path: `${outDir}/plane-rotate-moving.png` });
  await opage.waitForTimeout(2400);
  await opage.screenshot({ path: `${outDir}/plane-rotate.png` });
  await ohear('رجعه', 300);
  await ohear('كبره بمعامل ٢', 3400);
  await opage.screenshot({ path: `${outDir}/plane-dilate.png` });
  await ohear('رجعه', 300);
  await ohear('اسحبه ٣ يمين و ٢ تحت', 3400);
  await opage.screenshot({ path: `${outDir}/plane-translate.png` });
  await ohear('ارسم ص = ٢س + ١', 1800);
  await opage.screenshot({ path: `${outDir}/plane-function.png` });
  const ms = await opage.evaluate(() => { const v = window.__khalfoun.planeView; const t0 = performance.now(); for (let i = 0; i < 30; i += 1) v.draw2d(performance.now()); return (performance.now() - t0) / 30; });
  assert(ms < 10, `a frame takes ${ms.toFixed(1)} ms`);
  await ohear('افتح المستوى الاحداثي ثلاثي الابعاد', 1100);
  await ohear('حدد النقطه (٢، ٣، ٤)', 1800);
  await opage.screenshot({ path: `${outDir}/plane-3d.png` });
  await opage.waitForTimeout(6500);
  assert(await opage.evaluate(() => window.__khalfoun.planeView.raf === 0), 'the plane keeps drawing while nothing moves');
  // a transformation asked in 3D: the flat plane comes back with the point
  await ohear('اعكسه حول محور السينات', 2800);
  assert(await opage.evaluate(() => window.__khalfoun.planeView.spec.mode === '2d' && window.__khalfoun.planeView.items.shapes.length === 1), 'a move in 3D lost the point');
  await opage.screenshot({ path: `${outDir}/plane-from-3d.png` });
  await ohear('سكر المستوى', 300);
  assert(!(await opage.locator('.plane-card').count()), 'not closed');
});

await check('M: before something risky Claude asks; «ايه» by voice answers it', async () => {
  await opage.evaluate(() => {
    window.__mindResults = [];
    window.__fakeMind = () => [{ ui: 'ask', payload: { question: 'أسكّر الوورد بدون حفظ؟' } }, { text: 'تمام.' }];
  });
  await opage.evaluate(() => { window.__khalfoun.hear('سكر الوورد'); });
  await opage.waitForTimeout(400);
  assert(await opage.locator('#bubble-choices').isVisible(), 'no yes/no buttons');
  await opage.screenshot({ path: `${outDir}/m3-ask.png` });
  await ohear('ايه', 500);
  const r = await opage.evaluate(() => window.__mindResults);
  assert(r.length === 1 && r[0].result.answer === 'yes', JSON.stringify(r));
  assert(!(await opage.locator('#bubble-choices').isVisible()), 'buttons stayed');
});

await check('Book plane: «حل» on a question in the activity book draws on the book\'s own axes, not on a white card (the teacher saw a white page)', async () => {
  // a page of the activity book on the screen: its axes cross at (700, 380), one square = 36 px
  await opage.evaluate(() => {
    const book = document.createElement('div'); book.id = 'fake-book';
    Object.assign(book.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', zIndex: '0', background: '#fffdf6', pointerEvents: 'none' });
    let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">';
    for (let i = -7; i <= 7; i += 1) { svg += `<line x1="${700 + i * 36}" y1="${380 - 7 * 36}" x2="${700 + i * 36}" y2="${380 + 7 * 36}" stroke="#cfe0c9"/><line x1="${700 - 7 * 36}" y1="${380 + i * 36}" x2="${700 + 7 * 36}" y2="${380 + i * 36}" stroke="#cfe0c9"/>`; }
    svg += '<line x1="448" y1="380" x2="952" y2="380" stroke="#000" stroke-width="2"/><line x1="700" y1="128" x2="700" y2="632" stroke="#000" stroke-width="2"/></svg>';
    book.innerHTML = svg; document.body.prepend(book);
    window.__mindResults = [];
    window.__fakeMind = () => [{ ui: 'plane', payload: { op: 'show', grid: { origin: { x: 700, y: 380 }, ux: 36, uy: 36, note: { x: 990, y: 140 } }, shape: { kind: 'triangle', points: [{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 1, y: 3 }] }, transform: { kind: 'reflect', line: 'y' } } }, { text: 'هذا الانعكاس على مستوى الكتاب.' }];
  });
  await ohear('حل السؤال الثاني', 3400);
  assert(!(await opage.locator('.plane-card').count()), 'a white card opened instead of the book');
  assert(await opage.locator('.plane-book').count() === 1, 'nothing drawn on the book');
  const at = await opage.evaluate(() => { const v = window.__khalfoun.bookPlane; const F = v.frame2d(); const cv = v.canvas.getBoundingClientRect(); return { x: F.X(-4), y: F.Y(1), cv: [cv.left, cv.top, cv.width, cv.height], bg: getComputedStyle(v.root).backgroundColor, pe: getComputedStyle(v.root).pointerEvents }; });
  assert(Math.abs(at.x - (700 - 4 * 36)) < 0.5 && Math.abs(at.y - (380 - 36)) < 0.5, `the image's vertex is not on the book's square: ${JSON.stringify(at)}`);
  assert(at.cv[0] === 0 && at.cv[1] === 0, 'the drawing is not lined up with the screen');
  assert(/rgba\(0, 0, 0, 0\)|transparent/.test(at.bg) && at.pe === 'none', `the book is covered or the clicks are blocked: ${at.bg} ${at.pe}`);
  const work = await opage.locator('.plane-book .plane-line').allTextContents();
  assert(work.some((l) => /محور الصادات/.test(l)), `the rule is not written beside: ${work.join(' | ')}`);
  await opage.screenshot({ path: `${outDir}/plane-on-book.png` });
  // the next step of the same question goes on the book too (no on_book again)
  await opage.evaluate(() => { window.__fakeMind = () => [{ ui: 'plane', payload: { op: 'show', transform: { kind: 'translate', dx: 0, dy: -4 } } }, { text: 'تم.' }]; });
  await ohear('بعدين اسحبه ٤ تحت', 3200);
  assert(await opage.evaluate(() => window.__khalfoun.bookPlane.items.shapes.at(-1).T.kind) === 'translate' && !(await opage.locator('.plane-card').count()), 'the next move left the book');
  await ohear('امسح الشاشة', 300);
  assert(!(await opage.locator('.plane-book').count()), '«امسح الشاشة» left the drawing on the book');
  await opage.evaluate(() => { document.getElementById('fake-book')?.remove(); delete window.__fakeMind; });
});

await check('M: Claude runs a ready classroom feature; when Claude is offline the classic engine answers', async () => {
  await opage.evaluate(() => { window.__mindResults = []; window.__fakeMind = () => [{ ui: 'classroom', payload: { command: 'احتفل' } }, { text: 'يلا نحتفل!' }]; });
  await ohear('الطلاب حلوا كلهم صح، سو لهم شي حلو', 900);
  const r = await opage.evaluate(() => window.__mindResults[0]);
  assert(r && r.result.understood === true, JSON.stringify(r));
  await opage.evaluate(() => { window.__fakeMind = () => [{ error: 'offline' }]; });
  await ohear('كم الساعة', 900);
  const sit = await opage.evaluate(() => window.__khalfoun.lastReply?.situation);
  assert(/time/.test(sit || ''), `classic answer: ${sit}`);
  await opage.evaluate(async () => { const k = window.__khalfoun; await k.bridge.updateSettings({ mind: 'classic' }); k.brain.memory.set({ mind: 'classic' }); await k.mind.refresh(); delete window.__fakeMind; });
});

await check('W: «يا خلفون» opens a voice session: commands follow without his name until «خلاص»', async () => {
  await opage.evaluate(() => { window.__khalfoun.bridge._actions.length = 0; window.__fakeTranscripts = ['يا خلفون', 'افتح الحاسبة', 'ارسم دايرة زرقا', 'خلاص']; });
  const wav = () => opage.evaluate(() => window.__khalfoun.onWakeSentence(new Uint8Array(3200)));
  await wav();
  await opage.waitForTimeout(400);
  assert(await opage.evaluate(() => window.__khalfoun.inSession), 'no session');
  assert(await opage.locator('#session-chip').isVisible(), 'no session chip');
  await opage.screenshot({ path: `${outDir}/w3-session.png` });
  await wav();
  await opage.waitForTimeout(900);
  await wav();
  await opage.waitForTimeout(1200);
  const types = await opage.evaluate(() => window.__khalfoun.bridge._actions.map((x) => x.type));
  assert(types.includes('open_app') && types.includes('office_draw'), types.join(','));
  await wav();
  await opage.waitForTimeout(500);
  assert(await opage.evaluate(() => !window.__khalfoun.inSession), 'session still open after «خلاص»');
  assert(await opage.locator('#session-chip').isHidden(), 'chip still shown');
});

await check('W: words outside a session are only checked for his name', async () => {
  await opage.evaluate(() => { window.__khalfoun.bridge._actions.length = 0; window.__fakeTranscripts = ['افتح الحاسبة']; });
  await opage.evaluate(() => window.__khalfoun.onWakeSentence(new Uint8Array(3200)));
  await opage.waitForTimeout(600);
  const types = await opage.evaluate(() => window.__khalfoun.bridge._actions.map((x) => x.type));
  assert(!types.includes('open_app'), types.join(','));
});

await check('5.17: the settings offer عبدالله online, his voice of before, and Audar only once his key is there', async () => {
  await opage.evaluate(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(400);
  const shown = () => opage.$$eval('#voice-provider option', (os) => os.filter((o) => !o.hidden && !o.disabled).map((o) => o.value));
  assert(JSON.stringify(await shown()) === '["edge","offline"]', (await shown()).join(','));
  for (const id of ['myvoice-row', 'voice-lab-go', 'voice-clip', 'gemini-voice', 'cl-eleven', 'cl-groq', 'cg-install', 'k3-voiceowner', 'voice-choice', 'audar-install']) {
    assert(await opage.locator(`#${id}`).count() === 0, `${id} still in the settings`);
  }
  assert(await opage.locator('#voice-provider').inputValue() === 'edge', 'he does not start on عبدالله');
  const note = await opage.evaluate(() => [document.getElementById('voice-note').textContent, Boolean(window.__khalfoun.brain.memory.data.speak)]);
  assert(note[1] ? /Edge/.test(note[0]) : /يتكلم بصوت/.test(note[0]), `no word about what عبدالله needs: ${note}`);
  await opage.locator('#voice-svc-row').scrollIntoViewIfNeeded();
  await opage.screenshot({ path: `${outDir}/517-voices.png` });
  await opage.selectOption('#voice-provider', 'offline');
  await opage.waitForTimeout(300);
  assert((await opage.locator('#voice-note').textContent()) === '', 'a note under the voice that needs nothing');
  // his key is there: Audar becomes a third choice, and his voice does not change by itself
  await opage.evaluate(() => { const b = window.__khalfoun.bridge; b._emit({ type: 'cloud-key', id: 'audar', ok: true, masked: 'ak_…', status: { claude: false, brain: null, azure: false, azureRegion: '', audar: true, use: { hear: true, brain: true, voice: true }, encryption: true } }); });
  await opage.waitForTimeout(300);
  assert(JSON.stringify(await shown()) === '["edge","offline","audar"]', (await shown()).join(','));
  assert(await opage.locator('#voice-provider').inputValue() === 'offline', 'a key changed his voice');
  await opage.screenshot({ path: `${outDir}/517-voices-audar.png` });
  await opage.selectOption('#voice-provider', 'edge');
  await opage.evaluate(() => document.getElementById('st-close').click());
});

await check('5.17: a reply said by عبدالله (Edge): his mouth moves with the words, silence stops Edge, and his own words are not a command', async () => {
  const r = await opage.evaluate(async () => {
    const K = window.__khalfoun; const v = K.voiceOut; const was = v.enabled; const far = v.far; const log = [];
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const { EdgeSynth } = await import('./edge-synth.js');
    const mine = v.far = new EdgeSynth({ say: (id, text) => { log.push(text); setTimeout(() => { mine.event({ t: 'start', id }); [...text.matchAll(/\p{L}+/gu)].forEach((m, i) => setTimeout(() => mine.event({ t: 'word', id, i: m.index, n: m[0].length }), i * 60)); }, 30); }, hush: () => log.push('hush') });
    mine.event({ t: 'ready', ok: true }); v.setEnabled(true);
    v.speak('هلا يا شباب، اليوم بنحل معادلة.'); await wait(150);
    const during = v.speaking; await wait(1800); const after = v.speaking;
    v.speak('كلام طويل ثاني عن الدرس.'); await wait(60); v.stop();
    const said = v.farWords(Date.now() - 10000);
    v.far = far; v.setEnabled(was);
    return { log, during, after, said };
  });
  assert(r.during === true && r.after === false, JSON.stringify(r));
  assert(/هلا يا شباب/.test(r.log[0]) && r.log.at(-1) === 'hush', JSON.stringify(r.log));
  assert(/بنحل معادله|بنحل معادلة/.test(r.said), r.said);
});

await check('5.8: the speech bubble switch: button, badge, settings box and voice, one state that stays', async () => {
  const K = (f) => opage.evaluate(f);
  const shown = () => K(() => !document.getElementById('bubble').hidden);
  const bubble = () => opage.locator('#bubble-text').textContent();
  const hear = async (t) => { await opage.evaluate((x) => window.__khalfoun.hear(x), t); await opage.waitForTimeout(900); };
  await K(() => { window.__khalfoun.voiceOut.setEnabled(true); window.__khalfoun.bridge._emit({ type: 'open-command' }); });
  await opage.waitForTimeout(300);
  assert(await opage.locator('#bubble-toggle').isVisible(), 'no bubble button beside the microphone');
  assert(await opage.getAttribute('#bubble-toggle', 'aria-pressed') === 'false', 'pressed before use');
  await opage.click('#bubble-toggle');
  await opage.waitForTimeout(250);
  assert(await opage.getAttribute('#bubble-toggle', 'aria-pressed') === 'true', 'button not pressed');
  assert(/خبّيت الفقاعة/.test(await bubble()), `no line that it went: ${await bubble()}`);
  assert(await opage.locator('.bubble-badge').isVisible(), 'no badge on Khalfoun');
  assert(await K(() => window.__khalfoun.brain.memory.data.bubbleOff === true), 'not kept in his memory');
  await opage.screenshot({ path: `${outDir}/58-bubble-off-button.png` });
  await K(() => document.getElementById('bubble').click()); // the line closes; the next ones never show
  await K(() => window.__khalfoun.showBubble('لازم ما تبين', 'calm'));
  await opage.waitForTimeout(200);
  assert(!(await shown()), 'a new line showed with the bubble off');
  await opage.keyboard.press('Escape');
  await opage.locator('#stage').screenshot({ path: `${outDir}/58-bubble-badge.png` });
  // the badge brings it back
  await opage.click('.bubble-badge');
  await opage.waitForTimeout(250);
  assert(await shown() && /رجعت الفقاعة/.test(await bubble()), `badge did not bring it back: ${await bubble()}`);
  assert(await opage.locator('.bubble-badge').isHidden(), 'badge stays with the bubble on');
  // by voice
  await hear('خبي الفقاعة');
  assert(await K(() => window.__khalfoun.bubbleHidden), '«خبي الفقاعة» did not hide it');
  await K(() => window.__khalfoun.showBubble('لازم ما تبين', 'calm'));
  await K(() => document.getElementById('bubble').click());
  await K(() => window.__khalfoun.showBubble('ولا هذي', 'calm'));
  assert(!(await shown()), 'shows after «خبي الفقاعة»');
  await hear('رجع الفقاعة');
  assert(await shown() && !(await K(() => window.__khalfoun.bubbleHidden)), '«رجع الفقاعة» did not bring it back');
  // the settings box shows the same state, and changes it
  await K(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  assert(await opage.locator('#st-bubble').isChecked(), 'settings box not on');
  await opage.click('#st-bubble');
  assert(await K(() => window.__khalfoun.bubbleHidden && window.__khalfoun.brain.memory.data.bubbleOff === true), 'settings box did not hide it');
  await opage.click('#st-bubble');
  assert(!(await K(() => window.__khalfoun.bubbleHidden)), 'settings box did not bring it back');
  await K(() => document.getElementById('st-close').click());
  // a question that waits for his answer shows with its buttons even with the bubble off
  await K(() => window.__khalfoun.onPhoneCommand('bubble'));
  await K(() => { window.__khalfoun.showBubble('أحذف الملف؟', 'curious', true); window.__khalfoun.showChoices(['نعم', 'لا'], () => {}); });
  await opage.waitForTimeout(300);
  assert(await shown() && /أحذف الملف/.test(await bubble()) && await opage.locator('#bubble-choices button').count() === 2, 'the question is hidden with the bubble off');
  await opage.locator('#bubble').screenshot({ path: `${outDir}/58-question-with-bubble-off.png` });
  await opage.click('#bubble-choices button >> nth=1');
  await K(() => window.__khalfoun.onPhoneCommand('bubble'));
  // the phone's button is the same switch
  await K(() => window.__khalfoun.onPhoneCommand('bubble'));
  assert(await K(() => window.__khalfoun.bubbleHidden && window.__khalfoun.brain.memory.data.bubbleOff === true), 'phone did not hide it');
  await K(() => window.__khalfoun.onPhoneCommand('bubble')); // back on for the scenarios after this one
  assert(!(await K(() => window.__khalfoun.bubbleHidden)), 'phone did not bring it back');
});

await check('R: the presenter remote: one press teaches Khalfoun its button; typing keys are refused', async () => {
  await opage.evaluate(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  await opage.click('#rm-learn');
  assert(await opage.evaluate(() => window.__remotePaused === true), 'old button not paused while learning');
  await opage.keyboard.press('b');
  await opage.waitForTimeout(150);
  assert(/حرف/.test(await opage.locator('#rm-result').textContent()), await opage.locator('#rm-result').textContent());
  await opage.keyboard.press('F9');
  await opage.waitForTimeout(300);
  const calls = await opage.evaluate(() => window.__remoteCalls || []);
  assert(calls.at(-1) === 'F9', JSON.stringify(calls));
  assert(/F9/.test(await opage.locator('#rm-result').textContent()), await opage.locator('#rm-result').textContent());
  assert(await opage.evaluate(() => window.__remotePaused === false), 'remote not resumed');
  assert(!(await opage.locator('#rm-forget').isHidden()), 'no forget button');
  await opage.screenshot({ path: `${outDir}/r1-remote.png` });
  // the call comes first; when it cannot be heard, he is pointed to the remote's button
  await opage.evaluate(() => { document.getElementById('st-close').click(); window.__khalfoun.bridge._emit({ type: 'wake-limit' }); });
  await untilOn(opage, () => /الريموت/.test(document.getElementById('bubble-text').textContent), 8000);
  await opage.evaluate(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  await opage.click('#rm-forget');
  await opage.waitForTimeout(200);
  assert((await opage.evaluate(() => window.__remoteCalls)).at(-1) === null, 'not forgotten');
});

await check('E: «علّم خلفون صوتك» records his calls one after another and keeps them', async () => {
  await opage.click('#ear-open');
  await opage.waitForTimeout(300);
  assert(await opage.locator('.ear-trainer').isVisible(), 'no ear panel');
  assert(/يا خلفون/.test(await opage.locator('.ear-trainer .vt-phrase').textContent()), 'no phrase');
  await opage.click('.ear-trainer button.primary');
  await untilOn(opage, () => (window.__earSaved || []).length >= 2, 20000);
  await opage.screenshot({ path: `${outDir}/e1-ear.png` });
  await opage.click('.ear-trainer button:has-text("وقّف")');
  await opage.waitForTimeout(400);
  const saved = await opage.evaluate(() => window.__earSaved);
  assert(saved.every((x) => x.kind === 'call' && x.bytes > 44), JSON.stringify(saved));
  assert(/عندي: [٠-٩]+ نداء/.test(await opage.locator('.ear-counts').textContent()), 'no counts');
  await opage.click('.ear-trainer button:has-text("أصوات Azure")');
  await opage.waitForTimeout(400);
  assert(/٣٢٠/.test(await opage.locator('.ear-trainer .vt-heard').textContent()), await opage.locator('.ear-trainer .vt-heard').textContent());
  await opage.click('.ear-trainer button:has-text("سكّر")');
  assert(await opage.locator('.ear-trainer').count() === 0, 'panel still open');
});

await check('L: Khalfoun\'s own ear runs in the page and decides which sentences reach the cloud', async () => {
  const expected = JSON.parse(await readFile(new URL('../tests/fixtures/ear/expected.json', import.meta.url), 'utf8'));
  await opage.evaluate(async () => {
    window.__khalfoun.wake.stop();
    window.__earModelUrls = { mel: '/assets/ear/melspectrogram.onnx', emb: '/assets/ear/embedding_model.onnx', cls: '/tests/fixtures/ear/test-ear.onnx' };
    window.__earConfig = { mode: 'on', threshold: 0.5, high: 0.85, version: 'test' };
    await window.__khalfoun.loadEar();
  });
  assert(await opage.evaluate(() => Boolean(window.__khalfoun.ear)), 'ear not loaded');
  // the same scores as the training code, in the page's WebAssembly runtime
  const best = await opage.evaluate(async () => {
    const ear = window.__khalfoun.ear;
    ear.stream.reset();
    const n = 32000; const a = new Float32Array(n);
    for (let i = 0; i < n; i += 1) { const t = i / 16000; a[i] = (3000 * Math.sin(2 * Math.PI * 220 * t) * Math.sin(2 * Math.PI * 1.5 * t) + 400 * Math.sin(2 * Math.PI * 1700 * t)) / 32767; }
    return ear.stream.push(a);
  });
  assert(Math.abs(best - Math.max(...expected.scores)) < 2e-3, `${best} vs ${Math.max(...expected.scores)}`);
  // trusted ear: a sentence without his name heard is not sent anywhere; with it, it is checked
  const calls0 = await opage.evaluate(() => { window.__khalfoun.endFollow(); window.__khalfoun.ear.hitAt = 0; return window.__khalfoun.bridge._transcribeCalls.length; });
  await opage.evaluate(() => window.__khalfoun.onWakeSentence(new Uint8Array(3200), new Uint8Array(3200), 1200));
  await opage.waitForTimeout(300);
  assert(await opage.evaluate(() => window.__khalfoun.bridge._transcribeCalls.length) === calls0, 'sentence sent without the ear hearing the name');
  await opage.evaluate(() => { window.__fakeTranscripts = ['يا خلفون']; window.__khalfoun.ear.hitAt = Date.now(); });
  await opage.evaluate(() => window.__khalfoun.onWakeSentence(new Uint8Array(3200), new Uint8Array(3200), 1200));
  await opage.waitForTimeout(500);
  // no cloud in the preview: the ear alone opens the session (the next sentence is the command)
  assert(await opage.evaluate(() => window.__khalfoun.inSession), 'no session after the ear heard the name');
  assert(await opage.evaluate(() => window.__khalfoun.bridge._transcribeCalls.length) === calls0, 'sent to the cloud without one');
  await opage.evaluate(() => window.__khalfoun.endSession('words'));
});

await check('P: the phone as the microphone: QR in settings, its sentences are heard, its button sends a command', async () => {
  await opage.evaluate(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  await opage.click('#phone-on');
  await opage.waitForTimeout(300);
  assert(await opage.locator('#phone-qr').isVisible(), 'no QR code');
  assert(/192\.168\.43\.10/.test(await opage.locator('#phone-url').textContent()), 'no address');
  assert(await opage.locator('#mic-choice').count() === 1, 'no microphone choice');
  await opage.screenshot({ path: `${outDir}/p1-phone-qr.png` });
  await opage.evaluate(() => document.getElementById('st-close').click());
  // the phone starts streaming: the computer microphone gives way (the trusted test ear from L is
  // put back to «shadow», so it does not hold the sentence back)
  await opage.evaluate(() => { if (window.__khalfoun.ear) window.__khalfoun.ear.mode = 'shadow'; window.__khalfoun.onPhoneStatus({ connected: true, streaming: true }); });
  assert(await opage.evaluate(() => window.__khalfoun.phoneLive && window.__khalfoun.wake.external), 'phone not the microphone');
  // its sound goes through the same steps: a spoken sentence becomes a check for «يا خلفون»
  const calls0 = await opage.evaluate(() => window.__khalfoun.bridge._transcribeCalls.length);
  await opage.evaluate(() => {
    window.__fakeTranscripts = ['يا خلفون'];
    const send = (on, ms) => { const n = Math.round(16 * ms); const b = new Int16Array(n); for (let i = 0; i < n; i += 1) b[i] = on ? Math.round(9000 * Math.sin(i / 3) * Math.sin(i / 400)) : Math.round(Math.sin(i) * 20); return new Uint8Array(b.buffer); };
    const chunks = [send(false, 600), send(false, 400), send(true, 400), send(true, 400), send(true, 300), send(false, 400), send(false, 400), send(false, 400)];
    for (const c of chunks) window.__khalfoun.onPhoneAudio(c);
  });
  await untilOn(opage, () => window.__khalfoun.bridge._transcribeCalls.length > 0, 6000).catch(() => {});
  assert(await opage.evaluate(() => window.__khalfoun.bridge._transcribeCalls.length) > calls0, 'phone sentence not heard');
  await opage.evaluate(() => window.__khalfoun.endSession?.('words'));
  // the phone's own button: a command recorded on the phone
  const n1 = await opage.evaluate(() => window.__khalfoun.bridge._transcribeCalls.length);
  await opage.evaluate(() => { window.__fakeTranscripts = ['افتح الوورد']; const w = new Uint8Array(3244); w.set([82, 73, 70, 70], 0); window.__khalfoun.onPhoneSay(w); });
  await untilOn(opage, () => window.__khalfoun.bridge._transcribeCalls.length > 0, 4000).catch(() => {});
  assert(await opage.evaluate(() => window.__khalfoun.bridge._transcribeCalls.length) > n1, 'phone command not heard');
  await opage.evaluate(() => window.__khalfoun.onPhoneStatus({ connected: false, streaming: false }));
  assert(!(await opage.evaluate(() => window.__khalfoun.wake.external)), 'computer microphone not back');
});

await check('P2: the phone page opens, takes the microphone and sends its sound with the key', async () => {
  const { createPhoneMic } = await import('../src/main/phone-mic.js');
  const selfsigned = createRequire(import.meta.url)('selfsigned');
  const got = { audio: 0, say: 0, hello: 0 };
  const mic = createPhoneMic({
    dir: outDir, pagePath: new URL('../src/phone/index.html', import.meta.url),
    makeCert: (a, o) => selfsigned.generate(a, o), toQr: async (u) => u,
    onAudio: (pcm) => { got.audio += pcm.length; }, onSay: () => { got.say += 1; }, onStatus: () => { got.hello += 1; },
    addresses: () => [{ address: '127.0.0.1' }], ports: [0],
  });
  const info = await mic.start();
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, permissions: ['microphone'], viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  const phone = await ctx.newPage();
  try {
    await phone.goto(info.url);
    await phone.click('#start');
    await untilOn(phone, () => !document.getElementById('main').hidden, 8000);
    await phone.waitForTimeout(1800); // «استماع دائم» streams by itself
    assert(got.audio > 16000, `phone sent ${got.audio} bytes`);
    assert(/متصل/.test(await phone.locator('#state').textContent()), await phone.locator('#state').textContent());
    await phone.screenshot({ path: `${outDir}/p2-phone-page.png` });
    // hold the button, talk, let go: one command
    const box = await phone.locator('#talk').boundingBox();
    await phone.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await phone.mouse.down();
    await phone.waitForTimeout(1200);
    await phone.mouse.up();
    await phone.waitForTimeout(800);
    assert(got.say === 1, `say ${got.say}`);
  } finally { await ctx.close(); mic.stop(); }
});

await check('F: playful effects on a piece of the screen, «شو تعلّم خلفون عني», choosing his voice', async () => {
  // a piece of the screen crumpled into a ball: it animates and finishes, then the screen is back
  const t0 = Date.now();
  const drawn = await opage.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 120; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 120); x.fillStyle = '#000'; x.font = '28px Tahoma'; x.fillText('٢س + ٣ = ١١', 120, 70);
    const fx = window.__khalfoun.screenFx;
    const done = fx.play({ effect: 'crumple', rect: { x: 300, y: 200, w: 400, h: 120 }, image: c.toDataURL(), hold: 1 });
    await new Promise((r) => setTimeout(r, 600));
    const px = fx.ctx.getImageData(0, 0, fx.canvas.width, fx.canvas.height).data;
    let ink = 0; for (let i = 3; i < px.length; i += 4 * 50) if (px[i] > 0) ink += 1;
    await done;
    return ink;
  });
  assert(drawn > 50, `nothing drawn (${drawn})`);
  assert(Date.now() - t0 < 6000, 'effect did not finish');
  await opage.waitForTimeout(1700);
  assert(!(await opage.evaluate(() => window.__khalfoun.screenFx.busy)), 'the screen did not come back');
  // the same through Claude's ui channel
  await opage.evaluate(() => window.__khalfoun.mind?.fx?.({ op: 'celebrate', name: 'confetti' }));
  // settings: what he has learned, deletable
  await opage.evaluate(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  await opage.evaluate(() => { const d = document.getElementById('learned-box'); d.open = true; d.dispatchEvent(new Event('toggle')); });
  await opage.waitForTimeout(300);
  assert(/الكتاب/.test(await opage.locator('#learned-list').textContent()), 'learned list empty');
  const n0 = await opage.locator('#learned-list li').count();
  await opage.locator('#learned-list li button').first().click();
  await opage.waitForTimeout(300);
  assert(await opage.locator('#learned-list li').count() === n0 - 1, 'not deleted');
  await opage.screenshot({ path: `${outDir}/f1-learned.png` });
  await opage.evaluate(() => document.getElementById('st-close').click());
});

await check('C: phone buttons (steps, mute, hide the bubble), camera pick, notebook, live graph', async () => {
  // steps moved from the phone; its buttons show where we are
  await opage.evaluate(() => window.__khalfoun.stepsDeck.start({ title: 'حل', steps: [
    { shapes: [{ type: 'text', x: 600, y: 200, text: '٢س = ٨', size: 36, digits: 'arabic' }], say: 'أول خطوة' },
    { shapes: [{ type: 'text', x: 600, y: 260, text: 'س = ٤', size: 36, digits: 'arabic' }], say: 'ثاني خطوة' },
  ] }));
  assert(await opage.evaluate(() => window.__stepKeys === true), 'page keys not taken for the steps');
  await opage.evaluate(() => window.__khalfoun.onPhoneCommand('step_next'));
  assert((await opage.evaluate(() => window.__phoneState)).step === 2, 'phone does not see step 2');
  await opage.evaluate(() => window.__khalfoun.onPhoneCommand('step_back'));
  assert((await opage.evaluate(() => window.__phoneState)).step === 1, 'back did not work');
  // «كمل» said aloud moves on without asking Claude
  await opage.evaluate(() => window.__khalfoun.hear('كمل'));
  assert((await opage.evaluate(() => window.__khalfoun.stepsDeck.state())).step === 2, '«كمل» did not move the steps');
  await opage.evaluate(() => window.__khalfoun.onPhoneCommand('clear'));
  assert(await opage.evaluate(() => window.__stepKeys === false), 'page keys not given back');
  // mute and hide the bubble
  await opage.evaluate(() => window.__khalfoun.onPhoneCommand('mute'));
  assert(await opage.evaluate(() => window.__khalfoun.phoneMuted && !window.__khalfoun.voiceOut?.enabled !== false), 'not muted');
  await opage.evaluate(() => window.__khalfoun.onPhoneCommand('bubble'));
  await opage.evaluate(() => window.__khalfoun.showBubble?.('لازم ما تبين', 'calm'));
  assert(await opage.locator('#bubble').isHidden(), 'bubble still shows');
  await opage.evaluate(() => { window.__khalfoun.onPhoneCommand('bubble'); window.__khalfoun.onPhoneCommand('mute'); });
  assert(!(await opage.evaluate(() => window.__khalfoun.phoneMuted)), 'not unmuted');
  // camera pick with a found set of faces (the faces finder itself is tested in Node)
  const chosen = await opage.evaluate(async () => {
    const cp = window.__khalfoun.cameraPick;
    const n = 400; const cell = (st) => (640 / st) ** 2;
    const out = {};
    for (const st of [8, 16, 32]) { out[`cls_${st}`] = { data: new Float32Array(cell(st)) }; out[`obj_${st}`] = { data: new Float32Array(cell(st)) }; out[`bbox_${st}`] = { data: new Float32Array(cell(st) * 4) }; out[`kps_${st}`] = { data: new Float32Array(cell(st) * 10) }; }
    for (const i of [45, 49, 53, 57, 125, 129, 133]) { out.cls_32.data[i] = 0.95; out.obj_32.data[i] = 0.95; }
    cp.d.session = async () => ({ run: async () => out });
    cp.d.Tensor = () => function Tensor() {};
    cp.d.level = () => 'normal';
    const c = document.createElement('canvas'); c.width = 640; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#8a9'; x.fillRect(0, 0, 640, 400);
    void n;
    const f = await cp.pick({ image: c.toDataURL() });
    return f ? { rings: document.querySelectorAll('.cp-ring').length, chosen: document.querySelectorAll('.cp-ring.chosen').length } : null;
  });
  assert(chosen && chosen.rings >= 3 && chosen.chosen === 1, JSON.stringify(chosen));
  await opage.screenshot({ path: `${outDir}/c1-camera-pick.png` });
  await opage.evaluate(() => window.__khalfoun.cameraPick.close());
  // a notebook photo from the phone, shown big under the ink
  await opage.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(10, 10, 100, 100);
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    await window.__khalfoun.onPhonePhoto('doc', new Uint8Array(await b.arrayBuffer()));
  });
  assert(await opage.locator('.doc-view').count() === 1, 'notebook not shown');
  await opage.evaluate(() => window.__khalfoun.onPhoneCommand('clear'));
  assert(await opage.locator('.doc-view').count() === 0, 'notebook not cleared');
  // a live graph
  const g = await opage.evaluate(() => window.__khalfoun.graphPanel.show({ functions: [{ expr: 'ص = س² − ٤' }], roots: true, digits: 'arabic' }));
  assert(g.ok, JSON.stringify(g));
  assert(!(await opage.evaluate(() => window.__khalfoun.graphPanel.show({ functions: [{ expr: 'x+' }] }))).ok, 'a broken function was drawn');
  await opage.waitForTimeout(1300);
  await opage.screenshot({ path: `${outDir}/c2-graph.png` });
  await opage.evaluate(() => window.__khalfoun.graphPanel.close());
});

await check('K3: Khalfoun 3 — emergency stop, yellow countdown, undo, effects switch, lesson comes back', async () => {
  const K = (f) => opage.evaluate(f);
  // emergency stop: nothing heard until let go
  await K(() => window.__khalfoun.setHalted(true));
  assert(await opage.locator('.halt-banner').count() === 1, 'no stop banner');
  await K(() => window.__khalfoun.hear('اختار طالب عشوائي'));
  assert(!(await K(() => /طالب|اختار/.test(document.getElementById('bubble')?.textContent || '') && !document.getElementById('bubble').hidden && window.__khalfoun.statusNow !== 'halted')), 'heard while stopped');
  assert(await K(() => window.__khalfoun.statusNow) === 'halted', 'status not halted');
  await K(() => window.__khalfoun.setHalted(false));
  assert(await opage.locator('.halt-banner').count() === 0, 'banner stayed');
  // yellow: shown 3 s, cancelled by voice
  await K(() => window.__khalfoun.safety.soft({ id: 's1', text: 'بسكّر وورد', seconds: 3 }));
  assert(await opage.locator('.soft-chip').count() === 1, 'no countdown');
  await K(() => window.__khalfoun.hear('لا'));
  assert((await K(() => window.__softAnswers)).at(-1).ok === false, 'not cancelled');
  // and one that goes ahead by itself
  await K(() => window.__khalfoun.safety.soft({ id: 's2', text: 'بحفظ نسخة PDF', seconds: 1 }));
  await opage.waitForTimeout(1300);
  assert((await K(() => window.__softAnswers)).at(-1).ok === true, 'did not go ahead');
  // «تراجع»: the main process takes back the last action; else the drawing
  await K(() => { window.__undoResult = { ok: true, data: { from: 'type_text' } }; });
  await K(() => window.__khalfoun.hear('تراجع'));
  await opage.waitForTimeout(200);
  assert(/رجّعتها/.test(await opage.locator('#bubble').textContent()), 'undo not told');
  // effects switch
  await K(() => window.__khalfoun.setFx(false));
  assert(!(await K(() => window.__khalfoun.screenFx.play({ effect: 'crumple', rect: { x: 0, y: 0, w: 50, h: 50 }, image: null }))), 'effect played while off');
  await K(() => window.__khalfoun.setFx(true));
  // the lesson's state is saved and comes back
  await K(() => window.__khalfoun.ink.write('درس اليوم', { at: { x: 600, y: 200 } }));
  await K(() => window.__khalfoun.stepsDeck.start({ steps: [{ shapes: [{ type: 'text', x: 600, y: 300, text: 'خطوة ١', size: 30 }] }, { shapes: [{ type: 'text', x: 600, y: 360, text: 'خطوة ٢', size: 30 }] }] }));
  await K(() => window.__khalfoun.stepsDeck.next());
  await opage.waitForTimeout(3400);
  const saved = await K(() => window.__lessonSaved);
  assert(saved?.steps?.index === 2 && saved.ink.length >= 1, JSON.stringify(saved).slice(0, 200));
  await K(() => { window.__khalfoun.ink.clear(); window.__khalfoun.stepsDeck.end(false); });
  assert(await K(() => window.__khalfoun.restoreLesson()), 'not restored');
  assert(await K(() => window.__khalfoun.stepsDeck.state().step) === 2, 'steps not back');
  await K(() => window.__khalfoun.onPhoneCommand('clear'));
});

await check('K3: maths solved on the PC (steps on screen), quiz board, memory screen, routines, dictionary, a quiet suggestion', async () => {
  const K = (f) => opage.evaluate(f);
  // the engine's answer (the engine itself runs in Node tests and the packaged app) laid out as steps
  await K(() => { window.__khalfoun.bridge.math.solve = async () => ({ ok: true, task: 'solve', answer: 'x = 4', steps: [{ expr: '2x + 3 = 11', why: 'المسألة' }, { expr: '2x = 8', why: 'نطرح 3 من الطرفين' }, { expr: 'x = 4', why: 'الحل' }] }); });
  await K(() => window.__khalfoun.hear('اشرح لي حل ٢س + ٣ = ١١'));
  await opage.waitForTimeout(500);
  const st = await K(() => window.__khalfoun.stepsDeck.state());
  assert(st.steps === 3 && st.step === 1, JSON.stringify(st));
  await K(() => window.__khalfoun.hear('كمل'));
  await K(() => window.__khalfoun.hear('كمل'));
  await opage.waitForTimeout(900);
  await opage.screenshot({ path: `${outDir}/k3-math-steps.png` });
  await K(() => window.__khalfoun.onPhoneCommand('clear'));
  // a quiz from the phone's inbox, shown big
  await K(() => window.__khalfoun.bridge._emit({ type: 'inbox-act', id: 'q1', action: 'show', kind: 'quiz', data: { title: 'المعادلات', questions: [{ q: 'حل ٢س = ٨', choices: ['٢', '٤', '٦', '٨'], answer: 1 }, { q: 'س + ١ = ٣', choices: ['١', '٢'], answer: 1 }] } }));
  await opage.waitForTimeout(300);
  assert(await opage.locator('.quiz-board').count() === 1, 'no quiz board');
  await K(() => window.__khalfoun.hear('الجواب'));
  assert(await opage.locator('.qb-choice.right').count() === 1, 'answer not shown');
  await opage.screenshot({ path: `${outDir}/k3-quiz.png` });
  await K(() => window.__khalfoun.hear('كمل'));
  assert(/٢ من ٢/.test(await opage.locator('.qb-count').textContent()), 'not the next question');
  await opage.keyboard.press('Escape');
  assert(await opage.locator('.quiz-board').count() === 0, 'quiz did not close');
  // the dialect dictionary, then a routine recorded by voice and run by its name
  await K(() => window.__khalfoun.hear('لما أقول الشنطة أقصد الملف'));
  assert((await K(() => window.__khalfoun.brain.memory.data.dictionary))['الشنطه'] === 'الملف', 'dictionary not saved');
  await K(() => window.__khalfoun.hear('سجل روتين ابدأ الحصة'));
  await K(() => window.__khalfoun.hear('مؤقت دقيقة'));
  await K(() => window.__khalfoun.hear('امسح الشاشة'));
  await K(() => window.__khalfoun.hear('خلاص الروتين'));
  const r = (await K(() => window.__khalfoun.brain.memory.data.voiceRoutines))['ابدا الحصه'];
  assert(r && r.steps.length === 2, JSON.stringify(r));
  await K(() => { window.__notesK3 = []; const o = window.__khalfoun.bridge.note; window.__khalfoun.bridge.note = (t) => { window.__notesK3.push(t); return o?.(t); }; });
  await K(() => window.__khalfoun.hear('ابدأ الحصة'));
  await opage.waitForTimeout(1500);
  const notes = await K(() => window.__notesK3.join('\n'));
  assert(/routine «ابدأ الحصة»: 2 steps/.test(notes) && /heard «مؤقت دقيقة»/.test(notes), notes.slice(0, 300));
  await opage.waitForTimeout(1800);
  // the memory screen shows the routine and the dictionary
  await K(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  await opage.click('#k3-memory');
  await opage.waitForTimeout(400);
  const mem = await opage.locator('.memory-panel').textContent();
  assert(/ابدأ الحصة/.test(mem) && /الشنطه/.test(mem), mem.slice(0, 200));
  await opage.screenshot({ path: `${outDir}/k3-memory.png` });
  await opage.keyboard.press('Escape');
  // the status dot follows his state
  await K(() => window.__khalfoun.setStatus('thinking'));
  assert(await K(() => document.querySelector('.status-dot')?.dataset.s) === 'thinking', 'status dot');
  await K(() => window.__khalfoun.setStatus('idle'));
});

await check('3.14: the long memory: «تذكر إن …», a changed fact keeps its history, «وش قلت لك عن العاشر الأسبوع الماضي؟», the panel (search, pin, delete)', async () => {
  const K = (f, a) => opage.evaluate(f, a);
  await K(() => { localStorage.removeItem('khalfoun.long-memory'); });
  await K(() => window.__khalfoun.hear('تذكر ان عدد طلاب عاشر ٢: ٢٥'));
  for (let i = 0, end = Date.now() + 8000; Date.now() < end && !/حفظتها/.test(await opage.locator('#bubble').textContent()); i += 1) await opage.waitForTimeout(100); // (no waitForFunction: the page's CSP)
  assert(/حفظتها/.test(await opage.locator('#bubble').textContent()), 'not kept');
  await K(() => window.__khalfoun.hear('تذكر ان عدد طلاب عاشر ٢: ٢٧'));
  for (let i = 0, end = Date.now() + 8000; Date.now() < end && !/حدّثتها/.test(await opage.locator('#bubble').textContent()); i += 1) await opage.waitForTimeout(100); // (no waitForFunction: the page's CSP)
  assert(/حدّثتها/.test(await opage.locator('#bubble').textContent()), 'not updated');
  // a lesson of last week, as the main process would have saved it at the end of the period
  await K(() => { const d = new Date(); d.setDate(d.getDate() - d.getDay() - 4); d.setHours(8, 0, 0, 0); return window.__khalfoun.bridge.memory.addEpisode({ kind: 'lesson', period: 'عاشر ٢ ٨:٠٠ الصبح', start: d.getTime(), end: d.getTime() + 2700000, topics: ['الكسور العشرية'], students: ['مريم'], snippets: ['الواجب صفحة ٣٤'], summary: 'شرحنا الكسور العشرية، والواجب صفحة ٣٤' }); });
  await K(() => window.__khalfoun.hear('وش قلت لك عن الصف العاشر الاسبوع الماضي'));
  // the bubble writes itself letter by letter: wait for the whole answer
  for (let i = 0, end = Date.now() + 15000; Date.now() < end && !/الكسور العشرية/.test(await opage.locator('#bubble').textContent()); i += 1) await opage.waitForTimeout(100); // (no waitForFunction: the page's CSP)
  const said = await opage.locator('#bubble').textContent();
  assert(/الأسبوع الماضي/.test(said) && /الكسور العشرية/.test(said), said.slice(0, 200));
  await K(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  await opage.click('#k3-memory');
  await opage.waitForTimeout(300);
  await opage.locator('.memory-panel .mp-head button', { hasText: 'اللي يتذكره' }).click();
  await opage.waitForTimeout(400);
  const txt = await opage.locator('.memory-panel').textContent();
  assert(/٢٧/.test(txt) && /قديمة/.test(txt) && /الكسور العشرية/.test(txt), txt.slice(0, 300));
  await opage.screenshot({ path: `${outDir}/314-memory.png` });
  await opage.fill('.mp-search', 'الواجب');
  await opage.press('.mp-search', 'Enter');
  await opage.waitForTimeout(300);
  assert(/نتائج «الواجب»/.test(await opage.locator('.memory-panel').textContent()), 'search');
  await opage.locator('.memory-panel .mp-row').first().locator('button', { hasText: '📌' }).click();
  await opage.waitForTimeout(300);
  assert(await K(() => JSON.parse(localStorage.getItem('khalfoun.long-memory')).episodes[0].pinned) === true, 'pin');
  await opage.locator('.memory-panel .mp-row').first().locator('button.del').click();
  await opage.waitForTimeout(300);
  assert(await K(() => JSON.parse(localStorage.getItem('khalfoun.long-memory')).episodes.length) === 0, 'delete');
  await opage.keyboard.press('Escape');
});

await check('K3.4: Arabic maths typeset like the Omani book: stacked fractions, «=» in one column, the change coloured, right to left (or left to right), quiz and question board', async () => {
  const K = (f, a) => opage.evaluate(f, a);
  await K(() => window.__khalfoun.onPhoneCommand('clear'));
  await K(() => { window.__khalfoun.bridge.math.solve = async () => ({ ok: true, task: 'solve', answer: 'x = 5/2 - √(13)/2 ≈ 0.697 أو x = √(13)/2 + 5/2 ≈ 4.303', steps: [{ expr: 'x^2 - 5x + 3 = 0', why: 'المسألة' }, { expr: 'x^2 - 5x = -3', why: 'ننقل ٣ للطرف الثاني' }, { expr: 'x = (5 ± √(13)) / 2', why: 'القانون العام' }, { expr: 'x = 5/2 - √(13)/2 ≈ 0.697', why: 'الحل الأول' }] }); });
  await K(() => window.__khalfoun.hear('حل س² − ٥س + ٣ = ٠'));
  await opage.waitForTimeout(400);
  for (let k = 0; k < 3; k += 1) await K(() => window.__khalfoun.hear('كمل'));
  await opage.waitForTimeout(2600);
  await opage.screenshot({ path: `${outDir}/k34-math-steps.png` });
  // where every «=» really is on the screen (the same layout the ink layer draws)
  const lines = () => K(async () => {
    const { mathBox } = await import('/src/renderer/math-render.js');
    const shapes = window.__khalfoun.ink.items.filter((i) => i.kind === 'sketch').flatMap((i) => i.shapes).filter((s) => s.type === 'math');
    return shapes.map((s) => {
      const b = mathBox(s.expr, { size: s.size, prev: s.prev }).box;
      const left = Math.max(6, Math.min(innerWidth - b.w - 6, s.align === 'eq' && b.anchor !== null ? s.x - b.anchor : s.x - b.w / 2));
      const eq = b.items.find((it) => it.k === 't' && it.role === 'rel');
      return { eq: eq ? left + eq.x + eq.w / 2 : null, hl: b.items.some((it) => it.hl), bars: b.items.filter((it) => it.k === 'r').length, latin: b.items.filter((it) => it.k === 't' && /[0-9a-z]/.test(it.s)).map((it) => it.s), size: s.size, dir: b.dir, first: b.items.filter((it) => it.k === 't').sort((u, v) => v.x - u.x)[0]?.s };
    });
  });
  const rows = await lines();
  assert(rows.length === 4, JSON.stringify(rows));
  assert(rows.every((r) => Math.abs(r.eq - rows[0].eq) < 1.5), `«=» not in one column: ${rows.map((r) => Math.round(r.eq))}`);
  assert(!rows[0].hl && rows.slice(1).every((r) => r.hl), 'the changed part is not coloured');
  assert(rows[2].bars === 1 && rows[3].bars === 2, `stacked fractions: ${rows.map((r) => r.bars)}`);
  assert(rows.every((r) => !r.latin.length), `Latin on an Arabic board: ${rows.flatMap((r) => r.latin)}`);
  assert(rows.every((r) => r.size >= 34 && r.dir === 'rtl'), JSON.stringify(rows.map((r) => [r.size, r.dir])));
  assert(rows[0].first === 'س', `right to left: the line starts on the right with س (got ${rows[0].first})`);
  // written by Claude's screen_write: maths is typeset too
  await K(() => window.__khalfoun.ink.write('(x+1)/3 = 2', { raw: '(x+1)/3 = 2', at: { x: 640, y: 690 }, anchor: 'center' }));
  assert(await K(() => window.__khalfoun.ink.items.at(-1).kind) === 'math', 'screen_write maths not typeset');
  // settings: left to right, and the sample sheet
  await K(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  await opage.locator('#mt-title').scrollIntoViewIfNeeded();
  assert(await opage.locator('#mt-sheet .km-math').count() >= 4, 'the sample sheet is not typeset');
  await opage.selectOption('#mt-dir', 'ltr');
  await opage.waitForTimeout(300);
  assert(await K(() => window.__khalfoun.brain.memory.data.mathDir) === 'ltr', 'direction not saved');
  await opage.locator('.math-writing').screenshot({ path: `${outDir}/k34-settings-sheet.png` });
  await opage.keyboard.press('Escape');
  await opage.waitForTimeout(500);
  const ltr = await lines();
  assert(ltr.every((r) => r.dir === 'ltr') && ltr[0].first !== 'س', 'left to right not applied');
  await opage.screenshot({ path: `${outDir}/k34-math-ltr.png` });
  await K(() => window.__khalfoun.bridge._emit({ type: 'open-settings' }));
  await opage.waitForTimeout(300);
  await opage.selectOption('#mt-dir', 'rtl');
  await opage.waitForTimeout(200);
  await opage.keyboard.press('Escape');
  assert(await K(() => window.__khalfoun.brain.memory.data.mathDir) === 'rtl', 'back to right to left');
  await K(() => window.__khalfoun.onPhoneCommand('clear'));
  // the quiz: powers stay powers, fractions stacked
  await K(() => window.__khalfoun.bridge._emit({ type: 'inbox-act', id: 'q34', action: 'show', kind: 'quiz', data: { title: 'الأسس والكسور', questions: [{ q: 'بسّط: (x^2 - 1)/(x + 1)', choices: ['x - 1', 'x^2', '1/2', '2x'], answer: 0 }] } }));
  await opage.waitForTimeout(400);
  assert(await opage.locator('.qb-choice .km-math').count() >= 3, 'quiz choices are not typeset');
  const pow = await K(() => [...document.querySelectorAll('.qb-choice')][1].querySelectorAll('svg text').length);
  assert(pow === 2, `x^2 lost its power (${pow} glyphs)`);
  assert(!/[a-z]/.test(await opage.locator('.qb-grid').textContent()) && await K(() => [...document.querySelectorAll('.qb-choice')][3].textContent.includes('٢س')), '«2x» alone is written ٢س');
  assert(await opage.locator('.qb-q .km-bar').count() === 1, 'the question\'s fraction is not stacked');
  await opage.screenshot({ path: `${outDir}/k34-quiz-math.png` });
  await opage.keyboard.press('Escape');
  // the question board: text with maths in it
  await K(() => window.__khalfoun.questionBoard.show({ title: 'سؤال ٤', text: 'حل المعادلة: 1/2x + 3 = 7\nثم أوجد قيمة س^2 − 4 عندما س = 3.5' }));
  await opage.waitForTimeout(400);
  assert(await opage.locator('.qboard-text .km-math').count() >= 3, 'question board maths not typeset');
  await opage.screenshot({ path: `${outDir}/k34-question-math.png` });
  await K(() => window.__khalfoun.questionBoard.close());
});

await check('K3.1: question board, big signs, marks, the library by voice, «وين وقفنا», direct execution', async () => {
  const K = (f) => opage.evaluate(f);
  // «شل السؤال»: draw a rectangle round it → alone on a white page, big
  await K(() => window.__khalfoun.hear('شل السؤال'));
  await opage.waitForTimeout(300);
  assert(await opage.locator('.qb-pick').count() === 1, 'no picking layer');
  await opage.mouse.move(300, 200); await opage.mouse.down(); await opage.mouse.move(700, 300, { steps: 6 }); await opage.mouse.up();
  await opage.waitForTimeout(500);
  assert(await opage.locator('.qboard .qboard-img').count() === 1, 'question not on the board');
  const asked = await K(() => window.__regionAsked);
  assert(asked && Math.abs(asked.w - 400) < 4 && Math.abs(asked.h - 100) < 4, JSON.stringify(asked));
  await opage.screenshot({ path: `${outDir}/k31-question-board.png` });
  // Claude's clean typing replaces the picture
  await K(() => window.__khalfoun.questionBoard.show({ text: 'حل المعادلة: 2x + 3 = 11\nثم تحقق من الحل', title: 'سؤال ٣' }));
  assert(/٢س/.test(await opage.locator('.qboard-text').textContent()), 'not in Arabic notation');
  await opage.screenshot({ path: `${outDir}/k31-question-typed.png` });
  await K(() => window.__khalfoun.hear('سكر السبورة'));
  assert(await opage.locator('.qboard').count() === 0, 'board stayed');
  // big signs and the countdown
  await K(() => window.__khalfoun.hear('حط اشارة ممتاز'));
  await opage.waitForTimeout(350);
  assert(await opage.locator('.sign .sign-words').textContent() === 'ممتاز!', 'no sign');
  await opage.screenshot({ path: `${outDir}/k31-sign.png` });
  await K(() => window.__khalfoun.hear('عد للثلاثه'));
  await opage.waitForTimeout(300);
  assert(/٣/.test(await opage.locator('.sign-count').textContent()), 'no countdown');
  // a mark on the screen and a move by its Arabic words
  await K(() => window.__khalfoun.signs.mark('circle', { x: 400, y: 300, w: 300, h: 90 }));
  assert(await opage.locator('.mark-circle').count() === 1, 'no circle');
  assert(await K(() => window.__khalfoun.moveFromWords('الصقر')) === 'falcon', 'move not found');
  await K(() => window.__khalfoun.hear('سو حركة روبوت'));
  // a new full-screen effect, at once (no Claude)
  await K(() => window.__khalfoun.hear('مطر ارقام'));
  await opage.waitForTimeout(900);
  await opage.screenshot({ path: `${outDir}/k31-numbers.png` });
  await K(() => window.__khalfoun.hear('وقف الاحتفال'));
  // he remembers the lesson: «وين وقفنا؟»
  await K(() => window.__khalfoun.bridge.math.solve = async () => ({ ok: true, task: 'solve', answer: 'x = 4', steps: [{ expr: '2x + 3 = 11', why: 'المسألة' }, { expr: 'x = 4', why: 'الحل' }] }));
  await K(() => window.__khalfoun.hear('حل ٢س + ٣ = ١١'));
  await opage.waitForTimeout(400);
  await K(() => window.__khalfoun.onPhoneCommand('clear'));
  await K(() => window.__khalfoun.hear('وين وقفنا'));
  await opage.waitForTimeout(200);
  const b = await opage.locator('#bubble').textContent();
  assert(/أول حصة|شرحنا/.test(b), b.slice(0, 120));
  // praise that remembers: the second star today
  await K(() => { window.__khalfoun.hear('أسماء الطلاب: أحمد، سعيد، مريم'); }); // (a star goes only to a pupil of the list: BOOKS-9)
  await opage.waitForTimeout(200);
  await K(() => { window.__khalfoun.hear('نجمة لأحمد'); window.__khalfoun.hear('نجمة لأحمد'); });
  await opage.waitForTimeout(300);
  const said = await K(() => window.__khalfoun.lastReply?.say || '');
  assert(/ثاني نجمة لك اليوم/.test(said), said);
});

await check('3.4 screen: presenting by voice (read the slide, arrow on the equation, spotlight), the board picture fills the page', async () => {
  const K = (f) => opage.evaluate(f);
  await K(() => { window.__presentAsked = []; });
  await K(() => window.__khalfoun.hear('اقرأ الشريحة'));
  await opage.waitForTimeout(400);
  const b = await opage.locator('#bubble').textContent();
  assert(/المعادلات/.test(b) && /حل المعادلة/.test(b), `slide not read: ${b.slice(0, 80)}`);
  await K(() => window.__khalfoun.hear('حط سهم على المعادلة'));
  await opage.waitForTimeout(300);
  assert(await opage.locator('.mark-arrow').count() >= 1, 'no arrow');
  await K(() => window.__khalfoun.hear('سلط الضوء على العنوان'));
  await opage.waitForTimeout(500);
  assert(await opage.locator('.mark-spotlight').count() === 1, 'no spotlight');
  const shadow = await opage.locator('.mark-spotlight').evaluate((e) => getComputedStyle(e).boxShadow);
  assert(/rgba\(0, 0, 0, 0\.72\)/.test(shadow), `spotlight veil: ${shadow}`);
  await opage.screenshot({ path: `${outDir}/k34-spotlight.png` });
  await K(() => window.__khalfoun.hear('ظلل السطر الثاني'));
  await opage.waitForTimeout(300);
  const asked = await K(() => window.__presentAsked);
  assert(asked.length === 4 && asked[0].op === 'read' && asked[1].style === 'arrow' && asked[1].target === 'المعادله' && asked[3].style === 'highlight' && asked[3].target === 'السطر الثاني', JSON.stringify(asked));
  // a small question picture is shown big; ＋ makes it bigger for real
  await K(() => window.__khalfoun.questionBoard.show({ image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==' }));
  await opage.waitForTimeout(200);
  const w1 = await opage.locator('.qboard-img').evaluate((e) => e.getBoundingClientRect().width);
  await opage.locator('.qboard-bar button', { hasText: '＋' }).click();
  const w2 = await opage.locator('.qboard-img').evaluate((e) => e.getBoundingClientRect().width);
  const vw = await K(() => window.innerWidth);
  assert(w1 > vw * 0.5 && w2 > w1, `board picture ${w1} → ${w2} of ${vw}`);
  await K(() => window.__khalfoun.questionBoard.close());
});

await check('K3.2: live camera pick: the screen above Khalfoun, the faces, the pick, the zoom on the face', async () => {
  const K = (fn, a) => opage.evaluate(fn, a);
  // (the page's CSP refuses waitForFunction's string eval, so poll with evaluate)
  const liveState = async (want, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await K(() => window.__khalfoun.livePick.state) === want) return; await opage.waitForTimeout(80); }
    throw new Error(`live state never became ${want}`);
  };
  await K(() => {
    const lp = window.__khalfoun.livePick;
    const cell = (st) => (640 / st) ** 2; const out = {};
    for (const st of [8, 16, 32]) { out[`cls_${st}`] = { data: new Float32Array(cell(st)) }; out[`obj_${st}`] = { data: new Float32Array(cell(st)) }; out[`bbox_${st}`] = { data: new Float32Array(cell(st) * 4) }; out[`kps_${st}`] = { data: new Float32Array(cell(st) * 10) }; }
    for (const i of [124, 128, 132, 136, 204, 208, 212]) { out.cls_32.data[i] = 0.95; out.obj_32.data[i] = 0.95; }
    lp.d.session = async () => ({ run: async () => out });
    lp.d.Tensor = () => function Tensor() {};
    lp.d.level = () => 'live'; // (the stub answers every tile the same, so one look)
  });
  // the teacher says it; the phone starts streaming
  await K(() => window.__khalfoun.startLive('phone'));
  assert(await opage.locator('.live-tv').count() === 1, 'no screen');
  const feed = () => K(async () => {
    const c = document.createElement('canvas'); c.width = 960; c.height = 540; const x = c.getContext('2d');
    x.fillStyle = '#c9d6c2'; x.fillRect(0, 0, 960, 540);
    x.fillStyle = '#6b8f71'; x.fillRect(0, 380, 960, 160);
    const cx = (i) => (i % 20) * 32 * 1.5; const cy = (i) => Math.floor(i / 20) * 32 * 1.5; // where the stub's faces are
    for (const i of [124, 128, 132, 136, 204, 208, 212]) { x.fillStyle = '#e0ac69'; x.beginPath(); x.arc(cx(i), cy(i), 22, 0, 7); x.fill(); x.fillStyle = '#1d3557'; x.fillRect(cx(i) - 30, cy(i) + 26, 60, 70); }
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
    await window.__khalfoun.livePick.feed(new Uint8Array(await b.arrayBuffer()));
  });
  await feed(); await opage.waitForTimeout(150); await feed();
  await opage.waitForTimeout(700);
  const st = await K(() => ({ state: window.__khalfoun.livePick.state, faces: window.__khalfoun.livePick.tracked.length, anim: window.__khalfoun.animator?.playing }));
  assert(st.state === 'live' && st.faces >= 3, JSON.stringify(st));
  // the screen is above his head and on the screen
  const pos = await K(() => { const t = document.querySelector('.live-tv').getBoundingClientRect(); const s = document.querySelector('#stage')?.getBoundingClientRect(); return { t: [t.left, t.top, t.right, t.bottom], s: s ? [s.left, s.top] : null, W: innerWidth, H: innerHeight }; });
  assert(pos.t[0] >= 0 && pos.t[1] >= 0 && pos.t[2] <= pos.W && pos.t[3] <= pos.H, JSON.stringify(pos));
  await opage.screenshot({ path: `${outDir}/k32-live.png` });
  // «اختار طالب» while live: the camera pick, not the names list
  const keep = setInterval(() => { feed().catch(() => {}); }, 200);
  try {
    await K(() => window.__khalfoun.hear('اختار طالب'));
    await liveState('chosen', 9000);
    await opage.waitForTimeout(1400);
    const z = await K(() => ({ w: window.__khalfoun.livePick.view.w, chosen: Boolean(window.__khalfoun.livePick.chosenLive), again: !document.querySelector('.live-tv button:nth-child(2)').hidden }));
    assert(z.chosen && z.w < 960 / 2 && z.again, JSON.stringify(z));
    await opage.screenshot({ path: `${outDir}/k32-live-chosen.png` });
    // «غيره»: back out, and another
    await K(() => window.__khalfoun.hear('غيره'));
    await liveState('picking', 2000);
    await liveState('chosen', 9000);
    // «رجع» while the light jumps: that pick stops cleanly, and a new one works (no two picks at once)
    await K(() => window.__khalfoun.hear('غيره'));
    await liveState('picking', 2000);
    await K(() => window.__khalfoun.hear('رجع'));
    await liveState('live', 1500);
    assert(await K(() => !document.querySelector('.live-tv .go').hidden), 'pick button did not come back');
    await K(() => window.__khalfoun.hear('اختار طالب'));
    await liveState('chosen', 9000);
    await opage.waitForTimeout(1500);
    assert(await K(() => window.__khalfoun.livePick.state === 'chosen'), 'an old pick undid the new one');
  } finally { clearInterval(keep); }
  await K(() => window.__khalfoun.hear('سكر البث'));
  assert(await opage.locator('.live-tv').count() === 0, 'screen stayed');
  assert(await K(() => window.__khalfoun.animator?.playing !== 'hold_up'), 'still holding');
  // right-click a word in his bubble: fix how he says it
  await K(() => window.__khalfoun.showBubble('ممتاز يا مهيب، جاوبت صح', 'happy'));
  await opage.waitForTimeout(700);
  const box = await opage.locator('#bubble-text').boundingBox();
  await opage.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2, { button: 'right' });
  await opage.waitForTimeout(200);
  assert(await opage.locator('.pron-pop').count() === 1, 'no pronunciation box');
  const word = await opage.locator('.pron-pop h4').textContent();
  await opage.locator('.pron-pop input').fill('مُهِيب');
  await opage.screenshot({ path: `${outDir}/k32-pron-fix.png` });
  await opage.locator('.pron-pop button.go').click();
  const saved = await K(() => window.__khalfoun.brain.memory.data.pronounce || {});
  assert(Object.values(saved).includes('مُهِيب'), `${word} ${JSON.stringify(saved)}`);
});

// ------------------------------------------------------------------ the lesson board (layouts, moving, chained questions)
for (const [BW, BH] of [[1366, 768], [1920, 1080]]) {
  const bpage = await browser.newPage({ viewport: { width: BW, height: BH } });
  bpage.on('pageerror', (e) => problems.push(`board ${BW} page error: ${e.message}`));
  bpage.on('console', (m) => { if (m.type() === 'error') problems.push(`board ${BW} console: ${m.text()}`); });
  await bpage.goto(base);
  await bpage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'شاهر', humor: 1 }));
  });
  await bpage.reload();
  await bpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  const K = (f, arg) => bpage.evaluate(f, arg);
  const H = async (t, wait = 400) => { await K((s) => window.__khalfoun.hear(s), t); await bpage.waitForTimeout(wait); };
  const rectOf = (sel) => K((q) => { const e = document.querySelector(q); if (!e || e.hidden || getComputedStyle(e).visibility === 'hidden') return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }, sel);
  const over = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
  const inView = (r) => r.x >= -1 && r.y >= -1 && r.x + r.w <= BW + 1 && r.y + r.h <= BH + 1;

  await check(`B ${BW}×${BH}: the board lets go of words that are not its own (fullscreen, the quiz's answer), and the stop ends move mode`, async () => {
    await H('شاشة كاملة', 300); // no lesson on the board: the video player's fullscreen, not a board layout
    assert(await K(() => window.__khalfoun.board.state.layout) !== 'full', 'the board took «شاشة كاملة» with nothing on it');
    await K(() => window.__khalfoun.bridge._emit({ type: 'inbox-act', id: 'qb1', action: 'show', kind: 'quiz', data: { title: 'تجربة', questions: [{ q: 'حل ٢س = ٨', choices: ['٢', '٤'], answer: 1 }] } }));
    await bpage.waitForTimeout(300);
    await H('اظهر الجواب', 300);
    assert(await bpage.locator('.qb-choice.right').count() === 1, 'the quiz did not show its answer (the board took «اظهر الجواب»)');
    await bpage.keyboard.press('Escape');
    await H('وضع التحريك', 200);
    assert(await K(() => window.__khalfoun.board.moving), 'move mode not on');
    await K(() => window.__khalfoun.bridge._emit({ type: 'emergency', on: true }));
    assert(!(await K(() => window.__khalfoun.board.moving)), 'the emergency stop left move mode on');
    await K(() => window.__khalfoun.bridge._emit({ type: 'emergency', on: false }));
    await H('رجع الشاشة عادي', 200);
  });

  await check(`B ${BW}×${BH}: three columns (question | steps | answer), step by step with the new part, nothing overlaps`, async () => {
    await K(() => {
      window.__khalfoun.bridge.math.solve = async (task, expr) => (/3/.test(expr.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) && /11/.test(expr.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        ? { ok: true, task: 'solve', answer: 'x = 4', steps: [{ expr: '2x + 3 = 11', why: 'المسألة' }, { expr: '2x = 8', why: 'نطرح 3 من الطرفين' }, { expr: 'x = 4', why: 'الحل' }] }
        : { ok: true, task: 'evaluate', answer: '14', steps: [{ expr: '3(4) + 2', why: 'المسألة' }, { expr: '12 + 2', why: 'نضرب' }, { expr: '14', why: 'الحل' }] });
    });
    await H('ثلاث أعمدة');
    assert(await K(() => window.__khalfoun.board.state.layout) === 'three', 'layout not chosen');
    await K(() => window.__khalfoun.questionBoard.show({ text: 'حل المعادلة: ٢س + ٣ = ١١' }));
    assert(/سؤال ١/.test(await bpage.locator('.qboard-title').textContent()), 'question not numbered');
    await H('حل ٢س + ٣ = ١١', 600);
    assert(await K(() => window.__khalfoun.stepsDeck.state().step) === 1, 'steps not started');
    await H('كمل', 500);
    // step 2: its line is lit and the new part is told
    assert(/٨/.test(await bpage.locator('.board-diff').textContent()), 'no «new part» tag');
    // the changed part is lit: typeset maths lights it itself (its «prev»), a plain line gets a marker
    assert(await K(() => window.__khalfoun.ink.items.some((it) => (it.transient && it.group === 'steps') || (it.kind === 'sketch' && (it.shapes || []).some((sh) => sh.type === 'math' && sh.prev)))), 'no highlight');
    assert(!(await rectOf('.board-answer')), 'answer before the last step');
    await H('كمل', 3200); // the last step, and Khalfoun walks to his corner
    const r = { q: await rectOf('.qboard.in-board'), steps: await rectOf('.board-plate'), ans: await rectOf('.board-answer'), rail: await rectOf('.results-rail'), stage: await rectOf('#stage') };
    for (const [k, v] of Object.entries(r)) assert(v && inView(v), `${k} missing or off screen: ${JSON.stringify(v)}`);
    const names = ['q', 'steps', 'ans', 'rail'];
    for (let i = 0; i < names.length; i += 1) {
      assert(!over(r[names[i]], r.stage), `${names[i]} covers Khalfoun ${JSON.stringify([r[names[i]], r.stage])}`);
      for (let j = i + 1; j < names.length; j += 1) assert(!over(r[names[i]], r[names[j]]), `${names[i]} overlaps ${names[j]}`);
    }
    assert(r.q.x > r.steps.x && r.steps.x > r.ans.x, 'question should be on the right, then steps, then the answer');
    const fonts = await K(() => ({ ans: parseFloat(getComputedStyle(document.querySelector('.board-answer b')).fontSize), q: parseFloat(getComputedStyle(document.querySelector('.qboard-text')).fontSize), chip: parseFloat(getComputedStyle(document.querySelector('.rail-chip span')).fontSize) }));
    assert(fonts.ans >= 26 && fonts.q >= 26 && fonts.chip >= 26, `text too small for the back of the class ${JSON.stringify(fonts)}`);
    // every step line sits inside the steps column
    const lines = await K(() => window.__khalfoun.stepsDeck.steps.map((s) => s.shapes.find((x) => x.type === 'math' || x.type === 'text')));
    for (const l of lines) assert(l.x > r.steps.x && l.x < r.steps.x + r.steps.w && l.y > r.steps.y && l.y < r.steps.y + r.steps.h, `step outside its column ${JSON.stringify(l)}`);
    assert(/٤/.test(await bpage.locator('.board-answer').textContent()), 'answer box empty');
    await bpage.screenshot({ path: `${outDir}/b1-three-${BW}.png` });
    // «ارجع خطوة»: the answer box goes, the step before is lit again
    await H('ارجع خطوة', 300);
    assert(!(await rectOf('.board-answer')), 'answer stayed after going back');
    await H('كمل', 300);
  });

  await check(`B ${BW}×${BH}: voice moves things, a solved answer flies into the next question`, async () => {
    const before = await rectOf('.board-plate');
    await H('حرك الخطوات يمين', 300);
    const after = await rectOf('.board-plate');
    assert(after.x > before.x + 50, `steps did not move right ${JSON.stringify([before, after])}`);
    assert((await rectOf('.qboard.in-board')).x < after.x, 'the question did not swap with the steps');
    await H('كبر الجواب', 300);
    await H('قسم الشاشة ثلاث أعمدة', 300); // back to the layout
    // the next question builds on the first
    await K(() => window.__khalfoun.questionBoard.show({ text: 'احسب ٣س + ٢' }));
    assert(/سؤال ٢/.test(await bpage.locator('.qboard-title').textContent()), 'next question not «سؤال ٢»');
    await H('استخدم جواب سؤال ١', 900);
    assert(/سؤال ١/.test(await bpage.locator('.board-recall').first().textContent()), 'recalled answer not shown');
    await H('عوّض الناتج في السؤال الثاني', 900);
    // typeset maths: its brackets are drawn, so read what it says (its aria-label) with the words around it
    const sub = await bpage.locator('.board-recall').last().evaluate((e) => { const c = e.cloneNode(true); c.querySelectorAll('svg[aria-label]').forEach((v) => v.replaceWith(v.getAttribute('aria-label'))); return c.textContent; });
    assert(/٣\(٤\) \+ ٢/.test(sub), `not substituted: ${sub}`);
    const q = await rectOf('.qboard.in-board');
    for (const c of await bpage.locator('.board-recall').all()) { const b = await c.boundingBox(); assert(b.x >= q.x - 2 && b.x + b.width <= q.x + q.w + 2, 'recalled answer outside the question'); }
    assert(/استُخدم في سؤال ٢/.test(await K(() => window.__khalfoun.board.results.forClaude())), 'Claude not told about the connection');
    await bpage.screenshot({ path: `${outDir}/b2-chain-${BW}.png` });
    // «وين وقفنا» gets the last answer (once the lesson is closed it is told; the class record keeps it now)
    assert(await K(() => window.__khalfoun.board.results.lastFor('').label) === 'سؤال ١', 'answer not kept for the class');
  });

  await check(`B ${BW}×${BH}: move mode: drag with the mouse, arrows, Esc, and it turns itself off`, async () => {
    await H('وضع التحريك', 200);
    assert(await K(() => window.__khalfoun.board.moving), 'move mode not on');
    assert(await bpage.locator('.board-frame').count() >= 3, 'no frames');
    await bpage.screenshot({ path: `${outDir}/b3-move-${BW}.png` });
    const fr = bpage.locator('.board-frame[data-kind="answer"]');
    const b = await fr.boundingBox();
    const x0 = await K(() => window.__khalfoun.board.state.objects.find((o) => o.kind === 'answer').rect.x);
    await bpage.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await bpage.mouse.down();
    await bpage.mouse.move(b.x + b.width / 2 + 120, b.y + b.height / 2 + 160, { steps: 6 });
    await bpage.mouse.up();
    const x1 = await K(() => window.__khalfoun.board.state.objects.find((o) => o.kind === 'answer').rect.x);
    assert(x1 > x0 + 0.03, `drag did not move it ${x0} → ${x1}`);
    const ans = await rectOf('.board-answer');
    assert(Math.abs(ans.x - x1 * BW) < 3, 'answer box did not follow');
    await bpage.keyboard.press('ArrowLeft');
    assert(await K(() => window.__khalfoun.board.state.objects.find((o) => o.kind === 'answer').rect.x) < x1, 'arrow key did nothing');
    await bpage.keyboard.press('Escape');
    assert(!(await K(() => window.__khalfoun.board.moving)), 'Esc did not end move mode');
    assert(await K(() => window.__khalfoun.questionBoard.open), 'Esc closed the question board too');
    assert(await bpage.locator('.board-frames').isHidden(), 'frames stayed');
    await K(() => { window.__khalfoun.board.idleMs = 300; window.__khalfoun.board.setMoving(true); });
    await bpage.waitForTimeout(700);
    assert(!(await K(() => window.__khalfoun.board.moving)), 'move mode did not turn itself off');
    await K(() => { window.__khalfoun.board.idleMs = 20000; });
  });

  await check(`B ${BW}×${BH}: the board comes back after a crash (layout, places, results, question)`, async () => {
    await bpage.waitForTimeout(3400);
    const saved = await K(() => window.__lessonSaved);
    assert(saved?.board?.model?.layout === 'three' && saved.board.results.items.length === 1 && saved.qboard?.text, JSON.stringify(saved?.board).slice(0, 200));
    await bpage.reload();
    await bpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
    await bpage.waitForTimeout(800);
    const st = await K(() => ({ layout: window.__khalfoun.board.state.layout, n: window.__khalfoun.board.results.items.length, q: window.__khalfoun.questionBoard.open, card: Boolean(document.querySelector('.qboard.in-board')), recalls: document.querySelectorAll('.board-recall').length, rail: !document.querySelector('.results-rail').hidden }));
    assert(st.layout === 'three' && st.n === 1 && st.q && st.card && st.recalls === 2 && st.rail, JSON.stringify(st));
    assert(await rectOf('.board-answer'), 'answer box not back');
    await bpage.waitForTimeout(3000); // Khalfoun goes back to his corner
    const card = await rectOf('.qboard.in-board'); const me = await rectOf('#stage');
    assert(!over(card, me), `Khalfoun under the question card ${JSON.stringify([card, me])}`);
    await bpage.screenshot({ path: `${outDir}/b4-restored-${BW}.png` });
    // «امسح الشاشة» clears the board's ink things; «رجع الشاشة عادي» gives the full white page back
    await H('رجع الشاشة عادي', 300);
    assert(!(await K(() => Boolean(document.querySelector('.qboard.in-board')))), 'question still a card in the free layout');
  });
  await bpage.close();
}

// ------------------------------------------------- 3.16: live, playful explanations (one card, eight scenes)
{
  const lpage = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  lpage.on('pageerror', (e) => problems.push(`live page error: ${e.message}`));
  lpage.on('console', (m) => { if (m.type() === 'error') problems.push(`live console: ${m.text()}`); });
  await lpage.goto(`${base}?fakevoice=1&avatar=2d`);
  await lpage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1 }));
  });
  await lpage.reload();
  await lpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  const L = (fn, arg) => lpage.evaluate(fn, arg);
  const lhear = async (t, ms = 600) => { await L((s) => window.__khalfoun.hear(s), t); await lpage.waitForTimeout(ms); };
  const LS = () => L(() => window.__khalfoun.liveExplain.state());
  // a still picture of beat i at moment u (the clock is held so the picture shows the middle of a move)
  const still = async (name, i, u) => {
    await L(({ i, u }) => { const le = window.__khalfoun.liveExplain; le.paused = true; le.go(i, { ask: u < 0 }); le.paused = true; if (u >= 0) { le.phase = 'play'; le.clock = le.beat.ms * u; } le.draw(u < 0 ? 0 : u); }, { i, u });
    await lpage.waitForTimeout(200);
    await lpage.screenshot({ path: `${outDir}/live-${name}.png` });
  };
  const opsOf = () => L(() => window.__khalfoun.liveExplain.scene.beats.map((b) => b.op));

  await check('Live: «اشرح لي حل ٢س + ٣ = ١١ بالميزان» opens the balance, asks «وين يروح؟», then carries the term across with its sign flipped', async () => {
    await lhear('اشرح لي حل ٢س + ٣ = ١١ بالميزان', 900);
    assert(await lpage.locator('.live-card').isVisible(), 'no live card');
    const st = await LS();
    assert(st?.kind === 'balance' && st.beats >= 5, JSON.stringify(st));
    const ops = await opsOf();
    assert(ops[0] === 'show' && ops.includes('move') && ops.includes('divide') && ops.at(-1) === 'done', ops.join(','));
    assert(await L(() => Boolean(window.__khalfoun.board.state.objects.find((o) => o.kind === 'live'))), 'the card is not on the lesson board');
    const mv = ops.indexOf('move');
    await still('balance-ask', mv, -1);
    assert(/وين يروح/.test(await lpage.locator('.live-caption').textContent()), 'the «وين يروح؟» pause is not shown');
    await still('balance-carry', mv, 0.55);
    await still('balance-divide', ops.indexOf('divide'), 0.6);
    await still('balance-done', ops.length - 1, 0.9);
    // Khalfoun's bubble says the beat, with Arabic digits
    await L(() => { const le = window.__khalfoun.liveExplain; le.paused = false; le.go(1, { ask: false }); });
    await lpage.waitForTimeout(300);
    assert(/[٠-٩]/.test(await lpage.locator('#bubble-text').textContent()), 'the beat is not said');
  });

  await check('Live: «كمل / رجع / عيد / أسرع / أبطأ / وقف» by voice, and a tap on a tile replays its move', async () => {
    await L(() => { const le = window.__khalfoun.liveExplain; le.paused = false; le.go(0, { ask: false }); });
    await lhear('كمل', 100); await lhear('كمل', 300);
    const a = await LS();
    assert(a.beat >= 1, `«كمل» did not move on: ${JSON.stringify(a)}`);
    await lhear('رجع', 300);
    assert((await LS()).beat < a.beat || a.beat === 0, 'رجع did not go back');
    await lhear('أسرع', 100);
    assert((await LS()).speed > 1, 'أسرع');
    await lhear('أبطأ', 100); await lhear('أبطأ', 100);
    assert((await LS()).speed < 1, 'أبطأ');
    await lhear('وقف', 200);
    assert((await LS()).paused, 'وقف did not pause');
    await lpage.waitForTimeout(400);
    assert(await L(() => window.__khalfoun.liveExplain.raf === 0), 'a paused card keeps drawing frames');
    await lhear('وقف', 100);
    assert((await LS()).paused, 'the second «وقف» started him again');
    await lhear('كمل', 100);
    assert(!(await LS()).paused, '«كمل» did not go on');
    // a tile that a move brought: tapping it plays that move again
    const ops = await opsOf();
    const mv = ops.indexOf('move');
    await L((i) => { const le = window.__khalfoun.liveExplain; le.paused = true; le.go(i, { ask: false }); le.paused = true; le.phase = 'play'; le.clock = le.beat.ms; le.draw(1); }, mv);
    const hit = await L(() => { const le = window.__khalfoun.liveExplain; const tiles = new Set(le.scene.beats.filter((b) => b.tile).map((b) => b.tile)); const h = (le.hits || []).find((q) => tiles.has(q.tile)); const r = le.canvas.getBoundingClientRect(); return h ? { x: r.left + h.x + h.w / 2, y: r.top + h.y + h.h / 2, tile: h.tile } : null; });
    assert(hit, 'no tile to tap');
    await lpage.mouse.click(hit.x, hit.y);
    await lpage.waitForTimeout(150);
    const after = await L(() => { const le = window.__khalfoun.liveExplain; return { tile: le.beat.tile, op: le.beat.op, again: le.phase === 'play' && le.clock < le.beat.ms / 2, paused: le.paused }; });
    assert(after.tile === hit.tile && after.op === 'move' && after.again && !after.paused, `the tap did not replay the tile's move ${JSON.stringify(after)} (${hit.tile})`);
    // a frame is cheap (it runs on the school laptops' Intel graphics)
    const ms = await L(() => { const le = window.__khalfoun.liveExplain; const t0 = performance.now(); for (let i = 0; i < 30; i += 1) le.draw(0.5); return (performance.now() - t0) / 30; });
    assert(ms < 8, `a frame takes ${ms.toFixed(1)} ms`);
    await lhear('سكر الشرح', 300);
    assert(!(await lpage.locator('.live-card').count()), '«سكر الشرح» did not close it');
  });

  const scenes = [
    ['fraction', 'اشرح ١/٤ + ٢/٤ بالخبز', 'combine'],
    ['array', 'اشرح ٣ × ٤ بالتمر', 'turn'],
    ['numberline', 'اشرح سالب ٣ زائد ٧ على خط الأعداد', 'hop'],
    ['place', 'اشرح القيمة المنزلية للعدد ٢٤٣', 'tie'],
    ['percent', 'اشرح ٢٥٪ من ٨٠ بالكاس', 'pour'],
    ['area', 'اشرح مساحة متوازي الأضلاع', 'slide'],
    ['story', 'اشرح القصة: عند أحمد ٨ تمرات وأعطى سالم ٣ وأكل ٢', 'give'],
  ];
  for (const [kind, said, key] of scenes) {
    await check(`Live: «${said}» plays the ${kind} scene to the end`, async () => {
      await lhear(said, 700);
      const st = await LS();
      assert(st?.kind === kind, `${said} → ${JSON.stringify(st)}`);
      const ops = await opsOf();
      assert(ops.includes(key), `${kind}: no ${key} beat (${ops.join(',')})`);
      await still(`${kind}`, ops.indexOf(key), 0.55);
      await still(`${kind}-done`, ops.length - 1, 0.9);
      // played for real at top speed, it reaches the end on its own (the asks wait, then go on)
      await L(() => { const le = window.__khalfoun.liveExplain; le.speed = 2.5; le.paused = false; le.asked = new Set(le.scene.beats.map((_, i) => i)); le.go(0, { ask: false }); });
      // (the page's CSP refuses waitForFunction's string eval on CI's Playwright, so poll with evaluate)
      const end = Date.now() + 40000;
      let done = false;
      while (!done && Date.now() < end) {
        done = await L(() => { const le = window.__khalfoun.liveExplain; return le.i === le.last && le.phase !== 'play'; });
        if (!done) await lpage.waitForTimeout(100);
      }
      assert(done, `${kind}: never reached the end on its own`);
      await lpage.waitForTimeout(400);
    });
  }

  await check('Live: reduced effects keep the scene but drop the surprises; «امسح الشاشة» clears the card', async () => {
    await L(() => { window.__khalfoun.liveExplain.d.calm = () => true; });
    await lhear('اشرح ٣ × ٤ بالتمر', 500);
    assert(await L(() => window.__khalfoun.liveExplain.scene.beats.every((b) => !b.surprise)), 'surprises stay with reduced effects');
    await lhear('امسح الشاشة', 300);
    assert(!(await lpage.locator('.live-card').count()), '«امسح الشاشة» left the live card');
  });
  await lpage.close();
}

// ------------------------------------------------- 3.17: the explanation stage (any lesson, any subject)
{
  const gpage = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  gpage.on('pageerror', (e) => problems.push(`stage page error: ${e.message}`));
  gpage.on('console', (m) => { if (m.type() === 'error') problems.push(`stage console: ${m.text()}`); });
  await gpage.goto(`${base}?fakevoice=1&avatar=2d`);
  await gpage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1 }));
  });
  await gpage.reload();
  const G = (fn, arg) => gpage.evaluate(fn, arg);
  // (no waitForFunction: the page's CSP refuses its string eval on CI's Playwright; poll with evaluate)
  const gUntil = async (fn, ms = 8000, arg) => { const end = Date.now() + ms; for (;;) { const v = await G(fn, arg); if (v || Date.now() > end) return v; await gpage.waitForTimeout(100); } };
  assert(await gUntil(() => document.documentElement.dataset.ready === '1', 15000), 'stage page never ready');
  const ghear = async (t, ms = 300) => { await G((s) => window.__khalfoun.hear(s), t); await gpage.waitForTimeout(ms); };
  const GS = () => G(() => window.__khalfoun.liveExplain.state());
  // a still of beat i at moment u: the clock is held and the card paused, one real frame is drawn
  const gstill = async (name, i, u) => {
    await G(({ i, u }) => { const le = window.__khalfoun.liveExplain; le.paused = true; le.go(i, { ask: false }); le.paused = true; le.phase = 'play'; le.clock = le.beat.ms * u; le.kick(true); }, { i, u });
    await gpage.waitForTimeout(250);
    const drawn = await gUntil(() => { const le = window.__khalfoun.liveExplain; return le.raf === 0 && (le.hits || []).some((h) => h.stageId); }, 3000);
    assert(drawn, `${name}: nothing drawn on the stage`);
    await gpage.screenshot({ path: `${outDir}/stage-${name}.png` });
  };
  const lessons = [
    ['irab', 'أعرب ذهب الطالب إلى المدرسة', 'irab_dhahaba'],
    ['water', 'اشرح دورة الماء', 'water_cycle'],
    ['earth', 'اشرح طبقات الأرض', 'earth_layers'],
    ['oman', 'اشرح محافظات عمان', 'oman_map'],
    ['history', 'اشرح تاريخ عمان', 'oman_history'],
    ['english', 'علمهم الفواكه بالانجليزي', 'english_fruits'],
  ];
  for (const [name, said] of lessons) {
    await check(`Stage: «${said}» opens the stage, says its first beat, and draws every beat`, async () => {
      await ghear(said, 200);
      const st = await gUntil(() => { const s = window.__khalfoun.liveExplain.state(); return s?.kind === 'stage' ? s : null; }, 4000);
      assert(st && st.beats >= 3, `${said} → ${JSON.stringify(st)}`);
      const first = await G(() => window.__khalfoun.liveExplain.scene.beats[0].say);
      // the bubble says the beat (waited for, not after a fixed pause)
      const said0 = await gUntil((f) => (document.querySelector('#bubble-text')?.textContent || '').includes(f.slice(0, 12)), 5000, first);
      assert(said0, `${name}: the first beat is not said («${first}»)`);
      await gstill(`${name}-mid`, Math.floor(st.beats / 2), 0.6);
      await gstill(name, st.beats - 1, 1);
      // drawing one frame of the fullest beat is cheap (Iris Xe budget: the card runs at ≤30fps)
      const ms = await G(() => { const le = window.__khalfoun.liveExplain; const t0 = performance.now(); for (let k = 0; k < 20; k += 1) le.draw(0.5 + k / 40); return (performance.now() - t0) / 20; });
      assert(ms < 8, `${name}: a frame costs ${ms.toFixed(1)}ms`);
      assert(await G(() => window.__khalfoun.liveExplain.raf === 0), `${name}: a paused stage keeps drawing frames`);
    });
  }

  await check('Stage: «كمل / رجع / وقف / سكر الشرح» by voice, and a tap on a thing replays the beat that brought it', async () => {
    await ghear('اشرح دورة الماء', 200);
    await gUntil(() => window.__khalfoun.liveExplain.state()?.kind === 'stage');
    await G(() => { const le = window.__khalfoun.liveExplain; le.paused = false; le.go(0, { ask: false }); });
    // the first «كمل» finishes the drawing of the beat at once, the next goes on
    await ghear('كمل', 100); await ghear('كمل', 300);
    const a = await GS();
    assert(a.beat >= 1, `«كمل» did not move on: ${JSON.stringify(a)}`);
    await ghear('رجع', 300);
    assert((await GS()).beat < a.beat, '«رجع» did not go back');
    await ghear('وقف', 300);
    assert((await GS()).paused, '«وقف» did not pause');
    // a tap: go to the last beat, tap the first step, its beat (0) plays again
    await G(() => { const le = window.__khalfoun.liveExplain; le.paused = true; le.go(le.last, { ask: false }); le.phase = 'play'; le.clock = le.beat.ms; le.draw(1); });
    const hit = await G(() => { const le = window.__khalfoun.liveExplain; const b = le.canvas.getBoundingClientRect(); const h = le.hits.filter((x) => x.stageId).sort((p, q) => p.w * p.h - q.w * q.h)[0]; return { x: b.left + h.x + h.w / 2, y: b.top + h.y + h.h / 2, id: h.stageId, want: le.scene.beats.findIndex((bt) => bt.added.includes(h.stageId)) }; });
    await G((h) => { const c = window.__khalfoun.liveExplain.canvas; c.dispatchEvent(new PointerEvent('pointerdown', { clientX: h.x, clientY: h.y, bubbles: true })); }, hit);
    assert((await GS()).beat === hit.want, `tap on ${hit.id} → beat ${(await GS()).beat}, want ${hit.want}`);
    await ghear('سكر الشرح', 300);
    assert(!(await gpage.locator('.live-card').count()), '«سكر الشرح» left the stage');
  });

  await check('Stage: a question to the class pauses the stage and shows it on the picture', async () => {
    await ghear('اشرح دورة الماء', 200);
    await gUntil(() => window.__khalfoun.liveExplain.state()?.kind === 'stage');
    const j = await G(() => window.__khalfoun.liveExplain.scene.beats.findIndex((b) => b.ask));
    assert(j >= 0, 'the water cycle asks nothing');
    await G((j) => { const le = window.__khalfoun.liveExplain; le.paused = false; le.asked = new Set(); le.go(j); }, j);
    const st = await GS();
    assert(st.phase === 'ask', `no pause on the question: ${JSON.stringify(st)}`);
    await gpage.waitForTimeout(500);
    assert((await GS()).phase === 'ask', 'the question pause ended at once');
    await gpage.screenshot({ path: `${outDir}/stage-ask.png` });
    await ghear('سكر الشرح', 200);
  });

  await check('Stage: Claude\'s beats arrive in pieces, each beat plays as soon as it is complete, and the full call keeps it', async () => {
    const script = { title: 'أجزاء النبات', subject: 'science', beats: [
      { say: 'النبتة لها أجزاء، نشوفها وحدة وحدة.', add: [{ id: 'f', type: 'flow', slots: 4 }, { id: 'r', type: 'step', in: 'f', text: 'الجذر', icon: '🌱' }], point: 'r', gesture: 'present' },
      { say: 'الساق ترفع الماء لفوق.', add: [{ id: 's', type: 'step', in: 'f', text: 'الساق', icon: '🌿' }, { id: 'a1', type: 'arrow', from: 'r', to: 's' }], point: 's' },
      { say: 'الورقة تصنع الغذاء بضوء الشمس.', add: [{ id: 'l', type: 'step', in: 'f', text: 'الورقة', icon: '🍃' }, { id: 'a2', type: 'arrow', from: 's', to: 'l' }], point: 'l', ask: 'منو يعرف وش اسم هالعملية؟' },
      { say: 'والزهرة تصير ثمرة.', add: [{ id: 'z', type: 'step', in: 'f', text: 'الزهرة', icon: '🌸' }], mark: [{ id: 'l', kind: 'glow' }], point: 'z', gesture: 'celebrate' },
    ] };
    const json = JSON.stringify(script);
    const cut = json.indexOf('"say":"الساق');
    await G((c) => window.__khalfoun.liveExplain.stageStream({ id: 'tu-ui', chunk: c }), json.slice(0, cut));
    const one = await gUntil(() => { const s = window.__khalfoun.liveExplain.state(); return s?.kind === 'stage' ? s : null; }, 3000);
    assert(one && one.beats === 1, `first beat not live: ${JSON.stringify(one)}`);
    for (let k = cut; k < json.length; k += 37) await G((c) => window.__khalfoun.liveExplain.stageStream({ id: 'tu-ui', chunk: c }), json.slice(k, k + 37));
    await G(() => window.__khalfoun.liveExplain.stageStream({ id: 'tu-ui', end: true }));
    assert((await GS()).beats === 4, `streamed beats: ${JSON.stringify(await GS())}`);
    const r = await G((s) => window.__khalfoun.liveExplain.command({ op: 'stage', script: s }), script);
    assert(r?.ok && (await GS()).beats === 4, `the full call did not keep the streamed stage: ${JSON.stringify(r)}`);
    await gstill('streamed', 3, 1);
    await ghear('سكر الشرح', 200);
  });
  await gpage.close();
}

// ------------------------------------------------- 3.18: the maths lesson library (1000+ lessons)
{
  const mpage = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  mpage.on('pageerror', (e) => problems.push(`lessons page error: ${e.message}`));
  mpage.on('console', (m) => { if (m.type() === 'error') problems.push(`lessons console: ${m.text()}`); });
  await mpage.goto(`${base}?fakevoice=1&avatar=2d`);
  await mpage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1 }));
  });
  await mpage.reload();
  // poll (no waitForFunction)
  const poll = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await mpage.evaluate(fn, arg); if (v) return v; await mpage.waitForTimeout(100); } return null; };
  await poll(() => document.documentElement.dataset.ready === '1', 15000);
  const M = (fn, arg) => mpage.evaluate(fn, arg);
  const mhear = async (t, ms = 500) => { await M((s) => window.__khalfoun.hear(s), t); await mpage.waitForTimeout(ms); };
  const mstill = async (name, i, u) => {
    await M(({ i, u }) => { const le = window.__khalfoun.liveExplain; le.paused = true; le.go(i, { ask: u < 0 }); le.paused = true; if (u >= 0) { le.phase = 'play'; le.clock = le.beat.ms * u; } le.draw(u < 0 ? 0 : u); }, { i, u });
    await mpage.waitForTimeout(200);
    await mpage.screenshot({ path: `${outDir}/maths-${name}.png` });
  };
  const mops = () => M(() => window.__khalfoun.liveExplain.scene.beats.map((b) => b.op));

  await check('Lessons: «وريني دروس الصف السابع» opens the panel on grade 7, and searching finds Pythagoras', async () => {
    await mhear('وريني دروس الصف السابع', 400);
    assert(await poll(() => Boolean(document.querySelector('.lesson-lib'))), 'no lesson panel');
    const g = await M(() => ({ on: document.querySelector('.ll-grade.on')?.textContent, n: document.querySelectorAll('.ll-lesson').length, count: document.querySelector('.ll-count').textContent }));
    assert(g.on === '٧' && g.n > 10, JSON.stringify(g));
    assert(/[٠-٩]{4}/.test(g.count), `the count is not shown: ${g.count}`);
    const bubble = await poll(() => /الصف السابع/.test(document.querySelector('#bubble-text')?.textContent || ''), 4000);
    assert(bubble, 'Khalfoun did not say which grade');
    await mpage.screenshot({ path: `${outDir}/maths-panel-grade7.png` });
    await mpage.locator('.ll-search').fill('فيثاغورس');
    const titles = await poll(() => { const t = [...document.querySelectorAll('.ll-ltitle')].map((e) => e.textContent); return t.length ? t : null; });
    assert(titles && titles.length > 5, 'search found nothing');
    assert(!(await M(() => [...document.querySelectorAll('.ll-ltitle')].some((e) => /[0-9]/.test(e.textContent)))), 'Latin digits in the lesson list');
    await mpage.screenshot({ path: `${outDir}/maths-panel-search.png` });
    // a click on a lesson plays it and closes the panel
    await mpage.locator('.ll-lesson').first().click();
    assert(await poll(() => Boolean(window.__khalfoun.liveExplain.scene?.lessonId) && !document.querySelector('.lesson-lib')), 'the clicked lesson did not open');
  });

  await check('Lessons: «اشرح درس نظرية فيثاغورس» plays intro → squares → worked → quiz; the engine stamp appears; a tap on the right card reveals', async () => {
    await mhear('اشرح درس نظرية فيثاغورس', 600);
    assert(await poll(() => /pyth/.test(window.__khalfoun.liveExplain.scene?.lessonId || '')), 'the Pythagoras lesson did not open');
    const ops = await mops();
    assert(ops[0] === 'intro' && ops.includes('worked') && ops.at(-2) === 'quiz' && ops.at(-1) === 'reveal', ops.join(','));
    // the worked answers go to the real engine: the stamp shows when SymPy agrees (skipped when the page has no engine)
    const hasEngine = await M(() => Boolean(window.khalfoun?.math?.solve));
    if (hasEngine) assert(await poll(() => window.__khalfoun.liveExplain.scene?.verified === true, 60000), 'the engine did not verify the lesson');
    await mstill('pyth-intro', 0, 0.8);
    await mstill('pyth-squares', ops.indexOf('pour'), 0.6);
    const wk = ops.lastIndexOf('worked');
    await mstill('pyth-worked-ask', wk, -1);
    assert(/كم الجواب/.test(await mpage.locator('.live-caption').textContent()), 'the «كم الجواب؟» pause is not shown');
    const qi = ops.indexOf('quiz');
    await mstill('pyth-quiz', qi, 0.9);
    const pick = await M(() => { const le = window.__khalfoun.liveExplain; const ans = le.beat.lesson.answer; const hits = (le.hits || []).filter((h) => h.choice !== undefined); const r = le.canvas.getBoundingClientRect(); const toXY = (h) => ({ x: r.left + h.x + h.w / 2, y: r.top + h.y + h.h / 2 }); const right = hits.find((h) => h.choice === ans); const wrong = hits.find((h) => h.choice !== ans); return right && wrong ? { right: toXY(right), wrong: toXY(wrong) } : null; });
    assert(pick, 'the four choice cards are not clickable');
    await mpage.mouse.click(pick.wrong.x, pick.wrong.y);
    await mpage.waitForTimeout(250);
    assert(await M(() => window.__khalfoun.liveExplain.beat.op === 'quiz'), 'a wrong pick moved on');
    await mpage.mouse.click(pick.right.x, pick.right.y);
    assert(await poll(() => window.__khalfoun.liveExplain.beat.op === 'reveal', 3000), 'the right pick did not reveal');
    await mpage.waitForTimeout(500);
    await mpage.screenshot({ path: `${outDir}/maths-pyth-reveal.png` });
  });

  await check('Lessons: «درس عشوائي في الكسور», «الدرس التالي», new scene kinds draw fast, and «سكر مكتبة الدروس» closes', async () => {
    await mhear('درس عشوائي في الكسور', 500);
    const id = await poll(() => window.__khalfoun.liveExplain.scene?.lessonId);
    const topicName = await M(() => window.__khalfoun.lessons.current?.topicName || '');
    assert(id && /كسر|كسور/.test(topicName), `${id} ${topicName}`);
    await mhear('الدرس التالي', 500);
    const id2 = await M(() => window.__khalfoun.liveExplain.scene?.lessonId);
    assert(id2 && id2 !== id && id2.split('-').slice(0, -1).join('-') === id.split('-').slice(0, -1).join('-'), `${id} → ${id2}`);
    // each new kind once: open, draw the middle of every beat, time it
    for (const [lid, name] of [['g9-factor-03', 'tiles'], ['g7-circle-area-05', 'circle-area'], ['g9-two-events-05', 'dice'], ['g11-matrix-mul-03', 'matrix'], ['g8-cuboid-04', 'volume'], ['g8-proportion-02', 'ratio']]) {
      const r = await M((x) => window.__khalfoun.lessons.openLesson(x), lid);
      if (!r?.ok) { assert(false, `${lid}: ${r?.error}`); continue; }
      const ms = await M(() => { const le = window.__khalfoun.liveExplain; const n = le.scene.beats.length; let worst = 0; for (let i = 0; i < n; i += 1) { le.paused = true; le.go(i, { ask: false }); le.paused = true; le.phase = 'play'; le.clock = le.beat.ms * 0.6; const t0 = performance.now(); le.draw(0.6); worst = Math.max(worst, performance.now() - t0); } return worst; });
      assert(ms < 33, `${lid}: a frame took ${ms.toFixed(1)} ms`);
      const sc = await mops();
      await mstill(name, Math.max(1, sc.indexOf('worked') - 1), 0.85);
    }
    await mhear('سكر مكتبة الدروس', 400);
    assert(await poll(() => !document.querySelector('.live-card') && !document.querySelector('.lesson-lib'), 3000), 'the lesson did not close');
  });
  await mpage.close();
}

const B0 = (p, fn, arg) => p.evaluate(fn, arg);
// ---- 3.19: a body that speaks (gestures, pointing with IK, gaze) on 3D and 2D
{
  const bpage = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });
  bpage.on('console', (m) => { if (m.type() === 'error') problems.push(`body console: ${m.text()}`); });
  bpage.on('pageerror', (e) => problems.push(`body page error: ${e.message}`));
  await bpage.goto(`${base}?avatar=3d&softgl=1`);
  await B0(bpage, () => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 0 }));
  });
  await bpage.reload();
  // (no waitForFunction: CI's Playwright cannot run it under the page CSP)
  for (let i = 0; i < 100 && (await bpage.evaluate(() => document.documentElement.dataset.ready)) !== '1'; i += 1) await bpage.waitForTimeout(100);
  const B = (fn, arg) => bpage.evaluate(fn, arg);
  const quiet = () => B(() => { const b = document.getElementById('bubble'); if (b) b.hidden = true; });
  const stageClip = async (extra = {}) => {
    const r = await B(() => { const b = document.getElementById('stage').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
    const left = extra.left ?? 110; const right = extra.right ?? 110;
    const x = Math.max(0, r.x - left); const y = Math.max(0, r.y - (extra.top ?? 180));
    return { x, y, width: Math.min(1280 - x, r.w + left + right), height: Math.min(760 - y, r.h + (extra.top ?? 180) + 20) };
  };
  /** n frames at 30 fps, drawn by hand so the picture is the moment we want. */
  const frames = (n) => B((k) => { const c = window.__khalfoun.character; for (let i = 0; i < k; i += 1) c.render(1 / 30, {}, { free: true }); }, n);

  await check('Body 3.19: the 3D Khalfoun plays meaningful gestures (welcome, counting, present, wait, think, this big)', async () => {
    const kind = await B(async () => { const k = window.__khalfoun; const kd = await k.character.use('3d'); k.motion.stay?.(); k.character.setEmotion({ emotion: 'happy', intensity: 1 }); return kd; });
    assert(kind === '3d', `3D did not start (${kind})`);
    for (const [name, at, file] of [['welcome', 21, 'body-welcome-heart'], ['welcome', 56, 'body-welcome-open'], ['count_3', 30, 'body-count-3'], ['present', 27, 'body-present'], ['wait', 30, 'body-wait'], ['think', 36, 'body-think'], ['this_big', 30, 'body-this-big']]) {
      const ok = await B((n) => window.__khalfoun.character.gesture(n), name);
      assert(ok, `${name} was refused`);
      await frames(at);
      assert(await B(() => window.__khalfoun.character.gesturing) === name, `${name} is not playing`);
      await quiet();
      await bpage.screenshot({ path: `${outDir}/${file}.png`, clip: await stageClip() });
      await frames(120);
    }
    assert(await B(() => window.__khalfoun.character.gesture('point_finger_at_student')) === false, 'an unknown gesture was accepted');
  });

  await check('Body 3.19: he points at a spot on the board with an open hand (IK), looks at it, then comes back; the cane on his other side', async () => {
    const r = await B(async () => {
      const k = window.__khalfoun;
      const st = document.getElementById('stage').getBoundingClientRect();
      // a little board card with a step of a solution: he points at it
      const mark = (x, y) => { const d = document.createElement('div'); d.className = 'body-target'; d.textContent = '٢س + ٣ = ١١'; Object.assign(d.style, { position: 'fixed', left: `${x - 90}px`, top: `${y - 28}px`, width: '180px', height: '56px', lineHeight: '56px', textAlign: 'center', font: 'bold 28px sans-serif', background: '#fff', borderRadius: '12px', border: '3px solid #2d7a4d', boxShadow: '0 4px 14px #0003', zIndex: 99999 }); document.body.appendChild(d); };
      const draw = (n) => { for (let i = 0; i < n; i += 1) k.character.render(1 / 30, {}, { free: true }); };
      const target = { x: Math.max(110, st.left - 260), y: st.top - 40 };
      mark(target.x, target.y);
      draw(60);
      const rest = k.character.handPoint('R');
      const hand = k.character.pointAt(target.x, target.y, { hold: 4 });
      draw(24);
      const pointing = k.character.handPoint('R');
      return { hand, rest, pointing, target, by: k.character.pointing };
    });
    assert(r.hand === 'R' && r.by === 'R', `pointed with ${r.hand}`);
    const d0 = Math.hypot(r.rest.x - r.target.x, r.rest.y - r.target.y);
    const d1 = Math.hypot(r.pointing.x - r.target.x, r.pointing.y - r.target.y);
    assert(d1 < d0 - 25, `the hand did not reach toward the spot (${d0.toFixed(0)} → ${d1.toFixed(0)} px)`);
    await quiet();
    await bpage.screenshot({ path: `${outDir}/body-point-open-hand.png`, clip: await stageClip({ left: 380, top: 160 }) });
    await frames(200);
    const back = await B(() => window.__khalfoun.character.pointing);
    assert(back === null, 'he kept pointing after the hold');
    const r2 = await B(() => {
      const k = window.__khalfoun;
      const st = document.getElementById('stage').getBoundingClientRect();
      const x = Math.min(st.right + 260, innerWidth - 90); const y = st.top + 10;
      const d = document.createElement('div'); d.className = 'body-target'; d.textContent = 'س = ٤'; Object.assign(d.style, { position: 'fixed', left: `${x - 70}px`, top: `${y - 28}px`, width: '140px', height: '56px', lineHeight: '56px', textAlign: 'center', font: 'bold 28px sans-serif', background: '#fff', borderRadius: '12px', border: '3px solid #2d4a7a', boxShadow: '0 4px 14px #0003', zIndex: 99999 }); document.body.appendChild(d);
      return k.character.pointAt(x, y, { hold: 3 });
    });
    assert(r2 === 'L', `the far right spot should get the cane (${r2})`);
    await frames(24);
    await quiet();
    await bpage.screenshot({ path: `${outDir}/body-point-cane.png`, clip: await stageClip({ right: 400, top: 160 }) });
    await frames(200);
    await B(() => document.querySelectorAll('.body-target').forEach((e) => e.remove()));
  });

  await check('Body 3.19: Claude\'s [gesture:…] tag plays and is never shown or said; the words alone choose a gesture', async () => {
    const r = await B(() => {
      const k = window.__khalfoun;
      const clean = k.bodyLanguage.sentence('[gesture:count_2] عندنا خطوتين [look:board] بس.', { spoken: false });
      return { clean, playing: k.character.gesturing };
    });
    assert(r.clean === 'عندنا خطوتين بس.', `tag left in: ${r.clean}`);
    assert(r.playing === 'count_2', `tag gesture not playing (${r.playing})`);
    await frames(120);
    await B(() => window.__khalfoun.mind?.onEvent?.({ type: 'text', text: '[happy] [gesture:welcome] هلا والله بالشباب' }));
    let text = '';
    for (let i = 0; i < 40 && !/هلا والله بالشباب/.test(text); i += 1) { await bpage.waitForTimeout(100); text = await bpage.locator('#bubble-text').textContent(); }
    if (await B(() => Boolean(window.__khalfoun.mind))) {
      assert(/هلا والله بالشباب/.test(text), `bubble: ${text}`);
      assert(!/gesture|\[/.test(text), `the tag shows in the bubble: ${text}`);
    }
  });

  await check('Body 3.19: the flat 2D body falls back to its own moves for the same calls', async () => {
    const r = await B(async () => {
      const k = window.__khalfoun;
      await k.character.use('2d');
      k.animator.stop?.();
      const g = k.character.gesture('count_3');
      const anim = k.animator.playing;
      const st = document.getElementById('stage').getBoundingClientRect();
      const hand = k.character.pointAt(st.left - 300, st.top + 40, { hold: 1 });
      return { g, anim, hand, after: k.animator.playing, svg: Boolean(document.querySelector('#stage svg')) };
    });
    assert(r.svg && r.g === true, 'no 2D body or gesture refused');
    assert(/count_fingers/.test(String(r.anim?.name || r.anim)), `count_3 did not play count_fingers (${JSON.stringify(r.anim)})`);
    assert(/point_left/.test(String(r.after?.name || r.after)), `pointing left did not play point_left (${JSON.stringify(r.after)})`);
    await bpage.waitForTimeout(500);
    await quiet();
    await bpage.screenshot({ path: `${outDir}/body-2d-point.png`, clip: await stageClip() });
  });
  await bpage.close();
}

// ------------------------------------------------- 3.20: explaining on the page itself, «هذا», knowing when to offer
{
  const spage = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  spage.on('pageerror', (e) => problems.push(`screen page error: ${e.message}`));
  spage.on('console', (m) => { if (m.type() === 'error') problems.push(`screen console: ${m.text()}`); });
  await spage.goto(`${base}?fakevoice=1&avatar=2d&vad=energy`);
  await spage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1, classroom: { students: ['مريم', 'سالم'] } }));
  });
  await spage.reload();
  await spage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  const S = (fn, arg) => spage.evaluate(fn, arg);
  const shear = async (t, ms = 600) => { await S((x) => window.__khalfoun.hear(x), t); await spage.waitForTimeout(ms); };
  const withOb = (st) => ({ ...st, items: st.items.map((i) => ({ ...i, ob: { ...i.box } })) });
  const pageState = withOb(buildScreenState({ app: 'msedge', window: 'كتاب الرياضيات - الصف السادس.pdf', ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] }));
  const slideState = withOb(buildScreenState({ app: 'powerpnt', window: 'الكسور.pptx', slide: { index: 4, count: 12 }, text: SLIDE_TEXT }));
  // a picture of the page under the overlay, every line exactly where the screen state says it is
  const paint = (kind) => S(({ kind, lines, fig }) => {
    document.getElementById('fake-page')?.remove();
    window.__khalfoun.preview?.setEnabled(false); // the preview's made-up windows off: the page is the screen
    const mk = (tag, style, text) => { const e = document.createElement(tag); Object.assign(e.style, style); if (text) e.textContent = text; return e; };
    const pg = mk('div', { position: 'fixed', inset: '0', zIndex: '0', pointerEvents: 'none', direction: 'rtl', fontFamily: 'Tajawal, Tahoma, sans-serif', color: '#1c2430' });
    pg.id = 'fake-page';
    if (kind === 'book') {
      pg.style.background = 'linear-gradient(90deg, #e9e6dc 0 18%, #fffdf7 18% 82%, #e9e6dc 82%)';
      const band = mk('div', { position: 'absolute', left: '18%', right: '18%', top: '0', height: '40px', background: '#2f7d6d', color: '#fff', font: '700 16px Tajawal, Tahoma', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 18px' });
      band.append(mk('span', {}, 'الرياضيات · الصف السادس · الجزء الأول'), mk('span', {}, 'الوحدة ٣'));
      pg.append(band);
    } else {
      pg.style.background = 'radial-gradient(circle at 80% 10%, #fff6dd, #fde9b8 60%, #f7d68f)';
      pg.append(mk('div', { position: 'absolute', left: '260px', right: '260px', top: '96px', bottom: '150px', borderRadius: '18px', background: '#fffef9', boxShadow: '0 10px 30px rgba(0,0,0,.18)' }));
    }
    for (const l of lines) {
      const title = l.kind === 'title';
      pg.append(mk('div', { position: 'absolute', left: `${l.box.x}px`, top: `${l.box.y}px`, width: `${l.box.w}px`, height: `${l.box.h}px`, font: `${title ? 800 : 600} ${Math.round(l.box.h * (title ? 0.62 : 0.72))}px/1.1 Tajawal, Tahoma, sans-serif`, whiteSpace: 'nowrap', textAlign: 'right', color: title ? '#1f5f52' : '#1c2430' }, l.text));
    }
    if (fig) {
      const box = mk('div', { position: 'absolute', left: `${fig.x}px`, top: `${fig.y}px`, width: `${fig.w}px`, height: `${fig.h}px` });
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', fig.w); svg.setAttribute('height', fig.h);
      const add = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; svg.append(e); };
      add('rect', { x: 30, y: 30, width: fig.w - 60, height: fig.h - 70, fill: '#e7f1fb', stroke: '#1d4f86', 'stroke-width': 3 });
      add('text', { x: fig.w / 2, y: fig.h - 14, 'text-anchor': 'middle', 'font-size': 18, 'font-family': 'Tajawal,Tahoma' }, '٨ سم');
      add('text', { x: 16, y: fig.h / 2, 'font-size': 18, 'font-family': 'Tajawal,Tahoma', transform: `rotate(-90 16 ${fig.h / 2})`, 'text-anchor': 'middle' }, '٥ سم');
      box.append(svg); pg.append(box);
    }
    document.body.prepend(pg);
  }, { kind, lines: kind === 'book' ? TEXTBOOK_OCR.map((l) => ({ ...l, text: l.text === '2x + 3 = 11' ? '٢س + ٣ = ١١' : l.text, kind: l.box.h > 40 ? 'title' : '' })) /* the book's own glyphs (OCR read them as 2x) */ : SLIDE_TEXT.map((l) => ({ ...l, kind: l.title ? 'title' : '' })), fig: kind === 'book' ? TEXTBOOK_FIGURE.box : null });
  // the gate's clocks fast-forwarded (it waits for a thing to stay and for a calm moment), polled until it offers
  const offer = async () => {
    for (let k = 0; k < 40; k += 1) {
      const d = await S(() => { const si = window.__khalfoun.screenUi.intent; const g = si.gate; g.current = null; if (!g.pending) g.screen(si.state); if (g.pending) g.pending.since -= 5000; g.lastSpeech = -Infinity; g.lastOfferAt = -Infinity; return si.tick(); });
      if (d) return d;
      await spage.waitForTimeout(150);
    }
    return null;
  };
  const useState = (st) => S((x) => { window.__fakeScreenState = x; window.__khalfoun.screenUi.intent.setState({ ...x, at: Date.now() }); }, st);
  // the checks drive the gate themselves (its own one-second tick would offer in the middle of them)
  await S(() => { window.__khalfoun.screenUi.intent.stop(); window.__khalfoun.bridge.note ||= (t) => { (window.__notes ||= []).push(String(t)); }; });
  await paint('book');
  await useState(pageState);
  // the Claude mind on (scripted in the preview)
  await S(async () => { const k = window.__khalfoun; await k.bridge.mind.signIn(); await k.bridge.updateSettings({ mind: 'claude' }); k.brain.memory.set({ mind: 'claude' }); await k.mind.refresh(); });

  await check('3.20: «وضّح السؤال الثالث» — Claude gets «هذا = q3», and explains on the page itself: circle, givens underlined with a note, an arrow to the figure, numbered steps', async () => {
    await S((st) => {
      window.__fakeMind = () => [{ ui: 'onscreen', payload: { op: 'show', state: st, steps: [
        { op: 'circle', target: 'q3', say: 'شوفوا السؤال الثالث معي' },
        { op: 'underline', target: 'p2', text: 'المعطيات: الطول ٨ والعرض ٥', say: 'هذي المعطيات' },
        { op: 'arrow', target: 'f1', text: 'هذا المستطيل', color: 'orange', say: 'وهذا الشكل اللي يتكلم عنه' },
        { op: 'note', target: 'q1', text: 'المساحة = الطول × العرض', color: 'green', say: 'نتذكر القانون' },
      ] } }, { text: 'شرحته لكم على الصفحة نفسها 👆' }];
    }, pageState);
    await shear('وضّح السؤال الثالث', 1500);
    const ask = await S(() => window.__khalfoun.bridge._mindAsks.at(-1));
    assert(/q3/.test(ask.context.deixis || '') && /السؤال ٣/.test(ask.context.deixis), `deixis: ${ask.context.deixis}`);
    assert(await spage.locator('.onscreen-layer').count() === 1, 'no layer on the page');
    // the steps play by themselves; jump to the end for the picture
    await S(() => { const l = window.__khalfoun.screenUi.layer; while (l.next()) { /* draw all */ } });
    await spage.waitForTimeout(1600);
    const st = await S(() => window.__khalfoun.screenUi.layer.state());
    assert(st.steps === 4 && st.step === 3 && st.ids.join() === 'q3,p2,f1,q1', JSON.stringify(st));
    const notes = await spage.locator('.os-note').allTextContents();
    assert(notes.length === 3, `notes ${notes.join(' | ')}`);
    const pe = await spage.locator('.onscreen-layer').evaluate((e) => getComputedStyle(e).pointerEvents);
    assert(pe === 'none', 'the layer blocks clicks on the page');
    // no note sits on the page's own text
    const over = await S((items) => [...document.querySelectorAll('.os-note')].flatMap((n) => { const r = n.getBoundingClientRect(); return items.filter((b) => r.left < b.x + b.w - 4 && r.right > b.x + 4 && r.top < b.y + b.h - 4 && r.bottom > b.y + 4).map((b) => `${n.textContent} over ${b.id} ${JSON.stringify([r.left, r.top, r.width, r.height])}`); }), pageState.items.filter((i) => !i.in).map((i) => ({ ...i.ob, id: i.id })));
    await spage.screenshot({ path: `${outDir}/screen-explain-on-page.png` });
    assert(!over.length, `a note covers the page text: ${over.join(' | ')}`);
    await spage.screenshot({ path: `${outDir}/screen-explain-on-page.png` });
  });

  await check('3.20: «اشرح هذا» with the mouse resting on an equation → «هذا» is that equation', async () => {
    await S(() => window.__khalfoun.screenUi.clear());
    await S(() => { window.__fakeMind = () => [{ text: 'تمام.' }]; });
    const m1 = pageState.items.find((i) => i.kind === 'equation' && i.in === 'q1');
    await spage.mouse.move(m1.ob.x + 20, m1.ob.y + 10);
    await spage.mouse.move(m1.ob.x + 24, m1.ob.y + 12);
    await spage.waitForTimeout(800);
    await shear('اشرح هذا', 900);
    const ask = await S(() => window.__khalfoun.bridge._mindAsks.at(-1));
    assert(new RegExp(`= ${m1.id} `).test(ask.context.deixis || '') && /الماوس/.test(ask.context.deixis), `deixis: ${ask.context.deixis}`);
  });

  await check('3.20: two close guesses → «تقصد … ولا …؟» with two buttons; the pick goes to Claude', async () => {
    await spage.mouse.move(20, 300); // away from the page (the old rest fades)
    await spage.waitForTimeout(200);
    const now = await S(() => Date.now());
    const q1 = pageState.items.find((i) => i.id === 'q1');
    const q3 = pageState.items.find((i) => i.id === 'q3');
    // the mouse rested on exercise ١ a moment ago, and exercise ٣ just appeared
    await S(({ q1, q3, now }) => {
      const si = window.__khalfoun.screenUi.intent;
      si.lastDrawn = null; // (the first check's drawing is not part of this)
      si.state = { ...si.state, at: Date.now(), changes: [{ box: q3.ob, ob: q3.ob, at: now - 1000 }] };
      si.dwell.last = { x: q1.ob.x + 40, y: q1.ob.y + 10, dwellMs: 600, at: now - 2500 };
      si.dwell.anchor = null;
    }, { q1, q3, now });
    const before = await S(() => window.__khalfoun.bridge._mindAsks.length);
    await shear('حل هذا', 900);
    const b = await spage.locator('#bubble-text').textContent();
    assert(/^تقصد .+ ولا .+؟$/.test(b.trim()), `bubble: ${b}`);
    const buttons = await spage.locator('#bubble-choices button').allTextContents();
    assert(buttons.length === 2, buttons.join('|'));
    await spage.screenshot({ path: `${outDir}/screen-which-one.png` });
    assert(await S(() => window.__khalfoun.bridge._mindAsks.length) === before, 'went to Claude before the teacher chose');
    await spage.locator('#bubble-choices button').nth(1).click();
    await spage.waitForTimeout(900);
    const ask = await S(() => window.__khalfoun.bridge._mindAsks.at(-1));
    assert(ask.text === 'حل هذا' && /= q\d/.test(ask.context.deixis || ''), JSON.stringify(ask));
  });

  await check('3.20: a new exercise appears and the teacher is quiet → a small chip with three choices; a pick goes to Claude and is learned', async () => {
    const st2 = withOb(buildScreenState({ app: 'msedge', ocr: [...TEXTBOOK_OCR, { text: '٤) اكتب سؤالاً عن مساحة المربع', box: { x: 700, y: 500, w: 480, h: 26 } }] }));
    await useState(st2);
    // fast-forward the gate's clocks (it waits for the exercise to stay and for a calm moment)
    await S(() => { const g = window.__khalfoun.screenUi.intent.gate; g.seen.clear(); g.pending = null; });
    const shown = await offer();
    assert(shown?.type === 'chip', JSON.stringify(shown));
    await spage.waitForTimeout(500);
    const opts = await spage.locator('.suggest-chip .sc-opt').allTextContents();
    assert(opts.length === 3 && /أشرح السؤال/.test(opts[0]) && opts[1] === 'أحلّه خطوة خطوة؟' && opts[2] === 'أسوي سؤال شبيه؟', opts.join(' | '));
    await spage.screenshot({ path: `${outDir}/screen-suggest-chip.png` });
    const before = await S(() => window.__khalfoun.bridge._mindAsks.length);
    await spage.locator('.suggest-chip .sc-opt').nth(2).click();
    await spage.waitForTimeout(900);
    const asks = await S((n) => window.__khalfoun.bridge._mindAsks.slice(n), before);
    assert(asks.length === 1 && /شبيه/.test(asks[0].text), JSON.stringify(asks) + JSON.stringify(await S(() => (window.__notes || []).slice(-6))));
    const stats = await S(() => window.__khalfoun.brain.memory.data.proactiveStats);
    assert(stats?.kinds?.exercise?.similar?.accepted === 1, JSON.stringify(stats));
    assert(!(await spage.locator('.suggest-chip').count()), 'the chip stayed');
  });

  await check('3.20: never while the teacher speaks; ساكت turns it off; the chip answered by voice («الثاني»)', async () => {
    const prep = () => S(() => { const si = window.__khalfoun.screenUi.intent; const g = si.gate; g.seen.clear(); g.current = null; g.screen(si.state); if (g.pending) g.pending.since -= 5000; g.lastSpeech = -Infinity; g.lastOfferAt = -Infinity; });
    await prep();
    assert(await S(() => { const g = window.__khalfoun.screenUi.intent.gate; return g.tick({ speaking: true }); }) === null, 'offered while he spoke');
    await S(() => window.__khalfoun.brain.memory.set({ proactivity: 'silent' }));
    await prep();
    assert(await S(() => window.__khalfoun.screenUi.intent.tick()) === null, 'ساكت still offered');
    await S(() => window.__khalfoun.brain.memory.set({ proactivity: 'suggest' }));
    await prep();
    assert((await offer())?.type === 'chip', 'no chip');
    const before = await S(() => window.__khalfoun.bridge._mindAsks.length);
    await shear('الثاني', 900);
    const asks = await S((n) => window.__khalfoun.bridge._mindAsks.slice(n), before);
    assert(asks.length === 1 && /خطوة خطوة/.test(asks[0].text), JSON.stringify(asks.map((a) => a.text)));
  });

  await check('3.20: a PowerPoint slide: the chip offers «أشرح الشريحة؟», and the explanation goes on the slide', async () => {
    await paint('slide');
    await useState(slideState);
    const shown = await offer();
    assert(shown?.type === 'chip' && shown.options[0].label === 'أشرح الشريحة؟', JSON.stringify(shown?.options));
    await spage.waitForTimeout(400);
    await spage.screenshot({ path: `${outDir}/screen-slide-chip.png` });
    await S(() => window.__khalfoun.screenUi.chip.ignore());
    assert(await S(() => window.__khalfoun.screenUi.intent.gate.stats.streak) === 1, 'the ignore was not counted');
    const r = await S((st) => window.__khalfoun.screenUi.command({ op: 'show', state: st, steps: [{ op: 'highlight', target: 't1', say: 'عنوان الدرس' }, { op: 'circle', target: 'm1', text: 'نفس الجزء من الكل', color: 'purple' }, { op: 'connect', target: 'p1', to: 'm1' }] }), slideState);
    assert(r.ok && r.drawn === 3, JSON.stringify(r));
    await S(() => { const l = window.__khalfoun.screenUi.layer; while (l.next()) { /* all */ } });
    await spage.waitForTimeout(1500);
    await spage.screenshot({ path: `${outDir}/screen-explain-slide.png` });
    await shear('امسح الشاشة', 400);
    assert(!(await spage.locator('.onscreen-layer').count()), '«امسح الشاشة» left the explanation');
  });

  await check('3.20: Claude off — «وش هذا» with the mouse on the figure: circled on the page and named', async () => {
    await paint('book');
    await useState(pageState);
    await S(async () => { const k = window.__khalfoun; await k.bridge.updateSettings({ mind: 'classic' }); k.brain.memory.set({ mind: 'classic' }); await k.mind.refresh(); });
    const f = TEXTBOOK_FIGURE.box;
    await spage.mouse.move(f.x + 100, f.y + 80);
    await spage.mouse.move(f.x + 104, f.y + 82);
    await spage.waitForTimeout(800);
    await shear('وش هذا', 700);
    const st = await S(() => window.__khalfoun.screenUi.layer.state());
    assert(st.open && st.ids[0] === 'f1', JSON.stringify(st));
    const b = await spage.locator('#bubble-text').textContent();
    assert(/الشكل/.test(b), b);
    await spage.waitForTimeout(900);
    await spage.screenshot({ path: `${outDir}/screen-local-this.png` });
  });
  await spage.close();
}

// ------------------------------------------------------------------ 5.6 «خلفون يشتغل بيده»
{
  const mpage = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  mpage.on('pageerror', (e) => problems.push(`5.6 page error: ${e.message}`));
  mpage.on('console', (m) => { if (m.type() === 'error') problems.push(`5.6 console: ${m.text()}`); });
  await mpage.goto(`${base}?fakevoice=1`);
  await mpage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم' }));
  });
  await mpage.reload();
  await mpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  const { SAMPLES } = await import('../src/core/body-math.js');
  const ends = {
    carry: () => document.querySelector('.bm-slot.in')?.textContent === '٥',
    sort: () => document.querySelector('.bm-slot.in')?.textContent === '٥٤' && !document.querySelector('.bm-tile'),
    pull: () => { const q = document.querySelector('.bm-q').getBoundingClientRect(); const s = document.querySelector('.bm-stage').getBoundingClientRect(); return q.left >= s.left - 2 && q.right <= s.right; },
    write: () => { const w = document.querySelector('.bm-wr'); return w.style.visibility === 'visible' && w.style.clipPath === 'none' && w.textContent.includes('٣٦'); },
    hop: () => document.querySelector('.bm-slot.in')?.textContent === '٣' && document.querySelectorAll('.bm-arc').length === 5,
    point: () => [...document.querySelectorAll('.bm-line')].every((l) => getComputedStyle(l).opacity === '1'),
    morph: () => document.querySelector('.bm-morph').textContent.replace(/\s/g, '') === 'x=٥',
    split: () => document.querySelectorAll('.bm-grp').length === 3 && document.querySelectorAll('.bm-grp .bm-blk').length === 12,
  };
  for (const sample of SAMPLES) {
    await check(`5.6: his body does «${sample.move}»`, async () => {
      const r = await mpage.evaluate((s) => window.__khalfoun.bodyMath.command({ op: 'show', ...s }), sample);
      assert(r.ok, JSON.stringify(r));
      await mpage.waitForTimeout(2200);
      await mpage.screenshot({ path: `${outDir}/bm-${sample.move}-1.png` });
      await mpage.waitForTimeout(2600);
      await mpage.screenshot({ path: `${outDir}/bm-${sample.move}-2.png` });
      await mpage.evaluate(() => window.__khalfoun.bodyMath.current);
      await mpage.screenshot({ path: `${outDir}/bm-${sample.move}-3.png` });
      assert(await mpage.evaluate(ends[sample.move]), `«${sample.move}» did not end as it should`);
      // he stays inside the card
      const out = await mpage.evaluate(() => { const a = document.querySelector('.bm-act').getBoundingClientRect(); const s = document.querySelector('.bm-stage').getBoundingClientRect(); return a.left < s.left - 4 || a.right > s.right + 4; });
      assert(!out, 'Khalfoun walked off the card');
    });
  }
  await check('5.6: «وريني حركات خلفون» plays the gallery, «سكر الحركات» closes it, and the card lets clicks through', async () => {
    await mpage.evaluate(() => window.__khalfoun.hear('وريني حركات خلفون'));
    await mpage.waitForTimeout(1500);
    const st = await mpage.evaluate(() => ({ n: document.querySelectorAll('.bm-card').length, t: document.querySelector('.bm-title')?.textContent, c: document.querySelector('.bm-count')?.textContent, pe: getComputedStyle(document.querySelector('.bm-card')).pointerEvents }));
    assert(st.n === 1 && st.t === 'يشيل الرقم ويحطه' && /من/.test(st.c) && st.pe === 'none', JSON.stringify(st));
    await mpage.screenshot({ path: `${outDir}/bm-gallery.png` });
    await mpage.evaluate(() => window.__khalfoun.hear('سكر الحركات'));
    await mpage.waitForTimeout(700);
    assert(await mpage.locator('.bm-card').count() === 0, 'the card stayed');
  });
  await mpage.close();
}

// ------------------------------------------------------------------ 5.13 «الطيّار»
{
  const ppage = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  ppage.on('pageerror', (e) => problems.push(`5.13 page error: ${e.message}`));
  ppage.on('console', (m) => { if (m.type() === 'error') problems.push(`5.13 console: ${m.text()}`); });
  await ppage.addInitScript(() => {
    window.__flown = []; window.__stopped = 0; window.__told = [];
    window.__khalfounPilot = {
      step: (s) => { if (s.op === 'land') return Promise.resolve({ ok: true }); window.__flown.push(s.op); return new Promise((r) => { setTimeout(() => r({ ok: true, ms: 400 }), 400); }); },
      begin() {}, stop() { window.__stopped += 1; }, done(l) { window.__told.push(...l); },
    };
  });
  await ppage.goto(`${base}?fakevoice=1`);
  await ppage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'شاهر' }));
  });
  await ppage.reload();
  await ppage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  const P = (fn, a) => ppage.evaluate(fn, a);
  const order = (t) => P((x) => window.__khalfoun.hear(x, { typed: true }), t);
  await check('5.13: an order of three parts is done here, shown as a list, one after the other', async () => {
    await order('افتح المفكرة واكتب صباح الخير يا طلاب وبعدين احفظ');
    await ppage.waitForTimeout(550);
    const li = await ppage.locator('.hands-steps li').allTextContents();
    assert(li.length === 3 && /^✓/.test(li[0]) && /^●/.test(li[1]) && /صباح الخير/.test(li[1]) && /^○/.test(li[2]), JSON.stringify(li));
    await ppage.screenshot({ path: `${outDir}/pilot-steps.png` });
    await ppage.waitForTimeout(1200);
    assert(JSON.stringify(await P(() => window.__flown)) === JSON.stringify(['open', 'type', 'key']), JSON.stringify(await P(() => window.__flown)));
    assert(/تم/.test(await ppage.locator('#bubble-text').textContent()), 'no «تم»');
  });
  await check('5.13: «وقف» in the middle: the list goes and the next step never starts', async () => {
    await P(() => { window.__flown = []; window.__stopped = 0; });
    await order('افتح الرسام وبعدين افتح الحاسبة وبعدين افتح المفكرة');
    await ppage.waitForTimeout(150);
    await order('وقف');
    await ppage.waitForTimeout(900);
    const st = await P(() => ({ f: window.__flown.length, s: window.__stopped, box: document.querySelectorAll('.hands-steps').length }));
    assert(st.f === 1 && st.s >= 1 && st.box === 0, JSON.stringify(st));
  });
  await check('5.13: what belongs to the class stays with it: timer, a student, the lessons, dictation', async () => {
    await P(() => { window.__flown = []; });
    for (const t of ['شغل مؤقت دقيقة', 'كم الساعة', 'وريني دروس الصف السابع', 'اشرح الكسور بالخبز']) { await order(t); await ppage.waitForTimeout(500); }
    await order('ابدأ الإملاء'); await ppage.waitForTimeout(300);
    await order('افتح المفكرة واكتب مرحبا'); await ppage.waitForTimeout(600);
    await order('خلاص');
    assert((await P(() => window.__flown)).length === 0, `the pilot took: ${JSON.stringify(await P(() => window.__flown))}`);
  });
  await ppage.close();
}

// ------------------------------------------------------------------ 5.14 «خلفون حي»: his living body explains inside the card
// (software drawing is allowed here with ?softgl=1; without it these pages check the card a PC with no graphics chip gets)
{
  const apage = await browser.newPage({ viewport: { width: 1000, height: 620 }, deviceScaleFactor: 1 });
  apage.on('pageerror', (e) => problems.push(`living page error: ${e.message}`));
  apage.on('console', (m) => { if (m.type() === 'error') problems.push(`living console: ${m.text()}`); });
  await apage.goto(`${base}?fakevoice=1&avatar=2d&softgl=1`);
  await apage.evaluate(() => { localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false })); localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'عبدالرحيم', humor: 1 })); });
  await apage.reload();
  const A = (fn, arg) => apage.evaluate(fn, arg);
  const aUntil = async (fn, ms = 15000, arg) => { const end = Date.now() + ms; for (;;) { const v = await A(fn, arg); if (v || Date.now() > end) return v; await apage.waitForTimeout(100); } };
  assert(await aUntil(() => document.documentElement.dataset.ready === '1'), 'living page never ready');
  const ahear = async (t, ms = 200) => { await A((s) => window.__khalfoun.hear(s), t); await apage.waitForTimeout(ms); };
  const alive = () => A(() => { const le = window.__khalfoun.liveExplain; const T = le.teacher; return { kind: le.scene?.kind, beat: le.i, body: Boolean(document.querySelector('.live-card.living canvas.live-teacher')), away: document.body.classList.contains('living-card'), did: T?.plan?.did || [], failed: T?.failed || 0, settled: T?.settled, board: T?.onBoard, paused: le.paused }; });

  await check('5.14: «اشرح دورة الماء» — his living body is in the card, the desktop body steps aside, every step is acted with no failure', async () => {
    await ahear('اشرح دورة الماء');
    assert(await aUntil(() => window.__khalfoun.liveExplain.state()?.kind === 'stage'), 'no stage');
    const a = await alive(); assert(a.body && a.away, JSON.stringify(a));
    const n = await A(() => window.__khalfoun.liveExplain.scene.beats.length);
    for (let i = 0; i < n; i += 1) {
      await A((i) => window.__khalfoun.liveExplain.go(i, { ask: false }), i); const s = await alive(); assert(s.beat === i && s.did.length && !s.failed, `step ${i}: ${JSON.stringify(s)}`);
      // «كمل» finishes his acting at once: everything of the step has arrived
      await A(() => window.__khalfoun.liveExplain.next()); const f = await alive(); assert(f.beat === i && f.settled, `step ${i} not finished: ${JSON.stringify(f)}`);
      const missing = await A(() => { const le = window.__khalfoun.liveExplain; return le.beat.added.filter((id) => (le.teacher.appear(id) ?? 1) < 0.98); }); assert(!missing.length, `step ${i}: did not arrive: ${missing}`);
    }
    await apage.waitForTimeout(600); await apage.screenshot({ path: `${outDir}/living-water.png` });
  });

  await check('5.14: while the card only waits he is drawn gently, and «سكر الشرح» brings the desktop body back', async () => {
    await A(() => { const le = window.__khalfoun.liveExplain; le.paused = false; le.toggle(); }); assert((await alive()).paused, 'not paused');
    await apage.waitForTimeout(1500);
    const frames = await A(async () => { const le = window.__khalfoun.liveExplain; let k = 0; const f = le.draw.bind(le); le.draw = (u) => { k += 1; f(u); }; await new Promise((r) => { setTimeout(r, 2000); }); delete le.draw; return k; });
    assert(frames >= 2 && frames <= 28, `${frames} drawings in two seconds of waiting`);
    await ahear('سكر الشرح', 300); const z = await alive(); assert(!z.kind && !z.body && !z.away, JSON.stringify(z));
  });

  await check('5.14: «اشرح لي حل ٢س + ٣ = ١١» — his hands solve it on the big board; «وريني حركات خلفون» and «سكر الحركات» use the same body', async () => {
    await ahear('اشرح لي حل ٢س + ٣ = ١١');
    assert(await aUntil(() => window.__khalfoun.liveExplain.scene?.kind === 'living'), 'not solved by his hands'); assert(!(await A(() => window.__khalfoun.liveExplain.solves('3(x+1)=3x-5'))), 'he took an equation with no answer');
    const say = await A(() => window.__khalfoun.liveExplain.scene.beats.map((b) => b.say).join(' ')); assert(/[٤4]/.test(say), `no answer: ${say}`);
    await A(() => window.__khalfoun.liveExplain.go(1, { ask: false })); const a = await alive(); assert(a.board && !a.failed, JSON.stringify(a));
    await apage.waitForTimeout(1500); await apage.screenshot({ path: `${outDir}/living-equation.png` });
    await ahear('وريني حركات خلفون', 400); assert((await alive()).kind === 'living' && await apage.locator('.bm-card').count() === 0, 'two bodies, or none');
    await ahear('سكر الحركات', 400); assert(!(await alive()).kind, '«سكر الحركات» left the card');
  });
  await apage.close();
}

// ------------------------------------------------------------------ 5.14 both together: he explains, and works the computer
{
  const tpage = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  tpage.on('pageerror', (e) => problems.push(`together page error: ${e.message}`));
  tpage.on('console', (m) => { if (m.type() === 'error') problems.push(`together console: ${m.text()}`); });
  await tpage.addInitScript(() => {
    window.__flown = []; window.__stopped = 0;
    window.__khalfounPilot = {
      step: (s) => { if (s.op === 'land') return Promise.resolve({ ok: true }); window.__flown.push(s.op + (s.do ? `:${s.do}` : s.key ? `:${s.key}` : s.text ? `:${s.text}` : '')); return new Promise((r) => { setTimeout(() => r({ ok: true, ms: 250 }), 250); }); },
      begin() {}, stop() { window.__stopped += 1; }, done() {},
    };
  });
  await tpage.goto(`${base}?fakevoice=1&avatar=2d&softgl=1`);
  await tpage.evaluate(() => {
    localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false }));
    localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'شاهر', humor: 1 }));
  });
  await tpage.reload();
  const T = (fn, a) => tpage.evaluate(fn, a);
  const tUntil = async (fn, ms = 15000, a) => { const end = Date.now() + ms; for (;;) { const v = await T(fn, a); if (v || Date.now() > end) return v; await tpage.waitForTimeout(60); } };
  assert(await tUntil(() => document.documentElement.dataset.ready === '1'), 'together page never ready');
  const told = async (t, ms = 700) => { await T((x) => window.__khalfoun.hear(x, { typed: true }), t); await tpage.waitForTimeout(ms); };
  const now = () => T(() => { const le = window.__khalfoun.liveExplain; return { open: le.open, paused: le.paused, beat: le.i, body: Boolean(document.querySelector('.live-card.living canvas.live-teacher')), failed: le.teacher?.failed || 0, flown: window.__flown.splice(0), bubble: document.querySelector('#bubble-text')?.textContent || '' }; });
  const explain = async () => { await told('اشرح دورة الماء', 300); assert(await tUntil(() => window.__khalfoun.liveExplain.state()?.kind === 'stage'), 'no stage'); await T(() => window.__khalfoun.liveExplain.go(2, { ask: false })); await tpage.waitForTimeout(300); await now(); };

  await check('5.14: «افتح الوورد» while he explains — Word is opened, the explanation waits with him in it, «كمل» takes the step up again', async () => {
    await explain();
    await told('افتح الوورد', 900);
    const a = await now(); assert(a.flown.join() === 'open' && a.open && a.body && a.paused && a.beat === 2 && /كمل/.test(a.bubble), JSON.stringify(a));
    await tpage.screenshot({ path: `${outDir}/together-word.png` });
    await told('وقف', 300); assert((await now()).paused, '«وقف» started it again');
    await told('كمل', 300); const b = await now(); assert(!b.paused && b.beat === 2 && !b.failed && !b.flown.length, JSON.stringify(b));
  });
  await check('5.14: «سكرها» is about what came up last: the program first, then his card, never the teacher\'s window for the card', async () => {
    await told('افتح المفكرة', 900); await now();
    await told('سكرها'); const a = await now(); assert(a.flown.join() === 'window:close' && a.open, JSON.stringify(a));
    await tpage.waitForTimeout(300);
    await told('سكرها'); const b = await now(); assert(!b.flown.length && !b.open, JSON.stringify(b));
    await explain(); await told('سكرها'); const c = await now(); assert(!c.flown.length && !c.open, JSON.stringify(c));
    await told('ارسم مكعب طوله ٤', 500); assert(await T(() => Boolean(document.querySelector('.solid-card'))), 'no cube');
    await told('سكره'); const d = await now(); assert(!d.flown.length && !(await T(() => Boolean(document.querySelector('.solid-card')))), JSON.stringify(d));
  });
  await check('5.14: words for the card never reach the program behind it: «رجع خطوة وعيدها»; «سكر الشرح وافتح المفكرة» does both', async () => {
    await explain();
    await told('رجع خطوة وعيدها', 400); const a = await now(); assert(!a.flown.length && a.open && a.beat < 2, JSON.stringify(a));
    await told('سكر الشرح وافتح المفكرة'); const b = await now(); assert(b.flown.join() === 'open' && !b.open, JSON.stringify(b));
    await told('افتح المفكرة واكتب ٢س + ٣ = ١١', 1100); const c = await now(); assert(c.flown.join('|') === 'open|type:٢س + ٣ = ١١', JSON.stringify(c));
  });
  await check('5.14: «اشرح…» typed in his box: the box goes and the keyboard is the teacher\'s again; a sentence he is writing meanwhile stays', async () => {
    const box = () => T(() => { const c = document.querySelector('#command'); const i = c.querySelector('input'); return { hidden: c.hidden, on: document.activeElement === i, back: window.__back || 0 }; });
    await T(() => { const b = window.__khalfoun.bridge; b.giveBack = () => { window.__back = (window.__back || 0) + 1; }; window.__khalfoun.openCommand(); });
    assert(!(await box()).hidden, 'no box');
    await T(() => { const f = document.querySelector('#command'); f.querySelector('input').value = 'اشرح دورة الماء'; f.requestSubmit(); }); await tpage.waitForTimeout(400);
    const a = await box(); assert(a.hidden && !a.on && a.back === 1 && (await now()).open, JSON.stringify(a));
    await T(() => { window.__khalfoun.openCommand(); document.querySelector('#command input').value = 'كم'; window.__khalfoun.hear('اشرح الكسور بالخبز', { typed: true }); }); await tpage.waitForTimeout(300);
    const b = await box(); assert(!b.hidden && b.back === 1, JSON.stringify(b));
    await T(() => { document.querySelector('#command input').value = ''; }); await told('سكر الشرح', 200);
  });
  await check('5.14: an explanation asked for right after an order: the order is finished, and he explains', async () => {
    await told('افتح المفكرة واكتب مرحبا', 60);
    await told('اشرح دورة الماء', 1500);
    assert(await tUntil(() => window.__khalfoun.liveExplain.state()?.kind === 'stage'), 'no stage');
    const a = await now(); assert(a.flown.join('|') === 'open|type:مرحبا' && a.open && a.body && !a.paused && !a.failed, JSON.stringify(a));
    await told('سكر الشرح', 200); assert(!(await now()).open, 'still open');
  });
  await tpage.close();
}

// ------------------------------------------------------------------ 5.18: the pen on the screen, in any colour; no arrow before a press
{
  const kpage = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  kpage.on('pageerror', (e) => problems.push(`5.18 page error: ${e.message}`));
  kpage.on('console', (m) => { if (m.type() === 'error') problems.push(`5.18 console: ${m.text()}`); });
  await kpage.addInitScript(() => {
    window.__flown = [];
    window.__khalfounPilot = { step: (s) => { if (s.op !== 'land') window.__flown.push(s.op); return Promise.resolve(s.op === 'type' && s.color ? { ok: true, ink: { op: 'ink', do: 'write', text: s.text, color: s.color } } : { ok: true, ms: 1 }); }, begin() {}, stop() {}, done() {} };
  });
  await kpage.goto(`${base}?fakevoice=1`);
  await kpage.evaluate(() => { localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false })); localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'شاهر' })); });
  await kpage.reload();
  await kpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  const K = (fn, a) => kpage.evaluate(fn, a);
  const say = async (t, ms = 700) => { await K((x) => window.__khalfoun.hear(x, { typed: true }), t); await kpage.waitForTimeout(ms); };
  const items = () => K(() => { const ink = window.__khalfoun.ink; return ink.items.map((i) => ({ k: i.kind, t: i.text || i.src || '', c: i.color, x: Math.round(i.x), y: Math.round(i.y), s: Math.round(i.size || 0), many: Boolean(i.many) })); });
  /** The colours really on the canvas in a box (how many points are near a colour). */
  const painted = (hex) => K((h) => { const c = window.__khalfoun.ink.canvas; const g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const [r, gg, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); let n = 0; for (let i = 0; i < g.length; i += 4) if (g[i + 3] > 200 && Math.abs(g[i] - r) < 12 && Math.abs(g[i + 1] - gg) < 12 && Math.abs(g[i + 2] - b) < 12) n += 1; return n; }, hex);

  await check('5.18: «اكتب على الشاشة … بلون فستقي» is written here at once, in that very colour, and the next line goes under it', async () => {
    const t0 = Date.now(); await K((x) => window.__khalfoun.hear(x, { typed: true }), 'اكتب على الشاشة السلام عليكم بلون فستقي');
    // (the page's CSP refuses waitForFunction's string eval on CI's Playwright, so poll with evaluate)
    while (Date.now() - t0 < 2000 && !(await K(() => window.__khalfoun.ink.items.length))) await kpage.waitForTimeout(20);
    const ms = Date.now() - t0;
    await kpage.waitForTimeout(1500);
    let l = await items(); assert(l[0].t === 'السلام عليكم' && l[0].c === '#93C572', JSON.stringify(l)); assert(ms < 1200, `${ms} ms`);
    assert(await painted('#93C572') > 400, `the colour is not on the screen: ${await painted('#93C572')}`);
    await say('اكتب على الشاشة أهلا وسهلا باللون العنابي', 1500); l = await items();
    assert(l.length === 2 && l[1].c === '#7B1E3A' && l[1].y > l[0].y + 20, JSON.stringify(l));
    await kpage.screenshot({ path: `${outDir}/ink-any-colour.png` });
  });
  await check('5.18: «خلها حمرا»، «أغمق»، «كبرها»، «حطها فوق يمين»، «امسحها» change what was written last, and only that', async () => {
    await say('خلها حمرا'); let l = await items(); assert(l[1].c === '#E63946' && l[0].c === '#93C572', JSON.stringify(l));
    await say('خلها أغمق'); const d = (await items())[1].c; assert(d !== '#E63946' && parseInt(d.slice(1, 3), 16) < 0xe6, d);
    await say('كبرها'); assert((await items())[1].s > l[1].s, JSON.stringify(await items()));
    await say('حطها فوق يمين'); const m = (await items())[1]; assert(m.x > 900 && m.y < 200, JSON.stringify(m));
    await kpage.screenshot({ path: `${outDir}/ink-moved.png` });
    await say('امسحها'); l = await items(); assert(l.length === 1 && l[0].t === 'السلام عليكم', JSON.stringify(l));
    await say('غير الأخضر لبنفسجي فاتح'); l = await items(); assert(l[0].c !== '#93C572', JSON.stringify(l));
  });
  await check('5.18: a word for each colour, shapes in any colour, a word marked where it is, and maths', async () => {
    await say('امسح كل شي على الشاشة'); assert(!(await items()).length, JSON.stringify(await items()));
    await say('اكتب على الشاشة ممنوع الكلام أثناء الشرح كل كلمة بلون', 1800); let l = await items(); assert(l[0].many && l[0].t === 'ممنوع الكلام أثناء الشرح', JSON.stringify(l));
    assert(await painted('#E63946') > 100 && await painted('#2A9D5C') > 100, 'the words are not in different colours');
    await say('ارسم ٣ نجوم بلون ذهبي تحت يسار الشاشة', 1200); l = await items(); assert(l.filter((i) => i.k === 'shape').length === 3 && l[1].c === '#C9962C' && l[1].y > 450, JSON.stringify(l));
    await K(() => { window.__fakeWords = [{ x: 500, y: 330, w: 130, h: 44, text: 'الكسور' }]; });
    await say('حوط كلمة الكسور بالتركواز', 1000); l = await items(); const mk = l.at(-1); assert(mk.k === 'mark' && mk.c === '#17A2B0' && mk.x === 500, JSON.stringify(mk));
    await say('اكتب على الشاشة ٢س + ٣ = ١١ بالأصفر', 1500); l = await items(); assert(l.at(-1).k === 'math' && l.at(-1).c === '#F4C430', JSON.stringify(l.at(-1)));
    await kpage.screenshot({ path: `${outDir}/ink-all.png` });
  });
  await check('5.18: the plan\'s own pen steps: a box, a strike, a tick and a cross on words, «beside», the first line, and what was erased comes back', async () => {
    await say('امسح كل شي على الشاشة');
    await K(async () => { const { createInkOrders } = await import('/src/renderer/ink-orders.js'); const ink = window.__khalfoun.ink; const at = { المقام: 200, البسط: 300, الأول: 400, الثاني: 500 }; const o = createInkOrders({ ink, digits: () => 'arabic', find: async (t) => [{ x: 900, y: at[t], w: 150, h: 40 }] });
      for (const [text, mark, color] of [['المقام', 'box', '#C2185B'], ['البسط', 'strike', '#E63946'], ['الأول', 'tick', '#2E9E4F'], ['الثاني', 'cross', '#E63946']]) await o.do({ op: 'ink', do: 'mark', text, mark, color });
      await o.do({ op: 'ink', do: 'write', text: '٦ × ٧', color: '#1D70B8', at: 'center' }); await o.do({ op: 'ink', do: 'write', text: '= ٤٢', at: 'beside' }); window.__o = o; });
    await kpage.waitForTimeout(1500); let l = await items(); const [a, b] = l.slice(-2);
    assert(l.length === 6 && b.x < a.x - 40 && Math.abs(b.y - a.y) < 20 && b.c === a.c, JSON.stringify(l));
    assert(await painted('#C2185B') > 300 && await painted('#2E9E4F') > 100, 'the marks are not on the screen');
    await kpage.screenshot({ path: `${outDir}/ink-marks.png` });
    await K(async () => { await window.__o.do({ op: 'ink', do: 'erase', which: 'all' }); }); assert(!(await items()).length, 'not erased');
    await K(async () => { await window.__o.do({ op: 'ink', do: 'back' }); }); assert((await items()).length === 6, JSON.stringify(await items()));
    await K(async () => { await window.__o.do({ op: 'ink', do: 'shape', shape: 'circle', color: '#1D70B8' }); await window.__o.do({ op: 'ink', do: 'write', text: 'بعدها' }); await window.__o.do({ op: 'ink', do: 'colour', which: 'circle', color: '#D4A017' }); });
    l = await items(); assert(l.find((i) => i.k === 'shape').c === '#D4A017' && l.at(-1).c !== '#D4A017', JSON.stringify(l));
  });
  await check('5.18: «اكتب مرحبا بالأحمر» with no Office in front goes on the screen; no arrow and no ring before a press', async () => {
    await say('امسح كل شي على الشاشة'); await K(() => { window.__flown = []; });
    await say('اكتب مرحبا بالأحمر', 900); const l = await items(); assert(l.length === 1 && l[0].t === 'مرحبا' && l[0].c === '#E63946', JSON.stringify(l));
    await say('اضغط على إدراج', 300); assert((await K(() => window.__flown)).includes('press'), 'not pressed');
    assert(await kpage.locator('.ai-cursor, .click-marker').count() === 0, 'something pointed at the place');
  });
  await kpage.close();
}

// ------------------------------------------------------------------ 5.18: the quick plan and the orders learned from it
{
  const qpage = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  qpage.on('pageerror', (e) => problems.push(`5.18 plan page error: ${e.message}`));
  qpage.on('console', (m) => { if (m.type() === 'error') problems.push(`5.18 plan console: ${m.text()}`); });
  await qpage.addInitScript(() => {
    window.__flown = []; window.__planned = []; window.__mindLoggedIn = true;
    window.__khalfounPilot = {
      step: (s) => { if (s.op !== 'land') window.__flown.push({ at: Date.now(), ...s }); return Promise.resolve({ ok: true, ms: 1 }); }, begin() {}, stop() {}, done() {},
      // a Claude that writes one step every 300 ms
      plan: async (o) => { window.__planned.push(o); const p = window.__plan(o.text); let n = 0; for (const step of p.steps) { await new Promise((r) => { setTimeout(r, 300); }); window.__khalfoun.bridge._emit({ type: 'plan-step', id: o.id, step }); n += 1; } await new Promise((r) => { setTimeout(r, 300); }); return { ok: p.end === 'done', end: p.end, steps: n, ...(p.ask ? { ask: p.ask } : {}) }; },
    };
    window.__plan = (t) => (/العنابي|لون/.test(t) ? { end: 'done', steps: [{ op: 'focus', app: 'word' }, { op: 'format', fmt: 'color', value: '#7B1E3A' }] } : { end: 'mind', steps: [] });
  });
  await qpage.goto(`${base}?fakevoice=1`);
  await qpage.evaluate(() => { localStorage.setItem('khalfoun.settings', JSON.stringify({ onboarded: true, level: 3, kidsMode: false, mind: 'claude' })); localStorage.setItem('khalfoun.memory', JSON.stringify({ name: 'شاهر' })); });
  await qpage.reload();
  await qpage.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 15000 });
  const Q = (fn, a) => qpage.evaluate(fn, a);
  const tell = (t) => Q((x) => window.__khalfoun.hear(x, { typed: true }), t);
  await check('5.18: an order in words it does not know: each step is done as it is written, and the full mind is not asked', async () => {
    await tell('لو العناوين في الوورد تصير بالعنابي يكون أحسن');
    for (let i = 0; i < 150 && (await Q(() => window.__flown.length)) < 2; i += 1) await qpage.waitForTimeout(20);
    await qpage.waitForTimeout(500);
    const st = await Q(() => ({ f: window.__flown, p: window.__planned.length, m: window.__khalfoun.bridge._mindAsks?.length ?? 0, said: document.querySelector('#bubble-text')?.textContent }));
    assert(st.f[0].op === 'focus' && st.f[1].op === 'format' && st.f[1].at - st.f[0].at > 200 && st.p === 1 && /تم/.test(st.said), JSON.stringify(st));
  });
  await check('5.18: said again with another colour and another program: done at once here, nothing is asked', async () => {
    await Q(() => { window.__flown = []; });
    await tell('لو العناوين في الإكسل تصير بالفستقي يكون أحسن'); await qpage.waitForTimeout(400);
    const st = await Q(() => ({ f: window.__flown, p: window.__planned.length }));
    assert(st.p === 1 && st.f.length === 2 && st.f[0].app === 'excel' && st.f[1].value === '#93C572', JSON.stringify(st));
    await tell('لا مو كذا'); await qpage.waitForTimeout(300);
    assert(!(await Q(() => JSON.parse(localStorage.getItem('khalfoun.memory')).orders || [])).length, 'not forgotten');
  });
  await check('5.18: one thing is missing: a short question, and his two words finish the order', async () => {
    await Q(() => { window.__flown = []; window.__planned = []; const was = window.__plan; window.__plan = (t) => (/أمس/.test(t) && window.__planned.length < 2 ? { end: 'ask', ask: 'الدرجات ولا الخطة؟', steps: [] } : /أمس/.test(t) ? { end: 'done', steps: [{ op: 'file', query: 'الخطة' }] } : was(t)); });
    await tell('طلع لي الملف اللي سويته أمس');
    let q = ''; for (let i = 0; i < 40 && !/الدرجات ولا الخطة/.test(q); i += 1) { await qpage.waitForTimeout(150); q = await Q(() => document.querySelector('#bubble-text')?.textContent || ''); }
    assert(/الدرجات ولا الخطة/.test(q), q);
    await tell('الخطة'); for (let i = 0; i < 40 && !(await Q(() => window.__flown.length)); i += 1) await qpage.waitForTimeout(150);
    const st = await Q(() => ({ f: window.__flown, n: window.__planned.map((x) => x.note), m: window.__khalfoun.bridge._mindAsks?.length ?? 0 }));
    assert(st.f.length === 1 && st.f[0].op === 'file' && /He answers: «الخطة»/.test(st.n[1]), JSON.stringify(st));
  });
  await check('5.18 «اختبر سرعتك»: timed on the three roads, shown in one bubble', async () => {
    await Q(() => { window.__flown = []; window.__planned = []; });
    await tell('اختبر سرعتك');
    for (let i = 0; i < 100 && !(await Q(() => /أول حركة/.test(document.querySelector('#bubble-text')?.textContent || ''))); i += 1) { if (i === 25) await Q(() => window.__khalfoun.bridge._emit({ type: 'mind-acts', ms: 4200 })); await qpage.waitForTimeout(200); }
    const st = await Q(() => ({ said: document.querySelector('#bubble-text')?.textContent, f: window.__flown.map((s) => s.op), p: window.__planned.length }));
    assert(/أوامر أعرفها/.test(st.said) && /أمر جديد علي/.test(st.said) && /٤٫٢/.test(st.said) && st.p === 3 && st.f[0] === 'open', JSON.stringify(st));
    await qpage.screenshot({ path: `${outDir}/518-speed.png` });
  });
  await check('5.18: a question or a lesson never goes to the quick plan', async () => {
    await Q(() => { window.__planned = []; });
    for (const t of ['ليش الناتج سالب', 'اشرح لنا الكسور', 'كم ناتج ٧ في ٨']) { await tell(t); await qpage.waitForTimeout(350); }
    assert((await Q(() => window.__planned)).length === 0, JSON.stringify(await Q(() => window.__planned)));
  });
  await qpage.close();
}

await browser.close();
server.close();
if (problems.length) {
  console.log(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`\nكل الفحوصات نجحت (${step}). الصور في ${outDir}/`);
