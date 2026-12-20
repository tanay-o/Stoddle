// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The dial's mist over a whole page (1.1, user's design 2026-12-20): the same shader as `DialMist`,
 * drawn larger, with its two waves in the accent, as when the book scanner is finding a book. It
 * fills the Importing page until covers come, and stays behind them. Reduce Motion: it stands still.
 */
import React, { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import {
  Easing,
  ReduceMotion,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MIST_RISE_MS } from '../domain/motionValues';
import { shaderColour } from './DialMist';
import { MIST_LOOP_S, MIST_SHADER } from './mistShader';
import { useColors } from './theme';

/** How much larger than behind the dial: taller than wide, so the waves are soft. */
const WIDER = 1.8;
const TALLER = 2.6;
/** The mist's height and its foot, as shares of the screen's height: the waves lie above the text. */
const TALL = 0.805;
const FOOT = 0.77;
/** Where its clock starts: the waves apart, so both show at once. */
const START_S = 40;

const effect = Skia.RuntimeEffect.Make(MIST_SHADER);

export function WaveMist() {
  const colors = useColors();
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const time = useSharedValue(START_S);
  const amount = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    amount.value = withTiming(1, {
      duration: still ? 0 : MIST_RISE_MS,
      easing: Easing.inOut(Easing.sin),
      reduceMotion: ReduceMotion.Never,
    });
  }, [amount, still]);
  const clock = useFrameCallback(frame => {
    'worklet';
    const step = (frame.timeSincePreviousFrame ?? 0) / 1000;
    time.value = (time.value + step) % MIST_LOOP_S;
  }, false);
  useEffect(() => {
    clock.setActive(!still);
    return () => clock.setActive(false);
  }, [clock, still]);

  const paper = shaderColour(colors.paper);
  const accent = shaderColour(colors.buckram);
  const uniforms = useDerivedValue(() => ({
    size: [width / WIDER, (height * TALL) / TALLER],
    drop: (height * (FOOT - TALL)) / TALLER,
    lifted: 0,
    time: time.value,
    amount: amount.value,
    paper,
    usual: paper,
    alarm: paper,
    struggle: paper,
    recovered: paper,
    seeking: accent,
    seek: 1,
    tone: [0, 0, 0, 0],
  }));

  return (
    <View
      testID="wave-mist"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {effect && (
        <Canvas style={StyleSheet.absoluteFill}>
          <Fill>
            <Shader
              source={effect}
              uniforms={uniforms}
              transform={[{ scaleX: WIDER }, { scaleY: TALLER }]}
            />
          </Fill>
        </Canvas>
      )}
    </View>
  );
}
