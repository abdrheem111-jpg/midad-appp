// 5.13 «يتعلم من استعمالك»: the same question in other words has one key; another question never has it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { meaningOf, wishOf, isKnowledgeAsk } from '../src/core/question-key.js';

const key = (t) => meaningOf(t)?.key ?? null;

const SAME = [
  ['خلفون ليش نقلب الاشاره اذا قسمنا على سالب', 'واحد من الشباب يسأل ليش الإشارة تنعكس لما نقسم على عدد سالب'],
  ['ليش ما نقسم على صفر', 'يا خلفون الطالب يسأل ليش ما ينفع نقسم على الصفر'],
  ['ايش الفرق بين المعادلة والعبارة الجبرية', 'خلفون وش يفرق المعادلة عن العبارة الجبرية'],
  ['كيف نحسب مساحة الدائرة', 'قول لهم كيف نطلع مساحة الدايره'],
  ['هل ينفع نستخدم فيثاغورس في أي مثلث', 'ينفع فيثاغورس في اي مثلث'],
];
for (const [a, b] of SAME) test(`one question: «${a}» = «${b}»`, () => { assert.ok(key(a)); assert.equal(key(b), key(a)); });

const OTHER = [
  ['ليش نقلب الاشاره اذا قسمنا على سالب', 'متى نقلب الاشاره اذا قسمنا على سالب'],
  ['ليش نقلب الاشاره اذا قسمنا على سالب', 'ليش ما نقلب الاشاره اذا قسمنا على موجب'],
  ['كيف نحسب مساحة الدائرة', 'كيف نحسب محيط الدائرة'],
  ['ايش هو الوسيط', 'ايش هو المنوال'],
  ['كيف نحسب مساحة المثلث', 'كيف نحسب مساحة المثلث اذا ما عندنا الارتفاع'],
  ['ميل الخط الأفقي كم', 'ميل الخط الرأسي كم'],
  ['ليش اي عدد اس صفر يساوي واحد', 'ليش اي عدد اس واحد يساوي نفسه'],
];
for (const [a, b] of OTHER) test(`two questions: «${a}» ≠ «${b}»`, () => { assert.ok(key(a)); assert.notEqual(key(b), key(a)); });

test('«ينفع … في أي مثلث» asks whether, not which', () => {
  assert.equal(meaningOf('ينفع فيثاغورس في اي مثلث').ask, 'whether');
  assert.equal(isKnowledgeAsk('ينفع فيثاغورس في اي مثلث'), true);
});
test('«أي رمز نستخدم …» names its subject, so it is a question of its own', () => {
  assert.equal(isKnowledgeAsk('خلفون اي رمز نستخدم في المتباينه اذا كانت الدائره مفتوحه'), true);
});
test('orders, greetings and the clock are not maths questions of their own', () => {
  for (const t of ['افتح الباوربوينت', 'كم الساعة', 'خلفون كيف حالك', 'اي واحد من الطلاب غايب', 'ارفع الصوت', 'ايش هذا', 'ابحث عن قانون المساحة', 'خلفون افتح درس مساحة الدائرة', 'اكتب قانون المحيط في الشريحة']) assert.equal(isKnowledgeAsk(t), false, t);
});
test('a wish to see it is kept apart from the question in words', () => {
  const w = wishOf('ارسم لهم ميزان ووضح كيف المعادلة تتوازن');
  assert.ok(w); assert.notEqual(w.key, key('كيف المعادلة تتوازن'));
  assert.equal(wishOf('كيف المعادلة تتوازن'), null);
});
