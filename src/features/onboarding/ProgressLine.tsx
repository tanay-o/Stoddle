// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { spring } from '../../ui/motion';
import { makeStyles, spacing } from '../../ui/theme';

interface Props {
  step: number;
  of: number;
}

/** A thin line across the top that fills as onboarding goes on. */
export function ProgressLine({ step, of }: Props) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const share = useSharedValue(Math.max(0, step - 1) / of);
  useEffect(() => {
    const target = step / of;
    share.value = reduced ? target : withSpring(target, spring.glide);
  }, [step, of, reduced, share]);
  const fill = useAnimatedStyle(() => ({ width: `${share.value * 100}%` }));
  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step} of ${of}`}
      accessibilityValue={{ min: 0, max: of, now: step }}
    >
      <Animated.View style={[styles.fill, fill]} />
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  track: {
    height: 2,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    backgroundColor: colors.rule,
    borderRadius: 1,
    overflow: 'hidden',
  },
  fill: { ...StyleSheet.absoluteFill, backgroundColor: colors.buckram },
}));
