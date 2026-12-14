// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A sideways wheel of stops to scroll and land on (0.14.0): five slots across, the chosen one in a
 * band in the middle and two fading away on each side; nothing further is drawn. Each stop that
 * passes the band ticks in the hand, firmer on the tens and at the ends. Tap the chosen number to
 * type one (with `typeRange`), or a number beside it to choose it. `glide` moves the wheel by
 * itself, for the reading timer. Fading runs on the UI thread; screen readers move it a stop at a
 * time.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { typedValue } from '../domain/typedValue';
import { haptics } from './haptics';
import { makeStyles, radius, sizes, spacing, tabular, useColors } from './theme';

/** Slots across: the chosen one and two either side. */
const SLOTS = 5;
const HALF = Math.floor(SLOTS / 2);
/** A slot's width until the wheel is measured. */
export const SLOT = 64;
const HEIGHT = sizes.minTap + spacing.sm;
const BIG_HEIGHT = sizes.minTap + spacing.md;

/** How strongly a stop shows, `far` slots from the middle. */
export function slotOpacity(far: number): number {
  'worklet';
  if (far <= 1) return 1 - 0.55 * far;
  if (far <= 2) return 0.45 - 0.25 * (far - 1);
  return Math.max(0, 0.2 - 0.4 * (far - 2));
}

export function WheelPicker({
  value,
  values,
  format = String,
  onChange,
  label,
  big = false,
  every = 60,
  typeRange,
  disabled = false,
  glide,
  testID = 'wheel-picker',
}: {
  value: number;
  /** The stops, in order. `value` should be one of them. */
  values: number[];
  format?: (value: number) => string;
  onChange: (value: number) => void;
  label: string;
  /** The chosen number in display type, for the page you reached. */
  big?: boolean;
  /** A firmer tick on values that divide by this: 60 for minutes (the hour), 10 for pages. */
  every?: number;
  /** The smallest and largest number that may be typed; left out, no typing. */
  typeRange?: [number, number];
  /** Shown, not turned: while the timer runs it. */
  disabled?: boolean;
  /** A place between stops to move to, such as 3.5 for halfway from the fourth to the fifth. */
  glide?: number;
  testID?: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const list = useRef<Animated.FlatList<number>>(null);
  const index = Math.max(0, values.indexOf(value));
  const shown = useRef(index);
  const scrolling = useRef(false);
  const last = values.length - 1;
  const [slot, setSlot] = useState(SLOT);
  const x = useSharedValue(index * SLOT);
  const [typing, setTyping] = useState<string | null>(null);
  const height = big ? BIG_HEIGHT : HEIGHT;
  const side = slot * HALF;

  // A value set from outside (typed, the timer, an edit) moves the wheel to it.
  useEffect(() => {
    if (glide !== undefined) return;
    if (scrolling.current || index === shown.current) return;
    shown.current = index;
    list.current?.scrollToOffset({ offset: index * slot, animated: true });
  }, [index, slot, glide]);

  useEffect(() => {
    if (glide === undefined) return;
    shown.current = Math.round(glide);
    list.current?.scrollToOffset({ offset: glide * slot, animated: true });
  }, [glide, slot]);

  const at = (offset: number) =>
    Math.max(0, Math.min(last, Math.round(offset / slot)));

  const tick = useCallback(
    (i: number) => {
      // The timer moves it silently.
      if (disabled) return;
      shown.current = i;
      const v = values[i] ?? 0;
      haptics.dial(
        i === 0 || i === last ? 'edge' : v % every === 0 ? 'ten' : 'page',
      );
    },
    [values, last, every, disabled],
  );

  const onScroll = useAnimatedScrollHandler(event => {
    x.value = event.contentOffset.x;
  });
  // A tick each time a stop passes the band, however the wheel is moving.
  useAnimatedReaction(
    () => Math.max(0, Math.min(last, Math.round(x.value / slot))),
    (i, previous) => {
      if (previous !== null && i !== previous) scheduleOnRN(tick, i);
    },
    [last, slot, tick],
  );

  function settle(event: NativeSyntheticEvent<NativeScrollEvent>) {
    scrolling.current = false;
    if (disabled) return;
    const i = at(event.nativeEvent.contentOffset.x);
    shown.current = i;
    if (values[i] !== value) onChange(values[i]!);
  }

  const adjust = (by: number) => {
    const i = Math.max(0, Math.min(last, index + by));
    if (disabled || i === index) return;
    tick(i);
    onChange(values[i]!);
  };

  function measure(event: LayoutChangeEvent) {
    const next = Math.floor(event.nativeEvent.layout.width / SLOTS);
    if (next > 0 && next !== slot) {
      x.value = index * next;
      setSlot(next);
    }
  }

  function type(raw: string) {
    if (!typeRange) return;
    const digits = raw.replace(/[^0-9]/g, '');
    setTyping(digits);
    // Kept as you type once it is in range, so Save never misses it.
    const n = Number(digits);
    if (digits !== '' && n >= typeRange[0] && n <= typeRange[1]) onChange(n);
  }

  function finishTyping() {
    if (typeRange && typing !== null) {
      const n = typedValue(typing, typeRange[0], typeRange[1]);
      if (n !== null) onChange(n);
    }
    setTyping(null);
  }

  function press(i: number) {
    if (disabled) return;
    if (i !== index) {
      tick(i);
      onChange(values[i]!);
    } else if (typeRange) setTyping('');
  }
  const pressRef = useRef(press);
  pressRef.current = press;
  const onPress = useCallback((i: number) => pressRef.current(i), []);

  return (
    <View style={styles.outer} onLayout={measure}>
      <View style={{ width: slot * SLOTS, height }}>
        <View
          style={styles.wheel}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ now: value, text: format(value) }}
          accessibilityState={{ disabled }}
          accessibilityActions={[
            { name: 'increment' },
            { name: 'decrement' },
            ...(typeRange && !disabled
              ? [{ name: 'activate', label: 'Type a number' }]
              : []),
          ]}
          onAccessibilityAction={event => {
            const action = event.nativeEvent.actionName;
            if (action === 'increment') adjust(1);
            else if (action === 'decrement') adjust(-1);
            else if (action === 'activate') press(index);
          }}
        >
          <View
            pointerEvents="none"
            style={[styles.band, { left: side, width: slot }]}
          />
          <Animated.FlatList
            // A new slot width starts the list again at the chosen stop.
            key={slot}
            ref={list}
            testID={testID}
            horizontal
            data={values}
            extraData={`${value}|${typing !== null}`}
            keyExtractor={n => String(n)}
            getItemLayout={(_, i) => ({
              length: slot,
              offset: slot * i,
              index: i,
            })}
            initialScrollIndex={index}
            initialNumToRender={SLOTS * 3}
            windowSize={5}
            showsHorizontalScrollIndicator={false}
            scrollEnabled={!disabled}
            snapToInterval={slot}
            decelerationRate="fast"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: side }}
            onScrollBeginDrag={() => {
              scrolling.current = true;
            }}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onMomentumScrollEnd={settle}
            onScrollEndDrag={event => {
              // A drag that stops dead has no momentum to end.
              if (Math.abs(event.nativeEvent.velocity?.x ?? 0) < 0.05)
                settle(event);
            }}
            renderItem={({ item, index: i }) => (
              <Stop
                i={i}
                x={x}
                slot={slot}
                height={height}
                flat={reduceMotion}
                big={big}
                text={format(item)}
                chosen={item === value}
                hidden={typing !== null && item === value}
                onPress={onPress}
              />
            )}
          />
        </View>
        {typing !== null && (
          <TextInput
            testID={`${testID}-typed`}
            accessibilityLabel={`Type: ${label}`}
            value={typing}
            onChangeText={type}
            onBlur={finishTyping}
            onSubmitEditing={finishTyping}
            autoFocus
            keyboardType="number-pad"
            returnKeyType="done"
            maxLength={5}
            placeholder={String(value)}
            placeholderTextColor={colors.faded}
            style={[
              styles.typed,
              big && styles.big,
              { left: side, width: slot, height },
            ]}
          />
        )}
      </View>
    </View>
  );
}

/** One stop: it fades and shrinks with its distance from the band. */
const Stop = React.memo(function WheelStop({
  i,
  x,
  slot,
  height,
  flat,
  big,
  text,
  chosen,
  hidden,
  onPress,
}: {
  i: number;
  x: SharedValue<number>;
  slot: number;
  height: number;
  flat: boolean;
  big: boolean;
  text: string;
  chosen: boolean;
  hidden: boolean;
  onPress: (i: number) => void;
}) {
  const styles = useStyles();
  const pose = useAnimatedStyle(() => {
    const far = Math.abs(i - x.value / slot);
    const opacity = slotOpacity(far);
    if (flat) return { opacity };
    return {
      opacity,
      transform: [
        { scale: interpolate(far, [0, HALF], [1, 0.8], Extrapolation.CLAMP) },
      ],
    };
  });
  return (
    <Animated.View style={[{ width: slot, height }, pose]}>
      <Pressable style={styles.press} onPress={() => onPress(i)}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.4}
          style={[
            styles.number,
            chosen && big && styles.big,
            hidden && styles.hidden,
          ]}
        >
          {text}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

const useStyles = makeStyles((colors, type) => ({
  outer: { alignSelf: 'stretch', alignItems: 'center' },
  wheel: { flex: 1, overflow: 'hidden' },
  band: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: radius.sm,
    backgroundColor: colors.leaf,
  },
  press: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  number: {
    ...type.title2,
    ...tabular,
    color: colors.ink,
    textAlign: 'center',
  },
  big: { ...type.title1, ...tabular, color: colors.ink },
  hidden: { opacity: 0 },
  typed: {
    ...type.title2,
    ...tabular,
    position: 'absolute',
    top: 0,
    color: colors.ink,
    textAlign: 'center',
    padding: 0,
  },
}));
