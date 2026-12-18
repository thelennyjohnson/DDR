/** Pure beat helpers for UI pulsing (no DOM). */

/** Phase within the current beat, 0 (on the beat) .. <1. Non-finite/negative time -> 0. */
export function beatPhase(timeSec: number, bpm: number): number {
  if (!Number.isFinite(timeSec) || !Number.isFinite(bpm) || bpm <= 0 || timeSec < 0) return 0
  const beats = timeSec * (bpm / 60)
  return beats - Math.floor(beats)
}

/** Pulse strength 1 on the beat, decaying to 0 (exponential). `decay` ~ 4-8; higher = snappier. */
export function beatPulse(timeSec: number, bpm: number, decay = 5): number {
  return Math.exp(-decay * beatPhase(timeSec, bpm))
}
