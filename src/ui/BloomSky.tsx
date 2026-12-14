// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Bloom pages' background: a gradient over the whole screen with three soft patches of colour
 * drifting across it, each straight there and back at its own pace, so it never repeats in step.
 * Only transforms move. It rests while its screen isn't in front, and with Reduce Motion.
 */
import React, { useContext, useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { gradients, useColors } from './theme';

/** A patch's size as a share of the screen's width. */
const BLOB = 1.3;

/**
 * Each patch's two resting places, as shares of the screen (its top left corner), and how long
 * it takes from one to the other.
 */
const PATHS = [
  { from: [-0.55, -0.1], to: [0.3, 0.22], ms: 7000 },
  { from: [0.4, 0.18], to: [-0.45, 0.45], ms: 9000 },
  { from: [-0.3, 0.7], to: [0.25, 0.38], ms: 11000 },
] as const;

/** Whether the screen is in front; true outside a navigator. */
function useInFront(): boolean {
  const navigation = useContext(NavigationContext);
  const [inFront, setInFront] = useState(() => navigation?.isFocused() ?? true);
  useEffect(() => {
    if (!navigation) return;
    setInFront(navigation.isFocused());
    const focus = navigation.addListener('focus', () => setInFront(true));
    const blur = navigation.addListener('blur', () => setInFront(false));
    return () => {
      focus();
      blur();
    };
  }, [navigation]);
  return inFront;
}

function Blob({
  index,
  color,
  width,
  height,
  moving,
}: {
  index: number;
  color: string;
  width: number;
  height: number;
  moving: boolean;
}) {
  const { from, to, ms } = PATHS[index]!;
  const size = width * BLOB;
  const along = useSharedValue(0);

  useEffect(() => {
    if (!moving) return;
    along.value = withRepeat(
      withTiming(1, { duration: ms, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(along);
  }, [along, moving, ms]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: width * (from[0] + (to[0] - from[0]) * along.value) },
      { translateY: height * (from[1] + (to[1] - from[1]) * along.value) },
    ],
  }));

  return (
    <Animated.View style={[styles.blob, { width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`bloom-blob-${index}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={1} />
            <Stop offset="0.45" stopColor={color} stopOpacity={0.75} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={size / 2}
          fill={`url(#bloom-blob-${index})`}
        />
      </Svg>
    </Animated.View>
  );
}

export function BloomSky() {
  const colors = useColors();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const inFront = useInFront();
  const sky =
    colors.statusBar === 'light-content'
      ? gradients.bloomSky.dark
      : gradients.bloomSky.light;

  return (
    <View
      testID="bloom-sky"
      pointerEvents="none"
      style={styles.sky}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="bloom-sky" x1="0" y1="0" x2="1" y2="1">
            {sky.base.map((c, i) => (
              <Stop key={i} offset={i / (sky.base.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#bloom-sky)" />
      </Svg>
      {sky.blobs.map((color, i) => (
        <Blob
          key={i}
          index={i}
          color={color}
          width={width}
          height={height}
          moving={inFront && !reduceMotion}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  blob: { position: 'absolute', top: 0, left: 0 },
});
