// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a vertical swipe on the Reading-now cover in the middle means: down to log reading, up to
 * open View more. A mostly-sideways drag is the shelf's, to turn. A worklet, so the gesture can
 * decide on the UI thread.
 */

export type SwipeIntent = 'log' | 'more' | null;

/** How far the thumb goes (points), or how fast (points a second), for a swipe to count. */
export const SWIPE_DISTANCE = 40;
export const SWIPE_VELOCITY = 600;
/** How much more vertical than sideways a drag must be. */
const STEEPNESS = 1.5;

export function swipeIntent(dx: number, dy: number, vy: number): SwipeIntent {
  'worklet';
  if (Math.abs(dy) <= Math.abs(dx) * STEEPNESS) return null;
  if (Math.abs(dy) < SWIPE_DISTANCE && Math.abs(vy) < SWIPE_VELOCITY)
    return null;
  const down = dy !== 0 ? dy > 0 : vy > 0;
  return down ? 'log' : 'more';
}
