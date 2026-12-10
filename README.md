# Handstand Coach

A phone-camera handstand coach. Lessons first, then film an attempt: pose detection runs on the device
(MediaPipe Pose Landmarker), the app measures the position and gives a score plus the three most important fixes with drills.

## Run
```
python3 -m http.server 8765      # then open http://localhost:8765
npm test                         # unit tests for the analysis (Node 20+)
```
Live camera recording needs https (or localhost). Filming with the phone's camera app or uploading a video works anywhere.

## Features
- 8 languages: English, Deutsch, Français, Español, Português, 日本語, 中文, Українська (auto-detected, switch in Settings; voice count speaks the chosen language)
- Free training with camera (home screen): every handstand is detected and analysed, up to 10 min
- Optional session video with skeleton overlay: stored on the device (IndexedDB, last 10), save or share from the result page
- Demo mode with a simulated athlete (works without a camera)
- Installable on the home screen (web app manifest)

## Files
- `index.html` – page and styles; `app.js` – entry point that wires the screens together
- `ui/` – the app, one file per part:
  - `core.js` – shared state (localStorage), i18n helpers `t()`, routing `go()` / `render()`
  - `onboard.js` – start questions · `home.js` – lesson path + lesson detail · `training.js` – monthly cycle + session runner
  - `record.js` – camera/video recording and live analysis · `pose.js` – MediaPipe loader · `draw.js` – skeleton, head, fault markings, snapshots
  - `duo.js` – two-camera mode screens (roles, connect, calibration, partner camera) · `link.js` – device link + clock sync
  - `demo.js` – demo backdrop (poses in `demo-poses.js`) · `video.js` – session video (MediaRecorder + IndexedDB)
  - `result.js` – scores, entry analysis, fault snapshots · `progress.js` · `settings.js`
- `tracking.js` – athlete lock: the model sees up to 3 people; only the person with the same size (≈ distance to camera) and continuous movement is analysed, passers-by are ignored and drawn as a grey dashed skeleton (`tests/tracking.test.mjs`)
- `front.js` – two-camera mode: front-view checks (lean to the side, shoulders/hips level, legs together, hand width) and the set-up calibration (`tests/front.test.mjs`)
- `demo-poses.js` – simulated athlete, passer-by, front view and calibration poses (no DOM, used by tests too)
- `plan.js` – monthly cycle: weeks, exercise library, session builder, timer phases (`tests/plan.test.mjs`)
- `i18n/*.js` – texts per language (`en.js` is the master; `tests/i18n.test.mjs` checks every language is complete)
- `analysis.js` – pure analysis functions: per-frame metrics, hold detection, scoring, cues
- `lessons.js` – the progression: warm-up → hollow → pike hold → chest-to-wall → kick-up → heel pulls → freestanding 10 s → 30 s
- `vision_bundle.mjs`, `wasm/`, `models/` – self-hosted MediaPipe Tasks Vision 0.10.21 and pose models (lite + full)
- `tests/analysis.test.mjs` – synthetic-skeleton tests (perfect, banana back, bent elbows, pike, sway, camera distance)

## Two-camera mode (iOS app)
Device A films from the side and analyses; device B films from the front at 90°, runs its own pose model and sends only
skeleton points to A (MultipeerConnectivity, `ios/HandstandCoach/PeerLink.swift`, no internet). A measures the clock offset
(ping/pong, shortest round trip) to put B's frames on its own recording clock. Calibration: the athlete faces B with arms up;
both views must show the whole body, upright cameras, and shoulder widths that fit a right angle
(α = atan(side width / front width) ≤ 20°). In the browser only the demo works.

## What is measured (side view)
| Check | Measure | Good → bad |
|---|---|---|
| Elbow lockout | shoulder–elbow–wrist angle | 172° → 150° |
| Open shoulders | hip–shoulder–wrist angle | 172° → 145° |
| Body line | hip offset from shoulder–ankle line ÷ body length (sign: arch vs pike) | 3 % → 15 % |
| Shoulders over hands | horizontal shoulder–wrist offset ÷ body length | 5 % → 25 % |
| Straight legs | hip–knee–ankle angle | 172° → 145° |
| Vertical stack | wrist→ankle line vs vertical | 4° → 20° |
| Steadiness | std-dev of hip position during the hold ÷ body length | 1.5 % → 8 % |

Front/back is found from the face direction, so it works facing left or right and with a mirrored front camera.
All values are normalised by body length, so distance from the camera does not matter.
**All thresholds are estimates** – tune `THRESHOLDS` in `analysis.js` with real videos.

## Safety
Warm up, train near a wall with space around you, learn the cartwheel bail, stop on pain. Not medical advice.

## iPhone app (native)
`ios/` holds a native iOS app (SwiftUI + WKWebView). The web app is bundled and served from a tiny local
server on `127.0.0.1`, so it works offline and the camera works like in Safari. "Save video" opens the iOS share sheet
(Save Video to Photos, AirDrop, Messages). The screen stays on while the app is open.

```bash
cd ios && xcodegen generate
xcodebuild -project HandstandCoach.xcodeproj -scheme HandstandCoach -destination 'id=<device-udid>' -derivedDataPath build -allowProvisioningUpdates build
xcrun devicectl device install app --device <device> build/Build/Products/Debug-iphoneos/HandstandCoach.app
```
With a free Apple account the app has to be reinstalled every 7 days.
