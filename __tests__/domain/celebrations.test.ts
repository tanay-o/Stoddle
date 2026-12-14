// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  HAPTIC_PATTERNS,
  UNLOCK_HAPTICS,
  unlockConfetti,
  confettiPieces,
  hasConfetti,
  reachedGoal,
} from '../../src/domain/celebrations';

const end = (kind: keyof typeof HAPTIC_PATTERNS) =>
  Math.max(...HAPTIC_PATTERNS[kind].map(b => b.time + (b.duration ?? 0)));

test('a book added plays the longest haptic, and every beat is in range', () => {
  for (const kind of ['finished', 'circle', 'goal'] as const)
    expect(end('bookAdded')).toBeGreaterThanOrEqual(end(kind) - 200);
  expect(end('bookAdded')).toBeGreaterThanOrEqual(750);
  for (const beats of Object.values(HAPTIC_PATTERNS)) {
    for (const beat of beats) {
      expect(beat.intensity).toBeGreaterThan(0);
      expect(beat.intensity).toBeLessThanOrEqual(1);
      expect(beat.sharpness).toBeGreaterThanOrEqual(0);
      expect(beat.sharpness).toBeLessThanOrEqual(1);
      if (beat.type === 'continuous') expect(beat.duration).toBeGreaterThan(0);
    }
    const times = beats.map(b => b.time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  }
});

test('confetti marks milestones, not a book added', () => {
  expect(hasConfetti('bookAdded')).toBe(false);
  expect(hasConfetti('finished')).toBe(true);
  expect(hasConfetti('circle')).toBe(true);
  expect(hasConfetti('goal')).toBe(true);
});

test('the goal is reached once: on the finish that crosses it', () => {
  expect(reachedGoal(11, 12, 12)).toBe(true);
  expect(reachedGoal(12, 13, 12)).toBe(false);
  expect(reachedGoal(10, 11, 12)).toBe(false);
  expect(reachedGoal(11, 12, null)).toBe(false);
});

test('a burst is the same for the same seed, on screen, and in the theme colours', () => {
  const pieces = confettiPieces(7, 30, 4);
  expect(confettiPieces(7, 30, 4)).toEqual(pieces);
  expect(pieces).toHaveLength(30);
  for (const piece of pieces) {
    expect(piece.x).toBeGreaterThanOrEqual(0.1);
    expect(piece.x).toBeLessThanOrEqual(0.9);
    expect(piece.colour).toBeLessThan(4);
    expect(piece.delay).toBeLessThan(0.25);
  }
});

describe('an unlock’s confetti and haptic, by tier', () => {
  test('Common has none, Uncommon a puff, Rare a gilt burst, Legendary the full fall', () => {
    expect(unlockConfetti('common')).toBeNull();
    expect(unlockConfetti('uncommon')).toEqual({ pieces: 12, gilt: false });
    expect(unlockConfetti('rare')).toEqual({ pieces: 28, gilt: true });
    expect(unlockConfetti('legendary')).toEqual({ pieces: 64, gilt: true });
  });
  test('the rarer the cover, the longer the haptic; Common is a short one', () => {
    const length = (beats: { time: number; duration?: number }[]) =>
      Math.max(...beats.map(b => b.time + (b.duration ?? 0)));
    expect(UNLOCK_HAPTICS.common).toHaveLength(1);
    expect(length(UNLOCK_HAPTICS.uncommon)).toBeLessThan(
      length(UNLOCK_HAPTICS.rare),
    );
    expect(length(UNLOCK_HAPTICS.rare)).toBeLessThan(
      length(UNLOCK_HAPTICS.legendary),
    );
  });
});
