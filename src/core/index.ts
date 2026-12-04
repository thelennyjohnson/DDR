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
