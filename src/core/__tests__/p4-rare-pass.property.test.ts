// Feature: pose-scoring-core, Property 4: random poses rarely pass
//
// For the fixed sampleChoreography, 10,000 uniformly random poses are
// scored against every keyframe with DEFAULT_SCORING_CONFIG; fewer than
// 2% of (pose, keyframe) evaluations may pass. "Random" here means
// genuinely arbitrary: raw landmark arrays with uniform coordinates in
// a plausible meter range and visibility 1.0, not well-formed skeletons.
// Validates: Requirements 6.4, 4.3

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeJointAngles } from '../angles';
import { scoreKeyframe } from '../scoring';
import { DEFAULT_SCORING_CONFIG, type WorldLandmarks } from '../types';
import { sampleChoreography } from './arbitraries';

const NUM_POSES = 10_000;
const MAX_PASS_RATE = 0.02;

/**
 * Raw uniformly random pose: 33 landmarks with independent uniform
 * coordinates in [-1.5, 1.5] meters and visibility 1.0, so every joint
 * is fully "visible" and the pose is scored rather than skipped. No
 * skeleton structure is imposed — this is the "genuinely arbitrary" pose
 * distribution Property 4 calls for.
 */
const rawRandomPoseArb: fc.Arbitrary<WorldLandmarks> = fc.array(
  fc.record({
    x: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
    y: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
    z: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
    visibility: fc.constant(1.0),
  }),
  { minLength: 33, maxLength: 33 },
);

describe('Property 4: random poses rarely pass', () => {
  it(
    'fewer than 2% of (pose, keyframe) evaluations pass for 10,000 random poses',
    { timeout: 120_000 },
    () => {
      // Single explicit 10,000-sample loop (NOT fc numRuns).
      const poses: WorldLandmarks[] = fc.sample(rawRandomPoseArb, {
        numRuns: NUM_POSES,
      });
      expect(poses.length).toBe(NUM_POSES);

      let totalEvaluations = 0;
      let passCount = 0;

      for (const pose of poses) {
        const playerAngles = computeJointAngles(pose);
        for (const keyframe of sampleChoreography.keyframes) {
          const result = scoreKeyframe(
            playerAngles,
            keyframe,
            DEFAULT_SCORING_CONFIG,
          );
          totalEvaluations += 1;
          if (result.passed) {
            passCount += 1;
          }
        }
      }

      expect(totalEvaluations).toBe(NUM_POSES * sampleChoreography.keyframes.length);

      const passRate = passCount / totalEvaluations;
      expect(
        passRate,
        `random-pose pass rate ${passRate} (${passCount}/${totalEvaluations}) must be < ${MAX_PASS_RATE}`,
      ).toBeLessThan(MAX_PASS_RATE);
    },
  );
});
