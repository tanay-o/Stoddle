// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The mist behind the nav dial: a soft dome in the page's own colour, tallest round the dial, thick
 * at the bottom edge and thinning all the way up. It sets the dial apart from what scrolls under
 * it, and is high enough at the sides to sit behind a button there (later versions).
 *
 * It clears as fast as the page scrolls and gathers again over six seconds once it stops
 * (`mistScroll`): its layers come in from the bottom one over another, so it thickens wisp by wisp
 * and never moves as one block. At rest they sway slowly. With Reduce Motion it only fades.
 *
 * On a nearby screen its lighter billows tell how nearby sync is (user's decision 2026-12-14): red
 * while Bluetooth is off or not allowed, amber while sync has failed or is retrying, and a brief
 * green once it is back. Red never clears with scrolling; the others do.
 *
 * The layers are drawn by `scripts/make-mist.mjs`. It never takes touches.
 */
import React, { useCallback, useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import { MIST_GATHER_MS, MIST_TONE_MS } from '../domain/motionValues';
import type { MistTone } from '../domain/syncHealth';
import { useMistHeight } from './dialInset';
import { useMistSignal } from './mistScroll';
import { useColors } from './theme';

/** How far a page scrolls to clear all of it. */
const CLEAR_OVER = 120;
/** Evens out the steps between two scroll reports. */
const FOLLOW_MS = 80;
/** The least time a nearly full mist takes to fill up. */
const GATHER_MIN_MS = 600;
/** How far below its place a layer starts. */
const RISE = 28;
/** The layers are wider than the screen by this share at each side, and sway within it. */
const MARGIN = 0.1;
const SWAY = 30;

interface LayerLook {
  source: ImageSourcePropType;
  /** The part of the gathering it comes in over, 0 to 1. */
  from: number;
  to: number;
  /** How long one sway across takes, and which way it starts. */
  swayMs: number;
  way: 1 | -1;
}

const LAYERS: LayerLook[] = [
  {
    source: require('./assets/mist-1.png'),
    from: 0,
    to: 0.6,
    swayMs: 13000,
    way: 1,
  },
  {
    source: require('./assets/mist-2.png'),
    from: 0.12,
    to: 0.75,
    swayMs: 16500,
    way: -1,
  },
  {
    source: require('./assets/mist-3.png'),
    from: 0.28,
    to: 0.9,
    swayMs: 20000,
    way: 1,
  },
  {
    source: require('./assets/mist-4.png'),
    from: 0.42,
    to: 1,
    swayMs: 23500,
    way: -1,
  },
];
/** The lighter billows, over the rest. */
const LIGHT: LayerLook = {
  source: require('./assets/mist-light.png'),
  from: 0.2,
  to: 1,
  swayMs: 27000,
  way: 1,
};

/** One colour of a layer, and how much of it shows (all of it when there is no fade). */
interface Tint {
  colour: string;
  fade?: SharedValue<number>;
}

function TintImage({
  source,
  tint: { colour, fade },
  width,
  height,
}: {
  source: ImageSourcePropType;
  tint: Tint;
  width: number;
  height: number;
}) {
  const style = useAnimatedStyle(() => ({ opacity: fade ? fade.value : 1 }));
  return (
    <Animated.Image
      source={source}
      resizeMode="stretch"
      fadeDuration={0}
      style={[styles.tint, { width, height, tintColor: colour }, style]}
    />
  );
}

/**
 * One layer: it comes in, rises and sways as one, and its colours cross-fade in place, so a change
 * of colour never shows two layers apart.
 */
function Layer({
  look: { source, from, to, swayMs, way },
  tints,
  amount,
  height,
  still,
}: {
  look: LayerLook;
  tints: Tint[];
  amount: SharedValue<number>;
  height: number;
  still: boolean;
}) {
  const { width } = useWindowDimensions();
  const sway = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    sway.value = withRepeat(
      withTiming(1, {
        duration: swayMs,
        easing: Easing.inOut(Easing.sin),
        reduceMotion: ReduceMotion.Never,
      }),
      -1,
      true,
      undefined,
      ReduceMotion.Never,
    );
    return () => cancelAnimation(sway);
  }, [sway, swayMs, still]);

  const style = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (amount.value - from) / (to - from)));
    const here = t * t * (3 - 2 * t);
    return {
      opacity: here,
      transform: [
        { translateX: still ? 0 : way * SWAY * (sway.value * 2 - 1) },
        { translateY: still ? 0 : RISE * (1 - here) },
      ],
    };
  });
  const layerWidth = width * (1 + 2 * MARGIN);
  return (
    <Animated.View
      style={[
        styles.layer,
        { left: -width * MARGIN, width: layerWidth, height },
        style,
      ]}
    >
      {tints.map((tint, i) => (
        <TintImage
          key={i}
          source={source}
          tint={tint}
          width={layerWidth}
          height={height}
        />
      ))}
    </Animated.View>
  );
}

/** How much of one colour the billows show: 1 while the tone is its own, else 0. */
function useToneFade(own: boolean, still: boolean): SharedValue<number> {
  const fade = useSharedValue(own ? 1 : 0);
  useEffect(() => {
    fade.value = withTiming(own ? 1 : 0, {
      duration: still ? 0 : MIST_TONE_MS,
      easing: Easing.inOut(Easing.sin),
      reduceMotion: ReduceMotion.Never,
    });
  }, [fade, own, still]);
  return fade;
}

export function DialMist({ tone = 'normal' }: { tone?: MistTone }) {
  const colors = useColors();
  const height = useMistHeight();
  const still = useReducedMotion();
  /** How much mist there is: 0 is clear, 1 is settled. */
  const amount = useSharedValue(0);
  /** Where scrolling is taking it. */
  const target = useSharedValue(1);

  const gather = useCallback(() => {
    scheduleOnUI(() => {
      'worklet';
      target.value = 1;
      // From where it is, so scrolling a little and stopping never jumps.
      amount.value = withTiming(1, {
        duration: Math.max(GATHER_MIN_MS, MIST_GATHER_MS * (1 - amount.value)),
        easing: Easing.inOut(Easing.sin),
        reduceMotion: ReduceMotion.Never,
      });
    });
  }, [amount, target]);

  const clear = useCallback(
    (moved: number) => {
      scheduleOnUI(() => {
        'worklet';
        target.value = Math.max(
          0,
          Math.min(target.value, amount.value) - moved / CLEAR_OVER,
        );
        amount.value = withTiming(target.value, {
          duration: FOLLOW_MS,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        });
      });
    },
    [amount, target],
  );

  const normal = useToneFade(tone === 'normal', still);
  const alarm = useToneFade(tone === 'alarm', still);
  const struggle = useToneFade(tone === 'struggle', still);
  const recovered = useToneFade(tone === 'recovered', still);

  // Red stays put: scrolling never clears it, and it fills back in if it was cleared.
  useEffect(gather, [gather]);
  useEffect(() => {
    if (tone === 'alarm') gather();
  }, [tone, gather]);
  useMistSignal(signal => {
    if (signal === 'still') gather();
    else if (tone !== 'alarm') clear(signal);
  });

  return (
    <View
      testID="dial-mist"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mist, { height }]}
    >
      {LAYERS.map((look, i) => (
        <Layer
          key={i}
          look={look}
          tints={[{ colour: colors.paper }]}
          amount={amount}
          height={height}
          still={still}
        />
      ))}
      <Layer
        look={LIGHT}
        tints={[
          { colour: colors.leaf, fade: normal },
          { colour: colors.danger, fade: alarm },
          { colour: colors.warning, fade: struggle },
          { colour: colors.success, fade: recovered },
        ]}
        amount={amount}
        height={height}
        still={still}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  mist: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  layer: { position: 'absolute', top: 0 },
  tint: { position: 'absolute', top: 0, left: 0 },
});
