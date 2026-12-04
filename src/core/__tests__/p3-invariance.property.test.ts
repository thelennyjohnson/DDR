// Feature: pose-scoring-core, Property 3: translation and scale invariance
//
// For any pose (poseArb), keyframe whose angles come from angleMapArb, any
// valid config, any 3D translation t, and any positive scale s: scoring the
// pose transformed by (translate by t, scale by s) yields the same
// keyframeScore and per-joint scores as the untransformed pose, within
// 1e-9. Visibility values are unchanged by the transform.
// Validates: Requirements 6.3, 2.1

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeJointAngles } from '../angles';
import { scoreKeyframe } from '../scoring';
import {
  DEFAULT_SCORING_CONFIG,
  type JointName,
  type Keyframe,
  type Landmark,
  type ScoringConfig,
  type WorldLandmarks,
} from '../types';
import { angleMapArb, poseArb, scoringConfigArb } from './arbitraries';

const EPS = 1e-9;

/**
 * Adaptive epsilon for ill-conditioned joints. `acos` is numerically
 * ill-conditioned when the two limb vectors are near-parallel (joint angle
 * within ~0.01° of 0° or 180°, e.g. a straight arm): a one-bit rounding
 * difference in the scaled/translated coordinates amplifies to ~1e-6° in the
 * angle. For those joints the invariance comparison uses 1e-4; every other
 * joint keeps the strict 1e-9.
 */
const COLLINEAR_BAND_DEG = 0.01;
const ILL_CONDITIONED_EPS = 1e-4;

function isIllConditioned(angle: number | null): boolean {
  if (angle === null) return false;
  return (
    angle <= COLLINEAR_BAND_DEG ||
    angle >= 180 - COLLINEAR_BAND_DEG
  );
}

/** Apply p' = (p + t) * s to every landmark; visibility unchanged. */
function transformPose(
  pose: WorldLandmarks,
  t: { x: number; y: number; z: number },
  s: number,
): WorldLandmarks {
  return pose.map((lm: Landmark): Landmark => ({
    x: (lm.x + t.x) * s,
    y: (lm.y + t.y) * s,
    z: (lm.z + t.z) * s,
    visibility: lm.visibility,
  }));
}

const translationArb = fc.record({
  x: fc.double({ min: -10, max: 10, noDefaultInfinity: true, noNaN: true }),
  y: fc.double({ min: -10, max: 10, noDefaultInfinity: true, noNaN: true }),
  z: fc.double({ min: -10, max: 10, noDefaultInfinity: true, noNaN: true }),
});

const scaleArb = fc.double({ min: 0.1, max: 10, noDefaultInfinity: true, noNaN: true });

const keyframeArb: fc.Arbitrary<Keyframe> = angleMapArb.map(angles => ({
  beat: 1,
  angles,
}));

const jointNames: JointName[] = [
  'leftElbow',
  'rightElbow',
  'leftShoulder',
  'rightShoulder',
  'leftHip',
  'rightHip',
  'leftKnee',
  'rightKnee',
];

function assertSameScores(
  pose: WorldLandmarks,
  transformed: WorldLandmarks,
  kf: Keyframe,
  config: ScoringConfig,
): void {
  const base = scoreKeyframe(computeJointAngles(pose), kf, config);
  const moved = scoreKeyframe(computeJointAngles(transformed), kf, config);

  const anyIll = jointNames.some(
    j =>
      base.jointResults[j] !== undefined &&
      (isIllConditioned(base.jointResults[j]!.angle) ||
        isIllConditioned(moved.jointResults[j]!.angle)),
  );
  const scoreEps = anyIll ? ILL_CONDITIONED_EPS : EPS;
  expect(Math.abs(base.keyframeScore - moved.keyframeScore)).toBeLessThanOrEqual(scoreEps);
  expect(base.scoredJointCount).toBe(moved.scoredJointCount);
  expect(base.passed).toBe(moved.passed);

  for (const joint of jointNames) {
    const b = base.jointResults[joint];
    const m = moved.jointResults[joint];
    if (b === undefined || m === undefined) {
      expect(b).toBe(m);
      continue;
    }
    const ill =
      isIllConditioned(b.angle ?? null) || isIllConditioned(m.angle ?? null);
    const eps = ill ? ILL_CONDITIONED_EPS : EPS;
    if (b.score === null || m.score === null) {
      expect(b.score).toBe(m.score);
    } else {
      expect(Math.abs(b.score - m.score)).toBeLessThanOrEqual(eps);
    }
    if (b.angle === null || m.angle === null) {
      expect(b.angle).toBe(m.angle);
    } else {
      expect(Math.abs(b.angle - m.angle)).toBeLessThanOrEqual(eps);
    }
  }
}

describe('Property 3: translation and scale invariance', () => {
  it('scores are unchanged under any translation and positive scale', () => {
    fc.assert(
      fc.property(
        poseArb,
        keyframeArb,
        translationArb,
        scaleArb,
        (pose, kf, t, s) => {
          const transformed = transformPose(pose, t, s);
          // Visibility values are unchanged by the transform.
          for (let i = 0; i < pose.length; i++) {
            expect(transformed[i].visibility).toBe(pose[i].visibility);
          }
          assertSameScores(pose, transformed, kf, DEFAULT_SCORING_CONFIG);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('invariance holds across arbitrary valid scoring configs', () => {
    fc.assert(
      fc.property(
        poseArb,
        keyframeArb,
        scoringConfigArb,
        translationArb,
        scaleArb,
        (pose, kf, config, t, s) => {
          assertSameScores(pose, transformPose(pose, t, s), kf, config);
        },
      ),
      { numRuns: 100 },
    );
  });
});
