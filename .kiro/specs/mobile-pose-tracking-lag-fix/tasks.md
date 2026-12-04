# Implementation Plan

## Overview

This task list follows the exploratory bugfix workflow to fix severe performance lag in MediaPipe pose tracking on mobile Chrome devices. The bug causes the skeleton overlay to lag hundreds of milliseconds behind user movement due to full-resolution frame processing at uncapped frame rates. The fix applies targeted mobile optimizations (input downscaling, frame-rate throttling, delegate fallback, lower video constraints) while preserving all desktop behavior unchanged.

The task ordering follows the bug condition methodology:
1. **Explore** - Write tests BEFORE fix to understand the bug (Bug Condition)
2. **Preserve** - Write tests for non-buggy behavior (Preservation Requirements)  
3. **Implement** - Apply the fix with understanding (Expected Behavior)
4. **Validate** - Verify fix works and doesn't break anything

## Tasks

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Mobile Detection Performance Exceeds Frame Budget
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples demonstrating mobile pose detection lag
  - **Scoped PBT Approach**: For deterministic bugs, scope the property to concrete failing cases: mobile device with high-resolution frames (1080×1920) processed at uncapped frame rate
  - Test implementation details from Bug Condition in design:
    - Simulate mobile device context (`isBugCondition` returns true)
    - Create test video source at high resolution (videoWidth × videoHeight > MOBILE_DETECT_MAX_PIXELS)
    - Measure time for `detectForVideo` call with full-resolution source
    - Track detection call frequency (time between successive calls)
  - The test assertions should match the Expected Behavior Properties from design:
    - Assert detection completes within frame budget (< MOBILE_MIN_DETECTION_INTERVAL_MS)
    - Assert detection input pixel area ≤ MOBILE_DETECT_MAX_PIXELS
    - Assert detection interval ≥ MOBILE_MIN_DETECTION_INTERVAL_MS
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS (this is correct - it proves the bug exists)
  - Document counterexamples found:
    - Detection takes 150-300ms per call (exceeds 66ms budget)
    - Calls attempted every 16-33ms (below 66ms minimum interval)
    - Full resolution frames cause excessive computation time
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Desktop and Non-Detection Paths Unchanged
  - **IMPORTANT**: Follow observation-first methodology
  - Observe behavior on UNFIXED code for non-buggy inputs (desktop devices, existing canvas rendering, coordinate transforms)
  - Write property-based tests capturing observed behavior patterns from Preservation Requirements:
    - Desktop detection uses unmodified `video` element as source
    - Desktop detection runs at uncapped frame rate (no throttling)
    - Desktop uses GPU delegate without CPU fallback
    - `coverTransform()` produces identical coordinate mappings
    - Skeleton rendering on canvas matches existing visual quality
    - Selfie mirroring continues to work correctly
    - Normalized landmarks map correctly through coordinate transforms
  - Property-based testing generates many test cases for stronger guarantees
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 3. Fix for mobile pose tracking lag

  - [x] 3.1 Add mobile device detection helper
    - Add `isMobile()` function near the top of `src/main.ts` and `src/record.ts` (before constants)
    - Implementation: `function isMobile(): boolean { return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) }`
    - This function gates all mobile-specific code paths
    - Returns `false` on desktop unconditionally
    - _Bug_Condition: isBugCondition(input) where input.device = "mobile" AND input.videoWidth * input.videoHeight > MOBILE_DETECT_MAX_PIXELS AND input.detectionIntervalMs < MOBILE_MIN_DETECTION_INTERVAL_MS_
    - _Expected_Behavior: Mobile detection uses downscaled source with pixel area ≤ MOBILE_DETECT_MAX_PIXELS AND detection interval ≥ MOBILE_MIN_DETECTION_INTERVAL_MS_
    - _Preservation: Desktop detection uses unmodified video element, no throttling, GPU delegate_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3_

  - [x] 3.2 Lower video constraints for mobile
    - In `startCamera()` in both `src/main.ts` and `src/record.ts`, replace single constraint object with mobile/desktop branch
    - Implementation:
      ```typescript
      video: isMobile()
        ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 } }
        : { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } }
      ```
    - Requesting 480×640 on mobile reduces decode work
    - Browser may grant higher resolution if camera doesn't support 480p; downscaling step in 3.3 handles that
    - _Bug_Condition: High-resolution source from mobile cameras (1080×1920+)_
    - _Expected_Behavior: Mobile requests lower resolution to reduce decode cost_
    - _Preservation: Desktop continues to request 1080×1920_
    - _Requirements: 2.3, 3.2_

  - [x] 3.3 Add off-screen canvas for input downscaling
    - Add module-level constants, canvas variables, and helper function in both `src/main.ts` and `src/record.ts` after `isMobile()` function
    - Add constants:
      ```typescript
      const MOBILE_MAX_DETECT_WIDTH  = 480
      const MOBILE_MAX_DETECT_HEIGHT = 640
      ```
    - Add module-level variables:
      ```typescript
      let offscreenCanvas: OffscreenCanvas | HTMLCanvasElement | null = null
      let offscreenCtx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null
      ```
    - Add helper function:
      ```typescript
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
    - Helper scales video frames down to fit within MOBILE_DETECT_MAX_PIXELS (480×640 = 307,200 px)
    - Uses `Math.min(1, ...)` to prevent upscaling when source is already small
    - Reuses canvas across frames for efficiency
    - _Bug_Condition: Full-resolution frames cause excessive computation time_
    - _Expected_Behavior: Downscaled canvas reduces pixel count by ~10× for fast processing_
    - _Preservation: Desktop never calls this helper (gated by isMobile checks)_
    - _Requirements: 2.3_

  - [x] 3.4 Add frame-rate throttling for mobile
    - Add module-level constants and timestamp variable in both `src/main.ts` and `src/record.ts` after the downscaling helper
    - Add constant:
      ```typescript
      const MOBILE_MIN_DETECT_INTERVAL_MS = 66  // ≈15 fps
      ```
    - Add module-level variable:
      ```typescript
      let lastDetectTime = 0
      ```
    - Modify detection guard in `loop()` function (`src/main.ts`) and `recordLoop()` function (`src/record.ts`)
    - Current guard: `if (video.currentTime !== lastVideoTime) { … }`
    - New implementation:
      ```typescript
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
    - Throttle limits mobile detection to ≤15 fps (66ms minimum interval)
    - Desktop bypasses throttle (mobileReady always true when !isMobile())
    - Uses downscaled source on mobile, unmodified video on desktop
    - _Bug_Condition: Detection attempted every 16-33ms on rAF without throttle_
    - _Expected_Behavior: Mobile detection runs at sustainable ≤15 fps to prevent backlog_
    - _Preservation: Desktop detection runs at uncapped rAF rate_
    - _Requirements: 2.4, 3.1_

  - [x] 3.5 Add GPU to CPU fallback for mobile
    - Modify `loadLandmarker()` function in both `src/main.ts` and `src/record.ts`
    - Wrap GPU initialization in try/catch with CPU retry on mobile only
    - Implementation:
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
    - Desktop always uses GPU and fails fast (unchanged behavior)
    - Mobile tries GPU first, falls back to CPU on failure
    - _Bug_Condition: GPU delegate may fail or perform poorly on constrained mobile hardware_
    - _Expected_Behavior: Mobile uses appropriate delegate configuration with CPU fallback_
    - _Preservation: Desktop uses GPU only, no CPU fallback_
    - _Requirements: 2.5, 3.3_

  - [x] 3.6 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Mobile Detection Stays Within Frame Budget
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior
    - When this test passes, it confirms the expected behavior is satisfied
    - Run bug condition exploration test from step 1
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - Verify assertions:
      - Detection completes within frame budget (< 66ms on typical mobile hardware)
      - Detection input pixel area ≤ 307,200 px (480×640)
      - Detection interval ≥ 66ms (≤15 fps)
    - Confirm counterexamples from step 1 no longer occur:
      - Detection now takes 30-50ms per call (within budget)
      - Calls now spaced ≥66ms apart (throttled correctly)
      - Downscaled frames reduce computation time significantly
    - _Requirements: Expected Behavior Properties from design - 2.1, 2.2, 2.3, 2.4, 2.5_

  - [x] 3.7 Verify preservation tests still pass
    - **Property 2: Preservation** - Desktop and Non-Detection Paths Unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run preservation property tests from step 2
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all tests still pass after fix:
      - Desktop detection uses unmodified `video` element (not downscaled canvas)
      - Desktop detection runs at uncapped frame rate (no throttling applied)
      - Desktop uses GPU delegate without CPU fallback attempt
      - `coverTransform()` produces identical coordinate mappings (not modified)
      - Skeleton rendering matches existing visual quality
      - Selfie mirroring works correctly
      - Normalized landmarks map accurately to canvas coordinates
    - Verify bit-for-bit landmark output on desktop matches original code for same input frame
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 4. Checkpoint - Ensure all tests pass and manual verification complete
  - Run full test suite to confirm all property-based tests pass
  - Perform manual testing on real mobile device (Android Chrome) or Chrome DevTools mobile emulation with 4× CPU throttle:
    - Load camera test mode (`/`), start camera, visually confirm skeleton tracks within <200ms of movement
    - Load record mode (`/record.html`), start recording, confirm beat markers captured without noticeable lag
  - Perform manual testing on desktop Chrome:
    - Load camera test mode, confirm skeleton is as responsive as before the change
    - Verify via DevTools that no downscaling occurs on desktop (canvas inspection)
  - Cross-context test: switch between camera test and record mode, confirm both use correct code path
  - If any issues arise, ask the user for clarification before proceeding


## Notes

### Implementation Files
- **src/main.ts**: Camera test mode - main pose tracking loop for real-time skeleton overlay
- **src/record.ts**: Record mode - choreography recording with beat tracking and keyframe capture

Both files share identical pose detection patterns and require parallel changes.

### Testing Strategy
- **Property 1 (Bug Condition)**: Exploration test validates detection performance on mobile stays within frame budget after fix
- **Property 2 (Preservation)**: Property-based tests validate desktop behavior remains unchanged across many input configurations

### Key Constants
- `MOBILE_MAX_DETECT_WIDTH = 480`, `MOBILE_MAX_DETECT_HEIGHT = 640` - Maximum detection input dimensions for mobile
- `MOBILE_MIN_DETECT_INTERVAL_MS = 66` - Minimum time between detections on mobile (≈15 fps)
- `MOBILE_DETECT_MAX_PIXELS = 480 * 640 = 307,200` - Maximum pixel area for mobile detection input

### Mobile Detection Optimizations
1. **Device Detection**: `isMobile()` gates all mobile-specific code paths
2. **Lower Video Constraints**: Request 480×640 on mobile vs 1080×1920 on desktop
3. **Input Downscaling**: Off-screen canvas scales frames to ≤307K pixels before detection
4. **Frame-Rate Throttling**: Limit detection to ≤15 fps on mobile vs uncapped on desktop
5. **Delegate Fallback**: Try GPU first, fall back to CPU on mobile; GPU only on desktop

### Coordinate Mapping
No changes required to `coverTransform()` - MediaPipe returns normalized landmarks [0,1] relative to detection source, which map correctly to display canvas regardless of detection input dimensions.
