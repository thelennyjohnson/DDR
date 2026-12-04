/**
 * fast-check arbitraries for the pose-scoring-core property tests.
 *
 * Requirements: 6.1–6.5 (test infrastructure).
 *
 * All generation is deterministic-friendly: no `Math.random`, no `Date`,
 * no DOM. Randomness comes exclusively from fast-check primitives, so a
 * seed reproduces every sample.
 */

import fc from 'fast-check';
import type {
  AngleMap,
  Choreography,
  JointName,
  JointWeights,
  Keyframe,
  Landmark,
  ScoringConfig,
  WorldLandmarks,
} from '../types';
import {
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
} from '../types';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Round to one decimal place (0.1 granularity). */
export function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

type Vec3 = { x: number; y: number; z: number };

function vec(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

/** Degrees in [0, 180] restricted to 0.1 multiples (round-trip fixed point). */
const degreeArb = fc.integer({ min: 0, max: 1800 }).map(tenths => tenths / 10);

// ---------------------------------------------------------------------------
// landmarkArb — {x, y, z} in plausible meter ranges, visibility in [0, 1],
// with an injected chance (~8%) of degenerate or low-visibility values.
// ---------------------------------------------------------------------------

const wellFormedLandmarkArb: fc.Arbitrary<Landmark> = fc.record({
  x: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
  y: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
  z: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
  // healthy visibility: at or above the 0.5 scoring threshold
  visibility: fc.double({ min: 0.5, max: 1, noDefaultInfinity: true, noNaN: true }),
});

const lowVisibilityLandmarkArb: fc.Arbitrary<Landmark> = fc.record({
  x: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
  y: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
  z: fc.double({ min: -1.5, max: 1.5, noDefaultInfinity: true, noNaN: true }),
  // strictly below the 0.5 threshold → joint becomes unscored
  visibility: fc.double({ min: 0, max: 0.49, noDefaultInfinity: true, noNaN: true }),
});

const degenerateLandmarkArb: fc.Arbitrary<Landmark> = fc.record({
  // near-zero coordinates: coincident/degenerate geometry
  x: fc.double({ min: -1e-3, max: 1e-3, noDefaultInfinity: true, noNaN: true }),
  y: fc.double({ min: -1e-3, max: 1e-3, noDefaultInfinity: true, noNaN: true }),
  z: fc.double({ min: -1e-3, max: 1e-3, noDefaultInfinity: true, noNaN: true }),
  visibility: fc.double({ min: 0.5, max: 1, noDefaultInfinity: true, noNaN: true }),
});

export const landmarkArb: fc.Arbitrary<Landmark> = fc
  .integer({ min: 0, max: 99 })
  .chain(sel =>
    sel < 92 ? wellFormedLandmarkArb
    : sel < 97 ? lowVisibilityLandmarkArb
    : degenerateLandmarkArb,
  );

// ---------------------------------------------------------------------------
// poseArb — 33-landmark arrays with a mostly well-formed skeleton.
//
// Joints share landmarks, so the pose is built from a plausible skeleton:
// hips near the origin, shoulders above, limbs chained with random
// directions and plausible lengths. Some poses then receive a flaw
// (degenerate coincidence or low visibility) on a random joint.
// ---------------------------------------------------------------------------

/** Random 3D direction from two fc-generated spherical angles. */
const directionArb: fc.Arbitrary<Vec3> = fc
  .record({
    theta: fc.double({ min: 0, max: 2 * Math.PI, noDefaultInfinity: true, noNaN: true }),
    phi: fc.double({ min: 0.05, max: Math.PI - 0.05, noDefaultInfinity: true, noNaN: true }),
  })
  .map(({ theta, phi }) =>
    vec(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    ),
  );

/** A limb endpoint: start + direction * length. */
function place(start: Vec3, dir: Vec3, len: number): Vec3 {
  return vec(start.x + dir.x * len, start.y + dir.y * len, start.z + dir.z * len);
}

interface SkeletonInput {
  leftArmDir: Vec3;
  rightArmDir: Vec3;
  leftForearmDir: Vec3;
  rightForearmDir: Vec3;
  leftThighDir: Vec3;
  rightThighDir: Vec3;
  leftShinDir: Vec3;
  rightShinDir: Vec3;
  upperLenL: number; upperLenR: number;
  foreLenL: number; foreLenR: number;
  thighLenL: number; thighLenR: number;
  shinLenL: number; shinLenR: number;
}

const skeletonInputArb: fc.Arbitrary<SkeletonInput> = fc.record({
  leftArmDir: directionArb,
  rightArmDir: directionArb,
  leftForearmDir: directionArb,
  rightForearmDir: directionArb,
  leftThighDir: directionArb,
  rightThighDir: directionArb,
  leftShinDir: directionArb,
  rightShinDir: directionArb,
  upperLenL: fc.double({ min: 0.2, max: 0.35, noDefaultInfinity: true, noNaN: true }),
  upperLenR: fc.double({ min: 0.2, max: 0.35, noDefaultInfinity: true, noNaN: true }),
  foreLenL: fc.double({ min: 0.2, max: 0.3, noDefaultInfinity: true, noNaN: true }),
  foreLenR: fc.double({ min: 0.2, max: 0.3, noDefaultInfinity: true, noNaN: true }),
  thighLenL: fc.double({ min: 0.35, max: 0.55, noDefaultInfinity: true, noNaN: true }),
  thighLenR: fc.double({ min: 0.35, max: 0.55, noDefaultInfinity: true, noNaN: true }),
  shinLenL: fc.double({ min: 0.3, max: 0.5, noDefaultInfinity: true, noNaN: true }),
  shinLenR: fc.double({ min: 0.3, max: 0.5, noDefaultInfinity: true, noNaN: true }),
});

/** Kind of flaw injected into some poses (~8% of samples). */
type Flaw =
  | { kind: 'none' }
  | { kind: 'lowVisibility'; joint: JointName }
  | { kind: 'degenerate'; joint: JointName };

const jointArb: fc.Arbitrary<JointName> = fc.constantFrom(
  ...(JOINT_NAMES as readonly JointName[]),
);

const flawArb: fc.Arbitrary<Flaw> = fc
  .integer({ min: 0, max: 99 })
  .chain(sel =>
    sel < 92
      ? fc.constant<Flaw>({ kind: 'none' })
      : sel < 97
        ? jointArb.map((joint): Flaw => ({ kind: 'lowVisibility', joint }))
        : jointArb.map((joint): Flaw => ({ kind: 'degenerate', joint })),
  );

/** Build the 33-landmark pose from a skeleton input plus optional flaw. */
function buildPose(input: SkeletonInput, flaw: Flaw): WorldLandmarks {
  const goodVis = 0.9;

  const mk = (p: Vec3, visibility = goodVis): Landmark => ({
    x: p.x,
    y: p.y,
    z: p.z,
    visibility,
  });

  // Torso: hips around the origin (world landmarks are hip-centered),
  // shoulders roughly half a meter above.
  const leftHip = vec(0.1, 0, 0);
  const rightHip = vec(-0.1, 0, 0);
  const leftShoulder = vec(0.18, 0.5, 0);
  const rightShoulder = vec(-0.18, 0.5, 0);

  const leftElbow = place(leftShoulder, input.leftArmDir, input.upperLenL);
  const rightElbow = place(rightShoulder, input.rightArmDir, input.upperLenR);
  const leftWrist = place(leftElbow, input.leftForearmDir, input.foreLenL);
  const rightWrist = place(rightElbow, input.rightForearmDir, input.foreLenR);

  const leftKnee = place(leftHip, input.leftThighDir, input.thighLenL);
  const rightKnee = place(rightHip, input.rightThighDir, input.thighLenR);
  const leftAnkle = place(leftKnee, input.leftShinDir, input.shinLenL);
  const rightAnkle = place(rightKnee, input.rightShinDir, input.shinLenR);

  // Assemble 33 landmarks; non-scored indices get plausible filler.
  const pose: WorldLandmarks = Array.from({ length: 33 }, (_, i) =>
    mk(vec(i * 0.01 - 0.15, 0.2, 0)),
  );

  pose[LEFT_SHOULDER] = mk(leftShoulder);
  pose[RIGHT_SHOULDER] = mk(rightShoulder);
  pose[LEFT_ELBOW] = mk(leftElbow);
  pose[RIGHT_ELBOW] = mk(rightElbow);
  pose[LEFT_WRIST] = mk(leftWrist);
  pose[RIGHT_WRIST] = mk(rightWrist);
  pose[LEFT_HIP] = mk(leftHip);
  pose[RIGHT_HIP] = mk(rightHip);
  pose[LEFT_KNEE] = mk(leftKnee);
  pose[RIGHT_KNEE] = mk(rightKnee);
  pose[LEFT_ANKLE] = mk(leftAnkle);
  pose[RIGHT_ANKLE] = mk(rightAnkle);

  if (flaw.kind === 'none') {
    return pose;
  }

  const [a, mid, b] = JOINTS[flaw.joint];
  if (flaw.kind === 'lowVisibility') {
    // Drop visibility on the joint's defining triple below 0.5.
    const low = 0.3;
    pose[a] = { ...pose[a], visibility: low };
    pose[mid] = { ...pose[mid], visibility: low };
    pose[b] = { ...pose[b], visibility: low };
  } else {
    // Degenerate: move the joint's middle landmark exactly onto `a`
    // so |u| = |a - mid| = 0 → angle is null, never NaN.
    pose[mid] = { ...pose[a] };
  }
  return pose;
}

export const poseArb: fc.Arbitrary<WorldLandmarks> = fc
  .record({ input: skeletonInputArb, flaw: flawArb })
  .map(({ input, flaw }) => buildPose(input, flaw));

// ---------------------------------------------------------------------------
// angleMapArb — finite degrees in [0, 180] over a non-empty subset of joints.
// ---------------------------------------------------------------------------

export const angleMapArb: fc.Arbitrary<AngleMap> = fc
  .uniqueArray(jointArb, { minLength: 1, maxLength: JOINT_NAMES.length })
  .chain(joints =>
    fc.tuple(...joints.map(() => degreeArb)).map(degrees => {
      const map: AngleMap = {};
      joints.forEach((joint, i) => {
        map[joint] = degrees[i];
      });
      return map;
    }),
  );

// ---------------------------------------------------------------------------
// choreographyArb — songBpm 60–240, 1–20 keyframes, finite beats in [0, 512],
// no landmarks. Beats are 0.1 multiples and sorted ascending.
// ---------------------------------------------------------------------------

const beatArb = fc.integer({ min: 0, max: 5120 }).map(tenths => tenths / 10);

export const choreographyArb: fc.Arbitrary<Choreography> = fc
  .record({
    songBpm: fc.integer({ min: 600, max: 2400 }).map(tenths => tenths / 10),
    beats: fc.uniqueArray(beatArb, { minLength: 1, maxLength: 20 }),
  })
  .chain(({ songBpm, beats }) =>
    fc
      .array(angleMapArb, { minLength: beats.length, maxLength: beats.length })
      .map(angleMaps => {
        const sorted = [...beats].sort((p, q) => p - q);
        const keyframes: Keyframe[] = sorted.map((beat, i) => ({
          beat,
          angles: angleMaps[i],
        }));
        return { songBpm, keyframes } satisfies Choreography;
      }),
  );

// ---------------------------------------------------------------------------
// scoringConfigArb — tolerance in (0, 120], passThreshold in [0, 1],
// minScoredJoints 0–8, non-negative weights over subsets of joints
// (possibly empty → all joints default to weight 1).
// ---------------------------------------------------------------------------

const weightArb = fc.integer({ min: 0, max: 50 }).map(tenths => tenths / 10);

export const scoringConfigArb: fc.Arbitrary<ScoringConfig> = fc
  .record({
    toleranceTenths: fc.integer({ min: 1, max: 1200 }),
    passThreshold: fc.double({ min: 0, max: 1, noDefaultInfinity: true, noNaN: true }),
    minScoredJoints: fc.integer({ min: 0, max: 8 }),
    weightedJoints: fc.uniqueArray(jointArb, { maxLength: JOINT_NAMES.length }),
  })
  .chain(({ toleranceTenths, passThreshold, minScoredJoints, weightedJoints }) =>
    fc
      .array(weightArb, { minLength: weightedJoints.length, maxLength: weightedJoints.length })
      .map(values => {
        const weights: JointWeights = {};
        weightedJoints.forEach((joint, i) => {
          weights[joint] = values[i];
        });
        return {
          toleranceDeg: toleranceTenths / 10,
          passThreshold,
          minScoredJoints,
          weights,
        } satisfies ScoringConfig;
      }),
  );

// ---------------------------------------------------------------------------
// sampleChoreography — fixed, realistic 4-keyframe choreography for the
// statistical Property 4 test (10,000 random poses, < 2% pass).
// ---------------------------------------------------------------------------

function kf(beat: number, angles: AngleMap): Keyframe {
  return { beat, angles };
}

export const sampleChoreography: Choreography = {
  songBpm: 128,
  keyframes: [
    kf(0, {
      leftElbow: 90,
      rightElbow: 90,
      leftShoulder: 45,
      rightShoulder: 45,
      leftHip: 170,
      rightHip: 170,
      leftKnee: 175,
      rightKnee: 175,
    }),
    kf(4, {
      leftElbow: 160,
      rightElbow: 20,
      leftShoulder: 120,
      rightShoulder: 30,
      leftHip: 165,
      rightHip: 150,
      leftKnee: 170,
      rightKnee: 10,
    }),
    kf(8, {
      leftElbow: 30,
      rightElbow: 150,
      leftShoulder: 60,
      rightShoulder: 115,
      leftHip: 150,
      rightHip: 165,
      leftKnee: 90,
      rightKnee: 175,
    }),
    kf(12, {
      leftElbow: 115,
      rightElbow: 65,
      leftShoulder: 90,
      rightShoulder: 75,
      leftHip: 160,
      rightHip: 160,
      leftKnee: 120,
      rightKnee: 120,
    }),
  ],
};
