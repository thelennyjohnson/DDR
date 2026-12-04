/**
 * Import smoke test: the barrel exports the full public API and the core
 * works with an empty pose (all joints null), proving no DOM/MediaPipe
 * runtime dependency is needed at import time.
 * Requirements: 1.1, 1.2
 */
import { describe, expect, it } from 'vitest';
import {
  computeJointAngles,
  DEFAULT_SCORING_CONFIG,
  ArgumentError,
  ChoreographyParseError,
  formatChoreography,
  formatKeyframe,
  JOINTS,
  JOINT_NAMES,
  parseChoreography,
  scoreJoint,
  scoreKeyframe,
} from '../index';

describe('core barrel (index.ts)', () => {
  it('exposes the public API', () => {
    expect(typeof computeJointAngles).toBe('function');
    expect(typeof scoreJoint).toBe('function');
    expect(typeof scoreKeyframe).toBe('function');
    expect(typeof parseChoreography).toBe('function');
    expect(typeof formatKeyframe).toBe('function');
    expect(typeof formatChoreography).toBe('function');
    expect(typeof ArgumentError).toBe('function');
    expect(typeof ChoreographyParseError).toBe('function');
    expect(JOINT_NAMES).toHaveLength(8);
    expect(Object.keys(JOINTS)).toHaveLength(8);
    expect(DEFAULT_SCORING_CONFIG.toleranceDeg).toBe(35);
  });

  it('handles an empty pose (all joints null, unscored)', () => {
    const angles = computeJointAngles([]);
    for (const name of JOINT_NAMES) {
      expect(angles[name]).toBeNull();
    }

    const result = scoreKeyframe(angles, {
      beat: 1,
      angles: { leftElbow: 90, rightKnee: 45 },
    });
    expect(result.scoredJointCount).toBe(0);
    expect(result.keyframeScore).toBe(0);
    expect(result.passed).toBe(false);
  });

  it('throws ArgumentError for invalid tolerance via scoreJoint', () => {
    expect(() => scoreJoint(90, 90, 0)).toThrow(ArgumentError);
  });
});
