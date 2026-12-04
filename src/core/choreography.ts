/**
 * Choreography parse / format utilities.
 *
 * parseChoreography  – validates an `unknown` document and returns a typed
 *                      Choreography, throwing ChoreographyParseError on any
 *                      structural or type violation.
 * formatKeyframe     – JSON-ready object with angles rounded to 0.1°.
 * formatChoreography – JSON-ready object; inverse of parseChoreography.
 *
 * Round-trip guarantee: parseChoreography(formatChoreography(c)) deep-equals c
 * for any Choreography whose angles/songBpm are already 0.1°-rounded.
 *
 * Requirements: 5.1, 5.2, 5.3, 7.1, 7.2
 */

import type { Choreography, JointName, Keyframe, Landmark, WorldLandmarks } from './types';
import { JOINT_NAMES } from './types';

// ---------------------------------------------------------------------------
// Error class
// ---------------------------------------------------------------------------

/**
 * Thrown by parseChoreography when the document fails validation.
 * The `fieldPath` property carries the dot/bracket path of the offending field.
 */
export class ChoreographyParseError extends Error {
  /** The field path that caused the error, e.g. `keyframes[2].angles.leftElboww`. */
  readonly fieldPath: string;

  constructor(fieldPath: string, detail: string) {
    super(`Invalid choreography at '${fieldPath}': ${detail}`);
    this.name = 'ChoreographyParseError';
    this.fieldPath = fieldPath;
    // Maintains proper prototype chain in transpiled ES5 targets.
    Object.setPrototypeOf(this, ChoreographyParseError.prototype);
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Set of valid joint names for fast O(1) look-up. */
const VALID_JOINTS = new Set<string>(JOINT_NAMES);

function assertPositiveFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new ChoreographyParseError(path, `expected a positive finite number, got ${JSON.stringify(value)}`);
  }
  return value;
}

function assertFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ChoreographyParseError(path, `expected a finite number, got ${JSON.stringify(value)}`);
  }
  return value;
}

function assertPlainObject(value: unknown, path: string): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new ChoreographyParseError(path, `expected a plain object, got ${JSON.stringify(value)}`);
  }
  return value as Record<string, unknown>;
}

/** Round a number to 1 decimal place (0.1°). */
function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

// ---------------------------------------------------------------------------
// parseChoreography
// ---------------------------------------------------------------------------

/**
 * Parse and validate an unknown document into a typed Choreography.
 *
 * Throws ChoreographyParseError with the offending field path in both
 * the `fieldPath` property and the error message.
 */
export function parseChoreography(doc: unknown): Choreography {
  const root = assertPlainObject(doc, '<root>');

  // --- songBpm ---
  const songBpm = assertPositiveFiniteNumber(root['songBpm'], 'songBpm');

  // --- keyframes ---
  if (!Array.isArray(root['keyframes'])) {
    throw new ChoreographyParseError('keyframes', `expected an array, got ${JSON.stringify(root['keyframes'])}`);
  }
  const rawKeyframes = root['keyframes'] as unknown[];

  const keyframes: Keyframe[] = rawKeyframes.map((rawKf, i) => {
    const kfPath = `keyframes[${i}]`;
    const kf = assertPlainObject(rawKf, kfPath);

    // beat
    const beat = assertFiniteNumber(kf['beat'], `${kfPath}.beat`);

    // angles
    const anglesPath = `${kfPath}.angles`;
    const rawAngles = assertPlainObject(kf['angles'], anglesPath);
    const angles: Partial<Record<JointName, number>> = {};

    for (const jointName of Object.keys(rawAngles)) {
      const jointPath = `${anglesPath}.${jointName}`;
      if (!VALID_JOINTS.has(jointName)) {
        throw new ChoreographyParseError(jointPath, `'${jointName}' is not a recognised joint name`);
      }
      angles[jointName as JointName] = assertFiniteNumber(rawAngles[jointName], jointPath);
    }

    // landmarks (optional)
    let landmarks: WorldLandmarks | undefined;
    if ('landmarks' in kf && kf['landmarks'] !== undefined) {
      if (!Array.isArray(kf['landmarks'])) {
        throw new ChoreographyParseError(`${kfPath}.landmarks`, `expected an array, got ${JSON.stringify(kf['landmarks'])}`);
      }
      landmarks = (kf['landmarks'] as unknown[]).map((rawLm, j) => {
        const lmPath = `${kfPath}.landmarks[${j}]`;
        const lm = assertPlainObject(rawLm, lmPath);
        const x = assertFiniteNumber(lm['x'], `${lmPath}.x`);
        const y = assertFiniteNumber(lm['y'], `${lmPath}.y`);
        const z = assertFiniteNumber(lm['z'], `${lmPath}.z`);
        const visibility = assertFiniteNumber(lm['visibility'], `${lmPath}.visibility`);
        return { x, y, z, visibility } satisfies Landmark;
      });
    }

    const keyframe: Keyframe = { beat, angles };
    if (landmarks !== undefined) {
      keyframe.landmarks = landmarks;
    }
    return keyframe;
  });

  return { songBpm, keyframes };
}

// ---------------------------------------------------------------------------
// formatKeyframe / formatChoreography
// ---------------------------------------------------------------------------

/**
 * Produce a JSON-ready object for a single keyframe.
 * Angles are rounded to 0.1°; landmarks are omitted.
 */
export function formatKeyframe(
  beat: number,
  angles: Partial<Record<JointName, number>>,
): { beat: number; angles: Partial<Record<JointName, number>> } {
  const roundedAngles: Partial<Record<JointName, number>> = {};
  for (const [joint, deg] of Object.entries(angles) as [JointName, number][]) {
    roundedAngles[joint] = round1(deg);
  }
  return { beat, angles: roundedAngles };
}

/**
 * Produce a JSON-ready object for an entire Choreography.
 * songBpm is rounded to 0.1; keyframe angles are rounded to 0.1°;
 * landmarks are omitted so the result is compact and diff-friendly.
 */
export function formatChoreography(c: Choreography): {
  songBpm: number;
  keyframes: ReturnType<typeof formatKeyframe>[];
} {
  return {
    songBpm: round1(c.songBpm),
    keyframes: c.keyframes.map(kf => formatKeyframe(kf.beat, kf.angles)),
  };
}
