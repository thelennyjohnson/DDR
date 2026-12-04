# Bugfix Requirements Document

## Introduction

This document describes the requirements for fixing severe performance lag in MediaPipe pose tracking on mobile devices (Chrome on Android/iOS). The bug causes unacceptable delays between user movement and visual feedback in both camera test mode (`src/main.ts`) and record mode (`src/record.ts`), making the DDR-style dance game unplayable on mobile. Desktop Chrome exhibits no such lag. The fix must improve mobile frame processing speed while preserving desktop performance.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the pose tracking loop runs on mobile Chrome (Android/iOS) in camera test mode THEN the system exhibits severe lag between user movement and skeleton overlay updates

1.2 WHEN the pose tracking loop runs on mobile Chrome (Android/iOS) in record mode THEN the system exhibits severe lag between user movement and pose capture feedback

1.3 WHEN high-resolution video frames from mobile device cameras (high megapixel front/back cameras) are fed directly to `landmarker.detectForVideo(video, performance.now())` without downscaling THEN the system processes each frame at full resolution causing excessive computation time

1.4 WHEN pose detection runs on every `requestAnimationFrame` callback without throttling on mobile devices THEN the system attempts detection faster than the mobile hardware can process, creating a backlog

1.5 WHEN MediaPipe attempts GPU delegation on mobile devices where GPU resources are constrained or unavailable THEN the system may fall back to slower CPU execution or fail to initialize properly

### Expected Behavior (Correct)

2.1 WHEN the pose tracking loop runs on mobile Chrome (Android/iOS) in camera test mode THEN the system SHALL provide responsive, smooth skeleton overlay updates with minimal lag

2.2 WHEN the pose tracking loop runs on mobile Chrome (Android/iOS) in record mode THEN the system SHALL provide responsive, smooth pose capture feedback with minimal lag

2.3 WHEN high-resolution video frames from mobile device cameras are fed to the pose detector THEN the system SHALL downscale frames to a lower resolution suitable for mobile processing before detection

2.4 WHEN pose detection is requested on mobile devices THEN the system SHALL throttle detection to run at a sustainable frame rate (e.g., skip frames or limit detection frequency) to prevent backlog

2.5 WHEN MediaPipe initializes on mobile devices THEN the system SHALL use an appropriate delegate configuration (CPU fallback or mobile-optimized settings) that works reliably on constrained hardware

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the pose tracking loop runs on desktop Chrome THEN the system SHALL CONTINUE TO provide responsive, smooth skeleton overlay updates with minimal lag

3.2 WHEN pose detection processes frames on desktop Chrome THEN the system SHALL CONTINUE TO use the current frame processing pipeline without unnecessary downscaling that would degrade quality

3.3 WHEN MediaPipe initializes on desktop Chrome THEN the system SHALL CONTINUE TO use GPU delegation for optimal performance

3.4 WHEN pose landmarks are detected and drawn on the canvas THEN the system SHALL CONTINUE TO render the skeleton overlay with the same visual quality and accuracy

3.5 WHEN the camera stream provides video frames THEN the system SHALL CONTINUE TO mirror the selfie view correctly on the canvas

3.6 WHEN the video element dimensions are used for coordinate transformations THEN the system SHALL CONTINUE TO map normalized landmarks to canvas coordinates accurately
