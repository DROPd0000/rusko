# RUSKO · Learn Russian

A small installable web app (PWA) for learning Russian twice a day. It has an alphabet trainer, spaced-repetition flashcards, four mini-games and audio from the phone's own Russian voice. Each person has their own profile, in English or Spanish.

There's no build step: plain HTML, CSS and JavaScript.

## Files

| File | What it is |
|---|---|
| `index.html` | Page shell |
| `css/style.css` | All styles (light and dark mode) |
| `js/data.js` | **Course content**: alphabet groups, letters, units and words |
| `js/i18n.js` | Interface text in English and Spanish |
| `js/core.js` | Storage, transliteration, speech, spaced repetition |
| `js/app.js` | Screens, lessons and games |
| `sw.js` | Offline support |
| `manifest.webmanifest`, `icons/` | Home-screen app icon and name |

## Try it locally

```bash
cd RUSKO
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Put it online with Vercel

1. Create a new GitHub repository and push this folder to it:
   ```bash
   git init
   git add .
   git commit -m "RUSKO v1"
   git branch -M main
   git remote add origin https://github.com/<you>/rusko.git
   git push -u origin main
   ```
2. On vercel.com, choose **Add New → Project**, import the repo, and keep the defaults (Framework: *Other*, no build command). Then click **Deploy**.
3. Open the URL on your phone and add it to the home screen (Safari: Share → *Add to Home Screen*; Chrome: ⋮ → *Install app*).

Every push to `main` redeploys automatically.

## Adding content

- New words: add a unit to `UNITS` in `js/data.js`, using the same `[russian, english, spanish]` format.
- Stress: put a `+` right after the stressed vowel (`приве+т`).
- After changing files, bump `VERSION` in `sw.js` so installed copies refresh.

## Notes

- Progress is saved in each browser's local storage, so each phone keeps its own.
- Audio uses the device's built-in Russian text-to-speech voice. If there's no sound, install a Russian voice in the phone's settings.
