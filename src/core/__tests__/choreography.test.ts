/**
 * Unit tests for src/core/choreography.ts.
 * Requirements: 5.1, 5.2, 5.3, 7.1, 7.2
 */
import { describe, expect, it } from 'vitest';

import {
  ChoreographyParseError,
  formatChoreography,
  formatKeyframe,
  parseChoreography,
} from '../choreography';
import type { Choreography, JointName } from '../types';

const validDoc = {
  songBpm: 128,
  keyframes: [
    {
      beat: 8,
      angles: { leftElbow: 91.2, rightElbow: 88.7, leftShoulder: 45.0, leftKnee: 12.3 },
    },
    { beat: 16, angles: { rightKnee: 170.5, leftHip: 60.0 } },
  ],
};

describe('parseChoreography', () => {
  it('parses a valid document into a typed structure (Req 5.1)', () => {
    const c = parseChoreography(validDoc);
    expect(c.songBpm).toBe(128);
    expect(c.keyframes).toHaveLength(2);
    expect(c.keyframes[0].beat).toBe(8);
    expect(c.keyframes[0].angles.leftElbow).toBeCloseTo(91.2, 10);
    expect(c.keyframes[1].angles.rightKnee).toBeCloseTo(170.5, 10);
    expect(c.keyframes[0].landmarks).toBeUndefined();
  });

  it('accepts and preserves optional landmarks (Req 5.3)', () => {
    const lm = { x: 0.1, y: -0.2, z: 0.3, visibility: 0.9 };
    const c = parseChoreography({
      songBpm: 100,
      keyframes: [{ beat: 0, angles: { leftElbow: 90 }, landmarks: [lm] }],
    });
    expect(c.keyframes[0].landmarks).toEqual([lm]);
  });

  it('a keyframe without landmarks has no landmarks (Req 5.3 no-landmarks path)', () => {
    const c = parseChoreography({
      songBpm: 100,
      keyframes: [{ beat: 0, angles: { leftElbow: 90 } }],
    });
    expect('landmarks' in c.keyframes[0]).toBe(false);
  });

  it('throws naming the path when songBpm is missing', () => {
    expect(() => parseChoreography({ keyframes: [] })).toThrow(ChoreographyParseError);
    try {
      parseChoreography({ keyframes: [] });
    } catch (e) {
      expect(e).toBeInstanceOf(ChoreographyParseError);
      expect((e as ChoreographyParseError).fieldPath).toBe('songBpm');
      expect((e as Error).message).toContain('songBpm');
    }
  });

  it('throws naming the path when songBpm is non-positive or non-finite', () => {
    for (const bad of [0, -5, NaN, Infinity, 'fast' as unknown, null]) {
      try {
        parseChoreography({ songBpm: bad, keyframes: [] });
        throw new Error('expected ChoreographyParseError');
      } catch (e) {
        expect(e).toBeInstanceOf(ChoreographyParseError);
        expect((e as ChoreographyParseError).fieldPath).toBe('songBpm');
      }
    }
  });

  it('throws naming the path when keyframes is not an array', () => {
    try {
      parseChoreography({ songBpm: 120, keyframes: 'nope' });
      throw new Error('expected ChoreographyParseError');
    } catch (e) {
      expect(e).toBeInstanceOf(ChoreographyParseError);
      expect((e as ChoreographyParseError).fieldPath).toBe('keyframes');
      expect((e as Error).message).toContain('keyframes');
    }
  });

  it('throws naming the path when beat is a string', () => {
    try {
      parseChoreography({
        songBpm: 120,
        keyframes: [{ beat: '8' as unknown, angles: { leftElbow: 90 } }],
      });
      throw new Error('expected ChoreographyParseError');
    } catch (e) {
      expect(e).toBeInstanceOf(ChoreographyParseError);
      expect((e as ChoreographyParseError).fieldPath).toBe('keyframes[0].beat');
      expect((e as Error).message).toContain('keyframes[0].beat');
    }
  });

  it('throws naming the path for an unknown joint name (leftElboww)', () => {
    try {
      parseChoreography({
        songBpm: 120,
        keyframes: [
          { beat: 4, angles: { leftElbow: 90 } },
          { beat: 8, angles: { leftElboww: 90 as unknown } },
        ],
      });
      throw new Error('expected ChoreographyParseError');
    } catch (e) {
      expect(e).toBeInstanceOf(ChoreographyParseError);
      expect((e as ChoreographyParseError).fieldPath).toBe('keyframes[1].angles.leftElboww');
      expect((e as Error).message).toContain('leftElboww');
    }
  });

  it('throws naming the path for a non-numeric angle value', () => {
    try {
      parseChoreography({
        songBpm: 120,
        keyframes: [{ beat: 4, angles: { leftKnee: 'bent' as unknown } }],
      });
      throw new Error('expected ChoreographyParseError');
    } catch (e) {
      expect(e).toBeInstanceOf(ChoreographyParseError);
      expect((e as ChoreographyParseError).fieldPath).toBe('keyframes[0].angles.leftKnee');
    }
  });

  it('throws naming the path when angles is not a plain object', () => {
    try {
      parseChoreography({
        songBpm: 120,
        keyframes: [{ beat: 4, angles: [1, 2] as unknown }],
      });
      throw new Error('expected ChoreographyParseError');
    } catch (e) {
      expect(e).toBeInstanceOf(ChoreographyParseError);
      expect((e as ChoreographyParseError).fieldPath).toBe('keyframes[0].angles');
    }
  });

  it('throws naming the path when a landmark is malformed', () => {
    try {
      parseChoreography({
        songBpm: 120,
        keyframes: [
          { beat: 4, angles: {}, landmarks: [{ x: 0, y: 0, z: 'z' as unknown, visibility: 1 }] },
        ],
      });
      throw new Error('expected ChoreographyParseError');
    } catch (e) {
      expect(e).toBeInstanceOf(ChoreographyParseError);
      expect((e as ChoreographyParseError).fieldPath).toBe('keyframes[0].landmarks[0].z');
    }
  });

  it('throws for a non-object root', () => {
    expect(() => parseChoreography(null)).toThrow(ChoreographyParseError);
    expect(() => parseChoreography('[]')).toThrow(ChoreographyParseError);
    expect(() => parseChoreography(42)).toThrow(ChoreographyParseError);
  });
});

describe('formatKeyframe / formatChoreography', () => {
  it('rounds angles to 0.1 and omits landmarks (Req 7.1)', () => {
    const out = formatKeyframe(8, {
      leftElbow: 91.234,
      rightKnee: 170.551,
      leftShoulder: 45,
    } as Partial<Record<JointName, number>>);
    expect(out).toEqual({
      beat: 8,
      angles: { leftElbow: 91.2, rightKnee: 170.6, leftShoulder: 45 },
    });
    expect('landmarks' in out).toBe(false);
  });

  it('rounds songBpm to 0.1', () => {
    const out = formatChoreography({ songBpm: 127.96, keyframes: [] }) as Choreography;
    expect(out.songBpm).toBe(128);
  });
});

describe('round trip (Req 7.2, 5.1)', () => {
  it('parseChoreography(formatChoreography(c)) deep-equals c at the 0.1 fixed point', () => {
    const c: Choreography = {
      songBpm: 128.0,
      keyframes: [
        {
          beat: 8,
          angles: { leftElbow: 91.2, rightElbow: 88.7, leftShoulder: 45.0, leftKnee: 12.3 },
        },
        { beat: 16.5, angles: { rightKnee: 170.5, leftHip: 60.0, rightHip: 61.9 } },
        { beat: 32, angles: {} },
      ],
    };
    expect(parseChoreography(formatChoreography(c))).toStrictEqual(c);
  });

  it('formatKeyframe output parses back to the same angle map', () => {
    const angles: Partial<Record<JointName, number>> = {
      leftElbow: 91.2,
      rightElbow: 3.0,
      leftKnee: 179.9,
    };
    const formatted = formatKeyframe(4, angles);
    const reparsed = parseChoreography({
      songBpm: 120,
      keyframes: [formatted],
    });
    expect(reparsed.keyframes[0].beat).toBe(4);
    expect(reparsed.keyframes[0].angles).toStrictEqual(angles);
  });

  it('is a fixed point: formatting a parsed document is idempotent', () => {
    const once = formatChoreography(parseChoreography(validDoc));
    const twice = formatChoreography(parseChoreography(once));
    expect(twice).toStrictEqual(once);
  });
});
