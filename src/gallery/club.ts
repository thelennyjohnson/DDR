import { BPM, poseAt } from './pose'
import { drawAvatar, LOOKS } from './avatar'

export interface Dance {
  online?: boolean; loading?: boolean; published?: boolean
  frames?: { beat: number; landmarks: { x: number; y: number; z: number }[] }[]
  id: string; name: string; author: string
  look: number; hue: number; mirror: boolean; offset: number
  challenged: number; shared: number; age: number
}

const BONES: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]]

/** Draws one frame: club room + dancing character (+ skeleton inset showing what players copy). */
import { clubBackground } from './clubgl'

export function renderStage(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, d: Dance, inset = false) {
  const beat = t * BPM / 60 + d.offset
  const pulse = Math.exp(-(beat % 1) * 4.5)
  const hue = d.hue
  const tall = H / W > 1.3
  const y0 = H * (tall ? 0.5 : 0.56)
  const floorY = H * (tall ? 0.73 : 0.83)
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1

  let g: CanvasGradient
  const bg = clubBackground(W, H, t, beat, pulse, hue, y0 / H)
  if (bg) ctx.drawImage(bg, 0, 0, W, H)   // WebGL club: wall, equaliser, floor, beams, mirror ball
  else {
  // back wall
  g = ctx.createLinearGradient(0, 0, 0, y0)
  g.addColorStop(0, `hsl(${hue},70%,5%)`); g.addColorStop(1, `hsl(${hue + 40},80%,14%)`)
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, y0)

  // LED wall equaliser
  const lx = W * 0.1, lw = W * 0.8, ly = H * 0.17, lh = y0 - ly - H * 0.04
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.roundRect(lx, ly, lw, lh, 8); ctx.fill()
  const n = 22, bw = lw / n
  for (let i = 0; i < n; i++) {
    const a = 0.5 + 0.5 * Math.sin(t * (2 + (i % 5) * 0.45) + i * 1.7)
    const h = Math.min(lh, lh * (0.12 + 0.82 * a) * (0.75 + 0.35 * pulse))
    ctx.fillStyle = `hsla(${hue + i * 9 + t * 25},100%,60%,0.6)`
    ctx.fillRect(lx + i * bw + 1.5, ly + lh - h, bw - 3, h)
  }


  // floor
  g = ctx.createLinearGradient(0, y0, 0, H)
  g.addColorStop(0, `hsl(${hue + 20},60%,8%)`); g.addColorStop(1, '#05010a')
  ctx.fillStyle = g; ctx.fillRect(0, y0, W, H - y0)
  ctx.globalCompositeOperation = 'lighter'
  const rows = 9, cols = 8
  for (let r = 0; r < rows; r++) {
    const va = Math.pow(r / rows, 1.6), vb = Math.pow((r + 1) / rows, 1.6)
    const ya = y0 + (H - y0) * va, yb = y0 + (H - y0) * vb
    const wa = W * (0.6 + 2.4 * va), wb = W * (0.6 + 2.4 * vb)
    for (let c = 0; c < cols; c++) {
      const lit = (r + c + Math.floor(beat)) % 4 === 0
      ctx.fillStyle = `hsla(${hue + (r * 20 + c * 25) % 120},100%,55%,${lit ? 0.18 + 0.5 * pulse : 0.05})`
      ctx.beginPath()
      ctx.moveTo(W / 2 + (c / cols - 0.5) * wa + 1, ya); ctx.lineTo(W / 2 + ((c + 1) / cols - 0.5) * wa - 1, ya)
      ctx.lineTo(W / 2 + ((c + 1) / cols - 0.5) * wb - 1, yb - 1); ctx.lineTo(W / 2 + (c / cols - 0.5) * wb + 1, yb - 1)
      ctx.closePath(); ctx.fill()
    }
  }

  // light beams
  for (let i = 0; i < 5; i++) {
    const bx = W * (0.12 + 0.19 * i)
    const ang = Math.PI / 2 + Math.sin(t * 0.8 + i * 1.3) * 0.55
    const L = H * 1.15, sp = 0.1
    const gx = bx + Math.cos(ang) * L * 0.6, gy = Math.sin(ang) * L * 0.6
    g = ctx.createLinearGradient(bx, 0, gx, gy)
    g.addColorStop(0, `hsla(${hue + i * 55},100%,65%,${0.38 * (0.7 + 0.6 * pulse)})`); g.addColorStop(1, `hsla(${hue + i * 55},100%,65%,0)`)
    ctx.fillStyle = g
    ctx.beginPath(); ctx.moveTo(bx, 0)
    ctx.lineTo(bx + Math.cos(ang - sp) * L, Math.sin(ang - sp) * L); ctx.lineTo(bx + Math.cos(ang + sp) * L, Math.sin(ang + sp) * L)
    ctx.closePath(); ctx.fill()
  }

  // disco ball + sparkles
  const bcx = W / 2, bcy = H * 0.085, br = H * 0.045
  ctx.globalCompositeOperation = 'source-over'
  ctx.strokeStyle = '#8a8aa0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bcx, 0); ctx.lineTo(bcx, bcy - br); ctx.stroke()
  g = ctx.createRadialGradient(bcx - br * 0.3, bcy - br * 0.3, br * 0.1, bcx, bcy, br)
  g.addColorStop(0, '#fff'); g.addColorStop(1, '#6a6a86')
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bcx, bcy, br, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = 'rgba(20,20,40,0.35)'; ctx.lineWidth = 1
  for (let m = 0; m < 4; m++) { ctx.beginPath(); ctx.ellipse(bcx, bcy, br * Math.abs(Math.cos(t * 0.9 + m * Math.PI / 4)), br, 0, 0, Math.PI * 2); ctx.stroke() }
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 22; i++) {
    const x = (((i * 0.137 + t * 0.03 * (i % 3 + 1)) % 1) + 1) % 1 * W
    const y = (0.04 + ((i * 0.291) % 1) * 0.5) * H
    ctx.fillStyle = `hsla(${hue + i * 30},100%,75%,${0.35 + 0.5 * Math.abs(Math.sin(t * 3 + i))})`
    ctx.fillRect(x, y, 2.5, 2.5)
  }
  ctx.globalCompositeOperation = 'source-over'

  }

  // speaker stacks
  for (const side of [0, 1]) {
    const sx = side ? W * 0.82 : W * 0.03, top = y0 - H * 0.17, sw = W * 0.15, sh = H * 0.27
    ctx.fillStyle = '#0a0a12'; ctx.strokeStyle = `hsla(${hue},100%,60%,0.5)`; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.roundRect(sx, top, sw, sh, 6); ctx.fill(); ctx.stroke()
    for (const fy of [0.3, 0.72]) {
      ctx.beginPath(); ctx.arc(sx + sw / 2, top + sh * fy, H * 0.038 * (1 + 0.14 * pulse), 0, Math.PI * 2)
      ctx.fillStyle = '#15151f'; ctx.fill(); ctx.stroke()
    }
  }

  // dancer: shadow, reflection, character
  const look = LOOKS[d.look % LOOKS.length]
  const s = Math.min(H * 0.2, W * 0.29), oy = floorY - s * 1.1
  const pose = poseAt(beat, d.mirror, d.frames)
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(W / 2, floorY + 4, W * 0.2, H * 0.018, 0, 0, Math.PI * 2); ctx.fill()
  ctx.save()
  ctx.beginPath(); ctx.rect(0, floorY, W, H - floorY); ctx.clip()
  ctx.translate(0, floorY * 2); ctx.scale(1, -1); ctx.globalAlpha = 0.16
  drawAvatar(ctx, pose, look, W / 2, oy, s, pulse, t)
  ctx.restore()
  ctx.save()
  ctx.translate(W / 2, floorY); ctx.scale(1 - 0.015 * pulse, 1 + 0.03 * pulse); ctx.translate(-W / 2, -floorY)
  drawAvatar(ctx, pose, look, W / 2, oy, s, pulse, t)
  ctx.restore()

  // haze glow
  ctx.globalCompositeOperation = 'lighter'
  g = ctx.createRadialGradient(W / 2, floorY, 0, W / 2, floorY, W * 0.55)
  g.addColorStop(0, `hsla(${hue + 20},100%,60%,${0.22 * (0.6 + 0.4 * pulse)})`); g.addColorStop(1, 'hsla(0,0%,0%,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  ctx.globalCompositeOperation = 'source-over'

  // crowd silhouettes
  for (let i = 0; i < 8; i++) {
    const cx = W * (0.06 + i * 0.125), r = H * 0.042
    const bob = Math.sin(beat * Math.PI + i) * H * 0.008
    const cy = H * (0.95 + (i % 2) * 0.02) + bob
    ctx.fillStyle = '#07010d'; ctx.strokeStyle = `hsla(${hue + i * 25},100%,60%,0.55)`; ctx.lineWidth = 1.5
    ctx.lineCap = 'round'
    for (const sd of [-1, 1]) {
      ctx.lineWidth = r * 0.55; ctx.strokeStyle = '#07010d'
      ctx.beginPath(); ctx.moveTo(cx + sd * r * 1.2, cy + r * 1.3); ctx.lineTo(cx + sd * r * (1.7 + 0.5 * Math.sin(t * 4 + i * sd)), cy - r * 1.1); ctx.stroke()
    }
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 2.2, r * 1.9, r * 1.5, 0, 0, Math.PI * 2); ctx.fill()
    ctx.lineWidth = 1.5; ctx.strokeStyle = `hsla(${hue + i * 25},100%,60%,0.55)`
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke()
  }

  // vignette
  g = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.3, W / 2, H * 0.5, H * 0.85)
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)

  // skeleton inset: what the player will actually copy in the game
  if (inset) {
    const pw = W * 0.28, ph = pw * 1.6, px = W * 0.035, py = H * 0.22
    ctx.fillStyle = 'rgba(6,0,16,0.75)'; ctx.strokeStyle = 'rgba(255,43,214,0.8)'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 10); ctx.fill(); ctx.stroke()
    ctx.fillStyle = '#ff2bd6'; ctx.font = `800 ${pw * 0.085}px system-ui, sans-serif`; ctx.textAlign = 'center'
    ctx.fillText('YOU COPY THIS', px + pw / 2, py + pw * 0.14)
    const sc = ph * 0.62 / 3, cx = px + pw / 2, cy = py + ph * 0.58
    const q = (i: number) => ({ x: cx + pose[i].x * sc, y: cy + pose[i].y * sc })
    ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.shadowColor = '#ff2bd6'; ctx.shadowBlur = 8
    for (const [a, b] of BONES) { const A = q(a), B = q(b); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke() }
    const h = q(0); ctx.fillStyle = '#ff2bd6'; ctx.beginPath(); ctx.arc(h.x, h.y, 4, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}
