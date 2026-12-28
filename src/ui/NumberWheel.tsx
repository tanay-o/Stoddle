// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One big number to drag or flick up and down (F22), with the numbers before and after it faint
 * above and below. `small` is the same beside other things, such as a page's number (1.2). Each one that passes ticks in the hand, firmer on `every` and a knock at the
 * ends. The scrolling is the phone's own; the numbers follow it on the UI thread. Screen readers
 * move it a number at a time.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from './haptics';
import { makeStyles } from './theme';

/** How far the thumb goes for one number. */
export const NUMBER_STEP = 74;
/**
 * `step` is how far the thumb goes for one number, `apart` how far apart two are drawn. Each is paler
 * by `pales` and smaller by `shrinks`, down to `least`, for every place it is from the middle.
 */
const LARGE = {
  step: NUMBER_STEP,
  apart: 124,
  pales: 0.8,
  shrinks: 0.45,
  least: 0.42,
};
const SMALL = { step: 36, apart: 36, pales: 0.45, shrinks: 0.32, least: 0.68 };
/** Numbers kept drawn each side of the middle, so a flick never shows a gap. */
const EACH_SIDE = 3;

export function NumberWheel({
  values,
  initial,
  every,
  label,
  format,
  small = false,
  onChange,
  onTap,
  testID = 'number-wheel',
}: {
  /** The numbers, in order. They don't change while it shows. */
  values: number[];
  initial: number;
  every: number;
  label: string;
  /** The number as it is read out. */
  format: (value: number) => string;
  /** Called as each number reaches the middle. */
  small?: boolean;
  onChange: (value: number) => void;
  /** The number was tapped, to be typed. */
  onTap?: () => void;
  testID?: string;
}) {
  const styles = useStyles();
  const still = useReducedMotion();
  const { step: STEP } = small ? SMALL : LARGE;
  const last = values.length - 1;
  const [first] = useState(() => Math.max(0, values.indexOf(initial)));
  const [at, setAt] = useState(first);
  const atRef = useRef(first);
  const [height, setHeight] = useState(0);
  const list = useRef<Animated.ScrollView>(null);
  const y = useSharedValue(first * STEP);

  const reach = useCallback(
    (index: number) => {
      const i = Math.max(0, Math.min(last, index));
      if (i === atRef.current) return;
      atRef.current = i;
      setAt(i);
      const value = values[i]!;
      haptics.dial(
        i === 0 || i === last ? 'edge' : value % every === 0 ? 'ten' : 'page',
      );
      onChange(value);
    },
    [last, values, every, onChange],
  );

  const onScroll = useAnimatedScrollHandler(event => {
    y.value = event.contentOffset.y;
  });
  useAnimatedReaction(
    () => Math.max(0, Math.min(last, Math.round(y.value / STEP))),
    (index, before) => {
      if (before !== null && index !== before) scheduleOnRN(reach, index);
    },
    [last, reach, STEP],
  );

  // Android ignores `contentOffset` until the list has its size.
  useEffect(() => {
    if (height > 0)
      list.current?.scrollTo({
        y: atRef.current * STEP,
        animated: false,
      });
  }, [height, STEP]);

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    reach(Math.round(event.nativeEvent.contentOffset.y / STEP));
  const step = (by: number) => {
    const i = Math.max(0, Math.min(last, atRef.current + by));
    list.current?.scrollTo({ y: i * STEP, animated: !still });
    reach(i);
  };

  const shown: number[] = [];
  for (let i = at - EACH_SIDE; i <= at + EACH_SIDE; i++)
    if (i >= 0 && i <= last) shown.push(i);

  return (
    <View
      style={styles.wheel}
      onLayout={event => setHeight(event.nativeEvent.layout.height)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(values[at]!) }}
      accessibilityActions={[
        { name: 'increment' },
        { name: 'decrement' },
        ...(onTap ? [{ name: 'activate', label: 'Type it' }] : []),
      ]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'increment') step(1);
        else if (event.nativeEvent.actionName === 'decrement') step(-1);
        else onTap?.();
      }}
    >
      <View style={styles.numbers} pointerEvents="none">
        {shown.map(i => (
          <Figure key={i} index={i} value={values[i]!} y={y} small={small} />
        ))}
      </View>
      <Animated.ScrollView
        ref={list}
        testID={testID}
        style={StyleSheet.absoluteFill}
        contentContainerStyle={{ height: height + last * STEP }}
        contentOffset={{ x: 0, y: first * STEP }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        snapToInterval={STEP}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        onMomentumScrollEnd={settle}
      >
        {onTap ? (
          <Pressable
            accessible={false}
            style={StyleSheet.absoluteFill}
            onPress={onTap}
            testID={`${testID}-tap`}
          />
        ) : null}
      </Animated.ScrollView>
    </View>
  );
}

function Figure({
  index,
  value,
  y,
  small,
}: {
  index: number;
  value: number;
  y: SharedValue<number>;
  small: boolean;
}) {
  const styles = useStyles();
  // Three figures are wider, so they are a little smaller.
  const size = !small && value > 99 ? 0.82 : 1;
  const { step, apart, pales, shrinks, least } = small ? SMALL : LARGE;
  const pose = useAnimatedStyle(() => {
    const from = index - y.value / step;
    const far = Math.abs(from);
    return {
      opacity: Math.max(0, 1 - far * pales),
      transform: [
        { translateY: from * apart },
        { scale: size * Math.max(least, 1 - far * shrinks) },
      ],
    };
  });
  return (
    <Animated.Text
      style={[styles.number, small && styles.small, pose]}
      allowFontScaling={false}
      numberOfLines={1}
    >
      {value}
    </Animated.Text>
  );
}

const useStyles = makeStyles((colors, type) => ({
  wheel: { flex: 1, overflow: 'hidden' },
  numbers: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {
    ...type.goalNumber,
    position: 'absolute',
    left: 0,
    right: 0,
    color: colors.buckram,
    textAlign: 'center',
  },
  small: type.title2,
}));
