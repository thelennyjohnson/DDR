# Design Document: pose-scoring-core

## Overview

The pose scoring core is a pure TypeScript module under `src/core` that evaluates how well a player's detected pose matches a choreography keyframe. It takes MediaPipe world landmarks (33 points, meters, hip-centered) as input, computes the 8 scored joint angles in 3D, compares them against reference angles, and produces per-joint scores and a weighted keyframe score with a pass/fail verdict. The module has no camera, DOM, or rendering dependencies; the rest of the game (camera loop, MediaPipe invocation, rendering, choreography timing) consumes it.

Key design decisions:

1. **Pure functions only** — all state (tolerance, weights, pass threshold) is passed explicitly as parameters with documented defaults, enabling deterministic unit and property-based testing (Requirement 1).
2. **Angle-space comparison, not landmark-space** — comparing joint angles rather than raw landmarks gives free translation/scale/rotation-invariance around the hip for most joints and a compact, authorable choreography format (Requirement 6.3).
3. **fast-check as the PBT library** — it is the standard property-based testing library for TypeScript and integrates with vitest, which the project will use with `--run` (no watch mode in CI/agent runs).

## MediaPipe Landmark Reference (Research)

MediaPipe PoseLandmarker reports 33 world landmarks, 0-indexed. The indices used by this core:

| Landmark | Index |
|---|---|
| Left shoulder | 11 |
| Right shoulder | 12 |
| Left elbow | 13 |
| Right elbow | 14 |
| Left wrist | 15 |
| Right wrist | 16 |
| Left hip | 23 |
| Right hip | 24 |
| Left knee | 25 |
| Right knee | 26 |
| Left ankle | 27 |
| Right ankle | 28 |

Each landmark carries `{x, y, z}` (world meters) and a `visibility` value in [0, 1]. These indices are stable across MediaPipe Tasks Vision versions; they will be encoded as named constants in the code, not magic numbers.

Source: MediaPipe Pose Landmarker documentation (https://developers.google.com/mediapipe/api/solutions/vision/pose_landmarker).

## Architecture

The module is a layered pipeline:

```mermaid
flowchart LR
    A[World_Landmarks<br/>33 pts + visibility] --> B[angles.ts<br/>8 Joint_Angle or null]
    B --> C[scoring.ts<br/>Per_Joint_Score x8]
    D[choreography.ts<br/>Keyframe + weights] --> C
    C --> E[Keyframe_Score +<br/>pass/fail verdict]
    D -->|format| F[JSON]
    F -->|parse| D
```

Two independent paths meet in `scoring.ts`: live pose angles and choreography reference data. `choreography.ts` is also responsible for the JSON round trip (parse and format), consumed by authoring tools and the property tests.

## Components and Interfaces

### `src/core/types.ts`

Pure type and constant definitions, no logic:

```ts
type JointName =
  | 'leftElbow' | 'rightElbow'
  | 'leftShoulder' | 'rightShoulder'
  | 'leftHip' | 'rightHip'
  | 'leftKnee' | 'rightKnee';

interface Landmark { x: number; y: number; z: number; visibility: number; }
type WorldLandmarks = Landmark[]; // length 33

type AngleMap = Partial<Record<JointName, number>>;   // degrees, null means unscored
type JointWeights = Partial<Record<JointName, number>>;

interface Keyframe {
  beat: number;
  angles: Partial<Record<JointName, number>>; // reference degrees
  landmarks?: WorldLandmarks;                  // optional, not used by default path
}

interface Choreography { songBpm: number; keyframes: Keyframe[]; }

interface ScoringConfig {
  toleranceDeg: number;   // default 35
  passThreshold: number;  // default 0.7
  minScoredJoints: number;// default 4
  weights: JointWeights;  // default all 1
}

interface JointResult { angle: number | null; score: number | null; }
interface KeyframeResult {
  jointResults: Partial<Record<JointName, JointResult>>;
  scoredJointCount: number;
  keyframeScore: number;   // 0 when nothing scored
  passed: boolean;
}
```

The 8 joint definitions (each: middle landmark, neighbor landmarks) live here as a constant `JOINTS: Record<JointName, [number, number, number]>` (index triples `[a, mid, b]`), e.g. `leftElbow: [11, 13, 15]`.

### `src/core/angles.ts`

`computeJointAngles(pose: WorldLandmarks): Record<JointName, number | null>`

For each of the 8 joints:

1. If any of the triple's landmarks has `visibility < 0.5` or is missing, return `null` for that joint (unscored).
2. Form vectors `u = a - mid`, `v = b - mid` (3D).
3. If `|u| < ε` or `|v| < ε` (ε = 1e-9, degenerate/coincident points), return `null`.
4. Angle = `acos(clamp(dot(u,v) / (|u||v|), -1, 1))` in **degrees**.

Vector helpers (`sub`, `dot`, `len`) are internal to this file. The `clamp` before `acos` guards against floating-point drift producing NaN.

### `src/core/scoring.ts`

```ts
scoreJoint(playerAngle: number, refAngle: number, toleranceDeg: number): number
// max(0, 1 - |playerAngle - refAngle| / toleranceDeg)

scoreKeyframe(playerAngles: Record<JointName, number | null>,
              keyframe: Keyframe,
              config: ScoringConfig): KeyframeResult
```

`scoreKeyframe` logic:

1. Validate `toleranceDeg > 0`, `passThreshold` in [0,1], weights ≥ 0 — otherwise throw `ArgumentError` (Requirement 3.3).
2. For each joint present in `keyframe.angles`: if `playerAngles[joint]` is `null`, mark unscored; otherwise compute `scoreJoint` against the reference.
3. Weighted average over scored joints: `Σ(scoreᵢ · wᵢ) / Σ(wᵢ)` with `wᵢ = weights[joint] ?? 1`. Only joints that the keyframe defines AND that were scored enter the average.
4. If `scoredJointCount < minScoredJoints` (default 4) or zero joints scored → `keyframeScore` is still the computed average (or 0 when no joints scored) but `passed = false`.
5. `passed = scoredJointCount >= minScoredJoints && keyframeScore >= passThreshold`.

### `src/core/choreography.ts`

```ts
parseChoreography(doc: unknown): Choreography   // throws ChoreographyParseError
formatKeyframe(beat: number, angles: Record<JointName, number>): unknown // JSON-ready object
formatChoreography(c: Choreography): unknown
```

- `parseChoreography` validates structure and types field by field; on failure it throws a `ChoreographyParseError` naming the offending field path (e.g. `keyframes[3].angles.leftElbow`). Validation checks: `songBpm` is a positive finite number; `keyframes` is an array; each keyframe has numeric `beat` and an `angles` object whose values are finite numbers; `landmarks`, when present, is an array of objects with numeric `x/y/z/visibility`. Unknown joint names in `angles` are rejected (typo protection), which also keeps the formatter/parser round trip exact.
- `formatKeyframe` emits `{ beat, angles }` with the angle map serialized verbatim; `landmarks` are omitted (they are optional and unused by scoring).
- Round trip: `parseChoreography(formatChoreography(c))` is deep-equal to `c` for any valid `c`.

### `src/core/index.ts`

Barrel re-exporting the public API. This is the only file the rest of the game imports; it also serves as the purity boundary (Requirement 1.2): nothing under `src/core` may import from `@mediapipe/tasks-vision`, DOM types, or anything outside `src/core`.

## Data Models

No persistent storage. The data model is the type surface above plus the JSON schema of the choreography document:

```json
{
  "songBpm": 128,
  "keyframes": [
    { "beat": 8, "angles": { "leftElbow": 91.2, "rightElbow": 88.7, "leftShoulder": 45.0 } }
  ]
}
```

Optional per-keyframe `landmarks` are accepted and preserved through parsing, but the default scoring path uses `angles` only (Requirement 5.3).

## Error Handling

| Error | Condition | Handling |
|---|---|---|
| `ArgumentError` | tolerance ≤ 0, threshold outside [0,1], negative weight | Thrown by `scoreKeyframe`/`scoreJoint`; caller (game) surfaces config bug at startup |
| `ChoreographyParseError` | missing/wrong-typed/unknown-joint fields | Thrown by `parseChoreography` with field path in message; game fails fast at load |
| Unscored joint | visibility < 0.5 or degenerate geometry | `null` angle, joint excluded from average (not an error) |
| No joints scored | all 8 skipped | `keyframeScore = 0`, `passed = false` (Requirement 4.4) |
| Landmark array malformed (wrong length) | fewer than 33 entries | `computeJointAngles` treats missing-index joints as unscored; malformed joints yield `null` |

NaN never escapes the module: degenerate geometry returns `null`, and the `acos` clamp plus finite-number validation in the parser prevent NaN from entering scores.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The properties below were derived from the prework analysis of every acceptance criterion in the requirements document.

### Property 1: Identical poses score 1.0
*For any* keyframe and any pose whose computed joint angles equal the keyframe's reference angles (all scored joints visible), every Per_Joint_Score is 1.0 and the Keyframe_Score is 1.0 with `passed = true`.
**Validates: Requirements 6.1, 4.3**

### Property 2: Scores are bounded
*For any* pose, keyframe, and valid config, all Per_Joint_Scores and the Keyframe_Score lie in [0, 1].
**Validates: Requirements 6.2, 3.1, 4.1**

### Property 3: Translation and scale invariance
*For any* pose, keyframe, and valid config, and for any 3D translation vector t and positive scale factor s, scoring the pose transformed by (translate by t, scale by s) yields the same Keyframe_Score as scoring the untransformed pose.
**Validates: Requirements 6.3, 2.1**

### Property 4: Random poses rarely pass
*For any* sample Choreography, when 10,000 uniformly random poses are scored, fewer than 2% of (pose, keyframe) evaluations pass.
**Validates: Requirements 6.4, 4.3**

### Property 5: Choreography round trip
*For any* valid Choreography, `parseChoreography(formatChoreography(c))` equals `c` (deep structural equality), and `parse(formatKeyframe(b, angles))` reproduces the original angle map.
**Validates: Requirements 6.5, 7.2, 5.1**

### Property 6: Low visibility disables a joint
*For any* pose, keyframe, and joint, lowering that joint's defining landmarks' visibility below 0.5 removes that joint from the weighted average and from `scoredJointCount`.
**Validates: Requirements 2.3, 4.1**

### Property 7: Skip threshold fails the keyframe
*For any* pose and keyframe where fewer than 4 joints are scoreable, `passed` is false regardless of the average.
**Validates: Requirements 4.2, 4.4**

### Coverage and Redundancy Reflection

Every acceptance criterion was classified during prework: the geometry, scoring, invariance, statistical, and round-trip criteria are properties; parse-error shapes, tolerance override, and the no-landmarks path are example-based tests; the import-purity constraint is a smoke/structural check. Redundancy review: Property 1 and Property 2 overlap on identical poses (bounded is implied there), but they validate distinct requirements (perfect match vs. universal range), so both remain. Property 6 subsumes the "unscored joints excluded from the weighted average" aspect of Requirement 4.1; the default-weight behavior of 4.1 is covered by a model-based weighted-average check in the unit/property suite rather than a separate property. Property 7 subsumes Requirement 4.4 (empty case). Requirements 7.1 and 7.2 collapse into the round-trip Property 5.

## Testing Strategy

Stack: `vitest --run` + `fast-check`. New dev dependencies: `vitest`, `fast-check`. All property tests run with `{ numRuns: 100 }` minimum; the statistical pass-rate test (Property 4) uses a single run over 10,000 generated poses as required.

**Property tests** (`src/core/__tests__/*.property.test.ts`), one test per design property, each tagged with a comment:
`// Feature: pose-scoring-core, Property {n}: {property text}`

Custom fast-check arbitraries:

- `fc.landmark()` — `{x,y,z}` from reasonable ranges, visibility in [0,1], with an injected chance of degenerate (near-zero limb) and low-visibility values.
- `fc.pose()` — 33-landmark arrays built so joints are mostly well-formed.
- `fc.angleMap()` — finite degrees in [0, 180] over subsets of the 8 joints.
- `fc.choreography()` — positive bpm, 1–20 keyframes from `angleMap()`.
- `fc.scoringConfig()` — tolerance in (0, 120], threshold in [0,1], weights ≥ 0.

Test mapping (each property test states the "for all" and references the design property):

- P1 identical-pose: build a pose from a keyframe's angles, score, expect all 1.0.
- P2 bounded: score random pose/keyframe/config, assert every score ∈ [0,1].
- P3 invariance: generate pose, translate+scale all landmarks (adjust visibility unchanged), scores equal to within 1e-9.
- P4 pass rate: sample choreography, 10,000 uniform random poses, count passes < 2%.
- P5 round trip: `fc.assert(fc.property(fc.choreography(), c => deepEqual(parse(format(c)), c)))`; also `formatKeyframe`/parse-keyframe round trip for angle maps.
- P6 visibility: pick a joint, set its triple's visibility to < 0.5, assert joint unscored and counts shift.
- P7 min joints: generate visibility masks with < 4 scoreable joints, assert `passed === false` and score 0 when none scored.

**Unit / example tests** (`src/core/__tests__/*.test.ts`):

- Right-angle fixture: a synthetic pose with a known 90° elbow (axis-aligned landmarks) → angle ≈ 90 ± 0.001.
- Degenerate coincidence: elbow coincident with shoulder → `null`, not NaN.
- Tolerance override: `scoreJoint(90, 60, 30)` = 0.5; default tolerance 35 gives 1 - 30/35.
- `ArgumentError` for tolerance 0 and negative; negative weight; threshold 1.5.
- Parse errors: missing `songBpm`, non-array keyframes, `beat` as string, unknown joint name `leftElboww` — each error message names the field path.
- Purity smoke: run `scoreKeyframe` twice on identical input in a DOM-free node process, outputs deep-equal; static check that no file in `src/core` imports `@mediapipe/tasks-vision` or references `document`/`window`.

**Why PBT applies here**: the core is pure geometry + arithmetic over an unbounded input space (landmark coordinates, angles, tolerances, weights); universal properties (boundedness, invariance, round trip, rare-pass statistics) are exactly what randomized generation probes well, and 100+ iterations are essentially free (in-memory math).

- Run via `npx vitest --run` (never watch mode in automation).
- fast-check `numRuns: 100` per property except the 10,000-pose statistical test, which performs one explicit 10,000-sample loop.
- Numeric comparisons use absolute epsilon 1e-9 (doubles) except formatted JSON, which uses structural equality on rounded values (the formatter rounds angles to 0.1° to keep files diffable; the round-trip property asserts equality after the same rounding is applied to the source, i.e. `round(x)` is the fixed point).
