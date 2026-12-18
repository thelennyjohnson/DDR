/** Plan (docs/DANCE_FORMAT.md): plays + 3*challenges + 5*reshares + 2*likes, decayed by age so new dances can rise. */
export interface Counts { plays?: number; challenges?: number; reshares?: number; likes?: number }
export function popularity(c: Counts, ageDays: number): number {
  const raw = (c.plays ?? 0) + 3 * (c.challenges ?? 0) + 5 * (c.reshares ?? 0) + 2 * (c.likes ?? 0)
  return raw / (1 + Math.max(0, ageDays) / 30)
}
