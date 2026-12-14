// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The lean of a cover being looked at (0.11.0): the phone's turn from how it is held, plus a
 * finger's drag, by the rule in `domain/tilt`. The drag springs back on lift; a drag that ends far
 * enough down calls `onSwipeDown`, and a tap calls `onTap`. Under Reduce Motion the cover stays
 * flat and only the tap and swipe work.
 */
import {
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import {
  SensorType,
  useAnimatedReaction,
  useAnimatedSensor,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { driftBaseline, leanFrom } from '../../domain/tilt';
import type { Attitude } from '../../domain/tilt';
import { spring } from '../../ui/motion';

/** A drag that ends this far down, or this fast, puts the cover back. */
const SWIPE_CLOSE = 80;
const SWIPE_CLOSE_SPEED = 800;

export function useCoverLean({
  onTap,
  onSwipeDown,
}: {
  onTap?: () => void;
  onSwipeDown?: () => void;
} = {}) {
  const reduceMotion = useReducedMotion();
  const sensor = useAnimatedSensor(SensorType.ROTATION, { interval: 32 });
  const rest = useSharedValue<Attitude | null>(null);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);

  useAnimatedReaction(
    () => sensor.sensor.value,
    now => {
      const at = { pitch: now.pitch, roll: now.roll };
      rest.value = rest.value ? driftBaseline(rest.value, at) : at;
    },
  );

  const lean = useDerivedValue(() => {
    if (reduceMotion) return { x: 0, y: 0 };
    const now = sensor.sensor.value;
    const at = { pitch: now.pitch, roll: now.roll };
    return leanFrom(at, rest.value ?? at, dragX.value, dragY.value);
  });

  const pan = usePanGesture({
    minDistance: 4,
    onUpdate: event => {
      'worklet';
      dragX.value = event.translationX;
      dragY.value = event.translationY;
    },
    onDeactivate: event => {
      'worklet';
      if (
        onSwipeDown &&
        (event.translationY > SWIPE_CLOSE ||
          event.velocityY > SWIPE_CLOSE_SPEED)
      )
        scheduleOnRN(onSwipeDown);
    },
    onFinalize: () => {
      'worklet';
      dragX.value = withSpring(0, spring.glide);
      dragY.value = withSpring(0, spring.glide);
    },
  });
  const tap = useTapGesture({
    onActivate: () => {
      'worklet';
      if (onTap) scheduleOnRN(onTap);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  return { lean, gesture };
}
