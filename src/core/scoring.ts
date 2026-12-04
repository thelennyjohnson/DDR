/**
 * Per-joint scoring for the pose scoring core.
 *
 * Pure functions only: no camera, DOM, or rendering dependencies, and no
 * imports outside `src/core`. The only import is `./types`.
 * Requirements: 1.1, 1.2, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4.
 */

import {
  DEFAULT_SCORING_CONFIG,
  type JointName,
  type JointResult,
  type Keyframe,
  type KeyframeResult,
  type ScoringConfig,
} from './types';

/** Argument validation error for invalid scoring configuration. */
export class ArgumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArgumentError';
  }
}

/**
 * Compute the Per_Joint_Score for a single joint.
 *
 * Score = `max(0, 1 - |playerAngle - refAngle| / toleranceDeg)`, i.e. 1.0
 * for an exact match, linearly decaying to 0 at the tolerance boundary and
 * clamped at 0 beyond it.
 *
 * @param playerAngle - The player's joint angle in degrees.
 * @param refAngle - The keyframe's reference angle in degrees.
 * @param toleranceDeg - Angular tolerance in degrees (default 35). Must be
 *   a finite number > 0, otherwise an `ArgumentError` is thrown.
 * @returns The per-joint score in [0, 1].
 * @throws {ArgumentError} If `toleranceDeg` is zero, negative, or non-finite.
 */
export function scoreJoint(
  playerAngle: number,
  refAngle: number,
  toleranceDeg: number = 35,
): number {
  if (!Number.isFinite(toleranceDeg) || toleranceDeg <= 0) {
    throw new ArgumentError(
      `toleranceDeg must be a finite number greater than 0, got ${toleranceDeg}`,
    );
  }
  const angleDiff = Math.abs(playerAngle - refAngle);
  return Math.max(0, 1 - angleDiff / toleranceDeg);
}

/**
 * Validate a scoring configuration (Requirement 3.3).
 *
 * @throws {ArgumentError} If `toleranceDeg` is not > 0, `passThreshold` is
 *   outside [0, 1], or any weight is negative or non-finite.
 */
function validateConfig(config: ScoringConfig): void {
  const { toleranceDeg, passThreshold, weights } = config;

  if (!Number.isFinite(toleranceDeg) || toleranceDeg <= 0) {
    throw new ArgumentError(
      `toleranceDeg must be a finite number greater than 0, got ${toleranceDeg}`,
    );
  }
  if (
    !Number.isFinite(passThreshold) ||
    passThreshold < 0 ||
    passThreshold > 1
  ) {
    throw new ArgumentError(
      `passThreshold must be a finite number in [0, 1], got ${passThreshold}`,
    );
  }
  for (const [joint, weight] of Object.entries(
    weights as Record<string, number>,
  )) {
    if (!Number.isFinite(weight) || weight < 0) {
      throw new ArgumentError(
        `weight for joint "${joint}" must be a finite number >= 0, got ${weight}`,
      );
    }
  }
}

/**
 * Score a whole keyframe against the player's computed joint angles
 * (Requirements 4.1, 4.2, 4.3, 4.4).
 *
 * For each joint defined in `keyframe.angles`:
 * - If the player's angle for that joint is `null`/`undefined` (unscored due
 *   to low visibility or degenerate geometry), the joint is recorded as
 *   unscored and excluded from the average.
 * - Otherwise its Per_Joint_Score is computed via `scoreJoint` and it
 *   contributes to the weighted average with weight
 *   `config.weights[joint] ?? 1`.
 *
 * The Keyframe_Score is `Σ(scoreᵢ · wᵢ) / Σ(wᵢ)` over scored joints, or 0
 * when no joint was scored. `passed` requires both
 * `scoredJointCount >= config.minScoredJoints` and
 * `keyframeScore >= config.passThreshold`.
 *
 * @param playerAngles - Angles computed from the player's pose; null/missing
 *   entries mean the joint is unscored.
 * @param keyframe - The reference keyframe to score against.
 * @param config - Scoring configuration (defaults to
 *   {@link DEFAULT_SCORING_CONFIG}).
 * @returns The per-joint results and the aggregate keyframe verdict.
 * @throws {ArgumentError} If the configuration is invalid.
 */
export function scoreKeyframe(
  playerAngles: Record<JointName, number | null>,
  keyframe: Keyframe,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): KeyframeResult {
  validateConfig(config);

  const jointResults: Partial<Record<JointName, JointResult>> = {};
  let scoredJointCount = 0;
  let weightedScoreSum = 0;
  let weightSum = 0;

  for (const joint of Object.keys(
    keyframe.angles,
  ) as (keyof typeof keyframe.angles & JointName)[]) {
    const refAngle = keyframe.angles[joint];
    if (refAngle === undefined) continue;

    const playerAngle = playerAngles[joint];
    if (playerAngle === null || playerAngle === undefined) {
      jointResults[joint] = { angle: null, score: null };
      continue;
    }

    const score = scoreJoint(playerAngle, refAngle, config.toleranceDeg);
    const weight = config.weights[joint] ?? 1;
    jointResults[joint] = { angle: playerAngle, score };
    weightedScoreSum += score * weight;
    weightSum += weight;
    // A zero-weight joint never influences the average, so it must not
    // count toward `minScoredJoints` either (and a pose whose scored
    // joints are all zero-weight has no effective contribution).
    if (weight > 0) {
      scoredJointCount += 1;
    }
  }

  // weightSum can be 0 when every scored joint has weight 0; the weighted
  // average is then undefined, and NaN must never escape the module.
  const keyframeScore =
    weightSum > 0 ? weightedScoreSum / weightSum : 0;

  const passed =
    scoredJointCount >= config.minScoredJoints &&
    keyframeScore >= config.passThreshold;

  return {
    jointResults,
    scoredJointCount,
    keyframeScore,
    passed,
  };
}
