import { describe, it, expect } from 'vitest'
import { cleanName, isSavedDance, packPose } from '../dance'

describe('saved dances', () => {
  it('cleans and checks names', () => {
    expect(cleanName('  Kano   Bounce ')).toBe('Kano Bounce')
    expect([cleanName('ab'), cleanName('x'.repeat(31)), cleanName('shit step')]).toEqual([null, null, null])
  })
  it('rounds poses', () => expect(packPose([{ x: 0.12345, y: 1, z: 0, visibility: 0.9999 }])[0]).toEqual({ x: 0.123, y: 1, z: 0, visibility: 1 }))
  it('rejects broken data', () => expect(isSavedDance({ v: 1, id: 'a', name: 'b', keyframes: [] })).toBe(false))
})
