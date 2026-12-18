# UI REDESIGN: handoff for any AI (TikTok-style, clean, social-first)

Do ONE chunk per session. Finish it, run `npx tsc && npm test` (expect 109/111 + new tests; 2 known failures), screenshot it (see "Screenshots"), tick it below, add 1-3 lines to CHANGES.md, zip without node_modules/dist.

## Design rules (owner-approved)
- Headlines and their subtext sit at the TOP of the screen, never near the bottom margin (owner). Buttons stay thumb-reachable.
- Theme: dark `#05070d`, neon pink/violet (primary), cyan (secondary), yellow (highlights). Tokens in `src/ui/theme.css` (`--pink --violet --cyan --yellow --glass`).
- Feel: TikTok-like. Full-screen, one clear action per screen, big thumb-reachable buttons at the bottom, short labels, minimal text.
- NO EMOJI anywhere (UI, canvas text, share text, buttons). Use `icon('name')` from `src/ui/icons.ts` (inline SVG, currentColor). Add icons there as needed.
- Motion: RGB-shift pulsing background + grain (`.rgb-bg`, `.grain`), buttons pulse to the beat via CSS var `--beat` (0..1, 1 on the beat). Set it per screen from `beatPulse(audio.currentTime, bpm)` (`src/core/beatPulse.ts`, pure + tested). Respect `prefers-reduced-motion`.
- Keep the rainbow 3D title (`.landing-title`) on Home only.
- Sharing: every result screen has an icon row: Share (Web Share API, fallback copy link), Challenge link, Replay, Save card. Links only, no file sharing (HANDOFF decisions).
- Home music: plays from the first tap on Home (browser policy), pauses when leaving Home, resumes on return. Game audio is separate (`gameAudio`).
- Main dance screen stays skeleton-only.
- Keep `src/core` DOM-free.

## Screenshots
No demo mode works (stale). Make a temp copy of the repo, append a hook to the copy's `src/main.ts` (e.g. `window.__shot = ...` calling `only(scrX)` / `endGame()` with fake values), run `npx vite --port N`, drive with Playwright at 400x800, deviceScaleFactor 2. See CHANGES.md (A5/A6) for examples.

## Chunks
| ID | Chunk | Status |
|---|---|---|
| U1 | Theme tokens + icon set + beat helper + NEW HOME (rgb-shift bg, grain, beat-pulsing buttons, music from first tap) | [x] |
| U2 | Pre-game screens: framing, wave, countdown. Replace wave emoji with SVG hand; clean text; countdown pulses to beat; progress ring. | [x] |
| U3 | In-game HUD: slim top bar (score, accuracy, beat dots), combo/motivator text style, ghost + player skeleton polish, no pills. | [x] |
| U4 | Game-over screen: big score + level, accuracy, icon row (Replay, Challenge link, Share, Save card). Re-style the canvas score card, no emoji. (Same as ROADMAP G1) | [x] |
| U5 | Dance Gallery (`gallery.html`, `src/gallery*`): TikTok-style vertical snap-scroll feed, one dance per screen, right-side action rail (Challenge, Share, Report), top tabs For you / New. Remove emoji. | [x] |
| U6 | Score Gallery in `main.ts` (`#screen-gallery`) merged into a "Your plays" tab; empty state; remove emoji. | [x] |
| U7 | Shared UI polish: toasts (copied link), loading skeletons, error screen, a11y (focus, aria-labels, contrast), reduced motion, check at 360x640 and 430x932. | [x] |
| U8 | Record page (`record.html`) restyle to match (checklist from HANDOFF "real dance recording"). | [ ] |

### U1 notes (done)
Files: `src/ui/theme.css`, `src/ui/icons.ts`, `src/ui/home.ts`, `src/core/beatPulse.ts` (+test). Home markup is in `src/main.ts` (`#screen-landing`). `initHomeMusic()` runs the rAF loop that sets `--beat` on `#screen-landing`. Remaining emoji still in the app (remove in later chunks): wave hand (U2), shuffle/songs screen (hidden, SONG_PICKER_ENABLED=false), gallery files, canvas card text, share text.
