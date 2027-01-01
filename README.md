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
| `lens/` | **RUSKO Lens**, a separate camera app (see below) |
| `api/identify.js` | Serverless function for Lens's "Identify all" backup (asks Claude) |
| `tools/lens_proxy.py` | Small helper you run on your Mac so Lens can use Ollama |
| `package.json` | Lists the Claude SDK that `api/identify.js` uses |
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

## RUSKO Lens (camera app)

Open `/lens/` (or **Watch → RUSKO Lens** in RUSKO) and add it to the home screen as its own app.

- **📷 Camera** or **🎞️ Video** (from your phone). Everyday objects get labels live, with the word in 🇷🇺 Russian, 🇬🇧 English and 🇪🇸 Spanish. Tap a word to hear it in its own language. Under the Russian word is how it sounds in Latin letters (соба́ка → *sabáka*).
- **⏸ Freeze** stops the picture so you can tap the words calmly.
- **✨ Identify all** sends the frozen picture to your Mac (free) or to Claude (backup), which label almost everything in it, not just the 80 objects the live labels know.
- **⚙️ Settings**: which languages to show, how fast to speak, the passcode, and which voices are installed.

Live labels run on the phone (TensorFlow.js COCO-SSD) and are free. Their words are in `lens/js/words.js`.

"Identify all" first tries **your Mac** (free), and if the Mac can't be reached it uses **Claude** as a backup (paid, if set up). You can switch which one it uses in ⚙️ Settings.

### Free: "Identify all" on your Mac

The Mac runs the free vision model Qwen2.5-VL in Ollama. The phone reaches it privately through Tailscale. The Mac has to be awake.

1. Install [Ollama](https://ollama.com) and download the model: `ollama pull qwen2.5vl:7b`
2. Start the Lens helper, which lets the phone talk to Ollama safely, and leave it running:
   `python3 tools/lens_proxy.py`
3. Install [Tailscale](https://tailscale.com) on the Mac and on the phone (free), and sign in with the same account on both. In the Tailscale admin console, under **DNS**, turn on **MagicDNS** and **HTTPS certificates**.
4. On the Mac, run `tailscale serve --bg 11500`. It prints an address like `https://my-mac.tail1234.ts.net`.
5. In Lens → ⚙️ Settings, choose **My Mac**, paste that address, and tap **Test connection**.

### Backup: Claude (paid)

About a cent or less per picture:

1. Create an API key at https://platform.claude.com (this is separate from a claude.ai subscription, and you add API credit there).
2. In the Vercel project, open **Settings → Environment Variables** and add:
   - `ANTHROPIC_API_KEY`: the key
   - `LENS_PASSCODE`: any word you choose. Without it, anyone who found the URL could spend your credit.
3. Redeploy, then type the same passcode into Lens's ⚙️ Settings once on each phone.

The camera only works over https (the Vercel URL) or on `localhost`. After changing Lens files, bump `VERSION` in `lens/sw.js`.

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
