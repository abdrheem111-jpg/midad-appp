// 3.20 Wires the screen state into the page: the on-page explanation layer (on-screen.js), the
// suggestion chip (suggest-chip.js) and «هذا» / the proactive gate (screen-intent.js), with
// Khalfoun walking to and pointing at each target. overlay.js only calls the few hooks here.

import { normalize } from '../core/arabic.js';
import { liveControl } from '../core/live-intents.js';
import { isStopWords } from '../core/turn-taking.js';
import { parseDeixis, answerChoice } from '../core/deixis.js';
import { pointsAtSaid } from '../core/said-refs.js';
import { chipAnswer } from '../core/proactive-gate.js';
import { itemLabel, restoreNames } from '../core/screen-state.js';
import { OnScreen } from './on-screen.js';
import { SuggestChip } from './suggest-chip.js';
import { ScreenIntent } from './screen-intent.js';

// what the local brain does with «هذا» when Claude is off: show it and say what it is
const SHOW_VERBS = /^(?:يا خلفون )?(?:وش|ايش|شو|اشر|اشر على|وضح|وضح لي|علم على|ظلل|دور على|دور|حدد|ورني|وين|اقرا|اقرالي|اقرا لي)(?: |$)/;
const READ_VERBS = /^(?:يا خلفون )?(?:اقرا|اقرالي|اقرا لي)(?: |$)/;

/**
 * @param {{bridge, brain, showBubble, voiceOut, animator, motion, character, charW: number, stage: () => DOMRect|null,
 *   bubble: () => DOMRect|null, showChoices, hideChoices, hear: (t: string, o?: object) => void, mind: () => object|null,
 *   busy: () => boolean, speaking: () => boolean, dictating?: () => boolean, note: (s: string) => void,
 *   card?: () => boolean, hold?: () => boolean, overHim?: () => boolean}} d
 *   card: an explanation is open on his card (the words are for it); hold: everything he explains waits; overHim: the
 *   sentence being heard was said over his voice
 */
export function createScreenUi(d) {
  const students = () => d.brain?.memory?.data?.classroom?.students || [];
  const say = (t) => { d.showBubble(t, 'happy', true); if (d.voiceOut.enabled) d.voiceOut.speak(t); };
  /** Khalfoun walks under the target, looks at it and points (an open hand, never a finger at a student). */
  function pointAt(rect) {
    if (!rect) return;
    const cx = rect.x + rect.w / 2;
    const W = window.innerWidth;
    try {
      if (d.motion && !d.motion.focus) {
        // stand beside the target, where he and his bubble (above him) cover none of the notes
        const s0 = d.stage();
        const top = (s0 ? s0.top : window.innerHeight - 260) - 150;
        const notes = (layer.ops || []).map((o) => o.note).filter(Boolean);
        const page = (intent.state?.items || []).filter((i) => !i.in && i.ob).map((i) => i.ob);
        const clear = (list) => (x) => !list.some((n) => n.x < x + d.charW * 1.5 && n.x + n.w > x - d.charW * 0.5 && n.y + n.h > top);
        const free = clear(notes); const best = clear([...notes, ...page]);
        const near = cx > W / 2 ? [cx - rect.w / 2 - d.charW * 1.1, cx + rect.w / 2 + d.charW * 0.1] : [cx + rect.w / 2 + d.charW * 0.1, cx - rect.w / 2 - d.charW * 1.1];
        const cands = [...near, ...Array.from({ length: 12 }, (_, k) => (k / 11) * (W - d.charW))].map((x) => Math.max(d.charW * 0.2, Math.min(W - d.charW * 1.2, x)));
        d.motion.goToX?.(cands.find(best) ?? cands.find(free) ?? near[0]);
      }
      setTimeout(() => {
        const s = d.stage();
        if (!s) return;
        d.character.lookAt?.((cx - (s.left + s.width / 2)) / 350, (rect.y - s.top) / 300, 2);
        d.animator.play(cx < s.left + s.width / 2 ? 'point_left' : 'point_right');
      }, 700);
    } catch { /* the move is a nicety */ }
  }

  const layer = new OnScreen({
    parent: document.body,
    pointAt,
    say: (t) => say(restoreNames(t, students())),
    keepClear: () => [d.stage(), d.bubble(), chip.root?.getBoundingClientRect()],
    calm: () => d.brain?.memory?.data?.fxEnabled === false,
    rewrite: (t) => restoreNames(t, students()),
    safeColors: () => d.brain?.memory?.data?.safeColors !== false, // 3.31: on unless he chose the old colours
    onDrawn: (r) => intent.drew(r),
    speaking: () => Boolean(d.voiceOut.speaking || d.voiceOut.farBusy),
  });

  /** A choice from the chip (or ينفذ): Claude does it; without Claude, what can be done here. */
  function run(option, offer) {
    const t = offer.target;
    if (d.mind()?.on) { d.hear(option.say, { typed: true, fromChip: true }); return; }
    const state = intent.state;
    const eq = state?.items?.find((i) => i.in === t.id && i.kind === 'equation');
    if ((option.id === 'steps' || option.id === 'explain') && eq) { show(t, 'circle', `${itemLabel(t)}`); d.hear(`حل ${eq.text}`, { typed: true }); return; }
    if (option.id === 'read') { show(t, 'highlight', ''); say(restoreNames(String(t.text || ''), students())); return; }
    show(t, 'circle', itemLabel(t));
    d.showBubble('هذي تحتاج مخ Claude 🙏 (من الإعدادات).', 'calm', true);
  }

  function show(item, op, text) {
    if (!item?.id || !intent.state) return false;
    hint = false;
    const r = layer.show({ steps: [{ op, target: item.id, ...(text ? { text } : {}) }], state: intent.state, keep: 30 });
    return r.ok;
  }

  const chip = new SuggestChip({
    parent: document.body,
    anchor: () => d.stage(),
    // never over the page's own text or his bubble
    avoid: () => [...(intent.state?.items || []).filter((i) => !i.in && i.ob).map((i) => i.ob), (() => { const b = d.bubble(); return b ? { x: b.left, y: b.top, w: b.width, h: b.height } : null; })()],
    onPick: (id, offer) => { hintOff(); intent.picked(id, offer); },
    onIgnore: (offer) => { hintOff(); intent.ignored(offer); },
  });
  // while the chip shows, the thing it is about glows softly on the page (the class sees which one)
  let hint = false;
  const hintOff = () => { if (hint) { hint = false; layer.clear(); } };
  const showChip = chip.show.bind(chip);
  chip.show = (offer) => {
    const ok = showChip(offer);
    const t = offer?.target;
    if (ok && t?.id && t.id !== 'screen' && intent.state && !layer.open) hint = layer.show({ steps: [{ op: 'focus', target: t.id }], state: intent.state, keep: 16, quiet: true }).ok;
    return ok;
  };

  const intent = new ScreenIntent({
    bridge: d.bridge,
    mode: () => d.brain?.memory?.data?.proactivity,
    stats: () => d.brain?.memory?.data?.proactiveStats,
    saveStats: (s) => d.brain?.memory?.set({ proactiveStats: s }),
    own: () => [d.stage(), d.bubble(), chip.root?.getBoundingClientRect(), ...(layer.ops || []).flatMap((o) => [o.note, { x: o.rect.x - 18, y: o.rect.y - 18, w: o.rect.w + 36, h: o.rect.h + 36 }]).filter(Boolean)],
    speaking: d.speaking,
    busy: () => d.busy() || (layer.open && !hint),
    chip,
    run,
    students,
    note: d.note,
  });

  /** Asks the teacher which one when «هذا» has two close guesses; then goes on with the chosen one. */
  function askWhich(res, text, go) {
    intent.pendingAsk = { ask: res.ask, text, go };
    d.showBubble(res.ask.question, 'curious', true);
    if (d.voiceOut.enabled) d.voiceOut.speak(res.ask.question);
    const labels = res.ask.options.map((o) => o.label || itemLabel(o));
    // the two candidates glow on the page with their numbers, so the teacher sees which is which
    const marks = res.ask.options.filter((o) => o.id && o.id !== 'sel' && o.id !== 'screen');
    if (intent.state && marks.length && !layer.open) hint = layer.show({ steps: marks.flatMap((o, i) => [{ op: 'focus', target: o.id, color: i ? 'blue' : 'orange' }, { op: 'number', target: o.id, text: String(i + 1), color: i ? 'blue' : 'orange' }]), state: intent.state, keep: 60, quiet: true }).ok;
    if (hint) layer.speedUp?.();
    d.showChoices(labels, (label) => {
      hintOff();
      const k = labels.indexOf(label);
      const p = intent.pendingAsk; intent.pendingAsk = null;
      if (p && k >= 0) p.go({ ...res, item: res.ask.options[k], via: [...res.via], ask: null });
    });
  }

  /** The local brain's «وش هذا / وضح السؤال الثالث / أشر على الشكل» (Claude off): show it and say it. */
  function localShow(t, res) {
    const item = res.item;
    const label = item.label || itemLabel(item);
    if (item.id !== 'sel' && item.id !== 'screen') show(item, item.kind === 'exercise' || item.kind === 'figure' ? 'circle' : 'highlight', label);
    const text = restoreNames(String(item.text || '').replace(/\n/g, ' '), students()).slice(0, 220);
    if (READ_VERBS.test(normalize(t))) say(text);
    else d.showBubble(`هذا ${label}${text && item.kind !== 'figure' ? `: ${text}` : ''}`, 'happy', true);
  }

  return {
    intent, layer, chip,

    /** Mind UI 'onscreen' (Claude's on_screen tool). */
    command(p) {
      if (p?.op === 'clear') { const was = layer.open; layer.clear(); return { ok: was }; }
      if (p?.state) intent.setState(p.state);
      hint = false;
      const r = layer.show({ steps: p?.steps || [], state: p?.state || intent.state });
      if (r.ok) d.animator.play('present');
      return r;
    },

    /**
     * Early in hear(): the chip and the two-choice question answered by voice, and the local
     * «وش هذا» when Claude is off. true = the sentence was taken here.
     */
    hearHook(t, opts = {}) {
      intent.teacherSpoke();
      if (opts.fromChip) return false;
      const nt = normalize(t);
      if (chip.open) {
        const a = chipAnswer(nt, chip.optionIds, { dictating: Boolean(d.dictating?.()) });
        if (a === 'yield') chip.close(); // dictation owns his words: the chip goes, the sentence goes on
        else if (a === 'dismiss') { chip.dismiss(); d.showBubble('تمام 👍', 'calm'); return true; }
        else if (a) { chip.pick(a); return true; }
      }
      if (intent.pendingAsk) {
        const p = intent.pendingAsk;
        const o = answerChoice(nt, p.ask);
        intent.pendingAsk = null;
        hintOff();
        if (o) { d.hideChoices(); p.go({ item: o, via: ['selection'], score: 1, candidates: [], ask: null }); return true; }
      }
      // (with his card open the words are the card's: what glows on the page may only be what a suggestion is about)
      if (layer.open && /^(يا خلفون )?(امسح الشرح|شيل الشرح|سكر الشرح|خلاص الشرح)$/.test(nt)) { layer.clear(); if (!d.card?.()) return true; }
      if (layer.open && !d.card?.() && /^(يا خلفون )?(عيد الشرح|عيده)$/.test(nt)) { layer.replay(); return true; }
      // while he explains on the page: «كمل / رجع / عيد / لحظة» («وقف / خلاص» stop his other work too: the page does that)
      if (layer.running && !d.card?.() && !d.dictating?.() && !isStopWords(nt)) {
        const op = liveControl(nt);
        if (op === 'pause') return Boolean(d.hold?.());
        if (op === 'next' && d.overHim?.()) layer.cut = false; // («كمل» over his voice: go on from here)
        if (op && layer.control(op)) return true;
      }
      if (!d.mind()?.on && SHOW_VERBS.test(nt) && parseDeixis(t)) {
        const res = intent.resolveNow(t);
        if (!res?.item) return false;
        if (res.ask) { askWhich(res, t, (r) => localShow(t, r)); return true; }
        localShow(t, res);
        return true;
      }
      return false;
    },

    /** Before a sentence goes to Claude: «هذا» resolved here, or a two-choice question first. */
    withDeixis(t, go, timing = {}) {
      // a sentence that already names its item («… (الهدف q3)», from the chip) needs no guessing
      if ((!parseDeixis(t) && !pointsAtSaid(t)) || /(^|[^a-z])[qmtfpb]\d{1,2}b?h?([^a-z0-9]|$)/i.test(t)) { go(''); return; }
      intent.resolveFor(t, timing).then((res) => {
        if (res?.ask) { askWhich(res, t, (r) => go(intent.noteFor(r))); return; }
        go(res?.item ? intent.noteFor(res) : '');
      }).catch(() => go(''));
    },

    start() { intent.start(); },
    /** 3.33: a pen stroke he finished, and what Khalfoun said (for «هذا» and «اللي قلته»). */
    inked(points) { return intent.inked(points); },
    heard(text) { return intent.heard(text); },
    clear() { layer.clear(); chip.close(); },
  };
}
