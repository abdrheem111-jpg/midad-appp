// «صوتي» in settings: record the teacher's voice, install the engine, and watch the library grow.
// The engine and the library live in main (main/voice/my-voice.js); this is only the panel.

import { downsample, encodeWav } from './wav.js';

/** What the teacher reads for the recording (Omani classroom speech, numbers and maths). */
export const MY_VOICE_PARAGRAPH = 'هلا والله يا شباب، صباح الخير. اليوم بنتعلم كيف نحل المعادلات خطوة خطوة. خذوا هذي المعادلة: اثنين س زائد ثلاثة يساوي أحد عشر. أول شي نطرح ثلاثة من الطرفين، فتصير اثنين س يساوي ثمانية. بعدين نقسم على اثنين، والجواب س يساوي أربعة. أحسنتوا! ممتاز يا أحمد، كمل يا سالم. ركزوا معي شوي، وخلونا نشوف السؤال الثاني.';
export const RECORD_SECONDS = 35;

const STEP_NAMES = { start: 'يبدأ', python: 'يركّب بايثون', packages: 'ينزّل الأدوات (كم جيجا)', model: 'ينزّل نموذج الصوت', done: 'خلص' };
const WHY = { battery: 'ينتظر الشاحن', busy: 'ينتظر لين يكون الجهاز فاضي', manual: 'بالزر بس', off: '' };
const ERRORS = { too_short: 'التسجيل قصير، سجّل ٣٥ ثانية كاملة.', silent: 'ما سمعت صوت، تأكد من المايك.', not_wav: 'الملف مب تسجيل صوت.', too_long: 'التسجيل طويل.', missing: 'ما لقيت التسجيل الأول في التنزيلات.' };

const n = (x) => Number(x || 0).toLocaleString('ar-EG');

/** The words the panel shows for a status from main. */
export function statusText(st) {
  if (!st) return 'صوتي يشتغل في برنامج خلفون على ويندوز.';
  if (st.install && !st.install.done) return `جاري تركيب محرك صوتك: ${STEP_NAMES[st.install.step] || '…'}… خلّ الجهاز شغّال.`;
  if (st.install?.error) return 'ما كمل التركيب. جرّب مرة ثانية والإنترنت شغّال.';
  if (!st.installed) return 'محرك صوتك مب مركّب على هالجهاز.';
  if (!st.recorded) return 'سجّل صوتك أول (٣٥ ثانية).';
  const parts = [`مكتبة صوتك: ${n(st.library)} جملة جاهزة`];
  if (st.queued) parts.push(`${n(st.queued)} تنتظر`);
  let s = `${parts.join('، ')}.`;
  if (st.making) s += ` يجهّز الحين: «${st.making}»`;
  else if (st.queued && !st.working && st.allowed && !st.allowed.run && WHY[st.allowed.why]) s += ` (${WHY[st.allowed.why]})`;
  if (st.error && !st.making) s += ` ⚠️ ${st.error}`;
  return s;
}

export class MyVoicePanel {
  /**
   * @param {{bridge: object, el: (id: string) => HTMLElement|null, say: (t: string) => void, onChange?: () => void,
   *   getUserMedia?: Function, AudioContext?: any, MediaRecorder?: any, setTimeout?: Function}} d
   */
  constructor(d) {
    this.d = d;
    this.api = d.bridge?.myVoice || null;
    this.status = null;
    this.timer = null;
    this.recording = false;
    const on = (id, f) => d.el(id)?.addEventListener('click', f);
    on('myvoice-install', () => this.install());
    on('myvoice-import', () => this.importFound());
    on('myvoice-rec', () => this.record());
    on('myvoice-play', () => this.playReference());
    on('myvoice-build', () => this.build());
    d.el('myvoice-on')?.addEventListener('change', (e) => this.save({ myVoice: e.target.checked }));
    d.el('myvoice-auto')?.addEventListener('change', (e) => this.save({ myVoiceAuto: e.target.checked }));
  }

  async save(patch) {
    await this.d.bridge.updateSettings?.(patch).catch(() => null);
    await this.refresh();
    this.d.onChange?.();
  }

  /** Shows the panel and keeps it fresh while settings are open. */
  async show() {
    const row = this.d.el('myvoice-row');
    if (row) row.hidden = !this.api;
    if (!this.api) return;
    await this.refresh();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.refresh(), 5000);
  }

  hide() { clearInterval(this.timer); this.timer = null; }

  async refresh() {
    if (!this.api) return null;
    this.status = await this.api.status().catch(() => null);
    this.render();
    return this.status;
  }

  render() {
    const st = this.status; const el = this.d.el;
    const set = (id, f) => { const e = el(id); if (e) f(e); };
    set('myvoice-status', (e) => { e.textContent = this.recording ? 'أسجّل… اقرأ الفقرة بصوتك العادي.' : statusText(st); });
    const installing = Boolean(st?.install && !st.install.done);
    set('myvoice-install', (e) => { e.hidden = !st || st.installed || installing; });
    set('myvoice-import', (e) => { e.hidden = !st?.found || st.recorded; });
    set('myvoice-rec', (e) => { e.hidden = !st?.installed; e.disabled = this.recording; e.textContent = st?.recorded ? '🎙️ سجّل من جديد' : `🎙️ سجّل صوتي (${n(RECORD_SECONDS)} ثانية)`; });
    set('myvoice-play', (e) => { e.hidden = !st?.recorded; });
    set('myvoice-build', (e) => { e.hidden = !(st?.installed && st.recorded); e.disabled = Boolean(st?.forced && st.working); });
    set('myvoice-on', (e) => { e.checked = Boolean(st?.on); e.disabled = !(st?.installed && st.recorded); });
    set('myvoice-auto', (e) => { e.checked = st?.auto !== false; });
    set('myvoice-text', (e) => { e.hidden = !(this.recording || (st?.installed && !st.recorded)); e.textContent = MY_VOICE_PARAGRAPH; });
  }

  async install() {
    const r = await this.api.install().catch(() => null);
    if (r?.status) { this.status = r.status; this.render(); }
    this.d.say(r?.ok ? 'بدأ تركيب محرك صوتك. ممكن ياخذ نص ساعة، وتقدر تكمل شغلك.' : 'ما قدرت أبدأ التركيب.');
  }

  async importFound() {
    const r = await this.api.importFound().catch(() => null);
    if (r?.status) { this.status = r.status; this.render(); }
    this.d.say(r?.ok ? `أخذت تسجيلك (${n(Math.round(r.seconds))} ثانية) 👍` : (ERRORS[r?.error] || 'ما قدرت آخذ التسجيل.'));
    this.d.onChange?.();
  }

  /** Records RECORD_SECONDS of his voice, as clean as the microphone gives it, and hands it to main. */
  async record() {
    if (this.recording) return;
    const gum = this.d.getUserMedia || ((c) => navigator.mediaDevices.getUserMedia(c));
    const Rec = this.d.MediaRecorder || globalThis.MediaRecorder;
    const Ctx = this.d.AudioContext || globalThis.AudioContext;
    let stream;
    try { stream = await gum({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: false } }); } catch { this.d.say('ما قدرت أفتح المايك.'); return; }
    this.recording = true; this.render();
    try {
      const chunks = [];
      const rec = new Rec(stream);
      rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      const stopped = new Promise((res) => { rec.onstop = res; });
      rec.start();
      await new Promise((res) => (this.d.setTimeout || setTimeout)(res, RECORD_SECONDS * 1000));
      rec.stop();
      await stopped;
      const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
      const ctx = new Ctx();
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      ctx.close?.();
      const wav = encodeWav(downsample(buf.getChannelData(0), buf.sampleRate, 24000), Math.min(24000, buf.sampleRate));
      const r = await this.api.record(wav);
      if (r?.status) this.status = r.status;
      this.d.say(r?.ok ? 'سجّلت صوتك 👍 بجهّز مكتبتك والجهاز فاضي، أو اضغط «جهّز المكتبة الحين».' : (ERRORS[r?.error] || 'ما ضبط التسجيل، جرّب مرة ثانية.'));
    } catch {
      this.d.say('ما ضبط التسجيل، جرّب مرة ثانية.');
    } finally {
      for (const t of stream.getTracks?.() || []) t.stop();
      this.recording = false; this.render();
      this.d.onChange?.();
    }
  }

  async playReference() {
    const bytes = await this.api.reference().catch(() => null);
    if (!bytes?.length) return;
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
    const a = new Audio(url);
    a.onended = () => URL.revokeObjectURL(url);
    a.play().catch(() => {});
  }

  async build() {
    const r = await this.api.build().catch(() => null);
    if (r?.status) { this.status = r.status; this.render(); }
    this.d.say(r?.ok ? `بدأت أجهّز مكتبة صوتك (${n(r.status?.queued)} جملة). الجملة تاخذ حوالي دقيقة، والجهاز يقدر يشتغل عادي.` : 'ما قدرت أبدأ.');
  }
}
