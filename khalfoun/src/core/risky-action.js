// Khalfoun 3.34: which buttons can't be taken back once pressed in class.
// Sending a message, deleting, posting grades and submitting a form go out to other people or lose work,
// so in safe class mode Khalfoun asks the teacher first. Everything else is done at once, as he asked.

const KINDS = [
  { kind: 'grades', re: /(حفظ|رصد|اعتماد|إرسال|ارسال|نشر|ترحيل)\s*(ال)?(درجات|علامات|الدرجة|العلامة|نتائج|النتائج)|\b(post|publish|submit|save)\s+(grades?|marks?|scores?)\b|\breturn\s+all\b/i },
  { kind: 'delete', re: /(^|[\s«])(حذف|احذف|مسح|امسح|إزالة|ازالة|تفريغ|إفراغ|افراغ)(\s|$|[»]|ال)|\b(delete|remove|erase|empty\s+(the\s+)?(recycle\s+bin|trash)|discard)\b/i },
  { kind: 'send', re: /(^|[\s«])(إرسال|ارسال|أرسل|ارسل|نشر|انشر|مشاركة|شارك|رد على الكل)(\s|$|[»]|ال)|\b(send|post|publish|share|reply\s+all|forward)\b/i },
  { kind: 'submit', re: /(^|[\s«])(تسليم|سلّم|سلم|اعتماد|تأكيد الدفع|دفع)(\s|$|[»]|ال)|\b(submit|turn\s+in|hand\s+in|pay|purchase|buy)\b/i },
  // 5.18: the computer itself («إعادة التشغيل» alone is also a video's «again»: see target-risk.js)
  { kind: 'off', re: /^(?:إيقاف|ايقاف) التشغيل(?: (?:ال)?(?:كمبيوتر|جهاز|آن))?$|^إ?ا?عادة تشغيل (?:ال)?(?:كمبيوتر|جهاز|حاسوب|الآن|الان)|^(?:shut ?down|restart(?: now)?|update and (?:shut down|restart))$/i },
];

const SAY = {
  grades: 'يحفظ أو ينشر الدرجات',
  delete: 'يحذف شي',
  send: 'يرسل أو ينشر لناس ثانيين',
  submit: 'يسلّم أو يعتمد شي',
  off: 'يطفي الجهاز أو يعيد تشغيله',
};

/**
 * What pressing a control with this label would do that can't be taken back, or null.
 * @param {string} label the button's name as the program shows it
 * @returns {null | {kind: 'grades'|'delete'|'send'|'submit'|'off', say: string}}
 */
export function riskOf(label) {
  const s = String(label || '').trim();
  if (!s || s.length > 80) return null;
  for (const { kind, re } of KINDS) if (re.test(s)) return { kind, say: SAY[kind] };
  return null;
}

/** The question Khalfoun asks before such a press, in the teacher's words. */
export function riskQuestion(label, risk) {
  return `أضغط «${String(label).slice(0, 40)}»؟ هذا ${risk.say} وما ينرد.`;
}
