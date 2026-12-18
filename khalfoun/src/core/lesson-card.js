// Khalfoun 5.4 «يعرف الكتاب»: a lesson's card — what the lesson says in a few lines (summary,
// main ideas, terms, worked examples, exercises). The open model on the teacher's PC (Gemma, see
// main/brain/local-setup.js) writes it once when the book is added, so Claude later reads a short
// card instead of whole pages. Without that model, the card is taken from the lesson's own
// sentences (no AI). Pure: the prompt, the checking of the model's answer, the fallback, the text.

import { sentences } from './book-structure.js';

const MAX = { summary: 400, item: 220, ideas: 6, terms: 8, examples: 4, exercises: 5 };
const str = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const list = (v, n, each = MAX.item) => (Array.isArray(v) ? v.map((x) => str(x, each)).filter(Boolean).slice(0, n) : []);

/** The lesson's words for the model (cut to fit the small model's memory). */
export function lessonText(section, max = 6000) {
  const t = section.paras.map((p) => p.text).join('\n');
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** The request to the open model: answer with JSON only, from the lesson's words only. */
export function cardPrompt(section, { subject = '', grade = '' } = {}) {
  const system = 'أنت مساعد معلم. تقرأ درساً من كتاب مدرسي وتلخصه للمعلم بدقة. استعمل كلام الدرس فقط ولا تضف معلومات من عندك. اكتب بالعربية الفصحى البسيطة. أجب بكائن JSON فقط بدون أي كلام قبله أو بعده.';
  const user = [
    `الكتاب: ${subject || 'غير معروف'}${grade ? `، الصف ${grade}` : ''}`,
    `الدرس: ${section.code ? `${section.code} ` : ''}${section.title || ''}`,
    'نص الدرس:',
    '"""',
    lessonText(section),
    '"""',
    'أرجع JSON بهذا الشكل بالضبط:',
    '{"summary": "ملخص الدرس في جملتين", "ideas": ["فكرة رئيسية", "..."], "terms": [{"term": "مصطلح", "meaning": "معناه كما في الدرس"}], "examples": ["مثال محلول من الدرس مع الحل"], "exercises": ["سؤال تدريب من الدرس"]}',
  ].join('\n');
  return { system, user };
}

/** The model's answer → a checked card, or null when it is not usable. */
export function parseCard(answer) {
  const s = String(answer || '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let o;
  try { o = JSON.parse(s.slice(start, end + 1)); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  const card = {
    summary: str(o.summary, MAX.summary),
    ideas: list(o.ideas, MAX.ideas),
    terms: Array.isArray(o.terms) ? o.terms.map((t) => (t && typeof t === 'object' ? { term: str(t.term, 60), meaning: str(t.meaning, MAX.item) } : null)).filter((t) => t && t.term && t.meaning).slice(0, MAX.terms) : [],
    examples: list(o.examples, MAX.examples, 300),
    exercises: list(o.exercises, MAX.exercises),
    by: 'local-ai',
  };
  return card.summary || card.ideas.length ? card : null;
}

/** A card from the lesson's own sentences, when no model is there (or it failed). */
export function extractiveCard(section) {
  const all = section.paras.flatMap((p) => sentences(p.text));
  const isExample = (s) => /^(مثال|امثله|أمثلة|حل|Example)/.test(s) || /مثال\s*[0-9٠-٩]*\s*:/.test(s);
  const isExercise = (s) => /^(تدريب|تمرين|تمارين|نشاط|اختبر نفسك|أوجد|اوجد|احسب|اكتب|حل|Exercise)/.test(s) && !isExample(s);
  const isTerm = (s) => /^[^\s،,]{2,25}(?:\s[^\s،,]{2,20}){0,3}\s(هي|هو|هم|تعني|يعني|يسمى|تسمى)\s/.test(s);
  const isIdea = (s) => /(يساوي|تساوي|نستخدم|لإيجاد|لايجاد|القاعده|القاعدة|نلاحظ|يجب|دائما|دائماً)/.test(s);
  const terms = all.filter(isTerm).slice(0, MAX.terms).map((s) => {
    const m = s.match(/^(.+?)\s(هي|هو|هم|تعني|يعني|يسمى|تسمى)\s(.+)$/);
    return { term: str(m[1], 60), meaning: str(m[3], MAX.item) };
  });
  const plain = all.filter((s) => !isExample(s) && !isExercise(s));
  return {
    summary: str(plain.slice(0, 2).join(' '), MAX.summary),
    ideas: plain.filter(isIdea).slice(0, MAX.ideas).map((s) => str(s, MAX.item)),
    terms,
    examples: all.filter(isExample).slice(0, MAX.examples).map((s) => str(s, 300)),
    exercises: all.filter(isExercise).slice(0, MAX.exercises).map((s) => str(s, MAX.item)),
    by: 'extract',
  };
}

/** The card as a few lines for Claude. */
export function cardText(card) {
  if (!card) return '';
  const lines = [];
  if (card.summary) lines.push(`الملخص: ${card.summary}`);
  if (card.ideas?.length) lines.push(`الأفكار: ${card.ideas.map((x) => `• ${x}`).join(' ')}`);
  if (card.terms?.length) lines.push(`المصطلحات: ${card.terms.map((t) => `${t.term} = ${t.meaning}`).join('؛ ')}`);
  if (card.examples?.length) lines.push(`أمثلة الكتاب: ${card.examples.map((x) => `• ${x}`).join(' ')}`);
  if (card.exercises?.length) lines.push(`تدريبات الكتاب: ${card.exercises.map((x) => `• ${x}`).join(' ')}`);
  return lines.join('\n');
}
