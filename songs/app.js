{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('pesni:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pesni:' + k, JSON.stringify(v)); } catch {} }
};

/* ---------- Transliteration ---------- */
const BASE = {
  es: {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'io',ж:'zh',з:'z',и:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'j',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:"'",э:'e',ю:'iu',я:'ia'},
  en: {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:"'",э:'e',ю:'yu',я:'ya'}
};
const VOWELS = 'аеёиоуыэюяьъ';
function translit(s, lang) {
  const m = BASE[lang]; let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i], lo = ch.toLowerCase();
    if (!(lo in m)) { out += ch; continue; }
    const prev = (s[i - 1] || '').toLowerCase(), next = (s[i + 1] || '').toLowerCase();
    let r = m[lo];
    if (lo === 'е' && (!/[а-яё]/.test(prev) || VOWELS.includes(prev))) r = lang === 'es' ? 'ie' : 'ye';
    if (lang === 'es' && lo === 'г' && (next === 'е' || next === 'и')) r = 'gu';
    if (ch !== lo && r) r = (s[i + 1] && s[i + 1] !== s[i + 1].toLowerCase()) ? r.toUpperCase() : r[0].toUpperCase() + r.slice(1);
    out += r;
  }
  return out;
}

/* ---------- Letter guide ---------- */
const HINT = {
  а:['a','a, as in father'], б:['b','b'], в:['v (como la v inglesa)','v'], г:['g de «gato»','g, as in go'], д:['d','d'],
  е:['ie (ye); tras consonante, e','ye as in yes; after a consonant, e'], ё:['io, siempre tónica','yo as in yolk, always stressed'],
  ж:['zh, como la «ll» argentina','zh, like s in pleasure'], з:['z zumbante (z inglesa)','z as in zoo'], и:['i','ee as in see'],
  й:['i corta, como en «hoy»','y as in boy'], к:['k','k'], л:['l','l'], м:['m','m'], н:['n','n'], о:['o (sin acento suena a)','o (unstressed sounds like a)'],
  п:['p','p'], р:['r vibrante, como «pero»','rolled r'], с:['s','s as in sun'], т:['t','t'], у:['u','oo as in food'], ф:['f','f'],
  х:['j de «jamón»','kh, like ch in loch'], ц:['ts','ts as in cats'], ч:['ch','ch as in chair'], ш:['sh, como «shhh»','sh as in shop'],
  щ:['sh larga y suave','long soft shh'], ъ:['signo duro: no suena, separa','hard sign: no sound, a tiny pause'],
  ы:['i oscura, entre i y u','like i in ill, said further back'], ь:['signo blando: suaviza la letra de antes','soft sign: softens the letter before'],
  э:['e','e as in met'], ю:['iu','yu as in you'], я:['ia','ya as in yard']
};
const TRAP = {в:'B',н:'H',р:'P',с:'C',у:'Y',х:'X',е:'E',ь:'b'};

/* ---------- State ---------- */
function ruskoLang() {
  try { const db = JSON.parse(localStorage.getItem('rusko.v1')); const p = db && db.profiles[db.current]; if (p && p.lang) return p.lang; } catch {}
  return (navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
}
const S = {
  lang: store.get('lang', ruskoLang()), showLat: store.get('lat', true), showTr: store.get('tr', true), vid: store.get('vid', 'big'),
  video: null, lyrics: null, lines: [], synced: false, tr: {}, busy: {}, offset: 0, active: -1, holdScroll: 0, duration: 0
};
let player = null, ytReady = false, pendingId = null;

/* ---------- UI helpers ---------- */
const status = t => { $('#status').textContent = t || ''; };
function applyPrefs() {
  document.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === S.lang));
  $('#latBtn').classList.toggle('on', S.showLat); $('#latBtn').setAttribute('aria-pressed', S.showLat);
  $('#trBtn').classList.toggle('on', S.showTr); $('#trBtn').setAttribute('aria-pressed', S.showTr);
  $('#trBtn').textContent = S.lang === 'es' ? 'Traducción' : 'Translation';
  document.body.classList.toggle('nolat', !S.showLat);
  document.body.classList.toggle('notr', !S.showTr);
  document.body.classList.remove('big', 'mini', 'audio'); document.body.classList.add(S.vid);
  $('#vidBtn').textContent = {big:'Video', mini:'Small video', audio:'No video'}[S.vid];
  $('#demoLat').textContent = translit('Привет, как дела?', S.lang);
  $('#demoTr').textContent = S.lang === 'es' ? 'Hola, ¿cómo estás?' : 'Hi, how are you?';
}
function showOffset() { $('#offset').textContent = 'sync ' + (S.offset > 0 ? '+' : '') + S.offset.toFixed(1).replace('.0', '') + 's'; }

/* ---------- Recent ---------- */
function renderRecent() {
  const list = store.get('recent', []);
  $('#recentWrap').hidden = !list.length;
  $('#recent').innerHTML = list.map((r, i) => `<button type="button" data-r="${i}"><span>${esc(r.title)}</span><small>${esc(r.author || '')}</small></button>`).join('');
}
function remember() {
  if (!S.video) return;
  const list = store.get('recent', []).filter(r => r.id !== S.video.id);
  list.unshift({ id: S.video.id, title: S.video.title, author: S.video.author });
  store.set('recent', list.slice(0, 30)); renderRecent();
}

/* ---------- YouTube ---------- */
function parseId(s) {
  s = s.trim();
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/);
  if (m) return m[1];
  return /^[\w-]{11}$/.test(s) ? s : null;
}
window.onYouTubeIframeAPIReady = () => { ytReady = true; if (pendingId) startVideo(pendingId); };
function loadYT() {
  if (document.getElementById('ytapi')) return;
  const t = document.createElement('script'); t.id = 'ytapi'; t.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(t);
}
function startVideo(id) {
  if (!ytReady) { pendingId = id; loadYT(); return; }
  pendingId = null;
  if (player && player.cueVideoById) { player.cueVideoById(id); return; }
  player = new YT.Player('yt', {
    videoId: id, width: '100%', height: '100%',
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
    events: {
      onStateChange: e => { if (e.data === 1) wake(); if (e.data === 1 || e.data === 5) S.duration = player.getDuration() || S.duration; },
      onError: e => status(e.data === 101 || e.data === 150
        ? 'This upload can’t play outside YouTube. Try another version of the song (a lyric video or the “Topic” audio upload).'
        : 'The video could not load. Check the link.')
    }
  });
}

async function openSong(id) {
  $('#home').hidden = true; $('#player').hidden = false;
  S.video = { id, title: '…', author: '' }; S.lines = []; S.tr = {}; S.busy = {}; S.lyrics = null; S.active = -1; S.duration = 0;
  S.offset = store.get('off:' + id, 0); showOffset();
  $('#title').textContent = 'Loading…'; $('#lyrics').innerHTML = ''; status('Finding the song…');
  startVideo(id);
  const meta = await videoMeta(id);
  S.video.title = meta.title || 'Unknown song'; S.video.author = meta.author || '';
  $('#title').textContent = S.video.title;
  remember();
  const saved = store.get('lyr:' + id, null);
  if (saved) { useLyrics(saved); return; }
  const q = buildQuery(meta.title || '', meta.author || '');
  const results = await searchLyrics(q);
  const best = pickBest(results);
  if (best) useLyrics(best, true);
  else { status('No lyrics found automatically.'); openFinder(q, results); }
}

async function videoMeta(id) {
  try {
    const r = await fetch('https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
    const j = await r.json();
    if (j.title) return { title: j.title, author: j.author_name };
  } catch {}
  for (let i = 0; i < 10; i++) {
    await new Promise(r => setTimeout(r, 500));
    try { const d = player && player.getVideoData && player.getVideoData(); if (d && d.title) return { title: d.title, author: d.author }; } catch {}
  }
  return {};
}
function clean(s) {
  return s.replace(/\(.*?\)|\[.*?\]|【.*?】/g, ' ')
    .replace(/official|music video|lyric video|lyrics?|клип|премьера|audio|video|hd|4k/ig, ' ')
    .replace(/\s+-\s+Topic$/i, '').replace(/vevo$/i, '').replace(/[|«»"“”]/g, ' ').replace(/\s+/g, ' ').trim();
}
function buildQuery(title, author) {
  const t = clean(title), a = clean(author);
  return /\s[-–—]\s/.test(t) ? t.replace(/\s[-–—]\s/, ' ') : (a + ' ' + t).trim();
}

/* ---------- Lyrics (LRCLIB) ---------- */
async function searchLyrics(q) {
  if (!q) return [];
  try {
    const r = await fetch('https://lrclib.net/api/search?q=' + encodeURIComponent(q));
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j) ? j.filter(x => !x.instrumental && (x.syncedLyrics || x.plainLyrics)).slice(0, 20) : [];
  } catch { return []; }
}
function pickBest(list) {
  if (!list.length) return null;
  const d = S.duration || (player && player.getDuration && player.getDuration()) || 0;
  return [...list].sort((a, b) => ((a.syncedLyrics ? 0 : 1000) + (d ? Math.abs(a.duration - d) : 0)) - ((b.syncedLyrics ? 0 : 1000) + (d ? Math.abs(b.duration - d) : 0)))[0];
}
function parseLRC(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const words = raw.replace(/\[[^\]]*\]/g, '').trim();
    if (!stamps.length || !words) continue;
    for (const s of stamps) out.push({ t: +s[1] * 60 + +s[2], ru: words });
  }
  return out.sort((a, b) => a.t - b.t);
}
function useLyrics(rec, save) {
  const synced = !!rec.syncedLyrics;
  S.synced = synced;
  S.lines = synced ? parseLRC(rec.syncedLyrics) : (rec.plainLyrics || '').split('\n').map(s => s.trim()).filter(Boolean).map(ru => ({ t: null, ru }));
  S.lyrics = { key: rec.id ? 'l' + rec.id : 'm' + S.video.id, label: [rec.artistName, rec.trackName].filter(Boolean).join(' – ') };
  if (save) store.set('lyr:' + S.video.id, { id: rec.id, artistName: rec.artistName, trackName: rec.trackName, syncedLyrics: rec.syncedLyrics || null, plainLyrics: rec.plainLyrics || null });
  S.tr = {}; S.busy = {}; S.active = -1;
  renderLyrics();
  status(synced ? '' : 'These lyrics have no timing, so they won’t scroll on their own.');
  translate(S.lang);
}

function lineHTML(l, i) {
  const ru = l.ru.split(/([А-Яа-яЁё]+(?:-[А-Яа-яЁё]+)*)/).map((p, j) => j % 2 ? `<span class="w" data-w="${esc(p)}">${esc(p)}</span>` : esc(p)).join('');
  return `<div class="line" data-i="${i}"><div class="ru">${ru}</div><div class="lat">${esc(translit(l.ru, S.lang))}</div><div class="tr">${esc((S.tr[S.lang] || [])[i] || '')}</div></div>`;
}
function renderLyrics() {
  const box = $('#lyrics');
  box.classList.toggle('plain', !S.synced);
  box.innerHTML = S.lines.map(lineHTML).join('') + `<p class="hint">Lyrics: ${esc(S.lyrics?.label || '')} · from LRCLIB</p>`;
  box.scrollTop = 0;
}
function paintLang() {
  const rows = document.querySelectorAll('#lyrics .line'), tr = S.tr[S.lang] || [];
  rows.forEach(r => { const i = +r.dataset.i; r.querySelector('.lat').textContent = translit(S.lines[i].ru, S.lang); r.querySelector('.tr').textContent = tr[i] || ''; });
}

/* ---------- Translation ---------- */
async function translate(lang) {
  if (!S.lines.length) return;
  const key = 'tr:' + S.lyrics.key + ':' + lang;
  const cached = store.get(key, null);
  if (cached && cached.length === S.lines.length) { S.tr[lang] = cached; paintLang(); return; }
  if (S.busy[lang]) return;
  S.busy[lang] = true;
  const songKey = S.lyrics.key;
  const uniq = [...new Set(S.lines.map(l => l.ru))];
  status(lang === 'es' ? 'Traduciendo…' : 'Translating…');
  let map = null;
  try {
    const r = await fetch('../api/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lines: uniq, lang }) });
    if (r.ok) { const j = await r.json(); if (Array.isArray(j.lines) && j.lines.length === uniq.length) map = new Map(uniq.map((u, i) => [u, j.lines[i]])); }
  } catch {}
  if (!map) map = await freeTranslate(uniq, lang, songKey);
  S.busy[lang] = false;
  if (S.lyrics?.key !== songKey) return;
  const arr = S.lines.map(l => map.get(l.ru) || '');
  S.tr[lang] = arr;
  if (arr.every(Boolean)) store.set(key, arr);
  if (lang === S.lang) {
    paintLang();
    status(!arr.some(Boolean) ? 'Translation is not available right now.' : S.synced ? '' : 'These lyrics have no timing, so they won’t scroll on their own.');
  }
}
async function freeTranslate(uniq, lang, songKey) {
  const map = new Map(); let i = 0;
  const work = async () => {
    while (i < uniq.length && S.lyrics?.key === songKey) {
      const u = uniq[i++];
      try {
        const r = await fetch('https://api.mymemory.translated.net/get?langpair=ru|' + lang + '&q=' + encodeURIComponent(u));
        const j = await r.json(); const t = j?.responseData?.translatedText;
        if (t && j.responseStatus == 200) map.set(u, t);
      } catch {}
      if (lang === S.lang) { S.tr[lang] = S.lines.map(l => map.get(l.ru) || ''); paintLang(); }
    }
  };
  await Promise.all([work(), work(), work()]);
  return map;
}

/* ---------- Sync loop ---------- */
setInterval(() => {
  if (!player || !player.getCurrentTime || !S.synced || !S.lines.length) return;
  const t = player.getCurrentTime() + S.offset;
  let a = -1;
  for (let i = 0; i < S.lines.length; i++) { if (S.lines[i].t <= t) a = i; else break; }
  if (a === S.active) return;
  S.active = a;
  document.querySelectorAll('#lyrics .line').forEach(r => { const i = +r.dataset.i; r.classList.toggle('on', i === a); r.classList.toggle('past', i < a); });
  const el = document.querySelector(`#lyrics .line[data-i="${a}"]`);
  if (el && Date.now() > S.holdScroll) {
    const box = $('#lyrics');
    box.scrollTop = el.offsetTop - box.offsetTop - box.clientHeight * 0.3;
  }
}, 150);
['touchstart', 'wheel'].forEach(ev => $('#lyrics').addEventListener(ev, () => { S.holdScroll = Date.now() + 4000; }, { passive: true }));

/* ---------- Keep screen on ---------- */
let lock = null;
async function wake() { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && player) wake(); });

/* ---------- Sheets ---------- */
function openSheet(html) { const s = $('#sheet'); s.innerHTML = html; s.hidden = false; }
function closeSheet() { $('#sheet').hidden = true; }
function openLetters(word) {
  const lo = word.toLowerCase();
  const cells = [...lo].filter(c => HINT[c]).map(c => {
    const [es, en] = HINT[c];
    return `<div class="let"><div class="c">${c.toUpperCase()}${c}</div><div class="l">${esc(BASE[S.lang][c] || '—')}</div><div class="h">${esc(S.lang === 'es' ? es : en)}</div>${TRAP[c] ? `<span class="trap">${S.lang === 'es' ? 'no es' : 'not'} ${TRAP[c]}</span>` : ''}</div>`;
  }).join('');
  openSheet(`<div class="top"><div><b>${esc(word)}</b><div class="lat">${esc(translit(word, S.lang))}</div></div><button class="x" type="button" data-close aria-label="Close">✕</button></div>
    <div class="letters">${cells}</div>
    ${'speechSynthesis' in window ? `<button class="speak" type="button" data-say="${esc(word)}">${S.lang === 'es' ? 'Escuchar' : 'Hear it'}</button>` : ''}`);
}
function openFinder(q, results) {
  const list = (results || []).map((r, i) => `<button type="button" data-pick="${i}">${esc(r.trackName)} <span class="tag">${r.syncedLyrics ? 'synced' : 'no timing'}</span><br><small>${esc(r.artistName)} · ${Math.floor(r.duration / 60)}:${String(Math.round(r.duration % 60)).padStart(2, '0')}</small></button>`).join('');
  openSheet(`<div class="top"><b style="font-size:20px">Find the lyrics</b><button class="x" type="button" data-close aria-label="Close">✕</button></div>
    <form class="find" id="find"><input id="findQ" value="${esc(q)}" placeholder="Artist and song name" aria-label="Search lyrics"><button type="submit">Search</button></form>
    <div class="results">${list || '<p class="hint">Nothing found. Try the artist and song name, in Russian or Latin letters.</p>'}</div>
    <details class="manual" style="margin-top:14px"><summary style="min-height:44px;display:flex;align-items:center;color:var(--dim)">Paste the lyrics myself</summary>
      <textarea id="manualTxt" placeholder="One line per row"></textarea><button class="speak" type="button" id="manualGo">Use these lyrics</button></details>`);
  finderResults = results || [];
}
let finderResults = [];

/* ---------- Events ---------- */
$('#go').addEventListener('submit', e => {
  e.preventDefault();
  const id = parseId($('#url').value);
  if (!id) { $('#url').value = ''; $('#url').placeholder = 'That doesn’t look like a YouTube link'; return; }
  $('#url').value = ''; $('#url').blur(); openSong(id);
});
$('#recent').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) openSong(store.get('recent', [])[+b.dataset.r].id); });
document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => { S.lang = b.dataset.lang; store.set('lang', S.lang); applyPrefs(); paintLang(); translate(S.lang); }));
$('#latBtn').addEventListener('click', () => { S.showLat = !S.showLat; store.set('lat', S.showLat); applyPrefs(); });
$('#trBtn').addEventListener('click', () => { S.showTr = !S.showTr; store.set('tr', S.showTr); applyPrefs(); });
$('#vidBtn').addEventListener('click', () => { S.vid = { big: 'mini', mini: 'audio', audio: 'big' }[S.vid]; store.set('vid', S.vid); applyPrefs(); });
const nudge = d => { S.offset = Math.round((S.offset + d) * 10) / 10; if (S.video) store.set('off:' + S.video.id, S.offset); showOffset(); S.active = -2; };
$('#earlier').addEventListener('click', () => nudge(-0.5));
$('#later').addEventListener('click', () => nudge(0.5));
$('#changeBtn').addEventListener('click', async () => {
  const q = buildQuery(S.video?.title || '', S.video?.author || '');
  openFinder(q, []); $('.results').innerHTML = '<p class="hint">Searching…</p>';
  const res = await searchLyrics(q); openFinder(q, res);
});
$('#lyrics').addEventListener('click', e => {
  const w = e.target.closest('.w'); if (w) { openLetters(w.dataset.w); return; }
  const l = e.target.closest('.line');
  if (l && S.synced && player && player.seekTo) { player.seekTo(Math.max(0, S.lines[+l.dataset.i].t - S.offset), true); player.playVideo(); }
});
$('#sheet').addEventListener('click', e => {
  if (e.target.closest('[data-close]')) return closeSheet();
  const say = e.target.closest('[data-say]');
  if (say) { try { const u = new SpeechSynthesisUtterance(say.dataset.say); u.lang = 'ru-RU'; u.rate = 0.8; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} return; }
  const p = e.target.closest('[data-pick]');
  if (p) { useLyrics(finderResults[+p.dataset.pick], true); closeSheet(); return; }
  if (e.target.id === 'manualGo') {
    const txt = $('#manualTxt').value.trim(); if (!txt) return;
    const synced = /\[\d+:\d+/.test(txt);
    useLyrics(synced ? { syncedLyrics: txt } : { plainLyrics: txt }, true); closeSheet();
  }
});
$('#sheet').addEventListener('submit', async e => {
  e.preventDefault(); const q = $('#findQ').value.trim();
  $('.results').innerHTML = '<p class="hint">Searching…</p>';
  openFinder(q, await searchLyrics(q));
});

$('#homeBtn').addEventListener('click', () => { if (player && player.pauseVideo) player.pauseVideo(); $('#player').hidden = true; $('#home').hidden = false; closeSheet(); renderRecent(); });

/* Share target / ?v= links */
const qs = new URLSearchParams(location.search);
const shared = qs.get('v') || parseId(qs.get('url') || qs.get('text') || '');

applyPrefs(); renderRecent();
if (shared) openSong(shared);
window.pesni = { useLyrics, S, translit };
}
