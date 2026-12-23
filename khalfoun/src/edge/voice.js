// Khalfoon 5.17 «صوت أونلاين»: this small page runs in the Microsoft Edge that is already on the
// teacher's computer, out of sight, and speaks with the natural voices Edge gives every web page
// (speechSynthesis). No key, no account. It gets a sentence and tells when each word is said; it
// holds nothing, and closes itself when Khalfoon goes.

const base = location.pathname.replace(/[^/]*$/, '');
const T = window.speechSynthesis;
let order = Promise.resolve(); // what it tells arrives in the order it happened
const tell = (o) => { order = order.then(() => fetch(`${base}said`, { method: 'POST', body: JSON.stringify(o) })).catch(() => {}); };
const online = (v) => /online/i.test(v.name) || v.localService === false;
let now = null; // the piece being said (held here: a browser forgets an utterance nobody holds)

/** The voice of a language whose name carries one of these words. */
function find({ lang, names }) {
  const list = T.getVoices().filter((v) => v.lang === lang && online(v));
  return list.find((v) => names.some((n) => v.name.toLowerCase().includes(n.toLowerCase()))) || null;
}

function say(m) {
  const voice = find(m.voice);
  if (!voice) { tell({ t: 'error', id: m.id, why: 'no_voice' }); return; }
  if (now) { now = null; T.cancel(); }
  const u = new SpeechSynthesisUtterance(m.text);
  u.voice = voice; u.lang = voice.lang; u.rate = m.rate || 1; u.volume = m.volume ?? 1;
  const mine = () => now === u;
  u.onstart = () => { if (mine()) tell({ t: 'start', id: m.id }); };
  u.onboundary = (e) => { if (mine() && e.name !== 'sentence') tell({ t: 'word', id: m.id, i: e.charIndex, n: e.charLength || 0 }); };
  u.onend = () => { if (mine()) { now = null; tell({ t: 'end', id: m.id }); } };
  u.onerror = (e) => { if (mine()) { now = null; tell({ t: 'error', id: m.id, why: e.error || 'failed' }); } };
  now = u;
  T.speak(u);
}

const line = new EventSource(`${base}line`);
line.onmessage = (e) => {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  if (m.t === 'say') say(m);
  else if (m.t === 'stop') { now = null; T.cancel(); }
  else if (m.t === 'bye') { T.cancel(); line.close(); window.close(); }
};
// the internet went or came back: told at once, so nobody waits for a voice that cannot come
addEventListener('offline', () => tell({ t: 'net', on: false }));
addEventListener('online', () => tell({ t: 'net', on: true }));
// Khalfoon is gone (closed or crashed): nothing of this stays behind
let lost = 0;
line.onerror = () => { lost ||= setTimeout(() => window.close(), 6000); };
line.onopen = async () => {
  clearTimeout(lost); lost = 0;
  for (let i = 0; i < 100 && !T.getVoices().some(online); i += 1) await new Promise((r) => { setTimeout(r, 100); });
  const have = T.getVoices().filter((v) => online(v) && v.lang.startsWith('ar')).map((v) => `${v.lang} ${v.name}`);
  tell({ t: 'ready', ok: have.length > 0, voices: have.length, net: navigator.onLine !== false });
};
