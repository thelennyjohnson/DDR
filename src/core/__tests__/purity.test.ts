// Feature: pose-scoring-core, Task 11.1: purity test and static import check.
//
// 1. Determinism smoke: scoreKeyframe is a pure function; calling it twice
//    on identical input in a DOM-free node process yields deep-equal
//    KeyframeResults.
// 2. Static boundary: no file under src/core imports
//    `@mediapipe/tasks-vision`, and no non-test source references the
//    `document` or `window` globals.
// Validates: Requirements 1.1, 1.2

import fc from 'fast-check';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeJointAngles } from '../angles';
import { scoreKeyframe } from '../scoring';
import type { Keyframe } from '../types';
import { angleMapArb, poseArb, scoringConfigArb } from './arbitraries';

describe('purity (Requirements 1.1, 1.2)', () => {
  it('tests run in a DOM-free node environment', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof window).toBe('undefined');
  });

  it('scoreKeyframe is deterministic: identical input gives deep-equal results', () => {
    fc.assert(
      fc.property(poseArb, angleMapArb, scoringConfigArb, (pose, angles, config) => {
        const keyframe: Keyframe = { beat: 1, angles };
        const playerAngles = computeJointAngles(pose);

        const first = scoreKeyframe(playerAngles, keyframe, config);
        const second = scoreKeyframe(playerAngles, keyframe, config);

        expect(second).toEqual(first);
      }),
      { numRuns: 200 },
    );
  });
});

// ---------------------------------------------------------------------------
// Static boundary check (Requirement 1.2)
// ---------------------------------------------------------------------------

const CORE_ROOT = join(__dirname, '..');

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) continue;
    if (entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

/** All .ts files directly under src/core (non-test sources). */
const coreSources: string[] = listTsFiles(CORE_ROOT);

describe('static boundary: src/core has no DOM or MediaPipe dependencies', () => {
  it('finds the expected non-test core sources', () => {
    expect(coreSources.length).toBeGreaterThanOrEqual(4);
  });

  it('no src/core source imports @mediapipe/tasks-vision', () => {
    for (const file of coreSources) {
      const src = readFileSync(file, 'utf8');
      expect(
        src.includes('@mediapipe'),
        `${relative(process.cwd(), file)} must not import @mediapipe/tasks-vision`,
      ).toBe(false);
    }
  });

  it('no src/core source references the document or window globals', () => {
    // Runtime access patterns (a bare `document`/`window` identifier).
    const domPatterns = [
      /\bdocument\s*\./,
      /\bdocument\s*\[/,
      /\bwindow\s*\./,
      /\bwindow\s*\[/,
      /globalThis\s*\.\s*(document|window)/,
    ];
    for (const file of coreSources) {
      const src = readFileSync(file, 'utf8');
      for (const pattern of domPatterns) {
        expect(
          pattern.test(src),
          `${relative(process.cwd(), file)} must not reference DOM globals (matched ${pattern})`,
        ).toBe(false);
      }
    }
  });
});
