import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseChoreography, scoreBeat } from '../index';

// A4 sanity: with the bundled dance, copying the ghost scores ~100; standing still scores clearly lower.
describe('scoreBeat on bundled choreography', () => {
  const c = parseChoreography(JSON.parse(readFileSync('src/data/choreography.json', 'utf8')));
  const frames = c.keyframes.map(k => k.landmarks!).filter(Boolean);
  it('copying = 100, standing still is much lower on average', () => {
    const still = frames[0];
    const copy = frames.map(f => scoreBeat(f, f).score);
    const idle = frames.map(f => scoreBeat(still, f).score);
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    
    expect(avg(copy)).toBeGreaterThan(99);
    expect(avg(idle)).toBeLessThan(avg(copy) - 15);
  });
});
