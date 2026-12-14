// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The pulse out of the nav dial when Bloom is earned: one soft circle in the theme's colour that
 * grows a little from under the dial and fades. With Reduce Motion it only fades. It never takes
 * a touch.
 */
import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { ease } from '../ui/motion';
import { sizes, useColors } from '../ui/theme';

export const PULSE_MS = 800;
/** How far it grows, from the dial's own size. */
const TO = 1.8;
/** The one size it shows at with Reduce Motion. */
const STILL = 1.4;
/** How strong it starts. */
const STRENGTH = 0.35;

export function BloomBurst() {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const gone = useSharedValue(0);

  useEffect(() => {
    gone.value = withTiming(1, { duration: PULSE_MS, easing: ease.out });
  }, [gone]);

  const pose = useAnimatedStyle(() => ({
    opacity: STRENGTH * (1 - gone.value),
    transform: [{ scale: reduceMotion ? STILL : 1 + (TO - 1) * gone.value }],
  }));

  return (
    <Animated.View
      testID="bloom-burst"
      pointerEvents="none"
      style={[styles.pulse, { backgroundColor: colors.buckram }, pose]}
    />
  );
}

const styles = StyleSheet.create({
  pulse: {
    position: 'absolute',
    top: 0,
    width: sizes.dial,
    height: sizes.dial,
    borderRadius: sizes.dial / 2,
  },
});
