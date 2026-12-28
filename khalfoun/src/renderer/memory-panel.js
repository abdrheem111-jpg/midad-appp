// The teacher looks through what Khalfoun learned and did — and changes or deletes it:
// his notes (words, likes, corrections), the routines, the dialect dictionary, and the log of
// every action Khalfoun took.

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const time = (t) => new Date(t).toLocaleString('ar-OM', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
const KIND = { word: 'كلمة', like: 'يحب', fix: 'تصحيح', fact: 'معلومة' };
const TYPE = { open_app: 'فتح برنامج', open_web: 'فتح موقع', open_file: 'فتح ملف', type_text: 'كتابة', mouse_click: 'نقرة', key_combo: 'أزرار', window_op: 'نافذة', close_app: 'إغلاق برنامج', office_put: 'كتابة في أوفيس', save_sheet: 'حفظ جدول', delete_files: 'حذف', reminder: 'تذكير' };

export class MemoryPanel {
  /** @param {{getData: () => object, setData: (patch: object) => void, bridge: any, onOpen?: Function, onClose?: Function}} d */
  constructor(parent, d) { this.parent = parent; this.d = d; this.root = null; }

  get open() { return Boolean(this.root); }

  async show(tab = 'memory') {
    this.close();
    this.root = el('section', 'memory-panel fx-ui');
    const head = el('div', 'mp-head');
    const tabs = [['memory', '🧠 الذاكرة'], ...(this.d.bridge.learn ? [['learned', '🌱 تعلمها منك']] : []), ...(this.d.bridge.memory ? [['long', '🗂 اللي يتذكره']] : []), ...(this.d.bridge.study ? [['study', '🎓 المذاكرة']] : []), ...(this.d.bridge.books ? [['books', '📚 الكتب']] : []), ['log', '📜 السجل']];
    for (const [id, label] of tabs) {
      const b = el('button', id === tab ? 'on' : '', label); b.type = 'button';
      b.addEventListener('click', () => this.show(id));
      head.append(b);
    }
    const x = el('button', 'mp-x', '✕'); x.type = 'button'; x.addEventListener('click', () => this.close());
    head.append(x);
    this.body = el('div', 'mp-body');
    this.root.append(head, this.body);
    this.parent.append(this.root);
    this.d.onOpen?.();
    if (tab === 'log') await this.renderLog(); else if (tab === 'long') await this.renderLong(); else if (tab === 'books') await this.renderBooks(); else if (tab === 'study') await this.renderStudy(); else if (tab === 'learned') await this.renderLearned(); else await this.renderMemory();
  }

  section(title, rows, empty) {
    this.body.append(el('h4', '', title));
    if (!rows.length) { this.body.append(el('p', 'mp-empty', empty)); return; }
    for (const r of rows) this.body.append(r);
  }

  row(text, onDelete, onEdit) {
    const r = el('div', 'mp-row');
    r.append(el('span', '', text));
    if (onEdit) { const e = el('button', '', '✎'); e.type = 'button'; e.title = 'عدّل'; e.addEventListener('click', () => onEdit(r)); r.append(e); }
    const del = el('button', 'del', '🗑'); del.type = 'button'; del.title = 'احذف';
    del.addEventListener('click', async () => { await onDelete(); r.remove(); });
    r.append(del);
    return r;
  }

  /** ✎: a field in the row itself (Electron has no prompt()): Enter or ✓ saves, Esc leaves it as it was. */
  edit(r, label, value, save) {
    if (r.querySelector('input')) return;
    const words = r.querySelector('span');
    const box = el('input', 'mp-search'); box.type = 'text'; box.dir = 'rtl'; box.value = value; box.title = label; box.setAttribute('aria-label', label);
    const ok = el('button', 'on', '✓'); ok.type = 'button'; ok.title = 'احفظ';
    const done = (keep) => { const v = box.value.trim(); box.remove(); ok.remove(); words.hidden = false; if (keep && v && v !== value) save(v); };
    ok.addEventListener('click', () => done(true));
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); });
    words.hidden = true;
    r.insertBefore(box, words); r.insertBefore(ok, words);
    box.focus(); box.select();
  }

  async renderMemory() {
    const data = this.d.getData();
    const l = (await this.d.bridge.mind?.learned?.().catch(() => null)) || {};
    const notes = Array.isArray(l) ? l : l.notes || [];
    const habits = Array.isArray(l) ? [] : l.habits || [];
    this.section('اللي تعلّمه عنك', notes.map((n) => this.row(`${KIND[n.kind] || n.kind}: ${n.text}`, () => this.d.bridge.mind.forget(n.id))), 'ما تعلّم شي بعد.');
    this.section('عاداتك (يسويها على طول)', habits.map((h) => this.row(`«${h.phrase}» (${Number(h.count || 0).toLocaleString('ar-EG')} مرات)`, () => this.d.bridge.mind.forget(h.id))), 'ما فيه عادات بعد.');
    const routines = Object.entries(data.voiceRoutines || {});
    this.section('الروتينات (قلها باسمها وتتنفذ)', routines.map(([k, r]) => this.row(`«${r.name || k}»: ${(r.steps || []).join(' ← ')}`, () => {
      const all = { ...(this.d.getData().voiceRoutines || {}) }; delete all[k]; this.d.setData({ voiceRoutines: all });
    })), 'ما فيه روتينات. قل «سجل روتين ابدأ الحصة» وبعدها الخطوات، وفي الأخير «خلاص الروتين».');
    const pron = Object.entries(data.pronounce || {});
    this.section('نطق الكلمات (صوته)', pron.map(([w, say]) => this.row(`«${w}» ينقال: ${say}`, () => {
      const all = { ...(this.d.getData().pronounce || {}) }; delete all[w]; this.d.setData({ pronounce: all });
    }, (r) => this.edit(r, `كيف ينقال «${w}»؟ (اكتبه بالتشكيل)`, say, (v) => {
      this.d.setData({ pronounce: { ...(this.d.getData().pronounce || {}), [w]: v.slice(0, 40) } }); this.show('memory');
    }))), 'فاضي. إذا نطق كلمة غلط قول: «انطق الكلمة كذا: …».');
    const dict = Object.entries(data.dictionary || {});
    this.section('قاموس لهجتك', dict.map(([from, to]) => this.row(`«${from}» يعني «${to}»`, () => {
      const all = { ...(this.d.getData().dictionary || {}) }; delete all[from]; this.d.setData({ dictionary: all });
    }, (r) => this.edit(r, `«${from}» يعني:`, to, (v) => {
      this.d.setData({ dictionary: { ...(this.d.getData().dictionary || {}), [from]: v.slice(0, 40) } }); this.show('memory');
    }))), 'فاضي. قل «لما أقول … أقصد …».');
  }

  // ----- 5.13 «يتعلم من استعمالك»: how much he answers by himself, the copy in OneDrive, and every answer (✓ keep it as it is, 🗑)
  async renderLearned() {
    const l = await this.d.bridge.learn.list().catch(() => null); if (!this.root) return;
    this.body.textContent = ''; this.body.dataset.tab = 'learned';
    if (!l) { this.body.append(el('p', 'mp-empty', 'ما قدرت أفتحها الحين.')); return; }
    const n = (x) => Number(x || 0).toLocaleString('ar-EG'); const t = l.totals || {}; const all = (t.self || 0) + (t.claude || 0);
    const info = el('div', 'mp-info');
    info.append(el('span', '', all ? `رديت بروحي ${n(t.self)} مرة من ${n(all)}${t.self && t.claude ? `، وبداية ردي ${n(Math.round(t.selfMs / 100) / 10)} ثانية بدل ${n(Math.round(t.claudeMs / 100) / 10)} مع Claude` : ''}.` : 'كل سؤال تسألني عنه في الحصة أحفظ جوابه، والمرة الجاية أرد بروحي.'));
    const c = l.cloud || {};
    info.append(el('p', 'mp-empty', c.on ? (c.why === 'full' ? '☁️ OneDrive ممتلئ: آخر نسخة ما انحفظت.' : c.at ? '☁️ لها نسخة في OneDrive حقك.' : '☁️ OneDrive موجود، والنسخة تنحفظ أول ما أتعلم شي.') : c.why === 'work_only' ? '☁️ لقيت OneDrive المدرسة بس. سجل في OneDrive بحسابك الشخصي عشان أحفظ نسخة.' : '☁️ ما لقيت OneDrive شغال. افتحه من قائمة ابدأ وسجل بحسابك الشخصي.'));
    this.body.append(info);
    const rows = (l.items || []).map((x) => {
      const r = this.row(`${x.pinned ? '⭐ ' : ''}${x.q}: ${x.drawn ? '🎬 شرح مرسوم' : x.say}${x.state === 'held' ? ' (أتأكد من أرقامه)' : ''}`, () => this.d.bridge.learn.forget(x.id));
      if (!x.pinned) { const ok = el('button', '', '✓'); ok.type = 'button'; ok.title = 'اعتمد هالجواب'; ok.addEventListener('click', async () => { if (await this.d.bridge.learn.approve(x.id)) this.renderLearned(); }); r.insertBefore(ok, r.lastChild); }
      return r;
    });
    this.section('الأجوبة والشروحات', rows, 'ما تعلمت شي بعد.');
  }

  // ----- 5.9 «خلفون يذاكر الدرس قبل الحصة»: pick a PDF (or a lesson of a book already added) and
  // Khalfoon studies it; the studied lessons with their state, the one in use, and delete.
  async renderStudy(note = '', picked = null) {
    const s = this.d.bridge.study;
    const l = await s.list().catch(() => null);
    if (!this.root) return;
    this.body.textContent = '';
    this.body.dataset.tab = 'study';
    if (!l) { this.body.append(el('p', 'mp-empty', 'المذاكرة مو متاحة الحين.')); return; }
    const n = (x) => Number(x || 0).toLocaleString('ar-EG');
    const info = el('div', 'mp-info');
    info.append(el('span', '', 'اختار ملف PDF فيه الدرس (أو درس من كتاب ضايفه)، وخلفون يذاكره قبل الحصة: يحل كل مسألة ويتأكد منها بالحساب، ويجهز كلامه وصوته. في الحصة يرد على اللي ذاكره على طول. وبالصوت: «ذاكر من ملف PDF» أو «ذاكر درس الكسور».'));
    if (l.working) {
      info.append(el('p', 'mp-empty', `⏳ أذاكر الحين: «${l.working}»… (دقيقة أو دقيقتين)`));
      setTimeout(() => { if (this.root && this.body.dataset.tab === 'study') this.renderStudy(); }, 3000);
    } else {
      const pdf = el('button', 'mp-dl', '📄 اختار PDF وخلفون يذاكر منه'); pdf.type = 'button';
      pdf.addEventListener('click', async () => {
        pdf.disabled = true; pdf.textContent = 'اختار الملف… (القراءة تاخذ شوي)';
        const r = await s.pdf().catch(() => null);
        if (!this.root) return;
        if (r?.error === 'cancelled') { this.renderStudy(); return; }
        this.renderStudy(r?.say || (r?.ok ? '' : 'ما قدرت أقرا الملف.'), r?.ok && !r.studying && r.lessons?.length > 1 ? { bookId: r.bookId, title: r.title, lessons: r.lessons } : null);
      });
      info.append(pdf);
    }
    if (note) info.append(el('p', 'mp-empty', note));
    this.body.append(info);
    const study = (o, label) => {
      const b = el('button', '', '🎓 ذاكر'); b.type = 'button'; b.title = `ذاكر ${label}`;
      b.disabled = Boolean(l.working);
      b.addEventListener('click', async () => { b.disabled = true; const r = await s.prepare(o).catch(() => null); this.renderStudy(r?.say || 'ما قدرت أبدا المذاكرة.'); });
      return b;
    };
    const lessonRow = (x) => {
      const r = el('div', 'mp-row');
      r.append(el('span', '', `${x.code ? `${x.code} ` : ''}${x.title}${x.pageFrom ? ` (ص${n(x.pageFrom)})` : ''}`));
      r.append(study({ bookId: x.book, sectionId: x.id, title: x.title }, x.title));
      return r;
    };
    if (picked) this.section(`دروس «${picked.title}»: اختار اللي أذاكره`, picked.lessons.slice(0, 80).map(lessonRow), 'ما لقيت دروس في الملف.');
    // the studied lessons: the one in use, how much of its voice is ready, use it, delete it
    const packs = (l.packs || []).map((p) => {
      const r = this.row(`${p.active && !l.off ? '▶️ ' : ''}${p.title}${p.grade ? ` · ${p.grade}` : ''} — ${n(p.lines)} جملة، ${n(p.solutions)} مسألة (${n(p.verified)} متأكد منها)${p.audio ? ` · الصوت جاهز ${n(p.audio)}` : ' · الصوت يتسجل'}`, () => s.remove(p.id));
      if (!p.active || l.off) {
        const use = el('button', '', '▶'); use.type = 'button'; use.title = 'استخدم هالدرس في الحصة';
        use.addEventListener('click', async () => { await s.use(p.id); this.renderStudy(`تمام، شغّلت مذاكرة «${p.title}».`); });
        r.insertBefore(use, r.lastChild);
      }
      return r;
    });
    this.section('اللي ذاكره', packs, 'ما ذاكر ولا درس بعد.');
    if ((l.packs || []).length) {
      const t = el('button', 'mp-dl', l.off ? '▶ رجّع المذاكرة' : '⏸ بطّل المذاكرة (يجاوب كل شي من المخ)'); t.type = 'button';
      t.addEventListener('click', async () => { await s.off(!l.off); this.renderStudy(); });
      this.body.append(t);
    }
    // the lessons of the books he already added, ready to study with one press
    const books = (l.books || []).filter((b) => !picked || b.id !== picked.bookId);
    for (const b of books.slice(0, 6)) {
      const ls = (l.lessons || []).filter((x) => x.book === b.id);
      if (ls.length) this.section(`📘 ${b.title}`, ls.slice(0, 40).map(lessonRow), '');
      else {
        const r = el('div', 'mp-row');
        r.append(el('span', '', `📘 ${b.title} (الملف كامل)`));
        r.append(study({ bookId: b.id, sectionId: '', title: b.title }, b.title));
        this.body.append(r);
      }
    }
  }

  // ----- 3.14: the long memory: what he remembers (facts with their history, lessons), searchable;
  // each row can be edited, pinned (always told to Claude) or deleted for real.
  // 5.4 «مكتبة الكتب»: the teacher adds his textbooks and PDFs; they are read on his PC once, and
  // Khalfoon explains from them (Claude's book_lookup tool gets the lesson's card and passages).
  async renderBooks(note = '') {
    const b = this.d.bridge.books;
    const l = await b.list().catch(() => null);
    if (!this.root) return;
    this.body.textContent = '';
    if (!l) { this.body.append(el('p', 'mp-empty', 'مكتبة الكتب مو متاحة الحين.')); return; }
    const n = (x) => Number(x || 0).toLocaleString('ar-EG');
    const info = el('div', 'mp-info');
    info.append(el('span', '', 'ضيف كتاب الطالب أو أي ملف PDF، وخلفون يقرأه على جهازك مرة وحدة ويرتّبه دروس. بعدها لما تقول «اشرح الدرس ٢-١» أو «وش يقول الكتاب عن …» يشرح من الكتاب نفسه.'));
    const p = l.progress || {};
    const STEP = { pages: 'يقرأ الصفحات', cards: 'الذكاء المحلي يلخّص الدروس', 'cards-quick': 'يرتّب الدروس', meaning: 'يجهّز البحث بالمعنى' };
    if (p.busy) {
      info.append(el('p', 'mp-empty', `⏳ ${p.title || ''}: ${STEP[p.step] || 'يشتغل'} ${p.total ? `${n(p.done)} من ${n(p.total)}` : ''}`));
      setTimeout(() => { if (this.root && this.body.dataset.tab === 'books') this.renderBooks(); }, 1200);
    } else {
      const add = el('button', 'mp-dl', '➕ ضيف كتاب PDF'); add.type = 'button';
      add.addEventListener('click', async () => {
        add.disabled = true; add.textContent = 'اختار الملف…';
        const poll = setInterval(() => { if (this.root && this.body.dataset.tab === 'books') this.renderBooks(); }, 1500);
        const r = await b.add({}).catch((e) => ({ ok: false, error: String(e?.message || e) }));
        clearInterval(poll);
        const PDF_ERR = (e) => (/password/i.test(e) ? 'الكتاب عليه كلمة سر. افتحه عندك واحفظ نسخة بدون كلمة سر، وأضفها.' : /invalid pdf|structure|corrupt/i.test(e) ? 'الملف خربان وما ينفتح. نزّله مرة ثانية وجرّب.' : null);
        const ERR = { cancelled: '', busy: 'فيه كتاب ثاني ينقرا الحين.', too_big: 'الملف كبير وايد (أكثر من ٢٠٠ ميجا).', scanned_no_ocr: 'الكتاب صور بدون نص، وقارئ الصور العربي في ويندوز مو مركّب. ركّب اللغة العربية في ويندوز (الإعدادات ← الوقت واللغة) وجرّب مرة ثانية.', no_text: 'ما لقيت نص في الملف.' };
        const msg = r?.ok ? `✓ ${r.title}: ${n(r.pages)} صفحة، ${n(r.lessons)} درس${r.ocrPages ? `، ${n(r.ocrPages)} صفحة انقرت من الصور` : ''}${r.emptyPages ? `، ${n(r.emptyPages)} صفحة ما انقرت` : ''}${r.cards ? `، ${n(r.cards)} ملخص بالذكاء المحلي` : ''}.` : (ERR[r?.error] ?? PDF_ERR(r?.error || '') ?? `ما زبط: ${r?.error || ''}`);
        if (this.root) { this.body.dataset.tab = 'books'; this.renderBooks(msg); }
      });
      info.append(add);
    }
    if (note) info.append(el('p', 'mp-empty', note));
    this.body.dataset.tab = 'books';
    this.body.append(info);
    const rows = (l.books || []).map((k) => {
      const r = this.row(`📘 ${k.title}${k.grade ? ` · ${k.grade}` : ''} — ${n(k.pages)} صفحة، ${n(k.lessons)} درس${k.cards ? ` · ملخصات بالذكاء المحلي ${n(k.cards)}` : ''}`, () => b.remove(k.id));
      if (!k.cards && !p.busy) {
        const up = el('button', '', '✨'); up.type = 'button'; up.title = 'لخّص الدروس بالذكاء المحلي (Gemma على جهازك، لازم يكون منزّل من إعدادات العقل)';
        up.addEventListener('click', async () => { up.disabled = true; const r2 = await b.improve(k.id).catch(() => null); this.renderBooks(r2?.ok ? `✓ ${n(r2.cards)} ملخص جديد.` : 'الذكاء المحلي مو منزّل أو ما رد. نزّله من إعدادات العقل وجرّب.'); });
        r.insertBefore(up, r.lastChild);
      }
      return r;
    });
    this.section('الكتب', rows, 'ما فيه كتب بعد.');
  }

  async renderLong(query = '') {
    const m = this.d.bridge.memory;
    const l = await m.list().catch(() => null);
    this.body.textContent = '';
    if (!l) { this.body.append(el('p', 'mp-empty', 'الذاكرة الطويلة مو متاحة الحين.')); return; }
    const st = l.status || {}; const model = l.model || {};
    const info = el('div', 'mp-info');
    info.append(el('span', '', `يتذكر ${Number(st.facts || 0).toLocaleString('ar-EG')} معلومة و ${Number(st.episodes || 0).toLocaleString('ar-EG')} حصة · البحث: ${st.model ? 'بالكلمات والمعنى' : 'بالكلمات'}`));
    if (!st.model && !model.ready) {
      const dl = el('button', 'mp-dl', model.busy ? 'ينزّل…' : `نزّل البحث بالمعنى (~${Number(model.mb || 135).toLocaleString('ar-EG')} MB)`); dl.type = 'button';
      dl.title = 'نموذج صغير يشتغل على جهازك (multilingual-e5-small، رخصة MIT): يلقى الكلام بمعناه مو بس بحروفه.';
      dl.addEventListener('click', async () => {
        dl.disabled = true; dl.textContent = 'ينزّل…';
        const r = await m.downloadModel().catch(() => null);
        dl.textContent = r?.ok ? 'جاهز ✓' : `ما زبط${r?.text ? `: ${r.text}` : ''}`;
        if (!r?.ok) dl.disabled = false;
      });
      info.append(dl);
    }
    const lock = el('label', 'mp-lock'); const box = document.createElement('input'); box.type = 'checkbox'; box.checked = Boolean(st.encrypt); box.disabled = !st.encryptAvailable && !st.encrypt;
    box.addEventListener('change', async () => { const ok = await m.encrypt(box.checked).catch(() => false); if (!ok) box.checked = !box.checked; });
    lock.append(box, el('span', '', st.encryptAvailable ? ' اقفل الذاكرة بتشفير ويندوز (ما تنفتح إلا من حسابك)' : ' التشفير مو متاح في هالجهاز'));
    info.append(lock);
    if (st.locked) info.append(el('p', 'mp-empty', 'ذاكرة مشفّرة من جهاز أو حساب ثاني ما انفتحت؛ محفوظة جنب بدون ما تنمسح.'));
    const search = document.createElement('input'); search.type = 'search'; search.className = 'mp-search'; search.placeholder = 'دوّر في ذاكرته… (مثلاً: العاشر، الواجب)'; search.value = query;
    search.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.renderLong(search.value.trim()); });
    this.body.append(info, search);
    const day = (t) => new Date(t).toLocaleDateString('ar-OM', { day: 'numeric', month: 'short' });
    const factRow = (f) => this.longRow(`${f.pinned ? '📌 ' : ''}${f.text}${f.to !== null && f.to !== undefined ? ` (قديمة: لين ${day(f.to)})` : ''}`, f, f.to !== null && f.to !== undefined, query);
    const epRow = (e) => this.longRow(`${e.pinned ? '📌 ' : ''}${day(e.start)}${e.cls ? ` · ${e.cls}` : ''}: ${e.summary || e.topics.join('، ')}`, e, false, query);
    if (query) {
      const hits = await m.search({ query, limit: 20, history: true }).catch(() => []);
      this.section(`نتائج «${query}»`, hits.map((h) => (h.type === 'episode' ? epRow(h.item) : factRow(h.item))), 'ما لقيت شي.');
      return;
    }
    this.section('اللي قلته له', l.facts.map(factRow), 'ما قلت له شي بعد. قل «تذكر إن …».');
    this.section('الحصص اللي يتذكرها', l.episodes.slice(0, 60).map(epRow), 'ما فيه حصص محفوظة بعد. بعد كل حصة في الجدول يكتب ملخصها لحاله.');
  }

  longRow(text, item, old, query) {
    const m = this.d.bridge.memory;
    const r = this.row(text, () => { if (Number.isFinite(item.start)) this.d.dropLesson?.(item.start); return m.remove(item.id); }, (row) => this.edit(row, 'عدّلها:', item.text ?? item.summary ?? '', (v) => m.edit(item.id, v).then(() => this.renderLong(query))));
    if (old) r.classList.add('old');
    const pin = el('button', item.pinned ? 'on' : '', '📌'); pin.type = 'button'; pin.title = item.pinned ? 'شيل التثبيت' : 'ثبّتها (تنقال لـClaude كل مرة)';
    pin.addEventListener('click', () => m.pin(item.id, !item.pinned).then(() => this.renderLong(query)));
    r.insertBefore(pin, r.querySelector('button'));
    return r;
  }

  async renderLog() {
    const list = (await this.d.bridge.actions?.recent?.().catch(() => [])) || [];
    this.section('آخر اللي سواه خلفون', list.map((a) => {
      const r = el('div', `mp-row ${a.ok ? '' : 'bad'}`);
      r.append(el('span', '', `${time(a.at)} — ${TYPE[a.type] || a.type}${a.what ? `: ${a.what}` : ''} ${a.ok ? '✓' : `✗ ${a.error}`}`));
      return r;
    }), 'ما سوّى شي بعد.');
  }

  close() {
    if (!this.root) return;
    this.root.remove(); this.root = null;
    this.d.onClose?.();
  }
}
