// Khalfoun 5.3 «عقل مرتب»: the deterministic part of the road a sentence takes (steps 1–9 of the
// routing table at the top of core/brain-router.js), as one pure function, so it can be checked on a
// set of real teacher sentences (tests/release-530-mind.test.js) instead of only in the page.
//
// planRoute() mirrors the page's order (renderer/overlay.js hear) and the main side's
// (main/brain/index.js ask). toolHint() names the tool that fits a plain request; it is passed to
// the minds with the turn, and the small minds (which pick tools worst) are told it.

import { normalize } from './arabic.js';
import { recognize } from './intents.js';
import { isFast, fastPlan } from './fast-layer.js';
import { mathCommand } from './spoken-math.js';
import { presentCommand } from './present.js';
import { parseBrainSwitch } from './brain-intents.js';
import { checkRequest } from './request-guard.js';
import { needsScreen } from './claude-persona.js';
import { routeModel } from './route-model.js';
import { isStopSentence } from './turn-gate.js';

/**
 * Sentences that stop every mind at once, without asking one (renderer/mind-ui.js uses this).
 * 5.3: the same list as the turn gate's (core/turn-gate.js), not a second one that disagreed.
 */
export const isStop = (text) => isStopSentence(text);

const UNDO = /^(يا خلفون )?(تراجع|تراجع عن اخر شي|رجع اللي سويته|الغ اخر شي|كنسل اخر شي)$/;

/**
 * The tool that fits a plain request, or null when it is not clear (then the mind picks alone).
 * Ordered: the first match wins; a null entry stops the search (a request the hint would get wrong).
 * The patterns are written for normalize() text (ة→ه, ى→ي, أ→ا, ؤ→و, ئ→ي, no punctuation); a URL is
 * looked for in the raw sentence.
 */
const Q = 'السو[اؤ]ل';
const HINTS = [
  [/(?:ذكرني|نبهني|تذكير)/, 'classroom'],
  [/^يا (?:شباب|بنات|ابطال|طلاب)(?:\s|$)/, null], // he is talking to the class
  [/(?:^|\s)(?:حضر|جهز)\s+(?:لي\s+|لنا\s+)?(?:خطه|تحضير|ورقه عمل|اختبار|امتحان)/, null], // preparing: the mind plans it
  [/(?:^|\s)(?:تذكر|احفظ عندك|خلك فاكر|سجل عندك)\s+(?:ان|اني|انه|انها)(?:\s|$)/, 'remember'],
  [/(?:وش|شو|ايش)\s+قلت\s+لك|تذكر\s+(?:وش|شو)|متي\s+اخر\s+مره/, 'recall'],
  [/https?:\/\/|www\.|\.(?:com|om|org|net|edu|gov)\b|(?:^|\s)(?:موقع|رابط)\s+\S+|صفحه\s+(?:انترنت|ويب)|يوتيوب|يوتوب|قوقل|جوجل|ويكيبيديا/, 'open_website'],
  // 5.4: what the teacher's own book says (read on his PC): «من الكتاب»، «وش يقول الكتاب»، «الدرس ٢-١»
  [/(?:من|في|حسب)\s+(?:الكتاب|كتاب الطالب|الكتاب المدرسي)(?:\s|$)|(?:وش|شو|ايش)\s+(?:يقول|في)\s+الكتاب|(?:^|\s)(?:الدرس|درس)\s+\d{1,2}\s+\d{1,2}(?:\s|$)/, 'book_lookup'],
  [/(?:افتح|شغل|طلع)\s+(?:لي\s+)?(?:ملف|كتاب|درس|الدرس|العرض|ورقه العمل|pdf|بي دي اف)(?:\s|$)/, 'open_file'],
  [/(?:سكر|صغر|كبر|بدل|رجع)\s+(?:النافذه|النوافذ|الكل|كل النوافذ)|(?:سكر|اقفل|صغر|كبر)\s+(?:الوورد|البوربوينت|الاكسل|المتصفح|الحاسبه|المفكره)$/, 'windows'],
  [/(?:اكتب|حط)\s+(?:\S+\s+){0,6}(?:في|ب|بال)\s*(?:الوورد|وورد|البوربوينت|الاكسل)|(?:سو|سوي|جهز)\s+(?:لي\s+)?(?:مستند|ملف وورد)/, 'office_write'],
  [/(?:اكتب|حط)\s+(?:\S+\s+){0,6}(?:علي|ع)\s*(?:الشاشه|السبوره|اللوح)|اكتب\s+(?:الجواب|الحل)|اكتب\s+هنا/, 'screen_write'],
  [/(?:اشرح|اقرا)\s+(?:لي\s+|لهم\s+)?(?:الشريحه|الشاشه|الصفحه)|(?:وش|شو|ايش)\s+مكتوب|اقرا\s+(?:لي\s+)?اللي\s+قدامي/, 'read_screen'],
  [new RegExp(`(?:شل|خذ|طلع|انقل)\\s+${Q}|(?:حطه|خذه)\\s+(?:علي|في|ل)\\s*(?:صفحه بيضا|السبوره)`), 'question_board'],
  [new RegExp(`(?:وضح|اشرح)\\s+(?:لهم\\s+)?${Q}|(?:وش|شو)\\s+هذا\\s*$`), 'on_screen'],
  [/(?:^|\s)(?:لمح|تلميح|ساعده|ساعدها|ساعدهم)(?:\s|$)/, 'hint'],
  [/ما فهموا|ما فهمو|بطريقه ثانيه|بطريقه ثانيه/, 'explain_another_way'],
  [/وين الغلط|طلع الغلط/, 'find_the_error'],
  [/(?:مسابقه|كويز|اختبار قصير)/, 'quiz_make'],
  [/(?:مكعب|متوازي مستطيلات|منشور|هرم|اسطوانه|مخروط|(?:^|\s)كره(?:\s|$)|مجسم)/, 'solid_3d'],
  // 5.3: a question about a transformation («هل الدوران عكس عقارب الساعه؟») is for the mind to answer
  [/^(?!(?:هل|ليش|ليه|لماذا)\s)(?=.*(?:المستوي الاحداثي|انعكاس|انسحاب|دوران|النقطه\s+\d))/, 'coordinate_plane'],
  [/(?:ارسم|مثل)\s+(?:الداله\s+)?(?:ص|y)\s+\S|ارسم\s+الداله|منحني/, 'graph'],
  [/(?:ارسم|سو)\s+(?:لي\s+)?(?:مثلث|دايره|مربع|مستطيل|زاويه|متوازي اضلاع|شبه منحرف)/, 'geometry'],
  [/(?:بالميزان|بالتمر|بالخبز|بالحلوي|علي خط الاعداد)/, 'live_explain'],
  [/(?:^|\s)(?:درس|دروس)\s+(?:\S+\s+){0,3}?(?:رياضيات|الكسور|فيثاغورس|المعادلات|النسبه|الجبر|الهندسه|الاحتمالات|الصف)/, 'maths_lesson'],
  [/(?:اشرح|وضح|فهمهم|علمهم|اعرب)\s+(?:لهم\s+)?(?:درس\s+)?(?:دوره الماء|الاعراب|الفاعل|المفعول|الخلايا|التنفس|الضوء|الجهاز|الخريطه|تاريخ|الكواكب|المجموعه الشمسيه)/, 'stage'],
  [new RegExp(`(?:^|\\s)(?:حل|احسب|بسط|حلل)\\s+(?:المعادله|المساله|المتباينه|${Q}|هذي|هذا)`), 'math'],
  [/(?:ويش|وش|شو)\s+سويت/, 'what_i_did'],
  [/الشريحه\s+(?:الجايه|التاليه|السابقه|رقم)|روح\s+للشريحه/, 'slide'],
  [/(?:افتح|شغل)\s+(?:لي\s+)?(?:الوورد|وورد|البوربوينت|الاكسل|اكسل|الحاسبه|المفكره|الرسام|المتصفح|كروم|اعدادات الجهاز|اعدادات ويندوز|تيمز|جيوجبرا)(?:\s|$)/, 'open_app'],
];

/** @param {string} text the teacher's sentence @returns {string|null} a tool name */
export function toolHint(text) {
  const raw = String(text || '').trim().toLowerCase();
  const t = normalize(raw).replace(/^يا خلفون\s*/, '').trim();
  if (!t) return null;
  for (const [re, tool] of HINTS) if (re.test(t) || re.test(raw)) return tool;
  return null;
}

/**
 * The deterministic road of one sentence (routing table steps 1–9). It does not run anything.
 * @param {string} text the teacher's sentence
 * @param {{mindOn?: boolean, busy?: boolean, present?: boolean}} [state] mindOn: a mind is linked;
 *   busy: a mind is working now; present: the screen reader is there (Windows)
 * @returns {{route: 'none'|'stop'|'local_math'|'local_present'|'local_undo'|'local'|'local_plan'|'brain_switch'|'guard'|'mind',
 *   intent?: string, tool?: string|null, screen?: boolean, tier?: string|null, parts?: string[]}}
 */
export function planRoute(text, { mindOn = true, busy = false, present = true } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { route: 'none' };
  const nt = normalize(raw);
  if (isStop(raw)) return { route: busy ? 'stop' : 'local', intent: 'stop' };
  if (mathCommand(raw)) return { route: 'local_math', tool: 'math' };
  const pres = presentCommand(raw);
  if (pres && present && !(pres.op === 'explain' && mindOn)) return { route: 'local_present', intent: pres.op };
  if (UNDO.test(nt)) return { route: 'local_undo' };
  const quick = recognize(raw);
  if (!mindOn) return { route: 'local', intent: quick?.intent || null };
  const plan = !isFast(quick) ? fastPlan(raw, recognize) : null;
  if (plan) return { route: 'local_plan', parts: plan };
  if (isFast(quick)) return { route: 'local', intent: quick.intent };
  const sw = parseBrainSwitch(raw);
  if (sw) return { route: 'brain_switch', intent: sw.op };
  const guard = checkRequest(raw);
  if (guard.verdict === 'block') return { route: 'guard', intent: guard.kind };
  return { route: 'mind', tool: toolHint(raw), screen: needsScreen(nt), tier: routeModel(raw) };
}
