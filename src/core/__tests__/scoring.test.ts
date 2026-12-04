import { describe, expect, it } from 'vitest';
import { ArgumentError, scoreJoint } from '../scoring';

const EPS = 1e-9;

describe('scoreJoint', () => {
  it('scores 1.0 for an exact angle match', () => {
    expect(scoreJoint(90, 90, 35)).toBeCloseTo(1, 12);
    expect(scoreJoint(90, 90)).toBeCloseTo(1, 12);
  });

  it('computes 1 - |diff| / tolerance inside the tolerance band', () => {
    // Half-tolerance diff: 15° apart with tolerance 30 → exactly 0.5
    expect(scoreJoint(90, 75, 30)).toBeCloseTo(0.5, 12);
    // Default tolerance 35 with a 30° diff → 1 - 30/35
    expect(scoreJoint(90, 60)).toBeCloseTo(1 - 30 / 35, 12);
  });

  it('clamps to 0 when the angle difference exceeds the tolerance', () => {
    expect(scoreJoint(90, 60, 10)).toBeCloseTo(0, 12);
    expect(scoreJoint(0, 180, 35)).toBeCloseTo(0, 12);
  });

  it('uses the caller-provided tolerance (override)', () => {
    const diff = 20;
    expect(scoreJoint(100, 80, 40)).toBeCloseTo(1 - diff / 40, 12);
  });

  it('returns values within [0, 1] across the band', () => {
    for (let diff = 0; diff <= 70; diff += 5) {
      const s = scoreJoint(90, 90 - diff);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1 + EPS);
    }
  });

  it('throws ArgumentError for tolerance 0', () => {
    expect(() => scoreJoint(90, 90, 0)).toThrow(ArgumentError);
  });

  it('throws ArgumentError for negative tolerance', () => {
    expect(() => scoreJoint(90, 90, -5)).toThrow(ArgumentError);
  });

  it('throws ArgumentError for non-finite tolerance', () => {
    expect(() => scoreJoint(90, 90, Number.NaN)).toThrow(ArgumentError);
    expect(() => scoreJoint(90, 90, Number.POSITIVE_INFINITY)).toThrow(
      ArgumentError,
    );
  });

  it('ArgumentError has name "ArgumentError"', () => {
    try {
      scoreJoint(90, 90, 0);
    } catch (e) {
      expect(e).toBeInstanceOf(ArgumentError);
      expect((e as Error).name).toBe('ArgumentError');
      return;
    }
    throw new Error('expected scoreJoint to throw');
  });
});
