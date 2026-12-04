# Implementation Plan: pose-scoring-core

## Overview

Implement the pure TypeScript pose scoring core under `src/core` (types, angle computation, per-joint scoring, keyframe scoring with verdict, choreography parse/format, barrel export) with zero camera/DOM/MediaPipe-runtime dependencies, verified by a vitest + fast-check suite covering unit examples, properties P1–P7, and a purity smoke check. The project is a Vite + TypeScript app; tests run with `npx vitest --run` (never watch mode).

## Tasks

- [x] 1. Scaffold test infrastructure and project wiring
  - Add `vitest` and `fast-check` as dev dependencies (`npm i -D vitest fast-check`)
  - Add a `"test": "vitest --run"` script to `package.json`
  - Create `src/core/` directory and `src/core/__tests__/` subdirectory
  - Confirm `npx vitest --run` exits 0 with a placeholder passing test
  - _Requirements: 6 (testability), Compliance Notes_

- [x] 2. Core types and joint constants
  - [x] 2.1 Create `src/core/types.ts`
    - Define `JointName` (8 joints), `Landmark`, `WorldLandmarks`, `AngleMap`, `JointWeights`, `Keyframe`, `Choreography`, `ScoringConfig` (with defaults 35° tolerance, 0.7 threshold, 4 min scored joints, weight 1), `JointResult`, `KeyframeResult` exactly per the design
    - Define `JOINTS: Record<JointName, [number, number, number]>` landmark-index triples (leftElbow [11,13,15], rightElbow [12,14,16], leftShoulder [11-index triple per design: shoulder = hip-shoulder-elbow], etc.) using named MediaPipe index constants, no magic numbers
    - _Requirements: 1.1, 2.1, 3.1, 4.1_

- [x] 3. Angle computation
  - [x] 3.1 Implement `src/core/angles.ts`
    - `computeJointAngles(pose: WorldLandmarks): Record<JointName, number | null>`: visibility < 0.5 or missing landmark → `null`; degenerate vectors (|u| or |v| < 1e-9) → `null`; angle = `acos(clamp(dot/(|u||v|), -1, 1))` in degrees
    - Internal `sub`, `dot`, `len` helpers; no imports outside `src/core`
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3_

  - [x]* 3.2 Write unit tests for angle computation
    - Right-angle fixture (axis-aligned landmarks) → 90° ± 0.001
    - Degenerate coincidence (elbow == shoulder) → `null`, not NaN
    - Low visibility landmark → joint `null`
    - _Requirements: 2.1, 2.2, 2.3_

- [x] 4. Per-joint scoring
  - [x] 4.1 Implement `src/core/scoring.ts` — `scoreJoint`
    - `max(0, 1 - |playerAngle - refAngle| / toleranceDeg)`
    - Throw `ArgumentError` for tolerance ≤ 0 (define `ArgumentError` class)
    - _Requirements: 3.1, 3.2, 3.3_

  - [x]* 4.2 Write unit tests for `scoreJoint`
    - `scoreJoint(90, 60, 30)` = 0.5; default tolerance 35 gives 1 − 30/35
    - `ArgumentError` for tolerance 0 and negative
    - _Requirements: 3.1, 3.2, 3.3_

- [x] 5. Keyframe scoring and verdict
  - [x] 5.1 Implement `scoreKeyframe` in `src/core/scoring.ts`
    - Validate config (tolerance > 0, threshold ∈ [0,1], weights ≥ 0) else `ArgumentError`
    - Weighted average `Σ(score·w)/Σ(w)`, `w = weights[joint] ?? 1`, over joints defined in keyframe AND scored
    - `passed = scoredJointCount >= minScoredJoints && keyframeScore >= passThreshold`; zero joints scored → score 0, `passed = false`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 3.3_

  - [x]* 5.2 Write unit tests for `scoreKeyframe`
    - Weighted-average correctness (explicit weights vs. hand-computed value)
    - Default weight 1 for unspecified joints
    - < 4 scored joints → `passed = false` even with high average
    - All joints unscored → score 0, `passed = false`
    - `ArgumentError` for negative weight and threshold 1.5
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [x] 6. Choreography parse/format
  - [x] 6.1 Implement `src/core/choreography.ts`
    - `parseChoreography(doc: unknown): Choreography` throwing `ChoreographyParseError` with field path (e.g. `keyframes[3].angles.leftElbow`); validate `songBpm` positive finite, `keyframes` array, numeric `beat`, `angles` values finite, unknown joint names rejected, `landmarks` (x/y/z/visibility numeric) optional and preserved
    - `formatKeyframe(beat, angles)` and `formatChoreography(c)` emitting JSON-ready objects; angles rounded to 0.1° so `round(x)` is the round-trip fixed point
    - _Requirements: 5.1, 5.2, 5.3, 7.1, 7.2_

  - [x]* 6.2 Write unit tests for choreography parsing/formatting
    - Valid document parses to typed structure (Requirement 5.1, 5.3 no-landmarks path)
    - Parse errors name the field: missing `songBpm`, non-array `keyframes`, `beat` as string, unknown joint `leftElboww`
    - `parse(formatKeyframe(b, angles))` reproduces the angle map (7.2)
    - _Requirements: 5.1, 5.2, 5.3, 7.1, 7.2_

- [x] 7. Public barrel and purity boundary
  - [x] 7.1 Create `src/core/index.ts`
    - Re-export all public API (types, `computeJointAngles`, `scoreJoint`, `scoreKeyframe`, `parseChoreography`, `formatKeyframe`, `formatChoreography`, error classes)
    - No file under `src/core` imports `@mediapipe/tasks-vision` or DOM/window references
    - _Requirements: 1.1, 1.2_

- [x] 8. Checkpoint - Core implemented, unit tests green
  - Run `npx vitest --run`; ensure all unit tests pass. Ask the user if questions arise.
  - _Requirements: all_

- [x] 9. Property-based test infrastructure
  - [x] 9.1 Create fast-check arbitraries in `src/core/__tests__/arbitraries.ts`
    - `fc.landmark()` (with injected degenerate/low-visibility cases), `fc.pose()` (33 well-formed landmarks), `fc.angleMap()`, `fc.choreography()`, `fc.scoringConfig()` per the design's testing strategy
    - _Requirements: 6.1–6.5_

- [x] 10. Property tests P1–P7
  - [x]* 10.1 Property 1: Identical poses score 1.0
    - **Property 1: Identical poses score 1.0** — pose built from a keyframe's angles scores 1.0 per joint, keyframe 1.0, `passed = true`
    - **Validates: Requirements 6.1, 4.3**
    - `// Feature: pose-scoring-core, Property 1: identical poses score 1.0`
  - [x]* 10.2 Property 2: Scores are bounded
    - **Property 2: Scores are bounded** — all Per_Joint_Scores and Keyframe_Score ∈ [0, 1] for any pose/keyframe/config
    - **Validates: Requirements 6.2, 3.1, 4.1**
  - [x]* 10.3 Property 3: Translation and scale invariance
    - **Property 3: Translation/scale invariance** — transformed pose (any t, positive s) scores equal to untransformed within 1e-9
    - **Validates: Requirements 6.3, 2.1**
  - [x]* 10.4 Property 4: Random poses rarely pass
    - **Property 4: Random poses rarely pass** — 10,000 uniformly random poses vs. sample choreography, < 2% pass (single explicit loop, not numRuns)
    - **Validates: Requirements 6.4, 4.3**
  - [x]* 10.5 Property 5: Choreography round trip
    - **Property 5: Choreography round trip** — `parseChoreography(formatChoreography(c))` deep-equals `c` (after 0.1° rounding of source); `formatKeyframe`/parse reproduces angle maps
    - **Validates: Requirements 6.5, 7.2, 5.1**
  - [x]* 10.6 Property 6: Low visibility disables a joint
    - **Property 6: Low visibility disables a joint** — lowering a joint's triple visibility below 0.5 removes it from the average and `scoredJointCount`
    - **Validates: Requirements 2.3, 4.1**
  - [x]* 10.7 Property 7: Skip threshold fails the keyframe
    - **Property 7: Skip threshold fails the keyframe** — fewer than 4 scoreable joints → `passed = false` regardless of average; none scored → score 0
    - **Validates: Requirements 4.2, 4.4**
  - Each property test: `numRuns: 100` minimum, one test per property in `src/core/__tests__/*.property.test.ts` with the property-number comment tag
  - _Requirements: 6.1–6.5_

- [x] 11. Purity smoke check
  - [x] 11.1 Purity test and static import check
    - Run `scoreKeyframe` twice on identical input in DOM-free node process, outputs deep-equal
    - Static check: no file in `src/core` imports `@mediapipe/tasks-vision` or references `document`/`window` (scan source in a test)
    - _Requirements: 1.1, 1.2_

- [x] 12. Final checkpoint - Full suite green
  - Run `npx vitest --run`; ensure all unit, property, and purity tests pass. Ask the user if questions arise.
  - _Requirements: all_

## Notes

- Tasks marked with `*` are optional (test-only) and can be skipped for a faster MVP, though properties P1–P7 are the primary verification of Requirements 6, so skipping them leaves Requirement 6 unverified
- Each task references specific acceptance criteria for traceability
- All numeric assertions use absolute epsilon 1e-9; JSON round trip uses structural equality on 0.1°-rounded values
- Run tests with `npx vitest --run`; never watch mode in automation
- The core must remain importable in a plain node process: no DOM, camera, or MediaPipe runtime imports inside `src/core`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["5.1"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["7.1"] },
    { "id": 7, "tasks": ["3.2", "4.2", "5.2", "6.2"] },
    { "id": 8, "tasks": ["8"] },
    { "id": 9, "tasks": ["9.1"] },
    { "id": 10, "tasks": ["10.1", "10.2", "10.3", "10.5", "10.6", "10.7"] },
    { "id": 11, "tasks": ["10.4"] },
    { "id": 12, "tasks": ["11.1"] },
    { "id": 13, "tasks": ["12"] }
  ]
}
```
