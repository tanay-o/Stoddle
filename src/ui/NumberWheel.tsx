// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * One big number to drag or flick up and down (F22), with the numbers before and after it faint
 * above and below. Each one that passes ticks in the hand, firmer on `every` and a knock at the
 * ends. The scrolling is the phone's own; the numbers follow it on the UI thread. Screen readers
 * move it a number at a time.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
/** How far apart two numbers are drawn. */
const APART = 124;
/** Numbers kept drawn each side of the middle, so a flick never shows a gap. */
const EACH_SIDE = 3;

export function NumberWheel({
  values,
  initial,
  every,
  label,
  format,
  onChange,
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
  onChange: (value: number) => void;
  testID?: string;
}) {
  const styles = useStyles();
  const still = useReducedMotion();
  const last = values.length - 1;
  const [first] = useState(() => Math.max(0, values.indexOf(initial)));
  const [at, setAt] = useState(first);
  const atRef = useRef(first);
  const [height, setHeight] = useState(0);
  const list = useRef<Animated.ScrollView>(null);
  const y = useSharedValue(first * NUMBER_STEP);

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
    () => Math.max(0, Math.min(last, Math.round(y.value / NUMBER_STEP))),
    (index, before) => {
      if (before !== null && index !== before) scheduleOnRN(reach, index);
    },
    [last, reach],
  );

  // Android ignores `contentOffset` until the list has its size.
  useEffect(() => {
    if (height > 0)
      list.current?.scrollTo({
        y: atRef.current * NUMBER_STEP,
        animated: false,
      });
  }, [height]);

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    reach(Math.round(event.nativeEvent.contentOffset.y / NUMBER_STEP));
  const step = (by: number) => {
    const i = Math.max(0, Math.min(last, atRef.current + by));
    list.current?.scrollTo({ y: i * NUMBER_STEP, animated: !still });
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
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'increment') step(1);
        else if (event.nativeEvent.actionName === 'decrement') step(-1);
      }}
    >
      <View style={styles.numbers} pointerEvents="none">
        {shown.map(i => (
          <Figure key={i} index={i} value={values[i]!} y={y} />
        ))}
      </View>
      <Animated.ScrollView
        ref={list}
        testID={testID}
        style={StyleSheet.absoluteFill}
        contentContainerStyle={{ height: height + last * NUMBER_STEP }}
        contentOffset={{ x: 0, y: first * NUMBER_STEP }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        snapToInterval={NUMBER_STEP}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        onMomentumScrollEnd={settle}
      />
    </View>
  );
}

function Figure({
  index,
  value,
  y,
}: {
  index: number;
  value: number;
  y: SharedValue<number>;
}) {
  const styles = useStyles();
  // Three figures are wider, so they are a little smaller.
  const size = value > 99 ? 0.82 : 1;
  const pose = useAnimatedStyle(() => {
    const from = index - y.value / NUMBER_STEP;
    const far = Math.abs(from);
    return {
      opacity: Math.max(0, 1 - far * 0.8),
      transform: [
        { translateY: from * APART },
        { scale: size * Math.max(0.42, 1 - far * 0.45) },
      ],
    };
  });
  return (
    <Animated.Text
      style={[styles.number, pose]}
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
}));
