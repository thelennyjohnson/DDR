# Server address set

- src/config.ts points at the owner’s Cloudflare Worker. Not yet verified from here (sandbox cannot reach workers.dev).

# Online gallery wired

- Publish checkbox when naming a dance, online grid, ?dance=<id> loads shared dances, Challenge links carry the id, Report calls the server. Offline (no address) it still shows samples. Needs the deployed address.

# Cloudflare server

- worker/ (API + D1 schema), core/danceCodec + publish checks with tests, docs/DEPLOY_CLOUDFLARE.md. Not deployed. Client not wired yet.

# WebGL club background (owner)

- src/gallery/clubgl.ts: wall, equaliser, floor, beams, mirror ball in one shader; falls back to flat 2D. Avatar research in docs/IDEA_UNIVERSAL_AVATARS.md.

# Gallery grid (plan G, D4, D6)

- Popular grid by popularity score with characters dancing 3s loops; tap for swipe view; own dances performed by a character; "You copy this" box removed. Samples until the Cloudflare gallery.

# U7: loading and error polish

- Warming-up spinner while camera and model load; full-screen error with Try again and Home; keyboard focus outline; Shuffle emoji removed. Next: U8, or storage / Snap Lens (needs owner).

# MP4 and video share (owner)

- Download/share only H.264 MP4 (score card where the browser cannot); share button above download sends video plus site link.

# Results header (owner)

- DDR wordmark on top; level tag beside the score (accuracy: NOOB <50, VIBER <65, PRO <80, LEGEND 80+); video card smaller, fixed 4:5.

# Create your dance, stage 1

- Record 32 beats, name it, saved on this phone; gallery "Your dances" (play, delete); ?dance=<own id> loads it. Built-in sample Challenge links still ignored. No public sharing yet.

# Results layout (owner)

- Full-width Play again, Challenge a friend (share sheet: WhatsApp, Facebook, X, copy, native) and outlined Create your dance (placeholder); Download on the video. To-dos added to ROADMAP.

# Dance replay on results (owner)

- The game canvas is recorded on the device (src/replay.ts) and plays large on results; Download video and Challenge use it; card is the fallback. Nothing is uploaded. Replaces the earlier "no videos" decision for local download/share only.

# 3D look and spacing (owner)

- Raised 3D buttons and extruded text, tilted stat tiles, more space on results, outlined Download button.

# Results buttons

- Play again and Challenge a friend (same size; Share merged in) plus a round Download button. Fixed: U6 had deleted these buttons' click handlers.

# Buttons and repeated score (owner feedback)

- Colourful filled pill buttons on results and gallery; score no longer shown twice.

# U6: Your plays tab

- Saved score cards moved into gallery.html (Share, Save, two-tap Delete, empty state); old Score Gallery screen removed; home Gallery button opens the tab.

# Skeleton overlay (owner request)

- Ghost is see-through, glued to the player's shoulders and size, mirrored; no tint or player skeleton while dancing; scoring now matches the ghost on screen (not one beat behind).

# U5: dance gallery feed

- Full-screen swipe feed, For you / New tabs, Challenge / Share / Report rail, no emoji. Report only hides on this device (no backend). ?dance= is still ignored by the game. Old card list and modal removed.

# U4: results screen

- Level stamp, holographic count-up score, accuracy and best combo, card preview, Play again plus icon row; canvas score card restyled. Next: U5.

# Gamified HUD (owner request)

- Holographic beat-pulsing score/accuracy 10% from bottom; two-line pop-and-fade callouts; +points and grade per good beat; punch-in screen transitions; end score counts up. Design standard added to HANDOFF.md.

# U3: in-game HUD

- Top bar (score, beat dots, accuracy), no pills, BPM removed; combo (3+ beats at 70+, new core/combo.ts + tests); emoji removed from motivators; skeletons drop finger lines and face dots. Tests 111/113 (same 2 known failures). Next: U4.

# U2: pre-game screens

- Framing, wave and countdown restyled: headline and subtext at the top (owner request), SVG hand (no emoji), ring fills while the hand is held up, ring and number pulse to the beat. Fixed: on replay the old wave timer could start the countdown instantly. Screenshot extras/screenshots/10_pregame_u2.png (no camera feed behind it). Next: U3.

# U1: new theme + Home

- New src/ui/{theme.css,icons.ts,home.ts}, src/core/beatPulse.ts (+3 tests). Home: pulsing RGB-shift background with grain, beat-pulsing buttons and title, SVG icons, music starts on first tap and loops on Home (pauses when leaving). Plan for the rest in docs/UI_REDESIGN.md (U2-U8). Tests 109/111 (same 2 known failures).

# B3 research + C1 started

- docs/SNAP_FACTS.md: Bitmoji 3D + body tracking facts and open questions.
- lens/README.md with owner steps to create lens/DDR-Lens in Lens Studio. C1 NOT ticked until the owner confirms it previews.

# Music research + phone-test build

- docs/SNAP_FACTS.md: Snap music rules (need to 'hold all rights'; Pixabay licence not explicitly covered).
- Pose-model and camera errors now show the real error text on screen (helps debug Safari / old Samsung).
- Production build smoke-tested in headless Chromium: reaches the wave screen, no errors.

# A6: framing accepts close OR far (Phase A complete)

- core: `detectBodyMode(landmarks)` ('full' if knees+ankles visible and in image, 'upper', or null) + 4 tests. Framing flash now says 'Full body mode' / 'Close-up mode'; framing prompt no longer says to step back; game-over meta and score card show the mode the player mostly danced in. Screenshot extras/screenshots/09_framing_mode.png (no camera feed behind it).
- Note: the framing screen had no 4-second auto-advance; it advances as soon as a shoulder is visible (unchanged). Tests 106/108 (same 2 known failures).

# A5: UI uses the real score

- Game-over screen, score card, gallery cards and share text show POINTS + average ACCURACY %; levels now by accuracy (ROOKIE <50, DANCER <65, PRO <80, LEGEND). README level table added.
- Screenshot: extras/screenshots/08_game_over_real_score.png (fake numbers). HUD pill unchanged (shows points live). extras/demo-mode/main.demo.ts is stale vs main.ts.

# A4: scoring wired into the game loop

- src/main.ts: each new detection is scored with `scoreBeat` against the ghost pose from LEAD_MS ago (`getRefFrame(t, 0)`); the best score within a beat is banked at the beat change; `gameScore` = rounded running total. HUD/level thresholds still tuned for old beat counts (A5).
- Check on bundled dance: copying = 100 avg, standing still = ~47 avg (test gameScoring.choreo.test.ts). Tests 102/104 (same 2 known failures).

# A3: scoring adapter

- New src/core/gameScoring.ts: `scoreBeat(playerWorld, refWorld, config) -> {score 0..100, mode 'upper'|'full', jointsUsed}`; uses only landmarks visible in BOTH; full mode only if knees+ankles visible in both; below min joints -> 0; never throws. Exported from core/index.ts.
- 8 new tests in src/core/__tests__/gameScoring.test.ts. tsc clean; tests 101/103 (same 2 known failures).

# A2: player world landmarks

- src/main.ts: store `result.worldLandmarks[0]` as `currentWorld` next to `currentLandmarks`; console hook `__ddrWorldCount()` returns its length (33 with a pose). No behavior change.
- tsc clean; tests 93/95 (2 known mobile-performance failures).

# What's new: Dance Gallery with club mojis

Open `/gallery.html` (or `/gallery` on Vercel). Run `npm install && npm run dev` first.

New files
- gallery.html, src/gallery.ts, src/gallery.css  - the gallery page, sorting chips, full-screen player
- src/gallery/pose.ts   - loads the choreography and interpolates a pose at any beat (loops seamlessly)
- src/gallery/avatar.ts - four original cartoon characters (Zuri, Kai, Mo, Bea) driven by the 33 pose landmarks
- src/gallery/club.ts   - club scene: LED equaliser wall, beams, disco ball, speakers, beat-flashing floor, crowd,
                          plus a "YOU COPY THIS" skeleton inset showing what players follow in the game

Changed files
- vite.config.ts  - added gallery.html as a build page
- vercel.json     - added /gallery rewrite

Notes
- Gallery entries are SAMPLE data (names, counts) reusing the single recorded choreography.
- The characters are original designs, not Bitmoji. Real Bitmoji needs Snap's SDKs.
- Debug: /gallery.html?freeze=12.5 pins the animation clock at 12.5 seconds.
- Known issue (not touched): src/main.ts fetches '/src/data/choreography.json', which does not exist in a
  production build, so the game's ghost would be missing when deployed. Fix: import the JSON with ?url
  (as src/gallery/pose.ts does).
- 2 tests in mobile-performance.property.test.ts fail; they also fail in the original upload ("MUST FAIL" bug-condition tests).

# Track picker: shuffle / back / next

After "Dance Now" the player now sees a "Pick your track" screen: Back, Shuffle, Next, and "Dance to this".
Tracks are listed most popular first. The selected track previews as soon as it is shown, and its BPM drives the
beat counter, ghost timing, countdown and score card (this also fixes the BPM pill that always showed 100).

Add a song
1. Drop the mp3 into public/audio/ (pick high-tempo dance tracks; ~2 MB each is fine for the web).
2. Add an entry to public/audio/tracks.json: { "id", "title", "artist", "bpm", "url": "/audio/yourfile.mp3", "popularity" }
   - bpm must be the real tempo, because the choreography is beat-based and scoring timing uses it.
   - popularity is a curated seed number. With no backend there are no real global play counts yet, so the list
     order is popularity + plays on this device. A backend can replace the seed later.
3. Check licensing and add the credit to public/audio/CREDITS.md.

New/changed: src/tracks.ts (new), src/main.ts (picker screen; BPM/BEAT_MS/LEAD_MS now change per track),
src/style.css, public/audio/tracks.json (currently lists only the original song).

# Planning session
- Added ROADMAP.md: chunked step-by-step plan (Phases A-F). Snap Lens is primary; web is backup.
- README.md now points to ROADMAP.md. No code changed. Next chunk: A1.
- ROADMAP updated: songs come from owner (no Snap music library), added C6b track picker, Lens Studio requirements, Bitmoji animation route.
- A1 done: main.ts now imports choreography.json with ?url so the ghost loads in production builds. tsc clean, build OK, tests 93/95 (same 2 known failures). Next: A2.
- Decision: support both close and full-body play via adaptive scoring (ROADMAP A3, new A6). No code changed.
- Roadmap Phases D+E rewritten for data-only dances, shared gallery, live previews, generic 3D web avatar. Added B5 and docs/DANCE_FORMAT.md sketch. No code changed.
- Song picker switched off via SONG_PICKER_ENABLED=false in main.ts; Dance Now goes straight to the single song (audio unlocked in the click). Added FINISH_PLAN.md (build order). Default random character decision recorded. tsc clean; verified in headless browser: Dance Now -> framing screen.
- Confirmed player view (ghost centered, seen from behind, x not negated). Added Phase G (flow screens + profiles) and decisions to ROADMAP; FINISH_PLAN updated. Found: bundled choreography.json looks generated (symmetric arm moves, fixed head), not a human recording; real recording is chunk C9/F4.
- Decision: main dance screen stays skeleton-only. 3D character used in gallery previews/replay/challenge/profile; E4 (faint character ghost) is optional and off by default.
- Added HANDOFF.md (single start-here doc for any AI). Next chunk: A2.
