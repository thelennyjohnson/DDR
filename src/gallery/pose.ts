import choreoUrl from '../data/choreography.json?url'

export type P = { x: number; y: number; z: number }
export const BPM = 127

let kfs: { beat: number; lm: P[] }[] = []
let loop = 128

export async function loadPoses(): Promise<void> {
  const res = await fetch(choreoUrl)
  const d = await res.json()
  kfs = (d.keyframes as { beat: number; landmarks?: P[] }[])
    .filter(k => Array.isArray(k.landmarks) && k.landmarks.length >= 33)
    .map(k => ({ beat: k.beat, lm: k.landmarks as P[] }))
  const gap = kfs.length > 1 ? kfs[1].beat - kfs[0].beat : 4
  loop = kfs[kfs.length - 1].beat + gap
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/** Pose at a (fractional) beat. Loops seamlessly: last keyframe eases back into the first. */
export function poseAt(beat: number, mirror = false, own?: { beat: number; landmarks: P[] }[]): P[] {
  // a player's own recording replaces the built-in choreography
  const frames = own ? own.map(k => ({ beat: k.beat, lm: k.landmarks })) : kfs
  const span = own ? frames[frames.length - 1].beat + 0.5 : loop
  const n = kfs.length
  if (!n) return []
  const b = ((beat % span) + span) % span
  let i = 0
  for (let j = 0; j < n; j++) if (frames[j].beat <= b) i = j
  const a = frames[i], c = frames[(i + 1) % n]
  const endBeat = i + 1 < n ? frames[i + 1].beat : span
  const t = smooth(Math.min(1, Math.max(0, (b - a.beat) / (endBeat - a.beat))))
  const m = mirror ? -1 : 1
  return a.lm.map((p, k) => {
    const q = c.lm[k] ?? p
    return { x: m * (p.x + (q.x - p.x) * t), y: p.y + (q.y - p.y) * t, z: 0 }
  })
}
