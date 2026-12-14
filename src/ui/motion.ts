// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The motion kit: every animation takes its duration, curve and spring from here, so the app
 * moves as one thing. Under Reduce Motion every move becomes a quick cross-fade.
 */
import { Easing, ReduceMotion } from 'react-native-reanimated';
import type {
  WithSpringConfig,
  WithTimingConfig,
} from 'react-native-reanimated';

import { DURATION, SPRING, exitMs } from '../domain/motionValues';

export const duration = DURATION;

export const ease = {
  /** The house curve: anything arriving. */
  out: Easing.out(Easing.cubic),
  /** Between two resting places that are both on screen. */
  inOut: Easing.inOut(Easing.cubic),
  /** Exits. */
  in: Easing.in(Easing.quad),
} as const;

export type DurationKind = keyof typeof DURATION;
export type EaseKind = keyof typeof ease;

export const spring: Record<keyof typeof SPRING, WithSpringConfig> = {
  glide: { ...SPRING.glide, reduceMotion: ReduceMotion.Never },
  pop: { ...SPRING.pop, reduceMotion: ReduceMotion.Never },
};

/**
 * A timing config from the kit. Exits (`ease` 'in') run about 20% shorter. With `reduced`, it is
 * a quick linear fade, whatever was asked for.
 */
export function motionTiming(
  kind: DurationKind,
  curve: EaseKind,
  reduced: boolean,
): WithTimingConfig {
  if (reduced)
    return {
      duration: DURATION.quick,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.Never,
    };
  const ms = DURATION[kind];
  return {
    duration: curve === 'in' ? exitMs(ms) : ms,
    easing: ease[curve],
    reduceMotion: ReduceMotion.Never,
  };
}
