import { describe, expect, it } from 'vitest';
import { detectBodyMode, scoreBeat } from '../gameScoring';
import type { Landmark } from '../types';

/** A T-pose-ish skeleton; `bend` moves wrists/elbows to change angles. */
function pose(bend = 0): Landmark[] {
  const p: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
  const set = (i: number, x: number, y: number, z = 0) => { p[i] = { x, y, z, visibility: 1 }; };
  set(0, 0, -0.6); set(11, -0.2, -0.4); set(12, 0.2, -0.4);
  set(13, -0.45, -0.4 + bend); set(14, 0.45, -0.4 + bend);
  set(15, -0.7, -0.4 + bend * 3, bend); set(16, 0.7, -0.4 + bend * 3, bend);
  set(23, -0.1, 0); set(24, 0.1, 0);
  set(25, -0.12, 0.4, 0.05); set(26, 0.12, 0.4, 0.05);
  set(27, -0.12, 0.8); set(28, 0.12, 0.8);
  return p;
}
const hide = (p: Landmark[], ids: number[]) => p.map((l, i) => (ids.includes(i) ? { ...l, visibility: 0 } : l));
const LEGS = [25, 26, 27, 28];

describe('scoreBeat', () => {
  it('identical full-body pose = 100, full mode, 8 joints', () => {
    const r = scoreBeat(pose(), pose());
    expect(r.score).toBeCloseTo(100);
    expect(r.mode).toBe('full');
    expect(r.jointsUsed).toBe(8);
  });
  it('legs hidden in player -> upper mode, still 100 on identical upper body', () => {
    const r = scoreBeat(hide(pose(), LEGS), pose());
    expect(r.mode).toBe('upper');
    expect(r.score).toBeCloseTo(100);
    expect(r.jointsUsed).toBe(4);
  });
  it('legs hidden in reference only -> upper mode too', () => {
    expect(scoreBeat(pose(), hide(pose(), LEGS)).mode).toBe('upper');
  });
  it('very different arms score low', () => {
    const r = scoreBeat(pose(0.5), pose(0));
    expect(r.score).toBeLessThan(60);
  });
  it('score is within 0..100', () => {
    const r = scoreBeat(pose(0.3), pose(-0.3));
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
  it('too few joints visible -> 0, no crash', () => {
    const r = scoreBeat(hide(pose(), [11, 12, 13, 14, ...LEGS]), pose());
    expect(r.score).toBe(0);
  });
  it('missing / empty / short input -> 0, no crash', () => {
    expect(scoreBeat([], pose()).score).toBe(0);
    expect(scoreBeat(null, pose()).score).toBe(0);
    expect(scoreBeat(pose(), undefined).score).toBe(0);
    expect(scoreBeat(pose().slice(0, 5), pose()).score).toBe(0);
  });
  it('NaN landmarks do not throw', () => {
    const p = pose(); p[13] = { x: NaN, y: NaN, z: NaN, visibility: 1 };
    expect(() => scoreBeat(p, pose())).not.toThrow();
  });
});

describe('detectBodyMode', () => {
  it('full body -> full', () => expect(detectBodyMode(pose())).toBe('full'));
  it('legs hidden -> upper (close-up)', () => expect(detectBodyMode(hide(pose(), LEGS))).toBe('upper'));
  it('legs off the bottom of the image -> upper when inImage', () => {
    const p = pose().map((l, i) => (LEGS.includes(i) ? { ...l, x: 0.5, y: 1.2 } : { ...l, x: 0.5, y: 0.5 }));
    expect(detectBodyMode(p, 0.5, true)).toBe('upper');
    expect(detectBodyMode(p, 0.5, false)).toBe('full');
  });
  it('no shoulders / empty / short -> null', () => {
    expect(detectBodyMode(hide(pose(), [11, 12]))).toBeNull();
    expect(detectBodyMode([])).toBeNull();
    expect(detectBodyMode(null)).toBeNull();
    expect(detectBodyMode(pose().slice(0, 10))).toBeNull();
  });
});
