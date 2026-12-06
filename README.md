# Lumen

Lumen streams free and legal films, classic TV, documentaries, lectures, audiobooks and live radio. Every title shows its real cover and plays in full inside the app.

Sources:
- Internet Archive: full public-domain films, classic TV, NASA and Prelinger documentaries, and lectures. Each title can also be downloaded as a file or an official torrent.
- LibriVox: audiobooks, played chapter by chapter.
- Radio Browser: live radio stations from around the world.
- YouTube official channels: MIT OpenCourseWare, Khan Academy, CrashCourse and NASA. Needs a free key.
- TMDB: blockbuster posters, trailers and where each film streams in your country. The film itself opens in your streaming service. Needs a free key.

The same `renderer` folder works two ways: as the desktop app, and as a website for your iPad or any browser.

## 1. Run the desktop app on your Mac

Open Terminal in this folder and run:

```
npm install
npm start
```

## 2. Build the installers

GitHub builds them for you. Every push to `main` runs **Build installers**, and the .dmg, .exe and .AppImage files appear under the run's Artifacts on the Actions tab. To publish a release with download links, push a tag such as `v0.1.0`.

To build them on your own computer instead:

```
npm run dist:mac     # Lumen.dmg            (run on a Mac)
npm run dist:win     # Lumen Setup.exe      (run on Windows, or on a Mac with Wine)
npm run dist:linux   # Lumen.AppImage
```

The finished installers appear in the `dist` folder. Before you hand them out publicly, sign the Mac build with an Apple Developer ID and the Windows build with a code-signing certificate. Without signing, macOS and Windows show warnings when people open the app.

## Updates

Lumen updates itself. When it opens, and every six hours after that, it checks GitHub for a newer release. If there is one, it offers **Update now**. It then downloads the new version, replaces the app, and restarts. The same check is under Settings › Check for updates.

To ship an update:
1. Raise `version` in `package.json`, for example 0.2.0 → 0.2.1.
2. Push to `main`.

GitHub builds the installers and publishes release `v0.2.1`, and everyone's Lumen offers the update.

On a Mac, Lumen must be in the Applications folder to update itself. If you later sign and notarize the app with an Apple Developer ID, keep this updater or switch to electron-updater.

## 3. Put it on a public link for your iPad

The `renderer` folder is a complete static website, so any free static host can serve it.

**Netlify Drop** is the quickest:
1. Go to https://app.netlify.com/drop and sign in with a free account.
2. Drag the `renderer` folder onto the page.
3. Netlify gives you a link like `https://something.netlify.app`. Open it in Safari on your iPad, tap Share, then Add to Home Screen.

**GitHub Pages** is the other option. Under the repository's Settings › Pages, set Source to **GitHub Actions**. The **Publish website** workflow then puts the `renderer` folder online at `https://<user>.github.io/<repo>/`.

On the website, downloads open in a new tab rather than going to the Lumen folder.

## Free keys (optional)

Open Settings inside Lumen and paste your keys:
- TMDB: https://www.themoviedb.org/settings/api (either the API key or the read access token works)
- YouTube Data API v3: https://console.cloud.google.com/apis/library/youtube.googleapis.com

The keys are saved on each device separately. Before a public launch, move them to a small server so that visitors never see them.

## Before a public launch

- Internet Archive's film collections are curated, but uploads can still carry mistakes about who holds the rights. Keep the licence badge visible, link each title to its archive.org page, and remove any title if a rights holder complains.
- Show the TMDB credit, which is already on the Settings page.
- Accounts are stored on each device for now. Syncing between devices needs a backend, for example Supabase or Firebase.
