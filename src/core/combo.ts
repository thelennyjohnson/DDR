/** Consecutive good beats. A beat scoring GOOD or more extends the combo; anything else resets it. */
export const COMBO_GOOD = 70
export function nextCombo(combo: number, beatScore: number): number {
  return beatScore >= COMBO_GOOD ? combo + 1 : 0
}
