/**
 * Unit tests for angle computation.
 *
 * Requirements: 2.1 (correct 3D joint angles), 2.2 (degenerate geometry
 * yields null, never NaN), 2.3 (visibility < 0.5 disables a joint).
 */

import { describe, expect, it } from 'vitest';
import { computeJointAngles } from '../angles';
import {
  LEFT_ANKLE,
  LEFT_ELBOW,
  LEFT_SHOULDER,
  LEFT_WRIST,
  RIGHT_ANKLE,
  RIGHT_ELBOW,
  RIGHT_HIP,
  RIGHT_KNEE,
  RIGHT_SHOULDER,
  type Landmark,
  type WorldLandmarks,
} from '../types';

const TOLERANCE = 0.001;

type Vec3 = { x: number; y: number; z: number };

function lm(p: Vec3, visibility = 0.9): Landmark {
  return { x: p.x, y: p.y, z: p.z, visibility };
}

/** A 33-landmark pose; uninteresting indices get neutral filler. */
function makePose(overrides: Partial<Record<number, Landmark>> = {}): WorldLandmarks {
  const pose: WorldLandmarks = Array.from({ length: 33 }, (_, i) =>
    lm({ x: i * 0.01 - 0.15, y: 0.2, z: 0 }),
  );
  for (const [i, l] of Object.entries(overrides)) {
    pose[Number(i)] = l!;
  }
  return pose;
}

/**
 * Fixture: left arm bent at exactly 90°, straight right leg (180°).
 *
 * Left elbow at origin; shoulder straight up (+y), wrist straight out
 * (+x) → axis-aligned 90°. Right leg: hip, knee, ankle collinear
 * along -y → 180°.
 */
function rightAnglePose(): WorldLandmarks {
  const leftShoulder: Vec3 = { x: 0.2, y: 0.5, z: 0 };
  const leftElbow: Vec3 = { x: 0.2, y: 0.25, z: 0 };
  const leftWrist: Vec3 = { x: 0.45, y: 0.25, z: 0 };

  const rightShoulder: Vec3 = { x: -0.18, y: 0.5, z: 0 };
  const rightHip: Vec3 = { x: -0.1, y: 0, z: 0 };
  const rightKnee: Vec3 = { x: -0.1, y: -0.4, z: 0 };
  const rightAnkle: Vec3 = { x: -0.1, y: -0.8, z: 0 };

  return makePose({
    [LEFT_SHOULDER]: lm(leftShoulder),
    [LEFT_ELBOW]: lm(leftElbow),
    [LEFT_WRIST]: lm(leftWrist),
    [RIGHT_SHOULDER]: lm(rightShoulder),
    [RIGHT_HIP]: lm(rightHip),
    [RIGHT_KNEE]: lm(rightKnee),
    [RIGHT_ANKLE]: lm(rightAnkle),
  });
}

describe('computeJointAngles', () => {
  it('computes an axis-aligned 90° left elbow (± 0.001)', () => {
    // Requirement 2.1
    const angles = computeJointAngles(rightAnglePose());
    expect(angles.leftElbow).not.toBeNull();
    expect(Math.abs((angles.leftElbow as number) - 90)).toBeLessThanOrEqual(TOLERANCE);
  });

  it('computes a straight 180° right knee in the same call', () => {
    // Requirement 2.1 — a second joint with a known angle
    const angles = computeJointAngles(rightAnglePose());
    expect(angles.rightKnee).not.toBeNull();
    expect(Math.abs((angles.rightKnee as number) - 180)).toBeLessThanOrEqual(TOLERANCE);
  });

  it('returns null (not NaN) when the elbow coincides with the shoulder', () => {
    // Requirement 2.2 — degenerate geometry
    const pose = rightAnglePose();
    const elbow = pose[LEFT_ELBOW]!;
    pose[LEFT_SHOULDER] = lm({ x: elbow.x, y: elbow.y, z: elbow.z }, 0.9);
    const angles = computeJointAngles(pose);
    expect(angles.leftElbow).toBeNull();
    // Sanity: other joints unaffected (NaN never escapes)
    expect(Number.isNaN(angles.rightKnee as number)).toBe(false);
  });

  it('returns null when a joint landmark has visibility 0.49', () => {
    // Requirement 2.3 — below threshold disables the joint
    const pose = rightAnglePose();
    pose[LEFT_WRIST] = { ...pose[LEFT_WRIST]!, visibility: 0.49 };
    const angles = computeJointAngles(pose);
    expect(angles.leftElbow).toBeNull();
  });

  it('scores the joint when visibility is exactly 0.5 (threshold is below 0.5)', () => {
    // Requirement 2.3 — boundary: 0.5 is visible enough
    const pose = rightAnglePose();
    pose[LEFT_WRIST] = { ...pose[LEFT_WRIST]!, visibility: 0.5 };
    pose[LEFT_SHOULDER] = { ...pose[LEFT_SHOULDER]!, visibility: 0.5 };
    pose[LEFT_ELBOW] = { ...pose[LEFT_ELBOW]!, visibility: 0.5 };
    const angles = computeJointAngles(pose);
    expect(angles.leftElbow).not.toBeNull();
  });

  it('returns null when the pose array is shorter than needed', () => {
    const pose = rightAnglePose();
    const truncated = pose.slice(0, LEFT_WRIST); // wrist (15) is now missing
    const angles = computeJointAngles(truncated as WorldLandmarks);
    expect(angles.leftElbow).toBeNull();
    // Knee indices (24–26) absent too
    expect(angles.leftKnee).toBeNull();
  });

  it('returns null for joints whose triple contains an undefined entry', () => {
    const pose = rightAnglePose();
    delete (pose as (Landmark | undefined)[])[RIGHT_ELBOW];
    delete (pose as (Landmark | undefined)[])[LEFT_ANKLE];
    const angles = computeJointAngles(pose as WorldLandmarks);
    expect(angles.rightElbow).toBeNull();
    expect(angles.leftKnee).toBeNull();
    // Untouched joint still scores
    expect(angles.leftElbow).not.toBeNull();
  });
});
