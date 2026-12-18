/** Words that pop up while dancing. Two entries = two stacked lines. */
export type Callout = readonly [string, string]

/** Label under the points for one beat; null when the beat is too weak to celebrate. */
export function gradeFor(score: number): 'PERFECT' | 'GREAT' | 'GOOD' | null {
  return score >= 90 ? 'PERFECT' : score >= 80 ? 'GREAT' : score >= 70 ? 'GOOD' : null
}

/** A big callout on every 5th combo, otherwise every 8th beat; null in between. */
export function calloutFor(beats: number, combo: number, score: number): Callout | null {
  if (combo > 0 && combo % 5 === 0) return [`${combo}X`, 'COMBO!']
  if (beats === 0 || beats % 8 !== 0) return null
  return score >= 70 ? ['ON', 'FIRE!'] : ['KEEP', 'GOING!']
}
