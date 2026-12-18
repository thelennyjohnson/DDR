/**
 * Game scoring adapter (chunk A3). Pure TypeScript, no DOM.
 *
 * Compares the player's world landmarks to a reference pose using only the
 * joints visible in BOTH. Close (upper body) and far (full body) players are
 * scored as a percentage of the joints used, so they are comparable.
 */
import { computeJointAngles } from './angles';
import { scoreKeyframe } from './scoring';
import {
  DEFAULT_SCORING_CONFIG,
  LEFT_ANKLE,
  LEFT_KNEE,
  RIGHT_ANKLE,
  RIGHT_KNEE,
  type JointName,
  type Landmark,
  type ScoringConfig,
} from './types';

export type BodyMode = 'upper' | 'full';

export interface BeatScoreConfig {
  /** A landmark counts as visible when visibility >= this. Default 0.5. */
  visibilityThreshold: number;
  /** Underlying per-joint scoring config. */
  scoring: ScoringConfig;
}

export const DEFAULT_BEAT_SCORE_CONFIG: BeatScoreConfig = {
  visibilityThreshold: 0.5,
  scoring: DEFAULT_SCORING_CONFIG,
};

export interface BeatScore {
  /** 0..100 */
  score: number;
  mode: BodyMode;
  /** Number of joints actually scored. */
  jointsUsed: number;
}

/** Upper set: head 0, shoulders/elbows/wrists 11-16, hips 23-24. */
export const UPPER_LANDMARKS: readonly number[] = [0, 11, 12, 13, 14, 15, 16, 23, 24];
/** Full set adds knees + ankles. */
export const LEG_LANDMARKS: readonly number[] = [LEFT_KNEE, RIGHT_KNEE, LEFT_ANKLE, RIGHT_ANKLE];

const EMPTY: BeatScore = { score: 0, mode: 'upper', jointsUsed: 0 };

function visible(l: Landmark | undefined, thr: number): boolean {
  return !!l && Number.isFinite(l.visibility) && l.visibility >= thr
    && Number.isFinite(l.x) && Number.isFinite(l.y) && Number.isFinite(l.z);
}

/**
 * Score one beat. Never throws on missing/short/low-visibility input;
 * returns score 0 when too few joints are usable.
 */
export function scoreBeat(
  playerWorld: readonly Landmark[] | null | undefined,
  refWorld: readonly Landmark[] | null | undefined,
  config: BeatScoreConfig = DEFAULT_BEAT_SCORE_CONFIG,
): BeatScore {
  if (!playerWorld || !refWorld || !playerWorld.length || !refWorld.length) return { ...EMPTY };
  const thr = config.visibilityThreshold;
  const both = (i: number) => visible(playerWorld[i], thr) && visible(refWorld[i], thr);

  const mode: BodyMode = LEG_LANDMARKS.every(both) ? 'full' : 'upper';
  const allowed = new Set<number>(mode === 'full' ? [...UPPER_LANDMARKS, ...LEG_LANDMARKS] : UPPER_LANDMARKS);

  // Keep a landmark only if allowed and visible in both; otherwise hide it in both
  const mask = (src: readonly Landmark[]): Landmark[] =>
    Array.from({ length: 33 }, (_, i) =>
      allowed.has(i) && both(i) ? src[i] : { x: 0, y: 0, z: 0, visibility: 0 });

  const pAngles = computeJointAngles(mask(playerWorld));
  const rAngles = computeJointAngles(mask(refWorld));
  const refAngles: Partial<Record<JointName, number>> = {};
  for (const k of Object.keys(rAngles) as JointName[]) {
    const v = rAngles[k];
    if (v !== null && v !== undefined) refAngles[k] = v;
  }

  const res = scoreKeyframe(pAngles, { beat: 0, angles: refAngles }, config.scoring);
  if (res.scoredJointCount < config.scoring.minScoredJoints) {
    return { score: 0, mode, jointsUsed: res.scoredJointCount };
  }
  const score = Math.max(0, Math.min(100, res.keyframeScore * 100));
  return { score: Number.isFinite(score) ? score : 0, mode, jointsUsed: res.scoredJointCount };
}

/**
 * Framing check (A6): which body mode does this single pose look like?
 * 'full' when knees+ankles are visible (and inside the image if `inImage` is true), else 'upper'.
 * Returns null when not even the upper body (a shoulder) is visible.
 */
export function detectBodyMode(
  lm: readonly Landmark[] | null | undefined,
  visibilityThreshold = 0.5,
  inImage = false,
): BodyMode | null {
  if (!lm || lm.length < 33) return null
  const ok = (i: number, thr: number) => {
    const l = lm[i]
    if (!visible(l, thr)) return false
    return !inImage || (l.x >= 0 && l.x <= 1 && l.y >= 0 && l.y <= 1)
  }
  if (!ok(11, 0.4) && !ok(12, 0.4)) return null
  return LEG_LANDMARKS.every(i => ok(i, visibilityThreshold)) ? 'full' : 'upper'
}
