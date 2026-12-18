/** A dance the player recorded: movement numbers and a name only, never video. */
export interface DancePoint { x: number; y: number; z: number; visibility: number }
export interface DanceFrame { beat: number; landmarks: DancePoint[] }
export interface SavedDance { v: 1; remoteId?: string; id: string; name: string; bpm: number; createdAt: number; keyframes: DanceFrame[] }

const BLOCKED = /fuck|shit|bitch|cunt|nigg|fagg|rape|porn|nazi/i

/** Trimmed name of 3 to 30 characters, or null when it is too short, too long or blocked. */
export function cleanName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim()
  return name.length >= 3 && name.length <= 30 && !BLOCKED.test(name) ? name : null
}

const r = (n: number) => Math.round(n * 1000) / 1000
export const packPose = (p: readonly DancePoint[]): DancePoint[] =>
  p.map(q => ({ x: r(q.x), y: r(q.y), z: r(q.z), visibility: r(q.visibility ?? 1) }))

export function isSavedDance(d: unknown): d is SavedDance {
  const x = d as SavedDance
  return !!x && x.v === 1 && typeof x.id === 'string' && typeof x.name === 'string' &&
    Array.isArray(x.keyframes) && x.keyframes.length > 1 && x.keyframes.every(k => k.landmarks?.length >= 33)
}
