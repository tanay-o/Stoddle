// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { makeStyles, radius, tabular } from './theme';

const STAMP_MS = 200;
const STAMP_FROM = 1.15;

/**
 * What a check-in button turns into: an inked stamp, set down with a short press
 * (1.15 to 1 over 200 ms). With Reduce Motion it fades in instead.
 */
export function Stamp({ title, detail }: { title: string; detail?: string }) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(1, {
      duration: STAMP_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress]);

  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      {
        scale: reduceMotion
          ? 1
          : STAMP_FROM - (STAMP_FROM - 1) * progress.value,
      },
      { rotate: '-3deg' },
    ],
  }));

  return (
    <Animated.View
      accessible
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      style={[styles.outer, animated]}
    >
      <View style={styles.inner}>
        <Text style={styles.title}>{title}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  outer: {
    alignSelf: 'center',
    padding: 3,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radius.sm + 3,
  },
  inner: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderWidth: 2,
    borderColor: colors.success,
    borderRadius: radius.sm,
  },
  title: {
    ...type.title3,
    fontFamily: type.title2.fontFamily,
    color: colors.success,
  },
  detail: { ...type.footnote, ...tabular, color: colors.success },
}));
