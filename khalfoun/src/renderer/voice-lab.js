// «اختبار الأصوات»: the teacher hears the same Omani maths sentence in every voice he has a key
// for, labelled أ / ب / ج only (blind, shuffled in main), and taps the one he likes. His choice
// becomes the voice service and voice for every reply. The audio comes from main; no key here.

/** The settings a chosen voice means. */
export function choicePatch(item) {
  if (!item?.provider) return null;
  if (item.provider === 'azure') return { voiceProvider: 'azure', voiceName: item.voice };
  if (item.provider === 'gemini') return { voiceProvider: 'gemini', geminiVoice: item.voice };
  if (item.provider === 'elevenlabs') return { voiceProvider: 'elevenlabs' };
  return null;
}

const ERRORS = { bad_key: 'المفتاح غلط', quota: 'خلص الحد', offline: 'ما فيه نت', timeout: 'تأخر', no_model: 'ما لقيت نموذج الصوت', not_configured: 'ما فيه مفتاح' };

/** What the panel shows for a test result (pure, for tests). */
export function labRows(list) {
  return (list || []).map((c) => ({
    label: c.label,
    ok: Boolean(c.ok && c.audio),
    note: c.ok ? '' : (ERRORS[c.error] || 'ما اشتغل'),
    patch: choicePatch(c),
  }));
}

export class VoiceLab {
  /**
   * @param {{bridge: object, el: HTMLElement, onChoose: (patch: object) => Promise<void>|void, before?: () => void}} d
   */
  constructor(d) {
    this.d = d;
    this.audio = null;
  }

  play(bytes) {
    this.stopSound();
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
    const a = new Audio(url);
    this.audio = a;
    const done = () => URL.revokeObjectURL(url);
    a.onended = done;
    a.play().catch(done);
  }

  stopSound() {
    if (this.audio) { try { this.audio.pause(); } catch { /* gone */ } this.audio = null; }
  }

  async open() {
    const { el, bridge } = this.d;
    if (!bridge.compareVoices) return;
    this.d.before?.();
    el.hidden = false;
    el.replaceChildren(Object.assign(document.createElement('p'), { className: 'fine', textContent: 'أجهّز نفس الجملة بكل صوت عندك مفتاحه… لحظات.' }));
    const r = await bridge.compareVoices().catch(() => null);
    const list = r?.list || [];
    const rows = labRows(list);
    if (!rows.some((x) => x.ok)) {
      el.replaceChildren(Object.assign(document.createElement('p'), { className: 'fine', textContent: list.length ? 'ما قدرت أجهّز ولا صوت الحين. شوف المفاتيح والنت.' : 'حط مفتاح Azure أو Gemini أو ElevenLabs أول (تحت في «السحابة»).' }));
      return;
    }
    const head = Object.assign(document.createElement('p'), { className: 'fine', textContent: 'اسمع كل صوت، واختار اللي يعجبك بأذنك (الأسماء مخفية عشان يكون الحكم عادل).' });
    const items = rows.map((row, i) => {
      const box = document.createElement('div');
      box.className = 'setup-controls voice-lab-row';
      const name = Object.assign(document.createElement('b'), { textContent: `صوت ${row.label}` });
      box.append(name);
      if (!row.ok) { box.append(Object.assign(document.createElement('span'), { className: 'fine', textContent: row.note })); return box; }
      const playBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost', textContent: '▶ اسمع' });
      playBtn.addEventListener('click', () => this.play(list[i].audio));
      const pick = Object.assign(document.createElement('button'), { type: 'button', className: 'small-btn', textContent: 'هذا ✓' });
      pick.addEventListener('click', async () => {
        this.stopSound();
        await this.d.onChoose(row.patch);
        el.replaceChildren(Object.assign(document.createElement('p'), { className: 'fine', textContent: `اخترت صوت ${row.label}. من الحين خلفون يتكلم فيه.` }));
      });
      box.append(playBtn, pick);
      return box;
    });
    el.replaceChildren(head, ...items);
  }
}
