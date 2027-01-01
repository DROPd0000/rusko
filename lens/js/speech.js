// Speaks a word in Russian, English or Spanish with the phone's built-in voices.
// Same approach as RUSKO's Speech (js/core.js), with one voice per language.
const plain = s => s.replace(/\+/g, '').replace(/\u0301/g, '');

const Speech = {
  supported: 'speechSynthesis' in window,
  langs: { ru: 'ru-RU', en: 'en-US', es: 'es-ES' },
  voices: {},
  onchange: null,
  init() {
    if (!this.supported) return;
    const pick = () => {
      const vs = speechSynthesis.getVoices();
      for (const [k, tag] of Object.entries(this.langs)) {
        const base = new RegExp('^' + k + '([-_]|$)', 'i');
        const exact = v => v.lang.replace('_', '-').toLowerCase() === tag.toLowerCase();
        this.voices[k] = vs.find(v => exact(v) && v.localService) || vs.find(exact)
          || vs.find(v => base.test(v.lang) && v.localService) || vs.find(v => base.test(v.lang)) || null;
      }
      if (this.onchange) this.onchange();
    };
    pick();
    speechSynthesis.addEventListener ? speechSynthesis.addEventListener('voiceschanged', pick) : (speechSynthesis.onvoiceschanged = pick);
  },
  has(lang) { return this.supported && !!this.voices[lang]; },
  say(text, lang, rate) {
    if (!this.supported) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plain(text));
    u.lang = this.langs[lang];
    if (this.voices[lang]) u.voice = this.voices[lang];
    u.rate = rate || 0.9;
    speechSynthesis.speak(u);
  },
};
