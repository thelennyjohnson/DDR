// Feature: pose-scoring-core, Property 7: skip threshold fails the keyframe
//
// For any pose (poseArb) and keyframe (angleMapArb with at least 4 defined
// joints), choosing a subset S of the defined joints with |S| < 4 and
// lowering the visibility of the defining landmarks of every other defined
// joint below 0.5 leaves at most |S| < 4 joints scoreable. Joint triples
// share landmarks (elbow/shoulder share shoulder+elbow per side;
// hip/knee share hip+knee), so disabling one joint may disable a kept
// neighbor too — the invariant is therefore asserted against the actual
// result: `passed === false` whenever `scoredJointCount < 4`
// (DEFAULT_SCORING_CONFIG.minScoredJoints), and when
// `scoredJointCount === 0` also `keyframeScore === 0`.
//
// Validates: Requirements 4.2, 4.4

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeJointAngles } from '../angles';
import { scoreKeyframe } from '../scoring';
import {
  DEFAULT_SCORING_CONFIG,
  type JointName,
  type Keyframe,
  type Landmark,
  type WorldLandmarks,
} from '../types';
import { JOINTS } from '../types';
import { angleMapArb, poseArb } from './arbitraries';

/**
 * Keyframe angle map with at least 4 defined joints (so the skip threshold
 * is meaningful), paired with a subset `keep` of at most 3 defined joints
 * that remain scoreable.
 */
const maskedKeyframeArb: fc.Arbitrary<{
  angles: Keyframe['angles'];
  defined: JointName[];
  keep: JointName[];
}> = angleMapArb
  .filter(angles => Object.keys(angles).length >= 4)
  .chain(angles => {
    const defined = Object.keys(angles) as JointName[];
    return fc
      .uniqueArray(fc.integer({ min: 0, max: defined.length - 1 }), {
        minLength: 0,
        maxLength: 3,
      })
      .map(picks => ({
        angles,
        defined,
        keep: picks.map(i => defined[i]),
      }));
  });

describe('Property 7: skip threshold fails the keyframe', () => {
  it(
    'fewer than 4 scoreable joints force passed = false; none scored gives keyframeScore = 0',
    { timeout: 30_000 },
    async () => {
      await fc.assert(
        fc.property(
          poseArb,
          maskedKeyframeArb,
          fc.integer({ min: 0, max: 5120 }).map(tenths => tenths / 10),
          (
            pose: WorldLandmarks,
            { angles, defined, keep },
            beat: number,
          ) => {
            expect(defined.length).toBeGreaterThanOrEqual(4);
            expect(keep.length).toBeLessThan(4);

            const keyframe: Keyframe = { beat, angles };

            // Clone the pose (landmarks are objects), then lower the
            // visibility of the defining landmarks of every defined joint
            // that is not in the kept subset S below the 0.5 threshold.
            const lowered: WorldLandmarks = pose.map(
              l => ({ ...l }) as Landmark,
            );
            const loweredIdx = new Set<number>();
            for (const joint of defined) {
              if (keep.includes(joint)) continue;
              for (const idx of JOINTS[joint]) {
                loweredIdx.add(idx);
              }
            }
            for (const idx of loweredIdx) {
              lowered[idx] = { ...lowered[idx], visibility: 0.4 };
            }

            const anglesAfter = computeJointAngles(lowered);
            const result = scoreKeyframe(
              anglesAfter,
              keyframe,
              DEFAULT_SCORING_CONFIG,
            );

            // Every non-kept defined joint was disabled by construction.
            for (const joint of defined) {
              if (!keep.includes(joint)) {
                expect(anglesAfter[joint]).toBeNull();
              }
            }

            // With the default config (all weights 1), the count equals the
            // number of defined joints whose angle survived the masking
            // (kept joints may still be wiped by shared landmarks or by the
            // generator's injected flaws).
            const survivors = defined.filter(
              joint => anglesAfter[joint] !== null,
            );
            expect(result.scoredJointCount).toBe(survivors.length);

            // The invariant, asserted against the actual result: fewer than
            // minScoredJoints scored joints always fails the keyframe,
            // regardless of the average.
            expect(result.scoredJointCount).toBeLessThan(
              DEFAULT_SCORING_CONFIG.minScoredJoints,
            );
            expect(result.passed).toBe(false);

            // Requirement 4.4: when nothing is scored, the score is 0 (and
            // the verdict is false).
            if (result.scoredJointCount === 0) {
              expect(survivors.length).toBe(0);
              expect(result.keyframeScore).toBe(0);
            }
          },
        ),
        { numRuns: 100 },
      );
    },
  );
});
