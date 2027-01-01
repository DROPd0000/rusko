// RUSKO Lens: labels objects from the camera or a video in Russian, English and Spanish.
// Live labels: TensorFlow.js COCO-SSD on the phone (80 everyday objects, words in words.js).
// "Identify everything": one frame goes to /api/identify, which asks Claude to name everything.

const TFJS = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
const COCO = 'https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js';
const LANGS = ['ru', 'en', 'es'];
const FLAG = { ru: '🇷🇺', en: '🇬🇧', es: '🇪🇸' };
const AI_MAX_EDGE = 1280; // frame size sent to Claude; its coordinates come back in this size

const UI = {
  en: {
    intro: 'Point your camera at things, or play a video, and see their names in Russian, English and Spanish. Tap a word to hear it.',
    camera: 'Camera', video: 'Video', freeze: 'Freeze', play: 'Play', identify: 'Identify all', settings: 'Settings',
    loading: 'Loading live labels…', preparing: 'Preparing live labels… (you can already use the camera)', ready: 'Live labels on', modelErr: 'Live labels need internet the first time. “Identify all” still works online.',
    camErr: 'Couldn\'t open the camera. Allow camera access for this site (it must be opened over https).',
    opening: 'Opening the camera…', allow: 'Waiting for the camera. If your phone asks, tap Allow.', noPicture: 'The camera opened but sends no picture. Close other apps that use it, then tap Camera again.',
    camBusy: 'The camera is busy or unavailable. Close other apps that use it and try again.',
    noFrame: 'Start the camera or a video first.', asking: 'Looking at everything…', none: 'Nothing recognised. Try another angle.',
    needPass: 'Enter the passcode in Settings to use “Identify all”.', badPass: 'Wrong passcode. Check it in Settings.',
    aiErr: 'Couldn\'t identify right now. Try again in a moment.', offline: 'You\'re offline.',
    show: 'Show these languages', say: 'Written pronunciation (sabáka)', speed: 'Speaking speed', pass: 'Passcode for “Identify all”', voices: 'Voices on this device',
    missing: 'missing: install it in the phone\'s settings (Accessibility → Spoken content / Text-to-speech)', ok: 'ready',
    back: '← Back to RUSKO', done: 'Done', tip: 'Tip: freeze the picture, then tap words calmly.',
    clear: 'Clear', found: n => `${n} things found`,
    engine: '“Identify all” uses', engMac: '💻 My Mac (free)', engClaude: '✨ Claude', macUrl: 'Mac address (from Tailscale)',
    test: 'Test connection', testOk: 'Connected ✓', testNoModel: 'Connected, but the model isn\'t downloaded on the Mac', testFail: 'Can\'t reach the Mac',
    passBackup: 'Claude passcode (backup when the Mac is off)', needSetup: 'Set up “Identify all” in Settings: your Mac\'s address or the Claude passcode.',
    askingMac: 'Your Mac is looking…', macDown: 'Mac not reachable, so Claude was used.', macErr: 'Couldn\'t reach your Mac. Is it awake, with Ollama and Tailscale on?',
  },
  es: {
    intro: 'Apunta la cámara a las cosas, o pon un vídeo, y verás sus nombres en ruso, inglés y español. Toca una palabra para oírla.',
    camera: 'Cámara', video: 'Vídeo', freeze: 'Pausa', play: 'Seguir', identify: 'Identificar todo', settings: 'Ajustes',
    loading: 'Cargando etiquetas…', preparing: 'Preparando etiquetas… (ya puedes usar la cámara)', ready: 'Etiquetas en vivo', modelErr: 'Las etiquetas en vivo necesitan internet la primera vez. “Identificar todo” funciona con conexión.',
    camErr: 'No se pudo abrir la cámara. Permite el acceso a la cámara para este sitio (debe abrirse con https).',
    opening: 'Abriendo la cámara…', allow: 'Esperando la cámara. Si el móvil pregunta, toca Permitir.', noPicture: 'La cámara se abrió pero no envía imagen. Cierra otras apps que la usen y toca Cámara otra vez.',
    camBusy: 'La cámara está ocupada o no disponible. Cierra otras apps que la usen e inténtalo de nuevo.',
    noFrame: 'Primero abre la cámara o un vídeo.', asking: 'Mirando todo…', none: 'No reconozco nada. Prueba otro ángulo.',
    needPass: 'Escribe la clave en Ajustes para usar “Identificar todo”.', badPass: 'Clave incorrecta. Revísala en Ajustes.',
    aiErr: 'Ahora no se pudo identificar. Inténtalo de nuevo en un momento.', offline: 'Sin conexión.',
    show: 'Mostrar estos idiomas', say: 'Pronunciación escrita (sabáka)', speed: 'Velocidad de voz', pass: 'Clave para “Identificar todo”', voices: 'Voces en este dispositivo',
    missing: 'falta: instálala en los ajustes del móvil (Accesibilidad → Contenido leído / Texto a voz)', ok: 'lista',
    back: '← Volver a RUSKO', done: 'Hecho', tip: 'Consejo: pausa la imagen y toca las palabras con calma.',
    clear: 'Borrar', found: n => `${n} cosas encontradas`,
    engine: '“Identificar todo” usa', engMac: '💻 Mi Mac (gratis)', engClaude: '✨ Claude', macUrl: 'Dirección del Mac (de Tailscale)',
    test: 'Probar conexión', testOk: 'Conectado ✓', testNoModel: 'Conectado, pero el modelo no está descargado en el Mac', testFail: 'No se puede conectar con el Mac',
    passBackup: 'Clave de Claude (respaldo cuando el Mac está apagado)', needSetup: 'Configura “Identificar todo” en Ajustes: la dirección de tu Mac o la clave de Claude.',
    askingMac: 'Tu Mac está mirando…', macDown: 'El Mac no responde, así que se usó Claude.', macErr: 'No se pudo conectar con tu Mac. ¿Está despierto, con Ollama y Tailscale encendidos?',
  },
};
const T = UI[/^es/i.test(navigator.language || '') ? 'es' : 'en'];
const LANG_NAME = { en: { ru: 'Russian', en: 'English', es: 'Spanish' }, es: { ru: 'Ruso', en: 'Inglés', es: 'Español' } }[T === UI.es ? 'es' : 'en'];

// ---------- Settings ----------
const S = Object.assign({ show: { ru: true, en: true, es: true }, say: true, rate: 0.9, pass: '', engine: 'mac', macUrl: '' },
  JSON.parse(localStorage.getItem('lens.settings') || '{}'));
const saveSettings = () => localStorage.setItem('lens.settings', JSON.stringify(S));

// ---------- DOM ----------
const $ = s => document.querySelector(s);
const video = $('#video'), stage = $('#stage'), layer = $('#labels'), statusEl = $('#status'), toastEl = $('#toast');
const fileInput = $('#file'), freezeBtn = $('#freeze');

let stream = null, fileUrl = null, mode = null;
let model = null;
let tracks = [], nextId = 1;
let aiObjs = [];

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const stressed = s => s.replace(/\+/g, '\u0301'); // show stress as an accent mark

let toastTimer;
function toast(msg, ms = 3500) {
  toastEl.textContent = msg; toastEl.hidden = false;
  clearTimeout(toastTimer); if (ms) toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}
function setStatus(msg) { statusEl.textContent = msg || ''; statusEl.hidden = !msg; }

// ---------- Labels ----------
// words = { ru, en, es } (ru may contain + stress marks)
function makeTag(words) {
  const tag = el('div', 'tag');
  for (const l of LANGS) {
    if (!S.show[l] || !words[l]) continue;
    const b = el('button', 'w w-' + l);
    b.type = 'button';
    const txt = el('span', 'txt', l === 'ru' ? stressed(words[l]) : words[l]);
    if (l === 'ru' && S.say) txt.append(el('small', 'say', pronounce(words.ru)));
    b.append(el('span', 'flag', FLAG[l]), txt);
    b.addEventListener('click', e => {
      e.stopPropagation();
      Speech.say(words[l], l, S.rate);
      b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 700);
    });
    tag.append(b);
  }
  return tag;
}
function makeObj(words, kind) {
  const o = el('div', 'obj ' + kind);
  o.append(el('div', 'box'), makeTag(words));
  layer.append(o);
  return o;
}

// Where the video picture sits inside the stage (object-fit: contain).
function fit() {
  const W = stage.clientWidth, H = stage.clientHeight, vw = video.videoWidth || 1, vh = video.videoHeight || 1;
  const s = Math.min(W / vw, H / vh);
  return { s, ox: (W - vw * s) / 2, oy: (H - vh * s) / 2 };
}
function place(o, [x, y, w, h]) {
  const { s, ox, oy } = fit();
  const L = ox + x * s, Tp = oy + y * s, Wd = w * s, Ht = h * s;
  Object.assign(o.style, { left: L + 'px', top: Tp + 'px', width: Wd + 'px', height: Ht + 'px' });
  o.classList.toggle('inside', Tp < 90); // no room above: put the words inside the box
}
function renderAll() {
  for (const t of tracks) place(t.el, t.box);
  for (const a of aiObjs) place(a.el, a.box);
}
function rebuildTags() { // after changing which languages are shown
  for (const o of [...tracks, ...aiObjs]) o.el.querySelector('.tag').replaceWith(makeTag(o.words));
}

// ---------- Live tracking (smooths boxes so labels don't jump) ----------
function iou(a, b) {
  const x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]), y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i / (a[2] * a[3] + b[2] * b[3] - i || 1);
}
function updateTracks(preds) {
  const now = performance.now(), used = new Set();
  for (const p of preds) {
    const w = WORDS[p.class]; if (!w) continue;
    let best = null, bestScore = 0.15;
    for (const t of tracks) {
      if (used.has(t) || t.cls !== p.class) continue;
      const sc = iou(t.box, p.bbox); if (sc > bestScore) { best = t; bestScore = sc; }
    }
    if (best) {
      best.box = best.box.map((v, i) => v + (p.bbox[i] - v) * 0.55);
      best.seen = now; used.add(best);
    } else {
      const words = { ru: w[0], en: w[1], es: w[2] };
      const t = { id: nextId++, cls: p.class, box: p.bbox.slice(), seen: now, words, el: makeObj(words, 'live') };
      if (aiObjs.length) t.el.hidden = true;
      tracks.push(t); used.add(t);
    }
  }
  tracks = tracks.filter(t => { if (now - t.seen > 800) { t.el.remove(); return false; } return true; });
  renderAll();
}
function clearTracks() { for (const t of tracks) t.el.remove(); tracks = []; }

async function loop() {
  try {
    if (model && !video.paused && !video.ended && video.readyState >= 2 && !document.hidden && !aiObjs.length) {
      const src = video.srcObject || video.src, preds = await model.detect(video);
      // ignore the answer if the picture was frozen or changed meanwhile
      if (!video.paused && !aiObjs.length && src === (video.srcObject || video.src)) updateTracks(preds);
    }
  } catch (e) { console.warn(e); }
  setTimeout(loop, 220);
}

function loadScript(src) {
  return new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s); });
}
// The model in a background worker. Resolves to { detect(video) } once it's ready.
function workerModel() {
  return new Promise((ok, fail) => {
    const w = new Worker('js/detector.js'), waiting = new Map();
    const c = document.createElement('canvas'); c.width = c.height = 300;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    let id = 0;
    const detect = v => new Promise(done => {
      const sx = v.videoWidth / 300, sy = v.videoHeight / 300;
      ctx.drawImage(v, 0, 0, 300, 300);
      const px = ctx.getImageData(0, 0, 300, 300).data.buffer;
      waiting.set(++id, preds => done(preds.map(p => ({ ...p, bbox: [p.bbox[0] * sx, p.bbox[1] * sy, p.bbox[2] * sx, p.bbox[3] * sy] }))));
      w.postMessage({ id, px }, [px]);
    });
    w.onerror = e => { w.terminate(); fail(new Error(e.message || 'worker failed')); };
    w.onmessage = ({ data: d }) => {
      if (d.progress != null) setStatus(d.progress < 97 ? `${T.loading} ${d.progress}%` : T.preparing);
      else if (d.ready) ok({ detect });
      else if (d.error) { w.terminate(); fail(new Error(d.error)); }
      else if (waiting.has(d.id)) { waiting.get(d.id)(d.preds); waiting.delete(d.id); }
    };
    w.postMessage({ tfjs: TFJS, coco: COCO });
  });
}
// Older phones can't run it in a worker: load it in the page, but only once the camera or video is showing.
async function pageModel() {
  while (!mode) await new Promise(r => setTimeout(r, 300));
  setStatus(T.loading);
  await loadScript(TFJS); await loadScript(COCO);
  const m = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
  return { detect: v => m.detect(v, 8, 0.55) };
}
let loadingModel = false;
async function loadModel() {
  if (model || loadingModel) return;
  loadingModel = true; setStatus(T.loading);
  try {
    try { model = await workerModel(); }
    catch (e) { console.warn('worker', e); setStatus(''); model = await pageModel(); }
    setStatus(T.ready); setTimeout(() => { if (statusEl.textContent === T.ready) setStatus(''); }, 2500);
  } catch (e) { console.warn(e); setStatus(''); toast(T.modelErr, 6000); }
  finally { loadingModel = false; }
}

// ---------- Sources ----------
function stopSources() {
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (fileUrl) { URL.revokeObjectURL(fileUrl); fileUrl = null; }
  video.autoplay = false; video.removeAttribute('src'); video.srcObject = null;
  clearTracks(); clearAi();
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// Technical details shown with camera errors, so a problem on a phone can be tracked down.
function camDetails(e) {
  const t = stream && stream.getVideoTracks()[0];
  return ' [' + [e && e.name, t ? `track ${t.readyState}${t.muted ? ' muted' : ''}` : 'no track', `video ${video.videoWidth}x${video.videoHeight} r${video.readyState}${video.paused ? ' paused' : ''}`,
    navigator.standalone ? 'home-screen app' : 'browser'].filter(Boolean).join(', ') + ']';
}
async function openCamera() {
  const back = { facingMode: { ideal: 'environment' } };
  try { return await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...back, width: { ideal: 1280 }, height: { ideal: 720 } } }); }
  catch (e) {
    if (e.name === 'NotAllowedError') throw e;
    console.warn('camera, trying simpler settings', e);
    return navigator.mediaDevices.getUserMedia({ audio: false, video: back });
  }
}
function attach(s) {
  video.controls = false; video.muted = true; video.loop = false; video.autoplay = true;
  video.srcObject = s;
  video.play().catch(e => console.warn('play', e)); // not awaited: the checks below decide if it worked
}
let openingCam = false;
async function startCamera() {
  if (openingCam) return; // a second tap would open a competing stream
  openingCam = true; stopSources(); mode = null;
  setStatus(T.opening);
  const hint = setTimeout(() => setStatus(T.allow), 5000);
  try {
    const s = await openCamera();
    clearTimeout(hint); setStatus(T.opening);
    stream = s; mode = 'camera'; attach(s); started();
    const shows = async ms => { for (; ms > 0; ms -= 200) { if (video.videoWidth && video.readyState >= 2 && video.currentTime > 0) return true; await wait(200); } return false; };
    let ok = await shows(4000);
    if (!ok && stream === s) { video.srcObject = null; attach(s); ok = await shows(4000); } // Safari sometimes needs a second go
    if (stream !== s) return; // a video was chosen meanwhile
    setStatus('');
    if (ok) { toastEl.hidden = true; loadModel(); } // the model starts only now, so it can't hold up the camera
    else toast(T.noPicture + camDetails(), 0);
  } catch (e) {
    console.warn(e); setStatus('');
    toast((e.name === 'NotAllowedError' || !navigator.mediaDevices ? T.camErr : T.camBusy) + camDetails(e), 0);
  } finally { clearTimeout(hint); openingCam = false; }
}
function startFile(file) {
  if (!file) return;
  stopSources(); mode = 'file';
  fileUrl = URL.createObjectURL(file);
  video.srcObject = null; video.src = fileUrl; video.muted = false; video.loop = true; video.controls = true;
  video.play().catch(() => {});
  started(); loadModel();
}
function started() { $('#intro').hidden = true; document.body.classList.add('running'); syncFreeze(); }

function syncFreeze() {
  const paused = !mode || video.paused;
  freezeBtn.querySelector('.ic').textContent = paused ? '▶️' : '⏸';
  freezeBtn.querySelector('.cap').textContent = paused ? T.play : T.freeze;
}
function toggleFreeze() {
  if (!mode) return;
  if (video.paused) { clearAi(); video.play().catch(() => {}); } else video.pause();
}

// ---------- Identify everything (your Mac, with Claude as backup) ----------
function clearAi() {
  for (const a of aiObjs) a.el.remove(); aiObjs = [];
  for (const t of tracks) t.el.hidden = false;
  $('#clear').hidden = true;
}
// Grab the current frame as a JPEG of cw x ch pixels.
function capture(cw, ch) {
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  c.getContext('2d').drawImage(video, 0, 0, cw, ch);
  return { image: c.toDataURL('image/jpeg', 0.85).split(',')[1], cw, ch };
}
const fitEdge = (max) => { const vw = video.videoWidth, vh = video.videoHeight, k = Math.min(1, max / Math.max(vw, vh)); return [Math.round(vw * k), Math.round(vh * k)]; };
async function askClaude() {
  const { image, cw, ch } = capture(...fitEdge(AI_MAX_EDGE));
  const r = await fetch('/api/identify', { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Lens-Pass': S.pass },
    body: JSON.stringify({ image, width: cw, height: ch }) });
  if (r.status === 401) throw new Error(T.badPass);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || T.aiErr);
  return { objects: j.objects || [], cw, ch };
}
async function identify() {
  if (!mode || video.readyState < 2) return toast(T.noFrame);
  const useMac = S.engine === 'mac' && S.macUrl, canClaude = !!S.pass;
  if (!useMac && !canClaude) { openSettings(); return toast(T.needSetup, 5000); }
  video.pause();
  const btn = $('#identify'); btn.disabled = true;
  let result = null, note = '';
  try {
    if (useMac) {
      setStatus(T.askingMac);
      try {
        const { image, cw, ch } = capture(...qwenSize(video.videoWidth, video.videoHeight));
        result = { objects: await askMac(S.macUrl, image, cw, ch), cw, ch };
      } catch (e) {
        console.warn('mac', e);
        if (!canClaude) throw new Error(T.macErr);
        note = T.macDown;
      }
    }
    if (!result) {
      if (!navigator.onLine) throw new Error(T.offline);
      setStatus(T.asking);
      result = await askClaude();
    }
    showAi(result);
    toast([note, aiObjs.length ? `${T.found(aiObjs.length)} · ${T.tip}` : T.none].filter(Boolean).join(' '), 5000);
  } catch (e) {
    console.warn(e); toast(e.message && !/fetch|network|abort/i.test(e.message) ? e.message : T.aiErr, 6000);
  } finally { btn.disabled = false; setStatus(''); }
}
function showAi({ objects, cw, ch }) {
  clearAi();
  for (const t of tracks) t.el.hidden = true;
  const sx = video.videoWidth / cw, sy = video.videoHeight / ch;
  for (const o of objects) {
    const [x1, y1, x2, y2] = o.box.map(Number);
    const box = [x1 * sx, y1 * sy, Math.max(4, (x2 - x1) * sx), Math.max(4, (y2 - y1) * sy)];
    const words = { ru: o.ru, en: o.en, es: o.es };
    aiObjs.push({ words, box, el: makeObj(words, 'ai') });
  }
  renderAll();
  $('#clear').hidden = !aiObjs.length;
}

// ---------- Settings sheet ----------
function openSettings() {
  const d = $('#settings'), body = d.querySelector('.body');
  body.replaceChildren();
  body.append(el('h3', '', T.show));
  for (const l of LANGS) {
    const lab = el('label', 'check'), cb = el('input'); cb.type = 'checkbox'; cb.checked = S.show[l];
    cb.onchange = () => { S.show[l] = cb.checked; saveSettings(); rebuildTags(); };
    lab.append(cb, el('span', '', `${FLAG[l]} ${LANG_NAME[l]}`)); body.append(lab);
  }
  const sayLab = el('label', 'check'), sayCb = el('input'); sayCb.type = 'checkbox'; sayCb.checked = S.say;
  sayCb.onchange = () => { S.say = sayCb.checked; saveSettings(); rebuildTags(); };
  sayLab.append(sayCb, el('span', '', '🗣 ' + T.say)); body.append(sayLab);
  body.append(el('h3', '', T.speed));
  const rate = el('input'); Object.assign(rate, { type: 'range', min: 0.5, max: 1.2, step: 0.05, value: S.rate });
  rate.onchange = () => { S.rate = +rate.value; saveSettings(); Speech.say('приве+т', 'ru', S.rate); };
  body.append(rate);
  body.append(el('h3', '', T.engine));
  for (const [v, label] of [['mac', T.engMac], ['claude', T.engClaude]]) {
    const lab = el('label', 'check'), rb = el('input'); Object.assign(rb, { type: 'radio', name: 'engine', checked: S.engine === v });
    rb.onchange = () => { S.engine = v; saveSettings(); };
    lab.append(rb, el('span', '', label)); body.append(lab);
  }
  body.append(el('h3', '', T.macUrl));
  const url = el('input'); Object.assign(url, { type: 'url', value: S.macUrl, placeholder: 'https://my-mac.tail1234.ts.net', autocomplete: 'off' });
  url.onchange = () => { S.macUrl = url.value.trim(); saveSettings(); };
  const test = el('button', 'test', T.test), res = el('span', 'test-res');
  test.type = 'button';
  test.onclick = async () => {
    S.macUrl = url.value.trim(); saveSettings(); res.textContent = '…';
    try { res.textContent = (await macPing(S.macUrl)) ? T.testOk : T.testNoModel; }
    catch (e) { console.warn(e); res.textContent = T.testFail; }
  };
  const row = el('div', 'test-row'); row.append(test, res);
  body.append(url, row);
  body.append(el('h3', '', T.passBackup));
  const pass = el('input'); Object.assign(pass, { type: 'password', value: S.pass, autocomplete: 'off' });
  pass.onchange = () => { S.pass = pass.value.trim(); saveSettings(); };
  body.append(pass);
  body.append(el('h3', '', T.voices));
  for (const l of LANGS) body.append(el('p', 'voice ' + (Speech.has(l) ? 'ok' : 'bad'), `${FLAG[l]} ${LANG_NAME[l]}: ${Speech.has(l) ? T.ok : T.missing}`));
  const back = el('a', 'back', T.back); back.href = '../'; body.append(back);
  d.showModal();
}

// ---------- Start ----------
function init() {
  document.documentElement.lang = T === UI.es ? 'es' : 'en';
  $('#intro p').textContent = T.intro;
  for (const [id, cap] of [['#cam', T.camera], ['#vid', T.video], ['#freeze', T.freeze], ['#identify', T.identify], ['#gear', T.settings]])
    $(id + ' .cap').textContent = cap;
  $('#introCam').textContent = '📷 ' + T.camera; $('#introVid').textContent = '🎞️ ' + T.video;
  $('#clear').textContent = '✕ ' + T.clear; $('#settings .done').textContent = T.done;

  $('#cam').onclick = $('#introCam').onclick = startCamera;
  $('#vid').onclick = $('#introVid').onclick = () => fileInput.click();
  fileInput.onchange = () => { startFile(fileInput.files[0]); fileInput.value = ''; };
  freezeBtn.onclick = toggleFreeze;
  $('#identify').onclick = identify;
  $('#gear').onclick = openSettings;
  $('#clear').onclick = clearAi;
  $('#settings .done').onclick = () => $('#settings').close();
  for (const ev of ['play', 'pause', 'ended']) video.addEventListener(ev, syncFreeze);
  video.addEventListener('play', () => { if (mode === 'file') clearAi(); });
  video.addEventListener('seeked', () => { clearTracks(); clearAi(); });
  video.addEventListener('loadedmetadata', renderAll);
  addEventListener('resize', renderAll);

  Speech.init();
  loop();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
