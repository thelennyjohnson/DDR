# HANDOFF: Dance Dance Resurrection (DDR)

Paste this to a new AI along with the zip: **"Read HANDOFF.md, then do ONLY the next unchecked chunk in ROADMAP.md, then stop and re-zip."**
Files to read in order: HANDOFF.md (this), README.md (architecture), FINISH_PLAN.md (order), ROADMAP.md (chunks + decisions), CHANGES.md (history).

## HOW PLAY WORKS (owner)
The player does NOT copy a picture shown separately. A see-through skeleton is laid over their own body on the plain camera feed (no background, box, tint or second skeleton) and they move with it, close-up or full body.

## DESIGN STANDARD (owner's prompt: apply to EVERY UI change)
> "Gamify this to be more like video games, in animation, points, transitions. Like if Beat Saber made a Snap game: that kind of UX and flow."

- Feel: neon arcade rhythm game inside a camera lens. Camera and skeletons stay the hero; little text, no flat pills or form-like UI.
- In-game: score and accuracy big, holographic, about 10% above the bottom edge, transparency and glow pulsing with the beat.
- Callouts (combo, KEEP GOING): huge, stacked on two lines, pop in, hold briefly, fade out. Never permanent, never blocking touches.
- Every scored beat gives feedback (+points and grade). Screen changes punch in; numbers count up.
- Main buttons are colourful raised 3D pills; text has 3D depth; Download alone is an outlined icon button with a label. Show each number once per screen.
- Headlines and subtext on framing/wave/countdown sit at the TOP, never near the bottom margin.
- Beat sync uses core/beatPulse (`--beat`). Respect prefers-reduced-motion. No emoji as icons.

## 1. What this is
A dance game: the player copies a skeleton "ghost" while their body is tracked by the camera, then scores, challenges friends by link, and browses a
shared gallery of dances. **Snap Lens (Lens Studio + Bitmoji) is the PRIMARY target** (goal: Snap creator payouts; owner is 18+). The **web app** (this repo)
is the backup/companion and the place the logic is prototyped before porting to the Lens.

## 2. State right now (see CHANGES.md)
- Web game runs end to end: Home -> Dance Now -> framing -> wave -> countdown -> dance -> game over -> score gallery.
- ONE song (127 BPM, Pixabay). Track picker is switched OFF by `SONG_PICKER_ENABLED = false` in `src/main.ts`; Dance Now goes straight to the song.
- Done: A1 (production choreography loading fix).
- Scoring is a PLACEHOLDER (`gameScore = beat`). Real scoring in `src/core` is built/tested but not wired in (chunks A2-A5).
- The bundled dance (`src/data/choreography.json`) looks GENERATED (symmetric arm moves, fixed head), not a human recording. A real one is needed later (C9/F4).
- Dance Gallery page (`/gallery.html`) uses SAMPLE data and 2D cartoon characters. Tests: 93/95 pass; the 2 failures are known, in
  `src/__tests__/mobile-performance.property.test.ts`, and were failing in the original upload.

## 3. Decisions (owner-approved, do not change without asking)
- **Snap primary, web backup.** Bitmoji on Snap (the user's own, via Lens Studio's Bitmoji 3D component; no extra SDK). Web: one cute, friendly, generic 3D character
  (random default, restyle-able later: hair, eyes, colors). Everything on-device on web: no selfie upload, no exports, no third-party avatar cloud.
- **Player view:** one full-screen view; skeleton ghost (pink) centered, seen from BEHIND, leads the player by one beat, over the player's mirrored camera view
  with their own skeleton (cyan). Right arm on screen right = copy with your right arm. The main dance screen stays SKELETON-ONLY (no character overlay).
  The 3D character appears in gallery previews, replay, challenge cards, profile. (E4 faint-character ghost is optional, off by default.)
- **Body framing:** close (upper body) OR far (full body), both allowed, auto-detected, scored as a PERCENTAGE of joints visible in both player and reference.
- **Flow:** Home -> Dance (solo, default dance) -> Game over with ICON row (Replay loop, Challenge a friend link, Create your own dance) -> Dance Gallery
  (browse; create your own: pick song, record, NAME it, publish; challenge friends).
- **Dances are DATA, never video** (`docs/DANCE_FORMAT.md`, ~10-50 KB: name, song id, keyframes, avatar style). Gallery previews are rendered LIVE on the viewer's
  phone (3 s loop, only visible cards animate). No GIFs/videos/photos stored.
- **Sharing = links only. No file sharing.** No global leaderboard; scores/challenges are among friends. The gallery is public, one mixed gallery sorted by popularity
  (plays + challenges + reshares, decayed by age).
- **Profiles:** lightweight. Web: auto random nickname (editable, name-filtered) + anonymous device id; profile page `/u/<id>`; no login. Snap: Snapchat identity + Bitmoji.
  Dance name is required (name-filtered). Duplicate nicknames allowed; the id is the identity.
- **Safety/Snap policy:** simple name filter + Report button. Stay within Snap's rules to keep payout eligibility (research chunks B1-B5; payouts need 18+, a supported
  country, original Lenses, moderation-guidelines compliance; Snap says Bitmoji can't be used commercially/in ads: VERIFY it doesn't affect payouts).
- **Storage:** Snap Lens uses Snap's own storage/sharing (what is allowed: VERIFY in B4). Web uses our own small storage service (D8).
- **Audience:** teens and up, TikTok-style dances. Players can be any age.
- **Music:** only the default song for now (not Snap's library). Keep license proof in `public/audio/CREDITS.md`.

## 4. Build rules
1. ONE chunk at a time, in order (FINISH_PLAN.md). Finish it fully; never leave the repo broken.
2. End every session: tick the chunk in ROADMAP.md, add 1-3 lines to CHANGES.md, run `npx tsc && npm test` (expect 101/103 (2 known failures: one in mobile-performance, one in preservation "normalized landmark coordinates")), zip WITHOUT `node_modules/` and `dist/`
   (`zip -qr DDR-game.zip DDR -x "DDR/node_modules/*" "DDR/dist/*"`), tell the owner the next chunk. Always show the owner a preview/screenshot when UI changes.
3. Stop at the end of a chunk if budget is low. Do not start what you can't finish.
4. Keep `src/core` pure TypeScript (no DOM) so it can be ported to Lens Studio. Add tests for every pure function.
5. Do not invent Snap/Lens Studio facts. Anything marked VERIFY goes into `docs/SNAP_FACTS.md` with a source link (developers.snap.com/lens-studio, ar.snap.com).
6. Reminder duty: when the Snap work reaches chunk C1, TELL THE OWNER to install Lens Studio (free; Windows 11 64-bit or macOS 12+, 8 GB RAM,
   GPU at least Intel HD Graphics 5000-class with a current driver; a dedicated GPU is not required). The owner asked to be told.

## 5. Practical tips learned
- Dev server: `npm run dev` (use a fresh port if one is busy). Headless browser tests need `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`
  and `--use-gl=swiftshader --enable-unsafe-swiftshader` or the pose model fails to load. `extras/demo-mode/main.demo.ts` simulates a player without a webcam.
- Audio must start inside a user gesture (browser policy). The game unlocks it in the Dance Now click, then plays after the countdown.
- Don't use `pkill -f` with a pattern that appears in your own command line (it kills the shell).
- Mobile: pose detection is throttled to ~15 fps and input capped at 480x640; keep it that way.

## 6. NEXT CHUNK: wire the game and gallery to the Cloudflare address once the owner has deployed (ROADMAP, Cloudflare gallery progress).

## 7. Open items for the owner
- A real dance recording (use `/record.html`; checklist when we get there: good light, plain background, full upper body in frame, dance to the song).
- Whether to check the payout country/eligibility list now (B1) before investing in the Lens.
- Order preference: web Milestones 1-4 first, or start the Lens earlier in parallel (a second AI/owner can do Phase B research any time).
- G7 (rename nickname + report button) is the least urgent chunk; do it last in Phase G.
