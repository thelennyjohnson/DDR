import { describe, it, expect } from 'vitest'
import { encodeDance, decodeDance } from '../danceCodec'
import { checkPublish } from '../publish'

const pt = { x: 0.1234, y: -0.5, z: 0.02, visibility: 1 }
const frames = Array.from({ length: 4 }, (_, i) => ({ beat: i * 0.5, landmarks: Array.from({ length: 33 }, () => pt) }))

describe('dance file', () => {
  it('round trips to 3 decimals', () => {
    const back = decodeDance(encodeDance(frames))!
    expect(back).toHaveLength(4)
    expect(back[1].beat).toBe(0.5)
    expect(back[2].landmarks[5].x).toBeCloseTo(0.123, 3)
  })
  it('is small', () => expect(encodeDance(frames).length).toBeLessThan(1200))
  it('rejects junk', () => expect(decodeDance('AAAA')).toBeNull())
})

describe('checkPublish', () => {
  const data = encodeDance(frames)
  it('accepts a good dance', () => expect(checkPublish({ name: ' Kano Bounce ', data, bpm: 127 })).toMatchObject({ ok: true, name: 'Kano Bounce', frames: 4 }))
  it('rejects bad names', () => expect(checkPublish({ name: 'x', data })).toEqual({ ok: false, error: 'bad_name' }))
  it('rejects huge or broken data', () => {
    expect(checkPublish({ name: 'Nice name', data: 'A'.repeat(70000) })).toEqual({ ok: false, error: 'too_big' })
    expect(checkPublish({ name: 'Nice name', data: 'AAAA' })).toEqual({ ok: false, error: 'bad_dance' })
  })
})
