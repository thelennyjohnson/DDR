/**
 * Core types and joint constants for the pose scoring core.
 *
 * This file has zero dependencies: no imports from outside `src/core`,
 * no DOM, no MediaPipe runtime. Requirements: 1.1, 2.1, 3.1, 4.1.
 */

/** The 8 joints scored by the core. */
export type JointName =
  | 'leftElbow'
  | 'rightElbow'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftHip'
  | 'rightHip'
  | 'leftKnee'
  | 'rightKnee';

/** A single MediaPipe world landmark (meters, hip-centered). */
export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

/** MediaPipe world landmarks; 33 entries by convention. */
export type WorldLandmarks = Landmark[];

/** Computed joint angles in degrees; missing/null means unscored. */
export type AngleMap = Partial<Record<JointName, number>>;

/** Optional per-joint weights; unspecified joints default to 1. */
export type JointWeights = Partial<Record<JointName, number>>;

/** A reference pose at a musical beat. */
export interface Keyframe {
  beat: number;
  /** Reference angles in degrees. */
  angles: Partial<Record<JointName, number>>;
  /** Optional world landmarks; not used by the default scoring path. */
  landmarks?: WorldLandmarks;
}

/** A song's choreography as an ordered list of keyframes. */
export interface Choreography {
  songBpm: number;
  keyframes: Keyframe[];
}

/**
 * Scoring configuration.
 *
 * Documented defaults (see DEFAULT_SCORING_CONFIG):
 * - toleranceDeg: 35
 * - passThreshold: 0.7
 * - minScoredJoints: 4
 * - weights: {} (all joints weight 1)
 */
export interface ScoringConfig {
  /** Angle tolerance in degrees (> 0). Default 35. */
  toleranceDeg: number;
  /** Pass threshold in [0, 1]. Default 0.7. */
  passThreshold: number;
  /** Minimum scored joints for a pass. Default 4. */
  minScoredJoints: number;
  /** Per-joint weights; unspecified joints get weight 1. Default {}. */
  weights: JointWeights;
}

/** Per-joint scoring outcome; null means the joint was not scored. */
export interface JointResult {
  angle: number | null;
  score: number | null;
}

/** Aggregate keyframe scoring outcome. */
export interface KeyframeResult {
  jointResults: Partial<Record<JointName, JointResult>>;
  scoredJointCount: number;
  /** Weighted average over scored joints; 0 when nothing scored. */
  keyframeScore: number;
  passed: boolean;
}

// ---------------------------------------------------------------------------
// MediaPipe PoseLandmarker world-landmark indices (33 landmarks, 0-indexed).
// Source: https://developers.google.com/mediapipe/api/solutions/vision/pose_landmarker
// ---------------------------------------------------------------------------

export const LEFT_SHOULDER = 11;
export const RIGHT_SHOULDER = 12;
export const LEFT_ELBOW = 13;
export const RIGHT_ELBOW = 14;
export const LEFT_WRIST = 15;
export const RIGHT_WRIST = 16;
export const LEFT_HIP = 23;
export const RIGHT_HIP = 24;
export const LEFT_KNEE = 25;
export const RIGHT_KNEE = 26;
export const LEFT_ANKLE = 27;
export const RIGHT_ANKLE = 28;

/**
 * Joint definitions: landmark-index triples `[a, mid, b]` where the angle is
 * measured at `mid` between the vectors (a - mid) and (b - mid).
 */
export const JOINTS: Record<JointName, [number, number, number]> = {
  leftElbow: [LEFT_SHOULDER, LEFT_ELBOW, LEFT_WRIST],
  rightElbow: [RIGHT_SHOULDER, RIGHT_ELBOW, RIGHT_WRIST],
  leftShoulder: [LEFT_HIP, LEFT_SHOULDER, LEFT_ELBOW],
  rightShoulder: [RIGHT_HIP, RIGHT_SHOULDER, RIGHT_ELBOW],
  leftHip: [LEFT_SHOULDER, LEFT_HIP, LEFT_KNEE],
  rightHip: [RIGHT_SHOULDER, RIGHT_HIP, RIGHT_KNEE],
  leftKnee: [LEFT_HIP, LEFT_KNEE, LEFT_ANKLE],
  rightKnee: [RIGHT_HIP, RIGHT_KNEE, RIGHT_ANKLE],
};

/** The 8 joint names in a fixed order. */
export const JOINT_NAMES: readonly JointName[] = [
  'leftElbow',
  'rightElbow',
  'leftShoulder',
  'rightShoulder',
  'leftHip',
  'rightHip',
  'leftKnee',
  'rightKnee',
];

/** Default scoring configuration per the spec. */
export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  toleranceDeg: 35,
  passThreshold: 0.7,
  minScoredJoints: 4,
  weights: {},
};
