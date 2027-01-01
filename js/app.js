// RUSKO — screens, lessons and games.

const app = document.getElementById('app');
let P = null;            // current profile
let actions = {};        // click handlers for the current screen
let view = '';           // current screen name
let returnTab = 'home';  // where "close" goes

const $ = s => app.querySelector(s);
const t = k => ((I18N[P ? P.lang : 'en'] || I18N.en)[k] ?? I18N.en[k] ?? k);
const L = obj => obj[P ? P.lang : 'en'] || obj.en;
const say = text => Speech.say(text, P ? P.rate : 0.9);
const spk = (text, cls = '') => `<button class="spk ${cls}" data-act="say" data-t="${esc(text)}" aria-label="Play audio">🔊</button>`;
const tr = s => (P && P.translit) ? `<div class="tr">${esc(translit(s))}</div>` : '';
const wordItem = w => ITEMS['W:' + bare(w[0])];
const exMeaning = w => w[P.lang === 'es' ? 2 : 1];
const letterCode = it => it.sign ? t(it.sign === 'hard' ? 'hardSign' : 'softSign') : it.code;
const quit = () => go(returnTab);

app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const a = el.dataset.act;
  if (a === 'say') { e.stopPropagation(); say(el.dataset.t); return; }
  if (a === 'tab') { go(el.dataset.tab); return; }
  if (actions[a]) actions[a](el, e);
});

function render(html, acts = {}, tab = null) {
  actions = acts;
  app.innerHTML = `<main class="screen${tab ? ' has-nav' : ''}">${html}</main>${tab ? nav(tab) : ''}`;
  window.scrollTo(0, 0);
}

function nav(tab) {
  const tabs = [['home', '🏠', 'tabHome'], ['course', '📚', 'tabCourse'], ['games', '🎲', 'tabGames'], ['watch', '📺', 'tabWatch'], ['songs', '🎵', 'tabSongs'], ['me', '👤', 'tabMe']];
  return `<nav class="tabs">${tabs.map(([id, ic, k]) =>
    `<button class="${id === tab ? 'on' : ''}" data-act="tab" data-tab="${id}"><span>${ic}</span>${t(k)}</button>`).join('')}</nav>`;
}

function go(tab) {
  if (tab === 'songs') { location.href = 'songs/'; return; }
  returnTab = tab;
  ({ home: Home, course: Course, games: Games, watch: Watch, me: Me }[tab] || Home)();
}

const sessHead = pct => `<div class="sess-head"><button class="x" data-act="quit" aria-label="Close">✕</button><div class="bar"><i style="width:${Math.round(pct * 100)}%"></i></div></div>`;

function voiceWarn() {
  return (!Speech.supported || (Speech.checked && !Speech.voice)) ? `<div class="warn">🔇 ${t('noVoice')}</div>` : '';
}

function uniqueOpts(answer, pool, n = 4) {
  const others = shuffle([...new Set(pool)].filter(x => x !== answer)).slice(0, n - 1);
  const list = shuffle([answer, ...others]);
  return { list, answer: list.indexOf(answer) };
}

function highlight(w, letter) {
  let out = '';
  for (let k = 0; k < w.length; k++) {
    const c = w[k];
    if (c === '+') continue;
    let s = esc(c) + (w[k + 1] === '+' ? STRESS : '');
    if (c.toLowerCase() === letter.toLowerCase()) s = `<mark>${s}</mark>`;
    out += s;
  }
  return out;
}

// Word-ending patterns (units with `patterns`): find the one a word uses, and mark that ending.
const patternOf = (u, w) => (u.patterns || []).filter(p => bare(w).endsWith(p.end)).sort((a, b) => b.end.length - a.end.length)[0];
function markEnd(w, end) {
  let n = 0, k = w.length;
  while (k > 0 && n < end.length) { k--; if (w[k] !== '+') n++; }
  return `${esc(ru(w.slice(0, k)))}<mark>${esc(ru(w.slice(k)))}</mark>`;
}
const ruP = (u, w) => { const p = patternOf(u, w); return p ? markEnd(w, p.end) : ru(w); };
const patLine = p => `<span class="cyr-end">-${esc(p.end)}</span><span class="arrow">→</span><b>${esc(p[P.lang] || p.en)}</b>`;
const patternTable = (ps, withNotes = true) => `<div class="patterns">${ps.map(p =>
  `<div class="pat">${patLine(p)}${withNotes && p.note ? `<small>${esc(L(p.note))}</small>` : ''}</div>`).join('')}</div>`;

const lessonById = id => ALPHABET_GROUPS.find(g => g.id === id) || UNITS.find(u => u.id === id);
const videoLink = (lesson, label) => lesson && lesson.video
  ? `<a class="vlink" href="${esc(ytSearch(L(lesson.video)))}" target="_blank" rel="noopener"><span>📺</span><span class="grow"><b>${esc(label)}</b><small>${label === L(lesson.title) ? '' : esc(L(lesson.title)) + ' · '}YouTube</small></span><span>↗</span></a>` : '';

// ---------------- Profiles ----------------
function Profiles() {
  view = 'profiles';
  const list = Store.profiles();
  if (!list.length) return NewProfile(false);
  render(`<div class="brand">РУСКО<small>RUSKO</small></div>
    <h2 class="center">${t('whoIsLearning')}</h2>
    <div class="list">${list.map(p => `<button class="row" data-act="pick" data-id="${esc(p.id)}">
      <span class="avatar">${esc(p.name.charAt(0).toUpperCase())}</span><span class="grow"><b>${esc(p.name)}</b></span>
      <span class="muted">${p.lang.toUpperCase()}</span><span>›</span></button>`).join('')}</div>
    <button class="btn ghost" data-act="new">+ ${t('addProfile')}</button>`, {
    pick: el => { Store.use(el.dataset.id); P = Store.current(); go('home'); syncAndRefresh(); },
    new: () => NewProfile(true),
  });
}

function NewProfile(canCancel) {
  view = 'new-profile';
  let lang = P ? P.lang : ((navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en');
  let name = '';
  const draw = () => {
    const T = k => I18N[lang][k];
    render(`<div class="brand">РУСКО<small>${T('appTagline')}</small></div>
      <div class="card">
        <h2>${T('welcomeTitle')}</h2>
        <p class="muted">${T('welcomeText')}</p>
        <label class="lbl" for="nm">${T('yourName')}</label>
        <input id="nm" maxlength="20" autocomplete="off" value="${esc(name)}">
        <label class="lbl">${T('appLanguage')}</label>
        <div class="seg"><button data-act="lang" data-l="en" class="${lang === 'en' ? 'on' : ''}">English</button><button data-act="lang" data-l="es" class="${lang === 'es' ? 'on' : ''}">Español</button></div>
        <button class="btn primary" data-act="create">${T('create')}</button>
        ${canCancel ? `<button class="btn ghost" data-act="cancel">${T('back')}</button>` : ''}
      </div>
      ${Sync.enabled ? `<div class="card" style="margin-top:14px">
        <b>${T('haveCode')}</b>
        <input id="code" class="code-in" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="abcd-efgh-jkmn">
        <div class="err-msg" id="cerr"></div>
        <button class="btn" data-act="usecode">${T('useCode')}</button>
      </div>` : ''}`, {
      usecode: async el => {
        const code = $('#code').value.trim().toLowerCase();
        if (!code) return;
        el.textContent = T('linking'); el.disabled = true;
        try {
          const remote = await Sync.fetchRemote(code);
          if (!remote) throw new Error('nf');
          P = Store.createFrom(remote, code); Sync.now(P); go('home');
        } catch (e) {
          el.textContent = T('useCode'); el.disabled = false;
          $('#cerr').textContent = e.off ? T('syncOff') : T('codeNotFound');
        }
      },
      lang: el => { name = $('#nm').value; lang = el.dataset.l; draw(); },
      create: () => {
        const n = $('#nm').value.trim();
        if (!n) { $('#nm').classList.add('err'); $('#nm').focus(); return; }
        P = Store.create(n, lang); go('home');
      },
      cancel: () => Profiles(),
    });
  };
  draw();
}

// ---------------- Home ----------------
function nextStep() {
  for (const g of ALPHABET_GROUPS) if (!P.alpha[g.id]) return { type: 'alpha', g };
  for (const u of UNITS) if (u.words.some(w => !P.cards[wordItem(w).id])) return { type: 'unit', u };
  return null;
}

function Home() {
  view = 'home';
  const n = nextStep();
  const due = SRS.dueList(P).length;
  const d = P.days[todayKey()] || {};
  const st = currentStreak(P);
  const learnLabel = !n ? t('allLearned') : n.type === 'alpha' ? `${t('alphabet')}: ${L(n.g.title)}` : `${n.u.icon} ${L(n.u.title)}`;
  const words = Object.keys(P.cards).filter(id => id.startsWith('W:')).length;
  const groups = ALPHABET_GROUPS.filter(g => P.alpha[g.id]).length;
  let date = '';
  try { date = new Date().toLocaleDateString(P.lang === 'es' ? 'es-ES' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { }
  render(`
    <header class="top">
      <div><div class="muted small cap">${esc(date)}</div><h1>${t('hi')}, ${esc(P.name)}!</h1></div>
      <div class="streak ${st ? '' : 'off'}">🔥 ${st}<small>${t('streak')}</small></div>
    </header>
    ${voiceWarn()}
    <h3>${t('today')}</h3>
    <button class="session learn ${d.learn ? 'done' : ''}" data-act="learn" ${n ? '' : 'disabled'}>
      <span class="ico">☀️</span><span class="grow"><b>${t('learnSession')}</b><small>${esc(learnLabel)}</small></span><span class="chk">${d.learn ? '✓' : '›'}</span>
    </button>
    ${videoLink(d.learn && P.lastLesson ? lessonById(P.lastLesson) : (n && (n.g || n.u)), t('videoToday'))}
    <button class="session review ${d.review ? 'done' : ''}" data-act="review">
      <span class="ico">🌙</span><span class="grow"><b>${t('reviewSession')}</b><small>${due} ${t('due')} · ${t('reviewSub')}</small></span><span class="chk">${d.review ? '✓' : '›'}</span>
    </button>
    <h3>${t('stats')}</h3>
    <div class="stats">
      <div><b>${groups}/${ALPHABET_GROUPS.length}</b><small>${t('lettersDone')}</small></div>
      <div><b>${words}</b><small>${t('words')} ${t('learned')}</small></div>
    </div>
    <p class="muted small center">${t('install')}</p>`, {
    learn: () => { if (n) n.type === 'alpha' ? AlphaLesson(n.g) : WordLesson(n.u); },
    review: () => Review(),
  }, 'home');
}

// ---------------- Course ----------------
function Course() {
  view = 'course';
  render(`<h1>${t('tabCourse')}</h1>
    <h3>${t('alphabet')} · 33 ${t('letters')}</h3>
    <div class="list">${ALPHABET_GROUPS.map((g, k) => `<button class="row" data-act="alpha" data-k="${k}">
      <span class="badge ${P.alpha[g.id] ? 'ok' : ''}">${P.alpha[g.id] ? '✓' : k + 1}</span>
      <span class="grow"><b>${esc(L(g.title))}</b><small class="cyr">${g.letters.join(' ')}</small></span><span>›</span></button>`).join('')}</div>
    <h3>${t('words')}</h3>
    <div class="list">${UNITS.map((u, k) => {
      const n = u.words.filter(w => P.cards[wordItem(w).id]).length;
      return `<button class="row" data-act="unit" data-k="${k}"><span class="badge">${u.icon}</span>
        <span class="grow"><b>${t('unit')} ${k + 1}: ${esc(L(u.title))}</b><small>${n}/${u.words.length} ${t('learned')}</small>
        <span class="mini"><i style="width:${Math.round(n / u.words.length * 100)}%"></i></span></span><span>›</span></button>`;
    }).join('')}
    ${COMING_SOON.map((u, k) => `<div class="row dim"><span class="badge">${u.icon}</span><span class="grow"><b>${t('unit')} ${UNITS.length + k + 1}: ${esc(L(u.title))}</b><small>${t('comingSoon')}</small></span></div>`).join('')}
    </div>`, {
    alpha: el => AlphaLesson(ALPHABET_GROUPS[+el.dataset.k]),
    unit: el => UnitView(UNITS[+el.dataset.k]),
  }, 'course');
}

function UnitView(u) {
  view = 'unit';
  const pool = u.words.map(wordItem);
  const left = pool.filter(it => !P.cards[it.id]).length;
  render(`<div class="sub-head"><button class="x" data-act="back" aria-label="Back">‹</button><h2>${u.icon} ${esc(L(u.title))}</h2></div>
    <div class="btn-row">
      ${left ? `<button class="btn primary" data-act="learn">${t('learnNew')} (${left})</button>` : ''}
      <button class="btn" data-act="practice">${t('practiceUnit')}</button>
    </div>
    ${videoLink(u, t('watchVideo'))}
    ${u.patterns ? `${u.intro ? `<p class="muted">${esc(L(u.intro))}</p>` : ''}<h3>${t('endings')}</h3>${patternTable(u.patterns)}<h3>${t('words')}</h3>` : ''}
    <div class="list words">${pool.map(it => `<div class="row">
      <span class="dot ${P.cards[it.id] ? 'on' : ''}"></span>
      <span class="grow"><span class="ru-word">${ruP(u, it.ru)}</span>${tr(it.ru)}<small>${esc(it[P.lang])}</small></span>${spk(it.ru)}</div>`).join('')}</div>`, {
    back: () => go('course'),
    learn: () => WordLesson(u),
    practice: () => {
      const items = sample(pool, 10);
      Quiz(items.map((it, k) => k % 2 ? mcRussian(it, pool) : mcMeaning(it, pool)), {
        onDone: (s, tot) => Result({ emoji: '📘', title: t('allDone'), score: s, total: tot,
          buttons: [[t('close'), () => UnitView(u)]] }),
      });
    },
  }, 'course');
}

// ---------------- Lessons ----------------
function AlphaLesson(g) {
  view = 'session';
  const letters = g.letters;
  let i = -1;
  const show = () => {
    if (i === -1) {
      render(`${sessHead(0)}
        <div class="center lesson-intro">
          <div class="eyebrow">${t('alphabet')}</div><h1>${esc(L(g.title))}</h1><p>${esc(L(g.intro))}</p>
          <div class="letter-strip">${letters.map(l => `<span>${l}</span>`).join('')}</div>
        </div>
        <button class="btn primary bottom" data-act="next">${t('start')}</button>`, { quit, next: () => { i++; show(); } });
      return;
    }
    if (i >= letters.length) return alphaQuiz(g);
    const it = ITEMS['L:' + letters[i]];
    render(`${sessHead((i + 1) / (letters.length + 1))}
      <div class="letter-card">
        <div class="big-letter">${it.letter}${it.letter.toLowerCase()}</div>
        <div class="code">${esc(letterCode(it))}</div>
        <p class="sound">${esc(L(it.sound))}</p>
        <div class="example">
          <div class="eyebrow">${t('example')}</div>
          <div class="ru-word big">${highlight(it.word[0], it.letter)}</div>
          ${spk(it.word[0])}${tr(it.word[0])}
          <div class="mean">${esc(exMeaning(it.word))}</div>
        </div>
      </div>
      <button class="btn primary bottom" data-act="next">${t('next')}</button>`, { quit, next: () => { i++; show(); } });
    say(it.word[0]);
  };
  show();
}

function alphaQuiz(g) {
  const idx = ALPHABET_GROUPS.indexOf(g);
  const upTo = ALPHABET_GROUPS.slice(0, idx + 1);
  const poolLetters = upTo.flatMap(x => x.letters).map(l => ITEMS['L:' + l]);
  const readPool = upTo.flatMap(x => x.read);
  const qs = g.letters.map(l => {
    const it = ITEMS['L:' + l];
    const o = uniqueOpts(letterCode(it), poolLetters.map(letterCode));
    return { prompt: `<div class="q-label">${t('whatSound')}</div><div class="big-letter sm">${l}${l.toLowerCase()}</div>`,
      options: o.list.map(esc), answer: o.answer, itemId: it.id, after: it.word[0] };
  });
  for (const w of sample(g.read, 4)) {
    const o = uniqueOpts(translit(w[0]), readPool.map(x => translit(x[0])));
    qs.push({ prompt: `<div class="q-label">${t('readWord')}</div><div class="ru-word big">${ru(w[0])}</div>`,
      options: o.list.map(esc), answer: o.answer, after: w[0], reveal: esc(exMeaning(w)) });
  }
  Quiz(shuffle(qs), {
    onDone: (score, total) => {
      const pass = score / total >= 0.8;
      if (pass) { P.alpha[g.id] = true; g.letters.forEach(l => SRS.add(P, 'L:' + l)); }
      P.lastLesson = g.id; markSession(P, 'learn');
      Result({ video: g, emoji: pass ? '🎉' : '💪', title: pass ? t('lessonDone') : t('score'), text: pass ? t('groupPassed') : t('groupRetry'), score, total,
        buttons: pass ? [[t('continue'), quit]] : [[t('retry'), () => alphaQuiz(g)], [t('close'), quit]] });
    },
  });
}

function mcMeaning(it, pool) {
  const o = uniqueOpts(esc(it[P.lang]), pool.map(x => esc(x[P.lang])));
  return { prompt: `<div class="q-label">${t('whatMeans')}</div><div class="ru-word big">${ru(it.ru)}</div>${spk(it.ru)}${tr(it.ru)}`,
    options: o.list, answer: o.answer, itemId: it.id, say: it.ru };
}
function mcRussian(it, pool) {
  const o = uniqueOpts(ru(it.ru), pool.map(x => ru(x.ru)));
  return { prompt: `<div class="q-label">${t('howSay')}</div><div class="mean big">${esc(it[P.lang])}</div>`,
    options: o.list, answer: o.answer, itemId: it.id, after: it.ru };
}

function WordLesson(u) {
  view = 'session';
  const pool = u.words.map(wordItem);
  const items = pool.filter(it => !P.cards[it.id]).slice(0, 6);
  if (!items.length) return UnitView(u);
  // Pattern units open with the endings this lesson uses.
  const used = (u.patterns || []).filter(p => items.some(it => patternOf(u, it.ru) === p));
  let i = used.length ? -1 : 0;
  const show = () => {
    if (i === -1) {
      render(`${sessHead(0)}
        <div class="center lesson-intro">
          <div class="eyebrow">${esc(L(u.title))}</div><h1>${t('endingsTitle')}</h1><p>${t('endingsIntro')}</p>
          ${patternTable(used)}
        </div>
        <button class="btn primary bottom" data-act="next">${t('start')}</button>`, { quit, next: () => { i++; show(); } });
      return;
    }
    if (i >= items.length) {
      return Quiz(shuffle(items.map(it => mcMeaning(it, pool))), {
        requeue: true,
        progressStart: 0.5,
        onDone: (score, total) => {
          items.forEach(it => SRS.add(P, it.id));
          P.lastLesson = u.id; markSession(P, 'learn');
          Result({ video: u, emoji: '🎉', title: t('lessonDone'), text: `+${items.length} ${t('words')}`, score, total, buttons: [[t('continue'), quit]] });
        },
      });
    }
    const it = items[i];
    const pat = patternOf(u, it.ru);
    render(`${sessHead(i / (items.length * 2))}
      <div class="word-card">
        <div class="eyebrow">${esc(L(u.title))} · ${i + 1}/${items.length}</div>
        <div class="ru-word big">${ruP(u, it.ru)}</div>
        ${spk(it.ru)}${tr(it.ru)}
        <div class="mean big">${esc(it[P.lang])}</div>
        ${pat ? `<div class="pat inline">${patLine(pat)}</div>` : ''}
      </div>
      <button class="btn primary bottom" data-act="next">${t('next')}</button>`, { quit, next: () => { i++; show(); } });
    say(it.ru);
  };
  show();
}

// Generic multiple-choice runner.
// q = { prompt, options[html], answer, itemId?, say?, after?, reveal? }
function Quiz(qs, { onDone, requeue = false, progressStart = 0 }) {
  view = 'session';
  const queue = qs.slice();
  const total = qs.length;
  let score = 0, answered = 0;
  const show = () => {
    if (!queue.length) return onDone(score, total);
    const q = queue[0];
    let locked = false;
    const pct = progressStart + (1 - progressStart) * answered / (answered + queue.length);
    render(`${sessHead(pct)}
      <div class="q">${q.prompt}</div>
      <div class="opts">${q.options.map((o, k) => `<button class="opt" data-act="pick" data-k="${k}">${o}</button>`).join('')}</div>
      <div class="feedback" id="fb"></div>`, {
      quit,
      pick: el => {
        if (locked) return;
        locked = true;
        const k = +el.dataset.k, ok = k === q.answer;
        const btns = app.querySelectorAll('.opt');
        btns[q.answer].classList.add('right');
        if (!ok) el.classList.add('wrong');
        btns.forEach(b => { b.disabled = true; });
        if (q.after) say(q.after);
        if (ok) { if (!q.retry) score++; }
        else {
          if (q.itemId) SRS.lapse(P, q.itemId);
          if (requeue && !q.retry) queue.push({ ...q, retry: true });
        }
        queue.shift(); answered++;
        $('#fb').innerHTML = `<div class="${ok ? 'ok' : 'bad'}">${ok ? t('correct') : `${t('wrongWas')}: ${q.options[q.answer]}`}${q.reveal ? ` · ${q.reveal}` : ''}</div>
          <button class="btn primary" data-act="next">${t('next')}</button>`;
      },
      next: show,
    });
    if (q.say) say(q.say);
  };
  show();
}

function Result({ emoji, title, text = '', score, total, buttons, video }) {
  view = 'session';
  const acts = {};
  buttons.forEach((b, k) => { acts['b' + k] = b[1]; });
  render(`<div class="result">
      <div class="emoji">${emoji}</div>
      <h1>${esc(title)}</h1>
      ${score !== undefined ? `<div class="score">${score}/${total}</div>` : ''}
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${videoLink(video, t('watchVideo'))}
      ${buttons.map((b, k) => `<button class="btn ${k ? 'ghost' : 'primary'}" data-act="b${k}">${esc(b[0])}</button>`).join('')}
    </div>`, acts);
}

// ---------------- Review ----------------
function Review() {
  view = 'session';
  const due = shuffle(SRS.dueList(P)).slice(0, 40);
  if (!due.length) {
    return Result({ emoji: '✨', title: t('nothingDue'), text: t('nothingDueSub'),
      buttons: [[t('playGame'), randomGame], [t('close'), quit]] });
  }
  const queue = due.slice();
  const total = due.length;
  let done = 0, revealed = false;
  const show = () => {
    if (!queue.length) {
      markSession(P, 'review');
      return Result({ emoji: '🌙', title: t('reviewDone'), text: `${total} ${t('reviewedN')}`,
        buttons: [[t('playGame'), randomGame], [t('finish'), quit]] });
    }
    const id = queue[0], it = ITEMS[id];
    const isL = it.kind === 'letter';
    const sayText = isL ? it.word[0] : it.ru;
    const front = isL ? `<div class="big-letter">${it.letter}${it.letter.toLowerCase()}</div>` : `<div class="ru-word big">${ru(it.ru)}</div>`;
    const back = isL
      ? `<div class="code">${esc(letterCode(it))}</div><p class="sound">${esc(L(it.sound))}</p><div class="ru-word">${highlight(it.word[0], it.letter)}</div>${tr(it.word[0])}<div class="mean">${esc(exMeaning(it.word))}</div>`
      : `${tr(it.ru)}<div class="mean big">${esc(it[P.lang])}</div>`;
    render(`${sessHead(done / (done + queue.length))}
      <div class="flash ${revealed ? 'open' : ''}" data-act="reveal">
        ${front}${spk(sayText)}
        <div class="back">${revealed ? back : `<div class="muted">${t('tapToReveal')}</div>`}</div>
      </div>
      ${revealed ? `<div class="grades">
        <button class="g0" data-act="g" data-g="0">${t('again')}</button>
        <button class="g1" data-act="g" data-g="1">${t('good')}</button>
        <button class="g2" data-act="g" data-g="2">${t('easy')}</button></div>` : ''}`, {
      quit,
      reveal: () => { if (!revealed) { revealed = true; show(); if (isL) say(sayText); } },
      g: el => {
        const g = +el.dataset.g;
        SRS.grade(P, id, g);
        queue.shift();
        if (g === 0) queue.push(id); else done++;
        revealed = false;
        show();
      },
    });
    if (!revealed && !isL) say(it.ru);
  };
  show();
}

// ---------------- Games ----------------
const GAMES = [
  { id: 'match', icon: '🧩', name: 'gMatch', sub: 'gMatchSub', run: () => MatchGame() },
  { id: 'listen', icon: '👂', name: 'gListen', sub: 'gListenSub', run: () => ListenGame() },
  { id: 'build', icon: '🔤', name: 'gBuild', sub: 'gBuildSub', run: () => BuildGame() },
  { id: 'quiz', icon: '⚡', name: 'gQuiz', sub: 'gQuizSub', run: () => QuickQuiz() },
];
const learnedWords = () => Object.keys(P.cards).filter(id => id.startsWith('W:') && ITEMS[id]).map(id => ITEMS[id]);
const gamePool = () => { const l = learnedWords(); return l.length >= 6 ? l : UNITS[0].words.map(wordItem); };
const okBuild = it => { const b = bare(it.ru); return !b.includes(' ') && b.length >= 2 && b.length <= 10; };

function randomGame() {
  const g = GAMES.filter(x => x.id !== 'listen' || Speech.available());
  sample(g, 1)[0].run();
}

function gameEnd(score, total, again) {
  Result({ emoji: score / total >= 0.8 ? '🏆' : '👍', title: t('allDone'), score, total,
    buttons: [[t('playAgain'), again], [t('close'), quit]] });
}

function Games() {
  view = 'games';
  render(`<h1>${t('tabGames')}</h1>
    ${voiceWarn()}
    <div class="grid">${GAMES.map(g => `<button class="tile" data-act="play" data-g="${g.id}">
      <span class="ico">${g.icon}</span><b>${t(g.name)}</b><small>${t(g.sub)}</small></button>`).join('')}</div>
    ${learnedWords().length < 6 ? `<p class="muted small">${t('gamesPoolNote')}</p>` : ''}`, {
    play: el => GAMES.find(g => g.id === el.dataset.g).run(),
  }, 'games');
}

function MatchGame() {
  view = 'session';
  const items = sample(gamePool(), 6);
  const left = shuffle(items), right = shuffle(items);
  const matched = new Set();
  let selL = null, selR = null, mistakes = 0, wrong = null;
  const draw = () => {
    const cls = (side, id) => [matched.has(id) ? 'gone' : '', (side === 'l' ? selL : selR) === id ? 'sel' : '',
      wrong && wrong[side] === id ? 'wrong' : ''].join(' ');
    render(`${sessHead(matched.size / items.length)}
      <div class="q-label center">${t('tapPairs')}</div>
      <div class="match">
        <div>${left.map(it => `<button class="tile-m ru-word ${cls('l', it.id)}" data-act="l" data-id="${esc(it.id)}" ${matched.has(it.id) ? 'disabled' : ''}>${ru(it.ru)}</button>`).join('')}</div>
        <div>${right.map(it => `<button class="tile-m ${cls('r', it.id)}" data-act="r" data-id="${esc(it.id)}" ${matched.has(it.id) ? 'disabled' : ''}>${esc(it[P.lang])}</button>`).join('')}</div>
      </div>`, {
      quit,
      l: el => { selL = el.dataset.id; say(ITEMS[selL].ru); check(); },
      r: el => { selR = el.dataset.id; check(); },
    });
  };
  const check = () => {
    wrong = null;
    if (selL && selR) {
      if (selL === selR) {
        matched.add(selL);
        selL = selR = null;
        if (matched.size === items.length) { draw(); setTimeout(() => gameEnd(items.length, items.length + mistakes, MatchGame), 450); return; }
      } else {
        mistakes++;
        SRS.lapse(P, selL);
        wrong = { l: selL, r: selR };
        selL = selR = null;
      }
    }
    draw();
  };
  draw();
}

function ListenGame() {
  if (!Speech.available()) {
    return Result({ emoji: '🔇', title: t('gListen'), text: t('noVoice'), buttons: [[t('close'), quit]] });
  }
  const pool = gamePool();
  const items = sample(pool, 8);
  const qs = items.map(it => {
    const o = uniqueOpts(ru(it.ru), pool.map(x => ru(x.ru)));
    return { prompt: `<div class="q-label">${t('listenPick')}</div>${spk(it.ru, 'huge')}`,
      options: o.list, answer: o.answer, say: it.ru, itemId: it.id, reveal: esc(it[P.lang]) };
  });
  Quiz(qs, { onDone: (s, tot) => gameEnd(s, tot, ListenGame) });
}

function BuildGame() {
  view = 'session';
  let pool = gamePool().filter(okBuild);
  if (pool.length < 4) pool = UNITS.flatMap(u => u.words).map(wordItem).filter(okBuild);
  const items = sample(pool, 6);
  let i = 0, score = 0, typed = [], tiles = [], state = null;
  const setup = () => {
    tiles = shuffle([...bare(items[i].ru)].map(c => ({ c, used: false })));
    typed = []; state = null;
  };
  const draw = () => {
    const it = items[i];
    const target = [...bare(it.ru)];
    render(`${sessHead(i / items.length)}
      <div class="q">
        <div class="q-label">${t('buildWord')}</div>
        <div class="mean big">${esc(it[P.lang])}</div>${spk(it.ru)}
      </div>
      <div class="slots ${state || ''}">${target.map((c, k) => `<span class="slot">${typed[k] !== undefined ? esc(tiles[typed[k]].c) : ''}</span>`).join('')}</div>
      <div class="tiles">${tiles.map((tl, k) => `<button class="tl" data-act="tap" data-k="${k}" ${tl.used || state ? 'disabled' : ''}>${esc(tl.c)}</button>`).join('')}</div>
      ${state
        ? `<div class="feedback"><div class="${state === 'ok' ? 'ok' : 'bad'}">${state === 'ok' ? t('correct') : `${t('wrongWas')}: ${ru(it.ru)}`}</div>
           <button class="btn primary" data-act="next">${t('next')}</button></div>`
        : `<button class="btn ghost" data-act="undo" aria-label="Undo">⌫</button>`}`, {
      quit,
      tap: el => {
        const k = +el.dataset.k;
        if (tiles[k].used || state) return;
        tiles[k].used = true; typed.push(k);
        if (typed.length === target.length) {
          state = typed.map(x => tiles[x].c).join('') === target.join('') ? 'ok' : 'bad';
          if (state === 'ok') score++; else SRS.lapse(P, it.id);
          say(it.ru);
        }
        draw();
      },
      undo: () => { const k = typed.pop(); if (k !== undefined) tiles[k].used = false; draw(); },
      next: () => { i++; if (i >= items.length) return gameEnd(score, items.length, BuildGame); setup(); draw(); },
    });
  };
  setup(); draw();
}

function QuickQuiz() {
  const pool = gamePool();
  const items = sample(pool, 10);
  Quiz(items.map((it, k) => k % 2 ? mcRussian(it, pool) : mcMeaning(it, pool)), { onDone: (s, tot) => gameEnd(s, tot, QuickQuiz) });
}

// ---------------- Watch & listen ----------------
function Watch() {
  view = 'watch';
  const levels = [['now', 'lvlNow'], ['soon', 'lvlSoon'], ['later', 'lvlLater']];
  render(`<h1>${t('watchTitle')}</h1>
    <p class="muted">${t('watchIntro')}</p>
    <div class="list"><a class="row" href="lens/"><span class="badge">📷</span>
      <span class="grow"><b>${t('lensTitle')}</b><small>${t('lensDesc')}</small></span><span>›</span></a></div>
    ${levels.map(([lv, k]) => `<h3>${t(k)}</h3><div class="list">${RESOURCES.filter(r => r.level === lv).map(r => `
      <a class="row" href="${esc(r.url)}" target="_blank" rel="noopener"><span class="badge">${r.icon}</span>
        <span class="grow"><b>${esc(r.name)}</b><small>${esc(L(r.desc))}</small></span><span>↗</span></a>`).join('')}</div>`).join('')}
    <h3>${t('videoToday')}</h3>
    <div class="list">${[...ALPHABET_GROUPS, ...UNITS].map(x => videoLink(x, L(x.title))).join('')}</div>`, {}, 'watch');
}

// ---------------- Me / settings ----------------
function Me() {
  view = 'me';
  let armed = false;
  render(`<h1>${esc(P.name)}</h1>
    <div class="stats">
      <div><b>🔥 ${currentStreak(P)}</b><small>${t('streak')}</small></div>
      <div><b>${Object.keys(P.cards).length}</b><small>${t('cardsLearned')}</small></div>
    </div>
    <h3>${t('settings')}</h3>
    <div class="card">
      <label class="lbl">${t('appLanguage')}</label>
      <div class="seg"><button data-act="lang" data-l="en" class="${P.lang === 'en' ? 'on' : ''}">English</button><button data-act="lang" data-l="es" class="${P.lang === 'es' ? 'on' : ''}">Español</button></div>
      <label class="lbl">${t('speechSpeed')}</label>
      <div class="seg"><button data-act="rate" data-r="0.65" class="${P.rate < 0.8 ? 'on' : ''}">${t('slow')}</button><button data-act="rate" data-r="0.9" class="${P.rate >= 0.8 ? 'on' : ''}">${t('normal')}</button></div>
      <button class="btn" data-act="test">🔊 ${t('testVoice')}</button>
      <label class="switch"><input type="checkbox" id="trx" ${P.translit ? 'checked' : ''}><span><b>${t('showTranslit')}</b><small>${t('showTranslitSub')}</small></span></label>
    </div>
    ${voiceWarn()}
    <h3>${t('sync')}</h3>
    <div class="card">
      <div class="sync-st" id="syncst">${syncText()}</div>
      ${Sync.enabled ? `
      <label class="lbl">${t('syncCode')}</label>
      <div class="code-box">${esc(P.sync)}</div>
      <small>${t('syncCodeSub')}</small>
      <button class="btn" data-act="copy">📋 ${t('copy')}</button>
      <label class="lbl" for="code">${t('linkTitle')}</label>
      <small>${t('linkSub')}</small>
      <input id="code" class="code-in" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="abcd-efgh-jkmn">
      <div class="err-msg" id="cerr"></div>
      <button class="btn" data-act="link">${t('link')}</button>` : ''}
    </div>
    <button class="btn" data-act="switch">${t('switchProfile')}</button>
    <button class="btn danger" data-act="del">${t('deleteProfile')}</button>
    <p class="muted small center">${t('offlineNote')}</p>`, {
    lang: el => { P.lang = el.dataset.l; Store.save(); Me(); },
    rate: el => { P.rate = +el.dataset.r; Store.save(); Me(); say('Привет! Как дела?'); },
    test: () => say('Привет! Как дела?'),
    switch: () => Profiles(),
    copy: async el => {
      try { await navigator.clipboard.writeText(P.sync); el.textContent = '✓ ' + t('copied'); }
      catch (e) { const r = document.createRange(); r.selectNodeContents($('.code-box')); getSelection().removeAllRanges(); getSelection().addRange(r); }
    },
    link: async el => {
      const code = $('#code').value.trim().toLowerCase();
      if (!code || code === P.sync) return;
      el.textContent = t('linking'); el.disabled = true;
      try {
        const remote = await Sync.fetchRemote(code);
        if (!remote) throw new Error('nf');
        mergeProfile(P, remote); P.sync = code; Store.save(); await Sync.now(P); Me();
      } catch (e) {
        el.textContent = t('link'); el.disabled = false;
        $('#cerr').textContent = e.off ? t('syncOff') : t('codeNotFound');
      }
    },
    del: el => {
      if (!armed) { armed = true; el.textContent = t('deleteConfirm'); return; }
      Store.remove(P.id); P = null; Profiles();
    },
  }, 'me');
  $('#trx').addEventListener('change', e => { P.translit = e.target.checked; Store.save(); });
}

function syncText() {
  if (!Sync.enabled) return `<small>${t('syncLocal')}</small>`;
  const m = { ok: 'syncOk', syncing: 'syncSyncing', off: 'syncOff', offline: 'syncOffline', error: 'syncError' }[Sync.status];
  return m ? `<span class="st-${Sync.status}">${t(m)}</span>` : '';
}
Sync.onchange = () => { const el = document.getElementById('syncst'); if (el) el.innerHTML = syncText(); };
async function syncAndRefresh() {
  if (!P) return;
  const changed = await Sync.now(P);
  if (changed && ['home', 'course', 'games', 'watch', 'me'].includes(view)) go(view);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncAndRefresh(); });
window.addEventListener('online', syncAndRefresh);

// ---------------- Start ----------------
Speech.onchange = () => { if (['home', 'games', 'me'].includes(view)) go(view); };
Speech.init();
P = Store.current();
if (P) { go('home'); syncAndRefresh(); } else Profiles();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
