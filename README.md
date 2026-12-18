# Dance Dance Resurrection (DDR)

A fun AR dancing game to play with friends. The player copies a reference skeleton on screen while their body is
tracked by the camera. Two targets are planned:

1. **Snap Lens** (Lens Studio): **PRIMARY target** (goal: Snap creator payouts). NOT STARTED yet; see ROADMAP.md Phase C.
2. **Web app** (this repo, working today, backup/companion): Vite + TypeScript + MediaPipe Pose, runs fully in the browser.

> **START HERE: read HANDOFF.md.** If you are an AI assistant continuing this project: read this whole file first, then `CHANGES.md` and `BUILD_LOG.md`.**
> **Then read `FINISH_PLAN.md` (build order) and `ROADMAP.md`: build ONE small chunk at a time, in order, and hand off with a zip.**
> Update this file and `CHANGES.md` at the end of every session.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173   (game: /, gallery: /gallery.html, recorder: /record.html)
npm run build      # tsc + vite build -> dist/
npm test           # vitest (see "Known issues" for 2 expected failures)
```

Camera needs HTTPS or localhost. Deploys to Vercel (`vercel.json` has rewrites for `/record` and `/gallery`).

## Pages

| URL | Entry | Purpose |
|---|---|---|
| `/` | `index.html` -> `src/main.ts` | The game (all screens, below) |
| `/gallery.html` | `src/gallery.ts` | "Dance Gallery": animated cartoon avatars in a club scene (SAMPLE data) |
| `/record.html` | `src/record.ts` | Hidden choreography recorder. Dance to a song, export `choreography.json` |

## Game flow (src/main.ts)

Landing -> Track picker -> Framing (step back) -> Wave to start -> Countdown 3-2-1 -> Game -> Game over (score card) -> Score Gallery.
Screens are `div.screen` toggled by `only(el)`. Everything is rendered into one `<canvas id="stage">` over a hidden `<video>`.

## Architecture

```
src/
  main.ts            Game: screens, camera, MediaPipe, ghost skeleton, HUD, score card, local score gallery
  style.css          Dark neon theme
  tracks.ts          Loads public/audio/tracks.json, sorts by popularity + local plays
  record.ts / .css   Choreography recorder
  gallery.ts / .css  Dance Gallery page
  gallery/pose.ts    Loads choreography, interpolates pose at any beat (loops)
  gallery/avatar.ts  4 original cartoon characters (Zuri, Kai, Mo, Bea) driven by 33 landmarks
  gallery/club.ts    Club scene + "YOU COPY THIS" skeleton inset
  core/              PURE TypeScript scoring engine (no DOM/MediaPipe). Import only via core/index.ts
    angles.ts        Joint angles from world landmarks
    scoring.ts       scoreJoint / scoreKeyframe
    choreography.ts  parse/format choreography JSON
    types.ts         Types + DEFAULT_SCORING_CONFIG
  data/choreography.json   The recorded dance (33 world landmarks per keyframe, every 4 beats)
public/
  audio/song.mp3, tracks.json, CREDITS.md
  models/pose_landmarker_lite.task, mediapipe/*.wasm   (local, no CDN; ~35 MB)
extras/
  demo-mode/main.demo.ts   main.ts + window.__demo hook that fakes a player skeleton (screenshots only)
  screenshots/             Reference screenshots of every screen (preview_* = latest)
```

## Key constants (src/main.ts; BPM/BEAT_MS/LEAD_MS change per selected track)

| Constant | Value | Meaning |
|---|---|---|
| BPM | per track (127 default) | Drives beat counter, ghost timing, countdown |
| LEAD_MS | = one beat | Ghost skeleton leads the player by one beat |
| WAVE_HOLD_MS | 600 | Wrist above shoulder this long starts the game |
| GALLERY_MAX | 5 | Score cards kept in localStorage |
| MOBILE_THROTTLE | 66 ms | Max ~15 detections/s on mobile; input capped 480x640 |
| FRAME_JOINTS | [0,11,12,13,14,15,16,23,24] | Upper body only, by design (phone at 1-2 ft) |

localStorage keys: `ddr_choreo_v1` (user recording overrides bundled), `ddr_gallery_v1`, `ddr_plays_v1`.

## Design decisions (do not undo without asking the owner)

- **Privacy first**: no backend, no analytics, camera never leaves the device. The landing page says so; keep it true.
- **Close (upper body) OR far (full body)**: both allowed, auto-detected, scored as a percentage of visible joints (see ROADMAP A3/A6). Original BUILD_LOG decision was upper-body only; this supersedes it.
- **Ghost is back-facing** (x not mirrored): your right arm = ghost's right arm. Player view is a selfie mirror.
- **Original characters only** in the gallery (not Bitmoji). Real Bitmoji requires Snap's SDKs.
- **Music must be properly licensed** (currently Pixabay; owner supplies more songs, not Snap library). Record credits in `public/audio/CREDITS.md`.
- Choreography is **beat-based**, so a track's `bpm` in tracks.json must be its true tempo.
- Keep `src/core` pure and tested. Do not import DOM/MediaPipe into it.

## Adding a song

1. Put the mp3 in `public/audio/` (~2 MB, high tempo).
2. Add `{ id, title, artist, bpm, url, popularity }` to `public/audio/tracks.json` (bpm = real tempo).
3. Credit it in `CREDITS.md`.
4. Record a choreography for it at `/record.html` (currently ONE choreography is shared by all tracks).

## Known issues / TODO (priority order)

1. ~~Scoring is a placeholder~~ DONE (A2-A5): `scoreBeat()` runs on each detection, best-of-beat is banked; score = points, level = average accuracy.
2. **Production bug:** `CHOREO_URL = '/src/data/choreography.json'` does not exist in a built/deployed app, so the ghost
   is missing in production. Fix: `import choreoUrl from './data/choreography.json?url'` (as `gallery/pose.ts` does).
3. **One choreography for all tracks.** Needs a per-track choreography (e.g. a `choreoUrl` field in tracks.json).
4. **Gallery data is fake** (names, challenge/share counts). Needs a backend or Snap-side storage to be real.
5. **Challenge a Friend / Share** only use Web Share API and image files; no real challenge links yet.
6. **2 failing tests** in `src/__tests__/mobile-performance.property.test.ts` (intentional "bug condition" tests,
   also failing in the original upload). Everything else passes (93/95).
7. `BUILD_LOG.md` has duplicated sections; `docs/BUILD_LOG.md` is a stub. Consolidate when convenient.
8. `package.json` pins very new majors (TypeScript ~7, Vite 8, Vitest 5); they work today, don't downgrade casually.

## Snap Lens plan (not started)

Goal: same game as a Lens Studio lens. To confirm with the owner before building:
- Lens Studio has built-in body tracking, so MediaPipe is not needed there; reuse the **core scoring math** (port
  `src/core` angle + score logic) and the **choreography JSON** format.
- Ghost skeleton as an overlay; beat clock from the track's BPM.
- Keep parity with the web app: same scoring and levels (accuracy = average per-beat score: ROOKIE < 50%, DANCER < 65%, PRO < 80%, LEGEND).
Put Lens Studio work in a new top-level folder `lens/` and document it here.

## Conventions for AI contributors

- Run `npx tsc && npm test` before finishing; `npm run build` if you touched config or imports.
- Match existing style: terse TS, neon theme, mobile-first (test at ~390x780).
- Never claim something works without running it. Be honest about the 2 known failing tests.
- Log work in `CHANGES.md` (what/why/files). Record the owner's answers to open questions in this file.
- Always deliver a downloadable zip WITHOUT `node_modules/` and `dist/`, and show the owner a preview.


## Levels (A5)
Points = sum of the best 0-100 match per beat. Level uses average accuracy (points / beats):

| Level | Accuracy |
|---|---|
| ROOKIE | < 50% |
| DANCER | 50-64% |
| PRO | 65-79% |
| LEGEND | 80%+ |
