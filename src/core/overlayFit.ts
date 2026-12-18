/** Places the reference skeleton on top of the player: same shoulder centre, same body size. */
export interface Fit { x: number; y: number; scale: number }
type Pt = { x: number; y: number }

/**
 * playerPx: the player's two shoulders on the canvas. playerWorld: the same shoulders in metres.
 * Dividing by the flat (x,y) world width keeps the size steady when the player turns.
 * Returns the previous fit when the shoulders are unusable (side-on or coincident).
 */
export function fitOverlay(prev: Fit | null, playerPx: readonly [Pt, Pt], playerWorld: readonly [Pt & { z: number }, Pt & { z: number }], ease = 0.3): Fit | null {
  const [a, b] = playerPx, [u, v] = playerWorld
  const px = Math.hypot(a.x - b.x, a.y - b.y)
  const flat = Math.hypot(u.x - v.x, u.y - v.y)
  const solid = Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z)
  if (!(px > 1) || !(flat > 0.05) || flat < solid * 0.4) return prev
  const next = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, scale: px / flat }
  if (!prev) return next
  const mix = (p: number, n: number) => p + (n - p) * ease
  return { x: mix(prev.x, next.x), y: mix(prev.y, next.y), scale: mix(prev.scale, next.scale) }
}
