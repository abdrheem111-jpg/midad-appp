// The person's cloud keys (Claude, Azure Speech), kept encrypted with Windows' own
// protection for this user (Electron safeStorage, DPAPI on Windows). The page never
// gets a key back: it only learns whether one is set.

import { AZURE_REGION_RE } from './cloud.js';
import { GeminiKeyRing, MAX_GEMINI_KEYS } from '../core/gemini-keys.js';

/** A Gemini key's shape: old «standard» keys start with AIza; AI Studio now issues «auth» keys starting with AQ. */
export const GEMINI_KEY_RE = /^(?:AIza[0-9A-Za-z_-]{30,60}|AQ\.[0-9A-Za-z_.-]{20,300})$/;

/** 5.2: the shape of a Hugging Face access token. */
export const HF_TOKEN_RE = /^hf_[A-Za-z0-9]{30,60}$/;

export const DEFAULT_CLOUD = {
  claude: '', // encrypted, base64
  gemini: '', // encrypted, base64 (Google AI Studio key, free tier) — key 1
  geminiMore: ['', '', ''], // 5.9: keys 2-4, encrypted, base64
  geminiPaid: [false, false, false, false], // 5.9: keys he marked «مدفوع» (billing on in that project)
  azureKey: '', // encrypted, base64
  azureRegion: '',
  elevenKey: '', // encrypted, base64 (optional voice)
  elevenVoice: '', // encrypted, base64 (the ElevenLabs voice id he chose)
  groq: '', // encrypted, base64 (4.4: Groq's free key, a backup mind)
  deepseek: '', // encrypted, base64 (4.4: his DeepSeek key, a mind for his own work only)
  kimi: '', // encrypted, base64 (4.4: his Kimi key, a mind for his own work only)
  hfToken: '', // encrypted, base64 (5.2: his free Hugging Face read token, used once to download the Audar voice's sound decoder)
  use: { hear: true, brain: true, voice: true },
  usage: { day: '', wakeSeconds: 0, seconds: 0 },
};

/** Free Azure hours are shared by everything: always-on listening may use this much a day. */
// Listening for «يا خلفون» sends only the first 2.5 s of each sentence: 30 minutes is hundreds of checks.
export const WAKE_SECONDS_PER_DAY = 30 * 60;

export class CloudSecrets {
  /**
   * @param {{read: () => Promise<object>, write: (d: object) => Promise<void>}} store
   * @param {{isEncryptionAvailable: () => boolean, encryptString: (s: string) => Buffer, decryptString: (b: Buffer) => string}} safe
   */
  constructor(store, safe, today = () => new Date().toISOString().slice(0, 10)) {
    this.store = store;
    this.safe = safe;
    this.today = today;
    this.data = structuredClone(DEFAULT_CLOUD);
    // 5.9: which key and which Gemini model answers next (the mind, the voice and the hearing share it)
    this.geminiRing = new GeminiKeyRing({ keys: () => this.geminiKeys, models: () => this.geminiModels() });
  }

  /** 5.9: the models to try, his pick first (main sets it from the Gemini mind's list). */
  geminiModels() { return this.geminiModelOrder ? this.geminiModelOrder() : ['gemini-flash-latest']; }

  async load() {
    const d = await this.store.read();
    this.data = { ...structuredClone(DEFAULT_CLOUD), ...(d && typeof d === 'object' ? d : {}) };
    this.data.use = { ...DEFAULT_CLOUD.use, ...(this.data.use || {}) };
    this.data.usage = { ...DEFAULT_CLOUD.usage, ...(this.data.usage || {}) };
    const more = Array.isArray(this.data.geminiMore) ? this.data.geminiMore : [];
    this.data.geminiMore = [0, 1, 2].map((i) => (typeof more[i] === 'string' ? more[i] : ''));
    const paid = Array.isArray(this.data.geminiPaid) ? this.data.geminiPaid : [];
    this.data.geminiPaid = [0, 1, 2, 3].map((i) => paid[i] === true);
    return this;
  }

  save() { return this.store.write(this.data); }

  encrypt(value) {
    if (!value) return '';
    if (!this.safe.isEncryptionAvailable()) throw new Error('encryption_unavailable');
    return this.safe.encryptString(value).toString('base64');
  }

  decrypt(value) {
    if (!value) return '';
    try { return this.safe.decryptString(Buffer.from(value, 'base64')); } catch { return ''; }
  }

  get claudeKey() { return this.decrypt(this.data.claude); }

  /** 5.9: the Gemini key in use now (key 1 unless Google refused it or a paid key took over). */
  get geminiKey() { return this.geminiRing.currentKey(); }

  /** 5.9: true when any Gemini key is set. */
  get hasGemini() { return Boolean(this.data.gemini || this.data.geminiMore.some(Boolean)); }

  /** 5.9: his Gemini keys in slot order, [{key, paid}] (an empty slot keeps its place as ''). */
  get geminiKeys() {
    return [this.data.gemini, ...this.data.geminiMore].slice(0, MAX_GEMINI_KEYS)
      .map((enc, i) => ({ key: this.decrypt(enc), paid: this.data.geminiPaid[i] === true }));
  }

  /** 4.4: the key for a mind reached with his own key (groq, deepseek, kimi), or ''. */
  mindKey(id) { return ['groq', 'deepseek', 'kimi'].includes(id) ? this.decrypt(this.data[id]) : ''; }

  /** The person's Claude key as a brain, or none. The Gemini key is for the voice only (since 4.1). */
  get brain() {
    return this.data.claude ? 'claude' : null;
  }

  /** His ElevenLabs key and voice id, or null. */
  get eleven() {
    const key = this.decrypt(this.data.elevenKey); const voice = this.decrypt(this.data.elevenVoice);
    return key && voice ? { key, voice } : null;
  }

  /** 5.2: his Hugging Face read token, or ''. Only the Audar install uses it (passed in the environment). */
  get hfToken() { return this.decrypt(this.data.hfToken); }

  get azure() {
    const key = this.decrypt(this.data.azureKey);
    return key && this.data.azureRegion ? { key, region: this.data.azureRegion } : null;
  }

  /** What the page may know. */
  status() {
    return {
      claude: Boolean(this.data.claude),
      gemini: this.hasGemini,
      geminiKeys: this.geminiRing.status(), // 5.9: per slot: set, paid, state (never the key)
      brain: this.brain,
      azure: Boolean(this.data.azureKey && this.data.azureRegion),
      azureRegion: this.data.azureRegion,
      eleven: Boolean(this.data.elevenKey && this.data.elevenVoice),
      groq: Boolean(this.data.groq),
      deepseek: Boolean(this.data.deepseek),
      kimi: Boolean(this.data.kimi),
      hf: Boolean(this.data.hfToken),
      use: { ...this.data.use },
      encryption: this.safe.isEncryptionAvailable(),
    };
  }

  /**
   * Applies a change from the settings panel. An empty string removes a key; undefined leaves it.
   * @returns {string|null} an error code, or null
   */
  async update(patch) {
    const p = patch && typeof patch === 'object' ? patch : {};
    if (p.claudeKey !== undefined) {
      const k = String(p.claudeKey).trim();
      if (k && !/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(k)) return 'bad_claude_key';
      this.data.claude = this.encrypt(k);
    }
    // 5.9: geminiKey is key 1; geminiKey2..4 the others (checked first, so a wrong one saves nothing)
    const slots = [['geminiKey', 0], ['geminiKey2', 1], ['geminiKey3', 2], ['geminiKey4', 3]].filter(([f]) => p[f] !== undefined);
    for (const [f] of slots) {
      const k = String(p[f]).trim();
      if (k && !GEMINI_KEY_RE.test(k)) return 'bad_gemini_key';
    }
    for (const [f, i] of slots) {
      const enc = this.encrypt(String(p[f]).trim());
      if (i === 0) this.data.gemini = enc; else this.data.geminiMore[i - 1] = enc;
      if (!enc) this.data.geminiPaid[i] = false;
    }
    if (Array.isArray(p.geminiPaid)) for (let i = 0; i < MAX_GEMINI_KEYS; i += 1) if (typeof p.geminiPaid[i] === 'boolean') this.data.geminiPaid[i] = p.geminiPaid[i];
    if (slots.length || Array.isArray(p.geminiPaid)) this.geminiRing.reset();
    if (p.azureKey !== undefined) {
      const k = String(p.azureKey).trim();
      if (k && !/^[A-Za-z0-9]{20,100}$/.test(k)) return 'bad_azure_key';
      this.data.azureKey = this.encrypt(k);
    }
    if (p.elevenKey !== undefined) {
      const k = String(p.elevenKey).trim();
      if (k && !/^(?:sk_)?[A-Za-z0-9]{24,80}$/.test(k)) return 'bad_eleven_key';
      this.data.elevenKey = this.encrypt(k);
    }
    if (p.elevenVoice !== undefined) {
      const v = String(p.elevenVoice).trim();
      if (v && !/^[A-Za-z0-9]{10,40}$/.test(v)) return 'bad_eleven_voice';
      this.data.elevenVoice = this.encrypt(v);
    }
    for (const [field, id, re] of [
      ['groqKey', 'groq', /^gsk_[A-Za-z0-9]{20,120}$/],
      ['deepseekKey', 'deepseek', /^sk-[A-Za-z0-9]{20,120}$/],
      ['kimiKey', 'kimi', /^sk-[A-Za-z0-9_-]{20,160}$/],
    ]) {
      if (p[field] === undefined) continue;
      const k = String(p[field]).trim();
      if (k && !re.test(k)) return `bad_${id}_key`;
      this.data[id] = this.encrypt(k);
    }
    if (p.hfToken !== undefined) {
      const k = String(p.hfToken).trim();
      if (k && !HF_TOKEN_RE.test(k)) return 'bad_hf_token';
      this.data.hfToken = this.encrypt(k);
    }
    if (p.azureRegion !== undefined) {
      const r = String(p.azureRegion).trim().toLowerCase().replace(/\s+/g, '');
      if (r && !AZURE_REGION_RE.test(r)) return 'bad_region';
      this.data.azureRegion = r;
    }
    if (p.use && typeof p.use === 'object') {
      for (const k of ['hear', 'brain', 'voice']) if (k in p.use) this.data.use[k] = Boolean(p.use[k]);
    }
    await this.save();
    return null;
  }

  /** Counts seconds of audio sent; always-on listening stops using the cloud past its daily share. */
  allowWake(limit = WAKE_SECONDS_PER_DAY) {
    this.rollDay();
    return this.data.usage.wakeSeconds < limit;
  }

  count(seconds, wake) {
    this.rollDay();
    this.data.usage.seconds += seconds;
    if (wake) this.data.usage.wakeSeconds += seconds;
  }

  rollDay() {
    const day = this.today();
    if (this.data.usage.day !== day) this.data.usage = { day, wakeSeconds: 0, seconds: 0 };
  }
}
