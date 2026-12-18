import './style.css'
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark, type Landmark } from '@mediapipe/tasks-vision'
import './ui/theme.css'
import { icon } from './ui/icons'
import { initHomeMusic } from './ui/home'
import { parseChoreography, scoreBeat, detectBodyMode, beatPulse, beatPhase, fitOverlay, type Fit, nextCombo, calloutFor, gradeFor, type Choreography } from './core'
import { loadTracks, recordPlay, heat, type Track } from './tracks'
import choreoUrl from './data/choreography.json?url'

import { startReplay, stopReplay } from './replay'
let replayFile: File | null = null
import { cleanName, packPose, type DanceFrame } from './core/dance'
import { myDances, storeDances } from './dances'
import { online, getDance, publishDance, bump } from './api'
const CREATE_BEATS = 32
let creating = false, createdFrames: DanceFrame[] = []
const danceParam = new URLSearchParams(location.search).get('dance')
let chosenDance: { id: string; keyframes: DanceFrame[]; remote?: boolean } | undefined = myDances().find(d => d.id === danceParam)
const RING = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle class="ring-fill" cx="50" cy="50" r="46" pathLength="100"/></svg>'
let countStartMs = 0
let BPM = 127
let BEAT_MS = 60_000 / BPM
let LEAD_MS = BEAT_MS
const CHOREO_URL = choreoUrl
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
    <div class="rgb-bg"><i class="r"></i><i class="g"></i><i class="b"></i><div class="grain"></div></div>
    <div class="sound-pill" id="sound-pill">${icon('sound','16px')} Tap for sound</div>
    <p class="home-kicker">Copy the ghost</p>
    <h1 class="landing-title">Dance Dance<br>Resurrection</h1>
    <p class="home-tag">Match the moves. Beat your friends.</p>
    <div class="home-actions">
      <button id="btn-dance"   class="cta cta--hero" type="button">${icon('play','20px')} Dance now</button>
      <button id="btn-gallery" class="cta cta--glass" type="button">${icon('grid','20px')} Gallery</button>
    </div>
    <p class="home-foot">Private. Your camera never leaves your phone.</p>
  </div>
  <div id="screen-songs" class="screen hidden">
    <h2 class="songs-title">PICK YOUR TRACK</h2>
    <div class="song-card" id="song-card">
      <span class="song-rank" id="song-rank">#1 MOST POPULAR</span>
      <div class="song-disc"></div>
      <div class="song-name" id="song-name"></div>
      <div class="song-artist" id="song-artist"></div>
      <div class="song-meta"><span id="song-bpm"></span><span id="song-heat"></span></div>
    </div>
    <div class="song-count" id="song-count"></div>
    <div class="song-nav">
      <button id="song-prev" class="neon-btn neon-btn--secondary" type="button">‹ Back</button>
      <button id="song-shuffle" class="neon-btn neon-btn--primary" type="button">Shuffle</button>
      <button id="song-next" class="neon-btn neon-btn--secondary" type="button">Next ›</button>
    </div>
    <button id="song-go" class="neon-btn neon-btn--primary" type="button">Dance to this</button>
    <button id="song-home" class="song-link" type="button">Home</button>
  </div>
  <div id="screen-frame" class="screen pregame hidden">
    <div class="pre-dock" role="status">
      <span class="frame-ready" id="frame-ready"></span>
      <div class="spinner" aria-hidden="true"></div>
      <p class="pre-load">Warming up…</p>
      <p class="pre-title">Show your shoulders</p>
      <p class="pre-sub">Close up or full body both work</p>
    </div>
  </div>
  <div id="screen-wave" class="screen pregame hidden">
    <div class="pre-ring pre-ring--wave">${RING}<span class="pre-hand">${icon('hand')}</span></div>
    <div class="pre-dock">
      <p class="pre-title">Raise a hand to start</p>
      <p class="pre-sub">Hold it above your shoulder</p>
    </div>
  </div>
  <div id="screen-countdown" class="screen pregame hidden">
    <div class="pre-ring">${RING}<div class="countdown-num" id="countdown-num">3</div></div>
    <div class="pre-dock"><p class="pre-title">Move with the pink skeleton</p></div>
  </div>
  <div id="screen-game" class="screen hidden">
    <div class="callout" id="motivator" role="status"></div>
    <div class="hud-bottom">
      <div class="hud-points" id="hud-points"></div>
      <div class="hud-combo" id="hud-combo"></div>
      <div class="game-hud">
        <div class="hud-stat"><b class="holo" id="hud-score">0</b><span>score</span></div>
        <div class="hud-dots" id="hud-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <div class="hud-stat hud-stat--right"><b class="holo" id="hud-acc">0%</b><span>accuracy</span></div>
      </div>
    </div>
  </div>
  <div id="screen-end" class="screen hidden">
    <div class="end-card-wrap">
      <h1 class="end-logo" aria-label="Dance Dance Resurrection"><b>DDR</b><span>Dance Dance Resurrection</span></h1>
      <div class="end-scoreline">
        <p class="end-score-num holo" id="end-score">0</p>
        <p class="end-level" id="end-level">NOOB</p>
      </div>
      <div class="end-stats">
        <div><b id="end-acc">0%</b><span>accuracy</span></div>
        <div><b id="end-combo">0</b><span>best combo</span></div>
      </div>
      <p class="end-meta" id="end-meta"></p>
      <div class="sheet" id="sheet" hidden>
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
          <h2 id="sheet-title"></h2>
          <p id="sheet-text"></p>
          <div class="sheet-links" id="sheet-links">
            <a id="to-whatsapp" target="_blank" rel="noopener">WhatsApp</a>
            <a id="to-facebook" target="_blank" rel="noopener">Facebook</a>
            <a id="to-x" target="_blank" rel="noopener">X</a>
            <button id="to-copy" type="button">Copy link</button>
            <button id="to-more" type="button">More (with video)</button>
          </div>
          <button id="sheet-close" type="button">Close</button>
        </div>
      </div>
      <div class="end-stage"><div class="end-replay">
        <video id="end-video" autoplay loop muted playsinline hidden aria-label="Replay of your dance. Tap for sound"></video>
        <canvas id="end-card"></canvas>
        <button id="btn-share-video" class="end-dl end-dl--share" type="button" aria-label="Share video">${icon('share')}</button>
        <button id="btn-download" class="end-dl end-dl--down" type="button" aria-label="Download video">${icon('download')}</button>
      </div></div>
      <div class="end-actions">
        <button id="btn-replay" class="neon-btn neon-btn--primary" type="button">${icon('replay')} Play again</button>
        <button id="btn-challenge" class="neon-btn neon-btn--challenge" type="button">${icon('link')} <span>Challenge a friend</span></button>
        <button id="btn-create" class="end-outline" type="button">Create your dance</button>
      </div>
    </div>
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
const frameReadyEl = document.querySelector<HTMLSpanElement>('#frame-ready')!
const countdownNum = document.querySelector<HTMLDivElement>('#countdown-num')!
const hudDots      = document.querySelectorAll<HTMLElement>('#hud-dots i')
const hudAccEl     = document.querySelector<HTMLElement>('#hud-acc')!
const hudComboEl   = document.querySelector<HTMLElement>('#hud-combo')!
let combo = 0, maxCombo = 0
const hudScoreEl   = document.querySelector<HTMLElement>('#hud-score')!
const motivatorEl  = document.querySelector<HTMLDivElement>('#motivator')!
const endScoreEl   = document.querySelector<HTMLParagraphElement>('#end-score')!
const endMetaEl    = document.querySelector<HTMLParagraphElement>('#end-meta')!
const statusErr    = document.querySelector<HTMLParagraphElement>('#status-err')!
const canvas       = document.querySelector<HTMLCanvasElement>('#stage')!
const ctx          = canvas.getContext('2d')!
const video        = document.querySelector<HTMLVideoElement>('#camera')!

const scrSongs = document.querySelector<HTMLElement>('#screen-songs')!
const ALL_SCREENS = [scrLanding,scrSongs,scrFrame,scrWave,scrCountdown,scrGame,scrEnd]
function only(el: HTMLElement) { ALL_SCREENS.forEach(s => s.classList.add("hidden")); el.classList.remove("hidden") }
/** Full-screen error with a way out: try again, or go home. */
function showErr(msg: string) {
  statusErr.textContent = msg
  if (document.querySelector('.error-screen')) return
  const box = Object.assign(document.createElement('div'), { className: 'error-screen' })
  box.setAttribute('role', 'alertdialog')
  box.innerHTML = '<h2>Can’t start the dance</h2><p></p><button class="neon-btn neon-btn--primary" type="button">Try again</button><a href="/">Home</a>'
  box.querySelector('p')!.textContent = msg
  box.querySelector('button')!.addEventListener('click', () => { box.remove(); startGame() })
  document.body.append(box)
  box.querySelector('button')!.focus()
}

initHomeMusic({ screen: () => scrLanding, bpm: () => tracks[0]?.bpm ?? 127, url: () => tracks[0]?.url ?? '/audio/song.mp3' })
const gameAudio = new Audio()
gameAudio.volume = 1

// Song switching is paused while the app has a single song. Set to true to bring back the Back/Shuffle/Next picker screen.
const SONG_PICKER_ENABLED = false
loadTracks().then(t => { if (!tracks.length) tracks = t }).catch(() => {})
document.querySelector('#btn-dance')!.addEventListener('click',()=>{
  if (SONG_PICKER_ENABLED) { showSongs(); return }
  danceWithDefaultSong()
})
document.querySelector('#btn-gallery')!.addEventListener('click',()=>{ location.href='/gallery.html?tab=plays' })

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
      if (delegate === 'CPU') { console.error(err); showErr('The motion tracker did not load. Check your connection and try again.'); return false }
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
    console.error(err)
    showErr(name === 'NotAllowedError' || name === 'SecurityError'
      ? 'Camera access is off. Allow the camera in your browser settings, then try again.'
      : 'The camera did not start. Close other apps that use it, then try again.')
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

/** Head (nose) plus shoulders and below, without the hand points. */
const isJoint = (i: number) => i === 0 || (i >= 11 && i <= 16) || i >= 23
const BONES: ReadonlyArray<readonly [number, number]> = [
  [11,12],[11,23],[12,24],[23,24],
  [11,13],[13,15],
  [12,14],[14,16],
  [0,9],[9,10],
  [23,25],[25,27],[27,29],[27,31],[29,31],
  [24,26],[26,28],[28,30],[28,32],[30,32],
]

function drawVideoDimmed(dim = true) {
  const cw = canvas.width, ch = canvas.height
  const scale = Math.max(cw / video.videoWidth, ch / video.videoHeight)
  const vw = video.videoWidth * scale, vh = video.videoHeight * scale
  ctx.save()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, cw, ch)
  ctx.translate(cw, 0); ctx.scale(-1, 1)
  ctx.drawImage(video, (cw - vw) / 2, (ch - vh) / 2, vw, vh)
  ctx.restore()
  if (!dim) return   // while dancing: plain camera picture, no tint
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
    if (!isJoint(i) || (lm[i].visibility ?? 1) < 0.3) continue
    ctx.beginPath(); ctx.arc(pts[i].x,pts[i].y,i===0?14:6,0,Math.PI*2); ctx.fill()
  }
  ctx.restore()
}

type WLandmark = { x: number; y: number; z: number; visibility: number }

let overlayFit: Fit | null = null
/** Keeps the ghost glued to the player's shoulders, close-up or full body. */
function trackPlayer() {
  const l = currentLandmarks[11], r = currentLandmarks[12]
  if (!l || !r || !currentWorld[11] || !currentWorld[12] || video.videoWidth === 0) return
  if ((l.visibility ?? 1) < 0.5 || (r.visibility ?? 1) < 0.5) return
  const t = coverTransform()
  overlayFit = fitOverlay(overlayFit, [t.toCanvas(l), t.toCanvas(r)], [currentWorld[11], currentWorld[12]])
}

/** See-through ghost laid straight over the player. Mirrored like the selfie view. */
function drawRefSkeleton(wl: WLandmark[]) {
  if (wl.length < 33) return
  const width = Math.max(Math.hypot(wl[11].x-wl[12].x, wl[11].y-wl[12].y, wl[11].z-wl[12].z), .05)
  const fit = overlayFit ?? { x: canvas.width/2, y: canvas.height*.4, scale: canvas.width*.4/width }
  const mx = (wl[11].x+wl[12].x)/2, my = (wl[11].y+wl[12].y)/2
  const pts = wl.map(p => ({ x: fit.x-(p.x-mx)*fit.scale, y: fit.y+(p.y-my)*fit.scale }))
  const size = width*fit.scale
  const thick = Math.max(8, size*.11)
  const c = '#ff2bd6'
  ctx.save()
  ctx.globalAlpha = 0.45
  ctx.lineCap='round'; ctx.lineJoin='round'
  ctx.strokeStyle=c; ctx.fillStyle=c; ctx.lineWidth=thick
  ctx.beginPath()   // one path, so overlapping bones do not build up opacity
  for (const [a,b] of BONES) { if (a === 0 || a === 9) continue; ctx.moveTo(pts[a].x,pts[a].y); ctx.lineTo(pts[b].x,pts[b].y) }
  ctx.stroke()
  ctx.beginPath(); ctx.arc(pts[0].x,pts[0].y,size*.28,0,Math.PI*2); ctx.stroke()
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
  if (!chosenDance && danceParam && online) {
    const d = await getDance(danceParam)
    if (!d) { showErr('That dance could not be found. It may have been removed.'); return }
    chosenDance = { id: d.id, keyframes: d.keyframes, remote: true }
    bump(d.id, 'play')
  }
  if (chosenDance) { choreo = { keyframes: chosenDance.keyframes } as unknown as typeof choreo; return }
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

function getRefFrame(songTimeSec: number, leadMs: number = LEAD_MS): WLandmark[] | null {
  if (!choreo || choreo.keyframes.length === 0) return null
  const lookAheadBeat = (songTimeSec + leadMs / 1000) * (BPM / 60)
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
// Scoring (A4): best similarity (0-100) seen during the current beat, and the running total.
let beatBest = 0, scoreTotal = 0, beatsScored = 0, lastScoredWorld: unknown = null, fullBeats = 0, upperBeats = 0
let rafId = 0, lastVideoTime = -1, lastDetectTime = 0
let currentLandmarks: NormalizedLandmark[] = []
// Metric 3D landmarks (33) from the same detection result; used by the scoring adapter (A3/A4).
let currentWorld: Landmark[] = []
// Debug hook so `__ddrWorldCount()` in the console prints 33 while dancing (verifies A2).
;(window as unknown as { __ddrWorldCount: () => number }).__ddrWorldCount = () => currentWorld.length
type Phase = 'framing' | 'ready_flash' | 'wave' | 'countdown' | 'playing' | 'ended'
let phase: Phase = 'framing'

/** Restarts a CSS pop animation with new content. */
function pop(el: HTMLElement, lines: readonly string[]) {
  el.replaceChildren(...lines.map(text => Object.assign(document.createElement('span'), { textContent: text })))
  el.classList.remove('pop')
  void el.offsetWidth
  el.classList.add('pop')
}

function maybeSnapshot() {
  if (gameScore > bestSnapshotScore) {
    bestSnapshotScore = gameScore
    bestSnapshotData = canvas.toDataURL('image/jpeg', 0.7)
  }
}

// ---- track picker (shuffle / back / next, sorted most popular first) ----
let tracks: Track[] = []
let trackIdx = 0
let shuffling = false
let loadedUrl = ''
const $ = (id: string) => document.querySelector<HTMLElement>(id)!

function applyTrack(t: Track) {
  BPM = t.bpm; BEAT_MS = 60_000 / BPM; LEAD_MS = BEAT_MS
  if (loadedUrl !== t.url) { gameAudio.src = t.url; loadedUrl = t.url }
}
function renderTrack(preview: boolean) {
  const t = tracks[trackIdx]
  $('#song-name').textContent = t.title
  $('#song-artist').textContent = t.artist
  $('#song-bpm').textContent = t.bpm + ' BPM'
  const h = heat(t)
  $('#song-heat').textContent = h > 0 ? '🔥 ' + h + ' plays' : '🔥 New'
  $('#song-rank').textContent = trackIdx === 0 ? '#1 MOST POPULAR' : '#' + (trackIdx + 1) + ' POPULAR'
  $('#song-count').textContent = (trackIdx + 1) + ' / ' + tracks.length
  scrSongs.style.setProperty('--sh', String((trackIdx * 67 + 300) % 360))
  const solo = tracks.length < 2
  for (const id of ['#song-prev', '#song-next', '#song-shuffle']) ($(id) as HTMLButtonElement).disabled = solo
  applyTrack(t)
  if (preview) { gameAudio.currentTime = 0; gameAudio.play().catch(() => {}) }
}
/** Skips the picker: plays the first (only) track. Audio is unlocked inside this click so it can start later after the countdown. */
async function danceWithDefaultSong() {
  if (!tracks.length) tracks = await loadTracks()
  trackIdx = 0
  applyTrack(tracks[0])
  gameAudio.play().then(() => gameAudio.pause()).catch(() => {})
  recordPlay(tracks[0].id)
  startGame()
}
async function showSongs() {
  if (!tracks.length) tracks = await loadTracks()
  trackIdx = 0
  renderTrack(true)
  only(scrSongs)
}
function stepTrack(d: number) { if (shuffling) return; trackIdx = (trackIdx + d + tracks.length) % tracks.length; renderTrack(true) }
function shuffleTrack() {
  if (shuffling || tracks.length < 2) return
  shuffling = true
  let pick = trackIdx
  while (pick === trackIdx) pick = Math.floor(Math.random() * tracks.length)
  let n = 0
  const spin = setInterval(() => {
    n++
    if (n < 8) { trackIdx = (trackIdx + 1) % tracks.length; renderTrack(false) }
    else { clearInterval(spin); trackIdx = pick; renderTrack(true); shuffling = false }
  }, 90)
}
$('#song-prev').addEventListener('click', () => stepTrack(-1))
$('#song-next').addEventListener('click', () => stepTrack(1))
$('#song-shuffle').addEventListener('click', shuffleTrack)
$('#song-home').addEventListener('click', () => { gameAudio.pause(); only(scrLanding) })
$('#song-go').addEventListener('click', () => { if (shuffling) return; gameAudio.pause(); recordPlay(tracks[trackIdx].id); startGame() })

async function startGame() {
  waveStartMs=0; overlayFit=null
  combo=0; maxCombo=0; hudScoreEl.textContent='0'; hudAccEl.textContent='0%'; hudComboEl.textContent=''; motivatorEl.replaceChildren(); $('#hud-points').replaceChildren()
  gameScore=0; scoreTotal=0; beatsScored=0; fullBeats=0; upperBeats=0; beatBest=0; lastScoredWorld=null; gameDurationSec=0; lastBeat=-1
  bestSnapshotData=null; bestSnapshotScore=0
  resizeCanvas()
  only(scrFrame)
  scrFrame.classList.add('loading')
  const [camOk, modelOk] = await Promise.all([startCamera(), loadLandmarker()])
  if (!camOk || !modelOk) return
  await loadChoreo()
  scrFrame.classList.remove('loading')
  phase = 'framing'
  cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(gameLoop)
  // Auto-advance framing after 4s
  setTimeout(()=>{if(phase==='framing'){phase='wave';only(scrWave)}},4000)
}

function gameLoop() {
  if (video.readyState >= 2 && video.videoWidth > 0) drawVideoDimmed(phase !== 'playing')
  else { ctx.fillStyle='#05070d'; ctx.fillRect(0,0,canvas.width,canvas.height) }
  if (landmarker && video.readyState >= 2 && video.videoWidth > 0) {
    const now = performance.now()
    const ready = !isMobile() || (now - lastDetectTime >= MOBILE_THROTTLE)
    if (video.currentTime !== lastVideoTime && ready) {
      lastVideoTime = video.currentTime
      if (isMobile()) lastDetectTime = now
      const src = isMobile() ? mobileSource(video) : video
      const result = landmarker.detectForVideo(src, now)
      currentLandmarks = result.landmarks?.[0] ?? []
      currentWorld = result.worldLandmarks?.[0] ?? []
    }
  }
  trackPlayer()
  if (phase === 'framing') {
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    drawViewfinder(allInFrame(currentLandmarks))
    if (allInFrame(currentLandmarks)) {
      phase = 'ready_flash'
      // A6: both close-up (upper body) and far (full body) are accepted; just tell the player which was detected.
      const m = detectBodyMode(currentLandmarks as unknown as Landmark[], 0.5, true)
      frameReadyEl.textContent = m === 'full' ? 'Full body mode' : 'Close-up mode'
      frameReadyEl.classList.add('show')
      setTimeout(() => { frameReadyEl.classList.remove('show'); phase='wave'; only(scrWave) }, 1500)
    }
  } else if (phase === 'ready_flash') {
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    drawViewfinder(true)
  } else if (phase === 'wave') {
    if (currentLandmarks.length) drawPlayerSkeleton(currentLandmarks)
    const waved = detectWave(currentLandmarks)
    const now = performance.now()
    scrWave.style.setProperty('--prog', String(waveStartMs ? Math.min(1, (now - waveStartMs) / WAVE_HOLD_MS) : 0))
    scrWave.style.setProperty('--beat', beatPulse(now / 1000, BPM).toFixed(3))
    if (waved) { phase='countdown'; runCountdown() }
  } else if (phase === 'countdown') {
    const t = (performance.now() - countStartMs) / 1000
    scrCountdown.style.setProperty('--beat', beatPulse(t, BPM).toFixed(3))
    scrCountdown.style.setProperty('--prog', (1 - beatPhase(t, BPM)).toFixed(3))
  } else if (phase === 'playing' && creating) {
    const at = gameAudio.currentTime * BPM / 60
    const due = createdFrames.length ? createdFrames[createdFrames.length-1].beat + .5 : 0
    if (at >= due && currentWorld.length >= 33) createdFrames.push({ beat: Math.round(at*100)/100, landmarks: packPose(currentWorld as WLandmark[]) })
    $('#hud-combo').textContent = Math.max(0, Math.ceil(CREATE_BEATS - at)) + ' beats left'
    if (at >= CREATE_BEATS) finishCreating()
  } else if (phase === 'playing') {
    scrGame.style.setProperty('--beat', beatPulse(gameAudio.currentTime, BPM).toFixed(3))
    const beat = Math.floor(gameAudio.currentTime * BPM / 60)
    const ref = getRefFrame(gameAudio.currentTime, 0)
    if (ref) drawRefSkeleton(ref)
    // Score each NEW detection against the ghost on screen now and 300ms ago (reaction time).
    if (currentWorld.length && currentWorld !== lastScoredWorld) {
      lastScoredWorld = currentWorld
      for (const lead of [0, -300]) {
        const target = getRefFrame(gameAudio.currentTime, lead)
        if (!target) continue
        const r = scoreBeat(currentWorld, target as WLandmark[])
        if (lead === 0) { if (r.mode === 'full') fullBeats++; else upperBeats++ }
        if (r.score > beatBest) beatBest = r.score  // best of the beat = timing leniency
      }
    }
    if (beat !== lastBeat) {
      if (lastBeat >= 0) {   // bank the finished beat
        scoreTotal += beatBest; beatsScored++; combo = nextCombo(combo, beatBest); maxCombo = Math.max(maxCombo, combo)
        const points = Math.round(beatBest), grade = gradeFor(beatBest)
        if (grade) pop($('#hud-points'), ['+' + points, grade])
        const words = calloutFor(beatsScored, combo, beatBest)
        if (words) pop(motivatorEl, words)
      }
      beatBest = 0
      lastBeat = beat
      gameScore = Math.round(scoreTotal)
      hudDots.forEach((d, i) => d.classList.toggle('on', i === beat % 4))
      hudAccEl.textContent = accuracyPct() + '%'
      hudComboEl.textContent = combo >= 3 ? combo + ' combo' : ''
      hudScoreEl.textContent = String(gameScore)
      if (beat % 8 === 0) maybeSnapshot()
    }
    gameDurationSec = (performance.now() - gameStartTime) / 1000
    const last = chosenDance?.keyframes[chosenDance.keyframes.length-1].beat
    if (gameAudio.ended || (last !== undefined && gameAudio.currentTime * BPM / 60 >= last)) { gameAudio.pause(); endGame() }
  }
  if (phase !== 'ended') rafId = requestAnimationFrame(gameLoop)
}
/** Average accuracy 0-100 over the beats banked so far. */
function accuracyPct(): number { return beatsScored > 0 ? Math.round(scoreTotal / beatsScored) : 0 }
/** Level from accuracy (A5). Standing still on the bundled dance averages ~47, so NOOB covers that. */
/** Mode the player mostly danced in (A6). */
function modeLabel(): string { return fullBeats > upperBeats ? 'Full body' : 'Close-up' }
function levelFor(acc: number): string { return acc < 50 ? 'NOOB' : acc < 65 ? 'VIBER' : acc < 80 ? 'PRO' : 'LEGEND' }
function formatDuration(sec: number): string {
  const m=Math.floor(sec/60), s2=Math.floor(sec%60)
  return m>0 ? m+'m '+s2+'s' : s2+'s'
}

function runCountdown() {
  only(scrCountdown)
  countStartMs = performance.now()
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
      pop(motivatorEl, creating ? ['YOUR', 'MOVES!'] : ['LET’S', 'DANCE!'])
      scrGame.classList.toggle('creating', creating)
      if (!creating) startReplay(canvas, gameAudio)
    }, BEAT_MS) }
  }
  tick()
}

function finishCreating() {
  phase = 'ended'; creating = false; gameAudio.pause()
  scrGame.classList.remove('creating')
  const box = Object.assign(document.createElement('div'), { className: 'sheet name-sheet' })
  const enough = createdFrames.length >= 16
  box.innerHTML = `<div class="sheet-panel" role="dialog" aria-modal="true">
    <h2>${enough ? 'Name your dance' : 'We could not see you'}</h2>
    <p id="name-note">${enough ? '3 to 30 characters. Saved on this phone only.' : 'Keep your shoulders in view and try again.'}</p>
    ${enough ? `<input id="dance-name" maxlength="30" autocomplete="off" aria-label="Dance name">${online ? '<label class="pub"><input type="checkbox" id="dance-public" checked> Share in the public gallery (movement only, no video)</label>' : ''}<button class="neon-btn neon-btn--primary" id="name-save" type="button">Save dance</button>` : ''}
    <a href="/">Cancel</a></div>`
  document.body.append(box)
  box.querySelector('#name-save')?.addEventListener('click', async () => {
    const name = cleanName(box.querySelector<HTMLInputElement>('#dance-name')!.value)
    const note = box.querySelector('#name-note')!
    if (!name) { note.textContent = 'Pick another name (3 to 30 characters).'; return }
    const id = 'my-' + Date.now().toString(36)
    if (!storeDances([{ v: 1, id, name, bpm: BPM, createdAt: Date.now(), keyframes: createdFrames }, ...myDances()])) { note.textContent = 'This phone has no room to save it.'; return }
    if (online && box.querySelector<HTMLInputElement>('#dance-public')?.checked) {
      note.textContent = 'Publishing…'
      try { const { id: remoteId } = await publishDance(name, createdFrames, BPM); storeDances(myDances().map(d => d.id === id ? { ...d, remoteId } : d)) }
      catch (e) { note.textContent = (e as { status?: number }).status === 429 ? 'Too many dances this hour. It is saved on your phone only.' : 'Could not publish. It is saved on your phone only.'; await new Promise(r => setTimeout(r, 2200)) }
    }
    location.href = '/gallery.html?tab=mine'
  })
}

async function endGame() {
  replayFile = await stopReplay()
  const video_ = $('#end-video') as HTMLVideoElement
  URL.revokeObjectURL(video_.src)
  video_.hidden = !replayFile
  $('#end-card').classList.toggle('show', !replayFile)
  $('#btn-download').setAttribute('aria-label', replayFile?.type === 'video/mp4' ? 'Download video' : 'Download card'); $('#sheet').hidden = true
  if (replayFile) { video_.src = URL.createObjectURL(replayFile); video_.play().catch(() => {}) }
  phase = 'ended'
  gameAudio.pause()
  cancelAnimationFrame(rafId)
  gameDurationSec = (performance.now() - gameStartTime) / 1000
  const from = performance.now()
  const countUp = (now: number) => {
    const k = Math.max(0, Math.min(1, (now - from - 300) / 900))
    endScoreEl.textContent = String(Math.round(gameScore * k))
    if (k < 1 && phase === 'ended') requestAnimationFrame(countUp)
  }
  requestAnimationFrame(countUp)
  $('#end-level').textContent = levelFor(accuracyPct())
  $('#end-acc').textContent = accuracyPct() + '%'
  $('#end-combo').textContent = String(maxCombo)
  endMetaEl.textContent = modeLabel() + ' • ' + formatDuration(gameDurationSec)
  await drawScoreCard()
  saveToGallery()
  only(scrEnd)
}

async function drawScoreCard() {
  const sc = document.querySelector<HTMLCanvasElement>("#end-card")!
  const dpr = window.devicePixelRatio || 1
  sc.width = 400*dpr; sc.height = 600*dpr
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
    ov.addColorStop(0,'rgba(10,0,20,.7)'); ov.addColorStop(0.4,'rgba(10,0,20,.2)'); ov.addColorStop(1,'rgba(10,0,20,.95)')
    c.fillStyle=ov; c.fillRect(0,0,400,600)
  }
  c.textAlign='center'
  c.fillStyle='#fff'; c.font='italic 900 20px system-ui'
  c.fillText('DANCE DANCE RESURRECTION',200,48)
  c.shadowColor='#ff2bd6'; c.shadowBlur=24
  c.fillStyle='#ffe94d'; c.font='italic 900 56px system-ui'
  c.fillText(levelFor(accuracyPct()),200,140)
  const holo = c.createLinearGradient(80,0,320,0)
  holo.addColorStop(0,'#00e5ff'); holo.addColorStop(.5,'#fff'); holo.addColorStop(1,'#ff2bd6')
  c.fillStyle=holo; c.font='italic 900 104px system-ui'
  c.fillText(String(gameScore),200,250,360)
  c.shadowBlur=0
  const stats=[['ACCURACY',accuracyPct()+'%'],['BEST COMBO',String(maxCombo)],['TIME',formatDuration(gameDurationSec)]]
  stats.forEach(([label,val],i)=>{
    const x=70+i*130
    c.fillStyle='#fff'; c.font='italic 900 30px system-ui'
    c.fillText(val,x,510)
    c.fillStyle='rgba(255,255,255,.6)'; c.font='bold 11px system-ui'
    c.fillText(label,x,532)
  })
  c.fillStyle='rgba(255,255,255,.5)'; c.font='12px system-ui'
  c.fillText(location.hostname,200,578)
}

document.querySelector('#end-video')!.addEventListener('click',e=>{ const v = e.target as HTMLVideoElement; v.muted = !v.muted })
document.querySelector('#btn-download')!.addEventListener('click',()=>{
  if (replayFile?.type === 'video/mp4') { Object.assign(document.createElement('a'), { href: ($('#end-video') as HTMLVideoElement).src, download: replayFile.name }).click(); return }
  const sc = document.querySelector<HTMLCanvasElement>('#end-card')!
  Object.assign(document.createElement('a'), { href: sc.toDataURL('image/jpeg',0.9), download: 'ddr-score.jpg' }).click()
  if (replayFile) alert('This browser cannot make MP4 video, so your score card was saved instead.')
})
const challengeLink = () => chosenDance?.remote ? `${location.origin}/?dance=${encodeURIComponent(chosenDance.id)}` : location.origin
const challengeText = () => 'I scored '+gameScore+' points ('+accuracyPct()+'% accuracy)! Can you beat me?'
function openSheet(title: string, text: string, links: boolean) {
  $('#sheet-title').textContent = title; $('#sheet-text').textContent = text
  $('#sheet-links').hidden = !links; $('#sheet').hidden = false
}
function challengeFriend() {
  if (chosenDance?.remote) bump(chosenDance.id, 'challenge')
  const text = encodeURIComponent(challengeText()), url = encodeURIComponent(challengeLink())
  $('#to-whatsapp').setAttribute('href', `https://wa.me/?text=${text}%20${url}`)
  $('#to-facebook').setAttribute('href', `https://www.facebook.com/sharer/sharer.php?u=${url}`)
  $('#to-x').setAttribute('href', `https://x.com/intent/post?text=${text}&url=${url}`)
  $('#to-more').hidden = !navigator.share
  $('#to-copy').textContent = 'Copy link'
  openSheet('Challenge a friend', challengeText(), true)
}
$('#to-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(challengeText() + ' ' + challengeLink()); $('#to-copy').textContent = 'Copied' }
  catch { $('#to-copy').textContent = challengeLink() }
})
/** The phone's own share menu: the only route that can attach the video itself. */
$('#to-more').addEventListener('click', async () => {
  const data: ShareData = { title: 'Dance Dance Resurrection', text: challengeText(), url: challengeLink() }
  if (replayFile?.type === 'video/mp4' && navigator.canShare?.({ files: [replayFile] })) data.files = [replayFile]
  try { await navigator.share(data) } catch { /* share menu closed */ }
})
/** Video plus web link through the phone's share menu; without one, the link choices. */
$('#btn-share-video').addEventListener('click', async () => {
  const file = replayFile?.type === 'video/mp4' ? replayFile : null
  if (file && navigator.canShare?.({ files: [file] })) {
    // the link also goes in the text because some apps drop the url field when a file is attached
    try { await navigator.share({ files: [file], text: challengeText() + ' ' + challengeLink() }) } catch { /* closed */ }
  } else challengeFriend()
})
$('#sheet-close').addEventListener('click', () => { $('#sheet').hidden = true })
$('#btn-create').addEventListener('click', () => { ($('#end-video') as HTMLVideoElement).pause(); creating = true; createdFrames = []; startGame() })
document.querySelector('#btn-challenge')!.addEventListener('click', challengeFriend)
document.querySelector('#btn-replay')!.addEventListener('click', () => { ($('#end-video') as HTMLVideoElement).pause(); creating = false; startGame() })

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

only(scrLanding);
