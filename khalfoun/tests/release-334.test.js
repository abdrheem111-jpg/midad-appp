import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { riskOf, riskQuestion } from '../src/core/risky-action.js';
import { ActionLog } from '../src/core/action-log.js';
import { runSteps } from '../src/core/do-steps.js';
import { khalfounTools } from '../src/main/brain/tools.js';

const LIST = ['0\tButton\tإرسال\t10,10,60,24\t', '1\tButton\tحفظ\t80,10,60,24\t', '2\tButton\tحذف الرسالة\t150,10,60,24\t', '3\tEdit\tالموضوع\t10,50,300,24\tv', '4\tButton\tحفظ الدرجات\t10,90,90,24\t'].join('\n');

function tools({ answer = 'no', safe } = {}) {
  const ran = []; const asked = [];
  const ctx = {
    run: async (a) => { ran.push(a); return a.type === 'ui_list' ? { ok: true, data: LIST } : { ok: true }; },
    look: async () => ({}), find: async () => ({}), sleep: async () => {},
    screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) },
    ui: async (k, p) => { if (k === 'ask') { asked.push(p.question); return { answer }; } return {}; },
    ...(safe === undefined ? {} : { safeClass: () => safe }),
  };
  return { t: Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x])), ran, asked };
}

test('3.34: buttons that send, delete, post grades or submit are told apart from ordinary ones', () => {
  assert.equal(riskOf('إرسال').kind, 'send');
  assert.equal(riskOf('Send').kind, 'send');
  assert.equal(riskOf('Reply all').kind, 'send');
  assert.equal(riskOf('حذف الرسالة').kind, 'delete');
  assert.equal(riskOf('Delete').kind, 'delete');
  assert.equal(riskOf('حفظ الدرجات').kind, 'grades');
  assert.equal(riskOf('Post grades').kind, 'grades');
  assert.equal(riskOf('رصد العلامات').kind, 'grades');
  assert.equal(riskOf('تسليم').kind, 'submit');
  assert.equal(riskOf('Submit').kind, 'submit');
  for (const ok of ['حفظ', 'Save', 'فتح', 'نسخ', 'Bold', 'الشريحة التالية', 'Sender name', 'المرسل', '']) assert.equal(riskOf(ok), null, ok);
  assert.match(riskQuestion('إرسال', riskOf('إرسال')), /أضغط «إرسال»؟ .*يرسل.*وما ينرد/);
});

test('3.34: safe class mode asks before «إرسال» and stops on a no; «حفظ» goes at once; the teacher can turn it off', async () => {
  const a = tools({ answer: 'no' });
  await a.t.ui_elements.handler({});
  assert.equal((await a.t.ui_press.handler({ id: 0 })).content[0].text, 'المعلم ما وافق، ما ضغطت.');
  assert.equal(a.asked.length, 1);
  assert.equal(a.ran.filter((x) => x.type === 'ui_do').length, 0);
  assert.equal((await a.t.ui_press.handler({ id: 1 })).content[0].text, 'ضغطته.');
  assert.equal(a.asked.length, 1);
  const yes = tools({ answer: 'yes' });
  await yes.t.ui_elements.handler({});
  assert.equal((await yes.t.ui_press.handler({ id: 4 })).content[0].text, 'ضغطته.');
  assert.match(yes.asked[0], /الدرجات/);
  const off = tools({ safe: false });
  await off.t.ui_elements.handler({});
  assert.equal((await off.t.ui_press.handler({ id: 2 })).content[0].text, 'ضغطته.');
  assert.equal(off.asked.length, 0);
});

test('3.34: a button can be pressed by its name, read fresh from the window', async () => {
  const a = tools({ answer: 'yes' });
  assert.equal((await a.t.ui_press.handler({ name: 'الموضوع' })).content[0].text, 'ضغطته.');
  assert.deepEqual(a.ran.map((x) => x.type), ['ui_list', 'ui_do']);
  assert.deepEqual(a.ran[1].params, { index: 3, op: 'invoke' });
  const none = await a.t.ui_press.handler({ name: 'غير موجود' });
  assert.ok(none.isError);
  assert.ok((await a.t.ui_press.handler({})).isError);
});

test('3.34: the hands log keeps the last steps, says which ones ctrl+z takes back, and forgets after half an hour', () => {
  let now = 1_000_000;
  const log = new ActionLog({ now: () => now, max: 3 });
  assert.match(log.text(), /ما سويت شي/);
  log.add('type_text', 'كتبت العنوان', { undo: 'ctrl+z' });
  now += 5000; log.add('ui_press', 'ضغطت «حفظ»');
  now += 5000; log.add('ui_press', 'ضغطت «إرسال»', { ok: false });
  now += 5000; log.add('click', 'نقرت');
  assert.equal(log.items.length, 3);
  assert.equal(log.lastUndoable(), null);
  log.add('ui_fill', 'كتبت في «الموضوع»', { undo: 'ctrl+z' });
  assert.equal(log.lastUndoable().what, 'كتبت في «الموضوع»');
  assert.match(log.text(), /\(ما زبط\)/);
  assert.match(log.text(), /يتراجع بـ ctrl\+z/);
  now += 31 * 60 * 1000;
  assert.equal(log.recent().length, 0);
});

test('3.34: do_steps runs steps in order and stops at the first one that fails, saying where', async () => {
  const calls = [];
  const call = async (tool, args) => { calls.push(tool); return tool === 'bad' ? { content: [{ text: 'ما زبط: النافذة ما عادت موجودة.' }], isError: true } : { content: [{ text: `تم ${args.n || ''}`.trim() }] }; };
  const ok = await runSteps([{ tool: 'a', args: { n: 1 } }, { tool: 'b' }], call);
  assert.equal(ok.done, 2); assert.equal(ok.stoppedAt, null);
  const stop = await runSteps([{ tool: 'a' }, { tool: 'bad' }, { tool: 'c' }], call);
  assert.equal(stop.stoppedAt, 1); assert.ok(stop.isError);
  assert.ok(!calls.includes('c'));
  assert.match(stop.lines[1], /^2\. bad: ما زبط/);
  const banned = await runSteps([{ tool: 'do_steps' }], call, { allowed: (n) => n !== 'do_steps' });
  assert.equal(banned.stoppedAt, 0);
  const many = await runSteps(Array.from({ length: 15 }, () => ({ tool: 'a' })), call, { max: 12 });
  assert.equal(many.done, 12);
  assert.match(many.lines.at(-1), /12 خطوات/);
});

test('3.34: the do_steps and what_i_did tools work together through the real tools', async () => {
  const a = tools({ answer: 'no' });
  const r = await a.t.do_steps.handler({ steps: [{ tool: 'type_text', args: { text: 'العنوان' } }, { tool: 'ui_elements', args: {} }, { tool: 'ui_press', args: { id: 0 } }, { tool: 'press_keys', args: { keys: 'ctrl+s' } }] });
  assert.match(r.content[0].text, /وقفت عند الخطوة 3 من 4/);
  assert.ok(!a.ran.some((x) => x.type === 'key_combo'));
  const did = (await a.t.what_i_did.handler({})).content[0].text;
  assert.match(did, /كتبت/);
  assert.match(did, /ما ضغطت «إرسال»/);
  const nested = await a.t.do_steps.handler({ steps: [{ tool: 'do_steps', args: {} }] });
  assert.ok(nested.isError);
});

test('3.34: the phone shows what the hands did, and the setting is saved', async () => {
  const phone = await readFile(new URL('../src/main/phone-mic.js', import.meta.url), 'utf8');
  assert.match(phone, /url\.pathname === '\/did'/);
  const page = await readFile(new URL('../src/phone/index.html', import.meta.url), 'utf8');
  assert.match(page, /id="did"/);
  const main = await readFile(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.match(main, /'askFirst', 'safeClass'\]/);
  assert.match(main, /getDid:/);
  const html = await readFile(new URL('../src/renderer/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="k3-safe" type="checkbox" checked/);
});
