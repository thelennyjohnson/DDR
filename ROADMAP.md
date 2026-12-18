# DDR ROADMAP: step-by-step, built in small chunks

**Owner decisions (confirmed):**
- **Snap Lens is PRIMARY** (goal: qualify for Snap's creator payouts). Web app is the backup / companion.
- Multiplayer = **Dance vs Friends**: a gallery of other people's dances; you can like, challenge, try to complete a
  dance, and share a link to challenge your own friends. (Not live co-play.)
- Snap: use each person's **own Bitmoji** via Lens Studio's built-in Bitmoji support. Avoid downloading extra SDKs unless
  absolutely required. (Lens Studio itself must be installed to make a Lens; that is unavoidable.)
- Web: simple **3D-looking** avatar (small low-poly model). Not Bitmoji.
- Music (UPDATED): **Not using Snap's asset library** (owner says it lacks the needed songs). Use the current default song (Pixabay, 127 BPM) and
  make it easy to add more. The owner will supply songs; the Next/Back/Shuffle track picker cycles through them (web already has this; Lens needs it, see C6/C6b).
  RISK to check at submission (B2): Snap may reject music it can't verify as licensed; keep license proof in `public/audio/CREDITS.md`.
- Owner works across several AI apps and may run out of credits at any time.

- **Dance modes (decided):**
  - *Default dance*: everyone plays the built-in dance (to the default song); you can challenge a friend to it by LINK (no files, no videos, no photos).
  - *Create your own*: record a dance; it is published to the SHARED GALLERY (public). Friends-only scoring/challenges; no global leaderboard.
  - Gallery is ONE mixed gallery across songs, sorted by popularity (plays + challenges + reshares + new creations).
  - Audience: teens and up (core Snapchat), TikTok-style dances. Owner is 18+.
  - A simple **name filter** (blocked words) on dance names + a Report option. Check Snap's UGC rules (B5).
  - **Storage**: Snap Lens uses Snap's own storage/sharing (whatever B4 confirms is allowed). Web app uses our own small storage service.
  - A dance is stored as keyframe DATA only (see `docs/DANCE_FORMAT.md`, ~10-50 KB). **No videos, no GIFs, no photos stored.**
  - Gallery previews are **rendered live on the viewer's phone**: the avatar acts out ~3 seconds of the dance on a loop. Only animate
    cards that are on screen. Optional tiny static poster image (a few KB) while loading.
  - Web avatar: one cute, friendly generic 3D character, restyle-able (hair, eyes, colors); all on-device, no export, no selfie upload.
  - Snap avatar: the player's own Bitmoji. NOTE (VERIFY, B3/B5): Bitmoji 3D is available for the user ("Me") and their friends; a stranger's
    Bitmoji may not be available, so the public gallery in the Lens may show the VIEWER's Bitmoji (or a generic avatar) doing the creator's dance.

- **One song for now (decided):** the track picker (Back/Shuffle/Next) is switched OFF; "Dance Now" goes straight to the one default song.
  Code is kept: set `SONG_PICKER_ENABLED = true` in `src/main.ts` to bring it back when more songs exist.
- **Default character (decided):** every new player gets a random cute default character (random hair/colors from a friendly preset list). Customizing comes later (E5).
- **Player view (confirmed in code):** ONE full-screen view. The reference skeleton ("ghost", pink) is drawn at the CENTER of the phone, scaled to ~78% of
  the screen, over the player's own mirrored camera view with the player's skeleton (cyan). It is seen from BEHIND (like watching a dancer from behind):
  the ghost's right arm is on screen right = copy it with YOUR right arm. In code: `drawRefSkeleton()` does not negate x. The main dance screen stays SKELETON-ONLY so the player can follow it and still see themselves.
  The 3D character is NOT drawn over the main dance screen (too bright/blocks the player). It appears in gallery previews, replay, challenge cards and profile,
  rendered from behind (camera behind the character) to match the skeleton's view. The ghost leads the player by one beat.
- **Game flow (decided):** Home -> Dance (solo, default dance, one song) -> Game over with ICON row (Replay loop, Challenge a friend by link, Create your own dance)
  -> Dance Gallery (browse; Create your own dance: pick song, record, NAME it, publish; then challenge friends). Created dances appear in the shared gallery AND on your profile.
- **Profiles (decided):** lightweight. Web: auto random friendly nickname (e.g. "Sunny Panda", editable, name-filtered) + anonymous device id + character style; profile page `/u/<id>`;
  no login. Snap: use Snapchat identity + Bitmoji (VERIFY what a Lens may read/save in B4). Every dance has a required name (name-filtered). Duplicate nicknames allowed; the id is the identity.
- **Body framing (decided): support BOTH, do not force.** Players may stand close (upper body) or far (full body). The game
  auto-detects which joints are reliably visible and scores only those, as a percentage, so both feel fair. See A3.

## RULES FOR EVERY AI (read first)

1. **Build ONE chunk at a time.** Never build a feature across the whole app in one go. If a chunk looks big, split it.
2. **Finish the chunk fully** (code + check passes) before starting the next. Never leave the project half-broken.
3. **End every session by:** (a) ticking the chunk's status below, (b) adding 3 lines to `CHANGES.md`, (c) running
   `npx tsc && npm test` for web chunks, (d) zipping the project WITHOUT `node_modules/` and `dist/`, (e) telling the owner
   exactly which chunk is next.
4. If you run low on budget, stop at the end of a chunk and hand off. Do not start a chunk you can't finish.
5. Do not invent Snap/Lens Studio facts. Anything marked VERIFY must be checked against official Snap docs
   (https://developers.snap.com/lens-studio and https://ar.snap.com) and written into `docs/SNAP_FACTS.md`.
6. Keep `src/core` pure TypeScript (no DOM); it is shared logic that gets ported to the Lens.

**Status key:** [ ] todo, [~] in progress, [x] done

---

## PHASE A: Fix the web app (small, safe, do first)

| ID | Chunk | Status |
|---|---|---|
| A1 | Fix production choreography loading | [x] |
| A2 | Get player WORLD landmarks from the detector | [x] |
| A3 | Pure scoring adapter + tests (no UI) | [x] |
| A4 | Wire adapter into game loop (score per beat) | [x] |
| A5 | HUD, game-over card and levels use real score | [x] |
| A6 | Framing screen accepts close OR far; shows detected mode | [x] |

**A1. Fix production choreography loading** (`src/main.ts`)
- Replace `const CHOREO_URL = '/src/data/choreography.json'` with `import choreoUrl from './data/choreography.json?url'` (same pattern as `src/gallery/pose.ts`).
- Done when: `npm run build && npm run preview` shows the ghost skeleton in the game (check console log "[DDR] Loaded bundled choreography").

**A2. Player world landmarks** (`src/main.ts`)
- The MediaPipe result already has `worldLandmarks`. Store them next to `currentLandmarks` (e.g. `currentWorld`).
- Done when: `console.log(currentWorld.length)` prints 33 while dancing. No other behavior change.

**A3. Scoring adapter** (new `src/core/gameScoring.ts`, export via `core/index.ts`, tests in `src/core/__tests__/`)
- Pure function: `scoreBeat(playerWorld, refWorld, config) -> { score: 0..100, mode: 'upper'|'full', jointsUsed }` using existing `scoreKeyframe`.
- **Adaptive:** use only joints visible (visibility above threshold) in BOTH the player and the reference. Upper set = head, shoulders, elbows, wrists, hips (ids 0,11-16,23,24). Full set adds knees + ankles (25-28). Mode = 'full' if the leg joints are reliably visible, else 'upper'. Score is a percentage of the joints used, never a sum, so close and far players are comparable.
- Require a minimum joint count (the core already has a min-joints rule); below it score 0, no crash.
- Handle missing/low-visibility landmarks (return 0 or skip, do not throw).
- Done when: new tests pass (identical pose = 100, very different = low, missing joints = no crash) and old 93 still pass.

**A4. Wire into game loop** (`src/main.ts` around line 488, where `gameScore = beat`)
- Once per beat: `scoreBeat(currentWorld, getRefFrame(songTime) at current beat)`. Add to a running total. Keep timing leniency: compare against the ghost frame from `LEAD_MS` ago (the ghost leads the player by one beat).
- Done when: standing still scores low, copying the ghost scores high (use `extras/demo-mode/main.demo.ts` to simulate).

**A5. UI uses real score** (`src/main.ts`)
- HUD pill, game-over screen and score card show the new score; re-tune level thresholds (currently ROOKIE<32, DANCER<64, PRO<128, LEGEND, tuned for the old beat-count score).
- Done when: new screenshots saved to `extras/screenshots/` and README level table updated.

**A6. Framing: close or far** (`src/main.ts`, framing screen; today `FRAME_JOINTS` forces upper body only)
- Keep the 4-second auto-advance. Accept the player if the upper-body joints are in frame. If legs are also visible show "Full body mode", otherwise "Close-up mode". No forcing, no error for either.
- Show the mode on the game-over card. Optionally keep separate leaderboards per mode (decide in D1; full body is harder to score well on).
- Done when both a close-up and a far-away test (demo mode) reach the countdown and score.

---

## PHASE B: Verify Snap facts (NO CODE, one short doc)

Output: `docs/SNAP_FACTS.md` with a source link and date for every fact. Each chunk is ~15 minutes.

| ID | Chunk | Status |
|---|---|---|
| B1 | Payout eligibility checklist | [ ] |
| B2 | Music: can a Lens ship outside (Pixabay) music? | [ ] |
| B3 | Bitmoji in Lens Studio (no extra SDK?) | [x] (partly; open items in docs/SNAP_FACTS.md) |
| B4 | Storage / sharing for Dance vs Friends | [ ] |
| B5 | Snap rules for public user-created content | [ ] |

**B1.** Snap's program (formerly "Lens Creator Rewards", now "Top Performer Payouts" plus "Lens+ Payouts") reportedly requires: creator 18+,
a supported country/region, original (not copied/easily repeatable) Lenses, Moderation Guidelines compliance, Lens published and
enrolled at submission. VERIFY: current country list, the minimum performance milestones (views/playtime), and anything about music.
Source: https://developers.snap.com/lens-studio/monetization/lens-creator-rewards and https://www.snap.com/terms/lens-creator-rewards-terms
**B2.** Owner decided NOT to use Snap's library. VERIFY only: Snap's rules for bringing your own audio into a Lens (license proof,
file size/length limits, moderation), and write the checklist for adding a song. Songs come from the owner; no song hunting needed.
**B3.** VERIFY: how to put the Snapchatter's own Bitmoji in a Lens and attach it to body tracking (Lens Studio has Bitmoji components /
templates; confirm it needs no external SDK and what the Bitmoji rig can do: animation, pose driving).
**B4.** VERIFY what a Lens can persist/share: Lens Cloud / storage, remote HTTP calls (and whether payout-eligible Lenses may use them),
deep links to a specific Lens with a parameter (challenge link). Write the simplest viable design and a fallback if no backend is possible
(e.g. share a recorded video Snap with the Lens link).

**B5.** VERIFY Snap's rules for a Lens with user-generated public content (names, a shared gallery): moderation/reporting requirements,
age rules, content guidelines, and what makes a Lens ineligible for payouts. Write the minimum we must implement (name filter, report button, etc.).

---

## PHASE C: Snap Lens (PRIMARY). New folder `lens/`

**Is Lens Studio required?** Yes. Lenses are built and published from Snap's desktop app (free, Windows/macOS). There is no web-only way found.
Requirements (Snap download page, v5.25.1, Nov 2026): Windows 11 64-bit or macOS 12+; Intel i3 2.5GHz / AMD FX 4300 / Apple M1 with 8 GB RAM;
GPU Intel HD Graphics 5000 / Nvidia GeForce 760 / AMD Radeon HD 5570 or better; latest GPU driver. A **dedicated graphics card is NOT required**: a
modern integrated GPU meets the stated minimum. Lens Studio will not run with no working GPU driver. Complex 3D Bitmoji scenes may still run slowly on weak PCs.
The owner should check: Windows 11? 8 GB+ RAM? (An AI can write the scripts and docs, but the owner opens/tests in Lens Studio.)
Bitmoji note (from Snap docs): Bitmoji avatars cannot be used for commercial purposes, including Ads. VERIFY in B1/B3 that payouts are OK.

Each chunk produces something you can preview in Lens Studio. Do not start C until B3 is done.

| ID | Chunk | Status |
|---|---|---|
| C1 | Empty Lens project + folder + docs | [ ] |
| C2 | Full/upper body tracking works | [ ] |
| C3 | Player's own Bitmoji follows the body | [ ] |
| C4 | Choreography converted to Lens format | [ ] |
| C5 | Ghost dancer plays the choreography | [ ] |
| C6 | Beat clock + default song | [ ] |
| C6b | Track picker: Back / Shuffle / Next between songs | [ ] |
| C7 | Scoring ported to the Lens | [ ] |
| C8 | Start flow: wave, countdown, game, end screen | [ ] |
| C9 | Record a real choreography for the Lens | [ ] |
| C10 | Publish checklist and submit | [ ] |

- **C1.** Create `lens/README.md` + a Lens Studio project in `lens/DDR-Lens/`. Note the Lens Studio version used. Done when it opens and previews.
- **C2.** Add body tracking from Lens Studio's templates. Done when joints move live in preview. VERIFY whether Lens Studio offers separate upper-body and full-body tracking and how it behaves when legs are off-screen; apply the same adaptive rule as A3.
- **C3.** Attach the user's Bitmoji to the tracked body (per B3). Done when it mirrors your movement.
  Snap docs (verified) say the Bitmoji 3D component has a "Body Tracking" mode and can ALSO be driven by pre-made animation
  (Animation Player; FBX/GLB e.g. from Mixamo using "Adapt to Mixamo"). So there IS a route for dances: see C5.
- **C4.** Write a script (`tools/convert-choreography.ts`) that turns `src/data/choreography.json` into a compact file the Lens loads. Done when the Lens can read beat + joint positions.
- **C5.** Ghost dancer, leading the player by one beat. Two routes, try in this order:
  (1) **Animated Bitmoji**: a dance animation (Mixamo FBX/GLB, or one made in Blender/Maya) played by Animation Player on a Bitmoji 3D component. Easiest, looks great, but the dance is the animation's, not our recorded choreography; the score then compares the player's pose to that animation's pose over time (needs pose data exported per beat).
  (2) **Driven by our choreography JSON** (33 landmarks per keyframe) retargeted onto the Bitmoji. More work.
  Write the chosen route in `lens/README.md`. Done when it loops cleanly.
- **C6.** Beat clock from the song BPM; play the default song (`public/audio/song.mp3`, 127 BPM). Done when ghost and beat stay in sync for 60 s.
- **C6b.** Songs live in a list (id, title, artist, bpm, audio asset). Next/Back/Shuffle switch song and BPM. Mirror `src/tracks.ts`. Done when 2+ songs cycle.
- **C7.** Port `src/core` angle + score math to Lens script (same formulas, same level thresholds as A5). Done when same inputs give the same score as the web app (add a small test vector table in `docs/`).
- **C8.** Wave to start, 3-2-1, play, game-over card. Mirror the web flow.
- **C9.** Record a proper dance (choreographer performs it; capture via the web `/record.html` page or Lens). Done when it is fun at the song's BPM.
- **C10.** Fill the checklist from B1 (age, region, moderation, enroll when submitting, originality). Submit.

---

## PHASE D: Dance vs Friends + Shared Gallery (data-only dances)

Spec first, then Lens, then web. Uses `docs/DANCE_FORMAT.md`.

| ID | Chunk | Status |
|---|---|---|
| D1 | Finalize `docs/DANCE_FORMAT.md` + challenge link format | [ ] |
| D2 | Core: encode/decode dance (pure TS + tests, `src/core/dance.ts`) | [ ] |
| D3 | Core: name filter (pure TS + tests) | [ ] |
| D4 | Core: popularity score function (pure TS + tests) | [x] |
| D5 | Web: record own dance -> save locally as a Dance object | [ ] |
| D6 | Web: gallery card plays a live 3-second looping preview | [x] |
| D7 | Web: challenge by link (default dance first) | [ ] |
| D8 | Web: small storage service for the shared gallery (our storage) | [ ] |
| D9 | Lens: same flows on Snap storage (after B4/B5, C done) | [ ] |

- **D2-D4 are pure code with tests: ideal small chunks for any AI.**
- **D6**: reuse `src/gallery/pose.ts` (interpolates a pose at any beat, loops). Loop a 3 s window starting at the dance's best-looking beat range. Use IntersectionObserver so only visible cards animate; cap at ~4 animating cards at once.
- **D7**: link = site URL + dance id (+ optional challenger id). Default dance has the fixed id `default`. Link carries no data blob; it only points to a stored dance.
- **D8**: tiny key-value API (create/get/list/like/play/report). Stores only dance data, name, song id, avatar-style settings. No camera data.

---

## PHASE E: Web 3D avatar (backup app): ONE cute generic character, restyle-able

| ID | Chunk | Status |
|---|---|---|
| E1 | Decide stack + model (`docs/WEB_3D.md`) | [ ] |
| E2 | Render the generic character in the gallery (static) | [ ] |
| E3 | Drive it from 33 landmarks (retarget to its rig) | [ ] |
| E4 | (OPTIONAL, off by default) character as a faint ghost option in the game | [ ] |
| E5 | Customizer: hair style/length, eyes, skin, outfit colors | [ ] |
| E6 | Save style settings on-device; embed them in a Dance (a few bytes) | [ ] |

- E4 is optional: only if the owner wants it later; if built, ~40-50% opacity, outline/hologram style, never covering the player, and a toggle to turn it off.
- E1: three.js + a stylized humanoid (VRM or a small GLB). Friendly Sims/Pixar-like, NOT realistic. Under ~1-2 MB. Record the license in `public/models/CREDITS.md`.
- No selfie upload, no export, no third-party avatar cloud. (Optional later: on-device face-color suggestions only.)

---

## PHASE G: Flow screens + profiles (web first; mirror in Lens later)

| ID | Chunk | Status |
|---|---|---|
| G1 | Game-over screen: icon row (Replay loop, Challenge friend, Create your own) replaces big buttons | [ ] |
| G2 | Replay icon: replays the dance you just did (character/ghost loops the moves with the song) | [ ] |
| G3 | Challenge icon: shares a link (Web Share API / copy link). Link only, no files | [ ] |
| G4 | Device profile: random nickname generator + anonymous id + saved on-device (pure function + tests first) | [ ] |
| G5 | Create-your-own flow in the Dance Gallery: choose song -> record -> name it (filtered) -> publish | [ ] |
| G6 | Profile page `/u/<id>`: nickname, character, your dances, plays | [ ] |
| G7 | Rename/edit nickname (filtered); report button on dances and names | [ ] |

- G1 uses icons with small labels (accessibility), not text buttons. Keep tap targets large for phones.
- G3 needs D8 (storage) to resolve a dance id to data; before D8, link to the default dance only.
- G5 depends on D2-D5; G6 depends on D8.

---

## PHASE F: Polish (any time, one at a time)

- [ ] F1 Per-track choreography (add `choreoUrl` to `public/audio/tracks.json`)
- [ ] F2 Consolidate duplicated sections in `BUILD_LOG.md`; delete `docs/BUILD_LOG.md` stub
- [ ] F3 Resolve the 2 failing "bug condition" tests in `src/__tests__/mobile-performance.property.test.ts`
- [ ] F4 Add more songs (web) with their own choreographies

---

## Suggested order

A1 -> A2 -> A3 -> A4 -> A5 -> A6 -> B1..B5 -> C1..C10 -> D1..D9 -> E1..E6 -> F. (D2-D4 pure-code chunks can be done any time after A3.)
(Phase B can be done any time by any AI with web access, even before A.)

## Handoff template (paste at the top of a new AI chat with the zip)

> This is the DDR project. Read README.md, then ROADMAP.md. Do only the next unchecked chunk, then stop:
> tick it, update CHANGES.md, zip the project (no node_modules/dist) and tell me what is next.


---

## NEXT TO-DOS (proposed 17 Dec 2026, confirm order with owner): "Create your dance"
Stage 1, on this phone only (no server):
- [x] 1. D1 finalise dance format (keyframe data only, no video)
- [x] 2. D2 + D3 encode/decode and name filter, with tests
- [x] 3. D5 record own dance (reuse record.html capture), name it, save on the phone
- [x] 4. Show saved dances in the gallery ("Your dances"); game loads ?dance=<id> (D7, local)
- [x] 5. Wire the results "Create your dance" button to this flow (today it says "Coming next")
Stage 2, public:
- [ ] 6. D8 storage service; publish to the shared gallery
- [ ] 7. Challenge links carry the dance id; Report reaches the server; moderation


## OWNER DECISION: two galleries (17 Dec 2026, overrides earlier Snap gallery plans)
- Snap Lens: only your own dances and your friends’ dances. No public gallery.
- Web: every dance people publish with Create your dance (needs the Cloudflare storage).
- Snap and web are not connected.
- VERIFY before promising: a friend’s dance staying available when that friend is not in the session.

- [ ] E1. 3D characters: VRM (CC0 from Open Source Avatars) in three.js, driven by pose data, with a character picker. See docs/IDEA_UNIVERSAL_AVATARS.md

## Cloudflare gallery progress
- [x] Server built and tested locally (worker/): publish, list, get, counts, report (3 hides), delete, rate limit; compact dance format (D2)
- [ ] Owner deploys with docs/DEPLOY_CLOUDFLARE.md and sends the address
- [x] Game and gallery wired (src/api.ts; address goes in src/config.ts or VITE_API_BASE), tested against a local server
- [x] Address set in src/config.ts (https://ddr-gallery.lennyjohnson291.workers.dev/api)
- [ ] Owner opens /api/dances in a browser to confirm it answers, uploads the new build, tests publishing from a phone
