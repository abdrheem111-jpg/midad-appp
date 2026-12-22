// The phone page of the living stage: a gallery that plays each move live, and the catalogue of ideas.
import { AliveStage } from '../../src/renderer/alive/stage.js';
import { Act, frameOf } from '../../src/core/alive/act.js';
import { MOVES, MOMENTS, play } from '../../src/core/alive/moves/index.js';
import { sfxPlan } from '../../src/core/alive/sfx.js';
import { SoundPlayer } from '../../src/renderer/sounds.js';
import { mathBox } from '../../src/renderer/math-render.js';
import { LiveExplain } from '../../src/renderer/live-explain.js';
import { sayTime } from '../../src/core/alive/director.js';
import { SAY, ACTIONS } from '../../src/core/alive/teach.js';

const $ = (id) => document.getElementById(id); const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ar = (t) => String(t).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]); const plain = (t) => String(t).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const box = (src, o) => mathBox(src, o).box; const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } } };
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 3 12 3 8.800A4.800 4.800 0 0 1 12 6.600a4.800 4.800 0 0 1 9 2.200c0 3.200-2 6.700-9 11.700z"/></svg>';
const ideas = JSON.parse($('data').textContent); const num = new Map(MOVES.map((m, i) => [m.id, i + 1])); const about = new Map(ideas.filter((i) => i.plays).map((i) => [i.plays, i]));
const rows = Math.ceil(MOVES.length / 6); const sound = new SoundPlayer({ volume: 0.75 }); const ui = { tab: 'lessons', moment: 'all', q: '', show: 30, picks: new Set(store.get('khalfoun-picks', [])) };

// ------------------------------------------------------------------ whole explanations, as the app plays them
const asks = JSON.parse($('asks').textContent); const SIGNS = { big: 'كبير', small: 'صغير', up: 'فوق، يزيد', down: 'تحت، ينقص', equal: 'يساوي', unequal: 'ما يساوي', gather: 'نجمع', take: 'نطرح', times: 'نضرب', cut: 'نقسم', half: 'النص', middle: 'في الوسط', either: 'يا هذا يا هذا', versus: 'هذا ضد هذا', swap: 'نبدّل', flip: 'نقلب', remain: 'يبقى', none: 'ما شي', gone: 'راح', circle: 'دائرة', angle: 'زاوية', parallel: 'متوازي', line: 'خط', tri: 'مثلث', frame: 'مستطيل', slope: 'مايل', vert: 'عمودي', ball: 'كرة', right: 'يمين', left: 'يسار', left_right: 'من اليسار لليمين', right_left: 'من اليمين لليسار', near: 'قريب', inside: 'داخل', open: 'يفتح', close: 'يسكّر', stack: 'فوق بعض', steady: 'ثابت', fast: 'سريع', long: 'طويل', heavy: 'ثقيل', hot: 'حار', cold: 'بارد', water: 'ماي', hear: 'اسمعوا', watch: 'انتبهوا', search: 'ندوّر', think: 'نفكر', idea: 'فكرة', no: 'لا', yes: 'صح', next: 'بعدها', write: 'نكتب', count: 'نعد', tally: 'نحسب بالشرطات', heart: 'من القلب' };
let talkTo = 0; let lesson = null; const le = new LiveExplain({ parent: $('card'), digits: () => 'arabic', calm: () => false, level: () => 2, living: () => {}, software: () => true, say: (t) => { talkTo = performance.now() + (sayTime(t) * 1000) / (le.speed || 1); return null; }, talking: () => performance.now() < talkTo, sound: (n, o = {}) => { if (o.alive) sound.playPlan(sfxPlan(n)); } });
const ui0 = le.updateUi.bind(le); le.updateUi = () => { ui0(); if (!le.scene) return; $('now').textContent = `الخطوة ${ar(le.i + 1)} من ${ar(le.scene.beats.length)}`; $('hold').setAttribute('aria-pressed', le.paused); $('hold').setAttribute('aria-label', le.paused ? 'كمل' : 'وقف'); };
function teach(id, { quiet = false } = {}) {
  const a = asks.find((q) => q.id === id); if (!a) return; mode(true); lesson = id; le.explain({ ...a.explain, place: { x: 0, y: 0, w: $('stage').clientWidth, h: $('stage').clientHeight } }); if (speed !== 1) le.speed = 0.6;
  document.querySelectorAll('.ask').forEach((e) => e.classList.toggle('on', e.dataset.ask === id)); if (!quiet) sound.context();
}
/** The top shows either an explanation or a single move, never both. */
function mode(on) { if (!on) { le.close(); lesson = null; } $('top').classList.toggle('lesson', on); $('card').hidden = !on; $('gl').style.visibility = on ? 'hidden' : ''; for (const k of ['hold', 'next']) $(k).hidden = !on; $('why').textContent = ''; $('say').hidden = true; if (on) document.querySelectorAll('.mv.on,.say.on').forEach((e) => e.classList.remove('on')); else document.querySelectorAll('.ask.on').forEach((e) => e.classList.remove('on')); }

// ------------------------------------------------------------------ the stage
/** One meaning, said with his hands. */
function sign(k) {
  if (!SAY[k] || !st) return; mode(false); cur = `say:${k}`; const s = new Act({ box, dir: 'rtl', digits: 'arabic', x: 0, seed: 4 }); s.wait(0.3); SAY[k](s, 'L', k === 'slope' ? 1 : 3); s.wait(0.5); st.load(s).focus({ x: 0, y: 150, w: 420, h: 330 }); idle = 0; $('now').textContent = SIGNS[k]; document.querySelectorAll('.mv.on').forEach((e) => e.classList.remove('on')); document.querySelectorAll('.say').forEach((e) => e.classList.toggle('on', e.dataset.say === k)); sound.context();
}
let st = null; let cur = null; let speed = 1; let all = false; let idle = 0; let last = 0; let bub = 0; let seen = true;
function start(id, { quiet = false } = {}) {
  const i = MOVES.findIndex((m) => m.id === id); if (i < 0 || !st) return; mode(false); cur = id; document.querySelectorAll('.say.on').forEach((e) => e.classList.remove('on')); const s = new Act({ box, dir: 'rtl', digits: 'arabic' }); play(s, id); st.load(s).focus(frameOf(s)); idle = 0; bub = 0; $('say').hidden = true;
  $('now').innerHTML = `${ar(i + 1)}. ${esc(MOVES[i].ar)}`; $('why').textContent = ar(about.get(id)?.m || ''); document.querySelectorAll('.mv').forEach((e) => e.classList.toggle('on', e.dataset.id === id)); if (!quiet) sound.context();
}
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(0.05, (now - last) / 1000 || 0); if (lesson || !seen || document.hidden) { last = now; return; } if (idle > 0 && now - last < 30) return; last = now;
  const over = st.done; const ev = st.render(dt * (over ? 1 : speed), { hold: over });
  for (const e of ev) { if (e.type === 'sfx') sound.playPlan(sfxPlan(e.name)); if (e.type === 'say') { $('say').textContent = ar(e.text); $('say').hidden = false; bub = (e.d || 1.2) / speed + 0.5; } }
  if (bub > 0) { bub -= dt; if (bub <= 0) $('say').hidden = true; }
  if (over) { idle += dt; if (all && idle > 0.9) start(MOVES[(MOVES.findIndex((m) => m.id === cur) + 1) % MOVES.length].id, { quiet: true }); }
}
async function boot() {
  try { await Promise.all([document.fonts.load('700 40px Tajawal', 'ابجد٠١'), document.fonts.load('700 40px Tajawal', 'abc012')]); } catch { /* the system font will do */ }
  try { st = new AliveStage($('gl'), { ratio: 2 }); } catch (e) { $('load').textContent = 'جهازك ما قدر يشغّل السبورة الثلاثية الأبعاد. حدّث المتصفح أو افتح الصفحة من جهاز ثاني.'; $('load').dataset.why = String(e); return; }
  const fit = () => st.resize($('stage').clientWidth, $('stage').clientHeight); const ro = new ResizeObserver(fit); ro.observe($('stage')); fit(); const io = new IntersectionObserver((e) => { seen = e[0].isIntersecting; }); io.observe($('stage'));
  $('gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('load').hidden = false; $('load').textContent = 'توقفت السبورة. حدّث الصفحة.'; });
  $('load').hidden = true; teach(asks[0].id, { quiet: true }); requestAnimationFrame(tick);
}

// ------------------------------------------------------------------ the lists
const like = (id) => `<button class="like" data-like="${esc(id)}" aria-pressed="${ui.picks.has(id)}" aria-label="تعجبني">${HEART}</button>`;
const hit = (t) => !ui.q || plain(ui.q).split(/\s+/).every((w) => plain(t).includes(w));
function draw() {
  const mv = ui.tab === 'moves'; const ls = ui.tab === 'lessons'; $('lessons').hidden = !ls; $('find').hidden = $('chips').hidden = ls; $('moves').hidden = $('all').hidden = !mv; $('signs').hidden = !mv || ui.moment !== 'all' || Boolean(ui.q); $('ideas').hidden = ui.tab !== 'ideas'; for (const t of ['lessons', 'moves', 'ideas']) $(`t-${t}`).setAttribute('aria-selected', ui.tab === t); if (ls) { $('none').hidden = $('more').hidden = true; return; }
  document.querySelectorAll('#chips button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === ui.moment)); let n = 0; $('more').hidden = true;
  if (mv) {
    $('moves').innerHTML = Object.entries(MOMENTS).map(([k, name]) => { const L = MOVES.filter((m) => m.moment === k && (ui.moment === 'all' || ui.moment === k) && hit(`${m.ar} ${name} ${about.get(m.id)?.d || ''} ${about.get(m.id)?.m || ''} ${num.get(m.id)}`)); n += L.length; return L.length ? `<h2>${esc(name)}</h2><div class="grid">${L.map((m) => { const i = num.get(m.id) - 1; return `<div class="mv${m.id === cur ? ' on' : ''}" data-id="${m.id}"><button data-play="${m.id}"><span class="pic" style="background-position:${(i % 6) * 20}% ${rows > 1 ? (Math.floor(i / 6) / (rows - 1)) * 100 : 0}%"></span><b><span>${ar(i + 1)}</span>${esc(m.ar)}</b></button>${like(m.id)}</div>`; }).join('')}</div>` : ''; }).join('');
  } else {
    const L = ideas.filter((i) => (ui.moment === 'all' || i.moment === ui.moment) && hit(`${i.ar} ${i.d} ${i.m} ${MOMENTS[i.moment]}`)); n = L.length;
    $('ideas').innerHTML = L.slice(0, ui.show).map((i) => `<div class="idea"><h3>${esc(i.ar)}</h3><p>${esc(ar(i.d))}</p><p class="m">${esc(ar(i.m))}</p>${i.plays && num.has(i.plays) ? `<button class="go" data-play="${i.plays}">شوفها، رقم ${ar(num.get(i.plays))}</button>` : ''}${like(i.plays || i.id)}</div>`).join(''); $('more').hidden = L.length <= ui.show; $('more').textContent = `زيد (باقي ${ar(L.length - ui.show)})`;
  }
  $('none').hidden = n > 0;
}
function picks() {
  const P = [...ui.picks]; const M = P.filter((p) => num.has(p)).map((p) => num.get(p)).sort((a, b) => a - b); const I = P.filter((p) => !num.has(p)).map((p) => ideas.find((i) => i.id === p)?.ar).filter(Boolean);
  const t = [M.length ? `عجبتني الحركات: ${M.map(ar).join('، ')}` : '', I.length ? `وأبغى تسوي: ${I.join('، ')}` : ''].filter(Boolean).join('. '); $('picks').hidden = !t; $('ptext').textContent = t; $('note').textContent = ''; return t;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-ask]'); if (a) { all = false; teach(a.dataset.ask); return; } const g = e.target.closest('[data-say]'); if (g) { all = false; sign(g.dataset.say); return; }
  const p = e.target.closest('[data-play]'); if (p) { all = false; $('all').setAttribute('aria-pressed', false); $('all').textContent = 'شغّلهم كلهم ورا بعض'; start(p.dataset.play); return; }
  const l = e.target.closest('[data-like]'); if (l) { const id = l.dataset.like; if (ui.picks.has(id)) ui.picks.delete(id); else ui.picks.add(id); l.setAttribute('aria-pressed', ui.picks.has(id)); store.set('khalfoun-picks', [...ui.picks]); picks(); }
});
$('again').onclick = () => (lesson ? teach(lesson) : String(cur).startsWith('say:') ? sign(cur.slice(4)) : start(cur)); $('hold').onclick = () => { le.toggle(); }; $('next').onclick = () => { le.next(); }; $('slow').onclick = (e) => { speed = speed === 1 ? 0.45 : 1; if (lesson) le.speed = speed === 1 ? 1 : 0.6; e.currentTarget.setAttribute('aria-pressed', speed !== 1); };
$('snd').onclick = (e) => { sound.setEnabled(!sound.enabled); e.currentTarget.setAttribute('aria-pressed', sound.enabled); if (sound.enabled) sound.playPlan(sfxPlan('ding')); };
$('all').onclick = (e) => { all = !all; e.currentTarget.setAttribute('aria-pressed', all); e.currentTarget.textContent = all ? 'وقّف' : 'شغّلهم كلهم ورا بعض'; sound.context(); if (all && st?.done) idle = 9; };
$('t-moves').textContent = `حركاته (${ar(MOVES.length + Object.keys(ACTIONS).length)})`; $('t-ideas').textContent = `أفكار (${ar(ideas.length)})`; $('t-lessons').onclick = () => { ui.tab = 'lessons'; draw(); }; $('t-moves').onclick = () => { ui.tab = 'moves'; draw(); };
$('lessons').innerHTML = `<p>هذي الأسئلة ما تجهّز لها من قبل. هو اللي قرر وش يسوي ومتى.</p><div class="list">${asks.map((q) => `<button class="ask" data-ask="${q.id}"><span>${esc(q.sub)}</span>${esc(ar(q.q))}</button>`).join('')}</div><p class="m">في البرنامج تسمع صوته وهو يشرح. هنا الكلام مكتوب بس.</p>`;
$('says').innerHTML = Object.entries(SIGNS).filter(([k]) => SAY[k]).map(([k, v]) => `<button class="say" data-say="${k}">${v}</button>`).join(''); $('t-ideas').onclick = () => { ui.tab = 'ideas'; ui.show = 30; draw(); };
$('chips').innerHTML = [['all', 'الكل'], ...Object.entries(MOMENTS)].map(([k, v]) => `<button data-m="${k}">${esc(v)}</button>`).join(''); $('chips').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) { ui.moment = b.dataset.m; ui.show = 30; draw(); } };
$('find').oninput = (e) => { ui.q = e.target.value.trim(); ui.show = 30; draw(); }; $('more').onclick = () => { ui.show += 60; draw(); };
$('copy').onclick = () => navigator.clipboard.writeText(picks()).then(() => { $('note').textContent = 'انتسخت. ألصقها في المحادثة.'; }).catch(() => { $('note').textContent = 'ما انتسخت. اضغط على النص بصبعك وانسخه.'; });
globalThis.claude?.use?.('room').then(async (room) => { const can = await room?.canSendToClaudeSession?.().catch(() => 'off'); $('send').hidden = can !== 'available'; const deliver = 'userActivation' in MessageEvent.prototype ? 'send' : 'stage'; $('send').onclick = () => { room.sendToClaudeSession({ choice: $('ptext').textContent }, { deliver }).then(() => { $('note').textContent = 'شوف المحادثة.'; }).catch(() => { $('note').textContent = 'يمكن ما وصلت. انسخها وألصقها.'; }); }; }).catch(() => {});
addEventListener('claude:export', (e) => { e.detail.setRows('#ideas', ideas.map((i) => ({ الحركة: i.ar, اللحظة: MOMENTS[i.moment], 'وش يسوي': i.d, المعنى: i.m, تشتغل: i.plays ? 'نعم' : 'لا', عجبتني: ui.picks.has(i.plays || i.id) ? 'نعم' : '' })));  });
draw(); picks(); setTimeout(boot, 30); globalThis.__alive = { start, teach, sign, le, get st() { return st; }, ui, draw };
