// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The colours in a circle round the picture (setup, 1.2): where each stands, which one the round
 * handle is nearest, and the short way to it. Angles are in radians, from the top and clockwise.
 * Pure; read on the UI thread too.
 */
const TURN = 2 * Math.PI;

/** Where place `i` of `count` is. */
export function ringAngle(i: number, count: number): number {
  'worklet';
  return (i / count) * TURN;
}

/** The angle of a point, given from the ring's middle. */
export function angleOf(x: number, y: number): number {
  'worklet';
  const angle = Math.atan2(x, -y);
  return angle < 0 ? angle + TURN : angle;
}

/** The place nearest an angle, however many turns it has made. */
export function nearestPlace(angle: number, count: number): number {
  'worklet';
  // Added before the second remainder, so just left of the top is never below nothing.
  return ((Math.round((angle / TURN) * count) % count) + count) % count;
}

/** `to`, told so that going there from `from` is never more than half a turn. */
export function shortWay(from: number, to: number): number {
  'worklet';
  return to + Math.round((from - to) / TURN) * TURN;
}
