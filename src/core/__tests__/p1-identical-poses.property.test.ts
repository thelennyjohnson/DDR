// Feature: pose-scoring-core, Property 1: identical poses score 1.0

/**
 * Property 1: for any keyframe and any pose whose computed joint angles
 * exactly equal the keyframe's reference angles (all scored joints visible
 * and non-degenerate), every per-joint score is 1.0, the Keyframe_Score is
 * 1.0, and `passed` is true.
 *
 * Construction strategy (exact method): generate a clean pose via
 * `poseArb` (filtered so all 8 joints are visible and non-degenerate),
 * compute its joint angles with `computeJointAngles`, and build the
 * keyframe whose reference angles are exactly those computed angles. The
 * pose and keyframe are then identical in angle space by construction, so
 * every scored joint must score 1.0.
 *
 * Uses DEFAULT_SCORING_CONFIG (minScoredJoints = 4; all 8 joints are
 * defined here, so the skip threshold is met).
 *
 * **Validates: Requirements 6.1, 4.3**
 */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeJointAngles } from '../angles';
import { scoreKeyframe } from '../scoring';
import {
  DEFAULT_SCORING_CONFIG,
  type JointName,
  type Keyframe,
  type WorldLandmarks,
} from '../types';
import { poseArb } from './arbitraries';

const EPS = 1e-9;

/** All 8 joint names, in fixed order. */
const ALL_JOINTS: readonly JointName[] = [
  'leftElbow',
  'rightElbow',
  'leftShoulder',
  'rightShoulder',
  'leftHip',
  'rightHip',
  'leftKnee',
  'rightKnee',
];

/**
 * Clean poses: every one of the 8 joints computes to a finite angle
 * (visible, non-degenerate). Flawed `poseArb` samples (low visibility or
 * degenerate coincidence on some joint) drop at least one joint to null
 * and are filtered out; well-formed skeletons always pass.
 */
const cleanPoseArb: fc.Arbitrary<WorldLandmarks> = poseArb.filter(pose => {
  const angles = computeJointAngles(pose);
  return ALL_JOINTS.every(joint => {
    const a = angles[joint];
    return a !== null && a !== undefined && Number.isFinite(a);
  });
});

describe('Property 1: identical poses score 1.0', () => {
  it('every per-joint score, the keyframe score, and the verdict are perfect', () => {
    fc.assert(
      fc.property(cleanPoseArb, pose => {
        // The pose's computed angles ARE the keyframe's reference angles:
        // pose and keyframe are identical in angle space by construction.
        const playerAngles = computeJointAngles(pose);

        const angles: Partial<Record<JointName, number>> = {};
        for (const joint of ALL_JOINTS) {
          const a = playerAngles[joint];
          if (a === null || a === undefined) return false; // filtered out
          angles[joint] = a;
        }

        const keyframe: Keyframe = { beat: 0, angles };
        const result = scoreKeyframe(
          playerAngles,
          keyframe,
          DEFAULT_SCORING_CONFIG,
        );

        // All 8 joints defined and visible: minScoredJoints (4) is met.
        expect(result.scoredJointCount).toBe(ALL_JOINTS.length);

        // Every per-joint score is exactly 1.0 (angle diff is 0).
        for (const joint of ALL_JOINTS) {
          const jr = result.jointResults[joint];
          expect(jr).toBeDefined();
          expect(jr!.angle).toBe(playerAngles[joint]);
          expect(Math.abs(jr!.score! - 1)).toBeLessThanOrEqual(EPS);
        }

        // Keyframe score is 1.0 and the keyframe passes.
        expect(Math.abs(result.keyframeScore - 1)).toBeLessThanOrEqual(EPS);
        expect(result.passed).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
