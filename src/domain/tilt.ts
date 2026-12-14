// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How a cover leans as the phone turns or a finger drags it (0.11.0), like a card held to the
 * light. The lean comes from how far the phone has turned from the way it is being held, not from
 * level, so a phone held at a reading angle shows the cover flat; the resting angle follows slowly,
 * so the cover settles back when the phone is held still. Worklets, run on the UI thread.
 */

export const TILT = {
  /** The most the cover leans, in degrees. */
  maxDeg: 10,
  /** Degrees of lean for each degree the phone turns. */
  perDegree: 0.6,
  /** Degrees of lean for each point a finger drags. */
  perPoint: 0.08,
  /** How much of the gap the resting angle closes at each reading (about 30 a second). */
  follow: 0.02,
} as const;

export interface Attitude {
  /** Radians, as the rotation sensor gives them. */
  pitch: number;
  roll: number;
}

const toDeg = (radians: number) => {
  'worklet';
  return (radians * 180) / Math.PI;
};

/** The lean, in degrees: `x` turns it about its upright (left and right), `y` about its width. */
export function leanFrom(
  now: Attitude,
  rest: Attitude,
  dragX: number,
  dragY: number,
): { x: number; y: number } {
  'worklet';
  const clamp = (v: number) =>
    Math.max(-TILT.maxDeg, Math.min(TILT.maxDeg, v)) + 0;
  return {
    x: clamp(
      toDeg(now.roll - rest.roll) * TILT.perDegree + dragX * TILT.perPoint,
    ),
    y: clamp(
      toDeg(now.pitch - rest.pitch) * TILT.perDegree - dragY * TILT.perPoint,
    ),
  };
}

/** The resting angle after one more reading: a little nearer the way the phone is held now. */
export function driftBaseline(rest: Attitude, now: Attitude): Attitude {
  'worklet';
  return {
    pitch: rest.pitch + (now.pitch - rest.pitch) * TILT.follow,
    roll: rest.roll + (now.roll - rest.roll) * TILT.follow,
  };
}
