// SPDX-License-Identifier: AGPL-3.0-or-later
/** The moments the app celebrates, and the haptic each one plays. Pure data, no I/O. */
import type { Tier } from './unlocks';

export type CelebrationKind = 'bookAdded' | 'finished' | 'circle' | 'goal';

/** One beat of a haptic pattern: a tap, or a held buzz for `duration` ms. */
export interface HapticBeat {
  /** From the pattern's start, in ms. */
  time: number;
  type: 'transient' | 'continuous';
  duration?: number;
  /** 0 to 1. */
  intensity: number;
  /** 0 to 1: soft and round, up to crisp. */
  sharpness: number;
}

const tap = (time: number, intensity: number, sharpness = 0.5): HapticBeat => ({
  time,
  type: 'transient',
  intensity,
  sharpness,
});

const hum = (
  time: number,
  duration: number,
  intensity: number,
  sharpness = 0.3,
): HapticBeat => ({ time, type: 'continuous', duration, intensity, sharpness });

/**
 * Longer, fuller haptics than the dial's ticks (user, 2026-11-18). A book joining the library is
 * the longest: a soft swell that lands with a firm tap, like a book set down on a shelf.
 */
export const HAPTIC_PATTERNS: Record<CelebrationKind, HapticBeat[]> = {
  bookAdded: [tap(0, 0.5), hum(40, 700, 0.45, 0.2), tap(780, 1, 0.7)],
  finished: [tap(0, 0.5), tap(110, 0.75), tap(220, 1, 0.7), hum(330, 380, 0.55)],
  circle: [tap(0, 0.85, 0.6), tap(150, 0.85, 0.6), hum(300, 320, 0.5)],
  goal: [
    tap(0, 0.5),
    tap(100, 0.7),
    tap(200, 0.85),
    tap(300, 1, 0.8),
    hum(400, 500, 0.6),
    tap(950, 1, 0.8),
  ],
};

/** An unlock's haptic, longer the rarer the cover: Legendary plays the longest. */
export const UNLOCK_HAPTICS: Record<Tier, HapticBeat[]> = {
  common: [tap(0, 0.6)],
  uncommon: [tap(0, 0.6), tap(120, 0.85, 0.6)],
  rare: [tap(0, 0.6), tap(110, 0.8), tap(220, 1, 0.7), hum(330, 300, 0.5)],
  legendary: [
    tap(0, 0.6),
    tap(100, 0.8),
    tap(200, 1, 0.8),
    hum(300, 600, 0.6),
    tap(950, 1, 0.9),
    hum(1000, 300, 0.4),
  ],
};

/**
 * An unlock's confetti: none for Common, a small puff for Uncommon, a gilt burst for Rare, and the
 * full fall in gilt and the accent for Legendary.
 */
export function unlockConfetti(
  tier: Tier,
): { pieces: number; gilt: boolean } | null {
  switch (tier) {
    case 'common':
      return null;
    case 'uncommon':
      return { pieces: 12, gilt: false };
    case 'rare':
      return { pieces: 28, gilt: true };
    case 'legendary':
      return { pieces: 64, gilt: true };
  }
}

/** Confetti marks the milestones; a book added only plays its haptic. */
export function hasConfetti(kind: CelebrationKind): boolean {
  return kind !== 'bookAdded';
}

/** Whether a finish just reached the yearly goal: under it before, at or over it now. */
export function reachedGoal(
  before: number,
  after: number,
  goal: number | null,
): boolean {
  return goal !== null && before < goal && after >= goal;
}

/** How long the confetti falls, in ms. Quick, per the user's call on motion. */
export const CONFETTI_MS = 1400;

export interface ConfettiPiece {
  /** Where it starts, as a share of the screen's width. */
  x: number;
  /** How far it drifts sideways while falling, as a share of the width. */
  drift: number;
  /** How far it falls, as a share of the height. */
  fall: number;
  /** Its turns while falling. */
  spin: number;
  /** When it starts, as a share of the whole fall. */
  delay: number;
  /** Which of the theme's colours it takes. */
  colour: number;
  /** Long thin strips and small squares. */
  wide: boolean;
}

/** A small seeded random source, so a burst can be tested and replayed. */
function random(seed: number): () => number {
  const MODULUS = 2147483647;
  let state = Math.abs(Math.floor(seed)) % MODULUS || 1;
  return () => {
    state = (state * 16807) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
}

/** `count` pieces for one burst, spread over `colours` theme colours. */
export function confettiPieces(
  seed: number,
  count: number,
  colours: number,
): ConfettiPiece[] {
  const next = random(seed);
  return Array.from({ length: count }, (_, i) => ({
    x: 0.1 + next() * 0.8,
    drift: (next() - 0.5) * 0.3,
    fall: 0.55 + next() * 0.45,
    spin: (next() - 0.5) * 4,
    delay: next() * 0.25,
    colour: i % colours,
    wide: next() < 0.5,
  }));
}
