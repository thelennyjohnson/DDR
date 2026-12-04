/**
 * Sanity checks for the property-test arbitraries (Task 9.1 verification).
 *
 * Not a property test suite itself: it just exercises each arbitrary enough
 * to confirm it generates well-shaped, finite, in-range values.
 */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  angleMapArb,
  choreographyArb,
  landmarkArb,
  poseArb,
  sampleChoreography,
  scoringConfigArb,
} from './arbitraries';
import { computeJointAngles, scoreKeyframe } from '../index';
import { JOINT_NAMES } from '../types';

const numRuns = { numRuns: 200 } as const;

describe('arbitraries sanity', () => {
  it('landmarkArb produces finite coordinates and visibility in [0, 1]', () => {
    fc.assert(
      fc.property(landmarkArb, lm => {
        expect(Number.isFinite(lm.x)).toBe(true);
        expect(Number.isFinite(lm.y)).toBe(true);
        expect(Number.isFinite(lm.z)).toBe(true);
        expect(lm.visibility).toBeGreaterThanOrEqual(0);
        expect(lm.visibility).toBeLessThanOrEqual(1);
      }),
      numRuns,
    );
  });

  it('poseArb produces 33 finite landmarks; angles are null or finite', () => {
    fc.assert(
      fc.property(poseArb, pose => {
        expect(pose).toHaveLength(33);
        for (const lm of pose) {
          expect(Number.isFinite(lm.x)).toBe(true);
          expect(Number.isFinite(lm.y)).toBe(true);
          expect(Number.isFinite(lm.z)).toBe(true);
          expect(lm.visibility).toBeGreaterThanOrEqual(0);
          expect(lm.visibility).toBeLessThanOrEqual(1);
        }
        const angles = computeJointAngles(pose);
        for (const joint of JOINT_NAMES) {
          const a = angles[joint];
          if (a !== null) {
            expect(Number.isFinite(a)).toBe(true);
            expect(a).toBeGreaterThanOrEqual(0);
            expect(a).toBeLessThanOrEqual(180);
          }
        }
      }),
      numRuns,
    );
  });

  it('poseArb yields mostly well-formed joints (≥ 6 of 8 scored on clean poses)', () => {
    // Sanity that the skeleton is plausible; not a spec property.
    const scoredCounts = fc.sample(poseArb, { numRuns: 100 }).map(pose => {
      const angles = computeJointAngles(pose);
      return JOINT_NAMES.filter(j => angles[j] !== null).length;
    });
    const wellFormed = scoredCounts.filter(c => c >= 6).length;
    expect(wellFormed / scoredCounts.length).toBeGreaterThan(0.8);
  });

  it('angleMapArb produces 1–8 valid joints with degrees in [0, 180]', () => {
    fc.assert(
      fc.property(angleMapArb, map => {
        const joints = Object.keys(map);
        expect(joints.length).toBeGreaterThanOrEqual(1);
        expect(joints.length).toBeLessThanOrEqual(8);
        for (const [joint, deg] of Object.entries(map)) {
          expect(JOINT_NAMES).toContain(joint);
          expect(deg as number).toBeGreaterThanOrEqual(0);
          expect(deg as number).toBeLessThanOrEqual(180);
        }
      }),
      numRuns,
    );
  });

  it('choreographyArb produces valid bpm, 1–20 sorted keyframes, no landmarks', () => {
    fc.assert(
      fc.property(choreographyArb, c => {
        expect(c.songBpm).toBeGreaterThanOrEqual(60);
        expect(c.songBpm).toBeLessThanOrEqual(240);
        expect(c.keyframes.length).toBeGreaterThanOrEqual(1);
        expect(c.keyframes.length).toBeLessThanOrEqual(20);
        for (let i = 0; i < c.keyframes.length; i++) {
          const kf = c.keyframes[i];
          expect(Number.isFinite(kf.beat)).toBe(true);
          expect(kf.beat).toBeGreaterThanOrEqual(0);
          expect(kf.beat).toBeLessThanOrEqual(512);
          expect(kf.landmarks).toBeUndefined();
          if (i > 0) {
            expect(kf.beat).toBeGreaterThanOrEqual(c.keyframes[i - 1].beat);
          }
        }
      }),
      numRuns,
    );
  });

  it('scoringConfigArb produces valid configs accepted by scoreKeyframe', () => {
    fc.assert(
      fc.property(
        scoringConfigArb,
        angleMapArb,
        poseArb,
        (config, angles, pose) => {
          expect(config.toleranceDeg).toBeGreaterThan(0);
          expect(config.toleranceDeg).toBeLessThanOrEqual(120);
          expect(config.passThreshold).toBeGreaterThanOrEqual(0);
          expect(config.passThreshold).toBeLessThanOrEqual(1);
          expect(config.minScoredJoints).toBeGreaterThanOrEqual(0);
          expect(config.minScoredJoints).toBeLessThanOrEqual(8);
          for (const w of Object.values(config.weights)) {
            expect(w as number).toBeGreaterThanOrEqual(0);
          }
          // Must not throw on generated input.
          const result = scoreKeyframe(computeJointAngles(pose), { beat: 0, angles }, config);
          expect(result.keyframeScore).toBeGreaterThanOrEqual(0);
          expect(result.keyframeScore).toBeLessThanOrEqual(1);
        },
      ),
      numRuns,
    );
  });

  it('sampleChoreography has 4 keyframes covering all 8 joints', () => {
    expect(sampleChoreography.keyframes).toHaveLength(4);
    expect(sampleChoreography.songBpm).toBeGreaterThan(0);
    for (const kf of sampleChoreography.keyframes) {
      expect(Object.keys(kf.angles).sort()).toEqual([...JOINT_NAMES].sort());
      for (const deg of Object.values(kf.angles)) {
        expect(deg as number).toBeGreaterThanOrEqual(0);
        expect(deg as number).toBeLessThanOrEqual(180);
      }
    }
  });

  it('generation is seed-deterministic (same seed, same samples)', () => {
    const a = fc.sample(choreographyArb, { seed: 12345, numRuns: 25 });
    const b = fc.sample(choreographyArb, { seed: 12345, numRuns: 25 });
    expect(a).toEqual(b);
  });
});
