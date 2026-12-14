// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A capsule you hold for a second to confirm (0.10.0): it fills left to
 * right with light haptic ticks, and letting go early drains it. A screen reader confirms at once.
 * A longer hold (`holdMs`) can have more ticks (`ticks`) and a red fill (`danger`), as deleting a
 * profile does.
 */
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from './haptics';
import { duration, ease } from './motion';
import { makeStyles, radius, sizes, spacing } from './theme';

interface Props {
  label: string;
  onConfirm(): void;
  holdMs?: number;
  disabled?: boolean;
  /** How many haptic ticks to give while holding; three when left out. */
  ticks?: number;
  /** Fills in red, for something that can't be undone. */
  danger?: boolean;
}

/** Where in the hold each tick lands, and how firm it is (`haptics.hold` steps 0 to 7). */
function tickMarks(ticks?: number) {
  if (!ticks)
    return [
      { at: 0.25, step: 0 },
      { at: 0.5, step: 2 },
      { at: 0.75, step: 4 },
    ];
  return Array.from({ length: ticks }, (_, i) => ({
    at: (i + 1) / (ticks + 1),
    step: Math.min(7, Math.floor((i * 8) / ticks)),
  }));
}

export function HoldToConfirm({
  label,
  onConfirm,
  holdMs = 1000,
  disabled,
  ticks,
  danger,
}: Props) {
  const styles = useStyles();
  const fill = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clear, []);

  function start() {
    if (disabled) return;
    clear();
    fill.value = withTiming(1, { duration: holdMs, easing: Easing.linear });
    tickMarks(ticks).forEach(({ at, step }) =>
      timers.current.push(setTimeout(() => haptics.hold(step), holdMs * at)),
    );
    timers.current.push(
      setTimeout(() => {
        timers.current = [];
        haptics.celebrate('circle');
        onConfirm();
      }, holdMs),
    );
  }

  function stop() {
    if (timers.current.length === 0) return;
    clear();
    cancelAnimation(fill);
    fill.value = withTiming(0, { duration: duration.quick, easing: ease.out });
  }

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'activate' && !disabled)
          onConfirm();
      }}
      onPressIn={start}
      onPressOut={stop}
      style={[styles.capsule, disabled && styles.disabled]}
    >
      <Animated.View
        style={[styles.fill, danger && styles.dangerFill, fillStyle]}
      />
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors, type) => ({
  capsule: {
    height: sizes.button,
    borderRadius: radius.capsule,
    backgroundColor: colors.buckramSoft,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
  },
  disabled: { opacity: 0.4 },
  fill: {
    ...StyleSheet.absoluteFill,
    right: undefined,
    backgroundColor: colors.buckram,
  },
  dangerFill: { backgroundColor: colors.danger, opacity: 0.35 },
  text: { ...type.headline, color: colors.ink },
}));
