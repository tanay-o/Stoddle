// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect } from 'react';
import {} from 'react-native';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { makeStyles, radius } from './theme';

const PULSE_MS = 1200;
const LINE = 12;

/** A rule-coloured shape in the real size of what is loading. One slow pulse, none with Reduce Motion. */
export function Skeleton({
  width,
  height,
  style,
}: {
  width: DimensionValue;
  height: DimensionValue;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    pulse.value = withRepeat(
      withTiming(0.5, {
        duration: PULSE_MS,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      true,
    );
  }, [reduceMotion, pulse]);

  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.shape, { width, height }, style, animated]}
    />
  );
}

/** A line of text that hasn't loaded. */
export function SkeletonLine({ width }: { width: DimensionValue }) {
  const styles = useStyles();
  return <Skeleton width={width} height={LINE} style={styles.line} />;
}

const useStyles = makeStyles(colors => ({
  shape: { backgroundColor: colors.rule, borderRadius: radius.sm },
  line: { borderRadius: LINE / 2 },
}));
