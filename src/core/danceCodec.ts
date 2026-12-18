import type { DanceFrame } from './dance'

/** Compact dance file: per frame a beat (1/100) and 33 points x,y,z in millimetres as Int16. About 200 bytes a frame. */
const POINTS = 33
const FRAME_BYTES = 2 + POINTS * 3 * 2

export function encodeDance(frames: readonly DanceFrame[]): string {
  const buf = new DataView(new ArrayBuffer(2 + frames.length * FRAME_BYTES))
  buf.setUint16(0, frames.length)
  frames.forEach((f, i) => {
    let o = 2 + i * FRAME_BYTES
    buf.setUint16(o, Math.min(65535, Math.max(0, Math.round(f.beat * 100)))); o += 2
    for (let p = 0; p < POINTS; p++) for (const k of ['x', 'y', 'z'] as const) {
      buf.setInt16(o, Math.max(-32767, Math.min(32767, Math.round((f.landmarks[p]?.[k] ?? 0) * 1000)))); o += 2
    }
  })
  const bytes = new Uint8Array(buf.buffer)
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(s)
}

/** Null when the text is not a valid dance file. */
export function decodeDance(text: string): DanceFrame[] | null {
  try {
    const raw = atob(text)
    const bytes = Uint8Array.from(raw, c => c.charCodeAt(0))
    const buf = new DataView(bytes.buffer)
    const n = buf.getUint16(0)
    if (n < 2 || bytes.length !== 2 + n * FRAME_BYTES) return null
    return Array.from({ length: n }, (_, i) => {
      let o = 2 + i * FRAME_BYTES
      const beat = buf.getUint16(o) / 100; o += 2
      const landmarks = Array.from({ length: POINTS }, () => {
        const q = { x: buf.getInt16(o) / 1000, y: buf.getInt16(o + 2) / 1000, z: buf.getInt16(o + 4) / 1000, visibility: 1 }
        o += 6; return q
      })
      return { beat, landmarks }
    })
  } catch { return null }
}
