# Requirements Document

## Introduction

The pose scoring core is a pure TypeScript module (under `src/core`) that evaluates how well a player's detected pose matches a choreography keyframe. It accepts MediaPipe world landmarks, computes joint angles, and produces per-joint and per-keyframe scores. The module has no camera, DOM, or rendering dependencies, so it can be tested and reused independently of the browser runtime. The rest of the game (camera loop, rendering, choreography timing) consumes this core.

## Glossary

- **Pose_Scoring_Core**: The pure module under `src/core` implementing the functions specified in this document.
- **World_Landmarks**: MediaPipe's 33-point pose landmarks in world/real-world 3D coordinate space (meters, hip-centered), as produced by `PoseLandmarker` in world-landmarks mode.
- **Visibility**: The per-landmark confidence value in [0, 1] reported by MediaPipe for each landmark.
- **Joint_Angle**: The angle in degrees at the middle landmark of a landmark triple (e.g., elbow angle for the shoulder-elbow-wrist triple), measured in 3D.
- **Joint**: One of the 8 scored joints: left elbow, right elbow, left shoulder, right shoulder, left hip, right hip, left knee, right knee.
- **Tolerance**: The angular tolerance in degrees used to soften scoring; default 35 degrees.
- **Per_Joint_Score**: A value in [0, 1] computed as `max(0, 1 - |angleDiff| / tolerance)`.
- **Keyframe_Score**: The weighted average of per-joint scores over the joints that were scored (visible), in [0, 1].
- **Keyframe**: A choreography entry containing `beat` (number), `angles` (map of joint name to reference angle in degrees), and optional `landmarks` (reference world landmarks).
- **Choreography**: A JSON document of shape `{ songBpm: number, keyframes: Keyframe[] }` describing the dance routine.
- **Weight**: The per-joint non-negative weight used in the weighted average; unspecified joints default to weight 1.
- **Player_Pose**: A set of World_Landmarks representing the player's current detected pose.

## Requirements

### Requirement 1: Pure Module Boundary

**User Story:** As a game developer, I want the pose scoring logic as pure functions with no camera or DOM dependencies, so that the scoring core can be unit tested and reused without a browser environment.

#### Acceptance Criteria

1. THE Pose_Scoring_Core SHALL expose its functionality as pure functions that produce identical outputs for identical inputs and cause no side effects.
2. THE Pose_Scoring_Core SHALL import no camera, video, canvas, DOM, or rendering APIs.

### Requirement 2: Compute Joint Angles

**User Story:** As a game developer, I want the 8 joint angles computed from World_Landmarks, so that poses can be compared numerically.

#### Acceptance Criteria

1. WHEN a Player_Pose is provided, THE Pose_Scoring_Core SHALL compute the angle in degrees at the elbow (shoulder-elbow-wrist triple), shoulder (hip-shoulder-elbow triple), hip (shoulder-hip-knee triple), and knee (hip-knee-ankle triple) for both left and right sides, yielding 8 Joint_Angle values.
2. WHEN a joint's defining landmarks are degenerate (coincident points make the angle undefined), THE Pose_Scoring_Core SHALL return a null angle for that Joint rather than NaN.
3. WHEN any landmark of a joint has Visibility below 0.5, THE Pose_Scoring_Core SHALL skip that joint, marking it as unscored.

### Requirement 3: Per-Joint Scoring

**User Story:** As a game developer, I want a per-joint closeness score, so that partial matches are rewarded proportionally.

#### Acceptance Criteria

1. WHEN a joint's Player_Pose angle and keyframe reference angle are compared, THE Pose_Scoring_Core SHALL produce a Per_Joint_Score equal to `max(0, 1 - |angleDiff| / tolerance)` with tolerance defaulting to 35 degrees.
2. WHEN the tolerance is overridden by the caller, THE Pose_Scoring_Core SHALL use the provided tolerance value.
3. IF the tolerance is zero or negative, THEN THE Pose_Scoring_Core SHALL signal an argument error.

### Requirement 4: Keyframe Scoring and Pass Threshold

**User Story:** As a game designer, I want a single keyframe score with a pass rule, so that the game can decide whether the player hit a move.

#### Acceptance Criteria

1. WHEN a Player_Pose is compared to a Keyframe, THE Pose_Scoring_Core SHALL produce a Keyframe_Score equal to the weighted average of Per_Joint_Scores over scored joints, using Weight 1 for joints with no explicit weight.
2. IF fewer than 4 joints are scored, THEN THE Pose_Scoring_Core SHALL mark the keyframe as failed regardless of the average.
3. WHEN the Keyframe_Score is at least 0.7 and at least 4 joints are scored, THE Pose_Scoring_Core SHALL mark the keyframe as passed.
4. WHEN no joints are scored, THE Pose_Scoring_Core SHALL mark the keyframe as failed and report a Keyframe_Score of 0.

### Requirement 5: Choreography Loading

**User Story:** As a game developer, I want to consume the choreography as JSON, so that routines can be authored without code changes.

#### Acceptance Criteria

1. WHEN a valid Choreography JSON document is provided, THE Pose_Scoring_Core SHALL parse it into a typed structure containing `songBpm` and the list of Keyframes.
2. WHEN a document is missing required fields or has wrong types, THE Pose_Scoring_Core SHALL return a descriptive parse error identifying the offending field.
3. WHEN a Keyframe omits `landmarks`, THE Pose_Scoring_Core SHALL use the `angles` map as the reference for scoring.

### Requirement 6: Correctness Properties (Property-Based Tests)

**User Story:** As a game developer, I want the scoring core verified with property-based tests, so that regressions in scoring behavior are caught automatically.

#### Acceptance Criteria

1. THE Pose_Scoring_Core SHALL score 1.0 for every joint when the Player_Pose exactly matches the keyframe reference angles (identical poses score 1.0).
2. THE Pose_Scoring_Core SHALL produce Keyframe_Score and Per_Joint_Score values within [0, 1] for all generated poses (bounded scores).
3. WHEN a Player_Pose is translated by any offset or scaled by any positive factor in world space, THE Pose_Scoring_Core SHALL produce the same scores as for the untransformed pose (translation/scale invariance).
4. WHEN 10,000 randomly generated poses are scored against a sample Choreography, THE Pose_Scoring_Core SHALL pass fewer than 2% of the keyframes (random poses rarely pass).
5. WHEN a reference pose is serialized to choreography JSON and parsed back, THE Pose_Scoring_Core SHALL produce a structure equivalent to the original (round-trip property for the Choreography parser).

### Requirement 7: Angle Serialization Round-Trip

**User Story:** As a game developer, I want reference angles printable back to JSON, so that authored choreography can be regenerated and diffed.

#### Acceptance Criteria

1. THE Pose_Scoring_Core SHALL provide a formatter that converts a computed 8-joint angle map into choreography JSON for a Keyframe.
2. WHEN a Keyframe produced by the formatter is parsed by the Choreography parser, THE Pose_Scoring_Core SHALL reproduce the original angle map (parse(print(x)) == x round-trip).

## Compliance Notes

- All scoring functions are pure and deterministic; tolerance, weights, and thresholds are explicit parameters with the documented defaults.
- Tests use `fast-check` and run with `vitest --run`.
