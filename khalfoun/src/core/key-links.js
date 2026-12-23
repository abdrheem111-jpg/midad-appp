// Khalfoun 4.8 «جيب المفتاح بضغطة»: every service that needs a key gets one button. It opens the
// service's own key page in the teacher's browser, and for a few minutes Khalfoun watches the
// clipboard: the moment he presses «Copy» on that page, the key is recognised, saved (encrypted, in
// main) and tried. No pasting, no hunting for the right box.
//
// Why not «MCP» or a login: MCP connects tools TO a model; it is not a way to sign in to one.
// Claude and ChatGPT already sign in with the teacher's own account (no key at all). Groq, Gemini,
// DeepSeek, Kimi, Azure and ElevenLabs give outside programs keys only, so the fastest honest path
// is this one-tap page + automatic catch.
//
// Pure: no Electron. main/main.js opens the page and polls the clipboard with these helpers.

import { AUDAR_KEY_RE } from './audar-cloud.js';

/** The official key page of each service, and the cloud:set field its key goes into. */
export const KEY_PAGES = Object.freeze({
  groq: { name: 'Groq', url: 'https://console.groq.com/keys', field: 'groqKey', free: true, steps: 'سجّل دخول بحساب Google، اضغط «Create API Key» ثم «Copy».' },
  gemini: { name: 'Gemini', url: 'https://aistudio.google.com/apikey', field: 'geminiKey', free: true, steps: 'سجّل دخول بحساب Google، اضغط «Create API key» ثم انسخه.' },
  azure: { name: 'Azure Speech', url: 'https://portal.azure.com/#create/Microsoft.CognitiveServicesSpeechServices', field: 'azureKey', free: true, steps: 'سوّ خدمة Speech بالخطة المجانية F0 ومنطقة uaenorth، بعدين من «Keys and Endpoint» انسخ Key 1.' },
  eleven: { name: 'ElevenLabs', url: 'https://elevenlabs.io/app/settings/api-keys', field: 'elevenKey', free: true, steps: 'سجّل دخول، اضغط «Create API Key» ثم انسخه.' },
  audar: { name: 'Audar', url: 'https://account.audarai.com', field: 'audarKey', free: true, steps: 'سجّل دخول أو سوّ حساب مجاني، من «API & Usage» افتح «API Keys» واضغط «Create API Key» (النوع secret) ثم انسخ المفتاح.' }, // 5.17
  deepseek: { name: 'DeepSeek', url: 'https://platform.deepseek.com/api_keys', field: 'deepseekKey', free: false, steps: 'سجّل دخول، اضغط «Create new API key» ثم انسخه. (مدفوع من رصيدك عندهم)' },
  kimi: { name: 'Kimi', url: 'https://platform.moonshot.ai/console/api-keys', field: 'kimiKey', free: false, steps: 'سجّل دخول، اضغط «Create API Key» ثم انسخه. (مدفوع من رصيدك عندهم)' },
  claude: { name: 'Claude API', url: 'https://console.anthropic.com/settings/keys', field: 'claudeKey', free: false, steps: 'سجّل دخول، اضغط «Create Key» ثم انسخه. (مدفوع؛ اشتراكك العادي ما يحتاج مفتاح)' },
});
export const KEY_IDS = Object.freeze(Object.keys(KEY_PAGES));

/** How long Khalfoun keeps watching the clipboard after the button (ms), and how often. */
export const CATCH_MS = 4 * 60 * 1000;
export const CATCH_EVERY_MS = 800;

// What each kind of key looks like (a key never has spaces; quotes around it are dropped).
const SHAPES = [
  ['claude', /^sk-ant-[A-Za-z0-9_-]{20,200}$/],
  ['groq', /^gsk_[A-Za-z0-9]{20,120}$/],
  ['gemini', /^(AIza[0-9A-Za-z_-]{30,45}|AQ\.[0-9A-Za-z_.-]{20,200})$/],
  ['eleven', /^sk_[0-9a-f]{40,64}$/],
  ['audar', AUDAR_KEY_RE], // 5.17
  ['sk', /^sk-[A-Za-z0-9_-]{20,160}$/], // DeepSeek and Kimi look alike: the page he opened decides
  ['azure', /^([0-9a-f]{32}|[0-9A-Za-z]{84})$/],
];

/** The text with the quotes, spaces and «Bearer» someone might copy along with a key removed. */
export function cleanKeyText(text) {
  return String(text || '').trim().replace(/^Bearer\s+/i, '').replace(/^["'`]+|["'`]+$/g, '').trim();
}

/**
 * Which service a copied text is a key for, or null.
 * @param {string} text what is on the clipboard
 * @param {string} [expect] the service whose page he opened (settles DeepSeek vs Kimi)
 * @returns {{id: string, key: string} | null}
 */
export function guessKey(text, expect = '') {
  const key = cleanKeyText(text);
  if (!key || key.length > 220 || /\s/.test(key)) return null;
  const shape = SHAPES.find(([, re]) => re.test(key))?.[0];
  if (!shape) return null;
  if (shape === 'sk') return ['deepseek', 'kimi'].includes(expect) ? { id: expect, key } : null;
  return { id: shape, key };
}

/**
 * One clipboard look while waiting for a key from `expect`'s page.
 * Only a NEW text (not what was there when he pressed the button) that is a key for that service counts:
 * a key for a different service is never saved into the wrong box.
 * @returns {{id: string, key: string, field: string} | null}
 */
export function catchKey(text, { expect, before = '' } = {}) {
  if (!KEY_PAGES[expect]) return null;
  if (cleanKeyText(text) === cleanKeyText(before)) return null;
  const g = guessKey(text, expect);
  if (!g || g.id !== expect) return null;
  return { ...g, field: KEY_PAGES[expect].field };
}

/** What Khalfoun tells him after the button (one short line). */
export function catchHint(id) {
  const p = KEY_PAGES[id];
  if (!p) return '';
  return `فتحت صفحة ${p.name} في المتصفح. ${p.steps} أنا ألقط المفتاح لحالي أول ما تنسخه.`;
}

/** The key's face for the screen: never the whole key. */
export const maskKey = (key) => {
  const k = String(key || '');
  return k.length <= 10 ? '••••' : `${k.slice(0, 4)}…${k.slice(-4)}`;
};
