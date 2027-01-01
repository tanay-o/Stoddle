// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The cover's flight into the book view: the cover you tapped on a shelf grows out of its place
 * into the large cover. Each function is a worklet, so the flight runs on the UI thread.
 */

import { BOOK, scaleForFront, tiltAt } from './book3d';
import type { BookPose } from './book3d';
import { DURATION } from './motionValues';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlightPose {
  translateX: number;
  translateY: number;
  scale: number;
}

/** How long the cover takes to land, and when the rest of the book view starts to show. */
export const FLIGHT_MS = DURATION.emphasized;
export const CONTENT_AFTER_MS = 180;

/**
 * Where the large cover sits, as a transform from its own place `to`, at `progress` 0 (over the
 * shelf cover `from`) to 1 (in place). Without `from`, it grows a little from where it lands.
 */
export function flightPose(
  from: Rect | null,
  to: Rect,
  progress: number,
): FlightPose {
  'worklet';
  const p = Math.max(0, Math.min(1, progress));
  if (!from || to.width <= 0)
    return { translateX: 0, translateY: 0, scale: 0.85 + 0.15 * p };
  const dx = from.x + from.width / 2 - (to.x + to.width / 2);
  const dy = from.y + from.height / 2 - (to.y + to.height / 2);
  const start = from.width / to.width;
  // `+ 0` turns -0 into 0 once it has landed.
  return {
    translateX: dx * (1 - p) + 0,
    translateY: dy * (1 - p) + 0,
    scale: start + (1 - start) * p,
  };
}

/**
 * The 3D book's flight (1.2): from the flat cover on Shelf, facing you, to where it rests turned by
 * `turn` degrees. `depth` is how thick it is: its front is that much nearer, so it starts smaller for
 * its front to lie exactly over the cover.
 */
export function bookFlight(
  from: Rect,
  to: Rect,
  progress: number,
  turn: number,
  depth: number,
  /** How wide it is for the usual shape: the same all the way, as its cover on Shelf is (2026-12-31). */
  wide = 1,
): BookPose {
  'worklet';
  const p = Math.max(0, Math.min(1, progress));
  const go = (a: number, b: number) => a + (b - a) * p;
  const start = scaleForFront(depth, from.height);
  return {
    turn: turn * p,
    tilt: tiltAt(turn * p),
    scale: go(start, to.height / BOOK.height),
    x: go(from.x + from.width / 2, to.x + to.width / 2),
    y: go(from.y + from.height / 2, to.y + to.height / 2),
    wide,
  };
}

/** A rect measured in the window, made relative to `origin`, another rect in the window. */
export function relativeTo(rect: Rect, origin: { x: number; y: number }): Rect {
  return { ...rect, x: rect.x - origin.x, y: rect.y - origin.y };
}

/**
 * The largest rect of a cover's shape (`aspect` = width / height) that fits in `area`, centred:
 * where the launch cover starts, filling the screen.
 */
export function screenFill(
  area: { width: number; height: number },
  aspect: number,
): Rect {
  const width = Math.min(area.width, area.height * aspect);
  const height = width / aspect;
  return {
    x: (area.width - width) / 2,
    y: (area.height - height) / 2,
    width,
    height,
  };
}

/**
 * The cover shown on its own to admire: the largest rect of its shape (`aspect` = width / height)
 * that fits in `area` inside `margin` on every side, centred. Never negative.
 */
export function fitCover(
  area: { width: number; height: number },
  aspect: number,
  margin: number,
): Rect {
  const inner = {
    width: Math.max(0, area.width - 2 * margin),
    height: Math.max(0, area.height - 2 * margin),
  };
  const fit = screenFill(inner, aspect);
  return { ...fit, x: fit.x + margin, y: fit.y + margin };
}

export type BackTarget = { kind: 'fly'; rect: Rect } | { kind: 'fade' };

/**
 * Where the large cover goes on the way back: to its book's shelf place as it is now, when that is
 * wholly on screen; otherwise it fades out where it is.
 */
export function backTarget(
  slot: Rect | null,
  screen: { width: number; height: number },
): BackTarget {
  if (!slot || slot.width <= 0 || slot.height <= 0) return { kind: 'fade' };
  const inside =
    slot.x >= 0 &&
    slot.y >= 0 &&
    slot.x + slot.width <= screen.width &&
    slot.y + slot.height <= screen.height;
  return inside ? { kind: 'fly', rect: slot } : { kind: 'fade' };
}
