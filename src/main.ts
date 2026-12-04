import './style.css'
import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision'
import { parseChoreography } from './core'
import type { Choreography } from './core'

const BPM = 100
const SONG_URL = '/audio/song.mp3'
const BEAT_MS = 60_000 / BPM
const LEAD_MS = BEAT_MS
const CHOREO_URL = '/src/data/choreography.json'

function isMobile(): boolean {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
}

const MOBILE_MAX_W = 480, MOBILE_MAX_H = 640, MOBILE_THROTTLE = 66
let offCvs: OffscreenCanvas | HTMLCanvasElement | null = null
let offCtx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null

function mobileSource(v: HTMLVideoElement): OffscreenCanvas | HTMLCanvasElement {
  const s = Math.min(1, MOBILE_MAX_W / v.videoWidth, MOBILE_MAX_H / v.videoHeight)
  const w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s)
  if (!offCvs || offCvs.width !== w || offCvs.height !== h) {
    offCvs = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h })
    offCtx = offCvs.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D
  }
  offCtx!.drawImage(v, 0, 0, w, h)
  return offCvs
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <video id="bg-cam" playsinline muted autoplay></video>
  <div class="cam-vignette"></div>
  <div id="screen-tap" class="screen">
    <span class="tap-hint">Tap to enter</span>
  </div>
  <div id="screen-landing" class="screen hidden">
    <h1 class="landing-title">Dance Dance<br>Resurrection</h1>
    <div class="btn-group">
      <button id="btn-dance"   class="neon-btn neon-btn--pink" type="button">Dance Now</button>
      <button id="btn-gallery" class="neon-btn neon-btn--cyan" type="button">Dance Gallery</button>
    </div>
  </div>
  <div id="screen-frame" class="screen hidden">
    <p class="frame-hint">Stand back so your whole body fits in frame</p>
    <p class="frame-sub">Head, arms raised, and legs &mdash; nothing touching the edges</p>
    <p class="frame-status" id="frame-status">Loading&hellip;</p>
  </div>
  <div id="screen-wave" class="screen hidden">
    <p class="wave-hint">Wave to start!</p>
    <span class="wave-emoji">👋</span>
  </div>
  <div id="screen-countdown" class="screen hidden">
    <div class="countdown-num" id="countdown-num">3</div>
  </div>
  <div id="screen-game" class="screen hidden">
    <div class="score-hud">
      <span class="score-label">Score</span>
      <span class="score-val" id="score-val">0</span>
    </div>
  </div>
  <div id="screen-end" class="screen hidden">
    <p class="end-title">Your Score</p>
    <p class="end-score" id="end-score">0</p>
    <p class="end-label">points</p>
    <div class="btn-group" style="margin-top:8px">
      <button id="btn-challenge" class="neon-btn neon-btn--pink" type="button">Challenge a Friend</button>
      <button id="btn-replay"    class="neon-btn neon-btn--cyan" type="button">Play Again</button>
    </div>
  </div>
  <canvas id="stage"></canvas>
  <video  id="camera" playsinline muted autoplay></video>
  <p class="status-err" id="status-err"></p>
`

const bgCam        = document.querySelector<HTMLVideoElement>('#bg-cam')!
const scrTap       = document.querySelector<HTMLDivElement>('#screen-tap')!
const scrLanding   = document.querySelector<HTMLDivElement>('#screen-landing')!
const scrFrame     = document.querySelector<HTMLDivElement>('#screen-frame')!
const scrWave      = document.querySelector<HTMLDivElement>('#screen-wave')!
const scrCountdown = document.querySelector<HTMLDivElement>('#screen-countdown')!
const scrGame      = document.querySelector<HTMLDivElement>('#screen-game')!
const scrEnd       = document.querySelector<HTMLDivElement>('#screen-end')!
const frameStatus  = document.querySelector<HTMLParagraphElement>('#frame-status')!
const countdownNum = document.querySelector<HTMLDivElement>('#countdown-num')!
const scoreVal     = document.querySelector<HTMLSpanElement>('#score-val')!
const endScore     = document.querySelector<HTMLSpanElement>('#end-score')!
const statusErr    = document.querySelector<HTMLParagraphElement>('#status-err')!
const canvas       = document.querySelector<HTMLCanvasElement>('#stage')!
const ctx          = canvas.getContext('2d')!
const video        = document.querySelector<HTMLVideoElement>('#camera')!

function showErr(msg: string) { statusErr.textContent = msg; statusErr.style.display = 'block' }
function show(el: HTMLElement) { el.classList.remove('hidden') }
function hide(el: HTMLElement) { el.classList.add('hidden') }
function only(el: HTMLElement) {
  for (const sc of [scrTap,scrLanding,scrFrame,scrWave,scrCountdown,scrGame,scrEnd]) hide(sc)
  show(el)
}

const bgAudio = new Audio(SONG_URL)
bgAudio.loop = true
bgAudio.volume = 0.55
const gameAudio = new Audio(SONG_URL)
gameAudio.volume = 1

async function startBgCam() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: isMobile()
        ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 } }
        : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    })
    bgCam.srcObject = stream
    await bgCam.play()
    bgCam.classList.add('ready')
  } catch (_) {}
}

scrTap.addEventListener('click', async () => {
  bgAudio.play().catch(() => {})
  await startBgCam()
  only(scrLanding)
}, { once: true })

document.querySelector('#btn-dance')!.addEventListener('click', () => {
  bgAudio.pause()
  hide(scrLanding)
  startGame()
})
document.querySelector('#btn-gallery')!.addEventListener('click', () => {
  alert('Dance Gallery coming soon!')
})

let landmarker: PoseLandmarker | null = null

async function loadLandmarker(): Promise<boolean> {
  const delegates: Array<'GPU' | 'CPU'> = isMobile() ? ['GPU', 'CPU'] : ['GPU']
  for (const delegate of delegates) {
    try {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe')
      landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: '/models/pose_landmarker_lite.task', delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
      })
      return true
    } catch (err) {
      if (delegate === 'CPU') { console.error(err); showErr('Could not load pose model.'); return false }
      console.warn('delegate ' + delegate + ' failed, retrying with CPU', err)
    }
  }
  return false
}

async function startCamera(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: isMobile()
        ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 } }
        : { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } },
    })
    video.srcObject = stream
    await video.play()
    return true
  } catch (err) {
    const name = err instanceof DOMException ? err.name : ''
    showErr(name === 'NotAllowedError' || name === 'SecurityError'
      ? 'Camera access denied — allow it in settings and reload.'
      : 'No camera found on this device.')
    return false
  }
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1
  canvas.width  = Math.round(window.innerWidth  * dpr)
  canvas.height = Math.round(window.innerHeight * dpr)
}
resizeCanvas()
window.addEventListener('resize', resizeCanvas)

function coverTransform() {
  const cw = canvas.width, ch = canvas.height
  const scale = Math.max(cw / video.videoWidth, ch / video.videoHeight)
  const vw = video.videoWidth * scale, vh = video.videoHeight * scale
  const dx = (cw - vw) / 2, dy = (ch - vh) / 2
  return {
    toCanvas(p: NormalizedLandmark) {
      return { x: dx + (1 - p.x) * vw, y: dy + p.y * vh }
    },
  }
}

const BONES: ReadonlyArray<readonly [number, number]> = [
  [11,12],[11,23],[12,24],[23,24],
  [11,13],[13,15],[15,17],[15,19],[15,21],[17,19],
  [12,14],[14,16],[16,18],[16,20],[16,22],[18,20],
  [0,9],[9,10],
  [23,25],[25,27],[27,29],[27,31],[29,31],
  [24,26],[26,28],[28,30],[28,32],[30,32],
]

function drawVideoDimmed() {
  const cw = canvas.width, ch = canvas.height
  const scale = Math.max(cw / video.videoWidth, ch / video.videoHeight)
  const vw = video.videoWidth * scale, vh = video.videoHeight * scale
  ctx.save()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, cw, ch)
  ctx.translate(cw, 0); ctx.scale(-1, 1)
  ctx.drawImage(video, (cw - vw) / 2, (ch - vh) / 2, vw, vh)
  ctx.restore()
  ctx.fillStyle = 'rgba(0,0,0,0.42)'
  ctx.fillRect(0, 0, cw, ch)
}

function drawPlayerSkeleton(lm: NormalizedLandmark[]) {
  if (lm.length < 33) return
  const t = coverTransform()
  const pts = lm.map(p => t.toCanvas(p))
  const c = '#00e5ff'
  ctx.save()
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.shadowColor = c; ctx.shadowBlur = 18
  ctx.strokeStyle = 'rgba(0,229,255,0.35)'; ctx.lineWidth = 10
  for (const [a,b] of BONES) { ctx.beginPath(); ctx.moveTo(pts[a].x,pts[a].y); ctx.lineTo(pts[b].x,pts[b].y); ctx.stroke() }
  ctx.strokeStyle = c; ctx.lineWidth = 4
  for (const [a,b] of BONES) { ctx.beginPath(); ctx.moveTo(pts[a].x,pts[a].y); ctx.lineTo(pts[b].x,pts[b].y); ctx.stroke() }
  ctx.fillStyle = c
  for (let i = 0; i < pts.length; i++) {
    if ((lm[i].visibility ?? 1) < 0.3) continue
    ctx.beginPath(); ctx.arc(pts[i].x,pts[i].y,i===0?8:6,0,Math.PI*2); ctx.fill()
  }
  ctx.restore()
}

type WLandmark = { x: number; y: number; z: number; visibility: number }

function drawRefSkeleton(wl: WLandmark[]) {
  if (wl.length < 33) return
  const cw = canvas.width, ch = canvas.height
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity
  for (const p of wl) {
    if (p.x<minX) minX=p.x; if (p.x>maxX) maxX=p.x
    if (p.y<minY) minY=p.y; if (p.y>maxY) maxY=p.y
  }
  const margin = 0.78
  const s = Math.min((cw*margin)/Math.max(maxX-minX,.05), (ch*margin)/Math.max(maxY-minY,.05))
  const cx=(minX+maxX)/2, cy=(minY+maxY)/2
  const toC = (p: WLandmark) => ({ x: cw/2-(p.x-cx)*s, y: ch/2+(p.y-cy)*s })
  const pts = wl.map(toC)
  const c = '#ff2bd6'
  ctx.save()
  ctx.globalAlpha = 0.82
  ctx.lineCap='round'; ctx.lineJoin='round'
  ctx.shadowColor=c; ctx.shadowBlur=20
  ctx.strokeStyle='rgba(255,43,214,0.3)'; ctx.lineWidth=12
  for (const [a,b] of BONES) { ctx.beginPath(); ctx.moveTo(pts[a].x,pts[a].y); ctx.lineTo(pts[b].x,pts[b].y); ctx.stroke() }
  ctx.strokeStyle=c; ctx.lineWidth=4
  for (const [a,b] of BONES) { ctx.beginPath(); ctx.moveTo(pts[a].x,pts[a].y); ctx.lineTo(pts[b].x,pts[b].y); ctx.stroke() }
  ctx.fillStyle=c
  for (let i=0;i<pts.length;i++) {
    if ((wl[i].visibility??1)<0.25) continue
    ctx.beginPath(); ctx.arc(pts[i].x,pts[i].y,i===0?8:6,0,Math.PI*2); ctx.fill()
  }
  ctx.restore()
}

const FRAME_JOINTS = [0,11,12,15,16,23,24,27,28,31,32]
const EDGE_MARGIN  = 0.08
function allInFrame(lm: NormalizedLandmark[]): boolean {
  if (lm.length < 33) return false
  return FRAME_JOINTS.every(i => {
    const p = lm[i]
    if ((p.visibility ?? 1) < 0.5) return false
    return p.x > EDGE_MARGIN && p.x < 1-EDGE_MARGIN && p.y > EDGE_MARGIN && p.y < 1-EDGE_MARGIN
  })
}

const WAVE_HOLD_MS = 600
let waveStartMs = 0
function detectWave(lm: NormalizedLandmark[]): boolean {
  if (lm.length < 33) return false
  const lw=lm[15],ls=lm[11],rw=lm[16],rs=lm[12]
  const waving=((lw.visibility??1)>0.5&&lw.y<ls.y-0.08)||((rw.visibility??1)>0.5&&rw.y<rs.y-0.08)
  if (waving) {
    if (waveStartMs===0) waveStartMs=performance.now()
    return performance.now()-waveStartMs>WAVE_HOLD_MS
  }
  waveStartMs=0; return false
}

let choreo: Choreography | null = null

async function loadChoreo() {
  try {
    const res = await fetch(CHOREO_URL)
    if (!res.ok) return
    choreo = parseChoreography(await res.json())
  } catch (_) {}
}

function getRefFrame(songTimeSec: number): WLandmark[] | null {
  if (!choreo || choreo.keyframes.length === 0) return null
  const lookAheadBeat = (songTimeSec + LEAD_MS / 1000) * (BPM / 60)
  const kfs = choreo.keyframes.filter(k => k.landmarks && k.landmarks.length >= 33)
  if (kfs.length === 0) return null
  if (lookAheadBeat <= kfs[0].beat) return kfs[0].landmarks as WLandmark[]
  if (lookAheadBeat >= kfs[kfs.length-1].beat) return kfs[kfs.length-1].landmarks as WLandmark[]
  for (let i = 0; i < kfs.length-1; i++) {
    const a = kfs[i], b = kfs[i+1]
    if (lookAheadBeat >= a.beat && lookAheadBeat <= b.beat) {
      const t = (lookAheadBeat-a.beat)/(b.beat-a.beat)
      return (a.landmarks as WLandmark[]).map((pa,j) => {
        const pb = (b.landmarks as WLandmark[])[j] ?? pa
        return { x:pa.x+(pb.x-pa.x)*t, y:pa.y+(pb.y-pa.y)*t, z:pa.z+(pb.z-pa.z)*t, visibility:pa.visibility+(pb.visibility-pa.visibility)*t }
      })
    }
  }
  return kfs[kfs.length-1].landmarks as WLandmark[]
}

let gameScore = 0
let rafId = 0, lastVideoTime = -1, lastDetectTime = 0
let currentLandmarks: NormalizedLandmark[] = []
type Phase = 'framing' | 'wave' | 'countdown' | 'playing' | 'ended'
let phase: Phase = 'framing'

async function startGame() {
  resizeCanvas()
  only(scrFrame)
  frameStatus.textContent = 'Loading camera and model…'
  const [camOk, modelOk] = await Promise.all([startCamera(), loadLandmarker()])
  if (!camOk || !modelOk) return
  await loadChoreo()
  frameStatus.textContent = 'Stand back — fit your whole body in frame'
  phase = 'framing'
  cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(gameLoop)
}

function gameLoop() {
  if (video.readyState >= 2 && video.videoWidth > 0) drawVideoDimmed()
  else { const cw=canvas.width,ch=canvas.height; ctx.fillStyle='#05070d'; ctx.fillRect(0,0,cw,ch) }

  if (landmarker && video.readyState >= 2 && video.videoWidth > 0) {
    const now = performance.now()
    const ready = !isMobile() || (now - lastDetectTime >= MOBILE_THROTTLE)
    if (video.currentTime !== lastVideoTime && ready) {
      lastVideoTime = video.currentTime
      if (isMobile()) lastDetectTime = now
      const src = isMobile() ? mobileSource(video) : video
      const result = landmarker.detectForVideo(src, now)
      currentLandmarks = result.landmarks?.[0] ?? []
    }
  }

  if (phase === 'framing') {
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    if (allInFrame(currentLandmarks)) { phase = 'wave'; only(scrWave) }
  } else if (phase === 'wave') {
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    if (detectWave(currentLandmarks)) { phase = 'countdown'; runCountdown() }
  } else if (phase === 'playing') {
    const ref = getRefFrame(gameAudio.currentTime)
    if (ref) drawRefSkeleton(ref)
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    if (ref && currentLandmarks.length) { gameScore += 1; scoreVal.textContent = String(gameScore) }
    if (gameAudio.ended) endGame()
  }

  if (phase !== 'ended') rafId = requestAnimationFrame(gameLoop)
}

function runCountdown() {
  only(scrCountdown)
  const steps = ['3','2','1']
  let i = 0
  const tick = () => {
    countdownNum.textContent = steps[i]
    countdownNum.style.animation = 'none'
    void countdownNum.offsetWidth
    countdownNum.style.animation = ''
    i++
    if (i < steps.length) { setTimeout(tick, BEAT_MS) }
    else { setTimeout(() => { phase='playing'; gameScore=0; scoreVal.textContent='0'; only(scrGame); gameAudio.currentTime=0; gameAudio.play().catch(()=>{}) }, BEAT_MS) }
  }
  tick()
}

function endGame() {
  phase = 'ended'
  gameAudio.pause()
  cancelAnimationFrame(rafId)
  endScore.textContent = String(gameScore)
  only(scrEnd)
}

document.querySelector('#btn-replay')!.addEventListener('click', () => { gameScore=0; startGame() })
document.querySelector('#btn-challenge')!.addEventListener('click', () => {
  const score = endScore.textContent ?? '0'
  if (navigator.share) {
    navigator.share({ title: 'Dance Dance Resurrection', text: 'I scored '+score+' on Dance Dance Resurrection! Can you beat me?', url: location.href }).catch(()=>{})
  } else {
    alert('Your score: '+score+' — share: '+location.href)
  }
})
