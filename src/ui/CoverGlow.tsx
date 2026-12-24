// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { BindingName } from '../domain/bindings';
import { bindings } from './theme';

/** How strong the glow is at its brightest: faint, a tint rather than a colour. */
const GLOW_LIGHT = 0.16;
const GLOW_DARK = 0.28;

/** How far the glow behind a cover reaches past it, as a share of the cover's size. */
const COVER_GLOW_REACH = 0.9;

/**
 * A soft glow of a circle's cloth behind one cover, for a book read in that circle. It sits round
 * the cover only, never over the page, and fades with `strength` as the shelf turns.
 */
export function CoverGlow({
  binding,
  width,
  height,
  strength,
  color,
  reach = COVER_GLOW_REACH,
}: {
  binding: BindingName | null;
  /** A colour of its own, such as a cover's main colour, in place of the binding's. */
  color?: string;
  /** How far it goes past the cover, as a share of the cover's size. */
  reach?: number;
  width: number;
  height: number;
  strength?: SharedValue<number>;
}) {
  const dark = useColorScheme() === 'dark';
  const shade = color ?? (binding ? bindings[binding].light : null);
  const fade = useAnimatedStyle(() => ({
    opacity: shade ? (strength ? strength.value : 1) : 0,
  }));
  if (!shade) return null;
  const id = `cover-glow-${shade.replace(/[^a-zA-Z0-9]/g, '')}`;
  const w = width * (1 + 2 * reach);
  const h = height * (1 + reach);
  const peak = (dark ? GLOW_DARK : GLOW_LIGHT) * 2.2;
  return (
    <Animated.View
      testID="cover-glow"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.cover,
        { width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2 },
        fade,
      ]}
    >
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={shade} stopOpacity={peak} />
            <Stop offset="0.5" stopColor={shade} stopOpacity={peak * 0.4} />
            <Stop offset="1" stopColor={shade} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: '50%', top: '50%' },
  glow: { position: 'absolute', top: 0, left: 0, right: 0 },
});
