// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The dial's face: the open tab's icon (its children), and while Bloom is being shown, the flower
 * over "+N" in its place. The two cross-fade.
 */
import React, { useEffect } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { BloomIcon } from '../ui/icons';
import { duration, motionTiming } from '../ui/motion';
import { makeStyles, spacing, tabular, useColors } from '../ui/theme';
import { SIGNAL_MS } from './useBloomSignal';
import type { BloomSignal } from './useBloomSignal';

export function DialBloomFace({
  signal,
  children,
}: {
  signal: BloomSignal | null;
  children: ReactNode;
}) {
  const colors = useColors();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(0);
  const id = signal?.id;

  useEffect(() => {
    if (id === undefined) {
      cancelAnimation(shown);
      shown.value = withTiming(0, motionTiming('quick', 'in', reduceMotion));
      return;
    }
    shown.value = withSequence(
      withTiming(1, motionTiming('quick', 'out', reduceMotion)),
      withDelay(
        SIGNAL_MS - duration.quick * 2,
        withTiming(0, motionTiming('quick', 'in', reduceMotion)),
      ),
    );
  }, [id, shown, reduceMotion]);

  const icon = useAnimatedStyle(() => ({ opacity: 1 - shown.value }));
  const bloom = useAnimatedStyle(() => ({ opacity: shown.value }));

  return (
    <>
      <Animated.View style={[styles.face, icon]}>{children}</Animated.View>
      {signal ? (
        <Animated.View testID="dial-bloom" style={[styles.face, bloom]}>
          <BloomIcon color={colors.bloom} size={18} />
          <Text
            style={styles.amount}
            numberOfLines={1}
            adjustsFontSizeToFit
          >{`+${signal.amount}`}</Text>
        </Animated.View>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((colors, type) => ({
  face: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: {
    ...type.headline,
    ...tabular,
    color: colors.bloom,
    maxWidth: '100%',
    paddingHorizontal: spacing.xs,
  },
}));
