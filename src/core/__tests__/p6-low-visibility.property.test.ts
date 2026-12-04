// Feature: pose-scoring-core, Property 6: low visibility disables a joint
//
// For any pose (poseArb), keyframe (angleMapArb), config (scoringConfigArb),
// and joint J: lowering all three of J's defining landmarks' visibility to
// 0.4 (below the 0.5 threshold) makes J's angle null and removes J from
// the weighted average. `scoredJointCount` drops by exactly 1 when J was
// previously scored (defined in the keyframe, non-null angle, weight > 0)
// and no other defined joint shares a landmark with J's triple; joints that
// do share landmarks are also disabled, so the expected total drop is
// computed exactly and asserted. When J was not defined in the keyframe or
// already unscored (and no collateral joint is affected), the result is
// unchanged.
//
// Validates: Requirements 2.3, 4.1

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeJointAngles } from '../angles';
import { scoreKeyframe } from '../scoring';
import type {
  JointName,
  Keyframe,
  Landmark,
  ScoringConfig,
  WorldLandmarks,
} from '../types';
import { JOINTS, JOINT_NAMES } from '../types';
import { angleMapArb, poseArb, scoringConfigArb } from './arbitraries';

/** True when the two landmark-index triples share at least one index. */
function sharesLandmark(a: readonly number[], b: readonly number[]): boolean {
  return a.some(i => b.includes(i));
}

describe('Property 6: low visibility disables a joint', () => {
  it(
    'lowering a joint triple\'s visibility below 0.5 unscores that joint and shifts scoredJointCount',
    { timeout: 30_000 },
    async () => {
      await fc.assert(
        fc.property(
          poseArb,
          angleMapArb,
          scoringConfigArb,
          fc.constantFrom(...(JOINT_NAMES as readonly JointName[])),
          fc.integer({ min: 0, max: 5120 }).map(tenths => tenths / 10),
          (
            pose: WorldLandmarks,
            angles: Keyframe['angles'],
            config: ScoringConfig,
            joint: JointName,
            beat: number,
          ) => {
            const keyframe: Keyframe = { beat, angles };

            // Baseline: score the untouched pose.
            const angles1 = computeJointAngles(pose);
            const baseline = scoreKeyframe(angles1, keyframe, config);

            // Clone the pose (landmarks are objects) and drop the joint's
            // triple visibility below the 0.5 threshold.
            const lowered: WorldLandmarks = pose.map(l => ({ ...l } as Landmark));
            for (const idx of JOINTS[joint]) {
              lowered[idx] = { ...lowered[idx], visibility: 0.4 };
            }

            const angles2 = computeJointAngles(lowered);
            const result = scoreKeyframe(angles2, keyframe, config);

            // J itself must now be unscored.
            expect(angles2[joint]).toBeNull();
            if (keyframe.angles[joint] !== undefined) {
              expect(result.jointResults[joint]).toBeDefined();
              expect(result.jointResults[joint]!.score).toBeNull();
              expect(result.jointResults[joint]!.angle).toBeNull();
            } else {
              expect(result.jointResults[joint]).toBeUndefined();
            }

            // Joints whose triples share no landmark with J's triple are
            // unaffected: identical per-joint results.
            const jTriple = JOINTS[joint];
            for (const other of JOINT_NAMES) {
              if (other === joint) continue;
              if (keyframe.angles[other] === undefined) continue;
              if (!sharesLandmark(JOINTS[other], jTriple)) {
                expect(result.jointResults[other]).toEqual(
                  baseline.jointResults[other],
                );
              }
            }

            // A defined joint counts toward scoredJointCount only when it
            // had a non-null angle and a positive weight.
            const countedTowardScore = (k: JointName) =>
              keyframe.angles[k] !== undefined &&
              angles1[k] !== null &&
              (config.weights[k] ?? 1) > 0;

            // A defined joint had a visible (non-null) baseline angle.
            const previouslyScored = (k: JointName) =>
              keyframe.angles[k] !== undefined && angles1[k] !== null;

            // Joints counted in the baseline whose triples intersect J's
            // triple (J itself always does) — they stop being counted.
            const dropJoints = (JOINT_NAMES as readonly JointName[]).filter(
              k => countedTowardScore(k) && sharesLandmark(JOINTS[k], jTriple),
            );
            const expectedDrop = dropJoints.length;

            expect(result.scoredJointCount).toBe(
              baseline.scoredJointCount - expectedDrop,
            );

            // The headline case: J was defined, visible, and positively
            // weighted, and no other defined, previously-scored joint
            // shares a landmark with J's triple -> the count drops by
            // exactly 1.
            const collateralChanged = (
              JOINT_NAMES as readonly JointName[]
            ).filter(
              k =>
                k !== joint &&
                previouslyScored(k) &&
                sharesLandmark(JOINTS[k], jTriple),
            );
            if (countedTowardScore(joint) && collateralChanged.length === 0) {
              expect(expectedDrop).toBe(1);
              expect(result.scoredJointCount).toBe(
                baseline.scoredJointCount - 1,
              );
            }

            // When J was not defined or already unscored, and no collateral
            // joint's result changes, the whole result is unchanged.
            if (!previouslyScored(joint) && collateralChanged.length === 0) {
              expect(expectedDrop).toBe(0);
              expect(result).toEqual(baseline);
            }
          },
        ),
        { numRuns: 100 },
      );
    },
  );
});
