import './style.css'
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { parseChoreography, type Choreography } from './core'

const BPM = 127
const SONG_URL = '/audio/song.mp3'
const BEAT_MS = 60_000 / BPM
const LEAD_MS = BEAT_MS
const CHOREO_URL = '/src/data/choreography.json'
const DANCE_KEY = 'ddr_choreo_v1'
const GALLERY_KEY = 'ddr_gallery_v1'
const GALLERY_MAX = 5

function isMobile(): boolean {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
}

const MOBILE_MAX_W = 480, MOBILE_MAX_H = 640, MOBILE_THROTTLE = 66
let offCvs: OffscreenCanvas | HTMLCanvasElement | null = null
let offCtx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null

function mobileSource(v: HTMLVideoElement): OffscreenCanvas | HTMLCanvasElement {
  const s = Math.min(1, MOBILE_MAX_W / v.videoWidth, MOBILE_MAX_H / v.videoHeight)
  const w = Math.round(v.videoWidth * s), h2 = Math.round(v.videoHeight * s)
  if (!offCvs || offCvs.width !== w || offCvs.height !== h2) {
    offCvs = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h2)
      : Object.assign(document.createElement('canvas'), { width: w, height: h2 })
    offCtx = offCvs.getContext("2d") as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D
  }
  offCtx!.drawImage(v, 0, 0, w, h2)
  return offCvs
}
const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <div id="screen-landing" class="screen">
    <h1 class="landing-title">Dance Dance<br>Resurrection</h1>
    <div class="btn-group">
      <button id="btn-dance"   class="neon-btn neon-btn--primary" type="button">Dance Now</button>
      <button id="btn-gallery" class="neon-btn neon-btn--secondary" type="button">Score Gallery</button>
    </div>
    <p class="privacy-note">This app is completely private.<br>Your data stays on your device.</p>
  </div>
  <div id="screen-frame" class="screen hidden">
    <p class="frame-hint">Step back from the camera</p><p class="frame-sub">Follow the skeleton — copy its moves</p>
    <span class="frame-ready" id="frame-ready">You’re Ready To Dance!</span>
  </div>
  <div id="screen-wave" class="screen hidden">
    <p class="wave-hint">Ready? Wave to begin!</p>
    <span class="wave-emoji">👋</span>
  </div>
  <div id="screen-countdown" class="screen hidden">
    <div class="countdown-num" id="countdown-num">3</div>
  </div>
  <div id="screen-game" class="screen hidden">
    <div class="game-hud">
      <div class="hud-pill"><span class="hud-label">Beat</span><span class="hud-val hud-val--cyan" id="hud-beat">0</span></div>
      <div class="hud-pill"><span class="hud-label">BPM</span><span class="hud-val" id="hud-bpm">100</span></div>
      <div class="hud-pill"><span class="hud-label">Score</span><span class="hud-val hud-val--pink" id="hud-score">0</span></div>
    </div>
    <div class="motivator" id="motivator"></div>
  </div>
  <div id="screen-end" class="screen hidden">
    <div class="end-card-wrap">
      <h1 class="end-title">GAME OVER</h1>
      <p class="end-score-num" id="end-score">0</p>
      <p class="end-meta" id="end-meta">0 beats &bull; 0s</p>
      <canvas id="end-card" style="border-radius:12px;width:100%;max-width:360px"></canvas>
      <div class="end-btn-row">
        <button id="btn-download"  class="neon-btn neon-btn--primary"   type="button">Download Score Card</button>
        <button id="btn-share"     class="neon-btn neon-btn--secondary"  type="button">Share</button>
        <button id="btn-challenge" class="neon-btn neon-btn--primary"   type="button">Challenge a Friend</button>
        <button id="btn-replay"    class="neon-btn neon-btn--secondary"  type="button">Play Again</button>
      </div>
    </div>
  </div>
  <div id="screen-gallery" class="screen hidden">
    <h2 class="gallery-title">Score Gallery</h2>
    <div class="gallery-grid" id="gallery-grid"></div>
    <button id="btn-gallery-back" class="neon-btn neon-btn--secondary" type="button" style="max-width:280px">Back</button>
  </div>
  <canvas id="stage"></canvas>
  <video  id="camera" playsinline muted autoplay></video>
  <p class="status-err" id="status-err"></p>
`

const scrLanding   = document.querySelector<HTMLDivElement>('#screen-landing')!
const scrFrame     = document.querySelector<HTMLDivElement>('#screen-frame')!
const scrWave      = document.querySelector<HTMLDivElement>('#screen-wave')!
const scrCountdown = document.querySelector<HTMLDivElement>('#screen-countdown')!
const scrGame      = document.querySelector<HTMLDivElement>('#screen-game')!
const scrEnd       = document.querySelector<HTMLDivElement>('#screen-end')!
const scrGallery   = document.querySelector<HTMLDivElement>('#screen-gallery')!
const frameReadyEl = document.querySelector<HTMLSpanElement>('#frame-ready')!
const countdownNum = document.querySelector<HTMLDivElement>('#countdown-num')!
const hudBeatEl    = document.querySelector<HTMLSpanElement>('#hud-beat')!
const hudScoreEl   = document.querySelector<HTMLSpanElement>('#hud-score')!
const motivatorEl  = document.querySelector<HTMLDivElement>('#motivator')!
const endScoreEl   = document.querySelector<HTMLParagraphElement>('#end-score')!
const endMetaEl    = document.querySelector<HTMLParagraphElement>('#end-meta')!
const statusErr    = document.querySelector<HTMLParagraphElement>('#status-err')!
const canvas       = document.querySelector<HTMLCanvasElement>('#stage')!
const ctx          = canvas.getContext('2d')!
const video        = document.querySelector<HTMLVideoElement>('#camera')!

const ALL_SCREENS = [scrLanding,scrFrame,scrWave,scrCountdown,scrGame,scrEnd,scrGallery]
function only(el: HTMLElement) { ALL_SCREENS.forEach(s => s.classList.add("hidden")); el.classList.remove("hidden") }
function showErr(msg: string) { statusErr.textContent=msg; statusErr.style.display="block" }

const gameAudio = new Audio(SONG_URL)
gameAudio.volume = 1

document.querySelector('#btn-dance')!.addEventListener('click',()=>{ startGame() })
document.querySelector('#btn-gallery')!.addEventListener('click',()=>{ showGallery() })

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
      console.warn('delegate '+delegate+' failed, retrying CPU', err)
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
      ? 'Camera denied — allow in settings and reload.'
      : 'No camera found.')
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
  const VW = video.videoWidth || cw, VH = video.videoHeight || ch
  const scale = Math.max(cw / VW, ch / VH)
  const vw = VW * scale, vh = VH * scale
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
  const pts = lm.map(pt => t.toCanvas(pt))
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
  for (const pt of wl) {
    if (pt.x<minX) minX=pt.x; if (pt.x>maxX) maxX=pt.x
    if (pt.y<minY) minY=pt.y; if (pt.y>maxY) maxY=pt.y
  }
  const margin = 0.78
  const sc = Math.min((cw*margin)/Math.max(maxX-minX,.05),(ch*margin)/Math.max(maxY-minY,.05))
  const cx=(minX+maxX)/2, cy=(minY+maxY)/2
  // back-facing: x is NOT negated, so right=right for the user following along
  const toC = (pt: WLandmark) => ({ x: cw/2+(pt.x-cx)*sc, y: ch/2+(pt.y-cy)*sc })
  const pts = wl.map(toC)
  const c = '#ff2bd6'
  ctx.save()
  ctx.globalAlpha = 0.85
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

function drawViewfinder(inFrame: boolean) {
  const cw = canvas.width, ch = canvas.height
  const dpr = window.devicePixelRatio || 1
  const margin = Math.min(cw, ch) * 0.08
  const len = Math.min(cw, ch) * 0.08
  const color = inFrame ? '#00ff88' : 'rgba(255,255,255,0.6)'
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 3 * dpr
  ctx.lineCap = 'square'
  if (inFrame) { ctx.shadowColor = '#00ff88'; ctx.shadowBlur = 12 }
  const corners: [number,number,number,number][] = [
    [margin, margin, 1, 1],
    [cw-margin, margin, -1, 1],
    [margin, ch-margin, 1, -1],
    [cw-margin, ch-margin, -1, -1],
  ]
  for (const [x,y,dx,dy] of corners) {
    ctx.beginPath(); ctx.moveTo(x+dx*len,y); ctx.lineTo(x,y); ctx.lineTo(x,y+dy*len); ctx.stroke()
  }
  ctx.restore()
}

// Upper-body only: head, shoulders, elbows, wrists, hips
// Loose shoulder check
function allInFrame(lm: NormalizedLandmark[]): boolean {
  if (lm.length < 33) return false
  return (lm[11].visibility ?? 0) > 0.4 || (lm[12].visibility ?? 0) > 0.4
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
  // 1. Check localStorage for a user recording (set by /record page)
  try {
    const stored = localStorage.getItem(DANCE_KEY)
    if (stored) {
      choreo = parseChoreography(JSON.parse(stored))
      console.log('[DDR] Loaded choreography from localStorage:', choreo.keyframes.length, 'keyframes')
      return
    }
  } catch (_) {}
  // 2. Fall back to bundled choreography.json
  try {
    const res = await fetch(CHOREO_URL)
    if (!res.ok) return
    choreo = parseChoreography(await res.json())
    console.log('[DDR] Loaded bundled choreography:', choreo.keyframes.length, 'keyframes')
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

let gameScore = 0, gameDurationSec = 0, gameStartTime = 0
let bestSnapshotData: string | null = null, bestSnapshotScore = 0
let lastBeat = -1
let demoT = -1
const songT = () => demoT >= 0 ? demoT : gameAudio.currentTime
let rafId = 0, lastVideoTime = -1, lastDetectTime = 0
let currentLandmarks: NormalizedLandmark[] = []
type Phase = 'framing' | 'ready_flash' | 'wave' | 'countdown' | 'playing' | 'ended'
let phase: Phase = 'framing'

const MOTIVATORS = [
  'Keep going! 🔥', 'You got this! 💪', 'Feel the beat! 🎵', 'On fire! 🔥', 'Perfect! ✨', 'Almost! 🌟'
]
let lastMotivatorBeat = -1
function updateMotivator(beat: number) {
  if (beat % 4 === 0 && beat !== lastMotivatorBeat) {
    lastMotivatorBeat = beat
    motivatorEl.textContent = MOTIVATORS[Math.floor(Math.random() * MOTIVATORS.length)]
    motivatorEl.style.animation = 'none'
    void motivatorEl.offsetWidth
    motivatorEl.style.animation = ''
  }
}

function maybeSnapshot() {
  if (gameScore > bestSnapshotScore) {
    bestSnapshotScore = gameScore
    bestSnapshotData = canvas.toDataURL('image/jpeg', 0.7)
  }
}

async function startGame() {
  gameScore=0; gameDurationSec=0; lastBeat=-1; lastMotivatorBeat=-1
  bestSnapshotData=null; bestSnapshotScore=0
  resizeCanvas()
  only(scrFrame)
  const [camOk, modelOk] = await Promise.all([startCamera(), loadLandmarker()])
  if (!camOk || !modelOk) return
  await loadChoreo()
  phase = 'framing'
  cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(gameLoop)
  // Auto-advance framing after 4s
  setTimeout(()=>{if(phase==='framing'){phase='wave';only(scrWave)}},4000)
}

function demoPlayer(t: number): NormalizedLandmark[] {
  const wl = getRefFrame(Math.max(0, t - 0.35))
  if (!wl) return []
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity
  for (const pt of wl) { minX=Math.min(minX,pt.x);maxX=Math.max(maxX,pt.x);minY=Math.min(minY,pt.y);maxY=Math.max(maxY,pt.y) }
  const cw = canvas.width, ch = canvas.height
  const sc = Math.min((cw*0.78)/Math.max(maxX-minX,.05),(ch*0.78)/Math.max(maxY-minY,.05))*0.92
  const cx=(minX+maxX)/2, cy=(minY+maxY)/2
  return wl.map((pt,i)=>({ x: 0.5 - ((pt.x-cx)*sc)/cw - 0.05 + (i>=13&&i<=22?Math.sin(t*5+i)*0.012:0), y: 0.5 + ((pt.y-cy)*sc)/ch + (i>=13&&i<=22?Math.cos(t*4+i)*0.01:0), z:0, visibility:1 }))
}
;(window as any).__demo = {
  async start(t: number) { await loadChoreo(); demoT = t; resizeCanvas(); phase='playing'; lastBeat=-1; only(scrGame); gameStartTime=performance.now(); cancelAnimationFrame(rafId); rafId=requestAnimationFrame(gameLoop) },
  async stage(name: 'framing'|'wave', t: number) { await loadChoreo(); demoT = t; resizeCanvas(); phase = name==='framing'?'framing':'wave'; only(name==='framing'?scrFrame:scrWave); cancelAnimationFrame(rafId); rafId=requestAnimationFrame(gameLoop) },
  setT(t: number) { demoT = t },
  countdown(n: string) { cancelAnimationFrame(rafId); only(scrCountdown); countdownNum.textContent = n },
  async end() { phase='playing'; await endGame() },
}
function gameLoop() {
  if (demoT >= 0) { ctx.fillStyle='#05070d'; ctx.fillRect(0,0,canvas.width,canvas.height); const g=ctx.createRadialGradient(canvas.width/2,canvas.height*0.55,10,canvas.width/2,canvas.height*0.55,canvas.height*0.7); g.addColorStop(0,'rgba(70,40,120,0.55)'); g.addColorStop(1,'rgba(5,7,13,0)'); ctx.fillStyle=g; ctx.fillRect(0,0,canvas.width,canvas.height); currentLandmarks = demoPlayer(demoT) }
  else if (video.readyState >= 2 && video.videoWidth > 0) drawVideoDimmed()
  else { ctx.fillStyle='#05070d'; ctx.fillRect(0,0,canvas.width,canvas.height) }
  if (demoT < 0 && landmarker && video.readyState >= 2 && video.videoWidth > 0) {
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
    drawViewfinder(allInFrame(currentLandmarks))
    if (allInFrame(currentLandmarks)) {
      phase = 'ready_flash'
      frameReadyEl.classList.add('show')
      setTimeout(() => { frameReadyEl.classList.remove('show'); phase='wave'; only(scrWave) }, 1500)
    }
  } else if (phase === 'ready_flash') {
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    drawViewfinder(true)
  } else if (phase === 'wave') {
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    if (detectWave(currentLandmarks)) { phase='countdown'; runCountdown() }
  } else if (phase === 'playing') {
    const beat = Math.floor(songT() * BPM / 60)
    const ref = getRefFrame(songT())
    if (ref) drawRefSkeleton(ref)
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    if (beat !== lastBeat) {
      lastBeat = beat
            gameScore = beat
      hudBeatEl.textContent = String(beat)
      hudScoreEl.textContent = String(gameScore)
      updateMotivator(beat)
      if (beat % 8 === 0) maybeSnapshot()
    }
    gameDurationSec = (performance.now() - gameStartTime) / 1000
    if (gameAudio.ended) endGame()
  }
  if (phase !== 'ended') rafId = requestAnimationFrame(gameLoop)
}
function formatDuration(sec: number): string {
  const m=Math.floor(sec/60), s2=Math.floor(sec%60)
  return m>0 ? m+'m '+s2+'s' : s2+'s'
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
    else { setTimeout(() => {
      phase='playing'; only(scrGame)
      gameStartTime = performance.now()
      gameAudio.currentTime = 0
      gameAudio.play().catch(()=>{})
    }, BEAT_MS) }
  }
  tick()
}

async function endGame() {
  phase = 'ended'
  gameAudio.pause()
  cancelAnimationFrame(rafId)
  gameDurationSec = (performance.now() - gameStartTime) / 1000
  endScoreEl.textContent = String(gameScore)
  endMetaEl.textContent = gameScore+' beats • '+formatDuration(gameDurationSec)
  await drawScoreCard()
  saveToGallery()
  only(scrEnd)
}

async function drawScoreCard() {
  const sc = document.querySelector<HTMLCanvasElement>("#end-card")!
  const dpr = window.devicePixelRatio || 1
  sc.width = 400*dpr; sc.height = 600*dpr
  sc.style.width='100%'; sc.style.maxWidth='400px'
  const c = sc.getContext("2d")!
  c.scale(dpr, dpr)
  const bg = c.createLinearGradient(0,0,0,600)
  bg.addColorStop(0,'#0a0014'); bg.addColorStop(1,'#14001f')
  c.fillStyle=bg; c.fillRect(0,0,400,600)
  if (bestSnapshotData) {
    const img = new Image()
    await new Promise<void>(r => { img.onload=()=>r(); img.src=bestSnapshotData! })
    c.save(); c.globalAlpha=0.55; c.drawImage(img,0,0,400,600); c.restore()
    const ov = c.createLinearGradient(0,0,0,600)
    ov.addColorStop(0,'rgba(10,0,20,.7)'); ov.addColorStop(0.4,'rgba(10,0,20,.2)'); ov.addColorStop(1,'rgba(10,0,20,.95')
    c.fillStyle=ov; c.fillRect(0,0,400,600)
  }
  c.textAlign='center'
  c.fillStyle='rgba(255,255,255,.5)'
  c.font='bold 13px system-ui'
  c.fillText('DANCE DANCE RESURRECTION',200,48)
  c.fillStyle='#ff2bd6'
  c.font='bold 96px system-ui'
  c.shadowColor='#ff2bd6'; c.shadowBlur=40
  c.fillText(String(gameScore),200,200)
  c.shadowBlur=0
  c.fillStyle='rgba(255,255,255,.45)'; c.font='bold 14px system-ui'
  c.fillText('BEATS',200,224)
  const level = gameScore<32?'ROOKIE':gameScore<64?'DANCER':gameScore<128?'PRO':'LEGEND'
  const stats=[{label:'DURATION',val:formatDuration(gameDurationSec)},{label:'BPM',val:String(BPM)},{label:'LEVEL',val:level}]
  stats.forEach((st,i)=>{
    const x=60+i*140
    c.fillStyle='rgba(255,255,255,.35)'; c.font='bold 11px system-ui'
    c.fillText(st.label,x,290)
    c.fillStyle='#fff'; c.font='bold 22px system-ui'
    c.fillText(st.val,x,316)
  })
  c.strokeStyle='rgba(255,43,214,.4)'; c.lineWidth=1
  c.beginPath(); c.moveTo(40,340); c.lineTo(360,340); c.stroke()
  c.fillStyle='rgba(255,255,255,.25)'; c.font='12px system-ui'
  c.fillText(location.hostname,200,580)
}

function saveToGallery() {
  const sc = document.querySelector<HTMLCanvasElement>("#end-card")!
  const dataUrl = sc.toDataURL('image/jpeg',0.85)
  const entry = { dataUrl, score:gameScore, duration:gameDurationSec, bpm:BPM, ts:Date.now() }
  const raw = localStorage.getItem(GALLERY_KEY)
  const items: typeof entry[] = raw ? JSON.parse(raw) : []
  items.unshift(entry)
  if (items.length > GALLERY_MAX) items.length = GALLERY_MAX
  localStorage.setItem(GALLERY_KEY, JSON.stringify(items))
}

function showGallery() {
  const grid = document.querySelector('#gallery-grid');
  const raw = localStorage.getItem(GALLERY_KEY);
  const items: { dataUrl:string; score:number; duration:number; bpm:number; ts:number }[] = raw ? JSON.parse(raw) : [];
  if (!grid) return
  if (!grid) return
  if (!items.length) {
    grid.innerHTML = '<p class="gallery-empty">No dances yet — go dance!</p>';
  } else {
    grid.innerHTML = items.map((it,i) => {
      const d = document.createElement('div');
      d.className = 'gallery-card';
      d.dataset.idx = String(i);
      const img = document.createElement('img');
      img.src = it.dataUrl; img.alt = 'Score card'; img.loading = 'lazy';
      const ov = document.createElement('div');
      ov.className = 'gallery-card-overlay';
      ov.innerHTML = '<div class="gallery-card-score">'+it.score+' beats</div><div class="gallery-card-meta">'+formatDuration(it.duration)+' · '+it.bpm+' BPM · '+new Date(it.ts).toLocaleDateString()+'</div>';
      d.appendChild(img); d.appendChild(ov);
      d.addEventListener('click', () => {
        fetch(it.dataUrl).then(r=>r.blob()).then(blob=>{
          const file=new File([blob],'my-dance.jpg',{type:'image/jpeg'});
          if (navigator.share) navigator.share({title:'Dance Dance Resurrection',text:'I scored '+it.score+' beats! Can you beat me?',files:[file],url:location.href}).catch(()=>{});
          else { const a=document.createElement('a'); a.href=it.dataUrl; a.download='my-dance.jpg'; a.click() }
        })
      });
      return d.outerHTML;
    }).join('');
  }
  only(scrGallery);
}

document.querySelector('#btn-download')!.addEventListener('click',()=>{
  const sc=document.querySelector('#end-card') as HTMLCanvasElement;
  const a=document.createElement('a'); a.href=sc.toDataURL('image/jpeg',0.9); a.download='ddr-score.jpg'; a.click();
});
async function shareCard() {
  const sc=document.querySelector('#end-card') as HTMLCanvasElement;
  if (navigator.share) {
    try {
      const blob=await new Promise<Blob>(r=>sc.toBlob(b=>r(b!),'image/jpeg',0.9));
      const file=new File([blob],'ddr-score.jpg',{type:'image/jpeg'});
      await navigator.share({title:'Dance Dance Resurrection',text:'I scored '+gameScore+' beats! Can you beat me?',files:[file],url:location.href});
    } catch(_) {}
  } else { alert('Score: '+gameScore+' — '+location.href) }
}
document.querySelector('#btn-share')!.addEventListener('click',shareCard);
document.querySelector('#btn-challenge')!.addEventListener('click',shareCard);
document.querySelector('#btn-replay')!.addEventListener('click',()=>startGame());
document.querySelector('#btn-gallery-back')!.addEventListener('click',()=>only(scrLanding));
only(scrLanding);
