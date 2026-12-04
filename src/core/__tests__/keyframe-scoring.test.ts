import { describe, expect, it } from 'vitest';
import { ArgumentError, scoreKeyframe } from '../scoring';
import {
  DEFAULT_SCORING_CONFIG,
  type JointName,
  type Keyframe,
  type ScoringConfig,
} from '../types';

const EPS = 1e-9;

/**
 * Build a keyframe over the first `n` joints with the given reference angles.
 */
function keyframeWith(angles: Partial<Record<JointName, number>>): Keyframe {
  return { beat: 0, angles };
}

/**
 * Build player angles over the same joints, optionally nulling some.
 */
function playerAnglesWith(
  angles: Partial<Record<JointName, number>>,
  ...nulls: JointName[]
): Record<JointName, number | null> {
  const out = {} as Record<JointName, number | null>;
  for (const j of Object.keys(angles) as JointName[]) out[j] = angles[j]!;
  for (const j of nulls) out[j] = null;
  return out;
}

describe('scoreKeyframe', () => {
  const allJoints: JointName[] = [
    'leftElbow',
    'rightElbow',
    'leftShoulder',
    'rightShoulder',
    'leftHip',
    'rightHip',
    'leftKnee',
    'rightKnee',
  ];

  it('identical angles score 1.0 per joint and pass the keyframe', () => {
    const angles = Object.fromEntries(
      allJoints.map((j) => [j, 90]),
    ) as Partial<Record<JointName, number>>;
    const kf = keyframeWith(angles);
    const result = scoreKeyframe(
      playerAnglesWith(angles),
      kf,
      DEFAULT_SCORING_CONFIG,
    );
    expect(result.scoredJointCount).toBe(8);
    expect(result.keyframeScore).toBeCloseTo(1, 12);
    expect(result.passed).toBe(true);
    for (const j of allJoints) {
      expect(result.jointResults[j]!.score).toBeCloseTo(1, 12);
      expect(result.jointResults[j]!.angle).toBe(90);
    }
  });

  it('computes the weighted average with explicit weights', () => {
    // Four joints, exact-ish matches: scores 1, 1, 1, 0 with weights 1,1,1,3
    // → (1*1 + 1*1 + 1*1 + 0*3) / (1+1+1+3) = 0.5
    const config: ScoringConfig = {
      toleranceDeg: 35,
      passThreshold: 0.4,
      minScoredJoints: 4,
      weights: { leftKnee: 3 },
    };
    const kf = keyframeWith({
      leftElbow: 90,
      rightElbow: 90,
      leftShoulder: 90,
      leftKnee: 0,
    });
    const result = scoreKeyframe(
      playerAnglesWith({
        leftElbow: 90,
        rightElbow: 90,
        leftShoulder: 90,
        leftKnee: 90, // 90° off → score 0
      }),
      kf,
      config,
    );
    expect(result.keyframeScore).toBeCloseTo(0.5, 12);
    expect(result.passed).toBe(true);
  });

  it('defaults the weight to 1 for unspecified joints', () => {
    // Three joints at 1.0 and one at 0, all default weight → 0.75
    const kf = keyframeWith({
      leftElbow: 90,
      rightElbow: 90,
      leftShoulder: 90,
      leftKnee: 0,
    });
    const config: ScoringConfig = {
      ...DEFAULT_SCORING_CONFIG,
      passThreshold: 0.7,
    };
    const result = scoreKeyframe(
      playerAnglesWith({
        leftElbow: 90,
        rightElbow: 90,
        leftShoulder: 90,
        leftKnee: 90,
      }),
      kf,
      config,
    );
    expect(result.keyframeScore).toBeCloseTo(0.75, 12);
    expect(result.passed).toBe(true);
  });

  it('excludes unscored (null) joints from the average', () => {
    // Two joints scored 1.0 (leftElbow, leftShoulder), rightElbow and
    // leftKnee null → average 1.0, count 2 < 4 → not passed
    const kf = keyframeWith({
      leftElbow: 90,
      rightElbow: 90,
      leftShoulder: 90,
      leftKnee: 0,
    });
    const result = scoreKeyframe(
      playerAnglesWith(
        { leftElbow: 90, rightElbow: 90, leftShoulder: 90, leftKnee: 90 },
        'rightElbow',
        'leftKnee',
      ),
      kf,
      DEFAULT_SCORING_CONFIG,
    );
    expect(result.scoredJointCount).toBe(2);
    expect(result.keyframeScore).toBeCloseTo(1, 12);
    expect(result.jointResults.rightElbow).toEqual({
      angle: null,
      score: null,
    });
    expect(result.jointResults.leftKnee).toEqual({ angle: null, score: null });
    expect(result.passed).toBe(false);
  });

  it('missing (undefined) player angles count as unscored', () => {
    const kf = keyframeWith({ leftElbow: 90, rightElbow: 90 });
    const result = scoreKeyframe(
      { leftElbow: 90 } as Record<JointName, number | null>,
      kf,
      DEFAULT_SCORING_CONFIG,
    );
    expect(result.scoredJointCount).toBe(1);
    expect(result.jointResults.rightElbow).toEqual({
      angle: null,
      score: null,
    });
  });

  it('fails the keyframe when fewer than minScoredJoints joints are scored', () => {
    // Only 3 joints scored at 1.0 → high average but failed verdict
    const kf = keyframeWith({
      leftElbow: 90,
      rightElbow: 90,
      leftShoulder: 90,
    });
    const result = scoreKeyframe(
      playerAnglesWith({
        leftElbow: 90,
        rightElbow: 90,
        leftShoulder: 90,
      }),
      kf,
      DEFAULT_SCORING_CONFIG,
    );
    expect(result.keyframeScore).toBeCloseTo(1, 12);
    expect(result.scoredJointCount).toBe(3);
    expect(result.passed).toBe(false);
  });

  it('returns score 0 and passed false when all joints are unscored', () => {
    const kf = keyframeWith({ leftElbow: 90, rightElbow: 90 });
    const result = scoreKeyframe(
      playerAnglesWith({}, 'leftElbow', 'rightElbow'),
      kf,
      DEFAULT_SCORING_CONFIG,
    );
    expect(result.scoredJointCount).toBe(0);
    expect(result.keyframeScore).toBeCloseTo(0, 12);
    expect(result.passed).toBe(false);
  });

  it('respects a custom minScoredJoints and passThreshold', () => {
    const config: ScoringConfig = {
      toleranceDeg: 35,
      passThreshold: 0.9,
      minScoredJoints: 1,
      weights: {},
    };
    const kf = keyframeWith({ leftElbow: 90, leftKnee: 90 });
    const result = scoreKeyframe(
      playerAnglesWith({ leftElbow: 90, leftKnee: 90 }),
      kf,
      config,
    );
    expect(result.scoredJointCount).toBe(2);
    expect(result.keyframeScore).toBeCloseTo(1, 12);
    expect(result.passed).toBe(true);
    // Same scores but a threshold of 1.0 with any imperfection fails
    const strictConfig: ScoringConfig = { ...config, passThreshold: 1.0 };
    const imperfect = scoreKeyframe(
      playerAnglesWith({ leftElbow: 90, leftKnee: 60 }), // leftKnee 30° off → 1-30/35
      kf,
      strictConfig,
    );
    // leftElbow: score 1 (90 vs 90), leftKnee: score 1-30/35 ≈ 0.5714
    // average = (1 + (1-30/35)) / 2
    const expectedAvg = (1 + (1 - 30 / 35)) / 2;
    expect(imperfect.keyframeScore).toBeCloseTo(expectedAvg, 12);
    expect(imperfect.passed).toBe(false);
  });

  it('keyframeScore stays within [0, 1]', () => {
    for (const diff of [0, 10, 35, 70, 180]) {
      const kf = keyframeWith({ leftElbow: 90, rightElbow: 90 });
      const r = scoreKeyframe(
        playerAnglesWith({
          leftElbow: 90,
          rightElbow: 90 - diff,
        }),
        kf,
        DEFAULT_SCORING_CONFIG,
      );
      expect(r.keyframeScore).toBeGreaterThanOrEqual(0);
      expect(r.keyframeScore).toBeLessThanOrEqual(1 + EPS);
    }
  });

  it('throws ArgumentError for a negative weight', () => {
    const config: ScoringConfig = {
      ...DEFAULT_SCORING_CONFIG,
      weights: { leftElbow: -1 },
    };
    expect(() =>
      scoreKeyframe(playerAnglesWith({ leftElbow: 90 }), keyframeWith({ leftElbow: 90 }), config),
    ).toThrow(ArgumentError);
  });

  it('throws ArgumentError for a passThreshold outside [0, 1]', () => {
    for (const bad of [1.5, -0.1, Number.NaN]) {
      const config: ScoringConfig = {
        ...DEFAULT_SCORING_CONFIG,
        passThreshold: bad,
      };
      expect(() =>
        scoreKeyframe(playerAnglesWith({ leftElbow: 90 }), keyframeWith({ leftElbow: 90 }), config),
      ).toThrow(ArgumentError);
    }
  });

  it('throws ArgumentError for a non-positive tolerance', () => {
    for (const bad of [0, -35, Number.POSITIVE_INFINITY]) {
      const config: ScoringConfig = {
        ...DEFAULT_SCORING_CONFIG,
        toleranceDeg: bad,
      };
      expect(() =>
        scoreKeyframe(playerAnglesWith({ leftElbow: 90 }), keyframeWith({ leftElbow: 90 }), config),
      ).toThrow(ArgumentError);
    }
  });
});

// --- Regression: all-zero-weight configurations must not produce NaN ----
describe('scoreKeyframe zero-weight handling', () => {
  it('all scored joints weighted 0 → score 0 (never NaN), not passed', () => {
    const angles = { leftKnee: 90, rightKnee: 90, leftElbow: 90, rightElbow: 90 };
    const kf = keyframeWith(angles);
    const config: ScoringConfig = {
      ...DEFAULT_SCORING_CONFIG,
      weights: {
        leftKnee: 0,
        rightKnee: 0,
        leftElbow: 0,
        rightElbow: 0,
      },
    };
    const result = scoreKeyframe(playerAnglesWith(angles), kf, config);
    expect(Number.isFinite(result.keyframeScore)).toBe(true);
    expect(result.keyframeScore).toBe(0);
    expect(result.passed).toBe(false);
    // Zero-weight joints do not count toward minScoredJoints.
    expect(result.scoredJointCount).toBe(0);
  });

  it('a zero-weight joint is excluded from the weighted average and count', () => {
    const angles = { leftElbow: 90, rightElbow: 90 };
    const kf = keyframeWith(angles);
    const config: ScoringConfig = {
      ...DEFAULT_SCORING_CONFIG,
      weights: { leftElbow: 0, rightElbow: 2 },
    };
    const result = scoreKeyframe(playerAnglesWith(angles), kf, config);
    expect(result.scoredJointCount).toBe(1);
    expect(result.keyframeScore).toBeCloseTo(1, 12);
  });
});
