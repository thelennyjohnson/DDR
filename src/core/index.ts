/**
 * Public barrel for the pose scoring core.
 *
 * This is the ONLY module the rest of the game should import; everything
 * under `src/core` is pure TypeScript with no DOM, camera, or MediaPipe
 * runtime dependencies, so it runs in a plain node process.
 * Requirements: 1.1, 1.2.
 */

// Types, constants, and defaults
export type {
  AngleMap,
  Choreography,
  JointName,
  JointResult,
  JointWeights,
  Keyframe,
  KeyframeResult,
  Landmark,
  ScoringConfig,
  WorldLandmarks,
} from './types';
export {
  DEFAULT_SCORING_CONFIG,
  JOINTS,
  JOINT_NAMES,
  LEFT_ANKLE,
  LEFT_ELBOW,
  LEFT_HIP,
  LEFT_KNEE,
  LEFT_SHOULDER,
  LEFT_WRIST,
  RIGHT_ANKLE,
  RIGHT_ELBOW,
  RIGHT_HIP,
  RIGHT_KNEE,
  RIGHT_SHOULDER,
  RIGHT_WRIST,
} from './types';

// Angle computation
export { computeJointAngles } from './angles';

// Scoring
export { ArgumentError, scoreJoint, scoreKeyframe } from './scoring';

// Choreography parse/format
export {
  ChoreographyParseError,
  formatChoreography,
  formatKeyframe,
  parseChoreography,
} from './choreography';

// Game scoring adapter (adaptive upper/full body)
export type { BeatScore, BeatScoreConfig, BodyMode } from './gameScoring';
export { DEFAULT_BEAT_SCORE_CONFIG, detectBodyMode, LEG_LANDMARKS, UPPER_LANDMARKS, scoreBeat } from './gameScoring';
export { beatPhase, beatPulse } from './beatPulse'
export { nextCombo, COMBO_GOOD } from './combo'
export { calloutFor, gradeFor, type Callout } from './callout'
export { fitOverlay, type Fit } from './overlayFit'
export { encodeDance, decodeDance } from './danceCodec'
export { checkPublish, MAX_DATA_CHARS } from './publish'
