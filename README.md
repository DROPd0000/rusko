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
| `api/sync.js` | Serverless function that stores progress for sync |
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

## Turn on sync between devices (one-time)

Progress syncs through a small serverless function (`api/sync.js`) and a free Upstash Redis database:

1. In your Vercel project, open the **Storage** tab, click **Create Database** (or **Browse Marketplace**), choose **Upstash → Redis**, and pick the free plan.
2. Connect it to the `rusko` project. Vercel adds the connection settings for you.
3. Under **Deployments**, redeploy the latest deployment so the function can see the new settings.

In the app, **Me → Sync between devices** shows each profile's sync code. To get the same profile on another device, enter that code there, or on the "create profile" screen.

## Adding content

- New words: add a unit to `UNITS` in `js/data.js`, using the same `[russian, english, spanish]` format.
- Stress: put a `+` right after the stressed vowel (`приве+т`).
- After changing files, bump `VERSION` in `sw.js` so installed copies refresh.

## Notes

- Progress is saved in the browser (so the app works offline) and synced to the cloud with the profile's sync code.
- Audio uses the device's built-in Russian text-to-speech voice. If there's no sound, install a Russian voice in the phone's settings.

## Songs (🎵 tab)

Listen to Russian songs with synced lyrics: Cyrillic, how it sounds in Latin letters, and the Spanish or English meaning. It lives in `songs/`.

- Paste a YouTube or YouTube Music link (Share → Copy link). Lyrics come from LRCLIB (lrclib.net) and scroll with the song.
- Tap a line to jump to it; tap a word to see its letters one by one. The − / + buttons fix the timing if the lyrics run early or late.
- On Android, once RUSKO is installed, you can share a song from YouTube Music straight to RUSKO.
- Translations use the free MyMemory service by default. For much better ones, add `ANTHROPIC_API_KEY` in Vercel → Settings → Environment Variables and redeploy (`api/translate.js` uses it). Each song is translated once per language and saved on the phone.
