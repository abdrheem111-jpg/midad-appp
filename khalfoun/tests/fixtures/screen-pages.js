// Fake screens for the 3.20 screen-state tests: an Arabic textbook page read by OCR (the English
// engine turned «٢س» into «2x» on one line), and a PowerPoint slide read from PowerPoint itself.
// Boxes are look_screen picture pixels (1366×768).

const L = (text, x, y, w, h = 26) => ({ text, box: { x, y, w, h } });

export const TEXTBOOK_OCR = [
  L('الدرس الثالث: حل المعادلات', 760, 60, 420, 44),
  L('تمارين', 1080, 130, 100),
  L('١) حل المعادلة الآتية:', 900, 180, 280),
  L('2x + 3 = 11', 980, 214, 170),
  L('٢) أوجد قيمة س إذا كان:', 880, 280, 300),
  L('٣س - ٤ = ٨', 990, 314, 160),
  L('٣) في الشكل المجاور، احسب مساحة المستطيل', 640, 380, 540),
  L('الطول ٨ سم والعرض ٥ سم', 860, 414, 320),
  L('صفحة ٤٢', 640, 720, 90, 20),
];
export const TEXTBOOK_FIGURE = { box: { x: 260, y: 360, w: 300, h: 180 }, text: 'مستطيل' };

export const SLIDE_TEXT = [
  { text: 'الكسور المتكافئة', box: { x: 300, y: 120, w: 760, h: 70 }, source: 'ppt', title: true },
  { text: 'الكسران متكافئان إذا مثّلا نفس الجزء من الكل', box: { x: 300, y: 230, w: 760, h: 40 }, source: 'ppt' },
  { text: '١/٢ = ٢/٤ = ٤/٨', box: { x: 520, y: 300, w: 320, h: 48 }, source: 'ppt' },
  { text: 'سؤال: اكتب كسرين يكافئان ٣/٥', box: { x: 300, y: 380, w: 760, h: 40 }, source: 'ppt' },
];
