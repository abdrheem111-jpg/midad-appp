// 5.4 «يضغط بالصوت بأمان»: is the thing about to be pressed one that can't be taken back?
// The button's own name is checked first (core/risky-action.js). A plain «موافق» / «نعم» / «OK»
// is only as safe as the question it answers, so the text of the dialog it sits in is checked
// too («حذف الملف؟» → «موافق» deletes), unless the button backs out («إلغاء», «لا», «Cancel»).
// Invisible marks (zero-width, direction marks) are taken out first, so «ح‌ذف» is still «حذف».
// Idea from Freefall's safety floor (github.com/walidboulanouar/freefall, MIT License,
// Copyright (c) 2026 Freefall contributors); written again here for Khalfoun. Pure code.

import { riskOf } from './risky-action.js';

const INVISIBLE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

/** The text with every invisible mark taken out and the spaces made plain. */
export function stripInvisible(s) {
  return String(s || '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

// buttons that close the question without doing it
const BACKS_OUT = /^(?:إلغاء|الغاء|إلغاء الأمر|الغاء الامر|لا|كلا|رجوع|ارجع|عودة|إغلاق|اغلاق|سكر|تخطي|ليس الآن|ليس الان|لاحقا|لاحقاً|cancel|no|close|back|skip|not now|later|keep|abort)$/i;
// «لا تحفظ» / «Don't save» throws the teacher's work away
const DISCARDS = /^(?:لا تحفظ|عدم الحفظ|تجاهل التغييرات|don'?t save|do not save|discard( changes)?)$/i;

/** Whether this button only closes the question (nothing is done). */
export function backsOut(name) {
  return BACKS_OUT.test(stripInvisible(name).replace(/[.!؟?:]+$/, ''));
}

// the dialog's text, in pieces short enough for riskOf (it reads labels, 80 letters at most)
function pieces(text) {
  const out = [];
  for (const part of stripInvisible(text).split(/\s*[|\n.؟?!،,:;]\s*/)) {
    const words = part.split(' ').filter(Boolean);
    for (let i = 0; i < words.length; i += 8) out.push(words.slice(Math.max(0, i - 2), i + 10).join(' '));
  }
  return out.filter(Boolean).slice(0, 40);
}

/**
 * What pressing this element would do that can't be taken back, or null.
 * @param {{name?: string, type?: string, dialog?: string, flags?: string}} el
 * @returns {null | {kind: string, say: string, label: string, from: 'name'|'dialog'|'secure'}}
 */
export function targetRisk(el) {
  if (!el) return null;
  const name = stripInvisible(el.name);
  if (/(^|\s)p(\s|$)/.test(String(el.flags || ''))) return { kind: 'secure', say: 'خانة كلمة سر', label: name || 'كلمة السر', from: 'secure' };
  if (DISCARDS.test(name.replace(/[.!؟?]+$/, ''))) return { kind: 'delete', say: 'يرمي التغييرات اللي ما انحفظت', label: name, from: 'name' };
  if (/^إعادة التشغيل$/.test(name) && /MenuItem/i.test(String(el.type || ''))) return { kind: 'off', say: 'يعيد تشغيل الجهاز', label: name, from: 'name' };
  const own = riskOf(name);
  if (own) return { ...own, label: name, from: 'name' };
  const dialog = stripInvisible(el.dialog);
  if (!dialog || backsOut(name)) return null;
  for (const p of pieces(dialog)) {
    const r = riskOf(p);
    if (r) return { ...r, label: name || 'موافق', from: 'dialog' };
  }
  return null;
}

/** The question asked before such a press. */
export function targetQuestion(risk) {
  const label = String(risk?.label || '').slice(0, 40);
  if (risk?.from === 'dialog') return `أضغط «${label}»؟ النافذة تقول إنه ${risk.say}، وما ينرد.`;
  return `أضغط «${label}»؟ هذا ${risk?.say || 'ما ينرد'} وما ينرد.`;
}
