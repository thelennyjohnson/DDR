# FINISH PLAN: shortest path to a complete game, in small chunks

Read README.md and ROADMAP.md first (they hold decisions and chunk details). This file is the ORDER to build things.
Do ONE chunk, tick it in ROADMAP.md, log in CHANGES.md, zip (no node_modules/dist), stop.

Current state: web game runs end to end with ONE song, placeholder scoring, sample gallery. Track picker is switched off (flag).

## Milestone 1: playable, scored, solo web game
1. A2 player world landmarks
2. A3 pure scoring adapter + tests
3. A4 score once per beat in the game loop
4. A5 HUD / game-over / levels use real score
5. A6 framing accepts close or far
6. Manual test on a real phone (owner): copying the ghost should score high, standing still low

## Milestone 2: character on web (default random, cute)
7. E1 choose stack + model; write docs/WEB_3D.md
8. E2 render the default character (random hair/colors from a preset list)
9. E3 drive it from the 33 landmarks
10. (Optional, skip for now) E4 faint character ghost in the game; the dance screen stays skeleton-only

## Milestone 3: dances as data + gallery previews
11. D1 finalize docs/DANCE_FORMAT.md
12. D2 encode/decode dance (pure code + tests)
13. D3 name filter (pure code + tests)
14. D4 popularity score (pure code + tests)
15. D5 record your own dance and save it on-device
16. D6 gallery cards play a live 3-second looping preview with the character

## Milestone 3b: game-over icons + profile basics (small, can interleave)
G1 icon row, G2 replay, G3 challenge link (default dance), G4 nickname + device id

## Milestone 4: Dance vs Friends on web (links, our storage)
17. D7 challenge by link (default dance first)
18. D8 small storage service for the shared gallery (+ report button)
19. G5 create-your-own flow, G6 profile page, G7 edit nickname + report
20. E5 customizer (hair, eyes, colors); E6 save style on-device

## Milestone 5: Snap Lens (PRIMARY target; separate from the web work, can be started by another AI/owner)
20. B1-B5 research chunks (docs/SNAP_FACTS.md); owner installs Lens Studio at C1 (the AI will remind)
21. C1-C10 as in ROADMAP (Bitmoji body tracking, ghost, music, scoring, start flow, publish)
22. D9 shared gallery + challenge on Snap storage

Notes
- Milestone 5 is the payout goal. If credits are short, B1-B5 (no code) and Milestone 1 give the most value first, because
  the scoring logic gets ported to the Lens.
- Single song for now (default track, 127 BPM). More songs later: set SONG_PICKER_ENABLED = true, add tracks.json entries.
