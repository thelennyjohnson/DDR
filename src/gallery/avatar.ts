import type { P } from './pose'

export interface Look {
  name: string
  skin: string; hair: string; top: string; topDark: string; pants: string
  style: 'puffs' | 'spiky' | 'curls' | 'bob'
  acc: 'shades' | 'phones' | 'chain' | 'sparkle'
}

// Original cartoon characters (not Bitmoji): four club-ready dancers.
export const LOOKS: Look[] = [
  { name: 'Zuri', skin: '#8d5a3b', hair: '#2a1160', top: '#ff3dbb', topDark: '#c21d8a', pants: '#2a2a5e', style: 'puffs', acc: 'shades' },
  { name: 'Kai', skin: '#f0c8a0', hair: '#16161f', top: '#ffd21f', topDark: '#c9a000', pants: '#1b1b2f', style: 'spiky', acc: 'phones' },
  { name: 'Mo', skin: '#5b3a29', hair: '#0e0e0e', top: '#22e0ff', topDark: '#0aa0c0', pants: '#3a1a6e', style: 'curls', acc: 'chain' },
  { name: 'Bea', skin: '#ffd9c2', hair: '#2d6bff', top: '#3dff8a', topDark: '#16b85a', pants: '#222233', style: 'bob', acc: 'sparkle' },
]

type V = { x: number; y: number }
const OUT = '#16062a'
const mid = (a: V, b: V): V => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Front-facing avatar driven by 33 pose landmarks. (ox, oy) = hip centre in px, s = px per pose unit. */
export function drawAvatar(ctx: CanvasRenderingContext2D, pose: P[], L: Look, ox: number, oy: number, s: number, pulse: number, t: number) {
  if (pose.length < 33) return
  const XK = 1.5 // stylised: wider stance and shoulders
  const p = (i: number): V => ({ x: ox - pose[i].x * s * XK, y: oy + pose[i].y * s })
  ctx.save()
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  const line = (a: V, b: V, w: number, c: string) => {
    ctx.strokeStyle = c; ctx.lineWidth = w
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
  }
  const group = (segs: [V, V, number][], c: string) => {
    for (const [a, b, w] of segs) line(a, b, w + s * 0.07, OUT)
    for (const [a, b, w] of segs) line(a, b, w, c)
  }
  const blob = (v: V, rx: number, ry: number, c: string) => {
    ctx.fillStyle = c; ctx.strokeStyle = OUT; ctx.lineWidth = s * 0.035
    ctx.beginPath(); ctx.ellipse(v.x, v.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  }

  const shM = mid(p(11), p(12)), hipM = mid(p(23), p(24))
  const lw = s * 0.21, aw = s * 0.15

  // legs + sneakers
  group([[p(23), p(25), lw], [p(25), p(27), lw * 0.95], [p(24), p(26), lw], [p(26), p(28), lw * 0.95]], L.pants)
  for (const i of [27, 28]) { const a = p(i); blob({ x: a.x, y: a.y + s * 0.07 }, s * 0.15, s * 0.075, '#fff') }

  // torso
  const hemM = { x: hipM.x, y: hipM.y - s * 0.12 }
  group([[shM, hemM, s * 0.44], [p(11), p(12), s * 0.22]], L.top)
  const chest = mid(shM, hemM)
  blob({ x: chest.x, y: chest.y }, s * 0.09, s * 0.09, L.topDark)
  ctx.strokeStyle = L.topDark; ctx.lineWidth = s * 0.05
  ctx.beginPath(); ctx.arc(shM.x, shM.y, s * 0.12, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke()
  if (L.acc === 'chain') {
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = s * 0.035
    ctx.beginPath(); ctx.arc(shM.x, shM.y - s * 0.02, s * 0.2, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke()
    blob({ x: shM.x, y: shM.y + s * 0.2 }, s * 0.05, s * 0.05, '#ffd34d')
  }

  // arms + hands
  group([[p(11), p(13), aw], [p(13), p(15), aw * 0.95], [p(12), p(14), aw], [p(14), p(16), aw * 0.95]], L.top)
  for (const i of [15, 16]) { const h = p(i); blob(h, s * 0.085, s * 0.085, L.skin) }

  // neck
  const nose = p(0)
  const hb = pulse * s * 0.03
  const H: V = { x: nose.x, y: nose.y - s * 0.07 + hb }
  line(shM, H, s * 0.14, L.skin)

  // head (rotated by half the shoulder tilt)
  const R = s * 0.37
  const sdx = p(11).x - p(12).x
  const tilt = Math.abs(sdx) < s * 0.25 ? 0 : Math.max(-0.3, Math.min(0.3, Math.atan2(p(11).y - p(12).y, sdx) * 0.5))
  ctx.translate(H.x, H.y); ctx.rotate(tilt)
  ctx.lineWidth = s * 0.04; ctx.strokeStyle = OUT

  // hair (back layer)
  ctx.fillStyle = L.hair
  const circ = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
  if (L.style === 'puffs') { circ(-0.78 * R, -0.8 * R, 0.5 * R); circ(0.78 * R, -0.8 * R, 0.5 * R) }
  if (L.style === 'spiky') {
    for (let k = -2; k <= 2; k++) {
      const a = -Math.PI / 2 + k * 0.4
      ctx.beginPath()
      ctx.moveTo(Math.cos(a - 0.2) * R, Math.sin(a - 0.2) * R)
      ctx.lineTo(Math.cos(a) * R * 1.6, Math.sin(a) * R * 1.6)
      ctx.lineTo(Math.cos(a + 0.2) * R, Math.sin(a + 0.2) * R)
      ctx.closePath(); ctx.fill(); ctx.stroke()
    }
  }
  if (L.style === 'curls') for (let k = 0; k < 7; k++) { const a = Math.PI + k * (Math.PI / 6); circ(Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02, 0.3 * R) }
  if (L.style === 'bob') { ctx.beginPath(); ctx.ellipse(0, 0.12 * R, 1.14 * R, 1.12 * R, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }

  // ears + face
  ctx.fillStyle = L.skin
  circ(-R, 0.08 * R, 0.17 * R); circ(R, 0.08 * R, 0.17 * R)
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = L.skin; ctx.fill(); ctx.stroke()
  ctx.fillStyle = 'rgba(255,90,140,0.35)'
  ctx.beginPath(); ctx.arc(-0.62 * R, 0.38 * R, 0.13 * R, 0, Math.PI * 2); ctx.arc(0.62 * R, 0.38 * R, 0.13 * R, 0, Math.PI * 2); ctx.fill()

  if (L.acc === 'shades') {
    ctx.fillStyle = '#0a0a18'; ctx.strokeStyle = '#ff6bd6'; ctx.lineWidth = R * 0.05
    for (const sx of [-0.78, 0.06]) { ctx.beginPath(); ctx.roundRect(sx * R, -0.17 * R, 0.72 * R, 0.4 * R, 0.12 * R); ctx.fill(); ctx.stroke() }
    ctx.beginPath(); ctx.moveTo(-0.06 * R, -0.02 * R); ctx.lineTo(0.06 * R, -0.02 * R); ctx.stroke()
  } else {
    const blink = (t % 3.4) < 0.11
    for (const sx of [-1, 1]) {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = OUT; ctx.lineWidth = R * 0.04
      ctx.beginPath(); ctx.ellipse(sx * 0.38 * R, 0.04 * R, 0.2 * R, blink ? 0.03 * R : 0.25 * R, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      if (!blink) {
        ctx.fillStyle = '#120a1e'; ctx.beginPath(); ctx.arc(sx * 0.38 * R, 0.07 * R, 0.12 * R, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx * 0.38 * R + 0.04 * R, 0.02 * R, 0.04 * R, 0, Math.PI * 2); ctx.fill()
      }
    }
    ctx.strokeStyle = L.hair; ctx.lineWidth = R * 0.07
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 0.38 * R, -0.12 * R - pulse * 0.05 * R, 0.2 * R, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke() }
  }

  // mouth: opens on the beat
  if (pulse > 0.3) {
    ctx.fillStyle = '#3b0b24'; ctx.strokeStyle = OUT; ctx.lineWidth = R * 0.04
    ctx.beginPath(); ctx.ellipse(0, 0.5 * R, 0.25 * R, (0.07 + 0.17 * pulse) * R, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.fillStyle = '#ff6f9a'; ctx.beginPath(); ctx.ellipse(0, 0.56 * R, 0.13 * R, 0.06 * R, 0, 0, Math.PI * 2); ctx.fill()
  } else {
    ctx.strokeStyle = '#3b0b24'; ctx.lineWidth = R * 0.07
    ctx.beginPath(); ctx.arc(0, 0.28 * R, 0.3 * R, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke()
  }

  // hair (front fringe)
  ctx.fillStyle = L.hair; ctx.strokeStyle = OUT; ctx.lineWidth = s * 0.035
  ctx.beginPath(); ctx.arc(0, 0, R * 1.03, Math.PI, Math.PI * 2)
  ctx.bezierCurveTo(R * 0.55, -R * 0.2, R * 0.2, -R * 0.62, -R * 0.1, -R * 0.5)
  ctx.bezierCurveTo(-R * 0.5, -R * 0.38, -R * 0.85, -R * 0.1, -R * 1.03, 0)
  ctx.closePath(); ctx.fill(); ctx.stroke()

  if (L.acc === 'phones') {
    ctx.strokeStyle = '#1d1d2b'; ctx.lineWidth = R * 0.14
    ctx.beginPath(); ctx.arc(0, -0.05 * R, 1.1 * R, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke()
    ctx.fillStyle = '#1d1d2b'; ctx.strokeStyle = '#2bd9ff'; ctx.lineWidth = R * 0.05
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 1.1 * R, 0.1 * R, 0.2 * R, 0.34 * R, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
  }
  if (L.acc === 'sparkle') {
    ctx.fillStyle = '#fff'; ctx.beginPath()
    const cx = -0.66 * R, cy = 0.28 * R, r = 0.16 * R
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? r * 0.35 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) }
    ctx.closePath(); ctx.fill()
  }
  ctx.restore()
}
