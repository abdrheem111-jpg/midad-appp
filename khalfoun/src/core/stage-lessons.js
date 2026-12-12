// Khalfoun 3.17: built-in lessons for the explanation stage, written in the same scene language
// Claude uses (core/stage-script.js) — so the stage works without Claude, and the tests and the
// screenshots have real lessons to play: Arabic grammar (إعراب as a growing tree), science (the water
// cycle, the layers of the Earth), geography (Oman's governorates on the map), history (a timeline
// of Oman), English vocabulary (fruits). Facts are the school-book ones; no Quran or hadith text.

const S = (text, sub, icon, extra = {}) => ({ text, ...(sub ? { sub } : {}), ...(icon ? { icon } : {}), ...extra });

/** إعراب a simple sentence: the words colour by role, the tree grows under them. */
function irab({ title, words, tree, closing }) {
  const beats = [];
  beats.push({
    say: `عندنا جملة: ${words.map((w) => w.text).join(' ')}. نعربها كلمة كلمة، ونبني شجرتها 🌳`,
    gesture: 'present', emotion: 'happy',
    add: [
      { type: 'title', text: title },
      { type: 'sentence', id: 'sen', at: 'top' },
      ...words.map((w, i) => ({ type: 'word', id: `w${i + 1}`, in: 'sen', text: w.text })),
      { type: 'tree', id: 'tr', at: 'bottom' },
      { type: 'node', id: 'root', in: 'tr', text: tree.root },
    ],
    point: 'sen',
  });
  words.forEach((w, i) => {
    const nodes = (w.nodes || []).map((n) => ({ type: 'node', in: 'tr', ...n }));
    beats.push({
      say: w.say,
      ...(w.ask ? { ask: w.ask } : {}),
      gesture: i === 0 ? 'teacher_point' : i % 2 ? 'explain_hands' : 'point',
      add: [{ type: 'word', id: `w${i + 1}`, in: 'sen', text: w.text, role: w.role, tag: w.tag }, ...nodes],
      mark: w.mark ? [{ id: `w${i + 1}`, style: w.mark }] : [],
      point: `w${i + 1}`,
    });
  });
  beats.push({ ...closing, gesture: 'celebrate', emotion: 'proud' });
  return beats;
}

export const LESSONS = {
  irab_dhahaba: {
    subject: 'arabic',
    title: 'إعراب: ذهبَ الطالبُ إلى المدرسةِ',
    sentence: 'ذهب الطالب الي المدرسه',
    beats: irab({
      title: 'إعراب: ذهبَ الطالبُ إلى المدرسةِ',
      tree: { root: 'جملة فعلية' },
      words: [
        { text: 'ذهبَ', role: 'verb', tag: 'فعل ماضٍ مبني على الفتح', ask: 'ذهبَ: فعل ولا اسم؟ 🤔', say: 'ذهبَ: فعل ماضٍ مبني على الفتح الظاهر على آخره. والجملة اللي تبدأ بفعل اسمها جملة فعلية.',
          nodes: [{ id: 'n1', parent: 'root', text: 'ذهبَ', sub: 'فعل ماضٍ' }] },
        { text: 'الطالبُ', role: 'subject', tag: 'فاعل مرفوع وعلامة رفعه الضمة', ask: 'مين اللي ذهب؟ 🙋', say: 'الطالبُ هو اللي قام بالذهاب: فاعل مرفوع وعلامة رفعه الضمة الظاهرة على آخره.',
          nodes: [{ id: 'n2', parent: 'root', text: 'الطالبُ', sub: 'فاعل مرفوع' }], mark: 'underline' },
        { text: 'إلى', role: 'particle', tag: 'حرف جر مبني على السكون', say: 'إلى: حرف جر مبني على السكون، لا محل له من الإعراب.',
          nodes: [{ id: 'n3', parent: 'root', text: 'إلى المدرسةِ', sub: 'شبه جملة' }, { id: 'n4', parent: 'n3', text: 'إلى', sub: 'حرف جر' }] },
        { text: 'المدرسةِ', role: 'genitive', tag: 'اسم مجرور وعلامة جره الكسرة', ask: 'شوفوا آخر كلمة المدرسةِ… وش الحركة اللي عليها؟ 👀', say: 'المدرسةِ: اسم مجرور بإلى، وعلامة جره الكسرة الظاهرة على آخره.',
          nodes: [{ id: 'n5', parent: 'n3', text: 'المدرسةِ', sub: 'اسم مجرور' }], mark: 'circle' },
      ],
      closing: { say: 'والجار والمجرور «إلى المدرسةِ» متعلقان بالفعل ذهبَ. أحسنتم! الفعل بالأحمر، والفاعل بالأزرق، والمجرور بالبرتقالي 👏', mark: [{ id: 'n3', style: 'glow' }], point: 'n3' },
    }),
  },
  irab_kataba: {
    subject: 'arabic',
    title: 'إعراب: كتبَ الطالبُ الدرسَ',
    sentence: 'كتب الطالب الدرس',
    beats: irab({
      title: 'إعراب: كتبَ الطالبُ الدرسَ',
      tree: { root: 'جملة فعلية' },
      words: [
        { text: 'كتبَ', role: 'verb', tag: 'فعل ماضٍ مبني على الفتح', say: 'كتبَ: فعل ماضٍ مبني على الفتح الظاهر على آخره.', nodes: [{ id: 'n1', parent: 'root', text: 'كتبَ', sub: 'فعل ماضٍ' }] },
        { text: 'الطالبُ', role: 'subject', tag: 'فاعل مرفوع وعلامة رفعه الضمة', ask: 'مين اللي كتب؟ 🙋', say: 'الطالبُ: فاعل مرفوع وعلامة رفعه الضمة الظاهرة على آخره.', nodes: [{ id: 'n2', parent: 'root', text: 'الطالبُ', sub: 'فاعل' }] },
        { text: 'الدرسَ', role: 'object', tag: 'مفعول به منصوب وعلامة نصبه الفتحة', ask: 'وش اللي انكتب؟ ✍️', say: 'الدرسَ: وقع عليه فعل الكتابة، فهو مفعول به منصوب وعلامة نصبه الفتحة الظاهرة على آخره.',
          nodes: [{ id: 'n3', parent: 'root', text: 'الدرسَ', sub: 'مفعول به' }], mark: 'circle' },
      ],
      closing: { say: 'فعل ثم فاعل ثم مفعول به: هذا ترتيب الجملة الفعلية. ممتازين 👏', mark: [{ id: 'root', style: 'glow' }], point: 'root' },
    }),
  },

  water_cycle: {
    subject: 'science',
    title: 'دورة الماء في الطبيعة',
    beats: [
      { say: 'الماء اللي نشربه اليوم يمكن كان غيمة فوق جبل شمس! الماء ما يضيع، يدور دورة كاملة. تعالوا نشوفها 💧', gesture: 'present', emotion: 'excited',
        add: [{ type: 'title', text: 'دورة الماء في الطبيعة 💧' }, { type: 'cycle', id: 'c', slots: 4 }] },
      { say: 'أول شي: الشمس تسخّن ماء البحر، فيتحول بخار خفيف ويطلع فوق. هذا اسمه التبخر.', gesture: 'look_up',
        add: [{ type: 'step', id: 's1', in: 'c', ...S('التبخر', 'الشمس تسخّن الماء فيصير بخار', '☀️'), color: 'orange' }] },
      { say: 'فوق الجو بارد، فالبخار يبرد ويتجمع قطرات صغيرة صغيرة… وتتكون الغيوم. هذا التكاثف.', ask: 'وش يصير للبخار لما يبرد فوق؟ 🤔', gesture: 'explain_hands',
        add: [{ type: 'step', id: 's2', in: 'c', ...S('التكاثف', 'البخار يبرد ويصير غيوم', '☁️'), color: 'gray' }] },
      { say: 'القطرات تكبر وتثقل، وما تقدر الغيمة تشيلها، فتنزل مطر. هذا الهطول 🌧️', gesture: 'point_down',
        add: [{ type: 'step', id: 's3', in: 'c', ...S('الهطول', 'القطرات تثقل وتنزل مطر', '🌧️'), color: 'blue' }] },
      { say: 'والمطر يجري في الأودية والأفلاج، وينزل تحت الأرض، ويرجع للبحر. هذا الجريان والتجمع.', gesture: 'point',
        add: [{ type: 'step', id: 's4', in: 'c', ...S('الجريان والتجمع', 'يجري في الأودية ويرجع للبحر', '🌊'), color: 'teal' }] },
      { say: 'ومن جديد الشمس تبخره… والدورة ما توقف أبداً! وفي عُمان الأفلاج تاخذ من هالماء وتسقي النخل 🌴', gesture: 'celebrate', emotion: 'proud',
        add: [{ type: 'note', id: 'nt', text: 'الأفلاج في عُمان تجمع الماء وتوصله للمزارع 🌴' }], mark: [{ id: 's1', style: 'glow' }], point: 's1' },
    ],
  },

  earth_layers: {
    subject: 'science',
    title: 'طبقات الأرض',
    beats: [
      { say: 'لو قصينا الأرض نصين مثل البيضة، وش بنلقى داخلها؟ 🥚 تعالوا ننزل طبقة طبقة.', gesture: 'think', emotion: 'curious',
        add: [{ type: 'title', text: 'طبقات الأرض 🌍' }, { type: 'layers', id: 'L', style: 'rings', slots: 4 }] },
      { say: 'فوق: القشرة. صلبة، ونعيش عليها، وسمكها من خمسة إلى سبعين كيلو بس. مثل قشرة البيضة!', gesture: 'teacher_point',
        add: [{ type: 'layer', id: 'l1', in: 'L', text: 'القشرة', sub: 'صلبة، سمكها ٥–٧٠ كم، نعيش عليها', color: 'brown' }] },
      { say: 'تحتها الوشاح: صخور حارة جداً، شبه منصهرة، تتحرك ببطء. وهو أسمك طبقة، حوالي ٢٩٠٠ كيلو.', gesture: 'explain_hands',
        add: [{ type: 'layer', id: 'l2', in: 'L', text: 'الوشاح', sub: 'صخور حارة شبه منصهرة، ~٢٩٠٠ كم', color: 'orange' }] },
      { say: 'بعدين اللب الخارجي: حديد ونيكل سائل، حار مرة.', gesture: 'point',
        add: [{ type: 'layer', id: 'l3', in: 'L', text: 'اللب الخارجي', sub: 'حديد ونيكل سائل', color: 'red' }] },
      { say: 'وفي النص اللب الداخلي: حديد ونيكل صلب، حرارته حوالي خمسة آلاف درجة!', ask: 'غريب! أحر طبقة وهو صلب… ليش؟ 🤔', gesture: 'amazed', emotion: 'surprised',
        add: [{ type: 'layer', id: 'l4', in: 'L', text: 'اللب الداخلي', sub: 'حديد ونيكل صلب، ~٥٠٠٠ °م', color: 'gold' }] },
      { say: 'لأن الضغط عليه كبير جداً من كل الطبقات اللي فوقه، فيبقى صلب. أحسنتوا يا علماء 🌍', gesture: 'celebrate', emotion: 'proud',
        mark: [{ id: 'l4', style: 'glow' }], point: 'l4' },
    ],
  },

  oman_map: {
    subject: 'geography',
    title: 'محافظات سلطنة عُمان',
    beats: [
      { say: 'هذي خريطة بلادنا الغالية، سلطنة عُمان 🇴🇲. فيها إحدى عشرة محافظة، نحطها وحدة وحدة.', gesture: 'present', emotion: 'proud',
        add: [{ type: 'title', text: 'محافظات سلطنة عُمان' }, { type: 'map', id: 'm', region: 'oman' }] },
      { say: 'نبدأ بالعاصمة: محافظة مسقط ⭐', gesture: 'teacher_point', ask: 'وين العاصمة على الخريطة؟ 🗺️',
        add: [{ type: 'pin', id: 'p1', in: 'm', place: 'مسقط', icon: '⭐', color: 'red' }] },
      { say: 'في الشمال: مسندم عند مضيق هرمز، وشمال الباطنة وجنوب الباطنة على البحر، والبريمي.', gesture: 'point_up',
        add: ['مسندم', 'شمال الباطنة', 'جنوب الباطنة', 'البريمي'].map((p, i) => ({ type: 'pin', id: `p${i + 2}`, in: 'm', place: p, color: 'blue' })) },
      { say: 'في الوسط والشرق: الظاهرة والداخلية، وشمال الشرقية وجنوب الشرقية.', gesture: 'explain_hands',
        add: ['الظاهرة', 'الداخلية', 'شمال الشرقية', 'جنوب الشرقية'].map((p, i) => ({ type: 'pin', id: `p${i + 6}`, in: 'm', place: p, color: 'green' })) },
      { say: 'وفي الجنوب: الوسطى، وظفار أكبر محافظة، وفيها صلالة وخريفها الأخضر 🌿', gesture: 'point_down',
        add: ['الوسطى', 'ظفار'].map((p, i) => ({ type: 'pin', id: `p${i + 10}`, in: 'm', place: p, color: 'orange' })) },
      { say: 'إحدى عشرة محافظة! 👏 مين يقدر يقول لي محافظته على الخريطة؟', ask: 'كم محافظة عدّينا؟ 🤔', gesture: 'celebrate', emotion: 'happy',
        add: [{ type: 'label', id: 'cnt', text: '١١ محافظة', size: 'l', color: 'red', near: 'm' }], mark: [{ id: 'p1', style: 'glow' }], point: 'cnt' },
    ],
  },

  oman_history: {
    subject: 'history',
    title: 'محطات من تاريخ عُمان',
    beats: [
      { say: 'نمشي اليوم في رحلة عبر الزمن في تاريخ عُمان ⏳ كل نقطة على الخط محطة مهمة.', gesture: 'present', emotion: 'excited',
        add: [{ type: 'title', text: 'محطات من تاريخ عُمان ⏳' }, { type: 'timeline', id: 't', slots: 7 }] },
      { say: 'سنة ستمية وثلاثين ميلادي تقريباً: أهل عُمان يدخلون الإسلام طوعاً.', gesture: 'teacher_point',
        add: [{ type: 'event', id: 'e1', in: 't', when: '٦٣٠م', text: 'أهل عُمان يدخلون الإسلام', icon: '🕌' }] },
      { say: 'سنة ١٥٠٧: البرتغاليون يحتلون سواحل عُمان.', gesture: 'explain_hands',
        add: [{ type: 'event', id: 'e2', in: 't', when: '١٥٠٧م', text: 'البرتغاليون يحتلون السواحل', icon: '⛵', color: 'gray' }] },
      { say: 'سنة ١٦٢٤: قيام دولة اليعاربة، اللي وحّدت عُمان.', gesture: 'point',
        add: [{ type: 'event', id: 'e3', in: 't', when: '١٦٢٤م', text: 'قيام دولة اليعاربة', icon: '🏰' }] },
      { say: 'وسنة ١٦٥٠: طرد البرتغاليين من مسقط 💪', ask: 'كم سنة بقوا البرتغاليون من ١٥٠٧ لين ١٦٥٠؟ 🤔', gesture: 'proud', emotion: 'proud',
        add: [{ type: 'event', id: 'e4', in: 't', when: '١٦٥٠م', text: 'طرد البرتغاليين من مسقط', icon: '⚔️', color: 'green' }] },
      { say: 'مية وثلاث وأربعين سنة! وسنة ١٧٤٤: قيام دولة البوسعيد.', gesture: 'count_fingers',
        add: [{ type: 'event', id: 'e5', in: 't', when: '١٧٤٤م', text: 'قيام دولة البوسعيد', icon: '👑' }] },
      { say: 'سنة ١٩٧٠: بداية النهضة المباركة، وسنة ٢٠٢٠: النهضة المتجددة 🇴🇲', gesture: 'celebrate', emotion: 'proud',
        add: [{ type: 'event', id: 'e6', in: 't', when: '١٩٧٠م', text: 'بداية النهضة المباركة', icon: '🌅', color: 'red' },
          { type: 'event', id: 'e7', in: 't', when: '٢٠٢٠م', text: 'النهضة المتجددة', icon: '🇴🇲', color: 'red' }], point: 'e7' },
    ],
  },

  english_fruits: {
    subject: 'english',
    title: 'Fruits — الفواكه',
    beats: [
      { say: 'Hello class! اليوم نتعلم أسماء الفواكه بالإنجليزي 🍎', gesture: 'wave', emotion: 'happy',
        add: [{ type: 'title', text: 'Fruits — الفواكه 🍉' }] },
      { say: 'Apple: تفاحة. Banana: موزة.', gesture: 'teacher_point',
        add: [{ type: 'card', id: 'f1', text: 'apple', sub: 'تفاحة', icon: '🍎', color: 'red' }, { type: 'card', id: 'f2', text: 'banana', sub: 'موزة', icon: '🍌', color: 'gold' }] },
      { say: 'Orange: برتقالة. Grapes: عنب.', gesture: 'explain_hands',
        add: [{ type: 'card', id: 'f3', text: 'orange', sub: 'برتقالة', icon: '🍊', color: 'orange' }, { type: 'card', id: 'f4', text: 'grapes', sub: 'عنب', icon: '🍇', color: 'purple' }] },
      { say: 'Mango: مانجو. Watermelon: بطيخ 🍉', gesture: 'point',
        add: [{ type: 'card', id: 'f5', text: 'mango', sub: 'مانجو', icon: '🥭', color: 'gold' }, { type: 'card', id: 'f6', text: 'watermelon', sub: 'بطيخ', icon: '🍉', color: 'green' }] },
      { say: 'Apple! Very good 👏', ask: 'What is this? 🍎 وش اسمها بالإنجليزي؟', gesture: 'thumbs_up', emotion: 'excited', mark: [{ id: 'f1', style: 'circle' }], point: 'f1' },
      { say: 'And this? Grapes! 👏 Well done, class!', gesture: 'celebrate', emotion: 'proud', mark: [{ id: 'f4', style: 'check' }], point: 'f4' },
    ],
  },
};

export const LESSON_KEYS = Object.keys(LESSONS);

/** A built-in lesson as a stage script. */
export function lessonScript(key) {
  const l = LESSONS[key];
  return l ? { title: l.title, subject: l.subject, beats: l.beats } : null;
}
