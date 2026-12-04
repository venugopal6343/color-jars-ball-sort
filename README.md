<p align="center">
  <img src="store/feature-1024x500.png" alt="Color Jars – Ball Sort Puzzle" width="100%">
</p>

<h1 align="center">
  <img src="store/icon-512.png" alt="" width="40" align="center">
  Color Jars – Ball Sort Puzzle
</h1>

<p align="center">
  A colorful, relaxing ball-sorting puzzle for Android.<br>
  <b>Published on Google Play</b> (closed testing now, public launch coming soon).
</p>

<p align="center">
  <a href="https://play.google.com/apps/testing/com.colorjars.ballsort"><img alt="Join the test on Google Play" src="https://img.shields.io/badge/Google%20Play-Join%20the%20test-34A853?logo=googleplay&logoColor=white"></a>
  <img alt="Version" src="https://img.shields.io/badge/version-1.2.1-6f42c1">
  <img alt="Android" src="https://img.shields.io/badge/Android-7.0%2B%20·%20target%20API%2036-3DDC84?logo=android&logoColor=white">
  <img alt="Capacitor" src="https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white">
</p>

---

## Screenshots

| Play | Win | Levels | Tutorial | Home |
|:---:|:---:|:---:|:---:|:---:|
| <img src="store/screenshots/1-play.png" width="160"> | <img src="store/screenshots/2-win.png" width="160"> | <img src="store/screenshots/3-levels.png" width="160"> | <img src="store/screenshots/4-tutorial.png" width="160"> | <img src="store/screenshots/5-home.png" width="160"> |

## How to play
Tap a jar to pick up its top ball, then tap another jar to drop it there. Fill every jar with a single color to win.

## Features
- **200 levels** in 8 sections, from *Beginner* to *Legend*. Jars get taller and puzzles get trickier.
- **Sleepy giant timer:** finish before his alarm clock wakes him up. When time runs out, watch one optional ad to keep playing the same board.
- **Mystery balls** from level 36: hidden colors you reveal as you play.
- Undo and Restart at any time, and a **?** button with the rules.
- An interactive tutorial on level 1, smooth animations and win celebrations.
- Progress saved on the phone (two copies, so it survives a WebView reset).
- Works on phones, tablets, split screen and notched screens. Every button is at least 48 px.

## Tech
| Part | What it uses |
|---|---|
| Game | Plain HTML, CSS and JavaScript, with no framework (`www/`) |
| Android app | [Capacitor 8](https://capacitorjs.com/) (`android/`), with the Preferences and App plugins |
| Ads | Google AdMob via `@capacitor-community/admob` (a footer banner, a full-screen ad every 5 levels, and an optional rewarded "continue" ad) with Google's UMP consent form |
| Release | Android App Bundle (AAB), signed with Play App Signing, target API 36, min API 24 |
| Levels | Generated and checked for solvability by `tools/genlevels.js` and `tests/solve-paths.js` |

## Project layout
```
www/        the game (index.html, game.js, levels.js, style.css)
android/    Capacitor Android project
tests/      browser robot tests (plays every level, layout, saving, Android Back, random stress)
tools/      level generator, icon art, local server, build and bundle-check scripts
store/      Play Store icon, feature graphic, screenshots, privacy policy, QA report
```

## Build it yourself
```bash
npm install
npx cap sync android
cd android && ./gradlew bundleRelease   # needs your own signing key in android/keystore.properties
```
To play in a browser, serve the `www/` folder (for example `node tools/serve.js`) and open it in a phone-sized window.

## Quality checks before every release
Every level is played start to finish by a robot through real taps. Layouts are checked at 5 screen sizes plus split screen and notches, and saving and restore are tested, including corrupt saves. The Android Back button is checked on every screen, and a 3,000-step random "monkey" test must run without errors. The bundle is also checked with Android lint, jarsigner and bundletool. See [`store/TEST-REPORT.md`](store/TEST-REPORT.md).

## Privacy
[Privacy policy](https://sites.google.com/view/colorjars-privacy). The game has no accounts and no sign-in. Ads are served by Google AdMob, with a consent form where the law requires one.

## Releases
| Version | Date | Notes |
|---|---|---|
| 1.2.1 (code 7) | Dec 2026 | AdMob ads, 200 levels, sleepy-giant timer, rules button |
| 1.0 (code 3) | Nov 2026 | First release: 100 levels, tutorial |

## License
© 2026 Venugopal. All rights reserved. The code is shared so you can read it. Please don't republish the game, its art or its levels.
