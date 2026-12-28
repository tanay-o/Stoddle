// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where the label that says why the mist has a colour stands (user, 2026-12-28): above whatever is
 * out round the dial. At rest that is the screen's own gems; as the dial is held it goes up with
 * the tabs, over their name, and higher with the name when a tab's own gems come out. It fades
 * with the mist, and takes touches only while it can be seen.
 */
import React, { useState } from 'react';
import type { ReactNode } from 'react';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { StyleSheet } from 'react-native';
import { scheduleOnRN } from 'react-native-worklets';

import { spacing } from '../ui/theme';

/** It shows from this much mist, in full from `FULL`, and takes touches above `TOUCH`. */
const FROM = 0.35;
const FULL = 0.85;
const TOUCH = 0.5;

export function DialMistLabel({
  amount,
  closed,
  overGems,
  open,
  lift,
  pageIn,
  progress,
  up,
  children,
}: {
  /** How much mist there is, 0 to 1. */
  amount: SharedValue<number>;
  /** What it stands on, from the bottom of the window: the dial alone, */
  closed: number;
  /** the screen's own gems, */
  overGems: number;
  /** and the open dial's name, which goes `lift` higher for a tab's own gems. */
  open: number;
  lift: number;
  /** How far out the screen's gems, the tabs, and the name's lift are, 0 to 1. */
  pageIn: SharedValue<number>;
  progress: SharedValue<number>;
  up: SharedValue<number>;
  children: ReactNode;
}) {
  const placed = useAnimatedStyle(() => {
    const seen = Math.min(
      1,
      Math.max(0, (amount.value - FROM) / (FULL - FROM)),
    );
    const rest = closed + (overGems - closed) * pageIn.value;
    const held = open + lift * up.value;
    return {
      opacity: seen * seen * (3 - 2 * seen),
      transform: [{ translateY: -(rest + (held - rest) * progress.value) }],
    };
  });
  const [touchable, setTouchable] = useState(true);
  useAnimatedReaction(
    () => amount.value > TOUCH,
    (now, before) => {
      if (now !== before) scheduleOnRN(setTouchable, now);
    },
  );
  return (
    <Animated.View
      testID="dial-mist-label"
      pointerEvents={touchable ? 'box-none' : 'none'}
      style={[styles.label, placed]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  label: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.sm,
    alignItems: 'center',
  },
});
