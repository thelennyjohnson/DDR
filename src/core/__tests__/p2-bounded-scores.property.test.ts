// Feature: pose-scoring-core, Property 2: scores are bounded
//
// For any generated pose (poseArb, including degenerate/low-visibility
// cases), any keyframe derived from angleMapArb, and any valid scoring
// config (scoringConfigArb): every non-null per-joint score and the
// keyframeScore lie in [0, 1], and no NaN (or other non-finite value)
// appears anywhere in the KeyframeResult. scoreJoint itself is bounded
// for any finite angles and positive tolerance.
// Validates: Requirements 6.2, 3.1, 4.1

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeJointAngles } from '../angles';
import { scoreJoint, scoreKeyframe } from '../scoring';
import type { JointName, Keyframe, KeyframeResult, ScoringConfig } from '../types';
import { angleMapArb, poseArb, scoringConfigArb } from './arbitraries';

const keyframeArb: fc.Arbitrary<Keyframe> = angleMapArb.map(angles => ({
  beat: 1,
  angles,
}));

const jointNames: readonly JointName[] = [
  'leftElbow',
  'rightElbow',
  'leftShoulder',
  'rightShoulder',
  'leftHip',
  'rightHip',
  'leftKnee',
  'rightKnee',
];

/** Assert every numeric field of the result is finite and within [0, 1]. */
function assertBounded(result: KeyframeResult): void {
  expect(Number.isFinite(result.keyframeScore)).toBe(true);
  expect(result.keyframeScore).toBeGreaterThanOrEqual(0);
  expect(result.keyframeScore).toBeLessThanOrEqual(1);

  expect(Number.isInteger(result.scoredJointCount)).toBe(true);
  expect(result.scoredJointCount).toBeGreaterThanOrEqual(0);

  for (const joint of jointNames) {
    const jr = result.jointResults[joint];
    if (jr === undefined) continue;

    // Angle is either null (unscored) or a finite number; never NaN.
    if (jr.angle !== null) {
      expect(Number.isFinite(jr.angle)).toBe(true);
    }

    // Score is either null (unscored) or a finite value in [0, 1]; never NaN.
    if (jr.score !== null) {
      expect(Number.isFinite(jr.score)).toBe(true);
      expect(jr.score).toBeGreaterThanOrEqual(0);
      expect(jr.score).toBeLessThanOrEqual(1);
    }
  }

  expect(result.passed).toBeTypeOf('boolean');
}

describe('Property 2: scores are bounded', () => {
  it(
    'all per-joint scores and the keyframeScore lie in [0, 1] with no NaN',
    { timeout: 60_000 },
    () => {
      fc.assert(
        fc.property(
          poseArb,
          keyframeArb,
          scoringConfigArb,
          (pose, keyframe, config: ScoringConfig) => {
            const playerAngles = computeJointAngles(pose);
            // Angles themselves must never be NaN (null means unscored).
            for (const joint of jointNames) {
              const a = playerAngles[joint];
              if (a !== null) {
                expect(Number.isFinite(a)).toBe(true);
              }
            }

            const result = scoreKeyframe(playerAngles, keyframe, config);
            assertBounded(result);
          },
        ),
        { numRuns: 200 },
      );
    },
  );

  it(
    'scoreJoint returns a finite value in [0, 1] for any angles and positive tolerance',
    { timeout: 60_000 },
    () => {
      const angleArb = fc.double({
        min: -360,
        max: 360,
        noDefaultInfinity: true,
        noNaN: true,
      });
      const toleranceArb = fc.double({
        min: 1e-6,
        max: 180,
        noDefaultInfinity: true,
        noNaN: true,
      });
      fc.assert(
        fc.property(angleArb, angleArb, toleranceArb, (player, ref, tolerance) => {
          const score = scoreJoint(player, ref, tolerance);
          expect(Number.isFinite(score)).toBe(true);
          expect(score).toBeGreaterThanOrEqual(0);
          expect(score).toBeLessThanOrEqual(1);
        }),
        { numRuns: 200 },
      );
    },
  );
});
