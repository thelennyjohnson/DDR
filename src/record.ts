/**
 * Hidden /record page — choreography recording studio.
 *
 * - Plays public/audio/song.mp3 at 0.6x speed with the camera on.
 * - Tracks beats at BPM 100 (beat index derived from song position).
 * - At every 2nd beat, saves the average of the last 5 detected pose
 *   frames (world landmarks + computed joint angles) as a keyframe.
 * - When the song ends, offers choreography.json download.
 * - Replay mode plays the keyframes back as an interpolated skeleton
 *   (either the fresh recording or a previously saved JSON file).
 *
 * Reachable at /record.html (not linked from the main page).
 */

import './style.css'
import './record.css'
import { inject } from '@vercel/analytics'

inject()
import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision'
import {
  computeJointAngles,
  parseChoreography,
  type Choreography,
  type JointName,
  type Keyframe,
  type Landmark,
  type WorldLandmarks,
} from './core'

// ---------------------------------------------------------------------------
// Mobile device detection
// ---------------------------------------------------------------------------

function isMobile(): boolean {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
}

// ---------------------------------------------------------------------------
// Mobile input downscaling
// ---------------------------------------------------------------------------

const MOBILE_MAX_DETECT_WIDTH  = 480
const MOBILE_MAX_DETECT_HEIGHT = 640
const MOBILE_MIN_DETECT_INTERVAL_MS = 66  // ≈15 fps

let offscreenCanvas: OffscreenCanvas | HTMLCanvasElement | null = null
let offscreenCtx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null

function getMobileDetectSource(
  video: HTMLVideoElement,
): OffscreenCanvas | HTMLCanvasElement {
  const scale = Math.min(
    1,
    MOBILE_MAX_DETECT_WIDTH  / video.videoWidth,
    MOBILE_MAX_DETECT_HEIGHT / video.videoHeight,
  )
  const w = Math.round(video.videoWidth  * scale)
  const h = Math.round(video.videoHeight * scale)

  if (!offscreenCanvas || offscreenCanvas.width !== w || offscreenCanvas.height !== h) {
    offscreenCanvas = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h })
    offscreenCtx = offscreenCanvas.getContext('2d') as
      OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D
  }

  offscreenCtx!.drawImage(video, 0, 0, w, h)
  return offscreenCanvas
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const BPM = 127
const SPEED = 1.0
const SMOOTH_FRAMES = 5
/** Real-time seconds per song beat at the slowed playback speed. */
const SONG_CLIP_START = 0       // seconds into the song to begin recording
const SONG_CLIP_DURATION = 60   // record this many seconds
const DANCE_KEY = 'ddr_choreo_v1'
const FADE_DURATION = 2         // seconds of audio fade-out before stopping
const SONG_URL = '/audio/song.mp3'
const WALL_SECONDS_PER_BEAT = 60 / BPM / SPEED

const CYAN = '#00e5ff'
const MAGENTA = '#ff2bd6'

const BONES: ReadonlyArray<readonly [number, number]> = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  [0, 9], [9, 10],
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
]

// ---------------------------------------------------------------------------
// DOM setup
// ---------------------------------------------------------------------------

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <video id="camera" playsinline muted autoplay></video>
  <canvas id="stage"></canvas>

  <div class="hud" hidden>
    <div class="panel">
      <div class="label">Beat (BPM 127)</div>
      <div class="value" id="beat-value">0</div>
    </div>
    <div class="panel">
      <div class="label">Keyframes</div>
      <div class="value" id="kf-value">0</div>
    </div>
  </div>

  <div id="overlay" class="overlay">
    <h1 class="title">DDR</h1>
    <p class="subtitle">Choreography recorder · hidden page</p>
    <div class="menu">
      <div class="row">
        <button id="record" class="start" type="button">Record</button>
        <button id="replay-file" class="start" type="button">Replay saved JSON</button>
      </div>
      <div class="row">
        <span class="linkish" id="back">back to the game</span>
      </div>
    </div>
    <p id="status" class="status" hidden></p>
  </div>

  <div id="end-overlay" class="overlay" hidden>
    <h1 class="title" style="font-size:clamp(32px,8vw,56px)">Recording complete</h1>
    <p class="subtitle" id="end-summary"></p>
    <div class="menu">
      <div class="row">
        <button id="download" class="start" type="button">Download choreography.json</button>
      </div>
      <div class="row">
        <button id="replay" class="start" type="button">Replay recording</button>
        <button id="again" class="start" type="button">Record again</button>
      </div>
    </div>
  </div>

  <input id="file-input" class="file-input" type="file" accept="application/json,.json" />
`

const video = document.querySelector<HTMLVideoElement>('#camera')!
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const ctx = canvas.getContext('2d')!

const overlay = document.querySelector<HTMLDivElement>('#overlay')!
const endOverlay = document.querySelector<HTMLDivElement>('#end-overlay')!
const hud = document.querySelector<HTMLDivElement>('.hud')!
const beatValue = document.querySelector<HTMLDivElement>('#beat-value')!
const kfValue = document.querySelector<HTMLDivElement>('#kf-value')!
const statusEl = document.querySelector<HTMLParagraphElement>('#status')!
const recordBtn = document.querySelector<HTMLButtonElement>('#record')!
const replayFileBtn = document.querySelector<HTMLButtonElement>('#replay-file')!
const fileInput = document.querySelector<HTMLInputElement>('#file-input')!
const backLink = document.querySelector<HTMLSpanElement>('#back')!
const downloadBtn = document.querySelector<HTMLButtonElement>('#download')!
const replayBtn = document.querySelector<HTMLButtonElement>('#replay')!
const againBtn = document.querySelector<HTMLButtonElement>('#again')!
const endSummary = document.querySelector<HTMLParagraphElement>('#end-summary')!

const audio = new Audio(SONG_URL)
audio.preload = 'auto'
audio.playbackRate = SPEED
audio.preservesPitch = false

// ---------------------------------------------------------------------------
// Shared camera / model state
// ---------------------------------------------------------------------------

let landmarker: PoseLandmarker | null = null
let stream: MediaStream | null = null
let lastVideoTime = -1
let lastDetectTime = 0
let rafId = 0

/** Rolling buffer of the most recent detected world-landmark frames. */
const frameBuffer: WorldLandmarks[] = []

function showStatus(message: string) {
  statusEl.textContent = message
  statusEl.hidden = false
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * dpr)
  canvas.height = Math.round(window.innerHeight * dpr)
}

async function startCamera(): Promise<boolean> {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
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
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      showStatus(
        'Camera access was denied. Allow camera permission for this site in your browser settings, then reload.',
      )
    } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      showStatus('No usable camera was found on this device.')
    } else {
      showStatus('Could not start the camera. Please reload and try again.')
    }
    return false
  }
}

async function loadLandmarker(): Promise<boolean> {
  const delegates: Array<'GPU' | 'CPU'> = isMobile() ? ['GPU', 'CPU'] : ['GPU']
  for (const delegate of delegates) {
    try {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe')
      landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/models/pose_landmarker_lite.task',
          delegate,
        },
        runningMode: 'VIDEO',
        numPoses: 1,
      })
      return true
    } catch (err) {
      if (delegate === 'CPU') {
        console.error(err)
        showStatus('Failed to load the pose model. Please reload the page.')
        return false
      }
      console.warn(`PoseLandmarker: delegate ${delegate} failed, retrying with CPU`, err)
    }
  }
  return false
}

function stopEverything() {
  cancelAnimationFrame(rafId)
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  audio.pause()
}

// ---------------------------------------------------------------------------
// Drawing helpers (camera view)
// ---------------------------------------------------------------------------

function coverTransform() {
  const cw = canvas.width
  const ch = canvas.height
  const scale = Math.max(cw / video.videoWidth, ch / video.videoHeight)
  const vw = video.videoWidth * scale
  const vh = video.videoHeight * scale
  const dx = (cw - vw) / 2
  const dy = (ch - vh) / 2
  return {
    toCanvas(p: NormalizedLandmark) {
      return {
        x: dx + (1 - p.x) * vw, // mirrored
        y: dy + p.y * vh,
      }
    },
  }
}

function drawVideoDimmed() {
  const cw = canvas.width
  const ch = canvas.height
  const scale = Math.max(cw / video.videoWidth, ch / video.videoHeight)
  const vw = video.videoWidth * scale
  const vh = video.videoHeight * scale

  ctx.save()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, cw, ch)
  ctx.translate(cw, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(video, (cw - vw) / 2, (ch - vh) / 2, vw, vh)
  ctx.restore()

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.fillRect(0, 0, cw, ch)
}

function drawSkeletonNormalized(landmarks: NormalizedLandmark[], color = CYAN) {
  if (landmarks.length < 33) return
  const t = coverTransform()
  const pts = landmarks.map((p) => t.toCanvas(p))

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = color
  ctx.shadowBlur = 18

  ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)'
  ctx.lineWidth = 10
  for (const [a, b] of BONES) {
    ctx.beginPath()
    ctx.moveTo(pts[a].x, pts[a].y)
    ctx.lineTo(pts[b].x, pts[b].y)
    ctx.stroke()
  }

  ctx.strokeStyle = color
  ctx.lineWidth = 4
  for (const [a, b] of BONES) {
    ctx.beginPath()
    ctx.moveTo(pts[a].x, pts[a].y)
    ctx.lineTo(pts[b].x, pts[b].y)
    ctx.stroke()
  }

  ctx.fillStyle = color
  for (let i = 0; i < pts.length; i++) {
    if (landmarks[i].visibility !== undefined && landmarks[i].visibility! < 0.3) continue
    ctx.beginPath()
    ctx.arc(pts[i].x, pts[i].y, i === 0 ? 8 : 6, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

/** Fit transform for replaying world landmarks (meters, hip-centered). */
function worldFit(frames: WorldLandmarks[]) {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const f of frames) {
    for (const p of f) {
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.y < minY) minY = p.y
      if (p.y > maxY) maxY = p.y
    }
  }
  const w = Math.max(maxX - minX, 0.05)
  const h = Math.max(maxY - minY, 0.05)
  const cw = canvas.width
  const ch = canvas.height
  const margin = 0.85
  const s = Math.min((cw * margin) / w, (ch * margin) / h)
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  return (p: Landmark) => ({
    // mirrored so the skeleton faces the player like the selfie view
    x: cw / 2 - (p.x - cx) * s,
    y: ch / 2 + (p.y - cy) * s,
  })
}

function drawSkeletonWorld(
  landmarks: WorldLandmarks,
  fit: (p: Landmark) => { x: number; y: number },
  color = MAGENTA,
) {
  if (landmarks.length < 33) return
  const pts = landmarks.map(fit)

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = color
  ctx.shadowBlur = 20

  ctx.strokeStyle = 'rgba(255, 43, 214, 0.3)'
  ctx.lineWidth = 12
  for (const [a, b] of BONES) {
    ctx.beginPath()
    ctx.moveTo(pts[a].x, pts[a].y)
    ctx.lineTo(pts[b].x, pts[b].y)
    ctx.stroke()
  }

  ctx.strokeStyle = color
  ctx.lineWidth = 4
  for (const [a, b] of BONES) {
    ctx.beginPath()
    ctx.moveTo(pts[a].x, pts[a].y)
    ctx.lineTo(pts[b].x, pts[b].y)
    ctx.stroke()
  }

  ctx.fillStyle = color
  for (let i = 0; i < pts.length; i++) {
    ctx.beginPath()
    ctx.arc(pts[i].x, pts[i].y, i === 0 ? 8 : 6, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

// ---------------------------------------------------------------------------
// Keyframe capture
// ---------------------------------------------------------------------------

/** Element-wise average of the buffered frames (all 33 landmarks). */
function averageBuffer(): WorldLandmarks | null {
  if (frameBuffer.length === 0) return null
  const n = frameBuffer.length
  const avg: WorldLandmarks = new Array(33)
  for (let i = 0; i < 33; i++) {
    let x = 0
    let y = 0
    let z = 0
    let vis = 0
    for (const frame of frameBuffer) {
      const p = frame[i]
      if (!p) continue
      x += p.x
      y += p.y
      z += p.z
      vis += p.visibility
    }
    avg[i] = { x: x / n, y: y / n, z: z / n, visibility: vis / n }
  }
  return avg
}

function makeKeyframe(beat: number, world: WorldLandmarks): Keyframe {
  const rawAngles = computeJointAngles(world)
  const angles: Partial<Record<JointName, number>> = {}
  for (const [joint, deg] of Object.entries(rawAngles) as [JointName, number | null][]) {
    if (deg !== null) angles[joint] = Math.round(deg * 10) / 10
  }
  const landmarks = world.map((p) => ({
    x: Math.round(p.x * 10000) / 10000,
    y: Math.round(p.y * 10000) / 10000,
    z: Math.round(p.z * 10000) / 10000,
    visibility: Math.round(p.visibility * 1000) / 1000,
  }))
  return { beat, angles, landmarks }
}

function toDownloadJson(c: Choreography): unknown {
  return {
    songBpm: c.songBpm,
    keyframes: c.keyframes.map((kf) => ({
      beat: kf.beat,
      angles: kf.angles,
      ...(kf.landmarks ? { landmarks: kf.landmarks } : {}),
    })),
  }
}

// ---------------------------------------------------------------------------
// Recording session
// ---------------------------------------------------------------------------

const recorded: Keyframe[] = []
let lastBeatSeen = -1
let capturing = false

function flashBeat() {
  beatValue.classList.add('flash')
  setTimeout(() => beatValue.classList.remove('flash'), 220)
}

function captureEvenBeat(beat: number) {
  const world = averageBuffer()
  if (!world) return
  recorded.push(makeKeyframe(beat, world))
  kfValue.textContent = String(recorded.length)
  flashBeat()
}

function recordLoop() {
  drawVideoDimmed()

  // Detect pose on each new camera frame.
  if (landmarker && video.readyState >= 2 && video.videoWidth > 0) {
    const now = performance.now()
    const mobileReady = !isMobile() || (now - lastDetectTime >= MOBILE_MIN_DETECT_INTERVAL_MS)

    if (video.currentTime !== lastVideoTime && mobileReady) {
      lastVideoTime = video.currentTime
      if (isMobile()) lastDetectTime = now

      const source = isMobile() ? getMobileDetectSource(video) : video
      const result = landmarker.detectForVideo(source, now)
      if (result.worldLandmarks && result.worldLandmarks.length > 0) {
        const world: WorldLandmarks = result.worldLandmarks[0].map((p) => ({
          x: p.x,
          y: p.y,
          z: p.z,
          visibility: p.visibility ?? 1,
        }))
        frameBuffer.push(world)
        if (frameBuffer.length > SMOOTH_FRAMES) frameBuffer.shift()
      }
      if (result.landmarks && result.landmarks.length > 0) {
        drawSkeletonNormalized(result.landmarks[0])
      }
    }
  }

  // Beat tracking from the (slowed) song timeline.
  const beat = Math.floor(audio.currentTime * (BPM / 60))
  if (beat > lastBeatSeen) {
    for (let b = lastBeatSeen + 1; b <= beat; b++) {
      if (b >= 0 && b % 4 === 0) captureEvenBeat(b)
    }
    lastBeatSeen = beat
    beatValue.textContent = String(beat)
  }

  if (capturing) rafId = requestAnimationFrame(recordLoop)
}

async function startRecordingSession() {
  recorded.length = 0
  frameBuffer.length = 0
  lastBeatSeen = -1
  capturing = true

  resizeCanvas()

  // Start audio immediately while the user gesture is still active
  audio.currentTime = SONG_CLIP_START
  audio.playbackRate = SPEED
  const audioPlayPromise = audio.play()

  const cameraOk = await startCamera()
  if (!cameraOk) { audio.pause(); return }
  const modelOk = await loadLandmarker()
  if (!modelOk) { audio.pause(); return }

  // Start render loop
  rafId = requestAnimationFrame(recordLoop)

  try {
    await audioPlayPromise
  } catch (err) {
    console.error(err)
    showStatus(`Could not play the song from ${SONG_URL}. Check that the file exists.`)
    stopEverything()
    capturing = false
    return
  }

  hud.hidden = false
  overlay.classList.add('hidden')
  endOverlay.classList.add('hidden')

  // Stop after SONG_CLIP_DURATION seconds with a short fade-out.
  const clipEndMs = (SONG_CLIP_DURATION - FADE_DURATION) * 1000
  void setTimeout(() => {
    const startVol = audio.volume
    const steps = 20
    let step = 0
    const fadeInterval = setInterval(() => {
      step++
      audio.volume = Math.max(0, startVol * (1 - step / steps))
      if (step >= steps) {
        clearInterval(fadeInterval)
        audio.pause()
        audio.volume = startVol
        finishRecording()
      }
    }, (FADE_DURATION * 1000) / steps)
  }, clipEndMs)

  function finishRecording() {
    capturing = false
    stopEverything()
    hud.hidden = true
    ctx.fillStyle = '#05070d'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const scored = recorded.reduce((n, kf) => n + Object.keys(kf.angles).length, 0)
    endSummary.textContent =
      recorded.length > 0
        ? recorded.length + ' keyframes captured over beats 0\u2013' + recorded[recorded.length - 1].beat + ' (' + scored + ' joint angles total).'
        : 'No keyframes were captured \u2014 was the camera seeing you?'
    // Auto-save to localStorage so the game picks it up immediately
    try {
      const data = { songBpm: BPM, keyframes: recorded.map(kf => ({
        beat: kf.beat, angles: kf.angles,
        ...(kf.landmarks ? { landmarks: kf.landmarks } : {}),
      })) }
      localStorage.setItem(DANCE_KEY, JSON.stringify(data))
      console.log('[DDR] Saved to localStorage:', data.keyframes.length, 'keyframes')
    } catch (e) { console.warn('[DDR] localStorage save failed:', e) }
    endOverlay.classList.remove('hidden')
  }

  // Also handle natural end of file (clip runs past end of song).
  audio.onended = finishRecording
}


// ---------------------------------------------------------------------------
// Replay session
// ---------------------------------------------------------------------------

let replaying = false

function lerpLandmarks(a: WorldLandmarks, b: WorldLandmarks, t: number): WorldLandmarks {
  return a.map((pa, i) => {
    const pb = b[i] ?? pa
    return {
      x: pa.x + (pb.x - pa.x) * t,
      y: pa.y + (pb.y - pa.y) * t,
      z: pa.z + (pb.z - pa.z) * t,
      visibility: pa.visibility + (pb.visibility - pa.visibility) * t,
    }
  })
}

function frameForBeat(choreo: Choreography, beat: number): WorldLandmarks | null {
  const kfs = choreo.keyframes
  if (kfs.length === 0) return null
  const withLm = kfs.filter((k) => k.landmarks && k.landmarks.length >= 33)
  if (withLm.length === 0) return null

  if (beat <= withLm[0].beat) return withLm[0].landmarks!
  if (beat >= withLm[withLm.length - 1].beat) return withLm[withLm.length - 1].landmarks!

  for (let i = 0; i < withLm.length - 1; i++) {
    const a = withLm[i]
    const b = withLm[i + 1]
    if (beat >= a.beat && beat <= b.beat) {
      const t = (beat - a.beat) / (b.beat - a.beat)
      return lerpLandmarks(a.landmarks!, b.landmarks!, t)
    }
  }
  return withLm[withLm.length - 1].landmarks!
}

function startReplaySession(choreo: Choreography) {
  resizeCanvas()
  overlay.classList.add('hidden')
  endOverlay.classList.add('hidden')
  hud.hidden = false
  kfValue.textContent = String(choreo.keyframes.length)

  const fit = worldFit(
    choreo.keyframes.filter((k) => k.landmarks).map((k) => k.landmarks!),
  )

  let t0 = performance.now()
  const totalBeats = Math.max(choreo.keyframes[choreo.keyframes.length - 1]?.beat ?? 0, 1)

  replaying = true

  // Reprise the song at the same slowed speed so the pace matches.
  audio.currentTime = 0
  audio.playbackRate = SPEED
  audio.play().catch((err) => console.warn('Replay without audio:', err))

  const replayLoop = () => {
    if (!replaying) return

    const elapsed = (performance.now() - t0) / 1000
    const beat = Math.min(elapsed / WALL_SECONDS_PER_BEAT, totalBeats)
    beatValue.textContent = String(Math.floor(beat))

    ctx.fillStyle = '#05070d'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const frame = frameForBeat(choreo, beat)
    if (frame) drawSkeletonWorld(frame, fit)

    // Beat flash on keyframe boundaries.
    if (Math.floor(beat) % 2 === 0 && beat % 2 < 0.08) flashBeat()

    if (beat < totalBeats) {
      rafId = requestAnimationFrame(replayLoop)
    } else {
      finishReplay()
    }
  }
  rafId = requestAnimationFrame(replayLoop)

  const finishReplay = () => {
    replaying = false
    audio.pause()
    hud.hidden = true
    ctx.fillStyle = '#05070d'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    endSummary.textContent = `Replay finished · ${choreo.keyframes.length} keyframes.`
    downloadBtn.hidden = true
    replayBtn.textContent = 'Replay again'
    endOverlay.classList.remove('hidden')
  }
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

recordBtn.addEventListener('click', async () => {
  recordBtn.disabled = true
  recordBtn.textContent = 'Loading…'
  downloadBtn.hidden = false
  replayBtn.textContent = 'Replay recording'
  await startRecordingSession()
  recordBtn.disabled = false
  recordBtn.textContent = 'Record'
})

downloadBtn.addEventListener('click', () => {
  const choreo: Choreography = { songBpm: BPM, keyframes: recorded }
  // Validate our own output through the core parser before saving.
  try {
    parseChoreography(toDownloadJson(choreo))
  } catch (err) {
    console.error(err)
    showStatus('The recording failed validation and was not downloaded. See console.')
    return
  }
  const blob = new Blob([JSON.stringify(toDownloadJson(choreo), null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'choreography.json'
  a.click()
  URL.revokeObjectURL(url)
})

replayBtn.addEventListener('click', () => {
  if (recorded.length === 0) return
  startReplaySession({ songBpm: BPM, keyframes: recorded })
})

replayFileBtn.addEventListener('click', () => fileInput.click())

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0]
  fileInput.value = ''
  if (!file) return
  try {
    const doc = JSON.parse(await file.text())
    const choreo = parseChoreography(doc)
    if (!choreo.keyframes.some((k) => k.landmarks)) {
      showStatus('That file has no landmarks, so there is nothing to animate.')
      return
    }
    startReplaySession(choreo)
  } catch (err) {
    console.error(err)
    showStatus(err instanceof Error ? err.message : 'Could not parse that JSON file.')
  }
})

againBtn.addEventListener('click', () => {
  endOverlay.classList.add('hidden')
  overlay.classList.remove('hidden')
})

backLink.addEventListener('click', () => {
  window.location.href = '/'
})

window.addEventListener('resize', () => resizeCanvas())
resizeCanvas()
