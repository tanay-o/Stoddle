// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A title too wide for its line scrolls slowly to its end, rests, and comes back. These are the
 * numbers: no scroll when it fits, and a speed that reads, whatever the length.
 */

/** Points a second: slow enough to read while it moves. */
export const MARQUEE_SPEED = 30;
/** The rest at each end, so the start and the end can be read. */
export const MARQUEE_PAUSE_MS = 1600;

/** How far the text moves, 0 when it fits. Rounds away a fraction of a point of overflow. */
export function marqueeTravel(textWidth: number, boxWidth: number): number {
  const over = textWidth - boxWidth;
  return over > 1 ? Math.ceil(over) : 0;
}

/** How long one way takes for `travel` points; never under half a second. */
export function marqueeMs(travel: number): number {
  return Math.max(500, Math.round((travel / MARQUEE_SPEED) * 1000));
}
