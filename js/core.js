// Helpers, storage, speech and spaced repetition.

const DAY = 86400000;
const STRESS = '́';

const ru = s => s.replace(/\+/g, STRESS);               // display form, with accent
const plain = s => s.replace(/\+/g, '').replace(/́/g, ''); // no accent
const bare = s => plain(s).replace(/[?!.,…]/g, '').trim().toLowerCase(); // for comparing/spelling

const TR = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'\'',э:'e',ю:'yu',я:'ya' };
function translit(s) {
  const p = plain(s);
  let out = '';
  for (let i = 0; i < p.length; i++) {
    const ch = p[i], lo = ch.toLowerCase();
    let r = TR[lo];
    if (r === undefined) { out += ch; continue; }
    // е at the start of a word or after a vowel/sign sounds "ye"
    if (lo === 'е') { const prev = (p[i - 1] || ' ').toLowerCase(); if (/[\sаеёиоуыэюяъь-]/.test(prev)) r = 'ye'; }
    out += ch !== lo && r ? r[0].toUpperCase() + r.slice(1) : r;
  }
  return out;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sample = (a, n) => shuffle(a).slice(0, n);
const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function newSyncCode() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(12));
  let out = '';
  r.forEach((b, i) => { out += a[b % a.length]; if (i === 3 || i === 7) out += '-'; });
  return out;
}

// ---------- Items (everything that can become a flashcard) ----------
const ITEMS = {};
for (const g of ALPHABET_GROUPS) for (const L of g.letters) {
  ITEMS['L:' + L] = { id: 'L:' + L, kind: 'letter', group: g.id, letter: L, ...LETTERS[L] };
}
for (const u of UNITS) for (const w of u.words) {
  const id = 'W:' + bare(w[0]);
  ITEMS[id] = { id, kind: 'word', unit: u.id, ru: w[0], en: w[1], es: w[2] };
}

// ---------- Storage ----------
const Store = (() => {
  const KEY = 'rusko.v1';
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
  if (!db || typeof db !== 'object') db = { profiles: {}, current: null };

  const save = (fromSync = false) => {
    const cur = db.profiles[db.current];
    if (cur && !fromSync) cur.updated = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage full or blocked */ }
    if (cur && !fromSync && typeof Sync !== 'undefined') Sync.schedule(cur);
  };
  // Every profile gets a sync code (older profiles get one now).
  for (const p of Object.values(db.profiles)) if (!p.sync) p.sync = newSyncCode();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }

  return {
    save,
    profiles: () => Object.values(db.profiles).sort((a, b) => a.created - b.created),
    current: () => db.profiles[db.current] || null,
    use(id) { db.current = id; save(); },
    create(name, lang) {
      const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      db.profiles[id] = { id, name, lang, created: Date.now(), rate: 0.9, translit: true,
        streak: { count: 0, last: null }, days: {}, alpha: {}, cards: {}, sync: newSyncCode(), updated: Date.now() };
      db.current = id; save();
      return db.profiles[id];
    },
    createFrom(remote, code) {
      const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      db.profiles[id] = { rate: 0.9, translit: true, streak: { count: 0, last: null }, days: {}, alpha: {}, cards: {}, ...remote, id, sync: code, created: remote.created || Date.now() };
      db.current = id; save(true);
      return db.profiles[id];
    },
    remove(id) { delete db.profiles[id]; if (db.current === id) db.current = null; save(); },
  };
})();

// Mark today's session as done.
function markSession(p, kind) {
  const k = todayKey();
  p.days[k] = p.days[k] || {};
  p.days[k][kind] = true;
  Store.save();
}
// Streak = consecutive days with any session, ending today (or yesterday, if today isn't done yet).
function currentStreak(p) {
  const d = new Date();
  if (!p.days[todayKey(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (p.days[todayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------- Spaced repetition (simplified SM-2) ----------
const SRS = {
  add(p, id, dueInMs = 3 * 3600000) {
    if (p.cards[id]) return;
    p.cards[id] = { int: 0, ease: 2.5, due: Date.now() + dueInMs, reps: 0 };
  },
  // grade: 0 again, 1 good, 2 easy
  grade(p, id, g) {
    const c = p.cards[id]; if (!c) return;
    const now = Date.now();
    if (g === 0) {
      c.int = 0; c.ease = Math.max(1.3, c.ease - 0.2); c.due = now + 10 * 60000;
    } else {
      let i = c.int === 0 ? (g === 2 ? 4 : 1) : Math.round(c.int * (g === 2 ? c.ease * 1.3 : c.ease));
      if (g === 2) c.ease += 0.15;
      c.int = Math.max(1, i);
      c.due = now + c.int * DAY - 4 * 3600000; // a little early, so it shows up in that day's session
    }
    c.reps++;
    Store.save();
  },
  lapse(p, id) { const c = p.cards[id]; if (c) { c.due = Date.now(); c.int = 0; Store.save(); } },
  dueList(p) { const now = Date.now(); return Object.keys(p.cards).filter(id => ITEMS[id] && p.cards[id].due <= now); },
};

// ---------- Speech ----------
const Speech = {
  voice: null, checked: false, onchange: null, supported: 'speechSynthesis' in window,
  init() {
    if (!this.supported) return;
    const pick = () => {
      const vs = speechSynthesis.getVoices();
      this.voice = vs.find(v => /^ru([-_]|$)/i.test(v.lang) && v.localService) || vs.find(v => /^ru([-_]|$)/i.test(v.lang)) || null;
      if (this.voice) this.checked = true;
      if (this.onchange) this.onchange();
    };
    pick();
    setTimeout(() => { this.checked = true; if (this.onchange) this.onchange(); }, 1500);
    speechSynthesis.addEventListener ? speechSynthesis.addEventListener('voiceschanged', pick) : (speechSynthesis.onvoiceschanged = pick);
  },
  available() { return this.supported && !!this.voice; },
  say(text, rate) {
    if (!this.supported) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plain(text).replace(/…/g, ''));
    u.lang = 'ru-RU';
    if (this.voice) u.voice = this.voice;
    u.rate = rate || 0.85;
    speechSynthesis.speak(u);
  },
};

// ---------- Cloud sync (works on the Vercel deployment) ----------
function mergeProfile(a, b) {
  const newer = (b.updated || 0) > (a.updated || 0) ? b : a;
  for (const k of ['name', 'lang', 'rate', 'translit', 'lastLesson']) if (newer[k] !== undefined) a[k] = newer[k];
  for (const [g, v] of Object.entries(b.alpha || {})) if (v) a.alpha[g] = true;
  for (const [d, v] of Object.entries(b.days || {})) a.days[d] = { ...(a.days[d] || {}), ...v };
  for (const [id, c] of Object.entries(b.cards || {})) {
    const m = a.cards[id];
    if (!m || (c.reps || 0) > (m.reps || 0) || ((c.reps || 0) === (m.reps || 0) && c.due > m.due)) a.cards[id] = c;
  }
  a.updated = Math.max(a.updated || 0, b.updated || 0);
  return a;
}
const Sync = {
  enabled: /^https?:$/.test(location.protocol) && !/claude|localhost|127\.0\.0\.1/.test(location.hostname),
  status: 'idle', // idle | syncing | ok | off | offline | error
  onchange: null,
  timer: null,
  busy: false,
  set(st) { this.status = st; if (this.onchange) this.onchange(st); },
  async api(code, method = 'GET', body) {
    const r = await fetch('/api/sync?code=' + encodeURIComponent(code), {
      method, cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 503) { const e = new Error('off'); e.off = true; throw e; }
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  },
  fail(e) { this.set(e.off ? 'off' : (navigator.onLine === false ? 'offline' : 'error')); },
  async fetchRemote(code) { return (await this.api(code)).data; },
  schedule(p) {
    if (!this.enabled || !p || !p.sync) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.now(p), 1500);
  },
  // Pull, merge, push. Returns true if the local profile changed.
  async now(p) {
    if (!this.enabled || !p || !p.sync || this.busy) return false;
    this.busy = true; this.set('syncing');
    let changed = false;
    try {
      const remote = await this.fetchRemote(p.sync);
      if (remote) {
        const before = JSON.stringify(p);
        mergeProfile(p, remote);
        changed = JSON.stringify(p) !== before;
        Store.save(true);
      }
      const { id, ...data } = p;
      await this.api(p.sync, 'PUT', data);
      this.set('ok');
    } catch (e) { this.fail(e); }
    this.busy = false;
    return changed;
  },
};
