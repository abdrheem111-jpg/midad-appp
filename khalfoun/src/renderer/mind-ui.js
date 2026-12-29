// The page side of the Claude mind: sends what the teacher says to Claude, shows and speaks
// what Claude says (each piece as it comes), plays Khalfoun's feelings, draws on the screen
// where Claude decided, asks the teacher yes/no questions, runs the ready classroom features
// and keeps what Claude chose to remember.

import { isClassQuestion } from '../core/spontaneous.js';
import { calmFeeling, calmText, allowEffect } from '../core/serious-guard.js';
import { restoreNames } from '../core/screen-state.js';
import { quickReaction } from '../core/quick-react.js';
import { normalize } from '../core/arabic.js';
import { isStop } from '../core/mind-route.js';
import { splitFeeling } from '../core/claude-persona.js';
import { stripTashkeel } from '../core/speech-text.js';
import { createSentenceStream } from '../core/sentence-stream.js';
import { extractBodyTags } from '../core/gesture-cues.js';
import { extractActs } from '../core/acts.js';
import { waitDelay } from '../core/waiting-phrases.js';
import { spokenReaction, narrationFor, shouldNarrate } from '../core/spoken-react.js';
import { commandKind } from '../core/turn-gate.js';
import { dropRawErrors, looksLikeRawError } from '../core/mind-rules.js';

const squash = (t) => String(t || '').replace(/\[[a-z]+\]\s*/gi, ' ').replace(/\s+/g, ' ').trim();
// 5.3: letters and digits only: the final answer (markdown, links and emoji taken out) still matches what was streamed
const bare = (t) => squash(t).replace(/https?:\/\/\S+/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

/** Claude's feelings → Khalfoun's face and body. */
export const FEELING_LOOK = {
  happy: ['happy', 'happy'], excited: ['excited', 'excited'], proud: ['proud', 'proud'], thinking: ['focused', 'think'],
  curious: ['curious', 'look_around'], focused: ['focused', 'cast'], surprised: ['amazed', 'amazed'], shy: ['shy', 'shy'],
  sad: ['sad', 'sad'], sorry: ['shy', 'facepalm'], laughing: ['happy', 'laugh'], calm: ['calm', null], love: ['grateful', 'heart'],
  tired: ['sleepy', 'yawn'],
};

const YES = new Set(['نعم', 'ايه', 'اي', 'ايوه', 'اكيد', 'تمام', 'اوكي', 'موافق', 'سوها', 'سويها', 'يلا', 'طيب', 'ok', 'yes', 'نعم سوها', 'ايه سوها', 'اوكي سوها', 'ايوا']);
const NO = new Set(['لا', 'لاء', 'لا لا', 'خلاص لا', 'لا تسوي', 'لا تسويها', 'وقف', 'الغي', 'لا شكرا', 'no', 'بلاش', 'لا خلها']);

// the review: a yes, perhaps said twice, then at most the step itself («ارسلها»، «اضغط الزر»)
const HEAD = '(?:نعم|ايه|اي|ايوه|ايوا|اكيد|تمام|اوكي|موافق|طيب|يلا|ok|yes)';
const ONLY_YES = new RegExp(`^${HEAD}(?: ${HEAD}){0,2}(?: (?:سوها|سويها|سوه|توكل|(?:اضغط|ارسل|احذف|اعتمد|نفذ)(?:ه|ها| عليه| عليها| الزر| الايميل| الرساله| الملف)?))?(?: الحين| عادي| لو سمحت)?$`);

/**
 * His answer to a yes/no question. A yes is a short sentence that is nothing but a yes («نعم»,
 * «اي ارسلها»): «أي واحد يعرف الجواب؟» and «تمام يا شباب…» are for the class, and a risky press
 * must never take them for one. Any «لا…» is a no (a no is safe).
 */
export function yesNo(text) {
  const t = normalize(String(text || '')).replace(/[^\p{L}\p{N} ]/gu, '').replace(/(?:^| )(?:يا )?خلفون(?= |$)/g, ' ').replace(/ +/g, ' ').trim();
  if (NO.has(t) || /^(?:لا|لاء|بلاش)(?: |$)/.test(t)) return 'no';
  if (/[؟?]/.test(String(text))) return null;
  return YES.has(t) || ONLY_YES.test(t) ? 'yes' : null;
}

/** Sentences that stop Claude at once, without asking it (5.3: one list, in core/mind-route.js). */
export { isStop };

export class MindClient {
  /**
   * @param {object} d page helpers: bridge, brain, ink, character, animator, sounds, voiceOut,
   *   showBubble(text, mood, long), handle(reply), localHear(text) (the classic engine, quiet), note()
   */
  constructor(d) {
    this.d = d;
    this.info = { installed: false, loggedIn: false, on: false };
    this.busy = false;
    this.explained = false; // the last failure was told to him in words (the classic engine then keeps «ما فهمت» to itself)
    this.toldAt = {};
    this.saidOpen = [];
    this.question = null; // { id, ask } while a yes/no question waits
    this.speech = [];
    this.spoken = '';
    this.mood = 'calm';
    this.live = '';
    // 3.13: Claude's reply is cut into sentences as it streams (core/sentence-stream.js)
    this.stream = createSentenceStream({ firstClause: 30 }); // 3.32: the first piece is cut sooner
    this.blockShown = '';
    this.lastWait = null;
    // 5.3 one answer at a time: each sentence has its own turn number (Claude's events carry it
    // back), a sentence that comes while one is answered waits for it, and a stopped turn is dead:
    // nothing it still sends is said, shown or done.
    this.turnSeq = 0;
    this.turnId = 0;
    this.cancelGen = 0;
    this.dead = false;
    this.inFlight = null; // the sentence being answered (the next one waits for it)
    this.cancelWaiters = new Set();
    this.timer = setInterval(() => this.speakNext(), 200);
  }

  // 4.2: on when a mind can think (Claude, or ChatGPT when Claude is not linked)
  get on() { return Boolean(this.info.on && (this.info.ready ?? this.info.loggedIn)); }

  async refresh() {
    try { this.info = (await this.d.bridge.mind?.status()) || this.info; } catch { /* keeps the last */ }
    return this.info;
  }

  // ---------------------------------------------------------------- speaking

  say(text, { long = false, mute = false } = {}) {
    const t = String(text || '').trim();
    if (!t) return;
    // The bubble without tashkeel; the voice with it (Claude writes it for a correct reading).
    const shown = stripTashkeel(t);
    this.d.showBubble(shown, this.mood, long || shown.length > 140);
    if (this.d.voiceOut.enabled && !this.silent && !mute) { this.speech.push(t); this.lastSayAt = Date.now(); }
  }

  /**
   * 5.5: the teacher talked over him or said «خلاص»: the rest of what he was going to say is
   * dropped (it used to come back 200 ms later, over the teacher), and what Claude still writes of
   * this answer is only shown. The work itself goes on.
   * @returns {number} how many waiting pieces were dropped
   */
  hush(why = 'stop') {
    const n = this.speech.length;
    this.speech = [];
    this.hushed = this.busy ? this.turnId : 0;
    this.d.body?.quiet?.(true);
    if (n) this.d.note?.(`voice: ${n} waiting piece(s) dropped (${why})`);
    return n;
  }

  /** @param {boolean} [now] the first sentence of a reply: no waiting for more */
  speakNext(now = false) {
    if (!this.speech.length || this.d.recorderActive?.()) return;
    // The pieces of one turn that came close together are said as one (one request, one tune);
    // a piece that has just come waits a moment for the rest.
    if (!now && this.busy && Date.now() - (this.lastSayAt || 0) < 250) return;
    const next = this.speech.splice(0).join('\n');
    if (this.d.voiceOut.queue) this.d.voiceOut.queue(next);
    else if (!this.d.voiceOut.speaking) this.d.voiceOut.speak(next);
    else this.speech.unshift(next);
  }

  /**
   * 3.13: one streamed sentence: said at once if he is silent, and added to the bubble (the
   * words already shown stay, the new ones type on).
   */
  sayStreamed(piece) {
    // 5.3: a program's raw error streamed as the mind's words («Error: connect ECONNREFUSED…») is never said,
    // nor what the sentence splitter left of it (a bare «0. 0. 1:443») before his next real words
    const kept = dropRawErrors(piece);
    if (looksLikeRawError(piece)) this.rawCut = true;
    if (!kept || (this.rawCut && !/[\u0600-\u06FF]/.test(kept))) return;
    this.rawCut = false;
    const { feeling, text: words } = splitFeeling(this.local(kept));
    if (feeling) this.feel(feeling);
    const t = this.bodyCue(words);
    if (!t) return;
    if (this.saidBefore?.length) { if (bare(t) === this.saidBefore[0]) { this.saidBefore.shift(); return; } this.saidBefore = null; }
    this.saidOpen.push(bare(t));
    // 3.38 وقت الانتظار: a question to the class gets a quiet thinking wait after it is said
    if (isClassQuestion(t)) this.d.onClassQuestion?.(t);
    this.spoken += `${t}\n`;
    this.lastTalkAt = Date.now();
    if (!this.firstNoted && this.askedAt) { this.firstNoted = true; this.d.metric?.('claude_first', Date.now() - this.askedAt); }
    this.d.setStatus?.('speaking');
    const shown = stripTashkeel(t);
    const keep = this.blockShown ? this.blockShown.length + 1 : 0;
    this.blockShown = keep ? `${this.blockShown} ${shown}` : shown;
    this.d.showBubble(this.blockShown, this.mood, this.blockShown.length > 140, keep);
    if (!this.d.voiceOut.enabled || this.silent || this.hushed === this.turnId) return;
    this.speech.push(t);
    this.lastSayAt = Date.now();
    if (!this.d.voiceOut.speaking) this.speakNext(true);
  }

  /** 3.19: [gesture:…] / [look:…] tags go to his body (timed with the voice); the words come back clean. */
  bodyCue(text) {
    const spoken = Boolean(this.d.voiceOut?.enabled) && !this.silent;
    // 3.26: the body layer reads feelings, actions and emojis anywhere in the sentence (core/acts.js)
    if (this.d.body) return this.d.body.sentence(text, { spoken }).trim();
    return extractBodyTags(String(text || '').replace(/\[[a-z]+\]\s*/gi, '')).text.trim();
  }

  /** 3.31: with «hide names» on, Claude knows the students as «طالب N» and Khalfoun says and shows their real names. */
  local(text) {
    const data = this.d.brain?.memory?.data || {};
    const list = data.hideNames === true ? data.classroom?.students || [] : [];
    return restoreNames(calmText(text, Boolean(this.serious())), list);
  }

  /** 3.31 «حارس الجد»: why the moment is serious ('' when it is not), from the page. */
  serious() { try { return this.d.serious?.() || ''; } catch { return ''; } }

  feel(feeling) {
    const calm = calmFeeling(feeling, Boolean(this.serious()));
    // 3.38: a playful line is a joke the room ear listens for a laugh after
    if (calm === 'laughing') this.d.onJoke?.();
    const look = FEELING_LOOK[calm];
    if (!look) return;
    this.mood = look[0];
    this.d.character.setEmotion({ emotion: look[0], intensity: 2 });
    if (look[1]) this.d.animator.play(look[1]);
  }

  // ---------------------------------------------------------------- one sentence

  /**
   * @param {string} text what the teacher said
   * @param {{via?: 'voice'|'typed', session?: boolean}} [opts] session: heard while listening hands-free (may be for the class)
   * @returns {Promise<boolean>} false when Claude could not take it (the classic engine should)
   */
  async ask(text, opts = {}) {
    if (this.question) {
      const a = yesNo(text);
      if (a) { this.answer(a); return true; }
      // 5.3: he moved on without answering: the question is let go (it would hold this sentence back)
      this.answer(null);
    }
    // 5.3: while he works, every stop word stops him («خلاص», «اسكت», «كفاية» too, core/turn-gate.js)
    if (isStop(text) || (this.busy && commandKind(text) === 'stop')) {
      if (this.busy) { this.stopNow(); return true; }
      return false;
    }
    const gen = this.cancelGen;
    const before = this.inFlight;
    let release;
    const mine = new Promise((r) => { release = r; });
    this.inFlight = mine;
    try {
      if (before) {
        this.d.note?.('mind: a sentence waits for the answer before it');
        await before;
        if (gen !== this.cancelGen) return true; // stopped while it waited: never asked
      }
      return await this.askNow(text, opts, gen);
    } finally {
      release();
      if (this.inFlight === mine) this.inFlight = null;
    }
  }

  /**
   * Why the mind did not answer: one short Arabic line, said once in a while. In between it is only
   * shown, and not at all for words that may have been for the class.
   */
  tellWhy(kind, line, opts, { everyMs = 10 * 60000, aloud = true, always = false } = {}) {
    this.explained = true;
    const due = always || !this.toldAt[kind] || Date.now() - this.toldAt[kind] > everyMs;
    if (due) { this.toldAt[kind] = Date.now(); if (aloud) { this.say(line); return; } }
    if (due || !opts.session) this.d.showBubble(line, 'calm', true);
  }

  /** Resolves (as a stopped answer) the moment this turn is cancelled. */
  cancelled() {
    return new Promise((resolve) => this.cancelWaiters.add(resolve));
  }

  async askNow(text, opts, gen) {
    const turn = ++this.turnSeq;
    this.turnId = turn;
    this.dead = false;
    this.busy = true;
    this.explained = false;
    this.saidBefore = null; this.saidOpen = []; // sentences of a broken try, of the block being streamed
    this.spoken = '';
    this.stream.reset();
    this.rawCut = false;
    this.blockShown = '';
    // stream sentence by sentence only when they are spoken (a silent bubble shows whole blocks)
    this.streaming = Boolean(this.d.voiceOut?.enabled) && !opts.silent;
    this.askedAt = Date.now(); this.firstNoted = false;
    this.d.setStatus?.('thinking');
    this.feel('thinking');
    // like a person: an answer at once («أبشر»، «لحظة…»), and a spoken word if the thinking takes a while
    // 3.32: the reaction fits what he asked («خلنا نحسبها سوا…» for a sum, «أبشر» for a command)
    const react = quickReaction(text, { last: this.lastReact });
    this.lastReact = react.line || this.lastReact;
    if (react.line && !opts.silent && !opts.session) this.d.showBubble(react.line, 'focused'); // (heard without his name: it may be for the pupils, so nothing until Claude knows)
    this.d.note?.(`times: reaction (${react.kind}) ${Date.now() - (opts.t0 || this.askedAt)} ms after speech ended`);
    // 3.13: no first sentence ~700 ms after the teacher stopped talking: a short waiting phrase
    // (in his own voice when the library has it; never twice the same in a row)
    const thinking = setTimeout(() => {
      const v = this.d.voiceOut;
      if (turn !== this.turnId || this.hushed === turn || !this.busy || this.spoken || opts.silent || opts.session || opts.via === 'typed' || !v?.enabled || v.speaking) return;
      if (react.kind === 'grief') return;
      // 4.6: the spoken reaction fits what he asked («خلنا نحسبها سوا»), a general one otherwise
      const p = spokenReaction(react.kind, this.lastWait);
      if (!p) return;
      this.lastWait = p;
      if (v.filler ? v.filler(p) : v.speak(p)) { this.lastTalkAt = Date.now(); this.d.note?.(`voice: waiting phrase «${p}»`); }
    }, waitDelay(opts.t0, Date.now()));
    const m = this.d.brain.memory.data;
    // a whispered command (typed on his phone): the answer is shown, not spoken
    this.silent = Boolean(opts.silent);
    this.d.voiceOut?.beginTurn?.();
    const stop = this.cancelled();
    let asked;
    try {
      asked = Promise.resolve(this.d.bridge.mind.ask(text, {
      via: opts.via || 'voice', session: Boolean(opts.session), voice: Boolean(this.d.voiceOut?.enabled) && !this.silent, name: m.name || '', students: m.classroom?.students || [], hideNames: m.hideNames === true, notes: m.claudeNotes || [],
      period: this.d.periodNow?.() || '', lesson: this.d.lessonText?.() || '', humor: Math.min([0, 1, 2].includes(m.humor) ? m.humor : 1, this.d.humorCap?.() ?? 2), ...(this.serious() ? { serious: true } : {}), ...(opts.deixis ? { deixis: String(opts.deixis).slice(0, 400) } : {}), ...(opts.book ? { book: String(opts.book).slice(0, 520) } : {}),
      turn, ...(opts.t0 ? { t0: opts.t0 } : {}),
    }, opts.image || null)).catch((err) => ({ ok: false, error: 'failed', detail: String(err?.message || err) }));
    } catch (err) { asked = Promise.resolve({ ok: false, error: 'failed', detail: String(err?.message || err) }); }
    const res = await Promise.race([asked, stop]);
    clearTimeout(thinking);
    this.cancelWaiters.clear();
    // 5.3: stopped (by «وقف» or a new instruction): whatever comes back now is not said or done
    if (gen !== this.cancelGen || turn !== this.turnId) return true;
    this.d.voiceOut?.endTurn?.();
    this.busy = false;
    this.d.liveExplain?.streamDied?.(); // an explanation he was still writing: nothing more of it comes
    this.stream.reset();
    this.blockShown = '';
    this.d.setStatus?.(res?.ok ? 'idle' : 'confused');
    if (res?.ok && !this.firstNoted) { this.firstNoted = true; this.d.metric?.('claude_first', Date.now() - this.askedAt); }
    this.lastAct = Date.now();
    if (res?.ok) {
      const finalText = extractActs(this.local(String(res.say || ''))).text.trim(); // read as the streamed words were (tags out, the real names in), so the two match
      // The last piece is usually what was already spoken while Claude worked.
      if (finalText && !bare(this.spoken).includes(bare(finalText).slice(0, 40))) this.say(finalText, { mute: this.hushed === turn });
      if (!finalText && !this.spoken) this.d.character.setEmotion({ emotion: 'calm', intensity: 1 });
      // 3.33: what he named («السؤال ٣») is remembered for «اللي قلته قبل شوي»
      try { this.d.heard?.(`${this.spoken}\n${finalText}`); } catch { /* only a hint */ }
      this.d.note?.(`claude answered in ${(res.ms / 1000).toFixed(1)} s`);
      return true;
    }
    this.d.note?.(`claude failed: ${res?.error}${res?.acted ? ' (after acting)' : ''}`);
    if (res?.error === 'stopped') return true;
    // 5.3: a mind that already used the hands is never followed by the classic engine (nothing done twice)
    if (res?.acted) { this.feel('sorry'); this.say(res.say || 'سويت جزء من الشغل وما كملته. شوف وين وصلت، وقل لي أكمل.'); return true; }
    if (res?.error === 'auth') this.info.loggedIn = false;
    // no mind linked, or its program is missing: said once in half an hour, and the classic engine goes on
    if (['auth', 'no_brain', 'no_program'].includes(res?.error)) {
      this.feel('sorry');
      this.tellWhy('auth', res.say || 'كلود مب مربوط الحين. اربطه من الإعدادات، والأوامر السريعة شغّالة عادي.', opts, { everyMs: 30 * 60000 });
      return false;
    }
    if (['off', 'empty', 'forbidden'].includes(res?.error)) return false;
    // his limit or his subscription: said (or only shown: it is not the class's business) once in half an hour
    if (res?.error === 'limit' || res?.error === 'plan') {
      this.feel('tired');
      this.tellWhy(res.error, res.say || 'خلص رصيد كلود لهالفترة. الأوامر السريعة شغّالة عادي.', opts, { everyMs: 30 * 60000, aloud: res.error === 'limit' });
      return false;
    }
    // no answer, no internet, busy, failed: said once in a while, so he knows why the answers got simpler
    this.d.note?.('claude unreachable: the classic engine answers');
    this.tellWhy('slow', res?.say || 'ما وصلني رد من العقل. أكمل معك بالأوامر السريعة.', opts, { always: Boolean(this.spoken) });
    return false; // the classic engine answers
  }

  // ---------------------------------------------------------------- what Claude sends

  /** Live events while Claude works. */
  onEvent(e) {
    if (!e) return;
    // 5.3: words and steps of another turn, or of a stopped one, are dropped
    if (['delta', 'text', 'tool', 'tool_stream', 'compacting', 'restart'].includes(e.type)) {
      if (e.turn !== undefined && e.turn !== this.turnId) return;
      if (this.dead) return;
    }
    if (e.type === 'delta') {
      if (this.busy && this.streaming) for (const piece of this.stream.push(e.text)) this.sayStreamed(piece);
    } else if (e.type === 'text' && this.busy && this.streaming) {
      // the block is complete: only the part not said yet (all of it if it never streamed)
      const rest = this.stream.take(e.text);
      if (rest) this.sayStreamed(rest);
      this.blockShown = ''; this.saidOpen = [];
    } else if (e.type === 'text') {
      // «[happy] هلا والله»: the feeling plays on his face, the words are said.
      const { feeling, text: words } = splitFeeling(this.local(e.text));
      if (feeling) this.feel(feeling);
      const t = this.bodyCue(words);
      if (!t) return;
      this.spoken += `${t}\n`;
      if (!this.firstNoted && this.askedAt) { this.firstNoted = true; this.d.metric?.('claude_first', Date.now() - this.askedAt); }
      this.d.setStatus?.('speaking');
      this.say(t);
    } else if (e.type === 'tool') {
      if (!this.firstNoted && this.askedAt) { this.firstNoted = true; this.d.metric?.('claude_first', Date.now() - this.askedAt); }
      this.d.setStatus?.('acting');
      this.d.onTool?.(e.name, e.input);
      this.narrate(e.name);
      if (['click', 'type_text', 'press_keys', 'drag', 'scroll'].includes(e.name)) this.d.animator.play('point');
      if (e.name === 'look_screen' || e.name === 'find_text') this.d.animator.play('look_around');
    } else if (e.type === 'tool_stream') {
      // 3.17: the stage tool's input as Claude writes it: each beat plays the moment it is complete
      if (e.name === 'stage') this.d.liveExplain?.stageStream(e);
    } else if (e.type === 'restart') {
      // the answer begins again after a cut line: what he already said of it is not said twice
      this.stream.reset();
      this.blockShown = '';
      this.saidBefore = this.saidOpen.splice(0);
    } else if (e.type === 'compacting') {
      if (this.busy) this.d.showBubble('أرتب أفكاري لحظة…', 'focused');
    } else if (e.type === 'login' || e.type === 'install') {
      this.d.onSetup?.(e);
    }
  }

  /** «وقف» or the stop button on the steps: everything he is doing stops at once. */
  stopNow() {
    if (!this.busy) return false;
    this.cancel();
    this.feel('calm'); this.say('وقفت.');
    this.d.handsSteps?.(null);
    return true;
  }

  /**
   * 5.3: the turn is over at once (the page's turn gate, «وقف», a correction): main is told to
   * stop, his voice stops, and nothing the turn still sends is said, shown or done. A sentence
   * waiting behind it is dropped too. Returns true when a turn was being answered.
   */
  cancel() {
    const was = this.busy;
    this.cancelGen += 1;
    this.dead = true;
    this.hushed = 0;
    if (this.question) this.answer(null);
    if (was) { try { this.d.bridge.mind?.stop?.(); } catch { /* main is gone */ } }
    this.busy = false;
    this.d.liveExplain?.streamDied?.();
    this.speech = [];
    this.stream.reset();
    this.blockShown = '';
    this.d.voiceOut?.stop?.();
    this.d.voiceOut?.endTurn?.();
    for (const r of this.cancelWaiters) r({ ok: false, error: 'stopped' });
    this.cancelWaiters.clear();
    if (was) this.d.setStatus?.('idle');
    return was;
  }

  /** 4.6: a few spoken words for what he is doing, when he has been quiet a moment. */
  narrate(toolName) {
    const v = this.d.voiceOut;
    if (!this.busy || this.silent || this.hushed === this.turnId || !this.streaming || !v?.enabled || !v.filler) return false;
    const now = Date.now();
    if (!shouldNarrate({ now, speaking: Boolean(v.speaking), lastTalkAt: Math.max(this.lastTalkAt || 0, this.lastSayAt || 0), lastNarrateAt: this.lastNarrateAt })) return false;
    const line = narrationFor(toolName, this.lastNarrate);
    if (!line || !v.filler(line)) return false;
    this.lastNarrate = line; this.lastNarrateAt = now; this.lastTalkAt = now;
    this.d.note?.(`voice: doing «${line}» (${toolName})`);
    return true;
  }

  /** A tool needs the page: returns the answer to main. */
  async onUi(msg) {
    const { id, kind, payload: p = {} } = msg || {};
    const reply = (result) => this.d.bridge.mind.reply(id, result);
    try {
      switch (kind) {
        case 'feel': this.feel(p.feeling); return reply({ ok: true });
        case 'hands_steps': this.d.handsSteps?.(p); return reply({ ok: true });
        case 'ink': return reply(this.ink(p));
        case 'ask': return this.ask_(id, p.question, reply);
        case 'classroom': return reply(this.classroom(p.command));
        case 'remember': return reply(this.remember(p.fact));
        case 'fx': return reply(this.fx(p));
        case 'pick': this.d.pickWithCamera?.(); return reply({ ok: true });
        case 'note': return reply({ ok: Boolean(await this.d.toInbox?.({ kind: 'note', title: String(p.title || '').slice(0, 80), body: String(p.body || '').slice(0, 2000), actions: [{ id: 'dismiss', label: 'تمام', main: true }] })) }); // 3.40 for the teacher only
        case 'grade': return reply({ ok: Boolean(await this.d.toInbox?.({ kind: 'grade', title: `تصحيح${p.student ? `: ${p.student}` : ''} — ${p.score} من ${p.total}`, body: (p.mistakes || []).join('\n') || 'بدون أخطاء 👏', actions: [{ id: 'approve', label: 'اعتمد ✅', main: true }, { id: 'reject', label: 'لا' }], data: { student: p.student || '', score: p.score, total: p.total } })) });
        case 'quiz': return reply({ ok: Boolean(await this.d.toInbox?.({ kind: 'quiz', title: `مسابقة جاهزة: ${p.title || 'من الدرس'} (${(p.questions || []).length} أسئلة)`, body: (p.questions || []).map((q, i) => `${i + 1}. ${q.q}`).join('\n'), actions: [{ id: 'show', label: 'اعرضها للصف', main: true }, { id: 'dismiss', label: 'لا' }], data: p })) });
        case 'report': return reply(await this.d.exportWeeklyReport?.() || { ok: false });
        case 'quiz_results': return reply(this.d.quizResults ? { ok: true, results: this.d.quizResults() } : { ok: false }); // 3.28 the class's results only, no names
        case 'sign': return reply({ ok: Boolean(this.d.signs?.show(p.name, p)) });
        case 'mark': return reply({ ok: Boolean(this.d.signs?.mark(p.kind, p.rect, p)) });
        case 'motion': { // 5.0 «آلاف الحركات»
          const c = this.d.character;
          if (p.op === 'stop') { c?.stopMotion?.(); return reply({ ok: true }); }
          if (!c?.playMotion || c.kind === '2d' || !c.playMotion(p.clip, { loop: p.loop, speed: p.speed })) return reply({ ok: false, error: 'flat' });
          this.d.note?.(`motion: ${String(p.name || '').slice(0, 60)}`);
          return reply({ ok: true });
        }
        case 'move': { if (!this.d.playMove) return reply({ ok: false }); this.d.playMove(p.name); return reply({ ok: true }); }
        case 'qboard': return reply({ ok: Boolean(this.d.questionBoard?.show(p)) });
        case 'steps': { const label = this.d.board?.beforeSteps?.(p.meta) || ''; return reply({ ok: Boolean(this.d.stepsDeck?.start(p)), label }); }
        case 'board': return reply(this.d.board ? this.d.board.command(p) : { ok: false });
        case 'graph': return reply(this.d.graphPanel ? this.d.graphPanel.show(p) : { ok: false });
        case 'solid': return reply(this.solid(p));
        case 'plane': return reply(this.plane(p));
        case 'live': return reply(this.d.liveExplain ? this.d.liveExplain.command(p) : { ok: false });
        case 'body_math': return reply(this.d.livingBody?.(p) ? { ok: true } : this.d.bodyMath ? this.d.bodyMath.command(p) : { ok: false }); // 5.6 his body does the maths
        case 'lesson': return reply(this.d.lessons ? this.d.lessons.command(p) : { ok: false }); // 3.18 the maths lesson library
        case 'onscreen': return reply(this.d.onScreen ? await this.d.onScreen(p) : { ok: false }); // 3.20 explaining on the page itself
        default: return reply({ ok: false });
      }
    } catch (err) {
      this.d.note?.(`mind ui ${kind} failed: ${err?.message || err}`);
      return reply({ ok: false });
    }
  }

  /** A playful effect: on a piece of the screen, or a celebration over all of it. */
  /** The coordinate plane (renderer/plane-view.js). */
  plane(p) {
    const book = this.d.bookPlane;
    // on the book's own plane when asked for it, and afterwards for the same question (a transform, undo)
    const onBook = Boolean(book && (p.grid || (book.open && !p.mode && p.op !== 'open' && !this.planeOnCard)));
    const v = onBook ? book : this.d.planeView;
    if (!v) return { ok: false };
    if (onBook) {
      this.planeOnCard = false;
      if (p.grid) { const r = v.show({ grid: p.grid, title: p.title }); if (!r.ok) return { ok: false, error: 'مكان المحاور في الكتاب ما ركب' }; this.d.playMove?.('teacher_point'); }
      else if (!v.open) return { ok: false, error: 'مستوى الكتاب مسكّر: أعطني on_book' };
    } else {
      this.planeOnCard = true;
      const want = p.mode === '3d' ? '3d' : '2d';
      if (p.op === 'open' || !v.open || (p.mode && (v.spec?.mode === '3d') !== (want === '3d'))) { v.show({ mode: want, range: p.range, place: p.place, title: p.title }); this.d.playMove?.('present'); }
    }
    const out = { ok: true, ...(onBook ? { onBook: true } : {}) };
    if (p.points?.length) Object.assign(out, v.addPoints(p.points));
    if (p.shape) Object.assign(out, v.addShape(p.shape.kind, p.shape.points, p.shape.color));
    if (p.segment) Object.assign(out, v.addSegment(p.segment.from, p.segment.to));
    for (const f of p.functions || []) { const r = v.addFunction(f); if (!r.ok) return r; }
    if (p.transform) Object.assign(out, v.transform(p.transform));
    if (p.op === 'undo') out.ok = v.undoTransform();
    if (p.op === 'clear') v.clearItems();
    if (p.op === 'close') v.close();
    return out;
  }

  /** The 3D card (renderer/solid-view.js). */
  solid(p) {
    const v = this.d.solidView;
    if (!v) return { ok: false };
    if (p.op === 'show') {
      const { op, ...spec } = p; void op;
      this.d.playMove?.('present');
      return v.show(spec);
    }
    if (!v.open) return { ok: false, error: 'no_solid' };
    if (p.op === 'unfold') return { ok: v.unfold(true) };
    if (p.op === 'fold') return { ok: v.unfold(false) };
    if (p.op === 'spin') return { ok: v.spin(true) };
    if (p.op === 'stop') return { ok: v.spin(false) };
    if (p.op === 'formula') { const f = v.showFormula(p.formula === 'area' ? 'area' : 'volume', p.formula === 'both'); return { ok: Boolean(f), lines: f?.lines }; }
    if (p.op === 'close') { v.close(); return { ok: true }; }
    return { ok: false };
  }

  fx(p) {
    const why = this.serious();
    if (!allowEffect(p, Boolean(why))) return { ok: false, error: `ما سويته: الحين وقت جد (${why}).` };
    if (p.op === 'celebrate') { this.d.effects?.play(p.name); this.d.animator.play('celebrate'); return { ok: true }; }
    if (this.d.brain.memory.data.fxEnabled === false && p.op === 'region') return { ok: false, error: 'المؤثرات موقوفة الحين (المعلم وقّفها أثناء الشرح).' };
    if (p.op === 'region' && this.d.screenFx) {
      this.d.screenFx.play(p).catch(() => {});
      this.d.animator.play(['crumple', 'pop', 'shatter'].includes(p.effect) ? 'laugh' : 'point');
      return { ok: true };
    }
    return { ok: false };
  }

  ink(p) {
    const { ink, character, animator } = this.d;
    if (p.op === 'clear') { ink.clear(); this.d.screenFx?.clear(); this.d.graphPanel?.close(); this.d.solidView?.close(); this.d.planeView?.close(); this.d.bookPlane?.close(); this.d.liveExplain?.close(); this.d.screenClear?.(); this.d.docView?.close(); this.d.stepsDeck?.end(); return { ok: true }; }
    const before = ink.items?.length ?? 0;
    if (p.op === 'write') ink.write(p.text, { at: p.at, anchor: p.anchor || 'right', size: p.size || 0, color: p.color || 'blue', raw: typeof p.raw === 'string' ? p.raw.slice(0, 300) : '' });
    else if (p.op === 'shape') ink.draw({ shape: p.shape, color: p.color, box: p.box, text: p.label || '' });
    else if (p.op === 'mark') ink.mark(p.boxes, { mark: p.mark, color: p.color });
    else if (p.op === 'sketch') ink.sketch(p.shapes, { color: p.color });
    // one drawing from Claude = one thing on the lesson board the teacher can move (marks stay on what they mark)
    if (p.op !== 'mark' && ink.items) this.d.board?.addDrawing?.(ink.items.slice(before));
    if (ink.items) ink.bind?.(ink.items.slice(before), true); // 5.18: «خلها حمرا» right after it
    character.setPenColor?.(this.d.colorHex?.(p.color) || '#1D70B8');
    animator.play('write');
    return { ok: true };
  }

  ask_(id, question, reply) {
    this.feel('curious');
    const timer = setTimeout(() => { if (this.question?.id === id) this.answer(null); }, 58000);
    this.question = { id, reply, timer };
    this.say(String(question || ''), { long: true });
    this.d.showChoices?.(['نعم', 'لا'], (a) => this.answer(a === 'نعم' ? 'yes' : 'no'));
  }

  answer(a) {
    const q = this.question;
    if (!q) return;
    this.question = null;
    clearTimeout(q.timer);
    this.d.hideChoices?.();
    q.reply({ answer: a || 'none' });
  }

  classroom(command) {
    const r = this.d.localHear(String(command || ''), { onlyClassroom: true });
    const understood = Boolean(r) && !['not_understood', 'confused'].includes(r.situation);
    return { understood, situation: r?.situation || null, say: r?.say || '' };
  }

  remember(fact) {
    const f = String(fact || '').trim().slice(0, 200);
    if (!f) return { ok: false };
    const m = this.d.brain.memory;
    const notes = Array.isArray(m.data.claudeNotes) ? m.data.claudeNotes : [];
    if (!notes.includes(f)) notes.push(f);
    m.set({ claudeNotes: notes.slice(-40) });
    return { ok: true };
  }
}
