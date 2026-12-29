// Khalfoun 4.0 «ملف الاعتماد»: what Khalfoun keeps on the teacher's PC, what leaves it and where,
// and which third-party parts and models it uses, in one place. The documents in docs/approval/
// are written from this file by tools/approval-docs.mjs, and the tests check that every data file
// and every outside address in the app's code is listed here, so the record cannot quietly fall
// behind the program. It is a working record for the school and its legal adviser, not a legal
// opinion.

/** Files Khalfoun writes in its own folder (%APPDATA%\Khalfoun3). */
export const DATA_FILES = Object.freeze([
  { file: 'settings.json', holds: 'إعدادات البرنامج', students: false },
  { file: 'cloud.json', holds: 'إعدادات الخدمات السحابية (المفاتيح نفسها مشفرة بنظام ويندوز)', students: false },
  { file: 'memory.json', holds: 'كشف أسماء الصف والحضور والنجوم والجدول، والدروس الأخيرة، وأوامر المعلم الأخيرة وإعدادات الصفحة', students: true },
  { file: 'khalfoun-memory.json', holds: 'الذاكرة الطويلة: اللي قال المعلم «تذكره»، وملخص كل حصة ومن شارك فيها وجمل من كلام المعلم فيها (تنقفل بتشفير ويندوز لو اختار)', students: true },
  { file: 'teacher-notes.json', holds: 'ملاحظات العقل عن المعلم وصفه، والأوامر اللي يكررها', students: 'ممكن' },
  { file: 'khalfoon-learned.json', holds: 'اللي تعلمه خلفون من الاستعمال (٥.١٣): أجوبة الدروس، طرق الشرح اللي نفعت، أسلوب المعلم وكلماته (بدون أسماء طلاب ولا درجات)', students: false },
  { file: 'class-book.json', holds: 'سجل الصفوف: أسماء الطلاب وملاحظاتهم، التقويم المدرسي، العبارات المعتمدة', students: true },
  { file: 'lesson-state.json', holds: 'الدرس الحالي ووين وصل', students: false },
  { file: 'notebook.json', holds: 'دفتر الملاحظات والبطاقات', students: 'ممكن' },
  { file: 'reminders.json', holds: 'التذكيرات', students: 'ممكن' },
  { file: 'organize-journal.json', holds: 'سجل نقل الملفات لترتيب التحميلات (للتراجع)', students: false },
  { file: 'metrics.json', holds: 'أزمنة الاستجابة للتشخيص', students: false },
  { file: 'migrated-from-khalfoun2.json', holds: 'علامة إن بيانات خلفون ٢ انتقلت', students: false },
  { file: 'crash-at.json', holds: 'وقت آخر توقف مفاجئ', students: false },
  { file: 'phone-cert.json', holds: 'شهادة الاتصال المحلي مع جوال المعلم', students: false },
  { file: 'voice-print.json', holds: 'بصمة صوت المعلم (أرقام فقط، بدون تسجيل)', students: false, biometric: true },
  { file: 'queue.json', holds: 'طابور تسجيلات صوت المعلم (مجلد my-voice)', students: false, biometric: true },
  { file: 'results.json', holds: 'نتائج مقارنة السماع (مجلد ear-bench)', students: false },
  { file: 'ear.json', holds: 'إعداد أذن «يا خلفون»', students: false },
  { file: 'selftest.json', holds: 'فحص أذن «يا خلفون» عند التشغيل', students: false },
  { file: 'model.json', holds: 'معلومات نموذج منزّل (الاسم، النسخة، الرخصة)', students: false },
  { file: 'tokenizer.json', holds: 'ملف من نموذج الذاكرة المنزّل', students: false },
  { file: 'tts.json', holds: 'ملف من نموذج الصوت المحلي المنزّل', students: false },
  { file: 'khalfoun.json', holds: 'نسخة برنامج ChatGPT المنزّل وبصمته', students: false },
  { file: 'motions.json', holds: 'فهرس مكتبة الحركات المستوردة (أسماء الحركات وكلمات البحث)', students: false },
  { file: 'voice-phrases.json', holds: 'الجمل اللي يقولها خلفون كثير وكم مرة قالها (٥.٧ «ذاكرة الكلام»، يمكن فيها اسم طالب في مدح)', students: true },
  { file: 'codex-package.json', holds: 'ملف من برنامج ChatGPT المنزّل (Codex)', students: false },
  { file: 'khalfoun-log.txt', holds: 'سجل التشخيص: الجمل اللي سمعها خلفون واللي سواه وأي خطأ (نص عادي، ممكن فيه أسماء)، آخر ميجا تقريبًا مع `khalfoun-log.txt.old`. ما ينرسل لأحد، و«انسَ كل شي» يمسحه', students: true },
  { file: 'Local Storage', holds: 'آخر ٤٠ نتيجة في «اختبار القراءة»: اسم الطالب والكلمات الصحيحة والسرعة (زر المسح في نافذة القراءة نفسها)', students: true },
  { file: 'study-state.json', holds: 'أي درس مذاكَر شغال الحين، وهل المذاكرة موقفة (٥.٩ «خلفون يذاكر الدرس»)', students: false },
]);

/** Folders with recordings or pictures. */
export const DATA_FOLDERS = Object.freeze([
  { folder: 'my-voice', holds: 'تسجيلات قصيرة لصوت المعلم يسجلها بنفسه', biometric: true },
  { folder: 'voice-print', holds: 'نموذج بصمة الصوت (CAM++) وبصمة المعلم', biometric: true },
  { folder: 'wake-data', holds: 'تسجيلات «يا خلفون» لتدريب الأذن', biometric: false },
  { folder: 'ear-bench', holds: '٦٠ جملة يسجلها المعلم لمقارنة محركات السماع', biometric: false },
  { folder: 'ear-room', holds: 'نموذج سماع أصوات الصف (ضحك، تصفيق) بدون تسجيل', biometric: false },
  { folder: 'motions', holds: 'حركات الجسم اللي استوردها المعلم (BVH/VRMA) بعد تحويلها لجسم خلفون', biometric: false },
  { folder: 'study', holds: 'الدروس اللي ذاكرها خلفون قبل الحصة: الشرح والأمثلة والحلول وجمل الرد (بدون أسماء طلاب)', biometric: false },
  { folder: 'voice-cache', holds: 'جمل خلفون المنطوقة المحفوظة مؤقتًا', biometric: false },
  { folder: 'claude-work', holds: 'مجلد عمل Claude المؤقت', biometric: false },
  { folder: '%USERPROFILE%\\.claude\\projects', holds: 'نسخة يحتفظ فيها برنامج Claude نفسه من كلام المعلم معه وصور الشاشة والأوراق (عادةً ٣٠ يوم). «انسَ كل شي» يمسح اللي يخص خلفون منها', biometric: false },
  { folder: 'chrome-ear', holds: 'ملف كروم منفصل يسمع به خلفون (بدون حساب المعلم)', biometric: false },
  { folder: 'edge-voice', holds: 'ملف Edge منفصل يتكلم به خلفون (بدون حساب المعلم)', biometric: false },
  { folder: 'books', holds: 'الكتب وملفات PDF اللي ضافها المعلم ونصها', biometric: false },
  { folder: 'codex-work', holds: 'مجلد عمل ChatGPT المؤقت (المحادثة ما تنحفظ)', biometric: false },
  { folder: 'codex-home', holds: 'دخول المعلم لحساب ChatGPT في برنامج Codex', biometric: false },
  { folder: 'ear', holds: 'أذن «يا خلفون» اللي تدربت على صوت المعلم', biometric: true },
  { folder: 'avatar', holds: 'شخصية 3D اختارها المعلم من ملفه', biometric: false },
  { folder: 'audar-voice', holds: 'عيّنة صوت خلفون الآلي لصوت Audar', biometric: false },
  { folder: 'claude · codex · voice · memory-model · local-mind', holds: 'برامج ونماذج منزّلة، بدون بيانات', biometric: false },
  { folder: 'Pictures\\خلفون', holds: 'صور الشاشة اللي طلبها المعلم', biometric: false },
  { folder: 'Documents\\خلفون', holds: 'الملفات اللي يصنعها خلفون للمعلم (أوراق عمل، تقارير)', biometric: false },
]);

/** Everything that can leave the PC, when, and what protects it. */
export const OUTBOUND = Object.freeze([
  { host: 'api.anthropic.com', who: 'Anthropic (Claude)', country: 'خارج عمان (الولايات المتحدة)', what: 'جملة المعلم وكشف أسماء صفه، صورة الشاشة ونصها، أسماء أزرار النافذة اللي قدامه لما يأمر بشي على الجهاز (مو المحادثات ولا البريد)، ملخص الذاكرة، ملخص كل حصة ومن شارك فيها، وصور الأوراق والصفحات اللي يصورها من جواله للتصحيح أو التحضير، ونص الملاحظة في الدفتر لما يضغط زر ذكي', when: 'لما المعلم يختار عقل Claude ويربط حسابه', guard: 'أسماء الطلاب تروح مثل ما هي، إلا إذا شغّل المعلم «إخفاء أسماء الطلاب عن العقل» (مطفي من البداية): ساعتها تطلع «طالب ١، طالب ٢» وتنمسح من صورة الشاشة، والاسم المكتوب على ورقة مصورة يبقى فيها؛ نوافذ الكاميرا والمكالمات تتغطى؛ نص الشاشة معلّم أنه بيانات مب أوامر' },
  { host: 'chatgpt.com · auth.openai.com', who: 'OpenAI (ChatGPT)', country: 'خارج عمان (الولايات المتحدة)', what: 'جملة المعلم وكشف أسماء صفه، صورة الشاشة لما يحتاجها، ملخص الذاكرة', when: 'لما المعلم يربط اشتراكه في ChatGPT ويكون Claude مب متاح أو يختار ChatGPT', guard: 'نفس جملة Claude بالضبط (إخفاء الأسماء لو المعلم شغّله)؛ البرنامج بدون أوامر نظام ولا متصفح، أدوات خلفون بس' },
  { host: 'api.groq.com', who: 'Groq', country: 'خارج عمان (الولايات المتحدة)', what: 'جملة المعلم وأسماء صفه (إلا إذا أخفاها) وشخصية خلفون المختصرة وأسماء أدواته اليومية، ونتيجة الأداة (نص الشاشة لما يقراه)', when: 'بس لو المعلم حط مفتاح Groq، ولما Claude وChatGPT ما يقدرون يردون أو يختاره بالاسم', guard: 'المفتاح مشفر على الجهاز؛ ١٥ أداة يومية بس؛ نص الشاشة معلّم أنه بيانات مب أوامر' },
  { host: 'api.deepseek.com · api.moonshot.ai', who: 'DeepSeek · Moonshot (Kimi)', country: 'خارج عمان (الصين)', what: 'جملة المعلم وأسماء صفه (إلا إذا أخفاها) وشخصية خلفون المختصرة، ونتيجة الأداة', when: 'بس لما المعلم يحط مفتاحه ويختار العقل بالاسم لشغله هو', guard: 'ما يدخل الترتيب التلقائي أبدًا؛ ممنوع ووضع الطلاب شغال، فصوت الطالب ما يوصله' },
  { host: 'متصفح Google Chrome على الجهاز', who: 'Google (تحويل الكلام لنص في كروم)', country: 'خارج عمان', what: 'صوت المعلم وهو يكلم خلفون. ولما نداء «يا خلفون» بدون زر شغال: أول كلمات كل جملة تنقال قريب من المايك، يدور فيها اسمه (ممكن يكون صوت طالب)', when: 'من ٥.١٢ هو السمع من البداية لو كروم موجود و«يسمعني بالإنترنت» شغال؛ والنداء بدون زر بس بعد ما يوافق المعلم', guard: 'بدون حساب ولا مفتاح؛ ملف كروم منفصل عن متصفح المعلم؛ خلفون ما يحفظ الصوت؛ يتطفى من «يسمعني بالإنترنت»، وWhisper على الجهاز بديل' },
  { host: 'stt/tts.speech.microsoft.com (Azure)', who: 'Microsoft Azure Speech', country: 'حسب المنطقة اللي يختارها المعلم', what: 'صوت المعلم للتحويل لنص، وصوت الطالب في «اختبار القراءة»، ونص خلفون للنطق', when: 'بس لو المعلم حط مفتاح Azure', guard: 'صوت الطالب ما يروح في وضع الأطفال ولا لما «يسمعني بالإنترنت» مطفي؛ المفتاح مشفر على الجهاز؛ Whisper المحلي بديل بدون إنترنت' },
  { host: 'generativelanguage.googleapis.com', who: 'Google Gemini', country: 'خارج عمان', what: 'صوت المعلم للتحويل لنص، وصوت الطالب في «اختبار القراءة» لما ما فيه Azure، ونص خلفون للنطق؛ ومن ٥.٦ كعقل: جملة المعلم وأسماء صفه (إلا إذا أخفاها) وسياق الحصة وشخصية خلفون وأدواته كلها، وصورة الشاشة لما يحتاجها، ونتيجة الأدوات (المجاني: Google ممكن تستخدمها لتحسين خدماتها)', when: 'بس لو المعلم حط مفتاح Gemini؛ العقل لما Claude وChatGPT ما يقدرون يردون أو يختاره بالاسم. في وضع الأطفال ما يروح له شي، وصوت الطالب ما يروح له ولا لما «يسمعني بالإنترنت» مطفي', guard: 'اختياري؛ المفتاح مشفر على الجهاز؛ يقدر يطفّي العقل من الإعدادات ويبقى الصوت؛ إخفاء أسماء الطلاب يشمله؛ نص الشاشة معلّم أنه بيانات مب أوامر' },
  { host: 'متصفح Microsoft Edge على الجهاز', who: 'Microsoft (أصوات Edge الطبيعية)', country: 'خارج عمان', what: 'نص اللي يقوله خلفون للنطق (٥.١٧)، ولا يروح صوت المعلم ولا الصف. لو في الجملة اسم طالب (مدح مثلًا) يروح معها', when: 'لما يكون صوت خلفون «عبدالله أونلاين» وفيه إنترنت (من ٥.١٢ هذا صوته من البداية)', guard: 'بدون حساب ولا مفتاح؛ Edge نفسه يرسل النص مشفّر، ومايكروسوفت تقول إنها تحذف النص والصوت بعد التحويل؛ ملف Edge منفصل عن متصفح المعلم؛ «صوته اللي قبل» في الإعدادات بديل ما يطلع منه شي' },
  { host: 'api.audarai.com', who: 'AudarAI (أصوات Audar)', country: 'خارج عمان', what: 'نص اللي يقوله خلفون للنطق (٥.١٧)، ومرة وحدة عيّنة ١٠ ثواني من صوت خلفون الآلي نفسه؛ ولا يروح صوت المعلم ولا الصف', when: 'بس لو المعلم حط مفتاحه واختار صوت Audar', guard: 'اختياري؛ شروط الخدمة تقول ما تدرّب نماذجها على محتوى العميل تلقائياً؛ رصيد تجربة مجاني، وإذا خلص يكمل خلفون بصوت عبدالله' },
  { host: 'api.elevenlabs.io', who: 'ElevenLabs', country: 'خارج عمان', what: 'نص خلفون للنطق', when: 'بس لو المعلم حط مفتاحه', guard: 'اختياري' },
  { host: 'مجلد OneDrive الشخصي للمعلم (Windows يرفعه)', who: 'Microsoft (OneDrive)', country: 'خارج عمان', what: 'اللي تعلمه خلفون (٥.١٣): أجوبة الدروس وطرق الشرح وأسلوب المعلم وأوامره. ولا اسم طالب ولا درجة ولا صوت ولا صورة شاشة', when: 'لما يتعلم شي جديد، وبس لو OneDrive الشخصي شغال على الجهاز', guard: 'ملف واحد لكل جهاز في مجلد Khalfoun، المعلم يفتحه ويمسحه، و«انس كل شي» يفضيه. حساب المدرسة ما ينستخدم' },
  { host: 'console.groq.com · aistudio.google.com · portal.azure.com · elevenlabs.io · account.audarai.com · platform.deepseek.com · platform.moonshot.ai · console.anthropic.com', who: 'صفحات المفاتيح الرسمية (٤.٨ «جيب المفتاح»)', country: 'خارج عمان', what: 'لا شي من بيانات المعلم: المتصفح يفتح صفحة الخدمة والمعلم يسجّل دخوله بنفسه', when: 'بس لما المعلم يضغط «🔑 جيب المفتاح»', guard: 'خلفون يفتح الصفحة بس؛ يلقط من الحافظة المفتاح اللي شكله شكل مفتاح تلك الخدمة فقط، ولمدة ٤ دقايق، ويحفظه مشفّر' },
  { host: 'github.com', who: 'GitHub', country: 'خارج عمان', what: 'لا شي من بيانات المعلم: تنزيل التحديثات والنماذج فقط', when: 'فحص التحديث وتنزيل النماذج', guard: 'الملفات المنزلة يتحقق من بصمتها (sha256)' },
  { host: 'huggingface.co', who: 'Hugging Face', country: 'خارج عمان', what: 'لا شي: تنزيل نماذج فقط (منها عقل الحاسوب Gemma 4 وصوت Audar التجريبي؛ مفتاح Hugging Face المجاني يروح مع تنزيل Audar بس)', when: 'لما المعلم يضغط تنزيل نموذج أو «نزّل العقل اللي على الجهاز»', guard: 'النماذج نسخة مثبتة وبصمتها (sha256) تتحقق قبل الاستخدام، إلا نموذج معنى الذاكرة (e5): آخر نسخة وبصمتها من الموقع نفسه، ومكتبات صوت Audar التجريبي بدون نسخة مثبتة؛ العقل المحلي يشتغل على الحاسوب وكلام الصف ما يطلع' },
  { host: 'registry.npmjs.org', who: 'npm', country: 'خارج عمان', what: 'لا شي: تنزيل برنامج Claude وبرنامج ChatGPT (Codex)', when: 'تثبيت عقل Claude أو ChatGPT', guard: 'نسخة مثبتة' },
  { host: 'download.pytorch.org', who: 'PyTorch', country: 'خارج عمان', what: 'لا شي: تنزيل أدوات تدريب الصوت', when: 'لما المعلم يشغل تدريب صوته', guard: 'اختياري' },
  { host: 'abetlen.github.io · pypi.org', who: 'llama-cpp-python · PyPI', country: 'خارج عمان', what: 'لا شي: تنزيل مكتبات صوت Audar التجريبي', when: 'بس لما المعلم يضغط «ركّب صوت Audar»', guard: 'اختياري؛ المكتبات تنحط في مجلد خاص بالمستخدم' },
  { host: 'translate.google.com · www.almaany.com · web.whatsapp.com · mail.google.com · www.geogebra.org · www.google.com · www.youtube.com', who: 'مواقع يفتحها خلفون في المتصفح بطلب المعلم', country: 'خارج عمان', what: 'ما يكتبه المعلم في البحث', when: 'بطلب المعلم', guard: 'خلفون يفتح الموقع بس؛ المعلم يشوف الصفحة' },
  { host: 'الشبكة المحلية (جوال المعلم)', who: 'جوال المعلم نفسه', country: 'داخل المدرسة', what: 'الصوت والأوامر والصور والملاحظات (ومنها نتيجة التصحيح) بين الجوال والحاسوب. وبعدها الصوت يروح لخدمة السمع، وصور الأوراق للعقل، مثل فوق', when: 'لما يربط الجوال', guard: 'اتصال مشفر بشهادة محلية؛ أول جوال يمسح الرمز هو المربوط، وغيره ينرفض حتى لو صوّر الرمز' },
]);

/** Models and files that are not npm packages: shipped in assets/ or downloaded on a button press. */
export const MODELS = Object.freeze([
  { name: 'openWakeWord (melspectrogram, embedding)', where: 'مع البرنامج', license: 'CC BY-NC-SA 4.0 (النماذج المدربة)', nc: true },
  { name: 'YuNet face detection', where: 'مع البرنامج', license: 'MIT' },
  { name: 'Silero VAD v5', where: 'مع البرنامج', license: 'MIT' },
  { name: 'SymPy 1.13.3 · mpmath 1.3.0', where: 'مع البرنامج', license: 'BSD-3-Clause' },
  { name: 'Tajawal font', where: 'مع البرنامج', license: 'SIL Open Font License 1.1' },
  { name: 'whisper.cpp + Whisper model', where: 'تنزيل', license: 'MIT' },
  { name: 'multilingual-e5-small', where: 'تنزيل', license: 'MIT' },
  { name: 'CED tiny (أصوات الصف)', where: 'تنزيل', license: 'Apache-2.0' },
  { name: 'CAM++ (بصمة الصوت)', where: 'تنزيل', license: 'Apache-2.0' },
  { name: 'Supertonic 3 (الصوت المحلي)', where: 'تنزيل', license: 'ملف LICENSE داخل الأرشيف: يحتاج مراجعة', review: true },
  { name: 'Audar-TTS-V1-Flash (صوت Audar الخليجي، تجربة)', where: 'تنزيل', license: 'AudarAI Open License v1.0 (مجاني وتجاري)' },
  { name: 'عيّنة صوت خلفون (assets/voice/khalfoon.wav، صوته الآلي من Supertonic، مب صوت شخص)', where: 'مع البرنامج', license: 'من نموذج Supertonic 3 (نفس مراجعته)', review: true },
  { name: 'NeuCodec (مفكك صوت Audar)', where: 'تنزيل', license: 'Apache-2.0 (يحتاج موافقة المعلم على شروط الصفحة في Hugging Face)' },
  { name: 'w2v-bert-2.0 (مع NeuCodec)', where: 'تنزيل', license: 'MIT' },
]);

const row = (cells) => `| ${cells.map((c) => String(c ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;

/** docs/approval/processing-record.md */
export function processingRecordMd() {
  const yes = (v) => (v === true ? 'نعم' : v === false ? 'لا' : v);
  return [
    '# سجل معالجة البيانات في خلفون',
    '',
    '> هذا الملف مكتوب آليًا من `src/core/approval-record.js` (شغّل `node tools/approval-docs.mjs`). الفحوص تتأكد إن كل ملف بيانات وكل عنوان خارجي في كود خلفون مذكور هنا.',
    '> **يحتاج مراجعة من المدرسة ومستشار قانوني قبل الاعتماد.**',
    '',
    '## الملفات على جهاز المعلم',
    '',
    'كلها في مجلد `%APPDATA%\\Khalfoun3` على جهاز المعلم، نص عادي غير مشفر (إلا المفاتيح، والذاكرة الطويلة لو قفلها)، وما تطلع منه إلا كما في الجدول الثالث. جنب أغلبها نسخ احتياطية لآخر سبعة أيام شغل (`.bak`).',
    '',
    '«انسَ كل شي» في الإعدادات يمسح اللي تعلمه عن المعلم: الذاكرة الطويلة وملاحظات العقل والأوامر المتعلمة وسجل التشخيص، ونسخها الاحتياطية. ويبقى: كشف الطلاب والحضور والنجوم والجدول، سجل الصفوف، الدفتر، الكتب، نتائج القراءة، والإعدادات. مسح الكل: [مسؤول حماية البيانات](dpo.md).',
    '',
    row(['الملف', 'فيه', 'بيانات طلاب', 'بيانات حيوية (صوت)']),
    row(['---', '---', '---', '---']),
    ...DATA_FILES.map((f) => row([`\`${f.file}\``, f.holds, yes(f.students), f.biometric ? 'نعم' : 'لا'])),
    '',
    '## المجلدات',
    '',
    row(['المجلد', 'فيه', 'بيانات حيوية (صوت)']),
    row(['---', '---', '---']),
    ...DATA_FOLDERS.map((f) => row([`\`${f.folder}\``, f.holds, f.biometric ? 'نعم' : 'لا'])),
    '',
    '## اللي يطلع من الجهاز',
    '',
    row(['إلى', 'الجهة', 'الدولة', 'ايش يطلع', 'متى', 'الحماية']),
    row(['---', '---', '---', '---', '---', '---']),
    ...OUTBOUND.map((o) => row([`\`${o.host}\``, o.who, o.country, o.what, o.when, o.guard || '—'])),
    '',
  ].join('\n');
}

/**
 * docs/approval/licenses.md, from package-lock.json (production packages only) and MODELS.
 * @param {{packages: Record<string, {license?: string, dev?: boolean, devOptional?: boolean, optional?: boolean, version?: string}>}} lock
 */
export function licensesMd(lock) {
  const pkgs = Object.entries(lock?.packages || {})
    .filter(([k, v]) => k.startsWith('node_modules/') && !v.dev && !v.devOptional)
    .map(([k, v]) => ({ name: k.slice(k.lastIndexOf('node_modules/') + 13), version: v.version || '', license: v.license || '' }))
    .filter((p, i, all) => all.findIndex((q) => q.name === p.name && q.version === p.version) === i)
    .sort((a, b) => a.name.localeCompare(b.name));
  const counts = {};
  for (const p of pkgs) counts[p.license || 'غير معروف'] = (counts[p.license || 'غير معروف'] || 0) + 1;
  const note = (l) => (/NC/.test(l) ? 'غير تجاري' : /^SEE|LICENSE/.test(l) ? 'يحتاج مراجعة' : /GPL/.test(l) && !/ OR /.test(l) ? 'GPL' : '');
  return [
    '# الرخص',
    '',
    '> مكتوب آليًا من `package-lock.json` و `src/core/approval-record.js`. **يحتاج مراجعة قانونية.**',
    '> خلفون مجاني الحين. أي شي مكتوب جنبه «غير تجاري» يمنع بيع خلفون أو التعاقد عليه بمقابل إلى أن ينبدل.',
    '',
    '## النماذج والملفات',
    '',
    row(['الاسم', 'وين', 'الرخصة', 'ملاحظة']),
    row(['---', '---', '---', '---']),
    ...MODELS.map((m) => row([m.name, m.where, m.license, m.nc ? 'غير تجاري' : m.review ? 'يحتاج مراجعة' : ''])),
    '',
    `## حزم البرنامج (${pkgs.length})`,
    '',
    Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([l, n]) => `- ${l}: ${n}`).join('\n'),
    '',
    row(['الحزمة', 'النسخة', 'الرخصة', 'ملاحظة']),
    row(['---', '---', '---', '---']),
    ...pkgs.map((p) => row([p.name, p.version, p.license, note(p.license)])),
    '',
  ].join('\n');
}
