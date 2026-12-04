# BUILD_LOG.md — Dance Dance Resurrection

A complete record of every significant decision, change, and fix made during development.
Written by Kiro (AI assistant) based on the actual git history and conversation record.

---

## Project Overview

**Dance Dance Resurrection** is a browser-based dance game. The player follows a reference
skeleton on screen, with their body tracked by MediaPipe pose detection running entirely in
the browser. No server. No data upload. Score cards are downloadable, friends can be challenged.

**Stack:** Vite · TypeScript · MediaPipe Tasks Vision · Canvas 2D · Web Audio · localStorage · Vercel
**Repo:** https://github.com/thelennyjohnson/DDR

---

## Session 1 — 2026-12-03

### dc5103 Initial commit
Vite scaffold. Standard boilerplate only.

### d0305b4 Initial project setup
- Configured TypeScript strict mode with noUnusedLocals
- Added fast-check for property-based testing
- Built src/core/: types, scoring, angle computation, choreography parser
- Added src/data/choreography.json as empty shell
- Wrote p1-p7 property-based tests: identical pose = 1.0, scores [0,1], invariance, round-trip, etc.
- 95 tests pass on first run

### f78e95 Add camera screen with local MediaPipe pose skeleton
First working main.ts:
- getUserMedia with facingMode user
- PoseLandmarker loaded from /mediapipe WASM with pose_landmarker_lite.task
- Canvas 2D cover-fit rendering with selfie mirror (ctx.translate + ctx.scale(-1,1))
- coverTransform() maps normalized landmarks [0,1] to canvas pixels
- 28-bone skeleton with cyan glow via shadowBlur
- Press Start -> camera + model load -> overlay hides

---

## Session 2 — 2026-12-04

### 	ab6dd Add hidden /record choreography recorder with replay mode
Added src/record.ts and src/record.css, served at /record.html:
- Records full choreography: plays song.mp3 at 0.6x speed while tracking dancer
- Saves world-landmark keyframes every 2 beats into 5-frame rolling average buffer
- Beat tracking from audio.currentTime * (BPM/60), BPM = 127
- Download exports choreography.json validated through parseChoreography()
- Replay mode interpolates keyframes using world-space worldFit() transform
- Reachable at /record (not linked from main page)

### 8c5a2b Fix Vercel build
- Added exclude: src/**/__tests__ to tsconfig.json
- Added fast-check to devDependencies

### 800d338 Add Vercel rewrite
- vercel.json: /record -> /record.html

### 81bced9 Fix mobile pose tracking performance lag

**Problem:** 500ms+ skeleton lag on mobile Chrome. Desktop was fine.

**Root causes:**
1. Mobile cameras pass 1080x1920+ frames to detector (~2M pixels per call)
2. Detection fires every rAF tick (~60/s); mobile can sustain ~15/s
3. GPU delegate failing silently with no CPU fallback
4. High-resolution video requested unnecessarily

**Changes to main.ts and record.ts:**
- isMobile(): user-agent check for Android/iPhone/iPad/iPod
- getMobileDetectSource(): draws video into offscreen canvas capped at 480x640
  Uses OffscreenCanvas with HTMLCanvasElement fallback
- Frame-rate throttle: MOBILE_MIN_DETECT_INTERVAL_MS = 66ms (15fps)
- loadLandmarker(): tries GPU first, falls back to CPU on mobile only
- Video constraints: 480x640 on mobile vs 1080x1920 on desktop
- coverTransform() unchanged -- normalized landmarks map correctly regardless of input size

**Tests added:**
- src/__tests__/mobile-performance.property.test.ts: bug condition exploration test
- src/__tests__/preservation.property.test.ts: 16 tests verifying desktop behavior unchanged

### 9aeba48 Record page: normal speed, 60s clip, keyframes every 4 beats
- SPEED = 1.0 (was 0.6x -- slowing song made natural movement harder to record)
- SONG_CLIP_START = 0, SONG_CLIP_DURATION = 60 constants added
- Recording stops at 60s with 2-second volume fade-out
- Keyframe interval: every 4 beats (was 2) -- halves density, reduces JSON size
- BPM: 127 -> 100 to match new song

---

## Session 2 — 2026-12-04

### 	ab6dd Add hidden /record choreography recorder with replay mode
Added src/record.ts and src/record.css, served at /record.html:
- Records full choreography: plays song.mp3 at 0.6x speed while tracking dancer
- Saves world-landmark keyframes every 2 beats into 5-frame rolling average buffer
- Beat tracking from audio.currentTime * (BPM/60), BPM = 127
- Download exports choreography.json validated through parseChoreography()
- Replay mode interpolates keyframes using world-space worldFit() transform
- Reachable at /record (not linked from main page)

### 8c5a2b Fix Vercel build
- Added exclude: src/**/__tests__ to tsconfig.json
- Added fast-check to devDependencies

### 800d338 Add Vercel rewrite
- vercel.json: /record -> /record.html

### 81bced9 Fix mobile pose tracking performance lag

**Problem:** 500ms+ skeleton lag on mobile Chrome. Desktop was fine.

**Root causes:**
1. Mobile cameras pass 1080x1920+ frames to detector (~2M pixels per call)
2. Detection fires every rAF tick (~60/s); mobile can sustain ~15/s
3. GPU delegate failing silently with no CPU fallback
4. High-resolution video requested unnecessarily

**Changes to main.ts and record.ts:**
- isMobile(): user-agent check for Android/iPhone/iPad/iPod
- getMobileDetectSource(): draws video into offscreen canvas capped at 480x640
  Uses OffscreenCanvas with HTMLCanvasElement fallback
- Frame-rate throttle: MOBILE_MIN_DETECT_INTERVAL_MS = 66ms (15fps)
- loadLandmarker(): tries GPU first, falls back to CPU on mobile only
- Video constraints: 480x640 on mobile vs 1080x1920 on desktop
- coverTransform() unchanged -- normalized landmarks map correctly regardless of input size

**Tests added:**
- src/__tests__/mobile-performance.property.test.ts: bug condition exploration test
- src/__tests__/preservation.property.test.ts: 16 tests verifying desktop behavior unchanged

### 9aeba48 Record page: normal speed, 60s clip, keyframes every 4 beats
- SPEED = 1.0 (was 0.6x -- slowing song made natural movement harder to record)
- SONG_CLIP_START = 0, SONG_CLIP_DURATION = 60 constants added
- Recording stops at 60s with 2-second volume fade-out
- Keyframe interval: every 4 beats (was 2) -- halves density, reduces JSON size
- BPM: 127 -> 100 to match new song

### ²2b54 Full game shell: all screens wired up
Complete rewrite of src/main.ts and src/style.css implementing the full game loop.

**7 screens:**
1. Landing (#screen-landing): title + Dance Now + Score Gallery + privacy note. No tap screen.
2. Framing (#screen-frame): camera on, viewfinder corner brackets on canvas, body-in-frame check
3. Wave (#screen-wave): wrist above shoulder for 600ms triggers countdown
4. Countdown (#screen-countdown): 3->2->1 at one beat each (600ms at 100 BPM)
5. Game (#screen-game): Beat / BPM / Score HUD pills + motivator messages every 4 beats
6. End (#screen-end): score card canvas + download + share buttons
7. Gallery (#screen-gallery): up to 5 score cards from localStorage, tap to share

**Key logic:**
- allInFrame(): 9 upper-body joints visible and 8% from edges
- detectWave(): either wrist y < shoulder.y - 0.08 for 600ms
- drawRefSkeleton(): world-space fit, x NOT negated (back-facing / choreographer view)
  Right hand = your right hand. No mental mirroring required.
- getRefFrame(): interpolates keyframes, looks 1 beat ahead (LEAD_MS = 600ms)
- drawScoreCard(): async canvas with player screenshot overlay, stats, level label
- saveToGallery(): up to 5 JPEG score cards in localStorage, oldest dropped

**Upper-body only decision:**
Full head-to-toe requires 6-8 feet of space -- impractical on mobile.
Upper body (above waist) works at 1-2 feet from phone and captures everything
visually engaging in TikTok-style choreography.

**Reference skeleton direction:**
Changed to back-facing by removing x negation in drawRefSkeleton().
User copies moves like following a choreographer standing in front with their back turned --
the natural way dance is taught. Right arm = your right arm, no mental flip.

### 7b7083 Full game shell v2 + upper-body mode + record page fix
- Loosened FRAME_JOINTS to upper-body: [0,11,12,13,14,15,16,23,24]
  head, shoulders, elbows, wrists, hips -- no ankles or feet
- Restored .overlay, .title, .subtitle, .start, .status rules to record.css
  Lost when style.css was rewritten; record page imports both files
- Added 4-second auto-advance fallback on framing screen

### 681659 Landing: psychedelic rainbow title + privacy disclaimer

**Title:** full extruded rainbow effect restored
- Base color transparent, -webkit-text-stroke: 1px rgba(255,255,255,.15)
- 11 stacked text-shadow layers at 2px offsets cycling hsl 300->0 degrees
- Neon bloom: 0 0 40px rgba(255,80,220,.9), 0 0 80px rgba(80,220,255,.6)
- Continuous hue-rotate animation (4s) rotates the entire shadow stack
- wave-float animation (3s): position oscillates -8px to +8px

**Privacy disclaimer added:**
  This app is completely private. Your data stays on your device.
Accurate: MediaPipe WASM local, camera never leaves browser,
score cards in localStorage only, no backend, no analytics.

### ²2b54 Full game shell: all screens wired up
Complete rewrite of src/main.ts and src/style.css implementing the full game loop.

**7 screens:**
1. Landing (#screen-landing): title + Dance Now + Score Gallery + privacy note. No tap screen.
2. Framing (#screen-frame): camera on, viewfinder corner brackets on canvas, body-in-frame check
3. Wave (#screen-wave): wrist above shoulder for 600ms triggers countdown
4. Countdown (#screen-countdown): 3->2->1 at one beat each (600ms at 100 BPM)
5. Game (#screen-game): Beat / BPM / Score HUD pills + motivator messages every 4 beats
6. End (#screen-end): score card canvas + download + share buttons
7. Gallery (#screen-gallery): up to 5 score cards from localStorage, tap to share

**Key logic:**
- allInFrame(): 9 upper-body joints visible and 8% from edges
- detectWave(): either wrist y < shoulder.y - 0.08 for 600ms
- drawRefSkeleton(): world-space fit, x NOT negated (back-facing / choreographer view)
  Right hand = your right hand. No mental mirroring required.
- getRefFrame(): interpolates keyframes, looks 1 beat ahead (LEAD_MS = 600ms)
- drawScoreCard(): async canvas with player screenshot overlay, stats, level label
- saveToGallery(): up to 5 JPEG score cards in localStorage, oldest dropped

**Upper-body only decision:**
Full head-to-toe requires 6-8 feet of space -- impractical on mobile.
Upper body (above waist) works at 1-2 feet from phone and captures everything
visually engaging in TikTok-style choreography.

**Reference skeleton direction:**
Changed to back-facing by removing x negation in drawRefSkeleton().
User copies moves like following a choreographer standing in front with their back turned --
the natural way dance is taught. Right arm = your right arm, no mental flip.

### 7b7083 Full game shell v2 + upper-body mode + record page fix
- Loosened FRAME_JOINTS to upper-body: [0,11,12,13,14,15,16,23,24]
  head, shoulders, elbows, wrists, hips -- no ankles or feet
- Restored .overlay, .title, .subtitle, .start, .status rules to record.css
  Lost when style.css was rewritten; record page imports both files
- Added 4-second auto-advance fallback on framing screen

### 681659 Landing: psychedelic rainbow title + privacy disclaimer

**Title:** full extruded rainbow effect restored
- Base color transparent, -webkit-text-stroke: 1px rgba(255,255,255,.15)
- 11 stacked text-shadow layers at 2px offsets cycling hsl 300->0 degrees
- Neon bloom: 0 0 40px rgba(255,80,220,.9), 0 0 80px rgba(80,220,255,.6)
- Continuous hue-rotate animation (4s) rotates the entire shadow stack
- wave-float animation (3s): position oscillates -8px to +8px

**Privacy disclaimer added:**
  This app is completely private. Your data stays on your device.
Accurate: MediaPipe WASM local, camera never leaves browser,
score cards in localStorage only, no backend, no analytics.

### ,e5e5b Fix: record page hanging on first frame

**Problem:** Record page rendered one frame then froze.

**Root cause:** audio.play() was removed in an earlier patch. Without the song playing,
audio.currentTime stayed at 0, beat was always 0, captureEvenBeat() never fired,
and the rAF loop drew the same frozen frame on every tick.

**Fix:** Restored audio.play() call in startRecordingSession().

### cb21bcd Fix: browser autoplay policy violation in record page

**Problem:** Error shown to user: Could not play the song from /audio/song.mp3.
File exists. The actual error was audio.play() throwing NotAllowedError.

**Root cause:** Browser autoplay policy requires play() to be called synchronously within
the user gesture handler. The code awaited startCamera() and loadLandmarker() before
calling play() -- several seconds of async work, by which point the browser had cleared
the gesture context and blocked playback.

**Fix:** Call audio.play() as the very first operation in startRecordingSession(),
store the returned Promise, do camera/model setup in parallel, then await the Promise.
Song starts immediately on click; camera loads in background.

---

## Current Architecture

`
src/
  main.ts          Game: all 7 screens, pose detection, rendering, scoring, gallery
  style.css        Dark theme, neon buttons, screen transitions, HUD
  record.ts        Choreography recorder at /record (hidden page)
  record.css       Record-page-specific styles
  core/            Scoring engine, types, choreography parser (fully tested)
  data/choreography.json   Dance data (empty -- populate via /record page)
  __tests__/       mobile-performance + preservation property tests
  core/__tests__/  95 property-based tests for scoring correctness

public/
  audio/song.mp3   Game song (100 BPM)
  mediapipe/       MediaPipe WASM runtime
  models/          pose_landmarker_lite.task
`

## Key Constants

| Constant | Value | Purpose |
|---|---|---|
| BPM | 100 | Song tempo, drives beat counter and countdown timing |
| BEAT_MS | 600ms | Duration of one beat |
| LEAD_MS | 600ms | How far ahead the reference skeleton leads the player |
| SONG_CLIP_START | 0s | Record page: where in the song to start |
| SONG_CLIP_DURATION | 60s | Record page: how long to record |
| WAVE_HOLD_MS | 600ms | Wrist above shoulder hold time to trigger start |
| GALLERY_MAX | 5 | Max score cards in localStorage |
| MOBILE_THROTTLE | 66ms | Min time between detections on mobile (~15fps) |

## What Is Still a Shell

- **Scoring:** currently gameScore = beat (placeholder). Real scoring via scoreKeyframe()
  from src/core is implemented and tested but not yet wired into the game loop.
- **Choreography JSON:** src/data/choreography.json is empty. The game runs but shows
  no reference skeleton until a recording is dropped in via /record.
- **Dance Gallery share:** uses Web Share API with file attachment.
  Supported on mobile Chrome/Safari but not all desktop browsers.
### ,e5e5b Fix: record page hanging on first frame

**Problem:** Record page rendered one frame then froze.

**Root cause:** audio.play() was removed in an earlier patch. Without the song playing,
audio.currentTime stayed at 0, beat was always 0, captureEvenBeat() never fired,
and the rAF loop drew the same frozen frame on every tick.

**Fix:** Restored audio.play() call in startRecordingSession().

### cb21bcd Fix: browser autoplay policy violation in record page

**Problem:** Error shown to user: Could not play the song from /audio/song.mp3.
File exists. The actual error was audio.play() throwing NotAllowedError.

**Root cause:** Browser autoplay policy requires play() to be called synchronously within
the user gesture handler. The code awaited startCamera() and loadLandmarker() before
calling play() -- several seconds of async work, by which point the browser had cleared
the gesture context and blocked playback.

**Fix:** Call audio.play() as the very first operation in startRecordingSession(),
store the returned Promise, do camera/model setup in parallel, then await the Promise.
Song starts immediately on click; camera loads in background.

---

## Current Architecture

`
src/
  main.ts          Game: all 7 screens, pose detection, rendering, scoring, gallery
  style.css        Dark theme, neon buttons, screen transitions, HUD
  record.ts        Choreography recorder at /record (hidden page)
  record.css       Record-page-specific styles
  core/            Scoring engine, types, choreography parser (fully tested)
  data/choreography.json   Dance data (empty -- populate via /record page)
  __tests__/       mobile-performance + preservation property tests
  core/__tests__/  95 property-based tests for scoring correctness

public/
  audio/song.mp3   Game song (100 BPM)
  mediapipe/       MediaPipe WASM runtime
  models/          pose_landmarker_lite.task
`

## Key Constants

| Constant | Value | Purpose |
|---|---|---|
| BPM | 100 | Song tempo, drives beat counter and countdown timing |
| BEAT_MS | 600ms | Duration of one beat |
| LEAD_MS | 600ms | How far ahead the reference skeleton leads the player |
| SONG_CLIP_START | 0s | Record page: where in the song to start |
| SONG_CLIP_DURATION | 60s | Record page: how long to record |
| WAVE_HOLD_MS | 600ms | Wrist above shoulder hold time to trigger start |
| GALLERY_MAX | 5 | Max score cards in localStorage |
| MOBILE_THROTTLE | 66ms | Min time between detections on mobile (~15fps) |

## What Is Still a Shell

- **Scoring:** currently gameScore = beat (placeholder). Real scoring via scoreKeyframe()
  from src/core is implemented and tested but not yet wired into the game loop.
- **Choreography JSON:** src/data/choreography.json is empty. The game runs but shows
  no reference skeleton until a recording is dropped in via /record.
- **Dance Gallery share:** uses Web Share API with file attachment.
  Supported on mobile Chrome/Safari but not all desktop browsers.