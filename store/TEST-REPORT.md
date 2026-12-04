# Color Jars – End-to-end test report (29 Nov 2026, round 2)

Build tested: `ColorJars-v1.0.aab` · **versionCode 3** · versionName 1.0 · targetSdk 36 · minSdk 24 (Android 7.0+) · built 29 Nov 2026 10:03

## Results
| Area | What was tested | Result |
|---|---|---|
| Level data | All 100 levels: max 6 jars, each color fills exactly one jar, every level solvable, none already solved | Pass |
| Full playthrough | Fresh install, then the robot played all 100 levels through real taps. Board checked after every move, plus green jars, move counter, win popup, "saved as done", next level unlocked, Next button | 100/100 pass |
| Tutorial | Shows on first play, wrong taps ignored, all 8 steps, finishes, never shows again. Leaving level 1 half-way through the tutorial and coming back restarts the tutorial properly | Pass |
| Game rules | Empty-jar buzz, full-jar buzz, tap twice to cancel, any color on any color, Undo, Undo to start, Restart | Pass |
| Fast tapping and race cases | Taps during the ball flight ignored; Back / Restart during the flight or in the 0.45 s before the win popup | Pass |
| Frozen animation | Android stops an animation half-way (app switch, battery saver): the move still finishes, no invisible ball, game accepts taps | Pass |
| Random stress (monkey) | 5,000 random actions in two runs: taps, Undo, Restart, sound, screen resizes, app sent to background, Android Back. After every action: ball colors unchanged, no jar over-full, progress never goes down, no error. Game still responds at the end | Pass, 0 errors |
| Saving (WebView) | Progress survives restart; Play resumes a half-played level exactly (balls, moves, Undo history); grid opens a level fresh; replaying an old level never lowers progress; sound setting kept | Pass |
| Saving (Android copy) | A fake of the Android storage plugin was used to test the second copy: every move and Undo written; restored when the WebView's storage is wiped; never lowers progress when one copy is behind; completed levels from both copies combined; storage errors and a damaged Android copy never crash the game | Pass |
| Android Back button | Game, Levels, How to play, Privacy, tutorial, win popup, during a ball flight: each goes back one step; on Home it closes the app | Pass |
| Broken save data | Garbage text, wrong types, impossible level numbers, a corrupt half-played board, `null`, the old v1 save format | No crash, safe fallback |
| Screen sizes | Every level at 320×568, 375×812, 412×915, 768×1024 and 1280×800: jars on screen, no overlap, big enough to tap, balls inside jars, lifted ball visible, no sideways scrolling | Pass |
| Short screens (split screen) | 375×420 and 640×360: Home, How to play, Privacy, win popup and the level grid all reachable by scrolling; every level fits at 640×360 | Pass |
| Notches and system bars | Simulated 40 px status bar + 48 px gesture bar (portrait) and 48 px side cutouts (landscape tablet): no button, title or jar underneath them | Pass |
| Touch targets | Every button and level tile at least 48 px (Google's accessibility minimum) | Pass |
| JavaScript errors | Whole session | 0 |
| Android lint | `lintRelease` | 0 errors, 11 harmless warnings (newer library versions available, portrait lock, unused template resources) |
| Bundle | Signature (jarsigner), Google bundletool validate, manifest (versionCode 3, targetSdk 36), no native code (16 KB page rule), test files not included | Pass |
| Permissions | None shown to users. Only an internal AndroidX permission that is private to the app and invisible | Pass |
| Download size | bundletool get-size | ≈2.9 MB |

## Bugs found and fixed in round 2
1. **Short screens cut off content** (split screen, small windows on tablets): the Home footer and popups could be cut off. They now scroll.
2. **Buttons below the 48 px touch size** on some screens (icons were 44 px, and buttons shrank on short screens). All are now at least 48 px.
3. **Text zoom broke the layout**: a large "Font size" in Android settings scaled the game's text. The game now ignores it (it has no reading text, and the layout is fixed).
4. **Flash of white behind the status bar** on phones with an older WebView. The app window is now dark purple underneath.
5. **Tutorial could get stuck**: leaving level 1 half-way through the tutorial and pressing Play resumed the board but not the tutorial. It now restarts the tutorial.
6. **Rotating or resizing during a ball flight** (split screen, foldables) left the old layout. The layout is now redone when the ball lands.
7. **Side cutouts** (landscape tablets, foldables) could cover buttons. Left/right safe areas are now respected.
8. **Glass blur on buttons** was repainted every frame over the moving background (choppy on cheap phones). Replaced with a flat see-through color.
9. **Android copy not refreshed** in one case after merging the two save copies. It's now always written back.
10. **Sound errors could be reported as app errors** on some phones when audio resumes or pauses. They are now handled quietly.
11. **Privacy text** now mentions Android's own backup (which may include game progress in the user's Google backup) and how to contact the developer.

Round 1 fixes (still covered by the tests above): balls invisible on older WebView, win popup on the home screen after Back, freeze if an animation was interrupted, half-played level lost in background, second save copy in Android storage, save data checked on load, audio released in background, cheaper effects for low-end phones, in-app privacy page, How-to-play text, locked-level message, tablet layout, "update WebView" page for very old phones, themed icon.

## How the "no internet" setup was checked
The app has no internet permission. Its own pages load from inside the app (Capacitor serves them from `https://localhost`). The Chromium source code was checked: these internal pages are served before network blocking applies, so the app works with no internet permission and no connection.

## Not covered here (needs a real phone)
- Real device install and feel: plug in the phone with USB debugging and run the steps in the `colorjars-qa` skill (includes a 5,000-tap random stress test with `adb shell monkey`).
- Play Console's **pre-launch report** tests on real Google devices automatically after the closed-test upload. Check it shows 0 crashes.
