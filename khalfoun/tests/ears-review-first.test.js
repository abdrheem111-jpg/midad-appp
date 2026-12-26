// The review of 5.12: listening for «يا خلفون» is off until he says yes. When a free ear is there he is asked, once,
// and told what leaves the room (CLASS-12); nothing else ever opens the microphone (the wake default, CHECK-EV-3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage, run } from './fixtures/ears-page.mjs';

const p = await openPage({ chrome: false, settle: 100, memory: { alwaysListen: false, listenAutoDone: undefined } });
const { k } = p; const d = () => k.brain.memory.data;
const chrome = (now = 'chrome') => p.b._emit({ type: 'hear', on: true, now, free: now === 'chrome', list: [{ name: 'chrome', usable: now === 'chrome', ready: now === 'chrome' }] });
const buttons = () => (p.$('bubble-choices').hidden ? [] : p.$('bubble-choices').querySelectorAll('button'));
const question = () => p.shown.find((t) => t.includes('يا خلفون') && t.includes('Google') && t.includes('؟'));
const again = async () => { k.brain.memory.set({ alwaysListen: false, listenAutoDone: undefined }); k.updateWake(); buttons().at(0) && p.$('bubble-choices').replaceChildren(); p.$('bubble-choices').hidden = true; p.shown.length = 0; await run(100); };

test('no ear at all after a minute: he says once what he needs to hear', async () => {
  chrome(''); await run(90000);
  assert.equal(p.shown.filter((t) => t.includes('Chrome')).length, 1, p.shown.join(' | '));
  await run(10 * 60000); assert.equal(p.shown.filter((t) => t.includes('Chrome')).length, 1); p.shown.length = 0;
});

test('a free ear is there: he is asked with a yes and a no, and the microphone stays closed until he answers', async () => {
  await again(); chrome(); await run(30000);
  assert.ok(question(), p.shown.join(' | ')); assert.deepEqual(buttons().map((b) => b.textContent), ['نعم', 'لا']); assert.equal(k.wake.active, false);
  buttons()[0].click(); await run(100);
  assert.equal(d().alwaysListen, true); assert.equal(k.wake.active, true); assert.equal(p.$('st-listen').checked, true);
});

test('«لا»: it stays off, and he is not asked again', async () => {
  await again(); await run(30000); assert.ok(question()); buttons()[1].click(); await run(100);
  assert.equal(Boolean(d().alwaysListen), false); assert.equal(k.wake.active, false); p.shown.length = 0;
  chrome(''); chrome(); await run(20 * 60000); assert.equal(question(), undefined);
});

test('no answer: asked once all the same; with his settings open he is not asked yet', async () => {
  await again(); k.hear('افتح اعداداتك', { typed: true }); await run(30000); assert.equal(question(), undefined, 'the settings are open');
  p.$('st-close').click(); await run(30000); assert.ok(question()); p.shown.length = 0; await run(20 * 60000); assert.equal(question(), undefined); assert.equal(k.wake.active, false);
});

test('touching a switch in the cloud box, or saving a key, does not open the microphone by itself', async () => {
  await again(); k.hear('افتح اعداداتك', { typed: true }); await run(300);
  p.$('cl-use-voice').checked = false; p.$('cl-use-voice').dispatchEvent(new p.Ev('change')); await run(500);
  assert.equal(k.wake.active, false); assert.equal(Boolean(d().alwaysListen), false); p.$('st-close').click();
});

test('CHECK-EV-3: a failed install of the PC’s own hearing does not close his ears while Chrome hears', async () => {
  k.brain.memory.set({ alwaysListen: true }); k.updateWake(); await run(10); assert.equal(k.wake.active, true);
  p.b._emit({ type: 'voice-ready', available: false }); await run(10); assert.equal(k.wake.active, true);
  chrome(''); p.b._emit({ type: 'voice-ready', available: false }); await run(10); assert.equal(k.wake.active, false, 'and without any ear it is closed as before');
});
