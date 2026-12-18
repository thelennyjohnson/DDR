import { describe, it, expect } from 'vitest'
import { calloutFor, gradeFor } from '../callout'

describe('callouts', () => {
  it('grades a beat', () => expect([95, 80, 70, 69].map(gradeFor)).toEqual(['PERFECT', 'GREAT', 'GOOD', null]))
  it('celebrates every 5th combo first', () => expect(calloutFor(8, 5, 90)).toEqual(['5X', 'COMBO!']))
  it('encourages every 8th beat', () => expect(calloutFor(8, 0, 40)).toEqual(['KEEP', 'GOING!']))
  it('stays quiet in between', () => expect(calloutFor(3, 2, 90)).toBeNull())
})
