// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The mist behind the nav dial: a soft dome in the page's own colour, tallest round the dial, thick
 * at the bottom edge and thinning all the way up. It sets the dial apart from what scrolls under
 * it, and is high enough at the sides to sit behind a button there (later versions).
 *
 * It is one Skia shader (`mistShader`): four layers of mist that never stop drifting left inside
 * the dome, with two ribbons of colour in them that ripple left, cross and swell together ("Tide",
 * user's decision 2026-12-14). It clears as fast as the page scrolls and gathers again over six
 * seconds once it stops (`mistScroll`), layer over layer, so it thickens wisp by wisp. With Reduce
 * Motion it holds still and only clears and gathers.
 *
 * On a nearby screen the ribbons tell how nearby sync is: red while Bluetooth is off or not
 * allowed, amber while sync has failed or is retrying, and a brief green once it is back. Red
 * never clears with scrolling; the others do. `capsule`, when given, sits above the dial and fades
 * with the mist: the screen says there why the mist has a colour.
 *
 * The book scanner (1.1) raises it to just under its box (`top`) and gives it its own colours, with
 * the accent while it finds the book.
 *
 * The mist itself never takes touches.
 */
import React, { useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import {
  MIST_GATHER_MS,
  MIST_RISE_MS,
  MIST_TONE_MS,
} from '../domain/motionValues';
import type { MistTone } from '../domain/syncHealth';
import { dialBottom, useMistHeight } from './dialInset';
import { MIST_LOOP_S, MIST_SHADER } from './mistShader';
import { useMistSignal } from './mistScroll';
import { sizes, spacing, useColors } from './theme';

/** How far a page scrolls to clear all of it. */
const CLEAR_OVER = 120;
/** Evens out the steps between two scroll reports. */
const FOLLOW_MS = 80;
/** The least time a nearly full mist takes to fill up. */
const GATHER_MIN_MS = 600;
/** The capsule shows from this much mist, in full from `CAPSULE_FULL`, and takes touches above it. */
const CAPSULE_FROM = 0.35;
const CAPSULE_FULL = 0.85;
const CAPSULE_TOUCH = 0.5;

const effect = Skia.RuntimeEffect.Make(MIST_SHADER);

/** A `#rrggbb` theme colour as the shader's 0 to 1 red, green and blue. */
export function shaderColour(hex: string): [number, number, number] {
  const part = (at: number) => parseInt(hex.slice(at, at + 2), 16) / 255;
  return [part(1), part(3), part(5)];
}

/** How much of one colour the ribbons show: 1 while the tone is its own, else 0. */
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

const ease = (t: number) => {
  'worklet';
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export function DialMist({
  tone = 'normal',
  top = null,
  capsule,
}: {
  tone?: MistTone;
  /** Where its top goes, in points from the window's top. Never lower than usual. */
  top?: number | null;
  capsule?: ReactNode;
}) {
  const colors = useColors();
  const usual = useMistHeight();
  const { width, height: windowHeight } = useWindowDimensions();
  const wanted = top === null ? usual : Math.max(usual, windowHeight - top);
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const still = useReducedMotion();
  /** How high it stands; the canvas keeps the taller size until it has sunk back. */
  const risen = useSharedValue(wanted);
  const [height, setHeight] = useState(wanted);
  useEffect(() => {
    setHeight(now => Math.max(now, wanted));
    risen.value = withTiming(
      wanted,
      {
        duration: still ? 0 : MIST_RISE_MS,
        easing: Easing.inOut(Easing.sin),
        reduceMotion: ReduceMotion.Never,
      },
      done => {
        'worklet';
        if (done) scheduleOnRN(setHeight, wanted);
      },
    );
  }, [risen, wanted, still]);
  /** How much mist there is: 0 is clear, 1 is settled. */
  const amount = useSharedValue(0);
  /** Where scrolling is taking it. */
  const target = useSharedValue(1);
  /** The mist's clock in seconds, wrapping every loop. */
  const time = useSharedValue(0);

  const clock = useFrameCallback(frame => {
    'worklet';
    const step = (frame.timeSincePreviousFrame ?? 0) / 1000;
    time.value = (time.value + step) % MIST_LOOP_S;
  }, false);
  // Reduce Motion can change while the app is open.
  useEffect(() => clock.setActive(!still), [clock, still]);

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

  const seek = useToneFade(tone === 'seeking', still);

  // Red stays put: scrolling never clears it, and it fills back in if it was cleared.
  useEffect(gather, [gather]);
  useEffect(() => {
    if (tone === 'alarm') gather();
  }, [tone, gather]);
  useMistSignal(signal => {
    if (signal === 'still') gather();
    else if (tone !== 'alarm') clear(signal);
  });

  const paper = shaderColour(colors.paper);
  const leaf = shaderColour(colors.leaf);
  const danger = shaderColour(colors.danger);
  const warning = shaderColour(colors.warning);
  const success = shaderColour(colors.success);
  const accent = shaderColour(colors.buckram);
  const uniforms = useDerivedValue(() => ({
    size: [width, risen.value],
    drop: height - risen.value,
    time: time.value,
    amount: amount.value,
    paper,
    usual: leaf,
    alarm: danger,
    struggle: warning,
    recovered: success,
    seeking: accent,
    seek: seek.value,
    tone: [normal.value, alarm.value, struggle.value, recovered.value],
  }));

  // The capsule fades with the mist, and takes touches only while it can be seen.
  const capsuleStyle = useAnimatedStyle(() => ({
    opacity: ease(
      (amount.value - CAPSULE_FROM) / (CAPSULE_FULL - CAPSULE_FROM),
    ),
  }));
  const [touchable, setTouchable] = useState(true);
  useAnimatedReaction(
    () => amount.value > CAPSULE_TOUCH,
    (now, before) => {
      if (now !== before) scheduleOnRN(setTouchable, now);
    },
  );

  return (
    <View
      testID="dial-mist"
      pointerEvents="box-none"
      style={[styles.mist, { height }]}
    >
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}
      >
        {effect && (
          <Canvas style={StyleSheet.absoluteFill}>
            <Fill>
              <Shader source={effect} uniforms={uniforms} />
            </Fill>
          </Canvas>
        )}
      </View>
      {capsule && (
        <Animated.View
          testID="dial-mist-capsule"
          pointerEvents={touchable ? 'box-none' : 'none'}
          style={[
            styles.capsule,
            { bottom: dialBottom(bottomInset) + sizes.dial + spacing.sm },
            capsuleStyle,
          ]}
        >
          {capsule}
        </Animated.View>
      )}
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
  capsule: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
