// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The small fan of covers on each stop of Me's shelf wheel (0.10.0): the front cover straight,
 * each one behind it a little to the right, turned and smaller. The open shelf (0.11.1) starts
 * its first covers in these poses, so the fan turns into the row.
 */

/** How many covers a fan shows. */
export const FAN_COVERS = 3;
/** The room under its covers, which all stand on one line. */
export const FAN_FOOT = 6;

/** The pose of the cover `depth` places behind the front one. */
export function fanPose(depth: number): {
  translateX: number;
  rotate: number;
  scale: number;
} {
  'worklet';
  return { translateX: depth * 10, rotate: depth * 6, scale: 1 - depth * 0.06 };
}
