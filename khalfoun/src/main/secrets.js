// The person's cloud keys (Claude, Azure Speech), kept encrypted with Windows' own
// protection for this user (Electron safeStorage, DPAPI on Windows). The page never
// gets a key back: it only learns whether one is set.

import { AZURE_REGION_RE } from './cloud.js';
import { AUDAR_KEY_RE } from '../core/audar-cloud.js';

/** 5.2: the shape of a Hugging Face access token. */
export const HF_TOKEN_RE = /^hf_[A-Za-z0-9]{30,60}$/;

export const DEFAULT_CLOUD = {
  claude: '', // encrypted, base64
  gemini: '', // encrypted, base64 (Google AI Studio key, free tier)
  azureKey: '', // encrypted, base64
  azureRegion: '',
  elevenKey: '', // encrypted, base64 (optional voice)
  elevenVoice: '', // encrypted, base64 (the ElevenLabs voice id he chose)
  groq: '', // encrypted, base64 (4.4: Groq's free key, a backup mind)
  deepseek: '', // encrypted, base64 (4.4: his DeepSeek key, a mind for his own work only)
  kimi: '', // encrypted, base64 (4.4: his Kimi key, a mind for his own work only)
  hfToken: '', // encrypted, base64 (5.2: his free Hugging Face read token, used once to download the Audar voice's sound decoder)
  audar: '', // encrypted, base64 (5.17: his Audar key, the cloud voices)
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
  }

  async load() {
    const d = await this.store.read();
    this.data = { ...structuredClone(DEFAULT_CLOUD), ...(d && typeof d === 'object' ? d : {}) };
    this.data.use = { ...DEFAULT_CLOUD.use, ...(this.data.use || {}) };
    this.data.usage = { ...DEFAULT_CLOUD.usage, ...(this.data.usage || {}) };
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

  get geminiKey() { return this.decrypt(this.data.gemini); }

  /** 4.4: the key for a mind reached with his own key (groq, deepseek, kimi), or ''. */
  mindKey(id) { return ['groq', 'deepseek', 'kimi'].includes(id) ? this.decrypt(this.data[id]) : ''; }

  /** The person's Claude key as a brain, or none. The Gemini key is for the voice only (since 4.1). */
  get brain() {
    return this.claudeKey ? 'claude' : null;
  }

  /** His ElevenLabs key and voice id, or null. */
  get eleven() {
    const key = this.decrypt(this.data.elevenKey); const voice = this.decrypt(this.data.elevenVoice);
    return key && voice ? { key, voice } : null;
  }

  /** 5.2: his Hugging Face read token, or ''. Only the Audar install uses it (passed in the environment). */
  get hfToken() { return this.decrypt(this.data.hfToken); }

  /** 5.17: his Audar key (the cloud voices), or ''. */
  get audarKey() { return this.decrypt(this.data.audar); }

  get azure() {
    const key = this.decrypt(this.data.azureKey);
    return key && this.data.azureRegion ? { key, region: this.data.azureRegion } : null;
  }

  /** What the page may know. (A key this Windows user cannot open, from another PC or profile, is not «set».) */
  status() {
    return {
      claude: Boolean(this.claudeKey),
      gemini: Boolean(this.geminiKey),
      brain: this.brain,
      azure: Boolean(this.azure),
      azureRegion: this.data.azureRegion,
      eleven: Boolean(this.eleven),
      groq: Boolean(this.mindKey('groq')),
      deepseek: Boolean(this.mindKey('deepseek')),
      kimi: Boolean(this.mindKey('kimi')),
      hf: Boolean(this.hfToken),
      audar: Boolean(this.audarKey),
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
    if (p.geminiKey !== undefined) {
      const k = String(p.geminiKey).trim();
      // Old «standard» keys start with AIza; AI Studio now issues «auth» keys starting with AQ.
      if (k && !/^(?:AIza[0-9A-Za-z_-]{30,60}|AQ\.[0-9A-Za-z_.-]{20,300})$/.test(k)) return 'bad_gemini_key';
      this.data.gemini = this.encrypt(k);
    }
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
    if (p.audarKey !== undefined) {
      const k = String(p.audarKey).trim();
      if (k && !AUDAR_KEY_RE.test(k)) return 'bad_audar_key';
      this.data.audar = this.encrypt(k);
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
    if (Object.values(p).includes('')) await this.store.dropBackups?.(); // a key he removed is not kept in the older copies either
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
