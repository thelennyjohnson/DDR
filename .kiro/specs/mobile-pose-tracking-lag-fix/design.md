# Mobile Pose Tracking Lag Fix — Bugfix Design

## Overview

Mobile Chrome (Android/iOS) processes high-resolution camera frames at full resolution on every `requestAnimationFrame` tick. The MediaPipe `pose_landmarker_lite` model is not fast enough to keep up on mobile hardware at full frame dimensions, so frames queue up and the skeleton overlay visibly lags user movement.

The fix applies four targeted changes in `src/main.ts` and `src/record.ts`:

1. **Input downscaling** — draw each video frame into a small off-screen canvas before passing it to `detectForVideo`, reducing pixel count by roughly 10×.
2. **Frame-rate throttling** — on mobile, skip frames so detection runs at ≤15 fps instead of trying to match the 60 fps `requestAnimationFrame` rate.
3. **Delegate selection** — attempt `GPU` initialization, fall back to `CPU` if it fails; on mobile this avoids hanging on a constrained GPU context.
4. **Video constraints** — request lower camera resolution on mobile so the source frames are smaller and the browser's decode cost is reduced.
5. **Coordinate remapping** — when a downscaled canvas is used as the detection input, the normalized landmarks it returns still map correctly back to the display canvas because they are already normalized (0–1) relative to the input image; no additional math is needed beyond the existing `coverTransform`.

Desktop behavior is unchanged: detection continues to use the live `video` element, full resolution, `GPU` delegate, and uncapped frame rate.

---

## Glossary

- **Bug_Condition (C)**: Running `detectForVideo` on mobile Chrome with the raw `video` element at full camera resolution on every rAF tick.
- **Property (P)**: The skeleton overlay updates responsively (each detection completes before the next frame arrives) with accurate landmark coordinates on the display canvas.
- **Preservation**: All desktop behaviors, selfie mirroring, landmark coordinate accuracy, canvas rendering quality, and existing API contracts remain unchanged.
- **`detectForVideo(source, timestamp)`**: The MediaPipe synchronous detection call in both `src/main.ts` and `src/record.ts` that takes an `HTMLVideoElement` or `HTMLCanvasElement` as its image source.
- **`isMobile()`**: A runtime helper that returns `true` on Android/iOS Chrome. Used to gate every mobile-specific code path.
- **Off-screen canvas**: A `OffscreenCanvas` or plain `HTMLCanvasElement` that is never added to the DOM; used solely as a resized source for `detectForVideo`.
- **`coverTransform()`**: The existing function in both files that maps normalized landmarks to display canvas pixels using the video's intrinsic dimensions.

---

## Bug Details

### Bug Condition

The bug manifests when `detectForVideo` is called with a full-resolution `HTMLVideoElement` as source on a mobile device. Mobile front cameras commonly produce 1080 × 1920 px or higher frames. At that resolution, the lite pose model takes 150–300 ms per frame on mobile hardware, while `requestAnimationFrame` fires every ~16 ms (60 Hz). The resulting detection backlog causes landmark positions to reflect poses from hundreds of milliseconds ago.

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input — { device: "mobile" | "desktop", videoWidth: number, videoHeight: number,
                   delegate: "GPU" | "CPU", detectionIntervalMs: number }
  OUTPUT: boolean

  RETURN input.device = "mobile"
         AND input.videoWidth * input.videoHeight > MOBILE_DETECT_MAX_PIXELS
         AND input.detectionIntervalMs < MOBILE_MIN_DETECTION_INTERVAL_MS
END FUNCTION

// Constants
MOBILE_DETECT_MAX_PIXELS        = 480 * 640   // 307 200 px — largest input that stays fast
MOBILE_MIN_DETECTION_INTERVAL_MS = 66          // ≈15 fps minimum gap between detections
```

### Examples

- **Example 1 — high-resolution source, every rAF (buggy)**
  Device: Android Chrome; camera: 1080 × 1920. Detection called at 60 fps.
  _Actual_: each call takes ~200 ms; skeleton lags 500 ms+ behind movement.
  _Expected_: skeleton tracks movement with <100 ms latency.

- **Example 2 — downscaled source, throttled to 15 fps (fixed)**
  Device: Android Chrome; off-screen canvas: 360 × 640. Detection called at ≤15 fps.
  _Actual_: each call takes ~30–50 ms; skeleton stays within one detection interval.
  _Expected_: same sub-100 ms latency at good landmark accuracy.

- **Example 3 — desktop, unchanged (preserved)**
  Device: macOS Chrome; camera: 1280 × 720. Detection called at uncapped rAF rate.
  _Actual_: each call takes ~8–15 ms; skeleton tracks smoothly.
  _Expected_: no change — desktop path is not modified.

- **Edge case — very narrow mobile device (e.g., 360 × 480)**
  Downscaled target height 640 is taller than the source; `Math.min` logic caps the scale at 1.0, so the canvas is passed through at its native size without upscaling.

---

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Desktop Chrome must continue to call `detectForVideo(video, ...)` directly with full resolution.
- Desktop Chrome must continue to use `GPU` delegate without an error-catch CPU fallback.
- Skeleton rendering on the display canvas (selfie-mirrored, cover-fit) must look identical.
- Normalized landmark coordinates must continue to map correctly through `coverTransform()`.
- The `coverTransform()` functions in both files must remain untouched because normalized coordinates from a downscaled canvas are still in [0, 1] and are reference-frame-independent.
- Record mode keyframe averaging over the `frameBuffer` must continue to work correctly.
- The `video` element itself is never modified; only the input source passed to `detectForVideo` changes on mobile.

**Scope:**
All inputs that do NOT satisfy `isBugCondition` (i.e., desktop devices, or any context where the video is already small) are completely unaffected by this fix. This includes:
- Full-resolution pose detection on desktop.
- All canvas drawing and animation logic.
- Audio playback, beat tracking, and keyframe saving in record mode.
- File load / replay playback paths.

---

## Hypothesized Root Cause

Based on the bug description and source inspection, the most likely causes are:

1. **Full-resolution detection source**: Both `main.ts` and `record.ts` call `landmarker.detectForVideo(video, performance.now())` passing the raw `<video>` element. Mobile cameras negotiate 1080 p+ resolution via the `{ width: { ideal: 1080 }, height: { ideal: 1920 } }` constraints. At that pixel count, the lite model processes one frame in ~150–300 ms on typical mobile hardware, far exceeding the ~16 ms rAF budget.

2. **No frame-rate throttle**: Both loops call `detectForVideo` on every rAF tick whenever `video.currentTime` changes. Because the camera provides new frames at 30 fps and rAF fires at 60 fps, detection is attempted every ~16–33 ms, far faster than the mobile processing time.

3. **GPU delegate instability on mobile**: Mobile GPU WebGL contexts are shared with the compositor and may be preempted or limited. Requesting `delegate: 'GPU'` can silently fall back to a slow CPU path in WebAssembly or fail to initialize, leaving the landmarker in a degraded state.

4. **High-resolution video decode cost**: Even before detection, decoding 1080 × 1920 px frames at 30 fps consumes significant GPU/CPU bandwidth on mobile, leaving less headroom for detection.

---

## Correctness Properties

Property 1: Bug Condition — Mobile Detection Stays Within Frame Budget

_For any_ frame where `isBugCondition` holds (device is mobile, source pixel count exceeds the threshold, detection interval is below the minimum), the fixed code SHALL ensure `detectForVideo` receives a downscaled canvas source (pixel area ≤ `MOBILE_DETECT_MAX_PIXELS`) and SHALL NOT call `detectForVideo` again until at least `MOBILE_MIN_DETECTION_INTERVAL_MS` milliseconds have elapsed since the previous call, so that each detection completes before the next begins.

**Validates: Requirements 2.3, 2.4**

Property 2: Preservation — Non-Mobile and Non-Detection Paths Are Unchanged

_For any_ input where `isBugCondition` does NOT hold (device is desktop, or the video pixel count is already within budget), the fixed code SHALL pass the unmodified `video` element to `detectForVideo`, apply no throttling, use `GPU` delegation without CPU fallback, and produce landmark arrays that are bit-for-bit identical to those produced by the original code for the same input frame.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

---

## Fix Implementation

### Changes Required

Assuming root causes 1–4 above are correct:

**Files**: `src/main.ts` and `src/record.ts`

---

#### Change 1 — Add `isMobile()` Helper

Add a small runtime detection function near the top of each file, before the existing constants:

```typescript
function isMobile(): boolean {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
}
```

This function gates every mobile-specific branch. It returns `false` on desktop unconditionally.

---

#### Change 2 — Lower-Resolution Video Constraints for Mobile

In both `startCamera()` functions, replace the single constraint object with a mobile/desktop branch:

```typescript
video: isMobile()
  ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 } }
  : { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } }
```

Requesting 480 × 640 on mobile reduces decode work. The browser may grant a higher resolution if the camera does not support 480p; the downscaling step in Change 3 handles that case.

---

#### Change 3 — Off-Screen Canvas for Downscaled Detection Input

Add a module-level `OffscreenCanvas` (or fallback `HTMLCanvasElement`) plus a helper that scales any video frame down to fit within `MOBILE_DETECT_MAX_PIXELS`:

```typescript
const MOBILE_MAX_DETECT_WIDTH  = 480
const MOBILE_MAX_DETECT_HEIGHT = 640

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
```

---

#### Change 4 — Frame-Rate Throttle on Mobile

Add a module-level timestamp variable and a minimum interval constant:

```typescript
const MOBILE_MIN_DETECT_INTERVAL_MS = 66  // ≈15 fps

let lastDetectTime = 0
```

In the rAF loop (`loop()` in `main.ts`, `recordLoop()` in `record.ts`), guard the `detectForVideo` block:

```typescript
// Existing guard:   if (video.currentTime !== lastVideoTime) { … }
// Becomes (mobile branch):
const now = performance.now()
const mobileReady = !isMobile() || (now - lastDetectTime >= MOBILE_MIN_DETECT_INTERVAL_MS)

if (video.currentTime !== lastVideoTime && mobileReady) {
  lastVideoTime = video.currentTime
  if (isMobile()) lastDetectTime = now

  const source = isMobile() ? getMobileDetectSource(video) : video
  const result = landmarker.detectForVideo(source, now)
  // … rest of detection handling unchanged …
}
```

---

#### Change 5 — GPU → CPU Fallback on Mobile

In `loadLandmarker()` in both files, wrap the initial GPU attempt in a try/catch and retry with CPU on failure, but only on mobile:

```typescript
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
```

Desktop always uses `GPU` and fails fast (unchanged behavior).

---

#### Coordinate Remapping — No Code Change Required

MediaPipe returns **normalized** landmarks in [0, 1] relative to the detection source image, regardless of its pixel dimensions. The existing `coverTransform()` already maps normalized coordinates to canvas pixels using `video.videoWidth` and `video.videoHeight` (the display source dimensions, not the detection source). Because normalization is resolution-independent, downscaling the _detection_ input does not change the _landmark values_ — they still represent the same body positions. `coverTransform()` does not need to be modified.

---

## Testing Strategy

### Validation Approach

The testing strategy follows a two-phase approach: first, surface counterexamples that demonstrate the bug on unfixed code, then verify the fix works correctly and preserves existing behavior.

---

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the lag BEFORE implementing the fix. Confirm or refute the root cause analysis.

**Test Plan**: Write tests (or manual measurements) that call `detectForVideo` with a full-resolution simulated video source (1080 × 1920) and measure how long each call takes. Run on a mobile device or in mobile throttle mode in Chrome DevTools. Assert the per-call time is below the rAF budget (~16 ms). The assertion will fail, confirming root cause 1.

**Test Cases**:
1. **Full-res detection timing**: Supply a 1080 × 1920 canvas to `detectForVideo`; assert the call completes in <16 ms. _(will fail on mobile)_
2. **rAF backlog accumulation**: Count how many rAF ticks elapse between successive detections; assert the count is ≤2. _(will fail on mobile)_
3. **GPU init on mobile**: Call `PoseLandmarker.createFromOptions` with `delegate: 'GPU'` on a real mobile device; log whether it succeeds or times out. _(may fail depending on device)_
4. **Throttle gap check**: Log `performance.now()` timestamps before each `detectForVideo` call; assert all gaps ≥66 ms. _(will fail without the fix)_

**Expected Counterexamples**:
- `detectForVideo` takes 150–300 ms per call on mobile, far exceeding the frame budget.
- Without throttling, calls are attempted every 16–33 ms, causing queued detections.

---

### Fix Checking

**Goal**: Verify that for all inputs where `isBugCondition` holds, the fixed code produces responsive detection.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  source := getMobileDetectSource(input.video)
  ASSERT source.width  <= MOBILE_MAX_DETECT_WIDTH
  ASSERT source.height <= MOBILE_MAX_DETECT_HEIGHT
  t0 := performance.now()
  result := landmarker.detectForVideo(source, t0)
  t1 := performance.now()
  ASSERT (t1 - t0) < MOBILE_MIN_DETECT_INTERVAL_MS  // detection completes in budget
  ASSERT result.landmarks.length > 0                 // landmarks still found
END FOR
```

---

### Preservation Checking

**Goal**: Verify that for all inputs where `isBugCondition` does NOT hold, the fixed code is identical to the original.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  // Detection source is unmodified video element
  ASSERT detectSource(input) = input.video
  // No throttle applied
  ASSERT throttleGateApplied(input) = false
  // Delegate sequence is ['GPU'] only
  ASSERT delegateSequence(input) = ['GPU']
  // Landmark output identical to original code for same frame
  ASSERT landmarker_fixed.detectForVideo(input.video, t)
       = landmarker_original.detectForVideo(input.video, t)
END FOR
```

**Testing Approach**: Property-based testing is recommended for preservation checking because it generates many frame configurations automatically and catches edge cases.

**Test Cases**:
1. **Desktop detection source**: Verify `isMobile()` returns `false` on desktop and `source === video` (not the off-screen canvas).
2. **Desktop throttle bypass**: Verify detection is attempted on every rAF tick on desktop (no `lastDetectTime` guard applied).
3. **Desktop delegate**: Verify `loadLandmarker` uses `['GPU']` only on desktop with no CPU retry.
4. **Landmark mapping accuracy**: For a known test image on a fixed-size canvas, verify that landmarks from the downscaled source produce the same canvas-pixel skeleton positions (via `coverTransform`) as landmarks from the original source, within a tolerance of ±3 px at 1080 × 1920 display resolution.

---

### Unit Tests

- Test `getMobileDetectSource` returns a canvas with `width ≤ MOBILE_MAX_DETECT_WIDTH` and `height ≤ MOBILE_MAX_DETECT_HEIGHT` for various input video sizes.
- Test `getMobileDetectSource` does not upscale when the source is already smaller than the max dimensions.
- Test the frame-rate throttle skips detection when called more frequently than `MOBILE_MIN_DETECT_INTERVAL_MS`.
- Test the frame-rate throttle does NOT skip detection on desktop regardless of call frequency.
- Test `isMobile()` returns `true` for representative Android/iOS user-agent strings and `false` for desktop strings.

### Property-Based Tests

- **Property 1 (Bug Condition)**: Generate random `videoWidth`/`videoHeight` values representing mobile cameras; assert that `getMobileDetectSource` always returns a canvas with area ≤ `MOBILE_DETECT_MAX_PIXELS`.
- **Property 2 (Preservation)**: Generate random normalized landmark coordinates and assert that `coverTransform()` maps them to the same canvas pixel whether the detection source was the original video or the downscaled canvas (since `coverTransform` only depends on `video.videoWidth`/`video.videoHeight`, not the detection source dimensions).
- **Property 3 (Throttle correctness)**: Generate random sequences of `performance.now()` timestamps; assert that the detection guard fires no more often than `1 / MOBILE_MIN_DETECT_INTERVAL_MS` times per second on mobile.

### Integration Tests

- On a real Android device (or Chrome DevTools mobile emulation with 4× CPU throttle): load the app, start camera, visually confirm skeleton tracks within <200 ms of movement.
- On a real Android device: open `/record.html`, start recording, confirm beat markers are captured without noticeable lag.
- On desktop Chrome: start camera test mode, confirm skeleton is as responsive as before the change and no downscaling occurs (verify via DevTools canvas inspection).
- Cross-context: switch from camera test to record and back; confirm both modes use the correct code path.
