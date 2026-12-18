import { describe, expect, it } from 'vitest'
import { beatPhase, beatPulse } from '../beatPulse'
describe('beatPulse', () => {
  it('phase is 0 on a beat and 0.5 halfway (120 bpm = 0.5s/beat)', () => {
    expect(beatPhase(0, 120)).toBeCloseTo(0)
    expect(beatPhase(0.5, 120)).toBeCloseTo(0)
    expect(beatPhase(0.25, 120)).toBeCloseTo(0.5)
  })
  it('pulse is 1 on the beat and decays', () => {
    expect(beatPulse(1, 120)).toBeCloseTo(1)
    expect(beatPulse(1.25, 120)).toBeLessThan(0.1)
    expect(beatPulse(1.25, 120)).toBeGreaterThan(0)
  })
  it('bad input -> 0 phase', () => {
    expect(beatPhase(NaN, 120)).toBe(0)
    expect(beatPhase(1, 0)).toBe(0)
    expect(beatPhase(-1, 120)).toBe(0)
    expect(beatPhase(1, Infinity)).toBe(0)
  })
})
