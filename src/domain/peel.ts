// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A cover peeled off a book (1.2; the user's design, 2026-12-27). The sheet is held by its lower
 * right corner and rolls back over itself as the corner follows a finger. Everything is measured
 * on the cover, from its top left corner; the drawing is `ui/peelShader`.
 */

export interface Spot {
  x: number;
  y: number;
}

/** Where the sheet is rolled: it lies flat before `fold`, measured along `x`, `y`. */
export interface Peel {
  /** The way the sheet lifts from: from the finger to where the corner was. */
  x: number;
  y: number;
  fold: number;
  /** How round the roll is. */
  roll: number;
}

/** The roundest the roll gets. */
const ROLL = 20;
/** The corner before anyone touches it: lifted a little, so it is seen to come off. */
export const LIFTED: Spot = { x: -40, y: -46 };
/** Let go past this share of the way across, the sheet comes off; before it, it lies down again. */
const FREE_AT = 0.42;
/** A flick this fast, in points a second, takes it off from anywhere past the first pull. */
const FLICK = 900;
const PULLED = 60;

/** The roll when the corner has been taken from its place to `moved` from there. */
export function peelAt(corner: Spot, moved: Spot): Peel {
  'worklet';
  const far = Math.hypot(moved.x, moved.y);
  if (far < 1) return { x: 1, y: 0, fold: corner.x * 4, roll: 1 };
  const x = -moved.x / far;
  const y = -moved.y / far;
  const roll = Math.min(ROLL, far / Math.PI);
  // The corner is over the finger: half the way there, less what the roll itself takes.
  const at = corner.x * x + corner.y * y;
  return { x, y, fold: at - (far + Math.PI * roll) / 2, roll };
}

/** The corner under a finger that has moved by `by`: never pulled out past its own place. */
export function pulledTo(by: Spot): Spot {
  'worklet';
  return {
    x: Math.min(-2, LIFTED.x + by.x),
    y: Math.min(-2, LIFTED.y + by.y),
  };
}

/** How much of the way across the cover the corner is, from 0 to 1. */
export function peeled(corner: Spot, moved: Spot): number {
  'worklet';
  return Math.min(
    1,
    Math.hypot(moved.x, moved.y) / Math.hypot(corner.x, corner.y),
  );
}

/** Whether a sheet let go here comes off. */
export function comesOff(corner: Spot, moved: Spot, velocity: Spot): boolean {
  'worklet';
  const far = Math.hypot(moved.x, moved.y);
  if (peeled(corner, moved) > FREE_AT) return true;
  const away = -(moved.x * velocity.x + moved.y * velocity.y) / (far || 1);
  return far > PULLED && -away > FLICK;
}

/** Where the corner goes for the whole sheet to leave the screen, the way it was being pulled. */
export function goneFrom(corner: Spot, moved: Spot, screen: Spot): Spot {
  'worklet';
  const far = Math.hypot(moved.x, moved.y) || 1;
  // The far edge of a turned sheet trails its corner by the sheet itself.
  const reach = Math.hypot(screen.x, screen.y) + Math.hypot(corner.x, corner.y);
  return { x: (moved.x / far) * reach, y: (moved.y / far) * reach };
}
