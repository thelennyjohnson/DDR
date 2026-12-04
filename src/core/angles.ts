/**
 * Joint angle computation for the pose scoring core.
 *
 * Pure 3D geometry: no DOM, no camera, no MediaPipe runtime imports.
 * Requirements: 1.1, 1.2, 2.1, 2.2, 2.3.
 */

import {
  JOINTS,
  JOINT_NAMES,
  type JointName,
  type Landmark,
  type WorldLandmarks,
} from './types';

/** Minimum landmark visibility for a joint to be scored. */
const MIN_VISIBILITY = 0.5;

/** Below this length a limb vector is considered degenerate. */
const EPS = 1e-9;

/** Radians → degrees conversion factor. */
const RAD_TO_DEG = 180 / Math.PI;

type Vec3 = { x: number; y: number; z: number };

/** Vector subtraction: a - b. */
function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

/** Dot product of two 3D vectors. */
function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** Euclidean length of a 3D vector. */
function len(v: Vec3): number {
  return Math.sqrt(dot(v, v));
}

/** Clamp v to [min, max]. */
function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Compute the angle (degrees) at the middle landmark between two neighbors.
 * Returns null when any landmark is missing, has visibility < 0.5, or the
 * geometry is degenerate (|u| or |v| < 1e-9).
 */
function jointAngle(pose: WorldLandmarks, [ia, im, ib]: [number, number, number]): number | null {
  const a = pose[ia] as Landmark | undefined;
  const mid = pose[im] as Landmark | undefined;
  const b = pose[ib] as Landmark | undefined;

  if (!a || !mid || !b) return null;
  if (a.visibility < MIN_VISIBILITY || mid.visibility < MIN_VISIBILITY || b.visibility < MIN_VISIBILITY) {
    return null;
  }

  const u = sub(a, mid);
  const v = sub(b, mid);

  const lu = len(u);
  const lv = len(v);
  if (lu < EPS || lv < EPS) return null;

  const cos = clamp(dot(u, v) / (lu * lv), -1, 1);
  return Math.acos(cos) * RAD_TO_DEG;
}

/**
 * Compute all 8 joint angles from a set of world landmarks.
 * Missing/low-visibility/degenerate joints map to `null` (unscored).
 */
export function computeJointAngles(pose: WorldLandmarks): Record<JointName, number | null> {
  const result = {} as Record<JointName, number | null>;
  for (const name of JOINT_NAMES) {
    result[name] = jointAngle(pose, JOINTS[name]);
  }
  return result;
}
