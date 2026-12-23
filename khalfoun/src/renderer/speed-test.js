// 5.18 «اختبر سرعتك»: how fast his orders are on this very computer, on the three roads they take: done here
// alone, the quick plan (the light Claude), and the full Claude. Only harmless things are done: Notepad is
// opened, made big and small, written in, emptied and closed. The quick plan is asked three times and its
// steps are not done. The numbers go in the log («speedtest:») and in one bubble he can take a picture of.
// The page gives everything it needs, so it runs in Node with stand-ins.

import { parseOrder } from '../core/pilot.js';
import { normalize } from '../core/arabic.js';

export const wantsSpeedTest = (t) => /^(?:يا )?(?:خلف[وا]ن )?(?:اختبر|قيس|افحص|جرب|سو اختبار|سوي اختبار|اختبار) ?(?:ل)?(?:ال)?(?:سرعتك|سرعه خلفون|سرعتك الحين|سرعه الاوامر|السرعه)$/.test(normalize(String(t || '')));

/** Done here alone: what is said, and whether the next one waits for a window. */
export const HERE = ['افتح المفكرة', 'هالنافذة كبرها على الشاشة كلها', 'اكتب السلام عليكم', 'حدد الكل', 'امسح المحدد', 'رجع النافذة', 'سكر المفكرة'];
/** Orders no list knows, for the quick plan. */
export const ASKED = ['خل المفكرة ماخذة ربع الشاشة اللي فوق وخط كبير', 'ودني على آخر شي كنت أشتغل عليه في الوورد وخله قراءة بس', 'عطني الشاشة نصين المتصفح هني والمفكرة هناك وكبر خط المفكرة'];

const median = (l) => { const s = l.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const secs = (ms) => (ms === null ? 'ما انقاس' : `${(ms / 1000).toLocaleString('ar-EG', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ث`);

/**
 * @param {{step: (s: object) => Promise<{ok: boolean, ms?: number, why?: string}>, begin?: () => void, plan?: Function|null,
 *   ask?: ((text: string) => Promise<number|null>)|null, show: (t: string, long?: boolean) => void, note: (l: string) => void, now?: () => number}} d
 *   ask: one small order to the full mind; resolves to the milliseconds until its first action, or null
 * @returns {Promise<{here: {said: string, ms: number, ok: boolean, why?: string}[], plan: {first: number|null, all: number|null}[], full: number|null}>}
 */
export async function runSpeedTest(d) {
  const now = d.now || Date.now; const out = { here: [], plan: [], full: null };
  d.show('أقيس سرعتي… لا تلمس الماوس دقيقة وحدة ⏱️', true); d.begin?.();
  for (const said of HERE) {
    const at = now(); const o = parseOrder(said, { named: true, recent: true }); let r = { ok: false, why: 'not_read' };
    for (const s of o?.steps || []) { r = await d.step(s).catch(() => ({ ok: false, why: 'failed' })); if (!r.ok) break; }
    if (r.ok && o.steps.some((s) => s.op === 'open')) r = await d.step({ op: 'land' }).catch(() => ({ ok: false, why: 'failed' }));
    out.here.push({ said, ms: now() - at, ok: Boolean(r.ok), ...(r.ok ? {} : { why: r.why }) });
    d.note(`speedtest: here «${said}» ${now() - at} ms ${r.ok ? 'ok' : r.why}`);
  }
  if (d.plan) {
    for (const text of ASKED) {
      const at = now(); let first = null;
      const r = await d.plan({ text, pen: '', done: [], note: 'A test of speed: the steps are not done.' }, () => { first ??= now() - at; }).catch(() => null);
      const all = r && ['done', 'mind', 'ask'].includes(r.end) ? now() - at : null;
      out.plan.push({ first: all === null ? null : first ?? all, all });
      d.note(`speedtest: plan first ${first ?? '-'} ms, all ${now() - at} ms, ${r?.end || 'failed'}, ${r?.steps || 0} steps`);
    }
  }
  if (d.ask) { out.full = await d.ask('افتح المفكرة').catch(() => null); d.note(`speedtest: full mind first action ${out.full ?? '-'} ms`); await d.step({ op: 'close', app: 'notepad' }).catch(() => null); }
  const good = out.here.filter((x) => x.ok); const bad = out.here.filter((x) => !x.ok);
  d.show([
    `أوامر أعرفها: ${secs(median(good.map((x) => x.ms)))}، وفتح برنامج: ${secs(good[0]?.said === HERE[0] ? good[0].ms : null)}`,
    d.plan ? `أمر جديد علي: أول خطوة ${secs(median(out.plan.map((x) => x.first)))}` : '',
    d.ask ? `أمر يحتاج تفكير: أول حركة ${secs(out.full)}` : '',
    bad.length ? `ما زبط: ${bad.map((x) => `«${x.said}»`).join('، ')}` : '',
  ].filter(Boolean).join('\n'), true);
  return out;
}
