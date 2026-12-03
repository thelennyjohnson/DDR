import './style.css'
import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision'

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <video id="camera" playsinline muted autoplay></video>
  <canvas id="stage"></canvas>

  <div id="overlay" class="overlay">
    <h1 class="title">DDR</h1>
    <p class="subtitle">Camera pose test</p>
    <button id="start" class="start" type="button">Start</button>
    <p id="status" class="status" hidden></p>
  </div>
`

const video = document.querySelector<HTMLVideoElement>('#camera')!
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const ctx = canvas.getContext('2d')!

const overlay = document.querySelector<HTMLDivElement>('.overlay')!
const startBtn = document.querySelector<HTMLButtonElement>('#start')!
const statusEl = document.querySelector<HTMLParagraphElement>('#status')!

const CYAN = '#00e5ff'

let landmarker: PoseLandmarker | null = null
let running = false
let lastVideoTime = -1

function showStatus(message: string) {
  statusEl.textContent = message
  statusEl.hidden = false
  startBtn.disabled = true
  startBtn.classList.add('disabled')
}

async function startCamera(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: 1080 },
        height: { ideal: 1920 },
      },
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
  try {
    const vision = await FilesetResolver.forVisionTasks('/mediapipe')
    landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/models/pose_landmarker_lite.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
    })
    return true
  } catch (err) {
    console.error(err)
    showStatus('Failed to load the pose model. Please reload the page.')
    return false
  }
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * dpr)
  canvas.height = Math.round(window.innerHeight * dpr)
}

// Cover-fit transform from video pixels to canvas pixels, with mirroring.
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
  ctx.scale(-1, 1) // mirror the selfie view
  ctx.drawImage(video, (cw - vw) / 2, (ch - vh) / 2, vw, vh)
  ctx.restore()

  // dimming layer
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.fillRect(0, 0, cw, ch)
}

const BONES: ReadonlyArray<readonly [number, number]> = [
  // torso
  [11, 12], [11, 23], [12, 24], [23, 24],
  // left arm
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  // right arm
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  // face sides
  [0, 9], [9, 10],
  // left leg
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  // right leg
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
]

function drawSkeleton(landmarks: NormalizedLandmark[]) {
  if (landmarks.length < 33) return
  const t = coverTransform()
  const pts = landmarks.map((p) => t.toCanvas(p))

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // glow
  ctx.shadowColor = CYAN
  ctx.shadowBlur = 18

  // soft underlay stroke
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)'
  ctx.lineWidth = 10
  for (const [a, b] of BONES) {
    ctx.beginPath()
    ctx.moveTo(pts[a].x, pts[a].y)
    ctx.lineTo(pts[b].x, pts[b].y)
    ctx.stroke()
  }

  // main bone stroke
  ctx.strokeStyle = CYAN
  ctx.lineWidth = 4
  for (const [a, b] of BONES) {
    ctx.beginPath()
    ctx.moveTo(pts[a].x, pts[a].y)
    ctx.lineTo(pts[b].x, pts[b].y)
    ctx.stroke()
  }

  // joints
  ctx.fillStyle = CYAN
  for (let i = 0; i < pts.length; i++) {
    if (landmarks[i].visibility !== undefined && landmarks[i].visibility! < 0.3) continue
    ctx.beginPath()
    ctx.arc(pts[i].x, pts[i].y, i === 0 ? 8 : 6, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

function loop() {
  if (!running) return
  drawVideoDimmed()

  if (landmarker && video.readyState >= 2 && video.videoWidth > 0) {
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime
      const result = landmarker.detectForVideo(video, performance.now())
      if (result.landmarks && result.landmarks.length > 0) {
        drawSkeleton(result.landmarks[0])
      }
    }
  }
  requestAnimationFrame(loop)
}

startBtn.addEventListener('click', async () => {
  startBtn.disabled = true
  startBtn.textContent = 'Loading…'

  const cameraOk = await startCamera()
  if (!cameraOk) return

  const modelOk = await loadLandmarker()
  if (!modelOk) return

  resizeCanvas()
  window.addEventListener('resize', resizeCanvas)

  overlay.classList.add('hidden')
  running = true
  requestAnimationFrame(loop)
})

// Keep the canvas sized before start too, so there is no flash of garbage.
resizeCanvas()
window.addEventListener('resize', () => {
  if (!running) resizeCanvas()
})
