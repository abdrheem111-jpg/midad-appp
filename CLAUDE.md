# CLAUDE.md — دليل العمل على «خلفون»

هذا المستودع فيه مشروعان. **العمل كله على «خلفون» داخل مجلد `khalfoun/`.** باقي الملفات في الجذر (index.html و js و css...) تخص تطبيق «مِداد» المستقل، فلا تعدّلها.

## من تكلم
- صاحب المشروع معلّم عُماني. **كلّمه بالعربية وباللهجة العُمانية الخفيفة**، بجمل قصيرة وواضحة، ووصف خطوات عملية. هو ليس مبرمجاً.
- يجرّب خلفون على جهازه (ويندوز)، ويصف الأخطاء بكلامه. مهمتك: تعيد الخطأ، وتفهم سببه، وتصلحه، وتتأكد بنفسك أن الإصلاح يعمل على جهازه، ثم تخبره بالنتيجة بصدق: ما الذي صلح، وما الذي لم تتأكد منه.

## ما هو خلفون
شخصية كرتونية عُمانية تعيش على سطح المكتب (Electron، ويندوز أولاً). نافذة شفافة فوق كل شيء، والنقر يمر من خلالها ما عدا على خلفون ومربعاته.
- **عقله** (`src/core/`): فهم الأوامر باللهجة العُمانية (`intents.js`)، المشاعر، بنك الردود (`templates/ar-om.js`)، الذاكرة، الصلاحيات، الحساب، جدول الحصص، أدوات الصف، فهم النوافذ. كله دون اعتماد على النظام، ومغطّى باختبارات.
- **الواجهة** (`src/renderer/`): رسم الشخصية والحركات، `overlay.js` يربط كل شيء، الصوت والاستماع والإملاء والألعاب.
- **النظام** (`src/main/`): `main.js` (النافذة، الأيقونة، الاختصارات، الـ IPC، سجل التشخيص)، `actions/` (تنفيذ الأوامر: فتح، إغلاق، كتابة، أزرار، PDF، قراءة النص المحدد)، `stt.js` (whisper)، `ocr.js` (قارئ الشاشة في ويندوز)، `chat.js` (Ollama: حوار، مهام، عيون ذكية)، `setup.js` (التنزيل بضغطة زر)، `windows-watcher.js` (النوافذ المفتوحة).
- **مخ Claude (النسخة 2، من اشتراك المعلم):** `src/main/brain/` — `claude-brain.js` (جلسة Claude Agent SDK طويلة، بدون أدوات ملفات أو أوامر، فقط أدوات خلفون والبحث)، `tools.js` (أدوات Claude: look_screen، find_text، click/drag/scroll، type_text، press_keys، open_app، screen_write/draw/mark، office_*، classroom، remember، feel، ask_user)، `eyes.js` (الصورة ↔ الشاشة ↔ النافذة)، `hands.ps1` (الماوس والكيبورد في ويندوز)، `claude-setup.js` (تنزيل برنامج Claude الرسمي من npm بالبصمة)، `index.js` (الربط بـ `claude auth login`). الشخصية في `core/claude-persona.js`، وجهة الصفحة في `renderer/mind-ui.js`. أي أداة تنفّذ شي تمر على `executor.run` (الفحص المزدوج). المخ العادي يبقى احتياطاً.
- **الريموت والأذن:** `core/remote-keys.js` (زر ريموت العرض)، `core/ear-plan.js` + `renderer/ear-ui.js` (تسجيلات تدريب الأذن)، `renderer/ear-model.js` (أذن «يا خلفون» على الجهاز، onnxruntime-web)، `tools/ear/train.py` (التدريب). الأذن المدرّبة في `%APPDATA%\Khalfoun\ear\`.
- **السحابة (اختيارية، بمفاتيح المستخدم):** `src/main/cloud.js` (Azure للسماع `ar-OM` والصوت، Claude للعقل عبر أداة `respond` تعطي أوامر خلفون النصية فقط)، `src/main/secrets.js` (المفاتيح مشفّرة بـ safeStorage، لا تصل للصفحة). المحلي يبقى احتياطاً.
- **خلفون ٣ (3.0):** تطبيق مستقل جنب خلفون ٢ (`app.setName('Khalfoun3')`، appId `om.khalfoun.desktop3`، النسخ من خلفون ٢ في `main/migrate.js`). عقل واحد عبر `main/brain/provider.js`. الطبقة السريعة `core/fast-layer.js`. الرياضيات: `main/math/` (SymPy في Pyodide، worker) + `core/math-input.js` (الفحص الأول) + `core/math-deck.js` + `core/spoken-math.js` + `core/geometry.js`. الأمان: `core/privacy.js`، `core/permissions.js` (`colorOf`, `undoFor`)، `renderer/safety-ui.js`، الطوارئ Ctrl+Alt+End. السماع المتدفق `main/stream-stt.js`. الصف: `core/report.js`، `core/inbox.js` (صندوق الجوال)، `renderer/quiz-board.js`. الذكاء الاستباقي والروتينات والقاموس: `core/proactive.js`، `renderer/memory-panel.js`. الحالات: `core/persona-state.js`. القياسات: `core/latency.js`. الخطة: `khalfoun/docs/ROADMAP.md`.
- **3.1:** ينفذ مباشرة (`askFirst` في الإعدادات يرجّع الأسئلة؛ `decide` و `press_keys` و `windows`). سبورة السؤال `renderer/question-board.js` (+ IPC `screen:region` و `eyes.snap({overlay})`). المكتبة: `renderer/animations-more.js` (تندمج في `ANIMATIONS`)، `renderer/signs.js` + `core/sign-names.js` (لازم يتطابقان)، تأثيرات جديدة في `renderer/effects.js` (`EFFECT_SECONDS`). ذاكرة الحصص `core/lesson-memory.js` + `currentClass` في `core/schedule.js`.
- **3.2:** البث المباشر لاختيار طالب: `renderer/live-pick.js` (شاشة فوق خلفون، حركة `hold_up`)، `core/live-track.js` (تتبع الوجوه والتقريب)، مسارات `/live/start` `/live/frame?t=` `/live/stop` في `main/phone-mic.js` (الإطارات بسر الجلسة، JPEG فقط، ما تنحفظ)، IPC `khalfoun:live-frame`. النطق: `expandShortForms` و `wordAround` في `core/pronounce.js`، `withPauses` في `main/cloud.js`، `renderer/pron-fix.js` (كليك يمين على كلمة في الفقاعة).
- **3.2.1 (أمان):** `core/shell-guard.js` (ممنوع: موجه الأوامر والطرفيات، Win+R/Win+X، الكتابة في نافذة أوامر؛ يُفحص في `actions/index.js` و `platform.openInstalled`). `open_download` بامتدادات `OPENABLE` بس. خادم الجوال: جوال واحد (`pairedIp`)، `endLive()` → 410. صور «look» تنطمس وجوهها (`renderer/face-blur.js`) قبل الإرسال.
- **3.3:** المراجعة في `docs/REVIEW-3.3.md`. الرياضيات بالدرجات (`MODE['deg']` في solver.py، التفاضل بالراديان). `main/storage.js` (نسخ احتياطية يومية، الملف المخرّب ينحفظ جنب). `main/page-trouble.js` (الماوس يرجع لما الصفحة تعلّق). `renderer/frame-rate.js`. `core/lesson-memory.js` (`classOf`). `core/memory.js` (`LEARNED`: اللي ينساه «انسَ»). `core/wake.js` (الاسم أول/آخر الجملة، «خلفان»). إشارات جديدة في `signs.js` + `sign-names.js`.
- **3.4:** الصوت: `main/voice/` (مزوّدات: azure/gemini/elevenlabs، قفل الصوت للرد) + `core/voice-text.js` (`prepareForTTS`) + تشغيل بدون فراغات في `voice-out.js`. الرياضيات بالعربي: `core/math-layout.js` (شجرة وتخطيط، RTL معكوس) + `renderer/math-render.js` (SVG/canvas)، إعدادات `mathDir` و `minusSide`. السبورة: `core/board-model.js`، `core/results-memory.js` (سؤال N، لا تستعمل «س١» للتسمية)، `core/board-intents.js`، `core/step-diff.js`، `renderer/board.js`، أدوات `board_*`/`list_results`/`use_result`. قراءة الشاشة: `core/screen-text.js`، OCR عربي+إنجليزي في `hands.ps1`، باوربوينت `read/show` في `office-host.ps1`، أدوات `read_screen`/`point_at`/`slide` (`slide` أمر جديد: ACTION_RISK + validateAction + executor)، `captureHide`.
- **3.5 (صوتي):** `main/voice/my-voice.js` (مكتبة جمل بصوت المعلم `lib/<key>.wav` + طابور + محرك بايثون بأولوية منخفضة، يشتغل والجهاز فاضي وعلى الشاحن)، `main/voice/my_voice_worker.py` (Chatterbox Multilingual على المعالج، الجمل على stdin فقط، `clean_tail` يقص الهمهمة)، `main/voice/my-voice-setup.ps1` (التركيب في `%LOCALAPPDATA%\Khalfoun3\voice-clone`)، `speakTurn` في `providers.js` (صوت واحد لكل رد، `use_windows`)، `renderer/my-voice-ui.js`، IPC `myvoice:*`، إعدادات `myVoice` و `myVoiceAuto`.
- **3.6:** الرسومات ما تركب فوق بعض: `settle`/`freeSpot`/`focusObject` في `core/board-model.js` (مكان فاضي، عمود «السابق» `thumb`)، `ink.itemsBox` (المعادلات بقياسها الحقيقي)، `board.makeRoom` (+ `keepClear` لخلفون وفقاعته)، أمر `{op:'back'}` في `board-intents.js` («رجّع السابق»)، `board op 'drawn'` يضاف لـ look_screen (Claude ما يشوف رسوماته في الصورة). OCR بصورة BMP (`main/brain/bmp.js`، رجوع لـ PNG لو رفض).
- **3.7:** المجسمات ثلاثية الأبعاد: `core/solid3d.js` (المجسمات، `hiddenEdges`/`drawnEdges`، الشبكة `hingeAngles`/`unfoldMatrices`، `formula`)، `core/solid-intents.js` (`parseSolid`، أوامر المجسم تشتغل بس وهو مفتوح)، `renderer/solid-view.js` (يرسم بس وقت الحركة)، أداة Claude `solid_3d`، نوع `solid` في `board-model` و `board.js`.
- **3.8:** المستوى الإحداثي: `core/transform2d.js` (`apply`/`tween`/`ruleOf`، الانعكاس يعبر المرآة، الدوران حول مركزه، التكبير على أشعته)، `core/plane-intents.js` (`parsePlane`؛ السالب يصير «سالب» قبل `normalize`، والدالة تنقرأ من النص الخام)، `renderer/plane-view.js` (٢د و٣د)، أداة Claude `coordinate_plane`، نوع `plane`، و`board.cards()` يضع البطاقات.
- **3.9:** مكتبة «صوتي» تتعلم جمل أكثر لحالها: `core/voice-corpus.js` (`buildCorpus`: اللي سمعه أول، ثم القوالب، جمل الحصة، الطلاب، الأرقام؛ بنفس شكل الصفحة `prepareForTTS` ثم التقطيع) ويستعمله `myVoiceLibrary` في `main.js`.
- **3.9.1–3.9.2:** `setTalk` في `character.js` يحفظ الفم بس (كان يرسم بدون dt فيصير NaN)؛ `DiagLog.page` يحد أخطاء الصفحة المكررة. الحل في الكتاب نفسه: `on_book` في `coordinate_plane` (`bookGrid`)، `PlaneView.showOnBook`، `bookPlane` في `overlay.js`؛ الصفحة البيضاء (`question_board`) بس لما المعلم يطلب «شل/خذ السؤال».
- **3.10 (3D):** `core/pose3d.js` (`poseToRig`: وضعية 2D → عظام VRM بالراديان، `armAngles` + جدول `ACROSS` للذراع قدّام الجسم؛ `expressionWeights`/`talkVisemes`)، `renderer/character3d.js` (`buildKhalfounBody` الجسم المدمج بأسماء عظام VRM ووضع T، `loadVrm`، نفس واجهة `character.js`)، `renderer/avatar.js` (`createAvatar().use('3d'|'vrm'|'2d')`، يرجع 2D لحاله). three.js مدمج في `renderer/vendor/three-vrm.bundle.js` (لا تستورد 'three' مباشرة: الصفحة بدون import map)؛ بعد تغيير النسخ `npm run build:3d`. الإعداد `avatar`، IPC `avatar:pick`/`avatar:load`. فحوص الواجهة اللي تقرأ SVG تفتح بـ `?avatar=2d`.
- **3.12 (UI Automation):** `KUia` في `hands.ps1` (`ui_list` يرجّع «رقم\tنوع\tاسم\tx,y,w,h\tأعلام» ويحفظ العناصر، `ui_do` بالرقم: invoke/focus/set، يرجع `click:x,y` لو ما فيه نمط → المنفّذ ينقر)، أفعال `ui_list` (none) و `ui_do` (modify، الكتابة تمر على `isShellWindow`)، أدوات `ui_elements`/`ui_press`/`ui_fill` و`parseUiElements` في `tools.js`. فحص حقيقي في `tools/windows-check.mjs` (المفكرة).
- **3.14 (ذاكرة حقيقية):** ملف واحد `khalfoun-memory.json` في userData (`main/memory-db.js`: JsonStore + تشفير اختياري safeStorage، الملف المشفّر اللي ما ينفتح ينحفظ `.locked-*` جنب، النقل مرة وحدة من memory.json وteacher-notes.json بدون لمسها، `tick` كل دقيقة: ملخص الحصة اللي خلصت بـ `endedClasses`، Claude عبر `mind.summarize` وإلا `extractiveSummary`). المنطق في `core/memory-store.js` (حقائق `from`/`to`، `decide` أضف/حدّث/تجاهل، `forget` يمسح صدق، `search` BM25 + cosine بـ RRF، `profile` ≤٧٠٠ حرف مع كل دور عبر `turnContext.profile`)، `core/memory-text.js`، `core/recall.js` (`parseRecall`/`parseRememberCmd`؛ «احفظ/انسَ/امسح» تحتاج «إن» أو «عندك/من ذاكرتك»، و«سجل» مو منها)، `core/lesson-summary.js`. البحث بالمعنى اختياري: `EMBED_MODEL` (multilingual-e5-small، MIT) في `setup.js` + `main/embedder.js` + `core/unigram-tokenizer.js` (onnxruntime-web في main). IPC `memory:*` في `main/memory-ipc.js`، الجسر `bridge.memory`، `renderer/memory-voice.js`، تبويب «اللي يتذكره». أدوات Claude `recall` و`remember({key})`. التصميم `docs/MEMORY-3.14.md`.
- **3.13 (صوت أسرع):** `core/sentence-stream.js` (أحداث `delta` من `claude-brain` تتقطع جمل في `mind-ui.js` وتنقال أول ما تكتمل؛ `take()` للباقي من كتلة `text`)، `core/waiting-phrases.js` (قوالب `voice_wait`، بعد ~700 مللي من سكوت المعلم `t0`، `voiceOut.filler` رد صغير برقم خاص ما يقفل صوت الرد، وينشال لو الرد جهز قبل صوته)، `core/visemes-ar.js` (الحروف → aa/ih/ou/ee/oh والشفايف تسكر، `voiceOut.mouth` → `character.setViseme`)، `FirstAudio` + `first_audio` في `core/latency.js` (السجل). `showBubble(text, mood, long, keep)` تكبّر الفقاعة.
- خلفون ٢ محفوظ عند commit `dc8bf50` (علامة `khalfoun-v2.0.13` محلية).
- التفاصيل والأوامر كلها في `khalfoun/README.md`.

## التشغيل والفحص (من داخل `khalfoun/`)
```
npm install            # أول مرة
npm start              # يشغّل خلفون من الكود (أدوات المطور متاحة هنا)
npm test               # اختبارات العقل والنظام (أكثر من 340 اختبار، يجب أن تنجح كلها)
npm run smoke          # يشغّل التطبيق الحقيقي في وضع الفحص الذاتي
npm run check:windows  # فحوصات ويندوز الحقيقية (النوافذ، فتح البرامج، الصوت، اللصق)
node tools/real-use-check.mjs   # يستخدم خلفون بالكيبورد الحقيقي مثل الشخص (ويندوز)
npm run test:ui        # سيناريوهات الواجهة في متصفح (يحتاج: npm install --no-save playwright@1.49.1 ثم npx playwright install chromium)
npm run dist:win       # يبني ملف التثبيت في khalfoun\dist (يعمل على ويندوز مباشرة)
```
- لا تغلق نسخة خلفون المثبتة عند المستخدم دون أن تخبره؛ لتشغيل نسخة الكود أغلق المثبتة أولاً من أيقونتها (خروج)، لأن التطبيق يسمح بنسخة واحدة فقط.

## أين تجد الأخطاء
- **سجل التشخيص:** `%APPDATA%\Khalfoun3\khalfoun-log.txt` (خلفون ٢: `%APPDATA%\Khalfoun\`) (والجزء الأقدم `.old`). فيه: حالة البدء، كل جملة سمعها وما قرره (`page: heard «...» → situation`)، كل أمر ونتيجته (`action ... → ok / failed: ...`)، نتائج الاستماع، أخطاء الصفحة، وصحة كل فقاعة كلام (كم حرفاً ظهر، سرعة الرسم).
- **الذاكرة والإعدادات:** `%APPDATA%\Khalfoun\memory.json` و `settings.json` (لا تحذفها دون إذن؛ فيها اسم المستخدم وجدوله وطلابه).
- **الاستماع:** برنامج whisper ونماذجه في `%APPDATA%\Khalfoun\voice\`.
- لرؤية ما يحدث أثناء التشغيل من الكود: `npm start` ثم راقب السجل، وأدوات المطور متاحة لأن النسخة غير مغلّفة.

## قواعد مهمة في الكود
- **كل أمر يُفحص مرتين:** في العقل (`core/permissions.js` → `decide`) ثم في النظام (`main/actions/index.js` → `validateAction` + `decide`). أي نوع أمر جديد يحتاج: قيمة في `ACTION_RISK`، وفحص شكل في `validateAction`، وتنفيذ في `createExecutor`.
- **لا شيء مما يقوله الشخص يمر إلى سطر أوامر.** البرامج والمواقع والأزرار من قوائم ثابتة.
- **قوالب الردود:** كل `id` فريد. المتغير `{name}` محجوز لاسم المستخدم (استخدم `{student}` لاسم طالب)، و `{minutes}` ممنوع (استخدم `{duration}`). كل قيمة `a:` (حركة) يجب أن تكون موجودة في `renderer/animations.js`.
- **الفهم:** النص يُوحَّد بـ `normalize` (ة→ه، ى→ي، ئ→ي، ؤ→و، أ/إ/آ→ا) قبل المقارنة؛ اكتب العبارات الجديدة بهذا الشكل. ترتيب الفحوص في `recognizeText` مهم.
- **أضف اختباراً لكل خطأ تصلحه** في `khalfoun/tests/` (وجملة المستخدم الحقيقية إلى `tests/corpus.test.js` إذا كان الخطأ في الفهم).
- الكود والتعليقات بالإنجليزية، والنصوص الظاهرة للمستخدم بالعربية العُمانية.

## سير العمل عند إصلاح خطأ يصفه المستخدم
1. اطلب منه (أو اقرأ بنفسك) السجل، وأعد الخطأ بتشغيل `npm start` أو بفحص صغير.
2. ابحث عن السبب الحقيقي، لا تُخفِ العَرَض.
3. اكتب اختباراً يفشل، ثم أصلحه، ثم شغّل `npm test` و `npm run smoke`، وعلى ويندوز `npm run check:windows` و `node tools/real-use-check.mjs`.
4. جرّب الإصلاح بنفسك في التطبيق الحقيقي، ثم ابنِ نسخة جديدة بـ `npm run dist:win` إذا أراد المستخدم تثبيتها.
5. احفظ العمل على الفرع `claude/omani-cartoon-ai-assistant-f2oxcq` (commit ثم push). GitHub Actions يعيد كل الفحوص على ويندوز ولينكس ويرفع ملف التثبيت.
6. أخبر المستخدم بالعربية: ما الخطأ، وما سببه، وما الذي تغيّر، وكيف يجرّبه.
