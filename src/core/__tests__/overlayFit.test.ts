import { describe, it, expect } from 'vitest'
import { fitOverlay } from '../overlayFit'

const w = [{ x: 0.2, y: 0, z: 0 }, { x: -0.2, y: 0, z: 0 }] as const
const px = [{ x: 100, y: 300 }, { x: 300, y: 300 }] as const

describe('fitOverlay', () => {
  it('centres on the shoulders at the player size', () => expect(fitOverlay(null, px, w)).toEqual({ x: 200, y: 300, scale: 500 }))
  it('eases towards a new position', () => expect(fitOverlay({ x: 100, y: 300, scale: 500 }, px, w, 0.5)!.x).toBe(150))
  it('keeps the last fit when side-on', () => {
    const prev = { x: 1, y: 2, scale: 3 }
    expect(fitOverlay(prev, px, [{ x: 0, y: 0, z: 0.2 }, { x: 0, y: 0, z: -0.2 }])).toBe(prev)
  })
})
