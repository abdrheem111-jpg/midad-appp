// The review of 5.12, part «shell»: what the main part does around its page: reminders due while he
// was closed, a helper that dies, bringing him back. The app's own main.js on a stand-in for Electron.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mainApp, NO_WINDOWS } from './fixtures/whole-main/index.mjs';

test('SHELL-8: a reminder that came due while the laptop was off is said when his page is up, with its hour', { skip: NO_WINDOWS }, async () => {
  const at = new Date(Date.now() - 20 * 60000);
  const r = await mainApp({
    files: { 'reminders.json': { items: [{ id: 1, at: at.getTime(), minutes: 10, note: 'اجتماع الأولياء', repeat: false }, { id: 2, at: Date.now() + 3600000, minutes: 70, note: 'بعدين', repeat: false }] } },
    run: async (a) => {
      await a.sleep(300);
      const before = a.events('reminder').length;
      await a.invoke('state:load');
      await a.sleep(500);
      const tooEarly = a.events('reminder').length;
      for (let i = 0; i < 60 && !a.events('reminder').length; i += 1) await a.sleep(250);
      return { before, tooEarly, said: a.events('reminder'), toasts: a.world.notes.filter((n) => n[0] === 'toast'), left: JSON.parse(a.read('reminders.json')).items.map((x) => x.id), id: a.world.id };
    },
  });
  assert.deepEqual([r.before, r.tooEarly], [0, 0], 'not while the page is still starting');
  assert.equal(r.said.length, 1);
  assert.match(r.said[0].note, /^اجتماع الأولياء \(كان (?:يوم \S+ )?الساعة [٠-٩]+:[٠-٩]{2} \S+\)$/);
  assert.equal(r.toasts.length, 1);
  assert.deepEqual(r.left, [2]);
  assert.equal(r.id, 'om.khalfoun.desktop3', 'Windows shows a notification only for a program that has said its name');
});
