// 5.13: class orders in looser words end at the ones he already does at once, through the page's own road.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classSaid } from '../src/core/class-said.js';
import { road, NAMED, SESSION } from './orders-road.mjs';

const SAME = [
  ['خلفون عطهم دقيقتين', 'شغل مؤقت 2 دقايق'], ['دقيقه وحده بس خلفون', 'شغل مؤقت 1 دقايق'], ['مؤقت ثمن دقايق خلفون', 'شغل مؤقت 8 دقايق'], ['خلفون معاكم خمس دقايق', 'شغل مؤقت 5 دقايق'], ['خلفون حط لهم 10 دقايق', 'شغل مؤقت 10 دقايق'],
  ['وقف الوقت', 'وقف المؤقت'], ['خلاص انتهى الوقت وقف المؤقت', 'وقف المؤقت'], ['خلفون انتهى الوقت وقف المؤقت', 'وقف المؤقت'],
  ['قسمهم ثنائيات خلفون', 'قسم الصف مجموعات من 2'], ['قسمهم ثلاث ثلاث خلفون', 'قسم الصف مجموعات من 3'], ['قسمهم مجموعات كل مجموعه خمسه', 'قسم الصف مجموعات من 5'], ['خلفون كل اربعه مع بعض', 'قسم الصف مجموعات من 4'],
  ['خلفون اختر واحد', 'اختار طالب'], ['اختر واحد من عندك خلفون', 'اختار طالب'], ['خلفون عطني اسم طالب', 'اختار طالب'], ['يلا اختر طالب', 'اختار طالب'],
];
for (const [t, want] of SAME) test(`«${t}» = «${want}»`, () => { assert.equal(classSaid(t), want); });
test('an order with a condition of its own, or his talk, is left as it is', () => {
  for (const t of ['اختر لي واحد من اخر الصف', 'اختار طالب ما طلع امس', 'عطهم دقيقتين زياده', 'زيد المؤقت دقيقه', 'باقي دقيقتين', 'بعد دقيقتين نبدا', 'اختر واحد من الجوابين', 'خلفون الدرس خمس دقايق', 'خلفون ليش دقيقتين']) assert.equal(classSaid(t), null, t);
});
test('through the page: the timer starts, the groups are made, a pupil is picked, nothing goes to a mind', async () => {
  for (const [t, what] of [['خلفون عطهم دقيقتين', 'timer_started'], ['قسمهم ثنائيات خلفون', 'groups_result'], ['خلفون اختر واحد', 'pick_result'], ['خلفون مؤقت ثمن دقايق', 'timer_started']]) {
    const did = (await road().say(t, NAMED)).join(' | '); assert.match(did, new RegExp(what), `${t}: ${did}`); assert.doesNotMatch(did, /CLAUDE|PLAN/);
  }
});
test('in class without his name «عطهم دقيقتين» may be for somebody else', async () => {
  const did = (await road().say('عطهم دقيقتين', SESSION)).join(' | '); assert.doesNotMatch(did, /timer_started/);
});
test('a sum in words and «كم مرة طلع» are not orders for the computer', async () => {
  for (const t of ['خلفون اكتب معادله مستقيم ميله 2 ويمر بالنقطه 1 و 5', 'خلفون احمد كم مره طلع السبوره هالاسبوع', 'خلفون عيد شرح فيثاغورس بالمربعات', 'خلفون وضح التحليل بالمستطيلات والمساحات']) { const did = (await road().say(t, NAMED)).join(' | '); assert.doesNotMatch(did, /PC |KEY/, `${t}: ${did}`); assert.match(did, /CLAUDE/); }
});
test('an equation alone, said in class without his name, is not solved', async () => {
  assert.doesNotMatch((await road().say('س زائد 2 يساوي 5', SESSION)).join(' | '), /MATH/); assert.match((await road().say('خلفون س زائد 2 يساوي 5', SESSION)).join(' | '), /MATH/);
});
